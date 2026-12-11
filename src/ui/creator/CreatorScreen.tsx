import { useMemo, useState } from 'react';
import { useGame } from '../../store/gameStore';
import { christmasOutfitFor } from '../../three/season/seasonalLook';
import { useSeason } from '../../store/seasonStore';
import { useProfile } from '../../store/profileStore';
import {
  ACCESSORIES, AnimalConfig, DEFAULT_ANIMAL, EAR_STYLES, EXPRESSIONS, EYEBROWS, EYE_COLORS, FACE_SHAPES, FUR_COLORS,
  GLASSES, HATS, MOUTHS, NAME_IDEAS, OUTFITS, OUTFIT_COLORS, RARITY_COLOR, RARITY_NAME, SPECIES, SPECIES_MAP, randomAnimal, type Species,
} from '../../core/player/profile';
import { isSpeciesUnlocked, levelFromXp, unlockText } from '../../progress/progression';
import { BackButton, Btn, Seg } from '../common/ui';
import type { AnimName } from '../../store/fxStore';
import { net } from '../../net/netClient';
import { sound } from '../../audio/sound';
import { useAccount } from '../../store/accountStore';
import { EMOTIONS, EMOTION_NAME, PERSONALITIES_BY_SPECIES, VOICE_PRESETS, resolveVoiceProfile, type AnimalEmotion, type VoicePresetId } from '../../core/character/voice';
import { DIALOGUE_EVENT_NAME, pickLine, renderDialogue, type DialogueEvent } from '../../core/character/dialogue';
import { PROFANITY_LEVELS, PROFANITY_NAME, SWEAR_PROFILES, type ProfanityLevel } from '../../core/character/profanity';
import { useSettings } from '../../store/settingsStore';
import { planSpeech } from '../../core/character/prosody';
import { playDialogue } from '../../animation/dialoguePlayback';
import { christmasAnimals } from '../../animation/season/christmasAnimalRuntime';
import { CHRISTMAS_EMOTE_LIST } from '../../core/season/christmasEmotes';
import { useCollection, equipped } from '../../store/collectionStore';
import { voice } from '../../audio/voice';
import { CREATOR_SPEAKER } from '../../three/scenes/ShowcaseScenes';
import { nicknameError } from '../../core/account/types';
import { getLanguage, t, useLanguage, useT } from '../../i18n';
import { animalName } from '../../i18n/names';
import { previewDialogue } from '../../i18n/dialogue';
import { EN_NAME_IDEAS } from '../../i18n/messages/look';
import { lookName, nicknameErrorText, personaCatchphrase, personaSpeaking, personaTraits, speciesDesc, unlockLabel, type LookKind } from '../common/gameText';

// 标签名见 account.creator.tab，动作名见 account.creator.anim（中文与原来相同）
type Tab = 'species' | 'look' | 'face' | 'outfit' | 'hat' | 'glasses' | 'acc' | 'voice';
const TABS: Tab[] = ['species', 'look', 'face', 'outfit', 'hat', 'glasses', 'acc', 'voice'];

const PREVIEW_ANIMS = ['wave', 'happy', 'win', 'lose', 'angry', 'surprised', 'nervous', 'allin', 'laugh', 'talk'] as const satisfies readonly AnimName[];

/** 名字建议：中文用原来的 NAME_IDEAS，英文用英文建议（只是建议，玩家取的名字原样保存） */
const nameIdeas = (lang = getLanguage()) => (lang === 'zh-CN' ? NAME_IDEAS : EN_NAME_IDEAS);

