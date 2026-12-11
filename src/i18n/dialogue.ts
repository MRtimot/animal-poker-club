// 角色台词的多语言（D3 建立架构；Phase 7.2.4 加入英文台词包）。
//
// - 选哪一句仍然由服务器 / 本机控制器决定（DialogueRef.id，例如 cool.react_allin.0），选择规则完全不变；
//   客户端只按 id 在“当前语言的台词包”里取对应的句子，所以同一张牌桌上不同语言的玩家听到的是同一句话的不同语言版本。
// - 简体中文：和原来完全一样（renderDialogue 按脏话设置生成）。
// - 英文：台词包（dialogue-en.ts，干净版）覆盖 DIALOGUE 表的全部台词。按需加载（Phase 7.2.4 R3）：
//   单独打包，只有界面语言是英文时才下载（启动时语言已是英文，或切换到英文时）；简体中文玩家不下载。
//   下载完成前英文的台词返回 null（与“没有这一句”相同：不显示、不朗读，绝不显示中文），调用方式仍是同步的；
//   下载完成后 useDialoguePacks() 通知界面重新显示（聊天记录里之前跳过的台词也会出现）。
// - 其他语言：台词包里没有这一句时返回 null —— 调用方不显示气泡、不朗读，也不在聊天记录里列出，
//   绝不把中文台词直接显示给选了英文的玩家。
// - 玩家自己写的口头禅（custom.catchphrase）是玩家内容，任何语言都原样显示。
import { DIALOGUE, dialogueById, renderDialogue, type DialogueRef } from '../core/character/dialogue';
import type { ProfanityLevel } from '../core/character/profanity';
import { create } from 'zustand';
import { useSettings } from '../store/settingsStore';
import { getLanguage, type Language } from './index';
import { isLanguage } from './types';
import { en } from './messages/en';
import { zhCN } from './messages/zh-CN';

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
  if (ref.id === PLAYER_CATCHPHRASE_ID) return defaultCatchphrase(text, lang) ?? text;
  const line = (typeof ref.id === 'string' && packs[lang]?.[ref.id]) || null;
  if (!line || !line.includes('{v}')) return line;
  // 庄家报点（“{v}。停牌。”）：服务器 / 控制器送来的是已经填好数字的中文，按原句的模板取回数字再填进英文
  const value = templateValue(dialogueById(ref.id)?.text, text);
  return value === null ? null : line.split('{v}').join(value);
}

/** “{v}。停牌。” + “17。停牌。” → “17”（对不上返回 null） */
function templateValue(template: string | undefined, text: string): string | null {
  if (!template || !template.includes('{v}')) return null;
  const esc = template.split('{v}').map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const m = new RegExp(`^${esc.join('(.*?)')}$`).exec(text);
  return m ? (m[1] ?? '') : null;
}

/** 动物的默认口头禅（玩家没有自己写时用的那句，原文是中文）→ 当前语言；玩家自己写的返回 null（原样显示） */
function defaultCatchphrase(text: string, lang: Language): string | null {
  type Persona = Record<string, { catchphrase?: string } | undefined>;
  const zhPersona: Persona = zhCN.look.persona;
  const own = lang === 'en' ? (en.look?.persona as Persona | undefined) : undefined;
  if (!zhPersona || !own) return null;
  const sp = Object.keys(zhPersona).find((k) => zhPersona[k]?.catchphrase === text.trim());
  return (sp && own[sp]?.catchphrase) || null;
}

/** 英文台词包：按 DIALOGUE 表（所有角色、所有事件）把每个台词 ID 对应到英文（同一句中文 → 同一句英文） */
export function buildEnglishPack(byText: Record<string, string>): DialoguePack {
  const pack: DialoguePack = {};
  for (const [style, events] of Object.entries(DIALOGUE)) {
    for (const [event, lines] of Object.entries(events as Record<string, { text: string }[]>)) {
      lines.forEach((l, i) => {
        const e = byText[l.text];
        if (e) pack[`${style}.${event}.${i}`] = e;
      });
    }
  }
  return pack;
}

type PackLanguage = Exclude<Language, 'zh-CN'>;
/** 各语言的台词包从哪里加载（动态 import：构建时成为单独的文件，不进主程序） */
const LOADERS: Record<PackLanguage, () => Promise<DialoguePack>> = {
  en: () => import('./dialogue-en').then((m) => buildEnglishPack(m.EN_DIALOGUE_BY_TEXT)),
};
/** 已经下载好的内置台词包（resetDialoguePacks 用它恢复，不再下载） */
const builtIn: Partial<Record<PackLanguage, DialoguePack>> = {};
/** 正在 / 已经下载：同一种语言只下载一次（快速来回切换语言也不会重复下载或互相覆盖） */
const loading: Partial<Record<PackLanguage, Promise<boolean>>> = {};

/** 台词包变化的通知：界面用 useDialoguePacks() 订阅，下载完成后重新取句子 */
export const useDialoguePacks = create<{ version: number }>(() => ({ version: 0 }));
const bump = () => useDialoguePacks.setState((s) => ({ version: s.version + 1 }));

/**
 * 确保这种语言的台词包已经可用（简体中文不需要台词包）。返回 true = 可用。
 * 下载失败（例如断网）返回 false，不缓存失败：下次调用（切换语言、再次试听）会重新下载。
 */
export function loadDialoguePack(lang: Language): Promise<boolean> {
  if (lang === 'zh-CN') return Promise.resolve(true);
  const existing = loading[lang];
  if (existing) return existing;
  const p = LOADERS[lang]()
    .then((pack) => {
      builtIn[lang] = pack;
      registerDialoguePack(lang, pack);
      bump();
      return true;
    })
    .catch(() => {
      delete loading[lang];
      return false;
    });
  loading[lang] = p;
  return p;
}

/** 这种语言的台词现在能不能取到（简体中文永远可以） */
export function dialoguePackReady(lang: Language = getLanguage()): boolean {
  return lang === 'zh-CN' || !!packs[lang];
}

/**
 * 试听用（首页 AI 介绍、动物创建器）：等当前语言的台词包可用后，按“现在”的语言取句子。
 * 下载期间玩家切换了语言（例如英文 → 简体中文）：不用点击时的旧语言，改按新语言取（简体中文就是中文原句）。
 * 返回取句子时用的语言，调用方用它决定说话人名字与提示文字。
 */
export async function previewDialogue(lines: readonly { ref: Pick<DialogueRef, 'id'>; text: string }[]): Promise<{ lang: Language; texts: (string | null)[] }> {
  let lang = getLanguage();
  // 最多重新等待几次：下载期间语言又变了就按新语言再等（正常只有一次）
  for (let i = 0; i < 3; i++) {
    await loadDialoguePack(lang);
    const now = getLanguage();
    if (now === lang) break;
    lang = now;
  }
  lang = getLanguage();
  return { lang, texts: lines.map((l) => dialogueForLanguage(l.ref, l.text, lang)) };
}

// 启动时语言已经是英文：立即开始下载；之后切换到英文时下载（只下载一次）
{
  const ensure = (l: unknown) => void loadDialoguePack(isLanguage(l) ? l : 'zh-CN');
  ensure(useSettings.getState().language);
  useSettings.subscribe((s, prev) => {
    if (s.language !== prev.language) ensure(s.language);
  });
}

/** 测试用：恢复内置的台词包（已经下载过的那一份；没有下载过时清空） */
export function resetDialoguePacks() {
  for (const lang of Object.keys(LOADERS) as PackLanguage[]) {
    clearDialoguePack(lang);
    const b = builtIn[lang];
    if (b) registerDialoguePack(lang, b);
  }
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
