// 版本号与问题报告用的诊断信息。
// 不上传任何东西：玩家点“报告问题”时只是打开一个预先填好的 GitHub 页面，提交前可以查看、修改；
// “复制诊断信息”只写进剪贴板。诊断信息里没有昵称、存档内容、登录信息或任何令牌。

import { getLanguage, translate, type Language } from '../i18n';

export const REPO_URL = 'https://github.com/MRtimot/animal-poker-club';

/** 构建时写进 index.html 的版本（提交的短哈希，见 vite.config.ts）；本机开发时是 dev */
export function appVersion(doc: Pick<Document, 'querySelector'> | undefined = typeof document !== 'undefined' ? document : undefined): string {
  const v = doc?.querySelector<HTMLMetaElement>('meta[name="apc-build"]')?.content?.trim();
  return v && /^[0-9a-z.-]{1,40}$/i.test(v) ? v : 'dev';
}

export interface DiagnosticsInput {
  version: string;
  /** 当前页面（gameStore.screen） */
  screen: string;
  quality: string;
  autoQuality: boolean;
  /** 'guest' | 'signedIn'（不带账号名称） */
  identity: string;
  viewport: { w: number; h: number; dpr: number };
  touch: boolean;
  language: string;
  /** 浏览器标识（只在“复制诊断信息”里；GitHub 链接里不带，由玩家自己填设备） */
  userAgent?: string;
  time: Date;
}

/** 诊断信息的文字（每行一项）。按界面语言写标签；简体中文与原来逐字相同 */
export function diagnosticsText(d: DiagnosticsInput, withUserAgent = true, lang: Language = getLanguage()): string {
  const L = (k: 'version' | 'screen' | 'quality' | 'identity' | 'viewport' | 'language' | 'time' | 'browser', v: string) => translate(lang, `prefs.diag.${k}`, { v });
  const lines = [
    L('version', d.version),
    L('screen', d.screen),
    L('quality', `${d.quality}${d.autoQuality ? translate(lang, 'prefs.diag.auto') : ''}`),
    L('identity', translate(lang, d.identity === 'signedIn' ? 'prefs.diag.signedIn' : 'prefs.diag.guest')),
    L('viewport', `${d.viewport.w}×${d.viewport.h} @${d.viewport.dpr}x${d.touch ? translate(lang, 'prefs.diag.touch') : ''}`),
    L('language', d.language),
    L('time', d.time.toISOString()),
  ];
  if (withUserAgent && d.userAgent) lines.push(L('browser', d.userAgent));
  return lines.join('\n');
}

/** 预先填好的 GitHub 问题报告页面（沿用仓库里问题模板的段落；按界面语言写，简体中文与原来逐字相同） */
export function bugReportUrl(d: DiagnosticsInput, lang: Language = getLanguage()): string {
  const T = (k: 'privacy' | 'what' | 'steps' | 'expected' | 'mode' | 'device' | 'info' | 'issueTitle') => translate(lang, `prefs.diag.${k}`);
  const body = [
    T('privacy'),
    '',
    T('what'),
    '',
    '',
    T('steps'),
    '1.',
    '2.',
    '3.',
    '',
    T('expected'),
    '',
    '',
    T('mode'),
    T('device'),
    '',
    T('info'),
    '```',
    diagnosticsText(d, false, lang),
    '```',
  ].join('\n');
  const q = new URLSearchParams({ template: 'bug_report.md', title: T('issueTitle'), body });
  return `${REPO_URL}/issues/new?${q.toString()}`;
}

/** 玩家反馈 / 建议（直接使用仓库里的模板） */
export function feedbackUrl(): string {
  return `${REPO_URL}/issues/new?${new URLSearchParams({ template: 'player_feedback.md' }).toString()}`;
}
