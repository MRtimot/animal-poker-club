// 动物与 AI 角色的显示名称（D2）：按稳定 ID 取当前语言的名字，原来的中文名字仍然留在数据里。
// 存档、房间状态和服务器里保存的永远是 ID（species / personality）或原始名字，这里只决定画面上显示什么。
// 玩家自己取的昵称与角色名永远原样显示，不翻译。
import { AI_NAMES, PERSONALITIES, type AIPersonality } from '../core/ai/ai';
import { SPECIES_MAP, type Species } from '../core/player/profile';
import { DEALERS } from '../core/character/dealers';
import { getLanguage, translate, type Language } from './index';

/** 英文的物种名（类型保证每个物种都有） */
export const EN_SPECIES_NAME: Record<Species, string> = {
  cat: 'Cat',
  dog: 'Dog',
  rabbit: 'Rabbit',
  bear: 'Bear',
  penguin: 'Penguin',
  monkey: 'Monkey',
  fox: 'Fox',
  raccoon: 'Raccoon',
  koala: 'Koala',
  panda: 'Panda',
  tiger: 'Tiger',
  frog: 'Frog',
  lion: 'Lion',
  wolf: 'Wolf',
  dragon: 'Dragon',
};

/** 物种在当前语言下的名字（中文就是原来的 SPECIES_MAP 名字） */
/** 游戏测试员的名字：人名，任何语言都不翻译（首页与页脚的署名） */
export const TESTER_NAME = '熊';

export function animalName(species: Species, lang: Language = getLanguage()): string {
  if (lang === 'en') return EN_SPECIES_NAME[species] ?? SPECIES_MAP[species]?.name ?? species;
  return SPECIES_MAP[species]?.name ?? species;
}

/**
 * AI 对手的英文名字：与 AI_NAMES 一一对应（同一性格、同一位置）。
 * 测试保证两边数量相同。
 */
export const EN_AI_NAMES: Record<AIPersonality, string[]> = {
  aggressiveFox: ['Mr. Fox', 'Blaze', 'Sly', 'Red Tail'],
  cautiousPanda: ['Abao', 'Tuantuan', 'Yuanzai', 'Bamboo'],
  crazyFrog: ['Froggy', 'Ribbit', 'Hopper', 'Wild Frog'],
  smartCat: ['Clever Cat', 'Dr. Meow', 'Ginger', 'Card Counter'],
  luckyRabbit: ['Lucky Bunny', 'Crazy Bunny', 'Hoppy', 'Carrot Top'],
};

const AI_NAME_INDEX = new Map<string, string>();
for (const [p, names] of Object.entries(AI_NAMES) as [AIPersonality, string[]][]) names.forEach((n, i) => AI_NAME_INDEX.set(n, EN_AI_NAMES[p][i]));
/** 性格名（服务器用完名字列表时的后备名字：性格名 + 数字）→ 英文性格名（game.personality 的英文；第一次用到时才建立，避免模块互相引用时还没初始化） */
let personalityEn: Map<string, string> | null = null;
function aiPersonalityEn(name: string): string | undefined {
  personalityEn ??= new Map((Object.keys(PERSONALITIES) as AIPersonality[]).map((p) => [PERSONALITIES[p].name, translate('en', `game.personality.${p}`)]));
  return personalityEn.get(name);
}

/**
 * 牌桌上 AI 的显示名字。只有 isAI 为 true 才会翻译：真人玩家也可能叫“小橘”“青蛙哥”，那是玩家自己的名字。
 * 玩家在动物创建器里保存的角色作为 AI 出场时用的是玩家取的名字，不在 AI_NAMES 里，所以原样显示。
 */
export function aiDisplayName(name: string, isAI: boolean, lang: Language = getLanguage()): string {
  if (!isAI || lang !== 'en') return name;
  const own = AI_NAME_INDEX.get(name);
  if (own) return own;
  // 同一房间里名字重复时，服务器在名字后面加数字（“狐狸先生6”“激进狐狸3”）：去掉数字找到原名，再把数字接回去
  const m = /^(.+?)(\d+)$/.exec(name);
  if (m) {
    const base = AI_NAME_INDEX.get(m[1]) ?? aiPersonalityEn(m[1]);
    if (base) return `${base} ${m[2]}`;
  }
  return name;
}

