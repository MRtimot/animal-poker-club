// Phase 7.2.4 完整英文本地化与质量（docs/PHASE_7_2_4_IMPLEMENTATION_REPORT.md）
// P724-01 O1：服务器重启 / 被顶替是提醒（warning），不是错误；提示的读屏语义（alert / status）
// P724-02 O2：英文牌局记录里自己的动作用第二人称（You call，不是 You calls）；中文逐字不变
// P724-03 简体中文与原数据逐字相同：外观、性格、收藏物品、成就说明、解锁条件、最后一句话、桌布字、AI 随口回复
// P724-04 英文完整：所有按 ID 取的文字都有英文，没有中文、没有漏掉的占位符、没有显示成词典键
// P724-05 AI 动物台词：英文台词包覆盖全部台词 ID；庄家报点的数字照样填入；默认口头禅有英文；玩家写的原样
// P724-06 rich()/plain()、昵称错误、收藏错误、AI 随口回复的反查
// P724-07 英文语音：英文界面选英文语音、状态按英文检测；中文不变
// P724-08 不改协议 / 规则 / 存档（静态检查）
import { beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { isValidElement, type ReactElement } from 'react';

const g = globalThis as any;
g.window ??= globalThis;
g.addEventListener ??= () => {};
g.removeEventListener ??= () => {};
const mem = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
};
g.localStorage ??= mem();
g.sessionStorage ??= mem();

import { allKeys, translate } from '../src/i18n';
import { zhCN } from '../src/i18n/messages/zh-CN';
import { en as enDict } from '../src/i18n/messages/en';
import { rich, plain } from '../src/i18n/rich';
import { dialogueForLanguage, localizeDialogue, buildEnglishPack, loadDialoguePack, PLAYER_CATCHPHRASE_ID } from '../src/i18n/dialogue';
import { EN_DIALOGUE_BY_TEXT } from '../src/i18n/dialogue-en';
import { DIALOGUE, dialogueById } from '../src/core/character/dialogue';
import { PERSONALITIES_BY_SPECIES, VOICE_PRESETS } from '../src/core/character/voice';
import { ACCESSORIES, EAR_STYLES, EXPRESSIONS, EYEBROWS, EYE_COLORS, FACE_SHAPES, FUR_COLORS, GLASSES, HATS, MOUTHS, OUTFITS, SPECIES } from '../src/core/player/profile';
import { CHRISTMAS_EMOTE_LIST } from '../src/core/season/christmasEmotes';
import { CATEGORY_INFO, CHRISTMAS_COLLECTION, MILESTONES, RARITY_INFO, conditionText, type CollectionCategory, type Rarity } from '../src/core/season/collection';
import { ACHIEVEMENTS } from '../src/progress/progression';
import { LAST_WORDS } from '../src/animation/defeat/defeatRules';
import { AI_LINES } from '../src/core/ai/ai';
import { VoiceManager, type VoiceEnv } from '../src/audio/voice';
import {
  AI_REPLY_KEYS,
  achievementDesc,
  categoryName,
  collectionErrorText,
  conditionLabel,
  equippedTitleText,
  itemDesc,
  itemName,
  lookName,
  nicknameErrorText,
  personaCatchphrase,
  quickChatText,
  rarityName,
  speciesDesc,
  type LookKind,
} from '../src/ui/common/gameText';
import { nicknameError } from '../src/core/account/types';

const root = path.join(__dirname, '..');
const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');
const HAN = /[㐀-鿿！-｠　-〿]/;
/** 英文结果：没有中文、没有漏掉的占位符、不是词典键 */
const cleanEnglish = (s: string, label: string) => {
  expect(HAN.test(s), `${label}: ${s}`).toBe(false);
  expect(/\{\w+\}/.test(s), `${label} 占位符：${s}`).toBe(false);
  expect(/^[a-z]+(\.[\w-]+){2,}$/.test(s), `${label} 是词典键：${s}`).toBe(false);
  expect(s.trim().length, label).toBeGreaterThan(0);
};

