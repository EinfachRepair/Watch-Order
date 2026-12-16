import { Rng } from '../core/rng';
import {
  type Ctx, type RGB, SKY_PALETTES, skyStops, fillSky, sun, rgba, shade, mix, vGradient, glow, grain, vignette, Noise2D,
  paintField, noiseClouds, hslRgb, disc, stars, mist, pine, mountainRange, sparkles, lightRays, hex, polygon,
} from './kit';

// ---------------- Fantasy ----------------

function island(c: Ctx, rng: Rng, x: number, y: number, w: number, grass: RGB, rock: RGB, water: boolean): void {
  const h = w * rng.range(0.5, 0.8);
  // rocky underside
  c.beginPath();
  c.moveTo(x - w / 2, y);
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = x + w / 2 - t * w;
    const py = y + Math.sin(t * Math.PI) * h * rng.range(0.7, 1.05) * (1 - Math.abs(t - 0.5) * 0.3);
    c.lineTo(px, py);
  }
  c.closePath();
  const g = c.createLinearGradient(x - w / 2, y, x + w / 2, y + h);
  g.addColorStop(0, rgba(shade(rock, 0.15)));
  g.addColorStop(1, rgba(shade(rock, -0.5)));
  c.fillStyle = g;
  c.fill();
  // strata
  c.save();
  c.clip();
  c.strokeStyle = rgba(shade(rock, -0.3), 0.5);
  c.lineWidth = Math.max(1, w * 0.008);
  for (let k = 1; k < 8; k++) {
    c.beginPath();
    c.moveTo(x - w / 2, y + (k * h) / 9);
    c.quadraticCurveTo(x, y + (k * h) / 9 + h * 0.05, x + w / 2, y + (k * h) / 9);
    c.stroke();
  }
  c.restore();
  // grass top
  c.fillStyle = vGradient(c, 0, y - w * 0.04, y + w * 0.05, [[0, rgba(shade(grass, 0.2))], [1, rgba(shade(grass, -0.2))]]);
  c.beginPath();
  c.ellipse(x, y, w * 0.52, w * 0.07, 0, 0, Math.PI * 2);
  c.fill();
  for (let i = 0; i < 6; i++) pine(c, x + rng.range(-0.4, 0.4) * w, y, w * rng.range(0.12, 0.28), rgba(shade(grass, -0.45)));
  if (water) {
    const wx = x + rng.range(-0.25, 0.25) * w;
    const wf = c.createLinearGradient(0, y, 0, y + h * 3);
    wf.addColorStop(0, 'rgba(220,245,255,0.95)');
    wf.addColorStop(1, 'rgba(220,245,255,0)');
    c.fillStyle = wf;
    c.fillRect(wx - w * 0.025, y, w * 0.05, h * 3);
    glow(c, wx, y + h * 2.6, w * 0.15, [230, 245, 255], 0.3);
  }
}

