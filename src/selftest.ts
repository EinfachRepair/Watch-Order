/**
 * Boot self-test for CI on real platform shells (Android emulator, iOS simulator). Only compiled in
 * when the web build is made with VITE_SELFTEST=1; store builds never contain it. It opens a level,
 * waits until the picture is painted and cut and the pieces lie on the table, does the same for the
 * 1000-piece maximum and measures frame times there, and prints one line
 *   [puzzlara] selftest {"ok":true,"steps":[…]}
 * that the CI scripts read from logcat / the simulator console.
 */
import { app } from './ui/app';
import { levelConfig } from './core/config';
import { platformName } from './platform/platform';

interface Step {
  name: string;
  ok: boolean;
  info?: unknown;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function runSelftest(): Promise<{ ok: boolean; steps: Step[] }> {
  const steps: Step[] = [];
  const step = (name: string, ok: boolean, info?: unknown) => steps.push({ name, ok, info });
  const errors: string[] = [];
  addEventListener('error', (e) => errors.push(String(e.message)));
  addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));
  try {
    step('platform', true, platformName());
    step('menu rendered', !!document.querySelector('.menu .logo'));
    const t0 = performance.now();
    app.go({ name: 'puzzle', config: levelConfig(150, false, true) });
    const w = window as unknown as { __puzzlaraPuzzle?: { model: { count: number; groups: Map<number, unknown> }; view: { panBy(dx: number, dy: number): void; zoomBy(f: number): void; setSingleLayer(on: boolean): void; screenToWorld(sx: number, sy: number): [number, number]; groupAt(wx: number, wy: number): { locked: boolean } | null; fitAll(animate?: boolean): void; readonly viewSize: [number, number] } } };
    const puzzle = () => w.__puzzlaraPuzzle; // a function, so TS does not narrow across awaits
    let ready = false;
    while (!ready && performance.now() - t0 < 90000) {
      await wait(250);
      ready = !!w.__puzzlaraPuzzle && !document.querySelector('.loading');
    }
    step('level 150 loaded (worker + atlas)', ready, `${Math.round(performance.now() - t0)} ms`);
    const model = w.__puzzlaraPuzzle?.model;
    step('pieces on table', !!model && model.count > 0 && model.groups.size === model.count, model?.count);
    const cv = document.querySelector('.puzzle canvas, canvas') as HTMLCanvasElement | null;
    step('table canvas', !!cv && cv.width > 0 && cv.height > 0, cv ? `${cv.width}x${cv.height}` : null);
    // the biggest puzzle: 1000 pieces (level 900) – the limit phones must handle
    const t1 = performance.now();
    app.go({ name: 'puzzle', config: levelConfig(900, false, true) });
    w.__puzzlaraPuzzle = undefined;
    ready = false;
    while (!ready && performance.now() - t1 < 180000) {
      await wait(250);
      const cur = puzzle();
      ready = !!cur && cur.model.count === 1000 && !document.querySelector('.loading');
    }
    step('level 900 loaded (1000 pieces)', ready, `${Math.round(performance.now() - t1)} ms`);
    // frame times while panning and zooming over the full table, for both ways of compositing the
    // table (A/B on the same device in the same run)
    const measure = () =>
      new Promise<number[]>((res) => {
        const frames: number[] = [];
        let last = performance.now();
        const tick = (now: number) => {
          frames.push(now - last);
          last = now;
          // pan back and forth and breathe the zoom so every frame moves the camera
          puzzle()?.view.panBy(Math.sin(frames.length / 10) * 12, 0);
          puzzle()?.view.zoomBy(frames.length % 20 < 10 ? 1.01 : 1 / 1.01);
          if (frames.length < 120) requestAnimationFrame(tick);
          else res(frames);
        };
        requestAnimationFrame(tick);
      });
    const pct = (frames: number[]): [number, number] => {
      const f = [...frames].sort((a, b) => a - b);
      return [f[Math.floor(f.length * 0.5)], f[Math.floor(f.length * 0.95)]];
    };
    const fmt = ([a, b]: [number, number]) => `${a.toFixed(1)} / ${b.toFixed(1)} ms`;
    const mode = async (single: boolean) => {
      puzzle()?.view.setSingleLayer(single);
      await wait(300);
      return measure();
    };
    // dragging a piece with the camera still – the most common thing a player does, and where
    // keeping the table pattern out of the per-frame drawing should pay off
    let dragNote = '';
    const measureDrag = () =>
      new Promise<number[]>((res) => {
        const pz = puzzle();
        const canvas = document.querySelector<HTMLCanvasElement>('.table-canvas:not(.table-bg)');
        if (!pz || !canvas) {
          dragNote = !pz ? 'no puzzle' : 'no canvas';
          return res([]);
        }
        // start from the whole table in view; dragging near the edge scrolls the table, so the
        // pointer circles around the middle of the screen
        pz.view.fitAll(false);
        const [vw, vh] = pz.view.viewSize;
        let at: [number, number] | null = null;
        for (let i = 1; i < 12 && !at; i++) {
          for (let j = 1; j < 12 && !at; j++) {
            const sx = (vw * i) / 12;
            const sy = (vh * j) / 12;
            const g = pz.view.groupAt(...pz.view.screenToWorld(sx, sy));
            if (g && !g.locked) at = [sx, sy];
          }
        }
        if (!at) {
          dragNote = 'no movable piece in view';
          return res([]);
        }
        const r = canvas.getBoundingClientRect();
        const ev = (type: string, x: number, y: number) =>
          new PointerEvent(type, { pointerId: 41, clientX: r.left + x, clientY: r.top + y, button: 0, buttons: type === 'pointerup' ? 0 : 1, pointerType: 'mouse', bubbles: true });
        canvas.dispatchEvent(ev('pointerdown', at[0], at[1]));
        const frames: number[] = [];
        let last = performance.now();
        const rad = Math.min(vw, vh) * 0.2;
        const tick = (now: number) => {
          frames.push(now - last);
          last = now;
          const a = frames.length / 12;
          window.dispatchEvent(ev('pointermove', vw / 2 + Math.sin(a) * rad, vh / 2 + Math.cos(a) * rad));
          if (frames.length < 120) requestAnimationFrame(tick);
          else {
            window.dispatchEvent(ev('pointerup', at![0], at![1]));
            res(frames);
          }
        };
        requestAnimationFrame(tick);
      });
    const dragMode = async (single: boolean) => {
      puzzle()?.view.setSingleLayer(single);
      await wait(300);
      return measureDrag();
    };
    // the first pass warms up caches, mipmaps and the JIT and is discarded (CI runs showed it
    // inflating p95 several times over); variants are measured A-B-B-A so neither profits from
    // running later
    await measure();
    const dSplit = await dragMode(false);
    const dSingle = await dragMode(true);
    dSingle.push(...(await dragMode(true)));
    dSplit.push(...(await dragMode(false)));
    if (dSplit.length && dSingle.length) {
      step('drag frame time 1000 pieces (p50/p95)', true, fmt(pct(dSplit)));
      step('drag frame time, single canvas (p50/p95)', true, fmt(pct(dSingle)));
    } else step('drag measurement', false, `${dragNote} (${dSplit.length}/${dSingle.length} frames)`);
    const split = await mode(false);
    const single = await mode(true);
    single.push(...(await mode(true)));
    split.push(...(await mode(false)));
    step('frame time 1000 pieces (p50/p95)', pct(split)[1] < 200, fmt(pct(split)));
    step('frame time, single canvas (p50/p95)', true, fmt(pct(single)));
    const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    if (mem) step('JS heap', true, `${Math.round(mem.usedJSHeapSize / 1048576)} MB`);
    step('no script errors', errors.length === 0, errors.slice(0, 3));
  } catch (e) {
    step('exception', false, String(e));
  }
  const report = { ok: steps.every((s) => s.ok), steps };
  console.info('[puzzlara] selftest ' + JSON.stringify(report));
  return report;
}
