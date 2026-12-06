// Modes Construction et Achat.
import {
  buildRoom, wallLine, setWall, floorRect, placeObject, moveObject, sellObject, recolorObject, canPlaceAt, serialize,
  CATALOG, CATALOG_BY_ID, CATEGORY_LABELS, FLOORS, WALL_COLORS, WALL_PRICES, WALL_LABELS, tierForEarned, TIERS, objTiles, objSize,
  inLot, floorAllowed, householdLevel, markDirty, CAREERS_BY_ID, WALL_STYLES, type WallStyle, type ObjCategory, type WallKind, type PlacedObject, type GameState,
  isStair,
} from '@sams/shared';
import { h, toast, vibrate } from '../ui/dom';
import { sound } from '../audio';
import { drawThumb } from './shapes';
import type { Ghost } from './render';
import type { InputHandler } from './input';
import type { Game, Mode } from './game';

type Tool = 'main' | 'piece' | 'mur' | 'porte' | 'fenetre' | 'garage' | 'arche' | 'baie' | 'muret' | 'sol' | 'peinture' | 'efface-mur' | 'efface-sol';

const TOOLS: { id: Tool; icon: string; label: string }[] = [
  { id: 'piece', icon: '🏠', label: 'Pièce' },
  { id: 'mur', icon: '🧱', label: 'Mur' },
  { id: 'porte', icon: '🚪', label: 'Porte' },
  { id: 'fenetre', icon: '🪟', label: 'Fenêtre' },
  { id: 'garage', icon: '🚘', label: 'Garage' },
  { id: 'arche', icon: '⛩️', label: 'Arche' },
  { id: 'baie', icon: '🪟', label: 'Baie vitrée' },
  { id: 'muret', icon: '🧱', label: 'Muret' },
  { id: 'sol', icon: '🟫', label: 'Sol' },
  { id: 'peinture', icon: '🖌️', label: 'Peindre' },
  { id: 'efface-mur', icon: '🔨', label: 'Abattre' },
  { id: 'efface-sol', icon: '🧽', label: 'Retirer sol' },
  { id: 'main', icon: '✋', label: 'Vue' },
];

export class BuildTools implements InputHandler {
  tool: Tool = 'piece';
  floorId = 'parquet';
  wallColor = '#f2e8cf';
  wallStyle: WallStyle = 'lisse';
  ghost: Ghost | null = null;
  hoverTile: { x: number; y: number } | null = null;
  private start: { x: number; y: number } | null = null;
  private undo: string[] = [];
  private ui: HTMLElement[] = [];
  // achat
  cat: ObjCategory = 'camping';
  placing: { type: string; x: number; y: number; rot: PlacedObject['rot']; color?: string; moveId?: string } | null = null;
  selectedObj: string | null = null;
  catalogMin = false;
  private floatCost: HTMLElement | null = null;

  constructor(private game: Game) {}

  get st(): GameState {
    return this.game.state;
  }
  get level() {
    return this.game.world.viewLevel;
  }
  get hid() {
    return this.game.household.id;
  }

  setMode(m: Mode) {
    this.clearUI();
    this.ghost = null;
    this.placing = null;
    this.selectedObj = null;
    if (m === 'construction') this.renderBuildUI();
    if (m === 'achat') this.renderBuyUI();
    // immeuble : se placer au bon niveau
    if (m !== 'vie' && this.game.household.zone) {
      const l = householdLevel(this.st, this.game.household);
      if (this.game.world.viewLevel !== l) this.game.setLevel(l);
    }
  }

  private clearUI() {
    this.ui.forEach((e) => e.remove());
    this.ui = [];
    this.floatCost?.remove();
    this.floatCost = null;
  }

  private snapshot() {
    this.undo.push(JSON.stringify(serialize(this.st)));
    if (this.undo.length > 25) this.undo.shift();
  }

  private undoLast() {
    const s = this.undo.pop();
    if (!s) return toast('Rien à annuler');
    const prev = JSON.parse(s) as GameState;
    // on ne restaure que la partie bâtie et l'argent
    this.st.floors = prev.floors;
    this.st.objects = prev.objects;
    markDirty(this.st);
    for (const h0 of this.st.households) {
      const p = prev.households.find((x) => x.id === h0.id);
      if (p) h0.money = p.money;
    }
    this.game.world.structureDirty = true;
    this.game.dirty = true;
    toast('↩️ Annulé');
  }

