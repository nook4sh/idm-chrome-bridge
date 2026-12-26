import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createTranslator, getToastBundle } from '../extension/src/i18n.js';
import { describeTransfer } from '../extension/src/shared.js';

// Serve the built bundle from memory. No IDM instance, clipboard or web request is needed.
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const path = new URL(route.request().url()).pathname.slice(1);
    if (!/^[a-z0-9-]+\.(html|css|js)$/.test(path)) return route.abort();
    return route.fulfill({ path: fileURLToPath(new URL(`../extension/dist/${path}`, import.meta.url)) });
  });
  await page.addInitScript(() => {
    window.calls = [];
    window.chrome ??= {};
    chrome.storage = { local: { get: async () => ({}) } };
    chrome.runtime = {
      connect: () => ({ onMessage: { addListener(fn) { window.receive = fn; } } }),
      onMessage: { addListener(fn) { window.toast = fn; } },
      sendMessage: async message => {
        if (message.payload) window.calls.push(message.payload.action);
        if (window.deferAction) {
          return new Promise(resolve => { window.finishAction = resolve; });
        }
        return { ok: true };
      }
    };
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async text => { window.copied = text; } }
    });
  });

  const task = {
    fileName: 'Windows11_Client_x64_zh-cn_26300_9457.iso',
    fileExists: true, totalBytes: 8800000000, downloadedBytes: 2851200000,
    url: 'https://download.example.org/build', sourcePageUrl: 'https://example.org/releases',
    progress: 32.4, addedAt: Date.now(), speedBytesPerSec: 19000000, etaText: '5 min 12 sec'
  };
  const tasks = [
    { ...task, id: 4, state: 'downloading' },
    { ...task, id: 3, state: 'paused' },
    { ...task, id: 2, state: 'queued', progress: 0, downloadedBytes: 0 },
    { ...task, id: 1, state: 'completed', sourcePageUrl: '' }
  ];
  const render = (language, theme, connected = true, items = tasks) => page.evaluate(
    msg => window.receive(msg), {
      type: 'IDM_BRIDGE_STATE', settings: { language, theme },
      state: {
        connected, hostError: connected ? null : 'Host unavailable',
        snapshot: { env: { running: true, activeCount: 1 }, tasks: items }
      }
    });
  const row = id => page.locator(`article[data-task-id="${id}"]`);
  const open = async (width, view = 'sidepanel') => {
    await page.setViewportSize({ width, height: 580 });
    await page.goto(`https://idm.test/${view}.html`);
  };

  for (const width of [300, 320, 360, 420, 560]) {
    await open(width, width === 420 ? 'popup' : 'sidepanel');
    for (const locale of ['zh_CN', 'en', 'ja', 'zh_TW']) {
      for (const theme of ['light', 'dark']) {
        await page.mouse.move(0, 0);
        await render(locale, theme);
        const name = row(3).locator('.lr-name');
        const before = await name.boundingBox();
        await row(3).hover();
        assert.ok(before.width > 190 && before.width === (await name.boundingBox()).width);
        assert.equal(await row(2).locator('.lr-missing-tag').textContent(), createTranslator(locale)('stateQueued'));
        assert.equal(await page.locator('.tm-telemetry').evaluate(el => el.scrollWidth <= el.clientWidth), true);
        assert.ok(await page.locator('.tm-eta').isVisible());
        assert.equal(await page.locator('#list-scroll').evaluate(el => el.scrollWidth <= el.clientWidth), true);
      }
    }
  }

  await open(320);
  await render('zh_CN', 'light');
  await page.locator('[data-filter="incomplete"]').click();
  assert.equal(await row(2).locator('.tm-figure').textContent(), '队列中');
  assert.equal(await row(2).locator('.act-pill').textContent(), '定位 IDM');
  await render('zh_CN', 'light', true, [
    { ...task, id: 4, state: 'error', lastResult: 'Cannot download this file. HTTP/1.1 468' }
  ]);
  assert.equal(await row(4).locator('.tm-figure').textContent(), '出错');
  assert.match(await row(4).locator('.tm-note').textContent(), /HTTP 468/);
  assert.ok(await row(4).locator('.tm-rate').isHidden());
  assert.ok(await row(4).locator('.tm-eta').isHidden());
  await render('zh_CN', 'light');
  await page.locator('[data-filter="all"]').click();
  assert.equal(await row(1).locator('.lr-domain').getAttribute('href'), null);
  assert.equal(await row(3).locator('.lr-domain').textContent(), 'example.org');
  await row(1).focus();
  await page.keyboard.press('Tab');
  assert.ok(await row(1).locator('.act-pill:focus').count());
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  const menu = page.locator('.action-menu:popover-open');
  await menu.locator('button:focus').waitFor();
  await page.keyboard.press('Escape');
  await menu.waitFor({ state: 'hidden' });
  assert.ok(await row(1).locator('.more-btn:focus').count());
  await row(1).locator('.more-btn').click();
  await menu.getByRole('button', { name: '文件夹' }).click();
  assert.deepEqual(await page.evaluate(() => calls.splice(0)), ['reveal_file']);

  await render('zh_CN', 'light', false);
  assert.ok(await page.locator('#cached-notice').isVisible());
  assert.ok(await row(4).locator('.act-pill').isDisabled());
  assert.ok(await page.locator('.tm-rate').isHidden());
  assert.ok(await page.locator('.tm-eta').isHidden());
  await row(3).hover();
  await row(3).locator('.more-btn').click();
  await menu.getByRole('button', { name: '复制下载链接' }).click();
  assert.equal(await page.evaluate(() => window.copied), task.url);
  await render('zh_CN', 'light', false, []);
  assert.ok(await page.locator('#empty-state').isHidden());

  // A transfer at the bottom stays under the cursor through a full round trip.
  const tab = filter => page.locator('[data-filter="' + filter + '"]');
  const list = Array.from({ length: 12 }, (_, i) => ({
    ...task, id: 100 + i, addedAt: task.addedAt - i * 1000, fromBrowser: true,
    state: i === 1 ? 'downloading' : 'paused'
  }));
  const last = row(111);
  const toggle = last.locator('.transfer-toggle');
  const position = () => toggle.evaluate(el => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return [x, y, width, height, document.querySelector('#list-scroll').scrollTop];
  });
  const changing = state => list.map(item => item.id === 111
    ? { ...item, state, addedAt: Date.now(), etaText: '2 hours 34 min 56 sec' } : item);
  for (const [width, locale] of [[300, 'en'], [420, 'zh_CN'], [560, 'ja']]) {
    await open(width, width === 420 ? 'popup' : 'sidepanel');
    await render(locale, 'light', true, list);
    await tab('incomplete').click();
    assert.equal(await page.locator('#active-list article').last().getAttribute('data-task-id'), '111');
    await page.evaluate(() => {
      const viewport = document.querySelector('#list-scroll');
      viewport.scrollTop = viewport.scrollHeight;
      window.deferAction = true;
    });
    const before = await position();
    assert.ok(before[4] > 0);
    for (const state of ['downloading', 'paused']) {
      await toggle.click();
      assert.equal(await toggle.getAttribute('aria-busy'), 'true');
      await toggle.evaluate(el => el.click());
      await render(locale, 'light', true, changing(state));
      await page.evaluate(() => window.finishAction({ ok: true }));
      assert.equal(await toggle.getAttribute('aria-busy'), 'false');
      assert.ok(await toggle.evaluate(el => el === document.activeElement));
      assert.deepEqual(await position(), before);
    }
    assert.deepEqual(await page.evaluate(() => calls.splice(0)), ['resume_task', 'pause_task']);
  }

  await render('ja', 'light', true, changing('completed'));
  assert.equal(await last.locator('.tm-figure').textContent(), '完了');
  assert.equal(await last.locator('button').count(), 0);
  await page.waitForTimeout(1000);
  await render('ja', 'light', true, changing('completed'));
  assert.ok(await last.isVisible());
  await last.waitFor({ state: 'detached', timeout: 1700 });

  // Only pauses initiated here stay in the active section, until a tab change.
  await page.evaluate(() => { window.deferAction = false; });
  for (const filter of ['all', 'chrome']) {
    await tab(filter).click();
    await render('zh_CN', 'light', true, changing('downloading'));
    await toggle.click();
    await render('zh_CN', 'light', true, changing('paused'));
    assert.equal(await last.evaluate(el => el.parentElement.id), 'active-list');
    assert.equal(await toggle.textContent(), '继续');
    await tab(filter === 'all' ? 'chrome' : 'all').click();
    assert.equal(await last.evaluate(el => el.parentElement.id), 'history-list');
  }

  await open(420, 'popup');
  await render('en', 'dark');
  await row(1).hover();
  await row(1).getByRole('button', { name: 'Folder' }).dblclick();
  await row(4).locator('.act-pill').dblclick();
  assert.deepEqual(await page.evaluate(() => calls.splice(0)), ['reveal_file', 'pause_task']);
  await row(1).locator('.lr-name').dblclick();
  assert.deepEqual(await page.evaluate(() => calls.splice(0)), ['open_file']);

  await page.addScriptTag({ url: '/toast-content.js' });
  const t = createTranslator('en');
  await page.evaluate(msg => window.toast(msg), {
    type: 'IDM_BRIDGE_TOAST_SYNC', strings: getToastBundle('en'),
    tasks: tasks.map(item => ({ ...item, ...describeTransfer(item, t) }))
  });
  for (const item of tasks) {
    const hud = page.locator(`.toast-card[data-state="${item.state}"]`);
    assert.equal(await hud.locator('.pct-readout').textContent(), describeTransfer(item, t).label);
    assert.equal(await hud.evaluate(el => getComputedStyle(el).animationName), 'none');
    assert.equal(await hud.locator('.bar-fill').evaluate(el => getComputedStyle(el).backgroundColor),
      await hud.locator('.pct-readout').evaluate(el => getComputedStyle(el).color));
  }
  // Replay the actual background -> content script path, including a disconnect.
  await page.evaluate(async task => {
    const noop = () => {};
    const event = { addListener: noop };
    chrome.action = {
      setIcon: async () => {}, setBadgeBackgroundColor: noop,
      setBadgeText: ({ text }) => { window.badge = text; }
    };
    chrome.alarms = { create: noop, onAlarm: event };
    chrome.contextMenus = { removeAll: noop, onClicked: event };
    chrome.storage.local = { get: async () => ({ settings: { language: 'en' } }), set: noop };
    chrome.runtime.onConnect = chrome.runtime.onMessage = event;
    chrome.runtime.connectNative = () => ({
      onMessage: { addListener(fn) { window.nativeMessage = fn; } },
      onDisconnect: { addListener(fn) { window.disconnect = fn; } }
    });
    chrome.tabs = {
      query: async () => [{ id: 1, url: 'https://example.org/' }],
      sendMessage: async (_, msg) => window.toast(msg)
    };
    await import('/background.js');
    window.nativeMessage({
      type: 'snapshot', isInitial: true,
      snapshot: { tasks: [{ ...task, progress: 99.99 }] }
    });
  }, tasks[0]);
  assert.equal(await page.evaluate(() => window.badge), '99%');
  assert.equal(await page.locator('.pct-readout').textContent(), '99.9%');
  await page.evaluate(task => window.nativeMessage({
    type: 'event', eventType: 'tasks_updated',
    snapshot: { tasks: [{ ...task, state: 'paused' }] }
  }), tasks[0]);
  assert.equal(await page.locator('.pct-readout').textContent(), 'Paused 32.4%');
  await page.evaluate(() => window.disconnect());
  assert.equal(await page.locator('.toast-card').count(), 0);
  assert.deepEqual(errors, []);
  console.log('[test:ui] 40 layout combinations, keyboard, overflow, offline, double-click and HUD checks passed');
} finally {
  await browser.close();
}
