// 五台机器的玩法配置（服务器与客户端共用同一份）。每台机器只有配置不同：同一个引擎、同一套判奖、同一个随机数。
// 转轮由“每种符号有几个”按固定规则均匀排开（spreadStrip，确定性，没有随机）：配置透明，理论返还率可以精确计算（theory.ts）。
// 改动这里的任何数字都会改变理论返还率：改完运行 `npm run sim:slot`（精确理论值 + 大量模拟）与 tests/slot*.test.ts。
import type { MachineConfig, SlotMachineId, SymbolDef } from './types';

/**
 * 把“符号 → 个数”均匀排成一圈转轮（确定性）：每种符号的理想位置均匀分布，再按位置排序。
 * 同一种符号不会扎堆，排列只由配置决定。
 */
export function spreadStrip(counts: readonly (readonly [string, number])[]): string[] {
  const L = counts.reduce((s, [, n]) => s + n, 0);
  const slots: { at: number; order: number; id: string }[] = [];
  counts.forEach(([id, n], i) => {
    const gap = L / n;
    const phase = ((i * 0.618) % 1) * gap;
    for (let k = 0; k < n; k++) slots.push({ at: (phase + k * gap) % L, order: i, id });
  });
  slots.sort((a, b) => a.at - b.at || a.order - b.order);
  return slots.map((s) => s.id);
}

const S = (id: string, name: string, en: string, kind: SymbolDef['kind'], rarity: SymbolDef['rarity'], pays: SymbolDef['pays']): SymbolDef => ({ id, name, en, kind, rarity, pays });

/** 3 × 3 的 5 条线：三行 + 两条对角线 */
const LINES_3X3 = [
  [1, 1, 1],
  [0, 0, 0],
  [2, 2, 2],
  [0, 1, 2],
  [2, 1, 0],
];

/** 5 × 3 的前 20 条线（常见的标准线形；前 10 条给 10 线机器） */
const LINES_5X3 = [
  [1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0],
  [2, 2, 2, 2, 2],
  [0, 1, 2, 1, 0],
  [2, 1, 0, 1, 2],
  [0, 0, 1, 2, 2],
  [2, 2, 1, 0, 0],
  [1, 0, 0, 0, 1],
  [1, 2, 2, 2, 1],
  [1, 0, 1, 2, 1],
  [1, 2, 1, 0, 1],
  [0, 1, 0, 1, 0],
  [2, 1, 2, 1, 2],
  [0, 1, 1, 1, 0],
  [2, 1, 1, 1, 2],
  [1, 1, 0, 1, 1],
  [1, 1, 2, 1, 1],
  [0, 2, 0, 2, 0],
  [2, 0, 2, 0, 2],
  [0, 2, 2, 2, 0],
];

const DEFAULT_TIERS = { big: 10, mega: 25, epic: 50 };

// ───────────── 01 ROYAL LION：经典机械三轮，金色百搭每个 ×2 ─────────────
const ROYAL_SYMBOLS: SymbolDef[] = [
  S('lion', '狮王印', 'LION SEAL', 'wild', 'special', { 3: 600 }),
  S('crown', '王冠', 'CROWN', 'regular', 'high', { 3: 120 }),
  S('ruby', '红宝石', 'RUBY', 'regular', 'high', { 3: 60 }),
  S('scepter', '权杖', 'SCEPTER', 'regular', 'mid', { 3: 30 }),
  S('bar', '金条', 'GOLD BAR', 'regular', 'mid', { 3: 16 }),
  S('coin', '金币', 'COIN', 'regular', 'low', { 2: 1, 3: 8 }),
  S('blank', '空位', 'BLANK', 'regular', 'low', {}),
];
const ROYAL_COUNTS: [string, number][] = [
  ['lion', 1],
  ['crown', 2],
  ['ruby', 3],
  ['scepter', 4],
  ['bar', 5],
  ['coin', 6],
  ['blank', 11],
];

// ───────────── 02 FOX FORTUNE：午夜狐面，月亮分散 ─────────────
const FOX_SYMBOLS: SymbolDef[] = [
  S('mask', '狐面', 'FOX MASK', 'wild', 'special', { 3: 70, 4: 280, 5: 1400 }),
  S('moon', '满月', 'FULL MOON', 'scatter', 'special', { 3: 4, 4: 20, 5: 100 }),
  S('amethyst', '紫晶', 'AMETHYST', 'regular', 'high', { 3: 55, 4: 200, 5: 700 }),
  S('lantern', '狐火灯笼', 'FOXFIRE LANTERN', 'regular', 'high', { 3: 40, 4: 140, 5: 420 }),
  S('key', '金钥匙', 'GOLDEN KEY', 'regular', 'mid', { 3: 28, 4: 85, 5: 280 }),
  S('A', 'A', 'ACE', 'regular', 'low', { 3: 15, 4: 40, 5: 150 }),
  S('K', 'K', 'KING', 'regular', 'low', { 3: 12, 4: 35, 5: 120 }),
  S('Q', 'Q', 'QUEEN', 'regular', 'low', { 3: 8, 4: 25, 5: 80 }),
  S('J', 'J', 'JACK', 'regular', 'low', { 3: 7, 4: 20, 5: 70 }),
];
const FOX_COUNTS: [string, number][] = [
  ['mask', 1],
  ['moon', 2],
  ['amethyst', 2],
  ['lantern', 3],
  ['key', 4],
  ['A', 5],
  ['K', 5],
  ['Q', 6],
  ['J', 6],
];

