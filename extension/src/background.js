import { NATIVE_HOST_NAME, DEFAULT_SETTINGS, formatBytes, describeTransfer, transferProgress } from './shared.js';
import { createTranslator, getToastBundle } from './i18n.js';

let nativePort = null;
let reconnectTimer = null;
let reconnectDelayMs = 1500;
let reqCounter = 0;
const pendingRequests = new Map();
const uiPorts = new Set();

let bridgeState = {
  connected: false,
  hostError: null,
  snapshot: null,
  lastUpdated: 0
};

let settings = { ...DEFAULT_SETTINGS };

const trackedToastTaskIds = new Map();
const toastTabs = new Set();
let badgeSuccessClearTimer = null;
let lastStorageSaveTs = 0;
let pendingStorageTimer = null;

async function init() {
  chrome.action.setIcon({
    path: {
      16: 'icons/bridge-16.png',
      32: 'icons/bridge-32.png',
      48: 'icons/bridge-48.png',
      128: 'icons/bridge-128.png'
    }
  }).catch(() => {});

  const stored = await chrome.storage.local.get(['settings', 'cachedSnapshot']);
  if (stored.settings) {
    settings = { ...DEFAULT_SETTINGS, ...stored.settings };
  }
  if (stored.cachedSnapshot) {
    bridgeState.snapshot = stored.cachedSnapshot;
  }

  setupContextMenus();
  setupAlarms();
  connectNativeHost();
}

function setupContextMenus() {
  const t = createTranslator(settings.language);
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'idm-bridge-download-link',
      title: t('ctxDownloadLink'),
      contexts: ['link']
    });
    chrome.contextMenus.create({
      id: 'idm-bridge-download-media',
      title: t('ctxDownloadMedia'),
      contexts: ['image', 'video', 'audio']
    });
  });
}

function setupAlarms() {
  chrome.alarms.create('idm-bridge-watchdog', { periodInMinutes: 0.5 });
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'idm-bridge-watchdog') {
    ensureNativeConnected();
  }
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const targetUrl = info.linkUrl || info.srcUrl;
  if (!targetUrl) return;

  const referer = info.pageUrl || tab?.url || '';
  await sendHostRequest({
    action: 'add_download',
    url: targetUrl,
    referer,
    silent: settings.silentAdd
  });
});

function ensureNativeConnected() {
  if (!nativePort) {
    connectNativeHost();
  }
}

function connectNativeHost() {
  if (nativePort) return;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  try {
    const port = chrome.runtime.connectNative(NATIVE_HOST_NAME);
    nativePort = port;
    port.onMessage.addListener(handleNativeMessage);
    port.onDisconnect.addListener(() => {
      const errMsg = chrome.runtime.lastError?.message || 'Native host disconnected';
      nativePort = null;
      bridgeState.connected = false;
      bridgeState.hostError = errMsg;

      for (const [, pending] of pendingRequests) {
        clearTimeout(pending.timer);
        pending.resolve({ ok: false, message: errMsg });
      }
      pendingRequests.clear();

      updateBadge();
      broadcastStateToUi();
      pushToastStateToTabs('disconnected');
      scheduleReconnect();
    });
  } catch (err) {
    nativePort = null;
    bridgeState.connected = false;
    bridgeState.hostError = err?.message || String(err);
    updateBadge();
    broadcastStateToUi();
    pushToastStateToTabs('disconnected');
    scheduleReconnect();
  }
}

function scheduleReconnect() {
  if (reconnectTimer) return;
  const delay = reconnectDelayMs;
  reconnectDelayMs = Math.min(10000, Math.round(reconnectDelayMs * 1.6));
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectNativeHost();
  }, delay);
}

