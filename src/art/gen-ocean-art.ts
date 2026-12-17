import { Rng } from '../core/rng';
import {
  type Ctx, type RGB, SKY_PALETTES, skyStops, fillSky, sun, rgba, shade, mix, vGradient, glow, grain, vignette, Noise2D,
  paintField, noiseClouds, hslRgb, disc, lightRays, sparkles, reflect, polygon, hex,
} from './kit';
import { drawReefBed } from './gen-animals';

// ---------------- Ocean ----------------

export function coralReef(c: Ctx, W: number, H: number, rng: Rng): void {
  const hue = rng.range(180, 200);
  fillSky(c, W, H, [[0, rgba(hslRgb(hue, 75, 60))], [0.55, rgba(hslRgb(hue + 10, 80, 35))], [1, rgba(hslRgb(hue + 20, 80, 18))]]);
  lightRays(c, rng, W, H, W * rng.range(0.3, 0.7), -H * 0.15, [220, 250, 255], 12, 0.13);
  drawReefBed(c, W, H, rng, 0.45);
  // small fish schools
  for (let k = 0; k < 4; k++) {
    const cx = rng.next() * W;
    const cy = H * rng.range(0.15, 0.5);
    const col = hslRgb(rng.pick([50, 30, 200, 0]), 90, 60);
    for (let i = 0; i < 30; i++) {
      const x = cx + rng.gauss() * W * 0.05;
      const y = cy + rng.gauss() * H * 0.03;
      const s = W * 0.005;
      c.fillStyle = rgba(col, 0.9);
      c.beginPath();
      c.ellipse(x, y, s * 1.6, s * 0.7, 0, 0, Math.PI * 2);
      c.fill();
      polygon(c, [[x - s * 1.4, y], [x - s * 2.4, y - s * 0.7], [x - s * 2.4, y + s * 0.7]], rgba(col, 0.9));
    }
  }
  // turtle
  if (rng.chance(0.6)) {
    const tx = W * rng.range(0.2, 0.8);
    const ty = H * rng.range(0.2, 0.4);
    const s = W * 0.06;
    c.fillStyle = '#6d8a4a';
    for (const [fx, fy, a] of [[0.7, -0.6, -0.6], [0.7, 0.6, 0.6], [-0.7, -0.5, -2.4], [-0.7, 0.5, 2.4]]) {
      c.save();
      c.translate(tx + fx * s, ty + fy * s);
      c.rotate(a);
      c.beginPath();
      c.ellipse(0, 0, s * 0.55, s * 0.18, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
    disc(c, tx + s * 1.05, ty, s * 0.28, '#7d9a55');
    const g = c.createRadialGradient(tx - s * 0.2, ty - s * 0.2, 0, tx, ty, s);
    g.addColorStop(0, '#a5894f');
    g.addColorStop(1, '#4c3a22');
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(tx, ty, s, s * 0.75, 0, 0, Math.PI * 2);
    c.fill();
    // shell plates: a central row of hexagonal scutes, a row of plates either side, a rim
    c.save();
    c.beginPath();
    c.ellipse(tx, ty, s * 0.97, s * 0.72, 0, 0, Math.PI * 2);
    c.clip();
    const plate = (px: number, py: number, rx: number, ry: number) => {
      const pts: [number, number][] = [];
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        pts.push([px + Math.cos(a) * rx, py + Math.sin(a) * ry]);
      }
      const pg = c.createRadialGradient(px - rx * 0.3, py - ry * 0.3, 0, px, py, rx * 1.2);
      pg.addColorStop(0, 'rgba(200,170,100,0.55)');
      pg.addColorStop(1, 'rgba(90,64,34,0.1)');
      polygon(c, pts, pg);
      c.beginPath();
      pts.forEach(([qx, qy], i) => (i ? c.lineTo(qx, qy) : c.moveTo(qx, qy)));
      c.closePath();
      c.stroke();
    };
    c.strokeStyle = 'rgba(46,32,16,0.75)';
    c.lineWidth = s * 0.035;
    c.lineJoin = 'round';
    for (const k of [-1, 0, 1]) plate(tx + k * s * 0.5, ty, s * 0.28, s * 0.24);
    for (const side of [-1, 1]) for (const k of [-0.75, -0.25, 0.25, 0.75]) plate(tx + k * s * 0.62, ty + side * s * 0.48, s * 0.22, s * 0.2);
    c.restore();
    c.strokeStyle = 'rgba(46,32,16,0.6)';
    c.lineWidth = s * 0.03;
    c.beginPath();
    c.ellipse(tx, ty, s * 0.9, s * 0.66, 0, 0, Math.PI * 2);
    c.stroke();
  }
  sparkles(c, rng, W, H, 140, [220, 250, 255], 0.2, 1);
  grain(c, W, H, 0.04, 34);
  vignette(c, W, H, 0.35);
}

export function lighthouse(c: Ctx, W: number, H: number, rng: Rng): void {
  const night = rng.chance(0.35);
  const p = night ? null : rng.pick(SKY_PALETTES);
  const horizon = H * 0.66;
  if (p) fillSky(c, W, H, skyStops(p), horizon);
  else fillSky(c, W, H, [[0, '#040814'], [1, '#1c2e52']], horizon);
  if (p) {
    sun(c, W * rng.range(0.15, 0.45), horizon - H * 0.08, W * 0.03, p.sun, p.halo);
    noiseClouds(c, W, H, rng, { y0: 0.02, y1: 0.5, coverage: -0.15, lit: shade(p.halo, 0.4), shadow: mix(p.far, hex(p.sky[1]), 0.4), alpha: 0.85, fromBelow: true });
  } else {
    for (let i = 0; i < 400; i++) disc(c, rng.next() * W, rng.next() * horizon, rng.range(0.3, 1) * (W / 1000), 'rgba(255,255,255,0.8)');
  }
  const water = p ? p.water : ([10, 20, 40] as RGB);
  c.fillStyle = vGradient(c, 0, horizon, H, [[0, rgba(water)], [1, rgba(shade(water, -0.5))]]);
  c.fillRect(0, horizon, W, H - horizon);
  reflect(c, W, H, horizon, water, 0.35, 2);
  // waves
  c.strokeStyle = 'rgba(255,255,255,0.25)';
  c.lineWidth = Math.max(1, W * 0.0015);
  for (let i = 0; i < 80; i++) {
    const y = horizon + Math.pow(rng.next(), 1.5) * (H - horizon);
    const x = rng.next() * W;
    const l = W * 0.02 * (1 + (y - horizon) / (H - horizon) * 3);
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + l / 2, y - l * 0.1, x + l, y);
    c.stroke();
  }
  // cliff
  const lx = W * rng.range(0.62, 0.78);
  const rock = night ? [20, 24, 34] : (p ? shade(p.near, -0.1) : [40, 40, 50]);
  c.fillStyle = vGradient(c, 0, H * 0.55, H, [[0, rgba(shade(rock as RGB, 0.2))], [1, rgba(shade(rock as RGB, -0.4))]]);
  c.beginPath();
  c.moveTo(lx - W * 0.25, H);
  c.lineTo(lx - W * 0.15, H * 0.72);
  c.lineTo(lx - W * 0.06, H * 0.6);
  c.lineTo(lx + W * 0.08, H * 0.58);
  c.lineTo(lx + W * 0.2, H * 0.66);
  c.lineTo(W, H * 0.7);
  c.lineTo(W, H);
  c.fill();
  // lighthouse tower with stripes
  const base = H * 0.59;
  const th = H * 0.36;
  const bw = W * 0.045;
  const tw = W * 0.03;
  const body = new Path2D();
  body.moveTo(lx - bw / 2, base);
  body.lineTo(lx - tw / 2, base - th);
  body.lineTo(lx + tw / 2, base - th);
  body.lineTo(lx + bw / 2, base);
  body.closePath();
  c.fillStyle = '#f4f1ea';
  c.fill(body);
  c.save();
  c.clip(body);
  c.fillStyle = '#c8322c';
  for (let k = 0; k < 4; k++) c.fillRect(lx - bw, base - th + (k * 2 + 1) * (th / 8), bw * 2, th / 8);
  const sg = c.createLinearGradient(lx - bw / 2, 0, lx + bw / 2, 0);
  sg.addColorStop(0, 'rgba(0,0,0,0.25)');
  sg.addColorStop(0.4, 'rgba(255,255,255,0.15)');
  sg.addColorStop(1, 'rgba(0,0,0,0.35)');
  c.fillStyle = sg;
  c.fillRect(lx - bw, base - th, bw * 2, th);
  c.restore();
  c.fillStyle = '#2a2a2e';
  c.fillRect(lx - tw * 0.75, base - th - H * 0.008, tw * 1.5, H * 0.008);
  c.fillStyle = '#ffe9a8';
  c.fillRect(lx - tw * 0.4, base - th - H * 0.045, tw * 0.8, H * 0.037);
  polygon(c, [[lx - tw * 0.6, base - th - H * 0.045], [lx, base - th - H * 0.075], [lx + tw * 0.6, base - th - H * 0.045]], '#2a2a2e');
  // light beam
  c.save();
  c.globalCompositeOperation = 'lighter';
  const ly = base - th - H * 0.027;
  glow(c, lx, ly, W * 0.06, [255, 240, 180], 0.9);
  const dir = -1;
  const g = c.createLinearGradient(lx, ly, lx + dir * W * 0.7, ly);
  g.addColorStop(0, `rgba(255,240,190,${night ? 0.5 : 0.3})`);
  g.addColorStop(1, 'rgba(255,240,190,0)');
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(lx, ly);
  c.lineTo(lx + dir * W * 0.8, ly - H * 0.15);
  c.lineTo(lx + dir * W * 0.8, ly + H * 0.05);
  c.closePath();
  c.fill();
  c.restore();
  // foam at the cliff
  for (let i = 0; i < 120; i++) disc(c, lx - W * 0.2 + rng.next() * W * 0.5, H * rng.range(0.7, 0.8), rng.range(1, 4) * (W / 1000), 'rgba(255,255,255,0.6)');
  grain(c, W, H, 0.045, 35);
  vignette(c, W, H, 0.32);
}

