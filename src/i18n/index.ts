// 轻量本地化（不依赖第三方库）：
// - 语言是全局状态，保存在现有的玩家设置（apc-settings 的 language 字段）里，切换后所有用 useT() 的组件立即重新渲染；
// - t('common.play') 取当前语言的文字，缺词时回退简体中文，开发环境每个缺的键警告一次；
// - {name} 参数插值；英文可以写 { one, other } 两种复数形式（Intl.PluralRules）；
// - 数字 / 日期 / 列表用浏览器自带的 Intl。
// 游戏逻辑一律不能拿 t() 的结果做判断（判断用 ID / 枚举），这里只负责“显示什么文字”。
import { useCallback } from 'react';
import { useSettings } from '../store/settingsStore';
import { en } from './messages/en';
import { zhCN, type ZhMessages } from './messages/zh-CN';
import { DEFAULT_LANGUAGE, INTL_LOCALE, isLanguage, type KeyPaths, type Language, type Message, type Params, type PartialMessages, type Plural } from './types';

export * from './types';

/** 所有翻译键（由中文字典推导：写错键名是类型错误） */
export type MessageKey = KeyPaths<ZhMessages>;
export type Dictionaries = Partial<Record<Language, PartialMessages<ZhMessages>>>;

const DICTS: Dictionaries = { 'zh-CN': zhCN, en };

function isPlural(v: unknown): v is Plural {
  return !!v && typeof v === 'object' && typeof (v as Plural).other === 'string' && typeof (v as Plural).one === 'string';
}

