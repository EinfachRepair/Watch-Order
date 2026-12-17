import { describe, it, expect } from 'vitest';
import { clusterColors, type RGB } from '../src/core/colorSort';

describe('colour sorting', () => {
  it('separates clearly different colour families', () => {
    const fam: RGB[] = [[0.9, 0.1, 0.1], [0.1, 0.7, 0.2], [0.1, 0.2, 0.9], [0.5, 0.5, 0.5]];
    const cols: RGB[] = [];
    for (let i = 0; i < 40; i++) {
      const f = fam[i % 4];
      const j = ((i * 37) % 11) / 100 - 0.05;
      cols.push([f[0] + j, f[1] - j / 2, f[2] + j / 3]);
    }
    const a = clusterColors(cols, 4);
    for (let i = 4; i < 40; i++) expect(a[i]).toBe(a[i % 4]);
    expect(new Set(a.slice(0, 4)).size).toBe(4);
    // grey family is neutral → sorted last
    expect(a[3]).toBe(3);
  });

  it('is deterministic and handles edge cases', () => {
    const cols: RGB[] = Array.from({ length: 30 }, (_, i) => [(i % 7) / 7, (i % 5) / 5, (i % 3) / 3]);
    expect(clusterColors(cols, 3)).toEqual(clusterColors(cols, 3));
    expect(clusterColors([], 4)).toEqual([]);
    expect(clusterColors([[0.2, 0.2, 0.2]], 4)).toEqual([0]);
    const same = clusterColors(Array.from({ length: 5 }, () => [0.4, 0.4, 0.4] as RGB), 4);
    expect(new Set(same).size).toBe(1);
    for (const x of clusterColors(cols, 4)) expect(x).toBeGreaterThanOrEqual(0);
  });
});

describe('colour sorting balance', () => {
  it('splits a dominant colour by shade instead of overfilling one box', () => {
    const cols: RGB[] = [];
    for (let i = 0; i < 180; i++) cols.push([0.05, 0.15 + (i % 30) / 150, 0.2 + (i % 30) / 120]); // dark water, varying shade
    for (let i = 0; i < 20; i++) cols.push([0.9, 0.4 + (i % 5) / 20, 0.1]); // orange fish
    const a = clusterColors(cols, 3);
    const sizes = [0, 0, 0];
    for (const x of a) sizes[x]++;
    expect(Math.max(...sizes)).toBeLessThanOrEqual(Math.ceil((200 / 3) * 1.4));
    // the orange pieces still end up together, separate from the water
    const fish = new Set(a.slice(180));
    expect(fish.size).toBe(1);
  });
});
