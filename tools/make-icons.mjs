#!/usr/bin/env node
/** Renders public/icon.svg into the PNG icons the desktop and mobile shells need (uses Playwright). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPlaywright } from '../e2e/helpers.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const svg = fs.readFileSync(path.join(root, 'public', 'icon.svg'), 'utf8');
const targets = [
  ['platforms/desktop/build/icon.png', 1024],
  ['platforms/mobile/resources/icon.png', 1024],
  ['public/icon-512.png', 512],
  ['public/icon-192.png', 192],
];
const { chromium } = loadPlaywright();
const b = await chromium.launch();
const p = await b.newPage();
for (const [file, size] of targets) {
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  await p.screenshot({ path: path.join(root, file), omitBackground: true });
  console.log('wrote', file);
}
await b.close();
