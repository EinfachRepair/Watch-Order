#!/usr/bin/env node
/**
 * Adds the Info.plist entries the iOS build needs after `npx cap add ios`:
 *  - NSPhotoLibraryAddUsageDescription: "Save image" in the share sheet writes to Photos; without the
 *    text iOS terminates the app at that moment
 *  - ITSAppUsesNonExemptEncryption=false: only standard HTTPS/WSS, skips the export-compliance prompt
 * Idempotent. Usage (from platforms/mobile): node ../../tools/patch-ios-plist.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const file = path.resolve(process.argv[2] ?? 'ios/App/App/Info.plist');
if (!fs.existsSync(file)) {
  console.error(`${file} not found – run \`npx cap add ios\` first.`);
  process.exit(1);
}
let xml = fs.readFileSync(file, 'utf8');
const entries = [
  ['NSPhotoLibraryAddUsageDescription', '<string>Puzzlara saves your finished puzzle pictures to your photo library.</string>'],
  ['ITSAppUsesNonExemptEncryption', '<false/>'],
];
let added = 0;
for (const [key, value] of entries) {
  if (xml.includes(`<key>${key}</key>`)) continue;
  const end = xml.lastIndexOf('</dict>');
  xml = `${xml.slice(0, end)}\t<key>${key}</key>\n\t${value}\n${xml.slice(end)}`;
  added++;
}
fs.writeFileSync(file, xml);
console.log(`${path.relative(process.cwd(), file)}: ${added} entr${added === 1 ? 'y' : 'ies'} added`);
