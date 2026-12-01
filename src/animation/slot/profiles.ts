// 五台机器的“表现”配置（纯画面 / 声音 / 动作，客户端专用）：
// MachineTheme（颜色）· ReelProfile（转轮手感）· LightingProfile · CameraProfile · VFXProfile · AudioProfile · AnimalProfile。
// 玩法（符号、赔付、转轮、节奏）在 core/slot/machines.ts；这里的任何数字都不会影响结果、概率或派彩。
import type { SlotMachineId, WinTier } from '../../core/slot/types';
import type { SeasonId } from '../../core/season/season';
import type { AnimName, MoodFace } from '../../store/fxStore';

export interface MachineTheme {
  /** 机身、边框、金属件、玻璃、转轮底色、文字、强调色、发光 */
  cabinet: string;
  cabinetDark: string;
  trim: string;
  metal: string;
  glass: string;
  reelBg: string;
  reelBg2: string;
  text: string;
  accent: string;
  glow: string;
  /** 界面（HUD / 大厅卡片）用的渐变 */
  ui: [string, string, string];
}

export type ReelStyle = 'mechanical' | 'magical' | 'gentle' | 'rapid' | 'haunted';
export interface ReelProfile {
  style: ReelStyle;
  /** 加速到全速（毫秒） */
  accelMs: number;
  /** 全速（每秒经过几个符号） */
  speed: number;
  /** 减速段（毫秒） */
  decelMs: number;
  /** 停下时的回弹（符号高度的比例）与回弹时长 */
  bounce: number;
  bounceMs: number;
  /** 动态模糊的强度 0~1 */
  blur: number;
  /** 开始转动前先往上抬一下（机械感） */
  windup: number;
}

export interface LightingProfile {
  key: string;
  keyIntensity: number;
  fill: string;
  rim: string;
  win: string;
  bigWin: string;
  /** 转动时房间变暗的程度 0~1（暗月：越转越暗） */
  spinDim: number;
  fog: string;
}

export interface CameraProfile {
  /** 中奖时镜头推近的程度 0~1 */
  winPush: number;
  bigPush: number;
  /** 镜头震动（大奖 / 停轮冲击）；减少动态效果时为 0 */
  shake: number;
  /** 最后一列悬念时推近 */
  teasePush: number;
}

export type ParticleKind = 'gold' | 'wisps' | 'leaves' | 'embers' | 'smoke' | 'snow';
export interface VFXProfile {
  ambient: ParticleKind;
  /** 平时的粒子数量（中画质；低画质 × 0.4，减少动态效果 × 0.3） */
  density: number;
  winColor: string;
  /** 大奖时的金币 / 叶子 / 火星数量 */
  shower: number;
  showerKind: 'coins' | 'leaves' | 'embers' | 'petals' | 'snowgold';
}

export type SpinVoice = 'lever' | 'whoosh' | 'wood' | 'impact' | 'drone';
export type TickVoice = 'clack' | 'chime' | 'bamboo' | 'thump' | 'whisper';
export interface AudioProfile {
  /** 基准音高（Hz） */
  base: number;
  spin: SpinVoice;
  tick: TickVoice;
  /** 停轮声的重量 0~1 */
  stopWeight: number;
  /** 中奖音色：大调和弦的高低、明暗 */
  winBright: number;
  /** 机器的环境声（铺底） */
  ambience: 'hall' | 'night' | 'bamboo' | 'drums' | 'void';
  /** 转动时压低背景音乐 / 环境声 */
  spinDuck: number;
  /** 暗月：转动时的心跳 */
  heartbeat: boolean;
  /** 中奖时动物叫一声 */
  roar: boolean;
}

export interface AnimalProfile {
  idle: AnimName;
  spin: AnimName;
  tease: AnimName;
  win: { anim: AnimName; face: MoodFace; emoji: string };
  big: { anim: AnimName; face: MoodFace; emoji: string };
  lose: { anim: AnimName; face: MoodFace; emoji: string };
}

export interface MachineLook {
  id: SlotMachineId;
  /** 大厅里的一句介绍 */
  tagline: string;
  blurb: string;
  theme: MachineTheme;
  reel: ReelProfile;
  lighting: LightingProfile;
  camera: CameraProfile;
  vfx: VFXProfile;
  audio: AudioProfile;
  animal: AnimalProfile;
}

