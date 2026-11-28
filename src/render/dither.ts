// ============================================================================
// ORDERED BAYER 4x4 DITHERING & PER-PIXEL VOLUMETRIC SPRITE ENGINE
// Hard Rules:
//  1. Top-left light source always
//  2. 1px dark outline on every sprite
//  3. 6-tone hue-shifted ramps with ordered Bayer 4x4 dithering ONLY at tone boundaries
//  4. Cylinder shading: lit left, dark right, thin bounce-light rim on right edge
//  5. Panel seams = dark row + light row; decals = roundel, checker band, stripe
// ============================================================================

import { ColorRamp, OUTLINE_DARK } from './palette';

export const BAYER_4X4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/**
 * Sample a 6-tone color ramp with narrow ordered Bayer 4x4 dithering at tone boundaries.
 * `f` is in [0, 1] (0 = deepest shadow, 1 = brightest highlight).
 */
export function shadeRamp(ramp: ColorRamp, f: number, x: number, y: number): string {
  const clamped = Math.max(0, Math.min(0.9999, f));
  const scaled = clamped * (ramp.length - 1);
  const idx = Math.floor(scaled);
  const frac = scaled - idx;

  // Narrow boundary dither (middle 55% of transition band) so tones look crisp like REF 1
  if (frac > 0.22 && frac < 0.78 && idx < ramp.length - 1) {
    const threshold = (BAYER_4X4[((y | 0) & 3 + 4) & 3][((x | 0) & 3 + 4) & 3] + 0.5) / 16;
    const norm = (frac - 0.22) / 0.56;
    return norm > threshold ? ramp[idx + 1] : ramp[idx];
  }
  return frac >= 0.78 && idx < ramp.length - 1 ? ramp[idx + 1] : ramp[idx];
}

/**
 * Direct two-color ordered Bayer 4x4 dither blend.
 */
export function ditherBetween(colA: string, colB: string, t: number, x: number, y: number): string {
  if (t <= 0.04) return colA;
  if (t >= 0.96) return colB;
  const threshold = (BAYER_4X4[((y | 0) & 3 + 4) & 3][((x | 0) & 3 + 4) & 3] + 0.5) / 16;
  return t > threshold ? colB : colA;
}

/**
 * Compute top-left lit cylinder luminance for horizontal fraction u in [-1, 1],
 * including thin reflected bounce-light rim on the far-right shadow edge (REF 1 close-up rule 3).
 */
export function cylinderLight(u: number, verticalBias = 0): number {
  // Bright peak at u = -0.45 (top-left sunlight), darkening cleanly toward +0.85
  let lum = 0.62 - u * 0.44 - Math.max(0, u - 0.15) * 0.18 + verticalBias;
  // Thin reflected bounce-light rim along far right edge (u > 0.76)
  if (u > 0.76) {
    lum = Math.max(lum, 0.34 + (u - 0.76) * 0.55);
  }
  // Specular highlight strip near left shoulder (-0.65 .. -0.32)
  if (u > -0.66 && u < -0.3) {
    lum += 0.14;
  }
  return Math.max(0, Math.min(1, lum));
}

/**
 * Lightweight pixel-grid builder that produces crisp outlined offscreen canvases.
 */
export class PixelCanvas {
  readonly w: number;
  readonly h: number;
  private grid: (string | null)[];

  constructor(w: number, h: number) {
    this.w = Math.max(1, Math.round(w));
    this.h = Math.max(1, Math.round(h));
    this.grid = new Array(this.w * this.h).fill(null);
  }

