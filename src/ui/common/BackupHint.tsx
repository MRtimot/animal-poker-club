// 游客的存档备份提醒（首页 / 大厅底部的小卡片，不是弹窗、不挡牌桌）。
// 只在几个值得保护的时刻各提醒一次：第一次升级、收集到稀有以上的藏品、圣诞收藏完成四分之一。
// 同时向浏览器申请持久存储（玩家已经有进度时才申请）。不上传任何东西。
import { useEffect, useState } from 'react';
import { useGame } from '../../store/gameStore';
import { isAccountMode, useProfile } from '../../store/profileStore';
import { useAccount } from '../../store/accountStore';
import { useCollection, ownedAll, TOTAL_ITEMS } from '../../store/collectionStore';
import { useSettings } from '../../store/settingsStore';
import { useSeason } from '../../store/seasonStore';
import { useGameNotice } from '../../privacy/gameNotice';
import { useConsent } from '../../privacy/consent';
import { exportSave } from '../../save/saveFile';
import { dismissHints, dueMoment, readHints, reachedMoments, requestPersistence } from '../../save/backupHints';
import { playTotals } from '../../progress/progression';
import { isPC } from '../../utils/pc';
import { useT } from '../../i18n';

const HINT_SCREENS = new Set(['home', 'quick']);
/** 进入首页 / 大厅后稍等一下再出现（不和页面转场、欢迎提示挤在一起） */
const SHOW_DELAY = 1800;

export function BackupHintLayer() {
  const screen = useGame((s) => s.screen);
  const guest = useAccount((s) => s.status === 'guest');
  const xp = useProfile((s) => s.xp);
  const played = useProfile((s) => playTotals(s.stats).played);
  const save = useCollection((s) => s.save);
  const notice = useGameNotice();
  const season = useSeason();
  const introSeen = useSettings((s) => s.seasonIntroSeen);
  const consent = useConsent((s) => s.consent);
  const [rev, setRev] = useState(0);
  const [armed, setArmed] = useState(false);
  const t = useT();

  // 有进度之后申请持久存储（每次打开页面最多一次；登录玩家的进度在服务器上，不需要）
  useEffect(() => {
    if (guest && !isAccountMode() && (xp > 0 || played > 0)) void requestPersistence();
  }, [guest, xp, played]);

  // 其他首次出现的说明（游戏说明、节日欢迎页、电脑版的存储说明条）都结束之后才提醒
  const quiet = notice.acknowledged && notice.loaderGone && (!season.config || introSeen === season.key) && (!isPC() || !!consent);
  const onScreen = HINT_SCREENS.has(screen);
  useEffect(() => {
    setArmed(false);
    if (!onScreen || !quiet) return;
    const t = window.setTimeout(() => setArmed(true), SHOW_DELAY);
    return () => window.clearTimeout(t);
  }, [screen, onScreen, quiet]);

  if (!guest || isAccountMode() || !onScreen || !armed) return null;
  const reached = reachedMoments(xp, ownedAll(save), TOTAL_ITEMS);
  const due = dueMoment(reached, readHints());
  void rev;
  if (!due) return null;

  const close = (forever = false) => {
    dismissHints(reached, forever);
    setRev((r) => r + 1);
  };
  const doExport = () => {
    exportSave();
    useGame.getState().toast(t('status.backup.exported'), 'success');
    setRev((r) => r + 1);
  };

  return (
    <section className="backup-hint" role="region" aria-label={t('status.backup.region')}>
      <div className="bh-icon" aria-hidden>
        💾
      </div>
      <div className="bh-body">
        <b>{t(`status.backup.${due}`)}</b>
        <p>{t('status.backup.body')}</p>
        <div className="bh-actions">
          <button type="button" className="bh-btn primary" onClick={doExport}>
            {t('status.backup.export')}
          </button>
          <button type="button" className="bh-btn" onClick={() => close()}>
            {t('status.backup.later')}
          </button>
          <button type="button" className="bh-btn quiet" onClick={() => close(true)}>
            {t('status.backup.never')}
          </button>
        </div>
      </div>
    </section>
  );
}
