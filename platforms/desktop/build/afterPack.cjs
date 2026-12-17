/**
 * Windows: write icon and version info into Puzzlara.exe with resedit (pure JavaScript), so Windows
 * builds work on Linux/macOS CI without Wine. electron-builder's own step needs Wine, so it is
 * switched off with win.signAndEditExecutable=false. Code signing (optional for Steam) is a separate
 * step on a machine with the certificate – see docs/RELEASE.md.
 */
const fs = require('node:fs');
const path = require('node:path');
const ResEdit = require('resedit');

exports.default = async function afterPack(ctx) {
  if (ctx.electronPlatformName !== 'win32') return;
  const app = ctx.packager.appInfo;
  const exePath = path.join(ctx.appOutDir, `${app.productFilename}.exe`);
  const exe = ResEdit.NtExecutable.from(fs.readFileSync(exePath));
  const res = ResEdit.NtExecutableResource.from(exe);

  const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(__dirname, 'icon.ico')));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  const target = groups[0] ?? { id: 1, lang: 1033 };
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, target.id, target.lang, ico.icons.map((i) => i.data));

  const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
  const lang = vi.getAllLanguagesForStringValues()[0] ?? { lang: 1033, codepage: 1200 };
  const [ma, mi, pa] = app.version.split('.').map((n) => parseInt(n, 10) || 0);
  vi.setFileVersion(ma, mi, pa, 0, lang.lang);
  vi.setProductVersion(ma, mi, pa, 0, lang.lang);
  const strings = {
    ProductName: app.productName,
    FileDescription: app.productName,
    InternalName: app.productFilename,
    OriginalFilename: `${app.productFilename}.exe`,
    FileVersion: app.version,
    ProductVersion: app.version,
    CompanyName: app.companyName || app.productName,
  };
  if (app.copyright) strings.LegalCopyright = app.copyright;
  vi.setStringValues(lang, strings);
  vi.outputToResourceEntries(res.entries);

  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
  console.log(`  • afterPack: icon and version ${app.version} written to ${path.basename(exePath)}`);
};
