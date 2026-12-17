/**
 * Painting toolkit for the procedural artwork. Everything is expressed in normalised
 * units, so a motif renders identically (only sharper) at 1080p, 4K or 8K.
 */
import { Rng } from '../core/rng';

export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;
export type RGB = [number, number, number];

export function makeCanvas(w: number, h: number): AnyCanvas {
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function ctx2d(c: AnyCanvas): Ctx {
  const x = c.getContext('2d') as Ctx | null;
  if (!x) throw new Error('2d context unavailable');
  return x;
}

// ---------- colour ----------
export function hex(h: string): RGB {
  const v = parseInt(h.replace('#', ''), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
export function rgba(c: RGB, a = 1): string {
  return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
}
export function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
export function hsl(h: number, s: number, l: number, a = 1): string {
  return `hsla(${h},${s}%,${l}%,${a})`;
}
export function hslRgb(h: number, s: number, l: number): RGB {
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}
export function shade(c: RGB, f: number): RGB {
  return f >= 0 ? mix(c, [255, 255, 255], f) : mix(c, [0, 0, 0], -f);
}

// ---------- noise ----------
export class Noise2D {
  private perm = new Uint8Array(512);
  private gx = new Float32Array(256);
  private gy = new Float32Array(256);
  constructor(rng: Rng) {
    const p = [...Array(256).keys()];
    rng.shuffle(p);
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
    for (let i = 0; i < 256; i++) {
      const a = rng.next() * Math.PI * 2;
      this.gx[i] = Math.cos(a);
      this.gy[i] = Math.sin(a);
    }
  }
  noise(x: number, y: number): number {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const X = xi & 255;
    const Y = yi & 255;
    const g = (ix: number, iy: number, dx: number, dy: number) => {
      const h = this.perm[ix + this.perm[iy]];
      return this.gx[h] * dx + this.gy[h] * dy;
    };
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
    const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    const n00 = g(X, Y, xf, yf);
    const n10 = g(X + 1, Y, xf - 1, yf);
    const n01 = g(X, Y + 1, xf, yf - 1);
    const n11 = g(X + 1, Y + 1, xf - 1, yf - 1);
    const a = n00 + u * (n10 - n00);
    const b = n01 + u * (n11 - n01);
    return (a + v * (b - a)) * 1.41;
  }
  fbm(x: number, y: number, oct = 5, lac = 2, gain = 0.5): number {
    let sum = 0;
    let amp = 0.5;
    let f = 1;
    let norm = 0;
    for (let i = 0; i < oct; i++) {
      sum += amp * this.noise(x * f, y * f);
      norm += amp;
      amp *= gain;
      f *= lac;
    }
    return sum / norm;
  }
  ridged(x: number, y: number, oct = 5): number {
    let sum = 0;
    let amp = 0.5;
    let f = 1;
    for (let i = 0; i < oct; i++) {
      const n = 1 - Math.abs(this.noise(x * f, y * f));
      sum += n * n * amp;
      amp *= 0.5;
      f *= 2;
    }
    return sum;
  }
}

/**
 * Paints a per-pixel field at reduced resolution and draws it scaled up (smoothly).
 * fn receives normalised coordinates (u,v ∈ [0,1]) and returns rgba (0..255, alpha 0..1).
 */
export function paintField(
  ctx: Ctx,
  W: number,
  H: number,
  fn: (u: number, v: number) => [number, number, number, number],
  maxW = 900,
  region?: { x: number; y: number; w: number; h: number },
): void {
  const rx = region?.x ?? 0;
  const ry = region?.y ?? 0;
  const rw = region?.w ?? W;
  const rh = region?.h ?? H;
  const fw = Math.max(8, Math.min(maxW, Math.round(rw / 2)));
  const fh = Math.max(8, Math.round((fw * rh) / rw));
  const c = makeCanvas(fw, fh);
  const x = ctx2d(c);
  const img = x.createImageData(fw, fh);
  const d = img.data;
  for (let j = 0; j < fh; j++) {
    const v = (ry + ((j + 0.5) / fh) * rh) / H;
    for (let i = 0; i < fw; i++) {
      const u = (rx + ((i + 0.5) / fw) * rw) / W;
      const [r, g, b, a] = fn(u, v);
      const o = (j * fw + i) * 4;
      d[o] = r;
      d[o + 1] = g;
      d[o + 2] = b;
      d[o + 3] = a * 255;
    }
  }
  x.putImageData(img, 0, 0);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  (ctx as CanvasRenderingContext2D).imageSmoothingQuality = 'high';
  ctx.drawImage(c as CanvasImageSource, rx, ry, rw, rh);
  ctx.restore();
}

// ---------- primitives ----------
export function vGradient(ctx: Ctx, x: number, y0: number, y1: number, stops: [number, string][]): CanvasGradient {
  const g = ctx.createLinearGradient(x, y0, x, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

export function fillSky(ctx: Ctx, W: number, H: number, stops: [number, string][], y1 = H): void {
  ctx.fillStyle = vGradient(ctx, 0, 0, y1, stops);
  ctx.fillRect(0, 0, W, H);
}

export function glow(ctx: Ctx, x: number, y: number, r: number, color: RGB, alpha = 1): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, alpha));
  g.addColorStop(0.25, rgba(color, alpha * 0.45));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

export function disc(ctx: Ctx, x: number, y: number, r: number, fill: string | CanvasGradient): void {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.01, r), 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function sun(ctx: Ctx, x: number, y: number, r: number, core: RGB, halo: RGB): void {
  glow(ctx, x, y, r * 9, halo, 0.35);
  glow(ctx, x, y, r * 3.2, halo, 0.6);
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(shade(core, 0.6)));
  g.addColorStop(0.8, rgba(core));
  g.addColorStop(1, rgba(core, 0.9));
  disc(ctx, x, y, r, g);
}

export function stars(ctx: Ctx, rng: Rng, W: number, H: number, count: number, yMax = 1, sizeMul = 1): void {
  const s = W / 1000;
  for (let i = 0; i < count; i++) {
    const x = rng.next() * W;
    const y = Math.pow(rng.next(), 1.3) * H * yMax;
    const big = rng.chance(0.04);
    const r = (big ? rng.range(1.1, 2.0) : rng.range(0.25, 0.9)) * s * sizeMul;
    const a = rng.range(0.35, 1) * (1 - (y / (H * yMax)) * 0.6);
    const tint = rng.pick<RGB>([[255, 255, 255], [200, 220, 255], [255, 235, 200], [255, 210, 210]]);
    if (big) glow(ctx, x, y, r * 6, tint, a * 0.5);
    disc(ctx, x, y, r, rgba(tint, a));
  }
}

/** 1D midpoint displacement profile of n+1 points (n power of two), values roughly in [-1,1]. */
export function ridgeProfile(rng: Rng, n: number, rough: number): Float32Array {
  const a = new Float32Array(n + 1);
  a[0] = rng.range(-0.5, 0.5);
  a[n] = rng.range(-0.5, 0.5);
  let step = n;
  let amp = 1;
  while (step > 1) {
    const half = step / 2;
    for (let i = half; i < n; i += step) {
      a[i] = (a[i - half] + a[i + half]) / 2 + rng.range(-1, 1) * amp;
    }
    amp *= rough;
    step = half;
  }
  return a;
}

export interface RangeOpts {
  baseY: number;
  amp: number;
  rough?: number;
  top: string | CanvasGradient;
  bottom?: string;
  snow?: number; // 0..1 portion of the peaks covered by snow
  light?: number; // side lighting strength
  peakBias?: number;
}

/** Mountain range silhouette with optional snow caps and directional ridge lighting. */
export function mountainRange(ctx: Ctx, rng: Rng, W: number, H: number, o: RangeOpts): Float32Array {
  const n = 512;
  const prof = ridgeProfile(rng, n, o.rough ?? 0.55);
  const ys = new Float32Array(n + 1);
  let min = Infinity;
  for (let i = 0; i <= n; i++) {
    const bias = o.peakBias ? Math.sin((i / n) * Math.PI) * o.peakBias : 0;
    ys[i] = o.baseY - (prof[i] + bias) * o.amp;
    min = Math.min(min, ys[i]);
  }
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let i = 0; i <= n; i++) ctx.lineTo((i / n) * W, ys[i]);
    ctx.lineTo(W, H);
    ctx.closePath();
  };
  path();
  if (typeof o.top === 'string' && o.bottom) {
    ctx.fillStyle = vGradient(ctx, 0, min, o.baseY + o.amp, [
      [0, o.top],
      [1, o.bottom],
    ]);
  } else ctx.fillStyle = o.top;
  ctx.fill();
  if (o.light) {
    // rocky surface: ridged noise lit from the upper left
    ctx.save();
    path();
    ctx.clip();
    const nz = new Noise2D(rng);
    const top = Math.max(0, min - 2);
    const bot = Math.min(H, o.baseY + o.amp);
    const e = 0.004;
    const L = o.light;
    paintField(ctx, W, H, (u, v) => {
      const f = (uu: number, vv: number) => nz.ridged(uu * 9, vv * 5, 5) + nz.fbm(uu * 30, vv * 30, 3) * 0.15;
      const dx = f(u + e, v) - f(u - e, v);
      const dy = f(u, v + e) - f(u, v - e);
      const lit = (-dx * 1.0 - dy * 0.6) * 9 * L;
      if (lit > 0) return [255, 238, 215, Math.min(0.5, lit * 0.6)];
      return [10, 12, 30, Math.min(0.55, -lit * 0.55)];
    }, 1000, { x: 0, y: top, w: W, h: bot - top });
    ctx.restore();
  }
  if (o.snow && o.snow > 0) {
    const snowLine = min + (o.baseY - min) * o.snow;
    ctx.save();
    path();
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(0, snowLine);
    for (let i = 0; i <= n; i += 4) {
      const x = (i / n) * W;
      ctx.lineTo(x, snowLine + Math.sin(i * 0.37) * o.amp * 0.05 + rng.range(-1, 1) * o.amp * 0.03);
    }
    ctx.lineTo(W, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fillStyle = vGradient(ctx, 0, min, snowLine, [
      [0, 'rgba(255,255,255,0.95)'],
      [1, 'rgba(225,235,250,0.75)'],
    ]);
    ctx.fill();
    ctx.restore();
  }
  return ys;
}

/** Smooth rolling hill line (sum of sines). */
export function hill(ctx: Ctx, rng: Rng, W: number, H: number, baseY: number, amp: number, fill: string | CanvasGradient): number[] {
  const k = [rng.range(1, 2.5), rng.range(2.5, 5), rng.range(5, 9)];
  const ph = [rng.range(0, 6), rng.range(0, 6), rng.range(0, 6)];
  const pts: number[] = [];
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let i = 0; i <= 200; i++) {
    const u = i / 200;
    const y = baseY - amp * (Math.sin(u * k[0] * Math.PI + ph[0]) * 0.6 + Math.sin(u * k[1] * Math.PI + ph[1]) * 0.28 + Math.sin(u * k[2] * Math.PI + ph[2]) * 0.12);
    pts.push(y);
    ctx.lineTo(u * W, y);
  }
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  return pts;
}

