// Procedural WebAudio sound module for the catapult duel.
// Zero dependencies, zero assets: everything is synthesized from oscillators,
// filtered noise buffers and envelopes.
//
// Signal chain:
//   sfx voices -> sfxBus  \
//   music notes -> mode gain -> musicBus  -> master -> slow-mo lowpass -> compressor -> destination
//   reverb sends -> convolver -> reverb return /

const MAX_VOICES = 24;
const MIN_RETRIGGER_MS = 40;
const SFX_LEVEL = 0.9;
const MUSIC_LEVEL = 0.3;
const CROSSFADE = 1.0;
const LOOKAHEAD = 0.3; // seconds of music scheduled ahead of the clock
const TICK_MS = 80;
const PRIORITY = new Set(['win', 'lose', 'horn', 'boom', 'hurt']);

let ctx = null;
let failed = false;
let master = null;
let slowLP = null;
let sfxBus = null;
let musicBus = null;
let reverbIn = null;
let modeGain = null; // { menu, battle }

let muted = false;
let timeScale = 1;
let voices = 0;
const lastPlayed = Object.create(null);
const noiseCache = Object.create(null);

let musicMode = 'off';
let musicTimer = null;
let musicStep = 0;
let musicNext = 0;
const song = { bar: {}, prog: [0, 0, -1, 0], lastPhrase: -1 };

// ---------------------------------------------------------------- utilities

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
const rnd = (lo, hi) => lo + Math.random() * (hi - lo);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// D dorian, degree 0 = D4.
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
function degree(d) {
  const oct = Math.floor(d / 7);
  const idx = ((d % 7) + 7) % 7;
  return mtof(62 + 12 * oct + DORIAN[idx]);
}

function slowLPFreq() {
  return clamp(20000 * Math.pow(clamp(timeScale, 0.05, 1), 1.5), 1400, 20000);
}

function pitchMul() {
  return clamp(Math.pow(Math.max(timeScale, 0.01), 0.35), 0.45, 1.25);
}

function noiseBuffer(kind) {
  if (noiseCache[kind]) return noiseCache[kind];
  const len = Math.floor(ctx.sampleRate * 2);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  if (kind === 'brown') {
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = last * 3.5;
    }
  } else {
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  noiseCache[kind] = buf;
  return buf;
}

function makeImpulse(seconds) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) {
      const x = i / len;
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - x, 2.6) * (x < 0.01 ? x / 0.01 : 1);
    }
  }
  return buf;
}

// Stop a source at `at` and disconnect it and its helper nodes once it ends.
function finish(src, at, ...nodes) {
  src.onended = () => {
    try { src.disconnect(); } catch (e) { /* already gone */ }
    for (const n of nodes) {
      try { n.disconnect(); } catch (e) { /* already gone */ }
    }
  };
  src.stop(at);
}

// Attack / optional hold / exponential release, click-free.
function shape(param, t, peak, attack, dur, hold = 0) {
  const a = Math.max(0.002, attack);
  const end = Math.max(t + a + hold + 0.01, t + dur);
  param.setValueAtTime(0.0001, t);
  param.linearRampToValueAtTime(Math.max(0.0002, peak), t + a);
  if (hold > 0) param.setValueAtTime(Math.max(0.0002, peak), t + a + hold);
  param.exponentialRampToValueAtTime(0.0001, end);
  return end;
}

// --------------------------------------------------------------- primitives

function tone(dest, type, t, dur, f0, f1, peak, attack = 0.005, o = {}) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(10, f0), t);
  if (f1 && f1 !== f0) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + (o.sweep || dur));
  }
  if (o.detune) osc.detune.value = o.detune;
  const end = shape(g.gain, t, peak, attack, dur, o.hold || 0);
  osc.connect(g);
  g.connect(dest);
  osc.start(t);
  finish(osc, end + 0.03, g);
  return osc;
}

function noise(dest, t, dur, o = {}) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(o.kind || 'white');
  src.loop = true;
  src.playbackRate.value = o.rate || 1;
  const f = ctx.createBiquadFilter();
  f.type = o.type || 'lowpass';
  f.Q.value = o.q == null ? 0.8 : o.q;
  const f0 = clamp(o.f0 || 1000, 20, 18000);
  f.frequency.setValueAtTime(f0, t);
  if (o.fmid) {
    f.frequency.exponentialRampToValueAtTime(clamp(o.fmid, 20, 18000), t + dur * (o.midAt || 0.4));
  }
  if (o.f1) f.frequency.exponentialRampToValueAtTime(clamp(o.f1, 20, 18000), t + dur);
  const g = ctx.createGain();
  const end = shape(g.gain, t, o.peak == null ? 0.5 : o.peak, o.attack == null ? 0.004 : o.attack, dur, o.hold || 0);
  src.connect(f);
  f.connect(g);
  g.connect(dest);
  src.start(t, Math.random() * 1.5);
  finish(src, end + 0.03, f, g);
  return g;
}

