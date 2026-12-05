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
if (scenario === 'jour') {
  await p.evaluate(() => { const g = window.__game; g.speedIndex = 3; });
  await p.waitForTimeout(20000);
  await shot('30-apres');
  console.log(await p.evaluate(() => JSON.stringify(window.__game.state.sims.map((s) => [s.firstName, Math.round(s.needs.faim), Math.round(s.needs.energie), s.queue.map((q) => q.def)]))));
  console.log(await p.evaluate(() => window.__game.state.log.slice(-8).map((l) => l.text).join(' | ')));
}
} catch (e) { console.log('ÉCHEC', e.message); await shot('zz-fail'); }
console.log(errs.join('\n') || 'aucune erreur console');
await b.close();
