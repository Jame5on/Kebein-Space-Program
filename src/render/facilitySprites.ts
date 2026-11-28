// ============================================================================
// TIERED 16-BIT FACILITY SPRITES & ILLUSTRATED KEIBEIN HQ CAMPUS SCENE
// Every facility (launch_pad, vab_bay, tooling, test_stand, tracking_net, hq)
// has distinct pixel-art sprites for Tier 0..4, construction state, and active animation!
// ============================================================================

import { ditherBetween, PixelCanvas, shadeRamp } from './dither';
import { OUTLINE_DARK, RAMPS } from './palette';

export type FacilityId = 'launch_pad' | 'vab_bay' | 'tooling' | 'test_stand' | 'tracking_net' | 'hq';

const facilityCache = new Map<string, HTMLCanvasElement>();

function drawWindow(p: PixelCanvas, x: number, y: number, w: number, h: number, lit: boolean) {
  p.fillRect(x, y, w, h, lit ? RAMPS.gold[5] : RAMPS.navy[1]);
  if (lit && h >= 2) {
    p.fillRect(x, y + h - 1, w, 1, RAMPS.gold[3]);
  }
}

function drawScaffolding(p: PixelCanvas, x0: number, y0: number, w: number, h: number) {
  for (let y = y0; y < y0 + h; y += 6) {
    p.fillRect(x0, y, w, 1, RAMPS.gold[4]);
  }
  for (let x = x0; x <= x0 + w; x += 8) {
    p.fillRect(x, y0, 1, h, RAMPS.gold[3]);
  }
}

/**
 * Generate & cache a 48x48 (or custom) 16-bit SNES facility sprite reflecting its exact tier!
 */
