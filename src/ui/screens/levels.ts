import { h, clear, stars as starsEl } from '../dom';
import { app, type Screen, topbar } from '../app';
import { t, lang, fmtTime } from '../../core/i18n';
import { getProfile } from '../../core/profile';
import { getLevel, BASE_LEVELS, LEVELS_PER_TIER, DIFFICULTIES } from '../../core/levels';
import { levelConfig } from '../../core/config';
import { settings } from '../../core/settings';
import { store } from '../../core/storage';
import { thumbnail } from '../../render/images';
import { MOTIF_BY_ID } from '../../art/catalog';
import { audio } from '../../audio/audio';

/** Campaign: 100 chapters à 10 levels (and beyond – levels are generated for any number). */
export function levelsScreen(chapterArg?: number): Screen {
  const p = getProfile();
  const total = Math.max(BASE_LEVELS, Math.ceil((p.maxUnlocked + LEVELS_PER_TIER) / LEVELS_PER_TIER) * LEVELS_PER_TIER);
  const chapters = total / LEVELS_PER_TIER;
  const currentChapter = Math.floor((p.maxUnlocked - 1) / LEVELS_PER_TIER);
  let chapter = chapterArg ?? store.get<number>('ui.chapter', currentChapter);
  chapter = Math.max(0, Math.min(chapters - 1, chapter));
  let relaxed = store.get<boolean>('ui.relaxed', false);

  const list = h('div', { class: 'chapters panel' });
  const main = h('div', { class: 'levels-main panel' });
  let alive = true;

  function diffOf(tier: number) {
    let d = DIFFICULTIES[0];
    for (const x of DIFFICULTIES) if (tier >= x.fromTier) d = x;
    return d;
  }

  function renderList(): void {
    clear(list);
    for (let c = 0; c < chapters; c++) {
      const first = c * LEVELS_PER_TIER + 1;
      const locked = first > p.maxUnlocked;
      let st = 0;
      for (let l = first; l < first + LEVELS_PER_TIER; l++) st += p.levels[l]?.stars ?? 0;
      const spec = getLevel(first);
      const row = h(
        'div',
        { class: 'chapter' + (c === chapter ? ' sel' : '') + (locked ? ' lock' : ''), role: 'button', tabindex: '0' },
        h('div', null, h('div', { class: 'cn' }, (locked ? '🔒 ' : '') + t('levels.chapter', { n: c + 1 })), h('div', { class: 'cs' }, `${t('levels.range', { a: first, b: first + LEVELS_PER_TIER - 1 })} · ${spec.pieces} ${t('common.pieces')}`)),
        h('div', { class: 'cs' }, `★ ${st}/${LEVELS_PER_TIER * 3}`),
      );
      row.addEventListener('click', () => {
        audio.play('ui');
        chapter = c;
        store.set('ui.chapter', c);
        renderList();
        renderMain();
      });
      list.appendChild(row);
      if (c === chapter) requestAnimationFrame(() => row.scrollIntoView({ block: 'nearest' }));
    }
  }

  function renderMain(): void {
    clear(main);
    const first = chapter * LEVELS_PER_TIER + 1;
    const spec0 = getLevel(first);
    const d = diffOf(spec0.tier);
    const seg = h('div', { class: 'seg', role: 'tablist' });
    for (const [val, label] of [[false, t('levels.classic')], [true, t('levels.relaxedMode')]] as [boolean, string][]) {
      const b = h('button', { class: relaxed === val ? 'on' : '', role: 'tab', 'aria-selected': String(relaxed === val) }, label);
      b.addEventListener('click', () => {
        relaxed = val;
        store.set('ui.relaxed', relaxed);
        renderMain();
      });
      seg.appendChild(b);
    }
    main.appendChild(
      h(
        'div',
        { class: 'row between wrap' },
        h('div', null, h('h2', { style: 'margin:0' }, t('levels.chapter', { n: chapter + 1 })), h('div', { class: 'row small muted' }, h('span', { class: 'diff-tag', style: `background:${d.color}` }, d[lang()]), `${spec0.cols}×${spec0.rows} = ${spec0.pieces} ${t('common.pieces')}`, spec0.rotation ? ` · ↻ ${t('common.rotation')}` : '')),
        h('div', { class: 'row wrap' }, seg, h('button', { class: 'btn', onclick: () => { chapter = currentChapter; renderList(); renderMain(); } }, '⌖ ', t('levels.jump'))),
      ),
    );
    const grid = h('div', { class: 'level-grid' });
    for (let l = first; l < first + LEVELS_PER_TIER; l++) {
      const spec = getLevel(l);
      const rec = p.levels[l];
      const locked = l > p.maxUnlocked;
      const thumb = h('div', { class: 'thumb' }, h('div', { class: 'lnum' }, String(l)));
      const card = h(
        'div',
        { class: 'level-card' + (locked ? ' locked' : '') + (l === p.maxUnlocked ? ' current' : ''), role: 'button', tabindex: locked ? '-1' : '0', 'aria-label': `${t('common.level')} ${l}` },
        thumb,
        locked ? h('div', { class: 'lock' }, '🔒') : null,
        h('div', { class: 'linfo' }, h('span', null, `${spec.pieces} ${t('common.pieces')}`), rec ? starsEl(rec.stars) : h('span', null, MOTIF_BY_ID[spec.motif]?.name[lang()] ?? '')),
      );
      if (rec) card.title = `${t('common.best')}: ${fmtTime(rec.best)}`;
      const start = () => {
        if (locked) return;
        audio.play('ui');
        app.go({ name: 'puzzle', config: levelConfig(l, relaxed, settings().allowRotation) });
      };
      card.addEventListener('click', start);
      card.addEventListener('keydown', (e) => e.key === 'Enter' && start());
      grid.appendChild(card);
      void thumbnail({ kind: 'motif', motif: spec.motif, seed: spec.seed }, 300).then((url) => {
        if (alive && url) thumb.style.backgroundImage = `url(${url})`;
      });
    }
    main.appendChild(grid);
  }

  renderList();
  renderMain();
  const el = h('div', { class: 'screen' }, h('div', { class: 'page-bg' }), topbar(t('levels.title'), undefined, h('span', { class: 'chip' }, `★ ${Object.values(p.levels).reduce((a, b) => a + b.stars, 0)}`)), h('div', { class: 'ls-wrap' }, list, main));
  return {
    el,
    destroy() {
      alive = false;
    },
  };
}
