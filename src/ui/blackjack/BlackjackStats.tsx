// 21 点统计（收藏页与玩家档案共用）
import { blackjackRates, type BlackjackStats as Stats } from '../../progress/blackjackStats';
import { formatChips } from '../../utils/format';
import { useT } from '../../i18n';

export function BlackjackStatsGrid({ s }: { s: Stats }) {
  const r = blackjackRates(s);
  const t = useT();
  const grid: [string, string | number][] = [
    [t('rules.stats.rounds'), s.rounds],
    [t('rules.stats.wins'), s.wins],
    [t('rules.stats.losses'), s.losses],
    [t('rules.stats.pushes'), s.pushes],
    [t('rules.stats.winRateNoPush'), r.winRate],
    [t('rules.stats.pushRate'), r.pushRate],
    [t('rules.stats.blackjacks'), t('rules.stats.countRate', { n: s.blackjacks, rate: r.blackjackRate })],
    [t('rules.stats.busts'), t('rules.stats.countRate', { n: s.busts, rate: r.bustRate })],
    [t('rules.stats.dealerBusts'), t('rules.stats.countRate', { n: s.dealerBusts, rate: r.dealerBustRate })],
    [t('rules.stats.net'), `${r.profit > 0 ? '+' : r.profit < 0 ? '−' : ''}${formatChips(Math.abs(r.profit))}`],
    [t('rules.stats.doubles'), s.doubleDowns],
    [t('rules.stats.splits'), s.splits],
    [t('rules.stats.bestStreak'), s.bestWinStreak],
    [t('rules.stats.largestWin'), formatChips(s.largestWin)],
    [t('rules.stats.largestBet'), formatChips(s.largestBet)],
  ];
  return (
    <>
      <h3 style={{ margin: '4px 0 10px' }}>♠ BLACKJACK 21</h3>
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
