import { initPhysics } from './sim/world.js';
import { DT, MIN_SPEED, MAX_SPEED, AMMO } from './sim/defs.js';
import { Match, campaignConfig, RANKS, PLAYER, FOE } from './game/match.js';
import { LEVELS, ACT_NAMES, PER_ACT } from './game/levels.js';
import { CASTLE_NAMES } from './sim/castles.js';
import { loadAfter, throwAt, releasePoint, LATEST, SWING_TIME } from './game/treb.js';
import { campaignMap } from './ui/map.js';
import { View } from './game/view.js';
import { conquestConfig } from './game/conquest.js';
import { PIECES, placement, fortifyFor } from './game/build.js';
import { THEMES } from './render/themes.js';
import { TEAM } from './render/sprites.js';
import { clamp } from './render/util.js';
import { ammoIcon } from './ui/icons.js';
import { sfx, unlockAudio, startMusic, setAmbience, toggleMute, isMuted, toggleMusic, isMusicOn } from './audio/index.js';

const canvas = document.getElementById('game');
const hud = document.getElementById('hud');
const screen = document.getElementById('screen');

await initPhysics();
try { await Promise.all([document.fonts.load('900 60px Cinzel'), document.fonts.load('700 20px Cinzel')]); } catch { /* fallback serif */ }
const view = new View(canvas);

let match = null, mode = 'menu', setup = null, paused = false, ended = false, demoTimer = 0;
const duel = { skill: 0.5, field: 'noon', castle: 'keep', fortify: true, pace: 'turns' };

// ---------- progress ----------
const load = () => { try { return JSON.parse(localStorage.getItem('kingfall.stars')) || {}; } catch { return {}; } };
const rank = () => (RANKS[localStorage.getItem('kingfall.rank')] ? localStorage.getItem('kingfall.rank') : 'knight');
const machine = () => (localStorage.getItem('kingfall.throw') === 'sling' ? 'sling' : 'treb');
const saveStars = (id, n) => { const p = load(); p[id] = Math.max(n, p[id] || 0); localStorage.setItem('kingfall.stars', JSON.stringify(p)); };

// ---------- little DOM helpers ----------
function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) e[k] = v;
    else if (k === 'html') e.innerHTML = v;
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat().filter((x) => x != null && x !== false));
  return e;
}
const button = (label, onclick, cls = '') => el('button', { class: `btn ${cls}`, onclick: () => { unlockAudio(); sfx.click(); onclick(); } }, label);
const page = (cls, ...kids) => { screen.replaceChildren(el('div', { class: `page ${cls}` }, ...kids)); };
const stars = (n) => el('div', { class: 'stars', html: '★'.repeat(n) + `<i>${'★'.repeat(3 - n)}</i>` });
function banner(text) {
  document.getElementById('banner')?.remove();
  const b = el('div', { id: 'banner' }, text);
  document.body.append(b);
  setTimeout(() => b.remove(), 2400);
}

// ---------- matches ----------
function newMatch(cfg, theme, opts) {
  match?.dispose();
  match = new Match({ ...cfg, release: machine() === 'treb' ? releasePoint() : null });
  build = null;
  view.ghost = null;
  hud.hidden = mode === 'menu';
  canvas.classList.remove('build');
  view.levelIndex = null;
  view.trebuchet = machine() === 'treb';
  hands = null;
  view.attach(match, theme, opts);
  setAmbience(theme);
  paused = false;
  ended = false;
  cancelAim();
}

const FIELDS = {
  noon: { name: 'Green Vale', gap: 27, wind: 0 },
  sunset: { name: 'Ember Pass', gap: 32, wind: 1.2 },
  snow: { name: 'Frost Reach', gap: 29, wind: -1, heights: [2, -1] },
  storm: { name: 'Stormbreak', gap: 32, wind: 2.8 },
  night: { name: 'Moonlit Chasm', gap: 37, wind: 0, obstacles: [{ x: 0, y: -14, w: 6, h: 44 }] },
};
const ARSENAL = { stone: 99, cluster: 3, fire: 3, bomb: 2, iron: 2, cow: 3, bees: 2 };

function demo() {
  const keys = Object.keys(FIELDS);
  const theme = ['sunset', 'night', 'dawn', 'dusk'][(Math.random() * 4) | 0];
  const f = FIELDS[keys[(Math.random() * 3) | 0]];
  const castles = Object.keys(CASTLE_NAMES);
  const pick = () => castles[(Math.random() * castles.length) | 0];
  newMatch({
    ...f, wind: 0, seed: 1 + ((Math.random() * 1e6) | 0),
    sides: { '-1': { castle: pick(), ammo: ARSENAL, ai: 0.6 }, 1: { castle: pick(), ammo: ARSENAL, ai: 0.6 } },
  }, theme, { quiet: true });
  demoTimer = 0;
}

