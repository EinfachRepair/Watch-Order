/**
 * Second motif collection (all procedurally generated, original artwork).
 */
import { Rng } from '../core/rng';
import {
  type Ctx, type RGB, SKY_PALETTES, skyStops, fillSky, sun, mountainRange, mist, reflect, hill, sampleLine,
  rgba, shade, mix, hex, vGradient, leafyTree, disc, glow, stars, grain, vignette, Noise2D, paintField, hslRgb,
  noiseClouds, lightRays, sparkles, polygon, ridgeProfile,
} from './kit';

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const frac = (x: number) => x - Math.floor(x);
const hash = (i: number) => frac(Math.sin(i * 127.1 + 311.7) * 43758.5453);

// ───────────────────────── Landscapes ─────────────────────────

export function fjord(c: Ctx, W: number, H: number, rng: Rng): void {
  const p = rng.pick(SKY_PALETTES);
  const horizon = H * rng.range(0.58, 0.63);
  fillSky(c, W, H, skyStops(p), horizon);
  sun(c, W * rng.range(0.42, 0.58), horizon - H * rng.range(0.12, 0.24), W * 0.026, p.sun, p.halo);
  noiseClouds(c, W, H, rng, { y0: 0.02, y1: 0.4, coverage: rng.range(-0.2, 0.05), lit: shade(p.halo, 0.4), shadow: mix(p.far, hex(p.sky[1]), 0.5), alpha: 0.85 });
  mountainRange(c, rng, W, H, { baseY: horizon, amp: H * 0.12, top: rgba(mix(p.far, hex(p.sky[3]), 0.35)), snow: 0.35, rough: 0.55 });
  mist(c, W, horizon - H * 0.01, H * 0.04, hex(p.sky[3]), 0.45);
  const n = new Noise2D(rng);
  const dark = shade(mix(p.far, p.near, 0.65), -0.1);
  const lit = mix(shade(p.far, 0.15), p.halo, 0.25);
  const moss = mix(hslRgb(110, 30, 32), p.near, 0.35);
  for (const left of [true, false]) {
    const xEnd = W * rng.range(0.3, 0.4);
    const top = H * rng.range(0.04, 0.16);
    const prof = ridgeProfile(rng, 64, 0.55);
    const pts: [number, number][] = [[left ? 0 : W, top]];
    for (let i = 0; i <= 64; i++) {
      const u = i / 64;
      const y = top + (horizon - top) * Math.pow(u, 1.7) + prof[i] * H * 0.03 * (1 - u * 0.7);
      pts.push([left ? u * xEnd : W - u * xEnd, Math.min(horizon, y)]);
    }
    pts.push([left ? 0 : W, horizon]);
    c.save();
    polygon(c, pts, rgba(dark));
    c.clip();
    paintField(c, W, H, (u, v) => {
      const uu = (left ? u : 1 - u) * (W / H);
      const strata = Math.sin((v * 46 + uu * 18 + n.fbm(uu * 3, v * 3, 3) * 5) * 1.0);
      const r = n.fbm(uu * 9, v * 22, 5);
      const edge = 1 - clamp01(uu / ((xEnd / H) * 1.05));
      let col = mix(dark, lit, clamp01(0.35 + r * 0.9 + strata * 0.12 + edge * 0.25));
      const mossy = smooth(0.1, 0.35, n.fbm(uu * 5 + 9, v * 7, 4) + (v - 0.3) * 0.4);
      col = mix(col, moss, mossy * 0.6);
      return [col[0], col[1], col[2], 1];
    }, 900, { x: left ? 0 : W - xEnd, y: top - H * 0.05, w: xEnd, h: horizon - top + H * 0.05 });
    // waterfalls streaking down the wall
    const falls = rng.int(1, 2);
    for (let f = 0; f < falls; f++) {
      const u = rng.range(0.35, 0.7);
      const x = left ? u * xEnd : W - u * xEnd;
      const y0 = sampleLine(pts.slice(1, 66).map((q) => q[1]), u);
      c.strokeStyle = vGradient(c, 0, y0, horizon, [[0, 'rgba(255,255,255,0.75)'], [1, 'rgba(255,255,255,0.15)']]);
      for (let k = 0; k < 4; k++) {
        c.lineWidth = W * rng.range(0.0006, 0.0016);
        c.beginPath();
        c.moveTo(x + rng.range(-1, 1) * W * 0.002, y0);
        c.lineTo(x + rng.range(-1, 1) * W * 0.004, horizon);
        c.stroke();
      }
    }
    c.restore();
  }
  // a few red cabins on the shore
  const sx = W * rng.range(0.38, 0.46);
  for (let i = 0; i < rng.int(3, 6); i++) {
    const w = W * rng.range(0.006, 0.01);
    const x = sx + i * w * 1.6 + rng.range(-1, 1) * w * 0.3;
    const h = w * 0.7;
    const y = horizon - H * 0.002;
    c.fillStyle = rgba(rng.chance(0.75) ? [150, 38, 32] : [235, 230, 215]);
    c.fillRect(x, y - h, w, h);
    polygon(c, [[x - w * 0.12, y - h], [x + w / 2, y - h - w * 0.45], [x + w * 1.12, y - h]], '#2a2a2e');
  }
  reflect(c, W, H, horizon, p.water, 0.38);
  grain(c, W, H, 0.05, 21);
  vignette(c, W, H, 0.3);
}

export function riceTerraces(c: Ctx, W: number, H: number, rng: Rng): void {
  const warm = rng.chance(0.5);
  const skyC: RGB = warm ? hex('#fbe2b6') : hex('#d8ecf0');
  fillSky(c, W, H, warm ? [[0, '#e9a46a'], [0.5, '#f8d4a0'], [1, '#fff2dc']] : [[0, '#7fb2d8'], [0.6, '#cfe7ef'], [1, '#f2f7f0']], H * 0.38);
  if (warm) sun(c, W * rng.range(0.2, 0.8), H * 0.18, W * 0.03, [255, 248, 220], [255, 200, 130]);
  mountainRange(c, rng, W, H, { baseY: H * 0.3, amp: H * 0.12, top: rgba(mix(skyC, [70, 100, 110], 0.35)), rough: 0.55 });
  mist(c, W, H * 0.29, H * 0.05, skyC, 0.6);
  const n = new Noise2D(rng);
  const K = rng.range(3.2, 4.4);
  const hue = rng.range(78, 112);
  const ph = rng.range(0, 6);
  const top = 0.24;
  paintField(c, W, H, (u, v) => {
    const t = (v - top) / (1 - top);
    // terraces climb a hillside: bands run roughly horizontally, curving around the hill's spurs
    const spur = Math.sin(u * Math.PI * 1.6 + ph) * 0.55 + n.fbm(u * 2.2, t * 1.5, 4) * 0.9;
    const lv = K / (t + 0.18) + spur * (1.2 + t * 1.5);
    const b = Math.floor(lv);
    const f = lv - b;
    const bh = hash(b);
    const green = hslRgb(hue + (bh - 0.5) * 22, 50 + bh * 15, 42 - t * 10 + bh * 8);
    let col: RGB;
    if (f < 0.78) {
      if (bh < 0.35) {
        // flooded paddy mirroring the sky
        const shimmer = n.noise(u * 140, v * 30) * 0.1;
        col = mix(mix(skyC, green, 0.28), [255, 255, 255], 0.12 + shimmer + (0.78 - f) * 0.1);
      } else {
        const rice = n.noise(u * 260, v * 200) * 0.5 + n.noise(u * 70, v * 50) * 0.5;
        col = shade(green, rice * 0.2 + (0.4 - f) * 0.12);
      }
    } else if (f < 0.83) {
      col = shade(green, 0.3); // lit bund on the terrace edge
    } else {
      // retaining wall below the edge
      col = mix(shade(green, -0.42), [96, 74, 50], 0.35 + n.noise(u * 90, v * 90) * 0.15);
    }
    const haze = Math.pow(1 - t, 2.2) * 0.8;
    col = mix(col, skyC, haze);
    return [col[0], col[1], col[2], smooth(0, 0.05, t)];
  }, 1100, { x: 0, y: top * H, w: W, h: H * (1 - top) });
  // palms and a hut on the terraces
  for (let i = 0; i < rng.int(5, 9); i++) {
    const x = rng.next() * W;
    const y = H * rng.range(0.42, 0.95);
    const s = (y / H) * H * 0.12;
    leafyTree(c, rng, x, y, s, hslRgb(hue + 10, 40, 22), 'rgba(50,40,30,0.9)', 0.25);
  }
  mist(c, W, H * 0.4, H * 0.06, skyC, 0.35);
  grain(c, W, H, 0.045, 22);
  vignette(c, W, H, 0.25);
}

// ───────────────────────── Nature ─────────────────────────

