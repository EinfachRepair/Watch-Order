import { h } from '../dom';
import { app, type Screen, pieceIcon } from '../app';
import { t, lang } from '../../core/i18n';
import { store } from '../../core/storage';
import { getProfile, playerLevel, xpForLevel, dateKey, currentStreak } from '../../core/profile';
import { dailyConfig, isWeekend, weekKey, msUntilWeekend } from '../../core/challenges';
import { levelConfig, puzzleImageDim, type PuzzleConfig } from '../../core/config';
import { settings } from '../../core/settings';
import { thumbnail, prefetchPuzzleImage, loadTableTexture } from '../../render/images';
import { platformName, quitApp } from '../../platform/platform';
import { audio } from '../../audio/audio';
import { playerName } from '../../net/multiplayer';
import { BASE_LEVELS } from '../../core/levels';

/** Background picture: today's daily motif, softly animated (Ken Burns). */
export function artBackground(): HTMLElement {
  const wrap = h('div', { class: 'page-bg' });
  const art = h('div', { class: 'bg-art' });
  wrap.append(art, h('div', { class: 'bg-shade' }));
  const cfg = dailyConfig();
  const w = Math.min(1600, Math.round(Math.max(window.innerWidth, 800) * 0.75));
  void thumbnail(cfg.source, w).then((url) => {
    art.style.backgroundImage = `url(${url})`;
    art.classList.add('show');
  });
  return wrap;
}

export function menuScreen(): Screen {
  const p = getProfile();
  const lvl = playerLevel();
  const cur = xpForLevel(lvl);
  const next = xpForLevel(lvl + 1);
  const name = settings().playerName.trim() || playerName().split('-')[0];

  const last = store.get<PuzzleConfig | null>('lastConfig', null);
  const canContinue = !!(last && p.lastPuzzle === last.id && store.get('save.' + last.id, null));
  const nextLevel = Math.min(p.maxUnlocked, BASE_LEVELS);

  const tile = (icon: string, title: string, sub: string, go: () => void, badge?: string) => {
    const el = h('button', { class: 'tile', onclick: () => { audio.play('ui'); go(); } }, h('span', { class: 'ti' }, icon), h('div', null, h('div', { class: 'tt' }, title), h('div', { class: 'ts' }, sub)), badge ? h('span', { class: 'badge' }, badge) : null);
    return el;
  };

  const today = dateKey();
  const dailyDone = !!p.daily[today];
  const wk = weekKey();
  const weekendStages = p.weekend[wk]?.length ?? 0;

  const playBtn = h('button', { class: 'btn primary big', onclick: () => app.go({ name: 'puzzle', config: levelConfig(nextLevel, false, settings().allowRotation) }) }, '▶ ', `${t('common.play')} · ${t('common.level')} ${nextLevel}`);

  const el = h(
    'div',
    { class: 'screen' },
    artBackground(),
    h(
      'div',
      { class: 'menu' },
      h(
        'div',
        null,
        h('div', { class: 'logo' }, 'Puzzlara', pieceIcon()),
        h('div', { class: 'logo-sub' }, t('app.tagline')),
        h(
          'div',
          { class: 'profile-card panel' },
          h('div', { class: 'avatar' }, name.slice(0, 1).toUpperCase()),
          h(
            'div',
            { class: 'grow' },
            h('div', { class: 'row between' }, h('strong', null, name), h('span', { class: 'chip' }, '🪙 ', String(p.coins))),
            h('div', { class: 'small muted' }, t('profile.level', { n: lvl }), ` · ${p.xp - cur}/${next - cur} ${t('common.xp')}`),
            h('div', { class: 'xpbar' }, h('div', { style: `width:${Math.round(((p.xp - cur) / Math.max(1, next - cur)) * 100)}%` })),
          ),
        ),
      ),
      h(
        'div',
        { class: 'menu-main' },
        h(
          'div',
          { class: 'menu-play' },
          canContinue ? h('button', { class: 'btn primary big', onclick: () => app.go({ name: 'puzzle', config: last! }) }, '⏵ ', t('menu.continue')) : playBtn,
          h('button', { class: 'btn big', onclick: () => app.go({ name: 'levels' }) }, '🗺 ', t('menu.campaign')),
        ),
        canContinue ? playBtn : null,
        h(
          'div',
          { class: 'tiles' },
          tile('📅', t('menu.daily'), dailyDone ? '✓ ' + t('lb.daily') : t('daily.streak', { n: currentStreak() }), () => app.go({ name: 'challenges', tab: 'daily' }), dailyDone ? undefined : t('common.new')),
          tile('🏆', t('menu.weekend'), isWeekend() ? `${t('weekend.stage', { n: Math.min(3, weekendStages + 1) })} · ${weekendStages}/3` : `⏳ ${Math.ceil(msUntilWeekend() / 86400000)}d`, () => app.go({ name: 'challenges', tab: 'weekend' }), isWeekend() && weekendStages < 3 ? 'LIVE' : undefined),
          tile('🤖', t('menu.duel'), t('duel.record', { w: p.duel.wins.easy + p.duel.wins.normal + p.duel.wins.hard, l: p.duel.losses }), () => app.go({ name: 'duel' })),
          tile('👥', t('menu.multiplayer'), t('mp.coop').split('–')[0] + ' · ' + t('mp.race').split('–')[0], () => app.go({ name: 'mp' })),
          tile('🖼', t('menu.free'), t('free.own') + ' · ' + t('menu.relaxed'), () => app.go({ name: 'free' })),
          tile('🎨', t('menu.gallery'), `${store.get<unknown[]>('gallery', []).length}`, () => app.go({ name: 'gallery' })),
          tile('🏅', t('menu.achievements'), `${Object.keys(p.achievements).length}`, () => app.go({ name: 'achievements' })),
          tile('📊', t('menu.leaderboards'), t('lb.levels'), () => app.go({ name: 'leaderboards' })),
        ),
        h(
          'div',
          { class: 'menu-foot' },
          h('button', { class: 'btn ghost', onclick: () => app.go({ name: 'tables' }) }, '🪵 ', t('menu.tables')),
          h('button', { class: 'btn ghost', onclick: () => app.go({ name: 'settings' }) }, '⚙ ', t('menu.settings')),
          platformName() === 'electron' ? h('button', { class: 'btn ghost', onclick: () => quitApp() }, '⏻ ', t('menu.quit')) : null,
        ),
      ),
    ),
  );
  void lang;
  // while the player looks at the menu, paint the picture behind the main button (continue or play)
  const pre = canContinue ? last! : levelConfig(nextLevel, false, settings().allowRotation);
  const preTimer = window.setTimeout(() => {
    void loadTableTexture(pre.table ?? settings().table).catch(() => {});
    prefetchPuzzleImage(pre.source, puzzleImageDim(pre));
  }, 1200);
  return { el, destroy: () => clearTimeout(preTimer) };
}
