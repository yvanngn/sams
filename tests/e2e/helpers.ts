import { expect, type Page } from '@playwright/test';

export const uniquePseudo = (p = 'Joueur') => `${p}${Date.now() % 1_000_000}${Math.floor(Math.random() * 90 + 10)}`;

/** saisit le PIN sur le pavé numérique */
export async function typePin(page: Page, pin: string) {
  for (const k of pin) await page.locator(`.keypad button[aria-label="${k}"]`).click();
}

export async function register(page: Page, pseudo = uniquePseudo(), pin = '2468') {
  await page.goto('/');
  await page.getByTestId('play').click();
  await page.getByRole('button', { name: 'Nouveau profil' }).click();
  await page.locator('#pseudo').fill(pseudo);
  await typePin(page, pin);
  await page.getByTestId('submit').click();
  await expect(page.getByTestId('new-game')).toBeVisible();
  return { pseudo, pin };
}

/** crée une partie complète jusqu'à l'écran de jeu */
export async function newGame(page: Page, lot = 'lilas-7', extraMembers = 1) {
  await page.getByTestId('new-game').click();
  await page.locator(`[data-lot="${lot}"]`).click();
  await page.getByTestId('choose-lot').click();
  for (let i = 0; i < extraMembers; i++) await page.getByTestId('add-member').click();
  await page.getByTestId('cas-done').click();
  await page.waitForFunction(() => !!(window as unknown as { __game?: { hud?: unknown } }).__game?.hud, null, { timeout: 30_000 });
  // fenêtre de bienvenue
  await page.getByRole('button', { name: 'C’est parti !' }).click();
  // tests rapides : temps de jeu accéléré (×10)
  await page.evaluate(() => (window as any).__game.setSpeed(3));
}

type G = {
  state: { objects: { id: string; type: string; x: number; y: number; l: number }[]; sims: any[]; households: any[]; time: { day: number; minute: number }; neighbors: any[]; activeHousehold: string; selectedSim?: string };
  world: { tileToScreen(x: number, y: number, l?: number): { x: number; y: number }; viewLevel: number };
  speedIndex: number;
  ultra: boolean;
  household: any;
  selected: any;
};


export async function evalGame<T, A>(page: Page, fn: (g: G, a: A) => T, arg: A): Promise<T> {
  return page.evaluate(([src, a]) => {
    const f = new Function('g', 'a', `return (${src})(g, a)`);
    return f((window as unknown as { __game: G }).__game, a);
  }, [fn.toString(), arg] as const) as Promise<T>;
}

/** touche une case de la carte */
export async function tapTile(page: Page, x: number, y: number, l = 0) {
  const p = await evalGame(page, (g, a: number[]) => { const w = g.world as any; w.centerOn(a[0], a[1], a[2]); w.cam.y -= w.app.screen.height * 0.18; return w.tileToScreen(a[0], a[1], a[2]); }, [x, y, l]);
  await page.mouse.click(p.x, p.y);
}

/** touche un objet par type */
export async function tapObject(page: Page, type: string) {
  const p = await evalGame(page, (g, t: string) => {
    const o = g.state.objects.find((ob) => ob.type === t)!;
    (g as any).setSpeed(0); // pause le temps de viser
    // éloigner les sims de l'objet pour ne pas les toucher par erreur
    for (const s of g.state.sims) if (Math.abs(s.pos.x - o.x) + Math.abs(s.pos.y - o.y) < 3) s.pos = { x: (o.x + 4) % (g.state as any).lot.w + 0.5, y: Math.min((g.state as any).lot.h - 2, o.y + 3) + 0.5, l: 0 };
    (g.world as any).centerOn(o.x + 0.5, o.y + 0.5, o.l); (g.world as any).cam.y -= (g.world as any).app.screen.height * 0.15;
    return g.world.tileToScreen(o.x + 0.5, o.y + 0.5, o.l);
  }, type);
  await page.mouse.click(p.x, p.y);
}

export async function dragTiles(page: Page, x0: number, y0: number, x1: number, y1: number) {
  await evalGame(page, (g, a: number[]) => { const w = g.world as any; w.centerOn(a[0], a[1], w.viewLevel, 0.7); w.cam.y -= w.app.screen.height * 0.2; }, [(x0 + x1) / 2, (y0 + y1) / 2]);
  const a = await evalGame(page, (g, a: number[]) => g.world.tileToScreen(a[0], a[1], g.world.viewLevel), [x0, y0]);
  const b = await evalGame(page, (g, a: number[]) => g.world.tileToScreen(a[0], a[1], g.world.viewLevel), [x1, y1]);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 });
  await page.mouse.move(b.x, b.y, { steps: 4 });
  await page.mouse.up();
}

/** fait avancer le temps de jeu (sans attendre en temps réel) */
export async function advance(page: Page, minutes: number) {
  await page.evaluate(async (m) => {
    const shared = (window as unknown as { __sams: { tick: (s: unknown, n: number) => void } }).__sams;
    const g = (window as unknown as { __game: { state: unknown } }).__game;
    for (let i = 0; i < m; i += 10) shared.tick(g.state, Math.min(10, m - i));
  }, minutes);
}

export async function wheelOption(page: Page, label: string) {
  const opt = page.locator('.wheel .opt', { hasText: label }).first();
  await expect(opt).toBeVisible();
  await opt.click();
  await page.evaluate(() => (window as any).__game.setSpeed(3));
}

/** aucune barre de défilement horizontale */
export async function expectNoHorizontalOverflow(page: Page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(1);
}
