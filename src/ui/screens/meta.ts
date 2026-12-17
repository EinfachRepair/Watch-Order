import { h, clear, toast, modal, confirmDialog, type ModalHandle } from '../dom';
import { app, type Screen, pageScreen } from '../app';
import { t, L, achName, motifName, fmtTime, fmtDate } from '../../core/i18n';
import type { PuzzleSource } from '../../core/config';

/** Motif titles follow the current language; own photos keep their file name. */
function galleryTitle(e: { title: string; source: PuzzleSource }): string {
  return e.source.kind === 'motif' ? motifName(e.source.motif) : e.title;
}
import { LANGUAGE_NAMES } from '../../core/i18n-extra';
import { getProfile, saveProfile, resetProfile, playerLevel, spendCoins, checkAchievements } from '../../core/profile';
import { ACHIEVEMENTS } from '../../core/achievements';
import { galleryEntries, removeFromGallery, type GalleryEntry } from '../../core/gallery';
import { localBoard, fetchOnline, boards, type LbEntry } from '../../core/leaderboard';
import { dailyConfig, weekKey } from '../../core/challenges';
import { settings, updateSettings, LANGS, type Settings, type Quality } from '../../core/settings';
import { store } from '../../core/storage';
import { TABLES, cachedTableTexture } from '../../render/tableTextures';
import { loadTableTexture } from '../../render/images';
import { thumbnail, exportImage } from '../../render/images';
import { saveImageFile, steamUnlock, nativeBridge, platformName } from '../../platform/platform';
import { audio } from '../../audio/audio';
import { gridFor, timeTargets } from '../../core/levels';
import type { PuzzleConfig } from '../../core/config';
import { ART_ASPECT } from '../../art/catalog';

// ---------------------------------------------------------------- gallery

async function exportEntry(e: GalleryEntry, width: number): Promise<void> {
  const blob = await exportImage(e.source, width);
  const safe = e.title.replace(/[^\w\-äöüÄÖÜß ]+/g, '').replace(/\s+/g, '_');
  await saveImageFile(blob, `Puzzlara_${safe}_${width || 'original'}.png`);
  const p = getProfile();
  p.stats.exports++;
  saveProfile();
  for (const a of checkAchievements()) {
    toast(`${t('ach.unlocked')}: ${achName(a)}`, a.icon, 3500);
    steamUnlock(a.steam);
  }
  toast(t('complete.exported'), '🖼');
}

function replayConfig(e: GalleryEntry): PuzzleConfig {
  const aspect = e.source.kind === 'motif' ? ART_ASPECT : e.source.aspect;
  const g = gridFor(e.pieces, aspect);
  const tt = timeTargets(g.cols * g.rows, false);
  return {
    id: 'gallery-' + e.id,
    mode: 'gallery',
    source: e.source,
    cols: g.cols,
    rows: g.rows,
    rotation: false,
    scatter: 'mixed',
    shapeVariance: 0.6,
    seed: (Math.random() * 0xffffffff) >>> 0,
    parTime: tt.par,
    goldTime: tt.gold,
    relaxed: true,
  };
}

