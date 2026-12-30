// Gorge Kings: game flow, input, camera, effects and drawing.
import { initPhysics, Sim, DT, TOWN_W, GORGE_DEPTH, WALL_H, REACH_H, AMMO, PIVOT_H } from './sim.js';
import { Gunner } from './ai.js';
import { LEVELS, AI_LEVELS, SKIES } from './levels.js';
import { initAudio, sfx, music, setMuted, isMuted, setTimeScale, setMusicOn, isMusicOn } from './audio.js';

const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);
const TEAM = { '-1': { main: '#2f5fb3', dark: '#1d3d78', name: 'blue' }, 1: { main: '#b3352f', dark: '#74201c', name: 'red' } };
const hash = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rnd = (a = 1, b = 0) => b + Math.random() * (a - b);
let ME = -1; // the player's town is on the left; in a two-player game it is whoever's turn it is
const TURN = 14; let turnT = TURN;

let W = 0, H = 0, dpr = 1;
let sim, gap = 16, G = { mode: 'attract' }, P = SKIES.day, phase = 'menu'; // phase: menu | intro | play | ending | result
let gunners = [], paused = false, slowT = 0, now = 0, shake = 0, flash = 0, bolt = 0;
const cam = { x: 0, y: 0, z: 10 }, view = { x: 0, y: 0, z: 10 };
let shot = null, shotT = -9, shotAt = null;
let particles = [], trail = [], texts = [];
const mouse = { x: 0, y: 0, mode: null, spin: 0 };
let aim = null, aimGhost = null, aimAge = 0;
let stats = { t: 0, shots: 0, hits: 0 }, supplyT = {}, introT = 0, endT = 0, winner = 0, tut = -1, tutT = 0, attractT = 0;
let save = { stars: {} };
try { save = JSON.parse(localStorage.getItem('gorgekings.save')) || save; } catch { /* first run */ }
save.gold = save.gold || 0; save.up = save.up || { hp: 0, ammo: 0, power: 0 };
const UPS = { hp: ['Royal armour', '+25 health for your king'], ammo: ['Powder store', '+1 of each special shot at the start'], power: ['Heavy shot', 'Your shots hit 15% harder'] }, UP_COST = [40, 80, 140];
const persist = () => { try { localStorage.setItem('gorgekings.save', JSON.stringify(save)); } catch { /* private mode */ } };

function resize() {
  dpr = Math.min(1.5, window.devicePixelRatio || 1); W = innerWidth; H = innerHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
}
const toWorld = (sx, sy, c = cam) => ({ x: (sx - W / 2) / c.z + c.x, y: (H / 2 - sy) / c.z + c.y });
const toScreen = (wx, wy) => ({ x: (wx - cam.x) * cam.z + W / 2, y: H / 2 - (wy - cam.y) * cam.z });
const fitZ = () => Math.min(W / (gap + 2 * TOWN_W + 1), H / 30);
function fit() { view.z = fitZ(); view.x = 0; view.y = (0.24 * H) / view.z; }
const pan = (x) => clamp((x - cam.x) / (W / 2 / cam.z), -1, 1);
const hold = () => sim && sim.hands[ME];

const FORTS = ['hut', 'keep', 'tower', 'bunker', 'spire', 'store', 'stockade', 'bridge', 'ziggurat'];
// ---------- game flow ----------
function start(cfg) {
  for (const g of gunners) g.dispose();
  if (aimGhost) aimGhost.cancel();
  aimGhost = null; aim = null;
  G = cfg; gap = cfg.gap; P = SKIES[cfg.sky] || SKIES.day;
  sim = new Sim({ gap, forts: { '-1': cfg.mine || 'hut', 1: cfg.fort || 'hut' }, kegs: cfg.kegs || 0, kingHp: { 1: cfg.hp || 100, '-1': cfg.mode === 'campaign' ? 160 + 25 * save.up.hp : 100 }, power: cfg.mode === 'campaign' ? { '-1': 1 + 0.15 * save.up.power } : null, pillar: cfg.pillar || 0 });
  gunners = [];
  if (cfg.mode !== 'sandbox' && cfg.mode !== 'versus') gunners.push(new Gunner(sim, 1, AI_LEVELS[cfg.ai || 'medium'], cfg.aiDelay ?? 6));
  if (cfg.mode === 'attract') gunners.push(new Gunner(sim, -1, AI_LEVELS.medium, 1.5));
  else if (cfg.mode !== 'sandbox') { gunners.push(new Gunner(sim, -1, AI_LEVELS.hard, 0.5, true)); if (cfg.mode === 'versus') gunners.push(new Gunner(sim, 1, AI_LEVELS.hard, 0.5, true)); } // squires reload for human players
  confetti = 0; particles = []; trail = []; texts = []; fires = []; scorch = []; rec = []; scene = null; shot = null; slowT = 0; paused = false; winner = 0;
  stats = { t: 0, shots: 0, hits: 0 }; supplyT = { '-1': 6, 1: 6, keg: 28 };
  spawnFolk();
  ammo = {}; ammoT = 22; balloon = null; balloonT = 16; balloonN = Math.floor(rnd(3));
  if (cfg.mode !== 'attract' && cfg.mode !== 'sandbox') for (const s of cfg.mode === 'versus' ? [-1, 1] : [-1]) { const x = cfg.mode === 'campaign' ? save.up.ammo : 0; ammo[s] = { sel: 'stone', n: { triple: 3 + x, keg: 2 + x, fire: 2 + x, anvil: 2 + x, bell: 1 + x } }; }
  blocks0 = {}; for (const s of [-1, 1]) blocks0[s] = sim.objects.filter((o) => o.kind === 'block' && Math.sign(o.x) === s).length;
  tut = cfg.tutorial ? 0 : -1; tutT = 0; ME = -1; turnT = TURN;
  fit();
  if (cfg.mode === 'attract') { phase = 'menu'; attractT = 0; }
  else if (cfg.mode === 'sandbox') { phase = 'play'; hint('Sandbox: build anything, on either side. No one shoots back.', 6); }
  else {
    phase = 'intro'; introT = 3.4;
    cam.x = gap / 2 + 15; cam.z = fitZ() * 2.2; cam.y = 4;
    banner(`<small>${cfg.mode === 'campaign' ? 'Level ' + cfg.id : cfg.mode === 'versus' ? 'Two players' : 'Skirmish'}</small>${cfg.name}<em>${cfg.blurb || ''}</em>`, 3200);
  }
  ui();
}
function attract() {
  const skies = ['sunset', 'dusk', 'night', 'dawn', 'day'], forts = FORTS;
  start({ mode: 'attract', gap: 12 + Math.floor(rnd(6)), sky: skies[Math.floor(rnd(skies.length))], fort: forts[Math.floor(rnd(forts.length))], mine: forts[Math.floor(rnd(4))], ai: 'medium', aiDelay: 3, kegs: 2 });
}
function finish() {
  phase = 'result';
  const two = G.mode === 'versus', won = two || winner === ME, me = sim.kings[two ? winner : ME];
  let stars = 0;
  if (won) { stars = 1 + (me.hp >= 60 ? 1 : 0) + (stats.t <= (G.par || 180) ? 1 : 0); }
  let gold = 0;
  if (won && G.mode === 'campaign') { gold = 15 + stars * 10 + (save.stars[G.id] ? 0 : 25); save.gold += gold; save.stars[G.id] = Math.max(save.stars[G.id] || 0, stars); persist(); }
  const mm = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const next = G.mode === 'campaign' && won && LEVELS.find((l) => l.id === G.id + 1);
  $('result').innerHTML = `<div class="sheet ${won ? 'won' : 'lost'}">
    <h1>${two ? (winner < 0 ? 'Blue wins!' : 'Red wins!') : won ? 'Victory!' : 'Your king has fallen'}</h1>
    <div class="stars">${two ? '<span class="on">♚</span>' : won ? [0, 1, 2].map((i) => `<span class="${i < stars ? 'on' : ''}" style="animation-delay:${0.4 + i * 0.35}s">★</span>`).join('') : '<span class="skull">♚</span>'}</div>
    <p>${two ? 'Long live the king. The other one, that is.' : won ? (G.mode === 'campaign' && !next ? 'The gorge is yours. Every rival king has fallen.' : 'The red king is no more.') : 'The red banner flies over the gorge. Try a different angle.'}</p>
    <table><tr><td>Time</td><td>${mm(stats.t)}${won && G.par ? ` <small>(par ${mm(G.par)})</small>` : ''}</td></tr>
    ${gold ? `<tr><td>Gold won</td><td><b style="color:#a86a00">+${gold}</b> <small>(spend it in the armoury)</small></td></tr>` : ''}<tr><td>Shots fired</td><td>${stats.shots}</td></tr><tr><td>Hits on the king</td><td>${stats.hits}</td></tr>
    <tr><td>${two ? 'Winning king' : 'Your king'}</td><td>${Math.ceil(me.hp)} / ${me.maxHp}</td></tr></table>
    <div class="row">${next ? '<button class="big" data-a="next">Next level</button>' : ''}<button data-a="retry">${won ? 'Play again' : 'Try again'}</button><button data-a="menu">Menu</button></div></div>`;
  sfx(won ? 'win' : 'lose'); if (won) { sfx('cheer'); for (let i = 0; i < stars; i++) setTimeout(() => sfx('star', { rate: 1 + i * 0.18 }), 500 + i * 350); }
  music('menu');
  ui();
}
function toMenu(screen = 'menu') { attract(); show(screen); music('menu'); }
let screen = 'menu';
function show(s) { screen = s; ui(); }
function ui() {
  const playing = G.mode !== 'attract';
  for (const id of ['menu', 'levels', 'skirmish', 'howto']) $(id).classList.toggle('hide', playing || screen !== id);
  $('result').classList.toggle('hide', phase !== 'result');
  $('pause').classList.toggle('hide', !paused);
  $('hud').classList.toggle('hide', !playing || G.mode === 'sandbox');
  $('tools').classList.toggle('hide', !playing);
  ammoUi();
  $('sandbox').classList.toggle('hide', G.mode !== 'sandbox');
  if (!playing || phase === 'result') $('hint').classList.remove('on');
  $('lvl').textContent = G.mode === 'campaign' ? `${G.id}. ${G.name}` : G.name || '';
  $('foe').textContent = G.ai && G.mode !== 'versus' ? `Red King · ${AI_LEVELS[G.ai].name}` : 'Red King';
  $('you').textContent = G.mode === 'versus' ? 'Blue King' : 'Your King';
  $('mute').innerHTML = (isMuted() ? 'Sound off' : 'Sound on') + ' <kbd>M</kbd>';
  $('tune').innerHTML = (isMusicOn() ? 'Music on' : 'Music off') + ' <kbd>N</kbd>';
  for (const el of document.querySelectorAll('.mtune')) el.textContent = isMusicOn() ? 'Music: on' : 'Music: off';
}
function buildMenus() {
  const total = LEVELS.reduce((n, l) => n + (save.stars[l.id] || 0), 0);
  $('levelgrid').innerHTML = LEVELS.map((l) => {
    const open = l.id === 1 || save.stars[l.id - 1] > 0, st = save.stars[l.id] || 0;
    return `<button class="lv ${open ? '' : 'locked'} sky-${l.sky}" data-level="${l.id}" ${open ? '' : 'disabled'}><b>${l.id}</b><span>${l.name}</span><i>${open ? l.blurb : 'Win the level before to unlock'}</i><u>${'★'.repeat(st)}<s>${'★'.repeat(3 - st)}</s></u><em>${[l.wind && 'wind', l.pillar && 'spire', l.noArc && 'fog', l.kegEvery && 'kegs'].filter(Boolean).join(' · ')}</em></button>`;
  }).join('');
  $('total').textContent = `${total} / ${LEVELS.length * 3} stars`;
  $('armoury').innerHTML = `<span class="gold">Armoury &middot; <b>${save.gold}</b> gold</span>` + Object.keys(UPS).map((k) => { const t = save.up[k], c = UP_COST[t]; return `<button data-up="${k}" ${t >= 3 || save.gold < c ? 'disabled' : ''} title="${UPS[k][1]}"><b>${UPS[k][0]}</b> ${'\u25cf'.repeat(t)}${'\u25cb'.repeat(3 - t)}<i>${UPS[k][1]}</i><u>${t >= 3 ? 'max' : c + ' gold'}</u></button>`; }).join('');
}
const SK = { ai: 'medium', sky: 'any', fort: 'any', mine: 'hut', gap: 'any', kegs: '1' };
let hintTimer = 0;
function hint(html, secs = 0) { const h = $('hint'); h.innerHTML = html; h.classList.add('on'); hintTimer = secs; }
let bannerT = 0;
function banner(html, ms = 1600) { const b = $('banner'); b.innerHTML = html; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('on'), ms); }

document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  initAudio(); sfx('click');
  const a = b.dataset.a;
  if (b.dataset.level) { const l = LEVELS.find((x) => x.id === +b.dataset.level); music('battle'); start({ ...l, mode: 'campaign' }); }
  else if (b.dataset.sk) { const [k, v] = b.dataset.sk.split(':'); SK[k] = v; for (const x of document.querySelectorAll(`[data-sk^="${k}:"]`)) x.classList.toggle('on', x === b); }
  else if (a === 'fight' || a === 'versus') {
    const two = a === 'versus', skies = Object.keys(SKIES).filter((k) => k !== 'fog'), any = (v, list) => (v === 'any' ? list[Math.floor(rnd(list.length))] : v);
    music('battle');
    start({ mode: two ? 'versus' : 'skirmish', name: two ? 'Blue against Red' : `Skirmish vs ${AI_LEVELS[SK.ai].name}`, blurb: two ? `Share the mouse: ${TURN} seconds a turn.` : 'One gorge, two kings.', gap: +any(SK.gap, [12, 15, 18]), sky: any(SK.sky, skies), fort: two ? 'keep' : any(SK.fort, FORTS), mine: two ? 'keep' : SK.mine, ai: SK.ai, aiDelay: 6, kegs: +SK.kegs, par: 180 });
  }
  else if (b.dataset.k) { const s = cam.x < 0 ? -1 : 1, [x0, x1] = sim.townRange(s); sim.spawn(b.dataset.k, clamp(cam.x + rnd(2, -2), x0 + 2, x1 - 2), 5 + rnd(2)); }
  else if (a === 'campaign') { buildMenus(); show('levels'); }
  else if (a === 'skirmish' || a === 'howto' || a === 'back') show(a === 'back' ? 'menu' : a);
  else if (a === 'sandbox') { music('battle'); start({ mode: 'sandbox', name: 'Sandbox', gap: 14, sky: 'day', kegs: 2 }); }
  else if (a === 'next') { music('battle'); start({ ...LEVELS.find((l) => l.id === G.id + 1), mode: 'campaign' }); }
  else if (a === 'retry') { music('battle'); start({ ...G }); }
  else if (a === 'menu') toMenu();
  else if (a === 'pause' || a === 'resume') togglePause();
  else if (a === 'fit') fit();
  else if (a === 'mute') { setMuted(!isMuted()); ui(); }
  else if (a === 'tune') { setMusicOn(!isMusicOn()); ui(); }
});
document.addEventListener('pointerover', (e) => { if (e.target.closest && e.target.closest('button')) sfx('hover'); });
function togglePause() { if (G.mode === 'attract' || phase === 'result') return; paused = !paused; ui(); }

