// 圣诞收藏（Christmas Collection）的规则部分：物品登记表、稀有度、解锁条件、里程碑、存档格式与迁移。
// 纯计算（不碰浏览器、不碰牌局），可以单独测试。
//
// 全部都是“纯装扮”：没有任何一件会改变随机数、概率、胜率、派彩、庄家规则或任何结果。稀有度只代表收藏的
// 难得程度。解锁是确定的进度（按这一季玩了多少、赢了多少），不是随机掉落，也不能用钱买。
// 解锁只看“这一季”的统计：第一次在这一季打开游戏时记下当时的统计（基线），之后增加的部分才算。
import type { Stats } from '../../progress/progression';
import type { AnimalConfig, Species } from '../player/profile';
import type { SlotMachineId } from '../slot/types';

export type CollectionCategory = 'ANIMAL' | 'OUTFIT' | 'CARD_BACK' | 'CHIP' | 'TABLE' | 'SLOT' | 'VFX' | 'EMOTE' | 'FRAME' | 'TITLE' | 'SPECIAL';
export type Rarity = 'COMMON' | 'UNCOMMON' | 'RARE' | 'EPIC' | 'LEGENDARY';

export const RARITY_ORDER: Rarity[] = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'];
/** 稀有度：名字 + 星数（不只靠颜色区分）+ 颜色 */
export const RARITY_INFO: Record<Rarity, { zh: string; stars: number; color: string }> = {
  COMMON: { zh: '普通', stars: 1, color: '#c9c2b4' },
  UNCOMMON: { zh: '少见', stars: 2, color: '#7fd0a0' },
  RARE: { zh: '稀有', stars: 3, color: '#7fb4ff' },
  EPIC: { zh: '史诗', stars: 4, color: '#c79bff' },
  LEGENDARY: { zh: '传说', stars: 5, color: '#f2cf72' },
};

export const CATEGORY_INFO: Record<CollectionCategory, { zh: string; icon: string }> = {
  ANIMAL: { zh: '圣诞动物', icon: '🎄' },
  OUTFIT: { zh: '圣诞装扮', icon: '🎅' },
  CARD_BACK: { zh: '牌背', icon: '🃏' },
  CHIP: { zh: '筹码', icon: '🪙' },
  TABLE: { zh: '牌桌', icon: '🎲' },
  SLOT: { zh: '老虎机', icon: '🎰' },
  VFX: { zh: '特效', icon: '✨' },
  EMOTE: { zh: '表情', icon: '💬' },
  FRAME: { zh: '头像框', icon: '🖼️' },
  TITLE: { zh: '称号', icon: '🏷️' },
  SPECIAL: { zh: '特别收藏', icon: '🌟' },
};

/** 这一季的进度（全部来自已有的统计：这一季增加了多少） */
export interface SeasonCounters {
  plays: number;
  wins: number;
  texas: number;
  texasWins: number;
  bj: number;
  bjWins: number;
  blackjacks: number;
  bac: number;
  bacWins: number;
  tieWins: number;
  slot: number;
  slotWins: number;
  bigWins: number;
  modes: number;
  machines: Record<SlotMachineId, number>;
}

/** 解锁条件（确定的，不是随机） */
export type UnlockCondition =
  | { type: 'PLAY_COUNT'; n: number; mode?: 'texas' | 'bj' | 'bac' | 'slot' }
  | { type: 'WIN_COUNT'; n: number; mode?: 'texas' | 'bj' | 'bac' | 'slot' }
  | { type: 'GAME_MODES'; n: number }
  | { type: 'MACHINE_SPINS'; machine: SlotMachineId; n: number }
  | { type: 'STAT'; key: 'blackjacks' | 'tieWins' | 'bigWins'; n: number; label: string }
  | { type: 'CATEGORY_COMPLETE'; category: CollectionCategory }
  | { type: 'COLLECTION_PROGRESS'; pct: number };

/** 装备后的效果（全部是外观） */
export type ItemEffect =
  | { kind: 'animal'; species: Species }
  | { kind: 'outfit'; patch: Partial<Pick<AnimalConfig, 'outfit' | 'outfitColor' | 'hat' | 'accessory'>> }
  | { kind: 'cardBack'; skin: string }
  | { kind: 'chip'; skin: string }
  | { kind: 'table'; theme: string }
  | { kind: 'vfx'; color: string }
  | { kind: 'frame'; frame: string }
  | { kind: 'title'; title: string }
  | { kind: 'emote'; emoji: string }
  | { kind: 'auto' }
  | { kind: 'none' };

