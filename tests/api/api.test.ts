import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { fileURLToPath } from 'node:url';
import { buildApp, hashPin, verifyPin } from '../../server/src/app';
import { newGame, randomDraft, serialize } from '@sams/shared';
import type { FastifyInstance } from 'fastify';

const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL ?? 'postgres://sams:sams@localhost:5432/sams_test';
let app: FastifyInstance;

async function ensureDb() {
  // crée la base de test si besoin (en local)
  const pg = await import('pg');
  const u = new URL(url);
  const dbName = u.pathname.slice(1);
  u.pathname = '/postgres';
  const c = new pg.default.Client({ connectionString: u.toString() });
  try {
    await c.connect();
    const r = await c.query('select 1 from pg_database where datname = $1', [dbName]);
    if (!r.rowCount) await c.query(`create database "${dbName}"`);
  } catch {
    /* la base existe déjà (CI) */
  } finally {
    await c.end().catch(() => null);
  }
}

beforeAll(async () => {
  await ensureDb();
  const built = await buildApp({ databaseUrl: url, migrationsDir: fileURLToPath(new URL('../../server/drizzle', import.meta.url)) });
  app = built.app;
  await built.pool.query('truncate sessions, saves, profiles restart identity cascade');
});
afterAll(async () => {
  await app?.close();
});

const game = () => serialize(newGame('lilas-3', [{ name: 'Api', members: [randomDraft('Api')] }]));

async function register(pseudo: string, pin = '1234') {
  const r = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { pseudo, pin }, remoteAddress: `10.9.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` });
  return { status: r.statusCode, body: r.json() as { token: string; error?: string } };
}
const auth = (t: string) => ({ authorization: `Bearer ${t}` });

describe('PIN', () => {
  it('hachage et vérification', async () => {
    const h = await hashPin('4321');
    expect(h).not.toContain('4321');
    expect(await verifyPin('4321', h)).toBe(true);
    expect(await verifyPin('1234', h)).toBe(false);
  });
});

describe('API profils', () => {
  it('santé', async () => {
    const r = await app.inject({ url: '/api/health' });
    expect(r.json()).toEqual({ ok: true });
  });

  it('inscription, doublon insensible à la casse, validation', async () => {
    expect((await register('Alice')).status).toBe(201);
    expect((await register('alice')).status).toBe(409);
    expect((await register('ab')).status).toBe(400);
    expect((await register('Bob', '12')).status).toBe(400);
    expect((await register('Bob', 'abcd')).status).toBe(400);
  });

  it('connexion, mauvais PIN, verrouillage', async () => {
    await register('Carole', '9876');
    const ok = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { pseudo: 'carole', pin: '9876' } });
    expect(ok.statusCode).toBe(200);
    const me = await app.inject({ url: '/api/me', headers: auth(ok.json().token) });
    expect(me.json().pseudo).toBe('Carole');
    const bad = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { pseudo: 'Carole', pin: '0000' } });
    expect(bad.statusCode).toBe(401);
    for (let i = 0; i < 8; i++) await app.inject({ method: 'POST', url: '/api/auth/login', payload: { pseudo: 'Dan', pin: '0000' }, remoteAddress: `10.0.0.${i}` });
    const locked = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { pseudo: 'Dan', pin: '0000' }, remoteAddress: '10.0.1.1' });
    expect(locked.statusCode).toBe(429);
  });

  it('déconnexion invalide la session', async () => {
    const { body } = await register('Eve');
    await app.inject({ method: 'POST', url: '/api/auth/logout', headers: auth(body.token), payload: {} });
    const me = await app.inject({ url: '/api/me', headers: auth(body.token) });
    expect(me.statusCode).toBe(401);
  });
});

