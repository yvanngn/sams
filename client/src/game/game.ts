// Contrôleur principal du jeu : boucle, modes (vie / construction / achat), sauvegarde.
import {
  tick, serialize, migrate, availableActions, queueAction, goTo, objTiles, CATALOG_BY_ID, simById, householdOf,
  findFloor, inLot, actionLabel, settings, type GameState, type Sim, type GameEvent, PRODUCTS_BY_ID,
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
    try {
      const raw = localStorage.getItem(`sams.backup.${this.saveId}`);
      if (raw) {
        const b = JSON.parse(raw) as { rev: number; state: GameState };
        if (b.rev >= this.revision && b.state.stats.playMinutes > this.state.stats.playMinutes) {
          this.state = migrate(b.state);
          this.dirty = true;
        }
      }
    } catch {
      /* ignoré */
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
      if (document.visibilityState === 'hidden') this.save(true);
    };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('pagehide', vis);
    this.detach.push(() => document.removeEventListener('visibilitychange', vis), () => window.removeEventListener('pagehide', vis));
    sound.setMusic('vie');
    if (this.state.time.day === 0 && this.state.stats.playMinutes < 1) this.welcome();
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
      h('p', { class: 'muted', style: 'font-size:13px' }, 'Libre : le travail se fait tout seul. Activité : vous gérez les décisions au travail (+10 % de salaire). Modifiable à tout moment dans ☰ → Réglages.'),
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
      this.dirty = true;
      this.handleEvents();
    }
    this.world.frame(this.state, dt * (speed > 0 ? Math.min(2, 0.6 + speed * 0.15) : 1));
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

  private handleEvents() {
    const evs = this.state.pending;
    if (!evs?.length) return;
    this.state.pending = [];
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
    const st = this.state;
    const sel = this.selected;
    const sim = this.world.simAt(st, sx, sy);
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
    if (this.saving) return;
    this.saving = true;
    const data = serialize(this.state);
    try {
      localStorage.setItem(`sams.backup.${this.saveId}`, JSON.stringify({ rev: this.revision, state: data }));
    } catch {
      /* stockage plein : ignoré */
    }
    try {
      const r = await api.putSave(this.saveId, data, force ? undefined : this.revision);
      this.revision = r.revision;
      this.dirty = false;
      this.lastSave = performance.now();
      try {
        localStorage.removeItem(`sams.backup.${this.saveId}`);
      } catch {
        /* ignoré */
      }
      if (!quiet) toast('💾 Partie sauvegardée', 'argent');
    } catch (e) {
      this.lastSave = performance.now();
      if (e instanceof ApiError && e.status === 409) this.conflict();
      else if (e instanceof ApiError && e.status === 401) {
        toast('Session expirée : reconnectez-vous', 'alerte');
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

export function startGame(el: HTMLElement, saveId: number, state: GameState, revision: number) {
  const container = h('div', { id: 'game' });
  el.append(container);
  const game = new Game(container, saveId, state, revision);
  game.start().catch((e) => {
    console.error(e);
    container.append(h('div', { class: 'loading' }, 'Impossible de démarrer le jeu : ' + (e as Error).message, h('button', { class: 'btn', onclick: () => nav.saves() }, 'Retour')));
  });
  (window as unknown as { __game?: Game }).__game = game;
  (window as unknown as { __sams?: unknown }).__sams = { tick };
  return () => {
    if (!game.disposed) {
      game.save();
      game.dispose();
    }
  };
}
