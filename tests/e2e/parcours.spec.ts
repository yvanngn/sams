import { test, expect } from '@playwright/test';
import { register, newGame, tapObject, tapTile, dragTiles, evalGame, advance, wheelOption, typePin, expectNoHorizontalOverflow } from './helpers';

test.describe('Parcours du joueur', () => {
  test('accueil → profil → Balouville → création de famille → jeu', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.logo')).toContainText('Les Sam');
    await expectNoHorizontalOverflow(page);
    const { pseudo, pin } = await register(page);
    await expectNoHorizontalOverflow(page);
    await page.getByTestId('new-game').click();
    await expect(page.locator('.citymap')).toBeVisible();
    await page.locator('[data-lot="lilas-3"]').click();
    await expect(page.getByText('3, rue des Lilas').first()).toBeVisible();
    await page.getByTestId('choose-lot').click();

    // création de sim : prénom, apparence, deuxième membre
    await page.getByTestId('firstname').fill('Yvan');
    await page.getByRole('button', { name: 'Cheveux' }).click();
    await page.getByRole('button', { name: 'Crête' }).click();
    await page.getByRole('button', { name: 'Tenue' }).click();
    await page.getByRole('button', { name: 'Costume' }).click();
    await page.getByRole('button', { name: 'Goûts' }).click();
    await page.getByRole('button', { name: 'Sushi' }).click();
    await page.getByTestId('add-member').click();
    await expect(page.locator('.member:not(.add)')).toHaveCount(2);
    await expectNoHorizontalOverflow(page);
    await page.getByTestId('cas-done').click();

    await page.waitForFunction(() => !!(window as any).__game?.hud);
    await page.getByRole('button', { name: 'C’est parti !' }).click();
    const sims = await evalGame(page, (g) => g.state.sims.map((s: any) => [s.firstName, s.appearance.hairStyle, s.appearance.top, s.tastes.food]), null);
    expect(sims[0]).toEqual(['Yvan', 'crete', 'costume', 'Sushi']);
    expect(sims).toHaveLength(2);

    // la partie est sauvegardée et réapparaît dans la liste
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('button', { name: /Sauvegarder et quitter/ }).click();
    await expect(page.getByTestId('continue')).toBeVisible();

    // reconnexion avec le code PIN
    await page.getByRole('button', { name: 'Déconnexion' }).click();
    await page.getByTestId('play').click();
    await page.getByRole('button', { name: 'J’ai un profil' }).click();
    await page.locator('#pseudo').fill(pseudo);
    await typePin(page, pin);
    await page.getByTestId('submit').click();
    await page.getByTestId('continue').click();
    await page.waitForFunction(() => !!(window as any).__game?.hud);
    expect(await evalGame(page, (g) => g.state.sims[0].firstName, null)).toBe('Yvan');
  });

  test('roue d’actions : manger à la glacière et se déplacer', async ({ page }) => {
    await register(page);
    await newGame(page);
    await evalGame(page, (g) => { g.selected.needs.faim = 30; }, null);
    await tapObject(page, 'glaciere');
    await expect(page.locator('.wheel .opt').first()).toBeVisible();
    await wheelOption(page, 'Manger');
    await expect(page.locator('.queue button').first()).toBeVisible();
    await expect.poll(() => evalGame(page, (g) => Math.round(g.selected.needs.faim), null), { timeout: 20_000 }).toBeGreaterThan(55);
    // toucher le sol : déplacement
    await evalGame(page, (g) => { for (const s of g.state.sims) { s.needs = { faim: 100, soif: 100, energie: 100, hygiene: 100, distraction: 100, social: 100 }; s.nextAutonomy = 1e9; } }, null);
    await tapTile(page, 1.5, 1.5);
    await expect.poll(() => evalGame(page, (g) => {
      const q = g.selected.queue[0];
      return q?.def === '__aller' ? `${q.tile.x},${q.tile.y}` : [Math.floor(g.selected.pos.x), Math.floor(g.selected.pos.y)].join(',');
    }, null), { timeout: 20_000 }).toBe('1,1');
  });

  test('construction et achat : pièce, porte, frigo, annulation', async ({ page }) => {
    await register(page);
    await newGame(page, 'colline-1');
    const money0 = await evalGame(page, (g) => g.household.money, null);
    await page.locator('[data-mode=construction]').click();
    await expect(page.locator('.toolbar')).toBeVisible();
    await dragTiles(page, 2.5, 2.5, 6.5, 5.5);
    const floors = await evalGame(page, (g) => (g.state as any).floors[0].tiles.filter(Boolean).length, null);
    expect(floors).toBe(20);
    await page.locator('[data-tool=porte]').click();
    await tapTile(page, 4.5, 6.02);
    expect(await evalGame(page, (g) => Object.values((g.state as any).floors[0].walls).filter((w: any) => w.kind === 'porte').length, null)).toBe(1);
    // annuler la porte
    await page.getByRole('button', { name: 'Annuler' }).click();
    expect(await evalGame(page, (g) => Object.values((g.state as any).floors[0].walls).filter((w: any) => w.kind === 'porte').length, null)).toBe(0);
    await tapTile(page, 4.5, 6.02);

    await page.locator('[data-mode=achat]').click();
    await page.getByRole('button', { name: '🍳 Cuisine' }).click();
    await page.locator('[data-item=frigo]').click();
    await tapTile(page, 3.5, 3.5);
    await page.getByTestId('confirm-place').click();
    expect(await evalGame(page, (g) => g.state.objects.some((o) => o.type === 'frigo'), null)).toBe(true);
    const money1 = await evalGame(page, (g) => g.household.money, null);
    expect(money1).toBeLessThan(money0 - 450);
    // objet verrouillé
    await page.getByRole('button', { name: '🚗 Garage' }).click();
    await page.locator('[data-item=voiture-sport]').click();
    await expect(page.locator('.toast').last()).toContainText('Catalogue');
    // le temps est en pause en construction
    const t0 = await evalGame(page, (g) => g.state.time.minute, null);
    await page.waitForTimeout(1500);
    expect(await evalGame(page, (g) => g.state.time.minute, null)).toBe(t0);
    await page.locator('[data-mode=vie]').click();
  });

  test('emploi par le journal, journée de travail, salaire et avance rapide', async ({ page }) => {
    await register(page);
    await newGame(page, 'lilas-7', 0);
    await tapObject(page, 'boite-lettres');
    await wheelOption(page, 'Lire les annonces');
    await expect(page.locator('.sheet h2', { hasText: 'Offres d’emploi' })).toBeVisible({ timeout: 20_000 });
    await page.locator('.sheet .item .btn', { hasText: 'Postuler' }).first().click();
    const job = await evalGame(page, (g) => g.selected.job?.careerId, null);
    expect(job).toBeTruthy();
    await page.locator('[data-panel=travail]').click();
    await expect(page.locator('.sheet')).toContainText('Performance');
    await page.locator('.sheet .close').click();
    const money0 = await evalGame(page, (g) => g.household.money, null);
    await advance(page, 24 * 60 * 2);
    const res = await evalGame(page, (g) => ({ money: g.household.money, days: g.selected.job?.daysWorked ?? 0 }), null);
    expect(res.days).toBeGreaterThanOrEqual(1);
    expect(res.money).toBeGreaterThan(money0 - 200);
  });

  test('magasin : courses au BalouMarché', async ({ page }) => {
    await register(page);
    await newGame(page, 'lilas-7', 0);
    await tapObject(page, 'boite-lettres');
    await wheelOption(page, 'BalouMarché');
    await expect(page.locator('.sheet.store')).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: 'Ajouter Pizza surgelée' }).click();
    await page.getByRole('button', { name: 'Ajouter Pizza surgelée' }).click();
    await page.getByTestId('pay').click();
    expect(await evalGame(page, (g) => g.household.pantry.pizza, null)).toBe(4);
  });

  test('voisins : invitation, discussion, relation', async ({ page }) => {
    await register(page);
    await newGame(page, 'lilas-7', 0);
    // un téléphone posé dehors
    await page.locator('[data-mode=achat]').click();
    await page.getByRole('button', { name: '💻 Bureau' }).click();
    await page.locator('[data-item=telephone]').click();
    await tapTile(page, 2.5, 2.5);
    await page.getByTestId('confirm-place').click();
    await page.locator('[data-mode=vie]').click();
    await evalGame(page, (g) => {
      g.state.time.minute = 10 * 60;
      // éloigner les sims du téléphone pour que le toucher vise bien l'objet
      for (const s of g.state.sims) { s.pos = { x: 8.5, y: 8.5, l: 0 }; s.path = []; s.queue = []; s.nextAutonomy = 1e9; }
    }, null);
    await tapObject(page, 'telephone');
    await wheelOption(page, 'Inviter');
    await expect(page.locator('.sheet h2', { hasText: 'Voisinage' })).toBeVisible({ timeout: 20_000 });
    await page.locator('.sheet .item .btn', { hasText: 'Inviter' }).first().click();
    const visitor = await evalGame(page, (g) => g.state.sims.find((s: any) => s.visitor)?.id, null);
    expect(visitor).toBeTruthy();
    // discuter avec le visiteur
    await evalGame(page, (g, id: string) => {
      const v = g.state.sims.find((s: any) => s.id === id);
      const me = g.selected;
      v.pos = { x: Math.floor(me.pos.x) + 1.5, y: Math.floor(me.pos.y) + 0.5, l: 0 };
      v.queue = [];
      v.nextAutonomy = 1e9;
    }, visitor!);
    const p = await evalGame(page, (g, id: string) => { const v = g.state.sims.find((s: any) => s.id === id); return g.world.tileToScreen(v.pos.x, v.pos.y, 0); }, visitor!);
    await page.mouse.click(p.x, p.y - 20);
    await wheelOption(page, 'Discuter');
    await expect.poll(() => evalGame(page, (g, id: string) => {
      const k = [g.selected.id, id].sort().join('|');
      return (g.state as any).relationships[k]?.amitie ?? 0;
    }, visitor!), { timeout: 20_000 }).not.toBe(0);
  });

  test('sortie en ville (version 4) et fiche du sim', async ({ page }) => {
    await register(page);
    await newGame(page, 'lilas-7', 0);
    await evalGame(page, (g) => { g.state.time.minute = 11 * 60; }, null);
    await tapObject(page, 'boite-lettres');
    await wheelOption(page, 'Sortir en ville');
    await expect(page.locator('.sheet h2', { hasText: 'Sortir en ville' })).toBeVisible({ timeout: 20_000 });
    await page.locator('.sheet .item', { hasText: 'Médiathèque' }).getByRole('button', { name: 'Y aller' }).click();
    expect(await evalGame(page, (g) => g.selected.away?.reason, null)).toBe('sortie');
    await page.locator('[data-panel=sim]').click();
    await expect(page.locator('.sheet')).toContainText('Souhaits');
  });

  test('ergonomie mobile : cibles tactiles et absence de débordement', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'mobile uniquement');
    await register(page);
    await newGame(page, 'lilas-7', 0);
    await expectNoHorizontalOverflow(page);
    const small = await page.evaluate(() =>
      [...document.querySelectorAll('.hud-top button, .modes button, .dock button, .zoombar button, .levelbar button, .portrait')]
        .filter((e) => (e as HTMLElement).offsetParent)
        .map((e) => { const r = e.getBoundingClientRect(); return { t: (e as HTMLElement).innerText || e.getAttribute('aria-label'), w: r.width, h: r.height }; })
        .filter((r) => r.w < 36 || r.h < 36),
    );
    expect(small).toEqual([]);
    // tout le HUD est à l'écran
    const off = await page.evaluate(() =>
      [...document.querySelectorAll('.hud-top > *, .modes')].map((e) => e.getBoundingClientRect()).filter((r) => r.right > window.innerWidth + 1 || r.left < -1).length,
    );
    expect(off).toBe(0);
  });
});

