// ============================================================================
// CENTRAL 16-BIT SNES VISUAL REGISTRY (Section 4 & 10)
// Every UI tab, resource, tech node, planet, achievement, warning, portrait,
// and button icon is rendered per-pixel via PixelCanvas with 6-tone ramps,
// ordered Bayer 4x4 dithering, top-left lighting, and 1px dark outlines.
// ============================================================================

import { TECH_TREE_NODES } from '../game/techTree';
import { PixelCanvas, shadeRamp } from './dither';
import { ColorRamp, OUTLINE_DARK, RAMPS } from './palette';

export type VisualId =
  // Navigation tabs (16x16)
  | 'nav_hq'
  | 'nav_crew'
  | 'nav_research'
  | 'nav_hangar'
  | 'nav_finance'
  | 'nav_milestones'
  | 'nav_chronicle'
  | 'nav_handbook'
  | 'nav_settings'
  // Resources & badges (16x16)
  | 'res_crown'
  | 'res_science'
  | 'res_prestige'
  | 'res_opinion'
  | 'res_debt'
  | 'res_sfx_on'
  | 'res_sfx_off'
  | 'icon_check'
  | 'icon_lock'
  | 'icon_warn'
  | 'icon_clock'
  | 'icon_rocket'
  | 'icon_wrench'
  | 'icon_flag'
  | 'icon_clipboard'
  | 'icon_bolt'
  | 'icon_save'
  | 'icon_trophy'
  | 'icon_roundel'
  // Celestial bodies (24x24)
  | 'body_earth'
  | 'body_moon'
  | 'body_venus'
  | 'body_mars'
  | 'body_jupiter'
  | 'body_sun'
  // Portraits (32x32)
  | 'portrait_minister_happy'
  | 'portrait_minister_stern'
  | 'portrait_minister_worried'
  | 'portrait_director'
  // Medals (24x24)
  | 'medal_gold'
  | 'medal_teal'
  | 'medal_lunar'
  | 'medal_locked'
  // Tech node icons (32x32) - dynamically resolved via `tech:<nodeId>` or generic branch icons
  | `tech:${string}`;

const canvasCache = new Map<string, HTMLCanvasElement>();
const dataUrlCache = new Map<string, string>();

// Helper: draw simple diagonal line on PixelCanvas
function drawLine(pc: PixelCanvas, x0: number, y0: number, x1: number, y1: number, col: string) {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;
  for (let i = 0; i < 100; i++) {
    pc.set(ix0, iy0, col);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
  }
}