export const LOOKS: Record<SlotMachineId, MachineLook> = {
  'royal-lion': {
    id: 'royal-lion',
    tagline: 'Luxury Fortune',
    blurb: '黑金与深红的皇家宝库。厚重的机械三轮，一拉杆一声闷响；狮王印是百搭，每参与一个奖金翻倍。',
    theme: { cabinet: '#16110d', cabinetDark: '#0b0806', trim: '#d4a64a', metal: '#e8c56a', glass: '#ffe9b8', reelBg: '#f6ecd8', reelBg2: '#e4d2ad', text: '#5a1010', accent: '#9e1b1b', glow: '#ffcf6a', ui: ['#1a120c', '#5e1212', '#d4a64a'] },
    reel: { style: 'mechanical', accelMs: 320, speed: 15, decelMs: 360, bounce: 0.16, bounceMs: 300, blur: 0.75, windup: 0.18 },
    lighting: { key: '#ffd79a', keyIntensity: 1.2, fill: '#6a2a1a', rim: '#ffb84a', win: '#ffcf6a', bigWin: '#fff0b0', spinDim: 0.15, fog: '#1a1008' },
    camera: { winPush: 0.22, bigPush: 0.45, shake: 0.02, teasePush: 0.2 },
    vfx: { ambient: 'gold', density: 60, winColor: '#ffd36a', shower: 90, showerKind: 'coins' },
    audio: { base: 220, spin: 'lever', tick: 'clack', stopWeight: 1, winBright: 0.7, ambience: 'hall', spinDuck: 0.55, heartbeat: false, roar: true },
    animal: {
      idle: 'cool',
      spin: 'stare',
      tease: 'leanBack',
      win: { anim: 'smug', face: 'smug', emoji: '👑' },
      big: { anim: 'win', face: 'happy', emoji: '🦁' },
      lose: { anim: 'stare', face: 'normal', emoji: '😐' },
    },
  },
  'fox-fortune': {
    id: 'fox-fortune',
    tagline: 'Midnight Trickster',
    blurb: '午夜蓝与暗紫，月光下的狐火。转轮像被魔法推动；满月是分散符号，出现在任何位置都算。',
    theme: { cabinet: '#0f1430', cabinetDark: '#080a1c', trim: '#c9a24e', metal: '#d8b765', glass: '#b9a8ff', reelBg: '#1b1f45', reelBg2: '#2a1f52', text: '#f3e3b0', accent: '#7b4fe0', glow: '#9fd0ff', ui: ['#0b0e26', '#3a1f6e', '#c9a24e'] },
    reel: { style: 'magical', accelMs: 420, speed: 13, decelMs: 520, bounce: 0.05, bounceMs: 380, blur: 0.9, windup: 0 },
    lighting: { key: '#a8b8ff', keyIntensity: 1.0, fill: '#3a2470', rim: '#9fd0ff', win: '#c8a6ff', bigWin: '#f0e0ff', spinDim: 0.25, fog: '#0a0c22' },
    camera: { winPush: 0.2, bigPush: 0.4, shake: 0, teasePush: 0.35 },
    vfx: { ambient: 'wisps', density: 46, winColor: '#b48cff', shower: 70, showerKind: 'petals' },
    audio: { base: 330, spin: 'whoosh', tick: 'chime', stopWeight: 0.45, winBright: 0.9, ambience: 'night', spinDuck: 0.5, heartbeat: false, roar: false },
    animal: {
      idle: 'smug',
      spin: 'peek',
      tease: 'doubt',
      win: { anim: 'smug', face: 'smug', emoji: '😏' },
      big: { anim: 'laugh', face: 'happy', emoji: '🦊' },
      lose: { anim: 'shrug', face: 'smug', emoji: '🤭' },
    },
  },
  'panda-bamboo': {
    id: 'panda-bamboo',
    tagline: 'Premium Bamboo Dreams',
    blurb: '翡翠、深色竹林与柔和的金光。20 条线、经常有小奖，节奏不急不慢；玉莲是分散符号。',
    theme: { cabinet: '#13251c', cabinetDark: '#0a160f', trim: '#c8b06a', metal: '#d7c27e', glass: '#bff0d4', reelBg: '#f3f1e4', reelBg2: '#dfe8d2', text: '#1d4a32', accent: '#2f8a5e', glow: '#a6f0c4', ui: ['#0c1a12', '#1f5a3e', '#c8b06a'] },
    reel: { style: 'gentle', accelMs: 480, speed: 11, decelMs: 560, bounce: 0.08, bounceMs: 420, blur: 0.6, windup: 0.06 },
    lighting: { key: '#fff2cf', keyIntensity: 1.05, fill: '#1f5a3e', rim: '#a6f0c4', win: '#f6e6a0', bigWin: '#ffffff', spinDim: 0.05, fog: '#0d1a12' },
    camera: { winPush: 0.15, bigPush: 0.3, shake: 0, teasePush: 0.15 },
    vfx: { ambient: 'leaves', density: 40, winColor: '#bff0a0', shower: 70, showerKind: 'leaves' },
    audio: { base: 262, spin: 'wood', tick: 'bamboo', stopWeight: 0.35, winBright: 0.6, ambience: 'bamboo', spinDuck: 0.8, heartbeat: false, roar: false },
    animal: {
      idle: 'idle',
      spin: 'think',
      tease: 'surprised',
      win: { anim: 'happy', face: 'happy', emoji: '😊' },
      big: { anim: 'clap', face: 'happy', emoji: '🐼' },
      lose: { anim: 'shrug', face: 'normal', emoji: '🍵' },
    },
  },
  'tiger-rush': {
    id: 'tiger-rush',
    tagline: 'Wild Energy',
    blurb: '暗色金属、红光与金边。243 路，转得最快、停得最狠；虎魂是百搭（只在中间三列出现）。',
    theme: { cabinet: '#16161a', cabinetDark: '#0a0a0c', trim: '#d63a2a', metal: '#b9bcc4', glass: '#ffb0a0', reelBg: '#1d1a1a', reelBg2: '#2b1515', text: '#ffd36a', accent: '#e0392b', glow: '#ff5a3a', ui: ['#0e0c0c', '#6e1212', '#ffb02a'] },
    reel: { style: 'rapid', accelMs: 140, speed: 22, decelMs: 180, bounce: 0.1, bounceMs: 170, blur: 1, windup: 0.08 },
    lighting: { key: '#ffd0b0', keyIntensity: 1.1, fill: '#5a1010', rim: '#ff4a2a', win: '#ff8a3a', bigWin: '#ffe0a0', spinDim: 0.2, fog: '#140808' },
    camera: { winPush: 0.25, bigPush: 0.5, shake: 0.05, teasePush: 0.2 },
    vfx: { ambient: 'embers', density: 55, winColor: '#ff7a2a', shower: 100, showerKind: 'embers' },
    audio: { base: 110, spin: 'impact', tick: 'thump', stopWeight: 1, winBright: 0.5, ambience: 'drums', spinDuck: 0.6, heartbeat: false, roar: true },
    animal: {
      idle: 'cool',
      spin: 'fire',
      tease: 'angry',
      win: { anim: 'cool', face: 'smug', emoji: '😤' },
      big: { anim: 'fire', face: 'angry', emoji: '🐯' },
      lose: { anim: 'angry', face: 'angry', emoji: '😠' },
    },
  },
  'dark-moon': {
    id: 'dark-moon',
    tagline: 'Shadow Fortune',
    blurb: '黑色、暗红与暗银，烟雾与月光。越转越暗、心跳越来越清楚；极高波动，血月是分散符号，狼眼百搭 ×3。',
    theme: { cabinet: '#0c0b0e', cabinetDark: '#050407', trim: '#8a8c96', metal: '#a8aab4', glass: '#ff9a9a', reelBg: '#120d12', reelBg2: '#241018', text: '#e8dde0', accent: '#a5121f', glow: '#ff3a46', ui: ['#060507', '#4a0a12', '#a8aab4'] },
    reel: { style: 'haunted', accelMs: 620, speed: 12, decelMs: 760, bounce: 0.04, bounceMs: 520, blur: 0.85, windup: 0 },
    lighting: { key: '#c8ccff', keyIntensity: 0.8, fill: '#3a0a12', rim: '#ff3a46', win: '#ff4a55', bigWin: '#ffd0d0', spinDim: 0.6, fog: '#080406' },
    camera: { winPush: 0.25, bigPush: 0.55, shake: 0.015, teasePush: 0.45 },
    vfx: { ambient: 'smoke', density: 36, winColor: '#ff3a46', shower: 80, showerKind: 'embers' },
    audio: { base: 98, spin: 'drone', tick: 'whisper', stopWeight: 0.8, winBright: 0.3, ambience: 'void', spinDuck: 0.25, heartbeat: true, roar: false },
    animal: {
      idle: 'stare',
      spin: 'stare',
      tease: 'whisper',
      win: { anim: 'smug', face: 'smug', emoji: '🌕' },
      big: { anim: 'cool', face: 'smug', emoji: '🐺' },
      lose: { anim: 'lookAway', face: 'normal', emoji: '🌑' },
    },
  },
};

