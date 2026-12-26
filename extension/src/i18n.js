const MESSAGES = {
  zh_CN: {
    appTitle: 'IDM 下载中心',
    connectingHost: '正在连接本地服务...',
    hostDisconnected: '未连接本地宿主',
    statusDownloading: '正在下载 {count} 项',
    statusRunning: 'IDM 已就绪',
    statusRunningVer: 'IDM {ver} 已就绪',
    statusStandby: '已同步 · IDM 未启动',
    statusNotInstalled: '未检测到 IDM',

    tipNewDownload: '新建 IDM 下载',
    tipOpenSaveDir: '打开 IDM 默认下载目录',
    tipWakeIdm: '唤醒 IDM 主界面',
    tipOpenSidePanel: '固定到 Chrome 侧边栏',
    tipSettings: '语言、外观与提醒设置',

    drawerAddTitle: '新建 IDM 下载任务',
    placeholderNewUrl: '粘贴 http / https / ftp 下载链接...',
    btnSend: '发送',
    optSilentAdd: '静默直下（跳过 IDM 确认框）',
    btnPasteClipboard: '粘贴剪贴板',

    drawerSettingsTitle: '偏好与显示设置',
    labelLanguage: '界面语言',
    langAuto: '跟随浏览器',
    labelTheme: '外观主题',
    themeAuto: '跟随系统',
    themeLight: '浅色',
    themeDark: '深色',
    optInPageToast: '网页右上角显示悬浮下载卡片',
    optOnlyChrome: '悬浮卡片仅提醒浏览器触发的任务',
    optDesktopNotify: '下载完成时发送系统桌面通知',

    disconnectTitle: '尚未连接本地 IDM 桥接宿主',
    disconnectGuide: '请运行安装脚本 install.cmd（或 idm-bridge-host.exe --install）完成注册。',
    disconnectReasonPrefix: '原因：{reason}',
    btnCopyExtId: '复制扩展 ID',
    msgExtIdCopied: '已复制扩展 ID：{id}',
    btnReconnect: '重连',

    placeholderSearch: '搜索文件名、域名或来源网址... (按 / 聚焦)',
    tipClearSearch: '清空搜索',

    tabAll: '全部',
    tabIncomplete: '未完成',
    tabChrome: '浏览器',
    tipTabChrome: '仅显示由浏览器触发的下载',

    cat_all: '全部',
    cat_app: '程序',
    cat_archive: '压缩包',
    cat_video: '视频',
    cat_audio: '音乐',
    cat_doc: '文档',
    cat_other: '其他',

    stateCompleted: '已完成',
    stateMissing: '文件已移走',
    stateDownloading: '下载中',
    stateDownloadingPct: '下载中 {pct}%',
    stateError: '出错',
    stateQueued: '队列中',
    statePaused: '已暂停',
    statePausedPct: '已暂停 {pct}%',

    unknownSize: '未知大小',
    avgSpeed: '均速 {speed}',
    etaLeft: '剩余 {eta}',
    unitHour: '小时',
    unitMin: '分',
    unitSec: '秒',

    timeJustNow: '刚刚',
    timeMinAgo: '{n} 分钟前',
    timeHourAgo: '{n} 小时前',
    timeMonthDay: '{m}月{d}日 {hh}:{mm}',

    noteCancelled: '已取消下载',
    noteTimeout: '连接超时',
    noteCannotConnect: '无法连接服务器',

    btnOpenFile: '打开文件',
    tipOpenFile: '直接打开此文件（也可双击卡片）',
    tipFileMissing: '文件已被移动或删除',
    btnRevealFolder: '文件夹',
    tipRevealFolder: '在资源管理器中定位文件',
    btnViewInIdm: '定位 IDM',
    btnResumeInIdm: '继续',
    btnPauseTask: '暂停',
    tipResumeTask: '在 IDM 中立即继续下载该任务',
    tipPauseTask: '暂停该下载任务',
    tipLocateInIdm: '唤醒 IDM 主界面并选中该任务',
    btnRetryDownload: '重新下载',
    tipRetryDownload: '将原始链接重新发送给 IDM',
    tipCopyLink: '复制下载链接',
    tipCopied: '已复制！',
    tipOpenSourcePage: '打开来源网页：{url}',
    tipSavedAt: '保存位置：{path}',

    emptySearchTitle: '没有找到匹配的下载项',
    emptySearchSub: '请尝试更换搜索关键词或切换筛选标签。',
    emptyIncompleteTitle: '当前没有进行中或未完成的任务',
    emptyIncompleteSub: '所有 IDM 下载任务均已完成。',
    emptyDefaultTitle: '暂无 IDM 下载记录',
    emptyDefaultSub: '当 Chrome 触发下载并由 IDM 接管时，任务会自动实时显示在这里。',
    btnLoadMore: '显示更多记录（剩余 {count} 条）',

    msgClipboardEmpty: '剪贴板为空',
    msgClipboardDenied: '无法读取剪贴板，请按 Ctrl+V 粘贴',
    msgEnterUrl: '请先输入下载链接',
    msgReconnecting: '正在重连...',
    msgReconnected: '已连接本地 IDM 桥接服务',
    msgReconnectFailed: '重连失败',
    msgLinkCopied: '已复制下载链接',
    msgCopyFailed: '复制失败',
    msgSidePanelError: '无法打开侧边栏',

    code_file_opened: '已打开文件',
    code_file_revealed: '已在资源管理器中定位文件',
    code_parent_folder_opened: '文件未找到，已打开所在目录',
    code_default_folder_opened: '已打开 IDM 下载目录',
    code_idm_task_selected: '已在 IDM 中定位并选中该任务',
    code_idm_focused: '已唤醒 IDM 主界面',
    code_idm_launched: '已启动 IDM',
    code_task_resumed: '已通知 IDM 继续下载',
    code_task_paused: '已暂停下载任务',
    code_err_idm_not_running: 'IDM 当前未运行',
    code_download_sent: '已发送至 IDM 下载窗口',
    code_download_sent_silent: '已静默发送至 IDM 开始下载',
    code_err_task_not_found: '未找到对应的 IDM 下载任务',
    code_err_file_missing: '目标文件不存在（可能已被移动或删除）',
    code_err_dir_missing: '目标保存目录不存在',
    code_err_empty_url: '下载链接不能为空',
    code_err_invalid_url: '仅支持 http / https / ftp 下载链接',
    code_err_idm_not_found: '未找到 IDM 程序或 COM 接口',
    code_err_open_failed: '打开失败：{detail}',
    code_err_idm_launch_failed: '调用 IDM 失败：{detail}',

    ctxDownloadLink: '使用 IDM 下载此链接',
    ctxDownloadMedia: '使用 IDM 下载此媒体资源',
    notifyCompleteTitle: 'IDM 下载完成',

    toastDoneKicker: 'IDM 下载已完成',
    toastActiveKicker: 'IDM 正在高速下载',
    toastQueuedKicker: 'IDM 已接管下载任务',
    toastSavedLocal: '已保存至本地',
    toastConnecting: '连接中...',
    toastOpen: '打开',
    toastFolder: '文件夹',
    toastLocateIdm: '定位 IDM',
    toastCloseTip: '关闭提示'
  },

  en: {
    appTitle: 'IDM Download Center',
    connectingHost: 'Connecting to local bridge...',
    hostDisconnected: 'Host Disconnected',
    statusDownloading: 'Downloading {count}',
    statusRunning: 'IDM Ready',
    statusRunningVer: 'IDM {ver} Ready',
    statusStandby: 'Synced · IDM Idle',
    statusNotInstalled: 'IDM Not Found',

    tipNewDownload: 'New IDM Download',
    tipOpenSaveDir: 'Open IDM Default Download Folder',
    tipWakeIdm: 'Open IDM Main Window',
    tipOpenSidePanel: 'Pin to Chrome Side Panel',
    tipSettings: 'Language, Theme & Alert Settings',

    drawerAddTitle: 'Send URL to IDM',
    placeholderNewUrl: 'Paste http / https / ftp download URL...',
    btnSend: 'Send',
    optSilentAdd: 'Start immediately (skip IDM dialog)',
    btnPasteClipboard: 'Paste Clipboard',

    drawerSettingsTitle: 'Preferences & Appearance',
    labelLanguage: 'Language',
    langAuto: 'Browser Default',
    labelTheme: 'Theme',
    themeAuto: 'System',
    themeLight: 'Light',
    themeDark: 'Dark',
    optInPageToast: 'Show floating progress card on pages',
    optOnlyChrome: 'Only show floating card for browser downloads',
    optDesktopNotify: 'Desktop notification on completion',

    disconnectTitle: 'Local IDM Bridge Host Not Connected',
    disconnectGuide: 'Run install.cmd (or idm-bridge-host.exe --install) to register the host.',
    disconnectReasonPrefix: 'Reason: {reason}',
    btnCopyExtId: 'Copy ID',
    msgExtIdCopied: 'Copied Extension ID: {id}',
    btnReconnect: 'Retry',

    placeholderSearch: 'Search filename, domain, or URL... (Press /)',
    tipClearSearch: 'Clear search',

    tabAll: 'All',
    tabIncomplete: 'Incomplete',
    tabChrome: 'Browser',
    tipTabChrome: 'Downloads triggered from browsers',

    cat_all: 'All',
    cat_app: 'Apps',
    cat_archive: 'Archives',
    cat_video: 'Video',
    cat_audio: 'Audio',
    cat_doc: 'Docs',
    cat_other: 'Other',

    stateCompleted: 'Done',
    stateMissing: 'Moved',
    stateDownloading: 'Active',
    stateDownloadingPct: '{pct}%',
    stateError: 'Error',
    stateQueued: 'Queued',
    statePaused: 'Paused',
    statePausedPct: 'Paused {pct}%',

    unknownSize: 'Unknown size',
    avgSpeed: 'Avg {speed}',
    etaLeft: '{eta} left',
    unitHour: 'h',
    unitMin: 'm',
    unitSec: 's',

    timeJustNow: 'Just now',
    timeMinAgo: '{n}m ago',
    timeHourAgo: '{n}h ago',
    timeMonthDay: '{m}/{d} {hh}:{mm}',

    noteCancelled: 'Cancelled by user',
    noteTimeout: 'Connection timed out',
    noteCannotConnect: 'Cannot connect to server',

    btnOpenFile: 'Open',
    tipOpenFile: 'Open file (or double-click card)',
    tipFileMissing: 'File was moved or deleted',
    btnRevealFolder: 'Folder',
    tipRevealFolder: 'Show in File Explorer',
    btnViewInIdm: 'Open IDM',
    btnResumeInIdm: 'Resume',
    btnPauseTask: 'Pause',
    tipResumeTask: 'Resume this download in IDM',
    tipPauseTask: 'Pause this download in IDM',
    tipLocateInIdm: 'Open IDM and highlight this task',
    btnRetryDownload: 'Retry',
    tipRetryDownload: 'Re-send original link to IDM',
    tipCopyLink: 'Copy download URL',
    tipCopied: 'Copied!',
    tipOpenSourcePage: 'Open source page: {url}',
    tipSavedAt: 'Saved at: {path}',

    emptySearchTitle: 'No matching downloads',
    emptySearchSub: 'Try a different keyword or filter tab.',
    emptyIncompleteTitle: 'No active or incomplete tasks',
    emptyIncompleteSub: 'All IDM downloads are complete.',
    emptyDefaultTitle: 'No IDM downloads yet',
    emptyDefaultSub: 'Downloads intercepted by IDM from Chrome will appear here in real time.',
    btnLoadMore: 'Show more ({count} remaining)',

    msgClipboardEmpty: 'Clipboard is empty',
    msgClipboardDenied: 'Cannot access clipboard, press Ctrl+V instead',
    msgEnterUrl: 'Please enter a download URL',
    msgReconnecting: 'Reconnecting...',
    msgReconnected: 'Connected to IDM Bridge Host',
    msgReconnectFailed: 'Reconnection failed',
    msgLinkCopied: 'Download link copied',
    msgCopyFailed: 'Failed to copy link',
    msgSidePanelError: 'Could not open Side Panel',

    code_file_opened: 'Opened file',
    code_file_revealed: 'Highlighted in File Explorer',
    code_parent_folder_opened: 'File moved — opened target folder',
    code_default_folder_opened: 'Opened IDM download folder',
    code_idm_task_selected: 'Selected task in IDM',
    code_idm_focused: 'Brought IDM to foreground',
    code_idm_launched: 'Launched IDM',
    code_task_resumed: 'Resumed download in IDM',
    code_task_paused: 'Paused download in IDM',
    code_err_idm_not_running: 'IDM is not currently running',
    code_download_sent: 'Sent link to IDM',
    code_download_sent_silent: 'Started silent download in IDM',
    code_err_task_not_found: 'IDM task not found',
    code_err_file_missing: 'File does not exist (moved or deleted)',
    code_err_dir_missing: 'Target folder does not exist',
    code_err_empty_url: 'URL cannot be empty',
    code_err_invalid_url: 'Only http / https / ftp URLs are supported',
    code_err_idm_not_found: 'IDM executable or COM interface not found',
    code_err_open_failed: 'Failed to open: {detail}',
    code_err_idm_launch_failed: 'Failed to invoke IDM: {detail}',

    ctxDownloadLink: 'Download Link with IDM',
    ctxDownloadMedia: 'Download Media with IDM',
    notifyCompleteTitle: 'IDM Download Complete',

    toastDoneKicker: 'IDM Download Complete',
    toastActiveKicker: 'IDM Downloading',
    toastQueuedKicker: 'Captured by IDM',
    toastSavedLocal: 'Saved to disk',
    toastConnecting: 'Connecting...',
    toastOpen: 'Open',
    toastFolder: 'Folder',
    toastLocateIdm: 'Open IDM',
    toastCloseTip: 'Dismiss'
  },

  zh_TW: {
    appTitle: 'IDM 下載中心',
    connectingHost: '正在連線本機服務...',
    hostDisconnected: '未連線本機宿主',
    statusDownloading: '正在下載 {count} 項',
    statusRunning: 'IDM 已就緒',
    statusRunningVer: 'IDM {ver} 已就緒',
    statusStandby: '已同步 · IDM 未啟動',
    statusNotInstalled: '未偵測到 IDM',

    tipNewDownload: '新增 IDM 下載',
    tipOpenSaveDir: '開啟 IDM 預設下載資料夾',
    tipWakeIdm: '喚醒 IDM 主視窗',
    tipOpenSidePanel: '固定至 Chrome 側邊欄',
    tipSettings: '語言、外觀與提醒設定',

    drawerAddTitle: '新增 IDM 下載任務',
    placeholderNewUrl: '貼上 http / https / ftp 下載連結...',
    btnSend: '傳送',
    optSilentAdd: '靜默直下（跳過 IDM 確認視窗）',
    btnPasteClipboard: '貼上剪貼簿',

    drawerSettingsTitle: '偏好與顯示設定',
    labelLanguage: '介面語言',
    langAuto: '跟隨瀏覽器',
    labelTheme: '外觀主題',
    themeAuto: '跟隨系統',
    themeLight: '淺色',
    themeDark: '深色',
    optInPageToast: '網頁右上角顯示懸浮下載卡片',
    optOnlyChrome: '懸浮卡片僅提醒瀏覽器觸發的任務',
    optDesktopNotify: '下載完成時傳送系統桌面通知',

    disconnectTitle: '尚未連線本機 IDM 橋接宿主',
    disconnectGuide: '請執行 install.cmd（或 idm-bridge-host.exe --install）完成註冊。',
    disconnectReasonPrefix: '原因：{reason}',
    btnCopyExtId: '複製擴充 ID',
    msgExtIdCopied: '已複製擴充功能 ID：{id}',
    btnReconnect: '重連',

    placeholderSearch: '搜尋檔名、網域或來源網址... (按 / 聚焦)',
    tipClearSearch: '清除搜尋',

    tabAll: '全部',
    tabIncomplete: '未完成',
    tabChrome: '瀏覽器',
    tipTabChrome: '僅顯示由瀏覽器觸發的下載',

    cat_all: '全部',
    cat_app: '程式',
    cat_archive: '壓縮檔',
    cat_video: '影片',
    cat_audio: '音樂',
    cat_doc: '文件',
    cat_other: '其他',

    stateCompleted: '已完成',
    stateMissing: '檔案已移走',
    stateDownloading: '下載中',
    stateDownloadingPct: '下載中 {pct}%',
    stateError: '錯誤',
    stateQueued: '佇列中',
    statePaused: '已暫停',
    statePausedPct: '已暫停 {pct}%',

    unknownSize: '未知大小',
    avgSpeed: '均速 {speed}',
    etaLeft: '剩餘 {eta}',
    unitHour: '小時',
    unitMin: '分',
    unitSec: '秒',

    timeJustNow: '剛剛',
    timeMinAgo: '{n} 分鐘前',
    timeHourAgo: '{n} 小時前',
    timeMonthDay: '{m}月{d}日 {hh}:{mm}',

    noteCancelled: '已取消下載',
    noteTimeout: '連線逾時',
    noteCannotConnect: '無法連線伺服器',

    btnOpenFile: '開啟檔案',
    tipOpenFile: '直接開啟此檔案（也可雙擊卡片）',
    tipFileMissing: '檔案已被移動或刪除',
    btnRevealFolder: '資料夾',
    tipRevealFolder: '在檔案總管中定位檔案',
    btnViewInIdm: '定位 IDM',
    btnResumeInIdm: '繼續',
    btnPauseTask: '暫停',
    tipResumeTask: '在 IDM 中立即繼續下載該任務',
    tipPauseTask: '暫停該下載任務',
    tipLocateInIdm: '喚醒 IDM 主視窗並選取該任務',
    btnRetryDownload: '重新下載',
    tipRetryDownload: '將原始連結重新傳送給 IDM',
    tipCopyLink: '複製下載連結',
    tipCopied: '已複製！',
    tipOpenSourcePage: '開啟來源網頁：{url}',
    tipSavedAt: '儲存位置：{path}',

    emptySearchTitle: '找不到符合的下載項目',
    emptySearchSub: '請嘗試更換關鍵字或切換篩選標籤。',
    emptyIncompleteTitle: '目前沒有進行中或未完成的任務',
    emptyIncompleteSub: '所有 IDM 下載任務皆已完成。',
    emptyDefaultTitle: '暫無 IDM 下載紀錄',
    emptyDefaultSub: '當 Chrome 觸發下載並由 IDM 接管時，任務會自動即時顯示在這裡。',
    btnLoadMore: '顯示更多紀錄（剩餘 {count} 筆）',

    msgClipboardEmpty: '剪貼簿為空',
    msgClipboardDenied: '無法讀取剪貼簿，請按 Ctrl+V 貼上',
    msgEnterUrl: '請先輸入下載連結',
    msgReconnecting: '正在重新連線...',
    msgReconnected: '已連線本機 IDM 橋接服務',
    msgReconnectFailed: '重連失敗',
    msgLinkCopied: '已複製下載連結',
    msgCopyFailed: '複製失敗',
    msgSidePanelError: '無法開啟側邊欄',

    code_file_opened: '已開啟檔案',
    code_file_revealed: '已在檔案總管中定位檔案',
    code_parent_folder_opened: '找不到檔案，已開啟所在資料夾',
    code_default_folder_opened: '已開啟 IDM 下載資料夾',
    code_idm_task_selected: '已在 IDM 中定位並選取該任務',
    code_idm_focused: '已喚醒 IDM 主視窗',
    code_idm_launched: '已啟動 IDM',
    code_task_resumed: '已通知 IDM 繼續下載',
    code_task_paused: '已暫停下載任務',
    code_err_idm_not_running: 'IDM 目前未執行',
    code_download_sent: '已傳送至 IDM 下載視窗',
    code_download_sent_silent: '已靜默傳送至 IDM 開始下載',
    code_err_task_not_found: '找不到對應的 IDM 下載任務',
    code_err_file_missing: '目標檔案不存在（可能已被移動或刪除）',
    code_err_dir_missing: '目標儲存資料夾不存在',
    code_err_empty_url: '下載連結不能為空',
    code_err_invalid_url: '僅支援 http / https / ftp 下載連結',
    code_err_idm_not_found: '找不到 IDM 程式或 COM 介面',
    code_err_open_failed: '開啟失敗：{detail}',
    code_err_idm_launch_failed: '呼叫 IDM 失敗：{detail}',

    ctxDownloadLink: '使用 IDM 下載此連結',
    ctxDownloadMedia: '使用 IDM 下載此媒體資源',
    notifyCompleteTitle: 'IDM 下載完成',

    toastDoneKicker: 'IDM 下載已完成',
    toastActiveKicker: 'IDM 正在高速下載',
    toastQueuedKicker: 'IDM 已接管下載任務',
    toastSavedLocal: '已儲存至本機',
    toastConnecting: '連線中...',
    toastOpen: '開啟',
    toastFolder: '資料夾',
    toastLocateIdm: '定位 IDM',
    toastCloseTip: '關閉提示'
  },

  ja: {
    appTitle: 'IDM ダウンロード',
    connectingHost: 'ローカルホストに接続中...',
    hostDisconnected: 'ホスト未接続',
    statusDownloading: '{count} 件ダウンロード中',
    statusRunning: 'IDM 待機完了',
    statusRunningVer: 'IDM {ver} 接続済',
    statusStandby: '同期済 · IDM 未起動',
    statusNotInstalled: 'IDM 未検出',

    tipNewDownload: '新規 IDM ダウンロード',
    tipOpenSaveDir: 'IDM 保存フォルダを開く',
    tipWakeIdm: 'IDM メイン画面を開く',
    tipOpenSidePanel: 'Chrome サイドパネルに固定',
    tipSettings: '言語・テーマ・通知設定',

    drawerAddTitle: 'IDM に URL を送信',
    placeholderNewUrl: 'http / https / ftp URL を貼り付け...',
    btnSend: '送信',
    optSilentAdd: '確認ダイアログなしで即時開始',
    btnPasteClipboard: '貼り付け',

    drawerSettingsTitle: '表示と通知の設定',
    labelLanguage: '表示言語',
    langAuto: 'ブラウザに従う',
    labelTheme: 'テーマ',
    themeAuto: '自動',
    themeLight: 'ライト',
    themeDark: 'ダーク',
    optInPageToast: 'ページ右上に進捗カードを表示',
    optOnlyChrome: 'ブラウザ経由のタスクのみ通知',
    optDesktopNotify: '完了時にデスクトップ通知を表示',

    disconnectTitle: 'ローカル IDM ブリッジ未接続',
    disconnectGuide: 'install.cmd（または idm-bridge-host.exe --install）を実行して登録してください。',
    disconnectReasonPrefix: '詳細: {reason}',
    btnCopyExtId: 'ID をコピー',
    msgExtIdCopied: '拡張機能 ID をコピーしました: {id}',
    btnReconnect: '再接続',

    placeholderSearch: 'ファイル名・ドメイン・URL を検索... ( / キー)',
    tipClearSearch: '検索をクリア',

    tabAll: 'すべて',
    tabIncomplete: '未完了',
    tabChrome: 'ブラウザ',
    tipTabChrome: 'ブラウザから開始されたダウンロード',

    cat_all: 'すべて',
    cat_app: 'アプリ',
    cat_archive: '圧縮',
    cat_video: '動画',
    cat_audio: '音声',
    cat_doc: '書類',
    cat_other: 'その他',

    stateCompleted: '完了',
    stateMissing: '移動済',
    stateDownloading: '通信中',
    stateDownloadingPct: '{pct}%',
    stateError: 'エラー',
    stateQueued: '待機中',
    statePaused: '一時停止',
    statePausedPct: '停止 {pct}%',

    unknownSize: 'サイズ不明',
    avgSpeed: '平均 {speed}',
    etaLeft: '残り {eta}',
    unitHour: '時間',
    unitMin: '分',
    unitSec: '秒',

    timeJustNow: 'たった今',
    timeMinAgo: '{n}分前',
    timeHourAgo: '{n}時間前',
    timeMonthDay: '{m}/{d} {hh}:{mm}',

    noteCancelled: 'ユーザーによりキャンセル',
    noteTimeout: '接続タイムアウト',
    noteCannotConnect: 'サーバーに接続できません',

    btnOpenFile: '開く',
    tipOpenFile: 'ファイルを開く（ダブルクリックでも可）',
    tipFileMissing: 'ファイルは移動または削除されました',
    btnRevealFolder: 'フォルダ',
    tipRevealFolder: 'エクスプローラーで表示',
    btnViewInIdm: 'IDM を表示',
    btnResumeInIdm: '再開',
    btnPauseTask: '停止',
    tipResumeTask: 'IDM でダウンロードを再開',
    tipPauseTask: 'IDM でダウンロードを一時停止',
    tipLocateInIdm: 'IDM を開いてこのタスクを選択',
    btnRetryDownload: '再試行',
    tipRetryDownload: '元のリンクを IDM に再送信',
    tipCopyLink: 'ダウンロード URL をコピー',
    tipCopied: 'コピー済',
    tipOpenSourcePage: '参照元ページを開く: {url}',
    tipSavedAt: '保存先: {path}',

    emptySearchTitle: '一致する項目がありません',
    emptySearchSub: '検索キーワードやタブを変更してみてください。',
    emptyIncompleteTitle: '進行中・未完了のタスクはありません',
    emptyIncompleteSub: 'すべての IDM ダウンロードが完了しています。',
    emptyDefaultTitle: 'ダウンロード履歴がありません',
    emptyDefaultSub: 'Chrome から IDM に引き継がれたダウンロードがリアルタイムで表示されます。',
    btnLoadMore: 'さらに表示（残り {count} 件）',

    msgClipboardEmpty: 'クリップボードが空です',
    msgClipboardDenied: '読み取れません。Ctrl+V で貼り付けてください',
    msgEnterUrl: 'URL を入力してください',
    msgReconnecting: '再接続中...',
    msgReconnected: 'IDM ブリッジに接続しました',
    msgReconnectFailed: '再接続に失敗しました',
    msgLinkCopied: 'URL をコピーしました',
    msgCopyFailed: 'コピーに失敗しました',
    msgSidePanelError: 'サイドパネルを開けません',

    code_file_opened: 'ファイルを開きました',
    code_file_revealed: 'エクスプローラーで表示しました',
    code_parent_folder_opened: '保存先フォルダを開きました',
    code_default_folder_opened: 'IDM 保存フォルダを開きました',
    code_idm_task_selected: 'IDM でタスクを選択しました',
    code_idm_focused: 'IDM を前面に表示しました',
    code_idm_launched: 'IDM を起動しました',
    code_task_resumed: 'IDM でダウンロードを再開しました',
    code_task_paused: 'ダウンロードを一時停止しました',
    code_err_idm_not_running: 'IDM が起動していません',
    code_download_sent: 'IDM に送信しました',
    code_download_sent_silent: 'IDM で即時ダウンロードを開始しました',
    code_err_task_not_found: 'タスクが見つかりません',
    code_err_file_missing: 'ファイルが存在しません（移動または削除）',
    code_err_dir_missing: '保存先フォルダが存在しません',
    code_err_empty_url: 'URL を入力してください',
    code_err_invalid_url: 'http / https / ftp のみ対応しています',
    code_err_idm_not_found: 'IDM が見つかりません',
    code_err_open_failed: '開けませんでした: {detail}',
    code_err_idm_launch_failed: 'IDM 起動失敗: {detail}',

    ctxDownloadLink: 'IDM でこのリンクをダウンロード',
    ctxDownloadMedia: 'IDM でこのメディアをダウンロード',
    notifyCompleteTitle: 'IDM ダウンロード完了',

    toastDoneKicker: 'IDM ダウンロード完了',
    toastActiveKicker: 'IDM ダウンロード中',
    toastQueuedKicker: 'IDM がタスクを受信',
    toastSavedLocal: 'ローカルに保存済',
    toastConnecting: '接続中...',
    toastOpen: '開く',
    toastFolder: 'フォルダ',
    toastLocateIdm: 'IDM を開く',
    toastCloseTip: '閉じる'
  }
};

