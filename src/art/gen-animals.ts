import { Rng } from '../core/rng';
import {
  type Ctx, type RGB, SKY_PALETTES, skyStops, fillSky, sun, rgba, shade, mix, vGradient, glow, grain, vignette, Noise2D,
  paintField, noiseClouds, hslRgb, disc, hill, lightRays, sparkles, mountainRange, makeCanvas, ctx2d,
} from './kit';

/** Water caustics background (used underwater and in ponds). */
function caustics(c: Ctx, W: number, H: number, rng: Rng, deep: RGB, light: RGB, strength = 0.5): void {
  const n = new Noise2D(rng);
  paintField(c, W, H, (u, v) => {
    const a = n.noise(u * 9, v * 6 + n.noise(u * 3, v * 3));
    const b = n.noise(u * 9 + 5, v * 6 - 3);
    const ca = Math.pow(1 - Math.abs(a - b), 8) * strength;
    const col = mix(deep, light, Math.min(1, ca + v * 0.05));
    return [col[0], col[1], col[2], 1];
  }, 1200);
}

function koi(c: Ctx, rng: Rng, x: number, y: number, len: number, a: number): void {
  const base: RGB = rng.pick<RGB>([[255, 255, 250], [255, 120, 30], [250, 200, 60], [240, 240, 240]]);
  const spot: RGB = rng.pick<RGB>([[230, 60, 20], [30, 30, 35], [255, 140, 20]]);
  const bend = rng.range(-0.35, 0.35);
  c.save();
  c.translate(x, y);
  c.rotate(a);
  const w = len * 0.22;
  const body = new Path2D();
  body.moveTo(len * 0.5, 0);
  body.bezierCurveTo(len * 0.45, -w, len * 0.05, -w * 1.1, -len * 0.25, -w * 0.5 + bend * w);
  body.quadraticCurveTo(-len * 0.4, bend * w * 1.5, -len * 0.25, w * 0.5 + bend * w);
  body.bezierCurveTo(len * 0.05, w * 1.1, len * 0.45, w, len * 0.5, 0);
  // shadow on the pond floor
  c.save();
  c.translate(len * 0.06, len * 0.1);
  c.fillStyle = 'rgba(0,10,20,0.25)';
  c.fill(body);
  c.restore();
  // tail fin
  c.fillStyle = rgba(base, 0.75);
  c.beginPath();
  c.moveTo(-len * 0.28, bend * w * 1.2);
  c.quadraticCurveTo(-len * 0.45, -w * 1.2 + bend * w * 2, -len * 0.6, -w * 0.9 + bend * w * 3);
  c.quadraticCurveTo(-len * 0.5, bend * w * 2, -len * 0.6, w * 0.9 + bend * w * 3);
  c.quadraticCurveTo(-len * 0.45, w * 1.2 + bend * w * 2, -len * 0.28, bend * w * 1.2);
  c.fill();
  // side fins
  c.fillStyle = rgba(base, 0.6);
  for (const s of [-1, 1]) {
    c.beginPath();
    c.ellipse(len * 0.18, s * w * 0.95, len * 0.12, w * 0.35, s * 0.6, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = rgba(base);
  c.fill(body);
  c.save();
  c.clip(body);
  for (let i = 0; i < 5; i++) {
    c.fillStyle = rgba(spot, 0.95);
    c.beginPath();
    c.ellipse(rng.range(-0.3, 0.4) * len, rng.range(-1, 1) * w, len * rng.range(0.08, 0.2), w * rng.range(0.4, 0.9), rng.next() * 3, 0, Math.PI * 2);
    c.fill();
  }
  const g = c.createLinearGradient(0, -w, 0, w);
  g.addColorStop(0, 'rgba(255,255,255,0.35)');
  g.addColorStop(0.5, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.25)');
  c.fillStyle = g;
  c.fillRect(-len, -w * 2, len * 2, w * 4);
  c.restore();
  disc(c, len * 0.38, -w * 0.4, len * 0.02, '#111');
  disc(c, len * 0.38, w * 0.4, len * 0.02, '#111');
  c.restore();
}

export function koiPond(c: Ctx, W: number, H: number, rng: Rng): void {
  caustics(c, W, H, rng, [12, 52, 60], [70, 150, 150], 0.45);
  // stones on the bottom
  for (let i = 0; i < 40; i++) {
    const r = W * rng.range(0.01, 0.03);
    disc(c, rng.next() * W, rng.next() * H, r, rgba(hslRgb(rng.range(170, 200), 15, rng.range(15, 30)), 0.5));
  }
  const s = W / 1000;
  for (let i = 0; i < rng.int(7, 11); i++) koi(c, rng, rng.next() * W, rng.next() * H, W * rng.range(0.1, 0.17), rng.next() * Math.PI * 2);
  // lily pads with flowers
  for (let i = 0; i < 12; i++) {
    const x = rng.next() * W;
    const y = rng.next() * H;
    const r = W * rng.range(0.03, 0.06);
    const a = rng.next() * 6;
    c.fillStyle = 'rgba(0,0,0,0.25)';
    c.beginPath();
    c.arc(x + r * 0.15, y + r * 0.2, r, a + 0.2, a + Math.PI * 2 - 0.2);
    c.lineTo(x + r * 0.15, y + r * 0.2);
    c.fill();
    const g = c.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
    g.addColorStop(0, '#7fc46a');
    g.addColorStop(1, '#2e6b34');
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r, a + 0.2, a + Math.PI * 2 - 0.2);
    c.lineTo(x, y);
    c.fill();
    c.strokeStyle = 'rgba(200,240,180,0.3)';
    c.lineWidth = s;
    for (let k = 0; k < 9; k++) {
      const b = a + 0.3 + (k / 9) * (Math.PI * 2 - 0.6);
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(b) * r * 0.92, y + Math.sin(b) * r * 0.92);
      c.stroke();
    }
    if (rng.chance(0.45)) {
      const col: RGB = rng.pick<RGB>([[255, 190, 215], [255, 255, 255], [255, 220, 120]]);
      for (let k = 0; k < 10; k++) {
        const b = (k / 10) * Math.PI * 2;
        c.save();
        c.translate(x + Math.cos(b) * r * 0.18, y + Math.sin(b) * r * 0.18);
        c.rotate(b);
        c.fillStyle = rgba(shade(col, k % 2 ? 0 : -0.1));
        c.beginPath();
        c.ellipse(0, 0, r * 0.3, r * 0.11, 0, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
      disc(c, x, y, r * 0.1, '#ffd54a');
    }
  }
  // ripples & reflections of sky
  c.strokeStyle = 'rgba(255,255,255,0.18)';
  c.lineWidth = 1.5 * s;
  for (let i = 0; i < 10; i++) {
    const x = rng.next() * W;
    const y = rng.next() * H;
    for (let k = 1; k < 4; k++) {
      c.beginPath();
      c.ellipse(x, y, k * W * 0.02, k * W * 0.012, 0, 0, Math.PI * 2);
      c.stroke();
    }
  }
  glow(c, W * 0.2, H * 0.1, W * 0.5, [200, 240, 255], 0.15);
  grain(c, W, H, 0.04, 16);
  vignette(c, W, H, 0.4);
}

type Pt = [number, number];

/** closed smooth curve through points (midpoint quadratics) */
function smoothClosed(pts: Pt[]): Path2D {
  const p = new Path2D();
  const m = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const n = pts.length;
  const s = m(pts[n - 1], pts[0]);
  p.moveTo(s[0], s[1]);
  for (let i = 0; i < n; i++) {
    const q = m(pts[i], pts[(i + 1) % n]);
    p.quadraticCurveTo(pts[i][0], pts[i][1], q[0], q[1]);
  }
  p.closePath();
  return p;
}

type Species = 'monarch' | 'morpho' | 'peacock' | 'swallowtail' | 'lemon';

// wing outlines in units of the wing span of one side; x outwards, y down; the first point is the root
const FORE: Pt[] = [[0.02, -0.04], [0.22, -0.5], [0.62, -0.84], [0.98, -0.86], [1.06, -0.66], [0.94, -0.38], [0.72, -0.14], [0.32, -0.02]];
const HIND: Pt[] = [[0.02, 0.02], [0.42, -0.06], [0.74, 0.04], [0.84, 0.3], [0.72, 0.56], [0.46, 0.74], [0.2, 0.68], [0.05, 0.36]];
const HIND_TAIL: Pt[] = [[0.02, 0.02], [0.42, -0.06], [0.74, 0.04], [0.84, 0.3], [0.7, 0.52], [0.56, 0.62], [0.5, 1.02], [0.42, 0.66], [0.2, 0.66], [0.05, 0.36]];

/** points along the outer edge of a wing (between two outline indices), for margin spots */
function edgePoints(pts: Pt[], from: number, to: number, count: number, inset: number): Pt[] {
  const out: Pt[] = [];
  for (let k = 0; k < count; k++) {
    const t = from + ((k + 0.5) / count) * (to - from);
    const i = Math.floor(t);
    const f = t - i;
    const a = pts[i % pts.length];
    const b = pts[(i + 1) % pts.length];
    const x = a[0] + (b[0] - a[0]) * f;
    const y = a[1] + (b[1] - a[1]) * f;
    const l = Math.hypot(x, y) || 1;
    out.push([x - (x / l) * inset, y - (y / l) * inset]);
  }
  return out;
}

function butterfly(c: Ctx, rng: Rng, x: number, y: number, size: number, a: number, species: Species, open = 1): void {
  const tail = species === 'swallowtail';
  const hind = tail ? HIND_TAIL : HIND;
  const pal: Record<Species, { base: RGB; inner: RGB; vein: string; margin: string; spot: string }> = {
    monarch: { base: [236, 128, 28], inner: [196, 82, 14], vein: 'rgba(18,12,10,0.95)', margin: '#141010', spot: '#fff6e6' },
    morpho: { base: [40, 150, 255], inner: [20, 70, 200], vein: 'rgba(10,30,80,0.45)', margin: '#0d0f1c', spot: '#e8f2ff' },
    peacock: { base: [176, 40, 34], inner: [110, 30, 30], vein: 'rgba(40,10,10,0.35)', margin: '#2a1a18', spot: '#f2e6d0' },
    swallowtail: { base: [250, 222, 96], inner: [236, 200, 70], vein: 'rgba(20,16,10,0.9)', margin: '#16130e', spot: '#fff0a0' },
    lemon: { base: [236, 240, 120], inner: [200, 220, 80], vein: 'rgba(110,120,30,0.5)', margin: 'rgba(120,130,40,0.0)', spot: '#ffffff' },
  };
  const P = pal[species];
  c.save();
  c.translate(x, y);
  c.rotate(a);
  c.scale(size, size);
  // soft shadow beneath the wings
  c.save();
  c.globalAlpha = 0.25;
  c.fillStyle = '#10180c';
  for (const s of [-1, 1]) {
    c.save();
    c.translate(0.05, 0.08);
    c.scale(s * open, 1);
    c.fill(smoothClosed(FORE));
    c.fill(smoothClosed(hind));
    c.restore();
  }
  c.restore();
  for (const s of [-1, 1]) {
    c.save();
    c.scale(s * open, 1);
    for (const [pts, fore] of [[hind, false], [FORE, true]] as [Pt[], boolean][]) {
      const path = smoothClosed(pts);
      const g = c.createRadialGradient(0, 0, 0.05, 0, 0, 1.05);
      g.addColorStop(0, rgba(shade(P.inner, -0.25)));
      g.addColorStop(0.35, rgba(P.inner));
      g.addColorStop(0.8, rgba(P.base));
      g.addColorStop(1, rgba(shade(P.base, 0.15)));
      c.fillStyle = g;
      c.fill(path);
      c.save();
      c.clip(path);
      if (species === 'morpho') {
        // iridescent sheen across the scales
        const sh = c.createLinearGradient(-0.2, -0.8, 0.9, 0.6);
        sh.addColorStop(0, 'rgba(150,240,255,0.0)');
        sh.addColorStop(0.45, 'rgba(150,240,255,0.55)');
        sh.addColorStop(1, 'rgba(60,40,200,0.2)');
        c.fillStyle = sh;
        c.fill(path);
      }
      if (species === 'swallowtail') {
        // black tiger stripes across the forewing, black hindwing band with blue lunules
        c.fillStyle = P.margin;
        if (fore) {
          for (const k of [0.18, 0.36, 0.56]) {
            c.beginPath();
            c.moveTo(k, -1);
            c.lineTo(k + 0.09, -1);
            c.lineTo(k * 0.35 + 0.05, 0);
            c.lineTo(k * 0.35 - 0.02, 0);
            c.fill();
          }
        } else {
          c.beginPath();
          c.ellipse(0.1, 0.1, 0.7, 0.5, 0.5, 0, Math.PI * 2);
          c.lineWidth = 0.16;
          c.strokeStyle = P.margin;
          c.stroke();
          for (const [px, py] of edgePoints(pts, 2.2, 5.6, 5, 0.2)) disc(c, px, py, 0.04, '#5fa6ff');
          disc(c, 0.24, 0.58, 0.07, '#ff7a2a');
          disc(c, 0.24, 0.58, 0.035, '#16130e');
        }
      }
      if (species === 'peacock') {
        // the large eye spot that gives the species its name
        const [ex, ey, er] = fore ? [0.74, -0.62, 0.2] : [0.5, 0.36, 0.22];
        const eg = c.createRadialGradient(ex, ey, 0, ex, ey, er);
        eg.addColorStop(0, '#101828');
        eg.addColorStop(0.35, '#3a5fb0');
        eg.addColorStop(0.55, '#86b8e8');
        eg.addColorStop(0.7, '#f3e2b0');
        eg.addColorStop(0.85, '#2a1814');
        eg.addColorStop(1, 'rgba(42,24,20,0)');
        c.fillStyle = eg;
        c.beginPath();
        c.arc(ex, ey, er, 0, Math.PI * 2);
        c.fill();
        disc(c, ex + er * 0.25, ey - er * 0.25, er * 0.12, 'rgba(255,255,255,0.8)');
      }
      if (species === 'lemon') disc(c, fore ? 0.55 : 0.42, fore ? -0.42 : 0.3, 0.05, '#f08a2a');
      // veins radiating from the root
      c.strokeStyle = P.vein;
      c.lineWidth = species === 'monarch' ? 0.03 : 0.015;
      c.lineCap = 'round';
      for (const [px, py] of edgePoints(pts, 1.4, pts.length - 0.6, 9, -0.1)) {
        c.beginPath();
        c.moveTo(0.02, 0);
        c.quadraticCurveTo(px * 0.45, py * 0.6, px, py);
        c.stroke();
      }
      if (species === 'monarch') {
        // a closed cell in the middle of the wing
        c.lineWidth = 0.035;
        c.beginPath();
        c.ellipse(fore ? 0.42 : 0.36, fore ? -0.32 : 0.26, 0.2, 0.09, fore ? -0.7 : 0.6, 0, Math.PI * 2);
        c.stroke();
      }
      // dark margin with two rows of pale spots
      if (species !== 'lemon') {
        c.lineWidth = species === 'morpho' ? 0.34 : 0.2;
        c.strokeStyle = P.margin;
        c.stroke(path);
        if (species !== 'peacock' && species !== 'swallowtail') {
          const [from, to] = fore ? [2.4, 6.6] : [2.2, 6.8];
          for (const [px, py] of edgePoints(pts, from, to, 9, 0.04)) disc(c, px, py, 0.022, P.spot);
          for (const [px, py] of edgePoints(pts, from + 0.2, to - 0.2, 7, 0.1)) disc(c, px, py, 0.016, P.spot);
          if (fore) for (const [px, py] of [[0.82, -0.76], [0.9, -0.62], [0.74, -0.7]] as Pt[]) disc(c, px, py, 0.035, P.spot);
        }
      }
      // fine scale texture
      for (let k = 0; k < 40; k++) disc(c, rng.next() * 1.05, (fore ? -1 : 0) + rng.next() * (fore ? 1 : 1), 0.008, 'rgba(255,255,255,0.18)');
      c.restore();
      c.lineWidth = 0.012;
      c.strokeStyle = 'rgba(10,8,8,0.6)';
      c.stroke(path);
    }
    c.restore();
  }
  // furry body, head and antennae
  const bg = c.createLinearGradient(-0.06, 0, 0.06, 0);
  bg.addColorStop(0, '#0e0b0a');
  bg.addColorStop(0.5, '#4a3a30');
  bg.addColorStop(1, '#0e0b0a');
  c.fillStyle = bg;
  c.beginPath();
  c.ellipse(0, 0.2, 0.045, 0.42, 0, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.ellipse(0, -0.12, 0.06, 0.1, 0, 0, Math.PI * 2);
  c.fill();
  disc(c, 0, -0.24, 0.055, '#151010');
  c.strokeStyle = '#151010';
  c.lineWidth = 0.014;
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * 0.02, -0.28);
    c.quadraticCurveTo(s * 0.12, -0.6, s * 0.26, -0.78);
    c.stroke();
    disc(c, s * 0.265, -0.79, 0.025, '#151010');
  }
  c.restore();
}

/** purple coneflower seen from the side: drooping petals under a spiky dome */
function coneflower(c: Ctx, rng: Rng, x: number, y: number, r: number, hue: number, stemTo: number): void {
  const stem = c.createLinearGradient(x - r * 0.06, 0, x + r * 0.06, 0);
  stem.addColorStop(0, '#2f5a22');
  stem.addColorStop(0.5, '#6f9a46');
  stem.addColorStop(1, '#2a4d1e');
  c.strokeStyle = stem;
  c.lineWidth = r * 0.09;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x, y + r * 0.2);
  c.quadraticCurveTo(x + r * 0.3, (y + stemTo) / 2, x + r * 0.1, stemTo);
  c.stroke();
  const petals = 14;
  const order = Array.from({ length: petals }, (_, i) => i).sort((a, b) => Math.sin((b / petals) * Math.PI * 2) - Math.sin((a / petals) * Math.PI * 2));
  for (const i of order) {
    const ang = (i / petals) * Math.PI * 2;
    const front = Math.sin(ang);
    const px = Math.cos(ang);
    const len = r * rng.range(0.95, 1.15);
    const droop = r * (0.55 + 0.25 * front);
    const col = hslRgb(hue + rng.range(-6, 6), 62, 62 + front * 8);
    const g = c.createLinearGradient(x, y, x + px * len, y + droop);
    g.addColorStop(0, rgba(shade(col, -0.35)));
    g.addColorStop(0.35, rgba(col));
    g.addColorStop(1, rgba(shade(col, 0.12)));
    c.fillStyle = g;
    const w = r * 0.17;
    c.beginPath();
    c.moveTo(x + px * r * 0.25, y + r * 0.05);
    c.bezierCurveTo(x + px * len * 0.5, y - w * 0.4 + droop * 0.2, x + px * len * 0.9, y + droop * 0.55, x + px * len, y + droop);
    c.bezierCurveTo(x + px * len * 0.85, y + droop * 0.75 + w, x + px * len * 0.45, y + w + droop * 0.3, x + px * r * 0.2, y + r * 0.2);
    c.closePath();
    c.fill();
    // central groove
    c.strokeStyle = rgba(shade(col, -0.25), 0.5);
    c.lineWidth = r * 0.012;
    c.beginPath();
    c.moveTo(x + px * r * 0.3, y + r * 0.1);
    c.quadraticCurveTo(x + px * len * 0.7, y + droop * 0.45, x + px * len * 0.96, y + droop * 0.95);
    c.stroke();
  }
  // spiky dome of florets
  const cr = r * 0.42;
  const dg = c.createRadialGradient(x - cr * 0.3, y - cr * 0.5, cr * 0.1, x, y, cr * 1.1);
  dg.addColorStop(0, '#e0822a');
  dg.addColorStop(0.6, '#9a4a18');
  dg.addColorStop(1, '#4a200c');
  c.fillStyle = dg;
  c.beginPath();
  c.ellipse(x, y, cr, cr * 0.82, 0, Math.PI, 0);
  c.ellipse(x, y, cr, cr * 0.32, 0, 0, Math.PI);
  c.fill();
  for (let k = 0; k < 160; k++) {
    const t = rng.next() * Math.PI;
    const rr = Math.sqrt(rng.next());
    const fx = x + Math.cos(t) * cr * rr * 0.96;
    const fy = y - Math.sin(t) * cr * 0.8 * rr + cr * 0.15 * (1 - rr);
    const lit = 0.5 + 0.5 * Math.cos(t - 2.2) * rr;
    disc(c, fx, fy, cr * rng.range(0.035, 0.06), rgba(mix([90, 36, 12], [255, 170, 60], lit)));
    disc(c, fx - cr * 0.01, fy - cr * 0.015, cr * 0.015, 'rgba(255,230,160,0.6)');
  }
}

