// Paste the web config from the Firebase console here (Project settings -> General ->
// Your apps -> Web app -> SDK setup and configuration -> Config). These values are not
// secrets: Firestore security rules (firestore.rules) are what protect the data.
export const firebaseConfig = {
  apiKey: "AIzaSyCABMS8aSY-zBXgY3BG3M8q2dyN_3JXNvs",
  authDomain: "typetracker-2c1b5.firebaseapp.com",
  projectId: "typetracker-2c1b5",
  storageBucket: "typetracker-2c1b5.firebasestorage.app",
  messagingSenderId: "114242012385",
  appId: "1:114242012385:web:9ae0b3d2d4e2734380e3a0",
};

export const isPlaceholder = firebaseConfig.apiKey.startsWith("PLACEHOLDER");

// Talk to the local Emulator Suite instead of the real project:
//   - always while the config above is still a placeholder and the page is on localhost
//   - or when built / served with VITE_EMULATORS=1
const local = ["localhost", "127.0.0.1"].includes(location.hostname);
export const useEmulators = import.meta.env.VITE_EMULATORS === "1" || (isPlaceholder && local);
export const cloudEnabled = !isPlaceholder || useEmulators;