function mainMenu() {
  mode = 'menu';
  hud.hidden = true;
  if (!match || !view.quiet) demo();
  startMusic('calm');
  page('',
    el('div', { class: 'title' }, 'KINGFALL'),
    el('div', { class: 'tagline' }, 'Draw back. Let fly. Bring down a crown.'),
    button('Campaign', levelSelect, 'big'),
    button('Conquest', () => startConquest(), 'big'),
    button('Duel the computer', () => duelSetup(false), 'big'),
    button('Two players', () => duelSetup(true), 'big'),
    button('Workshop', workshop, 'big ghost'),
    el('div', { class: 'row' }, button(machine() === 'treb' ? 'Machine: Trebuchet' : 'Machine: Slingshot', () => { localStorage.setItem('kingfall.throw', machine() === 'treb' ? 'sling' : 'treb'); demo(); mainMenu(); }, 'small ghost'),
      button('How to play', howTo, 'small ghost'), musicButton(), muteButton()),
  );
}

function muteButton() {
  const b = button(isMuted() ? 'Sound: off' : 'Sound: on', () => { b.textContent = toggleMute() ? 'Sound: off' : 'Sound: on'; }, 'small ghost');
  return b;
}

function musicButton() {
  const label = () => (isMusicOn() ? 'Music: on' : 'Music: off');
  const b = button(label(), () => { toggleMusic(); b.textContent = label(); }, 'small ghost');
  return b;
}

function howTo() {
  page('shade',
    el('h2', {}, 'How to play'),
    el('div', { class: 'panel help', html: `
      <h3>The trebuchet</h3>Hold to tumble rocks into the counterweight: more rocks, longer throw. Let go and the great arm swings. Click again to loose the sling: early goes high, late goes flat, and too late hammers your own doorstep. With keys: hold Space, release, press again. (The menu can swap back to a drag-to-aim slingshot.)
      <h3>Strike</h3>While a shot is flying, click (or press Space) to use its trick.
      ${['stone', 'cluster', 'fire', 'bomb', 'iron', 'cow', 'bees'].map((k) => `<div class="ammo-line"><img src="${ammoIcon(k)}" alt=""> <b>${AMMO[k].name}</b> ${AMMO[k].hint.replace('Click in flight: ', '— ')}</div>`).join('')}
      <h3>Win</h3>Bring down the enemy king: hit him, drop his castle on him, set him alight, or knock him into the gorge.
      <h3>Camera</h3>Scroll to zoom, right-drag to look around. number keys pick ammunition, R restarts, Esc pauses, M mutes everything, N turns just the music off.` }),
    button('Back', mainMenu, 'ghost'),
  );
}

let shownAct = null;
const mapFits = () => innerWidth >= 760 && innerHeight >= 560;
// turning the phone or resizing the window swaps between map and list
addEventListener('resize', () => {
  if (screen.querySelector(mapFits() ? '.campaign.as-list' : '.campaign.as-map')) levelSelect();
});

function levelSelect(act) {
  const got = load();
  const open = (i) => i === 0 || got[LEVELS[i].id] > 0 || got[LEVELS[i - 1].id] > 0; // won levels stay open when new ones are added
  const pick = (i) => { unlockAudio(); sfx.click(); playLevel(i); };
  const total = LEVELS.reduce((n, lv) => n + (got[lv.id] || 0), 0);
  // small screens get a plain list, where the names stay readable
  // start on the act holding the furthest open siege
  act ??= shownAct ?? Math.floor(LEVELS.reduce((far, _, i) => (open(i) ? i : far), 0) / PER_ACT);
  shownAct = act;
  const first = act * PER_ACT, levels = LEVELS.slice(first, first + PER_ACT);
  const list = () => el('div', { class: 'levels' }, levels.map((lv, i) => el('button', { class: 'panel card', disabled: !open(first + i), onclick: () => pick(first + i) },
    el('div', { class: 'num' }, open(first + i) ? String(first + i + 1) : '🔒'), el('div', { class: 'name' }, lv.name), stars(got[lv.id] || 0))));
  page(`shade campaign ${mapFits() ? 'as-map' : 'as-list'}`,
    el('h2', {}, 'Campaign'),
    el('div', { class: 'tagline' }, `★ ${total} of ${LEVELS.length * 3}`),
    el('div', { class: 'seg' }, Object.entries(RANKS).map(([k, r]) => button(r.name, () => { localStorage.setItem('kingfall.rank', k); levelSelect(); }, `small ghost ${rank() === k ? 'on' : ''}`))),
    el('div', { class: 'seg' }, ACT_NAMES.map((name, i) => button(`Act ${name}`, () => levelSelect(i), `small ghost ${i === act ? 'on' : ''}`))),
    mapFits() ? campaignMap(levels, got, (i) => open(first + i), el, (i) => pick(first + i), first, act === ACT_NAMES.length - 1) : list(),
    button('Back', mainMenu, 'ghost'),
  );
}

