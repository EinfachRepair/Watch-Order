import { CATEGORIES, MOTIFS, motifsOf, ART_ASPECT, type CategoryId } from '../art/catalog';
import { mixSeed, Rng } from './rng';

/** Base campaign; levels beyond it continue endlessly with the same rules (1000 pieces each). */
export const BASE_LEVELS = 1000;
export const LEVELS_PER_TIER = 10;
export const MIN_PIECES = 12;
export const MAX_PIECES = 1000;
/** Tier at which the maximum of 1000 pieces is reached (levels 891–900). */
export const MAX_PIECE_TIER = 89;

export type DifficultyId =
  | 'beginner'
  | 'easy'
  | 'medium'
  | 'advanced'
  | 'hard'
  | 'expert'
  | 'master'
  | 'legend';

export const DIFFICULTIES: { id: DifficultyId; fromTier: number; de: string; en: string; color: string }[] = [
  { id: 'beginner', fromTier: 0, de: 'Einsteiger', en: 'Beginner', color: '#6ee7b7' },
  { id: 'easy', fromTier: 5, de: 'Leicht', en: 'Easy', color: '#a3e635' },
  { id: 'medium', fromTier: 15, de: 'Mittel', en: 'Medium', color: '#facc15' },
  { id: 'advanced', fromTier: 30, de: 'Fortgeschritten', en: 'Advanced', color: '#fb923c' },
  { id: 'hard', fromTier: 45, de: 'Schwer', en: 'Hard', color: '#f87171' },
  { id: 'expert', fromTier: 60, de: 'Experte', en: 'Expert', color: '#e879f9' },
  { id: 'master', fromTier: 75, de: 'Meister', en: 'Master', color: '#a78bfa' },
  { id: 'legend', fromTier: 90, de: 'Legende', en: 'Legend', color: '#fde68a' },
];

/** Rotation of pieces becomes part of the challenge from this tier (level 301+). */
export const ROTATION_FROM_TIER = 30;

export interface Grid {
  cols: number;
  rows: number;
}

export interface LevelSpec {
  level: number;
  tier: number;
  chapter: number;
  cols: number;
  rows: number;
  pieces: number;
  difficulty: DifficultyId;
  rotation: boolean;
  /** 'spread' lays pieces out tidily, 'pile' throws them on overlapping heaps */
  scatter: 'spread' | 'mixed' | 'pile';
  /** 0..1, how irregular the tab shapes are */
  shapeVariance: number;
  motif: string;
  category: CategoryId;
  seed: number;
  /** target times in seconds for 2 and 3 stars */
  parTime: number;
  goldTime: number;
}

let gridTable: Grid[] | null = null;

/** All grids with roughly square pieces for the campaign aspect, sorted by piece count. */
function candidateGrids(aspect: number, maxPieces = MAX_PIECES, minPieces = MIN_PIECES): Grid[] {
  const byCount = new Map<number, { g: Grid; err: number }>();
  for (let rows = 2; rows <= 60; rows++) {
    for (let cols = 2; cols <= 80; cols++) {
      const n = cols * rows;
      if (n < minPieces || n > maxPieces) continue;
      const pieceAspect = (aspect * rows) / cols;
      if (pieceAspect < 0.8 || pieceAspect > 1.25) continue;
      const err = Math.abs(Math.log(pieceAspect));
      const prev = byCount.get(n);
      if (!prev || err < prev.err) byCount.set(n, { g: { cols, rows }, err });
    }
  }
  return [...byCount.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1].g);
}

/** Piece grid per tier: strictly increasing every 10 levels until 1000 pieces. */
export function tierGrids(): Grid[] {
  if (gridTable) return gridTable;
  const cands = candidateGrids(ART_ASPECT);
  const out: Grid[] = [];
  let prevCount = 0;
  for (let t = 0; t <= MAX_PIECE_TIER; t++) {
    if (t === MAX_PIECE_TIER) {
      out.push({ cols: 40, rows: 25 });
      break;
    }
    const target = MIN_PIECES * Math.pow(MAX_PIECES / MIN_PIECES, Math.pow(t / MAX_PIECE_TIER, 0.92));
    // keep enough headroom so every remaining tier can still increase
    const remaining = MAX_PIECE_TIER - t;
    const allowed = cands.filter((g) => g.cols * g.rows > prevCount);
    const usable = allowed.slice(0, Math.max(1, allowed.length - remaining));
    let best = usable[0];
    let bestErr = Infinity;
    for (const g of usable) {
      const err = Math.abs(Math.log((g.cols * g.rows) / target));
      if (err < bestErr) {
        bestErr = err;
        best = g;
      }
    }
    out.push(best);
    prevCount = best.cols * best.rows;
  }
  gridTable = out;
  return out;
}

