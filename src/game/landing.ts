// ============================================================================
// SIDE-VIEW 16-BIT PLANETARY, LUNAR & RUNWAY LANDING MINIGAME (Section 7)
// Procedural terrain per body (Moon craters, Mars dunes, Venus thick clouds,
// Earth Runway for Gale Spaceplane & Kite Glider-Capsule), P09 mapping bonus,
// Auto-Land (era/tech gated), and celebratory touchdown flag/probe animation!
// ============================================================================

import { soundEngine } from './audio';
import { LandingOutcome, LandingTargetConfig } from './types';

export const LANDING_CONFIGS: Record<LandingTargetConfig['bodyId'], Omit<LandingTargetConfig, 'mappedSafeBonus'>> = {
  moon: {
    bodyId: 'moon',
    name: 'THE MOON (MARE TRANQUILLITATIS)',
    gravity: 1.62,
    atmDensity: 0,
    isRunway: false,
    skyTop: '#04060e',
    skyBottom: '#0a0f22',
    groundMain: '#8c92a0',
    groundDark: '#4f5563',
    groundLight: '#c4cad6',
  },
  mars: {
    bodyId: 'mars',
    name: 'MARS (CHRYSE PLANITIA)',
    gravity: 3.72,
    atmDensity: 0.14,
    isRunway: false,
    skyTop: '#3c1c18',
    skyBottom: '#b85c38',
    groundMain: '#c45834',
    groundDark: '#742c18',
    groundLight: '#ec9064',
  },
  venus: {
    bodyId: 'venus',
    name: 'VENUS (APHRODITE HIGHLANDS)',
    gravity: 8.87,
    atmDensity: 2.2,
    isRunway: false,
    skyTop: '#6b4814',
    skyBottom: '#d8a848',
    groundMain: '#987234',
    groundDark: '#523a16',
    groundLight: '#d4b068',
  },
  earth_runway: {
    bodyId: 'earth_runway',
    name: 'KEIBEIN AIRFIELD RUNWAY 09',
    gravity: 9.81,
    atmDensity: 1.0,
    isRunway: true,
    skyTop: '#1c54a8',
    skyBottom: '#7cc0f4',
    groundMain: '#387e42',
    groundDark: '#205228',
    groundLight: '#68b45c',
  },
};

export interface LandingSimState {
  config: LandingTargetConfig;
  isCrewed: boolean;
  canAutoLand: boolean;
  autoLandActive: boolean;
  x: number;           // logical canvas x (0..480)
  y: number;           // logical canvas y (0..270, downward positive)
  vx: number;          // m/s horizontal
  vy: number;          // m/s vertical (positive = downward)
  ang: number;         // radians (0 = upright for lander, 0 = level for spaceplane)
  throttle: number;    // 0..1
  fuel: number;        // 0..100
  heat: number;        // 0..100
  rcsActive: number;   // -1..1
  terrain: number[];   // height y per x column (480 wide)
  padStartX: number;
  padEndX: number;
  padY: number;
  finished: boolean;
  outcome: LandingOutcome | null;
  celebrationTimer: number;
  usedAutoLand: boolean;
}

export function createLandingState(
  bodyId: LandingTargetConfig['bodyId'],
  isCrewed: boolean,
  moonMapped: boolean,
  canAutoLand: boolean
): LandingSimState {
  const base = LANDING_CONFIGS[bodyId];
  const config: LandingTargetConfig = { ...base, mappedSafeBonus: bodyId === 'moon' && moonMapped };
  const W = 480;
  const H = 270;

  const terrain: number[] = new Array(W).fill(228);
  const padWidth = config.isRunway ? 190 : config.mappedSafeBonus ? 116 : 74;
  const padStartX = config.isRunway ? 220 : Math.round(W * 0.5 - padWidth * 0.5 + (Math.random() - 0.5) * 70);
  const padEndX = padStartX + padWidth;
  const padY = config.isRunway ? 232 : 226;

  // Deterministic procedural jagged terrain with flat landing zone
  let hCur = padY - 12;
  for (let x = 0; x < W; x++) {
    if (x >= padStartX && x <= padEndX) {
      terrain[x] = padY;
      hCur = padY;
    } else if (config.isRunway) {
      const dist = x < padStartX ? padStartX - x : x - padEndX;
      terrain[x] = Math.round(padY - Math.min(28, dist * 0.14 * (0.4 + 0.6 * Math.sin(x * 0.05))));
    } else {
      const distToPad = x < padStartX ? padStartX - x : x - padEndX;
      const roughness = Math.min(1, distToPad / 28);
      const wave =
        Math.sin(x * 0.065) * 14 +
        Math.cos(x * 0.17) * 7 +
        Math.sin(x * 0.41) * 3;
      hCur = padY - Math.round((16 + wave) * roughness);
      terrain[x] = Math.max(150, Math.min(H - 12, hCur));
    }
  }

  return {
    config,
    isCrewed,
    canAutoLand,
    autoLandActive: false,
    x: config.isRunway ? 48 : Math.round(W * 0.28 + Math.random() * 60),
    y: config.isRunway ? 66 : 36,
    vx: config.isRunway ? 44 : 18,
    vy: config.isRunway ? 8 : 6,
    ang: config.isRunway ? 0.1 : 0,
    throttle: config.isRunway ? 0 : 0.25,
    fuel: 100,
    heat: bodyId === 'venus' ? 35 : 0,
    rcsActive: 0,
    terrain,
    padStartX,
    padEndX,
    padY,
    finished: false,
    outcome: null,
    celebrationTimer: 0,
    usedAutoLand: false,
  };
}

