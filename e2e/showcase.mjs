/** Takes in-game screenshots of selected motifs (not part of the test suite). Usage: node e2e/showcase.mjs <outDir> [photo] */
import { loadPlaywright, solveWithMouse } from './helpers.mjs';
const OUT = process.argv[2];
const PHOTO = process.argv[3];
const BASE = 'http://localhost:5199/';
const { chromium } = loadPlaywright();
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'de-DE' });
await ctx.addInitScript(() => {
  localStorage.setItem('puzzlara.settings', JSON.stringify({ musicVolume: 0, sfxVolume: 0 }));
  localStorage.setItem('puzzlara.tutorialSeen', '1');
});
const p = await ctx.newPage();
await p.goto(BASE);
await p.waitForSelector('.menu');
const ready = () => p.waitForFunction(() => window.__puzzlaraPuzzle && !document.querySelector('.loading'), null, { timeout: 60000 });
const closeTut = () => p.click('.tutorial .btn', { timeout: 1500 }).catch(() => {});
const start = async (motif, seed, level) => {
  await p.evaluate(() => (window.__puzzlaraPuzzle = null));
  await p.evaluate(([m, s, l]) => {
    const cfg = { ...window.__puzzlara.levelConfig(l, false, true), source: { kind: 'motif', motif: m, seed: s }, id: 'show-' + m };
    window.__puzzlara.app.go({ name: 'puzzle', config: cfg });
  }, [motif, seed, level]);
  await ready();
  await closeTut();
  await p.waitForTimeout(1200);
};
// free play overview with the new motifs
await p.evaluate(() => localStorage.setItem('puzzlara.ui.freeCount', '150'));
await p.evaluate(() => window.__puzzlara.app.go({ name: 'free' }));
await p.waitForTimeout(3500);
await p.screenshot({ path: `${OUT}/1-freies-puzzeln.png` });
// a puzzle right after start, then half done
await start('butterflies', 4, 120);
await p.screenshot({ path: `${OUT}/2-schmetterlinge-start.png` });
await solveWithMouse(p, { maxDrags: 70 });
await p.waitForTimeout(800);
await p.screenshot({ path: `${OUT}/3-schmetterlinge-halb.png` });
// a full solve: the clean original image appears at the end
await start('tropical-fish', 1, 25);
await solveWithMouse(p, { maxDrags: 2000 });
await p.waitForTimeout(3500);
await p.screenshot({ path: `${OUT}/4-tropenfische-fertig.png` });
await start('rolling-hills', 2, 200);
await solveWithMouse(p, { maxDrags: 110 });
await p.waitForTimeout(800);
await p.screenshot({ path: `${OUT}/5-huegel-halb.png` });
if (PHOTO) {
  await p.evaluate(() => window.__puzzlara.app.go({ name: 'free' }));
  await p.waitForTimeout(1500);
  await p.evaluate(() => (window.__puzzlaraPuzzle = null));
  await p.setInputFiles('input[type=file]', PHOTO);
  await ready();
  await closeTut();
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `${OUT}/6-eigenes-foto.png` });
}
await p.evaluate(() => window.__puzzlara.app.go({ name: 'gallery' }));
await p.waitForTimeout(2500);
await p.screenshot({ path: `${OUT}/7-galerie.png` });
await browser.close();
