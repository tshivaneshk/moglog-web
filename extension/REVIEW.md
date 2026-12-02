# Moglog Companion: engineering review (v1.2.7 -> v2.0.0)

## Findings in v1.2.7
| # | Severity | Finding | Fix in v2 |
|---|---|---|---|
| 1 | High | Storage read-modify-write race: 25 concurrent events kept only 1 (reproduced). Multiple frames report at once. | Single serial queue for all state changes |
| 2 | High | Episode logged the moment a page is detected, even at 0% or on a detail page (confidence >= 0.9 alone triggered it) | Decision engine: log after ~2 min of real playback (or instant / 85% by choice) |
| 3 | High | Per-tab detection kept in service-worker memory; MV3 workers sleep, so state is lost | Kept in `storage.session` |
| 4 | Med | `tabs` permission contradicts README privacy claims | Replaced with `activeTab` |
| 5 | Med | Title bug: any "- Max...", "- Plex..." in a title was cut off (suffix regex had no word boundary) | `\b` added |
| 6 | Med | Exact-host approvals: `netflix.com` vs `www.netflix.com`, player subdomains not covered | Site-wide approval (`*.domain`) |
| 7 | Med | Iframe filter matched substrings ("ads" blocked "downloads") | Proper host-label blocklist |
| 8 | Med | Heavy DOM walk 11x every 2 s per frame, also in background tabs | One player-root walk, 3 s visible / 5 s hidden, light mode when hidden |
| 9 | Med | Orphaned content scripts throw forever after extension reload | Self-shutdown |
| 10 | Low | Bridge version hardcoded 1.2.0; focus+visibility double push | Real manifest version; 400 ms debounce |
| 11 | Low | 512px 243 KB icon declared as 128; no 16/32/48 | Proper icon set |
| 12 | Low | Popup: `autoLogEnabled` and history stored but no UI; README mentions an add-site box that did not exist; dead CSS | Full popup redesign |
| 13 | Low | Message handlers did not verify the sender | Sender checks per message type |

## UX in v2
Three tabs (Now / Activity / Settings), live progress meter toward logging, Log now, Edit-before-log for misdetections, manual log, Undo, pause switch, queue visibility with Moglog Web connection status, add/remove sites, log-timing choice, dark mode, keyboard and screen-reader support, reduced motion.

## Not verifiable from the zip (check in Moglog-Web)
- Web must dedupe by event `id` (the bridge can resend until ACK) and handle `progressPct` below 100.
- v2 can log later than v1 by default; confirm the web UI wording ("watched") fits.
- Parser ambiguity remains: "Part N" vs season, and bare "- 12" patterns are heuristic.

## Suggested next steps
Per-show "never track" list, chrome.alarms retry nudge, options page for export/import, Chrome Web Store listing assets, E2E tests with Playwright against real sites.
