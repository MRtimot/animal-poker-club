// 圣诞动物动画层（ChristmasAnimalAnimationSystem）：不是新的动物引擎，只是叠加在现有程序化姿态上的一层。
//
//   现有系统（不变）：basePose（呼吸 / 眨眼 / 张望 / 耳朵）→ animatePose（牌局导演播放的一次性动画）→ 情绪 → 说话口型
//   这一层（圣诞季才启用）：在上面那串之后，按“状态 + 优先级”加上
//     · 每种动物自己的待机特色（狮子慢慢抖耳、狐狸快速抖耳歪头、熊猫困困的慢眨眼、老虎深呼吸、兔子耳朵忙个不停）
//     · 圣诞问候（进入画面时看向镜头、微笑、点头 / 挥手；有冷却，不会每次进来都打招呼）
//     · 看向圣诞树 / 壁炉 / 雪窗（概率 + 冷却，只在空闲时）
//     · 大奖 / 胜利的物种特色（只在真实的结果事件之后；动画不会自己决定大奖）
//     · 配饰的二次运动（围巾、圣诞帽尖、铃铛跟着头和身体晃，再慢慢停下；风大时围巾也会动）
//     · 铃铛：只有晃动超过阈值才响，有冷却与同时数量上限
//
// 优先级（高的打断低的，同一时间只做一件事，不会叠在一起抽搐）：
//   CINEMATIC > DEFEAT > BIG_WIN > VICTORY > REACTION > EMOTE > GREETING > INTERACTION > IDLE
// 失败 / 处决演出（DEFEAT / CINEMATIC）期间这一层不碰身体，只让配饰下垂、铃铛不响——原有的失败演出完全不变。
//
// 纯表现：不读取也不影响任何牌局、随机数、派彩或胜率。这里的随机只用于“什么时候看一眼圣诞树”。
import type { AnimName } from '../../store/fxStore';
import type { Pose } from '../animalAnimations';
import type { Species } from '../../core/player/profile';

// ───────────── 状态与优先级 ─────────────

export type XmasAnimState =
  | 'IDLE' | 'BREATHING' | 'LOOK_AROUND' | 'BLINK' | 'EAR_MOVEMENT' | 'TAIL_MOVEMENT' | 'HEAD_MOVEMENT'
  | 'CHRISTMAS_GREETING' | 'CHRISTMAS_CHEER' | 'CHRISTMAS_LAUGH' | 'CHRISTMAS_EXCITED' | 'CHRISTMAS_HAPPY'
  | 'CHRISTMAS_CONFUSED' | 'CHRISTMAS_SURPRISED' | 'CHRISTMAS_SAD' | 'CHRISTMAS_ANGRY' | 'CHRISTMAS_DISAPPOINTED'
  | 'CHRISTMAS_WIN' | 'CHRISTMAS_BIG_WIN' | 'CHRISTMAS_LOSS' | 'CHRISTMAS_DEFEAT' | 'CHRISTMAS_VICTORY'
  | 'CHRISTMAS_INTERACTION' | 'CHRISTMAS_EMOTE' | 'CINEMATIC';

export type XmasLayer = 'IDLE' | 'INTERACTION' | 'GREETING' | 'EMOTE' | 'REACTION' | 'VICTORY' | 'BIG_WIN' | 'DEFEAT' | 'CINEMATIC';

export const LAYER_PRIORITY: Record<XmasLayer, number> = {
  IDLE: 0,
  INTERACTION: 1,
  GREETING: 2,
  EMOTE: 3,
  REACTION: 4,
  VICTORY: 5,
  BIG_WIN: 6,
  DEFEAT: 7,
  CINEMATIC: 8,
};

/** 圣诞表情 / 动作的动画名（加在现有 AnimName 里，由同一个 animatePose 播放） */
export const XMAS_ANIMS = [
  'xmasGreet', 'xmasWave', 'santaGreet', 'xmasCheer', 'snowExcite', 'giftReact', 'xmasLaugh', 'xmasDance', 'royalToast', 'cuteCheer', 'winterShiver', 'xmasVictory',
] as const;
export type XmasAnimName = (typeof XMAS_ANIMS)[number];
export const XMAS_ANIM_DURATION: Record<XmasAnimName, number> = {
  xmasGreet: 2.2, xmasWave: 1.9, santaGreet: 2.4, xmasCheer: 2.2, snowExcite: 2.2, giftReact: 2.4, xmasLaugh: 2.2,
  xmasDance: 3.2, royalToast: 2.6, cuteCheer: 2, winterShiver: 2, xmasVictory: 3.4,
};
export const isXmasAnim = (n: string): n is XmasAnimName => (XMAS_ANIMS as readonly string[]).includes(n);

const DEFEAT_ANIMS = new Set<string>([
  'realizeDisbelief', 'realizePanic', 'realizeFade', 'realizeAccept', 'realizeAnger', 'realizeRecheck', 'realizeDeflate', 'realizeDignity',
  'collapseSlump', 'collapseFaint', 'collapseDignified', 'collapseSeethe', 'collapseDrama', 'collapseAnnoyed', 'collapseEmbarrassed', 'dread', 'defeatRecoil',
]);
const CINEMATIC_ANIMS = new Set<string>([
  'headlessJolt', 'headlessSlump', 'headlessTopple', 'headlessToppleR', 'composedShock', 'fearFrozen', 'backAway', 'lookDown', 'freeze', 'gravePause',
  'stackChips', 'leanBack', 'gatherCards', 'stare', 'lookAway', 'whisper', 'shrug', 'uneasy', 'flinch',
]);