function playLevel(i) {
  shownAct = Math.floor(i / PER_ACT);
  mode = 'campaign';
  setup = () => playLevel(i);
  const lv = LEVELS[i];
  newMatch(campaignConfig(lv, rank()), lv.theme);
  view.levelIndex = i;
  // the first siege that fires back, above Squire, says so
  const warn = lv.id === 'the-wall' && match.cfg.helm;
  startHud(lv.name, warn ? 'They shoot back. A king\'s helm means no single shot can kill him: hit twice.' : i === 0 && view.trebuchet ? 'Hold to load rocks, let go to swing, click to loose. Topple the red king.' : lv.tip);
  banner(lv.name);
}

// ---------- conquest: castle after castle until the ammunition runs out ----------
const THEME_ORDER = ['dawn', 'noon', 'sunset', 'dusk', 'night', 'snow', 'storm'];
let run = null;
const best = () => +(localStorage.getItem('kingfall.best') || 0);
function startConquest(seed = 1 + ((Math.random() * 1e6) | 0)) {
  run = { seed, round: 0, score: 0, ammo: { stone: 7, cluster: 1, fire: 1, bomb: 1, iron: 1, cow: 1, bees: 1 } };
  siege();
}
function siege() {
  mode = 'conquest';
  setup = () => startConquest();
  const theme = THEME_ORDER[run.round % THEME_ORDER.length];
  newMatch(conquestConfig(run.round, { ...run.ammo }, run.seed), theme);
  if (!(match.sides[PLAYER].ammo[match.sides[PLAYER].selected] > 0)) match.select(Object.keys(run.ammo).find((k) => run.ammo[k] > 0));
  const title = `Conquest · Castle ${run.round + 1}`;
  startHud(title, run.round === 0 ? 'Every fallen king pays in ammunition. How far can you march?' : 'Spare shots carry over. Shoot balloons for more.');
  banner(`Castle ${run.round + 1}`);
}
// called once the dust has settled on a finished castle
function conquestResult() {
  const m = match;
  run.score += m.score;
  run.ammo = { ...m.sides[PLAYER].ammo };
  const record = run.score > best();
  if (record) localStorage.setItem('kingfall.best', String(run.score));
  if (m.winner === PLAYER) {
    const special = ['cluster', 'fire', 'bomb', 'iron'][(Math.random() * 4) | 0];
    const stones = m.sides[PLAYER].shots <= 1 ? 4 : 3;
    run.ammo.stone += stones;
    run.ammo[special] += 1;
    run.round++;
    sfx.win();
    page('shade', el('h2', {}, `Castle ${run.round} has fallen`),
      el('div', { class: 'tagline' }, `Spoils: +${stones} boulders, +1 ${AMMO[special].name.toLowerCase()}${m.sides[PLAYER].shots <= 1 ? ' (one-shot bonus)' : ''}`),
      el('div', { class: 'tagline' }, `Score ${run.score.toLocaleString('en')}`),
      el('div', { class: 'row' }, button('Retreat', mainMenu, 'ghost'), button('March on', siege, 'big')));
    return;
  }
  sfx.lose();
  page('shade', el('h2', {}, 'The march ends'),
    el('div', { class: 'tagline' }, `${run.round} castle${run.round === 1 ? '' : 's'} taken · score ${run.score.toLocaleString('en')}`),
    el('div', { class: 'tagline' }, record ? 'A new record!' : `Record: ${best().toLocaleString('en')}`),
    el('div', { class: 'row' }, button('Main menu', mainMenu, 'ghost'), button('March again', () => startConquest(), 'big')));
}

function duelSetup(two) {
  const seg = (key, options) => {
    const wrap = el('div', { class: 'seg' });
    for (const [value, label] of options) {
      wrap.append(button(label, () => {
        duel[key] = value;
        for (const c of wrap.children) c.classList.toggle('on', c.textContent === label);
      }, `small ghost ${duel[key] === value ? 'on' : ''}`));
    }
    return wrap;
  };
  page('shade',
    el('h2', {}, two ? 'Two players' : 'Duel'),
    el('div', { class: 'panel' },
      two ? null : [el('div', { class: 'label' }, 'Opponent'), seg('skill', [[0.2, 'Squire'], [0.5, 'Knight'], [0.82, 'Warlord']]),
        el('div', { class: 'label' }, 'Pace'), seg('pace', [['turns', 'Take turns'], ['blitz', 'Blitz (real time)']])],
      el('div', { class: 'label' }, 'Battlefield'), seg('field', Object.entries(FIELDS).map(([k, f]) => [k, f.name])),
      el('div', { class: 'label' }, 'Castles'), seg('castle', Object.entries(CASTLE_NAMES)),
      el('div', { class: 'label' }, 'Fortify before battle'), seg('fortify', [[true, 'Yes'], [false, 'No']]),
    ),
    el('div', { class: 'row' }, button('Back', mainMenu, 'ghost'), button('To battle!', () => playDuel(two), 'big')),
  );
}

