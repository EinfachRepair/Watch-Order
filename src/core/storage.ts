/**
 * Persistence: small JSON values in localStorage (synchronous, survives in Electron and
 * Capacitor WebViews; Steam Cloud syncs the Electron userData folder) and large binary data
 * (custom images) in IndexedDB.
 */
const PREFIX = 'puzzlara.';

const memory = new Map<string, string>();

function ls(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export const store = {
  get<T>(key: string, fallback: T): T {
    try {
      // memory holds what could not be written to disk this session – it is newer than the disk copy
      const raw = memory.get(key) ?? ls()?.getItem(PREFIX + key) ?? null;
      return raw === null ? fallback : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown): void {
    const raw = JSON.stringify(value);
    const s = ls();
    if (!s) {
      memory.set(key, raw);
      return;
    }
    // quota exceeded → drop the oldest resumable puzzle saves (never the profile) and try again
    for (let attempt = 0; attempt < 6; attempt++) {
      try {
        s.setItem(PREFIX + key, raw);
        memory.delete(key);
        return;
      } catch {
        if (!evictOldestSave(s, key)) break;
      }
    }
    memory.set(key, raw); // still no room → keep it for this session at least
  },
  remove(key: string): void {
    try {
      ls()?.removeItem(PREFIX + key);
    } catch {
      /* ignore */
    }
    memory.delete(key);
  },
  keys(prefix = ''): string[] {
    const s = ls();
    const out: string[] = [];
    if (s) for (let i = 0; i < s.length; i++) {
      const k = s.key(i);
      if (k && k.startsWith(PREFIX + prefix)) out.push(k.slice(PREFIX.length));
    }
    for (const k of memory.keys()) if (k.startsWith(prefix) && !out.includes(k)) out.push(k);
    return out;
  },
};

/** Remove the least recently saved `save.*` entry other than `keep`; false if there is none. */
function evictOldestSave(s: Storage, keep: string): boolean {
  let oldest: string | null = null;
  let oldestTs = Infinity;
  for (let i = 0; i < s.length; i++) {
    const k = s.key(i);
    if (!k || !k.startsWith(PREFIX + 'save.') || k === PREFIX + keep) continue;
    let ts = 0;
    try {
      ts = (JSON.parse(s.getItem(k) ?? '{}') as { ts?: number }).ts ?? 0;
    } catch {
      /* unreadable → evict first */
    }
    if (ts < oldestTs) {
      oldestTs = ts;
      oldest = k;
    }
  }
  if (!oldest) return false;
  s.removeItem(oldest);
  return true;
}

// ---------- IndexedDB blobs ----------
let dbPromise: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open('puzzlara', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('blobs');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

export async function blobPut(key: string, blob: Blob): Promise<void> {
  const d = await db();
  await new Promise<void>((res, rej) => {
    const tx = d.transaction('blobs', 'readwrite');
    tx.objectStore('blobs').put(blob, key);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

export async function blobGet(key: string): Promise<Blob | null> {
  const d = await db();
  return new Promise((res, rej) => {
    const tx = d.transaction('blobs', 'readonly');
    const r = tx.objectStore('blobs').get(key);
    r.onsuccess = () => res((r.result as Blob) ?? null);
    r.onerror = () => rej(r.error);
  });
}

export async function blobDelete(key: string): Promise<void> {
  const d = await db();
  await new Promise<void>((res) => {
    const tx = d.transaction('blobs', 'readwrite');
    tx.objectStore('blobs').delete(key);
    tx.oncomplete = () => res();
    tx.onerror = () => res();
  });
}