  private result(r: { ok: boolean; error?: string; cost?: number }, sx?: number, sy?: number) {
    if (!r.ok) {
      toast(r.error ?? 'Impossible', 'alerte');
      vibrate(40);
      sound.play('error');
      this.undo.pop();
      return false;
    }
    sound.play(this.game.mode === 'achat' ? 'place' : (r.cost ?? 0) < 0 ? 'erase' : 'build');
    this.game.world.structureDirty = true;
    this.game.dirty = true;
    if (r.cost && sx !== undefined && sy !== undefined) this.showCost(r.cost, sx, sy);
    vibrate(8);
    return true;
  }

  private showCost(cost: number, sx: number, sy: number) {
    const el = h('div', { class: 'cost-float', style: `left:${sx}px;top:${sy}px` }, cost > 0 ? `−${cost} §` : `+${-cost} §`);
    this.game.el.append(el);
    el.animate([{ opacity: 1, transform: 'translate(-50%,-140%)' }, { opacity: 0, transform: 'translate(-50%,-260%)' }], { duration: 1100 }).onfinish = () => el.remove();
  }

  // ——— InputHandler
  wantsDrag() {
    if (this.game.mode === 'achat') return !!this.placing;
    return ['piece', 'mur', 'muret', 'sol', 'efface-sol', 'efface-mur', 'peinture'].includes(this.tool);
  }

  private tileAt(sx: number, sy: number) {
    const t = this.game.world.screenToTile(sx, sy);
    return { fx: t.fx, fy: t.fy, x: Math.floor(t.fx), y: Math.floor(t.fy) };
  }
  private cornerAt(sx: number, sy: number) {
    const t = this.game.world.screenToTile(sx, sy);
    return { x: Math.round(t.fx), y: Math.round(t.fy) };
  }
  private edgeAt(sx: number, sy: number) {
    const { fx, fy } = this.game.world.screenToTile(sx, sy);
    const x = Math.floor(fx);
    const y = Math.floor(fy);
    const ox = fx - x;
    const oy = fy - y;
    const c = [
      { d: oy, x, y, side: 'n' as const },
      { d: 1 - oy, x, y: y + 1, side: 'n' as const },
      { d: ox, x, y, side: 'w' as const },
      { d: 1 - ox, x: x + 1, y, side: 'w' as const },
    ].sort((a, b) => a.d - b.d)[0];
    return c;
  }

  hover(sx: number, sy: number) {
    const t = this.tileAt(sx, sy);
    this.hoverTile = inLot(this.st, t.x, t.y) ? { x: t.x, y: t.y } : null;
    if (this.game.mode === 'construction' && ['porte', 'fenetre', 'garage', 'arche', 'baie'].includes(this.tool)) {
      const e = this.edgeAt(sx, sy);
      this.ghost = { edge: { ...e, ok: true } };
    }
  }

  tap(sx: number, sy: number) {
    if (this.game.mode === 'achat') return this.buyTap(sx, sy);
    const lv = this.level;
    switch (this.tool) {
      case 'porte':
      case 'fenetre':
      case 'garage':
      case 'baie':
      case 'arche': {
        const e = this.edgeAt(sx, sy);
        this.snapshot();
        const r = setWall(this.st, this.hid, e.x, e.y, e.side, this.tool as WallKind, this.wallAtColor(e) ?? this.wallColor, lv);
        this.ghost = { edge: { ...e, ok: r.ok } };
        this.result(r, sx, sy);
        break;
      }
      case 'efface-mur': {
        const e = this.edgeAt(sx, sy);
        this.snapshot();
        this.result(setWall(this.st, this.hid, e.x, e.y, e.side, null, this.wallColor, lv), sx, sy);
        break;
      }
      case 'peinture': {
        const e = this.edgeAt(sx, sy);
        const w = this.st.floors.find((f) => f.level === lv)?.walls[`${e.x},${e.y},${e.side}`];
        if (!w) return toast('Touchez un mur pour le peindre');
        this.snapshot();
        const r = setWall(this.st, this.hid, e.x, e.y, e.side, w.kind, this.wallColor, lv);
        if (r.ok) w.style = this.wallStyle;
        this.result(r, sx, sy);
        break;
      }
      case 'sol':
      case 'efface-sol': {
        const t = this.tileAt(sx, sy);
        this.snapshot();
        this.result(floorRect(this.st, this.hid, t.x, t.y, t.x, t.y, lv, this.tool === 'sol' ? this.floorId : null), sx, sy);
        break;
      }
      case 'piece':
        toast('Glissez le doigt pour dessiner une pièce');
        break;
      case 'mur':
        toast('Glissez d’un coin à l’autre pour tracer un mur');
        break;
    }
  }