function palm(c: Ctx, rng: Rng, x: number, y: number, h: number, lean: number): void {
  const topX = x + lean * h;
  const topY = y - h;
  c.strokeStyle = '#6b4a2b';
  c.lineCap = 'round';
  const seg = 14;
  for (let i = 0; i < seg; i++) {
    const t0 = i / seg;
    const t1 = (i + 1) / seg;
    const px = (t: number) => x + lean * h * (t * t * 0.7 + t * 0.3);
    const py = (t: number) => y - h * t;
    c.lineWidth = h * (0.045 - t0 * 0.02);
    c.strokeStyle = i % 2 ? '#7a5634' : '#5f4127';
    c.beginPath();
    c.moveTo(px(t0), py(t0));
    c.lineTo(px(t1), py(t1));
    c.stroke();
  }
  for (let f = 0; f < 9; f++) {
    const a = -Math.PI / 2 + (f / 8 - 0.5) * Math.PI * 1.6 + rng.range(-0.1, 0.1);
    const L = h * rng.range(0.4, 0.55);
    const ex = topX + Math.cos(a) * L;
    const ey = topY + Math.sin(a) * L * 0.6 + L * 0.35;
    const mx = topX + Math.cos(a) * L * 0.5;
    const my = topY + Math.sin(a) * L * 0.5 - L * 0.1;
    c.strokeStyle = '#2f6b2a';
    c.lineWidth = h * 0.012;
    c.beginPath();
    c.moveTo(topX, topY);
    c.quadraticCurveTo(mx, my, ex, ey);
    c.stroke();
    for (let k = 1; k < 16; k++) {
      const t = k / 16;
      const bx = (1 - t) * (1 - t) * topX + 2 * (1 - t) * t * mx + t * t * ex;
      const by = (1 - t) * (1 - t) * topY + 2 * (1 - t) * t * my + t * t * ey;
      const ll = L * 0.18 * Math.sin(t * Math.PI);
      c.strokeStyle = k % 2 ? '#3f8a3a' : '#2c6a2a';
      c.lineWidth = h * 0.006;
      for (const s of [-1, 1]) {
        c.beginPath();
        c.moveTo(bx, by);
        c.lineTo(bx + Math.cos(a + s * 1.2) * ll, by + Math.sin(a + s * 1.2) * ll + ll * 0.5);
        c.stroke();
      }
    }
  }
  for (let k = 0; k < 4; k++) disc(c, topX + rng.range(-1, 1) * h * 0.03, topY + h * 0.03, h * 0.022, '#5a3d1e');
}

