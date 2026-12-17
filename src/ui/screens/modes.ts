import { h, clear, toast, stars as starsEl } from '../dom';
import { app, type Screen, pageScreen } from '../app';
import { t, L, contentLang, motifName, fmtTime } from '../../core/i18n';
import { getProfile, dateKey, currentStreak } from '../../core/profile';
import { dailyConfig, weekendConfig, isWeekend, msUntilWeekend, weekKey } from '../../core/challenges';
import { sourceId, type PuzzleConfig, type PuzzleSource } from '../../core/config';
import { settings, updateSettings } from '../../core/settings';
import { store, blobPut, blobDelete } from '../../core/storage';
import { galleryEntries } from '../../core/gallery';
import { thumbnail, prepareCustomImage, BadImageError } from '../../render/images';
import { CATEGORIES, MOTIFS, MOTIF_BY_ID, ART_ASPECT, type CategoryId } from '../../art/catalog';
import { gridFor, timeTargets, FREE_PLAY_COUNTS } from '../../core/levels';
import { localBoard } from '../../core/leaderboard';
import { audio } from '../../audio/audio';
import { hashString } from '../../core/rng';
import type { AIDifficulty } from '../../core/ai';
import { MpSession, serverUrl, setActiveSession, playerName, type MpMode } from '../../net/multiplayer';
import { nativeBridge } from '../../platform/platform';
import { loadPacks, packSource } from '../../core/packs';

function seg<T extends string | number>(options: [T, string][], value: T, onChange: (v: T) => void): HTMLElement {
  const el = h('div', { class: 'seg wrap', role: 'radiogroup' });
  const render = (v: T) => {
    clear(el);
    for (const [val, label] of options) {
      const b = h('button', { class: v === val ? 'on' : '', role: 'radio', 'aria-checked': String(v === val) }, label);
      b.addEventListener('click', () => {
        audio.play('ui');
        render(val);
        onChange(val);
      });
      el.appendChild(b);
    }
  };
  render(value);
  return el;
}

function thumbDiv(source: PuzzleSource, w = 420, cls = 'gimg'): HTMLElement {
  const d = h('div', { class: cls });
  void thumbnail(source, w).then((u) => u && (d.style.backgroundImage = `url(${u})`));
  return d;
}

function randomSeed(): number {
  return (Math.random() * 0xffffffff) >>> 0;
}

function freeConfig(source: PuzzleSource, count: number, rotation: boolean, relaxed: boolean, aspect: number, mode: PuzzleConfig['mode'] = 'free'): PuzzleConfig {
  const g = gridFor(count, aspect);
  const tt = timeTargets(g.cols * g.rows, rotation);
  const seed = randomSeed();
  return {
    id: `${mode}-${sourceId(source).replace(/[^\w-]+/g, '_')}-${g.cols}x${g.rows}${rotation ? 'r' : ''}`,
    mode,
    source,
    cols: g.cols,
    rows: g.rows,
    rotation,
    scatter: count >= 300 ? 'pile' : 'mixed',
    shapeVariance: 0.6,
    seed,
    parTime: tt.par,
    goldTime: tt.gold,
    relaxed,
    category: source.kind === 'motif' ? MOTIF_BY_ID[source.motif]?.category : undefined,
  };
}

// ---------------------------------------------------------------- challenges

