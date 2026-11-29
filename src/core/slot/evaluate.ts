// 判奖（纯函数）：停止位置 → 画面 → 中奖 → 派彩 → 大奖等级。服务器、本地、测试、模拟、理论计算共用同一份。
// 结果只由“停止位置 + 机器配置”决定：没有玩家、下注历史、等级、动物、外观、连胜连败或任何调整。
import type { MachineConfig, SlotWin, SpinOutcome, SymbolDef, WinTier } from './types';

export class SlotError extends Error {}

export function symbolOf(m: MachineConfig, id: string): SymbolDef {
  const s = m.symbols.find((x) => x.id === id);
  if (!s) throw new Error(`机器 ${m.id} 没有符号 ${id}`);
  return s;
}

/** 停在 stops 时的画面：grid[列][行] */
export function gridAt(m: MachineConfig, stops: readonly number[]): string[][] {
  if (stops.length !== m.reels) throw new Error('停止位置的数量不对');
  return m.strips.map((strip, r) => {
    const L = strip.length;
    const s = stops[r];
    if (!Number.isInteger(s) || s < 0 || s >= L) throw new Error('停止位置超出转轮');
    return Array.from({ length: m.rows }, (_, row) => strip[(s + row) % L]);
  });
}

export function lineBetOf(m: MachineConfig, bet: number): number {
  return bet / m.unit;
}

/** 下注是否有效（只接受配置里的下注选项：整数、有限、正数、不超过余额） */
export function betError(m: MachineConfig, bet: unknown, balance: number): string | null {
  if (typeof bet !== 'number' || !Number.isFinite(bet) || !Number.isInteger(bet)) return '下注必须是整数';
  if (bet <= 0) return '下注必须大于 0';
  if (!m.bets.includes(bet)) return `这台机器的下注只能是 ${m.bets.join(' / ')}`;
  if (bet > balance) return '虚拟金币不够这一注';
  return null;
}

export function tierOf(m: MachineConfig, payout: number, bet: number): WinTier {
  if (payout <= 0 || bet <= 0) return 'none';
  const x = payout / bet;
  if (x >= m.tiers.epic) return 'epic';
  if (x >= m.tiers.mega) return 'mega';
  if (x >= m.tiers.big) return 'big';
  return 'win';
}

/**
 * 一条线从左到右的中奖（lines 模式）：
 * - 普通符号：第一列起连续相同（百搭可以替代），至少达到赔付表里的个数；
 * - 只有百搭：按百搭自己的赔付（如果有）；两种算法取较大者（标准规则）；
 * - 分散符号不在线上算，也不能被百搭替代（会打断连线）。
 * 返回线注的倍数与参与的列数。
 */
export function lineWin(m: MachineConfig, symbols: readonly string[]): { symbol: string; count: number; units: number; multiplier: number } | null {
  const kind = (id: string) => symbolOf(m, id).kind;
  // 只有百搭的连线
  let wilds = 0;
  while (wilds < symbols.length && kind(symbols[wilds]) === 'wild') wilds++;
  const wildSym = wilds > 0 ? symbols[0] : null;
  const wildPay = wildSym ? (symbolOf(m, wildSym).pays[wilds as 2 | 3 | 4 | 5] ?? 0) : 0;
  // 第一个普通符号
  const base = symbols.find((id) => kind(id) !== 'wild');
  let best: { symbol: string; count: number; units: number; multiplier: number } | null = null;
  if (base && kind(base) === 'regular') {
    let count = 0;
    let used = 0;
    for (const id of symbols) {
      if (id === base) count++;
      else if (kind(id) === 'wild') {
        count++;
        used++;
      } else break;
    }
    const pay = symbolOf(m, base).pays[count as 2 | 3 | 4 | 5] ?? 0;
    if (pay > 0) {
      const mult = used > 0 && m.wildMultiplier > 1 ? (m.wildMultiplierStacks ? m.wildMultiplier ** used : m.wildMultiplier) : 1;
      best = { symbol: base, count, units: pay * mult, multiplier: mult };
    }
  }
  if (wildPay > 0 && wildSym && (!best || wildPay > best.units)) best = { symbol: wildSym, count: wilds, units: wildPay, multiplier: 1 };
  return best;
}

