// 第一屏：品牌、标题、两个主要按钮、创始人与测试员致谢、向下探索提示
import { AccountChip } from '../../account/AccountScreens';
import { useSeasonCopy } from '../../season/SeasonUI';
import { PremiumButton } from '../PremiumButton';
import { Reveal, StorySection } from '../HomeParts';
import { useHomeActions } from '../homeActions';
import { useIsPC } from '../../../utils/pc';
import { useLanguage, useT } from '../../../i18n';
import { modeName } from '../../common/gameText';
import { TESTER_NAME } from '../../../i18n/names';

export function HeroSection() {
  const a = useHomeActions();
  // 电脑版：在主按钮下方提供三个直达入口（移动端保持原样）
  const pc = useIsPC();
  const season = useSeasonCopy();
  const t = useT();
  const lang = useLanguage();
  const en = lang === 'en';
  return (
    <StorySection id="hero" label={t('nav.top')}>
      <div className="hero-copy">
        {/* 开场：标题与按钮依次出现（CSS 开场动画）；向下滚动时向上移动并淡出（时间轴） */}
        <Reveal at={0} out={0.04} span={0.3} className="hero-exit hero-exit-1">
          {/* 英文界面：标题本身就是英文，不再重复英文眉题（D4） */}
          {!en && (
            <div className="hero-in hero-in-1 eyebrow hero-eyebrow">
              <span className="eyebrow-line" aria-hidden />
              ANIMAL POKER CLUB
            </div>
          )}
          <h1 className="hero-title hero-in hero-in-2">{t('brand.name')}</h1>
          {season && (
            <div className="hero-season hero-in hero-in-2" aria-label={t('home.hero.season')}>
              <i aria-hidden>❄</i> CHRISTMAS SEASON <i aria-hidden>❄</i>
            </div>
          )}
        </Reveal>
        <Reveal at={0} out={0.08} span={0.3} className="hero-exit hero-exit-2">
          <p className="hero-sub hero-in hero-in-3">{season?.hero ?? t('brand.tagline')}</p>
          <p className="hero-note hero-in hero-in-3">{t('home.hero.note')}</p>
        </Reveal>
        <Reveal at={0} out={0.12} span={0.3} className="hero-exit hero-exit-3">
          <div className="hero-cta hero-in hero-in-4">
            <PremiumButton variant="primary" size="lg" onClick={a.play}>
              {a.resume ? t('home.hero.resume', { mode: modeName(a.resume, lang) }) : t('common.play')}
            </PremiumButton>
            <PremiumButton variant="secondary" size="lg" onClick={() => a.scrollTo('table')}>
              {t('home.hero.explore')}
            </PremiumButton>
          </div>
          {pc && (
            <nav className="hero-quick hero-in hero-in-4" aria-label={t('home.hero.quick')}>
              <button type="button" onClick={a.createRoom}>
                <span aria-hidden>🌐</span>{t('home.hero.online')}
              </button>
              <button type="button" onClick={a.aiMode}>
                <span aria-hidden>🤖</span>{t('home.hero.ai')}
              </button>
              <button type="button" onClick={() => a.scrollTo('animals')}>
                <span aria-hidden>🐾</span>{t('home.hero.animals')}
              </button>
            </nav>
          )}
          <div className="hero-credits hero-in hero-in-5">
            <div className="founder-badge">
              <span className="founder-crown">👑</span>
              {/* 英文界面：“Founder of APEX”已经说明身份，不重复“Founder”标签（D4） */}
              {!en && <span className="founder-label">{t('loading.founder')}</span>}
              <span className="founder-name">T</span>
              <span className="founder-title">Founder of APEX</span>
            </div>
            <div className="tester-badge">
              <span className="tester-icon">🧪</span>
              <span className="tester-label">{t('loading.tester')}</span>
              <span className="tester-name">{TESTER_NAME}</span>
            </div>
          </div>
        </Reveal>
      </div>
      <Reveal at={0} out={0.1} span={0.3} className="hero-account hero-exit">
        <div className="hero-in hero-in-5">
          <AccountChip />
        </div>
      </Reveal>
      <Reveal at={0} out={0.01} span={0.06} className="scroll-hint">
        <div className="hero-in hero-in-6">
          <span>{t('home.hero.scroll')}</span>
          <i aria-hidden />
        </div>
      </Reveal>
    </StorySection>
  );
}