export function challengesScreen(tab: 'daily' | 'weekend' = 'daily'): Screen {
  const body = h('div', { class: 'col' });
  const tabs = h('div', { class: 'tabs' });
  const content = h('div', { class: 'col' });
  body.append(tabs, content);
  let timer = 0;

  function renderTabs(): void {
    clear(tabs);
    for (const [id, label] of [['daily', t('daily.title')], ['weekend', t('weekend.title')]] as const) {
      tabs.appendChild(h('button', { class: 'btn' + (tab === id ? ' primary' : ''), onclick: () => { tab = id; renderTabs(); render(); } }, label));
    }
  }

  function render(): void {
    clearInterval(timer);
    clear(content);
    const p = getProfile();
    if (tab === 'daily') {
      const cfg = dailyConfig();
      const key = dateKey();
      const done = p.daily[key];
      const board = localBoard(cfg.leaderboard!);
      content.append(
        h('div', { class: 'card' },
          h('div', { class: 'row wrap', style: 'align-items:stretch' },
            h('div', { style: 'flex:1 1 360px;min-width:260px;border-radius:12px;overflow:hidden' }, thumbDiv(cfg.source, 720)),
            h('div', { class: 'col', style: 'flex:1 1 260px' },
              h('h2', { style: 'margin:0' }, motifName((cfg.source as { motif: string }).motif)),
              h('div', { class: 'muted' }, t('daily.desc')),
              h('div', { class: 'row wrap' },
                h('span', { class: 'chip' }, `🧩 ${cfg.cols * cfg.rows} ${t('common.pieces')}`),
                cfg.rotation ? h('span', { class: 'chip' }, '↻ ' + t('common.rotation')) : null,
                h('span', { class: 'chip gold' }, '🔥 ' + t('daily.streak', { n: currentStreak() }))),
              h('div', { class: 'muted small' }, t('daily.target', { t: fmtTime(cfg.goldTime) })),
              done ? h('div', { class: 'chip good' }, '✓ ' + t('daily.done', { t: fmtTime(done.time) })) : null,
              h('button', { class: 'btn primary big', onclick: () => app.go({ name: 'puzzle', config: cfg }) }, '▶ ', t('common.play')),
              board.length ? h('table', { class: 'lb-table small' }, ...board.slice(0, 5).map((e, i) => h('tr', { class: e.me ? 'me' : '' }, h('td', null, `#${i + 1}`), h('td', null, e.name), h('td', null, fmtTime(e.time))))) : null,
            ),
          ),
        ),
      );
    } else {
      const wk = weekKey();
      const doneStages = p.weekend[wk] ?? [];
      const open = isWeekend();
      const head = h('div', { class: 'card' }, h('h2', { style: 'margin:0' }, '🏆 ', t('weekend.title')), h('div', { class: 'muted' }, t('weekend.desc')), h('div', { class: 'chip gold' }, t('weekend.reward')));
      content.appendChild(head);
      if (!open) {
        const cd = h('div', { class: 'chip' });
        const tick = () => {
          const ms = msUntilWeekend();
          const d = Math.floor(ms / 86400000);
          const hh = Math.floor((ms % 86400000) / 3600000);
          const mm = Math.floor((ms % 3600000) / 60000);
          cd.textContent = '⏳ ' + t('weekend.locked', { d: `${d}d ${hh}h ${mm}m` });
        };
        tick();
        timer = window.setInterval(tick, 30000);
        head.append(cd);
      }
      const cards = h('div', { class: 'cards' });
      for (let s = 1; s <= 3; s++) {
        const cfg = weekendConfig(s);
        const solved = doneStages.includes(s);
        const avail = open && (s === 1 || doneStages.includes(s - 1));
        cards.appendChild(
          h('div', { class: 'card' + (avail || solved ? '' : ' lockd') },
            h('div', { style: 'border-radius:10px;overflow:hidden' }, thumbDiv(cfg.source, 480)),
            h('div', { class: 'row between' }, h('strong', null, t('weekend.stage', { n: s })), solved ? h('span', { class: 'chip good' }, '✓') : null),
            h('div', { class: 'muted small' }, `${cfg.cols * cfg.rows} ${t('common.pieces')}${cfg.rotation ? ' · ↻ ' + t('common.rotation') : ''}`),
            h('button', { class: 'btn' + (avail ? ' primary' : ''), disabled: !avail, onclick: () => app.go({ name: 'puzzle', config: cfg }) }, avail ? t('common.play') : '🔒 ' + t('common.locked')),
          ),
        );
      }
      content.appendChild(cards);
    }
  }

  renderTabs();
  render();
  return { el: pageScreen(t('challenges.title'), body, { narrow: true }), destroy: () => clearInterval(timer) };
}

