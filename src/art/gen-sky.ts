import { Rng } from '../core/rng';
import {
  type Ctx, SKY_PALETTES, skyStops, fillSky, sun, mountainRange, mist, reflect, pine, rgba, shade, mix, hex, alpineRange,
  vGradient, glow, stars, grain, vignette, Noise2D, paintField, noiseClouds, hslRgb, disc, hill,
} from './kit';

export function sunsetClouds(c: Ctx, W: number, H: number, rng: Rng): void {
  const p = rng.pick([SKY_PALETTES[0], SKY_PALETTES[2], SKY_PALETTES[4], SKY_PALETTES[3]]);
  const horizon = H * rng.range(0.72, 0.8);
  fillSky(c, W, H, skyStops(p), horizon);
  const sx = W * rng.range(0.3, 0.7);
  sun(c, sx, horizon - H * 0.03, W * 0.035, p.sun, p.halo);
  // high cirrus + dramatic lower clouds lit from below
  noiseClouds(c, W, H, rng, { y0: 0.0, y1: 0.35, coverage: -0.05, sx: 2.2, sy: 12, lit: shade(p.halo, 0.35), shadow: mix(hex(p.sky[1]), p.near, 0.3), alpha: 0.9, fromBelow: true, warp: 0.5 });
  noiseClouds(c, W, H, rng, { y0: 0.25, y1: 0.68, coverage: 0.05, sx: 3, sy: 7, lit: shade(p.halo, 0.2), shadow: mix(p.far, p.near, 0.4), alpha: 0.95, fromBelow: true });
  glow(c, sx, horizon, W * 0.4, p.halo, 0.25);
  // sea
  c.fillStyle = vGradient(c, 0, horizon, H, [[0, rgba(mix(p.water, p.halo, 0.25))], [1, rgba(shade(p.water, -0.4))]]);
  c.fillRect(0, horizon, W, H - horizon);
  reflect(c, W, H, horizon, p.water, 0.25, 1.5);
  // sun glitter path
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 500; i++) {
    const t = Math.pow(rng.next(), 1.5);
    const y = horizon + t * (H - horizon);
    const spread = W * (0.02 + t * 0.12);
    const x = sx + rng.gauss() * spread * 0.5;
    c.fillStyle = rgba(p.sun, rng.range(0.1, 0.45) * (1 - t * 0.5));
    c.fillRect(x, y, W * rng.range(0.004, 0.02) * (0.5 + t), Math.max(1, H * 0.0015));
  }
  c.restore();
  // distant headland
  c.fillStyle = rgba(shade(p.near, -0.2));
  c.beginPath();
  c.moveTo(W * 0.72, horizon + 1);
  c.bezierCurveTo(W * 0.8, horizon - H * 0.05, W * 0.9, horizon - H * 0.07, W, horizon - H * 0.06);
  c.lineTo(W, horizon + 1);
  c.fill();
  grain(c, W, H, 0.04, 8);
  vignette(c, W, H, 0.3);
}

export function aurora(c: Ctx, W: number, H: number, rng: Rng): void {
  fillSky(c, W, H, [[0, '#02040f'], [0.5, '#071a33'], [1, '#0f3a4a']], H * 0.7);
  stars(c, rng, W, H, 1400, 0.75);
  const n = new Noise2D(rng);
  const hueA = rng.pick([140, 150, 165]);
  const hueB = rng.pick([280, 300, 320, 190]);
  const base = rng.range(0.4, 0.52);
  // aurora curtains: vertical rays along a meandering band
  c.save();
  c.globalCompositeOperation = 'lighter';
  paintField(c, W, H, (u, v) => {
    const curve = base + n.fbm(u * 1.6, 0.3, 4) * 0.22;
    const d = curve - v; // above the lower edge
    if (d < -0.01) return [0, 0, 0, 0];
    const rays = 0.55 + 0.45 * n.noise(u * 60, v * 1.5 + n.noise(u * 3, 0) * 2);
    const fold = 0.6 + 0.4 * n.fbm(u * 5 + 3, v * 2, 3);
    const h = Math.exp(-Math.max(0, d) / 0.18) * Math.min(1, (d + 0.01) / 0.015);
    const k = Math.max(0, Math.min(1, d / 0.3));
    const col = mix(hslRgb(hueA, 90, 55), hslRgb(hueB, 80, 55), k);
    return [col[0], col[1], col[2], Math.max(0, h * rays * fold * 0.95)];
  }, 1200, { x: 0, y: 0, w: W, h: H * 0.75 });
  c.restore();
  const horizon = H * 0.74;
  mountainRange(c, rng, W, H, { baseY: horizon - H * 0.02, amp: H * 0.12, top: '#22324a', bottom: '#0b1420', snow: 0.45, rough: 0.55, light: 0.5 });
  c.fillStyle = '#060b12';
  for (let x = 0; x < W; x += W * rng.range(0.005, 0.012)) pine(c, x, horizon + H * 0.005, H * rng.range(0.03, 0.07), '#060b12');
  c.fillRect(0, horizon - 2, W, H * 0.01);
  reflect(c, W, H, horizon + H * 0.004, [5, 20, 30], 0.3, 0.6);
  grain(c, W, H, 0.04, 9);
  vignette(c, W, H, 0.35);
}

