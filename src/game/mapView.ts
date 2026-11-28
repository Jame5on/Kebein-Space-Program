// ============================================================================
// REAL SOLAR SYSTEM 16-BIT SNES MAP VIEW RENDERER (Sections 9, 10, 11)
// Refactored directly from attached mapView.ts:
//   - Replaced KERBIN_R/KERBOL/MUN with Real Solar System (SOLAR_BODIES, EARTH_R, EARTH_ATM_HEIGHT)
//   - FIXED WAVY ATMOSPHERE BUG (Section 11):
//       * Removed Math.sin(frame * 0.08) * 2 corona wobble
//       * Rounded ALL screen coordinates & radii with Math.round() to stop sub-pixel shimmer
//       * Replaced single flat alpha circle with 3 discrete SNES stepped concentric rings
//   - Upgraded planet sprites to 16-bit dithered spheres (Earth continents/clouds, Mars caps,
//     Jupiter bands, Saturn pixel rings, lunar craters, stepped pixel Sun corona)
//   - Added dynamic scale bar (km / AU), zoom-faded orbits, Hohmann transfer arc & phase angle!
// ============================================================================

import { computePlannedNavTrajectory, EARTH_ATM_HEIGHT, EARTH_R, sampleOrbitTrajectory } from './physics';
import {
  AU_M,
  BODY_MAP,
  getBodyWorldPosEarthRel,
  getMoonsOfBody,
  SOLAR_BODIES,
  SolarBodyDef,
} from './solarSystem';
import { FlightState } from './types';

export type MapFocus = 'ship' | 'earth' | 'moon' | 'system' | string;
export type InMissionMapMode = 'real' | 'solar_chart';

const CHART_PLANET_IDS = [
  'sun',
  'mercury',
  'venus',
  'earth',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
  'pluto',
] as const;

const CHART_ORBIT_PX: Record<string, number> = {
  sun: 0,
  mercury: 42,
  venus: 68,
  earth: 102,
  mars: 142,
  jupiter: 196,
  saturn: 258,
  uranus: 312,
  neptune: 362,
  pluto: 408,
};

const CHART_RADIUS_PX: Record<string, number> = {
  sun: 16,
  mercury: 4,
  venus: 6,
  earth: 8,
  mars: 6,
  jupiter: 12,
  saturn: 10,
  uranus: 7,
  neptune: 7,
  pluto: 4,
};

// Preserve exported symbol name `CELESTIAL_BODIES` so external imports keep working seamlessly
export const CELESTIAL_BODIES: SolarBodyDef[] = SOLAR_BODIES;

export interface RenderedBodyHit {
  body: SolarBodyDef;
  screenX: number;
  screenY: number;
  hitRadius: number;
}

/**
 * Compute world positions in meters relative to EARTH = (0, 0) at simulation epoch.
 */
export function getBodyWorldPos(body: SolarBodyDef, epochSec: number): { x: number; y: number } {
  return getBodyWorldPosEarthRel(body.id, epochSec);
}

// Deterministic static starfield (integer coordinates — zero shimmer)
const MAP_STARS = Array.from({ length: 150 }, (_, i) => ({
  x: (i * 223 + 47) % 1000,
  y: (i * 139 + 29) % 1000,
  size: i % 11 === 0 ? 2 : 1,
  color: i % 7 === 0 ? '#9ac0ff' : i % 13 === 0 ? '#ffe0a8' : '#5c6b9c',
}));

function fmtAltShort(m: number): string {
  if (!isFinite(m)) return 'ESC';
  if (Math.abs(m) >= 1_000_000_000) return `${(m / AU_M).toFixed(2)}AU`;
  if (Math.abs(m) >= 1_000_000) return `${(m / 1_000_000).toFixed(1)}Mm`;
  if (Math.abs(m) >= 10_000) return `${(m / 1000).toFixed(0)}km`;
  return `${Math.round(m)}m`;
}

function fmtScaleBar(meters: number): string {
  if (meters >= AU_M * 0.25) return `${(meters / AU_M).toFixed(2)} AU`;
  if (meters >= 1_000_000_000) return `${(meters / 1_000_000_000).toFixed(1)}M km`;
  if (meters >= 1_000_000) return `${Math.round(meters / 1000).toLocaleString()} km`;
  return `${Math.round(meters / 1000)} km`;
}

/**
 * Draw a crisp 16-bit pixel-art stepped ring without sub-pixel wobble.
 */
