// Outil de captures d'écran (développement) : node tests/tools/shots.mjs [scénario]
import { chromium } from '@playwright/test';
const BASE = process.env.BASE ?? 'http://localhost:3000';
const W = Number(process.env.W ?? 390), H = Number(process.env.H ?? 844);
const b = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: true, isMobile: W < 700 });
const errs = [];
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message + '\n' + e.stack));
const out = process.env.OUT ?? '/tmp/shots';
const shot = (n) => p.screenshot({ path: `${out}/${n}.png` });
const pseudo = 'T' + Math.floor(Math.random() * 1e6);
const r = await fetch(BASE + '/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pseudo, pin: '1234' }) }).then((x) => x.json());
await p.goto(BASE + '/');
await p.evaluate(([t, ps]) => { localStorage.setItem('sams.token', t); localStorage.setItem('sams.pseudo', ps); }, [r.token, pseudo]);
await p.goto(BASE + '/');
await p.waitForTimeout(500);
await shot('01-landing');
if (errs.length) console.log(errs);
await p.click('[data-testid=play]');
await p.click('[data-testid=new-game]');
await p.click(`[data-lot="${process.env.LOT ?? 'colline-1'}"]`);
await p.click('[data-testid=choose-lot]');
await p.click('[data-testid=add-member]');
await shot('05-cas');
await p.click('[data-testid=cas-done]');
await p.waitForTimeout(2500);
await p.locator('.sheet .btn.sun').click();
await p.waitForTimeout(1500);
await shot('06-game');
const scenario = process.argv[2] ?? 'basic';
try {
const g = () => p.evaluate(() => window.__game?.state.time.minute);
if (scenario === 'basic' || scenario === 'all') {
  // roue d'action sur un objet : on vise la glacière
  const pos = await p.evaluate(() => { const gm = window.__game; const o = gm.state.objects.find((x) => x.type === 'glaciere'); const s = gm.world.tileToScreen(o.x + 0.5, o.y + 0.5, 0); return s; });
  await p.mouse.click(pos.x, pos.y);
  await p.waitForTimeout(400);
  await shot('07-wheel');
  await p.locator('.wheel .opt').first().click();
  await p.waitForTimeout(3000);
  await shot('08-action');
  await p.click('[data-mode=construction]');
  await p.waitForTimeout(400);
  await shot('09-build');
  // pièce par glissé
  const a = await p.evaluate(() => window.__game.world.tileToScreen(3.5, 2.5, 0));
  const c = await p.evaluate(() => window.__game.world.tileToScreen(8.5, 6.5, 0));
  await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move((a.x + c.x) / 2, (a.y + c.y) / 2, { steps: 5 }); await p.mouse.move(c.x, c.y, { steps: 5 });
  await shot('10-room-drag');
  await p.mouse.up();
  await p.waitForTimeout(300);
  await p.click('[data-tool=porte]');
  const d = await p.evaluate(() => window.__game.world.tileToScreen(5.5, 7.0, 0));
  await p.mouse.click(d.x, d.y);
  await p.waitForTimeout(300);
  await shot('11-room');
  await p.click('[data-mode=achat]');
  await p.waitForTimeout(400);
  await shot('12-buy');
  await p.click('.catalog .cats button:nth-child(3)');
  await p.waitForTimeout(200);
  await p.click('[data-item=frigo]');
  const f = await p.evaluate(() => window.__game.world.tileToScreen(4.5, 3.5, 0));
  await p.mouse.click(f.x, f.y);
  await p.waitForTimeout(200);
  await shot('13-place');
  await p.click('[data-testid=confirm-place]');
  await p.waitForTimeout(300);
  await p.locator('[data-mode=vie]').click();
  await p.waitForTimeout(300);
  await p.evaluate(() => { window.__game.state.time.minute = 21 * 60 + 30; });
  await p.waitForTimeout(1500);
  await shot('14-night');
  await p.click('[data-panel=sim]');
  await p.waitForTimeout(300);
  await shot('15-panel');
}
if (scenario === 'etage') {
  await p.click('[data-mode=construction]');
  const drag = async (x0, y0, x1, y1) => {
    const a = await p.evaluate(([x, y]) => window.__game.world.tileToScreen(x, y, window.__game.world.viewLevel), [x0, y0]);
    const c = await p.evaluate(([x, y]) => window.__game.world.tileToScreen(x, y, window.__game.world.viewLevel), [x1, y1]);
    await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(c.x, c.y, { steps: 8 }); await p.mouse.up();
    await p.waitForTimeout(200);
  };
  await drag(2.5, 2.5, 7.5, 5.5);
  await p.click('[data-tool=porte]');
  let d = await p.evaluate(() => window.__game.world.tileToScreen(4.5, 6.0, 0));
  await p.mouse.click(d.x, d.y);
  await p.click('[data-tool=fenetre]');
  d = await p.evaluate(() => window.__game.world.tileToScreen(5.5, 2.0, 0));
  await p.mouse.click(d.x, d.y);
  await p.click('.levelbar .lv[aria-label="1er étage"]');
  await p.click('[data-tool=piece]');
  await drag(2.5, 2.5, 7.5, 5.5);
  await shot('20-etage-build');
  await p.click('.levelbar .lv[aria-label="Rez-de-chaussée"]');
  await p.click('[data-mode=achat]');
  await p.click('.catalog .cats button:last-child');
  await p.click('[data-item=escalier]');
  d = await p.evaluate(() => window.__game.world.tileToScreen(3.5, 3.5, 0));
  await p.mouse.click(d.x, d.y);
  await p.click('[data-testid=confirm-place]');
  await p.waitForTimeout(300);
  await shot('21-escalier');
  await p.locator('[data-mode=vie]').click();
  // envoyer le sim à l'étage
  await p.click('.levelbar .lv[aria-label="1er étage"]');
  d = await p.evaluate(() => window.__game.world.tileToScreen(6.5, 4.5, 1));
  await p.mouse.click(d.x, d.y);
  await p.waitForTimeout(9000);
  await shot('22-etage-vie');
  console.log(await p.evaluate(() => JSON.stringify(window.__game.selected.pos)));
}
if (scenario === 'assis') {
  await p.evaluate(() => {
    const g = window.__game; const st = g.state; const hh = g.household.id;
    const add = (type, x, y, rot) => st.objects.push({ id: 'z' + type + x + y, type, x, y, l: 0, rot, householdId: hh, color: undefined });
    add('table-cuisine', 2, 2, 0); add('chaise', 2, 3, 2); add('chaise', 3, 3, 2); add('chaise', 2, 1, 0);
    add('canape', 6, 1, 0); add('tv', 6, 4, 0);
    g.world.structureDirty = true;
    const [a, b] = st.sims;
    a.needs.faim = 20; b.needs.distraction = 10;
    window.__sams_q = [a.id, b.id];
  });
  await p.evaluate(() => { const g = window.__game; const st = g.state; const [a, b] = st.sims; const { queueAction } = window.__samsx ?? {}; });
  // ordres via la roue
  const tap = async (type) => { const pos = await p.evaluate((t) => { const g = window.__game; const o = g.state.objects.find((x) => x.type === t); g.world.centerOn(o.x + 0.5, o.y + 0.5, 0, 1.2); return g.world.tileToScreen(o.x + 0.5, o.y + 0.5, 0); }, type); await p.mouse.click(pos.x, pos.y); };
  await tap('table-cuisine'); await p.locator('.wheel .opt', { hasText: 'Manger' }).click();
  await p.evaluate(() => { const g = window.__game; g.select(g.state.sims[1].id); });
  await tap('tv'); await p.locator('.wheel .opt', { hasText: 'télé' }).click();
  await p.waitForTimeout(9000);
  await p.evaluate(() => { const g = window.__game; g.world.centerOn(4, 3, 0, 1.6); });
  await p.waitForTimeout(500);
  await shot('40-assis');
  console.log(await p.evaluate(() => JSON.stringify(window.__game.state.sims.map((s) => [s.firstName, s.pos, s.dir, s.back, s.queue[0]?.def, s.queue[0]?.seatId]))));
}
if (scenario === 'v34') {
  await p.click('[data-mode=construction]');
  const drag = async (x0, y0, x1, y1) => {
    const a = await p.evaluate(([x, y]) => window.__game.world.tileToScreen(x, y, 0), [x0, y0]);
    const c = await p.evaluate(([x, y]) => window.__game.world.tileToScreen(x, y, 0), [x1, y1]);
    await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(c.x, c.y, { steps: 8 }); await p.mouse.up();
  };
  await p.evaluate(() => window.__game.world.centerOn(5, 9, 0, 0.8));
  await p.locator('.subbar .chip', { hasText: 'Brique' }).click();
  await drag(3.5, 7.5, 8.5, 11.5);
  await p.locator('[data-mode=vie]').click();
  await p.evaluate(() => {
    const g = window.__game; const st = g.state;
    st.env = { season: 3, weather: 'neige', temp: -2 };
    const h = g.household; h.money += 5000;
    window.__sams_adopt = true;
  });
  await p.waitForTimeout(800);
  await shot('50-hiver');
  await p.evaluate(() => { const g = window.__game; g.world.roofs = true; g.world.structureDirty = true; g.state.env = { season: 2, weather: 'pluie', temp: 12 }; });
  await p.waitForTimeout(800);
  await shot('51-toits-pluie');
  await p.evaluate(() => { const g = window.__game; g.world.roofs = false; g.world.structureDirty = true; g.state.env.weather = 'soleil'; });
  await p.click('[data-panel=sim]');
  await p.waitForTimeout(300);
  await shot('52-fiche');
}
if (scenario === 'jour') {
  await p.evaluate(() => { const g = window.__game; g.speedIndex = 3; });
  await p.waitForTimeout(20000);
  await shot('30-apres');
  console.log(await p.evaluate(() => JSON.stringify(window.__game.state.sims.map((s) => [s.firstName, Math.round(s.needs.faim), Math.round(s.needs.energie), s.queue.map((q) => q.def)]))));
  console.log(await p.evaluate(() => window.__game.state.log.slice(-8).map((l) => l.text).join(' | ')));
}
if (scenario === 'v6') {
  // maison en L avec toit, escalier droit, passants, puis sorties visibles
  await p.evaluate(() => {
    const g = window.__game; const st = g.state; const hid = st.households[0].id; st.households[0].money = 900000;
    const S = window.__shared;
    S.buildRoom(st, hid, 2, 2, 10, 6, 0, 'parquet', '#f4e3c3');
    S.buildRoom(st, hid, 2, 6, 6, 11, 0, 'parquet', '#f4e3c3');
    S.floorRect(st, hid, 2, 2, 9, 5, 1, 'parquet');
    const r = S.placeObject(st, hid, 'escalier-droit', 8, 3, 0, 0);
    console.log('stair', r.ok, r.error);
    S.placeObject(st, hid, 'escalier-droit', 3, 7, 0, 1);
    g.world.roofs = true; g.world.structureDirty = true; g.world.fitLot(st);
    st.time.minute = 10 * 60;
    for (let i = 0; i < 2; i++) { g.passerbyClock = 99; }
  });
  await p.waitForTimeout(1200);
  await shot('60-toit-L');
  await p.evaluate(() => { const g = window.__game; g.world.roofs = false; g.world.structureDirty = true; g.setSpeed(1); });
  await p.waitForTimeout(400);
  await shot('61-escaliers');
  await p.evaluate(() => { const g = window.__game; g.passerbyClock = 99; const orig = Math.random; Math.random = () => 0.05; g.updatePassersby(0.1, 1); Math.random = orig; g.passersby.forEach((x, i) => { x.pos.x = 4 + i * 3; }); g.world.centerOn(5, g.state.lot.h + 1, 0, 1.1); });
  await p.waitForTimeout(800);
  await shot('62-passant');
  for (const place of ['cafe', 'parc', 'gym']) {
    await p.evaluate((pl) => { const g = window.__game; g.state.time.minute = 11 * 60; g.goToTown(pl, g.members().filter((m) => !m.away).map((m) => m.id)); g.setSpeed(3); }, place);
    await p.waitForTimeout(6000);
    await shot('63-' + place);
    await p.click('[data-testid=leave-town]');
    await p.waitForTimeout(800);
  }
  await shot('64-retour');
  console.log(await p.evaluate(() => window.__game.state.log.slice(-6).map((l) => l.text).join(' | ')));
}
} catch (e) { console.log('ÉCHEC', e.message); await shot('zz-fail'); }
console.log(errs.join('\n') || 'aucune erreur console');
await b.close();