export function lavenderField(c: Ctx, W: number, H: number, rng: Rng): void {
  const p = SKY_PALETTES[rng.pick([0, 2, 5, 1])];
  const horizon = H * rng.range(0.46, 0.52);
  fillSky(c, W, H, skyStops(p), horizon);
  const sx = W * rng.range(0.25, 0.75);
  sun(c, sx, horizon - H * rng.range(0.04, 0.14), W * 0.03, p.sun, p.halo);
  noiseClouds(c, W, H, rng, { y0: 0.02, y1: 0.36, coverage: rng.range(-0.3, -0.05), lit: shade(p.halo, 0.5), shadow: mix(p.far, hex(p.sky[2]), 0.5), alpha: 0.85 });
  hill(c, rng, W, H, horizon - H * 0.01, H * 0.02, rgba(mix(p.far, hex(p.sky[3]), 0.3)));
  for (let x = 0; x < W; x += W * rng.range(0.006, 0.02)) {
    if (rng.chance(0.4)) leafyTree(c, rng, x, horizon + H * 0.004, H * rng.range(0.02, 0.04), mix(p.near, p.far, 0.5), rgba(p.near), 0.1);
  }
  const n = new Noise2D(rng);
  const vx = rng.range(0.38, 0.62);
  const skyLow = hex(p.sky[p.sky.length - 1]);
  const lavHue = rng.range(262, 285);
  paintField(c, W, H, (u, v) => {
    const d = Math.max(0.001, (v * H - horizon) / (H - horizon));
    const wx = ((u - vx) * (W / H)) / d;
    const row = wx * 5;
    const f = frac(row);
    const b = 1 - Math.abs(f - 0.5) / 0.33;
    let col: RGB;
    if (b > 0) {
      const fl = n.noise(wx * 30, (1 / d) * 9) * 0.5 + n.noise(wx * 90, (1 / d) * 30) * 0.5;
      col = hslRgb(lavHue + fl * 18, 45 + fl * 15, 32 + b * 18 + fl * 14);
      col = mix(col, p.halo, 0.12 * (1 - d));
    } else {
      col = mix([92, 84, 52], [70, 95, 50], 0.5 + n.noise(wx * 12, 1 / d) * 0.5);
      col = shade(col, -0.25 - Math.abs(b) * 0.2);
    }
    col = mix(col, skyLow, Math.pow(1 - d, 6) * 0.85);
    return [col[0], col[1], col[2], 1];
  }, 1100, { x: 0, y: horizon, w: W, h: H - horizon });
  // lone tree
  const tx = W * (rng.chance(0.5) ? rng.range(0.12, 0.3) : rng.range(0.7, 0.88));
  leafyTree(c, rng, tx, horizon + H * 0.03, H * rng.range(0.16, 0.24), shade(p.near, 0.15), rgba(shade(p.near, -0.3)), 0.2);
  glow(c, sx, horizon, W * 0.4, p.halo, 0.18);
  // foreground lavender stems
  const s = W / 1000;
  for (let i = 0; i < 520; i++) {
    const x = rng.next() * W;
    const y = H * rng.range(0.86, 1.04);
    const len = H * rng.range(0.05, 0.1);
    const bend = rng.range(-1, 1) * len * 0.25;
    c.strokeStyle = rgba(hslRgb(95, 25, 30), 0.9);
    c.lineWidth = 1.2 * s;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + bend * 0.3, y - len * 0.5, x + bend, y - len);
    c.stroke();
    const col = hslRgb(lavHue + rng.range(-8, 8), 50, rng.range(45, 68));
    for (let k = 0; k < 7; k++) {
      const t = 0.62 + k * 0.055;
      disc(c, x + bend * t * t + rng.range(-1, 1) * s, y - len * t, s * rng.range(1.4, 2.4), rgba(col, 0.95));
    }
  }
  grain(c, W, H, 0.045, 23);
  vignette(c, W, H, 0.25);
}

export function waterfall(c: Ctx, W: number, H: number, rng: Rng): void {
  const n = new Noise2D(rng);
  const hue = rng.range(95, 140);
  fillSky(c, W, H, [[0, '#a9d8e8'], [0.6, '#e2f2ee'], [1, '#f6fbf4']], H * 0.3);
  hill(c, rng, W, H, H * 0.2, H * 0.03, rgba(hslRgb(hue, 25, 62)));
  hill(c, rng, W, H, H * 0.26, H * 0.04, rgba(hslRgb(hue, 30, 48)));
  const horizon = H * rng.range(0.7, 0.75);
  const cx = W * rng.range(0.42, 0.58);
  const fw = W * rng.range(0.1, 0.16);
  const fallTop = H * rng.range(0.18, 0.26);
  const rock = hslRgb(30, 12, 30);
  const mossC = hslRgb(hue, 45, 30);
  // falling water (behind the cliffs' inner edges)
  paintField(c, W, H, (u, v) => {
    const x = (u * W - (cx - fw / 2)) / fw;
    const streak = n.fbm(x * 14, v * 2.2, 4);
    const fine = n.noise(x * 60, v * 9);
    const l = clamp01(0.68 + streak * 0.6 + fine * 0.12);
    const col = mix([120, 170, 185], [250, 253, 255], l);
    return [col[0], col[1], col[2], 1];
  }, 500, { x: cx - fw / 2, y: fallTop, w: fw, h: horizon - fallTop });
  // cliffs
  for (const left of [true, false]) {
    const prof = ridgeProfile(rng, 32, 0.6);
    const pts: [number, number][] = [[left ? 0 : W, 0]];
    for (let i = 0; i <= 32; i++) {
      const v = i / 32;
      const y = fallTop - H * 0.05 + v * (horizon - fallTop + H * 0.07);
      const x = (left ? cx - fw / 2 : cx + fw / 2) + (left ? -1 : 1) * (prof[i] * W * 0.02 + Math.pow(v, 2) * W * 0.04);
      pts.push([x, y]);
    }
    pts.push([left ? 0 : W, horizon + H * 0.02]);
    pts.push([left ? 0 : W, fallTop - H * 0.05]);
    c.save();
    polygon(c, pts, rgba(rock));
    c.clip();
    paintField(c, W, H, (u, v) => {
      const r = n.fbm(u * 14 + 3, v * 10, 6);
      // horizontal rock layers, gently bent
      const strata = n.ridged(u * 4, v * 22 + n.noise(u * 3, v * 3) * 1.5, 3);
      // soft-edged cracks (a hard threshold showed stair-stepped lines at 4K)
      // mostly vertical joints, broken up so they do not run on forever
      const joint = 1 - smooth(0, 0.035, Math.abs(n.noise(u * 46 + n.noise(u * 8, v * 8) * 0.6, v * 3.5)));
      const cracks = -0.4 * joint * smooth(0, 0.25, n.noise(u * 9 + 40, v * 7));
      const m = smooth(0.0, 0.3, n.fbm(u * 6 + 11, v * 6, 4) + 0.15);
      let col = shade(rock, r * 0.5 + (strata - 0.5) * 0.35 + cracks);
      col = mix(col, shade(mossC, r * 0.4 + (strata - 0.5) * 0.2), m * 0.8);
      return [col[0], col[1], col[2], 1];
    }, 1100, { x: left ? 0 : cx, y: fallTop - H * 0.06, w: left ? cx : W - cx, h: horizon - fallTop + H * 0.1 });
    c.restore();
    // foliage hanging over the cliff top
    for (let i = 0; i < 26; i++) {
      const x = left ? rng.range(0, cx - fw * 0.4) : rng.range(cx + fw * 0.4, W);
      const y = fallTop - H * rng.range(0.0, 0.1);
      leafyTree(c, rng, x, y, H * rng.range(0.1, 0.22), hslRgb(hue + rng.range(-15, 15), 45, rng.range(28, 40)), 'rgba(40,32,24,0.95)', 0.3);
    }
  }
  // lip of the falls
  c.fillStyle = 'rgba(255,255,255,0.7)';
  c.fillRect(cx - fw / 2, fallTop - H * 0.004, fw, H * 0.008);
  reflect(c, W, H, horizon, [40, 110, 105], 0.45, 1.5);
  // spray
  for (let i = 0; i < 18; i++) glow(c, cx + rng.range(-1, 1) * fw, horizon + rng.range(-0.02, 0.03) * H, W * rng.range(0.04, 0.1), [255, 255, 255], 0.35);
  mist(c, W, horizon, H * 0.05, [240, 250, 250], 0.55);
  lightRays(c, rng, W, H, W * rng.range(0.3, 0.7), -H * 0.1, [255, 250, 220], 8, 0.1);
  // foreground ferns
  for (const side of [0, 1]) {
    for (let i = 0; i < 9; i++) {
      const x = side ? W * rng.range(0.82, 1.05) : W * rng.range(-0.05, 0.18);
      leafyTree(c, rng, x, H * 1.05, H * rng.range(0.18, 0.32), hslRgb(hue + rng.range(-10, 10), 50, rng.range(18, 28)), 'rgba(20,18,14,1)', 0.35);
    }
  }
  sparkles(c, rng, W, H, 30, [255, 255, 255], 0.6, 1.6, { x0: 0.35, y0: 0.6, x1: 0.65, y1: 0.8 });
  grain(c, W, H, 0.045, 24);
  vignette(c, W, H, 0.3);
}

function sunflower(c: Ctx, rng: Rng, x: number, y: number, r: number, unit: number): void {
  const petals = 22;
  const rot = rng.range(0, Math.PI);
  for (let layer = 0; layer < 2; layer++) {
    for (let i = 0; i < petals; i++) {
      const a = rot + (i / petals) * Math.PI * 2 + layer * (Math.PI / petals);
      c.save();
      c.translate(x, y);
      c.rotate(a);
      c.beginPath();
      c.ellipse(r * 0.78, 0, r * 0.42, r * 0.12, 0, 0, Math.PI * 2);
      c.fillStyle = rgba(hslRgb(rng.range(40, 50), 95, layer ? rng.range(52, 60) : rng.range(42, 48)));
      c.fill();
      c.restore();
    }
  }
  const g = c.createRadialGradient(x - r * 0.1, y - r * 0.1, 0, x, y, r * 0.48);
  g.addColorStop(0, '#5a3a16');
  g.addColorStop(0.7, '#3a2210');
  g.addColorStop(1, '#24150a');
  disc(c, x, y, r * 0.46, g);
  if (r > unit * 12) {
    const seeds = Math.min(260, Math.floor((r / unit) * 4));
    const ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 1; i < seeds; i++) {
      const d = Math.sqrt(i / seeds) * r * 0.42;
      disc(c, x + Math.cos(i * ga) * d, y + Math.sin(i * ga) * d, r * 0.012, 'rgba(160,110,50,0.55)');
    }
  }
}

export function sunflowers(c: Ctx, W: number, H: number, rng: Rng): void {
  const horizon = H * rng.range(0.4, 0.46);
  fillSky(c, W, H, [[0, '#3f7fd0'], [0.55, '#8ec2ef'], [1, '#e6f3fb']], horizon);
  sun(c, W * rng.range(0.6, 0.9), H * 0.1, W * 0.025, [255, 255, 240], [255, 240, 190]);
  noiseClouds(c, W, H, rng, { y0: 0.0, y1: 0.4, coverage: rng.range(-0.15, 0.1), lit: [255, 255, 255], shadow: [160, 182, 214] });
  hill(c, rng, W, H, horizon, H * 0.02, '#6f9a68');
  for (let x = 0; x < W; x += W * rng.range(0.008, 0.02)) leafyTree(c, rng, x, horizon + H * 0.005, H * rng.range(0.025, 0.05), [52, 92, 50], '#2a3a22', 0.2);
  c.fillStyle = vGradient(c, 0, horizon, H, [[0, '#5f8a3a'], [1, '#2f4f1e']]);
  c.fillRect(0, horizon + H * 0.004, W, H);
  const unit = W / 1000;
  const list: { x: number; y: number; r: number }[] = [];
  for (let i = 0; i < 900; i++) {
    const t = Math.pow(rng.next(), 1.7);
    const y = horizon + H * 0.01 + (H * 1.12 - horizon) * t;
    const r = W * (0.003 + t * t * 0.06);
    list.push({ x: rng.range(-0.05, 1.05) * W, y, r });
  }
  list.sort((a, b) => a.y - b.y);
  for (const f of list) {
    const stemC = rgba(hslRgb(100, 45, 28));
    c.strokeStyle = stemC;
    c.lineWidth = Math.max(unit * 0.4, f.r * 0.09);
    c.beginPath();
    c.moveTo(f.x, f.y);
    c.lineTo(f.x + f.r * 0.1, f.y + f.r * 3);
    c.stroke();
    if (f.r > unit * 8) {
      for (const sgn of [-1, 1]) {
        c.save();
        c.translate(f.x + f.r * 0.05, f.y + f.r * rng.range(1.1, 1.8));
        c.rotate(sgn * rng.range(0.4, 0.9));
        c.beginPath();
        c.ellipse(sgn * f.r * 0.45, 0, f.r * 0.5, f.r * 0.22, 0, 0, Math.PI * 2);
        c.fillStyle = rgba(hslRgb(rng.range(95, 115), 45, rng.range(26, 36)));
        c.fill();
        c.restore();
      }
    }
    sunflower(c, rng, f.x, f.y, f.r, unit);
  }
  grain(c, W, H, 0.04, 25);
  vignette(c, W, H, 0.22);
}