  get(x: number, y: number): string | null {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.w || iy < 0 || iy >= this.h) return null;
    return this.grid[iy * this.w + ix];
  }

  set(x: number, y: number, col: string | null): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.w || iy < 0 || iy >= this.h) return;
    this.grid[iy * this.w + ix] = col;
  }

  fillRect(x: number, y: number, rw: number, rh: number, col: string): void {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    const x1 = x0 + Math.round(rw);
    const y1 = y0 + Math.round(rh);
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        this.set(px, py, col);
      }
    }
  }

  /** Draw a vertically shaded cylinder with optional panel seams & rivets */
  cylinder(
    cx: number,
    y0: number,
    width: number,
    height: number,
    ramp: ColorRamp,
    opts?: {
      seams?: number[]; // relative y fractions 0..1
      rivets?: boolean;
      taperTop?: number; // top width fraction (e.g. 0.5 for conical)
      stripeY?: number;
      stripeH?: number;
      stripeRamp?: ColorRamp;
      checkerY?: number;
      checkerH?: number;
      checkerRampA?: ColorRamp;
      checkerRampB?: ColorRamp;
    }
  ): void {
    const iy0 = Math.round(y0);
    const ih = Math.max(1, Math.round(height));
    const taperTop = opts?.taperTop ?? 1;

    for (let dy = 0; dy < ih; dy++) {
      const py = iy0 + dy;
      const vf = ih > 1 ? dy / (ih - 1) : 0.5;
      const rowW = Math.max(2, Math.round(width * (taperTop + (1 - taperTop) * vf)));
      const halfW = rowW / 2;
      const xStart = Math.round(cx - halfW);
      const xEnd = xStart + rowW;

      // Subtle vertical falloff from top-left light
      const vBias = (0.5 - vf) * 0.08;

      for (let px = xStart; px < xEnd; px++) {
        const u = ((px - cx + 0.5) / Math.max(1, halfW));
        const lum = cylinderLight(u, vBias);

        // Optional colored stripe band
        let activeRamp = ramp;
        if (
          opts?.stripeRamp &&
          opts.stripeY !== undefined &&
          opts.stripeH !== undefined &&
          dy >= opts.stripeY &&
          dy < opts.stripeY + opts.stripeH
        ) {
          activeRamp = opts.stripeRamp;
        } else if (
          opts?.checkerY !== undefined &&
          opts?.checkerH !== undefined &&
          dy >= opts.checkerY &&
          dy < opts.checkerY + opts.checkerH
        ) {
          const cell = ((Math.floor((px - xStart) / 2) + Math.floor((dy - opts.checkerY) / 2)) & 1) === 0;
          activeRamp = cell ? (opts.checkerRampA ?? ramp) : (opts.checkerRampB ?? ramp);
        }

        this.set(px, py, shadeRamp(activeRamp, lum, px, py));
      }
    }

    // Panel seams: dark row + light row (REF 1 rule 5!)
    if (opts?.seams) {
      for (const sf of opts.seams) {
        const sy = iy0 + Math.round(sf * (ih - 2));
        const vf = ih > 1 ? (sy - iy0) / (ih - 1) : 0.5;
        const rowW = Math.max(2, Math.round(width * (taperTop + (1 - taperTop) * vf)));
        const xStart = Math.round(cx - rowW / 2);
        for (let px = xStart; px < xStart + rowW; px++) {
          const u = (px - cx + 0.5) / Math.max(1, rowW / 2);
          const lum = cylinderLight(u, 0);
          this.set(px, sy, shadeRamp(ramp, Math.max(0, lum - 0.38), px, sy));
          if (sy + 1 < iy0 + ih) {
            this.set(px, sy + 1, shadeRamp(ramp, Math.min(1, lum + 0.24), px, sy + 1));
          }
        }
        // Subtle rivet dots along seam
        if (opts.rivets && rowW >= 10) {
          for (let px = xStart + 2; px < xStart + rowW - 2; px += 4) {
            if (sy - 1 >= iy0) {
              this.set(px, sy - 1, ramp[1]);
            }
          }
        }
      }
    }
  }

  /** Draw a rounded ogive nosecone / dome */
  ogive(cx: number, y0: number, width: number, height: number, ramp: ColorRamp, tipRamp?: ColorRamp): void {
    const iy0 = Math.round(y0);
    const ih = Math.max(2, Math.round(height));
    for (let dy = 0; dy < ih; dy++) {
      const py = iy0 + dy;
      const vf = (dy + 0.5) / ih;
      // Smooth ogive curve
      const profile = Math.pow(Math.sin(vf * Math.PI * 0.5), 0.72);
      const rowW = Math.max(2, Math.round(width * profile));
      const xStart = Math.round(cx - rowW / 2);
      const useTip = tipRamp && vf < 0.28;
      for (let px = xStart; px < xStart + rowW; px++) {
        const u = (px - cx + 0.5) / Math.max(1, rowW / 2);
        const lum = cylinderLight(u, (1 - vf) * 0.16);
        this.set(px, py, shadeRamp(useTip ? tipRamp : ramp, lum, px, py));
      }
    }
  }

  /** Draw a shaded engine bell nozzle with cooling bands & dark interior */
  bell(cx: number, y0: number, topW: number, botW: number, height: number, ramp: ColorRamp): void {
    const iy0 = Math.round(y0);
    const ih = Math.max(3, Math.round(height));
    for (let dy = 0; dy < ih; dy++) {
      const py = iy0 + dy;
      const vf = dy / Math.max(1, ih - 1);
      // Bell flare curve (pinched throat at top, flaring out smoothly)
      const curve = vf < 0.25 ? 0.72 + vf * 0.4 : 0.82 + Math.pow((vf - 0.25) / 0.75, 0.72) * 1.0;
      const rowW = Math.max(3, Math.round(topW + (botW - topW) * Math.min(1, curve - 0.72)));
      const xStart = Math.round(cx - rowW / 2);
      const isBand = dy === Math.round(ih * 0.35) || dy === ih - 2;
      for (let px = xStart; px < xStart + rowW; px++) {
        const u = (px - cx + 0.5) / Math.max(1, rowW / 2);
        let lum = cylinderLight(u, -vf * 0.12);
        if (isBand) lum = Math.max(0, lum - 0.22);
        this.set(px, py, shadeRamp(ramp, lum, px, py));
      }
    }
    // Dark nozzle exit lip
    const xBot = Math.round(cx - botW / 2) + 1;
    for (let px = xBot; px < xBot + botW - 2; px++) {
      this.set(px, iy0 + ih - 1, ramp[0]);
    }
  }

  /** Draw a 3D top-left-lit sphere */
  sphere(cx: number, cy: number, radius: number, ramp: ColorRamp): void {
    const r = Math.max(1, Math.round(radius));
    const icx = Math.round(cx);
    const icy = Math.round(cy);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 > r * r + 0.4) continue;
        const nx = dx / r;
        const ny = dy / r;
        const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
        // Top-left-front light vector (-0.55, -0.55, 0.63)
        let dot = -nx * 0.55 - ny * 0.55 + nz * 0.63;
        // Subtle bounce rim on bottom-right
        if (dot < 0.05 && nz < 0.45) dot = 0.22;
        const lum = Math.max(0, Math.min(1, dot * 0.75 + 0.28));
        this.set(icx + dx, icy + dy, shadeRamp(ramp, lum, icx + dx, icy + dy));
      }
    }
  }

  /** Draw a Keibein teal + gold roundel emblem directly onto pixel grid */
  roundel(cx: number, cy: number, r: number, tealRamp: ColorRamp, goldRamp: ColorRamp): void {
    const ir = Math.max(2, Math.round(r));
    const icx = Math.round(cx);
    const icy = Math.round(cy);
    for (let dy = -ir; dy <= ir; dy++) {
      for (let dx = -ir; dx <= ir; dx++) {
        const dist = Math.hypot(dx, dy);
        if (dist > ir + 0.35) continue;
        const manh = Math.abs(dx) + Math.abs(dy);
        if (manh <= Math.max(1, Math.round(ir * 0.55))) {
          this.set(icx + dx, icy + dy, dx + dy < 0 ? goldRamp[5] : goldRamp[4]);
        } else if (dist > ir - 0.9) {
          this.set(icx + dx, icy + dy, tealRamp[1]);
        } else {
          this.set(icx + dx, icy + dy, dx < 0 ? tealRamp[4] : tealRamp[3]);
        }
      }
    }
  }

  /** Apply a crisp 1px dark outline around all non-transparent pixels */
  outline(outlineColor = OUTLINE_DARK): void {
    const copy = [...this.grid];
    const dirs = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (copy[y * this.w + x] !== null) continue;
        let touches = false;
        for (const [dx, dy] of dirs) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < this.w && ny >= 0 && ny < this.h && copy[ny * this.w + nx] !== null) {
            touches = true;
            break;
          }
        }
        if (touches) {
          this.grid[y * this.w + x] = outlineColor;
        }
      }
    }
  }

  /** Bake to an offscreen HTMLCanvasElement for 60fps cached blitting */
  toCanvas(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = this.w;
    canvas.height = this.h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = false;
      for (let y = 0; y < this.h; y++) {
        for (let x = 0; x < this.w; x++) {
          const col = this.grid[y * this.w + x];
          if (col) {
            ctx.fillStyle = col;
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
    }
    return canvas;
  }
}

/**
 * Draw a palette-cycled, Bayer-dithered 16-bit SNES rocket flame directly on a canvas context.
 */
export function drawDitheredFlame(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  width: number,
  length: number,
  frame: number,
  flameRamp: ColorRamp
): void {
  const ih = Math.max(4, Math.round(length));
  const iw = Math.max(4, Math.round(width));
  const ix = Math.round(cx);
  const iy = Math.round(topY);
  const phase = (frame >> 1) & 3;
  const flicker = phase === 0 ? 0 : phase === 1 ? 2 : phase === 2 ? -1 : 1;
  const totalH = Math.max(4, ih + flicker);

  for (let dy = 0; dy < totalH; dy++) {
    const vf = dy / Math.max(1, totalH - 1);
    // Plume pinches neatly to a sharp pixel tip
    const rowW = Math.max(1, Math.round(iw * Math.pow(1 - vf, 0.72)));
    const halfW = rowW / 2;
    const xStart = Math.round(ix - halfW);
    for (let px = xStart; px < xStart + rowW; px++) {
      const u = Math.abs(px - ix) / Math.max(1, halfW);
      // Hot white-yellow core near nozzle, cooling toward crimson outer tip with Bayer dither
      const heat = (1 - vf * 0.78) * (1 - u * 0.55) + (phase === 1 ? 0.06 : 0);
      if (heat < 0.08) continue;
      ctx.fillStyle = shadeRamp(flameRamp, Math.min(1, heat), px, iy + dy + phase);
      ctx.fillRect(px, iy + dy, 1, 1);
    }
  }
}