export function floatingIslands(c: Ctx, W: number, H: number, rng: Rng): void {
  const p = rng.pick(SKY_PALETTES);
  fillSky(c, W, H, skyStops(p));
  sun(c, W * rng.range(0.2, 0.8), H * rng.range(0.15, 0.35), W * 0.03, p.sun, p.halo);
  noiseClouds(c, W, H, rng, { y0: 0.0, y1: 0.45, coverage: -0.2, lit: shade(p.halo, 0.5), shadow: mix(p.far, hex(p.sky[1]), 0.5), alpha: 0.8 });
  noiseClouds(c, W, H, rng, { y0: 0.7, y1: 1.1, coverage: 0.25, sx: 2.5, sy: 6, lit: shade(p.halo, 0.6), shadow: mix(p.far, hex(p.sky[2]), 0.5) });
  const grass = hslRgb(rng.range(90, 140), 45, 45);
  const rock = mix(p.far, [130, 100, 80], 0.5);
  const isl = [
    [rng.range(0.1, 0.25), rng.range(0.35, 0.5), 0.12],
    [rng.range(0.75, 0.9), rng.range(0.3, 0.45), 0.14],
    [rng.range(0.35, 0.65), rng.range(0.5, 0.62), 0.3],
  ];
  for (const [ix, iy, iw] of isl) island(c, rng, ix * W, iy * H, iw * W, mix(grass, p.far, iw < 0.2 ? 0.35 : 0), mix(rock, p.far, iw < 0.2 ? 0.35 : 0), rng.chance(0.7));
  // castle tower on the main island
  const [mx, my] = [isl[2][0] * W, isl[2][1] * H];
  const tw = W * 0.025;
  c.fillStyle = '#d9d2c5';
  c.fillRect(mx - tw / 2, my - H * 0.16, tw, H * 0.16);
  c.fillRect(mx - tw * 2, my - H * 0.09, tw * 1.2, H * 0.09);
  c.fillStyle = '#4a6fa5';
  polygon(c, [[mx - tw * 0.7, my - H * 0.16], [mx, my - H * 0.23], [mx + tw * 0.7, my - H * 0.16]], '#4a6fa5');
  polygon(c, [[mx - tw * 2.2, my - H * 0.09], [mx - tw * 1.4, my - H * 0.14], [mx - tw * 0.6, my - H * 0.09]], '#4a6fa5');
  c.fillStyle = 'rgba(255,220,140,0.9)';
  c.fillRect(mx - tw * 0.15, my - H * 0.13, tw * 0.3, H * 0.02);
  // flying birds / sparkles
  sparkles(c, rng, W, H, 40, shade(p.halo, 0.5), 0.5, 1.4);
  grain(c, W, H, 0.04, 26);
  vignette(c, W, H, 0.25);
}

export function moonCastle(c: Ctx, W: number, H: number, rng: Rng): void {
  const hue = rng.pick([220, 240, 260, 200]);
  fillSky(c, W, H, [[0, rgba(hslRgb(hue, 50, 6))], [0.7, rgba(hslRgb(hue, 45, 22))], [1, rgba(hslRgb(hue + 20, 40, 40))]]);
  stars(c, rng, W, H, 900, 0.8);
  const mx = W * rng.range(0.55, 0.75);
  const my = H * rng.range(0.25, 0.35);
  const mr = H * 0.2;
  glow(c, mx, my, mr * 4, [200, 210, 255], 0.35);
  const n = new Noise2D(rng);
  // moon surface
  c.save();
  c.beginPath();
  c.arc(mx, my, mr, 0, Math.PI * 2);
  c.clip();
  paintField(c, W, H, (u, v) => {
    const t = n.fbm(u * 14, v * 9, 5);
    const k = 225 + t * 50;
    return [k, k - 4, k - 18, 1];
  }, 700, { x: mx - mr, y: my - mr, w: mr * 2, h: mr * 2 });
  for (let i = 0; i < 14; i++) disc(c, mx + rng.range(-0.8, 0.8) * mr, my + rng.range(-0.8, 0.8) * mr, mr * rng.range(0.04, 0.14), 'rgba(150,140,130,0.25)');
  c.restore();
  noiseClouds(c, W, H, rng, { y0: 0.15, y1: 0.55, coverage: -0.3, lit: hslRgb(hue, 30, 70), shadow: hslRgb(hue, 40, 15), alpha: 0.55 });
  mountainRange(c, rng, W, H, { baseY: H * 0.8, amp: H * 0.12, top: rgba(hslRgb(hue, 30, 18)), rough: 0.5 });
  // cliff + castle silhouette
  const cx = W * rng.range(0.2, 0.4);
  const base = H * 0.62;
  const sil = rgba(hslRgb(hue, 40, 5));
  c.fillStyle = sil;
  c.beginPath();
  c.moveTo(cx - W * 0.28, H);
  c.lineTo(cx - W * 0.16, base + H * 0.05);
  c.lineTo(cx - W * 0.1, base);
  c.lineTo(cx + W * 0.12, base);
  c.lineTo(cx + W * 0.16, base + H * 0.08);
  c.lineTo(cx + W * 0.24, H);
  c.fill();
  const towers = [[-0.08, 0.2, 0.025], [-0.035, 0.28, 0.02], [0.02, 0.34, 0.03], [0.07, 0.24, 0.022], [0.1, 0.16, 0.018]];
  for (const [ox, th, tw] of towers) {
    const x = cx + ox * W;
    const w = tw * W;
    const top = base - th * H;
    c.fillRect(x - w / 2, top, w, base - top + 2);
    polygon(c, [[x - w * 0.7, top], [x, top - w * 2], [x + w * 0.7, top]], sil);
    for (let k = 0; k < 3; k++) {
      if (rng.chance(0.6)) {
        const wy = top + (k + 1) * (base - top) * 0.22;
        glow(c, x, wy, w * 0.8, [255, 200, 110], 0.5);
        c.fillStyle = '#ffd27a';
        c.fillRect(x - w * 0.12, wy - w * 0.2, w * 0.24, w * 0.4);
        c.fillStyle = sil;
      }
    }
  }
  c.fillRect(cx - W * 0.1, base - H * 0.08, W * 0.2, H * 0.08);
  mist(c, W, H * 0.85, H * 0.1, hslRgb(hue, 30, 50), 0.4);
  // bats
  c.fillStyle = sil;
  for (let i = 0; i < 7; i++) {
    const bx = mx + rng.range(-0.25, 0.25) * W;
    const by = my + rng.range(-0.15, 0.2) * H;
    const s = W * rng.range(0.006, 0.012);
    c.beginPath();
    c.moveTo(bx, by);
    c.quadraticCurveTo(bx - s, by - s, bx - s * 2, by - s * 0.2);
    c.quadraticCurveTo(bx - s, by, bx, by + s * 0.3);
    c.quadraticCurveTo(bx + s, by, bx + s * 2, by - s * 0.2);
    c.quadraticCurveTo(bx + s, by - s, bx, by);
    c.fill();
  }
  grain(c, W, H, 0.05, 27);
  vignette(c, W, H, 0.4);
}

