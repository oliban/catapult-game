// The campaign. `ammo` is what you get; `par` is the most shots that still earns 3 and 2 stars.
export const LEVELS = [
  {
    id: 'first-light', name: 'First Light', theme: 'dawn', gap: 26, castle: 'shack', par: [2, 4],
    ammo: { stone: 8 },
    tip: 'Drag anywhere to draw the catapult back, then let go. Topple the red king.',
  },
  {
    id: 'the-wall', balloons: [[-3, 15, 'stone']], name: 'Over the Wall', theme: 'noon', gap: 32, castle: 'outpost', par: [2, 4],
    ammo: { stone: 8 },
    tip: 'Click while the boulder flies to slam it straight down.',
  },
  {
    id: 'powder', balloons: [[2, 19, 'bomb']], name: 'The Powder Works', theme: 'sunset', gap: 36, castle: 'powderworks', par: [1, 3],
    ammo: { stone: 3, fire: 2 },
    tip: 'Powder kegs explode. Fire pots set wood alight: press 1-5 to switch ammunition.',
  },
  {
    id: 'ice', balloons: [[-5, 16, 'iron']], name: 'Frostspire', theme: 'snow', gap: 38, heights: [0, -3], castle: 'icespire', par: [2, 3],
    ammo: { stone: 3, cluster: 3 },
    tip: 'Ice shatters easily. Split a cluster shot just before it arrives.',
  },
  {
    id: 'twins', balloons: [[0, 18, 'bomb'], [8, 12, 'cluster']], name: 'The Twin Kings', theme: 'storm', gap: 40, wind: 2.2, castle: 'twins', par: [2, 4],
    ammo: { stone: 3, cluster: 2, bomb: 2 },
    tip: 'Both kings must fall. Mind the wind.',
  },
  {
    id: 'return-fire', balloons: [[0, 19, 'iron']], name: 'Return Fire', theme: 'night', gap: 36, castle: 'keep', par: [3, 5],
    ammo: { stone: 8, cluster: 2, fire: 2, bomb: 1 },
    enemy: { castle: 'keep', skill: 0.22, ammo: { stone: 99 } },
    tip: 'This one shoots back. Your castle and your king stand behind you.',
  },
  {
    id: 'pillar', balloons: [[-9, 17, 'iron']], name: "The Giant's Tooth", theme: 'dusk', gap: 46, heights: [0, 2], castle: 'bastion', par: [3, 5],
    obstacles: [{ x: 0, y: -16, w: 7, h: 48 }],
    ammo: { stone: 4, iron: 3, bomb: 2, fire: 1 },
    tip: 'Iron comets dash through stone. Click to light the rocket.',
  },
  {
    id: 'crown', balloons: [[-8, 18, 'bomb'], [9, 23, 'iron']], name: 'The Last Crown', theme: 'night', gap: 48, heights: [0, 3], wind: -1.6, castle: 'citadel', par: [4, 6],
    ammo: { stone: 8, cluster: 3, fire: 2, bomb: 2, iron: 2 },
    enemy: { castle: 'bastion', skill: 0.24, ammo: { stone: 99, cluster: 2, bomb: 1 } },
    home: 'keep',
    tip: 'The usurper himself. Bring everything.',
  },
];