/** 按 'a.b.c' 取出一条文字（不存在 / 不是文字时返回 undefined） */
export function lookup(dict: unknown, key: string): Message | undefined {
  let cur: unknown = dict;
  for (const part of key.split('.')) {
    if (!cur || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return typeof cur === 'string' || isPlural(cur) ? cur : undefined;
}

/** {name} → 参数值；没有提供的参数保持原样（容易在画面上发现） */
export function interpolate(text: string, params?: Params): string {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (Object.prototype.hasOwnProperty.call(params, k) ? String(params[k]) : m));
}

const pluralCache = new Map<Language, Intl.PluralRules>();
function pluralRules(lang: Language) {
  let r = pluralCache.get(lang);
  if (!r) pluralCache.set(lang, (r = new Intl.PluralRules(INTL_LOCALE[lang])));
  return r;
}

/** 复数：按参数 count（或 n）选 one / other；没有数量时用 other */
function pick(msg: Message, lang: Language, params?: Params): string {
  if (typeof msg === 'string') return msg;
  const n = Number(params?.count ?? params?.n);
  return Number.isFinite(n) && pluralRules(lang).select(n) === 'one' ? msg.one : msg.other;
}

type MissingHandler = (lang: Language, key: string) => void;
const devWarn: MissingHandler = (lang, key) => {
  if (import.meta.env?.DEV) console.warn(`[i18n] ${lang} 缺少翻译：${key}（暂时显示简体中文）`);
};
let missingHandler: MissingHandler = devWarn;
const reported = new Set<string>();

/** 测试 / 调试用：接管“缺少翻译”的通知；返回恢复函数 */
export function onMissingTranslation(fn: MissingHandler): () => void {
  missingHandler = fn;
  reported.clear();
  return () => {
    missingHandler = devWarn;
    reported.clear();
  };
}

/** 纯函数版本（测试可以传入自己的字典）：当前语言 → 简体中文 → 键名本身 */
export function translate(lang: Language, key: string, params?: Params, dicts: Dictionaries = DICTS): string {
  const own = lookup(dicts[lang], key);
  if (own !== undefined) return interpolate(pick(own, lang, params), params);
  if (lang !== DEFAULT_LANGUAGE) {
    const id = `${lang}:${key}`;
    if (!reported.has(id)) {
      reported.add(id);
      missingHandler(lang, key);
    }
  }
  const fallback = lookup(dicts[DEFAULT_LANGUAGE], key);
  return fallback !== undefined ? interpolate(pick(fallback, DEFAULT_LANGUAGE, params), params) : key;
}

/** 当前语言（设置损坏或缺失时为简体中文） */
export function getLanguage(): Language {
  const l = useSettings.getState().language;
  return isLanguage(l) ? l : DEFAULT_LANGUAGE;
}

/** 切换语言：只改语言这一项设置（不碰其他设置、存档与牌局） */
export function setLanguage(lang: Language) {
  if (isLanguage(lang) && useSettings.getState().language !== lang) useSettings.getState().set({ language: lang });
}

/** 非 React 代码（store、toast、类组件）用：按调用当时的语言 */
export function t(key: MessageKey, params?: Params): string {
  return translate(getLanguage(), key, params);
}

/** React 组件用：语言改变时组件重新渲染 */
export function useLanguage(): Language {
  const l = useSettings((s) => s.language);
  return isLanguage(l) ? l : DEFAULT_LANGUAGE;
}

export function useT() {
  const lang = useLanguage();
  return useCallback((key: MessageKey, params?: Params) => translate(lang, key, params), [lang]);
}

// ───────────── 格式化（Intl） ─────────────

export function formatNumber(n: number, opts?: Intl.NumberFormatOptions, lang: Language = getLanguage()): string {
  return new Intl.NumberFormat(INTL_LOCALE[lang], opts).format(n);
}

export function formatDateTime(ts: number | Date, opts: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' }, lang: Language = getLanguage()): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[lang], opts).format(ts);
}

/** 相对时间：“刚刚 / 3 分钟前”，英文 “just now / 3 minutes ago”（简体中文与原来的 utils/format.timeAgo 逐字相同） */
export function timeAgo(ts: number, lang: Language = getLanguage(), now = Date.now()): string {
  const s = Math.floor((now - ts) / 1000);
  if (s < 60) return translate(lang, 'time.justNow');
  if (s < 3600) return translate(lang, 'time.minutes', { n: Math.floor(s / 60) });
  if (s < 86400) return translate(lang, 'time.hours', { n: Math.floor(s / 3600) });
  return translate(lang, 'time.days', { n: Math.floor(s / 86400) });
}

/** 列表：中文“甲、乙和丙”，英文“A, B, and C” */
export function formatList(items: string[], lang: Language = getLanguage()): string {
  return new Intl.ListFormat(INTL_LOCALE[lang], { style: 'long', type: 'conjunction' }).format(items);
}

// ───────────── 字典完整性 ─────────────

/** 中文字典里的全部键 */
export function allKeys(dict: unknown = zhCN, prefix = ''): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(dict as Record<string, unknown>)) {
    const key = prefix + k;
    if (typeof v === 'string' || isPlural(v)) out.push(key);
    else if (v && typeof v === 'object') out.push(...allKeys(v, key + '.'));
  }
  return out;
}

/** 某种语言还缺哪些键（测试与开发时检查用） */
export function missingKeys(lang: Language, dicts: Dictionaries = DICTS): string[] {
  return allKeys(dicts[DEFAULT_LANGUAGE]).filter((k) => lookup(dicts[lang], k) === undefined);
}

// ───────────── 网页语言、标题与描述（D7） ─────────────

/** 同步 <html lang>、标题与 meta description（分享卡片用的 og:* 是静态 HTML，见 index.html） */
export function applyDocumentLanguage(lang: Language = getLanguage(), doc: Document = document) {
  doc.documentElement.lang = lang;
  doc.title = translate(lang, 'meta.title');
  doc.querySelector('meta[name="description"]')?.setAttribute('content', translate(lang, 'meta.description'));
}

let started = false;
/** 在 main.tsx 里调用一次：之后语言一改，网页语言与标题跟着改 */
export function initDocumentLanguage() {
  if (started || typeof document === 'undefined') return;
  started = true;
  applyDocumentLanguage();
  useSettings.subscribe((s, prev) => {
    if (s.language !== prev.language) applyDocumentLanguage(isLanguage(s.language) ? s.language : DEFAULT_LANGUAGE);
  });
}
