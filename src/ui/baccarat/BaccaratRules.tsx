// 百家乐规则说明（按这张牌桌实际生效的规则显示；赔率与抽水公开显示，不隐藏）
import type { BaccaratRules } from '../../core/baccarat/rules';
import { DEFAULT_BAC_RULES } from '../../core/baccarat/rules';
import { parseCards } from '../../core/cards/card';
import { useT } from '../../i18n';
import { rich } from '../../i18n/rich';
import { Btn, MiniCard, Modal } from '../common/ui';

// 示例（键见 rules.bac.ex）与示例牌
const EXAMPLES = [
  ['points', '7s 8h'],
  ['natural', '4d 5c'],
  ['playerDraw', '2s 3h 9c'],
  ['tie', '6d Kh'],
] as const;

// 庄家前两张的点数 → 闲补了第三张时庄怎么做（键见 rules.bac.draw；规则本身在 core/baccarat/rules.ts，这里只是说明）
const BANKER_TABLE = [
  ['0–2', 'always'],
  ['3', 'not8'],
  ['4', 'r27'],
  ['5', 'r47'],
  ['6', 'r67'],
  ['7', 'stand'],
] as const;

export function BaccaratRulesModal({ rules = DEFAULT_BAC_RULES, onClose }: { rules?: BaccaratRules; onClose: () => void }) {
  const t = useT();
  return (
    <Modal title={t('rules.bac.title')} onClose={onClose} width={660} actions={<Btn onClick={onClose}>{t('rules.gotIt')}</Btn>}>
      <div className="small" style={{ lineHeight: 1.8 }}>
        <p>{rich(t('rules.bac.p1'))}</p>
        <p>{rich(t('rules.bac.p2', { pct: rules.bankerCommissionPct, tie: rules.tiePays, min: rules.minBet, max: rules.maxBet }))}</p>
        <p>{t('rules.bac.p3', { decks: rules.decks, left: rules.reshuffleAt })}</p>
        <p className="muted">{t('rules.bac.note')}</p>
      </div>
      <table className="rules-table">
        <tbody>
          {EXAMPLES.map(([id, cards]) => (
            <tr key={id}>
              <td style={{ fontWeight: 800, whiteSpace: 'nowrap' }}>{t(`rules.bac.ex.${id}`)}</td>
              <td className="muted">{t(`rules.bac.ex.${id}Desc`)}</td>
              <td>
                <div className="rules-cards">
                  {parseCards(cards).map((c) => (
                    <MiniCard key={c.id} card={c} />
                  ))}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <table className="rules-table" style={{ marginTop: 10 }}>
        <tbody>
          <tr>
            <td style={{ fontWeight: 800 }}>{t('rules.bac.tableHead')}</td>
            <td style={{ fontWeight: 800 }}>{t('rules.bac.tableHead2')}</td>
          </tr>
          {BANKER_TABLE.map(([total, r]) => (
            <tr key={total}>
              <td>{total}</td>
              <td className="muted">{t(`rules.bac.draw.${r}`)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Modal>
  );
}
