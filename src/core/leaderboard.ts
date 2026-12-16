/** Leaderboards: always local, plus an optional online backend (bundled server or Steam). */
import { store } from './storage';
import { settings } from './settings';

export interface LbEntry {
  name: string;
  time: number;
  ts: number;
  me?: boolean;
}

const MAX = 25;

export function localBoard(board: string): LbEntry[] {
  return store.get<LbEntry[]>('lb.' + board, []);
}

export function submitLocal(board: string, e: LbEntry): number {
  const list = localBoard(board);
  list.push(e);
  list.sort((a, b) => a.time - b.time);
  const trimmed = list.slice(0, MAX);
  store.set('lb.' + board, trimmed);
  return trimmed.indexOf(e) + 1;
}

export function boards(prefix: string): string[] {
  return store.keys('lb.' + prefix).map((k) => k.slice(3));
}

function baseUrl(): string | null {
  const u = settings().serverUrl.trim();
  if (!u) return null;
  return u.replace(/^ws/, 'http').replace(/\/$/, '');
}

export async function submitOnline(board: string, name: string, time: number): Promise<boolean> {
  const b = baseUrl();
  if (!b) return false;
  try {
    const r = await fetch(`${b}/api/leaderboard/${encodeURIComponent(board)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name, time }),
    });
    return r.ok;
  } catch {
    return false;
  }
}

export async function fetchOnline(board: string): Promise<LbEntry[] | null> {
  const b = baseUrl();
  if (!b) return null;
  try {
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), 4000);
    const r = await fetch(`${b}/api/leaderboard/${encodeURIComponent(board)}`, { signal: ctrl.signal });
    clearTimeout(to);
    if (!r.ok) return null;
    return (await r.json()) as LbEntry[];
  } catch {
    return null;
  }
}