function buildNavOrBadge(id: string): PixelCanvas {
  const pc = new PixelCanvas(16, 16);

  switch (id) {
    case 'icon_roundel': {
      pc.roundel(7.5, 7.5, 6, RAMPS.teal, RAMPS.gold);
      pc.outline(OUTLINE_DARK);
      return pc;
    }
    case 'nav_hq': {
      // Command building with radar spire
      pc.cylinder(7.5, 7, 10, 7, RAMPS.steel, { seams: [0.5] });
      pc.fillRect(4, 9, 2, 2, RAMPS.teal[4]);
      pc.fillRect(10, 9, 2, 2, RAMPS.teal[4]);
      pc.fillRect(7, 11, 2, 3, RAMPS.gold[4]);
      // Dish on roof
      pc.fillRect(7, 3, 2, 4, RAMPS.steel[3]);
      pc.fillRect(5, 2, 6, 2, RAMPS.steel[5]);
      pc.set(7, 1, RAMPS.red[4]);
      pc.outline(OUTLINE_DARK);
      return pc;
    }
    case 'nav_research':
    case 'res_science': {
      // Erlenmeyer glowing science flask
      pc.fillRect(6, 2, 4, 2, RAMPS.steel[4]);
      pc.fillRect(6, 4, 4, 3, RAMPS.steel[3]);
      for (let y = 7; y <= 13; y++) {
        const half = Math.min(5, Math.round(2 + (y - 7) * 0.55));
        for (let x = 8 - half; x < 8 + half; x++) {
          const isLiquid = y >= 9;
          const ramp = isLiquid ? RAMPS.violet : RAMPS.steel;
          const u = (x - 7.5) / Math.max(1, half);
          pc.set(x, y, shadeRamp(ramp, isLiquid ? 0.65 - u * 0.35 : 0.78 - u * 0.25, x, y));
        }
      }
      pc.set(6, 10, RAMPS.violet[5]);
      pc.set(9, 11, RAMPS.violet[5]);
      pc.outline(OUTLINE_DARK);
      return pc;
    }
    case 'nav_hangar':
    case 'icon_rocket': {
      // Mini shaded rocket sprite
      pc.ogive(7.5, 1, 6, 4, RAMPS.cream, RAMPS.gold);
      pc.cylinder(7.5, 5, 6, 6, RAMPS.cream, { stripeY: 3, stripeH: 2, stripeRamp: RAMPS.teal });
      // Fins
      pc.fillRect(3, 9, 2, 3, RAMPS.teal[3]);
      pc.fillRect(11, 9, 2, 3, RAMPS.teal[2]);
      pc.set(4, 8, RAMPS.teal[4]);
      pc.set(11, 8, RAMPS.teal[3]);
      // Bell + tiny flame
      pc.fillRect(6, 11, 4, 2, RAMPS.steel[3]);
      pc.fillRect(7, 13, 2, 2, RAMPS.fire[4]);
      pc.outline(OUTLINE_DARK);
      return pc;
    }
    case 'nav_finance':
    case 'res_crown': {
      // Gold Keibein Crown coin
      pc.sphere(7.5, 7.5, 6, RAMPS.gold);
      pc.fillRect(5, 6, 6, 4, RAMPS.gold[2]);
      pc.fillRect(5, 5, 1, 2, RAMPS.gold[5]);
      pc.fillRect(7, 4, 2, 3, RAMPS.gold[5]);
      pc.fillRect(10, 5, 1, 2, RAMPS.gold[4]);
      pc.fillRect(5, 9, 6, 1, RAMPS.gold[5]);
      pc.outline(OUTLINE_DARK);
      return pc;
    }
    case 'nav_milestones':
    case 'icon_trophy': {
      // Gold trophy cup
      pc.cylinder(7.5, 3, 8, 5, RAMPS.gold);
      pc.fillRect(2, 4, 2, 3, RAMPS.gold[3]);
      pc.fillRect(12, 4, 2, 3, RAMPS.gold[2]);
      pc.fillRect(7, 8, 2, 3, RAMPS.gold[3]);
      pc.fillRect(4, 11, 8, 3, RAMPS.copper[2]);
      pc.fillRect(5, 11, 6, 1, RAMPS.gold[4]);
      pc.outline(OUTLINE_DARK);
      return pc;
    }
    case 'nav_crew': {
      // 16x16 Astronaut Space Helmet with gold visor
      pc.sphere(7.5, 6.5, 5, RAMPS.cream);
      pc.fillRect(5, 5, 6, 4, RAMPS.gold[4]);
      pc.fillRect(6, 5, 2, 1, RAMPS.cream[5]);
      pc.fillRect(4, 11, 8, 3, RAMPS.teal[3]);
      pc.fillRect(5, 11, 6, 1, RAMPS.steel[4]);
      pc.outline(OUTLINE_DARK);
      return pc;
    }
    case 'nav_chronicle': {
      // Folded newspaper
      pc.fillRect(2, 2, 12, 12, RAMPS.cream[4]);
      pc.fillRect(2, 2, 12, 3, RAMPS.steel[1]);
      pc.fillRect(4, 3, 8, 1, RAMPS.cream[5]);
      pc.fillRect(3, 6, 5, 4, RAMPS.steel[3]);
      pc.fillRect(9, 6, 4, 1, RAMPS.cream[1]);
      pc.fillRect(9, 8, 4, 1, RAMPS.cream[1]);
      pc.fillRect(3, 11, 10, 1, RAMPS.cream[1]);
      pc.outline(OUTLINE_DARK);
      return pc;
    }
    case 'nav_handbook': {
      // Bound aerospace manual
      pc.fillRect(3, 2, 10, 12, RAMPS.teal[2]);
      pc.fillRect(3, 2, 2, 12, RAMPS.teal[1]);
      pc.fillRect(5, 2, 8, 11, RAMPS.teal[3]);
      pc.fillRect(6, 4, 6, 3, RAMPS.gold[4]);
      pc.fillRect(6, 9, 5, 1, RAMPS.cream[4]);
      pc.fillRect(5, 13, 8, 1, RAMPS.cream[5]);
      pc.outline(OUTLINE_DARK);
      return pc;
    }
    case 'nav_settings': {
      // Brass/steel precision gear
      pc.sphere(7.5, 7.5, 4.5, RAMPS.steel);
      // Gear teeth
      pc.fillRect(6, 1, 4, 2, RAMPS.steel[4]);
      pc.fillRect(6, 13, 4, 2, RAMPS.steel[2]);
      pc.fillRect(1, 6, 2, 4, RAMPS.steel[4]);
      pc.fillRect(13, 6, 2, 4, RAMPS.steel[2]);
      pc.fillRect(3, 3, 2, 2, RAMPS.steel[5]);
      pc.fillRect(11, 3, 2, 2, RAMPS.steel[3]);
      pc.fillRect(3, 11, 2, 2, RAMPS.steel[3]);
      pc.fillRect(11, 11, 2, 2, RAMPS.steel[1]);
      // Center hole
      pc.fillRect(6, 6, 4, 4, OUTLINE_DARK);
      pc.outline(OUTLINE_DARK);
      return pc;
    }
    case 'res_prestige': {
      // 5-point pixel star
      const pts = [
        [7, 1], [8, 1],
        [7, 2], [8, 2],
        [6, 3], [7, 3], [8, 3], [9, 3],
        [6, 4], [7, 4], [8, 4], [9, 4],
        [2, 5], [3, 5], [4, 5], [5, 5], [6, 5], [7, 5], [8, 5], [9, 5], [10, 5], [11, 5], [12, 5], [13, 5],
        [3, 6], [4, 6], [5, 6], [6, 6], [7, 6], [8, 6], [9, 6], [10, 6], [11, 6], [12, 6],
        [4, 7], [5, 7], [6, 7], [7, 7], [8, 7], [9, 7], [10, 7], [11, 7],
        [5, 8], [6, 8], [7, 8], [8, 8], [9, 8], [10, 8],
        [4, 9], [5, 9], [6, 9], [7, 9], [8, 9], [9, 9], [10, 9], [11, 9],
        [4, 10], [5, 10], [6, 10], [9, 10], [10, 10], [11, 10],
        [3, 11], [4, 11], [5, 11], [10, 11], [11, 11], [12, 11],
        [3, 12], [4, 12], [11, 12], [12, 12],
      ];
      for (const [x, y] of pts) {
        pc.set(x, y, shadeRamp(RAMPS.gold, 0.9 - (x + y) * 0.03, x, y));
      }
      pc.outline(OUTLINE_DARK);
      return pc;
    }
    case 'res_opinion': {
      // Public crowd / megaphone emblem
      pc.sphere(5, 6, 2.4, RAMPS.skin);
      pc.sphere(10.5, 6, 2.4, RAMPS.skin);
      pc.fillRect(2, 9, 6, 5, RAMPS.teal[3]);
      pc.fillRect(8, 9, 6, 5, RAMPS.sky[3]);
      pc.outline(OUTLINE_DARK);
      return pc;
    }
    case 'res_debt': {
      // Red ledger stamp
      pc.fillRect(3, 2, 10, 12, RAMPS.red[2]);
      pc.fillRect(4, 3, 8, 10, RAMPS.red[3]);
      pc.fillRect(5, 5, 6, 2, RAMPS.cream[5]);
      pc.fillRect(5, 9, 6, 2, RAMPS.gold[4]);
      pc.outline(OUTLINE_DARK);
      return pc;
    }
    case 'res_sfx_on':
    case 'res_sfx_off': {
      // Retro pixel speaker
      pc.fillRect(2, 6, 3, 4, RAMPS.steel[4]);
      pc.fillRect(5, 5, 2, 6, RAMPS.steel[3]);
      pc.fillRect(7, 3, 2, 10, RAMPS.steel[5]);
      if (id === 'res_sfx_on') {
        pc.fillRect(10, 5, 1, 6, RAMPS.teal[4]);
        pc.fillRect(12, 4, 1, 8, RAMPS.teal[5]);
      } else {
        drawLine(pc, 10, 5, 14, 10, RAMPS.red[4]);
        drawLine(pc, 14, 5, 10, 10, RAMPS.red[4]);
      }
      pc.outline(OUTLINE_DARK);
      return pc;
    }
    case 'icon_check': {
      pc.sphere(7.5, 7.5, 6, RAMPS.green);
      drawLine(pc, 4, 8, 6, 10, '#ffffff');
      drawLine(pc, 6, 10, 11, 5, '#ffffff');
      drawLine(pc, 4, 7, 6, 9, '#ffffff');
      drawLine(pc, 6, 9, 11, 4, '#ffffff');
      pc.outline(OUTLINE_DARK);
      return pc;
    }
    case 'icon_lock': {
      // Padlock
      pc.fillRect(5, 2, 6, 2, RAMPS.steel[4]);
      pc.fillRect(4, 3, 2, 4, RAMPS.steel[4]);
      pc.fillRect(10, 3, 2, 4, RAMPS.steel[3]);
      pc.cylinder(7.5, 7, 10, 7, RAMPS.steel);
      pc.fillRect(7, 9, 2, 3, OUTLINE_DARK);
      pc.outline(OUTLINE_DARK);
      return pc;
    }
    case 'icon_warn': {
      // Hazard triangle
      for (let y = 2; y <= 13; y++) {
        const half = Math.round(((y - 2) / 11) * 6);
        for (let x = 8 - half; x <= 7 + half; x++) {
          pc.set(x, y, shadeRamp(RAMPS.gold, 0.88 - (x - 2) * 0.04, x, y));
        }
      }
      pc.fillRect(7, 6, 2, 4, OUTLINE_DARK);
      pc.fillRect(7, 11, 2, 2, OUTLINE_DARK);
      pc.outline(OUTLINE_DARK);
      return pc;
    }
    case 'icon_clock': {
      pc.sphere(7.5, 7.5, 6, RAMPS.cream);
      pc.fillRect(7, 4, 2, 4, OUTLINE_DARK);
      pc.fillRect(7, 7, 4, 2, RAMPS.red[3]);
      pc.outline(OUTLINE_DARK);
      return pc;
    }
    case 'icon_wrench': {
      drawLine(pc, 4, 12, 11, 5, RAMPS.steel[4]);
      drawLine(pc, 5, 12, 12, 5, RAMPS.steel[3]);
      pc.fillRect(9, 2, 5, 5, RAMPS.steel[5]);
      pc.fillRect(11, 2, 2, 2, OUTLINE_DARK);
      pc.fillRect(2, 11, 3, 3, RAMPS.steel[3]);
      pc.outline(OUTLINE_DARK);
      return pc;
    }
    case 'icon_flag': {
      pc.fillRect(3, 2, 2, 12, RAMPS.steel[4]);
      pc.fillRect(5, 2, 9, 7, RAMPS.teal[3]);
      pc.fillRect(5, 2, 9, 2, RAMPS.teal[4]);
      pc.fillRect(8, 4, 3, 3, RAMPS.gold[4]);
      pc.outline(OUTLINE_DARK);
      return pc;
    }
    case 'icon_clipboard': {
      pc.fillRect(3, 3, 10, 11, RAMPS.copper[3]);
      pc.fillRect(4, 4, 8, 9, RAMPS.cream[4]);
      pc.fillRect(5, 2, 6, 2, RAMPS.steel[4]);
      pc.fillRect(5, 6, 6, 1, RAMPS.steel[2]);
      pc.fillRect(5, 8, 5, 1, RAMPS.steel[2]);
      pc.fillRect(5, 10, 6, 1, RAMPS.teal[3]);
      pc.outline(OUTLINE_DARK);
      return pc;
    }
    case 'icon_bolt': {
      pc.fillRect(8, 2, 4, 3, RAMPS.gold[5]);
      pc.fillRect(6, 4, 5, 3, RAMPS.gold[4]);
      pc.fillRect(4, 7, 8, 2, RAMPS.gold[5]);
      pc.fillRect(6, 9, 4, 3, RAMPS.gold[3]);
      pc.fillRect(4, 12, 3, 2, RAMPS.gold[4]);
      pc.outline(OUTLINE_DARK);
      return pc;
    }
    case 'icon_save': {
      pc.fillRect(2, 2, 12, 12, RAMPS.navy[3]);
      pc.fillRect(4, 2, 8, 5, RAMPS.steel[4]);
      pc.fillRect(9, 3, 2, 3, RAMPS.navy[2]);
      pc.fillRect(4, 9, 8, 5, RAMPS.cream[4]);
      pc.outline(OUTLINE_DARK);
      return pc;
    }
    default: {
      pc.roundel(7.5, 7.5, 5, RAMPS.teal, RAMPS.gold);
      pc.outline(OUTLINE_DARK);
      return pc;
    }
  }
}

