// 脏话 / 粗口强度（Profanity）：台词系统的一部分，不是另一套系统。
//
// 一句“带劲”的台词同时写好几个版本：干净版（text）+ 轻度 / 中度 / 重度 / 极端版（x）。
// 服务器（或本地控制器）只挑“哪一句”（台词 ID），每个玩家的设备按自己的设置显示与朗读对应的版本：
//   完全关闭 → “刚才那是什么？！”   轻度 → “搞什么鬼？！”   重度 → “我操，刚才那是什么？！”
// 所以关闭脏话不是把声音静音，而是换成同一个意思的干净说法；在线对局里每个人看到的强度可以不一样。
//
// 脏话从来不是随机插进去的词：
//   牌局事件 → 情境 → 动物性格（多常骂、最多骂到什么程度）→ 情绪 → 冷却 / 连续输赢 → 选句 → 自然语调 → 语音 / 动画
// 这一层只影响“说什么”，绝不影响牌、随机数、派彩或胜率。
import type { Species } from '../player/profile';
import type { AnimalEmotion } from './voice';

export type ProfanityLevel = 'off' | 'mild' | 'medium' | 'strong' | 'extreme';
export const PROFANITY_LEVELS: ProfanityLevel[] = ['off', 'mild', 'medium', 'strong', 'extreme'];
export const PROFANITY_RANK: Record<ProfanityLevel, 0 | 1 | 2 | 3 | 4> = { off: 0, mild: 1, medium: 2, strong: 3, extreme: 4 };
export const PROFANITY_NAME: Record<ProfanityLevel, { zh: string; hint: string }> = {
  off: { zh: '关闭', hint: '完全不说脏话（换成同样意思的干净说法）' },
  mild: { zh: '轻度', hint: '该死、见鬼、搞什么' },
  medium: { zh: '中度', hint: '妈的、卧槽、扯淡' },
  strong: { zh: '重度', hint: '他妈的、我操' },
  extreme: { zh: '极端', hint: '最狠的版本（仍然只骂局面，不骂人身）' },
};
/** 新玩家的默认值 */
export const DEFAULT_PROFANITY: ProfanityLevel = 'mild';

export const isProfanityLevel = (v: unknown): v is ProfanityLevel => typeof v === 'string' && (PROFANITY_LEVELS as string[]).includes(v);

/** 一句台词的各个强度版本（没写的强度用下一档更轻的版本，最后退回干净版） */
export interface SpicyText {
  mild?: string;
  medium?: string;
  strong?: string;
  extreme?: string;
}

/** 按强度取一句台词：取不超过 level 的最强版本；level = off 或没有任何版本时用干净版 */
export function renderSpicy(clean: string, x: SpicyText | undefined, level: ProfanityLevel): string {
  if (!x) return clean;
  const order: (keyof SpicyText)[] = ['extreme', 'strong', 'medium', 'mild'];
  const rank = PROFANITY_RANK[level];
  for (const k of order) if (PROFANITY_RANK[k] <= rank && x[k]) return x[k]!;
  return clean;
}

/** 这一句真正会用到的强度（玩家设置与角色上限取较低者） */
export function effectiveLevel(setting: ProfanityLevel, characterCap: number | undefined): ProfanityLevel {
  const cap = typeof characterCap === 'number' && characterCap >= 0 && characterCap <= 4 ? Math.floor(characterCap) : 4;
  return PROFANITY_LEVELS[Math.min(PROFANITY_RANK[setting], cap)];
}

// ───────────── 角色的“嘴” ─────────────

export interface SwearProfile {
  /** 有带劲的台词可选时，选它的基础倾向（0~1）：猴子很高，熊猫很低（所以熊猫一骂人就很有冲击力） */
  rate: number;
  /** 这个角色最多骂到什么程度（玩家设置更高也不会超过） */
  cap: ProfanityLevel;
  /** 两次带劲台词之间至少隔多久（毫秒，按牌局节奏缩放）：防止“操、操、操” */
  cooldownMs: number;
  /** 说话方式（只用于说明 / 调试面板） */
  manner: string;
}

