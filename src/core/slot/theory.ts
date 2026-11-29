// 理论值（精确计算，不是模拟）：只由机器配置决定——转轮上每个符号的个数、线 / 路、赔付表。
// · 每一列停在每个位置的机会相等（随机数均匀），各列互相独立；
// · lines：每条线在每一列看到的符号分布就是这一列转轮上的符号分布，所以每条线的期望一样；枚举每列的“不同符号”组合即可精确计算；
// · ways：各列独立，某个符号 n 列相连的期望路数 = 各列出现次数的期望之积 × 下一列没有出现的概率；
// · 分散符号：每列窗口里分散符号个数的分布做卷积。
// 结果叫“理论配置”，与玩家自己的“实际统计”分开显示；任何统计都不会回头改变配置或结果。
import { lineWin, symbolOf } from './evaluate';
import type { MachineConfig } from './types';

export interface MachineTheory {
  /** 理论返还率（派彩期望 ÷ 总注），例如 0.961 */
  rtp: number;
  /** 其中连线 / 路数的部分 */
  rtpBase: number;
  /** 其中分散符号的部分 */
  rtpScatter: number;
  /** 画面里出现 n 个分散符号的概率 */
  scatterOdds: number[];
}

/** 一列转轮上每个符号出现的概率 */
function reelDist(strip: readonly string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const id of strip) m.set(id, (m.get(id) ?? 0) + 1 / strip.length);
  return m;
}

/** 一列的窗口（rows 行）里某个条件成立的格子数的分布：dist[k] = 恰好 k 格的概率 */
function windowCountDist(strip: readonly string[], rows: number, hit: (id: string) => boolean): number[] {
  const L = strip.length;
  const dist = new Array(rows + 1).fill(0);
  for (let s = 0; s < L; s++) {
    let k = 0;
    for (let r = 0; r < rows; r++) if (hit(strip[(s + r) % L])) k++;
    dist[k] += 1 / L;
  }
  return dist;
}

function convolve(a: number[], b: number[]): number[] {
  const out = new Array(a.length + b.length - 1).fill(0);
  a.forEach((x, i) => b.forEach((y, j) => (out[i + j] += x * y)));
  return out;
}

export function machineTheory(m: MachineConfig): MachineTheory {
  let rtpBase = 0;
  if (m.mode === 'lines') {
    // 一条线的期望（线注的倍数）：枚举每列的符号（按概率加权）
    const dists = m.strips.map(reelDist);
    const walk = (reel: number, acc: string[], p: number) => {
      if (reel === m.reels) {
        const w = lineWin(m, acc);
        if (w) rtpBase += p * w.units;
        return;
      }
      for (const [id, q] of dists[reel]) {
        acc.push(id);
        walk(reel + 1, acc, p * q);
        acc.pop();
      }
    };
    walk(0, [], 1);
    // 总注 = 线数 × 线注，每条线期望相同：返还率 = 一条线的期望倍数 × 线数 ÷ 线数
  } else {
    const kind = (id: string) => symbolOf(m, id).kind;
    for (const s of m.symbols) {
      if (s.kind !== 'regular') continue;
      const hit = (id: string) => id === s.id || kind(id) === 'wild';
      const per = m.strips.map((strip) => {
        const d = windowCountDist(strip, m.rows, hit);
        return { mean: d.reduce((acc, p, k) => acc + p * k, 0), none: d[0] };
      });
      let prod = 1;
      for (let k = 1; k <= m.reels; k++) {
        prod *= per[k - 1].mean;
        const pay = s.pays[k as 2 | 3 | 4 | 5] ?? 0;
        if (!pay) continue;
        const stop = k < m.reels ? per[k].none : 1;
        rtpBase += (pay * prod * stop) / m.unit;
      }
    }
  }

  const scatter = m.symbols.find((s) => s.kind === 'scatter');
  let rtpScatter = 0;
  let scatterOdds = [1];
  if (scatter) {
    scatterOdds = m.strips.map((strip) => windowCountDist(strip, m.rows, (id) => id === scatter.id)).reduce(convolve, [1]);
    scatterOdds.forEach((p, n) => (rtpScatter += p * (scatter.pays[Math.min(5, n) as 2 | 3 | 4 | 5] ?? 0)));
  }
  return { rtp: rtpBase + rtpScatter, rtpBase, rtpScatter, scatterOdds };
}

/** 波动性的文字说明（只是配置的描述） */
export type Volatility = 'low' | 'medium' | 'high' | 'very-high';
export const VOLATILITY_NAME: Record<Volatility, string> = { low: '低', medium: '中', high: '高', 'very-high': '极高' };