export function tropicalBeach(c: Ctx, W: number, H: number, rng: Rng): void {
  fillSky(c, W, H, [[0, '#2f8fe0'], [0.6, '#8fd0f5'], [1, '#e8f7ff']], H * 0.5);
  noiseClouds(c, W, H, rng, { y0: 0.02, y1: 0.42, coverage: -0.05, lit: [255, 255, 255], shadow: [160, 190, 225] });
  const horizon = H * 0.5;
  // turquoise bands
  c.fillStyle = vGradient(c, 0, horizon, H * 0.78, [[0, '#0d5fa0'], [0.4, '#1a9cc0'], [0.75, '#3fd0d0'], [1, '#9cf0e0']]);
  c.fillRect(0, horizon, W, H * 0.3);
  const n = new Noise2D(rng);
  paintField(c, W, H, (u, v) => {
    const t = n.noise(u * 30, v * 60 + n.noise(u * 5, v * 5));
    return [255, 255, 255, Math.max(0, t - 0.55) * 0.7];
  }, 1100, { x: 0, y: horizon, w: W, h: H * 0.3 });
  // island in the distance
  c.fillStyle = '#2d6b4a';
  c.beginPath();
  const ix = W * rng.range(0.15, 0.4);
  c.ellipse(ix, horizon, W * 0.08, H * 0.025, 0, Math.PI, 0);
  c.fill();
  // sand
  const sandTop = H * 0.76;
  c.beginPath();
  c.moveTo(0, H);
  c.lineTo(0, sandTop + H * 0.04);
  for (let i = 0; i <= 50; i++) c.lineTo((i / 50) * W, sandTop + Math.sin(i * 0.3 + rng.next() * 0.3) * H * 0.012 + (i / 50) * H * 0.02);
  c.lineTo(W, H);
  c.closePath();
  c.fillStyle = vGradient(c, 0, sandTop, H, [[0, '#f4e3b8'], [1, '#d9bd84']]);
  c.fill();
  // foam line
  c.strokeStyle = 'rgba(255,255,255,0.85)';
  c.lineWidth = H * 0.006;
  c.beginPath();
  for (let i = 0; i <= 80; i++) {
    const x = (i / 80) * W;
    const y = sandTop + Math.sin(i * 0.5) * H * 0.006 + (i / 80) * H * 0.02 - H * 0.004;
    if (i) c.lineTo(x, y);
    else c.moveTo(x, y);
  }
  c.stroke();
  // shells & footprints
  for (let i = 0; i < 40; i++) disc(c, rng.next() * W, H * rng.range(0.82, 1), W * rng.range(0.002, 0.005), rgba(hslRgb(rng.range(10, 40), 40, rng.range(70, 90))));
  palm(c, rng, W * rng.range(0.72, 0.85), H * 1.02, H * 0.85, -0.35);
  palm(c, rng, W * rng.range(0.88, 0.98), H * 1.02, H * 0.7, -0.2);
  if (rng.chance(0.5)) palm(c, rng, W * rng.range(0.02, 0.12), H * 1.02, H * 0.6, 0.25);
  grain(c, W, H, 0.035, 36);
  vignette(c, W, H, 0.2);
}

