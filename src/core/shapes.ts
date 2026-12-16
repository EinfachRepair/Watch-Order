/**
 * Jigsaw cut geometry: every inner edge gets its own randomised tab curve,
 * so each piece has an individual, real jigsaw shape. Pure math (no DOM) –
 * the renderer turns the cubic segments into Path2D objects.
 */
import { Rng } from './rng';

/** Flat list: x0,y0 then (c1x,c1y,c2x,c2y,x,y) per cubic segment. */
export type Curve = Float64Array;

export const SIDE_TOP = 0;
export const SIDE_RIGHT = 1;
export const SIDE_BOTTOM = 2;
export const SIDE_LEFT = 3;

/** Neighbour offset per side [dc, dr] */
export const SIDE_DELTA: [number, number][] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

export interface Geometry {
  cols: number;
  rows: number;
  width: number;
  height: number;
  pw: number;
  ph: number;
  /** unit for tab size (smaller side of a piece) */
  unit: number;
  /** sprite padding around the piece rectangle so tabs fit */
  pad: number;
  hEdges: Curve[]; // (rows+1)*cols, left → right
  vEdges: Curve[]; // rows*(cols+1), top → bottom
  /** per piece*4+side: 1 = tab, -1 = blank, 0 = flat border */
  sideType: Int8Array;
}

function straight(x0: number, y0: number, x1: number, y1: number): Curve {
  const dx = x1 - x0;
  const dy = y1 - y0;
  return new Float64Array([x0, y0, x0 + dx / 3, y0 + dy / 3, x0 + (2 * dx) / 3, y0 + (2 * dy) / 3, x1, y1]);
}

/**
 * Builds one tab edge from (x0,y0) along a unit direction with length L.
 * sign = +1 → knob points to the right-hand normal (+perp).
 */
function tabEdge(
  rng: Rng,
  x0: number,
  y0: number,
  ax: number,
  ay: number,
  L: number,
  u: number,
  sign: number,
  variance: number,
): Curve {
  const j = 0.015 + 0.055 * variance;
  const t = 0.098 + rng.range(-0.012, 0.012) * (0.5 + variance);
  const a = rng.range(-j, j);
  const b = rng.range(-j, j) * 0.9;
  const c = rng.range(-j, j) * 0.6;
  const d = rng.range(-j, j);
  const e = rng.range(-j, j);
  const T = t * u;
  const cx = L * (0.5 + b * (u / L));
  // along, perp pairs
  const pts: [number, number][] = [
    [0, 0],
    [0.2 * L, a * u],
    [cx + d * u, -T + c * u],
    [cx - T, T + c * u],
    [cx - 2 * T - d * u, 3 * T + c * u],
    [cx + 2 * T - d * u, 3 * T + c * u],
    [cx + T, T + c * u],
    [cx + d * u, -T + c * u],
    [0.8 * L, e * u],
    [L, 0],
  ];
  // right-hand normal of direction (ax, ay) in y-down screen coords
  const nx = -ay * sign;
  const ny = ax * sign;
  const out = new Float64Array(pts.length * 2);
  for (let i = 0; i < pts.length; i++) {
    const [al, pe] = pts[i];
    out[i * 2] = x0 + ax * al + nx * pe;
    out[i * 2 + 1] = y0 + ay * al + ny * pe;
  }
  return out;
}

export function buildGeometry(
  cols: number,
  rows: number,
  width: number,
  height: number,
  seed: number,
  variance = 0.5,
): Geometry {
  const rng = new Rng(seed ^ 0x51f15e);
  const pw = width / cols;
  const ph = height / rows;
  const unit = Math.min(pw, ph);
  const pad = Math.ceil(unit * 0.36) + 3;
  const hEdges: Curve[] = [];
  const vEdges: Curve[] = [];
  const sideType = new Int8Array(cols * rows * 4);

  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x0 = c * pw;
      const y0 = r * ph;
      if (r === 0 || r === rows) {
        hEdges.push(straight(x0, y0, x0 + pw, y0));
      } else {
        const s = rng.sign();
        hEdges.push(tabEdge(rng, x0, y0, 1, 0, pw, unit, s, variance));
        // knob along +y (s=+1) → tab for the piece above (its bottom side), blank for piece below (top side)
        sideType[((r - 1) * cols + c) * 4 + SIDE_BOTTOM] = s;
        sideType[(r * cols + c) * 4 + SIDE_TOP] = -s;
      }
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const x0 = c * pw;
      const y0 = r * ph;
      if (c === 0 || c === cols) {
        vEdges.push(straight(x0, y0, x0, y0 + ph));
      } else {
        // direction (0,1); right-hand normal for sign=+1 is (-1,0) → knob into the left piece
        const s = rng.sign();
        vEdges.push(tabEdge(rng, x0, y0, 0, 1, ph, unit, s, variance));
        sideType[(r * cols + c - 1) * 4 + SIDE_RIGHT] = -s;
        sideType[(r * cols + c) * 4 + SIDE_LEFT] = s;
      }
    }
  }
  return { cols, rows, width, height, pw, ph, unit, pad, hEdges, vEdges, sideType };
}