// ───────────────────────── Sky ─────────────────────────

function bolt(c: Ctx, rng: Rng, x0: number, y0: number, x1: number, y1: number, w: number, depth: number): void {
  const pts: [number, number][] = [[x0, y0]];
  const steps = 18;
  let x = x0;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    x = x0 + (x1 - x0) * t + rng.range(-1, 1) * Math.abs(y1 - y0) * 0.05;
    pts.push([x, y0 + (y1 - y0) * t]);
  }
  const path = () => {
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (const q of pts) c.lineTo(q[0], q[1]);
  };
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.globalCompositeOperation = 'lighter';
  for (const [lw, a] of [[w * 9, 0.06], [w * 4, 0.16], [w * 1.8, 0.5]] as const) {
    c.strokeStyle = `rgba(170,190,255,${a})`;
    c.lineWidth = lw;
    path();
    c.stroke();
  }
  c.strokeStyle = 'rgba(255,255,255,0.95)';
  c.lineWidth = w * 0.7;
  path();
  c.stroke();
  c.restore();
  if (depth > 0) {
    for (let b = 0; b < 3; b++) {
      const i = rng.int(3, steps - 4);
      const [bx, by] = pts[i];
      const len = Math.abs(y1 - y0) * rng.range(0.15, 0.35);
      bolt(c, rng, bx, by, bx + rng.sign() * len * rng.range(0.4, 0.9), by + len, w * 0.5, depth - 1);
    }
  }
}

export function thunderstorm(c: Ctx, W: number, H: number, rng: Rng): void {
  const horizon = H * rng.range(0.66, 0.72);
  fillSky(c, W, H, [[0, '#0b0e1c'], [0.5, '#2a2c48'], [0.72, '#6a5a78'], [0.9, '#c07c6c'], [1, '#f2b27a']], horizon);
  const n = new Noise2D(rng);
  const bx = W * rng.range(0.3, 0.7);
  const baseV = rng.range(0.4, 0.48); // underside of the storm cloud
  const flashY = H * (baseV - 0.08);
  // the storm cell: a dense mass with a ragged, pouched underside, lit from inside by the flash
  const ar = W / H;
  paintField(c, W, H, (u, v) => {
    const pouch = Math.abs(Math.sin(u * ar * 18 + n.noise(u * 6, 2) * 3)) * 0.03 * smooth(0.2, 0.6, n.noise(u * 3, 5) + 0.5);
    const edge = baseV + pouch + n.fbm(u * 5, v * 3, 4) * 0.05;
    const dens = (edge - v) * 9 + n.fbm(u * 4 + 3, v * 5, 5) * 0.8;
    if (dens <= 0) return [0, 0, 0, 0];
    const a = Math.min(1, dens * 1.5);
    const billow = n.fbm(u * 7 + 11, v * 9, 5);
    const dx = (u * W - bx) / W;
    const dy = (v * H - flashY) / H;
    const flash = Math.exp(-(dx * dx * 9 + dy * dy * 14) * 5);
    let col = mix([14, 16, 28], [64, 66, 96], clamp01(0.45 + billow * 0.9 - (baseV - v) * 0.6));
    col = mix(col, [200, 204, 255], clamp01(flash * (0.45 + billow * 1.3)));
    // warm light from below the horizon catches the underside
    col = mix(col, [176, 112, 112], clamp01((v - baseV + 0.08) * 7) * 0.45);
    return [col[0], col[1], col[2], a];
  }, 1300, { x: 0, y: 0, w: W, h: H * (baseV + 0.1) });
  // rain curtains hanging from the cloud base
  paintField(c, W, H, (u, v) => {
    const curtain = smooth(0.05, 0.45, n.fbm(u * 3 + 20, 1.3, 3) + 0.2);
    if (curtain <= 0) return [0, 0, 0, 0];
    const streak = 0.6 + n.noise(u * 220 + v * 30, v * 2) * 0.4;
    const fade = smooth(baseV, baseV + 0.05, v) * (1 - smooth(horizon / H - 0.08, horizon / H + 0.02, v) * 0.6);
    return [70, 76, 104, curtain * streak * fade * 0.6];
  }, 1100, { x: 0, y: H * baseV, w: W, h: horizon - H * baseV });
  bolt(c, rng, bx, flashY, bx + rng.range(-0.08, 0.08) * W, horizon, W * 0.0025, 2);
  if (rng.chance(0.6)) {
    const b2 = rng.chance(0.5) ? W * rng.range(0.05, 0.25) : W * rng.range(0.75, 0.95);
    bolt(c, rng, b2, H * (baseV - 0.02), b2 + rng.range(-0.05, 0.05) * W, horizon, W * 0.0015, 1);
  }
  // rolling plains, wet and catching the flash
  hill(c, rng, W, H, horizon, H * 0.012, vGradient(c, 0, horizon - H * 0.015, horizon + H * 0.06, [[0, '#5a4a52'], [0.25, '#2a2a30'], [1, '#1c1f22']]));
  hill(c, rng, W, H, horizon + H * 0.05, H * 0.02, vGradient(c, 0, horizon + H * 0.03, horizon + H * 0.1, [[0, '#2c2e2c'], [1, '#191c1b']]));
  paintField(c, W, H, (u, v) => {
    const d = (v * H - horizon) / (H - horizon);
    const field = smooth(-0.05, 0.05, n.noise(u * 8 / (d + 0.1), d * 3));
    const light = clamp01(1 - Math.abs(u - bx / W) * 2.2) * (1 - d) * 0.55;
    let col = mix([84, 78, 48], [62, 78, 52], field);
    col = shade(col, -0.6 + light + n.noise(u * 40, v * 40) * 0.08);
    return [col[0], col[1], col[2], 1];
  }, 1100, { x: 0, y: horizon + H * 0.075, w: W, h: H - horizon });
  glow(c, bx, horizon, W * 0.12, [200, 210, 255], 0.35);
  // farmhouse and trees silhouettes
  const hx = W * rng.range(0.15, 0.85);
  const hy = horizon + H * 0.05;
  const hw = W * 0.03;
  c.fillStyle = '#0c0d10';
  c.fillRect(hx, hy - hw * 0.6, hw, hw * 0.6);
  polygon(c, [[hx - hw * 0.1, hy - hw * 0.6], [hx + hw / 2, hy - hw * 1.05], [hx + hw * 1.1, hy - hw * 0.6]], '#0c0d10');
  disc(c, hx + hw * 0.3, hy - hw * 0.3, hw * 0.08, 'rgba(255,190,110,0.95)');
  glow(c, hx + hw * 0.3, hy - hw * 0.3, hw * 0.5, [255, 180, 100], 0.4);
  for (let i = 0; i < 5; i++) leafyTree(c, rng, hx + hw * (1.4 + i * 0.6), hy, H * rng.range(0.04, 0.07), [14, 16, 16], '#0a0b0c', 0.05);
  // rain
  c.save();
  c.strokeStyle = 'rgba(200,210,240,0.12)';
  c.lineWidth = Math.max(1, W / 1600);
  for (let i = 0; i < 1800; i++) {
    const x = rng.next() * W * 1.1;
    const y = rng.next() * H;
    const l = H * rng.range(0.02, 0.05);
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x - l * 0.25, y + l);
    c.stroke();
  }
  c.restore();
  grain(c, W, H, 0.06, 26);
  vignette(c, W, H, 0.4);
}

/**
 * Hot-air balloon with a rounded envelope sewn from gores: each panel is shaded by how much it
 * faces the light (`light` -1 = from the left, 1 = from the right), with seams, load tapes,
 * skirt, ropes and a wicker basket. `flame` adds the burner glow.
 */