export function galleryScreen(): Screen {
  const body = h('div', { class: 'col' });
  const render = () => {
    clear(body);
    const list = galleryEntries().slice().sort((a, b) => b.solvedAt - a.solvedAt);
    if (!list.length) {
      body.appendChild(h('div', { class: 'card center' }, h('div', { class: 'ci' }, '🖼'), h('div', { class: 'muted' }, t('gallery.empty')), h('button', { class: 'btn primary', onclick: () => app.go({ name: 'levels' }) }, t('menu.campaign'))));
      return;
    }
    body.appendChild(h('div', { class: 'muted' }, t('gallery.count', { n: list.length })));
    const grid = h('div', { class: 'gallery-grid' });
    for (const e of list) {
      const img = h('div', { class: 'gimg' });
      void thumbnail(e.source, 420).then((u) => u && (img.style.backgroundImage = `url(${u})`));
      const item = h('div', { class: 'gitem' }, img, h('div', { class: 'gmeta' }, h('strong', null, galleryTitle(e)), h('div', { class: 'muted small' }, t('gallery.solved', { d: fmtDate(e.solvedAt), t: fmtTime(e.seconds) }), ` · ${e.pieces} ${t('common.pieces')}`)));
      img.addEventListener('click', () => view(e));
      item.appendChild(
        h('div', { class: 'gactions' },
          h('button', { class: 'btn small', onclick: () => view(e) }, '🔍 ', t('gallery.view')),
          h('button', { class: 'btn small', onclick: () => app.go({ name: 'puzzle', config: replayConfig(e) }) }, '↻ ', t('gallery.replay')),
          h('button', { class: 'btn small ghost', 'aria-label': t('gallery.delete'), onclick: async () => {
            if (await confirmDialog(t('gallery.delete') + '?', t('common.yes'), t('common.no'))) {
              await removeFromGallery(e.id);
              render();
            }
          } }, '🗑')),
      );
      grid.appendChild(item);
    }
    body.appendChild(grid);
  };

  function view(e: GalleryEntry): void {
    const img = h('img', { alt: galleryTitle(e) }) as HTMLImageElement;
    void thumbnail(e.source, Math.min(1920, Math.round(window.innerWidth * devicePixelRatio))).then((u) => (img.src = u));
    const sel = h('select', { 'aria-label': t('complete.exportRes') }) as HTMLSelectElement;
    const opts: [string, string][] = e.source.kind === 'motif' ? [['1920', 'Full HD'], ['3840', '4K UHD'], ['7680', '8K']] : [['0', 'Original']];
    for (const [v, l] of opts) sel.appendChild(h('option', { value: v }, l));
    sel.value = opts.length > 1 ? '3840' : '0';
    let m: ModalHandle;
    const btn = h('button', { class: 'btn primary' }, '⬇ ', t('gallery.export'));
    btn.addEventListener('click', async () => {
      btn.setAttribute('disabled', '');
      try {
        await exportEntry(e, Number(sel.value));
      } catch (err) {
        toast(String(err), '⚠️');
      }
      btn.removeAttribute('disabled');
    });
    m = modal(h('div', { class: 'col viewer' }, img, h('div', { class: 'row between wrap' }, h('div', null, h('strong', null, galleryTitle(e)), h('div', { class: 'muted small' }, t('gallery.solved', { d: fmtDate(e.solvedAt), t: fmtTime(e.seconds) }))), h('div', { class: 'row wrap' }, sel, btn, h('button', { class: 'btn ghost', onclick: () => m.close() }, t('common.close'))))), { className: 'wide' });
  }

  render();
  return { el: pageScreen(t('gallery.title'), body) };
}

// ---------------------------------------------------------------- achievements

export function achievementsScreen(): Screen {
  const p = getProfile();
  const got = Object.keys(p.achievements).length;
  const cards = h('div', { class: 'cards' });
  const list = ACHIEVEMENTS.slice().sort((a, b) => Number(!!p.achievements[b.id]) - Number(!!p.achievements[a.id]));
  for (const a of list) {
    const ts = p.achievements[a.id];
    cards.appendChild(
      h('div', { class: 'card ach' + (ts ? '' : ' off') },
        h('div', { class: 'ai' }, a.icon),
        h('div', { class: 'grow' }, h('strong', null, achName(a)), h('div', { class: 'muted small' }, L(a.desc, `achv.${a.id}.desc`)), h('div', { class: 'small' }, ts ? '✓ ' + fmtDate(ts) : `🪙 ${a.coins}`)),
      ),
    );
  }
  const body = h('div', { class: 'col' }, h('div', { class: 'chip gold' }, '🏅 ', t('ach.progress', { a: got, b: ACHIEVEMENTS.length })), cards);
  return { el: pageScreen(t('ach.title'), body) };
}

// ---------------------------------------------------------------- leaderboards

