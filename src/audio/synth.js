// Sound recipes. Each returns raw samples, so they can be tested without a sound card.
// The aim is "made of something": ringing modes, grit and air instead of sliding sine beeps.

export const RATE = 32000;

let seed = 1;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const noise = () => rnd() * 2 - 1;
export const reseed = (s) => { seed = (s % 2147483646) + 1; };

const buf = (secs) => new Float32Array(Math.ceil(secs * RATE));

function normalise(out, peak = 0.9) {
  let max = 0;
  for (const v of out) max = Math.max(max, Math.abs(v));
  if (max > 0) for (let i = 0; i < out.length; i++) out[i] *= peak / max;
  // fade the last few milliseconds so nothing clicks
  const tail = Math.min(out.length, RATE * 0.01);
  for (let i = 0; i < tail; i++) out[out.length - 1 - i] *= i / tail;
  return out;
}

// one-pole filters
const lowpass = (cut) => { const a = 1 - Math.exp((-2 * Math.PI * cut) / RATE); let y = 0; return (x) => (y += a * (x - y)); };
const highpass = (cut) => { const lp = lowpass(cut); return (x) => x - lp(x); };

// a struck object: a handful of resonances that die away at their own speeds
function modes(out, list, at = 0, gain = 1) {
  const start = Math.floor(at * RATE);
  for (const [freq, decay, amp] of list) {
    const w = (2 * Math.PI * freq) / RATE, ph = rnd() * 6.28;
    for (let i = start; i < out.length; i++) {
      const t = (i - start) / RATE, e = Math.exp(-t / decay);
      if (e < 0.001) break;
      out[i] += Math.sin(w * (i - start) + ph) * e * amp * gain;
    }
  }
}
function burst(out, { at = 0, decay = 0.05, lo = 8000, hi = 20, gain = 1, attack = 0.002 }) {
  const start = Math.floor(at * RATE), lp = lowpass(lo), hp = highpass(hi);
  for (let i = start; i < out.length; i++) {
    const t = (i - start) / RATE, e = Math.min(1, t / attack) * Math.exp(-t / decay);
    if (t > attack && e < 0.001) break;
    out[i] += hp(lp(noise())) * e * gain;
  }
}
const vary = (f) => f * (0.88 + rnd() * 0.24);

