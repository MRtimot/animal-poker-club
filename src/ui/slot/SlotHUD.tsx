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
  return (
    <header className="gbar">
      <div className="gbar-left">
        <button type="button" className="gbar-btn" aria-label="离开机器，回到老虎机大厅" title="回到老虎机大厅" onClick={() => set({ modal: 'leave' })}>
          <span aria-hidden>←</span>
        </button>
        <div className="gbar-brand">
          <span className="gbar-mark" aria-hidden>
            🐾
          </span>
          <span className="gbar-name">动物扑克俱乐部</span>
        </div>
      </div>
      <div className="gbar-center">
        <div className="gbar-meta">
          <span className="gbar-game">{m.en}</span>
          <span className="gbar-item">
            <small>{m.name}</small>
            <b>#{Math.max(1, view.round)}</b>
          </span>
        </div>
      </div>
      <div className="slot-tools">
        <button type="button" className="gbar-btn" aria-label="赔付表与规则" title="赔付表与规则（I）" onClick={onInfo}>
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
  if (!bubble || bubble.until < performance.now()) return null;
  return (
    <div className="slot-hostline" role="status" aria-live="polite">
      <b>{view.host.profile.name}</b>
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
  if (!show) return null;
  const big = c.tier === 'big' || c.tier === 'mega' || c.tier === 'epic';
  const amount = countedAmount(c);
  const fading = c.phase === 'complete';
  return (
    <div className={`slot-win ${c.tier}${fading ? ' done' : ''}`} role="status" aria-live="polite" aria-label={`${WIN_TIER_NAME[c.tier].zh}：赢得 ${formatChips(c.payout)} 虚拟金币`} onClick={() => skipSlotCine()}>
      {big && (
        <div className="slot-win-title">
          <b>{WIN_TIER_NAME[c.tier].en}</b>
          <small>{WIN_TIER_NAME[c.tier].zh}</small>
        </div>
      )}
      <div className="slot-win-amount">
        <span>+{formatChips(amount)}</span>
        <small>虚拟金币 · {c.bet > 0 ? `${(c.payout / c.bet).toFixed(c.payout % c.bet ? 1 : 0)}×` : ''}</small>
      </div>
      {big && c.phase === 'presenting' && <div className="slot-win-skip">点击或按空格跳过</div>}
    </div>
  );
}

function Refill({ view }: { view: SlotView }) {
  const pending = useGame((s) => s.pendingAction);
  const copy = refillCopy(view);
  const m = machineById(view.machineId);
  return (
    <section className="slot-refill" role="alert">
      <div className="slot-refill-title">虚拟金币不够最低下注（{m.bets[0]}）</div>
      {copy.note && <p className="slot-refill-note">{copy.note}</p>}
      <div className="slot-row">
        <button type="button" className="slot-btn ghost" onClick={() => (sound.play('button'), session.leave('slots'))}>
          换一台机器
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
      if (tooBig && view.balance >= m.bets[0]) useGame.getState().toast('虚拟金币不够这一注，已经换成买得起的下注', 'error');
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
  const label = act === 'stop' ? (view.spin?.quick ? '停止中…' : '停') : act === 'skip' ? '跳过' : '转动';
  return (
    <div className="slot-controls">
      <div className="slot-meter">
        <small>虚拟金币</small>
        <b aria-label={`余额 ${formatChips(view.balance)} 虚拟金币`}>{cineBalance ? formatChips(shownBalance) : <AnimatedChips value={view.balance} />}</b>
      </div>
      <div className="slot-meter win">
        <small>{view.phase === 'spinning' ? '下注中' : '上一转'}</small>
        <b>{view.phase === 'spinning' ? formatChips(view.inPlay) : lastWin !== null ? (lastWin > 0 ? `+${formatChips(lastWin)}` : '—') : '—'}</b>
      </div>
      <div className="slot-bet" role="group" aria-label="下注（虚拟金币）">
        <button type="button" className="slot-step" aria-label="减少下注" disabled={spinning || bet === m.bets[0]} onClick={() => step(-1)}>
          −
        </button>
        <div className="slot-bet-value">
          <small>下注</small>
          <b>{formatChips(bet)}</b>
        </div>
        <button type="button" className="slot-step" aria-label="增加下注" disabled={spinning || bet === m.bets[m.bets.length - 1] || (m.bets[m.bets.indexOf(bet) + 1] ?? Infinity) > view.balance} onClick={() => step(1)}>
          +
        </button>
      </div>
      <button
        type="button"
        className={`slot-spin ${act}${act === 'spin' && !canSpin ? ' off' : ''}`}
        aria-label={act === 'stop' ? '快速停止（结果已经确定，只是更快停下）' : act === 'skip' ? '跳过中奖演出' : `转动，下注 ${bet} 虚拟金币`}
        aria-disabled={act === 'spin' && !canSpin}
        onClick={primary}
      >
        <span className="slot-spin-ring" aria-hidden />
        <b>{label}</b>
        <small>{act === 'spin' ? 'SPIN' : act === 'stop' ? 'STOP' : 'SKIP'}</small>
      </button>
      <div className="slot-status" role="status" aria-live="polite">
        {spinning ? 'SPINNING…' : pending ? '处理中…' : ''}
      </div>
    </div>
  );
}

export function SlotHUD({ view }: { view: SlotView }) {
  const modal = useGame((s) => s.modal);
  const set = useGame((s) => s.set);
  const [info, setInfo] = useState(false);
  const [settings, setSettings] = useState(false);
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
        <Modal title="⚙️ 设置" onClose={() => setSettings(false)} actions={<Btn onClick={() => setSettings(false)}>完成</Btn>}>
          <QuickSettings />
        </Modal>
      )}
      {modal === 'leave' && (
        <Modal
          title={`确定要离开${m.name}吗？`}
          onClose={() => set({ modal: null })}
          actions={
            <>
              <Btn kind="ghost" onClick={() => set({ modal: null })}>
                继续
              </Btn>
              <Btn kind="ghost" onClick={() => session.leave('home')}>
                返回首页
              </Btn>
              <Btn kind="red" onClick={() => session.leave('slots')}>
                回到老虎机大厅
              </Btn>
            </>
          }
        >
          <p className="muted">{view.phase === 'spinning' ? `这一转已经开始：结果在转动开始时就确定了，你的 ${formatChips(view.inPlay)} 下注会照常按结果结算。` : '你的虚拟金币、经验和统计都已经保存。'}</p>
        </Modal>
      )}
    </div>
  );
}
