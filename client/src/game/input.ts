// Gestes : glisser = déplacer la vue (ou dessiner en construction), pincer = zoom, toucher = action.
import type { World } from './render';

export interface InputHandler {
  /** un outil veut-il capter le glissé à un doigt ? */
  wantsDrag(): boolean;
  tap(sx: number, sy: number): void;
  dragStart?(sx: number, sy: number): void;
  dragMove?(sx: number, sy: number): void;
  dragEnd?(sx: number, sy: number): void;
  hover?(sx: number, sy: number): void;
}

export function attachInput(canvas: HTMLCanvasElement, world: World, handler: () => InputHandler) {
  const pts = new Map<number, { x: number; y: number; sx: number; sy: number }>();
  let moved = false;
  let toolDrag = false;
  let pinchDist = 0;
  let pinchMid = { x: 0, y: 0 };
  let lastTap = 0;

  const rel = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const down = (e: PointerEvent) => {
    canvas.setPointerCapture?.(e.pointerId);
    const p = rel(e);
    pts.set(e.pointerId, { x: p.x, y: p.y, sx: p.x, sy: p.y });
    if (pts.size === 1) {
      moved = false;
      toolDrag = false;
    }
    if (pts.size === 2) {
      if (toolDrag) {
        toolDrag = false;
        handler().dragEnd?.(-1, -1);
      }
      const [a, b] = [...pts.values()];
      pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      pinchMid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      moved = true;
    }
  };

  const move = (e: PointerEvent) => {
    const p = rel(e);
    const cur = pts.get(e.pointerId);
    if (!cur) {
      if (e.pointerType === 'mouse') handler().hover?.(p.x, p.y);
      return;
    }
    if (pts.size === 1) {
      const dx = p.x - cur.x;
      const dy = p.y - cur.y;
      const total = Math.hypot(p.x - cur.sx, p.y - cur.sy);
      if (!moved && total > 9) {
        moved = true;
        if (handler().wantsDrag()) {
          toolDrag = true;
          handler().dragStart?.(cur.sx, cur.sy);
        }
      }
      if (moved) {
        if (toolDrag) handler().dragMove?.(p.x, p.y);
        else {
          world.cam.x += dx;
          world.cam.y += dy;
        }
      }
      cur.x = p.x;
      cur.y = p.y;
      if (e.pointerType === 'mouse') handler().hover?.(p.x, p.y);
    } else if (pts.size === 2) {
      cur.x = p.x;
      cur.y = p.y;
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      world.cam.x += mid.x - pinchMid.x;
      world.cam.y += mid.y - pinchMid.y;
      if (pinchDist > 0) world.zoomAt(mid.x, mid.y, d / pinchDist);
      pinchDist = d;
      pinchMid = mid;
    }
  };

  const up = (e: PointerEvent) => {
    const p = rel(e);
    const had = pts.has(e.pointerId);
    pts.delete(e.pointerId);
    if (!had) return;
    if (pts.size === 0) {
      if (toolDrag) handler().dragEnd?.(p.x, p.y);
      else if (!moved) {
        const now = performance.now();
        // double toucher : zoom
        if (now - lastTap < 280 && e.pointerType !== 'mouse') {
          lastTap = 0;
          world.zoomAt(p.x, p.y, world.cam.scale.x < 1.3 ? 1.6 : 0.6);
          return;
        }
        lastTap = now;
        handler().tap(p.x, p.y);
      }
      toolDrag = false;
      moved = false;
    } else if (pts.size === 1) {
      const [o] = [...pts.values()];
      o.sx = o.x;
      o.sy = o.y;
    }
  };

  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    world.zoomAt(e.clientX - r.left, e.clientY - r.top, e.deltaY < 0 ? 1.12 : 1 / 1.12);
  };

  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', wheel, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  return () => {
    canvas.removeEventListener('pointerdown', down);
    canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', up);
    canvas.removeEventListener('pointercancel', up);
    canvas.removeEventListener('wheel', wheel);
  };
}
