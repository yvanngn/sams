import { api } from '../api';
import { toast } from '../ui/dom';
// Interface du jeu (DOM au-dessus du canvas).
import { h, svgEl, bar } from '../ui/dom';
import { portraitSVG } from '../ui/avatar';
import {
  fmtTime, fmtMoney, WEEKDAYS, weekday, moodOf, NEEDS, actionIcon, actionLabel, cancelAction, LEVEL_LABELS,
  MIN_LEVEL, MAX_LEVEL, ACTIONS, env, WEATHER_LABELS, SEASONS,
} from '@sams/shared';
import type { Game } from './game';
import { SPEEDS } from './game';
import { openPanel } from './panels';

export interface Hud { update(dt: number): void; refresh(): void }

export function createHud(game: Game): Hud {
  const el = game.el;
  const money = h('div', { class: 'pill money', 'aria-label': 'Argent', role: 'button', onclick: () => openPanel(game, 'famille') });
  const clockB = h('b');
  const clockS = h('small');
  const clock = h('div', { class: 'pill clock', 'aria-label': 'Heure' }, h('div', { class: 'clock' }, clockB, clockS));
  const speeds = h('div', { class: 'pill speeds', role: 'group', 'aria-label': 'Vitesse du temps' });
  const famSwitch = h('button', { class: 'pill', style: 'border:0;font-size:15px', onclick: () => openPanel(game, 'immeuble') });
  const menu = h('button', { class: 'icon-btn', 'aria-label': 'Menu', onclick: () => openPanel(game, 'menu') }, '☰');
  const top = h('div', { class: 'hud-top' }, money, clock, speeds, famSwitch, h('div', { class: 'grow' }), menu);
  const family = h('div', { class: 'family-col', 'aria-label': 'Famille' });
  const queue = h('div', { class: 'queue', 'aria-label': 'Actions en attente' });
  const needs = h('div', { class: 'mini-needs', role: 'button', 'aria-label': 'Besoins', onclick: () => openPanel(game, 'sim') });
  const modes = h('div', { class: 'modes', role: 'tablist' });
  const dock = h('div', { class: 'dock' });
  const bottom = h('div', { class: 'hud-bottom' }, modes, dock);
  const levels = h('div', { class: 'levelbar', 'aria-label': 'Niveaux' });
  const ff = h('div', { class: 'ff-banner' });
  const zoom = h('div', { class: 'zoombar' },
    h('button', { class: 'icon-btn', 'aria-label': 'Zoomer', onclick: () => game.world.zoomAt(game.world.app.screen.width / 2, game.world.app.screen.height / 2, 1.25) }, '＋'),
    h('button', { class: 'icon-btn', 'aria-label': 'Dézoomer', onclick: () => game.world.zoomAt(game.world.app.screen.width / 2, game.world.app.screen.height / 2, 0.8) }, '－'),
    h('button', { class: 'icon-btn', 'aria-label': 'Centrer sur le personnage', onclick: () => { const s = game.selected; if (s && !s.away) game.world.centerOn(s.pos.x, s.pos.y, s.pos.l); else game.world.fitLot(game.state); } }, '🎯'),
  );
  el.append(top, family, queue, needs, bottom, levels, ff, zoom);
  if (game.visit) {
    const v = game.visit;
    const likeBtn = h('button', { class: `btn small ${v.liked ? 'light' : 'coral'}`, disabled: v.liked || v.owner === 'moi', onclick: async () => {
      try {
        const r = await api.like(game.saveId);
        v.liked = true;
        v.likes = r.likes;
        likeBtn.textContent = `❤️ ${r.likes}`;
        (likeBtn as HTMLButtonElement).disabled = true;
      } catch (e) {
        toast((e as Error).message, 'alerte');
      }
    } }, `${v.liked ? '❤️' : '🤍'} ${v.likes}`);
    el.append(h('div', { class: 'visit-banner' },
      h('div', { class: 'txt' }, h('b', {}, `Famille ${game.state.households[0]?.name ?? ''}`), h('small', {}, `chez ${v.pseudo} · visite`)),
      likeBtn,
      h('button', { class: 'btn small', 'data-testid': 'leave-visit', onclick: () => game.quit() }, '✕ Quitter'),
    ));
  }

  let lastRun = 1;
  const renderSpeeds = () => {
    speeds.innerHTML = '';
    const labels = ['⏸', '▶', '▶▶', '▶▶▶'];
    if (window.innerWidth < 520) {
      // version compacte : pause + vitesse qui défile
      const paused = game.speedIndex === 0;
      speeds.append(
        h('button', { class: paused ? 'on' : '', 'aria-label': paused ? 'Reprendre' : 'Pause', onclick: () => game.setSpeed(paused ? lastRun : 0) }, paused ? '▶' : '⏸'),
        h('button', { class: !paused ? 'on' : '', 'aria-label': 'Changer la vitesse', style: 'width:46px;font-size:13px', onclick: () => { lastRun = paused ? lastRun : (game.speedIndex % 3) + 1; game.setSpeed(lastRun); } }, `×${SPEEDS[paused ? lastRun : game.speedIndex]}`),
      );
      return;
    }
    SPEEDS.forEach((_, i) => speeds.append(h('button', { class: game.speedIndex === i && !game.ultra ? 'on' : '', 'aria-label': ['Pause', 'Normal', 'Rapide', 'Très rapide'][i], onclick: () => game.setSpeed(i) }, labels[i])));
  };

  const renderModes = () => {
    modes.innerHTML = '';
    const ms: [typeof game.mode, string, string][] = [['vie', '🏠', 'Vie'], ['construction', '🔨', 'Bâtir'], ['achat', '🛋️', 'Achat']];
    for (const [m, i, l] of ms) modes.append(h('button', { class: game.mode === m ? 'on' : '', role: 'tab', 'aria-selected': String(game.mode === m), onclick: () => game.setMode(m), 'data-mode': m }, i, h('small', {}, l)));
  };

  const unread = () => game.state.mail.filter((m) => !m.read && (!m.householdId || m.householdId === game.household.id)).length;
  const renderDock = () => {
    dock.innerHTML = '';
    dock.style.display = game.mode === 'vie' ? '' : 'none';
    const items: [string, string, string, number?][] = [
      ['sim', '😊', 'Sim'],
      ['travail', '💼', 'Travail'],
      ['relations', '💞', 'Amis'],
      ['famille', '🏡', 'Foyer'],
      ['courrier', '✉️', 'Courrier', unread()],
    ];
    for (const [p, i, l, b] of items) dock.append(h('button', { onclick: () => openPanel(game, p as never), 'aria-label': l, 'data-panel': p }, i, h('small', {}, l), b ? h('span', { class: 'badge' }, String(b)) : ''));
  };

  const renderLevels = () => {
    levels.innerHTML = '';
    const used = new Set(game.state.floors.filter((f) => f.tiles.some((t) => t) || Object.keys(f.walls).length).map((f) => f.level));
    used.add(0);
    for (let l = MAX_LEVEL; l >= MIN_LEVEL; l--) {
      // en mode vie, seulement les niveaux existants ; en construction, tous
      if (game.mode === 'vie' && !used.has(l)) continue;
      levels.append(h('button', { class: `lv ${game.world.viewLevel === l ? 'on' : ''}`, 'aria-label': LEVEL_LABELS[l], title: LEVEL_LABELS[l], onclick: () => game.setLevel(l) }, l === -1 ? 'SS' : l === 0 ? 'RDC' : l === 2 ? 'Gren.' : `${l}er`));
    }
    levels.style.display = levels.children.length > 1 ? '' : 'none';
    levels.style.bottom = game.mode === 'vie' ? '' : 'calc(220px + var(--safe-bottom))';
  };

  const renderFamily = () => {
    family.innerHTML = '';
    for (const s of game.members()) {
      const mood = moodOf(game.state, s);
      const c = mood > 60 ? '#3ddc84' : mood > 35 ? '#ffd166' : '#ff5a5f';
      family.append(
        h('button', { class: `portrait ${s.id === game.state.selectedSim ? 'on' : ''} ${s.away ? 'away' : ''}`, 'aria-label': s.firstName, onclick: () => { game.select(s.id); if (s.away?.reason === 'travail' && s.work) openPanel(game, 'work', { simId: s.id }); }, 'data-sim': s.id },
          s.work?.event ? h('span', { class: 'badge-alert' }, '!') : '',
          svgEl(portraitSVG(s.appearance, s.stage, mood)),
          h('span', { class: 'moodring', style: `background:${c}` }),
          s.away ? h('span', { class: 'tag' }, s.away.reason === 'travail' ? 'Travail' : s.away.reason === 'ecole' ? 'École' : s.away.reason === 'sortie' ? 'En ville' : 'Sorti') : '',
        ),
      );
    }
    family.style.display = game.mode === 'vie' ? '' : 'none';
  };

  let lastQueueKey = '';
  const renderQueue = () => {
    const s = game.selected;
    const key = game.mode + (s ? s.id + s.queue.map((q) => q.uid + q.started).join() : '');
    const prog = queue.querySelector('.prog i') as HTMLElement | null;
    if (key === lastQueueKey) {
      if (prog && s?.queue[0]) {
        const d = ACTIONS[s.queue[0].def]?.duration ?? 1;
        prog.style.width = `${Math.min(100, (s.queue[0].progress / d) * 100)}%`;
      }
      return;
    }
    lastQueueKey = key;
    queue.innerHTML = '';
    if (!s || game.mode !== 'vie') return;
    s.queue.forEach((q, i) => {
      queue.append(h('button', { class: i === 0 ? 'first' : '', 'aria-label': `Annuler : ${actionLabel(q)}`, title: actionLabel(q), onclick: () => { cancelAction(game.state, s.id, q.uid); renderQueue(); } },
        actionIcon(q), q.def.startsWith('__') && q.def !== '__aller' ? '' : h('span', { class: 'x' }, '✕'), i === 0 && q.started ? h('span', { class: 'prog' }, h('i', { style: 'width:0%' })) : ''));
    });
  };

  const renderNeeds = () => {
    const s = game.selected;
    needs.style.display = s && game.mode === 'vie' ? '' : 'none';
    if (!s) return;
    if (s.stage === 'bebe') {
      needs.innerHTML = '';
      needs.append(h('div', { class: 'mood' }, `${s.firstName} · bébé`));
      for (const n of NEEDS.filter((x) => ['faim', 'hygiene', 'energie', 'social'].includes(x.id))) needs.append(h('div', { class: 'nb' }, h('span', {}, n.icon), bar(s.needs[n.id])));
      return;
    }
    const mood = moodOf(game.state, s);
    needs.innerHTML = '';
    const word = mood > 75 ? 'Radieux' : mood > 60 ? 'Content' : mood > 40 ? 'Ça va' : mood > 25 ? 'Morose' : 'Malheureux';
    needs.append(h('div', { class: 'mood' }, `${s.firstName} · ${word}`));
    if (s.wishes?.length) needs.append(h('div', { style: 'text-align:center;font-size:16px;letter-spacing:4px', title: 'Souhaits' }, s.wishes.map((w) => w.icon).join('')));
    if (s.away) {
      needs.append(h('div', { class: 'muted', style: 'font-size:13px;text-align:center' }, s.away.reason === 'travail' ? `Au travail jusqu’à ${fmtTime(s.away.until % 1440)}` : s.away.reason === 'ecole' ? 'À l’école' : 'En sortie'));
      return;
    }
    for (const n of NEEDS) needs.append(h('div', { class: 'nb', title: n.label }, h('span', {}, n.icon), bar(s.needs[n.id])));
  };

  const renderTop = () => {
    const hh = game.household;
    money.textContent = fmtMoney(hh.money);
    money.classList.toggle('neg', hh.money < 0);
    clockB.textContent = fmtTime(game.state.time.minute);
    const e = env(game.state);
    clockS.textContent = `${WEEKDAYS[weekday(game.state.time.day)].slice(0, 3)}. j${game.state.time.day + 1} · ${SEASONS[e.season].icon}${WEATHER_LABELS[e.weather].icon} ${e.temp}°`;
    if (game.state.households.length > 1) {
      famSwitch.style.display = '';
      famSwitch.textContent = `🏢 ${hh.name}`;
    } else famSwitch.style.display = 'none';
    speeds.style.display = game.mode === 'vie' ? '' : 'none';
  };

  const renderFF = () => {
    const ms = game.members();
    const all = ms.length > 0 && ms.every((s) => s.away || s.react?.anim === 'sleep' || (s.queue[0]?.started && (s.queue[0].def === 'dormir' || s.queue[0].def === 'sieste')));
    ff.innerHTML = '';
    if (game.mode !== 'vie' || !all) return;
    if (game.ultra) ff.append(h('button', { class: 'btn small coral', onclick: () => game.setSpeed(1) }, '⏩ Avance rapide… (toucher pour arrêter)'));
    else ff.append(h('button', { class: 'btn small sun', onclick: () => game.setUltra(), 'data-testid': 'ultra' }, ms.every((s) => s.away) ? '⏩ Avancer jusqu’au retour' : '⏩ Avancer jusqu’au réveil'));
  };

  let acc = 0;
  let slow = 0;
  const hud: Hud = {
    update(dt) {
      acc += dt;
      slow += dt;
      if (acc < 0.2) return;
      acc = 0;
      renderTop();
      renderQueue();
      if (slow > 1) {
        slow = 0;
        renderNeeds();
        renderFamily();
        renderFF();
        const u = unread();
        const badge = dock.querySelector('[data-panel="courrier"] .badge');
        if ((badge?.textContent ?? '0') !== String(u)) renderDock();
      }
    },
    refresh() {
      renderSpeeds();
      renderModes();
      renderDock();
      renderLevels();
      renderFamily();
      renderNeeds();
      renderTop();
      renderFF();
      lastQueueKey = '';
      renderQueue();
      zoom.style.display = game.mode === 'vie' ? '' : 'none';
    },
  };
  hud.refresh();
  const onResize = () => renderSpeeds();
  window.addEventListener('resize', onResize);
  return hud;
}
