import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

let clock = 1_700_000_000_000; // fake time so minutes of playback run instantly
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function makeChrome() {
  const local = {}; const session = {};
  const area = (store) => ({
    // async to the next tick so concurrent callers really interleave (like the real API)
    get: async (keys) => { await null; const out = {}; for (const k of [].concat(keys ?? Object.keys(store))) if (k in store) out[k] = structuredClone(store[k]); return out; },
    set: async (o) => { await null; Object.assign(store, structuredClone(o)); },
    clear: async () => { for (const k of Object.keys(store)) delete store[k]; }
  });
  const listeners = {};
  const ev = (name) => ({ addListener: (fn) => { listeners[name] = fn; } });
  const badge = {};
  const chrome = {
    runtime: { id: 'ext', onMessage: ev('msg'), onInstalled: ev('inst'), onStartup: ev('start') },
    storage: { local: area(local), session: area(session), onChanged: ev('storage') },
    tabs: { onRemoved: ev('tabrm'), query: async () => [], sendMessage: async () => {} },
    permissions: { onAdded: ev('padd'), onRemoved: ev('prem'), contains: async () => true, remove: async () => true },
    scripting: { getRegisteredContentScripts: async () => [], registerContentScripts: async () => {}, unregisterContentScripts: async () => {}, executeScript: async () => {} },
    action: { setBadgeText: async ({ text }) => { badge.text = text; }, setBadgeBackgroundColor: async () => {}, setTitle: async () => {} }
  };
  return { chrome, local, session, listeners, badge };
}

function boot() {
  const env = makeChrome();
  class FakeDate extends Date { static now() { return clock; } }
  const ctx = { chrome: env.chrome, console, structuredClone, setTimeout, clearTimeout, Promise, Date: FakeDate };
  ctx.globalThis = ctx;
  ctx.importScripts = (...files) => files.forEach((f) => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f }));
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'background.js'), 'utf8'), ctx, { filename: 'background.js' });
  const send = (msg, sender) => new Promise((resolve) => { env.listeners.msg(msg, sender, resolve); });
  return { ...env, send };
}

const content = (tabId, frameId = 0) => ({ id: 'ext', tab: { id: tabId }, frameId, origin: 'https://netflix.com' });
const popup = { id: 'ext' };
const web = { id: 'ext', tab: { id: 99 }, origin: 'https://moglog-web.vercel.app' };
const detected = (ep = 5) => ({ title: 'Frieren', season: 1, episode: ep, confidence: 0.95, sourceDomain: 'www.netflix.com' });
const report = (o = {}) => ({ type: 'MOGLOG_REPORT', payload: { detected: detected(), video: { duration: 1400, progressPct: 10, paused: false }, playerContext: true, visible: true, ...o } });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0;
const test = async (name, fn) => { try { await fn(); n++; } catch (e) { console.error('FAIL:', name); throw e; } };


await test('no event is logged just for opening/pausing a page (engaged default)', async () => {
  const b = boot();
  for (let i = 0; i < 40; i++) { await b.send(report({ video: { duration: 1400, progressPct: 0, paused: true } }), content(1)); clock += 3000; }
  assert.equal((b.local.pendingEvents || []).length, 0);
});

await test('event is logged exactly once after ~2 min of playback; badge shows 1', async () => {
  const b = boot();
  for (let i = 0; i < 60; i++) { await b.send(report(), content(1)); clock += 3000; }
  assert.equal(b.local.pendingEvents.length, 1);
  assert.equal(b.local.pendingEvents[0].title, 'Frieren');
  assert.equal(b.local.recentHistory.length, 1);
  assert.equal(b.badge.text, '1');
});

await test('CONCURRENCY: 120 simultaneous reports from 3 frames never lose or duplicate events', async () => {
  const b = boot(); b.local.logMode = 'instant';
  const burst = [];
  for (let i = 0; i < 40; i++) for (const f of [0, 3, 5]) burst.push(b.send(report(), content(2, f)));
  await Promise.all(burst);
  assert.equal(b.local.pendingEvents.length, 1, JSON.stringify(b.local.pendingEvents));
  assert.equal(b.local.recentHistory.length, 1);
});

await test('CONCURRENCY: 25 different episodes logged at once are all kept (no lost updates)', async () => {
  const b = boot(); b.local.logMode = 'instant';
  await Promise.all(Array.from({ length: 25 }, (_, i) => b.send(report({ detected: detected(i + 1) }), content(100 + i))));
  assert.equal(b.local.pendingEvents.length, 25);
  assert.equal(b.badge.text, '25');
});

await test('two different shows in two tabs both land in the queue', async () => {
  const b = boot();
  const tasks = [];
  for (let i = 0; i < 60; i++) {
    tasks.push(b.send({ ...report(), payload: { ...report().payload, detected: { ...detected(1), title: 'Show A' } } }, content(10)));
    tasks.push(b.send({ ...report(), payload: { ...report().payload, detected: { ...detected(2), title: 'Show B' } } }, content(11)));
    clock += 3000;
    await wait(0);
  }
  await Promise.all(tasks);
  const titles = b.local.pendingEvents.map((e) => e.title).sort();
  assert.deepEqual(titles, ['Show A', 'Show B']);
});

await test('instant mode logs on first report; paused tracking never logs', async () => {
  let b = boot();
  b.local.logMode = 'instant';
  await b.send(report(), content(3));
  assert.equal(b.local.pendingEvents.length, 1);

  b = boot(); b.local.logMode = 'instant'; b.local.trackingPaused = true;
  await b.send(report(), content(3));
  assert.equal(b.local.pendingEvents?.length ?? 0, 0);
});

