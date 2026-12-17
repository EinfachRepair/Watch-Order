/** Loading puzzle images (procedural motifs or the player's own photos), thumbnails and exports. */
import { renderMotif } from '../art/index';
import { ART_ASPECT } from '../art/catalog';
import { type AnyCanvas, makeCanvas, ctx2d } from '../art/kit';
import { blobGet } from '../core/storage';
import { sourceId, type PuzzleSource } from '../core/config';
import { tableTexture, cachedTableTexture, putTableTexture } from './tableTextures';

/** A web worker that paints motifs off the main thread. */
class ArtWorker {
  private w: Worker;
  private pending = new Map<number, { resolve: (b: ImageBitmap) => void; reject: (e: unknown) => void }>();
  private seq = 0;
  broken = false;

  constructor() {
    this.w = new Worker(new URL('../art/artWorker.ts', import.meta.url), { type: 'module' });
    this.w.onmessage = (e) => {
      const p = this.pending.get(e.data.id);
      if (!p) return;
      this.pending.delete(e.data.id);
      if (e.data.error) p.reject(e.data.error);
      else p.resolve(e.data.bmp);
    };
    this.w.onerror = () => {
      this.broken = true;
      this.failAll('worker error');
    };
  }

  get busy(): boolean {
    return this.pending.size > 0;
  }

  render(motif: string, seed: number, w: number, h: number): Promise<ImageBitmap> {
    return this.post({ motif, seed, w, h });
  }

  table(id: string): Promise<ImageBitmap> {
    return this.post({ table: id });
  }

  private post(job: object): Promise<ImageBitmap> {
    return new Promise((resolve, reject) => {
      const id = ++this.seq;
      this.pending.set(id, { resolve, reject });
      this.w.postMessage({ id, ...job });
    });
  }

  terminate(): void {
    this.w.terminate();
    this.failAll('cancelled');
  }

  private failAll(reason: string): void {
    for (const p of this.pending.values()) p.reject(reason);
    this.pending.clear();
  }
}

let workerBroken = false;
let mainWorker: ArtWorker | null = null;
/** separate worker for background prefetching, so it never delays a picture the player is waiting for */
let prefetchWorker: ArtWorker | null = null;

function makeWorker(): ArtWorker | null {
  if (workerBroken || typeof OffscreenCanvas === 'undefined') return null;
  try {
    return new ArtWorker();
  } catch {
    workerBroken = true;
    return null;
  }
}

function getWorker(): ArtWorker | null {
  if (mainWorker?.broken) {
    workerBroken = true;
    mainWorker = null;
  }
  return (mainWorker ??= makeWorker());
}

function toCanvas(src: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d')!;
  x.imageSmoothingQuality = 'high';
  x.drawImage(src, 0, 0, w, h);
  return c;
}

export async function renderMotifAsync(motif: string, seed: number, w: number, h: number, wk: ArtWorker | null = getWorker()): Promise<AnyCanvas> {
  if (wk) {
    try {
      const bmp = await wk.render(motif, seed, w, h);
      const c = toCanvas(bmp, w, h);
      bmp.close();
      return c;
    } catch (e) {
      if (e === 'cancelled') throw e;
      workerBroken = true;
    }
  }
  await new Promise((r) => setTimeout(r, 0));
  return renderMotif(motif, seed, w, h);
}

/**
 * Table textures are noise-heavy (seconds on a phone): painted by a worker of their own, so
 * neither the main thread nor a puzzle picture has to wait for them.
 */
let tableWorker: ArtWorker | null = null;
const tableJobs = new Map<string, Promise<void>>();

export function loadTableTexture(id: string): Promise<void> {
  if (cachedTableTexture(id)) return Promise.resolve();
  const running = tableJobs.get(id);
  if (running) return running;
  if (tableWorker?.broken) tableWorker = null;
  tableWorker ??= makeWorker();
  const wk = tableWorker;
  const job = (async () => {
    if (wk) {
      try {
        const bmp = await wk.table(id);
        putTableTexture(id, toCanvas(bmp, bmp.width, bmp.height));
        bmp.close();
        return;
      } catch {
        /* fall back to painting here */
      }
    }
    await new Promise((r) => setTimeout(r, 0));
    tableTexture(id);
  })();
  tableJobs.set(id, job);
  void job.finally(() => tableJobs.delete(id));
  return job;
}

/**
 * One picture generated ahead of time (e.g. the next level while the completion screen is shown),
 * so starting it is instant. Only one is kept – a full-size artwork is tens of megabytes.
 */
let prefetched: { key: string; img: Promise<AnyCanvas> } | null = null;

