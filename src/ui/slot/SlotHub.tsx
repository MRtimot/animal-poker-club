// 老虎机大厅：五台机器（3D 预览在背后，镜头滑向选中的那一台）。选一台 → 看介绍 → 开始。
// 登录玩家在服务器上开始（押账号的虚拟筹码，由服务器裁决）；游客在本机开始（押本机金币）。
// 手机：机器列表可以横向滑动，按钮足够大；电脑：← / → 切换，Enter 开始。
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useSeason } from '../../store/seasonStore';
import { machineLook } from '../../animation/slot/profiles';
import { useMachineLook } from '../../animation/slot/useMachineLook';
import { MACHINES, MACHINE_VOLATILITY } from '../../core/slot/machines';
import { machineTheory } from '../../core/slot/theory';
import { SLOT_HOSTS } from '../../core/slot/hosts';
import { BLIND_OPTIONS, CHIP_OPTIONS } from '../../core/protocol';
import { startLocalSlot } from '../../net/localSlot';
import { net } from '../../net/netClient';
import { useAccount } from '../../store/accountStore';
import { useGame } from '../../store/gameStore';
import { useProfile } from '../../store/profileStore';
import { sound } from '../../audio/sound';
import { enterOnEntryGesture } from '../../display/fullscreen';
import { SPECIES_MAP } from '../../core/player/profile';
import { formatChips } from '../../utils/format';
import { hotkeyBlocked } from '../blackjack/hotkeys';
import { VirtualTag } from '../notice/GameNotice';
import { HUB_ORDER } from '../../three/slot/layout';
import { symbolPreview } from '../../three/slot/symbolArt';
import { SlotPaytable } from './SlotPaytable';
import './slot.css';
import { useLanguage, useT } from '../../i18n';
import { machineBlurb, machineTagline, machineTheme, slotHostTrait, volatilityName } from '../common/gameText';
import { dealerName } from '../../i18n/names';

