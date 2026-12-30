// Tunable numbers for everything that exists in the world. Units: metres, kilograms, kilojoules.

export const DT = 1 / 120;
export const GRAVITY = 15;
export const TOWN_W = 30;
export const GORGE_DEPTH = 40;
export const MAX_SPEED = 40; // fastest a catapult can throw
export const MIN_SPEED = 10;
export const KING_DMG_PER_KJ = 20;
export const LAUNCH_H = 4.2; // height of the sling above the catapult's ground
export const CATAPULT_D = 3.5; // distance of the catapult from the gorge edge

// tough: energy (kJ) a 1 m² piece soaks up over all hits before it breaks.
export const MATERIALS = {
  wood: { density: 45, friction: 0.75, rest: 0.08, tough: 8, burns: true, score: 100 },
  stone: { density: 130, friction: 0.85, rest: 0.03, tough: 22, score: 200 },
  ice: { density: 60, friction: 0.25, rest: 0.05, tough: 2.6, score: 150 },
  gold: { density: 190, friction: 0.7, rest: 0.05, tough: 45, score: 1000 },
  powder: { density: 55, friction: 0.8, rest: 0.05, tough: 1.8, burns: true, score: 300, blast: { r: 5.5, power: 45, push: 900 } },
};

export const toughness = (mat, w, h) => MATERIALS[mat].tough * Math.max(0.3, Math.pow(w * h, 0.6));

// Projectiles. `ability` is triggered by the player while the shot is in the air.
export const AMMO = {
  stone: { name: 'Boulder', r: 0.65, mass: 480, ability: 'slam', hint: 'Click in flight: slam straight down' },
  cluster: { name: 'Cluster', r: 0.55, mass: 300, ability: 'split', hint: 'Click in flight: split into three' },
  fire: { name: 'Fire pot', r: 0.55, mass: 110, ability: 'rain', hint: 'Click in flight: rain of embers', burst: { r: 3.2, power: 8, push: 250, fire: true } },
  bomb: { name: 'Powder bomb', r: 0.6, mass: 150, ability: 'detonate', hint: 'Click in flight: detonate now', burst: { r: 5, power: 40, push: 1100 } },
  iron: { name: 'Iron comet', r: 0.48, mass: 620, ability: 'boost', hint: 'Click in flight: rocket dash' },
  cow: { name: 'Cow', r: 1.05, mass: 420, bounce: 0.55, ability: 'slam', hint: 'Click in flight: the cow drops like a cow' },
  bees: { name: 'Beehive', r: 0.6, mass: 90, hint: 'Bursts where it lands; the swarm hunts the king through any wall' },
  shard: { name: 'Shard', r: 0.4, mass: 130 },
  ember: { name: 'Ember', r: 0.22, mass: 8, burst: { r: 1.6, power: 3, push: 40, fire: true } },
};