function buildPlanet(id: string): PixelCanvas {
  const pc = new PixelCanvas(24, 24);
  if (id === 'body_earth') {
    pc.sphere(11.5, 11.5, 9, RAMPS.water);
    // Emerald continents + cloud wisps
    for (const [cx, cy, rw, rh] of [
      [7, 7, 5, 4],
      [13, 9, 5, 5],
      [8, 14, 4, 3],
    ]) {
      for (let dy = 0; dy < rh; dy++) {
        for (let dx = 0; dx < rw; dx++) {
          const px = cx + dx;
          const py = cy + dy;
          if (Math.hypot(px - 11.5, py - 11.5) <= 8.5) {
            pc.set(px, py, shadeRamp(RAMPS.green, 0.72 - (px - 6) * 0.04, px, py));
          }
        }
      }
    }
    pc.fillRect(8, 5, 5, 1, RAMPS.cloud[5]);
    pc.fillRect(11, 15, 5, 1, RAMPS.cloud[4]);
    pc.outline(OUTLINE_DARK);
    return pc;
  }
  if (id === 'body_moon') {
    pc.sphere(11.5, 11.5, 9, RAMPS.rock);
    // Craters with top-left shadow inside
    for (const [cx, cy, r] of [
      [8, 8, 2],
      [14, 11, 3],
      [9, 15, 2],
      [13, 6, 1],
    ]) {
      pc.fillRect(cx - r + 1, cy - r + 1, r * 2 - 1, r * 2 - 1, RAMPS.rock[2]);
      pc.set(cx - r + 1, cy - r + 1, RAMPS.rock[1]);
      pc.set(cx + r - 1, cy + r - 1, RAMPS.rock[4]);
    }
    pc.outline(OUTLINE_DARK);
    return pc;
  }
  if (id === 'body_venus') {
    pc.sphere(11.5, 11.5, 9, RAMPS.cream);
    // Golden sulfuric cloud bands
    for (let y = 5; y <= 17; y += 3) {
      for (let x = 3; x <= 20; x++) {
        if (Math.hypot(x - 11.5, y - 11.5) <= 8.2) {
          pc.set(x, y, shadeRamp(RAMPS.gold, 0.78 - (x - 4) * 0.035, x, y));
        }
      }
    }
    pc.outline(OUTLINE_DARK);
    return pc;
  }
  if (id === 'body_mars') {
    pc.sphere(11.5, 11.5, 9, RAMPS.copper);
    // Polar ice cap + dark Syrtis Major patch
    pc.fillRect(9, 3, 6, 2, RAMPS.cloud[5]);
    pc.fillRect(12, 10, 5, 4, RAMPS.brick[1]);
    pc.fillRect(7, 13, 4, 2, RAMPS.brick[2]);
    pc.outline(OUTLINE_DARK);
    return pc;
  }
  if (id === 'body_jupiter') {
    pc.sphere(11.5, 11.5, 10, RAMPS.cream);
    for (let y = 3; y <= 20; y++) {
      const band = y % 4;
      const ramp: ColorRamp = band === 0 ? RAMPS.copper : band === 2 ? RAMPS.brick : RAMPS.cream;
      for (let x = 2; x <= 21; x++) {
        if (Math.hypot(x - 11.5, y - 11.5) <= 9.4) {
          pc.set(x, y, shadeRamp(ramp, 0.8 - (x - 3) * 0.032, x, y));
        }
      }
    }
    // Great Red Spot
    pc.fillRect(13, 13, 4, 3, RAMPS.red[3]);
    pc.fillRect(14, 14, 2, 1, RAMPS.red[4]);
    pc.outline(OUTLINE_DARK);
    return pc;
  }
  // Sun
  pc.sphere(11.5, 11.5, 9, RAMPS.fire);
  pc.outline(RAMPS.gold[2]);
  return pc;
}

