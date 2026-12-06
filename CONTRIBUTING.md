# Contributing to Moglog Web & Companion Extension

Thank you for your interest in contributing to Moglog! Moglog’s source is publicly viewable on GitHub under the **Moglog Public Source License 1.0** (see [LICENSE](LICENSE)). Bug reports, feature suggestions, and pull requests are welcome.

## Reporting Bugs & Suggesting Features

- **Bug Reports & Feature Requests:** Open an issue in this repository with clear reproduction steps, browser/OS details, and screenshots or console logs where helpful.
- **Security Vulnerabilities:** Please report security issues privately as described in [SECURITY.md](SECURITY.md).

## Local Setup & Testing

### Run Locally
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

## Submitting a Pull Request

1. Fork this repository on GitHub and clone your fork locally.
2. Create a focused branch from `main` for your change.
3. Make your changes and verify that `npm run build` and the extension tests pass.
4. Commit your changes with clear, descriptive commit messages.
5. Push your branch to your fork and open a Pull Request against `tshivaneshk/moglog-web:main`, describing what changed and why.

## Contributor License & Ownership

By submitting a pull request or other contribution to Moglog, you confirm that:
1. You have the legal right and authority to submit your changes.
2. Your contribution is your original work (or you have obtained all necessary rights and permissions to submit it).

You retain copyright ownership of your contributions. By submitting a contribution, you grant **T Shivanesh Kumar (SKECH)** a worldwide, perpetual, irrevocable, royalty-free, nonexclusive copyright license to use, reproduce, modify, distribute, and sublicense your contributions as part of Moglog (including under the Moglog Public Source License 1.0 or future licensing terms).
