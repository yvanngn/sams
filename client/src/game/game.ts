// Contrôleur principal du jeu : boucle, modes (vie / construction / achat), sauvegarde.
import {
  tick, serialize, migrate, availableActions, queueAction, goTo, objTiles, CATALOG_BY_ID, simById, householdOf,
  findFloor, inLot, actionLabel, settings, getRel, bubble, inviteNeighbor, buildTown, startTownOuting, endTownOuting, recoverTownOuting, PLACES, type TownPlace, type GameState, type Sim, type GameEvent, PRODUCTS_BY_ID,
} from '@sams/shared';
import { World } from './render';
import { attachInput, type InputHandler } from './input';
import { showWheel, closeWheel, type WheelOption } from './wheel';
import { createHud, type Hud } from './hud';
import { BuildTools } from './buildmode';
import { openPanel } from './panels';
import { api, ApiError } from '../api';
import { h, toast, sheet } from '../ui/dom';
import { nav } from '../main';
import { loadLocal, storeLocal } from '../offline';
import { notify } from '../notify';
import { syncChallenges, buildRoom, floorRect, placeObject } from '@sams/shared';
import { sound } from '../audio';

export type Mode = 'vie' | 'construction' | 'achat';
export const SPEEDS = [0, 1, 3, 10];
const ULTRA = 45;

export class Game {
  world = new World();
  mode: Mode = 'vie';
  speedIndex = 1;
  ultra = false;
  hud!: Hud;
  build!: BuildTools;
  lastSave = performance.now();
  saving = false;
  dirty = false;
  disposed = false;
  private detach: (() => void)[] = [];
  hover: { x: number; y: number } | null = null;
  private wasNight: boolean | null = null;
  private lastInput = performance.now();
  private fullFps = 60;

  isNight() {
    const m = this.state.time.minute;
    return m >= 21 * 60 || m < 6 * 60;
  }

  /** visite en lecture seule de la maison d'un autre joueur (version 5) */
  offline = false;
  /** maison pendant une sortie visible (this.state = le lieu public) */
  home?: GameState;
  private townBanner?: HTMLElement;
  visit?: { pseudo: string; likes: number; liked: boolean; owner: string };

  constructor(public el: HTMLElement, public saveId: number, public state: GameState, public revision: number) {}

  get household() {
    return this.state.households.find((h) => h.id === this.state.activeHousehold) ?? this.state.households[0];
  }
  get selected(): Sim | undefined {
    return simById(this.state, this.state.selectedSim);
  }
  members() {
    return this.state.sims.filter((s) => s.householdId === this.household.id);
  }