// ---------------------------------------------------------------- AI duel

export function duelScreen(): Screen {
  const p = getProfile();
  let diff = store.get<AIDifficulty>('ui.duelDiff', 'normal');
  let count = store.get<number>('ui.duelCount', 48);
  const desc: Record<AIDifficulty, string> = { easy: t('duel.easyDesc'), normal: t('duel.normalDesc'), hard: t('duel.hardDesc') };
  const icons: Record<AIDifficulty, string> = { easy: '🐢', normal: '🦊', hard: '🦅' };
  const cards = h('div', { class: 'cards' });
  const renderCards = () => {
    clear(cards);
    for (const d of ['easy', 'normal', 'hard'] as AIDifficulty[]) {
      const c = h('div', { class: 'card', role: 'radio', tabindex: '0', 'aria-checked': String(d === diff), style: d === diff ? 'border-color:var(--accent);box-shadow:0 0 0 2px var(--accent)' : 'cursor:pointer' },
        h('div', { class: 'ci' }, icons[d]), h('strong', null, t('duel.' + d)), h('div', { class: 'muted small' }, desc[d]), h('div', { class: 'small' }, `🏅 ${p.duel.wins[d]}`));
      c.addEventListener('click', () => { diff = d; store.set('ui.duelDiff', d); audio.play('ui'); renderCards(); });
      cards.appendChild(c);
    }
  };
  renderCards();
  const start = () => {
    const motif = MOTIFS[Math.floor(Math.random() * MOTIFS.length)];
    const cfg = freeConfig({ kind: 'motif', motif: motif.id, seed: randomSeed() }, count, false, false, ART_ASPECT, 'duel');
    cfg.duel = diff;
    cfg.id = `duel-${Date.now()}`;
    app.go({ name: 'puzzle', config: cfg });
  };
  const body = h('div', { class: 'col' },
    h('div', { class: 'muted' }, t('duel.desc')),
    cards,
    h('div', { class: 'setting' }, h('label', null, t('duel.size')), seg([[24, '24'], [48, '48'], [96, '96'], [150, '150'], [216, '216']], count, (v) => { count = v; store.set('ui.duelCount', v); })),
    h('div', { class: 'muted small' }, t('duel.record', { w: p.duel.wins.easy + p.duel.wins.normal + p.duel.wins.hard, l: p.duel.losses })),
    h('button', { class: 'btn primary big', onclick: start }, '⚔ ', t('common.start')),
  );
  return { el: pageScreen(t('duel.title'), body, { narrow: true }) };
}

// ---------------------------------------------------------------- free play

/** Size of the player's own picture library ("My pictures"). */
const MAX_OWN_IMAGES = 60;