function balloon(c: Ctx, x: number, y: number, r: number, cols: RGB[], haze: number, hazeC: RGB, light: number, style: number, flame: boolean): void {
  const cs = cols.map((k) => mix(k, hazeC, haze));
  const top = y - r * 1.06;
  const len = r * 2.34;
  const width = (v: number) =>
    v < 0.45 ? r * 1.1 * Math.sqrt(Math.max(0, 1 - ((0.45 - v) / 0.45) ** 2)) : r * (0.28 + 0.82 * Math.pow(Math.cos(((v - 0.45) / 0.55) * Math.PI * 0.5), 1.25));
  const steps = 28;
  const gores = 14;
  const meridian = (phi: number) => {
    const pts: [number, number][] = [];
    for (let i = 0; i <= steps; i++) {
      const v = i / steps;
      pts.push([x + width(v) * Math.sin(phi), top + v * len]);
    }
    return pts;
  };
  const lx = Math.max(-0.9, Math.min(0.9, light));
  for (let k = 0; k < gores; k++) {
    const p0 = -Math.PI / 2 + (k / gores) * Math.PI;
    const p1 = -Math.PI / 2 + ((k + 1) / gores) * Math.PI;
    const m0 = meridian(p0);
    const m1 = meridian(p1);
    // lambert on the panel's mid normal, with soft wrap so the dark side keeps colour
    const pm = (p0 + p1) / 2;
    const lit = 0.55 + 0.45 * (Math.sin(pm) * lx + Math.cos(pm) * 0.6);
    // split the gore vertically into pattern cells
    const cells = style === 2 ? 8 : 1;
    for (let q = 0; q < cells; q++) {
      const i0 = Math.round((q / cells) * steps);
      const i1 = Math.round(((q + 1) / cells) * steps);
      let col = cs[(k + (style === 2 ? q : 0)) % cs.length];
      if (style === 1 && k % 2 === 1) col = cs[(k >> 1) % cs.length];
      const g = c.createLinearGradient(0, top, 0, top + len);
      g.addColorStop(0, rgba(shade(col, (lit - 0.5) * 0.9 + 0.08)));
      g.addColorStop(0.7, rgba(shade(col, (lit - 0.5) * 0.9)));
      g.addColorStop(1, rgba(shade(col, (lit - 0.5) * 0.9 - 0.25)));
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(m0[i0][0], m0[i0][1]);
      for (let i = i0 + 1; i <= i1; i++) c.lineTo(m0[i][0], m0[i][1]);
      for (let i = i1; i >= i0; i--) c.lineTo(m1[i][0] + 0.4, m1[i][1]);
      c.closePath();
      c.fill();
    }
  }
  // decorative band around the equator
  if (style !== 2) {
    const v0 = 0.5;
    const v1 = 0.58;
    c.beginPath();
    for (let i = 0; i <= 20; i++) {
      const phi = -Math.PI / 2 + (i / 20) * Math.PI;
      c.lineTo(x + width(v0) * Math.sin(phi), top + v0 * len + Math.cos(phi) * r * 0.05);
    }
    for (let i = 20; i >= 0; i--) {
      const phi = -Math.PI / 2 + (i / 20) * Math.PI;
      c.lineTo(x + width(v1) * Math.sin(phi), top + v1 * len + Math.cos(phi) * r * 0.05);
    }
    c.closePath();
    const bg = c.createLinearGradient(x - r, 0, x + r, 0);
    const band = shade(cs[cs.length - 1], 0.25);
    bg.addColorStop(0, rgba(shade(band, -0.3 - lx * 0.2)));
    bg.addColorStop(0.5 + lx * 0.25, rgba(shade(band, 0.15)));
    bg.addColorStop(1, rgba(shade(band, -0.3 + lx * 0.2)));
    c.fillStyle = bg;
    c.fill();
  }
  // seams along the meridians
  c.strokeStyle = rgba(mix([40, 30, 30], hazeC, haze), 0.25);
  c.lineWidth = Math.max(0.5, r * 0.008);
  for (let k = 1; k < gores; k++) {
    const m = meridian(-Math.PI / 2 + (k / gores) * Math.PI);
    c.beginPath();
    m.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
    c.stroke();
  }
  // specular sheen on the lit shoulder
  const hx = x + lx * r * 0.45;
  const hy = top + len * 0.26;
  const sh = c.createRadialGradient(hx, hy, 0, hx, hy, r * 0.7);
  sh.addColorStop(0, `rgba(255,255,255,${0.32 * (1 - haze)})`);
  sh.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = sh;
  c.beginPath();
  c.arc(hx, hy, r * 0.7, 0, Math.PI * 2);
  c.save();
  c.beginPath();
  const left = meridian(-Math.PI / 2);
  const right = meridian(Math.PI / 2);
  left.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
  for (let i = right.length - 1; i >= 0; i--) c.lineTo(right[i][0], right[i][1]);
  c.closePath();
  c.clip();
  c.fillRect(hx - r, hy - r, r * 2, r * 2);
  c.restore();
  // skirt, burner glow, ropes and basket
  const throat = top + len;
  const dark = mix([70, 46, 30], hazeC, haze);
  c.fillStyle = rgba(shade(cs[0], -0.45));
  c.beginPath();
  c.moveTo(x - r * 0.28, throat);
  c.lineTo(x + r * 0.28, throat);
  c.lineTo(x + r * 0.17, throat + r * 0.16);
  c.lineTo(x - r * 0.17, throat + r * 0.16);
  c.closePath();
  c.fill();
  if (flame) {
    glow(c, x, throat + r * 0.12, r * 0.5, [255, 170, 60], 0.7 * (1 - haze));
    disc(c, x, throat + r * 0.12, r * 0.05, rgba([255, 236, 170], 1 - haze));
  }
  c.strokeStyle = rgba(dark, 0.9);
  c.lineWidth = Math.max(0.5, r * 0.012);
  for (const s of [-1, -0.35, 0.35, 1]) {
    c.beginPath();
    c.moveTo(x + s * r * 0.17, throat + r * 0.16);
    c.lineTo(x + s * r * 0.12, throat + r * 0.42);
    c.stroke();
  }
  const bx = x - r * 0.14;
  const by = throat + r * 0.42;
  const bw = r * 0.28;
  const bh = r * 0.2;
  const bg2 = c.createLinearGradient(bx, 0, bx + bw, 0);
  bg2.addColorStop(0, rgba(shade(dark, 0.1 - lx * 0.15)));
  bg2.addColorStop(0.5 + lx * 0.3, rgba(shade(dark, 0.45)));
  bg2.addColorStop(1, rgba(shade(dark, 0.1 + lx * 0.15)));
  c.fillStyle = bg2;
  c.fillRect(bx, by, bw, bh);
  c.fillStyle = rgba(shade(dark, -0.3));
  c.fillRect(bx - r * 0.01, by, bw + r * 0.02, bh * 0.18);
}

export function hotAirBalloons(c: Ctx, W: number, H: number, rng: Rng): void {
  const p = SKY_PALETTES[rng.pick([1, 5, 0, 3])];
  const horizon = H * rng.range(0.62, 0.7);
  fillSky(c, W, H, skyStops(p), horizon);
  const sunX = rng.range(0.15, 0.85);
  sun(c, W * sunX, horizon - H * rng.range(0.1, 0.3), W * 0.025, p.sun, p.halo);
  noiseClouds(c, W, H, rng, { y0: 0.02, y1: 0.45, coverage: rng.range(-0.3, -0.1), lit: shade(p.halo, 0.5), shadow: mix(p.far, hex(p.sky[2]), 0.5), alpha: 0.75 });
  const hazeC = hex(p.sky[3]);
  const layers = 5;
  for (let l = 0; l < layers; l++) {
    const t = l / (layers - 1);
    const col = mix(mix(p.far, hazeC, 0.4), shade(p.near, 0.1), t);
    const base = horizon + H * t * 0.3;
    const pts = hill(c, rng, W, H, base, H * (0.03 + t * 0.03), rgba(col));
    for (let i = 0; i < 10 + l * 6; i++) {
      const u = rng.next();
      leafyTree(c, rng, u * W, sampleLine(pts, u) + H * 0.01, H * (0.02 + t * 0.05), shade(col, -0.2), rgba(shade(col, -0.5)), 0.15);
    }
    mist(c, W, base - H * 0.01, H * 0.025, hazeC, 0.35 * (1 - t));
  }
  const n = rng.int(7, 13);
  const list: { x: number; y: number; r: number; cols: RGB[] }[] = [];
  for (let i = 0; i < n; i++) {
    const t = Math.pow(rng.next(), 1.6);
    const r = H * (0.02 + t * 0.11);
    const baseHue = rng.range(0, 360);
    const cols: RGB[] = [hslRgb(baseHue, 80, 55), hslRgb((baseHue + rng.pick([40, 160, 200])) % 360, 75, 60)];
    if (rng.chance(0.5)) cols.push(hslRgb((baseHue + 90) % 360, 70, 85));
    // keep the whole envelope in frame and avoid heavy overlaps between balloons of similar size
    let bx = 0;
    let by = 0;
    for (let tries = 0; tries < 16; tries++) {
      bx = rng.range(0.06, 0.94) * W;
      by = Math.max(r * 1.15 + H * 0.02, H * rng.range(0.12, 0.62) - r);
      if (list.every((o) => Math.hypot(bx - o.x, by - o.y) > (r + o.r) * 1.05 || Math.abs(r - o.r) > H * 0.04)) break;
    }
    list.push({ x: bx, y: by, r, cols });
  }
  list.sort((a, b) => a.r - b.r);
  for (const b of list) {
    // light comes from the sun's side of each balloon
    const light = (W * sunX - b.x) / (W * 0.4);
    balloon(c, b.x, b.y, b.r, b.cols, clamp01(0.55 - (b.r / H) * 5), hazeC, light, rng.int(0, 2), rng.chance(0.3));
  }
  grain(c, W, H, 0.04, 27);
  vignette(c, W, H, 0.2);
}

// ───────────────────────── Animals ─────────────────────────

function flamingo(c: Ctx, x: number, fy: number, s: number, dir: number, col: RGB, rng: Rng): void {
  const body: [number, number] = [x, fy - s * 0.6];
  c.lineCap = 'round';
  // legs
  c.strokeStyle = rgba(shade(col, -0.1));
  c.lineWidth = s * 0.014;
  c.beginPath();
  c.moveTo(x, body[1] + s * 0.06);
  c.lineTo(x + dir * s * 0.01, fy);
  c.stroke();
  c.beginPath();
  if (rng.chance(0.5)) {
    c.moveTo(x - dir * s * 0.02, body[1] + s * 0.06);
    c.lineTo(x + dir * s * 0.1, fy - s * 0.3);
    c.lineTo(x - dir * s * 0.02, fy - s * 0.27);
  } else {
    c.moveTo(x - dir * s * 0.03, body[1] + s * 0.06);
    c.lineTo(x - dir * s * 0.05, fy);
  }
  c.stroke();
  // body
  c.beginPath();
  c.ellipse(body[0], body[1], s * 0.22, s * 0.11, dir * -0.18, 0, Math.PI * 2);
  c.fillStyle = rgba(col);
  c.fill();
  c.beginPath();
  c.ellipse(body[0] - dir * s * 0.04, body[1] - s * 0.01, s * 0.15, s * 0.07, dir * -0.25, 0, Math.PI * 2);
  c.fillStyle = rgba(shade(col, 0.2));
  c.fill();
  // black wing tips
  polygon(c, [[x - dir * s * 0.12, body[1] - s * 0.04], [x - dir * s * 0.3, body[1] + s * 0.01], [x - dir * s * 0.14, body[1] + s * 0.05]], '#1c1214');
  // neck
  const nx = x + dir * s * 0.17;
  const ny = body[1] - s * 0.04;
  const hx = x + dir * s * 0.13;
  const hy = fy - s * 1.02;
  c.strokeStyle = rgba(col);
  c.lineWidth = s * 0.04;
  c.beginPath();
  c.moveTo(nx, ny);
  c.bezierCurveTo(nx + dir * s * 0.12, ny - s * 0.15, hx - dir * s * 0.12, hy + s * 0.18, hx, hy);
  c.stroke();
  disc(c, hx, hy, s * 0.035, rgba(col));
  // beak
  polygon(c, [[hx + dir * s * 0.02, hy - s * 0.02], [hx + dir * s * 0.1, hy + s * 0.02], [hx + dir * s * 0.085, hy + s * 0.05], [hx + dir * s * 0.01, hy + s * 0.025]], '#f3e6d8');
  polygon(c, [[hx + dir * s * 0.07, hy + s * 0.01], [hx + dir * s * 0.1, hy + s * 0.02], [hx + dir * s * 0.085, hy + s * 0.05], [hx + dir * s * 0.065, hy + s * 0.04]], '#1c1214');
  disc(c, hx + dir * s * 0.005, hy - s * 0.008, s * 0.006, '#1c1214');
}