function crystal(c: Ctx, x: number, y: number, h: number, w: number, a: number, col: RGB): void {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  const pts: [number, number][] = [[-w / 2, 0], [-w / 2, -h * 0.8], [0, -h], [w / 2, -h * 0.8], [w / 2, 0]];
  polygon(c, pts, rgba(col, 0.85));
  polygon(c, [[-w / 2, 0], [-w / 2, -h * 0.8], [0, -h], [0, 0]], rgba(shade(col, 0.35), 0.6));
  polygon(c, [[0, -h], [w / 2, -h * 0.8], [w * 0.1, -h * 0.78]], 'rgba(255,255,255,0.55)');
  c.strokeStyle = rgba(shade(col, 0.6), 0.8);
  c.lineWidth = Math.max(1, w * 0.04);
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(0, -h);
  c.stroke();
  c.restore();
}

export function crystalCave(c: Ctx, W: number, H: number, rng: Rng): void {
  const hue = rng.pick([190, 260, 300, 160]);
  fillSky(c, W, H, [[0, rgba(hslRgb(hue, 40, 4))], [0.5, rgba(hslRgb(hue, 45, 12))], [1, rgba(hslRgb(hue, 40, 6))]]);
  const n = new Noise2D(rng);
  // cave opening glow
  const ox = W * rng.range(0.4, 0.6);
  glow(c, ox, H * 0.35, W * 0.4, hslRgb(hue + 30, 70, 60), 0.5);
  // cave walls via noise mask
  paintField(c, W, H, (u, v) => {
    const dx = (u - ox / W) * 1.5;
    const dy = (v - 0.4) * 1.2;
    const open = 0.42 + n.fbm(u * 4, v * 4, 5) * 0.25 - Math.hypot(dx, dy);
    if (open > 0) return [0, 0, 0, 0];
    const t = n.ridged(u * 8, v * 8, 4);
    const col = mix(hslRgb(hue, 30, 6), hslRgb(hue, 35, 22), t);
    return [col[0], col[1], col[2], Math.min(1, -open * 12)];
  }, 1100);
  // crystal clusters
  for (let k = 0; k < 9; k++) {
    const cx = rng.next() * W;
    const cy = H * rng.range(0.55, 1.05);
    const col = hslRgb(hue + rng.range(-30, 40), 80, rng.range(50, 70));
    c.save();
    c.globalCompositeOperation = 'lighter';
    glow(c, cx, cy - H * 0.05, W * 0.12, col, 0.35);
    c.restore();
    const count = rng.int(4, 8);
    for (let i = 0; i < count; i++) {
      crystal(c, cx + rng.range(-0.04, 0.04) * W, cy, H * rng.range(0.08, 0.3), W * rng.range(0.012, 0.03), rng.range(-0.6, 0.6), shade(col, rng.range(-0.2, 0.2)));
    }
  }
  // ceiling crystals hanging down
  for (let k = 0; k < 6; k++) {
    const col = hslRgb(hue + rng.range(-20, 30), 80, 60);
    crystal(c, rng.next() * W, H * rng.range(-0.02, 0.08), H * rng.range(0.06, 0.16), W * 0.015, Math.PI + rng.range(-0.4, 0.4), col);
  }
  // reflective pool
  const py = H * 0.82;
  c.fillStyle = vGradient(c, 0, py, H, [[0, rgba(hslRgb(hue, 60, 30), 0.6)], [1, rgba(hslRgb(hue, 60, 8), 0.9)]]);
  c.beginPath();
  c.ellipse(W / 2, py + H * 0.1, W * 0.35, H * 0.08, 0, 0, Math.PI * 2);
  c.fill();
  sparkles(c, rng, W, H, 160, hslRgb(hue + 20, 90, 75), 0.3, 1.2);
  grain(c, W, H, 0.05, 28);
  vignette(c, W, H, 0.45);
}

