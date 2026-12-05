// Roue d'actions radiale, adaptée au doigt.
import { h, vibrate } from '../ui/dom';
import { sound } from '../audio';

export interface WheelOption { icon: string; label: string; enabled?: boolean; reason?: string; cls?: string; onClick: () => void }

let current: { close: () => void } | null = null;

export function closeWheel() {
  current?.close();
  current = null;
}

export function showWheel(parent: HTMLElement, x: number, y: number, title: string, options: WheelOption[], onToast?: (t: string) => void) {
  closeWheel();
  if (!options.length) return;
  vibrate(10);
  sound.play('wheel');
  const back = h('div', { class: 'wheel-back' });
  const wheel = h('div', { class: 'wheel', role: 'menu', 'aria-label': title });
  const n = options.length;
  const W = parent.clientWidth;
  const H = parent.clientHeight;
  // un ou deux anneaux selon le nombre d'options
  const rings = n > 8 ? [Math.ceil(n / 2), Math.floor(n / 2)] : [n];
  const radii = n > 8 ? [92, 168] : [n <= 4 ? 84 : 100];
  const positions: { x: number; y: number }[] = [];
  rings.forEach((count, ri) => {
    const r = radii[ri];
    for (let i = 0; i < count; i++) {
      const a = -Math.PI / 2 + (i / count) * Math.PI * 2 + (ri ? Math.PI / count : 0);
      positions.push({ x: Math.cos(a) * r, y: Math.sin(a) * r * 0.92 });
    }
  });
  // recentrer pour rester à l'écran
  const R = radii[radii.length - 1] + 50;
  const cx = Math.max(R * 0.75 + 4, Math.min(W - R * 0.75 - 4, x));
  const cy = Math.max(R * 0.8 + 50, Math.min(H - R * 0.8 - 90, y));
  wheel.style.left = `${cx}px`;
  wheel.style.top = `${cy}px`;
  const close = () => {
    back.remove();
    wheel.remove();
  };
  wheel.append(h('div', { class: 'center' }, title));
  options.forEach((o, i) => {
    const p = positions[i];
    const b = h('button', {
      class: `opt ${o.enabled === false ? 'dis' : ''} ${o.cls ?? ''}`,
      style: `left:${p.x}px;top:${p.y}px;animation-delay:${i * 18}ms`,
      role: 'menuitem',
      'aria-disabled': o.enabled === false ? 'true' : 'false',
      onclick: (e: Event) => {
        e.stopPropagation();
        if (o.enabled === false) {
          sound.play('error');
          onToast?.(o.reason ?? 'Impossible pour le moment');
          return;
        }
        vibrate(8);
        sound.play('click');
        close();
        current = null;
        o.onClick();
      },
    }, h('span', {}, o.icon), o.label);
    wheel.append(b);
  });
  back.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    close();
    current = null;
  });
  parent.append(back, wheel);
  current = { close };
}