/** 现有牌局导演播放的动画 → 圣诞状态与优先级层（状态完全由真实的游戏事件决定） */
export function classifyAnim(name: AnimName | string): { state: XmasAnimState; layer: XmasLayer } {
  if (CINEMATIC_ANIMS.has(name)) return { state: 'CINEMATIC', layer: 'CINEMATIC' };
  if (DEFEAT_ANIMS.has(name)) return { state: 'CHRISTMAS_DEFEAT', layer: 'DEFEAT' };
  switch (name) {
    case 'xmasVictory':
      return { state: 'CHRISTMAS_VICTORY', layer: 'VICTORY' };
    case 'win':
    case 'allin':
      return { state: 'CHRISTMAS_WIN', layer: 'REACTION' };
    case 'lose':
    case 'fold':
      return { state: 'CHRISTMAS_LOSS', layer: 'REACTION' };
    case 'sad':
      return { state: 'CHRISTMAS_DISAPPOINTED', layer: 'REACTION' };
    case 'happy':
    case 'clap':
    case 'love':
    case 'cool':
    case 'fire':
      return { state: 'CHRISTMAS_HAPPY', layer: 'REACTION' };
    case 'laugh':
      return { state: 'CHRISTMAS_LAUGH', layer: 'REACTION' };
    case 'surprised':
    case 'shock':
      return { state: 'CHRISTMAS_SURPRISED', layer: 'REACTION' };
    case 'angry':
      return { state: 'CHRISTMAS_ANGRY', layer: 'REACTION' };
    case 'doubt':
    case 'nervous':
      return { state: 'CHRISTMAS_CONFUSED', layer: 'REACTION' };
    case 'xmasGreet':
      return { state: 'CHRISTMAS_GREETING', layer: 'GREETING' };
    case 'idle':
    case 'think':
      return { state: 'IDLE', layer: 'IDLE' };
    default:
      if (isXmasAnim(name)) return { state: 'CHRISTMAS_EMOTE', layer: 'EMOTE' };
      // 下注、加注、说话、伸懒腰……都是牌局里的普通反应
      return { state: 'CHRISTMAS_EXCITED', layer: 'REACTION' };
  }
}

// ───────────── 物种的圣诞性格 ─────────────

export type XmasStyleId = 'royal' | 'clever' | 'cozy' | 'rush' | 'alert' | 'dark' | 'warm';

export interface XmasAnimalProfile {
  id: XmasStyleId;
  name: string;
  /** 额外的呼吸幅度（身体起伏） */
  breath: number;
  /** 呼吸速度倍数 */
  breathPace: number;
  /** 耳朵抖动：周期（秒）、持续（秒）、幅度 */
  ear: { period: number; len: number; amp: number };
  /** 头部动作幅度倍数（< 1 更稳，> 1 更好动） */
  head: number;
  /** 抬下巴（自信） */
  chin: number;
  /** 慢慢闭眼的“困”眨眼：周期（秒，0 = 没有） */
  sleepyBlink: number;
  /** 尾巴甩动：周期（秒，0 = 没有） */
  tailFlick: number;
  /** 歪头（好奇） */
  tilt: number;
  /** 问候方式 */
  greet: 'nod' | 'tilt' | 'wave' | 'chin' | 'perk';
  /** 大奖时的特色动作 */
  bigWin: 'royal' | 'smirk' | 'bounce' | 'roar' | 'cold';
  /** 互动概率（每次检查时看向圣诞树 / 壁炉 / 雪窗的机会）与偏好 */
  interact: number;
  favorite: InteractionTarget;
}

export type InteractionTarget = 'tree' | 'fireplace' | 'window' | 'gift';

export const XMAS_PROFILES: Record<XmasStyleId, XmasAnimalProfile> = {
  // 狮子：优雅、沉稳——慢慢抖耳、偶尔转头、平静地呼吸；问候是慢慢点头
  royal: { id: 'royal', name: '皇家圣诞', breath: 0.012, breathPace: 0.8, ear: { period: 6.5, len: 0.35, amp: 0.5 }, head: 0.75, chin: 0.05, sleepyBlink: 0, tailFlick: 9, tilt: 0, greet: 'nod', bigWin: 'royal', interact: 0.3, favorite: 'fireplace' },
  // 狐狸：聪明、调皮——快速抖耳、好奇地歪头、尾巴甩动；问候是歪头一笑
  clever: { id: 'clever', name: '冬夜狐运', breath: 0.008, breathPace: 1.1, ear: { period: 3.2, len: 0.18, amp: 0.9 }, head: 1.15, chin: 0, sleepyBlink: 0, tailFlick: 4.5, tilt: 0.12, greet: 'tilt', bigWin: 'smirk', interact: 0.5, favorite: 'tree' },
  // 熊猫：可爱、放松——慢呼吸、慢慢眨眼（困）、头动得很慢；问候是轻轻挥手
  cozy: { id: 'cozy', name: '圣诞美梦', breath: 0.02, breathPace: 0.65, ear: { period: 9, len: 0.4, amp: 0.3 }, head: 0.7, chin: -0.02, sleepyBlink: 7.5, tailFlick: 0, tilt: 0.05, greet: 'wave', bigWin: 'bounce', interact: 0.3, favorite: 'fireplace' },
  // 老虎：有力、强势——深呼吸、抖耳、自信地抬头；问候是抬下巴
  rush: { id: 'rush', name: '圣诞冲刺', breath: 0.022, breathPace: 1.05, ear: { period: 4, len: 0.22, amp: 0.7 }, head: 1.1, chin: 0.06, sleepyBlink: 0, tailFlick: 3.5, tilt: 0, greet: 'chin', bigWin: 'roar', interact: 0.25, favorite: 'window' },
  // 兔子（以及其他容易紧张的小动物）：耳朵很忙、头动得小、警觉
  alert: { id: 'alert', name: '雪夜警觉', breath: 0.012, breathPace: 1.4, ear: { period: 2.2, len: 0.2, amp: 1 }, head: 0.6, chin: 0, sleepyBlink: 0, tailFlick: 0, tilt: 0.04, greet: 'perk', bigWin: 'bounce', interact: 0.4, favorite: 'window' },
  // 暗月：慢呼吸、几乎不动的头、长长的眨眼、冷冷地看
  dark: { id: 'dark', name: '黑暗圣诞', breath: 0.01, breathPace: 0.55, ear: { period: 11, len: 0.5, amp: 0.25 }, head: 0.35, chin: 0.03, sleepyBlink: 9, tailFlick: 0, tilt: 0, greet: 'nod', bigWin: 'cold', interact: 0.15, favorite: 'window' },
  // 其他动物：温暖的默认圣诞性格
  warm: { id: 'warm', name: '温暖圣诞', breath: 0.012, breathPace: 1, ear: { period: 5, len: 0.25, amp: 0.6 }, head: 1, chin: 0, sleepyBlink: 0, tailFlick: 6, tilt: 0.04, greet: 'wave', bigWin: 'bounce', interact: 0.35, favorite: 'tree' },
};

