(() => {
  if (window.__IDM_CHROME_BRIDGE_TOAST_LOADED__) return;
  window.__IDM_CHROME_BRIDGE_TOAST_LOADED__ = true;

  let hostEl = null;
  let shadow = null;
  let listEl = null;
  const cardMap = new Map();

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
        top: 12px;
        right: 14px;
        z-index: 2147483647;
        pointer-events: none;
        font-family: "Segoe UI Variable Text", "Segoe UI", "Microsoft YaHei UI", "Yu Gothic UI", -apple-system, sans-serif;
      }
      .hud-stack {
        display: flex;
        flex-direction: column;
        gap: 8px;
        width: 332px;
        max-width: calc(100vw - 28px);
      }
      .toast-card {
        pointer-events: auto;
        background: #161618;
        color: #f2f2f4;
        border: 1px solid #2c2c31;
        border-left: 2.5px solid #3b82ff;
        border-radius: 7px;
        padding: 10px 12px;
        box-shadow: 0 10px 26px rgba(0, 0, 0, 0.36), 0 2px 6px rgba(0, 0, 0, 0.22);
        animation: hudEnter 0.16s ease-out;
      }
      .toast-card.is-completed {
        border-left-color: #22c55e;
      }
      @keyframes hudEnter {
        from { opacity: 0; transform: translateY(-6px); }
        to   { opacity: 1; transform: translateY(0); }
      }
      .top-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .filename {
        flex: 1;
        min-width: 0;
        font-size: 12.5px;
        font-weight: 600;
        color: #f4f4f5;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .pct-readout {
        font-size: 11.5px;
        font-weight: 650;
        color: #3b82ff;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .toast-card.is-completed .pct-readout {
        color: #22c55e;
      }
      .close-btn {
        all: unset;
        cursor: pointer;
        width: 20px;
        height: 20px;
        border-radius: 4px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: #71717a;
        font-size: 14px;
        line-height: 1;
        flex-shrink: 0;
      }
      .close-btn:hover {
        background: #27272c;
        color: #f4f4f5;
      }
      .bar-track {
        height: 3px;
        border-radius: 1.5px;
        background: #27272c;
        overflow: hidden;
        margin: 8px 0 7px;
      }
      .bar-fill {
        height: 100%;
        min-width: 5px;
        background: #3b82ff;
        transition: width 0.35s ease;
      }
      .toast-card.is-completed .bar-fill {
        background: #22c55e;
      }
      .meta-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 11px;
        color: #a1a1aa;
        font-variant-numeric: tabular-nums;
      }
      .stats {
        display: flex;
        align-items: center;
        gap: 8px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        min-width: 0;
      }
      .actions {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-shrink: 0;
      }
      .act-btn {
        all: unset;
        cursor: pointer;
        height: 22px;
        padding: 0 8px;
        border-radius: 4.5px;
        font-size: 11px;
        font-weight: 600;
        white-space: nowrap;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border: 1px solid #38383f;
        background: #1e1e22;
        color: #e4e4e7;
      }
      .act-btn:hover {
        background: #27272c;
        color: #ffffff;
      }
      .act-btn.primary {
        background: #3b82ff;
        border-color: #3b82ff;
        color: #ffffff;
      }
      .act-btn.primary:hover {
        background: #5b97ff;
        border-color: #5b97ff;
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
          <div class="filename"></div>
          <span class="pct-readout"></span>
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
    const nameEl = card.querySelector('.filename');
    const pctEl = card.querySelector('.pct-readout');
    const fillEl = card.querySelector('.bar-fill');
    const statsEl = card.querySelector('.stats');
    const actionsEl = card.querySelector('.actions');

    closeBtn.title = i18nStrings.closeTip;
    nameEl.textContent = task.fileName || `#${task.id}`;
    nameEl.title = task.savePath || task.fileName || '';

    const pct = isCompleted ? 100 : Math.max(0, Math.min(100, Number(task.progress) || 0));
    pctEl.textContent = isCompleted ? '100%' : (pct > 0 ? `${pct.toFixed(1)}%` : '');
    fillEl.style.width = `${isCompleted ? 100 : Math.max(2, pct)}%`;

    statsEl.innerHTML = '';
    if (isCompleted) {
      const s1 = document.createElement('span');
      s1.textContent = formatBytes(task.totalBytes) || i18nStrings.savedLocal;
      statsEl.appendChild(s1);
    } else {
      const spd = formatSpeed(task.speedBytesPerSec, task.liveSpeedText);
      if (spd) {
        const sSpd = document.createElement('span');
        sSpd.style.color = '#f4f4f5';
        sSpd.textContent = spd;
        statsEl.appendChild(sSpd);
      }
      if (task.totalBytes > 0) {
        const sBytes = document.createElement('span');
        sBytes.textContent = `${formatBytes(task.downloadedBytes) || '0 B'} / ${formatBytes(task.totalBytes)}`;
        statsEl.appendChild(sBytes);
      } else if (!spd) {
        const sWait = document.createElement('span');
        sWait.textContent = i18nStrings.connecting;
        statsEl.appendChild(sWait);
      }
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