function playDuel(two) {
  mode = two ? 'versus' : 'duel';
  setup = () => playDuel(two);
  const f = FIELDS[duel.field];
  newMatch({
    ...f, seed: 1 + ((Math.random() * 1e6) | 0), realtime: !two && duel.pace === 'blitz',
    sides: { '-1': { castle: duel.castle, ammo: ARSENAL }, 1: { castle: duel.castle, ammo: ARSENAL, ai: two ? null : duel.skill } },
  }, duel.field);
  if (duel.fortify) startBuild(PLAYER, 24);
  else beginBattle(f.name);
}

function beginBattle(name) {
  startHud(name, match.realtime ? 'No turns! Fire as soon as you are reloaded. Your shots can knock his out of the air.'
    : mode === 'versus' ? 'Blue fires first. Take turns.' : view.trebuchet ? 'Hold to load, let go to swing, click to loose.' : 'Drag anywhere to aim. Destroy the red king before he finds yours.');
  banner(name);
}

function workshop() {
  mode = 'workshop';
  setup = workshop;
  newMatch({ gap: 27, endless: true, sides: { '-1': { castle: null, ammo: { stone: 99, cluster: 99, fire: 99, bomb: 99, iron: 99, cow: 99, bees: 99 } }, 1: { castle: 'keep', ammo: {} } } }, 'dusk');
  startBuild(FOE, Infinity);
}

// ---------- working the trebuchet ----------
let hands = null; // { phase: 'load' | 'swing', held, s, load }
function takeHold(by) {
  if (hands?.phase === 'swing') return loose();
  if (hands || !humanTurn() || (match.realtime && !match.ready(PLAYER))) return;
  hands = view.machine = { by, side: match.turn, phase: 'load', held: 0, load: loadAfter(0), s: 0 };
  view.manual = 0;
  sfx.click();
}
function letGo(by) {
  if (hands?.phase !== 'load' || hands.by !== by || paused) return;
  hands.phase = 'swing';
  sfx.launch();
}
function dropHands() { hands = view.machine = null; view.aim = null; }
function loose() {
  const h = hands;
  if (!h || h.phase !== 'swing') return;
  const t = throwAt(match.world, h.side, h.s, h.load);
  dropHands();
  view.loosed[h.side] = { s: h.s, load: h.load, fresh: true };
  if (!match.fire(t.vx, t.vy, undefined, h.side, t.from)) return;
  view.lastPull[h.side] = { power: h.load, deg: t.deg, dx: 0, dy: 0 };
}
function workMachine(dt) {
  const h = hands;
  if (!h) return;
  if (!humanTurn() || h.side !== match.turn) return dropHands();
  if (h.phase === 'load') {
    const before = Math.floor(h.load * 9);
    h.load = loadAfter((h.held += dt));
    if (Math.floor(h.load * 9) > before) sfx.thud(5); // another rock into the basket
    return;
  }
  h.s += dt / SWING_TIME;
  if (h.s >= LATEST) return loose();
  const t = throwAt(match.world, h.side, h.s, h.load);
  view.aim = { side: h.side, vx: t.vx, vy: t.vy, origin: t.from, power: h.load, deg: t.deg, from: null };
}

