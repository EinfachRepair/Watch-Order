/** Tiny DOM helpers – no framework needed. */
type Child = Node | string | number | null | undefined | false | Child[];
type Attrs = Record<string, unknown> & { class?: string; style?: string; onclick?: (e: MouseEvent) => void };

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs | null = null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
      else if (k === 'class') el.className = String(v);
      else if (k === 'style') el.setAttribute('style', String(v));
      else if (k in el && typeof v !== 'string') (el as unknown as Record<string, unknown>)[k] = v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  append(el, children);
  return el;
}

function append(el: HTMLElement, children: Child[]): void {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  }
}

export function clear(el: HTMLElement): void {
  while (el.firstChild) el.removeChild(el.firstChild);
}

let toastHost: HTMLElement | null = null;
export function toast(msg: string, icon = '✨', ms = 2600): void {
  if (!toastHost) {
    toastHost = h('div', { class: 'toasts', 'aria-live': 'polite' });
    document.body.appendChild(toastHost);
  }
  const t = h('div', { class: 'toast' }, h('span', { class: 'toast-icon' }, icon), h('span', null, msg));
  toastHost.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => {
    t.classList.remove('show');
    setTimeout(() => t.remove(), 400);
  }, ms);
}

export interface ModalHandle {
  el: HTMLElement;
  close(): void;
}

let dialogSeq = 0;

export function modal(content: HTMLElement, opts: { dismissable?: boolean; className?: string; onClose?: () => void } = {}): ModalHandle {
  const back = h('div', { class: 'modal-back' });
  const box = h('div', { class: 'modal ' + (opts.className ?? ''), role: 'dialog', 'aria-modal': 'true', tabindex: '-1' }, content);
  const heading = box.querySelector('h1, h2, h3');
  if (heading) {
    heading.id ||= `dlg-${++dialogSeq}`;
    box.setAttribute('aria-labelledby', heading.id);
  }
  back.appendChild(box);
  document.body.appendChild(back);
  const opener = document.activeElement as HTMLElement | null;
  const focusables = () => [...box.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((el) => !(el as HTMLButtonElement).disabled && el.offsetParent !== null);
  requestAnimationFrame(() => {
    back.classList.add('show');
    // focus the main action (or the first control) so keyboard users can act right away
    const f = focusables();
    (box.querySelector<HTMLElement>('.btn.primary') ?? f[0] ?? box).focus({ preventScroll: true });
  });
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    back.classList.remove('show');
    setTimeout(() => back.remove(), 250);
    document.removeEventListener('keydown', onKey);
    if (opener?.isConnected && !document.querySelectorAll('.modal-back.show').length) opener.focus({ preventScroll: true });
    opts.onClose?.();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && opts.dismissable !== false) close();
    else if (e.key === 'Tab') {
      // keep focus inside the dialog
      const f = focusables();
      if (!f.length) return e.preventDefault();
      const i = f.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (i === -1 || i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
    }
  };
  document.addEventListener('keydown', onKey);
  if (opts.dismissable !== false) back.addEventListener('pointerdown', (e) => e.target === back && close());
  return { el: box, close };
}

export function confirmDialog(text: string, yes: string, no: string): Promise<boolean> {
  return new Promise((resolve) => {
    let m: ModalHandle;
    const body = h('div', { class: 'confirm' }, h('p', null, text), h('div', { class: 'row end' },
      h('button', { class: 'btn ghost', onclick: () => { m.close(); resolve(false); } }, no),
      h('button', { class: 'btn primary', onclick: () => { m.close(); resolve(true); } }, yes)));
    m = modal(body, { onClose: () => resolve(false) });
  });
}

export function stars(n: number, max = 3): HTMLElement {
  const s = h('span', { class: 'stars', 'aria-label': `${n}/${max}` });
  for (let i = 0; i < max; i++) s.appendChild(h('span', { class: i < n ? 'star on' : 'star' }, '★'));
  return s;
}