export function leaderboardsScreen(): Screen {
  type Tab = 'daily' | 'weekend' | 'levels' | 'duel';
  let tab: Tab = 'daily';
  const body = h('div', { class: 'col' });
  const tabs = h('div', { class: 'tabs' });
  const content = h('div', { class: 'col' });
  body.append(tabs, content);
  let token = 0;

  const table = (entries: LbEntry[]) => {
    if (!entries.length) return h('div', { class: 'muted' }, t('lb.empty'));
    return h('table', { class: 'lb-table' },
      h('tr', null, h('th', null, t('lb.rank')), h('th', null, t('lb.name')), h('th', null, t('common.time')), h('th', null, '')),
      ...entries.map((e, i) => h('tr', { class: e.me ? 'me' : '' }, h('td', null, i < 3 ? ['🥇', '🥈', '🥉'][i] : `#${i + 1}`), h('td', null, e.name), h('td', null, fmtTime(e.time)), h('td', { class: 'muted small' }, e.ts ? fmtDate(e.ts) : ''))));
  };

  async function board(id: string, title: string): Promise<HTMLElement> {
    const card = h('div', { class: 'card' }, h('strong', null, title));
    const my = ++token;
    const local = localBoard(id);
    const holder = h('div', null, table(local));
    card.appendChild(holder);
    const online = await fetchOnline(id);
    if (my !== token) return card;
    if (online) {
      clear(holder);
      holder.append(h('div', { class: 'chip good' }, '🌐 ', t('lb.online')), table(online));
    } else if (settings().serverUrl) holder.prepend(h('div', { class: 'muted small' }, t('lb.offline')));
    return card;
  }

  async function render(): Promise<void> {
    clear(tabs);
    for (const [id, label] of [['daily', t('lb.daily')], ['weekend', t('lb.weekend')], ['levels', t('lb.levels')], ['duel', t('lb.duel')]] as [Tab, string][])
      tabs.appendChild(h('button', { class: 'btn' + (tab === id ? ' primary' : ''), onclick: () => { tab = id; void render(); } }, label));
    clear(content);
    if (tab === 'daily') content.appendChild(await board(dailyConfig().leaderboard!, t('daily.title')));
    else if (tab === 'weekend') {
      for (let s = 1; s <= 3; s++) content.appendChild(await board(`weekend-${weekKey()}-${s}`, t('weekend.stage', { n: s })));
    } else if (tab === 'duel') {
      for (const d of ['easy', 'normal', 'hard']) content.appendChild(h('div', { class: 'card' }, h('strong', null, `${t('duel.title')} · ${t('duel.' + d)}`), table(localBoard('duel-' + d))));
    } else {
      const p = getProfile();
      const rows = Object.entries(p.levels).map(([l, r]) => ({ l: Number(l), ...r })).sort((a, b) => b.l - a.l).slice(0, 100);
      if (!rows.length) content.appendChild(h('div', { class: 'muted' }, t('lb.empty')));
      else
        content.appendChild(
          h('table', { class: 'lb-table' }, h('tr', null, h('th', null, t('common.level')), h('th', null, t('common.best')), h('th', null, '★'), h('th', null, '')),
            ...rows.map((r) => {
              const lb = localBoard('level-' + r.l);
              return h('tr', null, h('td', null, String(r.l)), h('td', null, fmtTime(r.best)), h('td', null, '★'.repeat(r.stars)), h('td', { class: 'muted small' }, lb.length > 1 ? `${lb.length}×` : ''));
            })),
        );
      void boards;
    }
  }
  void render();
  return { el: pageScreen(t('lb.title'), body, { narrow: true }) };
}

// ---------------------------------------------------------------- tables

