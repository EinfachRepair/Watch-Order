# Assets & Lizenzen

Puzzlara liefert **keine fremden Bild-, Audio- oder Schriftdateien** aus.

| Inhalt | Herkunft | Lizenz |
| --- | --- | --- |
| 40 Puzzle-Motive (`src/art/gen-*.ts`) | Prozedural zur Laufzeit gemalt (Code dieses Projekts) | Eigenentwicklung |
| Puzzle-Tische (`src/render/tableTextures.ts`) | Prozedural erzeugte Texturen | Eigenentwicklung |
| Soundeffekte & Musik (`src/audio/audio.ts`) | WebAudio-Synthese zur Laufzeit | Eigenentwicklung |
| App-Icon (`public/icon.svg`) | Vektorgrafik dieses Projekts | Eigenentwicklung |
| Schrift | System-Schriftarten des Geräts (keine eingebettete Schrift) | – |

## Regeln für zusätzliche Inhalte

* Jede Mediendatei (Bild, Audio, Schrift, Video) in `public/` oder `src/` muss entweder in einem
  [Inhaltspaket](docs/CONTENT_PACKS.md) mit vollständigen Lizenzdaten stehen **oder** in der Tabelle unten.
* Erlaubte Lizenzen: `CC0-1.0`, `Unlicense`, `CC-BY-4.0`, `CC-BY-SA-4.0` (Namensnennung wird in den Credits
  angezeigt), `LicenseRef-OwnWork` (eigene Werke/Auftragsarbeiten mit Rechteübertragung),
  `LicenseRef-Contract` (lizenzierte Marken/IP – z. B. Comic-, Film- oder Spielefiguren – **nur** mit
  Vertragsreferenz).
* Bekannte Marken ohne Vertrag werden von `npm run assets:check` blockiert.

## Zusätzliche Einzel-Assets

| Datei | Lizenz | Autor | Quelle |
| --- | --- | --- | --- |
| public/icon-192.png | LicenseRef-OwnWork | Puzzlara-Projekt | gerendert aus public/icon.svg (tools/make-icons.mjs) |
| public/icon-512.png | LicenseRef-OwnWork | Puzzlara-Projekt | gerendert aus public/icon.svg (tools/make-icons.mjs) |
| platforms/desktop/build/icon.png | LicenseRef-OwnWork | Puzzlara-Projekt | gerendert aus public/icon.svg (tools/make-icons.mjs) |
| platforms/mobile/resources/icon.png | LicenseRef-OwnWork | Puzzlara-Projekt | gerendert aus public/icon.svg (tools/make-icons.mjs) |
