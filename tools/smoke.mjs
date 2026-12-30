// Dev helper: load every campaign level for a few seconds and report page errors.
import { chromium } from 'playwright-core';
import { readdirSync } from 'node:fs';
import { homedir } from 'node:os';
const cache = homedir() + '/Library/Caches/ms-playwright';
const dir = readdirSync(cache).filter((d) => d.startsWith('chromium_headless_shell-')).sort().pop();
const browser = await chromium.launch({ executablePath: `${cache}/${dir}/chrome-headless-shell-mac-arm64/chrome-headless-shell` });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
let errs = 0; page.on('pageerror', (e) => { errs++; console.log('PAGEERROR:', e.message); });
page.on('console', (m) => { if (m.type() === 'error') { errs++; console.log('console:', m.text()); } });
for (let l = 1; l <= 20; l++) {
  await page.goto(`http://localhost:${process.env.PORT || 5391}/?level=${l}`); await page.waitForTimeout(6500);
  const r = await page.evaluate(() => { const g = window.__game, s = g.sim; return [g.G.name, g.phase, s.kings[-1].hp | 0, s.kings[1].hp | 0, s.objects.length]; });
  console.log(l, JSON.stringify(r));
}
console.log('errors', errs); await browser.close();
