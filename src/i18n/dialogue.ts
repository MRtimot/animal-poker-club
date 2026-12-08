// 角色台词的多语言（D3）：这一阶段只建立架构，不翻译台词。
//
// - 选哪一句仍然由服务器 / 本机控制器决定（DialogueRef.id，例如 cool.react_allin.0），选择规则完全不变；
//   客户端只按 id 在“当前语言的台词包”里取对应的句子，所以同一张牌桌上不同语言的玩家听到的是同一句话的不同语言版本。
// - 简体中文：和原来完全一样（renderDialogue 按脏话设置生成）。
// - 其他语言：台词包里没有这一句时返回 null —— 调用方不显示气泡、不朗读，也不在聊天记录里列出，
//   绝不把中文台词直接显示给选了英文的玩家。
// - 玩家自己写的口头禅（custom.catchphrase）是玩家内容，任何语言都原样显示。
import { renderDialogue, type DialogueRef } from '../core/character/dialogue';
import type { ProfanityLevel } from '../core/character/profanity';
import { useSettings } from '../store/settingsStore';
import { getLanguage, type Language } from './index';

export const PLAYER_CATCHPHRASE_ID = 'custom.catchphrase';

/** 台词包：台词 ID → 这种语言的句子 */
export type DialoguePack = Record<string, string>;
const packs: Partial<Record<Language, DialoguePack>> = {};

/** 注册（或追加）某种语言的台词包；以后的阶段可以按需动态加载后再注册 */
export function registerDialoguePack(lang: Exclude<Language, 'zh-CN'>, lines: DialoguePack) {
  packs[lang] = { ...(packs[lang] ?? {}), ...lines };
}

/** 测试用：清空某种语言的台词包 */
export function clearDialoguePack(lang: Exclude<Language, 'zh-CN'>) {
  delete packs[lang];
}

/**
 * 只按语言取句子，不经过脏话设置：简体中文原样返回 text。
 * 动物创建器的试听与首页 AI 介绍以前就直接用原句，所以用这个（中文行为不变）。
 * null = 当前语言没有这一句（不要显示中文）
 */
export function dialogueForLanguage(ref: Pick<DialogueRef, 'id'>, text: string, lang: Language = getLanguage()): string | null {
  if (lang === 'zh-CN') return text;
  if (ref.id === PLAYER_CATCHPHRASE_ID) return text;
  return (typeof ref.id === 'string' && packs[lang]?.[ref.id]) || null;
}

/** 牌桌上的台词（气泡、朗读、聊天记录）：简体中文和原来一样按脏话设置生成；null = 当前语言没有这一句（不要显示中文） */
export function localizeDialogue(
  ref: Pick<DialogueRef, 'id' | 'heat'>,
  text: string,
  lang: Language = getLanguage(),
  profanity: ProfanityLevel = useSettings.getState().profanity,
): string | null {
  if (lang === 'zh-CN') return renderDialogue(ref, text, profanity);
  return dialogueForLanguage(ref, text, lang);
}
