# Architecture — Blokza

Blokza is a client-side **Vite 8 (Rolldown) + React 19 + TypeScript 6** Single-Page Application (SPA) packaged for Android via **Capacitor 8**. It is designed to load instantaneously, work offline-first as a local puzzle game, and load cloud services strictly on demand.

---

## 1. System Overview

```text
Browser / Capacitor Android WebView
├── index.html (silent legacy SW cleanup, SEO/OG/PWA metadata)
├── React 19 UI Shell (src/App.tsx + modular components/hooks)
│   ├── Pure Game Engine (src/utils/gameLogic.ts, revive.ts, seededRandom.ts)
│   ├── Progression & Copy (dailyQuest.ts, weeklyChallenge.ts, rewards.ts, theme.ts, i18n.ts)
│   ├── Safe Local Persistence (src/utils/storage.ts -> localStorage)
│   └── Web Audio Synthesizer (src/utils/sounds.ts -> AudioContext)
└── On-Demand Cloud Boundary (src/utils/firebase.ts — dynamic import() only)
    ├── Firebase Authentication (optional Google Sign-In)
    └── Cloud Firestore (private users/{uid} progress + read-only leaderboard archive)
```

---

## 2. Core Architectural Principles

### 2.1 Zero-Firebase Guest Startup
- `src/utils/firebase.ts` contains **zero top-level imports** of `firebase/app`, `firebase/auth`, or `firebase/firestore`.
- All Firebase modules are loaded lazily via `await import(...)` only when:
  - A returning signed-in user has a local auth hint (`blokza_auth_hint`),
  - A player explicitly clicks Google Sign-In, or
  - A player opens the Leaderboard modal (which fetches top 10 archived scores).
- Result: Guest sessions never download ~600 KiB of Firebase SDK code on initial load.

### 2.2 Local-First State & Persistence
- All local storage access goes through `src/utils/storage.ts` (`safeStorage`), wrapping reads/writes in `try/catch`, enforcing radix-10 integer parsing (`Number.parseInt(val, 10)`), and clamping bounds so private browsing or corrupted entries never crash boot.
- **Legacy key compatibility:** Historical keys (`blockBlastHighScore`, `blockBlastPlayerName`) are maintained or migrated gracefully so returning players never lose scores.
- **Cloud reconciliation:** On sign-in, cloud progress is fetched *before* enabling cloud writes to prevent overwriting returning users' progress with fresh local defaults. Writes are debounced to minimize Firestore write volume.

### 2.3 Security & Firestore Rules Model (`firestore.rules`)
- `/leaderboard/{entryId}`: Publicly readable with bounded query limits (`limit <= 10` for list queries); **all client writes are denied** (`allow write: if false`). New personal scores stay local on the player's device.
- `/users/{userId}`: Strictly private to `request.auth.uid == userId`.
  - Schema locked to exactly `['name', 'xp', 'blocksPlaced']`.
  - Validated name length/pattern, bounded non-negative integers, monotonic non-decreasing `xp` and `blocksPlaced` on update.
  - Owner `delete` is permitted so players can execute self-service account deletion from **Settings → Delete Account Data**.
- All other paths default to deny.

### 2.4 Design System & Typography
- Canonical default theme is **`space`** (`#13162a` deep indigo), with 5 additional themes (`wood`, `pastel`, `neon`, `ice`, `pink`) controlled via `[data-theme="..."]` CSS custom properties in `src/index.css`.
- Typography (`Outfit`) is **self-hosted** via `@fontsource/outfit`, eliminating render-blocking Google Fonts CSS requests and third-party IP leakage.
- All animations respect `@media (prefers-reduced-motion: reduce)`, interactive elements maintain WCAG AA contrast and `>= 44×44px` tap targets, and notch/safe areas use `viewport-fit=cover` + `env(safe-area-inset-*)`.

### 2.5 Audio Lifecycle
- `src/utils/sounds.ts` synthesizes lightweight procedural SFX (`playPop`, `playCrush`, `playCombo`) via Web Audio `AudioContext` — no large audio asset files are bundled.
- Handles autoplay-policy promise rejections safely and suspends/resumes `AudioContext` cleanly on `visibilitychange`.

---

## 3. Platform & Integration Notes

### 3.1 Ad-Hook Placeholder (5-Second Bonus / Revive Countdown)
- The **Free Last Chance (Revive)** and **Bonus Power-Up** flows currently run a 5-second preparation countdown (`isPreparingBonus` / `bonusTimer`) before granting the free clear or power-up.
- **Important:** This countdown is an intentional **rewarded-ad integration hook** for future mobile store monetization. **No third-party ad SDK is currently integrated.**
- Before replacing this countdown with a real ad SDK (e.g., AdMob / AppLovin):
  1. Update `public/privacy.html` (TR & EN sections),
  2. Update Google Play **Data Safety** and **App Content / Ads** declarations,
  3. Add CMP/UMP consent flow for EEA/UK users.

### 3.2 Web (Vite) vs. Capacitor Android — Google Sign-In
- On **Web**, `signInWithGooglePopup()` uses Firebase Auth's `signInWithPopup(auth, googleProvider)`.
- On **Capacitor Android WebView**, browser popups are restricted by Google OAuth policies (`disallowed_useragent` / blocked popup windows). `isNativeCapacitor()` detects native WebView execution so the UI can guide/guard appropriately until native Google Auth is wired.
- To enable full Google Sign-In on Android production builds, integrate a native Capacitor Firebase Auth / Google Credential Manager plugin and supply `android/app/google-services.json`. See [docs/ANDROID_RELEASE.md](./docs/ANDROID_RELEASE.md).

### 3.3 Legacy Service Worker Cleanup
- `index.html` retains a tiny, silent, **non-reloading** `cleanupLegacyBlokzaWorker()` script (`localStorage` guard `blokza-cache-reset-20260628`) that unregisters any legacy service workers from earlier deployments without forcing `window.location.reload()`.
- Once all legacy cached clients have aged out, this inline script can be safely removed.

---

## 4. Testing Strategy

- **Unit & Component Tests (`npm test`):** Vitest + jsdom + React Testing Library covering core game logic, seeded RNG, daily/weekly quests, local leaderboard merging, score safety, theme resolution, and UI components.
- **Firestore Security Rules Tests (`npm run test:rules`):** Node test runner + `@firebase/rules-unit-testing` running against the local Firestore emulator (`firebase.json` port `8182`) verifying positive and negative authorization, schema validation, monotonic updates, owner deletion, and query limits.
- **Static Quality Gates:** `npm run lint` (Oxlint) and `npm run typecheck` (`tsc -b --noEmit` with `strict: true`), enforced automatically in `.github/workflows/ci.yml`.
