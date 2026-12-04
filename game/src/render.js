// Canvas rendering: starfield, planets, station, warp gate, asteroid belts,
// the Kestrel, raiders, lasers, particles, flare warnings, minimap, and the
// title / pause / game-over screens. It only paints state — it never changes it.
import { DOCK_RADIUS, GATE_RADIUS, ORES, SHIP, WORLD_HEIGHT, WORLD_WIDTH } from './config.js';
import { cargoCapacity, cargoUsed, maxFuel, maxShield } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TAU = Math.PI * 2;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  let camera = { x: 0, y: 0 };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(320, Math.floor(rect.width));
    height = Math.max(240, Math.floor(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  function worldToScreen(x, y) {
    return { x: x - camera.x, y: y - camera.y };
  }

  function drawStarfield(sys, time) {
    ctx.fillStyle = '#05070f';
    ctx.fillRect(0, 0, width, height);
    // A deep tint per system so each one feels like a different sky.
    const tint = ctx.createRadialGradient(width / 2, height / 2, 80, width / 2, height / 2, Math.max(width, height) * 0.7);
    tint.addColorStop(0, sys.tint + '22');
    tint.addColorStop(1, '#05070f');
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, width, height);
    for (const star of sys.stars) {
      const p = worldToScreen(star.x, star.y);
      if (p.x < -4 || p.x > width + 4 || p.y < -4 || p.y > height + 4) continue;
      const twinkle = 0.55 + 0.45 * Math.sin(time * 1.7 + star.tw);
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = '#dfe8ff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, star.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPlanet(p, time) {
    const pos = worldToScreen(p.x, p.y);
    if (pos.x < -p.r - 40 || pos.x > width + p.r + 40 || pos.y < -p.r - 40 || pos.y > height + p.r + 40) return;
    if (p.ring) {
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(-0.35);
      ctx.strokeStyle = '#c9d4e8aa';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r * 1.7, p.r * 0.42, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    const grad = ctx.createRadialGradient(pos.x - p.r * 0.35, pos.y - p.r * 0.35, p.r * 0.1, pos.x, pos.y, p.r);
    grad.addColorStop(0, lighten(p.color, 70));
    grad.addColorStop(0.55, p.color);
    grad.addColorStop(1, darken(p.color, 60));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, p.r, 0, TAU);
    ctx.fill();
    // Surface bands so each planet reads as a place, not a disc.
    ctx.save();
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, p.r, 0, TAU);
    ctx.clip();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(pos.x - p.r, pos.y - p.r * 0.3, p.r * 2, p.r * 0.16);
    ctx.fillRect(pos.x - p.r, pos.y + p.r * 0.35, p.r * 2, p.r * 0.1);
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = '#000000';
    ctx.fillRect(pos.x - p.r, pos.y + p.r * 0.05, p.r * 2, p.r * 0.12);
    ctx.restore();
    ctx.fillStyle = '#e8f0ff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.name, pos.x, pos.y + p.r + 18);
  }

  function drawStation(st, time) {
    const pos = worldToScreen(st.x, st.y);
    const pulse = 1 + 0.05 * Math.sin(time * 2);
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(time * 0.08);
    ctx.scale(pulse, pulse);
    ctx.strokeStyle = '#9fd8ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#1c2b45';
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffd94a';
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, TAU);
    ctx.fill();
    for (let i = 0; i < 4; i += 1) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = '#7fb7ff';
      ctx.fillRect(-4, -52, 8, 20);
    }
    ctx.restore();
    // Docking ring.
    ctx.strokeStyle = '#9fd8ff66';
    ctx.setLineDash([8, 8]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, DOCK_RADIUS, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#cfe6ff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(st.name, pos.x, pos.y - 62);
  }

  function drawGate(gate, time) {
    if (!gate) return;
    const pos = worldToScreen(gate.x, gate.y);
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(time * 0.5);
    ctx.strokeStyle = '#c9a6ff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 46, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = '#e8d8ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#b78cff';
    for (let i = 0; i < 6; i += 1) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.arc(0, -40, 4, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = '#e8d8ff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WARP GATE  [E]', pos.x, pos.y - 60);
  }

  function drawAsteroid(a) {
    const pos = worldToScreen(a.x, a.y);
    if (pos.x < -60 || pos.x > width + 60 || pos.y < -60 || pos.y > height + 60) return;
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(a.rot);
    ctx.fillStyle = a.amount <= 0 ? '#3a3f4d' : '#5a5148';
    ctx.strokeStyle = '#2c2f3a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const ang = (i / 8) * TAU;
      const rr = a.r * (0.82 + 0.18 * Math.sin(i * 2.7 + a.rot));
      if (i === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Ore veins glow in the rock's ore colour.
    if (a.amount > 0) {
      ctx.fillStyle = ORES[a.ore].color;
      for (let i = 0; i < 3; i += 1) {
        const ang = i * 2.1 + 0.6;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * a.r * 0.4, Math.sin(ang) * a.r * 0.4, 3.5, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
    if (a.amount > 0 && a.amount < a.maxAmount) {
      ctx.fillStyle = '#ffffffaa';
      ctx.font = '10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${a.amount}`, pos.x, pos.y - a.r - 6);
    }
  }

  function drawRaider(r, time) {
    if (!r.alive) return;
    const pos = worldToScreen(r.x, r.y);
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(r.angle);
    ctx.fillStyle = r.flash > 0 ? '#ffffff' : '#c0392b';
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-10, -11);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-10, 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff6b5e';
    ctx.beginPath();
    ctx.arc(2, 0, 3.5, 0, TAU);
    ctx.fill();
    ctx.restore();
    // Hull pips.
    ctx.fillStyle = '#ff8a7a';
    ctx.fillRect(pos.x - 14, pos.y - 24, 28 * Math.max(0, r.hull / 40), 3);
  }

  function drawShip(ship, time) {
    const pos = worldToScreen(ship.x, ship.y);
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(ship.angle + Math.PI / 2);
    // Shield bubble flashes when it is absorbing hits.
    if (ship.shield > 0) {
      ctx.strokeStyle = `rgba(110, 190, 255, ${0.25 + 0.2 * Math.sin(time * 3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, SHIP.radius + 8, 0, TAU);
      ctx.stroke();
    }
    // The Kestrel: a dart hull with swept wings and a gold stripe.
    ctx.fillStyle = '#dfe8ff';
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.lineTo(9, 10);
    ctx.lineTo(4, 6);
    ctx.lineTo(0, 12);
    ctx.lineTo(-4, 6);
    ctx.lineTo(-9, 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3a6fd8';
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.lineTo(5, 4);
    ctx.lineTo(-5, 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd94a';
    ctx.fillRect(-2, -8, 4, 8);
    ctx.fillStyle = '#7fd8ff';
    ctx.beginPath();
    ctx.arc(0, -6, 2.5, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawMiningBeam(state) {
    const m = state.mining;
    if (!m.active || !m.target) return;
    const from = worldToScreen(state.ship.x, state.ship.y);
    const to = worldToScreen(m.x, m.y);
    ctx.save();
    ctx.strokeStyle = '#ffd94a';
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.strokeStyle = '#fff3b0';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath();
    ctx.arc(to.x, to.y, 5 + Math.random() * 3, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      const pos = worldToScreen(p.x, p.y);
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, p.size, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const f of state.floaters) {
      const pos = worldToScreen(f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(f.text, pos.x, pos.y);
    }
  }

  function drawFlares(sys, state) {
    for (const f of sys.flares) {
      const pos = worldToScreen(f.x, f.y);
      const inside = state.inFlare;
      ctx.save();
      ctx.strokeStyle = inside ? '#ff5e4a' : '#ff9d4aaa';
      ctx.fillStyle = inside ? '#ff5e4a22' : '#ff9d4a11';
      ctx.lineWidth = inside ? 3 : 2;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, f.r, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffb35c';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SOLAR FLARE', pos.x, pos.y - f.r - 8);
      ctx.restore();
    }
  }

  function drawMinimap(state, sys) {
    const mw = 190;
    const mh = 126;
    const x0 = 14;
    const y0 = height - mh - 14;
    const sx = mw / WORLD_WIDTH;
    const sy = mh / WORLD_HEIGHT;
    ctx.save();
    ctx.fillStyle = '#0a1220dd';
    ctx.strokeStyle = '#3a5a8a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.rect(x0, y0, mw, mh);
    ctx.fill();
    ctx.stroke();
    for (const p of sys.planets) {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(x0 + p.x * sx, y0 + p.y * sy, 4, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#9fd8ff';
    ctx.fillRect(x0 + sys.station.x * sx - 3, y0 + sys.station.y * sy - 3, 6, 6);
    if (sys.gate) {
      ctx.strokeStyle = '#c9a6ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x0 + sys.gate.x * sx, y0 + sys.gate.y * sy, 5, 0, TAU);
      ctx.stroke();
    }
    for (const a of sys.asteroids) {
      if (a.amount <= 0) continue;
      ctx.fillStyle = ORES[a.ore].color;
      ctx.fillRect(x0 + a.x * sx - 1, y0 + a.y * sy - 1, 2.5, 2.5);
    }
    for (const r of sys.raiders) {
      if (!r.alive) continue;
      ctx.fillStyle = '#ff5e4a';
      ctx.beginPath();
      ctx.arc(x0 + r.x * sx, y0 + r.y * sy, 2.5, 0, TAU);
      ctx.fill();
    }
    const ship = state.ship;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x0 + ship.x * sx, y0 + ship.y * sy, 3.5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#ffd94a';
    ctx.beginPath();
    ctx.arc(x0 + ship.x * sx, y0 + ship.y * sy, 6, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#cfe6ff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${sys.name} — minimap`, x0, y0 - 5);
    ctx.restore();
  }

  function drawScanPulse(state) {
    if (state.scanPulse <= 0) return;
    const pos = worldToScreen(state.ship.x, state.ship.y);
    const progress = 1 - state.scanPulse / 1.2;
    ctx.save();
    ctx.strokeStyle = `rgba(127, 216, 255, ${0.7 * (1 - progress)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 40 + progress * 500, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  function drawWarpStreaks(state) {
    if (state.warpFx <= 0) return;
    const strength = state.warpFx / 1.2;
    const centre = worldToScreen(state.ship.x, state.ship.y);
    ctx.save();
    for (let i = 0; i < 48; i += 1) {
      const a = (i * 2.39996) % TAU; // golden-angle spread, no clumping
      const r0 = 30 + ((i * 53) % 180);
      const len = 40 + ((i * 37) % 90) * strength;
      const alpha = 0.15 + 0.45 * strength * (1 - r0 / 260);
      ctx.strokeStyle = `rgba(200, 170, 255, ${Math.max(0, alpha)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(centre.x + Math.cos(a) * r0, centre.y + Math.sin(a) * r0);
      ctx.lineTo(centre.x + Math.cos(a) * (r0 + len), centre.y + Math.sin(a) * (r0 + len));
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCenterPanel(lines, title) {
    const pw = 460;
    const ph = 34 + lines.length * 24 + 30;
    const x0 = (width - pw) / 2;
    const y0 = (height - ph) / 2;
    ctx.save();
    ctx.fillStyle = '#0a1220e8';
    ctx.strokeStyle = '#3a5a8a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.rect(x0, y0, pw, ph);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd94a';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, width / 2, y0 + 34);
    ctx.fillStyle = '#dfe8ff';
    ctx.font = '15px system-ui, sans-serif';
    lines.forEach((line, i) => ctx.fillText(line, width / 2, y0 + 66 + i * 24));
    ctx.restore();
  }

  function draw(state, screen, best) {
    const sys = state.systems[state.systemIndex];
    const ship = state.ship;
    camera.x = Math.max(0, Math.min(WORLD_WIDTH - width, ship.x - width / 2));
    camera.y = Math.max(0, Math.min(WORLD_HEIGHT - height, ship.y - height / 2));
    drawStarfield(sys, state.time);
    for (const p of sys.planets) drawPlanet(p, state.time);
    drawFlares(sys, state);
    drawStation(sys.station, state.time);
    drawGate(sys.gate, state.time);
    for (const a of sys.asteroids) drawAsteroid(a);
    for (const r of sys.raiders) drawRaider(r, state.time);
    drawMiningBeam(state);
    // Bullets.
    ctx.fillStyle = '#ffe9a8';
    for (const b of state.bullets) {
      const pos = worldToScreen(b.x, b.y);
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 3, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#ff8a7a';
    for (const b of state.enemyBullets) {
      const pos = worldToScreen(b.x, b.y);
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 4, 0, TAU);
      ctx.fill();
    }
    drawParticles(state);
    drawShip(ship, state.time);
    drawScanPulse(state);
    drawWarpStreaks(state);
    drawMinimap(state, sys);

    // Dock / warp prompts.
    if (screen === SCREEN_PLAY) {
      ctx.fillStyle = '#e8f0ff';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      if (state.docked) {
        ctx.fillText('DOCKED — use the station panel (right) to trade, refuel and upgrade', width / 2, height - 18);
      } else if (state.nearStation) {
        ctx.fillText('Press E to dock at ' + sys.station.name, width / 2, height - 18);
      } else if (state.nearGate) {
        ctx.fillText(`Press E to warp to ${sys.gate ? state.systems[sys.gate.to].name : ''} — ${25} fuel`, width / 2, height - 18);
      } else if (state.inFlare) {
        ctx.fillStyle = '#ff8a7a';
        ctx.fillText('SOLAR FLARE — hull taking damage, get clear!', width / 2, height - 18);
      } else if (state.flareWarn) {
        ctx.fillStyle = '#ffb35c';
        ctx.fillText('Solar flare ahead — keep clear of the warning ring', width / 2, height - 18);
      } else if (ship.fuel <= 0) {
        ctx.fillStyle = '#ff8a7a';
        ctx.fillText('OUT OF FUEL — drifting… a rescue tug is on its way', width / 2, height - 18);
      }
    }

    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = '#05070fb0';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#ffd94a';
      ctx.font = 'bold 44px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('STARHAUL', width / 2, height / 2 - 78);
      ctx.fillStyle = '#e8f0ff';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText('The Kestrel Run', width / 2, height / 2 - 48);
      ctx.font = '15px system-ui, sans-serif';
      ctx.fillStyle = '#cfe6ff';
      drawCenterLines([
        'Prospect the belts of Vireo, Halcyon and Kestrel Deep.',
        'Mine Ferrite, Cryonite and Aurum — sell at stations, upgrade the Kestrel,',
        'dodge raiders and solar flares, and warp deeper for richer ore.',
        '',
        'WASD / arrows — thrust    Mouse — aim    Hold click — mine / fire',
        'E — dock / warp    Q — scan pulse    P — pause',
        '',
        'Press Enter or click to launch',
      ], height / 2 - 16);
    }
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = '#05070faa';
      ctx.fillRect(0, 0, width, height);
      drawCenterPanel(['Press P or Enter to keep flying.'], 'PAUSED');
    }
    if (screen === SCREEN_OVER) {
      ctx.fillStyle = '#05070fd0';
      ctx.fillRect(0, 0, width, height);
      drawCenterPanel([
        state.gameOverReason || 'The run is over.',
        `Credits banked: ${ship.credits}    Raiders down: ${state.kills}    Ore mined: ${state.minedTotal}`,
        `Best credits this visit: ${best}`,
        '',
        'Press Enter to fly again.',
      ], 'RUN OVER');
    }
  }

  function drawCenterLines(lines, startY) {
    ctx.textAlign = 'center';
    lines.forEach((line, i) => ctx.fillText(line, width / 2, startY + i * 22));
  }

  function lighten(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, (n >> 16) + amt);
    const g = Math.min(255, ((n >> 8) & 255) + amt);
    const b = Math.min(255, (n & 255) + amt);
    return `rgb(${r},${g},${b})`;
  }

  function darken(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.max(0, (n >> 16) - amt);
    const g = Math.max(0, ((n >> 8) & 255) - amt);
    const b = Math.max(0, (n & 255) - amt);
    return `rgb(${r},${g},${b})`;
  }

  return { draw, resize };
}