export interface CollectionItem {
  id: string;
  season: 'CHRISTMAS';
  category: CollectionCategory;
  name: string;
  description: string;
  rarity: Rarity;
  icon: string;
  unlock: UnlockCondition;
  effect: ItemEffect;
  /** 每一件都是纯装扮（类型上就固定为 true） */
  cosmeticOnly: true;
}

const I = (id: string, category: CollectionCategory, name: string, rarity: Rarity, icon: string, unlock: UnlockCondition, effect: ItemEffect, description: string): CollectionItem => ({
  id,
  season: 'CHRISTMAS',
  category,
  name,
  description,
  rarity,
  icon,
  unlock,
  effect,
  cosmeticOnly: true,
});

export const CHRISTMAS_COLLECTION: CollectionItem[] = [
  // 🎄 圣诞动物：装备 = 换成这只动物 + 它的圣诞装（动物本身仍需要按等级解锁）
  I('xmas-animal-panda', 'ANIMAL', '圣诞熊猫', 'COMMON', '🐼', { type: 'PLAY_COUNT', n: 10 }, { kind: 'animal', species: 'panda' }, '戴着圣诞帽、穿着酒红毛衣的熊猫，还没睡醒。'),
  I('xmas-animal-cat', 'ANIMAL', '圣诞猫', 'UNCOMMON', '🐱', { type: 'WIN_COUNT', n: 5 }, { kind: 'animal', species: 'cat' }, '黑色圣诞西装、红色领结与金铃铛。'),
  I('xmas-animal-rabbit', 'ANIMAL', '圣诞兔', 'UNCOMMON', '🐰', { type: 'GAME_MODES', n: 3 }, { kind: 'animal', species: 'rabbit' }, '红围巾和雪花毛衣，第一次见到雪有点紧张。'),
  I('xmas-animal-fox', 'ANIMAL', '冬夜狐狸', 'RARE', '🦊', { type: 'WIN_COUNT', n: 15 }, { kind: 'animal', species: 'fox' }, '午夜蓝的冬衣与金色挂饰，笑得很狡猾。'),
  I('xmas-animal-monkey', 'ANIMAL', '圣诞猴', 'RARE', '🐵', { type: 'PLAY_COUNT', n: 60 }, { kind: 'animal', species: 'monkey' }, '最吵的那只，戴着圣诞帽到处跑。'),
  I('xmas-animal-tiger', 'ANIMAL', '圣诞猛虎', 'EPIC', '🐯', { type: 'WIN_COUNT', n: 40 }, { kind: 'animal', species: 'tiger' }, '暗红冬衣与金色细节，气势逼人。'),
  I('xmas-animal-lion', 'ANIMAL', '圣诞狮王', 'LEGENDARY', '🦁', { type: 'COLLECTION_PROGRESS', pct: 75 }, { kind: 'animal', species: 'lion' }, '酒红天鹅绒外套与王冠——俱乐部的圣诞之王。'),
  // 🎅 装扮
  I('xmas-hat-santa', 'OUTFIT', '圣诞帽', 'COMMON', '🎅', { type: 'PLAY_COUNT', n: 1 }, { kind: 'outfit', patch: { hat: 'santa' } }, '经典的红白圣诞帽。'),
  I('xmas-sweater', 'OUTFIT', '圣诞毛衣', 'COMMON', '🎄', { type: 'PLAY_COUNT', n: 5 }, { kind: 'outfit', patch: { outfit: 'xmasSweater', outfitColor: '#9e1424' } }, '针织的雪花与松树条纹。'),
  I('xmas-scarf', 'OUTFIT', '冬日围巾', 'UNCOMMON', '🧣', { type: 'GAME_MODES', n: 2 }, { kind: 'outfit', patch: { accessory: 'scarf', outfitColor: '#b3202e' } }, '绕颈一圈，一端垂在胸前。'),
  I('xmas-bell', 'OUTFIT', '红结金铃', 'RARE', '🔔', { type: 'STAT', key: 'blackjacks', n: 1, label: '21 点拿到黑杰克' }, { kind: 'outfit', patch: { accessory: 'bell' } }, '红色蝴蝶结配一只小金铃。'),
  I('xmas-velvet-royal', 'OUTFIT', '皇家圣诞外套', 'EPIC', '👑', { type: 'WIN_COUNT', n: 25 }, { kind: 'outfit', patch: { outfit: 'velvet', outfitColor: '#7a1420', hat: 'crown' } }, '酒红天鹅绒、白色毛边、金色纽扣与王冠。'),
  I('xmas-dark-outfit', 'OUTFIT', '黑暗圣诞装', 'EPIC', '🌙', { type: 'MACHINE_SPINS', machine: 'dark-moon', n: 30 }, { kind: 'outfit', patch: { outfit: 'velvet', outfitColor: '#141018', accessory: 'scarf' } }, '黑色天鹅绒与深色围巾，适合暗月下的雪夜。'),
  // 🃏 牌背（牌面完全不变）
  I('xmas-card-snowflake', 'CARD_BACK', '雪花牌背', 'COMMON', '❄', { type: 'PLAY_COUNT', n: 3, mode: 'texas' }, { kind: 'cardBack', skin: 'xmas' }, '酒红底色上的雪花。'),
  I('xmas-card-tree', 'CARD_BACK', '圣诞树牌背', 'UNCOMMON', '🎄', { type: 'PLAY_COUNT', n: 10, mode: 'bj' }, { kind: 'cardBack', skin: 'xmasTree' }, '常青绿与金色雪花。'),
  I('xmas-card-gold', 'CARD_BACK', '金色挂球牌背', 'RARE', '🔶', { type: 'WIN_COUNT', n: 10, mode: 'texas' }, { kind: 'cardBack', skin: 'xmasGold' }, '深金底色与一颗挂球。'),
  I('xmas-card-night', 'CARD_BACK', '冬夜牌背', 'RARE', '🌌', { type: 'PLAY_COUNT', n: 20, mode: 'bac' }, { kind: 'cardBack', skin: 'xmasNight' }, '午夜蓝的雪夜。'),
  I('xmas-card-dark', 'CARD_BACK', '黑暗圣诞牌背', 'EPIC', '🌙', { type: 'MACHINE_SPINS', machine: 'dark-moon', n: 60 }, { kind: 'cardBack', skin: 'xmasDark' }, '黑底银纹与一轮月亮。'),
  // 🪙 筹码（只是颜色，面额与派彩不变）
  I('xmas-chip-classic', 'CHIP', '圣诞筹码', 'COMMON', '🔴', { type: 'PLAY_COUNT', n: 3 }, { kind: 'chip', skin: 'xmas' }, '圣诞红、常青绿、金与雪白。'),
  I('xmas-chip-gold', 'CHIP', '金色圣诞筹码', 'RARE', '🟡', { type: 'WIN_COUNT', n: 20 }, { kind: 'chip', skin: 'xmasGold' }, '整套暖金色。'),
  I('xmas-chip-midnight', 'CHIP', '午夜雪筹码', 'RARE', '🔵', { type: 'PLAY_COUNT', n: 30, mode: 'bac' }, { kind: 'chip', skin: 'xmasMidnight' }, '午夜蓝与雪白。'),
  I('xmas-chip-dark', 'CHIP', '暗月筹码', 'EPIC', '⚫', { type: 'STAT', key: 'bigWins', n: 3, label: '老虎机大奖' }, { kind: 'chip', skin: 'xmasDark' }, '黑、银与深红。'),
  // 🎲 牌桌（桌布与边框的颜色）
  I('xmas-table-lounge', 'TABLE', '圣诞酒廊', 'COMMON', '🎄', { type: 'PLAY_COUNT', n: 5 }, { kind: 'table', theme: 'xmas' }, '常青绿桌布与酒红包边。'),
  I('xmas-table-gold', 'TABLE', '圣诞金殿', 'RARE', '👑', { type: 'WIN_COUNT', n: 12 }, { kind: 'table', theme: 'xmasGold' }, '金色调的皇家圣诞桌。'),
  I('xmas-table-night', 'TABLE', '冬夜', 'RARE', '❄', { type: 'PLAY_COUNT', n: 40 }, { kind: 'table', theme: 'xmasNight' }, '午夜蓝桌布，像窗外的雪夜。'),
  I('xmas-table-dark', 'TABLE', '黑暗圣诞', 'EPIC', '🌙', { type: 'CATEGORY_COMPLETE', category: 'CARD_BACK' }, { kind: 'table', theme: 'xmasDark' }, '深色桌布与月光般的灯。'),
  // 🎰 老虎机（每台机器的圣诞外观，圣诞季自动使用）
  I('xmas-slot-royal', 'SLOT', '皇家圣诞宫殿', 'UNCOMMON', '🦁', { type: 'MACHINE_SPINS', machine: 'royal-lion', n: 15 }, { kind: 'auto' }, '狮王御宝的圣诞外观：金色的雪与王冠。'),
  I('xmas-slot-fox', 'SLOT', '冬夜午夜酒廊', 'UNCOMMON', '🦊', { type: 'MACHINE_SPINS', machine: 'fox-fortune', n: 15 }, { kind: 'auto' }, '狐运午夜的圣诞外观：蓝色冰晶。'),
  I('xmas-slot-panda', 'SLOT', '积雪竹林', 'UNCOMMON', '🐼', { type: 'MACHINE_SPINS', machine: 'panda-bamboo', n: 15 }, { kind: 'auto' }, '竹影熊猫的圣诞外观：柔软的雪。'),
  I('xmas-slot-tiger', 'SLOT', '高能量圣诞房', 'UNCOMMON', '🐯', { type: 'MACHINE_SPINS', machine: 'tiger-rush', n: 15 }, { kind: 'auto' }, '猛虎疾风的圣诞外观：被冲击炸开的雪。'),
  I('xmas-slot-moon', 'SLOT', '黑暗圣诞冬夜', 'RARE', '🌙', { type: 'MACHINE_SPINS', machine: 'dark-moon', n: 15 }, { kind: 'auto' }, '暗月的圣诞外观：黑色的树、雾与月光。'),
  // ✨ 特效（老虎机大奖时的雪的颜色）
  I('xmas-vfx-gold', 'VFX', '金色的雪', 'COMMON', '✨', { type: 'PLAY_COUNT', n: 10, mode: 'slot' }, { kind: 'vfx', color: '#ffd36a' }, '大奖时落下金色的雪。'),
  I('xmas-vfx-snow', 'VFX', '雪花迸发', 'UNCOMMON', '❄', { type: 'WIN_COUNT', n: 10, mode: 'slot' }, { kind: 'vfx', color: '#eef4ff' }, '大奖时一阵纯白的雪。'),
  I('xmas-vfx-gift', 'VFX', '礼物缎带', 'RARE', '🎁', { type: 'STAT', key: 'bigWins', n: 1, label: '老虎机大奖' }, { kind: 'vfx', color: '#ff5a6a' }, '大奖时落下红色缎带般的光。'),
  // 💬 表情（解锁后出现在表情栏）
  I('xmas-emote-tree', 'EMOTE', '圣诞快乐', 'COMMON', '🎄', { type: 'PLAY_COUNT', n: 1 }, { kind: 'emote', emoji: '🎄' }, '双手举起、开心地跳两下。'),
  I('xmas-emote-gift', 'EMOTE', '拆礼物', 'COMMON', '🎁', { type: 'WIN_COUNT', n: 1 }, { kind: 'emote', emoji: '🎁' }, '低头看礼物，吃了一惊，然后开心起来。'),
  I('xmas-emote-snow', 'EMOTE', '下雪啦', 'UNCOMMON', '⛄', { type: 'GAME_MODES', n: 2 }, { kind: 'emote', emoji: '⛄' }, '抬头伸手接雪花。'),
  I('xmas-emote-bell', 'EMOTE', '摇铃', 'UNCOMMON', '🔔', { type: 'PLAY_COUNT', n: 20 }, { kind: 'emote', emoji: '🔔' }, '鼓掌庆祝。'),
  I('xmas-emote-wave', 'EMOTE', '圣诞挥手', 'COMMON', '🧤', { type: 'PLAY_COUNT', n: 2 }, { kind: 'emote', emoji: '🧤' }, '戴着手套用力挥手。'),
  I('xmas-emote-shiver', 'EMOTE', '好冷', 'COMMON', '🥶', { type: 'PLAY_COUNT', n: 8 }, { kind: 'emote', emoji: '🥶' }, '抱住自己，冷得发抖。'),
  I('xmas-emote-santa', 'EMOTE', '吼吼吼', 'UNCOMMON', '🎅', { type: 'WIN_COUNT', n: 3 }, { kind: 'emote', emoji: '🎅' }, '一手扶肚子、一手挥，像圣诞老人一样笑。'),
  I('xmas-emote-laugh', 'EMOTE', '圣诞大笑', 'UNCOMMON', '🤶', { type: 'PLAY_COUNT', n: 15 }, { kind: 'emote', emoji: '🤶' }, '仰头大笑，肩膀一抖一抖。'),
  I('xmas-emote-cute', 'EMOTE', '可爱欢呼', 'UNCOMMON', '🍪', { type: 'MACHINE_SPINS', machine: 'panda-bamboo', n: 10 }, { kind: 'emote', emoji: '🍪' }, '双手放在脸边，小小地跳。'),
  I('xmas-emote-dance', 'EMOTE', '圣诞舞', 'RARE', '🎶', { type: 'WIN_COUNT', n: 20 }, { kind: 'emote', emoji: '🎶' }, '跟着节拍左右摇摆。'),
  I('xmas-emote-toast', 'EMOTE', '皇家举杯', 'EPIC', '🥂', { type: 'MACHINE_SPINS', machine: 'royal-lion', n: 25 }, { kind: 'emote', emoji: '🥂' }, '优雅地举杯致意。'),
  // 🖼️ 头像框
  I('xmas-frame-snow', 'FRAME', '雪花框', 'COMMON', '❄', { type: 'PLAY_COUNT', n: 5 }, { kind: 'frame', frame: 'snow' }, '一圈细细的雪花。'),
  I('xmas-frame-tree', 'FRAME', '圣诞树框', 'UNCOMMON', '🎄', { type: 'COLLECTION_PROGRESS', pct: 25 }, { kind: 'frame', frame: 'tree' }, '常青绿与金色小灯。'),
  I('xmas-frame-royal', 'FRAME', '皇家圣诞框', 'EPIC', '👑', { type: 'COLLECTION_PROGRESS', pct: 50 }, { kind: 'frame', frame: 'royal' }, '金边与酒红。'),
  I('xmas-frame-dark', 'FRAME', '暗冬框', 'EPIC', '🌙', { type: 'MACHINE_SPINS', machine: 'dark-moon', n: 100 }, { kind: 'frame', frame: 'dark' }, '银色与深红的冬夜。'),
  // 🏷️ 称号
  I('xmas-title-merry', 'TITLE', '圣诞赢家', 'COMMON', '🏷️', { type: 'WIN_COUNT', n: 1 }, { kind: 'title', title: '圣诞赢家' }, 'Merry Winner'),
  I('xmas-title-snowking', 'TITLE', '雪之王', 'RARE', '❄', { type: 'WIN_COUNT', n: 30 }, { kind: 'title', title: '雪之王' }, 'Snow King'),
  I('xmas-title-fox', 'TITLE', '冬夜狐狸', 'RARE', '🦊', { type: 'MACHINE_SPINS', machine: 'fox-fortune', n: 40 }, { kind: 'title', title: '冬夜狐狸' }, 'Winter Fox'),
  I('xmas-title-royal', 'TITLE', '皇家圣诞', 'EPIC', '👑', { type: 'MACHINE_SPINS', machine: 'royal-lion', n: 40 }, { kind: 'title', title: '皇家圣诞' }, 'Royal Christmas'),
  I('xmas-title-dark', 'TITLE', '黑暗圣诞', 'EPIC', '🌙', { type: 'CATEGORY_COMPLETE', category: 'SLOT' }, { kind: 'title', title: '黑暗圣诞' }, 'Dark Christmas'),
  // 🌟 特别收藏（展示用）
  I('xmas-special-globe', 'SPECIAL', '金色雪景球', 'RARE', '🔮', { type: 'STAT', key: 'blackjacks', n: 3, label: '21 点拿到黑杰克' }, { kind: 'none' }, '摇一摇，里面的俱乐部就下起金色的雪。'),
  I('xmas-special-ornament', 'SPECIAL', '古老的圣诞挂球', 'RARE', '🎐', { type: 'STAT', key: 'tieWins', n: 1, label: '百家乐押中和局' }, { kind: 'none' }, '据说是俱乐部的第一颗挂球。'),
  I('xmas-special-bell', 'SPECIAL', '午夜圣诞钟', 'EPIC', '🔔', { type: 'PLAY_COUNT', n: 150 }, { kind: 'none' }, '午夜时分会自己响一声。'),
  I('xmas-special-star', 'SPECIAL', '皇家圣诞星', 'EPIC', '⭐', { type: 'WIN_COUNT', n: 20, mode: 'texas' }, { kind: 'none' }, '圣诞树顶上那颗星的复制品。'),
  I('xmas-special-moon', 'SPECIAL', '暗月挂饰', 'LEGENDARY', '🌑', { type: 'CATEGORY_COMPLETE', category: 'SLOT' }, { kind: 'none' }, '收齐五台机器的圣诞外观才会出现。'),
];