export function flamingos(c: Ctx, W: number, H: number, rng: Rng): void {
  const p = SKY_PALETTES[rng.pick([0, 2, 5])];
  const horizon = H * rng.range(0.42, 0.5);
  fillSky(c, W, H, skyStops(p), horizon);
  sun(c, W * rng.range(0.3, 0.7), horizon - H * rng.range(0.05, 0.15), W * 0.03, p.sun, p.halo);
  noiseClouds(c, W, H, rng, { y0: 0.02, y1: 0.38, coverage: rng.range(-0.25, 0.0), lit: shade(p.halo, 0.45), shadow: mix(p.far, hex(p.sky[1]), 0.5), alpha: 0.85, fromBelow: true });
  for (let x = 0; x < W; x += W * rng.range(0.004, 0.012)) {
    leafyTree(c, rng, x, horizon + H * 0.004, H * rng.range(0.02, 0.05), shade(p.near, 0.1), rgba(p.near), 0.05);
  }
  reflect(c, W, H, horizon, p.water, 0.28, 0.7);
  const list: { x: number; y: number; s: number; dir: number }[] = [];
  const count = rng.int(9, 16);
  for (let i = 0; i < count; i++) {
    const t = Math.pow(rng.next(), 0.8);
    const y = horizon + H * 0.06 + t * (H * 0.98 - horizon - H * 0.06);
    list.push({ x: rng.range(0.04, 0.96) * W, y, s: H * (0.08 + t * 0.32), dir: rng.sign() });
  }
  list.sort((a, b) => a.y - b.y);
  for (const f of list) {
    const col = hslRgb(rng.range(338, 356), rng.range(65, 80), rng.range(60, 72));
    c.save();
    c.translate(0, f.y * 2);
    c.scale(1, -1);
    c.globalAlpha = 0.3;
    flamingo(c, f.x, f.y, f.s, f.dir, mix(col, p.water, 0.3), new Rng(Math.floor(f.x)));
    c.restore();
    c.beginPath();
    c.ellipse(f.x, f.y, f.s * 0.1, f.s * 0.018, 0, 0, Math.PI * 2);
    c.strokeStyle = 'rgba(255,255,255,0.3)';
    c.lineWidth = Math.max(1, f.s * 0.004);
    c.stroke();
    flamingo(c, f.x, f.y, f.s, f.dir, col, new Rng(Math.floor(f.x)));
  }
  grain(c, W, H, 0.045, 28);
  vignette(c, W, H, 0.28);
}

function peacockEye(c: Ctx, x: number, y: number, e: number, ang: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  const rings: [number, number, string][] = [
    [1.0, 0.78, '#8fae3a'],
    [0.82, 0.64, '#c9a43a'],
    [0.66, 0.52, '#8a5a2a'],
    [0.52, 0.42, '#1e9a9a'],
    [0.36, 0.3, '#1a3f8f'],
    [0.22, 0.2, '#0b1238'],
  ];
  for (const [rx, ry, col] of rings) {
    c.beginPath();
    c.ellipse(-e * (1 - rx) * 0.35, 0, e * rx, e * ry, 0, 0, Math.PI * 2);
    c.fillStyle = col;
    c.fill();
  }
  disc(c, -e * 0.32, -e * 0.06, e * 0.05, 'rgba(255,255,255,0.55)');
  c.restore();
}

export function peacockFeathers(c: Ctx, W: number, H: number, rng: Rng): void {
  const bg = c.createRadialGradient(W * 0.5, H * 0.9, 0, W * 0.5, H * 0.9, W * 0.9);
  bg.addColorStop(0, '#0f3a3a');
  bg.addColorStop(1, '#03100f');
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);
  const cx = W * rng.range(0.45, 0.55);
  const cy = H * 1.22;
  const unit = W / 1000;
  const layers = [1.5, 1.22, 0.96, 0.7];
  for (let L = 0; L < layers.length; L++) {
    const R = H * layers[L];
    const count = 15 - L * 2;
    for (let i = 0; i < count; i++) {
      const a = -Math.PI / 2 + ((i + 0.5) / count - 0.5) * Math.PI * 1.15 + rng.range(-0.03, 0.03);
      const r = R * rng.range(0.96, 1.04);
      const ex = cx + Math.cos(a) * r;
      const ey = cy + Math.sin(a) * r;
      const e = H * (0.06 + L * 0.006) * rng.range(0.9, 1.1);
      // barbs along the shaft
      c.lineWidth = Math.max(0.6, unit * 0.6);
      for (let k = 0; k < 70; k++) {
        const t = 0.35 + (k / 70) * 0.62;
        const sx = cx + Math.cos(a) * r * t;
        const sy = cy + Math.sin(a) * r * t;
        const len = e * (1.0 + t * 1.1);
        for (const sgn of [-1, 1]) {
          const ba = a + sgn * (0.9 + rng.range(-0.15, 0.15));
          c.strokeStyle = rgba(hslRgb(rng.range(75, 150), 55, rng.range(28, 45)), 0.35);
          c.beginPath();
          c.moveTo(sx, sy);
          c.quadraticCurveTo(sx + Math.cos(ba) * len * 0.5, sy + Math.sin(ba) * len * 0.5, sx + Math.cos(ba - sgn * 0.35) * len, sy + Math.sin(ba - sgn * 0.35) * len);
          c.stroke();
        }
      }
      // halo of fine barbs around the eye
      for (let k = 0; k < 60; k++) {
        const ba = (k / 60) * Math.PI * 2;
        c.strokeStyle = rgba(hslRgb(rng.range(60, 110), 60, rng.range(40, 60)), 0.45);
        c.beginPath();
        c.moveTo(ex, ey);
        c.lineTo(ex + Math.cos(ba) * e * 1.7, ey + Math.sin(ba) * e * 1.4);
        c.stroke();
      }
      c.strokeStyle = 'rgba(220,215,180,0.55)';
      c.lineWidth = Math.max(0.8, unit * 1.1);
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * r * 0.3, cy + Math.sin(a) * r * 0.3);
      c.lineTo(ex, ey);
      c.stroke();
      peacockEye(c, ex, ey, e, a);
    }
  }
  sparkles(c, rng, W, H, 40, [200, 255, 220], 0.4, 1.2);
  grain(c, W, H, 0.05, 29);
  vignette(c, W, H, 0.35);
}

// ───────────────────────── Cities ─────────────────────────

export function oldTownRooftops(c: Ctx, W: number, H: number, rng: Rng): void {
  const evening = rng.chance(0.35);
  const skyStopsArr: [number, string][] = evening
    ? [[0, '#3b4b8a'], [0.5, '#e08a7a'], [1, '#ffd3a0']]
    : [[0, '#4d8fd6'], [0.6, '#9fcaf0'], [1, '#e8f4fb']];
  fillSky(c, W, H, skyStopsArr, H * 0.45);
  noiseClouds(c, W, H, rng, { y0: 0.0, y1: 0.32, coverage: rng.range(-0.25, 0.0), lit: evening ? [255, 220, 200] : [255, 255, 255], shadow: evening ? [150, 110, 140] : [165, 185, 215], alpha: 0.85 });
  const hazeC: RGB = evening ? [235, 170, 150] : [205, 225, 240];
  hill(c, rng, W, H, H * 0.33, H * 0.04, rgba(mix([90, 120, 90], hazeC, 0.55)));
  const unit = W / 1000;
  const rows = 6;
  const hues = [8, 22, 38, 48, 200, 355, 170, 28];
  for (let r = 0; r < rows; r++) {
    const t = r / (rows - 1);
    const base = H * (0.38 + t * 0.66);
    const hh = H * (0.08 + t * 0.12);
    const haze = (1 - t) * 0.5;
    let x = -rng.range(0, hh);
    while (x < W) {
      const w = hh * rng.range(0.7, 1.4);
      const h = hh * rng.range(0.8, 1.25);
      const facade = mix(hslRgb(rng.pick(hues), rng.range(35, 65), rng.range(62, 80)), hazeC, haze);
      c.fillStyle = rgba(facade);
      c.fillRect(x, base - h, w, h + H * 0.2);
      c.fillStyle = rgba(shade(facade, -0.25));
      c.fillRect(x + w * 0.9, base - h, w * 0.1, h + H * 0.2);
      // windows
      const cols = Math.max(1, Math.round(w / (h * 0.32)));
      const wrows = Math.max(1, Math.round(h / (h * 0.3)));
      const ww = (w / cols) * 0.42;
      const wh = (h / (wrows + 0.5)) * 0.48;
      const shutter = mix(hslRgb(rng.pick([130, 200, 20, 45]), 40, 35), hazeC, haze);
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < wrows; j++) {
          const wx = x + (w / cols) * (i + 0.5) - ww / 2;
          const wy = base - h + (h / (wrows + 0.5)) * (j + 0.35);
          c.fillStyle = rgba(shutter);
          c.fillRect(wx - ww * 0.35, wy, ww * 0.3, wh);
          c.fillRect(wx + ww * 1.05, wy, ww * 0.3, wh);
          const lit = evening && rng.chance(0.35);
          c.fillStyle = lit ? 'rgba(255,205,120,0.95)' : rgba(mix([45, 60, 80], hazeC, haze));
          c.fillRect(wx, wy, ww, wh);
          c.fillStyle = rgba(mix([245, 240, 230], hazeC, haze));
          c.fillRect(wx - ww * 0.05, wy + wh, ww * 1.1, Math.max(1, wh * 0.08));
        }
      }
      // roof
      const roof = mix(hslRgb(rng.range(8, 20), rng.range(55, 70), rng.range(35, 45)), hazeC, haze);
      const rh = h * rng.range(0.3, 0.5);
      const over = w * 0.06;
      polygon(c, [[x - over, base - h], [x + w * 0.5, base - h - rh], [x + w + over, base - h]], rgba(roof));
      c.strokeStyle = rgba(shade(roof, -0.3), 0.6);
      c.lineWidth = Math.max(0.6, unit * 0.5 * (1 + t));
      for (let k = 1; k < 7; k++) {
        const yy = base - h - (rh * k) / 7;
        const half = ((w / 2 + over) * (7 - k)) / 7;
        c.beginPath();
        c.moveTo(x + w / 2 - half, yy);
        c.lineTo(x + w / 2 + half, yy);
        c.stroke();
      }
      polygon(c, [[x + w * 0.5, base - h - rh], [x + w + over, base - h], [x + w * 0.5 + (w * 0.5 + over) * 0.15, base - h]], rgba(shade(roof, -0.2), 0.5));
      if (rng.chance(0.5)) {
        c.fillStyle = rgba(shade(roof, -0.15));
        c.fillRect(x + w * 0.7, base - h - rh * 0.75, w * 0.08, rh * 0.5);
      }
      x += w + rng.range(0, hh * 0.05);
    }
    if (r === 1) {
      // church tower
      const tx = W * rng.range(0.25, 0.75);
      const tw = hh * 0.45;
      const tcol = mix([232, 220, 200], hazeC, 0.35);
      c.fillStyle = rgba(tcol);
      c.fillRect(tx, base - hh * 3.2, tw, hh * 3.2);
      c.fillStyle = rgba(shade(tcol, -0.25));
      c.fillRect(tx + tw * 0.85, base - hh * 3.2, tw * 0.15, hh * 3.2);
      disc(c, tx + tw / 2, base - hh * 2.6, tw * 0.25, rgba(mix([240, 240, 235], hazeC, 0.2)));
      polygon(c, [[tx - tw * 0.08, base - hh * 3.2], [tx + tw / 2, base - hh * 4.3], [tx + tw * 1.08, base - hh * 3.2]], rgba(mix([60, 110, 100], hazeC, 0.3)));
    }
  }
  grain(c, W, H, 0.045, 30);
  vignette(c, W, H, 0.22);
}

