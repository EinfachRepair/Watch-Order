/**
 * Puzzle table model: pieces, groups, transforms, snapping/merging, sort boxes.
 * Deterministic and DOM-free so it can drive the player view, the AI opponent
 * and multiplayer replicas alike.
 */
import { Rng } from './rng';
import { SIDE_DELTA } from './shapes';

export interface Group {
  id: number;
  /** world position of the group's local origin (= image top-left) */
  x: number;
  y: number;
  /** clockwise quarter turns 0..3 */
  rot: number;
  pieces: number[];
  locked: boolean;
  z: number;
  /** sort box index or -1 when on the table */
  box: number;
}

export interface PuzzleDims {
  cols: number;
  rows: number;
  width: number;
  height: number;
}

export interface DropResult {
  groupId: number;
  merges: number;
  locked: boolean;
  completed: boolean;
}

export interface SerializedPuzzle {
  v: 1;
  groups: number[][]; // [x, y, rot, locked, box, z, ...pieceIds]
  z: number;
}

/**
 * True if `s` is a well-formed snapshot of a puzzle with `count` pieces: every piece in exactly one
 * group, finite positions, rotation 0..3. Guards against corrupt saves and broken network peers.
 */
export function validState(s: unknown, count: number): s is SerializedPuzzle {
  if (!s || typeof s !== 'object' || !Array.isArray((s as SerializedPuzzle).groups)) return false;
  const seen = new Uint8Array(count);
  let n = 0;
  for (const g of (s as SerializedPuzzle).groups) {
    if (!Array.isArray(g) || g.length < 7 || !g.every((v) => typeof v === 'number' && Number.isFinite(v))) return false;
    const [, , rot, locked] = g;
    if (!Number.isInteger(rot) || rot < 0 || rot > 3 || (locked !== 0 && locked !== 1)) return false;
    for (let i = 6; i < g.length; i++) {
      const p = g[i];
      if (!Number.isInteger(p) || p < 0 || p >= count || seen[p]) return false;
      seen[p] = 1;
      n++;
    }
  }
  return n === count;
}

const COS = [1, 0, -1, 0];
const SIN = [0, 1, 0, -1];

export class PuzzleModel {
  readonly cols: number;
  readonly rows: number;
  readonly width: number;
  readonly height: number;
  readonly pw: number;
  readonly ph: number;
  readonly count: number;
  readonly pieceGroup: Int32Array;
  groups = new Map<number, Group>();
  /** board (frame) origin in world space */
  boardX = 0;
  boardY = 0;
  boardSnap = true;
  rotation: boolean;
  snapFactor = 1;
  private zCounter = 1;
  private nextId = 0;
  /** incremented on every state change; renderers use it for dirty checks */
  version = 0;

  constructor(dims: PuzzleDims, rotation: boolean) {
    this.cols = dims.cols;
    this.rows = dims.rows;
    this.width = dims.width;
    this.height = dims.height;
    this.pw = dims.width / dims.cols;
    this.ph = dims.height / dims.rows;
    this.count = dims.cols * dims.rows;
    this.rotation = rotation;
    this.pieceGroup = new Int32Array(this.count);
    for (let i = 0; i < this.count; i++) {
      const g: Group = { id: i, x: 0, y: 0, rot: 0, pieces: [i], locked: false, z: 0, box: -1 };
      this.groups.set(i, g);
      this.pieceGroup[i] = i;
    }
    this.nextId = this.count;
  }

  get unit(): number {
    return Math.min(this.pw, this.ph);
  }

  get snapTolerance(): number {
    return this.unit * 0.24 * this.snapFactor;
  }

  pieceCol(p: number): number {
    return p % this.cols;
  }
  pieceRow(p: number): number {
    return Math.floor(p / this.cols);
  }
  /** local center of a piece in image coordinates */
  pieceCenterLocal(p: number): [number, number] {
    return [(this.pieceCol(p) + 0.5) * this.pw, (this.pieceRow(p) + 0.5) * this.ph];
  }
  isEdgePiece(p: number): boolean {
    const c = this.pieceCol(p);
    const r = this.pieceRow(p);
    return c === 0 || r === 0 || c === this.cols - 1 || r === this.rows - 1;
  }
  neighbor(p: number, side: number): number {
    const c = this.pieceCol(p) + SIDE_DELTA[side][0];
    const r = this.pieceRow(p) + SIDE_DELTA[side][1];
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return -1;
    return r * this.cols + c;
  }

  groupOf(p: number): Group {
    return this.groups.get(this.pieceGroup[p])!;
  }

