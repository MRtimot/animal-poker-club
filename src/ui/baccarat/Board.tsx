// 闲 / 庄两手牌的牌条：只显示已经落桌翻开的牌与点数；结果揭晓后标出赢的一方；下面是这张桌最近的真实结果（不能预测下一局）
import type { BacSide, BaccaratView } from '../../core/baccarat/types';
import { bacScore } from '../../core/baccarat/rules';
import { HudCard, SeatAvatar } from '../game/hud/bits';
import { useBacCine } from '../../animation/baccarat/cineStore';
import { useSettings } from '../../store/settingsStore';
import { useLandedCards } from './presented';
import { useLanguage, useT } from '../../i18n';
import { bacSpotName } from '../common/gameText';
import { dealerName } from '../../i18n/names';

function Hand({ view, side, live, paid }: { view: BaccaratView; side: BacSide; live: boolean; paid: boolean }) {
  const cards = view.hands[side].cards;
  const shown = useLandedCards(cards, live);
  const open = cards.filter((c) => shown.has(c.uid));
  const score = open.length ? bacScore(open) : null;
  const natural = open.length === 2 && cards.length === 2 && view.hands[side].natural;
  const won = paid && view.result && (view.result.winner === side || view.result.winner === 'tie');
  const lost = paid && view.result && view.result.winner !== side && view.result.winner !== 'tie';
  const placeholders = view.phase === 'closed' || view.phase === 'dealing' ? Math.max(0, 2 - open.length) : 0;
  const t = useT();
  const lang = useLanguage();
  return (
    <div className={`bac-hand ${side}${won ? ' won' : ''}${lost ? ' lost' : ''}`} aria-label={t('bac.sideScore', { side: bacSpotName(side, lang), n: score ?? '' })}>
      <div className="bac-hand-label">
        <b>{bacSpotName(side, lang)}</b>
        {/* 英文界面：上面已经是英文，不重复（D4） */}
        {lang === 'zh-CN' && <small>{side === 'player' ? 'PLAYER' : 'BANKER'}</small>}
      </div>
      <div className="bac-hand-cards">
        {open.map((c) => (
          <HudCard key={c.uid} card={c} size="sm" highlight={!!won} />
        ))}
        {Array.from({ length: placeholders }, (_, i) => (
          <HudCard key={'b' + i} card={null} size="sm" />
        ))}
      </div>
      <div className="bac-hand-score" role="status" aria-live="polite">
        <b>{score ?? ''}</b>
        {natural && <small>{t('bac.natural')}</small>}
      </div>
    </div>
  );
}

/** 最近的真实结果（珠盘）：闲 = 蓝、庄 = 红、和 = 绿；同时写字，不只靠颜色 */
export function HistoryRoad({ view, limit = 24 }: { view: BaccaratView; limit?: number }) {
  const h = view.history.slice(-limit);
  const t = useT();
  const lang = useLanguage();
  if (!h.length) return null;
  return (
    <div className="bac-road" aria-label={t('bac.road')} title={t('bac.roadTitle')}>
      {h.map((x) => (
        <span key={x.round} className={`bac-bead ${x.winner}${x.natural ? ' nat' : ''}`} aria-label={t('bac.bead', { n: x.round, winner: bacSpotName(x.winner, lang), p: x.player, b: x.banker })}>
          {t(`bac.beadShort.${x.winner}`)}
        </span>
      ))}
    </div>
  );
}

export function BacBoard({ view }: { view: BaccaratView }) {
  const paid = useBacCine((s) => s.paidRound === view.roundId);
  const live = view.phase === 'closed' || view.phase === 'dealing';
  const theme = useSettings((s) => s.bacCards);
  const t = useT();
  const lang = useLanguage();
  return (
    <section className={`bac-board cards-${theme}${view.phase === 'dealing' ? ' acting' : ''}`} aria-label={t('bac.boardLabel')}>
      <Hand view={view} side="player" live={live} paid={paid} />
      <div className="bac-board-dealer">
        <SeatAvatar p={view.dealer} size="sm" />
        <span>{dealerName(view.dealer.profile.name, view.dealer.profile.animal.species, lang)}</span>
      </div>
      <Hand view={view} side="banker" live={live} paid={paid} />
      {view.phase === 'betting' && <div className="bac-board-hint">{t('bac.boardHint')}</div>}
      <HistoryRoad view={view} />
    </section>
  );
}