const SPECIES_STYLE: Partial<Record<Species, XmasStyleId>> = {
  lion: 'royal',
  dragon: 'royal',
  fox: 'clever',
  cat: 'clever',
  raccoon: 'clever',
  panda: 'cozy',
  bear: 'cozy',
  koala: 'cozy',
  tiger: 'rush',
  wolf: 'rush',
  rabbit: 'alert',
  penguin: 'alert',
  frog: 'alert',
};

/** 这只动物现在用哪种圣诞性格：暗月的画面里所有动物都变成“黑暗圣诞” */
export function styleFor(species: Species, envProfile: string): XmasAnimalProfile {
  if (envProfile === 'dark-moon') return XMAS_PROFILES.dark;
  return XMAS_PROFILES[SPECIES_STYLE[species] ?? 'warm'];
}

// ───────────── 画质 ─────────────

export type XmasAnimQuality = 'low' | 'medium' | 'high' | 'ultra';

export interface XmasQualityParams {
  /** 配饰二次运动：basic = 一个弹簧、不受风；full = 每件配饰各自的弹簧 + 风 */
  secondary: 'basic' | 'full';
  /** 看向圣诞树 / 壁炉 / 雪窗 */
  interactions: boolean;
  /** 物种特色动作的幅度 */
  flourish: number;
  /** 同时做完整圣诞动画的角色数（更多的角色只保留基本的待机、配饰与牌局反应） */
  maxDetailed: number;
}

export const XMAS_QUALITY: Record<XmasAnimQuality, XmasQualityParams> = {
  low: { secondary: 'basic', interactions: false, flourish: 0.6, maxDetailed: 3 },
  medium: { secondary: 'basic', interactions: true, flourish: 0.85, maxDetailed: 5 },
  high: { secondary: 'full', interactions: true, flourish: 1, maxDetailed: 8 },
  ultra: { secondary: 'full', interactions: true, flourish: 1, maxDetailed: 14 },
};

/** 手机最多“中”（与环境系统相同的规则） */
export function xmasAnimQuality(settingsQuality: XmasAnimQuality, mobile: boolean): XmasAnimQuality {
  if (!mobile) return settingsQuality;
  return settingsQuality === 'low' ? 'low' : 'medium';
}

// ───────────── 弹簧（配饰的二次运动） ─────────────

/** 阻尼弹簧：x 是偏移，跟着 target 晃过去再慢慢停下 */
export class Spring {
  x = 0;
  v = 0;
  constructor(
    public k = 60,
    public damping = 7,
  ) {}
  step(target: number, dt: number) {
    // 大的 dt（卡顿 / 后台）分成小步，避免弹簧爆掉
    let left = Math.min(dt, 0.25);
    while (left > 0) {
      const h = Math.min(left, 1 / 60);
      const a = (target - this.x) * this.k - this.v * this.damping;
      this.v += a * h;
      this.x += this.v * h;
      left -= h;
    }
    return this.x;
  }
  reset() {
    this.x = 0;
    this.v = 0;
  }
}

// ───────────── 铃铛 ─────────────

export const BELL_VELOCITY_THRESHOLD = 0.8; // 铃铛摆动速度超过这个才响（弧度 / 秒）：待机 / 说话 / 下注最多约 0.67，开心 / 赢 / 大笑 / 全押 / 欢呼 / 跳舞 0.85 ~ 3.3
export const BELL_COOLDOWN_MS = 1400; // 同一只动物的铃铛冷却
export const BELL_GLOBAL_GAP_MS = 450; // 所有动物的铃铛之间至少间隔
export const BELL_MAX_CONCURRENCY = 2; // 同时在响的配饰铃铛
const BELL_RING_MS = 1300;

/** 所有动物共用的铃铛闸门：冷却 + 速度阈值 + 同时数量上限（声音本身还有声音引擎自己的冷却与上限） */
export class BellGate {
  private last = new Map<string, number>();
  private ringing: number[] = [];
  private lastAny = -1e9;
  stats = { rung: 0, blockedCooldown: 0, blockedConcurrency: 0 };
  /** 返回是否应该响 */
  check(id: string, speed: number, now: number): boolean {
    if (Math.abs(speed) < BELL_VELOCITY_THRESHOLD) return false;
    if (now - (this.last.get(id) ?? -1e9) < BELL_COOLDOWN_MS || now - this.lastAny < BELL_GLOBAL_GAP_MS) {
      this.stats.blockedCooldown++;
      return false;
    }
    this.ringing = this.ringing.filter((t) => t > now);
    if (this.ringing.length >= BELL_MAX_CONCURRENCY) {
      this.stats.blockedConcurrency++;
      return false;
    }
    this.last.set(id, now);
    this.lastAny = now;
    this.ringing.push(now + BELL_RING_MS);
    this.stats.rung++;
    return true;
  }
  forget(id: string) {
    this.last.delete(id);
  }
  reset() {
    this.last.clear();
    this.ringing = [];
    this.lastAny = -1e9;
    this.stats = { rung: 0, blockedCooldown: 0, blockedConcurrency: 0 };
  }
}