describe('P724-01 O1：重启 / 被顶替是提醒，不是错误', () => {
  const net = read('src/net/netClient.ts');
  it('shutdown / replaced 用 warning；更新提示 warning；房间过期是 info', () => {
    expect(net).toMatch(/g\.toast\(noticeText\('shutdown', msg\.message\), 'warning'\)/);
    expect(net).toMatch(/noticeText\('replaced', [^)]*\), 'warning'/);
    expect(net).toMatch(/t\('status\.net\.updated'\), 'warning'/);
    expect(net).toMatch(/t\('status\.net\.roomExpired', \{ code: lastRoom \}\), 'info'/);
    expect(net).not.toMatch(/noticeText\('(shutdown|replaced)'[^)]*\), 'error'/);
  });
  it('提示区：错误用 role=alert（立即朗读），其他用 role=status；容器是 polite 的 live region', () => {
    const ui = read('src/ui/common/ui.tsx');
    expect(ui).toMatch(/aria-live="polite" aria-relevant="additions"/);
    expect(ui).toMatch(/role=\{t\.kind === 'error' \? 'alert' : 'status'\}/);
  });
});

describe('P724-02 O2：英文牌局记录的第二人称', () => {
  const VERBS = ['sb', 'bb', 'bet', 'raiseTo', 'call', 'allIn', 'fold', 'check', 'win', 'winHand'] as const;
  it('中文：“你”的那一行与原来套入“你”的结果逐字相同', () => {
    for (const k of VERBS) {
      const p = { n: '1,000', hand: '同花' };
      expect(translate('zh-CN', `table.feed.self.${k}`, p), k).toBe(translate('zh-CN', `table.feed.${k}`, { ...p, name: translate('zh-CN', 'table.feed.you') }));
    }
  });
  it('英文：You + 动词原形，没有 You posts / You calls 这类错误', () => {
    for (const k of VERBS) {
      const s = translate('en', `table.feed.self.${k}`, { n: '1,000', hand: 'Flush' });
      expect(s, k).toMatch(/^You [a-z]/);
      expect(s, k).not.toMatch(/^You (posts|bets|raises|calls|goes|folds|checks|wins)\b/);
    }
    expect(translate('en', 'table.feed.self.call', { n: '20' })).toBe('You call 20');
    expect(translate('en', 'table.feed.self.winHand', { n: '300', hand: 'Two Pair' })).toBe('You win 300 (Two Pair)');
    // 别人的动作仍是第三人称
    expect(translate('en', 'table.feed.call', { name: 'Fox', n: '20' })).toBe('Fox calls 20');
  });
  it('牌局记录按“是不是自己”选词条（所有动作都经过 fk）', () => {
    const model = read('src/ui/game/hud/model.ts');
    expect(model).toMatch(/const self = id === view\.viewerId;/);
    expect(model).toMatch(/w\.self \? \(`table\.feed\.self\.\$\{k\}` as const\) : \(`table\.feed\.\$\{k\}` as const\)/);
    expect(model).not.toMatch(/t\('table\.feed\.(sb|bb|bet|raiseTo|call|allIn|fold|check|win|winHand)'/);
  });
});

const LOOK_LISTS: [LookKind, readonly { id: string; name: string }[]][] = [
  ['fur', FUR_COLORS],
  ['eye', EYE_COLORS],
  ['ears', EAR_STYLES],
  ['expression', EXPRESSIONS],
  ['eyebrows', EYEBROWS],
  ['mouth', MOUTHS],
  ['face', FACE_SHAPES],
  ['outfit', OUTFITS],
  ['hat', HATS],
  ['glasses', GLASSES],
  ['accessory', ACCESSORIES],
  ['voice', VOICE_PRESETS],
  ['emote', CHRISTMAS_EMOTE_LIST],
];

describe('P724-03 简体中文与原数据逐字相同', () => {
  it('外观选项、声音风格、圣诞表情：词典的中文 = 原数据的 name', () => {
    for (const [kind, list] of LOOK_LISTS) {
      for (const item of list) {
        expect(translate('zh-CN', `look.${kind}.${item.id}`), `${kind}.${item.id}`).toBe(item.name);
        expect(lookName(kind, item, 'zh-CN')).toBe(item.name);
      }
    }
  });
  it('动物介绍与默认口头禅', () => {
    for (const s of SPECIES) {
      expect(translate('zh-CN', `look.speciesDesc.${s.id}`), s.id).toBe(s.desc);
      expect(speciesDesc(s.id, 'zh-CN')).toBe(s.desc);
      expect(personaCatchphrase(s.id, 'zh-CN'), s.id).toBe(PERSONALITIES_BY_SPECIES[s.id].catchphrases[0]);
      expect(translate('zh-CN', `look.persona.${s.id}.traits`), s.id).toBe(PERSONALITIES_BY_SPECIES[s.id].personalityTraits.join('、'));
    }
  });
  it('圣诞收藏：物品名 / 介绍、类别、稀有度、解锁条件', () => {
    for (const x of CHRISTMAS_COLLECTION) {
      expect(translate('zh-CN', `collection.item.${x.id}.name`), x.id).toBe(x.name);
      expect(translate('zh-CN', `collection.item.${x.id}.desc`), x.id).toBe(x.description);
      expect(itemName(x, 'zh-CN')).toBe(x.name);
      expect(itemDesc(x, 'zh-CN')).toBe(x.description);
      expect(conditionLabel(x.unlock, 'zh-CN')).toBe(conditionText(x.unlock));
    }
    for (const c of Object.keys(CATEGORY_INFO) as CollectionCategory[]) expect(categoryName(c, 'zh-CN')).toBe(translate('zh-CN', `collection.category.${c}`)), expect(categoryName(c, 'zh-CN')).toBe(CATEGORY_INFO[c].zh);
    for (const r of Object.keys(RARITY_INFO) as Rarity[]) expect(translate('zh-CN', `collection.rarity.${r}`)).toBe(RARITY_INFO[r].zh), expect(rarityName(r, 'zh-CN')).toBe(RARITY_INFO[r].zh);
  });
  it('解锁条件的中文模板与 conditionText 的输出逐字相同（每一件物品）', () => {
    const MODE = { texas: 'texas', bj: 'bj', bac: 'bac', slot: 'slot' } as const;
    for (const x of CHRISTMAS_COLLECTION) {
      const c = x.unlock;
      const want = conditionText(c);
      const got =
        c.type === 'PLAY_COUNT' ? translate('zh-CN', `collection.cond.play.${c.mode ? MODE[c.mode] : 'any'}`, { n: c.n })
        : c.type === 'WIN_COUNT' ? translate('zh-CN', `collection.cond.win.${c.mode ? MODE[c.mode] : 'any'}`, { n: c.n })
        : c.type === 'GAME_MODES' ? translate('zh-CN', 'collection.cond.modes', { n: c.n })
        : c.type === 'STAT' ? translate('zh-CN', `collection.cond.stat.${c.key}`, { n: c.n })
        : c.type === 'CATEGORY_COMPLETE' ? translate('zh-CN', 'collection.cond.category', { category: CATEGORY_INFO[c.category].zh })
        : c.type === 'COLLECTION_PROGRESS' ? translate('zh-CN', 'collection.cond.progress', { pct: c.pct })
        : want; // MACHINE_SPINS：机器名在 conditionText 里写死，中文界面直接用 conditionText
      expect(got, x.id).toBe(want);
    }
  });
  it('成就说明（含“机器大师”的次数）', () => {
    for (const a of ACHIEVEMENTS) {
      expect(achievementDesc(a.id, 'zh-CN')).toBe(a.desc);
      expect(translate('zh-CN', `collection.achDesc.${a.id}`, { n: Number(/(\d+) 次$/.exec(a.desc)?.[1] ?? 0) }), a.id).toBe(a.desc);
    }
  });
  it('最后一句话、桌布字、AI 随口回复', () => {
    for (const [sp, w] of Object.entries(LAST_WORDS)) expect(translate('zh-CN', `table.lastWords.${sp}`), sp).toBe(w.text);
    expect(translate('zh-CN', 'table.lastWordsQuote', { text: '……不。' })).toBe('「……不。」');
    expect(translate('zh-CN', 'table.felt.player')).toBe('PLAYER  闲');
    expect(translate('zh-CN', 'table.felt.banker')).toBe('BANKER  庄');
    expect(translate('zh-CN', 'table.felt.tie')).toBe('TIE 和');
    const replies = AI_REPLY_KEYS.map((k) => translate('zh-CN', k));
    expect(replies).toEqual([...AI_LINES.call, '哼～', '走着瞧！']);
  });
});

describe('P724-04 英文完整', () => {
  it('新增的词典：每个中文键都有英文', () => {
    const zhKeys = allKeys(zhCN).filter((k) => /^(collection|rules|look|account)\./.test(k) || /^table\.(lastWords|lastWordsQuote|felt|chat\.aiReply|feed\.self)/.test(k));
    expect(zhKeys.length).toBeGreaterThan(400);
    for (const k of zhKeys) {
      const own = k.split('.').reduce<unknown>((o, p) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[p] : undefined), enDict);
      expect(own, k).toBeDefined();
    }
  });
  it('外观、动物介绍、口头禅、收藏、成就、条件、称号：英文干净', () => {
    for (const [kind, list] of LOOK_LISTS) for (const item of list) cleanEnglish(lookName(kind, item, 'en'), `${kind}.${item.id}`);
    for (const s of SPECIES) cleanEnglish(speciesDesc(s.id, 'en'), s.id), cleanEnglish(personaCatchphrase(s.id, 'en'), s.id);
    for (const x of CHRISTMAS_COLLECTION) {
      cleanEnglish(itemName(x, 'en'), x.id);
      cleanEnglish(itemDesc(x, 'en'), x.id);
      cleanEnglish(conditionLabel(x.unlock, 'en'), `${x.id} 条件`);
    }
    for (const c of Object.keys(CATEGORY_INFO) as CollectionCategory[]) cleanEnglish(categoryName(c, 'en'), c);
    for (const r of Object.keys(RARITY_INFO) as Rarity[]) cleanEnglish(rarityName(r, 'en'), r);
    for (const a of ACHIEVEMENTS) cleanEnglish(achievementDesc(a.id, 'en'), a.id);
    for (const x of CHRISTMAS_COLLECTION.filter((i) => i.effect.kind === 'title')) cleanEnglish(equippedTitleText(x.id, 'en') ?? '', x.id);
    for (const m of MILESTONES) cleanEnglish(equippedTitleText(`milestone-${m.pct}`, 'en') ?? '', `milestone-${m.pct}`);
    for (const sp of Object.keys(LAST_WORDS)) cleanEnglish(translate('en', `table.lastWords.${sp}`), sp);
    for (const k of ['player', 'banker', 'tie']) cleanEnglish(translate('en', `table.felt.${k}`), k);
  });
  it('解锁条件的英文：单复数正确，机器名是英文', () => {
    expect(conditionLabel({ type: 'PLAY_COUNT', n: 1 }, 'en')).toBe('Play 1 round in any game mode during the Christmas season');
    expect(conditionLabel({ type: 'PLAY_COUNT', n: 3, mode: 'texas' }, 'en')).toBe('Play 3 hands of Texas Hold’em during the Christmas season');
    expect(conditionLabel({ type: 'MACHINE_SPINS', machine: 'dark-moon', n: 30 }, 'en')).toMatch(/^Spin Dark Moon 30 times during the Christmas season$/);
    expect(conditionLabel({ type: 'CATEGORY_COMPLETE', category: 'CARD_BACK' }, 'en')).toBe('Collect every item in “Card Backs”');
    expect(achievementDesc('slot_master', 'en')).toMatch(/^Slots: spin every machine \d+ times$/);
  });
});

