// All sound is synthesized: no files to load.
let ac, master, sfxBus, musicBus, noiseBuf, musicTimer, mood = null;
let muted = typeof localStorage !== 'undefined' && localStorage.getItem('kingfall.muted') === '1';
const last = {};

export function unlockAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  ac = new Ctx();
  const comp = ac.createDynamicsCompressor();
  comp.connect(ac.destination);
  master = ac.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(comp);
  sfxBus = ac.createGain(); sfxBus.connect(master);
  musicBus = ac.createGain(); musicBus.gain.value = 0.32; musicBus.connect(master);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  if (mood) startMusic(mood);
}

export function toggleMute() {
  muted = !muted;
  localStorage.setItem('kingfall.muted', muted ? '1' : '0');
  if (master) master.gain.value = muted ? 0 : 0.8;
  return muted;
}
export const isMuted = () => muted;

function env(g, t, a, peak, d) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}
function tone(freq, dur, { type = 'sine', vol = 0.3, slide, at = 0, attack = 0.005, bus = sfxBus } = {}) {
  if (!ac) return;
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  env(g, t, attack, vol, dur);
  o.connect(g).connect(bus);
  o.start(t); o.stop(t + dur + attack + 0.05);
}
function noise(dur, { vol = 0.3, freq = 1000, to, q = 0.8, type = 'lowpass', at = 0, attack = 0.004, bus = sfxBus } = {}) {
  if (!ac) return;
  const t = ac.currentTime + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; s.loop = true;
  f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  env(g, t, attack, vol, dur);
  s.connect(f).connect(g).connect(bus);
  s.start(t, Math.random()); s.stop(t + dur + attack + 0.05);
}
// don't let a collapsing wall fire fifty sounds at once
function limit(name, gap) {
  if (!ac) return false;
  if (ac.currentTime - (last[name] ?? -9) < gap) return false;
  last[name] = ac.currentTime;
  return true;
}
const jit = (f) => f * (0.85 + Math.random() * 0.3);

export const sfx = {
  ratchet(p) { if (limit('ratchet', 0.045)) { noise(0.03, { vol: 0.16, freq: 900 + p * 1800, type: 'bandpass', q: 6 }); tone(140 + p * 220, 0.04, { type: 'square', vol: 0.05 }); } },
  launch() { noise(0.45, { vol: 0.5, freq: 260, to: 2400, type: 'bandpass', q: 1.2, attack: 0.03 }); tone(160, 0.22, { type: 'triangle', vol: 0.45, slide: 45 }); noise(0.09, { vol: 0.5, freq: 500 }); },
  thud(p) { if (limit('thud', 0.07)) { const v = Math.min(0.55, 0.1 + p * 0.018); tone(jit(95), 0.22, { vol: v, slide: 38 }); noise(0.16, { vol: v * 0.7, freq: jit(420) }); } },
  wood() { if (limit('wood', 0.06)) { noise(0.12, { vol: 0.45, freq: jit(1500), type: 'bandpass', q: 2.5 }); tone(jit(210), 0.1, { type: 'square', vol: 0.12, slide: 90 }); noise(0.18, { vol: 0.2, freq: 700, at: 0.04 }); } },
  stone() { if (limit('stone', 0.07)) { noise(0.34, { vol: 0.5, freq: jit(700), to: 120 }); tone(jit(70), 0.3, { vol: 0.3, slide: 35 }); } },
  ice() { if (limit('ice', 0.06)) { for (let i = 0; i < 5; i++) tone(jit(2100 + i * 420), 0.18, { vol: 0.08, at: i * 0.018, type: 'triangle' }); noise(0.2, { vol: 0.28, freq: 5200, type: 'highpass' }); } },
  gold() { [880, 1108, 1318, 1760].forEach((f, i) => tone(f, 0.45, { vol: 0.14, at: i * 0.06, type: 'triangle' })); },
  explosion(r = 4) { if (limit('boom', 0.09)) { noise(0.9, { vol: 0.9, freq: 1800, to: 60 }); tone(90, 0.8, { vol: 0.8, slide: 24 }); noise(0.25, { vol: 0.35, freq: 3000, type: 'highpass' }); if (r > 4) noise(1.4, { vol: 0.3, freq: 300, to: 50, at: 0.15 }); } },
  ignite() { if (limit('ignite', 0.2)) noise(0.6, { vol: 0.2, freq: 500, to: 2600, type: 'bandpass', attack: 0.1 }); },
  crackle() { if (limit('crackle', 0.09)) noise(0.02, { vol: 0.12, freq: jit(2600), type: 'bandpass', q: 3 }); },
  splash() { if (limit('splash', 0.15)) noise(0.7, { vol: 0.3, freq: 2400, to: 300, attack: 0.02 }); },
  hurt() { if (limit('hurt', 0.3)) { tone(jit(330), 0.25, { type: 'sawtooth', vol: 0.18, slide: 150 }); tone(jit(495), 0.18, { type: 'sawtooth', vol: 0.08, slide: 220 }); } },
  kingdown() { tone(392, 0.9, { type: 'sawtooth', vol: 0.2, slide: 90 }); [1568, 1318, 988].forEach((f, i) => tone(f, 0.5, { vol: 0.16, at: 0.35 + i * 0.13, type: 'triangle' })); tone(60, 1.2, { vol: 0.5, slide: 30 }); },
  ability() { noise(0.35, { vol: 0.35, freq: 600, to: 5000, type: 'bandpass', q: 2 }); tone(520, 0.2, { type: 'square', vol: 0.1, slide: 1300 }); },
  thunder() { noise(2.4, { vol: 0.4, freq: 240, to: 50, attack: 0.08 }); },
  click() { tone(620, 0.05, { type: 'square', vol: 0.09 }); tone(930, 0.06, { type: 'triangle', vol: 0.08, at: 0.03 }); },
  star(i) { [0, 4, 7].forEach((s, j) => tone(523 * 2 ** ((s + i * 4) / 12), 0.35, { type: 'triangle', vol: 0.18, at: j * 0.03 })); },
  win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => { tone(f, i === 5 ? 1.2 : 0.22, { type: 'sawtooth', vol: 0.14, at: i * 0.16, attack: 0.02 }); tone(f / 2, 0.3, { type: 'square', vol: 0.07, at: i * 0.16 }); }); },
  lose() { [392, 370, 349, 262].forEach((f, i) => tone(f, i === 3 ? 1.4 : 0.4, { type: 'sawtooth', vol: 0.14, at: i * 0.4, attack: 0.05 })); },
};