// ───────────── 问候冷却 ─────────────

export const GREETING_COOLDOWN_MS = 120_000;
const GREET_KEY = 'apc-xmas-greet';

/** 同一只动物（同一个座位 / 角色）两分钟内只打一次招呼；刷新页面后也记得（会话存储，读写失败时只用内存） */
export class GreetingCooldown {
  private seen = new Map<string, number>();
  constructor(private storage: Pick<Storage, 'getItem' | 'setItem'> | null = null) {
    try {
      const raw = this.storage?.getItem(GREET_KEY);
      const obj = raw ? (JSON.parse(raw) as Record<string, number>) : {};
      for (const [k, v] of Object.entries(obj)) if (typeof v === 'number') this.seen.set(k, v);
    } catch {
      /* 存储不可用：只用内存 */
    }
  }
  /** 可以打招呼就记下时间并返回 true */
  take(id: string, now: number): boolean {
    const last = this.seen.get(id);
    if (last !== undefined && now - last < GREETING_COOLDOWN_MS && now >= last) return false;
    this.seen.set(id, now);
    try {
      const keep: Record<string, number> = {};
      for (const [k, v] of this.seen) if (now - v < GREETING_COOLDOWN_MS) keep[k] = v;
      this.storage?.setItem(GREET_KEY, JSON.stringify(keep));
    } catch {
      /* 忽略 */
    }
    return true;
  }
  reset() {
    this.seen.clear();
    try {
      this.storage?.setItem(GREET_KEY, '{}');
    } catch {
      /* 忽略 */
    }
  }
}

// ───────────── 每只动物的圣诞动画控制器 ─────────────

/** 由真实游戏事件标记的临时状态（大奖 / 胜利 / 失败），只持续一段时间，刷新 / 重连后不会卡住 */
export interface XmasMark {
  state: 'CHRISTMAS_BIG_WIN' | 'CHRISTMAS_VICTORY' | 'CHRISTMAS_DEFEAT';
  layer: XmasLayer;
  start: number;
  until: number;
}

/** 这一层自己发起的低优先级动作：问候 / 互动 */
export interface XmasLocalAction {
  kind: 'greet' | 'interaction';
  target?: InteractionTarget;
  /** 看向的偏航角（相对身体；null = 看镜头 / 正前方） */
  yaw: number;
  pitch: number;
  start: number; // 秒
  len: number;
  /** 被更高优先级打断的时间（秒），之后 0.25 秒内淡出 */
  cancelAt?: number;
}

export interface XmasFrameInput {
  /** 秒（performance.now / 1000） */
  now: number;
  dt: number;
  species: Species;
  envProfile: string;
  /** 现有系统正在播放的一次性动画与它开始了多久（秒） */
  anim: { name: string; age: number; duration: number } | null;
  speaking: boolean;
  quality: XmasQualityParams;
  /** 这只动物是否在“完整动画”名额里（太多角色时只给前几只） */
  detailed: boolean;
  reduced: boolean;
  /** 风（环境系统的风 × 阵风），0 ~ 1.5 */
  wind: number;
  /** 室内看向圣诞树 / 壁炉 / 雪窗的偏航角（相对身体；看不到时为 null） */
  targets?: Partial<Record<InteractionTarget, number | null>>;
  /** 看向镜头的偏航角 */
  cameraYaw?: number | null;
  /** 0~1 的随机数（只决定什么时候看一眼圣诞树；测试里可以固定） */
  rand: () => number;
}

export interface XmasFrameOutput {
  state: XmasAnimState;
  layer: XmasLayer;
  /** 配饰的二次运动（弧度）：围巾垂下的一端、圣诞帽尖、铃铛 */
  scarf: { x: number; z: number };
  hat: { x: number; z: number };
  bell: { x: number; z: number };
  /** 这一帧铃铛摆动的速度（给铃铛闸门判断） */
  bellSpeed: number;
}

const smooth01 = (v: number) => {
  const x = Math.max(0, Math.min(1, v));
  return x * x * (3 - 2 * x);
};
/** 0→1→0 的包络：前 a 秒淡入、最后 b 秒淡出 */
const envelope = (t: number, len: number, a = 0.3, b = 0.4) => (t < 0 || t > len ? 0 : smooth01(t / a) * smooth01((len - t) / b));
const pulse = (time: number, period: number, len: number, offset: number) => {
  if (period <= 0) return 0;
  const ph = (time + offset) % period;
  return ph > len ? 0 : Math.sin((ph / len) * Math.PI);
};

export const INTERACTION_COOLDOWN = 14; // 秒：两次看向圣诞树 / 壁炉 / 雪窗之间至少间隔
const INTERACTION_CHECK = 5; // 秒：多久检查一次要不要看
const MAX_HEAD_YAW = 0.75; // 头最多转多少（与现有“看向正在行动的玩家”相同）

export class ChristmasAnimalRig {
  readonly id: string;
  readonly seed: number;
  state: XmasAnimState = 'IDLE';
  layer: XmasLayer = 'IDLE';
  action: XmasLocalAction | null = null;
  mark: XmasMark | null = null;
  /** 下一次问候的时间（秒；null = 不问候） */
  greetAt: number | null = null;
  lastInteraction = -1e9;
  nextCheck = 0;
  lastInterrupt: { from: XmasLayer; to: XmasLayer; at: number } | null = null;
  fps = 60;
  private prevHeadY = 0;
  private prevHeadX = 0;
  private prevY = 0;
  private prevRoll = 0;
  private scarfX = new Spring(38, 5);
  private scarfZ = new Spring(38, 5);
  private hatX = new Spring(55, 6);
  private hatZ = new Spring(55, 6);
  private bellX = new Spring(90, 4.5);
  private bellZ = new Spring(90, 4.5);
  private started = false;

  constructor(id: string, seed: number) {
    this.id = id;
    this.seed = seed;
  }

