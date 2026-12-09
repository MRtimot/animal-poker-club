// Cookie 与本机存储：电脑版底部的说明条 + 设置面板。
// 说明条不遮挡游戏（牌局中不显示），做出选择后不再出现；之后可以在首页页脚或设置里重新打开。
import { useEffect, useState } from 'react';
import { saveConsent, useConsent } from '../../privacy/consent';
import { useGame } from '../../store/gameStore';
import { useIsPC } from '../../utils/pc';
import { Btn, Modal } from '../common/ui';
import { useGameNoticeOpen } from '../notice/GameNotice';
import { useLanguage, useT } from '../../i18n';

/** 必要的存储（名称与说明在词典 status.consent.item） */
const ESSENTIAL = ['session', 'room', 'profile', 'collection', 'backup', 'account', 'choice', 'notice'] as const;

function ConsentBanner() {
  const open = useConsent((s) => s.openSettings);
  const t = useT();
  return (
    <section className="consent-bar" role="region" aria-label={t('status.consent.title')}>
      <div className="consent-text">
        <b>{t('status.consent.title')}</b>
        <span>
          {t('status.consent.barBefore')}
          <strong>{t('status.consent.barStrong')}</strong>
          {t('status.consent.barAfter')}{' '}
          {t('status.consent.barPrefs')}
        </span>
      </div>
      <div className="consent-actions">
        <button type="button" className="consent-link" onClick={open}>
          {t('status.consent.manage')}
        </button>
        <Btn kind="ghost" onClick={() => saveConsent({ preferences: false })}>
          {t('status.consent.essentialOnly')}
        </Btn>
        <Btn onClick={() => saveConsent({ preferences: true })}>{t('status.consent.acceptAll')}</Btn>
      </div>
    </section>
  );
}

function ConsentSettings() {
  const consent = useConsent((s) => s.consent);
  const close = useConsent((s) => s.closeSettings);
  const t = useT();
  const lang = useLanguage();
  const [prefs, setPrefs] = useState(consent ? consent.preferences : true);
  useEffect(() => setPrefs(consent ? consent.preferences : true), [consent]);
  return (
    <Modal
      title={t('status.consent.settingsTitle')}
      onClose={close}
      width={620}
      actions={
        <>
          <Btn kind="ghost" onClick={() => saveConsent({ preferences: false })}>
            {t('status.consent.essentialOnly')}
          </Btn>
          <Btn onClick={() => saveConsent({ preferences: prefs })}>{t('status.consent.save')}</Btn>
        </>
      }
    >
      <div className="consent-cats">
        <div className="consent-cat">
          <div className="consent-cat-head">
            <div>
              <b>{t('status.consent.essential')}</b>
              <small>{t('status.consent.essentialNote')}</small>
            </div>
            <span className="consent-pill on">{t('status.consent.alwaysOn')}</span>
          </div>
          <ul>
            {ESSENTIAL.map((k) => (
              <li key={k}>
                <span>{t(`status.consent.item.${k}.name`)}</span>
                <small>{t(`status.consent.item.${k}.desc`)}</small>
              </li>
            ))}
          </ul>
        </div>
        <label className="consent-cat consent-cat-toggle">
          <div className="consent-cat-head">
            <div>
              <b>{t('status.consent.prefs')}</b>
              <small>{t('status.consent.prefsNote')}</small>
            </div>
            <input type="checkbox" role="switch" checked={prefs} onChange={(e) => setPrefs(e.target.checked)} aria-label={t('status.consent.prefsLabel')} />
          </div>
        </label>
        <div className="consent-cat consent-cat-off">
          <div className="consent-cat-head">
            <div>
              <b>{t('status.consent.analytics')}</b>
              <small>{t('status.consent.analyticsNote')}</small>
            </div>
            <span className="consent-pill">{t('status.consent.notUsed')}</span>
          </div>
        </div>
        {consent && <p className="consent-when">{t('status.consent.lastSaved', { time: new Date(consent.timestamp).toLocaleString(lang) })}</p>}
      </div>
    </Modal>
  );
}

/** 挂在应用最外层：电脑版、还没做出选择、不在牌局中时显示说明条；设置面板可从页脚 / 设置页打开 */
export function ConsentLayer() {
  const pc = useIsPC();
  const consent = useConsent((s) => s.consent);
  const settingsOpen = useConsent((s) => s.settingsOpen);
  const screen = useGame((s) => s.screen);
  // 游戏说明显示时先不出现说明条（不叠在一起），点“继续”后再出现
  const noticeOpen = useGameNoticeOpen();
  return (
    <>
      {/* 设置面板打开时说明条留在下面（被遮罩盖住），关闭后焦点能回到“管理偏好”按钮 */}
      {pc && !consent && screen !== 'game' && !noticeOpen && <ConsentBanner />}
      {settingsOpen && <ConsentSettings />}
    </>
  );
}
