// 结尾高潮 + 页脚
import { Reveal, StorySection } from '../HomeParts';
import { useHomeActions } from '../homeActions';
import { PremiumButton } from '../PremiumButton';
import { useConsent } from '../../../privacy/consent';
import { useIsPC } from '../../../utils/pc';
import { useLanguage, useT, type MessageKey } from '../../../i18n';
import { TESTER_NAME } from '../../../i18n/names';

export function FinalCTASection() {
  const a = useHomeActions();
  const t = useT();
  return (
    <StorySection id="cta" label={t('common.play')}>
      <div className="story-copy story-center final-copy">
        <Reveal at={0.12} span={0.12}>
          <h2 className="story-title final-title">{t('home.final.title')}</h2>
        </Reveal>
        <Reveal at={0.24} span={0.12}>
          <p className="story-text final-sub">{t('home.final.sub')}</p>
        </Reveal>
        <Reveal at={0.34} span={0.12}>
          <div className="story-cta">
            <PremiumButton variant="primary" size="lg" onClick={a.play}>
              {t('common.play')}
            </PremiumButton>
            <PremiumButton variant="secondary" size="lg" onClick={a.createRoom}>
              {t('home.online.create')}
            </PremiumButton>
          </div>
        </Reveal>
        <Reveal at={0.44} span={0.12}>
          <div className="home-modes">
          <button type="button" className="home-bj" onClick={a.blackjack}>
            <span className="home-bj-suit" aria-hidden>
              ♠
            </span>
            <span className="home-bj-text">
              <b>BLACKJACK 21</b>
              <small>READ THE DEALER · PLAY YOUR HAND · BEAT 21</small>
            </span>
            <span className="home-bj-go">PLAY BLACKJACK →</span>
          </button>
          <button type="button" className="home-bj home-bac" onClick={a.baccarat}>
            <span className="home-bj-suit" aria-hidden>
              ♦
            </span>
            <span className="home-bj-text">
              <b>BACCARAT</b>
              <small>CLASSIC PUNTO BANCO · PLAYER OR BANKER</small>
            </span>
            <span className="home-bj-go">PLAY BACCARAT →</span>
          </button>
          <button type="button" className="home-bj home-slot" onClick={a.slots}>
            <span className="home-bj-suit" aria-hidden>
              ♣
            </span>
            <span className="home-bj-text">
              <b>SLOT MACHINE</b>
              <small>FIVE UNIQUE MACHINES · VIRTUAL COINS ONLY</small>
            </span>
            <span className="home-bj-go">ENTER SLOT HUB →</span>
          </button>
          </div>
        </Reveal>
      </div>
    </StorySection>
  );
}

export function HomeFooter() {
  const a = useHomeActions();
  const pc = useIsPC();
  const t = useT();
  const en = useLanguage() === 'en';
  const links: [MessageKey, () => void][] = [
    ['common.play', a.play],
    ['home.footer.onlineRooms', a.createRoom],
    ['home.hero.ai', a.aiMode],
    ['game.mode.blackjack-21', a.blackjack],
    ['game.mode.baccarat', a.baccarat],
    ['game.mode.slot-machine', a.slots],
    ['common.creator', a.creator],
    ['common.collection', a.collection],
    ['common.rules', a.rules],
    ['common.settings', a.settings],
  ];
  return (
    <footer className="home-footer">
      <div className="hf-brand">
        <div className="hf-logo">{t('brand.name')}</div>
        {/* 英文界面：品牌名已经是英文，不重复（D4） */}
        {!en && <div className="hf-en">ANIMAL POKER CLUB</div>}
      </div>
      <nav className="hf-links" aria-label={t('home.footer.nav')}>
        {links.map(([k, fn]) => (
          <button key={k} type="button" onClick={fn}>
            {t(k)}
          </button>
        ))}
      </nav>
      <div className="hf-credits">
        {t('home.footer.credits')} <span aria-hidden>·</span> {t('home.footer.tester', { name: TESTER_NAME })}
      </div>
      <div className="hf-legal">
        {t('home.footer.legal')}
        {pc && (
          <>
            {' · '}
            <button type="button" className="hf-cookie" onClick={() => useConsent.getState().openSettings()}>
              {t('home.footer.cookie')}
            </button>
          </>
        )}
      </div>
      <div className="hf-copy">© 2026 Animal Poker Club</div>
    </footer>
  );
}
