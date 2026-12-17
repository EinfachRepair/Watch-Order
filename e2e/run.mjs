#!/usr/bin/env node
/**
 * End-to-end test of the production build: starts the game server (which also serves dist/),
 * then plays through the main features in real browsers with real mouse input.
 *   npm run build && npm run e2e
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPlaywright, solveWithMouse } from './helpers.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(root, 'e2e', 'out');
const PORT = 8790 + Math.floor(Math.random() * 100);
const BASE = `http://localhost:${PORT}/`;
fs.mkdirSync(OUT, { recursive: true });
if (!fs.existsSync(path.join(root, 'dist', 'index.html'))) {
  console.error('dist/ missing – run `npm run build` first');
  process.exit(1);
}

const data = fs.mkdtempSync(path.join(os.tmpdir(), 'puzzlara-e2e-'));
const server = spawn(process.execPath, [path.join(root, 'server', 'server.mjs'), '--port', String(PORT), '--data', data, '--static', path.join(root, 'dist')], { stdio: 'pipe' });
await new Promise((res) => server.stdout.once('data', res));

const { chromium, devices } = loadPlaywright();
const browser = await chromium.launch();
const results = [];
const pageErrors = [];

async function newPage(name, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'de-DE', ...opts });
  await ctx.addInitScript((url) => {
    if (!localStorage.getItem('puzzlara.settings')) localStorage.setItem('puzzlara.settings', JSON.stringify({ serverUrl: url, musicVolume: 0, sfxVolume: 0 }));
  }, `ws://localhost:${PORT}`);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => pageErrors.push(`${name}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !/WebSocket|ERR_CONNECTION/.test(m.text()) && pageErrors.push(`${name}: ${m.text()}`));
  await page.goto(BASE);
  await page.waitForSelector('.menu');
  return page;
}

async function test(name, fn) {
  const t0 = Date.now();
  try {
    await fn();
    results.push(['✔', name, Date.now() - t0]);
  } catch (e) {
    results.push(['✘', name, Date.now() - t0, e.message.split('\n')[0]]);
    await main?.screenshot({ path: `${OUT}/fail-${results.length}.png` }).catch(() => {});
  }
}
const assert = (c, msg) => {
  if (!c) throw new Error(msg);
};
const puzzleReady = (p) => p.waitForFunction(() => window.__puzzlaraPuzzle && !document.querySelector('.loading'), null, { timeout: 60000 });
const closeTutorial = (p) => p.click('.tutorial .btn', { timeout: 1500 }).catch(() => {});

let main;
await test('Hauptmenü lädt', async () => {
  main = await newPage('main');
  await main.waitForTimeout(1500);
  await main.screenshot({ path: `${OUT}/01-menu.png` });
  assert(await main.isVisible('.logo'), 'logo missing');
});

await test('Kampagne: Level 1 mit der Maus lösen, Abschlussbild, Galerie, Fortschritt', async () => {
  await main.click('.menu-play .btn:has-text("Kampagne")');
  await main.waitForSelector('.level-card.current');
  await main.screenshot({ path: `${OUT}/02-levels.png` });
  await main.click('.level-card.current');
  await puzzleReady(main);
  await closeTutorial(main);
  await main.screenshot({ path: `${OUT}/03-puzzle.png` });
  // a human-like pace (the server rejects implausibly fast times)
  await solveWithMouse(main, { stepDelay: 500 });
  await main.waitForSelector('.complete-layer.show', { timeout: 5000 });
  await main.waitForTimeout(1200);
  await main.screenshot({ path: `${OUT}/04-complete.png` });
  const state = await main.evaluate(() => ({ p: JSON.parse(localStorage.getItem('puzzlara.profile')), g: JSON.parse(localStorage.getItem('puzzlara.gallery')) }));
  assert(state.p.maxUnlocked === 2, 'level 2 not unlocked');
  assert(state.g.length === 1, 'gallery entry missing');
  assert(state.p.achievements.first_puzzle, 'achievement missing');
});

await test('Export des Originalbilds (4K, ohne Puzzlelinien)', async () => {
  const [dl] = await Promise.all([main.waitForEvent('download', { timeout: 60000 }), main.click('.complete-side button:has-text("Bild exportieren")')]);
  const file = path.join(OUT, 'export.png');
  await dl.saveAs(file);
  const buf = fs.readFileSync(file);
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  assert(w === 3840 && h === 2560, `unexpected export size ${w}x${h}`);
});

await test('Online-Bestenliste hat den Eintrag', async () => {
  await main.waitForTimeout(500);
  const r = await (await fetch(`${BASE}api/leaderboard/level-1`)).json();
  assert(Array.isArray(r) && r.length === 1, 'no online entry');
});

await test('Autosave & Weiterspielen', async () => {
  await main.click('button:has-text("Nächstes Level")');
  await puzzleReady(main);
  await closeTutorial(main);
  // move one piece, then leave
  const job = await main.evaluate(() => {
    const { model, view } = window.__puzzlaraPuzzle;
    const g = [...model.groups.values()][0];
    const [wx, wy] = model.pieceWorldCenter(g.pieces[0]);
    const [sx, sy] = view.worldToScreen(wx, wy);
    return { sx, sy, x: g.x, y: g.y, id: g.id };
  });
  await main.mouse.move(job.sx, job.sy);
  await main.mouse.down();
  await main.mouse.move(job.sx + 60, job.sy + 40, { steps: 4 });
  await main.mouse.up();
  await main.waitForTimeout(400);
  // a hint costs 15 s on the clock in a timed level
  const secs = async () => {
    const txt = await main.locator('.hud-stat span').first().textContent();
    const [m, sec] = txt.replace('⏱', '').trim().split(':').map(Number);
    return m * 60 + sec;
  };
  const before = await secs();
  assert((await main.getAttribute('button[aria-label^="Tipp"]', 'aria-label')).includes('+15 s'), 'hint button does not show its cost');
  await main.keyboard.press('h');
  await main.waitForSelector('.toast:has-text("+15 s")');
  await main.waitForTimeout(300); // next frame updates the clock
  const after = await secs();
  assert(after - before >= 15 && after - before <= 17, `hint penalty not applied: ${before} → ${after}`);
  await main.keyboard.press('Escape');
  await main.click('.pause-menu button:has-text("Zum Menü")');
  await main.reload();
  await main.waitForSelector('.menu');
  await main.click('.menu-play .btn:has-text("Weiterspielen")');
  await puzzleReady(main);
  const moved = await main.evaluate((id) => window.__puzzlaraPuzzle.model.groups.get(id), job.id);
  assert(moved && Math.abs(moved.x - job.x) > 1, 'saved position not restored');
  assert((await secs()) >= after, 'hint penalty lost after resuming');
  await main.keyboard.press('Escape');
  await main.click('.pause-menu button:has-text("Zum Menü")');
  await main.waitForSelector('.level-grid'); // campaign puzzles return to the level select
  await main.click('.topbar .btn');
});

await test('KI-Duell (Schwer): Spieler gewinnt, KI puzzelt sichtbar mit', async () => {
  await main.click('.tile:has-text("KI-Duell")');
  await main.click('.card:has-text("Schwer")');
  await main.click('.seg button:has-text("24")');
  await main.click('button:has-text("Starten")');
  await puzzleReady(main);
  await main.waitForTimeout(6000);
  const aiMoves = await main.evaluate(() => window.__puzzlaraPuzzle.ai.moves);
  await main.screenshot({ path: `${OUT}/05-duel.png` });
  assert(aiMoves > 0, 'AI did not move');
  await solveWithMouse(main);
  await main.waitForSelector('.complete-layer.show h1:has-text("gewonnen")', { timeout: 5000 });
  await main.goto(BASE);
});

for (const [route, file] of [
  ['challenges', '06-challenges'],
  ['free', '07-free'],
  ['gallery', '08-gallery'],
  ['achievements', '09-achievements'],
  ['leaderboards', '10-leaderboards'],
  ['tables', '11-tables'],
  ['settings', '12-settings'],
  ['mp', '13-multiplayer'],
]) {
  await test(`Bildschirm: ${route}`, async () => {
    await main.evaluate((r) => window.__puzzlara.app.go({ name: r }), route);
    await main.waitForTimeout(route === 'free' || route === 'gallery' ? 2500 : 900);
    await main.screenshot({ path: `${OUT}/${file}.png` });
  });
}

for (const mode of ['coop', 'race']) {
  await test(`Mehrspieler ${mode === 'coop' ? 'Koop' : 'Rennen'} mit zwei Browsern`, async () => {
    const A = await newPage('A-' + mode);
    const B = await newPage('B-' + mode);
    for (const [p, n] of [[A, 'Anna'], [B, 'Ben']]) {
      await p.click('.tile:has-text("Mehrspieler")');
      await p.fill('.setting input', n);
    }
    if (mode === 'race') await A.click('.seg button:has-text("Rennen")');
    await A.click('.card button:has-text("Raum erstellen")');
    const code = (await A.textContent('.room-code', { timeout: 5000 })).trim();
    await B.fill('input[placeholder="ABCD"]', code);
    await B.click('.card button:has-text("Beitreten")');
    await B.waitForSelector('.room-code');
    await A.waitForFunction(() => document.querySelectorAll('.card .dot').length === 2);
    await A.click('.seg button:has-text("48")');
    await A.click('button:has-text("Spiel starten")');
    await Promise.all([puzzleReady(A), puzzleReady(B)]);
    await closeTutorial(A);
    await closeTutorial(B);
    if (mode === 'coop') {
      await solveWithMouse(A, { stepDelay: 30 });
      await B.waitForFunction(() => window.__puzzlaraPuzzle.model.isComplete(), null, { timeout: 10000 });
      await A.screenshot({ path: `${OUT}/14-coop.png` });
    } else {
      await solveWithMouse(B);
      await A.waitForSelector('.toast:has-text("gewinnt")', { timeout: 8000 });
      await A.screenshot({ path: `${OUT}/15-race.png` });
    }
    await A.context().close();
    await B.context().close();
  });
}

await test('Android/iOS-Brücke: Export über Filesystem + Teilen, Haptik (simulierte native Brücke)', async () => {
  const p = await newPage('cap');
  const calls = await p.evaluate(async () => {
    const calls = [];
    window.Capacitor = {
      isNativePlatform: () => true,
      getPlatform: () => 'android',
      nativePromise: async (plugin, method, opts) => {
        calls.push([plugin, method, Object.keys(opts).sort().join(',')]);
        return plugin === 'Filesystem' ? { uri: 'file:///cache/' + opts.path } : {};
      },
    };
    const c = document.createElement('canvas');
    c.width = c.height = 8;
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    await window.__puzzlara.platform.saveImageFile(blob, 'test.png');
    window.__puzzlara.platform.haptic(12);
    await new Promise((r) => setTimeout(r, 50));
    return { calls, name: window.__puzzlara.platform.platformName() };
  });
  assert(calls.name === 'android', 'platform not detected');
  const flat = calls.calls.map((c) => c.slice(0, 2).join('.'));
  assert(JSON.stringify(flat) === JSON.stringify(['Filesystem.writeFile', 'Share.share', 'Haptics.impact']), 'unexpected native calls: ' + JSON.stringify(calls.calls));
  await p.context().close();
});

await test('Sounds: keine Übersteuerung, ausgewogene Lautstärke-Hierarchie (offline gerendert)', async () => {
  const p = await newPage('audio');
  const r = await p.evaluate(async () => {
    const { AudioEngine } = window.__puzzlara;
    const SR = 44100;
    const measure = (buf) => {
      let peak = 0, act = 0, asum = 0;
      for (let c = 0; c < buf.numberOfChannels; c++) for (const v of buf.getChannelData(c)) peak = Math.max(peak, Math.abs(v));
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i += 64) {
        let e = 0;
        for (let k = 0; k < 64 && i + k < d.length; k++) e += d[i + k] ** 2;
        if ((e /= 64) > 1e-6) (act++, (asum += e));
      }
      return { peak: 20 * Math.log10(peak), rms: 10 * Math.log10(asum / Math.max(1, act)) };
    };
    const out = {};
    for (const s of ['pick', 'drop', 'snap', 'lock', 'rotate', 'box', 'ui', 'hint', 'coin', 'achievement', 'complete', 'lose']) {
      const ctx = new OfflineAudioContext(2, SR * 4, SR);
      const e = new AudioEngine();
      e.attach(ctx);
      e.setVolumes(1, 0);
      e.play(s);
      out[s] = measure(await ctx.startRendering());
    }
    for (const mood of ['calm', 'warm', 'night', 'dream', 'city']) {
      const ctx = new OfflineAudioContext(2, SR * 30, SR);
      const e = new AudioEngine();
      e.setVolumes(0, 1);
      e.attach(ctx);
      e.setMood(mood);
      e.scheduleMusic(28);
      out['music-' + mood] = measure(await ctx.startRendering());
    }
    return out;
  });
  for (const [k, v] of Object.entries(r)) assert(v.peak < -3, `${k} too hot (${v.peak.toFixed(1)} dBFS peak)`);
  for (const k of ['pick', 'drop', 'snap', 'lock', 'box', 'ui', 'rotate']) assert(r[k].rms > -50 && r[k].rms < -30, `${k} level ${r[k].rms.toFixed(1)} dB out of range`);
  assert(r.complete.rms > r.snap.rms + 6, 'completion fanfare should stand out from interaction sounds');
  const moods = Object.keys(r).filter((k) => k.startsWith('music-'));
  for (const k of moods) assert(r[k].rms > -48 && r[k].rms < r.snap.rms + 6, `${k} level ${r[k].rms.toFixed(1)} dB out of range`);
  const lv = moods.map((k) => r[k].rms);
  assert(Math.max(...lv) - Math.min(...lv) < 5, `music moods differ too much in loudness: ${moods.map((k) => k + ' ' + r[k].rms.toFixed(1)).join(', ')}`);
  console.log('    ' + moods.map((k) => `${k} ${r[k].rms.toFixed(1)} dB`).join(' · ') + ` · snap ${r.snap.rms.toFixed(1)} dB`);
  await p.context().close();
});

await test('Freies Puzzeln mit eigenem Foto: Hochformat, transparentes PNG, defekte Datei, Galerie nach Neustart', async () => {
  const p = await newPage('custom', { acceptDownloads: true });
  try {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'puzzlara-img-'));
    const imgs = await p.evaluate(async () => {
      const mk = async (w, h, transparent) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const x = c.getContext('2d');
        if (!transparent) {
          const g = x.createLinearGradient(0, 0, w, h);
          g.addColorStop(0, '#3a6ea5');
          g.addColorStop(1, '#f2b45a');
          x.fillStyle = g;
          x.fillRect(0, 0, w, h);
        }
        x.fillStyle = '#c0392b';
        x.beginPath();
        x.arc(w / 2, h / 2, Math.min(w, h) / 3, 0, 7);
        x.fill();
        const u = new Uint8Array(await (await new Promise((r) => c.toBlob(r, 'image/png'))).arrayBuffer());
        let s = '';
        for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192));
        return btoa(s);
      };
      return { photo: await mk(900, 1400, false), logo: await mk(600, 600, true) };
    });
    fs.writeFileSync(path.join(dir, 'Urlaubsfoto.png'), Buffer.from(imgs.photo, 'base64'));
    fs.writeFileSync(path.join(dir, 'logo.png'), Buffer.from(imgs.logo, 'base64'));
    fs.writeFileSync(path.join(dir, 'kaputt.jpg'), 'kein Bild');
    await p.evaluate(() => localStorage.setItem('puzzlara.ui.freeCount', '12'));
    await p.evaluate(() => window.__puzzlara.app.go({ name: 'free' }));
    await p.waitForTimeout(300);
    // unreadable file: friendly German message, stays on the screen
    await p.setInputFiles('input[type=file]', path.join(dir, 'kaputt.jpg'));
    await p.waitForFunction(() => [...document.querySelectorAll('.toast')].some((t) => t.textContent.includes('kann nicht gelesen')), null, { timeout: 5000 });
    assert((await p.evaluate(() => window.__puzzlara.app.route.name)) === 'free', 'bleibt nach defekter Datei auf dem Bildschirm');
    // transparent PNG: the transparent corner must not turn black
    await p.evaluate(() => (window.__puzzlaraPuzzle = null));
    await p.setInputFiles('input[type=file]', path.join(dir, 'logo.png'));
    await puzzleReady(p);
    const corner = await p.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = c.height = 4;
      c.getContext('2d').drawImage(window.__puzzlaraPuzzle.view.atlas.image, 0, 0, 40, 40, 0, 0, 4, 4);
      return [...c.getContext('2d').getImageData(0, 0, 1, 1).data];
    });
    assert(corner[0] > 200 && corner[1] > 200 && corner[2] > 200, `transparente Ecke hell statt schwarz: ${corner}`);
    // portrait photo: proportions kept, solved, saved, exported, still in the gallery after a reload
    await p.evaluate(() => window.__puzzlara.app.go({ name: 'free' }));
    await p.evaluate(() => (window.__puzzlaraPuzzle = null));
    await p.setInputFiles('input[type=file]', path.join(dir, 'Urlaubsfoto.png'));
    await puzzleReady(p);
    await closeTutorial(p);
    const m = await p.evaluate(() => ({ w: window.__puzzlaraPuzzle.model.width, h: window.__puzzlaraPuzzle.model.height, name: window.__puzzlaraPuzzle.cfg.source.name }));
    assert(Math.abs(m.w / m.h - 900 / 1400) < 0.01 && m.name === 'Urlaubsfoto', `Hochformat erhalten: ${JSON.stringify(m)}`);
    await p.waitForTimeout(1200);
    await solveWithMouse(p);
    await p.waitForSelector('.complete-layer.show', { timeout: 20000 });
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), p.click('.complete-side .btn:has-text("exportieren")')]);
    assert(dl.suggestedFilename().includes('Urlaubsfoto'), 'Export trägt den Bildnamen');
    await p.reload();
    await p.waitForSelector('.menu');
    await p.evaluate(() => window.__puzzlara.app.go({ name: 'gallery' }));
    await p.waitForTimeout(1200);
    const titles = await p.evaluate(() => [...document.querySelectorAll('.gitem .gmeta')].map((e) => e.textContent));
    assert(titles.some((x) => x.includes('Urlaubsfoto')), 'eigenes Foto in der Galerie nach Neustart');
    fs.rmSync(dir, { recursive: true, force: true });
  } finally {
    await p.context().close();
  }
});

await test('Sortierkästen: Randteile und nach Farben sortieren, Teil wieder herausziehen', async () => {
  const p = await newPage('boxes');
  try {
  await p.evaluate(() => window.__puzzlara.app.go({ name: 'puzzle', config: window.__puzzlara.levelConfig(300, false, true) }));
  await puzzleReady(p);
  await closeTutorial(p);
  await p.waitForTimeout(800);
  await p.locator('.box-slot').nth(0).click();
  await p.getByText('Randteile einsortieren').click();
  await p.getByText('Nach Farben sortieren').click();
  const r = await p.evaluate(() => {
    const { model } = window.__puzzlaraPuzzle;
    const sizes = [0, 1, 2, 3].map((b) => model.boxContents(b).length);
    const edgesOk = model.boxContents(0).every((g) => model.isEdgePiece(g.pieces[0]));
    const onTable = [...model.groups.values()].filter((g) => g.box < 0).length;
    return { sizes, edgesOk, onTable, total: model.groups.size };
  });
  assert(r.edgesOk && r.sizes[0] > 0, 'Kasten 1 enthält nur Randteile');
  assert(r.onTable === 0, `alle Teile einsortiert (${r.onTable} liegen noch)`);
  const inner = r.sizes.slice(1);
  assert(inner.every((n) => n > 0), `Farbkästen gefüllt: ${inner}`);
  assert(Math.max(...inner) <= Math.ceil((inner.reduce((a, b) => a + b, 0) / 3) * 1.4), `ausgewogen: ${inner}`);
  await p.screenshot({ path: `${OUT}/18-boxes.png` });
  // a piece can be pulled out of a box onto the table again
  await p.locator('.box-slot').nth(2).click();
  const cell = p.locator('.box-piece').first();
  const bb = await cell.boundingBox();
  await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await p.mouse.down();
  await p.mouse.move(500, 450, { steps: 8 });
  await p.mouse.up();
  const after = await p.evaluate(() => [...window.__puzzlaraPuzzle.model.groups.values()].filter((g) => g.box < 0).length);
  assert(after === 1, `Teil aus dem Kasten gezogen (${after})`);
  } catch (e) {
    await p.screenshot({ path: `${OUT}/fail-boxes.png` }).catch(() => {});
    throw e;
  } finally {
    await p.context().close();
  }
});

await test('Barrierefreiheit: axe (WCAG 2.1 AA) auf allen Bildschirmen, Tastaturbedienung', async () => {
  const axeSrc = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'node_modules', 'axe-core', 'axe.min.js'), 'utf8');
  const p = await newPage('a11y');
  try {
    const problems = [];
    for (const s of ['menu', 'levels', 'challenges', 'duel', 'free', 'gallery', 'achievements', 'leaderboards', 'tables', 'settings', 'mp', 'puzzle']) {
      if (s === 'puzzle') {
        await p.evaluate(() => window.__puzzlara.app.go({ name: 'puzzle', config: window.__puzzlara.levelConfig(5, false, true) }));
        await puzzleReady(p);
        await closeTutorial(p);
      } else if (s !== 'menu') await p.evaluate((n) => window.__puzzlara.app.go({ name: n }), s);
      await p.waitForTimeout(700);
      if (!(await p.evaluate(() => !!window.axe))) await p.addScriptTag({ content: axeSrc });
      // meta-viewport is intentional: the puzzle table has its own pinch zoom
      const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'], rules: { 'meta-viewport': { enabled: false } } })).violations.map((x) => `${x.id}(${x.nodes.length}): ${x.nodes[0].target.join(' ')}`));
      for (const x of v) problems.push(`${s}: ${x}`);
    }
    // privacy and open-source licence dialogs in the settings
    await p.evaluate(() => window.__puzzlara.app.go({ name: 'settings' }));
    await p.click('button:has-text("Datenschutz")');
    await p.waitForSelector('[role=dialog] p:has-text("kein Konto")');
    for (const x of await p.evaluate(async () => (await window.axe.run('.modal', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })).violations.map((v) => v.id))) problems.push(`privacy dialog: ${x}`);
    await p.keyboard.press('Escape');
    await p.click('button:has-text("Open-Source-Lizenzen")');
    await p.waitForSelector('pre.licenses:has-text("Permission is hereby granted")');
    const lic = await p.textContent('pre.licenses');
    for (const name of ['@capacitor/android', 'electron', 'steamworks.js', 'Apache License']) assert(lic.includes(name), `licence list lacks ${name}`);
    for (const x of await p.evaluate(async () => (await window.axe.run('.modal', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })).violations.map((v) => v.id))) problems.push(`licences dialog: ${x}`);
    await p.keyboard.press('Escape');
    assert(!problems.length, problems.join(' | '));
    await p.evaluate(() => window.__puzzlara.app.go({ name: 'puzzle', config: window.__puzzlara.levelConfig(5, false, true) }));
    await puzzleReady(p);
    await closeTutorial(p);
    // keyboard: pause dialog with Escape, focus trapped inside, closes again
    await p.keyboard.press('Escape');
    await p.waitForTimeout(400);
    const inside = [];
    for (let i = 0; i < 8; i++) {
      inside.push(await p.evaluate(() => !!document.activeElement?.closest('[role=dialog][aria-modal=true]')));
      await p.keyboard.press('Tab');
    }
    assert(inside.every(Boolean), 'Fokus bleibt im Pause-Dialog');
    await p.keyboard.press('Escape');
    await p.waitForTimeout(400);
    assert(await p.evaluate(() => !document.querySelector('.modal-back')), 'Dialog schließt mit Escape');
    await p.focus('.box-slot');
    await p.keyboard.press('Enter');
    assert(await p.evaluate(() => !!document.querySelector('.box-drawer')), 'Sortierkasten per Tastatur öffnen');
  } finally {
    await p.context().close();
  }
});

await test('Smartphone quer (iPhone 13 landscape): Puzzle und KI-Duell ohne überlappende Bedienelemente', async () => {
  const p = await newPage('landscape', { ...devices['iPhone 13 landscape'], locale: 'de-DE' });
  try {
    const overlaps = () => p.evaluate(() => {
      const els = [...document.querySelectorAll('.hud > *, .toolbar, .boxes, .duel-panel')].filter((e) => e.offsetParent !== null);
      const bad = [];
      for (let i = 0; i < els.length; i++) {
        const A = els[i].getBoundingClientRect();
        if (A.right > innerWidth + 1 || A.bottom > innerHeight + 1 || A.left < -1 || A.top < -1) bad.push('offscreen ' + els[i].className);
        for (let j = i + 1; j < els.length; j++) {
          const C = els[j].getBoundingClientRect();
          if (A.left < C.right && C.left < A.right && A.top < C.bottom && C.top < A.bottom) bad.push(els[i].className + ' x ' + els[j].className);
        }
      }
      return bad;
    });
    await p.evaluate(() => window.__puzzlara.app.go({ name: 'puzzle', config: window.__puzzlara.levelConfig(150, false, true) }));
    await puzzleReady(p);
    await closeTutorial(p);
    await p.waitForTimeout(800);
    let bad = await overlaps();
    assert(!bad.length, bad.join(', '));
    assert(await p.evaluate(() => getComputedStyle(document.querySelector('.boxes')).flexDirection === 'column'), 'Sortierkästen stehen seitlich');
    await p.screenshot({ path: `${OUT}/19-landscape-puzzle.png` });
    await p.evaluate(() => window.__puzzlara.app.go({ name: 'puzzle', config: { ...window.__puzzlara.levelConfig(40, false, true), duel: 'normal', mode: 'duel' } }));
    await p.waitForFunction(() => window.__puzzlaraPuzzle?.ai && !document.querySelector('.loading'), null, { timeout: 60000 });
    await p.waitForTimeout(800);
    bad = await overlaps();
    assert(!bad.length, bad.join(', '));
    const ins = await p.evaluate(() => window.__puzzlaraPuzzle.view.insets);
    assert(ins.left > 100 && ins.right > 40, `Tischbereich spart Seitenleisten aus: ${JSON.stringify(ins)}`);
    await p.screenshot({ path: `${OUT}/20-landscape-duel.png` });
  } finally {
    await p.context().close();
  }
});

await test('Smartphone-Ansicht (iPhone 13, Touch)', async () => {
  const p = await newPage('phone', { ...devices['iPhone 13'], locale: 'de-DE' });
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `${OUT}/16-phone-menu.png` });
  await p.evaluate(() => window.__puzzlara.app.go({ name: 'puzzle', config: window.__puzzlara.levelConfig(25, false, true) }));
  await puzzleReady(p);
  await closeTutorial(p);
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${OUT}/17-phone-puzzle.png` });
  await p.context().close();
});

await browser.close();
server.kill();
fs.rmSync(data, { recursive: true, force: true });

console.log('\nPuzzlara E2E');
for (const [ok, name, ms, err] of results) console.log(`${ok} ${name} (${(ms / 1000).toFixed(1)} s)${err ? '\n    ' + err : ''}`);
if (pageErrors.length) console.log('\nBrowser errors:\n  ' + pageErrors.join('\n  '));
const failed = results.filter((r) => r[0] === '✘').length + pageErrors.length;
console.log(`\n${results.length - results.filter((r) => r[0] === '✘').length}/${results.length} passed, screenshots in e2e/out/`);
process.exit(failed ? 1 : 0);
