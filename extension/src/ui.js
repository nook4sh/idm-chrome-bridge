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
  play: '<svg viewBox="0 0 24 24" width="10.5" height="10.5" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>',
  pause: '<svg viewBox="0 0 24 24" width="10.5" height="10.5" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>',
  idmWindow: '<svg viewBox="0 0 24 24" width="12.5" height="12.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/><path d="M12 12v4.5m0 0-1.8-1.8M12 16.5l1.8-1.8"/></svg>',
  folder: '<svg viewBox="0 0 24 24" width="12.5" height="12.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>',
  copy: '<svg viewBox="0 0 24 24" width="12.5" height="12.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
  check: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
  external: '<svg viewBox="0 0 24 24" width="12.5" height="12.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>'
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
  searchKbd: document.getElementById('search-kbd'),
  btnClearSearch: document.getElementById('btn-clear-search'),
  selectCategory: document.getElementById('select-category'),
  primaryTabs: document.getElementById('primary-tabs'),
  tabLabelAll: document.getElementById('tab-label-all'),
  tabLabelIncomplete: document.getElementById('tab-label-incomplete'),
  tabLabelChrome: document.getElementById('tab-label-chrome'),
  tabBtnChrome: document.getElementById('tab-btn-chrome'),
  countAll: document.getElementById('count-all'),
  countIncomplete: document.getElementById('count-incomplete'),
  countChrome: document.getElementById('count-chrome'),

  activeList: document.getElementById('active-list'),
  historyList: document.getElementById('history-list'),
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
let visibleLimit = 80;

const activeNodeMap = new Map();
const historyNodeMap = new Map();
let toastTimer = null;

