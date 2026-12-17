/** Screen router and shared UI pieces. */
import { h, clear } from './dom';
import { t } from '../core/i18n';
import { audio } from '../audio/audio';
import { moodForCategory } from '../audio/music';
import { MOTIF_BY_ID } from '../art/catalog';
import { settings, onSettings } from '../core/settings';
import type { PuzzleConfig } from '../core/config';

export interface Screen {
  el: HTMLElement;
  destroy?(): void;
  onKey?(e: KeyboardEvent): boolean | void;
}

export type Route =
  | { name: 'menu' }
  | { name: 'levels'; chapter?: number }
  | { name: 'puzzle'; config: PuzzleConfig }
  | { name: 'duel' }
  | { name: 'challenges'; tab?: 'daily' | 'weekend' }
  | { name: 'free' }
  | { name: 'mp' }
  | { name: 'gallery' }
  | { name: 'achievements' }
  | { name: 'leaderboards' }
  | { name: 'tables' }
  | { name: 'settings' };

type ScreenFactory = (r: Route) => Screen;

class App {
  root!: HTMLElement;
  private current: Screen | null = null;
  private factories = new Map<string, ScreenFactory>();
  route: Route = { name: 'menu' };

  init(root: HTMLElement): void {
    this.root = root;
    document.addEventListener('keydown', (e) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      // Space/Enter on a focused button presses the button instead of triggering a game shortcut
      if ((e.key === ' ' || e.key === 'Enter') && (tag === 'BUTTON' || (e.target as HTMLElement)?.getAttribute?.('role') === 'button')) return;
      if (document.querySelector('.modal-back')) return;
      const handled = this.current?.onKey?.(e);
      if (handled) e.preventDefault();
      else if (e.key === 'Escape' && this.route.name !== 'menu' && this.route.name !== 'puzzle') this.go({ name: 'menu' });
    });
    const unlock = () => {
      audio.unlock();
      audio.setVolumes(settings().sfxVolume, settings().musicVolume);
      audio.startMusic();
    };
    window.addEventListener('pointerdown', unlock, { once: false, passive: true });
    window.addEventListener('keydown', unlock, { once: false });
    onSettings((s) => {
      audio.setVolumes(s.sfxVolume, s.musicVolume);
      document.documentElement.classList.toggle('reduced-motion', s.reducedMotion);
      document.documentElement.lang = s.lang;
    });
    document.documentElement.classList.toggle('reduced-motion', settings().reducedMotion);
    document.documentElement.lang = settings().lang;
  }

  register(name: Route['name'], f: ScreenFactory): void {
    this.factories.set(name, f);
  }

  go(route: Route): void {
    const f = this.factories.get(route.name);
    if (!f) throw new Error('unknown screen ' + route.name);
    this.current?.destroy?.();
    clear(this.root);
    this.route = route;
    // the music mood follows the picture being puzzled; every other screen uses the calm theme
    if (route.name === 'puzzle') {
      const src = route.config.source;
      audio.setMood(moodForCategory(src.kind === 'motif' ? MOTIF_BY_ID[src.motif]?.category : undefined));
    } else if (route.name !== 'settings') audio.setMood('calm');
    this.current = f(route);
    this.root.appendChild(this.current.el);
  }

  refresh(): void {
    this.go(this.route);
  }
}

export const app = new App();

export function topbar(title: string, back: () => void = () => app.go({ name: 'menu' }), ...right: (HTMLElement | null)[]): HTMLElement {
  return h(
    'div',
    { class: 'topbar' },
    h('button', { class: 'btn icon', 'aria-label': t('common.back'), onclick: () => { audio.play('ui'); back(); } }, '←'),
    h('h2', { class: 'grow' }, title),
    ...right,
  );
}

export function pageScreen(title: string, body: HTMLElement, opts: { back?: () => void; right?: HTMLElement[]; narrow?: boolean } = {}): HTMLElement {
  return h(
    'div',
    { class: 'screen' },
    h('div', { class: 'page-bg' }),
    topbar(title, opts.back, ...(opts.right ?? [])),
    h('div', { class: 'content' + (opts.narrow ? ' narrow' : ''), tabindex: '0' }, body),
  );
}

/** Small SVG jigsaw piece used as logo mark / spinner. */
export function pieceIcon(cls = 'logo-piece', color = 'url(#pg)'): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('class', cls);
  svg.innerHTML = `<defs><linearGradient id="pg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd38a"/><stop offset="1" stop-color="#ff7a59"/></linearGradient></defs>
  <path fill="${color}" d="M20 30h14c-6-14 4-22 12-22s18 8 12 22h22v22c14-6 22 4 22 12s-8 18-22 12v24H58c6 14-4 20-12 20s-18-6-12-20H20V74C6 80-2 72-2 64s8-18 22-12z" transform="translate(4 -2) scale(.92)"/>`;
  return svg;
}