describe('P724-05 AI 动物台词（英文台词包）', () => {
  // 英文台词包按需下载（R3）：这里的测试先把它下载好（按需加载本身的测试见 dialogue-lazy.test.ts）
  beforeAll(async () => {
    expect(await loadDialoguePack('en')).toBe(true);
  });
  const ids = Object.entries(DIALOGUE).flatMap(([style, evs]) => Object.entries(evs).flatMap(([ev, lines]) => lines.map((l, i) => ({ id: `${style}.${ev}.${i}`, text: l.text }))));
  it('每一句台词都有英文；英文没有中文；{v} 的数量相同', () => {
    const pack = buildEnglishPack(EN_DIALOGUE_BY_TEXT);
    expect(ids.length).toBeGreaterThan(1500);
    for (const { id, text } of ids) {
      const e = pack[id];
      expect(e, id).toBeTruthy();
      expect(HAN.test(e), `${id}: ${e}`).toBe(false);
      expect((e.match(/\{v\}/g) ?? []).length, id).toBe((text.match(/\{v\}/g) ?? []).length);
    }
    // 词表里没有多余的（每一句英文都对应一条现有的中文台词）
    const used = new Set(ids.map((x) => x.text));
    for (const k of Object.keys(EN_DIALOGUE_BY_TEXT)) expect(used.has(k), k).toBe(true);
  });
  it('牌桌台词：英文按 ID 取，中文不变（所有脏话档位）', () => {
    expect(localizeDialogue({ id: 'cool.greet.0' }, '……开始吧。', 'en', 'mild')).toBe('…Let’s begin.');
    expect(localizeDialogue({ id: 'cool.greet.0' }, '……开始吧。', 'zh-CN', 'mild')).toBe('……开始吧。');
  });
  it('庄家报点：服务器送来已经填好数字的中文，英文照样填入同一个数字', () => {
    const withV = ids.filter((x) => x.text.includes('{v}'));
    expect(withV.length).toBeGreaterThan(10);
    for (const { id, text } of withV) {
      const out = dialogueForLanguage({ id }, text.replace('{v}', '17'), 'en');
      expect(out, id).toBe(EN_DIALOGUE_BY_TEXT[dialogueById(id)!.text].split('{v}').join('17'));
    }
    // 对不上模板（例如被改过的文字）：不显示，而不是显示错的数字或中文
    expect(dialogueForLanguage({ id: 'cool.bjd_stand.0' }, '乱码', 'en')).toBeNull();
  });
  it('默认口头禅有英文；玩家自己写的口头禅原样显示', () => {
    for (const s of SPECIES) {
      const zh = PERSONALITIES_BY_SPECIES[s.id].catchphrases[0];
      const out = dialogueForLanguage({ id: PLAYER_CATCHPHRASE_ID }, zh, 'en')!;
      expect(out, s.id).toBe(personaCatchphrase(s.id, 'en'));
      expect(HAN.test(out), s.id).toBe(false);
    }
    expect(dialogueForLanguage({ id: PLAYER_CATCHPHRASE_ID }, '我自己写的', 'en')).toBe('我自己写的');
  });
  it('台词气泡上的名字：AI / 庄家 / 老虎机主持人按当前语言（浏览器检查发现的漏网：🐱 聪明猫）', () => {
    const dir = read('src/animation/director.ts');
    expect(dir).toMatch(/const speakerName = m\.from === DEALER_ID \? dealerName\(m\.name, animal\.species\) : seatName\(\{ name: m\.name, isAI: seat\?\.isAI \}\);/);
    expect(dir).toMatch(/playDialogue\(m\.from, line, m\.dialogue, animal, \{ name: speakerName \}\)/);
    expect(read('src/animation/slot/useSlotDirector.ts')).toMatch(/\{ name: dealerName\(host\.name, host\.species\) \}/);
    // 聊天记录里的名字同样处理（真人玩家的名字原样）
    const chat = read('src/ui/game/ChatPanel.tsx');
    expect(chat).toMatch(/\{chatName\(m, lang\)\}/);
    expect(chat).toMatch(/return seatName\(\{ name: m\.name, isAI: p\?\.isAI \?\? false \}, lang\);/);
  });
  it('出局的最后一句：英文界面也有字幕与语音（干净版），不再整句跳过', () => {
    const dir = read('src/animation/defeat/useDefeatDirector.ts');
    expect(dir).toMatch(/translate\(lang, `table\.lastWords\.\$\{species\}`\)/);
    expect(dir).not.toMatch(/if \(getLanguage\(\) !== 'zh-CN'\) return;/);
    expect(read('src/ui/game/hud/DefeatOverlay.tsx')).toMatch(/t\('table\.lastWordsQuote', \{ text: seq\.decap\.lastWords \}\)/);
  });
});