export const ITEM_BY_ID = new Map(CHRISTMAS_COLLECTION.map((x) => [x.id, x]));

/** 收集进度的里程碑（奖励全部是装扮：称号；不发金币、不发经验，也就不涉及经济系统） */
export const MILESTONES: { pct: number; title: string }[] = [
  { pct: 10, title: '圣诞新手' },
  { pct: 25, title: '冬日收藏家' },
  { pct: 50, title: '圣诞爱好者' },
  { pct: 75, title: '圣诞大师' },
  { pct: 100, title: '👑 圣诞传奇' },
];

// ───────────── 这一季的进度 ─────────────

const MODES = ['texas', 'bj', 'bac', 'slot'] as const;
const MACHINES: SlotMachineId[] = ['royal-lion', 'fox-fortune', 'panda-bamboo', 'tiger-rush', 'dark-moon'];

/** 一份统计的“计数快照”（只取解锁需要的数字） */
export type Baseline = Omit<SeasonCounters, 'modes'>;

export function snapshot(s: Stats): Baseline {
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
  const machines = Object.fromEntries(MACHINES.map((m) => [m, n(s.slot?.machines?.[m]?.spins)])) as Record<SlotMachineId, number>;
  const texas = n(s.handsPlayed);
  const bj = n(s.blackjack?.rounds);
  const bac = n(s.baccarat?.rounds);
  const slot = n(s.slot?.spins);
  return {
    plays: texas + bj + bac + slot,
    wins: n(s.handsWon) + n(s.blackjack?.wins) + n(s.baccarat?.wins) + n(s.slot?.wins),
    texas,
    texasWins: n(s.handsWon),
    bj,
    bjWins: n(s.blackjack?.wins),
    blackjacks: n(s.blackjack?.blackjacks),
    bac,
    bacWins: n(s.baccarat?.wins),
    tieWins: n(s.baccarat?.tieBetWins),
    slot,
    slotWins: n(s.slot?.wins),
    bigWins: n(s.slot?.bigWins),
    machines,
  };
}