  private wallAtColor(e: { x: number; y: number; side: 'n' | 'w' }) {
    return this.st.floors.find((f) => f.level === this.level)?.walls[`${e.x},${e.y},${e.side}`]?.color;
  }

  dragStart(sx: number, sy: number) {
    if (this.game.mode === 'achat') return this.buyDrag(sx, sy);
    if (this.tool === 'mur' || this.tool === 'muret' || this.tool === 'efface-mur' || this.tool === 'peinture') this.start = this.cornerAt(sx, sy);
    else this.start = this.tileAt(sx, sy);
    this.dragMove(sx, sy);
  }

  dragMove(sx: number, sy: number) {
    if (this.game.mode === 'achat') return this.buyDrag(sx, sy);
    if (!this.start) return;
    if (this.tool === 'mur' || this.tool === 'muret' || this.tool === 'efface-mur' || this.tool === 'peinture') {
      let c = this.cornerAt(sx, sy);
      // contraindre à une ligne droite
      if (Math.abs(c.x - this.start.x) > Math.abs(c.y - this.start.y)) c = { x: c.x, y: this.start.y };
      else c = { x: this.start.x, y: c.y };
      const n = Math.abs(c.x - this.start.x) + Math.abs(c.y - this.start.y);
      this.ghost = { line: { x0: this.start.x, y0: this.start.y, x1: c.x, y1: c.y, ok: true, erase: this.tool === 'efface-mur' } };
      this.costHint(sx, sy, this.tool === 'mur' ? `${n} mur(s) · ${n * WALL_PRICES.mur} §` : `${n} segment(s)`);
    } else {
      const t = this.tileAt(sx, sy);
      const r = { x0: this.start.x, y0: this.start.y, x1: t.x, y1: t.y };
      const n = (Math.abs(r.x1 - r.x0) + 1) * (Math.abs(r.y1 - r.y0) + 1);
      let ok = true;
      if (this.tool !== 'efface-sol') for (let x = Math.min(r.x0, r.x1); x <= Math.max(r.x0, r.x1); x++) for (let y = Math.min(r.y0, r.y1); y <= Math.max(r.y0, r.y1); y++) if (!inLot(this.st, x, y) || !floorAllowed(this.st, x, y, this.level)) ok = false;
      this.ghost = { rect: { ...r, ok, erase: this.tool === 'efface-sol' } };
      const fp = FLOORS.find((f) => f.id === this.floorId)?.price ?? 10;
      const per = 2 * (Math.abs(r.x1 - r.x0) + 1) + 2 * (Math.abs(r.y1 - r.y0) + 1);
      this.costHint(sx, sy, this.tool === 'piece' ? `${Math.abs(r.x1 - r.x0) + 1}×${Math.abs(r.y1 - r.y0) + 1} · ≈${n * fp + per * WALL_PRICES.mur} §` : `${n} case(s)`);
    }
  }

  private costHint(sx: number, sy: number, text: string) {
    if (!this.floatCost) {
      this.floatCost = h('div', { class: 'cost-float' });
      this.game.el.append(this.floatCost);
    }
    this.floatCost.style.left = `${sx}px`;
    this.floatCost.style.top = `${sy - 30}px`;
    this.floatCost.textContent = text;
  }

