// 挑战动物牌手：对面的狼看牌、思考、开口说话、跟注
// 台词来自游戏真实的台词库；“听它说”使用真实的角色语音系统（设备自带语音合成）
import { useMemo, useState } from 'react';
import { pickLine } from '../../../core/character/dialogue';
import { PERSONALITIES, DIFFICULTY_NAME } from '../../../core/ai/ai';
import { SPECIES_MAP } from '../../../core/player/profile';
import { playDialogue } from '../../../animation/dialoguePlayback';
import { translate, useLanguage, useT } from '../../../i18n';
import { dialogueForLanguage, previewDialogue, useDialoguePacks } from '../../../i18n/dialogue';
import { animalName } from '../../../i18n/names';
import { voice } from '../../../audio/voice';
import { getHomeCast, RIVAL } from '../../../three/scenes/homeCast';
import { Eyebrow, Reveal, StorySection } from '../HomeParts';
import { useHomeActions } from '../homeActions';
import { PremiumButton } from '../PremiumButton';

const SPEAKER = `home-seat-${RIVAL}`;

export function AISection() {
  const a = useHomeActions();
  const wolf = getHomeCast().seats[RIVAL];
  const lang = useLanguage();
  const name = animalName(wolf.species, lang);
  const emoji = SPECIES_MAP[wolf.species].emoji;
  const lines = useMemo(() => {
    const sp = { id: SPEAKER, species: wolf.species, isAI: true };
    return { think: pickLine(sp, 'think', () => 0.4)!, call: pickLine(sp, 'call', () => 0.9, { strength: 'strong' })! };
  }, [wolf.species]);
  const [note, setNote] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const t = useT();
  // 当前语言下的两句示范台词；没有这一句时为 null：不显示气泡、不朗读（不把中文台词给英文玩家，D3）
  useDialoguePacks((s) => s.version); // 英文台词包下载完成后重新显示
  const think = dialogueForLanguage(lines.think.ref, lines.think.text, lang);
  const call = dialogueForLanguage(lines.call.ref, lines.call.text, lang);

  const listen = async () => {
    if (speaking) return;
    setSpeaking(true);
    setNote('');
    try {
      // 当前语言还没有这两句台词：不朗读中文，说明一下（D3）
      // 英文台词包可能还在下载：等它下载完再取句子（不会先说“没有台词”）。
      // 按下载完成时的语言取句子：下载期间切回简体中文就用中文原句，不用点击时的旧语言
      const now = await previewDialogue([lines.think, lines.call]);
      const [thinkLine, callLine] = now.texts;
      const say = (key: string) => translate(now.lang, key);
      const speaker = animalName(wolf.species, now.lang);
      if (thinkLine == null || callLine == null) {
        setNote(say('dialogue.unavailable'));
        return;
      }
      const r1 = await playDialogue(SPEAKER, thinkLine, lines.think.ref, wolf, { name: speaker, bubble: false, withVoice: true });
      if (r1 === 'spoken') await playDialogue(SPEAKER, callLine, lines.call.ref, wolf, { name: speaker, bubble: false, withVoice: true });
      if (r1 === 'off') setNote(say('home.ai.voiceOff'));
      else if (r1 === 'text-only') setNote(say(voice.status() === 'ok' ? 'home.ai.tapAgain' : 'home.ai.noVoice'));
    } finally {
      setSpeaking(false);
    }
  };

  return (
    <StorySection id="ai" label={t('home.hero.ai')}>
      <div className="story-copy story-left story-top">
        <Reveal at={0.02} out={0.38} span={0.06}>
          <Eyebrow n="05">PLAY AGAINST THE CLUB</Eyebrow>
          <h2 className="story-title">{t('home.ai.title')}</h2>
        </Reveal>
        <Reveal at={0.1} out={0.38} span={0.06} as="p" className="story-text">
          {t('home.ai.text', { p: Object.keys(PERSONALITIES).length, d: Object.keys(DIFFICULTY_NAME).length })}
        </Reveal>
      </div>
      <div className="ai-dialogue" aria-live="off">
        {think !== null && (
          <Reveal at={0.44} out={0.62} span={0.04} className="ai-bubble">
            <span className="ai-speaker">
              {emoji} {name}
            </span>
            {think}
          </Reveal>
        )}
        <Reveal at={0.64} span={0.03} className="ai-action">
          {t('home.ai.action', { who: `${emoji} ${name}` })}
        </Reveal>
        {call !== null && (
          <Reveal at={0.67} span={0.04} className="ai-bubble">
            <span className="ai-speaker">
              {emoji} {name}
            </span>
            {call}
          </Reveal>
        )}
      </div>
      <div className="story-copy story-left ai-cta">
        <Reveal at={0.74} span={0.08}>
          <div className="story-cta">
            <PremiumButton variant="primary" onClick={a.aiMode}>
              {t('home.ai.challenge')}
            </PremiumButton>
            <PremiumButton variant="secondary" onClick={listen} disabled={speaking}>
              {speaking ? t('home.ai.speaking') : t('home.ai.listen', { name })}
            </PremiumButton>
          </div>
          {note && <p className="story-note">{note}</p>}
        </Reveal>
      </div>
    </StorySection>
  );
}