/** 大奖演出的时长（毫秒，按等级）：数字从 0 数到真实派彩用的时间；减少动态效果时缩短 */
export const TIER_MS: Record<WinTier, number> = { none: 0, win: 1400, big: 3600, mega: 5200, epic: 7000 };


// ───────────── 圣诞季：每台机器自己的节日世界（只换外观与灯光；转轮、符号、赔付表、随机数完全不变） ─────────────

type XmasPatch = { name: string; tagline: string; lighting: Partial<LightingProfile>; vfx: Partial<VFXProfile> };

/** 五台机器各自的圣诞版本（不是同一个模板换颜色） */
export const CHRISTMAS_MACHINE: Record<SlotMachineId, XmasPatch> = {
  // 皇家圣诞：深绿、金、酒红、暖白；金色的雪
  'royal-lion': {
    name: 'ROYAL CHRISTMAS',
    tagline: '皇家圣诞 · 壁炉、金色挂球与窗外的雪',
    lighting: { fill: '#173a2a', rim: '#e9cf86', win: '#ffd36a', bigWin: '#fff4d0' },
    vfx: { ambient: 'snow', density: 55, winColor: '#ffd36a', showerKind: 'snowgold', shower: 110 },
  },
  // 狐狸的冬日好运：午夜蓝、紫、金、圣诞红；蓝色的雪光
  'fox-fortune': {
    name: "FOX'S WINTER FORTUNE",
    tagline: '狐狸的冬日好运 · 月光、雪痕与蓝色的闪光',
    lighting: { fill: '#1d2a4a', rim: '#a8d4ff', win: '#c8a6ff', bigWin: '#ffd0d8' },
    vfx: { ambient: 'snow', density: 50, winColor: '#b8d8ff', showerKind: 'snowgold', shower: 90 },
  },
  // 熊猫的圣诞梦：深玉、深绿、暖金、雪白；温柔的雪
  'panda-bamboo': {
    name: 'PANDA CHRISTMAS DREAM',
    tagline: '熊猫的圣诞梦 · 积雪的竹林、灯笼与暖光',
    lighting: { fill: '#14402e', rim: '#f4f1ea', win: '#f6e6a0', bigWin: '#ffffff' },
    vfx: { ambient: 'snow', density: 44, winColor: '#f6e6a0', showerKind: 'snowgold', shower: 80 },
  },
  // 猛虎圣诞冲刺：暗红、黑、金、圣诞绿；雪花被冲击炸开
  'tiger-rush': {
    name: 'TIGER CHRISTMAS RUSH',
    tagline: '猛虎圣诞冲刺 · 红光、冲击与炸开的雪',
    lighting: { fill: '#4a0a0e', rim: '#e9cf86', win: '#ff6a3a', bigWin: '#fff0c0' },
    vfx: { ambient: 'snow', density: 58, winColor: '#ffb04a', showerKind: 'snowgold', shower: 120 },
  },
  // 黑暗圣诞：月光、雪、深红的灯、银色；更暗、更静
  'dark-moon': {
    name: 'DARK CHRISTMAS',
    tagline: '黑暗圣诞 · 月光下的雪、深红的灯与银色的装饰',
    lighting: { key: '#c8d0ff', fill: '#2a0508', rim: '#ff2a3a', win: '#ff3a46', bigWin: '#e8ecff', spinDim: 0.72 },
    vfx: { ambient: 'snow', density: 40, winColor: '#d8dcff', showerKind: 'snowgold', shower: 90 },
  },
};

const xmasLooks = new Map<SlotMachineId, MachineLook>();

/** 按季节取一台机器的外观（同一台机器的节日版本只生成一次） */
export function machineLook(id: SlotMachineId, season: SeasonId): MachineLook {
  const base = LOOKS[id];
  if (season !== 'christmas') return base;
  const hit = xmasLooks.get(id);
  if (hit) return hit;
  const p = CHRISTMAS_MACHINE[id];
  const look: MachineLook = { ...base, tagline: p.name, lighting: { ...base.lighting, ...p.lighting }, vfx: { ...base.vfx, ...p.vfx } };
  xmasLooks.set(id, look);
  return look;
}
