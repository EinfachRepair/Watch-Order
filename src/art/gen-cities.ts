import { Rng } from '../core/rng';
import {
  type Ctx, type RGB, SKY_PALETTES, skyStops, fillSky, sun, rgba, shade, mix, vGradient, glow, grain, vignette,
  noiseClouds, hslRgb, disc, reflect, stars, mountainRange, leafyTree,
} from './kit';

interface SkylineOpts {
  baseY: number;
  minH: number;
  maxH: number;
  color: RGB;
  windowColor: RGB | null;
  lit: number; // share of lit windows
  rng: Rng;
  density?: number;
  neon?: boolean;
}

function skyline(c: Ctx, W: number, H: number, o: SkylineOpts): void {
  const { rng } = o;
  let x = -W * 0.02;
  const s = W / 1000;
  while (x < W) {
    const bw = W * rng.range(0.025, 0.07) * (o.density ?? 1);
    const bh = H * rng.range(o.minH, o.maxH) * (rng.chance(0.12) ? 1.5 : 1);
    const top = o.baseY - bh;
    const col = shade(o.color, rng.range(-0.08, 0.08));
    c.fillStyle = vGradient(c, 0, top, o.baseY, [[0, rgba(shade(col, 0.08))], [1, rgba(shade(col, -0.15))]]);
    const style = rng.int(0, 3);
    c.beginPath();
    c.moveTo(x, o.baseY);
    c.lineTo(x, top);
    if (style === 1) {
      c.lineTo(x + bw * 0.5, top - bh * 0.08);
      c.lineTo(x + bw, top);
    } else if (style === 2) {
      c.lineTo(x + bw * 0.2, top);
      c.lineTo(x + bw * 0.2, top - bh * 0.05);
      c.lineTo(x + bw * 0.8, top - bh * 0.05);
      c.lineTo(x + bw * 0.8, top);
      c.lineTo(x + bw, top);
    } else c.lineTo(x + bw, top);
    c.lineTo(x + bw, o.baseY);
    c.fill();
    if (style === 3 || rng.chance(0.2)) {
      // antenna with red light
      c.fillStyle = rgba(col);
      c.fillRect(x + bw * 0.48, top - bh * 0.15, Math.max(1, s * 1.2), bh * 0.15);
      if (o.windowColor) glow(c, x + bw * 0.5, top - bh * 0.15, s * 6, [255, 60, 60], 0.8);
    }
    if (o.windowColor) {
      const ww = Math.max(1, bw / rng.int(6, 10));
      const wh = ww * 0.8;
      const cols = Math.floor(bw / (ww * 1.6));
      const rows = Math.floor(bh / (wh * 1.8));
      const ox = x + (bw - cols * ww * 1.6) / 2 + ww * 0.3;
      for (let r = 1; r < rows; r++) {
        for (let k = 0; k < cols; k++) {
          if (!rng.chance(o.lit)) continue;
          const wc = shade(o.windowColor, rng.range(-0.25, 0.2));
          c.fillStyle = rgba(wc, rng.range(0.6, 1));
          c.fillRect(ox + k * ww * 1.6, top + r * wh * 1.8, ww, wh);
        }
      }
    }
    if (o.neon && rng.chance(0.35)) {
      const nc = hslRgb(rng.pick([300, 320, 190, 170, 50, 0]), 100, 60);
      const nx = x + bw * rng.range(0.1, 0.5);
      const ny = top + bh * rng.range(0.15, 0.6);
      const nw = bw * rng.range(0.3, 0.6);
      const nh = bh * rng.range(0.05, 0.12);
      c.save();
      c.globalCompositeOperation = 'lighter';
      glow(c, nx + nw / 2, ny + nh / 2, Math.max(nw, nh) * 1.4, nc, 0.6);
      c.restore();
      c.fillStyle = rgba(shade(nc, 0.4));
      c.fillRect(nx, ny, nw, nh);
    }
    x += bw + W * rng.range(0, 0.006);
  }
}