// ---------- a little generative tune: lute arpeggios over a drone, drums in battle ----------
const PROG = [[0, 3, 7], [-2, 2, 5], [-4, 0, 3], [-2, 2, 7]]; // D dorian-ish
let step = 0, nextAt = 0;
const hz = (semi) => 293.66 * 2 ** (semi / 12);

export function startMusic(m) {
  mood = m;
  if (!ac || musicTimer) return;
  nextAt = ac.currentTime + 0.1;
  musicTimer = setInterval(() => {
    const beat = mood === 'battle' ? 0.21 : 0.27;
    while (nextAt < ac.currentTime + 0.3) {
      const at = nextAt - ac.currentTime, chord = PROG[Math.floor(step / 16) % PROG.length], i = step % 8;
      if (step % 16 === 0) for (const s of [chord[0] - 24, chord[0] - 17]) tone(hz(s), beat * 15, { type: 'sawtooth', vol: 0.035, attack: 0.6, at, bus: musicBus });
      const pick = [0, 2, 1, 2, 0, 1, 2, 1][i];
      if (i !== 3 || step % 32 > 15) tone(hz(chord[pick] + (i > 3 ? 12 : 0)), 0.5, { type: 'triangle', vol: i % 4 ? 0.11 : 0.16, at, bus: musicBus });
      if (step % 4 === 0 && Math.floor(step / 32) % 2) tone(hz(chord[(step / 4) % 3] + 12), beat * 3.6, { type: 'square', vol: 0.028, attack: 0.08, at, bus: musicBus });
      if (mood === 'battle') {
        if (step % 8 === 0 || step % 8 === 5) tone(78, 0.2, { vol: 0.34, slide: 40, at, bus: musicBus });
        if (step % 8 === 4) noise(0.09, { vol: 0.13, freq: 1700, type: 'bandpass', at, bus: musicBus });
        if (step % 2 === 1) noise(0.03, { vol: 0.05, freq: 6000, type: 'highpass', at, bus: musicBus });
      }
      nextAt += beat; step++;
    }
  }, 90);
}