export function butterflies(c: Ctx, W: number, H: number, rng: Rng): void {
  const n = new Noise2D(rng);
  const warm = rng.chance(0.5);
  const flowerHue = rng.pick([318, 330, 345, 290]);
  // out-of-focus meadow, painted small and enlarged: the upscale acts as a lens blur
  const bw = Math.max(64, Math.round(W / 14));
  const bh = Math.max(40, Math.round((bw * H) / W));
  const bc = makeCanvas(bw, bh);
  const b = ctx2d(bc);
  const top: RGB = warm ? [214, 222, 150] : [170, 214, 196];
  const mid: RGB = warm ? [120, 150, 60] : [72, 134, 92];
  const low: RGB = warm ? [52, 78, 30] : [28, 66, 46];
  paintField(b, bw, bh, (u, v) => {
    const k = n.fbm(u * 3, v * 3, 3) * 0.5;
    const col = v < 0.5 ? mix(top, mid, v * 2 + k) : mix(mid, low, (v - 0.5) * 2 + k);
    return [col[0], col[1], col[2], 1];
  }, bw);
  const sunX = rng.range(0.15, 0.85);
  glow(b, bw * sunX, bh * 0.05, bw * 0.6, warm ? [255, 236, 180] : [235, 255, 240], 0.7);
  // distant blossoms and grass blades
  for (let i = 0; i < 90; i++) {
    const v = rng.range(0.3, 1);
    const col = rng.chance(0.6) ? hslRgb(flowerHue + rng.range(-20, 20), 60, 62) : hslRgb(rng.pick([48, 40, 280, 0]), 70, 66);
    disc(b, rng.next() * bw, v * bh, bw * rng.range(0.008, 0.025) * (0.5 + v), rgba(col, 0.85));
  }
  for (let i = 0; i < 60; i++) {
    const x0 = rng.next() * bw;
    b.strokeStyle = rgba(shade(mid, rng.range(-0.3, 0.2)), 0.8);
    b.lineWidth = rng.range(0.4, 1.2);
    b.beginPath();
    b.moveTo(x0, bh);
    b.quadraticCurveTo(x0 + rng.range(-3, 3), bh * 0.7, x0 + rng.range(-6, 6), bh * rng.range(0.3, 0.6));
    b.stroke();
  }
  const half = makeCanvas(Math.round(W / 4), Math.round(H / 4));
  const hc = ctx2d(half);
  hc.imageSmoothingEnabled = true;
  (hc as CanvasRenderingContext2D).imageSmoothingQuality = 'high';
  hc.drawImage(bc as CanvasImageSource, 0, 0, Math.round(W / 4), Math.round(H / 4));
  c.save();
  c.imageSmoothingEnabled = true;
  (c as CanvasRenderingContext2D).imageSmoothingQuality = 'high';
  c.drawImage(half as CanvasImageSource, 0, 0, W, H);
  c.restore();
  // bokeh highlights with a faint bright rim
  for (let i = 0; i < 40; i++) {
    const x = rng.next() * W;
    const y = rng.range(0, 0.75) * H;
    const r = W * rng.range(0.008, 0.035);
    const col = rng.chance(0.5) ? [255, 250, 220] as RGB : hslRgb(flowerHue + rng.range(-25, 25), 70, 78);
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(col, 0.14));
    g.addColorStop(0.85, rgba(col, 0.18));
    g.addColorStop(1, rgba(col, 0));
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  // hero flower with a butterfly basking on it, a second flower beside it
  const species: Species[] = ['monarch', 'morpho', 'peacock', 'swallowtail', 'lemon'];
  const hero = rng.pick(species);
  const left = rng.chance(0.5);
  const fx = W * (left ? rng.range(0.3, 0.4) : rng.range(0.6, 0.7));
  const fy = H * rng.range(0.6, 0.66);
  const fr = W * 0.16;
  coneflower(c, rng, fx + (left ? 1 : -1) * W * 0.3, H * 0.42, fr * 0.55, flowerHue + 8, H * 1.05);
  coneflower(c, rng, fx, fy, fr, flowerHue, H * 1.05);
  butterfly(c, rng, fx, fy - fr * 0.36, W * 0.12, (left ? 1 : -1) * rng.range(0.1, 0.3), hero, 1);
  // companions in flight, wings half closed
  const k = rng.int(2, 4);
  const placed: [number, number][] = [];
  for (let i = 0; i < k; i++) {
    let px = 0;
    let py = 0;
    // keep the companions apart so none overlaps another
    for (let t = 0; t < 12; t++) {
      px = W * (left ? rng.range(0.6, 0.94) : rng.range(0.06, 0.4));
      py = H * rng.range(0.12, 0.42);
      if (placed.every(([qx, qy]) => Math.hypot(px - qx, py - qy) > W * 0.13)) break;
    }
    placed.push([px, py]);
    butterfly(c, rng, px, py, W * rng.range(0.035, 0.06), rng.range(-0.7, 0.7), rng.pick(species), rng.range(0.35, 0.8));
  }
  // light falling in from the sun side
  glow(c, W * sunX, 0, W * 0.7, warm ? [255, 230, 170] : [230, 255, 245], 0.18);
  grain(c, W, H, 0.035, 17);
  vignette(c, W, H, 0.32);
}