function cleanMajorMinorVersion(rawVer = '') {
  if (!rawVer) return '';
  const m = rawVer.match(/(\d+\.\d+)/);
  return m ? m[1] : rawVer.replace(/^v/i, '').replace(/\s*Full$/i, '').trim();
}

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

  dom.inputSearch.placeholder = t('placeholderSearch').replace(/\s*\([^)]*\)\s*$/, '');
  dom.btnClearSearch.title = t('tipClearSearch');

  dom.tabLabelAll.textContent = t('tabAll');
  dom.tabLabelIncomplete.textContent = t('tabIncomplete');
  dom.tabLabelChrome.textContent = t('tabChrome');
  dom.tabBtnChrome.title = t('tipTabChrome');

  for (const opt of dom.selectCategory.querySelectorAll('option')) {
    const key = opt.dataset.cat || 'all';
    opt.textContent = t(`cat_${key}`);
  }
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

  if (themeChanged) applyTheme(currentSettings.theme);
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
  const isSidePanel = document.body.dataset.view === 'sidepanel';

  dom.statusText.classList.remove('is-active');
  dom.statusText.title = '';

  if (!currentState.connected) {
    dom.statusDot.className = 'status-led';
    dom.statusText.textContent = t('hostDisconnected');
    dom.disconnectBanner.classList.remove('hidden');
    const guide = t('disconnectGuide');
    dom.disconnectReason.textContent = currentState.hostError
      ? `${t('disconnectReasonPrefix', { reason: currentState.hostError })} ${guide}`
      : guide;
  } else {
    dom.disconnectBanner.classList.add('hidden');
    if (env?.running) {
      dom.statusDot.className = 'status-led online';
      const cleanVer = cleanMajorMinorVersion(env.version);
      if (env.version) dom.statusText.title = `IDM ${env.version}`;

      if (env.activeCount > 0) {
        dom.statusText.textContent = t('statusDownloading', { count: env.activeCount });
        dom.statusText.classList.add('is-active');
      } else if (isSidePanel) {
        dom.statusText.textContent = cleanVer
          ? t('statusRunningVer', { ver: cleanVer })
          : t('statusRunning');
      } else {
        dom.statusText.textContent = cleanVer ? `IDM ${cleanVer}` : t('statusRunning');
      }
    } else if (env?.installed) {
      dom.statusDot.className = 'status-led standby';
      dom.statusText.textContent = t('statusStandby');
    } else {
      dom.statusDot.className = 'status-led';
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

  // Only actively transferring tasks float above chronological history
  filtered.sort((a, b) => {
    const aAct = a.state === 'downloading' ? 1 : 0;
    const bAct = b.state === 'downloading' ? 1 : 0;
    if (aAct !== bAct) return bAct - aAct;
    return b.id - a.id;
  });

  return filtered;
}

function wireCopyButton(btn, getTask) {
  btn.addEventListener('click', async (e) => {
    e.stopPropagation();
    const task = getTask();
    if (!task?.url) return;
    try {
      await navigator.clipboard.writeText(task.url);
      btn.classList.add('copied');
      btn.innerHTML = ICONS.check;
      btn.title = t('tipCopied');
      showFeedback(t('msgLinkCopied'));
      setTimeout(() => {
        btn.classList.remove('copied');
        btn.innerHTML = ICONS.copy;
        btn.title = t('tipCopyLink');
      }, 1300);
    } catch {
      showFeedback(t('msgCopyFailed'));
    }
  });
}

// Tier 1 Builder: Active / Incomplete Transfer Module (shown for active downloads & in Incomplete tab)
function buildActiveModule(taskId) {
  const root = document.createElement('article');
  root.className = 'transfer-module';
  root.dataset.taskId = String(taskId);

  root.innerHTML = `
    <div class="tm-head">
      <div class="file-stamp"></div>
      <div class="tm-name"></div>
      <span class="tm-figure"></span>
    </div>
    <div class="tm-meter"><div class="tm-meter-fill"></div></div>
    <div class="tm-foot">
      <div class="tm-telemetry">
        <span class="tm-bytes"></span>
        <span class="tm-rate hidden"></span>
        <span class="tm-eta hidden"></span>
        <span class="tm-note hidden"></span>
      </div>
      <div class="tm-controls"></div>
    </div>
  `;

  const entry = {
    root,
    actionMode: '',
    taskSnapshot: null,
    refs: {
      stamp: root.querySelector('.file-stamp'),
      name: root.querySelector('.tm-name'),
      figure: root.querySelector('.tm-figure'),
      meterFill: root.querySelector('.tm-meter-fill'),
      bytes: root.querySelector('.tm-bytes'),
      rate: root.querySelector('.tm-rate'),
      eta: root.querySelector('.tm-eta'),
      note: root.querySelector('.tm-note'),
      controls: root.querySelector('.tm-controls')
    }
  };

  root.addEventListener('dblclick', () => {
    const item = entry.taskSnapshot;
    if (item) callHostAction({ action: 'open_idm', taskId: item.id });
  });

  return entry;
}

function patchActiveModule(entry, task) {
  entry.taskSnapshot = task;
  const { root, refs } = entry;
  const isDownloading = task.state === 'downloading';
  const isError = task.state === 'error';

  root.classList.toggle('is-downloading', isDownloading);
  root.classList.toggle('is-error', isError);

  const catKey = normalizeCategoryKey(task);
  const kindMeta = getFileKindMeta(task.fileName, catKey);
  refs.stamp.textContent = kindMeta.label;
  refs.stamp.dataset.kind = kindMeta.kind;

  refs.name.textContent = task.fileName || `#${task.id}`;
  refs.name.title = task.savePath
    ? `${task.fileName}\n${t('tipSavedAt', { path: task.savePath })}`
    : task.fileName;

  const pctNum = Math.max(0, Math.min(100, Number(task.progress) || 0));
  if (isDownloading) {
    refs.figure.textContent = pctNum > 0 ? `${pctNum.toFixed(1)}%` : t('stateDownloading');
  } else if (isError) {
    refs.figure.textContent = t('stateError');
  } else if (task.state === 'queued') {
    refs.figure.textContent = t('stateQueued');
  } else {
    refs.figure.textContent = pctNum > 0
      ? t('statePausedPct', { pct: pctNum.toFixed(1) })
      : t('statePaused');
  }

  refs.meterFill.className = `tm-meter-fill ${(isDownloading || pctNum > 0) ? 'has-pct' : ''}`.trim();
  refs.meterFill.style.width = `${pctNum}%`;

  const unknownLbl = t('unknownSize');
  if (task.totalBytes > 0 && task.downloadedBytes > 0 && task.downloadedBytes < task.totalBytes) {
    refs.bytes.textContent = `${formatBytes(task.downloadedBytes, '0 B')} / ${formatBytes(task.totalBytes, unknownLbl)}`;
  } else {
    refs.bytes.textContent = formatBytes(task.totalBytes, unknownLbl);
  }

  if (isDownloading) {
    const spd = formatSpeed(task.speedBytesPerSec, task.liveSpeedText);
    const eta = formatEta(task.etaText, t);
    refs.rate.textContent = spd;
    refs.rate.classList.toggle('hidden', !spd);
    refs.eta.textContent = eta ? t('etaLeft', { eta }) : '';
    refs.eta.classList.toggle('hidden', !eta);
    refs.note.classList.add('hidden');
  } else {
    refs.rate.classList.add('hidden');
    refs.eta.classList.add('hidden');
    const note = translateLastResult(task.lastResult);
    refs.note.textContent = note;
    refs.note.title = note;
    refs.note.classList.toggle('hidden', !note);
  }

  const hasUrl = /^https?:\/\/|^ftp:\/\//i.test(task.url || '');
  const hasSource = /^https?:\/\//i.test(task.sourcePageUrl || '');
  const nextMode = `${t.locale}|${task.state}|${hasUrl ? 1 : 0}|${hasSource ? 1 : 0}`;

  if (entry.actionMode !== nextMode) {
    entry.actionMode = nextMode;
    refs.controls.innerHTML = '';

    // Single calm tactile verb button (Pause when active, Resume when paused/error) — zero clashing solid blue fill
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'act-pill';
    if (isDownloading) {
      toggleBtn.innerHTML = `${ICONS.pause}<span>${t('btnPauseTask')}</span>`;
      toggleBtn.title = t('tipPauseTask');
      toggleBtn.addEventListener('click', () => {
        callHostAction({ action: 'pause_task', taskId: entry.taskSnapshot.id });
      });
    } else {
      toggleBtn.innerHTML = `${ICONS.play}<span>${t('btnResumeInIdm')}</span>`;
      toggleBtn.title = t('tipResumeTask');
      toggleBtn.addEventListener('click', () => {
        callHostAction({ action: 'resume_task', taskId: entry.taskSnapshot.id });
      });
    }
    refs.controls.appendChild(toggleBtn);

    // Uniform icon buttons: Locate in IDM, Copy URL, Open Source Page
    const idmBtn = document.createElement('button');
    idmBtn.type = 'button';
    idmBtn.className = 'act-icon';
    idmBtn.innerHTML = ICONS.idmWindow;
    idmBtn.title = t('tipLocateInIdm');
    idmBtn.addEventListener('click', () => {
      callHostAction({ action: 'open_idm', taskId: entry.taskSnapshot.id });
    });
    refs.controls.appendChild(idmBtn);

    if (hasUrl) {
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'act-icon';
      copyBtn.innerHTML = ICONS.copy;
      copyBtn.title = t('tipCopyLink');
      wireCopyButton(copyBtn, () => entry.taskSnapshot);
      refs.controls.appendChild(copyBtn);
    }

    if (hasSource) {
      const srcBtn = document.createElement('button');
      srcBtn.type = 'button';
      srcBtn.className = 'act-icon';
      srcBtn.innerHTML = ICONS.external;
      srcBtn.title = t('tipOpenSourcePage', { url: entry.taskSnapshot.sourcePageUrl });
      srcBtn.addEventListener('click', () => {
        chrome.tabs.create({ url: entry.taskSnapshot.sourcePageUrl });
      });
      refs.controls.appendChild(srcBtn);
    }
  }
}

// Tier 2 Builder: High-Density Chronological Ledger Row (Completed + Historical Paused/Error in All tab)
function buildHistoryRow(taskId) {
  const root = document.createElement('article');
  root.className = 'ledger-row';
  root.dataset.taskId = String(taskId);

  root.innerHTML = `
    <div class="file-stamp"></div>
    <div class="lr-main">
      <div class="lr-title-line">
        <span class="lr-name"></span>
        <span class="lr-missing-tag hidden"></span>
      </div>
      <div class="lr-meta-line">
        <span class="lr-size"></span>
        <a class="lr-domain hidden" target="_blank" rel="noopener noreferrer"></a>
        <span class="lr-browser hidden"></span>
      </div>
    </div>
    <div class="lr-tail">
      <span class="lr-time"></span>
      <div class="lr-actions"></div>
    </div>
  `;

  const entry = {
    root,
    actionMode: '',
    taskSnapshot: null,
    refs: {
      stamp: root.querySelector('.file-stamp'),
      name: root.querySelector('.lr-name'),
      missingTag: root.querySelector('.lr-missing-tag'),
      size: root.querySelector('.lr-size'),
      domain: root.querySelector('.lr-domain'),
      browser: root.querySelector('.lr-browser'),
      time: root.querySelector('.lr-time'),
      actions: root.querySelector('.lr-actions')
    }
  };

  root.addEventListener('dblclick', () => {
    const item = entry.taskSnapshot;
    if (!item) return;
    if (item.state === 'completed' && item.fileExists) {
      callHostAction({ action: 'open_file', taskId: item.id });
    } else if (item.state !== 'completed') {
      callHostAction({ action: 'open_idm', taskId: item.id });
    }
  });

  return entry;
}

function patchHistoryRow(entry, task) {
  entry.taskSnapshot = task;
  const { root, refs } = entry;
  const isCompleted = task.state === 'completed';
  const isMissing = isCompleted && !task.fileExists;

  root.classList.toggle('is-missing', isMissing);

  const catKey = normalizeCategoryKey(task);
  const kindMeta = getFileKindMeta(task.fileName, catKey);
  refs.stamp.textContent = kindMeta.label;
  refs.stamp.dataset.kind = kindMeta.kind;

  refs.name.textContent = task.fileName || `#${task.id}`;
  refs.name.title = task.savePath
    ? `${task.fileName}\n${t('tipSavedAt', { path: task.savePath })}`
    : task.fileName;

  // Inline exception tag (only for missing completed files or paused/error tasks in chronological view)
  refs.missingTag.className = 'lr-missing-tag hidden';
  if (isMissing) {
    refs.missingTag.textContent = t('stateMissing');
    refs.missingTag.classList.remove('hidden');
  } else if (!isCompleted) {
    const pctNum = Math.max(0, Math.min(100, Number(task.progress) || 0));
    if (task.state === 'error') {
      refs.missingTag.textContent = t('stateError');
      refs.missingTag.classList.add('is-error');
    } else {
      refs.missingTag.textContent = pctNum > 0
        ? t('statePausedPct', { pct: pctNum.toFixed(1) })
        : t('statePaused');
      refs.missingTag.classList.add('is-paused');
    }
    refs.missingTag.classList.remove('hidden');
  }

  const unknownLbl = t('unknownSize');
  if (!isCompleted && task.totalBytes > 0 && task.downloadedBytes > 0 && task.downloadedBytes < task.totalBytes) {
    refs.size.textContent = `${formatBytes(task.downloadedBytes, '0 B')} / ${formatBytes(task.totalBytes, unknownLbl)}`;
  } else {
    refs.size.textContent = formatBytes(task.totalBytes, unknownLbl);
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

  const browserLabel = task.sourceBrowser && task.sourceBrowser !== 'Chrome' ? task.sourceBrowser : '';
  if (browserLabel) {
    refs.browser.textContent = browserLabel;
    refs.browser.classList.remove('hidden');
  } else {
    refs.browser.classList.add('hidden');
  }

  refs.time.textContent = formatRelativeTime(task.addedAt, task.dateAddedText, t);
  refs.time.title = task.dateAddedText || '';

  const hasUrl = /^https?:\/\/|^ftp:\/\//i.test(task.url || '');
  const hasSource = /^https?:\/\//i.test(task.sourcePageUrl || '');
  const nextMode = `${t.locale}|${isCompleted ? 'done' : 'inc'}|${task.fileExists ? 1 : 0}|${hasUrl ? 1 : 0}|${hasSource ? 1 : 0}`;

  if (entry.actionMode !== nextMode) {
    entry.actionMode = nextMode;
    refs.actions.innerHTML = '';

    if (isCompleted) {
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'act-pill';
      openBtn.textContent = t('btnOpenFile');
      openBtn.disabled = !task.fileExists;
      openBtn.title = task.fileExists ? t('tipOpenFile') : t('tipFileMissing');
      openBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        callHostAction({ action: 'open_file', taskId: entry.taskSnapshot.id });
      });
      refs.actions.appendChild(openBtn);

      const dirBtn = document.createElement('button');
      dirBtn.type = 'button';
      dirBtn.className = 'act-icon';
      dirBtn.innerHTML = ICONS.folder;
      dirBtn.title = t('tipRevealFolder');
      dirBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        callHostAction({ action: 'reveal_file', taskId: entry.taskSnapshot.id });
      });
      refs.actions.appendChild(dirBtn);
    } else {
      const resumeBtn = document.createElement('button');
      resumeBtn.type = 'button';
      resumeBtn.className = 'act-pill';
      resumeBtn.innerHTML = `${ICONS.play}<span>${t('btnResumeInIdm')}</span>`;
      resumeBtn.title = t('tipResumeTask');
      resumeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        callHostAction({ action: 'resume_task', taskId: entry.taskSnapshot.id });
      });
      refs.actions.appendChild(resumeBtn);

      const idmBtn = document.createElement('button');
      idmBtn.type = 'button';
      idmBtn.className = 'act-icon';
      idmBtn.innerHTML = ICONS.idmWindow;
      idmBtn.title = t('tipLocateInIdm');
      idmBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        callHostAction({ action: 'open_idm', taskId: entry.taskSnapshot.id });
      });
      refs.actions.appendChild(idmBtn);
    }

    if (hasUrl) {
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'act-icon';
      copyBtn.innerHTML = ICONS.copy;
      copyBtn.title = t('tipCopyLink');
      wireCopyButton(copyBtn, () => entry.taskSnapshot);
      refs.actions.appendChild(copyBtn);
    }

    if (hasSource) {
      const srcBtn = document.createElement('button');
      srcBtn.type = 'button';
      srcBtn.className = 'act-icon';
      srcBtn.innerHTML = ICONS.external;
      srcBtn.title = t('tipOpenSourcePage', { url: entry.taskSnapshot.sourcePageUrl });
      srcBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        chrome.tabs.create({ url: entry.taskSnapshot.sourcePageUrl });
      });
      refs.actions.appendChild(srcBtn);
    }
  }
}