// Lute-ish pluck: bright attack that darkens quickly.
function pluck(dest, t, freq, dur, peak, bright = 1) {
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 1.2;
  lp.frequency.setValueAtTime(clamp(freq * (4 + 4 * bright), 200, 9000), t);
  lp.frequency.exponentialRampToValueAtTime(clamp(freq * 1.4, 120, 4000), t + dur * 0.6);
  const g = ctx.createGain();
  const end = shape(g.gain, t, peak, 0.004, dur);
  const a = ctx.createOscillator();
  const b = ctx.createOscillator();
  const bg = ctx.createGain();
  a.type = 'triangle';
  b.type = 'sawtooth';
  a.frequency.value = freq;
  b.frequency.value = freq * 2.003;
  bg.gain.value = 0.22;
  a.connect(lp);
  b.connect(bg);
  bg.connect(lp);
  lp.connect(g);
  g.connect(dest);
  a.start(t);
  b.start(t);
  finish(b, end + 0.03, bg);
  finish(a, end + 0.03, lp, g);
}

// Brass-like sustained note: detuned saws through an opening lowpass.
function brass(dest, t, dur, freq, peak, bright = 1, bend = 1) {
  dur = Math.max(0.12, dur);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 1.4;
  lp.frequency.setValueAtTime(freq * 1.2, t);
  lp.frequency.linearRampToValueAtTime(clamp(freq * (2.5 + 3 * bright), 200, 9000), t + 0.07);
  lp.frequency.setTargetAtTime(clamp(freq * (1.6 + 1.2 * bright), 200, 7000), t + 0.09, dur * 0.4);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + 0.045);
  g.gain.linearRampToValueAtTime(peak * 0.75, t + dur * 0.6);
  g.gain.linearRampToValueAtTime(0, t + dur);
  lp.connect(g);
  g.connect(dest);
  const lfo = ctx.createOscillator();
  const lfoG = ctx.createGain();
  lfo.frequency.value = 5.2;
  lfoG.gain.setValueAtTime(0, t);
  lfoG.gain.linearRampToValueAtTime(freq * 0.005, t + Math.min(dur, 0.35));
  lfo.connect(lfoG);
  const oscs = [-7, 7].map((cents) => {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(freq, t);
    if (bend !== 1) o.frequency.exponentialRampToValueAtTime(freq * bend, t + dur);
    o.detune.value = cents;
    lfoG.connect(o.frequency);
    o.connect(lp);
    o.start(t);
    return o;
  });
  lfo.start(t);
  finish(lfo, t + dur + 0.03, lfoG);
  finish(oscs[0], t + dur + 0.03);
  finish(oscs[1], t + dur + 0.03, lp, g);
}

function tom(dest, t, freq, peak, len = 0.28) {
  tone(dest, 'sine', t, len, freq * 1.7, freq, peak, 0.003, { sweep: 0.07 });
  noise(dest, t, 0.07, { type: 'lowpass', f0: 900, f1: 250, peak: peak * 0.35, attack: 0.002 });
}

// Bell-like strike built from inharmonic partials.
function bellTone(dest, t, freq, dur, peak) {
  const partials = [[0.5, 0.5, 1], [1, 1, 0.9], [1.19, 0.55, 0.7], [1.5, 0.3, 0.6], [2, 0.45, 0.5], [2.51, 0.25, 0.35], [3.01, 0.15, 0.25], [4.1, 0.08, 0.18]];
  for (const [ratio, amp, life] of partials) {
    tone(dest, 'sine', t, dur * life, freq * ratio, 0, peak * amp, 0.004);
  }
}

// One sfx voice: gain -> panner -> sfx bus (+ reverb send). Counted against the cap.
function openVoice(dur, level, pan, send) {
  const out = ctx.createGain();
  out.gain.value = level;
  let tail = out;
  if (typeof ctx.createStereoPanner === 'function') {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    out.connect(p);
    tail = p;
  }
  tail.connect(sfxBus);
  let s = null;
  if (send > 0) {
    s = ctx.createGain();
    s.gain.value = send;
    tail.connect(s);
    s.connect(reverbIn);
  }
  voices++;
  setTimeout(() => {
    voices = Math.max(0, voices - 1);
    try {
      out.disconnect();
      if (tail !== out) tail.disconnect();
      if (s) s.disconnect();
    } catch (e) { /* already gone */ }
  }, (dur + 0.3) * 1000);
  return out;
}

