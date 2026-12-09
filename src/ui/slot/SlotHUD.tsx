// 老虎机界面：顶栏、机器的动物的字幕条、余额 / 中奖 / 下注 / 转动按钮、中奖演出（BIG / MEGA / EPIC 与数字）、
// 赔付表、补给、离开确认。所有数字来自视图（引擎 / 服务器）；转动、快速停止、补给都只发命令，不在这里判断结果。
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useMachineLook } from '../../animation/slot/useMachineLook';
import { machineById } from '../../core/slot/machines';
import { SLOT_HOST_ID, WIN_TIER_NAME, type SlotView } from '../../core/slot/types';
import { countedAmount, useSlotCine } from '../../animation/slot/cineStore';
import { skipSlotCine, slotPrimaryAction } from '../../animation/slot/useSlotDirector';
import { useDefeat } from '../../animation/defeat/defeatStore';
import { session } from '../../net/session';
import { useGame } from '../../store/gameStore';
import { useFx } from '../../store/fxStore';
import { sound } from '../../audio/sound';
import { formatChips } from '../../utils/format';
import { AnimatedChips } from '../common/AnimatedNumber';
import { Btn, Modal } from '../common/ui';
import { refillCopy } from '../common/refill';
import { ConnBanner } from '../game/hud/ConnBanner';
import { DefeatOverlay } from '../game/hud/DefeatOverlay';
import { TableTools } from '../game/hud/GameTopBar';
import { QuickSettings } from '../settings/SettingsScreen';
import { hotkeyBlocked } from '../blackjack/hotkeys';
import { VirtualTag } from '../notice/GameNotice';
import { SlotPaytable } from './SlotPaytable';
import { useRewardHold } from '../common/rewardHold';
import '../game/hud/gameHud.css';
import './slot.css';
import { useLanguage, useT } from '../../i18n';
import { machineName, winTierName } from '../common/gameText';
import { dealerName } from '../../i18n/names';

/** 每台机器记住上一次的下注（只是界面方便；转动时由引擎重新校验） */
const lastBets = new Map<string, number>();

function useNow(on: boolean, ms = 50) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!on) return;
    const iv = window.setInterval(() => tick((x) => x + 1), ms);
    return () => window.clearInterval(iv);
  }, [on, ms]);
}

function TopBar({ view, onInfo, onSettings }: { view: SlotView; onInfo: () => void; onSettings: () => void }) {
  const set = useGame((s) => s.set);
  const m = machineById(view.machineId);
  const t = useT();
  const lang = useLanguage();
  return (
    <header className="gbar">
      <div className="gbar-left">
        <button type="button" className="gbar-btn" aria-label={t('slot.leaveLabel')} title={t('slot.leaveTitle')} onClick={() => set({ modal: 'leave' })}>
          <span aria-hidden>←</span>
        </button>
        <div className="gbar-brand">
          <span className="gbar-mark" aria-hidden>
            🐾
          </span>
          <span className="gbar-name">{t('brand.name')}</span>
        </div>
      </div>
      <div className="gbar-center">
        <div className="gbar-meta">
          <span className="gbar-game">{m.en}</span>
          <span className="gbar-item">
            {/* 英文界面：左边已经是机器的英文名，这里只写“第几转”（D4） */}
            <small>{lang === 'zh-CN' ? m.name : t('slot.round')}</small>
            <b>#{Math.max(1, view.round)}</b>
          </span>
        </div>
      </div>
      <div className="slot-tools">
        <button type="button" className="gbar-btn" aria-label={t('slot.infoLabel')} title={t('slot.infoTitle')} onClick={onInfo}>
          <span aria-hidden>ℹ️</span>
        </button>
        <TableTools onRules={onInfo} onSettings={onSettings} />
      </div>
    </header>
  );
}