function lantern(c: Ctx, x: number, y: number, s: number, warm: RGB): void {
  glow(c, x, y, s * 5, warm, 0.28);
  const g = vGradient(c, 0, y - s, y + s, [[0, rgba(shade(warm, -0.15))], [0.6, rgba(warm)], [1, rgba(shade(warm, 0.55))]]);
  polygon(c, [[x - s * 0.55, y - s], [x + s * 0.55, y - s], [x + s * 0.42, y + s], [x - s * 0.42, y + s]], g);
  c.beginPath();
  c.ellipse(x, y + s, s * 0.42, s * 0.12, 0, 0, Math.PI * 2);
  c.fillStyle = 'rgba(255,250,220,0.95)';
  c.fill();
}

export function lanternFestival(c: Ctx, W: number, H: number, rng: Rng): void {
  const horizon = H * rng.range(0.6, 0.66);
  fillSky(c, W, H, [[0, '#05071a'], [0.4, '#141a42'], [0.8, '#3a2a5e'], [1, '#7a4a6a']], horizon);
  stars(c, rng, W, H, 900, 0.7);
  mountainRange(c, rng, W, H, { baseY: horizon - H * 0.01, amp: H * 0.12, top: '#1a1534', rough: 0.55 });
  hill(c, rng, W, H, horizon, H * 0.015, '#0e0b1e');
  // village lights on the shore
  for (let i = 0; i < 140; i++) {
    const x = rng.next() * W;
    const y = horizon - rng.range(0, H * 0.012);
    disc(c, x, y, W * 0.0008, 'rgba(255,200,120,0.9)');
  }
  const warm: RGB[] = [[255, 170, 70], [255, 140, 60], [255, 195, 95]];
  const list: { x: number; y: number; s: number; col: RGB }[] = [];
  for (let i = 0; i < 160; i++) {
    const t = Math.pow(rng.next(), 2.2);
    list.push({ x: rng.next() * W, y: H * rng.range(0.03, 0.56), s: W * (0.0018 + t * 0.018), col: rng.pick(warm) });
  }
  list.sort((a, b) => a.s - b.s);
  for (const l of list) if (l.y + l.s < horizon) lantern(c, l.x, l.y, l.s, l.col);
  reflect(c, W, H, horizon, [30, 25, 70], 0.35, 1.2);
  // lanterns floating on the water
  for (let i = 0; i < 40; i++) {
    const t = rng.next();
    const y = horizon + H * 0.02 + t * (H - horizon);
    const s = W * (0.003 + t * 0.008);
    glow(c, rng.next() * W, y, s * 6, [255, 160, 70], 0.3);
  }
  for (let i = 0; i < 40; i++) {
    const t = rng.next();
    const y = horizon + H * 0.02 + t * (H - horizon);
    const s = W * (0.003 + t * 0.008);
    const x = rng.next() * W;
    c.beginPath();
    c.ellipse(x, y, s * 0.9, s * 0.3, 0, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,200,110,0.9)';
    c.fill();
    lantern(c, x, y - s * 0.6, s * 0.5, [255, 180, 80]);
  }
  grain(c, W, H, 0.05, 31);
  vignette(c, W, H, 0.35);
}

// ───────────────────────── Fantasy ─────────────────────────

export function mushroomForest(c: Ctx, W: number, H: number, rng: Rng): void {
  const bg = vGradient(c, 0, 0, H, [[0, '#04121a'], [0.6, '#0c2a32'], [1, '#071a1c']]);
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);
  // background trunks
  for (let l = 0; l < 3; l++) {
    const col = rgba(mix([20, 60, 70], [4, 14, 18], l / 2));
    for (let i = 0; i < 8 + l * 4; i++) {
      const x = rng.next() * W;
      const w = W * (0.01 + l * 0.012) * rng.range(0.7, 1.4);
      c.fillStyle = col;
      c.fillRect(x - w / 2, 0, w, H);
    }
    mist(c, W, H * (0.6 + l * 0.08), H * 0.08, [60, 160, 170], 0.18);
  }
  const ground = H * 0.8;
  hill(c, rng, W, H, ground, H * 0.03, vGradient(c, 0, ground - H * 0.05, H, [[0, '#123a2e'], [1, '#06150f']]));
  const hues = [rng.range(170, 200), rng.range(280, 320), rng.range(20, 40)];
  const list: { x: number; y: number; s: number; hue: number }[] = [];
  for (let i = 0; i < rng.int(9, 14); i++) {
    const t = Math.pow(rng.next(), 1.3);
    list.push({ x: rng.range(0.02, 0.98) * W, y: ground + H * (t * 0.2 - 0.01), s: H * (0.06 + t * 0.3), hue: rng.pick(hues) });
  }
  for (let i = 0; i < 60; i++) list.push({ x: rng.next() * W, y: ground + rng.range(0, 0.2) * H, s: H * rng.range(0.015, 0.04), hue: rng.pick(hues) });
  list.sort((a, b) => a.y - b.y);
  for (const m of list) {
    const capC = hslRgb(m.hue, 80, 55);
    const glowC = hslRgb(m.hue, 90, 70);
    const stemH = m.s;
    const capW = m.s * rng.range(0.5, 0.8);
    const capY = m.y - stemH;
    glow(c, m.x, m.y, capW * 1.6, glowC, 0.18);
    // stem
    const sw = capW * 0.22;
    const sg = c.createLinearGradient(m.x - sw, 0, m.x + sw, 0);
    sg.addColorStop(0, '#9fb8b0');
    sg.addColorStop(0.4, '#e8f2ea');
    sg.addColorStop(1, '#6f8580');
    c.fillStyle = sg;
    c.beginPath();
    c.moveTo(m.x - sw * 0.7, capY);
    c.quadraticCurveTo(m.x - sw * 1.2, m.y - stemH * 0.4, m.x - sw, m.y);
    c.lineTo(m.x + sw, m.y);
    c.quadraticCurveTo(m.x + sw * 1.2, m.y - stemH * 0.4, m.x + sw * 0.7, capY);
    c.fill();
    // gills
    c.beginPath();
    c.ellipse(m.x, capY, capW, capW * 0.16, 0, 0, Math.PI * 2);
    c.fillStyle = rgba(shade(glowC, 0.3), 0.9);
    c.fill();
    // cap
    c.save();
    c.beginPath();
    c.moveTo(m.x - capW, capY);
    c.bezierCurveTo(m.x - capW, capY - capW * 0.95, m.x + capW, capY - capW * 0.95, m.x + capW, capY);
    c.quadraticCurveTo(m.x, capY + capW * 0.12, m.x - capW, capY);
    const cg = c.createRadialGradient(m.x - capW * 0.3, capY - capW * 0.5, 0, m.x, capY - capW * 0.3, capW * 1.2);
    cg.addColorStop(0, rgba(shade(capC, 0.45)));
    cg.addColorStop(0.6, rgba(capC));
    cg.addColorStop(1, rgba(shade(capC, -0.45)));
    c.fillStyle = cg;
    c.fill();
    c.clip();
    for (let k = 0; k < 10; k++) {
      disc(c, m.x + rng.range(-0.8, 0.8) * capW, capY - rng.range(0.1, 0.65) * capW, capW * rng.range(0.05, 0.13), 'rgba(255,255,240,0.75)');
    }
    c.restore();
    glow(c, m.x, capY, capW * 0.8, glowC, 0.25);
  }
  sparkles(c, rng, W, H, 120, [190, 255, 170], 0.5, 1.6, { x0: 0, y0: 0.15, x1: 1, y1: 0.95 });
  sparkles(c, rng, W, H, 40, [255, 200, 255], 0.5, 1.2);
  grain(c, W, H, 0.05, 32);
  vignette(c, W, H, 0.4);
}

