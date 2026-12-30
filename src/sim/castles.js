// Castle building kit. `d` is always metres back from the gorge edge, `y` metres above that side's ground,
// so the same castle can be built on either side.

const SHIFT = 3; // how much closer to the gorge the plans below are built

export function builder(world, side) {
  const g = world.ground(side);
  const put = (mat, d, y, w, h, angle = 0) => world.addPiece(mat, world.at(side, d - SHIFT), g + y + h / 2, w, h, angle);
  const b = {
    side,
    put,
    king: (d, y = 0) => world.addKing(side, world.at(side, d - SHIFT), g + y + 0.8),
    keg: (d, y = 0) => put('powder', d, y, 0.8, 0.95),
    // solid stack of blocks; returns the height of the top
    stack(mat, d, y, n, w = 1, h = 0.7) {
      for (let i = 0; i < n; i++) put(mat, d, y + i * h, w, h);
      return y + n * h;
    },
    // two posts and a beam: one room. Returns the height of the floor above.
    room(mat, d, y, width = 3, height = 2.2, roof = mat) {
      const post = mat === 'stone' ? 0.6 : 0.42;
      put(mat, d - width / 2 + post / 2, y, post, height);
      put(mat, d + width / 2 - post / 2, y, post, height);
      put(roof, d, y + height, width + 0.5, 0.42);
      return y + height + 0.42;
    },
    tower(mat, d, floors, width = 3, height = 2.2, roof = mat, y = 0) {
      for (let i = 0; i < floors; i++) y = b.room(mat, d, y, width, height, roof);
      return y;
    },
    battlements(mat, d, y, width) {
      for (let x = -width / 2 + 0.3; x <= width / 2 - 0.29; x += 1.2) put(mat, d + x, y, 0.6, 0.6);
    },
  };
  return b;
}

// Ready-made castles used by the campaign, duels and tests. Each places at least one king.
export const CASTLES = {
  // A lone king under a plank roof.
  shack(b) {
    const y = b.room('wood', 14, 0, 3.2, 2.2);
    b.king(14);
    b.put('wood', 13.2, y, 0.42, 1.2);
    b.put('wood', 14.8, y, 0.42, 1.2);
    b.put('wood', 14, y + 1.2, 2.4, 0.4);
  },
  // Stone wall in front of a wooden tower.
  outpost(b) {
    b.stack('stone', 9, 0, 4);
    const y = b.tower('wood', 15, 2, 3.2);
    b.king(15);
    b.battlements('stone', 15, y, 3.2);
  },
  // Powder stored far too close to the king.
  powderworks(b) {
    b.stack('wood', 9.5, 0, 3, 1.4, 0.7);
    const y = b.room('stone', 14, 0, 3.6, 2.4, 'wood');
    b.keg(14, y);
    b.keg(12.8, 0);
    b.king(14.4);
    b.room('wood', 14, y + 0.95, 2.4, 1.6);
    b.tower('wood', 19.5, 2, 2.6);
    b.keg(19.5);
  },
  // Brittle ice halls stacked high, king on the top floor.
  icespire(b) {
    b.stack('stone', 9, 0, 2);
    let y = b.room('ice', 15, 0, 4.4, 2.2);
    b.put('ice', 15, 0, 0.5, 2.2);
    y = b.room('ice', 15, y, 3.8, 2.2);
    b.king(15, y);
    b.room('ice', 15, y, 2.6, 2.1);
    b.tower('ice', 21, 3, 2.4);
  },
  // Two kings in two towers, joined by a bridge loaded with powder.
  twins(b) {
    const a = b.tower('wood', 11.5, 2, 3, 2.2, 'wood');
    const c = b.tower('wood', 21.5, 2, 3, 2.2, 'wood');
    b.king(11.5);
    b.king(21.5, 2.62);
    b.put('wood', 16.5, a, 7.2, 0.4);
    b.keg(16.5, a + 0.4);
    b.battlements('stone', 11.5, a + 0.4, 3);
    b.battlements('stone', 21.5, c, 3);
  },
  // The king hides in a stone bunker behind a high curtain wall.
  bastion(b) {
    b.stack('stone', 8, 0, 7, 1.4, 0.7);
    b.stack('stone', 12, 0, 3, 1.2, 0.7);
    let y = b.room('stone', 18, 0, 3.4, 2.2, 'stone');
    b.king(18);
    y = b.room('wood', 18, y, 3, 1.8, 'stone');
    b.keg(18, y);
    b.tower('wood', 23.5, 3, 2.6);
    b.king(23.5, 5.24);
  },
  // A tall fragile citadel over a treasury.
  citadel(b) {
    b.stack('stone', 8.5, 0, 3, 1.2, 0.7);
    for (const d of [12.5, 16.5, 20.5]) b.room('stone', d, 0, 3.4, 2.4, 'stone');
    b.put('gold', 12.5, 0, 0.9, 0.9);
    b.keg(20.5);
    b.king(16.5);
    const y = 2.82;
    b.room('wood', 14.5, y, 3, 2.2);
    b.room('wood', 18.5, y, 3, 2.2);
    b.keg(14.5, y);
    b.room('ice', 16.5, y + 2.62, 4.6, 2);
    b.king(16.5, y + 2.62);
    b.put('gold', 16.5, y + 5.04, 0.8, 0.8);
  },
  // The default duel castle: a bit of everything.
  keep(b) {
    b.stack('stone', 9, 0, 3, 1.1, 0.7);
    let y = b.room('stone', 15, 0, 3.6, 2.3, 'wood');
    b.king(15);
    y = b.room('wood', 15, y, 3.2, 2);
    b.battlements('stone', 15, y, 3.2);
    b.tower('wood', 20.5, 2, 2.6);
    b.keg(20.5, 5.24);
  },
};
