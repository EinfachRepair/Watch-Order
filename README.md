# Puzzlara – Jigsaw Worlds

Ein modernes Jigsaw-Puzzle-Spiel für **Steam (Windows/macOS/Linux)**, **Android** und **iOS** – gebaut als
eine gemeinsame TypeScript-Codebasis mit plattformspezifischen Hüllen (Electron und Capacitor).

> **Name/Marke:** „Puzzlara“ ist ein Arbeitstitel. Vor der Veröffentlichung bitte eine Marken-Recherche
> (EUIPO/USPTO, Steam- und App-Store-Suche) durchführen.

## Funktionsumfang

| Bereich | Umsetzung |
| --- | --- |
| **Level** | 1.000 Kampagnen-Level in 100 Kapiteln; der Generator erzeugt deterministisch beliebig viele weitere (Level 1001+ funktionieren ohne Codeänderung). |
| **Schwierigkeit** | Alle 10 Level steigt die Teilezahl streng monoton: 12 → … → **1.000 Teile** (40 × 25) ab Level 891. Dazu steigen Formvarianz, Mischart (ausgelegt → gemischt → Haufen) und ab Level 301 drehbare Teile. 10 Schwierigkeitsstufen von „Einsteiger“ bis „Legende“. |
| **Motive** | 64 originale, prozedural gemalte Motive in 9 Kategorien (Landschaften, Natur, Himmel, Tiere, Städte, Fantasy, Weltraum, Meer & Küste, Kunst & Muster). Jedes Motiv hat unendlich viele Varianten (Seed) und wird **auflösungsunabhängig** in bis zu 8K gerendert – gestochen scharf auf 4K-Monitoren. Lizenzierte Fotopakete können ergänzt werden (siehe [Inhaltspakete](docs/CONTENT_PACKS.md)). |
| **Puzzle-Tisch** | Echte, individuell geformte Teile (Bézier-Nasen, jede Kante einzigartig), zufällig verteilt. Ziehen, Drehen (Tippen, Rechtsklick, Leertaste/R/Q/E, Mausrad beim Halten, zweiter Finger), Zoomen (Mausrad, Pinch, +/−), Verschieben (Ziehen auf freiem Tisch, Pfeiltasten). Passende Teile rasten automatisch ein und bilden Gruppen; am Rahmen einrasten optional. |
| **Hilfen** | Vorschau, Hilfsbild im Rahmen, „Nur Randteile“, Tipps (zeigen ein passendes Paar; kosten in gewerteten Modi +15 s, im entspannten Modus und Koop gratis), Teile neu verteilen, 4 **Sortierkästen** (inkl. „Randteile einsortieren“ und „Nach Farben sortieren“ – verteilt lose Teile ausgewogen nach Farbfamilien auf die freien Kästen). |
| **KI-Duell** | Einfach / Normal / Schwer. Die KI puzzelt wirklich selbst: Sie sieht nur Kantenform und Farben der Teile, sucht Kandidaten, dreht, trägt und probiert – falsche Versuche werden vom Spielmodell abgewiesen. Ihr Tisch ist live im Duell-Fenster zu sehen. |
| **Abschluss** | Originalbild ohne Puzzlelinien, Zeit, Sterne, EP/Münzen, automatische Speicherung in der **persönlichen Galerie**, **Export** als PNG in Full HD / 4K / 8K (eigene Bilder in Originalauflösung). |
| **Modi** | Kampagne (klassisch oder **entspannt ohne Zeit**), **tägliche Herausforderung** (für alle gleich, Serien), **Wochenend-Event** (3 Etappen, 150/300/500 Teile, doppelte Belohnung, goldener Tisch), **freies Puzzeln** mit **eigenen Fotos** (Bibliothek „Meine Bilder“, mehrere Bilder auf einmal laden, bis zu 60 gespeichert) oder Bibliotheksmotiven (12–1.000 Teile), **Mehrspieler** (Koop am selben Tisch oder Rennen) per Raumcode. |
| **Meta** | Profil mit Stufen/EP/Münzen, 34 Erfolge (mit Steam-API-Namen), lokale + Online-**Bestenlisten**, 9 **Puzzle-Tische** (freischalten/kaufen), Einstellungen (6 Sprachen: Deutsch, Englisch, Französisch, Spanisch, Italienisch, Portugiesisch (BR) – inkl. aller Motiv-, Kategorie-, Tisch- und Erfolgsnamen; Audio, Grafikqualität, Einrast-Stärke, reduzierte Animationen, Vibration …). |
| **Technik** | Automatische Speicherung (alle 4 s, beim Verlassen und beim Wechsel in den Hintergrund), Teile-Atlas mit Bevel-Licht und weichen Schatten, Mipmaps, Kamera-Culling, Worker-Rendering, WebAudio-Synth-Sounds und generative Ambient-Musik in 5 Stimmungen (passend zur Motiv-Kategorie, mit Songform A-A-B-A, wiederkehrenden Motiven und Atempausen), Safe-Area- und Touch-Optimierung. |