describe('P724-06 文字工具与反查', () => {
  it('rich()：<b>/<g> 变成粗体；plain() 去掉标记', () => {
    const nodes = rich('先 <b>粗体</b> 再 <g>金色</g> 完') as unknown[];
    // 每个强调的词是一个带 key 的 Fragment，里面是 <b>
    const els = (nodes.filter(isValidElement) as ReactElement<{ children: ReactElement<{ className?: string; children?: unknown }> }>[]).map((f) => f.props.children);
    expect(nodes.filter((n) => typeof n === 'string')).toEqual(['先 ', ' 再 ', ' 完']);
    expect(els.map((e) => [e.type, e.props.className ?? null, e.props.children])).toEqual([
      ['b', null, '粗体'],
      ['b', 'gold', '金色'],
    ]);
    expect(plain('先 <b>粗体</b> 再 <g>金色</g> 完')).toBe('先 粗体 再 金色 完');
  });
  it('昵称错误：中文原样；英文每一种都翻译', () => {
    for (const bad of ['', 'a', 'x'.repeat(40), 'a  b', '系统', '<>']) {
      const msg = nicknameError(bad);
      if (!msg) continue;
      expect(nicknameErrorText(msg, 'zh-CN')).toBe(msg);
      cleanEnglish(nicknameErrorText(msg, 'en'), msg);
    }
    expect(nicknameErrorText('完全不认识的错误', 'en')).toBe(translate('en', 'status.account.saveFailed'));
  });
  it('收藏操作的错误：中文原样；英文翻译', () => {
    for (const m of ['没有这件物品', '还没有收集到', '这件物品不需要装备', '没有这个里程碑', '还没有达到这个里程碑']) {
      expect(collectionErrorText(m, 'zh-CN')).toBe(m);
      cleanEnglish(collectionErrorText(m, 'en'), m);
    }
    const store = read('src/store/collectionStore.ts');
    for (const m of store.match(/return '([^']*[一-鿿][^']*)'/g) ?? []) cleanEnglish(collectionErrorText(m.slice(8, -1), 'en'), m);
  });
  it('本机 AI 的随口回复：英文界面显示英文（聊天与气泡）', () => {
    expect(quickChatText('走着瞧！', 'en')).toBe('Just you wait!');
    expect(quickChatText('哼～', 'en')).toBe('Hmph~');
    for (const l of AI_LINES.call) cleanEnglish(quickChatText(l, 'en'), l);
    expect(quickChatText('走着瞧！', 'zh-CN')).toBe('走着瞧！');
    expect(read('src/net/localHost.ts')).toMatch(/\[\.\.\.AI_LINES\.call, \.\.\.AI_LINES\.win\.slice\(0, 2\), '哼～', '走着瞧！'\]/);
  });
});

