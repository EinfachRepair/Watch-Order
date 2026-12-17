/// <reference lib="webworker" />
/** Renders artwork and table textures off the main thread so menus and the table stay smooth. */
import { renderMotif } from './index';
import { tableTexture } from '../render/tableTextures';

type Job = { id: number; motif: string; seed: number; w: number; h: number } | { id: number; table: string };

self.onmessage = async (e: MessageEvent<Job>) => {
  const job = e.data;
  try {
    let bmp: ImageBitmap;
    if ('table' in job) {
      // copy instead of transfer: the worker keeps its cached texture for the next request
      bmp = await createImageBitmap(tableTexture(job.table) as OffscreenCanvas);
    } else {
      bmp = (renderMotif(job.motif, job.seed, job.w, job.h) as OffscreenCanvas).transferToImageBitmap();
    }
    (self as unknown as Worker).postMessage({ id: job.id, bmp }, [bmp]);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id: job.id, error: String(err) });
  }
};