test.describe('Version 5', () => {
  test('défis, partage, galerie et visite en lecture seule', async ({ page }) => {
    await register(page);
    await newGame(page, 'lilas-7', 0);
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByTestId('menu-challenges').click();
    await expect(page.locator('.sheet h2', { hasText: 'Défis de la semaine' })).toBeVisible();
    await expect(page.locator('.sheet .challenge')).toHaveCount(3);
    await page.keyboard.press('Escape');
    await page.locator('.sheet-backdrop').first().click({ position: { x: 10, y: 10 } }).catch(() => null);
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByTestId('menu-share').click();
    await page.getByTestId('share-toggle').click();
    await expect(page.getByTestId('share-toggle')).toContainText('Ne plus partager');
    await evalGame(page, (g) => g.quit(), null);
    await page.getByTestId('gallery').click();
    await page.locator('[data-testid=gallery-item]').first().getByRole('button', { name: 'Visiter' }).click();
    await expect(page.locator('.visit-banner')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('[data-mode=construction]')).toBeHidden();
    if (process.env.SHOT) await page.screenshot({ path: '/tmp/visit.png' });
    await page.getByTestId('leave-visit').click();
    await expect(page.getByRole('heading', { name: '🏘️ Galerie' })).toBeVisible();
  });
});