export function glowForest(c: Ctx, W: number, H: number, rng: Rng): void {
  const hue = rng.pick([200, 230, 260, 170]);
  fillSky(c, W, H, [[0, rgba(hslRgb(hue, 50, 8))], [1, rgba(hslRgb(hue + 20, 45, 18))]]);
  stars(c, rng, W, H, 300, 0.4);
  disc(c, W * rng.range(0.2, 0.8), H * 0.15, W * 0.03, 'rgba(240,245,255,0.95)');
  for (let l = 0; l < 5; l++) {
    const t = l / 4;
    const col = rgba(hslRgb(hue, 35, 22 - t * 16));
    for (let i = 0; i < 18 - l * 2; i++) pine(c, rng.next() * W, H * (0.62 + t * 0.4), H * (0.25 + t * 0.5) * rng.range(0.7, 1.2), col);
    mist(c, W, H * (0.6 + t * 0.1), H * 0.08, hslRgb(hue, 50, 45), 0.25 * (1 - t));
  }
  c.fillStyle = vGradient(c, 0, H * 0.82, H, [[0, rgba(hslRgb(hue, 40, 10))], [1, rgba(hslRgb(hue, 40, 4))]]);
  c.fillRect(0, H * 0.85, W, H * 0.15);
  // glowing mushrooms
  for (let i = 0; i < 26; i++) {
    const x = rng.next() * W;
    const y = H * rng.range(0.82, 1.0);
    const s = W * rng.range(0.008, 0.03) * (y / H);
    const col = hslRgb(rng.pick([180, 190, 290, 310, 140]), 90, 60);
    c.save();
    c.globalCompositeOperation = 'lighter';
    glow(c, x, y - s, s * 5, col, 0.4);
    c.restore();
    c.fillStyle = 'rgba(220,240,255,0.85)';
    c.fillRect(x - s * 0.15, y - s * 1.1, s * 0.3, s * 1.1);
    const g = c.createRadialGradient(x, y - s * 1.2, 0, x, y - s * 1.1, s);
    g.addColorStop(0, rgba(shade(col, 0.6)));
    g.addColorStop(1, rgba(col, 0.85));
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(x, y - s * 1.1, s, s * 0.6, 0, Math.PI, 0);
    c.fill();
  }
  sparkles(c, rng, W, H, 140, [255, 240, 140], 0.4, 1.6, { x0: 0, y0: 0.3, x1: 1, y1: 1 });
  lightRays(c, rng, W, H, W * 0.5, -H * 0.2, hslRgb(hue, 60, 70), 6, 0.06);
  grain(c, W, H, 0.05, 29);
  vignette(c, W, H, 0.45);
}