const P = (rate: number, cap: ProfanityLevel, cooldownMs: number, manner: string): SwearProfile => ({ rate, cap, cooldownMs, manner });

export const SWEAR_PROFILES: Record<Species, SwearProfile> = {
  lion: P(0.45, 'strong', 26000, '低沉、冷静、有压迫感；骂得少，一骂就很重'),
  tiger: P(0.7, 'extreme', 16000, '爆发、快、充满攻击性'),
  fox: P(0.5, 'strong', 20000, '轻笑着阴阳怪气，心理战多过暴躁'),
  panda: P(0.18, 'strong', 45000, '平时慢悠悠，被惹烦了才爆一句'),
  cat: P(0.5, 'strong', 22000, '冷、毒、不屑'),
  rabbit: P(0.55, 'strong', 16000, '慌了就脱口而出'),
  monkey: P(0.85, 'extreme', 11000, '最吵、最乱、最容易爆粗'),
  frog: P(0.65, 'extreme', 14000, '疯癫、跳脱'),
  wolf: P(0.35, 'strong', 28000, '话少、冷，一个字就够'),
  dog: P(0.15, 'mild', 40000, '真诚热情，最多“该死”'),
  bear: P(0.25, 'medium', 34000, '憨，急了才嘟囔一句'),
  koala: P(0.12, 'medium', 50000, '迷糊，几乎不骂'),
  raccoon: P(0.4, 'strong', 22000, '小声骂，精明'),
  penguin: P(0.1, 'mild', 50000, '绅士，最多“见鬼”'),
  dragon: P(0.25, 'medium', 36000, '古老、克制，偶尔低吼'),
};

/** 情绪对“想骂人”的影响（不是一定会骂：非常生气的狮子也可能先沉默） */
export const EMOTION_HEAT: Record<AnimalEmotion, number> = {
  neutral: 0.35,
  happy: 0.5,
  amused: 0.6,
  confident: 0.6,
  sarcastic: 0.85,
  excited: 1,
  triumphant: 1.15,
  surprised: 0.9,
  shocked: 1.3,
  confused: 0.5,
  nervous: 0.7,
  afraid: 0.8,
  annoyed: 0.95,
  frustrated: 1.15,
  angry: 1.3,
  furious: 1.5,
  disappointed: 0.8,
  sad: 0.4,
  defeated: 0.7,
};

/** 对说话者不利的事件（连续发生时情绪升级，再多就沉默） */
export const SETBACK_EVENTS = new Set<string>(['lose', 'fold', 'bj_bust', 'bj_lose', 'bac_lose', 'bjd_bust', 'bjd_lose', 'bjd_player_bj']);
/** 对说话者有利的事件（打断连败） */
export const GOOD_EVENTS = new Set<string>(['win', 'win_big', 'bluff_win', 'big_hand', 'bj_win', 'bj_blackjack', 'bac_win', 'bac_tie_win', 'bjd_win', 'bjd_blackjack']);

/**
 * 这次要不要选一句带劲的台词（0~1 的概率）。只决定“倾向”，真正说哪句仍由台词池决定。
 * streak：连续不利的次数；priority：事件重要程度（重大事件更容易骂出来）。
 */
export function spicyChance(profile: SwearProfile, emotion: AnimalEmotion, streak: number, priority: number): number {
  const heat = EMOTION_HEAT[emotion] ?? 0.6;
  const streakBoost = streak >= 2 ? 1 + Math.min(streak - 1, 3) * 0.2 : 1;
  const prio = priority >= 3 ? 1.3 : priority === 2 ? 1.1 : 0.85;
  return Math.max(0, Math.min(0.95, profile.rate * heat * streakBoost * prio));
}

/** 连续不利多少次之后开始用“沉默”回应（表情还在，只是不说话） */
export const SILENCE_STREAK = 4;
export const SILENCE_CHANCE = 0.65;
