/* global chrome, MoglogParser */
(function () {
  'use strict';

  const WEB_ORIGIN = 'https://moglog-web.vercel.app';
  const DEFAULTS = { autoAddNewShows: true, autoLogEnabled: true, logMode: 'engaged', trackingPaused: false };
  const LOG_MODES = [
    { id: 'instant', title: 'As soon as playback starts', sub: 'Fastest, but may log episodes you only sampled.' },
    { id: 'engaged', title: 'After about 2 minutes', sub: 'Skips accidental clicks and short previews.', tag: 'RECOMMENDED' },
    { id: 'finished', title: 'When nearly finished', sub: 'Logs at 85% of the episode.' }
  ];

  const ICONS = {
    pause: '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="3.5" y="2.5" width="3" height="11" rx="1"/><rect x="9.5" y="2.5" width="3" height="11" rx="1"/></svg>',
    play: '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M4.5 2.7v10.6a.7.7 0 0 0 1.07.6l8.2-5.3a.7.7 0 0 0 0-1.2L5.57 2.1a.7.7 0 0 0-1.07.6Z"/></svg>',
    close: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8"/></svg>',
    check: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" width="12" height="12"><path d="m3 8.5 3.2 3L13 4.5"/></svg>'
  };

  const $ = (id) => document.getElementById(id);
  const S = {
    tab: null,
    site: null, // { hostname, pattern, covering, kind: 'web'|'tracked'|'untracked'|'none'|'unsupported' }
    approved: [],
    settings: { ...DEFAULTS },
    pending: [],
    history: [],
    lastSyncAt: 0,
    lastWebSeenAt: 0,
    webTabOpen: false,
    tabState: null,
    iframeOrigins: [],
    view: 'now',
    formOpen: false,
    formPrefill: null,
    siteError: '',
    confirmReset: false,
    waitingSince: Date.now()
  };

  /* ---------- tiny helpers ---------- */
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === false || v == null) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v; // only ever called with the static ICONS strings above
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      el.appendChild(typeof kid === 'string' ? document.createTextNode(kid) : kid);
    }
    return el;
  }

  const pad = (n) => String(n).padStart(2, '0');
  const se = (s, e) => `S${pad(s)} · E${pad(e)}`;

  function ago(ts) {
    if (!ts) return '';
    const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (s < 45) return 'just now';
    if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`;
    if (s < 86400) return `${Math.round(s / 3600)}h ago`;
    return `${Math.round(s / 86400)}d ago`;
  }

  function mmss(sec) {
    const m = Math.floor(sec / 60);
    return `${m}:${pad(Math.max(0, Math.round(sec % 60)))}`;
  }

  const labelFor = (pattern) => MoglogParser.formatPatternLabel(pattern);

  function msg(type, extra) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ type, ...(extra || {}) }, (resp) => {
          void chrome.runtime.lastError;
          resolve(resp || null);
        });
      } catch {
        resolve(null);
      }
    });
  }

  /* ---------- toast ---------- */
  let toastTimer = null;
  function toast(text, action) {
    $('toast-text').textContent = text;
    const btn = $('toast-action');
    btn.hidden = !action;
    btn.onclick = action ? () => { hideToast(); action.run(); } : null;
    if (action) btn.textContent = action.label;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, action ? 6000 : 2600);
  }
  function hideToast() { $('toast').hidden = true; }

  /* ---------- data ---------- */
  async function loadData() {
    const d = await chrome.storage.local.get([
      'approvedOrigins', 'pendingEvents', 'recentHistory', 'lastSyncAt', 'lastWebSeenAt', ...Object.keys(DEFAULTS)
    ]);
    S.approved = Array.isArray(d.approvedOrigins) ? d.approvedOrigins : [];
    S.pending = Array.isArray(d.pendingEvents) ? d.pendingEvents : [];
    S.history = Array.isArray(d.recentHistory) ? d.recentHistory : [];
    S.lastSyncAt = d.lastSyncAt || 0;
    S.lastWebSeenAt = d.lastWebSeenAt || 0;
    S.settings = { ...DEFAULTS };
    for (const k of Object.keys(DEFAULTS)) if (typeof d[k] === typeof DEFAULTS[k]) S.settings[k] = d[k];
    try {
      S.webTabOpen = (await chrome.tabs.query({ url: `${WEB_ORIGIN}/*` })).length > 0;
    } catch {
      S.webTabOpen = false;
    }
  }

  async function loadTab() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    S.tab = tab || null;
    if (!tab || !tab.url || !/^https?:\/\//i.test(tab.url)) {
      S.site = { kind: 'none' };
      return;
    }
    let host = '';
    try { host = new URL(tab.url).hostname.toLowerCase(); } catch { /* ignore */ }
    if (!host) { S.site = { kind: 'unsupported' }; return; }
    if (host === 'moglog-web.vercel.app') { S.site = { kind: 'web', hostname: host }; return; }
    const covering = MoglogParser.findCoveringPattern(S.approved, host);
    const scope = MoglogParser.normalizeUserSiteScope(tab.url);
    if (!scope) { S.site = { kind: 'unsupported', hostname: host }; return; }
    S.site = covering
      ? { kind: 'tracked', hostname: host, pattern: covering, scope }
      : { kind: 'untracked', hostname: host, scope, pattern: scope.originPattern };
  }

  async function loadTabState() {
    if (S.site && S.site.kind === 'tracked' && S.tab) {
      const r = await msg('MOGLOG_GET_TAB_STATE', { tabId: S.tab.id });
      S.tabState = r && r.state ? r : null;
      S.iframeOrigins = [];
      if (!S.tabState) {
        // Nothing detected: the player may live in an iframe on another domain that is not approved yet.
        const info = await new Promise((resolve) => {
          try {
            chrome.tabs.sendMessage(S.tab.id, { type: 'MOGLOG_INSPECT_TAB' }, (resp) => { void chrome.runtime.lastError; resolve(resp || null); });
          } catch { resolve(null); }
        });
        const origins = info && Array.isArray(info.iframeOrigins) ? info.iframeOrigins : [];
        S.iframeOrigins = origins.filter((o) => !MoglogParser.findCoveringPattern(S.approved, labelFor(o)));
      }
    } else {
      S.tabState = null;
      S.iframeOrigins = [];
    }
  }

  /* ---------- actions ---------- */
  async function enableSite(pattern, label) {
    let granted = false;
    try { granted = await chrome.permissions.request({ origins: [pattern] }); } catch { granted = false; }
    if (!granted) return toast('Permission not granted');
    const r = await msg('MOGLOG_APPROVE_ORIGIN', { pattern });
    if (!r || !r.ok) return toast('Could not enable that site');
    toast(`Tracking ${label}`);
    await refreshAll();
  }

  async function disableSite(pattern, label) {
    await msg('MOGLOG_REVOKE_ORIGIN', { pattern });
    toast(`Stopped tracking ${label}`, { label: 'Undo', run: () => enableSite(pattern, label) });
    await refreshAll();
  }

  async function logManually(payload, successLabel) {
    const r = await msg('MOGLOG_RECORD_WATCH', { payload: { ...payload, manual: true } });
    if (!r || !r.ok) return toast((r && r.error) || 'Could not log that episode');
    S.formOpen = false;
    S.formPrefill = null;
    const id = r.event && r.event.id;
    toast(successLabel, id ? { label: 'Undo', run: async () => { await msg('MOGLOG_REMOVE_EVENT', { id }); await refreshAll(); } } : null);
    await refreshAll();
  }

  async function setSetting(key, value) {
    await chrome.storage.local.set({ [key]: value });
    S.settings[key] = value;
    render();
  }

  /* ---------- Now tab ---------- */
  function pendingBanner() {
    if (!S.pending.length) return null;
    const n = S.pending.length;
    return h('div', { class: 'banner' },
      h('div', null,
        h('strong', { text: `${n} episode${n > 1 ? 's' : ''} waiting to sync` }),
        h('div', { class: 'muted', text: S.webTabOpen ? 'Moglog is open. They will arrive in a moment.' : 'Open Moglog to add them to your library.' })),
      S.webTabOpen
        ? h('button', { type: 'button', class: 'secondary-btn', text: 'Sync now', onclick: async () => { await msg('MOGLOG_FORCE_SYNC_WEB'); toast('Sync requested'); } })
        : h('button', { type: 'button', class: 'primary-btn', text: 'Open', onclick: openWeb }));
  }

  function openWeb() { chrome.tabs.create({ url: `${WEB_ORIGIN}/home` }); window.close(); }

  function manualForm() {
    const p = S.formPrefill || {};
    const title = h('input', { type: 'text', id: 'f-title', maxlength: '200', placeholder: 'Show title', value: p.title || '', autocomplete: 'off' });
    const season = h('input', { type: 'number', id: 'f-season', min: '1', max: '99', value: String(p.season || 1), inputmode: 'numeric' });
    const episode = h('input', { type: 'number', id: 'f-episode', min: '1', max: '9999', value: String(p.episode || 1), inputmode: 'numeric' });
    const err = h('div', { class: 'error-text', role: 'alert' });
    const form = h('form', { class: 'stack', novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        const t = title.value.trim();
        const s = Number(season.value);
        const ep = Number(episode.value);
        if (t.length < 2) { err.textContent = 'Enter the show title.'; title.focus(); return; }
        if (!Number.isInteger(s) || s < 1 || s > 99) { err.textContent = 'Season must be 1 to 99.'; season.focus(); return; }
        if (!Number.isInteger(ep) || ep < 1 || ep > 9999) { err.textContent = 'Episode must be 1 to 9999.'; episode.focus(); return; }
        logManually({ title: t, season: s, episode: ep, progressPct: 100, sourceDomain: S.site.hostname || '' }, `Logged ${t} ${se(s, ep)}`);
      } },
      h('div', { class: 'field' }, h('label', { for: 'f-title', text: 'Title' }), title),
      h('div', { class: 'field-row' },
        h('div', { class: 'field' }, h('label', { for: 'f-season', text: 'Season' }), season),
        h('div', { class: 'field' }, h('label', { for: 'f-episode', text: 'Episode' }), episode)),
      err,
      h('div', { class: 'actions', style: 'margin-top:2px' },
        h('button', { type: 'submit', class: 'primary-btn', text: 'Log episode' }),
        h('button', { type: 'button', class: 'secondary-btn', text: 'Cancel', onclick: () => { S.formOpen = false; render(); } })));
    setTimeout(() => (p.title ? episode : title).focus(), 0);
    return h('div', { class: 'card' }, h('div', { class: 'eyebrow', style: 'margin-bottom:10px', text: p.title ? 'Fix details' : 'Log manually' }), form);
  }

  function detectionCard() {
    const t = S.tabState;
    const d = t.state;
    const v = t.verdict || { fraction: 0 };
    const logged = d.logged;
    const ev = S.history.find((x) => x.title === d.title && x.season === d.season && x.episode === d.episode);
    const synced = Boolean(ev && ev.synced);
    const paused = S.settings.trackingPaused || !S.settings.autoLogEnabled;

    let meterLabel;
    if (logged) meterLabel = synced ? 'Synced to Moglog' : 'Logged. Waiting for Moglog to open';
    else if (paused) meterLabel = S.settings.trackingPaused ? 'Tracking is paused' : 'Auto-log is off. Use Log now';
    else if (S.settings.logMode === 'instant') meterLabel = 'Logging…';
    else if (S.settings.logMode === 'finished') meterLabel = d.hasVideo ? `Logs at 85% · now ${d.maxPct}%` : 'Logs near the end of the episode';
    else meterLabel = d.playing || !d.hasVideo
      ? (v.remainingSec != null ? `Logs in about ${mmss(v.remainingSec)} of playback` : 'Logging soon')
      : 'Paused. Press play to keep counting';

    return h('div', { class: 'card' },
      h('div', { class: 'hero-domain' }, h('span', { class: 'pulse' }), S.site.hostname),
      h('div', { class: 'hero-title', text: d.title }),
      h('div', { class: 'chips' },
        h('span', { class: 'chip', text: se(d.season, d.episode) }),
        logged
          ? (synced ? h('span', { class: 'chip ok', html: `${ICONS.check} Synced` }) : h('span', { class: 'chip wait', text: 'Queued' }))
          : h('span', { class: 'chip off', text: S.settings.trackingPaused ? 'Paused' : 'Watching' }),
        d.confidence && d.confidence < 0.8 ? h('span', { class: 'chip wait', text: 'Check details' }) : null),
      h('div', { class: 'meter' },
        h('div', { class: 'meter-track', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round((logged ? 1 : v.fraction) * 100)), 'aria-label': 'Progress toward logging this episode' },
          h('div', { class: `meter-fill${logged ? ' done' : ''}`, style: `width:${Math.round((logged ? 1 : v.fraction) * 100)}%` })),
        h('div', { class: 'meter-label' }, h('span', { text: meterLabel }))),
      h('div', { class: 'actions' },
        logged
          ? (!synced && ev ? h('button', { type: 'button', class: 'secondary-btn', text: 'Undo', onclick: async () => { await msg('MOGLOG_REMOVE_EVENT', { id: ev.id }); toast('Removed from queue'); await refreshAll(); } }) : null)
          : h('button', { type: 'button', class: 'primary-btn', text: `Log ${se(d.season, d.episode)} now`,
              onclick: () => logManually({ title: d.title, season: d.season, episode: d.episode, progressPct: d.maxPct || 100, sourceDomain: d.sourceDomain || S.site.hostname }, `Logged ${d.title} ${se(d.season, d.episode)}`) }),
        h('button', { type: 'button', class: 'secondary-btn', text: 'Not right? Edit',
          onclick: () => { S.formPrefill = { title: d.title, season: d.season, episode: d.episode }; S.formOpen = true; render(); } })));
  }

  function waitingCard() {
    const long = Date.now() - S.waitingSince > 12000;
    const player = S.iframeOrigins[0];
    if (player) {
      const label = labelFor(player);
      return h('div', { class: 'card' },
        h('div', { class: 'hero-domain' }, h('span', { class: 'pulse' }), S.site.hostname),
        h('div', { class: 'hero-heading', text: 'One more step' }),
        h('div', { class: 'muted', text: `The video player on this page runs on ${label}. Track it too so Moglog can see what is playing.` }),
        h('div', { class: 'actions' },
          h('button', { type: 'button', class: 'primary-btn', text: `Track ${label}`, onclick: () => enableSite(player, label) }),
          h('button', { type: 'button', class: 'secondary-btn', text: 'Log manually', onclick: () => { S.formPrefill = null; S.formOpen = true; render(); } })));
    }
    return h('div', { class: 'card' },
      h('div', { class: 'hero-domain' }, h('span', { class: 'pulse' }), S.site.hostname),
      h('div', { class: 'hero-heading', text: 'Waiting for an episode' }),
      h('div', { class: 'muted', text: 'Start playing something and it will show up here within a few seconds.' }),
      h('div', { class: 'actions' },
        long && S.tab ? h('button', { type: 'button', class: 'secondary-btn', text: 'Reload this page', onclick: () => { chrome.tabs.reload(S.tab.id); window.close(); } }) : null,
        h('button', { type: 'button', class: 'secondary-btn', text: 'Log manually', onclick: () => { S.formPrefill = null; S.formOpen = true; render(); } })),
      long ? h('div', { class: 'muted small', style: 'margin-top:8px', text: 'Nothing found yet. If this tab was open before you enabled tracking, reload it once.' }) : null);
  }

  function nowPanel() {
    const out = [pendingBanner()];
    const site = S.site;

    if (S.formOpen) { out.push(manualForm()); return out; }

    if (site.kind === 'web') {
      out.push(h('div', { class: 'card' },
        h('div', { class: 'hero-domain' }, h('span', { class: 'pulse' }), 'moglog-web.vercel.app'),
        h('div', { class: 'hero-heading', text: 'Connected to Moglog' }),
        h('div', { class: 'muted', text: 'Episodes you watch on tracked sites appear in your library here automatically.' })));
    } else if (site.kind === 'untracked') {
      const label = labelFor(site.pattern);
      out.push(h('div', { class: 'card' },
        h('div', { class: 'hero-domain', text: site.hostname }),
        h('div', { class: 'hero-heading', text: 'Track this site?' }),
        h('div', { class: 'muted', text: `Chrome will ask once for access to ${label} and its subdomains. Moglog reads only the title, season, episode and playback progress. Never your account, cookies or the full address.` }),
        h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary-btn', text: `Track ${label}`, onclick: () => enableSite(site.pattern, label) }))));
    } else if (site.kind === 'tracked') {
      out.push(S.tabState && S.tabState.state ? detectionCard() : waitingCard());
    } else {
      out.push(h('div', { class: 'card' },
        h('div', { class: 'hero-heading', text: site.kind === 'unsupported' ? 'This page can’t be tracked' : 'Ready when you are' }),
        h('div', { class: 'muted', text: 'Moglog logs episodes for you while you watch. Here is how it works:' }),
        h('ol', { class: 'steps' },
          h('li', null, h('span', null, h('b', { text: 'Open a streaming site' }), ' such as Netflix, Crunchyroll or any site you use.')),
          h('li', null, h('span', null, h('b', { text: 'Tap Track this site' }), ' here. Chrome asks permission for that one site only.')),
          h('li', null, h('span', null, h('b', { text: 'Just watch.' }), ' Episodes sync to Moglog on all your devices.'))),
        S.approved.length === 0 ? h('div', { class: 'actions' }, h('button', { type: 'button', class: 'secondary-btn', text: 'Add a site manually', onclick: () => switchView('settings', true) })) : null));
    }
    return out;
  }

  /* ---------- Activity tab ---------- */
  function activityPanel() {
    let connText;
    let connChip;
    if (S.webTabOpen) { connText = 'Moglog is open. Syncing live.'; connChip = h('span', { class: 'chip ok', text: 'LIVE' }); }
    else if (S.lastSyncAt) { connText = `Last synced ${ago(S.lastSyncAt)}`; connChip = h('span', { class: 'chip', text: 'IDLE' }); }
    else if (S.lastWebSeenAt) { connText = `Moglog last opened ${ago(S.lastWebSeenAt)}`; connChip = h('span', { class: 'chip', text: 'IDLE' }); }
    else { connText = 'Open Moglog once to connect your account.'; connChip = h('span', { class: 'chip wait', text: 'NOT CONNECTED' }); }

    const conn = h('div', { class: 'card' },
      h('div', { class: 'row' }, h('div', { class: 'eyebrow', text: 'Moglog Web' }), connChip),
      h('div', { class: 'muted', style: 'margin-top:6px', text: connText }),
      S.webTabOpen ? null : h('div', { class: 'actions' }, h('button', { type: 'button', class: 'secondary-btn', text: 'Open Moglog', onclick: openWeb })));

    const out = [conn];
    if (!S.history.length) {
      out.push(h('div', { class: 'card pad-0' }, h('div', { class: 'empty' }, h('b', { text: 'Nothing logged yet' }), 'Episodes you watch on tracked sites will show up here.')));
      return out;
    }
    const pendingIds = new Set(S.pending.map((p) => p.id));
    const rows = S.history.map((x) => {
      const waiting = !x.synced && pendingIds.has(x.id);
      return h('div', { class: 'list-row' },
        h('div', { class: 'list-main' },
          h('div', { class: 'list-title', title: x.title, text: x.title }),
          h('div', { class: 'list-sub', text: `${se(x.season, x.episode)} · ${(x.sourceDomain || 'manual').replace(/^www\./, '')} · ${ago(x.watchedAt)}` })),
        x.synced ? h('span', { class: 'chip ok', html: `${ICONS.check} Synced` }) : h('span', { class: 'chip wait', text: 'Queued' }),
        waiting ? h('button', { type: 'button', class: 'remove-btn', title: 'Remove from queue', 'aria-label': `Remove ${x.title} ${se(x.season, x.episode)} from queue`, html: ICONS.close,
          onclick: async () => { await msg('MOGLOG_REMOVE_EVENT', { id: x.id }); await refreshAll(); } }) : null);
    });
    out.push(h('div', { class: 'card pad-0' }, h('div', { class: 'list' }, rows)));
    out.push(h('div', { class: 'row', style: 'padding:0 4px' },
      h('span', { class: 'muted small', text: 'Last 40 episodes kept on this device.' }),
      h('button', { type: 'button', class: 'link-btn', text: 'Clear synced', onclick: async () => { await msg('MOGLOG_CLEAR_HISTORY'); toast('Cleared synced history'); await refreshAll(); } })));
    return out;
  }

  /* ---------- Settings tab ---------- */
  function switchEl(checked, label, onToggle) {
    return h('button', { type: 'button', role: 'switch', class: 'switch', 'aria-checked': String(checked), 'aria-label': label, onclick: () => onToggle(!checked) }, h('span', { class: 'switch-thumb' }));
  }

  function settingsPanel() {
    const st = S.settings;
    const out = [];

    out.push(h('div', { class: 'eyebrow section-label', text: 'Logging' }));
    out.push(h('div', { class: 'card pad-0' },
      h('div', { class: 'pref' },
        h('div', null, h('div', { class: 'pref-title', text: 'Log episodes automatically' }), h('div', { class: 'pref-sub', text: 'Turn off to log only with the button.' })),
        switchEl(st.autoLogEnabled, 'Log episodes automatically', (v) => setSetting('autoLogEnabled', v))),
      h('div', { role: 'radiogroup', 'aria-label': 'When to log an episode' },
        LOG_MODES.map((m) => h('label', { class: `radio-card${st.autoLogEnabled ? '' : ' disabled'}` },
          h('input', { type: 'radio', name: 'logMode', value: m.id, checked: st.logMode === m.id, disabled: !st.autoLogEnabled, onchange: () => setSetting('logMode', m.id) }),
          h('div', null,
            h('div', { class: 'rc-title' }, m.title, m.tag ? h('em', { text: m.tag }) : null),
            h('div', { class: 'rc-sub', text: m.sub })))))));

    out.push(h('div', { class: 'card pad-0' },
      h('div', { class: 'pref' },
        h('div', null, h('div', { class: 'pref-title', text: 'Add new shows to Watching' }), h('div', { class: 'pref-sub', text: 'Shows not in your list are added for you.' })),
        switchEl(st.autoAddNewShows, 'Add new shows to Watching', (v) => setSetting('autoAddNewShows', v)))));

    // Sites
    out.push(h('div', { class: 'row section-label' }, h('div', { class: 'eyebrow', text: 'Tracked sites' }), h('span', { class: 'chip', text: String(S.approved.length) })));
    const siteInput = h('input', { type: 'text', id: 'site-input', placeholder: 'e.g. crunchyroll.com', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Streaming site to add' });
    const addSite = async () => {
      const scope = MoglogParser.normalizeUserSiteScope(siteInput.value);
      if (!scope) { S.siteError = 'That doesn’t look like a website address.'; render(); $('site-input').focus(); return; }
      S.siteError = '';
      await enableSite(scope.originPattern, labelFor(scope.originPattern));
    };
    siteInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addSite(); } });
    const siteRows = S.approved.length
      ? S.approved.map((o) => h('div', { class: 'list-row' },
          h('div', { class: 'list-main' }, h('div', { class: 'list-title mono', text: labelFor(o) }), h('div', { class: 'list-sub', text: o.includes('*.') ? 'Includes subdomains' : 'Exact address' })),
          h('button', { type: 'button', class: 'remove-btn', title: `Stop tracking ${labelFor(o)}`, 'aria-label': `Stop tracking ${labelFor(o)}`, html: ICONS.close, onclick: () => disableSite(o, labelFor(o)) })))
      : [h('div', { class: 'empty' }, 'No sites yet. Open a streaming site and tap Track, or add one below.')];
    out.push(h('div', { class: 'card pad-0' },
      h('div', { class: 'list' }, siteRows),
      h('div', { class: 'stack', style: 'padding:10px 13px 12px;border-top:1px solid var(--sep)' },
        h('div', { class: 'row', style: 'gap:8px' }, siteInput, h('button', { type: 'button', class: 'primary-btn', text: 'Add', onclick: addSite })),
        S.siteError ? h('div', { class: 'error-text', role: 'alert', text: S.siteError }) : null)));

    // Privacy + data
    out.push(h('div', { class: 'eyebrow section-label', text: 'Privacy & data' }));
    out.push(h('div', { class: 'card stack' },
      h('div', { class: 'muted', text: 'Moglog only runs on sites you approve. It stores the site name, show title, season and episode on this device until Moglog Web picks them up. No cookies, passwords, browsing history or full addresses.' }),
      h('div', null,
        h('button', { type: 'button', class: `danger-btn${S.confirmReset ? ' confirm' : ''}`,
          text: S.confirmReset ? 'Tap again to erase everything' : 'Reset extension data',
          onclick: async () => {
            if (!S.confirmReset) { S.confirmReset = true; render(); setTimeout(() => { if (S.confirmReset) { S.confirmReset = false; render(); } }, 4000); return; }
            S.confirmReset = false;
            await msg('MOGLOG_RESET_ALL');
            toast('Extension data erased');
            await refreshAll();
          } }))));

    out.push(h('div', { class: 'about', text: `Moglog Companion v${chrome.runtime.getManifest().version}` }));
    return out;
  }

  /* ---------- shell ---------- */
  function statusLine() {
    const el = $('status-line');
    let state = 'on';
    let text = 'Tracking on';
    if (S.settings.trackingPaused) { state = 'paused'; text = 'Tracking paused'; }
    else if (S.pending.length) { state = 'attention'; text = `${S.pending.length} waiting to sync`; }
    el.dataset.state = state;
    $('status-text').textContent = text;

    const pause = $('pause-btn');
    const paused = S.settings.trackingPaused;
    pause.setAttribute('aria-pressed', String(paused));
    pause.title = paused ? 'Resume tracking' : 'Pause tracking';
    pause.setAttribute('aria-label', pause.title);
    pause.innerHTML = paused ? ICONS.play : ICONS.pause;

    const badge = $('activity-badge');
    badge.hidden = S.pending.length === 0;
    badge.textContent = String(Math.min(99, S.pending.length));
  }

  let lastSig = '';
  function render(force) {
    statusLine();
    const panels = { now: nowPanel, activity: activityPanel, settings: settingsPanel };
    for (const name of Object.keys(panels)) {
      const active = name === S.view;
      $(`panel-${name}`).hidden = !active;
      const tabBtn = $(`tab-${name}`);
      tabBtn.setAttribute('aria-selected', String(active));
      tabBtn.tabIndex = active ? 0 : -1;
    }
    // Avoid rebuilding (and stealing focus from) the active panel when nothing changed.
    const sig = JSON.stringify([S.view, S.site, S.settings, S.approved, S.pending, S.history.map((x) => [x.id, x.synced]), S.tabState && [S.tabState.state && [S.tabState.state.key, S.tabState.state.logged, S.tabState.state.playing, S.tabState.state.maxPct], S.tabState.verdict && Math.round(S.tabState.verdict.fraction * 50)], S.formOpen, S.siteError, S.confirmReset, S.webTabOpen, S.iframeOrigins, Math.floor((Date.now() - S.waitingSince) / 12000) > 0]);
    if (!force && sig === lastSig) return;
    if (S.formOpen && !force && document.activeElement && document.activeElement.closest && document.activeElement.closest('form')) return; // never clobber typing
    lastSig = sig;
    const panel = $(`panel-${S.view}`);
    const focusId = document.activeElement && document.activeElement.id;
    panel.textContent = '';
    for (const node of panels[S.view]()) if (node) panel.appendChild(node);
    if (focusId && focusId !== 'site-input') { const el = document.getElementById(focusId); if (el && panel.contains(el)) el.focus(); }
  }

  function switchView(view, focusInput) {
    S.view = view;
    render(true);
    if (focusInput) setTimeout(() => { const i = $('site-input'); if (i) i.focus(); }, 0);
  }

  async function refreshAll() {
    await loadData();
    await loadTab();
    await loadTabState();
    render(true);
  }

  async function poll() {
    if (document.hidden) return;
    const before = JSON.stringify(S.tabState);
    await loadData();
    await loadTabState();
    if (JSON.stringify(S.tabState) !== before || S.view !== 'now') render();
  }

  /* ---------- wire up ---------- */
  document.querySelectorAll('[role="tab"]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.tab));
    btn.addEventListener('keydown', (e) => {
      const order = ['now', 'activity', 'settings'];
      const i = order.indexOf(S.view);
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const next = order[(i + (e.key === 'ArrowRight' ? 1 : order.length - 1)) % order.length];
        switchView(next);
        $(`tab-${next}`).focus();
      }
    });
  });

  $('open-web-btn').addEventListener('click', openWeb);
  $('pause-btn').addEventListener('click', () => {
    const next = !S.settings.trackingPaused;
    setSetting('trackingPaused', next);
    toast(next ? 'Tracking paused' : 'Tracking resumed');
  });

  chrome.storage.onChanged.addListener((_c, area) => { if (area === 'local') loadData().then(() => render()); });

  refreshAll().then(() => {
    setInterval(poll, 1500);
  });
})();