function airship(c: Ctx, x: number, y: number, L: number, dir: number, haze: number, hazeC: RGB, rng: Rng): void {
  const env = mix(hslRgb(rng.pick([20, 35, 200, 350, 140]), 45, 60), hazeC, haze);
  const wood = mix([90, 58, 35], hazeC, haze);
  const rx = L / 2;
  const ry = L * 0.17;
  // fins
  polygon(c, [[x - dir * rx * 0.75, y], [x - dir * rx * 1.12, y - ry * 1.1], [x - dir * rx * 1.05, y]], rgba(shade(env, -0.25)));
  polygon(c, [[x - dir * rx * 0.75, y], [x - dir * rx * 1.12, y + ry * 1.1], [x - dir * rx * 1.05, y]], rgba(shade(env, -0.35)));
  // gondola + ropes
  c.strokeStyle = rgba(shade(wood, -0.2));
  c.lineWidth = Math.max(0.6, L * 0.004);
  for (let k = -2; k <= 2; k++) {
    c.beginPath();
    c.moveTo(x + k * rx * 0.2, y + ry * 0.85);
    c.lineTo(x + k * rx * 0.12, y + ry * 1.45);
    c.stroke();
  }
  const gw = rx * 0.7;
  c.fillStyle = rgba(wood);
  c.beginPath();
  c.moveTo(x - gw / 2, y + ry * 1.45);
  c.lineTo(x + gw / 2, y + ry * 1.45);
  c.lineTo(x + gw * 0.42, y + ry * 1.95);
  c.lineTo(x - gw * 0.42, y + ry * 1.95);
  c.fill();
  for (let k = 0; k < 5; k++) {
    disc(c, x - gw * 0.35 + (k * gw * 0.7) / 4, y + ry * 1.68, ry * 0.08, rgba(mix([255, 210, 130], hazeC, haze * 0.5)));
  }
  // envelope
  const g = c.createLinearGradient(0, y - ry, 0, y + ry);
  g.addColorStop(0, rgba(shade(env, 0.35)));
  g.addColorStop(0.45, rgba(env));
  g.addColorStop(1, rgba(shade(env, -0.45)));
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = g;
  c.fill();
  c.save();
  c.clip();
  c.strokeStyle = rgba(shade(env, -0.3), 0.5);
  c.lineWidth = Math.max(0.6, L * 0.003);
  for (let k = -5; k <= 5; k++) {
    c.beginPath();
    c.ellipse(x + (k * rx) / 6, y, rx * 0.08, ry, 0, 0, Math.PI * 2);
    c.stroke();
  }
  c.fillStyle = rgba(mix([200, 160, 60], hazeC, haze), 0.85);
  c.fillRect(x - rx, y + ry * 0.15, rx * 2, ry * 0.14);
  c.restore();
  // propeller
  c.beginPath();
  c.ellipse(x - dir * rx * 1.14, y, L * 0.006, ry * 0.5, 0, 0, Math.PI * 2);
  c.fillStyle = rgba(shade(wood, 0.2), 0.8);
  c.fill();
}

export function airships(c: Ctx, W: number, H: number, rng: Rng): void {
  const p = SKY_PALETTES[rng.pick([0, 2, 3, 5])];
  fillSky(c, W, H, skyStops(p), H * 0.8);
  const sx = W * rng.range(0.2, 0.8);
  sun(c, sx, H * rng.range(0.45, 0.6), W * 0.035, p.sun, p.halo);
  noiseClouds(c, W, H, rng, { y0: 0.0, y1: 0.35, coverage: rng.range(-0.3, -0.1), lit: shade(p.halo, 0.5), shadow: mix(p.far, hex(p.sky[1]), 0.5), alpha: 0.8 });
  const hazeC = hex(p.sky[3]);
  // sea of clouds below
  noiseClouds(c, W, H, rng, { y0: 0.55, y1: 1.15, coverage: 0.35, sx: 2.5, sy: 5, lit: mix(p.halo, [255, 255, 255], 0.5), shadow: mix(p.far, hex(p.sky[1]), 0.6), alpha: 1 });
  glow(c, sx, H * 0.62, W * 0.4, p.halo, 0.25);
  // floating rocks
  for (let i = 0; i < rng.int(2, 4); i++) {
    const x = W * rng.range(0.05, 0.95);
    const y = H * rng.range(0.4, 0.62);
    const w = W * rng.range(0.03, 0.08);
    const rockC = mix(p.far, hazeC, 0.3);
    const pts: [number, number][] = [];
    for (let k = 0; k <= 16; k++) {
      const a = (k / 16) * Math.PI;
      const rr = w * rng.range(0.85, 1.1);
      pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr * rng.range(1.1, 1.6) * (0.6 + Math.sin(a) * 0.6)]);
    }
    polygon(c, pts, vGradient(c, 0, y, y + w * 1.8, [[0, rgba(shade(rockC, 0.15))], [1, rgba(shade(rockC, -0.4))]]));
    c.strokeStyle = rgba(shade(rockC, -0.35), 0.5);
    c.lineWidth = Math.max(1, w * 0.02);
    for (let k = 0; k < 5; k++) {
      const sx0 = x + rng.range(-0.7, 0.7) * w;
      c.beginPath();
      c.moveTo(sx0, y + w * 0.1);
      c.lineTo(sx0 + rng.range(-0.2, 0.2) * w, y + w * rng.range(0.5, 1.0));
      c.stroke();
    }
    c.fillStyle = rgba(mix([80, 130, 70], hazeC, 0.3));
    c.fillRect(x - w, y - w * 0.04, w * 2, w * 0.08);
    for (let k = 0; k < 6; k++) leafyTree(c, rng, x + rng.range(-0.8, 0.8) * w, y + w * 0.02, w * rng.range(0.4, 0.8), mix([60, 110, 70], hazeC, 0.35), rgba(rockC), 0.15);
  }
  const n = rng.int(3, 6);
  const ships: { x: number; y: number; L: number; dir: number }[] = [];
  for (let i = 0; i < n; i++) {
    const t = Math.pow(rng.next(), 1.4);
    ships.push({ x: W * rng.range(0.1, 0.9), y: H * rng.range(0.12, 0.55), L: W * (0.06 + t * 0.32), dir: rng.sign() });
  }
  ships.sort((a, b) => a.L - b.L);
  for (const s of ships) airship(c, s.x, s.y, s.L, s.dir, clamp01(0.6 - (s.L / W) * 2.2), hazeC, rng);
  // birds
  c.strokeStyle = 'rgba(30,25,40,0.6)';
  c.lineWidth = Math.max(1, W * 0.0012);
  for (let i = 0; i < 12; i++) {
    const x = W * rng.next();
    const y = H * rng.range(0.1, 0.4);
    const s = W * rng.range(0.004, 0.009);
    c.beginPath();
    c.moveTo(x - s, y - s * 0.3);
    c.quadraticCurveTo(x - s * 0.4, y - s * 0.5, x, y);
    c.quadraticCurveTo(x + s * 0.4, y - s * 0.5, x + s, y - s * 0.3);
    c.stroke();
  }
  grain(c, W, H, 0.045, 33);
  vignette(c, W, H, 0.25);
}

// ───────────────────────── Space ─────────────────────────

export function blackHole(c: Ctx, W: number, H: number, rng: Rng): void {
  c.fillStyle = '#020208';
  c.fillRect(0, 0, W, H);
  const n = new Noise2D(rng);
  const nh = rng.range(200, 290);
  paintField(c, W, H, (u, v) => {
    const d = n.fbm(u * 3, v * 3, 5);
    const a = clamp01(d * 1.4 + 0.1) * 0.35;
    const col = hslRgb(nh + d * 60, 60, 30);
    return [col[0], col[1], col[2], a];
  }, 700);
  stars(c, rng, W, H, 1600, 1, 1);
  const cx = W * rng.range(0.42, 0.58);
  const cy = H * rng.range(0.45, 0.55);
  const rs = H * rng.range(0.1, 0.13);
  const k = rng.range(0.16, 0.26);
  const tilt = rng.range(-0.18, 0.18);
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  const temp = (r: number): RGB => mix([255, 245, 220], mix([255, 140, 40], [150, 30, 20], smooth(3, 6, r)), smooth(1.4, 3.2, r));
  paintField(c, W, H, (u, v) => {
    const px = (u * W - cx) / rs;
    const py = (v * H - cy) / rs;
    const x = px * ct + py * st;
    const y = -px * st + py * ct;
    const d = Math.hypot(x, y);
    // disc in its own plane
    const Y = y / k;
    const r = Math.hypot(x, Y);
    const ang = Math.atan2(Y, x);
    let out: RGB = [0, 0, 0];
    let a = 0;
    const discAt = (rr: number, aa: number) => {
      if (rr < 1.5 || rr > 6) return 0;
      const turb = 0.55 + n.fbm(aa * 3 + rr * 0.8, rr * 2.5, 4) * 0.9;
      const fall = smooth(1.5, 1.9, rr) * (1 - smooth(4.2, 6, rr));
      const dop = 1 + 0.55 * Math.cos(aa + Math.PI);
      return clamp01(fall * turb * dop);
    };
    // lensed back side of the disc: arcs over and under the shadow
    const ring = Math.abs(d - 1.12);
    const lensR = d > 1.0 ? 1.5 + (d - 1.0) * 2.6 : 0;
    const back = d > 1.02 && d < 2.0 ? discAt(lensR, Math.atan2(y, x)) * (y < 0 ? 0.9 : 0.4) * (1 - smooth(1.4, 2.0, d)) : 0;
    if (back > 0) {
      out = temp(lensR);
      a = back;
    }
    const photon = Math.exp(-ring * ring * 900) * 0.9;
    if (photon > 0.01) {
      out = mix(out, [255, 240, 210], photon);
      a = Math.max(a, photon);
    }
    if (d < 1.0) {
      out = [0, 0, 0];
      a = 1;
    }
    const front = Y > 0 || d >= 1.0 ? discAt(r, ang) : 0;
    if (front > 0) {
      const col = temp(r);
      out = mix(out, col, front);
      a = Math.max(a, front);
    }
    return [out[0], out[1], out[2], a];
  }, 1200, { x: cx - rs * 7, y: cy - rs * 4, w: rs * 14, h: rs * 8 });
  c.save();
  c.globalCompositeOperation = 'lighter';
  glow(c, cx, cy, rs * 5, [255, 150, 60], 0.12);
  c.restore();
  grain(c, W, H, 0.05, 34);
  vignette(c, W, H, 0.4);
}

