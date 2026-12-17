#!/usr/bin/env node
/** Copies the web build (dist/) into a platform shell folder, e.g. `node tools/copy-web.mjs app`. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const target = path.resolve(process.cwd(), process.argv[2] ?? 'app');
if (!fs.existsSync(path.join(dist, 'index.html'))) {
  console.error('dist/ not found – run `npm run build` in the project root first.');
  process.exit(1);
}
fs.rmSync(target, { recursive: true, force: true });
fs.cpSync(dist, target, { recursive: true });
console.log(`copied ${dist} -> ${target}`);
