// STARHAUL: The Kestrel Run — tuning constants, systems, ores, prices, upgrades.
// Every number the game balances on lives here so the other files read like rules,
// not arithmetic.
export const STEP = 1 / 60;
export const WORLD_WIDTH = 3600;
export const WORLD_HEIGHT = 2400;
export const BEST_KEY = 'starhaul-best-credits';

// The three star systems, in the order the warp gates open them. Deeper means
// richer ore, tougher raiders, bigger bounties.
export const SYSTEMS = [
  {
    name: 'Vireo',
    tint: '#7fb7ff',
    planets: [
      { name: 'Ember', x: 700, y: 500, r: 110, color: '#e2603a', ring: false, blurb: 'A scorched ember-world, still warm.' },
      { name: 'Tidepool', x: 2600, y: 1700, r: 130, color: '#3aa7a0', ring: false, blurb: 'Shallow seas under a thin sky.' },
    ],
    station: { name: 'Haven Station', x: 1500, y: 800 },
    gate: { x: 3350, y: 1200, to: 1 },
    beltCount: 26,
    raiderCount: 3,
    flareZones: [{ x: 2400, y: 500, r: 260 }],
  },
  {
    name: 'Halcyon',
    tint: '#b78cff',
    planets: [
      { name: 'Glassmere', x: 900, y: 1800, r: 120, color: '#8fd0e8', ring: true, blurb: 'Glass deserts that sing in the wind.' },
      { name: 'Rust', x: 2700, y: 600, r: 100, color: '#b0562f', ring: false, blurb: 'An old mining world, picked clean.' },
    ],
    station: { name: 'Port Meridian', x: 1800, y: 1200 },
    gate: { x: 250, y: 1200, to: 2 },
    beltCount: 30,
    raiderCount: 5,
    flareZones: [{ x: 1200, y: 600, r: 280 }, { x: 2900, y: 1900, r: 240 }],
  },
  {
    name: 'Kestrel Deep',
    tint: '#ff9d6b',
    planets: [
      { name: 'Pale', x: 1800, y: 1200, r: 150, color: '#d8d8e8', ring: true, blurb: 'A pale giant at the edge of the chart.' },
    ],
    station: { name: 'Wayfarer Gate', x: 600, y: 1900 },
    gate: null,
    beltCount: 34,
    raiderCount: 7,
    flareZones: [{ x: 1800, y: 1200, r: 420 }],
  },
];

// Ores: what they sell for, where they hide, and the colour their chunks fly in.
export const ORES = {
  ferrite: { name: 'Ferrite', price: 6, color: '#c98a4b', systems: [0, 1, 2] },
  cryonite: { name: 'Cryonite', price: 14, color: '#6fd3ff', systems: [1, 2] },
  aurum: { name: 'Aurum', price: 34, color: '#ffd94a', systems: [2] },
  fuel: { name: 'Fuel crystal', price: 0, color: '#7dff8a', systems: [0, 1, 2] },
};

export const SHIP = {
  thrust: 240,
  maxSpeed: 340,
  turnRate: 5.2,
  radius: 16,
  startFuel: 100,
  startHull: 100,
  startShield: 50,
  startCredits: 60,
  startCargoCap: 24,
  fuelPerSecondThrust: 2.2,
  warpFuelCost: 25,
  rescueFee: 40,
  rescueFuel: 30,
  fireRange: 300,
  fireCooldown: 0.22,
  bulletSpeed: 620,
  bulletDamage: 34,
};

// One upgrade level each; costs rise per level, five levels each.
export const UPGRADES = {
  engine: { name: 'Engine', desc: '+18% thrust, +10% top speed', base: 40, step: 35, max: 5 },
  cargo: { name: 'Cargo hold', desc: '+12 ore capacity', base: 35, step: 30, max: 5 },
  laser: { name: 'Mining laser', desc: '+35% mining speed', base: 45, step: 40, max: 5 },
  shields: { name: 'Shields', desc: '+30 max shield', base: 50, step: 45, max: 5 },
  tank: { name: 'Fuel tank', desc: '+40 max fuel', base: 30, step: 25, max: 5 },
};

export const FUEL_PRICE_PER_UNIT = 0.5; // credits per unit of fuel at a station
export const RAIDER_BOUNTY = 25;
export const RAIDER_HULL = 40;
export const RAIDER_SPEED = 150;
export const RAIDER_SHOT_COOLDOWN = 1.6;
export const RAIDER_BULLET_SPEED = 300;
export const DOCK_RADIUS = 130;
export const GATE_RADIUS = 110;
export const SCAN_RADIUS = 520;
export const FLARE_DPS = 9;
export const SHIELD_REGEN_PER_SECOND = 1.6;
