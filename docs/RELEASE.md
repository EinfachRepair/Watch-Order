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
4. `npm run dist` erzeugt Installer/AppImage/DMG in `platforms/desktop/release/`;
   `npm run dist:steam` erzeugt den entpackten Ordner für den SteamPipe-Upload.
5. Steam-Overlay & Erfolge laufen über `steamworks.js` (optionale Abhängigkeit – ohne Steam startet das
   Spiel normal).
6. Online-Bestenlisten/Mehrspieler: `server/server.mjs` auf einem Server betreiben (z. B. hinter
   TLS-Reverse-Proxy als `wss://…/ws`) und die URL als Standard in `src/core/settings.ts` (`serverUrl`)
   setzen.

Store-Checkliste: Capsule-Grafiken (aus den Motiven exportierbar, 8K-Export), Trailer, Altersfreigabe
(USK 0 / PEGI 3 – keine Gewalt, keine In-App-Käufe mit Echtgeld), Steam Deck: Touchscreen-Bedienung und große Schaltflächen (für reine Controller-Steuerung ein
Steam-Input-Layout mit Maus-Emulation hinterlegen).

## Android (Google Play)

1. `cd platforms/mobile && npm install && npx cap add android`
2. `npm run android` öffnet Android Studio → *Build › Generate Signed Bundle* (AAB).
3. Icons/Splash: `npx @capacitor/assets generate` (Quelle: `public/icon.svg` als PNG exportieren).
4. Datensicherheit-Formular: keine Datenerhebung; optionale Verbindung zum eigenen Mehrspieler-Server
   (Spielername, Raumcode).

## iOS (App Store)

1. `npx cap add ios && npm run ios` (Xcode, macOS erforderlich).
2. Signing-Team setzen, `NSPhotoLibraryAddUsageDescription` für den Bildexport in `Info.plist` ergänzen.
3. Archive → App Store Connect hochladen.

## Datenschutz

Alle Spielstände liegen lokal auf dem Gerät. Eigene Fotos verlassen das Gerät nie (IndexedDB).
Online-Funktionen übertragen nur Spielername, Zeit und Raum-Nachrichten an den selbst betriebenen Server.
