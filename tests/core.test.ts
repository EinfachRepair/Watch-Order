import { describe, it, expect } from 'vitest';
import { getLevel, tierGrids, BASE_LEVELS, MAX_PIECES, gridFor, MAX_PIECE_TIER } from '../src/core/levels';
import { buildGeometry, sideSignature, signatureMismatch, SIDE_BOTTOM, SIDE_TOP, SIDE_LEFT, SIDE_RIGHT } from '../src/core/shapes';
import { PuzzleModel } from '../src/core/puzzle';
import { MOTIF_BY_ID } from '../src/art/catalog';

describe('levels', () => {
  it('has at least 1000 deterministic levels', () => {
    for (let l = 1; l <= BASE_LEVELS; l++) {
      const s = getLevel(l);
      expect(s.pieces).toBe(s.cols * s.rows);
      expect(s.pieces).toBeLessThanOrEqual(MAX_PIECES);
      expect(MOTIF_BY_ID[s.motif]).toBeTruthy();
      expect(MOTIF_BY_ID[s.motif].category).toBe(s.category);
    }
    expect(getLevel(1).seed).toBe(getLevel(1).seed);
  });

  it('piece count increases every 10 levels until 1000', () => {
    const grids = tierGrids();
    for (let t = 1; t < grids.length; t++) {
      expect(grids[t].cols * grids[t].rows).toBeGreaterThan(grids[t - 1].cols * grids[t - 1].rows);
    }
    expect(grids[MAX_PIECE_TIER].cols * grids[MAX_PIECE_TIER].rows).toBe(1000);
    for (let l = 1; l <= 10; l++) expect(getLevel(l).pieces).toBe(getLevel(1).pieces);
    expect(getLevel(11).pieces).toBeGreaterThan(getLevel(10).pieces);
    expect(getLevel(1000).pieces).toBe(1000);
    expect(getLevel(4321).pieces).toBe(1000); // extendable to thousands of levels
  });

  it('no two consecutive levels share a category inside a chapter', () => {
    for (let l = 1; l < 500; l++) {
      if (getLevel(l).chapter === getLevel(l + 1).chapter) {
        expect(getLevel(l).category).not.toBe(getLevel(l + 1).category);
      }
    }
  });

  it('gridFor respects aspect and limit', () => {
    const g = gridFor(1000, 16 / 9);
    expect(g.cols * g.rows).toBeLessThanOrEqual(1000);
    expect(g.cols * g.rows).toBeGreaterThan(900);
    const p = gridFor(100, 9 / 16);
    expect(p.rows).toBeGreaterThan(p.cols);
  });
});

describe('shapes', () => {
  const g = buildGeometry(6, 4, 600, 400, 42, 0.5);
  it('neighbouring sides are complementary', () => {
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 6; c++) {
        const i = r * 6 + c;
        if (c < 5) expect(g.sideType[i * 4 + SIDE_RIGHT]).toBe(-g.sideType[(i + 1) * 4 + SIDE_LEFT]);
        if (r < 3) expect(g.sideType[i * 4 + SIDE_BOTTOM]).toBe(-g.sideType[(i + 6) * 4 + SIDE_TOP]);
        if (c === 0) expect(g.sideType[i * 4 + SIDE_LEFT]).toBe(0);
      }
  });
  it('tab sides bulge outwards', () => {
    for (let i = 0; i < 24; i++) {
      for (let s = 0; s < 4; s++) {
        const sig = sideSignature(g, i % 6, Math.floor(i / 6), s);
        let max = -9;
        let min = 9;
        for (let k = 1; k < sig.length; k += 2) {
          max = Math.max(max, sig[k]);
          min = Math.min(min, sig[k]);
        }
        const t = g.sideType[i * 4 + s];
        if (t === 1) expect(max).toBeGreaterThan(0.15);
        if (t === -1) expect(min).toBeLessThan(-0.15);
        if (t === 0) expect(Math.abs(max) + Math.abs(min)).toBeLessThan(1e-6);
      }
    }
  });
  it('partner signatures match perfectly, others do not', () => {
    const a = sideSignature(g, 1, 1, SIDE_RIGHT);
    const b = sideSignature(g, 2, 1, SIDE_LEFT);
    expect(signatureMismatch(a, b)).toBeLessThan(1e-4);
    const other = sideSignature(g, 3, 2, SIDE_LEFT);
    expect(signatureMismatch(a, other)).toBeGreaterThan(0.02);
  });
});

