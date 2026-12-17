import { Rng } from '../core/rng';
import {
  type Ctx, type RGB, fillSky, sun, mist, rgba, shade, mix, vGradient, glow, grain, vignette,
  noiseClouds, hslRgb, disc, hill, sampleLine, lightRays, leafyTree, alpineRange,
} from './kit';

export function forestRays(c: Ctx, W: number, H: number, rng: Rng): void {
  const hue = rng.range(90, 150);
  const warm = rng.chance(0.5);
  const fog: RGB = warm ? [250, 225, 170] : [205, 230, 215];
  fillSky(c, W, H, [[0, rgba(shade(fog, 0.2))], [1, rgba(mix(fog, hslRgb(hue, 30, 40), 0.4))]]);
  const lx = W * rng.range(0.3, 0.7);
  glow(c, lx, -H * 0.05, W * 0.6, [255, 250, 220], 0.7);
  // trunks in depth layers
  for (let l = 0; l < 6; l++) {
    const t = l / 5;
    const col = mix(fog, hslRgb(hue, 30 + t * 15, 12 + (1 - t) * 10), 0.25 + t * 0.75);
    const count = 14 - l;
    for (let i = 0; i < count; i++) {
      const x = rng.next() * W;
      const w = W * (0.006 + t * t * 0.045) * rng.range(0.7, 1.3);
      c.fillStyle = vGradient(c, 0, 0, H, [[0, rgba(col, 0.9)], [1, rgba(shade(col, -0.2))]]);
      c.beginPath();
      c.moveTo(x - w / 2, -2);
      c.bezierCurveTo(x - w * 0.4, H * 0.4, x - w * 0.6, H * 0.7, x - w * 0.9, H + 2);
      c.lineTo(x + w * 0.9, H + 2);
      c.bezierCurveTo(x + w * 0.6, H * 0.7, x + w * 0.4, H * 0.4, x + w / 2, -2);
      c.fill();
      if (t > 0.5) {
        // bark highlight on the lit side
        c.fillStyle = rgba(shade(col, 0.25), 0.35);
        c.fillRect(x + (lx > x ? w * 0.15 : -w * 0.4), 0, w * 0.22, H);
      }
    }
    mist(c, W, H * (0.75 - t * 0.1), H * 0.12, fog, 0.25 * (1 - t));
  }
  lightRays(c, rng, W, H, lx, -H * 0.1, [255, 245, 210], 12, 0.16);
  // forest floor with ferns
  const floor = hill(c, rng, W, H, H * 0.86, H * 0.02, vGradient(c, 0, H * 0.8, H, [[0, rgba(hslRgb(hue, 35, 30))], [1, rgba(hslRgb(hue, 40, 12))]]));
  for (let i = 0; i < 160; i++) {
    const u = rng.next();
    const y = sampleLine(floor, u) + rng.range(0, 0.15) * H;
    const len = H * rng.range(0.03, 0.09) * (y / H);
    const fcol = hslRgb(hue + rng.range(-15, 15), 50, rng.range(20, 40));
    c.strokeStyle = rgba(fcol);
    c.lineWidth = Math.max(1, W * 0.0015);
    for (let f = 0; f < 6; f++) {
      const a = -Math.PI / 2 + rng.range(-1.1, 1.1);
      c.beginPath();
      c.moveTo(u * W, y);
      c.quadraticCurveTo(u * W + Math.cos(a) * len * 0.6, y + Math.sin(a) * len, u * W + Math.cos(a) * len * 1.2, y + Math.sin(a) * len * 0.6);
      c.stroke();
    }
  }
  // floating dust in the light
  for (let i = 0; i < 260; i++) disc(c, lx + rng.gauss() * W * 0.2, rng.next() * H * 0.8, rng.range(0.4, 1.6) * (W / 1000), `rgba(255,250,220,${rng.range(0.2, 0.7)})`);
  grain(c, W, H, 0.05, 12);
  vignette(c, W, H, 0.35);
}