export function jellyfish(c: Ctx, W: number, H: number, rng: Rng): void {
  const hue = rng.pick([200, 220, 250, 280]);
  fillSky(c, W, H, [[0, rgba(hslRgb(hue, 60, 22))], [1, rgba(hslRgb(hue + 20, 70, 5))]]);
  lightRays(c, rng, W, H, W * rng.range(0.3, 0.7), -H * 0.2, hslRgb(hue - 20, 80, 70), 10, 0.08);
  sparkles(c, rng, W, H, 220, hslRgb(hue - 30, 80, 75), 0.3, 1.4);
  const n = rng.int(6, 10);
  for (let i = 0; i < n; i++) {
    const x = rng.next() * W;
    const y = rng.range(0.1, 0.75) * H;
    const r = W * rng.range(0.03, 0.075);
    const jh = (hue + rng.range(80, 160)) % 360;
    const col = hslRgb(jh, 90, 65);
    c.save();
    c.globalCompositeOperation = 'lighter';
    glow(c, x, y, r * 3, col, 0.25);
    // tentacles
    c.strokeStyle = rgba(col, 0.5);
    for (let t = 0; t < 10; t++) {
      const tx = x + (t / 9 - 0.5) * r * 1.6;
      c.lineWidth = Math.max(1, r * rng.range(0.02, 0.06));
      c.beginPath();
      c.moveTo(tx, y + r * 0.2);
      const len = r * rng.range(2.5, 5);
      const ph = rng.next() * 6;
      for (let k = 1; k <= 20; k++) {
        const ky = y + r * 0.2 + (k / 20) * len;
        c.lineTo(tx + Math.sin(k * 0.45 + ph) * r * 0.25 * (k / 20), ky);
      }
      c.stroke();
    }
    // bell
    const g = c.createRadialGradient(x, y - r * 0.4, r * 0.1, x, y, r * 1.1);
    g.addColorStop(0, rgba(shade(col, 0.6), 0.9));
    g.addColorStop(0.6, rgba(col, 0.45));
    g.addColorStop(1, rgba(col, 0.1));
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(x - r, y + r * 0.25);
    c.bezierCurveTo(x - r * 1.05, y - r * 1.1, x + r * 1.05, y - r * 1.1, x + r, y + r * 0.25);
    for (let k = 0; k <= 8; k++) c.quadraticCurveTo(x + r - (k + 0.5) * (r / 4), y + r * 0.45, x + r - (k + 1) * (r / 4), y + r * 0.25);
    c.fill();
    c.strokeStyle = rgba(shade(col, 0.5), 0.6);
    c.lineWidth = Math.max(1, r * 0.03);
    for (let k = -2; k <= 2; k++) {
      c.beginPath();
      c.moveTo(x + k * r * 0.3, y + r * 0.2);
      c.quadraticCurveTo(x + k * r * 0.25, y - r * 0.5, x, y - r * 0.75);
      c.stroke();
    }
    c.restore();
  }
  grain(c, W, H, 0.04, 18);
  vignette(c, W, H, 0.45);
}

