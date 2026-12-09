// 行动面板：弃牌 / 过牌 / 跟注 / 下注·加注 / 全押。
// 按钮完全由引擎给出的合法动作（view.legal）生成；客户端只发送动作，是否合法由服务器 / 本地主机决定。
import { useEffect, useMemo, useRef, useState } from 'react';
import type { TableView } from '../../../core/game/view';
import type { ActionType } from '../../../core/table/types';
import { session } from '../../../net/session';
import { useGame } from '../../../store/gameStore';
import { sound } from '../../../audio/sound';
import { formatChips } from '../../../utils/format';
import { raisePresets, raiseStep, snapRaise, speciesEmoji } from './model';
import { TimerBar } from './bits';
import { turnClock, useServerNow } from './clock';
import { haptic } from '../../../display/haptics';
import { ConnLockNote, useConnLost } from './ConnBanner';
import { useLanguage, useT } from '../../../i18n';
import { actionName } from '../../common/gameText';
import { seatName } from '../../../i18n/names';

const ACTION_TYPES: readonly ActionType[] = ['fold', 'check', 'call', 'raise', 'allin'];
const isActionType = (x: unknown): x is ActionType => ACTION_TYPES.includes(x as ActionType);

function Waiting({ view }: { view: TableView }) {
  const me = view.players.find((p) => p.id === view.viewerId);
  const cur = view.players.find((p) => p.id === view.currentPlayerId);
  const now = useServerNow(!!cur);
  const clock = cur ? turnClock(view, now) : null;
  const t = useT();
  const lang = useLanguage();
  let text = t('table.wait.next');
  if (me?.busted) text = t('table.wait.busted');
  else if (cur) text = t('table.wait.turn', { name: seatName(cur, lang) });
  else if (view.phase === 'showdown') text = t('table.wait.showdown');
  else if (view.phase !== 'complete' && view.phase !== 'idle') text = t('table.wait.dealing');
  const sub = me && !me.busted && me.folded && view.phase !== 'complete' ? t('table.wait.folded') : null;
  return (
    <div className="gdock-wait" role="status" aria-live="polite">
      <div className="wait-line">
        {cur && <span className="wait-emoji">{speciesEmoji(cur)}</span>}
        <span>{text}</span>
        {cur && <span className="wait-dots" aria-hidden />}
      </div>
      {cur && clock && view.turnDeadline && <TimerBar clock={clock} deadline={view.turnDeadline} />}
      {sub && <div className="wait-sub">{sub}</div>}
    </div>
  );
}

