/// <reference lib="webworker" />
/** Renders artwork off the main thread so menus stay smooth while 4K images are painted. */
import { renderMotif } from './index';

self.onmessage = (e: MessageEvent<{ id: number; motif: string; seed: number; w: number; h: number }>) => {
  const { id, motif, seed, w, h } = e.data;
  try {
    const canvas = renderMotif(motif, seed, w, h) as OffscreenCanvas;
    const bmp = canvas.transferToImageBitmap();
    (self as unknown as Worker).postMessage({ id, bmp }, [bmp]);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, error: String(err) });
  }
};
