// 21 点界面：顶栏、庄家、自己的手牌、下注 / 行动 / 结果面板、结果演出。
// 所有数字来自视图（引擎 / 服务器）；这里不做任何 21 点判断。
import { DefeatOverlay } from '../game/hud/DefeatOverlay';
import { useEffect, useRef, useState } from 'react';
import type { BlackjackView } from '../../core/blackjack/types';
import { buildCine, useBjCine } from '../../animation/blackjack/cineStore';
import { session } from '../../net/session';
import { net } from '../../net/netClient';
import { useGame } from '../../store/gameStore';
import { sound } from '../../audio/sound';
import { formatChips } from '../../utils/format';
import { Btn, Modal } from '../common/ui';
import { ChatPanel } from '../game/ChatPanel';
import { TimerBar } from '../game/hud/bits';
import { turnClock, useServerNow } from '../game/hud/clock';
import { ConnBanner } from '../game/hud/ConnBanner';
import { TableTools } from '../game/hud/GameTopBar';
import { QuickSettings } from '../settings/SettingsScreen';
import { ActionBar } from './ActionBar';
import { BetPanel, forgetLastBet } from './BetPanel';
import { BlackjackRulesModal } from './BlackjackRules';
import { DealerStrip } from './DealerStrip';
import { HandPanel } from './HandPanel';
import { ResultOverlay } from './ResultOverlay';
import { hotkeyBlocked } from './hotkeys';
import { usePresentedCards } from './presented';
import '../game/hud/gameHud.css';
import './blackjack.css';
import { useLanguage, useT } from '../../i18n';
import { bjPhaseName } from '../common/gameText';
import { dealerName, seatName } from '../../i18n/names';

function TopBar({ view, onRules, onSettings }: { view: BlackjackView; onRules: () => void; onSettings: () => void }) {
  const set = useGame((s) => s.set);
  const room = useGame((s) => s.room);
  const t = useT();
  const lang = useLanguage();
  return (
    <header className="gbar">
      <div className="gbar-left">
        <button type="button" className="gbar-btn" aria-label={t('table.bar.leave')} title={t('table.bar.leave')} onClick={() => set({ modal: 'leave' })}>
          <span aria-hidden>←</span>
        </button>
        <div className="gbar-brand with-virtual">
          <span className="gbar-mark" aria-hidden>
            🐾
          </span>
          <span className="gbar-brand-text">
            <span className="gbar-name">{t('brand.name')}</span>
            <span className="gbar-virtual">{t('house.virtual')}</span>
          </span>
        </div>
      </div>
      <div className="gbar-center">
        <div className="gbar-meta">
          <span className="gbar-game">BLACKJACK 21</span>
          <span className="gbar-item gbar-round">
            <small>{t('house.round')}</small>
            <b>#{Math.max(1, view.round)}</b>
          </span>
          <span className="gbar-item">
            <small>{t('bj.limits')}</small>
            <b>
              {view.rules.minBet}–{view.rules.maxBet}
            </b>
          </span>
          {room && !room.solo && (
            <span className="gbar-item gbar-room">
              <small>{t('house.room')}</small>
              <b>{room.code}</b>
            </span>
          )}
        </div>
        <span className="bj-phase" aria-label={t('house.phaseNow', { phase: bjPhaseName(view.phase, lang) })}>
          {bjPhaseName(view.phase, lang)}
        </span>
      </div>
      <TableTools onRules={onRules} onSettings={onSettings} />
    </header>
  );
}

