// ChristmasEnvironmentSystem 的控制部分（纯计算，可以单独测试）：
//   EnvironmentController   按画面选环境档案（首页 = 圣诞夜、牌桌 = 雪夜、暗月 = 黑暗圣诞……），
//                           再叠加临时事件（大奖、胜利、失败、失败演出），所有参数平滑过渡（不会“跳”）；
//   EnvironmentTime         自己的时钟（不看电脑现在几点）：天色在黄昏 → 夜 → 深夜之间极慢地循环（十分钟一圈）；
//   EnvironmentQualityController / EnvironmentLightBudget  按画质与设备决定额外的灯、雾、粒子；
//   玩家的“简化节日特效”：没有雾、没有闪烁与同步闪光、雪更少（节日主题仍在）；调试开关可以单独关掉每一项。
// 环境只是画面与声音：不读取、也不影响任何牌局、随机数、派彩或胜率。

export type EnvState = 'DEFAULT' | 'WINTER_DUSK' | 'CHRISTMAS_NIGHT' | 'SNOWY_NIGHT' | 'DARK_CHRISTMAS' | 'BIG_WIN' | 'VICTORY' | 'DEFEAT' | 'CINEMATIC';

/** 所有可调的环境数值（集中在这里，不散落在各个组件里） */
export interface EnvParams {
  /** 天色：0 黄昏 ~ 1 深夜 */
  sky: number;
  /** 月光强度 0 ~ 1 */
  moon: number;
  /** 月相 / 云遮：0 满月 ~ 1 被云遮住的弯月 */
  moonPhase: number;
  /** 云量 0 ~ 1 */
  clouds: number;
  /** 雾 0 ~ 1（窗外、暗月、失败演出） */
  fog: number;
  /** 雪的强度 0 ~ 1（雪系统自己负责粒子、物理、风与画质，这里只给强度） */
  snow: number;
  /** 风的倍率 */
  wind: number;
  /** 壁炉 0 ~ 1.5 */
  fireplace: number;
  /** 圣诞灯（树、花环）亮度倍率 */
  lights: number;
  /** 室内暖光倍率 */
  ambient: number;
  /** 蜡烛亮度 */
  candles: number;
  /** 0 普通的树 ~ 1 黑色的树（银色挂球、深红灯） */
  darkTree: number;
  /** 0 ~ 1：所有灯同步庆祝（大奖） */
  celebrate: number;
}

export interface EnvProfile {
  id: string;
  name: string;
  state: EnvState;
  params: EnvParams;
}

const NIGHT: EnvParams = { sky: 0.7, moon: 0.7, moonPhase: 0.1, clouds: 0.3, fog: 0.12, snow: 0.6, wind: 1, fireplace: 0.8, lights: 0.75, ambient: 1, candles: 0.8, darkTree: 0, celebrate: 0 };
const P = (id: string, name: string, state: EnvState, o: Partial<EnvParams> = {}): EnvProfile => ({ id, name, state, params: { ...NIGHT, ...o } });

/** 平时（不是圣诞季）：所有倍率都是“不改变原来的样子” */
export const DEFAULT_PARAMS: EnvParams = { sky: 0.7, moon: 0, moonPhase: 0, clouds: 0, fog: 0, snow: 0, wind: 1, fireplace: 1, lights: 1, ambient: 1, candles: 0, darkTree: 0, celebrate: 0 };