export function sampleLine(pts: ArrayLike<number>, u: number): number {
  const f = u * (pts.length - 1);
  const i = Math.max(0, Math.min(pts.length - 2, Math.floor(f)));
  const t = f - i;
  return pts[i] * (1 - t) + pts[i + 1] * t;
}

export function pine(ctx: Ctx, x: number, baseY: number, h: number, color: string): void {
  const w = h * 0.36;
  ctx.fillStyle = color;
  ctx.fillRect(x - w * 0.05, baseY - h * 0.15, w * 0.1, h * 0.17);
  const tiers = 4;
  for (let t = 0; t < tiers; t++) {
    const ty = baseY - h * 0.12 - (t * h * 0.88) / tiers;
    const tw = w * (1 - t / (tiers + 0.6));
    ctx.beginPath();
    ctx.moveTo(x - tw / 2, ty);
    ctx.quadraticCurveTo(x, ty - h * 0.08, x + tw / 2, ty);
    ctx.lineTo(x, ty - h * 0.42);
    ctx.closePath();
    ctx.fill();
  }
}

export function leafyTree(ctx: Ctx, rng: Rng, x: number, baseY: number, h: number, leaf: RGB, trunk: string, light = 0.15): void {
  ctx.fillStyle = trunk;
  const tw = h * 0.06;
  ctx.beginPath();
  ctx.moveTo(x - tw, baseY);
  ctx.lineTo(x - tw * 0.4, baseY - h * 0.55);
  ctx.lineTo(x + tw * 0.4, baseY - h * 0.55);
  ctx.lineTo(x + tw, baseY);
  ctx.fill();
  const cr = h * 0.28;
  const cy = baseY - h * 0.62;
  for (let i = 0; i < 14; i++) {
    const a = rng.next() * Math.PI * 2;
    const d = rng.next() * cr * 0.7;
    const bx = x + Math.cos(a) * d * 1.1;
    const by = cy + Math.sin(a) * d * 0.8;
    const r = cr * rng.range(0.35, 0.6);
    const lit = shade(leaf, ((cy - by) / cr) * light + rng.range(-0.05, 0.05));
    disc(ctx, bx, by, r, rgba(lit));
  }
}

