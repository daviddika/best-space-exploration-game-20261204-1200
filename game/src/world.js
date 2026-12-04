// World generation and the simulation: star systems, asteroid belts, stations,
// warp gates, raider drones, solar flares, mining, trading, missions and rescue.
// The renderer only paints this state; every rule lives here.
import {
  DOCK_RADIUS, FLARE_DPS, FUEL_PRICE_PER_UNIT, GATE_RADIUS, ORES, RAIDER_BOUNTY,
  RAIDER_BULLET_SPEED, RAIDER_HULL, RAIDER_SHOT_COOLDOWN, RAIDER_SPEED, SCAN_RADIUS,
  SHIELD_REGEN_PER_SECOND, SHIP, SYSTEMS, UPGRADES, WORLD_HEIGHT, WORLD_WIDTH,
} from './config.js';

export const EVENT_NONE = 0;
export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_MINED = 4;
export const EVENT_KILL = 8;
export const EVENT_WARP = 16;
export const EVENT_MISSION = 32;
export const EVENT_DOCK = 64;
export const EVENT_FLARE = 128;

const TAU = Math.PI * 2;

function makeLog(state, text) {
  state.log.unshift(text);
  if (state.log.length > 40) state.log.length = 40;
}

function oreKindForSystem(rng, systemIndex) {
  const roll = rng.next();
  if (systemIndex === 2) {
    if (roll < 0.34) return 'aurum';
    if (roll < 0.62) return 'cryonite';
    if (roll < 0.72) return 'fuel';
    return 'ferrite';
  }
  if (systemIndex === 1) {
    if (roll < 0.38) return 'cryonite';
    if (roll < 0.46) return 'fuel';
    return 'ferrite';
  }
  if (roll < 0.08) return 'fuel';
  return 'ferrite';
}

function buildSystem(def, rng, index) {
  const planets = def.planets.map((p) => ({ ...p }));
  const asteroids = [];
  for (let i = 0; i < def.beltCount; i += 1) {
    const angle = rng.next() * TAU;
    const beltR = rng.range(420, 1050);
    const cx = WORLD_WIDTH / 2 + Math.cos(angle) * beltR * 0.9;
    const cy = WORLD_HEIGHT / 2 + Math.sin(angle) * beltR * 0.75;
    const kind = oreKindForSystem(rng, index);
    asteroids.push({
      x: Math.max(80, Math.min(WORLD_WIDTH - 80, cx + rng.range(-160, 160))),
      y: Math.max(80, Math.min(WORLD_HEIGHT - 80, cy + rng.range(-160, 160))),
      r: rng.range(16, 34),
      ore: kind,
      amount: kind === 'aurum' ? rng.int(4, 7) : rng.int(6, 12),
      maxAmount: 12,
      spin: rng.range(-0.4, 0.4),
      rot: rng.next() * TAU,
      mined: 0,
    });
  }
  for (const a of asteroids) a.maxAmount = a.amount;
  const raiders = [];
  for (let i = 0; i < def.raiderCount; i += 1) {
    raiders.push({
      x: rng.range(300, WORLD_WIDTH - 300),
      y: rng.range(300, WORLD_HEIGHT - 300),
      vx: 0, vy: 0, angle: 0,
      hull: RAIDER_HULL, cooldown: rng.range(0.5, 1.6),
      flash: 0, alive: true,
    });
  }
  return {
    name: def.name,
    tint: def.tint,
    planets,
    asteroids,
    raiders,
    station: { ...def.station },
    gate: def.gate ? { ...def.gate } : null,
    flares: def.flareZones.map((f) => ({ ...f })),
    stars: Array.from({ length: 170 }, () => ({
      x: rng.next() * WORLD_WIDTH,
      y: rng.next() * WORLD_HEIGHT,
      r: rng.range(0.6, 2.2),
      tw: rng.range(0, TAU),
    })),
  };
}

export function missionListFor(state) {
  return state.missions;
}

export function cargoUsed(ship) {
  return ship.cargo.ferrite + ship.cargo.cryonite + ship.cargo.aurum;
}