  /** 真实游戏事件之后由导演调用（大奖 / 胜利 / 失败）；不会自己发生 */
  markEvent(state: XmasMark['state'], now: number, seconds: number) {
    const layer: XmasLayer = state === 'CHRISTMAS_BIG_WIN' ? 'BIG_WIN' : state === 'CHRISTMAS_VICTORY' ? 'VICTORY' : 'DEFEAT';
    if (this.mark && this.mark.until > now && LAYER_PRIORITY[this.mark.layer] > LAYER_PRIORITY[layer]) return;
    this.mark = { state, layer, start: now, until: now + seconds };
  }

  /** 安排一次问候（进入画面时；冷却由 GreetingCooldown 判断） */
  scheduleGreeting(now: number, delay: number) {
    this.greetAt = now + delay;
  }

  /** 立即问候（动物创建器预览 / 调试） */
  greetNow(now: number, cameraYaw: number | null = 0) {
    this.greetAt = null;
    this.action = { kind: 'greet', yaw: clampYaw(cameraYaw ?? 0), pitch: -0.06, start: now, len: 2.4 };
  }

  reset() {
    this.action = null;
    this.mark = null;
    this.greetAt = null;
    this.state = 'IDLE';
    this.layer = 'IDLE';
    for (const s of [this.scarfX, this.scarfZ, this.hatX, this.hatZ, this.bellX, this.bellZ]) s.reset();
  }

  /** 每帧：在现有姿态之后叠加圣诞层，返回状态与配饰的二次运动 */
  apply(pose: Pose, i: XmasFrameInput): XmasFrameOutput {
    const { now, dt } = i;
    if (dt > 0) this.fps += (1 / Math.max(dt, 1e-3) - this.fps) * 0.05;
    const prof = styleFor(i.species, i.envProfile);
    const amp = i.quality.flourish * (i.reduced ? 0.5 : 1);

    // —— 1. 现在是什么状态：真实事件标记 > 现有动画 > 这一层自己的动作 > 待机 ——
    let state: XmasAnimState = 'IDLE';
    let layer: XmasLayer = 'IDLE';
    const anim = i.anim && i.anim.age >= 0 && i.anim.age <= i.anim.duration ? i.anim : null;
    if (anim) ({ state, layer } = classifyAnim(anim.name));
    const mark = this.mark && this.mark.until > now ? this.mark : null;
    if (this.mark && !mark) this.mark = null;
    if (mark && LAYER_PRIORITY[mark.layer] >= LAYER_PRIORITY[layer]) {
      state = mark.state;
      layer = mark.layer;
    }

    // 问候时间到了（只在空闲时开始；正在发生更重要的事就取消这次问候）
    if (this.greetAt !== null && now >= this.greetAt) {
      this.greetAt = null;
      if (LAYER_PRIORITY[layer] < LAYER_PRIORITY.GREETING && !i.speaking) {
        this.action = { kind: 'greet', yaw: clampYaw(i.cameraYaw ?? 0), pitch: -0.06, start: now, len: i.reduced ? 1.8 : 2.4 };
      }
    }

    // 偶尔看向圣诞树 / 壁炉 / 雪窗（只在空闲、画质允许、名额内）
    if (!this.action && layer === 'IDLE' && !i.speaking && i.detailed && i.quality.interactions && i.targets && now >= this.nextCheck) {
      this.nextCheck = now + INTERACTION_CHECK * (0.7 + i.rand() * 0.6);
      if (now - this.lastInteraction >= INTERACTION_COOLDOWN && this.started && i.rand() < prof.interact) {
        const order: InteractionTarget[] = [prof.favorite, ...(['tree', 'fireplace', 'window', 'gift'] as InteractionTarget[]).filter((x) => x !== prof.favorite)];
        // 偏好的目标机会更大，看不到（在身后）的目标跳过
        const pick = i.rand() < 0.6 ? order : order.slice(1).concat(order[0]);
        for (const tgt of pick) {
          const yaw = i.targets[tgt === 'gift' ? 'tree' : tgt];
          if (yaw == null || Math.abs(yaw) > MAX_HEAD_YAW * 1.4) continue;
          this.action = { kind: 'interaction', target: tgt, yaw: clampYaw(yaw), pitch: tgt === 'gift' ? 0.22 : tgt === 'window' ? -0.08 : 0.02, start: now, len: (i.reduced ? 2.2 : 3) + i.rand() * 1.2 };
          this.lastInteraction = now;
          break;
        }
      }
    }
    this.started = true;

    // 更高优先级的事发生了：这一层的动作淡出（不会和牌局动作叠在一起）
    const act = this.action;
    if (act) {
      const actLayer: XmasLayer = act.kind === 'greet' ? 'GREETING' : 'INTERACTION';
      if (act.cancelAt === undefined && (LAYER_PRIORITY[layer] > LAYER_PRIORITY[actLayer] || i.speaking)) {
        act.cancelAt = now;
        this.lastInterrupt = { from: actLayer, to: i.speaking ? 'REACTION' : layer, at: now };
      }
      const t = now - act.start;
      const fade = act.cancelAt === undefined ? 1 : 1 - smooth01((now - act.cancelAt) / 0.25);
      if (t > act.len || fade <= 0) this.action = null;
      else if (LAYER_PRIORITY[layer] <= LAYER_PRIORITY[actLayer] || act.cancelAt !== undefined) {
        if (act.cancelAt === undefined) {
          state = act.kind === 'greet' ? 'CHRISTMAS_GREETING' : 'CHRISTMAS_INTERACTION';
          layer = actLayer;
        }
        const w = envelope(t, act.len, 0.45, 0.6) * fade;
        if (act.kind === 'greet') greetPose(pose, prof, t, act.len, w, act.yaw, amp, i.reduced);
        else interactionPose(pose, act, t, w, amp);
      }
    }

    // —— 2. 每种动物自己的待机特色（失败 / 处决演出期间完全不碰身体）——
    const bodyFree = layer !== 'DEFEAT' && layer !== 'CINEMATIC';
    if (bodyFree) {
      const idleW = layer === 'IDLE' || layer === 'INTERACTION' || layer === 'GREETING' ? 1 : 0.35;
      idleIdentity(pose, prof, now, this.seed, idleW * (i.detailed ? 1 : 0.5), i.reduced, i.speaking);
    }

    // —— 3. 真实结果之后的物种特色（大奖 / 胜利）——
    if (mark && bodyFree && (mark.state === 'CHRISTMAS_BIG_WIN' || mark.state === 'CHRISTMAS_VICTORY')) {
      const t = now - mark.start;
      const w = envelope(t, mark.until - mark.start, 0.25, 0.8) * (mark.state === 'CHRISTMAS_VICTORY' ? 0.6 : 1);
      bigWinFlourish(pose, prof, t, w * amp, i.reduced);
    }

    this.state = state;
    this.layer = layer;

    // —— 4. 配饰的二次运动：头 / 身体动得越快，围巾、帽尖、铃铛晃得越多，然后慢慢停下 ——
    const h = Math.max(dt, 1e-3);
    const headVy = (pose.headY - this.prevHeadY) / h;
    const headVx = (pose.headX - this.prevHeadX) / h;
    const bodyVy = (pose.y - this.prevY) / h;
    const rollV = (pose.roll - this.prevRoll) / h;
    this.prevHeadY = pose.headY;
    this.prevHeadX = pose.headX;
    this.prevY = pose.y;
    this.prevRoll = pose.roll;
    const clampV = (v: number) => Math.max(-6, Math.min(6, v));
    const droop = layer === 'DEFEAT' || layer === 'CINEMATIC' ? 0.18 : 0;
    const full = i.quality.secondary === 'full' && i.detailed;
    const windSway = full && !i.reduced ? Math.sin(now * 1.7 + this.seed) * 0.05 * i.wind + Math.sin(now * 4.3 + this.seed * 2) * 0.015 * i.wind : 0;
    // 惯性：头往右转，挂着的东西先往左甩
    const tX = -clampV(headVx) * 0.05 - clampV(bodyVy) * 0.06 + droop;
    const tZ = -clampV(headVy) * 0.06 - clampV(rollV) * 0.08;
    const scarfX = this.scarfX.step(tX + windSway * 0.5, dt);
    const scarfZ = full ? this.scarfZ.step(tZ + windSway, dt) : scarfX * 0.4;
    const hatX = full ? this.hatX.step(tX * 0.8, dt) : scarfX * 0.8;
    const hatZ = full ? this.hatZ.step(tZ * 0.8, dt) : scarfZ * 0.8;
    const bellX = this.bellX.step(tX * 1.6, dt);
    const bellZ = full ? this.bellZ.step(tZ * 1.6, dt) : bellX * 0.5;
    const lim = (v: number, m: number) => Math.max(-m, Math.min(m, v));
    const bellSpeed = layer === 'DEFEAT' || layer === 'CINEMATIC' ? 0 : Math.hypot(this.bellX.v, this.bellZ.v);
    return {
      state,
      layer,
      scarf: { x: lim(scarfX, 0.5), z: lim(scarfZ, 0.5) },
      hat: { x: lim(hatX, 0.35), z: lim(hatZ, 0.35) },
      bell: { x: lim(bellX, 0.7), z: lim(bellZ, 0.7) },
      bellSpeed,
    };
  }

