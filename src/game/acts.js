// The second and third acts of the campaign. Every one of these shoots back unless it has no `foe`.

// a king holed up on a rock in the middle of the gorge
const islet = (build) => ({ castle: null, extra(w) { build(w); } });
const hut = (w, kings) => {
  for (const x of [-3.6, -0.6, 2.4]) w.addPiece('wood', x, 1.1, 0.42, 2.2);
  for (const x of [-2.1, 0.9]) w.addPiece('wood', x, 2.41, 3, 0.42);
  for (const [x, y] of kings) w.addKing(1, x, y);
};

export const ACT2 = [
  { id: 'march', name: 'The Snow Road', theme: 'snow', gap: 30, castle: 'lookout', par: [2, 4],
    ammo: { stone: 6, cluster: 2 }, balloons: [[0, 17, 'iron']], tip: 'Act II. The march north begins.' },
  { id: 'granary', foe: 0.3, name: 'The Powder Granary', theme: 'dawn', gap: 31, castle: 'granary', helm: 1.3, par: [2, 4],
    ammo: { stone: 6, fire: 3 }, tip: 'They store it all in one place.' },
  { id: 'highbridge', foe: 0.33, name: 'The High Bridge', theme: 'noon', gap: 33, heights: [0, -2], castle: 'highbridge', par: [2, 4],
    ammo: { stone: 7, iron: 2, bomb: 1 }, balloons: [[4, 18, 'bomb']], tip: 'A king is only as safe as his piers.' },
  { id: 'greenhouse', foe: 0.35, name: 'The Glass Gardens', theme: 'snow', gap: 34, castle: 'greenhouse', helm: 1.3, par: [2, 4],
    ammo: { stone: 6, cluster: 4 }, tip: 'Two kings under glass.' },
  { id: 'gale', foe: 0.36, name: 'The Howling Pass', theme: 'storm', gap: 33, gusts: 4.5, castle: 'bunker', par: [3, 5],
    ammo: { stone: 8, bomb: 3, fire: 2 }, tip: 'The wind turns after every shot. Read it each time.' },
  { id: 'dominoes', foe: 0.38, name: 'The Standing Stones', theme: 'dusk', gap: 32, castle: 'dominoes', par: [3, 5],
    ammo: { stone: 8, iron: 3 }, balloons: [[-4, 16, 'bomb']], tip: 'One good push goes a long way.' },
  { id: 'skerry', foe: 0.38, name: 'The Skerry', theme: 'night', gap: 46, par: [2, 4], obstacles: [{ x: 0, y: -19, w: 13, h: 38 }],
    ...islet((w) => { hut(w, [[-2.1, 0.8], [0.9, 0.8]]); w.addPiece('stone', -5.2, 0.7, 1, 1.4); }),
    ammo: { stone: 8, cluster: 3, fire: 1 }, tip: 'Two pretenders on one low rock.' },
  { id: 'treasury', foe: 0.4, name: 'The Counting House', theme: 'sunset', gap: 32, castle: 'treasury', helm: 1.6, par: [2, 4],
    ammo: { stone: 7, cluster: 2, iron: 1 }, balloons: [[2, 19, 'bomb']], tip: 'What goes up there can come down on him.' },
  { id: 'needle', foe: 0.42, name: 'The Needle', theme: 'dawn', gap: 38, heights: [0, -3], castle: 'needle', par: [2, 4], home: 'bastion',
    ammo: { stone: 8, iron: 3, bomb: 2 }, tip: 'A long way up, on very little.' },
  { id: 'scaffold', foe: 0.44, name: 'The Scaffold', theme: 'noon', gap: 36, wind: -1.8, castle: 'scaffold', par: [3, 5],
    ammo: { stone: 5, fire: 4, cluster: 2 }, tip: 'Timber all the way up.' },
  { id: 'layered', foe: 0.46, name: 'The Three Curtains', theme: 'storm', gap: 34, castle: 'layered', par: [3, 5], home: 'bastion',
    ammo: { stone: 7, bomb: 3, iron: 2, fire: 2 }, balloons: [[-6, 17, 'iron']], tip: 'Stone, ice, timber. Each wants its own answer.' },
  { id: 'overhang', foe: 0.46, name: 'Under the Overhang', theme: 'dusk', gap: 36, castle: 'hamlet', par: [3, 5], home: 'bastion',
    obstacles: [{ x: -2, y: 22, w: 12, h: 9 }], balloons: [[6, 8, 'bomb']],
    ammo: { stone: 8, iron: 3, bomb: 2 }, tip: 'Three kings, and no room to lob.' },
  { id: 'icearch', foe: 0.48, name: 'The Frozen Arch', theme: 'snow', gap: 38, gusts: 3, castle: 'icearch', helm: 1.4, par: [2, 4], home: 'citadel',
    ammo: { stone: 8, cluster: 3, bomb: 2 }, tip: 'Ice legs. Stone hat.' },
  { id: 'powdertower', foe: 0.5, name: 'The Fuse', theme: 'night', gap: 40, heights: [2, 0], castle: 'powdertower', helm: 1.5, par: [2, 4], home: 'bastion',
    ammo: { stone: 6, fire: 3, bomb: 2 }, balloons: [[0, 21, 'iron']], tip: 'Light the bottom and watch.' },
  { id: 'ziggurat', foe: 0.55, name: 'The Frost Ziggurat', theme: 'snow', gap: 38, heights: [0, 2], wind: 2, castle: 'ziggurat', par: [4, 6], home: 'citadel',
    obstacles: [{ x: 0, y: -18, w: 5, h: 42 }], ammo: { stone: 10, cluster: 3, bomb: 3, fire: 2, iron: 2 }, tip: 'The warden of the north.' },
];

