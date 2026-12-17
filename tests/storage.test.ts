import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { store } from '../src/core/storage';

/** localStorage stand-in with a byte quota like a browser's. */
class QuotaStorage {
  map = new Map<string, string>();
  constructor(public quota: number) {}
  get length() { return this.map.size; }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
  getItem(k: string) { return this.map.get(k) ?? null; }
  removeItem(k: string) { this.map.delete(k); }
  clear() { this.map.clear(); }
  used(except?: string) { let n = 0; for (const [k, v] of this.map) if (k !== except) n += k.length + v.length; return n; }
  setItem(k: string, v: string) {
    if (this.used(k) + k.length + v.length > this.quota) throw new DOMException('full', 'QuotaExceededError');
    this.map.set(k, v);
  }
}

describe('storage under a full quota', () => {
  let ls: QuotaStorage;
  beforeEach(() => {
    ls = new QuotaStorage(3000);
    (globalThis as { localStorage?: unknown }).localStorage = ls;
  });
  afterEach(() => {
    delete (globalThis as { localStorage?: unknown }).localStorage;
  });

  it('evicts the oldest puzzle saves to make room, never the profile', () => {
    store.set('profile', { xp: 1 });
    for (let i = 0; i < 4; i++) store.set('save.p' + i, { ts: 100 + i, pad: 'x'.repeat(600) });
    store.set('save.new', { ts: 999, pad: 'y'.repeat(900) });
    expect(store.get('save.new', null)).not.toBeNull();
    expect(store.get('profile', null)).toEqual({ xp: 1 });
    expect(ls.getItem('puzzlara.save.p0')).toBeNull(); // oldest went first
    expect(ls.getItem('puzzlara.save.p3')).not.toBeNull(); // newest kept
  });

  it('never returns a stale disk copy when the new value only fits in memory', () => {
    store.set('profile', { xp: 1 });
    store.set('profile', { xp: 2, pad: 'z'.repeat(5000) }); // larger than the whole quota
    expect(store.get<{ xp: number }>('profile', { xp: 0 }).xp).toBe(2);
    store.set('profile', { xp: 3 }); // fits again → written to disk, memory copy dropped
    expect(JSON.parse(ls.getItem('puzzlara.profile')!).xp).toBe(3);
    expect(store.get<{ xp: number }>('profile', { xp: 0 }).xp).toBe(3);
  });
});
