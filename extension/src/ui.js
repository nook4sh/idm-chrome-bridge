import {
  DEFAULT_SETTINGS,
  formatBytes,
  formatSpeed,
  formatEta,
  formatRelativeTime,
  extractDomain,
  normalizeCategoryKey,
  getFileKindMeta
} from './shared.js';
import { createTranslator } from './i18n.js';

const ICONS = {
  open: '<svg viewBox="0 0 24 24" width="12.5" height="12.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>',
  folder: '<svg viewBox="0 0 24 24" width="12.5" height="12.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>',
  idm: '<svg viewBox="0 0 24 24" width="12.5" height="12.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>',
  retry: '<svg viewBox="0 0 24 24" width="12.5" height="12.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
  copy: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
  check: '<svg viewBox="0 0 24 24" width="13.5" height="13.5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
  external: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>'
};

const dom = {
  appTitle: document.getElementById('app-title'),
  statusDot: document.getElementById('status-dot'),
  statusText: document.getElementById('status-text'),
  btnToggleAdd: document.getElementById('btn-toggle-add'),
  btnOpenDir: document.getElementById('btn-open-dir'),
  btnOpenIdm: document.getElementById('btn-open-idm'),
  btnOpenSidePanel: document.getElementById('btn-open-sidepanel'),
  btnToggleSettings: document.getElementById('btn-toggle-settings'),

  drawerAdd: document.getElementById('drawer-add'),
  labelDrawerAdd: document.getElementById('label-drawer-add'),
  inputNewUrl: document.getElementById('input-new-url'),
  btnSubmitAdd: document.getElementById('btn-submit-add'),
  chkSilentAdd: document.getElementById('chk-silent-add'),
  labelOptSilent: document.getElementById('label-opt-silent'),
  btnPasteClipboard: document.getElementById('btn-paste-clipboard'),

  drawerSettings: document.getElementById('drawer-settings'),
  labelDrawerSettings: document.getElementById('label-drawer-settings'),
  labelLanguage: document.getElementById('label-language'),
  selectLanguage: document.getElementById('select-language'),
  optLangAuto: document.getElementById('opt-lang-auto'),
  labelTheme: document.getElementById('label-theme'),
  selectTheme: document.getElementById('select-theme'),
  optThemeAuto: document.getElementById('opt-theme-auto'),
  optThemeLight: document.getElementById('opt-theme-light'),
  optThemeDark: document.getElementById('opt-theme-dark'),
  setInPageToast: document.getElementById('set-inpage-toast'),
  labelOptToast: document.getElementById('label-opt-toast'),
  setOnlyChrome: document.getElementById('set-only-chrome'),
  labelOptOnlyChrome: document.getElementById('label-opt-only-chrome'),
  setDesktopNotify: document.getElementById('set-desktop-notify'),
  labelOptNotify: document.getElementById('label-opt-notify'),

  disconnectBanner: document.getElementById('disconnect-banner'),
  disconnectTitle: document.getElementById('disconnect-title'),
  disconnectReason: document.getElementById('disconnect-reason'),
  btnCopyExtId: document.getElementById('btn-copy-ext-id'),
  btnReconnect: document.getElementById('btn-reconnect'),

  inputSearch: document.getElementById('input-search'),
  btnClearSearch: document.getElementById('btn-clear-search'),
  primaryTabs: document.getElementById('primary-tabs'),
  tabLabelAll: document.getElementById('tab-label-all'),
  tabLabelIncomplete: document.getElementById('tab-label-incomplete'),
  tabLabelChrome: document.getElementById('tab-label-chrome'),
  tabBtnChrome: document.getElementById('tab-btn-chrome'),
  categoryTabs: document.getElementById('category-tabs'),
  countAll: document.getElementById('count-all'),
  countIncomplete: document.getElementById('count-incomplete'),
  countChrome: document.getElementById('count-chrome'),

  taskList: document.getElementById('task-list'),
  emptyState: document.getElementById('empty-state'),
  emptyTitle: document.getElementById('empty-title'),
  emptySub: document.getElementById('empty-sub'),
  btnLoadMore: document.getElementById('btn-load-more'),
  feedbackToast: document.getElementById('feedback-toast')
};

let currentState = {
  connected: false,
  hostError: null,
  snapshot: null
};
let currentSettings = { ...DEFAULT_SETTINGS };
let t = createTranslator(currentSettings.language);

