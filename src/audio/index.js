// Sound effects, music and battlefield ambience, all synthesized: there are no files to load.
import { RATE, RECIPES, pluck, impulse, reseed } from './synth.js';
import { Composer } from './composer.js';

const LOUD = 0.55;
let ac, master, sfxBus, musicBus, ambBus, roomIn;
let muted = typeof localStorage !== 'undefined' && localStorage.getItem('kingfall.muted') === '1';
let mood = null, theme = null;
let musicOff = typeof localStorage !== 'undefined' && localStorage.getItem('kingfall.nomusic') === '1';
const last = {};
const cache = new Map();

export function unlockAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  ac = new Ctx();
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -18; comp.ratio.value = 12; comp.attack.value = 0.002;
  comp.connect(ac.destination);
  master = ac.createGain(); master.gain.value = muted ? 0 : LOUD; master.connect(comp);
  sfxBus = ac.createGain(); sfxBus.connect(master);
  musicBus = ac.createGain(); musicBus.gain.value = musicOff ? 0 : 0.42; musicBus.connect(master);
  ambBus = ac.createGain(); ambBus.gain.value = 0.5; ambBus.connect(master);
  const room = ac.createConvolver();
  const echo = impulse(1.7, ac.sampleRate), ir = ac.createBuffer(1, echo.length, ac.sampleRate);
  ir.getChannelData(0).set(echo);
  room.buffer = ir;
  roomIn = ac.createGain(); roomIn.gain.value = 0.55;
  roomIn.connect(room).connect(master);
  if (mood) runMusic();
  if (theme) runAmbience(theme);
}

export function toggleMute() {
  muted = !muted;
  localStorage.setItem('kingfall.muted', muted ? '1' : '0');
  if (master) master.gain.value = muted ? 0 : LOUD;
  return muted;
}
export const isMuted = () => muted;

// music on its own, for players who want only the sounds of the siege
export function toggleMusic() {
  musicOff = !musicOff;
  localStorage.setItem('kingfall.nomusic', musicOff ? '1' : '0');
  if (musicBus) musicBus.gain.value = musicOff ? 0 : 0.42;
  return !musicOff;
}
export const isMusicOn = () => !musicOff;

function toBuffer(data) {
  const b = ac.createBuffer(1, data.length, RATE);
  b.getChannelData(0).set(data);
  return b;
}
// a few different takes of every effect, so no two impacts sound identical
function take(name) {
  let list = cache.get(name);
  if (!list) cache.set(name, (list = []));
  const i = Math.floor(Math.random() * 4);
  if (!list[i]) { reseed(name.length * 977 + i * 131 + name.charCodeAt(0)); list[i] = toBuffer(RECIPES[name]()); }
  return list[i];
}
function string(semi, inst) {
  const key = `${inst}:${semi}`;
  let b = cache.get(key);
  if (!b) {
    reseed(1000 + semi * 7 + (inst === 'harp' ? 3 : inst === 'bass' ? 5 : 0));
    b = toBuffer(pluck(146.83 * 2 ** (semi / 12), inst === 'harp' ? 3 : inst === 'bass' ? 2.6 : 1.6, inst === 'harp' ? 0.75 : inst === 'bass' ? 0.1 : 0.45));
    cache.set(key, b);
  }
  return b;
}

function voice(buffer, { at = 0, vol = 1, rate = 1, bus = sfxBus, wet = 0.2, pan = 0 } = {}) {
  if (!ac) return;
  const t = Math.max(ac.currentTime, at || ac.currentTime), s = ac.createBufferSource(), g = ac.createGain();
  s.buffer = buffer;
  s.playbackRate.value = rate;
  g.gain.value = vol;
  let out = g;
  if (pan && ac.createStereoPanner) { out = ac.createStereoPanner(); out.pan.value = pan; g.connect(out); }
  s.connect(g);
  out.connect(bus);
  if (wet) { const send = ac.createGain(); send.gain.value = wet * (bus === musicBus ? 0.3 : 1); out.connect(send).connect(roomIn); }
  s.start(t);
}
const play = (name, opts = {}) => { if (ac) voice(take(name), { rate: 0.93 + Math.random() * 0.14, ...opts }); };

// don't let a collapsing wall fire fifty sounds at once
function limit(name, gap) {
  if (!ac) return false;
  if (ac.currentTime - (last[name] ?? -9) < gap) return false;
  last[name] = ac.currentTime;
  return true;
}
const soon = (s) => (ac ? ac.currentTime + s : 0);
const notes = (list, inst, vol, wet = 0.4) => { if (ac) for (const [semi, at] of list) voice(string(semi, inst), { at: soon(at), vol, wet }); };

