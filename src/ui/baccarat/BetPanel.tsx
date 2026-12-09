// 下注面板：选一个区（闲 / 和 / 庄）→ 点筹码加注 → 确认（每局一次，确认后不能修改）。赔率与抽水直接显示。
// 这里只是草稿与提示，真正的校验由引擎 / 服务器完成。
import { useEffect, useRef, useState } from 'react';
import { NO_BETS, bacBetError, betTotal, type BacBets, type BacSpot } from '../../core/baccarat/rules';
import type { BaccaratView } from '../../core/baccarat/types';
import { DENOMS } from '../../three/chips/Chips';
import { session } from '../../net/session';
import { useGame } from '../../store/gameStore';
import { ConnLockNote, useConnLost } from '../game/hud/ConnBanner';
import { sound } from '../../audio/sound';
import { haptic } from '../../display/haptics';
import { formatChips } from '../../utils/format';
import { turnClock, useServerNow } from '../game/hud/clock';
import { TimerBar } from '../game/hud/bits';
import { hotkeyBlocked, noMouseFocus } from '../blackjack/hotkeys';
import { refillCopy } from '../common/refill';
import { addToSpot, bacTableChips, rebetBets, underMin } from './bet';
import { useLanguage, useT } from '../../i18n';
import { bacSpotName, betErrorText } from '../common/gameText';

const chipColor = (v: number) => DENOMS.find((d) => d.value === v)?.color ?? '#555';
// 庄的赔率说明按语言取（bac.commission）
const SPOTS: { id: BacSpot; en: string; pays: string | null; key: string }[] = [
  { id: 'player', en: 'PLAYER', pays: '1:1', key: 'P' },
  { id: 'tie', en: 'TIE', pays: '8:1', key: 'T' },
  { id: 'banker', en: 'BANKER', pays: null, key: 'B' },
];

/** 同一次打开页面里记住上一局的下注（离开牌桌后清空） */
let lastBets: BacBets | null = null;
export function forgetLastBacBets() {
  lastBets = null;
}