  async start() {
    this.state = migrate(this.state);
    // sauvegarde locale plus récente (fermeture brutale) ?
    if (!this.visit) recoverTownOuting(this.state);
    if (!this.visit) {
      // copie locale plus récente (fermeture brutale, partie jouée hors ligne) ?
      const b = loadLocal(this.saveId);
      if (b && !b.synced && b.rev >= this.revision && b.state.stats.playMinutes > this.state.stats.playMinutes) {
        this.state = migrate(b.state);
        this.dirty = true;
        this.lastSave = 0;
      }
      const online = () => { if (this.dirty) this.save(true); };
      window.addEventListener('online', online);
      this.detach.push(() => window.removeEventListener('online', online));
    }
    if (!this.selected || this.selected.householdId !== this.household.id) this.state.selectedSim = this.members()[0]?.id;
    await this.world.init(this.el);
    this.world.selectedSim = this.state.selectedSim;
    const sel = this.selected;
    this.world.fitLot(this.state);
    if (sel && this.world.cam.scale.x < 0.85) this.world.centerOn(sel.pos.x, sel.pos.y, sel.pos.l, 0.95);
    if (sel && this.state.lot.kind === 'immeuble') {
      this.world.viewLevel = sel.pos.l;
      this.world.centerOn(sel.pos.x, sel.pos.y, sel.pos.l, 1);
    }
    this.build = new BuildTools(this);
    this.hud = createHud(this);
    this.detach.push(attachInput(this.world.app.canvas, this.world, () => this.inputHandler()));
    // économie d'énergie : moins d'images par seconde quand rien ne bouge
    const wake = () => {
      this.lastInput = performance.now();
      if (this.world.app.ticker.maxFPS !== this.fullFps) this.world.app.ticker.maxFPS = this.fullFps;
    };
    for (const ev of ['pointerdown', 'pointermove', 'wheel', 'keydown'] as const) this.el.addEventListener(ev, wake, { passive: true });
    this.fullFps = matchMedia('(pointer: coarse)').matches ? 50 : 60;
    this.world.app.ticker.add((t) => this.loop(t.deltaMS / 1000));
    const vis = () => {
      if (document.visibilityState === 'hidden') {
        this.save(true);
        // notifications activées : le temps continue en arrière-plan (au ralenti si le navigateur l'impose)
        if (notify.enabled && !this.visit && !this.bgTimer) {
          let last = performance.now();
          this.bgTimer = window.setInterval(() => {
            const now = performance.now();
            this.bgStep(Math.min(5, (now - last) / 1000));
            last = now;
          }, 1000);
        }
      } else if (this.bgTimer) {
        clearInterval(this.bgTimer);
        this.bgTimer = 0;
      }
    };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('pagehide', vis);
    this.detach.push(() => document.removeEventListener('visibilitychange', vis), () => window.removeEventListener('pagehide', vis), () => clearInterval(this.bgTimer));
    sound.setMusic('vie');
    if (this.visit) this.el.classList.add('visiting');
    else if (this.state.time.day === 0 && this.state.stats.playMinutes < 1) this.welcome();
  }

  dispose() {
    this.disposed = true;
    sound.stopAmbience();
    sound.setMusic('menu');
    closeWheel();
    this.detach.forEach((d) => d());
    this.world.destroy();
  }

  private welcome() {
    const s = sheet(this.el, `Bienvenue, famille ${this.household.name} !`);
    s.body.append(
      h('p', {}, 'Voici quelques conseils pour bien démarrer à Balouville :'),
      h('div', { class: 'list' },
        ...[
          ['👆', 'Touchez un objet ou un personnage', 'pour ouvrir la roue d’actions.'],
          ['👣', 'Touchez le sol', 'pour y envoyer le personnage sélectionné.'],
          ['🤏', 'Pincez avec deux doigts', 'pour zoomer, glissez pour vous déplacer.'],
          ['📬', 'La boîte aux lettres', 'contient le journal et ses offres d’emploi.'],
          ['🔨', 'Mode Construction', 'pour bâtir votre maison (le temps est en pause).'],
          ['🛋️', 'Mode Achat', 'pour la meubler. Le catalogue s’agrandit avec vos gains !'],
        ].map(([e, t, d]) => h('div', { class: 'item' }, h('div', { class: 'emo' }, e), h('div', { class: 'txt' }, h('b', {}, t), h('small', {}, d)))),
      ),
      h('div', { class: 'sectitle' }, 'Comment voulez-vous jouer ?'),
      h('div', { class: 'row' },
        h('button', { class: 'btn light grow', onclick: () => { this.setGameMode('libre'); s.close(); } }, '🌿 Libre'),
        h('button', { class: 'btn light grow', onclick: () => { this.setGameMode('activite'); s.close(); } }, '💼 Activité'),
      ),
      h('p', { class: 'muted', style: 'font-size:13px' }, 'Libre : le travail se fait tout seul. Activité : vous gérez les décisions au travail (+5 % de salaire). Modifiable à tout moment dans ☰ → Réglages.'),
      h('button', { class: 'btn block sun', onclick: () => s.close() }, 'C’est parti !'),
    );
  }

  inputHandler(): InputHandler {
    if (this.mode !== 'vie') return this.build;
    return {
      wantsDrag: () => false,
      tap: (x, y) => this.liveTap(x, y),
      hover: (x, y) => {
        const t = this.world.screenToTile(x, y);
        this.hover = inLot(this.state, Math.floor(t.fx), Math.floor(t.fy)) ? { x: Math.floor(t.fx), y: Math.floor(t.fy) } : null;
      },
    };
  }