/** 这一季增加了多少（统计只会增加；如果变小了，例如换了账号，按 0 算） */
export function seasonCounters(now: Baseline, base: Baseline): SeasonCounters {
  const d = (a: number, b: number) => Math.max(0, a - b);
  const out = {} as SeasonCounters;
  for (const k of Object.keys(now) as (keyof Baseline)[]) {
    if (k === 'machines') continue;
    (out as unknown as Record<string, number>)[k] = d(now[k] as number, base[k] as number);
  }
  out.machines = Object.fromEntries(MACHINES.map((m) => [m, d(now.machines[m] ?? 0, base.machines[m] ?? 0)])) as Record<SlotMachineId, number>;
  out.modes = MODES.filter((m) => out[m] > 0).length;
  return out;
}

const countOf = (c: SeasonCounters, mode: (typeof MODES)[number] | undefined, win: boolean) => {
  if (!mode) return win ? c.wins : c.plays;
  const key = (win ? `${mode}Wins` : mode) as keyof SeasonCounters;
  return c[key] as number;
};

/** 某个条件现在的进度：[已经完成的, 需要的] */
export function progressOf(cond: UnlockCondition, c: SeasonCounters, collected: ReadonlySet<string>): [number, number] {
  switch (cond.type) {
    case 'PLAY_COUNT':
      return [countOf(c, cond.mode, false), cond.n];
    case 'WIN_COUNT':
      return [countOf(c, cond.mode, true), cond.n];
    case 'GAME_MODES':
      return [c.modes, cond.n];
    case 'MACHINE_SPINS':
      return [c.machines[cond.machine] ?? 0, cond.n];
    case 'STAT':
      return [c[cond.key], cond.n];
    case 'CATEGORY_COMPLETE': {
      const all = CHRISTMAS_COLLECTION.filter((x) => x.category === cond.category);
      return [all.filter((x) => collected.has(x.id)).length, all.length];
    }
    case 'COLLECTION_PROGRESS': {
      // 不算自己（否则“收集 75%”永远差自己这一件）
      const total = CHRISTMAS_COLLECTION.length;
      return [collected.size, Math.ceil((cond.pct / 100) * total)];
    }
  }
}

