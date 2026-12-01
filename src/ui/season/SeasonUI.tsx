// 节日季的界面小部件：季节徽章、每一季第一次进入时的欢迎页。
// 欢迎页只在“游戏说明”确认之后、首页 / 模式选择时出现，每一季只出现一次；
// 里面始终带着虚拟游戏声明（节日主题不能盖住产品定位），也不是任何法律认证。
import { useEffect, useRef } from 'react';
import { useSeason } from '../../store/seasonStore';
import { useSettings } from '../../store/settingsStore';
import { useGame } from '../../store/gameStore';
import { useGameNotice } from '../../privacy/gameNotice';
import { sound } from '../../audio/sound';

export function SeasonBadge({ compact = false, className = '' }: { compact?: boolean; className?: string }) {
  const config = useSeason((s) => s.config);
  if (!config) return null;
  return (
    <span className={`season-badge${compact ? ' compact' : ''}${className ? ` ${className}` : ''}`} role="note" aria-label={config.name}>
      <span aria-hidden>🎄</span>
      <span className="sb-en">{compact ? config.name : config.en}</span>
    </span>
  );
}

/** 节日季中文副标题（不是节日季时返回 null，调用处保持原文） */
export function useSeasonCopy(): { hero: string; room: string } | null {
  const active = useSeason((s) => s.active);
  if (active !== 'christmas') return null;
  return { hero: '圣诞夜，俱乐部为你留了一个位子。', room: '🎄 圣诞牌桌' };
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
            <span className="gnx-title-en">CHRISTMAS AT THE CLUB</span>
            <span className="gnx-title-zh">俱乐部的圣诞夜</span>
          </h2>
          <div id="xmas-intro-desc">
            <p className="gnx-lead">
              俱乐部换上了节日的样子：窗外下着雪，圣诞树亮着，动物们穿上了圣诞装，牌桌、老虎机和音乐都进入了冬夜。
              <span className="gnx-en">The Club has been transformed for the holiday season.</span>
            </p>
            <p className="gnx-body">节日主题只改变画面、声音、台词与装扮，牌局规则、随机数、派彩与胜率完全不变。可以在“设置 → 节日主题”里随时关闭。</p>
          </div>
          <div className="xmas-intro-notice" role="note">
            VIRTUAL GAME • FOR ENTERTAINMENT ONLY • NO REAL-MONEY GAMBLING
            <small>虚拟游戏 · 仅供娱乐 · 不涉及真钱赌博</small>
          </div>
        </div>
        <div className="gnx-actions">
          <button ref={btn} type="button" className="gnx-btn" onClick={close}>
            进入圣诞俱乐部 <span aria-hidden>·</span> <span className="gnx-btn-en">ENTER THE CHRISTMAS CLUB</span>
          </button>
        </div>
      </div>
    </div>
  );
}