export function ActionDock({ view }: { view: TableView }) {
  const legal = view.legal;
  const me = view.players.find((p) => p.id === view.viewerId);
  const netPending = useGame((s) => s.pendingAction);
  const [raiseOpen, setRaiseOpen] = useState(false);
  const [amount, setAmount] = useState(0);
  const [draft, setDraft] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<ActionType | null>(null);
  // ref 立即生效：同一瞬间的连续点击 / 连按键盘只会发出一次动作
  const lock = useRef(false);
  const t = useT();
  // 语言改变时重新计算快捷金额的文字
  const lang = useLanguage();
  const turnKey = `${view.handNumber}:${view.currentPlayerId}:${legal?.minRaiseTo}:${legal?.callAmount}`;

  // 轮次变化（服务器已处理动作）：解除锁定，重置加注面板
  useEffect(() => {
    lock.current = false;
    setSubmitted(null);
    setRaiseOpen(false);
    setDraft(null);
    if (legal) setAmount(legal.minRaiseTo);
  }, [turnKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // 动作被拒绝（例如本地对局里出错）时状态不会变化：稍后自动解锁，避免按钮永久不可用
  useEffect(() => {
    if (!submitted) return;
    const timer = setTimeout(() => {
      lock.current = false;
      setSubmitted(null);
    }, 2500);
    return () => clearTimeout(timer);
  }, [submitted]);

  const step = raiseStep(view.bigBlind);
  const presets = useMemo(() => (legal ? raisePresets(view, legal) : []), [legal, view.phase, view.currentBet, view.bigBlind, view.potTotal, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  // 在线断线超过 1.5 秒：按钮暂时停用（断线时点的操作会排队到重新连上才送出，可能已经超时）
  const offline = useConnLost();
  const busy = !!submitted || !!netPending || offline;

  const act = (type: ActionType, amt?: number) => {
    if (!legal || lock.current || netPending || offline) return;
    lock.current = true;
    setSubmitted(type);
    sound.play('button');
    // 手机触感反馈（支持时；可在设置中关闭）
    haptic(type === 'allin' ? 'impact' : 'action');
    session.action({ type, amount: amt });
  };
  const confirmRaise = () => {
    if (!legal) return;
    const v = snapRaise(draft !== null ? Number(draft) : amount, legal, step);
    if (v >= legal.maxRaiseTo) act('allin');
    else act('raise', v);
  };
  const nudge = (dir: 1 | -1) => {
    if (!legal) return;
    setDraft(null);
    setAmount((a) => snapRaise(a + dir * step, legal, step));
  };

  // 键盘：F 弃牌 / C 过牌或跟注 / R 打开加注或确认 / A 全押 / ↑↓ 调整金额 / Enter 确认 / Esc 关闭
  useEffect(() => {
    if (!legal) return;
    const onKey = (e: KeyboardEvent) => {
      // 任何对话框打开时（离开确认、规则、设置、教程…）快捷键都不生效，避免看规则时按到 C 就跟注
      if (e.ctrlKey || e.metaKey || e.altKey || useGame.getState().modal || document.querySelector('.modal-backdrop')) return;
      const tag = (e.target as HTMLElement)?.tagName;
      const inAmount = (e.target as HTMLElement)?.dataset?.raiseInput === '1';
      if ((tag === 'INPUT' || tag === 'TEXTAREA') && !inAmount) return;
      const key = e.key.toLowerCase();
      // 一直按住字母键：轮到自己的瞬间不能被当成“按了一次”而自动弃牌 / 跟注 / 全押（方向键连续调整金额仍然有效）
      if (e.repeat && !key.startsWith('arrow')) return;
      // 焦点在“关闭加注面板”“弃牌”等按钮上按 Enter：执行那个按钮，而不是确认加注
      const btn = (e.target as HTMLElement)?.closest?.('button');
      if (key === 'enter' && btn && !btn.closest('.raise-presets, .raise-slider')) return;
      if (inAmount && key !== 'enter' && key !== 'escape') return;
      if (key === 'f') act('fold');
      else if (key === 'c') act(legal.canCheck ? 'check' : 'call');
      else if (key === 'r' && legal.canRaise) raiseOpen ? confirmRaise() : setRaiseOpen(true);
      else if (key === 'a' && legal.canAllIn) act('allin');
      else if (key === 'enter' && raiseOpen) confirmRaise();
      else if (key === 'escape' && raiseOpen) setRaiseOpen(false);
      else if ((key === 'arrowup' || key === 'arrowright') && raiseOpen) nudge(1);
      else if ((key === 'arrowdown' || key === 'arrowleft') && raiseOpen) nudge(-1);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!me || view.gameOver) return null;
  if (!legal) return <Waiting view={view} />;

  const pendingType = submitted ?? (netPending?.type as ActionType | undefined);
  // 这一轮还没有人下注：按钮是“下注”，否则是“加注”。判断只看引擎的 currentBet，不看显示文字
  const isBet = view.currentBet === 0;
  const word = t(isBet ? 'game.act.bet' : 'game.act.raise');
  const shown = draft !== null ? draft : String(amount);
  const isAllInAmount = amount >= legal.maxRaiseTo;
  const callAllIn = legal.callAmount >= me.chips;

  return (
    <section className={`gdock-act ${busy ? 'busy' : ''}${offline ? ' offline' : ''}`} aria-label={t('table.act.label')} aria-disabled={offline || undefined}>
      {offline && <ConnLockNote />}
      {raiseOpen && legal.canRaise && (
        <div className="raise-panel" role="group" aria-label={t(isBet ? 'table.act.betAmount' : 'table.act.raiseAmount')}>
          <div className="raise-head">
            <span className="raise-title">{t(isBet ? 'table.act.betAmount' : 'table.act.raiseTo')}</span>
            <label className="raise-amount">
              <span className="chip-ico" aria-hidden />
              <input
                data-raise-input="1"
                type="number"
                inputMode="numeric"
                min={legal.minRaiseTo}
                max={legal.maxRaiseTo}
                step={step}
                value={shown}
                aria-label={t('table.act.amount')}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={() => {
                  if (draft === null) return;
                  setAmount(snapRaise(Number(draft), legal, step));
                  setDraft(null);
                }}
              />
            </label>
            <button type="button" className="raise-close" aria-label={t('table.act.closeRaise')} onClick={() => setRaiseOpen(false)}>
              ✕
            </button>
          </div>
          <div className="raise-presets">
            {presets.map((p) => (
              <button
                key={p.label}
                type="button"
                className={`${amount === p.to && draft === null ? 'on' : ''} ${p.allIn ? 'allin' : ''}`}
                onClick={() => {
                  setDraft(null);
                  setAmount(p.to);
                  sound.play('chip');
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="raise-slider">
            <button type="button" aria-label={t('table.act.less')} onClick={() => nudge(-1)} disabled={amount <= legal.minRaiseTo}>
              −
            </button>
            <input
              type="range"
              min={legal.minRaiseTo}
              max={legal.maxRaiseTo}
              step={1}
              value={amount}
              aria-label={t('table.act.slider')}
              style={{ ['--fill' as string]: `${((amount - legal.minRaiseTo) / Math.max(1, legal.maxRaiseTo - legal.minRaiseTo)) * 100}%` }}
              onChange={(e) => {
                setDraft(null);
                setAmount(snapRaise(Number(e.target.value), legal, step));
              }}
            />
            <button type="button" aria-label={t('table.act.more')} onClick={() => nudge(1)} disabled={amount >= legal.maxRaiseTo}>
              +
            </button>
          </div>
          <div className="raise-range">
            <span>{t('table.act.min', { n: formatChips(legal.minRaiseTo) })}</span>
            <span>{t('table.act.max', { n: formatChips(legal.maxRaiseTo) })}</span>
          </div>
        </div>
      )}
      <div className="act-row">
        <button type="button" className="act act-fold" disabled={busy} onClick={() => act('fold')}>
          <span className="act-label">{pendingType === 'fold' ? t('table.act.submitting') : actionName('fold', lang)}</span>
          <kbd>F</kbd>
        </button>
        {legal.canCheck ? (
          <button type="button" className="act act-check" disabled={busy} onClick={() => act('check')}>
            <span className="act-label">{pendingType === 'check' ? t('table.act.submitting') : actionName('check', lang)}</span>
            <kbd>C</kbd>
          </button>
        ) : (
          <button type="button" className="act act-call" disabled={busy || !legal.canCall} onClick={() => act('call')}>
            <span className="act-label">{pendingType === 'call' ? t('table.act.submitting') : callAllIn ? t('table.act.callAllIn') : actionName('call', lang)}</span>
            <em>{formatChips(legal.callAmount)}</em>
            <kbd>C</kbd>
          </button>
        )}
        {legal.canRaise && (
          <button
            type="button"
            className={`act act-raise ${raiseOpen ? 'confirm' : ''}`}
            disabled={busy}
            aria-expanded={raiseOpen}
            onClick={() => (raiseOpen ? confirmRaise() : setRaiseOpen(true))}
          >
            <span className="act-label">{pendingType === 'raise' ? t('table.act.submitting') : raiseOpen ? t(isAllInAmount ? 'table.act.confirmAllIn' : isBet ? 'table.act.confirmBet' : 'table.act.confirmRaise') : word}</span>
            {raiseOpen && <em>{formatChips(snapRaise(draft !== null ? Number(draft) : amount, legal, step))}</em>}
            <kbd>R</kbd>
          </button>
        )}
        {legal.canAllIn && (
          <button type="button" className="act act-allin" disabled={busy} onClick={() => act('allin')}>
            <span className="act-label">{pendingType === 'allin' ? t('table.act.submitting') : actionName('allin', lang)}</span>
            <em>{formatChips(legal.allInAmount)}</em>
            <kbd>A</kbd>
          </button>
        )}
      </div>
      {netPending && <div className="act-note">{t('table.act.sent', { action: isActionType(netPending.type) ? actionName(netPending.type, lang) : t('table.act.fallback') })}</div>}
    </section>
  );
}
