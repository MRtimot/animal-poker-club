// 仅开发模式（调试面板按需加载，正式构建不包含）：让下一转停在符合条件的停止位置上。
// 只是“挑选停止位置”：判奖、派彩、结算照常由引擎按规则计算，用来测试演出与统计。
import { cryptoRandom } from '../utils/random';
import { evaluateSpin } from './evaluate';
import type { SlotController } from './controller';
import { reelStopTimes } from './timing';

export type SlotForce = 'lose' | 'win' | 'big' | 'mega' | 'epic' | 'scatter' | 'tease';

export function findStops(c: SlotController, kind: SlotForce, bet = c.engine.lastBet): number[] | null {
  const m = c.engine.machine;
  const base = m.reels * m.timing.stagger + m.timing.firstStop - m.timing.stagger;
  for (let i = 0; i < 400_000; i++) {
    const stops = m.strips.map((s) => Math.floor(Math.random() * s.length));
    const o = evaluateSpin(m, stops, bet);
    const ok =
      kind === 'lose' ? o.payout === 0 :
      kind === 'win' ? o.tier === 'win' :
      kind === 'scatter' ? o.scatters >= 3 :
      kind === 'tease' ? reelStopTimes(m, o.grid).at(-1)! > base :
      o.tier === kind;
    if (ok) return stops;
  }
  return null;
}

export function rigSlotNext(c: SlotController, kind: SlotForce): boolean {
  const stops = findStops(c, kind);
  if (!stops) return false;
  const m = c.engine.machine;
  const queue = stops.map((s, r) => (s + 0.5) / m.strips[r].length);
  const e = c.engine as unknown as { rng: () => number };
  e.rng = () => {
    const v = queue.shift();
    if (queue.length === 0) e.rng = cryptoRandom;
    return v ?? cryptoRandom();
  };
  return true;
}
