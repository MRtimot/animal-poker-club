// 节日季的界面小部件：季节徽章、每一季第一次进入时的欢迎页。
// 欢迎页只在“游戏说明”确认之后、首页 / 模式选择时出现，每一季只出现一次；
// 里面始终带着虚拟游戏声明（节日主题不能盖住产品定位），也不是任何法律认证。
import { useEffect, useRef } from 'react';
import { useSeason } from '../../store/seasonStore';
import { useSettings } from '../../store/settingsStore';
import { useGame } from '../../store/gameStore';
import { useGameNotice } from '../../privacy/gameNotice';
import { sound } from '../../audio/sound';
import { t, useLanguage, useT } from '../../i18n';

export function SeasonBadge({ compact = false, className = '' }: { compact?: boolean; className?: string }) {
  const config = useSeason((s) => s.config);
  const en = useLanguage() === 'en';
  if (!config) return null;
  // 目前只有圣诞季；英文界面用字典里的名字
  const name = en ? t('home.season.name') : config.name;
  return (
    <span className={`season-badge${compact ? ' compact' : ''}${className ? ` ${className}` : ''}`} role="note" aria-label={name}>
      <span aria-hidden>🎄</span>
      <span className="sb-en">{compact ? name : config.en}</span>
    </span>
  );
}

/** 节日季副标题（当前语言；不是节日季时返回 null，调用处保持原文） */
export function useSeasonCopy(): { hero: string; room: string } | null {
  const active = useSeason((s) => s.active);
  const tr = useT();
  if (active !== 'christmas') return null;
  return { hero: tr('home.season.hero'), room: tr('home.season.room') };
}

const INTRO_SCREENS = new Set(['home', 'quick']);
const ARM_MS = 600;

export function SeasonIntroLayer() {
  const season = useSeason();
  const seen = useSettings((s) => s.seasonIntroSeen);
  const notice = useGameNotice();
  const screen = useGame((s) => s.screen);
  const open = !!season.config && seen !== season.key && notice.acknowledged && notice.loaderGone && INTRO_SCREENS.has(screen);
  return open ? <SeasonIntroDialog seasonKey={season.key} /> : null;
}

function SeasonIntroDialog({ seasonKey }: { seasonKey: string }) {
  const btn = useRef<HTMLButtonElement>(null);
  const tr = useT();
  // 英文界面：正文已经是英文，不再重复下面的英文小字（D4）
  const en = useLanguage() === 'en';
  const openedAt = useRef(performance.now());
  const close = () => {
    if (performance.now() - openedAt.current < ARM_MS) return;
    useSettings.getState().set({ seasonIntroSeen: seasonKey });
    sound.play('unlock', 0.2);
  };
  useEffect(() => {
    btn.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="gnx-backdrop xmas-intro-backdrop">
      <div className="gnx xmas-intro" role="dialog" aria-modal="true" aria-labelledby="xmas-intro-title" aria-describedby="xmas-intro-desc">
        <div className="gnx-scroll">
          <div className="gnx-eyebrow" aria-hidden>
            <i />🎄 CHRISTMAS SEASON<i />
          </div>
          <h2 id="xmas-intro-title" className="gnx-title">
            {!en && <span className="gnx-title-en">CHRISTMAS AT THE CLUB</span>}
            <span className="gnx-title-zh">{tr('home.season.introTitle')}</span>
          </h2>
          <div id="xmas-intro-desc">
            <p className="gnx-lead">
              {tr('home.season.introLead')}
              {!en && <span className="gnx-en">The Club has been transformed for the holiday season.</span>}
            </p>
            <p className="gnx-body">{tr('home.season.introBody')}</p>
          </div>
          <div className="xmas-intro-notice" role="note">
            VIRTUAL GAME • FOR ENTERTAINMENT ONLY • NO REAL-MONEY GAMBLING
            {!en && <small>{tr('home.season.introNotice')}</small>}
          </div>
        </div>
        <div className="gnx-actions">
          <button ref={btn} type="button" className="gnx-btn" onClick={close}>
            {tr('home.season.enter')}
            {!en && (
              <>
                {' '}
                <span aria-hidden>·</span> <span className="gnx-btn-en">ENTER THE CHRISTMAS CLUB</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
