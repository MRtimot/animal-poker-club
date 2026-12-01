// AI 动物的脏话 / 垃圾话 / 情绪台词：强度分级、角色上限、冷却、连败沉默、去重、玩家嘲讽回嘴、设置保存、与牌局结果完全分开
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { DIALOGUE, DialogueDirector, dialogueById, isPlayerTaunt, pickLine, renderDialogue, type DialogueLine } from '../src/core/character/dialogue';
import { PROFANITY_LEVELS, PROFANITY_RANK, SWEAR_PROFILES, effectiveLevel, renderSpicy, type ProfanityLevel } from '../src/core/character/profanity';
import { EMOTIONS, EMOTION_VOICE } from '../src/core/character/voice';
import { LAST_WORDS, lastWordsText } from '../src/animation/defeat/defeatRules';
import { SPECIES } from '../src/core/player/profile';
import { seededRandom } from '../src/core/utils/random';

const g = globalThis as any;
const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 };
};
g.window ??= globalThis;
g.addEventListener ??= () => {};
g.removeEventListener ??= () => {};
g.localStorage ??= mem();
g.sessionStorage ??= mem();

// 各强度的代表词（用来检查“轻度版里不会出现重度的词”）
const MEDIUM_WORDS = /妈的|卧槽|扯淡|狗屎|混蛋|破牌|烂牌|垃圾牌|滚/;
const STRONG_WORDS = /他妈|我操|操|fuck|shit/i;
const ANY_PROFANITY = /该死|见鬼|搞什么|什么鬼|妈的|卧槽|扯淡|狗屎|混蛋|他妈|操|fuck|shit|damn|hell/i;
// 绝不出现：骂家人、身份、威胁人身
const BANNED = /你妈|你大爷|你全家|你祖宗|杀了你|弄死你|去死|残废|智障|nigg|fag|retard/i;

const allLines = (): { id: string; line: DialogueLine }[] => {
  const out: { id: string; line: DialogueLine }[] = [];
  for (const [style, table] of Object.entries(DIALOGUE)) for (const [event, lines] of Object.entries(table)) lines!.forEach((line, i) => out.push({ id: `${style}.${event}.${i}`, line }));
  return out;
};

