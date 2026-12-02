# Contributing to Moglog Web & Companion Extension

Thank you for contributing to **Moglog Web**!

## Prerequisites
- **Node.js** `>= 20` & `npm`
- A free personal **TMDB API Key** ([setup guide](https://moglog-instructions.vercel.app/obtain-api-key))

## Local Development

```bash
git clone https://github.com/tshivaneshk/moglog-web.git
cd moglog-web
npm install
npm run dev
```

## Verification Before Submitting a PR

1. **Web Typecheck & Production Build:**
   ```bash
   npm run build
   ```
2. **Browser Extension Automated Tests (56 tests):**
   ```bash
   node extension/tests/parser.test.mjs
   node extension/tests/engine.test.mjs
   node extension/tests/background.test.mjs
   ```

Please never commit `.env` files, personal API keys, or credentials, and preserve `src/services/cryptoEnvelope.ts` binary compatibility with Android & iOS.
