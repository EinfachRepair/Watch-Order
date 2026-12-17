#!/usr/bin/env node
/**
 * Writes the game version (root package.json) and a build number into the generated Android and iOS
 * projects, so every store upload has a higher build number than the last.
 * Usage (from platforms/mobile): node ../../tools/set-mobile-version.mjs <buildNumber>
 * In CI the build number is the workflow run number.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
const build = Number(process.argv[2] ?? 1);
if (!Number.isInteger(build) || build < 1 || build > 2100000000) throw new Error('build number must be a positive integer');

const edit = (file, pairs) => {
  if (!fs.existsSync(file)) return console.log(`skip ${path.relative(process.cwd(), file)} (platform not added)`);
  let s = fs.readFileSync(file, 'utf8');
  for (const [re, rep] of pairs) {
    if (!re.test(s)) throw new Error(`${file}: ${re} not found`);
    s = s.replace(re, rep);
  }
  fs.writeFileSync(file, s);
  console.log(`${path.relative(process.cwd(), file)}: ${version} (${build})`);
};

edit(path.resolve('android/app/build.gradle'), [
  [/versionCode \d+/, `versionCode ${build}`],
  [/versionName "[^"]*"/, `versionName "${version}"`],
]);
edit(path.resolve('ios/App/App.xcodeproj/project.pbxproj'), [
  [/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${build};`],
  [/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${version};`],
]);