export function reverseCurve(cv: Curve): Curve {
  const n = (cv.length - 2) / 6;
  const out = new Float64Array(cv.length);
  // points in order: P0, then per seg C1, C2, P
  const pts: number[][] = [[cv[0], cv[1]]];
  for (let i = 0; i < n; i++) {
    const o = 2 + i * 6;
    pts.push([cv[o], cv[o + 1]], [cv[o + 2], cv[o + 3]], [cv[o + 4], cv[o + 5]]);
  }
  pts.reverse();
  for (let i = 0; i < pts.length; i++) {
    out[i * 2] = pts[i][0];
    out[i * 2 + 1] = pts[i][1];
  }
  return out;
}

/** The four oriented side curves of a piece in clockwise order (top, right, bottom, left). */
export function pieceSides(g: Geometry, col: number, row: number): Curve[] {
  const top = g.hEdges[row * g.cols + col];
  const right = g.vEdges[row * (g.cols + 1) + col + 1];
  const bottom = reverseCurve(g.hEdges[(row + 1) * g.cols + col]);
  const left = reverseCurve(g.vEdges[row * (g.cols + 1) + col]);
  return [top, right, bottom, left];
}

/** Calls the sink with moveTo/bezierCurveTo commands describing the closed piece outline. */
export function tracePiece(
  g: Geometry,
  col: number,
  row: number,
  sink: { moveTo(x: number, y: number): void; bezierCurveTo(a: number, b: number, c: number, d: number, e: number, f: number): void; closePath(): void },
  dx = 0,
  dy = 0,
): void {
  const sides = pieceSides(g, col, row);
  sink.moveTo(sides[0][0] + dx, sides[0][1] + dy);
  for (const cv of sides) {
    for (let o = 2; o < cv.length; o += 6) {
      sink.bezierCurveTo(cv[o] + dx, cv[o + 1] + dy, cv[o + 2] + dx, cv[o + 3] + dy, cv[o + 4] + dx, cv[o + 5] + dy);
    }
  }
  sink.closePath();
}

function bez(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const m = 1 - t;
  return m * m * m * p0 + 3 * m * m * t * p1 + 3 * m * t * t * p2 + t * t * t * p3;
}

/**
 * Shape signature of an oriented side: sampled points in the side's local frame
 * (along ∈ [0,1], outward perpendicular in units of the piece unit).
 * Two sides fit together when sigB[k] ≈ (1 - sigA[K-1-k].along, -sigA[K-1-k].perp).
 */
export function sideSignature(g: Geometry, col: number, row: number, side: number, samplesPerSeg = 4): Float32Array {
  const cv = pieceSides(g, col, row)[side];
  const n = (cv.length - 2) / 6;
  const x0 = cv[0];
  const y0 = cv[1];
  const x1 = cv[cv.length - 2];
  const y1 = cv[cv.length - 1];
  const L = Math.hypot(x1 - x0, y1 - y0);
  const ax = (x1 - x0) / L;
  const ay = (y1 - y0) / L;
  // outward normal for clockwise traversal in y-down coords
  const ox = ay;
  const oy = -ax;
  const segs = n === 1 ? 3 : n; // straight edges are sampled with the same count as tab edges
  const total = segs * samplesPerSeg + 1;
  const out = new Float32Array(total * 2);
  let k = 0;
  const sampleAt = (px: number, py: number) => {
    out[k * 2] = ((px - x0) * ax + (py - y0) * ay) / L;
    out[k * 2 + 1] = ((px - x0) * ox + (py - y0) * oy) / g.unit;
    k++;
  };
  if (n === 1) {
    for (let i = 0; i < total; i++) {
      const t = i / (total - 1);
      sampleAt(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
    }
    return out;
  }
  sampleAt(x0, y0);
  for (let s = 0; s < n; s++) {
    const o = 2 + s * 6;
    const px = cv[o - 2];
    const py = cv[o - 1];
    for (let i = 1; i <= samplesPerSeg; i++) {
      const t = i / samplesPerSeg;
      sampleAt(bez(px, cv[o], cv[o + 2], cv[o + 4], t), bez(py, cv[o + 1], cv[o + 3], cv[o + 5], t));
    }
  }
  return out;
}

/** Mismatch between two side signatures (0 = perfect fit). */
export function signatureMismatch(a: Float32Array, b: Float32Array): number {
  const K = a.length / 2;
  if (b.length !== a.length) return 99;
  let sum = 0;
  for (let k = 0; k < K; k++) {
    const j = K - 1 - k;
    const da = b[k * 2] - (1 - a[j * 2]);
    const dp = b[k * 2 + 1] + a[j * 2 + 1];
    sum += da * da + dp * dp;
  }
  return Math.sqrt(sum / K);
}
