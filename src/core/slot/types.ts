// 老虎机的数据结构：机器配置（符号、赔付表、转轮、线）、一次转动的结果、引擎状态、事件、视图、命令。
// 五台机器共用同一个引擎（engine.ts）与同一套判奖（evaluate.ts）；每台机器只提供自己的配置（machines.ts）。
// 只有虚拟金币：没有真钱、没有兑换、没有提现。
import type { PlayerProfile } from '../player/profile';

export type SlotMachineId = 'royal-lion' | 'fox-fortune' | 'panda-bamboo' | 'tiger-rush' | 'dark-moon';
export const SLOT_MACHINE_IDS: readonly SlotMachineId[] = ['royal-lion', 'fox-fortune', 'panda-bamboo', 'tiger-rush', 'dark-moon'];
export function isSlotMachineId(x: unknown): x is SlotMachineId {
  return typeof x === 'string' && (SLOT_MACHINE_IDS as readonly string[]).includes(x);
}

/**
 * regular：普通符号（连线 / 路数中奖）
 * wild：百搭（替代普通符号；不替代分散符号）
 * scatter：分散符号（出现在画面任何位置都算，按个数 × 总注赔付）
 * 没有免费游戏、奖励游戏或累积奖池：引擎不支持的玩法，界面里也不会出现。
 */
export type SymbolKind = 'regular' | 'wild' | 'scatter';
export type SymbolRarity = 'low' | 'mid' | 'high' | 'special';

export interface SymbolDef {
  id: string;
  name: string;
  en: string;
  kind: SymbolKind;
  rarity: SymbolRarity;
  /**
   * 赔付倍数（整数）。lines：n 个相连时 × 线注；ways：n 列相连时 × 单位注（总注 ÷ unit）× 路数；scatter：n 个 × 总注。
   * 没有写的个数不赔付。
   */
  pays: Partial<Record<2 | 3 | 4 | 5, number>>;
}

export type WinMode = 'lines' | 'ways';

export interface BigWinThresholds {
  /** 赢得 ≥ 总注的这个倍数：BIG WIN / MEGA WIN / EPIC WIN（低于 big 的中奖是普通中奖） */
  big: number;
  mega: number;
  epic: number;
}

/** 一台机器的玩法配置（服务器与客户端共用；画面、声音、动画在客户端的 profiles 里） */
export interface MachineConfig {
  id: SlotMachineId;
  name: string;
  en: string;
  /** 一句话主题 */
  theme: string;
  reels: number;
  rows: number;
  mode: WinMode;
  /** lines：每条线在每一列的行号（0 = 最上面一行） */
  lines: readonly (readonly number[])[];
  /**
   * 下注选项（虚拟金币，整数，从小到大）。
   * lines：必须是线数的倍数（线注 = 总注 ÷ 线数，是整数）；ways：必须是 unit 的倍数。所以派彩永远是整数，不需要四舍五入。
   */
  bets: readonly number[];
  /** ways：赔付以“总注 ÷ unit”为单位；lines：等于线数 */
  unit: number;
  symbols: readonly SymbolDef[];
  /** 物理转轮（按顺序排列的符号 ID）；停在某个位置时，这一列从上到下显示连续的 rows 个符号（首尾相接） */
  strips: readonly (readonly string[])[];
  /** 百搭参与中奖时的乘数（1 = 没有乘数） */
  wildMultiplier: number;
  /** true：每个参与的百搭各乘一次（一个 ×2，两个 ×4）；false：不管几个都只乘一次 */
  wildMultiplierStacks: boolean;
  tiers: BigWinThresholds;
  /** 每次转动的节奏（毫秒）；服务器按它决定什么时候公开结果，客户端按它播放转轮（同一份数字） */
  timing: SpinTimingConfig;
}

export interface SpinTimingConfig {
  /** 第一列停下之前（加速 + 匀速转动） */
  firstStop: number;
  /** 相邻两列停下的间隔 */
  stagger: number;
  /** 期待感：前面已经出现足够多的分散符号时，后面每一列额外多转多久 */
  anticipation: number;
  /** 最后一列停下 → 公开结果之间的停顿（静默） */
  settle: number;
  /** 快速停止（再按一次）后，最少还要多久才公开结果 */
  quickStop: number;
}

/** 一个中奖（一条线 / 一个符号的所有路 / 分散） */
export interface SlotWin {
  kind: 'line' | 'ways' | 'scatter';
  symbol: string;
  /** 相连的列数（scatter：个数） */
  count: number;
  /** lines：第几条线（0 起） */
  line?: number;
  /** ways：路数 */
  ways?: number;
  /** 中奖的格子 [列, 行] */
  cells: [number, number][];
  multiplier: number;
  /** 这个中奖派彩多少虚拟金币（已经乘好） */
  amount: number;
}

