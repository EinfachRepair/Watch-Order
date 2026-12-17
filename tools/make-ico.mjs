/**
 * Builds a multi-size Windows .ico (PNG-compressed entries, Vista+) from a square PNG, using the
 * pre-installed Chromium for high-quality downscaling. Usage: node tools/make-ico.mjs in.png out.ico
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error('usage: make-ico.mjs in.png out.ico');
const SIZES = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256];

const browser = await chromium.launch();
const page = await browser.newPage();
const pngs = await page.evaluate(async ({ b64, sizes }) => {
  const img = new Image();
  img.src = 'data:image/png;base64,' + b64;
  await img.decode();
  const out = [];
  for (const s of sizes) {
    // halve step by step down to the target for a clean box-filtered result
    let src = img;
    let w = img.width;
    while (w / 2 >= s) {
      const c = document.createElement('canvas');
      c.width = c.height = w / 2;
      const x = c.getContext('2d');
      x.imageSmoothingQuality = 'high';
      x.drawImage(src, 0, 0, c.width, c.height);
      src = c;
      w = c.width;
    }
    const c = document.createElement('canvas');
    c.width = c.height = s;
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(src, 0, 0, s, s);
    out.push(c.toDataURL('image/png').split(',')[1]);
  }
  return out;
}, { b64: fs.readFileSync(input).toString('base64'), sizes: SIZES });
await browser.close();

const bufs = pngs.map((b) => Buffer.from(b, 'base64'));
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2); // icon
header.writeUInt16LE(bufs.length, 4);
const dir = Buffer.alloc(16 * bufs.length);
let offset = 6 + dir.length;
bufs.forEach((b, i) => {
  const s = SIZES[i];
  const o = i * 16;
  dir.writeUInt8(s >= 256 ? 0 : s, o);
  dir.writeUInt8(s >= 256 ? 0 : s, o + 1);
  dir.writeUInt16LE(1, o + 4); // planes
  dir.writeUInt16LE(32, o + 6); // bpp
  dir.writeUInt32LE(b.length, o + 8);
  dir.writeUInt32LE(offset, o + 12);
  offset += b.length;
});
fs.writeFileSync(output, Buffer.concat([header, dir, ...bufs]));
console.log(`${output}: ${SIZES.join(', ')} px, ${offset} bytes`);
