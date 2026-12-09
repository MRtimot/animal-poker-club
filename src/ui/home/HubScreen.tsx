import { useRef, useState } from 'react';
import { useGame } from '../../store/gameStore';
import { useMyFlair } from '../season/collectionFlair';
import { SeasonBadge } from '../season/SeasonUI';
import { useProfile } from '../../store/profileStore';
import { AIDifficulty, AIPersonality, PERSONALITIES } from '../../core/ai/ai';
import { BLIND_OPTIONS, CHIP_OPTIONS } from '../../core/protocol';
import { startLocalGame } from '../../net/localHost';
import { net } from '../../net/netClient';
import { useAccount } from '../../store/accountStore';
import { Avatar, BackButton, Btn, LevelBar, Seg } from '../common/ui';
import { formatChips } from '../../utils/format';
import { SPECIES_MAP } from '../../core/player/profile';
import { GAME_MODES, type GameMode } from '../../core/gameMode';
import { BlackjackSetup } from '../blackjack/BlackjackSetup';
import { BaccaratSetup } from '../baccarat/BaccaratSetup';
import { SlotSetup } from '../slot/SlotSetup';
import { enterOnEntryGesture } from '../../display/fullscreen';
import { VirtualTag } from '../notice/GameNotice';
import { modeTiles } from './hubStats';
import { CtaLabel, HubCta, HubCtaContext } from './hubCta';
import { timeAgo, useLanguage, useT, type MessageKey } from '../../i18n';
import { difficultyName, flairTitleName, modeName, personalityDesc, personalityName } from '../common/gameText';
import { animalName } from '../../i18n/names';
import { LanguageSwitch } from '../common/LanguageSwitch';

const P_KEYS = Object.keys(PERSONALITIES) as AIPersonality[];
const DIFFS: AIDifficulty[] = ['easy', 'normal', 'hard', 'expert'];

/** 卡片上的短句：英文大写短句两种语言都直接显示；德州的中文短句按语言取（翻译键） */
type ModeLine = string | { key: MessageKey };
const MODE_CARDS: { id: GameMode; suit: string; lines: ModeLine[] }[] = [
  { id: 'texas-holdem', suit: '♥', lines: [{ key: 'home.hub.texasLine1' }, { key: 'home.hub.texasLine2' }] },
  { id: 'blackjack-21', suit: '♠', lines: ['READ THE DEALER.', 'PLAY YOUR HAND.', 'BEAT 21.'] },
  { id: 'baccarat', suit: '♦', lines: ['CLASSIC PUNTO BANCO.', 'PLAYER OR BANKER.', 'CLOSEST TO 9.'] },
  { id: 'slot-machine', suit: '♣', lines: ['FIVE UNIQUE MACHINES.', 'ONE FAIR ENGINE.', 'VIRTUAL COINS ONLY.'] },
];

