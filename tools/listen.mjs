// Taps the game's real audio output and reports its level over time: node tools/listen.mjs
import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack));
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(m.text()));
await page.addInitScript(() => {
  const real = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to instanceof AudioDestinationNode) {
      const an = this.context.createAnalyser(); an.fftSize = 2048;
      real.call(this, an); window.__an = an;
    }
    return real.call(this, to, ...rest);
  };
});
await page.goto('http://localhost:5188');
await page.waitForFunction(() => window.__kf);
const level = (secs) => page.evaluate(async (secs) => {
  const d = new Float32Array(2048); let peak = 0, sum = 0, n = 0;
  for (let t = 0; t < secs * 20; t++) {
    await new Promise((r) => setTimeout(r, 50));
    window.__an.getFloatTimeDomainData(d);
    for (const v of d) { peak = Math.max(peak, Math.abs(v)); sum += v * v; n++; }
  }
  return `rms ${Math.sqrt(sum / n).toFixed(3)} peak ${peak.toFixed(2)}`;
}, secs);
await page.getByRole('button', { name: 'Campaign' }).click();
console.log('menu music      ', await level(6));
await page.evaluate(() => window.__kf.playLevel(2));
console.log('battle + ambient', await level(6));
await page.evaluate(() => { const m = window.__kf.match; m.sides[-1].ammo.bomb = 3; m.fire(22, 18, 'bomb'); });
console.log('explosion       ', await level(5));
console.log(errors.join('\n') || 'no errors');
await browser.close();