let activeFilter = 'all'; // all | incomplete | chrome
let activeCategory = 'all'; // all | app | archive | video | audio | doc | other
let searchQuery = '';
let visibleLimit = 60;

const cardNodeMap = new Map(); // taskId -> { root, refs, actionMode }
let toastTimer = null;

function applyTheme(themeSetting) {
  const mode = ['light', 'dark', 'auto'].includes(themeSetting) ? themeSetting : 'auto';
  document.documentElement.dataset.theme = mode;
}

function applyStaticTranslations() {
  t = createTranslator(currentSettings.language);
  document.documentElement.lang = t.locale.replace('_', '-');
  document.title = t('appTitle');

  dom.appTitle.textContent = t('appTitle');
  dom.btnToggleAdd.title = t('tipNewDownload');
  dom.btnOpenDir.title = t('tipOpenSaveDir');
  dom.btnOpenIdm.title = t('tipWakeIdm');
  if (dom.btnOpenSidePanel) dom.btnOpenSidePanel.title = t('tipOpenSidePanel');
  dom.btnToggleSettings.title = t('tipSettings');

  dom.labelDrawerAdd.textContent = t('drawerAddTitle');
  dom.inputNewUrl.placeholder = t('placeholderNewUrl');
  dom.btnSubmitAdd.textContent = t('btnSend');
  dom.labelOptSilent.textContent = t('optSilentAdd');
  dom.btnPasteClipboard.textContent = t('btnPasteClipboard');

  dom.labelDrawerSettings.textContent = t('drawerSettingsTitle');
  dom.labelLanguage.textContent = t('labelLanguage');
  dom.optLangAuto.textContent = t('langAuto');
  dom.labelTheme.textContent = t('labelTheme');
  dom.optThemeAuto.textContent = t('themeAuto');
  dom.optThemeLight.textContent = t('themeLight');
  dom.optThemeDark.textContent = t('themeDark');
  dom.labelOptToast.textContent = t('optInPageToast');
  dom.labelOptOnlyChrome.textContent = t('optOnlyChrome');
  dom.labelOptNotify.textContent = t('optDesktopNotify');

  dom.disconnectTitle.textContent = t('disconnectTitle');
  if (dom.btnCopyExtId) dom.btnCopyExtId.textContent = t('btnCopyExtId');
  dom.btnReconnect.textContent = t('btnReconnect');

  dom.inputSearch.placeholder = t('placeholderSearch');
  dom.btnClearSearch.title = t('tipClearSearch');

  dom.tabLabelAll.textContent = t('tabAll');
  dom.tabLabelIncomplete.textContent = t('tabIncomplete');
  dom.tabLabelChrome.textContent = t('tabChrome');
  dom.tabBtnChrome.title = t('tipTabChrome');

  for (const chip of dom.categoryTabs.querySelectorAll('.cat-chip')) {
    const key = chip.dataset.cat || 'all';
    chip.textContent = t(`cat_${key}`);
  }

  requestAnimationFrame(updateCategoryFadeMask);
}

function showFeedback(text) {
  if (!text) return;
  dom.feedbackToast.textContent = text;
  dom.feedbackToast.classList.remove('hidden');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    dom.feedbackToast.classList.add('hidden');
  }, 2200);
}

function resolveHostFeedback(res) {
  if (!res) return '';
  if (res.code) {
    const key = `code_${res.code}`;
    const translated = t(key, { detail: res.message || '' });
    if (translated && translated !== key) {
      return translated;
    }
  }
  return res.message || '';
}

async function callHostAction(payload) {
  try {
    const res = await chrome.runtime.sendMessage({
      type: 'IDM_HOST_ACTION',
      payload
    });
    const feedback = resolveHostFeedback(res);
    if (feedback) showFeedback(feedback);
    return res;
  } catch (err) {
    showFeedback(err?.message || 'Error');
    return { ok: false };
  }
}

function saveSettingsPatch(patch) {
  const langChanged = patch.language !== undefined && patch.language !== currentSettings.language;
  const themeChanged = patch.theme !== undefined && patch.theme !== currentSettings.theme;

  currentSettings = { ...currentSettings, ...patch };
  syncSettingsControls();

  if (themeChanged) {
    applyTheme(currentSettings.theme);
  }
  if (langChanged) {
    applyStaticTranslations();
    renderAll();
  }

  chrome.runtime.sendMessage({
    type: 'IDM_UI_SAVE_SETTINGS',
    settings: currentSettings
  });
}