export const ENV_PROFILES = {
  default: { id: 'default', name: '默认', state: 'DEFAULT', params: DEFAULT_PARAMS } as EnvProfile,
  loading: P('loading', '冬日黄昏', 'WINTER_DUSK', { sky: 0.35, snow: 0.5, fireplace: 0.6 }),
  home: P('home', '圣诞夜', 'CHRISTMAS_NIGHT'),
  menu: P('menu', '圣诞夜', 'CHRISTMAS_NIGHT', { snow: 0.55 }),
  texas: P('texas', '奢华圣诞扑克夜', 'SNOWY_NIGHT', { snow: 0.8, wind: 1.2, clouds: 0.45, moon: 0.6, fireplace: 0.9 }),
  blackjack: P('blackjack', '圣诞 21 点酒廊', 'SNOWY_NIGHT', { snow: 0.75, wind: 1.1, clouds: 0.4, lights: 0.8, fireplace: 0.85 }),
  baccarat: P('baccarat', '优雅的圣诞百家乐厅', 'SNOWY_NIGHT', { snow: 0.65, wind: 0.7, clouds: 0.3, moon: 0.75, lights: 0.7, candles: 0.9 }),
  slotHub: P('slotHub', '圣诞娱乐大厅', 'SNOWY_NIGHT', { snow: 0.7, lights: 0.9, clouds: 0.35 }),
  'royal-lion': P('royal-lion', '皇家圣诞宫殿', 'SNOWY_NIGHT', { snow: 0.6, lights: 0.95, fireplace: 1, ambient: 1.1, moon: 0.75 }),
  'fox-fortune': P('fox-fortune', '冬夜午夜酒廊', 'SNOWY_NIGHT', { sky: 0.85, snow: 0.7, wind: 1.3, moon: 0.85, moonPhase: 0.35, lights: 0.7 }),
  'panda-bamboo': P('panda-bamboo', '积雪的竹林圣诞园', 'SNOWY_NIGHT', { sky: 0.5, snow: 0.55, wind: 0.4, clouds: 0.5, lights: 0.8, fog: 0.18 }),
  'tiger-rush': P('tiger-rush', '高能量圣诞房', 'SNOWY_NIGHT', { snow: 0.9, wind: 1.8, clouds: 0.55, lights: 1, fireplace: 1.1 }),
  'dark-moon': P('dark-moon', '黑暗圣诞冬夜', 'DARK_CHRISTMAS', { sky: 1, moon: 0.95, moonPhase: 0, clouds: 0.25, fog: 0.4, snow: 0.45, wind: 1.4, fireplace: 0.45, lights: 0.55, ambient: 0.65, candles: 1, darkTree: 1 }),
} satisfies Record<string, EnvProfile>;

export type EnvProfileId = keyof typeof ENV_PROFILES;

/** 现在在哪个画面（由应用状态得出；只用于选择档案） */
export interface EnvInput {
  season: boolean;
  loading: boolean;
  screen: string;
  kind: 'texas' | 'bj' | 'bac' | 'slot' | null;
  machine: string | null;
  /** 全局失败演出：没有 / 结果揭晓阶段 / 电影化阶段 */
  defeat: 'none' | 'result' | 'cinematic';
}

/** 选择档案：同一个画面永远得到同一个档案 */
export function selectProfile(i: EnvInput): EnvProfileId {
  if (!i.season) return 'default';
  if (i.loading) return 'loading';
  if (i.screen === 'home') return 'home';
  if (i.screen === 'slots') return 'slotHub';
  if (i.screen === 'game') {
    if (i.kind === 'slot' && i.machine && i.machine in ENV_PROFILES) return i.machine as EnvProfileId;
    if (i.kind === 'bac') return 'baccarat';
    if (i.kind === 'bj') return 'blackjack';
    return 'texas';
  }
  return 'menu';
}

export type EnvQuality = 'low' | 'medium' | 'high' | 'ultra';

/** 环境的画质：手机最多“中”；灯光预算（额外的点光源数量，按优先级：壁炉 → 圣诞树 → 窗外月光） */
export function envQuality(settingsQuality: EnvQuality, mobile: boolean): EnvQuality {
  if (!mobile) return settingsQuality;
  return settingsQuality === 'low' ? 'low' : 'medium';
}
export const LIGHT_BUDGET: Record<EnvQuality, { fireplace: boolean; tree: boolean; moon: boolean; fogShader: boolean; embers: number; candles: number }> = {
  low: { fireplace: false, tree: false, moon: false, fogShader: false, embers: 0, candles: 4 },
  medium: { fireplace: true, tree: false, moon: false, fogShader: true, embers: 24, candles: 8 },
  high: { fireplace: true, tree: true, moon: false, fogShader: true, embers: 48, candles: 12 },
  ultra: { fireplace: true, tree: true, moon: true, fogShader: true, embers: 80, candles: 16 },
};

/** 调试开关（只在本机） */
export interface EnvToggles {
  env: boolean;
  snow: boolean;
  fog: boolean;
  fireplace: boolean;
  lights: boolean;
  moon: boolean;
}

const KEYS = Object.keys(NIGHT) as (keyof EnvParams)[];

export class EnvironmentController {
  profile: EnvProfileId = 'default';
  /** 现在实际使用的数值（每帧平滑地走向目标） */
  readonly now: EnvParams = { ...DEFAULT_PARAMS };
  /** 环境自己的时钟（秒），不依赖电脑的时间 */
  time = 0;
  /** 大奖 / 胜利：临时的叠加，自动衰减 */
  private bigWin = 0;
  private victory = 0;
  defeat: EnvInput['defeat'] = 'none';
  /** 玩家选择“简化节日特效” */
  calm = false;
  /** 系统“减少动态效果”：去掉闪光、同步庆祝与会动的雾（雾本身、雪、灯都保留） */
  reducedMotion = false;
  toggles: EnvToggles = { env: true, snow: true, fog: true, fireplace: true, lights: true, moon: true };