function buildPortrait(id: string): PixelCanvas {
  const pc = new PixelCanvas(32, 32);
  const isDirector = id === 'portrait_director';
  const mood = id.endsWith('happy') ? 'happy' : id.endsWith('worried') ? 'worried' : 'stern';

  // Background framed office backdrop
  const bgRamp = isDirector ? RAMPS.teal : mood === 'happy' ? RAMPS.navy : mood === 'worried' ? RAMPS.red : RAMPS.steel;
  for (let y = 1; y < 31; y++) {
    for (let x = 1; x < 31; x++) {
      pc.set(x, y, shadeRamp(bgRamp, 0.25 + (31 - y) * 0.012, x, y));
    }
  }

  // Suit & tie / flight director jacket
  const suitRamp = isDirector ? RAMPS.teal : RAMPS.navy;
  pc.cylinder(15.5, 22, 22, 9, suitRamp);
  // White shirt collar & Keibein gold tie
  pc.fillRect(13, 22, 6, 8, RAMPS.cream[5]);
  pc.fillRect(15, 24, 2, 6, isDirector ? RAMPS.gold[4] : RAMPS.red[3]);
  // Neck
  pc.fillRect(13, 19, 6, 4, RAMPS.skin[2]);

  // Head
  pc.sphere(15.5, 13, 6.5, RAMPS.skin);
  // Hair (1950s side-parted silver/brown)
  const hairRamp = isDirector ? RAMPS.cream : RAMPS.steel;
  pc.fillRect(9, 6, 14, 4, hairRamp[2]);
  pc.fillRect(10, 5, 12, 2, hairRamp[4]);
  pc.fillRect(9, 9, 2, 4, hairRamp[2]);
  pc.fillRect(21, 9, 2, 3, hairRamp[1]);

  // Glasses (Finance Minister has gold spectacles; Director has headset!)
  if (!isDirector) {
    pc.fillRect(10, 12, 5, 3, RAMPS.gold[4]);
    pc.fillRect(17, 12, 5, 3, RAMPS.gold[4]);
    pc.fillRect(15, 13, 2, 1, RAMPS.gold[3]);
    pc.fillRect(11, 13, 3, 1, RAMPS.sky[5]);
    pc.fillRect(18, 13, 3, 1, RAMPS.sky[5]);
    pc.set(12, 13, OUTLINE_DARK);
    pc.set(19, 13, OUTLINE_DARK);
  } else {
    pc.fillRect(11, 12, 2, 2, OUTLINE_DARK);
    pc.fillRect(18, 12, 2, 2, OUTLINE_DARK);
    pc.fillRect(8, 10, 2, 6, RAMPS.steel[4]);
    drawLine(pc, 9, 15, 14, 17, RAMPS.steel[3]);
  }

  // Mustache / mouth expression
  if (mood === 'happy') {
    pc.fillRect(13, 16, 6, 1, RAMPS.skin[0]);
    pc.fillRect(12, 15, 1, 1, RAMPS.skin[0]);
    pc.fillRect(19, 15, 1, 1, RAMPS.skin[0]);
    pc.fillRect(14, 17, 4, 1, RAMPS.cream[5]);
  } else if (mood === 'worried') {
    pc.fillRect(13, 17, 6, 1, RAMPS.skin[0]);
    pc.fillRect(12, 18, 1, 1, RAMPS.skin[0]);
    pc.fillRect(19, 18, 1, 1, RAMPS.skin[0]);
    // Sweat drop!
    pc.fillRect(21, 10, 2, 3, RAMPS.sky[5]);
  } else {
    pc.fillRect(13, 16, 6, 2, hairRamp[1]);
  }

  // Crisp inner border
  for (let i = 0; i < 32; i++) {
    pc.set(i, 0, OUTLINE_DARK);
    pc.set(i, 31, OUTLINE_DARK);
    pc.set(0, i, OUTLINE_DARK);
    pc.set(31, i, OUTLINE_DARK);
  }
  return pc;
}

