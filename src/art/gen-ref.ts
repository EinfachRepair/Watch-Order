/**
 * Photographic landscape scenes modelled on classic reference compositions (sunset lavender rows,
 * tulip fields, …): lit heightfields for the ground, soft streaky clouds, sun stars.
 */
import { Rng } from '../core/rng';
import {
  type Ctx, type RGB, fillSky, rgba, shade, mix, glow, grain, vignette, Noise2D, paintField, hslRgb, voxelTerrain, polygon,
} from './kit';

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** Sun on the horizon with a photographic diffraction star. */
export function sunStar(c: Ctx, rng: Rng, x: number, y: number, r: number, warm: RGB, rays = 14): void {
  glow(c, x, y, r * 26, warm, 0.32);
  glow(c, x, y, r * 8, shade(warm, 0.35), 0.7);
  glow(c, x, y, r * 2.6, [255, 250, 235], 0.9);
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2 + rng.range(-0.08, 0.08);
    const len = r * (i % 2 ? rng.range(4, 7) : rng.range(8, 13));
    const w = r * 0.2;
    const g = c.createLinearGradient(x, y, x + Math.cos(a) * len, y + Math.sin(a) * len);
    g.addColorStop(0, rgba(shade(warm, 0.7), 0.5));
    g.addColorStop(1, rgba(warm, 0));
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(x + Math.cos(a + Math.PI / 2) * w, y + Math.sin(a + Math.PI / 2) * w);
    c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    c.lineTo(x + Math.cos(a - Math.PI / 2) * w, y + Math.sin(a - Math.PI / 2) * w);
    c.closePath();
    c.fill();
  }
  c.restore();
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, 'rgba(255,255,250,1)');
  g.addColorStop(0.7, 'rgba(255,252,236,1)');
  g.addColorStop(1, rgba(shade(warm, 0.6), 0));
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

/** Long streaky sunset clouds: lit from below near the sun, darker and cooler away from it. */
function streakClouds(
  c: Ctx, W: number, H: number, rng: Rng, o: { y0: number; y1: number; sunX: number; sunY: number; lit: RGB; mid: RGB; dark: RGB; cover: number },
): void {
  const n = new Noise2D(rng);
  const asp = W / H;
  paintField(c, W, H, (u, v) => {
    const t = (v * H - o.y0) / (o.y1 - o.y0);
    if (t <= 0 || t >= 1) return [0, 0, 0, 0];
    const env = Math.sin(t * Math.PI);
    const wx = u * asp * 1.6 + n.fbm(u * 3, v * 6, 2) * 0.35;
    const wy = v * 9;
    const d = n.fbm(wx, wy, 5) * 0.5 + 0.5 + o.cover;
    const dens = smooth(0.42, 0.7, d) * env;
    if (dens <= 0.002) return [0, 0, 0, 0];
    // light: strongest near the sun and on the cloud undersides (density falling with v)
    const below = n.fbm(wx, wy + 0.25, 5) * 0.5 + 0.5 + o.cover;
    const under = smooth(-0.05, 0.12, d - below);
    const dist = Math.hypot((u * W - o.sunX) / W, (v * H - o.sunY) / H);
    const near = Math.exp(-dist * 2.2);
    let col = mix(o.dark, o.mid, 0.35 + near * 0.65);
    col = mix(col, o.lit, Math.min(1, under * 0.7 + near * 0.45 + (1 - t) * 0.1));
    return [col[0], col[1], col[2], Math.min(0.97, dens * 1.4)];
  }, 1600, { x: 0, y: o.y0, w: W, h: o.y1 - o.y0 });
}

/** Distant hazy ridge silhouette. */
function ridgeSilhouette(c: Ctx, W: number, H: number, rng: Rng, baseY: number, amp: number, col: RGB, alpha = 1): void {
  const n = new Noise2D(rng);
  const pts: [number, number][] = [[0, H]];
  const ph = rng.range(0, 100);
  for (let i = 0; i <= 400; i++) {
    const u = i / 400;
    const m = n.fbm(u * 3 + ph, 0.5, 5) * 0.5 + 0.5;
    const peaks = Math.pow(Math.max(0, n.noise(u * 1.6 + ph, 3.1) * 0.5 + 0.5), 1.6);
    pts.push([u * W, baseY - amp * (m * 0.5 + peaks * 0.9)]);
  }
  pts.push([W, H]);
  polygon(c, pts, rgba(col, alpha));
}