/** Soft cumulus cloud from overlapping lit puffs. */
export function cloud(ctx: Ctx, rng: Rng, x: number, y: number, w: number, h: number, lit: RGB, shadow: RGB, alpha = 1): void {
  const puffs = 10 + Math.floor(w / Math.max(1, h)) * 4;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < puffs; i++) {
      const u = rng.next();
      const px = x + (u - 0.5) * w;
      const bulge = Math.sin(u * Math.PI);
      const py = y - rng.next() * h * 0.7 * bulge;
      const r = h * rng.range(0.25, 0.55) * (0.5 + bulge * 0.6);
      const g = ctx.createRadialGradient(px, py - r * 0.35, r * 0.1, px, py, r);
      const top = pass === 0 ? shadow : lit;
      g.addColorStop(0, rgba(top, alpha * (pass === 0 ? 0.55 : 0.5)));
      g.addColorStop(0.6, rgba(mix(top, shadow, 0.5), alpha * 0.28));
      g.addColorStop(1, rgba(shadow, 0));
      ctx.fillStyle = g;
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
    }
  }
}

/**
 * Volumetric looking clouds from fractal noise, lit from above (or from below at sunset).
 */
export function noiseClouds(
  ctx: Ctx, W: number, H: number, rng: Rng,
  o: { y0: number; y1: number; coverage: number; sx?: number; sy?: number; lit: RGB; shadow: RGB; alpha?: number; fromBelow?: boolean; warp?: number },
): void {
  const n = new Noise2D(rng);
  const sx = o.sx ?? 3.2;
  const sy = o.sy ?? 9;
  const a0 = o.alpha ?? 1;
  const warp = o.warp ?? 0.25;
  const y0 = o.y0 * H;
  const y1 = o.y1 * H;
  const dens = (u: number, v: number) => {
    const t = (v - o.y0) / (o.y1 - o.y0);
    const env = Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, t)))), 0.6);
    const w = n.fbm(u * 2 + 7, v * 2, 3) * warp;
    const d = n.fbm(u * sx + w, v * sy + w * 2, 6) * 1.5 + o.coverage - (1 - env) * 0.9;
    return d;
  };
  paintField(ctx, W, H, (u, v) => {
    const d = dens(u, v);
    if (d <= 0) return [0, 0, 0, 0];
    const a = Math.min(1, d / 0.35);
    const above = dens(u, v + (o.fromBelow ? 0.02 : -0.02));
    const l = Math.max(0, Math.min(1, 0.5 + (d - above) * 2.5 + (1 - a) * 0.25));
    const c = mix(o.shadow, o.lit, l);
    return [c[0], c[1], c[2], a * a0];
  }, 1100, { x: 0, y: y0, w: W, h: y1 - y0 });
}