export const sfx = {
  ratchet(p) { if (limit('ratchet', 0.05)) play('ratchet', { vol: 0.4, rate: 0.8 + p * 0.7, wet: 0.05 }); },
  launch() { play('launch', { vol: 0.9 }); },
  buzz() { if (limit('buzz', 1)) play('buzz', { vol: 0.7 }); },
  moo(rate = 1) { if (limit('moo', 0.6)) play('moo', { vol: 0.85, rate: rate * (0.92 + Math.random() * 0.16) }); },
  thud(p) { if (limit('thud', 0.08)) play('thud', { vol: Math.min(0.85, 0.15 + p * 0.022), rate: 1.15 - Math.min(0.4, p * 0.008) }); },
  wood() { if (limit('wood', 0.07)) play('wood', { vol: 0.65 }); },
  stone() { if (limit('stone', 0.09)) play('stone', { vol: 0.75 }); },
  ice() { if (limit('ice', 0.07)) play('ice', { vol: 0.55, wet: 0.4 }); },
  gold() { play('gold', { vol: 0.6, rate: 1, wet: 0.5 }); },
  explosion(r = 4) { if (limit('boom', 0.1)) play('explosion', { vol: Math.min(0.75, 0.4 + r * 0.07), rate: r > 4 ? 0.85 : 1, wet: 0.35 }); },
  ignite() { if (limit('ignite', 0.25)) play('ignite', { vol: 0.45 }); },
  crackle() { if (limit('crackle', 0.16)) play('crackle', { vol: 0.3, wet: 0.05 }); },
  splash() { if (limit('splash', 0.2)) play('splash', { vol: 0.55, wet: 0.6 }); },
  hurt() { if (limit('hurt', 0.35)) play('grunt', { vol: 0.75, rate: 0.95 + Math.random() * 0.2 }); },
  kingdown() {
    play('grunt', { vol: 0.9, rate: 0.72, wet: 0.6 });
    play('gold', { at: soon(0.45), vol: 0.5, rate: 0.75, wet: 0.7 });
    play('drum', { vol: 0.9, rate: 0.6, wet: 0.7 });
  },
  ability() { play('whoosh', { vol: 0.7 }); },
  thunder() { play('thunder', { vol: 0.7, wet: 0.3 }); },
  click() { play('click', { vol: 0.45, wet: 0.08 }); },
  star(i) { notes([[12 + i * 4, 0], [19 + i * 4, 0.06], [24 + i * 4, 0.12]], 'harp', 0.5); },
  win() {
    notes([[0, 0], [7, 0.02], [12, 0.04], [4, 0.3], [7, 0.55], [12, 0.8], [16, 0.82], [19, 1.25], [12, 1.27], [24, 1.3]], 'harp', 0.55, 0.6);
    for (const at of [0, 0.3, 0.55, 0.8, 1.25]) play('drum', { at: soon(at), vol: 0.5 });
  },
  lose() {
    notes([[12, 0], [10, 0.55], [8, 1.1], [7, 1.75], [0, 1.77], [-12, 1.8]], 'lute', 0.6, 0.7);
    play('drum', { at: soon(1.75), vol: 0.6, rate: 0.6 });
  },
};

// ---------- music ----------
let composer = null, timer = null, section = null, start = 0, cursor = 0;

// sustained voices are live oscillators; plucked ones are cached strings
function sustain(inst, semi, at, len, vol) {
  const t = at, dur = len, f = 146.83 * 2 ** (semi / 12);
  const g = ac.createGain(), lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  const oscs = [];
  const osc = (type, freq, detune = 0) => { const o = ac.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = detune; o.connect(lp); oscs.push(o); return o; };
  let attack = 0.08, release = 0.15;
  if (inst === 'pad') { osc('sawtooth', f, -7); osc('sawtooth', f, 7); lp.frequency.value = 700; attack = Math.min(0.9, dur * 0.4); release = 0.8; vol *= 0.4; }
  else if (inst === 'horn') { osc('sawtooth', f, 3); osc('square', f / 2); lp.frequency.setValueAtTime(380, t); lp.frequency.linearRampToValueAtTime(1100, t + 0.15); attack = 0.09; vol *= 0.35; }
  else { // flute: pure tone, a soft octave, a little vibrato
    const a = osc('triangle', f * 2), b = osc('sine', f * 4);
    lp.frequency.value = 2600; attack = 0.06; vol *= 0.55;
    const lfo = ac.createOscillator(), depth = ac.createGain();
    lfo.frequency.value = 5.2; depth.gain.value = 9;
    lfo.connect(depth); depth.connect(a.detune); depth.connect(b.detune);
    oscs.push(lfo);
  }
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.setValueAtTime(vol, t + Math.max(attack, dur - 0.05));
  g.gain.linearRampToValueAtTime(0, t + dur + release);
  lp.connect(g);
  g.connect(musicBus);
  const send = ac.createGain(); send.gain.value = 0.35;
  g.connect(send).connect(roomIn);
  for (const o of oscs) { o.start(t); o.stop(t + dur + release + 0.05); }
}

