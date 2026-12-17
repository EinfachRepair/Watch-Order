import { h, toast, modal, type ModalHandle, stars as starsEl } from '../dom';
import { app, type Screen, pieceIcon } from '../app';
import { t, fmtTime, achName } from '../../core/i18n';
import { settings, updateSettings } from '../../core/settings';
import { store } from '../../core/storage';
import { type PuzzleConfig, motifTitle, levelConfig, puzzleImageDim } from '../../core/config';
import { buildGeometry } from '../../core/shapes';
import { PuzzleModel, validState, type DropResult, type SerializedPuzzle } from '../../core/puzzle';
import { buildAtlas, atlasSlot, atlasResForBudget, type PieceAtlas } from '../../render/pieceAtlas';
import { TableView } from '../../render/TableView';
import { loadPuzzleImage, exportImage, prefetchPuzzleImage, isPrefetched, thumbnail, loadTableTexture } from '../../render/images';
import { audio } from '../../audio/audio';
import { haptic, saveImageFile, steamUnlock, nativeBridge, platformName, isTouchDevice } from '../../platform/platform';
import { starsFor, HINT_PENALTY, hintCostsTime } from '../../core/levels';
import { recordCompletion, getProfile, saveProfile, checkAchievements } from '../../core/profile';
import type { AchievementDef } from '../../core/achievements';
import { addToGallery } from '../../core/gallery';
import { submitLocal, submitOnline } from '../../core/leaderboard';
import { AIPlayer } from '../../core/ai';
import { buildFeatures } from '../../core/features';
import { clusterColors, type RGB } from '../../core/colorSort';
import { activeSession, playerName, type MpSession, type MpMessage } from '../../net/multiplayer';
import { type AnyCanvas, makeCanvas, ctx2d } from '../../art/kit';

interface SaveState {
  v: 1;
  cols: number;
  rows: number;
  state: SerializedPuzzle;
  elapsed: number;
  hints: number;
  boxes?: number;
  ts: number;
}

const BOX_COUNT = 4;

