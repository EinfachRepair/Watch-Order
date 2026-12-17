/** Player profile: progress, XP/level, coins, unlocks, statistics and achievements. */
import { store } from './storage';
import type { CategoryId } from '../art/catalog';
import type { AIDifficulty } from './ai';
import { ACHIEVEMENTS, type AchievementDef } from './achievements';
import { BASE_LEVELS } from './levels';

export interface Profile {
  v: 1;
  xp: number;
  coins: number;
  levels: Record<number, { stars: number; best: number }>;
  maxUnlocked: number;
  ownedTables: string[];
  daily: Record<string, { time: number }>;
  streak: number;
  lastDaily: string;
  weekend: Record<string, number[]>;
  duel: { wins: Record<AIDifficulty, number>; losses: number };
  stats: {
    solved: number;
    pieces: number;
    seconds: number;
    hints: number;
    custom: number;
    mp: number;
    exports: number;
    relaxed: number;
    biggest: number;
    noHintBig: number;
    fastest50: number;
  };
  categories: Partial<Record<CategoryId, number>>;
  achievements: Record<string, number>;
  /** id of the last unfinished puzzle for "Continue" */
  lastPuzzle: string | null;
}

export function newProfile(): Profile {
  return {
    v: 1,
    xp: 0,
    coins: 100,
    levels: {},
    maxUnlocked: 1,
    ownedTables: ['oak', 'felt'],
    daily: {},
    streak: 0,
    lastDaily: '',
    weekend: {},
    duel: { wins: { easy: 0, normal: 0, hard: 0 }, losses: 0 },
    stats: { solved: 0, pieces: 0, seconds: 0, hints: 0, custom: 0, mp: 0, exports: 0, relaxed: 0, biggest: 0, noHintBig: 0, fastest50: 0 },
    categories: {},
    achievements: {},
    lastPuzzle: null,
  };
}

let profile: Profile = migrate(store.get<Profile | null>('profile', null));

function migrate(p: Profile | null): Profile {
  const base = newProfile();
  if (!p) return base;
  return { ...base, ...p, stats: { ...base.stats, ...p.stats }, duel: { ...base.duel, ...p.duel, wins: { ...base.duel.wins, ...p.duel?.wins } } };
}

export function getProfile(): Profile {
  return profile;
}

export function saveProfile(): void {
  store.set('profile', profile);
}

export function resetProfile(): void {
  profile = newProfile();
  saveProfile();
}

/** Total XP needed to reach a player level (level 1 = 0 XP). */
export function xpForLevel(n: number): number {
  return Math.round(150 * Math.pow(n - 1, 1.6));
}

export function playerLevel(xp = profile.xp): number {
  let n = 1;
  while (xpForLevel(n + 1) <= xp) n++;
  return n;
}

export interface CompletionInfo {
  mode: 'level' | 'daily' | 'weekend' | 'free' | 'duel' | 'mp' | 'gallery';
  level?: number;
  pieces: number;
  seconds: number;
  stars: number;
  hints: number;
  relaxed: boolean;
  category?: CategoryId;
  custom?: boolean;
  dailyKey?: string;
  weekendKey?: string;
  weekendStage?: number;
  duel?: { difficulty: AIDifficulty; won: boolean };
  rotation: boolean;
}

export interface Rewards {
  xp: number;
  coins: number;
  newBest: boolean;
  levelUp: number | null;
  achievements: AchievementDef[];
}

