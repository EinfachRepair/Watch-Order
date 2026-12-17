#!/usr/bin/env node
/**
 * Release gate for legally usable assets.
 *  1. Every media file shipped in public/ or src/ must belong to a content pack with complete licence
 *     data, or be listed in ASSETS.md with its licence.
 *  2. Pack metadata is validated (allowed licence, author, source, HD resolution, contract reference).
 *  3. Source and pack texts are scanned for well-known third-party brands that require a licence.
 * Exit code 1 if anything is wrong.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MEDIA = /\.(png|jpe?g|webp|gif|avif|bmp|tiff?|mp3|ogg|wav|flac|m4a|aac|ttf|otf|woff2?|mp4|webm)$/i;
const ALLOWED = ['CC0-1.0', 'Unlicense', 'CC-BY-4.0', 'CC-BY-SA-4.0', 'LicenseRef-OwnWork', 'LicenseRef-Contract'];
const BRANDS = ['marvel', 'disney', 'pixar', 'pok[eé]mon', 'nintendo', 'star wars', 'lucasfilm', 'dc comics', 'harry potter', 'warner bros', 'mickey mouse', 'hello kitty', 'lego'];
const errors = [];
const warnings = [];

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}
const rel = (p) => path.relative(root, p).split(path.sep).join('/');

// --- ASSETS.md allow-list: lines like "| path/to/file | licence | author | source |"
const listed = new Map();
const assetsMd = path.join(root, 'ASSETS.md');
if (fs.existsSync(assetsMd)) {
  for (const line of fs.readFileSync(assetsMd, 'utf8').split('\n')) {
    const cells = line.split('|').map((c) => c.trim());
    if (cells.length >= 5 && MEDIA.test(cells[1])) listed.set(cells[1], { license: cells[2], author: cells[3], source: cells[4] });
  }
}
for (const [file, meta] of listed) {
  if (!ALLOWED.includes(meta.license)) errors.push(`ASSETS.md: ${file} has licence "${meta.license}" (allowed: ${ALLOWED.join(', ')})`);
  if (!meta.author || !meta.source) errors.push(`ASSETS.md: ${file} needs author and source`);
}

// --- content packs
const packFiles = new Set();
const packsDir = path.join(root, 'public', 'packs');
const index = fs.existsSync(path.join(packsDir, 'index.json')) ? JSON.parse(fs.readFileSync(path.join(packsDir, 'index.json'), 'utf8')) : { packs: [] };
let packImages = 0;
for (const id of index.packs ?? []) {
  const pj = path.join(packsDir, id, 'pack.json');
  if (!fs.existsSync(pj)) {
    errors.push(`pack ${id}: pack.json missing`);
    continue;
  }
  const pack = JSON.parse(fs.readFileSync(pj, 'utf8'));
  for (const img of pack.images ?? []) {
    const where = `pack ${id}/${img.file}`;
    const file = path.join(packsDir, id, img.file ?? '');
    if (!img.file || !fs.existsSync(file)) errors.push(`${where}: file missing`);
    else packFiles.add(rel(file));
    if (!img.title?.de || !img.title?.en) errors.push(`${where}: title.de/title.en missing`);
    if (!img.author) errors.push(`${where}: author missing`);
    if (!img.source) errors.push(`${where}: source missing`);
    if (!ALLOWED.includes(img.license)) errors.push(`${where}: licence "${img.license}" not allowed`);
    if (img.license === 'LicenseRef-Contract' && !img.licenseRef) errors.push(`${where}: licenseRef (contract) missing`);
    if (!img.width || !img.height || Math.min(img.width, img.height) < 1440) errors.push(`${where}: below HD (short side < 1440 px)`);
    const text = JSON.stringify(img).toLowerCase();
    for (const b of BRANDS) if (new RegExp(b).test(text) && img.license !== 'LicenseRef-Contract') errors.push(`${where}: mentions brand "${b}" without a contract licence`);
    packImages++;
  }
}

// --- media files anywhere in the shipped tree
for (const f of [...walk(path.join(root, 'public')), ...walk(path.join(root, 'src')), ...walk(path.join(root, 'platforms', 'desktop', 'build')), ...walk(path.join(root, 'platforms', 'mobile', 'resources'))]) {
  const r = rel(f);
  if (!MEDIA.test(r)) continue;
  if (!packFiles.has(r) && !listed.has(r)) errors.push(`${r}: media file without licence record (add it to a pack or ASSETS.md)`);
}

// --- brand names in source code
for (const f of walk(path.join(root, 'src'))) {
  if (!/\.(ts|js|css|html|json)$/.test(f)) continue;
  const text = fs.readFileSync(f, 'utf8').toLowerCase();
  for (const b of BRANDS) {
    const m = text.match(new RegExp(`\\b${b}\\b`));
    if (m) warnings.push(`${rel(f)}: mentions "${m[0]}" – make sure a licence exists before shipping`);
  }
}

console.log(`checked ${packImages} pack images, ${listed.size} listed assets`);
for (const w of warnings) console.log('warning:', w);
for (const e of errors) console.error('ERROR:', e);
if (errors.length) process.exit(1);
console.log('assets OK – only procedurally generated or properly licensed content found');
