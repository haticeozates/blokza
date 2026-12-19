# Contributing to Blokza

Thank you for contributing to Blokza! Keeping the codebase lean, accessible, and store-ready is our top priority.

---

## 1. Local Setup

```bash
npm ci
npm run dev
```

If you need a separate Firebase project during development, copy `.env.example` to `.env.local` and fill in your staging `VITE_FIREBASE_*` values. Never commit `.env*` files, keystores, or service account JSON files.

---

## 2. Branching & Commit Conventions

- Create short-lived feature/fix branches from `main` (e.g., `feat/keyboard-board-nav`, `fix/theme-contrast`).
- Write atomic commits following **Conventional Commits**:
  - `feat:` new player-facing feature
  - `fix:` bug or accessibility/security fix
  - `perf:` bundle size, runtime, or rendering improvement
  - `docs:` documentation, legal pages, or runbooks
  - `test:` unit, component, or Firestore rules tests
  - `chore:` tooling, dependencies, or hygiene cleanup

---

## 3. Coding & Quality Standards

### TypeScript & React
- `strict: true` is enforced in `tsconfig.app.json`. Avoid `any`, unsafe non-null assertions (`!`), and silent empty `catch {}` blocks.
- Keep `src/App.tsx` slim by extracting domain state into custom hooks (`src/hooks/`) and reusable UI into components (`src/components/`).
- Never import `firebase/*` at top level in initial-load modules — always go through lazy helpers in `src/utils/firebase.ts`.
- Use `safeStorage` (`src/utils/storage.ts`) instead of calling `localStorage` or `parseInt` directly.
- Add concise **TSDoc (`/** ... */`)** comments to exported functions, hooks, and types. Write code comments in English.

### Localization (i18n)
- **All player-facing copy** (labels, buttons, aria-labels, toasts, modals) MUST live in `src/utils/i18n.ts` in both `tr` and `en`.
- Do **not** add hardcoded strings or inline `lang === 'tr' ? ... : ...` ternaries inside components.
- Avoid embedding raw HTML tags inside translation strings (`dangerouslySetInnerHTML`); use JSX composition instead.

### Design, Accessibility & Brand Hygiene
- Official brand spelling is **Blokza** (`BLOKZA` in uppercase wordmarks — never `Blockza` or `Block Blast`).
- Verify WCAG AA contrast (`>= 4.5:1` body text, `>= 3:1` large text/UI) across **all 6 themes** (`space`, `wood`, `pastel`, `neon`, `ice`, `pink`).
- Ensure all interactive controls have visible `:focus-visible` outlines, keyboard accessibility, and `>= 44×44px` tap targets.
- Keep dialogs accessible (`role="dialog"`, `aria-modal="true"`, Escape to close, focus management).
- Respect `@media (prefers-reduced-motion: reduce)`.
- Never commit starter template assets, `.DS_Store` files, or duplicate unoptimized images.

### Privacy & Legal Parity
- Any change to data collection, Firestore schema, third-party SDKs, or external network requests MUST include corresponding updates to **both** Turkish and English sections of `public/privacy.html` (and `public/account-deletion.html` if account handling changes).

---

## 4. Pre-PR Verification Checklist

Before opening a pull request, run:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

If you modified `firestore.rules`, also run:

```bash
npm run test:rules
```

GitHub Actions (`.github/workflows/ci.yml`) automatically runs lint, typecheck, tests, and build on every push and pull request to `main`.
