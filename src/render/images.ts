/** Loading puzzle images (procedural motifs or the player's own photos), thumbnails and exports. */
import { renderMotif } from '../art/index';
import { ART_ASPECT } from '../art/catalog';
import { type AnyCanvas, makeCanvas, ctx2d } from '../art/kit';
import { blobGet } from '../core/storage';
import { sourceId, type PuzzleSource } from '../core/config';

let worker: Worker | null = null;
let workerBroken = false;
let reqId = 0;
const pending = new Map<number, { resolve: (b: ImageBitmap) => void; reject: (e: unknown) => void }>();

function getWorker(): Worker | null {
  if (workerBroken || typeof OffscreenCanvas === 'undefined') return null;
  if (!worker) {
    try {
      worker = new Worker(new URL('../art/artWorker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e) => {
        const p = pending.get(e.data.id);
        if (!p) return;
        pending.delete(e.data.id);
        if (e.data.error) p.reject(e.data.error);
        else p.resolve(e.data.bmp);
      };
      worker.onerror = () => {
        workerBroken = true;
        for (const p of pending.values()) p.reject('worker error');
        pending.clear();
      };
    } catch {
      workerBroken = true;
      return null;
    }
  }
  return worker;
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

export async function renderMotifAsync(motif: string, seed: number, w: number, h: number): Promise<AnyCanvas> {
  const wk = getWorker();
  if (wk) {
    try {
      const bmp = await new Promise<ImageBitmap>((resolve, reject) => {
        const id = ++reqId;
        pending.set(id, { resolve, reject });
        wk.postMessage({ id, motif, seed, w, h });
      });
      const c = toCanvas(bmp, w, h);
      bmp.close();
      return c;
    } catch {
      workerBroken = true;
    }
  }
  await new Promise((r) => setTimeout(r, 0));
  return renderMotif(motif, seed, w, h);
}

/** The puzzle image at the requested maximum dimension. */
export async function loadPuzzleImage(source: PuzzleSource, maxDim: number): Promise<AnyCanvas> {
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
export async function prepareCustomImage(file: File, maxDim = 4096): Promise<{ blob: Blob; aspect: number }> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
  const c = toCanvas(bmp, Math.round(bmp.width * scale), Math.round(bmp.height * scale));
  const aspect = c.width / c.height;
  bmp.close();
  const blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('encode failed'))), 'image/jpeg', 0.92));
  return { blob, aspect };
}