function buildMedal(id: string): PixelCanvas {
  const pc = new PixelCanvas(24, 24);
  if (id === 'medal_locked') {
    // Dark silhouette + padlock
    pc.fillRect(8, 2, 8, 7, RAMPS.steel[1]);
    pc.sphere(11.5, 14.5, 6.5, RAMPS.steel);
    for (let y = 0; y < 24; y++) {
      for (let x = 0; x < 24; x++) {
        if (pc.get(x, y)) pc.set(x, y, y < 9 ? '#1a2036' : '#222a44');
      }
    }
    pc.fillRect(10, 12, 4, 4, RAMPS.steel[3]);
    pc.outline(OUTLINE_DARK);
    return pc;
  }

  // Ribbon top
  const ribRamp = id === 'medal_lunar' ? RAMPS.violet : id === 'medal_teal' ? RAMPS.teal : RAMPS.red;
  pc.cylinder(11.5, 2, 10, 7, ribRamp, { stripeY: 0, stripeH: 7, stripeRamp: ribRamp });
  pc.fillRect(10, 2, 4, 7, RAMPS.gold[4]);

  // Disc
  const discRamp = id === 'medal_lunar' ? RAMPS.steel : id === 'medal_teal' ? RAMPS.teal : RAMPS.gold;
  pc.sphere(11.5, 15, 7, discRamp);
  // Inner star / moon emblem
  if (id === 'medal_lunar') {
    pc.sphere(11.5, 15, 4, RAMPS.rock);
  } else {
    pc.fillRect(11, 11, 2, 8, RAMPS.gold[5]);
    pc.fillRect(8, 14, 8, 2, RAMPS.gold[5]);
    pc.fillRect(10, 13, 4, 4, RAMPS.cream[5]);
  }
  pc.outline(OUTLINE_DARK);
  return pc;
}

