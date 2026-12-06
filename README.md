<div align="center">

<img src="public/Logo2.png" alt="Moglog Logo" width="96" />

<h1>Moglog Web &amp; Companion Extension</h1>

<p>
  <strong>A private, local-first screening room &amp; TV/drama/anime tracker for the Web — plus the Manifest V3 Browser Auto-Tracker Extension.</strong><br/>
  Engineered by <strong>SKECH by T Shivanesh Kumar</strong>.
</p>

<p>
  <a href="https://moglog-web.vercel.app"><img src="https://img.shields.io/badge/Live%20Web%20App-moglog--web.vercel.app-9C5210?style=flat-square" height="26" alt="Live Web App" /></a>&nbsp;
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Moglog%20Public%20Source%201.0-blue.svg?style=flat-square" height="26" alt="License: Moglog Public Source License 1.0" /></a>&nbsp;
  <a href="SECURITY.md"><img src="https://img.shields.io/badge/Security-Policy-2E7D52.svg?style=flat-square" height="26" alt="Security Policy" /></a>&nbsp;
  <a href="https://buymeacoffee.com/tshivaneshk"><img src="https://img.shields.io/badge/Buy%20Me%20a%20Coffee-FFDD00?style=flat-square&logo=buymeacoffee&logoColor=black" height="26" alt="Buy Me a Coffee" /></a>
</p>

</div>

---

## Moglog Ecosystem

| Platform | Repository / Link |
| --- | --- |
| **Web App (PWA)** | [moglog-web.vercel.app](https://moglog-web.vercel.app) *(this repo)* |
| **Browser Auto-Tracker (MV3)** | [`extension/`](extension/) · [Setup Guide](https://moglog-instructions.vercel.app/extension) |
| **Android & iOS App (Flutter)** | [`tshivaneshk/moglog-flutter`](https://github.com/tshivaneshk/moglog-flutter) |
| **Mobile Releases (APK & IPA)** | [`tshivaneshk/Moglog-Releases`](https://github.com/tshivaneshk/Moglog-Releases/releases/latest) |
| **Documentation & Guides** | [moglog-instructions.vercel.app](https://moglog-instructions.vercel.app) |

---

## Key Highlights

- **Private Screening Room UI:** Editorial typography (self-hosted Instrument Serif, Hanken Grotesk & Geist Mono), Booth Dark & Paper Light palettes, Command Palette (`Ctrl/Cmd + K`), and responsive Index Rail / Mobile Dock.
- **Web Crypto Vault & Zero-Knowledge Backups:** Non-extractable `AES-256-GCM` IndexedDB sealing, optional `PBKDF2-HMAC-SHA256` (600,000 iterations) passcode lock, tab-blur privacy veil, and `.moglog` encrypted archive parity with Android & iOS.
- **Real-Time Bidirectional Cloud Sync & Watch Circle:** Instant Firestore reconciliation across Web, Android, and iPhone, plus private invite-code Watch Circle sharing.
- **Moglog Companion Browser Extension (`v2.0.0`):** Opt-in Manifest V3 auto-tracker (`extension/`) with a smart watch-session engine (`Engaged`, `Instant`, `Finished`), automatic library show addition, and 56 automated unit/integration tests.

---

## Quick Start

```bash
git clone https://github.com/tshivaneshk/moglog-web.git
cd moglog-web
npm install
npm run dev
```

### Build & Run Extension Tests
```bash
npm run build
node extension/tests/parser.test.mjs
node extension/tests/engine.test.mjs
node extension/tests/background.test.mjs
```

---

## Support

Moglog is **100% free and ad-free**.
- **Buy Me a Coffee:** [buymeacoffee.com/tshivaneshk](https://buymeacoffee.com/tshivaneshk)

## Security & License

- See [SECURITY.md](SECURITY.md) for security architecture and private vulnerability reporting.
- Moglog’s source is publicly viewable on GitHub under the **Moglog Public Source License 1.0** — see [LICENSE](LICENSE). Earlier versions distributed under the MIT License retain their previously granted MIT permissions.
- Bug reports, feature suggestions, and pull requests are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).
- Uses the TMDB API but is not endorsed or certified by TMDB.