  // ——— boucle
  loop(dt: number) {
    if (this.disposed) return;
    dt = Math.min(dt, 0.25);
    const allAway = this.members().every((s) => s.away || sleepingNow(s));
    if (this.ultra && !allAway) {
      this.ultra = false;
      toast('Retour à la vitesse normale');
    }
    const speed = this.mode === 'vie' ? (this.ultra ? ULTRA : SPEEDS[this.speedIndex]) : 0;
    if (speed === 0 && performance.now() - this.lastInput > 3000 && this.world.app.ticker.maxFPS !== 15) this.world.app.ticker.maxFPS = 15;
    else if (speed > 0 && this.world.app.ticker.maxFPS === 15) this.world.app.ticker.maxFPS = this.fullFps;
    if (speed > 0) {
      tick(this.state, dt * speed);
      this.tickHome(dt * speed);
      this.dirty = true;
      this.handleEvents();
    }
    this.updatePassersby(dt, speed);
    this.world.frame(this.state, dt * (speed > 0 ? Math.min(2, 0.6 + speed * 0.15) : 1), this.passersby);
    this.world.drawOverlay(this.state, this.mode === 'vie' ? null : this.build.ghost, this.mode === 'vie' ? null : this.build.hoverTile);
    this.hud.update(dt);
    const night = this.isNight();
    if (night !== this.wasNight) {
      this.wasNight = night;
      sound.setAmbience(night);
      if (this.mode === 'vie') sound.setMusic(night ? 'nuit' : 'vie');
    }
    if (performance.now() - this.lastSave > 45_000 && this.dirty) this.save();
  }

  /** la maison continue de vivre pendant la sortie (autres membres, heure) */
  private tickHome(minutes: number) {
    if (!this.home) return;
    tick(this.home, minutes);
    for (const ev of this.home.pending ?? []) if (ev.type === 'toast' && ev.kind !== 'info') toast(ev.text, ev.kind);
    this.home.pending = [];
    // fin de la sortie (durée maximale atteinte)
    const back = this.state.sims.some((s) => !s.visitor && !this.home!.sims.find((x) => x.id === s.id)?.away);
    if (back) {
      toast('⏰ Il est temps de rentrer à la maison');
      this.leaveTown();
    }
  }

  /** sortie visible : parc, café, salle de sport */
  goToTown(place: TownPlace, simIds: string[]) {
    if (this.home || this.visit) return;
    const err = startTownOuting(this.state, place, simIds);
    if (err) return toast(err, 'alerte');
    closeWheel();
    if (this.mode !== 'vie') this.setMode('vie');
    this.home = this.state;
    this.state = buildTown(this.home, place, simIds);
    this.world.viewLevel = 0;
    this.world.selectedSim = this.state.selectedSim;
    this.world.structureDirty = true;
    this.world.fitLot(this.state);
    this.el.classList.add('in-town');
    const p = PLACES.find((x) => x.id === place)!;
    this.townBanner = h('div', { class: 'visit-banner town-banner' },
      h('div', { class: 'txt' }, h('b', {}, `${p.icon} ${p.label}`), h('small', {}, 'Sortie en ville · jusqu’à 6 h')),
      h('button', { class: 'btn small', 'data-testid': 'leave-town', onclick: () => this.leaveTown() }, '🏠 Rentrer'));
    this.el.append(this.townBanner);
    sound.play('car');
    this.hud.refresh();
    this.save(true);
  }

  leaveTown() {
    if (!this.home) return;
    closeWheel();
    endTownOuting(this.home, this.state);
    this.state = this.home;
    this.home = undefined;
    this.townBanner?.remove();
    this.townBanner = undefined;
    this.el.classList.remove('in-town');
    this.world.structureDirty = true;
    this.world.fitLot(this.state);
    if (!this.selected || this.selected.householdId !== this.household.id) this.state.selectedSim = this.members()[0]?.id;
    this.world.selectedSim = this.state.selectedSim;
    this.hud.refresh();
    this.dirty = true;
    this.save(true);
  }