// ---------------------------------------------------------------------- sfx

const SFX = {
  thud(t, p, r, pan) {
    const v = openVoice(0.5, 0.3 + 0.7 * p, pan, 0.08);
    const f = (150 - 85 * p) * r;
    tone(v, 'sine', t, 0.16 + 0.22 * p, f * 1.6, f * 0.55, 0.9, 0.003, { sweep: 0.09 + 0.08 * p });
    noise(v, t, 0.06 + 0.06 * p, { type: 'lowpass', f0: (900 - 400 * p) * r, f1: 180, peak: 0.5, attack: 0.002 });
  },

  wood(t, p, r, pan) {
    const v = openVoice(0.5, 0.35 + 0.6 * p, pan, 0.1);
    const cracks = 2 + Math.round(p * 2);
    for (let i = 0; i < cracks; i++) {
      const at = t + (i === 0 ? 0 : rnd(0.015, 0.11));
      noise(v, at, rnd(0.03, 0.06), { type: 'bandpass', f0: rnd(1100, 2600) * r, q: 3.5, peak: i === 0 ? 0.9 : 0.5, attack: 0.001 });
    }
    tone(v, 'triangle', t, 0.1, 260 * r, 120 * r, 0.6, 0.002);
    noise(v, t + 0.02, 0.22, { type: 'highpass', f0: 3200 * r, peak: 0.12, attack: 0.01 });
  },

  stone(t, p, r, pan) {
    const v = openVoice(0.7, 0.35 + 0.6 * p, pan, 0.12);
    tone(v, 'sine', t, 0.2, 110 * r, 48 * r, 0.8, 0.003, { sweep: 0.1 });
    noise(v, t, 0.3 + 0.15 * p, { kind: 'brown', type: 'lowpass', f0: 2200 * r, f1: 300, peak: 0.8, attack: 0.003 });
    const grains = 4 + Math.round(p * 4);
    for (let i = 0; i < grains; i++) {
      noise(v, t + rnd(0.03, 0.4), rnd(0.02, 0.05), { type: 'bandpass', f0: rnd(500, 1700) * r, q: 2.5, peak: rnd(0.12, 0.35), attack: 0.002 });
    }
  },

  whoosh(t, p, r, pan) {
    const dur = 0.45 + 0.3 * p;
    const v = openVoice(dur, 0.3 + 0.5 * p, pan, 0.12);
    noise(v, t, dur, { type: 'bandpass', f0: 280 * r, fmid: (1500 + 900 * p) * r, f1: 420 * r, midAt: 0.35, q: 1.3, peak: 0.9, attack: 0.07 });
    noise(v, t, dur * 0.8, { type: 'highpass', f0: 4000 * r, peak: 0.08, attack: 0.1 });
  },

  creak(t, p, r, pan) {
    const dur = 0.28 + 0.3 * p;
    const v = openVoice(dur, 0.16 + 0.2 * p, pan, 0.1);
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const base = rnd(170, 230) * r;
    osc.frequency.setValueAtTime(base, t);
    const segs = 6;
    for (let i = 1; i <= segs; i++) {
      osc.frequency.linearRampToValueAtTime(base * rnd(0.85, 1.45), t + (dur * i) / segs);
    }
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = rnd(800, 1200) * r;
    bp.Q.value = 6;
    const am = ctx.createGain();
    am.gain.value = 0.55;
    const lfo = ctx.createOscillator();
    lfo.type = 'square';
    lfo.frequency.setValueAtTime(rnd(22, 30), t);
    lfo.frequency.linearRampToValueAtTime(rnd(34, 48), t + dur);
    const lfoG = ctx.createGain();
    lfoG.gain.value = 0.45;
    lfo.connect(lfoG);
    lfoG.connect(am.gain);
    const g = ctx.createGain();
    const end = shape(g.gain, t, 1, 0.03, dur, dur * 0.4);
    osc.connect(bp);
    bp.connect(am);
    am.connect(g);
    g.connect(v);
    osc.start(t);
    lfo.start(t);
    finish(lfo, end + 0.03, lfoG);
    finish(osc, end + 0.03, bp, am, g);
  },

  splash(t, p, r, pan) {
    const v = openVoice(1.4, 0.18 + 0.25 * p, pan, 0.9);
    tone(v, 'sine', t, 0.12, 320 * r, 110 * r, 0.5, 0.004);
    noise(v, t + 0.02, 0.7, { type: 'bandpass', f0: 1100 * r, f1: 380 * r, q: 0.9, peak: 0.8, attack: 0.03 });
    noise(v, t + 0.12, 0.5, { type: 'highpass', f0: 2600, peak: 0.12, attack: 0.06 });
  },

  hurt(t, p, r, pan) {
    const dur = 0.16 + 0.22 * p;
    const v = openVoice(dur + 0.1, 0.45 + 0.4 * p, pan, 0.12);
    const f0 = (310 - 120 * p) * r * rnd(0.94, 1.06);
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f0 * 0.9, t);
    osc.frequency.linearRampToValueAtTime(f0 * 1.28, t + dur * 0.22);
    osc.frequency.exponentialRampToValueAtTime(f0 * 0.58, t + dur);
    const g = ctx.createGain();
    const end = shape(g.gain, t, 1, 0.012, dur, dur * 0.35);
    const f1 = 760 - 300 * p;
    const formants = [[f1, f1 * 0.7, 5, 1], [f1 * 2 + 100, f1 * 1.5, 6, 0.55], [2600, 2300, 8, 0.12]];
    const extra = [g];
    for (const [a, b, q, amp] of formants) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = q;
      bp.frequency.setValueAtTime(a, t);
      bp.frequency.exponentialRampToValueAtTime(b, t + dur);
      const fg = ctx.createGain();
      fg.gain.value = amp * 1.6;
      osc.connect(bp);
      bp.connect(fg);
      fg.connect(g);
      extra.push(bp, fg);
    }
    g.connect(v);
    osc.start(t);
    finish(osc, end + 0.03, ...extra);
    // breathy "ff" at the end of the oof
    noise(v, t + dur * 0.7, 0.09, { type: 'highpass', f0: 2800, peak: 0.06 + 0.06 * p, attack: 0.02 });
  },

  boom(t, p, r, pan) {
    const v = openVoice(2.2, 0.6 + 0.4 * p, pan * 0.6, 0.45);
    noise(v, t, 0.03, { type: 'bandpass', f0: 2200, q: 1, peak: 0.7, attack: 0.001 });
    tone(v, 'sine', t, 0.75, 110 * r, 26 * r, 1, 0.004, { sweep: 0.5 });
    tone(v, 'triangle', t, 0.3, 160 * r, 45 * r, 0.4, 0.003);
    noise(v, t, 1.0, { kind: 'brown', type: 'lowpass', f0: 3200 * r, f1: 110, peak: 0.95, attack: 0.004 });
    noise(v, t + 0.03, 0.5, { type: 'bandpass', f0: 900 * r, f1: 300, q: 0.7, peak: 0.4, attack: 0.01 });
    for (let i = 0; i < 16; i++) {
      const at = 0.25 + Math.pow(Math.random(), 1.4) * 1.3;
      noise(v, t + at, rnd(0.012, 0.035), { type: 'highpass', f0: rnd(1800, 5000), peak: 0.22 * (1 - at / 1.8), attack: 0.001 });
    }
  },

  fuse(t, p, r, pan) {
    const dur = 0.3 + 0.45 * p;
    const v = openVoice(dur, 0.14 + 0.12 * p, pan, 0.03);
    const flicker = ctx.createGain();
    const n = 24;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) curve[i] = rnd(0.25, 1);
    flicker.gain.setValueCurveAtTime(curve, t, dur);
    flicker.connect(v);
    noise(flicker, t, dur, { type: 'highpass', f0: 5200 * r, peak: 0.8, attack: 0.015, hold: dur * 0.6 });
    noise(flicker, t, dur, { type: 'bandpass', f0: 2600 * r, q: 2, peak: 0.3, attack: 0.015, hold: dur * 0.6 });
    setTimeout(() => {
      try { flicker.disconnect(); } catch (e) { /* already gone */ }
    }, (dur + 0.3) * 1000);
  },

  grab(t, p, r, pan) {
    const v = openVoice(0.1, 0.2 + 0.2 * p, pan, 0);
    tone(v, 'sine', t, 0.045, 880 * r, 620 * r, 0.7, 0.003);
    noise(v, t, 0.02, { type: 'bandpass', f0: 2400 * r, q: 2, peak: 0.25, attack: 0.002 });
  },

  drop(t, p, r, pan) {
    const v = openVoice(0.1, 0.14 + 0.16 * p, pan, 0);
    tone(v, 'sine', t, 0.055, 520 * r, 300 * r, 0.7, 0.004);
  },

  click(t, p, r, pan) {
    const v = openVoice(0.12, 0.25 + 0.2 * p, pan, 0.04);
    tone(v, 'triangle', t, 0.05, 1150 * r, 680 * r, 0.7, 0.002);
    noise(v, t, 0.025, { type: 'bandpass', f0: 1800 * r, q: 3, peak: 0.45, attack: 0.001 });
  },

  hover(t, p, r, pan) {
    const v = openVoice(0.08, 0.05 + 0.05 * p, pan, 0);
    tone(v, 'sine', t, 0.03, 1700 * r, 1500 * r, 0.8, 0.004);
  },

  supply(t, p, r, pan) {
    const v = openVoice(1.0, 0.3 + 0.25 * p, pan, 0.3);
    const notes = [74, 81, 86]; // D5 A5 D6
    notes.forEach((m, i) => {
      const at = t + i * 0.075;
      pluck(v, at, mtof(m) * r, 0.5, 0.6, 1);
      tone(v, 'sine', at, 0.45, mtof(m) * 2 * r, 0, 0.12, 0.003);
    });
  },

  horn(t, p, r, pan) {
    const v = openVoice(1.9, 0.3 + 0.3 * p, pan, 0.4);
    brass(v, t, 0.6, mtof(50) * r, 0.5, 0.7);
    brass(v, t, 0.6, mtof(38) * r, 0.3, 0.9);
    brass(v, t + 0.58, 1.15, mtof(57) * r, 0.55, 1);
    brass(v, t + 0.58, 1.15, mtof(45) * r, 0.3, 1);
    noise(v, t, 1.7, { type: 'bandpass', f0: 700, q: 0.8, peak: 0.03, attack: 0.1, hold: 1.2 });
  },

  win(t, p, r, pan) {
    const v = openVoice(2.8, 0.34 + 0.2 * p, pan, 0.35);
    const line = [[0, 0.14, 62], [0.16, 0.14, 62], [0.32, 0.14, 62], [0.48, 0.3, 66], [0.8, 0.3, 69], [1.12, 1.4, 74]];
    for (const [at, d, m] of line) brass(v, t + at, d, mtof(m) * r, 0.5, 1.1);
    brass(v, t + 1.12, 1.4, mtof(69) * r, 0.28, 0.8);
    brass(v, t + 1.12, 1.4, mtof(66) * r, 0.28, 0.8);
    brass(v, t + 1.12, 1.4, mtof(50) * r, 0.3, 0.8);
    tom(v, t, 82, 0.7);
    tom(v, t + 0.48, 82, 0.6);
    tom(v, t + 0.8, 98, 0.6);
    tom(v, t + 1.12, 73, 0.9, 0.5);
    [86, 90, 93, 98].forEach((m, i) => tone(v, 'sine', t + 1.14 + i * 0.07, 0.7, mtof(m) * r, 0, 0.1, 0.003));
    noise(v, t + 1.12, 1.2, { type: 'highpass', f0: 6000, peak: 0.07, attack: 0.005 });
  },

  lose(t, p, r, pan) {
    const v = openVoice(2.8, 0.32 + 0.2 * p, pan, 0.45);
    const line = [[0, 0.46, 69, 1], [0.45, 0.46, 67, 1], [0.9, 0.46, 65, 1], [1.35, 1.25, 62, 0.94]];
    for (const [at, d, m, bend] of line) {
      brass(v, t + at, d, mtof(m) * r, 0.42, 0.15, bend);
      tone(v, 'triangle', t + at, d, mtof(m) * r, mtof(m) * r * bend, 0.2, 0.03, { hold: d * 0.4 });
    }
    brass(v, t + 1.35, 1.25, mtof(50) * r, 0.3, 0.1, 0.94);
    brass(v, t + 1.35, 1.25, mtof(53) * r, 0.2, 0.1, 0.94);
    tom(v, t + 1.35, 60, 0.7, 0.6);
  },

  star(t, p, r, pan) {
    const v = openVoice(1.0, 0.25 + 0.2 * p, pan, 0.35);
    const f = mtof(86) * r;
    tone(v, 'sine', t, 0.7, f, 0, 0.7, 0.003);
    tone(v, 'sine', t, 0.45, f * 2, 0, 0.3, 0.003);
    tone(v, 'sine', t, 0.3, f * 2.76, 0, 0.15, 0.003);
    tone(v, 'triangle', t + 0.06, 0.5, f * 1.5, 0, 0.25, 0.003);
    noise(v, t, 0.04, { type: 'highpass', f0: 7000, peak: 0.12, attack: 0.001 });
  },

  cheer(t, p, r, pan) {
    const dur = 1.1 + 0.6 * p;
    const v = openVoice(dur + 0.1, 0.3 + 0.35 * p, pan, 0.3);
    const swell = ctx.createGain();
    swell.gain.setValueAtTime(0.0001, t);
    swell.gain.linearRampToValueAtTime(1, t + 0.22);
    swell.gain.setValueAtTime(1, t + dur * 0.45);
    swell.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    swell.connect(v);
    const bands = [[620, 880, 3, 1], [1150, 1500, 4, 0.7], [2700, 2900, 5, 0.3]];
    const filters = bands.map(([a, b, q, amp]) => {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = q;
      bp.frequency.setValueAtTime(a * r, t);
      bp.frequency.linearRampToValueAtTime(b * r, t + dur * 0.5);
      bp.frequency.linearRampToValueAtTime(a * 0.9 * r, t + dur);
      const fg = ctx.createGain();
      fg.gain.value = amp;
      bp.connect(fg);
      fg.connect(swell);
      return [bp, fg];
    });
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer('white');
    src.loop = true;
    const ng = ctx.createGain();
    ng.gain.value = 1.4;
    src.connect(ng);
    for (const [bp] of filters) ng.connect(bp);
    src.start(t, Math.random());
    finish(src, t + dur + 0.05, ng, swell, ...filters.flat());
    for (let i = 0; i < 6; i++) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      const f = rnd(170, 340) * r;
      const at = t + rnd(0, 0.15);
      o.frequency.setValueAtTime(f, at);
      o.frequency.linearRampToValueAtTime(f * rnd(1.15, 1.4), at + dur * 0.4);
      o.frequency.linearRampToValueAtTime(f * rnd(0.9, 1.1), t + dur);
      const og = ctx.createGain();
      og.gain.value = 0.12;
      o.connect(og);
      for (const [bp] of filters) og.connect(bp);
      o.start(at);
      finish(o, t + dur + 0.05, og);
    }
  },

  bell(t, p, r, pan) {
    const v = openVoice(2.8, 0.25 + 0.3 * p, pan, 0.5);
    bellTone(v, t, mtof(57) * r, 2.6, 0.6);
    noise(v, t, 0.03, { type: 'bandpass', f0: 1800, q: 1.5, peak: 0.3, attack: 0.001 });
  },
};

