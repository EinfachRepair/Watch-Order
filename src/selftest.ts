/**
 * Boot self-test for CI on real platform shells (Android emulator, iOS simulator). Only compiled in
 * when the web build is made with VITE_SELFTEST=1; store builds never contain it. It opens a level,
 * waits until the picture is painted and cut and the pieces lie on the table, and prints one line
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
    const w = window as unknown as { __puzzlaraPuzzle?: { model: { count: number; groups: Map<number, unknown> } } };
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
    step('no script errors', errors.length === 0, errors.slice(0, 3));
  } catch (e) {
    step('exception', false, String(e));
  }
  const report = { ok: steps.every((s) => s.ok), steps };
  console.info('[puzzlara] selftest ' + JSON.stringify(report));
  return report;
}
