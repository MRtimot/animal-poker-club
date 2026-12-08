// 动物与 AI 角色的显示名称（D2）：按稳定 ID 取当前语言的名字，原来的中文名字仍然留在数据里。
// 存档、房间状态和服务器里保存的永远是 ID（species / personality）或原始名字，这里只决定画面上显示什么。
// 玩家自己取的昵称与角色名永远原样显示，不翻译。
import { AI_NAMES, type AIPersonality } from '../core/ai/ai';
import { SPECIES_MAP, type Species } from '../core/player/profile';
import { getLanguage, type Language } from './index';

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

/**
 * 牌桌上 AI 的显示名字。只有 isAI 为 true 才会翻译：真人玩家也可能叫“小橘”“青蛙哥”，那是玩家自己的名字。
 * 玩家在动物创建器里保存的角色作为 AI 出场时用的是玩家取的名字，不在 AI_NAMES 里，所以原样显示。
 */
export function aiDisplayName(name: string, isAI: boolean, lang: Language = getLanguage()): string {
  if (!isAI || lang !== 'en') return name;
  return AI_NAME_INDEX.get(name) ?? name;
}
