// 认识你的对手：动物依次登场（3D 舞台），文字介绍来自游戏里真实的性格与声音档案
import { SPECIES_MAP } from '../../../core/player/profile';
import { PERSONALITIES_BY_SPECIES, VOICE_PROFILES } from '../../../core/character/voice';
import { isSpeciesUnlocked, levelFromXp } from '../../../progress/progression';
import { useLanguage, useT } from '../../../i18n';
import { unlockLabel } from '../../common/gameText';
import { EN_SPECIES_PROFILE, animalName } from '../../../i18n/names';
import { useProfile } from '../../../store/profileStore';
import { FEATURED_SPECIES } from '../homeTimeline';
import { Eyebrow, Reveal, StorySection } from '../HomeParts';
import { useHomeActions } from '../homeActions';
import { PremiumButton } from '../PremiumButton';

const N = FEATURED_SPECIES.length;

export function AnimalsSection() {
  const a = useHomeActions();
  const xp = useProfile((s) => s.xp);
  const achievements = useProfile((s) => s.achievements);
  const level = levelFromXp(xp);
  const t = useT();
  const lang = useLanguage();
  return (
    <StorySection id="animals" label={t('home.animals.label')}>
      <div className="story-copy story-center story-top">
        <Reveal at={0.005} out={0.07} span={0.025}>
          <Eyebrow n="02">MEET THE PLAYERS</Eyebrow>
          <h2 className="story-title">{t('home.animals.title')}</h2>
        </Reveal>
      </div>
      {FEATURED_SPECIES.map((sp, i) => {
        const persona = PERSONALITIES_BY_SPECIES[sp];
        const voice = VOICE_PROFILES[sp];
        const info = SPECIES_MAP[sp];
        // 英文介绍（首页出场的 5 只都有，测试保证）；中文仍用原来的性格与声音档案
        const enText = lang === 'en' ? EN_SPECIES_PROFILE[sp] : undefined;
        const unlocked = isSpeciesUnlocked(sp, level, achievements);
        const seg = 1 / N;
        const t0 = i * seg;
        return (
          <div key={sp} className="animal-card">
            <Reveal at={t0 + seg * 0.42} out={t0 + seg * 0.82} span={seg * 0.1} className="animal-index">
              {String(i + 1).padStart(2, '0')} / {String(N).padStart(2, '0')}
            </Reveal>
            <Reveal at={t0 + seg * 0.45} out={t0 + seg * 0.82} span={seg * 0.12} as="h3" className="animal-name">
              {lang === 'en' ? animalName(sp, lang) : persona.name}
            </Reveal>
            <Reveal at={t0 + seg * 0.52} out={t0 + seg * 0.82} span={seg * 0.12} className="animal-traits">
              {(enText?.traits ?? persona.personalityTraits).join(' · ')}
            </Reveal>
            <Reveal at={t0 + seg * 0.58} out={t0 + seg * 0.82} span={seg * 0.12} as="p" className="animal-desc">
              {t('home.animals.desc', { desc: enText?.desc ?? info.desc, style: enText?.style ?? persona.pokerStyle })}
            </Reveal>
            <Reveal at={t0 + seg * 0.64} out={t0 + seg * 0.82} span={seg * 0.12} className="animal-meta">
              {/* 口头禅是角色台词：英文台词完成之前，英文界面不显示中文台词（D3） */}
              {lang === 'zh-CN' && <span className="animal-quote">“{persona.catchphrases[0]}”</span>}
              <span className="animal-voice">{t('home.animals.voice', { tone: enText?.tone ?? voice.personality.tone })}</span>
              <span className={`animal-lock ${unlocked ? 'ok' : ''}`}>{unlocked ? t('home.animals.available') : unlockLabel(sp, lang)}</span>
            </Reveal>
            {i === N - 1 && (
              <Reveal at={t0 + seg * 0.7} out={t0 + seg * 0.84} span={seg * 0.1} className="animal-cta">
                <PremiumButton variant="secondary" onClick={a.creator}>
                  {t('home.animals.create')}
                </PremiumButton>
              </Reveal>
            )}
          </div>
        );
      })}
    </StorySection>
  );
}