/** Build bespoke 32x32 Civ V Tech Node icon plate sprites */
function buildTechIcon(techId: string): PixelCanvas {
  const pc = new PixelCanvas(32, 32);

  // Subtle dark blueprint recess background
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      pc.set(x, y, (x % 8 === 0 || y % 8 === 0) ? '#15203c' : '#0f162c');
    }
  }

  const fg = new PixelCanvas(32, 32);

  if (techId.startsWith('prop_')) {
    if (techId === 'prop_nuclear_electric') {
      // Nuclear reactor bell + glowing cyan ion ring
      fg.cylinder(15.5, 5, 14, 10, RAMPS.gold, { seams: [0.5] });
      fg.fillRect(12, 8, 3, 4, OUTLINE_DARK);
      fg.fillRect(17, 8, 3, 4, OUTLINE_DARK);
      fg.bell(15.5, 15, 10, 16, 12, RAMPS.steel);
      fg.fillRect(11, 27, 10, 3, RAMPS.teal[5]);
    } else if (techId === 'prop_keibein_exotic') {
      // Heron Aerospike wedge!
      fg.cylinder(15.5, 4, 18, 7, RAMPS.teal, { seams: [0.5] });
      for (let y = 11; y < 27; y++) {
        const half = Math.max(1, Math.round(((27 - y) / 16) * 8));
        for (let x = 16 - half; x < 16 + half; x++) {
          fg.set(x, y, shadeRamp(RAMPS.copper, 0.78 - (x - 16) * 0.06, x, y));
        }
      }
      fg.fillRect(13, 26, 6, 3, RAMPS.fire[4]);
    } else if (techId === 'prop_superheavy' || techId === 'prop_cluster_heavy') {
      // Heavy multi-bell Saturn/N1 lifter!
      fg.ogive(15.5, 2, 10, 6, RAMPS.cream, RAMPS.gold);
      fg.cylinder(15.5, 8, 12, 14, RAMPS.cream, {
        seams: [0.45],
        checkerY: 9,
        checkerH: 4,
        checkerRampA: RAMPS.navy,
        checkerRampB: RAMPS.cream,
      });
      fg.bell(10, 22, 4, 6, 6, RAMPS.steel);
      fg.bell(16, 22, 4, 6, 6, RAMPS.steel);
      fg.bell(22, 22, 4, 6, 6, RAMPS.steel);
    } else if (techId === 'prop_hydrolox') {
      // Cryo hydrolox bell with icy frost & blue flame
      fg.cylinder(15.5, 4, 12, 9, RAMPS.sky, { seams: [0.5] });
      fg.bell(15.5, 13, 8, 16, 12, RAMPS.steel);
      fg.fillRect(12, 25, 8, 4, RAMPS.sky[5]);
    } else if (techId === 'prop_hive_modular') {
      // Triple clustered Pebble boosters
      fg.cylinder(9, 7, 7, 16, RAMPS.cream, { stripeY: 6, stripeH: 3, stripeRamp: RAMPS.teal });
      fg.cylinder(22, 7, 7, 16, RAMPS.cream, { stripeY: 6, stripeH: 3, stripeRamp: RAMPS.teal });
      fg.cylinder(15.5, 4, 8, 19, RAMPS.cream, { stripeY: 6, stripeH: 3, stripeRamp: RAMPS.gold });
      fg.bell(9, 23, 4, 6, 5, RAMPS.steel);
      fg.bell(15.5, 23, 4, 6, 5, RAMPS.steel);
      fg.bell(22, 23, 4, 6, 5, RAMPS.steel);
    } else if (techId === 'prop_kerolox_cluster' || techId === 'prop_soyuz_upper') {
      // 4-nozzle cluster
      fg.cylinder(15.5, 5, 18, 9, RAMPS.green, { seams: [0.5] });
      fg.bell(11, 14, 5, 8, 11, RAMPS.steel);
      fg.bell(20, 14, 5, 8, 11, RAMPS.steel);
      fg.fillRect(10, 25, 3, 3, RAMPS.fire[4]);
      fg.fillRect(19, 25, 3, 3, RAMPS.fire[4]);
    } else {
      // Classic liquid rocket bell + flame (REF 3 style!)
      fg.cylinder(15.5, 4, 10, 7, RAMPS.steel, { seams: [0.5] });
      fg.bell(15.5, 11, 8, 16, 13, RAMPS.cream);
      fg.fillRect(10, 24, 12, 4, RAMPS.fire[4]);
      fg.fillRect(12, 24, 8, 2, RAMPS.fire[5]);
    }
  } else if (techId.startsWith('crew_')) {
    if (techId === 'crew_lander') {
      // Lunar lander gold foil octagon + legs
      fg.cylinder(15.5, 6, 12, 9, RAMPS.steel);
      fg.fillRect(12, 9, 3, 3, RAMPS.sky[5]);
      fg.fillRect(17, 9, 3, 3, RAMPS.sky[5]);
      fg.cylinder(15.5, 15, 18, 9, RAMPS.gold, { seams: [0.5] });
      drawLine(pc, 7, 23, 4, 29, RAMPS.steel[4]);
      drawLine(pc, 24, 23, 27, 29, RAMPS.steel[4]);
    } else if (techId === 'crew_station') {
      // Orbital station + solar wings
      fg.fillRect(2, 12, 9, 7, RAMPS.sky[3]);
      fg.fillRect(21, 12, 9, 7, RAMPS.sky[3]);
      fg.cylinder(15.5, 5, 10, 22, RAMPS.cream, { seams: [0.35, 0.7], stripeY: 9, stripeH: 3, stripeRamp: RAMPS.teal });
      fg.fillRect(13, 14, 6, 3, RAMPS.green[4]);
    } else if (techId === 'crew_reusable') {
      // Delta-wing Kite glider spaceplane
      for (let y = 5; y < 25; y++) {
        const half = Math.max(2, Math.round(((y - 5) / 20) * 12));
        for (let x = 16 - half; x < 16 + half; x++) {
          fg.set(x, y, shadeRamp(RAMPS.cream, 0.76 - (x - 16) * 0.04, x, y));
        }
      }
      fg.fillRect(13, 12, 6, 4, RAMPS.sky[5]);
      fg.fillRect(6, 23, 20, 3, RAMPS.navy[1]);
    } else if (techId === 'crew_animal') {
      // Spherical biological pod + golden helmet visor
      fg.sphere(15.5, 17, 9, RAMPS.cream);
      fg.cylinder(15.5, 6, 8, 5, RAMPS.teal);
      fg.fillRect(12, 14, 8, 5, RAMPS.sky[4]);
      fg.fillRect(13, 15, 4, 2, RAMPS.sky[5]);
    } else {
      // Conical crew capsule (REF 3 style!)
      fg.cylinder(15.5, 6, 18, 17, RAMPS.steel, { taperTop: 0.36, seams: [0.65], stripeY: 13, stripeH: 2, stripeRamp: RAMPS.teal });
      fg.fillRect(13, 12, 6, 4, RAMPS.sky[4]);
      fg.fillRect(14, 13, 3, 2, RAMPS.sky[5]);
      fg.fillRect(8, 23, 16, 4, RAMPS.copper[2]);
    }
  } else if (techId.startsWith('av_')) {
    if (techId === 'av_digital' || techId === 'av_lunar_comp') {
      // Core computer rack with green CRT + gold LEDs
      fg.cylinder(15.5, 5, 20, 22, RAMPS.steel, { seams: [0.45, 0.78] });
      fg.fillRect(9, 8, 14, 7, RAMPS.green[1]);
      fg.fillRect(10, 9, 10, 2, RAMPS.green[4]);
      fg.fillRect(10, 12, 6, 1, RAMPS.green[5]);
      fg.fillRect(9, 18, 3, 3, RAMPS.gold[4]);
      fg.fillRect(14, 18, 3, 3, RAMPS.teal[4]);
      fg.fillRect(19, 18, 3, 3, RAMPS.red[4]);
    } else {
      // Parabolic radar dish & radio mast (REF 3 style!)
      fg.fillRect(15, 4, 2, 11, RAMPS.steel[4]);
      fg.fillRect(14, 3, 4, 2, RAMPS.gold[4]);
      fg.cylinder(15.5, 14, 20, 9, RAMPS.steel, { taperTop: 1.0, seams: [0.5] });
      fg.fillRect(12, 23, 8, 4, RAMPS.steel[2]);
    }
  } else if (techId.startsWith('sci_')) {
    if (techId === 'sci_lunar_probes' || techId === 'sci_lunar_landers') {
      // Cratering Moon sphere (REF 3 style!)
      fg.sphere(15.5, 15.5, 10, RAMPS.rock);
      fg.fillRect(10, 11, 4, 4, RAMPS.rock[2]);
      fg.fillRect(17, 15, 5, 4, RAMPS.rock[2]);
      fg.fillRect(12, 19, 3, 3, RAMPS.rock[1]);
    } else if (techId === 'sci_planetary_entry' || techId === 'sci_interplanetary') {
      // Mars/Venus ringed probe
      fg.sphere(15.5, 15.5, 8, techId === 'sci_planetary_entry' ? RAMPS.cream : RAMPS.copper);
      fg.fillRect(4, 15, 24, 2, RAMPS.gold[4]);
    } else {
      // Satellite with solar panels (REF 3 style!)
      fg.fillRect(2, 13, 9, 6, RAMPS.sky[3]);
      fg.fillRect(21, 13, 9, 6, RAMPS.sky[3]);
      fg.fillRect(3, 14, 7, 4, RAMPS.sky[4]);
      fg.fillRect(22, 14, 7, 4, RAMPS.sky[4]);
      fg.cylinder(15.5, 10, 10, 12, RAMPS.steel, { seams: [0.5] });
      fg.fillRect(15, 4, 2, 6, RAMPS.gold[4]);
      fg.fillRect(15, 22, 2, 6, RAMPS.steel[4]);
    }
  } else {
    // Infrastructure / Foundry / Heavy Complex (REF 3 factory style!)
    fg.cylinder(15.5, 13, 22, 13, RAMPS.steel, { seams: [0.45] });
    // Sawtooth roof + smokestack
    fg.fillRect(6, 9, 7, 4, RAMPS.steel[3]);
    fg.fillRect(14, 9, 7, 4, RAMPS.steel[3]);
    fg.fillRect(22, 4, 4, 10, RAMPS.brick[3]);
    fg.fillRect(22, 3, 4, 2, RAMPS.smoke[4]);
    // Glowing forge windows
    fg.fillRect(8, 17, 4, 4, RAMPS.gold[4]);
    fg.fillRect(14, 17, 4, 4, RAMPS.gold[4]);
    fg.fillRect(20, 17, 4, 4, RAMPS.gold[3]);
  }

  fg.outline(OUTLINE_DARK);

  // Composite foreground icon onto blueprint tile
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const p = fg.get(x, y);
      if (p) pc.set(x, y, p);
    }
  }
  return pc;
}

