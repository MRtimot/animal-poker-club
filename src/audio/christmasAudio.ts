// ChristmasAudioSystem 的数据与规则（纯计算，可以单独测试）。声音本身仍由唯一的声音引擎（sound.ts）合成与混音：
// 这里只决定“现在放哪一套圣诞音乐、哪一句旋律、环境声各多大、铃声怎么响”。没有任何音频文件需要下载，
// 所以也没有加载失败、解码、缓存的问题；全部经过同一个总音量、各通道音量与静音。
// 声音只是表现：只对已经确定的游戏状态做出反应，不影响任何牌局。

import type { EnvParams, EnvProfileId, EnvState } from '../season/environment/environment';
import type { Rarity } from '../core/season/collection';

export type ChristmasMusicId = 'HOME' | 'LOBBY' | 'POKER' | 'BLACKJACK' | 'BACCARAT' | 'SLOT' | 'DARK_MOON' | 'CINEMATIC' | 'VICTORY' | 'DEFEAT';

/** 一套圣诞音乐：四小节的和弦进行、几段可以轮换的原创旋律、编制（雪橇铃 / 长音铺底 / 钢片琴 / 贝斯） */
export interface ChristmasMusicProfile {
  id: ChristmasMusicId;
  name: string;
  bpm: number;
  /** 四个小节的和弦：[根音 Hz, 和弦音程] */
  chords: [number, number[]][];
  /** 旋律：每段四小节 × 每小节四个位置（半音，相对 F4；-1 = 不弹） */
  motifs: number[][][];
  /** 每段旋律被选中的权重 */
  weights: number[];
  sleigh: number;
  pad: number;
  celesta: number;
  bass: number;
  /** 节拍的摇摆感（0 = 平直） */
  swing: number;
}

const F = 87.31;
const Bb = 116.54;
const C = 130.81;
const Dm = 146.83;
const Gm = 98.0;
const Am = 110.0;
const E = 82.41;

const MAJ7 = [0, 4, 7, 11];
const MIN7 = [0, 3, 7, 10];
const DOM9 = [0, 4, 7, 10, 14];
const ADD9 = [0, 4, 7, 14];
const MIN9 = [0, 3, 7, 14];

const P = (id: ChristmasMusicId, name: string, bpm: number, chords: [number, number[]][], motifs: number[][][], o: Partial<ChristmasMusicProfile> = {}): ChristmasMusicProfile => ({
  id,
  name,
  bpm,
  chords,
  motifs,
  weights: motifs.map(() => 1),
  sleigh: 0.6,
  pad: 0.5,
  celesta: 0.7,
  bass: 0.8,
  swing: 0.18,
  ...o,
});

