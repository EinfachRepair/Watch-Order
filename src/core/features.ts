import type { AIFeatures } from './ai';
import { type Geometry, sideSignature } from './shapes';

export type ColorSampler = (x: number, y: number) => [number, number, number];

/**
 * Builds what the AI "sees": outline signatures and colours sampled just inside each side
 * (clockwise order, so partners compare reversed).
 */
export function buildFeatures(g: Geometry, sample: ColorSampler, K = 6): AIFeatures {
  const n = g.cols * g.rows;
  const sig: Float32Array[] = new Array(n * 4);
  const colors = new Float32Array(n * 4 * K * 3);
  const inset = Math.max(1.5, g.unit * 0.06);
  for (let p = 0; p < n; p++) {
    const c = p % g.cols;
    const r = Math.floor(p / g.cols);
    const x0 = c * g.pw;
    const y0 = r * g.ph;
    const x1 = x0 + g.pw;
    const y1 = y0 + g.ph;
    for (let s = 0; s < 4; s++) {
      sig[p * 4 + s] = sideSignature(g, c, r, s);
      for (let k = 0; k < K; k++) {
        const f = 0.12 + (0.76 * k) / (K - 1);
        let x: number;
        let y: number;
        if (s === 0) [x, y] = [x0 + f * g.pw, y0 + inset];
        else if (s === 1) [x, y] = [x1 - inset, y0 + f * g.ph];
        else if (s === 2) [x, y] = [x1 - f * g.pw, y1 - inset];
        else [x, y] = [x0 + inset, y1 - f * g.ph];
        const [cr, cg, cb] = sample(x, y);
        const o = ((p * 4 + s) * K + k) * 3;
        colors[o] = cr;
        colors[o + 1] = cg;
        colors[o + 2] = cb;
      }
    }
  }
  return { sig, sideType: g.sideType, colors, K };
}
