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
        border-left: 2.5px solid var(--state-color);
        border-radius: 6px;
        padding: 10px 12px;
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.20);
        animation: hudEnter 0.16s ease-out;
      }
      .toast-card { --state-color: #a1a1aa; }
      [data-state="downloading"] { --state-color: #3b82ff; }
      [data-state="completed"] { --state-color: #22c55e; }
      [data-state="paused"] { --state-color: #f59e0b; }
      [data-state="error"] { --state-color: #ff7373; }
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
        color: var(--state-color);
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        flex-shrink: 0;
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
        color: #a1a1aa;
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
        background: var(--state-color);
        transition: width 0.35s ease;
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
        flex-wrap: wrap;
        gap: 3px 8px;
        white-space: nowrap;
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
        box-sizing: border-box;
        height: 23px;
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
      .act-btn:focus-visible, .close-btn:focus-visible {
        outline: 2px solid #75a8ff;
        outline-offset: 1px;
      }
      .act-btn:disabled { opacity: 0.55; cursor: not-allowed; }
      .rate { color: #72a6ff; font-weight: 600; }
      @media (prefers-reduced-motion: reduce) {
        .toast-card { animation: none; }
        .bar-fill { transition: none; }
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

  function scheduleAutoHide(taskId, entry) {
    if (entry.autoHideTimer) clearTimeout(entry.autoHideTimer);
    if (entry.hovered || entry.el.matches(':focus-within')) return;
    entry.autoHideTimer = setTimeout(() => {
      if (!entry.hovered && !entry.el.matches(':focus-within')) {
        dismissCard(taskId, entry.el.dataset.state === 'completed');
      }
    }, entry.el.dataset.state === 'completed' ? 8000 : 20000);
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
        if (card.dataset.state !== 'downloading') {
          scheduleAutoHide(task.id, entry);
        }
      });

      card.addEventListener('focusin', () => clearTimeout(entry.autoHideTimer));
      card.addEventListener('focusout', () => {
        queueMicrotask(() => {
          if (card.isConnected && card.dataset.state !== 'downloading') {
            scheduleAutoHide(task.id, entry);
          }
        });
      });
      card.addEventListener('click', (e) => {
        if (e.detail > 1) e.stopPropagation();
      }, true);
      cardMap.set(task.id, entry);
      listEl.appendChild(card);
    }

    const card = entry.el;
    const isCompleted = task.state === 'completed';
    const changed = card.dataset.state !== task.state;
    card.dataset.state = task.state;
    if (changed) {
      clearTimeout(entry.autoHideTimer);
      if (task.state !== 'downloading') scheduleAutoHide(task.id, entry);
    }

    const closeBtn = card.querySelector('.close-btn');
    const nameEl = card.querySelector('.filename');
    const pctEl = card.querySelector('.pct-readout');
    const fillEl = card.querySelector('.bar-fill');
    const statsEl = card.querySelector('.stats');
    const actionsEl = card.querySelector('.actions');

    closeBtn.title = i18nStrings.closeTip;
    closeBtn.setAttribute('aria-label', i18nStrings.closeTip);
    nameEl.textContent = task.fileName || `#${task.id}`;
    nameEl.title = task.fileName || '';

    pctEl.textContent = task.label;
    fillEl.style.width = `${task.progress}%`;

    statsEl.replaceChildren();
    const bytes = document.createElement('span');
    bytes.textContent = task.size;
    statsEl.appendChild(bytes);
    if (task.speed) {
      const speed = document.createElement('span');
      speed.className = 'rate';
      speed.textContent = task.speed;
      statsEl.appendChild(speed);
    }

    const actionKey = `${isCompleted}|${task.fileExists}|${i18nStrings.locale}`;
    if (entry.lastActionKey !== actionKey) {
      entry.lastActionKey = actionKey;
      actionsEl.innerHTML = '';
      if (isCompleted) {
        const openBtn = document.createElement('button');
        openBtn.className = 'act-btn';
        openBtn.disabled = task.fileExists === false;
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