export const RECIPES = {
  wood() { // planks cracking: a knock, a split, then splinters
    const o = buf(0.6);
    modes(o, [[vary(180), 0.06, 0.8], [vary(410), 0.045, 0.6], [vary(760), 0.03, 0.4], [vary(1390), 0.02, 0.25]]);
    burst(o, { decay: 0.025, lo: 5200, hi: 500, gain: 1.6 });
    for (let i = 0; i < 9; i++) burst(o, { at: 0.02 + rnd() * 0.22, decay: 0.006 + rnd() * 0.01, lo: 4200, hi: 900, gain: 0.3 + rnd() * 0.6 });
    return normalise(o);
  },
  stone() { // masonry giving way: a dull crack and falling rubble
    const o = buf(1);
    modes(o, [[vary(72), 0.11, 0.9], [vary(123), 0.08, 0.5], [vary(520), 0.02, 0.2]]);
    burst(o, { decay: 0.06, lo: 2600, gain: 1.4 });
    burst(o, { decay: 0.28, lo: 420, gain: 1.2 });
    for (let i = 0; i < 26; i++) { const at = 0.04 + rnd() ** 1.6 * 0.6; burst(o, { at, decay: 0.008 + rnd() * 0.02, lo: 700 + rnd() * 2200, hi: 150, gain: 0.55 * (1 - at) }); }
    return normalise(o);
  },
  ice() {
    const o = buf(0.8);
    burst(o, { decay: 0.02, hi: 2500, lo: 12000, gain: 1.2 });
    for (let i = 0; i < 22; i++) modes(o, [[1800 + rnd() * 5200, 0.015 + rnd() * 0.07, 0.12 + rnd() * 0.2]], rnd() ** 2 * 0.3);
    return normalise(o, 0.75);
  },
  gold() {
    const o = buf(1.6);
    [[1047, 0], [1319, 0.07], [1568, 0.14], [2093, 0.22]].forEach(([f, at]) => modes(o, [[f, 0.35, 0.5], [f * 2.76, 0.12, 0.2], [f * 5.4, 0.05, 0.1]], at));
    return normalise(o, 0.6);
  },
  thud() { // something heavy landing in earth
    const o = buf(0.5);
    modes(o, [[vary(58), 0.09, 1], [vary(96), 0.06, 0.5]]);
    burst(o, { decay: 0.07, lo: 340, gain: 2.2 });
    burst(o, { decay: 0.012, lo: 2400, hi: 300, gain: 0.5 });
    return normalise(o);
  },
  launch() { // latch, groaning timber, the arm slamming home, rushing air
    const o = buf(1);
    modes(o, [[1900, 0.012, 0.35], [2700, 0.008, 0.2]]);
    const lp = lowpass(900);
    let ph = 0;
    for (let i = 0; i < RATE * 0.16; i++) { ph += (70 + 40 * rnd() + i * 0.012) / RATE; o[i] += lp((ph % 1) * 2 - 1) * 0.6 * Math.sin((Math.PI * i) / (RATE * 0.16)); }
    modes(o, [[vary(95), 0.09, 1], [vary(236), 0.07, 0.6], [vary(615), 0.035, 0.35]], 0.15);
    burst(o, { at: 0.15, decay: 0.03, lo: 3000, gain: 1 });
    const air = lowpass(1500), hp = highpass(250);
    for (let i = Math.floor(RATE * 0.14); i < o.length; i++) { const t = i / RATE - 0.14; o[i] += hp(air(noise())) * Math.sin(Math.PI * Math.min(1, t / 0.55)) ** 2 * 0.9; }
    return normalise(o);
  },
  moo() { // a buzzy throat through two moving mouth resonances
    const o = buf(1.3);
    const n = o.length, f1 = lowpass(520), f1b = highpass(180), f2 = lowpass(1100), f2b = highpass(650);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const pitch = 108 + 34 * Math.sin(Math.PI * Math.min(1, t * 1.5)) - 30 * Math.max(0, t - 0.6) + 2.5 * Math.sin(i / RATE * 34);
      ph += pitch / RATE;
      const buzz = (ph % 1) * 2 - 1 + noise() * 0.06;
      const env = Math.min(1, t * 9) * Math.min(1, (1 - t) * 3.5);
      const open = Math.min(1, t * 3);
      o[i] = (f1b(f1(buzz)) * 1.6 + f2b(f2(buzz)) * open * 1.3) * env;
    }
    return normalise(o, 0.8);
  },
  buzz() { // a few dozen wings, none quite in tune with another
    const o = buf(3), lp = lowpass(2400), hp = highpass(160);
    const bees = Array.from({ length: 9 }, () => ({ f: 170 + rnd() * 110, ph: rnd(), wob: 2 + rnd() * 6 }));
    for (let i = 0; i < o.length; i++) {
      const t = i / o.length, s = i / RATE;
      let v = 0;
      for (const b of bees) { b.ph += (b.f * (1 + 0.05 * Math.sin(s * b.wob * 6.28))) / RATE; v += (b.ph % 1) * 2 - 1; }
      o[i] = hp(lp(v)) * Math.min(1, t * 12) * Math.min(1, (1 - t) * 2.5);
    }
    return normalise(o, 0.6);
  },
  ratchet() {
    const o = buf(0.09);
    modes(o, [[vary(1150), 0.008, 0.6], [vary(2400), 0.005, 0.4], [vary(320), 0.014, 0.5]]);
    burst(o, { decay: 0.004, lo: 6000, hi: 900, gain: 0.8 });
    return normalise(o, 0.8);
  },
  explosion() {
    const o = buf(2.2);
    burst(o, { decay: 0.05, lo: 7000, gain: 1.6 });
    burst(o, { decay: 0.35, lo: 900, gain: 1.8 });
    burst(o, { decay: 0.8, lo: 160, gain: 3.2, attack: 0.02 });
    modes(o, [[vary(41), 0.45, 1.4], [vary(63), 0.3, 0.8]]);
    for (let i = 0; i < 30; i++) burst(o, { at: 0.15 + rnd() * 1.1, decay: 0.012, lo: 500 + rnd() * 2500, hi: 200, gain: 0.25 * rnd() });
    for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i] * 0.9);
    return normalise(o, 0.95);
  },
  crackle() {
    const o = buf(0.35);
    for (let i = 0; i < 11; i++) burst(o, { at: rnd() * 0.3, decay: 0.002 + rnd() * 0.004, lo: 7000, hi: 1200, gain: rnd() });
    return normalise(o, 0.6);
  },
  ignite() {
    const o = buf(0.9), lp = lowpass(1100), hp = highpass(120);
    for (let i = 0; i < o.length; i++) { const t = i / o.length; o[i] = hp(lp(noise())) * Math.sin(Math.PI * t) ** 1.5 * (0.7 + 0.3 * rnd()); }
    return normalise(o, 0.6);
  },
  splash() {
    const o = buf(1.3);
    burst(o, { decay: 0.16, lo: 2600, hi: 200, gain: 1.4, attack: 0.02 });
    burst(o, { at: 0.12, decay: 0.3, lo: 900, gain: 1 });
    for (let i = 0; i < 16; i++) modes(o, [[500 + rnd() * 1500, 0.02, 0.1]], 0.25 + rnd() * 0.7);
    return normalise(o, 0.7);
  },
  whoosh() {
    const o = buf(0.6), lp = lowpass(2600), hp = highpass(500);
    for (let i = 0; i < o.length; i++) { const t = i / o.length; o[i] = hp(lp(noise())) * Math.sin(Math.PI * t) ** 3; }
    modes(o, [[660, 0.25, 0.12], [990, 0.2, 0.08]], 0.12);
    return normalise(o, 0.7);
  },
  click() {
    const o = buf(0.12);
    modes(o, [[vary(540), 0.018, 0.8], [vary(1320), 0.009, 0.4]]);
    burst(o, { decay: 0.003, lo: 5000, hi: 800, gain: 0.5 });
    return normalise(o, 0.6);
  },
  thunder() {
    const o = buf(3.2);
    burst(o, { decay: 0.12, lo: 3000, gain: 0.8 });
    for (let i = 0; i < 9; i++) burst(o, { at: 0.1 + rnd() * 1.6, decay: 0.25 + rnd() * 0.4, lo: 90 + rnd() * 220, gain: 1.4 * rnd() + 0.4, attack: 0.05 });
    return normalise(o, 0.85);
  },
  // a man's "oof": a rough voice source shaped by two vowel resonances
  grunt() {
    const o = buf(0.42);
    const f1 = [lowpass(760), highpass(430)], f2 = [lowpass(1300), highpass(950)];
    let ph = 0;
    const base = vary(150);
    for (let i = 0; i < o.length; i++) {
      const t = i / o.length;
      ph += (base * (1.15 - t * 0.45) * (1 + 0.03 * noise())) / RATE;
      const src = (ph % 1) * 2 - 1 + noise() * 0.18;
      o[i] = (f1[1](f1[0](src)) * 1.4 + f2[1](f2[0](src)) * 0.8) * Math.min(1, t * 18) * (1 - t) ** 1.4;
    }
    return normalise(o, 0.8);
  },
  // frame drum and tambourine for the battle music
  drum() { const o = buf(0.5); modes(o, [[78, 0.12, 1], [126, 0.07, 0.45], [182, 0.05, 0.25]]); burst(o, { decay: 0.02, lo: 1800, gain: 0.7 }); return normalise(o); },
  tap() { const o = buf(0.2); modes(o, [[196, 0.03, 0.5]]); burst(o, { decay: 0.025, lo: 3500, hi: 500, gain: 1 }); return normalise(o, 0.7); },
  shaker() { const o = buf(0.14); burst(o, { decay: 0.03, lo: 12000, hi: 5000, gain: 1, attack: 0.012 }); return normalise(o, 0.6); },
};

