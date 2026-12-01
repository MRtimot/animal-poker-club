// 节日季的动物装扮（只给非玩家角色：AI 对手、庄家、老虎机的动物、首页的动物们）。
// 玩家自己的动物永远保持玩家选的样子（想穿圣诞装可以在动物创建器的“圣诞系列”里一键换上）。
// 纯外观：只换衣服 / 帽子 / 配饰，不改变性格、声音、台词以外的任何东西，更不影响牌局。
import type { AnimalConfig, Species } from '../../core/player/profile';
import type { SeasonId } from '../../core/season/season';

type Look = Partial<Pick<AnimalConfig, 'outfit' | 'outfitColor' | 'hat' | 'accessory'>>;

/** 每种动物的圣诞装（帽子只在原来没戴帽子时才换上，保留狮王的王冠等原有设计） */
export const CHRISTMAS_LOOK: Record<Species, Look> = {
  lion: { outfit: 'velvet', outfitColor: '#7a1420', hat: 'crown' },
  fox: { outfit: 'velvet', outfitColor: '#1d2a4a', accessory: 'bell' },
  panda: { outfit: 'xmasSweater', outfitColor: '#9e1424', hat: 'santa' },
  tiger: { outfit: 'velvet', outfitColor: '#4a0f14', accessory: 'scarf' },
  rabbit: { outfit: 'xmasSweater', outfitColor: '#b3202e', accessory: 'scarf' },
  cat: { outfit: 'suit', outfitColor: '#b3202e', accessory: 'bell' },
  wolf: { outfit: 'velvet', outfitColor: '#141018', accessory: 'scarf' },
  dog: { outfit: 'xmasSweater', outfitColor: '#173a2a', hat: 'santa' },
  bear: { outfit: 'xmasSweater', outfitColor: '#5c1420', hat: 'santa' },
  koala: { outfit: 'xmasSweater', outfitColor: '#173a2a', accessory: 'scarf' },
  raccoon: { outfit: 'velvet', outfitColor: '#173a2a', accessory: 'scarf' },
  frog: { outfit: 'xmasSweater', outfitColor: '#b3202e', hat: 'santa' },
  penguin: { outfitColor: '#b3202e', accessory: 'scarf', hat: 'santa' },
  monkey: { outfit: 'xmasSweater', outfitColor: '#173a2a', hat: 'santa' },
  dragon: { outfit: 'velvet', outfitColor: '#5c1420' },
};

const cache = new WeakMap<AnimalConfig, AnimalConfig>();

/** 同一个装扮对象总是返回同一个结果（不会让模型每帧重建） */
export function dressForSeason(config: AnimalConfig, season: SeasonId): AnimalConfig {
  if (season !== 'christmas') return config;
  const hit = cache.get(config);
  if (hit) return hit;
  const look = CHRISTMAS_LOOK[config.species] ?? {};
  const out: AnimalConfig = {
    ...config,
    ...(look.outfit ? { outfit: look.outfit } : {}),
    ...(look.outfitColor ? { outfitColor: look.outfitColor } : {}),
    ...(look.accessory ? { accessory: look.accessory } : {}),
    ...(look.hat && config.hat === 'none' ? { hat: look.hat } : {}),
  };
  cache.set(config, out);
  return out;
}

/** 玩家在动物创建器里一键换上的圣诞装（与 NPC 同一套设计，帽子一定换上） */
export function christmasOutfitFor(config: AnimalConfig): AnimalConfig {
  const look = CHRISTMAS_LOOK[config.species] ?? {};
  return { ...config, ...look, hat: look.hat ?? 'santa' };
}
