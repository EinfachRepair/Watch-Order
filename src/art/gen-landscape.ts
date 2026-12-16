import { Rng } from '../core/rng';
import {
  type Ctx, type RGB, SKY_PALETTES, skyStops, fillSky, sun, mountainRange, mist, reflect, pine, hill, sampleLine,
  rgba, shade, mix, hex, vGradient, leafyTree, disc, glow, stars, grain, vignette, Noise2D, paintField, hslRgb, noiseClouds, voxelTerrain,
} from './kit';

export function mountainLake(c: Ctx, W: number, H: number, rng: Rng): void {
  const p = rng.pick(SKY_PALETTES);
  const horizon = H * rng.range(0.56, 0.62);
  fillSky(c, W, H, skyStops(p), horizon);
  const sx = W * rng.range(0.25, 0.75);
  sun(c, sx, horizon - H * rng.range(0.08, 0.2), W * 0.03, p.sun, p.halo);
  noiseClouds(c, W, H, rng, { y0: 0.02, y1: 0.4, coverage: rng.range(-0.25, 0.05), lit: shade(p.halo, 0.45), shadow: mix(p.far, hex(p.sky[1]), 0.4), alpha: 0.9 });
  mountainRange(c, rng, W, H, { baseY: horizon - H * 0.06, amp: H * 0.2, top: rgba(mix(p.far, hex(p.sky[3]), 0.45)), snow: 0.35, rough: 0.52, peakBias: 0.4 });
  mist(c, W, horizon - H * 0.07, H * 0.05, hex(p.sky[3]), 0.4);
  mountainRange(c, rng, W, H, { baseY: horizon - H * 0.01, amp: H * 0.14, top: rgba(p.far), bottom: rgba(mix(p.far, p.near, 0.6)), snow: 0.2, light: 1.2, rough: 0.58 });
  mist(c, W, horizon - H * 0.01, H * 0.03, hex(p.sky[3]), 0.35);
  // shore forest
  const treeColor = rgba(shade(p.near, -0.1));
  c.fillStyle = treeColor;
  c.fillRect(0, horizon - H * 0.012, W, H * 0.014);
  for (let x = 0; x < W; x += W * rng.range(0.004, 0.009)) {
    pine(c, x, horizon + H * 0.002, H * rng.range(0.035, 0.075), treeColor);
  }
  reflect(c, W, H, horizon, p.water, 0.35);
  // foreground framing pines
  const fg = rgba(shade(p.near, -0.35));
  for (let i = 0; i < 7; i++) pine(c, W * rng.range(-0.03, 0.12), H * 1.02, H * rng.range(0.3, 0.55), fg);
  for (let i = 0; i < 7; i++) pine(c, W * rng.range(0.88, 1.03), H * 1.02, H * rng.range(0.3, 0.55), fg);
  grain(c, W, H, 0.05, 3);
  vignette(c, W, H, 0.3);
}