// -------------------------------------------------------------------- music

const MENU_BPM = 76; // 8 steps (eighths) per bar
const BATTLE_BPM = 126; // 16 steps (sixteenths) per bar

const MENU_PROG = [0, 0, -1, 0, 3, -1, 0, 0, 0, -2, -1, 0, 3, 4, 0, 0];
// chord-tone index per eighth (-1 = rest); 0 root, 1 third, 2 fifth, 3 octave
const MENU_ARPS = [
  [0, 2, 3, 2, 1, 2, 3, 2],
  [0, -1, 2, 3, -1, 2, 1, -1],
  [0, 2, 1, 2, 3, -1, 2, -1],
  [0, -1, 1, 2, 3, 2, 1, 2],
  [0, 3, 2, -1, 1, -1, 2, -1],
];
// melody in scale degrees above the chord root, one octave up (null = rest)
const MENU_MEL = [
  [4, null, null, 5, 4, null, 2, null],
  [null, null, 7, null, 6, 4, null, null],
  [2, null, 3, 4, null, null, 2, 1],
  [null, 4, null, 2, null, 1, 0, null],
  [7, null, 6, null, 4, null, null, null],
];

const BATTLE_PROGS = [[0, 0, -1, 0], [0, 3, -1, 0], [0, -2, -1, 0], [3, 3, 0, -1], [0, 0, 2, -1], [0, -1, -2, -1]];
// B low drum, t high tom, x frame-drum rim, . rest
const BATTLE_DRUMS = [
  'B..xB.x.B..xt.x.',
  'B..xB.x.B.x.t.tx',
  'B.x.B..xB.xBt.x.',
  'B..xB.xtB..xB.t.',
];
const BATTLE_FILLS = ['B.x.B.x.B.tBt.tt', 'B..xB.x.ttttBBtt'];
// melody on eighths, scale degrees relative to chord root (null = rest)
const BATTLE_MEL = [
  [0, null, 2, 4, null, 4, 2, 1],
  [4, 4, null, 5, 4, null, 2, null],
  [0, 2, 4, 7, null, 6, 4, null],
  [7, null, 6, 4, null, 2, 4, null],
  [4, null, 2, 0, 1, 2, null, 0],
  [null, 4, 5, 4, 2, null, 0, null],
  [0, 0, null, 4, 4, null, 7, null],
  [2, 4, null, 2, 1, null, 0, null],
];

