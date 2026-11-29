// 老虎机演出的状态（纯表现）：结果在这之前已经由引擎 / 服务器确定；演出、跳过、快速停止都不影响任何数字。
// 前端的演出状态机（与引擎的权威状态机分开）：
// idle → spinning（转轮在转）→ tease（最后几列的悬念）→ revealed（全部停下，结果揭晓）
// → presenting（中奖演出：普通 / BIG / MEGA / EPIC，数字从 0 数到真实派彩）→ complete → idle
import { create } from 'zustand';
import type { SlotWin, WinTier } from '../../core/slot/types';

export type SlotCinePhase = 'idle' | 'spinning' | 'tease' | 'revealed' | 'presenting' | 'complete';

export interface SlotCine {
  spinId: string | null;
  phase: SlotCinePhase;
  tier: WinTier;
  bet: number;
  /** 真实派彩（数字最后一定停在这里） */
  payout: number;
  wins: SlotWin[];
  /** 数字开始数的时刻（performance.now）与时长；跳过时 countMs = 0 */
  countAt: number;
  countMs: number;
  /** 正在展示第几个中奖（连线逐条轮流显示） */
  winIndex: number;
  /** 高亮的格子 "列,行" */
  lit: Set<string>;
  /** 其他格子变暗的程度 0~1 */
  dim: number;
  /** 场景灯光：中奖光 0~1、悬念 0~1（暗月：越转越暗） */
  light: number;
  tension: number;
  /** 大奖的“金币雨”（performance.now 开始时刻；0 = 没有） */
  showerAt: number;
  /** 演出被跳过 */
  skipped: boolean;
}

const EMPTY: SlotCine = { spinId: null, phase: 'idle', tier: 'none', bet: 0, payout: 0, wins: [], countAt: 0, countMs: 0, winIndex: -1, lit: new Set(), dim: 0, light: 0, tension: 0, showerAt: 0, skipped: false };

interface Store extends SlotCine {
  set: (p: Partial<SlotCine>) => void;
}

export const useSlotCine = create<Store>()((set) => ({ ...EMPTY, set: (p) => set(p) }));

export function resetSlotCine() {
  useSlotCine.setState({ ...EMPTY, lit: new Set() });
}

/** 数字现在应该显示多少：从 0 按时间单调地数到真实派彩，结束时恰好等于派彩（不会先数到别的数再改） */
export function countedAmount(c: Pick<SlotCine, 'payout' | 'countAt' | 'countMs'>, now = performance.now()): number {
  if (c.payout <= 0) return 0;
  if (c.countMs <= 0) return c.payout;
  const x = Math.min(1, Math.max(0, (now - c.countAt) / c.countMs));
  // 先快后慢（越接近终点越慢，留给最后的数字）
  const e = 1 - Math.pow(1 - x, 2.4);
  return x >= 1 ? c.payout : Math.min(c.payout, Math.floor(c.payout * e));
}

/** 演出是否还在占用画面（转动中 / 揭晓 / 中奖演出） */
export const slotCineBusy = () => {
  const p = useSlotCine.getState().phase;
  return p === 'spinning' || p === 'tease' || p === 'revealed' || p === 'presenting';
};
