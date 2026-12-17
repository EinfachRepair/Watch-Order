/**
 * Photographic landscape scenes modelled on classic reference compositions (sunset lavender rows,
 * tulip fields, …): lit heightfields for the ground, soft streaky clouds, sun stars.
 */
import { Rng } from '../core/rng';
import {
  type Ctx, type RGB, fillSky, rgba, shade, mix, glow, grain, vignette, Noise2D, paintField, hslRgb, voxelTerrain, polygon, cloud, vGradient, reflect, makeCanvas, ctx2d,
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

// ------------------------------------------------------------------ tulips

type Tulip = { body: RGB; edge: RGB; dark: RGB };

/** One tulip cup (three visible petals) with a light gradient; s = head height in pixels. */
function tulipHead(c: Ctx, rng: Rng, x: number, y: number, s: number, t: Tulip, lightLeft: boolean, tilt: number): void {
  const w = s * 0.8;
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  const petal = (cx: number, pw: number, ph: number, rot: number, col: RGB, edge: RGB, dark: RGB, open: number) => {
    c.save();
    c.translate(cx, s * 0.42);
    c.rotate(rot);
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(-pw * (0.62 + open), -ph * 0.08, -pw * 0.62, -ph * 0.78, 0, -ph);
    c.bezierCurveTo(pw * 0.62, -ph * 0.78, pw * (0.62 + open), -ph * 0.08, 0, 0);
    c.closePath();
    const g = c.createLinearGradient(0, 0, 0, -ph);
    g.addColorStop(0, rgba(dark));
    g.addColorStop(0.45, rgba(col));
    g.addColorStop(0.8, rgba(mix(col, edge, 0.55)));
    g.addColorStop(1, rgba(edge));
    c.fillStyle = g;
    c.fill();
    // side light
    const g2 = c.createLinearGradient(-pw * 0.6, 0, pw * 0.6, 0);
    g2.addColorStop(lightLeft ? 0 : 1, 'rgba(255,255,255,0.32)');
    g2.addColorStop(0.5, 'rgba(255,255,255,0)');
    g2.addColorStop(lightLeft ? 1 : 0, 'rgba(40,0,30,0.28)');
    c.fillStyle = g2;
    c.fill();
    if (s > 26) {
      // fine veins
      c.strokeStyle = rgba(shade(col, -0.25), 0.25);
      c.lineWidth = Math.max(0.5, s * 0.008);
      for (let k = -2; k <= 2; k++) {
        c.beginPath();
        c.moveTo(0, -ph * 0.05);
        c.quadraticCurveTo(k * pw * 0.14, -ph * 0.5, k * pw * 0.1, -ph * 0.92);
        c.stroke();
      }
    }
    c.restore();
  };
  const open = rng.range(0, 0.18);
  const back = shade(t.body, -0.22);
  petal(-w * 0.16, w * 0.62, s * 0.9, -0.22 - open, back, mix(t.edge, back, 0.3), shade(t.dark, -0.2), open);
  petal(w * 0.16, w * 0.62, s * 0.9, 0.22 + open, back, mix(t.edge, back, 0.3), shade(t.dark, -0.2), open);
  petal(-w * 0.1, w * 0.66, s * 0.95, -0.1 - open * 0.5, t.body, t.edge, t.dark, open);
  petal(w * 0.1, w * 0.66, s * 0.95, 0.1 + open * 0.5, shade(t.body, -0.06), t.edge, t.dark, open);
  petal(0, w * 0.7, s, rng.range(-0.05, 0.05), shade(t.body, 0.04), t.edge, t.dark, open * 0.5);
  c.restore();
}

function tulipLeaf(c: Ctx, x: number, y: number, len: number, wid: number, ang: number, col: RGB, lightLeft: boolean): void {
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  c.beginPath();
  c.moveTo(-wid * 0.5, 0);
  c.bezierCurveTo(-wid * 0.8, -len * 0.4, -wid * 0.3, -len * 0.85, wid * 0.08, -len);
  c.bezierCurveTo(wid * 0.25, -len * 0.7, wid * 0.7, -len * 0.4, wid * 0.5, 0);
  c.closePath();
  const g = c.createLinearGradient(-wid * 0.6, 0, wid * 0.6, 0);
  g.addColorStop(lightLeft ? 0 : 1, rgba(shade(col, 0.25)));
  g.addColorStop(0.5, rgba(col));
  g.addColorStop(lightLeft ? 1 : 0, rgba(shade(col, -0.35)));
  c.fillStyle = g;
  c.fill();
  c.restore();
}

/** Deciduous tree with a loose leafy crown (many small leaf clumps). */
function airyTree(c: Ctx, rng: Rng, x: number, baseY: number, h: number, leaf: RGB, haze: RGB, hazeA: number): void {
  const trunk = mix([70, 62, 54], haze, hazeA);
  c.strokeStyle = rgba(trunk);
  c.lineCap = 'round';
  c.lineWidth = Math.max(1, h * 0.035);
  const crownY = baseY - h * 0.62;
  c.beginPath();
  c.moveTo(x, baseY);
  c.lineTo(x + rng.range(-0.02, 0.02) * h, crownY);
  c.stroke();
  for (let i = 0; i < 5; i++) {
    c.lineWidth = Math.max(0.6, h * 0.015);
    c.beginPath();
    c.moveTo(x, crownY + h * 0.05);
    c.lineTo(x + rng.range(-0.25, 0.25) * h, crownY - rng.range(0.1, 0.3) * h);
    c.stroke();
  }
  const cw = h * rng.range(0.28, 0.36);
  const ch = h * 0.42;
  const cy = baseY - h * 0.66;
  const clumps = Math.max(40, Math.round(h * 2.6));
  for (let i = 0; i < clumps; i++) {
    const a = rng.next() * Math.PI * 2;
    const r = Math.sqrt(rng.next());
    const px = x + Math.cos(a) * r * cw;
    const py = cy + Math.sin(a) * r * ch * 0.85 - ch * 0.05;
    if (rng.chance(0.12) && r > 0.6) continue; // gaps in the crown
    const lit = 0.5 + 0.5 * (-Math.sin(a) * r);
    const col = mix(mix(shade(leaf, -0.35), shade(leaf, 0.2), lit), haze, hazeA);
    c.fillStyle = rgba(col);
    c.beginPath();
    c.arc(px, py, h * rng.range(0.022, 0.05), 0, Math.PI * 2);
    c.fill();
  }
}

/** Low close-up of blooming tulip bands under a bright spring sky (new motif). */
export function tulipBloom(c: Ctx, W: number, H: number, rng: Rng): void {
  const s = W / 1000;
  const horizon = H * rng.range(0.38, 0.42);
  fillSky(c, W, H, [[0, '#1f5fc8'], [0.45, '#3f86e0'], [0.8, '#8fbdf0'], [1, '#d8ebfa']], horizon);
  const lightLeft = rng.chance(0.6);
  const sunX = lightLeft ? W * rng.range(0.12, 0.3) : W * rng.range(0.7, 0.88);
  const sunY = H * rng.range(0.02, 0.08);
  // a few cumulus clouds
  for (let i = 0; i < rng.int(3, 6); i++) {
    const cx = W * rng.next();
    const cy = H * rng.range(0.12, 0.33);
    const cw = W * rng.range(0.1, 0.22);
    cloud(c, rng, cx, cy, cw, cw * 0.32, [255, 255, 255], [196, 212, 232], 0.95);
  }
  sunStar(c, rng, sunX, sunY, H * 0.018, [255, 248, 220], 12);
  // long soft rays
  c.save();
  c.globalCompositeOperation = 'screen';
  for (let i = 0; i < 10; i++) {
    const a = Math.PI * 0.5 + (lightLeft ? -1 : 1) * rng.range(-0.1, 0.9);
    const len = H * rng.range(0.4, 0.7);
    const g = c.createLinearGradient(sunX, sunY, sunX + Math.cos(a) * len, sunY + Math.sin(a) * len);
    g.addColorStop(0, 'rgba(255,255,240,0.14)');
    g.addColorStop(1, 'rgba(255,255,240,0)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(sunX, sunY);
    c.lineTo(sunX + Math.cos(a - 0.03) * len, sunY + Math.sin(a - 0.03) * len);
    c.lineTo(sunX + Math.cos(a + 0.03) * len, sunY + Math.sin(a + 0.03) * len);
    c.fill();
  }
  c.restore();

  // grass strip and the tree row on the horizon
  const haze: RGB = [200, 222, 244];
  c.fillStyle = vGradient(c, 0, horizon - H * 0.004, horizon + H * 0.03, [[0, '#a4c48a'], [1, '#5f9a3e']]);
  c.fillRect(0, horizon - H * 0.004, W, H * 0.034);
  const treeH = H * rng.range(0.1, 0.14);
  const gap = treeH * rng.range(0.55, 0.7);
  for (let x = -gap * rng.next(); x < W + gap; x += gap * rng.range(0.85, 1.15)) {
    const far = Math.abs(x - W * 0.5) / W; // slight barrel: trees smaller toward the edges
    const th = treeH * (1 - far * 0.5) * rng.range(0.85, 1.1);
    airyTree(c, rng, x, horizon + H * 0.004, th, [52, 110, 40], haze, 0.12 + far * 0.25);
    if (rng.chance(0.4)) {
      // flag poles between the trees
      const fx = x + gap * 0.5;
      const fh = th * rng.range(0.45, 0.6);
      c.strokeStyle = 'rgba(220,220,220,0.9)';
      c.lineWidth = Math.max(1, s * 0.8);
      c.beginPath();
      c.moveTo(fx, horizon + H * 0.004);
      c.lineTo(fx, horizon - fh);
      c.stroke();
      c.fillStyle = rgba(rng.pick<RGB>([[200, 40, 50], [40, 90, 180], [240, 240, 240], [60, 150, 80]]), 0.9);
      c.fillRect(fx, horizon - fh, fh * 0.22, fh * 0.14);
    }
  }

  // bands of colour, far to near: each band holds rows of tulips at a depth range
  const PALS: Tulip[] = [
    { body: [228, 60, 140], edge: [255, 236, 246], dark: [150, 30, 80] }, // pink with white flame
    { body: [236, 236, 228], edge: [255, 255, 252], dark: [168, 180, 140] }, // white
    { body: [222, 32, 30], edge: [255, 110, 70], dark: [130, 14, 20] }, // red
    { body: [255, 206, 40], edge: [255, 244, 170], dark: [190, 130, 20] }, // yellow
    { body: [150, 70, 190], edge: [220, 170, 240], dark: [80, 30, 110] }, // purple
    { body: [255, 128, 40], edge: [255, 200, 120], dark: [180, 60, 10] }, // orange
  ];
  const order = rng.pick([[2, 1, 0], [3, 2, 0], [4, 1, 2], [5, 3, 0], [2, 3, 4], [1, 4, 0]]);
  // wide-angle lens close above the flowers, so the far colour bands still read as stripes
  const camH = 0.95;
  const f = 0.62;
  const zFar = 44;
  const zNear = 0.5;
  const bandZ = [zFar, (camH * f) / rng.range(0.06, 0.08), (camH * f) / rng.range(0.13, 0.16), 0];
  const bandOf = (z: number) => (z > bandZ[1] ? 0 : z > bandZ[2] ? 1 : 2);
  // ground under the flowers: dark green with a band tint
  paintField(c, W, H, (u, v) => {
    const y = v * H;
    const z = (camH * f * H) / Math.max(1, y - horizon);
    if (z > zFar) return [96, 140, 70, 1];
    const t = PALS[order[bandOf(z)]];
    const col = mix([40, 70, 32], t.body, Math.min(0.85, 0.15 + z / 40));
    return [col[0], col[1], col[2], 1];
  }, 900, { x: 0, y: horizon + H * 0.02, w: W, h: H - horizon - H * 0.02 });
  // tulip rows, back to front
  const headH = 0.075;
  const stemH = 0.42;
  const asp = W / H;
  let z = zFar;
  while (z > zNear) {
    const band = bandOf(z);
    const t = PALS[order[band]];
    const pxPerM = (f * H) / z;
    const groundY = horizon + camH * pxPerM;
    const headY = horizon + (camH - stemH) * pxPerM;
    const hs = headH * pxPerM;
    const spacing = 0.11 * pxPerM;
    const fogA = Math.min(0.55, Math.pow(z / zFar, 1.5) * 0.55);
    const x0 = -((z * asp) / f) * 0.6;
    // fake fisheye: rows rise slightly toward the edges (like the reference photo)
    const bend = (x: number) => -Math.pow((x - W / 2) / (W / 2), 2) * H * 0.018 * (1 - z / zFar);
    for (let xm = x0 + rng.range(0, 0.1); xm < -x0; xm += 0.11 * rng.range(0.8, 1.2)) {
      const sx = W / 2 + xm * pxPerM + rng.range(-0.3, 0.3) * spacing;
      if (sx < -hs * 2 || sx > W + hs * 2) continue;
      const hy = headY + bend(sx) + rng.range(-0.06, 0.06) * stemH * pxPerM;
      let tt = t;
      if (rng.chance(0.012)) tt = PALS[rng.int(0, PALS.length - 1)]; // stray colours
      if (hs < 3) {
        c.fillStyle = rgba(mix(mix(tt.body, tt.edge, rng.range(0, 0.4)), haze, fogA));
        c.fillRect(sx - hs * 0.45, hy - hs * 0.5, Math.max(1, hs * 0.9), Math.max(1, hs));
        continue;
      }
      // stem and leaves
      c.strokeStyle = rgba(mix([70, 120, 50], haze, fogA));
      c.lineWidth = Math.max(1, hs * 0.1);
      c.beginPath();
      c.moveTo(sx, hy + hs * 0.4);
      c.lineTo(sx + rng.range(-0.1, 0.1) * hs, groundY + bend(sx));
      c.stroke();
      if (hs > 10) {
        const leafC = mix(rng.pick<RGB>([[92, 140, 70], [78, 128, 76], [104, 150, 84]]), haze, fogA);
        tulipLeaf(c, sx - hs * 0.1, groundY + bend(sx), (stemH * 0.55) * pxPerM, hs * 0.45, rng.range(-0.5, -0.1), leafC, lightLeft);
        tulipLeaf(c, sx + hs * 0.1, groundY + bend(sx), (stemH * 0.45) * pxPerM, hs * 0.4, rng.range(0.1, 0.5), leafC, lightLeft);
      }
      if (hs < 9) {
        const g = c.createLinearGradient(0, hy - hs * 0.5, 0, hy + hs * 0.5);
        g.addColorStop(0, rgba(mix(tt.edge, haze, fogA)));
        g.addColorStop(1, rgba(mix(tt.body, haze, fogA)));
        c.fillStyle = g;
        c.beginPath();
        c.ellipse(sx, hy, hs * 0.36, hs * 0.5, 0, 0, Math.PI * 2);
        c.fill();
      } else {
        const ft: Tulip = { body: mix(tt.body, haze, fogA), edge: mix(tt.edge, haze, fogA), dark: mix(tt.dark, haze, fogA) };
        tulipHead(c, rng, sx, hy - hs * 0.45, hs, ft, lightLeft, rng.range(-0.12, 0.12));
      }
    }
    z -= Math.max(0.035, z * 0.045);
  }
  grain(c, W, H, 0.03, 31);
  vignette(c, W, H, 0.22);
}

// ------------------------------------------------------------------ cherry blossom & volcano

/** Five-petal blossom. */
function blossom(c: Ctx, x: number, y: number, r: number, rot: number, petal: RGB, heart: RGB): void {
  for (let i = 0; i < 5; i++) {
    const a = rot + (i / 5) * Math.PI * 2;
    c.fillStyle = rgba(i % 2 ? petal : shade(petal, -0.04));
    c.beginPath();
    c.ellipse(x + Math.cos(a) * r * 0.52, y + Math.sin(a) * r * 0.52, r * 0.55, r * 0.42, a, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = rgba(heart);
  c.beginPath();
  c.arc(x, y, r * 0.17, 0, Math.PI * 2);
  c.fill();
}

/** Blossom branch growing in from the left edge; returns nothing, draws wood then flowers. */
function blossomBranches(c: Ctx, W: number, H: number, rng: Rng, starts: [number, number, number][]): void {
  type Seg = { x1: number; y1: number; x2: number; y2: number; w: number; d: number };
  const segs: Seg[] = [];
  const grow = (x: number, y: number, ang: number, len: number, w: number, d: number) => {
    const steps = 8;
    let a = ang;
    for (let i = 0; i < steps; i++) {
      // twigs droop a little under the weight of the flowers
      a += rng.range(-0.2, 0.2) + (ang - a) * 0.25 + (d > 0 ? 0.03 : 0);
      const nx = x + (Math.cos(a) * len) / steps;
      const ny = y + (Math.sin(a) * len) / steps;
      const ww = w * (1 - (i / steps) * 0.7);
      segs.push({ x1: x, y1: y, x2: nx, y2: ny, w: ww, d });
      if (d < 3 && i > 0 && segs.length < 640 && rng.chance([0.7, 0.5, 0.36][d])) {
        const side = rng.chance(0.5) ? 1 : -1;
        grow(nx, ny, a + side * rng.range(0.4, 1.0), len * rng.range(0.38, 0.55), ww * 0.55, d + 1);
      }
      x = nx;
      y = ny;
    }
  };
  for (const [x, y, ang] of starts) grow(x, y, ang, W * rng.range(0.4, 0.52), H * 0.032, 0);
  c.lineCap = 'round';
  for (const sg of segs) {
    c.strokeStyle = 'rgb(46,32,30)';
    c.lineWidth = Math.max(1, sg.w);
    c.beginPath();
    c.moveTo(sg.x1, sg.y1);
    c.lineTo(sg.x2, sg.y2);
    c.stroke();
  }
  for (const sg of segs) {
    if (sg.w < 3) continue;
    c.strokeStyle = 'rgba(150,120,110,0.35)';
    c.lineWidth = sg.w * 0.25;
    c.beginPath();
    c.moveTo(sg.x1, sg.y1 - sg.w * 0.25);
    c.lineTo(sg.x2, sg.y2 - sg.w * 0.25);
    c.stroke();
  }
  // flowers: tight clusters strung along the twigs; back layer darker, lit from above
  const r0 = H * 0.0105;
  for (let layer = 0; layer < 2; layer++) {
    for (const sg of segs) {
      if (rng.chance([0.7, 0.2, 0.08, 0.05][sg.d])) continue;
      const t = rng.next();
      const cx = sg.x1 + (sg.x2 - sg.x1) * t;
      const cy = sg.y1 + (sg.y2 - sg.y1) * t;
      const count = layer === 0 ? rng.int(4, 8) : rng.int(3, 6);
      for (let f = 0; f < count; f++) {
        const dy = rng.range(-1, 1) * r0 * 1.3;
        const px = cx + rng.range(-1, 1) * r0 * 1.5;
        const py = cy + dy;
        const r = r0 * rng.range(0.75, 1.15);
        const up = 0.5 - dy / (r0 * 2.6); // upper flowers catch more light
        const tone = layer === 0 ? rng.range(0.25, 0.45) : rng.range(0, 0.2) * (1 - up * 0.6);
        const petal = mix([255, 240, 245], [226, 150, 182], tone);
        blossom(c, px, py, r, rng.next() * 6, petal, mix(petal, mix([224, 120, 156], [150, 60, 90], tone), 0.65));
      }
    }
  }
}

/** Snow-capped volcano above a mirror lake, framed by a cherry branch in full bloom. */
export function cherryBlossom(c: Ctx, W: number, H: number, rng: Rng): void {
  const n = new Noise2D(rng);
  const horizon = H * rng.range(0.6, 0.66);
  const dusk = rng.chance(0.25);
  fillSky(c, W, H, dusk
    ? [[0, '#5b6fb6'], [0.5, '#c79bc0'], [0.85, '#f6c6b8'], [1, '#fde2cc']]
    : [[0, '#3f86d8'], [0.55, '#7fb2e6'], [0.9, '#bcd8f2'], [1, '#d8e8f6']], horizon);
  const asp = W / H;
  const right = rng.chance(0.75);
  const vu = right ? rng.range(0.14, 0.22) : rng.range(-0.22, -0.14);
  const zc = 260;
  const focal = 2.0;
  const xc = (vu * asp * zc) / focal;
  const R = 115;
  const Hc = rng.range(34, 40);
  const sideways = rng.range(0.85, 1.05);
  const volc = (x: number, z: number) => {
    const dx = (x - xc) / sideways;
    const dz = z - zc;
    const r = Math.hypot(dx, dz) / R;
    if (r >= 1) return -1;
    const ang = Math.atan2(dz, dx);
    let h = Hc * Math.pow(1 - r, 1.75);
    h = Math.min(h, Hc * 0.92 + (h - Hc * 0.92) * 0.15);
    const gully = Math.abs(n.noise(ang * 9, r * 2.5));
    h -= 1.6 * (1 - gully) * smooth(0.04, 0.4, r) * (1 - r);
    return h + n.fbm(x * 0.05, z * 0.05, 3) * 0.6 * r;
  };
  voxelTerrain(c, W, H, {
    horizon: horizon / H,
    camH: 0.25,
    focal,
    zNear: zc - R - 5,
    zFar: zc + R + 5,
    height: volc,
    light: [right ? -0.75 : 0.75, 0.55, -0.25],
    haze: dusk ? [190, 170, 200] : [176, 200, 232],
    hazeDist: 900,
    maxW: 2600,
    color: (x, z, lit, h) => {
      if (h < 0) return [96, 110, 120];
      const ang = Math.atan2(z - zc, (x - xc) / sideways);
      const streak = n.noise(ang * 18, 1.3) * 0.5 + n.noise(ang * 41, 2.1) * 0.3;
      const snowLine = Hc * (0.36 - streak * 0.2) + n.noise(x * 0.2, z * 0.2) * 1.2;
      if (h > snowLine) {
        const sh: RGB = dusk ? [176, 160, 200] : [150, 170, 210];
        return mix(sh, [255, 255, 255], Math.min(1, lit * 1.15));
      }
      const low = smooth(Hc * 0.08, Hc * 0.3, h);
      const rock = mix([44, 60, 62], mix([96, 92, 112], [110, 96, 96], streak * 0.5 + 0.5), low);
      return mix(shade(rock, -0.4), shade(rock, 0.25), lit);
    },
  });
  // a little cloud on the flank
  const peakX = W * (0.5 + vu);
  cloud(c, rng, peakX + (right ? -1 : 1) * W * rng.range(0.1, 0.18), horizon - H * rng.range(0.1, 0.16), W * 0.16, H * 0.05, [255, 255, 255], [200, 214, 234], 0.9);
  // far shore: tree line, a few houses
  const shoreY = horizon;
  for (let i = 0; i < 1400; i++) {
    const x = rng.next() * W;
    const hgt = H * (0.006 + Math.pow(rng.next(), 2) * 0.016) * (0.6 + 0.8 * (n.noise(x / W * 6, 7) * 0.5 + 0.5));
    c.fillStyle = rgba(mix([30, 48, 44], [70, 84, 80], rng.next() * 0.5));
    c.beginPath();
    c.ellipse(x, shoreY - hgt * 0.5, hgt * 0.5, hgt * 0.6, 0, 0, Math.PI * 2);
    c.fill();
  }
  for (let i = 0; i < rng.int(3, 7); i++) {
    const x = W * rng.range(0.3, 0.95);
    const bw = W * rng.range(0.008, 0.025);
    const bh = H * rng.range(0.006, 0.016);
    c.fillStyle = rgba(mix([226, 214, 196], [190, 180, 170], rng.next()));
    c.fillRect(x, shoreY - bh, bw, bh);
    c.fillStyle = 'rgba(90,70,60,0.8)';
    c.fillRect(x, shoreY - bh, bw, bh * 0.18);
  }
  c.fillStyle = 'rgb(40,52,50)';
  c.fillRect(0, shoreY - 1, W, Math.max(2, H * 0.003));
  reflect(c, W, H, Math.round(shoreY + Math.max(2, H * 0.003)), dusk ? [80, 80, 140] : [52, 92, 150], 0.38, 0.6);
  // a lone boat
  if (rng.chance(0.7)) {
    const bx = W * rng.range(0.4, 0.7);
    const by = horizon + H * rng.range(0.012, 0.03);
    c.fillStyle = 'rgba(40,60,90,0.9)';
    c.beginPath();
    c.ellipse(bx, by, W * 0.01, H * 0.003, 0, 0, Math.PI * 2);
    c.fill();
    c.fillRect(bx - W * 0.001, by - H * 0.008, W * 0.002, H * 0.007);
  }
  // the blossom branch from the left (or right) edge
  const from = right ? -W * 0.02 : W * 1.02;
  const dir = right ? 0 : Math.PI;
  blossomBranches(c, W, H, rng, [
    [from, H * rng.range(0.05, 0.15), dir + (right ? 1 : -1) * rng.range(0.15, 0.35)],
    [from, H * rng.range(0.35, 0.5), dir + (right ? -1 : 1) * rng.range(0.05, 0.25)],
  ]);
  // drifting petals
  for (let i = 0; i < 90; i++) {
    const x = rng.next() * W;
    const y = rng.next() * H;
    c.fillStyle = 'rgba(250,214,226,0.8)';
    c.beginPath();
    c.ellipse(x, y, H * 0.004, H * 0.0025, rng.next() * 3, 0, Math.PI * 2);
    c.fill();
  }
  grain(c, W, H, 0.03, 37);
  vignette(c, W, H, 0.18);
}

// ------------------------------------------------------------------ alpine lake

/** Spruce/fir with drooping branch tiers, lit from one side. */
export function fir(c: Ctx, rng: Rng, x: number, base: number, h: number, col: RGB, lightLeft: boolean, haze?: RGB, hazeA = 0, snow = 0, widthMul = 1): void {
  const top = base - h;
  const tint = (k: RGB) => (haze ? mix(k, haze, hazeA) : k);
  c.strokeStyle = rgba(tint([52, 38, 30]));
  c.lineWidth = Math.max(1, h * 0.012);
  c.beginPath();
  c.moveTo(x, base);
  c.lineTo(x, top + h * 0.05);
  c.stroke();
  const step = Math.max(1.5, h * 0.024);
  for (let y = top; y < base - h * 0.04; y += step * rng.range(0.8, 1.2)) {
    const t = (y - top) / h;
    for (const side of [-1, 1]) {
      const half = (h * 0.19 * Math.pow(Math.min(1, t * 1.2), 0.8) * rng.range(0.6, 1.2) + h * 0.006) * widthMul;
      const lit = (side === -1) === lightLeft;
      const shadeAmt = (lit ? 0.1 : -0.32) - t * 0.18 + rng.range(-0.08, 0.08);
      const tipX = x + side * half;
      const tipY = Math.min(y + half * rng.range(0.25, 0.7), base - h * 0.02);
      c.fillStyle = rgba(tint(shade(col, shadeAmt)));
      c.beginPath();
      c.moveTo(x, y - step * 0.3);
      c.quadraticCurveTo(x + side * half * 0.55, y - step * 0.2, tipX, tipY);
      c.quadraticCurveTo(x + side * half * 0.5, y + step * 1.4, x, y + step * 1.6);
      c.closePath();
      c.fill();
      if (snow > 0 && rng.chance(snow)) {
        // snow lying on the upper side of the branch
        c.strokeStyle = rgba(tint(lit ? [250, 252, 255] : [196, 210, 232]));
        c.lineWidth = Math.max(1, step * rng.range(0.5, 0.9));
        c.beginPath();
        c.moveTo(x + side * half * 0.1, y - step * 0.15);
        c.quadraticCurveTo(x + side * half * 0.55, y - step * 0.05, x + side * half * rng.range(0.7, 0.95), tipY - step * 0.2);
        c.stroke();
      }
      if (h > 60) {
        // needle tufts along the upper edge
        c.strokeStyle = rgba(tint(shade(col, shadeAmt + 0.22)), 0.7);
        c.lineWidth = Math.max(0.7, h * 0.0035);
        const tufts = Math.max(2, Math.round(half / (h * 0.012)));
        for (let k = 1; k <= tufts; k++) {
          const u = k / tufts;
          const px = x + side * half * u;
          const py = y + (tipY - y) * u * u - step * 0.1;
          c.beginPath();
          c.moveTo(px, py);
          c.lineTo(px + side * h * 0.008, py + h * 0.012);
          c.stroke();
        }
      }
    }
  }
}

/** Turquoise lake in a limestone cirque, seen from a forested slope (reference: alpine lake). */
export function alpineLake(c: Ctx, W: number, H: number, rng: Rng): void {
  const n = new Noise2D(rng);
  const horizon = H * rng.range(0.42, 0.47);
  fillSky(c, W, H, [[0, '#1a55c0'], [0.5, '#2f74d6'], [0.85, '#6ea6e6'], [1, '#a9cdf0']], horizon + H * 0.2);
  // cumulus
  for (let i = 0; i < rng.int(4, 7); i++) {
    const cw = W * rng.range(0.12, 0.26);
    cloud(c, rng, W * rng.next(), H * rng.range(0.08, 0.3), cw, cw * 0.4, [255, 255, 255], [176, 196, 226], 1);
  }
  const lightLeft = rng.chance(0.6);
  const camH = 90;
  const lx0 = rng.range(-60, 60);
  const lz0 = rng.range(400, 460);
  const la = rng.range(230, 300);
  const lb = rng.range(130, 170);
  const ridgeN = (x: number, z: number) => {
    let s = 0;
    let a = 0.5;
    let f = 1;
    for (let i = 0; i < 5; i++) {
      const v = n.noise(x * f, z * f);
      s += (1 - Math.sqrt(v * v + 0.003)) * a;
      a *= 0.5;
      f *= 2.1;
    }
    return s;
  };
  const leftHill = rng.range(0.7, 1);
  const shoreWarp = (x: number, z: number) => n.noise(x * 0.008 + 40, z * 0.008) * 0.14;
  const height = (x: number, z: number) => {
    const ex = (x - lx0) / la;
    const ez = (z - lz0) / lb;
    const e = Math.hypot(ex, ez) + shoreWarp(x, z);
    if (e < 1) return -2 * (1 - e);
    const d = (e - 1) * lb;
    // gentle ground in front of the lake, below the camera
    const front = 12 + 30 * smooth(0, 120, d) * smooth(0.2, -1.5, ez) + n.noise(x * 0.02, z * 0.02) * 6;
    // walls high behind the lake, lower toward the camera; a forested ridge on the left
    let amp = smooth(-0.9, 0.5, ez);
    amp = Math.max(amp, leftHill * smooth(-0.4, -1.3, ex) * smooth(-2.6, -1, ez));
    const peaks = 0.65 + ridgeN(x * 0.004, z * 0.004) * 0.9;
    let h = 150 * Math.pow(smooth(0, 130, d), 0.7) * amp * peaks;
    // buttresses and gullies down the walls
    h += 22 * (ridgeN(x * 0.012, 3.7) - 0.45) * smooth(30, 110, h);
    // limestone strata: soft terraces
    h -= Math.sin(h * 0.21) * 1;
    h = Math.max(h, front * smooth(0, 25, d));
    // distant snowy range
    h = Math.max(h, smooth(900, 1300, z) * (260 + ridgeN(x * 0.002, z * 0.002) * 300));
    return h + n.noise(x * 0.06, z * 0.06) * 2;
  };
  const rockLit: RGB = [214, 212, 208];
  const rockShadow: RGB = [96, 110, 132];
  voxelTerrain(c, W, H, {
    horizon: horizon / H,
    camH,
    focal: 1.05,
    zNear: 60,
    zFar: 2200,
    height,
    light: [lightLeft ? -0.55 : 0.55, 0.75, -0.35],
    haze: [150, 182, 222],
    hazeDist: 2600,
    maxW: 2600,
    color: (x, z, lit, h) => {
      const e = Math.hypot((x - lx0) / la, (z - lz0) / lb) + shoreWarp(x, z);
      if (e < 1) {
        const ripple = n.noise(x * 0.4, z * 0.15) * 0.04;
        return mix([22, 150, 176], [96, 214, 206], smooth(0.55, 1, e) + ripple);
      }
      const e2 = 1.2;
      const gx = (height(x + e2, z) - h) / e2;
      const gz = (height(x, z + e2) - h) / e2;
      const slope = Math.hypot(gx, gz);
      const tex = n.noise(x * 0.35, z * 0.35) * 0.5 + n.noise(x * 1.3, z * 1.3) * 0.5;
      if (h < 50 + tex * 30 && slope < 2.6) {
        // dense conifer forest: crowns as dark/light speckle
        const crowns = n.noise(x * 2.2, z * 2.2) * 0.6 + n.noise(x * 5, z * 5) * 0.4;
        return shade(mix([16, 40, 28], [56, 96, 50], lit), crowns * 0.35);
      }
      if (h > 300 && slope < 1.4) return mix([150, 170, 210], [255, 255, 255], lit);
      if (slope > 1.05 + tex * 0.25) {
        // rock wall with dark water streaks
        const streak = n.noise(x * 0.9, h * 0.02) * 0.5 + 0.5;
        const band = n.noise(x * 0.03, h * 0.09) * 0.5 + 0.5;
        const rk = mix(rockShadow, mix(rockLit, [222, 204, 180], band * 0.35), Math.min(1, lit * 1.1));
        return shade(rk, -0.07 * streak - 0.14 * band + tex * 0.08);
      }
      if (h > 190 && slope < 0.5) return mix([170, 186, 214], [250, 252, 255], lit);
      if (h < 95 + tex * 35) {
        // forest
        const fc = mix([18, 44, 30], [52, 92, 46], lit);
        return shade(fc, tex * 0.25);
      }
      // alpine meadow ledges
      return mix([72, 104, 50], [150, 184, 92], Math.min(1, lit * 1.05 + tex * 0.1));
    },
  });
  // foreground firs: a band along the bottom and a tall group on one side
  const col: RGB = [34, 70, 40];
  const side = lightLeft ? 1 : -1; // tall trees opposite the light
  const trees: [number, number, number][] = [];
  for (let i = 0; i < 60; i++) {
    const b = H * rng.range(0.84, 1.12);
    trees.push([W * rng.range(-0.05, 1.05), b, H * rng.range(0.2, 0.34) * (0.55 + (b / H - 0.84) * 2.2)]);
  }
  for (let i = 0; i < 9; i++) trees.push([side > 0 ? W * rng.range(0.78, 1.04) : W * rng.range(-0.04, 0.22), H * rng.range(1.0, 1.08), H * rng.range(0.45, 0.8)]);
  trees.sort((a, b) => a[1] + a[2] * 0.2 - (b[1] + b[2] * 0.2));
  for (const [x, b, h] of trees) fir(c, rng, x, b, h, mix(col, [60, 96, 52], rng.next() * 0.4), lightLeft);
  grain(c, W, H, 0.03, 41);
  vignette(c, W, H, 0.2);
}

// ------------------------------------------------------------------ autumn lake

/** Leafy deciduous crown as clustered leaf clumps, lit from the upper left/right. */
function autumnCrown(c: Ctx, rng: Rng, n: Noise2D, x: number, y: number, w: number, h: number, cols: RGB[], lightLeft: boolean, haze: RGB, hazeA: number, leaf: number): void {
  const count = Math.round((w * h) / (leaf * leaf) * 0.9);
  const seed = rng.next() * 100;
  for (let i = 0; i < count; i++) {
    // fill an irregular ellipse, denser toward the centre
    const a = rng.next() * Math.PI * 2;
    const r = Math.pow(rng.next(), 0.6);
    const edge = 0.8 + 0.35 * n.noise(Math.cos(a) * 1.5 + seed, Math.sin(a) * 1.5);
    if (r > edge) continue;
    const px = x + Math.cos(a) * r * w * 0.5;
    const py = y + Math.sin(a) * r * h * 0.5;
    const pick = n.noise(px * 0.01 + seed, py * 0.01) * 0.5 + 0.5;
    let col = cols[Math.min(cols.length - 1, Math.floor(pick * cols.length))];
    col = mix(col, cols[Math.floor(rng.next() * cols.length)], 0.25);
    const lit = ((lightLeft ? -1 : 1) * Math.cos(a) * 0.5 - Math.sin(a) * 0.8) * r;
    col = shade(col, lit * 0.32 + rng.range(-0.1, 0.1) - (1 - r) * 0.08);
    c.fillStyle = rgba(mix(col, haze, hazeA));
    c.beginPath();
    c.arc(px, py, leaf * rng.range(0.6, 1.2), 0, Math.PI * 2);
    c.fill();
  }
}

/** Blazing autumn forest along a still lake, mirrored in the water (new motif). */
export function autumnLake(c: Ctx, W: number, H: number, rng: Rng): void {
  const n = new Noise2D(rng);
  const shore = H * rng.range(0.5, 0.56);
  fillSky(c, W, H, [[0, '#2f73c8'], [0.55, '#5b98da'], [0.85, '#9cc2e6'], [1, '#c8dcee']], shore);
  cloud(c, rng, W * rng.range(0.02, 0.2), shore - H * rng.range(0.08, 0.14), W * 0.16, H * 0.05, [250, 250, 252], [196, 206, 224], 0.85);
  const lightLeft = rng.chance(0.6);
  const haze: RGB = [170, 196, 226];
  const PAL: RGB[][] = [
    [[196, 34, 18], [226, 64, 24], [240, 98, 28]], // red maple
    [[236, 104, 20], [250, 140, 30], [255, 170, 48]], // orange
    [[240, 176, 40], [250, 206, 70], [222, 150, 30]], // yellow
    [[110, 132, 40], [150, 150, 44], [86, 110, 40]], // still green
  ];
  const weights = [0.32, 0.34, 0.2, 0.14];
  const pickPal = () => {
    let r = rng.next();
    for (let i = 0; i < PAL.length; i++) if ((r -= weights[i]) <= 0) return PAL[i];
    return PAL[0];
  };
  // far low shore on one side
  const farSide = lightLeft ? 0 : 1;
  const forestStart = W * (farSide === 0 ? rng.range(0.06, 0.14) : 0);
  const forestEnd = W * (farSide === 1 ? rng.range(0.86, 0.94) : 1);
  c.fillStyle = rgba(mix([60, 80, 60], haze, 0.55));
  c.fillRect(0, shore - H * 0.012, W, H * 0.012);
  for (let i = 0; i < 700; i++) {
    const x = rng.next() * W;
    if (x > forestStart + W * 0.02 && x < forestEnd - W * 0.02) continue;
    c.fillStyle = rgba(mix(pickPal()[rng.int(0, 2)], haze, 0.55));
    c.beginPath();
    c.arc(x, shore - H * rng.range(0.008, 0.02), H * rng.range(0.003, 0.007), 0, Math.PI * 2);
    c.fill();
  }
  // forest: back row (hazy, smaller) then front rows
  const leaf = H * 0.0042;
  const rows = [
    { top: 0.4, hgt: [0.3, 0.42], haze: 0.18, gap: 0.05 },
    { top: 0.32, hgt: [0.26, 0.38], haze: 0.08, gap: 0.06 },
    { top: 0.2, hgt: [0.18, 0.28], haze: 0, gap: 0.07 },
  ];
  // shadowed forest interior behind the crowns, so gaps read as depth and not as sky
  const massTop = (x: number) => shore - H * (0.26 + n.fbm(x / W * 5, 9, 3) * 0.08);
  const mass: [number, number][] = [[forestStart, shore]];
  for (let x = forestStart; x <= forestEnd; x += W / 200) mass.push([x, massTop(x)]);
  mass.push([forestEnd, shore]);
  polygon(c, mass, rgba(mix([70, 40, 22], haze, 0.1)));
  // a tall pine rising above the canopy
  const pineX = forestStart + W * rng.range(0.06, 0.16);
  rows.forEach((row, ri) => {
    for (let x = forestStart - W * 0.03; x < forestEnd + W * 0.03; x += W * row.gap * rng.range(0.6, 1.1)) {
      const hh = H * rng.range(row.hgt[0], row.hgt[1]);
      const ww = hh * rng.range(0.6, 0.9);
      const cy = shore - H * 0.02 - hh * 0.5 - (ri === 2 ? -H * 0.06 : 0) - n.noise(x / W * 4, ri) * H * 0.05;
      // trunks (birches show white)
      if (ri >= 1) {
        const birch = rng.chance(0.3);
        c.strokeStyle = rgba(mix(birch ? [226, 224, 216] : [70, 56, 46], haze, row.haze));
        c.lineWidth = Math.max(1, H * 0.003);
        for (let k = 0; k < 2; k++) {
          const tx = x + rng.range(-0.2, 0.2) * ww;
          c.beginPath();
          c.moveTo(tx, shore);
          c.lineTo(tx + rng.range(-0.02, 0.02) * hh, cy);
          c.stroke();
        }
      }
      autumnCrown(c, rng, n, x, cy, ww, hh, pickPal(), lightLeft, haze, row.haze, leaf * (ri === 2 ? 1.1 : 0.85));
    }
    if (ri === 1) fir(c, rng, pineX, shore - H * 0.02, H * rng.range(0.42, 0.5), [40, 70, 40], lightLeft);
  });
  // shrubs along the waterline
  for (let i = 0; i < 900; i++) {
    const x = forestStart + rng.next() * (forestEnd - forestStart);
    const col = shade(rng.pick<RGB>([[150, 150, 50], [200, 120, 40], [110, 120, 50], [210, 80, 30]]), rng.range(-0.45, -0.1));
    c.fillStyle = rgba(col);
    c.beginPath();
    c.arc(x, shore - H * Math.pow(rng.next(), 2) * 0.035, leaf * rng.range(0.8, 1.6), 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = 'rgba(52,40,28,0.7)';
  c.fillRect(0, shore - H * 0.001, W, H * 0.0025);
  // mirror: nearly as saturated as the shore, broken by gentle horizontal ripples
  const sy = Math.round(shore);
  const snap = makeCanvas(W, sy);
  ctx2d(snap).drawImage(c.canvas as CanvasImageSource, 0, 0, W, sy, 0, 0, W, sy);
  const strip = Math.max(1, Math.round(H / 500));
  for (let y = sy; y < H; y += strip) {
    const d = y - sy;
    const src = Math.max(0, sy - d - strip);
    const off = (n.noise(d * 0.02, 1) * 0.7 + n.noise(d * 0.09, 2) * 0.3) * W * 0.004 * (1 + d / H * 4);
    c.globalAlpha = 0.95;
    c.drawImage(snap as CanvasImageSource, 0, src, W, strip, off - W * 0.01, y, W * 1.02, strip);
  }
  c.globalAlpha = 1;
  c.fillStyle = vGradient(c, 0, sy, H, [[0, 'rgba(20,40,90,0.12)'], [1, 'rgba(20,50,110,0.3)']]);
  c.fillRect(0, sy, W, H - sy);
  // soft vertical smear of the reflection
  const ref = makeCanvas(W, H - sy);
  ctx2d(ref).drawImage(c.canvas as CanvasImageSource, 0, sy, W, H - sy, 0, 0, W, H - sy);
  c.globalAlpha = 0.2;
  for (let k = 1; k <= 4; k++) c.drawImage(ref as CanvasImageSource, 0, sy + k * H * 0.003);
  c.globalAlpha = 1;
  // calm-water sheen lines
  c.globalCompositeOperation = 'screen';
  for (let i = 0; i < 260; i++) {
    const y = shore + Math.pow(rng.next(), 1.4) * (H - shore);
    c.fillStyle = `rgba(160,200,240,${rng.range(0.03, 0.09)})`;
    c.fillRect(rng.next() * W, y, W * rng.range(0.03, 0.2), Math.max(1, H * 0.0012));
  }
  c.globalCompositeOperation = 'source-over';
  grain(c, W, H, 0.03, 43);
  vignette(c, W, H, 0.22);
}

// ------------------------------------------------------------------ christmas village

function fairyLight(c: Ctx, x: number, y: number, r: number, col: RGB): void {
  glow(c, x, y, r * 6, col, 0.35);
  c.fillStyle = rgba(mix(col, [255, 255, 240], 0.6));
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

/** Lights hanging in a sagging garland between two points. */
function lightGarland(c: Ctx, rng: Rng, x1: number, y1: number, x2: number, y2: number, sag: number, r: number, col: RGB): void {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const count = Math.max(3, Math.round(len / (r * 7)));
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    fairyLight(c, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t + Math.sin(t * Math.PI) * sag, r * rng.range(0.8, 1.2), col);
  }
}

function glowWindow(c: Ctx, x: number, y: number, w: number, h: number, arch: boolean): void {
  glow(c, x + w / 2, y + h / 2, Math.max(w, h) * 1.6, [255, 170, 80], 0.45);
  c.fillStyle = 'rgb(58,40,30)';
  c.fillRect(x - w * 0.12, y - h * 0.08, w * 1.24, h * 1.16);
  const g = c.createRadialGradient(x + w / 2, y + h * 0.6, 0, x + w / 2, y + h * 0.6, Math.max(w, h) * 0.8);
  g.addColorStop(0, 'rgb(255,236,170)');
  g.addColorStop(0.6, 'rgb(255,190,96)');
  g.addColorStop(1, 'rgb(214,120,50)');
  c.fillStyle = g;
  c.beginPath();
  if (arch) {
    c.moveTo(x, y + h);
    c.lineTo(x, y + w / 2);
    c.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
    c.lineTo(x + w, y + h);
  } else c.rect(x, y, w, h);
  c.closePath();
  c.fill();
  c.strokeStyle = 'rgba(70,46,30,0.9)';
  c.lineWidth = Math.max(1, w * 0.08);
  c.beginPath();
  c.moveTo(x + w / 2, y + (arch ? w * 0.1 : 0));
  c.lineTo(x + w / 2, y + h);
  for (let k = 1; k < 3; k++) {
    c.moveTo(x, y + (h * k) / 3);
    c.lineTo(x + w, y + (h * k) / 3);
  }
  c.stroke();
  // snow on the sill
  c.fillStyle = 'rgb(240,244,252)';
  c.beginPath();
  c.ellipse(x + w / 2, y + h + h * 0.06, w * 0.68, h * 0.07, 0, Math.PI, 0);
  c.fill();
}

/** Snow-laden roof edge: a thick white band with a lumpy underside. */
function snowEdge(c: Ctx, rng: Rng, x1: number, y1: number, x2: number, y2: number, t: number): void {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const steps = Math.max(6, Math.round(len / (t * 0.6)));
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const px = x1 + (x2 - x1) * u;
    const py = y1 + (y2 - y1) * u;
    const r = t * rng.range(0.5, 0.95);
    const g = c.createRadialGradient(px - r * 0.3, py - r * 0.4, r * 0.1, px, py, r);
    g.addColorStop(0, 'rgb(255,255,255)');
    g.addColorStop(0.75, 'rgb(234,240,250)');
    g.addColorStop(1, 'rgb(214,224,242)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(px, py, r, 0, Math.PI * 2);
    c.fill();
  }
}

function snowHouse(c: Ctx, rng: Rng, cx: number, baseY: number, sc: number, H: number, lights: RGB): void {
  const w = H * 0.34 * sc;
  const wallH = H * 0.24 * sc;
  const roofH = H * 0.24 * sc;
  const d = w * 0.45;
  const lean = 0.32;
  const ov = w * 0.08;
  const wall: RGB = rng.pick([[104, 72, 52], [92, 66, 50], [120, 92, 70]]);
  const top = baseY - wallH;
  // side wall receding to the right
  polygon(c, [[cx + w / 2, baseY], [cx + w / 2 + d, baseY - d * lean], [cx + w / 2 + d, top - d * lean], [cx + w / 2, top]], rgba(shade(wall, -0.35)));
  // facade + gable
  polygon(c, [[cx - w / 2, baseY], [cx - w / 2, top], [cx, top - roofH], [cx + w / 2, top], [cx + w / 2, baseY]], rgba(wall));
  // half-timber beams
  c.strokeStyle = rgba(shade(wall, -0.45));
  c.lineWidth = Math.max(1, w * 0.025);
  c.beginPath();
  c.moveTo(cx - w / 2, top);
  c.lineTo(cx + w / 2, top);
  c.moveTo(cx - w / 2, baseY - wallH * 0.5);
  c.lineTo(cx + w / 2, baseY - wallH * 0.5);
  for (const k of [-0.5, -0.17, 0.17, 0.5]) {
    c.moveTo(cx + k * w, top);
    c.lineTo(cx + k * w, baseY);
  }
  c.moveTo(cx - w * 0.3, top);
  c.lineTo(cx, top - roofH * 0.55);
  c.lineTo(cx + w * 0.3, top);
  c.stroke();
  // windows and door
  const ww = w * 0.16;
  glowWindow(c, cx - w * 0.4, baseY - wallH * 0.92, ww, wallH * 0.32, true);
  glowWindow(c, cx + w * 0.24, baseY - wallH * 0.92, ww, wallH * 0.32, true);
  glowWindow(c, cx - ww * 0.6, top - roofH * 0.42, ww * 1.2, roofH * 0.3, true);
  glowWindow(c, cx + w / 2 + d * 0.3, baseY - wallH * 0.85 - d * 0.3 * lean, ww * 0.7, wallH * 0.28, false);
  const dw = w * 0.2;
  const dh = wallH * 0.42;
  glow(c, cx, baseY - dh * 0.5, dw * 2, [255, 170, 80], 0.35);
  c.fillStyle = 'rgb(70,42,30)';
  c.beginPath();
  c.moveTo(cx - dw / 2, baseY);
  c.lineTo(cx - dw / 2, baseY - dh + dw / 2);
  c.arc(cx, baseY - dh + dw / 2, dw / 2, Math.PI, 0);
  c.lineTo(cx + dw / 2, baseY);
  c.fill();
  // wreath
  c.strokeStyle = 'rgb(40,80,44)';
  c.lineWidth = Math.max(1, dw * 0.12);
  c.beginPath();
  c.arc(cx, baseY - dh * 0.68, dw * 0.22, 0, Math.PI * 2);
  c.stroke();
  // roof: snowy slab on the right, thick snow on the gable edges
  const rt = top - roofH;
  const g = c.createLinearGradient(cx, rt, cx + w / 2 + d, top);
  g.addColorStop(0, 'rgb(250,252,255)');
  g.addColorStop(1, 'rgb(196,208,232)');
  polygon(c, [[cx, rt], [cx + d, rt - d * lean], [cx + w / 2 + ov + d, top - d * lean + ov * 0.6], [cx + w / 2 + ov, top + ov * 0.6]], g);
  const t = H * 0.022 * sc;
  snowEdge(c, rng, cx - w / 2 - ov, top + ov * 0.6, cx, rt, t);
  snowEdge(c, rng, cx, rt, cx + w / 2 + ov, top + ov * 0.6, t);
  snowEdge(c, rng, cx, rt, cx + d, rt - d * lean, t * 0.8);
  // chimney
  if (rng.chance(0.7)) {
    const chx = cx + d * 0.6 + w * 0.12;
    const chy = rt - d * lean * 0.6 + roofH * 0.25;
    c.fillStyle = 'rgb(110,64,50)';
    c.fillRect(chx, chy - roofH * 0.35, w * 0.08, roofH * 0.35);
    snowEdge(c, rng, chx, chy - roofH * 0.35, chx + w * 0.08, chy - roofH * 0.35, t * 0.6);
  }
  // fairy lights along the eaves
  lightGarland(c, rng, cx - w / 2 - ov, top + ov * 0.6 + t * 0.6, cx, rt + t * 0.6, H * 0.004 * sc, H * 0.0035 * Math.max(0.6, sc), lights);
  lightGarland(c, rng, cx, rt + t * 0.6, cx + w / 2 + ov, top + ov * 0.6 + t * 0.6, H * 0.004 * sc, H * 0.0035 * Math.max(0.6, sc), lights);
  lightGarland(c, rng, cx - w / 2, top + t * 0.3, cx + w / 2, top + t * 0.3, H * 0.012 * sc, H * 0.003 * Math.max(0.6, sc), lights);
}

function gift(c: Ctx, rng: Rng, x: number, y: number, s: number): void {
  const col = rng.pick<RGB>([[176, 30, 40], [214, 176, 110], [236, 232, 222], [150, 24, 36], [200, 150, 90], [60, 110, 70]]);
  const rib = rng.pick<RGB>([[220, 180, 90], [190, 30, 40], [245, 240, 230]]);
  const w = s * rng.range(0.8, 1.4);
  const h = s * rng.range(0.6, 1.1);
  const dd = w * 0.3;
  polygon(c, [[x, y], [x + w, y], [x + w, y - h], [x, y - h]], rgba(col));
  polygon(c, [[x + w, y], [x + w + dd, y - dd * 0.4], [x + w + dd, y - h - dd * 0.4], [x + w, y - h]], rgba(shade(col, -0.35)));
  polygon(c, [[x, y - h], [x + w, y - h], [x + w + dd, y - h - dd * 0.4], [x + dd, y - h - dd * 0.4]], rgba(shade(col, 0.2)));
  c.fillStyle = rgba(rib);
  c.fillRect(x + w * 0.45, y - h, w * 0.1, h);
  c.beginPath();
  c.ellipse(x + w * 0.5 + dd * 0.5, y - h - dd * 0.2, w * 0.14, w * 0.07, -0.5, 0, Math.PI * 2);
  c.ellipse(x + w * 0.5 + dd * 0.5, y - h - dd * 0.2, w * 0.14, w * 0.07, 0.5, 0, Math.PI * 2);
  c.fill();
  // a little snow on top
  c.fillStyle = 'rgba(248,250,255,0.9)';
  c.beginPath();
  c.ellipse(x + w * 0.5 + dd * 0.4, y - h - dd * 0.2, w * 0.45, dd * 0.25, 0, Math.PI, 0);
  c.fill();
}

function bauble(c: Ctx, x: number, y: number, r: number, col: RGB): void {
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r);
  g.addColorStop(0, 'rgb(255,250,236)');
  g.addColorStop(0.3, rgba(shade(col, 0.15)));
  g.addColorStop(1, rgba(shade(col, -0.45)));
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

/** Snowy village on Christmas Eve with a decorated tree (new motif). */
export function christmasVillage(c: Ctx, W: number, H: number, rng: Rng): void {
  const n = new Noise2D(rng);
  const flip = rng.chance(0.5);
  if (flip) {
    c.save();
    c.translate(W, 0);
    c.scale(-1, 1);
  }
  const ground = H * 0.6;
  fillSky(c, W, H, [[0, '#141f36'], [0.5, '#2a3b5e'], [1, '#56698c']], ground);
  // stars and distant glow
  for (let i = 0; i < 260; i++) fairyLight(c, rng.next() * W, rng.next() * ground * 0.8, H * rng.range(0.0006, 0.0016), [230, 236, 255]);
  // background snowy firs in the mist
  const mistCol: RGB = [86, 104, 140];
  for (let i = 0; i < 26; i++) {
    const x = W * rng.range(0.3, 1.05);
    fir(c, rng, x, ground + H * 0.04, H * rng.range(0.3, 0.55), [30, 52, 56], false, mistCol, 0.6, 0.3);
  }
  // snow ground
  c.fillStyle = vGradient(c, 0, ground, H, [[0, '#c9d4ea'], [0.4, '#e6ecf8'], [1, '#f6f8fd']]);
  c.fillRect(0, ground, W, H - ground);
  for (let i = 0; i < 60; i++) {
    const x = rng.next() * W;
    const y = ground + Math.pow(rng.next(), 0.8) * (H - ground);
    c.fillStyle = 'rgba(150,168,206,0.16)';
    c.beginPath();
    c.ellipse(x, y, W * rng.range(0.04, 0.12), H * rng.range(0.008, 0.02), 0, 0, Math.PI * 2);
    c.fill();
  }
  // cobbled path winding from the front toward the houses
  const path: [number, number][] = [];
  const pathL: [number, number][] = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const y = H - t * (H - ground - H * 0.04);
    const cx = W * (0.5 + Math.sin(t * 2.4 + 0.6) * 0.08 - t * 0.12);
    const half = W * (0.09 * (1 - t) + 0.015);
    path.push([cx + half, y]);
    pathL.unshift([cx - half, y]);
  }
  polygon(c, [...path, ...pathL], 'rgba(150,120,110,0.55)');
  for (let i = 0; i < 900; i++) {
    const t = Math.pow(rng.next(), 0.7);
    const y = H - t * (H - ground - H * 0.04);
    const cx = W * (0.5 + Math.sin(t * 2.4 + 0.6) * 0.08 - t * 0.12);
    const half = W * (0.09 * (1 - t) + 0.015);
    const x = cx + rng.range(-1, 1) * half;
    const sz = H * 0.012 * (1 - t * 0.8);
    c.fillStyle = rgba(mix([150, 112, 100], [196, 160, 140], rng.next()), 0.8);
    c.beginPath();
    c.ellipse(x, y, sz, sz * 0.45, 0, 0, Math.PI * 2);
    c.fill();
  }
  // snow banks over the path edges
  for (let i = 0; i < 160; i++) {
    const t = rng.next();
    const side = rng.chance(0.5) ? 1 : -1;
    const y = H - t * (H - ground - H * 0.04);
    const cx = W * (0.5 + Math.sin(t * 2.4 + 0.6) * 0.08 - t * 0.12);
    const half = W * (0.09 * (1 - t) + 0.015);
    c.fillStyle = 'rgba(244,247,253,0.9)';
    c.beginPath();
    c.ellipse(cx + side * half * 1.05, y, H * 0.03 * (1 - t * 0.7), H * 0.008 * (1 - t * 0.6), 0, 0, Math.PI * 2);
    c.fill();
  }
  // houses, far to near, on the left
  const lights: RGB = [255, 196, 110];
  const houses = [
    { x: 0.43, y: ground + H * 0.03, s: 0.34 },
    { x: 0.33, y: ground + H * 0.07, s: 0.5 },
    { x: 0.19, y: ground + H * 0.14, s: 0.75 },
    { x: 0.02, y: ground + H * 0.26, s: 1.08 },
  ];
  for (const hs of houses) {
    glow(c, W * hs.x, hs.y - H * 0.1 * hs.s, H * 0.4 * hs.s, [255, 170, 90], 0.25);
    snowHouse(c, rng, W * hs.x, hs.y, hs.s, H, lights);
  }
  // lantern posts by the path
  for (const [lx, ly, ls] of [[0.36, ground + H * 0.2, 0.7], [0.28, ground + H * 0.3, 1]] as [number, number, number][]) {
    const px = W * lx;
    c.fillStyle = 'rgb(30,26,26)';
    c.fillRect(px - H * 0.003 * ls, ly - H * 0.14 * ls, H * 0.006 * ls, H * 0.14 * ls);
    glow(c, px, ly - H * 0.15 * ls, H * 0.08 * ls, [255, 190, 100], 0.7);
    c.fillStyle = 'rgb(255,226,160)';
    c.fillRect(px - H * 0.009 * ls, ly - H * 0.17 * ls, H * 0.018 * ls, H * 0.026 * ls);
  }
  // the Christmas tree
  const tx = W * rng.range(0.7, 0.76);
  const tb = H * 0.84;
  const th = H * 0.68;
  glow(c, tx, tb - th * 0.4, th * 0.75, [255, 190, 110], 0.28);
  const TW = 0.3; // half width at the base, in tree heights
  fir(c, rng, tx, tb, th, [30, 58, 50], true, undefined, 0, 0.5, TW / 0.19);
  fir(c, rng, tx, tb - th * 0.02, th * 0.96, [40, 72, 58], true, undefined, 0, 0.35, (TW / 0.19) * 0.8);
  // golden tinsel swags with lights
  for (let k = 0; k < 7; k++) {
    const t0 = 0.1 + k * 0.125;
    const y0 = tb - th + th * t0;
    const halfA = th * TW * Math.min(1, t0 * 1.2);
    const halfB = th * TW * Math.min(1, (t0 + 0.1) * 1.2);
    const x1 = tx - halfA * 0.92;
    const x2 = tx + halfB * 0.92;
    const y2 = y0 + th * 0.07;
    const sag = th * 0.035;
    c.strokeStyle = 'rgba(232,190,110,0.85)';
    c.lineWidth = Math.max(1, H * 0.003);
    c.beginPath();
    c.moveTo(x1, y0);
    c.quadraticCurveTo((x1 + x2) / 2, (y0 + y2) / 2 + sag * 2, x2, y2);
    c.stroke();
    lightGarland(c, rng, x1, y0 - H * 0.004, x2, y2 - H * 0.004, sag, H * 0.0026, [255, 214, 130]);
  }
  // baubles
  for (let i = 0; i < 190; i++) {
    const t = 0.08 + Math.pow(rng.next(), 0.75) * 0.86;
    const half = th * TW * Math.min(1, t * 1.2);
    const x = tx + rng.range(-0.85, 0.85) * half;
    const y = tb - th + t * th + rng.range(0, th * 0.03);
    bauble(c, x, y, H * rng.range(0.008, 0.015) * (0.6 + t * 0.5), rng.pick<RGB>([[230, 184, 100], [240, 214, 170], [214, 160, 90], [236, 236, 240]]));
  }
  // star
  sunStar(c, rng, tx, tb - th - H * 0.01, H * 0.012, [255, 236, 170], 10);
  // snow ring and gifts under the tree
  c.fillStyle = 'rgb(240,244,252)';
  c.beginPath();
  c.ellipse(tx, tb + H * 0.01, th * 0.3, H * 0.035, 0, 0, Math.PI * 2);
  c.fill();
  const giftList: [number, number, number][] = [];
  for (let i = 0; i < 18; i++) giftList.push([tx + rng.range(-0.3, 0.26) * th, tb + rng.range(-0.01, 0.04) * H, H * rng.range(0.025, 0.045)]);
  for (let i = 0; i < 10; i++) giftList.push([W * rng.range(0.06, 0.4), H * rng.range(0.86, 0.97), H * rng.range(0.03, 0.055)]);
  giftList.sort((a, b) => a[1] - b[1]);
  for (const [gx, gy, gs] of giftList) gift(c, rng, gx, gy, gs);
  // framing snowy firs on the far right with lights
  fir(c, rng, W * 1.0, H * 1.04, H * 0.9, [28, 54, 48], true, undefined, 0, 0.85);
  for (let i = 0; i < 26; i++) fairyLight(c, W * rng.range(0.9, 1), H * rng.range(0.15, 0.95), H * 0.003, [255, 206, 120]);
  if (flip) c.restore();
  // falling snow and soft bokeh (not mirrored)
  for (let i = 0; i < 700; i++) {
    const r = H * (rng.chance(0.08) ? rng.range(0.003, 0.006) : rng.range(0.0008, 0.002));
    c.fillStyle = `rgba(255,255,255,${rng.range(0.45, 0.9)})`;
    c.beginPath();
    c.arc(rng.next() * W, rng.next() * H, r, 0, Math.PI * 2);
    c.fill();
  }
  void n;
  grain(c, W, H, 0.03, 47);
  vignette(c, W, H, 0.32);
}

// ------------------------------------------------------------------ night skyline

/** Dense night skyline with coloured crown lights and long streaky reflections. */
export function nightSkyline(c: Ctx, W: number, H: number, rng: Rng): void {
  const n = new Noise2D(rng);
  const shore = H * rng.range(0.6, 0.66);
  fillSky(c, W, H, [[0, '#03050c'], [0.6, '#0a1430'], [1, '#1c2a52']], shore);
  const COLS: RGB[] = [[70, 120, 255], [255, 40, 60], [200, 60, 255], [255, 90, 200], [80, 230, 220], [255, 255, 255]];
  const warm: RGB[] = [[255, 214, 140], [255, 196, 110], [255, 230, 180], [226, 234, 255]];
  type Tower = { x: number; w: number; top: number; layer: number; spire: number; crown: RGB | null; setback: number };
  const towers: Tower[] = [];
  const layers = [
    { n: 44, hMin: 0.14, hMax: 0.36, fog: 0.4 },
    { n: 38, hMin: 0.1, hMax: 0.46, fog: 0.15 },
    { n: 26, hMin: 0.05, hMax: 0.2, fog: 0 },
  ];
  layers.forEach((L, li) => {
    for (let i = 0; i < L.n; i++) {
      const w = W * rng.range(0.022, 0.06) * (li === 2 ? 1.3 : 1);
      const x = rng.next() * (W + w) - w / 2;
      const centre = 1 - Math.abs(x / W - rng.range(0.35, 0.65)) * 1.2; // taller toward the middle
      const hh = H * (L.hMin + (L.hMax - L.hMin) * Math.pow(rng.next(), 1.5) * Math.max(0.3, centre));
      towers.push({
        x, w, top: shore - H * 0.012 - hh, layer: li,
        spire: li < 2 && rng.chance(0.12) ? H * rng.range(0.03, 0.08) : 0,
        crown: rng.chance(li === 1 ? 0.22 : 0.08) ? rng.pick(COLS) : null,
        setback: rng.chance(0.4) ? rng.int(1, 3) : 0,
      });
    }
  });
  // two landmark-free hero towers
  for (let k = 0; k < 2; k++) {
    towers.push({ x: W * rng.range(0.15, 0.85), w: W * rng.range(0.035, 0.05), top: shore - H * rng.range(0.42, 0.52), layer: 1, spire: H * rng.range(0.06, 0.1), crown: rng.pick(COLS), setback: 3 });
  }
  towers.sort((a, b) => a.layer - b.layer);
  const fogCol: RGB = [24, 34, 66];
  const win = Math.max(1, H * 0.0024);
  for (const t of towers) {
    const fog = layers[t.layer].fog;
    const base = shore - H * 0.004;
    const facade = mix(mix([14, 16, 24], [30, 30, 40], rng.next()), fogCol, fog);
    // body with setbacks
    const segs: [number, number, number][] = []; // x, w, top
    let sx = t.x;
    let sw = t.w;
    let stop = t.top;
    const totalH = base - t.top;
    for (let k = 0; k <= t.setback; k++) {
      const segTop = t.top + (totalH * k * 0.12);
      segs.push([sx, sw, segTop]);
      sx += sw * 0.1;
      sw *= 0.8;
      stop = segTop;
    }
    void stop;
    segs.reverse();
    for (const [x, w, top] of segs) {
      c.fillStyle = rgba(facade);
      c.fillRect(x, top, w, base - top);
      // window grid
      const sp = win * rng.range(2.2, 3.2);
      const lit = rng.range(0.45, 0.85) * (1 - fog * 0.4);
      const wc = rng.pick(warm);
      const cols = Math.max(2, Math.floor((w - sp) / sp));
      const rows = Math.floor((base - top - sp) / (sp * 1.25));
      const ox = x + (w - cols * sp) / 2;
      for (let r = 0; r < rows; r++) {
        const rowLit = n.noise(x * 0.01, r * 0.3) * 0.3;
        for (let q = 0; q < cols; q++) {
          if (rng.next() > lit + rowLit) continue;
          c.fillStyle = rgba(mix(shade(wc, rng.range(-0.2, 0.2)), fogCol, fog * 0.5), rng.range(0.8, 1));
          c.fillRect(ox + q * sp, top + sp * 0.6 + r * sp * 1.25, win, win * 1.3);
        }
      }
    }
    const [tx, tw, ttop] = segs[0];
    if (t.crown) {
      // floodlit crown
      const ch = Math.min(H * 0.07, (base - ttop) * 0.3);
      const g = c.createLinearGradient(0, ttop, 0, ttop + ch);
      g.addColorStop(0, rgba(t.crown, 0.85));
      g.addColorStop(1, rgba(t.crown, 0));
      c.fillStyle = g;
      // floodlight reads as vertical bands of light on the facade
      const bands = Math.max(3, Math.round(tw / (win * 3)));
      for (let b = 0; b < bands; b++) c.fillRect(tx + (b / bands) * tw, ttop, (tw / bands) * 0.6, ch);
      glow(c, tx + tw / 2, ttop + ch * 0.3, tw * 1.6, t.crown, 0.35 * (1 - fog));
    }
    if (t.spire) {
      const col = t.crown ?? [200, 210, 230];
      c.fillStyle = rgba(mix(col, fogCol, fog));
      c.beginPath();
      c.moveTo(tx + tw * 0.35, ttop);
      c.lineTo(tx + tw / 2, ttop - t.spire);
      c.lineTo(tx + tw * 0.65, ttop);
      c.fill();
      glow(c, tx + tw / 2, ttop - t.spire * 0.5, t.spire * 0.6, col, 0.3);
      fairyLight(c, tx + tw / 2, ttop - t.spire, H * 0.0018, [255, 60, 60]);
    }
  }
  // waterfront: piers and a lit promenade
  c.fillStyle = 'rgb(16,18,26)';
  c.fillRect(0, shore - H * 0.018, W, H * 0.018);
  for (let i = 0; i < 26; i++) {
    const x = rng.next() * W;
    const w = W * rng.range(0.02, 0.07);
    const h = H * rng.range(0.008, 0.02);
    c.fillStyle = rgba(rng.pick<RGB>([[34, 40, 54], [24, 60, 70], [40, 36, 46]]));
    c.fillRect(x, shore - h - H * 0.004, w, h);
    c.fillStyle = rgba(rng.pick<RGB>([[120, 255, 220], [255, 220, 150], [255, 255, 255]]), 0.8);
    c.fillRect(x, shore - h - H * 0.004, w, Math.max(1, H * 0.0016));
  }
  for (let i = 0; i < 160; i++) fairyLight(c, rng.next() * W, shore - H * rng.range(0.002, 0.02), H * rng.range(0.001, 0.0022), rng.pick(warm));
  // bloom: blurred additive copy of the bright city
  const sy = Math.round(shore);
  const small = makeCanvas(Math.max(8, Math.round(W / 10)), Math.max(8, Math.round(sy / 10)));
  const sx2 = ctx2d(small);
  sx2.imageSmoothingEnabled = true;
  sx2.drawImage(c.canvas as CanvasImageSource, 0, 0, W, sy, 0, 0, small.width, small.height);
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = 0.35;
  c.imageSmoothingEnabled = true;
  c.drawImage(small as CanvasImageSource, 0, 0, W, sy);
  c.restore();
  // reflection: mirrored, vertically smeared light columns
  const snap = makeCanvas(W, sy);
  ctx2d(snap).drawImage(c.canvas as CanvasImageSource, 0, 0, W, sy, 0, 0, W, sy);
  c.fillStyle = 'rgb(6,10,22)';
  c.fillRect(0, sy, W, H - sy);
  const rh = H - sy;
  const refl = makeCanvas(W, rh);
  const rx = ctx2d(refl);
  // flip, stretch, and smear vertically through a tiny intermediate
  const tiny = makeCanvas(W, Math.max(4, Math.round(rh / 40)));
  const tx2 = ctx2d(tiny);
  tx2.save();
  tx2.translate(0, tiny.height);
  tx2.scale(1, -1);
  tx2.drawImage(snap as CanvasImageSource, 0, sy - rh * 0.55, W, rh * 0.55, 0, 0, W, tiny.height);
  tx2.restore();
  rx.imageSmoothingEnabled = true;
  rx.drawImage(tiny as CanvasImageSource, 0, 0, W, rh);
  const strip = Math.max(1, Math.round(H / 400));
  for (let y = 0; y < rh; y += strip) {
    const off = (n.noise(y * 0.03, 3) * 0.75 + n.noise(y * 0.11, 5) * 0.25) * W * 0.004 * (1 + (y / rh) * 2);
    c.globalAlpha = 1 - (y / rh) * 0.25;
    c.drawImage(refl as CanvasImageSource, 0, y, W, strip, off - W * 0.02, sy + y, W * 1.04, strip);
  }
  c.globalAlpha = 0.45;
  c.globalCompositeOperation = 'lighter';
  c.drawImage(refl as CanvasImageSource, 0, sy);
  c.globalCompositeOperation = 'source-over';
  c.globalAlpha = 1;
  // bright ripple glints
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 500; i++) {
    const y = sy + Math.pow(rng.next(), 1.3) * rh;
    const x = rng.next() * W;
    c.fillStyle = `rgba(255,220,170,${rng.range(0.03, 0.12)})`;
    c.fillRect(x, y, W * rng.range(0.004, 0.02), Math.max(1, H * 0.001));
  }
  c.globalCompositeOperation = 'source-over';
  grain(c, W, H, 0.03, 53);
  vignette(c, W, H, 0.3);
}

// ------------------------------------------------------------------ sunset sea

type Puff = { x: number; y: number; r: number; e: number };

/**
 * A cauliflower cumulus: spheres are merged into a height map (max blend), roughened with
 * noise, then lit per pixel - diffuse from the low sun plus a bright translucent rim where
 * thin edges face the light.
 */
function cumulus(
  c: Ctx, rng: Rng, n: Noise2D, cx: number, by: number, w: number, h: number,
  lx: number, ly: number, body: RGB, rim: RGB, hot: RGB, count: number, flat = 0.25,
): void {
  const puffs: Puff[] = [];
  const top = (u: number) => h * Math.pow(Math.max(0, 1 - u * u), 0.55) * (0.4 + 0.6 * Math.max(0, Math.min(1, n.fbm(u * 2.6 + cx * 0.01, by * 0.01, 3) * 0.9 + 0.55)));
  for (let i = 0; i < count; i++) {
    const u = rng.range(-1, 1);
    const tp = top(u);
    if (tp < h * 0.05) continue;
    const f = Math.pow(rng.next(), 0.6);
    const r = Math.max(w * (w < 300 ? 0.2 : 0.08), (w * 0.03 + tp * 0.2) * rng.range(0.5, 1.1) * (1 - f * 0.4));
    const y = Math.min(by - tp * f, by - r * (0.3 + flat));
    puffs.push({ x: cx + u * w, y, r, e: f });
  }
  for (let i = 0; i < count; i++) {
    const u = rng.range(-0.97, 0.97);
    const tp = top(u);
    if (tp < h * 0.08) continue;
    const r = (w * 0.012 + tp * 0.07) * rng.range(0.5, 1.2);
    puffs.push({ x: cx + u * w, y: by - tp * rng.range(0.85, 1.0), r, e: 1 });
  }
  if (!puffs.length) return;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, rmax = 0;
  for (const p of puffs) {
    x0 = Math.min(x0, p.x - p.r); x1 = Math.max(x1, p.x + p.r);
    y0 = Math.min(y0, p.y - p.r); y1 = Math.max(y1, p.y + p.r);
    rmax = Math.max(rmax, p.r);
  }
  x0 = Math.floor(x0 - 2); y0 = Math.floor(y0 - 2);
  const sc = Math.min(1, 1500 / Math.max(1, x1 - x0));
  const cw = Math.max(4, Math.ceil((x1 - x0) * sc) + 4);
  const ch = Math.max(4, Math.ceil((y1 - y0) * sc) + 4);
  const hc = makeCanvas(cw, ch);
  const hx = ctx2d(hc);
  hx.globalCompositeOperation = 'lighten';
  const sph = [[0, 1], [0.3, 0.954], [0.5, 0.866], [0.7, 0.714], [0.85, 0.527], [0.95, 0.312], [1, 0]];
  for (const p of puffs) {
    const px = (p.x - x0) * sc;
    const py = (p.y - y0) * sc;
    const pr = p.r * sc;
    const k = (p.r / rmax) * 255;
    const g = hx.createRadialGradient(px, py, 0, px, py, pr);
    for (const [t, z] of sph) {
      const v = Math.round(k * z);
      g.addColorStop(t, `rgb(${v},${v},${v})`);
    }
    hx.fillStyle = g;
    hx.beginPath();
    hx.arc(px, py, pr, 0, Math.PI * 2);
    hx.fill();
  }
  const img = hx.getImageData(0, 0, cw, ch);
  const d = img.data;
  const R = rmax * sc;
  const hh = new Float32Array(cw * ch);
  const tmp = new Float32Array(cw * ch);
  for (let o = 0; o < cw * ch; o++) tmp[o] = (d[o * 4] / 255) * R;
  // soften the creases between spheres (separable box blur)
  const br = Math.max(1, Math.round(R * 0.06));
  for (let j = 0; j < ch; j++) {
    let acc = 0;
    for (let i = -br; i <= br; i++) acc += tmp[j * cw + Math.min(cw - 1, Math.max(0, i))];
    for (let i = 0; i < cw; i++) {
      hh[j * cw + i] = acc / (2 * br + 1);
      acc += tmp[j * cw + Math.min(cw - 1, i + br + 1)] - tmp[j * cw + Math.max(0, i - br)];
    }
  }
  for (let i = 0; i < cw; i++) {
    let acc = 0;
    for (let j = -br; j <= br; j++) acc += hh[Math.min(ch - 1, Math.max(0, j)) * cw + i];
    for (let j = 0; j < ch; j++) {
      tmp[j * cw + i] = acc / (2 * br + 1);
      acc += hh[Math.min(ch - 1, j + br + 1) * cw + i] - hh[Math.max(0, j - br) * cw + i];
    }
  }
  const f = 1 / Math.max(2, R * 0.5);
  const amp = R * 0.025;
  for (let j = 0; j < ch; j++) {
    for (let i = 0; i < cw; i++) {
      const o = j * cw + i;
      const base = tmp[o];
      hh[o] = base > 0.2 ? base + amp * (n.fbm(i * f + cx * 0.003, j * f + by * 0.003, 3) + 0.12 * n.noise(i * f * 2.5, j * f * 2.5)) * Math.min(1, base / (R * 0.2)) : 0;
    }
  }
  const ll = Math.hypot(lx, ly) || 1;
  const Lx = lx / ll;
  const Ly = ly / ll;
  const Lz = -0.1;
  const Ln = Math.hypot(Lx, Ly, Lz);
  const thin = R * 0.3;
  for (let j = 1; j < ch - 1; j++) {
    for (let i = 1; i < cw - 1; i++) {
      const o = j * cw + i;
      const hv = hh[o];
      const q = o * 4;
      if (hv <= 0.3) { d[q + 3] = 0; continue; }
      const gx = (hh[o + 1] - hh[o - 1]) * 0.5;
      const gy = (hh[o + cw] - hh[o - cw]) * 0.5;
      const nl = Math.hypot(gx, gy, 1);
      const nx = -gx / nl, ny = -gy / nl, nz = 1 / nl;
      const diff = Math.max(0, ((nx * Lx + ny * Ly + nz * Lz) / Ln + 0.35) / 1.35);
      const g2 = Math.hypot(gx, gy) || 1;
      const face = Math.max(0, (-gx / g2) * Lx + (-gy / g2) * Ly);
      const rimT = Math.exp(-hv / thin) * face;
      const X = i / sc + x0 - cx;
      const Y = j / sc + y0 - (by - h * 0.5);
      const macro = Math.max(0, Math.min(1, 0.45 + 0.8 * (X * Lx + Y * Ly) / (w + h)));
      let col = mix(body, mix(body, rim, 0.75), Math.min(1, Math.pow(diff, 1.4) * (0.2 + 0.9 * macro) + macro * macro * 0.35));
      col = mix(col, rim, Math.min(1, rimT * 2.2 * (0.4 + macro)));
      col = mix(col, hot, Math.min(1, Math.max(0, rimT * 1.6 - 0.45) + Math.pow(diff, 4) * 0.35));
      d[q] = col[0]; d[q + 1] = col[1]; d[q + 2] = col[2];
      d[q + 3] = Math.min(255, (hv / Math.max(2.5, R * 0.12)) * 255);
    }
  }
  hx.globalCompositeOperation = 'source-over';
  hx.putImageData(img, 0, 0);
  c.drawImage(hc, 0, 0, cw, ch, x0, y0, cw / sc, ch / sc);
}

/** Dramatic sunset: towering clouds lit from below by a low sun, breaking waves, wet sand. */
export function sunsetSea(c: Ctx, W: number, H: number, rng: Rng): void {
  const n = new Noise2D(rng);
  const flip = rng.chance(0.5);
  if (flip) {
    c.save();
    c.translate(W, 0);
    c.scale(-1, 1);
  }
  const horizon = H * rng.range(0.74, 0.77);
  const beach = H * rng.range(0.89, 0.91);
  const asp = W / H;
  const sunU = rng.range(0.55, 0.68);
  const S = Math.min(W, H);
  // sky: pink-red on the left, deep blue high on the right, molten gold at the horizon
  paintField(c, W, H, (u, v) => {
    const t = v / (horizon / H);
    let col = mix([228, 64, 90], [54, 110, 200], smooth(0.15, 0.75, u + (1 - t) * 0.15));
    col = mix(col, [74, 130, 214], smooth(0.4, 0.95, u) * (1 - t) * 0.6);
    col = mix(col, [250, 120, 70], smooth(0.55, 0.9, t) * 0.8);
    col = mix(col, [255, 190, 70], smooth(0.85, 1, t));
    col = mix(col, [255, 236, 170], smooth(0.95, 1, t) * Math.exp(-Math.abs(u - sunU) * 3));
    return [col[0], col[1], col[2], 1];
  }, 900, { x: 0, y: 0, w: W, h: horizon });
  // fiery wisps sweeping down on the left, streaky stratus on the right
  paintField(c, W, H, (u, v) => {
    const t = v / (horizon / H);
    const x = u * asp;
    const sweep = n.fbm(x * 2.2 + v * 1.4, v * 3.5 - x * 0.8, 5);
    const left = smooth(0.5, 0.05, u) * smooth(0.05, 0.25, t) * smooth(0.85, 0.5, t);
    const a1 = Math.max(0, sweep * 1.6 + 0.2) * left;
    const streak = n.fbm(x * 0.9 + 9, v * 26, 5);
    const band = smooth(0.55, 0.72, t) * smooth(1.0, 0.86, t) * smooth(0.25, 0.6, u);
    const a2 = Math.max(0, streak * 1.4 + 0.35) * band;
    const a = Math.min(1, a1 + a2);
    if (a <= 0.01) return [0, 0, 0, 0];
    const col = mix([255, 120, 60], [255, 196, 90], Math.max(0, sweep) * 0.8 + t * 0.2);
    return [col[0], col[1], col[2], a * 0.85];
  }, 1600, { x: 0, y: 0, w: W, h: horizon });
  // light from the sun, low and to the right
  const L = (x: number, y: number): [number, number] => [W * sunU - x, horizon + H * 0.05 - y];
  // towering sunlit cumulus behind the main bank
  const tx = W * rng.range(0.38, 0.48);
  cumulus(c, rng, n, tx, H * 0.46, W * 0.14, H * 0.3, ...L(tx, H * 0.3), [214, 70, 60], [255, 150, 50], [255, 232, 130], 160, 0.1);
  cumulus(c, rng, n, W * 0.56, H * 0.44, W * 0.08, H * 0.12, ...L(W * 0.56, H * 0.4), [220, 90, 80], [255, 160, 70], [255, 220, 130], 70, 0.1);
  // upper-right drifting puffs, pink with violet shade
  for (let k = 0; k < 4; k++) {
    const px = W * rng.range(0.62, 0.95);
    const py = H * rng.range(0.08, 0.36);
    const pw = W * rng.range(0.03, 0.08);
    cumulus(c, rng, n, px, py, pw, pw * rng.range(0.5, 0.9), ...L(px, py), [120, 70, 110], [240, 120, 110], [255, 190, 160], 40, 0.4);
  }
  // the great dark bank, rim-lit toward the sun
  const bx = W * rng.range(0.27, 0.33);
  cumulus(c, rng, n, bx, H * 0.6, W * 0.36, H * 0.32, ...L(bx, H * 0.45), [40, 42, 86], [214, 100, 100], [255, 170, 80], 420, 0.35);
  cumulus(c, rng, n, W * 0.58, H * 0.6, W * 0.16, H * 0.16, ...L(W * 0.58, H * 0.55), [62, 48, 90], [230, 110, 80], [255, 170, 80], 160, 0.35);
  // a row of small dark puffs along the horizon band
  for (let k = 0; k < 6; k++) {
    const px = W * rng.range(0.0, 1.0);
    const py = horizon - H * rng.range(0.07, 0.16);
    const pw = W * rng.range(0.025, 0.05);
    cumulus(c, rng, n, px, py, pw, pw * 0.65, ...L(px, py), [70, 52, 96], [220, 110, 110], [255, 170, 110], 20, 0.5);
  }
  glow(c, W * sunU, horizon, W * 0.25, [255, 200, 110], 0.35);

  // sea: dark swell with streaks of fire under the sun
  paintField(c, W, H, (u, v) => {
    const t = (v * H - horizon) / (beach - horizon);
    const near = Math.exp(-Math.abs(u - sunU) * (2.5 + t * 2));
    const st = n.fbm(u * asp * 2 / (0.15 + t), t * 18 + n.noise(u * 9, t * 3) * 0.6, 4);
    let col = mix([46, 42, 80], [96, 78, 120], st * 0.5 + 0.5);
    col = mix(col, [150, 80, 100], smooth(0.5, 0, t) * 0.4);
    col = mix(col, [255, 150, 70], Math.min(1, Math.max(0, st + 0.35) * near * 1.4) * (1 - t * 0.4));
    col = mix(col, [255, 226, 150], Math.max(0, st - 0.15) * Math.pow(near, 4) * 1.5);
    col = mix(col, [255, 120, 70], smooth(0.08, 0, t) * 0.6);
    return [col[0], col[1], col[2], 1];
  }, 1400, { x: 0, y: horizon, w: W, h: beach - horizon });
  // rolling waves: dark face, white foam crest broken into sections
  const waves = [0.18, 0.4, 0.66, 0.9];
  for (let k = 0; k < waves.length; k++) {
    const y0 = horizon + (beach - horizon) * waves[k];
    const amp = S * (0.004 + k * 0.004);
    const face = S * (0.006 + k * 0.006);
    const step = Math.max(1, W / 900);
    for (let x = -step; x < W + step; x += step) {
      const u = x / W;
      const sec = smooth(-0.15, 0.25, n.fbm(u * (3 + k) + k * 7, k * 3.1, 3));
      if (sec <= 0) continue;
      const yc = y0 + n.noise(u * 2.5, k * 2) * amp * 3 + Math.sin(u * 20 + k) * amp * 0.5;
      const near = Math.exp(-Math.abs(u - sunU) * 3);
      c.fillStyle = rgba(mix([24, 24, 48], [120, 60, 50], near * 0.6), 0.55 * sec);
      c.fillRect(x, yc, step + 0.6, face * sec);
      const foam = mix([210, 210, 236], [255, 216, 180], near);
      for (let j = 0; j < 2; j++) {
        const fy = yc - rng.range(-0.2, 0.9) * amp * sec;
        c.fillStyle = rgba(foam, rng.range(0.35, 0.8) * sec);
        c.beginPath();
        c.ellipse(x + rng.range(-step, step), fy, step * rng.range(2, 5), amp * rng.range(0.25, 0.5) * sec, 0, 0, Math.PI * 2);
        c.fill();
      }
      // spill of foam sliding down the face
      if (rng.chance(0.35 * sec)) {
        c.fillStyle = rgba(foam, 0.25);
        c.fillRect(x, yc + face * rng.range(0.1, 0.8) * sec, step * rng.range(1, 3), Math.max(1, amp * 0.3));
      }
    }
  }
  // wet sand: a mirror of the fiery sky
  paintField(c, W, H, (u, v) => {
    const t = (v * H - beach) / (H - beach);
    const near = Math.exp(-Math.abs(u - sunU) * 2.2);
    const st = n.fbm(u * 3, t * 12 + 50, 3);
    const sky = mix(mix([228, 64, 90], [80, 110, 190], smooth(0.2, 0.8, flip ? 1 - u : u)), [255, 150, 70], 0.55);
    let col = mix(sky, [255, 150, 60], near * 0.9 + st * 0.25);
    col = mix(col, [255, 214, 140], Math.pow(near, 4) * (0.5 + st * 0.5));
    col = mix(col, [90, 50, 54], t * 0.45);
    const lace = n.fbm(u * 18, t * 4, 3);
    if (t < 0.22 && lace > 0.05) col = mix(col, [240, 220, 220], Math.min(1, (lace - 0.05) * 3) * (1 - t / 0.22) * 0.8);
    return [col[0], col[1], col[2], 1];
  }, 1400, { x: 0, y: beach, w: W, h: H - beach });
  if (flip) c.restore();
  grain(c, W, H, 0.03, 59);
  vignette(c, W, H, 0.28);
}

// ------------------------------------------------------------------ aerial beach

/** A coconut palm seen from straight above: a star of pinnate fronds. */
function palmTop(c: Ctx, rng: Rng, x: number, y: number, R: number, hue: number, lx: number, ly: number): void {
  const fronds = rng.int(9, 13);
  const a0 = rng.next() * Math.PI * 2;
  const lv = rng.range(-6, 6);
  const base = hslRgb(hue, 62, 22 + lv);
  const midC = hslRgb(hue + 4, 58, 32 + lv);
  const lite = hslRgb(hue + 10, 62, 50 + lv);
  c.lineCap = 'round';
  for (let f = 0; f < fronds; f++) {
    const a = a0 + (f / fronds) * Math.PI * 2 + rng.range(-0.18, 0.18);
    const L = R * rng.range(0.8, 1.1);
    const bend = rng.range(-0.25, 0.25);
    const ca = Math.cos(a), sa = Math.sin(a);
    // fronds facing the light are brighter
    const facing = Math.max(0, -(ca * lx + sa * ly));
    const col = mix(midC, lite, facing * 0.8 + rng.range(-0.1, 0.1));
    const pt = (t: number): [number, number, number] => {
      const ang = a + bend * t * t;
      const d = L * t;
      return [x + Math.cos(ang) * d, y + Math.sin(ang) * d, ang];
    };
    const leaf = new Path2D();
    const dark = new Path2D();
    for (let k = 2; k <= 26; k++) {
      const t = k / 26;
      const [px, py, ang] = pt(t);
      const ll = L * 0.3 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.05)), 0.7) * (1 - t * 0.35);
      for (const side of [-1, 1]) {
        const la = ang + side * 1.05 + rng.range(-0.1, 0.1);
        const tx = px + Math.cos(la) * ll + Math.cos(ang) * ll * 0.35;
        const ty = py + Math.sin(la) * ll + Math.sin(ang) * ll * 0.35;
        (side * (ca * ly - sa * lx) > 0 ? dark : leaf).moveTo(px, py);
        (side * (ca * ly - sa * lx) > 0 ? dark : leaf).lineTo(tx, ty);
      }
    }
    c.lineWidth = Math.max(1, R * 0.02);
    c.strokeStyle = rgba(shade(col, -0.22));
    c.stroke(dark);
    c.strokeStyle = rgba(col);
    c.stroke(leaf);
    // midrib
    c.strokeStyle = rgba(mix(col, [230, 230, 160], 0.3));
    c.lineWidth = Math.max(1, R * 0.018);
    c.beginPath();
    c.moveTo(x, y);
    for (let k = 1; k <= 8; k++) {
      const [px, py] = pt(k / 8);
      c.lineTo(px, py);
    }
    c.stroke();
  }
  // crown heart
  c.fillStyle = rgba(base);
  c.beginPath();
  c.arc(x, y, R * 0.1, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = rgba(mix(lite, [200, 190, 90], 0.4), 0.8);
  c.beginPath();
  c.arc(x - lx * R * 0.03, y - ly * R * 0.03, R * 0.05, 0, Math.PI * 2);
  c.fill();
}

/** A broadleaf tree crown from above: a cushion of lit leaf clusters. */
function leafCrown(c: Ctx, rng: Rng, x: number, y: number, R: number, hue: number, lx: number, ly: number): void {
  const bg = c.createRadialGradient(x, y, R * 0.3, x, y, R * 1.05);
  bg.addColorStop(0, rgba(hslRgb(hue, 60, 20)));
  bg.addColorStop(0.85, rgba(hslRgb(hue, 60, 17)));
  bg.addColorStop(1, rgba(hslRgb(hue, 60, 15), 0));
  c.fillStyle = bg;
  c.beginPath();
  c.arc(x, y, R * 1.05, 0, Math.PI * 2);
  c.fill();
  for (let k = 0; k < 90; k++) {
    const a = rng.next() * Math.PI * 2;
    const d = Math.sqrt(rng.next()) * R;
    const px = x + Math.cos(a) * d;
    const py = y + Math.sin(a) * d;
    const r = R * rng.range(0.16, 0.3) * (1 - (d / R) * 0.4);
    const lit = Math.max(0, -((px - x) * lx + (py - y) * ly) / R) * 0.5 + (1 - d / R) * 0.4;
    const g = c.createRadialGradient(px - lx * r * 0.4, py - ly * r * 0.4, r * 0.1, px, py, r);
    g.addColorStop(0, rgba(hslRgb(hue + 8, 58, 32 + lit * 22)));
    g.addColorStop(0.7, rgba(hslRgb(hue + 4, 60, 24 + lit * 12)));
    g.addColorStop(1, rgba(hslRgb(hue, 62, 20 + lit * 6), 0));
    c.fillStyle = g;
    c.beginPath();
    c.arc(px, py, r, 0, Math.PI * 2);
    c.fill();
  }
}

/** Drone view of a white beach between a turquoise lagoon with dark reef heads and a palm forest. */
export function aerialBeach(c: Ctx, W: number, H: number, rng: Rng): void {
  const n = new Noise2D(rng);
  const flip = rng.chance(0.5);
  if (flip) {
    c.save();
    c.translate(W, 0);
    c.scale(-1, 1);
  }
  const S = Math.min(W, H);
  const shore = (v: number) => W * (0.47 + 0.025 * n.noise(v * 1.6, 3) + 0.03 * (v - 0.5));
  const jungle = (v: number) => shore(v) + W * (0.1 + 0.035 * (n.fbm(v * 3.5, 7, 3) + 0.4));
  paintField(c, W, H, (u, v) => {
    const x = u * W;
    const xs = shore(v);
    const xj = jungle(v);
    if (x < xs) {
      // lagoon
      const dist = (xs - x) / W;
      const reef = n.fbm(u * 5 * (W / H), v * 5, 5);
      const reef2 = n.fbm(u * 14 * (W / H) + 9, v * 14, 3);
      let col = mix([170, 240, 228], [64, 214, 214], smooth(0.0, 0.14, dist));
      col = mix(col, [24, 180, 200], smooth(0.12, 0.45, dist) * 0.8);
      const rd = smooth(0.06, 0.22, dist) * smooth(0.08, 0.2, reef + reef2 * 0.4 + 0.02) * (0.75 + 0.25 * reef2);
      col = mix(col, [20, 92, 120], rd * 0.85);
      col = mix(col, [10, 60, 90], rd * smooth(0.2, 0.5, reef) * 0.6);
      // sandy ripples and speckles in the shallows
      const rip = Math.sin((dist * 260 + n.noise(u * 30, v * 30) * 2.2)) * 0.5 + 0.5;
      col = mix(col, [215, 250, 240], smooth(0.08, 0.0, dist) * (0.15 + rip * 0.2));
      const speck = n.noise(u * 140, v * 140);
      if (dist < 0.1 && dist > 0.02 && speck > 0.45) col = mix(col, [70, 160, 170], (speck - 0.45) * 0.9);
      // lapping edge: a fine bright line and darker wet sand
      if (dist < 0.004) col = mix(col, [250, 255, 252], 0.6);
      return [col[0], col[1], col[2], 1];
    }
    if (x < xj) {
      const t = (x - xs) / (xj - xs);
      let col = mix([226, 224, 214], [250, 249, 244], smooth(0, 0.25, t));
      col = mix(col, [236, 232, 220], n.fbm(u * 60, v * 60, 2) * 0.4 + 0.1);
      // faint wind ripples
      col = shade(col, Math.sin(v * 900 + n.noise(u * 40, v * 8) * 6) * 0.015);
      return [col[0], col[1], col[2], 1];
    }
    // forest floor
    const g = n.fbm(u * 20, v * 20, 3);
    const col = mix([28, 52, 26], [52, 74, 34], g * 0.5 + 0.5);
    return [col[0], col[1], col[2], 1];
  }, 1600);
  // a little outrigger boat moored in the shallows
  {
    const by = H * rng.range(0.05, 0.3);
    const bx = shore(by / H) - W * rng.range(0.04, 0.07);
    const bl = S * 0.06;
    c.save();
    c.translate(bx, by);
    c.rotate(Math.PI / 2 + rng.range(-0.2, 0.2));
    c.fillStyle = 'rgba(20,70,80,0.35)';
    c.beginPath();
    c.ellipse(S * 0.004, S * 0.006, bl * 0.5, bl * 0.08, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#6d4a32';
    c.beginPath();
    c.ellipse(0, 0, bl * 0.5, bl * 0.07, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#c9b089';
    c.fillRect(-bl * 0.35, -bl * 0.03, bl * 0.7, bl * 0.06);
    c.strokeStyle = '#4a3424';
    c.lineWidth = Math.max(1, S * 0.002);
    c.beginPath();
    c.moveTo(-bl * 0.1, 0); c.lineTo(-bl * 0.1, bl * 0.25);
    c.moveTo(bl * 0.15, 0); c.lineTo(bl * 0.15, bl * 0.25);
    c.moveTo(-bl * 0.25, bl * 0.25); c.lineTo(bl * 0.3, bl * 0.25);
    c.stroke();
    c.restore();
  }
  // trees: palms dominate, broadleaf clumps in between
  const lx = 0.6, ly = 0.8; // light from upper-left: shadows fall down-right
  const R = S * 0.07;
  type Tree = { x: number; y: number; r: number; palm: boolean; hue: number };
  const trees: Tree[] = [];
  const clumps: { x: number; y: number }[] = [];
  for (let k = 0; k < 5; k++) clumps.push({ x: rng.range(0.6, 1), y: rng.next() });
  for (let y = -R; y < H + R; y += R * 0.62) {
    for (let x = jungle(Math.max(0, Math.min(1, y / H))) - R * 0.3; x < W + R; x += R * 0.62) {
      const px = x + rng.range(-0.3, 0.3) * R;
      const py = y + rng.range(-0.3, 0.3) * R;
      const near = clumps.some((q) => Math.hypot(px / W - q.x, (py / H - q.y) * (H / W)) < 0.06);
      trees.push({ x: px, y: py, r: R * rng.range(0.75, 1.15), palm: !near || rng.chance(0.25), hue: rng.range(78, 112) });
    }
  }
  // shadows first, so crowns overlap them
  for (const t of trees) {
    const g = c.createRadialGradient(t.x + lx * t.r * 0.35, t.y + ly * t.r * 0.35, 0, t.x + lx * t.r * 0.35, t.y + ly * t.r * 0.35, t.r);
    g.addColorStop(0, 'rgba(10,30,10,0.55)');
    g.addColorStop(1, 'rgba(10,30,10,0)');
    c.fillStyle = g;
    c.fillRect(t.x - t.r * 1.5, t.y - t.r * 1.5, t.r * 3.5, t.r * 3.5);
  }
  for (const t of trees.sort(() => rng.next() - 0.5)) {
    if (t.palm) palmTop(c, rng, t.x, t.y, t.r, t.hue, lx, ly);
    else leafCrown(c, rng, t.x, t.y, t.r * 0.75, t.hue + 10, lx, ly);
  }
  if (flip) c.restore();
  grain(c, W, H, 0.03, 61);
  vignette(c, W, H, 0.15);
}
