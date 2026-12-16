/**
 * AI opponent that really solves the puzzle by itself.
 *
 * It perceives pieces like a player does: by the outline of each side (shape signature) and
 * the colours along the side (sampled from the image). It never reads the solution. It picks
 * an open side of its main cluster, searches the loose pieces for the best fitting side,
 * rotates and carries the piece there and drops it. The puzzle model decides whether the
 * pieces actually fit – wrong guesses do not snap and are carried back.
 */
import { PuzzleModel } from './puzzle';
import { Rng } from './rng';
import { signatureMismatch, SIDE_DELTA } from './shapes';

export type AIDifficulty = 'easy' | 'normal' | 'hard';

export interface AIProfile {
  think: [number, number];
  /** world units (in piece units) per second while carrying */
  speed: number;
  noise: number;
  attention: number;
}

export const AI_PROFILES: Record<AIDifficulty, AIProfile> = {
  easy: { think: [3.6, 5.6], speed: 3.5, noise: 0.85, attention: 0.45 },
  normal: { think: [2.6, 4.0], speed: 5, noise: 0.4, attention: 0.75 },
  hard: { think: [1.2, 2.0], speed: 8, noise: 0.08, attention: 1 },
};

export interface AIFeatures {
  /** shape signature per piece*4+side (in the piece's own frame) */
  sig: Float32Array[];
  /** side type per piece*4+side: 1 tab, -1 blank, 0 flat */
  sideType: Int8Array;
  /** K colours (rgb 0..1) per piece*4+side, sampled clockwise along the side */
  colors: Float32Array;
  K: number;
}

type Phase = 'think' | 'reach' | 'rotate' | 'carry' | 'settle' | 'return' | 'done';

interface Plan {
  groupId: number;
  piece: number;
  side: number;
  anchor: number;
  anchorSide: number;
  rot: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

export class AIPlayer {
  readonly model: PuzzleModel;
  readonly profile: AIProfile;
  private rng: Rng;
  private phase: Phase = 'think';
  private timer = 0;
  private duration = 0;
  private plan: Plan | null = null;
  private rejected = new Set<string>();
  private mainId = -1;
  private sizeFactor: number;
  /** visual cursor position (world) for the duel view */
  cursorX = 0;
  cursorY = 0;
  holding = false;
  moves = 0;
  mistakes = 0;
  finished = false;
  elapsed = 0;

  constructor(model: PuzzleModel, private features: AIFeatures, difficulty: AIDifficulty, seed: number) {
    this.model = model;
    this.profile = AI_PROFILES[difficulty];
    this.rng = new Rng(seed ^ 0xa1);
    this.sizeFactor = 1 + 0.12 * Math.log2(Math.max(1, model.count / 24));
    this.timer = this.thinkTime() + 1.2; // short orientation phase at the start
    this.cursorX = model.width / 2;
    this.cursorY = model.height + model.ph * 2;
  }

  private thinkTime(): number {
    const [a, b] = this.profile.think;
    return this.rng.range(a, b) * this.sizeFactor;
  }

  /** Advance the AI by dt seconds. */
  update(dt: number): void {
    if (this.finished) return;
    this.elapsed += dt;
    this.timer -= dt;
    const m = this.model;
    switch (this.phase) {
      case 'think':
        if (this.timer <= 0) {
          this.plan = this.makePlan();
          if (!this.plan) {
            if (m.isComplete()) this.finish();
            else this.timer = 0.5;
            return;
          }
          const [px, py] = m.pieceWorldCenter(this.plan.piece);
          this.startPhase('reach', this.travelTime(this.cursorX, this.cursorY, px, py) * 0.7);
          this.reachFrom = [this.cursorX, this.cursorY];
        }
        break;
      case 'reach': {
        const p = this.plan!;
        const [px, py] = m.pieceWorldCenter(p.piece);
        const t = this.progressT();
        this.cursorX = this.reachFrom[0] + (px - this.reachFrom[0]) * ease(t);
        this.cursorY = this.reachFrom[1] + (py - this.reachFrom[1]) * ease(t);
        if (t >= 1) {
          this.holding = true;
          m.bringToFront(p.groupId);
          const g = m.groups.get(p.groupId)!;
          p.fromX = g.x;
          p.fromY = g.y;
          this.startPhase('rotate', 0.25);
        }
        break;
      }
      case 'rotate': {
        const p = this.plan!;
        const g = m.groups.get(p.groupId)!;
        if (this.timer <= 0) {
          if (g.rot !== p.rot) {
            const [cx, cy] = m.pieceWorldCenter(p.piece);
            m.rotateGroup(g.id, 1, cx, cy);
            this.timer = 0.28;
          } else {
            p.fromX = g.x;
            p.fromY = g.y;
            this.computeTarget(p);
            this.startPhase('carry', this.travelTime(g.x, g.y, p.toX, p.toY));
          }
        }
        break;
      }
      case 'carry': {
        const p = this.plan!;
        const t = this.progressT();
        const e = ease(t);
        const x = p.fromX + (p.toX - p.fromX) * e;
        const y = p.fromY + (p.toY - p.fromY) * e;
        m.moveGroup(p.groupId, x, y);
        [this.cursorX, this.cursorY] = m.pieceWorldCenter(p.piece);
        if (t >= 1) {
          const res = m.dropGroup(p.groupId);
          this.moves++;
          this.holding = false;
          if (res.merges > 0 || res.locked) {
            if (p.anchor < 0 || m.pieceGroup[p.anchor] === res.groupId) this.mainId = res.groupId;
            if (res.completed) {
              this.finish();
              return;
            }
            this.startPhase('settle', 0.15);
          } else {
            this.mistakes++;
            this.rejected.add(this.key(p));
            this.holding = true;
            this.startPhase('return', this.travelTime(p.toX, p.toY, p.fromX, p.fromY) * 0.8);
          }
        }
        break;
      }
      case 'return': {
        const p = this.plan!;
        const t = this.progressT();
        const e = ease(t);
        m.moveGroup(p.groupId, p.toX + (p.fromX - p.toX) * e, p.toY + (p.fromY - p.toY) * e);
        [this.cursorX, this.cursorY] = m.pieceWorldCenter(p.piece);
        if (t >= 1) {
          this.holding = false;
          this.startPhase('settle', 0.1);
        }
        break;
      }
      case 'settle':
        if (this.timer <= 0) {
          this.phase = 'think';
          this.timer = this.thinkTime();
        }
        break;
      case 'done':
        break;
    }
  }

