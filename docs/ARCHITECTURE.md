# Architektur

Eine TypeScript-Codebasis (Vite, Canvas 2D, ohne UI-Framework) für alle Plattformen. Schichten sind
streng getrennt: `core` kennt weder DOM noch Canvas und ist vollständig unit-getestet.

```
src/
  core/        Spiellogik, plattform- und DOM-unabhängig
    rng.ts           deterministischer Zufall (mulberry32, FNV-Hash, Seed-Mischung)
    levels.ts        Level-Generator: Teilezahl je 10er-Stufe, Schwierigkeit, Motiv, Zielzeiten, Sterne
    shapes.ts        Schnittgeometrie: Bézier-Nasen je Kante, Teil-Umrisse, Kantensignaturen
    puzzle.ts        Puzzle-Modell: Gruppen, Drehung (Vierteldrehungen), Einrasten, Rahmen, Sortierkästen,
                     Mischen, Serialisierung (Autosave/Mehrspieler)
    ai.ts            KI-Spieler (Wahrnehmung → Planung → Hand-Animation → Ablegen), 3 Profile
    features.ts      Was die KI „sieht“: Kantensignaturen + Farbproben entlang der Kanten
    config.ts        PuzzleConfig – beschreibt jedes Puzzle unabhängig vom Modus
    challenges.ts    tägliche und Wochenend-Herausforderungen (datumsdeterministisch)
    profile.ts       Fortschritt, EP/Stufen, Münzen, Statistiken, Belohnungen
    achievements.ts  34 Erfolge (+ Steam-API-Namen)
    leaderboard.ts   lokale + Online-Bestenlisten
    gallery.ts       persönliche Galerie (Motive werden bei Bedarf neu gerendert → beliebige Auflösung)
    packs.ts         lizenzierte Inhaltspakete mit Lizenzvalidierung
    settings.ts, storage.ts (localStorage + IndexedDB), i18n.ts (DE/EN) + i18n-extra.ts (FR/ES/IT/PT-BR)
  art/         prozedurale Motive (auflösungsunabhängig), Werkzeugkasten (Noise, Wolken, Berge, Heightfield …)
  render/      Teile-Atlas (Bevel-Licht, Schatten, Mipmaps), TableView (Kamera, Eingabe, Animationen),
               Bilder laden/Thumbnails/Export, Tisch-Texturen
  audio/       WebAudio-Synthese für Effekte + generative Ambient-Musik
  net/         Mehrspieler-Client (WebSocket, Räume, Koop-Operationen, Rennen)
  platform/    Brücke zu Electron (Steam, Dateien) und Capacitor (Teilen, Haptik)
  ui/          Router, Bildschirme, Styles
server/        Node-Server: Mehrspieler-Räume, Bestenlisten-API, statisches Hosting
platforms/     desktop (Electron/Steam), mobile (Capacitor Android/iOS)
tests/         Vitest (Kernlogik, KI löst echte Puzzles)
e2e/           Playwright-Ende-zu-Ende-Test gegen den Produktions-Build
tools/         Asset-/Lizenzprüfung, Build-Kopierhilfe
```

## Wichtige Entscheidungen

* **Deterministische Inhalte.** Level, Motive, Schnitte und Herausforderungen ergeben sich aus Seeds.
  Dadurch sind 1.000+ Level ohne Datendateien möglich, alle Spieler haben dieselbe Tagesaufgabe, und
  Mehrspieler-Clients erzeugen ohne Bildübertragung dasselbe Puzzle.
* **Prozedurale Motive statt Bitmaps.** Auflösungsunabhängig (Export bis 8K), winzige Downloadgröße
  (≈ 75 kB für alle Motive) und rechtlich unbedenklich.
* **Atlas-Rendering.** Jedes Teil wird einmal mit Umriss, Lichtkante und Schatten in Atlasseiten
  gerendert; pro Frame werden nur Bildausschnitte gezeichnet (Culling + Mipmaps) → flüssig auch mit
  1.000 Teilen und auf Mobilgeräten.
* **Modell entscheidet über Passgenauigkeit.** Spieler, KI und Mitspieler nutzen dieselbe
  `dropGroup`-Logik; die KI kann nicht „schummeln“, falsche Versuche werden abgewiesen.
* **Koop-Synchronisation.** Der Server ordnet alle Nachrichten global; Ablegen wird erst beim Echo
  angewandt, sodass jeder Client dieselbe Folge von Operationen in derselben Reihenfolge ausführt.
  Nachzügler erhalten den Tischzustand vom Gastgeber.
* **Speichern.** Spielstand-Snapshots (kompakte Gruppenliste) alle 4 s, beim Verlassen und bei
  `visibilitychange`; eigene Fotos in IndexedDB.

## Erweiterung

* **Mehr Level:** `BASE_LEVELS` erhöhen – `getLevel(n)` funktioniert für jede Zahl; ab Level 891
  bleiben es 1.000 Teile, Schwierigkeit steigt weiter über Formvarianz und Mischart.
* **Mehr Motive:** siehe [CONTENT_PACKS.md](CONTENT_PACKS.md).
* **Neue Sprachen:** Code in `Lang`/`LANGS` (`src/core/settings.ts`) eintragen, Wörterbuch in `src/core/i18n-extra.ts` anlegen (UI-Texte + Namen für Motive, Kategorien, Schwierigkeiten, Tische, Erfolge) und in `EXTRA_DICTS`, `LANGUAGE_NAMES`, `LOCALES` registrieren. `tests/i18n.test.ts` prüft Vollständigkeit und Platzhalter. Inhaltsnamen aus Content-Packs fallen auf Englisch zurück.
* **Neue Tische:** `TABLES` + Generator in `src/render/tableTextures.ts`.
