/** Shared helpers for the browser end-to-end tests (Playwright). */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

export function loadPlaywright() {
  for (const p of ['playwright', '/opt/node-tools/node_modules/playwright']) {
    try {
      return require(p);
    } catch {
      /* try next */
    }
  }
  throw new Error('Playwright not found – install it with `npm i -D playwright`');
}

/** Solve the puzzle that is currently on screen with real mouse drags. Returns the number of drags. */
export async function solveWithMouse(page, { maxDrags = 4000, stepDelay = 0 } = {}) {
  let drags = 0;
  for (let guard = 0; guard < maxDrags; guard++) {
    const job = await page.evaluate(() => {
      const P = window.__puzzlaraPuzzle;
      if (!P) return { wait: true };
      const { model, view } = P;
      if (model.isComplete()) return { done: true };
      const rect = view.canvas.getBoundingClientRect();
      const inView = (x, y) => x > 20 && y > 20 && x < rect.width - 20 && y < rect.height - 20 && document.elementFromPoint(rect.left + x, rect.top + y) === view.canvas;
      // drags continue over overlays (window listeners), so the target only has to be on screen
      const targetFree = (x, y) => x > 0 && y > 0 && x < rect.width && y < rect.height;
      // candidate: a free group whose first piece is visible and on top
      const groups = [...model.groups.values()].filter((g) => !g.locked && g.box < 0).sort((a, b) => b.z - a.z);
      for (const g of groups) {
        for (const p of g.pieces) {
          const [wx, wy] = model.pieceWorldCenter(p);
          const top = view.groupAt(wx, wy);
          if (!top || top.id !== g.id) continue;
          const [sx, sy] = view.worldToScreen(wx, wy);
          if (!inView(sx, sy)) continue;
          if (g.rot !== 0) return { rotate: true, x: rect.left + sx, y: rect.top + sy };
          const [lx, ly] = model.pieceCenterLocal(p);
          const [tx, ty] = view.worldToScreen(model.boardX + lx, model.boardY + ly);
          if (!targetFree(tx, ty)) continue;
          return { x: rect.left + sx, y: rect.top + sy, tx: rect.left + tx, ty: rect.top + ty };
        }
      }
      // nothing reachable: show the whole table, then zoom so the board fills the free area
      if (!window.__e2eRefit) {
        window.__e2eRefit = 1;
        view.fitAll(false);
      } else {
        window.__e2eRefit = 0;
        view.fitBoard(false);
      }
      return { refit: true };
    });
    if (job.done) return drags;
    if (job.wait || job.refit) {
      await page.waitForTimeout(150);
      continue;
    }
    if (job.rotate) {
      await page.mouse.click(job.x, job.y);
      await page.waitForTimeout(120);
      continue;
    }
    await page.mouse.move(job.x, job.y);
    await page.mouse.down();
    const steps = 6;
    for (let i = 1; i <= steps; i++) await page.mouse.move(job.x + ((job.tx - job.x) * i) / steps, job.y + ((job.ty - job.y) * i) / steps);
    await page.mouse.up();
    drags++;
    if (stepDelay) await page.waitForTimeout(stepDelay);
  }
  throw new Error('puzzle not solved after ' + maxDrags + ' drags');
}