export function freeScreen(): Screen {
  let count = store.get<number>('ui.freeCount', 96);
  let rotation = store.get<boolean>('ui.freeRot', false);
  let cat: CategoryId | 'all' = 'all';
  const grid = h('div', { class: 'gallery-grid' });
  const catBar = h('div', { class: 'tabs' });
  let alive = true;

  const go = (source: PuzzleSource, aspect: number) => {
    app.go({ name: 'puzzle', config: freeConfig(source, count, rotation, true, aspect) });
  };

  type OwnImage = { blobKey: string; aspect: number; name: string };
  const ownList = () => store.get<OwnImage[]>('customImages', []);
  const fileInput = h('input', { type: 'file', accept: 'image/*', multiple: '', style: 'display:none' }) as HTMLInputElement;
  fileInput.addEventListener('change', async () => {
    const files = [...(fileInput.files ?? [])];
    if (!files.length) return;
    toast(t('common.loading'), '🖼');
    const added: OwnImage[] = [];
    let failed: unknown = null;
    for (const f of files) {
      try {
        const { blob, aspect } = await prepareCustomImage(f);
        const key = 'img-' + hashString(f.name + f.size + f.lastModified).toString(36);
        await blobPut(key, blob);
        added.push({ blobKey: key, aspect, name: f.name.replace(/\.[^.]+$/, '').slice(0, 40) });
      } catch (e) {
        console.warn('custom image', e);
        failed = e;
      }
    }
    fileInput.value = ''; // picking the same file again must fire "change" again
    if (added.length) {
      const keys = new Set(added.map((a) => a.blobKey));
      const all = [...added, ...ownList().filter((r) => !keys.has(r.blobKey))];
      store.set('customImages', all.slice(0, MAX_OWN_IMAGES));
      for (const r of all.slice(MAX_OWN_IMAGES)) {
        if (!galleryEntries().some((g) => g.source.kind === 'custom' && g.source.blobKey === r.blobKey)) void blobDelete(r.blobKey);
      }
    }
    if (failed) toast(failed instanceof BadImageError ? t('free.badImage') : t('free.imageFailed'), '⚠️', 4000);
    if (files.length === 1 && added.length === 1) {
      go({ kind: 'custom', ...added[0] }, added[0].aspect);
    } else if (added.length) {
      toast(t('free.added', { n: added.length }), '🖼');
      renderOwn();
    }
  });

  const renderGrid = () => {
    clear(grid);
    const list = MOTIFS.filter((m) => cat === 'all' || m.category === cat);
    for (const m of list) {
      const seed = hashString('free-' + m.id);
      // motifs added by a recent update carry a "new" badge for two months
      const fresh = !!m.since && Date.now() - new Date(m.since + 'T00:00:00').getTime() < 60 * 86400000;
      const item = h('div', { class: 'gitem', role: 'button', tabindex: '0' }, thumbDiv({ kind: 'motif', motif: m.id, seed }, 360), h('div', { class: 'gmeta' }, L(m.name, 'motif.' + m.id), fresh ? h('span', { class: 'badge' }, t('common.new')) : null));
      item.addEventListener('click', () => go({ kind: 'motif', motif: m.id, seed: Math.random() < 0.5 ? seed : randomSeed() }, ART_ASPECT));
      grid.appendChild(item);
    }
  };
  const renderCats = () => {
    clear(catBar);
    const opts: [CategoryId | 'all', string][] = [['all', t('common.all')], ...CATEGORIES.map((c) => [c.id, `${c.icon} ${L(c.name, 'cat.' + c.id)}`] as [CategoryId, string])];
    for (const [id, label] of opts) catBar.appendChild(h('button', { class: 'btn small' + (cat === id ? ' primary' : ''), onclick: () => { cat = id; renderCats(); renderGrid(); } }, label));
  };
  renderCats();
  renderGrid();

  // licensed picture packs (optional content)
  const packsEl = h('div', { class: 'col' });
  void loadPacks().then((packs) => {
    if (!alive) return;
    for (const pack of packs) {
      const g = h('div', { class: 'gallery-grid' });
      for (const img of pack.images) {
        const src = packSource(pack, img, contentLang());
        const it = h('div', { class: 'gitem', role: 'button', tabindex: '0' }, thumbDiv(src, 360), h('div', { class: 'gmeta' }, img.title[contentLang()], h('div', { class: 'muted small' }, `© ${img.author} · ${img.license}`)));
        it.addEventListener('click', () => go(src, src.kind === 'pack' ? src.aspect : ART_ASPECT));
        g.appendChild(it);
      }
      packsEl.append(h('h3', { style: 'margin:8px 0 0' }, '📦 ', pack.name[contentLang()]), g);
    }
  });

  // "My pictures": the player's own library, kept on the device (IndexedDB blobs)
  const ownGrid = h('div', { class: 'gallery-grid' });
  const renderOwn = () => {
    clear(ownGrid);
    const list = ownList();
    ownGrid.style.display = list.length ? '' : 'none';
    for (const r of list) {
      const src: PuzzleSource = { kind: 'custom', blobKey: r.blobKey, aspect: r.aspect, name: r.name };
      const del = h('button', { class: 'btn small icon', title: t('free.remove'), 'aria-label': t('free.remove'), style: 'position:absolute;top:8px;right:8px;z-index:1;width:30px;height:30px;padding:0;border-radius:50%;background:rgba(0,0,0,.6);color:#fff;border:1px solid rgba(255,255,255,.35);font-size:14px;line-height:1' }, '✕');
      del.addEventListener('click', (ev) => {
        ev.stopPropagation();
        store.set('customImages', ownList().filter((x) => x.blobKey !== r.blobKey));
        // finished puzzles in the gallery may still show this picture
        if (!galleryEntries().some((g) => g.source.kind === 'custom' && g.source.blobKey === r.blobKey)) void blobDelete(r.blobKey);
        renderOwn();
      });
      const it = h('div', { class: 'gitem', role: 'button', tabindex: '0', style: 'position:relative' }, del, thumbDiv(src, 360), h('div', { class: 'gmeta' }, r.name));
      it.addEventListener('click', () => go(src, r.aspect));
      ownGrid.appendChild(it);
    }
  };
  renderOwn();

  const body = h('div', { class: 'col' },
    h('div', { class: 'card' },
      h('div', { class: 'row between wrap' },
        h('div', null, h('h3', { style: 'margin:0' }, '📷 ', t('free.own')), h('div', { class: 'muted small' }, t('free.ownDesc'))),
        h('button', { class: 'btn primary', onclick: () => fileInput.click() }, t('free.pick')), fileInput),
      ownGrid,
    ),
    h('div', { class: 'setting' }, h('label', null, t('free.count')), seg(FREE_PLAY_COUNTS.map((c) => [c, String(c)] as [number, string]), count, (v) => { count = v; store.set('ui.freeCount', v); })),
    h('div', { class: 'setting' }, h('label', null, t('free.rotation')), seg([[0, t('common.no')], [1, t('common.yes')]], rotation ? 1 : 0, (v) => { rotation = v === 1; store.set('ui.freeRot', rotation); })),
    h('div', { class: 'row between wrap' }, h('h3', { style: 'margin:0' }, t('free.motif')), h('button', { class: 'btn', onclick: () => { const m = MOTIFS[Math.floor(Math.random() * MOTIFS.length)]; go({ kind: 'motif', motif: m.id, seed: randomSeed() }, ART_ASPECT); } }, '🎲 ', t('free.random'))),
    catBar,
    grid,
    packsEl,
  );
  return { el: pageScreen(t('free.title'), body), destroy: () => { alive = false; void alive; } };
}