  toWorld(g: { x: number; y: number; rot: number }, lx: number, ly: number): [number, number] {
    const c = COS[g.rot];
    const s = SIN[g.rot];
    return [g.x + lx * c - ly * s, g.y + lx * s + ly * c];
  }
  toLocal(g: { x: number; y: number; rot: number }, wx: number, wy: number): [number, number] {
    const c = COS[g.rot];
    const s = SIN[g.rot];
    const dx = wx - g.x;
    const dy = wy - g.y;
    return [dx * c + dy * s, -dx * s + dy * c];
  }

  pieceWorldCenter(p: number): [number, number] {
    const g = this.groupOf(p);
    const [lx, ly] = this.pieceCenterLocal(p);
    return this.toWorld(g, lx, ly);
  }

  /** Places a single-piece group so that the piece's center lies at (wx, wy). */
  placePieceCenter(p: number, wx: number, wy: number, rot = 0): void {
    const g = this.groupOf(p);
    g.rot = rot & 3;
    const [lx, ly] = this.pieceCenterLocal(p);
    const c = COS[g.rot];
    const s = SIN[g.rot];
    g.x = wx - (lx * c - ly * s);
    g.y = wy - (lx * s + ly * c);
    this.version++;
  }

  bringToFront(id: number): void {
    const g = this.groups.get(id);
    if (!g || g.locked) return;
    g.z = ++this.zCounter;
    this.version++;
  }

  moveGroup(id: number, x: number, y: number): void {
    const g = this.groups.get(id);
    if (!g || g.locked) return;
    g.x = x;
    g.y = y;
    this.version++;
  }

  /** Rotate a group by quarter turns around a world pivot. */
  rotateGroup(id: number, dir: number, pivotX: number, pivotY: number): void {
    const g = this.groups.get(id);
    if (!g || g.locked || !this.rotation) return;
    const d = ((dir % 4) + 4) % 4;
    const c = COS[d];
    const s = SIN[d];
    const dx = g.x - pivotX;
    const dy = g.y - pivotY;
    g.x = pivotX + dx * c - dy * s;
    g.y = pivotY + dx * s + dy * c;
    g.rot = (g.rot + d) & 3;
    this.version++;
  }

  /** World-space center of a group's bounding box (used as rotation pivot). */
  groupCenter(id: number): [number, number] {
    const g = this.groups.get(id)!;
    let sx = 0;
    let sy = 0;
    for (const p of g.pieces) {
      const [lx, ly] = this.pieceCenterLocal(p);
      sx += lx;
      sy += ly;
    }
    return this.toWorld(g, sx / g.pieces.length, sy / g.pieces.length);
  }

  /** Called when a group is released: joins matching neighbours and the board frame. */
  dropGroup(id: number): DropResult {
    let g = this.groups.get(id);
    if (!g) return { groupId: id, merges: 0, locked: false, completed: this.isComplete() };
    let merges = 0;
    const tol = this.snapTolerance;
    let changed = true;
    while (changed) {
      changed = false;
      outer: for (const p of g.pieces) {
        for (let side = 0; side < 4; side++) {
          const q = this.neighbor(p, side);
          if (q < 0) continue;
          const h = this.groupOf(q);
          if (h === g || h.box >= 0 || h.rot !== g.rot) continue;
          if (Math.abs(h.x - g.x) <= tol && Math.abs(h.y - g.y) <= tol) {
            g = this.merge(g, h);
            merges++;
            changed = true;
            break outer;
          }
        }
      }
    }
    let locked = false;
    if (this.boardSnap && !g.locked && g.rot === 0 && Math.abs(g.x - this.boardX) <= tol && Math.abs(g.y - this.boardY) <= tol) {
      g.x = this.boardX;
      g.y = this.boardY;
      g.locked = true;
      g.z = 0;
      locked = true;
    }
    this.version++;
    return { groupId: g.id, merges, locked, completed: this.isComplete() };
  }

  /** Merge moving group a into stationary group b (b keeps its transform). Returns the survivor. */
  private merge(a: Group, b: Group): Group {
    // the larger / locked group stays in place; the survivor id is deterministic
    const keep = b;
    const gone = a;
    for (const p of gone.pieces) {
      keep.pieces.push(p);
      this.pieceGroup[p] = keep.id;
    }
    this.groups.delete(gone.id);
    if (gone.locked) keep.locked = true;
    if (!keep.locked) keep.z = ++this.zCounter;
    return keep;
  }

  isComplete(): boolean {
    let n = 0;
    for (const g of this.groups.values()) {
      if (g.box < 0) n++;
      if (n > 1) return false;
    }
    return this.groups.size === 1;
  }

  /** 0..1 – share of correct connections already made. */
  progress(): number {
    if (this.count <= 1) return 1;
    return (this.count - this.groups.size) / (this.count - 1);
  }

  /** Groups sorted bottom → top (locked first). */
  sortedGroups(): Group[] {
    return [...this.groups.values()].filter((g) => g.box < 0).sort((a, b) => (a.locked === b.locked ? a.z - b.z : a.locked ? -1 : 1));
  }