export function getFacilitySprite(
  id: FacilityId,
  tier: number,
  opts?: { underConstruction?: boolean; damaged?: boolean; animFrame?: number }
): HTMLCanvasElement {
  const clampedTier = Math.max(0, Math.min(4, Math.round(tier)));
  const anim = (opts?.animFrame ?? 0) & 1;
  const key = `${id}_t${clampedTier}_c${opts?.underConstruction ? 1 : 0}_d${opts?.damaged ? 1 : 0}_a${anim}`;
  const cached = facilityCache.get(key);
  if (cached) return cached;

  const p = new PixelCanvas(48, 48);

  // Subtle shaded turf/concrete pad base
  for (let y = 39; y < 46; y++) {
    for (let x = 2; x < 46; x++) {
      const col =
        clampedTier === 0 && id === 'launch_pad'
          ? shadeRamp(RAMPS.cream, 0.32 - (y - 39) * 0.03, x, y)
          : shadeRamp(RAMPS.concrete, 0.55 - (y - 39) * 0.05, x, y);
      p.set(x, y, col);
    }
  }

  if (id === 'launch_pad') {
    if (clampedTier === 0) {
      // Tier 0: Dirt pad, tiny wooden gantry, small blockhouse
      p.fillRect(6, 33, 10, 6, RAMPS.concrete[2]);
      p.fillRect(6, 33, 10, 1, RAMPS.concrete[4]);
      drawWindow(p, 8, 35, 3, 2, true);
      // Wooden gantry frame
      p.fillRect(28, 17, 2, 22, RAMPS.cream[2]);
      p.fillRect(34, 17, 2, 22, RAMPS.cream[1]);
      for (let y = 19; y < 38; y += 5) p.fillRect(28, y, 8, 1, RAMPS.cream[3]);
      // Small sounding rocket on rail
      p.cylinder(22, 24, 4, 15, RAMPS.cream);
      p.ogive(22, 20, 4, 4, RAMPS.gold);
    } else if (clampedTier === 1) {
      // Tier 1: Concrete slab + painted steel gantry tower
      p.fillRect(10, 36, 28, 4, RAMPS.concrete[3]);
      p.fillRect(10, 36, 28, 1, RAMPS.concrete[5]);
      p.fillRect(30, 12, 7, 24, RAMPS.red[2]);
      p.fillRect(30, 12, 2, 24, RAMPS.red[4]);
      for (let y = 14; y < 35; y += 5) p.fillRect(31, y, 5, 1, RAMPS.red[0]);
      p.fillRect(24, 20, 6, 2, RAMPS.steel[4]);
      p.cylinder(21, 18, 6, 18, RAMPS.steel);
      p.ogive(21, 13, 6, 5, RAMPS.teal);
    } else if (clampedTier === 2) {
      // Tier 2: Flame trench + water deluge sphere + red umbilical tower + lightning mast
      p.fillRect(6, 35, 36, 5, RAMPS.concrete[3]);
      p.fillRect(15, 37, 14, 4, RAMPS.navy[0]); // Flame trench
      // Water tower on left
      p.fillRect(9, 25, 2, 10, RAMPS.steel[3]);
      p.sphere(10, 21, 4, RAMPS.steel);
      // Tall red service tower
      p.fillRect(31, 9, 8, 26, RAMPS.red[2]);
      p.fillRect(31, 9, 2, 26, RAMPS.red[4]);
      for (let y = 11; y < 34; y += 4) p.fillRect(32, y, 6, 1, RAMPS.red[0]);
      p.fillRect(24, 16, 7, 2, RAMPS.steel[5]);
      p.fillRect(24, 24, 7, 2, RAMPS.steel[4]);
      // Blinking lightning mast
      p.fillRect(34, 4, 1, 5, RAMPS.steel[5]);
      p.set(34, 3, anim ? RAMPS.red[4] : RAMPS.red[1]);
      // Medium orbital booster
      p.cylinder(21, 14, 7, 21, RAMPS.cream, { stripeY: 6, stripeH: 3, stripeRamp: RAMPS.teal });
      p.ogive(21, 9, 7, 5, RAMPS.gold);
    } else {
      // Tier 3-4: Heavy LC-39K crawler complex with twin lightning towers & giant rocket!
      p.fillRect(4, 35, 40, 6, RAMPS.concrete[3]);
      p.fillRect(13, 37, 16, 5, RAMPS.navy[0]);
      // Hazard stripes
      for (let x = 6; x < 42; x += 4) p.fillRect(x, 35, 2, 1, RAMPS.gold[4]);
      // Left lightning tower + water deluge
      p.fillRect(7, 12, 2, 23, RAMPS.steel[4]);
      p.set(7, 11, anim ? RAMPS.gold[5] : RAMPS.red[4]);
      // Heavy fixed & mobile red gantry
      p.fillRect(32, 6, 10, 29, RAMPS.red[2]);
      p.fillRect(32, 6, 3, 29, RAMPS.red[4]);
      for (let y = 8; y < 34; y += 4) p.fillRect(33, y, 8, 1, RAMPS.red[0]);
      p.fillRect(24, 12, 8, 2, RAMPS.steel[5]);
      p.fillRect(24, 20, 8, 2, RAMPS.steel[5]);
      p.fillRect(24, 28, 8, 2, RAMPS.steel[4]);
      p.fillRect(36, 2, 1, 4, RAMPS.steel[5]);
      p.set(36, 1, anim ? RAMPS.red[5] : RAMPS.red[2]);
      // Super-heavy lunar rocket
      p.cylinder(20, 10, 9, 25, RAMPS.cream, {
        checkerY: 14,
        checkerH: 4,
        checkerRampA: RAMPS.navy,
        checkerRampB: RAMPS.cream,
      });
      p.ogive(20, 5, 9, 5, RAMPS.steel, RAMPS.red);
    }
  } else if (id === 'vab_bay') {
    if (clampedTier === 0) {
      // Tier 0: Small tin-roofed shed
      p.cylinder(24, 24, 24, 15, RAMPS.steel);
      p.fillRect(10, 21, 28, 3, RAMPS.red[2]);
      p.fillRect(10, 21, 28, 1, RAMPS.red[4]);
      p.fillRect(19, 28, 10, 11, RAMPS.navy[0]);
    } else if (clampedTier === 1) {
      // Tier 1: Brick hangar with overhead rail & Keibein stripe
      p.cylinder(24, 17, 28, 22, RAMPS.brick, { seams: [0.35, 0.7] });
      p.fillRect(10, 17, 28, 3, RAMPS.teal[3]);
      p.fillRect(18, 23, 12, 16, RAMPS.navy[0]);
      drawWindow(p, 12, 22, 4, 3, true);
      drawWindow(p, 32, 22, 4, 3, true);
    } else if (clampedTier === 2) {
      // Tier 2: Tall classic Vehicle Assembly Building with towering bay door
      p.cylinder(24, 9, 28, 30, RAMPS.steel, { seams: [0.25, 0.5, 0.75] });
      p.fillRect(10, 9, 28, 4, RAMPS.teal[3]);
      p.fillRect(10, 12, 28, 1, RAMPS.gold[4]);
      p.fillRect(18, 16, 12, 23, RAMPS.navy[0]);
      // Side low bay
      p.cylinder(39, 24, 10, 15, RAMPS.concrete);
      drawWindow(p, 36, 27, 5, 3, true);
    } else {
      // Tier 3+: Monumental High-Bay VAB with national roundel & twin cranes
      p.cylinder(22, 6, 30, 33, RAMPS.steel, { seams: [0.22, 0.44, 0.66] });
      p.fillRect(7, 6, 30, 4, RAMPS.teal[3]);
      p.fillRect(7, 9, 30, 1, RAMPS.gold[4]);
      p.fillRect(16, 14, 12, 25, RAMPS.navy[0]);
      p.roundel(11, 17, 3, RAMPS.teal, RAMPS.gold);
      // Right integration wing + roof beacon
      p.cylinder(40, 20, 10, 19, RAMPS.steel);
      drawWindow(p, 37, 23, 5, 3, true);
      p.fillRect(22, 2, 1, 4, RAMPS.steel[5]);
      p.set(22, 1, anim ? RAMPS.red[4] : RAMPS.gold[4]);
    }
  } else if (id === 'tooling') {
    // Factory / Assembly Line Tooling
    const chimneys = Math.min(3, clampedTier + 1);
    for (let i = 0; i < chimneys; i++) {
      const cx = 12 + i * 9;
      p.cylinder(cx, 12 - Math.min(4, clampedTier), 4, 14, RAMPS.brick);
      // Animated smoke puff
      p.sphere(cx + (anim ? 2 : 1), 8 - (i % 2), 2 + (clampedTier > 1 ? 1 : 0), RAMPS.smoke);
    }
    p.cylinder(24, 22, 34, 17, clampedTier >= 2 ? RAMPS.steel : RAMPS.brick, { seams: [0.5] });
    // Sawtooth factory roof
    for (let rx = 8; rx < 36; rx += 9) {
      for (let d = 0; d < 5; d++) {
        p.fillRect(rx + d, 22 - d, 9 - d, 1, RAMPS.steel[4]);
      }
    }
    for (let wx = 10; wx < 36; wx += 7) {
      drawWindow(p, wx, 26, 4, 4, true);
    }
    if (clampedTier >= 2) {
      // Propellant storage spheres beside plant
      p.sphere(41, 33, 4, RAMPS.cream);
    }
  } else if (id === 'test_stand') {
    // Static-Fire Engine Test Stand
    p.fillRect(8, 28, 32, 11, RAMPS.concrete[2]);
    p.fillRect(8, 28, 32, 2, RAMPS.concrete[4]);
    // Flame deflector trench
    p.fillRect(18, 32, 14, 7, RAMPS.navy[0]);
    // Test tower frame
    const standW = 12 + clampedTier * 3;
    p.fillRect(24 - Math.round(standW / 2), 12, 3, 18, RAMPS.red[3]);
    p.fillRect(24 + Math.round(standW / 2) - 3, 12, 3, 18, RAMPS.red[2]);
    p.fillRect(24 - Math.round(standW / 2), 12, standW, 3, RAMPS.steel[4]);
    // Engine mounted inside + animated static-fire test flame!
    p.bell(24, 18, 4, 8, 7, RAMPS.steel);
    if (clampedTier >= 1 || anim) {
      p.fillRect(22, 25, 4, 5, RAMPS.fire[5]);
      p.fillRect(21, 28, 6, 4, RAMPS.fire[3]);
      if (clampedTier >= 2) {
        // Huge steam cloud shooting out side trench
        p.sphere(35, 34, 4 + anim, RAMPS.cloud);
        p.sphere(40, 31, 3, RAMPS.cloud);
      }
    }
  } else if (id === 'tracking_net') {
    // Tracking Station: Mast -> Single Dish -> Twin Dishes -> Global Dish Complex
    p.cylinder(24, 30, 18 + clampedTier * 3, 9, RAMPS.concrete);
    drawWindow(p, 19, 33, 4, 3, true);
    drawWindow(p, 26, 33, 4, 3, true);
    if (clampedTier === 0) {
      // Single radio mast
      p.fillRect(23, 10, 2, 20, RAMPS.steel[4]);
      p.fillRect(19, 14, 10, 1, RAMPS.steel[5]);
      p.fillRect(20, 18, 8, 1, RAMPS.steel[4]);
      p.set(24, 9, anim ? RAMPS.teal[5] : RAMPS.teal[3]);
    } else {
      // Parabolic radar dish(es)
      const dishes = clampedTier >= 2 ? [15, 33] : [24];
      for (const dx of dishes) {
        p.fillRect(dx - 1, 21, 3, 9, RAMPS.steel[2]);
        // Dish reflector arc
        for (let a = -6; a <= 6; a++) {
          const py = 18 - Math.round(Math.abs(a) * 0.45);
          p.fillRect(dx + a, py, 1, 3, a < 0 ? RAMPS.cream[5] : RAMPS.steel[4]);
        }
        // Feed horn + radio pulse pixel
        p.fillRect(dx, 12, 1, 5, RAMPS.red[4]);
        if (anim) {
          p.set(dx - 2, 9, RAMPS.teal[5]);
          p.set(dx + 2, 9, RAMPS.teal[5]);
        }
      }
      if (clampedTier >= 3) {
        // Glowing orbital tracking dome on roof
        p.sphere(24, 27, 4, RAMPS.teal);
      }
    }
  } else {
    // HQ Administration Campus Hall with Keibein Flag
    p.cylinder(24, 18, 32, 21, RAMPS.cream, { seams: [0.45] });
    p.fillRect(7, 15, 34, 3, RAMPS.teal[3]);
    p.fillRect(7, 17, 34, 1, RAMPS.gold[4]);
    for (let wx = 11; wx < 36; wx += 6) {
      drawWindow(p, wx, 21, 3, 4, true);
      drawWindow(p, wx, 30, 3, 4, true);
    }
    // Waving Keibein Flag on roof
    p.fillRect(23, 6, 1, 10, RAMPS.steel[5]);
    p.fillRect(24, 6, 8, 5, RAMPS.teal[3]);
    p.fillRect(26, 7 + anim, 4, 2, RAMPS.gold[4]);
  }

  if (opts?.underConstruction) {
    drawScaffolding(p, 6, 8, 36, 32);
  }
  if (opts?.damaged) {
    p.sphere(24, 28, 7, RAMPS.smoke);
    p.sphere(20, 32, 5, RAMPS.fire);
  }

  p.outline(OUTLINE_DARK);
  const canvas = p.toCanvas();
  facilityCache.set(key, canvas);
  return canvas;
}