// ---------- fortify / workshop building ----------
let build = null;
function startBuild(side, budget) {
  match.startBuild();
  build = { side, budget, kind: 'block', rotated: false, mine: new Map(), x: 0, y: 0, moving: false };
  canvas.classList.add('build');
  screen.replaceChildren();
  hud.hidden = false;
  drawBuildHud();
  banner(mode === 'workshop' ? 'Workshop' : `Fortify, ${TEAM[side].name}!`);
  buildCamera();
}
function buildCamera() {
  const w = match.world, s = build.side, a = w.at(s, 2), b = w.at(s, 31);
  view.cam.frame(Math.min(a, b), Math.max(a, b), w.ground(s), 17, 0.72);
  view.manual = 1e9;
}
function drawBuildHud() {
  const pal = el('div', { class: 'palette' },
    build.budget === Infinity ? null : el('span', { class: 'budget' }, `${build.budget} stone`),
    Object.entries(PIECES).filter(([k]) => mode === 'workshop' || k !== 'keg').map(([k, p]) =>
      button(build.budget === Infinity ? p.name : `${p.name} · ${p.cost}`, () => { build.kind = k; drawBuildHud(); }, `small ghost ${build.kind === k ? 'on' : ''}`)),
    button('Rotate', () => { build.rotated = !build.rotated; }, 'small ghost'),
    mode === 'workshop'
      ? [button('Test fire', endBuild, 'small'), button('Leave', mainMenu, 'small ghost')]
      : button('Ready!', endBuild, 'small'),
  );
  hud.replaceChildren(el('div', { class: 'tip' }, 'Click to place. Drag a piece to move it. Right-click removes your pieces. R rotates. Protect your king.'), pal);
}
function updateGhost() {
  view.ghost = null;
  if (!build || build.moving) return;
  const w = match.world;
  const wx = view.cam.worldX(build.x), wy = view.cam.worldY(build.y);
  if (w.pick(wx, wy)) return;
  const p = PIECES[build.kind];
  const g = placement(w, build.side, p, wx, wy, build.rotated);
  g.ok &&= p.cost <= build.budget;
  view.ghost = g;
}
function buildDown(e) {
  build.x = e.clientX; build.y = e.clientY; // a tap has no hover before it
  const w = match.world, wx = view.cam.worldX(e.clientX), wy = view.cam.worldY(e.clientY);
  const hit = w.pick(wx, wy);
  if (e.button === 2) {
    if (hit && (build.mine.has(hit.obj.id) || mode === 'workshop') && hit.obj.type !== 'king') {
      if (build.mine.has(hit.obj.id)) build.budget += build.mine.get(hit.obj.id);
      w._remove(hit.obj);
      sfx.wood();
      drawBuildHud();
    }
    return;
  }
  if (hit) { build.moving = !!w.grab(wx, wy, build.side); return; }
  updateGhost();
  const g = view.ghost, p = PIECES[build.kind];
  if (!g?.ok) return;
  const obj = w.addPiece(p.mat, g.x, g.y, p.w, p.h, build.rotated ? Math.PI / 2 : 0);
  build.budget -= p.cost;
  build.mine.set(obj.id, p.cost);
  view.fx.dust(g.x, g.y - g.h / 2, 5, 0.4);
  sfx.thud(6);
  drawBuildHud();
}
function endBuild() {
  const side = build.side;
  match.finishBuild();
  build = null;
  view.ghost = null;
  view.manual = 0;
  canvas.classList.remove('build');
  if (mode === 'versus' && side === PLAYER) { hud.replaceChildren(); startBuild(FOE, 24); return; }
  if (mode === 'duel' && fortifyFor(match.world, FOE, Math.round(8 + duel.skill * 20), Math.random)) match.world.settle(1);
  if (mode === 'workshop') {
    startHud('Workshop', 'Unlimited ammunition. Press B to go back to building.');
  } else beginBattle(FIELDS[duel.field].name);
}
function rebuild() {
  if (mode !== 'workshop' || build || match.phase !== 'aim') return;
  startBuild(FOE, Infinity);
}

// ---------- battle HUD ----------
let hudRefs = null, lastHudKey = '', tipTimer = 0;
function startHud(title, tip) {
  screen.replaceChildren();
  hud.hidden = false;
  startMusic('battle');
  const side = (s, cls) => {
    const fill = el('b', { style: `background:linear-gradient(${TEAM[s].light},${TEAM[s].main} 70%);width:100%` });
    const info = el('span', {});
    const who = s === PLAYER ? (mode === 'versus' ? 'Blue' : 'You') : mode === 'duel' ? 'Computer' : mode === 'campaign' || mode === 'conquest' ? 'Red King' : 'Red';
    return { fill, info, node: el('div', { class: `side ${cls}` }, el('div', { class: 'who' }, el('span', {}, who), info), el('div', { class: 'bar' }, fill)) };
  };
  const left = side(PLAYER, 'left'), right = side(FOE, 'right');
  const sub = el('div', { class: 'sub' });
  const ammo = el('div', { class: 'bottom' });
  const tipEl = el('div', { class: 'tip' }, tip);
  hud.replaceChildren(
    el('div', { class: 'top' }, left.node,
      el('div', { class: 'mid' }, el('div', { class: 'lv' }, title), sub,
        el('div', { class: 'tools' },
          button('⏸', pauseMenu, 'small ghost'), mode === 'conquest' ? null : button('↻', () => setup(), 'small ghost'),
          mode === 'workshop' ? button('Build', rebuild, 'small ghost') : null)),
      right.node),
    tipEl, ammo,
  );
  hudRefs = { left, right, sub, ammo, tip: tipEl };
  lastHudKey = '';
  tipTimer = 9;
}

