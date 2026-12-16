// Usage: node e2e/preview.mjs out.png "ids" "seeds" [renderWidth] [displayWidth]
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }
const { chromium } = pw;
import { createServer } from 'vite';
const [out, ids = '', seeds = '1', w = '600', dw = '400'] = process.argv.slice(2);
const server = await createServer({ server: { port: 5199 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1640, height: 900 } });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()));
await page.goto(`http://localhost:5199/art-preview.html?ids=${ids}&seeds=${seeds}&w=${w}&dw=${dw}`);
await page.waitForFunction(() => window.__done, null, { timeout: 120000 });
console.log(await page.evaluate(() => window.__done));
await page.screenshot({ path: out, fullPage: true });
await browser.close();
await server.close();