function syncSettingsControls() {
  dom.selectLanguage.value = currentSettings.language || 'auto';
  dom.selectTheme.value = currentSettings.theme || 'auto';
  dom.chkSilentAdd.checked = !!currentSettings.silentAdd;
  dom.setInPageToast.checked = !!currentSettings.inPageToast;
  dom.setOnlyChrome.checked = !!currentSettings.onlyChromeToast;
  dom.setDesktopNotify.checked = !!currentSettings.desktopNotification;
}

function translateLastResult(raw = '') {
  if (!raw) return '';
  if (/cancelled by user/i.test(raw)) return t('noteCancelled');
  if (/time\s*out/i.test(raw)) return t('noteTimeout');
  if (/cannot connect/i.test(raw)) return t('noteCannotConnect');
  return raw;
}

function renderHeaderAndCounts() {
  const snap = currentState.snapshot;
  const env = snap?.env;

  if (!currentState.connected) {
    dom.statusDot.className = 'status-dot';
    dom.statusText.textContent = t('hostDisconnected');
    dom.disconnectBanner.classList.remove('hidden');
    const guide = t('disconnectGuide');
    dom.disconnectReason.textContent = currentState.hostError
      ? `${t('disconnectReasonPrefix', { reason: currentState.hostError })} · ${guide}`
      : guide;
  } else {
    dom.disconnectBanner.classList.add('hidden');
    if (env?.running) {
      dom.statusDot.className = 'status-dot online';
      const ver = env.version ? ` · ${env.version.replace(/\s*Full$/i, '')}` : '';
      dom.statusText.textContent = env.activeCount > 0
        ? `${t('statusDownloading', { count: env.activeCount })}${ver}`
        : `${t('statusRunning')}${ver}`;
    } else if (env?.installed) {
      dom.statusDot.className = 'status-dot standby';
      dom.statusText.textContent = t('statusStandby');
    } else {
      dom.statusDot.className = 'status-dot';
      dom.statusText.textContent = t('statusNotInstalled');
    }
  }

  const tasks = snap?.tasks || [];
  let incompleteCount = 0;
  let activeCount = 0;
  let browserCount = 0;
  for (const item of tasks) {
    if (item.state !== 'completed') incompleteCount++;
    if (item.state === 'downloading') activeCount++;
    if (item.fromBrowser || item.fromChrome || item.sourceBrowser) browserCount++;
  }

  dom.countAll.textContent = String(env?.totalCount || tasks.length);
  dom.countIncomplete.textContent = String(incompleteCount);
  dom.countChrome.textContent = String(browserCount);

  const incTab = dom.primaryTabs.querySelector('[data-filter="incomplete"]');
  if (incTab) {
    incTab.classList.toggle('has-active', activeCount > 0);
  }
}