  private reachFrom: [number, number] = [0, 0];

  private finish(): void {
    this.finished = true;
    this.phase = 'done';
    this.holding = false;
  }

  private startPhase(p: Phase, duration: number): void {
    this.phase = p;
    this.duration = Math.max(0.05, duration);
    this.timer = this.duration;
  }

  private progressT(): number {
    return Math.min(1, 1 - this.timer / this.duration);
  }

  private travelTime(x0: number, y0: number, x1: number, y1: number): number {
    const d = Math.hypot(x1 - x0, y1 - y0) / this.model.unit;
    return 0.25 + d / this.profile.speed;
  }

  private key(p: Plan): string {
    return `${p.anchor}:${p.anchorSide}:${p.piece}:${p.side}`;
  }

  private flatSides(piece: number): number[] {
    const out: number[] = [];
    for (let s = 0; s < 4; s++) if (this.features.sideType[piece * 4 + s] === 0) out.push(s);
    return out;
  }

  private colorMismatch(a: number, sa: number, b: number, sb: number): number {
    const K = this.features.K;
    const col = this.features.colors;
    const oa = (a * 4 + sa) * K * 3;
    const ob = (b * 4 + sb) * K * 3;
    let sum = 0;
    for (let k = 0; k < K; k++) {
      const j = K - 1 - k;
      for (let c = 0; c < 3; c++) {
        const d = col[oa + k * 3 + c] - col[ob + j * 3 + c];
        sum += d * d;
      }
    }
    return Math.sqrt(sum / (K * 3));
  }

  /** Chooses the next action from what is visible on the table. */
  private makePlan(): Plan | null {
    const m = this.model;
    let main = m.groups.get(this.mainId);
    if (!main) {
      // start with a corner piece: put it into its corner of the frame
      const corner = this.findCorner();
      if (corner < 0) return null;
      const g = m.groupOf(corner);
      const flats = this.flatSides(corner);
      // the corner's own frame tells where it belongs; orientation must be upright
      const plan: Plan = {
        groupId: g.id,
        piece: corner,
        side: flats[0],
        anchor: -1,
        anchorSide: -1,
        rot: m.rotation ? 0 : g.rot,
        fromX: g.x,
        fromY: g.y,
        toX: m.boardX,
        toY: m.boardY,
      };
      return plan;
    }

    // all open sides of the main cluster
    const mainSet = new Set(main.pieces);
    const edgeLeft = this.countLooseEdgePieces(mainSet);
    type Slot = { anchor: number; side: number; support: number; border: boolean };
    const slots: Slot[] = [];
    const occupied = new Set<number>();
    for (const p of main.pieces) occupied.add(m.pieceCol(p) + m.pieceRow(p) * 10000);
    for (const a of main.pieces) {
      for (let s = 0; s < 4; s++) {
        if (this.features.sideType[a * 4 + s] === 0) continue; // flat → nothing belongs there
        const tc = m.pieceCol(a) + SIDE_DELTA[s][0];
        const tr = m.pieceRow(a) + SIDE_DELTA[s][1];
        if (occupied.has(tc + tr * 10000)) continue;
        // which neighbours already surround the empty slot (visible hole)
        let support = 0;
        for (let k = 0; k < 4; k++) {
          if (occupied.has(tc + SIDE_DELTA[k][0] + (tr + SIDE_DELTA[k][1]) * 10000)) support++;
        }
        // along the frame: anchor is a border piece and the side runs parallel to its flat side
        const flats = this.flatSides(a);
        const border = flats.some((f) => (f + s) % 2 === 1);
        slots.push({ anchor: a, side: s, support, border });
      }
    }
    if (!slots.length) return null;
    const borderPhase = edgeLeft > 0;
    let usable = borderPhase ? slots.filter((s) => s.border) : slots;
    if (!usable.length) usable = slots;
    usable.sort((x, y) => y.support - x.support);
    const topSupport = usable[0].support;
    const best = usable.filter((s) => s.support === topSupport);

    // try slots until one has an untested candidate
    const order = this.rng.shuffle(best.slice()).concat(usable.filter((s) => s.support !== topSupport));
    for (const slot of order.slice(0, 12)) {
      const plan = this.bestCandidate(main, slot.anchor, slot.side, borderPhase && slot.border);
      if (plan) return plan;
    }
    // everything tried – forget old rejections (maybe pieces moved) and retry
    this.rejected.clear();
    const s = order[0];
    return this.bestCandidate(main, s.anchor, s.side, false);
  }