// ---------- input ----------
// What the cursor would pick up: the object under it, or failing that the nearest loose one close by.
function under(p, side, king) {
  const hit = sim.pick(p.x, p.y);
  const ok = (o) => !o.pinned && !o.gone && !sim.held(o) && Math.abs(o.x) > gap / 2 && (!side || Math.sign(o.x) === side) && (king || o.kind !== 'king');
  if (hit && ok(hit.obj)) return hit.obj;
  let best = null, bd = 0.75;
  for (const o of sim.objects) { if (!ok(o)) continue; const d = Math.hypot(o.x - p.x, o.y - p.y) - (o.k.r || Math.min(o.k.hx, o.k.hy)); if (d < bd) { bd = d; best = o; } }
  return best;
}
let hover = null;
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  initAudio();
  if (phase === 'replay') { scene = null; finish(); return; }
  if (G.mode === 'attract' || paused) return;
  canvas.setPointerCapture(e.pointerId);
  mouse.x = e.clientX; mouse.y = e.clientY;
  const p = toWorld(e.clientX, e.clientY);
  const sandbox = G.mode === 'sandbox';
  if (e.button === 0 && phase === 'play' && !sandbox) { // the player's hand outranks the squire's: take what he is carrying
    const sq = sim.hands[ME * 2];
    if (sq && Math.hypot(sq.obj.x - p.x, sq.obj.y - p.y) < (sq.obj.k.r || 0.5) + 0.5) { sim.release(ME * 2); const g = gunners.find((q) => q.assist && q.side === ME); if (g) g.go('check', 2.5); }
  }
  const o = e.button === 0 && phase === 'play' && under(p, sandbox ? 0 : ME, sandbox);
  if (o && (sim.grab(p.x, p.y, sandbox ? 0 : ME, sandbox) || sim.grabObj(o))) { mouse.mode = 'obj'; mouse.side = sandbox ? Math.sign(p.x) : ME; canvas.style.cursor = 'grabbing'; sfx('grab'); }
  else if (e.button === 0 && phase === 'play' && !sandbox && sim.trick(ME)) mouse.mode = null;
  else if (shot && view.z < fitZ() * 1.2) { shot = null; mouse.mode = null; } // a click during the shot camera hands the view back at once
  else mouse.mode = 'pan';
});
canvas.addEventListener('pointermove', (e) => {
  if (mouse.mode === 'pan') { view.x -= (e.clientX - mouse.x) / cam.z; view.y += (e.clientY - mouse.y) / cam.z; cam.x = view.x; cam.y = view.y; shot = null; }
  mouse.x = e.clientX; mouse.y = e.clientY;
  hover = !mouse.mode && sim && phase === 'play' && G.mode !== 'attract' ? under(toWorld(mouse.x, mouse.y), G.mode === 'sandbox' ? 0 : ME, G.mode === 'sandbox') : null;
  if (!mouse.mode) canvas.style.cursor = hover ? 'grab' : 'default';
});
const endDrag = () => {
  if (mouse.mode === 'obj' && sim) { sim.release(mouse.side); sfx('drop'); }
  mouse.mode = null; canvas.style.cursor = 'default';
};
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (G.mode === 'attract') return;
  const before = toWorld(e.clientX, e.clientY, view);
  view.z = clamp(view.z * Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0016)), fitZ() * 0.7, 90);
  view.x = before.x - (e.clientX - W / 2) / view.z; view.y = before.y - (H / 2 - e.clientY) / view.z;
  shot = null;
}, { passive: false });
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'q' || k === 'a') mouse.spin = 1;
  if (k === 'e' || k === 'd') mouse.spin = -1;
  if (k === 'f') fit();
  if (k === ' ' && phase === 'play' && sim && G.mode !== 'attract' && G.mode !== 'sandbox') { e.preventDefault(); sim.trick(ME); }
  if ('123456'.includes(k) && k) pickAmmo(['stone', 'triple', 'keg', 'fire', 'anvil', 'bell'][+k - 1]);
  if (k === 'escape' && G.mode === 'attract' && screen !== 'menu') { show('menu'); return; }
  if (k === 'p' || k === 'escape') togglePause();
  if (k === 'm') { setMuted(!isMuted()); ui(); }
  if (k === 'n') { setMusicOn(!isMusicOn()); ui(); }
});
addEventListener('keyup', (e) => { if ('qead'.includes(e.key.toLowerCase())) mouse.spin = 0; });
addEventListener('resize', () => { resize(); fit(); });
addEventListener('blur', () => { if (G.mode !== 'attract' && phase === 'play' && G.mode !== 'sandbox' && !paused) togglePause(); });

// ---------- ammunition: what the squire's rock turns into once it lies in the cradle ----------
const SHOTS = { stone: 'rock', triple: 'rock', keg: 'keg', fire: 'firepot', anvil: 'anvil', bell: 'bell' };
let ammo = {}, ammoT = 0;
function pickAmmo(t) {
  const a = ammo[ME];
  if (!a || (phase !== 'play' && phase !== 'intro') || (t !== 'stone' && a.n[t] <= 0)) return;
  a.sel = t; sfx('grab'); ammoUi();
}
function ammoUi() {
  const a = ammo[ME];
  $('ammo').classList.toggle('hide', !a || G.mode === 'attract' || G.mode === 'sandbox' || phase === 'result' || phase === 'menu');
  if (!a) return;
  for (const b of document.querySelectorAll('[data-ammo]')) {
    const t = b.dataset.ammo;
    b.classList.toggle('on', a.sel === t); b.disabled = t !== 'stone' && a.n[t] <= 0;
    b.querySelector('u').textContent = t === 'stone' ? '\u221e' : '\u00d7' + a.n[t];
  }
}
function tendCradle() {
  const a = ammo[ME];
  if (!a || phase !== 'play') return;
  const L = sim.loaded(ME), sp = sim.leverSpots(ME);
  if (!L.length || !sp || Math.abs(sp.arm.body.angvel()) > 0.3 || L.some((o) => Math.hypot(o.vx, o.vy) > 0.4)) return;
  if (L.some((o) => !o.byAmmo && o.kind !== 'rock')) return; // something the player put there by hand
  const want = a.sel !== 'stone' && a.n[a.sel] > 0 ? a.sel : 'stone';
  let base = L[0];
  if ((base.byAmmo || 'stone') === want) return;
  if (base.kind !== SHOTS[want]) base = sim.swap(base, SHOTS[want]);
  base.byAmmo = want === 'stone' ? null : want;
  fx('poof', base.x, base.y); sfx('supply', { pan: pan(base.x), power: 0.5 });
}

