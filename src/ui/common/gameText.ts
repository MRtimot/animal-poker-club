// 游戏数据的显示文字（Phase 7.2.3.3）：按稳定 ID 取当前语言的名字。
// 放在界面层而不是 src/i18n：本地化核心不引用牌局模块（tests/i18n.test.ts I18N-08），这里只是“ID → 文字”的界面适配。
// 原来的中文数据（GAME_MODES、HAND_NAME、PERSONALITIES、DIFFICULTY_NAME、unlockText）不变，简体中文的结果与它们逐字相同（测试核对）。
// 游戏逻辑永远用 ID 判断，这里只决定画面上显示什么。
import { HAND_NAME, HandCategory, type HandResult } from '../../core/poker/handEvaluator';
import { rankLabel } from '../../core/cards/card';
import type { GameMode } from '../../core/gameMode';
import type { ActionType, Phase } from '../../core/table/types';
import type { BjAction, BlackjackPhase } from '../../core/blackjack/types';
import type { HandResult as BjHandResult } from '../../core/blackjack/rules';
import type { BaccaratPhase } from '../../core/baccarat/types';
import type { BacSpot } from '../../core/baccarat/rules';
import type { SlotMachineId, WinTier } from '../../core/slot/types';
import type { Volatility } from '../../core/slot/theory';
import type { AIDifficulty, AIPersonality } from '../../core/ai/ai';
import { SPECIES, SPECIES_MAP, type Species } from '../../core/player/profile';
import { ACHIEVEMENTS } from '../../progress/progression';
import { getLanguage, lookup, translate, type Language, type MessageKey } from '../../i18n';
import { en } from '../../i18n/messages/en';
import { animalName } from '../../i18n/names';
import type { CardSkinId, ChipSkinId, TableThemeId } from '../../three/skins';

const HAND_KEY = {
  [HandCategory.HighCard]: 'highCard',
  [HandCategory.OnePair]: 'onePair',
  [HandCategory.TwoPair]: 'twoPair',
  [HandCategory.ThreeOfAKind]: 'threeKind',
  [HandCategory.Straight]: 'straight',
  [HandCategory.Flush]: 'flush',
  [HandCategory.FullHouse]: 'fullHouse',
  [HandCategory.FourOfAKind]: 'fourKind',
  [HandCategory.StraightFlush]: 'straightFlush',
  [HandCategory.RoyalFlush]: 'royalFlush',
} as const satisfies Record<HandCategory, string>;

export function handName(cat: HandCategory, lang: Language = getLanguage()): string {
  return translate(lang, `game.hand.${HAND_KEY[cat]}`);
}

/** 牌型 + 关键点数，例如“两对（A 与 K）”/“Two Pair (A & K)” */
export function handText(h: Pick<HandResult, 'category' | 'ranks'>, lang: Language = getLanguage()): string {
  // ranks 是比较用的点数序列（例如两对 A、K：A A K K 7），先去重
  const r = [...new Set(h.ranks)];
  const name = handName(h.category, lang);
  if (h.category === HandCategory.TwoPair) return translate(lang, 'game.handTwoPair', { name, a: rankLabel(r[0]), b: rankLabel(r[1]) });
  if (h.category === HandCategory.OnePair || h.category === HandCategory.ThreeOfAKind) return translate(lang, 'game.handPair', { name, a: rankLabel(r[0]) });
  return name;
}

/**
 * 引擎 / 服务器给出的牌型名字（HandResult.name，等于 HAND_NAME 的某一项）→ 当前语言。
 * 协议不变：服务器仍然发中文名字，这里按原数据反查牌型；不认识的文字原样返回。
 */
const HAND_BY_NAME = new Map<string, HandCategory>((Object.entries(HAND_NAME) as [string, string][]).map(([cat, name]) => [name, Number(cat) as HandCategory]));
export function handNameFromText(text: string, lang: Language = getLanguage()): string {
  const cat = HAND_BY_NAME.get(text);
  return cat === undefined ? text : handName(cat, lang);
}

/** 德州的牌局阶段（PHASE_NAME） */
export function phaseName(phase: Phase, lang: Language = getLanguage()): string {
  return translate(lang, `game.phase.${phase}`);
}

/** 德州的动作名（ACTION_NAME）：动作 ID 'allin' 对应字典键 allIn */
export function actionName(type: ActionType, lang: Language = getLanguage()): string {
  return translate(lang, `game.act.${type === 'allin' ? 'allIn' : type}`);
}