export type WinTier = 'none' | 'win' | 'big' | 'mega' | 'epic';
export const WIN_TIER_NAME: Record<WinTier, { en: string; zh: string }> = {
  none: { en: 'NO WIN', zh: '未中奖' },
  win: { en: 'WIN', zh: '中奖' },
  big: { en: 'BIG WIN', zh: '大奖' },
  mega: { en: 'MEGA WIN', zh: '巨奖' },
  epic: { en: 'EPIC WIN', zh: '史诗大奖' },
};

/** 一次转动的完整结果：由随机数决定的停止位置 + 按规则算出的中奖与派彩（判奖是纯函数，同样的停止位置永远得到同样的结果） */
export interface SpinOutcome {
  stops: number[];
  /** grid[列][行] = 符号 ID */
  grid: string[][];
  wins: SlotWin[];
  payout: number;
  /** 派彩 ÷ 总注 */
  multiple: number;
  tier: WinTier;
  scatters: number;
}

/**
 * 一次转动的阶段（权威状态机，服务器 / 本地控制器）：
 * ready（可以转）→ spinning（已扣下注，随机数已经决定停止位置，结果已经确定但还没公开）
 * → result（转轮全部停下，公开中奖）→ payout（派彩入账）→ round-end（这一转结束，统计结算）→ ready
 * 非法跳转说明程序有错误（抛错）。
 */
export type SlotPhase = 'idle' | 'ready' | 'spinning' | 'result' | 'payout' | 'round-end';

export const SLOT_TRANSITIONS: Record<SlotPhase, readonly SlotPhase[]> = {
  idle: ['ready'],
  ready: ['spinning'],
  spinning: ['result'],
  result: ['payout'],
  payout: ['round-end'],
  'round-end': ['ready'],
};

export const SLOT_PHASE_NAME: Record<SlotPhase, string> = {
  idle: '准备中',
  ready: '可以转动',
  spinning: '转动中',
  result: '结果',
  payout: '派彩',
  'round-end': '本轮结束',
};

/** 正在进行 / 刚结束的这一转（停止位置在开始转动时就公开给客户端：转轮朝已经确定的结果停下） */
export interface SpinRecord {
  spinId: string;
  round: number;
  bet: number;
  stops: number[];
  /** 开始转动的时刻（服务器时间） */
  startedAt: number;
  /** 公开结果的时刻（服务器时间；快速停止会提前） */
  revealAt: number;
  /** 是否按过快速停止 */
  quick: boolean;
}

export type SlotEventBody =
  | { type: 'ready'; round: number }
  | { type: 'spin'; spinId: string; round: number; bet: number; stops: number[]; startedAt: number; revealAt: number }
  | { type: 'quickStop'; spinId: string; revealAt: number }
  | { type: 'result'; spinId: string; payout: number; multiple: number; tier: WinTier; wins: number }
  | { type: 'payout'; spinId: string; amount: number; profit: number }
  | { type: 'roundEnd'; spinId: string }
  | { type: 'refill'; balance: number };

export type SlotEvent = SlotEventBody & { seq: number };

/** 客户端命令。round 用来拒绝过期（上一转）的命令 */
export type SlotCommand = { type: 'spin'; bet: number } | { type: 'stop' } | { type: 'rebuy' };

/** 一次转动的结算事实（奖励 / 统计用；只由引擎产生） */
export interface SlotSpinFacts {
  spinId: string;
  machineId: SlotMachineId;
  bet: number;
  payout: number;
  profit: number;
  multiple: number;
  tier: WinTier;
  scatters: number;
}

export interface SlotHistoryEntry {
  spinId: string;
  round: number;
  bet: number;
  payout: number;
  tier: WinTier;
}

export type SlotEconomy = 'profile' | 'table';

export interface SlotView {
  kind: 'slot';
  viewerId: string;
  machineId: SlotMachineId;
  /** 第几转（每次转动 +1） */
  round: number;
  phase: SlotPhase;
  economy: SlotEconomy;
  /** 还能补充几次（null = 不限 / 不适用） */
  refillsLeft: number | null;
  /** 手里的虚拟金币（不含正在转动的下注；派彩在“派彩”之后才加上） */
  balance: number;
  /** 正在转动的下注（没有在转时为 0） */
  inPlay: number;
  /** 最近一次的下注（客户端用来恢复下注选择） */
  lastBet: number;
  /** 正在进行 / 刚结束的这一转 */
  spin: SpinRecord | null;
  /** 公开之后才有（spinning 阶段为 null） */
  outcome: SpinOutcome | null;
  host: { profile: PlayerProfile; trait: string };
  player: { id: string; name: string; profile: PlayerProfile };
  history: SlotHistoryEntry[];
  events: SlotEvent[];
  serverTime: number;
}

/** 机器旁边站着的动物（主持人 / 庄家）的编号：失败演出里的赢家 */
export const SLOT_HOST_ID = 'dealer';