// ───────────── 03 PANDA BAMBOO：20 线，低波动，经常有小奖 ─────────────
const PANDA_SYMBOLS: SymbolDef[] = [
  S('panda', '熊猫', 'PANDA', 'wild', 'special', { 3: 45, 4: 180, 5: 700 }),
  S('lotus', '玉莲', 'JADE LOTUS', 'scatter', 'special', { 3: 2, 4: 10, 5: 40 }),
  S('jade', '玉璧', 'JADE DISC', 'regular', 'high', { 3: 35, 4: 110, 5: 350 }),
  S('koi', '锦鲤', 'KOI', 'regular', 'high', { 3: 27, 4: 90, 5: 270 }),
  S('teapot', '茶壶', 'TEAPOT', 'regular', 'mid', { 3: 18, 4: 55, 5: 180 }),
  S('bamboo', '竹子', 'BAMBOO', 'regular', 'mid', { 3: 14, 4: 45, 5: 140 }),
  S('A', 'A', 'ACE', 'regular', 'low', { 3: 9, 4: 27, 5: 90 }),
  S('K', 'K', 'KING', 'regular', 'low', { 3: 9, 4: 21, 5: 70 }),
  S('Q', 'Q', 'QUEEN', 'regular', 'low', { 3: 7, 4: 18, 5: 55 }),
  S('J', 'J', 'JACK', 'regular', 'low', { 3: 5, 4: 14, 5: 45 }),
];
const PANDA_COUNTS: [string, number][] = [
  ['panda', 2],
  ['lotus', 2],
  ['jade', 2],
  ['koi', 2],
  ['teapot', 3],
  ['bamboo', 3],
  ['A', 4],
  ['K', 4],
  ['Q', 4],
  ['J', 4],
];

// ───────────── 04 TIGER RUSH：243 路，快节奏 ─────────────
const TIGER_SYMBOLS: SymbolDef[] = [
  S('tiger', '虎魂', 'TIGER SPIRIT', 'wild', 'special', {}),
  S('claw', '虎爪', 'TIGER CLAW', 'regular', 'high', { 3: 40, 4: 120, 5: 500 }),
  S('flame', '烈焰', 'FLAME', 'regular', 'high', { 3: 30, 4: 80, 5: 300 }),
  S('ingot', '金锭', 'GOLD INGOT', 'regular', 'mid', { 3: 20, 4: 50, 5: 150 }),
  S('drum', '战鼓', 'WAR DRUM', 'regular', 'mid', { 3: 15, 4: 40, 5: 100 }),
  S('A', 'A', 'ACE', 'regular', 'low', { 3: 10, 4: 20, 5: 50 }),
  S('K', 'K', 'KING', 'regular', 'low', { 3: 8, 4: 15, 5: 40 }),
  S('Q', 'Q', 'QUEEN', 'regular', 'low', { 3: 5, 4: 10, 5: 30 }),
  S('J', 'J', 'JACK', 'regular', 'low', { 3: 5, 4: 10, 5: 25 }),
];
const TIGER_COUNTS: [string, number][] = [
  ['claw', 2],
  ['flame', 3],
  ['ingot', 3],
  ['drum', 4],
  ['A', 5],
  ['K', 5],
  ['Q', 6],
  ['J', 6],
];
const TIGER_WILD_REEL: [string, number][] = [...TIGER_COUNTS, ['tiger', 2]];

// ───────────── 05 DARK MOON：10 线，极高波动，狼眼百搭 ×3，血月分散 ─────────────
const MOON_SYMBOLS: SymbolDef[] = [
  S('eye', '狼眼', 'WOLF EYE', 'wild', 'special', { 3: 60, 4: 400, 5: 4000 }),
  S('bloodmoon', '血月', 'BLOOD MOON', 'scatter', 'special', { 3: 2, 4: 25, 5: 400 }),
  S('raven', '渡鸦', 'RAVEN', 'regular', 'high', { 3: 40, 4: 160, 5: 800 }),
  S('rose', '黑玫瑰', 'BLACK ROSE', 'regular', 'high', { 3: 30, 4: 100, 5: 350 }),
  S('candle', '残烛', 'CANDLE', 'regular', 'mid', { 3: 18, 4: 50, 5: 150 }),
  S('A', 'A', 'ACE', 'regular', 'low', { 3: 5, 4: 20, 5: 60 }),
  S('K', 'K', 'KING', 'regular', 'low', { 3: 4, 4: 15, 5: 50 }),
  S('Q', 'Q', 'QUEEN', 'regular', 'low', { 3: 4, 4: 12, 5: 40 }),
  S('J', 'J', 'JACK', 'regular', 'low', { 3: 3, 4: 10, 5: 30 }),
];
const MOON_COUNTS: [string, number][] = [
  ['eye', 1],
  ['bloodmoon', 2],
  ['raven', 2],
  ['rose', 2],
  ['candle', 3],
  ['A', 5],
  ['K', 6],
  ['Q', 6],
  ['J', 7],
];

