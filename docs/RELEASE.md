# Release-Leitfaden

## Vor jedem Release

```bash
npm ci
npm run typecheck && npm test
npm run build
npm run assets:check
npm run e2e
```

## Steam (Windows / macOS / Linux)

1. `cd platforms/desktop && npm install`
2. Steam-App-ID in `steam_appid.txt` eintragen (Vorlage: `steam_appid.txt.example`, 480 = Valve-Testapp).
3. Erfolge in Steamworks anlegen – die API-Namen stehen in `src/core/achievements.ts` (`ACH_…`).
4. `npm run selftest` prüft die Electron-App automatisiert (unter Linux ohne Display: `xvfb-run -a npm run selftest`);
   Ergebnis in `selftest-out/report.json` + Screenshots. Für den gepackten Build:
   `release/linux-unpacked/puzzlara --selftest out`.
5. `npm run dist` erzeugt Installer/AppImage/DMG in `platforms/desktop/release/`;
   `npm run dist:steam` erzeugt den entpackten Ordner für den SteamPipe-Upload.
   **Windows-Build von Linux/macOS aus** (z. B. CI): `npx electron-builder --win dir --x64` erzeugt
   `release/win-unpacked/Puzzlara.exe` ohne Wine – Icon (`build/icon.ico`, 16–256 px) und Versionsinfo
   schreibt `build/afterPack.cjs` mit `resedit` hinein. Dieser Ordner ist genau das, was SteamPipe
   hochlädt; Steam braucht keinen Installer. Nur der eigenständige NSIS-Installer (`--win nsis`, für
   Verkauf außerhalb von Steam) braucht Windows oder Wine. Code-Signatur ist für Steam nicht nötig;
   für den freien Download empfohlen (sonst SmartScreen-Warnung) – auf dem Rechner mit dem Zertifikat
   `signtool sign` auf `Puzzlara.exe` bzw. den Installer anwenden.
   Neues Icon: `build/icon.png` (1024 px) ersetzen und `node tools/make-ico.mjs platforms/desktop/build/icon.png platforms/desktop/build/icon.ico` ausführen.
6. Steam-Overlay & Erfolge laufen über `steamworks.js` (optionale Abhängigkeit – ohne Steam startet das
   Spiel normal).
   Beim Start über Steam liest das Spiel die App-ID aus der Umgebungsvariable `SteamAppId`;
   `steam_appid.txt` ist nur für die Entwicklung und wird nicht ausgeliefert.
8. **Upload per SteamPipe:** Builds für die gewünschten Systeme erzeugen (`npx electron-builder --win dir --x64`,
   `--mac dir --universal` auf einem Mac, `--linux dir`), dann
   `node tools/steam/make-vdf.mjs --app <AppID> --win <DepotID> --mac <DepotID> --linux <DepotID> [--live beta]`
   und `steamcmd +login <Build-Konto> +run_app_build "$(pwd)/platforms/desktop/release/steam/app_build.vdf" +quit`.
   Das Skript schließt `steam_appid.txt` und `*.pdb` aus. Startoptionen in Steamworks
   (*Installation › Allgemein*): Windows `Puzzlara.exe`, macOS `Puzzlara.app`, Linux `puzzlara` mit
   Argument `--no-sandbox` (Chromiums SUID-Sandbox ist in der Steam-Linux-Laufzeit nicht verfügbar).
   Steam Deck: den Linux-Build verwenden.
7. Online-Bestenlisten/Mehrspieler: `server/server.mjs` auf einem Server betreiben (z. B. hinter
   TLS-Reverse-Proxy als `wss://…/ws`) und die URL als Standard in `src/core/settings.ts` (`serverUrl`)
   setzen.

Store-Checkliste: Capsule-Grafiken (aus den Motiven exportierbar, 8K-Export), Trailer, Altersfreigabe
(USK 0 / PEGI 3 – keine Gewalt, keine In-App-Käufe mit Echtgeld), Steam Deck: Touchscreen-Bedienung und große Schaltflächen.
In Steamworks unter *Controller-Unterstützung* „Keine“ angeben – das Spiel wird bewusst nur mit Maus,
Tastatur und Touch gesteuert (keine Gamepad-/Controller-Steuerung).
Sprachen (Steam *Unterstützte Sprachen*, Play Console / App Store Connect *Lokalisierungen*): Deutsch,
Englisch, Französisch, Spanisch (Spanien), Italienisch, Portugiesisch (Brasilien) – jeweils Benutzeroberfläche,
kein Audio/Untertitel. Store-Texte für FR/ES/IT/PT-BR müssen separat übersetzt werden; die Spieltexte
wurden maschinennah erstellt und sollten vor dem Launch von Muttersprachlern gegengelesen werden.