/** 给玩家看的条件说明 */
export function conditionText(cond: UnlockCondition): string {
  const mode = (m?: string) => (m === 'texas' ? '德州扑克' : m === 'bj' ? '21 点' : m === 'bac' ? '百家乐' : m === 'slot' ? '老虎机' : '任意模式');
  const unit = (m?: string) => (m === 'slot' ? '转' : m === 'texas' ? '手' : '局');
  switch (cond.type) {
    case 'PLAY_COUNT':
      return `圣诞季在${mode(cond.mode)}玩 ${cond.n} ${unit(cond.mode)}`;
    case 'WIN_COUNT':
      return `圣诞季在${mode(cond.mode)}赢 ${cond.n} ${unit(cond.mode)}`;
    case 'GAME_MODES':
      return `圣诞季玩过 ${cond.n} 种游戏模式`;
    case 'MACHINE_SPINS':
      return `圣诞季在老虎机「${({ 'royal-lion': '狮王御宝', 'fox-fortune': '狐运午夜', 'panda-bamboo': '竹影熊猫', 'tiger-rush': '猛虎疾风', 'dark-moon': '暗月' } as Record<string, string>)[cond.machine]}」转 ${cond.n} 转`;
    case 'STAT':
      return `圣诞季${cond.label} ${cond.n} 次`;
    case 'CATEGORY_COMPLETE':
      return `收齐所有「${CATEGORY_INFO[cond.category].zh}」`;
    case 'COLLECTION_PROGRESS':
      return `圣诞收藏达到 ${cond.pct}%`;
  }
}