/** 同一份符号个数，每一列从不同的位置开始（只是排列不同，符号分布不变） */
const rotate = (strip: string[], k: number) => [...strip.slice(k % strip.length), ...strip.slice(0, k % strip.length)];
const five = (counts: [string, number][]) => Array.from({ length: 5 }, (_, r) => rotate(spreadStrip(counts), r * 7));

export const MACHINES: Record<SlotMachineId, MachineConfig> = {
  'royal-lion': {
    id: 'royal-lion',
    name: '狮王御宝',
    en: 'ROYAL LION',
    theme: 'Luxury Fortune · 奢华王者',
    reels: 3,
    rows: 3,
    mode: 'lines',
    lines: LINES_3X3,
    bets: [5, 10, 25, 50, 100, 250],
    unit: 5,
    symbols: ROYAL_SYMBOLS,
    strips: [0, 1, 2].map((r) => rotate(spreadStrip(ROYAL_COUNTS), r * 5)),
    wildMultiplier: 2,
    wildMultiplierStacks: true,
    tiers: DEFAULT_TIERS,
    timing: { firstStop: 1250, stagger: 420, anticipation: 900, settle: 420, quickStop: 380 },
  },
  'fox-fortune': {
    id: 'fox-fortune',
    name: '狐运午夜',
    en: 'FOX FORTUNE',
    theme: 'Midnight Trickster · 午夜诡狐',
    reels: 5,
    rows: 3,
    mode: 'lines',
    lines: LINES_5X3.slice(0, 10),
    bets: [10, 20, 50, 100, 200, 500],
    unit: 10,
    symbols: FOX_SYMBOLS,
    strips: five(FOX_COUNTS),
    wildMultiplier: 1,
    wildMultiplierStacks: false,
    tiers: DEFAULT_TIERS,
    timing: { firstStop: 1050, stagger: 260, anticipation: 1100, settle: 380, quickStop: 380 },
  },
  'panda-bamboo': {
    id: 'panda-bamboo',
    name: '竹影熊猫',
    en: 'PANDA BAMBOO',
    theme: 'Premium Bamboo Dreams · 竹林好梦',
    reels: 5,
    rows: 3,
    mode: 'lines',
    lines: LINES_5X3,
    bets: [20, 40, 100, 200, 400],
    unit: 20,
    symbols: PANDA_SYMBOLS,
    strips: five(PANDA_COUNTS),
    wildMultiplier: 1,
    wildMultiplierStacks: false,
    tiers: DEFAULT_TIERS,
    timing: { firstStop: 1200, stagger: 300, anticipation: 800, settle: 360, quickStop: 380 },
  },
  'tiger-rush': {
    id: 'tiger-rush',
    name: '猛虎疾风',
    en: 'TIGER RUSH',
    theme: 'Wild Energy · 狂野力量',
    reels: 5,
    rows: 3,
    mode: 'ways',
    lines: [],
    bets: [25, 50, 100, 250, 500],
    unit: 25,
    symbols: TIGER_SYMBOLS,
    strips: [TIGER_COUNTS, TIGER_WILD_REEL, TIGER_WILD_REEL, TIGER_WILD_REEL, TIGER_COUNTS].map((c, r) => rotate(spreadStrip(c), r * 7)),
    wildMultiplier: 1,
    wildMultiplierStacks: false,
    tiers: DEFAULT_TIERS,
    timing: { firstStop: 620, stagger: 140, anticipation: 0, settle: 260, quickStop: 260 },
  },
  'dark-moon': {
    id: 'dark-moon',
    name: '暗月',
    en: 'DARK MOON',
    theme: 'Shadow Fortune · 暗影命运',
    reels: 5,
    rows: 3,
    mode: 'lines',
    lines: LINES_5X3.slice(0, 10),
    bets: [10, 20, 50, 100, 200, 500],
    unit: 10,
    symbols: MOON_SYMBOLS,
    strips: five(MOON_COUNTS),
    wildMultiplier: 3,
    wildMultiplierStacks: false,
    tiers: DEFAULT_TIERS,
    timing: { firstStop: 1500, stagger: 380, anticipation: 1600, settle: 900, quickStop: 420 },
  },
};

export function machineById(id: SlotMachineId): MachineConfig {
  return MACHINES[id];
}

/** 每台机器的波动性描述（只是配置的说明，不影响结果） */
export const MACHINE_VOLATILITY: Record<SlotMachineId, 'low' | 'medium' | 'high' | 'very-high'> = {
  // 按每转派彩倍数的标准差（100 万转模拟）：熊猫 ≈ 2.1、猛虎 ≈ 2.4、狐狸 ≈ 2.9、狮王 ≈ 5.1、暗月 ≈ 6.4
  'royal-lion': 'high',
  'fox-fortune': 'medium',
  'panda-bamboo': 'low',
  'tiger-rush': 'medium',
  'dark-moon': 'very-high',
};