export function nightSkyline(c: Ctx, W: number, H: number, rng: Rng): void {
  const horizon = H * 0.68;
  fillSky(c, W, H, [[0, '#050a1e'], [0.6, '#16264d'], [1, '#3b3f6e']], horizon);
  stars(c, rng, W, H, 500, 0.5);
  const mx = W * rng.range(0.15, 0.85);
  const my = H * rng.range(0.12, 0.25);
  glow(c, mx, my, W * 0.15, [180, 190, 255], 0.35);
  disc(c, mx, my, W * 0.035, '#f6f2df');
  disc(c, mx + W * 0.012, my - W * 0.005, W * 0.006, 'rgba(180,170,140,0.35)');
  disc(c, mx - W * 0.01, my + W * 0.01, W * 0.004, 'rgba(180,170,140,0.35)');
  noiseClouds(c, W, H, rng, { y0: 0.05, y1: 0.45, coverage: -0.35, lit: [120, 130, 180], shadow: [30, 40, 80], alpha: 0.5 });
  skyline(c, W, H, { baseY: horizon - H * 0.005, minH: 0.12, maxH: 0.32, color: [40, 50, 90], windowColor: [255, 220, 150], lit: 0.15, rng, density: 0.8 });
  skyline(c, W, H, { baseY: horizon, minH: 0.08, maxH: 0.28, color: [18, 22, 45], windowColor: [255, 210, 130], lit: 0.32, rng });
  glow(c, W / 2, horizon, W * 0.7, [255, 170, 90], 0.12);
  reflect(c, W, H, horizon, [8, 14, 34], 0.25, 1.2);
  grain(c, W, H, 0.05, 22);
  vignette(c, W, H, 0.35);
}

export function neonCity(c: Ctx, W: number, H: number, rng: Rng): void {
  const horizon = H * 0.72;
  const hue = rng.pick([270, 290, 310, 200]);
  fillSky(c, W, H, [[0, rgba(hslRgb(hue, 60, 6))], [0.6, rgba(hslRgb(hue, 70, 22))], [1, rgba(hslRgb(hue + 30, 80, 50))]], horizon);
  noiseClouds(c, W, H, rng, { y0: 0.0, y1: 0.5, coverage: -0.1, lit: hslRgb(hue + 30, 80, 55), shadow: hslRgb(hue, 60, 15), alpha: 0.6, fromBelow: true });
  skyline(c, W, H, { baseY: horizon - H * 0.02, minH: 0.2, maxH: 0.5, color: hslRgb(hue, 35, 18), windowColor: hslRgb(hue + 160, 80, 70), lit: 0.2, rng, density: 0.7 });
  skyline(c, W, H, { baseY: horizon, minH: 0.1, maxH: 0.4, color: hslRgb(hue, 30, 9), windowColor: [255, 200, 120], lit: 0.25, rng, neon: true });
  // wet street
  c.fillStyle = vGradient(c, 0, horizon, H, [[0, rgba(hslRgb(hue, 40, 12))], [1, rgba(hslRgb(hue, 50, 4))]]);
  c.fillRect(0, horizon, W, H - horizon);
  reflect(c, W, H, horizon, hslRgb(hue, 50, 6), 0.35, 3);
  // rain
  c.strokeStyle = 'rgba(200,220,255,0.18)';
  c.lineWidth = Math.max(1, W / 1500);
  for (let i = 0; i < 900; i++) {
    const x = rng.next() * W;
    const y = rng.next() * H;
    const l = H * rng.range(0.01, 0.03);
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x - l * 0.15, y + l);
    c.stroke();
  }
  grain(c, W, H, 0.06, 23);
  vignette(c, W, H, 0.4);
}