function handleNativeMessage(msg) {
  if (!msg || typeof msg !== 'object') return;

  if (msg.type === 'response' && msg.requestId) {
    const pending = pendingRequests.get(msg.requestId);
    if (pending) {
      clearTimeout(pending.timer);
      pendingRequests.delete(msg.requestId);
      if (msg.snapshot) {
        applySnapshot(msg.snapshot);
      }
      pending.resolve(msg);
    }
    return;
  }

  if (msg.type === 'snapshot' && msg.snapshot) {
    applySnapshot(msg.snapshot);
    if (msg.isInitial) {
      for (const task of msg.snapshot.tasks || []) {
        if (task.state === 'downloading') {
          trackTaskForToast(task.id);
        }
      }
      pushToastStateToTabs('initial');
    }
    return;
  }

  if (msg.type === 'event') {
    if (msg.snapshot) {
      applySnapshot(msg.snapshot);
    }
    handleLifecycleEvent(msg.eventType, msg.task);
    return;
  }

  if (msg.type === 'heartbeat') {
    bridgeState.lastUpdated = Date.now();
  }
}

function applySnapshot(snapshot) {
  // Cached records stay offline until a fresh snapshot arrives.
  bridgeState.connected = true;
  bridgeState.hostError = null;
  reconnectDelayMs = 1500;
  bridgeState.snapshot = snapshot;
  bridgeState.lastUpdated = Date.now();
  updateBadge();
  broadcastStateToUi();
  persistSnapshotThrottled(snapshot);
}

function persistSnapshotThrottled(snapshot) {
  const now = Date.now();
  if (now - lastStorageSaveTs >= 1500) {
    lastStorageSaveTs = now;
    chrome.storage.local.set({ cachedSnapshot: snapshot });
  } else if (!pendingStorageTimer) {
    pendingStorageTimer = setTimeout(() => {
      pendingStorageTimer = null;
      lastStorageSaveTs = Date.now();
      if (bridgeState.snapshot) {
        chrome.storage.local.set({ cachedSnapshot: bridgeState.snapshot });
      }
    }, 1500);
  }
}

function isBrowserOriginTask(task) {
  return Boolean(task?.fromBrowser || task?.fromChrome || task?.sourceBrowser);
}

function handleLifecycleEvent(eventType, task) {
  if ((eventType === 'task_added' || eventType === 'task_resumed') && task) {
    if (!settings.onlyChromeToast || isBrowserOriginTask(task)) {
      trackTaskForToast(task.id);
      pushToastStateToTabs(eventType, task);
    }
    return;
  }

  if (eventType === 'task_completed' && task) {
    flashCompletedBadge();

    if (!settings.onlyChromeToast || isBrowserOriginTask(task)) {
      const existing = trackedToastTaskIds.get(task.id);
      if (!existing?.dismissed) {
        trackedToastTaskIds.set(task.id, {
          addedAt: existing?.addedAt || Date.now(),
          completedAt: Date.now(),
          dismissed: false
        });
        pushToastStateToTabs('task_completed', task);
      }
    }

    if (settings.desktopNotification) {
      const t = createTranslator(settings.language);
      chrome.notifications.create(`idm-done-${task.id}-${Date.now()}`, {
        type: 'basic',
        iconUrl: 'icons/bridge-128.png',
        title: t('notifyCompleteTitle'),
        message: `${task.fileName} (${formatBytes(task.totalBytes, t('unknownSize'))})`
      });
    }
    return;
  }

  if (eventType === 'tasks_updated') {
    for (const item of bridgeState.snapshot?.tasks || []) {
      if (item.state === 'downloading' && !trackedToastTaskIds.has(item.id)) {
        if (!settings.onlyChromeToast || isBrowserOriginTask(item)) {
          trackTaskForToast(item.id);
        }
      }
    }
    if (trackedToastTaskIds.size > 0) {
      pushToastStateToTabs('tasks_updated');
    }
  }
}

