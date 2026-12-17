/// <reference types="node" />
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';

let base = '';
let wsUrl = '';
let close: () => void = () => {};

beforeAll(async () => {
  process.env.PUZZLARA_PORT = '0';
  process.env.PUZZLARA_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'puzzlara-test-'));
  // @ts-expect-error plain ESM module without types
  const mod = await import('../server/server.mjs');
  const server = mod.server as import('node:http').Server;
  if (!server.listening) await new Promise((r) => server.once('listening', r));
  const port = (server.address() as AddressInfo).port;
  base = `http://localhost:${port}`;
  wsUrl = `ws://localhost:${port}/ws`;
  close = () => server.close();
});
afterAll(() => close());

type Msg = Record<string, unknown> & { t: string };
function client(): Promise<{ ws: WebSocket; msgs: Msg[]; next: (t: string) => Promise<Msg>; send: (m: Msg) => void }> {
  return new Promise((resolve) => {
    const ws = new WebSocket(wsUrl);
    const msgs: Msg[] = [];
    const waiters: { t: string; res: (m: Msg) => void }[] = [];
    ws.on('message', (d) => {
      const m = JSON.parse(String(d)) as Msg;
      msgs.push(m);
      const i = waiters.findIndex((w) => w.t === m.t);
      if (i >= 0) waiters.splice(i, 1)[0].res(m);
    });
    const next = (t: string) => {
      const have = msgs.findIndex((m) => m.t === t && !(m as { _seen?: boolean })._seen);
      if (have >= 0) {
        (msgs[have] as { _seen?: boolean })._seen = true;
        return Promise.resolve(msgs[have]);
      }
      return new Promise<Msg>((res) => waiters.push({ t, res: (m) => ((m as { _seen?: boolean })._seen = true, res(m)) }));
    };
    ws.on('open', () => resolve({ ws, msgs, next, send: (m) => ws.send(JSON.stringify(m)) }));
  });
}

describe('multiplayer server', () => {
  it('creates rooms, lets friends join and relays in one global order', async () => {
    const a = await client();
    a.send({ t: 'create', mode: 'coop', name: 'Anna' });
    const w = await a.next('welcome');
    expect(String(w.room)).toMatch(/^[A-Z0-9]{4}$/);
    const b = await client();
    b.send({ t: 'join', room: String(w.room).toLowerCase(), name: 'Ben' });
    const wb = await b.next('welcome');
    expect(wb.host).toBe(w.id);
    const players = await b.next('players');
    expect((players.players as unknown[]).length).toBe(2);

    // both send interleaved ops; both must observe the identical order
    for (let i = 0; i < 20; i++) (i % 2 ? a : b).send({ t: 'drop', p: i });
    await new Promise((r) => setTimeout(r, 300));
    const order = (c: { msgs: Msg[] }) => c.msgs.filter((m) => m.t === 'drop').map((m) => `${m.from}:${m.p}`);
    expect(order(a)).toHaveLength(20);
    expect(order(a)).toEqual(order(b));

    // only the host may start; late joiners receive the running config
    b.send({ t: 'start', config: { id: 'nope' } });
    a.send({ t: 'start', config: { id: 'game-1' } });
    expect(((await b.next('start')).config as { id: string }).id).toBe('game-1');
    const c = await client();
    c.send({ t: 'join', room: w.room, name: 'Cleo' });
    expect(((await c.next('start')).config as { id: string }).id).toBe('game-1');

    // host leaves → host is reassigned to the next member
    a.ws.close();
    expect((await b.next('left')).name).toBe('Anna');
    await new Promise((r) => setTimeout(r, 100));
    expect(b.msgs.filter((m) => m.t === 'players').pop()!.host).toBe(wb.id);
    b.ws.close();
    c.ws.close();
  });

  it('relays only game messages, and table snapshots only from the host', async () => {
    const a = await client();
    a.send({ t: 'create', mode: 'coop', name: 'Host' });
    const w = await a.next('welcome');
    const b = await client();
    b.send({ t: 'join', room: w.room, name: 'Guest' });
    await b.next('welcome');
    await a.next('joined');
    b.send({ t: 'players', host: 'evil', players: [] }); // spoofed server message
    b.send({ t: 'state', state: { groups: [] } }); // guest may not overwrite the table
    a.send({ t: 'state', state: { groups: [], z: 7 } });
    const st = await b.next('state');
    expect((st.state as { z: number }).z).toBe(7);
    await new Promise((r) => setTimeout(r, 150));
    expect(a.msgs.some((m) => m.t === 'players' && m.host === 'evil')).toBe(false);
    expect(a.msgs.filter((m) => m.t === 'state')).toHaveLength(1);
    a.ws.close();
    b.ws.close();
  });

  it('rejects unknown rooms', async () => {
    const a = await client();
    a.send({ t: 'join', room: 'ZZZZ', name: 'x' });
    expect((await a.next('error')).message).toMatch(/not found/i);
    a.ws.close();
  });
});

describe('leaderboard API', () => {
  it('stores the best time per player and rejects implausible times', async () => {
    const post = (name: string, time: number) => fetch(`${base}/api/leaderboard/daily-2026-12-16`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, time }) });
    expect((await post('Anna', 2)).status).toBe(400);
    expect((await post('Anna', 120)).status).toBe(200);
    expect((await post('Anna', 150)).status).toBe(200);
    expect((await post('Ben', 90)).status).toBe(200);
    expect((await post('<script>', 100)).status).toBe(200);
    const list = (await (await fetch(`${base}/api/leaderboard/daily-2026-12-16`)).json()) as { name: string; time: number }[];
    expect(list.map((e) => [e.name, e.time])).toEqual([
      ['Ben', 90],
      ['script', 100],
      ['Anna', 120],
    ]);
    expect((await fetch(`${base}/api/leaderboard/bad%20board!`)).status).toBe(400);
    expect((await fetch(`${base}/api/leaderboard/anything-goes`)).status).toBe(400); // no free-form boards
  });

  it('survives malformed URLs', async () => {
    expect((await fetch(`${base}/api/leaderboard/%E0%A4%A`)).status).toBe(400);
    expect((await fetch(`${base}/%E0%A4%A`)).status).toBe(400);
    expect((await fetch(`${base}/health`)).status).toBe(200); // still alive
  });
});
