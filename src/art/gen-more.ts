/**
 * Motifs added after the first release (all procedurally generated, original artwork).
 * Register them in catalog.ts with a `since` date so existing levels keep their pictures.
 */
import { Rng } from '../core/rng';
import {
  type Ctx, type RGB, fillSky, sun, hill, rgba, shade, mix, vGradient, glow, grain, vignette, Noise2D, paintField,
  noiseClouds, leafyTree, disc, polygon, reflect,
} from './kit';

const frac = (x: number) => x - Math.floor(x);

// ───────────────────────── Savanna at sunset ─────────────────────────

/** Flat-topped acacia: a forked trunk under a wide, layered umbrella canopy. */
function acacia(c: Ctx, rng: Rng, x: number, baseY: number, h: number, col: string): void {
  c.fillStyle = col;
  c.strokeStyle = col;
  c.lineCap = 'round';
  const crownY = baseY - h;
  const forks = rng.int(2, 4);
  c.lineWidth = h * 0.05;
  c.beginPath();
  c.moveTo(x, baseY);
  c.lineTo(x + h * rng.range(-0.05, 0.05), baseY - h * 0.45);
  c.stroke();
  for (let i = 0; i < forks; i++) {
    const tx = x + (i / (forks - 1 || 1) - 0.5) * h * 1.1 + rng.range(-0.08, 0.08) * h;
    c.lineWidth = h * 0.025;
    c.beginPath();
    c.moveTo(x, baseY - h * 0.42);
    c.quadraticCurveTo(x + (tx - x) * 0.3, baseY - h * 0.75, tx, crownY + h * 0.08);
    c.stroke();
  }
  // the canopy: overlapping flat ellipses with a ragged edge
  const cw = h * rng.range(0.85, 1.15);
  for (let i = 0; i < 26; i++) {
    const u = rng.range(-1, 1);
    const ex = x + u * cw * 0.8;
    const ey = crownY + rng.range(-0.06, 0.08) * h + Math.abs(u) * h * 0.06;
    c.beginPath();
    c.ellipse(ex, ey, h * rng.range(0.12, 0.3), h * rng.range(0.035, 0.07), 0, 0, Math.PI * 2);
    c.fill();
  }
}

function giraffe(c: Ctx, x: number, baseY: number, s: number, dir: number, col: string, rng: Rng): void {
  c.save();
  c.translate(x, baseY);
  c.scale(dir * s, s);
  c.fillStyle = col;
  c.strokeStyle = col;
  c.lineCap = 'round';
  // legs (front legs longer: the back slopes down to the tail)
  c.lineWidth = 0.035;
  const step = rng.range(-0.04, 0.04);
  for (const [lx, top] of [[-0.2, 0.5], [-0.12, 0.5], [0.16, 0.56], [0.24, 0.56]] as [number, number][]) {
    c.beginPath();
    c.moveTo(lx, -top);
    c.lineTo(lx + step * (lx > 0 ? 1 : -1), 0);
    c.stroke();
  }
  // body
  c.beginPath();
  c.moveTo(-0.26, -0.5);
  c.quadraticCurveTo(-0.05, -0.6, 0.27, -0.72);
  c.quadraticCurveTo(0.33, -0.6, 0.26, -0.5);
  c.quadraticCurveTo(0.02, -0.43, -0.26, -0.5);
  c.fill();
  // tail
  c.lineWidth = 0.012;
  c.beginPath();
  c.moveTo(-0.26, -0.55);
  c.quadraticCurveTo(-0.32, -0.45, -0.3, -0.36);
  c.stroke();
  // neck
  c.beginPath();
  c.moveTo(0.2, -0.66);
  c.lineTo(0.42, -1.22);
  c.lineTo(0.48, -1.2);
  c.lineTo(0.31, -0.62);
  c.fill();
  // head and ossicones
  c.beginPath();
  c.ellipse(0.5, -1.22, 0.085, 0.035, 0.45, 0, Math.PI * 2);
  c.fill();
  c.lineWidth = 0.014;
  for (const ox of [0.43, 0.46]) {
    c.beginPath();
    c.moveTo(ox, -1.24);
    c.lineTo(ox - 0.01, -1.3);
    c.stroke();
  }
  c.restore();
}

