// 老虎机统计（存放在玩家统计 Stats.slot 里，与德州、21 点、百家乐共用同一份存档 / 账号）。全部来自真实的结算结果。
// 这是“实际统计”（你自己转出来的结果），与机器的“理论配置”（theory.ts）分开显示；统计从不回头影响任何结果。
import { SLOT_MACHINE_IDS, type SlotMachineId } from '../core/slot/types';

export interface SlotMachineStats {
  spins: number;
  wins: number;
  totalBet: number;
  totalPayout: number;
  biggestWin: number;
}

export interface SlotStats {
  spins: number;
  /** 派彩 > 0 的转动 */
  wins: number;
  /** 派彩 = 0 的转动 */
  losses: number;
  totalBet: number;
  totalPayout: number;
  /** 单转最大派彩 */
  biggestWin: number;
  /** 单转最大倍数（派彩 ÷ 总注，取整） */
  biggestMultiple: number;
  bigWins: number;
  megaWins: number;
  epicWins: number;
  /** 分散符号 3 个以上 */
  scatterHits: number;
  machines: Record<SlotMachineId, SlotMachineStats>;
}

const EMPTY_MACHINE: SlotMachineStats = { spins: 0, wins: 0, totalBet: 0, totalPayout: 0, biggestWin: 0 };

export const EMPTY_SLOT: SlotStats = {
  spins: 0,
  wins: 0,
  losses: 0,
  totalBet: 0,
  totalPayout: 0,
  biggestWin: 0,
  biggestMultiple: 0,
  bigWins: 0,
  megaWins: 0,
  epicWins: 0,
  scatterHits: 0,
  machines: Object.fromEntries(SLOT_MACHINE_IDS.map((id) => [id, { ...EMPTY_MACHINE }])) as Record<SlotMachineId, SlotMachineStats>,
};

type Flat = Exclude<keyof SlotStats, 'machines'>;
const KEYS = (Object.keys(EMPTY_SLOT) as (keyof SlotStats)[]).filter((k): k is Flat => k !== 'machines');
const MKEYS = Object.keys(EMPTY_MACHINE) as (keyof SlotMachineStats)[];

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};

export function cloneSlot(s: SlotStats): SlotStats {
  return { ...s, machines: Object.fromEntries(SLOT_MACHINE_IDS.map((id) => [id, { ...s.machines[id] }])) as SlotStats['machines'] };
}

export function normalizeSlot(x: unknown): SlotStats {
  const src = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const out = cloneSlot(EMPTY_SLOT);
  for (const k of KEYS) out[k] = num(src[k]);
  const ms = (src.machines && typeof src.machines === 'object' ? src.machines : {}) as Record<string, unknown>;
  for (const id of SLOT_MACHINE_IDS) {
    const m = (ms[id] && typeof ms[id] === 'object' ? ms[id] : {}) as Record<string, unknown>;
    for (const k of MKEYS) out.machines[id][k] = num(m[k]);
  }
  return out;
}

/** 游客存档合并进账号：计数相加、最佳值取较大者；游客数据无法验证，先按上限与一致性收紧 */
export function mergeGuestSlot(cur: SlotStats, guest: SlotStats, limits: { rounds: number; chips: number }): SlotStats {
  const g = cloneSlot(guest);
  const cap = (v: number, max: number) => Math.max(0, Math.min(max, v));
  g.spins = cap(g.spins, limits.rounds);
  g.wins = cap(g.wins, g.spins);
  g.losses = cap(g.losses, g.spins - g.wins);
  g.bigWins = cap(g.bigWins, g.wins);
  g.megaWins = cap(g.megaWins, g.bigWins);
  g.epicWins = cap(g.epicWins, g.megaWins);
  g.scatterHits = cap(g.scatterHits, g.spins);
  g.biggestWin = cap(g.biggestWin, limits.chips);
  g.biggestMultiple = cap(g.biggestMultiple, 10_000);
  g.totalBet = cap(g.totalBet, limits.chips * 10);
  g.totalPayout = cap(g.totalPayout, limits.chips * 10);
  const out = cloneSlot(cur);
  for (const k of KEYS) out[k] = k === 'biggestWin' || k === 'biggestMultiple' ? Math.max(cur[k], g[k]) : cur[k] + g[k];
  for (const id of SLOT_MACHINE_IDS) {
    const a = cur.machines[id];
    const b = g.machines[id];
    const spins = cap(b.spins, g.spins);
    out.machines[id] = {
      spins: a.spins + spins,
      wins: a.wins + cap(b.wins, spins),
      totalBet: a.totalBet + cap(b.totalBet, limits.chips * 10),
      totalPayout: a.totalPayout + cap(b.totalPayout, limits.chips * 10),
      biggestWin: Math.max(a.biggestWin, cap(b.biggestWin, limits.chips)),
    };
  }
  return out;
}

/** 玩过几台机器 / 在几台机器上中过奖（成就用） */
export const machinesPlayed = (s: SlotStats) => SLOT_MACHINE_IDS.filter((id) => s.machines[id].spins > 0).length;
export const machinesWon = (s: SlotStats) => SLOT_MACHINE_IDS.filter((id) => s.machines[id].wins > 0).length;
/** 机器大师：每台机器都至少转了 100 次 */
export const MASTER_SPINS = 100;
export const machineMaster = (s: SlotStats) => SLOT_MACHINE_IDS.every((id) => s.machines[id].spins >= MASTER_SPINS);

const pct = (n: number, d: number) => (d > 0 ? `${((n / d) * 100).toFixed(1)}%` : '—');

/** 比例（全部来自真实结果，只用于显示）：中奖率、实际返还率（派彩 ÷ 下注）、净输赢 */
export function slotRates(s: SlotStats | SlotMachineStats) {
  return {
    hitRate: pct(s.wins, s.spins),
    returnRate: pct(s.totalPayout, s.totalBet),
    profit: s.totalPayout - s.totalBet,
  };
}