export function BacBetPanel({ view }: { view: BaccaratView }) {
  const me = view.players.find((p) => p.id === view.viewerId);
  const pending = useGame((s) => s.pendingAction);
  const balance = me?.balance ?? 0;
  const { rules } = view;
  // 每局从空白开始（不自动带入上一局，免得加筹码时不知不觉越押越多）；要沿用上一局就按「重复」/ R
  const [draft, setDraft] = useState<BacBets>(() => ({ ...NO_BETS }));
  const [spot, setSpot] = useState<BacSpot>(() => (lastBets && lastBets.banker > lastBets.player ? 'banker' : 'player'));
  const [sent, setSent] = useState(false);
  const lock = useRef(false);
  const t = useT();
  const lang = useLanguage();

  // 引擎 / 服务器已经接受（余额或下注变化）：解除锁定
  useEffect(() => {
    lock.current = false;
    setSent(false);
  }, [balance, me?.placed, me?.skipped]);
  useEffect(() => {
    if (!sent) return;
    const timer = setTimeout(() => {
      lock.current = false;
      setSent(false);
    }, 2500);
    return () => clearTimeout(timer);
  }, [sent]);

  const now = useServerNow(view.turnDeadline !== null);
  const clock = view.turnDeadline ? turnClock(view, now) : null;
  const total = betTotal(draft);
  const low = underMin(draft, rules);
  // err 只用来判断能不能下注；显示的文字按语言另外取（规则模块不变）
  const err = total > 0 ? (low.length ? 'low' : bacBetError(draft, balance, rules)) : null;
  const errText = !err ? null : low.length ? t('bac.spotMinList', { n: rules.minBet, spots: low.map((s) => bacSpotName(s, lang)).join(lang === 'zh-CN' ? '、' : ', ') }) : betErrorText(err, lang);
  // 在线断线超过 1.5 秒：确认 / 不下注 / 补充筹码暂时停用（筹码可以照常摆好，连上后再确认）
  const offline = useConnLost();
  const ready = total > 0 && !err && !sent && !pending && !offline;
  const broke = !!me && !me.placed && balance < rules.minBet;
  const chips = bacTableChips(rules);

  const confirm = () => {
    if (!ready || lock.current || !me || me.placed) return;
    lock.current = true;
    setSent(true);
    lastBets = { ...draft };
    sound.play('button');
    haptic('action');
    session.baccarat({ type: 'bet', bets: draft });
  };
  const add = (chip: number) => {
    if (sent) return;
    sound.play('chip');
    haptic('tap');
    setDraft((d) => addToSpot(d, spot, chip, balance, rules));
  };
  const once = (cmd: 'skip' | 'rebuy') => {
    if (lock.current || pending || offline) return;
    lock.current = true;
    setSent(true);
    sound.play('button');
    session.baccarat({ type: cmd });
  };
  const rebet = () => {
    const r = rebetBets(lastBets, balance, rules);
    if (betTotal(r) > 0) setDraft(r);
  };

  // 键盘：P / T / B 选区，1~5 加筹码，R 重复上一局，Backspace 清空，Enter 确认
  useEffect(() => {
    if (!me || me.placed || broke) return;
    const onKey = (e: KeyboardEvent) => {
      if (hotkeyBlocked(e)) return;
      const k = e.key.toLowerCase();
      const i = Number(e.key) - 1;
      const pick = SPOTS.find((s) => s.key.toLowerCase() === k);
      if (pick) setSpot(pick.id);
      else if (chips[i] !== undefined) add(chips[i]);
      else if (k === 'r') rebet();
      else if (e.key === 'Backspace') setDraft({ ...NO_BETS });
      else if (e.key === 'Enter' && !(e.target as HTMLElement)?.closest?.('button')) confirm();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!me) return null;
  const refill = refillCopy(view, lang);
  if (broke)
    return (
      <section className="bac-panel bac-bet" aria-label={t('house.refillTitle')}>
        <div className="bac-panel-title">{t(view.economy === 'profile' ? 'house.lowCoins' : 'house.outOfChips')}</div>
        <p className="bac-hint">
          {t('bac.spotBelowMin', { min: formatChips(rules.minBet), have: formatChips(balance) })}
          {t('house.freeRefill')}
          {refill.note}
        </p>
        <button type="button" className="bac-btn primary" disabled={!refill.canRefill || sent || !!pending || offline} onClick={() => once('rebuy')}>
          {refill.button}
        </button>
      </section>
    );
  if (me.placed || me.skipped)
    return (
      <section className="bac-panel bac-wait" role="status" aria-live="polite">
        <div className="bac-panel-title">{t(me.placed ? 'bac.placed' : 'house.noBet')}</div>
        <p className="bac-hint">{t(view.players.some((p) => !p.isAI && p.id !== me.id && p.connected && !p.placed && !p.skipped) ? 'house.waitOthers' : 'bac.closingSoon')}</p>
        {clock && view.turnDeadline && <TimerBar clock={clock} deadline={view.turnDeadline} />}
      </section>
    );
  return (
    <section className={`bac-panel bac-bet${offline ? ' offline' : ''}`} aria-label={t('house.betLabel')}>
      {offline && <ConnLockNote />}
      <div className="bac-spots" role="radiogroup" aria-label={t('bac.spots')}>
        {SPOTS.map((s) => (
          <button key={s.id} type="button" {...noMouseFocus} role="radio" aria-checked={spot === s.id} className={`bac-spot ${s.id}${spot === s.id ? ' on' : ''}`} onClick={() => (sound.play('button'), setSpot(s.id))}>
            <span className="bac-spot-zh">{bacSpotName(s.id, lang)}</span>
            <span className="bac-spot-en">
              {/* 英文界面：上面已经是英文区名，这里只留赔率（D4） */}
              {lang === 'zh-CN' && <>{s.en} </>}
              <em>{s.pays ?? t('bac.commission')}</em>
            </span>
            <span className="bac-spot-amt">{draft[s.id] > 0 ? formatChips(draft[s.id]) : '—'}</span>
            <kbd>{s.key}</kbd>
          </button>
        ))}
      </div>
      <div className="bac-chips" role="group" aria-label={t('bac.addTo', { spot: bacSpotName(spot, lang) })}>
        {chips.map((c, i) => (
          <button key={c} type="button" {...noMouseFocus} className="bac-chip" style={{ ['--chip' as string]: chipColor(c) }} disabled={sent || addToSpot(draft, spot, c, balance, rules) === draft} onClick={() => add(c)} aria-label={t('bac.addToN', { spot: bacSpotName(spot, lang), n: c })}>
            <b>{c >= 1000 ? `${c / 1000}K` : c}</b>
            <kbd>{i + 1}</kbd>
          </button>
        ))}
        <button type="button" {...noMouseFocus} className="bac-mini" disabled={total === 0 || sent} onClick={() => setDraft({ ...NO_BETS })}>
          {t('house.clear')}
        </button>
        <button type="button" {...noMouseFocus} className="bac-mini" disabled={sent || !lastBets} onClick={rebet}>
          {t('bac.repeat')}
        </button>
      </div>
      <div className="bac-row">
        {!view.solo && (
          <button type="button" className="bac-btn ghost" disabled={sent || !!pending || offline} onClick={() => once('skip')}>
            {t('house.skip')}
          </button>
        )}
        <button type="button" className="bac-btn primary" disabled={!ready} onClick={confirm}>
          {sent || pending ? t('house.submitting') : total > 0 ? t('house.confirmBet', { n: formatChips(total) }) : t('bac.pickSpotChips')}
        </button>
      </div>
      {err ? (
        <div className="bac-err" role="alert">
          {errText}
        </div>
      ) : (
        clock && view.turnDeadline && <TimerBar clock={clock} deadline={view.turnDeadline} />
      )}
    </section>
  );
}
