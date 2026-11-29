// 转动的节奏（纯函数，服务器与客户端共用）：每一列什么时候停、什么时候公开结果。
// 只由“机器配置 + 已经确定的画面”决定，所以服务器安排的公开时刻与客户端转轮停下的时刻一致。
// 期待感（某一列多转一会儿）只看已经停下的列上看得见的符号，不会提前暗示后面的结果；
// 它只改变“多久停”，从不改变停在哪里。
import { symbolOf } from './evaluate';
import { gridAt } from './evaluate';
import type { MachineConfig, SpinRecord } from './types';

/** 第 k 列（0 起）停下之前，已经停下的列上能看到的“好兆头”：分散符号够多 / 一条线上前面都是同一个高价值符号或百搭 */
export function teaseBefore(m: MachineConfig, grid: readonly (readonly string[])[], k: number): boolean {
  if (k < 2 || k >= m.reels) return false;
  const kind = (id: string) => symbolOf(m, id).kind;
  const scatter = m.symbols.find((s) => s.kind === 'scatter');
  if (scatter) {
    let n = 0;
    for (let r = 0; r < k; r++) n += grid[r].filter((id) => id === scatter.id).length;
    // 再来一个就中奖（分散符号至少 3 个才赔付）
    if (n >= 2) return true;
  }
  // 只有最后一列：前面都对上了（三轮机器的经典悬念）
  if (k !== m.reels - 1 || m.mode !== 'lines') return false;
  return m.lines.some((line) => {
    const ids = line.slice(0, k).map((row, reel) => grid[reel][row]);
    const base = ids.find((id) => kind(id) !== 'wild');
    if (!base) return true;
    const def = symbolOf(m, base);
    return def.kind === 'regular' && (def.rarity === 'high' || def.rarity === 'special') && ids.every((id) => id === base || kind(id) === 'wild');
  });
}

/** 每一列停下的时刻（从开始转动算起，毫秒） */
export function reelStopTimes(m: MachineConfig, grid: readonly (readonly string[])[]): number[] {
  const t = m.timing;
  const out: number[] = [];
  let extra = 0;
  for (let k = 0; k < m.reels; k++) {
    if (t.anticipation > 0 && teaseBefore(m, grid, k)) extra += t.anticipation;
    out.push(t.firstStop + k * t.stagger + extra);
  }
  return out;
}

/** 从开始转动到公开结果（最后一列停下 + 静默） */
export function revealDelay(m: MachineConfig, grid: readonly (readonly string[])[]): number {
  const stops = reelStopTimes(m, grid);
  return stops[stops.length - 1] + m.timing.settle;
}

/**
 * 快速停止之后各列的停下时刻（相对开始转动）：已经停下的列不变，其余的在公开之前依次很快停下。
 * revealAt 是新的公开时刻（相对开始转动）。
 */
export function quickStopTimes(m: MachineConfig, normal: readonly number[], pressedAt: number, revealAt: number): number[] {
  const settle = Math.min(m.timing.settle, 160);
  const end = Math.max(pressedAt, revealAt - settle);
  const pending = normal.map((t, k) => (t <= pressedAt ? -1 : k)).filter((k) => k >= 0);
  const gap = pending.length > 1 ? Math.min(90, (end - pressedAt) / pending.length) : 0;
  return normal.map((t, k) => {
    if (t <= pressedAt) return t;
    const i = pending.indexOf(k);
    return Math.min(t, end - (pending.length - 1 - i) * gap);
  });
}

/**
 * 这一转每一列停下的时刻（服务器时间）。快速停止过（spin.quick）时，没停的列在新的公开时刻之前依次快速停下。
 * 画面（转轮）与声音（停轮声、悬念）都用这一个函数，所以看到的与听到的一致。
 */
export function stopTimesFor(m: MachineConfig, spin: Pick<SpinRecord, 'stops' | 'startedAt' | 'revealAt' | 'quick'>): number[] {
  const normal = reelStopTimes(m, gridAt(m, spin.stops));
  const base = spin.startedAt;
  const natural = spin.revealAt - base;
  const full = normal[normal.length - 1] + m.timing.settle;
  if (!spin.quick || natural >= full - 1) return normal.map((t) => base + t);
  const pressed = Math.max(0, natural - Math.min(m.timing.settle, 160) - 120);
  return quickStopTimes(m, normal, pressed, natural).map((t) => base + t);
}
