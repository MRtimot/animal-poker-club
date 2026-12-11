// 21 点规则说明（按这张牌桌实际生效的规则显示）
import type { BlackjackRules as Rules } from '../../core/blackjack/rules';
import { DEFAULT_RULES } from '../../core/blackjack/rules';
import { parseCards } from '../../core/cards/card';
import { useT } from '../../i18n';
import { rich } from '../../i18n/rich';
import { Btn, MiniCard, Modal } from '../common/ui';

// 示例（键见 rules.bj.ex）与示例牌
const EXAMPLES = [
  ['blackjack', 'As Kh'],
  ['soft17', 'Ah 6d'],
  ['hard17', 'As 6d Tc'],
  ['plain21', '7s 7h 7d'],
  ['bust', 'Kc 8d 5s'],
] as const;

export function BlackjackRulesModal({ rules = DEFAULT_RULES, onClose }: { rules?: Rules; onClose: () => void }) {
  const t = useT();
  return (
    <Modal title={t('rules.bj.title')} onClose={onClose} width={640} actions={<Btn onClick={onClose}>{t('rules.gotIt')}</Btn>}>
      <div className="small" style={{ lineHeight: 1.8 }}>
        <p>{rich(t('rules.bj.p1'))}</p>
        <p>{rich(t('rules.bj.p2'))}</p>
        <p>{t('rules.bj.p3')}</p>
        <p>{t('rules.bj.p4', { a: rules.blackjackPayout[0], b: rules.blackjackPayout[1], min: rules.minBet, max: rules.maxBet })}</p>
        <p className="muted">{t('rules.bj.note')}</p>
      </div>
      <table className="rules-table">
        <tbody>
          {EXAMPLES.map(([id, cards]) => (
            <tr key={id}>
              <td style={{ fontWeight: 800, whiteSpace: 'nowrap' }}>{t(`rules.bj.ex.${id}`)}</td>
              <td className="muted">{t(`rules.bj.ex.${id}Desc`)}</td>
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
    </Modal>
  );
}
