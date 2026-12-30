// The campaign. `foe` is how well the enemy shoots (Knight rank); `ammo` is what you get (before rank cuts); `par` is the most shots that still earns 3 and 2 stars.
import { ACT2, ACT3 } from './acts.js';

export const ACT_NAMES = ['I · The Gorge', 'II · The Frozen March', "III · The Usurper's Realm"];
export const PER_ACT = 15;

const ACT1 = [
  {
    id: 'first-light', name: 'First Light', theme: 'dawn', gap: 20, castle: 'shack', par: [2, 4],
    ammo: { stone: 8 },
    tip: 'Drag anywhere to draw the catapult back, then let go. Topple the red king.',
  },
  {
    id: 'the-wall', foe: 0.02, balloons: [[-3, 15, 'stone']], name: 'Over the Wall', theme: 'noon', gap: 25, castle: 'outpost', par: [2, 4],
    ammo: { stone: 12 },
    tip: 'Click while the boulder flies to slam it straight down.',
  },
  {
    id: 'powder', foe: 0.1, balloons: [[2, 19, 'bomb']], name: 'The Powder Works', theme: 'sunset', gap: 28, castle: 'powderworks', par: [1, 3],
    ammo: { stone: 3, fire: 2 },
    tip: 'Powder kegs explode. Fire pots set wood alight: press 1-5 to switch ammunition.',
  },
  {
    id: 'stilts', helm: 1.5, foe: 0.1, name: 'The Stilt House', theme: 'noon', gap: 27, castle: 'stilts', par: [2, 4],
    ammo: { stone: 5, cluster: 2 },
    tip: 'A tall house stands on thin legs.',
  },
  {
    id: 'ice', helm: 1.5, foe: 0.14, balloons: [[-5, 16, 'iron']], name: 'Frostspire', theme: 'snow', gap: 30, heights: [0, -3], castle: 'icespire', par: [2, 3],
    ammo: { stone: 3, cluster: 3 },
    tip: 'Ice shatters easily. Split a cluster shot just before it arrives.',
  },
  {
    id: 'hanging', foe: 0.18, name: 'The Hanging Stone', theme: 'dusk', gap: 29, castle: 'gatehouse', par: [2, 4],
    obstacles: [{ x: -1, y: 23, w: 10, h: 9 }], balloons: [[6, 9, 'bomb']],
    ammo: { stone: 6, iron: 2, bomb: 1 },
    tip: 'The rock above the gorge stops high lobs. Shoot flat and hard.',
  },
  {
    id: 'twins', foe: 0.2, balloons: [[0, 18, 'bomb'], [8, 12, 'cluster']], name: 'The Twin Kings', theme: 'storm', gap: 32, wind: 2.2, castle: 'twins', par: [2, 4],
    ammo: { stone: 3, cluster: 2, bomb: 2 },
    tip: 'Both kings must fall. Mind the wind.',
  },
  {
    id: 'burning', foe: 0.24, name: 'The Long Hall', theme: 'night', gap: 30, castle: 'longhall', par: [2, 3],
    ammo: { fire: 4, stone: 2 },
    tip: 'Timber and powder. Burn it down.',
  },
  {
    id: 'return-fire', foe: 0.28, balloons: [[0, 19, 'iron']], name: 'Return Fire', theme: 'night', gap: 28, castle: 'keep', par: [3, 5],
    ammo: { stone: 8, cluster: 2, fire: 2, bomb: 1 },
    enemy: { castle: 'keep', skill: 0.22, ammo: { stone: 99 } },
    tip: 'A sharper gunner holds this keep. Do not waste a shot.',
  },
  {
    id: 'islet', helm: 1.5, foe: 0.3, name: 'The Islet', theme: 'sunset', gap: 44, castle: null, par: [2, 4],
    obstacles: [{ x: 0, y: -19, w: 12, h: 38 }], balloons: [[-12, 15, 'cluster']],
    ammo: { stone: 6, cluster: 2, fire: 1 },
    tip: 'The pretender fortified a rock in the middle of the gorge. Mind your strength: too far is as bad as too short.',
    extra(w) {
      for (const x of [-3.6, -0.6, 2.4]) w.addPiece('wood', x, 1.1, 0.42, 2.2);
      for (const x of [-2.1, 0.9]) w.addPiece('wood', x, 2.41, 3, 0.42);
      w.addKing(1, 0.9, 0.8);
      w.addPiece('powder', -2.1, 0.475, 0.8, 0.95);
      w.addPiece('stone', 4.4, 0.35, 1, 0.7);
      w.addPiece('stone', 4.4, 1.05, 1, 0.7);
    },
  },
  {
    id: 'pillar', foe: 0.34, balloons: [[-9, 17, 'iron']], name: "The Giant's Tooth", theme: 'dusk', gap: 36, heights: [0, 2], castle: 'bastion', par: [3, 5],
    obstacles: [{ x: 0, y: -16, w: 7, h: 48 }],
    ammo: { stone: 4, iron: 3, bomb: 2, fire: 1 },
    tip: 'Iron comets dash through stone. Click to light the rocket.',
  },
  {
    id: 'pyramid', foe: 0.38, name: 'The Glass Pyramid', theme: 'snow', gap: 34, heights: [2, -2], wind: 1.4, castle: 'pyramid', par: [2, 4],
    balloons: [[0, 18, 'iron']],
    ammo: { stone: 5, cluster: 3, iron: 1 },
    tip: 'All that glitters breaks.',
  },
  {
    id: 'vault', foe: 0.42, name: 'The Stone Vault', theme: 'storm', gap: 32, wind: -2.4, castle: 'vault', par: [3, 5],
    balloons: [[5, 17, 'iron']],
    ammo: { stone: 5, iron: 3, bomb: 3 },
    tip: 'Thick walls. Slam from above, or blow the door in.',
  },
  {
    id: 'marshal', foe: 0.48, name: "The Marshal's Challenge", theme: 'dawn', gap: 34, heights: [1, 1], castle: 'gatehouse', par: [4, 6],
    obstacles: [{ x: 0, y: -18, w: 5, h: 44 }], balloons: [[0, 17, 'bomb']],
    ammo: { stone: 10, cluster: 2, bomb: 2, iron: 2 },
    enemy: { castle: 'outpost', skill: 0.27, ammo: { stone: 99, fire: 2 } },
    home: 'bastion',
    tip: 'The last guardian of the crown. He shoots back.',
  },
  {
    id: 'crown', foe: 0.56, balloons: [[-8, 18, 'bomb'], [9, 23, 'iron']], name: 'The Champion', theme: 'night', gap: 38, heights: [0, 3], wind: -1.6, castle: 'citadel', par: [4, 6],
    ammo: { stone: 8, cluster: 3, fire: 2, bomb: 2, iron: 2 },
    enemy: { castle: 'bastion', skill: 0.34, ammo: { stone: 99, cluster: 2, bomb: 1 } },
    home: 'keep',
    tip: "The usurper's champion guards the way north.",
  },
];

export const LEVELS = [...ACT1, ...ACT2, ...ACT3];
