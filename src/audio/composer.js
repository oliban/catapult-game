// Writes the music as it goes: modal tunes built from short motifs, in sections that change
// key, chords, melody and orchestration, so it doesn't loop back on itself.

const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const MIXO = [0, 2, 4, 5, 7, 9, 10];
const AEOLIAN = [0, 2, 3, 5, 7, 8, 10];

// chord progressions as scale degrees, one chord per bar
const PROGRESSIONS = [
  [0, 0, 6, 0], [0, 3, 6, 0], [0, 4, 3, 0], [0, 6, 5, 6], [2, 6, 0, 0], [0, 3, 0, 4], [5, 6, 0, 0], [0, 2, 3, 4], [3, 4, 0, 0], [0, 5, 3, 6],
];
// rhythms for one bar of eight quavers: note lengths
const RHYTHMS = [[2, 2, 2, 2], [3, 1, 2, 2], [2, 1, 1, 4], [4, 2, 2], [1, 1, 2, 1, 1, 2], [3, 3, 2], [6, 2], [2, 2, 1, 1, 2], [8]];

export const BAR = 8; // quavers
export const BARS_PER_SECTION = 8;

export class Composer {
  constructor(mood = 'calm', seed = 1) {
    this.mood = mood;
    this.s = (seed % 2147483646) + 1;
    this.n = 0;
    this.key = 2; // D
    this.queue = [];
    for (let i = 0; i < 4; i++) this.rand(); // let small seeds drift apart
  }
  rand() { this.s = (this.s * 16807) % 2147483647; return this.s / 2147483647; }
  pick(list) { return list[Math.floor(this.rand() * list.length)]; }

  // seconds per quaver
  get beat() { return this.mood === 'battle' ? 0.2 : 0.3; }

  // one section: { notes: [{ at, len, semi, inst, vol }], length } with at/len in quavers
  section() {
    const n = this.n++, battle = this.mood === 'battle';
    if (n && n % 3 === 0) this.key = (this.key + this.pick([5, 7, 2, 10])) % 12; // move to a new home
    const scale = this.pick(battle ? [DORIAN, AEOLIAN, DORIAN] : [DORIAN, MIXO, DORIAN]);
    const semi = (degree, octave = 0) => this.key + scale[((degree % 7) + 7) % 7] + 12 * (octave + Math.floor(degree / 7));
    const prog = [...this.pick(PROGRESSIONS), ...this.pick(PROGRESSIONS)];
    const lead = this.pick(battle ? ['flute', 'lute', 'horn'] : ['flute', 'lute', 'harp', 'none']);
    const comp = this.pick(['arpeggio', 'strum', 'roll', 'sparse']);
    const pad = this.rand() < 0.7;
    // two motifs of two bars each, arranged as A B A B'
    const motif = () => [0, 1].map(() => ({ rhythm: this.pick(RHYTHMS), steps: Array.from({ length: 6 }, () => this.pick([-2, -1, -1, 0, 1, 1, 2, 3])), start: this.pick([0, 2, 4]), rest: this.rand() < 0.18 }));
    const A = motif(), B = motif();
    const tune = [...A, ...B, ...A, B[0], { ...B[1], rhythm: [4, 4], steps: [0, -1], start: 2 }];
    const notes = [];
    const add = (at, len, s, inst, vol) => notes.push({ at, len, semi: s, inst, vol });

    prog.forEach((root, bar) => {
      const t = bar * BAR, last = bar === BARS_PER_SECTION - 1;
      const chord = [root, root + 2, root + 4];
      add(t, BAR, semi(root, -2), 'bass', 0.5);
      if (pad) for (const d of chord) add(t, BAR, semi(d, -1), 'pad', 0.14);
      if (comp === 'arpeggio') [0, 1, 2, 1, 0, 1, 2, 1].forEach((c, i) => add(t + i, 1, semi(chord[c], i > 3 && c === 0 ? 0 : -1), 'lute', i % 4 ? 0.3 : 0.45));
      if (comp === 'strum') for (const at of [0, 3, 6]) chord.forEach((d, i) => add(t + at + i * 0.12, 2, semi(d, -1), 'lute', at ? 0.28 : 0.4));
      if (comp === 'roll') [0, 2, 4, 7, 4, 2].forEach((d, i) => add(t + i * 1.33, 2, semi(root + d, -1), 'harp', 0.3));
      if (comp === 'sparse') { add(t, 4, semi(chord[0], -1), 'lute', 0.4); add(t + 4 + this.pick([0, 1]), 3, semi(chord[2], -1), 'harp', 0.3); }

      if (lead !== 'none') {
        const m = tune[bar];
        let degree = root + m.start, at = 0;
        m.rhythm.forEach((len, i) => {
          if (!(m.rest && i === 0)) add(t + at, len, semi(i === 0 ? root + m.start : degree, 0), lead, at % 4 ? 0.34 : 0.45);
          degree += m.steps[i % m.steps.length];
          at += len;
        });
        if (last) add(t + 6, 2, semi(root, 0), lead, 0.3);
      }

      if (battle) {
        for (const at of [0, 3, 4]) add(t + at, 1, 0, 'drum', at ? 0.45 : 0.7);
        add(t + 2, 1, 0, 'tap', 0.35);
        add(t + 6, 1, 0, 'tap', 0.4);
        if (bar % 2) for (let i = 1; i < BAR; i += 2) add(t + i, 1, 0, 'shaker', 0.2);
        if (last) for (let i = 4; i < BAR; i += 0.5) add(t + i, 0.5, 0, 'tap', 0.12 + i * 0.03);
      } else if (bar % 4 === 3 && this.rand() < 0.4) add(t + 6, 1, 0, 'shaker', 0.15);
    });
    notes.sort((a, b) => a.at - b.at);
    return { notes, length: BAR * BARS_PER_SECTION, lead, comp, key: this.key };
  }
}