function updateHud(dt) {
  if (!hudRefs || build || mode === 'menu') return;
  tipTimer -= dt;
  hudRefs.tip.style.opacity = tipTimer > 0 ? 1 : 0;
  const m = match, w = m.world;
  for (const [s, ref] of [[PLAYER, hudRefs.left], [FOE, hudRefs.right]]) {
    const kings = w.kings[s] || [];
    ref.node.style.visibility = kings.length ? 'visible' : 'hidden';
    const hp = kings.reduce((a, k) => a + (k.gone && !k.dead ? 0 : k.hp), 0) / Math.max(1, kings.length);
    ref.fill.style.width = `${hp}%`;
    ref.info.textContent = `${Math.ceil(hp)}%`;
  }
  const windText = w.wind ? `Wind ${w.wind > 0 ? '→' : '←'} ${Math.abs(w.wind).toFixed(1)}` : 'No wind';
  const score = mode === 'campaign' ? ` · Score ${m.score.toLocaleString('en')}` : mode === 'conquest' ? ` · Score ${(run.score + m.score).toLocaleString('en')}` : '';
  const turn = m.realtime ? ' · Blitz' : mode === 'versus' || mode === 'duel' ? ` · ${m.turn === PLAYER ? (mode === 'duel' ? 'Your turn' : "Blue's turn") : mode === 'duel' ? 'Enemy turn' : "Red's turn"}` : '';
  hudRefs.sub.textContent = (mode === 'campaign' ? `${RANKS[rank()].name} · ` : '') + windText + score + turn;

  const human = !m.sides[m.turn].gunner ? m.turn : PLAYER;
  const sd = m.sides[human];
  const key = `${human}:${sd.selected}:${JSON.stringify(sd.ammo)}:${m.turn}`;
  if (key === lastHudKey) return;
  lastHudKey = key;
  hudRefs.ammo.replaceChildren(...Object.entries(sd.ammo).map(([k, n], i) =>
    el('button', {
      class: `ammo ${sd.selected === k ? 'on' : ''}`, disabled: n <= 0 || m.turn !== human, title: AMMO[k].hint,
      onclick: () => pickAmmo(k),
    }, el('kbd', {}, String(i + 1)), el('img', { src: ammoIcon(k), alt: '' }), el('span', {}, AMMO[k].name), el('em', {}, n >= 99 ? '∞' : String(n)))));
}
function pickAmmo(k) {
  if (match.select(k)) { sfx.click(); hudRefs.tip.textContent = `${AMMO[k].name} — ${AMMO[k].hint}`; tipTimer = 4; }
}

function pauseMenu() {
  if (mode === 'menu' || build || ended) return;
  dropHands();
  paused = true;
  page('shade', el('h2', {}, 'Paused'),
    button('Resume', resume, 'big'),
    button(mode === 'conquest' ? 'Abandon and start over' : 'Restart', () => setup(), 'big ghost'),
    button('Main menu', mainMenu, 'big ghost'),
    el('div', { class: 'row' }, musicButton(), muteButton()));
}
function resume() { paused = false; screen.replaceChildren(); }

function endScreen() {
  const m = match;
  const win = m.winner === PLAYER;
  const i = view.levelIndex;
  if (mode === 'conquest') return conquestResult();
  if (mode === 'campaign') {
    const n = m.stars();
    if (win) { saveStars(LEVELS[i].id, n); sfx.win(); } else sfx.lose();
    const starRow = el('div', { class: 'endstars' }, [0, 1, 2].map((s) => el('span', { class: s < n ? '' : 'off', style: `animation-delay:${0.3 + s * 0.35}s` }, '★')));
    for (let s = 0; s < n; s++) setTimeout(() => sfx.star(s), 300 + s * 350);
    page('shade',
      el('h2', {}, win ? (i === LEVELS.length - 1 ? 'Long live the Blue King!' : 'Victory!') : 'Defeat'),
      win ? starRow : el('div', { class: 'tagline' }, m.aliveKings(PLAYER) === 0 && m.hasKing(PLAYER) ? 'Your king has fallen.' : 'Out of ammunition.'),
      el('div', { class: 'tagline' }, `${m.sides[PLAYER].shots} shot${m.sides[PLAYER].shots === 1 ? '' : 's'} · score ${m.score.toLocaleString('en')}${win ? ` · 3 stars in ${LEVELS[i].par[0]}` : ''}`),
      el('div', { class: 'row' },
        button('Levels', () => { demo(); levelSelect(); mode = 'menu'; hud.hidden = true; }, 'ghost'),
        button('Retry', () => setup(), win ? 'ghost' : 'big'),
        win && i < LEVELS.length - 1 ? button('Next siege', () => playLevel(i + 1), 'big') : null));
    return;
  }
  const title = mode === 'versus' ? `${TEAM[m.winner].name} wins!` : win ? 'Victory!' : 'Defeat';
  if (mode === 'versus' || win) sfx.win(); else sfx.lose();
  page('shade', el('h2', {}, title),
    el('div', { class: 'tagline' }, `Decided in ${m.sides[m.winner].shots} shots.`),
    el('div', { class: 'row' }, button('Main menu', mainMenu, 'ghost'), button('Rematch', () => setup(), 'big')));
}