/** 机器的动物说的话（手机竖屏时 3D 气泡可能在画面外，这里同时显示字幕） */
function HostLine({ view }: { view: SlotView }) {
  const bubble = useFx((s) => [...s.bubbles].reverse().find((b) => b.playerId === SLOT_HOST_ID && b.kind === 'dialogue'));
  useNow(!!bubble, 500);
  const lang = useLanguage();
  if (!bubble || bubble.until < performance.now()) return null;
  return (
    <div className="slot-hostline" role="status" aria-live="polite">
      <b>{dealerName(view.host.profile.name, view.host.profile.animal.species, lang)}</b>
      <span>{bubble.text}</span>
    </div>
  );
}

/** 中奖演出：BIG / MEGA / EPIC 的标题 + 从 0 数到真实派彩的数字（结束时恰好等于派彩） */
function WinBanner() {
  const c = useSlotCine();
  const show = (c.phase === 'presenting' || c.phase === 'complete') && c.payout > 0 && c.tier !== 'none';
  useNow(show && c.phase === 'presenting');
  // 转动与中奖演出期间，成就 / 升级 / 收藏提示先排队（转轮停下、派彩数完之后再显示）
  useRewardHold('slot-result', c.phase === 'spinning' || c.phase === 'tease' || c.phase === 'presenting');
  const t = useT();
  const lang = useLanguage();
  if (!show) return null;
  const big = c.tier === 'big' || c.tier === 'mega' || c.tier === 'epic';
  const amount = countedAmount(c);
  const fading = c.phase === 'complete';
  return (
    <div className={`slot-win ${c.tier}${fading ? ' done' : ''}`} role="status" aria-live="polite" aria-label={t('slot.winLabel', { tier: winTierName(c.tier, lang), n: formatChips(c.payout) })} onClick={() => skipSlotCine()}>
      {big && (
        <div className="slot-win-title">
          <b>{WIN_TIER_NAME[c.tier].en}</b>
          {/* 英文界面：上面的英文大标题已经说明，不重复（D4） */}
          {lang === 'zh-CN' && <small>{winTierName(c.tier, lang)}</small>}
        </div>
      )}
      <div className="slot-win-amount">
        <span>+{formatChips(amount)}</span>
        <small>{t('slot.winSub', { x: c.bet > 0 ? `${(c.payout / c.bet).toFixed(c.payout % c.bet ? 1 : 0)}×` : '' })}</small>
      </div>
      {big && c.phase === 'presenting' && <div className="slot-win-skip">{t('slot.skipHint')}</div>}
    </div>
  );
}

function Refill({ view }: { view: SlotView }) {
  const pending = useGame((s) => s.pendingAction);
  const t = useT();
  const lang = useLanguage();
  const copy = refillCopy(view, lang);
  const m = machineById(view.machineId);
  return (
    <section className="slot-refill" role="alert">
      <div className="slot-refill-title">{t('slot.refillTitle', { n: m.bets[0] })}</div>
      {copy.note && <p className="slot-refill-note">{copy.note}</p>}
      <div className="slot-row">
        <button type="button" className="slot-btn ghost" onClick={() => (sound.play('button'), session.leave('slots'))}>
          {t('slot.otherMachine')}
        </button>
        <button type="button" className="slot-btn primary" disabled={!copy.canRefill || !!pending} onClick={() => (sound.play('button'), session.slot({ type: 'rebuy' }))}>
          {copy.button}
        </button>
      </div>
    </section>
  );
}