/** Provençal stone hut with a cypress, standing on the far horizon. */
function stoneHut(c: Ctx, rng: Rng, x: number, baseY: number, s: number, lightFromRight: boolean, sunCol: RGB): void {
  const w = s * 1.6;
  const wallH = s * 0.62;
  const roofH = s * 0.2;
  const stone: RGB = [176, 150, 128];
  const lit = mix(stone, sunCol, 0.35);
  const dark = shade(stone, -0.35);
  // cypress behind the hut
  const cx = x + w * (lightFromRight ? 0.62 : 0.3);
  const ch = s * rng.range(2.2, 2.8);
  const cw = s * 0.42;
  const n = new Noise2D(rng);
  const pts: [number, number][] = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const y = baseY - wallH * 0.6 - ch * t;
    const half = cw * Math.pow(Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.95)), 0.8) * (0.85 + n.noise(t * 9, 1) * 0.25) * (1 - t * 0.35);
    pts.push([cx + half, y]);
  }
  for (let i = 40; i >= 0; i--) {
    const t = i / 40;
    const y = baseY - wallH * 0.6 - ch * t;
    const half = cw * Math.pow(Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.95)), 0.8) * (0.85 + n.noise(t * 9, 4) * 0.25) * (1 - t * 0.35);
    pts.push([cx - half, y]);
  }
  const cg = c.createLinearGradient(cx - cw, 0, cx + cw, 0);
  cg.addColorStop(lightFromRight ? 0 : 1, 'rgb(18,32,22)');
  cg.addColorStop(lightFromRight ? 1 : 0, 'rgb(62,82,46)');
  polygon(c, pts, cg);
  // front wall (gable end) and side wall
  const fx = lightFromRight ? x + w * 0.62 : x;
  const fw = w * 0.38;
  const sx = lightFromRight ? x : x + fw;
  const sw = w * 0.62;
  polygon(c, [[sx, baseY], [sx, baseY - wallH], [sx + sw, baseY - wallH], [sx + sw, baseY]], rgba(lightFromRight ? dark : lit));
  polygon(c, [[fx, baseY], [fx, baseY - wallH], [fx + fw / 2, baseY - wallH - roofH], [fx + fw, baseY - wallH], [fx + fw, baseY]], rgba(lightFromRight ? lit : dark));
  // roof
  const ridgeY = baseY - wallH - roofH;
  const roof: RGB = [128, 104, 90];
  if (lightFromRight) polygon(c, [[sx - s * 0.04, baseY - wallH + s * 0.02], [fx + fw / 2 - sw * 0.02, ridgeY], [fx + fw / 2, ridgeY], [fx, baseY - wallH]], rgba(shade(roof, 0.1)));
  else polygon(c, [[fx + fw, baseY - wallH], [fx + fw / 2, ridgeY], [fx + fw / 2 + sw, ridgeY], [sx + sw + s * 0.04, baseY - wallH + s * 0.02]], rgba(shade(roof, 0.1)));
  // stone courses, door and window
  c.fillStyle = rgba(shade(stone, -0.5), 0.25);
  for (let i = 0; i < 40; i++) c.fillRect(x + rng.next() * w, baseY - rng.next() * wallH, s * rng.range(0.05, 0.12), s * 0.025);
  c.fillStyle = 'rgba(40,30,26,0.9)';
  c.fillRect(fx + fw * 0.38, baseY - wallH * 0.62, fw * 0.24, wallH * 0.62);
  c.fillRect(sx + sw * 0.35, baseY - wallH * 0.7, sw * 0.1, wallH * 0.22);
}

