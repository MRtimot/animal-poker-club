// 进入扑克世界：镜头推向牌桌，公共牌与筹码出现
import { Eyebrow, Reveal, StorySection } from '../HomeParts';
import { useLanguage, useT } from '../../../i18n';

export function TableSection() {
  const t = useT();
  const en = useLanguage() === 'en';
  return (
    <StorySection id="table" label={t('nav.table')}>
      <div className="story-copy story-left">
        <Reveal at={0.04} out={0.36} span={0.08}>
          <Eyebrow n="01">ENTER THE CLUB</Eyebrow>
          <h2 className="story-title">{t('home.table.title')}</h2>
          <p className="story-text">{t('home.table.text')}</p>
        </Reveal>
      </div>
      <div className="story-copy story-center story-low">
        {/* 英文界面：下面的标题已经是 “The table is ready.”，不重复英文眉题（D4） */}
        {!en && (
          <Reveal at={0.62} span={0.1}>
            <Eyebrow>THE TABLE IS READY</Eyebrow>
          </Reveal>
        )}
        <Reveal at={0.7} span={0.1}>
          <h2 className="story-title story-title-xl">{t('home.table.ready')}</h2>
        </Reveal>
        <Reveal at={0.8} span={0.1}>
          <p className="story-text">{t('home.table.start')}</p>
        </Reveal>
      </div>
    </StorySection>
  );
}
