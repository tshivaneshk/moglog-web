# Moglog Web & PWA (`Moglog-Web`)

An exact cross-platform Web & Progressive Web App (PWA) clone of **Moglog 2.0** (`com.skech.moglog`) built with **React 19, TypeScript, Vite, IndexedDB (`idb-keyval`), Web Crypto API (`SubtleCrypto`), and Firebase Auth / Cloud Firestore**.

Designed to run natively on **iPhone / iPad (iOS Safari Add to Home Screen), Android, Desktop, and Smartwatch browsers**, sharing the exact same Firebase Cloud Sync and `.moglog` encrypted backup format as the Android application.

---

## Key Features & Cross-Platform Compatibility

- **iOS-Native Design System**: True dark (`#000000` / `#1C1C1E` / `#2C2C1E`) and light (`#F2F2F7` / `#FFFFFF`) palettes, `#30D158` accent, frosted translucent top/bottom bars, segmented controls, and spring press physics.
- **Responsive Across All Form Factors**:
  - **Mobile Portrait**: Collapsing large titles, 2/3/4-column poster grids, and bottom sheets.
  - **Landscape & Desktop**: Dedicated 2-pane show detail layout, `1x4` summary metrics + side-by-side charts in Stats, and inline search + segmented filter controls.
  - **Smartwatches (`< 320px`)**: Compact single-column cards and icon-only navigation bar.
- **100% Binary-Compatible E2E Encryption**:
  - Uses Web Crypto API (`PBKDF2-HMAC-SHA256` with `600,000` iterations + `AES-256-GCM` with `moglog-backup:v1:uid=<uid>` AAD) in `src/services/cryptoEnvelope.ts`.
  - Encrypted `.moglog` files and E2E Firestore cloud backups created on Android can be decrypted on Web/iPhone and vice versa.
- **Custom Profile Photo & Display Name Sync**:
  - Client-side `256x256` square center-crop & JPEG compression synced to `/users/{uid}` in Firestore.
- **Web Security Hardening**:
  - Strict `Content-Security-Policy`, `Strict-Transport-Security (HSTS)`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy` pre-configured in `vercel.json`.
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
