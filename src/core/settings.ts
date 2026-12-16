import { store } from './storage';

export type Quality = 'auto' | 'medium' | 'high' | 'ultra';
export type Lang = 'de' | 'en';

export interface Settings {
  lang: Lang;
  musicVolume: number;
  sfxVolume: number;
  quality: Quality;
  showTimer: boolean;
  allowRotation: boolean;
  snapStrength: number; // 0.6 .. 1.6
  ghostImage: boolean;
  boardSnap: boolean;
  reducedMotion: boolean;
  haptics: boolean;
  playerName: string;
  serverUrl: string;
  table: string;
  tutorialSeen: boolean;
}

function defaultLang(): Lang {
  try {
    return navigator.language?.toLowerCase().startsWith('de') ? 'de' : 'en';
  } catch {
    return 'de';
  }
}

export const DEFAULT_SETTINGS: Settings = {
  lang: defaultLang(),
  musicVolume: 0.45,
  sfxVolume: 0.8,
  quality: 'auto',
  showTimer: true,
  allowRotation: true,
  snapStrength: 1,
  ghostImage: false,
  boardSnap: true,
  reducedMotion: false,
  haptics: true,
  playerName: '',
  serverUrl: '',
  table: 'oak',
  tutorialSeen: false,
};

let current: Settings = { ...DEFAULT_SETTINGS, ...store.get<Partial<Settings>>('settings', {}) };
const listeners = new Set<(s: Settings) => void>();

export function settings(): Settings {
  return current;
}

export function updateSettings(patch: Partial<Settings>): void {
  current = { ...current, ...patch };
  store.set('settings', current);
  for (const l of listeners) l(current);
}

export function onSettings(fn: (s: Settings) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Puzzle image width for the chosen quality (4K = 3840 px wide artwork). */
export function imageWidth(q: Quality = current.quality): number {
  if (q === 'ultra') return 3840;
  if (q === 'high') return 2880;
  if (q === 'medium') return 1920;
  // auto: by device memory and screen size
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
  const screenPx = Math.max(screen.width, screen.height) * (window.devicePixelRatio || 1);
  if (mem >= 8 && screenPx >= 2500) return 3840;
  if (mem >= 4 && screenPx >= 1600) return 2880;
  return 1920;
}