function getFilteredTasks() {
  const tasks = currentState.snapshot?.tasks || [];
  const q = searchQuery.trim().toLowerCase();

  const filtered = tasks.filter((item) => {
    if (activeFilter === 'incomplete' && item.state === 'completed') return false;
    if (activeFilter === 'chrome' && !(item.fromBrowser || item.fromChrome || item.sourceBrowser)) return false;
    if (activeCategory !== 'all' && normalizeCategoryKey(item) !== activeCategory) return false;

    if (q) {
      const hay = `${item.fileName || ''} ${item.host || ''} ${item.sourcePageUrl || ''} ${item.url || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    const aAct = a.state === 'downloading' ? 1 : 0;
    const bAct = b.state === 'downloading' ? 1 : 0;
    if (aAct !== bAct) return bAct - aAct;
    return b.id - a.id;
  });

  return filtered;
}

function buildCardElement(taskId) {
  const root = document.createElement('article');
  root.className = 'task-card';
  root.dataset.taskId = String(taskId);

  root.innerHTML = `
    <div class="card-header">
      <div class="file-badge"></div>
      <div class="header-main">
        <div class="title-row">
          <div class="task-name"></div>
          <span class="state-pill"></span>
        </div>
        <div class="sub-row">
          <div class="origin-group">
            <span class="chrome-tag hidden">Chrome</span>
            <a class="domain-link hidden" target="_blank" rel="noopener noreferrer"></a>
          </div>
          <span class="meta-time"></span>
        </div>
      </div>
    </div>
    <div class="progress-wrap hidden">
      <div class="progress-bar"></div>
    </div>
    <div class="stats-row">
      <span class="stats-left"></span>
      <span class="stats-right"></span>
    </div>
    <div class="card-actions">
      <div class="actions-left"></div>
      <div class="actions-right"></div>
    </div>
  `;

  const entry = {
    root,
    actionMode: '',
    taskSnapshot: null,
    refs: {
      badge: root.querySelector('.file-badge'),
      name: root.querySelector('.task-name'),
      pill: root.querySelector('.state-pill'),
      chromeTag: root.querySelector('.chrome-tag'),
      domain: root.querySelector('.domain-link'),
      time: root.querySelector('.meta-time'),
      progressWrap: root.querySelector('.progress-wrap'),
      progressBar: root.querySelector('.progress-bar'),
      statsLeft: root.querySelector('.stats-left'),
      statsRight: root.querySelector('.stats-right'),
      actionsLeft: root.querySelector('.actions-left'),
      actionsRight: root.querySelector('.actions-right')
    }
  };

  root.addEventListener('dblclick', () => {
    const item = entry.taskSnapshot;
    if (!item) return;
    if (item.state === 'completed' && item.fileExists) {
      callHostAction({ action: 'open_file', taskId: item.id });
    } else {
      callHostAction({ action: 'open_idm', taskId: item.id });
    }
  });

  return entry;
}

function patchCardElement(entry, task) {
  entry.taskSnapshot = task;
  const { root, refs } = entry;

  const isCompleted = task.state === 'completed';
  const isDownloading = task.state === 'downloading';
  const isMissing = isCompleted && !task.fileExists;

  root.classList.toggle('is-downloading', isDownloading);
  root.classList.toggle('is-missing', isMissing);

  // File kind badge
  const catKey = normalizeCategoryKey(task);
  const kindMeta = getFileKindMeta(task.fileName, catKey);
  refs.badge.textContent = kindMeta.label;
  refs.badge.style.color = kindMeta.color;
  refs.badge.style.background = kindMeta.bg;

  // Title & full path tooltip
  refs.name.textContent = task.fileName || `#${task.id}`;
  refs.name.title = task.savePath
    ? `${task.fileName}\n${t('tipSavedAt', { path: task.savePath })}`
    : task.fileName;

  // Status pill
  if (isCompleted) {
    refs.pill.className = isMissing ? 'state-pill missing' : 'state-pill completed';
    refs.pill.textContent = isMissing ? t('stateMissing') : t('stateCompleted');
  } else if (isDownloading) {
    refs.pill.className = 'state-pill downloading';
    refs.pill.textContent = task.progress > 0
      ? t('stateDownloadingPct', { pct: Number(task.progress).toFixed(1) })
      : t('stateDownloading');
  } else if (task.state === 'error') {
    refs.pill.className = 'state-pill error';
    refs.pill.textContent = t('stateError');
  } else if (task.state === 'queued') {
    refs.pill.className = 'state-pill queued';
    refs.pill.textContent = t('stateQueued');
  } else {
    refs.pill.className = 'state-pill paused';
    refs.pill.textContent = task.progress > 0
      ? t('statePausedPct', { pct: Number(task.progress).toFixed(1) })
      : t('statePaused');
  }

  // Sub-row: [Browser] + Domain (left) | Timestamp (right)
  const browserLabel = task.sourceBrowser || (task.fromChrome ? 'Chrome' : '');
  if (browserLabel) {
    refs.chromeTag.textContent = browserLabel;
    refs.chromeTag.classList.remove('hidden');
  } else {
    refs.chromeTag.classList.add('hidden');
  }
  const domain = extractDomain(task.host, task.sourcePageUrl || task.url);
  if (domain) {
    refs.domain.textContent = domain;
    const linkTarget = task.sourcePageUrl || task.url || '';
    if (/^https?:\/\//i.test(linkTarget)) {
      refs.domain.href = linkTarget;
      refs.domain.title = t('tipOpenSourcePage', { url: linkTarget });
    } else {
      refs.domain.removeAttribute('href');
      refs.domain.title = domain;
    }
    refs.domain.classList.remove('hidden');
  } else {
    refs.domain.classList.add('hidden');
  }

  refs.time.textContent = formatRelativeTime(task.addedAt, task.dateAddedText, t);
  refs.time.title = task.dateAddedText || '';

  // Progress bar
  if (isCompleted) {
    refs.progressWrap.classList.add('hidden');
  } else {
    refs.progressWrap.classList.remove('hidden');
    const rawPct = Math.max(0, Math.min(100, Number(task.progress) || 0));
    const showMin = isDownloading || rawPct > 0;
    const stateCls = task.state === 'error' ? 'error' : (isDownloading ? '' : 'paused');
    refs.progressBar.className = `progress-bar ${stateCls} ${showMin ? 'has-pct' : ''}`.replace(/\s+/g, ' ').trim();
    refs.progressBar.style.width = `${rawPct}%`;
  }

  // Balanced full-width stats row
  const unknownLbl = t('unknownSize');
  if (!isCompleted && task.totalBytes > 0 && task.downloadedBytes > 0 && task.downloadedBytes < task.totalBytes) {
    refs.statsLeft.textContent = `${formatBytes(task.downloadedBytes, '0 B')} / ${formatBytes(task.totalBytes, unknownLbl)}`;
  } else {
    refs.statsLeft.textContent = formatBytes(task.totalBytes, unknownLbl);
  }

  refs.statsRight.className = 'stats-right';
  if (isDownloading) {
    const liveParts = [];
    const spd = formatSpeed(task.speedBytesPerSec, task.liveSpeedText);
    const eta = formatEta(task.etaText, t);
    if (spd) liveParts.push(spd);
    if (eta) liveParts.push(t('etaLeft', { eta }));
    refs.statsRight.textContent = liveParts.join(' · ');
    refs.statsRight.classList.add('is-live');
  } else if (isCompleted) {
    if (task.speedBytesPerSec > 0) {
      refs.statsRight.textContent = t('avgSpeed', { speed: formatSpeed(task.speedBytesPerSec) });
    } else {
      refs.statsRight.textContent = '';
    }
  } else if (task.lastResult) {
    const note = translateLastResult(task.lastResult);
    refs.statsRight.textContent = note;
    refs.statsRight.title = note;
    refs.statsRight.classList.add('is-note');
  } else {
    refs.statsRight.textContent = '';
  }

  // Non-wrapping aligned Action Bar (rebuild only when mode OR locale changes)
  const hasUrl = /^https?:\/\/|^ftp:\/\//i.test(task.url || '');
  const hasSource = /^https?:\/\//i.test(task.sourcePageUrl || '');
  const nextMode = `${t.locale}|${isCompleted ? 'done' : task.state}|${task.fileExists ? 1 : 0}|${hasUrl ? 1 : 0}|${hasSource ? 1 : 0}`;

  if (entry.actionMode !== nextMode) {
    entry.actionMode = nextMode;
    refs.actionsLeft.innerHTML = '';
    refs.actionsRight.innerHTML = '';

    if (isCompleted) {
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'card-btn primary';
      openBtn.innerHTML = `${ICONS.open}<span>${t('btnOpenFile')}</span>`;
      openBtn.disabled = !task.fileExists;
      openBtn.title = task.fileExists ? t('tipOpenFile') : t('tipFileMissing');
      openBtn.addEventListener('click', () => {
        callHostAction({ action: 'open_file', taskId: entry.taskSnapshot.id });
      });
      refs.actionsLeft.appendChild(openBtn);

      const dirBtn = document.createElement('button');
      dirBtn.type = 'button';
      dirBtn.className = 'card-btn';
      dirBtn.innerHTML = `${ICONS.folder}<span>${t('btnRevealFolder')}</span>`;
      dirBtn.title = t('tipRevealFolder');
      dirBtn.addEventListener('click', () => {
        callHostAction({ action: 'reveal_file', taskId: entry.taskSnapshot.id });
      });
      refs.actionsLeft.appendChild(dirBtn);
    } else {
      const locateBtn = document.createElement('button');
      locateBtn.type = 'button';
      locateBtn.className = 'card-btn primary';
      const label = isDownloading ? t('btnViewInIdm') : t('btnResumeInIdm');
      locateBtn.innerHTML = `${ICONS.idm}<span>${label}</span>`;
      locateBtn.title = t('tipLocateInIdm');
      locateBtn.addEventListener('click', () => {
        callHostAction({ action: 'open_idm', taskId: entry.taskSnapshot.id });
      });
      refs.actionsLeft.appendChild(locateBtn);

      if (!isDownloading && hasUrl) {
        const retryBtn = document.createElement('button');
        retryBtn.type = 'button';
        retryBtn.className = 'card-btn';
        retryBtn.innerHTML = `${ICONS.retry}<span>${t('btnRetryDownload')}</span>`;
        retryBtn.title = t('tipRetryDownload');
        retryBtn.addEventListener('click', () => {
          const cur = entry.taskSnapshot;
          callHostAction({
            action: 'add_download',
            url: cur.url,
            referer: cur.referer || cur.sourcePageUrl || '',
            fileName: cur.fileName || '',
            silent: currentSettings.silentAdd
          });
        });
        refs.actionsLeft.appendChild(retryBtn);
      } else {
        const dirBtn = document.createElement('button');
        dirBtn.type = 'button';
        dirBtn.className = 'card-btn';
        dirBtn.innerHTML = `${ICONS.folder}<span>${t('btnRevealFolder')}</span>`;
        dirBtn.title = t('tipRevealFolder');
        dirBtn.addEventListener('click', () => {
          callHostAction({ action: 'reveal_file', taskId: entry.taskSnapshot.id });
        });
        refs.actionsLeft.appendChild(dirBtn);
      }
    }

    if (hasUrl) {
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'util-btn';
      copyBtn.innerHTML = ICONS.copy;
      copyBtn.title = t('tipCopyLink');
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(entry.taskSnapshot.url);
          copyBtn.classList.add('copied');
          copyBtn.innerHTML = ICONS.check;
          copyBtn.title = t('tipCopied');
          showFeedback(t('msgLinkCopied'));
          setTimeout(() => {
            copyBtn.classList.remove('copied');
            copyBtn.innerHTML = ICONS.copy;
            copyBtn.title = t('tipCopyLink');
          }, 1400);
        } catch {
          showFeedback(t('msgCopyFailed'));
        }
      });
      refs.actionsRight.appendChild(copyBtn);
    }

    if (hasSource) {
      const srcBtn = document.createElement('button');
      srcBtn.type = 'button';
      srcBtn.className = 'util-btn';
      srcBtn.innerHTML = ICONS.external;
      srcBtn.title = t('tipOpenSourcePage', { url: entry.taskSnapshot.sourcePageUrl });
      srcBtn.addEventListener('click', () => {
        chrome.tabs.create({ url: entry.taskSnapshot.sourcePageUrl });
      });
      refs.actionsRight.appendChild(srcBtn);
    }
  }
}