// ---------------- Space ----------------

function spikeStar(c: Ctx, x: number, y: number, r: number, col: RGB): void {
  c.save();
  c.globalCompositeOperation = 'lighter';
  glow(c, x, y, r * 8, col, 0.5);
  c.strokeStyle = rgba(col, 0.5);
  c.lineWidth = Math.max(1, r * 0.35);
  for (const [dx, dy] of [[1, 0], [0, 1]]) {
    const g = c.createLinearGradient(x - dx * r * 14, y - dy * r * 14, x + dx * r * 14, y + dy * r * 14);
    g.addColorStop(0, rgba(col, 0));
    g.addColorStop(0.5, rgba(col, 0.8));
    g.addColorStop(1, rgba(col, 0));
    c.strokeStyle = g;
    c.beginPath();
    c.moveTo(x - dx * r * 14, y - dy * r * 14);
    c.lineTo(x + dx * r * 14, y + dy * r * 14);
    c.stroke();
  }
  disc(c, x, y, r, '#ffffff');
  c.restore();
}

export function nebula(c: Ctx, W: number, H: number, rng: Rng): void {
  c.fillStyle = '#02030a';
  c.fillRect(0, 0, W, H);
  const n = new Noise2D(rng);
  const pal = rng.pick<RGB[]>([
    [[255, 80, 120], [80, 140, 255], [255, 200, 120]],
    [[60, 220, 200], [160, 80, 255], [255, 120, 80]],
    [[255, 120, 40], [200, 40, 120], [80, 120, 255]],
    [[120, 255, 160], [40, 120, 220], [255, 255, 200]],
  ]);
  const aspect = W / H;
  c.save();
  c.globalCompositeOperation = 'lighter';
  paintField(c, W, H, (u, v) => {
    const x = u * aspect;
    const w1 = n.fbm(x * 1.5 + 10, v * 1.5, 4);
    const w2 = n.fbm(x * 1.5, v * 1.5 + 10, 4);
    const a = Math.max(0, n.fbm(x * 2 + w1 * 2, v * 2 + w2 * 2, 6) * 1.6 + 0.1);
    const b = Math.max(0, n.fbm(x * 3 + 4 + w2, v * 3 - 2 + w1, 6) * 1.6);
    const dust = Math.max(0, n.ridged(x * 4 + w1, v * 4 + w2, 5) - 0.55) * 2.2;
    const col: RGB = [
      pal[0][0] * a + pal[1][0] * b + pal[2][0] * a * b * 2,
      pal[0][1] * a + pal[1][1] * b + pal[2][1] * a * b * 2,
      pal[0][2] * a + pal[1][2] * b + pal[2][2] * a * b * 2,
    ];
    const k = Math.max(0, 1 - dust);
    return [Math.min(255, col[0] * k), Math.min(255, col[1] * k), Math.min(255, col[2] * k), Math.min(1, (a + b) * 0.9 * k)];
  }, 1300);
  c.restore();
  stars(c, rng, W, H, 3000, 1, 0.9);
  for (let i = 0; i < 9; i++) spikeStar(c, rng.next() * W, rng.next() * H, (W / 1000) * rng.range(1, 2.5), rng.pick<RGB>([[255, 255, 255], [200, 220, 255], [255, 230, 200]]));
  grain(c, W, H, 0.04, 30);
  vignette(c, W, H, 0.35);
}