export function milkyWay(c: Ctx, W: number, H: number, rng: Rng): void {
  fillSky(c, W, H, [[0, '#03040c'], [0.6, '#0b1430'], [1, '#2a2a4a']], H);
  const n = new Noise2D(rng);
  const ang = rng.range(-0.9, -0.4);
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  const off = rng.range(-0.1, 0.1);
  const aspect = W / H;
  // galactic band with dust lanes
  c.save();
  c.globalCompositeOperation = 'lighter';
  paintField(c, W, H, (u, v) => {
    const x = (u - 0.5) * aspect;
    const y = v - 0.5;
    const d = x * sa - y * ca + off; // distance to band axis
    const along = x * ca + y * sa;
    const band = Math.exp(-(d * d) / 0.012);
    const clump = 0.6 + 0.5 * n.fbm(along * 6, d * 10, 5);
    const dust = Math.max(0, n.fbm(along * 4 + 9, d * 14, 5) * 1.8 + 0.1) * Math.exp(-(d * d) / 0.004);
    const v2 = Math.max(0, band * clump - dust * 0.9);
    const core = Math.exp(-Math.pow(along - 0.1, 2) / 0.08);
    const col = mix([150, 170, 255], [255, 210, 170], core * 0.8);
    return [col[0], col[1], col[2], Math.min(1, v2 * (0.55 + core * 0.6))];
  }, 1300);
  c.restore();
  stars(c, rng, W, H, 2600, 1);
  // dense micro stars in the band
  c.save();
  for (let i = 0; i < 3500; i++) {
    const along = rng.range(-1, 1) * aspect;
    const d = rng.gauss() * 0.06;
    const x = (along * ca + d * sa + 0.5 * aspect - off * sa) / aspect;
    const y = along * sa - d * ca + 0.5 + off * ca;
    disc(c, x * W, y * H, rng.range(0.2, 0.7) * (W / 1000), `rgba(255,255,255,${rng.range(0.3, 0.9)})`);
  }
  c.restore();
  glow(c, W * 0.5, H, W * 0.6, [60, 60, 120], 0.25);
  // foreground silhouette with lone tree and tent glow
  hill(c, rng, W, H, H * 0.88, H * 0.05, '#05060c');
  const tx = W * rng.range(0.15, 0.85);
  c.strokeStyle = '#05060c';
  c.lineCap = 'round';
  const branch = (x: number, y: number, a: number, len: number, w: number, depth: number) => {
    const x2 = x + Math.cos(a) * len;
    const y2 = y + Math.sin(a) * len;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x2, y2);
    c.stroke();
    if (depth > 0) {
      branch(x2, y2, a - rng.range(0.25, 0.6), len * rng.range(0.65, 0.8), w * 0.68, depth - 1);
      branch(x2, y2, a + rng.range(0.25, 0.6), len * rng.range(0.65, 0.8), w * 0.68, depth - 1);
    }
  };
  branch(tx, H * 0.86, -Math.PI / 2, H * 0.11, W * 0.008, 8);
  const tentX = tx + W * rng.sign() * 0.12;
  glow(c, tentX, H * 0.86, W * 0.08, [255, 170, 80], 0.5);
  c.fillStyle = '#ffb35c';
  c.beginPath();
  c.moveTo(tentX - W * 0.025, H * 0.875);
  c.lineTo(tentX, H * 0.835);
  c.lineTo(tentX + W * 0.025, H * 0.875);
  c.fill();
  grain(c, W, H, 0.05, 10);
  vignette(c, W, H, 0.3);
}

export function cloudSea(c: Ctx, W: number, H: number, rng: Rng): void {
  const p = rng.pick(SKY_PALETTES);
  fillSky(c, W, H, skyStops(p), H * 0.6);
  const sx = W * rng.range(0.2, 0.8);
  sun(c, sx, H * rng.range(0.3, 0.45), W * 0.03, p.sun, p.halo);
  noiseClouds(c, W, H, rng, { y0: 0.0, y1: 0.3, coverage: -0.2, sx: 2, sy: 14, lit: shade(p.halo, 0.4), shadow: mix(hex(p.sky[1]), p.far, 0.4), alpha: 0.7 });
  alpineRange(c, W, H, rng, {
    horizon: 0.64,
    haze: mix(hex(p.sky[3]), p.far, 0.25),
    sunSide: (sx / W - 0.5) * -2,
    height: rng.range(1.6, 2),
    hazeDist: 300,
    lightCol: p.halo,
    shadowCol: p.far,
    forest: shade(p.near, 0.2),
    plain: mix(p.far, hex(p.sky[3]), 0.5),
  });
  // sea of clouds hiding the valleys
  noiseClouds(c, W, H, rng, { y0: 0.5, y1: 1.05, coverage: 0.35, sx: 2.5, sy: 6, lit: shade(p.halo, 0.6), shadow: mix(p.far, hex(p.sky[2]), 0.5), alpha: 1 });
  mist(c, W, H * 0.6, H * 0.06, shade(p.halo, 0.5), 0.35);
  mountainRange(c, rng, W, H, { baseY: H * 0.88, amp: H * 0.12, top: rgba(mix(shade(p.near, 0.15), p.far, 0.3)), bottom: rgba(p.near), rough: 0.45 });
  noiseClouds(c, W, H, rng, { y0: 0.8, y1: 1.1, coverage: 0.2, sx: 3, sy: 8, lit: shade(p.halo, 0.6), shadow: mix(p.far, hex(p.sky[2]), 0.5), alpha: 0.85 });
  grain(c, W, H, 0.04, 11);
  vignette(c, W, H, 0.28);
}
