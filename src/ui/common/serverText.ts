// 服务器 / 牌局主机发来的提示 → 当前语言（Phase 7.2.3.4a；7.2.3.4-e E1 起优先用可选的 code / params）。
// 显示顺序：
//   1. 消息带 code，代码认得、参数通过白名单（src/core/messageCodes.ts）→ 按代码 + 参数显示（不解析中文）
//   2. 否则按中文原文反查（ed5ceb0 的做法，旧服务器只发中文）
//   3. 仍认不出：简体中文界面显示原文；英文界面显示通用说明（不显示中文）
// 简体中文界面永远原样显示服务器的中文原文（与以前完全相同）。显示方式（错误 / 警告 / 通知）按代码决定，见 messageRegistry.ts。
// 词典里每一条服务器原文的简体中文都与源代码逐字相同（测试从源代码核对），所以反查不会悄悄对不上。
import { getLanguage, translate, type Language, type MessageKey } from '../../i18n';
import { checkMsgMeta, type MsgCode, type MsgParams } from '../../core/messageCodes';
import { MSG_REGISTRY, entryKeys, pickKey, type Severity } from './messageRegistry';

/** 稳定代码（与协议的可选 code 字段相同） */
export type ServerCode = MsgCode;

/**
 * 反查表：代码 → 服务器原文对应的词典条目（由集中对照表 MSG_REGISTRY 展开；同一条只属于第一个代码）。
 * 只给客户端用的通用说法（server.generic.*）不在原文里，不参与反查。
 */
export const SERVER_MESSAGES: readonly (readonly [ServerCode, MessageKey])[] = (() => {
  const seen = new Set<MessageKey>();
  const rows: [ServerCode, MessageKey][] = [];
  for (const code of Object.keys(MSG_REGISTRY) as ServerCode[]) {
    for (const key of entryKeys(MSG_REGISTRY[code])) {
      if (key.startsWith('server.generic.') || seen.has(key)) continue;
      seen.add(key);
      rows.push([code, key]);
    }
  }
  return rows;
})();

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** 中文模板 → 正则：{x} 变成一个分组，首尾锚定 */
function compile(template: string): { re: RegExp; names: string[] } {
  const names: string[] = [];
  const body = template
    .split(/(\{\w+\})/)
    .map((part) => {
      const m = /^\{(\w+)\}$/.exec(part);
      if (!m) return escape(part);
      names.push(m[1]);
      return '(.+?)';
    })
    .join('');
  return { re: new RegExp(`^${body}$`), names };
}
const PATTERNS = SERVER_MESSAGES.map(([code, key]) => ({ code, key, ...compile(translate('zh-CN', key)) }));

export interface ServerMessageMatch {
  code: ServerCode;
  key: MessageKey;
  params: Record<string, string>;
}

/** 按服务器原文找到代码与词典的一条；认不出返回 null */
export function matchServerMessage(text: string): ServerMessageMatch | null {
  const s = text.trim();
  for (const p of PATTERNS) {
    const m = p.re.exec(s);
    if (!m) continue;
    const params: Record<string, string> = {};
    p.names.forEach((n, i) => (params[n] = m[i + 1]));
    return { code: p.code, key: p.key, params };
  }
  return null;
}

/** 认不出时的通用说明：error = 一般错误；action = 牌局操作没有完成 */
export type ServerFallback = 'error' | 'action';

/** 服务器发来的一条提示：中文原文（可能没有）+ 可选的代码与参数（都还没有校验） */
export interface ServerNoticeInput {
  message?: string;
  code?: unknown;
  params?: unknown;
}

export interface ServerNotice {
  /** 当前语言的文字 */
  text: string;
  /** 显示方式（由代码决定；认不出的按错误显示） */
  severity: Severity;
  /** 认出的代码（来自 code 字段或原文反查）；认不出为 null */
  code: ServerCode | null;
  /** 文字来自哪里：code = 代码与参数；text = 原文反查；fallback = 通用说明 / 原样显示 */
  via: 'code' | 'text' | 'fallback';
}

/** 参数 → 词典变量：数字照原样，名字列表按语言用分隔符连起来（名字本身不翻译） */
function vars(params: MsgParams, lang: Language): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) out[k] = Array.isArray(v) ? v.join(lang === 'zh-CN' ? '、' : ', ') : String(v);
  return out;
}

const fallbackKey = (fallback: ServerFallback): MessageKey => (fallback === 'action' ? 'server.fallback.action' : 'server.fallback.error');

/**
 * 服务器 / 牌局主机的一条提示 → 当前语言的文字与显示方式（见文件开头的顺序）。
 * 代码与原文不一致时以代码为准（代码是服务器明确给出的）；代码认不出或参数不合格时只当它不存在。
 */
export function describeServerMessage(input: ServerNoticeInput, lang: Language = getLanguage(), fallback: ServerFallback = 'error'): ServerNotice {
  const message = typeof input.message === 'string' ? input.message : '';
  const meta = input.code === undefined ? null : checkMsgMeta(input.code, input.params);
  if (meta) {
    const entry = MSG_REGISTRY[meta.code];
    const key = pickKey(entry, meta.params);
    if (key) {
      const text = lang === 'zh-CN' && message ? message : translate(lang, key, vars(meta.params, lang));
      return { text, severity: entry.severity, code: meta.code, via: 'code' };
    }
  }
  const hit = message ? matchServerMessage(message) : null;
  if (hit) {
    const params: Record<string, string> = { ...hit.params };
    // 玩家名字原样显示（不翻译），只把简体中文的列表分隔符换成英文的
    if (params.names) params.names = params.names.split('、').join(', ');
    const text = lang === 'zh-CN' ? message : translate(lang, hit.key, params);
    return { text, severity: MSG_REGISTRY[hit.code].severity, code: hit.code, via: 'text' };
  }
  const severity = meta ? MSG_REGISTRY[meta.code].severity : 'error';
  // 简体中文：只要服务器给了原文就原样显示（与以前相同，包括认不出的文字）
  const text = lang === 'zh-CN' && typeof input.message === 'string' ? input.message : translate(lang, fallbackKey(fallback));
  return { text, severity, code: meta?.code ?? null, via: 'fallback' };
}

/**
 * 只有中文原文时的简写（本机牌局主机、旧服务器）：简体中文原样返回；英文认不出时返回英文通用说明。
 */
export function serverText(text: string, lang: Language = getLanguage(), fallback: ServerFallback = 'error'): string {
  return describeServerMessage({ message: text }, lang, fallback).text;
}

/** 显示方式 → 提示条的样式 */
export const toastKind = (severity: Severity): 'error' | 'warning' | 'info' => (severity === 'notice' ? 'info' : severity);

/** 服务器通知：按已有的 kind 选文字（不看原文）；简体中文原样显示服务器原文 */
export function noticeText(kind: 'shutdown' | 'replaced', message: string, lang: Language = getLanguage()): string {
  if (lang === 'zh-CN') return message;
  return translate(lang, kind === 'replaced' ? 'server.conn.replaced' : 'server.conn.shutdown');
}

/**
 * 账号接口（HTTP）返回的中文错误：协议不变，服务器仍然只发中文 { error }。
 * 简体中文原样显示；英文界面不显示中文原文，改用这一场景的英文说明（例如“保存失败，请稍后再试”）。
 */
export function httpErrorText(message: string, fallback: MessageKey, lang: Language = getLanguage()): string {
  return lang === 'zh-CN' ? message : translate(lang, fallback);
}
