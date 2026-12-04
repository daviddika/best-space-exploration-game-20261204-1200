// Screenshot scenes behind ?shot=start|mine|battle|warp (with &seed=N). Each one
// sets the world to a fixed, hand-placed state and returns the screen to draw —
// the frame is then painted by the game's own renderer, so every screenshot is
// a real render of the game's code, not a mock-up.
import { ORES, SHIP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

function addLog(state, text) {
  state.log.unshift(text);
  if (state.log.length > 40) state.log.length = 40;
}

function placeShip(state, x, y, angle) {
  const ship = state.ship;
  ship.x = x;
  ship.y = y;
  ship.vx = 0;
  ship.vy = 0;
  ship.angle = angle;
}

function findAsteroid(state, ore, index) {
  const sys = state.systems[state.systemIndex];
  const rocks = sys.asteroids.filter((a) => a.ore === ore && a.amount > 0);
  return rocks[Math.min(index, rocks.length - 1)] || sys.asteroids[0];
}

/**
 * Stage the named scene on a fresh world and return { screen, best } for the
 * renderer. Unknown names fall back to the title scene.
 */
export function setActiveMission(state, id) {
  for (const m of state.missions) m.active = m.id === id;
}

export function stageShot(name, world) {
  const state = world.state;
  world.reset();
  const ship = state.ship;
  if (name === 'mine') return stageMine(state);
  if (name === 'battle') return stageBattle(state);
  if (name === 'warp') return stageWarp(state);
  return stageStart(state);
}

function stageStart(state) {
  const sys = state.systems[0];
  const ship = state.ship;
  placeShip(state, sys.station.x, sys.station.y + 90, -Math.PI / 2);
  ship.credits = 142;
  ship.fuel = 96;
  ship.cargo.ferrite = 7;
  ship.cargo.cryonite = 2;
  state.discoveredPlanets = ['Ember'];
  state.discoveredOres = ['ferrite'];
  state.surveyed.Ember = 99;
  state.log = [];
  addLog(state, 'Surveyed Ember: a scorched ember-world, still warm.');
  addLog(state, 'First Ferrite mined — worth 6 cr each.');
  addLog(state, 'Kestrel cleared for departure from Haven Station.');
  addLog(state, 'Mission board: haul 10 Ferrite to the quartermaster.');
  state.missions[0].progress = 7;
  return { screen: SCREEN_TITLE, best: 0 };
}

function stageMine(state) {
  const sys = state.systems[0];
  const ship = state.ship;
  const rock = findAsteroid(state, 'ferrite', 3);
  placeShip(state, rock.x - 150, rock.y + 40, Math.atan2(rock.y - (rock.y + 40), rock.x - (rock.x - 150)));
  ship.angle = Math.atan2(rock.y - ship.y, rock.x - ship.x);
  ship.fuel = 78;
  ship.credits = 96;
  ship.cargo.ferrite = 9;
  ship.cargo.cryonite = 1;
  state.mining.active = true;
  state.mining.target = rock;
  state.mining.x = rock.x;
  state.mining.y = rock.y;
  rock.amount = 5;
  for (let i = 0; i < 10; i += 1) {
    const a = Math.random() * Math.PI * 2;
    state.particles.push({
      x: rock.x + Math.cos(a) * 14, y: rock.y + Math.sin(a) * 14,
      vx: Math.cos(a) * 60, vy: Math.sin(a) * 60,
      life: 0.5, maxLife: 0.5, size: 2.5, color: ORES.ferrite.color,
    });
  }
  state.floaters.push({ x: rock.x, y: rock.y - 30, text: '+1 FERRITE', color: '#c98a4b', life: 1.2 });
  state.log = [];
  addLog(state, 'First Ferrite mined — worth 6 cr each.');
  addLog(state, 'Mining Ferrite… hold 9/24 in the hold.');
  addLog(state, 'Vireo belt: rich in Ferrite, watch for raiders.');
  state.missions[0].progress = 9;
  state.missions[0].active = true;
  return { screen: SCREEN_PLAY, best: 0 };
}

function stageBattle(state) {
  const sys = state.systems[0];
  const ship = state.ship;
  const planet = sys.planets[0]; // Ember
  placeShip(state, planet.x + planet.r + 180, planet.y + 60, Math.PI);
  ship.hull = 62;
  ship.shield = 18;
  ship.fuel = 64;
  ship.credits = 210;
  ship.cargo.ferrite = 12;
  ship.cargo.cryonite = 3;
  const raiders = sys.raiders.filter((r) => r.alive);
  const spots = [
    { dx: -180, dy: -90 }, { dx: -140, dy: 120 }, { dx: 60, dy: -160 },
  ];
  raiders.forEach((r, i) => {
    const spot = spots[i % spots.length];
    r.x = ship.x + spot.dx;
    r.y = ship.y + spot.dy;
    r.angle = Math.atan2(ship.y - r.y, ship.x - r.x);
    r.hull = 40;
  });
  // Player blaster fire mid-flight and an enemy shot incoming.
  state.bullets = [
    { x: ship.x - 60, y: ship.y - 8, vx: -620, vy: -40, life: 0.8 },
    { x: ship.x - 110, y: ship.y + 14, vx: -620, vy: 30, life: 0.8 },
  ];
  state.enemyBullets = [
    { x: ship.x + 90, y: ship.y - 40, vx: 300, vy: 60, life: 1.5 },
  ];
  // A fresh explosion where a raider just died.
  for (let i = 0; i < 22; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const sp = 50 + Math.random() * 200;
    state.particles.push({
      x: ship.x - 220, y: ship.y - 130,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 0.5 + Math.random() * 0.5, maxLife: 1.0, size: 2 + Math.random() * 3,
      color: ['#ff9d4a', '#ffd94a', '#ff6b5e'][i % 3],
    });
  }
  state.kills = 1;
  state.log = [];
  addLog(state, 'Raider destroyed — bounty +25 cr.');
  addLog(state, 'Hull hit (raider fire) — hull 62%.');
  addLog(state, 'Raiders near Ember — shields up!');
  state.missions[0].progress = 9;
  setActiveMission(state, 'm3');
  state.missions[2].progress = 1;
  return { screen: SCREEN_PLAY, best: 0 };
}

function stageWarp(state) {
  state.systemIndex = 1; // Halcyon
  const sys = state.systems[1];
  const ship = state.ship;
  // Park the Kestrel between the warp gate and Glassmere so both read in one frame.
  placeShip(state, sys.gate.x + 450, sys.gate.y + 320, Math.PI);
  ship.fuel = 71;
  ship.credits = 265;
  ship.cargo.ferrite = 6;
  ship.cargo.cryonite = 4;
  state.warpFx = 1.1;
  state.discoveredSystems = ['Vireo', 'Halcyon'];
  state.discoveredPlanets = ['Ember', 'Tidepool'];
  state.discoveredOres = ['ferrite', 'cryonite'];
  const aurumRock = findAsteroid(state, 'cryonite', 1);
  aurumRock.x = ship.x + 240;
  aurumRock.y = ship.y - 110;
  aurumRock.amount = 8;
  state.log = [];
  addLog(state, 'New system discovered: Halcyon.');
  addLog(state, 'Warped to Halcyon — 25 fuel.');
  addLog(state, 'First Cryonite mined — worth 14 cr each.');
  addLog(state, 'Glassmere ahead — glass deserts that sing in the wind.');
  state.missions[0].progress = 6;
  state.missions[3].done = true;
  state.missions[3].progress = 1;
  setActiveMission(state, 'm5');
  state.missions[4].progress = 4;
  return { screen: SCREEN_PLAY, best: 0 };
}
