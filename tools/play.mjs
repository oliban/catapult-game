// Dev helper: plays a level with real mouse input (fire, reload, fire) and saves screenshots to /tmp/play-*.png
// usage: node tools/play.mjs [level] [dropHeight] [base url path]
import { chromium } from 'playwright-core';
import { readdirSync } from 'node:fs';
import { homedir } from 'node:os';
const cache = homedir() + '/Library/Caches/ms-playwright';
const dir = readdirSync(cache).filter((d) => d.startsWith('chromium_headless_shell-')).sort().pop();
const [level = '1', height = '11', base = '/'] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: `${cache}/${dir}/chrome-headless-shell-mac-arm64/chrome-headless-shell` });
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text()); });
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message));
await page.goto(`http://localhost:${process.env.PORT || 5391}${base}?level=${level}`);
await page.waitForTimeout(4500);
const at = (x, y) => page.evaluate(([x, y]) => window.__game.toScreen(x, y), [x, y]);
const info = () => page.evaluate(() => { const g = window.__game, s = g.sim, sp = s.leverSpots(-1); const mine = (k) => s.objects.filter((o) => o.kind === k && o.x < 0 && !s.loaded(-1).includes(o)).sort((a, b) => Math.abs(a.x - sp.strike.x) - Math.abs(b.x - sp.strike.x))[0]; const b = mine('boulder'), r = mine('rock'); return { phase: g.phase, b: b && [b.x, b.y], r: r && [r.x, r.y], strike: sp.strike, seat: sp.seat, loaded: s.loaded(-1).length, hp: [s.kings[-1].hp, s.kings[1].hp], stats: g.stats }; });
const drag = async (from, via, to, hold = 700) => {
  let p = await at(from[0], from[1]); await page.mouse.move(p.x, p.y); await page.mouse.down();
  for (const w of [...via, to]) { p = await at(w[0], w[1]); await page.mouse.move(p.x, p.y, { steps: 12 }); await page.waitForTimeout(450); }
  await page.waitForTimeout(hold);
};
let shotNo = 0;
const fire = async (h) => {
  const i = await info();
  await drag(i.b, [[i.b[0], h]], [i.strike.x + 0.1, h], 1200);
  await page.screenshot({ path: `/tmp/play-${++shotNo}-aim.png` });
  await page.mouse.up(); await page.waitForTimeout(2600);
  await page.screenshot({ path: `/tmp/play-${shotNo}-hit.png` });
  await page.waitForTimeout(1500);
};
const reload = async () => {
  let i = await info();
  await drag(i.b, [[i.b[0], 3]], [i.b[0] - 5.5, 1.2], 300); await page.mouse.up(); await page.waitForTimeout(1200); // boulder off the arm
  i = await info();
  await drag(i.r, [[i.r[0], 3], [i.seat.x, 3]], [i.seat.x, i.seat.y + 0.2], 400); await page.mouse.up(); await page.waitForTimeout(900);
  console.log('after reload: loaded', (await info()).loaded);
};
await fire(+height);
for (let n = 0; n < 3; n++) { await reload(); await fire(+height + (n - 1) * 0.7); }
console.log(JSON.stringify(await info()));
await browser.close();