// ---------- the supply balloon: shoot it down for a gift ----------
const GIFTS = { ammo: '#e9b730', heal: '#58b368', rain: '#c9453c' };
let balloon = null, balloonT = 16, balloonN = 0;
function updateBalloon(dt) {
  if (G.mode === 'attract' || G.mode === 'sandbox' || G.tutorial) return;
  if (!balloon) {
    if ((balloonT -= dt) > 0) return;
    const kind = ['ammo', 'rain', 'heal'][balloonN++ % 3];
    balloon = { kind, x: -ME * (gap / 2 + 4.5), y: 7.5 + rnd(3.5), dir: ME, t: 0 }; 
    if (!stats.balloon) hint('A <b>supply balloon</b> is drifting over the gorge. Shoot it down for a gift!', 7);
    stats.balloon = 1;
    return;
  }
  const b = balloon; b.t += dt; b.x += b.dir * 0.75 * dt; b.bob = Math.sin(b.t * 1.4) * 0.35;
  for (const o of sim.objects) {
    if (!o.shot && !o.flying) continue;
    if (Math.hypot(o.x - b.x, o.y - (b.y + b.bob + 0.9)) > 1.5) continue;
    const side = o.from || ME; popBalloon(side); return;
  }
  if (Math.abs(b.x) > gap / 2 + 6) { balloon = null; balloonT = 14 + rnd(8); }
}
function popBalloon(side) {
  const b = balloon, y = b.y + b.bob + 1.2; balloon = null; balloonT = 16 + rnd(8);
  burst(b.x, y, 26, 'star', 7); fx('poof', b.x, y); fx('dust', b.x, y, 6); sfx('cheer', { power: 0.6 }); sfx('supply', { power: 1 }); shake = Math.max(shake, 0.25);
  stirFolk('cheer', side);
  const mine = side === ME || G.mode === 'versus';
  if (b.kind === 'ammo') {
    const a = ammo[side]; if (a) { for (const t in a.n) a.n[t]++; ammoUi(); }
    float(mine ? '+1 of every special shot!' : 'They got the supplies!', b.x, y + 1, '#ffe08a', 1.3);
  } else if (b.kind === 'heal') {
    const k = sim.kings[side]; if (k && !k.dead) k.hp = Math.min(k.maxHp, k.hp + 30);
    float(mine ? '+30 health!' : 'Their king feels better', b.x, y + 1, '#9be8a8', 1.3);
  } else {
    const k = sim.kings[-side]; // a rain of stones on the other king
    float(mine ? 'STONE RAIN!' : 'Stone rain on YOU!', b.x, y + 1, '#ff9a8a', 1.5); banner(mine ? 'Stone rain!' : 'Take cover!', 1300);
    if (k && !k.gone) for (let i = 0; i < 7; i++) {
      const o = sim.spawn('rock', k.x + rnd(4, -4), 17 + i * 2.2 + rnd(1));
      o.body.setLinvel({ x: rnd(1.5, -1.5), y: -13 }, true); o.flying = o.shot = true; o.from = side; o.weak = true;
    }
  }
}
function drawBalloon() {
  const b = balloon; if (!b) return;
  const x = b.x, y = b.y + (b.bob || 0), c = GIFTS[b.kind], sw = Math.sin(b.t * 1.1) * 0.08;
  ctx.strokeStyle = 'rgba(40,30,20,.8)'; ctx.lineWidth = 0.035;
  ctx.beginPath(); ctx.moveTo(x - 0.28, y + 0.25); ctx.lineTo(x - 0.62 + sw, y + 1.25); ctx.moveTo(x + 0.28, y + 0.25); ctx.lineTo(x + 0.62 + sw, y + 1.25); ctx.stroke();
  ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x + sw, y + 1.95, 1.0, 1.15, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.beginPath(); ctx.ellipse(x + sw, y + 1.95, 0.42, 1.15, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.ellipse(x + sw - 0.4, y + 2.4, 0.2, 0.34, -0.5, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(x + sw, y + 1.5, 1.0, 0.72, 0, Math.PI, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = 0.05; ctx.beginPath(); ctx.ellipse(x + sw, y + 1.95, 1.0, 1.15, 0, 0, 7); ctx.stroke();
  ctx.fillStyle = '#b98345'; ctx.fillRect(x - 0.36, y - 0.3, 0.72, 0.58); ctx.strokeRect(x - 0.36, y - 0.3, 0.72, 0.58); // the crate
  ctx.fillStyle = b.kind === 'heal' ? '#e8fff0' : b.kind === 'rain' ? '#5b5b62' : '#ffe08a';
  if (b.kind === 'heal') { ctx.fillRect(x - 0.07, y - 0.2, 0.14, 0.4); ctx.fillRect(x - 0.2, y - 0.07, 0.4, 0.14); }
  else { ctx.beginPath(); ctx.arc(x, y, 0.16, 0, 7); ctx.fill(); }
}

// ---------- rules that live outside the physics ----------
function supply(dt) {
  for (const s of [-1, 1]) {
    supplyT[s] -= dt;
    if (supplyT[s] > 0) continue;
    supplyT[s] = 7;
    const mine = (k) => sim.objects.filter((o) => o.kind === k && Math.sign(o.x) === s && Math.abs(o.x) > gap / 2).length;
    const at = (d) => s * (gap / 2 + d);
    let o = null;
    if (mine('boulder') < 2) o = sim.spawn('boulder', at(11.6 + rnd(1.4)), 1.3);
    else if (mine('rock') < 5) o = sim.spawn('rock', at(8.3 + rnd(2)), 1.5);
    else if (mine('block') + mine('halfblock') / 2 < (blocks0[s] || 0) - 1 && mine('block') < 14) o = sim.spawn('block', at(13.2 + rnd(0.6)), 1.2 + rnd(1)); // masonry to rebuild with
    if (o) { fx('poof', o.x, o.y); if (s === ME) sfx('supply', { pan: pan(o.x), power: 0.4 }); }
  }
  ammoT -= dt;
  if (ammoT <= 0) { // the odd special shot arrives with the supplies
    ammoT = 22;
    for (const s in ammo) { const n = ammo[s].n, t = ['triple', 'keg', 'fire', 'anvil', 'bell'].sort((x, y) => n[x] - n[y] + Math.random() - 0.5)[0]; if (n[t] < 4) { n[t]++; if (+s === ME) { ammoUi(); const L = sim.lever[ME]; if (L) float('+1 ' + { triple: 'Scatter', keg: 'Powder keg', fire: 'Fire pot', anvil: 'Anvil', bell: 'Bell' }[t], L.px, 3.2, '#ffe08a', 0.9); sfx('supply', { power: 0.5 }); } } }
  }
  if (G.kegs) {
    supplyT.keg -= dt;
    if (supplyT.keg <= 0) {
      supplyT.keg = G.kegEvery || 30;
      for (const s of [-1, 1]) if (!sim.objects.some((o) => o.kind === 'keg' && Math.sign(o.x) === s)) { const o = sim.spawn('keg', s * (gap / 2 + 10.3 + rnd(1.2)), 0.9); fx('poof', o.x, o.y); }
    }
  }
}

const TUT = [
  ['Your catapult is loaded. Pick up a <b>boulder</b>, lift it high above the <b>short end</b> of the arm (nearest the gorge).', () => aim && hold()],
  ['The dotted arc shows where the shot lands. <b>Higher drop, longer shot.</b> Let go!', () => stats.shots > 0],
  ['Your <b>squire</b> lifts the boulder off and reloads the cradle with a rock. Then it is your turn again: one drag per shot.', () => sim.loaded(ME).length > 0 && tutT > 2],
  ['While your shot is in the air, <b>click</b> (or press Space) to <b>slam</b> it straight down on their heads.', () => tutT > 8],
  ['Bottom right: choose your shot (keys 1-6). <b>Fire</b> burns roofs and kings, the <b>anvil</b> hits hardest, the <b>bell</b> stuns their gunner.', () => tutT > 8],
  ['Smash the hut and hit the red king. He keeps <b>powder kegs</b> on his roof and by his wall: a hit there goes off with a bang.', () => tutT > 9],
];
function tutorial(dt) {
  if (tut < 0 || phase !== 'play') return;
  tutT += dt;
  if (tut >= TUT.length) { $('hint').classList.remove('on'); tut = -1; return; }
  if ($('hint').dataset.t !== 't' + tut) { hint(TUT[tut][0]); $('hint').dataset.t = 't' + tut; }
  if (TUT[tut][1]()) { tut++; tutT = 0; sfx('supply', { power: 0.3 }); }
}

function updateAim() {
  const h = hold();
  if (!h || h.obj.mass < 90 || h.obj.y < 1.6 || phase !== 'play') { if (aimGhost) aimGhost.cancel(); aimGhost = null; aim = null; return; }
  if (!aimGhost) aimGhost = sim.ghost(mouse.side || ME);
  if (aimGhost.step(220)) { aim = aimGhost.result; aimGhost = null; }
}

// ---------- scenery and objects (from the physics spike) ----------
function ridge(x) { return 0.55 * (1 - Math.abs(Math.sin(x * 0.045 + 1.3))) + 0.3 * (1 - Math.abs(Math.sin(x * 0.11 + 4))) + 0.15 * Math.sin(x * 0.37); }
const mixCache = {};
function mix(c1, c2, k) { // blend two #rrggbb colours
  const key = c1 + c2 + k; if (mixCache[key]) return mixCache[key];
  const p = (c, i) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
  return (mixCache[key] = `rgb(${[0, 1, 2].map((i) => Math.round(p(c1, i) + (p(c2, i) - p(c1, i)) * k)).join(',')})`);
}
function drawCastle(s) { // a distant keep, painted in the colours of the hills so it sits in the haze
  const t = TEAM[s], cx = s * (gap / 2 + TOWN_W * 0.6) + (cam.x - s * (gap / 2 + TOWN_W * 0.6)) * 0.12;
  ctx.save(); ctx.translate(cx, 0); ctx.scale(CASTLE, CASTLE);
  const base = P.hills[2], wall = mix(base, P.sky[2], 0.16), shade = mix(base, '#10141f', 0.14), lit = mix(base, P.sky[3], 0.42);
  const sunSide = P.sun ? (P.sun[0] > 0.5 ? 1 : -1) : P.moon ? 1 : 0;
  const cren = (x0, x1, y, w = 1, h = 0.9) => { for (let x = x0; x < x1 - 0.01; x += w * 2) ctx.fillRect(x, y, w, h); };
  ctx.fillStyle = shade; ctx.fillRect(-13, 0, 26, 7.5); cren(-13, 13, 7.5);
  ctx.fillStyle = 'rgba(0,0,0,.07)'; for (let y = 1.2; y < 7.4; y += 1.25) ctx.fillRect(-13, y, 26, 0.08); // courses of stone
  ctx.fillStyle = wall; ctx.fillRect(-4.5, 0, 9, 17); cren(-4.5, 4.5, 17);
  ctx.fillStyle = shade; ctx.fillRect(-4.5, 16.2, 9, 0.35);
  if (sunSide) { ctx.fillStyle = lit; ctx.fillRect(sunSide > 0 ? 3.7 : -4.5, 0, 0.8, 17); }
  for (const tx of [-13, 11]) {
    ctx.fillStyle = wall; ctx.fillRect(tx - 1, 0, 4, 12.5);
    ctx.fillStyle = shade; ctx.fillRect(tx - 1.3, 11.6, 4.6, 0.9);
    if (sunSide) { ctx.fillStyle = lit; ctx.fillRect(sunSide > 0 ? tx + 2.4 : tx - 1, 0, 0.6, 11.6); }
    ctx.fillStyle = mix(t.main, base, 0.5); ctx.beginPath(); ctx.moveTo(tx - 1.7, 12.5); ctx.lineTo(tx + 3.7, 12.5); ctx.lineTo(tx + 1, 17.5); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.16)'; ctx.beginPath(); ctx.moveTo(tx + 1, 12.5); ctx.lineTo(sunSide > 0 ? tx - 1.7 : tx + 3.7, 12.5); ctx.lineTo(tx + 1, 17.5); ctx.fill();
  }
  ctx.fillStyle = mix(base, '#0a0d16', 0.45);
  for (const [wx, wy] of [[-0.4, 12], [-2.6, 8.5], [1.8, 8.5], [-12.4, 8.5], [11.6, 8.5], [-8, 3.5], [6.5, 3.5]]) { ctx.fillRect(wx, wy, 0.8, 1.8); ctx.beginPath(); ctx.arc(wx + 0.4, wy + 1.8, 0.4, 0, Math.PI); ctx.fill(); }
  ctx.beginPath(); ctx.arc(0, 2.2, 1.7, 0, Math.PI); ctx.fillRect(-1.7, 0, 3.4, 2.2); ctx.fill();
  const hz = ctx.createLinearGradient(0, 0, 0, 11); // ground haze swallows the foot of the walls
  const hc = P.sky[3].startsWith('#') ? [1, 3, 5].map((i) => parseInt(P.sky[3].slice(i, i + 2), 16)).join(',') : '255,255,255';
  hz.addColorStop(0, `rgba(${hc},.78)`); hz.addColorStop(0.55, `rgba(${hc},.3)`); hz.addColorStop(1, `rgba(${hc},0)`);
  ctx.fillStyle = hz; ctx.fillRect(-14.5, 0, 29, 11);
  ctx.strokeStyle = shade; ctx.lineWidth = 0.15; ctx.beginPath(); ctx.moveTo(0, 17.9); ctx.lineTo(0, 23); ctx.stroke();
  ctx.fillStyle = mix(t.main, base, 0.25); ctx.beginPath();
  const fl = Math.sin(now * 3 + s) * 0.3;
  ctx.moveTo(0, 23); ctx.quadraticCurveTo(1.5, 23.4 + fl, 3.2, 22.4 + fl); ctx.quadraticCurveTo(1.5, 22 - fl, 0, 21); ctx.fill();
  ctx.restore();
}

function drawPillar() { // the rock spire in the gorge
  const h = G.pillar; if (!h) return;
  const w = 1.1, bottom = -60;
  let gr = ctx.createLinearGradient(-w, 0, w, 0); gr.addColorStop(0, '#8d7a62'); gr.addColorStop(0.45, '#a8947a'); gr.addColorStop(1, '#5d5044');
  ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(-w - 0.5, bottom);
  for (let y = bottom; y <= h; y += 1.5) ctx.lineTo(-w - 0.12 - hash(y * 3.1) * 0.3 - Math.max(0, -y) * 0.012, y);
  ctx.lineTo(-w * 0.85, h); ctx.lineTo(w * 0.85, h);
  for (let y = h; y >= bottom; y -= 1.5) ctx.lineTo(w + 0.12 + hash(y * 1.7 + 9) * 0.3 + Math.max(0, -y) * 0.012, y);
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,22,14,.3)'; ctx.lineWidth = 0.08;
  for (let i = 0; i < 14; i++) { const y = h - 1 - i * 2.1 - hash(i) * 0.8, x = (hash(i + 4) - 0.5) * 1.4; ctx.beginPath(); ctx.moveTo(x - 0.5, y); ctx.lineTo(x + 0.1, y - 0.5); ctx.lineTo(x + 0.6, y - 0.3); ctx.stroke(); }
  gr = ctx.createLinearGradient(0, -14, 0, 0); gr.addColorStop(0, 'rgba(20,24,30,.55)'); gr.addColorStop(1, 'rgba(20,24,30,0)'); ctx.fillStyle = gr; ctx.fillRect(-w - 1, -30, w * 2 + 2, 30);
  ctx.fillStyle = P.snow ? '#f4f8fc' : '#6fa046'; ctx.beginPath(); ctx.moveTo(-w * 0.95, h - 0.12); ctx.quadraticCurveTo(0, h + 0.42, w * 0.95, h - 0.12); ctx.lineTo(w * 0.85, h - 0.3); ctx.lineTo(-w * 0.85, h - 0.3); ctx.fill();
  ctx.fillStyle = '#5b4630'; ctx.fillRect(0.25, h + 0.1, 0.1, 0.9); // a lone crooked pine
  ctx.fillStyle = P.snow ? '#7f9a8c' : '#3f6b3a'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(0.3 - 0.55 + i * 0.1, h + 0.7 + i * 0.45); ctx.lineTo(0.3 + Math.sin(now * 0.9) * 0.05, h + 1.45 + i * 0.45); ctx.lineTo(0.3 + 0.55 - i * 0.1, h + 0.7 + i * 0.45); ctx.fill(); }
}
function drawTerrain() {
  const g = gap / 2, bottom = -GORGE_DEPTH - 5;
  let gr = ctx.createLinearGradient(0, 0, 0, -GORGE_DEPTH);
  gr.addColorStop(0, 'rgba(70,62,66,0)'); gr.addColorStop(0.06, 'rgba(70,62,66,.92)'); gr.addColorStop(0.3, '#3a3238'); gr.addColorStop(1, '#17141c');
  ctx.fillStyle = gr; ctx.fillRect(-g, bottom, gap, -bottom);
  const ry = -GORGE_DEPTH + 2; // river
  gr = ctx.createLinearGradient(0, ry, 0, bottom); gr.addColorStop(0, '#5aa2c8'); gr.addColorStop(1, '#234a66');
  ctx.fillStyle = gr; ctx.fillRect(-g, bottom, gap, ry - bottom);
  ctx.strokeStyle = 'rgba(220,240,250,.5)'; ctx.lineWidth = 0.12;
  for (let i = 0; i < gap / 2.5; i++) {
    const x = -g + ((i * 2.5 + now * (1.5 + hash(i) * 1.5)) % gap), y = ry - 0.3 - hash(i + 20) * 3;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 0.5, y + 0.2, x + 1, y); ctx.stroke();
  }
  gr = ctx.createLinearGradient(0, ry + 9, 0, ry); gr.addColorStop(0, 'rgba(230,240,245,0)'); gr.addColorStop(1, 'rgba(230,240,245,.45)');
  ctx.fillStyle = gr; ctx.fillRect(-g, ry, gap, 9);

  for (const s of [-1, 1]) {
    const x0 = s * g, x1 = s * (g + TOWN_W), far = s * (g + TOWN_W + 400);
    // mountain wall behind the town
    gr = ctx.createLinearGradient(0, WALL_H, 0, 0); gr.addColorStop(0, '#8e8f93'); gr.addColorStop(1, '#5d564d');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(x1, bottom);
    for (let y = 0; y <= WALL_H + 60; y += 3) ctx.lineTo(x1 + s * (hash(y + s * 5) * 1.6 + Math.max(0, y - WALL_H * 0.7) * 0.5), y);
    ctx.lineTo(far, WALL_H + 60); ctx.lineTo(far, bottom); ctx.fill();
    ctx.strokeStyle = 'rgba(30,25,20,.25)'; ctx.lineWidth = 0.12;
    for (let i = 0; i < 26; i++) {
      const y = 2 + hash(i * 3 + s) * (WALL_H - 4), x = x1 + s * (2 + hash(i + 40) * 3);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + s * (3 + hash(i) * 8), y + (hash(i + 7) - 0.3) * 3); ctx.stroke();
    }
    // plateau rock
    gr = ctx.createLinearGradient(0, 0, 0, bottom); gr.addColorStop(0, '#96805f'); gr.addColorStop(0.3, '#6e5c46'); gr.addColorStop(1, '#2f2823');
    ctx.fillStyle = gr; ctx.fillRect(Math.min(x0, far), bottom, Math.abs(far - x0), -bottom);
    ctx.strokeStyle = 'rgba(25,18,12,.22)'; ctx.lineWidth = 0.14;
    for (let i = 1; i < 15; i++) {
      const y = -i * 3.1 - hash(i + s * 9) * 1.2;
      ctx.beginPath(); ctx.moveTo(x0, y);
      for (let d = 4; d <= TOWN_W + 12; d += 4) ctx.lineTo(x0 + s * d, y + (hash(i * 13 + d) - 0.5) * 1.1);
      ctx.stroke();
    }
    gr = ctx.createLinearGradient(x0, 0, x0 + s * 5, 0); gr.addColorStop(0, 'rgba(20,14,10,.45)'); gr.addColorStop(1, 'rgba(20,14,10,0)');
    ctx.fillStyle = gr; ctx.fillRect(Math.min(x0, x0 + s * 5), bottom, 5, -bottom);
    // soil and grass
    const gx = Math.min(x0, x1 + s * 4), gw = TOWN_W + 4;
    ctx.fillStyle = '#5b4630'; ctx.fillRect(gx, -0.9, gw, 0.9);
    ctx.fillStyle = '#6fa046'; ctx.fillRect(gx, -0.38, gw, 0.38);
    ctx.fillStyle = '#8cbd58'; ctx.fillRect(gx, -0.1, gw, 0.1);
    ctx.fillStyle = '#6fa046';
    for (let i = 0; i < TOWN_W * 1.6; i++) {
      const x = x0 + s * (0.2 + (i / 1.6) + hash(i + s) * 0.4), h = 0.1 + hash(i * 3) * 0.16;
      ctx.beginPath(); ctx.moveTo(x - 0.07, 0); ctx.lineTo(x + hash(i) * 0.1 - 0.05, h); ctx.lineTo(x + 0.07, 0); ctx.fill();
    }
  }
}

