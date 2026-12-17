/**
 * Interactive puzzle table: camera (pan/zoom), mouse + touch input (drag, pinch, tap‑to‑rotate,
 * second-finger rotate, wheel), snapping feedback animations and efficient atlas rendering.
 */
import type { PuzzleModel, DropResult, Group } from '../core/puzzle';
import { type PieceAtlas, atlasSlot } from './pieceAtlas';
import { cachedTableTexture, tableBase } from './tableTextures';
import { loadTableTexture } from './images';
import { makeCanvas, ctx2d, type AnyCanvas } from '../art/kit';

/** ms without a scale change after which a zoom gesture counts as finished and the table is repainted sharp */
const SETTLE_MS = 160;
const COS = [1, 0, -1, 0];
const SIN = [0, 1, 0, -1];

export interface TableViewOptions {
  interactive: boolean;
  onPick?(groupId: number): void;
  onDrop?(groupId: number, result: DropResult): void;
  onRotate?(groupId: number): void;
  onDragMove?(groupId: number, x: number, y: number): void;
  /** returns a sort-box index when the pointer is over a box element */
  dropTarget?(clientX: number, clientY: number): number | null;
  onBoxDrop?(groupId: number, box: number): void;
  onFirstInteraction?(): void;
  /** co-op: when set, releasing a group calls this instead of snapping locally */
  onRelease?(groupId: number): void;
  /** multiplayer: may this group be grabbed? */
  canGrab?(groupId: number): boolean;
  reducedMotion?: boolean;
}

interface Cam {
  s: number;
  x: number;
  y: number;
}

interface Tween {
  dx: number;
  dy: number;
  t0: number;
  dur: number;
}

interface Drag {
  groupId: number;
  pointerId: number;
  offX: number;
  offY: number;
  startX: number;
  startY: number;
  t0: number;
  moved: boolean;
}

interface MipLevel {
  pages: CanvasImageSource[];
  shadowPages: CanvasImageSource[];
  res: number;
  shadowRes: number;
}

/** Downscaled copies of the atlas pages, shared by all views of the same atlas. */
const mipCache = new WeakMap<PieceAtlas, MipLevel[]>();