/** 游戏模式选择 */
function ModeSelect() {
  const mode = useGame((s) => s.hubMode);
  const set = useGame((s) => s.set);
  const t = useT();
  const en = useLanguage() === 'en';
  return (
    // 外层只是“尺寸容器”：卡片按面板宽度排列（手机横屏的窄面板里也是 2 × 2）
    <div className="mode-select-wrap">
      <div className="mode-select" role="radiogroup" aria-label={t('home.hub.modeLabel')}>
        {MODE_CARDS.map((m) => (
          <button key={m.id} type="button" role="radio" aria-checked={mode === m.id} className={`mode-pick ${m.id}${mode === m.id ? ' on' : ''}`} onClick={() => set({ hubMode: m.id })}>
            <span className="mp-suit" aria-hidden>
              {m.suit}
            </span>
            <span className="mp-en">{GAME_MODES[m.id].en}</span>
            {/* 英文界面：上面已经是英文名，不重复（D4） */}
            {!en && <span className="mp-zh">{GAME_MODES[m.id].name}</span>}
            <span className="mp-lines">
              {m.lines.map((l) => {
                const text = typeof l === 'string' ? l : t(l.key);
                return <i key={text}>{text}</i>;
              })}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** 扑克大厅：与 AI 对战 / 在线房间 / 个人数据 */
export function HubScreen() {
  const flair = useMyFlair();
  const setScreen = useGame((s) => s.setScreen);
  const set = useGame((s) => s.set);
  const toast = useGame((s) => s.toast);
  const name = useProfile((s) => s.name);
  const animal = useProfile((s) => s.animal);
  const stats = useProfile((s) => s.stats);
  const recent = useProfile((s) => s.recent);
  const achievements = useProfile((s) => s.achievements);

  const t = useT();
  const lang = useLanguage();
  const [count, setCount] = useState(4);
  const [difficulty, setDifficulty] = useState<AIDifficulty>('easy');
  const [chips, setChips] = useState(1000);
  const [blinds, setBlinds] = useState(0);
  const characters = useProfile((s) => s.characters);
  const [picked, setPicked] = useState<(string | undefined)[]>([]);
  const [mix, setMix] = useState<AIPersonality[]>(['aggressiveFox', 'cautiousPanda', 'crazyFrog', 'smartCat', 'luckyRabbit', 'smartCat', 'aggressiveFox']);

  const signedIn = useAccount((s) => s.status === 'signedIn');
  const cached = useAccount((s) => s.cached);
  const [starting, setStarting] = useState(false);
  // 抽屉底部的主按钮区（各玩法把主按钮渲染进来）
  const [ctaEl, setCtaEl] = useState<HTMLDivElement | null>(null);
  const hubMode = useGame((s) => s.hubMode);
  // ref 立即生效：同一瞬间的连续点击只开始一局（状态还没来得及更新时 disabled 拦不住）
  const startLock = useRef(false);

  const start = async () => {
    if (startLock.current) return;
    startLock.current = true;
    // 手机 / 平板：按全屏偏好进入全屏（在点击里同步调用，之后才开始准备对局）
    enterOnEntryGesture();
    try {
      await doStart();
    } finally {
      startLock.current = false;
    }
  };
  const doStart = async () => {
    const [sb, bb] = BLIND_OPTIONS[blinds];
    const settings = {
      opponents: mix.slice(0, count).map((p, i) => {
        const c = characters.find((x) => x.id === picked[i]);
        return { personality: p, difficulty, ...(c ? { character: { name: c.name, animal: c.animal } } : {}) };
      }),
      startingChips: chips,
      smallBlind: sb,
      bigBlind: bb,
    };
    // 登录玩家：对局在服务器上运行，奖励由服务器计算并自动保存
    if (signedIn && !cached) {
      setStarting(true);
      const ok = await net.startSolo(settings);
      setStarting(false);
      if (ok) return;
      // 等待期间玩家已经离开了大厅：不要再把玩家拉进离线对局
      if (useGame.getState().screen !== 'quick') return;
      toast(t('home.hub.syncFailed'), 'error');
    }
    startLocalGame(settings);
    setScreen('game');
  };

  return (
    <div className="screen side-screen">
      <BackButton onClick={() => setScreen('home')} label={t('common.home')} />
      <HubCtaContext.Provider value={ctaEl}>
      <div className="panel side-panel hub-panel">
        <div className="panel-head">
          <Avatar animal={animal} frame={flair?.frame} />
          <div className="grow">
            <h2>{t('hub.title')}</h2>
            {flair?.title && flairTitleName(flair.title, lang) && <span className="flair-title">{flairTitleName(flair.title, lang)}</span>}
            <div className="small muted">
              {name} · {animalName(animal.species, lang)}
            </div>
          </div>
          <LanguageSwitch compact />
          <Btn kind="ghost" size="sm" onClick={() => setScreen('creator')}>
            {t('hub.outfit')}
          </Btn>
        </div>
        <LevelBar />
        <SeasonBadge className="hub-season" />
        <ModeSelect />
        <VirtualTag className="block" />

        <div className="card-grid" style={{ marginTop: 16 }}>
          {hubMode === 'blackjack-21' ? (
            <BlackjackSetup />
          ) : hubMode === 'baccarat' ? (
            <BaccaratSetup />
          ) : hubMode === 'slot-machine' ? (
            <SlotSetup />
          ) : (
          <div className="mode-card">
            <h3>{t('home.hub.aiTitle')}</h3>
            <div className="mode-virtual"><span>TEXAS HOLD&rsquo;EM · VIRTUAL GAME</span> · <span>{t('home.hub.virtualNote')}</span></div>
            <div className="small muted" style={{ marginBottom: 12 }}>
              {t(signedIn ? 'home.hub.signedInNote' : 'home.hub.guestNote')}
            </div>
            <div className="field">
              <label>{t('home.hub.opponents')}</label>
              <Seg options={[1, 2, 3, 4, 5, 6, 7].map((n) => ({ value: n, label: n }))} value={count} onChange={setCount} />
            </div>
            <div className="field">
              <label>{t('home.hub.difficulty')}</label>
              <Seg options={DIFFS.map((d) => ({ value: d, label: difficultyName(d, lang) }))} value={difficulty} onChange={setDifficulty} />
            </div>
            <div className="field">
              <label>{t('home.hub.personality')}</label>
              {mix.slice(0, count).map((p, i) => (
                <div className="ai-row" key={i}>
                  <span style={{ fontSize: 22 }}>{SPECIES_MAP[PERSONALITIES[p].species].emoji}</span>
                  <select
                    className="select grow"
                    value={p}
                    onChange={(e) => {
                      const m = [...mix];
                      m[i] = e.target.value as AIPersonality;
                      setMix(m);
                    }}
                  >
                    {P_KEYS.map((k) => (
                      <option key={k} value={k}>
                        {personalityName(k, lang)} — {personalityDesc(k, lang)}
                      </option>
                    ))}
                  </select>
                  {characters.length > 0 && (
                    <select
                      className="select"
                      value={picked[i] ?? ''}
                      title={t('home.hub.useCharacter')}
                      onChange={(e) => {
                        const next = [...picked];
                        next[i] = e.target.value || undefined;
                        setPicked(next);
                      }}
                    >
                      <option value="">{t('home.hub.randomAnimal')}</option>
                      {characters.map((c) => (
                        <option key={c.id} value={c.id}>
                          {SPECIES_MAP[c.animal.species].emoji} {c.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              ))}
              {characters.length > 0 && <div className="small muted">{t('home.hub.characterNote')}</div>}
            </div>
            <div className="field">
              <label>{t('home.hub.startingChips')}</label>
              <Seg options={CHIP_OPTIONS.map((c) => ({ value: c, label: formatChips(c) }))} value={chips} onChange={setChips} />
            </div>
            <div className="field">
              <label>{t('home.hub.blinds')}</label>
              <Seg options={BLIND_OPTIONS.map(([s, b], i) => ({ value: i, label: `${s} / ${b}` }))} value={blinds} onChange={setBlinds} />
            </div>
            <HubCta>
              <Btn size="lg" block onClick={start} disabled={starting}>
                {starting ? t('hub.entering') : <CtaLabel icon="🃏" id="texas" />}
              </Btn>
            </HubCta>
          </div>
          )}

          <div className="mode-card">
            <h3>{t('home.hub.onlineTitle')}</h3>
            <div className="small muted" style={{ marginBottom: 12 }}>
              {t('home.hub.onlineNote')}
            </div>
            <div className="row">
              <Btn
                kind="cyan"
                className="grow"
                onClick={() => {
                  set({ onlineTab: 'create' });
                  setScreen('online');
                }}
              >
                {t('home.online.create')}
              </Btn>
              <Btn
                kind="cyan"
                className="grow"
                onClick={() => {
                  set({ onlineTab: 'join' });
                  setScreen('online');
                }}
              >
                {t('home.online.join')}
              </Btn>
            </div>
          </div>

          <div className="mode-card">
            <h3>{t('home.hub.statsTitle', { mode: modeName(hubMode, lang) })}</h3>
            <div className="stat-grid" aria-label={t('home.hub.statsLabel', { mode: modeName(hubMode, lang) })}>
              {modeTiles(hubMode, stats, Object.keys(achievements).length).map(([label, value]) => (
                <div className="stat" key={label}>
                  <b>{value}</b>
                  <span>{t(label)}</span>
                </div>
              ))}
            </div>
            <Btn kind="ghost" size="sm" block className="" onClick={() => setScreen('collection')}>
              {t('home.hub.viewCollection')}
            </Btn>
          </div>

          {/* 最近的比赛记录只有德州（整场比赛才有名次）；其他玩法的战绩看上面的统计 */}
          {hubMode === 'texas-holdem' && (
          <div className="mode-card">
            <h3>{t('home.hub.recentTitle')}</h3>
            {recent.length === 0 && <div className="small muted">{t('home.hub.recentEmpty')}</div>}
            {recent.slice(0, 5).map((r, i) => (
              <div key={i} className="row small" style={{ padding: '6px 0', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                <span>{r.place === 1 ? '🥇' : r.place === 2 ? '🥈' : r.place === 3 ? '🥉' : t('home.hub.place', { n: r.place })}</span>
                <span className="grow">
                  {t('home.hub.recentLine', {
                    mode: t(r.mode === 'online' ? 'home.hub.recentOnline' : 'home.hub.recentAi'),
                    players: t('home.hub.players', { n: r.players }),
                    hands: t('home.hub.hands', { n: r.hands }),
                  })}
                </span>
                <span className="muted">{timeAgo(r.time, lang)}</span>
              </div>
            ))}
          </div>
          )}
        </div>
        {/* 主按钮固定在抽屉底部（由各玩法的组件渲染进来） */}
        <div className="hub-cta-bar" ref={setCtaEl} />
      </div>
      </HubCtaContext.Provider>
    </div>
  );
}