// ---------- objects (drawn in local metres, y pointing down) ----------
const OUT = '#3a2a1c';
function stoneFill(a, b, y0, y1) { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; }
function drawWood(hx, hy, seed, lips) {
  if (lips) for (const sx of [-1, 1]) {
    ctx.fillStyle = '#8a5a2c'; ctx.fillRect(sx * (hx - 0.06) - 0.06, -hy - 0.24, 0.12, 0.26);
    ctx.strokeRect(sx * (hx - 0.06) - 0.06, -hy - 0.24, 0.12, 0.26);
  }
  ctx.fillStyle = stoneFill('#e0b072', '#a8713a', -hy, hy);
  ctx.fillRect(-hx, -hy, hx * 2, hy * 2);
  ctx.save(); ctx.strokeStyle = 'rgba(92,56,24,.4)'; ctx.lineWidth = 0.018;
  for (let i = 0; i < 3; i++) {
    const y = -hy + ((i + 1) * hy * 2) / 4, w = (hash(seed + i) - 0.5) * hy * 0.5;
    ctx.beginPath(); ctx.moveTo(-hx + 0.08, y); ctx.bezierCurveTo(-hx / 3, y + w, hx / 3, y - w, hx - 0.08, y); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(80,45,18,.4)';
  if (hx > 0.6) { ctx.beginPath(); ctx.ellipse((hash(seed + 5) - 0.5) * hx * 1.2, 0, 0.09, hy * 0.45, 0, 0, 7); ctx.fill(); }
  ctx.fillRect(-hx, -hy, 0.06, hy * 2); ctx.fillRect(hx - 0.06, -hy, 0.06, hy * 2);
  ctx.fillStyle = 'rgba(255,240,200,.35)'; ctx.fillRect(-hx, -hy, hx * 2, hy * 0.35);
  ctx.restore();
  ctx.strokeRect(-hx, -hy, hx * 2, hy * 2);
  if (lips) { ctx.fillStyle = '#4b4b52'; for (const sx of [-1, 1]) ctx.fillRect(sx * (hx - 0.3) - 0.04, -hy, 0.08, hy * 2); }
}
function speckle(seed, n, rx, ry) {
  for (let i = 0; i < n; i++) {
    const a = hash(seed + i) * 7, d = Math.sqrt(hash(seed + i * 3 + 1));
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,.22)' : 'rgba(40,36,30,.25)';
    ctx.beginPath(); ctx.arc(Math.cos(a) * d * rx * 0.8, Math.sin(a) * d * ry * 0.8, 0.02 + hash(seed + i * 5) * 0.03, 0, 7); ctx.fill();
  }
}
function drawBlock(hx, hy, seed, side = 0) { // each town quarries its own stone
  ctx.fillStyle = side < 0 ? stoneFill('#ccd6e4', '#7d899c', -hy, hy) : side > 0 ? stoneFill('#e6cfb4', '#a17f66', -hy, hy) : stoneFill('#cfccc0', '#8d8a80', -hy, hy);
  ctx.fillRect(-hx, -hy, hx * 2, hy * 2);
  speckle(seed, 9, hx, hy);
  ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(-hx, -hy, hx * 2, 0.06); ctx.fillRect(-hx, -hy, 0.06, hy * 2);
  ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(-hx, hy - 0.07, hx * 2, 0.07); ctx.fillRect(hx - 0.07, -hy, 0.07, hy * 2);
  ctx.save(); ctx.strokeStyle = 'rgba(40,36,30,.4)'; ctx.lineWidth = 0.02;
  const cx = (hash(seed) - 0.5) * hx;
  ctx.beginPath(); ctx.moveTo(cx, -hy); ctx.lineTo(cx + 0.08, -hy * 0.3); ctx.lineTo(cx - 0.04, hy * 0.2); ctx.stroke(); ctx.restore();
  ctx.strokeRect(-hx, -hy, hx * 2, hy * 2);
}
function roundStone(r) { const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.05, 0, 0, r * 1.05); g.addColorStop(0, '#d2cfc4'); g.addColorStop(0.6, '#98958b'); g.addColorStop(1, '#625f58'); return g; }
function drawBoulder(r, seed) {
  ctx.fillStyle = roundStone(r); ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
  speckle(seed, 12, r, r);
  ctx.save(); ctx.strokeStyle = 'rgba(40,36,30,.4)'; ctx.lineWidth = 0.025;
  for (let i = 0; i < 3; i++) {
    const a = hash(seed + i * 9) * 7, d = r * (0.25 + hash(seed + i) * 0.4);
    ctx.beginPath(); ctx.arc(Math.cos(a) * d * 0.5, Math.sin(a) * d * 0.5, d, a, a + 1.1); ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.stroke();
}
function drawPoly(pts, r, seed) {
  ctx.beginPath(); for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], -pts[i + 1]); ctx.closePath();
  ctx.fillStyle = roundStone(r); ctx.fill(); ctx.stroke();
  speckle(seed, 4, r * 0.7, r * 0.7);
}
function drawPot(r) { // a clay pot of burning pitch
  ctx.fillStyle = '#ffb03a'; ctx.beginPath(); ctx.moveTo(-r * 0.45, -r * 0.8); ctx.quadraticCurveTo(Math.sin(now * 14) * r * 0.3, -r * 2.1 - Math.sin(now * 19) * r * 0.25, r * 0.45, -r * 0.8); ctx.fill();
  ctx.fillStyle = '#fff0a0'; ctx.beginPath(); ctx.moveTo(-r * 0.2, -r * 0.8); ctx.quadraticCurveTo(0, -r * 1.5, r * 0.2, -r * 0.8); ctx.fill();
  ctx.fillStyle = stoneFill('#c9683a', '#7d3519', -r, r); ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#5c2410'; ctx.fillRect(-r * 0.55, -r * 1.02, r * 1.1, r * 0.22);
  ctx.strokeStyle = 'rgba(255,220,170,.35)'; ctx.lineWidth = 0.03; ctx.beginPath(); ctx.arc(0, 0, r * 0.7, 3.5, 4.6); ctx.stroke();
}
function drawAnvil(hx, hy) {
  ctx.fillStyle = stoneFill('#6c7480', '#2c3038', -hy, hy);
  ctx.beginPath(); ctx.moveTo(-hx * 1.25, -hy); ctx.lineTo(hx, -hy); ctx.lineTo(hx, -hy * 0.35); ctx.lineTo(hx * 0.45, -hy * 0.1); ctx.lineTo(hx * 0.45, hy * 0.45); ctx.lineTo(hx * 0.85, hy); ctx.lineTo(-hx * 0.85, hy); ctx.lineTo(-hx * 0.45, hy * 0.45); ctx.lineTo(-hx * 0.45, -hy * 0.1); ctx.lineTo(-hx * 1.25, -hy * 0.55); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(-hx * 1.1, -hy, hx * 2, 0.05);
}
function drawBell(r) {
  ctx.fillStyle = stoneFill('#f2d06b', '#a8781e', -r, r);
  ctx.beginPath(); ctx.moveTo(-r * 0.3, -r); ctx.quadraticCurveTo(-r * 0.75, -r * 0.6, -r * 0.75, r * 0.3); ctx.lineTo(-r * 1.05, r * 0.8); ctx.lineTo(r * 1.05, r * 0.8); ctx.lineTo(r * 0.75, r * 0.3); ctx.quadraticCurveTo(r * 0.75, -r * 0.6, r * 0.3, -r); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#5a3d12'; ctx.beginPath(); ctx.arc(0, r * 0.9, r * 0.2, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(-r * 0.45, -r * 0.5, r * 0.14, r * 0.8);
}
function drawBarrel(r, keg) {
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 0, 0, 0, r); g.addColorStop(0, keg ? '#e0594a' : '#d39a58'); g.addColorStop(1, keg ? '#7c1f18' : '#8a5a2c');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
  ctx.save(); ctx.clip(); ctx.strokeStyle = 'rgba(70,40,15,.45)'; ctx.lineWidth = 0.02;
  for (let x = -r + 0.13; x < r; x += 0.15) { ctx.beginPath(); ctx.moveTo(x, -r); ctx.lineTo(x, r); ctx.stroke(); }
  ctx.restore();
  ctx.save(); ctx.strokeStyle = '#4b4b52'; ctx.lineWidth = 0.07; ctx.beginPath(); ctx.arc(0, 0, r - 0.035, 0, 7); ctx.stroke();
  ctx.strokeStyle = 'rgba(70,40,15,.6)'; ctx.lineWidth = 0.025; ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, 7); ctx.stroke(); ctx.restore();
  if (keg) { ctx.fillStyle = '#1d1512'; ctx.beginPath(); ctx.arc(0, 0, r * 0.36, 0, 7); ctx.fill(); ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.moveTo(-0.05, -0.1); ctx.lineTo(0.09, -0.02); ctx.lineTo(0, 0); ctx.lineTo(0.06, 0.12); ctx.lineTo(-0.09, 0.01); ctx.lineTo(0, -0.01); ctx.closePath(); ctx.fill(); }
  else { ctx.fillStyle = '#5e3d1c'; ctx.beginPath(); ctx.arc(r * 0.25, -r * 0.2, 0.05, 0, 7); ctx.fill(); }
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.stroke();
}
function drawWedge(hx, hy, seed) {
  ctx.beginPath(); ctx.moveTo(-hx, hy); ctx.lineTo(hx, hy); ctx.lineTo(0, -hy); ctx.closePath();
  ctx.fillStyle = stoneFill('#c9c6ba', '#85827a', -hy, hy); ctx.fill();
  ctx.save(); ctx.clip(); speckle(seed, 8, hx * 0.6, hy * 0.6);
  ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 0.09; ctx.beginPath(); ctx.moveTo(-hx, hy); ctx.lineTo(0, -hy); ctx.stroke(); ctx.restore();
  ctx.beginPath(); ctx.moveTo(-hx, hy); ctx.lineTo(hx, hy); ctx.lineTo(0, -hy); ctx.closePath(); ctx.stroke();
}
function drawKing(o) {
  const t = TEAM[o.side] || TEAM[1], dead = o.dead;
  const robe = () => { ctx.beginPath(); ctx.moveTo(-0.33, 0.75); ctx.lineTo(-0.22, -0.2); ctx.lineTo(0.22, -0.2); ctx.lineTo(0.33, 0.75); ctx.closePath(); };
  ctx.fillStyle = t.dark; ctx.beginPath(); ctx.moveTo(-0.4, 0.75); ctx.lineTo(-0.3, -0.22); ctx.lineTo(0.3, -0.22); ctx.lineTo(0.4, 0.75); ctx.closePath(); ctx.fill(); ctx.stroke();
  const g = ctx.createLinearGradient(-0.3, 0, 0.3, 0); g.addColorStop(0, t.main); g.addColorStop(0.5, dead ? '#8b8b8b' : t.main); g.addColorStop(1, t.dark);
  ctx.fillStyle = g; robe(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f6f1e4'; ctx.fillRect(-0.055, -0.2, 0.11, 0.82); ctx.fillRect(-0.4, 0.61, 0.8, 0.14); ctx.strokeRect(-0.4, 0.61, 0.8, 0.14);
  ctx.fillStyle = '#2a2018';
  for (let i = 0; i < 6; i++) ctx.fillRect(-0.33 + i * 0.125, 0.65, 0.025, 0.06);
  for (let i = 0; i < 4; i++) ctx.fillRect(-0.012, -0.1 + i * 0.17, 0.025, 0.05);
  ctx.fillStyle = '#e2b23a'; ctx.fillRect(-0.265, 0.1, 0.53, 0.07); ctx.strokeRect(-0.265, 0.1, 0.53, 0.07);
  ctx.fillStyle = '#f0c9a0'; ctx.beginPath(); ctx.arc(0, -0.38, 0.2, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ece6da'; ctx.beginPath(); ctx.moveTo(-0.19, -0.33); ctx.quadraticCurveTo(0, 0.02, 0.19, -0.33); ctx.quadraticCurveTo(0, -0.2, -0.19, -0.33); ctx.fill(); ctx.stroke();
  ctx.save(); ctx.strokeStyle = '#2a2018'; ctx.fillStyle = '#2a2018'; ctx.lineWidth = 0.03;
  for (const ex of [-0.075, 0.075]) {
    if (dead) { ctx.beginPath(); ctx.moveTo(ex - 0.035, -0.46); ctx.lineTo(ex + 0.035, -0.39); ctx.moveTo(ex + 0.035, -0.46); ctx.lineTo(ex - 0.035, -0.39); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(ex, -0.42, 0.028, 0, 7); ctx.fill(); }
  }
  ctx.restore();
  ctx.fillStyle = '#f2c230'; ctx.beginPath();
  ctx.moveTo(-0.19, -0.54); ctx.lineTo(-0.19, -0.7); ctx.lineTo(-0.095, -0.62); ctx.lineTo(0, -0.75); ctx.lineTo(0.095, -0.62); ctx.lineTo(0.19, -0.7); ctx.lineTo(0.19, -0.54); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.arc(0, -0.6, 0.03, 0, 7); ctx.fill();
  if (o.hurtT > 0) { ctx.fillStyle = `rgba(255,50,30,${o.hurtT * 1.6})`; robe(); ctx.fill(); ctx.beginPath(); ctx.arc(0, -0.38, 0.2, 0, 7); ctx.fill(); }
}
function drawObject(o, held) {
  const k = o.k;
  ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.angle); ctx.scale(1, -1);
  ctx.strokeStyle = OUT; ctx.lineWidth = 0.04; ctx.lineJoin = 'round';
  if (held) { ctx.shadowColor = '#fff3a0'; ctx.shadowBlur = 16 * dpr; }
  if (o.kind === 'king') { if (!o.dead) { const lowHp = o.hp < o.maxHp * 0.35; ctx.translate(lowHp ? Math.sin(now * 38) * 0.015 : 0, 0); ctx.transform(1, 0, Math.sin(now * 1.7 + o.side) * 0.02, 1 + Math.sin(now * 2.6 + o.side) * 0.012, 0, 0); } drawKing(o); }
  else if (o.kind === 'block' || o.kind === 'halfblock') drawBlock(k.hx, k.hy, o.seed, o.home ?? (o.home = Math.abs(o.x) > gap / 2 ? Math.sign(o.x) : 0));
  else if (o.kind === 'boulder') drawBoulder(k.r, o.seed);
  else if (k.pts) drawPoly(k.pts, k.r, o.seed);
  else if (o.kind === 'barrel' || o.kind === 'keg') drawBarrel(k.r, o.kind === 'keg');
  else if (o.kind === 'firepot') drawPot(k.r);
  else if (o.kind === 'anvil') drawAnvil(k.hx, k.hy);
  else if (o.kind === 'bell') drawBell(k.r);
  else if (o.kind === 'wedge') drawWedge(k.hx, k.hy, o.seed);
  else {
    drawWood(k.hx, k.hy, o.seed, k.lips);
    if (o.cup) { // the cradle that holds the shot
      const x0 = o.cup * (k.hx - 1.15), x1 = o.cup * (k.hx - 0.02);
      ctx.fillStyle = '#6b4423'; ctx.fillRect(Math.min(x0, x0 + o.cup * 0.12), -k.hy - 0.26, 0.12, 0.28); ctx.strokeRect(Math.min(x0, x0 + o.cup * 0.12), -k.hy - 0.26, 0.12, 0.28);
      ctx.fillStyle = 'rgba(60,36,14,.35)'; ctx.fillRect(Math.min(x0, x1), -k.hy - 0.05, Math.abs(x1 - x0), 0.05);
      ctx.fillStyle = '#4b4b52'; ctx.fillRect(Math.min(x0, x1), -k.hy + 0.02, Math.abs(x1 - x0), 0.05);
    }
  }
  const wear = k.tough ? o.dmg / k.tough : 0;
  if (wear > 0.2) { // cracks that grow as the part soaks up hits
    const ex = (k.r || k.hx) * 0.85, ey = (k.r || k.hy) * 0.85, n = wear > 0.75 ? 3 : wear > 0.45 ? 2 : 1;
    ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(25,18,12,.8)'; ctx.lineWidth = 0.035;
    for (let i = 0; i < n; i++) {
      const x0 = (hash(o.seed + i * 4) - 0.5) * ex * 1.4;
      ctx.beginPath(); ctx.moveTo(x0, -ey);
      ctx.lineTo(x0 + (hash(o.seed + i + 1) - 0.5) * ex * 0.5, -ey * 0.3); ctx.lineTo(x0 + (hash(o.seed + i + 2) - 0.5) * ex * 0.5, ey * 0.3); ctx.lineTo(x0 + (hash(o.seed + i + 3) - 0.5) * ex * 0.4, ey);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// ---------- effects ----------
function part(type, x, y, vx, vy, o = {}) {
  if (particles.length > 900) return;
  particles.push({ type, x, y, vx, vy, life: 1, decay: 1, size: 0.1 + Math.random() * 0.14, rot: Math.random() * 7, hue: Math.random(), g: 15, ...o });
}
function burst(x, y, n, type, speed, o) {
  for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random()); part(type, x, y, Math.cos(a) * v, Math.abs(Math.sin(a)) * v + 2, o); }
}
function fx(kind, x, y, power = 1) {
  if (kind === 'dust') for (let i = 0; i < power; i++) part('dust', x + rnd(0.4, -0.4), y, rnd(1.5, -1.5), rnd(1.2, 0.2), { g: 0, decay: 1.3 });
  if (kind === 'poof') for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28; part('dust', x, y, Math.cos(a) * 2.5, Math.sin(a) * 2.5, { g: 0, decay: 1.6, size: 0.25 }); }
  if (kind === 'boom') {
    part('ring', x, y, 0, 0, { g: 0, decay: 2.2, size: 1 });
    part('glow', x, y, 0, 0, { g: 0, decay: 1.5, size: 7 });
    for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, v = rnd(9, 1); part('fire', x, y, Math.cos(a) * v, Math.sin(a) * v + 2, { g: -3, decay: rnd(2.2, 1.1), size: rnd(0.9, 0.35) }); }
    for (let i = 0; i < 16; i++) { const a = Math.random() * 6.28, v = rnd(4, 0.5); part('smoke', x, y, Math.cos(a) * v, Math.sin(a) * v + 1.5, { g: -2.5, decay: rnd(0.55, 0.3), size: rnd(1.1, 0.5) }); }
    for (let i = 0; i < 30; i++) { const a = Math.random() * 6.28, v = rnd(22, 6); part('spark', x, y, Math.cos(a) * v, Math.sin(a) * v + 4, { decay: rnd(1.6, 0.7), size: 0.06 }); }
  }
  if (kind === 'confetti') for (let i = 0; i < 90; i++) part('confetti', x + rnd(5, -5), y + rnd(9, 3), rnd(3, -3), rnd(4, -1), { g: 3, decay: rnd(0.35, 0.2), size: rnd(0.2, 0.1) });
}
function float(text, x, y, color = '#ffd34d', size = 1) { texts.push({ text, x, y, life: 1, color, size }); }