function trackTaskForToast(taskId) {
  const prev = trackedToastTaskIds.get(taskId);
  if (prev?.dismissed) return;
  trackedToastTaskIds.set(taskId, {
    addedAt: prev?.addedAt || Date.now(),
    completedAt: null,
    dismissed: false
  });
}

async function pushToastStateToTabs(eventType, focusTask = null) {
  if (!bridgeState.snapshot) return;

  const now = Date.now();
  const visibleTasks = [];

  const t = createTranslator(settings.language);
  if (bridgeState.connected && settings.inPageToast) {
    const tasksById = new Map((bridgeState.snapshot.tasks || []).map((t) => [t.id, t]));
    for (const [id, meta] of trackedToastTaskIds.entries()) {
      if (meta.dismissed) {
        if (now - meta.addedAt > 120_000) trackedToastTaskIds.delete(id);
        continue;
      }

      const item = tasksById.get(id);
      if (!item) {
        trackedToastTaskIds.delete(id);
        continue;
      }

      if (settings.onlyChromeToast && !isBrowserOriginTask(item)) continue;
      if (item.state === 'completed') {
        if (!meta.completedAt) meta.completedAt = now;
        if (now - meta.completedAt > 15_000) {
          trackedToastTaskIds.delete(id);
          continue;
        }
      } else if (item.state === 'downloading') {
        meta.inactiveAt = null;
      } else {
        // Count from the pause or failure, even for long-running downloads.
        meta.inactiveAt ??= now;
        if (now - meta.inactiveAt > 20_000) {
          trackedToastTaskIds.delete(id);
          continue;
        }
      }

      visibleTasks.push({
        id: item.id,
        fileName: item.fileName,
        fileExists: item.fileExists,
        ...describeTransfer(item, t)
      });
    }
  }

  visibleTasks.sort((a, b) => b.id - a.id);
  const payload = {
    type: 'IDM_BRIDGE_TOAST_SYNC',
    eventType,
    focusTaskId: focusTask?.id || null,
    strings: getToastBundle(settings.language),
    tasks: visibleTasks.slice(0, 3)
  };

  try {
    const activeTabs = visibleTasks.length ? await chrome.tabs.query({ active: true }) : [];
    const previous = new Set(toastTabs);
    toastTabs.clear();
    for (const tab of activeTabs) {
      if (tab.id && tab.url && /^https?:\/\//i.test(tab.url)) {
        toastTabs.add(tab.id);
        previous.delete(tab.id);
        chrome.tabs.sendMessage(tab.id, payload).catch(() => {});
      }
    }
    // Clear stale meters only on tabs that previously displayed them.
    for (const id of previous) {
      chrome.tabs.sendMessage(id, { ...payload, tasks: [] }).catch(() => {});
    }
  } catch {
    // ignore restricted pages
  }
}

function flashCompletedBadge() {
  if (badgeSuccessClearTimer) clearTimeout(badgeSuccessClearTimer);
  const activeCount = bridgeState.snapshot?.env?.activeCount || 0;
  if (activeCount === 0) {
    chrome.action.setBadgeBackgroundColor({ color: '#16a34a' });
    chrome.action.setBadgeText({ text: '✓' });
    badgeSuccessClearTimer = setTimeout(() => {
      badgeSuccessClearTimer = null;
      updateBadge();
    }, 6500);
  }
}

function updateBadge() {
  if (!bridgeState.connected) {
    chrome.action.setBadgeBackgroundColor({ color: '#d97706' });
    chrome.action.setBadgeText({ text: '!' });
    return;
  }

  const snap = bridgeState.snapshot;
  const activeTasks = (snap?.tasks || []).filter((t) => t.state === 'downloading');

  if (activeTasks.length === 1) {
    if (badgeSuccessClearTimer) {
      clearTimeout(badgeSuccessClearTimer);
      badgeSuccessClearTimer = null;
    }
    const pct = Math.min(99, Math.round(transferProgress(activeTasks[0])));
    chrome.action.setBadgeBackgroundColor({ color: '#0055ff' });
    chrome.action.setBadgeText({ text: pct > 0 ? `${pct}%` : '1↓' });
    return;
  }

  if (activeTasks.length > 1) {
    if (badgeSuccessClearTimer) {
      clearTimeout(badgeSuccessClearTimer);
      badgeSuccessClearTimer = null;
    }
    chrome.action.setBadgeBackgroundColor({ color: '#0055ff' });
    chrome.action.setBadgeText({ text: `${activeTasks.length}↓` });
    return;
  }

  if (!badgeSuccessClearTimer) {
    chrome.action.setBadgeText({ text: '' });
  }
}

