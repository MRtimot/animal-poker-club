// 赔付表与规则：全部从机器配置读取（不在界面里写死任何赔付）。
// “理论返还率”是按配置精确计算的数值（theory.ts）；“你的实际返还率”来自你自己的转动记录——两者分开显示，统计从不影响结果。
import { useMemo } from 'react';
import { machineById, MACHINE_VOLATILITY } from '../../core/slot/machines';
import { machineTheory, VOLATILITY_NAME } from '../../core/slot/theory';
import type { SlotMachineId, SymbolDef } from '../../core/slot/types';
import { slotRates } from '../../progress/slotStats';
import { useProfile } from '../../store/profileStore';
import { formatChips } from '../../utils/format';
import { Btn, Modal } from '../common/ui';
import { symbolPreview } from '../../three/slot/symbolArt';

function pays(m: ReturnType<typeof machineById>, s: SymbolDef) {
  const entries = Object.entries(s.pays) as [string, number][];
  if (!entries.length) return s.kind === 'wild' ? '替代其他符号' : '—';
  const unit = s.kind === 'scatter' ? '× 总注' : m.mode === 'ways' ? '× 单位注' : '× 线注';
  return entries.map(([n, v]) => `${n} 个 ${v}${unit}`).join(' · ');
}

export function SlotPaytable({ machineId, onClose }: { machineId: SlotMachineId; onClose: () => void }) {
  const m = machineById(machineId);
  const theory = useMemo(() => machineTheory(m), [m]);
  const stats = useProfile((s) => s.stats.slot.machines[machineId]);
  const r = slotRates(stats);
  const wild = m.symbols.find((s) => s.kind === 'wild');
  const scatter = m.symbols.find((s) => s.kind === 'scatter');
  const minBet = m.bets[0];
  return (
    <Modal title={`📖 ${m.en} · ${m.name}`} onClose={onClose} actions={<Btn onClick={onClose}>知道了</Btn>}>
      <div className="slot-pay">
        <p className="muted small">
          {m.reels} 列 × {m.rows} 行 · {m.mode === 'lines' ? `${m.lines.length} 条线（从最左边一列开始连续相同）` : `243 路（每一列至少出现一次，从最左边一列开始，路数 = 各列出现次数的乘积）`} · 下注 {m.bets.join(' / ')} 虚拟金币
        </p>
        <div className="slot-pay-grid">
          {m.symbols.map((s) => (
            <div key={s.id} className={`slot-pay-row ${s.kind}`}>
              <img src={symbolPreview(machineId, s.id, 96)} alt="" width={48} height={48} />
              <div>
                <b>
                  {s.name}
                  {s.kind === 'wild' ? ' · 百搭' : s.kind === 'scatter' ? ' · 分散' : ''}
                </b>
                <small>{pays(m, s)}</small>
              </div>
            </div>
          ))}
        </div>
        <ul className="slot-pay-rules small">
          {m.mode === 'lines' && <li>线注 = 总注 ÷ {m.lines.length}（{minBet} 的总注 = 每条线 {minBet / m.lines.length}）；同一条线只算最高的一个中奖，所有线的中奖相加。</li>}
          {m.mode === 'ways' && <li>单位注 = 总注 ÷ {m.unit}；同一个符号的所有路相加。</li>}
          {wild && <li>百搭（{wild.name}）可以替代普通符号，不能替代分散符号{m.wildMultiplier > 1 ? `；参与中奖时 ×${m.wildMultiplier}${m.wildMultiplierStacks ? '（每个参与的百搭各乘一次：两个 ×4）' : '（不论几个，只乘一次）'}` : ''}{m.mode === 'ways' ? '；只出现在第 2–4 列' : ''}。</li>}
          {scatter && <li>分散（{scatter.name}）出现在画面任何位置都算，按个数 × 总注赔付，与线上的中奖相加。</li>}
          <li>大奖等级（只是演出）：赢得总注 {m.tiers.big}× 以上 = BIG WIN，{m.tiers.mega}× 以上 = MEGA WIN，{m.tiers.epic}× 以上 = EPIC WIN。</li>
          <li>没有免费游戏、奖励游戏或累积奖池。</li>
          <li>每一列的停止位置由加密随机数独立、均匀地决定；结果在转动开始时就确定了，快速停止、跳过演出、断线或离开都不会改变它。不会因为你的等级、输赢记录、动物或下注而调整概率。</li>
        </ul>
        <div className="slot-pay-stats">
          <div>
            <small>理论返还率（按配置精确计算）</small>
            <b>{(theory.rtp * 100).toFixed(2)}%</b>
            <small>
              波动性：{VOLATILITY_NAME[MACHINE_VOLATILITY[machineId]]}
              {scatter ? ` · 分散符号部分 ${(theory.rtpScatter * 100).toFixed(1)}%` : ''}
            </small>
          </div>
          <div>
            <small>你在这台机器上的实际记录</small>
            <b>{stats.spins ? r.returnRate : '—'}</b>
            <small>
              {stats.spins} 转 · 中奖率 {r.hitRate} · 净 {r.profit >= 0 ? '+' : '−'}
              {formatChips(Math.abs(r.profit))}
            </small>
          </div>
        </div>
        <p className="muted small">理论值是无限多次转动的长期平均；任何一段较短的记录都会有很大的波动，不代表下一转的结果。虚拟游戏，仅供娱乐，不涉及真钱。</p>
      </div>
    </Modal>
  );
}