export function recordCompletion(info: CompletionInfo): Rewards {
  const p = profile;
  const before = playerLevel();
  let mult = info.mode === 'weekend' ? 2 : info.mode === 'daily' ? 1.5 : 1;
  if (info.mode === 'duel' && info.duel?.won) mult = info.duel.difficulty === 'hard' ? 2.5 : info.duel.difficulty === 'normal' ? 1.8 : 1.3;
  const xp = Math.round((20 + info.pieces * 1.2) * (1 + (info.stars - 1) * 0.25) * mult * (info.rotation ? 1.3 : 1));
  const coins = Math.round((5 + info.pieces / 4) * (info.stars / 2 + 0.5) * mult);
  p.xp += xp;
  p.coins += coins;
  let newBest = false;
  if (info.mode === 'level' && info.level) {
    const prev = p.levels[info.level];
    if (!prev || info.seconds < prev.best) newBest = !!prev;
    p.levels[info.level] = {
      stars: Math.max(prev?.stars ?? 0, info.stars),
      best: Math.min(prev?.best ?? Infinity, info.seconds),
    };
    if (info.level >= p.maxUnlocked) p.maxUnlocked = Math.min(info.level + 1, Math.max(BASE_LEVELS, info.level + 1));
  }
  if (info.mode === 'daily' && info.dailyKey) {
    const had = p.daily[info.dailyKey];
    if (!had) {
      const y = new Date(info.dailyKey + 'T12:00:00');
      y.setDate(y.getDate() - 1);
      const yKey = dateKey(y);
      p.streak = p.lastDaily === yKey ? p.streak + 1 : 1;
      p.lastDaily = info.dailyKey;
    }
    if (!had || info.seconds < had.time) {
      newBest = !!had;
      p.daily[info.dailyKey] = { time: info.seconds };
    }
  }
  if (info.mode === 'weekend' && info.weekendKey && info.weekendStage) {
    const done = (p.weekend[info.weekendKey] ??= []);
    if (!done.includes(info.weekendStage)) done.push(info.weekendStage);
    if (done.length >= 3 && !p.ownedTables.includes('weekend')) {
      p.ownedTables.push('weekend');
      p.coins += 500;
    }
  }
  if (info.duel) {
    if (info.duel.won) p.duel.wins[info.duel.difficulty]++;
    else p.duel.losses++;
  }
  const s = p.stats;
  s.solved++;
  s.pieces += info.pieces;
  s.seconds += info.seconds;
  s.hints += info.hints;
  if (info.custom) s.custom++;
  if (info.mode === 'mp') s.mp++;
  if (info.relaxed) s.relaxed++;
  s.biggest = Math.max(s.biggest, info.pieces);
  if (info.hints === 0 && info.pieces >= 100) s.noHintBig++;
  if (info.pieces >= 50 && (!s.fastest50 || info.seconds < s.fastest50)) s.fastest50 = info.seconds;
  if (info.category) p.categories[info.category] = (p.categories[info.category] ?? 0) + 1;
  const after = playerLevel();
  const achievements = checkAchievements(info);
  saveProfile();
  return { xp, coins, newBest, levelUp: after > before ? after : null, achievements };
}

export function checkAchievements(info?: CompletionInfo): AchievementDef[] {
  const out: AchievementDef[] = [];
  for (const a of ACHIEVEMENTS) {
    if (profile.achievements[a.id]) continue;
    if (a.check(profile, info)) {
      profile.achievements[a.id] = Date.now();
      profile.coins += a.coins;
      out.push(a);
    }
  }
  if (out.length) saveProfile();
  return out;
}

export function dateKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * The streak as it stands today: it only counts while the last daily challenge was solved today or
 * yesterday – after a missed day the stored number is history, not a running streak.
 */
export function activeStreak(streak: number, lastDaily: string | undefined, today = new Date()): number {
  if (!lastDaily || streak <= 0) return 0;
  const y = new Date(today);
  y.setDate(y.getDate() - 1);
  return lastDaily === dateKey(today) || lastDaily === dateKey(y) ? streak : 0;
}

export function currentStreak(today = new Date()): number {
  return activeStreak(profile.streak, profile.lastDaily, today);
}

export function spendCoins(n: number): boolean {
  if (profile.coins < n) return false;
  profile.coins -= n;
  saveProfile();
  return true;
}