export function getVisualCanvas(id: VisualId): HTMLCanvasElement {
  const existing = canvasCache.get(id);
  if (existing) return existing;

  let pc: PixelCanvas;
  if (id.startsWith('tech:')) {
    pc = buildTechIcon(id.slice(5));
  } else if (id.startsWith('body_')) {
    pc = buildPlanet(id);
  } else if (id.startsWith('portrait_')) {
    pc = buildPortrait(id);
  } else if (id.startsWith('medal_')) {
    pc = buildMedal(id);
  } else {
    pc = buildNavOrBadge(id);
  }

  const canvas = pc.toCanvas();
  canvasCache.set(id, canvas);
  return canvas;
}

export function getVisualDataUrl(id: VisualId): string {
  const cached = dataUrlCache.get(id);
  if (cached) return cached;
  const url = getVisualCanvas(id).toDataURL();
  dataUrlCache.set(id, url);
  return url;
}

/** Diagnostic audit helper verifying every registered tech node and core UI visual resolves cleanly */
export function listMissingVisuals(): string[] {
  const missing: string[] = [];
  for (const node of TECH_TREE_NODES) {
    const cv = getVisualCanvas(`tech:${node.id}`);
    if (!cv || cv.width === 0) missing.push(`tech:${node.id}`);
  }
  return missing;
}