export function birdFlock(c: Ctx, W: number, H: number, rng: Rng): void {
  const p = rng.pick(SKY_PALETTES);
  const horizon = H * 0.78;
  fillSky(c, W, H, skyStops(p), horizon);
  sun(c, W * rng.range(0.2, 0.8), horizon - H * 0.12, W * 0.04, p.sun, p.halo);
  noiseClouds(c, W, H, rng, { y0: 0.05, y1: 0.55, coverage: -0.2, sx: 2, sy: 10, lit: shade(p.halo, 0.4), shadow: mix(p.far, p.near, 0.2), alpha: 0.75, fromBelow: true });
  mountainRange(c, rng, W, H, { baseY: horizon, amp: H * 0.1, top: rgba(mix(p.far, p.near, 0.3)), rough: 0.5 });
  hill(c, rng, W, H, H * 0.88, H * 0.04, rgba(p.near));
  // murmuration: birds sampled inside a noisy cloud shape
  const n = new Noise2D(rng);
  const cx = rng.range(0.35, 0.65);
  const cy = rng.range(0.3, 0.45);
  const birdCol = rgba(shade(p.near, -0.3), 0.92);
  c.strokeStyle = birdCol;
  c.lineCap = 'round';
  let placed = 0;
  for (let i = 0; i < 40000 && placed < 1300; i++) {
    const u = cx + rng.gauss() * 0.22;
    const v = cy + rng.gauss() * 0.09;
    const d = n.fbm(u * 3, v * 5, 4) + 0.35 - Math.hypot((u - cx) * 1.2, (v - cy) * 2.5);
    if (d < 0.05 || rng.next() > d * 3) continue;
    placed++;
    const s = (W / 1000) * rng.range(1.2, 2.4);
    const x = u * W;
    const y = v * H;
    const flap = rng.range(-0.6, 0.6);
    c.lineWidth = s * 0.45;
    c.beginPath();
    c.moveTo(x - s * 2, y - s * (0.6 + flap));
    c.quadraticCurveTo(x - s, y - s * 0.2, x, y);
    c.quadraticCurveTo(x + s, y - s * 0.2, x + s * 2, y - s * (0.6 + flap));
    c.stroke();
  }
  // a few big birds in front
  for (let i = 0; i < 5; i++) {
    const s = W * rng.range(0.008, 0.016);
    const x = rng.next() * W;
    const y = H * rng.range(0.1, 0.6);
    c.lineWidth = s * 0.25;
    c.beginPath();
    c.moveTo(x - s * 2, y - s * 0.7);
    c.quadraticCurveTo(x - s, y - s * 0.1, x, y);
    c.quadraticCurveTo(x + s, y - s * 0.1, x + s * 2, y - s * 0.7);
    c.stroke();
  }
  grain(c, W, H, 0.04, 19);
  vignette(c, W, H, 0.3);
}