/** 等待：发牌中 / 别人行动 / 庄家行动 / 旁观 */
function Waiting({ view }: { view: BlackjackView }) {
  const cur = view.players.find((p) => p.id === view.currentPlayerId);
  const me = view.players.find((p) => p.id === view.viewerId);
  const now = useServerNow(view.turnDeadline !== null);
  const clock = view.turnDeadline ? turnClock(view, now) : null;
  const t = useT();
  const lang = useLanguage();
  const text =
    view.phase === 'idle'
      ? t('house.preparing')
      : view.phase === 'dealing'
        ? t('bj.wait.dealing')
        : view.phase === 'dealer-turn'
          ? t('bj.wait.dealerReveals', { name: dealerName(view.dealer.profile.name, view.dealer.profile.animal.species, lang) })
          : view.phase === 'round-end'
            ? t('house.settling')
            : cur && cur.id !== view.viewerId
              ? t('bj.wait.turn', { name: seatName(cur, lang) })
              : t('bj.wait.hold');
  return (
    <section className="bj-panel bj-wait" role="status" aria-live="polite">
      <div className="bj-panel-title">
        {text}
        <span className="wait-dots" aria-hidden />
      </div>
      {me && !me.hands.length && view.phase !== 'idle' && <p className="bj-hint">{t('bj.wait.watching')}</p>}
      {clock && view.turnDeadline && <TimerBar clock={clock} deadline={view.turnDeadline} />}
    </section>
  );
}

