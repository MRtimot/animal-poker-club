// 玩家自己的信息区：我是谁、我的筹码、我的底牌与当前牌型、是否轮到我
import { useMemo } from 'react';
import type { TableView } from '../../../core/game/view';
import { describePartial, evaluateHand } from '../../../core/poker/handEvaluator';
import type { Card } from '../../../core/cards/card';
import { AnimatedChips } from '../../common/AnimatedNumber';
import { formatChips } from '../../../utils/format';
import { HudCard, PosBadges, SeatAvatar, TimerBar } from './bits';
import { turnClock, useServerNow } from './clock';
import { useLanguage, useT } from '../../../i18n';
import { handNameFromText } from '../../common/gameText';

export function PlayerDock({ view }: { view: TableView }) {
  const me = view.players.find((p) => p.id === view.viewerId);
  const myTurn = !!me && view.currentPlayerId === me.id && !!view.legal;
  const now = useServerNow(myTurn);
  const clock = myTurn ? turnClock(view, now) : null;
  const t = useT();
  const lang = useLanguage();
  const info = useMemo(() => {
    if (!me) return null;
    const hole = me.hole.filter((c): c is Card => !!c);
    if (hole.length < 2) return null;
    const best = hole.length + view.board.length >= 5 ? evaluateHand([...hole, ...view.board]) : null;
    return { hole, name: best ? best.name : describePartial(hole), best: new Set(best?.cards.map((c) => c.id) ?? []) };
  }, [me, view.board]);
  if (!me) return null;

  const spectating = me.busted || (!me.inHand && view.phase !== 'idle' && view.phase !== 'complete');
  const state = me.folded ? t('table.me.folded') : me.allIn ? t('table.me.allIn') : spectating ? t(me.busted ? 'table.me.bustedWatching' : 'table.me.waitNext') : '';
  return (
    <section className={`gdock-me ${myTurn ? 'myturn' : ''} ${me.folded ? 'folded' : ''}`} aria-label={t('table.me.section')}>
      <div className="me-id">
        <SeatAvatar p={me} size="lg" />
        <div className="me-who">
          <div className="me-name">
            <span className="me-name-text">{me.name}</span>
            <span className="me-you">{t('table.me.you')}</span>
            {me.profile.level ? <span className="me-lv">Lv.{me.profile.level}</span> : null}
            <PosBadges view={view} id={me.id} />
          </div>
          <div className="me-chips" aria-label={t('table.me.chips', { n: formatChips(me.chips) })}>
            <span className="chip-ico" aria-hidden />
            <AnimatedChips value={me.chips} />
          </div>
        </div>
      </div>
      <div className="me-hand">
        <div className="me-cards">
          {info ? (
            info.hole.map((c) => <HudCard key={c.id} card={c} size="lg" dim={me.folded} highlight={view.board.length >= 3 && !me.folded && info.best.has(c.id)} />)
          ) : (
            <>
              <HudCard card={null} size="lg" />
              <HudCard card={null} size="lg" />
            </>
          )}
        </div>
        <div className="me-strength">
          <small>{state || t('table.me.currentHand')}</small>
          <b>{info && !me.folded ? handNameFromText(info.name, lang) : '—'}</b>
          {me.bet > 0 && <span className="me-bet">{t('table.me.betThisRound', { n: formatChips(me.bet) })}</span>}
        </div>
      </div>
      {myTurn && clock && view.turnDeadline && (
        <div className="me-turn" role="status">
          <span className="me-turn-label">{t('table.me.yourTurn')}</span>
          <TimerBar clock={clock} deadline={view.turnDeadline} />
        </div>
      )}
    </section>
  );
}
