import { describe, it, expect } from 'vitest';
import { buildGeometry } from '../src/core/shapes';
import { buildFeatures } from '../src/core/features';
import { PuzzleModel } from '../src/core/puzzle';
import { AIPlayer, type AIDifficulty } from '../src/core/ai';

function setup(cols: number, rows: number, rotation: boolean, seed: number) {
  const W = cols * 100;
  const H = rows * 100;
  const geo = buildGeometry(cols, rows, W, H, seed, 0.6);
  const feats = buildFeatures(geo, (x, y) => [
    0.5 + 0.5 * Math.sin(x / 70 + seed),
    0.5 + 0.5 * Math.cos(y / 55),
    0.5 + 0.5 * Math.sin((x + y) / 90),
  ]);
  const model = new PuzzleModel({ cols, rows, width: W, height: H }, rotation);
  model.scatter(seed, rotation ? 'pile' : 'mixed');
  return { model, feats };
}

function run(ai: AIPlayer, maxSeconds: number) {
  let t = 0;
  while (!ai.finished && t < maxSeconds) {
    ai.update(1 / 30);
    t += 1 / 30;
  }
  return t;
}

describe('AI opponent', () => {
  for (const diff of ['easy', 'normal', 'hard'] as AIDifficulty[]) {
    it(`solves a 6x4 puzzle on ${diff}`, () => {
      const { model, feats } = setup(6, 4, false, 11);
      const ai = new AIPlayer(model, feats, diff, 5);
      const t = run(ai, 3600);
      expect(model.isComplete()).toBe(true);
      expect(ai.finished).toBe(true);
      console.log(diff, 'time', t.toFixed(0), 's moves', ai.moves, 'mistakes', ai.mistakes);
    });
  }
  it('solves a rotated 8x5 puzzle on hard', () => {
    const { model, feats } = setup(8, 5, true, 23);
    const ai = new AIPlayer(model, feats, 'hard', 9);
    run(ai, 3600);
    expect(model.isComplete()).toBe(true);
  });
  it('hard is faster than easy', () => {
    const a = setup(7, 5, false, 3);
    const b = setup(7, 5, false, 3);
    const easy = new AIPlayer(a.model, a.feats, 'easy', 1);
    const hard = new AIPlayer(b.model, b.feats, 'hard', 1);
    expect(run(hard, 5000)).toBeLessThan(run(easy, 5000));
  });
});