  putInBox(id: number, box: number): boolean {
    const g = this.groups.get(id);
    if (!g || g.locked || g.pieces.length !== 1) return false;
    g.box = box;
    this.version++;
    return true;
  }

  takeFromBox(id: number, wx: number, wy: number): void {
    const g = this.groups.get(id);
    if (!g) return;
    g.box = -1;
    this.placePieceCenter(g.pieces[0], wx, wy, g.rot);
    this.bringToFront(id);
  }

  boxContents(box: number): Group[] {
    return [...this.groups.values()].filter((g) => g.box === box);
  }

  /**
   * Scatters all single pieces around the board.
   * spread: tidy non-overlapping grid; mixed: loose rows with jitter; pile: overlapping heaps.
   */
  scatter(seed: number, mode: 'spread' | 'mixed' | 'pile'): void {
    const rng = new Rng(seed ^ 0xa11ce);
    const W = this.width;
    const H = this.height;
    const cellW = this.pw * (mode === 'spread' ? 1.45 : 1.3);
    const cellH = this.ph * (mode === 'spread' ? 1.45 : 1.3);
    const needed = this.count;
    let margin = Math.max(cellW, cellH) * 1.2;
    let slots: [number, number][] = [];
    // grow the ring around the board until enough slots exist
    for (let iter = 0; iter < 60; iter++) {
      slots = [];
      const x0 = -margin;
      const y0 = -margin;
      const x1 = W + margin;
      const y1 = H + margin;
      const gap = Math.max(cellW, cellH) * 0.35;
      for (let y = y0 + cellH / 2; y < y1; y += cellH) {
        for (let x = x0 + cellW / 2; x < x1; x += cellW) {
          const insideBoard = x > -gap && x < W + gap && y > -gap && y < H + gap;
          if (!insideBoard) slots.push([x, y]);
        }
      }
      const density = mode === 'pile' ? 0.55 : mode === 'mixed' ? 0.85 : 1;
      if (slots.length >= needed * density) break;
      margin += Math.max(cellW, cellH);
    }
    rng.shuffle(slots);
    const order = rng.shuffle([...Array(this.count).keys()]);
    for (let i = 0; i < order.length; i++) {
      const p = order[i];
      let [x, y] = slots[i % slots.length];
      if (mode === 'mixed') {
        x += rng.range(-0.2, 0.2) * cellW;
        y += rng.range(-0.2, 0.2) * cellH;
      } else if (mode === 'pile') {
        x += rng.range(-0.5, 0.5) * cellW;
        y += rng.range(-0.5, 0.5) * cellH;
      }
      const rot = this.rotation ? rng.int(0, 3) : 0;
      const g = this.groupOf(p);
      g.locked = false;
      g.box = -1;
      g.z = ++this.zCounter;
      this.placePieceCenter(p, x, y, rot);
    }
    this.version++;
  }

  /** Bounding box of everything on the table (world coords). */
  tableBounds(): { x0: number; y0: number; x1: number; y1: number } {
    let x0 = this.boardX;
    let y0 = this.boardY;
    let x1 = this.boardX + this.width;
    let y1 = this.boardY + this.height;
    for (const g of this.groups.values()) {
      if (g.box >= 0) continue;
      for (const p of g.pieces) {
        const [lx, ly] = this.pieceCenterLocal(p);
        const [wx, wy] = this.toWorld(g, lx, ly);
        x0 = Math.min(x0, wx - this.pw);
        y0 = Math.min(y0, wy - this.ph);
        x1 = Math.max(x1, wx + this.pw);
        y1 = Math.max(y1, wy + this.ph);
      }
    }
    return { x0, y0, x1, y1 };
  }

  serialize(): SerializedPuzzle {
    const groups: number[][] = [];
    for (const g of this.groups.values()) {
      groups.push([Math.round(g.x * 100) / 100, Math.round(g.y * 100) / 100, g.rot, g.locked ? 1 : 0, g.box, g.z, ...g.pieces]);
    }
    return { v: 1, groups, z: this.zCounter };
  }

  load(s: SerializedPuzzle): void {
    this.groups.clear();
    let maxId = this.count;
    for (const arr of s.groups) {
      const [x, y, rot, locked, box, z, ...pieces] = arr;
      const id = Math.min(...pieces);
      const g: Group = { id, x, y, rot, locked: locked === 1, box, z, pieces };
      this.groups.set(id, g);
      for (const p of pieces) this.pieceGroup[p] = id;
      maxId = Math.max(maxId, id + 1);
    }
    this.nextId = maxId;
    this.zCounter = s.z;
    this.version++;
  }

  /** Copies the full layout from another model with identical dimensions. */
  copyFrom(other: PuzzleModel): void {
    this.load(other.serialize());
  }

  get idCounter(): number {
    return this.nextId;
  }
}