export function whaleDepths(c: Ctx, W: number, H: number, rng: Rng): void {
  const hue = rng.range(190, 215);
  fillSky(c, W, H, [[0, rgba(hslRgb(hue, 70, 55))], [0.4, rgba(hslRgb(hue + 5, 75, 30))], [1, rgba(hslRgb(hue + 15, 80, 8))]]);
  // surface shimmer
  caustics(c, W, H * 0.12, rng, hslRgb(hue, 70, 55), [220, 250, 255], 0.6);
  lightRays(c, rng, W, H, W * rng.range(0.3, 0.7), -H * 0.1, [200, 240, 255], 14, 0.12);
  // whale
  const x = W * rng.range(0.42, 0.58);
  const y = H * rng.range(0.45, 0.6);
  const L = W * rng.range(0.55, 0.7);
  const dir = rng.sign();
  c.save();
  c.translate(x, y);
  c.scale(dir, 1);
  c.rotate(rng.range(-0.12, 0.05));
  const body = new Path2D();
  body.moveTo(L * 0.5, 0);
  body.bezierCurveTo(L * 0.5, -L * 0.12, L * 0.2, -L * 0.14, -L * 0.1, -L * 0.1);
  body.bezierCurveTo(-L * 0.3, -L * 0.07, -L * 0.42, -L * 0.02, -L * 0.48, -L * 0.005);
  body.lineTo(-L * 0.5, L * 0.005);
  body.bezierCurveTo(-L * 0.4, L * 0.03, -L * 0.2, L * 0.1, L * 0.05, L * 0.11);
  body.bezierCurveTo(L * 0.3, L * 0.12, L * 0.5, L * 0.08, L * 0.5, 0);
  const g = c.createLinearGradient(0, -L * 0.14, 0, L * 0.12);
  g.addColorStop(0, rgba(hslRgb(hue, 30, 22)));
  g.addColorStop(0.7, rgba(hslRgb(hue, 25, 14)));
  g.addColorStop(1, rgba(hslRgb(hue, 15, 35)));
  c.fillStyle = g;
  c.fill(body);
  // tail flukes
  c.beginPath();
  c.moveTo(-L * 0.48, 0);
  c.quadraticCurveTo(-L * 0.58, -L * 0.02, -L * 0.66, -L * 0.1);
  c.quadraticCurveTo(-L * 0.6, -L * 0.01, -L * 0.56, 0);
  c.quadraticCurveTo(-L * 0.6, L * 0.01, -L * 0.66, L * 0.09);
  c.quadraticCurveTo(-L * 0.58, L * 0.02, -L * 0.48, 0);
  c.fillStyle = rgba(hslRgb(hue, 25, 16));
  c.fill();
  // long pectoral fin
  c.beginPath();
  c.moveTo(L * 0.22, L * 0.08);
  c.quadraticCurveTo(L * 0.1, L * 0.25, -L * 0.05, L * 0.3);
  c.quadraticCurveTo(L * 0.08, L * 0.2, L * 0.14, L * 0.07);
  c.fillStyle = rgba(hslRgb(hue, 20, 28));
  c.fill();
  // throat grooves and light from above
  c.save();
  c.clip(body);
  c.strokeStyle = 'rgba(200,230,240,0.18)';
  c.lineWidth = L * 0.003;
  for (let k = 0; k < 10; k++) {
    c.beginPath();
    c.moveTo(L * 0.48, L * 0.02 + k * L * 0.008);
    c.quadraticCurveTo(L * 0.3, L * 0.09 + k * L * 0.004, L * 0.05, L * 0.08 + k * L * 0.003);
    c.stroke();
  }
  const top = c.createLinearGradient(0, -L * 0.15, 0, 0);
  top.addColorStop(0, 'rgba(180,230,255,0.35)');
  top.addColorStop(1, 'rgba(180,230,255,0)');
  c.fillStyle = top;
  c.fillRect(-L, -L * 0.2, L * 2, L * 0.2);
  for (let k = 0; k < 30; k++) disc(c, rng.range(-0.3, 0.45) * L, rng.range(-0.08, 0.05) * L, L * rng.range(0.002, 0.006), 'rgba(220,235,240,0.35)');
  c.restore();
  disc(c, L * 0.36, L * 0.02, L * 0.007, '#0a0f14');
  c.restore();
  // fish school
  for (let i = 0; i < 260; i++) {
    const fx = W * (0.15 + rng.gauss() * 0.12 + (dir > 0 ? 0.6 : 0.1));
    const fy = H * (0.25 + rng.gauss() * 0.08);
    const s = W * 0.004;
    c.fillStyle = 'rgba(210,235,245,0.6)';
    c.beginPath();
    c.ellipse(fx, fy, s * 1.6, s * 0.5, 0, 0, Math.PI * 2);
    c.fill();
  }
  sparkles(c, rng, W, H, 160, [200, 235, 255], 0.2, 0.9);
  grain(c, W, H, 0.05, 20);
  vignette(c, W, H, 0.4);
}

