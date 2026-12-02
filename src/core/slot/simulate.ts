// 老虎机模拟（测试与 `npm run sim:slot` 共用）：用真正的引擎与随机数大量转动，逐转核对，统计与理论值比较。
// 只用来发现错误（判奖、派彩、余额、停止位置分布），不是“调出好看的数字”。
import { cryptoRandom, type RNG } from '../utils/random';
import { SlotEngine } from './engine';
import { evaluateSpin, gridAt } from './evaluate';
import { machineById } from './machines';
import { machineTheory } from './theory';
import type { SlotMachineId, WinTier } from './types';

export interface SlotSimReport {
  machineId: SlotMachineId;
  spins: number;
  bet: number;
  rtp: number;
  theory: number;
  /** 返还率的标准误（按每转派彩倍数的样本方差） */
  se: number;
  /** (实际 − 理论) ÷ 标准误 */
  z: number;
  hitRate: number;
  tiers: Record<WinTier, number>;
  maxMultiple: number;
  /** 每一列停止位置分布的卡方统计量（自由度 = 转轮长度 − 1） */
  chi: number[];
  chiDf: number[];
  problems: string[];
}

export function simulateSlot(machineId: SlotMachineId, spins: number, rng: RNG = cryptoRandom): SlotSimReport {
  const m = machineById(machineId);
  const bet = m.bets[0];
  const e = new SlotEngine(machineId, 'sim', 'sim', Number.MAX_SAFE_INTEGER / 4, rng);
  e.open();
  const counts = m.strips.map((s) => new Array(s.length).fill(0));
  const tiers: Record<WinTier, number> = { none: 0, win: 0, big: 0, mega: 0, epic: 0 };
  const problems: string[] = [];
  let paid = 0;
  let sq = 0;
  let hits = 0;
  let max = 0;
  let now = 0;
  for (let i = 0; i < spins; i++) {
    const before = e.balance;
    const s = e.startSpin(bet, now);
    const o = e.outcome!;
    e.reveal();
    e.open();
    now = s.revealAt;
    // 逐转核对：停止位置在转轮范围内、画面来自转轮、判奖可以重现、余额 = 之前 − 下注 + 派彩
    s.stops.forEach((x, k) => {
      if (!(x >= 0 && x < m.strips[k].length)) problems.push(`第 ${i} 转第 ${k} 列停止位置越界`);
      else counts[k][x]++;
    });
    if (JSON.stringify(gridAt(m, s.stops)) !== JSON.stringify(o.grid)) problems.push(`第 ${i} 转画面不一致`);
    if (evaluateSpin(m, s.stops, bet).payout !== o.payout) problems.push(`第 ${i} 转判奖不能重现`);
    if (e.balance !== before - bet + o.payout) problems.push(`第 ${i} 转余额不对`);
    if (problems.length > 20) break;
    paid += o.payout;
    const x = o.payout / bet;
    sq += x * x;
    if (o.payout > 0) hits++;
    tiers[o.tier]++;
    max = Math.max(max, x);
  }
  const mean = paid / (spins * bet);
  const varx = Math.max(0, sq / spins - mean * mean);
  const se = Math.sqrt(varx / spins);
  const theory = machineTheory(m).rtp;
  const chi = counts.map((c) => {
    const exp = spins / c.length;
    return c.reduce((s, n) => s + (n - exp) ** 2 / exp, 0);
  });
  return { machineId, spins, bet, rtp: mean, theory, se, z: se > 0 ? (mean - theory) / se : 0, hitRate: hits / spins, tiers, maxMultiple: max, chi, chiDf: counts.map((c) => c.length - 1), problems };
}

/** 卡方的粗略上限（p ≈ 0.001；Wilson–Hilferty 近似） */
/**
 * 卡方的上限（Wilson–Hilferty 近似）。z = 3.09：单次检验的显著性 0.1%。
 * 同时检验很多列时要用更大的 z（多重比较校正），否则公平的随机数也会偶尔“不通过”。
 */
export function chiLimit(df: number, z = 3.09): number {
  return df * Math.pow(1 - 2 / (9 * df) + z * Math.sqrt(2 / (9 * df)), 3);
}

export function formatSlotReport(r: SlotSimReport): string {
  const pct = (x: number) => `${(x * 100).toFixed(2)}%`;
  const t = r.tiers;
  return [
    `${r.machineId}（${r.spins.toLocaleString()} 转，每转 ${r.bet}）`,
    `  返还率 实际 ${pct(r.rtp)} / 理论 ${pct(r.theory)}（标准误 ${pct(r.se)}，z = ${r.z.toFixed(2)}）`,
    `  中奖率 ${pct(r.hitRate)} · BIG ${pct(t.big / r.spins)} · MEGA ${pct(t.mega / r.spins)} · EPIC ${pct(t.epic / r.spins)} · 最大 ${r.maxMultiple.toFixed(0)}×`,
    `  停止位置卡方 ${r.chi.map((c, k) => `${c.toFixed(1)}/${r.chiDf[k]}`).join(' ')}`,
    r.problems.length ? `  ❌ ${r.problems.slice(0, 5).join('；')}` : '  ✓ 逐转核对没有发现问题',
  ].join('\n');
}
