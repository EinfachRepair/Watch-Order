#!/usr/bin/env node
/**
 * Puzzlara game server
 *  - WebSocket rooms for multiplayer (co-op and race). Messages are relayed to every member of a
 *    room in one global order, so all clients apply co-op table operations identically.
 *  - Online leaderboards over a tiny REST API, persisted to a JSON file.
 *  - Optionally serves the built web client (dist/) so one process can host a LAN party.
 *
 * Usage: node server/server.mjs [--port 8787] [--data server/data] [--static dist]
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => {
  const i = process.argv.indexOf('--' + name);
  return i > 0 ? process.argv[i + 1] : process.env['PUZZLARA_' + name.toUpperCase()] ?? def;
};
const PORT = Number(arg('port', 8787));
const DATA_DIR = path.resolve(arg('data', path.join(here, 'data')));
const STATIC_DIR = path.resolve(arg('static', path.join(here, '..', 'dist')));
const MAX_ROOM = 8;
const MAX_MSG = 256 * 1024;
const LB_SIZE = 100;
const COLORS = ['#ffb347', '#7cc6fe', '#b28dff', '#7ee08a', '#ff7b9c', '#ffe066', '#4fd1c5', '#f6a6ff'];

// ------------------------------------------------------------------ leaderboards
fs.mkdirSync(DATA_DIR, { recursive: true });
const LB_FILE = path.join(DATA_DIR, 'leaderboards.json');
let boards = {};
try {
  boards = JSON.parse(fs.readFileSync(LB_FILE, 'utf8'));
} catch {
  boards = {};
}
let saveTimer = null;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const tmp = LB_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(boards));
    fs.renameSync(tmp, LB_FILE);
  }, 1000);
}

const validBoard = (b) => /^[a-z0-9-]{1,64}$/i.test(b);
const cleanName = (n) =>
  String(n ?? '')
    .replace(/[\u0000-\u001f<>]/g, '')
    .trim()
    .slice(0, 20) || 'Player';

const rate = new Map(); // ip -> [timestamps]
function limited(ip, perMinute = 30) {
  const now = Date.now();
  const list = (rate.get(ip) ?? []).filter((t) => now - t < 60000);
  list.push(now);
  rate.set(ip, list);
  return list.length > perMinute;
}

function submitScore(board, name, time) {
  const list = boards[board] ?? (boards[board] = []);
  const entry = { name: cleanName(name), time: Math.round(time), ts: Date.now() };
  // one entry per name: keep the best
  const prev = list.findIndex((e) => e.name === entry.name);
  if (prev >= 0) {
    if (list[prev].time <= entry.time) return list.indexOf(list[prev]) + 1;
    list.splice(prev, 1);
  }
  list.push(entry);
  list.sort((a, b) => a.time - b.time);
  boards[board] = list.slice(0, LB_SIZE);
  persist();
  return boards[board].indexOf(entry) + 1;
}

// ------------------------------------------------------------------ http
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, {
    'content-type': type,
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
  });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  const ip = req.socket.remoteAddress ?? '?';
  if (req.method === 'OPTIONS') return send(res, 204, '');
  if (url.pathname === '/health') return send(res, 200, { ok: true, rooms: rooms.size });
  const m = url.pathname.match(/^\/api\/leaderboard\/([^/]+)$/);
  if (m) {
    const board = decodeURIComponent(m[1]);
    if (!validBoard(board)) return send(res, 400, { error: 'bad board' });
    if (req.method === 'GET') return send(res, 200, (boards[board] ?? []).slice(0, 50));
    if (req.method === 'POST') {
      if (limited(ip)) return send(res, 429, { error: 'slow down' });
      let body = '';
      req.on('data', (c) => {
        body += c;
        if (body.length > 2048) req.destroy();
      });
      req.on('end', () => {
        try {
          const { name, time } = JSON.parse(body);
          // plausibility: no puzzle can be solved in under 5 seconds or take more than 30 days
          if (!Number.isFinite(time) || time < 5 || time > 30 * 86400) return send(res, 400, { error: 'bad time' });
          send(res, 200, { rank: submitScore(board, name, time) });
        } catch {
          send(res, 400, { error: 'bad json' });
        }
      });
      return;
    }
    return send(res, 405, { error: 'method' });
  }
  // static client
  if (req.method === 'GET' && fs.existsSync(STATIC_DIR)) {
    let file = path.normalize(path.join(STATIC_DIR, decodeURIComponent(url.pathname)));
    if (!file.startsWith(STATIC_DIR)) return send(res, 403, 'forbidden', 'text/plain');
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (fs.existsSync(file)) return send(res, 200, fs.readFileSync(file), MIME[path.extname(file)] ?? 'application/octet-stream');
  }
  send(res, 404, { error: 'not found' });
});

// ------------------------------------------------------------------ rooms
/** @type {Map<string, {code:string, mode:string, host:string, members:Map<string, any>, config:any, created:number}>} */
const rooms = new Map();
let nextId = 1;

function roomCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (;;) {
    let c = '';
    for (let i = 0; i < 4; i++) c += A[Math.floor(Math.random() * A.length)];
    if (!rooms.has(c)) return c;
  }
}

function playersMsg(room) {
  return {
    t: 'players',
    host: room.host,
    players: [...room.members.values()].map((p) => ({ id: p.id, name: p.name, color: p.color, progress: p.progress, finished: p.finished })),
  };
}

function broadcast(room, msg) {
  const data = JSON.stringify(msg);
  for (const p of room.members.values()) if (p.ws.readyState === 1) p.ws.send(data);
}

function leave(client) {
  const room = client.room && rooms.get(client.room);
  if (!room) return;
  room.members.delete(client.id);
  client.room = null;
  if (!room.members.size) {
    rooms.delete(room.code);
    return;
  }
  if (room.host === client.id) room.host = room.members.keys().next().value;
  broadcast(room, { t: 'left', id: client.id, name: client.name });
  broadcast(room, playersMsg(room));
}

function joinRoom(client, room, name) {
  client.name = cleanName(name);
  client.room = room.code;
  const used = new Set([...room.members.values()].map((p) => p.color));
  client.color = COLORS.find((c) => !used.has(c)) ?? COLORS[room.members.size % COLORS.length];
  client.progress = 0;
  client.finished = undefined;
  room.members.set(client.id, client);
  client.ws.send(JSON.stringify({ t: 'welcome', id: client.id, room: room.code, host: room.host, mode: room.mode }));
  broadcast(room, playersMsg(room));
  broadcast(room, { t: 'joined', id: client.id, name: client.name });
  // late joiner: hand over the running game
  if (room.config) client.ws.send(JSON.stringify({ t: 'start', config: room.config, from: room.host }));
}

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: MAX_MSG });
wss.on('connection', (ws) => {
  const client = { id: 'p' + (nextId++).toString(36), ws, room: null, name: '', color: '', progress: 0, finished: undefined, alive: true };
  ws.on('pong', () => (client.alive = true));
  ws.on('message', (raw) => {
    let m;
    try {
      m = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (!m || typeof m.t !== 'string') return;
    const room = client.room && rooms.get(client.room);
    switch (m.t) {
      case 'create': {
        leave(client);
        const code = roomCode();
        const r = { code, mode: m.mode === 'race' ? 'race' : 'coop', host: client.id, members: new Map(), config: null, created: Date.now() };
        rooms.set(code, r);
        joinRoom(client, r, m.name);
        return;
      }
      case 'join': {
        const r = rooms.get(String(m.room ?? '').toUpperCase());
        if (!r) return ws.send(JSON.stringify({ t: 'error', message: 'Room not found' }));
        if (r.members.size >= MAX_ROOM) return ws.send(JSON.stringify({ t: 'error', message: 'Room is full' }));
        leave(client);
        joinRoom(client, r, m.name);
        return;
      }
      case 'leave':
        leave(client);
        return;
    }
    if (!room) return;
    if (m.t === 'start') {
      if (client.id !== room.host) return;
      room.config = m.config;
      for (const p of room.members.values()) {
        p.progress = 0;
        p.finished = undefined;
      }
    }
    if (m.t === 'progress') client.progress = Math.max(0, Math.min(1, Number(m.v) || 0));
    if (m.t === 'finish') {
      client.finished = Number(m.time) || 0;
      client.progress = 1;
    }
    // relay everything else in global order, stamped with the sender
    m.from = client.id;
    broadcast(room, m);
  });
  ws.on('close', () => leave(client));
});

// drop dead connections and stale rooms
setInterval(() => {
  for (const ws of wss.clients) {
    const c = [...rooms.values()].flatMap((r) => [...r.members.values()]).find((p) => p.ws === ws);
    if (c && !c.alive) {
      ws.terminate();
      continue;
    }
    if (c) c.alive = false;
    ws.ping();
  }
}, 30000).unref();

server.listen(PORT, () => {
  console.log(`Puzzlara server on http://localhost:${PORT}  (ws path /ws, leaderboards in ${LB_FILE})`);
});

export { server };