test.describe('Version 5.5', () => {
  test('hors ligne : la partie est gardée puis synchronisée', async ({ page, context }) => {
    await register(page);
    await newGame(page, 'lilas-7', 0);
    const id = await evalGame(page, (g) => g.saveId, null);
    await context.setOffline(true);
    await evalGame(page, async (g) => { g.state.households[0].money += 5; g.dirty = true; await g.save(true); }, null);
    const local = await page.evaluate((i) => JSON.parse(localStorage.getItem(`sams.local.${i}`) ?? '{}').synced, id);
    expect(local).toBe(false);
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect.poll(() => page.evaluate((i) => JSON.parse(localStorage.getItem(`sams.local.${i}`) ?? '{}').synced, id), { timeout: 15_000 }).toBe(true);
    const sw = await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()));
    expect(sw).toBe(true);
  });
});

test.describe('Version 6', () => {
  test('sortie visible au parc puis retour à la maison', async ({ page }) => {
    await register(page);
    await newGame(page, 'lilas-7', 0);
    await evalGame(page, (g) => { g.state.time.minute = 10 * 60; }, null);
    await evalGame(page, (g) => g.goToTown('parc', [g.selected.id]), null);
    await expect(page.getByTestId('leave-town')).toBeVisible();
    expect(await evalGame(page, (g) => g.state.lotId, null)).toBe('public-parc');
    await expect(page.locator('[data-mode=construction]')).toBeHidden();
    await page.getByTestId('leave-town').click();
    expect(await evalGame(page, (g) => [g.state.lotId, g.state.sims.some((s: any) => s.away)], null)).toEqual(['lilas-7', false]);
  });
});