  dragEnd(sx: number, sy: number) {
    this.floatCost?.remove();
    this.floatCost = null;
    if (this.game.mode === 'achat') return;
    const g = this.ghost;
    this.ghost = null;
    if (sx < 0 || !this.start || !g) return;
    const lv = this.level;
    this.snapshot();
    if (g.line) {
      const { x0, y0, x1, y1 } = g.line;
      if (x0 === x1 && y0 === y1) return void this.undo.pop();
      if (this.tool === 'peinture') {
        const f = this.st.floors.find((fl) => fl.level === lv);
        let n = 0;
        const cost = WALL_STYLES.find((x) => x.id === this.wallStyle)?.price ?? 0;
        const paintW = (w?: { color: string; style?: WallStyle }) => { if (w) { w.color = this.wallColor; w.style = this.wallStyle; n++; } };
        if (y0 === y1) for (let x = Math.min(x0, x1); x < Math.max(x0, x1); x++) paintW(f?.walls[`${x},${y0},n`]);
        else for (let y = Math.min(y0, y1); y < Math.max(y0, y1); y++) paintW(f?.walls[`${x0},${y},w`]);
        this.game.household.money -= n * cost;
        this.result({ ok: true, cost: 0 });
        if (!n) toast('Aucun mur à peindre ici');
        return;
      }
      const r = wallLine(this.st, this.hid, x0, y0, x1, y1, this.tool === 'efface-mur' ? null : this.tool === 'muret' ? 'muret' : 'mur', this.wallColor, lv);
      if (r.ok && this.tool === 'mur' && this.wallStyle !== 'lisse') this.styleLine(x0, y0, x1, y1, lv);
      this.result(r, sx, sy);
    } else if (g.rect) {
      const { x0, y0, x1, y1 } = g.rect;
      if (this.tool === 'piece') {
        if (x0 === x1 || y0 === y1) {
          this.undo.pop();
          return toast('Une pièce fait au moins 2×2 cases');
        }
        const r = buildRoom(this.st, this.hid, x0, y0, x1, y1, lv, this.floorId, this.wallColor);
        if (r.ok && this.wallStyle !== 'lisse') {
          const ax = Math.min(x0, x1), bx = Math.max(x0, x1) + 1, ay = Math.min(y0, y1), by = Math.max(y0, y1) + 1;
          this.styleLine(ax, ay, bx, ay, lv); this.styleLine(ax, by, bx, by, lv); this.styleLine(ax, ay, ax, by, lv); this.styleLine(bx, ay, bx, by, lv);
        }
        this.result(r, sx, sy);
      } else this.result(floorRect(this.st, this.hid, x0, y0, x1, y1, lv, this.tool === 'sol' ? this.floorId : null), sx, sy);
    }
    this.start = null;
    this.game.hud.refresh();
  }

  private styleLine(x0: number, y0: number, x1: number, y1: number, lv: number) {
    const f = this.st.floors.find((fl) => fl.level === lv);
    if (!f) return;
    if (y0 === y1) for (let x = Math.min(x0, x1); x < Math.max(x0, x1); x++) { const w = f.walls[`${x},${y0},n`]; if (w?.kind === 'mur') w.style = this.wallStyle; }
    else for (let y = Math.min(y0, y1); y < Math.max(y0, y1); y++) { const w = f.walls[`${x0},${y},w`]; if (w?.kind === 'mur') w.style = this.wallStyle; }
  }