function drawSteppedAtmosphere(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  innerR: number,
  outerR: number,
  colors: [string, string, string],
  isStar: boolean,
  frame: number
) {
  const cx = Math.round(sx);
  const cy = Math.round(sy);
  const r0 = Math.round(innerR);
  const rMax = Math.max(r0 + 3, Math.round(outerR));
  const span = rMax - r0;

  // Deliberate, super-subtle discrete 3-step palette cycle ONLY for Sun corona (never radius wobble!)
  const paletteShift = isStar ? Math.floor(frame / 28) % 2 : 0;

  const bands = [
    { r: r0 + span, color: colors[2], alpha: isStar ? (paletteShift ? 0.30 : 0.26) : 0.22 },
    { r: r0 + Math.round(span * 0.66), color: colors[1], alpha: isStar ? 0.42 : 0.34 },
    { r: r0 + Math.round(span * 0.33), color: colors[0], alpha: isStar ? 0.62 : 0.48 },
  ];

  ctx.save();
  for (const band of bands) {
    ctx.globalAlpha = band.alpha;
    ctx.fillStyle = band.color;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(1, Math.round(band.r)), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draw 16-bit SNES dithered pixel-art celestial body (top-left sunlight, planet-specific features).
 */
function drawPixelPlanet(
  ctx: CanvasRenderingContext2D,
  body: SolarBodyDef,
  sx: number,
  sy: number,
  drawR: number,
  epochSec: number,
  frame: number
) {
  const cx = Math.round(sx);
  const cy = Math.round(sy);
  const r = Math.max(2, Math.round(drawR));

  // Saturn back-half rings (drawn behind sphere)
  if (body.hasRings && r >= 5) {
    ctx.save();
    ctx.strokeStyle = '#d4bc7c';
    ctx.lineWidth = Math.max(2, Math.round(r * 0.28));
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.round(r * 2.15), Math.round(r * 0.65), -0.26, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  // Dark 1px SNES outline
  ctx.fillStyle = '#050814';
  ctx.beginPath();
  ctx.arc(cx, cy, r + 1, 0, Math.PI * 2);
  ctx.fill();

  // Base planet disc
  ctx.fillStyle = body.colorMain;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Clip surface details inside integer disc
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  if (body.id === 'sun') {
    // Stepped solar granules & bright core
    ctx.fillStyle = body.colorLight;
    ctx.beginPath();
    ctx.arc(cx - Math.round(r * 0.12), cy - Math.round(r * 0.12), Math.max(2, Math.round(r * 0.58)), 0, Math.PI * 2);
    ctx.fill();
    // Subtle sunspots
    if (r >= 9) {
      ctx.fillStyle = body.colorDark;
      ctx.fillRect(cx + Math.round(r * 0.2), cy - Math.round(r * 0.1), 2, 2);
      ctx.fillRect(cx - Math.round(r * 0.35), cy + Math.round(r * 0.25), 2, 2);
    }
  } else if (body.id === 'earth') {
    // Detailed 16-bit Earth surface map: deep ocean shading, lat/lon graticule, recognizable continents & polar caps!
    ctx.fillStyle = '#154e8c';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1f68b2';
    ctx.beginPath();
    ctx.arc(Math.round(cx - r * 0.14), Math.round(cy - r * 0.14), Math.round(r * 0.86), 0, Math.PI * 2);
    ctx.fill();

    // Subtle tactical lat/lon world-map gridlines when zoomed in
    if (r >= 24) {
      ctx.save();
      ctx.strokeStyle = 'rgba(120, 200, 255, 0.18)';
      ctx.lineWidth = 1;
      for (const frac of [-0.55, 0, 0.55]) {
        const yOff = Math.round(cy + r * frac);
        ctx.beginPath();
        ctx.moveTo(cx - r, yOff + 0.5);
        ctx.lineTo(cx + r, yOff + 0.5);
        ctx.stroke();
      }
      for (const frac of [-0.5, 0, 0.5]) {
        const rx = Math.max(2, Math.round(Math.abs(r * frac)));
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, r, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Recognizable 16-bit Pixel Continents (slow planetary rotation)
    const rot = (epochSec / 86_400) * 0.12;
    const drawContinent = (
      pts: Array<[number, number]>,
      fill: string,
      hi?: string
    ) => {
      if (pts.length < 3) return;
      ctx.fillStyle = fill;
      ctx.beginPath();
      pts.forEach(([px, py], i) => {
        const ang = Math.atan2(py, px) + rot;
        const dist = Math.hypot(px, py) * r;
        const sx2 = Math.round(cx + Math.cos(ang) * dist);
        const sy2 = Math.round(cy + Math.sin(ang) * dist);
        if (i === 0) ctx.moveTo(sx2, sy2);
        else ctx.lineTo(sx2, sy2);
      });
      ctx.closePath();
      ctx.fill();
      if (hi && r >= 22) {
        ctx.fillStyle = hi;
        const [hx, hy] = pts[0];
        const ang = Math.atan2(hy, hx) + rot;
        const dist = Math.hypot(hx, hy) * r * 0.88;
        ctx.fillRect(
          Math.round(cx + Math.cos(ang) * dist) - 2,
          Math.round(cy + Math.sin(ang) * dist) - 1,
          Math.max(3, Math.round(r * 0.14)),
          Math.max(2, Math.round(r * 0.08))
        );
      }
    };

    // North America & Keibein Coast
    drawContinent(
      [
        [-0.68, -0.58], [-0.28, -0.66], [-0.12, -0.34], [-0.30, -0.06],
        [-0.50, -0.10], [-0.72, -0.32],
      ],
      '#3ca45c',
      '#68cc78'
    );
    // South America
    drawContinent(
      [
        [-0.30, 0.04], [-0.08, 0.14], [-0.14, 0.46], [-0.30, 0.68], [-0.42, 0.34],
      ],
      '#349450',
      '#58be6c'
    );
    // Europe + Eurasia
    drawContinent(
      [
        [0.06, -0.64], [0.58, -0.56], [0.76, -0.24], [0.56, -0.04],
        [0.24, -0.12], [0.04, -0.32],
      ],
      '#42aa60',
      '#72d280'
    );
    // Africa
    drawContinent(
      [
        [0.02, -0.14], [0.34, -0.06], [0.42, 0.22], [0.24, 0.56], [0.06, 0.38], [-0.04, 0.08],
      ],
      '#58a852',
      '#c8b468'
    );
    // Australia
    drawContinent(
      [
        [0.50, 0.24], [0.72, 0.28], [0.68, 0.50], [0.46, 0.46],
      ],
      '#b88c48',
      '#d8ac62'
    );
    // Greenland
    drawContinent(
      [
        [-0.18, -0.78], [0.04, -0.78], [0.02, -0.62], [-0.16, -0.64],
      ],
      '#d8ecf8'
    );

    // Polar Ice Caps (North & South)
    if (r >= 10) {
      ctx.fillStyle = '#e8f4ff';
      ctx.fillRect(cx - Math.round(r * 0.45), cy - r, Math.round(r * 0.9), Math.max(2, Math.round(r * 0.14)));
      ctx.fillRect(cx - Math.round(r * 0.48), cy + r - Math.max(2, Math.round(r * 0.14)), Math.round(r * 0.96), Math.max(2, Math.round(r * 0.14)));
    }
    // Crisp white cloud wisps
    if (r >= 8) {
      ctx.fillStyle = 'rgba(238, 246, 255, 0.72)';
      ctx.fillRect(cx - Math.round(r * 0.52), cy - Math.round(r * 0.44), Math.round(r * 0.62), Math.max(1, Math.round(r * 0.09)));
      ctx.fillRect(cx - Math.round(r * 0.08), cy + Math.round(r * 0.22), Math.round(r * 0.58), Math.max(1, Math.round(r * 0.08)));
    }
  } else if (body.id === 'moon') {
    // Lunar maria & craters
    ctx.fillStyle = body.colorDark;
    ctx.beginPath();
    ctx.arc(Math.round(cx - r * 0.28), Math.round(cy - r * 0.22), Math.max(1, Math.round(r * 0.26)), 0, Math.PI * 2);
    ctx.arc(Math.round(cx + r * 0.26), Math.round(cy + r * 0.18), Math.max(1, Math.round(r * 0.2)), 0, Math.PI * 2);
    ctx.arc(Math.round(cx - r * 0.1), Math.round(cy + r * 0.38), Math.max(1, Math.round(r * 0.14)), 0, Math.PI * 2);
    ctx.fill();
  } else if (body.id === 'mars') {
    // White polar ice cap + dark Syrtis Major basin
    ctx.fillStyle = body.colorDark;
    ctx.fillRect(cx - Math.round(r * 0.4), cy - Math.round(r * 0.1), Math.round(r * 0.8), Math.max(2, Math.round(r * 0.3)));
    ctx.fillStyle = '#f4f8ff';
    ctx.beginPath();
    ctx.arc(cx, Math.round(cy - r * 0.85), Math.max(2, Math.round(r * 0.32)), 0, Math.PI * 2);
    ctx.fill();
  } else if (body.id === 'jupiter') {
    // Horizontal atmospheric bands + Great Red Spot
    ctx.fillStyle = body.colorLight;
    ctx.fillRect(cx - r, cy - Math.round(r * 0.55), r * 2, Math.max(1, Math.round(r * 0.22)));
    ctx.fillRect(cx - r, cy + Math.round(r * 0.05), r * 2, Math.max(1, Math.round(r * 0.18)));
    ctx.fillStyle = body.colorDark;
    ctx.fillRect(cx - r, cy - Math.round(r * 0.22), r * 2, Math.max(1, Math.round(r * 0.22)));
    ctx.fillRect(cx - r, cy + Math.round(r * 0.34), r * 2, Math.max(1, Math.round(r * 0.2)));
    if (r >= 7) {
      ctx.fillStyle = '#d44830';
      ctx.fillRect(cx + Math.round(r * 0.15), cy + Math.round(r * 0.15), Math.max(3, Math.round(r * 0.32)), Math.max(2, Math.round(r * 0.2)));
    }
  } else if (body.id === 'saturn') {
    ctx.fillStyle = body.colorLight;
    ctx.fillRect(cx - r, cy - Math.round(r * 0.35), r * 2, Math.max(1, Math.round(r * 0.22)));
    ctx.fillStyle = body.colorDark;
    ctx.fillRect(cx - r, cy + Math.round(r * 0.15), r * 2, Math.max(1, Math.round(r * 0.2)));
  } else if (body.id === 'venus' || body.id === 'titan') {
    ctx.fillStyle = body.colorLight;
    ctx.fillRect(cx - r, cy - Math.round(r * 0.45), r * 2, Math.max(1, Math.round(r * 0.25)));
    ctx.fillRect(cx - r, cy + Math.round(r * 0.12), r * 2, Math.max(1, Math.round(r * 0.2)));
  } else if (body.id === 'iapetus') {
    // Iconic two-toned dark/bright hemispheres
    ctx.fillStyle = body.colorDark;
    ctx.fillRect(cx - r, cy - r, r, r * 2);
  } else if (body.id === 'triton' || body.id === 'enceladus' || body.id === 'europa') {
    ctx.fillStyle = body.colorLight;
    ctx.fillRect(cx - Math.round(r * 0.6), cy - Math.round(r * 0.3), Math.round(r * 1.2), Math.max(1, Math.round(r * 0.18)));
  }

  // Consistent top-left highlight & dithered bottom-right terminator shadow (non-Sun)
  if (body.id !== 'sun') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.beginPath();
    ctx.arc(Math.round(cx - r * 0.32), Math.round(cy - r * 0.32), Math.max(2, Math.round(r * 0.55)), 0, Math.PI * 2);
    ctx.fill();

    // Crisp SNES dithered night terminator on right-bottom quadrant
    ctx.fillStyle = 'rgba(4, 8, 22, 0.42)';
    ctx.beginPath();
    ctx.arc(Math.round(cx + r * 0.44), Math.round(cy + r * 0.34), Math.round(r * 0.96), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Saturn front-half rings (drawn over sphere)
  if (body.hasRings && r >= 5) {
    ctx.save();
    ctx.strokeStyle = '#efe0a8';
    ctx.lineWidth = Math.max(2, Math.round(r * 0.28));
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.round(r * 2.15), Math.round(r * 0.65), -0.26, 0, Math.PI);
    ctx.stroke();
    ctx.strokeStyle = '#9e8444';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.round(r * 1.78), Math.round(r * 0.52), -0.26, 0, Math.PI);
    ctx.stroke();
    ctx.restore();
  }
  void frame;
}

/**
 * Render the 16-bit Real Solar System Top-Down Map View & Spacecraft Trajectory.
 */
export function drawMapViewScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: FlightState,
  frame: number,
  opts: {
    metersPerPixel: number;
    camX: number;
    camY: number;
    selectedBodyId: string | null;
    showTransferArc?: boolean;
    mapMode?: InMissionMapMode;
    chartZoom?: number;
    chartPanX?: number;
    chartPanY?: number;
  }
): RenderedBodyHit[] {
  const {
    metersPerPixel,
    camX,
    camY,
    selectedBodyId,
    showTransferArc = true,
    mapMode = 'real',
    chartZoom = 1,
    chartPanX = 0,
    chartPanY = 0,
  } = opts;
  const cx = Math.round(w * 0.5);
  const cy = Math.round(h * 0.5);
  const scale = 1 / metersPerPixel;
  const epochNow = state.missionStartEpochSec + state.time;

  // Full Interactive Solar System Chart mode (shows Sun + all 9 planets + all 31 moons + live KNSP ship!)
  if (mapMode === 'solar_chart') {
    return drawSolarChartOverlay(ctx, w, h, state, frame, epochNow, {
      selectedBodyId,
      showTransferArc,
      chartZoom,
      chartPanX,
      chartPanY,
    });
  }

  // Integer-rounded world -> screen transform (eliminates all sub-pixel shimmer!)
  const toScreen = (wx: number, wy: number) => ({
    sx: Math.round(cx + (wx - camX) * scale),
    sy: Math.round(cy - (wy - camY) * scale),
  });

  // 1. Deep Space Starfield & Tactical Grid
  ctx.fillStyle = '#050814';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(54, 84, 148, 0.14)';
  ctx.lineWidth = 1;
  const gridStep = 48;
  for (let gx = cx % gridStep; gx < w; gx += gridStep) {
    ctx.beginPath();
    ctx.moveTo(gx + 0.5, 0);
    ctx.lineTo(gx + 0.5, h);
    ctx.stroke();
  }
  for (let gy = cy % gridStep; gy < h; gy += gridStep) {
    ctx.beginPath();
    ctx.moveTo(0, gy + 0.5);
    ctx.lineTo(w, gy + 0.5);
    ctx.stroke();
  }

  for (const st of MAP_STARS) {
    ctx.fillStyle = st.color;
    ctx.fillRect(Math.round((st.x / 1000) * w), Math.round((st.y / 1000) * h), st.size, st.size);
  }

  // 2. Accurate Elliptical Orbit Rings (gracefully fade in/out by zoom level)
  for (const body of SOLAR_BODIES) {
    if (!body.parentId) continue;
    const parentPos = getBodyWorldPosEarthRel(body.parentId, epochNow);
    const aPx = body.semiMajorAxisM * scale;
    const e = body.eccentricity;
    const bPx = aPx * Math.sqrt(Math.max(0.01, 1 - e * e));
    if (aPx < 4 || aPx > Math.max(w, h) * 16) continue;

    // Fade sub-moons out when zoomed way out to whole solar system
    const isSubMoon = body.parentId !== 'sun' && body.id !== 'moon';
    const parentSelected = body.parentId === selectedBodyId || body.id === selectedBodyId;
    if (isSubMoon && aPx < (parentSelected ? 4 : 6)) continue;

    // Center of Kepler ellipse is shifted by (-a*e, 0) from focus (parentPos)
    const centerScr = toScreen(parentPos.x - body.semiMajorAxisM * e, parentPos.y);

    ctx.save();
    const isSel = body.id === selectedBodyId || body.id === state.targetBodyId;
    ctx.strokeStyle = isSel
      ? 'rgba(244, 200, 66, 0.70)'
      : body.retrograde
      ? 'rgba(214, 134, 255, 0.42)'
      : body.parentId === 'earth'
      ? 'rgba(110, 212, 255, 0.38)'
      : body.parentId !== 'sun'
      ? 'rgba(138, 178, 240, 0.34)'
      : 'rgba(116, 144, 216, 0.24)';
    ctx.lineWidth = isSel ? 1.5 : 1;
    if (body.parentId !== 'sun') ctx.setLineDash(body.retrograde ? [2, 3] : [4, 4]);
    ctx.beginPath();
    ctx.ellipse(
      centerScr.sx,
      centerScr.sy,
      Math.max(1, Math.round(aPx)),
      Math.max(1, Math.round(bPx)),
      0,
      0,
      Math.PI * 2
    );
    ctx.stroke();
    ctx.restore();
  }

  // 2b. Optional Hohmann Transfer Preview Arc to target body (Moon / Venus / Mars / Jupiter)
  if (showTransferArc && state.targetBodyId && state.targetBodyId !== 'earth') {
    const targetBody = BODY_MAP[state.targetBodyId];
    if (targetBody) {
      if (targetBody.id === 'moon') {
        const earthScr = toScreen(0, 0);
        const moonPos = getBodyWorldPosEarthRel('moon', epochNow);
        const moonScr = toScreen(moonPos.x, moonPos.y);
        const moonDistPx = Math.hypot(moonScr.sx - earthScr.sx, moonScr.sy - earthScr.sy);
        if (moonDistPx > 14 && moonDistPx < w * 6) {
          ctx.save();
          ctx.strokeStyle = 'rgba(72, 240, 144, 0.42)';
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          const midX = (earthScr.sx + moonScr.sx) * 0.5 - (moonScr.sy - earthScr.sy) * 0.24;
          const midY = (earthScr.sy + moonScr.sy) * 0.5 + (moonScr.sx - earthScr.sx) * 0.24;
          ctx.moveTo(earthScr.sx, earthScr.sy);
          ctx.quadraticCurveTo(Math.round(midX), Math.round(midY), moonScr.sx, moonScr.sy);
          ctx.stroke();
          ctx.restore();
        }
      } else if (metersPerPixel > 150_000_000) {
        const sunPos = getBodyWorldPosEarthRel('sun', epochNow);
        const earthScr = toScreen(0, 0);
        const targPos = getBodyWorldPosEarthRel(targetBody.id, epochNow);
        const targScr = toScreen(targPos.x, targPos.y);
        const sunScr = toScreen(sunPos.x, sunPos.y);
        ctx.save();
        ctx.strokeStyle = 'rgba(72, 240, 144, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(earthScr.sx, earthScr.sy);
        ctx.quadraticCurveTo(
          Math.round((earthScr.sx + targScr.sx) * 0.5 + (sunScr.sx - earthScr.sx) * 0.25),
          Math.round((earthScr.sy + targScr.sy) * 0.5 + (sunScr.sy - earthScr.sy) * 0.25),
          targScr.sx,
          targScr.sy
        );
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // 3. Draw All Celestial Bodies (Sun, Planets, and All Accurate Moons)
  const hits: RenderedBodyHit[] = [];

  for (const body of SOLAR_BODIES) {
    const isSubMoon = Boolean(body.parentId && body.parentId !== 'sun' && body.id !== 'moon');
    const orbitPx = body.semiMajorAxisM * scale;

    // Show sub-moons smoothly once their orbit clears their parent planet's rendered pixel disk
    if (isSubMoon) {
      const parentBody = body.parentId ? BODY_MAP[body.parentId] : undefined;
      const parentDrawR = parentBody ? Math.max(parentBody.minPx, Math.round(parentBody.radiusM * scale)) : 6;
      const minOrbitPx = Math.max(4, parentDrawR + 2);
      if (orbitPx < minOrbitPx && body.id !== selectedBodyId) continue;
    }

    const pos = getBodyWorldPosEarthRel(body.id, epochNow);
    const scr = toScreen(pos.x, pos.y);
    const physPx = body.radiusM * scale;
    const drawR = Math.max(body.minPx, Math.round(physPx));

    if (scr.sx + drawR + 48 < 0 || scr.sx - drawR - 48 > w || scr.sy + drawR + 48 < 0 || scr.sy - drawR - 48 > h) {
      continue;
    }

    hits.push({
      body,
      screenX: scr.sx,
      screenY: scr.sy,
      hitRadius: Math.max(isSubMoon ? 9 : 12, drawR + 4),
    });

    // FIXED ATMOSPHERE / SOLAR CORONA: 3 discrete SNES stepped bands, integer-rounded, zero wobble!
    if (body.atmoColors) {
      const outerR =
        body.id === 'earth'
          ? Math.max(drawR + 4, Math.round((EARTH_R + EARTH_ATM_HEIGHT) * scale))
          : body.id === 'sun'
          ? Math.round(drawR * 1.48)
          : Math.round(drawR * 1.26);

      drawSteppedAtmosphere(ctx, scr.sx, scr.sy, drawR, outerR, body.atmoColors, body.id === 'sun', frame);

      // Crisp integer dashed 100 km Karman Line ring around Earth when zoomed in
      if (body.id === 'earth' && physPx > 14) {
        ctx.save();
        ctx.strokeStyle = 'rgba(116, 212, 255, 0.78)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.arc(scr.sx, scr.sy, Math.round((EARTH_R + EARTH_ATM_HEIGHT) * scale), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    drawPixelPlanet(ctx, body, scr.sx, scr.sy, drawR, epochNow, frame);

    // Keibein Launch Pad marker at top of Earth when zoomed in
    if (body.id === 'earth' && drawR > 18) {
      const padScr = toScreen(0, EARTH_R);
      ctx.fillStyle = '#22a88a';
      ctx.fillRect(padScr.sx - 2, padScr.sy - 2, 5, 5);
      ctx.fillStyle = '#f4c842';
      ctx.fillRect(padScr.sx - 1, padScr.sy - 1, 3, 3);
      if (drawR >= 44) {
        ctx.font = 'bold 7px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#050814';
        ctx.fillText('PORT KEIBEIN', padScr.sx + 1, padScr.sy - 6);
        ctx.fillStyle = '#ffd038';
        ctx.fillText('PORT KEIBEIN', padScr.sx, padScr.sy - 7);
      }
    }

    // Selection reticle
    if (body.id === selectedBodyId) {
      const rr = drawR + 5;
      ctx.save();
      ctx.strokeStyle = '#f4c842';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(scr.sx, scr.sy, rr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Planet & Moon Label
    const showLabel =
      body.id === 'earth' ||
      body.id === 'moon' ||
      body.id === 'sun' ||
      body.id === selectedBodyId ||
      body.id === state.targetBodyId ||
      body.parentId === 'sun' ||
      (isSubMoon && orbitPx >= 15);
    if (showLabel) {
      ctx.font = isSubMoon ? 'bold 7px "JetBrains Mono", monospace' : 'bold 8px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#040712';
      ctx.fillText(body.name, scr.sx + 1, scr.sy + drawR + (isSubMoon ? 9 : 11));
      ctx.fillStyle =
        body.id === selectedBodyId
          ? '#f4c842'
          : body.id === state.targetBodyId
            ? '#48f090'
            : body.retrograde
              ? '#e4a8ff'
              : isSubMoon
                ? '#9ec4f4'
                : '#d0dcff';
      ctx.fillText(body.name, scr.sx, scr.sy + drawR + (isSubMoon ? 8 : 10));
    }
  }

  // 4. SPACECRAFT KEPLERIAN TRAJECTORY AROUND EARTH (Always visible across zoom scales!)
  const orb = state.orbit;
  const isStable = !orb.escaping && orb.pe >= EARTH_ATM_HEIGHT;
  const isSuborbital = !orb.escaping && orb.pe < EARTH_ATM_HEIGHT;
  const trajColor = orb.escaping ? '#48e0ff' : isStable ? '#48f090' : '#f4c842';
  const maxDrawRadius = Math.max(
    EARTH_R * 6,
    Math.hypot(camX, camY) + Math.hypot(w, h) * metersPerPixel * 0.95
  );
  const traj = sampleOrbitTrajectory(state.x, state.y, state.vx, state.vy, orb, maxDrawRadius, 144);

  if (traj.points.length >= 2) {
    ctx.save();
    // High-contrast dark backing halo so trajectory pops sharply over planets & grid
    ctx.strokeStyle = 'rgba(4, 7, 18, 0.78)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    const firstBg = toScreen(traj.points[0].x, traj.points[0].y);
    ctx.moveTo(firstBg.sx, firstBg.sy);
    for (let i = 1; i < traj.points.length; i++) {
      const pt = toScreen(traj.points[i].x, traj.points[i].y);
      ctx.lineTo(pt.sx, pt.sy);
    }
    if (traj.closed) ctx.closePath();
    ctx.stroke();

    // Bright trajectory arc
    ctx.strokeStyle = trajColor;
    ctx.lineWidth = 2.2;
    if (isSuborbital) ctx.setLineDash([6, 4]);
    ctx.beginPath();
    const first = toScreen(traj.points[0].x, traj.points[0].y);
    ctx.moveTo(first.sx, first.sy);
    for (let i = 1; i < traj.points.length; i++) {
      const pt = toScreen(traj.points[i].x, traj.points[i].y);
      ctx.lineTo(pt.sx, pt.sy);
    }
    if (traj.closed) ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);

    // Impact X marker
    if (traj.impactPoint && state.altitude > 400 && EARTH_R * scale > 8) {
      const imp = toScreen(traj.impactPoint.x, traj.impactPoint.y);
      ctx.strokeStyle = '#ff5858';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(imp.sx - 4, imp.sy - 4);
      ctx.lineTo(imp.sx + 4, imp.sy + 4);
      ctx.moveTo(imp.sx + 4, imp.sy - 4);
      ctx.lineTo(imp.sx - 4, imp.sy + 4);
      ctx.stroke();
    }

    // Trajectory arrowheads
    if (EARTH_R * scale > 6) {
      for (const arr of traj.arrows) {
        const p1 = toScreen(arr.x, arr.y);
        const p2 = toScreen(arr.x + arr.dx, arr.y + arr.dy);
        const ang = Math.atan2(p2.sy - p1.sy, p2.sx - p1.sx);
        ctx.save();
        ctx.translate(p1.sx, p1.sy);
        ctx.rotate(ang);
        ctx.fillStyle = trajColor;
        ctx.beginPath();
        ctx.moveTo(5, 0);
        ctx.lineTo(-3, -3.5);
        ctx.lineTo(-3, 3.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // Apoapsis (AP) pin
    if (!orb.escaping && isFinite(orb.ap) && orb.ap > 2_000) {
      const rAp = EARTH_R + orb.ap;
      const apScr = toScreen(
        rAp * Math.cos(orb.argPeriapsis + Math.PI),
        rAp * Math.sin(orb.argPeriapsis + Math.PI)
      );
      if (apScr.sx > -40 && apScr.sx < w + 40 && apScr.sy > -40 && apScr.sy < h + 40) {
        drawMapPin(ctx, apScr.sx, apScr.sy, `AP ${fmtAltShort(orb.ap)}`, '#48f090');
      }
    }

    // Periapsis (PE) pin
    if (orb.pe > -EARTH_R * 0.15 && EARTH_R * scale > 4) {
      const rPe = Math.max(EARTH_R * 0.9, EARTH_R + orb.pe);
      const peScr = toScreen(rPe * Math.cos(orb.argPeriapsis), rPe * Math.sin(orb.argPeriapsis));
      if (peScr.sx > -40 && peScr.sx < w + 40 && peScr.sy > -40 && peScr.sy < h + 40) {
        drawMapPin(
          ctx,
          peScr.sx,
          peScr.sy,
          `PE ${fmtAltShort(orb.pe)}`,
          orb.pe >= EARTH_ATM_HEIGHT ? '#48f090' : '#ff7878'
        );
      }
    }

    // Maneuver nodes
    for (const node of state.maneuverNodes) {
      if (!orb.escaping && isFinite(orb.semiMajor)) {
        const p = orb.semiMajor * (1 - orb.eccentricity * orb.eccentricity);
        const rad = p / Math.max(0.1, 1 + orb.eccentricity * Math.cos(node.trueAnomaly));
        const ang = orb.argPeriapsis + node.trueAnomaly;
        const nScr = toScreen(rad * Math.cos(ang), rad * Math.sin(ang));
        drawMapPin(ctx, nScr.sx, nScr.sy, `BURN ${Math.round(Math.hypot(node.progradeDv, node.radialDv))}m/s`, '#f4c842');
      }
    }

    // Active Guided Co-Pilot PLANNED TRAJECTORY Overlay (true Keplerian path so you see where you're going!)
    const nav = state.program === 'NAV_GUIDE' ? state.navGuide : null;
    if (nav) {
      const earthScr = toScreen(0, 0);
      const planned = computePlannedNavTrajectory(state);

      if (planned) {
        // 1. Target final circular orbit ring (for custom orbit destinations)
        if (planned.targetOrbitRadiusM) {
          const targetRPx = planned.targetOrbitRadiusM * scale;
          if (targetRPx > 4 && targetRPx < Math.max(w, h) * 14) {
            ctx.save();
            ctx.strokeStyle = 'rgba(56, 224, 255, 0.55)';
            ctx.lineWidth = 1.4;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.arc(earthScr.sx, earthScr.sy, Math.round(targetRPx), 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        }

        // 2. True Keplerian Planned Transfer Path (dark halo + bright dashed cyan/amber arc + arrowheads)
        if (planned.points.length >= 2) {
          ctx.save();
          ctx.strokeStyle = 'rgba(4, 7, 18, 0.85)';
          ctx.lineWidth = 5;
          ctx.beginPath();
          const p0 = toScreen(planned.points[0].x, planned.points[0].y);
          ctx.moveTo(p0.sx, p0.sy);
          for (let i = 1; i < planned.points.length; i++) {
            const pt = toScreen(planned.points[i].x, planned.points[i].y);
            ctx.lineTo(pt.sx, pt.sy);
          }
          if (planned.closed) ctx.closePath();
          ctx.stroke();

          ctx.strokeStyle = planned.color;
          ctx.lineWidth = 2.4;
          ctx.setLineDash([7, 4]);
          ctx.beginPath();
          ctx.moveTo(p0.sx, p0.sy);
          for (let i = 1; i < planned.points.length; i++) {
            const pt = toScreen(planned.points[i].x, planned.points[i].y);
            ctx.lineTo(pt.sx, pt.sy);
          }
          if (planned.closed) ctx.closePath();
          ctx.stroke();
          ctx.setLineDash([]);

          // Planned trajectory directional arrowheads
          for (const arr of planned.arrows) {
            const a1 = toScreen(arr.x, arr.y);
            const a2 = toScreen(arr.x + arr.dx, arr.y + arr.dy);
            const ang = Math.atan2(a2.sy - a1.sy, a2.sx - a1.sx);
            if (a1.sx > -20 && a1.sx < w + 20 && a1.sy > -20 && a1.sy < h + 20) {
              ctx.save();
              ctx.translate(a1.sx, a1.sy);
              ctx.rotate(ang);
              ctx.fillStyle = planned.color;
              ctx.beginPath();
              ctx.moveTo(6, 0);
              ctx.lineTo(-4, -4);
              ctx.lineTo(-4, 4);
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            }
          }
          ctx.restore();
        }

        // 3. Numbered Burn 1 & Arrival/Circ 2 Nodes
        if (planned.burnNode) {
          const bnScr = toScreen(planned.burnNode.x, planned.burnNode.y);
          if (bnScr.sx > -50 && bnScr.sx < w + 50 && bnScr.sy > -50 && bnScr.sy < h + 50) {
            drawMapPin(ctx, bnScr.sx, bnScr.sy, planned.burnNode.label, '#f4c842');
          }
        }
        if (planned.arrivalNode) {
          const anScr = toScreen(planned.arrivalNode.x, planned.arrivalNode.y);
          if (anScr.sx > -50 && anScr.sx < w + 50 && anScr.sy > -50 && anScr.sy < h + 50) {
            drawMapPin(ctx, anScr.sx, anScr.sy, planned.arrivalNode.label, planned.color);
          }
        }
      }

      // Target crosshair reticle for custom orbit clicks OR emerald lock ring + heliocentric arc for celestial bodies
      if (nav.kind === 'custom_orbit' && nav.targetAltM && nav.targetWorldX !== undefined && nav.targetWorldY !== undefined) {
        const tScr = toScreen(nav.targetWorldX, nav.targetWorldY);
        ctx.save();
        ctx.strokeStyle = '#38e0ff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(tScr.sx, tScr.sy, 7, 0, Math.PI * 2);
        ctx.moveTo(tScr.sx - 11, tScr.sy);
        ctx.lineTo(tScr.sx + 11, tScr.sy);
        ctx.moveTo(tScr.sx, tScr.sy - 11);
        ctx.lineTo(tScr.sx, tScr.sy + 11);
        ctx.stroke();
        ctx.restore();
      } else if (nav.kind === 'body' && nav.targetBodyId && BODY_MAP[nav.targetBodyId]) {
        const bPos = getBodyWorldPosEarthRel(nav.targetBodyId, epochNow);
        const bScr = toScreen(bPos.x, bPos.y);
        // When zoomed out to interplanetary scale, also draw heliocentric transfer arc from Earth to target world!
        if (nav.targetBodyId !== 'earth' && nav.targetBodyId !== 'moon' && metersPerPixel > 40_000_000) {
          const sunPos = getBodyWorldPosEarthRel('sun', epochNow);
          const sunScr = toScreen(sunPos.x, sunPos.y);
          const midX = Math.round((earthScr.sx + bScr.sx) * 0.5 + (sunScr.sx - earthScr.sx) * 0.22);
          const midY = Math.round((earthScr.sy + bScr.sy) * 0.5 + (sunScr.sy - earthScr.sy) * 0.22);
          ctx.save();
          ctx.strokeStyle = 'rgba(4, 7, 18, 0.8)';
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.moveTo(earthScr.sx, earthScr.sy);
          ctx.quadraticCurveTo(midX, midY, bScr.sx, bScr.sy);
          ctx.stroke();
          ctx.strokeStyle = '#38e0ff';
          ctx.lineWidth = 2.2;
          ctx.setLineDash([7, 4]);
          ctx.beginPath();
          ctx.moveTo(earthScr.sx, earthScr.sy);
          ctx.quadraticCurveTo(midX, midY, bScr.sx, bScr.sy);
          ctx.stroke();
          ctx.restore();
        }
        if (bScr.sx > -60 && bScr.sx < w + 60 && bScr.sy > -60 && bScr.sy < h + 60) {
          ctx.save();
          ctx.strokeStyle = '#38e0ff';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.arc(bScr.sx, bScr.sy, 14, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          drawMapPin(ctx, bScr.sx, bScr.sy - 12, `TARGET: ${nav.label}`, '#38e0ff');
        }
      }
    }

    ctx.restore();
  } else if (state.speed > 5) {
    // Early-ascent velocity vector trajectory preview immediately after liftoff
    const shipS = toScreen(state.x, state.y);
    const vLen = Math.min(72, Math.max(18, state.speed * 0.08));
    const vSpd = Math.hypot(state.vx, state.vy) || 1;
    const endX = Math.round(shipS.sx + (state.vx / vSpd) * vLen);
    const endY = Math.round(shipS.sy - (state.vy / vSpd) * vLen);
    ctx.save();
    ctx.strokeStyle = '#f4c842';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(shipS.sx, shipS.sy);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.restore();
  }

  // 5. LIVE SPACECRAFT MARKER
  const shipScr = toScreen(state.x, state.y);
  ctx.save();
  // Crisp discrete 2-state locator diamond (no sine wobble)
  const ringR = Math.floor(frame / 18) % 2 === 0 ? 7 : 9;
  ctx.strokeStyle = '#f4c842';
  ctx.lineWidth = 1;
  ctx.strokeRect(shipScr.sx - ringR, shipScr.sy - ringR, ringR * 2, ringR * 2);

  ctx.translate(shipScr.sx, shipScr.sy);
  ctx.rotate(state.ang);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -5);
  ctx.lineTo(4, 4);
  ctx.lineTo(0, 2);
  ctx.lineTo(-4, 4);
  ctx.closePath();
  ctx.fill();
  if (state.mainFlame > 0.05 || state.boosterFlame > 0.05) {
    ctx.fillStyle = '#ff9828';
    ctx.fillRect(-2, 3, 4, 4);
  }
  ctx.restore();

  ctx.font = 'bold 8px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f4c842';
  ctx.fillText('KNSP', shipScr.sx + 10, shipScr.sy - 6);

  // 6. ON-SCREEN ORBITAL STATUS BANNER (Top-Left of M Map — unmistakable IN ORBIT readout!)
  {
    const inStableOrbit = !orb.escaping && orb.pe >= EARTH_ATM_HEIGHT && state.altitude >= EARTH_ATM_HEIGHT;
    const orbitalPathClimbing = !orb.escaping && orb.pe >= EARTH_ATM_HEIGHT && state.altitude < EARTH_ATM_HEIGHT;

    let headline = 'ON SURFACE — LAUNCH PAD';
    let subline = 'LAUNCH TO VIEW ORBITAL TRAJECTORY';
    let borderCol = '#455474';
    let bgCol = 'rgba(8, 12, 28, 0.90)';
    let textCol = '#9eb4d4';

    if (inStableOrbit) {
      const periodMin = isFinite(orb.period) ? Math.round(orb.period / 60) : 0;
      headline =
        state.program === 'NAV_GUIDE' && state.navGuide
          ? `★ GUIDED AUTOPILOT → ${state.navGuide.label} ★`
          : '★ IN STABLE EARTH ORBIT ★';
      subline =
        state.program === 'NAV_GUIDE' && state.navGuide
          ? `${state.navGuide.directiveTitle} · ${state.navGuide.actionHint}`
          : `AP ${fmtAltShort(orb.ap)} · PE ${fmtAltShort(orb.pe)} · T ${periodMin}m · CLICK ANY WORLD OR POINT TO NAVIGATE`;
      borderCol = '#48f090';
      bgCol = 'rgba(8, 34, 24, 0.93)';
      textCol = '#58ff9c';
    } else if (orbitalPathClimbing) {
      headline = 'ORBITAL TRAJECTORY (EXITING ATMO)';
      subline = `AP ${fmtAltShort(orb.ap)} · PE ${fmtAltShort(orb.pe)} · CLEAR 100 KM TO LOCK ORBIT`;
      borderCol = '#58e4be';
      bgCol = 'rgba(8, 28, 34, 0.92)';
      textCol = '#78f8dc';
    } else if (state.launched && orb.escaping) {
      headline = '★ ESCAPE TRAJECTORY ★';
      subline = `ESCAPING EARTH GRAVITY · SPD ${(state.speed / 1000).toFixed(2)} km/s`;
      borderCol = '#48e0ff';
      bgCol = 'rgba(8, 24, 42, 0.92)';
      textCol = '#78ecff';
    } else if (state.launched && !state.landed) {
      headline = 'SUBORBITAL TRAJECTORY';
      subline = `AP ${fmtAltShort(orb.ap)} · PE ${fmtAltShort(orb.pe)} · RAISE PE ABOVE 100 KM FOR ORBIT`;
      borderCol = '#ffd038';
      bgCol = 'rgba(26, 20, 8, 0.90)';
      textCol = '#ffd038';
    }

    ctx.save();
    ctx.font = 'bold 10px "JetBrains Mono", monospace';
    const w1 = ctx.measureText(headline).width;
    ctx.font = 'bold 8px "JetBrains Mono", monospace';
    const w2 = ctx.measureText(subline).width;
    const boxW = Math.min(w - 24, Math.ceil(Math.max(w1, w2)) + 18);
    const boxH = 34;
    const ox = 10;
    const oy = 10;

    ctx.fillStyle = bgCol;
    ctx.fillRect(ox, oy, boxW, boxH);
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 2;
    ctx.strokeRect(ox + 0.5, oy + 0.5, boxW - 1, boxH - 1);

    ctx.textAlign = 'left';
    ctx.font = 'bold 10px "JetBrains Mono", monospace';
    ctx.fillStyle = textCol;
    ctx.fillText(headline, ox + 9, oy + 14);

    ctx.font = 'bold 8px "JetBrains Mono", monospace';
    ctx.fillStyle = '#dce8ff';
    ctx.fillText(subline, ox + 9, oy + 27);
    ctx.restore();
  }

  // 7. ON-SCREEN SCALE BAR (km / AU)
  const barPx = 64;
  const barMeters = barPx * metersPerPixel;
  const bx = 12;
  const by = h - 18;
  ctx.fillStyle = 'rgba(6, 10, 24, 0.85)';
  ctx.fillRect(bx - 4, by - 14, barPx + 12, 20);
  ctx.strokeStyle = '#5c70b8';
  ctx.strokeRect(bx - 4, by - 14, barPx + 12, 20);
  ctx.fillStyle = '#d0dcff';
  ctx.fillRect(bx, by, barPx, 2);
  ctx.fillRect(bx, by - 3, 1, 5);
  ctx.fillRect(bx + barPx - 1, by - 3, 1, 5);
  ctx.font = 'bold 8px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#48f090';
  ctx.fillText(fmtScaleBar(barMeters), bx + Math.round(barPx / 2), by - 4);

  // Compact Trajectory Legend when Guided Autopilot is plotting a planned course
  if (state.program === 'NAV_GUIDE' && state.navGuide) {
    const lx = bx + barPx + 14;
    const ly = by - 14;
    ctx.save();
    ctx.fillStyle = 'rgba(6, 10, 24, 0.88)';
    ctx.fillRect(lx, ly, 186, 20);
    ctx.strokeStyle = '#38e0ff';
    ctx.lineWidth = 1;
    ctx.strokeRect(lx + 0.5, ly + 0.5, 185, 19);
    // Solid live orbit sample
    ctx.strokeStyle = trajColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lx + 7, ly + 10);
    ctx.lineTo(lx + 21, ly + 10);
    ctx.stroke();
    ctx.font = 'bold 7.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#dce8ff';
    ctx.fillText('LIVE', lx + 25, ly + 13);
    // Dashed planned path sample
    ctx.strokeStyle = state.navGuide.targetBodyId === 'earth' ? '#ff9848' : '#38e0ff';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 2]);
    ctx.beginPath();
    ctx.moveTo(lx + 60, ly + 10);
    ctx.lineTo(lx + 78, ly + 10);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = state.navGuide.targetBodyId === 'earth' ? '#ffb878' : '#78ecff';
    ctx.fillText('PLANNED ROUTE', lx + 83, ly + 13);
    ctx.restore();
  }

  return hits;
}

export function drawMapPin(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  color: string
) {
  const px = Math.round(x);
  const py = Math.round(y);
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(px, py, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#050814';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.font = 'bold 8px "JetBrains Mono", monospace';
  const tw = Math.round(ctx.measureText(label).width) + 6;
  const bx = px + 6;
  const by = py - 11;
  ctx.fillStyle = 'rgba(6, 10, 24, 0.9)';
  ctx.fillRect(bx, by, tw, 12);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.strokeRect(bx, by, tw, 12);
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.fillText(label, bx + 3, by + 9);
  ctx.restore();
}

/**
 * Interactive Full Solar System Chart rendered inside the In-Mission Map ("M").
 * Shows the Sun, all 9 planets, all 31 accurate moons, live spacecraft position, and transfer arc!
 */
function drawSolarChartOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: FlightState,
  frame: number,
  epochNow: number,
  opts: {
    selectedBodyId: string | null;
    showTransferArc: boolean;
    chartZoom: number;
    chartPanX: number;
    chartPanY: number;
  }
): RenderedBodyHit[] {
  const { selectedBodyId, showTransferArc, chartZoom, chartPanX, chartPanY } = opts;
  const baseScale = Math.min(w, h) / 860;
  const z = Math.max(0.45, Math.min(4.8, chartZoom)) * baseScale;
  const originX = Math.round(w * 0.5 + chartPanX);
  const originY = Math.round(h * 0.5 + chartPanY);

  // 1. Deep space backdrop + tactical grid + stars
  ctx.fillStyle = '#050814';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(54, 84, 148, 0.14)';
  ctx.lineWidth = 1;
  for (let gx = originX % 48; gx < w; gx += 48) {
    ctx.beginPath();
    ctx.moveTo(gx + 0.5, 0);
    ctx.lineTo(gx + 0.5, h);
    ctx.stroke();
  }
  for (let gy = originY % 48; gy < h; gy += 48) {
    ctx.beginPath();
    ctx.moveTo(0, gy + 0.5);
    ctx.lineTo(w, gy + 0.5);
    ctx.stroke();
  }
  for (const st of MAP_STARS) {
    ctx.fillStyle = st.color;
    ctx.fillRect(Math.round((st.x / 1000) * w), Math.round((st.y / 1000) * h), st.size, st.size);
  }

  // Compute planet screen positions using real Keplerian orbital angles at current mission epoch!
  const planetPos: Record<string, { sx: number; sy: number; r: number }> = {};
  const sunWorld = getBodyWorldPosEarthRel('sun', epochNow);

  for (const pid of CHART_PLANET_IDS) {
    const body = BODY_MAP[pid];
    if (!body) continue;
    const orbitPx = (CHART_ORBIT_PX[pid] ?? 0) * z;
    const drawR = Math.max(3, Math.round((CHART_RADIUS_PX[pid] ?? 5) * Math.min(1.8, Math.max(0.75, chartZoom * 0.85))));

    if (pid === 'sun') {
      planetPos[pid] = { sx: originX, sy: originY, r: drawR };
      continue;
    }

    // Draw heliocentric orbit ring
    const isSel = pid === selectedBodyId || pid === state.targetBodyId;
    ctx.save();
    ctx.strokeStyle = isSel ? 'rgba(244, 200, 66, 0.72)' : 'rgba(116, 148, 224, 0.28)';
    ctx.lineWidth = isSel ? 1.5 : 1;
    ctx.beginPath();
    ctx.arc(originX, originY, Math.max(1, Math.round(orbitPx)), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const wPos = getBodyWorldPosEarthRel(pid, epochNow);
    const angle = Math.atan2(wPos.y - sunWorld.y, wPos.x - sunWorld.x);
    planetPos[pid] = {
      sx: Math.round(originX + Math.cos(angle) * orbitPx),
      sy: Math.round(originY - Math.sin(angle) * orbitPx),
      r: drawR,
    };
  }

  // Planned Mission Trajectory Arc on the Solar System Chart (shows ANY guided body or target!)
  const activeNavBodyId =
    state.program === 'NAV_GUIDE' && state.navGuide?.kind === 'body' && state.navGuide.targetBodyId
      ? state.navGuide.targetBodyId
      : null;
  const routeTargetId = activeNavBodyId ?? (showTransferArc ? state.targetBodyId : null);
  if (routeTargetId && routeTargetId !== 'earth') {
    const targetDef = BODY_MAP[routeTargetId];
    const targetParent = targetDef?.parentId;
    const destPlanetId = targetParent && targetParent !== 'sun' ? targetParent : routeTargetId;
    const eP = planetPos.earth;
    const dP = planetPos[destPlanetId];
    if (eP && dP && destPlanetId !== 'earth') {
      const midX = Math.round((eP.sx + dP.sx) * 0.5 + (originX - eP.sx) * 0.25);
      const midY = Math.round((eP.sy + dP.sy) * 0.5 + (originY - eP.sy) * 0.25);
      ctx.save();
      if (activeNavBodyId) {
        ctx.strokeStyle = 'rgba(4, 7, 18, 0.82)';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(eP.sx, eP.sy);
        ctx.quadraticCurveTo(midX, midY, dP.sx, dP.sy);
        ctx.stroke();
      }
      ctx.strokeStyle = activeNavBodyId ? '#38e0ff' : 'rgba(72, 240, 144, 0.65)';
      ctx.lineWidth = activeNavBodyId ? 2.4 : 1.5;
      ctx.setLineDash(activeNavBodyId ? [7, 4] : [4, 3]);
      ctx.beginPath();
      ctx.moveTo(eP.sx, eP.sy);
      ctx.quadraticCurveTo(midX, midY, dP.sx, dP.sy);
      ctx.stroke();
      ctx.setLineDash([]);

      // Directional arrowhead along planned Solar Chart transfer arc
      if (activeNavBodyId) {
        for (const t of [0.38, 0.72]) {
          const mt = 1 - t;
          const ax = mt * mt * eP.sx + 2 * mt * t * midX + t * t * dP.sx;
          const ay = mt * mt * eP.sy + 2 * mt * t * midY + t * t * dP.sy;
          const tx = 2 * mt * (midX - eP.sx) + 2 * t * (dP.sx - midX);
          const ty = 2 * mt * (midY - eP.sy) + 2 * t * (dP.sy - midY);
          const ang = Math.atan2(ty, tx);
          ctx.save();
          ctx.translate(ax, ay);
          ctx.rotate(ang);
          ctx.fillStyle = '#38e0ff';
          ctx.beginPath();
          ctx.moveTo(6, 0);
          ctx.lineTo(-4, -3.5);
          ctx.lineTo(-4, 3.5);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        drawMapPin(ctx, dP.sx, dP.sy - dP.r - 10, `NAV → ${state.navGuide?.label ?? targetDef?.name ?? ''}`, '#38e0ff');
      }
      ctx.restore();
    }
  }

  const hits: RenderedBodyHit[] = [];

  // Draw Sun + all 9 planets + all 31 accurate moons orbiting their parent planets!
  for (const pid of CHART_PLANET_IDS) {
    const body = BODY_MAP[pid];
    const p = planetPos[pid];
    if (!body || !p) continue;

    if (body.atmoColors) {
      drawSteppedAtmosphere(
        ctx,
        p.sx,
        p.sy,
        p.r,
        pid === 'sun' ? Math.round(p.r * 1.55) : Math.round(p.r * 1.32),
        body.atmoColors,
        pid === 'sun',
        frame
      );
    }

    drawPixelPlanet(ctx, body, p.sx, p.sy, p.r, epochNow, frame);

    hits.push({
      body,
      screenX: p.sx,
      screenY: p.sy,
      hitRadius: Math.max(12, p.r + 5),
    });

    if (pid === selectedBodyId) {
      ctx.save();
      ctx.strokeStyle = '#f4c842';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, p.r + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Draw accurate moons orbiting this planet
    const moons = getMoonsOfBody(pid);
    const showAllMoons = moons.length > 0 && (pid === 'earth' || chartZoom >= 1.15 || pid === selectedBodyId || moons.some((m) => m.id === selectedBodyId));
    if (showAllMoons) {
      const parentWorld = getBodyWorldPosEarthRel(pid, epochNow);
      moons.forEach((m, mIdx) => {
        const mRingPx = Math.round(p.r + 7 + mIdx * (moons.length > 6 ? 3.2 : 4.6) * Math.max(0.75, Math.min(1.4, chartZoom)));
        const mWorld = getBodyWorldPosEarthRel(m.id, epochNow);
        const mAng = Math.atan2(mWorld.y - parentWorld.y, mWorld.x - parentWorld.x);
        const mx = Math.round(p.sx + Math.cos(mAng) * mRingPx);
        const my = Math.round(p.sy - Math.sin(mAng) * mRingPx);
        const mr = m.id === 'moon' ? 3 : 2;

        ctx.save();
        ctx.strokeStyle = m.retrograde ? 'rgba(214, 134, 255, 0.34)' : 'rgba(130, 186, 255, 0.24)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, mRingPx, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        drawPixelPlanet(ctx, m, mx, my, mr, epochNow, frame);
        hits.push({ body: m, screenX: mx, screenY: my, hitRadius: 8 });

        if (m.id === selectedBodyId || m.id === 'moon' || chartZoom >= 2.0) {
          ctx.font = 'bold 7px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = m.id === selectedBodyId ? '#f4c842' : '#9ec4f4';
          ctx.fillText(m.name, mx, my + mr + 8);
        }

        // Planned Earth -> Moon TLI trajectory on Solar System Chart
        if (m.id === 'moon' && (activeNavBodyId === 'moon' || (showTransferArc && state.targetBodyId === 'moon'))) {
          const midX = Math.round((p.sx + mx) * 0.5 - (my - p.sy) * 0.35);
          const midY = Math.round((p.sy + my) * 0.5 + (mx - p.sx) * 0.35);
          ctx.save();
          ctx.strokeStyle = activeNavBodyId === 'moon' ? '#38e0ff' : 'rgba(72, 240, 144, 0.75)';
          ctx.lineWidth = activeNavBodyId === 'moon' ? 2.2 : 1.5;
          ctx.setLineDash([5, 3]);
          ctx.beginPath();
          ctx.moveTo(p.sx, p.sy);
          ctx.quadraticCurveTo(midX, midY, mx, my);
          ctx.stroke();
          ctx.setLineDash([]);
          if (activeNavBodyId === 'moon') {
            drawMapPin(ctx, mx, my - mr - 8, 'NAV → MOON', '#38e0ff');
          }
          ctx.restore();
        }
      });
    }

    // Planned Earth Reentry Return highlight on Solar System Chart
    if (pid === 'earth' && activeNavBodyId === 'earth') {
      ctx.save();
      ctx.strokeStyle = '#ff9848';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, p.r + 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      drawMapPin(ctx, p.sx, p.sy - p.r - 12, 'RETURN → EARTH', '#ff9848');
      ctx.restore();
    }

    // Planet label
    ctx.font = 'bold 8px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#050814';
    ctx.fillText(body.name, p.sx + 1, p.sy + p.r + 11);
    ctx.fillStyle =
      pid === selectedBodyId
        ? '#f4c842'
        : pid === state.targetBodyId
        ? '#48f090'
        : '#d6e2ff';
    ctx.fillText(body.name, p.sx, p.sy + p.r + 10);
  }

  // Live Spacecraft Beacon orbiting Earth (or offset toward current trajectory)
  const ePos = planetPos.earth;
  if (ePos) {
    const shipAng = Math.atan2(state.y, state.x);
    const shipOffset = state.altitude > 100_000_000 ? 22 : ePos.r + 6;
    const sx = Math.round(ePos.sx + Math.cos(shipAng) * shipOffset);
    const sy = Math.round(ePos.sy - Math.sin(shipAng) * shipOffset);
    const pulse = Math.floor(frame / 14) % 2 === 0 ? 5 : 7;
    ctx.strokeStyle = '#f4c842';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(sx - pulse, sy - pulse, pulse * 2, pulse * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sx - 2, sy - 2, 4, 4);
    ctx.font = 'bold 8px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#48f090';
    ctx.fillText('KNSP', sx + 8, sy - 4);
  }

  // Top-left Solar System Map Banner
  ctx.save();
  const title =
    state.program === 'NAV_GUIDE' && state.navGuide
      ? `★ GUIDED AUTOPILOT → ${state.navGuide.label} ★`
      : '★ SOLAR SYSTEM NAVIGATION CHART (ALL 9 PLANETS & 31 MOONS) ★';
  const sub =
    state.altitude >= EARTH_ATM_HEIGHT
      ? 'CLICK ANY PLANET OR MOON TO ENGAGE GUIDED AUTOPILOT · SWITCH TO ORBIT MAP FOR CUSTOM ORBIT POINTS'
      : 'CLICK ANY PLANET/MOON TO INSPECT · REACH ORBIT (>100 KM) TO ENGAGE CLICK-TO-NAVIGATE AUTOPILOT';
  ctx.font = 'bold 9px "JetBrains Mono", monospace';
  const tw = Math.max(ctx.measureText(title).width, ctx.measureText(sub).width * 0.88);
  const bw = Math.min(w - 20, Math.ceil(tw) + 18);
  ctx.fillStyle = 'rgba(7, 13, 30, 0.92)';
  ctx.fillRect(10, 10, bw, 32);
  ctx.strokeStyle = '#58e4be';
  ctx.lineWidth = 2;
  ctx.strokeRect(10.5, 10.5, bw - 1, 31);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#58e4be';
  ctx.fillText(title, 18, 23);
  ctx.font = 'bold 7.5px "JetBrains Mono", monospace';
  ctx.fillStyle = '#dce8ff';
  ctx.fillText(sub, 18, 35);
  ctx.restore();

  return hits;
}
