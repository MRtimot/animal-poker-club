// 首页顶部导航：滚动后缩小、背景变为半透明模糊；手机上收进菜单
import { useEffect, useState } from 'react';
import { SeasonBadge } from '../season/SeasonUI';
import type { HomeSectionId } from './homeTimeline';
import { useHomeActions } from './homeActions';
import { PremiumButton } from './PremiumButton';
import { useLanguage, useT, type MessageKey } from '../../i18n';

const LINKS: [MessageKey, HomeSectionId | 'top'][] = [
  ['nav.top', 'top'],
  ['nav.table', 'table'],
  ['nav.animals', 'animals'],
  ['nav.game', 'game'],
  ['nav.online', 'online'],
  ['nav.ai', 'ai'],
];

export function HomeNav() {
  const a = useHomeActions();
  const [menu, setMenu] = useState(false);
  const t = useT();
  // 英文界面：品牌名本身就是英文，下面重复的英文小字不显示（D4）
  const en = useLanguage() === 'en';
  // 菜单打开时按 Esc 关闭
  useEffect(() => {
    if (!menu) return;
    const on = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [menu]);
  const go = (id: HomeSectionId | 'top') => {
    setMenu(false);
    a.scrollTo(id);
  };
  return (
    <header className="home-nav" data-nav>
      <button type="button" className="hn-brand" onClick={() => go('top')} aria-label={t('common.backToTop')}>
        <span className="hn-mark" aria-hidden>
          ♠
        </span>
        <span className="hn-name">
          {t('brand.name')}
          {!en && <small>ANIMAL POKER CLUB</small>}
        </span>
      </button>
      <SeasonBadge compact className="hn-season" />
      <nav className="hn-links" aria-label={t('nav.label')}>
        {LINKS.map(([k, id]) => (
          <button key={id} type="button" data-nav-link={id} onClick={() => go(id)}>
            {t(k)}
          </button>
        ))}
      </nav>
      <div className="hn-right">
        <button type="button" className="hn-icon" onClick={a.rules} title={t('common.rules')} aria-label={t('common.rules')}>
          📖
        </button>
        <button type="button" className="hn-icon" onClick={a.collection} title={t('common.collection')} aria-label={t('common.collection')}>
          📚
        </button>
        <button type="button" className="hn-icon" onClick={a.settings} title={t('common.settings')} aria-label={t('common.settings')}>
          ⚙️
        </button>
        <PremiumButton variant="primary" onClick={a.play}>
          {t('common.play')}
        </PremiumButton>
        <button type="button" className="hn-menu" aria-label={t('common.openMenu')} aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
          <i />
          <i />
        </button>
      </div>
      {menu && (
        <div className="hn-sheet" role="menu">
          {LINKS.map(([k, id]) => (
            <button key={id} type="button" role="menuitem" onClick={() => go(id)}>
              {t(k)}
            </button>
          ))}
          <div className="hn-sheet-sep" />
          {(
            [
              ['common.creator', a.creator],
              ['common.collection', a.collection],
              ['common.rules', a.rules],
              ['common.settings', a.settings],
            ] as const
          ).map(([k, fn]) => (
            <button
              key={k}
              type="button"
              role="menuitem"
              onClick={() => {
                setMenu(false);
                fn();
              }}
            >
              {t(k)}
            </button>
          ))}
        </div>
      )}
    </header>
  );
}