export function harborTown(c: Ctx, W: number, H: number, rng: Rng): void {
  fillSky(c, W, H, [[0, '#3f86d6'], [0.6, '#9fcdf2'], [1, '#e8f3fb']], H * 0.5);
  noiseClouds(c, W, H, rng, { y0: 0.0, y1: 0.3, coverage: -0.15, lit: [255, 255, 255], shadow: [170, 190, 220] });
  mountainRange(c, rng, W, H, { baseY: H * 0.42, amp: H * 0.12, top: '#7d9a8a', bottom: '#4f6f5a', light: 0.8, rough: 0.5 });
  const water = H * 0.72;
  // hillside houses in rows (back to front) following the slope of the hill; farther rows
  // sit in a light haze, trees and the odd tower break up the rows
  const colors = [[230, 90, 70], [245, 190, 70], [90, 160, 200], [240, 235, 220], [120, 190, 140], [220, 130, 170], [250, 150, 80]] as RGB[];
  const hazeCol: RGB = [190, 215, 235];
  const rows = 7;
  const ph = rng.range(0, 6.28);
  const towerRow = rng.int(1, 3);
  let towerDone = false;
  for (let row = 0; row < rows; row++) {
    const haze = (1 - row / (rows - 1)) * 0.35;
    const baseY = H * (0.42 + row * 0.045);
    const hh0 = H * (0.05 + row * 0.006);
    const slope = (x: number) => Math.sin((x / W) * Math.PI * 1.6 + ph + row * 0.5) * H * 0.018 * (1 - row / rows);
    let x = -W * 0.02 + rng.range(0, 0.03) * W;
    while (x < W) {
      const w = W * rng.range(0.032, 0.06);
      const y = baseY + slope(x + w / 2);
      if (rng.chance(0.08)) {
        // a tree in a garden between houses
        leafyTree(c, rng, x + w / 2, y + H * 0.01, hh0 * 1.6, mix([70, 130, 80], hazeCol, haze), rgba(mix([90, 70, 50], hazeCol, haze)), 0.15);
        x += w * 0.8;
        continue;
      }
      const hh = hh0 * rng.range(0.85, 1.3);
      const col = mix(shade(rng.pick(colors), rng.range(-0.1, 0.05)), hazeCol, haze);
      c.fillStyle = rgba(col);
      c.fillRect(x, y - hh, w, hh + H * 0.05);
      if (!towerDone && row === towerRow && x > W * 0.35) {
        // church tower
        towerDone = true;
        const tw = w * 0.55;
        const tx = x + (w - tw) / 2;
        const th = hh * 2.6;
        c.fillStyle = rgba(mix([236, 226, 205], hazeCol, haze));
        c.fillRect(tx, y - th, tw, th);
        c.fillStyle = rgba(mix([80, 120, 110], hazeCol, haze));
        c.beginPath();
        c.moveTo(tx - tw * 0.1, y - th);
        c.lineTo(tx + tw / 2, y - th - tw * 1.6);
        c.lineTo(tx + tw * 1.1, y - th);
        c.fill();
        c.fillStyle = 'rgba(40,50,70,0.6)';
        c.beginPath();
        c.arc(tx + tw / 2, y - th * 0.78, tw * 0.18, 0, Math.PI * 2);
        c.fill();
      }
      // roof
      c.fillStyle = rgba(mix(rng.pick<RGB>([[170, 70, 50], [120, 60, 50], [90, 90, 100], [190, 95, 60]]), hazeCol, haze));
      c.beginPath();
      c.moveTo(x - w * 0.05, y - hh);
      c.lineTo(x + w / 2, y - hh - w * rng.range(0.28, 0.42));
      c.lineTo(x + w * 1.05, y - hh);
      c.fill();
      // shade side
      c.fillStyle = 'rgba(0,0,0,0.12)';
      c.fillRect(x + w * 0.75, y - hh, w * 0.25, hh + H * 0.05);
      // windows (two floors on taller houses)
      const floors = hh > hh0 * 1.1 ? 2 : 1;
      const ww = w * 0.14;
      for (let f = 0; f < floors; f++) {
        const wy = y - hh * (0.75 - f * 0.38);
        c.fillStyle = 'rgba(40,50,70,0.72)';
        for (let k = 0; k < 3; k++) c.fillRect(x + w * 0.12 + k * w * 0.28, wy, ww, hh * 0.2);
        c.fillStyle = 'rgba(255,255,255,0.75)';
        for (let k = 0; k < 3; k++) c.fillRect(x + w * 0.12 + k * w * 0.28, wy, ww, hh * 0.025);
      }
      x += w + W * 0.002;
    }
  }
  // quay
  c.fillStyle = '#b9a98c';
  c.fillRect(0, water - H * 0.03, W, H * 0.03);
  c.fillStyle = vGradient(c, 0, water, H, [[0, '#2a7fb0'], [1, '#0d3f66']]);
  c.fillRect(0, water, W, H - water);
  reflect(c, W, H, water, [20, 80, 120], 0.42, 1.1);
  // boats
  for (let i = 0; i < 6; i++) {
    const bx = W * rng.range(0.05, 0.95);
    const by = water + H * rng.range(0.05, 0.22);
    const bl = W * rng.range(0.06, 0.1);
    const col = rng.pick(colors);
    c.fillStyle = rgba(col);
    c.beginPath();
    c.moveTo(bx - bl / 2, by);
    c.lineTo(bx + bl / 2, by);
    c.lineTo(bx + bl * 0.4, by + bl * 0.14);
    c.lineTo(bx - bl * 0.4, by + bl * 0.14);
    c.fill();
    c.fillStyle = '#f4f4f4';
    c.fillRect(bx - bl * 0.15, by - bl * 0.14, bl * 0.3, bl * 0.14);
    c.fillStyle = '#5a4030';
    c.fillRect(bx - bl * 0.01, by - bl * 0.6, bl * 0.02, bl * 0.6);
    c.fillStyle = 'rgba(255,255,255,0.9)';
    c.beginPath();
    c.moveTo(bx + bl * 0.02, by - bl * 0.58);
    c.lineTo(bx + bl * 0.3, by - bl * 0.12);
    c.lineTo(bx + bl * 0.02, by - bl * 0.12);
    c.fill();
    c.fillStyle = 'rgba(0,30,60,0.3)';
    c.fillRect(bx - bl * 0.4, by + bl * 0.15, bl * 0.8, bl * 0.03);
  }
  for (let i = 0; i < 20; i++) {
    const s = W * 0.006;
    const x = rng.next() * W;
    const y = H * rng.range(0.05, 0.35);
    c.strokeStyle = 'rgba(255,255,255,0.9)';
    c.lineWidth = s * 0.25;
    c.beginPath();
    c.moveTo(x - s, y - s * 0.4);
    c.quadraticCurveTo(x - s * 0.4, y - s * 0.6, x, y);
    c.quadraticCurveTo(x + s * 0.4, y - s * 0.6, x + s, y - s * 0.4);
    c.stroke();
  }
  grain(c, W, H, 0.035, 24);
  vignette(c, W, H, 0.22);
}

