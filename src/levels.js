// Campaign, AI skill levels and sky palettes.
export const LEVELS = [
  { id: 1, name: 'First Stones', blurb: 'A lazy rival across a narrow gorge. Learn the lever.', gap: 11, sky: 'day', fort: 'powderhut', mine: 'hut', ai: 'easy', aiDelay: 25, kegs: 0, par: 120, tutorial: true },
  { id: 2, name: 'The Wooden Keep', blurb: 'Two storeys and a curtain wall. Chip it down.', gap: 13, sky: 'dawn', fort: 'keep', mine: 'hut', ai: 'easy', aiDelay: 10, kegs: 0, par: 180 },
  { id: 3, name: 'Powder and Smoke', blurb: 'Powder kegs arrive. Handle with care.', gap: 15, sky: 'sunset', fort: 'keep', mine: 'keep', ai: 'medium', aiDelay: 8, kegs: 1, par: 180 },
  { id: 4, name: 'Tinderbox', blurb: 'A fort built all of timber. A fire pot (key 4) would be a terrible shame.', gap: 13, sky: 'day', fort: 'stockade', mine: 'keep', ai: 'easy', aiDelay: 8, kegs: 0, par: 120 },
  { id: 5, name: 'The High Seat', blurb: 'Their king watches from a tower. Topple it.', gap: 17, sky: 'dusk', fort: 'tower', mine: 'keep', ai: 'medium', aiDelay: 6, kegs: 1, par: 200, hp: 130 },
  { id: 6, name: 'Night Raid', blurb: 'A sharp-eyed gunner strikes by moonlight. A rock spire stands in the gorge: lob over it.', pillar: 8.5, gap: 16, sky: 'night', fort: 'keep', mine: 'keep', ai: 'hard', aiDelay: 5, kegs: 2, par: 200 },
  { id: 7, name: 'Frostbite', blurb: 'Snow on the battlements, a king on a tower, kegs on both sides. A cold wind blows in your face.', wind: -1.6, gap: 16, sky: 'snow', fort: 'tower', mine: 'keep', ai: 'medium', aiDelay: 5, kegs: 2, par: 200, hp: 140 },
  { id: 8, name: 'Blind Faith', blurb: 'Morning fog hides most of your aim line. Trust your hands.', gap: 13, sky: 'fog', fort: 'keep', mine: 'hut', ai: 'medium', aiDelay: 6, kegs: 1, par: 220, noArc: true },
  { id: 9, name: 'The Bridge of Kings', blurb: 'He holds court on a bridge between two towers. His powder sits right underneath.', gap: 15, sky: 'dusk', fort: 'bridge', mine: 'keep', ai: 'medium', aiDelay: 5, kegs: 1, par: 160, hp: 150 },
  { id: 10, name: 'Powder Alley', blurb: 'Kegs arrive by the cartload. So do theirs. Mind the spire.', pillar: 9.5, gap: 15, sky: 'sunset', fort: 'bunker', mine: 'keep', ai: 'medium', aiDelay: 5, kegs: 2, kegEvery: 11, par: 220 },
  { id: 11, name: 'The Powder Loft', blurb: 'They keep their powder in the loft, right over the royal head.', gap: 14, sky: 'dawn', fort: 'store', mine: 'keep', ai: 'medium', aiDelay: 5, kegs: 1, par: 160 },
  { id: 12, name: "Giant's Gap", blurb: 'The widest gorge in the realm. Every shot is a long one. At least the wind is behind you.', wind: 1.5, gap: 21, sky: 'day', fort: 'keep', mine: 'keep', ai: 'hard', aiDelay: 4, kegs: 1, par: 240 },
  { id: 13, name: 'The Ziggurat', blurb: 'Stone stacked on stone. Crack the cap or go through the walls. The Needle guards the gorge.', pillar: 10.5, gap: 16, sky: 'sunset', fort: 'ziggurat', mine: 'keep', ai: 'medium', aiDelay: 5, kegs: 2, par: 220 },
  { id: 14, name: 'The Spire', blurb: 'A king six stones up, with buttresses, and a gusty headwind.', wind: -1.0, gap: 16, sky: 'dusk', fort: 'spire', mine: 'keep', ai: 'medium', aiDelay: 5, kegs: 1, par: 200, hp: 160 },
  { id: 15, name: 'Whiteout', blurb: 'Snow and fog together. You get the first few dots of your aim, no more.', gap: 15, sky: 'snow', fort: 'tower', mine: 'keep', ai: 'medium', aiDelay: 5, kegs: 1, par: 220, hp: 150, noArc: true },
  { id: 16, name: 'Short Fuse', blurb: 'A narrow gorge, a Warlord, and kegs every few breaths. Be quick.', gap: 11, sky: 'sunset', fort: 'store', mine: 'bunker', ai: 'hard', aiDelay: 3, kegs: 2, kegEvery: 9, par: 120, hp: 160 },
  { id: 17, name: 'Moonlit Spire', blurb: 'The spire again, by night, and this gunner does not miss much.', gap: 18, sky: 'night', fort: 'spire', mine: 'keep', ai: 'hard', aiDelay: 4, kegs: 2, par: 220, hp: 180 },
  { id: 18, name: 'Burning Night', blurb: 'A timber fort by moonlight, and a Warlord who likes fire as much as you do.', gap: 17, sky: 'night', fort: 'stockade', mine: 'bunker', ai: 'hard', aiDelay: 4, kegs: 2, par: 180, hp: 160 },
  { id: 19, name: 'The Long Dark', blurb: 'Storm, distance and a stubborn old king. The gale is against you.', wind: -0.9, gap: 19, sky: 'storm', fort: 'keep', mine: 'bunker', ai: 'hard', aiDelay: 4, kegs: 2, hp: 120, par: 260 },
  { id: 20, name: 'The Iron King', blurb: 'A bunker, a storm, and a king who will not fall.', gap: 18, sky: 'storm', fort: 'bunker', mine: 'keep', ai: 'hard', aiDelay: 4, kegs: 2, hp: 130, par: 280 },
];

