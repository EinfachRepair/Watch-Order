import { Rng } from '../core/rng';
import {
  type Ctx, type RGB, SKY_PALETTES, skyStops, fillSky, sun, mountainRange, mist, reflect, pine, hill, sampleLine,
  rgba, shade, mix, hex, vGradient, disc, glow, stars, grain, vignette, Noise2D, paintField, hslRgb, noiseClouds, voxelTerrain,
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
  const evening = rng.chance(0.3);
  const horizon = rng.range(0.36, 0.42);
  if (evening) fillSky(c, W, H, [[0, '#4a6fb5'], [0.5, '#c9a6b8'], [0.85, '#ffd2a0'], [1, '#fff0c8']], H * horizon);
  else fillSky(c, W, H, [[0, '#5d9ee6'], [0.45, '#a8d4f5'], [0.8, '#eaf6fb'], [1, '#fdf3dc']], H * horizon);
  const sunX = rng.range(0.15, 0.85);
  sun(c, W * sunX, H * horizon * (evening ? 0.75 : 0.3), W * 0.024, [255, 252, 236], evening ? [255, 170, 110] : [255, 240, 190]);
  noiseClouds(c, W, H, rng, { y0: 0.0, y1: horizon * 0.8, coverage: rng.range(-0.25, 0.05), lit: evening ? [255, 226, 200] : [255, 255, 255], shadow: evening ? [170, 140, 170] : [165, 185, 215] });
  const n = new Noise2D(rng);
  const smooth = (e0: number, e1: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  // gentle hills, distant mountains rising behind
  const woodsAt = (x: number, z: number) => n.fbm(x * 0.05 + 11, z * 0.05, 3);
  const height = (x: number, z: number) =>
    n.fbm(x * 0.035, z * 0.035, 3) * 6.5 + n.fbm(x * 0.011 + 7, z * 0.011, 2) * 8 + smooth(170, 290, z) * (n.ridged(x * 0.012, z * 0.012, 3) * 34 - 6) +
    // woodland stands above the fields
    (z < 160 ? smooth(0.36, 0.42, woodsAt(x, z)) * (0.6 + Math.abs(n.noise(x * 2.2, z * 2.2)) * 0.5) : 0);
  // patchwork of fields: a warped grid in world space, so the fields drape over the hills
  const crops: RGB[] = [
    [214, 186, 92], [196, 170, 70], [120, 160, 60], [150, 180, 80], [96, 140, 56], [168, 128, 84], [186, 196, 96], [226, 206, 120],
  ];
  const hash = (i: number, j: number) => {
    const v = Math.sin(i * 127.1 + j * 311.7 + 17.3) * 43758.5453;
    return v - Math.floor(v);
  };
  const hedge: RGB = [52, 86, 40];
  const wood: RGB = [40, 78, 36];
  voxelTerrain(c, W, H, {
    horizon,
    camH: 10,
    focal: 1,
    zNear: 10,
    zFar: 320,
    height,
    light: [(sunX - 0.5) * -2, 0.7, -0.4],
    color: (x, z, lit, h) => {
      const far = smooth(160, 220, z);
      // rotate the grid per region, like real field systems
      const rot = n.noise(x * 0.006, z * 0.006) * 1.2;
      const cr = Math.cos(rot);
      const sr = Math.sin(rot);
      const wx = (x * cr - z * sr) * 0.09 + n.noise(x * 0.03, z * 0.03) * 0.35;
      const wz = (x * sr + z * cr) * 0.13 + n.noise(x * 0.03 + 4, z * 0.03) * 0.35;
      const i = Math.floor(wx);
      const j = Math.floor(wz);
      const r = hash(i, j);
      let col = crops[Math.floor(r * crops.length)];
      // plough lines / crop rows inside a field, fading with distance
      const rows = Math.sin((r > 0.5 ? wx : wz) * 60) * 0.06 * (1 - smooth(20, 60, z));
      col = shade(col, rows + (hash(i + 3, j) - 0.5) * 0.12);
      // woodland patches
      const woods = woodsAt(x, z);
      if (woods > 0.36) {
        // canopy of individual crowns
        const crown = Math.abs(n.noise(x * 2.2, z * 2.2));
        col = mix(col, shade(wood, 0.25 - crown * 0.6), smooth(0.36, 0.4, woods));
      }
      // hedgerows along the field borders
      const ex = Math.min(wx - i, 1 - (wx - i));
      const ez = Math.min(wz - j, 1 - (wz - j));
      const hw = 0.016 * (1 - smooth(50, 120, z));
      if (hw > 0.004) col = mix(col, hedge, smooth(hw, hw * 0.4, Math.min(ex, ez)));
      let shaded = mix(shade(col, -0.45), shade(col, 0.12), Math.min(1, lit * 1.15));
      // distant mountains: blue-grey rock with snow on the tops
      if (far > 0) {
        const rock = mix([86, 100, 130], [170, 182, 205], Math.min(1, lit));
        const snow = smooth(18, 24, h) * smooth(0.5, 0.8, lit);
        shaded = mix(shaded, mix(rock, [250, 250, 255], snow), far);
      }
      return shaded;
    },
    haze: evening ? [236, 200, 190] : [206, 222, 240],
    hazeDist: 140,
    maxW: 2200,
  });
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
  const hue = rng.range(10, 22);
  const evening = rng.chance(0.4);
  const horizon = rng.range(0.34, 0.42);
  if (evening) fillSky(c, W, H, [[0, '#2c3f7a'], [0.45, '#b6789a'], [0.8, '#f4a46e'], [1, '#ffd7a0']], H * horizon);
  else fillSky(c, W, H, [[0, '#2f66b3'], [0.55, '#8fc0ec'], [1, '#f6e2c4']], H * horizon);
  const sunX = rng.range(0.15, 0.85);
  if (evening) sun(c, W * sunX, H * horizon * 0.8, W * 0.024, [255, 246, 220], [255, 150, 90]);
  noiseClouds(c, W, H, rng, { y0: 0.0, y1: horizon * 0.75, coverage: evening ? -0.3 : -0.15, lit: evening ? [255, 214, 190] : [255, 255, 255], shadow: evening ? [150, 110, 150] : [175, 190, 215], sy: 12 });
  const n = new Noise2D(rng);
  const ph = rng.range(0, 6.28);
  const bend = rng.range(0.12, 0.22);
  const steps = rng.int(3, 5);
  const top = 6;
  const water = -0.9;
  const smooth = (e0: number, e1: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  // the river winds away from the viewer; canyon walls rise in terraces with flat ledges
  const riverX = (z: number) => Math.sin(z * 0.05 + ph) * z * bend;
  const height = (x: number, z: number) => {
    const d = Math.abs(x - riverX(z));
    const w = 1.1 + z * 0.025;
    const v = smooth(w, w * 3.5 + n.noise(x * 0.05, z * 0.05) * w, d);
    let h = v * (top + n.fbm(x * 0.025, z * 0.025, 2) * 3.5) + (v > 0.02 ? n.ridged(x * 0.09, z * 0.09, 2) * 1.1 * v : 0);
    const st = (h * steps) / top;
    const f = st - Math.floor(st);
    h = ((Math.floor(st) + Math.pow(smooth(0, 1, f), 5)) * top) / steps - 1.3;
    return Math.max(h, water);
  };
  const rock = hslRgb(hue, 58, 50);
  const dark = hslRgb(hue + 8, 45, 22);
  const sage: RGB = [138, 146, 104];
  const river: RGB = evening ? [96, 120, 160] : [70, 140, 150];
  voxelTerrain(c, W, H, {
    horizon,
    camH: 10.5,
    focal: 0.95,
    zNear: 1,
    zFar: 170,
    height,
    light: [(sunX - 0.5) * -2.2, 0.55, -0.5],
    color: (x, z, lit, h) => {
      if (h <= water + 1e-3) {
        const glint = Math.pow(Math.max(0, n.noise(x * 0.6, z * 0.15)), 3) * 0.6;
        return mix(river, [235, 245, 250], glint);
      }
      // sedimentary strata, gently warped
      const band = Math.sin(h * 4.4 + n.noise(x * 0.04, z * 0.04) * 0.9);
      const fineBand = Math.sin(h * 17 + n.noise(x * 0.1, z * 0.1) * 1.5);
      const base = hslRgb(hue + band * 8, 55 + band * 10, 45 + band * 13 + fineBand * 4);
      let col = mix(dark, shade(base, 0.08), Math.min(1, lit * 1.3));
      // ledges facing up catch scrub and light
      if (lit > 0.82) col = mix(col, sage, Math.min(0.55, (lit - 0.82) * 3 * (0.5 + 0.5 * n.noise(x * 0.4, z * 0.4))));
      return mix(col, rock, 0.06);
    },
    haze: evening ? [230, 160, 150] : [205, 205, 220],
    hazeDist: 80,
    maxW: 2200,
  });
  grain(c, W, H, 0.045, 6);
  vignette(c, W, H, 0.28);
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
  // alpine range as a lit heightfield: sharp ridged peaks behind a broad valley, snow above a
  // ragged snow line and on gentle, sun-facing slopes; dark rock in the steep flanks
  const n = new Noise2D(rng);
  const horizon = 0.5;
  const valley = rng.range(-0.15, 0.15);
  const smooth = (e0: number, e1: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  // ridged noise with a softened crease: the hard |n| kink made the lighting flicker along crests
  const ridge = (x: number, z: number) => {
    let sum = 0;
    let amp = 0.5;
    let f = 1;
    for (let i = 0; i < 5; i++) {
      const v = n.noise(x * f, z * f);
      const r = 1 - Math.sqrt(v * v + 0.004);
      sum += r * r * amp;
      amp *= 0.5;
      f *= 2.03;
    }
    return sum;
  };
  const height = (x: number, z: number) => {
    const rise = smooth(10, 46, z) * (0.55 + 0.45 * smooth(0, 1, Math.abs(x / z - valley) * 2.5));
    return rise * (ridge(x * 0.028, z * 0.028) * 27 + n.fbm(x * 0.01, z * 0.01, 2) * 9) - 1;
  };
  const snowLine = rng.range(8, 12);
  const snowLit: RGB = night ? [205, 214, 245] : [255, 252, 248];
  const snowShade: RGB = night ? [62, 74, 128] : [138, 158, 205];
  const rockLit: RGB = night ? [84, 88, 122] : [124, 116, 118];
  const rockShade: RGB = night ? [28, 34, 60] : [50, 54, 76];
  const forest: RGB = night ? [20, 34, 44] : [34, 62, 58];
  const sunSide = night ? 0.7 : rng.range(-1, 1);
  voxelTerrain(c, W, H, {
    horizon,
    camH: 2.4,
    focal: 1,
    zNear: 2,
    zFar: 240,
    height,
    light: [sunSide, 0.6, -0.45],
    color: (x, z, lit, h) => {
      const rough = n.noise(x * 0.3, z * 0.3);
      // snow clings above the snow line and on gentle slopes that face the light
      const snow = smooth(-0.2, 0.25, (h - snowLine) * 0.22 + (lit - 0.62) * 1.3 + rough * 0.3);
      let rock = mix(rockShade, rockLit, Math.min(1, lit * 1.15));
      // conifer forest on the lower slopes, dusted with snow
      const trees = smooth(5.5, 3, h + rough * 1.2) * smooth(-0.6, 0.8, h);
      const wood = mix(shade(forest, -0.35), shade(forest, 0.25), Math.min(1, lit * 1.2));
      rock = mix(rock, mix(wood, snowShade, Math.max(0, n.noise(x * 5, z * 5)) * 0.35), trees);
      const sn = mix(snowShade, snowLit, Math.min(1, Math.pow(lit, 0.8) * 1.15));
      return mix(rock, sn, Math.min(1, snow * (1 - trees * 0.7)));
    },
    haze: night ? [92, 104, 160] : [222, 222, 240],
    hazeDist: 95,
    maxW: 2200,
  });
  mist(c, W, H * 0.62, H * 0.06, night ? [90, 100, 160] : [245, 240, 248], 0.3);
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
