# Inhaltspakete (lizenzierte Bilder)

Neben den 57 prozeduralen Motiven kann Puzzlara beliebig viele **Bildpakete** laden – z. B. CC0-Fotos,
Auftragsillustrationen oder lizenzierte Marken-Motive. Pakete erscheinen automatisch im Modus
„Freies Puzzeln“ und können in künftigen Versionen der Kampagne zugeordnet werden.

## Aufbau

```
public/packs/
  index.json                 { "packs": ["nordic-landscapes"] }
  nordic-landscapes/
    pack.json
    fjord.jpg                (mind. 1440 px kurze Seite, empfohlen 3840 × 2560)
```

`pack.json`:

```json
{
  "id": "nordic-landscapes",
  "name": { "de": "Nordische Landschaften", "en": "Nordic Landscapes" },
  "version": 1,
  "images": [
    {
      "file": "fjord.jpg",
      "title": { "de": "Fjord im Morgenlicht", "en": "Fjord at Dawn" },
      "category": "landscapes",
      "width": 3840,
      "height": 2560,
      "author": "Name der Fotografin",
      "source": "https://… (Originalseite oder Vertragsnummer)",
      "license": "CC0-1.0"
    }
  ]
}
```

## Pflichtfelder & Prüfung

* `author`, `source`, `license`, Titel in DE und EN, Breite/Höhe (HD-Minimum 1440 px kurze Seite).
* `license` ∈ `CC0-1.0`, `Unlicense`, `CC-BY-4.0`, `CC-BY-SA-4.0`, `LicenseRef-OwnWork`, `LicenseRef-Contract`.
* `LicenseRef-Contract` (z. B. Marvel-, Disney- oder andere Marken-Motive) **erfordert** `licenseRef`
  mit Vertrags-/Rechnungsreferenz.
* Bilder mit unvollständigen Daten werden zur Laufzeit ignoriert (`src/core/packs.ts`) und lassen
  `npm run assets:check` fehlschlagen – damit kann kein ungeklärtes Bild in ein Release gelangen.

## Neue prozedurale Motive

1. Generator-Funktion `(ctx, W, H, rng) => void` in `src/art/gen-*.ts` schreiben (auflösungsunabhängig:
   alle Maße relativ zu `W`/`H`).
2. In `src/art/index.ts` (`GENERATORS`) und `src/art/catalog.ts` (`MOTIFS`, Name DE/EN, Kategorie) eintragen.
3. Vorschau: `NODE_PATH=… node e2e/preview.mjs out.png "<id>" "1,2,3"`.

Die Kampagne verteilt neue Motive automatisch, Level-Daten werden deterministisch aus der Levelnummer
berechnet – es müssen keine Leveldateien gepflegt werden.
