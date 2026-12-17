/**
 * Multiplayer client. Rooms are identified by a short code; the server relays messages in a
 * single global order so every client applies co-op table operations identically.
 */
import { settings } from '../core/settings';
import type { PuzzleConfig } from '../core/config';

export type MpMode = 'coop' | 'race';

export interface MpPlayer {
  id: string;
  name: string;
  color: string;
  progress: number;
  finished?: number;
}

export type MpMessage = Record<string, unknown> & { t: string; from?: string };

export class MpSession {
  ws: WebSocket;
  me = '';
  room = '';
  host = '';
  mode: MpMode = 'coop';
  players = new Map<string, MpPlayer>();
  config: PuzzleConfig | null = null;
  private handlers = new Set<(m: MpMessage) => void>();
  private ready: Promise<void>;
  closed = false;

  constructor(url: string) {
    this.ws = new WebSocket(url);
    this.ready = new Promise((resolve, reject) => {
      const to = setTimeout(() => reject(new Error('timeout')), 5000);
      this.ws.onopen = () => {
        clearTimeout(to);
        resolve();
      };
      this.ws.onerror = () => {
        clearTimeout(to);
        reject(new Error('connection failed'));
      };
    });
    this.ws.onmessage = (e) => {
      let m: MpMessage;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      this.handleInternal(m);
      for (const h of this.handlers) h(m);
    };
    this.ws.onclose = () => {
      this.closed = true;
      for (const h of this.handlers) h({ t: 'closed' });
    };
  }

  get isHost(): boolean {
    return this.me === this.host;
  }

  private handleInternal(m: MpMessage): void {
    switch (m.t) {
      case 'welcome':
        this.me = String(m.id);
        this.room = String(m.room);
        this.host = String(m.host);
        this.mode = (m.mode as MpMode) ?? 'coop';
        break;
      case 'players':
        this.players.clear();
        for (const p of m.players as MpPlayer[]) this.players.set(p.id, { ...p, progress: p.progress ?? 0 });
        this.host = String(m.host ?? this.host);
        break;
      case 'start':
        this.config = m.config as PuzzleConfig;
        break;
      case 'progress': {
        const p = this.players.get(String(m.from));
        if (p) p.progress = Number(m.v);
        break;
      }
      case 'finish': {
        const p = this.players.get(String(m.from));
        if (p) {
          p.finished = Number(m.time);
          p.progress = 1;
        }
        break;
      }
    }
  }

  async create(mode: MpMode): Promise<void> {
    await this.ready;
    this.send({ t: 'create', mode, name: playerName() });
    await this.waitFor('welcome');
  }

  async join(code: string): Promise<void> {
    await this.ready;
    this.send({ t: 'join', room: code.toUpperCase().trim(), name: playerName() });
    const m = await this.waitFor('welcome', 'error');
    if (m.t === 'error') throw new Error(String(m.message));
  }

  waitFor(...types: string[]): Promise<MpMessage> {
    return new Promise((resolve, reject) => {
      const to = setTimeout(() => {
        off();
        reject(new Error('timeout'));
      }, 6000);
      const off = this.on((m) => {
        if (types.includes(m.t)) {
          clearTimeout(to);
          off();
          resolve(m);
        }
      });
    });
  }

  send(m: MpMessage): void {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }

  on(fn: (m: MpMessage) => void): () => void {
    this.handlers.add(fn);
    return () => this.handlers.delete(fn);
  }

  leave(): void {
    this.closed = true;
    try {
      this.ws.close();
    } catch {
      /* ignore */
    }
  }
}

export function playerName(): string {
  return settings().playerName.trim() || (({ de: 'Spieler', fr: 'Joueur', es: 'Jugador', it: 'Giocatore', pt: 'Jogador' } as Record<string, string>)[settings().lang] ?? 'Player') + '-' + Math.floor(Math.random() * 900 + 100);
}

/** Server URL: settings, or the host the game is served from (dev/LAN), or localhost. */
export function serverUrl(): string {
  const s = settings().serverUrl.trim();
  if (s) return s.replace(/^http/, 'ws').replace(/\/$/, '') + '/ws';
  const host = location.hostname || 'localhost';
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${host}:8787/ws`;
}

/** Shared state for the currently running multiplayer game (set by the lobby). */
export let activeSession: MpSession | null = null;
export function setActiveSession(s: MpSession | null): void {
  activeSession = s;
}