export function ringedPlanet(c: Ctx, W: number, H: number, rng: Rng): void {
  c.fillStyle = '#03040b';
  c.fillRect(0, 0, W, H);
  const n = new Noise2D(rng);
  paintField(c, W, H, (u, v) => {
    const a = Math.max(0, n.fbm(u * 2, v * 2, 5) * 1.2);
    return [40 * a, 30 * a, 80 * a, 1];
  }, 600);
  stars(c, rng, W, H, 2200, 1);
  const px = W * rng.range(0.35, 0.65);
  const py = H * rng.range(0.4, 0.6);
  const pr = H * rng.range(0.24, 0.32);
  const hue = rng.range(0, 360);
  const tilt = rng.range(-0.45, -0.15);
  const ring = (front: boolean) => {
    c.save();
    c.translate(px, py);
    c.rotate(tilt);
    c.beginPath();
    if (front) c.rect(-pr * 3, 0, pr * 6, pr * 3);
    else c.rect(-pr * 3, -pr * 3, pr * 6, pr * 3);
    c.clip();
    for (let i = 0; i < 70; i++) {
      const r = pr * (1.35 + i * 0.014);
      const a = (0.15 + 0.35 * Math.abs(n.noise(i * 0.3, 1))) * (i > 30 && i < 34 ? 0.1 : 1);
      c.strokeStyle = rgba(hslRgb(hue + 20, 30, 70 + (i % 5) * 3), a);
      c.lineWidth = pr * 0.016;
      c.beginPath();
      c.ellipse(0, 0, r, r * 0.22, 0, 0, Math.PI * 2);
      c.stroke();
    }
    c.restore();
  };
  ring(false);
  // planet body with bands
  c.save();
  c.beginPath();
  c.arc(px, py, pr, 0, Math.PI * 2);
  c.clip();
  paintField(c, W, H, (u, v) => {
    const y = (v * H - py) / pr;
    const x = (u * W - px) / pr;
    const band = n.fbm(y * 3 + n.fbm(x * 2, y * 8, 3) * 0.6, 0.5, 4);
    const col = hslRgb(hue + band * 40, 45, 50 + band * 25);
    return [col[0], col[1], col[2], 1];
  }, 900, { x: px - pr, y: py - pr, w: pr * 2, h: pr * 2 });
  const sh = c.createRadialGradient(px - pr * 0.4, py - pr * 0.4, pr * 0.1, px, py, pr * 1.05);
  sh.addColorStop(0, 'rgba(255,255,255,0.15)');
  sh.addColorStop(0.6, 'rgba(0,0,0,0)');
  sh.addColorStop(1, 'rgba(0,0,10,0.85)');
  c.fillStyle = sh;
  c.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  c.restore();
  ring(true);
  glow(c, px, py, pr * 1.3, hslRgb(hue, 60, 70), 0.12);
  // moons
  for (let i = 0; i < rng.int(1, 3); i++) {
    const mx = rng.next() * W;
    const my = rng.next() * H;
    const mr = H * rng.range(0.015, 0.04);
    const g = c.createRadialGradient(mx - mr * 0.4, my - mr * 0.4, 0, mx, my, mr);
    g.addColorStop(0, '#e8e4dc');
    g.addColorStop(1, '#2a2830');
    disc(c, mx, my, mr, g);
  }
  grain(c, W, H, 0.04, 31);
  vignette(c, W, H, 0.35);
}

export function galaxy(c: Ctx, W: number, H: number, rng: Rng): void {
  c.fillStyle = '#020309';
  c.fillRect(0, 0, W, H);
  stars(c, rng, W, H, 1800, 1);
  const cx = W * rng.range(0.4, 0.6);
  const cy = H * rng.range(0.42, 0.58);
  const R = H * 0.85;
  const tilt = rng.range(0.5, 0.75);
  const nz = new Noise2D(rng);
  c.save();
  c.globalCompositeOperation = 'lighter';
  paintField(c, W, H, (u, v) => {
    const a = Math.max(0, nz.fbm(u * 3, v * 3, 5) * 1.3);
    return [60 + 80 * a, 40, 120 + 60 * a, a * 0.45];
  }, 700);
  c.restore();
  const rot = rng.range(0, Math.PI);
  const arms = rng.int(2, 4);
  const hueA = rng.pick([210, 230, 190, 280]);
  c.save();
  c.globalCompositeOperation = 'lighter';
  glow(c, cx, cy, R * 1.2, hslRgb(hueA, 60, 40), 0.3);
  const N = 60000;
  const s = W / 1000;
  for (let i = 0; i < N; i++) {
    const arm = i % arms;
    const t = Math.pow(rng.next(), 0.7);
    const ang = arm * ((Math.PI * 2) / arms) + t * 4.2 + rng.gauss() * 0.18 * (1 - t * 0.4);
    const r = t * R + rng.gauss() * R * 0.03;
    let x = Math.cos(ang + rot) * r;
    let y = Math.sin(ang + rot) * r;
    y *= tilt;
    const hot = 1 - t;
    const col = mix(hslRgb(hueA, 80, 70), [255, 225, 180], hot * hot);
    const size = rng.range(0.3, 1.2) * s * (rng.chance(0.02) ? 3 : 1);
    x += cx;
    y += cy;
    c.fillStyle = rgba(col, rng.range(0.25, 0.85));
    c.fillRect(x, y, size, size);
    if (rng.chance(0.006)) glow(c, x, y, size * 8, hslRgb(rng.pick([330, 200, 280]), 80, 65), 0.35);
  }
  glow(c, cx, cy, R * 0.25, [255, 230, 190], 0.9);
  glow(c, cx, cy, R * 0.08, [255, 250, 235], 1);
  c.restore();
  for (let i = 0; i < 6; i++) spikeStar(c, rng.next() * W, rng.next() * H, s * rng.range(1, 2), [220, 230, 255]);
  grain(c, W, H, 0.04, 32);
  vignette(c, W, H, 0.4);
}