function scheduleMenu(step, t) {
  const dest = modeGain.menu;
  const stepDur = 60 / MENU_BPM / 2;
  const s = step % 8;
  const barIndex = Math.floor(step / 8);
  if (s === 0) {
    song.bar = {
      root: MENU_PROG[barIndex % MENU_PROG.length],
      arp: pick(MENU_ARPS),
      mel: Math.random() < 0.55 ? pick(MENU_MEL) : null,
    };
    if (barIndex % 2 === 0) {
      const len = stepDur * 16 + 1.5;
      tone(dest, 'triangle', t, len, degree(-14), 0, 0.16, 1.2, { hold: len * 0.5 });
      tone(dest, 'sine', t, len, degree(-10), 0, 0.1, 1.5, { hold: len * 0.5 });
    }
    pluck(dest, t, degree(song.bar.root - 7), 1.6, 0.34, 0.5);
  }
  const bar = song.bar;
  if (!bar.arp) return;
  const human = rnd(0, 0.012);
  const idx = bar.arp[s];
  if (idx >= 0) {
    const d = bar.root + [0, 2, 4, 7][idx];
    pluck(dest, t + human, degree(d), 1.1, rnd(0.16, 0.22), 0.8);
  }
  if (bar.mel && bar.mel[s] != null) {
    pluck(dest, t + human, degree(bar.root + 7 + bar.mel[s]), 1.4, rnd(0.22, 0.28), 1);
  }
}