export function cargoCapacity(ship) {
  return SHIP.startCargoCap + ship.upgrades.cargo * 12;
}

export function maxFuel(ship) {
  return SHIP.startFuel + ship.upgrades.tank * 40;
}

export function maxShield(ship) {
  return SHIP.startShield + ship.upgrades.shields * 30;
}

export function thrustPower(ship) {
  return SHIP.thrust * (1 + ship.upgrades.engine * 0.18);
}

export function mineRate(ship) {
  return 1.6 * (1 + ship.upgrades.laser * 0.35);
}

export function upgradeCost(kind, level) {
  const u = UPGRADES[kind];
  return u.base + u.step * level;
}

function freshMissions(state) {
  return [
    {
      id: 'm1', kind: 'deliver', title: 'Haul 10 Ferrite to Haven Station',
      desc: 'The station quartermaster needs Ferrite for hull plating.',
      goal: 10, reward: 80, active: true, done: false, progress: 0,
    },
    {
      id: 'm2', kind: 'survey', title: 'Survey Tidepool',
      desc: 'Fly within scan range of Tidepool and hold still to chart it.',
      goal: 1, reward: 60, active: false, done: false, target: 'Tidepool', progress: 0,
    },
    {
      id: 'm3', kind: 'clear', title: 'Clear 3 Raiders in Vireo',
      desc: 'Raider drones are harassing the belt. Drive them off.',
      goal: 3, reward: 120, active: false, done: false, progress: 0,
    },
    {
      id: 'm4', kind: 'reach', title: 'Reach Halcyon',
      desc: 'Take the warp gate to the Halcyon system and chart it.',
      goal: 1, reward: 100, active: false, done: false, target: 'Halcyon', progress: 0,
    },
    {
      id: 'm5', kind: 'mine', title: 'Mine 5 Cryonite',
      desc: 'Cryonite only grows in the Halcyon belt. Bring back 5.',
      goal: 5, reward: 150, active: false, done: false, progress: 0,
    },
  ];
}