const WOOD = ['plank', 'longplank', 'barrel', 'stub', 'stave', 'keg', 'crate'];
function handleEvents() {
  for (const ev of sim.events) {
    const p = { pan: pan(ev.x) };
    if (ev.type === 'impact') {
      fx('dust', ev.x, ev.y - 0.2, Math.min(6, ev.power / 2.5) | 0);
      const e = Math.min(1, (ev.power * Math.sqrt(ev.mass)) / 160);
      shake = Math.max(shake, e * 0.35);
      if (e > 0.05) sfx('thud', { ...p, power: e });
      if (ev.obj === shot) shotT = now;
      if (ev.obj.flying && ev.power > 6) for (let i = 0; i < 6; i++) part('spark', ev.x, ev.y, rnd(8, -8), rnd(9, 1), { decay: 2.5, size: 0.05 });
    } else if (ev.type === 'break') {
      if (ev.kind === 'pebble' || ev.kind === 'stave') { fx('dust', ev.x, ev.y, 3); continue; }
      const wood = WOOD.includes(ev.kind);
      burst(ev.x, ev.y, 12, wood ? 'wood' : 'stone', 5); fx('dust', ev.x, ev.y, 5);
      for (let i = 0; i < 3; i++) part('smoke', ev.x, ev.y, rnd(1, -1), rnd(1.5, 0.4), { g: -1, decay: 0.6, size: 0.4 });
      shake = Math.max(shake, 0.15); sfx(wood ? 'wood' : 'stone', { ...p, power: 0.6 });
      if (phase === 'play' && G.mode !== 'sandbox' && ev.x * -ME > gap / 2 + 13 && now - (stats.callT || -9) > 1.5 && ['plank', 'longplank', 'block'].includes(ev.kind)) { stats.callT = now; stats.breaks = (stats.breaks || 0) + 1; float(ev.kind === 'block' ? ['Crack!', 'Wall breached!', 'Smash!'][stats.breaks % 3] : 'Roof down!', ev.x, ev.y + 2.6, '#ffffff', 0.9); }
    } else if (ev.type === 'splash') { burst(ev.x, ev.y, 14, 'water', 7); sfx('splash', p); if (Math.random() < 0.3) quip(Math.random() < 0.5 ? 1 : -1, ['Splash!', 'Fish food.', 'Into the drink!', 'Missed!']); }
    else if (ev.type === 'boom') { fx('boom', ev.x, ev.y); fires.push({ x: ev.x, y: Math.max(0.1, ev.y - 0.4), t: 7 }); stirFolk('panic', 0, ev.x); if (ev.y < 3 && Math.abs(ev.x) > gap / 2) scorch.push({ x: ev.x, r: 2.6 }); quip(Math.sign(ev.x) || 1, ['My roof!', 'Fire! FIRE!', 'Who lit that?!', 'Not the powder!']); shake = 0.9; flash = Math.max(flash, 0.35); sfx('boom', { ...p, power: 1 }); }
    else if (ev.type === 'poof') fx('poof', ev.x, ev.y);
    else if (ev.type === 'launch') {
      if (!AMMO.includes(ev.obj.kind) || Math.abs(ev.obj.vx) < 1.5) continue; // a steep launch is still a launch
      sfx('whoosh', { ...p, power: 0.7 }); sfx('creak', { ...p, power: 0.4 });
      { const L = sim.lever[ev.side]; if (L) { fx('dust', L.px, 0.2, 6); shake = Math.max(shake, 0.18); for (let i = 0; i < 5; i++) part('wood', L.px, L.py, rnd(3, -3), rnd(5, 2), { decay: 1.6, size: 0.05 }); } }
      if (G.mode === 'attract' || ev.side === ME || (!hold() && !(shot && shot.from === ME && !shot.gone && now - shotT < 1))) { shot = ev.obj; shotT = now; } // the player's own shot keeps the camera
      if (ev.side === ME && phase === 'play' && now - (stats.lastShot || -9) > 1) { stats.shots++; stats.lastShot = now; if (G.mode === 'versus') turnT = Math.min(turnT, 4.5); } // in hot-seat a shot ends the turn once it has landed
      if (ev.obj.byAmmo === 'triple') ev.obj.splitAt = sim.time + 0.3; // split once it is clear of the arm
      if (ev.side === ME && ev.obj.byAmmo && ammo[ME] && ammo[ME].n[ev.obj.byAmmo] > 0) { const a = ammo[ME]; if (--a.n[ev.obj.byAmmo] <= 0) a.sel = 'stone'; ammoUi(); }
    } else if (ev.type === 'smash') {
      fx('dust', ev.x, ev.y, 8); burst(ev.x, ev.y, 8, 'star', 3); shake = Math.max(shake, 0.35); hitStop = Math.max(hitStop, 0.04); sfx('thud', { ...p, power: 1 });
    } else if (ev.type === 'bell') { // the great bell deafens their gunner for a while
      rings.push({ x: ev.x, y: ev.y, t: 0 }); sfx('star', { ...p, rate: 0.5, power: 1 }); setTimeout(() => sfx('star', { rate: 0.5, power: 0.6 }), 350); stirFolk('panic', 0, ev.x);
      const g = gunners.find((q) => q.side === ev.side && !q.assist);
      if (g) { g.timer = Math.max(g.timer, 8); float('Gunner stunned!', ev.x, ev.y + 2.2, '#ffe08a', 1.2); }
      quip(ev.side, ['My ears!', 'WHAT?', 'Who rang that?!', 'I can\'t hear a thing!']);
    } else if (ev.type === 'slam') {
      burst(ev.x, ev.y, 10, 'star', 4); fx('poof', ev.x, ev.y); sfx('whoosh', { ...p, power: 1 }); shake = Math.max(shake, 0.12);
    } else if (ev.type === 'fire') {
      fires.push({ x: ev.x, y: ev.y, t: 7 }); fx('dust', ev.x, ev.y, 6); flash = Math.max(flash, 0.15); sfx('boom', { ...p, power: 0.45, rate: 1.5 }); stirFolk('panic', 0, ev.x);
      if (Math.abs(ev.x) > gap / 2) quip(Math.sign(ev.x), ['Fire! FIRE!', 'Fetch water!', 'My beams!', 'It burns!']);
    } else if (ev.type === 'hurt') {
      burst(ev.x, ev.y + 0.5, 10, 'star', 4); stirFolk('cheer', -ev.side); stirFolk('panic', 0, ev.x);
      const dmg = Math.round(ev.power);
      if (dmg >= 1) float('-' + Math.min(dmg, 999), ev.x, ev.y + 1.2, ev.side === ME ? '#ff6a5a' : '#ffd34d', dmg >= 20 ? 1.6 : 1.15);
      sfx('hurt', { ...p, power: clamp(ev.power / 60, 0.3, 1) });
      if (phase === 'play' && G.mode !== 'sandbox') {
        if (ev.side !== ME && ev.power >= 8 && stats.hitShot !== stats.shots) { // one hit per shot counts towards a streak
          stats.streak = stats.hitShot === stats.shots - 1 ? (stats.streak || 1) + 1 : 1; stats.hitShot = stats.shots;
          if (stats.streak >= 2) {
            float(`${stats.streak} in a row!`, ev.x, ev.y + 3.4, '#8be2ff', 1.2); sfx('star', { rate: 0.9 + stats.streak * 0.12 });
            const a = ammo[ME];
            if (a && stats.streak % 3 === 0) { const t = ['triple', 'keg', 'fire', 'anvil', 'bell'][Math.floor(rnd(5))]; a.n[t]++; ammoUi(); banner('Hat-trick! Bonus shot', 1300); sfx('cheer', { power: 0.5 }); }
          }
        }
        if (ev.side !== ME) { stats.hits++; if (dmg >= 26) { banner('Direct hit!', 1200); sfx('cheer', { power: 0.5 }); } }
        if (ev.power > 22) { slowT = Math.max(slowT, 0.5); hitStop = 0.07; }
        quip(ev.side, ev.power > 30 ? ['OOF!', 'My crown!', 'Guards! GUARDS!', 'That one hurt!'] : ['Ow!', 'Hey!', 'Rude!', 'Watch it!']);
        if (ev.power > 20) setTimeout(() => quip(-ev.side, ['Ha ha!', 'Bullseye!', 'Again! Again!', 'Splendid shot!']), 900);
        const k = sim.kings[ev.side];
        if (ev.side === ME && k.hp < 35 && k.hp > 0 && !k.warned) { k.warned = true; sfx('bell'); banner('Your king is in danger!', 1500); }
      }
    } else if (ev.type === 'dead') {
      stirFolk('cheer', -ev.side); for (const f of folk) if (f.s === -ev.side) f.t = 6;
      for (let i = 0; i < 3; i++) part('crown', ev.x, ev.y + 0.7, rnd(2, -2), rnd(9, 6), { decay: 0.25, size: 0.3, g: 15 });
      confetti = 3.5;
      if (G.mode === 'sandbox') { banner(`The ${TEAM[ev.side].name} king has fallen!`, 2500); continue; }
      if (phase === 'play' || G.mode === 'attract') {
        winner = -ev.side; endT = 2.4; slowT = 1.3; shot = null; sim.over = true;
        if (G.mode === 'attract') { attractT = 5; continue; }
        phase = 'ending'; endDrag(); tut = -1; hintTimer = 0; $('hint').classList.remove('on'); $('tools').classList.add('hide');
        banner(winner === ME ? 'The red king has fallen!' : 'Your king has fallen!', 3000);
        if (winner === ME) fx('confetti', ev.x, ev.y);
      }
    }
  }
  sim.events.length = 0;
}

// ---------- background ----------
function drawSky() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  P.sky.forEach((c, i) => g.addColorStop([0, 0.45, 0.78, 1][i], c));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (P.stars) for (let i = 0; i < 140; i++) {
    const tw = 0.55 + 0.45 * Math.sin(now * (1 + hash(i) * 2) + i);
    ctx.fillStyle = `rgba(255,255,255,${P.stars * tw * (0.35 + hash(i + 50) * 0.65)})`;
    const r = hash(i + 7) < 0.1 ? 1.6 : 0.9;
    ctx.fillRect(((hash(i) * W * 1.3 - cam.x * 0.6) % W + W) % W, hash(i + 20) * H * 0.62, r, r);
  }
  if (P.sun) {
    const [fx_, fy, col, k] = P.sun, sx = W * fx_ - cam.x * 0.4, sy = H * fy, R = 240 * k;
    const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, R);
    sg.addColorStop(0, `rgba(${col},1)`); sg.addColorStop(0.1, `rgba(${col},.92)`); sg.addColorStop(0.2, `rgba(${col},.35)`); sg.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = sg; ctx.fillRect(sx - R, sy - R, R * 2, R * 2);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(sx, sy); // slow god rays
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7 + now * 0.02, w = 0.05 + hash(i) * 0.06, L = Math.max(W, H);
      ctx.fillStyle = `rgba(${col},${0.035 + 0.02 * Math.sin(now * 0.4 + i)})`;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a - w) * L, Math.sin(a - w) * L); ctx.lineTo(Math.cos(a + w) * L, Math.sin(a + w) * L); ctx.fill();
    }
    ctx.restore();
  }
  if (P.moon) {
    const mx = W * P.moon[0] - cam.x * 0.4, my = H * P.moon[1];
    const mg = ctx.createRadialGradient(mx, my, 0, mx, my, 200);
    mg.addColorStop(0, 'rgba(200,220,255,.5)'); mg.addColorStop(0.2, 'rgba(170,200,255,.16)'); mg.addColorStop(1, 'rgba(170,200,255,0)');
    ctx.fillStyle = mg; ctx.fillRect(mx - 200, my - 200, 400, 400);
    ctx.fillStyle = '#eef3ff'; ctx.beginPath(); ctx.arc(mx, my, 34, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(150,170,210,.35)';
    for (const [dx, dy, r] of [[-10, -8, 8], [12, 6, 6], [-4, 14, 5], [14, -14, 4]]) { ctx.beginPath(); ctx.arc(mx + dx, my + dy, r, 0, 7); ctx.fill(); }
  }
  for (let i = 0; i < (P.rain ? 14 : 7); i++) { // clouds
    const cx = ((hash(i) * 2400 + now * (4 + hash(i + 9) * 5) * (P.rain ? 4 : 1) - cam.x * 1.5) % (W + 500) + W + 500) % (W + 500) - 250;
    const cy = H * (0.06 + hash(i + 3) * 0.3), s = 40 + hash(i + 5) * 50;
    ctx.fillStyle = P.cloud;
    for (let j = 0; j < 5; j++) { ctx.beginPath(); ctx.ellipse(cx + (j - 2) * s * 0.55, cy + (j % 2) * s * 0.12, s * (0.5 + hash(i * 7 + j) * 0.3), s * 0.3, 0, 0, 7); ctx.fill(); }
  }
  for (let i = 0; i < 5; i++) { // birds
    if (P.rain || P.stars > 0.5) break;
    const bx = ((hash(i + 80) * 3000 + now * (22 + i * 5)) % (W + 300)) - 150, by = H * (0.15 + hash(i + 90) * 0.25) + Math.sin(now + i) * 12, fl = Math.sin(now * 7 + i * 2) * 5;
    ctx.strokeStyle = 'rgba(40,40,50,.6)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(bx - 8, by - fl); ctx.quadraticCurveTo(bx - 3, by - 2, bx, by); ctx.quadraticCurveTo(bx + 3, by - 2, bx + 8, by - fl); ctx.stroke();
  }
  const horizon = Math.min(H, toScreen(0, 0).y + 10), zs = Math.pow(cam.z / 12, 0.4);
  [[0.12, 230, 0], [0.25, 150, 300], [0.45, 85, 700]].forEach(([f, amp, off], li) => {
    ctx.fillStyle = P.hills[li]; ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W + 8; x += 8) ctx.lineTo(x, horizon - (25 + ridge((x - W / 2) / (zs * 3) + cam.x * f * 2 + off) * amp) * zs);
    ctx.lineTo(W, H); ctx.fill();
    if (li < 2) { const fg = ctx.createLinearGradient(0, horizon - amp * zs, 0, horizon); fg.addColorStop(0, 'rgba(255,255,255,0)'); fg.addColorStop(1, 'rgba(255,255,255,.16)'); ctx.fillStyle = fg; ctx.fillRect(0, horizon - amp * zs, W, amp * zs); }
  });
}

