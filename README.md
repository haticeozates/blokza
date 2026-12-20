# Blokza (`v1.2.0`)

> **TR:** Renkli blokları 8×8 tahtaya yerleştir, satır ve sütunları kır, kombolarla rekorunu büyüt.
> **EN:** A fast, accessible 8×8 block puzzle game built with **React 19**, **TypeScript 6**, **Vite 8 (Rolldown)**, **Firebase** (lazy-loaded Auth + Firestore), and **Capacitor 8** (Android).

---

## Features / Özellikler

- **Multiple Game Modes:** Classic 8×8 endless puzzle with deterministic friend challenges (`?challenge=<seed>&score=<score>`), **Daily Board**, **60s Arcade Blitz (`60s Hızlı`)** with `+3s` line bonuses & Wordle-style result sharing, and **12 Handcrafted Mini Puzzles (`12 Bulmaca`)** mathematically verified via DFS solver.
- **Tactile Gameplay & Accessibility:** Pointer + keyboard-accessible placement, 1-step **Undo (`Geri Al`, `Z` / `Ctrl+Z`)**, animated score count-up (`useAnimatedNumber`), multi-line celebration banners, **Classic / Crystal** block styles, and **Colorblind Symbol Mode** (`◆ ● ▲ ■ ★ ✚` high-contrast SVG overlays).
- **6 High-Contrast Themes:** Canonical default **`space`** (`#13162a` deep indigo), plus `wood`, `pastel`, `neon`, `ice`, and `pink` (`>= 5.70:1` contrast across all 6 themes). Self-hosted `Outfit` typography (`@fontsource/outfit`) with zero external font tracking.
- **Local-First Progression & Retention:** Daily quests, weekly challenges, **8 Lifetime Achievements (`Başarımlar`)**, **7-Day Daily History Calendar** + automatic **Weekly Streak Freeze**, unlockable themes and badges, plus local device leaderboard + read-only global archive + practice target rivals.
- **Zero-Overhead Optional Cloud Sync:** Guest players download **0 KiB of Firebase** on startup. Optional Google Sign-In syncs only `{ name, xp, blocksPlaced }` to private `users/{uid}` documents with hardened Firestore rules and in-app account deletion.
- **Bilingual (TR / EN) & Offline PWA:** Full Turkish and English localization (`264` keys, 0 unused), production offline service worker (`public/sw.js`), reactive install prompt (`usePwaInstall`) & offline indicator badge, installable `manifest.webmanifest`, optimized PNG icons, and bilingual legal pages (`/privacy.html`, `/account-deletion.html`).

---

## Quick Start / Hızlı Başlangıç

### Prerequisites
- **Node.js 22+** and **npm 10+**
- *(Optional, for Firestore rules tests)* **Firebase CLI** + **Java 17+** (for the local Firestore Emulator)
- *(Optional, for Android builds)* **Android Studio** + **JDK 17/21** + **Android SDK 36**

### Setup & Run
```bash
# 1. Install dependencies
npm ci

# 2. (Optional) Configure a custom Firebase project for local/staging builds
cp .env.example .env.local

# 3. Start local development server
npm run dev
```

---

## NPM Scripts

| Command | Description |
|---|---|
| `npm run dev` | Starts Vite development server with HMR. |
| `npm run build` | Runs TypeScript project build (`tsc -b`) and creates production bundle in `dist/`. |
| `npm run preview` | Serves the built `dist/` bundle locally for production verification. |
| `npm run lint` | Lints source files with **Oxlint** (`.oxlintrc.json`). |
| `npm run typecheck` | Runs strict TypeScript checks without emitting files (`tsc -b --noEmit`). |
| `npm test` | Executes Vitest unit and component tests (`vitest run` — 140 tests across 31 files). |
| `npm run test:rules` | Runs Firestore Security Rules integration suite (`tests/firestore-rules.mjs`) against the local Firestore emulator. |
| `npm run android:sync` | Cleans stale Android web assets, rebuilds `dist/`, and copies fresh assets into `android/` via Capacitor. |

---

## Architecture Overview

See [ARCHITECTURE.md](./ARCHITECTURE.md) for full details.

```text
blokza-release-source/
├── public/                     # Static PWA icons, OG image, manifest, robots, sitemap, privacy & deletion pages
├── src/
│   ├── components/             # Lazy modals & UI panels (Leaderboard, Quests, Settings, ErrorBoundary, etc.)
│   ├── hooks/                  # Extracted gameplay, audio, and persistence hooks
│   ├── types/                  # Shared domain TypeScript interfaces (zero `any`)
│   ├── utils/                  # Pure game logic, i18n, lazy Firebase client, safeStorage, sounds, quests
│   ├── App.tsx                 # Top-level shell
│   └── index.css               # Design tokens & responsive, reduced-motion-safe styles
├── tests/firestore-rules.mjs   # Firestore Security Rules automated test suite
├── firestore.rules             # Hardened Cloud Firestore rules (private users/{uid}, read-only leaderboard)
├── android/                    # Capacitor 8 Android native project (com.blokza.game)
├── docs/ANDROID_RELEASE.md     # Android signing, Play Store, and release runbook
└── vercel.json                 # Production HTTP security headers & SPA rewrites
```

---

## Legal, Privacy & Store Compliance

- **Privacy Policy (TR/EN):** `/privacy.html` ([public/privacy.html](./public/privacy.html))
- **Account & Data Deletion (TR/EN):** `/account-deletion.html` ([public/account-deletion.html](./public/account-deletion.html))
- **Audio & Font Credits (CC0 / OFL):** [CREDITS.md](./CREDITS.md)
- **Security Policy:** [SECURITY.md](./SECURITY.md)

---

## Release Checklist

1. Run full verification:
   ```bash
   npm run lint && npm run typecheck && npm test && npm run build
   ```
2. Run Firestore rules verification (when rules change):
   ```bash
   npm run test:rules
   ```
3. Keep versions synchronized across `package.json` (`version`) and `android/app/build.gradle` (`versionName` & incremented `versionCode`).
4. Update `CHANGELOG.md` and tag the release (`git tag vX.Y.Z`).
5. **Custom Domain Migration Note:** When moving from the default Vercel URL (`block-blast-clone-olive.vercel.app`) to a custom brand domain, update `index.html` (`canonical`, `og:url`, `og:image`, `twitter:image`), `public/robots.txt`, `public/sitemap.xml`, and Firebase Auth Authorized Domains.
6. For Google Play builds, follow [docs/ANDROID_RELEASE.md](./docs/ANDROID_RELEASE.md).