export function rollingHills(c: Ctx, W: number, H: number, rng: Rng): void {
  const hue = rng.range(85, 130);
  fillSky(c, W, H, [[0, '#5d9ee6'], [0.45, '#a8d4f5'], [0.75, '#eaf6fb'], [1, '#fdf3dc']], H * 0.55);
  sun(c, W * rng.range(0.6, 0.9), H * 0.12, W * 0.025, [255, 255, 240], [255, 240, 190]);
  noiseClouds(c, W, H, rng, { y0: 0.0, y1: 0.42, coverage: rng.range(-0.2, 0.1), lit: [255, 255, 255], shadow: [165, 185, 215] });
  mountainRange(c, rng, W, H, { baseY: H * 0.44, amp: H * 0.08, top: '#9fb8d6', rough: 0.5 });
  const layers = 6;
  for (let l = 0; l < layers; l++) {
    const t = l / (layers - 1);
    const base = H * (0.47 + t * 0.4);
    const col = hslRgb(hue + rng.range(-12, 12), 45 + t * 15, 62 - t * 32);
    const pts = hill(c, rng, W, H, base, H * (0.04 + t * 0.03), vGradient(c, 0, base - H * 0.08, H, [[0, rgba(shade(col, 0.15))], [0.5, rgba(col)], [1, rgba(shade(col, -0.3))]]));
    // field stripes on the middle layers
    if (l >= 1 && l <= 3) {
      c.save();
      c.beginPath();
      c.moveTo(0, H);
      pts.forEach((y, i) => c.lineTo((i / (pts.length - 1)) * W, y));
      c.lineTo(W, H);
      c.closePath();
      c.clip();
      for (let k = 0; k < 14; k++) {
        const x0 = rng.next() * W;
        const fc = hslRgb(rng.pick([45, 60, 90, 110, 35]), rng.range(40, 70), rng.range(45, 65) - t * 15);
        c.fillStyle = rgba(fc, 0.45);
        c.beginPath();
        c.moveTo(x0, 0);
        c.lineTo(x0 + W * rng.range(0.05, 0.15), 0);
        c.lineTo(x0 + W * rng.range(0.1, 0.25), H);
        c.lineTo(x0 - W * rng.range(0.0, 0.08), H);
        c.fill();
      }
      c.restore();
    }
    // trees on the hills
    const nTrees = 6 + l * 4;
    for (let i = 0; i < nTrees; i++) {
      const u = rng.next();
      const y = sampleLine(pts, u) + H * 0.01 * (1 + t);
      leafyTree(c, rng, u * W, y, H * (0.03 + t * 0.07), shade(col, -0.25), rgba(shade(col, -0.6)), 0.2);
    }
  }
  // flowers in the foreground
  for (let i = 0; i < 700; i++) {
    const y = H * (0.86 + Math.pow(rng.next(), 0.7) * 0.15);
    const x = rng.next() * W;
    const r = (y / H - 0.8) * W * 0.012;
    disc(c, x, y, r, rgba(hslRgb(rng.pick([0, 50, 280, 330, 210]), 80, rng.range(60, 80)), 0.9));
  }
  grain(c, W, H, 0.04, 4);
  vignette(c, W, H, 0.22);
}

export function desertDunes(c: Ctx, W: number, H: number, rng: Rng): void {
  const warm = rng.range(20, 32);
  const evening = rng.chance(0.5);
  const horizon = rng.range(0.4, 0.5);
  if (evening) fillSky(c, W, H, [[0, '#33275e'], [0.35, '#8a4f7d'], [0.7, '#f08a5d'], [1, '#ffd08a']], H * horizon);
  else fillSky(c, W, H, [[0, '#2f5fa8'], [0.45, '#7fb0e0'], [0.8, '#f3d6a8'], [1, '#ffe2b0']], H * horizon);
  const sunX = rng.range(0.15, 0.85);
  sun(c, W * sunX, H * horizon * rng.range(0.35, 0.7), W * 0.026, [255, 250, 230], evening ? [255, 140, 90] : [255, 210, 150]);
  if (!evening) noiseClouds(c, W, H, rng, { y0: 0.02, y1: 0.25, coverage: -0.35, lit: [255, 255, 255], shadow: [200, 205, 225], sy: 14, alpha: 0.8 });
  const n = new Noise2D(rng);
  const ang = rng.range(-0.6, 0.6);
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  const freq = rng.range(0.32, 0.5);
  const sand = hslRgb(warm, 70, evening ? 62 : 70);
  const shadowCol = evening ? hslRgb(280, 30, 28) : hslRgb(warm + 10, 45, 36);
  const K = 0.7;
  const phase = (x: number, z: number) => (x * ca + z * sa) * freq + n.fbm(x * 0.05, z * 0.05, 3) * 3;
  const amp = (x: number, z: number) => 1.6 * (0.7 + 0.3 * n.noise(x * 0.03, z * 0.03));
  const prof = (f: number) => (f < K ? Math.pow(f / K, 1.6) : Math.pow((1 - f) / (1 - K), 1.1));
  const dprof = (f: number) => (f < K ? (1.6 / K) * Math.pow(f / K, 0.6) : (-1.1 / (1 - K)) * Math.pow(Math.max(1e-4, (1 - f) / (1 - K)), 0.1));
  const height = (x: number, z: number) => {
    const ph = phase(x, z);
    return prof(ph - Math.floor(ph)) * amp(x, z);
  };
  const grad = (x: number, z: number): [number, number] => {
    const ph = phase(x, z);
    const g = dprof(ph - Math.floor(ph)) * amp(x, z) * freq;
    return [g * ca, g * sa];
  };
  voxelTerrain(c, W, H, {
    horizon,
    camH: 3.2,
    focal: 0.9,
    zNear: 1,
    zFar: 140,
    height,
    grad,
    light: [(sunX - 0.5) * -2, 0.5, -0.6],
    color: (_x, _z, lit) => mix(shadowCol, shade(sand, 0.15), Math.min(1, lit * 1.25)),
    haze: evening ? [240, 160, 140] : [245, 220, 190],
    hazeDist: 55,
  });
  grain(c, W, H, 0.05, 5);
  vignette(c, W, H, 0.25);
}