export function tablesScreen(): Screen {
  const body = h('div', { class: 'cards' });
  const render = () => {
    clear(body);
    const p = getProfile();
    const lvl = playerLevel();
    for (const def of TABLES) {
      const owned = p.ownedTables.includes(def.id);
      const selected = settings().table === def.id;
      const sw = h('div', { class: 'table-swatch' });
      sw.style.backgroundColor = def.base;
      void loadTableTexture(def.id)
        .then(() => canvasUrl(cachedTableTexture(def.id)!))
        .then((u) => (sw.style.backgroundImage = `url(${u})`));
      let action: HTMLElement;
      if (owned) action = h('button', { class: 'btn' + (selected ? ' primary' : ''), disabled: selected, onclick: () => { updateSettings({ table: def.id }); audio.play('ui'); render(); } }, selected ? '✓ ' + t('tables.selected') : t('tables.select'));
      else if (def.id === 'weekend') action = h('div', { class: 'chip gold' }, '🏆 ', t('tables.weekend'));
      else if (lvl < def.unlockLevel) action = h('div', { class: 'chip' }, '🔒 ', t('tables.needLevel', { n: def.unlockLevel }));
      else
        action = h('button', { class: 'btn primary', onclick: () => {
          if (!spendCoins(def.price)) return toast(t('tables.noCoins'), '🪙');
          p.ownedTables.push(def.id);
          saveProfile();
          audio.play('coin');
          for (const a of checkAchievements()) toast(`${t('ach.unlocked')}: ${achName(a)}`, a.icon, 3500);
          updateSettings({ table: def.id });
          render();
        } }, t('tables.buy', { p: def.price }));
      body.appendChild(h('div', { class: 'card' }, sw, h('div', { class: 'row between' }, h('strong', null, L(def.name, 'table.' + def.id)), owned ? h('span', { class: 'muted small' }, t('tables.owned')) : null), action));
    }
  };
  render();
  const coins = h('span', { class: 'chip' }, '🪙 ', String(getProfile().coins));
  return { el: pageScreen(t('tables.title'), body, { right: [coins] }) };
}

async function canvasUrl(c: HTMLCanvasElement | OffscreenCanvas): Promise<string> {
  if ('convertToBlob' in c) return URL.createObjectURL(await (c as OffscreenCanvas).convertToBlob());
  return (c as HTMLCanvasElement).toDataURL();
}

// ---------------------------------------------------------------- settings