function tropicalFishShape(c: Ctx, rng: Rng, x: number, y: number, s: number, flip: number): void {
  const hue = rng.range(0, 360);
  const a = hslRgb(hue, 90, 55);
  const b = hslRgb((hue + 180) % 360, 85, 50);
  c.save();
  c.translate(x, y);
  c.scale(flip, 1);
  const tall = rng.range(0.5, 1.1);
  const body = new Path2D();
  body.moveTo(s, 0);
  body.bezierCurveTo(s * 0.8, -s * tall, -s * 0.5, -s * tall, -s * 0.7, 0);
  body.bezierCurveTo(-s * 0.5, s * tall, s * 0.8, s * tall, s, 0);
  c.fillStyle = rgba(shade(a, -0.1));
  c.beginPath();
  c.moveTo(-s * 0.6, 0);
  c.lineTo(-s * 1.25, -s * 0.55);
  c.quadraticCurveTo(-s * 1.05, 0, -s * 1.25, s * 0.55);
  c.closePath();
  c.fill();
  c.beginPath();
  c.moveTo(s * 0.3, -s * tall * 0.7);
  c.quadraticCurveTo(-s * 0.2, -s * tall * 1.5, -s * 0.6, -s * tall * 0.4);
  c.fill();
  const g = c.createLinearGradient(0, -s, 0, s);
  g.addColorStop(0, rgba(shade(a, 0.2)));
  g.addColorStop(1, rgba(shade(a, -0.25)));
  c.fillStyle = g;
  c.fill(body);
  c.save();
  c.clip(body);
  c.fillStyle = rgba(b, 0.9);
  const stripes = rng.int(2, 4);
  for (let k = 0; k < stripes; k++) {
    const sx = s * (0.5 - k * 0.45);
    c.fillRect(sx, -s * 2, s * 0.16, s * 4);
  }
  c.fillStyle = 'rgba(255,255,255,0.9)';
  c.fillRect(s * 0.55, -s * 2, s * 0.08, s * 4);
  c.restore();
  disc(c, s * 0.62, -s * 0.12, s * 0.09, '#fff');
  disc(c, s * 0.64, -s * 0.12, s * 0.05, '#111');
  c.restore();
}