const TORCH = [2.0, 13.75], CASTLE = 0.56;
let fires = [], scorch = [], hitStop = 0, quipT = 0, blocks0 = {};
let rec = [], scene = null, replayI = 0, replayHit = -1; // the last few seconds, kept for the replay of the deciding blow
const sprites = {};
function glowSprite(col) { // soft round light, drawn once per colour and reused
  if (sprites[col]) return sprites[col];
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, `rgba(${col},1)`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return (sprites[col] = c);
}
const WINDOWS = [[-0.4, 12], [-2.6, 8.5], [1.8, 8.5], [-12.4, 8.5], [11.6, 8.5]]; // the low windows stay dark: they sat among the forts and read as loose blocks
function drawLights() { // drawn after the ambient tint so they glow
  ctx.globalCompositeOperation = 'lighter';
  const glow = (x, y, r, a, col = '255,180,80') => { ctx.globalAlpha = Math.min(1, a); ctx.drawImage(glowSprite(col), x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1; };
  if (P.lights) for (const s of [-1, 1]) {
    const cx = s * (gap / 2 + TOWN_W * 0.6) + (cam.x - s * (gap / 2 + TOWN_W * 0.6)) * 0.12;
    for (const [wx, wy] of WINDOWS) { ctx.fillStyle = 'rgba(255,200,110,.7)'; ctx.fillRect(cx + wx * CASTLE, wy * CASTLE, 0.8 * CASTLE, 1.8 * CASTLE); glow(cx + (wx + 0.4) * CASTLE, (wy + 0.9) * CASTLE, 2.6, 0.28); }
    for (const d of TORCH) { // torches in the town
      const tx = s * (gap / 2 + d), fl = 0.8 + 0.2 * Math.sin(now * 13 + d) * Math.sin(now * 7.3 + s);
      glow(tx, 2.25, 6 * fl, 0.42); glow(tx, 2.25, 0.7, 0.9, '255,230,150');
      if (Math.random() < 0.3) part('spark', tx, 2.3, rnd(0.6, -0.6), rnd(2.5, 1), { g: -1, decay: 1.6, size: 0.035 });
    }
  }
  for (const p of particles) {
    const a = Math.max(0, p.life);
    if (p.type === 'fire') glow(p.x, p.y, p.size * (1.4 + (1 - a)), a * 0.75, a > 0.5 ? '255,200,90' : '255,110,40');
    else if (p.type === 'spark') { ctx.fillStyle = `rgba(255,${150 + p.hue * 90 | 0},70,${a})`; ctx.fillRect(p.x - p.size, p.y - p.size, p.size * 2, p.size * 2); }
    else if (p.type === 'glow') glow(p.x, p.y, p.size * (1.3 - a * 0.3), a * 0.8, '255,190,110');
  }
  if (P.fireflies) for (let i = 0; i < 26; i++) {
    const s = i % 2 ? 1 : -1, x = s * (gap / 2 + 2 + hash(i) * 22) + Math.sin(now * 0.4 + i) * 1.5, y = 0.6 + hash(i + 9) * 3 + Math.sin(now * 0.7 + i * 2);
    glow(x, y, 0.35, 0.5 + 0.5 * Math.sin(now * 2 + i * 1.7), '190,255,120');
  }
  for (const o of sim.objects) if (o.kind === 'firepot' || (o.flying && o.kind === 'keg')) glow(o.x, o.y, o.flying ? 1.8 : 1, 0.6);
  ctx.globalCompositeOperation = 'source-over';
}

function drawProps() {
  for (const s of [-1, 1]) {
    const e = s * gap / 2;
    // parapet at the gorge edge
    ctx.fillStyle = '#8f8b80'; ctx.strokeStyle = OUT; ctx.lineWidth = 0.04;
    ctx.fillRect(Math.min(e, e + s * 0.6), 0, 0.6, 0.7); ctx.strokeRect(Math.min(e, e + s * 0.6), 0, 0.6, 0.7);
    ctx.fillStyle = '#b3afa3'; ctx.fillRect(Math.min(e, e + s * 0.6), 0.55, 0.6, 0.15);
    // torch posts
    for (const d of TORCH) {
      const tx = s * (gap / 2 + d);
      ctx.fillStyle = '#5a3d22'; ctx.fillRect(tx - 0.06, 0, 0.12, 2.1);
      ctx.fillStyle = '#3b3b40'; ctx.fillRect(tx - 0.16, 2.0, 0.32, 0.14);
      if (P.lights) { ctx.fillStyle = '#ffb03a'; ctx.beginPath(); ctx.moveTo(tx - 0.13, 2.14); ctx.quadraticCurveTo(tx + Math.sin(now * 11 + d) * 0.08, 2.75 + Math.sin(now * 17) * 0.06, tx + 0.13, 2.14); ctx.fill(); }
      else { ctx.fillStyle = TEAM[s].main; ctx.beginPath(); const fl = Math.sin(now * 3 + d) * 0.1; ctx.moveTo(tx + 0.06, 2.0); ctx.lineTo(tx + 0.06, 1.3); ctx.quadraticCurveTo(tx + s * 0.5, 1.45 + fl, tx + s * 0.95, 1.6 + fl); ctx.quadraticCurveTo(tx + s * 0.5, 1.85 - fl, tx + 0.06, 2.0); ctx.fill(); }
    }
    // catapult trestle
    const L = sim.lever[s];
    if (L) {
      ctx.strokeStyle = '#4a2f17'; ctx.lineWidth = 0.26; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(L.px - 0.75, 0); ctx.lineTo(L.px, PIVOT_H + 0.08); ctx.lineTo(L.px + 0.75, 0); ctx.moveTo(L.px - 0.45, 0.45); ctx.lineTo(L.px + 0.45, 0.45); ctx.stroke();
      ctx.strokeStyle = '#a8713a'; ctx.lineWidth = 0.15;
      ctx.beginPath(); ctx.moveTo(L.px - 0.75, 0); ctx.lineTo(L.px, PIVOT_H + 0.08); ctx.lineTo(L.px + 0.75, 0); ctx.moveTo(L.px - 0.45, 0.45); ctx.lineTo(L.px + 0.45, 0.45); ctx.stroke();
      ctx.lineCap = 'butt';
    }
  }
}
function drawVillage() { // quiet middle distance: cottages and trees behind the play area
  for (const s of [-1, 1]) {
    const e = s * gap / 2, par = (cam.x - s * (gap / 2 + 10)) * 0.05;
    const tree = (d, h, r, seed) => {
      const x = e + s * d + par, sw = Math.sin(now * 0.9 + seed) * 0.12;
      ctx.fillStyle = '#5b4630'; ctx.fillRect(x - 0.14, 0, 0.28, h);
      for (const [dx, dy, k, c] of [[0, 0, 1, '#4f7f45'], [-0.55, -0.35, 0.75, '#46733e'], [0.6, -0.25, 0.7, '#5a8c4c'], [0.1, 0.55, 0.7, '#67995a']]) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + dx * r + sw * (1 + dy), h + r * 0.6 + dy * r, r * k, 0, 7); ctx.fill(); }
    };
    const house = (d, w, h, roof, seed) => {
      const x = e + s * d + par;
      ctx.fillStyle = '#b9a98c'; ctx.fillRect(x - w / 2, 0, w, h);
      ctx.fillStyle = 'rgba(70,50,35,.55)'; ctx.fillRect(x - w / 2, h * 0.48, w, 0.09); ctx.fillRect(x - 0.05, 0, 0.1, h); // timber frame
      ctx.fillStyle = roof; ctx.beginPath(); ctx.moveTo(x - w / 2 - 0.3, h); ctx.lineTo(x, h + w * 0.55); ctx.lineTo(x + w / 2 + 0.3, h); ctx.fill();
      ctx.fillStyle = '#6d5a48'; ctx.fillRect(x + w * 0.2, h + w * 0.2, 0.3, 0.7);
      ctx.fillStyle = P.lights ? '#ffcf7a' : '#5d6a78'; ctx.fillRect(x - w * 0.32, h * 0.55, 0.5, 0.6); ctx.fillRect(x + w * 0.12, h * 0.1, 0.45, 0.95);
      if (hash(seed) > 0.3 && particles.length < 700 && Math.random() < 0.06) part('smoke', x + w * 0.2 + 0.15, h + w * 0.2 + 0.8, rnd(0.2, -0.2), rnd(0.9, 0.5), { g: -0.3, decay: 0.3, size: 0.16 });
    };
    ctx.globalAlpha = 0.62;
    tree(1.3, 2.6, 1.5, s); tree(10.6, 3.2, 1.9, s + 3); tree(18.6, 2.4, 1.5, s + 7);
    house(6.4, 2.6, 1.9, s < 0 ? '#5f7fb4' : '#b3605a', s + 1); house(13.1, 2.2, 1.7, s < 0 ? '#6e8fc4' : '#c0736a', s + 2);
    ctx.globalAlpha = 1;
  }
}
function drawGorge() { // mist drifting in the gorge, vines over the edges, scorch marks
  const g = gap / 2;
  ctx.save(); ctx.beginPath(); ctx.rect(-g, -GORGE_DEPTH, gap, GORGE_DEPTH + 0.01); ctx.clip();
  for (let i = 0; i < 9; i++) {
    const y = -2.5 - hash(i) * 12, w = 5 + hash(i + 4) * 6, x = ((hash(i + 8) * gap * 2 + now * (0.5 + hash(i) * 0.7)) % (gap + w * 2)) - g - w;
    const mg = ctx.createRadialGradient(x, y, 0, x, y, w); mg.addColorStop(0, 'rgba(225,235,245,.2)'); mg.addColorStop(1, 'rgba(225,235,245,0)');
    ctx.fillStyle = mg; ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.32); ctx.translate(-x, -y); ctx.fillRect(x - w, y - w, w * 2, w * 2); ctx.restore();
  }
  ctx.restore();
  for (const s of [-1, 1]) {
    const e = s * g;
    ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) { // vines
      const y0 = -0.2 - hash(i + s) * 0.5, len = 1.2 + hash(i * 3 + s) * 3.2, sw = Math.sin(now * 1.1 + i) * 0.12;
      ctx.strokeStyle = i % 2 ? '#4f8a3c' : '#3f7334'; ctx.lineWidth = 0.1;
      ctx.beginPath(); ctx.moveTo(e, y0); ctx.quadraticCurveTo(e - s * (0.25 + hash(i) * 0.2), y0 - len * 0.5, e - s * 0.1 + sw, y0 - len); ctx.stroke();
      ctx.fillStyle = '#6aa84f'; for (let j = 1; j < 4; j++) { ctx.beginPath(); ctx.ellipse(e - s * (0.2 + hash(i + j) * 0.12) + sw * j / 4, y0 - (len * j) / 4, 0.16, 0.08, s * 0.6, 0, 7); ctx.fill(); }
    }
    for (let i = 0; i < 26; i++) { // flowers
      const x = e + s * (0.9 + hash(i * 7 + s) * (TOWN_W - 1.5)), c = ['#fff4c2', '#ffd1e0', '#ffe27a', '#e8f1ff'][i % 4];
      ctx.strokeStyle = '#5d9440'; ctx.lineWidth = 0.03; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + Math.sin(now * 2 + i) * 0.03, 0.22); ctx.stroke();
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + Math.sin(now * 2 + i) * 0.03, 0.24, 0.055, 0, 7); ctx.fill();
    }
    ctx.lineCap = 'butt';
  }
  if (P.snow) for (const s of [-1, 1]) { // snow on the ground
    const e = s * g; ctx.fillStyle = '#f6f9fd'; ctx.beginPath(); ctx.moveTo(e, 0);
    for (let d = 0; d <= TOWN_W + 4; d += 0.8) ctx.lineTo(e + s * d, 0.1 + hash(d * 3 + s) * 0.12);
    ctx.lineTo(e + s * (TOWN_W + 4), -0.3); ctx.lineTo(e, -0.3); ctx.fill();
  }
  for (const m of scorch) {
    const sg = ctx.createRadialGradient(m.x, 0, 0, m.x, 0, m.r); sg.addColorStop(0, 'rgba(15,10,8,.75)'); sg.addColorStop(1, 'rgba(15,10,8,0)');
    ctx.fillStyle = sg; ctx.save(); ctx.translate(m.x, 0); ctx.scale(1, 0.16); ctx.translate(-m.x, 0); ctx.fillRect(m.x - m.r, -m.r, m.r * 2, m.r * 2); ctx.restore();
  }
}
function drawForeground() { // dark foliage close to the camera, for depth
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const rim = mix('#2c4a2a', P.sky[3], 0.3), body = mix('#12201a', P.hills[2], 0.18);
  for (const side of [0, 1]) for (let i = 8; i >= 0; i--) { // leafy clumps in the bottom corners, rim-lit by the sky
    const k = 1 - i / 9, bx = (side ? W - i * 34 : i * 34) - cam.x * cam.z * 0.04, r = (22 + hash(i + side * 20) * 30) * k + 6;
    const x = bx + Math.sin(now * 0.9 + i) * 3, y = H + r * 0.25 - 46 * k * k;
    ctx.fillStyle = rim; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.fillStyle = body; ctx.beginPath(); ctx.arc(x + (side ? 2 : -2), y + 3.5, r, 0, 7); ctx.fill();
  }
}
function quip(side, lines) {
  const k = sim.kings[side];
  if (!k || k.dead || k.gone || now - quipT < 2.2 || G.mode === 'attract') return;
  quipT = now; texts.push({ text: lines[Math.floor(Math.random() * lines.length)], x: k.x, y: k.y + 1.5, life: 1, bubble: true, size: 1 });
}
// ---------- townsfolk: scenery with opinions ----------
let folk = [];
function spawnFolk() {
  folk = [];
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) folk.push({ s, x: s * (gap / 2 + 2.5 + rnd(11)), tx: null, mood: 'idle', t: rnd(3), seed: rnd(100), hat: i % 3 });
}
function stirFolk(kind, side, x) {
  for (const f of folk) {
    if (kind === 'cheer' && f.s === side) { f.mood = 'cheer'; f.t = 1.6 + rnd(1.2); f.tx = null; }
    if (kind === 'panic' && Math.abs(f.x - x) < 7) { f.mood = 'panic'; f.t = 2.5; f.tx = clamp(f.x + Math.sign(f.x - x || 1) * (4 + rnd(4)), Math.min(f.s * (gap / 2 + 1.5), f.s * (gap / 2 + TOWN_W - 1)), Math.max(f.s * (gap / 2 + 1.5), f.s * (gap / 2 + TOWN_W - 1))); }
  }
}
function updateFolk(dt) {
  for (const f of folk) {
    f.t -= dt;
    if (f.mood !== 'idle' && f.t <= 0) { f.mood = 'idle'; f.tx = null; f.t = rnd(2); }
    if (f.mood === 'idle' && f.tx === null && f.t <= 0) f.tx = f.s * (gap / 2 + 2 + rnd(12));
    if (f.tx !== null && f.mood !== 'cheer') {
      const d = f.tx - f.x, sp = f.mood === 'panic' ? 4.5 : 1.1;
      if (Math.abs(d) < 0.1) { f.tx = null; if (f.mood === 'idle') f.t = 1 + rnd(4); } else { f.x += Math.sign(d) * sp * dt; f.dir = Math.sign(d); }
    }
  }
}
function drawFolk() {
  for (const f of folk) {
    const t = TEAM[f.s], moving = f.tx !== null && f.mood !== 'cheer', run = f.mood === 'panic';
    const sw = moving ? Math.sin(now * (run ? 22 : 9) + f.seed) : 0, hop = f.mood === 'cheer' ? Math.abs(Math.sin(now * 9 + f.seed)) * 0.22 : 0, up = f.mood === 'cheer' || run;
    ctx.save(); ctx.translate(f.x, hop); ctx.scale(1.35, 1.35); ctx.lineCap = 'round';
    ctx.strokeStyle = '#3a2a1c'; ctx.lineWidth = 0.07;
    ctx.beginPath(); ctx.moveTo(-0.05, 0.3); ctx.lineTo(-0.05 + sw * 0.13, 0); ctx.moveTo(0.05, 0.3); ctx.lineTo(0.05 - sw * 0.13, 0); ctx.stroke();
    ctx.strokeStyle = '#e8b98f'; ctx.lineWidth = 0.055; // arms
    ctx.beginPath(); ctx.moveTo(-0.11, 0.55); ctx.lineTo(-0.22, up ? 0.82 + Math.sin(now * 14 + f.seed) * 0.05 : 0.36); ctx.moveTo(0.11, 0.55); ctx.lineTo(0.22, up ? 0.82 - Math.sin(now * 14 + f.seed) * 0.05 : 0.36); ctx.stroke();
    ctx.fillStyle = t.main; ctx.strokeStyle = '#3a2a1c'; ctx.lineWidth = 0.03;
    ctx.beginPath(); ctx.roundRect(-0.12, 0.27, 0.24, 0.34, 0.05); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f0c9a0'; ctx.beginPath(); ctx.arc(0, 0.72, 0.11, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = f.hat === 0 ? '#7a5a36' : f.hat === 1 ? t.dark : '#8f8f96';
    ctx.beginPath(); if (f.hat === 2) ctx.arc(0, 0.75, 0.12, 0, Math.PI); else { ctx.moveTo(-0.15, 0.79); ctx.lineTo(0, 0.95); ctx.lineTo(0.15, 0.79); } ctx.fill();
    ctx.restore(); ctx.lineCap = 'butt';
  }
}
function drawAxles() {
  for (const s of [-1, 1]) { const L = sim.lever[s]; if (!L) continue; ctx.fillStyle = '#3b3b40'; ctx.beginPath(); ctx.arc(L.px, L.py, 0.17, 0, 7); ctx.fill(); ctx.fillStyle = '#9a9aa2'; ctx.beginPath(); ctx.arc(L.px, L.py, 0.07, 0, 7); ctx.fill(); }
}
function drawShadows() {
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  for (const o of scene || sim.objects) {
    if (Math.abs(o.x) < gap / 2 || o.y > 14 || o.y < 0) continue;
    const r = (o.k.r || o.k.hx) * (1 + o.y * 0.06);
    ctx.globalAlpha = clamp(1 - o.y / 14, 0, 1);
    ctx.beginPath(); ctx.ellipse(o.x, -0.02, r, 0.09, 0, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function drawTrail() {
  for (const p of trail) {
    const a = p.life;
    ctx.fillStyle = p.keg ? `rgba(255,170,70,${a * 0.8})` : `rgba(255,255,255,${a * 0.55})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, 0.05 + 0.16 * a, 0, 7); ctx.fill();
  }
}
function drawHands() {
  for (const k in sim.hands) {
    const h = sim.hands[k]; if (!h || h.obj.gone) continue;
    const o = h.obj, c = Math.cos(o.angle), sn = Math.sin(o.angle), x = o.x + h.lx * c - h.ly * sn, y = o.y + h.lx * sn + h.ly * c, t = TEAM[h.side];
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 0.05; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(h.tx, h.ty); ctx.stroke();
    ctx.fillStyle = t.main; ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.06;
    ctx.beginPath(); ctx.arc(x, y, 0.2, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 0.07, 0, 7); ctx.fill();
  }
}
function ring(x, y, r, col = '255,240,150') {
  const k = (now * 1.4) % 1;
  ctx.lineWidth = 0.07; ctx.strokeStyle = `rgba(${col},${1 - k})`; ctx.beginPath(); ctx.arc(x, y, r * (0.8 + k * 0.7), 0, 7); ctx.stroke();
  ctx.strokeStyle = `rgba(${col},.9)`; ctx.setLineDash([0.22, 0.16]); ctx.lineDashOffset = -now; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke(); ctx.setLineDash([]);
}
function chevrons(x, y, col = '255,240,150') {
  for (let i = 0; i < 3; i++) {
    const yy = y + 0.6 + i * 0.5 - ((now * 1.2) % 0.5);
    ctx.strokeStyle = `rgba(${col},${0.9 - i * 0.25})`; ctx.lineWidth = 0.09; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 0.3, yy + 0.25); ctx.lineTo(x, yy); ctx.lineTo(x + 0.3, yy + 0.25); ctx.stroke(); ctx.lineCap = 'butt';
  }
}
function drawGuides() {
  if (G.mode === 'attract' || phase !== 'play') return;
  const h = hold(), sp = sim.leverSpots(ME);
  if (h && sp) {
    const [a, b] = sim.townRange(h.side);
    ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 2 / cam.z; ctx.setLineDash([0.5, 0.5]);
    ctx.beginPath(); ctx.moveTo(a, 0); ctx.lineTo(a, REACH_H); ctx.lineTo(b, REACH_H); ctx.lineTo(b, 0); ctx.stroke(); ctx.setLineDash([]);
    if (h.side === ME) { if (h.obj.mass > 90) chevrons(sp.strike.x, sp.strike.y + 0.2); else if (AMMO.includes(h.obj.kind) && !sim.loaded(ME).length) ring(sp.seat.x, sp.seat.y + 0.1, 0.5); }
  } else if (!h && tut >= 0 && sp) {
    const want = tut >= 0 && tut <= 2 ? 'boulder' : null;
    const o = want && sim.objects.filter((q) => q.kind === want && q.x < -gap / 2 && !sim.loaded(ME).includes(q)).sort((p, q) => Math.abs(p.x - sp.arm.x) - Math.abs(q.x - sp.arm.x))[0];
    if (o) ring(o.x, o.y, (o.k.r || 0.3) + 0.3);
  }
  for (const g of gunners) { // where the enemy's shot is about to land
    const a = g.lastAim;
    if (!a || g.assist || g.side === ME || sim.time - a.t > 3.2 || a.x * g.side > -gap / 2) continue;
    const k = (sim.time - a.t) / 3.2, r = 1.5 - k * 0.9;
    ctx.strokeStyle = `rgba(255,70,50,${0.9 - k * 0.5})`; ctx.lineWidth = 0.1; ctx.setLineDash([0.3, 0.2]); ctx.lineDashOffset = now * 2;
    ctx.beginPath(); ctx.arc(a.x, a.y, r, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = `rgba(255,70,50,${0.9 - k * 0.5})`; ctx.beginPath(); ctx.moveTo(a.x - 0.28, a.y + r + 0.9); ctx.lineTo(a.x + 0.28, a.y + r + 0.9); ctx.lineTo(a.x, a.y + r + 0.3); ctx.fill();
  }
  if (aim && h) { // where the shot will land
    const p = aim.path, onTown = aim.x * -ME > gap / 2 && aim.y > -1, n = G.noArc ? Math.min(p.length, 16) : p.length;
    for (let i = 0; i < n; i += 2) {
      const k = i / p.length;
      ctx.fillStyle = `rgba(255,255,255,${0.9 - k * 0.45})`; ctx.beginPath(); ctx.arc(p[i][0], p[i][1], 0.13 + 0.05 * Math.sin(now * 6 - i * 0.5), 0, 7); ctx.fill();
    }
    if (G.noArc) return;
    const col = onTown ? '120,255,140' : '255,120,100';
    ctx.strokeStyle = `rgba(${col},.95)`; ctx.lineWidth = 0.12;
    ctx.beginPath(); ctx.arc(aim.x, aim.y, 0.7 + 0.1 * Math.sin(now * 8), 0, 7); ctx.moveTo(aim.x - 1.1, aim.y); ctx.lineTo(aim.x + 1.1, aim.y); ctx.moveTo(aim.x, aim.y - 1.1); ctx.lineTo(aim.x, aim.y + 1.1); ctx.stroke();
  }
}

function drawParticles() {
  for (const p of particles) {
    const a = Math.max(0, p.life);
    if (p.type === 'dust') { ctx.fillStyle = `rgba(214,198,170,${a * 0.5})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (2.4 - a * 1.4), 0, 7); ctx.fill(); }
    else if (p.type === 'smoke') { ctx.fillStyle = `rgba(60,56,54,${a * 0.55})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (2.2 - a * 1.2), 0, 7); ctx.fill(); }
    else if (p.type === 'water') { ctx.fillStyle = `rgba(215,238,250,${a})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 1.3, 0, 7); ctx.fill(); }
    else if (p.type === 'star') { ctx.fillStyle = `rgba(255,214,60,${a})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 0.7, 0, 7); ctx.fill(); }
    else if (p.type === 'ring') { ctx.strokeStyle = `rgba(255,240,210,${a * 0.8})`; ctx.lineWidth = 0.35 * a; ctx.beginPath(); ctx.arc(p.x, p.y, (1 - a) * 6 + 0.5, 0, 7); ctx.stroke(); }
    else if (p.type === 'crown') {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot + p.life * 9); ctx.scale(1.3, -1.3); ctx.fillStyle = '#f2c230'; ctx.strokeStyle = OUT; ctx.lineWidth = 0.03;
      ctx.beginPath(); ctx.moveTo(-0.19, 0.08); ctx.lineTo(-0.19, -0.08); ctx.lineTo(-0.095, 0); ctx.lineTo(0, -0.13); ctx.lineTo(0.095, 0); ctx.lineTo(0.19, -0.08); ctx.lineTo(0.19, 0.08); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    } else if (p.type === 'wood' || p.type === 'stone' || p.type === 'confetti') {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot + p.life * 6); ctx.globalAlpha = Math.min(1, a * 2);
      ctx.fillStyle = p.type === 'confetti' ? `hsl(${p.hue * 360 | 0},85%,60%)` : p.type === 'wood' ? (p.hue > 0.5 ? '#c8935a' : '#8a5a2c') : (p.hue > 0.5 ? '#b8b5aa' : '#7d7a72');
      ctx.fillRect(-p.size, -p.size * 0.3, p.size * 2, p.size * 0.6); ctx.restore();
    }
  }
}

let confetti = 0, rings = [];
function drawRings(dt) { // sound waves off the bell
  for (const r of rings) { r.t += dt; for (let i = 0; i < 3; i++) { const k = r.t * 1.1 - i * 0.18; if (k <= 0 || k > 1) continue; ctx.strokeStyle = `rgba(255,224,138,${(1 - k) * 0.8})`; ctx.lineWidth = 0.12; ctx.beginPath(); ctx.arc(r.x, r.y, 0.5 + k * 5, 0, 7); ctx.stroke(); } }
  rings = rings.filter((r) => r.t < 1.6);
}
function drawConfetti(dt) { // a shower of paper when a king falls
  if (confetti <= 0) return; confetti -= dt;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const t = 3.5 - confetti, cols = ['#ffd34d', '#ff6a5a', '#6ab0ff', '#8be28b', '#ffffff', '#ff9de0'];
  ctx.globalAlpha = Math.min(1, confetti / 0.8);
  for (let i = 0; i < 110; i++) {
    const x = hash(i) * W + Math.sin(t * 2 + i) * 30, y = -40 - hash(i + 5) * H * 0.7 + t * (240 + hash(i + 9) * 260), a = t * (3 + hash(i + 1) * 5) + i;
    ctx.fillStyle = cols[i % cols.length]; ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillRect(-5, -2.5 * Math.cos(a * 1.3), 10, 5 * Math.cos(a * 1.3)); ctx.restore();
  }
  ctx.globalAlpha = 1;
}
function drawWind() { // streaks of air so the wind can be seen as well as read
  const w = sim.wind || 0; if (!w) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const sp = (120 + hash(i) * 140) * w, x = (((hash(i + 3) * W * 1.4 + now * sp) % (W + 200)) + W + 200) % (W + 200) - 100, y = H * (0.08 + hash(i + 11) * 0.62) + Math.sin(now * 2 + i) * 6, L = 26 + hash(i + 5) * 40;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + L * 0.5 * Math.sign(w), y - 3, x + L * Math.sign(w), y); ctx.stroke();
  }
  ctx.lineCap = 'butt';
}
function drawOverlay() { // screen space: numbers, king health, weather, vignette
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const s of [-1, 1]) {
    const k = sim.kings[s]; if (!k || k.gone) continue;
    const since = sim.time - (k.lastHurt ?? -99), a = k.hp <= 30 ? 0.8 : 0.8 * clamp(4 - since, 0, 1);
    if (a <= 0) continue;
    const w = clamp(cam.z * 1.6, 36, 90), h = Math.max(4, w * 0.11), p = toScreen(k.x, k.y - 0.75), x = p.x - w / 2, y = p.y + 6;
    ctx.globalAlpha = a; ctx.fillStyle = 'rgba(30,22,14,.85)'; ctx.beginPath(); ctx.roundRect(x - 2, y - 2, w + 4, h + 4, 4); ctx.fill();
    ctx.fillStyle = k.hp > k.maxHp / 2 ? '#58b84a' : k.hp > k.maxHp / 4 ? '#e2a630' : '#d0402e';
    if (k.hp > 0) { ctx.beginPath(); ctx.roundRect(x, y, (w * k.hp) / k.maxHp, h, 2); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  for (const t of texts) {
    const p = toScreen(t.x, t.y + (t.bubble ? 0 : (1 - t.life) * 2.5)), px = (16 + cam.z * 0.5) * t.size * (1 + Math.max(0, t.life - 0.85) * 3);
    ctx.globalAlpha = Math.min(1, t.life * 2.5);
    if (t.bubble) {
      const q = toScreen(t.x, t.y); ctx.font = 'italic bold 15px Georgia, serif'; const tw = ctx.measureText(t.text).width + 18, bx = clamp(q.x, tw / 2 + 6, W - tw / 2 - 6);
      ctx.fillStyle = '#fffaf0'; ctx.strokeStyle = '#2a1a0c'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(bx - tw / 2, q.y - 30, tw, 26, 9); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(q.x - 5, q.y - 5); ctx.lineTo(q.x, q.y + 4); ctx.lineTo(q.x + 5, q.y - 5); ctx.fill();
      ctx.fillStyle = '#2a1a0c'; ctx.fillText(t.text, bx, q.y - 12); continue;
    }
    ctx.font = `bold ${px}px Georgia, serif`;
    const hw = ctx.measureText(t.text).width / 2 + 8, tx = clamp(p.x, hw, Math.max(hw, W - hw)), ty = Math.max(p.y, 96); // keep words on the screen and clear of the HUD
    ctx.lineWidth = px * 0.22; ctx.strokeStyle = '#2a1a0c'; ctx.strokeText(t.text, tx, ty); ctx.fillStyle = t.color; ctx.fillText(t.text, tx, ty);
  }
  ctx.globalAlpha = 1;
  if (!P.snow && !P.rain && !P.fog && !P.fireflies) { // petals by day, leaves and embers towards evening
    const warm = P.stars > 0.1, n = 26, w = (sim.wind || 0) * 40;
    for (let i = 0; i < n; i++) {
      const sp = 22 + hash(i + 3) * 30, x = ((hash(i) * W * 1.3 + now * (18 + hash(i + 7) * 22 + w) + Math.sin(now * 0.9 + i) * 26 - cam.x * cam.z * 0.12) % (W + 40) + W + 40) % (W + 40) - 20, y = (hash(i + 40) * H + now * sp) % (H * 0.86), a = now * (1.2 + hash(i + 2)) + i, r = 2.4 + hash(i + 9) * 2.4;
      ctx.fillStyle = warm ? `rgba(255,${150 + (i % 3) * 30},90,.75)` : i % 4 ? 'rgba(255,214,228,.8)' : 'rgba(255,255,255,.8)';
      ctx.beginPath(); ctx.ellipse(x, y, r, r * (0.35 + 0.3 * Math.abs(Math.sin(a))), a, 0, 7); ctx.fill();
    }
  }
  if (P.snow) {
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    for (let i = 0; i < 150; i++) { const sp = 30 + hash(i + 3) * 45, x = ((hash(i) * W * 1.2 + Math.sin(now * 0.6 + i) * 30 - cam.x * cam.z * 0.1) % W + W) % W, y = (hash(i + 40) * H + now * sp) % H, r = 1 + hash(i + 9) * 2.2; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
  }
  if (P.fog) for (let i = 0; i < 7; i++) {
    const y = H * (0.3 + hash(i) * 0.5), w = W * (0.5 + hash(i + 4) * 0.5), x = ((hash(i + 8) * W * 2 + now * (10 + hash(i) * 16)) % (W + w * 2)) - w;
    const fg = ctx.createRadialGradient(x, y, 0, x, y, w); fg.addColorStop(0, 'rgba(238,240,236,.3)'); fg.addColorStop(1, 'rgba(238,240,236,0)');
    ctx.fillStyle = fg; ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.3); ctx.translate(-x, -y); ctx.fillRect(x - w, y - w, w * 2, w * 2); ctx.restore();
  }
  if (P.rain) {
    ctx.strokeStyle = 'rgba(200,215,235,.32)'; ctx.lineWidth = 1.1; ctx.beginPath();
    for (let i = 0; i < 170; i++) { const x = ((hash(i) * W * 1.4 - now * 260 * (0.8 + hash(i + 3) * 0.4)) % (W + 80) + W + 80) % (W + 80) - 40, y = ((hash(i + 40) * H + now * 1150 * (0.8 + hash(i + 5) * 0.4)) % H); ctx.moveTo(x, y); ctx.lineTo(x - 6, y + 24); }
    ctx.stroke();
    if (bolt > 0) { ctx.fillStyle = `rgba(225,235,255,${bolt * 0.55})`; ctx.fillRect(0, 0, W, H); }
  }
  if (flash > 0.01) { ctx.fillStyle = `rgba(255,240,210,${flash})`; ctx.fillRect(0, 0, W, H); }
  const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.75);
  v.addColorStop(0, 'rgba(10,6,2,0)'); v.addColorStop(1, `rgba(10,6,2,${slowT > 0 || phase === 'ending' || phase === 'replay' ? 0.7 : 0.42})`);
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  if (phase === 'replay') { ctx.fillStyle = Math.sin(now * 6) > 0 ? '#ff5a4a' : 'rgba(255,90,74,.35)'; ctx.beginPath(); ctx.arc(34, H * 0.09 + 26, 7, 0, 7); ctx.fill(); ctx.fillStyle = '#fff3cf'; ctx.font = 'bold 18px Georgia, serif'; ctx.textAlign = 'left'; ctx.fillText('REPLAY', 48, H * 0.09 + 32); ctx.textAlign = 'center'; }
  if (phase === 'ending' || phase === 'intro' || phase === 'replay') { const b = H * 0.09 * (phase === 'intro' ? clamp(introT, 0, 1) : phase === 'replay' ? 1 : clamp(2.4 - endT, 0, 1)); ctx.fillStyle = '#0b0705'; ctx.fillRect(0, 0, W, b); ctx.fillRect(0, H - b, W, b); }
}

// ---------- main loop ----------
let last = performance.now(), acc = 0, frame = 0;
function tick(t) {
  const dt = Math.min(0.05, (t - last) / 1000); last = t; frame++;
  requestAnimationFrame(tick);
  const t0 = performance.now();
  if (!paused) update(dt);
  const t1 = performance.now();
  render();
  perf.u += t1 - t0; perf.r += performance.now() - t1; perf.n++;
}
const perf = { u: 0, r: 0, n: 0 }; // frame cost, for tuning: window.__game.perf
function update(dt) {
  now += dt;
  if (slowT > 0) slowT -= dt;
  const ts = slowT > 0 ? 0.22 : 1;
  setTimeScale(ts);
  if (mouse.mode === 'obj') {
    const p = toWorld(mouse.x, mouse.y); sim.moveDrag(mouse.side, p.x, p.y);
    const h = sim.hands[mouse.side];
    if (h) h.spin = mouse.spin; else endDrag();
  }
  const live = phase === 'play' || (G.mode === 'attract' && !winner);
  if (live) for (const g of gunners) g.update(dt * ts);
  if (live && G.mode !== 'sandbox') supply(dt * ts);
  if (hitStop > 0) hitStop -= dt; else if (phase !== 'replay') acc += dt * ts;
  for (let n = 0; acc >= DT && n < 8; n++, acc -= DT) sim.step();
  for (const f of fires) { // lingering fire where a keg went off
    f.t -= dt * ts; const k = clamp(f.t / 7, 0, 1);
    if (Math.random() < k * 0.9) part('fire', f.x + rnd(1.1, -1.1) * k, f.y + rnd(0.3), rnd(0.5, -0.5), rnd(2.4, 0.8), { g: -2, decay: rnd(2.6, 1.4), size: rnd(0.55, 0.2) * (0.5 + k) });
    if (Math.random() < 0.25) part('smoke', f.x + rnd(0.8, -0.8), f.y + 0.6, rnd(0.6, -0.3), rnd(2.2, 1), { g: -1.2, decay: 0.32, size: rnd(0.7, 0.35) });
  }
  fires = fires.filter((f) => f.t > 0);
  if (acc > DT * 8) acc = 0;
  if (live) { tendCradle(); updateBalloon(dt * ts); }
  for (const o of sim.objects) if (o.splitAt && sim.time >= o.splitAt) { o.splitAt = 0; if (!o.gone && o.flying) { sim.split(o); fx('poof', o.x, o.y); } }
  sim.wind = G.wind ? G.wind * (0.8 + 0.2 * Math.sin(sim.time * 0.3)) : 0;
  handleEvents();
  updateFolk(dt * ts);
  updateAim();
  tutorial(dt);
  if (hintTimer > 0 && (hintTimer -= dt) <= 0) $('hint').classList.remove('on');

  if (phase === 'play' && G.mode !== 'sandbox') stats.t += dt * ts;
  if (phase === 'play' && G.mode === 'versus' && (turnT -= dt) <= 0) { // pass the mouse
    endDrag(); ME = -ME; turnT = TURN; hover = null; ammoUi();
    banner(`<span style="color:${ME < 0 ? '#9cc0ff' : '#ff9d94'}">${ME < 0 ? 'Blue' : 'Red'}'s turn</span>`, 900); sfx('horn', { power: 0.3, rate: ME < 0 ? 1 : 1.2 });
  }
  if (phase === 'intro' && (introT -= dt) <= 0) { phase = 'play'; sfx('horn'); banner('Fight!', 900); if (tut < 0) hint(G.mode === 'versus' ? `Blue starts. You have <b>${TURN} seconds</b> each turn, then the mouse passes to the other king.` : G.noArc ? 'Fog! Only the start of your aim line shows. Watch where each shot lands and adjust.' : 'Pick your shot with <b>1-6</b>. Lift a boulder high over the short end of the arm and let go. <b>Click while the shot flies</b> to slam it down.', 9); }
  if ((phase === 'play' || phase === 'ending') && frame % 2 === 0 && G.mode !== 'sandbox') {
    rec.push(sim.objects.map((o) => ({ kind: o.kind, k: o.k, x: o.x, y: o.y, angle: o.angle, seed: o.seed, dmg: o.dmg, side: o.side, hp: o.hp, maxHp: o.maxHp, dead: o.dead, hurtT: o.hurtT, cup: o.cup, flying: o.flying })));
    if (rec.length > 170) rec.shift();
  }
  if (phase === 'ending' && (endT -= dt) <= 0) {
    replayHit = rec.findIndex((f) => f.some((o) => o.kind === 'king' && o.side === -winner && o.dead));
    if (replayHit < 20 || rec.length < 60) finish();
    else { phase = 'replay'; replayI = Math.max(0, replayHit - 75); particles = []; trail = []; texts = []; slowT = 0; banner('<small>Replay</small>', 1200); sfx('whoosh', { power: 0.4, rate: 0.7 }); }
  }
  if (phase === 'replay') {
    const before = replayI; replayI += dt * 30 * (Math.abs(replayI - replayHit) < 14 ? 0.3 : 0.75);
    scene = rec[Math.min(rec.length - 1, Math.floor(replayI))];
    if (before < replayHit && replayI >= replayHit) { const k = scene.find((o) => o.kind === 'king' && o.side === -winner); if (k) { burst(k.x, k.y + 0.5, 16, 'star', 5); for (let i = 0; i < 3; i++) part('crown', k.x, k.y + 0.7, rnd(2, -2), rnd(9, 6), { decay: 0.25, size: 0.3, g: 15 }); fx('dust', k.x, k.y, 6); } shake = 0.5; sfx('hurt', { power: 1 }); sfx('thud', { power: 1 }); }
    for (const o of scene) if (o.flying && frame % 2 === 0) trail.push({ x: o.x, y: o.y, life: 1, keg: o.kind === 'keg' });
    if (replayI >= rec.length - 1 || replayI > replayHit + 45) { scene = null; finish(); }
  }
  if (G.mode === 'attract' && (winner ? (attractT -= dt) <= 0 : (attractT += dt) > 150)) attract();
  if (P.rain) { bolt = Math.max(0, bolt - dt * 3); if (Math.random() < dt * 0.12) { bolt = 1; setTimeout(() => sfx('boom', { power: 0.35, rate: 0.6 }), 400 + Math.random() * 900); } }

  // camera
  const tgt = { ...view };
  const k = winner && sim.kings[-winner];
  if (phase === 'intro') { const f = clamp(introT / 3.4, 0, 1), e = f * f * (3 - 2 * f); tgt.x = view.x + (gap / 2 + 15 - view.x) * e; tgt.z = view.z * (1 + 1.2 * e); tgt.y = view.y + (4 - view.y) * e; cam.x = tgt.x; cam.y = tgt.y; cam.z = tgt.z; }
  else if (phase === 'replay' && scene) {
    const kk = scene.find((o) => o.kind === 'king' && o.side === -winner), fl = kk && scene.filter((o) => o.flying && Math.abs(o.x - kk.x) < 16 && (o.x - kk.x) * winner > -1).sort((a, b) => Math.abs(a.x - kk.x) - Math.abs(b.x - kk.x))[0];
    if (kk) { const cx = fl && replayI < replayHit ? (kk.x * 0.45 + fl.x * 0.55) : kk.x, cy = fl && replayI < replayHit ? (kk.y + fl.y) / 2 : kk.y; tgt.x = cx; tgt.y = cy + 1.5; tgt.z = fitZ() * (fl && replayI < replayHit ? 1.7 : 2.5); }
  }
  else if ((phase === 'ending' || (G.mode === 'attract' && winner)) && k && !k.gone) { tgt.x = k.x; tgt.y = k.y + 1.5; tgt.z = fitZ() * 2.6; }
  else if (shot && mouse.mode !== 'obj') {
    if (shot.flying && !shot.gone) { shotT = now; shotAt = { x: shot.x + shot.vx * 0.3, y: shot.y, far: Math.abs(shot.x) < gap / 2 + 3 || Math.sign(shot.x) !== shot.from } ; }
    if (now - shotT > 1.5 || !shotAt) shot = null;
    else if (shotAt.far && shotAt.y < 16 && view.z < fitZ() * 1.2) { const tk = shot && sim.kings[-shot.from], on = tk && !tk.gone && Math.sign(shotAt.x) === Math.sign(tk.x) && Math.abs(shotAt.x) > gap / 2; tgt.z = fitZ() * (on ? 2 : 1.6); tgt.x = on ? clamp((shotAt.x + tk.x * 2) / 3, -gap / 2 - 14, gap / 2 + 14) : clamp(shotAt.x, -gap / 2 - 13, gap / 2 + 13); tgt.y = (0.24 * H) / tgt.z + Math.max(0, shotAt.y - 10) * 0.5; }
  }
  const e = 1 - Math.exp(-dt * (shot ? 3.5 : 6));
  cam.x += (tgt.x - cam.x) * e; cam.y += (tgt.y - cam.y) * e; cam.z += (tgt.z - cam.z) * e;

  for (const o of sim.objects) if (o.flying && frame % 2 === 0) trail.push({ x: o.x, y: o.y, life: 1, keg: o.kind === 'keg' });
  for (const o of sim.objects) if (o.kind === 'keg' && o.flying && Math.random() < 0.5) part('spark', o.x, o.y, rnd(2, -2), rnd(3, 0), { decay: 2, size: 0.05 });
  for (const p of particles) {
    p.life -= dt * ts * p.decay * (p.type === 'dust' ? 1 : 0.9); p.x += p.vx * dt * ts; p.y += p.vy * dt * ts;
    if (p.type === 'dust' || p.type === 'smoke' || p.type === 'fire') { p.vx *= 0.94; p.vy *= 0.94; }
    p.vy -= p.g * dt * ts;
  }
  particles = particles.filter((p) => p.life > 0);
  for (const p of trail) p.life -= dt * 0.9;
  trail = trail.filter((p) => p.life > 0);
  for (const p of texts) p.life -= dt * (p.bubble ? 0.45 : 0.7);
  texts = texts.filter((p) => p.life > 0);
  shake *= Math.exp(-dt * 8); flash *= Math.exp(-dt * 7);

  if (G.mode !== 'attract' && frame % 6 === 0) {
    for (const [s, id] of [[-1, 'hpL'], [1, 'hpR']]) { const kk = sim.kings[s], f = kk ? kk.hp / kk.maxHp : 0; const el = $(id); el.style.width = f * 100 + '%'; el.className = f > 0.5 ? '' : f > 0.25 ? 'mid' : 'low'; $(id + 'n').textContent = Math.ceil(kk ? kk.hp : 0); }
    { const w = sim.wind || 0, n = Math.max(1, Math.round(Math.abs(w) / 0.6)); $('wind').textContent = G.wind ? (w < 0 ? '\u25c0'.repeat(n) + ' wind' : 'wind ' + '\u25b6'.repeat(n)) : ''; }
    $('clock').textContent = G.mode === 'versus' ? `${ME < 0 ? '◀ Blue' : 'Red ▶'} · ${Math.max(0, Math.ceil(turnT))}` : `${Math.floor(stats.t / 60)}:${String(Math.floor(stats.t % 60)).padStart(2, '0')}`;
  }
}
function render() {
  drawSky();
  const sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake;
  ctx.setTransform(dpr * cam.z, 0, 0, -dpr * cam.z, dpr * (W / 2 - (cam.x + sx) * cam.z), dpr * (H / 2 + (cam.y + sy) * cam.z));
  drawCastle(-1); drawCastle(1);
  drawVillage();
  drawTerrain();
  drawPillar();
  drawGorge();
  drawProps();
  drawFolk();
  drawShadows();
  drawTrail();
  if (!scene) drawBalloon();
  const held = scene ? [] : Object.values(sim.hands).filter(Boolean).map((h) => h.obj);
  for (const o of scene || sim.objects) if (!held.includes(o)) drawObject(o, false);
  drawAxles();
  for (const o of held) if (!o.gone) drawObject(o, true);
  if (hover && !hover.gone && !mouse.mode && !sim.held(hover)) { ctx.strokeStyle = 'rgba(255,245,170,.95)'; ctx.lineWidth = 0.07; ctx.beginPath(); ctx.arc(hover.x, hover.y, (hover.k.r || Math.hypot(hover.k.hx, hover.k.hy)) + 0.14, 0, 7); ctx.stroke(); }
  drawParticles();
  drawRings(1 / 60);
  if (P.amb) { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = P.amb; ctx.fillRect(cam.x - W / cam.z, cam.y - H / cam.z, (2 * W) / cam.z, (2 * H) / cam.z); ctx.globalCompositeOperation = 'source-over'; }
  drawLights();
  if (!scene) drawHands();
  drawGuides();
  if (G.mode !== 'sandbox') drawForeground();
  drawWind();
  drawOverlay();
  drawConfetti(1 / 60);
}

await initPhysics();
resize();
attract();
cam.x = view.x; cam.y = view.y; cam.z = view.z;
music('menu');
const q = new URLSearchParams(location.search); // test hooks
if (q.get('level')) start({ ...LEVELS[+q.get('level') - 1], mode: 'campaign' });
if (q.get('sky')) P = SKIES[q.get('sky')];
window.__game = { perf, get aim() { return aim; }, popBalloon, get balloon() { return balloon; }, set balloonT(v) { balloonT = v; }, get dbg() { return { shot: shot && { kind: shot.kind, from: shot.from, flying: shot.flying, x: shot.x }, shotAt, dt: now - shotT, mode: mouse.mode, vz: view.z, fz: fitZ(), cz: cam.z }; }, get sim() { return sim; }, get G() { return G; }, get phase() { return phase; }, get stats() { return stats; }, cam, view, start, LEVELS, skip() { introT = 0; }, fx, toScreen };
requestAnimationFrame(tick);
document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-ammo]'); if (b) pickAmmo(b.dataset.ammo); });
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-up]'); if (!b) return;
  const k = b.dataset.up, t = save.up[k], c = UP_COST[t];
  if (t >= 3 || save.gold < c) return;
  save.gold -= c; save.up[k] = t + 1; persist(); sfx('star'); buildMenus();
});