function fakeEnv(voices: { name: string; lang: string; localService?: boolean }[]) {
  class U {
    voice: unknown;
    lang = '';
    pitch = 1;
    rate = 1;
    volume = 1;
    onstart: unknown;
    onend: unknown;
    onerror: unknown;
    onboundary: unknown;
    constructor(public text: string) {}
  }
  const env: VoiceEnv = {
    synth: { getVoices: () => voices as any, speak: () => {}, cancel: () => {}, pause: () => {}, resume: () => {} },
    Utterance: U as any,
    canAutoplay: () => true,
  };
  return env;
}

describe('P724-07 英文语音', () => {
  it('英文界面：检测英文语音；中文界面仍检测中文语音', () => {
    const m = new VoiceManager(fakeEnv([{ name: 'Tingting', lang: 'zh-CN' }]));
    expect(m.status()).toBe('ok');
    m.setSpeechLanguage('en');
    expect(m.speechLanguage).toBe('en');
    expect(m.status()).toBe('no-english-voice');
    const both = new VoiceManager(fakeEnv([{ name: 'Tingting', lang: 'zh-CN' }, { name: 'Samantha', lang: 'en-US' }, { name: 'Daniel', lang: 'en-GB' }]));
    both.setSpeechLanguage('en');
    expect(both.status()).toBe('ok');
    expect(both.voiceCount()).toBe(2);
    both.setSpeechLanguage('zh');
    expect(both.voiceCount()).toBe(1);
  });
  it('设置页：英文语音的说明，不再说“动物暂时不说话”', () => {
    expect(translate('en', 'prefs.voice.okEnglish', { n: 2 })).toMatch(/2 English voices/);
    cleanEnglish(translate('en', 'prefs.voice.noEnglish'), 'noEnglish');
  });
});