// Karplus-Strong plucked string: a burst of noise fed round a short delay line
export function pluck(freq, secs = 2.2, bright = 0.5) {
  const o = buf(secs), n = Math.max(2, Math.round(RATE / freq));
  const line = new Float32Array(n), soft = lowpass(1500 + bright * 6000);
  for (let i = 0; i < n; i++) line[i] = soft(noise());
  let mean = 0;
  for (const v of line) mean += v / n;
  for (let i = 0; i < n; i++) line[i] -= mean;
  const keep = Math.pow(0.001, 1 / (freq * secs * 1.1)); // about -60 dB by the end
  let p = 0;
  for (let i = 0; i < o.length; i++) {
    const next = (p + 1) % n;
    o[i] = line[p];
    line[p] = (line[p] * (0.5 + bright * 0.3) + line[next] * (0.5 - bright * 0.3)) * keep;
    p = next;
  }
  return normalise(o, 0.8);
}

// a short stone room for everything to ring in
// (the convolver insists on the sound card's own sample rate)
export function impulse(secs = 1.7, rate = RATE) {
  const o = new Float32Array(Math.ceil(secs * rate)), lp = lowpass((3200 * RATE) / rate);
  for (let i = 0; i < o.length; i++) o[i] = lp(noise()) * Math.pow(1 - i / o.length, 3.2);
  return normalise(o, 0.5);
}