function elephant(c: Ctx, x: number, baseY: number, s: number, dir: number, col: string): void {
  c.save();
  c.translate(x, baseY);
  c.scale(dir * s, s);
  c.fillStyle = col;
  c.strokeStyle = col;
  c.lineCap = 'round';
  // legs
  for (const lx of [-0.32, -0.18, 0.12, 0.26]) c.fillRect(lx - 0.055, -0.42, 0.11, 0.42);
  // body
  c.beginPath();
  c.ellipse(-0.02, -0.55, 0.42, 0.27, 0, 0, Math.PI * 2);
  c.fill();
  // head, ear and trunk
  c.beginPath();
  c.ellipse(0.42, -0.62, 0.17, 0.19, 0, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.ellipse(0.32, -0.58, 0.14, 0.2, -0.2, 0, Math.PI * 2);
  c.fill();
  c.lineWidth = 0.075;
  c.beginPath();
  c.moveTo(0.55, -0.6);
  c.quadraticCurveTo(0.66, -0.35, 0.6, -0.12);
  c.stroke();
  // tusk catches the last light
  c.strokeStyle = 'rgba(255,220,180,0.55)';
  c.lineWidth = 0.025;
  c.beginPath();
  c.moveTo(0.52, -0.5);
  c.quadraticCurveTo(0.6, -0.42, 0.66, -0.46);
  c.stroke();
  // tail
  c.strokeStyle = col;
  c.lineWidth = 0.02;
  c.beginPath();
  c.moveTo(-0.43, -0.6);
  c.quadraticCurveTo(-0.5, -0.45, -0.47, -0.32);
  c.stroke();
  c.restore();
}

export function savanna(c: Ctx, W: number, H: number, rng: Rng): void {
  const horizon = H * rng.range(0.6, 0.68);
  const dusk = rng.chance(0.5);
  fillSky(c, W, H, dusk
    ? [[0, '#1f1d48'], [0.35, '#6a3a6e'], [0.65, '#d8654a'], [0.85, '#f4a24e'], [1, '#ffd27e']]
    : [[0, '#3a3f7a'], [0.4, '#b0607a'], [0.7, '#f0915a'], [0.9, '#ffc072'], [1, '#ffe2a0']], horizon);
  const sx = W * rng.range(0.3, 0.7);
  const sr = W * rng.range(0.07, 0.1);
  glow(c, sx, horizon - sr * 0.4, W * 0.6, [255, 170, 90], 0.35);
  sun(c, sx, horizon - sr * rng.range(0.2, 0.9), sr, [255, 232, 180], [255, 150, 80]);
  noiseClouds(c, W, H, rng, { y0: 0.05, y1: 0.42, coverage: rng.range(-0.4, -0.2), lit: [255, 196, 150], shadow: [120, 70, 110], sy: 18, alpha: 0.8, fromBelow: true });
  // distant hills in haze
  hill(c, rng, W, H, horizon - H * 0.01, H * 0.025, rgba([150, 80, 100], 0.6));
  hill(c, rng, W, H, horizon + H * 0.005, H * 0.012, rgba([110, 56, 76], 0.8));
  // the plain: warm dusk light fading into dark grass
  c.fillStyle = vGradient(c, 0, horizon, H, [[0, '#7a3e44'], [0.25, '#4a2630'], [1, '#160c12']]);
  c.fillRect(0, horizon, W, H - horizon);
  const n = new Noise2D(rng);
  paintField(c, W, H, (u, v) => {
    const d = Math.max(0.001, (v * H - horizon) / (H - horizon));
    const g = n.fbm(u * 6 / (0.3 + d), 1 / d, 3);
    const a = Math.max(0, g) * 0.35 * (1 - d * 0.5);
    return [255, 160, 100, a * (1 - d)];
  }, 700, { x: 0, y: horizon, w: W, h: H - horizon });
  const sil = (t: number) => rgba(mix([22, 12, 20], [120, 62, 80], t));
  // acacias at different distances
  const trees = rng.int(3, 5);
  for (let i = 0; i < trees; i++) {
    const far = rng.range(0, 1);
    const tx = W * (i + rng.range(0.2, 0.8)) / trees;
    acacia(c, rng, tx, horizon + H * (0.005 + (1 - far) * 0.06), H * (0.07 + (1 - far) * 0.16), sil(far * 0.6));
  }
  // a herd walking across the plain
  const dir = rng.chance(0.5) ? 1 : -1;
  const giraffes = rng.int(2, 4);
  const gx = W * rng.range(0.15, 0.55);
  for (let i = 0; i < giraffes; i++) {
    const s = H * rng.range(0.15, 0.22);
    giraffe(c, gx + i * W * rng.range(0.05, 0.09), horizon + H * rng.range(0.03, 0.06), s, dir, sil(0.08), rng);
  }
  const elephants = rng.int(1, 3);
  const ex = gx + W * rng.range(0.25, 0.4) * (rng.chance(0.5) ? 1 : -1);
  for (let i = 0; i < elephants; i++) {
    const s = H * rng.range(0.13, 0.18) * (i === elephants - 1 && elephants > 1 ? 0.6 : 1);
    elephant(c, ex + i * W * 0.07 * dir, horizon + H * rng.range(0.04, 0.07), s, dir, sil(0.1));
  }
  // birds heading home
  c.strokeStyle = 'rgba(30,16,26,0.85)';
  c.lineWidth = Math.max(1, W * 0.0012);
  for (let i = 0; i < 9; i++) {
    const bx = sx + rng.range(-0.25, 0.25) * W;
    const by = horizon - H * rng.range(0.2, 0.45);
    const bw = W * rng.range(0.005, 0.011);
    c.beginPath();
    c.moveTo(bx - bw, by - bw * 0.3);
    c.quadraticCurveTo(bx - bw * 0.4, by - bw * 0.5, bx, by);
    c.quadraticCurveTo(bx + bw * 0.4, by - bw * 0.5, bx + bw, by - bw * 0.3);
    c.stroke();
  }
  // tall grass in the foreground
  const unit = W / 1000;
  c.lineCap = 'round';
  for (let i = 0; i < 900; i++) {
    const x = rng.next() * W;
    const y = H * rng.range(0.9, 1.02);
    const len = H * rng.range(0.03, 0.09);
    const bend = rng.range(-0.4, 0.4) * len;
    c.strokeStyle = rgba(mix([16, 8, 12], [70, 36, 40], rng.next() * 0.5), 0.95);
    c.lineWidth = unit * rng.range(0.8, 1.8);
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + bend * 0.2, y - len * 0.6, x + bend, y - len);
    c.stroke();
  }
  grain(c, W, H, 0.045, 61);
  vignette(c, W, H, 0.3);
}

// ───────────────────────── Tulip fields with a windmill ─────────────────────────

const TULIP_COLORS: RGB[] = [
  [214, 40, 52], [246, 196, 40], [236, 110, 160], [250, 244, 236], [240, 120, 40], [150, 70, 170], [226, 60, 100],
];