// 全部是原创的短旋律（F 大调五声音阶为主），不是任何现有的圣诞歌曲
export const CHRISTMAS_MUSIC: Record<ChristmasMusicId, ChristmasMusicProfile> = {
  HOME: P('HOME', '奢华的圣诞夜', 74, [[F, MAJ7], [Dm, MIN7], [Bb, MAJ7], [C, DOM9]], [
    [[12, 16, 19, 16], [14, 12, 9, 7], [10, 14, 17, 19], [16, 14, 12, -1]],
    [[19, -1, 16, 14], [12, -1, 14, 16], [17, 16, 14, 12], [14, -1, -1, -1]],
    [[7, 9, 12, -1], [14, 12, 9, -1], [10, 12, 14, 17], [16, -1, 12, -1]],
  ], { weights: [3, 2, 2] }),
  LOBBY: P('LOBBY', '优雅的圣诞酒廊', 70, [[Bb, MAJ7], [Gm, MIN7], [C, DOM9], [F, ADD9]], [
    [[14, -1, 17, -1], [15, 14, 10, -1], [12, 14, 16, 19], [17, -1, -1, -1]],
    [[10, 12, 14, -1], [17, -1, 15, 14], [12, -1, 10, 9], [12, -1, -1, -1]],
  ], { sleigh: 0.35, pad: 0.7, celesta: 0.5 }),
  POKER: P('POKER', '圣诞扑克夜', 80, [[Dm, MIN9], [Bb, MAJ7], [F, ADD9], [C, DOM9]], [
    [[14, -1, 12, 9], [10, 12, 14, -1], [12, 9, 7, -1], [9, 10, 12, -1]],
    [[17, 14, -1, 12], [14, -1, 10, -1], [12, 16, 19, -1], [16, -1, 14, -1]],
  ], { sleigh: 0.45, pad: 0.45, swing: 0.2 }),
  BLACKJACK: P('BLACKJACK', '圣诞 21 点酒廊', 84, [[F, MAJ7], [Am, MIN7], [Bb, MAJ7], [C, DOM9]], [
    [[12, 14, 16, -1], [16, -1, 19, 16], [14, 12, 10, -1], [12, -1, -1, -1]],
    [[9, 12, -1, 16], [14, -1, 12, -1], [10, 14, 17, -1], [16, 14, -1, -1]],
  ], { sleigh: 0.55, swing: 0.22 }),
  BACCARAT: P('BACCARAT', '优雅的冬夜百家乐', 66, [[Bb, MAJ7], [F, ADD9], [Gm, MIN7], [C, DOM9]], [
    [[17, -1, -1, 14], [12, -1, -1, -1], [10, -1, 14, -1], [12, -1, -1, -1]],
    [[14, -1, 12, -1], [16, -1, -1, 19], [17, -1, 15, -1], [14, -1, -1, -1]],
  ], { sleigh: 0.2, pad: 0.85, celesta: 0.45, bass: 0.6, swing: 0.1 }),
  SLOT: P('SLOT', '圣诞娱乐大厅', 90, [[F, ADD9], [C, DOM9], [Dm, MIN7], [Bb, MAJ7]], [
    [[12, 16, 19, 24], [19, 16, 14, -1], [14, 17, 21, -1], [19, -1, 16, -1]],
    [[16, -1, 19, -1], [21, 19, 16, -1], [17, -1, 14, -1], [12, -1, -1, -1]],
  ], { sleigh: 0.75, celesta: 0.8, swing: 0.15 }),
  DARK_MOON: P('DARK_MOON', '黑暗的冬夜', 58, [[Dm, MIN9], [Bb, MAJ7], [Gm, MIN7], [E, [0, 3, 6, 10]]], [
    [[14, -1, -1, -1], [13, -1, -1, 10], [-1, -1, 9, -1], [8, -1, -1, -1]],
    [[-1, 17, -1, -1], [15, -1, 14, -1], [-1, -1, -1, 12], [11, -1, -1, -1]],
  ], { sleigh: 0, pad: 0.9, celesta: 0.35, bass: 0.55, swing: 0 }),
  CINEMATIC: P('CINEMATIC', '演出', 60, [[Dm, MIN9], [Dm, MIN9], [Bb, MAJ7], [C, [0, 7, 12]]], [[[-1, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]]], { sleigh: 0, pad: 0.9, celesta: 0, bass: 0.4, swing: 0 }),
  VICTORY: P('VICTORY', '圣诞庆祝', 92, [[F, ADD9], [Bb, MAJ7], [C, DOM9], [F, MAJ7]], [[[12, 16, 19, 24], [22, 21, 19, -1], [19, 21, 22, 24], [24, -1, -1, -1]]], { sleigh: 0.9, celesta: 1, pad: 0.5, swing: 0.12 }),
  DEFEAT: P('DEFEAT', '雪夜的沉默', 54, [[Dm, MIN7], [Bb, MAJ7], [Gm, MIN7], [Am, [0, 3, 7]]], [[[-1, -1, -1, -1], [9, -1, -1, -1], [-1, -1, -1, -1], [7, -1, -1, -1]]], { sleigh: 0, pad: 0.75, celesta: 0.3, bass: 0.4, swing: 0 }),
};

/** 现在应该放哪一套：画面的档案决定基调，大奖 / 胜利 / 失败 / 演出时临时换成对应的一套 */
export function musicFor(profile: EnvProfileId, state: EnvState): ChristmasMusicId {
  if (state === 'CINEMATIC') return 'CINEMATIC';
  if (state === 'DEFEAT') return 'DEFEAT';
  if (state === 'BIG_WIN' || state === 'VICTORY') return 'VICTORY';
  switch (profile) {
    case 'home':
    case 'loading':
      return 'HOME';
    case 'menu':
      return 'LOBBY';
    case 'texas':
      return 'POKER';
    case 'blackjack':
      return 'BLACKJACK';
    case 'baccarat':
      return 'BACCARAT';
    case 'dark-moon':
      return 'DARK_MOON';
    case 'slotHub':
    case 'royal-lion':
    case 'fox-fortune':
    case 'panda-bamboo':
    case 'tiger-rush':
      return 'SLOT';
    default:
      return 'HOME';
  }
}

/** 旋律的轮换：按权重挑，但不会连着两次用同一段（最近一段不再选） */
export class MotifRotation {
  private last = -1;
  constructor(private rng: () => number = Math.random) {}
  next(p: ChristmasMusicProfile): number {
    const n = p.motifs.length;
    if (n <= 1) return (this.last = 0);
    const cand = p.weights.map((w, i) => (i === this.last ? 0 : Math.max(0, w)));
    const sum = cand.reduce((a, b) => a + b, 0);
    let r = this.rng() * sum;
    for (let i = 0; i < n; i++) {
      r -= cand[i];
      if (r <= 0 && cand[i] > 0) return (this.last = i);
    }
    const i = cand.findIndex((w) => w > 0);
    return (this.last = i < 0 ? 0 : i);
  }
  reset() {
    this.last = -1;
  }
}

