# Progress (for resuming work)

Node: portable at `%LOCALAPPDATA%\node-portable\node-v26.15.0-win-x64` (prepend to PATH).
Dev: `npx vite` (port 5173). Emulators: `npx firebase emulators:start --only auth,firestore --project demo-typetracker`.
Desktop screenshots: `python tools/desktop_shots.py <scratch>` (offscreen, scratch APPDATA + INI settings).
Web screenshots: `node tools/shot.mjs <outdir> <Theme> <width> <pages> --seed=<json>`; side by side: `tools/compare.mjs`.

## Done
- FEATURES.md (from typetracker.py)
- core.js, store.js (IndexedDB + outbox), prefs.js, theme.js, draw.js, ui.js
- Test page + Results + celebrations (compared with desktop: screenshots/compare-test-*.png)
- History, Stats, Keyboard, Settings pages
- importer.js (sql.js desktop DB, JSON), cloud.js (auth + Firestore sync), mascot.js
- firestore.rules, firebase.json, production build OK

## Status (2026-12-17)
- Playwright: 19/19 pass (tests/app.spec.js + tests/interactions.spec.js), incl. a copy of the real tests.db
- Tests serve their own emulator-only build on :5174 (dist-test), never the real project
- FEATURES.md: all 143 items [x]
- Real Firebase config in src/firebase-config.js (project typetracker-2c1b5); .firebaserc updated

## Left
- User: enable Email link + Google sign-in, create Firestore DB, `npx firebase login`
- User picks hosting: Firebase Hosting or GitHub Pages
- Deploy rules + site (ask first)
- Optional: lazy-load Firebase (main bundle ~715 kB)