/**
 * 哪些物品现在应该解锁（确定的：同样的进度永远得到同样的结果）。
 * 已经拥有的不会再出现（不会重复）；“收藏进度”类的条件会连续检查，直到没有新的为止。
 */
export function evaluateUnlocks(c: SeasonCounters, collected: ReadonlySet<string>): string[] {
  const have = new Set(collected);
  const fresh: string[] = [];
  for (let pass = 0; pass < 6; pass++) {
    let added = false;
    for (const item of CHRISTMAS_COLLECTION) {
      if (have.has(item.id)) continue;
      const [done, need] = progressOf(item.unlock, c, have);
      if (done >= need) {
        have.add(item.id);
        fresh.push(item.id);
        added = true;
      }
    }
    if (!added) break;
  }
  return fresh;
}

export const completion = (collected: number) => Math.round((collected / CHRISTMAS_COLLECTION.length) * 100);
export const milestonesReached = (collected: number) => MILESTONES.filter((m) => (collected / CHRISTMAS_COLLECTION.length) * 100 >= m.pct);

// ───────────── 存档（版本 + 迁移） ─────────────

export const COLLECTION_SAVE_VERSION = 1;

export interface SeasonCollectionSave {
  /** 第一次在这一季打开游戏时的统计（基线） */
  baseline: Baseline | null;
  /** 物品 → 收集的时间 */
  collected: Record<string, number>;
  /** 展示柜：精选的物品（最多 6 个） */
  showcase: string[];
}

