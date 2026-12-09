// 21 点设置（扑克大厅）：牌桌限额、庄家、同桌动物 → 入座。登录玩家在服务器上开局（押账号的虚拟筹码），游客在本机开局（押本机金币）
import { REFILLS_PER_DAY } from '../../core/refill';
import { useRef, useState } from 'react';
import type { AIPersonality } from '../../core/ai/ai';
import { DEALERS, type DealerChoice } from '../../core/blackjack/dealers';
import { REFILL_CHIPS, TABLE_TIERS } from '../../core/blackjack/rules';
import { blackjackWinRate } from '../../progress/blackjackStats';
import { SPECIES_MAP } from '../../core/player/profile';
import { BLIND_OPTIONS, CHIP_OPTIONS } from '../../core/protocol';
import { startLocalBlackjack } from '../../net/localBlackjack';
import { net } from '../../net/netClient';
import { useAccount } from '../../store/accountStore';
import { useGame } from '../../store/gameStore';
import { useProfile } from '../../store/profileStore';
import { enterOnEntryGesture } from '../../display/fullscreen';
import { formatChips } from '../../utils/format';
import { Btn, Seg } from '../common/ui';
import { CtaLabel, HubCta } from '../home/hubCta';
import { useLanguage, useT } from '../../i18n';
import { personalityName, tierName } from '../common/gameText';
import { dealerName, dealerTrait } from '../../i18n/names';
import { BlackjackRulesModal } from './BlackjackRules';

const COMPANIONS: AIPersonality[] = ['luckyRabbit', 'aggressiveFox', 'cautiousPanda'];

export function BlackjackSetup() {
  const setScreen = useGame((s) => s.setScreen);
  const toast = useGame((s) => s.toast);
  const set = useGame((s) => s.set);
  const chips = useProfile((s) => s.chips);
  const stats = useProfile((s) => s.stats.blackjack);
  const signedIn = useAccount((s) => s.status === 'signedIn');
  const cached = useAccount((s) => s.cached);
  const [tier, setTier] = useState<string>('low');
  const [dealer, setDealer] = useState<DealerChoice>('auto');
  const [mates, setMates] = useState(1);
  const [starting, setStarting] = useState(false);
  const tr = useT();
  const lang = useLanguage();
  const [rules, setRules] = useState(false);
  const lock = useRef(false);
  const t = TABLE_TIERS.find((x) => x.id === tier) ?? TABLE_TIERS[0];
  const d = dealer === 'auto' ? null : DEALERS.find((x) => x.species === dealer);

  const start = async () => {
    if (lock.current) return;
    lock.current = true;
    enterOnEntryGesture();
    const companions = COMPANIONS.slice(0, mates);
    try {
      if (signedIn && !cached) {
        setStarting(true);
        const ok = await net.startSolo({
          opponents: companions.map((personality) => ({ personality, difficulty: 'normal' as const })),
          startingChips: CHIP_OPTIONS[0],
          smallBlind: BLIND_OPTIONS[0][0],
          bigBlind: BLIND_OPTIONS[0][1],
          blackjack: { dealer, tier },
        });
        setStarting(false);
        if (ok) return;
        if (useGame.getState().screen !== 'quick') return;
        toast(tr('house.syncFailed'), 'error');
      }
      startLocalBlackjack({ dealer, tier, companions });
      setScreen('game');
    } finally {
      setStarting(false);
      lock.current = false;
    }
  };

  return (
    <div className="mode-card bj-setup">
      <div className="bj-setup-head">
        <span className="bj-setup-suit" aria-hidden>
          ♠
        </span>
        <div className="grow">
          <h3>BLACKJACK 21</h3>
          <div className="small muted">{tr('bj.tagline')}</div>
          <div className="mode-virtual"><span>VIRTUAL GAME · PLAYER vs DEALER</span> · <span>{tr('home.hub.virtualNote')}</span></div>
        </div>
        <button type="button" className="bj-link" onClick={() => setRules(true)}>
          {tr('house.rules')}
        </button>
      </div>
      <div className="bj-purse">
        <span>{tr(signedIn ? 'house.myChips' : 'house.myCoins')}</span>
        <b>🪙 {formatChips(chips)}</b>
      </div>
      <div className="field">
        <label>{tr('house.table')}</label>
        <Seg options={TABLE_TIERS.map((x) => ({ value: x.id, label: `${tierName(x, lang)} ${x.minBet}–${formatChips(x.maxBet)}` }))} value={tier} onChange={setTier} />
        {chips < t.minBet && (
          <div className="small err-text" style={{ marginTop: 6 }}>
            {tr('house.lowFunds', { min: t.minBet, refill: REFILL_CHIPS, n: REFILLS_PER_DAY })}
          </div>
        )}
      </div>
      <div className="field">
        <label>{tr('bj.dealer')}</label>
        <div className="bj-dealers">
          <button type="button" className={dealer === 'auto' ? 'on' : ''} aria-pressed={dealer === 'auto'} onClick={() => setDealer('auto')}>
            <span aria-hidden>🎲</span>
            {tr('house.random')}
          </button>
          {DEALERS.map((x) => (
            <button key={x.species} type="button" className={dealer === x.species ? 'on' : ''} aria-pressed={dealer === x.species} onClick={() => setDealer(x.species)} title={dealerTrait(x.trait, x.species, lang)}>
              <span aria-hidden>{SPECIES_MAP[x.species].emoji}</span>
              {dealerName(x.name, x.species, lang)}
            </button>
          ))}
        </div>
        <div className="small muted" style={{ marginTop: 6 }}>
          {tr('house.dealerNote', { trait: d ? dealerTrait(d.trait, d.species, lang) : tr('house.randomDealer') })}
        </div>
      </div>
      <div className="field">
        <label>{tr('house.mates')}</label>
        <Seg options={[0, 1, 2, 3].map((n) => ({ value: n, label: n === 0 ? tr('house.onlyMe') : tr('house.mateCount', { n }) }))} value={mates} onChange={setMates} />
        {mates > 0 && (
          <div className="small muted" style={{ marginTop: 6 }}>
            {COMPANIONS.slice(0, mates)
              .map((p) => personalityName(p, lang))
              .join(lang === 'zh-CN' ? '、' : ', ')}
            {tr('bj.matesNote')}
          </div>
        )}
      </div>
      <HubCta>
        <Btn size="lg" block onClick={start} disabled={starting}>
          {starting ? tr('hub.seating') : <CtaLabel icon="♠" id="blackjack" />}
        </Btn>
      </HubCta>
      <div className="bj-mini-stats" aria-label={tr('bj.statsLabel')}>
        <span>
          <b>{stats.rounds}</b>{tr('house.stat.rounds')}
        </span>
        <span>
          <b>{stats.wins}</b>{tr('house.stat.wins')}
        </span>
        <span>
          <b>{stats.blackjacks}</b>{tr('bj.blackjacks')}
        </span>
        <span>
          <b>{blackjackWinRate(stats)}</b>{tr('house.stat.winRate')}
        </span>
      </div>
      <button
        type="button"
        className="bj-link"
        onClick={() => {
          set({ onlineTab: 'create' });
          setScreen('online');
        }}
      >
        {tr('bj.online')}
      </button>
      {rules && <BlackjackRulesModal rules={undefined} onClose={() => setRules(false)} />}
    </div>
  );
}