export function mist(ctx: Ctx, W: number, y: number, h: number, color: RGB, a = 0.5): void {
  ctx.fillStyle = vGradient(ctx, 0, y - h, y + h, [
    [0, rgba(color, 0)],
    [0.5, rgba(color, a)],
    [1, rgba(color, 0)],
  ]);
  ctx.fillRect(0, y - h, W, h * 2);
}

/** Mirror everything above `horizon` into the water below with gentle ripples. */
export function reflect(ctx: Ctx, W: number, H: number, horizon: number, tint: RGB, tintA = 0.35, ripple = 1): void {
  const canvas = ctx.canvas as AnyCanvas;
  const snap = makeCanvas(W, horizon);
  ctx2d(snap).drawImage(canvas as CanvasImageSource, 0, 0, W, horizon, 0, 0, W, horizon);
  const strip = Math.max(1, Math.round(H / 600));
  const s = W / 1000;
  // strips are drawn a little wider than the picture so the ripple offset never opens a gap at
  // the left or right edge
  const pad = 8 * s * ripple + 1;
  const span = Math.max(1, horizon - strip);
  for (let y = horizon; y < H; y += strip) {
    const d = y - horizon;
    // water deeper than the sky is tall bounces back into the picture instead of stopping
    let srcY = horizon - d - strip;
    if (srcY < 0) srcY = Math.min(span, -srcY) % span;
    const off = Math.sin(d * 0.08 / s + Math.sin(d * 0.013 / s) * 3) * (1 + d / (H - horizon) * 6) * s * ripple;
    ctx.globalAlpha = 0.85 - (d / (H - horizon)) * 0.35;
    ctx.drawImage(snap as CanvasImageSource, 0, srcY, W, strip, off - pad, y, W + 2 * pad, strip);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = vGradient(ctx, 0, horizon, H, [
    [0, rgba(tint, tintA * 0.6)],
    [1, rgba(tint, Math.min(1, tintA * 1.6))],
  ]);
  ctx.fillRect(0, horizon, W, H - horizon);
  // shimmer lines
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 160; i++) {
    const yy = horizon + Math.pow(i / 160, 1.6) * (H - horizon);
    const len = (20 + (i % 7) * 18) * s * (1 + (yy - horizon) / (H - horizon) * 2);
    const xx = ((i * 7919) % 1000) / 1000 * W;
    ctx.fillStyle = `rgba(255,255,255,${0.035 + (i % 5) * 0.006})`;
    ctx.fillRect(xx, yy, len, Math.max(1, s * 0.8));
  }
  ctx.globalCompositeOperation = 'source-over';
}

