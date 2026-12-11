// 账号界面：登录页、玩家资料加载、首次创建玩家档案、玩家档案、同步状态
import { useEffect, useRef, useState } from 'react';
import { useGame } from '../../store/gameStore';
import { useProfile } from '../../store/profileStore';
import {
  LOAD_STEPS,
  chooseGuest,
  deleteAccount,
  signInDev,
  signInWithGoogle,
  signOut,
  submitProfile,
  useAccount,
} from '../../store/accountStore';
import { accountApi } from '../../account/api';
import { NICKNAME_MAX, nicknameError } from '../../core/account/types';
import { FUR_COLORS, HATS, OUTFITS, SPECIES, SPECIES_MAP, type AnimalConfig } from '../../core/player/profile';
import { ACHIEVEMENTS, MAX_LEVEL, playTotals } from '../../progress/progression';
import { Avatar, BackButton, Bold, Btn, LevelBar, Modal } from '../common/ui';
import { formatChips } from '../../utils/format';
import { sound } from '../../audio/sound';
import { BlackjackStatsGrid } from '../blackjack/BlackjackStats';
import { normalizeBlackjack } from '../../progress/blackjackStats';
import { BaccaratStatsGrid } from '../baccarat/BaccaratStats';
import { normalizeBaccarat } from '../../progress/baccaratStats';
import { SlotStatsGrid } from '../slot/SlotStats';
import { normalizeSlot } from '../../progress/slotStats';
import { formatDateTime, useLanguage, useT, type MessageKey } from '../../i18n';
import { animalName } from '../../i18n/names';
import { handName, lookName, nicknameErrorText, speciesDesc } from '../common/gameText';
import type { HandCategory } from '../../core/poker/handEvaluator';

// ───────────── Google 登录按钮（Google Identity Services，标准 OpenID Connect） ─────────────

declare global {
  interface Window {
    google?: any;
  }
}

let gsiPromise: Promise<void> | null = null;
function loadGsi(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!gsiPromise) {
    gsiPromise = new Promise<void>((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.defer = true;
      s.onload = () => resolve();
      s.onerror = () => {
        gsiPromise = null;
        reject(new Error('gsi'));
      };
      document.head.appendChild(s);
    });
  }
  return gsiPromise;
}