export function settingsScreen(): Screen {
  const body = h('div', { class: 'col' });
  const s = settings();
  const row = (label: string, control: HTMLElement) => {
    // give sliders, selects and text fields an accessible name (the visible label is a sibling)
    const c = control.matches('input, select') ? control : control.querySelector('input, select');
    if (c && !c.closest('label') && !c.hasAttribute('aria-label')) c.setAttribute('aria-label', label);
    return h('div', { class: 'setting' }, h('label', null, label), control);
  };
  const sw = (key: keyof Settings) => {
    const b = h('button', { class: 'switch' + (s[key] ? ' on' : ''), role: 'switch', 'aria-checked': String(!!s[key]), 'aria-label': key });
    b.addEventListener('click', () => {
      const v = !settings()[key];
      updateSettings({ [key]: v } as Partial<Settings>);
      b.classList.toggle('on', v);
      b.setAttribute('aria-checked', String(v));
      audio.play('ui');
    });
    return b;
  };
  const slider = (key: 'musicVolume' | 'sfxVolume' | 'snapStrength', min: number, max: number, step: number) => {
    const i = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(s[key]) }) as HTMLInputElement;
    i.addEventListener('input', () => updateSettings({ [key]: Number(i.value) } as Partial<Settings>));
    if (key === 'sfxVolume') i.addEventListener('change', () => audio.play('snap'));
    return i;
  };
  const select = <T extends string>(key: keyof Settings, opts: [T, string][], after?: () => void) => {
    const el = h('select') as HTMLSelectElement;
    for (const [v, l] of opts) el.appendChild(h('option', { value: v }, l));
    el.value = String(s[key]);
    el.addEventListener('change', () => {
      updateSettings({ [key]: el.value } as Partial<Settings>);
      after?.();
    });
    return el;
  };
  const text = (key: 'playerName' | 'serverUrl', placeholder: string) => {
    const i = h('input', { class: 'input', value: s[key], placeholder, style: 'min-width:240px' }) as HTMLInputElement;
    i.addEventListener('change', () => updateSettings({ [key]: i.value.trim() } as Partial<Settings>));
    return i;
  };

  body.append(
    h('div', { class: 'section-title' }, t('settings.general')),
    row(t('settings.lang'), select('lang', LANGS.map((l) => [l, LANGUAGE_NAMES[l]] as [string, string]), () => app.refresh())),
    row(t('settings.name'), text('playerName', 'Puzzler')),
    platformName() === 'electron' && nativeBridge()?.setFullscreen
      ? row(t('settings.fullscreen'), (() => { const b = h('button', { class: 'switch' + (document.fullscreenElement ? ' on' : '') }); b.addEventListener('click', () => { const on = !b.classList.contains('on'); nativeBridge()!.setFullscreen!(on); b.classList.toggle('on', on); }); return b; })())
      : '',
    h('div', { class: 'section-title' }, t('settings.audio')),
    row(t('settings.music'), slider('musicVolume', 0, 1, 0.05)),
    row(t('settings.sfx'), slider('sfxVolume', 0, 1, 0.05)),
    h('div', { class: 'section-title' }, t('settings.gameplay')),
    row(t('settings.timer'), sw('showTimer')),
    row(t('settings.rotation'), sw('allowRotation')),
    row(t('settings.snap'), slider('snapStrength', 0.6, 1.6, 0.1)),
    row(t('settings.ghost'), sw('ghostImage')),
    row(t('settings.boardSnap'), sw('boardSnap')),
    row(t('settings.haptics'), sw('haptics')),
    h('div', { class: 'section-title' }, t('settings.graphics')),
    row(t('settings.quality'), select<Quality>('quality', [['auto', t('settings.q.auto')], ['medium', t('settings.q.medium')], ['high', t('settings.q.high')], ['ultra', t('settings.q.ultra')]])),
    row(t('settings.motion'), sw('reducedMotion')),
    h('div', { class: 'section-title' }, t('settings.online')),
    row(t('settings.server'), text('serverUrl', 'wss://puzzlara.example.com')),
    h('div', { class: 'section-title' }, t('settings.shortcuts')),
    h('div', { class: 'muted small' }, t('settings.shortcutsText')),
    h('div', { class: 'section-title' }, t('settings.data')),
    row(t('settings.reset'), h('button', { class: 'btn ghost', onclick: async () => {
      if (!(await confirmDialog(t('settings.resetConfirm'), t('common.yes'), t('common.no')))) return;
      resetProfile();
      for (const k of store.keys('save.')) store.remove(k);
      store.remove('gallery');
      store.remove('lastConfig');
      toast('✓');
      app.go({ name: 'menu' });
    } }, '⟲ ', t('settings.reset'))),
    h('div', { class: 'section-title' }, t('settings.about')),
    h('div', { class: 'muted small' }, `Puzzlara – Jigsaw Worlds · v${__APP_VERSION__} · ${platformName()}`),
    h('div', { class: 'muted small' }, t('settings.credits')),
    h('div', { class: 'row wrap' },
      h('button', { class: 'btn', onclick: () => showPrivacy() }, '🔒 ', t('settings.privacy')),
      h('button', { class: 'btn', onclick: () => void showLicenses() }, '📄 ', t('settings.licenses'))),
  );
  return { el: pageScreen(t('settings.title'), body, { narrow: true }) };
}

/** Full privacy policy hosted for the stores (set VITE_PRIVACY_URL at build time); see docs/PRIVACY.md. */
const PRIVACY_URL: string = import.meta.env.VITE_PRIVACY_URL ?? '';

function showPrivacy(): void {
  let m: ModalHandle;
  m = modal(h('div', { class: 'col' },
    h('h2', null, '🔒 ', t('settings.privacy')),
    h('p', null, t('settings.privacyText')),
    h('div', { class: 'row wrap' },
      PRIVACY_URL ? h('a', { class: 'btn', href: PRIVACY_URL, target: '_blank', rel: 'noopener' }, t('settings.privacyFull'), ' ↗') : null,
      h('button', { class: 'btn primary', onclick: () => m.close() }, t('common.close')))));
}

async function showLicenses(): Promise<void> {
  let text = '';
  try {
    text = await (await fetch('licenses.txt')).text();
  } catch {
    text = 'licenses.txt not found';
  }
  let m: ModalHandle;
  m = modal(h('div', { class: 'col' },
    h('h2', null, '📄 ', t('settings.licenses')),
    h('pre', { class: 'licenses', tabindex: '0' }, text),
    h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => m.close() }, t('common.close')))), { className: 'wide' });
}

