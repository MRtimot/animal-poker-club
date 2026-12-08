// 电脑版加载页：进入俱乐部的第一幕（只在电脑版使用；手机与平板使用 MobileLoader，流程相同、画面不同）
// 结构与样式和 index.html 里的启动画面完全相同（样式内联在 index.html），React 启动后无缝接管：
// 入场动画按页面打开以来的时间继续播放，不会重新开始。
// 进度只在真实的启动步骤完成时增加（见 boot.ts）；就绪后进度线走到 100%，标志淡出，背景褪去，露出 3D 俱乐部。
import type { CSSProperties } from 'react';
import { SeasonLoaderBackdrop, SeasonLoaderBadge } from './SeasonLoaderLayer';
import { useLoaderFlow } from './useLoaderFlow';
import { useLanguage, useT } from '../../i18n';

export { releaseHomeIntro } from './useLoaderFlow';

/** 标题入场动画结束的时间（与 index.html 中 .apl-title 的延迟 + 时长一致），从页面打开算起 */
const TITLE_IN_END_MS = 220 + 1300;

export function PremiumLoader({ onReady }: { onReady: () => void }) {
  const f = useLoaderFlow(onReady, TITLE_IN_END_MS);
  const t = useT();
  // 英文：标题本身就是英文，上方重复的英文小标题与“创始人”标签不显示（D4）；与 index.html 的首屏一致
  const en = useLanguage() === 'en';
  if (f.gone) return null;
  const { label, shown, started, stalled, finishing } = f;

  return (
    <div
      ref={f.rootRef}
      className={`apl${f.exiting ? ' exiting' : ''}`}
      style={{ '--apl-t': f.offset } as CSSProperties}
      aria-busy={f.loading}
      onTransitionEnd={f.onRootTransitionEnd}
    >
      <div className="apl-layer apl-room" aria-hidden />
      <div className="apl-layer apl-lamp" aria-hidden />
      <div className="apl-layer apl-sweep" aria-hidden />
      <div className="apl-layer apl-dust" aria-hidden />
      <div className="apl-layer apl-vignette" aria-hidden />
      <SeasonLoaderBackdrop />
      <div className="apl-center">
        {!en && (
          <div className="apl-eyebrow" aria-hidden>
            <i />
            ANIMAL POKER CLUB
            <i />
          </div>
        )}
        <h1 className="apl-title" onAnimationEnd={f.onTitleAnimationEnd}>
          {t('brand.name')}
        </h1>
        <SeasonLoaderBadge />
        <div className="apl-suit" aria-hidden>
          ♠
        </div>
        <div className="apl-meter">
          <div
            className="apl-track"
            role="progressbar"
            aria-label={t('loading.progress')}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={started ? shown : undefined}
            aria-valuetext={started ? `${shown}%${en ? ', ' : '，'}${label}` : label}
          >
            <i
              className={`apl-fill${finishing ? ' done' : ''}`}
              style={{ '--apl-f': shown / 100 } as CSSProperties}
              onTransitionEnd={f.onFillTransitionEnd}
            />
            {f.loading && !stalled && <i className="apl-scan" />}
          </div>
          <div className={`apl-pct${started ? '' : ' none'}`} style={{ '--apl-p': shown } as CSSProperties} aria-hidden />
          {stalled ? (
            <div className="apl-error" role="alert">
              <p>{t('loading.stalled')}</p>
              <div className="apl-actions">
                <button type="button" className="apl-btn" onClick={f.retry} autoFocus>
                  {t('common.retry')}
                </button>
                <button type="button" className="apl-btn ghost" onClick={f.skip}>
                  {t('loading.skip')}
                </button>
              </div>
            </div>
          ) : (
            <div className="apl-status" aria-live="polite">
              {label}
            </div>
          )}
        </div>
      </div>
      <div className="apl-notice" role="note" aria-label={t('loading.notice')}>
        <span aria-hidden>VIRTUAL GAME • FOR ENTERTAINMENT ONLY</span>
        <span aria-hidden>{en ? 'NO REAL-MONEY GAMBLING' : `${t('loading.noticeLine')} · NO REAL-MONEY GAMBLING`}</span>
      </div>
      <div className="apl-credits" aria-hidden>
        {!en && <b>{t('loading.founder')}</b>} T · Founder of APEX<span>·</span>
        <b>{t('loading.tester')}</b> 熊
      </div>
    </div>
  );
}