export function canyon(c: Ctx, W: number, H: number, rng: Rng): void {
  const hue = rng.range(8, 24);
  fillSky(c, W, H, [[0, '#3a6fb8'], [0.6, '#9cc7ec'], [1, '#f7e4c6']], H * 0.45);
  noiseClouds(c, W, H, rng, { y0: 0.0, y1: 0.35, coverage: -0.15, lit: [255, 255, 255], shadow: [175, 190, 215], sy: 12 });
  const n = new Noise2D(rng);
  for (let l = 0; l < 5; l++) {
    const t = l / 4;
    const base = H * (0.38 + t * 0.15);
    const rock = hslRgb(hue + rng.range(-5, 5), 55 - t * 10, 58 - t * 22);
    // mesas: flat tops with steep cliffs
    const pts: [number, number][] = [[0, H]];
    let x = -W * 0.05;
    let y = base - rng.range(0, 0.08) * H;
    while (x < W * 1.05) {
      pts.push([x, y]);
      x += W * rng.range(0.05, 0.18);
      pts.push([x, y + rng.range(-0.01, 0.01) * H]);
      const ny = base - rng.range(-0.04, 0.1) * H;
      x += W * rng.range(0.005, 0.02);
      pts.push([x, ny]);
      y = ny;
    }
    pts.push([W * 1.1, H]);
    c.beginPath();
    pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
    c.closePath();
    c.fillStyle = rgba(mix(rock, [180, 200, 230], (1 - t) * 0.45));
    c.fill();
    c.save();
    c.clip();
    // horizontal strata
    for (let s = 0; s < 40; s++) {
      const sy = base - H * 0.12 + s * H * 0.012 * (1 + t);
      const band = hslRgb(hue + rng.range(-8, 10), 50, rng.range(35, 70) - t * 18);
      c.fillStyle = rgba(mix(band, [180, 200, 230], (1 - t) * 0.45), 0.35);
      c.beginPath();
      c.moveTo(0, sy);
      for (let k = 0; k <= 40; k++) c.lineTo((k / 40) * W, sy + n.noise(k * 0.3, s + l * 10) * H * 0.006);
      c.lineTo(W, sy + H * 0.006);
      c.lineTo(0, sy + H * 0.006);
      c.fill();
    }
    paintField(c, W, H, (u, v) => {
      const r = n.ridged(u * 14 + l, v * 6, 4);
      const d = r - n.ridged(u * 14 + l + 0.05, v * 6, 4);
      return d > 0 ? [255, 225, 190, Math.min(0.25, d * 0.8)] : [40, 10, 0, Math.min(0.3, -d * 0.8)];
    }, 900, { x: 0, y: base - H * 0.15, w: W, h: H - base + H * 0.15 });
    c.fillStyle = vGradient(c, 0, base - H * 0.1, H, [[0, 'rgba(255,230,200,0.12)'], [1, 'rgba(40,10,0,0.35)']]);
    c.fillRect(0, 0, W, H);
    c.restore();
  }
  // river
  c.beginPath();
  c.moveTo(W * 0.42, H * 0.7);
  c.bezierCurveTo(W * 0.55, H * 0.78, W * 0.3, H * 0.88, W * 0.45, H);
  c.lineTo(W * 0.62, H);
  c.bezierCurveTo(W * 0.48, H * 0.88, W * 0.62, H * 0.78, W * 0.46, H * 0.7);
  c.closePath();
  c.fillStyle = vGradient(c, 0, H * 0.7, H, [[0, '#7fb7c9'], [1, '#2f6f86']]);
  c.fill();
  grain(c, W, H, 0.06, 6);
  vignette(c, W, H, 0.3);
}

