// 自己的座位：头像、名字、余额、每一手的牌 / 点数 / 下注 / 结果。牌与点数跟着 3D 动画翻开才显示
import { evaluateBlackjack, valueText } from '../../core/blackjack/hand';
import type { BjHandView, BjSeatView, BlackjackView } from '../../core/blackjack/types';
import { AnimatedChips } from '../common/AnimatedNumber';
import { HudCard, SeatAvatar } from '../game/hud/bits';
import { formatChips } from '../../utils/format';
import { usePresentedCards } from './presented';
import { t, useLanguage, useT } from '../../i18n';
import { bjResultName } from '../common/gameText';

/** 显示给自己的点数文字（不只靠颜色区分） */
export function handLabel(cards: Parameters<typeof evaluateBlackjack>[0], fromSplit: boolean): { text: string; note: string; cls: string } {
  if (!cards.length) return { text: '—', note: '', cls: '' };
  const v = evaluateBlackjack(cards, fromSplit);
  if (v.blackjack) return { text: '21', note: t('bj.value.blackjack'), cls: 'blackjack' };
  if (v.bust) return { text: String(v.value), note: t('bj.value.bust'), cls: 'bust' };
  return { text: valueText(v), note: v.soft && v.value < 21 ? t('bj.value.soft') : v.value === 21 ? t('bj.value.twentyOne') : '', cls: v.value === 21 ? 'full' : '' };
}

function Hand({ h, view, owner, active, paid, many }: { h: BjHandView; view: BlackjackView; owner: string; active: boolean; paid: boolean; many: boolean }) {
  const shown = usePresentedCards(view, owner, h.cards);
  const cards = h.cards.filter((c) => shown.has(c.uid));
  // 语言改变时重新取点数说明
  const lang = useLanguage();
  const tr = useT();
  const label = handLabel(cards, h.fromSplit);
  return (
    <div className={`bj-hand${active ? ' active' : ''}${many ? ' many' : ''} ${paid && h.result ? 'r-' + h.result : ''}`} aria-label={tr('bj.handLabel', { text: label.text, note: label.note, bet: h.bet })}>
      <div className={`bj-cards c${Math.min(7, cards.length)}`}>
        {cards.map((c) => (
          <HudCard key={c.uid} card={c} size="lg" />
        ))}
        {!cards.length && (
          <>
            <HudCard card={null} size="lg" />
            <HudCard card={null} size="lg" />
          </>
        )}
      </div>
      <div className="bj-hand-info">
        <span className={`bj-value ${label.cls}`}>
          <b>{label.text}</b>
          {label.note && <small>{label.note}</small>}
        </span>
        <span className="bj-hand-bet">
          {paid && h.result ? (
            <i className={`bj-result ${h.result}`}>
              {bjResultName(h.result, lang)} {h.payout - h.bet > 0 ? `+${formatChips(h.payout - h.bet)}` : h.payout - h.bet < 0 ? `−${formatChips(h.bet - h.payout)}` : ''}
            </i>
          ) : (
            <>
              {tr('bj.handBet', { n: formatChips(h.bet) })}
              {h.doubled && <small>{tr('bj.doubled')}</small>}
            </>
          )}
        </span>
      </div>
    </div>
  );
}

export function HandPanel({ view, me, paid }: { view: BlackjackView; me: BjSeatView; paid: boolean }) {
  const mine = view.currentPlayerId === me.id;
  const tr = useT();
  const balance = view.phase === 'round-end' && !paid ? me.balance - me.hands.reduce((s, h) => s + h.payout, 0) : me.balance;
  return (
    <section className={`bj-me${mine ? ' myturn' : ''}${me.hands.length > 1 ? ' split' : ''}`} aria-label={tr('house.mySeat')}>
      <div className="bj-id">
        <SeatAvatar p={me} size="lg" />
        <div className="bj-who">
          <div className="me-name">
            <span className="me-name-text">{me.name}</span>
            <span className="me-you">{tr('house.you')}</span>
            {me.profile.level ? <span className="me-lv">Lv.{me.profile.level}</span> : null}
          </div>
          <div className="me-chips" aria-label={`${tr(view.economy === 'profile' ? 'house.coins' : 'house.tableChips')} ${formatChips(balance)}`}>
            <span className="chip-ico" aria-hidden />
            <AnimatedChips value={balance} />
          </div>
          <div className="bj-wallet">{tr(view.economy === 'profile' ? 'house.myCoins' : 'house.tableChips')}</div>
        </div>
      </div>
      <div className={`bj-hands n${me.hands.length}`}>
        {me.hands.length ? (
          me.hands.map((h) => <Hand key={h.id} h={h} view={view} owner={me.id} active={view.currentHandId === h.id} paid={paid} many={me.hands.length > 1} />)
        ) : (
          <div className="bj-hand empty" aria-hidden>
            <div className="bj-cards">
              <HudCard card={null} size="lg" />
              <HudCard card={null} size="lg" />
            </div>
          </div>
        )}
      </div>
      {mine && <span className="bj-turn">{me.hands.length > 1 ? tr('bj.yourTurnHand', { n: me.activeHand + 1 }) : tr('bj.yourTurn')}</span>}
    </section>
  );
}
