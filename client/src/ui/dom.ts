type Attrs = Record<string, unknown> & { class?: string; style?: string };
type Child = Node | string | number | false | null | undefined | Child[];

/** mini-constructeur d'éléments DOM */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (k === 'style') el.setAttribute('style', String(v));
    else if (k === 'html') el.innerHTML = String(v);
    else if (k in el && typeof v !== 'string') (el as unknown as Record<string, unknown>)[k] = v;
    else el.setAttribute(k, String(v));
  }
  append(el, children);
  return el;
}

function append(el: Node, children: Child[]) {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else if (c instanceof Node) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }
}

export function svgEl(markup: string): HTMLElement {
  const d = document.createElement('span');
  d.style.display = 'contents';
  d.innerHTML = markup;
  return d;
}

export function clear(el: Element) {
  while (el.firstChild) el.removeChild(el.firstChild);
}

export function toast(text: string, kind?: string, ms = 3200) {
  const box = document.getElementById('toasts');
  if (!box) return;
  // pas plus de 3 toasts à la fois
  while (box.children.length >= 3) box.firstChild?.remove();
  const t = h('div', { class: `toast ${kind ?? ''}` }, text);
  box.appendChild(t);
  setTimeout(() => {
    t.style.transition = 'opacity .3s';
    t.style.opacity = '0';
    setTimeout(() => t.remove(), 320);
  }, ms);
}

export interface Sheet { el: HTMLElement; body: HTMLElement; close: () => void; setTitle: (t: string) => void }

/** panneau glissant depuis le bas (mobile) / flottant (desktop) */
export function sheet(parent: HTMLElement, title: string, opts: { full?: boolean; onClose?: () => void; cls?: string } = {}): Sheet {
  const back = h('div', { class: 'sheet-backdrop' });
  const titleEl = h('h2', {}, title);
  const body = h('div', { class: 'sheet-body' });
  const close = () => {
    back.remove();
    el.remove();
    opts.onClose?.();
  };
  const el = h('div', { class: `sheet ${opts.full ? 'full' : ''} ${opts.cls ?? ''}`, role: 'dialog', 'aria-label': title },
    h('div', { class: 'grabber' }),
    h('div', { class: 'sheet-head' }, titleEl, h('button', { class: 'close', 'aria-label': 'Fermer', onclick: close }, '✕')),
    body,
  );
  back.addEventListener('click', close);
  // glisser vers le bas pour fermer
  let sy = 0;
  let dragging = false;
  el.addEventListener('touchstart', (e) => {
    if (body.scrollTop > 0) return;
    sy = e.touches[0].clientY;
    dragging = true;
  }, { passive: true });
  el.addEventListener('touchmove', (e) => {
    if (!dragging) return;
    const dy = e.touches[0].clientY - sy;
    if (dy > 0) el.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  el.addEventListener('touchend', (e) => {
    if (!dragging) return;
    dragging = false;
    const dy = (e.changedTouches[0]?.clientY ?? sy) - sy;
    if (dy > 110) close();
    else el.style.transform = '';
  });
  parent.append(back, el);
  import('../audio').then((m) => m.sound.play('open'));
  return { el, body, close, setTitle: (t) => (titleEl.textContent = t) };
}

export function confirmBox(parent: HTMLElement, text: string, okLabel = 'Confirmer'): Promise<boolean> {
  return new Promise((resolve) => {
    let done = false;
    const s = sheet(parent, 'Confirmation', { onClose: () => !done && resolve(false) });
    s.body.append(
      h('p', { style: 'font-size:17px' }, text),
      h('div', { class: 'row' },
        h('button', { class: 'btn light grow', onclick: () => { done = true; s.close(); resolve(false); } }, 'Annuler'),
        h('button', { class: 'btn coral grow', onclick: () => { done = true; s.close(); resolve(true); } }, okLabel),
      ),
    );
  });
}

export function bar(value: number, color?: string) {
  const v = Math.max(0, Math.min(100, value));
  const c = color ?? (v > 60 ? '#3bb273' : v > 30 ? '#f3a712' : '#e5484d');
  return h('div', { class: 'bar' }, h('i', { style: `width:${v}%;background:${c}` }));
}

export function vibrate(ms = 12) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* ignoré */
  }
}