export function tropicalFish(c: Ctx, W: number, H: number, rng: Rng): void {
  fillSky(c, W, H, [[0, '#3fc3dc'], [0.5, '#1985a8'], [1, '#0b3a5c']]);
  lightRays(c, rng, W, H, W * rng.range(0.3, 0.7), -H * 0.1, [210, 250, 255], 10, 0.12);
  drawReefBed(c, W, H, rng, 0.72);
  const n = rng.int(14, 22);
  for (let i = 0; i < n; i++) tropicalFishShape(c, rng, rng.next() * W, rng.range(0.1, 0.75) * H, W * rng.range(0.02, 0.05), rng.sign());
  sparkles(c, rng, W, H, 120, [220, 250, 255], 0.2, 0.9);
  grain(c, W, H, 0.04, 21);
  vignette(c, W, H, 0.35);
}

/** Reef: sand, rocks, branching corals, sea fans and anemones. Shared with coral-reef. */
export function drawReefBed(c: Ctx, W: number, H: number, rng: Rng, top: number): void {
  const sand = hill(c, rng, W, H, H * (top + 0.12), H * 0.04, vGradient(c, 0, H * top, H, [[0, '#d9c79a'], [1, '#8c7a55']]));
  void sand;
  const s = W / 1000;
  for (let i = 0; i < 26; i++) {
    const x = rng.next() * W;
    const y = H * rng.range(top + 0.05, 1.02);
    const depth = (y / H - top) / (1 - top);
    const size = W * (0.03 + depth * 0.08) * rng.range(0.7, 1.3);
    const kind = rng.int(0, 3);
    const col = hslRgb(rng.pick([0, 15, 30, 280, 320, 50, 190]), 75, rng.range(45, 65));
    if (kind === 0) {
      // branching coral
      c.strokeStyle = rgba(col);
      c.lineCap = 'round';
      const br = (bx: number, by: number, a: number, len: number, w: number, d: number) => {
        const x2 = bx + Math.cos(a) * len;
        const y2 = by + Math.sin(a) * len;
        c.lineWidth = w;
        c.beginPath();
        c.moveTo(bx, by);
        c.lineTo(x2, y2);
        c.stroke();
        if (d > 0) {
          br(x2, y2, a - rng.range(0.2, 0.6), len * 0.75, w * 0.8, d - 1);
          br(x2, y2, a + rng.range(0.2, 0.6), len * 0.75, w * 0.8, d - 1);
        }
      };
      br(x, y, -Math.PI / 2, size * 0.35, size * 0.08, 5);
    } else if (kind === 1) {
      // sea fan
      c.strokeStyle = rgba(col, 0.85);
      c.lineWidth = Math.max(1, s * 1.2);
      for (let k = 0; k < 60; k++) {
        const a = -Math.PI / 2 + rng.range(-1.1, 1.1);
        const r = size * rng.range(0.4, 1);
        c.beginPath();
        c.moveTo(x, y);
        c.quadraticCurveTo(x + Math.cos(a) * r * 0.5 + rng.range(-1, 1) * size * 0.1, y + Math.sin(a) * r * 0.5, x + Math.cos(a) * r, y + Math.sin(a) * r);
        c.stroke();
      }
    } else if (kind === 2) {
      // brain coral dome
      const g = c.createRadialGradient(x - size * 0.2, y - size * 0.3, 0, x, y, size * 0.6);
      g.addColorStop(0, rgba(shade(col, 0.3)));
      g.addColorStop(1, rgba(shade(col, -0.35)));
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(x, y, size * 0.6, size * 0.4, 0, Math.PI, 0);
      c.fill();
      c.strokeStyle = rgba(shade(col, -0.4), 0.5);
      c.lineWidth = Math.max(1, size * 0.02);
      for (let k = 0; k < 8; k++) {
        c.beginPath();
        c.ellipse(x, y, size * 0.6 * (k / 8), size * 0.4 * (k / 8), 0, Math.PI, 0);
        c.stroke();
      }
    } else {
      // anemone
      for (let k = 0; k < 40; k++) {
        const a = -Math.PI / 2 + rng.range(-1.3, 1.3);
        const r = size * rng.range(0.3, 0.55);
        c.strokeStyle = rgba(shade(col, rng.range(-0.1, 0.3)), 0.9);
        c.lineWidth = Math.max(1, size * 0.03);
        c.beginPath();
        c.moveTo(x, y);
        c.quadraticCurveTo(x + Math.cos(a) * r * 0.6 + rng.range(-1, 1) * r * 0.2, y + Math.sin(a) * r * 0.7, x + Math.cos(a) * r, y + Math.sin(a) * r);
        c.stroke();
      }
    }
  }
}
