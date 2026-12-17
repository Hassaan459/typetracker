# TypeTracker for the web

A browser version of the TypeTracker desktop app: the same pages, look and stats. Your tests are kept in the browser, and synced through Firebase when you sign in.

## Run it locally

Node is a portable install: put `%LOCALAPPDATA%\node-portable\node-v26.15.0-win-x64` on your PATH first.

```
npm install
npm run emulators     # Firebase Auth + Firestore emulators (needs Java)
npm run dev           # http://localhost:5173
npm test              # Playwright: starts the emulators itself
npm run build         # production files in dist/
```

Until a real Firebase config is in `src/firebase-config.js`, the app on localhost uses the emulators. On any other address, cloud sync stays off and the app works local-only.

To run the import test on a copy of your own desktop data (never the original): copy `%APPDATA%\TypeTracker\tests.db` somewhere, then run `set TT_DB_COPY=C:\path\to\copy.db` and `npx playwright test`.

## Set up Firebase (free Spark plan)

1. Go to https://console.firebase.google.com, choose **Create a project**, give it a name, and choose whether to turn on Google Analytics (it isn't needed).
2. On the project overview, click the **Web** icon (`</>`) to add a web app. Give it a nickname and leave **Firebase Hosting** unticked for now. Copy the `firebaseConfig` object it shows into `src/firebase-config.js` in place of the placeholder.
3. **Build → Authentication → Get started → Sign-in method**:
   - **Email/Password**: turn it on, then also turn on **Email link (passwordless sign-in)**. Save.
   - **Google**: turn it on, choose a support email, and save.
   - **GitHub**: turn it on. Firebase shows a callback URL (`https://<project>.firebaseapp.com/__/auth/handler`); copy it. On GitHub, go to **Settings → Developer settings → OAuth Apps → New OAuth App**. Set any name, the homepage URL to your site (or `http://localhost:5173`), and the **Authorization callback URL** to the one you copied. Register it, click **Generate a new client secret**, and paste the **Client ID** and **Client secret** back into Firebase. Save.
4. **Authentication → Settings → Authorized domains**: `localhost` is already listed. Add the address you will host on (for example `your-project.web.app`, which Firebase Hosting adds itself, or `yourname.github.io`).
5. **Build → Firestore Database → Create database**: choose a location near you (it can't be changed later) and start in **production mode**.
6. Put your project id into `.firebaserc` in place of `demo-typetracker`, then deploy the security rules:
   ```
   npx firebase login
   npx firebase deploy --only firestore:rules
   ```

## Hosting

I recommend **Firebase Hosting**: it lives in the same project, it's free on Spark, its default domain is already authorised for sign-in, and `firebase.json` already has the settings (single-page routing, caching):

```
npm run build
npx firebase deploy --only hosting
```

GitHub Pages also works. Build with `npx vite build --base=/<repo-name>/`, publish `dist/`, and add `<you>.github.io` to the authorised domains.

## How the data is kept

- **In the browser:** IndexedDB, one database per account (`typetracker-<uid>`), or `typetracker-guest` when signed out. Every page reads from here.
- **In Firestore:**
  - `users/{uid}/tests/{testId}`: one document per test, with its per-key stats and words inside.
  - `users/{uid}/meta/summary`: totals, bests, streaks and per-key totals.
  - `users/{uid}/meta/prefs`: your settings.
- **Syncing:** saves go to an outbox first and are sent in batches, so you can type offline. On start, the app reads the summary plus only the tests changed since the last sync, so a normal day costs a few dozen reads.
- **Deleting:**
  - A deleted test leaves a small "deleted" marker so other devices also remove it.
  - **Delete all** clears the cloud copy and stamps the summary, so other devices clear themselves too.
- **Rules:** `firestore.rules` lets each signed-in user read and write only their own `users/{uid}` data.
- **Signing in:** tests you made while signed out move into your account.
- **Importing:**
  - **Settings → Import from desktop app** reads `tests.db` in the browser.
  - **Settings → Export as JSON** and **Import JSON** let you back up and restore.
  - Importing the same file again adds nothing, because ids come from each test's time and mode.
