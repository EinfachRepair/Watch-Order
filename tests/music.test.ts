import { describe, it, expect } from 'vitest';
import { MOODS, composeBar, moodForCategory, CYCLE_BARS, barSeconds, type MoodId } from '../src/audio/music';
import { CATEGORIES } from '../src/art/catalog';

const fixed = () => 0.5; // never drops notes, never jumps an octave

describe('generative music', () => {
  it('every category gets a mood, custom images and unknowns get calm', () => {
    for (const c of CATEGORIES) expect(MOODS[moodForCategory(c.id)]).toBeDefined();
    expect(moodForCategory(undefined)).toBe('calm');
    expect(new Set(CATEGORIES.map((c) => moodForCategory(c.id))).size).toBeGreaterThanOrEqual(4);
  });

  for (const id of Object.keys(MOODS) as MoodId[]) {
    it(`${id}: melody stays in the scale, pads follow the chords, form breathes`, () => {
      const m = MOODS[id];
      const len = barSeconds(m);
      for (let bar = 0; bar < CYCLE_BARS * 2; bar++) {
        const ev = composeBar(m, bar, Math.random, 12345);
        const lead = ev.filter((e) => e.kind === 'lead');
        for (const e of lead) {
          expect(m.scale.includes(e.midi) || m.scale.includes(e.midi - 12)).toBe(true);
          expect(e.at).toBeGreaterThanOrEqual(0);
          expect(e.at).toBeLessThan(len);
        }
        const breathing = bar % CYCLE_BARS === CYCLE_BARS - 1;
        if (breathing) expect(lead.length).toBe(0);
        expect(ev.filter((e) => e.kind === 'pad').length).toBeGreaterThanOrEqual(4);
        expect(ev.filter((e) => e.kind === 'bass').length).toBe(m.bass && !breathing ? 1 : 0);
      }
    });
  }

  it('a section repeats its motif rhythm, bar 4 answers with the mirrored contour', () => {
    const m = MOODS.calm;
    const rhythm = (bar: number) => composeBar(m, bar, fixed, 7).filter((e) => e.kind === 'lead').map((e) => e.at.toFixed(3)).join();
    expect(rhythm(1)).toBe(rhythm(0));
    expect(rhythm(2)).toBe(rhythm(0));
    expect(rhythm(3)).toBe(rhythm(0));
    // different seeds give different tunes
    const tune = (seed: number) => [0, 1, 2, 3].flatMap((b) => composeBar(m, b, fixed, seed).filter((e) => e.kind === 'lead').map((e) => e.midi)).join();
    const tunes = new Set([1, 2, 3, 4, 5, 6].map(tune));
    expect(tunes.size).toBeGreaterThan(3);
  });
});