function Controls({ view }: { view: SlotView }) {
  const m = machineById(view.machineId);
  const pending = useGame((s) => s.pendingAction);
  const phase = useSlotCine((s) => s.phase);
  const cineBalance = useSlotCine((s) => (s.phase === 'presenting' && s.spinId === view.spin?.spinId ? s : null));
  const defeat = useDefeat((s) => !!s.seq);
  const t = useT();
  const [bet, setBet] = useState(() => {
    const remembered = lastBets.get(view.machineId) ?? view.lastBet;
    return m.bets.includes(remembered) ? remembered : m.bets[0];
  });
  useNow(!!cineBalance);
  // 同一瞬间的连续点击 / 按键只发一次（ref 立即生效；服务器 / 本地引擎也会拒绝重复与过期的请求）
  const lock = useRef(0);
  const spinning = view.phase === 'spinning' || phase === 'spinning' || phase === 'tease';
  const busy = !!pending || defeat;
  const maxAffordable = [...m.bets].reverse().find((b) => b <= view.balance) ?? null;
  const tooBig = bet > view.balance;
  const canSpin = view.phase === 'ready' && !busy && !tooBig && view.balance >= m.bets[0];

  useEffect(() => {
    lastBets.set(view.machineId, bet);
  }, [bet, view.machineId]);
  // 余额变少（例如在别处花掉了）：自动降到买得起的那一档
  useEffect(() => {
    if (tooBig && maxAffordable !== null && view.phase === 'ready') setBet(maxAffordable);
  }, [tooBig, maxAffordable, view.phase]);

  const step = (d: number) => {
    if (spinning) return;
    const i = m.bets.indexOf(bet);
    const next = m.bets[Math.max(0, Math.min(m.bets.length - 1, i + d))];
    if (next !== bet) {
      sound.play('chip');
      setBet(next);
    }
  };

  const primary = () => {
    const now = performance.now();
    if (now - lock.current < 220) return;
    lock.current = now;
    const act = slotPrimaryAction();
    if (act === 'stop') {
      if (view.phase === 'spinning' && view.spin && !view.spin.quick) session.slot({ type: 'stop' });
      return;
    }
    if (act === 'skip') {
      skipSlotCine();
      return;
    }
    if (!canSpin) {
      if (tooBig && view.balance >= m.bets[0]) useGame.getState().toast(t('slot.tooBig'), 'error');
      return;
    }
    sound.play('button');
    session.slot({ type: 'spin', bet });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (hotkeyBlocked(e)) return;
      const k = e.key;
      if (k === ' ' || k === 'Enter') {
        // 焦点在别的按钮上时让按钮自己处理
        if (k === 'Enter' && (e.target as HTMLElement)?.closest?.('button')) return;
        e.preventDefault();
        primary();
      } else if (k === 'ArrowUp' || k === '+' || k === '=') {
        e.preventDefault();
        step(1);
      } else if (k === 'ArrowDown' || k === '-' || k === '_') {
        e.preventDefault();
        step(-1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // 中奖演出中：余额跟着数字一起往上数（最后恰好是视图里的真实余额）
  const shownBalance = cineBalance ? view.balance - cineBalance.payout + countedAmount(cineBalance) : view.balance;
  // 上一转的派彩：中奖演出中跟着数字一起数（最后恰好是真实派彩）
  const lastWin = view.outcome && view.phase !== 'spinning' ? (cineBalance ? countedAmount(cineBalance) : view.outcome.payout) : null;
  const act = spinning ? 'stop' : phase === 'presenting' || phase === 'revealed' ? 'skip' : 'spin';
  const label = t(act === 'stop' ? (view.spin?.quick ? 'slot.stopping' : 'slot.stop') : act === 'skip' ? 'slot.skip' : 'slot.spin');
  // 英文界面不再重复一行英文小字（D4）
  const en = useLanguage() === 'en';
  return (
    <div className="slot-controls">
      <div className="slot-meter">
        <small>{t('slot.coins')}</small>
        <b aria-label={t('slot.balance', { n: formatChips(view.balance) })}>{cineBalance ? formatChips(shownBalance) : <AnimatedChips value={view.balance} />}</b>
      </div>
      <div className="slot-meter win">
        <small>{t(view.phase === 'spinning' ? 'slot.inPlay' : 'slot.lastSpin')}</small>
        <b>{view.phase === 'spinning' ? formatChips(view.inPlay) : lastWin !== null ? (lastWin > 0 ? `+${formatChips(lastWin)}` : '—') : '—'}</b>
      </div>
      <div className="slot-bet" role="group" aria-label={t('slot.betGroup')}>
        <button type="button" className="slot-step" aria-label={t('slot.betLess')} disabled={spinning || bet === m.bets[0]} onClick={() => step(-1)}>
          −
        </button>
        <div className="slot-bet-value">
          <small>{t('slot.bet')}</small>
          <b>{formatChips(bet)}</b>
        </div>
        <button type="button" className="slot-step" aria-label={t('slot.betMore')} disabled={spinning || bet === m.bets[m.bets.length - 1] || (m.bets[m.bets.indexOf(bet) + 1] ?? Infinity) > view.balance} onClick={() => step(1)}>
          +
        </button>
      </div>
      <button
        type="button"
        className={`slot-spin ${act}${act === 'spin' && !canSpin ? ' off' : ''}`}
        aria-label={act === 'stop' ? t('slot.stopLabel') : act === 'skip' ? t('slot.skipLabel') : t('slot.spinLabel', { n: bet })}
        aria-disabled={act === 'spin' && !canSpin}
        onClick={primary}
      >
        <span className="slot-spin-ring" aria-hidden />
        <b>{label}</b>
        {!en && <small>{act === 'spin' ? 'SPIN' : act === 'stop' ? 'STOP' : 'SKIP'}</small>}
      </button>
      <div className="slot-status" role="status" aria-live="polite">
        {spinning ? 'SPINNING…' : pending ? t('slot.processing') : ''}
      </div>
    </div>
  );
}

export function SlotHUD({ view }: { view: SlotView }) {
  const modal = useGame((s) => s.modal);
  const set = useGame((s) => s.set);
  const [info, setInfo] = useState(false);
  const [settings, setSettings] = useState(false);
  const t = useT();
  const lang = useLanguage();
  const look = useMachineLook(view.machineId);
  const m = machineById(view.machineId);
  const broke = view.phase === 'ready' && view.balance < m.bets[0];

  useEffect(() => {
    document.body.classList.add('in-game', 'in-slot');
    return () => document.body.classList.remove('in-game', 'in-slot');
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (hotkeyBlocked(e)) return;
      if (e.key.toLowerCase() === 'i') {
        e.preventDefault();
        setInfo(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const style = { '--sl-a': look.theme.ui[0], '--sl-b': look.theme.ui[1], '--sl-c': look.theme.ui[2], '--sl-glow': look.theme.glow } as CSSProperties;
  return (
    <div className={`screen passthrough game-hud slot-hud m-${view.machineId}`} style={style}>
      <TopBar view={view} onInfo={() => setInfo(true)} onSettings={() => setSettings(true)} />
      <ConnBanner />
      <HostLine view={view} />
      <WinBanner />
      <div className="gdock slot-dock">
        {broke ? <Refill view={view} /> : <Controls key={view.machineId} view={view} />}
        <VirtualTag compact className="slot-vtag" />
      </div>
      {/* 失败演出（所有模式共用）：输光 = 完整处决；一转输掉一半以上 = 简短版 */}
      <DefeatOverlay />
      {info && <SlotPaytable machineId={view.machineId} onClose={() => setInfo(false)} />}
      {settings && (
        <Modal title={t('house.settings')} onClose={() => setSettings(false)} actions={<Btn onClick={() => setSettings(false)}>{t('house.done')}</Btn>}>
          <QuickSettings />
        </Modal>
      )}
      {modal === 'leave' && (
        <Modal
          title={t('slot.leaveConfirm', { name: machineName(m, lang) })}
          onClose={() => set({ modal: null })}
          actions={
            <>
              <Btn kind="ghost" onClick={() => set({ modal: null })}>
                {t('slot.stay')}
              </Btn>
              <Btn kind="ghost" onClick={() => session.leave('home')}>
                {t('slot.backHome')}
              </Btn>
              <Btn kind="red" onClick={() => session.leave('slots')}>
                {t('slot.backToSlots')}
              </Btn>
            </>
          }
        >
          <p className="muted">{view.phase === 'spinning' ? t('slot.leaveMid', { n: formatChips(view.inPlay) }) : t('slot.leaveSaved')}</p>
        </Modal>
      )}
    </div>
  );
}