## Android (Google Play)

1. `cd platforms/mobile && npm install && npx cap add android`
2. **Signiertes AAB automatisch (empfohlen):** einmalig einen Upload-Schlüssel erzeugen und sicher aufbewahren –
   `keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000` –
   und im GitHub-Repository unter *Settings › Secrets and variables › Actions* anlegen:
   `ANDROID_KEYSTORE_BASE64` (Ausgabe von `base64 -w0 upload.jks`), `ANDROID_KEYSTORE_PASSWORD`,
   `ANDROID_KEY_ALIAS` (`upload`), `ANDROID_KEY_PASSWORD`. Danach legt jeder Lauf von *Build & Test* das
   fertige `puzzlara-<version>-<build>.aab` als Artefakt `android-release-aab` ab (Versionsnummer aus
   `package.json`, Build-Nummer = Laufnummer; `tools/ci/android-release.sh`). In der Play Console
   *Play App Signing* aktivieren – dann ist der Upload-Schlüssel bei Verlust ersetzbar.
   Ohne die Secrets signiert der Lauf mit einem Wegwerf-Schlüssel, nur um zu prüfen, dass der Release-Build gelingt.
   **Manuell:** `npm run android` öffnet Android Studio → *Build › Generate Signed Bundle* (AAB);
   vorher `node ../../tools/set-mobile-version.mjs <build-nummer>`.
3. Icons/Splash: `npx @capacitor/assets generate` (Quelle: `resources/icon.png`, erzeugt mit `node tools/make-icons.mjs`).
4. Bildexport läuft nativ über `@capacitor/filesystem` (Cache) + `@capacitor/share` (Teilen-Dialog → Galerie/Dateien),
   Haptik über `@capacitor/haptics`. Die Brücke ist im E2E-Test mit einem simulierten Capacitor-Objekt abgedeckt;
   ein Test auf echten Geräten (Android-Emulator, iPhone) ist vor der Store-Einreichung Pflicht.
5. Datensicherheit-Formular: keine Datenerhebung; optionale Verbindung zum eigenen Mehrspieler-Server
   (Spielername, Raumcode).

## iOS (App Store)

1. `cd platforms/mobile && npm install && npm run add:ios && npm run ios` (Xcode, macOS erforderlich).
   `add:ios` trägt die Fotomediathek-Begründung (`NSPhotoLibraryAddUsageDescription`, nötig für
   „Bild sichern“ im Teilen-Dialog) und `ITSAppUsesNonExemptEncryption=false` automatisch in die `Info.plist` ein
   (`tools/patch-ios-plist.mjs`; der Text ist englisch – für eine deutsche Variante in Xcode
   `InfoPlist.strings` lokalisieren).
2. `node ../../tools/set-mobile-version.mjs <build-nummer>` (Version aus `package.json`, Build-Nummer muss
   bei jedem Upload steigen), dann in Xcode das Signing-Team setzen.
3. *Product › Archive* → Organizer › *Distribute App* → App Store Connect.
   Der CI-Lauf baut dasselbe Release-Archiv unsigniert (`tools/ci/ios-release.sh`) und prüft so bei jedem Push,
   dass der Store-Build kompiliert und Version, Build-Nummer und Fotomediathek-Text enthält.

## Automatische Builds (GitHub Actions)

`.github/workflows/build.yml` baut bei jedem Push alle Plattformen auf GitHubs Rechnern und startet
jede gebaute App einmal mit einem eingebauten Selbsttest (Level 150 laden, Bild malen und zuschneiden,
Teile auf dem Tisch, keine Skriptfehler):

| Job | Ergebnis | Selbsttest |
|---|---|---|
| web | Typprüfung, Unit-Tests, Browser-E2E (Screenshots als Artefakt) | – |
| desktop (Windows) | `Puzzlara.exe` + NSIS-Installer (Artefakt) | gepackte EXE gestartet |
| desktop (macOS, Linux) | `Puzzlara.app`, Linux-Ordner | gepackte App gestartet |
| android | Debug-APK (Artefakt) | im Android-Emulator (API 34) gestartet |
| ios | unsignierter Simulator-Build | im iPhone-Simulator gestartet |

