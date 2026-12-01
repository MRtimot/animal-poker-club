// 每个画面 / 每台老虎机的雪（SnowProfile）。都是同一个 ChristmasSnowSystem，只是参数不同。
// 牌桌与老虎机：雪绕开中间的牌桌 / 转轮窗口和底部操作栏（clear），不会盖住牌、筹码与按钮；
// 那里主要是窗外的雪（3D 场景里的窗户），画面上的雪只是边缘的一点前景。
import type { SlotMachineId } from '../../core/slot/types';
import type { SnowProfile } from './snowSim';

const BASE: Omit<SnowProfile, 'id'> = {
  density: 1,
  speed: 1,
  wind: 6,
  gust: 55,
  gustEvery: 22,
  foreground: 0.05,
  crystals: 0.22,
  tint: [255, 255, 255],
  clear: [],
  warm: [],
  fog: 0,
  z: 5,
};

const mk = (id: string, o: Partial<SnowProfile>): SnowProfile => ({ ...BASE, id, ...o });

/** 牌桌中间（牌、筹码）与底部操作栏：雪绕开 */
const TABLE_CLEAR = [
  { x: 0.5, y: 0.52, rx: 0.36, ry: 0.3 },
  { x: 0.5, y: 1.02, rx: 0.75, ry: 0.2 },
];
/** 老虎机的转轮窗口与底部操作栏 */
const REEL_CLEAR = [
  { x: 0.5, y: 0.4, rx: 0.3, ry: 0.27 },
  { x: 0.5, y: 1.02, rx: 0.75, ry: 0.2 },
];

export const SNOW_PROFILES = {
  /** 加载页：第一幕，在加载页的上面（加载页是不透明的） */
  loading: mk('loading', { density: 0.55, foreground: 0.03, z: 101, warm: [{ x: 0.15, y: 0.75, r: 0.12 }, { x: 0.82, y: 0.7, r: 0.12 }] }),
  /** 首页：满量的雪，圣诞树（右侧）附近略暖 */
  home: mk('home', { density: 1, warm: [{ x: 0.9, y: 0.35, r: 0.14 }] }),
  /** 模式选择、在线大厅、登录、收藏等界面：中等 */
  menu: mk('menu', { density: 0.7, foreground: 0.04 }),
  /** 德州：窗外的雪为主，画面上只有边缘一点 */
  texas: mk('texas', { density: 0.22, foreground: 0.02, speed: 0.8, clear: TABLE_CLEAR, gust: 30 }),
  /** 21 点：同上，更安静 */
  blackjack: mk('blackjack', { density: 0.2, foreground: 0.02, speed: 0.8, clear: TABLE_CLEAR, gust: 25 }),
  /** 百家乐：优雅、慢 */
  baccarat: mk('baccarat', { density: 0.2, foreground: 0.015, speed: 0.6, wind: 3, gust: 18, gustEvery: 34, clear: TABLE_CLEAR }),
  /** 老虎机大厅 */
  slotHub: mk('slotHub', { density: 0.5, foreground: 0.03, clear: [{ x: 0.5, y: 1.02, rx: 0.75, ry: 0.2 }] }),
} satisfies Record<string, SnowProfile>;

/** 五台机器各自的雪（同一个系统，不同参数） */
export const MACHINE_SNOW: Record<SlotMachineId, SnowProfile> = {
  // 皇家圣诞：金色的雪，慢而庄重
  'royal-lion': mk('royal-lion', { density: 0.35, speed: 0.75, wind: 4, gust: 20, tint: [255, 236, 190], crystals: 0.3, foreground: 0.03, clear: REEL_CLEAR }),
  // 狐狸的冬日好运：带蓝光的魔法冰晶，漂得多
  'fox-fortune': mk('fox-fortune', { density: 0.38, speed: 0.85, wind: 10, gust: 45, tint: [205, 225, 255], crystals: 0.45, foreground: 0.03, clear: REEL_CLEAR }),
  // 熊猫的圣诞梦：柔软、慢、几乎没有风
  'panda-bamboo': mk('panda-bamboo', { density: 0.32, speed: 0.55, wind: 2, gust: 10, gustEvery: 40, tint: [250, 255, 246], crystals: 0.12, foreground: 0.02, clear: REEL_CLEAR }),
  // 猛虎圣诞冲刺：快、风大、阵风多
  'tiger-rush': mk('tiger-rush', { density: 0.42, speed: 1.5, wind: 22, gust: 120, gustEvery: 12, tint: [255, 246, 236], crystals: 0.18, foreground: 0.05, clear: REEL_CLEAR }),
  // 黑暗圣诞：月光下的雪、雾、银色高光；很慢
  'dark-moon': mk('dark-moon', {
    density: 0.36,
    speed: 0.5,
    wind: 5,
    gust: 35,
    gustEvery: 26,
    tint: [214, 220, 240],
    crystals: 0.3,
    foreground: 0.035,
    clear: REEL_CLEAR,
    moon: { x: 0.5, y: 0.08, r: 0.3 },
    fog: 5,
  }),
};