export function oceanWaves(c: Ctx, W: number, H: number, rng: Rng): void {
  const p = rng.pick(SKY_PALETTES);
  const horizon = H * 0.42;
  fillSky(c, W, H, skyStops(p), horizon);
  sun(c, W * rng.range(0.2, 0.8), horizon - H * 0.1, W * 0.03, p.sun, p.halo);
  noiseClouds(c, W, H, rng, { y0: 0.02, y1: 0.38, coverage: -0.1, lit: shade(p.halo, 0.4), shadow: mix(p.far, hex(p.sky[1]), 0.4), alpha: 0.85, fromBelow: true });
  const deep = mix(p.water, [10, 60, 90], 0.5);
  c.fillStyle = vGradient(c, 0, horizon, H, [[0, rgba(shade(deep, 0.1))], [1, rgba(shade(deep, -0.3))]]);
  c.fillRect(0, horizon, W, H - horizon);
  // rows of waves from far to near
  for (let r = 0; r < 16; r++) {
    const t = r / 15;
    const y = horizon + Math.pow(t, 1.8) * (H - horizon) * 1.05;
    const amp = H * (0.004 + t * t * 0.08);
    const k = rng.range(3, 6) / (0.4 + t);
    const ph = rng.next() * 6;
    const water = mix(deep, [40, 160, 180], 0.2 + t * 0.4);
    c.beginPath();
    c.moveTo(0, H);
    const pts: number[] = [];
    for (let i = 0; i <= 200; i++) {
      const u = i / 200;
      const wv = Math.sin(u * k * Math.PI + ph);
      const crest = y - amp * Math.pow((wv + 1) / 2, 2.2);
      pts.push(crest);
      c.lineTo(u * W, crest);
    }
    c.lineTo(W, H);
    c.closePath();
    c.fillStyle = vGradient(c, 0, y - amp, y + amp * 3, [[0, rgba(shade(water, 0.25))], [0.4, rgba(water)], [1, rgba(shade(water, -0.35))]]);
    c.fill();
    // foam on crests
    c.strokeStyle = `rgba(255,255,255,${0.25 + t * 0.55})`;
    c.lineWidth = Math.max(1, amp * 0.12);
    c.beginPath();
    let started = false;
    for (let i = 0; i <= 200; i++) {
      const u = i / 200;
      const wv = Math.sin(u * k * Math.PI + ph);
      if (wv > 0.6) {
        if (!started) {
          c.moveTo(u * W, pts[i]);
          started = true;
        } else c.lineTo(u * W, pts[i]);
      } else started = false;
    }
    c.stroke();
    // spray
    if (t > 0.5) for (let i = 0; i < 40 * t; i++) disc(c, rng.next() * W, y - amp * rng.range(0.6, 1.2), rng.range(0.5, 2.5) * (W / 1000) * t, 'rgba(255,255,255,0.6)');
  }
  glow(c, W / 2, horizon, W * 0.5, p.halo, 0.15);
  grain(c, W, H, 0.04, 37);
  vignette(c, W, H, 0.3);
}