describe('脏话强度', () => {
  it('PROF-01 按强度取版本：取不超过设置的最强版本；没写的强度退到更轻的一档；关闭 = 干净版', () => {
    const x = { mild: '见鬼。', strong: '操。' };
    expect(renderSpicy('……行。', x, 'off')).toBe('……行。');
    expect(renderSpicy('……行。', x, 'mild')).toBe('见鬼。');
    expect(renderSpicy('……行。', x, 'medium')).toBe('见鬼。');
    expect(renderSpicy('……行。', x, 'strong')).toBe('操。');
    expect(renderSpicy('……行。', x, 'extreme')).toBe('操。');
    expect(renderSpicy('……行。', undefined, 'extreme')).toBe('……行。');
  });

  it('PROF-02 角色上限：狗最多“轻度”、企鹅最多“轻度”、猴子 / 老虎可以到“极端”；玩家设置更高也不会超过', () => {
    expect(SWEAR_PROFILES.dog.cap).toBe('mild');
    expect(SWEAR_PROFILES.penguin.cap).toBe('mild');
    expect(SWEAR_PROFILES.monkey.cap).toBe('extreme');
    expect(SWEAR_PROFILES.tiger.cap).toBe('extreme');
    expect(effectiveLevel('extreme', PROFANITY_RANK.mild)).toBe('mild');
    expect(effectiveLevel('off', PROFANITY_RANK.extreme)).toBe('off');
    // 收到的上限不合法（被改过的消息）：按设置，不会出错
    expect(effectiveLevel('medium', 99)).toBe('medium');
    expect(effectiveLevel('medium', Number.NaN)).toBe('medium');
    // 每一种动物都有设定，冷却与倾向都在合理范围
    for (const s of SPECIES) {
      const p = SWEAR_PROFILES[s.id];
      expect(p, s.id).toBeTruthy();
      expect(p.rate).toBeGreaterThan(0);
      expect(p.rate).toBeLessThan(1);
      expect(p.cooldownMs).toBeGreaterThanOrEqual(10000);
    }
    // 熊猫很少骂，猴子最常骂（稀少的脏话更有冲击力）
    expect(SWEAR_PROFILES.panda.rate).toBeLessThan(SWEAR_PROFILES.lion.rate);
    expect(Math.max(...SPECIES.map((s) => SWEAR_PROFILES[s.id].rate))).toBe(SWEAR_PROFILES.monkey.rate);
  });

  it('PROF-03 每一句带劲的台词：干净版里没有任何脏话；轻度版里没有中度 / 重度的词；中度版里没有重度的词；全部没有禁用内容', () => {
    let n = 0;
    for (const { id, line } of allLines()) {
      for (const t of [line.text, ...Object.values(line.x ?? {})]) expect(BANNED.test(t), `${id}: ${t}`).toBe(false);
      if (!line.x) continue;
      n++;
      expect(ANY_PROFANITY.test(line.text), `${id} 干净版：${line.text}`).toBe(false);
      if (line.x.mild) {
        expect(MEDIUM_WORDS.test(line.x.mild), `${id} 轻度：${line.x.mild}`).toBe(false);
        expect(STRONG_WORDS.test(line.x.mild), `${id} 轻度：${line.x.mild}`).toBe(false);
      }
      if (line.x.medium) expect(STRONG_WORDS.test(line.x.medium), `${id} 中度：${line.x.medium}`).toBe(false);
    }
    expect(n).toBeGreaterThan(150);
    // 失败演出的遗言同样分级
    for (const s of SPECIES) {
      expect(lastWordsText(s.id, 'off')).toBe(LAST_WORDS[s.id].text);
      expect(BANNED.test(lastWordsText(s.id, 'extreme'))).toBe(false);
    }
    expect(lastWordsText('dog', 'extreme')).toBe(LAST_WORDS.dog.text);
    expect(lastWordsText('lion', 'strong')).toContain('操');
  });

  it('PROF-04 同一句话关闭脏话时是换说法而不是静音；在线：服务器只发干净版与台词编号，每个玩家按自己的设置显示', () => {
    const r = pickLine({ id: 'm', species: 'monkey', isAI: true }, 'bj_bust', seededRandom(3), { spicy: true })!;
    expect(r.ref.heat).toBe(PROFANITY_RANK.extreme);
    expect(r.text).toBe(dialogueById(r.ref.id)!.text);
    const shown = PROFANITY_LEVELS.map((lv) => renderDialogue(r.ref, r.text, lv));
    expect(shown[0]).toBe(r.text);
    expect(shown[0].length).toBeGreaterThan(0);
    expect(new Set(shown).size).toBeGreaterThanOrEqual(3);
    // 不认识的编号（旧版本 / 被改过的消息）：原样显示收到的文字
    expect(renderDialogue({ id: 'nope.nope.9' }, '原文', 'extreme')).toBe('原文');
    expect(renderDialogue({ id: undefined as unknown as string }, '原文', 'extreme')).toBe('原文');
  });
});

describe('人格与情绪', () => {
  it('PROF-05 同一种说话风格里区分性格：老虎从不说狮子的台词，狮子从不说老虎的台词', () => {
    const rng = seededRandom(11);
    for (let i = 0; i < 400; i++) {
      for (const [sp, other] of [['tiger', 'lion'], ['lion', 'tiger']] as const) {
        const r = pickLine({ id: sp, species: sp, isAI: true }, i % 2 ? 'lose' : 'win_big', rng, { spicy: true });
        const line = r && dialogueById(r.ref.id);
        if (line?.only) expect(line.only, `${sp} 说了 ${line.text}`).not.toContain(other);
      }
    }
  });

  it('PROF-06 带劲的台词最近都说过了：换一句普通的，不重复同一句脏话；全部说过时选最久以前那句', () => {
    const avoid: string[] = [];
    const sp = { id: 'w', species: 'wolf' as const, isAI: true };
    const first = pickLine(sp, 'bj_bust', () => 0, { spicy: true }, avoid)!;
    expect(dialogueById(first.ref.id)!.x).toBeTruthy();
    avoid.push(first.ref.id);
    const second = pickLine(sp, 'bj_bust', () => 0, { spicy: true }, avoid)!;
    expect(second.ref.id).not.toBe(first.ref.id);
    // 这个事件的所有台词都说过：选最久以前那句（不会是刚说的）
    const ids = DIALOGUE.cool.bj_bust!.map((_, i) => `cool.bj_bust.${i}`);
    const third = pickLine(sp, 'bj_bust', () => 0, {}, ids)!;
    expect(third.ref.id).toBe(ids[0]);
  });

  it('PROF-07 新增的情绪（暴怒、震惊、憋屈、认输、得意……）都有自己的语调', () => {
    for (const e of ['furious', 'shocked', 'frustrated', 'defeated', 'triumphant', 'annoyed', 'afraid', 'amused'] as const) {
      expect(EMOTIONS).toContain(e);
      expect(EMOTION_VOICE[e]).toBeTruthy();
    }
    expect(EMOTION_VOICE.furious.volumeMultiplier).toBeGreaterThan(EMOTION_VOICE.angry.volumeMultiplier);
    expect(EMOTION_VOICE.defeated.volumeMultiplier).toBeLessThan(1);
    expect(EMOTION_VOICE.shocked.pitchMultiplier).toBeGreaterThan(1.1);
  });
});