  // ——— voisins qui passent sur le trottoir (version 6)
  passersby: Sim[] = [];
  private passerbyClock = 0;

  private updatePassersby(dt: number, speed: number) {
    if (this.visit) return;
    const st = this.state;
    const hr = st.time.minute / 60;
    const tilesPerSec = speed > 0 ? 0.9 + Math.min(speed, 10) * 0.12 : 0;
    for (const p of this.passersby) {
      const vx = p.dir === 1 ? 1 : -1;
      p.pos.x += vx * tilesPerSec * dt;
      p.path = [{ x: Math.floor(p.pos.x), y: Math.floor(p.pos.y), l: 0 }];
    }
    this.passersby = this.passersby.filter((p) => p.pos.x > -8 && p.pos.x < st.lot.w + 8);
    if (speed <= 0 || hr < 7 || hr > 21 || this.passersby.length >= 2) return;
    this.passerbyClock += dt * speed;
    if (this.passerbyClock < 12) return; // au plus un passant toutes les 12 minutes de jeu
    if (Math.random() > 0.15) return;
    this.passerbyClock = 0;
    const pool = st.neighbors.filter((n) => !st.sims.some((s) => s.id === n.id) && !this.passersby.some((p) => p.id === n.id) && n.stage !== 'bebe');
    if (!pool.length) return;
    const n = pool[Math.floor(Math.random() * pool.length)];
    const right = Math.random() < 0.5;
    const y = st.lot.h + (Math.random() < 0.5 ? 0.5 : 3.5);
    this.passersby.push({
      id: n.id, householdId: 'passants', firstName: n.firstName, lastName: n.lastName, gender: n.gender, age: n.age, stage: n.stage,
      appearance: n.appearance, tastes: n.tastes, kindness: n.kindness,
      needs: { faim: 80, soif: 80, energie: 80, hygiene: 80, distraction: 70, social: 60 },
      skills: { cuisine: 0, bricolage: 0, peinture: 0, musique: 0, ecriture: 0, informatique: 0, charisme: 0, sport: 0, sculpture: 0, jonglage: 0, jardinage: 0 },
      pos: { x: right ? -7 : st.lot.w + 7, y, l: 0 }, dir: right ? 1 : -1, back: !right,
      path: [{ x: 0, y: Math.floor(y), l: 0 }], queue: [{ uid: 'passe', def: '__aller', started: false } as Sim['queue'][number]], moodlets: [], careToday: 0, careSamples: 0,
    } as Sim);
  }

  private passerbyWheel(p: Sim, sx: number, sy: number) {
    const sel = this.selected;
    const opts: WheelOption[] = [
      { icon: '👋', label: 'Saluer', enabled: !!sel && !sel.away, onClick: () => {
        if (!sel) return;
        const r = getRel(this.state, sel.id, p.id);
        r.amitie = Math.min(100, r.amitie + 4);
        if (r.statut === 'inconnus') r.statut = 'connaissances';
        bubble(this.state, sel, '👋', 10);
        toast(`${sel.firstName} salue ${p.firstName} ${p.lastName}`);
      } },
      { icon: '🚪', label: 'Inviter à entrer', enabled: !this.home, reason: 'Pas pendant une sortie', onClick: () => {
        const err = inviteNeighbor(this.state, p.id);
        if (err) return toast(err, 'alerte');
        const v = simById(this.state, p.id);
        if (v) v.pos = { x: Math.max(0, Math.min(this.state.lot.w - 1, Math.floor(p.pos.x))) + 0.5, y: this.state.lot.h - 0.5, l: 0 };
        this.passersby = this.passersby.filter((x) => x !== p);
      } },
    ];
    showWheel(this.el, sx, sy, `${p.firstName} passe par là`, opts, (t) => toast(t));
  }

  private bgTimer = 0;
  private notified: Record<string, string> = {};