  // ——— interface Construction
  private renderBuildUI() {
    const bar = h('div', { class: 'toolbar', role: 'toolbar', 'aria-label': 'Outils de construction' });
    const sub = h('div', { class: 'subbar' });
    const renderTools = () => {
      bar.innerHTML = '';
      bar.append(h('button', { class: 'tool', onclick: () => this.undoLast(), 'aria-label': 'Annuler' }, '↩️', h('small', {}, 'Annuler')));
      for (const t of TOOLS) bar.append(h('button', { class: `tool ${this.tool === t.id ? 'on' : ''}`, 'data-tool': t.id, onclick: () => { this.tool = t.id; this.ghost = null; renderTools(); renderSub(); } }, t.icon, h('small', {}, t.label)));
    };
    const renderSub = () => {
      sub.innerHTML = '';
      const tier = tierForEarned(this.game.household.earnedTotal);
      if (['piece', 'sol'].includes(this.tool)) {
        for (const f of FLOORS) {
          const lock = f.tier > tier;
          sub.append(h('button', { class: `floor-chip ${this.floorId === f.id ? 'on' : ''} ${lock ? 'lock' : ''}`, style: `background:${f.pattern === 'checker' ? 'repeating-conic-gradient(#2b2d42 0 25%, #f1f1f1 0 50%) 0 0/16px 16px' : f.color}`, title: `${f.name} · ${f.price} §/case`, 'aria-label': f.name, onclick: () => {
            if (lock) return toast(`Débloqué au catalogue « ${TIERS[f.tier].label} »`);
            this.floorId = f.id;
            renderSub();
          } }, `${f.price}§`));
        }
      }
      if (['piece', 'mur', 'peinture'].includes(this.tool)) {
        for (const st of WALL_STYLES) sub.append(h('button', { class: `chip ${this.wallStyle === st.id ? 'on' : ''}`, style: 'min-height:34px;font-size:13px', onclick: () => { this.wallStyle = st.id; renderSub(); } }, st.price ? `${st.label} +${st.price}§` : st.label));
      }
      if (['piece', 'mur', 'muret', 'peinture', 'porte', 'fenetre', 'garage', 'arche', 'baie'].includes(this.tool)) {
        if (sub.children.length) sub.append(h('span', { style: 'width:2px;height:34px;background:#d7dce6;flex:0 0 auto' }));
        for (const c of WALL_COLORS) sub.append(h('button', { class: `swatch ${this.wallColor === c ? 'on' : ''}`, style: `background:${c}`, 'aria-label': `Couleur ${c}`, onclick: () => { this.wallColor = c; renderSub(); } }));
      }
      const tips: Partial<Record<Tool, string>> = {
        porte: `Touchez un mur · ${WALL_PRICES.porte} §`, baie: `Touchez un mur · ${WALL_PRICES.baie} §`, muret: `Glissez · ${WALL_PRICES.muret} §/segment`, fenetre: `Touchez un mur · ${WALL_PRICES.fenetre} §`, garage: `Touchez un mur · ${WALL_PRICES.garage} §`, arche: `Ouverture sans porte · ${WALL_PRICES.arche} §`,
        'efface-mur': 'Touchez ou glissez sur des murs (remboursés à 50 %)', 'efface-sol': 'Touchez ou glissez sur le sol', main: 'Glissez pour déplacer la vue, pincez pour zoomer',
        peinture: 'Choisissez une couleur puis touchez ou glissez sur les murs',
      };
      if (tips[this.tool]) sub.append(h('span', { style: 'font-weight:800;font-size:13px;white-space:nowrap;padding:0 6px' }, tips[this.tool]!));
      sub.style.display = sub.children.length ? '' : 'none';
      if (this.level > 0) sub.append(h('span', { style: 'font-weight:800;font-size:12px;white-space:nowrap;color:#6b7690' }, '· Étage : posez le sol au-dessus d’un sol ou d’un mur, puis un escalier (Achat → Construction)'));
    };
    renderTools();
    renderSub();
    this.game.el.append(bar, sub);
    this.ui.push(bar, sub);
    void WALL_LABELS;
  }

  // ——— Achat
  private catalogEl: HTMLElement | null = null;
  private placeBar: HTMLElement | null = null;

  private renderBuyUI() {
    const cat = h('div', { class: 'catalog' });
    this.catalogEl = cat;
    this.ui.push(cat);
    this.game.el.append(cat);
    this.renderCatalog();
  }

  private renderCatalog() {
    const cat = this.catalogEl;
    if (!cat) return;
    cat.innerHTML = '';
    const tier = tierForEarned(this.game.household.earnedTotal);
    const cats = (Object.keys(CATEGORY_LABELS) as ObjCategory[]).filter((c) => CATALOG.some((o) => o.cat === c && !o.fixed));
    const head = h('div', { class: 'cats' },
      h('button', { 'aria-label': this.catalogMin ? 'Agrandir le catalogue' : 'Réduire le catalogue', onclick: () => { this.catalogMin = !this.catalogMin; this.renderCatalog(); } }, this.catalogMin ? '▲' : '▼'),
      ...cats.map((c) => h('button', { class: this.cat === c ? 'on' : '', onclick: () => { this.cat = c; this.catalogMin = false; this.renderCatalog(); } }, CATEGORY_LABELS[c])),
    );
    cat.append(head);
    if (this.catalogMin) {
      cat.classList.add('min');
      this.updatePlaceBar();
      return;
    }
    cat.classList.remove('min');
    const items = h('div', { class: 'items' });
    const money = this.game.household.money;
    for (const o of CATALOG.filter((x) => x.cat === this.cat && !x.fixed).sort((a, b) => a.price - b.price)) {
      const lock = o.tier > tier && !this.game.household.unlocks.includes(o.id);
      const cv = h('canvas', { width: 84, height: 70, 'aria-hidden': 'true' });
      drawThumb(cv, o.id);
      items.append(h('button', {
        class: `cat-item ${this.placing?.type === o.id ? 'on' : ''} ${lock ? 'lock' : ''} ${o.price > money ? 'poor' : ''}`,
        title: o.desc, 'data-item': o.id,
        onclick: () => {
          if (lock && o.reward) return toast(`🏆 Récompense de carrière : atteignez le niveau 3 en ${CAREERS_BY_ID[o.reward]?.name ?? o.reward}`);
          if (lock) return toast(`🔒 Catalogue « ${TIERS[o.tier].label} » : gagnez ${TIERS[o.tier].earned.toLocaleString('fr-FR')} § au total pour le débloquer`);
          this.startPlacing(o.id);
        },
      }, cv, h('span', { class: 'n' }, o.name), h('span', { class: 'p' }, o.reward ? '🏆 Offert' : `${o.price.toLocaleString('fr-FR')} §`)));
    }
    cat.append(items);
    this.updatePlaceBar();
  }