const grainCache = new Map<number, AnyCanvas>();
/** Subtle film grain / paper texture – makes flat procedural shapes feel painterly. */
export function grain(ctx: Ctx, W: number, H: number, amount = 0.05, seed = 1): void {
  const size = 256;
  let tile = grainCache.get(seed);
  if (!tile) {
    tile = makeCanvas(size, size);
    const x = ctx2d(tile);
    const img = x.createImageData(size, size);
    const r = new Rng(seed);
    for (let i = 0; i < size * size; i++) {
      const v = r.next() * 255;
      img.data[i * 4] = v;
      img.data[i * 4 + 1] = v;
      img.data[i * 4 + 2] = v;
      img.data[i * 4 + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    grainCache.set(seed, tile);
  }
  ctx.save();
  ctx.globalAlpha = amount;
  ctx.globalCompositeOperation = 'overlay';
  const scale = Math.max(1, W / 1600);
  const pat = ctx.createPattern(tile as CanvasImageSource, 'repeat');
  if (pat) {
    ctx.scale(scale, scale);
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, W / scale, H / scale);
  }
  ctx.restore();
}

export function vignette(ctx: Ctx, W: number, H: number, strength = 0.35): void {
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

export function lightRays(ctx: Ctx, rng: Rng, W: number, H: number, x: number, y: number, color: RGB, count = 9, alpha = 0.12): void {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < count; i++) {
    const a = Math.PI / 2 + rng.range(-0.55, 0.55);
    const w = rng.range(0.02, 0.07);
    const len = H * 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a - w) * len, y + Math.sin(a - w) * len);
    ctx.lineTo(x + Math.cos(a + w) * len, y + Math.sin(a + w) * len);
    ctx.closePath();
    const g = ctx.createLinearGradient(x, y, x, y + len * 0.7);
    g.addColorStop(0, rgba(color, alpha * rng.range(0.6, 1.3)));
    g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g;
    ctx.fill();
  }
  ctx.restore();
  void W;
}

/** Fireflies / bokeh / sparkles. */
export function sparkles(ctx: Ctx, rng: Rng, W: number, H: number, n: number, color: RGB, rMin: number, rMax: number, area = { x0: 0, y0: 0, x1: 1, y1: 1 }): void {
  const s = W / 1000;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const x = (area.x0 + rng.next() * (area.x1 - area.x0)) * W;
    const y = (area.y0 + rng.next() * (area.y1 - area.y0)) * H;
    const r = rng.range(rMin, rMax) * s;
    glow(ctx, x, y, r * 5, color, rng.range(0.25, 0.6));
    disc(ctx, x, y, r * 0.6, rgba(shade(color, 0.7), 0.9));
  }
  ctx.restore();
}