export function tierOf(level: number): number {
  return Math.floor((level - 1) / LEVELS_PER_TIER);
}

export function difficultyOfTier(tier: number): DifficultyId {
  let d: DifficultyId = 'beginner';
  for (const x of DIFFICULTIES) if (tier >= x.fromTier) d = x.id;
  return d;
}

export function gridForTier(tier: number): Grid {
  const t = tierGrids();
  return t[Math.min(tier, t.length - 1)];
}

/** Time targets scale with pieces, rotation and shape irregularity. */
export function timeTargets(pieces: number, rotation: boolean): { par: number; gold: number } {
  const perPiece = 5.5 + Math.log2(Math.max(2, pieces)) * 0.9 + (rotation ? 2.5 : 0);
  const par = Math.round((pieces * perPiece) / 10) * 10 + 30;
  return { par, gold: Math.round((par * 0.55) / 5) * 5 };
}

const levelCache = new Map<number, LevelSpec>();

/** Deterministic level description. Works for any level number (campaign is endlessly extendable). */
export function getLevel(level: number): LevelSpec {
  const cached = levelCache.get(level);
  if (cached) return cached;
  if (level < 1 || !Number.isFinite(level)) throw new Error('invalid level ' + level);
  const tier = tierOf(level);
  const grid = gridForTier(tier);
  const rng = new Rng(mixSeed('puzzlara-level', level));
  const chapter = tier;
  // each chapter mixes categories; consecutive levels never repeat a category
  const chapterRng = new Rng(mixSeed('chapter', chapter));
  const cats = chapterRng.shuffle(CATEGORIES.map((c) => c.id));
  const category = cats[(level - 1) % LEVELS_PER_TIER % cats.length];
  const motifs = motifsOf(category);
  const motif = motifs[(Math.floor((level - 1) / cats.length) + rng.int(0, motifs.length - 1)) % motifs.length].id;
  const rotation = tier >= ROTATION_FROM_TIER;
  const scatter: LevelSpec['scatter'] = tier < 5 ? 'spread' : tier < 30 ? 'mixed' : 'pile';
  const shapeVariance = Math.min(1, 0.25 + tier / 100);
  const pieces = grid.cols * grid.rows;
  const { par, gold } = timeTargets(pieces, rotation);
  const spec: LevelSpec = {
    level,
    tier,
    chapter,
    cols: grid.cols,
    rows: grid.rows,
    pieces,
    difficulty: difficultyOfTier(tier),
    rotation,
    scatter,
    shapeVariance,
    motif,
    category,
    seed: mixSeed('art', level),
    parTime: par,
    goldTime: gold,
  };
  levelCache.set(level, spec);
  return spec;
}

/** Grid for an arbitrary image aspect and desired piece count (free play, custom images). */
export function gridFor(count: number, aspect: number): Grid {
  let best: Grid = { cols: 2, rows: 2 };
  let bestScore = Infinity;
  for (let rows = 2; rows <= 70; rows++) {
    for (let cols = 2; cols <= 70; cols++) {
      const n = cols * rows;
      if (n > MAX_PIECES) continue;
      const pa = (aspect * rows) / cols;
      const score = Math.abs(Math.log(n / count)) * 3 + Math.abs(Math.log(pa)) * 2;
      if (score < bestScore) {
        bestScore = score;
        best = { cols, rows };
      }
    }
  }
  return best;
}

export const FREE_PLAY_COUNTS = [12, 24, 48, 96, 150, 216, 300, 500, 750, 1000];

/** Seconds added to the clock per hint wherever time counts (stars, leaderboards, duels, races). */
export const HINT_PENALTY = 15;

/** Whether hints cost time: everywhere except relaxed mode and co-op (no clock to compete against). */
export function hintCostsTime(relaxed: boolean, coop: boolean): boolean {
  return !relaxed && !coop;
}

export function starsFor(spec: { parTime: number; goldTime: number }, seconds: number, relaxed: boolean, hints: number): number {
  if (relaxed) return hints === 0 ? 3 : hints <= 2 ? 2 : 1;
  if (seconds <= spec.goldTime) return 3;
  if (seconds <= spec.parTime) return 2;
  return 1;
}

export function totalMotifCount(): number {
  return MOTIFS.length;
}
