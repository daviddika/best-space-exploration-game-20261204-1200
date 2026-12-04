// STARHAUL: The Kestrel Run — boot and the one loop.
// Written for the best-space-exploration-game-20261204-1200 bounty in this session:
// input is read every frame, the world advances in fixed 1/60 s steps, the renderer
// paints what is there, and the DOM HUD (bars, cargo, credits, log, mission tracker,
// station panel) is updated from the same state. Screens: title, play, paused, over.
//
// ?seed=N fixes the world. ?shot=start|mine|battle|warp (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.
import { BEST_KEY, FUEL_PRICE_PER_UNIT, SHIP, STEP, UPGRADES } from './config.js';
import { createRandom } from './random.js';
import { buyFuel, buyUpgrade, cargoCapacity, cargoUsed, createWorld, EVENT_DOCK, EVENT_KILL, EVENT_MINED, EVENT_MISSION, EVENT_OVER, EVENT_WARP, maxFuel, maxShield, refuelCost, sellAllOre, upgradeCost } from './world.js';
import { ACTION_CONFIRM, ACTION_INTERACT, ACTION_PAUSE, ACTION_SCAN, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { createAudio } from './audio.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();
// Debug handle for play-testing (read-only from the console; the game never uses it).
window.__starhaul = { world, sellAllOre, buyFuel, buyUpgrade };

const hud = {
  fuelBar: document.getElementById('fuel-bar'),
  fuelText: document.getElementById('fuel-text'),
  hullBar: document.getElementById('hull-bar'),
  hullText: document.getElementById('hull-text'),
  shieldBar: document.getElementById('shield-bar'),
  shieldText: document.getElementById('shield-text'),
  credits: document.getElementById('credits'),
  cargo: document.getElementById('cargo'),
  system: document.getElementById('system'),
  mission: document.getElementById('mission'),
  log: document.getElementById('log'),
  missions: document.getElementById('missions'),
  station: document.getElementById('station-panel'),
  stationTitle: document.getElementById('station-title'),
  stationBody: document.getElementById('station-body'),
  prompt: document.getElementById('prompt'),
};

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best score then lasts this visit only.
  }
}

function barFill(el, frac) {
  el.style.width = `${Math.max(0, Math.min(100, frac * 100)).toFixed(1)}%`;
}

function updateHud() {
  const s = world.state;
  const ship = s.ship;
  const sys = s.systems[s.systemIndex];
  barFill(hud.fuelBar, ship.fuel / maxFuel(ship));
  hud.fuelText.textContent = `FUEL ${Math.floor(ship.fuel)}/${maxFuel(ship)}`;
  barFill(hud.hullBar, ship.hull / ship.maxHull);
  hud.hullText.textContent = `HULL ${Math.ceil(ship.hull)}%`;
  barFill(hud.shieldBar, ship.shield / maxShield(ship));
  hud.shieldText.textContent = `SHIELD ${Math.ceil(ship.shield)}`;
  hud.credits.textContent = `${ship.credits} cr`;
  hud.cargo.textContent = `Ferrite ${ship.cargo.ferrite} · Cryonite ${ship.cargo.cryonite} · Aurum ${ship.cargo.aurum} — ${cargoUsed(ship)}/${cargoCapacity(ship)}`;
  hud.system.textContent = `${sys.name} · ${s.discoveredSystems.length}/3 systems`;
  const active = s.missions.find((m) => m.active && !m.done) || s.missions.find((m) => !m.done);
  hud.mission.textContent = active ? `${active.title} — ${active.progress}/${active.goal}` : 'All missions complete — fly free, captain.';
  const logHtml = s.log.slice(0, 9).map((line) => `<div class="log-line">${escapeHtml(line)}</div>`).join('');
  if (hud.log.dataset.last !== logHtml) {
    hud.log.innerHTML = logHtml;
    hud.log.dataset.last = logHtml;
  }
  const missionHtml = s.missions.map((m) => {
    const cls = m.done ? 'done' : m.active ? 'active' : '';
    const mark = m.done ? '✓' : `${m.progress || 0}/${m.goal}`;
    return `<div class="mission ${cls}" data-mid="${m.id}"><span>${escapeHtml(m.title)}</span><b>${mark}</b></div>`;
  }).join('');
  if (hud.missions.dataset.last !== missionHtml) {
    hud.missions.innerHTML = missionHtml;
    hud.missions.dataset.last = missionHtml;
  }
  hud.prompt.textContent = s.docked
    ? 'Docked — trade, refuel and upgrade in the station panel.'
    : s.nearStation
      ? 'Press E to dock'
      : s.nearGate
        ? `Press E to warp — ${SHIP.warpFuelCost} fuel`
        : '';
  if (s.docked) renderStationPanel();
  else hud.station.classList.add('hidden');
}

