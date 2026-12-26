import {
  DEFAULT_SETTINGS,
  describeTransfer,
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
const addedOrder = new Map();
const heldPauses = new Set();
const completionTimers = new Map();
const pendingTransfers = new Set();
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

  dom.inputSearch.placeholder = t('placeholderSearch');
  dom.selectCategory.setAttribute('aria-label', t('labelCategory'));
  document.getElementById('label-details').textContent = t('showDetails');
  document.getElementById('cached-notice').textContent = t('cachedNotice');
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
  // Older native hosts acknowledged the posted command without checking its result.
  if (res.code === 'task_paused' && !res.snapshot) return t('msgPauseRequested');
  if (res.code) {
    const key = `code_${res.code}`;
    const translated = t(key, { detail: res.message || '' });
    if (translated && translated !== key) {
      return translated;
    }
  }
  return res.message || '';
}

const pendingActions = new Set();

async function callHostAction(payload) {
  if (!currentState.connected) {
    showFeedback(t('hostDisconnected'));
    return { ok: false };
  }
  const key = `${payload.action}:${payload.taskId ?? ''}`;
  if (pendingActions.has(key)) return { ok: false };
  pendingActions.add(key);
  try {
    const res = await chrome.runtime.sendMessage({
      type: 'IDM_HOST_ACTION',
      payload
    });
    const feedback = resolveHostFeedback(res);
    // An in-place state change already confirms the action. A toast here would
    // obscure the controls of the last transfer in the viewport.
    const confirmed = res?.ok && res.snapshot && ['task_paused', 'task_resumed'].includes(res.code);
    if (feedback && !confirmed) showFeedback(feedback);
    return res;
  } catch (err) {
    showFeedback(err?.message || 'Error');
    return { ok: false };
  } finally {
    pendingActions.delete(key);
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
  dom.setOnlyChrome.disabled = !currentSettings.inPageToast;
  dom.setOnlyChrome.checked = !!currentSettings.onlyChromeToast;
  dom.setDesktopNotify.checked = !!currentSettings.desktopNotification;
}

function translateLastResult(raw = '') {
  if (!raw) return '';
  const httpError = raw.match(/HTTP\/\d+(?:\.\d+)?\s+([45]\d\d)\b/i);
  if (httpError) return t('noteHttpError', { status: httpError[1] });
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

  const offline = !currentState.connected;
  const connecting = offline && !currentState.hostError;
  for (const btn of [dom.btnToggleAdd, dom.btnSubmitAdd, dom.btnOpenDir, dom.btnOpenIdm]) {
    btn.disabled = offline;
  }
  dom.disconnectBanner.classList.toggle('hidden', !offline || connecting);
  document.getElementById('cached-notice').classList.toggle('hidden', !snap?.tasks?.length);
  document.getElementById('disconnect-details').classList.toggle('hidden', !currentState.hostError);
  document.getElementById('disconnect-error').textContent = currentState.hostError || '';
  dom.disconnectReason.textContent = t('disconnectGuide');
  if (offline) {
    dom.statusDot.className = 'status-led';
    dom.statusText.textContent = t(connecting ? 'connectingHost' : 'hostDisconnected');
  } else {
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
    incTab.classList.toggle('has-active', !offline && activeCount > 0);
  }
}

function isExpanded(task) {
  return activeFilter === 'incomplete' || task.state === 'downloading' ||
    (task.state === 'paused' && heldPauses.has(task.id)) || completionTimers.has(task.id);
}

function updateTransferOrder(tasks) {
  const ids = new Set(tasks.map(item => item.id));
  for (const id of addedOrder.keys()) {
    if (!ids.has(id)) {
      addedOrder.delete(id);
      heldPauses.delete(id);
      clearTimeout(completionTimers.get(id));
      completionTimers.delete(id);
    }
  }

  for (const item of tasks) {
    const { id, state } = item;
    // Some IDM snapshots change timestamps on resume. Keep the original sort
    // key while this panel is open, using task ID to break ties.
    if (!addedOrder.has(id)) addedOrder.set(id, Number(item.addedAt) || 0);
    const previous = activeNodeMap.get(id)?.taskSnapshot;
    if (state !== 'paused' && !pendingTransfers.has(id)) heldPauses.delete(id);
    if (state !== 'completed' && completionTimers.has(id)) {
      clearTimeout(completionTimers.get(id));
      completionTimers.delete(id);
    } else if (state === 'completed' && previous && previous.state !== 'completed' && !completionTimers.has(id)) {
      completionTimers.set(id, setTimeout(() => {
        completionTimers.delete(id);
        renderTaskList();
      }, 2000));
    }
  }
}

function getFilteredTasks() {
  const tasks = currentState.snapshot?.tasks || [];
  const q = searchQuery.trim().toLowerCase();

  const filtered = tasks.filter((item) => {
    if (activeFilter === 'incomplete' && item.state === 'completed' && !completionTimers.has(item.id)) return false;
    if (activeFilter === 'chrome' && !(item.fromBrowser || item.fromChrome || item.sourceBrowser)) return false;
    if (activeCategory !== 'all' && normalizeCategoryKey(item) !== activeCategory) return false;

    if (q) {
      const hay = `${item.fileName || ''} ${item.host || ''} ${item.sourcePageUrl || ''} ${item.url || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    return Number(isExpanded(b)) - Number(isExpanded(a)) ||
      addedOrder.get(b.id) - addedOrder.get(a.id) || b.id - a.id;
  });

  return filtered;
}

function wireCopyButton(btn, getTask) {
  btn.addEventListener('click', async () => {
    const task = getTask();
    if (!task?.url) return;
    try {
      await navigator.clipboard.writeText(task.url);
      btn.classList.add('copied');
      btn.querySelector('svg').outerHTML = ICONS.check;
      btn.title = t('tipCopied');
      showFeedback(t('msgLinkCopied'));
      setTimeout(() => {
        btn.classList.remove('copied');
        btn.querySelector('svg').outerHTML = ICONS.copy;
        btn.title = t('tipCopyLink');
      }, 1300);
    } catch {
      showFeedback(t('msgCopyFailed'));
    }
  });
}

const compactRows = window.matchMedia('(max-width: 399px)');

function setFileName(el, task) {
  const name = task.fileName || `#${task.id}`;
  if (el.textContent !== name) {
    // Keep the version and extension readable when the leading text is clipped.
    const suffix = name.match(/[^_.\s-]{1,6}\.[a-z0-9]{1,6}$/iu)?.[0];
    if (suffix && name.length > 18) {
      const start = document.createElement('span');
      const end = document.createElement('span');
      start.textContent = name.slice(0, -suffix.length);
      end.textContent = suffix;
      el.replaceChildren(start, end);
    } else {
      el.textContent = name;
    }
  }
  el.title = task.savePath ? `${name}\n${t('tipSavedAt', { path: task.savePath })}` : name;
}

function sourcePage(task) {
  if (!task.sourcePageUrl) return null;
  try {
    const source = new URL(task.sourcePageUrl);
    if (['http:', 'https:'].includes(source.protocol) && source.href !== task.url) return source;
  } catch {
    // A download URL alone is not a link to a referring page.
  }
  return null;
}

function wireTaskRow(entry) {
  const { root, refs } = entry;
  root.addEventListener('dblclick', (e) => {
    if (!refs.name.contains(e.target)) return;
    const task = entry.taskSnapshot;
    if (task.state === 'completed' && !task.fileExists) return;
    callHostAction({ action: task.state === 'completed' ? 'open_file' : 'open_idm', taskId: task.id });
  });
  root.addEventListener('click', (e) => {
    if (e.detail > 1 && e.target.closest('button, a')) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);
}

function closeActions() {
  document.querySelector('.action-menu:popover-open')?.hidePopover();
}

document.getElementById('list-scroll').addEventListener('scroll', closeActions);
window.addEventListener('resize', closeActions);
compactRows.addEventListener('change', renderTaskList);

function addOverflow(container, buttons) {
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'act-icon more-btn';
  trigger.title = t('moreActions');
  trigger.setAttribute('aria-label', trigger.title);
  trigger.textContent = '⋯';
  const menu = document.createElement('div');
  menu.className = 'action-menu';
  menu.popover = 'auto';
  trigger.popoverTargetElement = menu;
  for (const btn of buttons) {
    const label = document.createElement('span');
    label.textContent = btn.dataset.label;
    btn.appendChild(label);
    menu.appendChild(btn);
  }
  menu.addEventListener('beforetoggle', (e) => {
    if (e.newState !== 'open') return;
    const rect = trigger.getBoundingClientRect();
    const below = innerHeight - rect.bottom >= rect.top;
    menu.style.right = `${Math.max(8, innerWidth - rect.right)}px`;
    menu.style.top = below ? `${rect.bottom + 4}px` : 'auto';
    menu.style.bottom = below ? 'auto' : `${innerHeight - rect.top + 4}px`;
    menu.style.maxHeight = `${Math.max(rect.top, innerHeight - rect.bottom) - 12}px`;
  });
  menu.addEventListener('toggle', () => {
    if (menu.matches(':popover-open')) menu.querySelector('button:enabled')?.focus({ preventScroll: true });
  });
  menu.addEventListener('click', (e) => {
    if (e.target.closest('button')) menu.hidePopover();
  });
  container.append(trigger, menu);
}

async function toggleTransfer(entry) {
  const { id, state } = entry.taskSnapshot;
  if (pendingTransfers.has(id)) return;
  const pause = state === 'downloading';
  // The new snapshot can arrive before the action response.
  if (pause && activeFilter !== 'incomplete') heldPauses.add(id);
  pendingTransfers.add(id);
  updateToggle(entry);
  try {
    const result = await callHostAction({ action: pause ? 'pause_task' : 'resume_task', taskId: id });
    if ((pause && !result?.ok) || (!pause && result?.ok)) heldPauses.delete(id);
  } finally {
    pendingTransfers.delete(id);
    renderTaskList();
  }
}

function updateToggle(entry) {
  const { id, state } = entry.taskSnapshot;
  const toggle = entry.refs.controls.querySelector('.transfer-toggle');
  if (!toggle) return;
  const pause = state === 'downloading';
  const busy = pendingTransfers.has(id);
  const label = t(pause ? 'btnPauseTask' : 'btnResumeInIdm');
  toggle.setAttribute('aria-busy', String(busy));
  toggle.setAttribute('aria-disabled', String(busy || !currentState.connected));
  if (toggle.getAttribute('aria-label') !== label) {
    toggle.setAttribute('aria-label', label);
    toggle.title = t(pause ? 'tipPauseTask' : 'tipResumeTask');
    toggle.innerHTML = pause ? ICONS.pause : ICONS.play;
    toggle.append(label);
  }
}

function patchActions(entry, compact = false, source = sourcePage(entry.taskSnapshot)) {
  const { taskSnapshot: task, refs } = entry;
  const canCopy = /^(https?|ftp):\/\//i.test(task.url || '');
  const kind = ['completed', 'queued'].includes(task.state) ? task.state : 'transfer';
  const mode = [t.locale, kind, kind === 'completed' && task.fileExists, currentState.connected, compact, canCopy, source?.href].join('|');
  if (entry.actionMode === mode) {
    updateToggle(entry);
    return;
  }
  entry.actionMode = mode;
  const container = refs.controls;
  container.replaceChildren();

  function button(icon, label, tip, action, primary = false) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = primary ? 'act-pill' : 'act-icon';
    btn.title = tip;
    btn.dataset.label = label;
    btn.setAttribute('aria-label', label);
    if (icon) btn.innerHTML = ICONS[icon];
    if (primary) btn.append(label);
    if (action) {
      btn.disabled = !currentState.connected;
      btn.addEventListener('click', () => callHostAction({ action, taskId: task.id }));
    }
    return btn;
  }

  const secondary = [];
  if (task.state === 'completed') {
    const open = button(null, t('btnOpenFile'), t(task.fileExists ? 'tipOpenFile' : 'tipFileMissing'), 'open_file', true);
    if (!task.fileExists) open.disabled = true;
    container.append(open);
    secondary.push(button('folder', t('btnRevealFolder'), t('tipRevealFolder'), 'reveal_file'));
  } else if (task.state === 'queued') {
    container.append(button('idmWindow', t('btnViewInIdm'), t('tipLocateInIdm'), 'open_idm', true));
  } else {
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'act-pill transfer-toggle';
    toggle.disabled = !currentState.connected;
    toggle.addEventListener('click', () => toggleTransfer(entry));
    container.append(toggle);
    updateToggle(entry);
    secondary.push(button('idmWindow', t('btnViewInIdm'), t('tipLocateInIdm'), 'open_idm'));
  }
  if (canCopy) {
    const copy = button('copy', t('tipCopyLink'), t('tipCopyLink'));
    wireCopyButton(copy, () => entry.taskSnapshot);
    secondary.push(copy);
  }
  if (source) {
    const link = button('external', t('openSource'), t('tipOpenSourcePage', { url: source.href }));
    link.addEventListener('click', () => chrome.tabs.create({ url: source.href }));
    secondary.push(link);
  }
  if (compact && secondary.length > 1) addOverflow(container, secondary);
  else container.append(...secondary);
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
        <span class="tm-note hidden"></span>
      </div>
      <span class="tm-eta hidden"></span>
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

  wireTaskRow(entry);

  return entry;
}

function patchActiveModule(entry, task) {
  entry.taskSnapshot = task;
  const { root, refs } = entry;
  const view = describeTransfer(task, t, currentState.connected);
  const isDownloading = view.state === 'downloading';
  root.dataset.state = view.state;

  const catKey = normalizeCategoryKey(task);
  const kindMeta = getFileKindMeta(task.fileName, catKey);
  refs.stamp.textContent = kindMeta.label;
  refs.stamp.dataset.kind = kindMeta.kind;

  setFileName(refs.name, task);
  refs.figure.textContent = view.state === 'completed' ? t('stateCompleted') : view.label;
  refs.meterFill.style.width = `${view.progress}%`;
  refs.bytes.textContent = view.size;

  if (view.state === 'completed') {
    refs.rate.classList.add('hidden');
    refs.eta.classList.add('hidden');
    refs.note.classList.add('hidden');
    // Don't replace Pause with an executable Open button under the pointer.
    refs.controls.replaceChildren();
    entry.actionMode = '';
    return;
  }

  if (isDownloading) {
    const spd = view.speed;
    const eta = formatEta(task.etaText, t);
    refs.rate.textContent = spd;
    refs.rate.classList.toggle('hidden', !spd);
    refs.eta.textContent = eta ? t('etaLeft', { eta }) : '';
    refs.eta.title = refs.eta.textContent;
    refs.eta.classList.toggle('hidden', !eta);
    refs.note.classList.add('hidden');
  } else {
    refs.rate.classList.add('hidden');
    refs.eta.classList.add('hidden');
    const note = translateLastResult(task.lastResult);
    refs.note.textContent = note;
    refs.note.title = task.lastResult || note;
    refs.note.classList.toggle('hidden', !note);
  }

  patchActions(entry);
}

// Tier 2 Builder: High-Density Chronological Ledger Row (Completed + Historical Paused/Error in All tab)
function buildHistoryRow(taskId) {
  const root = document.createElement('article');
  root.className = 'ledger-row';
  root.tabIndex = 0;
  root.dataset.taskId = String(taskId);

  root.innerHTML = `
    <div class="file-stamp"></div>
    <div class="lr-name"></div>
    <div class="lr-meta-line">
      <span class="lr-missing-tag hidden"></span>
      <span class="lr-size"></span>
      <a class="lr-domain hidden" target="_blank" rel="noopener noreferrer"></a>
      <span class="lr-browser hidden"></span>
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
      controls: root.querySelector('.lr-actions')
    }
  };

  wireTaskRow(entry);
  root.addEventListener('keydown', (e) => {
    if (e.target === root && e.key === 'Enter' && !e.repeat) {
      refs.controls.querySelector('.act-pill:enabled')?.click();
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

  setFileName(refs.name, task);
  root.setAttribute('aria-label', refs.name.textContent);
  const view = describeTransfer(task, t, currentState.connected);
  root.dataset.state = view.state;
  refs.missingTag.textContent = isMissing ? t('stateMissing') : view.label;
  refs.missingTag.classList.toggle('hidden', isCompleted && !isMissing);
  refs.missingTag.title = isCompleted ? '' : translateLastResult(task.lastResult);
  if (refs.size.title !== view.size) {
    const [partial, total] = view.size.split(' / ');
    refs.size.textContent = total || partial;
    if (total) {
      const prefix = document.createElement('span');
      prefix.textContent = `${partial} / `;
      refs.size.prepend(prefix);
    }
    refs.size.title = view.size;
  }

  const source = sourcePage(task);
  const domain = source?.hostname || extractDomain(task.host, task.url);
  refs.domain.textContent = domain;
  refs.domain.classList.toggle('hidden', !domain);
  if (source) {
    refs.domain.href = source.href;
    refs.domain.title = t('tipOpenSourcePage', { url: source.href });
  } else {
    refs.domain.removeAttribute('href');
    refs.domain.title = domain;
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

  patchActions(entry, compactRows.matches, source);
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
    if (isExpanded(item)) {
      stageItems.push(item);
    } else {
      ledgerItems.push(item);
    }
  }

  syncKeyedList(dom.activeList, activeNodeMap, stageItems, buildActiveModule, patchActiveModule);
  dom.activeList.classList.toggle('hidden', stageItems.length === 0);

  syncKeyedList(dom.historyList, historyNodeMap, ledgerItems, buildHistoryRow, patchHistoryRow);

  if (filtered.length === 0 && (currentState.connected || currentState.snapshot?.tasks?.length)) {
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
  updateTransferOrder(currentState.snapshot?.tasks || []);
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
  dom.btnReconnect.disabled = true;
  dom.statusText.textContent = t('msgReconnecting');
  const res = await chrome.runtime.sendMessage({ type: 'IDM_UI_RECONNECT' }).catch(() => null);
  dom.btnReconnect.disabled = false;
  renderHeaderAndCounts();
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
  document.getElementById('list-scroll').scrollTop = 0;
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
  document.getElementById('list-scroll').scrollTop = 0;
  renderTaskList();
});

document.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName;
  if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
    e.preventDefault();
    dom.inputSearch.focus();
  } else if (e.key === 'Escape') {
    if (document.querySelector('.action-menu:popover-open')) return;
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
  if (!btn || btn.dataset.filter === activeFilter) return;
  heldPauses.clear();
  for (const timer of completionTimers.values()) clearTimeout(timer);
  completionTimers.clear();
  activeFilter = btn.dataset.filter || 'all';
  for (const el of dom.primaryTabs.querySelectorAll('.nav-tab')) {
    el.classList.toggle('active', el === btn);
  }
  visibleLimit = 80;
  document.getElementById('list-scroll').scrollTop = 0;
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
