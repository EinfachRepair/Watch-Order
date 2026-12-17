import { describe, it, expect } from 'vitest';
import { dailyConfig, weekendConfig, weekKey, isWeekend, msUntilWeekend } from '../src/core/challenges';
import { activeStreak, recordCompletion, getProfile, dateKey } from '../src/core/profile';

const day = (s: string) => new Date(s + 'T10:00:00');

describe('daily challenge', () => {
  it('is the same puzzle for everyone on a date and changes every day', () => {
    expect(dailyConfig(day('2026-12-17'))).toEqual(dailyConfig(day('2026-12-17')));
    const ids = new Set(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'].map((d) => JSON.stringify(dailyConfig(day(d)).source)));
    expect(ids.size).toBe(5);
    expect(dailyConfig(day('2026-12-18')).rotation).toBe(true); // Friday
    expect(dailyConfig(day('2026-12-17')).rotation).toBe(false);
  });
});

describe('streak', () => {
  it('only counts while the last daily was today or yesterday', () => {
    expect(activeStreak(5, '2026-12-17', day('2026-12-17'))).toBe(5);
    expect(activeStreak(5, '2026-12-16', day('2026-12-17'))).toBe(5);
    expect(activeStreak(5, '2026-12-15', day('2026-12-17'))).toBe(0);
    expect(activeStreak(5, '', day('2026-12-17'))).toBe(0);
    // across month and year boundaries
    expect(activeStreak(3, '2026-12-31', day('2027-01-01'))).toBe(3);
    expect(activeStreak(3, '2026-02-28', day('2026-03-01'))).toBe(3);
  });

  it('grows on consecutive days, restarts after a gap, ignores repeats', () => {
    const solve = (key: string) => recordCompletion({ mode: 'daily', pieces: 48, seconds: 300, stars: 2, hints: 0, relaxed: false, dailyKey: key, rotation: false });
    const p = getProfile();
    p.streak = 0;
    p.lastDaily = '';
    solve('2026-12-30');
    solve('2026-12-31');
    solve('2027-01-01');
    expect(p.streak).toBe(3);
    solve('2027-01-01'); // same day again: no double count
    expect(p.streak).toBe(3);
    solve('2027-01-03'); // missed the 2nd
    expect(p.streak).toBe(1);
  });
});

describe('weekend challenge', () => {
  it('Saturday and Sunday share one week key, incl. the ISO week 53 around new year', () => {
    expect(weekKey(day('2026-12-19'))).toBe(weekKey(day('2026-12-20')));
    expect(weekKey(day('2027-01-02'))).toBe('2026-W53');
    expect(weekKey(day('2027-01-03'))).toBe('2026-W53');
    expect(weekKey(day('2027-01-04'))).toBe('2027-W01');
  });

  it('three stages that grow, the last one with rotation, the same for everyone', () => {
    const d = day('2026-12-19');
    const s = [1, 2, 3].map((n) => weekendConfig(n, d));
    const pieces = s.map((c) => c.cols * c.rows);
    expect(pieces[0]).toBeLessThan(pieces[1]);
    expect(pieces[1]).toBeLessThan(pieces[2]);
    expect(s.map((c) => c.rotation)).toEqual([false, false, true]);
    expect(weekendConfig(2, day('2026-12-20'))).toEqual(s[1]);
  });

  it('weekend detection and countdown', () => {
    expect(isWeekend(day('2026-12-19'))).toBe(true);
    expect(isWeekend(day('2026-12-18'))).toBe(false);
    expect(msUntilWeekend(day('2026-12-19'))).toBe(0);
    const ms = msUntilWeekend(new Date('2026-12-18T23:00:00'));
    expect(ms).toBe(3600 * 1000);
    expect(dateKey(day('2026-12-18'))).toBe('2026-12-18');
  });

  it('completing all three stages unlocks the golden table once', () => {
    const p = getProfile();
    p.ownedTables = p.ownedTables.filter((t) => t !== 'weekend');
    const coins = p.coins;
    for (const st of [1, 2, 3, 3]) recordCompletion({ mode: 'weekend', pieces: 150, seconds: 900, stars: 2, hints: 0, relaxed: false, weekendKey: '2026-W51', weekendStage: st, rotation: st === 3 });
    expect(p.ownedTables.filter((t) => t === 'weekend').length).toBe(1);
    expect(p.coins - coins).toBeGreaterThan(500);
  });
});

describe('weekend challenge over a whole year', () => {
  it('every weekend of 2026–2028 yields three valid stages with real motifs', () => {
    for (let t = new Date('2026-01-03T10:00:00'); t.getFullYear() < 2029; t.setDate(t.getDate() + 7)) {
      for (const st of [1, 2, 3]) {
        const c = weekendConfig(st, t);
        expect(c.source.kind === 'motif' && c.source.motif.length > 0).toBe(true);
        expect(c.cols * c.rows).toBeGreaterThan(100);
      }
    }
  });
});