export function polygon(ctx: Ctx, pts: [number, number][], fill: string | CanvasGradient): void {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export interface Palette {
  sky: string[];
  sun: RGB;
  halo: RGB;
  far: RGB;
  near: RGB;
  water: RGB;
}

export const SKY_PALETTES: Palette[] = [
  // golden sunset
  { sky: ['#1b2a5a', '#5b4b8a', '#e0738a', '#ffb36b', '#ffe3a3'], sun: hex('#fff1c1'), halo: hex('#ffb35c'), far: hex('#7a5c8e'), near: hex('#2c2240'), water: hex('#2c2a55') },
  // morning blue
  { sky: ['#4f8fd8', '#7fb6ec', '#b8dcf6', '#e8f4fb', '#fff6e4'], sun: hex('#ffffff'), halo: hex('#fff0c8'), far: hex('#8fb3d1'), near: hex('#2f5e4e'), water: hex('#3a77a8') },
  // pink dusk
  { sky: ['#2b1d4e', '#6a3a7a', '#c45d8f', '#f59ab0', '#ffd5c2'], sun: hex('#ffe6d6'), halo: hex('#ff8fab'), far: hex('#8a5a8f'), near: hex('#33203f'), water: hex('#3b2550') },
  // teal twilight
  { sky: ['#0c1d36', '#17446a', '#2f7f9a', '#8cc7c0', '#f4e2b8'], sun: hex('#fff4d0'), halo: hex('#ffd890'), far: hex('#3f6f86'), near: hex('#122a38'), water: hex('#16435a') },
  // fiery
  { sky: ['#230b1f', '#6e1a32', '#c9372c', '#f57d2b', '#ffd36b'], sun: hex('#fff0b0'), halo: hex('#ff7b2b'), far: hex('#7b2e3b'), near: hex('#2a0e1c'), water: hex('#3e1426') },
  // lavender day
  { sky: ['#6a7fd6', '#9aa8ea', '#c9c4f2', '#f2dcef', '#fff1e6'], sun: hex('#ffffff'), halo: hex('#ffe3f0'), far: hex('#9b9bd0'), near: hex('#47507a'), water: hex('#5d6fb8') },
];

export function skyStops(p: Palette, horizon = 1): [number, string][] {
  return p.sky.map((c, i) => [(i / (p.sky.length - 1)) * horizon, c] as [number, string]);
}

/**
 * Heightfield terrain renderer (voxel-space column marching) with directional light and
 * distance haze. Draws only the terrain, leaving the sky untouched.
 */
export function voxelTerrain(
  ctx: Ctx,
  W: number,
  H: number,
  o: {
    horizon: number; // 0..1
    camH: number;
    focal: number; // in screen heights
    zNear: number;
    zFar: number;
    height: (x: number, z: number) => number;
    /** optional analytic gradient [dh/dx, dh/dz] (avoids shading noise at sharp crests) */
    grad?: (x: number, z: number) => [number, number];
    color: (x: number, z: number, light: number, h: number) => RGB;
    light: [number, number, number];
    haze: RGB;
    hazeDist: number;
    maxW?: number;
  },
): void {
  // close to output resolution so crests stay crisp at 4K (upscaling showed stair-stepped ridges)
  const fw = Math.min(o.maxW ?? 3200, Math.round(W / 1.2));
  const fh = Math.round((fw * H) / W);
  const c = makeCanvas(fw, fh);
  const x2 = ctx2d(c);
  const img = x2.createImageData(fw, fh);
  const d = img.data;
  const hz = o.horizon * fh;
  const focal = o.focal * fh;
  const L = o.light;
  const ll = Math.hypot(L[0], L[1], L[2]);
  const lx = L[0] / ll;
  const ly = L[1] / ll;
  const lz = L[2] / ll;
  const aspect = W / H;
  for (let i = 0; i < fw; i++) {
    const u = (i + 0.5) / fw - 0.5;
    let ybuf = fh;
    let z = o.zNear;
    while (z < o.zFar && ybuf > 0) {
      const x = u * aspect * z / o.focal;
      const h = o.height(x, z);
      const sy = Math.floor(hz + ((o.camH - h) / z) * focal);
      if (sy < ybuf) {
        let dx: number;
        let dz: number;
        if (o.grad) [dx, dz] = o.grad(x, z);
        else {
          const e = 0.02 * Math.max(1, z * 0.05);
          // forward differences reuse h: half the height evaluations of central ones
          dx = (o.height(x + e, z) - h) / e;
          dz = (o.height(x, z + e) - h) / e;
        }
        const nl = Math.hypot(dx, 1, dz);
        const lit = Math.max(0, (-dx * lx + ly - dz * lz) / nl);
        let col = o.color(x, z, lit, h);
        const f = 1 - Math.exp(-z / o.hazeDist);
        col = mix(col, o.haze, f);
        const top = Math.max(0, sy);
        for (let y = top; y < ybuf; y++) {
          const p = (y * fw + i) * 4;
          d[p] = col[0];
          d[p + 1] = col[1];
          d[p + 2] = col[2];
          d[p + 3] = 255;
        }
        ybuf = top;
      }
      z += Math.max(0.01, z * 0.0032);
    }
  }
  x2.putImageData(img, 0, 0);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  (ctx as CanvasRenderingContext2D).imageSmoothingQuality = 'high';
  ctx.drawImage(c as CanvasImageSource, 0, 0, W, H);
  ctx.restore();
}

/**
 * Distant alpine panorama as a lit heightfield: ridged peaks rising behind a flat plain at the
 * horizon, rock flanks, snow above a ragged snow line and forest at the foot, all fading into
 * the haze colour. Meant to be covered by nearer hills drawn afterwards.
 */
export function alpineRange(
  ctx: Ctx,
  W: number,
  H: number,
  rng: Rng,
  o: { horizon: number; haze: RGB; sunSide?: number; height?: number; forest?: RGB; plain?: RGB; lightCol?: RGB; shadowCol?: RGB; hazeDist?: number },
): void {
  const n = new Noise2D(rng);
  const smooth = (e0: number, e1: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  const amp = o.height ?? 1;
  const ridge = (x: number, z: number) => {
    let sum = 0;
    let a = 0.5;
    let f = 1;
    for (let i = 0; i < 5; i++) {
      const v = n.noise(x * f, z * f);
      const r = 1 - Math.sqrt(v * v + 0.004);
      sum += r * r * a;
      a *= 0.5;
      f *= 2.03;
    }
    return sum;
  };
  const height = (x: number, z: number) =>
    smooth(90, 280, z) * (ridge(x * 0.012, z * 0.012) * 60 + n.fbm(x * 0.004, z * 0.004, 2) * 20) * amp - 2;
  const forest = o.forest ?? [46, 80, 60];
  const plain = o.plain ?? [110, 150, 90];
  const lightCol = o.lightCol ?? [255, 253, 250];
  const shadowCol = o.shadowCol ?? [150, 170, 215];
  voxelTerrain(ctx, W, H, {
    horizon: o.horizon,
    camH: 3,
    focal: 1,
    zNear: 30,
    zFar: 400,
    height,
    light: [o.sunSide ?? 0.6, 0.6, -0.45],
    color: (x, z, lit, h) => {
      const rough = n.noise(x * 0.1, z * 0.1);
      if (h < 0) return mix(shade(plain, -0.2), plain, lit);
      const rock = mix(mix([40, 44, 58], shadowCol, 0.3), mix([128, 120, 118], lightCol, 0.22), Math.min(1, lit * 1.15));
      const snow = smooth(-0.2, 0.25, (h - 28 * amp) * 0.08 + (lit - 0.6) * 1.2 + rough * 0.3);
      const trees = smooth(18 * amp, 9 * amp, h + rough * 4);
      const wood = mix(shade(forest, -0.35), shade(forest, 0.2), Math.min(1, lit * 1.2));
      const base = mix(rock, wood, trees);
      return mix(base, mix(mix([150, 170, 215], shadowCol, 0.4), mix([255, 253, 250], lightCol, 0.35), Math.min(1, lit * 1.1)), snow * (1 - trees));
    },
    haze: o.haze,
    hazeDist: o.hazeDist ?? 150,
    maxW: 2000,
  });
}