function sendHostRequest(payload, timeoutMs = 6000) {
  ensureNativeConnected();
  if (!nativePort) {
    return Promise.resolve({
      ok: false,
      message: bridgeState.hostError || 'Host not connected'
    });
  }

  const requestId = `req_${++reqCounter}_${Date.now()}`;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingRequests.delete(requestId);
      resolve({ ok: false, message: 'Host request timed out' });
    }, timeoutMs);

    pendingRequests.set(requestId, { resolve, timer });
    try {
      nativePort.postMessage({ ...payload, requestId });
    } catch (err) {
      clearTimeout(timer);
      pendingRequests.delete(requestId);
      resolve({ ok: false, message: err?.message || 'Request failed' });
    }
  });
}

function broadcastStateToUi() {
  const packet = {
    type: 'IDM_BRIDGE_STATE',
    state: bridgeState,
    settings
  };
  for (const port of uiPorts) {
    try {
      port.postMessage(packet);
    } catch {
      uiPorts.delete(port);
    }
  }
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'idm-bridge-ui') return;

  ensureNativeConnected();
  uiPorts.add(port);
  port.postMessage({
    type: 'IDM_BRIDGE_STATE',
    state: bridgeState,
    settings
  });

  sendHostRequest({ action: 'get_snapshot', limit: 300 });

  port.onDisconnect.addListener(() => {
    uiPorts.delete(port);
  });
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return false;

  if (msg.type === 'IDM_UI_GET_STATE') {
    ensureNativeConnected();
    sendResponse({ state: bridgeState, settings });
    return false;
  }

  if (msg.type === 'IDM_UI_SAVE_SETTINGS') {
    const prevLang = settings.language;
    settings = { ...settings, ...(msg.settings || {}) };
    chrome.storage.local.set({ settings });
    if (settings.language !== prevLang) {
      setupContextMenus();
    }
    if (!settings.inPageToast) {
      trackedToastTaskIds.clear();
    }
    broadcastStateToUi();
    pushToastStateToTabs('settings_updated');
    sendResponse({ ok: true, settings });
    return false;
  }

  if (msg.type === 'IDM_UI_RECONNECT') {
    if (nativePort) {
      try { nativePort.disconnect(); } catch { /* ignore */ }
      nativePort = null;
    }
    connectNativeHost();
    sendHostRequest({ action: 'get_snapshot', limit: 300 }).then(sendResponse);
    return true;
  }

  if (msg.type === 'IDM_TOAST_DISMISS') {
    if (msg.taskId) {
      trackedToastTaskIds.set(msg.taskId, {
        addedAt: Date.now(),
        completedAt: Date.now(),
        dismissed: true
      });
      pushToastStateToTabs('dismissed');
    }
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === 'IDM_HOST_ACTION') {
    sendHostRequest(msg.payload || {}).then((res) => {
      const act = msg.payload?.action;
      if (act === 'add_download' || act === 'resume_task' || act === 'pause_task') {
        setTimeout(() => sendHostRequest({ action: 'get_snapshot', limit: 300 }), 350);
        setTimeout(() => sendHostRequest({ action: 'get_snapshot', limit: 300 }), 1100);
      }
      sendResponse(res);
    });
    return true;
  }

  return false;
});

init();
