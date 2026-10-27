# Moglog Web & PWA (`Moglog-Web`)

A modern, fast, cross-platform Web & Progressive Web App (PWA) companion for **Moglog** (`com.skech.moglog`) built with **React 19, TypeScript, Vite, IndexedDB (`idb-keyval`), Web Crypto API (`SubtleCrypto`), and Firebase Auth / Cloud Firestore**.

Designed to run natively across **Android, iPhone / iPad, Desktop, and Smartwatch browsers**, sharing the exact same Firebase Cloud Sync and `.moglog` encrypted backup format as the Android application.

---

## Key Features & Cross-Platform Compatibility

- **Modern Clean Design System**: True dark (`#000000` / `#1C1C1E` / `#2C2C2E`) and light (`#F2F2F7` / `#FFFFFF`) palettes, `#30D158` accent, frosted translucent top/bottom bars, segmented controls, dynamic poster accent tinting, and fluid spring physics.
- **Dedicated Clean URL Routing**:
  - Full browser history navigation: `/home`, `/discover`, `/stats`, `/circle`, `/settings`, `/settings/account`, `/settings/appearance`, `/settings/advanced`, `/detail/:id`, and `/recycle-bin`.
  - Directory enumeration & crawler protection (`dirsearch`/`gobuster` defense): strict path whitelisting that safely normalizes unauthorized requests to `/home` without leaking server traces.
- **Watch Circle & Taste Blend (`/circle`)**:
  - Connect with friends using 6-character pass codes with one-tap clipboard paste.
  - Mutual friend linking, real-time **Taste Blend %** compatibility score, and live side-by-side **Co-Watch Races**.
  - Interactive emoji nudges (`👀`, `🍿`, `🔥`, `⚡`, `❤️`) with one-tap dismiss and friend removal confirmation sheets.
- **Selective Show Privacy**:
  - Selectively hide sensitive or personal shows from your Watch Circle directly from the Show Details sheet while keeping them in your library.
- **Samsung One UI Settings Architecture**:
  - Top hero account banner with avatar, display name, and quick navigation to dedicated subpages (**Account & Sync**, **Appearance**, **Advanced & Storage**).
  - 2-step destructive account deletion safeguards and safe sign-out prompts.
- **Desktop Mouse Wheel Scrolling**:
  - Native, frictionless mouse wheel scrolling across all desktop browsers with custom slim scrollbars.
- **Responsive Across All Form Factors**:
  - **Mobile Portrait**: Collapsing headers, 2/3/4-column poster grids, and bottom sheets.
  - **Landscape & Desktop**: Dedicated 2-pane show detail layout, `1x4` summary metrics + side-by-side charts in Stats, and inline search + segmented filter controls.
  - **Smartwatches (`< 320px`)**: Compact single-column cards and icon-only navigation bar.
- **100% Binary-Compatible E2E Encryption**:
  - Uses Web Crypto API (`PBKDF2-HMAC-SHA256` with `600,000` iterations + `AES-256-GCM` with `moglog-backup:v1:uid=<uid>` AAD) in `src/services/cryptoEnvelope.ts`.
  - Encrypted `.moglog` files and E2E Firestore cloud backups created on Android can be decrypted on Web/Desktop and vice versa.
- **Custom Profile Photo & Display Name Sync**:
  - Client-side `256x256` square center-crop & JPEG compression synced to `/users/{uid}` in Firestore.
- **Web Security Hardening**:
  - Strict `Content-Security-Policy`, `Strict-Transport-Security (HSTS)`, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy` pre-configured in `vercel.json`.
  - Strict input validation (`sanitizeImportedDramas`) and URL protocol verification (`sanitizeExternalUrl`).

---

## Local Development

```bash
npm install
npm run dev
```

## Production Build & Deploying to Vercel

```bash
npm run build
```

1. Push this repository (`tshivaneshk/Moglog-Web`) to GitHub.
2. Import `tshivaneshk/Moglog-Web` into [Vercel](https://vercel.com/new) (Framework Preset: **Vite**).
3. In the [Firebase Console](https://console.firebase.google.com/project/moglog-a07ad/authentication/settings) under **Authentication → Settings → Authorized domains**, add your Vercel deployment domain (e.g. `moglog-web.vercel.app`) so Google Sign-In works on your live URL.