  /** 调试面板 / 测试用的快照 */
  snapshot() {
    return {
      id: this.id,
      state: this.state,
      layer: this.layer,
      action: this.action ? `${this.action.kind}${this.action.target ? `:${this.action.target}` : ''}` : null,
      mark: this.mark?.state ?? null,
      greetAt: this.greetAt,
      interrupt: this.lastInterrupt,
      fps: Math.round(this.fps),
    };
  }
}

const clampYaw = (y: number) => Math.max(-MAX_HEAD_YAW, Math.min(MAX_HEAD_YAW, y));

/** 问候：看向镜头 → 微笑 → 按性格点头 / 歪头 / 挥手 / 抬下巴 / 竖耳 → 回到待机 */
function greetPose(p: Pose, prof: XmasAnimalProfile, t: number, len: number, w: number, yaw: number, amp: number, reduced: boolean) {
  if (w <= 0) return;
  p.headY += (yaw - p.headY * 0.6) * w;
  p.headX += -0.05 * w;
  const mid = envelope(t - 0.4, len - 0.8, 0.3, 0.4); // 看过来之后的动作
  if (mid > 0.4) p.face = prof.id === 'clever' || prof.id === 'dark' ? 'smug' : 'happy';
  const m = mid * w * amp;
  switch (reduced ? 'nod' : prof.greet) {
    case 'nod':
      p.headX += Math.sin(Math.min(1, (t - 0.5) / 0.9) * Math.PI) * 0.2 * m * (t > 0.5 ? 1 : 0);
      break;
    case 'tilt':
      p.headZ += 0.22 * m;
      p.ear += 0.8 * m;
      break;
    case 'wave':
      p.armRX = p.armRX + (-2.3 - p.armRX) * m;
      p.armRZ = p.armRZ + (-0.35 + Math.sin(t * 7) * 0.32 - p.armRZ) * m;
      p.headZ += 0.06 * m;
      break;
    case 'chin':
      p.headX -= 0.14 * m;
      p.lean -= 0.05 * m;
      break;
    case 'perk':
      p.ear += 1.2 * m;
      p.y += Math.max(0, Math.sin(t * 9)) * 0.025 * m;
      p.armRX = p.armRX + (-2 - p.armRX) * m * 0.8;
      p.armRZ = p.armRZ + (-0.3 + Math.sin(t * 10) * 0.22 - p.armRZ) * m * 0.8;
      break;
  }
}

