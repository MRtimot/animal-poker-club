// 界面语言的类型（纯数据，不依赖 React / 存储，服务器端代码也可以安全引用）
export const LANGUAGES = ['zh-CN', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

/** 默认语言与缺词时的回退语言：简体中文 */
export const DEFAULT_LANGUAGE: Language = 'zh-CN';

export function isLanguage(v: unknown): v is Language {
  return typeof v === 'string' && (LANGUAGES as readonly string[]).includes(v);
}

/** 每种语言用自己的文字显示名字（切换按钮上不翻译，方便看不懂当前语言的玩家找到自己的语言） */
export const LANGUAGE_NATIVE_NAME: Record<Language, string> = { 'zh-CN': '简体中文', en: 'English' };
/** 紧凑按钮上的简写 */
export const LANGUAGE_SHORT: Record<Language, string> = { 'zh-CN': '中', en: 'EN' };
/** Intl 使用的地区：英文按美式格式（与现有筹码数字的逗号分组一致） */
export const INTL_LOCALE: Record<Language, string> = { 'zh-CN': 'zh-CN', en: 'en-US' };

/** 英文复数：one / other（中文只有一种形式，直接写字符串） */
export interface Plural {
  one: string;
  other: string;
}
export type Message = string | Plural;
export interface Messages {
  [key: string]: Message | Messages;
}

/** 所有翻译键（由中文字典推导，例如 'common.play'） */
export type KeyPaths<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends Message ? `${P}${K}` : KeyPaths<T[K], `${P}${K}.`>;
}[keyof T & string];

/** 其他语言的字典：结构必须和中文一样（不能有多余或拼错的键），可以缺词（缺的用中文） */
export type PartialMessages<T> = {
  [K in keyof T]?: T[K] extends Message ? Message : PartialMessages<T[K]>;
};

export type Params = Record<string, string | number>;
