# Moglog Companion v2.0 (Manifest V3)

Opt-in, zero-credential episode tracker for Chrome, Edge and Brave. Works on any streaming site you approve.

## Install
1. Open `chrome://extensions`, enable Developer mode, click Load unpacked, select this folder.
2. Open a streaming site, click the Moglog icon, tap **Track this site**.
3. Watch. Open Moglog Web: queued episodes sync automatically.

## Privacy
- Permissions: `storage`, `scripting`, `activeTab`. No `tabs`, cookies, history or webRequest.
- Runs only on sites you approve (optional host permissions). Stores hostname, title, season, episode only.
- Web sync uses origin-checked postMessage; background accepts messages only from the right sender.

## Tests
    node tests/parser.test.mjs && node tests/engine.test.mjs && node tests/background.test.mjs
