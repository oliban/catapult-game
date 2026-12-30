// Each battlefield's look. sun.x / sun.y are fractions of the screen.
export const THEMES = {
  dawn: {
    sky: ['#2b3a67', '#8a6f9e', '#f3a683', '#ffd9a0'],
    sun: { x: 0.68, y: 0.56, r: 34, color: '255,214,150' },
    mountains: ['#8d7ba3', '#6a5f86', '#463f62'], fog: '255,206,170',
    grass: ['#56803f', '#8ab254'], rock: ['#8a6a55', '#4a3734', '#1d151c'],
    clouds: 'rgba(255,214,190,.75)', tint: [1.04, 0.98, 0.95], weather: 'petals', water: ['#d99a86', '#4a3f68'],
  },
  noon: {
    sky: ['#2f74c0', '#62a7dd', '#b4dcea', '#e9f1df'],
    sun: { x: 0.74, y: 0.17, r: 30, color: '255,248,214' },
    mountains: ['#8fb0c9', '#6f94a0', '#4f7a5c'], fog: '210,232,240',
    grass: ['#5c9a3c', '#97c956'], rock: ['#a08a66', '#665440', '#231d1a'],
    clouds: 'rgba(255,255,255,.85)', tint: [1, 1, 1], weather: 'pollen', water: ['#6cc0dc', '#1f506e'],
  },
  sunset: {
    sky: ['#231b48', '#7c2f5c', '#e4633f', '#ffc15e'],
    sun: { x: 0.56, y: 0.5, r: 52, color: '255,170,80' },
    mountains: ['#a0485a', '#6d2f4e', '#3e1f3c'], fog: '255,150,100',
    grass: ['#5e6a32', '#a39a46'], rock: ['#8a4f3c', '#492a30', '#170e18'],
    clouds: 'rgba(255,150,110,.6)', tint: [1.06, 0.95, 0.9], weather: 'embers', water: ['#f08a54', '#3b2350'],
  },
  snow: {
    sky: ['#4a6691', '#7f9dc0', '#bdd1e3', '#eaf2f8'],
    sun: { x: 0.3, y: 0.2, r: 24, color: '240,248,255' },
    mountains: ['#a9bdd4', '#8099b8', '#5a7294'], fog: '225,238,250', snowCaps: true,
    grass: ['#c4d8e6', '#f4faff'], rock: ['#7b869a', '#495266', '#171b28'],
    clouds: 'rgba(240,246,252,.9)', tint: [0.96, 1, 1.06], weather: 'snow', water: ['#a9d5e8', '#2c4a6e'],
  },
  storm: {
    sky: ['#14192a', '#2b364d', '#4c5a6c', '#7c8790'],
    sun: { x: 0.2, y: 0.12, r: 0, color: '200,215,235' },
    mountains: ['#47546a', '#333e52', '#222a39'], fog: '130,145,165',
    grass: ['#3f5a39', '#64804a'], rock: ['#5d5a5c', '#35333a', '#101016'],
    clouds: 'rgba(52,60,78,.92)', tint: [0.9, 0.95, 1.04], weather: 'rain', water: ['#6a8396', '#1c2a3c'],
  },
  night: {
    sky: ['#050817', '#0d1535', '#213060', '#46507f'],
    sun: { x: 0.76, y: 0.2, r: 32, color: '214,228,255', moon: true },
    mountains: ['#2c3765', '#1d2649', '#11182f'], fog: '80,100,165', stars: true,
    grass: ['#27443c', '#40685a'], rock: ['#4a4560', '#27243a', '#07070f'],
    clouds: 'rgba(70,82,128,.55)', tint: [0.8, 0.86, 1.08], weather: 'fireflies', water: ['#4d69a8', '#0c1330'], torches: true,
  },
  dusk: {
    sky: ['#1a1440', '#43296b', '#9a4f86', '#f29a7a'],
    sun: { x: 0.45, y: 0.58, r: 40, color: '255,160,150' },
    mountains: ['#70477f', '#4e3266', '#2e1f48'], fog: '200,130,170', stars: true,
    grass: ['#3d5446', '#66805a'], rock: ['#6e4c62', '#392940', '#120d1c'],
    clouds: 'rgba(214,120,160,.55)', tint: [0.98, 0.9, 1.02], weather: 'fireflies', water: ['#b86c96', '#24183f'], torches: true,
  },
};
