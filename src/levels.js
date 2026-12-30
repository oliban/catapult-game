// Campaign, AI skill levels and sky palettes.
export const LEVELS = [
  { id: 1, name: 'First Stones', blurb: 'A lazy rival across a narrow gorge. Learn the lever.', gap: 11, sky: 'day', fort: 'hut', mine: 'hut', ai: 'easy', aiDelay: 25, kegs: 0, par: 120, tutorial: true },
  { id: 2, name: 'The Wooden Keep', blurb: 'Two storeys and a curtain wall. Chip it down.', gap: 13, sky: 'dawn', fort: 'keep', mine: 'hut', ai: 'easy', aiDelay: 10, kegs: 0, par: 180 },
  { id: 3, name: 'Powder and Smoke', blurb: 'Powder kegs arrive. Handle with care.', gap: 15, sky: 'sunset', fort: 'keep', mine: 'hut', ai: 'medium', aiDelay: 8, kegs: 1, par: 180 },
  { id: 4, name: 'The High Seat', blurb: 'Their king watches from a tower. Topple it.', gap: 17, sky: 'dusk', fort: 'tower', mine: 'keep', ai: 'medium', aiDelay: 6, kegs: 1, par: 200 },
  { id: 5, name: 'Night Raid', blurb: 'A sharp-eyed gunner strikes by moonlight.', gap: 16, sky: 'night', fort: 'keep', mine: 'keep', ai: 'hard', aiDelay: 5, kegs: 2, par: 200 },
  { id: 6, name: 'The Iron King', blurb: 'A bunker, a storm, and a king who will not fall.', gap: 20, sky: 'storm', fort: 'bunker', mine: 'keep', ai: 'hard', aiDelay: 4, kegs: 2, hp: 150, par: 260 },
];

// sigma: aiming error in metres. think: pause between actions in seconds.
export const AI_LEVELS = {
  easy: { name: 'Squire', sigma: 9, think: 3.2 },
  medium: { name: 'Knight', sigma: 4, think: 1.6 },
  hard: { name: 'Warlord', sigma: 1.4, think: 0.7 },
};

// sky: gradient stops top to bottom. amb: colour multiplied over the world. hills: far to near.
export const SKIES = {
  day:    { sky: ['#4d8fcf', '#bcd9e8', '#f6dcae', '#eec489'], sun: [0.7, 0.2, '255,246,205', 1], amb: null, hills: ['#9db9c9', '#7f9f9f', '#63836f'], cloud: 'rgba(255,255,255,.78)', stars: 0 },
  dawn:   { sky: ['#5b79b8', '#e9b7a6', '#ffd9a0', '#ffc27a'], sun: [0.24, 0.52, '255,226,170', 1.3], amb: '#ffe9d6', hills: ['#b9a9c2', '#93879f', '#6c7377'], cloud: 'rgba(255,226,214,.8)', stars: 0 },
  sunset: { sky: ['#3b3f78', '#c9627a', '#ff9d52', '#ffcf72'], sun: [0.78, 0.6, '255,190,110', 1.5], amb: '#ffd0b0', hills: ['#a0688a', '#7a4e74', '#4c3b57'], cloud: 'rgba(255,170,140,.75)', stars: 0.25 },
  dusk:   { sky: ['#1d2452', '#5a4a86', '#c96f7c', '#f0a071'], sun: [0.15, 0.74, '255,170,120', 1.2], amb: '#c9bfe6', hills: ['#6d5f93', '#4d4673', '#353252'], cloud: 'rgba(200,160,190,.6)', stars: 0.6 },
  night:  { sky: ['#050a1e', '#0e1c44', '#1d3566', '#33507a'], moon: [0.72, 0.2], amb: '#93a5dc', hills: ['#253a63', '#1b2b4c', '#131f38'], cloud: 'rgba(120,140,190,.35)', stars: 1, lights: true, fireflies: true },
  storm:  { sky: ['#1a1f29', '#343c49', '#566270', '#6e7780'], amb: '#8d97a8', hills: ['#4b5663', '#3a444f', '#2b333c'], cloud: 'rgba(70,78,92,.85)', stars: 0, rain: true, lights: true },
};