export interface CampusHotspot {
  id: FacilityId;
  label: string;
  tier: number;
  x: number;
  y: number;
  w: number;
  h: number;
  action: 'HANGAR' | 'RESEARCH' | 'FINANCE' | 'HQ';
}

/**
 * Draw the live 16-bit illustrated Keibein Space Campus scene for Program HQ.
 * Every facility visibly updates as the player upgrades infrastructure!
 */
export function drawHqCampusScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  infrastructure: Record<string, number>,
  frame: number,
  hoveredId: FacilityId | null
): CampusHotspot[] {
  ctx.imageSmoothingEnabled = false;

  // 1. Dithered Dawn-to-Blue Coastal Sky (zero flat bands!)
  const skyH = Math.round(h * 0.54);
  for (let y = 0; y < skyH; y++) {
    const f = y / Math.max(1, skyH - 1);
    for (let x = 0; x < w; x += 2) {
      ctx.fillStyle = shadeRamp(RAMPS.sky, 0.25 + f * 0.72, x >> 1, y);
      ctx.fillRect(x, y, 2, 1);
    }
  }

  // Soft shaded pixel clouds drifting across campus sky
  const drawCampusCloud = (cx: number, cy: number, cw: number) => {
    const ix = Math.round(cx);
    const iy = Math.round(cy);
    ctx.fillStyle = RAMPS.cloud[1];
    ctx.fillRect(ix + 2, iy + 5, cw - 4, 4);
    ctx.fillStyle = RAMPS.cloud[3];
    ctx.fillRect(ix, iy + 3, cw, 4);
    ctx.fillStyle = RAMPS.cloud[5];
    ctx.fillRect(ix + 5, iy, cw - 10, 4);
  };
  drawCampusCloud(((w * 0.08 + frame * 0.12) % (w + 60)) - 30, 16, 36);
  drawCampusCloud(((w * 0.42 + frame * 0.08) % (w + 60)) - 30, 24, 44);
  drawCampusCloud(((w * 0.74 + frame * 0.1) % (w + 60)) - 30, 12, 32);

  // 2. Distant Blue-Violet Parallax Mountains (dithered slopes like REF 2)
  for (let x = 0; x < w; x += 2) {
    const ridge =
      skyH -
      14 -
      Math.round(Math.sin(x * 0.022) * 14 + Math.cos(x * 0.055) * 7 + Math.sin(x * 0.011 + 1) * 10);
    for (let y = ridge; y < skyH + 8; y += 2) {
      const df = (y - ridge) / Math.max(1, skyH + 8 - ridge);
      ctx.fillStyle = ditherBetween(RAMPS.mountain[3], RAMPS.mountain[1], df, x >> 1, y >> 1);
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // 3. Rolling Keibein Emerald Hills & Coastal Bay on Far Right
  const groundTop = skyH - 2;
  for (let y = groundTop; y < h; y += 2) {
    const gf = (y - groundTop) / Math.max(1, h - groundTop);
    for (let x = 0; x < w; x += 2) {
      const isOcean = x > w * 0.78 && y > groundTop + 10;
      const col = isOcean
        ? shadeRamp(RAMPS.water, 0.65 - gf * 0.35 + (((x + (frame >> 2)) % 18 === 0) ? 0.18 : 0), x >> 1, y >> 1)
        : shadeRamp(RAMPS.green, 0.72 - gf * 0.42, x >> 1, y >> 1);
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // Paved Concrete Campus Roadways connecting buildings
  const roadY = Math.round(h * 0.78);
  ctx.fillStyle = RAMPS.concrete[1];
  ctx.fillRect(10, roadY, Math.round(w * 0.76), 10);
  ctx.fillStyle = RAMPS.concrete[3];
  ctx.fillRect(10, roadY + 1, Math.round(w * 0.76), 8);
  ctx.fillStyle = RAMPS.gold[4];
  for (let rx = 18; rx < w * 0.74; rx += 14) {
    ctx.fillRect(rx, roadY + 4, 7, 1);
  }

  // Tiny pixel pine trees scattered around campus perimeter
  const drawPine = (tx: number, ty: number) => {
    ctx.fillStyle = RAMPS.green[0];
    ctx.fillRect(tx - 3, ty - 2, 7, 3);
    ctx.fillStyle = RAMPS.green[1];
    ctx.fillRect(tx - 2, ty - 5, 5, 4);
    ctx.fillStyle = RAMPS.green[3];
    ctx.fillRect(tx - 1, ty - 8, 3, 4);
    ctx.fillStyle = RAMPS.cream[1];
    ctx.fillRect(tx, ty + 1, 1, 2);
  };
  for (const [fx, ty] of [
    [0.03, roadY - 12],
    [0.055, roadY - 6],
    [0.16, roadY - 14],
    [0.32, roadY - 10],
    [0.48, roadY - 12],
    [0.62, roadY - 12],
    [0.75, roadY - 10],
    [0.045, h - 12],
    [0.33, h - 10],
    [0.60, h - 10],
  ]) {
    drawPine(Math.round(w * fx), ty);
  }

  // 4. Composite All 6 Facilities at Current Owned Tiers!
  const animBit = (frame >> 4) & 1;
  const slots: Array<{
    id: FacilityId;
    label: string;
    tier: number;
    fx: number;
    fy: number;
    action: CampusHotspot['action'];
  }> = [
    { id: 'hq', label: 'DIRECTOR HQ', tier: 1, fx: 0.08, fy: 0.44, action: 'FINANCE' },
    { id: 'tooling', label: 'FACTORY', tier: infrastructure.tooling ?? 0, fx: 0.23, fy: 0.48, action: 'RESEARCH' },
    { id: 'vab_bay', label: 'VAB HANGAR', tier: infrastructure.vab_bay ?? 0, fx: 0.40, fy: 0.41, action: 'HANGAR' },
    { id: 'tracking_net', label: 'TRACKING', tier: infrastructure.tracking_net ?? 0, fx: 0.56, fy: 0.47, action: 'RESEARCH' },
    { id: 'test_stand', label: 'TEST STAND', tier: infrastructure.test_stand ?? 0, fx: 0.69, fy: 0.50, action: 'RESEARCH' },
    { id: 'launch_pad', label: 'PAD 1', tier: infrastructure.launch_pad ?? 0, fx: 0.84, fy: 0.42, action: 'HANGAR' },
  ];

  const hotspots: CampusHotspot[] = [];
  for (const s of slots) {
    const sprite = getFacilitySprite(s.id, s.tier, { animFrame: animBit });
    const sx = Math.round(w * s.fx - 24);
    const sy = Math.round(h * s.fy);
    const isHov = hoveredId === s.id;

    if (isHov) {
      ctx.fillStyle = 'rgba(255, 208, 56, 0.22)';
      ctx.fillRect(sx - 2, sy - 2, 52, 52);
      ctx.strokeStyle = RAMPS.gold[4];
      ctx.lineWidth = 1;
      ctx.strokeRect(sx - 2.5, sy - 2.5, 53, 53);
    }

    ctx.drawImage(sprite, sx, sy, 48, 48);

    // Crisp SNES pixel nameplate below facility
    const tag = s.id === 'hq' ? s.label : `${s.label} T${s.tier}`;
    ctx.font = 'bold 7px "Silkscreen", monospace';
    const tw = Math.ceil(ctx.measureText(tag).width) + 6;
    const tx = Math.round(sx + 24 - tw / 2);
    const ty = sy + 49;
    ctx.fillStyle = isHov ? '#1c4c48' : 'rgba(12, 16, 34, 0.88)';
    ctx.fillRect(tx, ty, tw, 10);
    ctx.strokeStyle = isHov ? RAMPS.gold[4] : '#455474';
    ctx.strokeRect(tx + 0.5, ty + 0.5, tw - 1, 9);
    ctx.fillStyle = isHov ? RAMPS.gold[5] : '#dce8f8';
    ctx.textAlign = 'center';
    ctx.fillText(tag, sx + 24, ty + 8);
    ctx.textAlign = 'left';

    hotspots.push({
      id: s.id,
      label: s.label,
      tier: s.tier,
      x: sx,
      y: sy,
      w: 48,
      h: 58,
      action: s.action,
    });
  }

  return hotspots;
}
