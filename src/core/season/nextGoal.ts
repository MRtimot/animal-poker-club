// 圣诞收藏的“下一个目标”与“接近解锁”排序：只读现有的收藏进度与本季计数，不写入、不改变任何存档，
// 也不影响解锁条件本身（条件与进度都来自 collection.ts 的 progressOf，和物品详情里显示的完全一致）。
import type { GameMode } from '../gameMode';
import type { SlotMachineId } from '../slot/types';
import { RARITY_ORDER, progressOf, type CollectionItem, type SeasonCounters, type UnlockCondition } from './collection';

export interface NextGoal {
  item: CollectionItem;
  done: number;
  need: number;
}

/** 解锁进度的比例（0–1；已经满足但还没发放时为 1） */
export function unlockRatio(item: CollectionItem, counters: SeasonCounters, collected: ReadonlySet<string>): number {
  const [done, need] = progressOf(item.unlock, counters, collected);
  return need > 0 ? Math.min(1, Math.max(0, done / need)) : 1;
}

/**
 * 下一个最接近解锁的物品：还没收集的物品里，进度比例最高的一件；
 * 一样高时剩下的次数少的优先，再一样时稀有度低的优先，最后按清单顺序（结果稳定）。
 * 没有本季计数（季节已经结束 / 还没开始）或全部收集完时返回 null。
 */
export function nextGoal(items: readonly CollectionItem[], collected: ReadonlySet<string>, counters: SeasonCounters | null): NextGoal | null {
  if (!counters) return null;
  let best: (NextGoal & { ratio: number; left: number; rar: number; idx: number }) | null = null;
  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    if (collected.has(item.id)) continue;
    const [done, need] = progressOf(item.unlock, counters, collected);
    const ratio = need > 0 ? Math.min(1, done / need) : 1;
    const left = Math.max(0, need - done);
    const rar = RARITY_ORDER.indexOf(item.rarity);
    const better = !best || ratio > best.ratio || (ratio === best.ratio && (left < best.left || (left === best.left && (rar < best.rar || (rar === best.rar && idx < best.idx)))));
    if (better) best = { item, done: Math.min(done, need), need, ratio, left, rar, idx };
  }
  if (!best) return null;
  const { item, done, need } = best;
  return { item, done, need };
}

/** 这个条件可以在哪种玩法里推进（任意模式、收集类条件等没有固定玩法时返回 null） */
export function goalPlace(cond: UnlockCondition): { mode: GameMode; machine?: SlotMachineId } | null {
  const byKey: Record<string, GameMode> = { texas: 'texas-holdem', bj: 'blackjack-21', bac: 'baccarat', slot: 'slot-machine' };
  switch (cond.type) {
    case 'PLAY_COUNT':
    case 'WIN_COUNT':
      return cond.mode ? { mode: byKey[cond.mode] } : null;
    case 'MACHINE_SPINS':
      return { mode: 'slot-machine', machine: cond.machine };
    case 'STAT':
      return cond.key === 'blackjacks' ? { mode: 'blackjack-21' } : cond.key === 'tieWins' ? { mode: 'baccarat' } : { mode: 'slot-machine' };
    default:
      return null;
  }
}

/** 新玩家（收集不到四分之一）默认按“接近解锁”排序，第一屏先看到拿得到的东西；收集多了之后仍按稀有度 */
export const NEAR_SORT_BELOW = 0.25;
export function defaultCollectionSort(collectedCount: number, total: number): 'NEAR' | 'RARITY' {
  return total > 0 && collectedCount / total < NEAR_SORT_BELOW ? 'NEAR' : 'RARITY';
}
