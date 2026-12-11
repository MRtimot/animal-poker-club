// 简体中文：源语言、默认语言，也是所有其他语言缺词时的回退。
// 这里的每一句都是从原来的界面里逐字搬过来的（中文界面不变）；所有翻译键的类型都由这个对象推导。
// 规则：只放玩家看得到的文字；不能拿这里的文字做逻辑判断（逻辑一律用 ID / 枚举）。
import type { Messages } from '../types';
import { zhOf } from '../pairs';
import { homePairs } from './home';
import { gamePairs } from './game';
import { tablePairs } from './table';
import { bacPairs, bjPairs, housePairs } from './house';
import { slotPairs } from './slot';
import { statusPairs } from './status';
import { serverPairs } from './server';
import { onlinePairs } from './online';
import { prefsPairs } from './prefs';
import { collectionPairs } from './collection';
import { accountPairs } from './account';
import { lookPairs } from './look';
import { rulesPairs } from './rules';

export const zhCN = {
  meta: {
    title: '动物扑克俱乐部 · Animal Poker Club',
    description: '走进 3D 森林扑克俱乐部，和性格各异的动物们玩德州扑克、21 点、百家乐与老虎机。支持 AI 对战与好友在线房间，全程虚拟筹码，免费游玩。',
  },
  brand: {
    name: '动物扑克俱乐部',
    tagline: '每一张牌，都有自己的故事。',
  },
  common: {
    play: '开始游戏',
    home: '首页',
    settings: '设置',
    collection: '我的收藏',
    rules: '游戏规则',
    creator: '动物创建器',
    cancel: '取消',
    retry: '重试',
    backToHome: '🏠 返回首页',
    openMenu: '打开菜单',
    backToTop: '回到顶部',
    opening: '正在打开…',
    enteringTable: '正在进入牌桌…',
    errorDetail: '错误信息：{message}',
    version: '版本 {version}',
    back: '返回',
  },
  nav: {
    label: '首页导航',
    top: '首页',
    table: '牌桌',
    animals: '动物',
    game: '牌局',
    online: '在线',
    ai: 'AI',
  },
  language: {
    title: '语言 / Language',
    switchLabel: '切换语言 / Language',
    hint: '切换后立即生效，选择保存在这台设备的浏览器中。英文版本正在逐步完成，部分内容暂时仍显示中文。',
  },
  loading: {
    progress: '加载进度',
    step: {
      core: '正在打开俱乐部',
      gl: '正在布置牌桌',
      scene: '动物们正在入座',
      shaders: '正在点亮灯光',
      frames: '正在进入牌桌',
      ready: '欢迎来到俱乐部',
      degraded: '3D 画面暂时无法显示，正在以简化模式进入',
      skipping: '正在进入俱乐部',
    },
    christmas: {
      core: '正在推开俱乐部的大门',
      gl: '正在布置圣诞牌桌',
      scene: '叫醒动物们，换上圣诞装',
      shaders: '正在点亮圣诞树',
      frames: '窗外下雪了，正在入座',
      ready: '欢迎来到圣诞俱乐部',
    },
    stalled: '牌桌暂时没能准备好：3D 画面长时间没有响应（可能是显卡繁忙或驱动问题）。可以重新准备，或者先进入俱乐部（3D 画面稍后出现）。',
    stalledTitle: '牌桌暂时没能准备好',
    stalledBody: '3D 画面长时间没有响应。',
    stalledHint: '可以重试，或先进入俱乐部。',
    skip: '先进入俱乐部',
    notice: '虚拟游戏，仅供娱乐，不涉及真钱赌博',
    noticeLine: '虚拟游戏 · 仅供娱乐 · 不涉及真钱赌博',
    founder: '创始人',
    tester: '游戏测试员',
  },
  conn: {
    lost: '⚠️ 连接中断，正在重新连接…（你的座位会保留）',
    restarting: '⚠️ 服务器正在重启，正在重新连接…',
    lockNote: '正在重新连接… 连上后可以继续操作',
  },
  hub: {
    title: '扑克大厅',
    outfit: '换装',
    entering: '正在进入牌桌……',
    seating: '正在入座……',
    cta: {
      texas: '开始对局 · 德州扑克',
      blackjack: '开始 · 21 点',
      baccarat: '开始 · 百家乐',
      slot: '进入老虎机大厅',
    },
  },
  settings: {
    title: '⚙️ 设置',
    resetData: '🗑️ 重置本机游客数据',
    resetTitle: '确定要重置吗？',
    resetBody: '等级、经验、成就、统计和保存的角色都会被清除，且无法恢复。',
    resetConfirm: '重置',
    resetDone: '所有数据已重置',
    disclaimer:
      '《动物扑克俱乐部》是一款虚拟娱乐游戏：只使用虚拟金币与筹码，没有充值、提现、现实货币兑换或任何真钱玩法，虚拟金币也不能在玩家之间转让。',
    storageCloud: '你的游戏进度保存在云端服务器，设置会自动同步到你的其他设备。',
    storageGuestLogin: '游客数据只保存在这台设备的浏览器中，登录后可以保存到云端。',
    storageGuest: '你的进度只保存在这台设备的浏览器中，可以在上方导出存档备份。在线房间只在服务器运行期间存在。',
    founder: '创始人：',
  },
  error: {
    sceneTitle: '😿 3D 场景无法显示',
    sceneNetwork: '3D 画面没有下载完成，可能是网络不稳定。页面其他功能仍可使用，网络恢复后点“重试”。',
    sceneWebgl: '浏览器可能不支持 WebGL 或显卡驱动有问题。页面其他功能仍可使用；也可以在设置中把画质调到「低」后重试。',
    pageTitle: '😿 这个页面出了点问题',
    pageBody: '别担心，你的等级、金币、动物和存档都安全。返回首页后可以继续游戏。',
    appTitle: '😿 游戏出了点问题',
    appBody: '你的等级、金币、动物和存档都安全。返回首页后可以继续游戏。',
  },
  dialogue: {
    /** 当前语言还没有这位角色的台词（不会改成显示中文） */
    unavailable: '这段角色台词暂时没有当前语言的版本。',
  },
  /** 统一术语（D6）：金币 = 玩家的虚拟余额；筹码 = 牌桌上的下注单位。见 docs/PHASE_7_2_3_IMPLEMENTATION.md */
  terms: {
    coins: '虚拟金币',
    coinsShort: '金币',
    chips: '筹码',
    virtualChips: '虚拟筹码',
  },
  // Phase 7.2.3.3 起用成对写法（中英文写在一起），见 ../pairs.ts
  /** 相对时间（“3 分钟前”） */
  time: {
    justNow: '刚刚',
    minutes: '{n} 分钟前',
    hours: '{n} 小时前',
    days: '{n} 天前',
  },
  home: zhOf(homePairs),
  game: zhOf(gamePairs),
  table: zhOf(tablePairs),
  house: zhOf(housePairs),
  bj: zhOf(bjPairs),
  bac: zhOf(bacPairs),
  slot: zhOf(slotPairs),
  status: zhOf(statusPairs),
  server: zhOf(serverPairs),
  online: zhOf(onlinePairs),
  prefs: zhOf(prefsPairs),
  collection: zhOf(collectionPairs),
  account: zhOf(accountPairs),
  look: zhOf(lookPairs),
  rules: zhOf(rulesPairs),
} satisfies Messages;

export type ZhMessages = typeof zhCN;