function playNote(n, at, beat) {
  if (n.inst === 'drum' || n.inst === 'tap' || n.inst === 'shaker') return voice(take(n.inst), { at, vol: n.vol * 0.8, bus: musicBus, wet: 0.3 });
  if (n.inst === 'lute' || n.inst === 'harp' || n.inst === 'bass') {
    const pan = n.inst === 'harp' ? 0.3 : n.inst === 'lute' ? -0.25 : 0;
    return voice(string(n.semi, n.inst), { at: at + Math.random() * 0.012, vol: n.vol * (0.85 + Math.random() * 0.3), bus: musicBus, wet: 0.35, pan });
  }
  sustain(n.inst, n.semi, at, n.len * beat * 0.95, n.vol);
}

function runMusic() {
  if (!ac || !mood) return;
  if (composer?.mood === mood) return;
  clearInterval(timer);
  composer = new Composer(mood, 1 + Math.floor(Math.random() * 1e6));
  section = composer.section();
  start = ac.currentTime + 0.15; cursor = 0;
  timer = setInterval(() => {
    const beat = composer.beat;
    for (;;) {
      if (cursor >= section.notes.length) {
        start += section.length * beat;
        section = composer.section(); cursor = 0;
      }
      const n = section.notes[cursor], at = start + n.at * beat;
      if (at > ac.currentTime + 0.3) break;
      cursor++;
      if (at > ac.currentTime - 0.05) playNote(n, at, beat);
    }
  }, 80);
}
export function startMusic(m) { mood = m; runMusic(); }

// ---------- ambience: wind, water, birds, crickets, rain ----------
let ambNodes = [], ambTimer = null, noiseBuf = null;
const AMBIENCE = {
  dawn: { wind: 0.05, birds: 0.5 }, noon: { wind: 0.06, birds: 0.35 }, sunset: { wind: 0.09, birds: 0.1, crickets: 0.3 },
  snow: { wind: 0.22 }, storm: { wind: 0.2, rain: 0.22 }, night: { wind: 0.05, crickets: 0.8 }, dusk: { wind: 0.07, crickets: 0.55 },
};
function bed(type, freq, q, vol, sway) {
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; s.loop = true;
  f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol;
  s.connect(f).connect(g).connect(ambBus);
  s.start(0, Math.random() * 3);
  ambNodes.push(s);
  if (sway) { // gusts
    const lfo = ac.createOscillator(), d = ac.createGain();
    lfo.frequency.value = 0.07 + Math.random() * 0.08; d.gain.value = freq * sway;
    lfo.connect(d).connect(f.frequency);
    lfo.start();
    ambNodes.push(lfo);
  }
}
function chirp() {
  const base = 2600 + Math.random() * 2000, t0 = ac.currentTime + 0.05, pan = Math.random() * 1.6 - 0.8;
  for (let i = 0; i < 2 + Math.random() * 4; i++) {
    const o = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner(), t = t0 + i * (0.09 + Math.random() * 0.05);
    o.frequency.setValueAtTime(base * (1 + Math.random() * 0.2), t);
    o.frequency.exponentialRampToValueAtTime(base * (0.75 + Math.random() * 0.5), t + 0.07);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.025, t + 0.015); g.gain.linearRampToValueAtTime(0, t + 0.08);
    p.pan.value = pan;
    o.connect(g).connect(p).connect(ambBus);
    o.start(t); o.stop(t + 0.1);
  }
}
function cricket() {
  const t0 = ac.currentTime + 0.05, f = 4300 + Math.random() * 600, pan = Math.random() * 1.6 - 0.8;
  for (let i = 0; i < 4; i++) {
    const o = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner(), t = t0 + i * 0.045;
    o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.012, t + 0.008); g.gain.linearRampToValueAtTime(0, t + 0.03);
    p.pan.value = pan;
    o.connect(g).connect(p).connect(ambBus);
    o.start(t); o.stop(t + 0.04);
  }
}
function runAmbience(name) {
  if (!ac) return;
  for (const n of ambNodes) n.stop();
  ambNodes = [];
  clearInterval(ambTimer);
  if (!noiseBuf) {
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const a = AMBIENCE[name] || AMBIENCE.noon;
  bed('bandpass', 420, 0.8, a.wind, 0.45);
  if (a.rain) { bed('highpass', 2400, 0.5, a.rain * 0.45); bed('lowpass', 900, 0.5, a.rain * 0.5); }
  ambTimer = setInterval(() => {
    if (muted) return;
    if (a.birds && Math.random() < a.birds * 0.25) chirp();
    if (a.crickets && Math.random() < a.crickets) cricket();
  }, 620);
}
export function setAmbience(name) {
  if (name === theme) return;
  theme = name;
  runAmbience(name);
}