function escapeHtml(text) {
  return text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

let stationSig = '';
function renderStationPanel() {
  const s = world.state;
  const ship = s.ship;
  const sys = s.systems[s.systemIndex];
  // Rebuild the panel only when its numbers change — rebuilding every frame
  // would detach the buttons under the player's (or a test's) cursor.
  const sig = [ship.credits, Math.floor(ship.fuel), ship.cargo.ferrite, ship.cargo.cryonite, ship.cargo.aurum,
    ship.upgrades.engine, ship.upgrades.cargo, ship.upgrades.laser, ship.upgrades.shields, ship.upgrades.tank,
    sys.name].join('|');
  if (sig === stationSig && !hud.station.classList.contains('hidden')) return;
  stationSig = sig;
  hud.station.classList.remove('hidden');
  hud.stationTitle.textContent = `${sys.station.name} — ${sys.name}`;
  const oreValue = ship.cargo.ferrite * 6 + ship.cargo.cryonite * 14 + ship.cargo.aurum * 34;
  const fuelRoom = maxFuel(ship) - Math.floor(ship.fuel);
  const fuelCost = refuelCost(s, fuelRoom);
  const upgrades = Object.keys(UPGRADES).map((kind) => {
    const def = UPGRADES[kind];
    const level = ship.upgrades[kind];
    const maxed = level >= def.max;
    const cost = maxed ? 0 : upgradeCost(kind, level);
    const afford = !maxed && ship.credits >= cost;
    return `<div class="up-row"><span>${def.name} Lv${level} <i>${def.desc}</i></span><button data-upgrade="${kind}" ${afford ? '' : 'disabled'}>${maxed ? 'MAX' : `${cost} cr`}</button></div>`;
  }).join('');
  hud.stationBody.innerHTML = `
    <div class="st-row"><span>Sell all ore (${cargoUsed(ship)} units)</span><button data-action="sell" ${oreValue > 0 ? '' : 'disabled'}>Sell +${oreValue} cr</button></div>
    <div class="st-row"><span>Refuel +${fuelRoom} fuel</span><button data-action="fuel" ${fuelRoom > 0 && ship.credits >= fuelCost ? '' : 'disabled'}>Refuel ${fuelCost} cr</button></div>
    <div class="st-sub">Upgrades</div>
    ${upgrades}
    <div class="st-row"><span>Undock and fly</span><button data-action="undock">Undock [E]</button></div>`;
}

function bindStationPanel() {
  hud.stationBody.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const s = world.state;
    if (button.dataset.action === 'sell') {
      const earned = sellAllOre(s);
      if (earned > 0) audio.sell();
    } else if (button.dataset.action === 'fuel') {
      const got = buyFuel(s, maxFuel(s.ship) - Math.floor(s.ship.fuel));
      if (got > 0) audio.sell();
    } else if (button.dataset.action === 'undock') {
      s.docked = false;
    } else if (button.dataset.upgrade) {
      if (buyUpgrade(s, button.dataset.upgrade)) audio.pickup();
    }
    updateHud();
  });
  hud.missions.addEventListener('click', (event) => {
    const row = event.target.closest('.mission');
    if (!row) return;
    const s = world.state;
    const m = s.missions.find((x) => x.id === row.dataset.mid);
    if (m && !m.done) {
      for (const x of s.missions) x.active = false;
      m.active = true;
      updateHud();
    }
  });
}

function runShot(name) {
  const scene = stageShot(name, world);
  bindStationPanel();
  updateHud();
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  bindStationPanel();
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let interactHeld = false;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Playing. Mine ore, sell it, upgrade the Kestrel, warp deeper.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.ship.credits > best) {
      best = world.state.ship.credits;
      saveBest(best);
    }
    announce(`Run over. ${world.state.gameOverReason} Credits ${world.state.ship.credits}. Best ${best}.`);
  }

  function step() {
    const s = world.state;
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { tx: 0, ty: 0, aimX: s.ship.x, aimY: s.ship.y - 100, firing: false, interact: false }, true);
      return;
    }
    const mouse = input.mouse();
    const rect = canvas.getBoundingClientRect();
    const camX = Math.max(0, Math.min(3600 - rect.width, s.ship.x - rect.width / 2));
    const camY = Math.max(0, Math.min(2400 - rect.height, s.ship.y - rect.height / 2));
    const thrust = input.thrust();
    const events = world.step(STEP, {
      tx: thrust.x,
      ty: thrust.y,
      aimX: mouse.x + camX,
      aimY: mouse.y + camY,
      firing: input.isFiring(),
      interact: interactHeld,
    }, false);
    interactHeld = false;
    if (events & EVENT_OVER) endGame();
    else {
      if (events & EVENT_MINED) audio.mine();
      if (events & EVENT_KILL) audio.hit();
      if (events & EVENT_WARP) audio.warp();
      if (events & EVENT_DOCK) audio.discover();
    }
    audio.thrust(thrust.x !== 0 || thrust.y !== 0);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.thrust(false);
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (actions & ACTION_INTERACT && screen === SCREEN_PLAY) {
      const s = world.state;
      if (s.docked) s.docked = false;
      else interactHeld = true;
    }
    if (actions & ACTION_SCAN && screen === SCREEN_PLAY) {
      world.state.scanPulse = 1.2;
      audio.discover();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
    updateHud();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.thrust(false);
      announce('Paused.');
    }
  });

  announce('STARHAUL: The Kestrel Run. Press Enter or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