export function CreatorScreen({ onAnim }: { onAnim: (a: { name: AnimName; start: number }) => void }) {
  const lang = useLanguage();
  const setScreen = useGame((s) => s.setScreen);
  const toast = useGame((s) => s.toast);
  const name = useProfile((s) => s.name);
  const animal = useProfile((s) => s.animal);
  const setName = useProfile((s) => s.setName);
  const setAnimal = useProfile((s) => s.setAnimal);
  const xmas = useSeason((s) => s.active === 'christmas');
  const save = useProfile((s) => s.saveCharacter);
  const xp = useProfile((s) => s.xp);
  const achievements = useProfile((s) => s.achievements);
  const level = levelFromXp(xp);
  const [tab, setTab] = useState<Tab>('species');
  const signedIn = useAccount((s) => s.status === 'signedIn');
  const tr = useT();

  const patch = (p: Partial<AnimalConfig>) => {
    setAnimal({ ...animal, ...p });
    sound.play('pop');
  };
  const unlockedSpecies = SPECIES.filter((s) => isSpeciesUnlocked(s.id, level, achievements)).map((s) => s.id);

  const options = <T extends string>(list: readonly { id: T; name: string }[], key: keyof AnimalConfig, kind: LookKind) => (
    <Seg options={list.map((o) => ({ value: o.id, label: lookName(kind, o, lang) }))} value={animal[key] as T} onChange={(v) => patch({ [key]: v } as any)} />
  );

  const play = (n: AnimName) => onAnim({ name: n, start: performance.now() / 1000 });
  // 装备的圣诞表情（圣诞收藏里装备；没有装备时不显示）
  const equippedEmote = useCollection((st) => equipped(st.save).emote);
  const xmasEmote = equippedEmote ? CHRISTMAS_EMOTE_LIST.find((e) => e.unlockItem === equippedEmote) : undefined;

  return (
    <>
      <BackButton onClick={() => setScreen('home')} label={tr('account.creator.home')} />
      <div className="preview-name">{name || tr('account.creator.namePrompt')}</div>
      <div className="screen creator">
        <div className="panel creator-left">
          <div className="tabs">
            {TABS.map((id) => (
              <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
                {tr(`account.creator.tab.${id}`)}
              </button>
            ))}
          </div>
          <div className="tab-body">
            {tab === 'species' && (
              <div className="species-grid">
                {SPECIES.map((s) => {
                  const ok = unlockedSpecies.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      className={`species-btn ${animal.species === s.id ? 'on' : ''} ${ok ? '' : 'locked'}`}
                      onClick={() => {
                        if (!ok) {
                          toast(tr('account.creator.lockedToast', { name: lang === 'zh-CN' ? s.name : animalName(s.id, lang), unlock: lang === 'zh-CN' ? unlockText(s.id) : unlockLabel(s.id, lang) }));
                          return;
                        }
                        patch({ species: s.id, furColor: 'default', ears: 'default' });
                        play('wave');
                      }}
                      title={ok ? speciesDesc(s.id, lang) : lang === 'zh-CN' ? unlockText(s.id) : unlockLabel(s.id, lang)}
                    >
                      {!ok && <span className="lock">🔒</span>}
                      <span className="e">{s.emoji}</span>
                      <span className="n">{animalName(s.id, lang)}</span>
                      <span className="r" style={{ color: RARITY_COLOR[s.rarity] }}>
                        {lookName('rarity', { id: s.rarity, name: RARITY_NAME[s.rarity] }, lang)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {tab === 'look' && (
              <>
                <div className="field">
                  <label>{tr('account.creator.fur')}</label>
                  <div className="swatches">
                    {FUR_COLORS.map((f) => (
                      <div key={f.id}>
                        <div
                          className={`swatch ${animal.furColor === f.id ? 'on' : ''}`}
                          style={{ background: f.hex || `conic-gradient(${SPECIES_MAP[animal.species].color} 0 50%, #fff 0)` }}
                          onClick={() => patch({ furColor: f.id })}
                          title={lookName('fur', f, lang)}
                        />
                        <div className="swatch-label">{lookName('fur', f, lang)}</div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="field">
                  <label>{tr('account.creator.eyeColor')}</label>
                  <div className="swatches">
                    {EYE_COLORS.map((f) => (
                      <div key={f.id}>
                        <div className={`swatch ${animal.eyeColor === f.id ? 'on' : ''}`} style={{ background: f.hex }} onClick={() => patch({ eyeColor: f.id })} />
                        <div className="swatch-label">{lookName('eye', f, lang)}</div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="field">
                  <label>{tr('account.creator.eyeSize', { n: Math.round(animal.eyeSize * 100) })}</label>
                  <input className="range" type="range" min={0.7} max={1.4} step={0.05} value={animal.eyeSize} onChange={(e) => setAnimal({ ...animal, eyeSize: Number(e.target.value) })} />
                </div>
                <div className="field">
                  <label>{tr('account.creator.ears')}</label>
                  {options(EAR_STYLES, 'ears', 'ears')}
                </div>
              </>
            )}

            {tab === 'face' && (
              <>
                <div className="field">
                  <label>{tr('account.creator.expression')}</label>
                  {options(EXPRESSIONS, 'expression', 'expression')}
                </div>
                <div className="field">
                  <label>{tr('account.creator.eyebrows')}</label>
                  {options(EYEBROWS, 'eyebrows', 'eyebrows')}
                </div>
                <div className="field">
                  <label>{tr('account.creator.mouth')}</label>
                  {options(MOUTHS, 'mouth', 'mouth')}
                </div>
                <div className="field">
                  <label>{tr('account.creator.face')}</label>
                  {options(FACE_SHAPES, 'face', 'face')}
                </div>
              </>
            )}

            {tab === 'outfit' && (
              <>
                <div className="field">
                  <label>{tr('account.creator.outfit')}</label>
                  {options(OUTFITS, 'outfit', 'outfit')}
                </div>
                <div className="field">
                  <label>{tr('account.creator.outfitColor')}</label>
                  <div className="swatches">
                    {OUTFIT_COLORS.map((c) => (
                      <div key={c} className={`swatch ${animal.outfitColor === c ? 'on' : ''}`} style={{ background: c }} onClick={() => patch({ outfitColor: c })} />
                    ))}
                  </div>
                </div>
              </>
            )}
            {tab === 'hat' && (
              <div className="field">
                <label>{tr('account.creator.hat')}</label>
                {options(HATS, 'hat', 'hat')}
              </div>
            )}
            {tab === 'glasses' && (
              <div className="field">
                <label>{tr('account.creator.glasses')}</label>
                {options(GLASSES, 'glasses', 'glasses')}
              </div>
            )}
            {tab === 'acc' && (
              <div className="field">
                <label>{tr('account.creator.accessory')}</label>
                {options(ACCESSORIES, 'accessory', 'accessory')}
              </div>
            )}
            {tab === 'voice' && <VoiceTab animal={animal} name={name} onChange={(a) => setAnimal(a)} />}
          </div>
        </div>

        <div className="panel creator-right">
          <div className="field creator-name-field" style={{ marginBottom: 4 }}>
            <label htmlFor="creator-name">{tr('account.creator.nameLabel')}</label>
            <input id="creator-name" className="input" value={name} maxLength={12} placeholder={tr('account.creator.namePlaceholder')} onChange={(e) => setName(e.target.value)} />
            {nicknameError(name) && (
              <div className="small err-text" style={{ marginTop: 4 }}>
                {/* 游客可以在本机使用这个名字，但在线房间会改用系统分配的名字：提前告诉玩家，而不是进房间后才发现名字变了 */}
                {nicknameErrorText(nicknameError(name))}
                {signedIn ? tr('account.creator.notSaved') : tr('account.creator.systemName')}
              </div>
            )}
          </div>
          <div className="name-ideas">
            {nameIdeas(lang).slice(0, 8).map((n) => (
              <button key={n} onClick={() => setName(n)}>
                {n}
              </button>
            ))}
          </div>
          <div className="small muted hide-sm">{tr('account.creator.tryAnims')}</div>
          <div className="anim-buttons">
            {PREVIEW_ANIMS.map((a) => (
              <button key={a} className="btn btn-ghost btn-sm" onClick={() => play(a)}>
                {tr(`account.creator.anim.${a}`)}
              </button>
            ))}
          </div>
          {xmas && (
            <>
              <div className="small muted hide-sm">{tr('account.creator.xmasAnims')}</div>
              <div className="anim-buttons">
                <button className="btn btn-ghost btn-sm" onClick={() => play('xmasGreet')}>
                  {tr('account.creator.xmasGreet')}
                </button>
                <button className="btn btn-ghost btn-sm" onClick={() => play('xmasVictory')}>
                  {tr('account.creator.xmasVictory')}
                </button>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    play('win');
                    // 只是预览：标记这个预览模型的“大奖”庆祝（每种动物不同），不涉及任何牌局
                    christmasAnimals.mark(CREATOR_SPEAKER, 'CHRISTMAS_BIG_WIN', 4);
                  }}
                >
                  {tr('account.creator.bigWin')}
                </button>
                {xmasEmote && (
                  <button className="btn btn-ghost btn-sm" onClick={() => play(xmasEmote.animation)}>
                    {xmasEmote.emoji} {lookName('emote', xmasEmote, lang)}
                  </button>
                )}
              </div>
            </>
          )}
          <div className="row wrap">
            <Btn
              kind="ghost"
              size="sm"
              className="grow"
              onClick={() => {
                setAnimal(randomAnimal(Math.random, unlockedSpecies));
                const ideas = nameIdeas(lang);
                setName(ideas[Math.floor(Math.random() * ideas.length)]);
                play('happy');
              }}
            >
              {tr('account.creator.random')}
            </Btn>
            {xmas && (
              <Btn
                kind="ghost"
                size="sm"
                className="grow"
                onClick={() => {
                  setAnimal(christmasOutfitFor(animal));
                  play('happy');
                }}
              >
                {tr('account.creator.xmasSet')}
              </Btn>
            )}
            <Btn
              kind="ghost"
              size="sm"
              className="grow"
              onClick={() => {
                setAnimal({ ...DEFAULT_ANIMAL, species: unlockedSpecies.includes(animal.species) ? animal.species : 'cat' });
              }}
            >
              {tr('account.creator.reset')}
            </Btn>
          </div>
          <div className="row creator-main">
            <Btn
              kind="ghost"
              className="grow"
              onClick={() => {
                if (!name.trim()) return toast(tr('account.creator.needName'), 'error');
                const c = save();
                net.updateProfile();
                toast(tr('account.creator.saved', { name: c.name }), 'success');
                play('win');
              }}
            >
              {tr('account.creator.save')}
            </Btn>
            <Btn
              className="grow"
              onClick={() => {
                if (!name.trim()) return toast(tr('account.creator.needName'), 'error');
                save();
                net.updateProfile();
                setScreen('quick');
              }}
            >
              {tr('account.creator.play')}
            </Btn>
          </div>
        </div>
      </div>
      <div className="creator-hint">{tr('account.creator.hint')}</div>
    </>
  );
}

// ───────────── 角色声音（动物创建器） ─────────────

const SHOW_VOICE_DEBUG = import.meta.env.DEV || (typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug'));

function VoiceTab({ animal, name, onChange }: { animal: AnimalConfig; name: string; onChange: (a: AnimalConfig) => void }) {
  const v = animal.voice ?? { preset: 'auto' as VoicePresetId, pitch: 0, rate: 0 };
  const profile = resolveVoiceProfile(animal);
  const persona = PERSONALITIES_BY_SPECIES[animal.species];
  const [line, setLine] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const tr = useT();
  const lang = useLanguage();
  const setVoice = (patch: Partial<typeof v>) => onChange({ ...animal, voice: { ...v, ...patch } });

  const tryVoice = async () => {
    const sample = pickLine({ id: CREATOR_SPEAKER, species: animal.species, style: profile.style, catchphrase: animal.catchphrase, isAI: true }, animal.catchphrase ? 'catchphrase' : 'greet', Math.random);
    if (!sample) return;
    // 英文台词包可能还在下载：等它下载完，再按“现在”的语言取句子（下载期间切换了语言也不会用旧语言）
    const [text] = (await previewDialogue([sample])).texts;
    // 当前语言还没有这句台词（玩家自己写的口头禅除外）：不朗读中文，说明一下（D3）
    if (text === null) {
      setLine(null);
      setResult(tr('dialogue.unavailable'));
      return;
    }
    setLine(text);
    const r = await playDialogue(CREATOR_SPEAKER, text, sample.ref, animal, { name: name || persona.name, bubble: false });
    setResult(r === 'spoken' ? null : r === 'text-only' ? voiceUnavailableText() : r === 'off' ? tr('account.creator.voiceOff') : null);
  };

  return (
    <>
      <div className="field">
        <label>{tr('account.creator.voiceStyle')}</label>
        <Seg options={VOICE_PRESETS.map((p) => ({ value: p.id, label: lookName('voice', p, lang) }))} value={v.preset} onChange={(preset) => setVoice({ preset })} />
      </div>
      <div className="field">
        <label>{tr('account.creator.pitch', { n: `${v.pitch > 0 ? '+' : ''}${v.pitch.toFixed(2)}` })}</label>
        <input className="range" type="range" min={-0.5} max={0.5} step={0.05} value={v.pitch} onChange={(e) => setVoice({ pitch: Number(e.target.value) })} />
      </div>
      <div className="field">
        <label>{tr('account.creator.rate', { n: `${v.rate > 0 ? '+' : ''}${v.rate.toFixed(2)}` })}</label>
        <input className="range" type="range" min={-0.5} max={0.5} step={0.05} value={v.rate} onChange={(e) => setVoice({ rate: Number(e.target.value) })} />
      </div>
      <div className="field">
        <label>{tr('account.creator.catchphrase')}</label>
        <input
          className="input"
          value={animal.catchphrase ?? ''}
          maxLength={24}
          placeholder={lang === 'zh-CN' ? persona.catchphrases[0] : personaCatchphrase(animal.species, lang)}
          onChange={(e) => onChange({ ...animal, catchphrase: e.target.value || undefined })}
        />
      </div>
      <div className="small muted" style={{ marginBottom: 8, lineHeight: 1.6 }}>
        {lang === 'zh-CN'
          ? tr('account.creator.persona', { traits: persona.personalityTraits.join('、'), style: profile.personality.speakingStyle })
          : tr('account.creator.persona', { traits: personaTraits(animal.species, lang), style: personaSpeaking(profile.animalId, lang) })}
      </div>
      <Btn kind="cyan" onClick={tryVoice}>
        {tr('account.creator.tryVoice')}
      </Btn>
      {line && <div className="voice-line">“{line}”</div>}
      {result && <div className="small muted" style={{ marginTop: 4 }}>{result}</div>}
      {SHOW_VOICE_DEBUG && <VoiceDebug animal={animal} />}
    </>
  );
}

function voiceUnavailableText() {
  const st = voice.status();
  if (st === 'unsupported') return t('account.creator.noVoice');
  if (st === 'no-chinese-voice') return t('account.creator.noChineseVoice');
  if (st === 'no-english-voice') return t('account.creator.noEnglishVoice');
  return t('account.creator.autoplay');
}

/** 开发者调试：任意动物 × 情绪 × 牌局事件，测试语音 / 动画 / 完整台词 */
function VoiceDebug({ animal }: { animal: AnimalConfig }) {
  const [species, setSpecies] = useState<Species>(animal.species);
  const [emotion, setEmotion] = useState<AnimalEmotion>('confident');
  const [event, setEvent] = useState<DialogueEvent>('react_allin');
  const [out, setOut] = useState('');
  const test = { ...animal, species, voice: undefined };
  const profile = resolveVoiceProfile(test);
  const [strength, setStrength] = useState<'' | 'strong' | 'weak' | 'bluff'>('');
  const [variant, setVariant] = useState(0);
  const [level, setLevel] = useState<ProfanityLevel>(() => useSettings.getState().profanity);
  const [spicyOnly, setSpicyOnly] = useState(false);
  const ctx = { ...(strength === 'bluff' ? { bluff: true } : strength ? { strength } : {}), ...(spicyOnly ? { spicy: true } : {}) };
  const line = useMemo(() => pickLine({ id: CREATOR_SPEAKER, species, isAI: true }, event, Math.random, ctx), [species, event, strength, variant, spicyOnly]); // eslint-disable-line
  const text = line ? renderDialogue(line.ref, line.text, level) : '……';
  const swear = SWEAR_PROFILES[species];
  const plan = useMemo(() => planSpeech(text, profile, emotion, Math.random), [text, profile.voiceId, emotion, variant]); // eslint-disable-line
  const picked = voice.status() === 'ok' ? voice.pickVoice(profile) : null;
  return (
    <div className="voice-debug">
      <div className="vd-title">AI VOICE DEBUG</div>
      <div className="vd-row">
        <span>Character</span>
        <select className="select" value={species} onChange={(e) => setSpecies(e.target.value as Species)}>
          {SPECIES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.emoji} {s.name}
            </option>
          ))}
        </select>
      </div>
      <div className="vd-row">
        <span>Emotion</span>
        <select className="select" value={emotion} onChange={(e) => setEmotion(e.target.value as AnimalEmotion)}>
          {EMOTIONS.map((e) => (
            <option key={e} value={e}>
              {EMOTION_NAME[e]}
            </option>
          ))}
        </select>
      </div>
      <div className="vd-row">
        <span>Event</span>
        <select className="select" value={event} onChange={(e) => setEvent(e.target.value as DialogueEvent)}>
          {(Object.keys(DIALOGUE_EVENT_NAME) as DialogueEvent[]).map((k) => (
            <option key={k} value={k}>
              {DIALOGUE_EVENT_NAME[k]}
            </option>
          ))}
        </select>
      </div>
      <div className="vd-row">
        <span>Context</span>
        <select className="select" value={strength} onChange={(e) => setStrength(e.target.value as typeof strength)}>
          <option value="">普通</option>
          <option value="strong">牌好</option>
          <option value="weak">牌差</option>
          <option value="bluff">诈唬</option>
        </select>
      </div>
      <div className="vd-row">
        <span>Profanity</span>
        <select className="select" value={level} onChange={(e) => setLevel(e.target.value as ProfanityLevel)}>
          {PROFANITY_LEVELS.map((p) => (
            <option key={p} value={p}>
              {PROFANITY_NAME[p].zh}
            </option>
          ))}
        </select>
        <label className="toggle" style={{ marginLeft: 8 }}>
          <span>只看带劲的</span>
          <input type="checkbox" checked={spicyOnly} onChange={(e) => setSpicyOnly(e.target.checked)} />
        </label>
      </div>
      <div className="vd-info">
        Swear: 倾向 {swear.rate} · 上限 {PROFANITY_NAME[swear.cap].zh} · 冷却 {Math.round(swear.cooldownMs / 1000)}s · {swear.manner}
        <br />
        Line: {line?.ref.id ?? '—'} · 情绪 {line ? EMOTION_NAME[line.ref.emotion] : '—'}
        {line?.ref.heat !== undefined ? ` · 带劲（这只动物最多：${PROFANITY_LEVELS[line.ref.heat] ? PROFANITY_NAME[PROFANITY_LEVELS[line.ref.heat]].zh : '—'}）` : ''}
        {line?.ref.taunt ? ' · 挑衅' : ''}
        <br />
        Voice: {picked ? `${picked.name} (${picked.lang})` : `无可用语音（${voice.status()}）`} · Quality: System Voice
        <br />
        Pitch {profile.pitch.toFixed(2)} · Rate {profile.speed.toFixed(2)} · Style {profile.style}
        <br />
        Dialogue: “{text}”{' '}
        <a href="#" onClick={(e) => (e.preventDefault(), setVariant((x) => x + 1))}>
          换一句
        </a>
        <br />
        Prosody: 开口前 {plan.leadInMs}ms
        {plan.segments.map((g, i) => (
          <span key={i} className="vd-seg">
            {' '}
            [{g.kind === 'hesitation' ? '犹豫' : g.kind === 'stutter' ? '结巴' : '句'}] “{g.text}” p{g.pitch.toFixed(2)} r{g.rate.toFixed(2)} v{g.volume.toFixed(2)}
            {g.pauseAfterMs ? ` → 停 ${g.pauseAfterMs}ms` : ''}
          </span>
        ))}
      </div>
      <div className="row wrap" style={{ gap: 6 }}>
        <Btn size="sm" kind="ghost" onClick={async () => setOut(await voice.speak(text, profile, { emotion, priority: 3, plan }))}>
          ▶ Test Voice（自然）
        </Btn>
        <Btn size="sm" kind="ghost" onClick={async () => setOut(await voice.speak(text, profile, { emotion, priority: 3, natural: false }))}>
          ▶ 对比：平直念稿
        </Btn>
        <Btn size="sm" kind="ghost" onClick={async () => setOut(await playDialogue(CREATOR_SPEAKER, text, { emotion, event }, test, { name: '调试', withVoice: false, bubble: false }))}>
          ▶ Test Animation
        </Btn>
        <Btn size="sm" kind="ghost" onClick={async () => setOut(await playDialogue(CREATOR_SPEAKER, text, { emotion, event }, test, { name: '调试', bubble: false }))}>
          ▶ Test Full Dialogue
        </Btn>
      </div>
      {out && <div className="vd-info">结果：{out}</div>}
    </div>
  );
}