/** 完整判奖 */
export function evaluateSpin(m: MachineConfig, stops: readonly number[], bet: number): SpinOutcome {
  if (!m.bets.includes(bet)) throw new SlotError('无效的下注');
  const grid = gridAt(m, stops);
  const wins: SlotWin[] = [];
  const kind = (id: string) => symbolOf(m, id).kind;

  if (m.mode === 'lines') {
    const lineBet = lineBetOf(m, bet);
    m.lines.forEach((line, li) => {
      const symbols = line.map((row, reel) => grid[reel][row]);
      const w = lineWin(m, symbols);
      if (!w) return;
      wins.push({
        kind: 'line',
        symbol: w.symbol,
        count: w.count,
        line: li,
        cells: Array.from({ length: w.count }, (_, reel) => [reel, line[reel]] as [number, number]),
        multiplier: w.multiplier,
        amount: lineBet * w.units,
      });
    });
  } else {
    // ways：每个普通符号，从第一列起每一列至少出现一次（百搭可以替代），路数 = 各列出现次数的乘积
    const unitBet = bet / m.unit;
    for (const s of m.symbols) {
      if (s.kind !== 'regular') continue;
      let ways = 1;
      let count = 0;
      const cells: [number, number][] = [];
      for (let reel = 0; reel < m.reels; reel++) {
        const hits = grid[reel].map((id, row) => (id === s.id || kind(id) === 'wild' ? row : -1)).filter((r) => r >= 0);
        if (!hits.length) break;
        ways *= hits.length;
        count++;
        for (const row of hits) cells.push([reel, row]);
      }
      const pay = s.pays[count as 2 | 3 | 4 | 5] ?? 0;
      if (pay > 0) wins.push({ kind: 'ways', symbol: s.id, count, ways, cells, multiplier: 1, amount: unitBet * pay * ways });
    }
  }

  // 分散符号：画面任何位置
  const scatterDef = m.symbols.find((s) => s.kind === 'scatter');
  let scatters = 0;
  if (scatterDef) {
    const cells: [number, number][] = [];
    grid.forEach((col, reel) => col.forEach((id, row) => id === scatterDef.id && cells.push([reel, row])));
    scatters = cells.length;
    const pay = scatterDef.pays[Math.min(5, scatters) as 2 | 3 | 4 | 5] ?? 0;
    if (pay > 0) wins.push({ kind: 'scatter', symbol: scatterDef.id, count: scatters, cells, multiplier: 1, amount: bet * pay });
  }

  const payout = wins.reduce((s, w) => s + w.amount, 0);
  if (!Number.isInteger(payout) || payout < 0) throw new Error('派彩不是整数（配置错误）');
  return { stops: [...stops], grid, wins, payout, multiple: bet > 0 ? payout / bet : 0, tier: tierOf(m, payout, bet), scatters };
}

/** 配置自检（测试与启动时用）：转轮、线、下注、赔付都必须合法，派彩永远是整数 */
export function validateMachine(m: MachineConfig): string[] {
  const errs: string[] = [];
  const ids = new Set(m.symbols.map((s) => s.id));
  if (m.strips.length !== m.reels) errs.push('转轮数量与列数不一致');
  m.strips.forEach((strip, r) => {
    if (strip.length < m.rows + 2) errs.push(`第 ${r + 1} 列的转轮太短`);
    for (const id of strip) if (!ids.has(id)) errs.push(`第 ${r + 1} 列有不存在的符号 ${id}`);
  });
  if (m.mode === 'lines') {
    if (!m.lines.length) errs.push('没有线');
    if (m.unit !== m.lines.length) errs.push('lines 模式的 unit 必须等于线数');
    m.lines.forEach((l, i) => {
      if (l.length !== m.reels || l.some((row) => !Number.isInteger(row) || row < 0 || row >= m.rows)) errs.push(`第 ${i + 1} 条线无效`);
    });
  } else {
    const wild = m.symbols.find((s) => s.kind === 'wild');
    if (wild && m.strips[0]?.includes(wild.id)) errs.push('ways 模式的百搭不能出现在第一列');
    if (wild && Object.keys(wild.pays).length) errs.push('ways 模式的百搭不单独赔付');
    if (m.wildMultiplier !== 1) errs.push('ways 模式不支持百搭乘数');
  }
  if (m.symbols.filter((s) => s.kind === 'scatter').length > 1) errs.push('最多一种分散符号');
  if (m.symbols.filter((s) => s.kind === 'wild').length > 1) errs.push('最多一种百搭');
  const sorted = [...m.bets].sort((a, b) => a - b);
  if (!m.bets.length || m.bets.some((b, i) => b !== sorted[i])) errs.push('下注选项必须从小到大');
  for (const b of m.bets) if (!Number.isInteger(b) || b <= 0 || b % m.unit !== 0) errs.push(`下注 ${b} 必须是 ${m.unit} 的倍数`);
  for (const s of m.symbols) for (const v of Object.values(s.pays)) if (!Number.isInteger(v) || (v as number) <= 0) errs.push(`符号 ${s.id} 的赔付必须是正整数`);
  if (!(m.tiers.big < m.tiers.mega && m.tiers.mega < m.tiers.epic)) errs.push('大奖门槛必须递增');
  return errs;
}