export function createWorld(random) {
  const systems = SYSTEMS.map((def, i) => buildSystem(def, random, i));
  const state = {
    time: 0,
    systemIndex: 0,
    systems,
    ship: null,
    bullets: [],
    enemyBullets: [],
    particles: [],
    floaters: [],
    log: [],
    missions: [],
    discoveredSystems: ['Vireo'],
    discoveredPlanets: [],
    discoveredOres: [],
    kills: 0,
    minedTotal: 0,
    surveyed: {},
    warpFx: 0,
    docked: false,
    nearStation: false,
    nearGate: false,
    inFlare: false,
    flareWarn: false,
    scanPulse: 0,
    mining: { active: false, x: 0, y: 0, target: null },
    rescueTimer: 0,
    gameOver: false,
    gameOverReason: '',
    bestCredits: 0,
  };
  const world = {
    state,
    reset() {
      state.time = 0;
      state.systemIndex = 0;
      state.ship = {
        x: 1500, y: 950, vx: 0, vy: 0, angle: -Math.PI / 2,
        hull: SHIP.startHull, maxHull: SHIP.startHull,
        shield: SHIP.startShield,
        fuel: SHIP.startFuel,
        credits: SHIP.startCredits,
        cargo: { ferrite: 0, cryonite: 0, aurum: 0 },
        upgrades: { engine: 0, cargo: 0, laser: 0, shields: 0, tank: 0 },
      };
      state.bullets = [];
      state.enemyBullets = [];
      state.particles = [];
      state.floaters = [];
      state.log = [];
      state.missions = freshMissions(state);
      state.discoveredSystems = ['Vireo'];
      state.discoveredPlanets = [];
      state.discoveredOres = [];
      state.kills = 0;
      state.minedTotal = 0;
      state.surveyed = {};
      state.warpFx = 0;
      state.docked = false;
      state.nearStation = false;
      state.nearGate = false;
      state.inFlare = false;
      state.flareWarn = false;
      state.scanPulse = 0;
      state.mining = { active: false, x: 0, y: 0, target: null };
      state.rescueTimer = 0;
      state.gameOver = false;
      state.gameOverReason = '';
      makeLog(state, 'Kestrel cleared for departure from Haven Station.');
      makeLog(state, 'Mission board: haul 10 Ferrite to the quartermaster.');
      makeLog(state, 'Tip: hold fire near an asteroid to mine it.');
    },
    step,
  };
  world.reset();
  return world;

  // ---- the simulation, one fixed step ----
  function step(dt, input, attract) {
    const s = state;
    const ship = s.ship;
    if (s.gameOver) return EVENT_OVER;
    s.time += dt;
    let events = EVENT_NONE;
    const sys = s.systems[s.systemIndex];

    // Title-screen drift: the ship idles near the station while asteroids spin.
    if (attract) {
      for (const a of sys.asteroids) a.rot += a.spin * dt;
      ship.angle += dt * 0.15;
      return EVENT_NONE;
    }

    // --- flight: thrust + drift, fuel only burns while thrusting ---
    const thrusting = (input.tx !== 0 || input.ty !== 0) && ship.fuel > 0;
    if (thrusting) {
      const power = thrustPower(ship);
      ship.vx += input.tx * power * dt;
      ship.vy += input.ty * power * dt;
      ship.fuel = Math.max(0, ship.fuel - SHIP.fuelPerSecondThrust * dt);
      spawnThrustParticles(s);
    }
    const maxSpeed = SHIP.maxSpeed * (1 + ship.upgrades.engine * 0.1);
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > maxSpeed) {
      ship.vx = (ship.vx / speed) * maxSpeed;
      ship.vy = (ship.vy / speed) * maxSpeed;
    }
    ship.vx *= Math.pow(0.4, dt);
    ship.vy *= Math.pow(0.4, dt);
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    ship.x = Math.max(40, Math.min(WORLD_WIDTH - 40, ship.x));
    ship.y = Math.max(40, Math.min(WORLD_HEIGHT - 40, ship.y));
    ship.angle = Math.atan2(input.aimY - ship.y, input.aimX - ship.x);
    if (Number.isNaN(ship.angle)) ship.angle = 0;

    // Shields slowly regenerate out of combat.
    ship.shield = Math.min(maxShield(ship), ship.shield + SHIELD_REGEN_PER_SECOND * dt);
    if (s.warpFx > 0) s.warpFx -= dt;
    if (s.scanPulse > 0) s.scanPulse -= dt;

    // --- proximity: station, gate, flares, planets ---
    const station = sys.station;
    const dStation = Math.hypot(ship.x - station.x, ship.y - station.y);
    s.nearStation = dStation < DOCK_RADIUS;
    s.nearGate = sys.gate ? Math.hypot(ship.x - sys.gate.x, ship.y - sys.gate.y) < GATE_RADIUS : false;
    s.inFlare = false;
    s.flareWarn = false;
    for (const f of sys.flares) {
      const d = Math.hypot(ship.x - f.x, ship.y - f.y);
      if (d < f.r) {
        s.inFlare = true;
        damageShip(s, FLARE_DPS * dt, 'solar flare');
        if (Math.random() < dt * 2) events |= EVENT_FLARE;
      } else if (d < f.r + 160) {
        s.flareWarn = true;
      }
    }

    // Survey: hold still near an uncharted planet and the scan completes.
    for (const p of sys.planets) {
      if (s.surveyed[p.name]) continue;
      const d = Math.hypot(ship.x - p.x, ship.y - p.y);
      if (d < p.r + SCAN_RADIUS) {
        s.surveyed[p.name] = (s.surveyed[p.name] || 0) + dt;
        if (s.surveyed[p.name] > 2.5) {
          s.surveyed[p.name] = 99;
          s.discoveredPlanets.push(p.name);
          makeLog(s, `Surveyed ${p.name}: ${p.blurb}`);
          checkMissions(s, 'survey', p.name);
        }
      }
    }

    // --- firing: mining laser on asteroids, blaster on raiders ---
    s.mining.active = false;
    if (input.firing && ship.fuel >= 0) {
      const aimX = ship.x + Math.cos(ship.angle) * SHIP.fireRange;
      const aimY = ship.y + Math.sin(ship.angle) * SHIP.fireRange;
      let nearestRock = null;
      let nearestD = SHIP.fireRange;
      for (const a of sys.asteroids) {
        if (a.amount <= 0) continue;
        const d = Math.hypot(a.x - ship.x, a.y - ship.y);
        const along = (a.x - ship.x) * Math.cos(ship.angle) + (a.y - ship.y) * Math.sin(ship.angle);
        const perp = Math.abs((a.x - ship.x) * Math.sin(ship.angle) - (a.y - ship.y) * Math.cos(ship.angle));
        if (along > 0 && along < SHIP.fireRange && perp < a.r + 14 && d < nearestD) {
          nearestRock = a;
          nearestD = d;
        }
      }
      if (nearestRock) {
        s.mining.active = true;
        s.mining.target = nearestRock;
        s.mining.x = nearestRock.x;
        s.mining.y = nearestRock.y;
        events |= mineAsteroid(s, nearestRock, dt);
      } else if (s.fireCooldown === undefined || s.time - (s.lastShotAt || -99) > SHIP.fireCooldown) {
        s.lastShotAt = s.time;
        s.bullets.push({
          x: ship.x + Math.cos(ship.angle) * 22,
          y: ship.y + Math.sin(ship.angle) * 22,
          vx: Math.cos(ship.angle) * SHIP.bulletSpeed + ship.vx,
          vy: Math.sin(ship.angle) * SHIP.bulletSpeed + ship.vy,
          life: 0.9,
        });
        events |= EVENT_NONE;
      }
    }

    // --- player bullets vs raiders ---
    for (const b of s.bullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      for (const r of sys.raiders) {
        if (!r.alive) continue;
        if (Math.hypot(b.x - r.x, b.y - r.y) < 20) {
          r.hull -= SHIP.bulletDamage;
          r.flash = 0.15;
          b.life = 0;
          spawnSparks(s, b.x, b.y, '#ffd94a', 6);
          if (r.hull <= 0) {
            r.alive = false;
            s.kills += 1;
            ship.credits += RAIDER_BOUNTY;
            spawnExplosion(s, r.x, r.y);
            makeLog(s, `Raider destroyed — bounty +${RAIDER_BOUNTY} cr.`);
            checkMissions(s, 'clear');
            events |= EVENT_KILL;
          }
          break;
        }
      }
    }
    s.bullets = s.bullets.filter((b) => b.life > 0);

    // --- raider AI: chase, strafe, shoot ---
    for (const r of sys.raiders) {
      if (!r.alive) continue;
      if (r.flash > 0) r.flash -= dt;
      const dx = ship.x - r.x;
      const dy = ship.y - r.y;
      const d = Math.hypot(dx, dy) || 1;
      const want = d > 260 ? 1 : d < 170 ? -0.6 : 0.25;
      r.vx += (dx / d) * RAIDER_SPEED * want * dt * 2;
      r.vy += (dy / d) * RAIDER_SPEED * want * dt * 2;
      r.vx *= Math.pow(0.5, dt);
      r.vy *= Math.pow(0.5, dt);
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.angle = Math.atan2(dy, dx);
      r.cooldown -= dt;
      if (d < 520 && !s.docked && r.cooldown <= 0) {
        r.cooldown = RAIDER_SHOT_COOLDOWN * (0.8 + Math.random() * 0.5);
        s.enemyBullets.push({
          x: r.x, y: r.y,
          vx: (dx / d) * RAIDER_BULLET_SPEED,
          vy: (dy / d) * RAIDER_BULLET_SPEED,
          life: 2.2,
        });
      }
      // Ramming hurts both — but a docked ship is safe inside the station.
      if (d < 30 && !s.docked) {
        damageShip(s, 12, 'raider ram');
        r.hull -= 8;
        events |= EVENT_HIT;
        ship.vx += (dx / d) * 120;
        ship.vy += (dy / d) * 120;
      }
    }

    // --- enemy bullets vs the ship ---
    for (const b of s.enemyBullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (!s.docked && Math.hypot(b.x - ship.x, b.y - ship.y) < SHIP.radius + 4) {
        b.life = 0;
        damageShip(s, 9, 'raider fire');
        spawnSparks(s, ship.x, ship.y, '#ff6b5e', 8);
        events |= EVENT_HIT;
      }
    }
    s.enemyBullets = s.enemyBullets.filter((b) => b.life > 0);

    // --- asteroid collisions ---
    for (const a of sys.asteroids) {
      a.rot += a.spin * dt;
      const d = Math.hypot(ship.x - a.x, ship.y - a.y);
      if (d < a.r + SHIP.radius - 4 && speed > 60) {
        const push = (a.r + SHIP.radius - d) || 1;
        const nx = (ship.x - a.x) / (d || 1);
        const ny = (ship.y - a.y) / (d || 1);
        ship.x += nx * push;
        ship.y += ny * push;
        const impact = Math.min(18, speed * 0.06);
        damageShip(s, impact, 'asteroid impact');
        ship.vx = nx * 90 + ship.vx * -0.3;
        ship.vy = ny * 90 + ship.vy * -0.3;
        spawnSparks(s, ship.x, ship.y, '#c98a4b', 6);
        events |= EVENT_HIT;
      }
    }

    // --- planet gravity-lite: bumping a planet hurts, it never pulls you in ---
    for (const p of sys.planets) {
      const d = Math.hypot(ship.x - p.x, ship.y - p.y);
      if (d < p.r + SHIP.radius) {
        const nx = (ship.x - p.x) / (d || 1);
        const ny = (ship.y - p.y) / (d || 1);
        ship.x = p.x + nx * (p.r + SHIP.radius + 2);
        ship.y = p.y + ny * (p.r + SHIP.radius + 2);
        damageShip(s, 6, 'planet graze');
        ship.vx = nx * 120;
        ship.vy = ny * 120;
        events |= EVENT_HIT;
      }
    }

    // --- warp ---
    if (input.interact && s.nearGate && sys.gate && ship.fuel >= SHIP.warpFuelCost) {
      const target = sys.gate.to;
      ship.fuel -= SHIP.warpFuelCost;
      s.systemIndex = target;
      const next = s.systems[target];
      s.ship.x = next.gate ? next.gate.x : next.station.x;
      s.ship.y = (next.gate ? next.gate.y : next.station.y) + 160;
      s.ship.vx = 0;
      s.ship.vy = 0;
      s.warpFx = 1.2;
      if (!s.discoveredSystems.includes(next.name)) {
        s.discoveredSystems.push(next.name);
        makeLog(s, `New system discovered: ${next.name}.`);
        checkMissions(s, 'reach', next.name);
      }
      makeLog(s, `Warped to ${next.name} — ${SHIP.warpFuelCost} fuel.`);
      events |= EVENT_WARP;
    } else if (input.interact && s.nearGate && sys.gate && ship.fuel < SHIP.warpFuelCost) {
      makeLog(s, `Warp needs ${SHIP.warpFuelCost} fuel — you have ${Math.floor(ship.fuel)}.`);
    }

    // --- docking ---
    if (input.interact && s.nearStation && !s.docked) {
      s.docked = true;
      makeLog(s, `Docked at ${sys.station.name}.`);
      events |= EVENT_DOCK;
    }

    // --- running dry: drift, then a rescue tug (for a fee) ---
    if (ship.fuel <= 0 && speed < 25 && !s.docked) {
      s.rescueTimer += dt;
      if (s.rescueTimer > 5) {
        s.rescueTimer = 0;
        if (ship.credits >= SHIP.rescueFee) {
          ship.credits -= SHIP.rescueFee;
          ship.fuel = SHIP.rescueFuel;
          ship.x = sys.station.x;
          ship.y = sys.station.y + 120;
          ship.vx = 0;
          ship.vy = 0;
          makeLog(s, `Rescue tug hauled you in — fee ${SHIP.rescueFee} cr, +${SHIP.rescueFuel} fuel.`);
        } else {
          return endGame(s, 'Stranded without fuel or credits.');
        }
      }
    } else {
      s.rescueTimer = 0;
    }

    // --- mission progress that is just counting ---
    checkMissions(s, 'tick');

    // --- particles and floaters ---
    for (const p of s.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      p.vx *= Math.pow(0.6, dt);
      p.vy *= Math.pow(0.6, dt);
    }
    s.particles = s.particles.filter((p) => p.life > 0);
    for (const f of s.floaters) {
      f.y -= 22 * dt;
      f.life -= dt;
    }
    s.floaters = s.floaters.filter((f) => f.life > 0);

    if (ship.hull <= 0) return endGame(s, 'Hull destroyed.');
    return events;
  }

  function endGame(s, reason) {
    s.gameOver = true;
    s.gameOverReason = reason;
    s.bestCredits = Math.max(s.bestCredits, s.ship.credits);
    makeLog(s, `Run over: ${reason}`);
    return EVENT_OVER;
  }

  function damageShip(s, amount, source) {
    const ship = s.ship;
    if (ship.shield > 0) {
      const absorbed = Math.min(ship.shield, amount);
      ship.shield -= absorbed;
      amount -= absorbed;
    }
    if (amount > 0) ship.hull = Math.max(0, ship.hull - amount);
    if (amount > 0 && source) {
      // Small nudge so repeated hits are visible in the log without spamming it.
      if (s.time - (s.lastDamageLog || -99) > 4) {
        s.lastDamageLog = s.time;
        makeLog(s, `Hull hit (${source}) — hull ${Math.ceil(ship.hull)}%.`);
      }
    }
  }

  function mineAsteroid(s, rock, dt) {
    const ship = s.ship;
    const rate = mineRate(ship) * dt;
    rock.mineAcc = (rock.mineAcc || 0) + rate;
    if (rock.ore === 'fuel') {
      // Green fuel crystals refill the tank instead of the hold.
      if (rock.mineAcc >= 1) {
        rock.mineAcc -= 1;
        rock.amount -= 1;
        const gained = Math.min(12, maxFuel(ship) - ship.fuel);
        ship.fuel += gained;
        s.floaters.push({ x: rock.x, y: rock.y - 20, text: `+${gained} FUEL`, color: '#7dff8a', life: 1.2 });
        spawnSparks(s, rock.x, rock.y, '#7dff8a', 5);
        if (rock.amount <= 0) makeLog(s, 'Fuel crystal vein exhausted.');
        return EVENT_MINED;
      }
      return EVENT_NONE;
    }
    if (cargoUsed(ship) >= cargoCapacity(ship)) {
      if (s.time - (s.lastFullLog || -99) > 5) {
        s.lastFullLog = s.time;
        makeLog(s, 'Cargo hold full — sell at a station.');
      }
      return EVENT_NONE;
    }
    if (rock.mineAcc >= 1) {
      rock.mineAcc -= 1;
      rock.amount -= 1;
      ship.cargo[rock.ore] += 1;
      s.minedTotal += 1;
      spawnSparks(s, rock.x, rock.y, ORES[rock.ore].color, 4);
      if (!s.discoveredOres.includes(rock.ore)) {
        s.discoveredOres.push(rock.ore);
        makeLog(s, `First ${ORES[rock.ore].name} mined — worth ${ORES[rock.ore].price} cr each.`);
      }
      if (rock.amount <= 0) makeLog(s, `Asteroid mined out (${ORES[rock.ore].name}).`);
      checkMissions(s, 'mine', rock.ore);
      return EVENT_MINED;
    }
    return EVENT_NONE;
  }

  function checkMissions(s, kind, what) {
    if (kind === 'mine' && what === 'cryonite') s.minedCryonite = (s.minedCryonite || 0) + 1;
    for (const m of s.missions) {
      if (m.done) continue;
      let progress = 0;
      if (m.kind === 'deliver') progress = Math.min(m.goal, s.ship.cargo.ferrite + (s.deliveredFerrite || 0));
      if (m.kind === 'survey') progress = s.surveyed[m.target] === 99 ? 1 : 0;
      if (m.kind === 'clear') progress = Math.min(m.goal, s.kills);
      if (m.kind === 'reach') progress = s.discoveredSystems.includes(m.target) ? 1 : 0;
      if (m.kind === 'mine') progress = Math.min(m.goal, s.minedCryonite || 0);
      m.progress = progress;
      if (progress >= m.goal) {
        m.done = true;
        s.ship.credits += m.reward;
        makeLog(s, `Mission complete: ${m.title} — +${m.reward} cr.`);
        const next = s.missions.find((x) => !x.done && !x.active);
        if (next) {
          next.active = true;
          makeLog(s, `New mission: ${next.title}.`);
        }
      }
    }
  }

  function spawnThrustParticles(s) {
    const ship = s.ship;
    const back = ship.angle + Math.PI;
    s.particles.push({
      x: ship.x + Math.cos(back) * 18 + (Math.random() - 0.5) * 6,
      y: ship.y + Math.sin(back) * 18 + (Math.random() - 0.5) * 6,
      vx: Math.cos(back) * 60 + (Math.random() - 0.5) * 30,
      vy: Math.sin(back) * 60 + (Math.random() - 0.5) * 30,
      life: 0.4, maxLife: 0.4, size: 2.5, color: '#ffb35c',
    });
  }

  function spawnSparks(s, x, y, color, n) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * TAU;
      const sp = 40 + Math.random() * 90;
      s.particles.push({
        x, y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0.5, maxLife: 0.5, size: 2, color,
      });
    }
  }

  function spawnExplosion(s, x, y) {
    for (let i = 0; i < 26; i += 1) {
      const a = Math.random() * TAU;
      const sp = 50 + Math.random() * 220;
      s.particles.push({
        x, y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0.6 + Math.random() * 0.5, maxLife: 1.1, size: 2 + Math.random() * 3,
        color: ['#ff9d4a', '#ffd94a', '#ff6b5e'][i % 3],
      });
    }
  }
}

