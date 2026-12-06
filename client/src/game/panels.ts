// Panneaux d'information et fenêtres (emplois, magasin, courrier, voisins, animaux…).
import { h, sheet, svgEl, bar, toast, confirmBox, type Sheet } from '../ui/dom';
import { portraitSVG, petSVG, avatarSVG } from '../ui/avatar';
import {
  NEEDS, SKILLS, CAREERS, CAREERS_BY_ID, PRODUCTS, PRODUCTS_BY_ID, PET_SPECIES, PET_NAMES, TIERS, tierForEarned,
  moodOf, absMinute, getRel, relStatus, takeJob, quitJob, buyGroceries, adoptPet, inviteNeighbor, fmtMoney, fmtTime,
  WEEKDAYS, LOTS, isTownPlace, type TownPlace, houseValue, relocate, WORK_EVENTS, resolveWorkEvent, gameMode, TRAITS_BY_ID, FEARS, LIFE_REWARDS, PLACES, SEASONS, WEATHER_LABELS, env, settings, canGoOut, goOut, takeLoan, repayLoan, loanLimit, buyLifeReward, adoptChild, TOPS, BOTTOMS, ACCESSORIES, HAIR_STYLES, HAIR_COLORS, CLOTH_COLORS, simById, householdOf, apartmentFree, moveInApartment, queueAction, pick, type Pet,
} from '@sams/shared';
import type { Game } from './game';
import { familyEditor } from '../screens/cas';
import { sound } from '../audio';
import { api } from '../api';
import { nav } from '../main';
import { notify } from '../notify';
import { treePanel, challengesPanel, sharePanel } from './social';

export type PanelId =
  | 'sim' | 'competences' | 'travail' | 'relations' | 'famille' | 'courrier' | 'journal'
  | 'mail' | 'jobs' | 'store' | 'pets' | 'neighbors' | 'menu' | 'immeuble' | 'wardrobe' | 'outing' | 'bank' | 'rewards' | 'settings' | 'work' | 'move' | 'tree' | 'challenges' | 'share';

let open: Sheet | null = null;

export function openPanel(game: Game, id: PanelId, ctx: { simId?: string; delivery?: boolean } = {}) {
  open?.close();
  const s = PANELS[id === 'mail' ? 'courrier' : id](game, ctx);
  open = s;
}

const days = (d: number[]) => d.map((x) => WEEKDAYS[x].slice(0, 3).toLowerCase()).join(', ');