export function puzzleScreen(cfg: PuzzleConfig): Screen {
  const mp: MpSession | null = cfg.mode === 'mp' ? activeSession : null;
  const coop = !!mp && mp.mode === 'coop';
  const root = h('div', { class: 'screen puzzle' });
  const host = h('div', { class: 'table-host' });
  const loadBar = h('div');
  const loadText = h('div', { class: 'muted small' }, t('common.loading'));
  const loading = h('div', { class: 'loading' }, h('div', { class: 'lbox' }, pieceIcon('spinner-piece'), h('div', { class: 'lbar' }, loadBar), loadText));
  root.append(host, loading);

  let destroyed = false;
  let view: TableView | null = null;
  let aiView: TableView | null = null;
  let model: PuzzleModel;
  let atlas: PieceAtlas;
  let image: AnyCanvas;
  /** puzzle world size = artwork size the pieces were cut from (the kept display copy may be smaller) */
  let worldW = 0;
  let worldH = 0;
  let ai: AIPlayer | null = null;
  let elapsed = 0;
  let hints = 0;
  let paused = false;
  let done = false;
  let aiDone = false;
  let lastSavedVersion = -1;
  let raf = 0;
  let lastT = performance.now();
  let saveTimer = 0;
  let progressTimer = 0;
  let fitTimer = 0;
  let pauseModal: ModalHandle | null = null;
  const offs: (() => void)[] = [];
  const title = motifTitle(cfg);

  // ---------- HUD ----------
  const timerEl = h('span', null, '0:00');
  const progEl = h('span', { class: 'muted small' }, '0%');
  const hudTitle = h('div', { class: 'hud-title panel' }, h('div', { class: 't1' }, cfg.level ? `${t('common.level')} ${cfg.level} · ${title}` : title), h('div', { class: 't2' }, `${cfg.cols * cfg.rows} ${t('common.pieces')}${cfg.rotation ? ' · ' + t('common.rotation') : ''}${cfg.relaxed ? ' · ' + t('puzzle.relaxed') : ''}`));
  const statEl = h('div', { class: 'hud-stat panel' }, cfg.relaxed || !settings().showTimer ? null : h('span', null, '⏱ ', timerEl), progEl);
  const hud = h('div', { class: 'hud' }, h('button', { class: 'btn icon panel', 'aria-label': t('puzzle.pause'), onclick: () => openPause() }, '☰'), hudTitle, h('div', { class: 'grow' }), statEl);

  const toolBtn = (icon: string, label: string, fn: () => void, toggle = false) => {
    const b = h('button', { class: 'btn icon', title: label, 'aria-label': label, 'aria-pressed': toggle ? 'false' : undefined }, icon);
    b.addEventListener('click', () => {
      audio.play('ui');
      fn();
    });
    return b;
  };
  let previewEl: HTMLElement | null = null;
  const btnPreview = toolBtn('🖼', t('puzzle.preview'), () => togglePreview());
  const btnEdges = toolBtn('⬚', t('puzzle.edges'), () => {
    if (!view) return;
    view.edgesOnly = !view.edgesOnly;
    btnEdges.classList.toggle('active', view.edgesOnly);
    view.invalidate();
  });
  const btnGhost = toolBtn('👻', t('puzzle.ghost'), () => {
    if (!view) return;
    view.ghost = !view.ghost;
    btnGhost.classList.toggle('active', view.ghost);
    view.invalidate();
  });
  const hintPenalty = hintCostsTime(cfg.relaxed, coop) ? HINT_PENALTY : 0;
  const btnHint = toolBtn('💡', hintPenalty ? t('puzzle.hintCost', { s: hintPenalty }) : t('puzzle.hint'), () => giveHint());
  const btnFit = toolBtn('⤢', t('puzzle.fit'), () => view?.fitAll());
  const btnBoxes = toolBtn('🗃', t('puzzle.boxes'), () => {
    boxesEl.style.display = boxesEl.style.display === 'none' ? '' : 'none';
    closeDrawer();
  });
  const btnScatter = toolBtn('✥', t('puzzle.scatter'), () => spreadLoose());
  const btnZoomIn = toolBtn('+', 'Zoom +', () => view?.zoomBy(1.25));
  const btnZoomOut = toolBtn('−', 'Zoom −', () => view?.zoomBy(0.8));
  const toolbar = h('div', { class: 'toolbar panel' }, btnPreview, btnEdges, btnGhost, btnHint, btnFit, btnZoomOut, btnZoomIn, coop ? null : btnBoxes, btnScatter);

  // ---------- sort boxes ----------
  const boxSlots: HTMLElement[] = [];
  const boxesEl = h('div', { class: 'boxes' });
  let drawer: HTMLElement | null = null;
  for (let b = 0; b < BOX_COUNT; b++) {
    const slot = h('div', { class: 'box-slot', role: 'button', tabindex: '0', 'aria-label': t('puzzle.box', { n: b + 1 }) }, `${t('puzzle.box', { n: b + 1 })}`);
    slot.addEventListener('click', () => openDrawer(b));
    slot.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        openDrawer(b);
      }
    });
    boxSlots.push(slot);
    boxesEl.appendChild(slot);
  }
  if (coop) boxesEl.style.display = 'none';
  // highlight the box under the pointer while a piece is dragged
  root.addEventListener('pointermove', (e) => {
    if (!view || view.heldGroup < 0) {
      for (const s of boxSlots) s.classList.remove('hot');
      return;
    }
    const b = boxAt(e.clientX, e.clientY);
    boxSlots.forEach((s, i) => s.classList.toggle('hot', i === b));
  });
  root.addEventListener('pointerup', () => boxSlots.forEach((s) => s.classList.remove('hot')));

  function boxAt(x: number, y: number): number | null {
    if (boxesEl.style.display === 'none') return null;
    for (let b = 0; b < BOX_COUNT; b++) {
      const r = boxSlots[b].getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return b;
    }
    return null;
  }

  function pieceThumb(p: number, size: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    const a = atlas;
    const scale = size / Math.max(a.cellW, a.cellH);
    c.width = Math.round(a.cellW * scale);
    c.height = Math.round(a.cellH * scale);
    const slot = atlasSlot(a, p);
    const g = model.groupOf(p);
    const x = c.getContext('2d')!;
    x.translate(c.width / 2, c.height / 2);
    x.rotate((g.rot * Math.PI) / 2);
    x.translate(-c.width / 2, -c.height / 2);
    x.drawImage(a.pages[slot.page] as CanvasImageSource, slot.x * a.res, slot.y * a.res, a.cellW * a.res, a.cellH * a.res, 0, 0, c.width, c.height);
    return c;
  }

  function updateBoxes(): void {
    for (let b = 0; b < BOX_COUNT; b++) {
      const content = model.boxContents(b);
      const slot = boxSlots[b];
      slot.innerHTML = '';
      if (content.length) {
        slot.appendChild(pieceThumb(content[content.length - 1].pieces[0], 46));
        slot.appendChild(h('span', { class: 'count' }, String(content.length)));
      } else slot.appendChild(document.createTextNode(t('puzzle.box', { n: b + 1 })));
    }
    if (drawer) renderDrawer(Number(drawer.dataset.box));
  }

  function closeDrawer(): void {
    drawer?.remove();
    drawer = null;
  }

  function openDrawer(b: number): void {
    if (drawer && Number(drawer.dataset.box) === b) return closeDrawer();
    closeDrawer();
    drawer = h('div', { class: 'box-drawer panel' });
    drawer.dataset.box = String(b);
    root.appendChild(drawer);
    renderDrawer(b);
  }

  function renderDrawer(b: number): void {
    if (!drawer) return;
    drawer.innerHTML = '';
    const content = model.boxContents(b);
    const grid = h('div', { class: 'box-pieces' });
    for (const g of content) {
      const cell = h('div', { class: 'box-piece' }, pieceThumb(g.pieces[0], 60));
      cell.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        view?.beginExternalDrag(g.id, e);
        audio.play('pick');
        closeDrawer();
        updateBoxes();
      });
      grid.appendChild(cell);
    }
    drawer.append(
      h('div', { class: 'row between' }, h('strong', null, t('puzzle.box', { n: b + 1 })), h('button', { class: 'btn icon ghost', onclick: closeDrawer }, '✕')),
      content.length ? grid : h('div', { class: 'muted small' }, t('puzzle.boxEmpty')),
      h('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap' },
        h('button', { class: 'btn', onclick: () => sortEdgesInto(b) }, t('puzzle.sortEdges')),
        h('button', { class: 'btn', onclick: () => sortByColour() }, '🎨 ' + t('puzzle.sortColours'))),
    );
  }

  /** Average colour of every piece (inner part of its cell), computed once from a tiny copy of the picture. */
  let pieceColours: RGB[] | null = null;
  function colours(): RGB[] {
    if (pieceColours) return pieceColours;
    const S = 8;
    const c = makeCanvas(cfg.cols * S, cfg.rows * S);
    const x = ctx2d(c);
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = 'high';
    x.drawImage(image as CanvasImageSource, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    const out: RGB[] = [];
    for (let p = 0; p < cfg.cols * cfg.rows; p++) {
      const pc = model.pieceCol(p);
      const pr = model.pieceRow(p);
      let r = 0, g = 0, bl = 0, n = 0;
      for (let yy = 1; yy < S - 1; yy++) for (let xx = 1; xx < S - 1; xx++) {
        const o = ((pr * S + yy) * c.width + pc * S + xx) * 4;
        r += d[o]; g += d[o + 1]; bl += d[o + 2]; n++;
      }
      out.push([r / n / 255, g / n / 255, bl / n / 255]);
    }
    return (pieceColours = out);
  }

  /** Sorts all loose single pieces on the table into the empty boxes (or all boxes), grouped by colour. */
  function sortByColour(): void {
    const loose = [...model.groups.values()].filter((g) => g.pieces.length === 1 && !g.locked && g.box < 0);
    if (!loose.length) return toast(t('puzzle.sortNothing'), '🗃');
    let targets = Array.from({ length: BOX_COUNT }, (_, i) => i).filter((i) => model.boxContents(i).length === 0);
    if (!targets.length) targets = Array.from({ length: BOX_COUNT }, (_, i) => i);
    const cols = colours();
    const assign = clusterColors(loose.map((g) => cols[g.pieces[0]]), targets.length);
    loose.forEach((g, i) => model.putInBox(g.id, targets[assign[i]]));
    audio.play('box');
    haptic(12);
    closeDrawer();
    updateBoxes();
    view?.invalidate();
    saveNow();
  }

  function sortEdgesInto(b: number): void {
    let n = 0;
    for (const g of [...model.groups.values()]) {
      if (g.pieces.length === 1 && !g.locked && g.box < 0 && model.isEdgePiece(g.pieces[0])) {
        model.putInBox(g.id, b);
        n++;
      }
    }
    if (n) audio.play('box');
    updateBoxes();
  }

  // ---------- duel panel ----------
  const duelPanel = h('div', { class: 'duel-panel panel' });
  const youBar = h('div');
  const aiBar = h('div');
  const duelView = h('div', { class: 'duel-view' });
  if (cfg.duel) {
    duelPanel.append(
      h('div', { class: 'row between small' }, h('strong', null, `🤖 ${t('duel.ai')} · ${t('duel.' + cfg.duel)}`), h('span', { class: 'muted' }, '')),
      duelView,
      h('div', { class: 'duel-bars' }, h('span', null, t('duel.you')), h('div', { class: 'bar you' }, youBar), h('span', { class: 'yp' }, '0%'), h('span', null, t('duel.ai')), h('div', { class: 'bar ai' }, aiBar), h('span', { class: 'ap' }, '0%')),
    );
  }

  // ---------- multiplayer panel ----------
  const mpPanel = h('div', { class: 'mp-panel panel' });
  function renderMpPanel(): void {
    if (!mp) return;
    mpPanel.innerHTML = '';
    mpPanel.appendChild(h('strong', null, (mp.mode === 'coop' ? '🤝 ' : '🏁 ') + t(mp.mode === 'coop' ? 'mp.coop' : 'mp.race').split('–')[0]));
    for (const p of mp.players.values()) {
      mpPanel.appendChild(
        h('div', { class: 'row between' }, h('span', null, h('span', { class: 'dot', style: `background:${p.color}` }), ' ', p.name + (p.id === mp.me ? ` (${t('common.you')})` : '')),
          mp.mode === 'race' ? h('span', { class: 'muted' }, p.finished ? fmtTime(p.finished) : Math.round(p.progress * 100) + '%') : null),
      );
    }
  }

  // ---------- preview ----------
  function togglePreview(): void {
    if (previewEl) {
      previewEl.remove();
      previewEl = null;
      btnPreview.classList.remove('active');
      return;
    }
    const c = document.createElement('canvas');
    const w = Math.min(840, image.width);
    c.width = w;
    c.height = Math.round((w * image.height) / image.width);
    c.getContext('2d')!.drawImage(image as CanvasImageSource, 0, 0, c.width, c.height);
    previewEl = h('div', { class: 'preview-pop panel' }, c);
    previewEl.addEventListener('click', () => togglePreview());
    root.appendChild(previewEl);
    btnPreview.classList.add('active');
  }

  // ---------- gameplay helpers ----------
  function giveHint(): void {
    if (!view || done) return;
    // a loose piece next to the biggest cluster (or any join if none)
    let biggest = -1;
    let size = 0;
    for (const g of model.groups.values()) if (g.pieces.length > size && g.box < 0) {
      size = g.pieces.length;
      biggest = g.id;
    }
    let pair: [number, number] | null = null;
    const candidates = [...model.groups.values()].filter((g) => g.id !== biggest && !g.locked);
    for (const g of candidates) {
      for (const p of g.pieces) {
        for (let s = 0; s < 4; s++) {
          const q = model.neighbor(p, s);
          if (q >= 0 && model.pieceGroup[q] === biggest) {
            pair = [p, q];
            break;
          }
        }
        if (pair) break;
      }
      if (pair) break;
    }
    if (!pair) {
      for (const g of candidates) {
        for (const p of g.pieces) for (let s = 0; s < 4 && !pair; s++) {
          const q = model.neighbor(p, s);
          if (q >= 0 && model.pieceGroup[q] !== g.id) pair = [p, q];
        }
        if (pair) break;
      }
    }
    if (!pair) {
      toast(t('puzzle.hintNone'), '💡');
      return;
    }
    const g = model.groupOf(pair[0]);
    if (g.box >= 0) model.takeFromBox(g.id, ...model.pieceWorldCenter(pair[1]));
    hints++;
    audio.play('hint');
    if (hintPenalty) {
      elapsed += hintPenalty;
      toast(t('puzzle.hintPenalty', { s: hintPenalty }), '⏱', 1600);
    }
    view.hint([pair[0], pair[1]]);
    const a = model.pieceWorldCenter(pair[0]);
    const b = model.pieceWorldCenter(pair[1]);
    const pad = model.unit * 2.5;
    view.fitRect(Math.min(a[0], b[0]) - pad, Math.min(a[1], b[1]) - pad, Math.max(a[0], b[0]) + pad, Math.max(a[1], b[1]) + pad, true, 0.8);
    updateBoxes();
  }

  /** Lay all loose single pieces out tidily around the board again. */
  function spreadLoose(): void {
    if (!view) return;
    const loose = [...model.groups.values()].filter((g) => g.pieces.length === 1 && !g.locked && g.box < 0);
    if (!loose.length) return;
    const tmp = new PuzzleModel({ cols: model.cols, rows: model.rows, width: model.width, height: model.height }, false);
    tmp.boardX = model.boardX;
    tmp.boardY = model.boardY;
    tmp.scatter(Math.floor(Math.random() * 1e9), 'spread');
    const slots = [...tmp.groups.values()].map((g) => tmp.pieceWorldCenter(g.pieces[0]));
    // keep big groups' area free: use slots in order
    loose.forEach((g, i) => {
      const [ox, oy] = model.pieceWorldCenter(g.pieces[0]);
      const [x, y] = slots[i % slots.length];
      model.placePieceCenter(g.pieces[0], x, y, g.rot);
      view!.tweenGroup(g.id, ox - x, oy - y, 450, i * 2);
    });
    audio.play('rotate');
    if (coop) broadcastState();
  }

  function saveNow(force = false): void {
    if (!model || done || cfg.mode === 'mp' || cfg.mode === 'duel') return;
    if (!force && model.version === lastSavedVersion) return;
    lastSavedVersion = model.version;
    const s: SaveState = { v: 1, cols: cfg.cols, rows: cfg.rows, state: model.serialize(), elapsed, hints, ts: Date.now() };
    store.set('save.' + cfg.id, s);
    store.set('lastConfig', cfg);
    const p = getProfile();
    if (p.lastPuzzle !== cfg.id) {
      p.lastPuzzle = cfg.id;
      saveProfile();
    }
    pruneSaves();
  }

  function onDrop(_groupId: number, res: DropResult): void {
    if (res.merges > 0 || res.locked) {
      audio.play(res.locked ? 'lock' : 'snap');
      if (settings().haptics) haptic(res.locked ? 25 : 12);
    } else audio.play('drop');
    progEl.textContent = t('puzzle.progress', { p: Math.round(model.progress() * 100) });
    if (res.completed && !done) void complete();
  }

  // ---------- multiplayer co-op sync ----------
  function broadcastState(): void {
    mp?.send({ t: 'state', state: model.serialize(), elapsed });
  }

  function handleMp(m: MpMessage): void {
    if (!mp || !view) return;
    const from = String(m.from ?? '');
    const pl = mp.players.get(from);
    // a peer on another version (or a broken one) must not be able to crash this table
    const num = (v: unknown, def: number) => (typeof v === 'number' && Number.isFinite(v) ? v : def);
    if ((m.t === 'grab' || m.t === 'move' || m.t === 'drop') && !(Number.isInteger(m.p) && (m.p as number) >= 0 && (m.p as number) < model.count)) return;
    switch (m.t) {
      case 'grab':
      case 'move': {
        if (from === mp.me) return;
        const p = Number(m.p);
        const g = model.groupOf(p);
        if (m.t === 'move' && view.heldGroup !== g.id) {
          g.rot = num(m.rot, g.rot);
          model.moveGroup(g.id, num(m.x, g.x), num(m.y, g.y));
        }
        const [cx, cy] = model.pieceWorldCenter(p);
        view.cursors.set(from, { x: cx, y: cy, name: pl?.name ?? '?', color: pl?.color ?? '#fff', holding: g.id });
        view.invalidate();
        break;
      }
      case 'drop': {
        const p = Number(m.p);
        const g = model.groupOf(p);
        g.x = num(m.x, g.x);
        g.y = num(m.y, g.y);
        g.rot = num(m.rot, g.rot);
        if (from !== mp.me) {
          const cur = view.cursors.get(from);
          if (cur) cur.holding = -1;
        }
        view.finishDrop(g.id);
        break;
      }
      case 'state':
        if (from === mp.me || !validState(m.state, model.count)) return;
        model.load(m.state as SerializedPuzzle);
        if (typeof m.elapsed === 'number') elapsed = Math.max(elapsed, m.elapsed);
        view.invalidate();
        break;
      case 'joined':
        toast(t('mp.joined', { name: String(m.name) }), '👋');
        if (mp.isHost && coop) broadcastState();
        renderMpPanel();
        break;
      case 'left':
        toast(t('mp.left', { name: String(m.name) }), '👋');
        view.cursors.delete(String(m.id));
        renderMpPanel();
        break;
      case 'players':
      case 'progress':
        renderMpPanel();
        break;
      case 'finish':
        renderMpPanel();
        if (mp.mode === 'race' && from !== mp.me) {
          const first = [...mp.players.values()].filter((x) => x.finished).length === 1;
          if (first) toast(t('mp.winner', { name: pl?.name ?? '?' }), '🏁', 4000);
        }
        break;
      case 'closed':
        toast(t('mp.disconnected'), '⚠️');
        break;
    }
  }

  // ---------- completion ----------
  async function complete(): Promise<void> {
    done = true;
    paused = false;
    const seconds = Math.round(elapsed);
    const stars = starsFor(cfg, seconds, cfg.relaxed, hints);
    store.remove('save.' + cfg.id);
    const p = getProfile();
    if (p.lastPuzzle === cfg.id) {
      p.lastPuzzle = null;
      saveProfile();
    }
    audio.play('complete');
    if (settings().haptics) haptic(60);
    const duelWon = cfg.duel ? !aiDone : undefined;
    if (mp) mp.send({ t: 'finish', time: seconds });
    // into the gallery first, so the "Museum" achievement sees this picture
    addToGallery({ title, source: cfg.source, mode: cfg.mode, pieces: cfg.cols * cfg.rows, seconds, level: cfg.level });
    const rewards = recordCompletion({
      mode: cfg.mode,
      level: cfg.level,
      pieces: cfg.cols * cfg.rows,
      seconds,
      stars,
      hints,
      relaxed: cfg.relaxed,
      category: cfg.category,
      custom: cfg.source.kind === 'custom',
      dailyKey: cfg.dailyKey,
      weekendKey: cfg.weekendKey,
      weekendStage: cfg.weekendStage,
      duel: cfg.duel && !aiDone ? { difficulty: cfg.duel, won: true } : undefined,
      rotation: cfg.rotation,
    });
    if (cfg.leaderboard && !cfg.relaxed) {
      const name = playerName();
      submitLocal(cfg.leaderboard, { name, time: seconds, ts: Date.now(), me: true });
      void submitOnline(cfg.leaderboard, name, seconds);
      nativeBridge()?.steamSubmitScore?.(cfg.leaderboard, seconds);
    }
    if (cfg.duel) submitLocal('duel-' + cfg.duel, { name: playerName(), time: seconds, ts: Date.now(), me: true });
    announce(rewards.achievements);
    showCompletion(seconds, stars, rewards.xp, rewards.coins, rewards.newBest, rewards.levelUp, duelWon);
  }

  function announce(list: AchievementDef[]): void {
    list.forEach((a, i) =>
      setTimeout(() => {
        audio.play('achievement');
        toast(`${t('ach.unlocked')}: ${achName(a)}`, a.icon, 3800);
        steamUnlock(a.steam);
      }, 1800 + i * 1200),
    );
  }

  function confetti(layer: HTMLElement): void {
    if (settings().reducedMotion) return;
    const c = h('canvas', { class: 'confetti' });
    layer.appendChild(c);
    const W = (c.width = layer.clientWidth);
    const H = (c.height = layer.clientHeight);
    const x = c.getContext('2d')!;
    const parts = Array.from({ length: 160 }, () => ({
      x: W / 2 + (Math.random() - 0.5) * W * 0.3,
      y: H * 0.45,
      vx: (Math.random() - 0.5) * 16,
      vy: -Math.random() * 16 - 6,
      r: Math.random() * 6 + 3,
      a: Math.random() * 6,
      va: (Math.random() - 0.5) * 0.4,
      c: `hsl(${Math.random() * 360},90%,65%)`,
    }));
    const t0 = performance.now();
    const step = () => {
      const tt = performance.now() - t0;
      x.clearRect(0, 0, W, H);
      for (const p of parts) {
        p.vy += 0.35;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.a += p.va;
        x.save();
        x.translate(p.x, p.y);
        x.rotate(p.a);
        x.fillStyle = p.c;
        x.globalAlpha = Math.max(0, 1 - tt / 3500);
        x.fillRect(-p.r, -p.r / 2, p.r * 2, p.r);
        x.restore();
      }
      if (tt < 3500 && !destroyed) requestAnimationFrame(step);
      else c.remove();
    };
    requestAnimationFrame(step);
  }

  function showCompletion(seconds: number, stars: number, xp: number, coins: number, newBest: boolean, levelUp: number | null, duelWon?: boolean): void {
    // the pure original picture, without any puzzle lines
    const disp = document.createElement('canvas');
    const w = Math.min(2400, image.width);
    disp.width = w;
    disp.height = Math.round((w * image.height) / image.width);
    disp.getContext('2d')!.drawImage(image as CanvasImageSource, 0, 0, disp.width, disp.height);
    disp.className = 'complete-img';
    const resSel = h('select', { 'aria-label': t('complete.exportRes') }) as HTMLSelectElement;
    const opts: [string, string][] = cfg.source.kind === 'motif'
      ? [['1920', 'Full HD (1920×1280)'], ['3840', '4K (3840×2560)'], ...(platformName() === 'web' || platformName() === 'electron' ? [['7680', '8K (7680×5120)'] as [string, string]] : [])]
      : [['0', 'Original']];
    for (const [v, l] of opts) resSel.appendChild(h('option', { value: v }, l));
    resSel.value = opts.length > 1 ? '3840' : opts[0][0];
    const exportBtn = h('button', { class: 'btn' }, '⬇ ', t('complete.export'));
    exportBtn.addEventListener('click', async () => {
      exportBtn.setAttribute('disabled', '');
      try {
        const width = Number(resSel.value);
        const blob = await exportImage(cfg.source, width);
        const safe = title.replace(/[^\w\-äöüÄÖÜß ]+/g, '').replace(/\s+/g, '_');
        await saveImageFile(blob, `Puzzlara_${safe}_${width || 'original'}.png`);
        const p = getProfile();
        p.stats.exports++;
        saveProfile();
        announce(checkAchievements());
        toast(t('complete.exported'), '🖼');
      } catch (e) {
        toast(String(e), '⚠️');
      }
      exportBtn.removeAttribute('disabled');
    });
    const nextLevel = cfg.mode === 'level' && cfg.level ? cfg.level + 1 : null;
    if (nextLevel) {
      // paint the next picture in the background while the player looks at this one
      const nc = levelConfig(nextLevel, cfg.relaxed, settings().allowRotation);
      setTimeout(() => prefetchPuzzleImage(nc.source, puzzleImageDim(nc)), 1500);
    }
    const layer = h('div', { class: 'complete-layer' });
    const card = h(
      'div',
      { class: 'complete-card panel' },
      h('div', null, disp),
      h(
        'div',
        { class: 'complete-side' },
        h('h1', null, duelWon === undefined ? t('complete.title') : duelWon ? t('duel.win') : t('duel.lose')),
        h('div', { class: 'muted' }, title),
        cfg.relaxed ? starsEl(stars) : h('div', { class: 'row' }, h('div', { class: 'big-time' }, fmtTime(seconds)), starsEl(stars)),
        newBest ? h('div', { class: 'chip gold' }, '🏆 ', t('complete.newBest')) : null,
        h('div', { class: 'chip' }, t('complete.rewards', { xp, coins })),
        levelUp ? h('div', { class: 'chip gold' }, '⬆ ', t('complete.levelUp', { n: levelUp })) : null,
        h('div', { class: 'muted small' }, '✓ ', t('complete.savedGallery')),
        h('div', { class: 'row wrap' }, resSel, exportBtn),
        h(
          'div',
          { class: 'row wrap' },
          nextLevel ? h('button', { class: 'btn primary', onclick: () => app.go({ name: 'puzzle', config: levelConfig(nextLevel, cfg.relaxed, settings().allowRotation) }) }, t('complete.next'), ' →') : null,
          h('button', { class: 'btn', onclick: () => app.go({ name: 'gallery' }) }, t('complete.gallery')),
          h('button', { class: 'btn ghost', onclick: () => app.go(cfg.mode === 'level' ? { name: 'levels' } : { name: 'menu' }) }, t('complete.menu')),
        ),
      ),
    );
    layer.appendChild(card);
    root.appendChild(layer);
    // hide the toolbar, fade lines by fitting the board first
    view?.fitBoard(true);
    toolbar.style.display = 'none';
    boxesEl.style.display = 'none';
    requestAnimationFrame(() => setTimeout(() => layer.classList.add('show'), 650));
    setTimeout(() => confetti(layer), 700);
  }

  function aiWon(): void {
    aiDone = true;
    audio.play('lose');
    const p = getProfile();
    p.duel.losses++;
    saveProfile();
    if (ai) submitLocal('duel-' + cfg.duel + '-ai', { name: `${t('duel.ai')} (${t('duel.' + cfg.duel)})`, time: Math.round(ai.elapsed), ts: Date.now() });
    let m: ModalHandle;
    const body = h('div', { class: 'col' },
      h('h2', null, '🤖 ', t('duel.lose')),
      h('div', { class: 'big-time' }, fmtTime(ai?.elapsed ?? 0)),
      h('div', { class: 'row wrap' },
        h('button', { class: 'btn primary', onclick: () => m.close() }, t('duel.continue')),
        h('button', { class: 'btn', onclick: () => { m.close(); app.go({ name: 'duel' }); } }, t('menu.duel')),
        h('button', { class: 'btn ghost', onclick: () => { m.close(); app.go({ name: 'menu' }); } }, t('complete.menu'))));
    m = modal(body);
  }

  function openPause(): void {
    if (done || pauseModal) return;
    paused = !mp;
    const body = h('div', { class: 'pause-menu' },
      h('h2', null, t('puzzle.pause')),
      h('button', { class: 'btn primary big', onclick: () => pauseModal?.close() }, '▶ ', t('puzzle.resume')),
      !mp ? h('button', { class: 'btn', onclick: async () => {
        pauseModal?.close();
        store.remove('save.' + cfg.id);
        app.go({ name: 'puzzle', config: cfg });
      } }, '↻ ', t('puzzle.restart')) : null,
      h('button', { class: 'btn', onclick: () => { pauseModal?.close(); app.go({ name: 'settings' }); } }, '⚙ ', t('menu.settings')),
      h('button', { class: 'btn ghost', onclick: () => { pauseModal?.close(); app.go(cfg.mode === 'level' ? { name: 'levels' } : { name: 'menu' }); } }, '⌂ ', t('puzzle.quit')),
      h('div', { class: 'muted small' }, t('puzzle.saved')));
    pauseModal = modal(body, { onClose: () => { paused = false; pauseModal = null; lastT = performance.now(); } });
    saveNow(true);
  }

  // ---------- main loop ----------
  function loop(): void {
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    const dt = Math.min(0.1, (now - lastT) / 1000);
    lastT = now;
    if (!view || done) return;
    const active = !paused && document.visibilityState === 'visible';
    if (active) elapsed += dt;
    if (ai && active && !ai.finished) {
      ai.update(dt);
      aiView!.cursors.set('ai', { x: ai.cursorX, y: ai.cursorY, name: t('duel.ai'), color: '#8fb4ff', holding: ai.holding ? -2 : undefined });
      if (ai.finished && !aiDone && !done) aiWon();
    }
    timerEl.textContent = fmtTime(elapsed);
    if (cfg.duel && ai) {
      const yp = Math.round(model.progress() * 100);
      const ap = Math.round(ai.model.progress() * 100);
      youBar.style.width = yp + '%';
      aiBar.style.width = ap + '%';
      (duelPanel.querySelector('.yp') as HTMLElement).textContent = yp + '%';
      (duelPanel.querySelector('.ap') as HTMLElement).textContent = ap + '%';
    }
    saveTimer += dt;
    if (saveTimer > 4) {
      saveTimer = 0;
      saveNow();
    }
    if (mp && mp.mode === 'race') {
      progressTimer += dt;
      if (progressTimer > 1.5) {
        progressTimer = 0;
        mp.send({ t: 'progress', v: model.progress() });
      }
    }
  }

  // ---------- init ----------
  async function init(): Promise<void> {
    const pieces = cfg.cols * cfg.rows;
    const dim = puzzleImageDim(cfg);
    // blurred preview of the motif behind the loading box (thumbnails are usually cached already)
    void thumbnail(cfg.source, 320).then((url) => {
      if (!destroyed && loading.isConnected) loading.style.setProperty('--preview', `url("${url}")`), loading.classList.add('has-preview');
    }).catch(() => {});
    // the table surface is painted in parallel with the picture
    const tableReady = loadTableTexture(cfg.table ?? settings().table).catch(() => {});
    const ready = isPrefetched(cfg.source, dim);
    loadText.textContent = ready ? t('loading.cut') : t('loading.paint');
    if (!ready) {
      // painting gives no progress events: let the bar creep forward so the screen never looks stuck
      loadBar.style.transition = 'width 6s cubic-bezier(0.1, 0.6, 0.3, 1)';
      requestAnimationFrame(() => (loadBar.style.width = '14%'));
    }
    image = await loadPuzzleImage(cfg.source, dim);
    if (destroyed) return;
    loadBar.style.transition = '';
    loadBar.style.width = '15%';
    loadText.textContent = t('loading.cut');
    worldW = image.width;
    worldH = image.height;
    const geo = buildGeometry(cfg.cols, cfg.rows, worldW, worldH, cfg.seed, cfg.shapeVariance);
    // memory budget for the piece atlas: phones/tablets keep well below WebView canvas limits
    const mobile = isTouchDevice() && Math.min(screen.width, screen.height) < 1100;
    const maxRes = atlasResForBudget(geo, mobile ? 22e6 : 48e6);
    const progress = (f: number) => (loadBar.style.width = 15 + f * 80 + '%');
    try {
      atlas = await buildAtlas(image, geo, progress, maxRes);
    } catch (err) {
      // canvas allocation refused (memory pressure): retry with a much smaller atlas
      console.warn('atlas fallback', err);
      atlas = await buildAtlas(image, geo, progress, maxRes * 0.55);
    }
    if (destroyed) return;
    // the full-resolution artwork is no longer needed (exports re-render it); keep a display copy
    if (image.width > 2400) {
      const small = makeCanvas(2400, Math.round((2400 * image.height) / image.width));
      const sc = ctx2d(small);
      sc.imageSmoothingQuality = 'high';
      sc.drawImage(image as CanvasImageSource, 0, 0, small.width, small.height);
      image = small;
      atlas.image = small;
    }
    model = new PuzzleModel({ cols: cfg.cols, rows: cfg.rows, width: worldW, height: worldH }, cfg.rotation);
    model.snapFactor = settings().snapStrength;
    model.boardSnap = settings().boardSnap;
    const saved = store.get<SaveState | null>('save.' + cfg.id, null);
    let resumed = false;
    if (saved && saved.cols === cfg.cols && saved.rows === cfg.rows && !mp && !cfg.duel && validState(saved.state, model.count)) {
      model.load(saved.state);
      elapsed = saved.elapsed;
      hints = saved.hints;
      resumed = true;
    } else model.scatter(cfg.seed, cfg.scatter);
    view = new TableView(model, atlas, {
      interactive: true,
      reducedMotion: settings().reducedMotion,
      onPick: (gid) => {
        audio.play('pick');
        if (mp && coop) {
          const p = model.groups.get(gid)!.pieces[0];
          mp.send({ t: 'grab', p });
        }
      },
      onDrop,
      onRotate: () => audio.play('rotate'),
      dropTarget: boxAt,
      onBoxDrop: () => {
        audio.play('box');
        updateBoxes();
      },
      onDragMove: coop
        ? (() => {
            let last = 0;
            return (gid: number, x: number, y: number) => {
              const now = performance.now();
              if (now - last < 50) return;
              last = now;
              const g = model.groups.get(gid);
              if (g) mp!.send({ t: 'move', p: g.pieces[0], x, y, rot: g.rot });
            };
          })()
        : undefined,
      onRelease: coop
        ? (gid: number) => {
            const g = model.groups.get(gid);
            if (g) mp!.send({ t: 'drop', p: g.pieces[0], x: g.x, y: g.y, rot: g.rot });
          }
        : undefined,
      canGrab: coop ? (gid) => ![...view!.cursors.values()].some((c) => c.holding === gid) : undefined,
      onFirstInteraction: () => tutorialEl?.remove(),
    });
    view.mount(host);
    // On phones/tablets one canvas is as fast or faster than the layered table (CI self-test on
    // Android emulator and iOS simulator, A-B-B-A); the layers only pay off on software-rendered desktops.
    const singleLayer = platformName() === 'android' || platformName() === 'ios';
    if (singleLayer) view.setSingleLayer(true);
    // hook for automated end-to-end tests (harmless in production)
    (window as unknown as { __puzzlaraPuzzle: unknown }).__puzzlaraPuzzle = { model, view, cfg, get ai() { return ai; } };
    view.setTable(cfg.table ?? settings().table);
    view.ghost = settings().ghostImage;
    btnGhost.classList.toggle('active', view.ghost);
    progEl.textContent = t('puzzle.progress', { p: Math.round(model.progress() * 100) });

    if (cfg.duel) {
      const aiModel = new PuzzleModel({ cols: cfg.cols, rows: cfg.rows, width: worldW, height: worldH }, cfg.rotation);
      aiModel.copyFrom(model);
      aiModel.boardSnap = true;
      // what the AI can see: colours sampled from a downscaled copy of the picture
      const sw = Math.min(1200, image.width);
      const sh = Math.round((sw * image.height) / image.width);
      const small = makeCanvas(sw, sh);
      const sctx = ctx2d(small);
      sctx.drawImage(image as CanvasImageSource, 0, 0, sw, sh);
      const px = sctx.getImageData(0, 0, sw, sh).data;
      const k = sw / worldW;
      const feats = buildFeatures(geo, (x, y) => {
        const ix = Math.max(0, Math.min(sw - 1, Math.floor(x * k)));
        const iy = Math.max(0, Math.min(sh - 1, Math.floor(y * k)));
        const o = (iy * sw + ix) * 4;
        return [px[o] / 255, px[o + 1] / 255, px[o + 2] / 255];
      });
      ai = new AIPlayer(aiModel, feats, cfg.duel, cfg.seed);
      root.appendChild(duelPanel);
      root.classList.add('has-duel');
      aiView = new TableView(aiModel, atlas, { interactive: false, reducedMotion: true });
      aiView.mount(duelView);
      if (singleLayer) aiView.setSingleLayer(true);
      aiView.setTable(cfg.table ?? settings().table);
      aiView.fitAll(false);
      fitTimer = window.setInterval(() => aiView && !destroyed && aiView.fitAll(false), 2500);
    }
    if (mp) {
      root.appendChild(mpPanel);
      renderMpPanel();
      offs.push(mp.on(handleMp));
      if (coop && !mp.isHost) mp.send({ t: 'req-state' });
      if (coop && mp.isHost) offs.push(mp.on((m) => m.t === 'req-state' && m.from !== mp.me && broadcastState()));
    }
    await tableReady; // usually long done – it was painted while the picture and pieces were prepared
    if (destroyed) return;
    root.append(hud, toolbar, boxesEl);
    updateBoxes();
    updateInsets();
    view.fitAll(false);
    view.warmMips();
    if (!resumed) view.animateScatter();
    window.addEventListener('resize', onResize);
    loading.remove();
    lastT = performance.now();
    loop();
    if (!settings().tutorialSeen || (cfg.rotation && cfg.level === 301)) showTutorial();
    if (pieces >= 500) toast(`${pieces} ${t('common.pieces')} – ${t('puzzle.edges')} ⬚`, '💡', 3000);
  }

  let tutorialEl: HTMLElement | null = null;
  function showTutorial(): void {
    tutorialEl = h('div', { class: 'tutorial panel' }, h('span', { style: 'font-size:22px' }, '🧩'), h('div', null, t('puzzle.tutorial'), cfg.rotation ? h('div', { class: 'muted', style: 'margin-top:6px' }, t('puzzle.tutorialRot')) : null), h('button', { class: 'btn icon ghost', onclick: () => tutorialEl?.remove() }, '✕'));
    root.appendChild(tutorialEl);
    updateSettings({ tutorialSeen: true });
    setTimeout(() => tutorialEl?.remove(), 12000);
  }

  function pruneSaves(): void {
    const keys = store.keys('save.');
    if (keys.length <= 25) return;
    const items = keys.map((k) => [k, store.get<SaveState | null>(k, null)?.ts ?? 0] as [string, number]).sort((a, b) => a[1] - b[1]);
    for (const [k] of items.slice(0, items.length - 25)) store.remove(k);
  }

  /** Keep camera fits clear of the HUD, toolbar, sort boxes and duel/multiplayer panels. */
  function updateInsets(): void {
    if (!view) return;
    const W = window.innerWidth;
    const H = window.innerHeight;
    // side panels on wide screens and on phones held sideways; stacked on top in portrait
    const wide = W > 820 || (W > H * 1.3 && H < 520);
    const ins = { top: 0, right: 0, bottom: 0, left: 0 };
    const r = (el: Element) => el.getBoundingClientRect();
    if (hud.isConnected) ins.top = r(hud).bottom + 4;
    if (toolbar.isConnected && toolbar.style.display !== 'none') ins.bottom = H - r(toolbar).top + 4;
    if (boxesEl.isConnected && boxesEl.style.display !== 'none') {
      const b = r(boxesEl);
      if (b.height > b.width) ins.right = Math.max(ins.right, W - b.left + 6);
      else ins.bottom = Math.max(ins.bottom, H - b.top + 4);
    }
    for (const panel of [duelPanel, mpPanel]) {
      if (!panel.isConnected) continue;
      const b = r(panel);
      if (!wide) ins.top = Math.max(ins.top, b.bottom + 4);
      else if (b.left > W / 2) ins.right = Math.max(ins.right, W - b.left + 8);
      else ins.left = Math.max(ins.left, b.right + 8);
    }
    view.insets = ins;
  }
  let resizeTimer = 0;
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(updateInsets, 120);
  };

  const onVis = () => {
    if (document.visibilityState === 'hidden') saveNow(true);
  };
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('pagehide', onVis);

  init().catch((e) => {
    console.error(e);
    loadText.textContent = '⚠️ ' + String(e);
  });

  return {
    el: root,
    destroy() {
      saveNow(true);
      destroyed = true;
      cancelAnimationFrame(raf);
      clearInterval(fitTimer);
      view?.destroy();
      aiView?.destroy();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pagehide', onVis);
      for (const o of offs) o();
      if (mp) {
        mp.leave();
      }
    },
    onKey(e: KeyboardEvent) {
      if (!view || done) return false;
      const k = e.key.toLowerCase();
      if (k === 'escape') {
        if (previewEl) togglePreview();
        else if (drawer) closeDrawer();
        else openPause();
        return true;
      }
      if (k === ' ' || k === 'r' || k === 'e' || k === 'q') {
        const dir = k === 'q' ? 3 : 1;
        if (!view.rotateHeld(dir) && k === 'e') btnEdges.click();
        return true;
      }
      if (k === '+' || k === '=') view.zoomBy(1.25);
      else if (k === '-') view.zoomBy(0.8);
      else if (k === 'f') view.fitAll();
      else if (k === 'b') view.fitBoard();
      else if (k === 'h') giveHint();
      else if (k === 'p') togglePreview();
      else if (k === 'g') btnGhost.click();
      else if (k === 'arrowleft') view.panBy(60, 0);
      else if (k === 'arrowright') view.panBy(-60, 0);
      else if (k === 'arrowup') view.panBy(0, 60);
      else if (k === 'arrowdown') view.panBy(0, -60);
      else return false;
      return true;
    },
  };
}
