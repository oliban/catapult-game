// Clicks through duel setup, fortify, a turn, two players, workshop, victory and pause.
import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 850 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto('http://localhost:5188');
await page.waitForFunction(() => window.__kf);
const wait = (ms) => page.waitForTimeout(ms);
const shot = (n) => page.screenshot({ path: `shots/f${n}.png` });
const click = (t) => page.getByRole('button', { name: t, exact: false }).first().click();
const state = () => page.evaluate(() => { const m = window.__kf.match; return { phase: m.phase, turn: m.turn, n: m.world.objects.length, ammo: m.sides[-1].ammo.stone }; });

await click('Duel the computer'); await wait(400); await shot(1);
await click('To battle'); await wait(1200);
for (const [x, y] of [[330, 560], [330, 520], [380, 560]]) { await page.mouse.move(x, y); await wait(100); await page.mouse.click(x, y); await wait(300); }
await page.mouse.move(430, 400); await wait(200); await shot(2);
console.log('build', await state());
await click('Ready'); await wait(1500); await shot(3);
await page.mouse.move(600, 450); await page.mouse.down(); await page.mouse.move(420, 600, { steps: 6 }); await page.mouse.up();
await wait(5000); console.log('after my shot', await state()); await shot(4);
await wait(6000); console.log('after enemy shot', await state()); await shot(5);
await page.keyboard.press('Escape'); await wait(300); await shot(6);
await click('Main menu'); await wait(500);
await click('Two players'); await click('To battle'); await wait(800);
await click('Ready'); await wait(800); await shot(7);
await click('Ready'); await wait(1500); console.log('versus', await state());
await page.keyboard.press('Escape'); await click('Main menu'); await wait(400);
await click('Workshop'); await wait(1500);
await page.mouse.click(520, 560); await wait(300); await shot(8);
await click('Test fire'); await wait(1200); await shot(9);
// victory screen: drop the red king into the gorge
await page.evaluate(() => window.__kf.playLevel(0)); await wait(800);
await page.evaluate(() => { const m = window.__kf.match; m.fire(20, 20); m.world._hurt(m.world.kings[1][0], 200); });
await wait(1000); await shot(10); await wait(4000); await shot(11);
console.log(errors.length ? errors.slice(0, 5).join('\n') : 'no errors');
await browser.close();
