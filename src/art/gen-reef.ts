import { Rng } from '../core/rng';
import {
  type Ctx, type RGB, fillSky, rgba, shade, mix, glow, grain, vignette, Noise2D, paintField, hslRgb, disc, lightRays, sparkles,
} from './kit';

/**
 * Coral reef in three depth layers. Water absorbs colour with distance, so the back layers are
 * mixed towards the water colour and drawn smaller; the front layer is saturated and large.
 * Shared by the coral-reef and tropical-fish motifs.
 */
export function drawReefBed(c: Ctx, W: number, H: number, rng: Rng, top: number, water: RGB = [24, 110, 150]): void {
  const n = new Noise2D(rng);
  // sand with a caustic light net
  const sandTop = top + 0.08;
  paintField(c, W, H, (u, v) => {
    const edge = sandTop + n.fbm(u * 3, 0.5, 2) * 0.05;
    if (v < edge - 0.01) return [0, 0, 0, 0];
    const d = Math.min(1, (v - edge) / (1 - edge));
    const a1 = Math.abs(n.noise(u * 26 + n.noise(u * 5, v * 5) * 1.5, v * 40));
    const a2 = Math.abs(n.noise(u * 26 + 7, v * 40 - 3 + n.noise(u * 4 + 2, v * 4)));
    const net = Math.pow(1 - Math.min(a1, a2), 9) * (0.35 + d * 0.5);
    const ripple = Math.sin(v * 220 + n.noise(u * 8, v * 8) * 5) * 0.04;
    let col = mix([206, 190, 146], [150, 128, 92], d * 0.7 + ripple);
    col = mix(col, water, (1 - d) * 0.45);
    col = mix(col, [250, 250, 225], net);
    return [col[0], col[1], col[2], Math.min(1, (v - edge + 0.01) / 0.01)];
  }, 1100);
  // four depth layers from the hazy back to the vivid front
  const span = 1.06 - (top - 0.04);
  const layers = [0, 1, 2, 3].map((k) => ({
    y0: top - 0.04 + (span * k) / 4,
    y1: top - 0.04 + (span * (k + 1.3)) / 4,
    fog: [0.62, 0.4, 0.2, 0][k],
    scale: [0.45, 0.65, 0.9, 1.25][k],
    count: Math.round(([30, 26, 20, 15][k] * (W / H)) / 1.5),
  }));
  const s = W / 1000;
  for (const L of layers) {
    const f = (col: RGB, extra = 0): string => rgba(mix(col, water, Math.min(1, L.fog + extra)));
    // rock mounds the corals grow on, overgrown with encrusting algae and polyps
    for (let i = 0; i < L.count * 0.7; i++) {
      const x = rng.next() * W;
      const y = H * rng.range(L.y0 + 0.02, L.y1);
      const r = W * rng.range(0.06, 0.13) * L.scale;
      const tint = hslRgb(rng.pick([20, 30, 290, 330, 90]), 25, 40);
      const g = c.createRadialGradient(x - r * 0.3, y - r * 0.45, r * 0.1, x, y, r * 1.1);
      g.addColorStop(0, f(shade(tint, 0.35)));
      g.addColorStop(1, f(shade(tint, -0.5)));
      c.fillStyle = g;
      const mound = new Path2D();
      mound.ellipse(x, y, r, r * 0.6, 0, Math.PI, 0);
      mound.closePath();
      c.fill(mound);
      c.save();
      c.clip(mound);
      const crust = hslRgb(rng.pick([330, 280, 30, 160, 50]), 45, 55);
      for (let k = 0; k < 110; k++) {
        const px = x + rng.range(-1, 1) * r;
        const py = y - rng.next() * r * 0.6;
        const lit = 1 - (py - (y - r * 0.6)) / (r * 0.6);
        const col = mix(shade(tint, -0.1), shade(crust, rng.range(-0.2, 0.25)), rng.range(0.35, 0.7));
        disc(c, px, py, r * rng.range(0.012, 0.03), f(shade(col, lit * 0.25 - 0.1)));
      }
      c.restore();
    }
    for (let i = 0; i < L.count; i++) {
      const x = rng.next() * W;
      const y = H * rng.range(L.y0, L.y1);
      const size = W * rng.range(0.06, 0.12) * L.scale;
      const col = hslRgb(rng.pick([0, 12, 28, 45, 280, 300, 330, 190, 160]), rng.range(60, 85), rng.range(48, 64));
      const kind = rng.int(0, 6);
      if (kind === 0) {
        // staghorn coral: tapering branches with pale growing tips
        c.lineCap = 'round';
        const tips: [number, number][] = [];
        const br = (bx: number, by: number, a: number, len: number, w: number, d: number) => {
          const x2 = bx + Math.cos(a) * len;
          const y2 = by + Math.sin(a) * len;
          c.strokeStyle = f(shade(col, -0.25 + (5 - d) * 0.07));
          c.lineWidth = w;
          c.beginPath();
          c.moveTo(bx, by);
          c.quadraticCurveTo((bx + x2) / 2 + rng.range(-1, 1) * len * 0.15, (by + y2) / 2, x2, y2);
          c.stroke();
          if (d > 0) {
            br(x2, y2, a - rng.range(0.25, 0.6), len * 0.78, w * 0.78, d - 1);
            br(x2, y2, a + rng.range(0.25, 0.6), len * 0.78, w * 0.78, d - 1);
          } else tips.push([x2, y2]);
        };
        br(x, y, -Math.PI / 2 + rng.range(-0.2, 0.2), size * 0.3, size * 0.09, 4);
        for (const [tx, ty] of tips) disc(c, tx, ty, size * 0.03, f(shade(col, 0.45)));
      } else if (kind === 1) {
        // table coral: a flat plate on a short stalk, lit from above
        c.fillStyle = f(shade(col, -0.4));
        c.fillRect(x - size * 0.06, y - size * 0.35, size * 0.12, size * 0.35);
        c.beginPath();
        c.ellipse(x, y - size * 0.34, size * 0.75, size * 0.14, 0, 0, Math.PI * 2);
        c.fillStyle = f(shade(col, -0.45));
        c.fill();
        const g = c.createLinearGradient(0, y - size * 0.5, 0, y - size * 0.34);
        g.addColorStop(0, f(shade(col, 0.35)));
        g.addColorStop(1, f(col));
        c.fillStyle = g;
        c.beginPath();
        c.ellipse(x, y - size * 0.4, size * 0.75, size * 0.11, 0, 0, Math.PI * 2);
        c.fill();
      } else if (kind === 2) {
        // brain coral: dome with meandering grooves
        const r = size * 0.55;
        const g = c.createRadialGradient(x - r * 0.3, y - r * 0.6, r * 0.05, x, y - r * 0.2, r * 1.1);
        g.addColorStop(0, f(shade(col, 0.35)));
        g.addColorStop(1, f(shade(col, -0.45)));
        c.fillStyle = g;
        const dome = new Path2D();
        dome.ellipse(x, y, r, r * 0.75, 0, Math.PI, 0);
        dome.closePath();
        c.fill(dome);
        c.save();
        c.clip(dome);
        c.globalAlpha = 0.45;
        c.strokeStyle = f(shade(col, -0.35), 0.1);
        c.lineWidth = Math.max(1, r * 0.022);
        for (let k = 0; k < 9; k++) {
          let px = x + rng.range(-1, 1) * r;
          let py = y - rng.next() * r * 0.7;
          let a = rng.next() * 6.28;
          c.beginPath();
          c.moveTo(px, py);
          for (let t = 0; t < 30; t++) {
            a += n.noise(px * 0.02 / s, py * 0.02 / s) * 0.45;
            px += Math.cos(a) * r * 0.06;
            py += Math.sin(a) * r * 0.045;
            c.lineTo(px, py);
          }
          c.stroke();
        }
        c.restore();
      } else if (kind === 3) {
        // sea fan: a lattice of fine branches
        const fan = shade(col, rng.range(-0.1, 0.2));
        c.strokeStyle = f(fan, 0.05);
        c.lineWidth = Math.max(1, size * 0.012);
        const ribs = 14;
        const ends: [number, number][] = [];
        for (let k = 0; k < ribs; k++) {
          const a = -Math.PI / 2 + ((k / (ribs - 1)) - 0.5) * 2.1;
          const r = size * rng.range(0.8, 1.05);
          const ex = x + Math.cos(a) * r;
          const ey = y + Math.sin(a) * r * 0.95;
          ends.push([ex, ey]);
          c.beginPath();
          c.moveTo(x, y);
          c.quadraticCurveTo(x + Math.cos(a) * r * 0.5 + rng.range(-1, 1) * size * 0.08, y + Math.sin(a) * r * 0.5, ex, ey);
          c.stroke();
        }
        for (let ring = 1; ring <= 6; ring++) {
          const t = ring / 6.5;
          c.beginPath();
          ends.forEach(([ex, ey], k) => {
            const px = x + (ex - x) * t + rng.range(-1, 1) * size * 0.015;
            const py = y + (ey - y) * t;
            if (k === 0) c.moveTo(px, py);
            else c.lineTo(px, py);
          });
          c.stroke();
        }
      } else if (kind === 4) {
        // anemone: swaying tentacles with glowing tips
        const r = size * 0.5;
        for (let k = 0; k < 46; k++) {
          const a = -Math.PI / 2 + rng.range(-1.35, 1.35);
          const len = r * rng.range(0.6, 1);
          const sway = rng.range(-1, 1) * len * 0.25;
          const tx = x + Math.cos(a) * len + sway;
          const ty = y + Math.sin(a) * len;
          c.strokeStyle = f(shade(col, rng.range(-0.15, 0.15)));
          c.lineWidth = Math.max(1, r * 0.07);
          c.lineCap = 'round';
          c.beginPath();
          c.moveTo(x, y);
          c.quadraticCurveTo(x + Math.cos(a) * len * 0.6, y + Math.sin(a) * len * 0.7, tx, ty);
          c.stroke();
          disc(c, tx, ty, r * 0.045, f(shade(col, 0.5)));
        }
        c.fillStyle = f(shade(col, -0.35));
        c.beginPath();
        c.ellipse(x, y, r * 0.35, r * 0.12, 0, 0, Math.PI * 2);
        c.fill();
      } else if (kind === 5) {
        // tube sponges: rounded cylinders with dark openings
        const k = rng.int(3, 5);
        for (let t = 0; t < k; t++) {
          const tx = x + (t - (k - 1) / 2) * size * 0.2 + rng.range(-1, 1) * size * 0.04;
          const tw = size * rng.range(0.08, 0.12);
          const th = size * rng.range(0.4, 0.9);
          const g = c.createLinearGradient(tx - tw, 0, tx + tw, 0);
          g.addColorStop(0, f(shade(col, -0.4)));
          g.addColorStop(0.4, f(shade(col, 0.2)));
          g.addColorStop(1, f(shade(col, -0.5)));
          c.fillStyle = g;
          c.fillRect(tx - tw, y - th, tw * 2, th);
          c.beginPath();
          c.ellipse(tx, y - th, tw, tw * 0.35, 0, 0, Math.PI * 2);
          c.fillStyle = f(shade(col, 0.25));
          c.fill();
          c.beginPath();
          c.ellipse(tx, y - th, tw * 0.7, tw * 0.22, 0, 0, Math.PI * 2);
          c.fillStyle = f([30, 20, 26]);
          c.fill();
        }
      } else {
        // soft coral: clusters of puffy polyp heads
        for (let k = 0; k < 26; k++) {
          const a = -Math.PI / 2 + rng.range(-1.1, 1.1);
          const r = size * rng.range(0.1, 0.55);
          const px = x + Math.cos(a) * r;
          const py = y + Math.sin(a) * r * 0.9;
          const pr = size * rng.range(0.06, 0.11);
          const g = c.createRadialGradient(px - pr * 0.3, py - pr * 0.4, pr * 0.1, px, py, pr);
          g.addColorStop(0, f(shade(col, 0.45)));
          g.addColorStop(1, f(shade(col, -0.2)));
          c.fillStyle = g;
          c.beginPath();
          c.arc(px, py, pr, 0, Math.PI * 2);
          c.fill();
        }
      }
    }
  }
}