// ───────────── 21 点 / 百家乐 ─────────────

/** 牌桌档次（TABLE_TIERS / BAC_TIERS）：简体中文用原数据，英文按 id 取（没有翻译时显示原名） */
export function tierName(tier: { id: string; name: string }, lang: Language = getLanguage()): string {
  if (lang === 'zh-CN') return tier.name;
  const own = lookup(en, `house.tier.${tier.id}`);
  return typeof own === 'string' ? own : tier.name;
}
export const bjPhaseName = (p: BlackjackPhase, lang: Language = getLanguage()) => translate(lang, `bj.phase.${p}`);
export const bjActionName = (a: BjAction, lang: Language = getLanguage()) => translate(lang, `bj.action.${a}`);
export const bjResultName = (r: BjHandResult, lang: Language = getLanguage()) => translate(lang, `bj.result.${r}`);
export const bacPhaseName = (p: BaccaratPhase, lang: Language = getLanguage()) => translate(lang, `bac.phase.${p}`);
export const bacSpotName = (s: BacSpot, lang: Language = getLanguage()) => translate(lang, `bac.spot.${s}`);

/**
 * 本机下注检查（betError / bacBetError）给出的原因 → 当前语言。
 * 规则模块不变（仍然返回中文，也用于判断能不能下注）；这里按原文反查，不认识的原样返回。
 */
const BET_ERRORS: [RegExp, MessageKey][] = [
  [/^下注金额无效$/, 'house.betError.invalidAmount'],
  [/^最低下注 (\d+)$/, 'house.betError.min'],
  [/^最高下注 (\d+)$/, 'house.betError.max'],
  [/^金币不足$/, 'house.betError.noCoins'],
  [/^下注无效$/, 'house.betError.invalid'],
  [/^没有这个下注区$/, 'house.betError.noSpot'],
  [/^每个区最低 (\d+)$/, 'house.betError.spotMin'],
  [/^每个区最高 (\d+)$/, 'house.betError.spotMax'],
  [/^请先选择下注区$/, 'house.betError.pickSpot'],
];
export function betErrorText(msg: string, lang: Language = getLanguage()): string {
  if (lang === 'zh-CN') return msg;
  for (const [re, key] of BET_ERRORS) {
    const m = re.exec(msg);
    if (m) return translate(lang, key, { n: m[1] ?? '' });
  }
  return msg;
}

// ───────────── 老虎机 ─────────────

/** 机器名：简体中文用原名（狮王御宝…），英文用原来就有的英文名（ROYAL LION → Royal Lion） */
export function machineName(m: { name: string; en: string }, lang: Language = getLanguage()): string {
  if (lang === 'zh-CN') return m.name;
  return m.en.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}
export const volatilityName = (v: Volatility, lang: Language = getLanguage()) => translate(lang, `slot.vol.${v}`);
export const winTierName = (tier: WinTier, lang: Language = getLanguage()) => translate(lang, `slot.tier.${tier}`);

/** 机器的文字（主题 / 介绍 / 圣诞副标题 / 主持性格）：原文与字典的中文相同时才换成英文，否则原样显示 */
function machineText(id: SlotMachineId, field: 'theme' | 'blurb' | 'xmas' | 'hostTrait', text: string, lang: Language): string {
  if (lang === 'zh-CN') return text;
  const key = `slot.machine.${id}.${field}` as const;
  return translate('zh-CN', key) === text ? translate(lang, key) : text;
}
export const machineTheme = (id: SlotMachineId, text: string, lang: Language = getLanguage()) => machineText(id, 'theme', text, lang);
export const machineBlurb = (id: SlotMachineId, text: string, lang: Language = getLanguage()) => machineText(id, 'blurb', text, lang);
export const machineTagline = (id: SlotMachineId, text: string, lang: Language = getLanguage()) => machineText(id, 'xmas', text, lang);
export const slotHostTrait = (id: SlotMachineId, text: string, lang: Language = getLanguage()) => machineText(id, 'hostTrait', text, lang);

export function modeName(mode: GameMode, lang: Language = getLanguage()): string {
  return translate(lang, `game.mode.${mode}`);
}

export function personalityName(p: AIPersonality, lang: Language = getLanguage()): string {
  return translate(lang, `game.personality.${p}`);
}

export function personalityDesc(p: AIPersonality, lang: Language = getLanguage()): string {
  return translate(lang, `game.personalityDesc.${p}`);
}