// ---------------- Art ----------------

const ART_PALETTES: RGB[][] = [
  ['#264653', '#2a9d8f', '#e9c46a', '#f4a261', '#e76f51'].map(hex),
  ['#03045e', '#0077b6', '#00b4d8', '#90e0ef', '#caf0f8'].map(hex),
  ['#590d22', '#a4133c', '#ff4d6d', '#ff8fa3', '#ffccd5'].map(hex),
  ['#10002b', '#3c096c', '#7b2cbf', '#c77dff', '#e0aaff'].map(hex),
  ['#283618', '#606c38', '#fefae0', '#dda15e', '#bc6c25'].map(hex),
  ['#001219', '#005f73', '#0a9396', '#ee9b00', '#ae2012'].map(hex),
  ['#ffbe0b', '#fb5607', '#ff006e', '#8338ec', '#3a86ff'].map(hex),
  ['#2b2d42', '#8d99ae', '#edf2f4', '#ef233c', '#d90429'].map(hex),
];

export function mandala(c: Ctx, W: number, H: number, rng: Rng): void {
  const pal = rng.pick(ART_PALETTES);
  const bg = shade(pal[0], -0.5);
  const g = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.7);
  g.addColorStop(0, rgba(shade(pal[0], -0.1)));
  g.addColorStop(1, rgba(bg));
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  // corner ornaments
  for (const [x, y] of [[0, 0], [W, 0], [0, H], [W, H]]) {
    for (let k = 6; k > 0; k--) disc(c, x, y, H * 0.05 * k, rgba(pal[k % pal.length], 0.25));
  }
  const cx = W / 2;
  const cy = H / 2;
  const R = H * 0.48;
  const rings = rng.int(7, 10);
  for (let r = rings; r >= 1; r--) {
    const rad = (R * r) / rings;
    const petals = 6 + r * rng.pick([2, 3, 4]);
    const col = pal[r % pal.length];
    const col2 = pal[(r + 2) % pal.length];
    const style = rng.int(0, 2);
    for (let i = 0; i < petals; i++) {
      const a = (i / petals) * Math.PI * 2 + (r % 2) * (Math.PI / petals);
      c.save();
      c.translate(cx, cy);
      c.rotate(a);
      const len = (R / rings) * 1.25;
      const w = ((Math.PI * 2 * rad) / petals) * 0.55;
      const grd = c.createLinearGradient(rad - len, 0, rad, 0);
      grd.addColorStop(0, rgba(shade(col, -0.25)));
      grd.addColorStop(1, rgba(shade(col, 0.25)));
      c.fillStyle = grd;
      c.beginPath();
      if (style === 0) {
        c.moveTo(rad - len, 0);
        c.quadraticCurveTo(rad - len * 0.4, -w, rad, 0);
        c.quadraticCurveTo(rad - len * 0.4, w, rad - len, 0);
      } else if (style === 1) {
        c.ellipse(rad - len * 0.45, 0, len * 0.5, w * 0.55, 0, 0, Math.PI * 2);
      } else {
        c.moveTo(rad - len, -w * 0.4);
        c.lineTo(rad, 0);
        c.lineTo(rad - len, w * 0.4);
        c.lineTo(rad - len * 0.7, 0);
      }
      c.fill();
      c.strokeStyle = rgba(shade(col2, 0.3), 0.8);
      c.lineWidth = Math.max(1, H * 0.0015);
      c.stroke();
      disc(c, rad - len * 0.45, 0, w * 0.12, rgba(col2));
      c.restore();
    }
    c.strokeStyle = rgba(shade(col2, 0.4), 0.6);
    c.lineWidth = Math.max(1, H * 0.002);
    c.beginPath();
    c.arc(cx, cy, Math.max(0.5, rad - (R / rings) * 1.1), 0, Math.PI * 2);
    c.stroke();
  }
  glow(c, cx, cy, R * 0.25, shade(pal[3], 0.5), 0.8);
  disc(c, cx, cy, R * 0.05, rgba(shade(pal[4], 0.4)));
  grain(c, W, H, 0.05, 38);
  vignette(c, W, H, 0.35);
}

