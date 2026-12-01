// 节日季（Seasonal Layer）：唯一的一份季节配置。所有画面、声音、台词、外观都从这里读“现在是什么季节”。
// 季节只是表现层：不改变任何牌局规则、随机数、牌组 / 牌靴 / 转轮、派彩、概率或胜率（见 tests/season.test.ts）。
//
// 日期按 UTC+8（马来西亚时间，与每日补给同一个时钟）计算，服务器与所有设备算出的结果一样；
// 跨年的季节（12 月 → 1 月）正确处理；季节结束后自动回到默认主题，不会因为过期而无法启动。

export type SeasonId = 'default' | 'christmas';

export interface SeasonConfig {
  id: Exclude<SeasonId, 'default'>;
  /** 显示名称 */
  name: string;
  en: string;
  /** 每年的开始 / 结束日期（MM-DD，含首尾两天，UTC+8）；结束日期早于开始日期表示跨年 */
  start: string;
  end: string;
  /** 主题色（界面 CSS 变量与 3D 装饰共用） */
  colors: { burgundy: string; evergreen: string; gold: string; snow: string; midnight: string; berry: string };
  /** 下雪（3D 窗外与加载页 / 首页的界面雪花）：每种画质的粒子数，手机再减半 */
  snow: { perWindow: Record<'low' | 'medium' | 'high' | 'ultra', number>; speed: number; wind: number; size: number };
  /** 加载阶段的文字（与真实的启动步骤一一对应，见 boot.ts） */
  bootLabels: { core: string; gl: string; scene: string; shaders: string; frames: string; ready: string };
}

export const SEASONS: Record<Exclude<SeasonId, 'default'>, SeasonConfig> = {
  christmas: {
    id: 'christmas',
    name: '圣诞季',
    en: 'CHRISTMAS SEASON',
    start: '12-01',
    end: '01-06',
    colors: { burgundy: '#5c1420', evergreen: '#173a2a', gold: '#e9cf86', snow: '#f4f1ea', midnight: '#0e1630', berry: '#b3202e' },
    snow: { perWindow: { low: 26, medium: 48, high: 80, ultra: 120 }, speed: 0.55, wind: 0.18, size: 0.05 },
    bootLabels: {
      core: '正在推开俱乐部的大门',
      gl: '正在布置圣诞牌桌',
      scene: '叫醒动物们，换上圣诞装',
      shaders: '正在点亮圣诞树',
      frames: '窗外下雪了，正在入座',
      ready: '欢迎来到圣诞俱乐部',
    },
  },
};

const TZ_MS = 8 * 3600_000;

/** UTC+8 的 [年, 月, 日] */
function dayParts(now: number): [number, number, number] {
  const d = new Date(now + TZ_MS);
  return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()];
}

const md = (s: string): number => {
  const [m, d] = s.split('-').map(Number);
  return m * 100 + d;
};

/** 某个季节在 now 这一刻是否在进行中（含首尾两天） */
export function inSeason(cfg: Pick<SeasonConfig, 'start' | 'end'>, now: number): boolean {
  const [, m, d] = dayParts(now);
  const today = m * 100 + d;
  const a = md(cfg.start);
  const b = md(cfg.end);
  return a <= b ? today >= a && today <= b : today >= a || today <= b;
}

/** 按日期，现在是什么季节（不考虑玩家设置；服务器用这个） */
export function seasonAt(now = Date.now()): SeasonId {
  for (const cfg of Object.values(SEASONS)) if (inSeason(cfg, now)) return cfg.id;
  return 'default';
}

/**
 * 这一季的编号（例如 christmas-2026：跨年的季节按开始那一年算），
 * 用来记住“这一季的欢迎页已经看过了”——明年的圣诞季会再显示一次。
 */
export function seasonKey(id: SeasonId, now = Date.now()): string {
  if (id === 'default') return 'default';
  const cfg = SEASONS[id];
  const [y, m, d] = dayParts(now);
  const startYear = md(cfg.start) > md(cfg.end) && m * 100 + d <= md(cfg.end) ? y - 1 : y;
  return `${id}-${startYear}`;
}

export type SeasonPreference = 'auto' | 'on' | 'off';
export const isSeasonPreference = (v: unknown): v is SeasonPreference => v === 'auto' || v === 'on' || v === 'off';

/**
 * 实际使用的季节：玩家设置（自动 / 一直开 / 关闭）优先，其次是网址里的 ?season=（测试用），最后按日期。
 * “一直开”在不是节日的日子里也打开最近的节日主题（目前只有圣诞）。
 */
export function effectiveSeason(pref: SeasonPreference, now = Date.now(), urlOverride?: string | null): SeasonId {
  if (urlOverride === 'christmas' || urlOverride === 'default') return urlOverride;
  if (pref === 'off') return 'default';
  if (pref === 'on') return 'christmas';
  return seasonAt(now);
}

// ───────────── 台词用的“当前季节” ─────────────
// 台词由服务器 / 本地控制器挑选（core 代码，不能读浏览器的设置）：
//   浏览器：seasonStore 设置成玩家实际看到的季节（本地对局的台词与画面一致）；
//   服务器：启动时设为 'auto'（按日期）；
//   没有设置（例如单元测试）：不用节日台词，结果不随日期变化。
let dialogueSeasonSetting: SeasonId | 'auto' | null = null;
export function setDialogueSeason(s: SeasonId | 'auto' | null) {
  dialogueSeasonSetting = s;
}
export function dialogueSeason(now = Date.now()): SeasonId {
  if (dialogueSeasonSetting === 'auto') return seasonAt(now);
  return dialogueSeasonSetting ?? 'default';
}