export function planetSunrise(c: Ctx, W: number, H: number, rng: Rng): void {
  c.fillStyle = '#01020a';
  c.fillRect(0, 0, W, H);
  stars(c, rng, W, H, 1600, 1);
  const n = new Noise2D(rng);
  const pr = W * 1.1;
  const px = W * rng.range(0.4, 0.6);
  const py = H * 0.8 + pr;
  const hue = rng.pick([200, 25, 120, 280]);
  // sun peeking over the limb
  const sx = px + rng.range(-0.15, 0.15) * W;
  const sy = py - pr - H * 0.01;
  c.save();
  c.globalCompositeOperation = 'lighter';
  glow(c, sx, sy, W * 0.8, [255, 190, 130], 0.5);
  glow(c, sx, sy, W * 0.2, [255, 240, 200], 1);
  glow(c, sx, sy, W * 0.05, [255, 255, 245], 1);
  c.restore();
  // planet surface
  c.save();
  c.beginPath();
  c.arc(px, py, pr, 0, Math.PI * 2);
  c.clip();
  paintField(c, W, H, (u, v) => {
    const t = n.fbm(u * 6, v * 18, 6);
    const cl = Math.max(0, n.fbm(u * 8 + 3, v * 22, 5) * 2 - 0.1);
    let col = hue === 200 ? mix([20, 60, 120], [60, 120, 70], Math.max(0, t * 2)) : hslRgb(hue + t * 30, 50, 30 + t * 30);
    col = mix(col, [240, 245, 255], Math.min(1, cl));
    return [col[0], col[1], col[2], 1];
  }, 1200, { x: 0, y: H * 0.7, w: W, h: H * 0.3 });
  const shadow = c.createLinearGradient(0, py - pr, 0, H);
  shadow.addColorStop(0, 'rgba(0,0,0,0)');
  shadow.addColorStop(0.6, 'rgba(0,0,10,0.45)');
  c.fillStyle = shadow;
  c.fillRect(0, H * 0.7, W, H * 0.3);
  c.restore();
  // atmosphere rim
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 6; k++) {
    c.strokeStyle = rgba(hue === 25 ? [255, 160, 90] : [90, 170, 255], 0.22 - k * 0.03);
    c.lineWidth = H * 0.008 * (k + 1);
    c.beginPath();
    c.arc(px, py, pr + H * 0.002 * k, Math.PI * 1.15, Math.PI * 1.85);
    c.stroke();
  }
  // lens flare
  for (let k = 1; k < 6; k++) {
    const fx = sx + (W / 2 - sx) * k * 0.4;
    const fy = sy + (H / 2 - sy) * k * 0.4;
    glow(c, fx, fy, W * 0.02 * (1 + k * 0.4), hslRgb(k * 60, 80, 60), 0.15);
  }
  c.restore();
  grain(c, W, H, 0.04, 33);
  vignette(c, W, H, 0.3);
}
