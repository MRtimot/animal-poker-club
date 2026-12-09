// 大厅统计卡的内容（纯函数，方便测试）：跟着选中的玩法显示
import type { GameMode } from '../../core/gameMode';
import type { Stats } from '../../progress/progression';
import { blackjackWinRate } from '../../progress/blackjackStats';
import { baccaratRates } from '../../progress/baccaratStats';
import { slotRates } from '../../progress/slotStats';
import { formatChips } from '../../utils/format';
import type { MessageKey } from '../../i18n';

/** 标签是翻译键（显示时 t(label)）；数值直接来自存档 */
export type Tile = [label: MessageKey, value: string | number];

/** 大厅统计卡：跟着选中的玩法显示（数据都已经在存档里，这里只是挑出最常看的几项） */
export function modeTiles(mode: GameMode, s: Stats, achievementCount: number): Tile[] {
  if (mode === 'blackjack-21') {
    const b = s.blackjack;
    return [['home.stats.rounds', b.rounds], ['home.stats.wins', b.wins], ['home.stats.winRate', blackjackWinRate(b)], ['home.stats.blackjacks', b.blackjacks], ['home.stats.bestStreak', b.bestWinStreak], ['home.stats.achievements', achievementCount]];
  }
  if (mode === 'baccarat') {
    const b = s.baccarat;
    return [['home.stats.rounds', b.rounds], ['home.stats.netWins', b.wins], ['home.stats.winRate', baccaratRates(b).winRate], ['home.stats.tieWins', b.tieBetWins], ['home.stats.bestStreak', b.bestWinStreak], ['home.stats.achievements', achievementCount]];
  }
  if (mode === 'slot-machine') {
    const g = s.slot;
    return [['home.stats.spins', g.spins], ['home.stats.hits', g.wins], ['home.stats.hitRate', slotRates(g).hitRate], ['home.stats.biggestWin', formatChips(g.biggestWin)], ['home.stats.bigWins', g.bigWins], ['home.stats.achievements', achievementCount]];
  }
  return [
    ['home.stats.handsPlayed', s.handsPlayed],
    ['home.stats.handsWon', s.handsWon],
    ['home.stats.winRate', `${s.handsPlayed ? Math.round((s.handsWon / s.handsPlayed) * 100) : 0}%`],
    ['home.stats.bestStreak', s.bestStreak],
    ['home.stats.achievements', achievementCount],
    ['home.stats.titles', s.gamesWon],
  ];
}