const PANELS: Record<Exclude<PanelId, 'mail'>, (g: Game, ctx: { simId?: string; delivery?: boolean }) => Sheet> = {
  sim(game) {
    const s = game.selected!;
    const sh = sheet(game.el, `${s.firstName} ${s.lastName}`);
    if (!s) return sh;
    const mood = moodOf(game.state, s);
    const now = absMinute(game.state);
    const k = s.kindness;
    const perso = k >= 60 ? '😇 Adorable' : k >= 25 ? '🙂 Gentil(le)' : k > -25 ? '😐 Équilibré(e)' : k > -60 ? '😠 Grincheux(se)' : '👿 Agressif(ve)';
    sh.body.append(
      h('div', { class: 'row' },
        h('div', { style: 'width:84px;height:84px;border-radius:50%;overflow:hidden;background:#dff3ef;border:3px solid #fff' }, svgEl(portraitSVG(s.appearance, s.stage, mood))),
        h('div', { class: 'grow' },
          h('div', { style: 'font-weight:900;font-size:18px' }, `${s.age} ans · ${{ bebe: 'Bébé', enfant: 'Enfant', ado: 'Ado', adulte: 'Adulte', senior: 'Senior' }[s.stage]}`),
          h('div', { class: 'muted' }, `Personnalité : ${perso}`),
          h('div', { class: 'muted' }, `Aime : ${s.tastes.food}, ${s.tastes.music}, ${s.tastes.hobby}`),
          h('div', { style: 'margin-top:6px' }, h('b', {}, `Humeur ${Math.round(mood)}/100`), bar(mood)),
        ),
      ),
      (s.traits?.length ? h('div', { class: 'chips', style: 'margin-top:10px' }, ...s.traits.map((t) => h('span', { class: 'chip', title: TRAITS_BY_ID[t]?.desc }, `${TRAITS_BY_ID[t]?.icon} ${TRAITS_BY_ID[t]?.label}`))) : ''),
      h('div', { class: 'sectitle' }, `Souhaits · ${s.happiness ?? 0} pts de bonheur`),
      (s.wishes?.length ? h('div', { class: 'list' }, ...s.wishes.map((w) => h('div', { class: 'item', style: 'padding:8px 12px' }, h('div', { class: 'emo' }, w.icon), h('div', { class: 'txt' }, h('b', {}, w.label), h('small', {}, `+${w.points} points`))))) : h('p', { class: 'muted' }, 'De nouveaux souhaits apparaissent chaque matin.')),
      s.fears?.length ? h('p', { class: 'muted', style: 'font-size:13px' }, `Peur : ${s.fears.map((f) => FEARS.find((x) => x.id === f)?.label).join(', ')}`) : '',
      s.school ? h('div', { class: 'kv' }, h('span', {}, '🎒 Moyenne scolaire'), h('b', {}, `${Math.round(s.school.grade / 5)}/20 ${s.school.homework ? '· devoirs faits ✅' : ''}`)) : '',
      h('button', { class: 'btn small light', style: 'margin-top:8px', onclick: () => { sh.close(); openPanel(game, 'rewards', { simId: s.id }); } }, '🏆 Dépenser mes points de bonheur'),
      h('div', { class: 'sectitle' }, 'Besoins'),
      ...NEEDS.map((n) => h('div', { class: 'need-row' }, h('span', {}, n.icon), h('span', {}, n.label), bar(s.needs[n.id]), h('small', {}, String(Math.round(s.needs[n.id]))))),
      h('div', { class: 'sectitle' }, 'Ressenti'),
      h('div', {}, ...(s.moodlets.filter((m) => m.until > now).length ? s.moodlets.filter((m) => m.until > now).map((m) => h('span', { class: `moodlet ${m.value >= 0 ? 'pos' : 'neg'}` }, `${m.value >= 0 ? '▲' : '▼'} ${m.label}`)) : [h('span', { class: 'muted' }, 'Rien de particulier')])),
      h('p', { class: 'muted', style: 'font-size:13px' }, 'La personnalité évolue chaque jour : un sim bien entouré devient adorable, un sim délaissé devient agressif.'),
      h('div', { class: 'sectitle' }, 'Compétences'),
      ...SKILLS.map((k) => h('div', { class: 'need-row', style: 'grid-template-columns:26px 100px 1fr 44px' }, h('span', {}, k.icon), h('span', {}, k.label), bar((s.skills[k.id] / 10) * 100, '#6a4c93'), h('small', { class: 'stars' }, `${Math.floor(s.skills[k.id])}/10`))),
    );
    return sh;
  },

  competences(game) {
    const s = game.selected!;
    const sh = sheet(game.el, `Compétences de ${s?.firstName ?? ''}`);
    if (!s) return sh;
    sh.body.append(
      h('p', { class: 'muted', style: 'margin-top:0' }, 'Les compétences progressent en pratiquant (chevalet, guitare, établi, ordinateur…) et permettent les promotions. Une bonne humeur accélère l’apprentissage.'),
      ...SKILLS.map((k) => {
        const v = s.skills[k.id];
        const lvl = Math.floor(v);
        return h('div', { class: 'need-row', style: 'grid-template-columns:26px 100px 1fr 44px' }, h('span', {}, k.icon), h('span', {}, k.label), bar((v / 10) * 100, '#6a4c93'), h('small', { class: 'stars' }, `${lvl}/10`));
      }),
    );
    return sh;
  },

  travail(game) {
    const s = game.selected!;
    const sh = sheet(game.el, 'Travail');
    if (!s) return sh;
    const render = () => {
      sh.body.innerHTML = '';
      if (s.stage === 'enfant') {
        sh.body.append(h('p', {}, `🎒 ${s.firstName} va à l’école en semaine de 8h à 15h.`));
        return;
      }
      if (s.job) {
        const c = CAREERS_BY_ID[s.job.careerId];
        const lvl = c.levels[s.job.level];
        const next = c.levels[s.job.level + 1];
        sh.body.append(
          h('div', { class: 'item' }, h('div', { class: 'emo' }, c.icon), h('div', { class: 'txt' }, h('b', {}, `${lvl.title} (${c.name})`), h('small', {}, `${c.start}h → ${c.start + c.hours}h · ${days(c.days)} · ${lvl.salary} §/jour`))),
          h('div', { class: 'sectitle' }, 'Performance'),
          bar(s.job.performance, '#3a86ff'),
          h('p', { class: 'muted' }, next ? `Prochaine promotion : ${next.title} (${next.salary} §/jour). Il faut une performance élevée et ${SKILLS.find((x) => x.id === c.skill)?.label} niveau ${next.skill} (actuel : ${Math.floor(s.skills[c.skill])}).` : 'Sommet de la carrière atteint ! 🏆'),
          h('p', { class: 'muted' }, 'Astuce : partez au travail de bonne humeur pour améliorer la performance. Le covoiturage passe 45 minutes avant.'),
          h('button', { class: 'btn light block', onclick: async () => { if (await confirmBox(game.el, `${s.firstName} doit-il/elle vraiment démissionner ?`, 'Démissionner')) { quitJob(game.state, s.id); render(); } } }, 'Démissionner'),
        );
      } else {
        sh.body.append(
          h('p', {}, `${s.firstName} n’a pas d’emploi.`),
          h('p', { class: 'muted' }, 'Lisez les petites annonces dans la boîte aux lettres, ou cherchez sur un ordinateur ou un téléphone.'),
          h('button', { class: 'btn block', onclick: () => {
            const mb = game.state.objects.find((o) => o.type === 'ordinateur' || o.type === 'pc-gamer' || o.type === 'telephone') ?? game.state.objects.find((o) => o.type === 'boite-lettres');
            if (mb) {
              queueAction(game.state, s.id, mb.type === 'boite-lettres' ? 'journal' : 'chercher-emploi', { kind: 'obj', id: mb.id });
              sh.close();
              toast(`${s.firstName} va consulter les annonces`);
            }
          } }, '📰 Aller lire les annonces'),
        );
      }
    };
    render();
    return sh;
  },

  relations(game) {
    const s = game.selected!;
    const sh = sheet(game.el, `Relations de ${s?.firstName ?? ''}`);
    if (!s) return sh;
    const st = game.state;
    const people = [
      ...st.sims.filter((o) => o.id !== s.id).map((o) => ({ id: o.id, name: `${o.firstName} ${o.lastName}`, a: o.appearance, stage: o.stage, here: true })),
      ...st.neighbors.filter((n) => !st.sims.some((o) => o.id === n.id)).map((n) => ({ id: n.id, name: `${n.firstName} ${n.lastName}`, a: n.appearance, stage: n.stage, here: false })),
    ];
    const rows = people.map((p) => ({ p, r: st.relationships[[s.id, p.id].sort().join('|')] })).filter((x) => x.r || x.p.here).sort((a, b) => (b.r?.amitie ?? 0) - (a.r?.amitie ?? 0));
    if (!rows.length) sh.body.append(h('p', {}, 'Aucune relation pour le moment. Invitez des voisins par téléphone ou ordinateur !'));
    for (const { p, r } of rows) {
      const rel = r ?? getRel(st, s.id, p.id);
      sh.body.append(h('div', { class: 'item' },
        h('div', { style: 'width:52px;height:52px;border-radius:50%;overflow:hidden;background:#dff3ef;flex:0 0 auto' }, svgEl(portraitSVG(p.a, p.stage))),
        h('div', { class: 'txt' },
          h('b', {}, p.name), h('small', {}, `${relStatus(rel)}${rel.together ? ' 💞' : ''}`),
          h('div', { style: 'display:grid;grid-template-columns:22px 1fr;gap:4px;align-items:center;margin-top:4px' },
            h('span', {}, '🤝'), bar(50 + rel.amitie / 2, rel.amitie >= 0 ? '#3bb273' : '#e5484d'),
            h('span', {}, '❤️'), bar(rel.amour, '#ef476f'),
          ),
        ),
      ));
    }
    return sh;
  },

  famille(game) {
    const hh = game.household;
    const sh = sheet(game.el, `Foyer ${hh.name}`);
    const render = () => {
      sh.body.innerHTML = '';
      const tier = tierForEarned(hh.earnedTotal);
      const next = TIERS[tier + 1];
      sh.body.append(
        h('div', { class: 'kv' }, h('span', {}, 'Argent'), h('b', {}, fmtMoney(hh.money))),
        h('div', { class: 'kv' }, h('span', {}, 'Total gagné'), h('b', {}, fmtMoney(hh.earnedTotal))),
        h('div', { class: 'kv' }, h('span', {}, 'Catalogue'), h('b', {}, TIERS[tier].label)),
        next ? h('div', {}, h('small', { class: 'muted' }, `Prochain catalogue « ${next.label} » à ${fmtMoney(next.earned)} gagnés`), bar((hh.earnedTotal / next.earned) * 100, '#f3a712')) : h('small', {}, '🏆 Catalogue complet débloqué !'),
        h('div', { class: 'sectitle' }, 'Garde-manger'),
      );
      const pantry = Object.entries(hh.pantry).filter(([, n]) => n > 0);
      if (!pantry.length) sh.body.append(h('p', { class: 'muted' }, 'Vide ! Faites les courses au BalouMarché (boîte aux lettres → aller au magasin) ou commandez en ligne. Sans provisions, chaque repas est facturé.'));
      sh.body.append(h('div', { class: 'chips' }, ...pantry.map(([p, n]) => h('span', { class: 'chip' }, `${PRODUCTS_BY_ID[p]?.icon} ${PRODUCTS_BY_ID[p]?.name} ×${n}`))));
      sh.body.append(h('div', { class: 'sectitle' }, 'Animaux'));
      if (!hh.pets.length) sh.body.append(h('p', { class: 'muted' }, 'Pas encore d’animal. Adoptez-en un depuis un ordinateur.'));
      for (const p of hh.pets) sh.body.append(petRow(p));
      sh.body.append(h('div', { class: 'sectitle' }, 'Membres'));
      for (const s of game.members()) sh.body.append(h('div', { class: 'item' },
        h('div', { style: 'width:46px;height:46px;border-radius:50%;overflow:hidden;background:#dff3ef' }, svgEl(portraitSVG(s.appearance, s.stage))),
        h('div', { class: 'txt' }, h('b', {}, `${s.firstName} ${s.lastName}`), h('small', {}, s.job ? `${CAREERS_BY_ID[s.job.careerId].levels[s.job.level].title}` : s.stage === 'enfant' || s.stage === 'ado' ? 'Écolier' : 'Sans emploi')),
      ));
    };
    render();
    return sh;
  },

  courrier(game) {
    const hh = game.household;
    const sh = sheet(game.el, '✉️ Courrier');
    const mails = game.state.mail.filter((m) => !m.householdId || m.householdId === hh.id).slice().reverse();
    if (!mails.length) sh.body.append(h('p', {}, 'Pas de courrier.'));
    const list = h('div', { class: 'list' });
    for (const m of mails) {
      const item = h('div', { class: `item ${m.read ? '' : 'unread'}`, role: 'button', onclick: () => {
        m.read = true;
        item.classList.remove('unread');
        const d = sheet(game.el, m.subject);
        d.body.append(h('p', { class: 'muted' }, `De : ${m.from} · jour ${m.day + 1}`), h('div', { style: 'white-space:pre-wrap;font-size:16px;line-height:1.45' }, m.body));
        game.hud.refresh();
      } }, h('div', { class: 'emo' }, m.read ? '📭' : '📬'), h('div', { class: 'txt' }, h('b', {}, m.subject), h('small', {}, `${m.from} · jour ${m.day + 1}`)));
      list.append(item);
    }
    sh.body.append(list);
    return sh;
  },

  journal(game) {
    const sh = sheet(game.el, '📜 Journal');
    const list = h('div', { class: 'list' });
    for (const e of game.state.log.slice().reverse().slice(0, 60)) list.append(h('div', { class: 'item', style: 'padding:8px 12px' }, h('div', { class: 'txt' }, h('small', {}, `Jour ${e.day + 1} · ${fmtTime(e.minute)}`), h('span', {}, e.text))));
    sh.body.append(list);
    return sh;
  },

  jobs(game, ctx) {
    const s = simById(game.state, ctx.simId ?? game.state.selectedSim);
    const hh = s ? householdOf(game.state, s) : game.household;
    const sh = sheet(game.el, '💼 Offres d’emploi', { full: true });
    if (!s || !hh) return sh;
    const fromPaper = !game.state.objects.some((o) => (o.type === 'ordinateur' || o.type === 'pc-gamer' || o.type === 'telephone') && s.queue[0]?.objId === o.id);
    const offers = fromPaper && hh.jobOffers.length ? hh.jobOffers.map((id) => CAREERS_BY_ID[id]).filter(Boolean) : CAREERS;
    sh.body.append(h('p', { class: 'muted', style: 'margin-top:0' }, fromPaper && hh.jobOffers.length ? 'Les petites annonces du jour (le journal change chaque jour). Sur ordinateur, toutes les offres sont visibles.' : `Toutes les offres de Balouville pour ${s.firstName}.`));
    for (const c of offers) {
      const lvl = c.levels[0];
      const ok = c.minStage.includes(s.stage as 'ado');
      sh.body.append(h('div', { class: 'item' },
        h('div', { class: 'emo' }, c.icon),
        h('div', { class: 'txt' }, h('b', {}, `${lvl.title} — ${c.name}`), h('small', {}, `${c.desc} ${c.start}h→${c.start + c.hours}h, ${days(c.days)}. ${lvl.salary} §/jour. Compétence : ${SKILLS.find((x) => x.id === c.skill)?.label}.`)),
        h('button', { class: 'btn small', disabled: !ok || s.job?.careerId === c.id, onclick: () => {
          const err = takeJob(game.state, s.id, c.id);
          if (err) toast(err, 'alerte');
          sh.close();
        } }, ok ? (s.job?.careerId === c.id ? 'Actuel' : 'Postuler') : 'Âge'),
      ));
    }
    return sh;
  },

  store(game, ctx) {
    const hh = game.household;
    const delivery = !!ctx.delivery;
    const sh = sheet(game.el, delivery ? '🛒 BalouMarché — livraison' : '🏪 BalouMarché', { full: true, cls: 'store' });
    const cart: Record<string, number> = {};
    const s = simById(game.state, ctx.simId ?? '');
    const total = () => Object.entries(cart).reduce((a, [id, n]) => a + PRODUCTS_BY_ID[id].price * n, 0) + (delivery ? 15 : 0);
    const totalEl = h('b', { style: 'flex:1;font-size:17px' });
    const pay = h('button', { class: 'btn sun', 'data-testid': 'pay' }, 'Payer');
    const upd = () => {
      totalEl.textContent = `Total : ${fmtMoney(total())}${delivery ? ' (livraison 15 §)' : ''} · Solde ${fmtMoney(hh.money)}`;
      pay.disabled = total() > hh.money || !Object.values(cart).some((n) => n > 0);
    };
    sh.body.append(h('div', { class: 'store-head' }), h('p', { style: 'margin-top:0' }, s ? `${s.firstName} pousse son caddie dans les rayons…` : 'Choisissez vos produits.'));
    const aisles: [string, string][] = [['nourriture', '🥖 Rayon alimentation'], ['boisson', '🧃 Rayon boissons'], ['loisir', '🎲 Rayon loisirs']];
    const favs = new Set(game.members().map((m) => m.tastes.food));
    for (const [kind, title] of aisles) {
      const shelf = h('div', { class: 'shelf' });
      for (const p of PRODUCTS.filter((x) => x.kind === kind)) {
        const q = h('b', {}, '0');
        shelf.append(h('div', { class: `product ${p.tasteMatch && favs.has(p.tasteMatch) ? 'fav' : ''}` },
          h('span', { class: 'emo' }, p.icon), p.name, h('div', { class: 'pr' }, `${p.price} §`), h('small', { class: 'muted' }, `${p.portions} portions`),
          h('div', { class: 'qty' },
            h('button', { 'aria-label': `Retirer ${p.name}`, onclick: () => { cart[p.id] = Math.max(0, (cart[p.id] ?? 0) - 1); q.textContent = String(cart[p.id]); upd(); } }, '−'),
            q,
            h('button', { 'aria-label': `Ajouter ${p.name}`, onclick: () => { cart[p.id] = (cart[p.id] ?? 0) + 1; q.textContent = String(cart[p.id]); upd(); } }, '+'),
          ),
        ));
      }
      sh.body.append(h('div', { class: 'aisle' }, h('h3', {}, title), shelf));
    }
    pay.addEventListener('click', () => {
      const err = buyGroceries(game.state, hh.id, cart, delivery);
      if (err) return toast(err, 'alerte');
      toast('Merci de votre visite ! Les provisions sont dans le frigo.', 'argent');
      sh.close();
    });
    sh.body.append(h('div', { class: 'cart-bar' }, '🛒', totalEl, pay));
    upd();
    return sh;
  },

  wardrobe(game, ctx) {
    const s = simById(game.state, ctx.simId ?? game.state.selectedSim);
    const sh = sheet(game.el, `👗 Garde-robe de ${s?.firstName ?? ''}`, { full: true });
    if (!s) return sh;
    const a = s.appearance;
    const before = { ...a };
    const prev = h('div', { class: 'preview', style: 'height:30vh;min-height:180px' }, h('div', { class: 'floor' }));
    const pv = h('div', { style: 'display:contents' });
    prev.append(pv);
    const body = h('div');
    const chips = (opts: { id: string; label: string }[], val: string, set: (v: string) => void) => h('div', { class: 'chips' }, ...opts.map((o) => h('button', { class: `chip ${val === o.id ? 'on' : ''}`, onclick: () => { set(o.id); render(); } }, o.label)));
    const sw = (cols: string[], val: string, set: (v: string) => void) => h('div', { class: 'swatches' }, ...cols.map((c) => h('button', { class: `swatch ${val === c ? 'on' : ''}`, style: `background:${c}`, 'aria-label': c, onclick: () => { set(c); render(); } })));
    const f = (l: string, ...c: Node[]) => h('div', { class: 'field' }, h('label', {}, l), ...c);
    const render = () => {
      pv.innerHTML = avatarSVG(a, { stage: s.stage, pose: 'wave', mood: 85 });
      body.innerHTML = '';
      body.append(
        f('Haut', chips(TOPS, a.top, (v) => (a.top = v))), f('Couleur du haut', sw(CLOTH_COLORS, a.topColor, (v) => (a.topColor = v))),
        a.top === 'robe' ? h('span') : f('Bas', chips(BOTTOMS, a.bottom, (v) => (a.bottom = v))),
        a.top === 'robe' ? h('span') : f('Couleur du bas', sw(CLOTH_COLORS, a.bottomColor, (v) => (a.bottomColor = v))),
        f('Chaussures', sw(['#2b2d42', '#ffffff', '#a0522d', '#e63946', '#111111', '#3a86ff', '#ffd166'], a.shoesColor, (v) => (a.shoesColor = v))),
        f('Accessoire', chips(ACCESSORIES, a.accessory, (v) => (a.accessory = v))),
        f('Coiffure (miroir de poche !)', chips(HAIR_STYLES, a.hairStyle, (v) => (a.hairStyle = v))), f('Couleur des cheveux', sw(HAIR_COLORS, a.hairColor, (v) => (a.hairColor = v))),
      );
    };
    render();
    sh.body.append(prev, body, h('div', { class: 'row', style: 'position:sticky;bottom:0;background:var(--cream);padding:8px 0' },
      h('button', { class: 'btn light grow', onclick: () => { Object.assign(a, before); sh.close(); } }, 'Annuler'),
      h('button', { class: 'btn sun grow', onclick: () => { sound.play('levelup'); toast(`${s.firstName} a une nouvelle tenue !`); sh.close(); } }, '✓ Valider'),
    ));
    return sh;
  },

  outing(game, ctx) {
    const s = simById(game.state, ctx.simId ?? game.state.selectedSim);
    const sh = sheet(game.el, '🏙️ Sortir en ville');
    if (!s) return sh;
    const e = env(game.state);
    sh.body.append(h('p', { class: 'muted', style: 'margin-top:0' }, `${s.firstName} peut sortir quelques heures. Météo : ${WEATHER_LABELS[e.weather].icon} ${WEATHER_LABELS[e.weather].label}, ${e.temp} °C.`));
    if (game.home) {
      sh.body.append(h('p', {}, 'Vous êtes déjà en sortie.'), h('button', { class: 'btn block', onclick: () => { sh.close(); game.leaveTown(); } }, '🏠 Rentrer à la maison'));
      return sh;
    }
    // qui part ? (sortie visible : parc, café, salle de sport)
    const team = new Set([s.id]);
    const avail = game.members().filter((m) => !m.away && m.stage !== 'bebe');
    if (avail.length > 1) {
      const chips = h('div', { class: 'chips' });
      const renderChips = () => {
        chips.innerHTML = '';
        for (const m of avail) chips.append(h('button', { class: `chip ${team.has(m.id) ? 'on' : ''}`, onclick: () => { if (team.has(m.id) && team.size > 1) team.delete(m.id); else team.add(m.id); renderChips(); } }, m.firstName));
      };
      renderChips();
      sh.body.append(h('div', { class: 'field' }, h('label', {}, 'Qui y va ? (parc, café, salle de sport)'), chips));
    }
    for (const p of PLACES) {
      const why = canGoOut(game.state, s, p.id);
      if (isTownPlace(p.id)) {
        sh.body.append(h('div', { class: 'item' },
          h('div', { class: 'emo' }, p.icon),
          h('div', { class: 'txt' }, h('b', {}, `${p.label} · on y va vraiment`), h('small', {}, `${p.desc} Jusqu’à 6 h · ${p.cost ? p.cost + ' § par personne' : 'gratuit'}${why ? ' · ' + why : ''}`)),
          h('button', { class: 'btn small sun', 'data-testid': `town-${p.id}`, disabled: !!why, onclick: () => { sh.close(); game.goToTown(p.id as TownPlace, [...team]); } }, 'Y aller')));
        continue;
      }
      sh.body.append(h('div', { class: 'item' },
        h('div', { class: 'emo' }, p.icon),
        h('div', { class: 'txt' }, h('b', {}, p.label), h('small', {}, `${p.desc} ${p.hours} h · ${p.cost ? p.cost + ' §' : 'gratuit'}${why ? ' · ' + why : ''}`)),
        h('button', { class: 'btn small', disabled: !!why, onclick: () => { const err = goOut(game.state, s.id, p.id); if (err) toast(err, 'alerte'); else { sound.play('car'); sh.close(); } } }, 'Y aller'),
      ));
    }
    return sh;
  },

  bank(game) {
    const hh = game.household;
    const sh = sheet(game.el, '🏦 Banque de Balouville');
    const render = () => {
      sh.body.innerHTML = '';
      sh.body.append(h('div', { class: 'kv' }, h('span', {}, 'Solde'), h('b', {}, fmtMoney(hh.money))));
      if (hh.loan) {
        sh.body.append(
          h('div', { class: 'kv' }, h('span', {}, 'Reste à rembourser'), h('b', {}, fmtMoney(hh.loan.remaining))),
          h('div', { class: 'kv' }, h('span', {}, 'Prélèvement quotidien'), h('b', {}, fmtMoney(hh.loan.daily))),
          h('button', { class: 'btn block', style: 'margin-top:10px', onclick: () => { const e = repayLoan(game.state, hh.id); if (e) toast(e, 'alerte'); render(); } }, 'Tout rembourser maintenant'),
        );
      } else {
        const max = loanLimit(hh);
        sh.body.append(h('p', {}, `Empruntez jusqu’à ${fmtMoney(max)} (intérêts 10 %, remboursés en 30 jours).`));
        for (const amt of [1000, 2500, 5000, 10000, 20000].filter((a) => a <= max)) {
          sh.body.append(h('button', { class: 'btn light block', style: 'margin:4px 0', onclick: () => { const e = takeLoan(game.state, hh.id, amt); if (e) toast(e, 'alerte'); else sound.play('coin'); render(); } }, `Emprunter ${fmtMoney(amt)}`));
        }
      }
      sh.body.append(h('p', { class: 'muted', style: 'font-size:13px' }, 'Attention : après 3 jours à découvert, l’huissier saisit votre objet le plus cher.'));
    };
    render();
    return sh;
  },

  rewards(game, ctx) {
    const s = simById(game.state, ctx.simId ?? game.state.selectedSim);
    const sh = sheet(game.el, '🏆 Récompenses de vie');
    if (!s) return sh;
    const render = () => {
      sh.body.innerHTML = '';
      sh.body.append(h('p', { style: 'margin-top:0' }, `${s.firstName} a `, h('b', {}, `${s.happiness ?? 0} points de bonheur`), '. On en gagne en réalisant ses souhaits.'));
      for (const r of LIFE_REWARDS) {
        const owned = s.perks?.includes(r.id);
        sh.body.append(h('div', { class: 'item' }, h('div', { class: 'emo' }, r.icon), h('div', { class: 'txt' }, h('b', {}, r.label), h('small', {}, `${r.desc} · ${r.cost} pts`)),
          h('button', { class: 'btn small', disabled: owned || (s.happiness ?? 0) < r.cost, onclick: () => { const e = buyLifeReward(game.state, s.id, r.id); if (e) toast(e, 'alerte'); render(); } }, owned ? 'Acquis' : 'Obtenir')));
      }
    };
    render();
    return sh;
  },

  work(game, ctx) {
    const s = simById(game.state, ctx.simId ?? game.state.selectedSim);
    const sh = sheet(game.el, '💼 Au travail');
    if (!s) return sh;
    const render = (result?: string) => {
      sh.body.innerHTML = '';
      const c = s.job ? CAREERS_BY_ID[s.job.careerId] : undefined;
      if (!s.job || s.away?.reason !== 'travail') {
        sh.body.append(h('p', {}, `${s.firstName} n’est pas au travail.`));
        return;
      }
      const w = s.work;
      sh.body.append(
        h('div', { class: 'item' }, h('div', { class: 'emo' }, c?.icon ?? '💼'), h('div', { class: 'txt' }, h('b', {}, `${s.firstName} · ${c?.levels[s.job.level].title}`), h('small', {}, `Retour à ${fmtTime(s.away.until % 1440)} · bilan du jour : performance ${w && w.perf >= 0 ? '+' : ''}${Math.round(w?.perf ?? 0)}${w?.money ? `, prime ${w.money} §` : ''}`))),
      );
      if (result) sh.body.append(h('p', { style: 'font-weight:800;font-size:17px' }, result));
      const def = w?.event ? WORK_EVENTS.find((e) => e.id === w.event) : undefined;
      if (!def) {
        sh.body.append(h('p', { class: 'muted' }, 'Tout est calme pour le moment. Une nouvelle situation arrivera bientôt.'));
        return;
      }
      sh.body.append(h('div', { class: 'sectitle' }, def.title), h('p', { style: 'font-size:16px;margin-top:0' }, def.text.replace('{nom}', s.firstName)),
        h('div', { class: 'list' }, ...def.options.map((o, i) => h('button', { class: 'btn light block', style: 'justify-content:flex-start', onclick: () => { render(resolveWorkEvent(game.state, s.id, i)); game.hud.refresh(); } }, `${o.icon} ${o.label}${o.check ? ' 🎲' : ''}`))),
        h('p', { class: 'muted', style: 'font-size:13px' }, '🎲 = résultat selon les compétences de votre sim.'));
    };
    render();
    return sh;
  },

  move(game) {
    const sh = sheet(game.el, '🚚 Déménager');
    if (game.state.households.length > 1) {
      sh.body.append(h('p', {}, 'Le déménagement se fait depuis une maison individuelle.'));
      return sh;
    }
    const hh = game.household;
    const v = houseValue(game.state, hh.id);
    sh.body.append(
      h('p', { style: 'margin-top:0' }, 'Votre maison est vendue (terrain, construction et meubles) et votre famille repart sur un nouveau terrain avec son argent, ses animaux, ses relations et ses objets débloqués. Elle retrouve un kit de camping le temps de reconstruire.'),
      h('div', { class: 'kv' }, h('span', {}, 'Terrain'), h('b', {}, fmtMoney(v.lot))),
      h('div', { class: 'kv' }, h('span', {}, 'Construction (50 %)'), h('b', {}, fmtMoney(v.build))),
      h('div', { class: 'kv' }, h('span', {}, 'Meubles (60 %)'), h('b', {}, fmtMoney(v.objects))),
      h('div', { class: 'kv' }, h('span', {}, 'Budget après la vente'), h('b', { style: 'color:#1f7a3f' }, fmtMoney(hh.money + v.total))),
      h('div', { class: 'sectitle' }, 'Terrains disponibles'),
    );
    const list = h('div', { class: 'list' }, h('p', { class: 'muted' }, 'Chargement…'));
    sh.body.append(list);
    api.saves().then((saves) => {
      list.innerHTML = '';
      const taken = new Set(saves.map((x) => x.lotId));
      for (const lot of LOTS.filter((l) => l.kind === 'maison' && l.id !== game.state.lotId)) {
        const left = hh.money + v.total - lot.price;
        const busy = taken.has(lot.id);
        list.append(h('div', { class: 'item' }, h('div', { class: 'emo' }, lot.price >= 50000 ? '🏰' : '🏡'),
          h('div', { class: 'txt' }, h('b', {}, lot.name), h('small', {}, `${lot.w}×${lot.h} cases · ${fmtMoney(lot.price)} · reste ${fmtMoney(left)}${busy ? ' · déjà habité' : ''}`)),
          h('button', { class: 'btn small', disabled: busy || left < 0, onclick: async () => {
            if (!(await confirmBox(game.el, `Vendre la maison et déménager au ${lot.name} ? Il vous restera ${fmtMoney(left)}.`, 'Déménager'))) return;
            try {
              relocate(game.state, lot.id); // vérification locale (message d'erreur immédiat)
              await game.save(true, true);
              const created = await api.relocate(game.saveId, lot.id);
              sh.close();
              game.dispose();
              nav.game(created.id, created.state, created.revision);
            } catch (e) {
              toast((e as Error).message, 'alerte');
            }
          } }, 'Y aller')));
      }
    }).catch((e) => { list.innerHTML = ''; list.append(h('p', { class: 'err' }, (e as Error).message)); });
    return sh;
  },

  settings(game) {
    const sh = sheet(game.el, '⚙️ Réglages de la partie');
    const set = settings(game.state);
    const render = () => {
      sh.body.innerHTML = '';
      sh.body.append(
        h('div', { class: 'field' }, h('label', {}, 'Vieillissement'), h('div', { class: 'chips' },
          h('button', { class: `chip ${set.aging ? 'on' : ''}`, onclick: () => { set.aging = true; render(); } }, 'Activé'),
          h('button', { class: `chip ${!set.aging ? 'on' : ''}`, onclick: () => { set.aging = false; render(); } }, 'Désactivé'))),
        h('div', { class: 'field' }, h('label', {}, 'Durée d’une année de sim'), h('div', { class: 'chips' }, ...[3, 5, 7, 10].map((d) => h('button', { class: `chip ${set.yearDays === d ? 'on' : ''}`, onclick: () => { set.yearDays = d; render(); } }, `${d} jours`)))),
        notify.supported ? h('div', { class: 'field' }, h('label', {}, 'Notifications'), h('div', { class: 'chips' },
          h('button', { class: `chip ${notify.enabled ? 'on' : ''}`, 'data-testid': 'notify-on', onclick: async () => { if (!(await notify.enable())) toast('Notifications refusées par le navigateur', 'alerte'); render(); } }, '🔔 Activées'),
          h('button', { class: `chip ${!notify.enabled ? 'on' : ''}`, onclick: () => { notify.disable(); render(); } }, '🔕 Désactivées'))) : '',
        notify.supported ? h('p', { class: 'muted', style: 'font-size:13px;margin-top:-6px' }, 'Quand le jeu est ouvert en arrière-plan, le temps continue et vous êtes prévenu : retour du travail ou de l’école, décision au travail, faim. Jeu fermé = temps arrêté, donc pas de notification.') : '',
        h('div', { class: 'field' }, h('label', {}, 'Mode de jeu'), h('div', { class: 'chips' },
          h('button', { class: `chip ${gameMode(game.state) === 'libre' ? 'on' : ''}`, onclick: () => { (set as { mode?: string }).mode = 'libre'; render(); } }, '🌿 Libre'),
          h('button', { class: `chip ${gameMode(game.state) === 'activite' ? 'on' : ''}`, onclick: () => { (set as { mode?: string }).mode = 'activite'; render(); } }, '💼 Activité'))),
        h('p', { class: 'muted', style: 'font-size:13px;margin-top:-6px' }, gameMode(game.state) === 'activite' ? 'Mode Activité : vous prenez les décisions pendant la journée de travail (réunions, clients, heures sup…). Salaire +5 % et promotions plus rapides si vous choisissez bien.' : 'Mode Libre : le travail se fait tout seul, vous profitez de la maison sans pression.'),
        h('p', { class: 'muted', style: 'font-size:13px' }, `Saison actuelle : ${SEASONS[env(game.state).season].icon} ${SEASONS[env(game.state).season].label}. Chaque saison dure 7 jours.`),
      );
    };
    render();
    return sh;
  },

  pets(game) {
    const hh = game.household;
    const sh = sheet(game.el, '🐾 Refuge de Balouville');
    let species: (typeof PET_SPECIES)[number] = PET_SPECIES[0];
    let color: string = species.colors[0];
    const name = h('input', { class: 'input', value: pick(PET_NAMES), maxlength: 14, 'aria-label': 'Nom de l’animal' });
    const preview = h('div', { style: 'width:160px;height:120px;margin:0 auto' });
    const body = h('div');
    const render = () => {
      preview.innerHTML = petSVG(species.id, color);
      body.innerHTML = '';
      body.append(
        h('div', { class: 'chips' }, ...PET_SPECIES.map((sp) => h('button', { class: `chip ${sp.id === species.id ? 'on' : ''}`, onclick: () => { species = sp; color = sp.colors[0]; render(); } }, `${sp.icon} ${sp.label} · ${sp.price} §`))),
        h('div', { style: 'height:10px' }),
        h('div', { class: 'swatches' }, ...species.colors.map((c) => h('button', { class: `swatch ${c === color ? 'on' : ''}`, style: `background:${c}`, 'aria-label': c, onclick: () => { color = c; render(); } }))),
      );
    };
    render();
    sh.body.append(h('div', { class: 'sectitle' }, '👶 Adopter un enfant · 1 000 §'), h('div', { class: 'row' },
      ...[[1, 'Bébé'], [7, 'Enfant'], [14, 'Ado']].map(([age, label]) => h('button', { class: 'btn small light', onclick: () => { const e = adoptChild(game.state, hh.id, age as number); if (e) toast(e, 'alerte'); else sh.close(); } }, label as string))),
      h('div', { class: 'sectitle' }, '🐾 Adopter un animal'));
    sh.body.append(preview, body, h('div', { class: 'field', style: 'margin-top:12px' }, h('label', {}, 'Nom'), name),
      h('button', { class: 'btn block sun', onclick: () => {
        const err = adoptPet(game.state, hh.id, species.id, name.value.trim(), color, species.price);
        if (err) return toast(err, 'alerte');
        sh.close();
      } }, 'Adopter'));
    return sh;
  },

  neighbors(game) {
    const sh = sheet(game.el, '📞 Voisinage');
    const s = game.selected;
    sh.body.append(h('p', { class: 'muted', style: 'margin-top:0' }, 'Invitez un voisin à passer. Discutez, devenez amis… voire plus, et proposez-lui d’emménager !'));
    for (const n of game.state.neighbors) {
      const r = s ? game.state.relationships[[s.id, n.id].sort().join('|')] : undefined;
      sh.body.append(h('div', { class: 'item' },
        h('div', { style: 'width:52px;height:52px;border-radius:50%;overflow:hidden;background:#dff3ef;flex:0 0 auto' }, svgEl(portraitSVG(n.appearance, n.stage))),
        h('div', { class: 'txt' }, h('b', {}, `${n.firstName} ${n.lastName}`), h('small', {}, `${n.age} ans · ${n.address}${r ? ` · ${relStatus(r)}` : ''}`)),
        h('button', { class: 'btn small', onclick: () => {
          const err = inviteNeighbor(game.state, n.id);
          if (err) return toast(err, 'alerte');
          sh.close();
        } }, 'Inviter'),
      ));
    }
    return sh;
  },

  immeuble(game) {
    const sh = sheet(game.el, '🏢 Familles de la résidence');
    const render = () => {
      sh.body.innerHTML = '';
      for (const hh of game.state.households) {
        const n = game.state.sims.filter((s) => s.householdId === hh.id).length;
        sh.body.append(h('div', { class: 'item' },
          h('div', { class: 'emo' }, hh.id === game.household.id ? '⭐' : '🏠'),
          h('div', { class: 'txt' }, h('b', {}, `Famille ${hh.name}`), h('small', {}, `${hh.zone?.label ?? 'Maison'} · ${n} habitant(s) · ${fmtMoney(hh.money)}`)),
          hh.id === game.household.id ? h('span', { class: 'muted' }, 'Active') : h('button', { class: 'btn small', onclick: () => { game.switchHousehold(hh.id); sh.close(); } }, 'Jouer'),
        ));
      }
      const free = apartmentFree(game.state);
      if (free.length) {
        sh.body.append(h('p', { class: 'muted' }, `${free.length} appartement(s) libre(s).`),
          h('button', { class: 'btn block sun', onclick: () => {
            sh.close();
            const ed = sheet(game.el, 'Nouvelle famille', { full: true });
            familyEditor(ed.body, {
              maxFamilies: 1,
              title: 'Nouvelle famille',
              submitLabel: '✔ Emménager',
              onCancel: () => ed.close(),
              onSubmit: (fams) => {
                const nh = moveInApartment(game.state, { name: fams[0].name, members: fams[0].members });
                if (!nh) return toast('Plus d’appartement libre', 'alerte');
                ed.close();
                game.world.structureDirty = true;
                game.switchHousehold(nh.id);
                toast(`Bienvenue à la famille ${nh.name} !`, 'social');
              },
            });
          } }, '➕ Faire emménager une famille'));
      }
    };
    render();
    return sh;
  },

  tree: (game) => treePanel(game),
  challenges: (game) => challengesPanel(game),
  share: (game) => sharePanel(game),

  menu(game) {
    const sh = sheet(game.el, 'Menu');
    sh.body.append(
      h('div', { class: 'list' },
        h('button', { class: 'btn block', onclick: () => { game.save(false); sh.close(); } }, '💾 Sauvegarder'),
        h('button', { class: 'btn block light', onclick: () => { game.world.highWalls = !game.world.highWalls; game.world.structureDirty = true; sh.close(); } }, game.world.highWalls ? '🧱 Murs coupés' : '🧱 Murs pleins'),
        h('div', { class: 'row' },
          h('button', { class: 'btn light grow', 'data-testid': 'menu-challenges', onclick: () => { sh.close(); openPanel(game, 'challenges'); } }, '🏆 Défis'),
          h('button', { class: 'btn light grow', onclick: () => { sh.close(); openPanel(game, 'tree'); } }, '🌳 Arbre')),
        game.home ? '' : h('button', { class: 'btn block light', 'data-testid': 'menu-share', onclick: () => { sh.close(); openPanel(game, 'share'); } }, '🌍 Partager ma maison'),
        h('button', { class: 'btn block light', onclick: () => { sh.close(); openPanel(game, 'journal'); } }, '📜 Journal des événements'),
        game.state.lot.kind === 'immeuble' ? h('button', { class: 'btn block light', onclick: () => { sh.close(); openPanel(game, 'immeuble'); } }, '🏢 Familles de la résidence') : '',
        h('button', { class: 'btn block light', onclick: () => { sh.close(); openPanel(game, 'settings'); } }, '⚙️ Réglages (mode de jeu, âge)'),
        game.state.lot.kind === 'maison' && !game.home ? h('button', { class: 'btn block light', onclick: () => { sh.close(); openPanel(game, 'move'); } }, '🚚 Déménager') : '',
        h('button', { class: 'btn block light', onclick: () => { game.world.roofs = !game.world.roofs; game.world.structureDirty = true; sh.close(); } }, game.world.roofs ? '🏠 Masquer les toits' : '🏠 Afficher les toits'),
        h('button', { class: 'btn block light', onclick: () => { sh.close(); soundPanel(game); } }, sound.settings.muted ? '🔇 Son et musique' : '🔊 Son et musique'),
        h('button', { class: 'btn block light', onclick: () => { sh.close(); help(game); } }, '❓ Aide'),
        h('button', { class: 'btn block coral', onclick: () => { sh.close(); game.quit(); } }, '🚪 Sauvegarder et quitter'),
      ),
      h('p', { class: 'muted', style: 'text-align:center;font-size:13px' }, `${game.state.lot.name} · jour ${game.state.time.day + 1} · ${WEEKDAYS[game.state.time.day % 7]}`),
    );
    return sh;
  },
};

