(() => {
  if (window.__IDM_CHROME_BRIDGE_TOAST_LOADED__) return;
  window.__IDM_CHROME_BRIDGE_TOAST_LOADED__ = true;

  let hostEl = null;
  let shadow = null;
  let listEl = null;
  const cardMap = new Map(); // taskId -> { el, autoHideTimer, hovered, lastActionKey }

  let i18nStrings = {
    doneKicker: 'IDM Download Complete',
    activeKicker: 'IDM Downloading',
    queuedKicker: 'Captured by IDM',
    savedLocal: 'Saved to disk',
    connecting: 'Connecting...',
    open: 'Open',
    folder: 'Folder',
    locateIdm: 'Open IDM',
    closeTip: 'Dismiss'
  };

  function formatBytes(bytes) {
    const n = Number(bytes);
    if (!Number.isFinite(n) || n <= 0) return '';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let i = 0;
    let v = n;
    while (v >= 1024 && i < units.length - 1) {
      v /= 1024;
      i++;
    }
    return `${v.toFixed(i === 0 ? 0 : (v >= 100 ? 1 : 2))} ${units[i]}`;
  }

  function formatSpeed(bps, liveText) {
    if (liveText && liveText.trim()) return liveText.trim().replace(/\/sec\b/i, '/s');
    const n = Number(bps);
    if (!Number.isFinite(n) || n <= 0) return '';
    return `${formatBytes(n)}/s`;
  }

  function ensureMounted() {
    if (hostEl && document.documentElement.contains(hostEl)) return;

    hostEl = document.createElement('div');
    hostEl.id = 'idm-chrome-bridge-hud';
    shadow = hostEl.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = `
      :host {
        all: initial;
        position: fixed;
        top: 14px;
        right: 16px;
        z-index: 2147483647;
        pointer-events: none;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI Variable Text", "Segoe UI", "Microsoft YaHei UI", sans-serif;
      }
      .hud-stack {
        display: flex;
        flex-direction: column;
        gap: 10px;
        width: 344px;
        max-width: calc(100vw - 32px);
      }
      .toast-card {
        pointer-events: auto;
        background: rgba(15, 23, 42, 0.93);
        backdrop-filter: blur(16px);
        -webkit-backdrop-filter: blur(16px);
        color: #f8fafc;
        border: 1px solid rgba(148, 163, 184, 0.22);
        border-radius: 14px;
        padding: 12px 14px;
        box-shadow: 0 16px 36px -8px rgba(0, 0, 0, 0.45), 0 4px 12px rgba(0, 0, 0, 0.22);
        animation: slideIn 0.22s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .toast-card.is-completed {
        border-color: rgba(16, 185, 129, 0.45);
      }
      @keyframes slideIn {
        from { opacity: 0; transform: translateY(-10px) scale(0.97); }
        to   { opacity: 1; transform: translateY(0) scale(1); }
      }
      .top-row {
        display: flex;
        align-items: center;
        gap: 9px;
      }
      .badge-dot {
        width: 8px;
        height: 8px;
        border-radius: 999px;
        flex-shrink: 0;
        background: #3b82f6;
        box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.22);
      }
      .toast-card.is-completed .badge-dot {
        background: #10b981;
        box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.24);
      }
      .title-wrap {
        flex: 1;
        min-width: 0;
      }
      .kicker {
        font-size: 11px;
        font-weight: 600;
        color: #94a3b8;
        margin-bottom: 2px;
        white-space: nowrap;
      }
      .toast-card.is-completed .kicker {
        color: #34d399;
      }
      .filename {
        font-size: 13px;
        font-weight: 600;
        color: #f1f5f9;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .close-btn {
        all: unset;
        cursor: pointer;
        width: 22px;
        height: 22px;
        border-radius: 6px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: #94a3b8;
        font-size: 15px;
        line-height: 1;
        flex-shrink: 0;
      }
      .close-btn:hover {
        background: rgba(255, 255, 255, 0.1);
        color: #ffffff;
      }
      .bar-track {
        height: 5px;
        border-radius: 999px;
        background: rgba(148, 163, 184, 0.18);
        overflow: hidden;
        margin: 10px 0 8px;
      }
      .bar-fill {
        height: 100%;
        min-width: 6px;
        border-radius: 999px;
        background: linear-gradient(90deg, #10b981, #3b82f6);
        transition: width 0.4s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .toast-card.is-completed .bar-fill {
        background: #10b981;
      }
      .meta-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 11.5px;
        color: #cbd5e1;
        font-variant-numeric: tabular-nums;
      }
      .stats {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        min-width: 0;
      }
      .actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
      .act-btn {
        all: unset;
        cursor: pointer;
        height: 23px;
        padding: 0 9px;
        border-radius: 6px;
        font-size: 11.5px;
        font-weight: 600;
        white-space: nowrap;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: rgba(255, 255, 255, 0.1);
        color: #e2e8f0;
        transition: background 0.15s, transform 0.1s;
      }
      .act-btn:hover {
        background: rgba(255, 255, 255, 0.18);
      }
      .act-btn:active {
        transform: scale(0.97);
      }
      .act-btn.primary {
        background: #10b981;
        color: #052e16;
      }
      .act-btn.primary:hover {
        background: #34d399;
      }
    `;

    listEl = document.createElement('div');
    listEl.className = 'hud-stack';

    shadow.appendChild(style);
    shadow.appendChild(listEl);
    document.documentElement.appendChild(hostEl);
  }

  function dismissCard(taskId, notifyBg = true) {
    const entry = cardMap.get(taskId);
    if (entry) {
      if (entry.autoHideTimer) clearTimeout(entry.autoHideTimer);
      entry.el.remove();
      cardMap.delete(taskId);
    }
    if (notifyBg) {
      chrome.runtime.sendMessage({ type: 'IDM_TOAST_DISMISS', taskId }).catch(() => {});
    }
  }

  function scheduleCompletionAutoHide(taskId, entry) {
    if (entry.autoHideTimer) clearTimeout(entry.autoHideTimer);
    if (entry.hovered) return;
    entry.autoHideTimer = setTimeout(() => {
      if (!entry.hovered) {
        dismissCard(taskId, true);
      }
    }, 8000);
  }

  function createOrUpdateCard(task) {
    ensureMounted();
    let entry = cardMap.get(task.id);

    if (!entry) {
      const card = document.createElement('div');
      card.className = 'toast-card';
      card.innerHTML = `
        <div class="top-row">
          <span class="badge-dot"></span>
          <div class="title-wrap">
            <div class="kicker"></div>
            <div class="filename"></div>
          </div>
          <button class="close-btn">×</button>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width: 0%"></div></div>
        <div class="meta-row">
          <div class="stats"></div>
          <div class="actions"></div>
        </div>
      `;

      entry = { el: card, autoHideTimer: null, hovered: false, lastActionKey: '' };

      card.querySelector('.close-btn').addEventListener('click', () => dismissCard(task.id, true));
      card.addEventListener('mouseenter', () => {
        entry.hovered = true;
        if (entry.autoHideTimer) {
          clearTimeout(entry.autoHideTimer);
          entry.autoHideTimer = null;
        }
      });
      card.addEventListener('mouseleave', () => {
        entry.hovered = false;
        if (card.classList.contains('is-completed')) {
          scheduleCompletionAutoHide(task.id, entry);
        }
      });

      cardMap.set(task.id, entry);
      listEl.appendChild(card);
    }

    const card = entry.el;
    const isCompleted = task.state === 'completed';
    card.classList.toggle('is-completed', isCompleted);

    const closeBtn = card.querySelector('.close-btn');
    const kickerEl = card.querySelector('.kicker');
    const nameEl = card.querySelector('.filename');
    const fillEl = card.querySelector('.bar-fill');
    const statsEl = card.querySelector('.stats');
    const actionsEl = card.querySelector('.actions');

    closeBtn.title = i18nStrings.closeTip;
    kickerEl.textContent = isCompleted
      ? i18nStrings.doneKicker
      : (task.state === 'downloading' ? i18nStrings.activeKicker : i18nStrings.queuedKicker);
    nameEl.textContent = task.fileName || `#${task.id}`;
    nameEl.title = task.savePath || task.fileName || '';

    const pct = isCompleted ? 100 : Math.max(2, Math.min(100, Number(task.progress) || 0));
    fillEl.style.width = `${pct}%`;

    if (isCompleted) {
      statsEl.textContent = formatBytes(task.totalBytes) || i18nStrings.savedLocal;
    } else {
      const parts = [];
      if (task.progress > 0) parts.push(`${Number(task.progress).toFixed(1)}%`);
      const spd = formatSpeed(task.speedBytesPerSec, task.liveSpeedText);
      if (spd) parts.push(spd);
      if (task.totalBytes > 0) {
        parts.push(`${formatBytes(task.downloadedBytes) || '0 B'} / ${formatBytes(task.totalBytes)}`);
      }
      statsEl.textContent = parts.join(' · ') || i18nStrings.connecting;
    }

    const actionKey = `${isCompleted ? 'done' : 'active'}|${i18nStrings.open}|${i18nStrings.locateIdm}`;
    if (entry.lastActionKey !== actionKey) {
      entry.lastActionKey = actionKey;
      actionsEl.innerHTML = '';
      if (isCompleted) {
        const openBtn = document.createElement('button');
        openBtn.className = 'act-btn primary';
        openBtn.textContent = i18nStrings.open;
        openBtn.addEventListener('click', () => {
          chrome.runtime.sendMessage({
            type: 'IDM_HOST_ACTION',
            payload: { action: 'open_file', taskId: task.id }
          });
          dismissCard(task.id, true);
        });

        const dirBtn = document.createElement('button');
        dirBtn.className = 'act-btn';
        dirBtn.textContent = i18nStrings.folder;
        dirBtn.addEventListener('click', () => {
          chrome.runtime.sendMessage({
            type: 'IDM_HOST_ACTION',
            payload: { action: 'reveal_file', taskId: task.id }
          });
        });

        actionsEl.appendChild(openBtn);
        actionsEl.appendChild(dirBtn);
        scheduleCompletionAutoHide(task.id, entry);
      } else {
        const idmBtn = document.createElement('button');
        idmBtn.className = 'act-btn';
        idmBtn.textContent = i18nStrings.locateIdm;
        idmBtn.addEventListener('click', () => {
          chrome.runtime.sendMessage({
            type: 'IDM_HOST_ACTION',
            payload: { action: 'open_idm', taskId: task.id }
          });
        });
        actionsEl.appendChild(idmBtn);
      }
    }
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg || msg.type !== 'IDM_BRIDGE_TOAST_SYNC') return;

    if (msg.strings) {
      i18nStrings = { ...i18nStrings, ...msg.strings };
    }

    const incomingTasks = Array.isArray(msg.tasks) ? msg.tasks : [];
    const incomingIds = new Set(incomingTasks.map((t) => t.id));

    for (const existingId of Array.from(cardMap.keys())) {
      if (!incomingIds.has(existingId)) {
        dismissCard(existingId, false);
      }
    }

    for (const task of incomingTasks) {
      createOrUpdateCard(task);
    }
  });
})();