view.onReplayEnd = () => { hud.hidden = false; endScreen(); };
const skipReplay = () => {
  if (!view.playback) return false;
  view.stopReplay();
  view.onReplayEnd();
  return true;
};

view.onKingDown = (side) => {
  if (mode === 'menu') return;
  banner(`The ${TEAM[side].name} King has fallen!`);
};

// ---------- aiming ----------
let finger = null; // the one pointer that is aiming, panning or carrying
let drag = null, pan = null, keyAim = null, lastRatchet = 0;
const humanTurn = () => mode !== 'menu' && !paused && !build && match.phase === 'aim' && !match.sides[match.turn].gunner && (!match.realtime || match.ready(match.turn));

function cancelAim() { drag = null; keyAim = null; view.aim = null; }
function setAim(angle, power, from, to) {
  const deg = (Math.atan2(Math.sin(angle), Math.abs(Math.cos(angle))) * 180) / Math.PI;
  const speed = MIN_SPEED + power * (MAX_SPEED - MIN_SPEED);
  view.aim = { side: match.turn, angle, power, speed, deg, from, to, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed };
  if (Math.abs(power - lastRatchet) > 0.035) { lastRatchet = power; sfx.ratchet(power); }
}
function shoot() {
  const a = view.aim;
  cancelAim();
  const side = match.turn;
  if (a && match.fire(a.vx, a.vy)) {
    tipTimer = Math.min(tipTimer, 1);
    if (a.from) view.lastPull[side] = { power: a.power, deg: a.deg, dx: a.to.x - a.from.x, dy: a.to.y - a.from.y };
  }
}

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  unlockAudio();
  if (skipReplay()) return;
  if (mode === 'menu' || (finger !== null && finger !== e.pointerId)) return;
  finger = e.pointerId;
  canvas.setPointerCapture(e.pointerId);
  if (e.button === 1 || (e.button === 2 && !build)) { pan = { x: e.clientX, y: e.clientY }; return; }
  if (build) { buildDown(e); return; }
  if (paused) return;
  if (match.phase === 'flight') { if (!match.sides[match.turn].gunner) match.ability(); return; }
  // real time: a press is the trick if you have a shot up and are still reloading
  if (match.realtime && !match.ready(PLAYER)) { match.ability(); return; }
  if (view.trebuchet) { if (e.button === 0) takeHold('pointer'); return; }
  if (humanTurn()) { drag = { x: e.clientX, y: e.clientY }; keyAim = null; view.manual = 0; }
});
canvas.addEventListener('pointermove', (e) => {
  if (finger !== null && finger !== e.pointerId) return;
  if (pan) {
    const c = view.cam;
    c.t.x -= (e.clientX - pan.x) / c.z; c.t.y += (e.clientY - pan.y) / c.z;
    c.x = c.t.x; c.y = c.t.y;
    pan = { x: e.clientX, y: e.clientY };
    if (!build) view.manual = 4;
    return;
  }
  if (build) {
    build.x = e.clientX; build.y = e.clientY;
    if (build.moving) match.world.moveDrag(view.cam.worldX(e.clientX), view.cam.worldY(e.clientY));
    return;
  }
  if (!drag || !humanTurn()) return;
  // slingshot: pull away from where you want to shoot
  const dx = drag.x - e.clientX, dy = e.clientY - drag.y;
  const len = Math.hypot(dx, dy), full = Math.min(innerWidth, innerHeight) * 0.36;
  const dir = -match.turn;
  if (len < 14 || dx * dir < 0) { view.aim = null; return; }
  setAim(Math.atan2(dy, dx), clamp((len - 14) / full, 0, 1), drag, { x: e.clientX, y: e.clientY });
});
const up = (e) => {
  if (finger !== e.pointerId) return;
  finger = null;
  pan = null;
  if (build?.moving) { build.moving = false; match.world.release(); }
  if (e.button === 0) letGo('pointer');
  if (drag) {
    drag = null;
    if (view.aim && humanTurn()) shoot();
    else { view.aim = null; if (match.realtime) match.ability(); } // a plain tap
  }
};
canvas.addEventListener('pointerup', up);
canvas.addEventListener('pointercancel', (e) => {
  if (finger !== e.pointerId) return;
  finger = null;
  pan = null;
  if (build?.moving) { build.moving = false; match.world.release(); }
  if (hands?.phase === 'load') dropHands();
  cancelAim();
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (mode === 'menu') return;
  const c = view.cam, wx = c.worldX(e.clientX), wy = c.worldY(e.clientY);
  c.t.z = clamp(c.t.z * Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0015)), 5, 80);
  c.t.x = wx - (e.clientX - c.W / 2) / c.t.z;
  c.t.y = wy - (c.H / 2 - e.clientY) / c.t.z;
  if (!build) view.manual = 4;
}, { passive: false });

