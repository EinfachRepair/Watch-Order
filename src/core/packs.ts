/**
 * Licensed content packs (e.g. photo collections). Packs live in public/packs/<id>/pack.json and are
 * listed in public/packs/index.json. Every picture MUST carry licence, author and source – pictures
 * without complete licence data are ignored at runtime and rejected by `npm run assets:check`.
 */
import type { CategoryId } from '../art/catalog';
import type { PuzzleSource } from './config';

/** Licences the game may ship. Third-party brands/IP are only allowed as LicenseRef-Contract. */
export const ALLOWED_LICENSES = ['CC0-1.0', 'Unlicense', 'CC-BY-4.0', 'CC-BY-SA-4.0', 'LicenseRef-OwnWork', 'LicenseRef-Contract'] as const;
export type License = (typeof ALLOWED_LICENSES)[number];

export interface PackImage {
  file: string;
  title: { de: string; en: string };
  category: CategoryId;
  width: number;
  height: number;
  author: string;
  source: string;
  license: License;
  /** contract / invoice reference, required for LicenseRef-Contract */
  licenseRef?: string;
}

export interface ContentPack {
  id: string;
  name: { de: string; en: string };
  version: number;
  images: PackImage[];
}

export function validateImage(img: Partial<PackImage>): string[] {
  const errs: string[] = [];
  if (!img.file) errs.push('file missing');
  if (!img.title?.de || !img.title?.en) errs.push('title.de/title.en missing');
  if (!img.author) errs.push('author missing');
  if (!img.source) errs.push('source missing');
  if (!img.license || !(ALLOWED_LICENSES as readonly string[]).includes(img.license)) errs.push(`license "${img.license}" not allowed`);
  if (img.license === 'LicenseRef-Contract' && !img.licenseRef) errs.push('licenseRef (contract reference) missing');
  if (!img.width || !img.height || Math.min(img.width, img.height) < 1440) errs.push('needs at least 1440 px on the short side (HD)');
  return errs;
}

let cache: Promise<ContentPack[]> | null = null;

export function loadPacks(base = './packs'): Promise<ContentPack[]> {
  if (cache) return cache;
  cache = (async () => {
    try {
      const idx = (await (await fetch(`${base}/index.json`)).json()) as { packs: string[] };
      const packs: ContentPack[] = [];
      for (const id of idx.packs ?? []) {
        try {
          const p = (await (await fetch(`${base}/${id}/pack.json`)).json()) as ContentPack;
          p.images = (p.images ?? []).filter((img) => validateImage(img).length === 0).map((img) => ({ ...img, file: `${base}/${id}/${img.file}` }));
          if (p.images.length) packs.push(p);
        } catch {
          /* broken pack – skip */
        }
      }
      return packs;
    } catch {
      return [];
    }
  })();
  return cache;
}

export function packSource(pack: ContentPack, img: PackImage, lang: 'de' | 'en'): PuzzleSource {
  return { kind: 'pack', pack: pack.id, url: img.file, aspect: img.width / img.height, name: img.title[lang] };
}

/** Attribution lines for credits (CC-BY etc.). */
export function attributions(packs: ContentPack[]): string[] {
  return packs.flatMap((p) => p.images.filter((i) => i.license.startsWith('CC-BY')).map((i) => `${i.title.en} – ${i.author} (${i.license}) ${i.source}`));
}