function scheduleBattle(step, t) {
  const dest = modeGain.battle;
  const stepDur = 60 / BATTLE_BPM / 4;
  const s = step % 16;
  const barIndex = Math.floor(step / 16);
  if (s === 0) {
    if (barIndex % 4 === 0) song.prog = pick(BATTLE_PROGS);
    let phrase = (Math.random() * BATTLE_MEL.length) | 0;
    if (phrase === song.lastPhrase) phrase = (phrase + 1) % BATTLE_MEL.length;
    song.lastPhrase = phrase;
    const fill = barIndex % 4 === 3 && Math.random() < 0.7;
    song.bar = {
      root: song.prog[barIndex % 4],
      drums: fill ? pick(BATTLE_FILLS) : pick(BATTLE_DRUMS),
      mel: barIndex > 0 && Math.random() < 0.12 ? null : BATTLE_MEL[phrase],
      octave: Math.random() < 0.2 ? 7 : 0,
    };
  }
  const bar = song.bar;
  if (!bar.drums) return;
  const hit = bar.drums[s];
  // Light hand-drum and tambourine only: no low drone or boomy bass drum under the play.
  if (hit === 'B' && (s === 0 || s === 8)) tom(dest, t, 132, 0.2, 0.12);
  else if (hit === 't') tom(dest, t, rnd(170, 185), 0.12, 0.1);
  else if (hit === 'x') noise(dest, t, 0.04, { type: 'bandpass', f0: 3600, q: 2, peak: 0.07, attack: 0.001 });

  if (s === 0 || s === 6 || s === 10) {
    pluck(dest, t, degree(bar.root), 0.5, 0.16, 0.6);
  }
  if (bar.mel && s % 2 === 0) {
    const note = bar.mel[s / 2];
    if (note != null) {
      const d = bar.root + note + bar.octave;
      pluck(dest, t + rnd(0, 0.008), degree(d), 0.42, rnd(0.24, 0.3), 1);
      if (Math.random() < 0.12) pluck(dest, t + stepDur, degree(d + 1), 0.2, 0.14, 1); // ornament
    }
  }
}