export function winterValley(c: Ctx, W: number, H: number, rng: Rng): void {
  const night = rng.chance(0.4);
  if (night) fillSky(c, W, H, [[0, '#0b1430'], [0.5, '#25386b'], [1, '#6b6fa8']], H * 0.55);
  else fillSky(c, W, H, [[0, '#6f8fd0'], [0.5, '#b7c6ee'], [0.85, '#f5d4dc'], [1, '#ffe8d8']], H * 0.55);
  if (night) {
    stars(c, rng, W, H, 700, 0.5);
    disc(c, W * 0.78, H * 0.14, W * 0.03, '#f4f1e0');
    glow(c, W * 0.78, H * 0.14, W * 0.12, [200, 210, 255], 0.35);
  }
  const far: RGB = night ? [120, 130, 180] : [170, 180, 215];
  mountainRange(c, rng, W, H, { baseY: H * 0.5, amp: H * 0.22, top: rgba(far), snow: 0.75, rough: 0.55, peakBias: 0.3 });
  mist(c, W, H * 0.5, H * 0.04, night ? [90, 100, 160] : [240, 235, 245], 0.5);
  mountainRange(c, rng, W, H, { baseY: H * 0.6, amp: H * 0.12, top: rgba(shade(far, -0.25)), snow: 0.6, light: 1, rough: 0.6 });
  // snowy ground
  const ground = hill(c, rng, W, H, H * 0.7, H * 0.03, vGradient(c, 0, H * 0.66, H, [[0, night ? '#c7cff0' : '#ffffff'], [1, night ? '#7d88bf' : '#cbd6f0']]));
  // snowy pines
  for (let i = 0; i < 60; i++) {
    const u = rng.next();
    const y = sampleLine(ground, u) + H * rng.range(0, 0.25);
    const h = H * (0.05 + (y / H - 0.65) * 0.5);
    const col = night ? '#1d2c3c' : '#24433f';
    pine(c, u * W, y, h, col);
    // snow on branches
    c.fillStyle = 'rgba(255,255,255,0.85)';
    for (let t = 0; t < 4; t++) {
      const ty = y - h * 0.12 - (t * h * 0.88) / 4;
      c.beginPath();
      c.ellipse(u * W, ty - h * 0.03, h * 0.12 * (1 - t / 4.6), h * 0.02, 0, 0, Math.PI * 2);
      c.fill();
    }
  }
  // cabin with warm window
  const cx = W * rng.range(0.3, 0.7);
  const cy = sampleLine(ground, cx / W) + H * 0.05;
  const cw = W * 0.06;
  c.fillStyle = '#5b3a2a';
  c.fillRect(cx - cw / 2, cy - cw * 0.5, cw, cw * 0.5);
  c.beginPath();
  c.moveTo(cx - cw * 0.62, cy - cw * 0.48);
  c.lineTo(cx, cy - cw * 0.95);
  c.lineTo(cx + cw * 0.62, cy - cw * 0.48);
  c.closePath();
  c.fillStyle = '#f4f6ff';
  c.fill();
  c.fillStyle = '#ffcf6b';
  c.fillRect(cx - cw * 0.3, cy - cw * 0.35, cw * 0.18, cw * 0.15);
  c.fillRect(cx + cw * 0.1, cy - cw * 0.35, cw * 0.18, cw * 0.15);
  glow(c, cx, cy - cw * 0.3, cw * 1.2, [255, 190, 90], 0.35);
  // falling snow
  for (let i = 0; i < 500; i++) disc(c, rng.next() * W, rng.next() * H, rng.range(0.5, 2.2) * (W / 1000), 'rgba(255,255,255,0.7)');
  grain(c, W, H, 0.04, 7);
  vignette(c, W, H, 0.3);
}

export function paintNoiseSky(c: Ctx, W: number, H: number, rng: Rng, top: RGB, bottom: RGB, cloudCol: RGB, y1: number): void {
  const n = new Noise2D(rng);
  paintField(c, W, H, (u, v) => {
    const t = Math.min(1, v / (y1 / H));
    const base = mix(top, bottom, t);
    const cl = Math.max(0, n.fbm(u * 4, v * 9, 5) * 1.6 - 0.1);
    const col = mix(base, cloudCol, Math.min(1, cl));
    return [col[0], col[1], col[2], 1];
  });
}