function windmill(c: Ctx, x: number, baseY: number, h: number, ang: number, body: RGB, haze: RGB, hazeA: number): void {
  const col = (k: RGB) => rgba(mix(k, haze, hazeA));
  const w0 = h * 0.34;
  const w1 = h * 0.2;
  // tower
  c.fillStyle = col(body);
  c.beginPath();
  c.moveTo(x - w0 / 2, baseY);
  c.lineTo(x - w1 / 2, baseY - h * 0.8);
  c.lineTo(x + w1 / 2, baseY - h * 0.8);
  c.lineTo(x + w0 / 2, baseY);
  c.fill();
  c.fillStyle = col(shade(body, -0.25));
  c.beginPath();
  c.moveTo(x + w0 * 0.1, baseY);
  c.lineTo(x + w1 * 0.1, baseY - h * 0.8);
  c.lineTo(x + w1 / 2, baseY - h * 0.8);
  c.lineTo(x + w0 / 2, baseY);
  c.fill();
  // gallery, door and window
  c.fillStyle = col([60, 44, 36]);
  c.fillRect(x - w0 * 0.62, baseY - h * 0.36, w0 * 1.24, h * 0.025);
  c.fillRect(x - w0 * 0.1, baseY - h * 0.13, w0 * 0.2, h * 0.13);
  c.fillRect(x - w1 * 0.12, baseY - h * 0.62, w1 * 0.24, h * 0.07);
  // cap
  c.fillStyle = col([70, 60, 56]);
  c.beginPath();
  c.moveTo(x - w1 * 0.65, baseY - h * 0.8);
  c.quadraticCurveTo(x, baseY - h * 1.02, x + w1 * 0.65, baseY - h * 0.8);
  c.fill();
  // four lattice sails
  const hubY = baseY - h * 0.86;
  const len = h * 0.75;
  for (let k = 0; k < 4; k++) {
    c.save();
    c.translate(x, hubY);
    c.rotate(ang + (k * Math.PI) / 2);
    c.fillStyle = col([80, 60, 48]);
    c.fillRect(-h * 0.012, 0, h * 0.024, len);
    c.strokeStyle = col([236, 228, 214]);
    c.lineWidth = Math.max(1, h * 0.008);
    const sw = h * 0.11;
    c.strokeRect(h * 0.012, len * 0.18, sw, len * 0.82);
    c.beginPath();
    for (let j = 1; j < 9; j++) {
      const y = len * (0.18 + (j / 9) * 0.82);
      c.moveTo(h * 0.012, y);
      c.lineTo(h * 0.012 + sw, y);
    }
    c.moveTo(h * 0.012 + sw / 2, len * 0.18);
    c.lineTo(h * 0.012 + sw / 2, len);
    c.stroke();
    c.restore();
  }
  disc(c, x, hubY, h * 0.025, col([50, 40, 34]));
}