  /** une seconde de jeu en arrière-plan (pas de rendu) */
  private bgStep(dt: number) {
    if (this.disposed || this.mode !== 'vie') return;
    const speed = SPEEDS[this.speedIndex] || 0;
    if (speed <= 0) return;
    tick(this.state, dt * speed);
    this.tickHome(dt * speed);
    this.dirty = true;
    this.handleEvents();
    if (performance.now() - this.lastSave > 45_000) this.save();
  }

  /** événements à signaler par notification quand le jeu n'est pas à l'écran */
  private checkNotify() {
    for (const s of this.members()) {
      const st = s.away?.reason === 'travail' ? (s.work?.event ? 'decision' : 'travail') : s.away?.reason === 'ecole' ? 'ecole' : s.needs.faim < 12 ? 'faim' : 'maison';
      const prev = this.notified[s.id];
      this.notified[s.id] = st;
      if (!prev || prev === st || !notify.enabled) continue;
      if (prev === 'travail' || prev === 'decision') {
        if (st === 'maison') notify.send(`🏠 ${s.firstName} rentre du travail`, `${s.firstName} est de retour à la maison.`, `retour-${s.id}`);
      }
      if (st === 'decision') notify.send(`💼 ${s.firstName} a besoin de vous`, 'Une décision vous attend au travail (mode Activité).', `travail-${s.id}`);
      if (prev === 'ecole' && st === 'maison') notify.send(`🎒 ${s.firstName} rentre de l’école`, 'Pensez aux devoirs !', `ecole-${s.id}`);
      if (st === 'faim') notify.send(`🍽️ ${s.firstName} a très faim`, 'Revenez vite lui préparer à manger.', `faim-${s.id}`);
    }
  }

  private handleEvents() {
    this.checkNotify();
    const evs = this.state.pending;
    if (!evs?.length) return;
    this.state.pending = [];
    if (this.visit) return;
    for (const ev of evs as GameEvent[]) {
      if (ev.type === 'toast') {
        if (ev.kind === 'info' && /Nouveau jour/.test(ev.text)) continue;
        toast(ev.text, ev.kind);
      } else if (ev.type === 'sound') {
        if (this.ultra && !['fanfare', 'mail', 'levelup'].includes(ev.id)) continue;
        const sim = ev.simId ? simById(this.state, ev.simId) : undefined;
        if (sim && sim.householdId !== this.household.id && !sim.visitor) continue;
        const pitch = sim ? (sim.stage === 'enfant' ? 1.7 : sim.stage === 'ado' ? 1.3 : 1) * (sim.gender === 'femme' ? 1.25 : sim.gender === 'homme' ? 0.85 : 1.05) * (sim.stage === 'senior' ? 0.9 : 1) : 1;
        if (ev.id === 'babble') sound.babble(pitch, 5 + Math.floor(Math.random() * 4));
        else sound.play(ev.id, { pitch });
      } else if (ev.type === 'open') {
        if (ev.householdId !== this.household.id) continue;
        openPanel(this, ev.panel, { simId: ev.simId, delivery: ev.delivery });
      }
    }
  }

  // ——— mode vie : toucher
  liveTap(sx: number, sy: number) {
    if (this.visit) return;
    const st = this.state;
    const sel = this.selected;
    const sim = this.world.simAt(st, sx, sy, this.passersby);
    if (sim && this.passersby.includes(sim)) return this.passerbyWheel(sim, sx, sy);
    if (sim) return this.simWheel(sim, sx, sy);
    const pet = this.world.petAt(st, sx, sy);
    if (pet && sel) {
      const opts = availableActions(st, sel.id, { kind: 'pet', id: pet.id });
      return showWheel(this.el, sx, sy, pet.name, opts.map((o) => ({ icon: o.def.icon, label: o.def.label, enabled: o.enabled, reason: o.reason, onClick: () => this.order(o.def.id, { kind: 'pet', id: pet.id }) })), (t) => toast(t));
    }
    const t = this.world.screenToTile(sx, sy);
    const tx = Math.floor(t.fx);
    const ty = Math.floor(t.fy);
    const lvl = this.world.viewLevel;
    // objet : case au sol puis silhouette
    let obj = st.objects.find((o) => o.l === lvl && objTiles(o).some((p) => p.x === tx && p.y === ty) && CATALOG_BY_ID[o.type]?.actions.length);
    if (!obj) {
      const id = this.world.objectAtBounds(sx, sy);
      obj = st.objects.find((o) => o.id === id && CATALOG_BY_ID[o.type]?.actions.length);
    }
    if (obj && sel) {
      const def = CATALOG_BY_ID[obj.type];
      const opts = availableActions(st, sel.id, { kind: 'obj', id: obj.id });
      const id = obj.id;
      return showWheel(this.el, sx, sy, def.name, opts.map((o) => ({ icon: o.def.icon, label: o.def.label, enabled: o.enabled, reason: o.reason, onClick: () => this.order(o.def.id, { kind: 'obj', id }) })), (x) => toast(x));
    }
    if (!sel || sel.away) return;
    if (!inLot(st, tx, ty)) return;
    if (lvl !== 0 && !findFloor(st, lvl)?.tiles[ty * st.lot.w + tx]) return toast('Pas de sol ici');
    goTo(st, sel.id, tx, ty, lvl);
    this.dirty = true;
  }

