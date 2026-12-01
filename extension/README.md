# Moglog Companion Browser Extension (Manifest V3)

Opt-in, zero-credential episode tracker for Chrome, Edge, and Brave. Supports major OTT platforms (Netflix, Prime Video, Disney+, JioHotstar, Crunchyroll, Viki, YouTube) and **any custom streaming website** you add (such as NetMirror, AnimeIO, HiAnime, DramaCool, etc.).

## Security & Privacy Guarantees
- **Zero default site access:** Uses `optional_host_permissions` (`chrome.permissions.request`) so the extension never runs on any streaming site until you explicitly add or enable that domain.
- **No cookies, logins, or passwords:** Never requests `cookies`, `history`, or `webRequest` permissions. Only reads playback title/episode text and `<video>` progress on approved tabs.
- **No full URLs stored:** Only the clean hostname (e.g. `netmirror.app`) and `title / season / episode` are queued locally in `chrome.storage.local`.
- **Origin-verified sync to Moglog Web:** Uses strict `window.postMessage` origin checks (`window.location.origin`) to sync directly into your unlocked Moglog Web session (which then syncs to Android & iPhone via your existing cloud sync).

## Install Locally (Chrome / Edge / Brave)
1. Open `chrome://extensions` (or `edge://extensions`).
2. Enable **Developer mode** (top right).
3. Click **Load unpacked** and select `Moglog-Web/extension`.
4. Open any streaming site (or paste a domain like `netmirror.app` / `animeio.to` in the popup) and click **Enable**.
5. Open [Moglog Web](https://moglog-web.vercel.app) — queued episodes sync automatically with an Undo toast.

## Run Automated Parser & Security Tests
```bash
node extension/tests/parser.test.mjs
```
