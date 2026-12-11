// 赔付表与规则：全部从机器配置读取（不在界面里写死任何赔付）。
// “理论返还率”是按配置精确计算的数值（theory.ts）；“你的实际返还率”来自你自己的转动记录——两者分开显示，统计从不影响结果。
import { useMemo } from 'react';
import { machineById, MACHINE_VOLATILITY } from '../../core/slot/machines';
import { machineTheory } from '../../core/slot/theory';
import type { SlotMachineId, SymbolDef } from '../../core/slot/types';
import { slotRates } from '../../progress/slotStats';
import { useProfile } from '../../store/profileStore';
import { formatChips } from '../../utils/format';
import { Btn, Modal } from '../common/ui';
import { symbolPreview } from '../../three/slot/symbolArt';
import { t as tr, useLanguage, useT } from '../../i18n';
import { machineName, symbolName, volatilityName } from '../common/gameText';

function pays(m: ReturnType<typeof machineById>, s: SymbolDef) {
  const entries = Object.entries(s.pays) as [string, number][];
  if (!entries.length) return s.kind === 'wild' ? tr('rules.slot.replaces') : '—';
  const unit = tr(s.kind === 'scatter' ? 'rules.slot.unitTotal' : m.mode === 'ways' ? 'rules.slot.unitWays' : 'rules.slot.unitLine');
  return entries.map(([n, v]) => tr('rules.slot.payEntry', { n, v, unit })).join(' · ');
}

export function SlotPaytable({ machineId, onClose }: { machineId: SlotMachineId; onClose: () => void }) {
  const m = machineById(machineId);
  const theory = useMemo(() => machineTheory(m), [m]);
  const stats = useProfile((s) => s.stats.slot.machines[machineId]);
  const r = slotRates(stats);
  const wild = m.symbols.find((s) => s.kind === 'wild');
  const scatter = m.symbols.find((s) => s.kind === 'scatter');
  const minBet = m.bets[0];
  const t = useT();
  const lang = useLanguage();
  return (
    <Modal title={lang === 'zh-CN' ? `📖 ${m.en} · ${m.name}` : `📖 ${machineName(m, lang)}`} onClose={onClose} actions={<Btn onClick={onClose}>{t('rules.gotItShort')}</Btn>}>
      <div className="slot-pay">
        <p className="muted small">
          {t('rules.slot.layout', { reels: m.reels, rows: m.rows, mode: m.mode === 'lines' ? t('rules.slot.lines', { n: m.lines.length }) : t('rules.slot.ways'), bets: m.bets.join(' / ') })}
        </p>
        <div className="slot-pay-grid">
          {m.symbols.map((s) => (
            <div key={s.id} className={`slot-pay-row ${s.kind}`}>
              <img src={symbolPreview(machineId, s.id, 96)} alt="" width={48} height={48} />
              <div>
                <b>
                  {symbolName(s, lang)}
                  {s.kind === 'wild' ? t('rules.slot.wildTag') : s.kind === 'scatter' ? t('rules.slot.scatterTag') : ''}
                </b>
                <small>{pays(m, s)}</small>
              </div>
            </div>
          ))}
        </div>
        <ul className="slot-pay-rules small">
          {m.mode === 'lines' && <li>{t('rules.slot.lineRule', { n: m.lines.length, min: minBet, per: minBet / m.lines.length })}</li>}
          {m.mode === 'ways' && <li>{t('rules.slot.waysRule', { n: m.unit })}</li>}
          {wild && (
            <li>
              {t('rules.slot.wildRule', {
                name: symbolName(wild, lang),
                mult: m.wildMultiplier > 1 ? t('rules.slot.wildMult', { n: m.wildMultiplier }) + t(m.wildMultiplierStacks ? 'rules.slot.wildStacks' : 'rules.slot.wildOnce') : '',
                ways: m.mode === 'ways' ? t('rules.slot.wildReels') : '',
              })}
            </li>
          )}
          {scatter && <li>{t('rules.slot.scatterRule', { name: symbolName(scatter, lang) })}</li>}
          <li>{t('rules.slot.tierRule', { big: m.tiers.big, mega: m.tiers.mega, epic: m.tiers.epic })}</li>
          <li>{t('rules.slot.noBonus')}</li>
          <li>{t('rules.slot.fairness')}</li>
        </ul>
        <div className="slot-pay-stats">
          <div>
            <small>{t('rules.slot.theoryRtp')}</small>
            <b>{(theory.rtp * 100).toFixed(2)}%</b>
            <small>
              {t('rules.slot.volatility', { v: volatilityName(MACHINE_VOLATILITY[machineId], lang) })}
              {scatter ? t('rules.slot.scatterPart', { p: (theory.rtpScatter * 100).toFixed(1) }) : ''}
            </small>
          </div>
          <div>
            <small>{t('rules.slot.yourRecord')}</small>
            <b>{stats.spins ? r.returnRate : '—'}</b>
            <small>{t('rules.slot.recordLine', { spins: stats.spins, rate: r.hitRate, sign: r.profit >= 0 ? '+' : '−', n: formatChips(Math.abs(r.profit)) })}</small>
          </div>
        </div>
        <p className="muted small">{t('rules.slot.theoryNote')}</p>
      </div>
    </Modal>
  );
}