function renderTaskList() {
  const filtered = getFilteredTasks();
  const visible = filtered.slice(0, visibleLimit);
  const visibleIds = new Set(visible.map((item) => item.id));

  for (const [id, entry] of cardNodeMap.entries()) {
    if (!visibleIds.has(id)) {
      entry.root.remove();
      cardNodeMap.delete(id);
    }
  }

  let cursor = dom.taskList.firstElementChild;
  for (const task of visible) {
    let entry = cardNodeMap.get(task.id);
    if (!entry) {
      entry = buildCardElement(task.id);
      cardNodeMap.set(task.id, entry);
    }
    patchCardElement(entry, task);

    if (entry.root !== cursor) {
      dom.taskList.insertBefore(entry.root, cursor);
    } else {
      cursor = cursor.nextElementSibling;
    }
  }

  if (filtered.length === 0) {
    dom.emptyState.classList.remove('hidden');
    if (searchQuery.trim()) {
      dom.emptyTitle.textContent = t('emptySearchTitle');
      dom.emptySub.textContent = t('emptySearchSub');
    } else if (activeFilter === 'incomplete') {
      dom.emptyTitle.textContent = t('emptyIncompleteTitle');
      dom.emptySub.textContent = t('emptyIncompleteSub');
    } else {
      dom.emptyTitle.textContent = t('emptyDefaultTitle');
      dom.emptySub.textContent = t('emptyDefaultSub');
    }
  } else {
    dom.emptyState.classList.add('hidden');
  }

  if (filtered.length > visibleLimit) {
    dom.btnLoadMore.classList.remove('hidden');
    dom.btnLoadMore.textContent = t('btnLoadMore', { count: filtered.length - visibleLimit });
  } else {
    dom.btnLoadMore.classList.add('hidden');
  }
}