describe('API sauvegardes', () => {
  it('cycle complet : créer, lister, charger, mettre à jour, conflit, supprimer', async () => {
    const { body } = await register('Fanny');
    const t = body.token;
    const st = game();
    const c = await app.inject({ method: 'POST', url: '/api/saves', headers: auth(t), payload: { state: st } });
    expect(c.statusCode).toBe(201);
    const { id, revision } = c.json();
    // même terrain : refusé
    const dup = await app.inject({ method: 'POST', url: '/api/saves', headers: auth(t), payload: { state: st } });
    expect(dup.statusCode).toBe(409);
    const list = await app.inject({ url: '/api/saves', headers: auth(t) });
    expect(list.json()).toHaveLength(1);
    expect(list.json()[0].familyName).toBe('Api');
    st.time.day = 3;
    const up = await app.inject({ method: 'PUT', url: `/api/saves/${id}`, headers: auth(t), payload: { state: st, revision } });
    expect(up.statusCode).toBe(200);
    expect(up.json().revision).toBe(revision + 1);
    const stale = await app.inject({ method: 'PUT', url: `/api/saves/${id}`, headers: auth(t), payload: { state: st, revision } });
    expect(stale.statusCode).toBe(409);
    const got = await app.inject({ url: `/api/saves/${id}`, headers: auth(t) });
    expect(got.json().state.time.day).toBe(3);
    // un autre joueur ne voit pas cette partie
    const other = await register('Gaston');
    expect((await app.inject({ url: `/api/saves/${id}`, headers: auth(other.body.token) })).statusCode).toBe(404);
    expect((await app.inject({ method: 'DELETE', url: `/api/saves/${id}`, headers: auth(t) })).statusCode).toBe(200);
    expect((await app.inject({ url: '/api/saves', headers: auth(t) })).json()).toHaveLength(0);
  });

  it('refuse les parties invalides et les accès anonymes', async () => {
    const { body } = await register('Hugo');
    expect((await app.inject({ method: 'POST', url: '/api/saves', headers: auth(body.token), payload: { state: { v: 2 } } })).statusCode).toBe(400);
    expect((await app.inject({ url: '/api/saves' })).statusCode).toBe(401);
    expect((await app.inject({ url: '/api/saves', headers: auth('faux') })).statusCode).toBe(401);
  });
});

describe('sous-chemin /sams', () => {
  it('répond sous le préfixe configuré', async () => {
    const built = await buildApp({ databaseUrl: url, basePath: '/sams' });
    const r = await built.app.inject({ url: '/sams/api/health' });
    expect(r.json()).toEqual({ ok: true });
    expect((await built.app.inject({ url: '/api/health' })).statusCode).toBe(200);
    await built.app.close();
  });
});