describe('冷却、连败与沉默', () => {
  const rules = { minIntervalMs: 5000, perSpeakerMs: 0, maxPerHand: 99 };

  it('PROF-08 不会“操、操、操”：同一只猴子 2 分钟内连续爆牌 40 次，带劲的台词受冷却限制，并且没有两句完全一样的连在一起', () => {
    const d = new DialogueDirector(seededRandom(5), rules);
    const sp = { id: 'm', species: 'monkey' as const, isAI: true };
    const spicyAt: number[] = [];
    let last = '';
    for (let i = 0; i < 40; i++) {
      const t = 1_000_000 + i * 3000;
      const r = d.consider(sp, 'bj_bust', i, t);
      if (!r) continue;
      expect(r.ref.id).not.toBe(last);
      last = r.ref.id;
      if (r.ref.heat !== undefined) spicyAt.push(t);
    }
    expect(spicyAt.length).toBeGreaterThan(0);
    for (let i = 1; i < spicyAt.length; i++) expect(spicyAt[i] - spicyAt[i - 1]).toBeGreaterThanOrEqual(SWEAR_PROFILES.monkey.cooldownMs);
  });

  it('PROF-09 连输越多情绪越重，输到第 4 次之后更多时候只剩沉默；赢一次就恢复', () => {
    const talks = (losses: number, seed: number) => {
      const d = new DialogueDirector(seededRandom(seed), { minIntervalMs: 0, perSpeakerMs: 0, maxPerHand: 99 });
      const sp = { id: 'l', species: 'lion' as const, isAI: true };
      let spoke = 0;
      for (let i = 0; i < losses; i++) if (d.consider(sp, 'lose', i, i * 60_000)) spoke += i >= 4 ? 1 : 0;
      return { d, spoke };
    };
    let late = 0;
    for (let seed = 1; seed <= 40; seed++) late += talks(12, seed).spoke;
    // 第 5~12 次输：8 次 × 40 局，大多数时候沉默
    expect(late / (8 * 40)).toBeLessThan(0.45);
    const { d } = talks(6, 99);
    expect(d.streakOf('l')).toBe(6);
    d.consider({ id: 'l', species: 'lion', isAI: true }, 'win', 100, 1e9);
    expect(d.streakOf('l')).toBe(0);
  });

  it('PROF-10 冷却与连败状态可以保存 / 恢复（在线房间存 Redis）；损坏的状态被忽略', () => {
    const d = new DialogueDirector(seededRandom(2), rules);
    for (let i = 0; i < 3; i++) d.consider({ id: 'r', species: 'rabbit', isAI: true }, 'bac_lose', i, i * 10_000);
    const st = JSON.parse(JSON.stringify(d.toState()));
    const again = new DialogueDirector(seededRandom(2), rules, st);
    expect(again.streakOf('r')).toBe(3);
    const broken = new DialogueDirector(seededRandom(2), rules, { ...st, swearAt: [['x', 'NaN'], 5, null], streak: 'oops' as never });
    expect(broken.streakOf('r')).toBe(0);
  });
});

