import { describe, it, expect } from 'vitest';
import { getLevel } from '../src/core/levels';
import { dailyConfig, weekendConfig } from '../src/core/challenges';
import { MOTIFS } from '../src/art/catalog';

/**
 * Content updates must never change a puzzle someone may already have played or half finished:
 * a save stores piece positions, not the picture, and leaderboards compare times per level.
 * These fingerprints pin the picture of every campaign level and of past challenges. If one of
 * them changes, a content update has reshuffled existing puzzles – give new motifs a `since`
 * date instead (see MotifDef) rather than updating the fingerprint.
 */
function fingerprint(parts: string[]): string {
  let h = 2166136261;
  for (const s of parts) for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h.toString(16);
}

const day = (s: string) => new Date(s + 'T10:00:00');

describe('content stability', () => {
  it('keeps the picture and cut of every campaign level', () => {
    const parts: string[] = [];
    for (let l = 1; l <= 1200; l++) {
      const s = getLevel(l);
      parts.push(`${l}:${s.motif}:${s.cols}x${s.rows}:${s.rotation}`);
    }
    expect(fingerprint(parts)).toBe('c1d75477');
  });

  it('keeps the pictures of past daily and weekend challenges', () => {
    const parts: string[] = [];
    const start = day('2026-06-01').getTime();
    for (let i = 0; i < 200; i++) {
      const d = new Date(start + i * 86400000);
      parts.push(JSON.stringify(dailyConfig(d).source));
      for (const stage of [1, 2, 3]) parts.push(JSON.stringify(weekendConfig(stage, d).source));
    }
    expect(fingerprint(parts)).toBe('4c2ce888');
  });

  it('only ever uses motifs that exist', () => {
    const ids = new Set(MOTIFS.map((m) => m.id));
    for (let l = 1; l <= 1200; l += 7) expect(ids.has(getLevel(l).motif)).toBe(true);
  });
});