Alle Grafiken, Sounds und Musikstücke werden **zur Laufzeit vom Spiel selbst erzeugt** – es gibt keine
Fremd-Assets. `npm run assets:check` verhindert, dass ungeprüfte Medien oder Markeninhalte ausgeliefert werden.

## Schnellstart

```bash
npm install
npm run dev          # Spiel im Browser: http://localhost:5173
npm run server       # Mehrspieler- und Bestenlisten-Server (Port 8787)
```

Weitere Befehle:

```bash
npm test             # Unit-Tests (Level-System, Geometrie, Puzzle-Modell, KI löst Puzzles selbst)
npm run typecheck
npm run build        # Produktions-Build nach dist/
npm run e2e          # baut dist/ und testet im Browser (Playwright): Level lösen, 4K-Export,
                     # Autosave, KI-Duell, Koop/Wettrennen mit zwei Browsern, Capacitor-Brücke,
                     # Lautstärke-Messung aller Sounds, Sortierkästen, Barrierefreiheit (axe, WCAG 2.1 AA,
                     # Tastaturbedienung), Smartphone-Ansicht
npm run assets:check # Lizenz-/Asset-Prüfung vor jedem Release
```

## Plattformen

* **Steam / PC** – `platforms/desktop` (Electron). `npm run build`, dann in `platforms/desktop`:
  `npm install && npm run dist`. Steam-Erfolge über `steamworks.js` (optional; `steam_appid.txt`).
  `npm run selftest` startet die Desktop-App automatisiert (Menü, Level 150, Screenshots, Bericht).
* **Android / iOS** – `platforms/mobile` (Capacitor). `npm run build`, dann in `platforms/mobile`:
  `npm install && npx cap add android && npm run android` (bzw. `ios`).
* **Web** – `dist/` ist eine statische Seite; `npm run server` liefert sie inkl. Mehrspieler aus.

Details: [docs/RELEASE.md](docs/RELEASE.md) · Architektur: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

## Steuerung

| Aktion | Maus/Tastatur | Touch |
| --- | --- | --- |
| Teil bewegen | Ziehen | Ziehen |
| Teil drehen | Klick/Rechtsklick, Leertaste/R/E, Q (gegen UZS), Mausrad beim Halten | Antippen, zweiter Finger beim Halten |
| Zoomen | Mausrad, +/− | Pinch |
| Tisch verschieben | Ziehen auf freiem Tisch, Pfeiltasten | Ziehen auf freiem Tisch |
| Alles zeigen / Rahmen | F / B | Werkzeugleiste |
| Tipp / Vorschau / Hilfsbild | H / P / G | Werkzeugleiste |
| Pause | Esc | ☰ |

## Lizenz der Inhalte

Code und alle prozeduralen Inhalte: Eigenentwicklung dieses Projekts. Siehe [ASSETS.md](ASSETS.md).