describe('sécurité', () => {
  it('blocage persistant après 8 PIN erronés sur un profil existant', async () => {
    await register('Ines', '1357');
    for (let i = 0; i < 8; i++) await app.inject({ method: 'POST', url: '/api/auth/login', payload: { pseudo: 'Ines', pin: '0000' }, remoteAddress: `10.1.0.${i}` });
    const r = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { pseudo: 'Ines', pin: '1357' }, remoteAddress: '10.1.1.1' });
    expect(r.statusCode).toBe(429);
    expect(r.json().error).toMatch(/bloqué/);
  });

  it('une sauvegarde piégée est nettoyée (couleurs, styles, textes)', async () => {
    const { body } = await register('Jules');
    const st = game();
    const evil = '"/><script>alert(1)</script>';
    st.sims[0].appearance.hairColor = evil;
    st.sims[0].appearance.hairStyle = evil;
    st.sims[0].firstName = `<img src=x onerror=alert(1)>`;
    st.households[0].name = '<b>pirate</b>';
    st.objects[0].color = 'red;background:url(x)';
    const c = await app.inject({ method: 'POST', url: '/api/saves', headers: auth(body.token), payload: { state: st } });
    expect(c.statusCode).toBe(201);
    const got = (await app.inject({ url: `/api/saves/${c.json().id}`, headers: auth(body.token) })).json().state;
    const txt = JSON.stringify(got);
    expect(txt).not.toContain('<script');
    expect(txt).not.toContain('<img');
    expect(got.sims[0].appearance.hairColor).toMatch(/^#[0-9a-f]{6}$/i);
    expect(got.sims[0].appearance.hairStyle).toBe('court');
    expect(got.objects[0].color).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it('en-têtes de sécurité (CSP, anti-iframe)', async () => {
    const r = await app.inject({ url: '/api/health' });
    expect(r.headers['content-security-policy']).toContain("script-src 'self'");
    expect(r.headers['x-content-type-options']).toBe('nosniff');
  });
});

describe('V4.5', () => {
  it('déménagement atomique et cohérence de progression', async () => {
    const { body } = await register('Demenageur' + Math.floor(Math.random() * 1e6));
    const g = game();
    g.households[0].money = 0;
    const c = await app.inject({ method: 'POST', url: '/api/saves', headers: auth(body.token), payload: { state: g } });
    expect(c.statusCode).toBe(201);
    const id = c.json().id;
    // temps qui recule : refusé
    const back = structuredClone(g); back.time.day = g.time.day - 1;
    expect((await app.inject({ method: 'PUT', url: `/api/saves/${id}`, headers: auth(body.token), payload: { state: back } })).statusCode).toBe(400);
    // fortune soudaine : acceptée mais hors classement
    const rich = structuredClone(g); rich.households[0].money = 900000;
    const p = await app.inject({ method: 'PUT', url: `/api/saves/${id}`, headers: auth(body.token), payload: { state: rich } });
    expect(p.json().unranked).toBe(true);
    // déménagement : une seule partie à la fin, toujours hors classement
    const m = await app.inject({ method: 'POST', url: `/api/saves/${id}/relocate`, headers: auth(body.token), payload: { lotId: 'domaine' } });
    expect(m.statusCode).toBe(201);
    expect(m.json().state.lotId).toBe('domaine');
    expect(m.json().state.unranked).toBe(true);
    const list = await app.inject({ method: 'GET', url: '/api/saves', headers: auth(body.token) });
    expect(list.json().filter((x: { lotId: string }) => x.lotId === 'lilas-3' || x.lotId === 'domaine').map((x: { lotId: string }) => x.lotId)).toEqual(['domaine']);
  });
});

describe('V5 social', () => {
  it('partage, galerie, visite, j’aime, défis', async () => {
    const a = await register('Alice' + Math.floor(Math.random() * 1e6));
    const b = await register('Bob' + Math.floor(Math.random() * 1e6));
    const c = await app.inject({ method: 'POST', url: '/api/saves', headers: auth(a.body.token), payload: { state: game() } });
    const id = c.json().id;
    // privée : invisible
    expect((await app.inject({ method: 'GET', url: `/api/gallery/${id}`, headers: auth(b.body.token) })).statusCode).toBe(404);
    expect((await app.inject({ method: 'PUT', url: `/api/saves/${id}/share`, headers: auth(b.body.token), payload: { shared: true } })).statusCode).toBe(404);
    expect((await app.inject({ method: 'PUT', url: `/api/saves/${id}/share`, headers: auth(a.body.token), payload: { shared: true } })).json().shared).toBe(true);
    const gal = (await app.inject({ method: 'GET', url: '/api/gallery', headers: auth(b.body.token) })).json();
    expect(gal.some((x: { id: number }) => x.id === id)).toBe(true);
    const pl = (await app.inject({ method: 'GET', url: `/api/players/${encodeURIComponent((a.body as { pseudo?: string }).pseudo ?? '')}`, headers: auth(b.body.token) }));
    expect(pl.statusCode).toBe(200);
    const v = (await app.inject({ method: 'GET', url: `/api/gallery/${id}`, headers: auth(b.body.token) })).json();
    expect(v.state.lotId).toBe('lilas-3');
    expect(v.state.mail).toEqual([]);
    // j'aime : une seule fois, pas pour soi
    expect((await app.inject({ method: 'POST', url: `/api/gallery/${id}/like`, headers: auth(b.body.token) })).json().likes).toBe(1);
    expect((await app.inject({ method: 'POST', url: `/api/gallery/${id}/like`, headers: auth(b.body.token) })).json().likes).toBe(1);
    expect((await app.inject({ method: 'POST', url: `/api/gallery/${id}/like`, headers: auth(a.body.token) })).statusCode).toBe(400);
    // défis
    const w = (await app.inject({ method: 'GET', url: '/api/challenges', headers: auth(a.body.token) })).json();
    expect(w.challenges.length).toBe(3);
  });
});
