import type { AIDifficulty } from './ai';
import type { CategoryId } from '../art/catalog';
import { getLevel, timeTargets, type LevelSpec } from './levels';
import { motifName } from './i18n';
import { imageWidth } from './settings';

export type PuzzleSource =
  | { kind: 'motif'; motif: string; seed: number }
  | { kind: 'custom'; blobKey: string; aspect: number; name: string }
  /** picture from a licensed content pack (public/packs) */
  | { kind: 'pack'; pack: string; url: string; aspect: number; name: string };

/** Stable identity of a picture (used for gallery de-duplication, thumbnails and save slots). */
export function sourceId(s: PuzzleSource): string {
  if (s.kind === 'motif') return `${s.motif}:${s.seed}`;
  if (s.kind === 'custom') return s.blobKey;
  return `pack:${s.pack}:${s.url}`;
}

/** Pixel width the puzzle picture is generated/loaded at: the quality setting, more for big grids. */
export function puzzleImageDim(cfg: Pick<PuzzleConfig, 'cols' | 'rows'>): number {
  return Math.max(imageWidth(), Math.min(3840, Math.max(cfg.cols, cfg.rows) * 96));
}

export function sourceAspect(s: PuzzleSource): number {
  return s.kind === 'motif' ? 1.5 : s.aspect;
}

export type PuzzleMode = 'level' | 'daily' | 'weekend' | 'free' | 'duel' | 'mp' | 'gallery';

/** Everything needed to set up a puzzle table, independent of how it was started. */
export interface PuzzleConfig {
  id: string;
  mode: PuzzleMode;
  source: PuzzleSource;
  cols: number;
  rows: number;
  rotation: boolean;
  scatter: LevelSpec['scatter'];
  shapeVariance: number;
  /** seed for the cut and the scatter layout */
  seed: number;
  parTime: number;
  goldTime: number;
  relaxed: boolean;
  level?: number;
  category?: CategoryId;
  duel?: AIDifficulty;
  dailyKey?: string;
  weekendKey?: string;
  weekendStage?: number;
  leaderboard?: string;
  table?: string;
}

export function levelConfig(level: number, relaxed: boolean, allowRotation: boolean): PuzzleConfig {
  const s = getLevel(level);
  const rotation = s.rotation && allowRotation;
  const tt = timeTargets(s.pieces, rotation);
  return {
    id: `level-${level}${relaxed ? '-r' : ''}`,
    mode: 'level',
    source: { kind: 'motif', motif: s.motif, seed: s.seed },
    cols: s.cols,
    rows: s.rows,
    rotation,
    scatter: s.scatter,
    shapeVariance: s.shapeVariance,
    seed: s.seed ^ 0x5eed,
    parTime: tt.par,
    goldTime: tt.gold,
    relaxed,
    level,
    category: s.category,
    leaderboard: `level-${level}`,
  };
}

export function motifTitle(cfg: PuzzleConfig): string {
  if (cfg.source.kind !== 'motif') return cfg.source.name;
  return motifName(cfg.source.motif);
}