  order(defId: string, target: Parameters<typeof queueAction>[3]) {
    const sel = this.selected;
    if (!sel) return;
    if (sel.away) return toast(`${sel.firstName} n’est pas là`);
    const r = queueAction(this.state, sel.id, defId, target);
    if (!r) toast('File d’actions pleine');
    this.dirty = true;
    this.hud.refresh();
  }

  simWheel(sim: Sim, sx: number, sy: number) {
    const st = this.state;
    const sel = this.selected;
    const mine = sim.householdId === this.household.id;
    const opts: WheelOption[] = [];
    if (sel && sim.id === sel.id) {
      for (const o of availableActions(st, sel.id, { kind: 'self' })) opts.push({ icon: o.def.icon, label: o.def.label, onClick: () => this.order(o.def.id, { kind: 'self' }) });
      const hh = householdOf(st, sel);
      for (const [pid, n] of Object.entries(hh?.pantry ?? {})) {
        const p = PRODUCTS_BY_ID[pid];
        if (p?.kind === 'loisir' && n > 0) opts.push({ icon: p.icon, label: p.name, onClick: () => import('@sams/shared').then((m) => { m.useLeisure(st, sel.id, pid); this.dirty = true; }) });
      }
      opts.push({ icon: '📋', label: 'Infos', onClick: () => openPanel(this, 'sim') });
      return showWheel(this.el, sx, sy, sel.firstName, opts);
    }
    if (mine) opts.push({ icon: '🎮', label: `Contrôler`, cls: 'ctl', onClick: () => this.select(sim.id) });
    if (sel && !sel.away) {
      for (const o of availableActions(st, sel.id, { kind: 'sim', id: sim.id })) opts.push({ icon: o.def.icon, label: o.def.label, enabled: o.enabled, reason: o.reason, onClick: () => this.order(o.def.id, { kind: 'sim', id: sim.id }) });
    }
    showWheel(this.el, sx, sy, sim.firstName, opts.slice(0, 16), (t) => toast(t));
  }

  select(id: string) {
    const s = simById(this.state, id);
    if (!s || s.householdId !== this.household.id) return;
    this.state.selectedSim = id;
    this.world.selectedSim = id;
    if (!s.away) {
      if (s.pos.l !== this.world.viewLevel) {
        this.world.viewLevel = s.pos.l;
        this.world.structureDirty = true;
      }
      this.world.centerOn(s.pos.x, s.pos.y, s.pos.l);
    }
    this.hud.refresh();
  }

  setMode(m: Mode) {
    if (m === this.mode) return;
    if (this.home && m !== 'vie') return toast('Pas de construction en ville : rentrez d’abord à la maison');
    closeWheel();
    this.mode = m;
    this.build.setMode(m);
    sound.setMusic(m === 'vie' ? (this.isNight() ? 'nuit' : 'vie') : 'construction');
    if (m !== 'vie') this.ultra = false;
    this.hud.refresh();
    this.save();
  }