describe('puzzle model', () => {
  it('snaps neighbours, builds groups and completes', () => {
    const m = new PuzzleModel({ cols: 3, rows: 2, width: 300, height: 200 }, false);
    m.scatter(1, 'spread');
    expect(m.isComplete()).toBe(false);
    // place each piece at its correct relative position offset by (500, 500)
    for (let p = 0; p < m.count; p++) {
      const g = m.groupOf(p);
      m.moveGroup(g.id, 500 + (p === 3 ? 4 : 0), 500 - (p === 5 ? 3 : 0));
      m.dropGroup(g.id);
    }
    expect(m.isComplete()).toBe(true);
    expect(m.progress()).toBe(1);
  });

  it('does not join pieces that are far apart or rotated differently', () => {
    const m = new PuzzleModel({ cols: 2, rows: 1, width: 200, height: 100 }, true);
    m.placePieceCenter(0, 50, 50, 0);
    m.placePieceCenter(1, 150, 50, 1);
    expect(m.dropGroup(1).merges).toBe(0);
    m.rotateGroup(1, 3, ...m.groupCenter(1));
    m.placePieceCenter(1, 152, 51, 0);
    expect(m.dropGroup(1).merges).toBe(1);
  });

  it('rotation keeps relative layout', () => {
    const m = new PuzzleModel({ cols: 2, rows: 2, width: 200, height: 200 }, true);
    m.boardSnap = false;
    for (let p = 0; p < 4; p++) {
      m.moveGroup(m.groupOf(p).id, 10, 10);
      m.dropGroup(m.groupOf(p).id);
    }
    expect(m.isComplete()).toBe(true);
    const g = m.groupOf(0);
    const before = m.groupCenter(g.id);
    m.rotateGroup(g.id, 1, ...before);
    const after = m.groupCenter(g.id);
    expect(after[0]).toBeCloseTo(before[0]);
    expect(after[1]).toBeCloseTo(before[1]);
    expect(g.rot).toBe(1);
  });

  it('serializes and restores', () => {
    const m = new PuzzleModel({ cols: 4, rows: 3, width: 400, height: 300 }, true);
    m.scatter(7, 'pile');
    const s = JSON.parse(JSON.stringify(m.serialize()));
    const n = new PuzzleModel({ cols: 4, rows: 3, width: 400, height: 300 }, true);
    n.load(s);
    for (let p = 0; p < 12; p++) {
      const a = m.pieceWorldCenter(p);
      const b = n.pieceWorldCenter(p);
      expect(b[0]).toBeCloseTo(a[0], 1);
      expect(b[1]).toBeCloseTo(a[1], 1);
    }
  });

  it('board snap locks groups at the frame', () => {
    const m = new PuzzleModel({ cols: 2, rows: 2, width: 200, height: 200 }, false);
    m.scatter(3, 'spread');
    const g = m.groupOf(0);
    m.moveGroup(g.id, 5, -4);
    const r = m.dropGroup(g.id);
    expect(r.locked).toBe(true);
    expect(m.groupOf(0).locked).toBe(true);
  });

  it('sort boxes hold single pieces', () => {
    const m = new PuzzleModel({ cols: 3, rows: 3, width: 300, height: 300 }, false);
    m.scatter(3, 'spread');
    const g = m.groupOf(4);
    expect(m.putInBox(g.id, 2)).toBe(true);
    expect(m.boxContents(2).length).toBe(1);
    expect(m.sortedGroups().length).toBe(8);
    m.takeFromBox(g.id, 10, 10);
    expect(m.boxContents(2).length).toBe(0);
  });
});

describe('validState', () => {
  it('accepts real snapshots and rejects corrupt ones', async () => {
    const { PuzzleModel, validState } = await import('../src/core/puzzle');
    const m = new PuzzleModel({ cols: 4, rows: 3, width: 400, height: 300 }, true);
    m.scatter(5, 'mixed');
    const s = m.serialize();
    expect(validState(s, 12)).toBe(true);
    expect(validState(s, 13)).toBe(false); // piece missing
    expect(validState(null, 12)).toBe(false);
    expect(validState({ groups: 'x' }, 12)).toBe(false);
    const dup = structuredClone(s);
    dup.groups[0].push(dup.groups[1][6]);
    expect(validState(dup, 12)).toBe(false); // piece in two groups
    const nan = structuredClone(s);
    nan.groups[0][0] = NaN;
    expect(validState(nan, 12)).toBe(false);
    const rot = structuredClone(s);
    rot.groups[0][2] = 7;
    expect(validState(rot, 12)).toBe(false);
  });
});

describe('hint penalty', () => {
  it('costs time only where the clock counts', async () => {
    const { hintCostsTime, HINT_PENALTY, starsFor } = await import('../src/core/levels');
    expect(HINT_PENALTY).toBeGreaterThan(0);
    expect(hintCostsTime(false, false)).toBe(true);
    expect(hintCostsTime(true, false)).toBe(false); // relaxed
    expect(hintCostsTime(false, true)).toBe(false); // co-op
    // a run that would earn gold loses it once hints push it over the target
    const spec = { parTime: 300, goldTime: 200 };
    expect(starsFor(spec, 190, false, 0)).toBe(3);
    expect(starsFor(spec, 190 + HINT_PENALTY, false, 1)).toBe(2);
  });
});
