export const NATIVE_HOST_NAME = 'com.idm_chrome.bridge';

export const DEFAULT_SETTINGS = {
  language: 'auto', // auto | zh_CN | en | zh_TW | ja
  theme: 'auto',    // auto | light | dark
  inPageToast: true,
  onlyChromeToast: false,
  desktopNotification: false,
  silentAdd: false
};

export function formatBytes(bytes, unknownLabel = '—') {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return unknownLabel;
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let idx = 0;
  let val = num;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  const decimals = idx === 0 ? 0 : (val >= 100 ? 1 : 2);
  return `${val.toFixed(decimals)} ${units[idx]}`;
}

export function formatSpeed(bytesPerSec, liveSpeedText = '') {
  if (liveSpeedText && liveSpeedText.trim()) {
    return liveSpeedText.trim().replace(/\/sec\b/i, '/s');
  }
  const num = Number(bytesPerSec);
  if (!Number.isFinite(num) || num <= 0) return '';
  return `${formatBytes(num, '')}/s`;
}

export function formatEta(etaText = '', t = null) {
  if (!etaText || !etaText.trim()) return '';
  const hUnit = t ? t('unitHour') : 'h';
  const mUnit = t ? t('unitMin') : 'm';
  const sUnit = t ? t('unitSec') : 's';

  return etaText
    .trim()
    .replace(/\s*hour\(s\)\s*/gi, `${hUnit} `)
    .replace(/\s*hours?\s*/gi, `${hUnit} `)
    .replace(/\s*min\(s\)\s*/gi, `${mUnit} `)
    .replace(/\s*min\b\s*/gi, `${mUnit} `)
    .replace(/\s*sec\(s\)\s*/gi, sUnit)
    .replace(/\s*sec\b\s*/gi, sUnit)
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatRelativeTime(unixMs, fallbackText = '', t = null) {
  const ts = Number(unixMs);
  if (!Number.isFinite(ts) || ts <= 0) {
    return fallbackText || '';
  }
  const now = Date.now();
  const diffSec = Math.floor((now - ts) / 1000);
  if (diffSec < 45 && diffSec >= -60) {
    return t ? t('timeJustNow') : 'Just now';
  }
  if (diffSec >= 45 && diffSec < 3600) {
    const n = Math.max(1, Math.floor(diffSec / 60));
    return t ? t('timeMinAgo', { n }) : `${n}m ago`;
  }
  if (diffSec >= 3600 && diffSec < 86400) {
    const n = Math.floor(diffSec / 3600);
    return t ? t('timeHourAgo', { n }) : `${n}h ago`;
  }

  const d = new Date(ts);
  const nowDate = new Date(now);
  const pad = (n) => String(n).padStart(2, '0');
  if (d.getFullYear() === nowDate.getFullYear()) {
    const m = d.getMonth() + 1;
    const day = d.getDate();
    const hh = pad(d.getHours());
    const mm = pad(d.getMinutes());
    return t ? t('timeMonthDay', { m, d: day, hh, mm }) : `${pad(m)}-${pad(day)} ${hh}:${mm}`;
  }
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;
}

// Only the completed state may claim 100%, even if IDM rounds its live reading up.
export function transferProgress(task) {
  if (task.state === 'completed') return 100;
  return Math.min(99.9, Math.max(0, Number(task.progress) || 0));
}

// The background sends the same localized presentation to the isolated page HUD.
export function describeTransfer(task, t, connected = true) {
  const state = !connected && task.state === 'downloading' ? 'offline' : task.state;
  const progress = transferProgress(task);
  const pct = progress.toFixed(1);
  const labels = {
    completed: '100%',
    downloading: progress > 0 ? `${pct}%` : t('stateDownloading'),
    queued: t('stateQueued'),
    paused: progress > 0 ? t('statePausedPct', { pct }) : t('statePaused'),
    error: t('stateError'),
    offline: t('stateOffline')
  };
  const total = formatBytes(task.totalBytes, t('unknownSize'));
  const partial = state !== 'completed' && task.downloadedBytes > 0;
  const bytes = partial ? formatBytes(task.downloadedBytes) : total;
  return {
    state,
    progress,
    label: labels[state] || labels.paused,
    size: partial && task.totalBytes > task.downloadedBytes ? `${bytes} / ${total}` : bytes,
    speed: state === 'downloading' ? formatSpeed(task.speedBytesPerSec, task.liveSpeedText) : ''
  };
}

export function extractDomain(urlOrHost, fallbackUrl = '') {
  if (urlOrHost && !urlOrHost.includes('/')) {
    return urlOrHost;
  }
  for (const candidate of [urlOrHost, fallbackUrl]) {
    if (!candidate) continue;
    try {
      return new URL(candidate).hostname;
    } catch {
      // ignore invalid URL
    }
  }
  return '';
}

export function normalizeCategoryKey(task) {
  if (task?.categoryKey && ['app', 'archive', 'video', 'audio', 'doc', 'other'].includes(task.categoryKey)) {
    return task.categoryKey;
  }
  switch (task?.categoryId) {
    case 1: return 'app';
    case 2: return 'audio';
    case 3: return 'video';
    case 5: return 'doc';
    case 7: return 'archive';
  }
  const fileName = task?.fileName || '';
  const ext = (fileName.includes('.') ? fileName.split('.').pop() : '').toLowerCase();
  if (['exe', 'msi', 'bat', 'cmd', 'apk', 'dmg'].includes(ext)) return 'app';
  if (['zip', '7z', 'rar', 'gz', 'tar', 'bz2', 'xz', 'iso'].includes(ext)) return 'archive';
  if (['mp4', 'mkv', 'webm', 'avi', 'mov', 'flv', 'ts'].includes(ext)) return 'video';
  if (['mp3', 'flac', 'wav', 'm4a', 'aac', 'ogg'].includes(ext)) return 'audio';
  if (['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'md', 'epub'].includes(ext)) return 'doc';
  return 'other';
}

export function getFileKindMeta(fileName = '', categoryKey = 'other') {
  const ext = (fileName.includes('.') ? fileName.split('.').pop() : '').toLowerCase();
  const shortExt = ext && ext.length <= 4 ? ext.toUpperCase() : '';

  if (['iso', 'img', 'vhd', 'wim'].includes(ext)) {
    return { kind: 'disc', label: shortExt || 'ISO' };
  }
  if (['exe', 'msi', 'bat', 'cmd', 'apk', 'dmg'].includes(ext) || categoryKey === 'app') {
    return { kind: 'app', label: shortExt || 'APP' };
  }
  if (['zip', '7z', 'rar', 'gz', 'tar', 'bz2', 'xz'].includes(ext) || categoryKey === 'archive') {
    return { kind: 'archive', label: shortExt || 'ZIP' };
  }
  if (['mp4', 'mkv', 'webm', 'avi', 'mov', 'flv', 'ts'].includes(ext) || categoryKey === 'video') {
    return { kind: 'video', label: shortExt || 'VID' };
  }
  if (['mp3', 'flac', 'wav', 'm4a', 'aac', 'ogg'].includes(ext) || categoryKey === 'audio') {
    return { kind: 'audio', label: shortExt || 'AUD' };
  }
  if (['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'md', 'epub'].includes(ext) || categoryKey === 'doc') {
    return { kind: 'doc', label: shortExt || 'DOC' };
  }
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp'].includes(ext)) {
    return { kind: 'image', label: shortExt || 'IMG' };
  }
  return {
    kind: 'file',
    label: shortExt || 'FILE'
  };
}