// sigma: aiming error in metres. think: pause between actions in seconds.
export const AI_LEVELS = {
  easy: { name: 'Squire', sigma: 9, think: 4.2 },
  medium: { name: 'Knight', sigma: 5.5, think: 2.6 },
  hard: { name: 'Warlord', sigma: 3, think: 1.5 },
};

// sky: gradient stops top to bottom. amb: colour multiplied over the world. hills: far to near.
export const SKIES = {
  day:    { sky: ['#4d8fcf', '#bcd9e8', '#f6dcae', '#eec489'], sun: [0.7, 0.2, '255,246,205', 1], amb: null, hills: ['#9db9c9', '#7f9f9f', '#63836f'], cloud: 'rgba(255,255,255,.78)', stars: 0 },
  dawn:   { sky: ['#5b79b8', '#e9b7a6', '#ffd9a0', '#ffc27a'], sun: [0.24, 0.52, '255,226,170', 1.3], amb: '#ffe9d6', hills: ['#b9a9c2', '#93879f', '#6c7377'], cloud: 'rgba(255,226,214,.8)', stars: 0 },
  sunset: { sky: ['#3b3f78', '#c9627a', '#ff9d52', '#ffcf72'], sun: [0.78, 0.6, '255,190,110', 1.5], amb: '#ffd0b0', hills: ['#a0688a', '#7a4e74', '#4c3b57'], cloud: 'rgba(255,170,140,.75)', stars: 0.25 },
  dusk:   { sky: ['#1d2452', '#5a4a86', '#c96f7c', '#f0a071'], sun: [0.15, 0.74, '255,170,120', 1.2], amb: '#c9bfe6', hills: ['#6d5f93', '#4d4673', '#353252'], cloud: 'rgba(200,160,190,.6)', stars: 0.6 },
  night:  { sky: ['#050a1e', '#0e1c44', '#1d3566', '#33507a'], moon: [0.72, 0.2], amb: '#93a5dc', hills: ['#253a63', '#1b2b4c', '#131f38'], cloud: 'rgba(120,140,190,.35)', stars: 1, lights: true, fireflies: true },
  snow:   { sky: ['#8fa9c9', '#cfdcea', '#eef3f8', '#ffffff'], sun: [0.3, 0.3, '255,255,255', 0.9], amb: '#e6eefa', hills: ['#dfe7f0', '#c3d0de', '#a9bacb'], cloud: 'rgba(255,255,255,.85)', stars: 0, snow: true },
  fog:    { sky: ['#9fb2bf', '#c9d3d6', '#e4e2d6', '#efe6cf'], sun: [0.55, 0.35, '255,244,220', 1.1], amb: '#eef0ea', hills: ['#c5cfd2', '#aebabc', '#98a6a6'], cloud: 'rgba(255,255,255,.6)', stars: 0, fog: true },
  storm:  { sky: ['#1a1f29', '#343c49', '#566270', '#6e7780'], amb: '#8d97a8', hills: ['#4b5663', '#3a444f', '#2b333c'], cloud: 'rgba(70,78,92,.85)', stars: 0, rain: true, lights: true },
};
