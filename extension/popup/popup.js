/* global chrome, MoglogParser */
(function () {
  'use strict';

  const tabDomainEl = document.getElementById('tab-domain');
  const tabToggleSlot = document.getElementById('tab-toggle-slot');
  const tabDetectionEl = document.getElementById('tab-detection');
  const tabActionsEl = document.getElementById('tab-actions');
  const addSiteForm = document.getElementById('add-site-form');
  const siteInput = document.getElementById('site-input');
  const siteErrorEl = document.getElementById('site-error');
  const approvedListEl = document.getElementById('approved-list');
  const siteCountEl = document.getElementById('site-count');
  const historyListEl = document.getElementById('history-list');
  const openWebBtn = document.getElementById('open-web-btn');
  const syncNowBtn = document.getElementById('sync-now-btn');
  const autoAddSwitch = document.getElementById('auto-add-switch');
  const toastEl = document.getElementById('toast');

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2400);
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
          target: { tabId: injectTabId, allFrames: true },
          files: ['lib/parser.js', 'content/tracker.js']
        });
      } catch {
        // ignore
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
      // ignore
    }
  }

  function formatHostname(pattern) {
    return pattern.replace(/^https?:\/\//, '').replace(/\/\*$/, '');
  }

  async function renderAll() {
    const {
      approvedOrigins = [],
      recentHistory = [],
      autoAddNewShows = true
    } = await getStorage(['approvedOrigins', 'recentHistory', 'autoAddNewShows']);

    const autoAddOn = autoAddNewShows !== false;
    if (autoAddSwitch) {
      autoAddSwitch.classList.toggle('on', autoAddOn);
      autoAddSwitch.setAttribute('aria-checked', String(autoAddOn));
    }

    // Approved Sites Chips
    siteCountEl.textContent = String(approvedOrigins.length);
    approvedListEl.textContent = '';
    if (approvedOrigins.length === 0) {
      const note = document.createElement('div');
      note.className = 'empty-note';
      note.textContent = 'No sites added yet. Enable the current tab above or add a domain.';
      approvedListEl.appendChild(note);
    } else {
      for (const origin of approvedOrigins) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'preset-chip active';
        chip.title = `Remove ${formatHostname(origin)}`;
        chip.textContent = `${formatHostname(origin)}  ×`;
        chip.addEventListener('click', async () => {
          await disableOrigin(origin);
          showToast(`Removed ${formatHostname(origin)}`);
          await renderAll();
        });
        approvedListEl.appendChild(chip);
      }
    }

    // Recent Syncs
    historyListEl.textContent = '';
    if (recentHistory.length === 0) {
      const note = document.createElement('div');
      note.className = 'empty-note';
      note.textContent = 'Episodes you watch will sync here automatically.';
      historyListEl.appendChild(note);
    } else {
      for (const item of recentHistory.slice(0, 5)) {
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

    await renderActiveTab(approvedOrigins);
  }

  async function renderActiveTab(approvedOrigins) {
    tabToggleSlot.textContent = '';
    tabDetectionEl.textContent = '';
    tabActionsEl.textContent = '';

    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = tabs[0];
    if (!tab || !tab.url || !/^https?:\/\//i.test(tab.url)) {
      tabDomainEl.textContent = 'No website open';
      tabDetectionEl.textContent = 'Open any streaming site to track automatically.';
      return;
    }

    const parsedOrigin = MoglogParser.normalizeUserSiteOrigin(tab.url);
    if (!parsedOrigin) {
      tabDomainEl.textContent = 'Unsupported page';
      return;
    }

    tabDomainEl.textContent = parsedOrigin.hostname;

    if (parsedOrigin.hostname === 'moglog-web.vercel.app') {
      tabDetectionEl.textContent = 'Connected. Watched episodes update here instantly.';
      return;
    }

    const isApproved = approvedOrigins.includes(parsedOrigin.originPattern);

    // One-click site switch
    const sw = document.createElement('button');
    sw.type = 'button';
    sw.role = 'switch';
    sw.className = `switch ${isApproved ? 'on' : ''}`;
    sw.setAttribute('aria-checked', String(isApproved));
    sw.setAttribute('aria-label', `Track ${parsedOrigin.hostname}`);
    const thumb = document.createElement('span');
    thumb.className = 'switch-thumb';
    sw.appendChild(thumb);
    sw.addEventListener('click', async () => {
      if (isApproved) {
        await disableOrigin(parsedOrigin.originPattern);
        showToast(`Disabled ${parsedOrigin.hostname}`);
      } else {
        const ok = await enableOrigin(parsedOrigin.originPattern, tab.id);
        if (ok) showToast(`Tracking ${parsedOrigin.hostname}`);
      }
      await renderAll();
    });
    tabToggleSlot.appendChild(sw);

    if (!isApproved) {
      tabDetectionEl.textContent = 'Toggle on to auto-track episodes on this site.';
      return;
    }

    // Ensure tracker is injected into active tab (handles pages opened before extension reload)
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id, allFrames: true },
        files: ['lib/parser.js', 'content/tracker.js']
      });
    } catch {
      // ignore
    }

    const [bgState, tabInfo] = await Promise.all([
      new Promise((resolve) => {
        chrome.runtime.sendMessage({ type: 'MOGLOG_GET_TAB_STATE', tabId: tab.id }, (resp) => {
          if (chrome.runtime.lastError) resolve(null);
          else resolve(resp && resp.state ? resp.state : null);
        });
      }),
      new Promise((resolve) => {
        chrome.tabs.sendMessage(tab.id, { type: 'MOGLOG_INSPECT_TAB' }, (resp) => {
          if (chrome.runtime.lastError) resolve(null);
          else resolve(resp);
        });
      })
    ]);

    const detected = (tabInfo && tabInfo.detected) || (bgState && bgState.detected) || null;

    if (detected) {
      const d = detected;
      const s = String(d.season).padStart(2, '0');
      const e = String(d.episode).padStart(2, '0');

      const titleNode = document.createElement('div');
      titleNode.style.fontWeight = '600';
      titleNode.textContent = d.title;

      const metaNode = document.createElement('div');
      metaNode.className = 'tab-meta';
      metaNode.textContent = `S${s} · EP ${e} · Auto-syncing to Moglog`;

      tabDetectionEl.appendChild(titleNode);
      tabDetectionEl.appendChild(metaNode);

      const syncBtn = document.createElement('button');
      syncBtn.type = 'button';
      syncBtn.className = 'primary-btn';
      syncBtn.textContent = `Sync S${s} · EP ${e} now`;
      syncBtn.addEventListener('click', async () => {
        await new Promise((resolve) => {
          chrome.runtime.sendMessage(
            {
              type: 'MOGLOG_RECORD_WATCH',
              payload: {
                title: d.title,
                season: d.season,
                episode: d.episode,
                progressPct: 100,
                sourceDomain: d.sourceDomain || parsedOrigin.hostname,
                manual: true
              }
            },
            resolve
          );
        });
        showToast(`Synced ${d.title} S${s}E${e}`);
        await renderAll();
      });
      tabActionsEl.appendChild(syncBtn);
    } else {
      const externalIframes = (tabInfo && Array.isArray(tabInfo.iframeOrigins) ? tabInfo.iframeOrigins : []).filter(
        (origin) => !approvedOrigins.includes(origin)
      );
      if (externalIframes.length > 0) {
        const playerOrigin = externalIframes[0];
        const playerHost = formatHostname(playerOrigin);
        tabDetectionEl.textContent = `Video player runs on ${playerHost}. Enable it to detect episodes.`;
        const enableIframeBtn = document.createElement('button');
        enableIframeBtn.type = 'button';
        enableIframeBtn.className = 'primary-btn';
        enableIframeBtn.textContent = `Enable player (${playerHost})`;
        enableIframeBtn.addEventListener('click', async () => {
          const ok = await enableOrigin(playerOrigin, tab.id);
          if (ok) showToast(`Enabled player on ${playerHost}`);
          await renderAll();
        });
        tabActionsEl.appendChild(enableIframeBtn);
      } else {
        tabDetectionEl.textContent = 'Ready. Start playing an episode to auto-sync.';
      }
    }
  }

  addSiteForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    siteErrorEl.hidden = true;
    const parsed = MoglogParser.normalizeUserSiteOrigin(siteInput.value);
    if (!parsed) {
      siteErrorEl.textContent = 'Enter a valid domain (e.g. net11.cc or netflix.com).';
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

  openWebBtn.addEventListener('click', () => {
    chrome.tabs.create({ url: 'https://moglog-web.vercel.app/home' });
  });

  syncNowBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'MOGLOG_FORCE_SYNC_WEB' }, () => {
      showToast('Synced with Moglog Web');
      renderAll();
    });
  });

  if (autoAddSwitch) {
    autoAddSwitch.addEventListener('click', async () => {
      const { autoAddNewShows = true } = await getStorage(['autoAddNewShows']);
      const next = autoAddNewShows === false;
      await setStorage({ autoAddNewShows: next });
      showToast(next ? 'Auto-add new shows enabled' : 'Auto-add new shows disabled');
      await renderAll();
    });
  }

  renderAll();
})();