  private countLooseEdgePieces(mainSet: Set<number>): number {
    let n = 0;
    for (let p = 0; p < this.model.count; p++) {
      if (!mainSet.has(p) && this.flatSides(p).length > 0) n++;
    }
    return n;
  }

  private findCorner(): number {
    const corners: number[] = [];
    for (let p = 0; p < this.model.count; p++) if (this.flatSides(p).length >= 2) corners.push(p);
    if (!corners.length) return 0;
    // prefer the top-left style corner (flat top+left) like most players
    corners.sort((a, b) => this.cornerRank(a) - this.cornerRank(b));
    return this.profile.noise > 0.5 ? this.rng.pick(corners) : corners[0];
  }

  private cornerRank(p: number): number {
    const f = this.flatSides(p);
    return f.includes(0) && f.includes(3) ? 0 : 1;
  }

  private bestCandidate(main: { id: number; rot: number }, anchor: number, side: number, borderOnly: boolean): Plan | null {
    const m = this.model;
    const worldSide = (side + main.rot) % 4;
    const anchorFlats = this.flatSides(anchor)
      .map((f) => (f + main.rot) % 4)
      .filter((f) => (f + worldSide) % 2 === 1);
    let best: Plan | null = null;
    let bestScore = Infinity;
    const attention = this.profile.attention;
    for (const g of m.groups.values()) {
      if (g.id === main.id || g.box >= 0) continue;
      if (attention < 1 && this.rng.next() > attention) continue;
      for (const p of g.pieces) {
        const flats = this.flatSides(p);
        if (borderOnly && flats.length === 0) continue;
        for (let t = 0; t < 4; t++) {
          if (this.features.sideType[p * 4 + t] === 0) continue;
          // complementary: tab ↔ blank
          if (this.features.sideType[p * 4 + t] !== -this.features.sideType[anchor * 4 + side]) continue;
          const rot = (worldSide + 2 - t + 8) % 4;
          if (!m.rotation && rot !== g.rot) continue;
          if (m.rotation && g.pieces.length > 1 && rot !== g.rot && this.profile.noise > 0.5) continue;
          // along the frame the flat sides must line up
          if (borderOnly) {
            const wf = flats.map((f) => (f + rot) % 4);
            if (!anchorFlats.some((af) => wf.includes(af))) continue;
          }
          const plan: Plan = { groupId: g.id, piece: p, side: t, anchor, anchorSide: side, rot, fromX: g.x, fromY: g.y, toX: 0, toY: 0 };
          if (this.rejected.has(this.key(plan))) continue;
          const shape = signatureMismatch(this.features.sig[anchor * 4 + side], this.features.sig[p * 4 + t]);
          const color = this.colorMismatch(anchor, side, p, t);
          const score = shape * 1.2 + color * 1.4 + this.rng.gauss() * this.profile.noise * 0.06;
          if (score < bestScore) {
            bestScore = score;
            best = plan;
          }
        }
      }
    }
    return best;
  }

  /** Target group origin so that the candidate piece sits right next to the anchor side. */
  private computeTarget(p: Plan): void {
    const m = this.model;
    const g = m.groups.get(p.groupId)!;
    const [plx, ply] = m.pieceCenterLocal(p.piece);
    let wx: number;
    let wy: number;
    if (p.anchor < 0) {
      // first corner: its frame corner on the board
      const flats = this.flatSides(p.piece);
      const right = flats.includes(1);
      const bottom = flats.includes(2);
      const lx = right ? m.width - m.pw / 2 : m.pw / 2;
      const ly = bottom ? m.height - m.ph / 2 : m.ph / 2;
      wx = m.boardX + lx;
      wy = m.boardY + ly;
    } else {
      const main = m.groupOf(p.anchor);
      const ac = m.pieceCol(p.anchor) + SIDE_DELTA[p.anchorSide][0];
      const ar = m.pieceRow(p.anchor) + SIDE_DELTA[p.anchorSide][1];
      [wx, wy] = m.toWorld(main, (ac + 0.5) * m.pw, (ar + 0.5) * m.ph);
    }
    // group origin such that the piece centre lands on (wx, wy)
    const tmp = { x: 0, y: 0, rot: g.rot };
    const [ox, oy] = m.toWorld(tmp, plx, ply);
    p.toX = wx - ox;
    p.toY = wy - oy;
  }
}

function ease(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}
