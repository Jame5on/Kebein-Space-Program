// ============================================================================
// 16-BIT SNES PIXEL ART SPRITE & SCENE RENDERER (REF 1 & REF 2 Visual Overhaul)
// - Cached per-pixel volumetric sprites via PixelCanvas + 6-tone hue-shifted ramps
// - Ordered Bayer 4x4 dithering ONLY at tone boundaries
// - Consistent top-left light source + thin reflected bounce-light rim on right
// - 1px dark outline, panel seams (dark + light row), rivets, Keibein roundel,
//   checker bands, distinct Budget/Standard/Premium liveries & Lv1-3 visual cues
// - REF 2 Bayer-dithered flight sky, 4-tone dithered clouds, parallax mountains,
//   sunlit emerald/lime hills + pixel pine trees + dithered exhaust smoke column
// - Preserves user flight rules: NO Earth limb in space, NO moon in backdrop,
//   intense reentry & exit aero-heating animations, failure explosion animation!
// ============================================================================

import { canInstallInCapsule, getInternalBaySlots, isEngineShroudPart, PART_MAP } from './catalog';
import { EARTH_ATM_HEIGHT, EARTH_SCALE_HEIGHT, isPayloadShellPart, stackHeight } from './physics';
import {
  CloudObj,
  FlightState,
  PartVariant,
  RuntimePart,
  StackPartInstance,
  UpgradeLevel,
  VehicleAnalysis,
} from './types';
import {
  BAYER_4X4,
  ditherBetween,
  drawDitheredFlame,
  PixelCanvas,
  shadeRamp,
} from '../render/dither';
import { ColorRamp, OUTLINE_DARK, RAMPS } from '../render/palette';

const KEIBEIN_GOLD = '#ffd038';
const KEIBEIN_TEAL = '#28b49c';

interface PartVisualRamps {
  body: ColorRamp;
  trim: ColorRamp;
  accent: ColorRamp;
}

function getPartRamps(
  variant: PartVariant,
  era: string,
  isOriginal?: boolean,
  isOlive?: boolean,
  isCryo?: boolean
): PartVisualRamps {
  if (variant === 'budget') {
    // Bare riveted brushed aluminum
    return { body: RAMPS.steel, trim: RAMPS.rock, accent: RAMPS.copper };
  }
  if (variant === 'premium') {
    // Insulated warm cream + Kapton gold foil trim
    return { body: RAMPS.cream, trim: RAMPS.gold, accent: RAMPS.teal };
  }
  if (isOriginal) {
    return { body: RAMPS.teal, trim: RAMPS.gold, accent: RAMPS.cream };
  }
  if (isOlive) {
    return { body: RAMPS.green, trim: RAMPS.gold, accent: RAMPS.cream };
  }
  if (isCryo) {
    return { body: RAMPS.sky, trim: RAMPS.steel, accent: RAMPS.teal };
  }
  if (era === '1950s_early') {
    // REF 1 iconic warm cream + Keibein teal/gold livery
    return { body: RAMPS.cream, trim: RAMPS.teal, accent: RAMPS.gold };
  }
  if (era === '1950s_late') {
    return { body: RAMPS.cream, trim: RAMPS.teal, accent: RAMPS.navy };
  }
  return { body: RAMPS.steel, trim: RAMPS.teal, accent: RAMPS.gold };
}

export interface SpriteDrawOpts {
  variant?: PartVariant;
  upgradeLv?: UpgradeLevel;
  flame?: number;
  gimbal?: number;
  side?: 'left' | 'right';
  frame?: number;
  solarDeployed?: boolean;
  rcsTorque?: number;
  rcsPos?: 'top' | 'bottom' | 'both';
  widthOverride?: number;
  topWidthOverride?: number;
}

interface CachedSprite {
  canvas: HTMLCanvasElement;
  anchorX: number; // local center X inside canvas
  anchorY: number; // local top Y inside canvas
}

const partSpriteCache = new Map<string, CachedSprite>();

function buildPartSprite(
  partId: string,
  variant: PartVariant,
  upLv: UpgradeLevel,
  side: 'left' | 'right',
  solarDeployed: boolean,
  widthOverride?: number,
  topWidthOverride?: number
): CachedSprite | null {
  const def = PART_MAP[partId];
  if (!def) return null;

  const w = Math.max(6, Math.round(widthOverride ?? def.width));
  const topW = Math.max(6, Math.round(topWidthOverride ?? w));
  const maxSpanW = Math.max(w, topW);
  const h = Math.max(6, Math.round(def.height));
  const isOlive = def.id === 'T03' || def.id === 'T04' || def.id === 'T11';
  const isCryo = def.propellant === 'hydrolox';
  const ramps = getPartRamps(variant, def.era, def.original, isOlive, isCryo);

  // Generous margin so outlines, antennas, fins, and solar arrays never clip
  const padX = def.subtype === 'power' && solarDeployed ? 32 : def.category === 'probe' ? 16 : 8;
  const padTop = def.category === 'probe' ? 6 : 4;
  const padBot = 4;
  const cw = maxSpanW + padX * 2;
  const ch = h + padTop + padBot;
  const cx = Math.floor(cw / 2);
  const topY = padTop;

  const pc = new PixelCanvas(cw, ch);

  // ==================== ENGINES ====================
  if (def.category === 'engine') {
    if (def.id === 'E90') {
      // ORIGINAL KEIBEIN HERON AEROSPIKE: teal manifold + shaded copper triangular wedge
      pc.cylinder(cx, topY, w, 7, ramps.body, {
        seams: [0.5],
        stripeY: 2,
        stripeH: 3,
        stripeRamp: RAMPS.teal,
      });
      const wedgeRamp = upLv >= 3 ? RAMPS.gold : RAMPS.copper;
      const wh = Math.max(6, h - 7);
      for (let dy = 0; dy < wh; dy++) {
        const vf = dy / Math.max(1, wh - 1);
        const rw = Math.max(2, Math.round((w - 4) * (1 - vf * 0.86)));
        const xs = Math.round(cx - rw / 2);
        for (let px = xs; px < xs + rw; px++) {
          const u = (px - cx + 0.5) / Math.max(1, rw / 2);
          const lum = 0.65 - u * 0.45 - vf * 0.14;
          pc.set(px, topY + 7 + dy, shadeRamp(wedgeRamp, lum, px, topY + 7 + dy));
        }
      }
    } else if (def.id === 'E92') {
      // ORIGINAL LANTERN NTR: hazard gold reactor drum + gleaming high-expansion bell
      pc.cylinder(cx, topY, Math.max(10, w - 4), 14, RAMPS.gold, {
        seams: [0.45],
        rivets: true,
        checkerY: 3,
        checkerH: 4,
        checkerRampA: RAMPS.navy,
        checkerRampB: RAMPS.gold,
      });
      pc.bell(cx, topY + 14, Math.max(6, Math.round(w * 0.45)), Math.max(10, w - 4), Math.max(6, h - 14), RAMPS.steel);
    } else if (def.id === 'E93') {
      // ORIGINAL ION LARK: steel ion chamber + glowing cyan accelerator grid
      pc.cylinder(cx, topY, 12, Math.max(6, h - 3), RAMPS.steel, { seams: [0.5] });
      pc.fillRect(cx - 4, topY + h - 4, 8, 3, RAMPS.teal[4]);
      pc.fillRect(cx - 2, topY + h - 3, 4, 2, RAMPS.teal[5]);
    } else if (def.id === 'E14' || def.id === 'E05' || def.id === 'E11') {
      // Multi-nozzle cluster blocks
      pc.cylinder(cx, topY, w, 8, ramps.body, {
        seams: [0.5],
        rivets: true,
        stripeY: upLv >= 1 ? 2 : undefined,
        stripeH: upLv >= 1 ? 2 : undefined,
        stripeRamp: upLv >= 2 ? RAMPS.gold : ramps.trim,
      });
      const count = def.id === 'E14' ? 5 : 4;
      const step = (w - 4) / count;
      const nozzleRamp = upLv >= 3 ? RAMPS.gold : RAMPS.steel;
      for (let i = 0; i < count; i++) {
        const nx = Math.round(cx - w / 2 + 2 + step * (i + 0.5));
        pc.bell(nx, topY + 8, 4, Math.max(5, Math.floor(step) - 1), Math.max(5, h - 8), nozzleRamp);
      }
    } else if (def.id === 'E18') {
      // Vernier RCS Quad thruster pod
      const s = side === 'left' ? -1 : 1;
      pc.cylinder(cx, topY, 7, Math.max(6, h), RAMPS.steel, { seams: [0.5] });
      pc.fillRect(cx + (s > 0 ? 3 : -5), topY + 2, 2, 2, RAMPS.steel[1]);
      pc.fillRect(cx + (s > 0 ? 3 : -5), topY + Math.max(4, h - 4), 2, 2, RAMPS.steel[1]);
    } else {
      // Classic REF 1 shaded rocket engine manifold + regenerative bell
      const manH = Math.max(5, Math.round(h * 0.32));
      pc.cylinder(cx, topY, Math.round(w * 0.84), manH, ramps.body, {
        seams: [0.5],
        rivets: true,
        stripeY: upLv >= 1 ? 1 : undefined,
        stripeH: upLv >= 1 ? 2 : undefined,
        stripeRamp: upLv >= 2 ? RAMPS.gold : ramps.trim,
      });
      const bellRamp = upLv >= 3 ? RAMPS.gold : isCryo ? RAMPS.sky : RAMPS.steel;
      pc.bell(
        cx,
        topY + manH,
        Math.max(4, Math.round(w * 0.42)),
        Math.max(7, Math.round(w * 0.88)),
        Math.max(5, h - manH),
        bellRamp
      );
      // Dark nozzle soot collar
      if (upLv >= 2) {
        pc.fillRect(cx - Math.round(w * 0.28), topY + manH + 2, Math.round(w * 0.56), 1, RAMPS.gold[4]);
      }
    }
  }

  // ==================== PROPELLANT TANKS ====================
  else if (def.category === 'tank') {
    if (def.id === 'T04') {
      // Conical Gannet strap-on booster pod
      pc.cylinder(cx, topY, w, h - 4, ramps.body, {
        taperTop: 0.22,
        seams: [0.35, 0.72],
        rivets: true,
        stripeY: Math.round(h * 0.6),
        stripeH: 3,
        stripeRamp: RAMPS.gold,
      });
      pc.bell(cx, topY + h - 5, Math.max(4, Math.round(w * 0.45)), Math.max(6, Math.round(w * 0.68)), 5, RAMPS.steel);
    } else {
      const isChecker = def.id === 'T08' || def.id === 'T09' || def.id === 'T02';
      const seams = h >= 44 ? [0.25, 0.55, 0.82] : h >= 24 ? [0.33, 0.72] : [0.5];
      pc.cylinder(cx, topY, w, h, ramps.body, {
        seams,
        rivets: true,
        stripeY: Math.max(2, Math.round(h * 0.64)),
        stripeH: Math.max(2, Math.min(4, Math.round(h * 0.1))),
        stripeRamp: ramps.trim,
        checkerY: isChecker && h >= 22 ? Math.round(h * 0.76) : undefined,
        checkerH: isChecker && h >= 22 ? 4 : undefined,
        checkerRampA: RAMPS.navy,
        checkerRampB: RAMPS.cream,
      });

      // Upgrade Lv1/Lv2/Lv3 visual detailing
      if (upLv >= 1) {
        pc.fillRect(cx - Math.floor(w / 2), topY + 2, w, 2, ramps.trim[3]);
      }
      if (upLv >= 2) {
        pc.fillRect(cx - Math.floor(w / 2), topY + h - 4, w, 2, RAMPS.gold[4]);
      }
      if (upLv >= 3) {
        // Gleaming top-left specular titanium rail
        pc.fillRect(cx - Math.floor(w / 2) + 2, topY + 4, 2, Math.max(4, h - 8), RAMPS.cream[5]);
      }

      // Pebble Tank modular twin clamp bands
      if (def.id === 'T12') {
        pc.fillRect(cx - Math.floor(w / 2), topY + 5, w, 2, RAMPS.teal[4]);
        pc.fillRect(cx - Math.floor(w / 2), topY + h - 7, w, 2, RAMPS.teal[4]);
      }

      // REF 1 Iconic Keibein teal + gold roundel emblem!
      if (w >= 14 && h >= 18) {
        pc.roundel(cx, topY + Math.round(h * 0.36), w >= 26 ? 5 : 3.5, RAMPS.teal, RAMPS.gold);
      }
    }
  }

  // ==================== CREW CAPSULES, MODULES & LANDERS ====================
  else if (def.category === 'capsule') {
    if (def.id === 'C00') {
      // 1950 Redstone / V-2 Sounding Nosecone: sleek cream/steel ogive with gold telemetry tip & avionics hatch
      const tipH = Math.max(8, Math.round(h * 0.56));
      pc.ogive(cx, topY, w, tipH, ramps.body, RAMPS.gold);
      pc.cylinder(cx, topY + tipH - 1, w, h - tipH + 1, ramps.body, {
        seams: [0.48],
        rivets: true,
        stripeY: Math.max(1, h - tipH - 3),
        stripeH: 2,
        stripeRamp: upLv >= 2 ? RAMPS.gold : RAMPS.teal,
      });
      // Subtle telemetry hatch panel
      pc.fillRect(cx - 3, topY + tipH + 1, 6, 4, RAMPS.navy[2]);
      pc.fillRect(cx - 2, topY + tipH + 2, 4, 2, RAMPS.teal[4]);
    } else if (def.id === 'C11') {
      // Standardized Docking Collar: matches rocket hull collar with recessed slate/teal capture ring
      pc.cylinder(cx, topY, w, h, ramps.body, { seams: [0.5], rivets: true });
      const recessW = Math.max(6, w - 6);
      pc.fillRect(cx - Math.floor(recessW / 2), topY + 2, recessW, Math.max(2, h - 4), RAMPS.navy[2]);
      pc.fillRect(cx - Math.floor(recessW / 2) + 1, topY + 3, Math.max(2, recessW - 2), 1, RAMPS.teal[4]);
      pc.set(cx - Math.floor(w / 2) + 2, topY + Math.floor(h / 2), RAMPS.gold[4]);
      pc.set(cx + Math.floor(w / 2) - 3, topY + Math.floor(h / 2), RAMPS.gold[4]);
    } else if (def.id === 'C12') {
      // Launch Escape Tower (LES): crisp red-and-white lattice spike
      pc.cylinder(cx, topY, 4, Math.max(8, h - 7), RAMPS.red, {
        stripeY: 4,
        stripeH: 4,
        stripeRamp: RAMPS.cream,
      });
      pc.cylinder(cx, topY + h - 7, Math.min(w, 12), 7, RAMPS.steel, { taperTop: 0.45, seams: [0.5] });
    } else if (def.id === 'C90') {
      // ORIGINAL KITE GLIDER-CAPSULE: swept lifting body with black ceramic belly + teal stripes
      for (let dy = 0; dy < h; dy++) {
        const vf = dy / Math.max(1, h - 1);
        const rw = Math.max(3, Math.round(w * (0.2 + vf * 0.9)));
        const xs = Math.round(cx - rw / 2);
        const isHeatEdge = dy >= h - 4;
        for (let px = xs; px < xs + rw; px++) {
          const u = (px - cx + 0.5) / Math.max(1, rw / 2);
          const ramp = isHeatEdge ? RAMPS.navy : ramps.body;
          pc.set(px, topY + dy, shadeRamp(ramp, 0.68 - u * 0.42, px, topY + dy));
        }
      }
      pc.fillRect(cx - 5, topY + Math.round(h * 0.62), 10, 2, RAMPS.teal[4]);
      pc.fillRect(cx - 3, topY + Math.round(h * 0.3), 6, 4, RAMPS.sky[4]);
      pc.fillRect(cx - 2, topY + Math.round(h * 0.3) + 1, 3, 2, RAMPS.sky[5]);
    } else if (def.id === 'C09' || def.id === 'C10') {
      // CRICKET / HOPPER LUNAR LANDER: octagonal Kapton gold descent stage + angular ascent cabin + legs
      const ascH = Math.round(h * 0.48);
      pc.cylinder(cx, topY, Math.round(w * 0.68), ascH, RAMPS.steel, { seams: [0.5], rivets: true });
      pc.fillRect(cx - 5, topY + 4, 4, 3, RAMPS.sky[4]);
      pc.fillRect(cx + 1, topY + 4, 4, 3, RAMPS.sky[4]);
      pc.set(cx - 4, topY + 4, RAMPS.sky[5]);
      pc.set(cx + 2, topY + 4, RAMPS.sky[5]);
      pc.cylinder(cx, topY + ascH, w, h - ascH - 2, RAMPS.gold, { seams: [0.5], rivets: true });
      // Splayed landing struts
      pc.fillRect(cx - Math.floor(w / 2) - 2, topY + h - 8, 2, 8, RAMPS.steel[4]);
      pc.fillRect(cx + Math.floor(w / 2), topY + h - 8, 2, 8, RAMPS.steel[3]);
      pc.fillRect(cx - Math.floor(w / 2) - 4, topY + h - 2, 5, 2, RAMPS.gold[4]);
      pc.fillRect(cx + Math.floor(w / 2) - 1, topY + h - 2, 5, 2, RAMPS.gold[3]);
    } else if (def.id === 'C08' || def.id === 'C91') {
      // Meridian Service Module or Beacon Hab Orbital Station
      pc.cylinder(cx, topY, w, h, ramps.body, {
        seams: [0.3, 0.68],
        rivets: true,
        stripeY: Math.round(h * 0.14),
        stripeH: 3,
        stripeRamp: ramps.trim,
      });
      if (w >= 16 && h >= 18) {
        pc.roundel(cx, topY + Math.round(h * 0.5), 4, RAMPS.teal, RAMPS.gold);
      }
      if (def.id === 'C91') {
        pc.fillRect(cx - 5, topY + 7, 10, 3, RAMPS.green[4]);
        pc.fillRect(cx - Math.floor(w / 2) - 4, topY + 12, 4, 14, RAMPS.gold[4]);
        pc.fillRect(cx + Math.floor(w / 2), topY + 12, 4, 14, RAMPS.gold[3]);
      }
    } else if (def.id === 'C01') {
      // Aerodynamic Pioneer bio-recovery nosecone capsule: pointed ogive nose + flared conical pressurized hull
      const tipH = Math.max(7, Math.round(h * 0.38));
      const tipW = Math.max(8, Math.round(w * 0.62));
      pc.ogive(cx, topY, tipW, tipH, ramps.body, upLv >= 2 ? RAMPS.gold : RAMPS.teal);
      pc.cylinder(cx, topY + tipH - 1, w, h - tipH + 1, ramps.body, {
        taperTop: 0.56,
        seams: [0.58],
        rivets: true,
        stripeY: Math.max(2, h - tipH - 3),
        stripeH: 2,
        stripeRamp: upLv >= 2 ? RAMPS.gold : RAMPS.teal,
      });
      // Glinting pressurized bio-observation porthole
      const py = topY + tipH + Math.round((h - tipH) * 0.24);
      pc.fillRect(cx - 3, py, 6, 5, RAMPS.navy[1]);
      pc.fillRect(cx - 2, py + 1, 4, 3, RAMPS.sky[5]);
      pc.fillRect(cx - 2, py + 1, 2, 1, RAMPS.cream[5]);
    } else if (def.id === 'C03' || def.id === 'C05') {
      // Spherical ballistic Lark-2, Dawnstar capsules
      const r = Math.max(5, Math.round(Math.min(w, h) * 0.46));
      const cy = topY + Math.round(h * 0.5);
      pc.sphere(cx, cy, r, ramps.body);
      pc.fillRect(cx - 3, cy - 2, 6, 4, RAMPS.navy[2]);
      pc.fillRect(cx - 2, cy - 1, 3, 2, RAMPS.sky[5]);
      if (upLv >= 2) {
        pc.fillRect(cx - Math.floor(r * 0.6), cy + Math.floor(r * 0.55), Math.floor(r * 1.2), 2, RAMPS.gold[4]);
      }
    } else {
      // Conical crew capsules (Lark-1, Twin Lark, Sparrow Orbital, Meridian CM) + gold ogive nose cap!
      const capH = Math.max(4, Math.round(h * 0.24));
      pc.ogive(cx, topY, Math.max(6, Math.round(w * 0.54)), capH, ramps.body, RAMPS.gold);
      pc.cylinder(cx, topY + capH - 1, w, h - capH + 1, ramps.body, {
        taperTop: 0.48,
        seams: [0.55],
        rivets: true,
        stripeY: Math.max(2, h - capH - 3),
        stripeH: 2,
        stripeRamp: upLv >= 2 ? RAMPS.gold : ramps.trim,
      });
      // Glinting cockpit viewport
      pc.fillRect(cx - 3, topY + Math.round(h * 0.42), 6, 4, RAMPS.navy[1]);
      pc.fillRect(cx - 2, topY + Math.round(h * 0.42) + 1, 3, 2, RAMPS.sky[5]);
    }
  }

  // ==================== PROBES & SATELLITES ====================
  else if (def.category === 'probe') {
    const cy = topY + Math.round(h * 0.5);
    if (def.id === 'P01' || def.id === 'P08') {
      // Polished sphere with whip antennas
      for (let i = 0; i < 10; i++) {
        pc.set(cx - 4 - i, cy + i, RAMPS.steel[4]);
        pc.set(cx + 4 + i, cy + i, RAMPS.steel[3]);
      }
      pc.sphere(cx, cy, Math.max(5, Math.round(Math.min(w, h) * 0.42)), def.id === 'P08' ? RAMPS.sky : RAMPS.steel);
    } else {
      // Gold foil scientific bus + parabolic dish + optional solar wings
      pc.cylinder(cx, topY + 3, Math.max(8, w - 4), Math.max(6, h - 5), RAMPS.gold, {
        seams: [0.5],
        stripeY: 2,
        stripeH: 2,
        stripeRamp: RAMPS.teal,
      });
      pc.cylinder(cx, topY, Math.min(w, 12), 3, RAMPS.steel);
      pc.fillRect(cx - 1, topY - 2, 2, 3, RAMPS.teal[4]);
      if (def.powerGenW && def.powerGenW > 15) {
        pc.cylinder(cx - Math.floor(w / 2) - 5, cy - 3, 8, 6, RAMPS.sky, { seams: [0.5] });
        pc.cylinder(cx + Math.floor(w / 2) + 5, cy - 3, 8, 6, RAMPS.sky, { seams: [0.5] });
      }
    }
  }

  // ==================== SUPPORT PARTS ====================
  else if (def.subtype === 'heatshield') {
    // Rocket-matching upper structural mounting collar + distinct muted aerospace thermal belly!
    const collarH = Math.max(2, Math.floor(h * 0.36));
    const dishH = Math.max(3, h - collarH);
    const dishRamp =
      def.id === 'HS04'
        ? RAMPS.navy
        : def.id === 'HS01'
          ? RAMPS.copper
          : def.id === 'HS02'
            ? RAMPS.brick
            : RAMPS.steel;
    // Upper collar seamlessly matches the rocket fuselage above it
    pc.cylinder(cx, topY, w, collarH, ramps.body, { rivets: false });
    // Lower ablative/ceramic dish: slightly chamfered thermal rim with distinct material tone
    const dishTopY = topY + collarH;
    for (let dy = 0; dy < dishH; dy++) {
      const taper = dy === dishH - 1 ? 2 : 0;
      const rw = Math.max(6, w - taper);
      const xs = Math.round(cx - rw / 2);
      for (let px = xs; px < xs + rw; px++) {
        const u = (px - cx + 0.5) / Math.max(1, rw / 2);
        // Slightly muted/desaturated lower thermal bevel so cork/ablator harmonizes with rocket hull
        const baseLum = def.id === 'HS01' ? 0.56 : def.id === 'HS04' ? 0.34 : 0.44;
        const lum = Math.max(0.14, Math.min(0.84, baseLum - u * 0.34 - (dy / Math.max(1, dishH)) * 0.16));
        pc.set(px, dishTopY + dy, shadeRamp(dishRamp, lum, px, dishTopY + dy));
      }
    }
    // Crisp dark thermal separation seam + fine metallic bolt ticks
    const innerW = Math.max(4, w - 2);
    pc.fillRect(cx - Math.floor(innerW / 2), dishTopY, innerW, 1, RAMPS.navy[1]);
    for (let rx = cx - Math.floor(innerW / 2) + 2; rx < cx + Math.floor(innerW / 2) - 1; rx += 4) {
      pc.set(rx, topY + Math.max(0, collarH - 1), RAMPS.steel[2]);
    }
  } else if (def.subtype === 'parachute') {
    pc.ogive(cx, topY, w, h, RAMPS.red, RAMPS.cream);
    pc.fillRect(cx - Math.floor(w * 0.25), topY + h - 3, Math.floor(w * 0.5), 2, RAMPS.cream[5]);
  } else if (def.subtype === 'guidance') {
    pc.cylinder(cx, topY, w, h, RAMPS.navy, {
      seams: [0.5],
      stripeY: Math.max(1, h - 3),
      stripeH: 2,
      stripeRamp: RAMPS.teal,
    });
  } else if (def.subtype === 'decoupler') {
    // Rocket-matching interstage separation ring (smoothly tapers topW -> w if stages differ!)
    // Matches fuselage body tone while featuring a recessed gunmetal pyro groove + teal/gold bolt markers.
    const midY = Math.floor(h / 2);
    for (let dy = 0; dy < h; dy++) {
      const vf = h > 1 ? dy / (h - 1) : 0;
      const rw = Math.max(6, Math.round(topW + (w - topW) * vf));
      const xs = Math.round(cx - rw / 2);
      const isGroove = dy === midY;
      const isBoltBand = dy === midY - 1 || dy === midY + 1;
      for (let px = xs; px < xs + rw; px++) {
        const u = (px - cx + 0.5) / Math.max(1, rw / 2);
        if (isGroove) {
          // Dark gunmetal explosive-bolt separation channel with crisp teal/gold pyro tabs
          const idx = px - xs;
          const isEdge = idx === 0 || idx === rw - 1;
          if (isEdge) {
            pc.set(px, topY + dy, shadeRamp(RAMPS.steel, 0.36 - u * 0.2, px, topY + dy));
          } else if (idx % 4 === 2) {
            pc.set(px, topY + dy, upLv >= 2 ? RAMPS.gold[4] : RAMPS.teal[4]);
          } else {
            pc.set(px, topY + dy, RAMPS.navy[1]);
          }
        } else if (isBoltBand) {
          // Subtle shaded steel flange flanking the separation seam
          const lum = 0.58 - u * 0.36;
          pc.set(px, topY + dy, shadeRamp(RAMPS.steel, lum, px, topY + dy));
        } else {
          // Top & bottom outer collar matches the rocket hull cleanly!
          const lum = 0.72 - u * 0.38;
          pc.set(px, topY + dy, shadeRamp(ramps.body, lum, px, topY + dy));
        }
      }
    }
  } else if (def.subtype === 'fin') {
    // REF 1 Swept aerodynamic teal/steel fin with top-left specular bevel!
    const s = side === 'left' ? -1 : 1;
    const finRamp = variant === 'budget' ? RAMPS.steel : RAMPS.teal;
    for (let dy = 0; dy < h; dy++) {
      const vf = dy / Math.max(1, h - 1);
      // Swept trapezoidal fin profile like REF 1
      const span = Math.max(2, Math.round(w * (vf < 0.65 ? vf / 0.65 : 1 - (vf - 0.65) * 0.35)));
      for (let dx = 0; dx < span; dx++) {
        const px = cx + s * dx;
        const py = topY + dy;
        const lum = s < 0 ? 0.78 - (dx / Math.max(1, span)) * 0.35 - vf * 0.15 : 0.48 - (dx / Math.max(1, span)) * 0.25 - vf * 0.12;
        pc.set(px, py, shadeRamp(finRamp, lum, px, py));
      }
    }
  } else if (def.subtype === 'power') {
    if (def.id === 'PW03' && solarDeployed) {
      const s = side === 'left' ? -1 : 1;
      const sx = s > 0 ? cx : cx - 26;
      pc.fillRect(sx, topY + 2, 26, 10, RAMPS.navy[2]);
      for (let k = 0; k < 4; k++) {
        pc.cylinder(sx + 4 + k * 6, topY + 3, 4, 8, RAMPS.sky);
      }
    } else {
      pc.cylinder(cx, topY, w, h, def.isRtg ? RAMPS.copper : RAMPS.sky, {
        seams: [0.5],
        stripeY: 2,
        stripeH: 2,
        stripeRamp: def.isRtg ? RAMPS.gold : RAMPS.teal,
      });
    }
  } else if (def.subtype === 'shroud') {
    // Aerodynamic cylindrical engine fairing shell catalog icon
    pc.cylinder(cx, topY, w, h, RAMPS.cream, {
      seams: [0.22, 0.78],
      rivets: true,
      stripeY: h - 6,
      stripeH: 2,
      stripeRamp: RAMPS.teal,
    });
    // Hollow dark interior cutaway notch at top & bottom to show it wraps around an engine
    const openW = Math.max(8, w - 8);
    pc.fillRect(cx - Math.floor(openW / 2), topY + 1, openW, 3, '#1a2232');
    pc.fillRect(cx - Math.floor(openW / 2), topY + h - 4, openW, 3, '#1a2232');
    // Vertical clamshell seam + pyro bolt ticks
    for (let py = topY + 4; py < topY + h - 4; py++) {
      pc.set(cx, py, py % 4 === 0 ? RAMPS.gold[4] : '#5c5244');
    }
  } else if (def.subtype === 'lifesupport') {
    pc.cylinder(cx, topY, w, h, RAMPS.teal, { seams: [0.5], rivets: true });
    pc.fillRect(cx - 3, topY + Math.floor(h / 2) - 1, 6, 2, RAMPS.cream[5]);
    pc.fillRect(cx - 1, topY + Math.floor(h / 2) - 3, 2, 6, RAMPS.cream[5]);
  } else {
    pc.cylinder(cx, topY, w, h, ramps.body, {
      seams: [0.5],
      stripeY: 2,
      stripeH: 2,
      stripeRamp: RAMPS.gold,
    });
  }

  // Mandatory crisp 1px dark outline on EVERY sprite (REF 1 rule 2!)
  pc.outline(OUTLINE_DARK);

  return {
    canvas: pc.toCanvas(),
    anchorX: cx,
    anchorY: topY,
  };
}