/** Voronoi cells by half-plane clipping – crisp at any resolution. */
function voronoiCells(rng: Rng, W: number, H: number, n: number): { x: number; y: number; poly: [number, number][] }[] {
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) pts.push([rng.next() * W, rng.next() * H]);
  const cells = [];
  for (let i = 0; i < n; i++) {
    let poly: [number, number][] = [[0, 0], [W, 0], [W, H], [0, H]];
    const [px, py] = pts[i];
    // only nearby points matter
    const near = pts.map((q, j) => [j, (q[0] - px) ** 2 + (q[1] - py) ** 2] as [number, number]).filter(([j]) => j !== i).sort((a, b) => a[1] - b[1]).slice(0, 24);
    for (const [j] of near) {
      const [qx, qy] = pts[j];
      const mx = (px + qx) / 2;
      const my = (py + qy) / 2;
      const nx = qx - px;
      const ny = qy - py;
      const out: [number, number][] = [];
      for (let k = 0; k < poly.length; k++) {
        const a = poly[k];
        const b = poly[(k + 1) % poly.length];
        const da = (a[0] - mx) * nx + (a[1] - my) * ny;
        const db = (b[0] - mx) * nx + (b[1] - my) * ny;
        if (da <= 0) out.push(a);
        if (da * db < 0) {
          const t = da / (da - db);
          out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        }
      }
      poly = out;
      if (poly.length < 3) break;
    }
    cells.push({ x: px, y: py, poly });
  }
  return cells;
}

export function stainedGlass(c: Ctx, W: number, H: number, rng: Rng): void {
  const pal = rng.pick(ART_PALETTES.slice(0, 7));
  const cells = voronoiCells(rng, W, H, rng.int(110, 170));
  const n = new Noise2D(rng);
  // a large motif (sun / flower) influences colours
  const cx = W * rng.range(0.3, 0.7);
  const cy = H * rng.range(0.3, 0.6);
  for (const cell of cells) {
    if (cell.poly.length < 3) continue;
    const d = Math.hypot(cell.x - cx, cell.y - cy) / W;
    const idx = Math.min(pal.length - 1, Math.floor((d * 4 + n.noise(cell.x / W * 3, cell.y / H * 3) * 1.2 + 5) % pal.length));
    const col = shade(pal[(idx + (rng.chance(0.25) ? rng.int(1, 4) : 0)) % pal.length], rng.range(-0.12, 0.12));
    const g = c.createRadialGradient(cell.x - W * 0.01, cell.y - W * 0.01, 0, cell.x, cell.y, W * 0.08);
    g.addColorStop(0, rgba(shade(col, 0.45)));
    g.addColorStop(1, rgba(shade(col, -0.2)));
    polygon(c, cell.poly, g);
  }
  // lead lines
  c.strokeStyle = '#1b1b1f';
  c.lineJoin = 'round';
  c.lineWidth = Math.max(2, W * 0.0045);
  for (const cell of cells) {
    if (cell.poly.length < 3) continue;
    c.beginPath();
    cell.poly.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.stroke();
  }
  c.strokeStyle = 'rgba(255,255,255,0.18)';
  c.lineWidth = Math.max(1, W * 0.0012);
  for (const cell of cells) {
    if (cell.poly.length < 3) continue;
    c.beginPath();
    cell.poly.forEach(([x, y], i) => (i ? c.lineTo(x + W * 0.0015, y + W * 0.0015) : c.moveTo(x + W * 0.0015, y + W * 0.0015)));
    c.closePath();
    c.stroke();
  }
  c.save();
  c.globalCompositeOperation = 'lighter';
  glow(c, cx, cy, W * 0.35, [255, 240, 200], 0.25);
  c.restore();
  grain(c, W, H, 0.06, 39);
  vignette(c, W, H, 0.3);
}