/**
 * 21 点 / 百家乐庄家的英文名字与性格（与 core/character/dealers.ts 的 DEALERS 一一对应，测试保证齐全）。
 * 视图里只有中文名字：按物种找到这一位庄家，名字与原数据相同时才换成英文（玩家自定义的名字原样显示）。
 */
export const EN_DEALERS: Record<string, { name: string; trait: string }> = {
  cat: { name: 'Madame Black Claw', trait: 'Proud · Elegant · A little smug' },
  fox: { name: 'Mr. Crimson Tail', trait: 'Clever · Teasing · Confident' },
  tiger: { name: 'Lord Tiger', trait: 'Commanding · Steady · Intimidating' },
  lion: { name: 'Golden Mane', trait: 'Powerful presence · Has the final word' },
  wolf: { name: 'Night Shadow', trait: 'Calm · Quiet · Sharp-eyed' },
  panda: { name: 'Inkball', trait: 'Unhurried · Good-natured' },
  bear: { name: 'Old Brown', trait: 'Steady · Generous' },
  rabbit: { name: 'Snowball', trait: 'Nervous · Cute · Easily startled' },
  monkey: { name: 'Jumpy', trait: 'Mischievous · Rowdy · Full of energy' },
};

export function dealerName(name: string, species: Species, lang: Language = getLanguage()): string {
  if (lang !== 'en') return name;
  const d = DEALERS.find((x) => x.species === species);
  return d && d.name === name ? (EN_DEALERS[species]?.name ?? name) : name;
}

export function dealerTrait(trait: string, species: Species, lang: Language = getLanguage()): string {
  if (lang !== 'en') return trait;
  const d = DEALERS.find((x) => x.species === species);
  return d && d.trait === trait ? (EN_DEALERS[species]?.trait ?? trait) : trait;
}

/** 牌桌上一个座位的显示名字（AI 按语言翻译，真人玩家的名字原样显示） */
export function seatName(p: { name: string; isAI?: boolean }, lang: Language = getLanguage()): string {
  return aiDisplayName(p.name, !!p.isAI, lang);
}

/** 动物的介绍文字（物种介绍、性格词、打法、声音）。 */
export interface SpeciesProfileText {
  desc: string;
  traits: string[];
  style: string;
  tone: string;
}

/**
 * 英文介绍：目前只有首页“认识你的对手”出场的 5 只（FEATURED_SPECIES，测试保证齐全）；
 * 其他动物在动物创建器 / 收藏页翻译时补齐。
 */
export const EN_SPECIES_PROFILE: Partial<Record<Species, SpeciesProfileText>> = {
  wolf: {
    desc: 'A lone hunter who can smell fear across the table.',
    traits: ['Calm', 'Confident', 'Aggressive'],
    style: 'aggressive, loves to apply pressure',
    tone: 'deep, calm and intimidating',
  },
  fox: {
    desc: 'A cunning master of the bluff.',
    traits: ['Sly', 'Clever', 'Mysterious'],
    style: 'bluffs well and reads people accurately',
    tone: 'soft, clever and a little mysterious',
  },
  cat: {
    desc: 'Elegant and mysterious, and the best at reading the room.',
    traits: ['Proud', 'Picky', 'Competitive'],
    style: 'plays by mood and never admits defeat',
    tone: 'haughty, light and a little provocative',
  },
  rabbit: {
    desc: 'Bouncy, and bets purely on a whim.',
    traits: ['Nervous', 'Cute', 'Lucky'],
    style: 'free-spirited and luck-driven',
    tone: 'high-pitched, nervous and flustered',
  },
  panda: {
    desc: 'The patience of a national treasure. Plays only strong hands.',
    traits: ['Easygoing', 'Patient', 'Cute'],
    style: 'plays only strong hands and rarely bluffs',
    tone: 'slow and adorable',
  },
};