// ---------------------------------------------------------------- multiplayer lobby

export function mpScreen(): Screen {
  const body = h('div', { class: 'col' });
  let session: MpSession | null = null;
  let handedOver = false;
  let mode: MpMode = 'coop';
  let count = 96;

  const nameIn = h('input', { class: 'input', value: settings().playerName, placeholder: playerName(), maxlength: '20' }) as HTMLInputElement;
  nameIn.addEventListener('change', () => updateSettings({ playerName: nameIn.value.trim() }));
  const codeIn = h('input', { class: 'input', placeholder: 'ABCD', maxlength: '6', style: 'text-transform:uppercase;letter-spacing:4px;width:140px' }) as HTMLInputElement;

  const connect = async (): Promise<MpSession | null> => {
    updateSettings({ playerName: nameIn.value.trim() });
    try {
      toast(t('mp.connecting'), '🔌', 1500);
      const s = new MpSession(serverUrl());
      return s;
    } catch {
      toast(t('mp.noServer'), '⚠️', 5000);
      return null;
    }
  };

  const lobby = (s: MpSession) => {
    clear(body);
    const players = h('div', { class: 'col' });
    const renderPlayers = () => {
      clear(players);
      for (const p of s.players.values())
        players.appendChild(h('div', { class: 'row' }, h('span', { class: 'dot', style: `background:${p.color}` }), p.name + (p.id === s.host ? ' 👑' : '') + (p.id === s.me ? ` (${t('common.you')})` : '')));
    };
    renderPlayers();
    s.on((m) => {
      if (m.t === 'players') renderPlayers();
      if (m.t === 'start' && s.config) {
        handedOver = true;
        setActiveSession(s);
        app.go({ name: 'puzzle', config: { ...s.config, mode: 'mp' } });
      }
      if (m.t === 'closed' && !handedOver) {
        toast(t('mp.disconnected'), '⚠️', 4000);
        app.go({ name: 'mp' });
      }
    });
    const startBtn = h('button', { class: 'btn primary big' }, '▶ ', t('mp.start'));
    startBtn.addEventListener('click', () => {
      const m = MOTIFS[Math.floor(Math.random() * MOTIFS.length)];
      const cfg = freeConfig({ kind: 'motif', motif: m.id, seed: randomSeed() }, count, false, s.mode === 'coop', ART_ASPECT, 'mp');
      cfg.id = `mp-${s.room}-${Date.now()}`;
      s.send({ t: 'start', config: cfg });
    });
    body.append(
      h('div', { class: 'card center' },
        h('div', { class: 'muted' }, t('mp.code')),
        h('div', { class: 'room-code' }, s.room),
        h('div', { class: 'chip' }, s.mode === 'coop' ? '🤝 ' + t('mp.coop') : '🏁 ' + t('mp.race')),
        nativeBridge()?.steamFriendsInvite ? h('button', { class: 'btn', onclick: () => nativeBridge()!.steamFriendsInvite!(s.room) }, 'Steam: ', t('mp.invite')) : null,
        h('button', { class: 'btn ghost small', onclick: () => { void navigator.clipboard?.writeText(s.room); toast('📋 ' + s.room); } }, '📋'),
      ),
      h('div', { class: 'card' }, h('strong', null, t('mp.players')), players),
      s.isHost
        ? h('div', { class: 'col' }, h('div', { class: 'setting' }, h('label', null, t('free.count')), seg([[48, '48'], [96, '96'], [150, '150'], [300, '300'], [500, '500']], count, (v) => (count = v))), startBtn)
        : h('div', { class: 'muted center' }, t('mp.waiting')),
    );
  };

  const create = async () => {
    const s = await connect();
    if (!s) return;
    try {
      await s.create(mode);
      session = s;
      lobby(s);
    } catch {
      s.leave();
      toast(t('mp.noServer'), '⚠️', 5000);
    }
  };
  const join = async () => {
    const code = codeIn.value.trim();
    if (code.length < 4) return codeIn.focus();
    const s = await connect();
    if (!s) return;
    try {
      await s.join(code);
      session = s;
      lobby(s);
    } catch (e) {
      s.leave();
      toast(String((e as Error).message || t('mp.noServer')), '⚠️', 5000);
    }
  };

  body.append(
    h('div', { class: 'muted' }, t('mp.desc')),
    h('div', { class: 'setting' }, h('label', null, t('settings.name')), nameIn),
    h('div', { class: 'card' }, h('h3', { style: 'margin:0' }, t('mp.create')), seg([['coop', '🤝 ' + t('mp.coop')], ['race', '🏁 ' + t('mp.race')]], mode, (v) => (mode = v)), h('button', { class: 'btn primary', onclick: create }, t('mp.create'))),
    h('div', { class: 'card' }, h('h3', { style: 'margin:0' }, t('mp.join')), h('div', { class: 'row wrap' }, codeIn, h('button', { class: 'btn primary', onclick: join }, t('mp.join')))),
    h('div', { class: 'muted small' }, `${t('mp.server')}: ${serverUrl()}`),
  );

  return {
    el: pageScreen(t('mp.title'), body, { narrow: true }),
    destroy() {
      if (session && !handedOver) session.leave();
    },
  };
}

void starsEl;
