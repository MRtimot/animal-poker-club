// 老虎机统计（收藏页与玩家档案共用）：全部来自真实的转动结果（实际统计，不是理论值）
import { MACHINES } from '../../core/slot/machines';
import { slotRates, type SlotStats as Stats } from '../../progress/slotStats';
import { formatChips } from '../../utils/format';
import { HUB_ORDER } from '../../three/slot/layout';
import { useLanguage, useT } from '../../i18n';
import { machineName } from '../common/gameText';

export function SlotStatsGrid({ s }: { s: Stats }) {
  const r = slotRates(s);
  const favorite = [...HUB_ORDER].sort((a, b) => s.machines[b].spins - s.machines[a].spins)[0];
  const t = useT();
  const lang = useLanguage();
  const grid: [string, string | number][] = [
    [t('rules.stats.spins'), s.spins],
    [t('rules.stats.hitRate'), r.hitRate],
    [t('rules.stats.returnRate'), r.returnRate],
    [t('rules.stats.net'), `${r.profit > 0 ? '+' : r.profit < 0 ? '−' : ''}${formatChips(Math.abs(r.profit))}`],
    [t('rules.stats.biggestPayout'), formatChips(s.biggestWin)],
    [t('rules.stats.biggestMultiple'), s.biggestMultiple ? `${s.biggestMultiple}×` : '—'],
    ['BIG / MEGA / EPIC', `${s.bigWins} / ${s.megaWins} / ${s.epicWins}`],
    // 中文保持原来的英文机器代号（ROYAL LION）；英文用标题大小写的机器名
    [t('rules.stats.favorite'), s.spins ? t('rules.stats.favoriteValue', { name: lang === 'zh-CN' ? MACHINES[favorite].en : machineName(MACHINES[favorite], lang), n: s.machines[favorite].spins }) : '—'],
  ];
  return (
    <>
      <h3 style={{ margin: '4px 0 10px' }}>♣ SLOT MACHINE</h3>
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
