/** Personal gallery of completed pictures. Motif pictures are re-rendered on demand at any resolution. */
import { store, blobDelete } from './storage';
import type { PuzzleSource, PuzzleMode } from './config';

export interface GalleryEntry {
  id: string;
  title: string;
  source: PuzzleSource;
  mode: PuzzleMode;
  pieces: number;
  seconds: number;
  solvedAt: number;
  level?: number;
}

export function galleryEntries(): GalleryEntry[] {
  return store.get<GalleryEntry[]>('gallery', []);
}

export function addToGallery(e: Omit<GalleryEntry, 'id' | 'solvedAt'>): GalleryEntry {
  const list = galleryEntries();
  const key = e.source.kind === 'motif' ? `${e.source.motif}:${e.source.seed}` : e.source.blobKey;
  const existing = list.find((x) => (x.source.kind === 'motif' ? `${x.source.motif}:${x.source.seed}` : (x.source as { blobKey: string }).blobKey) === key);
  if (existing) {
    existing.seconds = Math.min(existing.seconds, e.seconds);
    existing.solvedAt = Date.now();
    store.set('gallery', list);
    return existing;
  }
  const entry: GalleryEntry = { ...e, id: 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), solvedAt: Date.now() };
  list.unshift(entry);
  store.set('gallery', list);
  return entry;
}

export async function removeFromGallery(id: string): Promise<void> {
  const list = galleryEntries();
  const e = list.find((x) => x.id === id);
  store.set('gallery', list.filter((x) => x.id !== id));
  if (e?.source.kind === 'custom') {
    const stillUsed = list.some((x) => x.id !== id && x.source.kind === 'custom' && x.source.blobKey === (e.source as { blobKey: string }).blobKey);
    if (!stillUsed) await blobDelete(e.source.blobKey);
  }
}