export const ACT3 = [
  { id: 'border', name: 'Into the Realm', theme: 'sunset', gap: 36, castle: 'hamlet', par: [3, 5],
    ammo: { stone: 7, cluster: 2, fire: 2 }, balloons: [[-3, 18, 'bomb'], [5, 14, 'iron']], tip: "Act III. The usurper's own lands." },
  { id: 'redoubt', foe: 0.45, name: 'The Redoubt', theme: 'storm', gap: 34, castle: 'redoubt', par: [3, 5], home: 'bastion',
    ammo: { stone: 8, iron: 3, bomb: 3 }, tip: 'He hides at the very back. Lob high.' },
  { id: 'chimney', foe: 0.46, name: 'The Cloud Anvils', theme: 'dawn', gap: 38, castle: 'lookout', par: [2, 4], home: 'bastion', helm: 1.5,
    obstacles: [{ x: -7, y: 8, w: 4, h: 5 }, { x: 7, y: 17, w: 4, h: 5 }], ammo: { stone: 8, cluster: 3, iron: 2 }, tip: 'Thread the floating rocks.' },
  { id: 'deadfall', foe: 0.34, name: 'The Deadfall', theme: 'dusk', gap: 38, castle: 'deadfall', helm: 1, par: [2, 4], home: 'bastion',
    ammo: { stone: 10, iron: 3, bomb: 3 }, balloons: [[3, 20, 'cluster']], tip: 'Kick out a leg.' },
  { id: 'colonnade', foe: 0.36, name: 'The Colonnade', theme: 'noon', gap: 40, wind: -2.6, castle: 'colonnade', helm: 0.8, par: [3, 5], home: 'citadel',
    ammo: { stone: 10, bomb: 4, iron: 3 }, tip: 'Take the columns and the roof does the work.' },
  { id: 'twinrocks', foe: 0.5, name: 'The Stepping Rocks', theme: 'storm', gap: 50, par: [3, 5], home: 'bastion',
    obstacles: [{ x: -9, y: -23, w: 5, h: 38 }, { x: 4, y: -20, w: 12, h: 38 }], balloons: [[-9, 14, 'bomb']],
    ...islet((w) => {
      for (const x of [1, 4, 7]) w.addPiece('stone', x, 0.1, 0.5, 2.2);
      for (const x of [2.5, 5.5]) w.addPiece('wood', x, 1.41, 3, 0.42);
      w.addKing(1, 2.5, -0.2); w.addKing(1, 5.5, -0.2);
      w.addPiece('powder', 4, 2.1, 0.8, 0.95);
    }),
    ammo: { stone: 9, cluster: 3, bomb: 2 }, tip: 'His outpost sits halfway across.' },
  { id: 'frostkeep', foe: 0.52, name: 'The Winter Keep', theme: 'snow', gap: 40, heights: [-1, 2], castle: 'frostkeep', par: [3, 5], home: 'citadel',
    ammo: { stone: 8, cluster: 4, fire: 2, bomb: 2 }, tip: 'Cold, hard and full of gold.' },
  { id: 'gatewind', foe: 0.54, name: 'The Windgate', theme: 'storm', gap: 40, gusts: 6, castle: 'gatehouse', par: [3, 5], home: 'bastion', helm: 1.3,
    ammo: { stone: 8, iron: 3, bomb: 3 }, balloons: [[0, 18, 'cluster']], tip: 'A gale that will not make up its mind.' },
  { id: 'cathedral', foe: 0.4, name: 'The Cathedral', theme: 'night', gap: 40, castle: 'cathedral', helm: 0.8, par: [4, 6], home: 'citadel',
    ammo: { stone: 12, bomb: 4, cluster: 3, fire: 3 }, tip: 'Two towers stand guard over two kings.' },
  { id: 'lava', foe: 0.56, name: 'The Ember Fields', theme: 'sunset', gap: 42, heights: [3, -2], castle: 'granary', par: [2, 4], home: 'bastion', helm: 1.6,
    ammo: { fire: 5, stone: 5, bomb: 1 }, tip: 'You hold the high ground. Rain fire.' },
  { id: 'uphill', foe: 0.58, name: 'The Uphill Siege', theme: 'dawn', gap: 36, heights: [-4, 5], castle: 'bastion', par: [3, 5], home: 'citadel',
    ammo: { stone: 8, iron: 3, bomb: 3, cluster: 2 }, tip: 'He looks down on you. Change his view.' },
  { id: 'greatrock', foe: 0.6, name: 'The Black Tooth', theme: 'night', gap: 44, castle: 'vault', par: [3, 5], home: 'citadel',
    obstacles: [{ x: 0, y: -14, w: 9, h: 54 }], balloons: [[-10, 19, 'bomb'], [10, 22, 'iron']],
    ammo: { stone: 9, bomb: 3, iron: 3, cluster: 2 }, tip: 'Over the tooth, or not at all.' },
  { id: 'nest', foe: 0.62, name: "The Eagle's Nest", theme: 'dusk', gap: 42, heights: [0, 6], gusts: 3, castle: 'needle', par: [3, 5], home: 'citadel', helm: 1.4,
    ammo: { stone: 9, iron: 3, cluster: 3 }, tip: 'High, windy and well guarded.' },
  { id: 'guard', foe: 0.66, name: 'The Royal Guard', theme: 'storm', gap: 42, wind: 2.4, castle: 'citadel', par: [4, 6], home: 'citadel',
    ammo: { stone: 10, bomb: 3, cluster: 3, fire: 2, iron: 2 }, balloons: [[0, 20, 'bomb']], tip: 'His finest gunners.' },
  { id: 'usurper', foe: 0.5, name: 'The Usurper', theme: 'night', gap: 44, heights: [0, 3], gusts: 2.5, castle: 'throne', helm: 0.85, par: [5, 8], home: 'citadel',
    ammo: { stone: 14, bomb: 5, cluster: 4, fire: 4, iron: 3 }, balloons: [[-10, 19, 'bomb'], [0, 24, 'iron'], [10, 20, 'cluster']], tip: 'The crown is behind that wall. Take it.' },
];