function musicTick() {
  if (!ctx || musicMode === 'off' || ctx.state !== 'running') return;
  try {
    const now = ctx.currentTime;
    if (musicNext < now) musicNext = now + 0.05; // tab was throttled: skip ahead
    const stepDur = musicMode === 'menu' ? 60 / MENU_BPM / 2 : 60 / BATTLE_BPM / 4;
    while (musicNext < now + LOOKAHEAD) {
      if (musicMode === 'menu') scheduleMenu(musicStep, musicNext);
      else scheduleBattle(musicStep, musicNext);
      musicNext += stepDur;
      musicStep++;
    }
  } catch (e) { /* never let the scheduler throw */ }
}

function fadeTo(param, value, seconds) {
  const t = ctx.currentTime;
  const current = param.value;
  if (typeof param.cancelAndHoldAtTime === 'function') param.cancelAndHoldAtTime(t);
  else {
    param.cancelScheduledValues(t);
    param.setValueAtTime(current, t);
  }
  param.linearRampToValueAtTime(value, t + seconds);
}

function applyMusicMode() {
  if (!ctx) return;
  fadeTo(modeGain.menu.gain, musicMode === 'menu' ? 1 : 0, CROSSFADE);
  fadeTo(modeGain.battle.gain, musicMode === 'battle' ? 1 : 0, CROSSFADE);
  if (musicTimer !== null) {
    clearInterval(musicTimer);
    musicTimer = null;
  }
  if (musicMode === 'off') return;
  musicStep = 0;
  musicNext = ctx.currentTime + 0.12;
  song.bar = {};
  musicTimer = setInterval(musicTick, TICK_MS);
  musicTick();
}

