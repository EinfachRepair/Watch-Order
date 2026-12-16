/**
 * Platform abstraction: web, Electron (Steam PC build) and Capacitor (Android/iOS).
 * The native layers expose optional hooks on window; everything degrades gracefully.
 */
interface NativeBridge {
  platform: 'electron';
  saveImage(fileName: string, dataUrl: string): Promise<boolean>;
  steamUnlock?(apiName: string): void;
  steamSubmitScore?(board: string, seconds: number): void;
  steamFriendsInvite?(roomCode: string): void;
  isSteam?: boolean;
  quit(): void;
  setFullscreen?(on: boolean): void;
}

interface CapacitorLike {
  isNativePlatform?(): boolean;
  getPlatform?(): string;
  Plugins?: Record<string, any>;
}

declare global {
  interface Window {
    puzzlaraNative?: NativeBridge;
    Capacitor?: CapacitorLike;
  }
}

export function nativeBridge(): NativeBridge | undefined {
  return window.puzzlaraNative;
}

export function platformName(): 'electron' | 'android' | 'ios' | 'web' {
  if (window.puzzlaraNative) return 'electron';
  const p = window.Capacitor?.getPlatform?.();
  if (p === 'android' || p === 'ios') return p;
  return 'web';
}

export function isTouchDevice(): boolean {
  return matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
}

/** Saves/shares an exported image using the best mechanism of the current platform. */
export async function saveImageFile(blob: Blob, fileName: string): Promise<boolean> {
  const native = nativeBridge();
  if (native) return native.saveImage(fileName, await blobToDataUrl(blob));
  const cap = window.Capacitor;
  const fs = cap?.Plugins?.Filesystem;
  const share = cap?.Plugins?.Share;
  if (cap?.isNativePlatform?.() && fs) {
    const data = (await blobToDataUrl(blob)).split(',')[1];
    const res = await fs.writeFile({ path: fileName, data, directory: 'DOCUMENTS', recursive: true });
    if (share) await share.share({ title: fileName, url: res.uri });
    return true;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
}

export function haptic(ms = 10): void {
  try {
    const h = window.Capacitor?.Plugins?.Haptics;
    if (h) h.impact({ style: 'LIGHT' });
    else navigator.vibrate?.(ms);
  } catch {
    /* ignore */
  }
}

export function steamUnlock(apiName: string): void {
  nativeBridge()?.steamUnlock?.(apiName);
}

export function quitApp(): void {
  nativeBridge()?.quit();
}
