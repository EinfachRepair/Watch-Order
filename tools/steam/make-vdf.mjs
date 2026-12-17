#!/usr/bin/env node
/**
 * Writes the SteamPipe build script for the three desktop depots.
 *   node tools/steam/make-vdf.mjs --app 1234560 --win 1234561 --mac 1234562 --linux 1234563 [--live beta]
 * Then upload with steamcmd:
 *   steamcmd +login <builder-account> +run_app_build "$(pwd)/platforms/desktop/release/steam/app_build.vdf" +quit
 * Content: release/win-unpacked, release/mac-universal (or mac-arm64), release/linux-unpacked.
 * steam_appid.txt and debug files are excluded – Steam passes the app id itself (SteamAppId).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const release = path.join(root, 'platforms/desktop/release');
const arg = (n) => {
  const i = process.argv.indexOf('--' + n);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const app = arg('app');
if (!/^\d+$/.test(app ?? '')) throw new Error('--app <Steam app id> is required');
const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
const macDir = ['mac-universal', 'mac-arm64', 'mac'].find((d) => fs.existsSync(path.join(release, d)));
const depots = [
  ['win', 'win-unpacked'],
  ['mac', macDir],
  ['linux', 'linux-unpacked'],
].filter(([key, dir]) => arg(key) && dir);
if (!depots.length) throw new Error('give at least one depot id (--win/--mac/--linux) with a matching build in platforms/desktop/release');
for (const [key, dir] of depots) {
  if (!/^\d+$/.test(arg(key))) throw new Error(`--${key} must be a depot id`);
  if (!fs.existsSync(path.join(release, dir))) throw new Error(`${dir} not built – run electron-builder first`);
}

const q = (s) => `"${String(s).replace(/"/g, '\\"')}"`;
const depotBlock = ([key, dir]) => `\t\t${q(arg(key))}
\t\t{
\t\t\t"FileMapping"
\t\t\t{
\t\t\t\t"LocalPath" ${q(`../${dir}/*`)}
\t\t\t\t"DepotPath" "."
\t\t\t\t"recursive" "1"
\t\t\t}
\t\t\t"FileExclusion" "steam_appid.txt"
\t\t\t"FileExclusion" "*.pdb"
\t\t}`;
const vdf = `"AppBuild"
{
\t"AppID" ${q(app)}
\t"Desc" ${q(`Puzzlara ${version}`)}
\t"ContentRoot" "."
\t"BuildOutput" "output"
\t"SetLive" ${q(arg('live') ?? '')}
\t"Depots"
\t{
${depots.map(depotBlock).join('\n')}
\t}
}
`;
const outDir = path.join(release, 'steam');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'app_build.vdf'), vdf);
console.log(`${path.relative(root, path.join(outDir, 'app_build.vdf'))}: app ${app}, depots ${depots.map(([k, d]) => `${k}=${arg(k)} (${d})`).join(', ')}`);
