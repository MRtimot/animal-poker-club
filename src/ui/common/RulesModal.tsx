import { parseCards } from '../../core/cards/card';
import { useT } from '../../i18n';
import { rich } from '../../i18n/rich';
import { Btn, MiniCard, Modal } from './ui';

// 牌型键（与 game.hand / rules.holdem.desc 相同）与示例牌，从大到小
const RANKINGS = [
  ['royalFlush', 'Ah Kh Qh Jh Th'],
  ['straightFlush', '9s 8s 7s 6s 5s'],
  ['fourKind', 'Qs Qh Qd Qc 3s'],
  ['fullHouse', 'Ks Kh Kd 4c 4s'],
  ['flush', 'Ad Jd 8d 5d 2d'],
  ['straight', 'Ts 9h 8d 7c 6s'],
  ['threeKind', '7s 7h 7d Kc 2s'],
  ['twoPair', 'Js Jh 5d 5c As'],
  ['onePair', 'As Ah 9d 6c 3s'],
  ['highCard', 'Ks Jh 8d 5c 2s'],
] as const;

export function RulesModal({ onClose }: { onClose: () => void }) {
  const t = useT();
  return (
    <Modal title={t('rules.holdem.title')} onClose={onClose} width={640} actions={<Btn onClick={onClose}>{t('rules.gotIt')}</Btn>}>
      <div className="small" style={{ lineHeight: 1.8 }}>
        <p>{rich(t('rules.holdem.p1'))}</p>
        <p>{rich(t('rules.holdem.p2'))}</p>
        <p>{rich(t('rules.holdem.p3'))}</p>
        <p className="muted">{t('rules.holdem.virtual')}</p>
      </div>
      <h3 style={{ margin: '14px 0 8px' }}>{t('rules.holdem.rankings')}</h3>
      <table className="rules-table">
        <tbody>
          {RANKINGS.map(([id, cards], i) => (
            <tr key={id}>
              <td style={{ width: 28 }} className="gold">
                {i + 1}
              </td>
              <td style={{ fontWeight: 800, whiteSpace: 'nowrap' }}>{t(`game.hand.${id}`)}</td>
              <td className="muted">{t(`rules.holdem.desc.${id}`)}</td>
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