type FishKind = 'clown' | 'tang' | 'yellow' | 'idol' | 'angel' | 'chromis';

/** A reef fish in side view; `fog` mixes it towards the water colour for distance. */
export function reefFish(c: Ctx, rng: Rng, x: number, y: number, s: number, dir: number, kind: FishKind, water: RGB, fog: number): void {
  const tallBy: Record<FishKind, number> = { clown: 0.5, tang: 0.62, yellow: 0.9, idol: 0.95, angel: 0.78, chromis: 0.5 };
  const baseBy: Record<FishKind, RGB> = {
    clown: [255, 118, 24], tang: [32, 86, 226], yellow: [255, 214, 30], idol: [246, 240, 214], angel: [250, 170, 40], chromis: [80, 190, 230],
  };
  const tall = tallBy[kind];
  const base = baseBy[kind];
  const f = (col: RGB, a = 1) => rgba(mix(col, water, fog), a);
  c.save();
  c.translate(x, y);
  c.scale(dir * s, s);
  c.rotate(rng.range(-0.08, 0.08));
  const finCol: RGB = kind === 'tang' ? [255, 210, 40] : kind === 'clown' ? [255, 128, 40] : kind === 'idol' ? [250, 230, 120] : shade(base, -0.05);
  // tail
  c.fillStyle = f(finCol, 0.92);
  c.beginPath();
  c.moveTo(-0.7, -0.1);
  if (kind === 'clown' || kind === 'angel') {
    c.quadraticCurveTo(-1.25, -0.55, -1.2, 0);
    c.quadraticCurveTo(-1.25, 0.55, -0.7, 0.1);
  } else {
    c.lineTo(-1.2, -0.5);
    c.quadraticCurveTo(-1.02, 0, -1.2, 0.5);
    c.lineTo(-0.7, 0.1);
  }
  c.closePath();
  c.fill();
  // dorsal and anal fins
  const dorsalH = kind === 'idol' ? 1.6 : kind === 'yellow' ? 1.2 : 1.05;
  c.fillStyle = f(kind === 'idol' ? [250, 240, 220] : finCol, 0.9);
  c.beginPath();
  c.moveTo(0.45, -tall * 0.8);
  if (kind === 'idol') {
    // long trailing streamer
    c.quadraticCurveTo(0.2, -tall * 1.3, -0.9, -tall * dorsalH);
    c.quadraticCurveTo(-0.3, -tall * 1.0, -0.6, -0.2);
  } else {
    c.quadraticCurveTo(0.05, -tall * dorsalH, -0.55, -tall * dorsalH * 0.7);
    c.lineTo(-0.66, -0.18);
  }
  c.closePath();
  c.fill();
  c.beginPath();
  c.moveTo(0.2, tall * 0.8);
  c.quadraticCurveTo(-0.15, tall * (dorsalH - 0.05), -0.55, tall * 0.6);
  c.lineTo(-0.66, 0.18);
  c.closePath();
  c.fill();
  // body
  const body = new Path2D();
  body.moveTo(1, 0.04);
  body.bezierCurveTo(0.95, -tall * 0.95, -0.3, -tall * 1.02, -0.74, -0.13);
  body.lineTo(-0.74, 0.13);
  body.bezierCurveTo(-0.3, tall * 1.0, 0.9, tall * 0.85, 1, 0.04);
  body.closePath();
  const g = c.createLinearGradient(0, -tall, 0, tall);
  g.addColorStop(0, f(shade(base, -0.3)));
  g.addColorStop(0.45, f(base));
  g.addColorStop(1, f(shade(base, 0.25)));
  c.fillStyle = g;
  c.fill(body);
  c.save();
  c.clip(body);
  if (kind === 'clown') {
    // three white bands with black edges
    for (const [bx, bw] of [[0.5, 0.16], [0.0, 0.2], [-0.62, 0.12]] as [number, number][]) {
      c.fillStyle = f([18, 14, 12]);
      c.beginPath();
      c.ellipse(bx, 0, bw + 0.035, 1.2, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = f([255, 255, 250]);
      c.beginPath();
      c.ellipse(bx, 0, bw, 1.2, 0, 0, Math.PI * 2);
      c.fill();
    }
  } else if (kind === 'tang') {
    // dark palette-shaped sweep along the back
    c.fillStyle = f([10, 14, 40]);
    c.beginPath();
    c.moveTo(0.6, -tall * 0.55);
    c.bezierCurveTo(0.1, -tall * 0.1, -0.3, -tall * 0.15, -0.75, -0.05);
    c.lineTo(-0.75, 0.12);
    c.bezierCurveTo(-0.35, 0.12, 0.0, tall * 0.25, 0.25, 0.0);
    c.bezierCurveTo(0.0, -tall * 0.2, -0.3, -tall * 0.6, 0.6, -tall * 0.55);
    c.fill();
    c.beginPath();
    c.ellipse(0.1, -tall * 0.55, 0.5, 0.12, -0.1, 0, Math.PI * 2);
    c.fill();
  } else if (kind === 'idol') {
    // two broad black bands and a yellow rear
    c.fillStyle = f([250, 214, 70]);
    c.fillRect(-1, -2, 0.55, 4);
    c.fillStyle = f([16, 14, 14]);
    c.beginPath();
    c.moveTo(0.62, -2);
    c.lineTo(0.95, -2);
    c.lineTo(0.75, 2);
    c.lineTo(0.38, 2);
    c.fill();
    c.beginPath();
    c.moveTo(-0.1, -2);
    c.lineTo(-0.42, -2);
    c.lineTo(-0.52, 2);
    c.lineTo(-0.2, 2);
    c.fill();
  } else if (kind === 'angel') {
    // vertical bands, white edged with dark blue
    for (let k = 0; k < 6; k++) {
      const bx = 0.6 - k * 0.24;
      c.strokeStyle = f([20, 30, 90]);
      c.lineWidth = 0.08;
      c.beginPath();
      c.moveTo(bx, -1);
      c.quadraticCurveTo(bx - 0.12, 0, bx, 1);
      c.stroke();
      c.strokeStyle = f([240, 248, 255]);
      c.lineWidth = 0.035;
      c.stroke();
    }
  } else if (kind === 'yellow') {
    disc(c, -0.66, 0, 0.05, f([255, 255, 255]));
  }
  // soft top light and scale shimmer
  const hl = c.createRadialGradient(0.2, -tall * 0.5, 0, 0.2, -tall * 0.4, 0.8);
  hl.addColorStop(0, 'rgba(255,255,255,0.28)');
  hl.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = hl;
  c.fill(body);
  // gill line
  c.strokeStyle = f(shade(base, -0.4), 0.5);
  c.lineWidth = 0.03;
  c.beginPath();
  c.arc(0.95, 0.0, 0.42, Math.PI * 0.75, Math.PI * 1.25);
  c.stroke();
  c.restore();
  // pectoral fin, translucent
  c.fillStyle = f(finCol, 0.55);
  c.beginPath();
  c.ellipse(0.38, 0.12, 0.2, 0.07, 0.6, 0, Math.PI * 2);
  c.fill();
  // eye: gold ring, dark pupil, catchlight
  disc(c, 0.68, -0.12, 0.1, f(kind === 'idol' ? [40, 30, 20] : [240, 200, 90]));
  disc(c, 0.69, -0.12, 0.065, f([10, 10, 14]));
  disc(c, 0.71, -0.15, 0.022, 'rgba(255,255,255,0.9)');
  if (kind === 'idol') disc(c, 0.98, 0.04, 0.06, f([250, 140, 40]));
  c.restore();
}

export function tropicalFish(c: Ctx, W: number, H: number, rng: Rng): void {
  const hue = rng.range(186, 200);
  const water = hslRgb(hue + 8, 70, 34);
  fillSky(c, W, H, [[0, rgba(hslRgb(hue - 6, 70, 66))], [0.45, rgba(hslRgb(hue + 4, 75, 42))], [1, rgba(hslRgb(hue + 14, 80, 20))]]);
  // shimmering surface far above
  const n = new Noise2D(rng);
  paintField(c, W, H, (u, v) => {
    const k = Math.pow(1 - Math.abs(n.noise(u * 14 + n.noise(u * 3, v * 20), v * 60)), 6);
    return [230, 250, 255, k * Math.max(0, 1 - v / 0.12) * 0.6];
  }, 900, { x: 0, y: 0, w: W, h: H * 0.14 });
  lightRays(c, rng, W, H, W * rng.range(0.3, 0.7), -H * 0.1, [210, 250, 255], 11, 0.11);
  // a distant school of chromis in the blue
  const sx = W * rng.range(0.2, 0.8);
  const sy = H * rng.range(0.22, 0.4);
  for (let i = 0; i < 70; i++) {
    reefFish(c, rng, sx + rng.gauss() * W * 0.12, sy + rng.gauss() * H * 0.05, W * 0.007, 1, 'chromis', water, 0.55);
  }
  drawReefBed(c, W, H, rng, 0.62, water);
  // the reef's residents, far ones smaller and bluer
  const kinds: FishKind[] = ['clown', 'tang', 'yellow', 'idol', 'angel'];
  const k = rng.int(9, 13);
  const fish: { x: number; y: number; s: number }[] = [];
  for (let i = 0; i < k; i++) {
    let fx = 0;
    let fy = 0;
    let fs = 0;
    for (let t = 0; t < 14; t++) {
      fs = W * rng.range(0.022, 0.065);
      fx = W * rng.range(0.06, 0.94);
      fy = H * rng.range(0.14, 0.78);
      if (fish.every((o) => Math.hypot(fx - o.x, (fy - o.y) * 1.6) > (fs + o.s) * 1.6)) break;
    }
    fish.push({ x: fx, y: fy, s: fs });
  }
  fish.sort((a, b) => a.s - b.s);
  const dir = rng.sign();
  for (const o of fish) {
    const fog = Math.max(0, 0.45 - (o.s / W) * 7);
    reefFish(c, rng, o.x, o.y, o.s, rng.chance(0.75) ? dir : -dir, rng.pick(kinds), water, fog);
  }
  // drifting particles and a few rising bubbles
  sparkles(c, rng, W, H, 160, [220, 250, 255], 0.2, 0.9);
  for (let i = 0; i < 24; i++) {
    const bx = W * rng.next();
    const by = H * rng.range(0.1, 0.7);
    const br = W * rng.range(0.002, 0.006);
    c.strokeStyle = 'rgba(230,250,255,0.6)';
    c.lineWidth = Math.max(1, br * 0.25);
    c.beginPath();
    c.arc(bx, by, br, 0, Math.PI * 2);
    c.stroke();
    disc(c, bx - br * 0.35, by - br * 0.35, br * 0.25, 'rgba(255,255,255,0.7)');
  }
  glow(c, W * 0.5, 0, W * 0.6, [200, 245, 255], 0.12);
  grain(c, W, H, 0.035, 21);
  vignette(c, W, H, 0.35);
}