// --------------------------------------------------------------- public API

export function initAudio() {
  if (failed) return;
  try {
    if (!ctx) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) {
        failed = true;
        return;
      }
      ctx = new AC();

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 12;
      comp.ratio.value = 4;
      comp.attack.value = 0.003;
      comp.release.value = 0.25;
      comp.connect(ctx.destination);

      slowLP = ctx.createBiquadFilter();
      slowLP.type = 'lowpass';
      slowLP.Q.value = 0.5;
      slowLP.frequency.value = slowLPFreq();
      slowLP.connect(comp);

      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.9;
      master.connect(slowLP);

      sfxBus = ctx.createGain();
      sfxBus.gain.value = SFX_LEVEL;
      sfxBus.connect(master);

      musicBus = ctx.createGain();
      musicBus.gain.value = MUSIC_LEVEL;
      musicBus.connect(master);

      const convolver = ctx.createConvolver();
      convolver.buffer = makeImpulse(1.9);
      const reverbReturn = ctx.createGain();
      reverbReturn.gain.value = 0.7;
      convolver.connect(reverbReturn);
      reverbReturn.connect(master);
      reverbIn = ctx.createGain();
      reverbIn.connect(convolver);

      const musicSend = ctx.createGain();
      musicSend.gain.value = 0.06;
      musicBus.connect(musicSend);
      musicSend.connect(reverbIn);

      modeGain = { menu: ctx.createGain(), battle: ctx.createGain() };
      modeGain.menu.gain.value = 0;
      modeGain.battle.gain.value = 0;
      modeGain.menu.connect(musicBus);
      modeGain.battle.connect(musicBus);

      noiseBuffer('white');
      noiseBuffer('brown');

      if (musicMode !== 'off') applyMusicMode();
    }
    if (ctx.state !== 'running' && typeof ctx.resume === 'function') {
      const pr = ctx.resume();
      if (pr && typeof pr.catch === 'function') pr.catch(() => {});
    }
  } catch (e) {
    if (!master) {
      ctx = null;
      failed = true;
    }
  }
}

export function sfx(name, opts = {}) {
  try {
    if (!ctx || ctx.state !== 'running') return;
    if (!Object.prototype.hasOwnProperty.call(SFX, name)) return;
    const nowMs = Date.now();
    if (nowMs - (lastPlayed[name] || 0) < MIN_RETRIGGER_MS) return;
    if (voices >= MAX_VOICES && !PRIORITY.has(name)) return;
    if (voices >= MAX_VOICES + 6) return;
    lastPlayed[name] = nowMs;
    const o = opts || {};
    const power = clamp(num(o.power, 0.5), 0, 1);
    const pan = clamp(num(o.pan, 0), -1, 1);
    const rate = clamp(num(o.rate, 1), 0.25, 4) * pitchMul();
    SFX[name](ctx.currentTime + 0.005, power, rate, pan);
  } catch (e) { /* audio must never break the game */ }
}

export function music(mode) {
  try {
    const next = mode === 'menu' || mode === 'battle' ? mode : 'off';
    if (next === musicMode) return;
    musicMode = next;
    applyMusicMode();
  } catch (e) { /* ignore */ }
}

export function setMuted(value) {
  muted = !!value;
  try {
    if (ctx && master) {
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setTargetAtTime(muted ? 0 : 0.9, t, 0.04);
    }
  } catch (e) { /* ignore */ }
}

export function isMuted() {
  return muted;
}

export function setTimeScale(s) {
  timeScale = clamp(num(s, 1), 0.05, 2);
  try {
    if (ctx && slowLP) slowLP.frequency.setTargetAtTime(slowLPFreq(), ctx.currentTime, 0.08);
  } catch (e) { /* ignore */ }
}

// Music on its own switch, independent of sound effects.
let musicOn = true;
export function setMusicOn(on) {
  musicOn = !!on;
  if (ctx && musicBus) { const t = ctx.currentTime; musicBus.gain.cancelScheduledValues(t); musicBus.gain.setTargetAtTime(musicOn ? MUSIC_LEVEL : 0, t, 0.15); }
}
export function isMusicOn() { return musicOn; }
