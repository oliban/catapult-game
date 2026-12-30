// The campaign drawn as a map: a road winding from the first siege up to the usurper's keep.
import { hash } from '../render/util.js';

const W = 1000, H = 540;
const SPOTS = [
  [90, 455], [270, 430], [455, 465], [650, 432], [860, 455],
  [915, 300], [730, 282], [540, 312], [350, 270], [130, 300],
  [85, 150], [280, 120], [480, 158], [680, 112], [885, 132],
];
// the ground takes on the weather of the sieges fought there
const LAND = { dawn: '#d9a86a', noon: '#8fae57', sunset: '#c9794a', snow: '#e8f0f4', storm: '#71808a', night: '#3f4a78', dusk: '#8a5f86' };

const road = (n) => SPOTS.slice(0, n).map(([x, y], i) => {
  if (!i) return `M${x} ${y}`;
  const [px, py] = SPOTS[i - 1], bend = (i % 2 ? 1 : -1) * 26;
  return `Q${(px + x) / 2 + (Math.abs(y - py) > 100 ? bend * 2 : 0)} ${(py + y) / 2 + bend} ${x} ${y}`;
}).join(' ');

function scenery(levels) {
  let out = '', n = 3;
  const r = (a, b) => a + hash(++n) * (b - a);
  levels.forEach((lv, i) => {
    const [x, y] = SPOTS[i] || [];
    if (x != null) out += `<ellipse cx="${x}" cy="${y}" rx="${r(120, 150)}" ry="${r(80, 105)}" fill="url(#land-${lv.theme})"/>`;
  });
  // the gorge that splits the realm
  out += '<path d="M-10 368 L120 385 L260 355 L420 392 L560 366 L700 388 L840 358 L1010 378" fill="none" stroke="#3a2416" stroke-width="17" stroke-linejoin="round" opacity=".6"/>';
  out += '<path d="M-10 368 L120 385 L260 355 L420 392 L560 366 L700 388 L840 358 L1010 378" fill="none" stroke="#5c8fa8" stroke-width="5" stroke-linejoin="round" opacity=".75"/>';
  for (let i = 0; i < 230; i++) {
    const x = r(25, W - 25), y = r(40, H - 20), s = r(0.7, 1.3);
    if (SPOTS.some(([sx, sy]) => Math.hypot(sx - x, (sy + 14 - y) * 1.2) < 72) || Math.abs(y - 373) < 26) continue;
    const near = levels[SPOTS.reduce((b, [sx, sy], j) => (Math.hypot(sx - x, sy - y) < Math.hypot(SPOTS[b][0] - x, SPOTS[b][1] - y) ? j : b), 0)];
    const high = near?.theme === 'snow' || near?.theme === 'storm' || near?.theme === 'night';
    out += high && hash(++n) > 0.45
      ? `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-22 10 L0 -22 L22 10 Z" fill="#6f6478" stroke="#2c1c20" stroke-width="1.5"/><path d="M-8 -10 L0 -22 L8 -10 L2 -13 L-3 -8 Z" fill="#f4f8fb"/></g>`
      : `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 -15 L8 3 L-8 3 Z" fill="${near?.theme === 'snow' ? '#5f8578' : '#48663a'}" stroke="#23301c" stroke-width="1.2"/><rect x="-1.5" y="3" width="3" height="5" fill="#4a3020"/></g>`;
  }
  return out;
}

const castle = (x, y, color) => `<g transform="translate(${x} ${y})" fill="${color}" stroke="#2a1608" stroke-width="2"><path d="M-30 4 V-30 h8 v7 h6 v-7 h8 v16 h16 v-16 h8 v7 h6 v-7 h8 V4 Z"/><path d="M-6 4 v-10 a6 6 0 0 1 12 0 v10 Z" fill="#2a1608"/></g>`;

// `open` and `pick` take an index within this act; `first` is the number of the act's first siege
export function campaignMap(levels, got, open, el, pick, first = 0, final = false) {
  const reached = levels.reduce((last, _, i) => (open(i) ? i : last), 0);
  const svg = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">
    <defs>${Object.entries(LAND).map(([k, c]) => `<radialGradient id="land-${k}"><stop offset="0" stop-color="${c}" stop-opacity=".95"/><stop offset=".6" stop-color="${c}" stop-opacity=".6"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`).join('')}</defs>
    ${scenery(levels)}
    <path d="${road(levels.length)}" fill="none" stroke="#3a2416" stroke-width="11" stroke-linecap="round" opacity=".55"/>
    <path d="${road(levels.length)}" fill="none" stroke="#f3e2b8" stroke-width="5" stroke-dasharray="2 13" stroke-linecap="round"/>
    <path d="${road(reached + 1)}" fill="none" stroke="#ffcf4d" stroke-width="6" stroke-linecap="round"/>
    ${castle(36, 462, '#4a78c8')}${castle(958, 100, '#c2463c')}
  </svg>`;
  const nodes = levels.map((lv, i) => {
    const can = open(i), n = got[lv.id] || 0, [x, y] = SPOTS[i] || SPOTS.at(-1);
    const cls = ['card', 'node', lv.enemy && 'foe', i === reached && !n && 'here', final && i === levels.length - 1 && 'last'].filter(Boolean).join(' ');
    return el('button', { class: cls, disabled: !can, style: `left:${x / W * 100}%;top:${y / H * 100}%`, title: lv.name, onclick: () => pick(i) },
      el('span', { class: 'seal' }, can ? String(first + i + 1) : '🔒'),
      el('span', { class: 'stars', html: '★'.repeat(n) + `<i>${'★'.repeat(3 - n)}</i>` }),
      el('span', { class: 'name' }, lv.name));
  });
  return el('div', { class: 'map' }, el('div', { class: 'sheet', html: svg }), ...nodes);
}