function renderAll() {
  renderHeaderAndCounts();
  renderTaskList();
}

// Smooth horizontal scroll & dynamic edge-fade mask for category chips
function updateCategoryFadeMask() {
  const el = dom.categoryTabs;
  const maxScroll = el.scrollWidth - el.clientWidth;
  if (maxScroll <= 2) {
    el.classList.remove('fade-left', 'fade-right', 'fade-both');
    return;
  }
  const hasLeft = el.scrollLeft > 3;
  const hasRight = el.scrollLeft < maxScroll - 3;
  el.classList.toggle('fade-both', hasLeft && hasRight);
  el.classList.toggle('fade-left', hasLeft && !hasRight);
  el.classList.toggle('fade-right', !hasLeft && hasRight);
}

dom.categoryTabs.addEventListener('scroll', updateCategoryFadeMask, { passive: true });
dom.categoryTabs.addEventListener('wheel', (e) => {
  if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
    e.preventDefault();
    dom.categoryTabs.scrollLeft += e.deltaY;
  }
}, { passive: false });
window.addEventListener('resize', updateCategoryFadeMask);

// Toolbar & Drawer event bindings
dom.btnToggleAdd.addEventListener('click', () => {
  const willShow = dom.drawerAdd.classList.contains('hidden');
  dom.drawerAdd.classList.toggle('hidden', !willShow);
  dom.drawerSettings.classList.add('hidden');
  dom.btnToggleAdd.classList.toggle('active', willShow);
  dom.btnToggleSettings.classList.remove('active');
  if (willShow) dom.inputNewUrl.focus();
});