export function SlotHub() {
  const pick = useGame((s) => s.slotPick);
  const set = useGame((s) => s.set);
  const setScreen = useGame((s) => s.setScreen);
  const toast = useGame((s) => s.toast);
  const chips = useProfile((s) => s.chips);
  const stats = useProfile((s) => s.stats.slot);
  const signedIn = useAccount((s) => s.status === 'signedIn');
  const cached = useAccount((s) => s.cached);
  const accountChips = useAccount((s) => s.account?.chips ?? null);
  const [starting, setStarting] = useState(false);
  const [info, setInfo] = useState(false);
  const t = useT();
  const lang = useLanguage();
  const lock = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);
  const m = MACHINES[pick];
  const look = useMachineLook(pick);
  const season = useSeason((s) => s.active);
  const host = SLOT_HOSTS[pick];
  const rtp = useMemo(() => machineTheory(m).rtp, [m]);
  const wallet = signedIn && !cached && accountChips !== null ? accountChips : chips;

  const choose = (i: number) => {
    const id = HUB_ORDER[(i + HUB_ORDER.length) % HUB_ORDER.length];
    if (id === pick) return;
    sound.play('hover');
    set({ slotPick: id });
  };

  // 选中的卡片滚到可见位置（手机横向列表）
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-id="${pick}"]`);
    el?.scrollIntoView?.({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [pick]);

  const start = async () => {
    if (lock.current) return;
    lock.current = true;
    enterOnEntryGesture();
    sound.play('button');
    try {
      if (signedIn && !cached) {
        setStarting(true);
        const ok = await net.startSolo({ opponents: [], startingChips: CHIP_OPTIONS[0], smallBlind: BLIND_OPTIONS[0][0], bigBlind: BLIND_OPTIONS[0][1], slot: { machine: pick } });
        setStarting(false);
        if (ok) return;
        if (useGame.getState().screen !== 'slots') return;
        toast(t('slot.syncFailed'), 'error');
      }
      startLocalSlot(pick);
      setScreen('game');
    } finally {
      setStarting(false);
      lock.current = false;
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (hotkeyBlocked(e) || info) return;
      const i = HUB_ORDER.indexOf(useGame.getState().slotPick);
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        choose(i + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        choose(i - 1);
      } else if (e.key === 'Enter' && !(e.target as HTMLElement)?.closest?.('button')) {
        e.preventDefault();
        void start();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const style = { '--sl-a': look.theme.ui[0], '--sl-b': look.theme.ui[1], '--sl-c': look.theme.ui[2], '--sl-glow': look.theme.glow } as CSSProperties;
  const ms = stats.machines[pick];
  return (
    <div className="screen slot-hub" style={style}>
      <header className="slot-hub-top">
        <button type="button" className="slot-btn ghost small" onClick={() => (sound.play('button'), setScreen('quick'))} aria-label={t('slot.backToModes')}>
          {t('slot.modes')}
        </button>
        <div className="slot-hub-title">
          <b>SLOT MACHINE</b>
          <small>{t('slot.hubSub')}</small>
        </div>
        <div className="slot-hub-wallet" aria-label={t('slot.coinsN', { n: formatChips(wallet) })}>
          <small>{t('slot.coins')}</small>
          <b>{formatChips(wallet)}</b>
        </div>
      </header>

      <div className="slot-hub-list" ref={listRef} role="listbox" aria-label={t('slot.pickMachine')}>
        {HUB_ORDER.map((id, i) => {
          const mm = MACHINES[id];
          const lk = machineLook(id, season);
          const h = SLOT_HOSTS[id];
          const wild = mm.symbols.find((s) => s.kind === 'wild')!;
          return (
            <button
              key={id}
              type="button"
              role="option"
              aria-selected={id === pick}
              data-id={id}
              className={`slot-card${id === pick ? ' on' : ''}`}
              style={{ '--c-a': lk.theme.ui[0], '--c-b': lk.theme.ui[1], '--c-c': lk.theme.ui[2], '--c-glow': lk.theme.glow } as CSSProperties}
              onClick={() => (id === pick ? void start() : choose(i))}
            >
              <span className="slot-card-no">{String(i + 1).padStart(2, '0')}</span>
              <img className="slot-card-sym" src={symbolPreview(id, wild.id, 128)} alt="" width={56} height={56} />
              <span className="slot-card-text">
                <b>{mm.en}</b>
                <small>{machineTagline(id, lk.tagline, lang)}</small>
                <i>
                  {SPECIES_MAP[h.species].emoji} {dealerName(h.name, h.species, lang)}
                </i>
              </span>
            </button>
          );
        })}
      </div>

      <section className="slot-hub-detail" aria-live="polite">
        <div className="slot-hub-name">
          <span className="slot-hub-no">{String(HUB_ORDER.indexOf(pick) + 1).padStart(2, '0')}</span>
          <div>
            <h2>{m.en}</h2>
            <small>{lang === 'zh-CN' ? `${m.name} · ${m.theme}` : machineTheme(pick, m.theme, lang)}</small>
          </div>
        </div>
        <p className="slot-hub-blurb">{machineBlurb(pick, look.blurb, lang)}</p>
        <div className="slot-hub-facts">
          <span>
            <small>{t('slot.host')}</small>
            <b>
              {SPECIES_MAP[host.species].emoji} {dealerName(host.name, host.species, lang)}
            </b>
            <em>{slotHostTrait(pick, host.trait, lang)}</em>
          </span>
          <span>
            <small>{t('slot.play')}</small>
            <b>{m.mode === 'ways' ? t('slot.ways') : t('slot.lines', { reels: m.reels, rows: m.rows, n: m.lines.length })}</b>
            <em>{t('slot.volatility', { v: volatilityName(MACHINE_VOLATILITY[pick], lang) })}</em>
          </span>
          <span>
            <small>{t('slot.bet')}</small>
            <b>
              {m.bets[0]}–{formatChips(m.bets[m.bets.length - 1])}
            </b>
            <em>{t('slot.rtp', { n: (rtp * 100).toFixed(1) })}</em>
          </span>
          {ms.spins > 0 && (
            <span>
              <small>{t('slot.yourRecord')}</small>
              <b>{t('slot.spinsN', { n: ms.spins })}</b>
              <em>{t('slot.biggest', { n: formatChips(ms.biggestWin) })}</em>
            </span>
          )}
        </div>
        <div className="slot-row">
          <button type="button" className="slot-btn ghost" onClick={() => (sound.play('button'), setInfo(true))}>
            {t('slot.paytable')}
          </button>
          <button type="button" className="slot-btn primary big" disabled={starting} onClick={() => void start()}>
            {starting ? t('slot.seating') : t('slot.start', { name: m.en })}
          </button>
        </div>
        <VirtualTag compact className="slot-vtag" />
        <p className="slot-hub-note">
          {t(signedIn && !cached ? 'slot.serverNote' : 'slot.guestNote')}
          {t('slot.noCashNote')}
        </p>
      </section>
      {info && <SlotPaytable machineId={pick} onClose={() => setInfo(false)} />}
    </div>
  );
}