function syncKeyedList(containerEl, nodeMap, items, buildFn, patchFn) {
  const targetIds = new Set(items.map((item) => item.id));
  for (const [id, entry] of nodeMap.entries()) {
    if (!targetIds.has(id)) {
      entry.root.remove();
      nodeMap.delete(id);
    }
  }

  let cursor = containerEl.firstElementChild;
  for (const item of items) {
    let entry = nodeMap.get(item.id);
    if (!entry) {
      entry = buildFn(item.id);
      nodeMap.set(item.id, entry);
    }
    patchFn(entry, item);

    if (entry.root !== cursor) {
      containerEl.insertBefore(entry.root, cursor);
    } else {
      cursor = cursor.nextElementSibling;
    }
  }
}

function renderTaskList() {
  const filtered = getFilteredTasks();
  const visible = filtered.slice(0, visibleLimit);

  const stageItems = [];
  const ledgerItems = [];

  for (const item of visible) {
    // In 'incomplete' tab, show all incomplete items as expanded transfer modules.
    // In 'all' / 'chrome' tabs, ONLY actively transferring ('downloading') items float in the top stage;
    // historical paused/cancelled tasks stay in chronological order inside the compact ledger!
    if (item.state === 'downloading' || (activeFilter === 'incomplete' && item.state !== 'completed')) {
      stageItems.push(item);
    } else {
      ledgerItems.push(item);
    }
  }

  syncKeyedList(dom.activeList, activeNodeMap, stageItems, buildActiveModule, patchActiveModule);
  dom.activeList.classList.toggle('hidden', stageItems.length === 0);

  syncKeyedList(dom.historyList, historyNodeMap, ledgerItems, buildHistoryRow, patchHistoryRow);

  if (filtered.length === 0) {
    dom.emptyState.classList.remove('hidden');
    if (searchQuery.trim() || activeCategory !== 'all') {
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

// Toolbar & Drawer bindings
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

function syncSearchIndicator() {
  const hasVal = searchQuery.length > 0;
  dom.btnClearSearch.classList.toggle('hidden', !hasVal);
  if (dom.searchKbd) dom.searchKbd.classList.toggle('hidden', hasVal);
}

dom.inputSearch.addEventListener('input', () => {
  searchQuery = dom.inputSearch.value;
  syncSearchIndicator();
  visibleLimit = 80;
  renderTaskList();
});

dom.btnClearSearch.addEventListener('click', () => {
  dom.inputSearch.value = '';
  searchQuery = '';
  syncSearchIndicator();
  renderTaskList();
});

dom.selectCategory.addEventListener('change', () => {
  activeCategory = dom.selectCategory.value || 'all';
  dom.selectCategory.classList.toggle('is-filtered', activeCategory !== 'all');
  visibleLimit = 80;
  renderTaskList();
});

document.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName;
  if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
    e.preventDefault();
    dom.inputSearch.focus();
  } else if (e.key === 'Escape') {
    if (document.activeElement === dom.inputSearch && dom.inputSearch.value) {
      dom.inputSearch.value = '';
      searchQuery = '';
      syncSearchIndicator();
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
  const btn = e.target.closest('.nav-tab');
  if (!btn) return;
  activeFilter = btn.dataset.filter || 'all';
  for (const el of dom.primaryTabs.querySelectorAll('.nav-tab')) {
    el.classList.toggle('active', el === btn);
  }
  visibleLimit = 80;
  renderTaskList();
});

dom.btnLoadMore.addEventListener('click', () => {
  visibleLimit += 100;
  renderTaskList();
});

applyTheme(currentSettings.theme);
applyStaticTranslations();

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