/** 一局结束：结果小结 + 下一局 */
function RoundEnd({ view }: { view: BlackjackView }) {
  const cine = buildCine(view);
  const room = useGame((s) => s.room);
  const playerId = useGame((s) => s.playerId);
  const pending = useGame((s) => s.pendingAction);
  const offset = useGame((s) => s.clockOffset);
  const lock = useRef(false);
  const tr = useT();
  const [sent, setSent] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!view.nextRoundAt) return;
    const iv = setInterval(() => tick((x) => x + 1), 500);
    return () => clearInterval(iv);
  }, [view.nextRoundAt]);
  const next = () => {
    if (lock.current || pending || !view.solo) return;
    lock.current = true;
    sound.play('button');
    session.blackjack({ type: 'next' });
    setSent(true);
  };
  // 没有进入下一局（被拒绝 / 网络异常）：稍后解锁，按钮不会永久不可用
  useEffect(() => {
    if (!sent) return;
    const t = setTimeout(() => {
      lock.current = false;
      setSent(false);
    }, 1500);
    return () => clearTimeout(t);
  }, [sent]);
  useEffect(() => {
    if (!view.solo) return;
    const onKey = (e: KeyboardEvent) => {
      if (hotkeyBlocked(e)) return;
      if (e.key.toLowerCase() === 'n' || (e.key === 'Enter' && !(e.target as HTMLElement)?.closest?.('button'))) {
        next();
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const secs = view.nextRoundAt ? Math.max(0, Math.ceil((view.nextRoundAt - (Date.now() + offset)) / 1000)) : null;
  const isHost = !!room && !room.solo && room.hostId === playerId;
  return (
    <section className="bj-panel bj-end" aria-label={tr('house.roundResult')}>
      <div className="bj-panel-title">
        {cine ? (
          <>
            <span className={`bj-result ${cine.outcome}`}>{tr(`bj.outcome.${cine.outcome}`)}</span>
            <b className={cine.profit > 0 ? 'up' : cine.profit < 0 ? 'down' : ''}>{cine.profit > 0 ? `+${formatChips(cine.profit)}` : cine.profit < 0 ? `−${formatChips(-cine.profit)}` : '±0'}</b>
          </>
        ) : (
          tr('house.roundOver')
        )}
      </div>
      <div className="bj-row">
        {view.solo ? (
          <>
            <button type="button" className="bj-btn ghost" onClick={() => (sound.play('button'), session.leave('quick'))}>
              {tr('house.backToHub')}
            </button>
            <button type="button" className="bj-btn primary" disabled={!!pending || sent} onClick={next}>
              {tr('house.next')} <kbd>N</kbd>
            </button>
          </>
        ) : (
          <>
            {isHost && (
              <button type="button" className="bj-btn ghost" onClick={() => (sound.play('button'), net.backToLobby())}>
                {tr('house.allBack')}
              </button>
            )}
            <span className="bj-hint" role="status">
              {secs !== null ? tr('house.nextIn', { s: secs }) : tr('house.waitNext')}
            </span>
          </>
        )}
      </div>
    </section>
  );
}

export function BlackjackHUD({ view }: { view: BlackjackView }) {
  const modal = useGame((s) => s.modal);
  const set = useGame((s) => s.set);
  const mode = useGame((s) => s.mode);
  const room = useGame((s) => s.room);
  const playerId = useGame((s) => s.playerId);
  const [rules, setRules] = useState(false);
  const [settings, setSettings] = useState(false);
  const t = useT();
  const paid = useBjCine((s) => s.paidRound === view.roundId);
  const cineOn = useBjCine((s) => s.cine !== null);
  const me = view.players.find((p) => p.id === view.viewerId);
  const hand = me?.hands.find((h) => h.id === view.currentHandId);
  // 从发牌起就跟踪自己所有的牌：轮到自己时已经看到牌了，可以马上行动
  const shown = usePresentedCards(view, view.viewerId, me?.hands.flatMap((h) => h.cards) ?? []);
  const ready = !!hand && hand.cards.every((c) => shown.has(c.uid));

  // 底部区域的实际高度（含安全区）：手机上聊天与跳过按钮跟着它
  const hud = useRef<HTMLDivElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = dock.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    // 同一个高度也写到 body 上：牌局中的提示与收藏卡（在牌桌界面之外）按它避开底部的手牌与下注面板
    const ro = new ResizeObserver(() => {
      const h = `${Math.round(el.offsetHeight)}px`;
      hud.current?.style.setProperty('--bj-dock', h);
      document.body.style.setProperty('--game-dock', h);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      document.body.style.removeProperty('--game-dock');
    };
  }, []);

  useEffect(() => {
    document.body.classList.add('in-game', 'in-blackjack');
    return () => {
      document.body.classList.remove('in-game', 'in-blackjack');
      forgetLastBet();
    };
  }, []);

  const staked = me ? me.hands.reduce((s, h) => s + h.bet, 0) : 0;
  const midRound = view.phase !== 'betting' && view.phase !== 'round-end' && view.phase !== 'idle' && staked > 0;
  const isHost = !!room && !room.solo && room.hostId === playerId;

  return (
    <div className="screen passthrough game-hud bj-hud" ref={hud}>
      <TopBar view={view} onRules={() => setRules(true)} onSettings={() => setSettings(true)} />
      <ConnBanner />
      <DealerStrip view={view} />
      <ChatPanel />
      <div className="gdock bj-dock" ref={dock}>
        {me && <HandPanel view={view} me={me} paid={paid} />}
        {view.phase === 'betting' ? <BetPanel key={view.roundId} view={view} /> : view.phase === 'round-end' && !cineOn ? <RoundEnd view={view} /> : view.legal ? <ActionBar view={view} ready={ready} /> : <Waiting view={view} />}
      </div>
      <ResultOverlay view={view} />
      {/* 失败演出（与德州共用）：输光 = 完整处决；一局输掉一半以上 = 简短版 */}
      <DefeatOverlay />
      {rules && <BlackjackRulesModal rules={view.rules} onClose={() => setRules(false)} />}
      {settings && (
        <Modal title={t('house.settings')} onClose={() => setSettings(false)} actions={<Btn onClick={() => setSettings(false)}>{t('house.done')}</Btn>}>
          <QuickSettings />
        </Modal>
      )}
      {modal === 'leave' && (
        <Modal
          title={t('bj.leaveTitle')}
          onClose={() => set({ modal: null })}
          actions={
            <>
              <Btn kind="ghost" onClick={() => set({ modal: null })}>
                {t('house.keepPlaying')}
              </Btn>
              {isHost && !midRound && (
                <Btn
                  kind="ghost"
                  onClick={() => {
                    set({ modal: null });
                    net.backToLobby();
                  }}
                >
                  {t('house.allBack')}
                </Btn>
              )}
              <Btn kind="red" onClick={() => session.leave(session.exitTarget())}>
                {t('house.leave')}
              </Btn>
            </>
          }
        >
          <p className="muted">
            {midRound ? t('bj.leaveMid', { n: formatChips(staked) }) : t(mode === 'online' && !room?.solo ? 'house.leaveOnline' : 'house.leaveSaved')}
          </p>
        </Modal>
      )}
    </div>
  );
}
