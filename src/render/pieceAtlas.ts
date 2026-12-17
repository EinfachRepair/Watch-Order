/**
 * Renders every piece once into texture atlas pages: image cut to the piece outline plus a
 * bevel (lit upper-left edge, shaded lower-right edge) so pieces look like real cardboard.
 * A second, half-resolution atlas holds soft drop-shadow silhouettes.
 */
import { type Geometry, tracePiece } from '../core/shapes';
import { type AnyCanvas, makeCanvas, ctx2d } from '../art/kit';

export interface PieceAtlas {
  geo: Geometry;
  pages: AnyCanvas[];
  shadowPages: AnyCanvas[];
  cellW: number; // world units
  cellH: number;
  perRow: number;
  perPage: number;
  /** atlas pixels per world unit */
  res: number;
  shadowRes: number;
  paths: Path2D[];
  image: AnyCanvas;
}

const PAGE = 4096;

export function piecePath(g: Geometry, p: number): Path2D {
  const path = new Path2D();
  tracePiece(g, p % g.cols, Math.floor(p / g.cols), path);
  return path;
}

/**
 * Largest atlas resolution (≤ 1) that keeps the piece pages within `budgetPx` pixels.
 * Phones and tablets get a smaller budget so WebViews stay below their canvas-memory limits.
 */
export function atlasResForBudget(geo: Geometry, budgetPx: number): number {
  const need = geo.cols * geo.rows * (geo.pw + geo.pad * 2) * (geo.ph + geo.pad * 2);
  return Math.min(1, Math.sqrt(budgetPx / Math.max(1, need)));
}

/** Builds the atlas progressively (yielding to the UI) and reports progress 0..1. */
export async function buildAtlas(
  image: AnyCanvas,
  geo: Geometry,
  onProgress?: (f: number) => void,
  maxRes = 1,
): Promise<PieceAtlas> {
  const n = geo.cols * geo.rows;
  const cellW = geo.pw + geo.pad * 2;
  const cellH = geo.ph + geo.pad * 2;
  // keep atlas pages within limits for very large images
  const res = Math.min(maxRes, 1);
  const perRow = Math.max(1, Math.floor(PAGE / Math.ceil(cellW * res)));
  const perCol = Math.max(1, Math.floor(PAGE / Math.ceil(cellH * res)));
  const perPage = perRow * perCol;
  const pageCount = Math.ceil(n / perPage);
  // shadows are soft silhouettes: a third of the piece resolution is indistinguishable and saves memory
  const shadowRes = res * 0.34;
  const pages: AnyCanvas[] = [];
  const shadowPages: AnyCanvas[] = [];
  for (let i = 0; i < pageCount; i++) {
    const count = Math.min(perPage, n - i * perPage);
    const rows = Math.ceil(count / perRow);
    const cols = Math.min(perRow, count);
    pages.push(makeCanvas(Math.ceil(cols * cellW * res), Math.ceil(rows * cellH * res)));
    shadowPages.push(makeCanvas(Math.ceil(cols * cellW * shadowRes), Math.ceil(rows * cellH * shadowRes)));
  }
  const paths: Path2D[] = [];
  for (let p = 0; p < n; p++) paths.push(piecePath(geo, p));

  const bevel = Math.max(1, geo.unit * 0.028);
  const chunk = 24;
  for (let p = 0; p < n; p++) {
    const page = Math.floor(p / perPage);
    const idx = p % perPage;
    const cx = (idx % perRow) * cellW;
    const cy = Math.floor(idx / perRow) * cellH;
    const col = p % geo.cols;
    const row = Math.floor(p / geo.cols);
    const ox = cx + geo.pad - col * geo.pw; // local image coords → cell coords
    const oy = cy + geo.pad - row * geo.ph;
    const path = paths[p];

    const ctx = ctx2d(pages[page]);
    ctx.save();
    ctx.setTransform(res, 0, 0, res, ox * res, oy * res);
    ctx.save();
    ctx.clip(path);
    const sx = Math.max(0, col * geo.pw - geo.pad);
    const sy = Math.max(0, row * geo.ph - geo.pad);
    const sw = Math.min(geo.width - sx, cellW);
    const sh = Math.min(geo.height - sy, cellH);
    ctx.drawImage(image as CanvasImageSource, sx, sy, sw, sh, sx, sy, sw, sh);
    // bevel: highlight upper-left, shade lower-right (soft via several strokes)
    for (let k = 3; k >= 1; k--) {
      const w = bevel * k * 0.9;
      ctx.lineWidth = w;
      ctx.save();
      ctx.translate(bevel * 0.8, bevel * 0.8);
      ctx.strokeStyle = `rgba(255,255,255,${0.11 / k + 0.03})`;
      ctx.stroke(path);
      ctx.restore();
      ctx.save();
      ctx.translate(-bevel * 0.8, -bevel * 0.8);
      ctx.strokeStyle = `rgba(0,0,0,${0.16 / k + 0.04})`;
      ctx.stroke(path);
      ctx.restore();
    }
    ctx.restore();
    // crisp cut line
    ctx.lineWidth = Math.max(0.6, bevel * 0.35);
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.stroke(path);
    ctx.restore();

    const sctx = ctx2d(shadowPages[page]);
    sctx.save();
    sctx.setTransform(shadowRes, 0, 0, shadowRes, ox * shadowRes, oy * shadowRes);
    sctx.shadowColor = 'rgba(0,0,0,0.9)';
    sctx.shadowBlur = Math.max(2, geo.unit * 0.08 * shadowRes);
    sctx.fillStyle = 'rgba(0,0,0,0.55)';
    sctx.fill(path);
    sctx.restore();

    if (p % chunk === chunk - 1) {
      onProgress?.((p + 1) / n);
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  onProgress?.(1);
  return { geo, pages, shadowPages, cellW, cellH, perRow, perPage, res, shadowRes, paths, image };
}

export function atlasSlot(a: PieceAtlas, p: number): { page: number; x: number; y: number } {
  const page = Math.floor(p / a.perPage);
  const idx = p % a.perPage;
  return { page, x: (idx % a.perRow) * a.cellW, y: Math.floor(idx / a.perRow) * a.cellH };
}