function getCachedPartSprite(
  partId: string,
  variant: PartVariant,
  upLv: UpgradeLevel,
  side: 'left' | 'right',
  solarDeployed: boolean,
  widthOverride?: number,
  topWidthOverride?: number
): CachedSprite | null {
  const wKey = widthOverride ? Math.round(widthOverride) : 0;
  const twKey = topWidthOverride ? Math.round(topWidthOverride) : 0;
  const key = `${partId}|${variant}|${upLv}|${side}|${solarDeployed ? 1 : 0}|${wKey}|${twKey}`;
  const hit = partSpriteCache.get(key);
  if (hit) return hit;
  const built = buildPartSprite(
    partId,
    variant,
    upLv,
    side,
    solarDeployed,
    widthOverride,
    topWidthOverride
  );
  if (built) partSpriteCache.set(key, built);
  return built;
}

/**
 * Draw any Section 5 Keibein hardware part in crisp REF 1 16-bit SNES pixel art.
 */
export function drawPartSprite(
  ctx: CanvasRenderingContext2D,
  partId: string,
  cx: number,
  topY: number,
  opts: SpriteDrawOpts = {}
): void {
  const def = PART_MAP[partId];
  if (!def) return;
  const variant = opts.variant ?? 'standard';
  const upLv = opts.upgradeLv ?? 0;
  const frame = opts.frame ?? 0;
  const side = opts.side ?? 'right';
  const solarDeployed = Boolean(opts.solarDeployed);
  const w = opts.widthOverride ? Math.max(6, Math.round(opts.widthOverride)) : def.width;
  const h = def.height;
  const ix = Math.round(cx);
  const iy = Math.round(topY);

  const cached = getCachedPartSprite(
    partId,
    variant,
    upLv,
    side,
    solarDeployed,
    opts.widthOverride,
    opts.topWidthOverride
  );
  if (!cached) return;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(ix, iy);
  if (def.category === 'engine' && opts.gimbal && Math.abs(opts.gimbal) > 0.02) {
    ctx.rotate(opts.gimbal * 0.12);
  }

  // Palette-cycled Bayer-dithered engine exhaust flame BEFORE bell nozzle
  if (def.category === 'engine' && (opts.flame ?? 0) > 0.02) {
    const flame = opts.flame ?? 0;
    const fLen = Math.round(9 + flame * (w * 1.25));
    const flameRamp =
      def.propellant === 'electric' || def.propellant === 'nuclear'
        ? RAMPS.teal
        : def.propellant === 'hydrolox'
        ? RAMPS.sky
        : RAMPS.fire;
    drawDitheredFlame(ctx, 0, h - 1, Math.max(5, Math.round(w * 0.62)), fLen, frame, flameRamp);
  }

  // Blit cached volumetric sprite!
  ctx.drawImage(cached.canvas, -cached.anchorX, -cached.anchorY);

  // Live animated accents (LEDs on guidance computers, cold-gas RCS puffs on capsules)
  if (def.subtype === 'guidance') {
    const ledOn = Math.floor(frame / 14) % 2 === 0;
    ctx.fillStyle = ledOn ? '#58e4be' : '#124c50';
    ctx.fillRect(-5, 3, 3, 2);
    ctx.fillStyle = ledOn ? '#ffd038' : '#7c4412';
    ctx.fillRect(2, 3, 3, 2);
  }

  if (opts.rcsTorque && Math.abs(opts.rcsTorque) > 0.05) {
    const dir = opts.rcsTorque > 0 ? 1 : -1;
    const strength = Math.min(1, Math.abs(opts.rcsTorque));
    const puffLen = Math.round(7 + strength * 7 + (frame % 3) * 2);
    const halfW = Math.max(5, Math.round(w * 0.44));
    const pos = opts.rcsPos ?? 'both';
    const drawNozzleJet = (sideSign: number, py: number) => {
      // Expanding cold-gas air cone shooting perpendicular from the hull
      const baseX = sideSign * halfW;
      const tipX = baseX + sideSign * puffLen;
      ctx.fillStyle = 'rgba(180, 232, 255, 0.78)';
      ctx.beginPath();
      ctx.moveTo(baseX, py - 1);
      ctx.lineTo(tipX, py - 3.2);
      ctx.lineTo(tipX, py + 3.2);
      ctx.lineTo(baseX, py + 1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      const coreLen = Math.max(3, Math.round(puffLen * 0.55));
      ctx.fillRect(
        sideSign > 0 ? baseX : baseX - coreLen,
        Math.round(py - 1),
        coreLen,
        2
      );
    };
    // Nose jets fire opposite to turn direction (-dir) to rotate nose toward +dir
    if (pos === 'top' || pos === 'both') {
      drawNozzleJet(-dir, Math.min(h - 3, Math.max(4, Math.round(h * 0.28))));
    }
    // Tail jets fire with turn direction (+dir) to complete the attitude torque couple
    if (pos === 'bottom' || pos === 'both') {
      drawNozzleJet(dir, Math.max(3, Math.round(h * 0.72)));
    }
  }

  ctx.restore();
}

/** Draw a 16-bit cylindrical payload fairing shell around a probe or lander span (cutaway in Hangar, solid sealed in Flight). */
function drawProbeFairingShell(
  ctx: CanvasRenderingContext2D,
  cx: number,
  spanTopY: number,
  spanH: number,
  shellW: number,
  belowW: number,
  mode: 'cutaway' | 'sealed',
  layer: 'back' | 'front',
  isMidStack = false,
  topW = shellW
): void {
  const noseH = isMidStack ? 0 : Math.max(10, Math.round(shellW * 0.46));
  const bodyTopY = Math.round(spanTopY - 2);
  const bodyBotY = Math.round(spanTopY + spanH + 2);
  const bodyH = Math.max(16, bodyBotY - bodyTopY);
  const noseTopY = bodyTopY - noseH;
  const halfW = shellW * 0.5;
  const collarH = 4;

  ctx.save();

  if (mode === 'cutaway' && layer === 'back') {
    // Dark hollow cylindrical interior cavity behind the probe/lander in VAB cutaway view
    const innerLeft = Math.round(cx - halfW + 2);
    const innerW = Math.max(4, Math.round(shellW - 4));
    ctx.fillStyle = '#181e2a';
    ctx.fillRect(innerLeft, bodyTopY, innerW, bodyH);
    // Subtle vertical interior structural ribs
    ctx.fillStyle = '#252f42';
    ctx.fillRect(innerLeft + 2, bodyTopY + 1, 1, bodyH - 2);
    ctx.fillRect(innerLeft + innerW - 3, bodyTopY + 1, 1, bodyH - 2);
    ctx.fillStyle = '#2e384d';
    ctx.fillRect(Math.round(cx), bodyTopY + 1, 1, bodyH - 2);
    ctx.restore();
    return;
  }

  const shellRamp = RAMPS.cream;
  if (!isMidStack && noseH > 0) {
    // Top-mounted payload: draw aerodynamic ogive nose cap row-by-row for crisp 16-bit pixel shading
    for (let dy = 0; dy < noseH; dy++) {
      const t = (dy + 1) / noseH;
      // Smooth bullet / ogive profile
      const rowHalfW = Math.max(1.5, halfW * Math.pow(Math.sin(t * Math.PI * 0.5), 0.72));
      const x0 = Math.round(cx - rowHalfW);
      const x1 = Math.round(cx + rowHalfW);
      const py = noseTopY + dy;
      for (let px = x0; px <= x1; px++) {
        if (px === x0 || px === x1 || dy === 0) {
          ctx.fillStyle = OUTLINE_DARK;
        } else {
          const u = (px - cx) / Math.max(1, rowHalfW);
          const lum = 0.78 - u * 0.34 - (1 - t) * 0.08;
          ctx.fillStyle = shadeRamp(shellRamp, lum, px, py);
        }
        ctx.fillRect(px, py, 1, 1);
      }
      // Clamshell center split seam on nose cap
      if (dy >= 2) {
        ctx.fillStyle = '#5a5244';
        ctx.fillRect(Math.round(cx), py, 1, 1);
      }
    }
    // Small metallic nose tip cap
    ctx.fillStyle = RAMPS.steel[3];
    ctx.fillRect(Math.round(cx - 1), noseTopY, 3, 2);
  } else if (isMidStack) {
    // Mid-stack lander adapter (Apollo SLA style): flush metallic upper collar tapering from stage above
    const targetTopW = Math.max(12, Math.min(topW, shellW + 4));
    for (let dy = 0; dy < collarH; dy++) {
      const f = dy / Math.max(1, collarH - 1);
      const rw = targetTopW + (shellW - targetTopW) * f;
      const x0 = Math.round(cx - rw * 0.5);
      const x1 = Math.round(cx + rw * 0.5);
      const py = bodyTopY - collarH + 2 + dy;
      for (let px = x0; px <= x1; px++) {
        if (px === x0 || px === x1 || dy === 0) {
          ctx.fillStyle = OUTLINE_DARK;
        } else {
          const u = (px - cx) / Math.max(1, rw * 0.5);
          const lum = 0.64 - u * 0.34;
          ctx.fillStyle = shadeRamp(RAMPS.steel, lum, px, py);
        }
        ctx.fillRect(px, py, 1, 1);
      }
    }
  }

  const leftX = Math.round(cx - halfW);
  const rightX = Math.round(cx + halfW);
  const fullW = Math.max(4, rightX - leftX + 1);

  if (mode === 'sealed') {
    // Solid sealed cylindrical fairing body completely enclosing the probe during ascent
    const stripeY1 = bodyBotY - 8;
    const stripeY2 = bodyBotY - 5;
    for (let py = bodyTopY; py < bodyBotY; py++) {
      for (let px = leftX; px <= rightX; px++) {
        if (px === leftX || px === rightX) {
          ctx.fillStyle = OUTLINE_DARK;
        } else if (px === Math.round(cx)) {
          // Clamshell vertical separation seam with periodic pyro-bolt rivets
          ctx.fillStyle = (py - bodyTopY) % 5 === 2 ? '#e6b830' : '#4a4338';
        } else {
          const u = (px - cx) / Math.max(1, halfW);
          const lum = 0.76 - u * 0.36;
          if (py >= stripeY1 && py < stripeY1 + 2) {
            ctx.fillStyle = shadeRamp(RAMPS.teal, lum, px, py);
          } else if (py === stripeY2) {
            ctx.fillStyle = shadeRamp(RAMPS.gold, lum + 0.05, px, py);
          } else {
            ctx.fillStyle = shadeRamp(shellRamp, lum, px, py);
          }
        }
        ctx.fillRect(px, py, 1, 1);
      }
    }
    // Horizontal nose-to-cylinder ring seam
    ctx.fillStyle = '#6c6252';
    ctx.fillRect(leftX + 1, bodyTopY, fullW - 2, 1);
  } else {
    // Cutaway cylindrical shell in VAB: solid left/right cylinder walls + subtle glass highlight so probe is visible inside!
    const wallW = 3;
    for (let py = bodyTopY; py < bodyBotY; py++) {
      // Left wall
      ctx.fillStyle = OUTLINE_DARK;
      ctx.fillRect(leftX, py, 1, 1);
      ctx.fillStyle = shellRamp[4];
      ctx.fillRect(leftX + 1, py, 1, 1);
      ctx.fillStyle = shellRamp[2];
      ctx.fillRect(leftX + 2, py, 1, 1);
      // Right wall
      ctx.fillStyle = shellRamp[2];
      ctx.fillRect(rightX - 2, py, 1, 1);
      ctx.fillStyle = shellRamp[1];
      ctx.fillRect(rightX - 1, py, 1, 1);
      ctx.fillStyle = OUTLINE_DARK;
      ctx.fillRect(rightX, py, 1, 1);
    }
    // Subtle translucent cutaway glass sheen + top/bottom fairing rim bands
    ctx.fillStyle = 'rgba(218, 226, 238, 0.13)';
    ctx.fillRect(leftX + wallW, bodyTopY + 1, Math.max(2, fullW - wallW * 2), Math.max(2, bodyH - 2));
    // Specular cutaway streak on left side of cylinder window
    ctx.fillStyle = 'rgba(255, 250, 235, 0.24)';
    ctx.fillRect(leftX + wallW + 1, bodyTopY + 2, 2, Math.max(2, bodyH - 4));
    // Horizontal seam rim at top of cylinder
    ctx.fillStyle = OUTLINE_DARK;
    ctx.fillRect(leftX, bodyTopY, fullW, 1);
    // Dashed center clamshell line tick hints (top & bottom)
    ctx.fillStyle = '#e6b830';
    ctx.fillRect(Math.round(cx), bodyTopY + 1, 1, 2);
    ctx.fillRect(Math.round(cx), bodyBotY - 3, 1, 2);
  }

  // Flush metallic base adapter collar tapering smoothly to stage below
  const targetBotW = Math.max(12, Math.min(belowW, shellW + 6));
  for (let dy = 0; dy < collarH; dy++) {
    const f = dy / Math.max(1, collarH - 1);
    const rw = shellW + (targetBotW - shellW) * f;
    const x0 = Math.round(cx - rw * 0.5);
    const x1 = Math.round(cx + rw * 0.5);
    const py = bodyBotY - 2 + dy;
    for (let px = x0; px <= x1; px++) {
      if (px === x0 || px === x1 || dy === collarH - 1) {
        ctx.fillStyle = OUTLINE_DARK;
      } else {
        const u = (px - cx) / Math.max(1, rw * 0.5);
        const lum = 0.64 - u * 0.34;
        ctx.fillStyle = shadeRamp(RAMPS.steel, lum, px, py);
      }
      ctx.fillRect(px, py, 1, 1);
    }
  }

  ctx.restore();
}

/** Draw one detached clamshell half of a burst-open cylindrical probe or lander fairing tumbling away in space. */
function drawProbeFairingHalf(
  ctx: CanvasRenderingContext2D,
  side: 'left' | 'right',
  width: number,
  bodyH: number,
  noseH: number,
  isMidStack = false
): void {
  const halfW = Math.max(8, Math.round(width * 0.5));
  const effNoseH = isMidStack ? 0 : Math.max(0, noseH);
  const totalH = effNoseH + bodyH;
  const topY = Math.round(-totalH * 0.5);
  const bodyTopY = topY + effNoseH;
  const shellRamp = RAMPS.cream;
  const stripeY1 = bodyTopY + bodyH - 8;
  const stripeY2 = bodyTopY + bodyH - 5;

  ctx.save();

  // Half ogive nose cap (for top-mounted probe/lander shells only)
  for (let dy = 0; dy < effNoseH; dy++) {
    const t = (dy + 1) / effNoseH;
    const rowHalfW = Math.max(1, Math.round(halfW * Math.pow(Math.sin(t * Math.PI * 0.5), 0.72)));
    const py = topY + dy;
    const xStart = side === 'left' ? -rowHalfW : 0;
    const xEnd = side === 'left' ? 0 : rowHalfW;
    for (let px = xStart; px <= xEnd; px++) {
      const isOuter = (side === 'left' && px === xStart) || (side === 'right' && px === xEnd) || dy === 0;
      const isInnerSeam = px === 0;
      if (isOuter) {
        ctx.fillStyle = OUTLINE_DARK;
      } else if (isInnerSeam) {
        ctx.fillStyle = '#2c3342';
      } else {
        const u = px / Math.max(1, rowHalfW);
        const lum = 0.78 - u * 0.34 - (1 - t) * 0.08;
        ctx.fillStyle = shadeRamp(shellRamp, lum, px, py);
      }
      ctx.fillRect(px, py, 1, 1);
    }
  }

  // Half cylindrical shell body
  const xStart = side === 'left' ? -halfW : 0;
  const xEnd = side === 'left' ? 0 : halfW;
  for (let py = bodyTopY; py < bodyTopY + bodyH; py++) {
    for (let px = xStart; px <= xEnd; px++) {
      const isOuter =
        (side === 'left' && px === xStart) ||
        (side === 'right' && px === xEnd) ||
        (effNoseH === 0 && py === bodyTopY) ||
        py === bodyTopY + bodyH - 1;
      const isInnerEdge = px === 0;
      const isInnerLip = side === 'left' ? px === -1 : px === 1;
      if (isOuter) {
        ctx.fillStyle = OUTLINE_DARK;
      } else if (isInnerEdge) {
        ctx.fillStyle = '#1d2432';
      } else if (isInnerLip) {
        ctx.fillStyle = (py - bodyTopY) % 5 === 2 ? '#e6b830' : '#4a5264';
      } else {
        const u = px / Math.max(1, halfW);
        const lum = 0.76 - u * 0.36;
        if (py >= stripeY1 && py < stripeY1 + 2) {
          ctx.fillStyle = shadeRamp(RAMPS.teal, lum, px, py);
        } else if (py === stripeY2) {
          ctx.fillStyle = shadeRamp(RAMPS.gold, lum + 0.05, px, py);
        } else {
          ctx.fillStyle = shadeRamp(shellRamp, lum, px, py);
        }
      }
      ctx.fillRect(px, py, 1, 1);
    }
  }

  ctx.restore();
}

/** Draw a sleek cylindrical aerodynamic shell around an inline rocket engine (interstage fairing or boat-tail cowling). */
function drawEngineAeroShell(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  engineH: number,
  topW: number,
  botW: number,
  isInterstage: boolean,
  inHangar: boolean,
  layer: 'back' | 'front'
): void {
  // Bottom cowling stops slightly above nozzle lip so exhaust flame blasts out cleanly
  const shellH = isInterstage ? engineH + 2 : Math.max(12, Math.round(engineH * 0.84));
  const y0 = Math.round(topY - 1);
  const shellRamp = RAMPS.cream;

  ctx.save();

  if (layer === 'back') {
    // Dark hollow cylinder cavity behind the engine (shown in Hangar cutaway so player can see engine inside)
    for (let dy = 0; dy < shellH; dy++) {
      const f = dy / Math.max(1, shellH - 1);
      const rw = Math.max(8, topW + (botW - topW) * f);
      const xL = Math.round(cx - rw * 0.5) + 2;
      const xR = Math.round(cx + rw * 0.5) - 2;
      ctx.fillStyle = '#161d2b';
      ctx.fillRect(xL, y0 + dy, Math.max(2, xR - xL + 1), 1);
    }
    ctx.restore();
    return;
  }

  // Front shell: solid aerodynamic cylinder in Flight (or bottom cowling), crisp cutaway walls in Hangar interstage!
  const cutaway = inHangar && isInterstage;
  const stripeRow = Math.max(3, shellH - 5);

  for (let dy = 0; dy < shellH; dy++) {
    const f = dy / Math.max(1, shellH - 1);
    const rw = Math.max(10, topW + (botW - topW) * f);
    const halfW = rw * 0.5;
    const xL = Math.round(cx - halfW);
    const xR = Math.round(cx + halfW);
    const py = y0 + dy;

    if (cutaway && dy >= 3 && dy < shellH - 3) {
      // Cutaway left & right shaded cylinder walls so engine bell remains visible inside in Hangar
      ctx.fillStyle = OUTLINE_DARK;
      ctx.fillRect(xL, py, 1, 1);
      ctx.fillStyle = shellRamp[4];
      ctx.fillRect(xL + 1, py, 1, 1);
      ctx.fillStyle = shellRamp[2];
      ctx.fillRect(xL + 2, py, 1, 1);

      ctx.fillStyle = shellRamp[2];
      ctx.fillRect(xR - 2, py, 1, 1);
      ctx.fillStyle = shellRamp[1];
      ctx.fillRect(xR - 1, py, 1, 1);
      ctx.fillStyle = OUTLINE_DARK;
      ctx.fillRect(xR, py, 1, 1);

      // Subtle aerodynamic shell glass sheen across cutaway opening
      ctx.fillStyle = 'rgba(220, 232, 244, 0.14)';
      ctx.fillRect(xL + 3, py, Math.max(1, xR - xL - 5), 1);
      ctx.fillStyle = 'rgba(255, 250, 235, 0.22)';
      ctx.fillRect(xL + 4, py, 2, 1);
      continue;
    }

    // Solid aerodynamic cylindrical wall (Flight interstage, Hangar rims, or bottom engine cowling)
    for (let px = xL; px <= xR; px++) {
      const isEdge = px === xL || px === xR || dy === 0 || dy === shellH - 1;
      if (isEdge) {
        ctx.fillStyle = OUTLINE_DARK;
      } else if (isInterstage && px === Math.round(cx)) {
        // Interstage vertical clamshell seam with pyro-bolt rivets
        ctx.fillStyle = dy % 5 === 2 ? '#e6b830' : '#4a4338';
      } else {
        const u = (px - cx) / Math.max(1, halfW);
        const lum = 0.74 - u * 0.36;
        if (dy === 1 || dy === shellH - 2) {
          ctx.fillStyle = shadeRamp(RAMPS.steel, lum, px, py);
        } else if (dy === stripeRow || dy === stripeRow + 1) {
          ctx.fillStyle = shadeRamp(isInterstage ? RAMPS.teal : RAMPS.navy, lum, px, py);
        } else if (dy === 3 && (Math.abs(px - cx) % 4 === 0)) {
          ctx.fillStyle = '#4a4338';
        } else {
          ctx.fillStyle = shadeRamp(shellRamp, lum, px, py);
        }
      }
      ctx.fillRect(px, py, 1, 1);
    }
  }

  // Bottom engine cowling: dark exhaust skirt lip at the lower rim
  if (!isInterstage) {
    const lipW = Math.max(8, Math.round(botW - 4));
    ctx.fillStyle = '#1b1f2a';
    ctx.fillRect(Math.round(cx - lipW * 0.5), y0 + shellH, lipW, 2);
  }

  ctx.restore();
}

/** Draw one half of a jettisoned cylindrical interstage engine shell peeling away during staging. */
function drawEngineShroudHalf(
  ctx: CanvasRenderingContext2D,
  side: 'left' | 'right',
  topW: number,
  botW: number,
  height: number
): void {
  const y0 = Math.round(-height * 0.5);
  const shellRamp = RAMPS.cream;
  const stripeRow = Math.max(3, height - 5);

  ctx.save();
  for (let dy = 0; dy < height; dy++) {
    const f = dy / Math.max(1, height - 1);
    const halfW = Math.max(5, Math.round((topW + (botW - topW) * f) * 0.5));
    const py = y0 + dy;
    const xStart = side === 'left' ? -halfW : 0;
    const xEnd = side === 'left' ? 0 : halfW;

    for (let px = xStart; px <= xEnd; px++) {
      const isOuter =
        (side === 'left' && px === xStart) ||
        (side === 'right' && px === xEnd) ||
        dy === 0 ||
        dy === height - 1;
      const isInnerEdge = px === 0;
      if (isOuter) {
        ctx.fillStyle = OUTLINE_DARK;
      } else if (isInnerEdge) {
        ctx.fillStyle = '#1d2432';
      } else {
        const u = px / Math.max(1, halfW);
        const lum = 0.74 - u * 0.36;
        if (dy === 1 || dy === height - 2) {
          ctx.fillStyle = shadeRamp(RAMPS.steel, lum, px, py);
        } else if (dy === stripeRow || dy === stripeRow + 1) {
          ctx.fillStyle = shadeRamp(RAMPS.teal, lum, px, py);
        } else {
          ctx.fillStyle = shadeRamp(shellRamp, lum, px, py);
        }
      }
      ctx.fillRect(px, py, 1, 1);
    }
  }
  ctx.restore();
}

/** Draw an entire assembled rocket (used identically in Hangar AND Flight!) */
export function drawRocketAssembly(
  ctx: CanvasRenderingContext2D,
  parts: Array<StackPartInstance | RuntimePart>,
  cx: number,
  topY: number,
  opts: {
    partUpgrades?: Record<string, UpgradeLevel>;
    mainFlame?: number;
    boosterFlame?: number;
    gimbal?: number;
    frame?: number;
    solarDeployed?: boolean;
    rcsTorque?: number;
    probeFairing?: 'none' | 'cutaway' | 'sealed';
    inHangar?: boolean;
  } = {}
): void {
  const frame = opts.frame ?? 0;
  const count = parts.length;
  const probeFairingMode = opts.probeFairing ?? 'none';
  const inHangar = Boolean(opts.inHangar);

  // Precompute vertical positions and contiguous probe fairing spans
  const partYs: number[] = [];
  let scanY = topY;
  for (let i = 0; i < count; i++) {
    partYs.push(scanY);
    const def = PART_MAP[parts[i].partId];
    if (def) scanY += def.height;
  }

  interface ProbeSpan {
    startIdx: number;
    endIdx: number;
    spanTopY: number;
    spanH: number;
    shellW: number;
    topW: number;
    belowW: number;
    isMidStack: boolean;
  }
  const probeSpans: ProbeSpan[] = [];
  const inProbeSpan = new Set<number>();

  if (probeFairingMode !== 'none') {
    let i = 0;
    while (i < count) {
      const def = PART_MAP[parts[i].partId];
      if (def && isPayloadShellPart(parts[i].partId)) {
        const startIdx = i;
        let maxProbeW = def.width;
        let spanH = 0;
        while (i < count && isPayloadShellPart(parts[i].partId)) {
          const pDef = PART_MAP[parts[i].partId]!;
          maxProbeW = Math.max(maxProbeW, pDef.width);
          spanH += pDef.height;
          inProbeSpan.add(i);
          i++;
        }
        const endIdx = i - 1;
        const isMidStack = startIdx > 0;
        let topW = maxProbeW + 6;
        for (let k = startIdx - 1; k >= 0; k--) {
          const nDef = PART_MAP[parts[k].partId];
          if (!nDef) continue;
          if (nDef.subtype === 'decoupler' || nDef.subtype === 'heatshield' || nDef.id === 'C11') continue;
          topW = nDef.width;
          break;
        }
        let belowW = maxProbeW + 6;
        for (let k = endIdx + 1; k < count; k++) {
          const nDef = PART_MAP[parts[k].partId];
          if (!nDef) continue;
          if (nDef.subtype === 'decoupler' || nDef.subtype === 'heatshield' || nDef.id === 'C11') continue;
          belowW = nDef.width;
          break;
        }
        const shellW = Math.max(
          20,
          maxProbeW + 6,
          isMidStack ? Math.min(Math.max(topW, belowW), maxProbeW + 10) : Math.min(belowW, maxProbeW + 10)
        );
        probeSpans.push({
          startIdx,
          endIdx,
          spanTopY: partYs[startIdx],
          spanH,
          shellW,
          topW,
          belowW,
          isMidStack,
        });
      } else {
        i++;
      }
    }
  }

  // Pass 0: Draw dark hollow cutaway shell cavities behind probes & landers in Hangar
  if (probeFairingMode === 'cutaway') {
    for (const sp of probeSpans) {
      drawProbeFairingShell(
        ctx,
        cx,
        sp.spanTopY,
        sp.spanH,
        sp.shellW,
        sp.belowW,
        'cutaway',
        'back',
        sp.isMidStack,
        sp.topW
      );
    }
  }

  for (let pIdx = 0; pIdx < count; pIdx++) {
    const part = parts[pIdx];
    const def = PART_MAP[part.partId];
    if (!def) continue;
    const curY = partYs[pIdx];

    // While sealed in flight, probes are completely concealed inside the cylindrical shell!
    if (probeFairingMode === 'sealed' && inProbeSpan.has(pIdx)) {
      continue;
    }

    const isRuntime = 'on' in part;
    const flame =
      isRuntime && part.on
        ? def.propellant === 'solid'
          ? opts.boosterFlame ?? 0
          : opts.mainFlame ?? 0
        : 0;
    const upLv = opts.partUpgrades?.[part.partId] ?? 0;

    // Draw radials attached to this host part
    for (const rd of part.radials) {
      if ('jettisoned' in rd && rd.jettisoned) continue;
      const rDef = PART_MAP[rd.partId];
      if (!rDef) continue;
      const sideSign = rd.side === 'right' ? 1 : -1;
      const attachY = curY + rd.offsetY * def.height - rDef.height * 0.5;
      const rx =
        rDef.subtype === 'fin'
          ? cx + sideSign * (def.width * 0.5)
          : cx + sideSign * (def.width * 0.5 + rDef.width * 0.5 + 1);
      const rFlame = 'on' in rd && rd.on ? opts.boosterFlame ?? opts.mainFlame ?? 0 : 0;
      drawPartSprite(ctx, rd.partId, rx, attachY, {
        variant: rd.variant,
        upgradeLv: opts.partUpgrades?.[rd.partId] ?? 0,
        flame: rFlame,
        side: rd.side,
        frame,
        solarDeployed: opts.solarDeployed,
      });
    }

    const rcsPos: 'top' | 'bottom' | 'both' | undefined =
      count === 1 ? 'both' : pIdx === 0 ? 'top' : pIdx === count - 1 ? 'bottom' : undefined;

    // Auto-fit inline rings/adapters (decouplers, heat shields, docking collars) flush to neighboring stages!
    let widthOverride: number | undefined;
    let topWidthOverride: number | undefined;
    const isAdapterRing =
      def.subtype === 'decoupler' || def.subtype === 'heatshield' || def.id === 'C11';
    if (isAdapterRing) {
      const findNeighborWidth = (dir: -1 | 1): number | null => {
        for (let k = pIdx + dir; k >= 0 && k < count; k += dir) {
          const nDef = PART_MAP[parts[k].partId];
          if (!nDef) continue;
          if (nDef.subtype === 'decoupler' || nDef.subtype === 'heatshield' || nDef.id === 'C11') {
            continue;
          }
          // If the neighbor above is a probe inside a cylindrical fairing, match the fairing width!
          if (probeFairingMode !== 'none' && inProbeSpan.has(k)) {
            const matchSpan = probeSpans.find((s) => k >= s.startIdx && k <= s.endIdx);
            if (matchSpan) return matchSpan.shellW;
          }
          return nDef.width;
        }
        return null;
      };
      const aboveW = findNeighborWidth(-1);
      const belowW = findNeighborWidth(1);
      if (def.subtype === 'heatshield') {
        widthOverride = aboveW ?? belowW ?? def.width;
      } else if (def.subtype === 'decoupler') {
        topWidthOverride = aboveW ?? belowW ?? def.width;
        widthOverride = belowW ?? aboveW ?? def.width;
      } else if (def.id === 'C11') {
        const refW = aboveW ?? belowW ?? def.width;
        widthOverride = Math.max(12, Math.min(refW, def.width));
      }
    }

    const hasActiveEngineShroud =
      def.category === 'engine' &&
      !def.radialOnly &&
      Boolean(part.engineShroud) &&
      !('shroudJettisoned' in part && part.shroudJettisoned);
    const isInterstageEngine = hasActiveEngineShroud && pIdx < count - 1;

    let shroudTopW = def.width + 2;
    let shroudBotW = def.width + 2;
    if (hasActiveEngineShroud) {
      let aboveW: number | null = null;
      for (let k = pIdx - 1; k >= 0; k--) {
        const nDef = PART_MAP[parts[k].partId];
        if (!nDef) continue;
        if (nDef.subtype === 'decoupler' || nDef.subtype === 'heatshield' || nDef.id === 'C11') continue;
        aboveW = nDef.width;
        break;
      }
      let belowW: number | null = null;
      for (let k = pIdx + 1; k < count; k++) {
        const nDef = PART_MAP[parts[k].partId];
        if (!nDef) continue;
        if (nDef.subtype === 'decoupler' || nDef.subtype === 'heatshield' || nDef.id === 'C11') continue;
        belowW = nDef.width;
        break;
      }
      shroudTopW = Math.max(def.width + 2, aboveW ?? def.width + 2);
      shroudBotW = isInterstageEngine
        ? Math.max(def.width + 2, belowW ?? shroudTopW)
        : Math.max(def.width + 2, shroudTopW - 2);
    }

    if (hasActiveEngineShroud && inHangar && isInterstageEngine) {
      drawEngineAeroShell(ctx, cx, curY, def.height, shroudTopW, shroudBotW, true, true, 'back');
    }

    // In Flight, a sealed interstage engine shell completely encloses the upper-stage engine bell until staging!
    const hideEngineInsideInterstage = hasActiveEngineShroud && isInterstageEngine && !inHangar;
    if (!hideEngineInsideInterstage) {
      drawPartSprite(ctx, part.partId, cx, curY, {
        variant: part.variant,
        upgradeLv: upLv,
        flame,
        gimbal: flame > 0.05 ? opts.gimbal : 0,
        frame,
        solarDeployed: opts.solarDeployed,
        rcsTorque: rcsPos ? opts.rcsTorque : 0,
        rcsPos,
        widthOverride,
        topWidthOverride,
      });
    }

    if (hasActiveEngineShroud) {
      drawEngineAeroShell(
        ctx,
        cx,
        curY,
        def.height,
        shroudTopW,
        shroudBotW,
        isInterstageEngine,
        inHangar,
        'front'
      );
    }
  }

  // Pass 2: Draw cylindrical fairing foreground (cutaway walls + cap/collar in Hangar, or solid sealed shell in Flight)
  if (probeFairingMode !== 'none') {
    for (const sp of probeSpans) {
      drawProbeFairingShell(
        ctx,
        cx,
        sp.spanTopY,
        sp.spanH,
        sp.shellW,
        sp.belowW,
        probeFairingMode,
        'front',
        sp.isMidStack,
        sp.topW
      );
    }
  }
}

// ============================================================================
// RICH 16-BIT VAB HANGAR INTERIOR (Riveted steel walls, high windows with
// Bayer-dithered light shafts, overhead yellow bridge crane, scaffolding,
// corkboard, tool cart, wall clock, hazard concrete floor)
// ============================================================================

export interface HangarStackHitbox {
  kind: 'stack';
  uid: string;
  partId: string;
  index: number;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

export interface HangarRadialHitbox {
  kind: 'radial';
  uid: string;
  hostUid: string;
  hostIndex: number;
  partId: string;
  side: 'left' | 'right';
  offsetY: number;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

export type HangarHitResult = HangarStackHitbox | HangarRadialHitbox;

export interface HangarSnapTarget {
  mode: 'stack' | 'radial' | 'internal' | 'shroud';
  insertIndex?: number;
  snapX: number;
  snapY: number;
  nodeY: number;
  hostUid?: string;
  hostIndex?: number;
  side?: 'left' | 'right';
  offsetY?: number;
  mirrorX?: number;
  hostLeftX?: number;
  hostRightX?: number;
  hostTopY?: number;
  hostBottomY?: number;
  slotsUsed?: number;
  slotsMax?: number;
}

export interface HangarDragOverlay {
  partId: string;
  variant: PartVariant;
  upgradeLv: UpgradeLevel;
  cursorX: number;
  cursorY: number;
  isInsideBay: boolean;
  fromExisting: boolean;
  symmetry: 1 | 2;
  snap: HangarSnapTarget | null;
  canStack: boolean;
  canRadial: boolean;
  canInternal: boolean;
  canShroud?: boolean;
  atStackLimit: boolean;
}

export interface HangarLayoutMetrics {
  padY: number;
  rCx: number;
  totalH: number;
  scale: number;
  topY: number;
  stackBoxes: HangarStackHitbox[];
  radialBoxes: HangarRadialHitbox[];
  stackNodeYs: number[];
}

export function computeHangarLayout(
  w: number,
  h: number,
  stack: StackPartInstance[]
): HangarLayoutMetrics {
  const padY = Math.round(h * 0.87);
  const rCx = Math.round(w * 0.5);
  const totalH = Math.max(24, stackHeight(stack));
  const maxAvail = Math.max(120, padY - 46);
  const scale = Math.min(2.15, Math.max(0.55, maxAvail / Math.max(90, totalH)));
  const topY = padY - 5 - totalH * scale;

  const stackBoxes: HangarStackHitbox[] = [];
  const radialBoxes: HangarRadialHitbox[] = [];
  const stackNodeYs: number[] = [];

  let curY = 0;
  stackNodeYs.push(topY);

  for (let i = 0; i < stack.length; i++) {
    const part = stack[i];
    const def = PART_MAP[part.partId];
    if (!def) continue;

    const bw = def.width * scale;
    const bh = def.height * scale;
    const bx = rCx - bw * 0.5;
    const by = topY + curY * scale;

    stackBoxes.push({
      kind: 'stack',
      uid: part.uid,
      partId: part.partId,
      index: i,
      x: bx,
      y: by,
      w: bw,
      h: bh,
      cx: rCx,
      cy: by + bh * 0.5,
    });

    for (const rd of part.radials) {
      const rDef = PART_MAP[rd.partId];
      if (!rDef) continue;
      const sideSign = rd.side === 'right' ? 1 : -1;
      const attachYLocal = curY + rd.offsetY * def.height - rDef.height * 0.5;
      const rxLocal =
        rDef.subtype === 'fin'
          ? sideSign * (def.width * 0.5)
          : sideSign * (def.width * 0.5 + rDef.width * 0.5 + 1);
      const rw = rDef.width * scale;
      const rh = rDef.height * scale;
      const rCxCanvas = rCx + rxLocal * scale;
      const rx = rCxCanvas - rw * 0.5;
      const ry = topY + attachYLocal * scale;

      radialBoxes.push({
        kind: 'radial',
        uid: rd.uid,
        hostUid: part.uid,
        hostIndex: i,
        partId: rd.partId,
        side: rd.side,
        offsetY: rd.offsetY,
        x: rx,
        y: ry,
        w: rw,
        h: rh,
        cx: rCxCanvas,
        cy: ry + rh * 0.5,
      });
    }

    curY += def.height;
    stackNodeYs.push(topY + curY * scale);
  }

  return { padY, rCx, totalH, scale, topY, stackBoxes, radialBoxes, stackNodeYs };
}

export function hitTestHangar(
  layout: HangarLayoutMetrics,
  px: number,
  py: number
): HangarHitResult | null {
  // Check radial parts first so fins/boosters/antennas on hull sides are easy to grab
  const padR = 4;
  for (let i = layout.radialBoxes.length - 1; i >= 0; i--) {
    const rb = layout.radialBoxes[i];
    if (
      px >= rb.x - padR &&
      px <= rb.x + rb.w + padR &&
      py >= rb.y - padR &&
      py <= rb.y + rb.h + padR
    ) {
      return rb;
    }
  }

  // Then check main stack parts
  const padS = 4;
  for (let i = 0; i < layout.stackBoxes.length; i++) {
    const sb = layout.stackBoxes[i];
    if (
      px >= sb.x - padS &&
      px <= sb.x + sb.w + padS &&
      py >= sb.y - 2 &&
      py <= sb.y + sb.h + 2
    ) {
      return sb;
    }
  }
  return null;
}

export function findBestHangarSnap(
  layout: HangarLayoutMetrics,
  stack: StackPartInstance[],
  partId: string,
  cursorX: number,
  cursorY: number,
  atStackLimit: boolean
): HangarSnapTarget | null {
  const def = PART_MAP[partId];
  if (!def) return null;

  const canInternal = canInstallInCapsule(partId);
  const canStack = def.canStack && !def.radialOnly;
  const canRadial = Boolean(def.canRadial || def.radialOnly);

  // Empty pad: allow dropping any stackable part onto the root crawler pedestal node
  if (stack.length === 0) {
    if (!canStack || atStackLimit) return null;
    const rootNodeY = layout.padY - 5;
    const dx = Math.abs(cursorX - layout.rCx);
    const dy = Math.abs(cursorY - (rootNodeY - def.height * layout.scale * 0.5));
    if (dx <= 130 && dy <= 160) {
      return {
        mode: 'stack',
        insertIndex: 0,
        snapX: layout.rCx,
        snapY: rootNodeY - def.height * layout.scale,
        nodeY: rootNodeY,
      };
    }
    return null;
  }

  // Evaluate closest stack attachment node (top, between any two parts, or bottom)
  let bestStack: { dist: number; target: HangarSnapTarget } | null = null;
  if (canStack && !atStackLimit) {
    const dxCenter = Math.abs(cursorX - layout.rCx);
    const maxStackDx = canRadial ? 28 : 115;
    if (dxCenter <= maxStackDx) {
      for (let idx = 0; idx < layout.stackNodeYs.length; idx++) {
        const nodeY = layout.stackNodeYs[idx];
        const ghostH = def.height * layout.scale;
        // Aim cursor slightly above top node or below bottom node naturally
        const targetCenterY =
          idx === 0
            ? nodeY - ghostH * 0.45
            : idx === layout.stackNodeYs.length - 1
            ? nodeY + ghostH * 0.35
            : nodeY;
        const dy = Math.abs(cursorY - targetCenterY);
        const dist = Math.hypot(dxCenter * 0.65, dy);
        const maxDist = canRadial ? 52 : 120;
        if (dist <= maxDist && (!bestStack || dist < bestStack.dist)) {
          let snapY = nodeY - ghostH * 0.5;
          if (idx === 0) {
            snapY = Math.max(12, nodeY - ghostH);
          } else if (idx === layout.stackNodeYs.length - 1) {
            snapY = Math.min(layout.padY - ghostH * 0.4, nodeY);
          }
          bestStack = {
            dist,
            target: {
              mode: 'stack',
              insertIndex: idx,
              snapX: layout.rCx,
              snapY,
              nodeY,
            },
          };
        }
      }
    }
  }

  // Evaluate radial surface attachment along the left/right flanks of any stack part
  let bestRadial: { dist: number; target: HangarSnapTarget } | null = null;
  if (canRadial && layout.stackBoxes.length > 0) {
    const side: 'left' | 'right' = cursorX >= layout.rCx ? 'right' : 'left';
    const sideSign = side === 'right' ? 1 : -1;

    for (const sb of layout.stackBoxes) {
      const hostDef = PART_MAP[sb.partId];
      if (!hostDef) continue;
      // Clamped vertical position along this host part (allows full KSP vertical positioning!)
      const rawOffsetY = (cursorY - sb.y) / Math.max(1, sb.h);
      const offsetY = Math.max(0.06, Math.min(0.94, rawOffsetY));
      const attachCenterY = sb.y + offsetY * sb.h;

      const rxLocal =
        def.subtype === 'fin'
          ? sideSign * (hostDef.width * 0.5)
          : sideSign * (hostDef.width * 0.5 + def.width * 0.5 + 1);
      const snapX = layout.rCx + rxLocal * layout.scale;
      const mirrorX = layout.rCx - rxLocal * layout.scale;
      const snapY = attachCenterY - def.height * 0.5 * layout.scale;

      // Distance from cursor to this radial mount point
      const dx = Math.abs(cursorX - snapX);
      const dyOut =
        cursorY < sb.y ? sb.y - cursorY : cursorY > sb.y + sb.h ? cursorY - (sb.y + sb.h) : 0;
      const dist = Math.hypot(dx, dyOut * 1.6);

      // For dual-mode parts, require cursor to be clearly toward the flank (outside core center)
      const minFlankOffset = canStack ? sb.w * 0.36 : 0;
      const maxRadialDx = 96;
      if (
        Math.abs(cursorX - layout.rCx) >= minFlankOffset &&
        dx <= maxRadialDx &&
        dyOut <= 34 &&
        (!bestRadial || dist < bestRadial.dist)
      ) {
        bestRadial = {
          dist,
          target: {
            mode: 'radial',
            hostUid: sb.uid,
            hostIndex: sb.index,
            side,
            offsetY,
            snapX,
            snapY,
            nodeY: attachCenterY,
            mirrorX,
            hostLeftX: sb.x,
            hostRightX: sb.x + sb.w,
            hostTopY: sb.y,
            hostBottomY: sb.y + sb.h,
          },
        };
      }
    }
  }

  // Evaluate internal avionics/equipment bay inside any capsule or probe on the rocket!
  let bestInternal: { dist: number; target: HangarSnapTarget } | null = null;
  if (canInternal && layout.stackBoxes.length > 0) {
    for (const sb of layout.stackBoxes) {
      if (sb.partId === partId) continue; // Don't drop a part inside an identical part
      const maxSlots = getInternalBaySlots(sb.partId);
      if (maxSlots <= 0) continue;
      const hostItem = stack[sb.index];
      const usedSlots = hostItem?.internals?.length ?? 0;
      const dx = Math.abs(cursorX - sb.cx);
      const dy = Math.abs(cursorY - sb.cy);
      // Dual-mode parts (Pioneer Pod / Parachute) snap internally when directly over the Nosecone/Capsule bay,
      // while hovering above/below snaps cleanly to stack nodes!
      const maxDx = canStack ? sb.w * 0.5 + 12 : sb.w * 0.5 + 48;
      const maxDy = canStack ? sb.h * 0.46 + 6 : sb.h * 0.5 + 40;
      if (dx <= maxDx && dy <= maxDy) {
        const dist = Math.hypot(dx, dy);
        if (!bestInternal || dist < bestInternal.dist) {
          bestInternal = {
            dist,
            target: {
              mode: 'internal',
              hostUid: sb.uid,
              hostIndex: sb.index,
              snapX: sb.cx,
              snapY: sb.cy,
              nodeY: sb.cy,
              hostLeftX: sb.x,
              hostRightX: sb.x + sb.w,
              hostTopY: sb.y,
              hostBottomY: sb.y + sb.h,
              slotsUsed: usedSlots,
              slotsMax: maxSlots,
            },
          };
        }
      }
    }
  }

  // Evaluate cylindrical engine aero shell attachment onto any inline rocket engine!
  let bestShroud: { dist: number; target: HangarSnapTarget } | null = null;
  if (isEngineShroudPart(partId) && layout.stackBoxes.length > 0) {
    for (const sb of layout.stackBoxes) {
      const hostDef = PART_MAP[sb.partId];
      if (!hostDef || hostDef.category !== 'engine' || hostDef.radialOnly) continue;
      const dx = Math.abs(cursorX - sb.cx);
      const dy = Math.abs(cursorY - sb.cy);
      const maxDx = sb.w * 0.5 + 52;
      const maxDy = sb.h * 0.5 + 42;
      if (dx <= maxDx && dy <= maxDy) {
        const dist = Math.hypot(dx, dy);
        if (!bestShroud || dist < bestShroud.dist) {
          bestShroud = {
            dist,
            target: {
              mode: 'shroud',
              hostUid: sb.uid,
              hostIndex: sb.index,
              snapX: sb.cx,
              snapY: sb.cy,
              nodeY: sb.cy,
              hostLeftX: sb.x,
              hostRightX: sb.x + sb.w,
              hostTopY: sb.y,
              hostBottomY: sb.y + sb.h,
            },
          };
        }
      }
    }
  }

  if (bestShroud) {
    return bestShroud.target;
  }
  if (bestInternal) {
    return bestInternal.target;
  }
  if (bestStack && bestRadial) {
    return bestRadial.dist < bestStack.dist ? bestRadial.target : bestStack.target;
  }
  return bestStack?.target ?? bestRadial?.target ?? null;
}

export function drawHangarScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  stack: StackPartInstance[],
  analysis: VehicleAnalysis,
  partUpgrades: Record<string, UpgradeLevel>,
  showMarkers: boolean,
  frame: number,
  interactive?: {
    selectedStackUid?: string | null;
    hoveredHit?: HangarHitResult | null;
    drag?: HangarDragOverlay | null;
  }
): HangarLayoutMetrics {
  ctx.imageSmoothingEnabled = false;
  const layout = computeHangarLayout(w, h, stack);
  const { padY, rCx, totalH, scale, topY } = layout;

  // 1. Ribbed 16-bit steel VAB wall panels with top-left ambient gradient
  ctx.fillStyle = '#121830';
  ctx.fillRect(0, 0, w, padY);

  // Structural vertical steel wall columns + horizontal girder seams
  const colStep = 44;
  for (let x = 0; x < w; x += colStep) {
    ctx.fillStyle = '#1a2342';
    ctx.fillRect(x, 26, 6, padY - 26);
    ctx.fillStyle = '#26345e';
    ctx.fillRect(x, 26, 2, padY - 26);
    ctx.fillStyle = '#0c1020';
    ctx.fillRect(x + 6, 26, 1, padY - 26);
  }
  for (let y = 52; y < padY; y += 44) {
    ctx.fillStyle = '#0b0f20';
    ctx.fillRect(0, y, w, 1);
    ctx.fillStyle = '#202c52';
    ctx.fillRect(0, y + 1, w, 1);
  }

  // Lower warm brick wainscot band along left/back wall
  const brickY = padY - 46;
  ctx.fillStyle = '#2e1d26';
  ctx.fillRect(0, brickY, w, 46);
  ctx.fillStyle = '#3f2832';
  for (let by = brickY + 2; by < padY; by += 8) {
    const off = ((by - brickY) / 8) % 2 === 0 ? 0 : 8;
    for (let bx = off; bx < w; bx += 16) {
      ctx.fillRect(bx, by, 13, 5);
    }
  }
  ctx.fillStyle = '#52628c';
  ctx.fillRect(0, brickY - 3, w, 3);

  // 2. High Clerestory Windows on Left Wall + Diagonal Dithered Daylight Shafts
  for (let i = 0; i < 3; i++) {
    const wx = 18 + i * 54;
    const wy = 34;
    ctx.fillStyle = '#090c18';
    ctx.fillRect(wx - 2, wy - 2, 34, 42);
    ctx.fillStyle = '#74b8ec';
    ctx.fillRect(wx, wy, 30, 38);
    ctx.fillStyle = '#c4ecff';
    ctx.fillRect(wx, wy, 30, 14);
    ctx.fillStyle = '#243050';
    ctx.fillRect(wx + 14, wy, 2, 38);
    ctx.fillRect(wx, wy + 18, 30, 2);

    ctx.save();
    ctx.fillStyle = 'rgba(180, 232, 255, 0.055)';
    ctx.beginPath();
    ctx.moveTo(wx, wy + 38);
    ctx.lineTo(wx + 30, wy + 38);
    ctx.lineTo(wx + 115, padY);
    ctx.lineTo(wx + 55, padY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 3. Overhead Industrial Yellow Bridge Crane (with pulley trolley & cables)
  ctx.fillStyle = '#090c18';
  ctx.fillRect(0, 10, w, 18);
  ctx.fillStyle = '#b86c16';
  ctx.fillRect(0, 12, w, 14);
  ctx.fillStyle = '#ffd038';
  ctx.fillRect(0, 12, w, 5);
  ctx.fillStyle = '#161a28';
  for (let cx = 6; cx < w; cx += 22) {
    ctx.fillRect(cx, 18, 10, 6);
  }
  const trolleyX = Math.round(w * 0.28 + Math.sin(frame * 0.008) * 10);
  ctx.fillStyle = '#090c18';
  ctx.fillRect(trolleyX - 16, 8, 32, 24);
  ctx.fillStyle = '#455474';
  ctx.fillRect(trolleyX - 14, 10, 28, 20);
  ctx.fillStyle = '#9eb4d4';
  ctx.fillRect(trolleyX - 14, 10, 10, 20);
  ctx.fillStyle = '#9eb4d4';
  ctx.fillRect(trolleyX - 3, 32, 1, 34);
  ctx.fillRect(trolleyX + 3, 32, 1, 34);
  ctx.fillStyle = '#ffd038';
  ctx.fillRect(trolleyX - 5, 64, 11, 8);
  ctx.fillStyle = '#161a28';
  ctx.fillRect(trolleyX - 3, 66, 7, 2);
  ctx.fillStyle = '#dce8f8';
  ctx.fillRect(trolleyX - 1, 72, 3, 6);

  // 4. Right-Side Multi-Level Steel Access Gantry & Catwalks
  const gantryX = Math.round(w * 0.77);
  ctx.fillStyle = '#090c18';
  ctx.fillRect(gantryX - 2, 26, 30, padY - 26);
  ctx.fillStyle = '#2a344c';
  ctx.fillRect(gantryX, 26, 26, padY - 26);
  ctx.fillStyle = '#455474';
  ctx.fillRect(gantryX, 26, 5, padY - 26);
  ctx.strokeStyle = '#6d82a8';
  ctx.lineWidth = 1;
  for (let ty = 30; ty < padY - 18; ty += 22) {
    ctx.beginPath();
    ctx.moveTo(gantryX + 2, ty);
    ctx.lineTo(gantryX + 24, ty + 22);
    ctx.moveTo(gantryX + 24, ty);
    ctx.lineTo(gantryX + 2, ty + 22);
    ctx.stroke();
  }
  for (const frac of [0.3, 0.54, 0.76]) {
    const py = Math.round(padY * frac);
    ctx.fillStyle = '#090c18';
    ctx.fillRect(gantryX - 42, py, 44, 6);
    ctx.fillStyle = '#6d82a8';
    ctx.fillRect(gantryX - 41, py + 1, 42, 3);
    ctx.fillStyle = '#ffd038';
    ctx.fillRect(gantryX - 41, py - 6, 1, 7);
    ctx.fillRect(gantryX - 22, py - 6, 1, 7);
    ctx.fillRect(gantryX - 41, py - 6, 40, 1);
  }

  // 5. VAB Props: Keibein Wall Banner, Engineering Corkboard, Wall Clock & Red Tool Cart
  const banX = Math.round(w * 0.86);
  if (banX + 34 < w) {
    ctx.fillStyle = '#090c18';
    ctx.fillRect(banX - 1, 36, 30, 52);
    ctx.fillStyle = '#1c7c78';
    ctx.fillRect(banX, 37, 28, 48);
    ctx.fillStyle = '#28b49c';
    ctx.fillRect(banX, 37, 10, 48);
    ctx.fillStyle = '#ffd038';
    ctx.fillRect(banX + 8, 52, 12, 12);
    ctx.fillStyle = '#121834';
    ctx.fillRect(banX + 12, 56, 4, 4);
  }
  const cbX = 16;
  const cbY = padY - 82;
  ctx.fillStyle = '#090c18';
  ctx.fillRect(cbX - 1, cbY - 1, 56, 34);
  ctx.fillStyle = '#866c54';
  ctx.fillRect(cbX, cbY, 54, 32);
  ctx.fillStyle = '#b89c78';
  ctx.fillRect(cbX + 2, cbY + 2, 50, 28);
  ctx.fillStyle = '#26469c';
  ctx.fillRect(cbX + 5, cbY + 5, 18, 14);
  ctx.fillStyle = '#c4ecff';
  ctx.fillRect(cbX + 8, cbY + 8, 12, 2);
  ctx.fillRect(cbX + 8, cbY + 12, 8, 2);
  ctx.fillStyle = '#fff5dc';
  ctx.fillRect(cbX + 27, cbY + 6, 16, 18);
  ctx.fillStyle = '#dc4c38';
  ctx.fillRect(cbX + 34, cbY + 5, 2, 2);
  ctx.fillStyle = '#090c18';
  ctx.fillRect(cbX + 18, cbY - 22, 16, 16);
  ctx.fillStyle = '#fff5dc';
  ctx.fillRect(cbX + 20, cbY - 20, 12, 12);
  ctx.fillStyle = '#161a28';
  ctx.fillRect(cbX + 25, cbY - 18, 2, 5);
  ctx.fillRect(cbX + 25, cbY - 14, 5, 2);

  const cartX = 28;
  ctx.fillStyle = '#090c18';
  ctx.fillRect(cartX - 1, padY - 22, 28, 20);
  ctx.fillStyle = '#a82c2c';
  ctx.fillRect(cartX, padY - 21, 26, 18);
  ctx.fillStyle = '#dc4c38';
  ctx.fillRect(cartX, padY - 21, 10, 18);
  ctx.fillStyle = '#dce8f8';
  ctx.fillRect(cartX + 4, padY - 17, 18, 2);
  ctx.fillRect(cartX + 4, padY - 11, 18, 2);
  ctx.fillStyle = '#161a28';
  ctx.fillRect(cartX + 3, padY - 3, 5, 4);
  ctx.fillRect(cartX + 18, padY - 3, 5, 4);

  // 6. Concrete Assembly Floor + Yellow-Black Hazard Stripe + Mobile Crawler Table
  ctx.fillStyle = '#262834';
  ctx.fillRect(0, padY, w, h - padY);
  ctx.fillStyle = '#404456';
  ctx.fillRect(0, padY, w, 6);
  ctx.fillStyle = '#ffd038';
  for (let hx = 0; hx < w; hx += 16) {
    ctx.fillRect(hx, padY, 8, 4);
  }
  ctx.fillStyle = '#090c18';
  ctx.fillRect(rCx - 54, padY - 6, 108, 12);
  ctx.fillStyle = '#60667a';
  ctx.fillRect(rCx - 52, padY - 5, 104, 10);
  ctx.fillStyle = '#a8aec0';
  ctx.fillRect(rCx - 52, padY - 5, 40, 4);
  ctx.fillStyle = '#161a28';
  ctx.fillRect(rCx - 16, padY - 3, 32, 6);

  // 7. BIG Detailed Assembled Rocket (or Empty Experiment Pad Blueprint Callout)
  const drag = interactive?.drag ?? null;
  if (stack.length === 0 && !drag) {
    ctx.save();
    ctx.strokeStyle = 'rgba(88, 228, 190, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(rCx, 46);
    ctx.lineTo(rCx, padY - 12);
    ctx.stroke();
    ctx.setLineDash([]);

    const boxW = Math.min(w - 28, 212);
    const boxH = 44;
    const bx = Math.round(rCx - boxW / 2);
    const by = Math.round(padY * 0.44);
    ctx.fillStyle = 'rgba(10, 16, 36, 0.88)';
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.strokeStyle = '#ffd038';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx + 0.5, by + 0.5, boxW - 1, boxH - 1);
    ctx.font = 'bold 9px "JetBrains Mono", monospace';
    ctx.fillStyle = '#ffd038';
    ctx.textAlign = 'center';
    ctx.fillText('EMPTY LAUNCH BAY — EXPERIMENT!', rCx, by + 16);
    ctx.font = '8px "JetBrains Mono", monospace';
    ctx.fillStyle = '#9cf0ff';
    ctx.fillText('DRAG NOSECONE, TANK & ENGINE HERE', rCx, by + 29);
    ctx.fillStyle = '#b4c4ec';
    ctx.fillText('STOW BATTERY & COMPUTER IN NOSECONE', rCx, by + 39);
    ctx.restore();
  } else {
    ctx.save();
    ctx.translate(rCx, topY);
    ctx.scale(scale, scale);
    drawRocketAssembly(ctx, stack, 0, 0, {
      partUpgrades,
      frame,
      probeFairing: 'cutaway',
      inHangar: true,
    });
    ctx.restore();
  }

  // 8. Selected Part Gold Corner Brackets & Hover Outline (when idle)
  if (!drag && interactive?.selectedStackUid) {
    const selBox = layout.stackBoxes.find((b) => b.uid === interactive.selectedStackUid);
    if (selBox) {
      const x1 = Math.round(selBox.x) - 3;
      const y1 = Math.round(selBox.y) - 2;
      const x2 = Math.round(selBox.x + selBox.w) + 3;
      const y2 = Math.round(selBox.y + selBox.h) + 2;
      const arm = Math.min(8, Math.max(4, Math.round(selBox.h * 0.25)));
      ctx.fillStyle = '#ffd038';
      // Top-left
      ctx.fillRect(x1, y1, arm, 2);
      ctx.fillRect(x1, y1, 2, arm);
      // Top-right
      ctx.fillRect(x2 - arm, y1, arm, 2);
      ctx.fillRect(x2 - 2, y1, 2, arm);
      // Bottom-left
      ctx.fillRect(x1, y2 - 2, arm, 2);
      ctx.fillRect(x1, y2 - arm, 2, arm);
      // Bottom-right
      ctx.fillRect(x2 - arm, y2 - 2, arm, 2);
      ctx.fillRect(x2 - 2, y2 - arm, 2, arm);
    }
  }

  if (!drag && interactive?.hoveredHit) {
    const hb = interactive.hoveredHit;
    ctx.save();
    ctx.strokeStyle = hb.kind === 'radial' ? '#58e4be' : '#9cf0ff';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(
      Math.round(hb.x) - 1.5,
      Math.round(hb.y) - 1.5,
      Math.round(hb.w) + 3,
      Math.round(hb.h) + 3
    );
    ctx.restore();
  }

  // 9. KSP-Style Interactive Snap Nodes & Live Part Ghost Overlay during Drag!
  if (drag) {
    const pulse = 0.72 + Math.sin(frame * 0.22) * 0.28;
    const def = PART_MAP[drag.partId];

    // Draw all available stack attachment nodes (KSP glowing green orbs/diamonds)
    if (drag.canStack && !drag.atStackLimit) {
      if (stack.length === 0) {
        const ny = padY - 5;
        ctx.save();
        ctx.strokeStyle = `rgba(72, 240, 144, ${0.5 + pulse * 0.5})`;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(rCx, 36);
        ctx.lineTo(rCx, ny);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#090c18';
        ctx.beginPath();
        ctx.arc(rCx, ny, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#48f090';
        ctx.beginPath();
        ctx.arc(rCx, ny, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e8fff2';
        ctx.fillRect(rCx - 2, ny - 2, 4, 4);
        ctx.restore();
      } else {
        for (let idx = 0; idx < layout.stackNodeYs.length; idx++) {
          const ny = layout.stackNodeYs[idx];
          const isActive = drag.snap?.mode === 'stack' && drag.snap.insertIndex === idx;
          const rad = isActive ? 6.5 : 4;
          ctx.save();
          if (isActive) {
            ctx.strokeStyle = 'rgba(72, 240, 144, 0.9)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(rCx - 34, ny);
            ctx.lineTo(rCx + 34, ny);
            ctx.stroke();
          }
          ctx.fillStyle = '#090c18';
          ctx.beginPath();
          ctx.arc(rCx, ny, rad + 1.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = isActive ? '#58ff9c' : `rgba(72, 240, 144, ${0.55 + pulse * 0.35})`;
          ctx.beginPath();
          ctx.arc(rCx, ny, rad, 0, Math.PI * 2);
          ctx.fill();
          if (isActive) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(rCx - 2, ny - 2, 4, 4);
          }
          ctx.restore();
        }
      }
    }

    // Draw radial surface-mount rail guides when snapped radially
    if (drag.snap?.mode === 'radial' && drag.snap.hostTopY !== undefined && drag.snap.hostBottomY !== undefined) {
      const drawRail = (edgeX: number, yTop: number, yBot: number, pinY: number) => {
        ctx.save();
        ctx.strokeStyle = 'rgba(88, 228, 190, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(edgeX, yTop + 2);
        ctx.lineTo(edgeX, yBot - 2);
        ctx.stroke();
        ctx.fillStyle = '#090c18';
        ctx.fillRect(edgeX - 4, pinY - 4, 8, 8);
        ctx.fillStyle = '#58ff9c';
        ctx.fillRect(edgeX - 2.5, pinY - 2.5, 5, 5);
        ctx.restore();
      };
      const pinY = drag.snap.nodeY;
      if (drag.snap.side === 'right' || drag.symmetry === 2) {
        drawRail(drag.snap.hostRightX ?? rCx + 10, drag.snap.hostTopY, drag.snap.hostBottomY, pinY);
      }
      if (drag.snap.side === 'left' || drag.symmetry === 2) {
        drawRail(drag.snap.hostLeftX ?? rCx - 10, drag.snap.hostTopY, drag.snap.hostBottomY, pinY);
      }
    }

    // Highlight every capsule/probe internal bay when dragging an internal support part!
    if (drag.canInternal) {
      for (const sb of layout.stackBoxes) {
        const maxSlots = getInternalBaySlots(sb.partId);
        if (maxSlots <= 0) continue;
        const used = stack[sb.index]?.internals?.length ?? 0;
        const isFull = used >= maxSlots;
        const isActive = drag.snap?.mode === 'internal' && drag.snap.hostUid === sb.uid;
        ctx.save();
        ctx.strokeStyle = isFull
          ? '#ff5868'
          : isActive
          ? '#48f090'
          : `rgba(88, 228, 190, ${0.55 + pulse * 0.4})`;
        ctx.lineWidth = isActive ? 2.5 : 1.5;
        if (!isActive) ctx.setLineDash([3, 2]);
        ctx.strokeRect(
          Math.round(sb.x) - 4,
          Math.round(sb.y) - 4,
          Math.round(sb.w) + 8,
          Math.round(sb.h) + 8
        );
        ctx.setLineDash([]);
        // Compact bay badge beside capsule
        const badge = isFull
          ? `BAY FULL (${used}/${maxSlots})`
          : isActive
          ? `DROP INSIDE (${used}/${maxSlots})`
          : `INT BAY ${used}/${maxSlots}`;
        ctx.font = 'bold 8px "JetBrains Mono", monospace';
        const tw = Math.ceil(ctx.measureText(badge).width) + 8;
        const bx = Math.min(w - tw - 4, Math.round(sb.x + sb.w + 8));
        const by = Math.max(8, Math.round(sb.cy - 6));
        ctx.fillStyle = isFull ? 'rgba(58, 12, 22, 0.94)' : 'rgba(8, 22, 34, 0.94)';
        ctx.fillRect(bx, by, tw, 13);
        ctx.strokeStyle = isFull ? '#ff5868' : isActive ? '#48f090' : '#58e4be';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx + 0.5, by + 0.5, tw - 1, 12);
        ctx.fillStyle = isFull ? '#ffb0b8' : isActive ? '#b8ffd8' : '#8ef4e0';
        ctx.textAlign = 'center';
        ctx.fillText(badge, bx + tw * 0.5, by + 9.5);
        ctx.restore();
      }
    }

    // Highlight every inline rocket engine when dragging SH01 Engine Aero Shell!
    if (drag.canShroud) {
      for (const sb of layout.stackBoxes) {
        const hostDef = PART_MAP[sb.partId];
        if (!hostDef || hostDef.category !== 'engine' || hostDef.radialOnly) continue;
        const alreadyWrapped = Boolean(stack[sb.index]?.engineShroud);
        const isActive = drag.snap?.mode === 'shroud' && drag.snap.hostUid === sb.uid;
        ctx.save();
        ctx.strokeStyle = alreadyWrapped
          ? '#ffd038'
          : isActive
          ? '#48f090'
          : `rgba(88, 228, 190, ${0.55 + pulse * 0.4})`;
        ctx.lineWidth = isActive ? 2.5 : 1.5;
        if (!isActive) ctx.setLineDash([3, 2]);
        ctx.strokeRect(
          Math.round(sb.x) - 5,
          Math.round(sb.y) - 3,
          Math.round(sb.w) + 10,
          Math.round(sb.h) + 6
        );
        ctx.setLineDash([]);
        const badge = alreadyWrapped
          ? 'SHELL ATTACHED'
          : isActive
          ? 'DROP TO WRAP ENGINE'
          : 'ENGINE SHELL SLOT';
        ctx.font = 'bold 8px "JetBrains Mono", monospace';
        const tw = Math.ceil(ctx.measureText(badge).width) + 8;
        const bx = Math.min(w - tw - 4, Math.round(sb.x + sb.w + 8));
        const by = Math.max(8, Math.round(sb.cy - 6));
        ctx.fillStyle = alreadyWrapped ? 'rgba(48, 36, 10, 0.94)' : 'rgba(8, 22, 34, 0.94)';
        ctx.fillRect(bx, by, tw, 13);
        ctx.strokeStyle = alreadyWrapped ? '#ffd038' : isActive ? '#48f090' : '#58e4be';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx + 0.5, by + 0.5, tw - 1, 12);
        ctx.fillStyle = alreadyWrapped ? '#ffe898' : isActive ? '#b8ffd8' : '#8ef4e0';
        ctx.textAlign = 'center';
        ctx.fillText(badge, bx + tw * 0.5, by + 9.5);
        ctx.restore();
      }
    }

    // Draw live translucent ghost part sprite (snapped OR floating under cursor)
    if (def && drag.isInsideBay) {
      const drawGhostSprite = (
        gxCenter: number,
        gyTop: number,
        side: 'left' | 'right',
        tintBorder: string,
        ghostScaleMul = 1
      ) => {
        const effScale = scale * ghostScaleMul;
        ctx.save();
        ctx.globalAlpha = 0.82;
        ctx.translate(gxCenter, gyTop);
        ctx.scale(effScale, effScale);
        drawPartSprite(ctx, drag.partId, 0, 0, {
          variant: drag.variant,
          upgradeLv: drag.upgradeLv,
          side,
          frame,
        });
        ctx.restore();

        // Crisp attachment highlight box around ghost
        const gw = def.width * effScale;
        const gh = def.height * effScale;
        ctx.save();
        ctx.strokeStyle = tintBorder;
        ctx.lineWidth = 1.5;
        if (tintBorder !== '#48f090') ctx.setLineDash([4, 3]);
        ctx.strokeRect(
          Math.round(gxCenter - gw * 0.5) - 1,
          Math.round(gyTop) - 1,
          Math.round(gw) + 2,
          Math.round(gh) + 2
        );
        ctx.restore();
      };

      if (drag.snap) {
        if (drag.snap.mode === 'internal') {
          const isFull = (drag.snap.slotsUsed ?? 0) >= (drag.snap.slotsMax ?? 0);
          const ghostMul = 0.65;
          const gyTop = drag.snap.snapY - def.height * scale * ghostMul * 0.5;
          drawGhostSprite(
            drag.snap.snapX,
            gyTop,
            'right',
            isFull ? '#ff5868' : '#48f090',
            ghostMul
          );
        } else if (drag.snap.mode === 'stack') {
          drawGhostSprite(drag.snap.snapX, drag.snap.snapY, 'right', '#48f090');
        } else if (drag.snap.mode === 'radial') {
          const primarySide = drag.snap.side ?? 'right';
          drawGhostSprite(drag.snap.snapX, drag.snap.snapY, primarySide, '#48f090');
          if (drag.symmetry === 2 && drag.snap.mirrorX !== undefined) {
            const mirrorSide = primarySide === 'right' ? 'left' : 'right';
            drawGhostSprite(drag.snap.mirrorX, drag.snap.snapY, mirrorSide, '#58e4be');
          }
        }
      } else {
        // Floating free in VAB (not snapped yet)
        const gyTop = drag.cursorY - def.height * scale * 0.5;
        const borderCol = drag.fromExisting ? '#ff6870' : '#ffd038';
        drawGhostSprite(drag.cursorX, gyTop, drag.cursorX >= rCx ? 'right' : 'left', borderCol);

        const hasBayHost = layout.stackBoxes.some((sb) => getInternalBaySlots(sb.partId) > 0);
        // Clear non-hue status tag below floating ghost
        const msg = drag.canInternal
          ? hasBayHost
            ? 'DROP INSIDE NOSECONE / CAPSULE BAY'
            : 'ADD A NOSECONE / CAPSULE FIRST'
          : drag.atStackLimit && !drag.canRadial
          ? 'VAB STACK LIMIT'
          : drag.fromExisting
          ? 'RELEASE TO REMOVE'
          : !drag.canStack && stack.length === 0
          ? 'ADD CORE PART FIRST'
          : 'MOVE NEAR ROCKET TO SNAP';
        ctx.save();
        ctx.font = 'bold 8px "JetBrains Mono", monospace';
        const tw = Math.ceil(ctx.measureText(msg).width) + 8;
        const lx = Math.max(4, Math.min(w - tw - 4, Math.round(drag.cursorX - tw * 0.5)));
        const ly = Math.min(h - 16, Math.round(gyTop + def.height * scale + 6));
        ctx.fillStyle = drag.fromExisting ? 'rgba(60, 14, 24, 0.92)' : 'rgba(10, 16, 36, 0.92)';
        ctx.fillRect(lx, ly, tw, 13);
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1;
        ctx.strokeRect(lx + 0.5, ly + 0.5, tw - 1, 12);
        ctx.fillStyle = drag.fromExisting ? '#ffb0b8' : '#ffe68c';
        ctx.textAlign = 'center';
        ctx.fillText(msg, lx + tw * 0.5, ly + 9.5);
        ctx.restore();
      }
    }
  }

  // 10. CoM (gold) & CoL (cyan) Crosshair Markers
  if (showMarkers && stack.length > 0) {
    const comY = Math.round(topY + analysis.comRatio * totalH * scale);
    const colY = Math.round(topY + analysis.colRatio * totalH * scale);
    ctx.fillStyle = '#090c18';
    ctx.fillRect(rCx - 6, comY - 6, 12, 12);
    ctx.fillStyle = '#ffd038';
    ctx.fillRect(rCx - 5, comY - 5, 10, 10);
    ctx.fillStyle = '#090c18';
    ctx.fillRect(rCx - 5, comY - 1, 10, 2);
    ctx.fillRect(rCx - 1, comY - 5, 2, 10);

    ctx.fillStyle = '#090c18';
    ctx.fillRect(rCx + 10, colY - 5, 10, 10);
    ctx.fillStyle = '#58e4be';
    ctx.fillRect(rCx + 11, colY - 4, 8, 8);
    ctx.fillStyle = '#090c18';
    ctx.fillRect(rCx + 14, colY - 2, 2, 4);
  }

  return layout;
}

// ============================================================================
// REF 2 FLIGHT SCENE RENDERER (Bayer-Dithered Sky Bands, 4-Tone Dithered Clouds,
// Layered Parallax Dithered Mountains, Sunlit Emerald/Lime Hills + Pixel Pine Trees,
// Coastal Spaceport, Dithered Smoke Column, Exit & Reentry Heat, Failure Explosion)
// ============================================================================

const SKY_STOPS: Array<{ f: number; col: string }> = [
  { f: 0.0, col: '#070a18' }, // Deep Space Black
  { f: 0.12, col: '#0e1334' }, // Thermosphere Indigo
  { f: 0.25, col: '#18245e' }, // Mesosphere Cobalt
  { f: 0.40, col: '#26469c' }, // Upper Stratosphere Blue
  { f: 0.56, col: '#3c76cc' }, // Mid Sky Azure
  { f: 0.72, col: '#6cb2ec' }, // Lower Troposphere Sky
  { f: 0.87, col: '#a8dcf8' }, // Bright Coastal Sky
  { f: 1.0, col: '#f2f8e4' }, // Warm Sunlit Horizon Mist (REF 2!)
];

function getSkyFraction(altitudeM: number): number {
  const alt = Math.max(0, altitudeM);
  if (alt >= EARTH_ATM_HEIGHT) return 0;
  const frac = Math.exp(-alt / (EARTH_SCALE_HEIGHT * 2.55)) * (1 - alt / (EARTH_ATM_HEIGHT * 1.03));
  return Math.max(0, Math.min(1, frac));
}

const FLIGHT_STARS = Array.from({ length: 160 }, (_, i) => ({
  u: ((i * 223 + 31) % 1000) / 1000,
  v: ((i * 139 + 17) % 1000) / 1000,
  s: i % 15 === 0 ? 2 : 1,
  bright: i % 5 === 0,
  col: i % 7 === 0 ? '#a8d4ff' : i % 11 === 0 ? '#ffe4a8' : '#e4ecff',
}));

// Cached 4-tone Bayer-dithered pixel-art clouds matching REF 2!
const cloudSpriteCache = new Map<string, HTMLCanvasElement>();

function getCloudSprite(variant: number, layer: 0 | 1 | 2): HTMLCanvasElement {
  const key = `${variant}|${layer}`;
  const hit = cloudSpriteCache.get(key);
  if (hit) return hit;

  const w = layer === 2 ? 72 : variant === 1 ? 82 : 68;
  const h = layer === 2 ? 12 : 28;
  const pc = new PixelCanvas(w, h);

  if (layer === 2) {
    // High stratosphere cirrus wisp
    for (let x = 4; x < w - 4; x++) {
      const u = (x - w / 2) / (w / 2);
      const thick = Math.max(1, Math.round((1 - u * u) * 5));
      for (let dy = 0; dy < thick; dy++) {
        const y = Math.floor(h / 2) - Math.floor(thick / 2) + dy;
        const lum = 0.85 - dy * 0.14 - Math.abs(u) * 0.2;
        pc.set(x, y, shadeRamp(RAMPS.cloud, lum, x, y));
      }
    }
  } else {
    // Fluffy REF 2 4-tone Bayer-dithered cumulus cloud with flat sunlit underside
    const puffs =
      variant === 0
        ? [
            { x: 0.22, y: 0.64, rx: 0.19, ry: 0.28 },
            { x: 0.44, y: 0.44, rx: 0.23, ry: 0.42 },
            { x: 0.68, y: 0.56, rx: 0.2, ry: 0.34 },
            { x: 0.82, y: 0.72, rx: 0.14, ry: 0.22 },
          ]
        : variant === 1
        ? [
            { x: 0.18, y: 0.68, rx: 0.16, ry: 0.26 },
            { x: 0.38, y: 0.48, rx: 0.22, ry: 0.38 },
            { x: 0.60, y: 0.40, rx: 0.25, ry: 0.45 },
            { x: 0.82, y: 0.64, rx: 0.16, ry: 0.28 },
          ]
        : [
            { x: 0.26, y: 0.58, rx: 0.21, ry: 0.34 },
            { x: 0.50, y: 0.40, rx: 0.24, ry: 0.44 },
            { x: 0.74, y: 0.60, rx: 0.20, ry: 0.32 },
          ];

    const baseLine = Math.round(h * 0.82);
    for (let y = 1; y <= baseLine; y++) {
      for (let x = 2; x < w - 2; x++) {
        let best = 0;
        for (const p of puffs) {
          const dx = (x - p.x * w) / (p.rx * w);
          const dy = (y - p.y * h) / (p.ry * h);
          const d = 1 - (dx * dx + dy * dy);
          if (d > best) best = d;
        }
        // Flat cumulus base bar
        if (y >= baseLine - 5 && x > w * 0.12 && x < w * 0.88) {
          best = Math.max(best, 0.35);
        }
        if (best <= 0.05) continue;

        // Top-left sunlit white tops, cool lavender-blue dithered mid/base (REF 2 exact cloud look!)
        const yf = y / baseLine;
        const xf = x / w;
        let lum = 1.05 - yf * 0.45 - xf * 0.12 + best * 0.22;
        if (y >= baseLine - 2) lum = Math.max(0.18, lum - 0.34);
        if (layer === 1) lum -= 0.08;
        pc.set(x, y, shadeRamp(RAMPS.cloud, Math.max(0.15, Math.min(0.99, lum)), x, y));
      }
    }
  }

  const cv = pc.toCanvas();
  cloudSpriteCache.set(key, cv);
  return cv;
}

/** Draw Bayer-dithered horizontal transition strip between two sky colors (REF 2 iconic look!) */
function drawDitheredSkyBandSeam(
  ctx: CanvasRenderingContext2D,
  w: number,
  seamY: number,
  colAbove: string,
  colBelow: string
) {
  const stripH = 6;
  const y0 = Math.round(seamY - stripH / 2);
  for (let dy = 0; dy < stripH; dy++) {
    const t = (dy + 0.5) / stripH;
    const py = y0 + dy;
    // Draw repeating 4px Bayer pattern across width quickly in runs
    for (let bx = 0; bx < 4; bx++) {
      const thresh = (BAYER_4X4[(py & 3 + 4) & 3][bx] + 0.5) / 16;
      ctx.fillStyle = t > thresh ? colBelow : colAbove;
      for (let x = bx; x < w; x += 4) {
        ctx.fillRect(x, py, 1, 1);
      }
    }
  }
}

/** Draw a single crisp 16-bit SNES pixel pine tree (lit left emerald, dark right forest shadow) */
function drawPixelPine(ctx: CanvasRenderingContext2D, x: number, baseY: number, scale = 1) {
  const ix = Math.round(x);
  const iy = Math.round(baseY);
  const h = Math.round(11 * scale);
  // Trunk
  ctx.fillStyle = '#2b221c';
  ctx.fillRect(ix - 1, iy - 2, 2, 3);
  // Layered evergreen boughs (lit left, deep shadow right)
  for (let dy = 0; dy < h - 2; dy++) {
    const vf = dy / Math.max(1, h - 3);
    const tier = (dy % 3) * 0.25;
    const half = Math.max(1, Math.round((0.8 + vf * 3.6 + tier) * scale));
    ctx.fillStyle = RAMPS.green[2];
    ctx.fillRect(ix - half, iy - h + dy, half, 1);
    ctx.fillStyle = RAMPS.green[0];
    ctx.fillRect(ix, iy - h + dy, half, 1);
    if (dy % 3 === 0) {
      ctx.fillStyle = RAMPS.green[3];
      ctx.fillRect(ix - half, iy - h + dy, Math.max(1, Math.floor(half * 0.55)), 1);
    }
  }
}

export function drawFlightScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: FlightState,
  clouds: CloudObj[],
  partUpgrades: Record<string, UpgradeLevel>,
  frame: number
): void {
  ctx.imageSmoothingEnabled = false;
  const alt = state.altitude;
  const isCompact = w <= 520; // Crisp REF 2 internal pixel buffer!

  // 1. REF 2 BAYER-DITHERED SKY BANDS (Strictly monotonic scale-height density curve)
  const bandCount = SKY_STOPS.length;
  const bandColors: string[] = [];
  for (let b = 0; b < bandCount; b++) {
    const bandAlt = alt + (bandCount - 1 - b) * 3_100;
    const f = getSkyFraction(bandAlt);
    let picked = SKY_STOPS[0].col;
    for (let i = 0; i < SKY_STOPS.length; i++) {
      if (f >= SKY_STOPS[i].f - 0.04) picked = SKY_STOPS[i].col;
    }
    bandColors.push(picked);
  }

  for (let b = 0; b < bandCount; b++) {
    const y0 = Math.floor((b / bandCount) * h);
    const y1 = Math.ceil(((b + 1) / bandCount) * h);
    ctx.fillStyle = bandColors[b];
    ctx.fillRect(0, y0, w, y1 - y0);
  }
  // Ordered Bayer 4x4 dithering along every band boundary where color changes!
  for (let b = 1; b < bandCount; b++) {
    if (bandColors[b] !== bandColors[b - 1]) {
      const seamY = Math.floor((b / bandCount) * h);
      drawDitheredSkyBandSeam(ctx, w, seamY, bandColors[b - 1], bandColors[b]);
    }
  }

  // 2. Crisp Starfield (NO Earth limb in space, NO moon in backdrop!)
  const starAlpha = Math.max(0, Math.min(1, (alt - 14_000) / 38_000));
  const topStarAlpha = Math.max(starAlpha, alt < 14_000 ? 0.35 : 0);
  if (topStarAlpha > 0.03) {
    ctx.save();
    if (starAlpha > 0.45) {
      // Subtle dithered deep-space indigo star-cloud ribbon
      ctx.globalAlpha = (starAlpha - 0.45) * 0.22;
      ctx.fillStyle = '#243472';
      ctx.fillRect(0, Math.round(h * 0.16), w, Math.round(h * 0.2));
    }
    for (const st of FLIGHT_STARS) {
      const sy = Math.round(st.v * h);
      // At low altitude, only show faint high-zenith stars in the darkest top band (just like REF 2!)
      if (alt < 14_000 && sy > h * 0.2) continue;
      const a = alt < 14_000 ? 0.55 * (1 - sy / (h * 0.22)) : starAlpha;
      const twinkle = st.bright && (frame + Math.floor(st.u * 100)) % 36 < 10 ? 0.45 : 1;
      ctx.globalAlpha = Math.max(0, Math.min(1, a * twinkle));
      ctx.fillStyle = st.col;
      const sx = Math.round((((st.u * w - state.x * 0.00004) % w) + w) % w);
      ctx.fillRect(sx, sy, st.s, st.s);
    }
    ctx.restore();
  }

  // Camera shake during failure explosion AND hypersonic reentry buffeting
  const reentryShake =
    !state.exploded && state.verticalSpeed < -10 && alt < 96_000 && state.heatFlux > 0.14
      ? Math.max(1, Math.round(state.heatFlux * (isCompact ? 2.4 : 4.2)))
      : 0;
  const explodeShake =
    state.exploded && state.explosionTimer < 0.75
      ? Math.round((1 - state.explosionTimer / 0.75) * (isCompact ? 5 : 10))
      : 0;
  const shakeMag = Math.max(explodeShake, reentryShake);
  const shakeX = shakeMag > 0 ? Math.round(Math.sin(frame * 2.3 + 0.4) * shakeMag) : 0;
  const shakeY = shakeMag > 0 ? Math.round(Math.cos(frame * 3.1) * shakeMag) : 0;

  const shipCx = Math.round(w * 0.5) + shakeX;
  const shipCy = Math.round(h * (alt < 120 ? 0.56 : 0.46)) + shakeY;

  // 3. REF 2 4-Tone Bayer-Dithered Clouds (scroll cleanly downward as rocket climbs)
  if (alt < 36_000) {
    const cloudFade = alt > 26_000 ? Math.max(0, 1 - (alt - 26_000) / 10_000) : 1;
    const spanW = w + 180;
    const pxUnit = isCompact ? 0.55 : 1.0;
    ctx.save();
    ctx.globalAlpha = cloudFade;
    for (const cl of clouds) {
      const parallax = (cl.layer === 0 ? 0.095 : cl.layer === 1 ? 0.045 : 0.025) * pxUnit;
      const dy = Math.round((alt - cl.altitude) * parallax);
      const cy = shipCy + dy;
      if (cy < -50 || cy > h + 50) continue;
      const windDrift = frame * (cl.layer === 0 ? 0.12 : cl.layer === 1 ? 0.07 : 0.04) * pxUnit;
      const rawX = shipCx + cl.angle * (isCompact ? 2800 : 5000) - state.x * (0.012 / (cl.layer + 1)) + windDrift;
      const cx = Math.round((((rawX % spanW) + spanW) % spanW) - 90);
      const sprite = getCloudSprite(cl.seed % 3, cl.layer);
      const scale = isCompact ? (cl.layer === 0 ? 1.0 : 0.85) : cl.layer === 0 ? 1.65 : 1.4;
      ctx.drawImage(sprite, cx, cy, Math.round(sprite.width * scale), Math.round(sprite.height * scale));
    }
    ctx.restore();
  }

  // 4. REF 2 LAYERED PARALLAX MOUNTAINS, SUNLIT EMERALD/LIME HILLS, PINE TREES & SPACEPORT
  if (alt < 3_400) {
    const pxRate = isCompact ? 0.24 : 0.42;
    const groundY = Math.round(h * 0.78 + alt * pxRate);
    if (groundY < h + 110) {
      const padCx = Math.round(w * 0.5 - state.x * (isCompact ? 0.09 : 0.16));

      // Layer A: Far Blue-Violet Bayer-Dithered Mountain Range (REF 2 exact palette!)
      const mtnBaseY = Math.round(groundY - (isCompact ? 8 : 14) - alt * pxRate * 0.28);
      const mtnScroll = state.x * 0.015;
      const stepX = isCompact ? 2 : 3;
      for (let x = 0; x < w; x += stepX) {
        const wx = x + mtnScroll;
        const mH = Math.round(
          (isCompact ? 26 : 48) +
            Math.sin(wx * 0.017) * (isCompact ? 14 : 26) +
            Math.sin(wx * 0.041 + 1.2) * (isCompact ? 7 : 13)
        );
        const ridgeY = mtnBaseY - mH;
        const slope = Math.cos(wx * 0.017) * 0.7 + Math.cos(wx * 0.041 + 1.2) * 0.3;
        // Left-facing slopes get sunlit lavender-blue; right slopes shaded blue-violet
        const topCol = slope > 0 ? RAMPS.mountain[4] : RAMPS.mountain[2];
        const midCol = slope > 0 ? RAMPS.mountain[3] : RAMPS.mountain[1];
        const botCol = RAMPS.mountain[1];
        const band1 = Math.max(4, Math.round(mH * 0.38));
        ctx.fillStyle = topCol;
        ctx.fillRect(x, ridgeY, stepX, band1);
        // Dithered mountain slope band
        for (let py = ridgeY + band1; py < ridgeY + band1 + 6; py += 2) {
          ctx.fillStyle = ditherBetween(topCol, midCol, (py - ridgeY - band1) / 6, x, py);
          ctx.fillRect(x, py, stepX, 2);
        }
        ctx.fillStyle = midCol;
        ctx.fillRect(x, ridgeY + band1 + 6, stepX, Math.max(0, mtnBaseY - (ridgeY + band1 + 6)));
        ctx.fillStyle = botCol;
        ctx.fillRect(x, mtnBaseY, stepX, Math.max(0, h - mtnBaseY + 20));
      }

      // Layer B: Rolling Sunlit Emerald & Lime Hills with Bayer-Dithered Ridges (REF 2!)
      const hillScroll = state.x * 0.045;
      const hillYAt = (sx: number): number => {
        const wx = sx + hillScroll;
        const raw =
          Math.sin(wx * 0.028 + 0.5) * (isCompact ? 15 : 26) +
          Math.cos(wx * 0.062) * (isCompact ? 6 : 11);
        // Flatten gently right under the concrete launch pad
        const distPad = Math.abs(sx - padCx);
        const padFlat = Math.max(0, Math.min(1, (distPad - (isCompact ? 34 : 60)) / (isCompact ? 40 : 70)));
        return Math.round(groundY - Math.max(-4, raw) * padFlat);
      };

      for (let x = 0; x < w; x += stepX) {
        const hy = hillYAt(x);
        const slope = hillYAt(x + 4) - hy;
        // Top-left sunlit ridges are bright lime-green (#88dc58 / #d4ff9c), shaded valleys deep forest (#10301e)
        const crestCol = slope < 0 ? RAMPS.green[4] : RAMPS.green[2];
        const midCol = slope < 0 ? RAMPS.green[3] : RAMPS.green[1];
        const deepCol = RAMPS.green[0];
        ctx.fillStyle = crestCol;
        ctx.fillRect(x, hy, stepX, isCompact ? 5 : 8);
        for (let dy = 0; dy < 6; dy += 2) {
          ctx.fillStyle = ditherBetween(crestCol, midCol, dy / 6, x, hy + dy);
          ctx.fillRect(x, hy + (isCompact ? 5 : 8) + dy, stepX, 2);
        }
        ctx.fillStyle = midCol;
        ctx.fillRect(x, hy + (isCompact ? 11 : 14), stepX, isCompact ? 10 : 16);
        ctx.fillStyle = deepCol;
        ctx.fillRect(x, hy + (isCompact ? 21 : 30), stepX, Math.max(0, h - hy + 60));
      }

      // Coastal Ocean Strip on far right
      const seaX = Math.round(padCx + (isCompact ? 118 : 190));
      if (seaX < w) {
        ctx.fillStyle = RAMPS.water[2];
        ctx.fillRect(seaX, groundY + 4, w - seaX + 20, h - groundY + 60);
        ctx.fillStyle = RAMPS.water[4];
        for (let wy = groundY + 8; wy < h + 16; wy += 9) {
          const waveX = seaX + 4 + ((wy * 5 + Math.floor(frame / 14) * 4) % 20);
          ctx.fillRect(waveX, wy, isCompact ? 10 : 16, 1);
        }
      }

      // Layer C: Pixel Pine Trees scattered over the rolling hills (avoiding pad & ocean)
      const treeStep = isCompact ? 18 : 28;
      for (let tx = 8; tx < Math.min(w - 6, seaX - 8); tx += treeStep) {
        const jx = tx + ((tx * 17) % 11) - 5;
        if (Math.abs(jx - padCx) < (isCompact ? 50 : 88)) continue;
        const hy = hillYAt(jx);
        const ty = hy + ((tx * 13) % (isCompact ? 16 : 26)) + 6;
        if (ty < h + 10) {
          drawPixelPine(ctx, jx, ty, isCompact ? 0.85 : 1.25);
        }
      }

      // Layer D: Concrete Launch Pad, Flame Trench, Steel Gantry Tower & Distant VAB
      const sc = isCompact ? 0.58 : 1.0;
      const vabX = Math.round(padCx - 130 * sc);
      if (vabX > -60 && vabX < w + 20) {
        const vw = Math.round(46 * sc);
        const vh = Math.round(48 * sc);
        ctx.fillStyle = OUTLINE_DARK;
        ctx.fillRect(vabX - 1, groundY - vh - 1, vw + 2, vh + 2);
        ctx.fillStyle = RAMPS.steel[3];
        ctx.fillRect(vabX, groundY - vh, vw, vh);
        ctx.fillStyle = RAMPS.steel[4];
        ctx.fillRect(vabX, groundY - vh, Math.round(vw * 0.35), vh);
        ctx.fillStyle = RAMPS.navy[1];
        ctx.fillRect(vabX + Math.round(vw * 0.42), groundY - Math.round(vh * 0.72), Math.round(vw * 0.32), Math.round(vh * 0.72));
        ctx.fillStyle = KEIBEIN_TEAL;
        ctx.fillRect(vabX, groundY - vh, vw, Math.max(3, Math.round(6 * sc)));
        ctx.fillStyle = KEIBEIN_GOLD;
        ctx.fillRect(vabX + 3, groundY - vh + 1, Math.max(5, Math.round(12 * sc)), 2);
      }

      // Launch Pad Slab + Flame Trench
      const padW = Math.round(112 * sc);
      ctx.fillStyle = OUTLINE_DARK;
      ctx.fillRect(padCx - Math.round(padW / 2) - 1, groundY - 3, padW + 2, Math.round(14 * sc) + 2);
      ctx.fillStyle = RAMPS.concrete[2];
      ctx.fillRect(padCx - Math.round(padW / 2), groundY - 2, padW, Math.round(14 * sc));
      ctx.fillStyle = RAMPS.concrete[4];
      ctx.fillRect(padCx - Math.round(padW / 2), groundY - 2, padW, 3);
      ctx.fillStyle = '#141826';
      ctx.fillRect(padCx - Math.round(20 * sc), groundY + 2, Math.round(40 * sc), Math.round(7 * sc));

      // Cross-Braced Umbilical Gantry Tower (red/steel lattice like REF 2)
      const towX = Math.round(padCx + 32 * sc);
      const towW = Math.max(8, Math.round(14 * sc));
      const towH = Math.round(96 * sc);
      ctx.fillStyle = OUTLINE_DARK;
      ctx.fillRect(towX - 1, groundY - towH - 1, towW + 2, towH + 2);
      ctx.fillStyle = RAMPS.steel[2];
      ctx.fillRect(towX, groundY - towH, towW, towH);
      ctx.fillStyle = RAMPS.steel[4];
      ctx.fillRect(towX, groundY - towH, Math.max(2, Math.round(towW * 0.3)), towH);
      ctx.fillStyle = RAMPS.navy[0];
      for (let ty = groundY - towH + 3; ty < groundY - 4; ty += Math.max(6, Math.round(10 * sc))) {
        ctx.fillRect(towX + 2, ty, Math.max(2, towW - 4), Math.max(3, Math.round(5 * sc)));
      }
      // Retracting umbilical arms
      const armLen = Math.round((state.launched ? 5 : 22) * sc);
      ctx.fillStyle = RAMPS.steel[5];
      ctx.fillRect(towX - armLen, groundY - Math.round(64 * sc), armLen, 2);
      ctx.fillRect(towX - armLen, groundY - Math.round(38 * sc), armLen, 2);
      // Blinking beacon on lightning spire
      ctx.fillStyle = RAMPS.steel[4];
      ctx.fillRect(towX + Math.floor(towW / 2), groundY - towH - Math.round(12 * sc), 1, Math.round(12 * sc));
      if (Math.floor(frame / 18) % 2 === 0) {
        ctx.fillStyle = RAMPS.red[4];
        ctx.fillRect(towX + Math.floor(towW / 2) - 1, groundY - towH - Math.round(14 * sc), 3, 3);
      }

      // Keibein Flag on left of pad
      const fx = Math.round(padCx - 66 * sc);
      ctx.fillStyle = RAMPS.steel[4];
      ctx.fillRect(fx, groundY - Math.round(24 * sc), 1, Math.round(24 * sc));
      ctx.fillStyle = KEIBEIN_TEAL;
      ctx.fillRect(fx + 1, groundY - Math.round(24 * sc), Math.round(12 * sc), Math.round(7 * sc));
      ctx.fillStyle = KEIBEIN_GOLD;
      ctx.fillRect(fx + Math.round(4 * sc), groundY - Math.round(22 * sc), Math.round(5 * sc), Math.round(3 * sc));
    }
  }

  // 5. Detached Tumbling Debris Stages
  const totalH = Math.max(24, stackHeight(state.parts));
  const rScale = isCompact
    ? Math.min(1.05, Math.max(0.55, 86 / Math.max(70, totalH)))
    : Math.min(1.6, Math.max(0.8, 165 / Math.max(85, totalH)));

  for (const deb of state.debris) {
    const dx = (deb.x - state.x) * (isCompact ? 0.22 : 0.4);
    const dy = -(deb.y - state.y) * (isCompact ? 0.22 : 0.4);
    if (Math.abs(dx) > w || Math.abs(dy) > h) continue;
    ctx.save();
    ctx.translate(Math.round(shipCx + dx), Math.round(shipCy + dy));
    ctx.rotate(deb.ang);
    if (deb.fairingHalf) {
      ctx.scale(rScale, rScale);
      drawProbeFairingHalf(
        ctx,
        deb.fairingHalf.side,
        deb.fairingHalf.width,
        deb.fairingHalf.height,
        deb.fairingHalf.noseH,
        Boolean(deb.fairingHalf.isMidStack)
      );
    } else if (deb.engineShroudHalf) {
      ctx.scale(rScale, rScale);
      drawEngineShroudHalf(
        ctx,
        deb.engineShroudHalf.side,
        deb.engineShroudHalf.topW,
        deb.engineShroudHalf.botW,
        deb.engineShroudHalf.height
      );
    } else {
      const dh = Math.max(16, stackHeight(deb.parts));
      ctx.scale(rScale * 0.85, rScale * 0.85);
      drawRocketAssembly(ctx, deb.parts, 0, -dh * 0.5, { partUpgrades, frame });
    }
    ctx.restore();
  }

  // 6. Parachute Canopy Above Spacecraft
  if (state.chuteState === 'semi' || state.chuteState === 'full') {
    const sc = isCompact ? 0.62 : 1.0;
    const canopyW = Math.round((state.chuteState === 'full' ? 76 : 38) * sc);
    const topY = shipCy - Math.round(62 * sc);
    ctx.strokeStyle = '#dce8f8';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(shipCx, shipCy - Math.round(14 * sc));
    ctx.lineTo(shipCx - canopyW * 0.48, topY);
    ctx.moveTo(shipCx, shipCy - Math.round(14 * sc));
    ctx.lineTo(shipCx - canopyW * 0.16, topY);
    ctx.moveTo(shipCx, shipCy - Math.round(14 * sc));
    ctx.lineTo(shipCx + canopyW * 0.16, topY);
    ctx.moveTo(shipCx, shipCy - Math.round(14 * sc));
    ctx.lineTo(shipCx + canopyW * 0.48, topY);
    ctx.stroke();

    ctx.fillStyle = RAMPS.red[3];
    ctx.beginPath();
    ctx.arc(shipCx, topY, canopyW / 2, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = RAMPS.cream[5];
    ctx.beginPath();
    ctx.arc(shipCx, topY, canopyW * 0.24, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = OUTLINE_DARK;
    ctx.fillRect(shipCx - Math.round(canopyW / 2), topY - 1, canopyW, 2);
  }

  // 7. REF 2 Bayer-Dithered Exhaust Smoke Column (trailing below thrusting rocket!)
  const halfRocketPx = totalH * 0.5 * rScale;
  const activeFlame = Math.max(state.mainFlame, state.boosterFlame);
  if (!state.exploded && activeFlame > 0.08 && alt < 32_000) {
    const exhaustAngle = state.ang + Math.PI * 0.5;
    const dirX = Math.cos(exhaustAngle);
    const dirY = Math.sin(exhaustAngle);
    const nozX = shipCx + dirX * (halfRocketPx + 8);
    const nozY = shipCy + dirY * (halfRocketPx + 8);
    const smokeLen = Math.round((isCompact ? 95 : 170) * (1 - alt / 35_000));
    const step = isCompact ? 2 : 3;

    for (let d = 0; d < smokeLen; d += step) {
      const frac = d / Math.max(1, smokeLen);
      const px = Math.round(nozX + dirX * d + Math.sin(d * 0.18 + frame * 0.25) * (1.2 + frac * 3.5));
      const py = Math.round(nozY + dirY * d);
      if (py > h + 8 || px < -16 || px > w + 16) break;
      const halfW = Math.max(2, Math.round((2 + frac * (isCompact ? 11 : 19)) * activeFlame));
      for (let ox = -halfW; ox <= halfW; ox += step) {
        const edge = Math.abs(ox) / Math.max(1, halfW);
        // Ordered Bayer dither fades smoke edges cleanly into sky & hills just like REF 2!
        const density = (1 - edge * 0.85) * (1 - frac * 0.45);
        const bayer = (BAYER_4X4[((py >> 1) & 3 + 4) & 3][(((px + ox) >> 1) & 3 + 4) & 3] + 0.5) / 16;
        if (density < bayer * 0.72) continue;
        const lum = Math.max(0.25, Math.min(0.98, 0.86 - ox / (halfW * 2.6) - frac * 0.22));
        ctx.fillStyle = shadeRamp(RAMPS.smoke, lum, px + ox, py);
        ctx.fillRect(px + ox, py, step, step);
      }
    }
  }

  // 8. ATMOSPHERIC EXIT HEAT & UPPER/MID-ATMOSPHERE REENTRY FIRE INFERNO (extinguishes cleanly by 16 km!)
  const inAtmoExit = alt > 8_000 && alt < 88_000 && state.speed > 650;
  const inAtmoReentry =
    alt > 16_000 && alt < 96_000 && state.speed > 520 && state.chuteState === 'stowed';
  const exitAtmoFrac = inAtmoExit ? Math.exp(-alt / (EARTH_SCALE_HEIGHT * 1.55)) : 0;
  const reentryLowFade = Math.min(1, Math.max(0, (alt - 16_000) / 10_000));
  const reentryAtmoFrac = inAtmoReentry
    ? Math.min(1, Math.max(0, (96_000 - alt) / 14_000)) *
      reentryLowFade *
      Math.exp(-(alt - 16_000) / 20_000)
    : 0;

  const exitAeroRaw = inAtmoExit
    ? Math.max(0, Math.min(1, ((state.speed - 650) / 1600) * Math.min(1.35, exitAtmoFrac * 5.2)))
    : 0;
  const reentryAeroRaw = inAtmoReentry
    ? Math.max(
        0,
        Math.min(
          1,
          Math.pow(Math.max(0, state.speed - 460) / 1050, 1.35) * Math.min(1.65, reentryAtmoFrac * 4.2)
        )
      )
    : 0;
  // state.heatFlux is already normalized [0..1] and gated to upper/mid atmosphere
  const fluxLevel = Math.max(0, Math.min(1, state.heatFlux));
  const exitHeatLevel =
    !state.exploded && state.verticalSpeed >= -12 && inAtmoExit
      ? Math.max(exitAeroRaw, fluxLevel * 0.85)
      : 0;
  const reentryHeatLevel =
    !state.exploded && state.verticalSpeed < -12 && inAtmoReentry
      ? Math.min(1, Math.max(reentryAeroRaw * 1.15, fluxLevel * 1.2))
      : 0;

  // 8a. Ascent / Exit Aero-Heating (bright golden-orange friction cone & dithered nose streaks)
  if (exitHeatLevel > 0.08) {
    const eh = Math.min(1, exitHeatLevel);
    ctx.save();
    ctx.translate(shipCx, shipCy);
    ctx.rotate(state.ang);
    const noseY = -halfRocketPx - 3;
    const coneW = Math.round((isCompact ? 14 : 24) + eh * (isCompact ? 10 : 18));
    const coneH = Math.round((isCompact ? 24 : 42) + eh * (isCompact ? 20 : 34));

    ctx.globalAlpha = Math.min(0.88, 0.28 + eh * 0.62);
    ctx.strokeStyle = eh > 0.55 ? '#fffce0' : '#ffd038';
    ctx.lineWidth = isCompact ? 2 : 3;
    ctx.beginPath();
    ctx.moveTo(-coneW, noseY + coneH);
    ctx.quadraticCurveTo(0, noseY - 6, coneW, noseY + coneH);
    ctx.stroke();

    ctx.strokeStyle = '#ff6a18';
    ctx.lineWidth = isCompact ? 3 : 5;
    ctx.beginPath();
    ctx.moveTo(-coneW - 3, noseY + coneH + 4);
    ctx.quadraticCurveTo(0, noseY - 9, coneW + 3, noseY + coneH + 4);
    ctx.stroke();

    // Glowing heated sparks streaming past hull
    for (let s = 0; s < 8; s++) {
      const side = s % 2 === 0 ? -1 : 1;
      const sx = side * (Math.round(coneW * 0.45) + ((s * 7 + frame * 3) % Math.max(4, Math.round(coneW * 0.5))));
      const sy = noseY + 6 + ((frame * 6 + s * 17) % Math.max(12, Math.round(halfRocketPx * 1.9)));
      ctx.fillStyle = s % 3 === 0 ? '#fffce0' : '#ff9c24';
      ctx.fillRect(sx, sy, isCompact ? 1 : 2, isCompact ? 4 : 7);
    }
    ctx.restore();
  }

  // 8b. Blazing Multi-Layer 16-Bit Reentry Plasma Inferno & Full-Viewport High-Speed Ember Streaks
  let reentryVelAng = Math.PI * 0.5;
  if (reentryHeatLevel > 0.04) {
    const rh = Math.min(1, reentryHeatLevel);
    const rNow = Math.hypot(state.x, state.y) || 1;
    const upX = state.x / rNow;
    const upY = state.y / rNow;
    const eastX = upY;
    const eastY = -upX;
    const vEast = state.vx * eastX + state.vy * eastY;
    const vUp = state.vx * upX + state.vy * upY;
    reentryVelAng = Math.atan2(-vUp, vEast);
    const sc = isCompact ? 0.58 : 1.0;
    const flicker = Math.sin(frame * 2.1) * 2.6 * sc;
    const bowR = Math.round(Math.max(19 * sc, halfRocketPx * 0.78) + (12 + rh * 18) * sc);

    // High-velocity fiery atmospheric streaks whipping across the entire viewport opposite velocity!
    const streakCount = Math.round(8 + rh * 18);
    const wakeDirX = -Math.cos(reentryVelAng);
    const wakeDirY = -Math.sin(reentryVelAng);
    const perpDirX = -wakeDirY;
    const perpDirY = wakeDirX;
    ctx.save();
    for (let s = 0; s < streakCount; s++) {
      const lane = (((s * 97 + 17) % 100) / 100 - 0.5) * Math.max(w, h) * 1.15;
      const speedPx = (14 + rh * 26 + (s % 5) * 4) * sc;
      const span = Math.max(w, h) * 1.3;
      const travel = (((frame * speedPx + s * 67) % span) - span * 0.5);
      const sx = Math.round(shipCx + wakeDirX * travel + perpDirX * lane);
      const sy = Math.round(shipCy + wakeDirY * travel + perpDirY * lane);
      const sLen = Math.round((14 + rh * 34 + (s % 4) * 7) * sc);
      ctx.globalAlpha = Math.min(0.85, (0.22 + rh * 0.55) * (s % 3 === 0 ? 1 : 0.7));
      ctx.strokeStyle = s % 4 === 0 ? '#fffce0' : s % 3 === 0 ? '#ffd038' : s % 2 === 0 ? '#ff6a18' : '#e02848';
      ctx.lineWidth = Math.max(1, Math.round((s % 4 === 0 ? 2 : 1.5) * sc));
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + wakeDirX * sLen, sy + wakeDirY * sLen);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(shipCx, shipCy);
    ctx.rotate(reentryVelAng);

    // Layer 1: Wide billowing ionized crimson-magenta plasma wake cone behind spacecraft
    ctx.globalAlpha = Math.min(0.52, 0.16 + rh * 0.36);
    ctx.fillStyle = '#c81c58';
    ctx.beginPath();
    ctx.moveTo(bowR * 0.45, -bowR * 1.05);
    ctx.lineTo(-bowR * (2.6 + rh * 2.4), -bowR * (1.55 + rh * 0.65));
    ctx.lineTo(-bowR * (2.6 + rh * 2.4), bowR * (1.55 + rh * 0.65));
    ctx.lineTo(bowR * 0.45, bowR * 1.05);
    ctx.closePath();
    ctx.fill();

    // Layer 2: Inner blazing scarlet-orange fire plume cone
    ctx.globalAlpha = Math.min(0.68, 0.24 + rh * 0.44);
    ctx.fillStyle = '#ff4410';
    ctx.beginPath();
    ctx.moveTo(bowR * 0.55, -bowR * 0.88);
    ctx.lineTo(-bowR * (2.0 + rh * 2.0), -bowR * (1.1 + rh * 0.45));
    ctx.lineTo(-bowR * (2.0 + rh * 2.0), bowR * (1.1 + rh * 0.45));
    ctx.lineTo(bowR * 0.55, bowR * 0.88);
    ctx.closePath();
    ctx.fill();

    // Layer 3: Ionized magenta-crimson outer bow halo
    ctx.globalAlpha = Math.min(0.82, 0.28 + rh * 0.54);
    ctx.strokeStyle = '#e02468';
    ctx.lineWidth = Math.max(4, Math.round((16 + rh * 18) * sc));
    ctx.beginPath();
    ctx.arc(-6 * sc, 0, bowR + 10 * sc, -1.42, 1.42);
    ctx.stroke();

    // Layer 4: Fierce roaring orange-red bow shock
    ctx.globalAlpha = Math.min(0.98, 0.48 + rh * 0.52);
    ctx.strokeStyle = '#ff4810';
    ctx.lineWidth = Math.max(3, Math.round((11 + rh * 14) * sc));
    ctx.beginPath();
    ctx.arc(-4 * sc, 0, bowR + 3 * sc, -1.45, 1.45);
    ctx.stroke();

    // Layer 5: Molten gold inner shock layer
    ctx.strokeStyle = '#ffb820';
    ctx.lineWidth = Math.max(2, Math.round((7 + rh * 8) * sc));
    ctx.beginPath();
    ctx.arc(-2 * sc, 0, bowR - 1 * sc + flicker * 0.4, -1.28, 1.28);
    ctx.stroke();

    // Layer 6: White-hot incandescent stagnation plasma core
    ctx.strokeStyle = rh > 0.35 ? '#ffffff' : '#fff498';
    ctx.lineWidth = Math.max(2, Math.round((4 + rh * 6) * sc));
    ctx.beginPath();
    ctx.arc(-1 * sc, 0, bowR - 3 * sc + flicker * 0.3, -1.08, 1.08);
    ctx.stroke();

    // Layer 7: 11 long, animated 16-bit sweeping plasma fire tongues streaming far behind
    for (let t = -5; t <= 5; t++) {
      const ang = t * 0.24;
      const lx = -3 * sc + Math.cos(ang) * bowR;
      const ly = Math.sin(ang) * bowR;
      const wave = ((frame * 15 + Math.abs(t) * 23 + (t < 0 ? 11 : 0)) % 34);
      const tailLen = Math.round((34 + rh * 84 + wave) * sc);
      const bandH = Math.max(2, Math.round((3.5 + rh * 4.5 - Math.abs(t) * 0.25) * sc));
      // Outer red-orange tongue
      ctx.fillStyle = Math.abs(t) >= 4 ? '#d82048' : '#ff4c12';
      ctx.fillRect(Math.round(lx - tailLen), Math.round(ly - bandH * 0.5), tailLen, bandH);
      // Inner molten gold/white core tongue
      const innerLen = Math.round(tailLen * 0.62);
      ctx.fillStyle = Math.abs(t) <= 1 ? '#fffce0' : Math.abs(t) <= 3 ? '#ffd838' : '#ff8c20';
      ctx.fillRect(
        Math.round(lx - innerLen),
        Math.round(ly - Math.max(1, bandH * 0.3)),
        innerLen,
        Math.max(1, Math.round(bandH * 0.6))
      );
    }
    ctx.restore();
  }

  // 8c. Render Live 16-Bit Physics Particles (Reentry Fire Chunks, Sparks, Stage Separation Puffs, Explosion Embers)
  if (state.particles.length > 0) {
    const pScale = isCompact ? 0.56 : 1.0;
    ctx.save();
    for (const pt of state.particles) {
      const px = Math.round(shipCx + pt.x * pScale);
      const py = Math.round(shipCy + pt.y * pScale);
      if (px < -24 || px > w + 24 || py < -24 || py > h + 24) continue;
      const lifeFrac = Math.max(0, Math.min(1, pt.life / Math.max(0.08, pt.maxLife)));
      const sz = Math.max(1, Math.round(pt.size * pScale));

      if (pt.kind === 'spark') {
        ctx.globalAlpha = Math.min(1, lifeFrac * 1.25);
        const vMag = Math.hypot(pt.vx, pt.vy) || 1;
        const streakLen = Math.max(sz + 2, Math.min(18 * pScale, vMag * 0.032 * pScale));
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = Math.max(1, Math.round(sz * 0.65));
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(
          Math.round(px - (pt.vx / vMag) * streakLen),
          Math.round(py - (pt.vy / vMag) * streakLen)
        );
        ctx.stroke();
      } else if (pt.kind === 'flame') {
        ctx.globalAlpha = Math.min(0.95, lifeFrac * 1.15);
        ctx.fillStyle = pt.color;
        ctx.fillRect(px - Math.floor(sz / 2), py - Math.floor(sz / 2), sz, sz);
        if (sz >= 4 && lifeFrac > 0.45) {
          const core = Math.max(1, Math.floor(sz * 0.45));
          ctx.fillStyle = '#fffce0';
          ctx.fillRect(px - Math.floor(core / 2), py - Math.floor(core / 2), core, core);
        }
      } else {
        ctx.globalAlpha = Math.min(0.75, lifeFrac * 0.78);
        ctx.fillStyle = pt.color;
        ctx.fillRect(px - Math.floor(sz / 2), py - Math.floor(sz / 2), sz, sz);
      }
    }
    ctx.restore();
  }

  // 9. Crisp REF 1 Shaded 16-Bit Rocket Assembly
  if (!state.exploded) {
    ctx.save();
    ctx.translate(shipCx, shipCy);
    ctx.rotate(state.ang);
    ctx.scale(rScale, rScale);
    drawRocketAssembly(ctx, state.parts, 0, -totalH * 0.5, {
      partUpgrades,
      mainFlame: state.mainFlame,
      boosterFlame: state.boosterFlame,
      gimbal: state.gimbal,
      frame,
      solarDeployed: state.solarDeployed,
      rcsTorque: state.rcsTorqueCmd,
      probeFairing: state.fairingState === 'sealed' ? 'sealed' : 'none',
    });
    ctx.restore();

    // 9b. Fiery Foreground Plasma Wash & Pulsing Screen-Edge Heat Glow during Intense Reentry
    if (reentryHeatLevel > 0.12) {
      const rh = Math.min(1, reentryHeatLevel);
      const sc = isCompact ? 0.58 : 1.0;
      const pulse = 0.85 + Math.sin(frame * 0.45) * 0.15;
      const bowR = Math.round(Math.max(19 * sc, halfRocketPx * 0.78) + (8 + rh * 12) * sc);

      ctx.save();
      ctx.translate(shipCx, shipCy);
      ctx.rotate(reentryVelAng);
      ctx.globalAlpha = Math.min(0.42, rh * 0.42 * pulse);
      ctx.strokeStyle = '#ffaa28';
      ctx.lineWidth = Math.max(2, Math.round((4 + rh * 5) * sc));
      ctx.beginPath();
      ctx.arc(0, 0, bowR * 0.88, -1.15, 1.15);
      ctx.stroke();
      ctx.restore();

      // Pulsing orange-crimson heat vignette framing the viewport
      ctx.save();
      const borderAlpha = Math.min(0.55, (rh - 0.1) * 0.58 * pulse);
      ctx.strokeStyle = `rgba(255, 76, 16, ${borderAlpha.toFixed(3)})`;
      ctx.lineWidth = isCompact ? 10 : 20;
      ctx.strokeRect(0, 0, w, h);
      ctx.strokeStyle = `rgba(255, 200, 48, ${(borderAlpha * 0.5).toFixed(3)})`;
      ctx.lineWidth = isCompact ? 3 : 6;
      ctx.strokeRect(0, 0, w, h);
      ctx.restore();
    }
  }

  // 10. Multi-Stage 16-Bit SNES Failure Explosion Animation
  if (state.exploded && state.explosionTimer > 0) {
    const t = state.explosionTimer;
    const sc = isCompact ? 0.56 : 1.0;

    if (t < 0.95) {
      const p = t / 0.95;
      const r1 = Math.round((16 + p * 140) * sc);
      const r2 = Math.round((8 + p * 88) * sc);
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.strokeStyle = p < 0.35 ? '#fffce0' : p < 0.65 ? '#ffe248' : '#e85818';
      ctx.lineWidth = Math.max(2, Math.round((1 - p) * 9 * sc));
      ctx.beginPath();
      ctx.arc(shipCx, shipCy, r1, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#ff9c24';
      ctx.lineWidth = Math.max(1, Math.round((1 - p) * 5 * sc));
      ctx.beginPath();
      ctx.arc(shipCx, shipCy, r2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (t < 2.2) {
      const p = t / 2.2;
      const expand = Math.min(1, t / 0.32);
      const fade = p > 0.55 ? Math.max(0, 1 - (p - 0.55) / 0.45) : 1;
      const lobes = [
        { ox: 0, oy: 0, r: 42, col: t < 0.25 ? '#fffce0' : '#ffe248' },
        { ox: -22, oy: -10, r: 32, col: '#ff9c24' },
        { ox: 24, oy: -8, r: 30, col: '#e85818' },
        { ox: -14, oy: 18, r: 28, col: '#b82814' },
        { ox: 16, oy: 16, r: 26, col: '#b82814' },
        { ox: 0, oy: -24, r: 28, col: '#ffd038' },
      ];

      ctx.save();
      ctx.globalAlpha = fade * 0.95;
      ctx.fillStyle = RAMPS.smoke[0];
      for (const lb of lobes) {
        const lx = Math.round(shipCx + lb.ox * sc * (0.6 + p * 1.45));
        const ly = Math.round(shipCy + lb.oy * sc * (0.6 + p * 1.35) - p * 32 * sc);
        const lr = Math.max(4, Math.round((lb.r + 9) * sc * expand * (0.85 + p * 0.45)));
        ctx.beginPath();
        ctx.arc(lx, ly, lr, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const lb of lobes) {
        if (p > 0.72) continue;
        const lx = Math.round(shipCx + lb.ox * sc * (0.4 + p * 1.1));
        const ly = Math.round(shipCy + lb.oy * sc * (0.4 + p * 1.1) - p * 16 * sc);
        const lr = Math.max(3, Math.round(lb.r * sc * expand * (1 - p * 0.55)));
        ctx.fillStyle = lb.col;
        ctx.beginPath();
        ctx.arc(lx, ly, lr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (t < 0.16) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 248, 210, ${((1 - t / 0.16) * 0.78).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  // 11. Subtle On-Canvas Mission Event Banner
  if (state.bannerTimer > 0 && state.banner) {
    ctx.save();
    const fontSize = isCompact ? 8 : 12;
    ctx.font = `bold ${fontSize}px "Silkscreen", monospace`;
    const tw = Math.round(ctx.measureText(state.banner).width) + (isCompact ? 12 : 24);
    const bh = isCompact ? 15 : 24;
    const bx = Math.round((w - tw) / 2);
    const by = isCompact ? 8 : 18;
    ctx.fillStyle = 'rgba(10, 14, 28, 0.9)';
    ctx.fillRect(bx, by, tw, bh);
    ctx.strokeStyle = KEIBEIN_GOLD;
    ctx.lineWidth = isCompact ? 1 : 2;
    ctx.strokeRect(bx, by, tw, bh);
    ctx.fillStyle = KEIBEIN_GOLD;
    ctx.textAlign = 'center';
    ctx.fillText(state.banner, Math.round(w / 2), by + (isCompact ? 11 : 16));
    ctx.restore();
  }
}

// ============================================================================
// FULL-SCREEN ANIMATED 16-BIT LAUNCH-AT-DAWN TITLE SCENE (TitleScreen Backdrop)
// ============================================================================

export function drawDawnTitleScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  frame: number
): void {
  ctx.imageSmoothingEnabled = false;
  const bands = RAMPS.dawnSky;
  const n = bands.length;
  for (let i = 0; i < n; i++) {
    const y0 = Math.floor((i / n) * h);
    const y1 = Math.ceil(((i + 1) / n) * h);
    ctx.fillStyle = bands[i];
    ctx.fillRect(0, y0, w, y1 - y0);
  }
  for (let i = 1; i < n; i++) {
    drawDitheredSkyBandSeam(ctx, w, Math.floor((i / n) * h), bands[i - 1], bands[i]);
  }

  // Early dawn stars twinkling in top purple sky
  for (let i = 0; i < 60; i++) {
    const sx = (i * 89 + 17) % w;
    const sy = (i * 41 + 9) % Math.floor(h * 0.42);
    const tw = (frame + i * 7) % 45 < 10 ? 0.35 : 0.9;
    ctx.fillStyle = `rgba(255, 245, 220, ${tw})`;
    ctx.fillRect(sx, sy, i % 9 === 0 ? 2 : 1, 1);
  }

  // Rising golden dawn sun on far right horizon
  const sunX = Math.round(w * 0.78);
  const sunY = Math.round(h * 0.74);
  ctx.fillStyle = '#ffe498';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff5dc';
  ctx.beginPath();
  ctx.arc(sunX - 3, sunY - 3, 14, 0, Math.PI * 2);
  ctx.fill();

  // Drifting warm dawn clouds
  for (let i = 0; i < 4; i++) {
    const sprite = getCloudSprite(i % 3, i % 2 === 0 ? 0 : 1);
    const cx = Math.round(((i * 110 + frame * (0.08 + i * 0.03)) % (w + 90)) - 70);
    const cy = Math.round(h * (0.16 + i * 0.11));
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.drawImage(sprite, cx, cy);
    ctx.restore();
  }

  // Layered violet dawn mountains
  const horizonY = Math.round(h * 0.76);
  for (let x = 0; x < w; x += 2) {
    const mh = Math.round(24 + Math.sin(x * 0.018) * 14 + Math.cos(x * 0.043) * 8);
    ctx.fillStyle = '#242246';
    ctx.fillRect(x, horizonY - mh, 2, mh + 30);
    ctx.fillStyle = '#3a2e5c';
    ctx.fillRect(x, horizonY - mh, 2, 4);
  }

  // Dark silhouette coastal pine hills & shimmering dawn ocean
  for (let x = 0; x < w; x += 2) {
    const hh = Math.round(10 + Math.sin(x * 0.035 + 1) * 7);
    ctx.fillStyle = '#122624';
    ctx.fillRect(x, horizonY + 8 - hh, 2, h - horizonY + 20);
  }
  const seaX = Math.round(w * 0.58);
  ctx.fillStyle = '#182c56';
  ctx.fillRect(seaX, horizonY + 10, w - seaX, h - horizonY);
  // Shimmering dawn sun reflection path on water
  for (let wy = horizonY + 14; wy < h; wy += 4) {
    const spread = (wy - horizonY) * 0.45;
    const shimmer = Math.sin(frame * 0.08 + wy * 0.5) * 4;
    ctx.fillStyle = wy % 8 === 0 ? '#ffe498' : '#eb9458';
    ctx.fillRect(Math.round(sunX - spread / 2 + shimmer), wy, Math.max(6, Math.round(spread)), 2);
  }

  // Launch Complex & Dramatic Ascending Keibein Rocket on right-center!
  const padX = Math.round(w * 0.72);
  const padY = horizonY + 12;
  ctx.fillStyle = '#384056';
  ctx.fillRect(padX - 30, padY - 3, 60, 8);
  // Umbilical Gantry
  ctx.fillStyle = '#14182a';
  ctx.fillRect(padX + 18, padY - 56, 10, 54);
  ctx.fillStyle = '#dc4c38';
  ctx.fillRect(padX + 19, padY - 55, 3, 52);

  // Looping slow majestic rocket ascent
  const cycle = (frame % 420) / 420;
  const liftY = cycle < 0.25 ? 0 : Math.pow((cycle - 0.25) / 0.75, 1.85) * (h * 0.95);
  const rx = padX + (cycle > 0.25 ? Math.sin(frame * 0.6) * 0.5 : 0);
  const ry = padY - 68 - liftY;

  // Billowing dithered exhaust plume on pad
  if (cycle > 0.12) {
    const smokeH = Math.min(padY - (ry + 62), 110);
    for (let dy = 0; dy < smokeH; dy += 2) {
      const frac = dy / Math.max(1, smokeH);
      const sw = Math.round(4 + frac * 14);
      for (let ox = -sw; ox <= sw; ox += 2) {
        if ((BAYER_4X4[(dy & 3)][((ox + 64) & 3)] / 16) > (1 - Math.abs(ox) / (sw + 1))) continue;
        ctx.fillStyle = dy < 16 ? RAMPS.fire[4] : shadeRamp(RAMPS.smoke, 0.85 - frac * 0.35, rx + ox, ry + 62 + dy);
        ctx.fillRect(Math.round(rx + ox), Math.round(ry + 62 + dy), 2, 2);
      }
    }
    // Pad steam cloud rolling outward
    const cloudR = Math.min(48, Math.round((cycle - 0.12) * 140));
    for (let i = -3; i <= 3; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#e4cca4' : '#b8c4dc';
      ctx.beginPath();
      ctx.arc(padX + i * Math.round(cloudR * 0.34), padY - 2, Math.max(4, Math.round(12 - Math.abs(i) * 2)), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Draw gleaming multi-stage Keibein rocket using actual cached part sprites!
  drawPartSprite(ctx, 'C07', rx, ry, { variant: 'standard', upgradeLv: 2, frame });
  drawPartSprite(ctx, 'T08', rx, ry + 16, { variant: 'standard', upgradeLv: 2, frame });
  drawPartSprite(ctx, 'E05', rx, ry + 56, {
    variant: 'standard',
    upgradeLv: 2,
    flame: cycle > 0.12 ? 0.95 : 0,
    frame,
  });
  drawPartSprite(ctx, 'FIN01', rx - 14, ry + 42, { side: 'left', variant: 'standard', frame });
  drawPartSprite(ctx, 'FIN01', rx + 14, ry + 42, { side: 'right', variant: 'standard', frame });
}

/**
 * Draw 1950s halftone pixel-art illustration for Keibein Chronicle newspapers!
 */
export function drawNewspaperIllustration(
  ctx: CanvasRenderingContext2D,
  kind: 'launch' | 'orbit' | 'moon' | 'rival' | 'parliament' | 'tragedy' | 'keibein_flag'
): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.imageSmoothingEnabled = false;

  // Sepia newsprint Bayer halftone sky
  ctx.fillStyle = '#dfd2b4';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#2a221a';
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      const thresh = BAYER_4X4[(y >> 1) & 3][(x >> 1) & 3] / 16;
      if (y < h * 0.55 && thresh < (1 - y / (h * 0.55)) * 0.38) {
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  if (kind === 'launch' || kind === 'rival') {
    ctx.fillStyle = '#1e1914';
    ctx.fillRect(0, h - 22, w, 22);
    const rx = Math.round(w * 0.5);
    ctx.fillStyle = '#f2ead8';
    ctx.fillRect(rx - 8, 18, 16, 48);
    ctx.strokeStyle = '#181410';
    ctx.lineWidth = 2;
    ctx.strokeRect(rx - 8, 18, 16, 48);
    ctx.fillStyle = '#181410';
    ctx.beginPath();
    ctx.moveTo(rx, 6);
    ctx.lineTo(rx + 10, 20);
    ctx.lineTo(rx - 10, 20);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f4eedc';
    for (const [dx, dy, r] of [
      [-18, 72, 12],
      [18, 74, 13],
      [0, 76, 15],
      [-34, 80, 10],
      [34, 79, 11],
    ]) {
      ctx.beginPath();
      ctx.arc(rx + dx, dy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (kind === 'orbit') {
    ctx.fillStyle = '#1e1914';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e8dec5';
    ctx.beginPath();
    ctx.arc(w * 0.5, h + 46, 84, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8f2e0';
    ctx.beginPath();
    ctx.arc(w * 0.5, 34, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f8f2e0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - 6, 36);
    ctx.lineTo(w * 0.5 - 28, 52);
    ctx.moveTo(w * 0.5 + 6, 36);
    ctx.lineTo(w * 0.5 + 28, 52);
    ctx.stroke();
  } else if (kind === 'moon') {
    ctx.fillStyle = '#1a1612';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d4c8ac';
    ctx.fillRect(0, h - 28, w, 28);
    ctx.fillStyle = '#f8f2e0';
    ctx.fillRect(w * 0.55, h - 64, 3, 38);
    ctx.fillStyle = '#28b49c';
    ctx.fillRect(w * 0.55 + 3, h - 64, 24, 14);
    ctx.fillStyle = '#ffd038';
    ctx.fillRect(w * 0.55 + 10, h - 60, 10, 6);
    ctx.fillStyle = '#e8dec5';
    ctx.fillRect(w * 0.28, h - 50, 22, 16);
    ctx.fillRect(w * 0.25, h - 34, 4, 8);
    ctx.fillRect(w * 0.28 + 20, h - 34, 4, 8);
  } else if (kind === 'parliament') {
    ctx.fillStyle = '#28221c';
    ctx.beginPath();
    ctx.arc(w * 0.5, h - 38, 30, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(w * 0.5 - 52, h - 38, 104, 38);
    ctx.fillStyle = '#e8dec5';
    for (let x = w * 0.5 - 44; x <= w * 0.5 + 40; x += 14) {
      ctx.fillRect(x, h - 32, 6, 28);
    }
  } else if (kind === 'tragedy') {
    ctx.fillStyle = '#181410';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d8ccb0';
    ctx.fillRect(w * 0.45, 16, 3, h - 20);
    ctx.fillStyle = '#8c8070';
    ctx.fillRect(w * 0.45 + 3, 44, 26, 16);
  } else {
    ctx.fillStyle = '#1a2748';
    ctx.fillRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#28b49c';
    ctx.fillRect(14, 14, w - 28, h - 28);
    ctx.fillStyle = '#ffd038';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 22);
    ctx.lineTo(w * 0.5 + 24, h * 0.5);
    ctx.lineTo(w * 0.5, h - 22);
    ctx.lineTo(w * 0.5 - 24, h * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1a2748';
    ctx.fillRect(w * 0.5 - 6, h * 0.5 - 6, 12, 12);
  }
}