/** EnvironmentAudioProfile：环境（雪、风、壁炉、月夜、灯）→ 环境声各层的大小（0 ~ 1），集中在这里 */
export interface EnvironmentAudioProfile {
  snow: number;
  wind: number;
  fire: number;
  night: number;
  /** 远处铃声 / 圣诞树的细小闪光声大约多久一次（每小节的机会） */
  bellChance: number;
  treeChance: number;
  /** 暗月：风更低沉、更冷 */
  dark: number;
}

export function environmentAudio(e: EnvParams, state: EnvState, gust: number): EnvironmentAudioProfile {
  const defeat = state === 'DEFEAT' || state === 'CINEMATIC';
  return {
    snow: Math.min(1, e.snow * 0.9),
    // 风：跟着环境的风与雪，阵风时短暂变大；失败时更明显（壁炉变小、风声变大）
    // 平时最多到约 0.8，给阵风留出空间（风大的机器上阵风也听得出来）
    wind: Math.min(1, 0.6 * e.wind * (0.25 + e.snow * 0.55) + gust * 0.3 + (defeat ? 0.2 : 0)),
    fire: Math.min(1, e.fireplace * 0.75),
    night: Math.min(1, 0.25 + e.darkTree * 0.6 + (defeat ? 0.2 : 0)),
    bellChance: defeat ? 0 : 0.06 * Math.min(1.5, e.lights) * (1 - e.darkTree * 0.7),
    treeChance: defeat ? 0 : 0.05 * Math.min(1.5, e.lights),
    dark: e.darkTree,
  };
}

// ───────────── 铃声 ─────────────

export type BellKind = 'soft' | 'bright' | 'distant' | 'magical' | 'cinematic';

export interface BellRecipe {
  /** 基准音高（Hz） */
  f: number;
  vol: number;
  decay: number;
  /** 同一种铃声两次之间至少隔多久（毫秒） */
  cooldownMs: number;
  /** 优先级：失败演出 / 大奖演出时，低优先级的铃声不响 */
  priority: 'HIGH' | 'NORMAL' | 'LOW';
}

export const BELLS: Record<BellKind, BellRecipe> = {
  soft: { f: 1046.5, vol: 0.035, decay: 1.4, cooldownMs: 140, priority: 'NORMAL' },
  bright: { f: 1318.5, vol: 0.05, decay: 1.6, cooldownMs: 200, priority: 'NORMAL' },
  distant: { f: 659.3, vol: 0.022, decay: 3.2, cooldownMs: 6000, priority: 'LOW' },
  magical: { f: 1568, vol: 0.03, decay: 1.2, cooldownMs: 300, priority: 'NORMAL' },
  cinematic: { f: 392, vol: 0.08, decay: 3.6, cooldownMs: 900, priority: 'HIGH' },
};

/** 同时最多几个铃声（防止铃声刷屏） */
export const MAX_BELLS = 3;

/** 收集到新物品：稀有度越高越隆重（但不是“开箱”的赌博式音效） */
export const RARITY_SOUND: Record<Rarity, { bells: BellKind[]; low: boolean; pad: boolean }> = {
  COMMON: { bells: ['soft'], low: false, pad: false },
  UNCOMMON: { bells: ['soft', 'bright'], low: false, pad: false },
  RARE: { bells: ['bright', 'magical'], low: false, pad: false },
  EPIC: { bells: ['magical', 'bright', 'magical'], low: false, pad: true },
  LEGENDARY: { bells: ['cinematic', 'bright', 'magical', 'bright'], low: true, pad: true },
};

/** 每台老虎机的圣诞声音（按机器的环境声类型）：中奖时的铃声与最后一列停下时的点缀 */
export const SLOT_CHRISTMAS: Record<'hall' | 'night' | 'bamboo' | 'drums' | 'void', { win: BellKind[]; lastStop: BellKind | null; stinger: boolean; drone: boolean }> = {
  hall: { win: ['bright', 'soft'], lastStop: 'soft', stinger: false, drone: false },
  night: { win: ['magical', 'magical', 'bright'], lastStop: 'magical', stinger: false, drone: false },
  bamboo: { win: ['soft'], lastStop: 'soft', stinger: false, drone: false },
  drums: { win: ['bright', 'bright'], lastStop: null, stinger: true, drone: false },
  void: { win: ['distant'], lastStop: null, stinger: false, drone: true },
};
