/** Daily and weekend challenges – deterministic per date, identical for every player. */
import { MOTIFS, motifsOn } from '../art/catalog';
import { mixSeed, Rng } from './rng';
import { gridFor, timeTargets } from './levels';
import { ART_ASPECT } from '../art/catalog';
import type { PuzzleConfig } from './config';
import { dateKey } from './profile';

const DAILY_PIECES = [96, 48, 63, 80, 99, 120, 150]; // Sun..Sat

export function dailyConfig(d = new Date()): PuzzleConfig {
  const key = dateKey(d);
  const rng = new Rng(mixSeed('daily', key));
  const motif = rng.pick(motifsOn(key));
  const count = DAILY_PIECES[d.getDay()];
  const g = gridFor(count, ART_ASPECT);
  const rotation = d.getDay() === 5; // "twisty Friday"
  const tt = timeTargets(g.cols * g.rows, rotation);
  const seed = mixSeed('daily-art', key);
  return {
    id: `daily-${key}`,
    mode: 'daily',
    source: { kind: 'motif', motif: motif.id, seed },
    cols: g.cols,
    rows: g.rows,
    rotation,
    scatter: 'mixed',
    shapeVariance: 0.55,
    seed: seed ^ 0xd411,
    parTime: tt.par,
    goldTime: tt.gold,
    relaxed: false,
    category: motif.category,
    dailyKey: key,
    leaderboard: `daily-${key}`,
  };
}

/** ISO week key such as 2026-W51 */
export function weekKey(d = new Date()): string {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function isWeekend(d = new Date()): boolean {
  return d.getDay() === 0 || d.getDay() === 6;
}

/** Milliseconds until next Saturday 00:00. */
export function msUntilWeekend(d = new Date()): number {
  if (isWeekend(d)) return 0;
  const n = new Date(d);
  n.setHours(0, 0, 0, 0);
  n.setDate(n.getDate() + ((6 - d.getDay() + 7) % 7));
  return n.getTime() - d.getTime();
}

const WEEKEND_STAGES = [150, 300, 500];
const WEEKEND_MOTIFS = ['aurora', 'galaxy', 'floating-islands', 'moon-castle', 'cherry-blossom', 'coral-reef', 'neon-city', 'milky-way', 'mandala', 'stained-glass'];

export function weekendConfig(stage: number, d = new Date()): PuzzleConfig {
  const key = weekKey(d);
  const rng = new Rng(mixSeed('weekend', key, stage));
  // draw once – drawing inside find() would roll a new motif per comparison and could match none
  const pick = rng.pick(WEEKEND_MOTIFS);
  const motif = MOTIFS.find((m) => m.id === pick) ?? MOTIFS[0];
  const g = gridFor(WEEKEND_STAGES[stage - 1], ART_ASPECT);
  const rotation = stage === 3;
  const tt = timeTargets(g.cols * g.rows, rotation);
  const seed = mixSeed('weekend-art', key, stage);
  return {
    id: `weekend-${key}-${stage}`,
    mode: 'weekend',
    source: { kind: 'motif', motif: motif.id, seed },
    cols: g.cols,
    rows: g.rows,
    rotation,
    scatter: 'pile',
    shapeVariance: 0.8,
    seed: seed ^ 0x3e3e,
    parTime: tt.par,
    goldTime: tt.gold,
    relaxed: false,
    category: motif.category,
    weekendKey: key,
    weekendStage: stage,
    leaderboard: `weekend-${key}-${stage}`,
    table: 'weekend',
  };
}