  setGameMode(m: 'libre' | 'activite') {
    (settings(this.state) as { mode?: string }).mode = m;
    toast(m === 'activite' ? '💼 Mode Activité' : '🌿 Mode Libre');
  }

  setSpeed(i: number) {
    this.speedIndex = i;
    this.ultra = false;
    this.hud.refresh();
  }

  setUltra() {
    this.ultra = true;
    this.hud.refresh();
  }

  setLevel(l: number) {
    this.world.viewLevel = l;
    this.world.structureDirty = true;
    this.hud.refresh();
  }

  switchHousehold(id: string) {
    this.state.activeHousehold = id;
    const first = this.members()[0];
    if (first) this.select(first.id);
    this.world.structureDirty = true;
    this.hud.refresh();
  }

  // ——— sauvegarde
  async save(quiet = true, force = false) {
    if (this.saving || this.visit) return;
    this.saving = true;
    const saved = this.home ?? this.state;
    syncChallenges(saved);
    const data = serialize(saved);
    storeLocal(this.saveId, this.revision, data, false);
    try {
      const r = await api.putSave(this.saveId, data, force ? undefined : this.revision);
      this.revision = r.revision;
      this.dirty = false;
      this.lastSave = performance.now();
      storeLocal(this.saveId, r.revision, data, true);
      if (this.offline) {
        this.offline = false;
        toast('☁️ De retour en ligne : partie synchronisée');
      }
      if (!quiet) toast('💾 Partie sauvegardée', 'argent');
    } catch (e) {
      this.lastSave = performance.now();
      if (e instanceof ApiError && e.status === 409) this.conflict();
      else if (e instanceof ApiError && e.status === 401) {
        toast('Session expirée : reconnectez-vous', 'alerte');
      } else if (e instanceof ApiError && e.status === 0) {
        if (!this.offline) toast('📴 Hors ligne : la partie est gardée sur le téléphone et sera envoyée au retour du réseau');
        this.offline = true;
      } else if (!quiet) toast(`Sauvegarde impossible : ${(e as Error).message}`, 'alerte');
    } finally {
      this.saving = false;
    }
  }

  private conflict() {
    const s = sheet(this.el, 'Partie modifiée ailleurs');
    s.body.append(
      h('p', {}, 'Cette partie a été jouée sur un autre appareil depuis. Que voulez-vous faire ?'),
      h('div', { class: 'list' },
        h('button', { class: 'btn block', onclick: () => { s.close(); this.dispose(); nav.game(this.saveId); } }, 'Charger la version la plus récente'),
        h('button', { class: 'btn block light', onclick: () => { s.close(); this.save(false, true); } }, 'Garder ma version (écraser l’autre)'),
      ),
    );
  }

  async quit() {
    if (this.home) this.leaveTown();
    if (this.visit) {
      this.dispose();
      return nav.gallery();
    }
    await this.save(false);
    this.dispose();
    nav.saves();
  }

  describeQueue(sim: Sim) {
    return sim.queue.map((q) => actionLabel(q));
  }
}

function sleepingNow(s: Sim) {
  return s.react?.anim === 'sleep' || (s.queue[0]?.started && (s.queue[0].def === 'dormir' || s.queue[0].def === 'sieste'));
}

export function startGame(el: HTMLElement, saveId: number, state: GameState, revision: number, visit?: Game['visit']) {
  const container = h('div', { id: 'game' });
  el.append(container);
  const game = new Game(container, saveId, state, revision);
  game.visit = visit;
  game.start().catch((e) => {
    console.error(e);
    container.append(h('div', { class: 'loading' }, 'Impossible de démarrer le jeu : ' + (e as Error).message, h('button', { class: 'btn', onclick: () => nav.saves() }, 'Retour')));
  });
  (window as unknown as { __game?: Game }).__game = game;
  (window as unknown as { __sams?: unknown }).__sams = { tick };
  (window as unknown as { __shared?: unknown }).__shared = { buildRoom, floorRect, placeObject };
  return () => {
    if (!game.disposed) {
      game.save();
      game.dispose();
    }
  };
}
