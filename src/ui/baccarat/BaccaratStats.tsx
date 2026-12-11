// 百家乐统计（收藏页与玩家档案共用）：全部来自真实结算结果
import { baccaratRates, type BaccaratStats as Stats } from '../../progress/baccaratStats';
import { formatChips } from '../../utils/format';
import { useT } from '../../i18n';

export function BaccaratStatsGrid({ s }: { s: Stats }) {
  const r = baccaratRates(s);
  const t = useT();
  const grid: [string, string | number][] = [
    [t('rules.stats.rounds'), s.rounds],
    [t('rules.stats.winRateNoTie'), r.winRate],
    [t('rules.stats.playerBetRate'), t('rules.stats.rateTimes', { rate: r.playerBetWinRate, n: s.playerBets })],
    [t('rules.stats.bankerBetRate'), t('rules.stats.rateTimes', { rate: r.bankerBetWinRate, n: s.bankerBets })],
    [t('rules.stats.tieBetRate'), t('rules.stats.rateTimes', { rate: r.tieBetWinRate, n: s.tieBets })],
    [t('rules.stats.results'), `${s.playerResults} / ${s.bankerResults} / ${s.tieResults}`],
    [t('rules.stats.naturals'), s.naturals],
    [t('rules.stats.net'), `${r.profit > 0 ? '+' : r.profit < 0 ? '−' : ''}${formatChips(Math.abs(r.profit))}`],
    [t('rules.stats.largestWin'), formatChips(s.largestWin)],
    [t('rules.stats.largestBet'), formatChips(s.largestBet)],
    [t('rules.stats.bestStreak'), s.bestWinStreak],
  ];
  return (
    <>
      <h3 style={{ margin: '4px 0 10px' }}>♦ BACCARAT</h3>
      <div className="stat-grid" style={{ marginBottom: 18 }}>
        {grid.map(([k, v]) => (
          <div className="stat" key={k}>
            <b>{v}</b>
            <span>{k}</span>
          </div>
        ))}
      </div>
    </>
  );
}
