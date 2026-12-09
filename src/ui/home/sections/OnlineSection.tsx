// 和朋友一起上桌：3D 牌桌上朋友们一个个入座；按钮连接真实的创建 / 加入房间
import { SPECIES_MAP } from '../../../core/player/profile';
import { MAX_ROOM_PLAYERS } from '../../../core/protocol';
import { ROOM_CODE_LENGTH } from '../../../core/utils/random';
import { JOIN_AT, SEAT_SPECIES } from '../../../three/scenes/homeCast';
import { Eyebrow, Reveal, StorySection } from '../HomeParts';
import { useHomeActions } from '../homeActions';
import { PremiumButton } from '../PremiumButton';
import { useLanguage, useT, type MessageKey } from '../../../i18n';
import { animalName } from '../../../i18n/names';

const STEPS: MessageKey[] = ['home.online.step1', 'home.online.step2', 'home.online.step3', 'home.online.step4'];

export function OnlineSection() {
  const a = useHomeActions();
  const joins = Object.entries(JOIN_AT).sort((x, y) => x[1] - y[1]);
  const t = useT();
  const lang = useLanguage();
  return (
    <StorySection id="online" label={t('home.online.label')}>
      <div className="story-copy story-left story-top">
        <Reveal at={0.02} out={0.66} span={0.06}>
          <Eyebrow n="04">PLAY TOGETHER</Eyebrow>
          <h2 className="story-title">{t('home.online.title')}</h2>
        </Reveal>
        <ol className="online-steps">
          {STEPS.map((k, i) => (
            <Reveal key={k} as="li" at={0.08 + i * 0.07} out={0.66} span={0.05}>
              <span className="online-step-n">{i + 1}</span>
              {t(k, { n: ROOM_CODE_LENGTH })}
            </Reveal>
          ))}
        </ol>
      </div>
      <div className="online-side">
        <Reveal at={0.14} out={0.66} span={0.05} className="room-code">
          <span className="room-code-label">{t('home.online.codeLabel')}</span>
          <span className="room-code-value">K7Q2PX</span>
          <span className="room-code-note">{t('home.online.example')}</span>
        </Reveal>
        <div className="join-feed" aria-hidden>
          {joins.map(([k, at]) => {
            const id = SEAT_SPECIES[Number(k)];
            const sp = SPECIES_MAP[id];
            return (
              <Reveal key={k} at={at} out={0.66} span={0.03} className="join-item">
                <span className="join-emoji">{sp.emoji}</span>
                {t('home.online.joined', { name: animalName(id, lang) })}
              </Reveal>
            );
          })}
        </div>
      </div>
      <div className="story-copy story-center story-low">
        <Reveal at={0.7} span={0.08}>
          <h2 className="story-title story-title-xl">{t('home.online.title2')}</h2>
        </Reveal>
        <Reveal at={0.78} span={0.08}>
          <p className="story-text">
            {t('home.online.note', { max: MAX_ROOM_PLAYERS })}
          </p>
          <div className="story-cta">
            <PremiumButton variant="primary" onClick={a.createRoom}>
              {t('home.online.create')}
            </PremiumButton>
            <PremiumButton variant="secondary" onClick={a.joinRoom}>
              {t('home.online.join')}
            </PremiumButton>
          </div>
        </Reveal>
      </div>
    </StorySection>
  );
}