export function difficultyName(d: AIDifficulty, lang: Language = getLanguage()): string {
  return translate(lang, `game.difficulty.${d}`);
}

/** 成就名：简体中文用原数据（与词典逐字相同，测试核对）；词典里没有的 ID 显示原名 */
export function achievementName(id: string, lang: Language = getLanguage()): string {
  const zh = ACHIEVEMENTS.find((a) => a.id === id)?.name ?? id;
  if (lang === 'zh-CN') return zh;
  const own = lookup(en, `game.achievement.${id}`);
  return typeof own === 'string' ? own : zh;
}

/** 结算后的奖励提示：成就 / 升级 / 新动物 / 获得筹码（简体中文与原来的提示逐字相同） */
export function achievementToast(id: string, lang: Language = getLanguage()): string | null {
  const a = ACHIEVEMENTS.find((x) => x.id === id);
  return a ? `${a.icon} ${translate(lang, 'game.reward.achievement', { name: achievementName(id, lang) })}` : null;
}
export const levelUpToast = (level: number, lang: Language = getLanguage()) => `🎉 ${translate(lang, 'game.reward.levelUp', { level })}`;
export const animalToast = (id: Species, lang: Language = getLanguage()) =>
  `${SPECIES_MAP[id].emoji} ${translate(lang, 'game.reward.animal', { name: animalName(id, lang) })}`;
export const chipsToast = (n: number, lang: Language = getLanguage()) => `🪙 ${translate(lang, 'game.reward.chips', { n: n.toLocaleString('en-US') })}`;

/** 外观的名字（牌桌主题 / 牌面 / 筹码）：按 ID 取当前语言；简体中文与 skins.ts 的 name 相同（测试核对） */
export const tableThemeName = (id: TableThemeId, lang: Language = getLanguage()) => translate(lang, `game.skin.table.${id}`);
export const cardSkinName = (id: CardSkinId, lang: Language = getLanguage()) => translate(lang, `game.skin.card.${id}`);
export const chipSkinName = (id: ChipSkinId, lang: Language = getLanguage()) => translate(lang, `game.skin.chip.${id}`);

/** 动物的解锁条件（与 progression.unlockText 的判断相同） */
export function unlockLabel(id: Species, lang: Language = getLanguage()): string {
  const info = SPECIES.find((s) => s.id === id)!;
  if (info.unlock.level) return translate(lang, 'game.unlock.level', { level: info.unlock.level });
  if (info.unlock.achievement) return translate(lang, 'game.unlock.achievement', { name: achievementName(info.unlock.achievement, lang) });
  return translate(lang, 'game.unlock.default');
}

// ───────────── 收藏称号 ─────────────

/** 称号的原文（简体中文）→ 词典的一条：其他玩家的资料里只有中文称号文字（协议不变） */
const FLAIR_TITLE_KEYS = (['merry', 'snowking', 'fox', 'royal', 'dark', 'm10', 'm25', 'm50', 'm75', 'm100'] as const).map((k) => `online.flairTitle.${k}` as const);
/** 玩家名字旁的收藏称号：简体中文原样；英文认得的换成英文，认不出的不显示中文（返回空字符串，由调用方隐藏） */
export function flairTitleName(title: string, lang: Language = getLanguage()): string {
  if (lang === 'zh-CN') return title;
  const key = FLAIR_TITLE_KEYS.find((k) => translate('zh-CN', k) === title);
  return key ? translate(lang, key) : /[\u4e00-\u9fff]/.test(title) ? '' : title;
}

// ───────────── 快捷聊天 ─────────────

/** 快捷聊天：与 QUICK_CHATS 一一对应（测试核对中文逐字相同） */
export const QUICK_CHAT_KEYS = ['table.chat.quick.niceHand', 'table.chat.quick.thanks', 'table.chat.quick.haha', 'table.chat.quick.bluff', 'table.chat.quick.allIn', 'table.chat.quick.next'] as const;

/**
 * 收到的聊天文字如果正好是一条快捷聊天（简体中文或英文），按自己的语言显示同一句话；其他文字原样显示。
 * 发出的永远是简体中文原文（QUICK_CHATS，与本地化之前相同），所以服务器、旧客户端与 AI 的反应都不受语言影响。
 */
export function quickChatText(text: string, lang: Language = getLanguage()): string {
  for (const k of QUICK_CHAT_KEYS) {
    if (text === translate('zh-CN', k) || text === translate('en', k)) return translate(lang, k);
  }
  return text;
}
