// 大厅统计卡的内容（纯函数，方便测试）：跟着选中的玩法显示
import type { GameMode } from '../../core/gameMode';
import type { Stats } from '../../progress/progression';
import { blackjackWinRate } from '../../progress/blackjackStats';
import { baccaratRates } from '../../progress/baccaratStats';
import { slotRates } from '../../progress/slotStats';
import { formatChips } from '../../utils/format';

export type Tile = [label: string, value: string | number];

/** 大厅统计卡：跟着选中的玩法显示（数据都已经在存档里，这里只是挑出最常看的几项） */
export function modeTiles(mode: GameMode, s: Stats, achievementCount: number): Tile[] {
  if (mode === 'blackjack-21') {
    const b = s.blackjack;
    return [['完成局数', b.rounds], ['赢', b.wins], ['胜率', blackjackWinRate(b)], ['黑杰克', b.blackjacks], ['最高连胜', b.bestWinStreak], ['成就', achievementCount]];
  }
  if (mode === 'baccarat') {
    const b = s.baccarat;
    return [['完成局数', b.rounds], ['净赢局数', b.wins], ['胜率', baccaratRates(b).winRate], ['押中和', b.tieBetWins], ['最高连胜', b.bestWinStreak], ['成就', achievementCount]];
  }
  if (mode === 'slot-machine') {
    const g = s.slot;
    return [['转动次数', g.spins], ['中奖次数', g.wins], ['中奖率', slotRates(g).hitRate], ['最大单转', formatChips(g.biggestWin)], ['10 倍以上大奖', g.bigWins], ['成就', achievementCount]];
  }
  return [
    ['完成局数', s.handsPlayed],
    ['获胜局数', s.handsWon],
    ['胜率', `${s.handsPlayed ? Math.round((s.handsWon / s.handsPlayed) * 100) : 0}%`],
    ['最高连胜', s.bestStreak],
    ['成就', achievementCount],
    ['冠军次数', s.gamesWon],
  ];
}

