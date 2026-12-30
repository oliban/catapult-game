// Castles for the second and third acts. Same kit and coordinates as castles.js.
export const MORE_CASTLES = {
  // A thin tower with the king at the very top. Knock its knees out.
  lookout(b) {
    b.stack('wood', 10, 0, 3, 1, 0.7);
    const y = b.tower('wood', 16, 3, 2.4, 1.9);
    b.king(16, y);
    b.keg(21, 0);
    b.tower('wood', 21, 2, 2.2, 1.9, 'wood', 0.95);
  },
  // Sheds full of powder, shoulder to shoulder.
  granary(b) {
    for (const d of [11, 14.8, 18.6]) b.room('wood', d, 0, 3, 2.1);
    b.keg(11); b.keg(18.6);
    b.king(14.8);
    for (const d of [12.9, 16.7]) b.room('wood', d, 2.52, 3, 1.7);
    b.keg(12.9, 2.52); b.keg(16.7, 2.52);
  },
  // The king stands on a bridge strung between two stone piers.
  highbridge(b) {
    for (const d of [11, 19]) b.stack('stone', d, 0, 5, 1.6, 0.8);
    b.put('wood', 15, 4, 9.8, 0.45);
    b.king(15, 4.45);
    b.put('stone', 11, 4.45, 0.8, 1.2);
    b.put('stone', 19, 4.45, 0.8, 1.2);
    b.keg(15, 0);
  },
  // Stone roof, stone front, and a back made of firewood.
  bunker(b) {
    b.stack('stone', 12.6, 0, 3, 0.9, 0.75);
    b.stack('wood', 17.4, 0, 3, 0.9, 0.75);
    b.put('stone', 15, 2.25, 5.8, 0.7);
    b.king(15);
    b.stack('stone', 15, 2.95, 2, 2.2, 0.6);
    b.stack('stone', 9, 0, 2, 1.2, 0.7);
  },
  // Standing stones in a row. Start them falling.
  dominoes(b) {
    for (const d of [9, 11, 13, 15]) b.put('stone', d, 0, 0.45, 3);
    b.king(17);
    b.room('wood', 21, 0, 3, 2.2);
    b.king(21);
    b.keg(21, 2.62);
  },
  // Glass houses, one on another.
  greenhouse(b) {
    for (const d of [11, 15.5, 20]) b.room('ice', d, 0, 4, 2.1);
    for (const d of [13.2, 17.8]) b.room('ice', d, 2.52, 4, 2);
    b.king(15.5);
    b.king(17.8, 2.52);
    b.put('gold', 13.2, 2.52, 0.8, 0.8);
  },
  // The royal gold is kept upstairs. That was a mistake.
  treasury(b) {
    b.stack('stone', 9.5, 0, 3, 1, 0.7);
    const y = b.room('wood', 16, 0, 4, 2.4);
    b.king(16);
    b.put('wood', 16, y, 3.4, 0.4);
    for (const d of [15, 16.1, 17.2]) b.put('gold', d, y + 0.4, 1, 0.9);
    b.put('gold', 16, y + 1.3, 1, 0.9);
  },
  // A lattice of thin timber with a king on two of its floors.
  scaffold(b) {
    let y = 0;
    for (let i = 0; i < 3; i++) {
      for (const d of [12, 15, 18]) b.put('wood', d, y, 0.35, 2);
      for (const d of [13.5, 16.5]) b.put('wood', d, y + 2, 3.3, 0.35);
      y += 2.35;
    }
    b.king(13.5);
    b.king(16.5, 4.7);
    b.keg(16.5);
  },
  // Stone, then ice, then timber.
  layered(b) {
    b.stack('stone', 8.5, 0, 5, 1.1, 0.7);
    b.tower('ice', 13, 2, 2.6);
    const y = b.tower('wood', 18, 1, 3);
    b.king(18);
    b.king(18, y);
    b.keg(21.5);
  },
  // Every floor stores its own powder.
  powdertower(b) {
    b.stack('stone', 10, 0, 4, 1.1, 0.7);
    let y = 0;
    for (let i = 0; i < 3; i++) {
      b.keg(14.9, y);
      y = b.room(i === 0 ? 'stone' : 'wood', 16, y, 3.6, 1.9, 'wood');
    }
    b.king(16, y);
  },
  // Three huts, three kings.
  hamlet(b) {
    for (const d of [10.5, 16, 22]) {
      const y = b.room('wood', d, 0, 3, 2.1);
      b.king(d);
      b.put('stone', d, y, 2.2, 0.55);
    }
    b.keg(13.25);
    b.keg(19);
  },
  // A stone needle with a king in the crow's nest.
  needle(b) {
    b.stack('stone', 15, 0, 6, 1.6, 0.8);
    b.put('wood', 15, 4.8, 3.4, 0.4);
    b.king(15, 5.2);
    b.put('wood', 13.6, 5.2, 0.4, 1.1);
    b.put('wood', 16.4, 5.2, 0.4, 1.1);
    b.stack('wood', 10, 0, 3, 1, 0.7);
    b.keg(19);
  },
  // A great lintel resting on legs of ice.
  icearch(b) {
    b.put('ice', 12.5, 0, 0.7, 2.6);
    b.put('ice', 17.5, 0, 0.7, 2.6);
    b.put('stone', 15, 2.6, 6.2, 0.9);
    b.king(15);
    b.stack('stone', 15, 3.5, 2, 1.6, 0.6);
    b.stack('stone', 9, 0, 3, 1.1, 0.7);
  },
  // Stepped stone with chambers inside.
  ziggurat(b) {
    for (const d of [10.5, 14.5, 18.5]) b.room('stone', d, 0, 3.4, 2.1, 'wood');
    for (const d of [12.5, 16.5]) b.room('stone', d, 2.52, 3.4, 2, 'wood');
    b.room('wood', 14.5, 4.94, 3, 1.9);
    b.king(14.5);
    b.king(14.5, 4.94);
    b.keg(10.5);
    b.keg(18.5);
  },
  // Three walls, and the king far behind them.
  redoubt(b) {
    b.stack('stone', 9, 0, 4, 1, 0.7);
    b.stack('wood', 13, 0, 5, 1, 0.7);
    b.stack('stone', 17, 0, 5, 1, 0.7);
    const y = b.room('stone', 22, 0, 3.4, 2.3, 'stone');
    b.king(22);
    b.keg(22, y);
  },
  // Two tall towers and a high nave between them.
  cathedral(b) {
    for (const d of [10.5, 20.5]) {
      const y = b.tower('stone', d, 3, 2.6, 1.9, 'wood');
      b.put('wood', d, y, 0.5, 1.6);
    }
    b.room('wood', 15.5, 0, 5.4, 2.4);
    b.king(15.5);
    b.room('ice', 15.5, 2.82, 4, 2);
    b.king(15.5, 2.82);
  },
  // A millstone hung over the throne on two matchsticks.
  deadfall(b) {
    b.put('wood', 13.2, 0, 0.35, 3.6);
    b.put('wood', 16.8, 0, 0.35, 3.6);
    b.put('stone', 15, 3.6, 4.6, 1.1);
    b.king(15);
    b.stack('stone', 9.5, 0, 4, 1, 0.7);
    b.tower('wood', 20.5, 2, 2.4);
    b.king(20.5, 5.24);
  },
  // A long roof on many columns.
  colonnade(b) {
    for (const d of [10, 12.5, 15, 17.5, 20]) b.put('stone', d, 0, 0.55, 2.4);
    for (const d of [11.25, 13.75, 16.25, 18.75]) b.put('wood', d, 2.4, 2.45, 0.45);
    b.king(13.75);
    b.king(18.75);
    b.stack('stone', 13.75, 2.85, 2, 1.6, 0.6);
    b.stack('stone', 18.75, 2.85, 2, 1.6, 0.6);
  },
  // Ice keep with a golden crown room.
  frostkeep(b) {
    b.stack('ice', 9, 0, 4, 1.2, 0.8);
    let y = b.room('stone', 15, 0, 3.8, 2.3, 'ice');
    b.king(15);
    y = b.room('ice', 15, y, 3.2, 2);
    b.king(15, y - 2.42);
    b.put('gold', 15, y, 0.9, 0.9);
    b.tower('ice', 20.5, 3, 2.4, 1.8);
  },
  // The last stronghold.
  throne(b) {
    b.stack('stone', 8.5, 0, 5, 1.2, 0.7);
    let y = b.room('stone', 13.5, 0, 3.6, 2.3, 'stone');
    b.king(13.5);
    y = b.room('wood', 13.5, y, 3, 1.8, 'stone');
    b.keg(13.5, 2.72);
    y = b.room('stone', 19, 0, 4, 2.4, 'stone');
    b.king(19);
    y = b.room('stone', 19, y, 3.4, 2.1, 'wood');
    b.king(19, y - 2.52);
    b.put('gold', 19, y, 0.9, 0.9);
    b.tower('wood', 24, 3, 2.4, 1.8);
  },
};
