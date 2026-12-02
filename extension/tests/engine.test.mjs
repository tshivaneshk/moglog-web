import assert from 'node:assert/strict';
import '../lib/parser.js';
import '../lib/engine.js';

const E = globalThis.MoglogEngine;
const P = globalThis.MoglogParser;
let n = 0;
const test = (name, fn) => { fn(); n++; };

const det = (title = 'Frieren', season = 1, episode = 5, confidence = 0.95) => ({
  title, normalizedTitle: P.normalizeTitleKey(title), season, episode, confidence, sourceDomain: 'x.com'
});
const rep = (o = {}) => ({ frameId: 0, isTop: true, detected: det(), video: null, playerContext: true, visible: true, ...o });
const vid = (o = {}) => ({ duration: 1400, progressPct: 1, paused: false, shortClip: false, ...o });

// Drive a session forward: `seconds` of 3s polls
function run(session, mode, seconds, mkReport, t0 = 1_000_000) {
  let s = session; let now = t0; let logged = false;
  for (let i = 0; i <= seconds / 3; i++) {
    s = E.applyReport(s, mkReport(i), now);
    if (s && !s.logged && E.evaluate(s, mode).log) { s.logged = true; logged = true; }
    now += 3000;
  }
  return { s, logged, now };
}

test('opening a watch page without playing does NOT log in engaged mode', () => {
  const r = run(null, 'engaged', 300, () => rep({ video: vid({ paused: true }) }));
  assert.equal(r.logged, false);
});

test('engaged: logs after ~2 min of actual playback', () => {
  const r = run(null, 'engaged', 150, (i) => rep({ video: vid({ progressPct: Math.min(100, 1 + i) }) }));
  assert.equal(r.logged, true);
  assert.ok(E.watchedSeconds(r.s) >= 120);
});

test('engaged: does not log at 60s of playback', () => {
  const r = run(null, 'engaged', 60, () => rep({ video: vid() }));
  assert.equal(r.logged, false);
});

test('engaged: short episode (>=25% and >=20s) logs early', () => {
  const r = run(null, 'engaged', 30, () => rep({ video: vid({ duration: 300, progressPct: 30 }) }));
  assert.equal(r.logged, true);
});

test('pre-roll ads (shortClip) never count', () => {
  const r = run(null, 'engaged', 600, () => rep({ video: vid({ duration: 30, shortClip: true }) }));
  assert.equal(r.logged, false);
});

test('instant mode logs on the first report with player context', () => {
  const r = run(null, 'instant', 0, () => rep({ video: vid() }));
  assert.equal(r.logged, true);
});

test('instant mode ignores a detail page with no player evidence and low confidence', () => {
  const r = run(null, 'instant', 0, () => rep({ playerContext: false, detected: det('Show', 1, 1, 0.72) }));
  assert.equal(r.logged, false);
});

test('finished mode waits for 85%', () => {
  let r = run(null, 'finished', 300, () => rep({ video: vid({ progressPct: 50 }) }));
  assert.equal(r.logged, false);
  r = run(null, 'finished', 3, () => rep({ video: vid({ progressPct: 90 }) }));
  assert.equal(r.logged, true);
});

test('cross-origin player (no <video> visible): dwell on a watch page counts when tab is visible', () => {
  const r = run(null, 'engaged', 180, () => rep({ video: null, playerContext: true, visible: true }));
  assert.equal(r.logged, true);
  const hidden = run(null, 'engaged', 600, () => rep({ video: null, playerContext: true, visible: false }));
  assert.equal(hidden.logged, false);
});

test('episode change resets the session and time is not carried over', () => {
  let r = run(null, 'engaged', 90, () => rep({ video: vid() }));
  const before = E.watchedSeconds(r.s);
  assert.ok(before > 60);
  const s2 = E.applyReport(r.s, rep({ detected: det('Frieren', 1, 6), video: vid() }), r.now);
  assert.equal(s2.episode, 6);
  assert.equal(E.watchedSeconds(s2), 0);
  assert.equal(s2.logged, false);
});

test('an iframe frame cannot hijack the episode chosen by the top frame', () => {
  const s1 = E.applyReport(null, rep(), 1000);
  const s2 = E.applyReport(s1, rep({ frameId: 7, isTop: false, detected: det('Ad Banner Show', 1, 1) }), 4000);
  assert.equal(s2.title, 'Frieren');
});

test('multiple frames reporting the same video do not double count time', () => {
  let s = null; let now = 0;
  for (let i = 0; i < 20; i++) { // 60s, but both the top frame (no video) and the player frame report each tick
    s = E.applyReport(s, rep({ video: null }), now);
    s = E.applyReport(s, rep({ frameId: 3, isTop: false, video: vid() }), now);
    now += 3000;
  }
  assert.ok(E.watchedSeconds(s) <= 60 && E.watchedSeconds(s) >= 50, `got ${E.watchedSeconds(s)}`);
});

test('two frames BOTH holding a playing <video> still earn time only once', () => {
  let s = null; let now = 0;
  for (let i = 0; i < 20; i++) { // 60s
    s = E.applyReport(s, rep({ frameId: 3, isTop: false, video: vid() }), now);
    s = E.applyReport(s, rep({ frameId: 5, isTop: false, video: vid({ progressPct: 3 }) }), now);
    now += 3000;
  }
  assert.ok(E.watchedSeconds(s) <= 60 && E.watchedSeconds(s) >= 50, `got ${E.watchedSeconds(s)}`);
});

test('a long gap between reports (suspended tab) is capped, not credited', () => {
  let s = E.applyReport(null, rep({ video: vid() }), 0);
  s = E.applyReport(s, rep({ video: vid() }), 3_600_000);
  assert.ok(E.watchedSeconds(s) <= 6);
});

test('session survives brief detection flicker, is dropped after sustained absence', () => {
  let s = E.applyReport(null, rep({ video: vid() }), 0);
  for (let i = 1; i < 5; i++) s = E.applyReport(s, rep({ detected: null }), i * 3000);
  assert.ok(s);
  for (let i = 5; i < 8; i++) s = E.applyReport(s, rep({ detected: null }), i * 3000);
  assert.equal(s, null);
});

test('evaluate exposes progress for the popup meter', () => {
  const r = run(null, 'engaged', 60, () => rep({ video: vid() }));
  const v = E.evaluate(r.s, 'engaged');
  assert.ok(v.fraction > 0.4 && v.fraction < 0.6);
  assert.ok(v.remainingSec > 50 && v.remainingSec < 80);
});

console.log(`ALL ${n} ENGINE TESTS PASSED`);