export interface EquippedCosmetics {
  cardBack: string | null;
  chip: string | null;
  table: string | null;
  vfx: string | null;
  frame: string | null;
  title: string | null;
  /** 装备的圣诞表情：排在表情栏第一个、动物创建器里预览（没有时为 null） */
  emote: string | null;
}

export interface OwnerCollectionSave {
  seasons: Record<string, SeasonCollectionSave>;
  equipped: EquippedCosmetics;
}

export interface CollectionSave {
  v: number;
  /** 每个身份（游客 / 每个账号）分开记：不同身份的统计不同 */
  owners: Record<string, OwnerCollectionSave>;
}

export const EMPTY_EQUIPPED: EquippedCosmetics = { cardBack: null, chip: null, table: null, vfx: null, frame: null, title: null, emote: null };
export const emptySave = (): CollectionSave => ({ v: COLLECTION_SAVE_VERSION, owners: {} });

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const cleanBaseline = (x: unknown): Baseline | null => {
  if (!isObj(x)) return null;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
  const m = isObj(x.machines) ? x.machines : {};
  return {
    plays: n(x.plays),
    wins: n(x.wins),
    texas: n(x.texas),
    texasWins: n(x.texasWins),
    bj: n(x.bj),
    bjWins: n(x.bjWins),
    blackjacks: n(x.blackjacks),
    bac: n(x.bac),
    bacWins: n(x.bacWins),
    tieWins: n(x.tieWins),
    slot: n(x.slot),
    slotWins: n(x.slotWins),
    bigWins: n(x.bigWins),
    machines: Object.fromEntries(MACHINES.map((k) => [k, n(m[k])])) as Record<SlotMachineId, number>,
  };
};
/** 只保留认识的、属于对应类别的装备（伪造的物品编号一律丢掉） */
const cleanEquipped = (x: unknown): EquippedCosmetics => {
  const e = isObj(x) ? x : {};
  const ok = (id: unknown, cat: CollectionCategory) => (typeof id === 'string' && ITEM_BY_ID.get(id)?.category === cat ? id : null);
  const title = typeof e.title === 'string' && /^milestone-\d+$/.test(e.title) && MILESTONES.some((m) => `milestone-${m.pct}` === e.title) ? e.title : ok(e.title, 'TITLE');
  return { cardBack: ok(e.cardBack, 'CARD_BACK'), chip: ok(e.chip, 'CHIP'), table: ok(e.table, 'TABLE'), vfx: ok(e.vfx, 'VFX'), frame: ok(e.frame, 'FRAME'), title, emote: ok(e.emote, 'EMOTE') };
};
const cleanSeason = (x: unknown): SeasonCollectionSave => {
  const s = isObj(x) ? x : {};
  const collected: Record<string, number> = {};
  if (isObj(s.collected)) for (const [id, t] of Object.entries(s.collected)) if (ITEM_BY_ID.has(id)) collected[id] = typeof t === 'number' && Number.isFinite(t) ? t : 0;
  // 版本 0（旧格式）：collected 是数组
  if (Array.isArray(s.collected)) for (const id of s.collected) if (typeof id === 'string' && ITEM_BY_ID.has(id)) collected[id] = 0;
  const showcase = Array.isArray(s.showcase) ? s.showcase.filter((id): id is string => typeof id === 'string' && id in collected).slice(0, 6) : [];
  return { baseline: cleanBaseline(s.baseline), collected, showcase };
};

