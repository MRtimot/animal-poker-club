// 老虎机统计（收藏页与玩家档案共用）：全部来自真实的转动结果（实际统计，不是理论值）
import { MACHINES } from '../../core/slot/machines';
import { slotRates, type SlotStats as Stats } from '../../progress/slotStats';
import { formatChips } from '../../utils/format';
import { HUB_ORDER } from '../../three/slot/layout';

export function SlotStatsGrid({ s }: { s: Stats }) {
  const r = slotRates(s);
  const favorite = [...HUB_ORDER].sort((a, b) => s.machines[b].spins - s.machines[a].spins)[0];
  const grid: [string, string | number][] = [
    ['转动次数', s.spins],
    ['中奖率', r.hitRate],
    ['实际返还率', r.returnRate],
    ['净输赢', `${r.profit > 0 ? '+' : r.profit < 0 ? '−' : ''}${formatChips(Math.abs(r.profit))}`],
    ['单转最大派彩', formatChips(s.biggestWin)],
    ['最大倍数', s.biggestMultiple ? `${s.biggestMultiple}×` : '—'],
    ['BIG / MEGA / EPIC', `${s.bigWins} / ${s.megaWins} / ${s.epicWins}`],
    ['最常玩', s.spins ? `${MACHINES[favorite].en}（${s.machines[favorite].spins}）` : '—'],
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
