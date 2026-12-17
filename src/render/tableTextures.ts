/** Procedural, seamless table surfaces (wood, felt, slate, marble …). */
import { Rng } from '../core/rng';
import { type AnyCanvas, makeCanvas, ctx2d, Noise2D, type RGB, mix, hex } from '../art/kit';

export interface TableDef {
  id: string;
  name: { de: string; en: string };
  unlockLevel: number; // player level needed
  price: number; // coins (0 = free once unlocked)
  base: string;
}

export const TABLES: TableDef[] = [
  { id: 'oak', name: { de: 'Eichenholz', en: 'Oak' }, unlockLevel: 1, price: 0, base: '#a87a4f' },
  { id: 'felt', name: { de: 'Grüner Filz', en: 'Green Felt' }, unlockLevel: 1, price: 0, base: '#1f5a3d' },
  { id: 'walnut', name: { de: 'Nussbaum', en: 'Walnut' }, unlockLevel: 3, price: 150, base: '#5a3b26' },
  { id: 'slate', name: { de: 'Schiefer', en: 'Slate' }, unlockLevel: 5, price: 250, base: '#33383f' },
  { id: 'navy', name: { de: 'Nachtblauer Samt', en: 'Midnight Velvet' }, unlockLevel: 8, price: 350, base: '#1a2342' },
  { id: 'marble', name: { de: 'Marmor', en: 'Marble' }, unlockLevel: 12, price: 500, base: '#dcd8d2' },
  { id: 'cork', name: { de: 'Kork', en: 'Cork' }, unlockLevel: 16, price: 600, base: '#b8895a' },
  { id: 'cherry', name: { de: 'Kirschholz', en: 'Cherry Wood' }, unlockLevel: 20, price: 800, base: '#7a3626' },
  { id: 'weekend', name: { de: 'Goldenes Wochenende', en: 'Golden Weekend' }, unlockLevel: 999, price: 0, base: '#4a3a1a' },
];

const cache = new Map<string, AnyCanvas>();

/** The finished texture if it was already painted (on this thread or handed over by the art worker). */
export function cachedTableTexture(id: string): AnyCanvas | undefined {
  return cache.get(id);
}

export function putTableTexture(id: string, tex: AnyCanvas): void {
  cache.set(id, tex);
}

/** Plain colour of a table, shown for the moment its texture is still being painted. */
export function tableBase(id: string): string {
  return TABLES.find((d) => d.id === id)?.base ?? '#6b4a2c';
}

/** Tileable value via 4-corner blending of a noise function. */
const DESIGN = 512;
const RES = 1024;
const K = RES / DESIGN;

function tileable(_size: number, fn: (x: number, y: number) => number): Float32Array {
  const size = RES;
  const f = (x: number, y: number) => fn(x / K, y / K);
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const a = f(x, y) * (1 - u) * (1 - v) + f(x - size, y) * u * (1 - v) + f(x, y - size) * (1 - u) * v + f(x - size, y - size) * u * v;
      const norm = (1 - u) * (1 - v) + u * (1 - v) + (1 - u) * v + u * v;
      // compensate contrast loss in the middle of the tile
      const contrast = 1 / Math.sqrt((1 - u) ** 2 * (1 - v) ** 2 + u ** 2 * (1 - v) ** 2 + (1 - u) ** 2 * v ** 2 + u ** 2 * v ** 2);
      out[y * size + x] = (a / norm) * Math.min(2, contrast) * 0.75;
    }
  }
  return out;
}

function fromField(_size: number, field: Float32Array, color: (t: number, x: number, y: number) => RGB): AnyCanvas {
  const size = RES;
  const c = makeCanvas(size, size);
  const ctx = ctx2d(c);
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const col = color(field[i], (i % size) / K, Math.floor(i / size) / K);
    img.data[i * 4] = col[0];
    img.data[i * 4 + 1] = col[1];
    img.data[i * 4 + 2] = col[2];
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export function tableTexture(id: string): AnyCanvas {
  const hit = cache.get(id);
  if (hit) return hit;
  const size = DESIGN;
  const rng = new Rng(id.length * 977 + id.charCodeAt(0));
  const n = new Noise2D(rng);
  let tex: AnyCanvas;
  const wood = (dark: RGB, light: RGB, planks: number) => {
    const s = size / planks;
    const f = tileable(size, (x, y) => {
      const plank = Math.floor(((y % size) + size) % size / s);
      const g = n.fbm(x / 160 + plank * 7.3, y / 18, 4);
      return Math.sin((y / 6 + g * 9 + plank * 3) * 1.1) * 0.5 + g;
    });
    return fromField(size, f, (t, x, y) => {
      let col = mix(dark, light, 0.5 + t * 0.45);
      const gap = y % s;
      if (gap < 1.4) col = mix(col, [0, 0, 0], 0.5 - gap * 0.18);
      const fine = n.noise(x / 2, y / 40) * 0.06;
      return mix(col, fine > 0 ? [255, 240, 220] : [0, 0, 0], Math.abs(fine));
    });
  };
  switch (id) {
    case 'felt':
    case 'navy': {
      const base = id === 'felt' ? hex('#1f5a3d') : hex('#1a2342');
      const f = tileable(size, (x, y) => n.fbm(x / 90, y / 90, 4) * 0.6 + n.noise(x / 1.5, y / 1.5) * 0.4);
      tex = fromField(size, f, (t) => mix(base, t > 0 ? [255, 255, 255] : [0, 0, 0], Math.abs(t) * 0.12));
      break;
    }
    case 'walnut':
      tex = wood(hex('#2e1a10'), hex('#7a5236'), 4);
      break;
    case 'cherry':
      tex = wood(hex('#3d140c'), hex('#a24a32'), 5);
      break;
    case 'slate': {
      const f = tileable(size, (x, y) => n.fbm(x / 120, y / 60, 5) + n.noise(x / 3, y / 3) * 0.15);
      tex = fromField(size, f, (t) => mix(hex('#262a30'), hex('#4b525c'), 0.5 + t * 0.6));
      break;
    }
    case 'marble': {
      const f = tileable(size, (x, y) => {
        const w = n.fbm(x / 150, y / 150, 5);
        return Math.pow(1 - Math.abs(Math.sin((x / 90 + y / 140 + w * 4) * 1.3)), 10) + n.fbm(x / 40, y / 40, 3) * 0.1;
      });
      tex = fromField(size, f, (t) => mix(hex('#ece8e2'), hex('#8a8680'), Math.min(1, Math.max(0, t))));
      break;
    }
    case 'cork': {
      const f = tileable(size, (x, y) => n.noise(x / 3, y / 3) * 0.6 + n.fbm(x / 40, y / 40, 3) * 0.4);
      tex = fromField(size, f, (t) => mix(hex('#8c5f35'), hex('#d4a774'), 0.5 + t * 0.9));
      break;
    }
    case 'weekend': {
      const f = tileable(size, (x, y) => n.fbm(x / 60, y / 60, 5));
      tex = fromField(size, f, (t, x, y) => {
        const diamond = (Math.abs(((x + y) % 64) - 32) < 1 || Math.abs(((x - y + 512) % 64) - 32) < 1) ? 0.35 : 0;
        return mix(mix(hex('#2b2112'), hex('#5b4520'), 0.5 + t * 0.7), [230, 190, 100], diamond);
      });
      break;
    }
    case 'oak':
    default:
      tex = wood(hex('#6e4a2c'), hex('#c69a6a'), 4);
  }
  cache.set(id, tex);
  return tex;
}