export function prefetchPuzzleImage(source: PuzzleSource, maxDim: number): void {
  if (source.kind !== 'motif') return; // photos and pack images load fast enough
  if (((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4) < 3) return; // low-memory devices: no guessing ahead
  const key = sourceKey(source, maxDim);
  if (prefetched?.key === key) return;
  dropPrefetch();
  if (prefetchWorker?.broken) prefetchWorker = null;
  prefetchWorker ??= makeWorker();
  if (!prefetchWorker) return; // never paint on the main thread just to guess ahead
  const img = renderMotifAsync(source.motif, source.seed, maxDim, Math.round(maxDim / ART_ASPECT), prefetchWorker);
  img.catch(() => {
    if (prefetched?.img === img) prefetched = null;
  });
  prefetched = { key, img };
}

/** Drops a prefetched picture that is no longer wanted: frees its memory and stops unfinished work. */
export function dropPrefetch(): void {
  if (!prefetched) return;
  prefetched = null;
  if (prefetchWorker?.busy) {
    prefetchWorker.terminate();
    prefetchWorker = null;
  }
}

/** The puzzle image at the requested maximum dimension. */
export async function loadPuzzleImage(source: PuzzleSource, maxDim: number): Promise<AnyCanvas> {
  const key = sourceKey(source, maxDim);
  if (prefetched?.key === key) {
    const p = prefetched.img;
    prefetched = null;
    try {
      return await p;
    } catch {
      /* fall through and render again */
    }
  }
  dropPrefetch();
  return renderPuzzleImage(source, maxDim);
}

/** True when the picture is already generated (or being generated) in the background. */
export function isPrefetched(source: PuzzleSource, maxDim: number): boolean {
  return prefetched?.key === sourceKey(source, maxDim);
}

async function renderPuzzleImage(source: PuzzleSource, maxDim: number): Promise<AnyCanvas> {
  if (source.kind === 'motif') {
    const w = maxDim;
    const h = Math.round(w / ART_ASPECT);
    return renderMotifAsync(source.motif, source.seed, w, h);
  }
  const blob = source.kind === 'pack' ? await (await fetch(source.url)).blob() : await blobGet(source.blobKey);
  if (!blob) throw new Error('image missing');
  const bmp = await createImageBitmap(blob);
  const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
  const c = toCanvas(bmp, Math.round(bmp.width * scale), Math.round(bmp.height * scale));
  bmp.close();
  return c;
}

/** Thumbnails rendered sequentially in the background, cached in memory. */
const thumbCache = new Map<string, string>();
const thumbQueue: { key: string; source: PuzzleSource; w: number; resolve: (url: string) => void }[] = [];
let thumbBusy = false;

function sourceKey(s: PuzzleSource, w: number): string {
  return `${sourceId(s)}:${w}`;
}

export function thumbnail(source: PuzzleSource, w = 320): Promise<string> {
  const key = sourceKey(source, w);
  const hit = thumbCache.get(key);
  if (hit) return Promise.resolve(hit);
  return new Promise((resolve) => {
    thumbQueue.push({ key, source, w, resolve });
    void pumpThumbs();
  });
}

async function pumpThumbs(): Promise<void> {
  if (thumbBusy) return;
  thumbBusy = true;
  while (thumbQueue.length) {
    const job = thumbQueue.shift()!;
    const hit = thumbCache.get(job.key);
    if (hit) {
      job.resolve(hit);
      continue;
    }
    try {
      let c: AnyCanvas;
      if (job.source.kind === 'motif') c = await renderMotifAsync(job.source.motif, job.source.seed, job.w, Math.round(job.w / ART_ASPECT));
      else c = await loadPuzzleImage(job.source, job.w);
      const url = await canvasToUrl(c);
      if (thumbCache.size > 400) thumbCache.delete(thumbCache.keys().next().value as string);
      thumbCache.set(job.key, url);
      job.resolve(url);
    } catch {
      job.resolve('');
    }
    await new Promise((r) => setTimeout(r, 0));
  }
  thumbBusy = false;
}

async function canvasToUrl(c: AnyCanvas): Promise<string> {
  if ('convertToBlob' in c) {
    const blob = await (c as OffscreenCanvas).convertToBlob({ type: 'image/jpeg', quality: 0.85 });
    return URL.createObjectURL(blob);
  }
  return (c as HTMLCanvasElement).toDataURL('image/jpeg', 0.85);
}

/** Full-resolution export without puzzle lines (PNG). */
export async function exportImage(source: PuzzleSource, width: number): Promise<Blob> {
  let c: AnyCanvas;
  if (source.kind === 'motif') c = await renderMotifAsync(source.motif, source.seed, width, Math.round(width / ART_ASPECT));
  else c = await loadPuzzleImage(source, 100000);
  if ('convertToBlob' in c) return (c as OffscreenCanvas).convertToBlob({ type: 'image/png' });
  return new Promise((res, rej) => (c as HTMLCanvasElement).toBlob((b) => (b ? res(b) : rej(new Error('export failed'))), 'image/png'));
}

export function canvasFromImage(c: AnyCanvas): AnyCanvas {
  const out = makeCanvas(c.width, c.height);
  ctx2d(out).drawImage(c as CanvasImageSource, 0, 0);
  return out;
}

/** Downscale a picked photo and store it as JPEG for custom puzzles. */
export class BadImageError extends Error {}

export async function prepareCustomImage(file: File, maxDim = 4096): Promise<{ blob: Blob; aspect: number }> {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    throw new BadImageError(file.name);
  }
  const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * scale));
  c.height = Math.max(1, Math.round(bmp.height * scale));
  const x = c.getContext('2d')!;
  // JPEG has no transparency: give transparent PNGs/WebPs (logos, stickers) a light backing instead of black
  x.fillStyle = '#f4f1ea';
  x.fillRect(0, 0, c.width, c.height);
  x.imageSmoothingQuality = 'high';
  x.drawImage(bmp, 0, 0, c.width, c.height);
  const aspect = c.width / c.height;
  bmp.close();
  const blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('encode failed'))), 'image/jpeg', 0.92));
  return { blob, aspect };
}