addEventListener('keydown', (e) => {
  const k = e.key;
  unlockAudio();
  if (k === 'm' || k === 'M') { toggleMute(); return; }
  if (k === 'n' || k === 'N') { toggleMusic(); return; }
  if (mode === 'menu') return;
  if (view.playback) { if (k === 'Escape' || k === ' ' || k === 'Enter') { e.preventDefault(); skipReplay(); } return; }
  if (k === 'Escape') { if (hands) dropHands(); else if (drag) cancelAim(); else if (paused) resume(); else if (!ended) pauseMenu(); return; }
  if (build) {
    if (k === 'r' || k === 'R') build.rotated = !build.rotated;
    if (k === 'Enter') endBuild();
    return;
  }
  if (paused) return;
  if (view.trebuchet && (k === ' ' || k === 'Enter')) {
    e.preventDefault();
    if (e.repeat) return;
    if (match.phase === 'flight' && !match.sides[match.turn].gunner) match.ability();
    else if (!hands && match.realtime && !match.ready(PLAYER)) match.ability();
    else takeHold('key');
    return;
  }
  if ((k === 'r' || k === 'R') && mode !== 'conquest') setup(); // too easy to throw away a long march by accident
  if (k === 'b' || k === 'B') rebuild();
  if (k >= '1' && k <= '9') { const kind = Object.keys(match.sides[match.turn].ammo)[+k - 1]; if (kind && (humanTurn() || match.realtime)) pickAmmo(kind); }
  if (k === ' ' || k === 'Enter') {
    e.preventDefault();
    if (match.phase === 'flight' && !match.sides[match.turn].gunner) match.ability();
    else if (humanTurn() && view.aim) shoot();
    else if (match.realtime) match.ability();
  }
  if (k.startsWith('Arrow') && !view.trebuchet && humanTurn()) {
    e.preventDefault();
    const dir = -match.turn;
    keyAim ||= { elev: 0.75, power: 0.55 };
    const step = e.shiftKey ? 0.004 : 0.02;
    if (k === 'ArrowUp') keyAim.elev = Math.min(1.45, keyAim.elev + step);
    if (k === 'ArrowDown') keyAim.elev = Math.max(-0.2, keyAim.elev - step);
    if (k === (dir > 0 ? 'ArrowRight' : 'ArrowLeft')) keyAim.power = Math.min(1, keyAim.power + step);
    if (k === (dir > 0 ? 'ArrowLeft' : 'ArrowRight')) keyAim.power = Math.max(0, keyAim.power - step);
    setAim(dir > 0 ? keyAim.elev : Math.PI - keyAim.elev, keyAim.power);
  }
});

addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') letGo('key'); });
addEventListener('blur', () => dropHands());

// ---------- loop ----------
let last = performance.now(), acc = 0, lastTurn = 0, endDelay = 0;
function advance(dt) {
  if (!paused) {
    acc = view.playback ? 0 : acc + dt * view.timeScale(); // the battle holds still while the past is on screen
    for (let n = 0; acc >= DT && n < 10; n++, acc -= DT) match.step();
    if (acc > DT * 10) acc = 0;
    view.update(dt);
    if (mode !== 'menu') workMachine(dt);
  }
  if (build) updateGhost();
  if (mode === 'menu') {
    demoTimer += dt;
    if (demoTimer > 70 || (match.phase === 'over' && (endDelay += dt) > 5)) { endDelay = 0; demo(); }
  } else if (!paused) {
    if (match.phase === 'aim' && match.turn !== lastTurn) {
      lastTurn = match.turn;
      cancelAim();
      if (mode === 'versus') banner(`${TEAM[match.turn].name}'s turn`);
    }
    if (match.phase === 'over' && !ended) { ended = true; endDelay = 2.6; cancelAim(); }
    if (ended && endDelay > 0 && (endDelay -= dt) <= 0) {
      // show the blow again first, then the verdict
      if (view.startReplay()) { hud.hidden = true; document.getElementById('banner')?.remove(); }
      else endScreen();
    }
  }
  updateHud(dt);
}
function tick(t) {
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  advance(dt);
  view.draw(dt);
  requestAnimationFrame(tick);
}

mainMenu();
requestAnimationFrame(tick);

// hooks for the automated playtests in tools/
window.__kf = { get match() { return match; }, view, startConquest, playLevel, playDuel, workshop, mainMenu, levelSelect, duel, THEMES };