function petRow(p: Pet) {
  return h('div', { class: 'item' },
    h('div', { style: 'width:60px;height:45px', html: petSVG(p.species, p.color) }),
    h('div', { class: 'txt' }, h('b', {}, p.name),
      h('div', { style: 'display:grid;grid-template-columns:22px 1fr;gap:4px;align-items:center' }, h('span', {}, '🦴'), bar(p.needs.faim), h('span', {}, '❤️'), bar(p.needs.affection, '#ef476f'))),
  );
}

function help(game: Game) {
  const sh = sheet(game.el, 'Aide');
  const tips = [
    ['Contrôles', 'Touchez un objet ou un sim pour ouvrir la roue d’actions. Touchez le sol pour vous déplacer. Glissez pour bouger la vue, pincez ou double-touchez pour zoomer.'],
    ['Besoins', 'Faim, soif, énergie, hygiène, distraction et social. Les sims s’occupent d’eux-mêmes quand vous ne leur donnez pas d’ordre, mais pas toujours au mieux !'],
    ['Argent', 'Trouvez un emploi (boîte aux lettres, ordinateur, téléphone). Les compétences permettent aussi de vendre des toiles, sculptures, romans, applis…'],
    ['Construction', 'Outil « Pièce » : glissez pour poser sol + murs d’un coup. Ajoutez portes et fenêtres en touchant un mur. Les étages et le grenier se posent au-dessus d’un sol ou d’un mur ; reliez-les avec un escalier (mode Achat → Construction).'],
    ['Temps', 'Le temps s’arrête quand le jeu est fermé ou en mode Construction/Achat. Quand toute la famille dort ou travaille, utilisez l’avance rapide.'],
    ['Personnalité', 'Un sim heureux devient de plus en plus gentil. Un sim délaissé devient agressif et cherche la bagarre.'],
  ];
  for (const [t, d] of tips) sh.body.append(h('div', { class: 'sectitle' }, t), h('p', { style: 'margin:0' }, d));
}

export function soundPanel(game: Game) {
  const sh = sheet(game.el, '🔊 Son et musique');
  const slider = (label: string, key: 'music' | 'sfx' | 'ambience') => {
    const r = h('input', { type: 'range', class: 'slider', min: 0, max: 1, step: 0.05, value: sound.settings[key], 'aria-label': label });
    r.addEventListener('input', () => { sound.settings[key] = Number(r.value); sound.save(); if (key === 'sfx') sound.play('coin'); });
    return h('div', { class: 'field' }, h('label', {}, label), r);
  };
  const mute = h('button', { class: 'btn block light' });
  const upd = () => (mute.textContent = sound.settings.muted ? '🔇 Son coupé — toucher pour réactiver' : '🔊 Couper tout le son');
  mute.addEventListener('click', () => { sound.settings.muted = !sound.settings.muted; sound.save(); upd(); });
  upd();
  sh.body.append(slider('🎵 Musique', 'music'), slider('🔔 Effets et voix', 'sfx'), slider('🐦 Ambiance (oiseaux, grillons)', 'ambience'), mute,
    h('p', { class: 'muted', style: 'font-size:13px' }, 'Tous les sons sont générés en direct par le jeu : rien à télécharger.'));
  return sh;
}
