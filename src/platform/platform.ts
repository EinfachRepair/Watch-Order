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
  /** provided by Capacitor's native bridge on Android/iOS, even without @capacitor/core bundled */
  nativePromise?(plugin: string, method: string, options?: Record<string, unknown>): Promise<any>;
}

/** Calls a native Capacitor plugin method (registered plugin object or raw native bridge). */
export async function capCall<T = any>(plugin: string, method: string, options: Record<string, unknown> = {}): Promise<T> {
  const cap = window.Capacitor;
  const obj = cap?.Plugins?.[plugin];
  if (obj && typeof obj[method] === 'function') return obj[method](options);
  if (cap?.nativePromise) return cap.nativePromise(plugin, method, options);
  throw new Error(`Capacitor plugin ${plugin} not available`);
}

function isCapNative(): boolean {
  return !!window.Capacitor?.isNativePlatform?.();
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
  if (isCapNative()) {
    // write to the app cache, then open the system share sheet (Save to Photos / Files / Drive …)
    const data = (await blobToDataUrl(blob)).split(',')[1];
    const res = await capCall<{ uri: string }>('Filesystem', 'writeFile', { path: fileName, data, directory: 'CACHE', recursive: true });
    try {
      await capCall('Share', 'share', { title: fileName, files: [res.uri] });
    } catch {
      /* user closed the share sheet */
    }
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
    if (isCapNative()) void capCall('Haptics', 'impact', { style: ms > 30 ? 'MEDIUM' : 'LIGHT' }).catch(() => undefined);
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
