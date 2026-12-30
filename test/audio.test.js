import test from 'node:test';
import assert from 'node:assert/strict';
import { RECIPES, RATE, pluck, impulse } from '../src/audio/synth.js';
import { Composer } from '../src/audio/composer.js';

const check = (data, name) => {
  let peak = 0, energy = 0;
  for (const v of data) { assert.ok(Number.isFinite(v), `${name} has a bad sample`); peak = Math.max(peak, Math.abs(v)); energy += v * v; }
  assert.ok(peak > 0.3 && peak <= 1, `${name} peak ${peak}`);
  assert.ok(energy / data.length > 1e-5, `${name} is silent`);
  assert.ok(Math.abs(data.at(-1)) < 0.01, `${name} ends with a click`);
};

test('every effect renders audible, finite, click-free samples', () => {
  for (const [name, make] of Object.entries(RECIPES)) check(make(), name);
  for (const f of [55, 220, 880]) check(pluck(f), `pluck ${f}`);
  check(impulse(), 'impulse');
  assert.ok(pluck(220, 1).length >= RATE);
});

test('the music keeps changing: minutes of it with no repeated section', () => {
  for (const mood of ['calm', 'battle']) {
    const c = new Composer(mood, 7), seen = new Set();
    let seconds = 0;
    for (let i = 0; i < 24; i++) {
      const s = c.section();
      seen.add(JSON.stringify(s.notes));
      seconds += s.length * c.beat;
      for (const n of s.notes) assert.ok(Number.isFinite(n.semi) && n.semi > -30 && n.semi < 48 && n.at >= 0 && n.at < s.length, `bad note ${JSON.stringify(n)}`);
    }
    assert.equal(seen.size, 24);
    assert.ok(seconds > 290, `${mood}: ${seconds}s`);
  }
});