  private startPlacing(type: string, moveId?: string) {
    const def = CATALOG_BY_ID[type];
    // position initiale : centre de l'écran
    const w = this.game.world;
    const c = w.screenToTile(w.app.screen.width / 2, w.app.screen.height * 0.35);
    let x = Math.max(0, Math.min(this.st.lot.w - def.w, Math.floor(c.fx)));
    let y = Math.max(0, Math.min(this.st.lot.h - def.d, Math.floor(c.fy)));
    const zone = this.game.household.zone;
    if (zone) {
      x = Math.max(zone.x0, Math.min(zone.x1 - def.w + 1, x));
      y = Math.max(zone.y0, Math.min(zone.y1 - def.d + 1, y));
    }
    const existing = moveId ? this.st.objects.find((o) => o.id === moveId) : undefined;
    this.placing = { type, x: existing?.x ?? x, y: existing?.y ?? y, rot: existing?.rot ?? 0, color: existing?.color ?? def.color, moveId };
    this.selectedObj = null;
    this.catalogMin = true;
    this.renderCatalog();
    this.refreshGhost();
    toast(moveId ? 'Touchez le sol pour déplacer, puis ✓' : 'Touchez le sol pour placer, puis ✓ pour acheter', undefined, 2200);
  }

  private refreshGhost() {
    if (!this.placing) {
      this.ghost = null;
      if (this.selectedObj) {
        const o = this.st.objects.find((x) => x.id === this.selectedObj);
        if (o) this.ghost = { tiles: objTiles(o).map((t) => ({ x: t.x, y: t.y, ok: true })) };
      }
      return;
    }
    const p = this.placing;
    let ok = canPlaceAt(this.st, p.type, p.x, p.y, this.level, p.rot, p.moveId);
    const def = CATALOG_BY_ID[p.type];
    if (def.indoor && this.level === 0) {
      const f = this.st.floors.find((fl) => fl.level === 0);
      const { w, d } = objSize({ type: p.type, rot: p.rot });
      for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) if (!f?.tiles[(p.y + j) * this.st.lot.w + p.x + i]) ok = false;
    }
    this.ghost = { object: { type: p.type, x: p.x, y: p.y, rot: p.rot, color: p.color, ok } };
    this.updatePlaceBar();
  }

  private updatePlaceBar() {
    this.placeBar?.remove();
    this.placeBar = null;
    const p = this.placing;
    const sel = this.selectedObj ? this.st.objects.find((o) => o.id === this.selectedObj) : null;
    if (!p && !sel) return;
    const barEl = h('div', { class: `place-bar ${this.catalogMin ? 'low' : ''}` });
    if (p) {
      const def = CATALOG_BY_ID[p.type];
      barEl.append(
        h('button', { class: 'icon-btn', 'aria-label': 'Annuler', onclick: () => { this.placing = null; this.refreshGhost(); this.catalogMin = false; this.renderCatalog(); } }, '✕'),
        h('button', { class: 'btn sun', 'data-testid': 'confirm-place', onclick: () => this.confirmPlace() }, p.moveId ? '✓ Ici' : `✓ ${def.price} §`),
        h('button', { class: 'icon-btn', 'aria-label': 'Tourner', onclick: () => { p.rot = ((p.rot + 1) % 4) as PlacedObject['rot']; this.refreshGhost(); } }, '↻'),
      );
      if (def.colors?.length) for (const c of def.colors) barEl.append(h('button', { class: `swatch ${p.color === c ? 'on' : ''}`, style: `background:${c};width:34px;height:34px;flex:0 0 auto`, 'aria-label': `Couleur ${c}`, onclick: () => { p.color = c; this.refreshGhost(); } }));
    } else if (sel) {
      const def = CATALOG_BY_ID[sel.type];
      barEl.append(
        h('span', { style: 'color:#fff;font-weight:800;align-self:center;padding:0 6px;max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, def.name),
        h('button', { class: 'icon-btn', 'aria-label': 'Déplacer', onclick: () => this.startPlacing(sel.type, sel.id) }, '✥'),
        h('button', { class: 'icon-btn', 'aria-label': 'Tourner', onclick: () => {
          const r = moveObject(this.st, this.hid, sel.id, sel.x, sel.y, sel.l, ((sel.rot + 1) % 4) as PlacedObject['rot']);
          if (!r.ok) toast(r.error ?? 'Impossible', 'alerte');
          this.game.world.structureDirty = true;
          this.refreshGhost();
        } }, '↻'),
        ...(def.colors ?? []).map((c) => h('button', { class: `swatch ${sel.color === c ? 'on' : ''}`, style: `background:${c};width:34px;height:34px;flex:0 0 auto`, 'aria-label': `Couleur ${c}`, onclick: () => { recolorObject(this.st, sel.id, c); this.game.world.structureDirty = true; this.updatePlaceBar(); } })),
        h('button', { class: 'btn coral small', onclick: () => {
          const r = sellObject(this.st, this.hid, sel.id);
          if (!r.ok) return toast(r.error ?? 'Impossible', 'alerte');
          toast(`Vendu : +${-(r.cost ?? 0)} §`, 'argent');
          sound.play('sell');
          this.selectedObj = null;
          this.game.world.structureDirty = true;
          this.refreshGhost();
          this.renderCatalog();
        } }, 'Vendre'),
        h('button', { class: 'icon-btn', 'aria-label': 'Fermer', onclick: () => { this.selectedObj = null; this.refreshGhost(); this.updatePlaceBar(); } }, '✕'),
      );
    }
    this.placeBar = barEl;
    this.game.el.append(barEl);
    this.ui.push(barEl);
  }

  private confirmPlace() {
    const p = this.placing;
    if (!p) return;
    this.snapshot();
    let r;
    if (p.moveId) r = moveObject(this.st, this.hid, p.moveId, p.x, p.y, this.level, p.rot);
    else r = placeObject(this.st, this.hid, p.type, p.x, p.y, this.level, p.rot, p.color);
    if (this.result(r)) {
      const s = this.game.world.tileToScreen(p.x + 0.5, p.y + 0.5);
      if (r.cost) this.showCost(r.cost, s.x, s.y);
      if (p.moveId || isStair(p.type) || CATALOG_BY_ID[p.type].cat === 'garage' || CATALOG_BY_ID[p.type].price > this.game.household.money) {
        this.placing = null;
        this.catalogMin = false;
      }
      this.renderCatalog();
    }
    this.refreshGhost();
    this.game.hud.refresh();
  }

  private buyTap(sx: number, sy: number) {
    const t = this.tileAt(sx, sy);
    if (this.placing) {
      const { w, d } = objSize({ type: this.placing.type, rot: this.placing.rot });
      this.placing.x = Math.max(0, Math.min(this.st.lot.w - w, t.x));
      this.placing.y = Math.max(0, Math.min(this.st.lot.h - d, t.y));
      this.refreshGhost();
      return;
    }
    const o = this.st.objects.find((ob) => ob.l === this.level && objTiles(ob).some((p) => p.x === t.x && p.y === t.y)) ?? this.st.objects.find((ob) => ob.id === this.game.world.objectAtBounds(sx, sy));
    this.selectedObj = o && !CATALOG_BY_ID[o.type]?.fixed ? o.id : null;
    if (o && CATALOG_BY_ID[o.type]?.fixed) toast('Cet objet ne peut pas être modifié');
    this.refreshGhost();
    this.updatePlaceBar();
  }

  private buyDrag(sx: number, sy: number) {
    if (!this.placing) return;
    const t = this.tileAt(sx, sy);
    const { w, d } = objSize({ type: this.placing.type, rot: this.placing.rot });
    this.placing.x = Math.max(0, Math.min(this.st.lot.w - w, t.x - Math.floor(w / 2)));
    this.placing.y = Math.max(0, Math.min(this.st.lot.h - d, t.y - Math.floor(d / 2)));
    this.refreshGhost();
  }
}