/** 看向圣诞树 / 壁炉 / 雪窗 / 礼物：转头看一会儿，小小的反应，再回来 */
function interactionPose(p: Pose, act: XmasLocalAction, t: number, w: number, amp: number) {
  if (w <= 0) return;
  p.headY += (act.yaw - p.headY * 0.7) * w;
  p.headX += act.pitch * w;
  const r = w * amp;
  switch (act.target) {
    case 'tree':
      p.ear += 0.5 * r;
      if (w > 0.6) p.face = 'happy';
      break;
    case 'fireplace':
      // 暖和：眼睛半闭、放松地往后靠一点
      p.eyeOpen = Math.min(p.eyeOpen, 1 - 0.45 * r);
      p.lean -= 0.04 * r;
      p.squash += 0.01 * r;
      break;
    case 'window':
      // 看雪：微微抬头，冷得轻轻一抖
      p.headX -= 0.05 * r;
      if (t > 1 && t < 1.4) p.roll += Math.sin(t * 60) * 0.012 * r;
      break;
    case 'gift':
      p.eyeOpen = Math.max(p.eyeOpen, 1 + 0.2 * r);
      if (w > 0.6) p.face = 'wide';
      break;
  }
}

/** 每种动物的待机特色（叠加在现有的呼吸 / 眨眼 / 张望上，幅度很小） */
function idleIdentity(p: Pose, prof: XmasAnimalProfile, time: number, seed: number, w: number, reduced: boolean, speaking: boolean) {
  if (w <= 0) return;
  const s = seed * 3.7;
  // 呼吸（身体起伏）
  p.squash += (Math.sin(time * 2 * prof.breathPace + s) * 0.5 + 0.5) * prof.breath * w;
  // 头动得多还是少：把现有的待机头部动作按性格缩放（说话时不改，交给说话动画）
  if (!speaking) {
    p.headY *= 1 + (prof.head - 1) * 0.5 * w;
    p.headX -= prof.chin * w;
    p.headZ += Math.sin(time * 0.37 + s) * prof.tilt * w;
  }
  // 耳朵
  const ear = pulse(time, prof.ear.period, prof.ear.len, s) * (Math.sin(time * 55) * 0.5 + 0.5);
  p.ear += ear * prof.ear.amp * w * (reduced ? 0.5 : 1);
  // 困困的慢眨眼（熊猫、暗月）
  if (prof.sleepyBlink > 0) {
    const b = pulse(time, prof.sleepyBlink, 1.1, s * 1.3);
    if (b > 0) p.eyeOpen = Math.min(p.eyeOpen, 1 - b * 0.9);
  }
  // 尾巴甩一下（狐狸、老虎）
  if (prof.tailFlick > 0 && !reduced) p.tail += pulse(time, prof.tailFlick, 0.6, s * 0.7) * 0.7 * w;
  // 暗月：冷冷地盯着，偶尔露出一点笑
  if (prof.id === 'dark' && !speaking && p.face === 'normal' && pulse(time, 13, 2.2, s) > 0.5) p.face = 'smug';
}

/** 真实的大奖 / 胜利之后：每种动物自己的庆祝方式 */
function bigWinFlourish(p: Pose, prof: XmasAnimalProfile, t: number, w: number, reduced: boolean) {
  if (w <= 0) return;
  const k = reduced ? 0.5 : 1;
  switch (prof.bigWin) {
    case 'royal': // 狮子：抬头、挺胸、低低一声吼（嘴微张）
      p.headX -= 0.22 * w;
      p.lean -= 0.08 * w;
      p.squash += 0.03 * w;
      if (t > 0.6 && t < 1.6) p.mouth = Math.max(p.mouth, Math.sin(((t - 0.6) / 1) * Math.PI) * 0.6 * w);
      break;
    case 'smirk': // 狐狸：先看结果、眼睛睁大，再坏笑、甩尾巴
      if (t < 0.8) p.eyeOpen = Math.max(p.eyeOpen, 1 + 0.3 * w);
      else p.face = 'smug';
      p.headZ += 0.14 * w;
      p.tail += Math.sin(t * 9) * 0.8 * w * k;
      break;
    case 'bounce': // 熊猫等：吃惊 → 开心地小跳几下
      if (t < 0.6) p.eyeOpen = Math.max(p.eyeOpen, 1 + 0.35 * w);
      else {
        p.y += Math.abs(Math.sin((t - 0.6) * 7)) * 0.06 * w * k;
        p.face = 'happy';
      }
      break;
    case 'roar': // 老虎：立刻有力地一挺、大吼
      p.lean -= 0.12 * w;
      p.headX -= 0.18 * w;
      p.roll += Math.sin(t * 14) * 0.02 * w * k;
      if (t > 0.2 && t < 1.4) p.mouth = Math.max(p.mouth, Math.sin(((t - 0.2) / 1.2) * Math.PI) * 0.95 * w);
      break;
    case 'cold': // 暗月：慢慢转头、冷冷一笑，几乎不动
      p.headX -= 0.06 * w;
      if (t > 0.8) p.face = 'smug';
      break;
  }
}

// ───────────── 圣诞表情 / 动作的姿态（由 animatePose 调用） ─────────────

