// Browser checks for bugs found in review: workshop leftovers, tap-to-place, old saves, Conquest record.
import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1200, height: 750 }, hasTouch: true });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('PAGE ERROR', e.stack));
await page.goto('http://localhost:5188');
await page.waitForFunction(() => window.__kf);
const wait = (ms) => page.waitForTimeout(ms);
const m = (fn) => page.evaluate(fn);
const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) process.exitCode = 1; };

await page.getByRole('button', { name: 'Workshop' }).click(); await wait(600);
const before = await m(() => window.__kf.match.world.objects.length);
const at = await m(() => { const { view, match } = window.__kf; return { x: view.cam.screenX(match.world.at(1, 23)), y: view.cam.screenY(1) }; });
await page.touchscreen.tap(at.x, at.y); await wait(300);
check(await m(() => window.__kf.match.world.objects.length) === before + 1, 'a tap places a piece');
await page.getByRole('button', { name: 'Leave' }).click(); await wait(400);
await m(() => window.__kf.playLevel(0)); await wait(900);
await page.mouse.move(500, 400); await page.mouse.down(); await wait(700); await page.mouse.up(); await wait(800); await page.mouse.down(); await page.mouse.up(); await wait(300);
check(await m(() => window.__kf.match.sides[-1].shots) === 1, 'you can shoot after leaving the workshop');

await m(() => { localStorage.setItem('kingfall.stars', JSON.stringify({ 'first-light': 3, ice: 2 })); window.__kf.levelSelect(); });
check(await m(() => !document.querySelectorAll('.card')[4].disabled), 'an already-won level stays open');

await m(() => { localStorage.removeItem('kingfall.best'); window.__kf.startConquest(3); }); await wait(800);
await m(() => { const x = window.__kf.match; x.fire(20, 20); x.score = 700; for (const k of x.world.kings[1]) x.world._hurt(k, 200); });
await wait(9000);
console.log(await m(() => ({ phase: window.__kf.match.phase, winner: window.__kf.match.winner, score: window.__kf.match.score, best: localStorage.getItem('kingfall.best'), screen: document.querySelector('#screen').innerText.slice(0, 80) })));
check(+(await m(() => localStorage.getItem('kingfall.best'))) > 0, 'Conquest record saved after a won castle');
await m(() => localStorage.clear());
await browser.close();
