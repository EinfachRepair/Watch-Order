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
    const w = window as unknown as { __puzzlaraPuzzle?: { model: { count: number; groups: Map<number, unknown> }; view: { panBy(dx: number, dy: number): void; zoomBy(f: number): void; setSingleLayer(on: boolean): void } } };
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
    // the first pass warms up caches, mipmaps and the JIT and is discarded; the two variants are
    // then measured in A-B-B-A order so neither profits from running later (CI runs showed
    // whichever went first coming out worse)
    await measure();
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
