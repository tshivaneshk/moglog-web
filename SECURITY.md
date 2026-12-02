# Security Policy

## Supported Versions

| Version | Component | Supported |
| ------- | --------- | --------- |
| 3.2.x   | Moglog Web (PWA) | Yes |
| 2.0.x   | Moglog Companion Extension (MV3) | Yes |
| < 3.2.0 | Legacy Web / Extension | No |

## Security Architecture

- **Web Crypto On-Device Vault:** Local library records and secrets (TMDB credential, backup passphrase) are sealed in IndexedDB using non-extractable `AES-256-GCM` `CryptoKey`s, with optional `PBKDF2-HMAC-SHA256` (600,000 iterations) passcode lock, exponential lockout, auto-lock timer, and tab-blur privacy veil.
- **Cross-Platform Encrypted Backups (`.moglog`):** Binary-compatible `MOGLOG_ENC_V1` envelopes (`PBKDF2-HMAC-SHA256` + `AES-256-GCM` + UID-bound AAD) shared across Android, iOS, and Web.
- **Strict HTTP Security Headers:** Enforces `Content-Security-Policy` (`script-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`), `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, and self-hosted fonts (zero third-party font/CDN requests).
- **Least-Privilege Companion Extension:** Uses Manifest V3 `activeTab` + opt-in per-site permissions (`optional_host_permissions`), never requests `cookies`, `history`, or `webRequest`, strips URL paths/queries locally, and syncs via a strict origin-verified `postMessage` bridge.

## Reporting a Vulnerability

Please **do not** disclose security vulnerabilities in public GitHub issues.

Report vulnerabilities privately via **GitHub Security Advisories**:
- [github.com/tshivaneshk/moglog-web/security/advisories/new](https://github.com/tshivaneshk/moglog-web/security/advisories/new)

We acknowledge security reports within 72 hours and coordinate fixes before public disclosure.