dom.btnToggleSettings.addEventListener('click', () => {
  const willShow = dom.drawerSettings.classList.contains('hidden');
  dom.drawerSettings.classList.toggle('hidden', !willShow);
  dom.drawerAdd.classList.add('hidden');
  dom.btnToggleSettings.classList.toggle('active', willShow);
  dom.btnToggleAdd.classList.remove('active');
});

dom.btnOpenDir.addEventListener('click', () => {
  callHostAction({ action: 'open_save_folder' });
});

dom.btnOpenIdm.addEventListener('click', () => {
  callHostAction({ action: 'open_idm' });
});

if (dom.btnOpenSidePanel) {
  dom.btnOpenSidePanel.addEventListener('click', async () => {
    try {
      const win = await chrome.windows.getCurrent();
      if (win?.id && chrome.sidePanel?.open) {
        await chrome.sidePanel.open({ windowId: win.id });
        window.close();
      }
    } catch {
      showFeedback(t('msgSidePanelError'));
    }
  });
}

dom.btnPasteClipboard.addEventListener('click', async () => {
  try {
    const text = (await navigator.clipboard.readText()).trim();
    if (text) {
      dom.inputNewUrl.value = text;
      dom.inputNewUrl.focus();
    } else {
      showFeedback(t('msgClipboardEmpty'));
    }
  } catch {
    showFeedback(t('msgClipboardDenied'));
  }
});

async function submitNewDownload() {
  const url = dom.inputNewUrl.value.trim();
  if (!url) {
    showFeedback(t('msgEnterUrl'));
    dom.inputNewUrl.focus();
    return;
  }

  let referer = '';
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.url && /^https?:\/\//i.test(tab.url)) {
      referer = tab.url;
    }
  } catch {
    // ignore
  }

  const res = await callHostAction({
    action: 'add_download',
    url,
    referer,
    silent: dom.chkSilentAdd.checked
  });

  if (res?.ok) {
    dom.inputNewUrl.value = '';
    dom.drawerAdd.classList.add('hidden');
    dom.btnToggleAdd.classList.remove('active');
  }
}

dom.btnSubmitAdd.addEventListener('click', submitNewDownload);
dom.inputNewUrl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') submitNewDownload();
});

dom.selectLanguage.addEventListener('change', () => {
  saveSettingsPatch({ language: dom.selectLanguage.value });
});
dom.selectTheme.addEventListener('change', () => {
  saveSettingsPatch({ theme: dom.selectTheme.value });
});
dom.chkSilentAdd.addEventListener('change', () => {
  saveSettingsPatch({ silentAdd: dom.chkSilentAdd.checked });
});
dom.setInPageToast.addEventListener('change', () => {
  saveSettingsPatch({ inPageToast: dom.setInPageToast.checked });
});
dom.setOnlyChrome.addEventListener('change', () => {
  saveSettingsPatch({ onlyChromeToast: dom.setOnlyChrome.checked });
});
dom.setDesktopNotify.addEventListener('change', () => {
  saveSettingsPatch({ desktopNotification: dom.setDesktopNotify.checked });
});