function halve(src: CanvasImageSource & { width: number; height: number }): AnyCanvas {
  const c = makeCanvas(Math.max(1, Math.ceil(src.width / 2)), Math.max(1, Math.ceil(src.height / 2)));
  const x = ctx2d(c);
  x.imageSmoothingEnabled = true;
  // an exact 2:1 bilinear step samples between source pixels, i.e. a 2×2 box filter – the classic
  // mipmap filter, and far cheaper than 'high'
  x.imageSmoothingQuality = 'low';
  x.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

function mipLevel(a: PieceAtlas, k: number): MipLevel {
  let levels = mipCache.get(a);
  if (!levels) {
    levels = [{ pages: a.pages as CanvasImageSource[], shadowPages: a.shadowPages as CanvasImageSource[], res: a.res, shadowRes: a.shadowRes }];
    mipCache.set(a, levels);
  }
  while (levels.length <= k) {
    const prev = levels[levels.length - 1];
    try {
      levels.push({
        pages: prev.pages.map((p) => halve(p as AnyCanvas) as CanvasImageSource),
        shadowPages: prev.shadowPages.map((p) => halve(p as AnyCanvas) as CanvasImageSource),
        res: prev.res / 2,
        shadowRes: prev.shadowRes / 2,
      });
    } catch {
      // out of canvas memory: keep drawing from the finest level we have
      return prev;
    }
  }
  return levels[k];
}

export interface RemoteCursor {
  x: number;
  y: number;
  name: string;
  color: string;
  holding?: number;
}

export class TableView {
  readonly canvas: HTMLCanvasElement;
  /**
   * Layers, bottom to top: `bg` (table texture, repainted only when the camera moves), `lamp`
   * (lamp-light vignette as a CSS gradient, composited by the browser), `canvas` (frame, ghost image
   * and pieces, transparent). Painting the texture and the gradient into one canvas every frame cost
   * as much as all 1000 pieces on software-rendered GPUs.
   */
  private readonly bg: HTMLCanvasElement;
  private readonly bgCtx: CanvasRenderingContext2D;
  private bgState = '';
  private readonly lamp: HTMLDivElement;
  /** draw table, lamp light and pieces into one canvas (previous approach; kept for A/B measurements) */
  private singleLayer = false;
  setSingleLayer(on: boolean): void {
    this.singleLayer = on;
    this.bg.style.display = this.lamp.style.display = on ? 'none' : '';
    this.bgState = '';
    this.layerState = null;
    this.invalidate();
  }
  private ctx: CanvasRenderingContext2D;
  model: PuzzleModel;
  atlas: PieceAtlas;
  cam: Cam = { s: 1, x: 0, y: 0 };
  private dpr = 1;
  private cssW = 1;
  private cssH = 1;
  private raf = 0;
  private lastVersion = -1;
  private dirty = true;
  private tweens = new Map<number, Tween>();
  private flashes: { pieces: number[]; t0: number }[] = [];
  private hints: { pieces: number[]; until: number }[] = [];
  private camTween: { from: Cam; to: Cam; t0: number; dur: number } | null = null;
  private drag: Drag | null = null;
  private pointers = new Map<number, { x: number; y: number }>();
  private pinch: { d: number; mx: number; my: number } | null = null;
  private pan: { id: number; x: number; y: number } | null = null;
  private hitCtx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
  private pattern: CanvasPattern | null = null;
  private tableId = 'oak';
  private interacted = false;
  ghost = false;
  edgesOnly = false;
  showFrame = true;
  /** AI hand or remote players */
  cursors = new Map<string, RemoteCursor>();
  private resizeObs: ResizeObserver | null = null;

  constructor(
    model: PuzzleModel,
    atlas: PieceAtlas,
    private opts: TableViewOptions,
  ) {
    this.model = model;
    this.atlas = atlas;
    this.canvas = document.createElement('canvas');
    this.lamp = document.createElement('div');
    this.lamp.className = 'table-lamp';
    this.lamp.setAttribute('aria-hidden', 'true');
    this.canvas.className = 'table-canvas';
    const ctx = this.canvas.getContext('2d');
    this.bg = document.createElement('canvas');
    this.bg.className = 'table-canvas table-bg';
    this.bg.setAttribute('aria-hidden', 'true');
    const bgCtx = this.bg.getContext('2d', { alpha: false });
    if (!ctx || !bgCtx) throw new Error('no 2d context');
    this.ctx = ctx;
    this.bgCtx = bgCtx;
    this.hitCtx = ctx2d(makeCanvas(1, 1));
    if (opts.interactive) this.bindInput();
  }

  mount(parent: HTMLElement): void {
    parent.appendChild(this.bg);
    parent.appendChild(this.lamp);
    parent.appendChild(this.canvas);
    this.resize();
    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(parent);
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      this.frame();
    };
    this.raf = requestAnimationFrame(loop);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    if (this.settleTimer) clearTimeout(this.settleTimer);
    this.resizeObs?.disconnect();
    this.unbindWindow();
    this.canvas.remove();
    this.lamp.remove();
    this.bg.remove();
  }

  setTable(id: string): void {
    this.tableId = id;
    this.pattern = null;
    this.invalidate();
  }

  invalidate(): void {
    this.dirty = true;
  }

  resize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const r = parent.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.cssW = Math.max(1, r.width);
    this.cssH = Math.max(1, r.height);
    this.canvas.width = Math.round(this.cssW * this.dpr);
    this.canvas.height = Math.round(this.cssH * this.dpr);
    this.canvas.style.width = this.cssW + 'px';
    this.canvas.style.height = this.cssH + 'px';
    this.bg.width = this.canvas.width;
    this.bg.height = this.canvas.height;
    this.bg.style.width = this.canvas.style.width;
    this.bg.style.height = this.canvas.style.height;
    this.bgState = '';
    this.lamp.style.background = `radial-gradient(circle ${Math.round(Math.max(this.cssW, this.cssH) * 0.75)}px at 50% 42%, rgba(255,245,225,0.08), rgba(0,0,0,0.38))`;
    if (!this.interacted) this.fitAll(false);
    this.invalidate();
  }

  // ---------- camera ----------
  screenToWorld(sx: number, sy: number): [number, number] {
    return [(sx - this.cam.x) / this.cam.s, (sy - this.cam.y) / this.cam.s];
  }
  worldToScreen(wx: number, wy: number): [number, number] {
    return [wx * this.cam.s + this.cam.x, wy * this.cam.s + this.cam.y];
  }
  private clientToLocal(clientX: number, clientY: number): [number, number] {
    const r = this.canvas.getBoundingClientRect();
    return [clientX - r.left, clientY - r.top];
  }

  private minScale(): number {
    const b = this.model.tableBounds();
    return Math.min(this.cssW / (b.x1 - b.x0), this.cssH / (b.y1 - b.y0)) * 0.5;
  }
  private maxScale(): number {
    return (Math.min(this.cssW, this.cssH) * 0.45) / this.model.unit;
  }

  zoomAt(sx: number, sy: number, factor: number): void {
    const s = Math.max(this.minScale(), Math.min(this.maxScale(), this.cam.s * factor));
    const [wx, wy] = this.screenToWorld(sx, sy);
    this.cam.s = s;
    this.cam.x = sx - wx * s;
    this.cam.y = sy - wy * s;
    this.camTween = null;
    this.invalidate();
  }

  zoomBy(factor: number): void {
    this.interacted = true;
    this.zoomAt(this.cssW / 2, this.cssH / 2, factor);
  }

  /** Screen margins covered by UI (HUD, toolbar, side panels) that camera fits keep free. */
  insets = { top: 0, right: 0, bottom: 0, left: 0 };

  fitRect(x0: number, y0: number, x1: number, y1: number, animate = true, margin = 0.92): void {
    const { top, right, bottom, left } = this.insets;
    const w = Math.max(120, this.cssW - left - right);
    const h = Math.max(120, this.cssH - top - bottom);
    const s = Math.min(w / (x1 - x0), h / (y1 - y0)) * margin;
    const to = { s, x: left + w / 2 - ((x0 + x1) / 2) * s, y: top + h / 2 - ((y0 + y1) / 2) * s };
    if (animate && !this.opts.reducedMotion) this.camTween = { from: { ...this.cam }, to, t0: performance.now(), dur: 450 };
    else this.cam = to;
    this.invalidate();
  }

  /**
   * Builds the atlas mip level the current camera needs. Call it while a loading screen is still
   * up: otherwise the first frame pays for it and the table visibly stalls.
   */
  warmMips(): void {
    const texelsPerPx = this.atlas.res / (this.cam.s * this.dpr);
    mipLevel(this.atlas, Math.max(0, Math.min(3, Math.floor(Math.log2(texelsPerPx)))));
  }

  fitAll(animate = true): void {
    const b = this.model.tableBounds();
    this.fitRect(b.x0, b.y0, b.x1, b.y1, animate);
  }

  fitBoard(animate = true): void {
    const m = this.model;
    const pad = m.unit * 0.6;
    this.fitRect(m.boardX - pad, m.boardY - pad, m.boardX + m.width + pad, m.boardY + m.height + pad, animate);
  }

  // ---------- effects ----------
  /** Visual-only offset that eases to zero (snap glide, scatter flight). */
  tweenGroup(id: number, dx: number, dy: number, dur = 220, delay = 0): void {
    if (this.opts.reducedMotion) return;
    this.tweens.set(id, { dx, dy, t0: performance.now() + delay, dur });
    this.invalidate();
  }

  flash(pieces: number[]): void {
    if (pieces.length > 80) pieces = pieces.slice(0, 80);
    this.flashes.push({ pieces, t0: performance.now() });
  }

  hint(pieces: number[], ms = 2600): void {
    this.hints.push({ pieces, until: performance.now() + ms });
  }

  /** Scatter "fly-in" animation from the board centre. */
  animateScatter(): void {
    if (this.opts.reducedMotion) return;
    const cx = this.model.boardX + this.model.width / 2;
    const cy = this.model.boardY + this.model.height / 2;
    let i = 0;
    for (const g of this.model.groups.values()) {
      const [px, py] = this.model.pieceWorldCenter(g.pieces[0]);
      this.tweenGroup(g.id, cx - px, cy - py, 650, Math.min(900, i * (900 / this.model.count)));
      i++;
    }
  }

  // ---------- rendering ----------
  private frame(): void {
    const now = performance.now();
    let animating = false;
    if (this.camTween) {
      const t = Math.min(1, (now - this.camTween.t0) / this.camTween.dur);
      const e = 1 - Math.pow(1 - t, 3);
      const { from, to } = this.camTween;
      this.cam = { s: from.s + (to.s - from.s) * e, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e };
      if (t >= 1) this.camTween = null;
      animating = true;
    }
    if (this.tweens.size || this.flashes.length || this.hints.length || this.cursors.size) animating = true;
    if (!animating && !this.dirty && this.lastVersion === this.model.version) return;
    this.lastVersion = this.model.version;
    this.dirty = false;
    this.draw(now);
  }

  private tableRepeatPattern(): CanvasPattern | null {
    if (!this.pattern) {
      const tex = cachedTableTexture(this.tableId);
      if (!tex) {
        // still being painted in the background: plain table colour until it arrives
        const id = this.tableId;
        void loadTableTexture(id).then(() => {
          if (this.tableId === id) this.invalidate();
        });
        return null;
      }
      this.pattern = this.bgCtx.createPattern(tex as CanvasImageSource, 'repeat');
    }
    return this.pattern;
  }

  /**
   * Static layer: every group that is not moving (dragged, held by a friend/AI, gliding) is cached
   * in an offscreen bitmap. Dragging one piece or animating cursors then costs one blit instead of
   * redrawing up to 1000 pieces; panning shifts the bitmap and only paints the uncovered strips.
   */
  private layer: AnyCanvas | null = null;
  private layerBack: AnyCanvas | null = null;
  private layerDisabled = false;
  private layerState: { sig: number; s: number; ox: number; oy: number; w: number; h: number } | null = null;
  /** diagnostics for tests: full static rebuilds / incremental strip updates */
  layerStats = { full: 0, shift: 0, reuse: 0, scaled: 0 };
  /** zoom gesture tracking: while the scale keeps changing, the cached layer is scaled instead of repainted */
  private lastLayerS = 0;
  private lastScaleChange = -1e9;
  private settleTimer: ReturnType<typeof setTimeout> | null = null;

  private staticSig(groups: Group[], dynamic: Set<number>, mipK: number): number {
    let h = 0x811c9dc5 ^ (mipK * 31 + (this.edgesOnly ? 7 : 0));
    const mixIn = (v: number) => {
      h = Math.imul(h ^ (v | 0), 0x01000193);
    };
    for (const g of groups) {
      if (dynamic.has(g.id)) continue;
      mixIn(g.id);
      mixIn(Math.round(g.x * 16));
      mixIn(Math.round(g.y * 16));
      mixIn(g.rot + (g.locked ? 8 : 0));
      mixIn(g.pieces.length);
    }
    mixIn(groups.length);
    return h >>> 0;
  }

  private drawGroup(
    ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
    g: Group, tx: number, ty: number, lifted: boolean, outline: string | null,
    cam: { s: number; x: number; y: number }, mip: MipLevel,
    cull: { x0: number; y0: number; x1: number; y1: number },
  ): void {
    const m = this.model;
    const a = this.atlas;
    const { s, x: camX, y: camY } = cam;
    const dpr = this.dpr;
    const gx = g.x + tx;
    const gy = g.y + ty;
    const cr = COS[g.rot];
    const sr = SIN[g.rot];
    const marginW = a.cellW * s;
    const visible: number[] = [];
    for (const p of g.pieces) {
      if (this.edgesOnly && g.pieces.length === 1 && !m.isEdgePiece(p)) continue;
      const [lx, ly] = m.pieceCenterLocal(p);
      const sx = (gx + lx * cr - ly * sr) * s + camX;
      const sy = (gy + lx * sr + ly * cr) * s + camY;
      if (sx < cull.x0 - marginW || sy < cull.y0 - marginW || sx > cull.x1 + marginW || sy > cull.y1 + marginW) continue;
      visible.push(p);
    }
    if (!visible.length) return;
    const S = s * dpr;
    const e0 = (camX + gx * s) * dpr;
    const f0 = (camY + gy * s) * dpr;
    // shadows (offset in screen space, larger when lifted)
    if (!g.locked) {
      const off = m.unit * s * dpr * (lifted ? 0.16 : 0.05);
      ctx.setTransform(cr * S, sr * S, -sr * S, cr * S, e0 + off * 0.6, f0 + off);
      ctx.globalAlpha = lifted ? 0.55 : 0.8;
      for (const p of visible) {
        const slot = atlasSlot(a, p);
        const col = p % m.cols;
        const row = Math.floor(p / m.cols);
        ctx.drawImage(mip.shadowPages[slot.page], slot.x * mip.shadowRes, slot.y * mip.shadowRes, a.cellW * mip.shadowRes, a.cellH * mip.shadowRes, col * m.pw - a.geo.pad, row * m.ph - a.geo.pad, a.cellW, a.cellH);
      }
      ctx.globalAlpha = 1;
    }
    // pieces (lifted pieces are drawn slightly enlarged)
    let lift = 1;
    let lox = 0;
    let loy = 0;
    if (lifted && !this.opts.reducedMotion) {
      lift = 1.025;
      const [cx, cy] = m.groupCenter(g.id);
      lox = (camX + (cx + tx) * s) * dpr * (1 - lift);
      loy = (camY + (cy + ty) * s) * dpr * (1 - lift);
    }
    ctx.setTransform(cr * S * lift, sr * S * lift, -sr * S * lift, cr * S * lift, e0 * lift + lox, f0 * lift + loy);
    for (const p of visible) {
      const slot = atlasSlot(a, p);
      const col = p % m.cols;
      const row = Math.floor(p / m.cols);
      ctx.drawImage(mip.pages[slot.page], slot.x * mip.res, slot.y * mip.res, a.cellW * mip.res, a.cellH * mip.res, col * m.pw - a.geo.pad, row * m.ph - a.geo.pad, a.cellW, a.cellH);
    }
    if (outline) {
      ctx.strokeStyle = outline;
      ctx.lineWidth = 3 / s;
      for (const p of visible.slice(0, 60)) ctx.stroke(a.paths[p]);
    }
  }

  private updateStaticLayer(groups: Group[], dynamic: Set<number>, cam: { s: number; x: number; y: number }, mip: MipLevel, mipK: number, now: number): AnyCanvas {
    const W = this.canvas.width;
    const H = this.canvas.height;
    if (!this.layer || this.layer.width !== W || this.layer.height !== H) {
      this.layer = makeCanvas(W, H);
      this.layerBack = makeCanvas(W, H);
      this.layerState = null;
    }
    const dpr = this.dpr;
    const sig = this.staticSig(groups, dynamic, mipK);
    const ox = Math.round(cam.x * dpr);
    const oy = Math.round(cam.y * dpr);
    const st = this.layerState;
    const paint = (target: AnyCanvas, rect: [number, number, number, number] | null) => {
      const c = ctx2d(target);
      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.imageSmoothingEnabled = true;
      c.imageSmoothingQuality = 'low';
      if (rect) {
        c.clearRect(rect[0], rect[1], rect[2], rect[3]);
        c.beginPath();
        c.rect(rect[0], rect[1], rect[2], rect[3]);
        c.clip();
      } else c.clearRect(0, 0, W, H);
      const r = rect ?? [0, 0, W, H];
      const cull = { x0: r[0] / dpr, y0: r[1] / dpr, x1: (r[0] + r[2]) / dpr, y1: (r[1] + r[3]) / dpr };
      for (const g of groups) if (!dynamic.has(g.id)) this.drawGroup(c, g, 0, 0, false, null, cam, mip, cull);
      c.restore();
    };
    if (cam.s !== this.lastLayerS) {
      this.lastLayerS = cam.s;
      this.lastScaleChange = now;
    }
    // Zoom gesture in progress (pinch, wheel, animated fit): scale the last sharp layer instead of
    // repainting every piece each frame; only the strips it does not cover are painted. A sharp
    // repaint follows once the scale has been still for SETTLE_MS.
    if (st && st.sig === sig && st.w === W && st.h === H && st.s !== cam.s && now - this.lastScaleChange < SETTLE_MS) {
      const k = cam.s / st.s;
      if (k > 0.5 && k < 2) {
        const back = this.layerBack!;
        const bc = ctx2d(back);
        const ex = ox - st.ox * k;
        const ey = oy - st.oy * k;
        bc.setTransform(1, 0, 0, 1, 0, 0);
        bc.clearRect(0, 0, W, H);
        bc.imageSmoothingEnabled = true;
        bc.imageSmoothingQuality = 'low';
        bc.setTransform(k, 0, 0, k, ex, ey);
        bc.drawImage(this.layer as CanvasImageSource, 0, 0);
        bc.setTransform(1, 0, 0, 1, 0, 0);
        if (k < 1) {
          const x0 = Math.max(0, Math.floor(ex));
          const y0 = Math.max(0, Math.floor(ey));
          const x1 = Math.min(W, Math.ceil(ex + W * k));
          const y1 = Math.min(H, Math.ceil(ey + H * k));
          if (x0 > 0) paint(back, [0, 0, x0, H]);
          if (x1 < W) paint(back, [x1, 0, W - x1, H]);
          if (y0 > 0 && x1 > x0) paint(back, [x0, 0, x1 - x0, y0]);
          if (y1 < H && x1 > x0) paint(back, [x0, y1, x1 - x0, H - y1]);
        }
        // this.layer stays the sharp base the next frame scales from
        this.layerStats.scaled++;
        if (this.settleTimer) clearTimeout(this.settleTimer);
        this.settleTimer = setTimeout(() => {
          this.settleTimer = null;
          this.invalidate();
        }, SETTLE_MS + 20);
        return back;
      }
    }
    if (st && st.sig === sig && st.s === cam.s && st.w === W && st.h === H) {
      const dx = ox - st.ox;
      const dy = oy - st.oy;
      if (dx === 0 && dy === 0) {
        this.layerStats.reuse++;
        return this.layer;
      }
      if (Math.abs(dx) < W * 0.6 && Math.abs(dy) < H * 0.6) {
        const back = this.layerBack!;
        const bc = ctx2d(back);
        bc.setTransform(1, 0, 0, 1, 0, 0);
        bc.clearRect(0, 0, W, H);
        bc.imageSmoothingEnabled = false;
        bc.drawImage(this.layer as CanvasImageSource, dx, dy);
        if (dx > 0) paint(back, [0, 0, dx, H]);
        if (dx < 0) paint(back, [W + dx, 0, -dx, H]);
        if (dy > 0) paint(back, [0, 0, W, dy]);
        if (dy < 0) paint(back, [0, H + dy, W, -dy]);
        this.layerBack = this.layer;
        this.layer = back;
        this.layerState = { sig, s: cam.s, ox, oy, w: W, h: H };
        this.layerStats.shift++;
        return back;
      }
    }
    paint(this.layer, null);
    this.layerState = { sig, s: cam.s, ox, oy, w: W, h: H };
    this.layerStats.full++;
    return this.layer;
  }

  private draw(now: number): void {
    const ctx = this.ctx;
    const dpr = this.dpr;
    const s = this.cam.s;
    // camera offsets snapped to whole device pixels (lets the static layer shift losslessly)
    const camX = Math.round(this.cam.x * dpr) / dpr;
    const camY = Math.round(this.cam.y * dpr) / dpr;
    const cam = { s, x: camX, y: camY };
    const m = this.model;
    const a = this.atlas;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'low';

    // table surface (moves with the camera)
    const pat = this.tableRepeatPattern();
    if (this.singleLayer) {
      if (pat) {
        const texScale = Math.min(Math.max(0.4, (m.width / 2048) * 1.4) * 0.5, 1.6 / (s * dpr));
        pat.setTransform(new DOMMatrix([s * dpr * texScale, 0, 0, s * dpr * texScale, camX * dpr, camY * dpr]));
        ctx.fillStyle = pat;
      } else ctx.fillStyle = tableBase(this.tableId);
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      const lg = ctx.createRadialGradient(this.canvas.width * 0.5, this.canvas.height * 0.42, 0, this.canvas.width * 0.5, this.canvas.height * 0.42, Math.max(this.canvas.width, this.canvas.height) * 0.75);
      lg.addColorStop(0, 'rgba(255,245,225,0.08)');
      lg.addColorStop(1, 'rgba(0,0,0,0.38)');
      ctx.fillStyle = lg;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
    const bgState = `${this.tableId}|${!!pat}|${s}|${camX}|${camY}|${this.bg.width}x${this.bg.height}`;
    if (!this.singleLayer && bgState !== this.bgState) {
      // the table moves only with the camera: dragging pieces leaves this layer untouched
      this.bgState = bgState;
      const bc = this.bgCtx;
      bc.setTransform(1, 0, 0, 1, 0, 0);
      if (pat) {
        // texture is 1024px for a 512-unit design tile; never magnify it beyond ~1.6 texel/px
        const texScale = Math.min(Math.max(0.4, (m.width / 2048) * 1.4) * 0.5, 1.6 / (s * dpr));
        pat.setTransform(new DOMMatrix([s * dpr * texScale, 0, 0, s * dpr * texScale, camX * dpr, camY * dpr]));
        bc.fillStyle = pat;
      } else bc.fillStyle = tableBase(this.tableId);
      bc.fillRect(0, 0, this.bg.width, this.bg.height);
    }
    if (!this.singleLayer) ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // board frame
    ctx.setTransform(s * dpr, 0, 0, s * dpr, camX * dpr, camY * dpr);
    if (this.showFrame) {
      const pad = m.unit * 0.12;
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(m.boardX - pad, m.boardY - pad, m.width + pad * 2, m.height + pad * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(m.boardX, m.boardY, m.width, m.height);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.5 / s;
      ctx.setLineDash([8 / s, 6 / s]);
      ctx.strokeRect(m.boardX, m.boardY, m.width, m.height);
      ctx.setLineDash([]);
      if (this.ghost) {
        ctx.globalAlpha = 0.16;
        ctx.drawImage(a.image as CanvasImageSource, m.boardX, m.boardY, m.width, m.height);
        ctx.globalAlpha = 1;
      }
    }

    const groups = m.sortedGroups();
    const draggingId = this.drag?.groupId ?? -1;
    const remoteHeld = new Map<number, string>();
    for (const c of this.cursors.values()) if (c.holding !== undefined && c.holding >= 0) remoteHeld.set(c.holding, c.color);
    // tween offsets; moving groups are drawn live on top of the cached static layer
    const offsets = new Map<number, [number, number]>();
    for (const [id, tw] of this.tweens) {
      const t = (now - tw.t0) / tw.dur;
      if (t >= 1 || !m.groups.has(id)) {
        this.tweens.delete(id);
        continue;
      }
      const e = t < 0 ? 0 : 1 - Math.pow(1 - t, 3);
      offsets.set(id, [tw.dx * (1 - e), tw.dy * (1 - e)]);
    }
    const dynamic = new Set<number>(offsets.keys());
    if (draggingId >= 0) dynamic.add(draggingId);
    for (const id of remoteHeld.keys()) dynamic.add(id);
    // pick a mip level that keeps roughly one texel per device pixel
    const texelsPerPx = a.res / (s * dpr);
    const mipK = Math.max(0, Math.min(3, Math.floor(Math.log2(texelsPerPx))));
    const mip = mipLevel(a, mipK);
    const full = { x0: 0, y0: 0, x1: this.cssW, y1: this.cssH };
    if (dynamic.size >= groups.length) {
      // everything moves (scatter fly-in): no point caching
      for (const g of groups) {
        const o = offsets.get(g.id) ?? [0, 0];
        this.drawGroup(ctx, g, o[0], o[1], g.id === draggingId || remoteHeld.has(g.id), remoteHeld.get(g.id) ?? null, cam, mip, full);
      }
    } else if (this.layerDisabled) {
      for (const g of groups) {
        const o = offsets.get(g.id) ?? [0, 0];
        this.drawGroup(ctx, g, o[0], o[1], g.id === draggingId || remoteHeld.has(g.id), remoteHeld.get(g.id) ?? null, cam, mip, full);
      }
    } else {
      let layer: AnyCanvas;
      try {
        layer = this.updateStaticLayer(groups, dynamic, cam, mip, mipK, now);
      } catch {
        // no memory for the offscreen layer: draw directly from now on
        this.layerDisabled = true;
        this.layer = this.layerBack = null;
        this.layerState = null;
        this.invalidate();
        return;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(layer as CanvasImageSource, 0, 0);
      for (const g of groups) {
        if (!dynamic.has(g.id)) continue;
        const o = offsets.get(g.id) ?? [0, 0];
        this.drawGroup(ctx, g, o[0], o[1], g.id === draggingId || remoteHeld.has(g.id), remoteHeld.get(g.id) ?? null, cam, mip, full);
      }
    }

    // snap flashes & hints
    const drawOutline = (pieces: number[], color: string, width: number, alpha: number) => {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width / s;
      ctx.shadowColor = color;
      ctx.shadowBlur = 12 * dpr;
      for (const p of pieces) {
        const g = m.groupOf(p);
        if (!g || g.box >= 0) continue;
        ctx.setTransform(COS[g.rot] * s * dpr, SIN[g.rot] * s * dpr, -SIN[g.rot] * s * dpr, COS[g.rot] * s * dpr, (camX + g.x * s) * dpr, (camY + g.y * s) * dpr);
        ctx.stroke(a.paths[p]);
      }
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    };
    this.flashes = this.flashes.filter((f) => now - f.t0 < 600);
    for (const f of this.flashes) drawOutline(f.pieces, '#fff7d6', 3, 1 - (now - f.t0) / 600);
    this.hints = this.hints.filter((h) => now < h.until);
    for (const h of this.hints) drawOutline(h.pieces, '#ffd166', 4, 0.55 + 0.45 * Math.sin(now / 160));

    // cursors (AI hand / friends)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const c of this.cursors.values()) {
      const [sx, sy] = this.worldToScreen(c.x, c.y);
      ctx.fillStyle = c.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 4, sy + 17);
      ctx.lineTo(sx + 8, sy + 11);
      ctx.lineTo(sx + 15, sy + 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.font = '600 12px system-ui, sans-serif';
      const w = ctx.measureText(c.name).width + 10;
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.roundRect(sx + 12, sy + 16, w, 18, 9);
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.fillText(c.name, sx + 17, sy + 29);
    }
  }

  // ---------- hit testing ----------
  groupAt(wx: number, wy: number, includeLocked = false): Group | null {
    const m = this.model;
    const groups = m.sortedGroups();
    for (let i = groups.length - 1; i >= 0; i--) {
      const g = groups[i];
      if (g.locked && !includeLocked) continue;
      const [lx, ly] = m.toLocal(g, wx, wy);
      const c0 = Math.floor(lx / m.pw);
      const r0 = Math.floor(ly / m.ph);
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const c = c0 + dc;
          const r = r0 + dr;
          if (c < 0 || r < 0 || c >= m.cols || r >= m.rows) continue;
          const p = r * m.cols + c;
          if (m.pieceGroup[p] !== g.id) continue;
          if (this.edgesOnly && g.pieces.length === 1 && !m.isEdgePiece(p)) continue;
          if (this.hitCtx.isPointInPath(this.atlas.paths[p], lx, ly)) return g;
        }
      }
    }
    return null;
  }

  // ---------- input ----------
  private onWinMove = (e: PointerEvent) => this.pointerMove(e);
  private onWinUp = (e: PointerEvent) => this.pointerUp(e);
  private windowBound = false;

  private bindWindow(): void {
    if (this.windowBound) return;
    window.addEventListener('pointermove', this.onWinMove);
    window.addEventListener('pointerup', this.onWinUp);
    window.addEventListener('pointercancel', this.onWinUp);
    this.windowBound = true;
  }
  private unbindWindow(): void {
    if (!this.windowBound) return;
    window.removeEventListener('pointermove', this.onWinMove);
    window.removeEventListener('pointerup', this.onWinUp);
    window.removeEventListener('pointercancel', this.onWinUp);
    this.windowBound = false;
  }

  private bindInput(): void {
    const c = this.canvas;
    c.style.touchAction = 'none';
    c.addEventListener('pointerdown', (e) => this.pointerDown(e));
    c.addEventListener('pointermove', (e) => {
      if (!this.windowBound && e.pointerType === 'mouse') {
        const [sx, sy] = this.clientToLocal(e.clientX, e.clientY);
        const [wx, wy] = this.screenToWorld(sx, sy);
        c.style.cursor = this.groupAt(wx, wy) ? 'grab' : 'default';
      }
    });
    c.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    c.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const [sx, sy] = this.clientToLocal(e.clientX, e.clientY);
      const [wx, wy] = this.screenToWorld(sx, sy);
      const g = this.drag ? this.model.groups.get(this.drag.groupId) : this.groupAt(wx, wy);
      if (g) this.rotateGroup(g.id, 3, wx, wy);
    });
  }

  private firstInteraction(): void {
    if (!this.interacted) {
      this.interacted = true;
      this.opts.onFirstInteraction?.();
    }
  }

  private pointerDown(e: PointerEvent): void {
    this.firstInteraction();
    const [sx, sy] = this.clientToLocal(e.clientX, e.clientY);
    this.pointers.set(e.pointerId, { x: sx, y: sy });
    this.bindWindow();
    if (e.button === 2) return;
    if (this.drag && this.pointers.size >= 2) {
      // second finger while dragging → rotate the held piece
      const g = this.model.groups.get(this.drag.groupId);
      if (g) {
        const [wx, wy] = this.screenToWorld(this.pointers.get(this.drag.pointerId)!.x, this.pointers.get(this.drag.pointerId)!.y);
        this.rotateGroup(g.id, 1, wx, wy);
      }
      return;
    }
    if (this.pointers.size === 2) {
      // start pinch; cancel pan
      this.pan = null;
      const [p1, p2] = [...this.pointers.values()];
      this.pinch = { d: Math.hypot(p1.x - p2.x, p1.y - p2.y), mx: (p1.x + p2.x) / 2, my: (p1.y + p2.y) / 2 };
      return;
    }
    const [wx, wy] = this.screenToWorld(sx, sy);
    const g = this.groupAt(wx, wy);
    if (g && (!this.opts.canGrab || this.opts.canGrab(g.id))) {
      this.startDrag(g, e.pointerId, wx, wy, sx, sy);
    } else {
      this.pan = { id: e.pointerId, x: sx, y: sy };
      this.canvas.style.cursor = 'grabbing';
    }
  }

  private startDrag(g: Group, pointerId: number, wx: number, wy: number, sx: number, sy: number): void {
    this.model.bringToFront(g.id);
    this.drag = { groupId: g.id, pointerId, offX: wx - g.x, offY: wy - g.y, startX: sx, startY: sy, t0: performance.now(), moved: false };
    this.canvas.style.cursor = 'grabbing';
    this.opts.onPick?.(g.id);
    this.invalidate();
  }

  /** Start dragging a piece taken out of a sort box (DOM) with an active pointer. */
  beginExternalDrag(groupId: number, e: PointerEvent): void {
    const [sx, sy] = this.clientToLocal(e.clientX, e.clientY);
    const [wx, wy] = this.screenToWorld(sx, sy);
    this.model.takeFromBox(groupId, wx, wy);
    const g = this.model.groups.get(groupId);
    if (!g) return;
    this.pointers.set(e.pointerId, { x: sx, y: sy });
    this.bindWindow();
    this.startDrag(g, e.pointerId, wx, wy, sx, sy);
    this.drag!.moved = true;
  }

  private pointerMove(e: PointerEvent): void {
    const prev = this.pointers.get(e.pointerId);
    if (!prev) return;
    const [sx, sy] = this.clientToLocal(e.clientX, e.clientY);
    this.pointers.set(e.pointerId, { x: sx, y: sy });
    if (this.drag && e.pointerId === this.drag.pointerId) {
      if (Math.hypot(sx - this.drag.startX, sy - this.drag.startY) > 6) this.drag.moved = true;
      const [wx, wy] = this.screenToWorld(sx, sy);
      const nx = wx - this.drag.offX;
      const ny = wy - this.drag.offY;
      this.model.moveGroup(this.drag.groupId, nx, ny);
      this.opts.onDragMove?.(this.drag.groupId, nx, ny);
      this.autoPanEdge(sx, sy);
      return;
    }
    if (this.pinch && this.pointers.size >= 2) {
      const [p1, p2] = [...this.pointers.values()];
      const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      this.cam.x += mx - this.pinch.mx;
      this.cam.y += my - this.pinch.my;
      this.zoomAt(mx, my, d / Math.max(1, this.pinch.d));
      this.pinch = { d, mx, my };
      return;
    }
    if (this.pan && e.pointerId === this.pan.id) {
      this.cam.x += sx - this.pan.x;
      this.cam.y += sy - this.pan.y;
      this.pan.x = sx;
      this.pan.y = sy;
      this.camTween = null;
      this.invalidate();
    }
  }

  /** Gently scroll the camera when a piece is dragged near the screen edge. */
  private autoPanEdge(sx: number, sy: number): void {
    const edge = 28;
    let dx = 0;
    let dy = 0;
    if (sx < edge) dx = (edge - sx) * 0.4;
    if (sx > this.cssW - edge) dx = -(sx - (this.cssW - edge)) * 0.4;
    if (sy < edge) dy = (edge - sy) * 0.4;
    if (sy > this.cssH - edge) dy = -(sy - (this.cssH - edge)) * 0.4;
    if (dx || dy) {
      this.cam.x += dx;
      this.cam.y += dy;
      if (this.drag) {
        const [wx, wy] = this.screenToWorld(sx, sy);
        this.model.moveGroup(this.drag.groupId, wx - this.drag.offX, wy - this.drag.offY);
      }
    }
  }

  private pointerUp(e: PointerEvent): void {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    if (this.drag && e.pointerId === this.drag.pointerId) {
      const d = this.drag;
      this.drag = null;
      const g = this.model.groups.get(d.groupId);
      if (g) {
        const box = this.opts.dropTarget?.(e.clientX, e.clientY);
        if (box !== null && box !== undefined && box >= 0 && g.pieces.length === 1) {
          if (this.model.putInBox(g.id, box)) this.opts.onBoxDrop?.(g.id, box);
        } else {
          const quick = !d.moved && performance.now() - d.t0 < 300;
          if (quick && this.model.rotation) {
            const [sx, sy] = this.clientToLocal(e.clientX, e.clientY);
            const [wx, wy] = this.screenToWorld(sx, sy);
            this.rotateGroup(g.id, 1, wx, wy);
          } else if (this.opts.onRelease) this.opts.onRelease(g.id);
          else this.finishDrop(g.id);
        }
      }
      this.canvas.style.cursor = 'default';
      this.invalidate();
    }
    if (this.pan && e.pointerId === this.pan.id) {
      this.pan = null;
      this.canvas.style.cursor = 'default';
    }
    if (this.pointers.size === 0) this.unbindWindow();
  }

  finishDrop(groupId: number): DropResult {
    const g = this.model.groups.get(groupId);
    const before = g ? { x: g.x, y: g.y, pieces: g.pieces.slice() } : null;
    const res = this.model.dropGroup(groupId);
    if (before && (res.merges > 0 || res.locked)) {
      // glide the moved pieces into their snapped position
      const survivor = this.model.groups.get(res.groupId)!;
      const p = before.pieces[0];
      const [nx, ny] = this.model.pieceWorldCenter(p);
      const g2 = { x: before.x, y: before.y, rot: survivor.rot };
      const [lx, ly] = this.model.pieceCenterLocal(p);
      const [ox, oy] = this.model.toWorld(g2, lx, ly);
      if (res.groupId === groupId) this.tweenGroup(res.groupId, ox - nx, oy - ny, 140);
      this.flash(before.pieces);
    }
    this.opts.onDrop?.(groupId, res);
    return res;
  }

  rotateGroup(id: number, dir: number, pivotX?: number, pivotY?: number): void {
    if (!this.model.rotation) return;
    const g = this.model.groups.get(id);
    if (!g || g.locked) return;
    let px = pivotX;
    let py = pivotY;
    if (px === undefined || py === undefined) [px, py] = this.model.groupCenter(id);
    this.model.rotateGroup(id, dir, px, py);
    if (this.drag && this.drag.groupId === id) {
      // keep the grab point under the finger
      const ptr = this.pointers.get(this.drag.pointerId);
      if (ptr) {
        const [wx, wy] = this.screenToWorld(ptr.x, ptr.y);
        this.drag.offX = wx - g.x;
        this.drag.offY = wy - g.y;
      }
    } else if (this.opts.onRelease) {
      this.opts.onRelease(id);
    } else {
      this.finishDrop(id);
    }
    this.opts.onRotate?.(id);
    this.invalidate();
  }

  rotateHeld(dir: number): boolean {
    if (!this.drag) return false;
    const ptr = this.pointers.get(this.drag.pointerId);
    const [wx, wy] = ptr ? this.screenToWorld(ptr.x, ptr.y) : this.model.groupCenter(this.drag.groupId);
    this.rotateGroup(this.drag.groupId, dir, wx, wy);
    return true;
  }

  get heldGroup(): number {
    return this.drag?.groupId ?? -1;
  }

  private wheel(e: WheelEvent): void {
    e.preventDefault();
    this.firstInteraction();
    const [sx, sy] = this.clientToLocal(e.clientX, e.clientY);
    if (this.drag && this.model.rotation && !e.ctrlKey) {
      if (Math.abs(e.deltaY) > 2) this.rotateHeld(e.deltaY > 0 ? 1 : 3);
      return;
    }
    if (!e.ctrlKey && (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.5 || e.shiftKey)) {
      this.cam.x -= e.deltaX || e.deltaY;
      this.invalidate();
      return;
    }
    const k = e.deltaMode === 1 ? 0.05 : 0.0018;
    this.zoomAt(sx, sy, Math.exp(-e.deltaY * k * (e.ctrlKey ? 3 : 1)));
  }

  panBy(dx: number, dy: number): void {
    this.cam.x += dx;
    this.cam.y += dy;
    this.interacted = true;
    this.invalidate();
  }

  get viewSize(): [number, number] {
    return [this.cssW, this.cssH];
  }
}