await test('rewatching within 24h is deduped for auto, but manual always logs', async () => {
  const b = boot(); b.local.logMode = 'instant';
  await b.send(report(), content(4));
  await b.send(report({ detected: detected(6) }), content(4)); // other ep
  await b.send(report({ detected: detected(5) }), content(4)); // back to ep5 (new session, dedupe window)
  assert.equal(b.local.pendingEvents.length, 2);
  const r = await b.send({ type: 'MOGLOG_RECORD_WATCH', payload: { title: 'Frieren', season: 1, episode: 5, manual: true } }, popup);
  assert.equal(r.ok, true);
  assert.equal(b.local.pendingEvents.filter((e) => e.episode === 5).length, 1); // replaced, not duplicated
});

await test('sender checks: page-origin and wrong-origin callers are rejected', async () => {
  const b = boot();
  const evil = { id: 'ext', tab: { id: 5 }, origin: 'https://evil.example', frameId: 0 };
  assert.equal((await b.send({ type: 'MOGLOG_GET_PENDING_EVENTS' }, evil)).ok, false);
  assert.equal((await b.send({ type: 'MOGLOG_ACK_EVENTS', eventIds: ['x'] }, evil)).ok, false);
  assert.equal((await b.send({ type: 'MOGLOG_RECORD_WATCH', payload: { title: 'Hack' } }, content(1))).ok, false);
  assert.equal((await b.send({ type: 'MOGLOG_RESET_ALL' }, content(1))).ok, false);
});

await test('web bridge: get -> ack clears queue, marks history synced, records lastSyncAt', async () => {
  const b = boot();
  await b.send({ type: 'MOGLOG_RECORD_WATCH', payload: { title: 'Dark', season: 2, episode: 3 } }, popup);
  const pending = await b.send({ type: 'MOGLOG_GET_PENDING_EVENTS' }, web);
  assert.equal(pending.events.length, 1);
  const ack = await b.send({ type: 'MOGLOG_ACK_EVENTS', eventIds: [pending.events[0].id, 'bogus'] }, web);
  assert.equal(ack.remaining, 0);
  assert.equal(b.local.recentHistory[0].synced, true);
  assert.ok(b.local.lastSyncAt > 0);
  assert.equal(b.badge.text, '');
});

await test('undo removes an unsynced event but refuses a synced one', async () => {
  const b = boot();
  const { event } = await b.send({ type: 'MOGLOG_RECORD_WATCH', payload: { title: 'Dark', season: 1, episode: 1 } }, popup);
  assert.equal((await b.send({ type: 'MOGLOG_REMOVE_EVENT', id: event.id }, popup)).ok, true);
  assert.equal(b.local.pendingEvents.length, 0);
  const { event: e2 } = await b.send({ type: 'MOGLOG_RECORD_WATCH', payload: { title: 'Dark', season: 1, episode: 2 } }, popup);
  await b.send({ type: 'MOGLOG_ACK_EVENTS', eventIds: [e2.id] }, web);
  assert.equal((await b.send({ type: 'MOGLOG_REMOVE_EVENT', id: e2.id }, popup)).ok, false);
});

await test('payloads are sanitised (control chars, absurd numbers, oversized fields)', async () => {
  const b = boot();
  const r = await b.send({ type: 'MOGLOG_RECORD_WATCH', payload: { title: 'A\u0000\u0007 Show\n'.repeat(60), season: 9999, episode: -5, progressPct: 'x', sourceDomain: 'https://a.com/path?token=1' } }, popup);
  assert.ok(r.event.title.length <= 200 && !/[\u0000-\u001f]/.test(r.event.title));
  assert.equal(r.event.season, 99); assert.equal(r.event.episode, 1);
  assert.equal(r.event.sourceDomain, 'a.com');
});

await test('tab state for popup exposes progress toward logging and hides internals', async () => {
  const b = boot();
  for (let i = 0; i < 10; i++) { await b.send(report(), content(7)); clock += 3000; }
  const st = await b.send({ type: 'MOGLOG_GET_TAB_STATE', tabId: 7 }, popup);
  assert.equal(st.state.title, 'Frieren');
  assert.ok(st.verdict.fraction > 0 && st.verdict.fraction < 1);
  assert.equal(st.state.lastAt, undefined);
});

await test('approve/revoke origin updates approvedOrigins under the lock and rejects junk', async () => {
  const b = boot();
  const [a1, a2] = await Promise.all([
    b.send({ type: 'MOGLOG_APPROVE_ORIGIN', pattern: 'https://*.netflix.com/*' }, popup),
    b.send({ type: 'MOGLOG_APPROVE_ORIGIN', pattern: 'https://*.animeio.to/*' }, popup)
  ]);
  assert.ok(a1.ok && a2.ok);
  assert.deepEqual([...b.local.approvedOrigins].sort(), ['https://*.animeio.to/*', 'https://*.netflix.com/*']);
  assert.equal((await b.send({ type: 'MOGLOG_APPROVE_ORIGIN', pattern: 'javascript:alert(1)' }, popup)).ok, false);
  assert.equal((await b.send({ type: 'MOGLOG_APPROVE_ORIGIN', pattern: 'https://moglog-web.vercel.app/*' }, popup)).ok, false);
  assert.equal((await b.send({ type: 'MOGLOG_APPROVE_ORIGIN', pattern: 'https://*.evil.com/*' }, content(1))).ok, false);
  await b.send({ type: 'MOGLOG_REVOKE_ORIGIN', pattern: 'https://*.netflix.com/*' }, popup);
  assert.deepEqual(b.local.approvedOrigins, ['https://*.animeio.to/*']);
});

console.log(`ALL ${n} BACKGROUND INTEGRATION TESTS PASSED`);