export function sunsetSkyline(c: Ctx, W: number, H: number, rng: Rng): void {
  const p = rng.pick([SKY_PALETTES[0], SKY_PALETTES[2], SKY_PALETTES[4]]);
  const horizon = H * 0.7;
  fillSky(c, W, H, skyStops(p), horizon);
  const sx = W * rng.range(0.3, 0.7);
  sun(c, sx, horizon - H * 0.12, W * 0.07, p.sun, p.halo);
  noiseClouds(c, W, H, rng, { y0: 0.05, y1: 0.5, coverage: -0.15, sx: 2.5, sy: 12, lit: shade(p.halo, 0.4), shadow: mix(hex2(p.sky[1]), p.near, 0.2), alpha: 0.8, fromBelow: true });
  skyline(c, W, H, { baseY: horizon, minH: 0.1, maxH: 0.36, color: mix(p.far, p.near, 0.3), windowColor: null, lit: 0, rng, density: 0.8 });
  skyline(c, W, H, { baseY: horizon + H * 0.01, minH: 0.05, maxH: 0.22, color: shade(p.near, -0.2), windowColor: [255, 200, 120], lit: 0.08, rng });
  // suspension bridge
  const by = horizon + H * 0.02;
  c.strokeStyle = rgba(shade(p.near, -0.4));
  c.fillStyle = rgba(shade(p.near, -0.4));
  c.lineWidth = Math.max(1, W * 0.002);
  const t1 = W * 0.25;
  const t2 = W * 0.75;
  c.fillRect(0, by, W, H * 0.012);
  for (const tx of [t1, t2]) c.fillRect(tx - W * 0.006, by - H * 0.22, W * 0.012, H * 0.22);
  c.beginPath();
  c.moveTo(0, by - H * 0.12);
  c.quadraticCurveTo(t1 / 2, by - H * 0.02, t1, by - H * 0.21);
  c.quadraticCurveTo(W / 2, by + H * 0.05, t2, by - H * 0.21);
  c.quadraticCurveTo((t2 + W) / 2, by - H * 0.02, W, by - H * 0.12);
  c.stroke();
  c.lineWidth = Math.max(1, W * 0.0007);
  for (let x = 0; x < W; x += W * 0.012) {
    const t = x < t1 ? x / t1 : x < t2 ? (x - t1) / (t2 - t1) : (x - t2) / (W - t2);
    const sag = x < t1 || x > t2 ? 1 - Math.pow(x < t1 ? 1 - t : t, 2) : Math.pow(2 * t - 1, 2);
    const yTop = by - H * (0.03 + sag * 0.17);
    c.beginPath();
    c.moveTo(x, yTop);
    c.lineTo(x, by);
    c.stroke();
  }
  c.fillStyle = vGradient(c, 0, horizon, H, [[0, rgba(p.water)], [1, rgba(shade(p.water, -0.5))]]);
  c.fillRect(0, by + H * 0.012, W, H);
  reflect(c, W, H, by + H * 0.012, p.water, 0.3, 1.5);
  grain(c, W, H, 0.04, 25);
  vignette(c, W, H, 0.3);
}

function hex2(h: string): RGB {
  const v = parseInt(h.replace('#', ''), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
