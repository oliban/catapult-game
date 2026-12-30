// Dev helper: fire many shots in a row the way a player would and report any that fail to launch.
// usage: node tools/jam.mjs [level] [shots]
import { chromium } from 'playwright-core';
import { readdirSync } from 'node:fs';
import { homedir } from 'node:os';
const cache = homedir() + '/Library/Caches/ms-playwright';
const dir = readdirSync(cache).filter((d) => d.startsWith('chromium_headless_shell-')).sort().pop();
const [level = '1', shots = '8'] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: `${cache}/${dir}/chrome-headless-shell-mac-arm64/chrome-headless-shell` });
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message));
await page.goto(`http://localhost:${process.env.PORT || 5391}/?level=${level}`);
await page.waitForTimeout(4500);
const at = (x, y) => page.evaluate(([x, y]) => window.__game.toScreen(x, y), [x, y]);
let fails = 0;
for (let i = 1; i <= +shots; i++) {
  const t0 = Date.now(); let b = null;
  while (Date.now() - t0 < 20000) { // wait like a player: cradle loaded, a boulder lying free
    b = await page.evaluate(() => { const g = window.__game, s = g.sim; if (g.phase === 'intro') return null; if (g.phase !== 'play') return 'over'; const sp = s.leverSpots(-1); if (!s.loaded(-1).length || Math.abs(g.dbg.cz - g.dbg.fz) > 0.5) return null;
      const b = s.objects.filter(o => o.kind === 'boulder' && o.x < 0 && !s.held(o) && Math.hypot(o.vx, o.vy) < 0.3 && Math.abs(o.x - sp.strike.x) > 1).sort((a, c) => Math.abs(a.x - sp.strike.x) - Math.abs(c.x - sp.strike.x))[0];
      return b ? { bx: b.x, by: b.y, sx: sp.strike.x, n: g.stats.shots } : null; });
    if (b) break; await page.waitForTimeout(400);
  }
  if (b === 'over') { console.log('battle over, phase', await page.evaluate(() => window.__game.phase)); break; }
  if (!b) { fails++; console.log(`shot ${i}: NOT READY after 20 s`, JSON.stringify(await page.evaluate(() => { const s = window.__game.sim; return { loaded: s.loaded(-1).map(o => o.kind), boulders: s.objects.filter(o => o.kind === 'boulder' && o.x < 0).map(o => [+o.x.toFixed(1), +o.y.toFixed(1), s.held(o)]) }; }))); continue; }
  const p0 = await at(b.bx, b.by), p1 = await at(b.sx, 10);
  await page.mouse.move(p0.x, p0.y); await page.mouse.down(); await page.waitForTimeout(900);
  const q = await at(b.sx, 10), h = await page.evaluate(() => window.__game.dbg.mode); // the view may move once the shot camera lets go
  await page.mouse.move(p0.x, q.y, { steps: 8 }); await page.mouse.move(q.x, q.y, { steps: 12 });
  await page.waitForTimeout(1300);
  const aim = await page.evaluate(() => !!window.__game.aim);
  await page.mouse.up(); await page.waitForTimeout(3500);
  const n = await page.evaluate(() => window.__game.stats.shots);
  if (n === b.n) fails++;
  if (!h) console.log('  miss:', JSON.stringify({ b, p0, el: await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e && (e.id || e.tagName); }, [p0.x, p0.y]), now: await page.evaluate(() => { const s = window.__game.sim; return { dbg: window.__game.dbg, bl: s.objects.filter(o => o.kind === 'boulder' && o.x < 0).map(o => [+o.x.toFixed(2), +o.y.toFixed(2), !!s.held(o)]) }; }) }));
  console.log(`shot ${i}: grab ${h}, arc ${aim ? 'yes' : 'NO'}, launched ${n > b.n ? 'yes' : 'NO'}, ready after ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
console.log('failed shots:', fails);
await browser.close();