/** Endless lavender rows at sunset: lit bush rows with stony furrows, stone hut, sun star. */
export function lavenderField(c: Ctx, W: number, H: number, rng: Rng): void {
  const n = new Noise2D(rng);
  const s = W / 1000;
  const mood = rng.pick([0, 0, 1, 2]);
  // 0: golden sunset, 1: pink dusk, 2: clear morning
  const SKIES: [number, string][][] = [
    [[0, '#5a6aa6'], [0.3, '#9c8fbf'], [0.55, '#e7a9a0'], [0.78, '#ffc98a'], [1, '#fff0c4']],
    [[0, '#3f3f7e'], [0.35, '#8a6aa8'], [0.62, '#e38ca7'], [0.85, '#ffb59a'], [1, '#ffe2c6']],
    [[0, '#5e8fd6'], [0.45, '#97b9e6'], [0.78, '#d8d9ec'], [1, '#fbe7d6']],
  ];
  const SKY_LOW: RGB[] = [[255, 228, 180], [255, 214, 190], [236, 226, 228]];
  const sunCol: RGB = mood === 2 ? [255, 236, 200] : mood === 1 ? [255, 176, 140] : [255, 190, 96];
  const horizon = H * rng.range(0.38, 0.43);
  fillSky(c, W, H, SKIES[mood], horizon);
  const right = rng.chance(0.6);
  const sunX = W * (right ? rng.range(0.74, 0.9) : rng.range(0.1, 0.26));
  const sunY = horizon - H * rng.range(0.004, 0.02);
  // warm band along the horizon
  glow(c, sunX, horizon, W * 0.7, sunCol, 0.3);
  streakClouds(c, W, H, rng, {
    y0: H * 0.02, y1: horizon - H * 0.1, sunX, sunY,
    lit: mood === 2 ? [255, 246, 236] : mood === 1 ? [255, 150, 160] : [255, 150, 92],
    mid: mood === 2 ? [226, 224, 238] : [232, 120, 130],
    dark: mood === 2 ? [168, 178, 206] : [120, 92, 140],
    cover: mood === 2 ? -0.1 : rng.range(0.02, 0.1),
  });
  // distant mountains in two hazy layers
  const hz1: RGB = mood === 2 ? [140, 156, 196] : mix([118, 110, 168], sunCol, 0.18);
  ridgeSilhouette(c, W, H, rng, horizon + 1, H * 0.06, mix(hz1, SKY_LOW[mood], 0.45), 0.9);
  ridgeSilhouette(c, W, H, rng, horizon + 1, H * 0.032, mix(hz1, SKY_LOW[mood], 0.15), 0.95);
  // hut on the horizon (the rows drawn next hide its base)
  const hutX = W * (right ? rng.range(0.24, 0.36) : rng.range(0.6, 0.7));
  if (rng.chance(0.85)) stoneHut(c, rng, hutX, horizon + H * 0.016, H * 0.062, right, sunCol);
  sunStar(c, rng, sunX, sunY, H * 0.012, sunCol);

  // the field: rows of rounded bushes, slightly angled so they converge left/right of centre
  const vpU = rng.range(-0.08, 0.06);
  const camH = 1.35;
  const focal = 1.05;
  const k = (vpU * (W / H)) / focal;
  const P = 1.75;
  const bw = rng.range(0.6, 0.68);
  const hue = rng.range(262, 274);
  const rowOf = (x: number, z: number) => {
    const r = (x - z * k) / P + 0.5;
    return r - Math.floor(r) - 0.5; // -0.5..0.5 across a row, 0 = bush centre
  };
  const height = (x: number, z: number) => {
    const t = rowOf(x, z);
    const q = Math.abs(t) / (bw * 0.5);
    if (q >= 1) return n.noise(x * 6, z * 6) * 0.02;
    const clump = 0.86 + 0.14 * n.noise(z * 1.2, Math.floor((x - z * k) / P + 0.5) * 3.7);
    return 0.62 * Math.sqrt(1 - q * q) * clump + n.noise(x * 18, z * 18) * 0.035;
  };
  const warm = mood === 2 ? [250, 236, 228] as RGB : mix(sunCol, [255, 160, 190], 0.4);
  voxelTerrain(c, W, H, {
    horizon: horizon / H,
    camH,
    focal,
    zNear: 1.1,
    zFar: 900,
    height,
    light: [right ? 0.75 : -0.75, 0.45, 0.6],
    haze: mix(mix([170, 140, 200], sunCol, 0.35), [255, 230, 220], mood === 2 ? 0.4 : 0.15),
    hazeDist: 420,
    maxW: 2600,
    color: (x, z, lit, h) => {
      const t = rowOf(x, z);
      const q = Math.abs(t) / (bw * 0.5);
      if (q >= 1 || h < 0.06) {
        // stony red-brown soil
        const st = n.noise(x * 9, z * 9) * 0.6 + n.noise(x * 40, z * 40) * 0.4;
        let soil: RGB = mix([110, 62, 44], [164, 104, 70], 0.5 + st * 0.5);
        if (n.noise(x * 55, z * 55) > 0.62) soil = [178, 150, 128];
        return shade(soil, -0.3 + lit * 0.35);
      }
      // flowers on top, green stems showing low on the flanks
      const fl = n.noise(x * 26, z * 26) * 0.45 + n.noise(x * 70, z * 70) * 0.35 + n.noise(x * 160, z * 160) * 0.2;
      const green = smooth(0.82, 1, q) * 0.35 + (fl < -0.45 ? 0.25 : 0);
      let col = hslRgb(hue + fl * 12, 48 + fl * 14, 38 + fl * 16);
      col = mix(col, [74, 92, 60], green);
      const lightAmt = Math.min(1, Math.pow(lit, 1.4) * 1.15);
      const shadowCol = hslRgb(hue + 8, 42, 17 + fl * 8);
      const litCol = mix(hslRgb(hue - 4, 55, 62 + fl * 12), warm, 0.18);
      col = lightAmt < 0.5 ? mix(shadowCol, col, lightAmt * 2) : mix(col, litCol, (lightAmt - 0.5) * 2);
      return col;
    },
  });

  // foreground flower spikes standing on the nearest bushes
  const asp = W / H;
  const spikes: [number, number, number][] = [];
  for (let i = 0; i < 2600; i++) {
    const z = 1.15 + Math.pow(rng.next(), 1.7) * 4.5;
    const u = rng.range(-0.55, 0.55);
    const x = (u * asp * z) / focal;
    const t = rowOf(x, z);
    if (Math.abs(t) > bw * 0.45) continue;
    spikes.push([x, z, height(x, z)]);
  }
  spikes.sort((a, b) => b[1] - a[1]);
  for (const [x, z, h] of spikes) {
    const sx = W * (0.5 + (x * focal) / (asp * z));
    const sy = horizon + ((camH - h) / z) * focal * H;
    const len = (rng.range(0.16, 0.34) / z) * focal * H;
    const lean = rng.range(-0.25, 0.25) * len + (sx - W * 0.5) * 0.05 * (len / H) * 6;
    const near = 1 - (z - 1.15) / 4.5;
    c.strokeStyle = rgba(mix([92, 112, 76], [60, 74, 56], rng.next()), 0.9);
    c.lineWidth = Math.max(0.6, s * 1.4 * (0.4 + near));
    c.beginPath();
    c.moveTo(sx, sy + len * 0.25);
    c.quadraticCurveTo(sx + lean * 0.2, sy - len * 0.4, sx + lean, sy - len);
    c.stroke();
    const base = hslRgb(hue + rng.range(-6, 6), rng.range(40, 55), rng.range(44, 60));
    const florets = 9;
    for (let f = 0; f < florets; f++) {
      const ft = 0.55 + (f / florets) * 0.45;
      const px = sx + lean * ft * ft + rng.range(-1, 1) * s * 0.7 * (0.4 + near);
      const py = sy - len * ft;
      const r = s * (0.5 + near * 1.6) * (1.15 - ft * 0.4);
      const sideLit = (right ? 1 : -1) * (px - sx) >= 0;
      const col = sideLit ? mix(base, warm, 0.35) : shade(base, -0.2);
      c.fillStyle = rgba(col, 0.95);
      c.beginPath();
      c.ellipse(px, py, r, r * 1.3, 0, 0, Math.PI * 2);
      c.fill();
    }
  }
  // low sun glare across the field
  glow(c, sunX, horizon, W * 0.45, sunCol, 0.22);
  grain(c, W, H, 0.04, 23);
  vignette(c, W, H, 0.28);
}
