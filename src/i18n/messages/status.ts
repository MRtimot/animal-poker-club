// 核心状态与错误提示（Phase 7.2.3.3）：账号同步、连接与房间、全屏、声音、存档备份提醒、首页“创建房间”入口。
// 成对写法：['简体中文（逐字来自原来的提示）', 'English']。服务器发来的错误文字（msg.message）不在这里，协议不变。
import type { PairTree } from '../pairs';

export const statusPairs = {
  /** 账号与同步（src/store/accountStore.ts） */
  account: {
    offlineCache: ['服务器暂时无法同步你的资料，正在显示离线缓存。', 'Can’t sync your profile with the server right now. Showing your offline copy.'],
    migrated: ['✅ 游戏进度已保存', '✅ Game progress saved'],
    alreadyMerged: ['这个账号已经合并过游客进度，本次游客进度未合并', 'Guest progress was already merged into this account, so it wasn’t merged again.'],
    migrateLater: ['游客进度暂时无法上传，稍后登录时会再次尝试', 'Couldn’t upload your guest progress. We’ll try again next time you sign in.'],
    expired: ['登录已过期，请重新登录。你的进度已保存在云端。', 'Your sign-in has expired. Please sign in again. Your progress is saved in the cloud.'],
    signedOutElsewhere: ['你已在其他页面退出登录。', 'You signed out on another page.'],
    loginFailed: ['登录失败，请重新尝试。', 'Sign-in failed. Please try again.'],
    signedOut: ['已退出登录。你的游戏进度已安全保存在云端。', 'Signed out. Your game progress is safely saved in the cloud.'],
    deleteFailed: ['删除失败，请稍后再试', 'Couldn’t delete. Please try again later.'],
    deleted: ['账号与所有游戏数据已删除。', 'Your account and all game data have been deleted.'],
    deletedElsewhere: ['账号已在其他设备上删除。', 'This account was deleted on another device.'],
    networkFailed: ['网络连接失败，请检查网络后重试', 'Network connection failed. Check your connection and try again.'],
    saveFailed: ['保存失败，请稍后再试', 'Couldn’t save. Please try again later.'],
  },
  /** 在线连接与房间（src/net） */
  net: {
    updated: ['游戏已经更新，请刷新页面以使用最新版本（当前页面的在线功能可能不正常）。', 'The game has been updated. Refresh the page to get the latest version (online play may not work properly on this page).'],
    roomExpired: [
      '房间 {code} 已失效：服务器刚刚重启过。在线房间只在服务器运行期间存在，请重新创建房间。',
      'Room {code} is no longer available because the server just restarted. Online rooms only exist while the server is running. Please create a new room.',
    ],
    disconnected: ['与服务器的连接已断开，请重试', 'Lost connection to the server. Please try again.'],
    unreachable: ['暂时无法连接游戏服务器，请稍后重试', 'Can’t reach the game server right now. Please try again later.'],
    roomCreated: ['房间已创建 · {code}，把房间代码发给朋友吧', 'Room created · {code}. Send the room code to your friends!'],
  },
  /** 电脑版首页右侧的“创建房间”入口（src/ui/home/RoomCTA.tsx） */
  cta: {
    create: ['创建房间', 'Create a Room'],
    createSub: ['开一桌 · 邀请朋友', 'Open a table · Invite friends'],
    createLabel: ['创建房间：开一个在线牌桌，把房间代码发给朋友', 'Create a room: open an online table and send the room code to your friends'],
    createTip: ['创建一个新的在线牌局', 'Start a new online game'],
    generating: ['正在生成房间代码', 'Generating a room code'],
    waking: ['服务器正在唤醒，通常不到 1 分钟', 'The server is waking up. This usually takes less than a minute.'],
    connecting: ['正在连接游戏服务器', 'Connecting to the game server'],
    creating: ['正在创建房间…', 'Creating room…'],
    creatingLabel: ['正在创建房间，{sub}', 'Creating room: {sub}'],
    failed: ['创建失败', 'Couldn’t Create Room'],
    retry: ['点击重试', 'Tap to retry'],
    failedLabel: ['创建房间失败：{message}。点击重试', 'Couldn’t create the room: {message}. Tap to retry.'],
    backToRoom: ['返回房间', 'Back to Room'],
    backToRoomLabel: ['返回房间 {code}', 'Back to room {code}'],
    backToRoomTip: ['回到房间大厅', 'Go back to the room lobby'],
    backToTable: ['返回牌桌', 'Back to Table'],
    roomInPlay: ['房间 {code} · 牌局进行中', 'Room {code} · Game in progress'],
    inPlay: ['牌局进行中', 'Game in progress'],
    backToTableTip: ['回到正在进行的牌局', 'Go back to the game in progress'],
    reconnecting: ['正在重新连接…', 'Reconnecting…'],
    reconnect: ['重新连接', 'Reconnect'],
    room: ['房间 {code}', 'Room {code}'],
    reconnectingLabel: ['正在重新连接房间 {code}', 'Reconnecting to room {code}'],
    reconnectLabel: ['重新连接房间 {code}', 'Reconnect to room {code}'],
    reconnectTip: ['回到刷新前所在的房间', 'Go back to the room you were in before refreshing'],
    liveCreating: ['正在创建房间', 'Creating room'],
    liveFailed: ['创建房间失败：{message}', 'Couldn’t create the room: {message}'],
  },
  /** 全屏（牌桌顶栏按钮与短暂提示；设置页的“显示”部分随设置页一起翻译） */
  fullscreen: {
    exit: ['退出全屏', 'Exit full screen'],
    enter: ['进入全屏', 'Enter full screen'],
    entered: ['已进入全屏', 'Full screen on'],
    immersive: ['已使用沉浸式显示', 'Using immersive display'],
  },
  /** 画质自动调整与 3D 画面恢复（src/App.tsx） */
  graphics: {
    autoLowered: ['为保持流畅，画质已自动调整为「{name}」', 'Graphics quality lowered to “{name}” to keep things smooth'],
    reloading: ['3D 画面重新加载中…', 'Reloading 3D view…'],
    /** 画质名称（与 QUALITY_NAME 逐字相同） */
    quality: {
      low: ['低', 'Low'],
      medium: ['中', 'Medium'],
      high: ['高', 'High'],
      ultra: ['极高', 'Ultra'],
    },
  },
  /** 各模式页面的“虚拟游戏”标识（src/ui/notice/GameNotice.tsx 的 VirtualTag） */
  virtualTag: {
    label: ['虚拟游戏：只使用虚拟金币，不涉及真钱赌博', 'Virtual game: virtual coins only, no real-money gambling'],
    text: ['仅限虚拟金币 · 不涉及真钱赌博', 'Virtual coins only · No real-money gambling'],
  },
  /**
   * 第一次进入时的游戏说明（src/ui/notice/GameNotice.tsx）。简体中文界面保持原来的中英对照（英文小字用这里的英文），
   * 英文界面只显示英文（D4）。
   */
  notice: {
    title: ['游戏说明', 'Game Notice'],
    leadBefore: ['动物扑克俱乐部是一款', 'Animal Poker Club is a '],
    leadBold: ['虚拟娱乐游戏', 'virtual entertainment game'],
    leadAfter: ['。', '.'],
    modesLabel: ['游戏模式：德州扑克、21 点、百家乐、老虎机', 'Game modes: Texas Hold’em, Blackjack 21, Baccarat, Slot Machine'],
    body: ['以上均为虚拟游戏玩法，只使用游戏内的虚拟金币与筹码。', 'Presented as virtual game modes using virtual in-game Coins and Chips only.'],
    noBetting: ['不提供真钱下注', 'No real-money betting'],
    noCashOut: ['不提供提现', 'No cash-out'],
    noRewards: ['不提供现实货币奖励', 'No real-world monetary rewards'],
    foot: ['仅供娱乐', 'For entertainment purposes only'],
    continue: ['继续', 'Continue'],
  },
  /** 在线房间的虚拟游戏说明（OnlineVirtualNote） */
  onlineNote: {
    title: ['虚拟多人游戏', 'Virtual Multiplayer Game'],
    body: [
      '房间里的所有金币与筹码都是虚拟的，没有任何现实货币价值；不提供真钱下注或提现。',
      'All Coins and Chips are virtual and have no real-world monetary value. No real-money betting or cash-out.',
    ],
  },
  /** Cookie 与本机存储（电脑版底部的说明条 + 设置面板，src/ui/privacy/ConsentUI.tsx） */
  consent: {
    title: ['Cookie 与本机存储', 'Cookies & Local Storage'],
    settingsTitle: ['Cookie 与本机存储设置', 'Cookie & Local Storage Settings'],
    barBefore: ['我们只使用让游戏正常运行所必需的存储（登录、断线重连、游戏存档），', 'We only use storage the game needs to work (sign-in, reconnecting, game saves). '],
    barStrong: ['不使用任何分析或广告追踪', 'No analytics or ad tracking'],
    barAfter: ['。', '.'],
    barPrefs: ['画质、音量等偏好设置也会保存在这台电脑上，你可以选择不保存。', 'Preferences like graphics quality and volume are also saved on this computer. You can choose not to save them.'],
    manage: ['管理偏好', 'Manage Preferences'],
    essentialOnly: ['仅必要', 'Essential Only'],
    acceptAll: ['全部接受', 'Accept All'],
    save: ['保存设置', 'Save Settings'],
    essential: ['必要', 'Essential'],
    essentialNote: ['游戏正常运行所需，无法关闭', 'Needed for the game to work. Can’t be turned off.'],
    alwaysOn: ['始终开启', 'Always On'],
    prefs: ['偏好设置', 'Preferences'],
    prefsNote: [
      '画质、音量、镜头、语音、教程完成状态、上次选的玩法等（apc-settings）。关闭后只在本次打开期间有效，已保存的设置会被删除。',
      'Graphics quality, volume, camera, voice, tutorial progress, the last game mode you chose and more (apc-settings). When off, settings only last for this visit and saved settings are deleted.',
    ],
    prefsLabel: ['保存偏好设置', 'Save preferences'],
    analytics: ['分析', 'Analytics'],
    analyticsNote: ['未使用：本游戏不加载任何分析、广告或追踪脚本，也不收集使用统计。', 'Not used: this game loads no analytics, advertising or tracking scripts and collects no usage statistics.'],
    notUsed: ['未使用', 'Not Used'],
    lastSaved: ['上次保存：{time}', 'Last saved: {time}'],
    /** 必要的存储（名称里的键名两种语言相同） */
    item: {
      session: {
        name: ['登录会话（Cookie：apc_sid、apc_nonce）', 'Sign-in session (cookies: apc_sid, apc_nonce)'],
        desc: ['只在使用账号登录时设置；HttpOnly，网页脚本读不到。用于保持登录。', 'Set only when you sign in with an account. HttpOnly, so page scripts can’t read it. Keeps you signed in.'],
      },
      room: {
        name: ['在线房间（本标签页：apc-session、apc-last-room）', 'Online rooms (this tab: apc-session, apc-last-room)'],
        desc: ['刷新页面或断线后回到原来的座位。关闭标签页后自动清除。', 'Returns you to your seat after a refresh or disconnect. Cleared automatically when you close the tab.'],
      },
      profile: {
        name: ['游戏存档（apc-profile）', 'Game save (apc-profile)'],
        desc: ['游客的等级、经验、动物、角色与成就，只保存在这台电脑上。', 'A guest’s level, XP, animals, characters and achievements, saved only on this computer.'],
      },
      collection: {
        name: ['节日收藏（apc-xmas-collection）', 'Holiday collection (apc-xmas-collection)'],
        desc: ['你收集的节日装扮、展示柜与装备，只保存在这台电脑上。', 'The holiday outfits, showcase and equipped items you’ve collected, saved only on this computer.'],
      },
      backup: {
        name: ['存档备份提醒（apc-backup-hints）', 'Backup reminders (apc-backup-hints)'],
        desc: ['记住哪些备份提醒已经出现过、你是否选择不再提醒，以及上次导出存档的时间。', 'Remembers which backup reminders you’ve seen, whether you turned them off, and when you last exported your save.'],
      },
      account: {
        name: ['账号离线缓存（apc-account-cache、apc-account-outbox）', 'Account offline cache (apc-account-cache, apc-account-outbox)'],
        desc: ['登录玩家在网络断开时查看资料、恢复网络后补发修改。', 'Lets signed-in players view their profile while offline and sends changes once the connection is back.'],
      },
      choice: {
        name: ['你的选择（apc-consent、apc-guest-ok）', 'Your choices (apc-consent, apc-guest-ok)'],
        desc: ['记住这里的设置，以及你选择以游客身份游玩。', 'Remembers these settings and that you chose to play as a guest.'],
      },
      notice: {
        name: ['游戏说明（apc-game-notice）', 'Game notice (apc-game-notice)'],
        desc: ['记住你已经看过“虚拟娱乐游戏”说明，之后不再重复显示。', 'Remembers that you’ve seen the “virtual entertainment game” notice so it isn’t shown again.'],
      },
    },
  },
  /** 回到前台后需要点一下才能继续声音 */
  audioResume: ['🔊 点击继续声音', '🔊 Tap to resume sound'],
  /** 游客的存档备份提醒（首页 / 大厅底部） */
  backup: {
    exported: ['存档已导出：animal-poker-save.json', 'Save exported: animal-poker-save.json'],
    region: ['存档备份提醒', 'Save backup reminder'],
    level2: ['你升级了！', 'You leveled up!'],
    rare: ['你收集到了稀有藏品！', 'You found a rare collectible!'],
    collection25: ['圣诞收藏已经完成四分之一！', 'Your Christmas collection is a quarter complete!'],
    body: [
      '你的进度只保存在这台设备的浏览器里。导出一份备份，清理浏览器或换设备时也能找回。',
      'Your progress is saved only in this device’s browser. Export a backup so you can restore it if you clear your browser or switch devices.',
    ],
    export: ['导出备份', 'Export Backup'],
    later: ['以后再说', 'Not Now'],
    never: ['不再提醒', 'Don’t Remind Me'],
  },
} as const satisfies PairTree;
