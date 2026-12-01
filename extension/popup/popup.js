/* global chrome, MoglogParser */
(function () {
  'use strict';

  const PRESETS = [
    { label: 'Netflix', origin: 'https://www.netflix.com/*' },
    { label: 'Prime Video', origin: 'https://www.primevideo.com/*' },
    { label: 'Disney+', origin: 'https://www.disneyplus.com/*' },
    { label: 'JioHotstar', origin: 'https://www.hotstar.com/*' },
    { label: 'Crunchyroll', origin: 'https://www.crunchyroll.com/*' },
    { label: 'Viki', origin: 'https://www.viki.com/*' },
    { label: 'YouTube', origin: 'https://www.youtube.com/*' }
  ];

  const tabDomainEl = document.getElementById('tab-domain');
  const tabDetectionEl = document.getElementById('tab-detection');
  const tabActionsEl = document.getElementById('tab-actions');
  const addSiteForm = document.getElementById('add-site-form');
  const siteInput = document.getElementById('site-input');
  const siteErrorEl = document.getElementById('site-error');
  const presetListEl = document.getElementById('preset-list');
  const approvedListEl = document.getElementById('approved-list');
  const siteCountEl = document.getElementById('site-count');
  const historyListEl = document.getElementById('history-list');
  const autoLogSwitch = document.getElementById('autolog-switch');
  const thresholdPills = document.getElementById('threshold-pills');
  const openWebBtn = document.getElementById('open-web-btn');
  const syncNowBtn = document.getElementById('sync-now-btn');
  const toastEl = document.getElementById('toast');

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2600);
  }

  function getStorage(keys) {
    return new Promise((resolve) => chrome.storage.local.get(keys, resolve));
  }

  function setStorage(obj) {
    return new Promise((resolve) => chrome.storage.local.set(obj, resolve));
  }

  async function syncScripts() {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: 'MOGLOG_SYNC_SCRIPTS' }, resolve);
    });
  }

  async function enableOrigin(originPattern, injectTabId) {
    const granted = await chrome.permissions.request({ origins: [originPattern] });
    if (!granted) {
      showToast('Permission not granted');
      return false;
    }
    const { approvedOrigins = [] } = await getStorage(['approvedOrigins']);
    const next = Array.from(new Set([...approvedOrigins, originPattern]));
    await setStorage({ approvedOrigins: next });
    await syncScripts();

    if (typeof injectTabId === 'number') {
      try {
        await chrome.scripting.executeScript({
          target: { tabId: injectTabId },
          files: ['lib/parser.js', 'content/tracker.js']
        });
      } catch {
        // ignore if tab cannot be scripted
      }
    }
    return true;
  }

  async function disableOrigin(originPattern) {
    const { approvedOrigins = [] } = await getStorage(['approvedOrigins']);
    const next = approvedOrigins.filter((o) => o !== originPattern);
    await setStorage({ approvedOrigins: next });
    await syncScripts();
    try {
      await chrome.permissions.remove({ origins: [originPattern] });
    } catch {
      // ignore if already removed
    }
  }

  function formatHostnameFromPattern(pattern) {
    return pattern.replace(/^https?:\/\//, '').replace(/\/\*$/, '');
  }

  async function renderAll() {
    const {
      approvedOrigins = [],
      recentHistory = [],
      autoLogEnabled = true,
      watchThresholdPct = 80
    } = await getStorage([
      'approvedOrigins',
      'recentHistory',
      'autoLogEnabled',
      'watchThresholdPct'
    ]);

    // Preferences
    autoLogSwitch.classList.toggle('on', Boolean(autoLogEnabled));
    autoLogSwitch.setAttribute('aria-checked', String(Boolean(autoLogEnabled)));
    Array.from(thresholdPills.querySelectorAll('.pill')).forEach((btn) => {
      const val = Number(btn.getAttribute('data-val'));
      btn.classList.toggle('active', val === watchThresholdPct);
    });

    // Presets
    presetListEl.textContent = '';
    for (const preset of PRESETS) {
      const active = approvedOrigins.includes(preset.origin);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `preset-chip ${active ? 'active' : ''}`;
      btn.textContent = active ? `${preset.label} · On` : preset.label;
      btn.addEventListener('click', async () => {
        if (active) {
          await disableOrigin(preset.origin);
          showToast(`Disabled ${preset.label}`);
        } else {
          const ok = await enableOrigin(preset.origin);
          if (ok) showToast(`Enabled ${preset.label}`);
        }
        await renderAll();
      });
      presetListEl.appendChild(btn);
    }

    // Approved Sites List
    siteCountEl.textContent = String(approvedOrigins.length);
    approvedListEl.textContent = '';
    if (approvedOrigins.length === 0) {
      const note = document.createElement('div');
      note.className = 'empty-note';
      note.textContent = 'No streaming sites enabled yet.';
      approvedListEl.appendChild(note);
    } else {
      for (const origin of approvedOrigins) {
        const row = document.createElement('div');
        row.className = 'list-row';
        const main = document.createElement('div');
        main.className = 'list-main';
        const title = document.createElement('div');
        title.className = 'list-title';
        title.textContent = formatHostnameFromPattern(origin);
        main.appendChild(title);

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'remove-btn';
        removeBtn.textContent = 'Remove';
        removeBtn.addEventListener('click', async () => {
          await disableOrigin(origin);
          showToast(`Removed ${formatHostnameFromPattern(origin)}`);
          await renderAll();
        });

        row.appendChild(main);
        row.appendChild(removeBtn);
        approvedListEl.appendChild(row);
      }
    }

    // History
    historyListEl.textContent = '';
    if (recentHistory.length === 0) {
      const note = document.createElement('div');
      note.className = 'empty-note';
      note.textContent = 'Watched episodes will appear here.';
      historyListEl.appendChild(note);
    } else {
      for (const item of recentHistory.slice(0, 8)) {
        const row = document.createElement('div');
        row.className = 'list-row';

        const main = document.createElement('div');
        main.className = 'list-main';
        const title = document.createElement('div');
        title.className = 'list-title';
        title.textContent = item.title;
        const sub = document.createElement('div');
        sub.className = 'list-sub';
        const s = String(item.season || 1).padStart(2, '0');
        const e = String(item.episode || 1).padStart(2, '0');
        sub.textContent = `S${s} · EP ${e}${item.sourceDomain ? ` · ${item.sourceDomain}` : ''}`;
        main.appendChild(title);
        main.appendChild(sub);

        const badge = document.createElement('span');
        badge.className = `mono-badge ${item.synced ? 'synced' : 'pending'}`;
        badge.textContent = item.synced ? 'SYNCED' : 'QUEUED';

        row.appendChild(main);
        row.appendChild(badge);
        historyListEl.appendChild(row);
      }
    }

    // Active Tab Inspection
    await renderActiveTab(approvedOrigins);
  }

  async function renderActiveTab(approvedOrigins) {
    tabActionsEl.textContent = '';
    tabDetectionEl.textContent = '';

    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = tabs[0];
    if (!tab || !tab.url || !/^https?:\/\//i.test(tab.url)) {
      tabDomainEl.textContent = 'Browser page';
      tabDetectionEl.textContent = 'Open a streaming site to track episodes.';
      return;
    }

    const parsedOrigin = MoglogParser.normalizeUserSiteOrigin(tab.url);
    if (!parsedOrigin) {
      tabDomainEl.textContent = 'Unsupported URL';
      return;
    }

    tabDomainEl.textContent = parsedOrigin.hostname;

    if (
      parsedOrigin.hostname === 'moglog-web.vercel.app' ||
      parsedOrigin.hostname === 'localhost' ||
      parsedOrigin.hostname === '127.0.0.1'
    ) {
      tabDetectionEl.textContent = 'Connected to Moglog Web. Queued episodes sync automatically.';
      return;
    }

    const isApproved = approvedOrigins.includes(parsedOrigin.originPattern);
    if (!isApproved) {
      tabDetectionEl.textContent = 'Tracking is paused on this domain.';
      const enableBtn = document.createElement('button');
      enableBtn.type = 'button';
      enableBtn.className = 'primary-btn';
      enableBtn.textContent = `Enable on ${parsedOrigin.hostname}`;
      enableBtn.addEventListener('click', async () => {
        const ok = await enableOrigin(parsedOrigin.originPattern, tab.id);
        if (ok) {
          showToast(`Tracking enabled on ${parsedOrigin.hostname}`);
          await renderAll();
        }
      });
      tabActionsEl.appendChild(enableBtn);
      return;
    }

    // Inspect the approved tab
    try {
      const info = await new Promise((resolve) => {
        chrome.tabs.sendMessage(tab.id, { type: 'MOGLOG_INSPECT_TAB' }, (resp) => {
          if (chrome.runtime.lastError) resolve(null);
          else resolve(resp);
        });
      });

      if (info && info.detected) {
        const d = info.detected;
        const titleNode = document.createElement('div');
        titleNode.style.fontWeight = '600';
        titleNode.textContent = d.title;

        const metaNode = document.createElement('div');
        metaNode.className = 'tab-meta';
        const s = String(d.season).padStart(2, '0');
        const e = String(d.episode).padStart(2, '0');
        const pct = info.video ? ` · ${info.video.progressPct}%` : '';
        metaNode.textContent = `S${s} · EP ${e}${pct}`;

        tabDetectionEl.appendChild(titleNode);
        tabDetectionEl.appendChild(metaNode);

        if (info.video && info.video.duration > 0) {
          const ticks = document.createElement('div');
          ticks.className = 'ticks';
          const fill = document.createElement('i');
          fill.style.width = `${Math.max(4, info.video.progressPct)}%`;
          ticks.appendChild(fill);
          tabDetectionEl.appendChild(ticks);
        }

        const logBtn = document.createElement('button');
        logBtn.type = 'button';
        logBtn.className = 'primary-btn';
        logBtn.textContent = `Log S${s} · EP ${e}`;
        logBtn.addEventListener('click', async () => {
          await new Promise((resolve) => {
            chrome.tabs.sendMessage(tab.id, { type: 'MOGLOG_MANUAL_LOG' }, resolve);
          });
          showToast(`Logged ${d.title} S${s}E${e}`);
          await renderAll();
        });
        tabActionsEl.appendChild(logBtn);
      } else {
        tabDetectionEl.textContent = 'Tracking active. Play an episode to detect title & progress.';
      }
    } catch {
      tabDetectionEl.textContent = 'Reload this tab once to activate episode detection.';
    }
  }

  addSiteForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    siteErrorEl.hidden = true;
    const parsed = MoglogParser.normalizeUserSiteOrigin(siteInput.value);
    if (!parsed) {
      siteErrorEl.textContent = 'Enter a valid domain (e.g. netmirror.app or animeio.to).';
      siteErrorEl.hidden = false;
      return;
    }
    const ok = await enableOrigin(parsed.originPattern);
    if (ok) {
      siteInput.value = '';
      showToast(`Added ${parsed.hostname}`);
      await renderAll();
    }
  });

  autoLogSwitch.addEventListener('click', async () => {
    const { autoLogEnabled = true } = await getStorage(['autoLogEnabled']);
    const next = !autoLogEnabled;
    await setStorage({ autoLogEnabled: next });
    showToast(next ? 'Auto-log enabled' : 'Auto-log paused');
    await renderAll();
  });

  thresholdPills.addEventListener('click', async (e) => {
    const btn = e.target.closest('.pill');
    if (!btn) return;
    const val = Number(btn.getAttribute('data-val'));
    if (!Number.isFinite(val)) return;
    await setStorage({ watchThresholdPct: val });
    showToast(`Watch threshold set to ${val}%`);
    await renderAll();
  });

  openWebBtn.addEventListener('click', () => {
    chrome.tabs.create({ url: 'https://moglog-web.vercel.app/home' });
  });

  syncNowBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'MOGLOG_FORCE_SYNC_WEB' }, () => {
      showToast('Sync signal sent to Moglog Web');
      renderAll();
    });
  });

  renderAll();
})();