  setProfile(id: EnvProfileId) {
    this.profile = id;
  }

  /** 大奖：灯更亮、壁炉更暖、雪更大、所有灯同步庆祝，几秒后平滑回到原来的夜 */
  triggerBigWin(level = 1) {
    this.bigWin = Math.max(this.bigWin, Math.min(1, level));
  }
  triggerVictory(level = 0.5) {
    this.victory = Math.max(this.victory, Math.min(1, level));
  }

  get state(): EnvState {
    if (!this.toggles.env || this.profile === 'default') return 'DEFAULT';
    if (this.defeat === 'cinematic') return 'CINEMATIC';
    if (this.defeat === 'result') return 'DEFEAT';
    if (this.bigWin > 0.05) return 'BIG_WIN';
    if (this.victory > 0.05) return 'VICTORY';
    return ENV_PROFILES[this.profile].state;
  }

  /** 这一刻的目标数值：档案 → 天色的慢循环 → 事件叠加 → 简化特效 → 调试开关 */
  target(): EnvParams {
    if (!this.toggles.env || this.profile === 'default') return { ...DEFAULT_PARAMS };
    const t: EnvParams = { ...ENV_PROFILES[this.profile].params };
    // 天色：十分钟一圈，变化非常小（不会让人觉得“背景在变色”）
    t.sky = Math.min(1, Math.max(0, t.sky + 0.12 * Math.sin((this.time / 600) * Math.PI * 2)));
    // 云遮月：云量随时间慢慢变化
    t.clouds = Math.min(1, Math.max(0, t.clouds + 0.15 * Math.sin((this.time / 420) * Math.PI * 2 + 1.3)));
    if (this.defeat !== 'none') {
      // 失败：圣诞的东西都还在（雪、月亮、树），只是灯暗下来、壁炉没那么暖、雾多一点
      t.lights *= 0.5;
      t.fireplace *= 0.55;
      t.ambient *= 0.6;
      t.candles *= 0.6;
      t.fog = Math.min(1, t.fog + 0.18);
      if (this.defeat === 'cinematic') t.fog = Math.min(1, t.fog + 0.1 + (this.reducedMotion ? 0 : 0.08 * Math.sin(this.time * 0.7)));
      t.snow = Math.max(t.snow * 0.8, 0.25);
    }
    const w = this.bigWin;
    if (w > 0) {
      t.lights = t.lights * (1 + 0.7 * w);
      t.fireplace = Math.min(1.5, t.fireplace * (1 + 0.35 * w));
      t.ambient *= 1 + 0.15 * w;
      t.snow = t.snow + (1 - t.snow) * w;
      t.celebrate = w;
    }
    if (this.victory > 0) {
      t.lights *= 1 + 0.3 * this.victory;
      t.celebrate = Math.max(t.celebrate, 0.35 * this.victory);
    }
    if (this.reducedMotion) t.celebrate = 0;
    if (this.calm) {
      t.fog = 0;
      t.celebrate = 0;
      t.snow *= 0.6;
      t.wind = Math.min(t.wind, 0.8);
    }
    if (!this.toggles.fog) t.fog = 0;
    if (!this.toggles.snow) t.snow = 0;
    if (!this.toggles.fireplace) t.fireplace = 0;
    if (!this.toggles.lights) {
      t.lights = 0;
      t.celebrate = 0;
    }
    if (!this.toggles.moon) t.moon = 0;
    return t;
  }

  /** 推进一帧：所有数值平滑地走向目标（约 1.5 秒过渡；大奖来得快、走得慢） */
  update(dt: number) {
    dt = Math.min(Math.max(dt, 0), 0.1);
    this.time += dt;
    if (this.bigWin > 0) this.bigWin = Math.max(0, this.bigWin - dt / 6);
    if (this.victory > 0) this.victory = Math.max(0, this.victory - dt / 3);
    const t = this.target();
    for (const k of KEYS) {
      const rising = t[k] > this.now[k];
      const rate = (k === 'lights' || k === 'celebrate') && rising && this.bigWin > 0 ? 5 : 1.6;
      this.now[k] += (t[k] - this.now[k]) * (1 - Math.exp(-rate * dt));
    }
    return this.now;
  }
}

/** 全局唯一的环境控制器（所有场景共用；场景切换时数值继续平滑过渡） */
export const environment = new EnvironmentController();