function flower(c: Ctx, x: number, y: number, r: number, petals: number, col: RGB, center: RGB, rot: number): void {
  for (let i = 0; i < petals; i++) {
    const a = rot + (i / petals) * Math.PI * 2;
    c.save();
    c.translate(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.35);
    c.rotate(a);
    c.beginPath();
    c.ellipse(0, 0, r * 0.55, r * 0.26, 0, 0, Math.PI * 2);
    const g = c.createLinearGradient(-r * 0.5, 0, r * 0.5, 0);
    g.addColorStop(0, rgba(shade(col, -0.15)));
    g.addColorStop(1, rgba(shade(col, 0.25)));
    c.fillStyle = g;
    c.fill();
    c.restore();
  }
  disc(c, x, y, r * 0.22, rgba(center));
}

export function flowerMeadow(c: Ctx, W: number, H: number, rng: Rng): void {
  fillSky(c, W, H, [[0, '#4d8fe0'], [0.6, '#a9d5f7'], [1, '#f6f4e6']], H * 0.45);
  noiseClouds(c, W, H, rng, { y0: 0.0, y1: 0.38, coverage: -0.1, lit: [255, 255, 255], shadow: [170, 190, 220] });
  sun(c, W * rng.range(0.1, 0.9), H * 0.1, W * 0.02, [255, 255, 240], [255, 245, 200]);
  alpineRange(c, W, H, rng, { horizon: 0.46, haze: [196, 214, 238], sunSide: rng.range(-1, 1), height: rng.range(0.55, 0.75) });
  hill(c, rng, W, H, H * 0.49, H * 0.025, vGradient(c, 0, H * 0.46, H * 0.56, [[0, '#9cc07a'], [1, '#7fae5a']]));
  const meadow = hill(c, rng, W, H, H * 0.55, H * 0.03, vGradient(c, 0, H * 0.5, H, [[0, '#86c060'], [1, '#2f6b2a']]));
  for (let i = 0; i < 18; i++) {
    const u = rng.next();
    leafyTree(c, rng, u * W, sampleLine(meadow, u) + H * 0.005, H * rng.range(0.04, 0.08), [60, 110, 50], '#3b2a1e', 0.25);
  }
  const palette = rng.pick<number[]>([
    [0, 50, 280, 330],
    [45, 55, 30, 10],
    [200, 260, 300, 330],
    [0, 20, 45, 60],
  ]);
  // flowers drawn back to front, growing with depth
  const N = 2600;
  const ys: number[] = [];
  for (let i = 0; i < N; i++) ys.push(H * (0.55 + Math.pow(rng.next(), 0.6) * 0.47));
  ys.sort((a, b) => a - b);
  for (const y of ys) {
    const depth = (y - H * 0.55) / (H * 0.45);
    const x = rng.next() * W;
    const r = W * (0.002 + depth * depth * 0.018);
    c.strokeStyle = rgba(hslRgb(110, 45, 25 + depth * 10));
    c.lineWidth = Math.max(0.6, r * 0.12);
    c.beginPath();
    c.moveTo(x, y + r * 4);
    c.lineTo(x + rng.range(-1, 1) * r, y);
    c.stroke();
    const col = hslRgb(rng.pick(palette) + rng.range(-8, 8), 80, rng.range(55, 75));
    flower(c, x, y, r, rng.int(5, 8), col, [250, 210, 60], rng.next() * 6);
  }
  // grass blades in front
  for (let i = 0; i < 900; i++) {
    const x = rng.next() * W;
    const y = H * rng.range(0.9, 1.02);
    const h = H * rng.range(0.03, 0.09);
    c.strokeStyle = rgba(hslRgb(rng.range(85, 120), 50, rng.range(20, 40)), 0.8);
    c.lineWidth = Math.max(1, W * 0.0018);
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + rng.range(-1, 1) * h * 0.3, y - h * 0.6, x + rng.range(-1, 1) * h * 0.5, y - h);
    c.stroke();
  }
  grain(c, W, H, 0.035, 13);
  vignette(c, W, H, 0.22);
}

