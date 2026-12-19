# Changelog

All notable changes to **Blokza** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.0.0] — 2026-12-20

### Added
- **PWA & SEO Assets:** Added `public/manifest.webmanifest`, `public/robots.txt`, `public/sitemap.xml`, real PNG icons (`public/favicon.png` 64×64, `public/pwa-192x192.png`, `public/pwa-512x512.png`), and branded `1200×630` `public/og-image.png`.
- **Legal & Play Store Compliance:** Added bilingual `public/account-deletion.html` guide and in-app **Delete Account Data** support to satisfy Google Play Data Safety, GDPR, and KVKK requirements.
- **Documentation & CI/CD:** Added `ARCHITECTURE.md`, `CONTRIBUTING.md`, `CHANGELOG.md`, `SECURITY.md`, `.env.example`, `docs/ANDROID_RELEASE.md`, `vercel.json`, and `.github/workflows/ci.yml`.
- **Self-Hosted Typography:** Bundled `Outfit` via `@fontsource/outfit`, removing external Google Fonts network dependencies.
- **Safe Storage & Lazy Firebase:** Added `src/utils/storage.ts` (`safeStorage`) and true dynamic-import Firebase boundary (`src/utils/firebase.ts`) so guest players download 0 KiB of Firebase on startup.

### Changed
- **Default Theme & Branding:** Standardized canonical default theme to **`space`** (`#13162a`) and unified branding to **Blokza** across UI, metadata, and legal pages.
- **Privacy Policy (`public/privacy.html`):** Redesigned in dark Blokza theme (`#13162a`), fixed Turkish diacritics, added `<section lang="en">`, and achieved 100% TR/EN factual parity with `firestore.rules` and self-hosted fonts.
- **Startup Performance:** Removed unconditional `window.location.reload()` from legacy service worker cleanup in `index.html`.
- **Android Hardening:** Set `android:allowBackup="false"`, enabled R8 shrinking (`minifyEnabled true`, `shrinkResources true`) in release builds, aligned `versionName "1.0.0"` with `package.json`, and fixed `ExampleInstrumentedTest` package assertion to `com.blokza.game`.
- **Security Rules & Tests:** Hardened `firestore.rules` (bounded `leaderboard` reads, strict `users/{uid}` validation, monotonic progress, owner deletion) and expanded `tests/firestore-rules.mjs`.

### Removed
- Deleted corrupted `public/bgm.mp3` (S3 XML error stub), orphaned `public/sw.js` and `public/registerSW.js`, unused Vite starter leftovers (`src/App.css`, `src/assets/hero.png`, `src/assets/react.svg`, `src/assets/vite.svg`, `public/favicon.svg`, `public/icons.svg`), unused SVG PWA duplicates, and stale `.DS_Store` files inside Android web assets.

---

## [0.1.0] — 2026-06-30

### Added
- Initial web release candidate of Blokza: 8×8 block puzzle engine, 6 themes, daily quests, weekly challenges, local + archived leaderboard, optional Google Sign-In, bilingual TR/EN support, and Capacitor Android project scaffold.