function GoogleButton({ clientId }: { clientId: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const status = useAccount((s) => s.status);
  const loginError = useAccount((s) => s.loginError);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const busy = status === 'signingIn' || status === 'loading';
  const t = useT();
  const lang = useLanguage();

  useEffect(() => {
    let cancelled = false;
    setState('loading');
    (async () => {
      try {
        await loadGsi();
        // 每次登录使用新的一次性 nonce（防止令牌被重放）
        const { nonce } = await accountApi.nonce();
        if (cancelled || !ref.current) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          nonce,
          callback: (r: { credential?: string }) => {
            if (r?.credential) void signInWithGoogle(r.credential);
          },
          ux_mode: 'popup',
          auto_select: false,
          cancel_on_tap_outside: true,
          itp_support: true,
          use_fedcm_for_button: true,
        });
        ref.current.innerHTML = '';
        window.google.accounts.id.renderButton(ref.current, {
          type: 'standard',
          theme: 'filled_black',
          size: 'large',
          shape: 'pill',
          text: 'signin_with',
          logo_alignment: 'left',
          // Google 按钮的文字跟着界面语言
          locale: lang === 'zh-CN' ? 'zh-CN' : 'en',
          width: 300,
        });
        setState('ready');
      } catch {
        if (!cancelled) setState('failed');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [clientId, loginError, lang]);

  return (
    <div className="gbtn-wrap">
      <div ref={ref} className="gbtn-host" style={{ visibility: state === 'ready' && !busy ? 'visible' : 'hidden' }} />
      {(state !== 'ready' || busy) && (
        <div className={`gbtn-fake ${busy ? 'busy' : ''}`}>
          <GoogleG />
          {busy ? t('account.login.verifying') : state === 'failed' ? t('account.login.googleFailed') : t('account.login.google')}
        </div>
      )}
    </div>
  );
}

function GoogleG() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.8 6C12.3 13.6 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
      <path fill="#FBBC05" d="M10.4 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.3.8-4.7l-7.8-6C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.7l7.8-6z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.7-4.1-13.6-9.8l-7.8 6C6.6 42.6 14.6 48 24 48z" />
    </svg>
  );
}

// ───────────── 登录页 ─────────────

/** 游客：进入游戏前输入昵称（不需要注册、邮箱或密码） */
function GuestNickname({ onBack }: { onBack?: () => void }) {
  const setScreen = useGame((s) => s.setScreen);
  const name = useProfile((s) => s.name);
  const setName = useProfile((s) => s.setName);
  const [nick, setNick] = useState(name);
  const t = useT();
  const err = nicknameErrorText(nicknameError(nick));
  const enter = () => {
    if (err) return;
    setName(nick.trim());
    chooseGuest();
    sound.play('pop');
    setScreen('home');
  };
  return (
    <>
      <div className="field" style={{ textAlign: 'left' }}>
        <label>{t('account.login.nickLabel')}</label>
        <input
          className="input"
          autoFocus
          value={nick}
          maxLength={NICKNAME_MAX + 4}
          placeholder={t('account.login.nickPlaceholder')}
          onChange={(e) => setNick(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && enter()}
        />
        <div className={`small ${err ? 'err-text' : 'muted'}`} style={{ marginTop: 6 }}>
          {err ?? t('account.login.nickHint')}
        </div>
      </div>
      <Btn block onClick={enter} disabled={!!err}>
        {t('account.login.enter')}
      </Btn>
      {onBack && (
        <Btn kind="ghost" block size="sm" className="mt8" onClick={onBack}>
          {t('account.login.back')}
        </Btn>
      )}
      <p className="login-note">
        {t('account.login.guestNote1')}
        <br />
        {t('account.login.guestNote2')}
      </p>
    </>
  );
}

export function LoginScreen() {
  const setScreen = useGame((s) => s.setScreen);
  const config = useAccount((s) => s.config);
  const status = useAccount((s) => s.status);
  const loginError = useAccount((s) => s.loginError);
  const t = useT();
  const [devName, setDevName] = useState(() => t('account.login.devName'));
  const [guestStep, setGuestStep] = useState(false);
  const busy = status === 'signingIn' || status === 'loading';
  const canLogin = !!config && config.accounts !== false && (!!config.googleClientId || config.devLogin);

  useEffect(() => {
    if (status === 'signedIn') setScreen('home');
  }, [status, setScreen]);

  if (!canLogin || guestStep) {
    return (
      <div className="screen login-screen">
        <div className="login-card panel">
          <div className="login-crest" aria-hidden>
            ♠ ♥ ♣ ♦
          </div>
          <h1 className="login-title">{t('brand.name')}</h1>
          <p className="login-sub">{t('account.login.modes')}</p>
          <GuestNickname onBack={canLogin ? () => setGuestStep(false) : undefined} />
        </div>
      </div>
    );
  }

  return (
    <div className="screen login-screen">
      <div className="login-card panel">
        <div className="login-crest" aria-hidden>
          ♠ ♥ ♣ ♦
        </div>
        <h1 className="login-title">{t('brand.name')}</h1>
        <p className="login-sub">{t('account.login.saveProgress')}</p>
        <ul className="login-perks">
          <li>{t('account.login.perk1')}</li>
          <li>{t('account.login.perk2')}</li>
          <li>{t('account.login.perk3')}</li>
        </ul>

        {config?.googleClientId ? (
          <GoogleButton clientId={config.googleClientId} />
        ) : (
          <div className="gbtn-wrap">
            <div className="gbtn-fake disabled">
              <GoogleG />
              {t('account.login.googleOff')}
            </div>
            {import.meta.env.DEV && <div className="small muted" style={{ marginTop: 6 }}>{t('account.login.devHint')}</div>}
          </div>
        )}
        {loginError && <div className="login-error">{loginError}</div>}

        {config?.devLogin && (
          <div className="dev-login">
            <div className="small muted">{t('account.login.devLogin')}</div>
            <div className="row" style={{ gap: 8 }}>
              <input className="input" value={devName} maxLength={24} onChange={(e) => setDevName(e.target.value)} />
              <Btn kind="ghost" size="sm" disabled={busy || !devName.trim()} onClick={() => signInDev(devName.trim())}>
                {t('account.login.devButton')}
              </Btn>
            </div>
          </div>
        )}

        <div className="login-or">
          <span>{t('account.login.or')}</span>
        </div>
        <Btn kind="ghost" block disabled={busy} onClick={() => setGuestStep(true)}>
          {t('account.login.guest')}
        </Btn>
        <p className="login-note">
          {t('account.login.googleNote1')}
          <br />
          {t('account.login.googleNote2')}
        </p>
      </div>
    </div>
  );
}

// ───────────── 正在加载玩家资料 ─────────────

export function ProfileLoading() {
  const step = useAccount((s) => s.loadStep);
  const account = useAccount((s) => s.account);
  const status = useAccount((s) => s.status);
  const t = useT();
  if (status !== 'loading' && step < 0) return null;
  if (step < 0) {
    return (
      <div className="profile-loading">
        <div className="pl-card panel">
          <div className="pl-spinner" />
          <div className="pl-title">{t('account.login.verifying')}</div>
        </div>
      </div>
    );
  }
  return (
    <div className="profile-loading">
      <div className="pl-card panel">
        {account && (
          <div className="pl-avatar">
            <Avatar animal={account.animal} src={account.avatarUrl} size="lg" />
          </div>
        )}
        <div className="pl-title">{t('account.login.loading')}</div>
        <ol className="pl-steps">
          {LOAD_STEPS.map((s, i) => (
            <li key={s} className={i < step ? 'done' : i === step ? 'now' : ''}>
              <span className="pl-dot" />
              {t(`account.login.step.${s}`)}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/** 登录完成后的欢迎提示（克制的顶部横幅，不是弹窗） */
export function WelcomeBanner() {
  const welcome = useAccount((s) => s.welcome);
  const account = useAccount((s) => s.account);
  useEffect(() => {
    if (welcome) sound.play('unlock', 0.3);
  }, [welcome]);
  if (!welcome || !account) return null;
  return (
    <div className="welcome-banner" key={welcome}>
      <Avatar animal={account.animal} src={account.avatarUrl} />
      <div>
        <div className="wb-text">{welcome}</div>
        <div className="wb-sub">
          Lv.{account.level} · 🪙 {formatChips(account.chips)}
        </div>
      </div>
    </div>
  );
}

/** 自动保存状态：正在同步 / 已保存 / 同步失败，正在重试 */
export function SyncBadge() {
  const sync = useAccount((s) => s.sync);
  const cached = useAccount((s) => s.cached);
  const status = useAccount((s) => s.status);
  const tr = useT();
  if (status !== 'signedIn') return null;
  const key: MessageKey | null =
    sync === 'syncing'
      ? 'home.account.syncing'
      : sync === 'saved'
        ? 'home.account.saved'
        : sync === 'retrying'
          ? 'home.account.retrying'
          : sync === 'offline' || cached
            ? 'home.account.offline'
            : null;
  if (!key) return null;
  return <div className={`sync-badge ${sync}`}>{tr(key)}</div>;
}

// ───────────── 首页右上角：玩家身份 ─────────────

export function AccountChip() {
  const setScreen = useGame((s) => s.setScreen);
  const status = useAccount((s) => s.status);
  const account = useAccount((s) => s.account);
  const name = useProfile((s) => s.name);
  const animal = useProfile((s) => s.animal);
  const stats = useProfile((s) => s.stats);
  const totals = playTotals(stats);
  const canLogin = useAccount((s) => !!s.config && s.config.accounts !== false && (!!s.config.googleClientId || s.config.devLogin));
  const tr = useT();

  if (status === 'signedIn' && account) {
    return (
      <button className="panel profile-chip account-chip" onClick={() => setScreen('profile')} title={tr('home.account.viewProfile')}>
        <Avatar animal={animal} src={account.avatarUrl} />
        <div className="grow" style={{ textAlign: 'left' }}>
          <div className="ac-name">{name}</div>
          <div className="ac-meta">
            <span className="gold">🪙 {tr('home.account.coins', { n: formatChips(account.chips) })}</span>
          </div>
          <LevelBar />
        </div>
      </button>
    );
  }
  return (
    <div className="panel profile-chip">
      <Avatar animal={animal} />
      <div className="grow">
        <div style={{ fontWeight: 800 }}>
          {name} <span className="muted small">{tr('home.account.guest')}</span>
        </div>
        <LevelBar />
        <div className="small muted" style={{ marginTop: 4 }}>
          {/* 四种玩法合计（德州按手、21 点与百家乐按局、老虎机按转）；各玩法的分项在大厅与“我的收藏”里 */}
          {tr('home.account.played', { played: totals.played, won: totals.won })}
        </div>
        {canLogin ? (
          <button className="guest-save" onClick={() => setScreen('login')} disabled={status === 'checking'}>
            {tr('home.account.login')}
          </button>
        ) : (
          <button className="guest-save" onClick={() => setScreen('settings')}>
            {tr('home.account.localSave')}
          </button>
        )}
      </div>
    </div>
  );
}

// ───────────── 首次登录：创建玩家档案 ─────────────

// 名字见 account.onboarding.preset（中文与原来相同）
const STYLE_PRESETS: { id: 'gent' | 'casual' | 'cool' | 'royal' | 'racer'; patch: Partial<AnimalConfig> }[] = [
  { id: 'gent', patch: { outfit: 'suit', hat: 'tophat', glasses: 'none', outfitColor: '#1f2a44' } },
  { id: 'casual', patch: { outfit: 'hoodie', hat: 'cap', glasses: 'none', outfitColor: '#3f6e9a' } },
  { id: 'cool', patch: { outfit: 'denim', hat: 'none', glasses: 'shades', outfitColor: '#2f4d6e' } },
  { id: 'royal', patch: { outfit: 'gown', hat: 'crown', glasses: 'gold', outfitColor: '#6b1f3a' } },
  { id: 'racer', patch: { outfit: 'racer', hat: 'none', glasses: 'round', outfitColor: '#b8322e' } },
];

export function OnboardingScreen() {
  const setScreen = useGame((s) => s.setScreen);
  const account = useAccount((s) => s.account);
  const animal = useProfile((s) => s.animal);
  const setAnimal = useProfile((s) => s.setAnimal);
  const [step, setStep] = useState(0);
  const [nick, setNick] = useState(account?.nickname ?? '');
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const unlocked = new Set(account?.unlockedAnimals ?? ['cat']);
  const t = useT();
  const lang = useLanguage();
  const localErr = nicknameErrorText(nicknameError(nick));

  const finish = async () => {
    setSaving(true);
    setErr(null);
    const e = await submitProfile({ nickname: nick, animal, onboarded: true });
    setSaving(false);
    if (e) {
      // 昵称不合格（本机检查或服务器 400）：中文原样，英文按原文反查
      setErr(e.code === 'nickname' ? nicknameErrorText(e.message) : e.message);
      // 按错误代码判断（不看提示文字）：昵称不合格时回到昵称这一步
      if (e.code === 'nickname') setStep(0);
      return;
    }
    sound.play('unlock', 0.4);
    useAccount.getState().set({ welcome: t('account.login.welcomeNew', { name: nick.trim() }) });
    setTimeout(() => useAccount.getState().set({ welcome: null }), 3600);
    setScreen('home');
  };

  return (
    <div className="screen side-screen onboarding">
      <div className="panel side-panel">
        <div className="ob-steps">
          {(['nick', 'animal', 'style'] as const).map((s, i) => (
            <span key={s} className={i === step ? 'on' : i < step ? 'done' : ''}>
              {i + 1}. {t(`account.onboarding.tabs.${s}`)}
            </span>
          ))}
        </div>
        {step === 0 && (
          <>
            <h2>{t('account.onboarding.welcome')}</h2>
            <p className="muted small" style={{ marginBottom: 16 }}>
              {t('account.onboarding.intro')}
            </p>
            <div className="field">
              <label>{t('account.onboarding.nickLabel')}</label>
              <input className="input" value={nick} maxLength={NICKNAME_MAX + 4} onChange={(e) => setNick(e.target.value)} placeholder={t('account.onboarding.nickPlaceholder')} />
              <div className={`small ${localErr || err ? 'err-text' : 'muted'}`} style={{ marginTop: 6 }}>
                {err ?? localErr ?? t('account.onboarding.nickCount', { n: [...nick.trim()].length, max: NICKNAME_MAX })}
              </div>
            </div>
            <div className="grow" />
            <Btn block disabled={!!localErr} onClick={() => (setErr(null), setStep(1))}>
              {t('account.onboarding.next')}
            </Btn>
          </>
        )}
        {step === 1 && (
          <>
            <h2>{t('account.onboarding.pickAnimal')}</h2>
            <p className="muted small" style={{ marginBottom: 12 }}>
              {t('account.onboarding.moreAnimals')}
            </p>
            <div className="ob-species">
              {SPECIES.map((s) => {
                const ok = unlocked.has(s.id);
                return (
                  <button
                    key={s.id}
                    className={`ob-sp ${animal.species === s.id ? 'on' : ''}`}
                    disabled={!ok}
                    onClick={() => {
                      setAnimal({ ...animal, species: s.id, furColor: 'default' });
                      sound.play('pop');
                    }}
                    title={ok ? speciesDesc(s.id, lang) : t('account.onboarding.locked')}
                  >
                    <span className="e">{ok ? s.emoji : '🔒'}</span>
                    <span>{animalName(s.id, lang)}</span>
                  </button>
                );
              })}
            </div>
            <div className="grow" />
            <div className="row" style={{ gap: 10 }}>
              <Btn kind="ghost" onClick={() => setStep(0)}>
                {t('account.onboarding.back')}
              </Btn>
              <Btn className="grow" onClick={() => setStep(2)}>
                {t('account.onboarding.next')}
              </Btn>
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <h2>{t('account.onboarding.lookTitle')}</h2>
            <div className="field">
              <label>{t('account.onboarding.styleLabel')}</label>
              <div className="ob-presets">
                {STYLE_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    className={`ob-preset ${animal.outfit === p.patch.outfit && animal.hat === p.patch.hat ? 'on' : ''}`}
                    onClick={() => {
                      setAnimal({ ...animal, ...p.patch } as AnimalConfig);
                      sound.play('pop');
                    }}
                  >
                    <b>{t(`account.onboarding.preset.${p.id}`)}</b>
                    <span className="small muted">
                      {lookName('outfit', OUTFITS.find((o) => o.id === p.patch.outfit)!, lang)} · {lookName('hat', HATS.find((h) => h.id === p.patch.hat)!, lang)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <label>{t('account.onboarding.fur')}</label>
              <div className="ob-colors">
                {FUR_COLORS.map((f) => (
                  <button
                    key={f.id}
                    className={`ob-color ${animal.furColor === f.id ? 'on' : ''}`}
                    style={{ background: f.hex || SPECIES_MAP[animal.species].color }}
                    title={lookName('fur', f, lang)}
                    onClick={() => setAnimal({ ...animal, furColor: f.id })}
                  />
                ))}
              </div>
            </div>
            <p className="small muted">{t('account.onboarding.later')}</p>
            {err && <div className="login-error">{err}</div>}
            <div className="grow" />
            <div className="row" style={{ gap: 10 }}>
              <Btn kind="ghost" onClick={() => setStep(1)} disabled={saving}>
                {t('account.onboarding.back')}
              </Btn>
              <Btn kind="pink" className="grow" onClick={finish} disabled={saving}>
                {saving ? t('account.onboarding.saving') : t('account.onboarding.create')}
              </Btn>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ───────────── 玩家档案 ─────────────

export function ProfileScreen() {
  const setScreen = useGame((s) => s.setScreen);
  const account = useAccount((s) => s.account);
  const cached = useAccount((s) => s.cached);
  const status = useAccount((s) => s.status);
  const animal = useProfile((s) => s.animal);
  const [editing, setEditing] = useState(false);
  const [nick, setNick] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  // 删除账号的确认词按界面语言显示（中文“删除账号”、英文“DELETE ACCOUNT”），必须完整输入当前显示的那一个；
  // 发给服务器的确认值仍是原来的“删除账号”（src/account/api.ts，协议不变）
  const tr = useT();
  const lang = useLanguage();
  const confirmWord = tr('prefs.deleteAccount.word');

  useEffect(() => {
    if (status !== 'signedIn') setScreen('home');
  }, [status, setScreen]);
  if (!account) return null;

  const s = account.stats;
  const winRate = s.handsPlayed ? Math.round((s.handsWon / s.handsPlayed) * 100) + '%' : '0%';
  const grid: [string, string | number][] = [
    [tr('account.profile.stat.games'), s.gamesPlayed],
    [tr('account.profile.stat.titles'), s.gamesWon],
    [tr('account.profile.stat.hands'), s.handsPlayed],
    [tr('account.profile.stat.handsWon'), s.handsWon],
    [tr('account.profile.stat.winRate'), winRate],
    [tr('account.profile.stat.folds'), s.folds],
    [tr('account.profile.stat.allIns'), s.allIns],
    [tr('account.profile.stat.biggestPot'), formatChips(s.biggestPot)],
    [tr('account.profile.stat.biggestProfit'), formatChips(s.biggestProfit)],
    [tr('account.profile.stat.bestHand'), s.bestHand >= 0 ? handName(s.bestHand as HandCategory, lang) : '—'],
    [tr('account.profile.stat.totalBet'), formatChips(s.totalBet)],
    [tr('account.profile.stat.totalWon'), formatChips(s.totalWinnings)],
    [tr('account.profile.stat.achievements'), `${Object.keys(account.achievements).length}/${ACHIEVEMENTS.length}`],
    [tr('account.profile.stat.animals'), `${account.unlockedAnimals.length}/${SPECIES.length}`],
    [tr('account.profile.stat.bestStreak'), s.bestStreak],
    [tr('account.profile.stat.online'), s.onlineHands],
  ];

  const saveNick = async () => {
    setBusy(true);
    const e = await submitProfile({ nickname: nick });
    setBusy(false);
    if (e) setErr(e.code === 'nickname' ? nicknameErrorText(e.message) : e.message);
    else {
      setEditing(false);
      setErr(null);
    }
  };

  return (
    <div className="screen side-screen profile-screen">
      <BackButton onClick={() => setScreen('home')} label={tr('account.profile.home')} />
      <div className="panel side-panel">
        <div className="pf-head">
          <Avatar animal={animal} src={account.avatarUrl} size="lg" />
          <div className="grow">
            {editing ? (
              <>
                <div className="row" style={{ gap: 8 }}>
                  <input className="input" autoFocus value={nick} maxLength={NICKNAME_MAX + 4} onChange={(e) => (setNick(e.target.value), setErr(null))} onKeyDown={(e) => e.key === 'Enter' && saveNick()} />
                  <Btn size="sm" onClick={saveNick} disabled={busy || !!nicknameError(nick)}>
                    {tr('account.profile.save')}
                  </Btn>
                  <Btn size="sm" kind="ghost" onClick={() => (setEditing(false), setErr(null))}>
                    {tr('account.profile.cancel')}
                  </Btn>
                </div>
                <div className={`small ${err || nicknameError(nick) ? 'err-text' : 'muted'}`} style={{ marginTop: 4 }}>
                  {err ?? nicknameErrorText(nicknameError(nick)) ?? tr('account.login.nickHint')}
                </div>
              </>
            ) : (
              <h2 className="pf-name">
                {account.nickname}
                <button className="pf-edit" onClick={() => (setNick(account.nickname), setEditing(true))} title={tr('account.profile.editNick')} disabled={cached}>
                  ✎
                </button>
              </h2>
            )}
            <div className="small muted">
              {SPECIES_MAP[animal.species].emoji} {animalName(animal.species, lang)} ·{' '}
              {tr('account.profile.joined', { date: lang === 'zh-CN' ? new Date(account.createdAt).toLocaleDateString('zh-CN') : formatDateTime(account.createdAt, { dateStyle: 'medium' }, lang) })}
            </div>
          </div>
        </div>
        <div className="pf-top">
          <div>
            <div className="pf-lv">Lv. {account.level}</div>
            <div className="small muted">{account.level >= MAX_LEVEL ? tr('account.profile.maxLevel') : tr('account.profile.xp', { n: formatChips(account.xp) })}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="pf-chips">🪙 {formatChips(account.chips)}</div>
            <div className="small muted">{tr('account.profile.virtualChips')}</div>
          </div>
        </div>
        <LevelBar />
        {cached && <div className="pf-cached">{tr('account.profile.cached')}</div>}

        <div className="stat-grid" style={{ margin: '16px 0' }}>
          {grid.map(([k, v]) => (
            <div className="stat" key={k}>
              <b>{v}</b>
              <span>{k}</span>
            </div>
          ))}
        </div>

        {/* 离线缓存可能是旧版本保存的，没有 21 点统计 */}
        <BlackjackStatsGrid s={normalizeBlackjack(s.blackjack)} />
        <BaccaratStatsGrid s={normalizeBaccarat(s.baccarat)} />
        <SlotStatsGrid s={normalizeSlot(s.slot)} />

        <div className="row wrap" style={{ gap: 10 }}>
          <Btn kind="ghost" onClick={() => setScreen('collection')}>
            {tr('account.profile.collection')}
          </Btn>
          <Btn kind="ghost" onClick={() => setScreen('creator')}>
            {tr('account.profile.editLook')}
          </Btn>
        </div>

        <div className="pf-account">
          <div className="small muted">{tr('account.profile.linked')}</div>
          <div className="row wrap" style={{ gap: 10, marginTop: 10 }}>
            <Btn kind="ghost" onClick={() => signOut()}>
              {tr('account.profile.signOut')}
            </Btn>
            <Btn kind="red" size="sm" onClick={() => (setTyped(''), setConfirm(true))} disabled={cached}>
              {tr('prefs.deleteAccount.button')}
            </Btn>
          </div>
        </div>
      </div>

      {confirm && (
        <Modal
          title={tr('prefs.deleteAccount.title')}
          onClose={() => setConfirm(false)}
          actions={
            <>
              <Btn kind="ghost" onClick={() => setConfirm(false)} disabled={busy}>
                {tr('common.cancel')}
              </Btn>
              <Btn
                kind="red"
                disabled={typed.trim() !== confirmWord || busy}
                onClick={async () => {
                  setBusy(true);
                  const ok = await deleteAccount();
                  setBusy(false);
                  if (ok) setConfirm(false);
                }}
              >
                {busy ? tr('prefs.deleteAccount.deleting') : tr('prefs.deleteAccount.confirm')}
              </Btn>
            </>
          }
        >
          <p>
            <Bold text={tr('prefs.deleteAccount.body', { strong: '\u0000' })} bold={tr('prefs.deleteAccount.bodyStrong')} />
          </p>
          <p className="muted small">{tr('prefs.deleteAccount.hint')}</p>
          <div className="field">
            <label>{tr('prefs.deleteAccount.prompt', { word: confirmWord })}</label>
            <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={confirmWord} />
          </div>
        </Modal>
      )}
    </div>
  );
}
