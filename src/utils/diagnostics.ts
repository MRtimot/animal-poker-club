// 版本号与问题报告用的诊断信息。
// 不上传任何东西：玩家点“报告问题”时只是打开一个预先填好的 GitHub 页面，提交前可以查看、修改；
// “复制诊断信息”只写进剪贴板。诊断信息里没有昵称、存档内容、登录信息或任何令牌。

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

/** 诊断信息的文字（每行一项） */
export function diagnosticsText(d: DiagnosticsInput, withUserAgent = true): string {
  const lines = [
    `版本：${d.version}`,
    `页面：${d.screen}`,
    `画质：${d.quality}${d.autoQuality ? '（自动）' : ''}`,
    `身份：${d.identity === 'signedIn' ? '登录玩家' : '游客'}`,
    `画面：${d.viewport.w}×${d.viewport.h} @${d.viewport.dpr}x${d.touch ? ' · 触摸屏' : ''}`,
    `语言：${d.language}`,
    `时间：${d.time.toISOString()}`,
  ];
  if (withUserAgent && d.userAgent) lines.push(`浏览器：${d.userAgent}`);
  return lines.join('\n');
}

/** 预先填好的 GitHub 问题报告页面（沿用仓库里问题模板的段落） */
export function bugReportUrl(d: DiagnosticsInput): string {
  const body = [
    '<!-- 请不要填写密码、登录令牌、邮箱等私人资料。 -->',
    '',
    '**发生了什么**',
    '',
    '',
    '**怎样可以再次出现（步骤）**',
    '1.',
    '2.',
    '3.',
    '',
    '**原本应该怎样**',
    '',
    '',
    '**玩法**：德州 / 21 点 / 百家乐 / 老虎机（哪一台）/ 在线房间 / 其他',
    '**设备与浏览器**：例如 iPhone 15 · Safari，Windows · Chrome',
    '',
    '**诊断信息**（游戏自动填写，可以删改）',
    '```',
    diagnosticsText(d, false),
    '```',
  ].join('\n');
  const q = new URLSearchParams({ template: 'bug_report.md', title: '[问题] ', body });
  return `${REPO_URL}/issues/new?${q.toString()}`;
}

/** 玩家反馈 / 建议（直接使用仓库里的模板） */
export function feedbackUrl(): string {
  return `${REPO_URL}/issues/new?${new URLSearchParams({ template: 'player_feedback.md' }).toString()}`;
}