export function autumnLane(c: Ctx, W: number, H: number, rng: Rng): void {
  fillSky(c, W, H, [[0, '#f4d9b0'], [1, '#e9a96b']]);
  const vx = W * rng.range(0.4, 0.6);
  const vy = H * 0.45;
  glow(c, vx, vy, W * 0.5, [255, 230, 170], 0.7);
  // ground
  c.fillStyle = vGradient(c, 0, vy, H, [[0, '#8b5a2b'], [1, '#4a2a14']]);
  c.fillRect(0, vy, W, H - vy);
  // path
  c.beginPath();
  c.moveTo(vx - W * 0.01, vy);
  c.lineTo(vx + W * 0.01, vy);
  c.lineTo(W * 0.75, H);
  c.lineTo(W * 0.25, H);
  c.closePath();
  c.fillStyle = vGradient(c, 0, vy, H, [[0, '#e8c99a'], [1, '#a77a4c']]);
  c.fill();
  // trees receding on both sides
  const hues = [10, 22, 35, 45, 5];
  for (let i = 28; i >= 0; i--) {
    const t = i / 28; // 1 far → 0 near
    const d = Math.pow(1 - t, 1.8);
    for (const side of [-1, 1]) {
      const x = vx + side * (W * 0.02 + d * W * 0.55) + rng.range(-0.01, 0.01) * W;
      const base = vy + d * H * 0.6;
      const h = H * (0.08 + d * 0.9);
      const col = mix(hslRgb(rng.pick(hues), 85, 50), [250, 225, 180], t * 0.6);
      leafyTree(c, rng, x, base, h, col, rgba(mix([60, 35, 20], [230, 200, 160], t * 0.7)), 0.3);
    }
  }
  lightRays(c, rng, W, H, vx, vy - H * 0.3, [255, 230, 170], 10, 0.12);
  // fallen leaves
  for (let i = 0; i < 1600; i++) {
    const y = vy + Math.pow(rng.next(), 0.7) * (H - vy);
    const x = rng.next() * W;
    const s = (W / 1000) * (1 + ((y - vy) / (H - vy)) * 5);
    c.save();
    c.translate(x, y);
    c.rotate(rng.next() * 6);
    c.fillStyle = rgba(hslRgb(rng.pick(hues), 80, rng.range(35, 60)), 0.9);
    c.beginPath();
    c.ellipse(0, 0, s * 2, s, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
  // leaves in the air
  for (let i = 0; i < 120; i++) disc(c, rng.next() * W, rng.next() * H * 0.8, rng.range(1, 3) * (W / 1000), rgba(hslRgb(rng.pick(hues), 85, 55), 0.85));
  grain(c, W, H, 0.05, 14);
  vignette(c, W, H, 0.35);
}

export function cherryBlossom(c: Ctx, W: number, H: number, rng: Rng): void {
  const dusk = rng.chance(0.4);
  fillSky(c, W, H, dusk ? [[0, '#5b4a8a'], [0.6, '#e9a3b8'], [1, '#ffd9c7']] : [[0, '#8ec5f2'], [0.6, '#d8ecfb'], [1, '#fbeef0']], H * 0.75);
  sun(c, W * rng.range(0.55, 0.85), H * rng.range(0.15, 0.3), W * 0.04, [255, 250, 245], dusk ? [255, 160, 170] : [255, 230, 235]);
  // iconic cone volcano
  const mx = W * rng.range(0.3, 0.6);
  c.beginPath();
  c.moveTo(mx - W * 0.45, H * 0.75);
  c.quadraticCurveTo(mx - W * 0.12, H * 0.5, mx - W * 0.04, H * 0.3);
  c.lineTo(mx + W * 0.04, H * 0.3);
  c.quadraticCurveTo(mx + W * 0.12, H * 0.5, mx + W * 0.45, H * 0.75);
  c.closePath();
  c.fillStyle = vGradient(c, 0, H * 0.3, H * 0.75, [[0, dusk ? '#7b6aa0' : '#7d98c4'], [1, dusk ? '#b892b5' : '#b9cbe6']]);
  c.fill();
  c.save();
  c.clip();
  c.beginPath();
  c.moveTo(mx - W * 0.2, H * 0.5);
  for (let i = 0; i <= 20; i++) c.lineTo(mx - W * 0.2 + (i / 20) * W * 0.4, H * (0.4 + (i % 2) * 0.03 + Math.abs(i - 10) * 0.006));
  c.lineTo(mx + W * 0.2, H * 0.25);
  c.lineTo(mx - W * 0.2, H * 0.25);
  c.fillStyle = '#ffffff';
  c.fill();
  c.restore();
  mist(c, W, H * 0.72, H * 0.06, dusk ? [255, 210, 220] : [240, 245, 255], 0.6);
  // lake
  c.fillStyle = vGradient(c, 0, H * 0.75, H, [[0, dusk ? '#b48fb0' : '#9cc3e4'], [1, dusk ? '#4b3a66' : '#3d6f9a']]);
  c.fillRect(0, H * 0.75, W, H * 0.25);
  // pagoda silhouette
  const px = W * rng.pick([0.15, 0.82]);
  c.fillStyle = dusk ? '#3a2340' : '#5a2f2f';
  for (let f = 0; f < 4; f++) {
    const y = H * 0.74 - f * H * 0.06;
    const w = W * (0.07 - f * 0.012);
    c.fillRect(px - w * 0.35, y - H * 0.045, w * 0.7, H * 0.045);
    c.beginPath();
    c.moveTo(px - w * 0.7, y - H * 0.04);
    c.quadraticCurveTo(px, y - H * 0.075, px + w * 0.7, y - H * 0.04);
    c.lineTo(px + w * 0.5, y - H * 0.055);
    c.lineTo(px - w * 0.5, y - H * 0.055);
    c.fill();
  }
  c.fillRect(px - W * 0.002, H * 0.74 - H * 0.32, W * 0.004, H * 0.08);
  // blossom branches from the top corners
  const pinkA: RGB = [255, 183, 205];
  const pinkB: RGB = [250, 140, 175];
  const branch = (x: number, y: number, a: number, len: number, w: number, depth: number) => {
    const x2 = x + Math.cos(a) * len;
    const y2 = y + Math.sin(a) * len;
    c.strokeStyle = '#3d2622';
    c.lineWidth = w;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo((x + x2) / 2 + rng.range(-1, 1) * len * 0.15, (y + y2) / 2 + rng.range(-1, 1) * len * 0.15, x2, y2);
    c.stroke();
    if (depth <= 3) {
      for (let i = 0; i < 9; i++) {
        const bx = x2 + rng.gauss() * len * 0.35;
        const by = y2 + rng.gauss() * len * 0.3;
        const r = W * rng.range(0.004, 0.009);
        const col = mix(pinkA, pinkB, rng.next());
        for (let k = 0; k < 5; k++) {
          const pa = (k / 5) * Math.PI * 2 + rng.next();
          disc(c, bx + Math.cos(pa) * r * 0.6, by + Math.sin(pa) * r * 0.6, r * 0.55, rgba(shade(col, rng.range(-0.05, 0.2)), 0.95));
        }
        disc(c, bx, by, r * 0.2, '#c2185b');
      }
    }
    if (depth > 0) {
      branch(x2, y2, a + rng.range(-0.7, -0.15), len * rng.range(0.6, 0.8), w * 0.65, depth - 1);
      branch(x2, y2, a + rng.range(0.15, 0.7), len * rng.range(0.6, 0.8), w * 0.65, depth - 1);
    }
  };
  branch(-W * 0.02, H * 0.02, rng.range(0.2, 0.45), W * 0.14, W * 0.018, 6);
  branch(W * 1.02, H * 0.05, Math.PI - rng.range(0.25, 0.5), W * 0.12, W * 0.015, 6);
  // drifting petals
  for (let i = 0; i < 300; i++) {
    c.save();
    c.translate(rng.next() * W, rng.next() * H);
    c.rotate(rng.next() * 6);
    c.fillStyle = rgba(pinkA, rng.range(0.6, 0.95));
    c.beginPath();
    c.ellipse(0, 0, W * 0.004, W * 0.0022, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
  grain(c, W, H, 0.035, 15);
  vignette(c, W, H, 0.22);
}
