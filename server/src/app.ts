import type { GameState } from '@sams/shared';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import rateLimit from '@fastify/rate-limit';
import compress from '@fastify/compress';
import helmet from '@fastify/helmet';
import fastifyStatic from '@fastify/static';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { and, eq, sql, lt, desc } from 'drizzle-orm';
import pg from 'pg';
import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';
import path from 'node:path';
import * as schema from './db/schema.js';
import { validateState, summarize, LOTS_BY_ID, sanitizeState, checkProgress, relocate, challengeStatus, weekNumber, weekChallenges } from '@sams/shared';

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
const SESSION_DAYS = 60;
const PSEUDO_RE = /^[\p{L}\p{N} _.-]{3,20}$/u;
const PIN_RE = /^\d{4,6}$/;

export interface AppOptions {
  databaseUrl: string;
  staticDir?: string;
  migrationsDir?: string;
  logger?: boolean;
  trustProxy?: boolean;
  /** préfixe d'URL quand le jeu est servi sous un sous-chemin (ex. /sams) */
  basePath?: string;
}

export async function hashPin(pin: string) {
  const salt = randomBytes(16);
  const key = await scrypt(pin, salt, 32);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPin(pin: string, stored: string) {
  const [alg, s, k] = stored.split('$');
  if (alg !== 'scrypt' || !s || !k) return false;
  const expected = Buffer.from(k, 'base64');
  const key = await scrypt(pin, Buffer.from(s, 'base64'), expected.length);
  return timingSafeEqual(key, expected);
}

const sha = (t: string) => createHash('sha256').update(t).digest('hex');

export async function buildApp(opts: AppOptions): Promise<{ app: FastifyInstance; pool: pg.Pool; db: NodePgDatabase<typeof schema> }> {
  const pool = new pg.Pool({ connectionString: opts.databaseUrl, max: 10 });
  const db = drizzle(pool, { schema });
  if (opts.migrationsDir) await migrate(db, { migrationsFolder: opts.migrationsDir });

  const base = (opts.basePath ?? '').replace(/\/+$/, '');
  const app = Fastify({
    logger: opts.logger ?? false,
    bodyLimit: 6 * 1024 * 1024,
    trustProxy: opts.trustProxy ?? true,
    // Nginx transmet le chemin complet (/sams/...) : on retire le préfixe avant le routage
    rewriteUrl: (req) => {
      const url = req.url ?? '/';
      if (base && (url === base || url.startsWith(base + '/') || url.startsWith(base + '?'))) return url.slice(base.length) || '/';
      return url;
    },
  });
  // en-têtes de sécurité : CSP stricte (aucun script tiers, pas d'eval), anti-iframe, etc.
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'"],
        fontSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'none'"],
        workerSrc: ["'self'", 'blob:'],
        manifestSrc: ["'self'"],
        formAction: ["'self'"],
        upgradeInsecureRequests: null,
      },
    },
    crossOriginEmbedderPolicy: false,
    hsts: false, // géré par Nginx / certbot
  });
  await app.register(compress, { global: true, encodings: ['gzip', 'deflate'] });
  await app.register(rateLimit, { max: 600, timeWindow: '1 minute' });

  // verrouillage après trop d'essais de PIN (par pseudo)
  const failures = new Map<string, { n: number; until: number }>();

  async function auth(req: FastifyRequest) {
    const h = req.headers.authorization;
    if (!h?.startsWith('Bearer ')) return null;
    const token = h.slice(7);
    const rows = await db
      .select({ profileId: schema.sessions.profileId, pseudo: schema.profiles.pseudo, expiresAt: schema.sessions.expiresAt })
      .from(schema.sessions)
      .innerJoin(schema.profiles, eq(schema.profiles.id, schema.sessions.profileId))
      .where(eq(schema.sessions.tokenHash, sha(token)));
    const r = rows[0];
    if (!r || r.expiresAt.getTime() < Date.now()) return null;
    return r;
  }

  async function newSession(profileId: number) {
    const token = randomBytes(32).toString('base64url');
    await db.insert(schema.sessions).values({ tokenHash: sha(token), profileId, expiresAt: new Date(Date.now() + SESSION_DAYS * 86400_000) });
    // ménage des sessions expirées
    await db.delete(schema.sessions).where(lt(schema.sessions.expiresAt, new Date()));
    return token;
  }

  const authLimit = { config: { rateLimit: { max: 15, timeWindow: '1 minute' } } };

  app.get('/api/health', async () => {
    await pool.query('select 1');
    return { ok: true };
  });

  app.post<{ Body: { pseudo?: string; pin?: string } }>('/api/auth/register', authLimit, async (req, reply) => {
    const pseudo = String(req.body?.pseudo ?? '').trim();
    const pin = String(req.body?.pin ?? '');
    if (!PSEUDO_RE.test(pseudo)) return reply.code(400).send({ error: 'Pseudo : 3 à 20 lettres, chiffres, espaces, - _ .' });
    if (!PIN_RE.test(pin)) return reply.code(400).send({ error: 'Le code PIN doit contenir 4 à 6 chiffres' });
    const exists = await db.select({ id: schema.profiles.id }).from(schema.profiles).where(sql`lower(${schema.profiles.pseudo}) = lower(${pseudo})`);
    if (exists.length) return reply.code(409).send({ error: 'Ce pseudo est déjà pris' });
    const [p] = await db.insert(schema.profiles).values({ pseudo, pinHash: await hashPin(pin), lastLoginAt: new Date() }).returning({ id: schema.profiles.id });
    const token = await newSession(p.id);
    return reply.code(201).send({ token, pseudo });
  });

  app.post<{ Body: { pseudo?: string; pin?: string } }>('/api/auth/login', authLimit, async (req, reply) => {
    const pseudo = String(req.body?.pseudo ?? '').trim();
    const pin = String(req.body?.pin ?? '');
    const lk = pseudo.toLowerCase();
    const f = failures.get(lk);
    if (f && f.until > Date.now()) return reply.code(429).send({ error: 'Trop d’essais. Réessayez dans quelques minutes.' });
    const rows = await db.select().from(schema.profiles).where(sql`lower(${schema.profiles.pseudo}) = lower(${pseudo})`);
    const p = rows[0];
    // blocage persistant en base (survit aux redémarrages), durée doublée à chaque nouveau blocage
    if (p?.lockedUntil && p.lockedUntil.getTime() > Date.now()) {
      const min = Math.ceil((p.lockedUntil.getTime() - Date.now()) / 60000);
      return reply.code(429).send({ error: `Profil bloqué après trop d’essais. Réessayez dans ${min} min.` });
    }
    if (!p || !(await verifyPin(pin, p.pinHash))) {
      await new Promise((r) => setTimeout(r, 250 + Math.random() * 250));
      if (p) {
        const n = p.failedAttempts + 1;
        const lock = n % 8 === 0 ? new Date(Date.now() + Math.min(24 * 60, 10 * 2 ** (n / 8 - 1)) * 60000) : null;
        await db.update(schema.profiles).set({ failedAttempts: n, ...(lock ? { lockedUntil: lock } : {}) }).where(eq(schema.profiles.id, p.id));
      } else {
        const cur = failures.get(lk) ?? { n: 0, until: 0 };
        cur.n += 1;
        if (cur.n >= 8) {
          cur.until = Date.now() + 10 * 60_000;
          cur.n = 0;
        }
        failures.set(lk, cur);
      }
      return reply.code(401).send({ error: 'Pseudo ou code PIN incorrect' });
    }
    failures.delete(lk);
    await db.update(schema.profiles).set({ lastLoginAt: new Date(), failedAttempts: 0, lockedUntil: null }).where(eq(schema.profiles.id, p.id));
    const token = await newSession(p.id);
    return { token, pseudo: p.pseudo };
  });

  app.post('/api/auth/logout', async (req) => {
    const h = req.headers.authorization;
    if (h?.startsWith('Bearer ')) await db.delete(schema.sessions).where(eq(schema.sessions.tokenHash, sha(h.slice(7))));
    return { ok: true };
  });

  app.get('/api/me', async (req, reply) => {
    const u = await auth(req);
    if (!u) return reply.code(401).send({ error: 'Non connecté' });
    return { pseudo: u.pseudo };
  });

  app.get('/api/saves', async (req, reply) => {
    const u = await auth(req);
    if (!u) return reply.code(401).send({ error: 'Non connecté' });
    const rows = await db
      .select({ id: schema.saves.id, lotId: schema.saves.lotId, familyName: schema.saves.familyName, money: schema.saves.money, day: schema.saves.day, members: schema.saves.members, updatedAt: schema.saves.updatedAt, shared: schema.saves.shared, likes: schema.saves.likes })
      .from(schema.saves)
      .where(eq(schema.saves.profileId, u.profileId))
      .orderBy(sql`${schema.saves.updatedAt} desc`);
    return rows;
  });

  app.post<{ Body: { state?: unknown } }>('/api/saves', async (req, reply) => {
    const u = await auth(req);
    if (!u) return reply.code(401).send({ error: 'Non connecté' });
    const state = req.body?.state;
    if (!validateState(state)) return reply.code(400).send({ error: 'Partie invalide' });
    if (!LOTS_BY_ID[state.lotId]) return reply.code(400).send({ error: 'Terrain inconnu' });
    sanitizeState(state);
    const chk = checkProgress(null, state, 0);
    state.unranked = chk.unranked || undefined;
    if (chk.unranked) req.log.warn({ profile: u.profileId, reasons: chk.reasons }, 'partie hors classement');
    const count = await db.select({ n: sql<number>`count(*)::int` }).from(schema.saves).where(eq(schema.saves.profileId, u.profileId));
    if ((count[0]?.n ?? 0) >= 12) return reply.code(400).send({ error: 'Nombre maximum de parties atteint' });
    const s = summarize(state);
    try {
      const [row] = await db
        .insert(schema.saves)
        .values({ profileId: u.profileId, lotId: state.lotId, familyName: s.familyName.slice(0, 120), money: s.money, day: s.day, members: s.members, state })
        .returning({ id: schema.saves.id, revision: schema.saves.revision });
      return reply.code(201).send(row);
    } catch (e) {
      if ((e as { code?: string; cause?: { code?: string } }).code === '23505' || (e as { cause?: { code?: string } }).cause?.code === '23505')
        return reply.code(409).send({ error: 'Ce terrain est déjà habité' });
      throw e;
    }
  });

  app.get<{ Params: { id: string } }>('/api/saves/:id', async (req, reply) => {
    const u = await auth(req);
    if (!u) return reply.code(401).send({ error: 'Non connecté' });
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: 'Identifiant invalide' });
    const rows = await db.select().from(schema.saves).where(and(eq(schema.saves.id, id), eq(schema.saves.profileId, u.profileId)));
    if (!rows[0]) return reply.code(404).send({ error: 'Partie introuvable' });
    return { id: rows[0].id, revision: rows[0].revision, state: rows[0].state };
  });

  app.put<{ Params: { id: string }; Body: { state?: unknown; revision?: number } }>('/api/saves/:id', async (req, reply) => {
    const u = await auth(req);
    if (!u) return reply.code(401).send({ error: 'Non connecté' });
    const id = Number(req.params.id);
    const state = req.body?.state;
    if (!Number.isInteger(id)) return reply.code(400).send({ error: 'Identifiant invalide' });
    if (!validateState(state)) return reply.code(400).send({ error: 'Partie invalide' });
    const rows = await db.select({ lotId: schema.saves.lotId, revision: schema.saves.revision, state: schema.saves.state, updatedAt: schema.saves.updatedAt }).from(schema.saves).where(and(eq(schema.saves.id, id), eq(schema.saves.profileId, u.profileId)));
    if (!rows[0]) return reply.code(404).send({ error: 'Partie introuvable' });
    if (rows[0].lotId !== state.lotId) return reply.code(400).send({ error: 'Terrain incohérent' });
    sanitizeState(state);
    if (typeof req.body.revision === 'number' && req.body.revision < rows[0].revision) return reply.code(409).send({ error: 'Une version plus récente existe (autre appareil ?)', revision: rows[0].revision });
    const prev = rows[0].state as GameState;
    const chk = checkProgress(prev, state, (Date.now() - new Date(rows[0].updatedAt).getTime()) / 1000);
    if (!chk.ok) return reply.code(400).send({ error: chk.error });
    state.unranked = chk.unranked || undefined;
    if (chk.reasons.length) req.log.warn({ profile: u.profileId, save: id, reasons: chk.reasons }, 'progression incohérente : partie hors classement');
    const s = summarize(state);
    const [row] = await db
      .update(schema.saves)
      .set({ state, money: s.money, day: s.day, members: s.members, familyName: s.familyName.slice(0, 120), updatedAt: new Date(), unranked: !!state.unranked, revision: sql`${schema.saves.revision} + 1` })
      .where(and(eq(schema.saves.id, id), eq(schema.saves.profileId, u.profileId)))
      .returning({ revision: schema.saves.revision });
    // défis hebdomadaires réussis (vérifiés ici, hors parties « hors classement »)
    if (!state.unranked && state.challenges?.week === weekNumber()) {
      const wins = challengeStatus(structuredClone(state)).filter((c) => c.done).map((c) => ({ profileId: u.profileId, week: state.challenges!.week, challengeId: c.def.id }));
      if (wins.length) await db.insert(schema.challengeWins).values(wins).onConflictDoNothing();
    }
    return { ...row, unranked: !!state.unranked };
  });

  // déménagement : la nouvelle partie est calculée par le serveur et remplace l'ancienne en une seule transaction
  app.post<{ Params: { id: string }; Body: { lotId?: string } }>('/api/saves/:id/relocate', async (req, reply) => {
    const u = await auth(req);
    if (!u) return reply.code(401).send({ error: 'Non connecté' });
    const id = Number(req.params.id);
    const lotId = String(req.body?.lotId ?? '');
    if (!Number.isInteger(id) || !LOTS_BY_ID[lotId]) return reply.code(400).send({ error: 'Demande invalide' });
    const rows = await db.select().from(schema.saves).where(and(eq(schema.saves.id, id), eq(schema.saves.profileId, u.profileId)));
    if (!rows[0]) return reply.code(404).send({ error: 'Partie introuvable' });
    let ns: GameState;
    try {
      ns = sanitizeState(relocate(rows[0].state as GameState, lotId));
    } catch (e) {
      return reply.code(400).send({ error: (e as Error).message });
    }
    const s = summarize(ns);
    try {
      const row = await db.transaction(async (tx) => {
        const [r] = await tx.insert(schema.saves)
          .values({ profileId: u.profileId, lotId: ns.lotId, familyName: s.familyName.slice(0, 120), money: s.money, day: s.day, members: s.members, state: ns, shared: rows[0].shared, unranked: !!ns.unranked })
          .returning({ id: schema.saves.id, revision: schema.saves.revision });
        await tx.delete(schema.saves).where(and(eq(schema.saves.id, id), eq(schema.saves.profileId, u.profileId)));
        return r;
      });
      return reply.code(201).send({ ...row, state: ns });
    } catch (e) {
      if ((e as { code?: string; cause?: { code?: string } }).code === '23505' || (e as { cause?: { code?: string } }).cause?.code === '23505')
        return reply.code(409).send({ error: 'Ce terrain est déjà habité' });
      throw e;
    }
  });

  // ——————————————————— Version 5 : partage, galerie, amis, défis
  const saveOf = async (profileId: number, idRaw: string) => {
    const id = Number(idRaw);
    if (!Number.isInteger(id)) return null;
    const rows = await db.select({ id: schema.saves.id, day: schema.saves.day }).from(schema.saves).where(and(eq(schema.saves.id, id), eq(schema.saves.profileId, profileId)));
    return rows[0] ?? null;
  };
  const publicCols = {
    id: schema.saves.id, lotId: schema.saves.lotId, familyName: schema.saves.familyName, day: schema.saves.day, members: schema.saves.members,
    likes: schema.saves.likes, pseudo: schema.profiles.pseudo, updatedAt: schema.saves.updatedAt,
  };

  app.put<{ Params: { id: string }; Body: { shared?: boolean } }>('/api/saves/:id/share', async (req, reply) => {
    const u = await auth(req);
    if (!u) return reply.code(401).send({ error: 'Non connecté' });
    const sv = await saveOf(u.profileId, req.params.id);
    if (!sv) return reply.code(404).send({ error: 'Partie introuvable' });
    await db.update(schema.saves).set({ shared: !!req.body?.shared }).where(eq(schema.saves.id, sv.id));
    return { shared: !!req.body?.shared };
  });

  app.get<{ Querystring: { sort?: string } }>('/api/gallery', async (req, reply) => {
    const u = await auth(req);
    if (!u) return reply.code(401).send({ error: 'Non connecté' });
    const order = req.query.sort === 'likes' ? [desc(schema.saves.likes), desc(schema.saves.updatedAt)] : [desc(schema.saves.updatedAt)];
    const rows = await db.select(publicCols).from(schema.saves).innerJoin(schema.profiles, eq(schema.profiles.id, schema.saves.profileId))
      .where(eq(schema.saves.shared, true)).orderBy(...order).limit(40);
    const mine = await db.select({ saveId: schema.likes.saveId }).from(schema.likes).where(eq(schema.likes.profileId, u.profileId));
    const liked = new Set(mine.map((x) => x.saveId));
    return rows.map((r) => ({ ...r, liked: liked.has(r.id) }));
  });

  app.get<{ Params: { pseudo: string } }>('/api/players/:pseudo', async (req, reply) => {
    const u = await auth(req);
    if (!u) return reply.code(401).send({ error: 'Non connecté' });
    const pseudo = String(req.params.pseudo ?? '').trim().slice(0, 24);
    const p = await db.select({ id: schema.profiles.id, pseudo: schema.profiles.pseudo }).from(schema.profiles).where(sql`lower(${schema.profiles.pseudo}) = lower(${pseudo})`);
    if (!p[0]) return reply.code(404).send({ error: 'Joueur introuvable' });
    const rows = await db.select(publicCols).from(schema.saves).innerJoin(schema.profiles, eq(schema.profiles.id, schema.saves.profileId))
      .where(and(eq(schema.saves.profileId, p[0].id), eq(schema.saves.shared, true))).orderBy(desc(schema.saves.updatedAt));
    return { pseudo: p[0].pseudo, saves: rows };
  });

  app.get<{ Params: { id: string } }>('/api/gallery/:id', async (req, reply) => {
    const u = await auth(req);
    if (!u) return reply.code(401).send({ error: 'Non connecté' });
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: 'Identifiant invalide' });
    const rows = await db.select({ ...publicCols, state: schema.saves.state }).from(schema.saves).innerJoin(schema.profiles, eq(schema.profiles.id, schema.saves.profileId))
      .where(and(eq(schema.saves.id, id), eq(schema.saves.shared, true)));
    if (!rows[0]) return reply.code(404).send({ error: 'Cette maison n’est pas partagée' });
    const st = sanitizeState(rows[0].state as GameState);
    st.mail = [];
    st.log = [];
    return { ...rows[0], state: st };
  });

  app.post<{ Params: { id: string } }>('/api/gallery/:id/like', async (req, reply) => {
    const u = await auth(req);
    if (!u) return reply.code(401).send({ error: 'Non connecté' });
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: 'Identifiant invalide' });
    const ok = await db.select({ id: schema.saves.id, owner: schema.saves.profileId }).from(schema.saves).where(and(eq(schema.saves.id, id), eq(schema.saves.shared, true)));
    if (!ok[0]) return reply.code(404).send({ error: 'Maison introuvable' });
    if (ok[0].owner === u.profileId) return reply.code(400).send({ error: 'On ne peut pas aimer sa propre maison' });
    const ins = await db.insert(schema.likes).values({ profileId: u.profileId, saveId: id }).onConflictDoNothing().returning({ saveId: schema.likes.saveId });
    if (ins.length) await db.update(schema.saves).set({ likes: sql`${schema.saves.likes} + 1` }).where(eq(schema.saves.id, id));
    const [r] = await db.select({ likes: schema.saves.likes }).from(schema.saves).where(eq(schema.saves.id, id));
    return { likes: r.likes, liked: true };
  });

  app.get('/api/challenges', async (req, reply) => {
    const u = await auth(req);
    if (!u) return reply.code(401).send({ error: 'Non connecté' });
    const week = weekNumber();
    const counts = await db.select({ id: schema.challengeWins.challengeId, n: sql<number>`count(*)::int` }).from(schema.challengeWins).where(eq(schema.challengeWins.week, week)).groupBy(schema.challengeWins.challengeId);
    const top = await db.select({ pseudo: schema.profiles.pseudo, n: sql<number>`count(*)::int` }).from(schema.challengeWins).innerJoin(schema.profiles, eq(schema.profiles.id, schema.challengeWins.profileId))
      .where(eq(schema.challengeWins.week, week)).groupBy(schema.profiles.pseudo).orderBy(desc(sql`count(*)`), schema.profiles.pseudo).limit(10);
    const mine = await db.select({ id: schema.challengeWins.challengeId }).from(schema.challengeWins).where(and(eq(schema.challengeWins.week, week), eq(schema.challengeWins.profileId, u.profileId)));
    const ends = (week + 1) * 7 * 86400000 - 3 * 86400000;
    return { week, ends, challenges: weekChallenges(week).map((c) => ({ id: c.id, icon: c.icon, label: c.label, winners: counts.find((x) => x.id === c.id)?.n ?? 0, mine: mine.some((m) => m.id === c.id) })), top };
  });

  app.delete<{ Params: { id: string } }>('/api/saves/:id', async (req, reply) => {
    const u = await auth(req);
    if (!u) return reply.code(401).send({ error: 'Non connecté' });
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: 'Identifiant invalide' });
    await db.delete(schema.saves).where(and(eq(schema.saves.id, id), eq(schema.saves.profileId, u.profileId)));
    return { ok: true };
  });

  if (opts.staticDir && existsSync(opts.staticDir)) {
    await app.register(fastifyStatic, {
      root: path.resolve(opts.staticDir), wildcard: true, maxAge: '1h',
      // le service worker et le manifeste doivent toujours être frais
      setHeaders: (res, file) => {
        if (/(sw\.js|manifest\.webmanifest|index\.html)$/.test(file)) res.header('cache-control', 'no-cache');
      },
    });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/')) return reply.code(404).send({ error: 'Introuvable' });
      return reply.type('text/html').sendFile('index.html', { maxAge: 0 });
    });
  }

  app.addHook('onClose', async () => {
    await pool.end();
  });

  return { app, pool, db };
}