export function lowPoly(c: Ctx, W: number, H: number, rng: Rng): void {
  const p = rng.pick(SKY_PALETTES);
  const n = new Noise2D(rng);
  const sunX = rng.range(0.25, 0.75);
  const scene = (u: number, v: number): RGB => {
    const horizon = 0.55 + n.fbm(u * 2, 0, 3) * 0.12;
    if (v < horizon) {
      const t = v / horizon;
      const idx = t * (p.sky.length - 1);
      const i = Math.min(p.sky.length - 2, Math.floor(idx));
      let col = mix(hex(p.sky[i]), hex(p.sky[i + 1]), idx - i);
      const d = Math.hypot(u - sunX, (v - horizon * 0.75) * 0.7);
      if (d < 0.07) col = mix(col, p.sun, 0.9);
      else col = mix(col, p.halo, Math.max(0, 0.35 - d) * 1.2);
      return col;
    }
    const m = 0.55 + n.fbm(u * 3, 1, 4) * 0.25;
    const t = (v - horizon) / (1 - horizon);
    return v < m + 0.1 ? mix(p.far, p.near, t) : mix(p.near, shade(p.near, -0.4), t);
  };
  const cols = 34;
  const rows = 24;
  const pts: [number, number][][] = [];
  for (let j = 0; j <= rows; j++) {
    pts.push([]);
    for (let i = 0; i <= cols; i++) {
      const jx = i === 0 || i === cols ? 0 : rng.range(-0.4, 0.4);
      const jy = j === 0 || j === rows ? 0 : rng.range(-0.4, 0.4);
      pts[j].push([((i + jx) / cols) * W, ((j + jy) / rows) * H]);
    }
  }
  c.lineJoin = 'round';
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = pts[j][i];
      const b = pts[j][i + 1];
      const d = pts[j + 1][i];
      const e = pts[j + 1][i + 1];
      const tris: [number, number][][] = (i + j) % 2 ? [[a, b, e], [a, e, d]] : [[a, b, d], [b, e, d]];
      for (const t of tris) {
        const mx = (t[0][0] + t[1][0] + t[2][0]) / 3;
        const my = (t[0][1] + t[1][1] + t[2][1]) / 3;
        const col = shade(scene(mx / W, my / H), rng.range(-0.07, 0.07));
        polygon(c, t, rgba(col));
        c.strokeStyle = rgba(col);
        c.lineWidth = 1;
        c.stroke();
      }
    }
  }
  grain(c, W, H, 0.03, 40);
  vignette(c, W, H, 0.25);
}

/** Natural stone looks: a softly clouded base, a second tone in drifting patches, and veins. */
const MARBLES: { base: RGB; cloud: RGB; vein: RGB; fine: RGB }[] = [
  { base: [238, 236, 231], cloud: [214, 212, 210], vein: [96, 98, 106], fine: [150, 150, 156] }, // Carrara
  { base: [34, 34, 38], cloud: [52, 50, 54], vein: [222, 184, 104], fine: [180, 176, 170] }, // Nero Marquina with gold
  { base: [26, 84, 66], cloud: [44, 122, 92], vein: [208, 236, 218], fine: [16, 52, 42] }, // verde
  { base: [236, 214, 206], cloud: [220, 182, 172], vein: [150, 96, 92], fine: [246, 236, 230] }, // rosa
  { base: [30, 52, 112], cloud: [46, 76, 150], vein: [232, 202, 120], fine: [170, 190, 230] }, // lapis
  { base: [242, 232, 214], cloud: [226, 206, 172], vein: [176, 132, 82], fine: [204, 186, 160] }, // travertine/cream
];