export interface LandingInput {
  left: boolean;
  right: boolean;
  thrustUp: boolean;
  thrustDown: boolean;
  rcsLeft: boolean;
  rcsRight: boolean;
}

export function stepLandingSim(sim: LandingSimState, input: LandingInput, dt: number): void {
  if (sim.finished) {
    sim.celebrationTimer += dt;
    soundEngine.stopThrust();
    return;
  }

  const padCenter = (sim.padStartX + sim.padEndX) * 0.5;
  const col = Math.max(0, Math.min(479, Math.round(sim.x)));
  const altPx = Math.max(0, sim.terrain[col] - (sim.y + 10));

  // Optional Auto-Land Computer (requires Analog/Digital guidance tech, -25% science reward)
  if (sim.autoLandActive && sim.canAutoLand) {
    sim.usedAutoLand = true;
    if (sim.config.isRunway) {
      // Glide slope flare onto runway
      const desiredVy = altPx > 35 ? 10 : altPx > 12 ? 4.5 : 1.8;
      sim.ang = sim.vy > desiredVy ? -0.14 : 0.08;
      sim.throttle = sim.vx > 22 ? 0 : 0.1;
    } else {
      const dx = padCenter - sim.x;
      const desiredVx = Math.max(-18, Math.min(18, dx * 0.18));
      const errVx = desiredVx - sim.vx;
      const desiredAng = Math.max(-0.45, Math.min(0.45, errVx * 0.04));
      sim.ang += (desiredAng - sim.ang) * Math.min(1, 5 * dt);
      const safeVy = altPx > 80 ? 15 : altPx > 28 ? 6.5 : 2.1;
      sim.throttle = sim.vy > safeVy ? Math.min(1, 0.35 + (sim.vy - safeVy) * 0.14) : 0.05;
    }
  } else {
    if (input.left) sim.ang = Math.max(-0.95, sim.ang - 1.65 * dt);
    if (input.right) sim.ang = Math.min(0.95, sim.ang + 1.65 * dt);
    if (input.thrustUp) sim.throttle = Math.min(1, sim.throttle + 1.15 * dt);
    if (input.thrustDown) sim.throttle = Math.max(0, sim.throttle - 1.15 * dt);
  }

  sim.rcsActive = (input.rcsRight ? 1 : 0) - (input.rcsLeft ? 1 : 0);

  if (sim.config.isRunway) {
    // Spaceplane / Kite Glider aerodynamic flight!
    // Pitching nose UP (negative ang) creates lift and slows descent; gentle airbrakes slow vx
    const lift = Math.max(0, sim.vx * (0.21 - sim.ang * 0.65));
    const drag = 0.008 * sim.vx * sim.vx + (input.thrustDown ? 8 : 0);
    sim.vx = Math.max(14, sim.vx - drag * dt + sim.throttle * 12 * dt);
    sim.vy += (sim.config.gravity * 0.55 - lift * 0.55) * dt;
    sim.vy = Math.max(-18, Math.min(28, sim.vy));
    sim.x += sim.vx * 1.15 * dt;
    sim.y += sim.vy * 1.15 * dt;
    soundEngine.updateThrust(sim.throttle * 0.5, 0, 1, 0);
  } else {
    // Powered rocket lander descent
    const maxThrustAccel = sim.config.gravity * 2.9 + 3.2;
    const effThrottle = sim.fuel > 0.1 ? sim.throttle : 0;
    const thrustA = effThrottle * maxThrustAccel;
    const axThrust = Math.sin(sim.ang) * thrustA + sim.rcsActive * 2.4;
    const ayThrust = -Math.cos(sim.ang) * thrustA;

    // Atmospheric drag (Mars / Venus)
    const dragX = -sim.vx * sim.config.atmDensity * 0.25;
    const dragY = -sim.vy * sim.config.atmDensity * 0.35;

    sim.vx += (axThrust + dragX) * dt;
    sim.vy += (sim.config.gravity + ayThrust + dragY) * dt;
    sim.x += sim.vx * 1.6 * dt;
    sim.y += sim.vy * 1.6 * dt;

    if (effThrottle > 0.01) {
      sim.fuel = Math.max(0, sim.fuel - effThrottle * 6.5 * dt);
    }
    if (sim.config.bodyId === 'venus') {
      sim.heat = Math.min(100, sim.heat + 2.4 * dt);
    }
    soundEngine.updateThrust(effThrottle, 0, Math.min(1, sim.config.atmDensity + 0.15), Math.abs(sim.rcsActive));
  }

  // Clamp horizontal edges
  if (sim.x < 12) { sim.x = 12; sim.vx = Math.abs(sim.vx) * 0.5; }
  if (sim.x > 468) { sim.x = 468; sim.vx = -Math.abs(sim.vx) * 0.5; }

  // Touchdown detection
  const curCol = Math.max(0, Math.min(479, Math.round(sim.x)));
  const groundY = sim.terrain[curCol];
  if (sim.y + 10 >= groundY) {
    sim.y = groundY - 10;
    sim.finished = true;
    const onPad = sim.x >= sim.padStartX + 4 && sim.x <= sim.padEndX - 4;
    const vSpd = Math.abs(sim.vy);
    const hSpd = Math.abs(sim.vx);
    const tiltOk = Math.abs(sim.ang) < 0.28;

    const baseSci =
      sim.config.bodyId === 'moon' ? (sim.isCrewed ? 280 : 160) :
      sim.config.bodyId === 'mars' ? 240 :
      sim.config.bodyId === 'venus' ? 260 : 120;
    const autoPenalty = sim.usedAutoLand ? 0.75 : 1.0;

    let result: LandingOutcome['result'] = 'crash';
    let notes = '';
    if (sim.config.isRunway) {
      if (onPad && vSpd <= 7.5 && Math.abs(sim.ang) < 0.35) {
        result = 'perfect';
        notes = 'Greased touchdown right on Keibein Runway 09! Vehicle recovered intact (70% cost refund).';
      } else if (vSpd <= 13) {
        result = 'hard';
        notes = 'Bouncy runway touchdown with minor gear damage. Crew safe, partial recovery value.';
      } else {
        result = 'crash';
        notes = 'Overshot or slammed into runway at excessive descent speed.';
      }
    } else {
      if (onPad && vSpd <= 5.2 && hSpd <= 4.5 && tiltOk) {
        result = 'perfect';
        notes = `Textbook touchdown on ${sim.config.name}! Keibein banner unfurled!`;
      } else if (vSpd <= 10.5 && hSpd <= 9.5 && Math.abs(sim.ang) < 0.48) {
        result = 'hard';
        notes = onPad
          ? 'Hard landing compressed landing struts—reduced science, craft survived.'
          : 'Rough slope landing outside marked safe zone—legs bent, survival confirmed.';
      } else {
        result = 'crash';
        notes = `Impact too violent (V=${vSpd.toFixed(1)} m/s, H=${hSpd.toFixed(1)} m/s). Lander destroyed.`;
      }
    }

    if (result === 'crash') soundEngine.playCrash();
    else soundEngine.playOrbitFanfare();

    const sciMult = result === 'perfect' ? 1.0 : result === 'hard' ? 0.55 : 0.15;
    sim.outcome = {
      bodyId: sim.config.bodyId,
      result,
      touchdownVSpeed: Math.round(vSpd * 10) / 10,
      touchdownHSpeed: Math.round(hSpd * 10) / 10,
      fuelRemainingPct: Math.round(sim.fuel),
      usedAutoLand: sim.usedAutoLand,
      scienceEarned: Math.round(baseSci * sciMult * autoPenalty),
      notes,
    };
  }
}