function tulip(c: Ctx, x: number, y: number, s: number, col: RGB, lean: number): void {
  // stem and leaves
  c.strokeStyle = 'rgb(58,110,52)';
  c.lineWidth = s * 0.08;
  c.beginPath();
  c.moveTo(x, y);
  c.quadraticCurveTo(x + lean * 0.3, y - s * 0.6, x + lean, y - s * 1.1);
  c.stroke();
  c.fillStyle = 'rgb(74,130,62)';
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + side * s * 0.35, y - s * 0.45, x + side * s * 0.12, y - s * 0.75);
    c.quadraticCurveTo(x + side * s * 0.05, y - s * 0.4, x, y);
    c.fill();
  }
  // cup of three petals: darker back petal, two lit front petals
  const hx = x + lean;
  const hy = y - s * 1.1;
  const r = s * 0.22;
  c.fillStyle = rgba(shade(col, -0.25));
  c.beginPath();
  c.ellipse(hx, hy - r * 0.9, r * 0.75, r * 1.15, 0, 0, Math.PI * 2);
  c.fill();
  for (const side of [-1, 1]) {
    c.fillStyle = rgba(shade(col, side < 0 ? 0.08 : -0.08));
    c.beginPath();
    c.ellipse(hx + side * r * 0.38, hy - r * 0.85, r * 0.6, r * 1.1, side * 0.18, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = rgba(shade(col, 0.4), 0.55);
  c.beginPath();
  c.ellipse(hx - r * 0.35, hy - r * 1.2, r * 0.14, r * 0.5, -0.15, 0, Math.PI * 2);
  c.fill();
}

export function tulipFields(c: Ctx, W: number, H: number, rng: Rng): void {
  const horizon = H * rng.range(0.44, 0.5);
  const morning = rng.chance(0.35);
  fillSky(c, W, H, morning
    ? [[0, '#7b9fd8'], [0.6, '#cfd8ef'], [0.9, '#f8dcc8'], [1, '#fde9d6']]
    : [[0, '#2d6fc4'], [0.55, '#86b9ea'], [1, '#dceefa']], horizon);
  const haze: RGB = morning ? [236, 222, 214] : [206, 226, 242];
  noiseClouds(c, W, H, rng, { y0: 0.02, y1: 0.34, coverage: rng.range(-0.2, 0.0), lit: [255, 255, 255], shadow: [170, 186, 212], alpha: 0.9 });
  // tree line and farms along the horizon
  for (let x = -W * 0.01; x < W; x += W * rng.range(0.008, 0.02)) {
    if (rng.chance(0.55)) leafyTree(c, rng, x, horizon + H * 0.004, H * rng.range(0.025, 0.05), mix([60, 100, 60], haze, 0.45), rgba(mix([60, 50, 40], haze, 0.45)), 0.1);
  }
  const millX = W * (rng.chance(0.5) ? rng.range(0.15, 0.35) : rng.range(0.65, 0.85));
  windmill(c, millX, horizon + H * 0.01, H * rng.range(0.2, 0.26), rng.range(0, Math.PI / 2), [120, 70, 56], haze, 0.15);
  if (rng.chance(0.6)) windmill(c, millX + W * rng.range(0.16, 0.28) * (millX < W / 2 ? 1 : -1), horizon + H * 0.004, H * 0.09, rng.range(0, Math.PI / 2), [120, 70, 56], haze, 0.5);
  // the field: coloured strips running to a vanishing point
  const n = new Noise2D(rng);
  const vx = rng.range(0.4, 0.6);
  const rows = 4.5;
  const order = rng.shuffle(TULIP_COLORS.map((_, i) => i));
  const rowColor = (row: number) => TULIP_COLORS[order[((Math.floor(row) % order.length) + order.length) % order.length]];
  const fieldX = (u: number, v: number) => {
    const d = Math.max(0.001, (v * H - horizon) / (H - horizon));
    return { d, wx: ((u - vx) * (W / H)) / d };
  };
  paintField(c, W, H, (u, v) => {
    const { d, wx } = fieldX(u, v);
    const row = wx * rows;
    const f = frac(row);
    const b = 1 - Math.abs(f - 0.5) / 0.38;
    let col: RGB;
    if (b > 0) {
      const fl = n.noise(wx * 40, (1 / d) * 14) * 0.5 + n.noise(wx * 120, (1 / d) * 40) * 0.5;
      col = shade(rowColor(row), fl * 0.22 - (1 - b) * 0.25);
      // green leaves show between the flowers up close
      col = mix(col, [70, 120, 60], Math.max(0, -fl) * 0.5 * d);
    } else {
      col = mix([96, 80, 56], [74, 110, 58], 0.5 + n.noise(wx * 12, 1 / d) * 0.5);
      col = shade(col, -0.2);
    }
    col = mix(col, haze, Math.pow(1 - d, 5) * 0.9);
    return [col[0], col[1], col[2], 1];
  }, 1300, { x: 0, y: horizon, w: W, h: H - horizon });
  // individual tulips in the nearest rows, coloured like the strip they stand in
  const flowers: { x: number; y: number }[] = [];
  for (let i = 0; i < 700; i++) flowers.push({ x: rng.next() * W, y: H * rng.range(0.83, 1.05) });
  flowers.sort((a, b) => a.y - b.y);
  for (const fl of flowers) {
    const { d, wx } = fieldX(fl.x / W, Math.min(1, fl.y / H));
    const row = wx * rows;
    const f = frac(row);
    if (Math.abs(f - 0.5) > 0.36) continue;
    const s = H * 0.055 * d * rng.range(0.8, 1.2);
    tulip(c, fl.x, fl.y, s, shade(rowColor(row), rng.range(-0.08, 0.08)), rng.range(-0.15, 0.15) * s);
  }
  grain(c, W, H, 0.04, 62);
  vignette(c, W, H, 0.22);
}

// ───────────────────────── Iceberg, above and below the waterline ─────────────────────────

export function iceberg(c: Ctx, W: number, H: number, rng: Rng): void {
  const sea = H * rng.range(0.4, 0.46);
  const dusk = rng.chance(0.4);
  fillSky(c, W, H, dusk
    ? [[0, '#3c4a86'], [0.5, '#a88ab8'], [0.85, '#f4c0b0'], [1, '#ffe2cc']]
    : [[0, '#4f86c8'], [0.6, '#a9d0ec'], [1, '#e8f4fa']], sea);
  noiseClouds(c, W, H, rng, { y0: 0.02, y1: 0.26, coverage: -0.3, lit: dusk ? [255, 226, 220] : [255, 255, 255], shadow: dusk ? [150, 130, 170] : [180, 200, 225], alpha: 0.8 });
  const lightX = -0.6; // light from the upper left
  const ice = dusk ? [246, 232, 236] as RGB : [244, 250, 255] as RGB;
  const shadowIce: RGB = dusk ? [150, 150, 196] : [150, 196, 224];
  // small distant bergs on the horizon
  for (let i = 0; i < rng.int(2, 4); i++) {
    const x = W * rng.next();
    const w = W * rng.range(0.03, 0.07);
    const h = w * rng.range(0.25, 0.5);
    c.fillStyle = rgba(mix(ice, [200, 215, 235], 0.4));
    c.beginPath();
    c.moveTo(x - w / 2, sea);
    c.lineTo(x - w * 0.2, sea - h);
    c.lineTo(x + w * 0.1, sea - h * 0.8);
    c.lineTo(x + w / 2, sea);
    c.fill();
  }
  // underwater: deepening blue with light shafts from the surface
  c.fillStyle = vGradient(c, 0, sea, H, [[0, '#3ba6c8'], [0.35, '#16648e'], [1, '#04203c']]);
  c.fillRect(0, sea, W, H - sea);
  const cx = W * rng.range(0.38, 0.62);
  const bw = W * rng.range(0.32, 0.42);
  // the hidden mass: much bigger than the tip, smooth and bulbous
  const lobes = 7;
  const under: [number, number][] = [];
  for (let i = 0; i <= lobes; i++) {
    const t = i / lobes;
    const a = Math.PI * t;
    const r = rng.range(0.85, 1.15);
    under.push([cx - Math.cos(a) * bw * 0.75 * r, sea + Math.sin(a) * (H - sea) * rng.range(0.68, 0.85) * r]);
  }
  c.save();
  c.beginPath();
  c.moveTo(cx - bw * 0.55, sea);
  for (let i = 0; i < under.length; i++) {
    const [x, y] = under[i];
    const [px, py] = under[Math.max(0, i - 1)];
    c.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
  }
  c.lineTo(cx + bw * 0.55, sea);
  c.closePath();
  c.fillStyle = vGradient(c, 0, sea, H, [[0, 'rgba(190,240,250,0.9)'], [0.4, 'rgba(90,180,210,0.7)'], [1, 'rgba(20,80,120,0.35)']]);
  c.fill();
  c.clip();
  // facets of the submerged ice
  for (let i = 0; i < 40; i++) {
    const x = cx + rng.range(-0.8, 0.8) * bw;
    const y = sea + rng.range(0.02, 0.85) * (H - sea);
    const r = W * rng.range(0.02, 0.06);
    const a0 = rng.range(0, Math.PI * 2);
    const pts: [number, number][] = [0, 1, 2].map((k) => [x + Math.cos(a0 + k * 2.1) * r, y + Math.sin(a0 + k * 2.1) * r]);
    polygon(c, pts, rgba(rng.chance(0.5) ? [220, 250, 255] : [30, 110, 150], rng.range(0.05, 0.16)));
  }
  c.restore();
  // shafts of light and bubbles
  c.save();
  c.globalCompositeOperation = 'screen';
  for (let i = 0; i < 9; i++) {
    const x = W * rng.next();
    const w = W * rng.range(0.02, 0.06);
    const g = c.createLinearGradient(0, sea, 0, H * 0.95);
    g.addColorStop(0, 'rgba(200,240,255,0.18)');
    g.addColorStop(1, 'rgba(200,240,255,0)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(x, sea);
    c.lineTo(x + w, sea);
    c.lineTo(x + w * 2.5 + W * 0.08, H);
    c.lineTo(x + W * 0.08, H);
    c.fill();
  }
  c.restore();
  for (let i = 0; i < 70; i++) {
    const x = cx + rng.range(-1, 1) * bw;
    const y = sea + rng.range(0.05, 0.9) * (H - sea);
    const r = W * rng.range(0.001, 0.004);
    c.strokeStyle = 'rgba(220,250,255,0.5)';
    c.lineWidth = Math.max(1, r * 0.4);
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.stroke();
  }
  // the tip above water: faceted, lit from the upper left
  const peaks = 8;
  const top: [number, number][] = [[cx - bw * 0.5, sea]];
  for (let i = 1; i < peaks; i++) {
    const t = i / peaks;
    const prof = Math.sin(Math.PI * t) * rng.range(0.55, 1) + (rng.chance(0.25) ? 0.25 : 0);
    top.push([cx + (t - 0.5) * bw * rng.range(0.92, 1.02), sea - H * 0.2 * prof]);
  }
  top.push([cx + bw * 0.5, sea]);
  for (let i = 0; i < top.length - 1; i++) {
    const [x0, y0] = top[i];
    const [x1, y1] = top[i + 1];
    const base: [number, number] = [(x0 + x1) / 2 + (rng.next() - 0.5) * bw * 0.05, sea];
    // facets rising to the right face the light
    const slope = (y0 - y1) / Math.max(1, x1 - x0);
    const lit = Math.max(0, Math.min(1, 0.55 + slope * lightX * -0.8));
    polygon(c, [[x0, y0], [x1, y1], base], rgba(mix(shadowIce, ice, lit)));
    polygon(c, [[x0, y0], base, [x0 + (base[0] - x0) * 0.5, sea]], rgba(mix(shadowIce, ice, lit * 0.7), 0.6));
  }
  // the waterline: a bright seam where the ice meets the sea, and a calm surface
  c.fillStyle = vGradient(c, 0, sea - H * 0.004, sea + H * 0.012, [[0, 'rgba(255,255,255,0)'], [0.4, 'rgba(255,255,255,0.75)'], [1, 'rgba(255,255,255,0)']]);
  c.fillRect(0, sea - H * 0.004, W, H * 0.016);
  glow(c, cx, sea, bw * 0.6, [220, 245, 255], 0.2);
  grain(c, W, H, 0.035, 63);
  vignette(c, W, H, 0.3);
}

// ───────────────────────── Canal houses at blue hour ─────────────────────────

const FACADES: RGB[] = [[150, 66, 52], [196, 150, 84], [112, 124, 108], [222, 214, 196], [92, 70, 62], [170, 104, 70], [84, 96, 110]];

function canalHouse(c: Ctx, rng: Rng, x: number, baseY: number, w: number, h: number, dusk: number): void {
  const wall = shade(rng.pick(FACADES), -dusk * 0.45);
  const trim = shade(wall, 0.25);
  const kind = rng.int(0, 2);
  const gableH = w * rng.range(0.45, 0.7);
  const topY = baseY - h;
  c.fillStyle = rgba(wall);
  c.beginPath();
  c.moveTo(x, baseY);
  c.lineTo(x, topY);
  if (kind === 0) {
    // stepped gable
    const steps = 3;
    for (let i = 0; i < steps; i++) {
      const sx = x + (w / 2) * (i / steps);
      const sy = topY - (gableH * i) / steps;
      c.lineTo(sx, sy - gableH / steps);
      c.lineTo(sx + (w / 2) / steps, sy - gableH / steps);
    }
    for (let i = steps - 1; i >= 0; i--) {
      const sx = x + w - (w / 2) * (i / steps);
      const sy = topY - (gableH * i) / steps;
      c.lineTo(sx - (w / 2) / steps, sy - gableH / steps);
      c.lineTo(sx, sy - gableH / steps);
    }
    c.lineTo(x + w, topY);
  } else if (kind === 1) {
    // bell gable
    c.bezierCurveTo(x + w * 0.05, topY - gableH * 0.5, x + w * 0.3, topY - gableH * 0.55, x + w * 0.32, topY - gableH);
    c.lineTo(x + w * 0.68, topY - gableH);
    c.bezierCurveTo(x + w * 0.7, topY - gableH * 0.55, x + w * 0.95, topY - gableH * 0.5, x + w, topY);
  } else {
    c.lineTo(x + w / 2, topY - gableH);
    c.lineTo(x + w, topY);
  }
  c.lineTo(x + w, baseY);
  c.closePath();
  c.fill();
  // cornice and hoist beam
  c.fillStyle = rgba(trim);
  c.fillRect(x - w * 0.02, topY - w * 0.03, w * 1.04, w * 0.05);
  c.fillStyle = rgba(shade(wall, -0.4));
  c.fillRect(x + w / 2 - w * 0.02, topY - gableH * 0.75, w * 0.04, w * 0.12);
  // windows: some lit from inside
  const floors = Math.max(2, Math.round(h / (w * 0.55)));
  const cols = w > baseY * 0.07 ? 3 : 2;
  const ww = (w * 0.7) / cols;
  for (let f = 0; f < floors; f++) {
    const wy = topY + (h * (f + 0.25)) / floors;
    const wh = (h / floors) * 0.5;
    for (let k = 0; k < cols; k++) {
      const wx = x + w * 0.15 + k * (w * 0.7) / cols + ww * 0.12;
      const lit = rng.chance(0.45 * dusk + 0.05);
      c.fillStyle = lit ? rgba(mix([255, 196, 110], [255, 230, 170], rng.next())) : rgba(mix([40, 52, 72], [120, 140, 170], 1 - dusk));
      c.fillRect(wx, wy, ww * 0.76, wh);
      if (lit) glow(c, wx + ww * 0.38, wy + wh / 2, ww * 1.4, [255, 190, 110], 0.25);
      c.fillStyle = rgba(trim, 0.8);
      c.fillRect(wx + ww * 0.36, wy, ww * 0.04, wh);
      c.fillRect(wx, wy + wh * 0.48, ww * 0.76, wh * 0.04);
    }
  }
  // door with steps on the quay
  c.fillStyle = rgba(shade(wall, -0.55));
  c.fillRect(x + w * 0.4, baseY - h * 0.16, w * 0.2, h * 0.16);
}

export function canalTown(c: Ctx, W: number, H: number, rng: Rng): void {
  const dusk = rng.range(0.6, 1);
  const quay = H * rng.range(0.6, 0.66);
  fillSky(c, W, H, [[0, rgba(mix([60, 110, 190], [16, 26, 70], dusk))], [0.55, rgba(mix([140, 180, 230], [60, 76, 140], dusk))], [0.85, rgba(mix([240, 220, 200], [214, 140, 120], dusk))], [1, rgba(mix([255, 236, 210], [246, 176, 120], dusk))]], quay);
  noiseClouds(c, W, H, rng, { y0: 0.02, y1: 0.3, coverage: -0.3, lit: mix([255, 255, 255], [250, 180, 160], dusk), shadow: mix([180, 196, 220], [70, 70, 120], dusk), alpha: 0.7 });
  if (dusk > 0.8) glow(c, W * rng.range(0.2, 0.8), H * 0.12, W * 0.02, [255, 250, 230], 0.9);
  // a church spire behind the rooftops
  const spX = W * rng.range(0.2, 0.8);
  c.fillStyle = rgba(mix([80, 84, 110], [40, 44, 70], dusk));
  c.fillRect(spX - W * 0.015, quay - H * 0.5, W * 0.03, H * 0.3);
  c.beginPath();
  c.moveTo(spX - W * 0.018, quay - H * 0.5);
  c.lineTo(spX, quay - H * 0.62);
  c.lineTo(spX + W * 0.018, quay - H * 0.5);
  c.fill();
  // the row of houses
  let x = -W * rng.range(0, 0.04);
  while (x < W) {
    const w = W * rng.range(0.065, 0.1);
    const h = H * rng.range(0.26, 0.4);
    canalHouse(c, rng, x, quay, w, h, dusk);
    x += w + W * 0.002;
  }
  // quay wall, trees and lanterns
  c.fillStyle = rgba(mix([120, 100, 86], [56, 48, 50], dusk));
  c.fillRect(0, quay, W, H * 0.025);
  for (let i = 0; i < rng.int(3, 5); i++) {
    const tx = W * rng.range(0.05, 0.95);
    leafyTree(c, rng, tx, quay + H * 0.01, H * rng.range(0.14, 0.2), mix([70, 110, 60], [24, 40, 36], dusk), rgba(mix([60, 46, 36], [20, 18, 20], dusk)), 0.15);
  }
  for (let i = 0; i < 6; i++) {
    const lx = W * (i + 0.5) / 6 + rng.range(-0.03, 0.03) * W;
    c.fillStyle = 'rgba(20,20,24,0.95)';
    c.fillRect(lx - W * 0.0015, quay - H * 0.07, W * 0.003, H * 0.07);
    disc(c, lx, quay - H * 0.074, W * 0.004, 'rgba(255,224,160,1)');
    glow(c, lx, quay - H * 0.074, W * 0.03, [255, 200, 120], 0.5 * dusk);
  }
  // the canal mirrors it all
  c.fillStyle = rgba(mix([60, 90, 110], [16, 24, 44], dusk));
  c.fillRect(0, quay + H * 0.025, W, H);
  reflect(c, W, H, quay + H * 0.025, mix([40, 70, 90], [10, 16, 36], dusk), 0.35, 0.8);
  // moored boats
  for (let i = 0; i < rng.int(2, 4); i++) {
    const bx = W * rng.range(0.05, 0.85);
    const by = quay + H * rng.range(0.06, 0.12);
    const bl = W * rng.range(0.1, 0.16);
    c.fillStyle = rgba(shade(rng.pick(FACADES), -0.3 * dusk));
    c.beginPath();
    c.moveTo(bx, by);
    c.lineTo(bx + bl, by - bl * 0.03);
    c.lineTo(bx + bl * 0.9, by + bl * 0.16);
    c.lineTo(bx + bl * 0.08, by + bl * 0.16);
    c.fill();
    // a canvas cover over the deck, catching the lantern light on top
    c.fillStyle = vGradient(c, 0, by - bl * 0.1, by, [[0, rgba(mix([210, 190, 150], [150, 120, 90], dusk))], [1, rgba(mix([120, 110, 90], [50, 46, 44], dusk))]]);
    c.beginPath();
    c.moveTo(bx + bl * 0.15, by);
    c.quadraticCurveTo(bx + bl * 0.5, by - bl * 0.2, bx + bl * 0.85, by - bl * 0.02);
    c.closePath();
    c.fill();
    c.fillStyle = 'rgba(0,0,0,0.3)';
    c.fillRect(bx + bl * 0.08, by + bl * 0.17, bl * 0.82, bl * 0.06);
  }
  grain(c, W, H, 0.04, 64);
  vignette(c, W, H, 0.3);
}

// ───────────────────────── Rainbow after the rain ─────────────────────────

export function rainbow(c: Ctx, W: number, H: number, rng: Rng): void {
  const horizon = H * rng.range(0.6, 0.68);
  const right = rng.chance(0.5); // the side the rain front is moving off to
  fillSky(c, W, H, [[0, '#5a7fb0'], [0.55, '#a9c6e2'], [1, '#eef1e6']], horizon);
  // the dark rain front on one side, clearing sky on the other
  const n = new Noise2D(rng);
  paintField(c, W, H, (u, v) => {
    const side = right ? u : 1 - u;
    const vv = v / (horizon / H);
    const d = n.fbm(u * 3 + 5, v * 5, 5) * 1.1 + (side - 0.5) * 2.4 - vv * 0.3;
    if (d <= 0) return [0, 0, 0, 0];
    // the front thins out into rain towards the horizon instead of ending in a hard edge
    const a = Math.min(1, d * 2) * (1 - Math.pow(Math.max(0, vv - 0.55) / 0.45, 1.5) * 0.85);
    const lit = n.fbm(u * 6, v * 8 - 0.04, 4);
    const col = mix([58, 64, 84], [150, 156, 176], Math.max(0, Math.min(1, 0.4 + lit)));
    return [col[0], col[1], col[2], a * 0.95];
  }, 1100, { x: 0, y: 0, w: W, h: horizon });
  noiseClouds(c, W, H, rng, { y0: 0.04, y1: 0.3, coverage: -0.35, lit: [255, 255, 255], shadow: [190, 200, 220], alpha: 0.85 });
  // rain still falling from the front
  c.save();
  c.strokeStyle = 'rgba(120,130,160,0.22)';
  c.lineWidth = Math.max(1, W / 1500);
  for (let i = 0; i < 700; i++) {
    const u = rng.next() * 0.5;
    const x = (right ? 1 - u : u) * W;
    const y = H * rng.range(0.15, horizon / H);
    const l = H * rng.range(0.03, 0.07);
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x - l * 0.15, y + l);
    c.stroke();
  }
  c.restore();
  // primary and fainter secondary bow (colour order reversed), centred below the horizon
  // the bow stands against the rain, opposite the sun
  const cx = W * (right ? rng.range(0.58, 0.72) : rng.range(0.28, 0.42));
  const cy = horizon + H * rng.range(0.1, 0.25);
  const R = W * rng.range(0.36, 0.46);
  const bands: RGB[] = [[120, 70, 200], [70, 110, 230], [60, 180, 210], [90, 200, 110], [250, 230, 90], [250, 160, 70], [235, 80, 70]];
  const bow = (r: number, width: number, order: RGB[], alpha: number) => {
    c.save();
    c.globalCompositeOperation = 'screen';
    const g = c.createRadialGradient(cx, cy, r - width / 2, cx, cy, r + width / 2);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    order.forEach((col, i) => g.addColorStop(0.08 + (i / (order.length - 1)) * 0.84, rgba(col, alpha)));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(cx, cy, r + width / 2, Math.PI, 0);
    c.arc(cx, cy, r - width / 2, 0, Math.PI, true);
    c.fill();
    c.restore();
  };
  // the sky inside the bow is a touch brighter, as in nature
  const inner = c.createRadialGradient(cx, cy, 0, cx, cy, R);
  inner.addColorStop(0, 'rgba(255,255,255,0)');
  inner.addColorStop(0.85, 'rgba(255,255,255,0.08)');
  inner.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = inner;
  c.fillRect(0, 0, W, horizon);
  bow(R, W * 0.045, bands, 0.42);
  bow(R * 1.22, W * 0.06, [...bands].reverse(), 0.14);
  // sunlit hills with fields and trees
  const greens: RGB[] = [[150, 196, 92], [118, 178, 70], [86, 150, 56]];
  for (let l = 0; l < 3; l++) {
    const base = horizon + H * l * 0.08;
    const col = mix(greens[l], [170, 190, 200], (2 - l) * 0.1);
    hill(c, rng, W, H, base, H * (0.04 + l * 0.02), vGradient(c, 0, base - H * 0.06, H, [[0, rgba(shade(col, 0.22))], [0.5, rgba(col)], [1, rgba(shade(col, -0.3))]]));
    for (let i = 0; i < 10 + l * 6; i++) {
      leafyTree(c, rng, W * rng.next(), base + H * rng.range(0.01, 0.06), H * (0.025 + l * 0.02), shade(col, -0.25), rgba(shade(col, -0.6)), 0.25);
    }
  }
  // wet grass glints in the foreground
  sparklesLine(c, rng, W, H);
  grain(c, W, H, 0.035, 65);
  vignette(c, W, H, 0.22);
}

function sparklesLine(c: Ctx, rng: Rng, W: number, H: number): void {
  for (let i = 0; i < 120; i++) {
    const x = rng.next() * W;
    const y = H * rng.range(0.85, 1);
    glow(c, x, y, W * rng.range(0.002, 0.005), [255, 255, 240], 0.7);
  }
}

// ───────────────────────── The world tree ─────────────────────────

export function worldTree(c: Ctx, W: number, H: number, rng: Rng): void {
  const hue = rng.pick([200, 230, 260, 170]);
  const ground = H * rng.range(0.82, 0.86);
  fillSky(c, W, H, [[0, `hsl(${hue + 20},55%,8%)`], [0.5, `hsl(${hue},50%,20%)`], [0.85, `hsl(${hue - 20},45%,42%)`], [1, `hsl(${hue - 40},55%,62%)`]], ground);
  // stars and a large pale moon behind the crown
  for (let i = 0; i < 500; i++) {
    const x = rng.next() * W;
    const y = rng.next() * ground * 0.7;
    c.fillStyle = `rgba(255,255,255,${rng.range(0.2, 0.9)})`;
    c.fillRect(x, y, Math.max(1, W / 1600), Math.max(1, W / 1600));
  }
  const tx = W * rng.range(0.42, 0.58);
  glow(c, tx + W * rng.range(-0.15, 0.15), H * 0.28, W * 0.3, [200, 220, 255], 0.3);
  disc(c, tx + W * rng.range(-0.2, 0.2), H * rng.range(0.15, 0.3), H * 0.07, 'rgba(240,244,255,0.9)');
  // distant hills
  hill(c, rng, W, H, ground - H * 0.04, H * 0.04, `hsl(${hue},30%,22%)`);
  hill(c, rng, W, H, ground, H * 0.02, `hsl(${hue},30%,12%)`);
  const bark = `hsl(${hue},25%,9%)`;
  const ends: [number, number, number][] = [];
  // recursive branches, tapering, splitting two or three ways
  const branch = (x: number, y: number, len: number, ang: number, wd: number, depth: number) => {
    const bend = rng.range(-0.25, 0.25);
    const x2 = x + Math.sin(ang) * len;
    const y2 = y - Math.cos(ang) * len;
    const mx = x + Math.sin(ang + bend) * len * 0.5;
    const my = y - Math.cos(ang + bend) * len * 0.5;
    c.strokeStyle = bark;
    c.lineCap = 'round';
    c.lineWidth = wd;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(mx, my, x2, y2);
    c.stroke();
    if (depth === 0 || len < H * 0.012) {
      ends.push([x2, y2, len]);
      return;
    }
    const kids = depth > 5 ? 2 : rng.int(2, 3);
    for (let k = 0; k < kids; k++) {
      const spread = (k / (kids - 1 || 1) - 0.5) * rng.range(0.8, 1.2) + rng.range(-0.12, 0.12);
      // branches keep reaching upwards: the parent's lean is damped at every fork
      branch(x2, y2, len * rng.range(0.7, 0.79), ang * 0.7 + spread, wd * 0.68, depth - 1);
    }
  };
  // roots
  for (let i = 0; i < 9; i++) {
    const a = rng.range(-1, 1);
    c.strokeStyle = bark;
    c.lineWidth = W * rng.range(0.006, 0.014);
    c.beginPath();
    c.moveTo(tx, ground - H * 0.02);
    c.quadraticCurveTo(tx + a * W * 0.08, ground, tx + a * W * rng.range(0.14, 0.24), ground + H * rng.range(0.01, 0.06));
    c.stroke();
  }
  // a flared foot, then the trunk
  c.fillStyle = bark;
  c.beginPath();
  c.moveTo(tx - W * 0.07, ground + H * 0.01);
  c.quadraticCurveTo(tx - W * 0.03, ground - H * 0.03, tx - W * 0.03, ground - H * 0.12);
  c.lineTo(tx + W * 0.03, ground - H * 0.12);
  c.quadraticCurveTo(tx + W * 0.03, ground - H * 0.03, tx + W * 0.07, ground + H * 0.01);
  c.fill();
  // soft magical halo behind the crown
  glow(c, tx, H * 0.3, W * 0.4, hslRgbLocal(hue - 40, 60, 60), 0.18);
  branch(tx, ground, H * 0.2, rng.range(-0.04, 0.04), W * 0.06, 9);
  // the crown: clusters of small leaves at the branch tips, a few catching the light
  const leaf = hslRgbLocal(hue - 60, 40, 26);
  const leafLit = hslRgbLocal(hue - 50, 55, 48);
  for (const [x, y] of ends) {
    for (let k = 0; k < 7; k++) {
      const lx = x + rng.range(-1, 1) * H * 0.018;
      const ly = y + rng.range(-1, 1) * H * 0.014;
      const lit = Math.max(0, Math.min(1, (ground * 0.35 - ly) / (ground * 0.5) + 0.5 + rng.range(-0.3, 0.3)));
      c.fillStyle = rgba(mix(leaf, leafLit, lit), 0.85);
      c.beginPath();
      c.ellipse(lx, ly, H * rng.range(0.005, 0.009), H * rng.range(0.003, 0.005), rng.range(0, Math.PI), 0, Math.PI * 2);
      c.fill();
    }
  }
  // lanterns hanging from the branches
  // spread over the whole crown (the tips are collected left to right)
  const lanterns = rng.shuffle([...ends]).slice(0, Math.min(36, Math.round(ends.length * 0.08)));
  for (const [x, y] of lanterns) {
    const drop = H * rng.range(0.02, 0.06);
    c.strokeStyle = 'rgba(20,20,28,0.8)';
    c.lineWidth = Math.max(1, W / 1800);
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x, y + drop);
    c.stroke();
    const col: RGB = rng.pick([[255, 200, 110], [255, 170, 90], [255, 230, 160]]);
    glow(c, x, y + drop, H * 0.03, col, 0.55);
    disc(c, x, y + drop, H * 0.006, rgba(shade(col, 0.4)));
  }
  // a little house between the roots, its window lit
  const hx = tx + W * (rng.chance(0.5) ? -0.08 : 0.05);
  const hw = W * 0.03;
  c.fillStyle = `hsl(${hue},20%,7%)`;
  c.fillRect(hx, ground - hw * 0.7, hw, hw * 0.7);
  c.beginPath();
  c.moveTo(hx - hw * 0.1, ground - hw * 0.7);
  c.lineTo(hx + hw / 2, ground - hw * 1.15);
  c.lineTo(hx + hw * 1.1, ground - hw * 0.7);
  c.fill();
  disc(c, hx + hw * 0.3, ground - hw * 0.35, hw * 0.1, 'rgba(255,200,120,1)');
  glow(c, hx + hw * 0.3, ground - hw * 0.35, hw * 0.8, [255, 190, 110], 0.5);
  // fireflies and the ground
  c.fillStyle = `hsl(${hue},30%,6%)`;
  c.fillRect(0, ground + H * 0.02, W, H);
  for (let i = 0; i < 90; i++) glow(c, W * rng.next(), H * rng.range(0.45, 0.98), H * rng.range(0.004, 0.01), [210, 255, 150], 0.8);
  grain(c, W, H, 0.04, 66);
  vignette(c, W, H, 0.4);
}

function hslRgbLocal(h: number, s: number, l: number): RGB {
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}
