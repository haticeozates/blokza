# Security Policy

## Supported Versions

Only the latest release on the `main` branch (`1.0.x`) receives security updates.

---

## Reporting a Vulnerability

If you discover a security or privacy issue in Blokza (including Firestore Security Rules bypasses, XSS/injection flaws, or credential exposure), **please do not open a public issue**.

Report it privately via email:
- **Contact:** `help.blockza@gmail.com`
- **Subject:** `[SECURITY] Blokza — <short description>`
- **Include:** Steps to reproduce, affected files/routes, and potential impact.

We acknowledge reports within **5 business days** and aim to resolve confirmed vulnerabilities within **30 days**.

---

## Security Architecture & Boundaries

### 1. Client-Side Firebase Web Config vs. Secrets
- The `VITE_FIREBASE_*` values in `.env.example` / `src/utils/firebase.ts` are **public Firebase Web App identifiers**, not secret credentials. Security is enforced server-side by **Cloud Firestore Security Rules** (`firestore.rules`) and **Firebase Auth Authorized Domains**.
- True secrets (Android upload keystore `.jks`, `android/key.properties`, service account JSONs, `.env.local`) are excluded via `.gitignore` and must **never** be committed or shared in source archives.

### 2. Cloud Firestore Security Rules (`firestore.rules`)
- `/leaderboard/{entryId}` is read-only for all clients (`allow write: if false`) with bounded list limits (`<= 10`) to prevent collection scraping.
- `/users/{userId}` is strictly isolated to `request.auth.uid == userId`, restricts keys to `['name', 'xp', 'blocksPlaced']`, validates types/ranges, prevents score/progress rollback tampering, and permits self-service deletion by the account owner.
- All other collections are denied by default.

### 3. Web & Mobile Hardening
- **HTTP Headers (`vercel.json`):** `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and restrictive `Permissions-Policy`.
- **Zero External Font Leakage:** Fonts are self-hosted via `@fontsource/outfit`.
- **Android (`AndroidManifest.xml` & `build.gradle`):** `android:allowBackup="false"` prevents unauthorized ADB backup extraction of local WebView data; release builds enable R8 code and resource shrinking (`minifyEnabled true`, `shrinkResources true`).
- **Account Deletion (Play Store / GDPR / KVKK):** Signed-in players can delete their Firestore document and Firebase Auth user directly via **Settings → Delete Account Data** or via `/account-deletion.html`.