Die Mobil-Builds werden dafür mit `VITE_SELFTEST=1` gebaut (`src/selftest.ts`, schreibt eine Logzeile
`[puzzlara] selftest {…}`); Store-Builds enthalten den Test nicht. Für die Store-Einreichung kommen nur
noch die Signaturen hinzu (Android-Keystore, Apple-Zertifikat/Provisioning-Profil); die Tests auf echten
Geräten ersetzt das nicht.

## Spielname und Marke

Vorab-Recherche (Dezember 2026, Websuche in App Store, Webseiten und US-Markenregister-Spiegel):
kein Spiel, keine App und keine Marke mit dem Namen **„Puzzlara“** gefunden. Ähnliche, aber
deutlich verschiedene Namen: *Puzzlal* (iPad-Puzzle-App), *Puzzrama* (Silhouetten-Puzzle),
*Puzzlium* (physische Puzzles, US-Marke), *Puzzlerz* (US-Marke).

Das ersetzt keine formale Prüfung. Vor dem Launch:
1. Identitäts- und Ähnlichkeitsrecherche in **EUIPO eSearch**, **DPMA** (DPMAregister), **USPTO** und der
   **WIPO Global Brand Database** – Nizza-Klassen **9** (Software/Spiele-Apps), **28** (Spiele)
   und **41** (Online-Spiele/Unterhaltung).
2. App-Store- und Steam-Suche nach gleich- oder ähnlich klingenden Titeln.
3. Bei freiem Ergebnis: Unionsmarke (EUIPO) anmelden, Domain sichern.

Falls umbenannt werden muss: `git grep -n Puzzlara` listet alle Stellen (Titel in `index.html`,
`productName`/`appId` in `platforms/desktop/package.json`, `appName`/`appId` in
`platforms/mobile/capacitor.config.json`, Logo-Text im Menü, Exportdateinamen, Speicher-Präfix
`puzzlara.` – beim Präfix eine Migration der vorhandenen Spielstände einplanen).

## Datenschutz

Alle Spielstände liegen lokal auf dem Gerät. Eigene Fotos verlassen das Gerät nie (IndexedDB).
Online-Funktionen übertragen nur Spielername, Zeit und Raum-Nachrichten an den selbst betriebenen Server.

Eine fertige Datenschutzerklärung (DE/EN) liegt in `docs/PRIVACY.md` – Kontaktdaten und Server-Adresse
eintragen und öffentlich hosten (Play Console und App Store Connect verlangen die URL).
Im Spiel steht unter *Einstellungen › Über Puzzlara* eine Kurzfassung (6 Sprachen; Apple verlangt den
Zugang in der App). Mit `VITE_PRIVACY_URL=https://… npm run build` erscheint dort zusätzlich ein Link
auf die vollständige Erklärung.

**Open-Source-Lizenzen:** Die App-Pakete enthalten Electron/Chromium, Capacitor, steamworks.js sowie
AndroidX/Kotlin. Deren Lizenztexte stehen in `public/licenses.txt` und im Spiel unter *Einstellungen ›
Open-Source-Lizenzen* (MIT/Apache verlangen die Weitergabe des Lizenztexts). Nach Updates der
Plattform-Abhängigkeiten `node tools/gen-licenses.mjs` ausführen.
Angaben für die Store-Formulare:

- **Play Console › Datensicherheit:** Ohne Online-Server: „Es werden keine Daten erhoben oder geteilt“.
  Mit Online-Bestenlisten: *Personenbezogene Daten › Sonstige Informationen* (Spielername) und
  *App-Aktivität › Sonstige Aktionen* (Lösungszeiten) – erhoben, nicht geteilt, Zweck: App-Funktionalität,
  Löschung auf Anfrage möglich; „bei der Übertragung verschlüsselt“ nur angeben, wenn der Server über
  `wss://`/`https://` läuft (empfohlen).
- **App Store › App-Datenschutz:** „Daten nicht mit dir verknüpft“: *Nutzerinhalte* (Spielername) und
  *Gameplay-Inhalte* (Zeiten), kein Tracking.
- **Steam:** keine Angaben nötig; Altersfreigabe-Fragebogen: keine Nutzerkommunikation außer Spielernamen
  (kein Chat).