export { MESSAGES };

export const SUPPORTED_LANGUAGES = [
  { value: 'auto', labelKey: 'langAuto' },
  { value: 'zh_CN', label: '简体中文' },
  { value: 'en', label: 'English' },
  { value: 'zh_TW', label: '繁體中文' },
  { value: 'ja', label: '日本語' }
];

export function resolveLocale(langSetting = 'auto') {
  if (langSetting && langSetting !== 'auto' && MESSAGES[langSetting]) {
    return langSetting;
  }

  let raw = 'zh-CN';
  try {
    raw = (typeof chrome !== 'undefined' && chrome.i18n?.getUILanguage?.())
      || (typeof navigator !== 'undefined' && navigator.language)
      || 'zh-CN';
  } catch {
    raw = 'zh-CN';
  }

  const lower = raw.toLowerCase().replace('_', '-');
  if (lower.startsWith('zh-tw') || lower.startsWith('zh-hk') || lower.startsWith('zh-mo') || lower.includes('hant')) {
    return 'zh_TW';
  }
  if (lower.startsWith('zh')) {
    return 'zh_CN';
  }
  if (lower.startsWith('ja')) {
    return 'ja';
  }
  return 'en';
}

export function createTranslator(langSetting = 'auto') {
  const locale = resolveLocale(langSetting);
  const dict = MESSAGES[locale] || MESSAGES.en;
  const fallback = MESSAGES.en;

  const t = (key, params = null) => {
    let str = dict[key] ?? fallback[key] ?? key;
    if (params && typeof str === 'string') {
      for (const [k, v] of Object.entries(params)) {
        str = str.replaceAll(`{${k}}`, String(v ?? ''));
      }
    }
    return str;
  };

  t.locale = locale;
  return t;
}

export function getToastBundle(langSetting = 'auto') {
  const t = createTranslator(langSetting);
  return {
    locale: t.locale,
    doneKicker: t('toastDoneKicker'),
    activeKicker: t('toastActiveKicker'),
    queuedKicker: t('toastQueuedKicker'),
    savedLocal: t('toastSavedLocal'),
    connecting: t('toastConnecting'),
    open: t('toastOpen'),
    folder: t('toastFolder'),
    locateIdm: t('toastLocateIdm'),
    closeTip: t('toastCloseTip')
  };
}
