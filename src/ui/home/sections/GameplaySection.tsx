// 开始你的牌局：随着滚动，一手真实规则的德州扑克在 3D 牌桌上发生
// 牌型名称由游戏引擎实时判定（不是写死的文字）
import { useMemo } from 'react';
import { evaluateHand } from '../../../core/poker/handEvaluator';
import { DEMO_HAND } from '../../../three/scenes/homeCast';
import { POT_FINAL } from '../demoHand';
import { useLanguage, useT, type MessageKey } from '../../../i18n';
import { handText } from '../../common/gameText';
import { Eyebrow, Reveal, StorySection } from '../HomeParts';

const ACTIONS: { label: MessageKey; key: string; lit: [number, number][] }[] = [
  { label: 'game.act.fold', key: 'F', lit: [] },
  { label: 'game.act.check', key: 'C', lit: [[0.62, 0.7]] },
  { label: 'game.act.call', key: 'C', lit: [] },
  { label: 'game.act.raise', key: 'R', lit: [[0.42, 0.5]] },
  { label: 'game.act.allIn', key: 'A', lit: [[0.72, 0.8]] },
];

const STEPS: { at: number; out: number; title: MessageKey; text: MessageKey }[] = [
  { at: 0.05, out: 0.25, title: 'home.game.step.deal', text: 'home.game.step.dealText' },
  { at: 0.28, out: 0.4, title: 'home.game.step.flop', text: 'home.game.step.flopText' },
  { at: 0.41, out: 0.6, title: 'home.game.step.bet', text: 'home.game.step.betText' },
  { at: 0.61, out: 0.7, title: 'home.game.step.river', text: 'home.game.step.riverText' },
  { at: 0.71, out: 0.81, title: 'home.game.step.allIn', text: 'home.game.step.allInText' },
];

export function GameplaySection() {
  const t = useT();
  const lang = useLanguage();
  const hero = useMemo(() => evaluateHand([...DEMO_HAND.hero, ...DEMO_HAND.board]), []);
  const rival = useMemo(() => evaluateHand([...DEMO_HAND.rival, ...DEMO_HAND.board]), []);
  return (
    <StorySection id="game" label={t('nav.game')}>
      <div className="story-copy story-left story-top">
        <Reveal at={0.01} out={0.3} span={0.05}>
          <Eyebrow n="03">PLAY THE HAND</Eyebrow>
          <h2 className="story-title">{t('home.game.title')}</h2>
        </Reveal>
      </div>
      <div className="play-steps">
        {STEPS.map((s) => (
          <Reveal key={s.title} at={s.at} out={s.out} span={0.03} className="play-step">
            <div className="play-step-title">{t(s.title)}</div>
            <div className="play-step-text">{t(s.text)}</div>
          </Reveal>
        ))}
        <Reveal at={0.82} out={0.89} span={0.03} className="play-step">
          <div className="play-step-title">{t('home.game.showdown')}</div>
          <div className="play-step-text">{t('home.game.rivalShows', { hand: handText(rival, lang) })}</div>
        </Reveal>
        <Reveal at={0.89} span={0.03} className="play-step play-step-win">
          <div className="play-step-title">{t('home.game.youWin')}</div>
          <div className="play-step-text">
            {t('home.game.winPot', { hand: handText(hero, lang), pot: POT_FINAL.toLocaleString('en-US') })}
          </div>
        </Reveal>
      </div>
      <Reveal at={0.03} out={0.97} span={0.04} className="play-hud">
        <div className="play-pot">
          <span>{t('home.game.pot')}</span>
          <b data-count="pot">300</b>
        </div>
        <div className="play-actions" aria-hidden>
          {ACTIONS.map((x) => (
            <span key={x.label} className="play-action">
              {x.lit.map(([a, b]) => (
                <Reveal key={a} at={a} out={b} span={0.015} as="span" className="play-action-lit" />
              ))}
              <span className="play-action-label">{t(x.label)}</span>
              <kbd>{x.key}</kbd>
            </span>
          ))}
        </div>
        <div className="play-note">{t('home.game.note')}</div>
      </Reveal>
    </StorySection>
  );
}