export function drawLandingScene(ctx: CanvasRenderingContext2D, sim: LandingSimState, frame: number): void {
  const W = 480;
  const H = 270;
  ctx.imageSmoothingEnabled = false;

  // 1. Stepped 16-bit Sky Gradient (zero wavy artifacts!)
  const bands = 8;
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = i < 3 ? sim.config.skyTop : sim.config.skyBottom;
    ctx.globalAlpha = 1;
    const y0 = Math.floor((i / bands) * H);
    const y1 = Math.ceil(((i + 1) / bands) * H);
    ctx.fillRect(0, y0, W, y1 - y0);
  }
  // Smooth stepped horizon blend
  ctx.fillStyle = sim.config.skyTop;
  ctx.fillRect(0, 0, W, 110);
  ctx.fillStyle = sim.config.skyBottom;
  ctx.globalAlpha = 0.35;
  ctx.fillRect(0, 80, W, 60);
  ctx.globalAlpha = 0.7;
  ctx.fillRect(0, 130, W, 70);
  ctx.globalAlpha = 1;
  ctx.fillRect(0, 190, W, 80);

  // Stars on Moon & Mars
  if (sim.config.bodyId === 'moon' || sim.config.bodyId === 'mars') {
    for (let i = 0; i < 65; i++) {
      const sx = (i * 97 + 19) % W;
      const sy = (i * 53 + 11) % 150;
      ctx.fillStyle = i % 5 === 0 ? '#a8d0ff' : '#dce4ff';
      ctx.fillRect(sx, sy, 1, 1);
    }
    // Earth hanging in the lunar sky!
    if (sim.config.bodyId === 'moon') {
      ctx.fillStyle = '#2478d8';
      ctx.beginPath();
      ctx.arc(388, 52, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#48b868';
      ctx.fillRect(382, 46, 8, 6);
      ctx.fillRect(390, 52, 6, 5);
      ctx.fillStyle = '#eef6ff';
      ctx.fillRect(380, 44, 12, 2);
    }
  }

  // 2. Procedural 16-bit Terrain
  ctx.fillStyle = sim.config.groundMain;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x < W; x++) ctx.lineTo(x, sim.terrain[x]);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();

  // Top-left rim highlight & dark subsurface strata
  ctx.fillStyle = sim.config.groundLight;
  for (let x = 0; x < W; x += 2) {
    ctx.fillRect(x, sim.terrain[x], 2, 2);
  }
  ctx.fillStyle = sim.config.groundDark;
  for (let x = 0; x < W; x += 4) {
    const gy = sim.terrain[x];
    ctx.fillRect(x, gy + 12, 4, H - gy);
  }

  // 3. Safe Landing Zone / Runway Strip
  if (sim.config.isRunway) {
    ctx.fillStyle = '#2c3244';
    ctx.fillRect(sim.padStartX, sim.padY - 2, sim.padEndX - sim.padStartX, 6);
    ctx.fillStyle = '#f8f8f8';
    for (let rx = sim.padStartX + 8; rx < sim.padEndX - 10; rx += 16) {
      ctx.fillRect(rx, sim.padY, 8, 2);
    }
    // Control tower on far right of runway
    ctx.fillStyle = '#d4dce8';
    ctx.fillRect(sim.padEndX + 10, sim.padY - 26, 12, 26);
    ctx.fillStyle = '#48c8ff';
    ctx.fillRect(sim.padEndX + 8, sim.padY - 30, 16, 6);
  } else {
    // Glowing green SNES safe landing beacon markers
    ctx.fillStyle = '#48f090';
    ctx.fillRect(sim.padStartX, sim.padY - 1, sim.padEndX - sim.padStartX, 2);
    const blink = Math.floor(frame / 16) % 2 === 0;
    ctx.fillStyle = blink ? '#f4c842' : '#22a88a';
    ctx.fillRect(sim.padStartX - 2, sim.padY - 8, 3, 8);
    ctx.fillRect(sim.padEndX - 1, sim.padY - 8, 3, 8);
    ctx.font = 'bold 7px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#48f090';
    ctx.fillText(
      sim.config.mappedSafeBonus ? 'SURVEYED SAFE ZONE (WIDE)' : 'FLAT LANDING ZONE',
      Math.round((sim.padStartX + sim.padEndX) / 2),
      sim.padY + 11
    );
  }

  // 4. Lander / Spaceplane 16-bit Sprite
  const sx = Math.round(sim.x);
  const sy = Math.round(sim.y);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(sim.ang);

  if (sim.finished && sim.outcome?.result === 'crash') {
    // Wreckage smoke & sparks
    ctx.fillStyle = '#ff6820';
    ctx.fillRect(-10, -4, 20, 8);
    ctx.fillStyle = '#444a5c';
    ctx.fillRect(-8, -2, 16, 6);
  } else if (sim.config.isRunway) {
    // Gale Spaceplane / Kite Glider pixel sprite
    ctx.fillStyle = '#080c18';
    ctx.fillRect(-14, -6, 28, 12);
    ctx.fillStyle = '#e8eef8';
    ctx.fillRect(-12, -5, 24, 8);
    ctx.fillStyle = '#1c202e'; // Black ceramic underside tiles!
    ctx.fillRect(-12, 2, 24, 3);
    ctx.fillStyle = '#22a88a'; // Keibein wing stripe
    ctx.fillRect(-6, -4, 8, 2);
    ctx.fillStyle = '#58c8ff'; // Cockpit canopy
    ctx.fillRect(4, -5, 6, 3);
    // Landing gear wheels
    ctx.fillStyle = '#202430';
    ctx.fillRect(-8, 5, 3, 4);
    ctx.fillRect(6, 5, 3, 4);
  } else {
    // Cricket Lunar Lander / Lantern Softlander 16-bit Sprite
    // Gold Kapton foil descent stage
    ctx.fillStyle = '#080c18';
    ctx.fillRect(-9, -2, 18, 9);
    ctx.fillStyle = '#d49e28';
    ctx.fillRect(-8, -1, 16, 7);
    ctx.fillStyle = '#f8d858';
    ctx.fillRect(-7, 0, 6, 4);
    // Ascent cabin / Probe dome
    ctx.fillStyle = sim.isCrewed ? '#d4dce8' : '#22a88a';
    ctx.fillRect(-6, -10, 12, 9);
    ctx.fillStyle = '#182438';
    ctx.fillRect(-4, -8, 3, 3);
    ctx.fillRect(1, -8, 3, 3);
    // Keibein teal-gold emblem pixel
    ctx.fillStyle = '#22a88a';
    ctx.fillRect(-1, -4, 3, 2);
    // 4 splayed landing legs
    ctx.strokeStyle = '#c8d0dc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-7, 5);
    ctx.lineTo(-12, 10);
    ctx.moveTo(7, 5);
    ctx.lineTo(12, 10);
    ctx.stroke();
    ctx.fillStyle = '#f4c842';
    ctx.fillRect(-14, 9, 4, 2);
    ctx.fillRect(10, 9, 4, 2);

    // Descent rocket flame (palette-cycled)
    if (!sim.finished && sim.throttle > 0.04 && sim.fuel > 0.1) {
      const fLen = Math.round(6 + sim.throttle * 22 + (frame % 3) * 2);
      ctx.fillStyle = '#ff6018';
      ctx.fillRect(-4, 7, 8, fLen);
      ctx.fillStyle = '#fff080';
      ctx.fillRect(-2, 7, 4, Math.round(fLen * 0.65));
    }
  }
  ctx.restore();

  // 5. Celebratory Touchdown Animation (Keibein Flag + Astronaut Footprints OR Probe Dish!)
  if (sim.finished && sim.outcome && sim.outcome.result !== 'crash') {
    const t = Math.min(1, sim.celebrationTimer / 1.5);
    const fx = sx + 22;
    const fy = sim.terrain[Math.min(479, Math.max(0, fx))];
    if (sim.isCrewed) {
      // Tiny Keibein astronaut + planted teal-gold flag!
      const astroX = sx + Math.round(14 * t);
      ctx.fillStyle = '#f4f8ff';
      ctx.fillRect(astroX - 2, fy - 9, 4, 6);
      ctx.fillStyle = '#f4c842';
      ctx.fillRect(astroX - 2, fy - 12, 4, 3);
      if (t > 0.5) {
        ctx.fillStyle = '#d4dce8';
        ctx.fillRect(fx, fy - 18, 2, 18);
        // Teal & gold Keibein banner
        ctx.fillStyle = '#22a88a';
        ctx.fillRect(fx + 2, fy - 18, 12, 7);
        ctx.fillStyle = '#f4c842';
        ctx.fillRect(fx + 5, fy - 16, 6, 3);
      }
    } else if (t > 0.3) {
      // Probe high-gain dish & blinking radio waves!
      ctx.strokeStyle = '#48f090';
      ctx.lineWidth = 1;
      const rWave = 6 + ((frame >> 2) % 14);
      ctx.beginPath();
      ctx.arc(sx, sy - 12, rWave, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
  }
}
