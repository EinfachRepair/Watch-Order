import { describe, expect, test } from 'vitest';
import { DICTIONARIES } from '../src/core/i18n';
import { EXTRA_LANGS, LANGUAGE_NAMES } from '../src/core/i18n-extra';
import { MOTIFS, CATEGORIES } from '../src/art/catalog';
import { ACHIEVEMENTS } from '../src/core/achievements';
import { DIFFICULTIES } from '../src/core/levels';
import { TABLES } from '../src/render/tableTextures';
import { LANGS } from '../src/core/settings';

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

describe('translations', () => {
  const en = DICTIONARIES.en;
  const uiKeys = Object.keys(en);

  test('every language in the picker has a dictionary and a native name', () => {
    for (const l of LANGS) {
      expect(DICTIONARIES[l], l).toBeTruthy();
      expect(LANGUAGE_NAMES[l], l).toBeTruthy();
    }
  });

  test('German covers every English UI string', () => {
    for (const k of uiKeys) expect(DICTIONARIES.de[k], k).toBeTruthy();
  });

  for (const l of EXTRA_LANGS) {
    test(`${l}: all UI strings translated with the same placeholders`, () => {
      const d = DICTIONARIES[l];
      for (const k of uiKeys) {
        expect(d[k], `${l} ${k}`).toBeTruthy();
        expect(placeholders(d[k]), `${l} ${k}`).toBe(placeholders(en[k]));
      }
    });

    test(`${l}: every motif, category, difficulty, table and achievement has a name`, () => {
      const d = DICTIONARIES[l];
      const need = [
        ...MOTIFS.map((m) => 'motif.' + m.id),
        ...CATEGORIES.map((c) => 'cat.' + c.id),
        ...DIFFICULTIES.map((x) => 'diff.' + x.id),
        ...TABLES.map((x) => 'table.' + x.id),
        ...ACHIEVEMENTS.flatMap((a) => [`achv.${a.id}.name`, `achv.${a.id}.desc`]),
      ];
      const missing = need.filter((k) => !d[k]);
      expect(missing).toEqual([]);
    });
  }
});