if (dom.btnCopyExtId) {
  dom.btnCopyExtId.addEventListener('click', async () => {
    const extId = chrome.runtime?.id || '';
    try {
      await navigator.clipboard.writeText(extId);
      showFeedback(t('msgExtIdCopied', { id: extId }));
    } catch {
      showFeedback(t('msgCopyFailed'));
    }
  });
}

dom.btnReconnect.addEventListener('click', async () => {
  dom.statusText.textContent = t('msgReconnecting');
  const res = await chrome.runtime.sendMessage({ type: 'IDM_UI_RECONNECT' });
  if (res?.ok) {
    showFeedback(t('msgReconnected'));
  } else {
    showFeedback(res?.message || t('msgReconnectFailed'));
  }
});

dom.inputSearch.addEventListener('input', () => {
  searchQuery = dom.inputSearch.value;
  dom.btnClearSearch.classList.toggle('hidden', !searchQuery);
  visibleLimit = 60;
  renderTaskList();
});

dom.btnClearSearch.addEventListener('click', () => {
  dom.inputSearch.value = '';
  searchQuery = '';
  dom.btnClearSearch.classList.add('hidden');
  renderTaskList();
});

// Keyboard shortcuts: `/` focuses search, `Escape` clears search or closes drawers
document.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName;
  if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
    e.preventDefault();
    dom.inputSearch.focus();
  } else if (e.key === 'Escape') {
    if (document.activeElement === dom.inputSearch && dom.inputSearch.value) {
      dom.inputSearch.value = '';
      searchQuery = '';
      dom.btnClearSearch.classList.add('hidden');
      renderTaskList();
    } else {
      dom.drawerAdd.classList.add('hidden');
      dom.drawerSettings.classList.add('hidden');
      dom.btnToggleAdd.classList.remove('active');
      dom.btnToggleSettings.classList.remove('active');
    }
  }
});

dom.primaryTabs.addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-tab');
  if (!btn) return;
  activeFilter = btn.dataset.filter || 'all';
  for (const el of dom.primaryTabs.querySelectorAll('.seg-tab')) {
    el.classList.toggle('active', el === btn);
  }
  visibleLimit = 60;
  renderTaskList();
});

dom.categoryTabs.addEventListener('click', (e) => {
  const chip = e.target.closest('.cat-chip');
  if (!chip) return;
  activeCategory = chip.dataset.cat || 'all';
  for (const el of dom.categoryTabs.querySelectorAll('.cat-chip')) {
    el.classList.toggle('active', el === chip);
  }
  chip.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
  visibleLimit = 60;
  renderTaskList();
});

dom.btnLoadMore.addEventListener('click', () => {
  visibleLimit += 80;
  renderTaskList();
});

// Initial static pass
applyTheme(currentSettings.theme);
applyStaticTranslations();

// Connect streaming port to MV3 background worker
function connectBackgroundStream() {
  chrome.storage.local.get(['cachedSnapshot', 'settings']).then((stored) => {
    if (stored.settings) {
      currentSettings = { ...DEFAULT_SETTINGS, ...stored.settings };
      syncSettingsControls();
      applyTheme(currentSettings.theme);
      applyStaticTranslations();
    }
    if (stored.cachedSnapshot && !currentState.snapshot) {
      currentState.snapshot = stored.cachedSnapshot;
      renderAll();
    }
  });

  const port = chrome.runtime.connect({ name: 'idm-bridge-ui' });
  port.onMessage.addListener((msg) => {
    if (msg?.type === 'IDM_BRIDGE_STATE') {
      currentState = msg.state || currentState;
      if (msg.settings) {
        const prevLang = currentSettings.language;
        const prevTheme = currentSettings.theme;
        currentSettings = { ...DEFAULT_SETTINGS, ...msg.settings };
        syncSettingsControls();
        if (currentSettings.theme !== prevTheme) applyTheme(currentSettings.theme);
        if (currentSettings.language !== prevLang) applyStaticTranslations();
      }
      renderAll();
    }
  });
}

connectBackgroundStream();