describe('P724-08 不改协议 / 规则 / 存档（静态检查）', () => {
  it('收藏存档仍只保存 ID；称号在线仍发送原来的中文文字（协议不变）', () => {
    const flair = read('src/ui/season/collectionFlair.ts');
    expect(flair).toMatch(/const title = titleText\(e\.title\) \?\? undefined;/);
    expect(read('src/core/season/collection.ts')).toMatch(/export const COLLECTION_SAVE_VERSION = 1;/);
  });
  it('庄家报点仍由控制器填入数字（规则与协议不变）', () => {
    expect(read('src/core/blackjack/controller.ts')).toMatch(/line\.text\.replace\('\{v\}', String\(value \?\? ''\)\)/);
    expect(read('src/core/baccarat/controller.ts')).toMatch(/line\.text\.replace\('\{v\}', String\(value \?\? ''\)\)/);
  });
});

/** 去掉注释后的代码行（与 I18N-14 相同的做法） */
function codeLines(src: string): [number, string][] {
  const noBlock = src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  return noBlock.split('\n').map((l, i) => [i + 1, l.replace(/(^|[^:'"`\\])\/\/.*$/, '$1')]);
}
/** 允许：只有简体中文才用的列表分隔符、开发者日志 */
const ALLOWED = [/lang === 'zh-CN' \? '、'/, /\.join\('、'\)/, /console\.(warn|error|log)\(/];
function offenders(file: string, until?: string): string[] {
  let src = read(file);
  // 只在开发模式 / ?debug 出现的调试面板不翻译（给开发者看的）：从这个标记开始不检查
  if (until) src = src.slice(0, src.indexOf(until));
  return codeLines(src)
    .filter(([, l]) => /[一-鿿]/.test(l) && !ALLOWED.some((re) => re.test(l)))
    .map(([n, l]) => `${file}:${n}: ${l.trim().slice(0, 120)}`);
}

describe('P724-09 这一阶段翻译的页面没有写死的中文（注释与调试面板除外）', () => {
  it('收藏、规则与赔付表、统计、登录与新手流程、失败演出、百家乐桌布', () => {
    const files = [
      'src/ui/collection/CollectionScreen.tsx',
      'src/ui/collection/CollectionReveal.tsx',
      'src/ui/collection/CollectionViewer.tsx',
      'src/ui/common/RulesModal.tsx',
      'src/ui/blackjack/BlackjackRules.tsx',
      'src/ui/baccarat/BaccaratRules.tsx',
      'src/ui/slot/SlotPaytable.tsx',
      'src/ui/blackjack/BlackjackStats.tsx',
      'src/ui/baccarat/BaccaratStats.tsx',
      'src/ui/slot/SlotStats.tsx',
      'src/ui/account/AccountScreens.tsx',
      'src/ui/game/hud/DefeatOverlay.tsx',
      'src/three/baccarat/Markings.tsx',
    ];
    expect(files.flatMap((f) => offenders(f))).toEqual([]);
    expect(offenders('src/ui/collection/ChristmasCollection.tsx', '/** 仅开发模式：收藏调试 */')).toEqual([]);
    expect(offenders('src/ui/creator/CreatorScreen.tsx', '/** 开发者调试')).toEqual([]);
  });
});