describe('玩家互动', () => {
  it('PROF-11 认出玩家的嘲讽（EZ / 就这 / 😂）；普通聊天不算', () => {
    for (const t of ['ez', 'EZ', 'gg ez', 'ez!!', '就这？', '太简单了', '菜', '😂', '哈哈哈哈']) expect(isPlayerTaunt(t), t).toBe(true);
    for (const t of ['你好', '好牌', 'nice hand', 'gg', '下一把', '我跟']) expect(isPlayerTaunt(t), t).toBe(false);
  });

  it('PROF-12 德州：玩家嘲讽时 AI 动物可能回嘴（挑衅台词）；连发 10 次也只会偶尔回一句；AI 自己的话不算', async () => {
    const { GameController } = await import('../src/core/game/controller');
    const { DEFAULT_ANIMAL } = await import('../src/core/player/profile');
    const said: { id: string; text: string; taunt: boolean }[] = [];
    const c = new GameController(
      [
        { id: 'me', profile: { name: '我', animal: DEFAULT_ANIMAL, level: 1 }, chips: 1000, isAI: false },
        { id: 'ai1', profile: { name: '狐狸', animal: { ...DEFAULT_ANIMAL, species: 'fox' }, level: 1 }, chips: 1000, isAI: true, aiPersonality: 'smartCat' },
        { id: 'ai2', profile: { name: '老虎', animal: { ...DEFAULT_ANIMAL, species: 'tiger' }, level: 1 }, chips: 1000, isAI: true, aiPersonality: 'aggressiveFox' },
      ] as never,
      { smallBlind: 5, bigBlind: 10, aiRng: seededRandom(4), autoRun: false },
    );
    c.onChat = (id, _k, text, ref) => said.push({ id, text, taunt: !!ref?.taunt });
    expect(c.reactToChat('me', '你好')).toBe(false);
    let replies = 0;
    for (let i = 0; i < 10; i++) if (c.reactToChat('me', 'ez')) replies++;
    expect(replies).toBeGreaterThanOrEqual(0);
    expect(replies).toBeLessThanOrEqual(2);
    for (const s of said) {
      expect(['ai1', 'ai2']).toContain(s.id);
      expect(s.taunt).toBe(true);
    }
    // AI 说“哈哈哈”不会触发别的 AI 回嘴
    expect(c.reactToChat('ai1', '哈哈哈')).toBe(false);
  });
});

describe('与牌局结果完全分开', () => {
  it('PROF-13 牌组、牌靴、转轮、引擎与结算代码不读取脏话 / 台词 / 设置（台词只是表现层）', () => {
    const root = path.resolve(__dirname, '..');
    const files = [
      'src/core/cards/deck.ts',
      'src/core/table/engine.ts',
      'src/core/blackjack/engine.ts',
      'src/core/blackjack/shoe.ts',
      'src/core/baccarat/engine.ts',
      'src/core/baccarat/shoe.ts',
      'src/core/slot/engine.ts',
      'src/core/slot/evaluate.ts',
      'src/core/utils/random.ts',
    ].filter((f) => fs.existsSync(path.join(root, f)));
    expect(files.length).toBeGreaterThanOrEqual(6);
    for (const f of files) {
      const src = fs.readFileSync(path.join(root, f), 'utf8');
      expect(src, f).not.toMatch(/profanity|spicyLines|DialogueDirector|settingsStore|streak/);
    }
  });

  it('PROF-14 设置：保存与读取；损坏的值退回默认（轻度）', async () => {
    const { useSettings } = await import('../src/store/settingsStore');
    expect(useSettings.getState().profanity).toBe('mild');
    localStorage.setItem('apc-settings', JSON.stringify({ state: { profanity: 'extreme' }, version: 2 }));
    await useSettings.persist.rehydrate();
    expect(useSettings.getState().profanity).toBe('extreme');
    localStorage.setItem('apc-settings', JSON.stringify({ state: { profanity: 'nuclear' }, version: 2 }));
    useSettings.setState({ profanity: 'mild' as ProfanityLevel });
    await useSettings.persist.rehydrate();
    expect(useSettings.getState().profanity).toBe('mild');
    useSettings.getState().set({ profanity: 'off' });
    expect(JSON.parse(localStorage.getItem('apc-settings')!).state.profanity).toBe('off');
  });
});