/** 圣诞动作：o 是已经复制好的姿态，base 是待机姿态；返回时 animatePose 会做淡入淡出 */
export function xmasAnimPose(o: Pose, base: Pose, name: XmasAnimName, t: number, d: number, seated: boolean, species: Species | undefined) {
  const restX = seated ? -1.05 : -0.12;
  const p = t / d;
  const prof = styleFor(species ?? 'cat', '');
  switch (name) {
    case 'xmasGreet': {
      // 动物创建器 / 调试用的完整问候（牌桌上的问候由圣诞层自己叠加）
      greetPose(o, prof, t, d, 1, 0, 1, false);
      break;
    }
    case 'xmasWave':
      o.armRX = -2.4;
      o.armRZ = -0.4 + Math.sin(t * 8) * 0.35;
      o.headZ = base.headZ + 0.1;
      o.face = 'happy';
      o.mouth = 0.35;
      break;
    case 'santaGreet': {
      // “吼吼吼”：一手扶肚子、一手挥，身体跟着笑声一颠一颠
      const ho = Math.max(0, Math.sin(t * 9));
      o.armLX = restX - 0.6;
      o.armLZ = -0.55;
      o.armRX = -2.2;
      o.armRZ = -0.35 + Math.sin(t * 6) * 0.25;
      o.y = ho * 0.04;
      o.lean = -0.08;
      o.headX = base.headX - 0.12;
      o.mouth = 0.3 + ho * 0.5;
      o.face = 'happy';
      break;
    }
    case 'xmasCheer': {
      // 双手举起、两次小跳
      const hop = p < 0.7 ? Math.max(0, Math.sin(t * 7)) : 0;
      o.armLX = o.armRX = -2.6;
      o.armLZ = 0.45;
      o.armRZ = -0.45;
      o.y = hop * 0.1;
      o.squash = 1 - hop * 0.04;
      o.mouth = 0.55;
      o.face = 'happy';
      break;
    }
    case 'snowExcite': {
      // 抬头看雪、伸手接雪花
      o.headX = -0.4;
      o.headY = base.headY * 0.3 + Math.sin(t * 2.4) * 0.2;
      o.armLX = o.armRX = -2.1;
      o.armLZ = 0.6 + Math.sin(t * 5) * 0.1;
      o.armRZ = -0.6 - Math.sin(t * 5 + 1) * 0.1;
      o.y = Math.max(0, Math.sin(t * 6)) * 0.05;
      o.eyeOpen = 1.2;
      o.face = p > 0.35 ? 'happy' : 'wide';
      o.mouth = 0.45;
      break;
    }
    case 'giftReact': {
      // 低头看礼物 → 吃惊往后 → 开心
      if (p < 0.35) {
        o.headX = 0.35;
        o.lean = 0.1;
      } else if (p < 0.6) {
        o.headX = -0.15;
        o.lean = -0.2;
        o.armLX = o.armRX = restX - 0.8;
        o.eyeOpen = 1.35;
        o.face = 'wide';
        o.mouth = 0.7;
      } else {
        o.armLZ = 0.7 + Math.sin(t * 9) * 0.15;
        o.armRZ = -0.7 - Math.sin(t * 9) * 0.15;
        o.armLX = o.armRX = -0.9;
        o.y = Math.abs(Math.sin(t * 8)) * 0.06;
        o.face = 'happy';
        o.mouth = 0.5;
      }
      break;
    }
    case 'xmasLaugh':
      o.headX = -0.25 + Math.sin(t * 14) * 0.05;
      o.roll = Math.sin(t * 13) * 0.03;
      o.y = Math.abs(Math.sin(t * 13)) * 0.025;
      o.armLX = restX - 0.4;
      o.armLZ = -0.5;
      o.mouth = 0.5 + Math.abs(Math.sin(t * 13)) * 0.4;
      o.face = 'happy';
      break;
    case 'xmasDance': {
      // 跟着节拍左右摇、手轮流举起（有节奏，不乱跳）
      const beat = t * Math.PI * 2 * 1.25;
      o.roll = Math.sin(beat / 2) * 0.09;
      o.turn = Math.sin(beat / 2) * 0.15;
      o.y = Math.abs(Math.sin(beat / 2)) * 0.05;
      o.armLX = -1.4 - Math.max(0, Math.sin(beat / 2)) * 1;
      o.armRX = -1.4 - Math.max(0, -Math.sin(beat / 2)) * 1;
      o.armLZ = 0.4;
      o.armRZ = -0.4;
      o.headZ = -Math.sin(beat / 2) * 0.12;
      o.tail = Math.sin(beat) * 0.6;
      o.face = 'happy';
      o.mouth = 0.3;
      break;
    }
    case 'royalToast': {
      // 举杯致意：右手慢慢举高、停一下、微微仰头“喝一口”
      const raise = smooth01(p / 0.35);
      o.armRX = restX + (-2.5 - restX) * raise;
      o.armRZ = -0.15;
      o.headX = base.headX - (p > 0.5 && p < 0.8 ? 0.22 : 0.06);
      o.lean = -0.06;
      o.face = p < 0.5 ? 'smug' : 'happy';
      o.mouth = p > 0.5 && p < 0.8 ? 0.15 : 0;
      break;
    }
    case 'cuteCheer':
      o.armLX = o.armRX = -2;
      o.armLZ = -0.35;
      o.armRZ = 0.35;
      o.y = Math.abs(Math.sin(t * 9)) * 0.05;
      o.headZ = Math.sin(t * 4.5) * 0.15;
      o.ear = 0.8;
      o.face = 'happy';
      o.mouth = 0.4;
      break;
    case 'winterShiver':
      // 冷得发抖：抱住自己、缩一下
      o.roll = Math.sin(t * 48) * 0.025;
      o.armLX = o.armRX = restX - 0.55;
      o.armLZ = -0.65;
      o.armRZ = 0.65;
      o.squash = 0.95;
      o.headX = base.headX + 0.12;
      o.eyeOpen = 0.5;
      o.ear = 0.6;
      o.mouth = 0.12;
      break;
    case 'xmasVictory': {
      // 平静的胜利：挺胸、双手慢慢举起、点头
      const up = smooth01(p / 0.4);
      o.lean = -0.1 * up;
      o.squash = 1 + 0.03 * up;
      o.armLX = o.armRX = restX + (-2.3 - restX) * up;
      o.armLZ = 0.35;
      o.armRZ = -0.35;
      o.headX = -0.12 + (p > 0.55 && p < 0.75 ? 0.18 : 0);
      o.face = 'happy';
      o.mouth = 0.35;
      break;
    }
  }
}
