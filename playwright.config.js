import { defineConfig } from "@playwright/test";

// Needs the Firebase emulators (auth 9099, firestore 8080): `npm test` starts them,
// or run them yourself (`npm run emulators`) and use `npx playwright test`.
export default defineConfig({
  testDir: "tests",
  timeout: 90_000,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:5174", viewport: { width: 1180, height: 860 } },
  // its own server, always on the emulators (never the real Firebase project)
  webServer: { command: "npx vite build --outDir dist-test --emptyOutDir && npx vite preview --outDir dist-test --port 5174 --strictPort", url: "http://localhost:5174", reuseExistingServer: false,
    env: { VITE_EMULATORS: "1" }, timeout: 120_000 },
});