/**
 * 读取任何版本的存档：损坏 / 不认识的部分丢掉，绝不让收藏的更新弄坏旧存档。
 * 版本 0：没有 v、没有 owners（只有一份 seasons）→ 当作游客的存档。
 */
export function migrateCollection(raw: unknown): CollectionSave {
  if (!isObj(raw)) return emptySave();
  const out = emptySave();
  const owners = isObj(raw.owners) ? raw.owners : isObj(raw.seasons) ? { guest: raw } : {};
  for (const [owner, o] of Object.entries(owners)) {
    if (!isObj(o) || owner.length > 80) continue;
    const seasons: Record<string, SeasonCollectionSave> = {};
    if (isObj(o.seasons)) for (const [k, s] of Object.entries(o.seasons)) if (/^[a-z]+-\d{4}$/.test(k)) seasons[k] = cleanSeason(s);
    out.owners[owner] = { seasons, equipped: cleanEquipped(o.equipped) };
  }
  return out;
}

/** 装备的称号（物品或里程碑）显示成什么字 */
export function titleText(id: string | null): string | null {
  if (!id) return null;
  const m = /^milestone-(\d+)$/.exec(id);
  if (m) return MILESTONES.find((x) => x.pct === Number(m[1]))?.title ?? null;
  const it = ITEM_BY_ID.get(id);
  return it?.effect.kind === 'title' ? it.effect.title : null;
}

// ───────────── 在线显示的称号与头像框（白名单） ─────────────

export const FRAMES = ['snow', 'tree', 'royal', 'dark'] as const;
export type FrameId = (typeof FRAMES)[number];
const TITLES = new Set([...CHRISTMAS_COLLECTION.flatMap((x) => (x.effect.kind === 'title' ? [x.effect.title] : [])), ...MILESTONES.map((m) => m.title)]);

/** 玩家资料里的装扮（称号 / 头像框）：只接受登记表里的值，其他一律丢掉 */
export function cleanFlair(x: unknown): { title?: string; frame?: FrameId } | undefined {
  if (!isObj(x)) return undefined;
  const title = typeof x.title === 'string' && TITLES.has(x.title) ? x.title : undefined;
  const frame = typeof x.frame === 'string' && (FRAMES as readonly string[]).includes(x.frame) ? (x.frame as FrameId) : undefined;
  return title || frame ? { ...(title ? { title } : {}), ...(frame ? { frame } : {}) } : undefined;
}
