import { h, svgEl, toast } from '../ui/dom';
import { avatarSVG, portraitSVG, type Pose } from '../ui/avatar';
import { api } from '../api';
import { nav } from '../main';
import {
  LOTS_BY_ID, SKIN_TONES, HAIR_COLORS, EYE_COLORS, CLOTH_COLORS, HAIR_STYLES, TOPS, BOTTOMS, ACCESSORIES, TASTE_OPTIONS,
  FIRST_NAMES, LAST_NAMES, TRAITS, TRAITS_BY_ID, MAX_TRAITS, randomDraft, stageForAge, newGame, serialize, pick, type FamilyDraft, type SimDraft, type Gender,
} from '@sams/shared';

const TABS = ['Identité', 'Corps', 'Cheveux', 'Tenue', 'Goûts', 'Caractère'] as const;
type Tab = (typeof TABS)[number];
const MAX_MEMBERS = 8;

export interface FamilyEditorOpts {
  maxFamilies: number;
  title: string;
  submitLabel: string;
  onCancel: () => void;
  onSubmit: (families: FamilyDraft[]) => Promise<void> | void;
}

/** éditeur de famille(s) : création de sims complète */
export function familyEditor(el: HTMLElement, opts: FamilyEditorOpts) {
  const last = pick(LAST_NAMES);
  const families: FamilyDraft[] = [{ name: last, members: [randomDraft(last, Math.random, { age: 28 })] }];
  let fi = 0;
  let mi = 0;
  let tab: Tab = 'Identité';
  let pose: Pose = 'stand';
  let busy = false;

  const fam = () => families[fi];
  const cur = () => fam().members[mi];

  const preview = h('div', { class: 'preview' }, h('div', { class: 'floor' }));
  const previewSvg = h('div', { style: 'display:contents' });
  preview.append(previewSvg);
  const membersRow = h('div', { class: 'members' });
  const familiesRow = h('div', { class: 'cas-tabs' });
  const tabsRow = h('div', { class: 'cas-tabs' });
  const panel = h('div');
  const famName = h('input', { class: 'input', maxlength: 24, placeholder: 'Nom de famille', 'aria-label': 'Nom de la famille' });
  famName.addEventListener('input', () => {
    fam().name = famName.value;
    renderFamilies();
  });

  const renderPreview = () => {
    const m = cur();
    previewSvg.innerHTML = avatarSVG(m.appearance, { pose, stage: stageForAge(m.age), mood: 85 });
  };
  const poses: Pose[] = ['stand', 'wave', 'stand', 'armsUp', 'stand', 'talk'];
  let pi = 0;
  const timer = setInterval(() => {
    pi = (pi + 1) % poses.length;
    pose = poses[pi];
    renderPreview();
  }, 1600);

  const renderFamilies = () => {
    familiesRow.innerHTML = '';
    if (opts.maxFamilies <= 1) return;
    families.forEach((f, i) =>
      familiesRow.append(h('button', { class: i === fi ? 'on' : '', onclick: () => { fi = i; mi = 0; renderAll(); } }, `🏠 ${f.name || 'Famille'} (${f.members.length})`)),
    );
    if (families.length < opts.maxFamilies)
      familiesRow.append(h('button', { onclick: () => {
        const ln = pick(LAST_NAMES);
        families.push({ name: ln, members: [randomDraft(ln)] });
        fi = families.length - 1;
        mi = 0;
        renderAll();
      } }, '+ Famille'));
  };

  const renderMembers = () => {
    membersRow.innerHTML = '';
    fam().members.forEach((m, i) =>
      membersRow.append(h('button', { class: `member ${i === mi ? 'on' : ''}`, onclick: () => { mi = i; renderAll(); }, 'aria-label': m.firstName },
        svgEl(portraitSVG(m.appearance, stageForAge(m.age))), h('div', {}, m.firstName || '?'))),
    );
    if (fam().members.length < MAX_MEMBERS)
      membersRow.append(h('button', { class: 'member add', onclick: () => {
        fam().members.push(randomDraft(fam().name || pick(LAST_NAMES)));
        mi = fam().members.length - 1;
        renderAll();
      }, 'aria-label': 'Ajouter un membre', 'data-testid': 'add-member' }, '+', h('small', { style: 'font-size:11px' }, 'Ajouter')));
  };

  const chips = <T extends string>(options: readonly { id: T; label: string }[] | readonly T[], value: string, set: (v: T) => void) =>
    h('div', { class: 'chips' }, (options as readonly (T | { id: T; label: string })[]).map((o) => {
      const id = (typeof o === 'string' ? o : o.id) as T;
      const label = typeof o === 'string' ? o : o.label;
      return h('button', { class: `chip ${value === id ? 'on' : ''}`, onclick: () => { set(id); renderAll(); } }, label);
    }));
  const swatches = (colors: string[], value: string, set: (c: string) => void, label: string) => {
    // nuancier + couleur libre
    const picker = h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(value) ? value : '#888888', 'aria-label': `${label} : couleur libre`, class: 'swatch', style: `padding:0;border:3px solid #fff;background:conic-gradient(red,yellow,lime,cyan,blue,magenta,red);${colors.includes(value) ? '' : 'box-shadow:0 0 0 3px var(--navy)'}` });
    picker.addEventListener('input', () => { set(picker.value); renderPreview(); renderMembers(); });
    picker.addEventListener('change', () => renderAll());
    return h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': label }, colors.map((c) => h('button', { class: `swatch ${value === c ? 'on' : ''}`, style: `background:${c}`, 'aria-label': c, onclick: () => { set(c); renderAll(); } })), picker);
  };
  const field = (label: string, ...content: (Node | string)[]) => h('div', { class: 'field' }, h('label', {}, label), ...content);
  const slider = (min: number, max: number, step: number, value: number, set: (v: number) => void, label: string) => {
    const s = h('input', { type: 'range', class: 'slider', min, max, step, value, 'aria-label': label });
    s.addEventListener('input', () => { set(Number(s.value)); renderPreview(); renderMembers(); });
    s.addEventListener('change', () => renderAll());
    return s;
  };

  const renderPanel = () => {
    const m = cur();
    const a = m.appearance;
    panel.innerHTML = '';
    switch (tab) {
      case 'Identité': {
        const fn = h('input', { class: 'input', value: m.firstName, maxlength: 18, 'aria-label': 'Prénom', 'data-testid': 'firstname' });
        fn.addEventListener('input', () => { m.firstName = fn.value; renderMembers(); });
        const ln = h('input', { class: 'input', value: m.lastName, maxlength: 18, 'aria-label': 'Nom' });
        ln.addEventListener('input', () => { m.lastName = ln.value; });
        const ageLabel = h('b', {}, `${m.age} ans (${{ bebe: 'bébé', enfant: 'enfant', ado: 'ado', adulte: 'adulte', senior: 'senior' }[stageForAge(m.age)]})`);
        const age = slider(1, 90, 1, m.age, (v) => { m.age = v; ageLabel.textContent = `${v} ans (${stageForAge(v)})`; }, 'Âge');
        panel.append(
          field('Prénom', h('div', { class: 'row' }, h('div', { class: 'grow' }, fn), h('button', { class: 'btn small light', onclick: () => { m.firstName = pick(FIRST_NAMES[m.gender]); renderAll(); }, 'aria-label': 'Prénom au hasard' }, '🎲'))),
          field('Nom', ln),
          field('Genre', chips([{ id: 'femme', label: '♀ Femme' }, { id: 'homme', label: '♂ Homme' }, { id: 'autre', label: '⚧ Autre' }] as { id: Gender; label: string }[], m.gender, (g) => (m.gender = g))),
          field('Âge', ageLabel, age),
        );
        break;
      }
      case 'Corps':
        panel.append(
          field('Taille', slider(0.85, 1.15, 0.01, a.height, (v) => (a.height = v), 'Taille')),
          field('Corpulence', slider(0.8, 1.35, 0.01, a.weight, (v) => (a.weight = v), 'Corpulence')),
          field('Peau', swatches(SKIN_TONES, a.skin, (c) => (a.skin = c), 'Couleur de peau')),
          field('Yeux', swatches(EYE_COLORS, a.eyeColor, (c) => (a.eyeColor = c), 'Couleur des yeux')),
          field('Accessoire', chips(ACCESSORIES, a.accessory, (v) => (a.accessory = v))),
        );
        break;
      case 'Cheveux':
        panel.append(
          field('Coiffure', chips(HAIR_STYLES, a.hairStyle, (v) => (a.hairStyle = v))),
          field('Couleur', swatches(HAIR_COLORS, a.hairColor, (c) => (a.hairColor = c), 'Couleur des cheveux')),
        );
        break;
      case 'Tenue':
        panel.append(
          field('Haut', chips(TOPS, a.top, (v) => (a.top = v))),
          field('Couleur du haut', swatches(CLOTH_COLORS, a.topColor, (c) => (a.topColor = c), 'Couleur du haut')),
          a.top === 'robe' ? '' : field('Bas', chips(BOTTOMS, a.bottom, (v) => (a.bottom = v))),
          a.top === 'robe' ? '' : field('Couleur du bas', swatches(CLOTH_COLORS, a.bottomColor, (c) => (a.bottomColor = c), 'Couleur du bas')),
          field('Chaussures', swatches(['#2b2d42', '#ffffff', '#a0522d', '#e63946', '#111111', '#3a86ff', '#ffd166'], a.shoesColor, (c) => (a.shoesColor = c), 'Chaussures')),
        );
        break;
      case 'Caractère': {
        const tr = (m.traits ??= []);
        panel.append(
          h('p', { class: 'muted', style: 'margin-top:0' }, `Choisissez jusqu’à ${MAX_TRAITS} traits : ils changent les envies, les besoins et l’apprentissage.`),
          h('div', { class: 'chips' }, ...TRAITS.map((t) => {
            const on = tr.includes(t.id);
            const clash = !on && tr.some((o) => t.not?.includes(o) || TRAITS_BY_ID[o]?.not?.includes(t.id));
            return h('button', {
              class: `chip ${on ? 'on' : ''}`, title: t.desc, disabled: clash || (!on && tr.length >= MAX_TRAITS),
              onclick: () => { if (on) tr.splice(tr.indexOf(t.id), 1); else tr.push(t.id); renderAll(); },
            }, `${t.icon} ${t.label}`);
          })),
          h('div', { class: 'list', style: 'margin-top:10px' }, ...tr.map((id) => h('div', { class: 'item', style: 'padding:8px 12px' }, h('div', { class: 'emo' }, TRAITS_BY_ID[id].icon), h('div', { class: 'txt' }, h('b', {}, TRAITS_BY_ID[id].label), h('small', {}, TRAITS_BY_ID[id].desc))))),
        );
        break;
      }
      case 'Goûts':
        panel.append(
          h('p', { class: 'muted', style: 'margin-top:0' }, 'Les goûts influencent l’humeur : plat préféré, loisir favori qui rend plus heureux et fait progresser plus vite…'),
          field('🍽️ Plat préféré', chips(TASTE_OPTIONS.food, m.tastes.food, (v) => (m.tastes.food = v))),
          field('🎨 Couleur préférée', chips(TASTE_OPTIONS.color, m.tastes.color, (v) => (m.tastes.color = v))),
          field('🎵 Musique', chips(TASTE_OPTIONS.music, m.tastes.music, (v) => (m.tastes.music = v))),
          field('⭐ Loisir favori', chips(TASTE_OPTIONS.hobby, m.tastes.hobby, (v) => (m.tastes.hobby = v))),
        );
        break;
    }
  };

  const renderTabs = () => {
    tabsRow.innerHTML = '';
    for (const t of TABS) tabsRow.append(h('button', { class: t === tab ? 'on' : '', onclick: () => { tab = t; renderTabs(); renderPanel(); } }, t));
  };

  function renderAll() {
    famName.value = fam().name;
    renderFamilies();
    renderMembers();
    renderTabs();
    renderPanel();
    renderPreview();
  }

  const randomize = () => {
    const m = cur();
    const d = randomDraft(fam().name, Math.random, { age: m.age, gender: m.gender });
    Object.assign(m, { appearance: d.appearance, tastes: d.tastes, firstName: d.firstName, traits: d.traits });
    renderAll();
  };
  const removeMember = () => {
    if (fam().members.length <= 1) {
      if (families.length > 1) {
        families.splice(fi, 1);
        fi = 0;
        mi = 0;
        renderAll();
      } else toast('Il faut au moins un membre dans la famille');
      return;
    }
    fam().members.splice(mi, 1);
    mi = Math.max(0, mi - 1);
    renderAll();
  };

  const submit = h('button', { class: 'btn sun big block', 'data-testid': 'cas-done' }, opts.submitLabel);
  submit.addEventListener('click', async () => {
    if (busy) return;
    for (const f of families) {
      if (!f.name.trim()) return toast('Donnez un nom à chaque famille', 'alerte');
      if (!f.members.some((m) => stageForAge(m.age) === 'adulte' || stageForAge(m.age) === 'senior')) return toast(`La famille ${f.name} doit compter au moins un adulte`, 'alerte');
      for (const m of f.members) if (!m.firstName.trim()) return toast('Chaque membre doit avoir un prénom', 'alerte');
      for (const m of f.members) if (!m.lastName.trim()) m.lastName = f.name;
    }
    busy = true;
    submit.disabled = true;
    try {
      await opts.onSubmit(families);
    } catch (e) {
      toast((e as Error).message, 'alerte');
    }
    busy = false;
    submit.disabled = false;
  });

  el.append(
    h('div', { class: 'topbar-page' }, h('button', { class: 'icon-btn', onclick: opts.onCancel, 'aria-label': 'Retour' }, '←'), h('h1', {}, opts.title)),
    familiesRow,
    h('div', { class: 'cas' },
      h('div', {},
        preview,
        h('div', { class: 'row', style: 'margin-top:10px' },
          h('button', { class: 'btn small light grow', onclick: randomize }, '🎲 Au hasard'),
          h('button', { class: 'btn small light', onclick: removeMember, 'aria-label': 'Retirer ce membre' }, '🗑️'),
        ),
        h('div', { class: 'sectitle', style: 'color:#fff' }, 'Membres de la famille'),
        membersRow,
      ),
      h('div', { class: 'card' },
        h('div', { class: 'field' }, h('label', {}, 'Nom de la famille'), famName),
        tabsRow,
        panel,
        h('div', { style: 'height:12px' }),
        submit,
      ),
    ),
  );
  renderAll();
  return () => clearInterval(timer);
}

export function casScreen(el: HTMLElement, lotId: string) {
  const lot = LOTS_BY_ID[lotId];
  const page = h('div', { class: 'page' });
  const wrap = h('div', { class: 'wrap' });
  page.append(wrap);
  el.append(page);
  return familyEditor(wrap, {
    maxFamilies: lot.kind === 'immeuble' ? lot.apartments ?? 4 : 1,
    title: lot.kind === 'immeuble' ? `Familles de la ${lot.name}` : 'Créez votre famille',
    submitLabel: '✔ Emménager à Balouville',
    onCancel: () => nav.city(),
    onSubmit: async (families: FamilyDraft[]) => {
      const state = newGame(lotId, families.map((f) => ({ name: f.name.trim(), members: f.members.map((m: SimDraft) => ({ ...m, firstName: m.firstName.trim(), lastName: m.lastName.trim() })) })));
      const { id, revision } = await api.createSave(serialize(state));
      nav.game(id, state, revision);
    },
  });
}