// ---- station trading, called from the dock panel ----
export function sellAllOre(state) {
  const ship = state.ship;
  let earned = 0;
  let soldFerrite = 0;
  for (const kind of ['ferrite', 'cryonite', 'aurum']) {
    earned += ship.cargo[kind] * ORES[kind].price;
    if (kind === 'ferrite') soldFerrite = ship.cargo[kind];
    ship.cargo[kind] = 0;
  }
  if (earned > 0) {
    ship.credits += earned;
    const m = state.missions.find((x) => x.kind === 'deliver' && !x.done);
    if (m && soldFerrite > 0) {
      // Selling counts toward the haul: the quartermaster got his Ferrite.
      state.deliveredFerrite = (state.deliveredFerrite || 0) + soldFerrite;
    }
    makeLog(state, `Sold ore for ${earned} cr at ${state.systems[state.systemIndex].station.name}.`);
  }
  return earned;
}

export function refuelCost(state, amount) {
  return Math.ceil(amount * FUEL_PRICE_PER_UNIT);
}

export function buyFuel(state, amount) {
  const ship = state.ship;
  const room = maxFuel(ship) - ship.fuel;
  const take = Math.min(amount, room);
  const cost = refuelCost(state, take);
  if (take <= 0 || ship.credits < cost) return 0;
  ship.credits -= cost;
  ship.fuel += take;
  makeLog(state, `Refuelled +${Math.floor(take)} fuel for ${cost} cr.`);
  return take;
}

export function buyUpgrade(state, kind) {
  const ship = state.ship;
  const level = ship.upgrades[kind];
  const def = UPGRADES[kind];
  if (level >= def.max) return false;
  const cost = upgradeCost(kind, level);
  if (ship.credits < cost) return false;
  ship.credits -= cost;
  ship.upgrades[kind] += 1;
  if (kind === 'shields') ship.shield = maxShield(ship);
  makeLog(state, `Upgrade bought: ${def.name} Lv${level + 1} — ${cost} cr.`);
  return true;
}
