// 游戏说明：第一次进入首页 / 模式选择时出现一次（深色玻璃面板 + 柔和金边），点“继续”后不再出现。
// 只是“这是一款虚拟娱乐游戏”的说明，不是用户协议或法律同意：没有勾选框、没有“同意”字样。
// 另外提供各个模式 / 在线房间页面使用的轻量标识（VirtualTag / OnlineVirtualNote）。
import { Fragment, useEffect, useRef } from 'react';
import { acknowledgeGameNotice, shouldShowGameNotice, useGameNotice } from '../../privacy/gameNotice';
import { useGame } from '../../store/gameStore';
import { translate, useLanguage, useT, type MessageKey } from '../../i18n';
import type { GameMode } from '../../core/gameMode';
import { modeName } from '../common/gameText';
import './notice.css';

/** 简体中文界面里的英文小字：与英文界面同一句（只有一个来源） */
const inEnglish = (key: MessageKey) => translate('en', key);
/** 说明里四种玩法的英文名（原来的写法，简体中文界面显示“德州扑克 Texas Hold’em”） */
const NOTICE_MODES: GameMode[] = ['texas-holdem', 'blackjack-21', 'baccarat', 'slot-machine'];
const MODE_EN: Record<GameMode, string> = { 'texas-holdem': 'Texas Hold’em', 'blackjack-21': 'Blackjack 21', baccarat: 'Baccarat', 'slot-machine': 'Slot Machine' };

/** 说明正在显示（Cookie 说明条等其他底部提示先让开） */
export function useGameNoticeOpen(): boolean {
  const acknowledged = useGameNotice((s) => s.acknowledged);
  const loaderGone = useGameNotice((s) => s.loaderGone);
  const screen = useGame((s) => s.screen);
  return shouldShowGameNotice({ acknowledged, loaderGone }, screen);
}

export function GameNoticeLayer() {
  const open = useGameNoticeOpen();
  return open ? <GameNoticeDialog /> : null;
}

/**
 * 刚出现的一小段时间里不接受“继续”：上一页用 Enter 提交（例如输入昵称后按回车）时，
 * 同一次按键的后续事件会落到刚获得焦点的“继续”上，说明还没被看到就关掉了。
 */
export const NOTICE_ARM_MS = 600;

function GameNoticeDialog() {
  const t = useT();
  const lang = useLanguage();
  const en = lang === 'en';
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const openedAt = useRef(performance.now());
  const onContinue = () => {
    if (performance.now() - openedAt.current < NOTICE_ARM_MS) return;
    acknowledgeGameNotice();
  };

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    btn.current?.focus({ preventScroll: true });
    // 焦点留在说明里（只有一个按钮：Tab / Shift+Tab 都回到“继续”）
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        btn.current?.focus({ preventScroll: true });
      }
    };
    const el = box.current;
    el?.addEventListener('keydown', onKey);
    return () => {
      el?.removeEventListener('keydown', onKey);
      if (prev && prev.isConnected && prev !== document.body) prev.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div className="gnx-backdrop">
      <div ref={box} className="gnx" role="dialog" aria-modal="true" aria-labelledby="gnx-title" aria-describedby="gnx-desc">
        <div className="gnx-scroll">
          <div className="gnx-eyebrow" aria-hidden>
            <i />
            <span>♠</span> ANIMAL POKER CLUB
            <i />
          </div>
          <h2 id="gnx-title" className="gnx-title">
            {/* 原来的大标题就是英文：英文界面只保留它（D4），不再加一行同义的小标题 */}
            <span className="gnx-title-en">GAME NOTICE</span>
            {!en && <span className="gnx-title-zh">{t('status.notice.title')}</span>}
          </h2>

          <div id="gnx-desc">
            <p className="gnx-lead">
              {t('status.notice.leadBefore')}
              <b>{t('status.notice.leadBold')}</b>
              {t('status.notice.leadAfter')}
              {!en && <span className="gnx-en">{inEnglish('status.notice.leadBefore') + inEnglish('status.notice.leadBold') + inEnglish('status.notice.leadAfter')}</span>}
            </p>

            <div className="gnx-modes" aria-label={t('status.notice.modesLabel')}>
              {NOTICE_MODES.map((m, i) => (
                <Fragment key={m}>
                  {i > 0 && <i aria-hidden>•</i>}
                  <span>{en ? MODE_EN[m] : `${modeName(m, lang)} ${MODE_EN[m]}`}</span>
                </Fragment>
              ))}
            </div>

            <p className="gnx-body">
              {t('status.notice.body')}
              {!en && <span className="gnx-en">{inEnglish('status.notice.body')}</span>}
            </p>

            <ul className="gnx-list">
              {(['noBetting', 'noCashOut', 'noRewards'] as const).map((k) => (
                <li key={k}>
                  {t(`status.notice.${k}`)}
                  {!en && <span className="gnx-en">{inEnglish(`status.notice.${k}`)}</span>}
                </li>
              ))}
            </ul>

            <p className="gnx-foot">{en ? t('status.notice.foot') : `${t('status.notice.foot')} · ${inEnglish('status.notice.foot')}`}</p>
          </div>
        </div>
        <div className="gnx-actions">
          <button ref={btn} type="button" className="gnx-btn" onClick={onContinue}>
            {en ? (
              <span className="gnx-btn-en">{t('status.notice.continue').toUpperCase()}</span>
            ) : (
              <>
                {t('status.notice.continue')} <span aria-hidden>·</span> <span className="gnx-btn-en">CONTINUE</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

/** 各模式页面的轻量标识：VIRTUAL GAME · 虚拟金币 · 不涉及真钱赌博 */
export function VirtualTag({ compact = false, className = '' }: { compact?: boolean; className?: string }) {
  const t = useT();
  return (
    <div className={`vtag${compact ? ' compact' : ''}${className ? ` ${className}` : ''}`} role="note" aria-label={t('status.virtualTag.label')}>
      <span className="vtag-en" aria-hidden>
        VIRTUAL GAME
      </span>
      <span className="vtag-sep" aria-hidden />
      <span aria-hidden>{t('status.virtualTag.text')}</span>
    </div>
  );
}

/** 在线房间：多人游戏同样只是虚拟游戏 */
export function OnlineVirtualNote() {
  const t = useT();
  const en = useLanguage() === 'en';
  return (
    <div className="vnote" role="note">
      <div className="vnote-head">
        {!en && <span className="vtag-en">VIRTUAL MULTIPLAYER GAME</span>}
        <b>{t('status.onlineNote.title')}</b>
      </div>
      <p>
        {t('status.onlineNote.body')}
        {!en && <span className="gnx-en">{inEnglish('status.onlineNote.body')}</span>}
      </p>
    </div>
  );
}
