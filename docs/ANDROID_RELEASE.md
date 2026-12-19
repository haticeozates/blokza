# Android & Google Play Release Runbook

This runbook covers building, signing, verifying, and publishing **Blokza** (`com.blokza.game`) to Google Play using Capacitor 8.

---

## 1. Prerequisites

- **Node.js 22+** & **npm 10+**
- **JDK 17 or 21** (`java -version`)
- **Android Studio** with **Android SDK 36** (`compileSdkVersion = 36`, `targetSdkVersion = 36`, `minSdkVersion = 24`)
- Access to the **Blokza Upload Keystore** (`blokza-upload-key.jks`) and signing properties

---

## 2. Signing Key & Secret Hygiene (CRITICAL)

> **Never commit or archive signing keys inside the source repository.**

Although `.gitignore` excludes `android/keystore/` and `android/key.properties`, keeping them inside the repository folder creates a risk of accidental leakage whenever the folder is zipped, synced, or backed up.

### Recommended Setup
1. Move `blokza-upload-key.jks` to a dedicated secure directory **outside** the repo (e.g., `~/.secrets/blokza/blokza-upload-key.jks`, permissions `chmod 600`).
2. Maintain an **encrypted offline backup** (e.g., password manager vault + encrypted external drive) of both the `.jks` file and its passwords/alias. Losing the upload key requires a Play Console key reset.
3. Point `android/key.properties` (local-only, never committed) to that external path, or inject credentials via CI secrets during automated builds:
   ```properties
   storePassword=REPLACE_ME
   keyPassword=REPLACE_ME
   keyAlias=upload
   storeFile=/absolute/path/outside/repo/blokza-upload-key.jks
   ```
4. Never ship `.DS_Store` files or stale hashed bundles inside `android/app/src/main/assets/public/`. Always use `npm run android:sync`.

---

## 3. Firebase & Google Sign-In on Android

### `google-services.json`
`android/app/build.gradle` conditionally applies `com.google.gms.google-services` when `android/app/google-services.json` is present.
- Download `google-services.json` from Firebase Console (for package `com.blokza.game`) when enabling native Firebase SDKs, and add it to `.gitignore` / CI secrets if you prefer not committing project config.
- Register both your **debug** and **Google Play App Signing SHA-1 / SHA-256** fingerprints in Firebase Console.

### Native Google Sign-In Caveat
- Firebase Web `signInWithPopup` is blocked inside Android WebViews by Google's OAuth security policy.
- Before promoting Google Sign-In inside the Android app, wire a native Capacitor auth bridge (such as `@capacitor-firebase/authentication` or `@capgo/capacitor-social-login` using Android Credential Manager) and connect it to Firebase Auth's `signInWithCredential`.

---

## 4. Version Bump Checklist

Always update versions in lockstep before every Play Store upload:

1. **`package.json`**: update `"version": "X.Y.Z"`
2. **`android/app/build.gradle`**:
   - Increment `versionCode` by `+1` (must strictly increase for every Play Console upload)
   - Match `versionName "X.Y.Z"` to `package.json`
3. **`CHANGELOG.md`**: document all player-facing and security changes under `[X.Y.Z]`

---

## 5. Build & Sync Steps

### 5.1 Verify Web Bundle & Tests
```bash
npm ci
npm run lint
npm run typecheck
npm test
```

### 5.2 Clean-Sync Web Assets into Android
Always use `npm run android:sync` (which deletes `android/app/src/main/assets/public/` before rebuilding and copying, preventing stale chunk accumulation and `.DS_Store` pollution):

```bash
npm run android:sync
```

### 5.3 Build Signed Release App Bundle (`.aab`)
```bash
cd android
./gradlew clean bundleRelease
```

The signed release artifact is written to:
`android/app/build/outputs/bundle/release/app-release.aab`

### 5.4 Verify Release Minification & Smoke Test
Release builds have **`minifyEnabled true`** and **`shrinkResources true`** (`android/app/build.gradle`) plus **`android:allowBackup="false"`** (`AndroidManifest.xml`).

Always install and test the release build on a physical device or emulator before uploading:
```bash
cd android
./gradlew assembleRelease
# Install and verify: board drag/drop, themes, audio, privacy page, offline launch
```

Also run Android instrumented tests when changing native config:
```bash
cd android
./gradlew connectedAndroidTest
```
(`ExampleInstrumentedTest` verifies `applicationId` is `com.blokza.game`.)

---

## 6. Google Play Console Pre-Submission Checklist

- [ ] **Privacy Policy URL** set to `<production-domain>/privacy.html` (and matches `public/privacy.html` bundled in the AAB).
- [ ] **Account Deletion URL** set in **App Content → Data Safety** to `<production-domain>/account-deletion.html`.
- [ ] **Data Safety Form** matches `public/privacy.html`:
  - Guest play: no personal data collected.
  - Optional Google Sign-In: account auth + `name`, `xp`, `blocksPlaced` stored in Firebase; encrypted in transit; user can delete data in-app (`Settings → Delete Account Data`) or via web request.
  - No third-party ads or IAP in `1.0.0` (update before wiring any ad SDK to the 5-second bonus hook).
- [ ] **Ads Declaration:** Set to "No, my app does not contain ads" for `1.0.0` (must be flipped to "Yes" before shipping any rewarded-ad SDK).
- [ ] **Target API:** Verify `targetSdkVersion = 36` meets current Google Play target API requirements.
- [ ] **Tag release in Git:** `git tag v1.0.0 && git push origin v1.0.0`.
