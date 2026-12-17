import { describe, it, expect } from 'vitest';
import { recordCompletion, getProfile, resetProfile } from '../src/core/profile';
import { addToGallery } from '../src/core/gallery';
import { store } from '../src/core/storage';

const solve = (seed: number) => {
  addToGallery({ title: 't', source: { kind: 'motif', motif: 'm', seed }, mode: 'free', pieces: 24, seconds: 60 });
  return recordCompletion({ mode: 'free', pieces: 24, seconds: 60, stars: 2, hints: 0, relaxed: false, rotation: false });
};

describe('Museum achievement', () => {
  it('counts distinct gallery pictures, not repeated solves of the same one', () => {
    resetProfile();
    store.remove('gallery');
    for (let i = 0; i < 30; i++) solve(1);
    expect(getProfile().stats.solved).toBe(30);
    expect(getProfile().achievements.gallery_25).toBeUndefined();
  });

  it('unlocks with the 25th different picture', () => {
    resetProfile();
    store.remove('gallery');
    for (let i = 0; i < 24; i++) solve(100 + i);
    expect(getProfile().achievements.gallery_25).toBeUndefined();
    const r = solve(200);
    expect(r.achievements.map((a) => a.id)).toContain('gallery_25');
  });
});