export function marbleSwirl(c: Ctx, W: number, H: number, rng: Rng): void {
  const m = rng.pick(MARBLES);
  const n = new Noise2D(rng);
  const angle = rng.range(-0.9, 0.9);
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const freq = rng.range(0.7, 1.1);
  const ar = W / H;
  paintField(c, W, H, (u, v) => {
    const x = u * ar * 2.2;
    const y = v * 2.2;
    // domain warp gives the folded, flowing look of real marble
    const q1 = n.fbm(x, y, 3);
    const q2 = n.fbm(x + 5.2, y + 1.3, 3);
    const wx = x + q1 * 1.6;
    const wy = y + q2 * 1.6;
    const cloud = n.fbm(wx * 0.8 + 11, wy * 0.8, 4) * 0.5 + 0.5;
    let col = mix(m.base, m.cloud, Math.min(1, Math.max(0, (cloud - 0.3) * 2.2)));
    // soft wisps drifting with the stone's grain
    col = mix(col, m.fine, Math.pow(Math.max(0, n.fbm(wx * 1.6 + 3, wy * 1.6, 3)), 2) * 0.5);
    // main veins: a few long lines following the warped grain, with varying width
    const along = (wx * ca + wy * sa) * freq + n.fbm(wx * 0.9, wy * 0.9, 5) * 0.9;
    const width = 14 + 22 * (n.noise(wx * 0.7 + 9, wy * 0.7) * 0.5 + 0.5);
    const main = Math.pow(1 - Math.abs(Math.sin(along * Math.PI)), width);
    // finer secondary veins branching across
    const fineT = (wx * sa - wy * ca) * freq * 1.7 + n.fbm(wx * 1.5 + 7, wy * 1.5, 4) * 1.5;
    const fine = Math.pow(1 - Math.abs(Math.sin(fineT * Math.PI)), 45) * 0.5;
    col = mix(col, m.fine, fine);
    col = mix(col, m.vein, main * 0.95);
    // micro mottling
    const speck = n.noise(x * 40, y * 40) * 6;
    return [col[0] + speck, col[1] + speck, col[2] + speck, 1];
  }, 1600);
  // a soft polished sheen
  const g = c.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, 'rgba(255,255,255,0.10)');
  g.addColorStop(0.45, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.08)');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  grain(c, W, H, 0.025, 41);
}

export function bauhaus(c: Ctx, W: number, H: number, rng: Rng): void {
  const pal = rng.pick(ART_PALETTES);
  const bgc = rng.chance(0.5) ? ([242, 234, 218] as RGB) : shade(pal[0], -0.6);
  c.fillStyle = rgba(bgc);
  c.fillRect(0, 0, W, H);
  const cols = rng.pick([6, 8, 9]);
  const cell = W / cols;
  const rows = Math.ceil(H / cell);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = i * cell;
      const y = j * cell;
      const a = pal[rng.int(0, pal.length - 1)];
      const b = pal[rng.int(0, pal.length - 1)];
      c.fillStyle = rgba(a);
      c.fillRect(x, y, cell + 1, cell + 1);
      const kind = rng.int(0, 5);
      c.fillStyle = rgba(b);
      c.save();
      c.translate(x + cell / 2, y + cell / 2);
      c.rotate((rng.int(0, 3) * Math.PI) / 2);
      c.translate(-cell / 2, -cell / 2);
      c.beginPath();
      if (kind === 0) c.arc(0, 0, cell, 0, Math.PI / 2);
      else if (kind === 1) c.arc(cell / 2, cell / 2, cell * 0.38, 0, Math.PI * 2);
      else if (kind === 2) {
        c.moveTo(0, 0);
        c.lineTo(cell, 0);
        c.lineTo(0, cell);
      } else if (kind === 3) c.arc(cell / 2, cell, cell / 2, Math.PI, 0);
      else if (kind === 4) {
        c.rect(0, 0, cell / 2, cell);
      } else {
        c.arc(cell / 2, cell / 2, cell * 0.42, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = rgba(a);
        c.beginPath();
        c.arc(cell / 2, cell / 2, cell * 0.2, 0, Math.PI * 2);
      }
      c.fill();
      // texture lines
      if (rng.chance(0.25)) {
        c.strokeStyle = rgba(shade(b, 0.4), 0.6);
        c.lineWidth = Math.max(1, cell * 0.02);
        for (let k = 1; k < 6; k++) {
          c.beginPath();
          c.moveTo(0, (k * cell) / 6);
          c.lineTo(cell, (k * cell) / 6);
          c.stroke();
        }
      }
      c.restore();
    }
  }
  grain(c, W, H, 0.08, 42);
  vignette(c, W, H, 0.15);
}