export function alienWorld(c: Ctx, W: number, H: number, rng: Rng): void {
  const hueA = rng.range(160, 200);
  const hueB = rng.range(290, 340);
  const horizon = H * rng.range(0.6, 0.68);
  fillSky(c, W, H, [[0, rgba(hslRgb(hueB, 50, 10))], [0.5, rgba(hslRgb(hueB, 45, 28))], [0.85, rgba(hslRgb(hueA, 45, 45))], [1, rgba(hslRgb(hueA, 60, 72))]], horizon);
  stars(c, rng, W, H, 700, 0.6);
  // gas giant
  const n = new Noise2D(rng);
  const gx = W * rng.range(0.25, 0.75);
  const gy = H * rng.range(0.2, 0.35);
  const gr = H * rng.range(0.18, 0.28);
  const bandHue = rng.range(10, 60);
  paintField(c, W, H, (u, v) => {
    const x = (u * W - gx) / gr;
    const y = (v * H - gy) / gr;
    const d2 = x * x + y * y;
    if (d2 > 1.02) return [0, 0, 0, 0];
    const z = Math.sqrt(Math.max(0, 1 - d2));
    const lat = y + n.fbm(x * 2, y * 6, 4) * 0.08;
    const band = Math.sin(lat * 22) * 0.5 + Math.sin(lat * 9 + 1) * 0.5;
    let col = hslRgb(bandHue + band * 18, 45 + band * 15, 55 + band * 12);
    const light = clamp01(0.15 + (z * 0.8 - x * 0.35 - y * 0.2));
    col = shade(col, light - 0.55);
    return [col[0], col[1], col[2], clamp01((1.02 - d2) * 40)];
  }, 700, { x: gx - gr * 1.05, y: gy - gr * 1.05, w: gr * 2.1, h: gr * 2.1 });
  disc(c, W * rng.range(0.1, 0.9), H * rng.range(0.08, 0.2), H * 0.03, rgba(hslRgb(hueA, 30, 80)));
  mountainRange(c, rng, W, H, { baseY: horizon, amp: H * 0.14, top: rgba(hslRgb(hueB, 30, 30)), rough: 0.7 });
  mist(c, W, horizon, H * 0.04, hslRgb(hueA, 60, 65), 0.4);
  // the plain, rising softly out of the mist at the foot of the mountains
  const ground0 = horizon + H * 0.02;
  hill(c, rng, W, H, ground0, H * 0.012, vGradient(c, 0, horizon, H, [[0, rgba(hslRgb(hueB, 28, 26))], [0.4, rgba(hslRgb(hueB, 32, 16))], [1, rgba(hslRgb(hueB, 35, 7))]]));
  mist(c, W, ground0, H * 0.03, hslRgb(hueA, 50, 55), 0.25);
  // rock spires standing on the plain, drawn back to front
  const spires = Array.from({ length: rng.int(5, 9) }, () => ({ x: W * rng.next(), base: ground0 + H * Math.pow(rng.next(), 1.4) * 0.28 }));
  spires.sort((p1, p2) => p1.base - p2.base);
  for (const { x, base } of spires) {
    const t = (base - horizon) / (H - horizon);
    const h = H * rng.range(0.15, 0.32) * (0.45 + t * 1.4);
    const w = h * rng.range(0.08, 0.15);
    const rockC = mix(hslRgb(hueB + rng.range(-20, 20), 25, 16 + t * 8), hslRgb(hueA, 40, 55), (1 - t) * 0.25);
    c.fillStyle = rgba([0, 0, 0], 0.35);
    c.beginPath();
    c.ellipse(x, base, w * 1.6, w * 0.25, 0, 0, Math.PI * 2);
    c.fill();
    polygon(c, [[x - w, base + w * 0.08], [x - w * 0.3, base - h * 0.6], [x - w * 0.1, base - h], [x + w * 0.25, base - h * 0.7], [x + w, base + w * 0.08]], rgba(rockC));
    polygon(c, [[x - w * 0.1, base - h], [x - w * 0.3, base - h * 0.6], [x - w, base + w * 0.08], [x - w * 0.55, base + w * 0.08]], rgba(shade(rockC, 0.35)));
  }
  // bioluminescent plants
  const unit = W / 1000;
  for (let i = 0; i < 260; i++) {
    const x = rng.next() * W;
    const y = ground0 + Math.pow(rng.next(), 0.8) * (H - ground0);
    const t = (y - horizon) / (H - horizon);
    const h = H * (0.01 + t * 0.06);
    c.strokeStyle = rgba(hslRgb(hueA, 50, 30), 0.9);
    c.lineWidth = unit * (0.5 + t);
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + h * 0.2, y - h * 0.6, x + rng.range(-0.3, 0.3) * h, y - h);
    c.stroke();
    glow(c, x, y - h, h * 0.4, hslRgb(rng.chance(0.7) ? hueA : hueB, 90, 65), 0.6);
  }
  grain(c, W, H, 0.05, 35);
  vignette(c, W, H, 0.35);
}

// ───────────────────────── Ocean ─────────────────────────

function sailboat(c: Ctx, x: number, y: number, s: number, dir: number, sail: RGB, hull: RGB): void {
  polygon(c, [[x - s * 0.5, y - s * 0.08], [x + s * 0.5, y - s * 0.08], [x + dir * s * 0.38, y + s * 0.04], [x - dir * s * 0.32, y + s * 0.04]], rgba(hull));
  c.fillStyle = 'rgba(30,30,30,0.9)';
  c.fillRect(x - s * 0.01, y - s * 1.05, s * 0.02, s * 1.0);
  const g = c.createLinearGradient(x - s * 0.5, 0, x + s * 0.5, 0);
  g.addColorStop(0, rgba(shade(sail, -0.15)));
  g.addColorStop(1, rgba(shade(sail, 0.15)));
  polygon(c, [[x - dir * s * 0.02, y - s * 1.02], [x - dir * s * 0.02, y - s * 0.12], [x - dir * s * 0.45, y - s * 0.14]], g);
  polygon(c, [[x + dir * s * 0.02, y - s * 0.95], [x + dir * s * 0.02, y - s * 0.12], [x + dir * s * 0.36, y - s * 0.12]], rgba(shade(sail, 0.1)));
}

export function sailboats(c: Ctx, W: number, H: number, rng: Rng): void {
  const p = rng.pick(SKY_PALETTES);
  const horizon = H * rng.range(0.5, 0.56);
  fillSky(c, W, H, skyStops(p), horizon);
  sun(c, W * rng.range(0.3, 0.7), horizon - H * rng.range(0.06, 0.2), W * 0.03, p.sun, p.halo);
  noiseClouds(c, W, H, rng, { y0: 0.02, y1: 0.4, coverage: rng.range(-0.2, 0.05), lit: shade(p.halo, 0.45), shadow: mix(p.far, hex(p.sky[1]), 0.5), alpha: 0.85 });
  hill(c, rng, W, H, horizon, H * 0.012, rgba(mix(p.far, hex(p.sky[3]), 0.3)));
  const boats: { x: number; y: number; s: number; dir: number; sail: RGB; hull: RGB }[] = [];
  for (let i = 0; i < rng.int(4, 8); i++) {
    const t = Math.pow(rng.next(), 1.5);
    const y = horizon + H * 0.02 + t * (H * 0.88 - horizon);
    const sailC: RGB = rng.chance(0.7) ? [248, 244, 235] : hslRgb(rng.range(0, 360), 60, 60);
    boats.push({ x: W * rng.range(0.05, 0.95), y, s: H * (0.04 + t * 0.32), dir: rng.sign(), sail: sailC, hull: hslRgb(rng.pick([210, 0, 30, 200]), 40, rng.range(20, 50)) });
  }
  reflect(c, W, H, horizon, p.water, 0.4);
  // waves
  const unit = W / 1000;
  for (let i = 0; i < 1600; i++) {
    const t = Math.pow(rng.next(), 1.6);
    const y = horizon + H * 0.005 + t * (H - horizon);
    const x = rng.next() * W;
    const len = unit * (4 + t * 40);
    c.strokeStyle = rng.chance(0.5) ? rgba(shade(p.water, -0.4), 0.35) : rgba(mix(p.halo, [255, 255, 255], 0.5), 0.18 + t * 0.1);
    c.lineWidth = unit * (0.4 + t * 1.6);
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + len / 2, y - unit * (0.5 + t * 3), x + len, y);
    c.stroke();
  }
  boats.sort((a, b) => a.y - b.y);
  for (const b of boats) {
    c.save();
    c.translate(0, b.y * 2);
    c.scale(1, -1);
    c.globalAlpha = 0.28;
    sailboat(c, b.x, b.y, b.s, b.dir, mix(b.sail, p.water, 0.4), b.hull);
    c.restore();
    sailboat(c, b.x, b.y, b.s, b.dir, b.sail, b.hull);
  }
  grain(c, W, H, 0.045, 36);
  vignette(c, W, H, 0.25);
}

// ───────────────────────── Art ─────────────────────────

const TILE_PALETTES: string[][] = [
  ['#13315c', '#1f6fb2', '#f4efe2', '#e6a42b'],
  ['#7a2e1f', '#d0643a', '#f3e3c3', '#2f6f6a'],
  ['#1e3d2f', '#3f8f6b', '#f1ead8', '#c74a3a'],
  ['#2b1f4a', '#7a4fb0', '#f4ecf7', '#e8b33c'],
  ['#0f3b45', '#2aa198', '#fdf6e3', '#d33682'],
];

export function truchetTiles(c: Ctx, W: number, H: number, rng: Rng): void {
  const pal = rng.pick(TILE_PALETTES).map(hex);
  const cols = rng.int(9, 15);
  const T = W / cols;
  const rows = Math.ceil(H / T);
  const grout = mix(pal[2], [120, 110, 100], 0.35);
  c.fillStyle = rgba(grout);
  c.fillRect(0, 0, W, H);
  const gap = T * 0.03;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = i * T + gap / 2;
      const y = j * T + gap / 2;
      const s = T - gap;
      const flip = rng.chance(0.5);
      const bgC = pal[(i + j) % 2 === 0 ? 0 : 1];
      c.save();
      c.beginPath();
      c.rect(x, y, s, s);
      c.clip();
      c.fillStyle = rgba(bgC);
      c.fillRect(x, y, s, s);
      const corners: [number, number][] = flip ? [[x, y], [x + s, y + s]] : [[x + s, y], [x, y + s]];
      const others: [number, number][] = flip ? [[x + s, y], [x, y + s]] : [[x, y], [x + s, y + s]];
      for (const [qx, qy] of corners) {
        for (const [rad, col] of [[0.72, pal[2]], [0.58, pal[3]], [0.42, pal[2]], [0.28, bgC]] as [number, RGB][]) {
          disc(c, qx, qy, s * rad, rgba(col));
        }
        c.strokeStyle = rgba(shade(pal[3], -0.3), 0.6);
        c.lineWidth = s * 0.012;
        c.beginPath();
        c.arc(qx, qy, s * 0.5, 0, Math.PI * 2);
        c.stroke();
      }
      for (const [qx, qy] of others) {
        disc(c, qx, qy, s * 0.16, rgba(pal[3]));
        disc(c, qx, qy, s * 0.08, rgba(pal[2]));
      }
      // glaze highlight
      const g = c.createLinearGradient(x, y, x + s, y + s);
      g.addColorStop(0, 'rgba(255,255,255,0.22)');
      g.addColorStop(0.5, 'rgba(255,255,255,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.18)');
      c.fillStyle = g;
      c.fillRect(x, y, s, s);
      c.restore();
    }
  }
  grain(c, W, H, 0.06, 37);
  vignette(c, W, H, 0.2);
}

