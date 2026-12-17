/**
 * Colour sorting for the sort boxes: groups pieces by their average colour.
 * Works in Oklab (perceptually uniform) with a deterministic k-means.
 */

export type RGB = [number, number, number]; // 0..1, sRGB

function lin(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function oklab([r, g, b]: RGB): RGB {
  const R = lin(r), G = lin(g), B = lin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function d2(a: RGB, b: RGB): number {
  // lightness differences matter a bit less than hue differences when sorting puzzle pieces
  const dl = (a[0] - b[0]) * 0.8;
  return dl * dl + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
}

/**
 * Assigns each colour to one of `k` clusters. Clusters are ordered by hue
 * (greys/neutral clusters last, dark to light), so box order is predictable.
 * No cluster gets more than `balance` × the average size, so one dominant colour
 * (sky, water) is split by shade instead of filling a single box.
 * Returns the cluster index per input colour.
 */
export function clusterColors(colors: RGB[], k: number, balance = 1.4): number[] {
  const n = colors.length;
  if (n === 0) return [];
  k = Math.max(1, Math.min(k, n));
  const pts = colors.map(oklab);
  // deterministic farthest-point initialisation, starting from the colour closest to the mean
  const mean: RGB = [0, 0, 0];
  for (const p of pts) for (let i = 0; i < 3; i++) mean[i] += p[i] / n;
  let first = 0;
  for (let i = 1; i < n; i++) if (d2(pts[i], mean) < d2(pts[first], mean)) first = i;
  const centers: RGB[] = [[...pts[first]] as RGB];
  const best = pts.map((p) => d2(p, centers[0]));
  while (centers.length < k) {
    let far = 0;
    for (let i = 1; i < n; i++) if (best[i] > best[far]) far = i;
    if (best[far] === 0) break; // fewer distinct colours than clusters
    centers.push([...pts[far]] as RGB);
    for (let i = 0; i < n; i++) best[i] = Math.min(best[i], d2(pts[i], centers[centers.length - 1]));
  }
  const K = centers.length;
  const cap = Math.max(1, Math.ceil((n / K) * balance));
  const assign = new Array<number>(n).fill(-1);
  const dist = new Float64Array(n * K);
  const order = Array.from({ length: n }, (_, i) => i);
  const fill = new Array<number>(K);
  for (let iter = 0; iter < 16; iter++) {
    let changed = false;
    // capacity-constrained assignment: points that care most about their best cluster pick first
    const regret = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let b1 = Infinity, b2 = Infinity;
      for (let c = 0; c < K; c++) {
        const d = (dist[i * K + c] = d2(pts[i], centers[c]));
        if (d < b1) { b2 = b1; b1 = d; } else if (d < b2) b2 = d;
      }
      regret[i] = K > 1 ? b2 - b1 : 0;
    }
    order.sort((a, b) => regret[b] - regret[a] || a - b);
    fill.fill(0);
    for (const i of order) {
      let bi = -1;
      let bd = Infinity;
      for (let c = 0; c < K; c++) {
        const d = dist[i * K + c];
        if (fill[c] < cap && d < bd) { bd = d; bi = c; }
      }
      fill[bi]++;
      if (assign[i] !== bi) { assign[i] = bi; changed = true; }
    }
    const sum = centers.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < n; i++) {
      const s = sum[assign[i]];
      s[0] += pts[i][0]; s[1] += pts[i][1]; s[2] += pts[i][2]; s[3]++;
    }
    sum.forEach((s, c) => { if (s[3]) centers[c] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
    if (!changed && iter > 0) break;
  }
  // order: chromatic clusters by hue angle, then neutral ones dark → light
  const key = (c: RGB) => (Math.hypot(c[1], c[2]) > 0.035 ? (Math.atan2(c[2], c[1]) + 2 * Math.PI) % (2 * Math.PI) : 10 + c[0]);
  const byHue = centers.map((c, i) => [key(c), i] as [number, number]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const rank = new Array<number>(K);
  byHue.forEach((ci, r) => (rank[ci] = r));
  return assign.map((a) => rank[a]);
}
