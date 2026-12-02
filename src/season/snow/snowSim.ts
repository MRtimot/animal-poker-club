// ChristmasSnowSystem 的模拟部分（纯计算，不碰 DOM，可以单独测试）：
//   SnowParticlePool    固定容量的类型化数组，粒子落出画面后回收再用，运行中不分配、不释放（没有 GC 抖动）；
//   SnowLayerSystem     远景 / 中景 / 近景三层（depth 0~1），大小、速度、透明度、模糊、漂移随深度变化；
//   SnowWindSystem      持续的微风（几条慢正弦叠加）+ 偶尔的阵风（0.5–2 秒，之后恢复）；
//   SnowQualityController 按实际帧率平滑地增减粒子：多出来的粒子落完才消失，缺的从上方慢慢补，不会突然跳变。
// 雪只是画面：这里不读取、也不影响任何牌局状态。

export type SnowSprite = 0 | 1 | 2 | 3; // 0 柔光点（冷白）1 柔光点（暖白）2 六瓣冰晶 3 近景的大片模糊雪

/** 一个画面（或一台老虎机）的雪：同一套系统，只是参数不同 */
export interface SnowProfile {
  id: string;
  /** 相对密度（1 = 首页的满量） */
  density: number;
  /** 下落速度倍率 */
  speed: number;
  /** 平均风（像素 / 秒，正数向右）与阵风的强度 */
  wind: number;
  gust: number;
  /** 阵风的平均间隔（秒），越大越少 */
  gustEvery: number;
  /** 近景大雪片的比例（0 ~ 0.1） */
  foreground: number;
  /** 冰晶形状的比例（其余是柔光点） */
  crystals: number;
  /** 雪的颜色倾向（只是轻微：皇家金、狐狸蓝、暗月银） */
  tint: [number, number, number];
  /** 雪不进入的区域（屏幕比例坐标的椭圆，边缘柔和淡出）：牌桌中间、转轮窗口、底部操作栏 */
  clear: { x: number; y: number; rx: number; ry: number }[];
  /** 圣诞灯附近：雪略亮、略暖 */
  warm: { x: number; y: number; r: number }[];
  /** 月光：经过的雪有一点银色高光 */
  moon?: { x: number; y: number; r: number };
  /** 雾（暗月）：几团很淡的大雾缓慢飘过 */
  fog: number;
  /** 画布的层级（加载页时在加载页上面，其他时候在 3D 画面之上、界面之下） */
  z: number;
}

export interface SnowStats {
  capacity: number;
  target: number;
  active: number;
  layers: number;
  fps: number;
  quality: number;
  wind: number;
  gusting: boolean;
  boost: number;
}

export interface SimOptions {
  capacity: number;
  rng?: () => number;
  reducedMotion?: boolean;
  /** 目标帧率（低于它就减少雪；手机 45，电脑 55） */
  targetFps?: number;
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

export class SnowSim {
  readonly capacity: number;
  // —— 粒子池（每个字段一条类型化数组） ——
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly z: Float32Array; // 深度：0 远 ~ 1 近
  readonly size: Float32Array;
  readonly speed: Float32Array;
  readonly opacity: Float32Array;
  readonly rot: Float32Array;
  readonly rotSpeed: Float32Array;
  readonly drift: Float32Array;
  readonly freq: Float32Array;
  readonly windInf: Float32Array;
  readonly seed: Float32Array;
  readonly life: Float32Array;
  /** 正在淡出（雪太多时多出来的那部分：0.8 秒内慢慢消失，不是一下子不见） */
  readonly fading: Float32Array;
  readonly sprite: Uint8Array;
  readonly alive: Uint8Array;

  w = 1;
  h = 1;
  time = 0;
  profile: SnowProfile | null = null;
  /** 最多多少粒子（由画质、设备、屏幕大小决定；再乘以画面的密度与帧率质量） */
  maxCount = 0;
  /** 帧率质量 0.12 ~ 1 */
  quality = 1;
  /** 大奖时的临时加强（0 ~ 1，自动衰减；只是画面） */
  boost = 0;
  /** 环境系统给的强度与风的倍率（1 = 原来的量；环境只决定强度，粒子、物理与画质仍由这里负责） */
  envSnow = 1;
  envWind = 1;
  private fpsEma = 60;
  private lowFor = 0;
  private highFor = 0;
  private rng: () => number;
  private reduced: boolean;
  private targetFps: number;
  // —— 风 ——
  windNow = 0;
  private gustLeft = 0;
  private gustDur = 0;
  private gustPower = 0;
  private nextGust = 10;
  private spawnDebt = 0;
  private cullFrom = 0;

  constructor(o: SimOptions) {
    this.capacity = o.capacity;
    const f = () => new Float32Array(o.capacity);
    this.x = f();
    this.y = f();
    this.z = f();
    this.size = f();
    this.speed = f();
    this.opacity = f();
    this.rot = f();
    this.rotSpeed = f();
    this.drift = f();
    this.freq = f();
    this.windInf = f();
    this.seed = f();
    this.life = f();
    this.fading = f();
    this.sprite = new Uint8Array(o.capacity);
    this.alive = new Uint8Array(o.capacity);
    this.rng = o.rng ?? Math.random;
    this.reduced = !!o.reducedMotion;
    this.targetFps = o.targetFps ?? 55;
  }

  setReducedMotion(v: boolean) {
    this.reduced = v;
  }

  resize(w: number, h: number) {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
  }

  /** 换画面：已经在下的雪继续下（不清空、不重置），数量与风慢慢过渡到新画面 */
  setProfile(p: SnowProfile | null, prefill = false) {
    const first = !this.profile;
    this.profile = p;
    if (p && (first || prefill)) this.prefill();
  }

  /** 现在应该有多少粒子 */
  target(): number {
    const p = this.profile;
    if (!p) return 0;
    const reduced = this.reduced ? 0.25 : 1;
    const boost = 1 + this.boost * 0.6;
    return Math.min(this.capacity, Math.round(this.maxCount * p.density * this.quality * reduced * boost * Math.max(0, Math.min(1.8, this.envSnow))));
  }

  /** 现在看得见的雪（不算正在淡出的） */
  activeCount(): number {
    let n = 0;
    for (let i = 0; i < this.capacity; i++) if (this.alive[i] && !(this.fading[i] > 0)) n++;
    return n;
  }

  /** 第一次出现时整个画面已经在下雪（而不是从顶上开始一排落下来） */
  private prefill() {
    const t = this.target();
    let n = this.activeCount();
    for (let i = 0; i < this.capacity && n < t; i++) {
      if (this.alive[i]) continue;
      this.spawn(i, true);
      n++;
    }
  }

  /** 生成 / 回收一个粒子：随机深度决定所在的层，再按层随机大小、速度、透明度、漂移、旋转 */
  spawn(i: number, anywhere = false) {
    const p = this.profile!;
    const r = this.rng;
    const scale = Math.max(0.85, Math.min(1.6, this.h / 900));
    // 近景只占很少一部分；减少动态效果时没有近景
    const fg = this.reduced ? 0 : p.foreground;
    const roll = r();
    const z = roll < fg ? 0.82 + r() * 0.18 : roll < fg + 0.42 ? r() * 0.33 : 0.33 + r() * 0.47;
    this.z[i] = z;
    let size: number;
    let speed: number;
    let alpha: number;
    if (z < 0.33) {
      // 远景：很小、很慢、很淡
      size = (0.7 + r() * 0.9) * scale;
      speed = 14 + r() * 18;
      alpha = 0.15 + r() * 0.2;
      this.sprite[i] = 0;
    } else if (z < 0.82) {
      // 中景：主要的雪，左右漂得最明显
      size = (1.6 + r() * 2.2) * scale;
      speed = 32 + r() * 40;
      alpha = 0.42 + r() * 0.33;
      this.sprite[i] = r() < p.crystals ? 2 : 0;
    } else {
      // 近景：大、快、带一点模糊，偶尔从镜头前经过
      size = (5 + r() * 6) * scale;
      speed = 85 + r() * 80;
      alpha = 0.45 + r() * 0.3;
      this.sprite[i] = 3;
    }
    this.size[i] = size;
    this.speed[i] = speed * scale * p.speed * (this.reduced ? 0.3 : 1);
    this.opacity[i] = alpha;
    this.rot[i] = r() * Math.PI * 2;
    this.rotSpeed[i] = (r() - 0.5) * (this.sprite[i] === 2 ? 1.6 : 0.6);
    this.drift[i] = (6 + r() * 22) * (0.5 + z) * scale;
    this.freq[i] = 0.3 + r() * 0.9;
    this.windInf[i] = 0.4 + z * 0.9;
    this.seed[i] = r() * 1000;
    this.life[i] = 0;
    this.fading[i] = 0;
    // 出生位置：画面上方随机（风大时从迎风的一侧也会进来），第一次填满整个画面
    const margin = this.w * 0.15;
    this.x[i] = -margin + r() * (this.w + margin * 2);
    this.y[i] = anywhere ? r() * this.h : -size * 2 - r() * this.h * 0.08;
    this.alive[i] = 1;
  }

  /** 风：几条慢正弦叠加的微风 + 偶尔的阵风 */
  private stepWind(dt: number) {
    const p = this.profile!;
    const t = this.time;
    const breeze = p.wind * (0.6 + 0.4 * Math.sin(t * 0.13) + 0.25 * Math.sin(t * 0.31 + 1.7));
    if (!this.reduced && p.gust > 0) {
      if (this.gustLeft > 0) this.gustLeft -= dt;
      else {
        this.nextGust -= dt;
        if (this.nextGust <= 0) {
          this.gustDur = 0.5 + this.rng() * 1.5;
          this.gustLeft = this.gustDur;
          this.gustPower = p.gust * (0.6 + this.rng() * 0.6) * (this.rng() < 0.75 ? Math.sign(p.wind || 1) : -Math.sign(p.wind || 1));
          this.nextGust = p.gustEvery * (0.6 + this.rng() * 0.8);
        }
      }
    }
    // 阵风：起、停都是平滑的（正弦包络）
    const g = this.gustLeft > 0 ? Math.sin((1 - this.gustLeft / this.gustDur) * Math.PI) * this.gustPower : 0;
    this.windNow = (breeze + g) * Math.max(0, Math.min(2.5, this.envWind));
    return g;
  }

  get gusting() {
    return this.gustLeft > 0;
  }

  /** 帧率质量：低于目标一段时间就慢慢减少，恢复后再慢慢加回去（不跳变） */
  private stepQuality(frameDt: number) {
    if (frameDt <= 0 || frameDt > 0.5) return; // 后台回来的那一帧不算
    this.fpsEma += (1 / frameDt - this.fpsEma) * 0.06;
    if (this.fpsEma < this.targetFps) {
      this.lowFor += frameDt;
      this.highFor = 0;
      if (this.lowFor > 1) this.quality = Math.max(0.12, this.quality - 0.06 * frameDt * 4);
    } else if (this.fpsEma > this.targetFps + 4) {
      this.highFor += frameDt;
      this.lowFor = 0;
      if (this.highFor > 3) this.quality = Math.min(1, this.quality + 0.03 * frameDt * 4);
    }
  }

  get fps() {
    return this.fpsEma;
  }

  /** 推进一帧（dt 秒）。frameDt：真实的帧间隔（用来测帧率） */
  step(dt: number, frameDt = dt) {
    this.stepQuality(frameDt);
    const p = this.profile;
    if (!p) {
      // 关闭时：剩下的雪不再补充（落完为止）
      dt = Math.min(dt, 0.1);
    }
    dt = Math.min(dt, 0.1);
    this.time += dt;
    if (this.boost > 0) this.boost = Math.max(0, this.boost - dt / 4);
    const gust = p ? this.stepWind(dt) : 0;
    const wind = this.windNow;
    const target = this.target();
    let alive = 0;
    const w = this.w;
    const h = this.h;
    const margin = w * 0.2;
    for (let i = 0; i < this.capacity; i++) {
      if (!this.alive[i]) continue;
      const t = this.time * this.freq[i] + this.seed[i];
      // 垂直速度 + 正弦漂移 + 风（越近受风影响越大）+ 一点随机的摆动
      this.x[i] += (wind * this.windInf[i] + Math.sin(t) * this.drift[i] + Math.sin(t * 2.3 + 1.1) * this.drift[i] * 0.25) * dt;
      this.y[i] += this.speed[i] * (1 + this.boost * 0.25 + Math.abs(gust) * 0.004 * this.windInf[i]) * dt * (0.85 + 0.15 * Math.sin(t * 0.7));
      this.rot[i] += this.rotSpeed[i] * dt;
      this.life[i] += dt;
      if (this.fading[i] > 0) {
        this.fading[i] -= dt;
        if (this.fading[i] <= 0) this.alive[i] = 0;
        continue;
      }
      const out = this.y[i] > h + this.size[i] * 3 || this.x[i] < -margin || this.x[i] > w + margin;
      if (out) {
        // 回收：数量还没超过目标就从上方重新出生，否则让它消失（数量平滑减少）
        if (alive < target) {
          this.spawn(i);
          alive++;
        } else this.alive[i] = 0;
      } else alive++;
    }
    // 太多（帧率下降、换到雪少的画面、大奖加强结束）：多出来的那部分按指数慢慢淡出（每秒约一半），几秒内过渡完
    if (alive > target) {
      let cull = Math.ceil((alive - target) * Math.min(1, dt * 0.5));
      for (let k = 0; k < this.capacity && cull > 0; k++) {
        const i = (this.cullFrom + k) % this.capacity;
        if (!this.alive[i] || this.fading[i] > 0) continue;
        this.fading[i] = 0.8;
        cull--;
        alive--;
      }
      this.cullFrom = (this.cullFrom + 97) % this.capacity;
    }
    // 不够就从上方慢慢补（每秒最多补目标的 30%，不会一下子冒出一大片）
    if (alive < target && p) {
      this.spawnDebt += Math.max(8, target * 0.3) * dt;
      for (let i = 0; i < this.capacity && alive < target && this.spawnDebt >= 1; i++) {
        if (this.alive[i]) continue;
        this.spawn(i);
        alive++;
        this.spawnDebt -= 1;
      }
    } else this.spawnDebt = 0;
    return alive;
  }

  /** 某个位置的雪应该有多“可见”（牌桌中间、转轮窗口、底部操作栏附近淡出） */
  clearMask(px: number, py: number): number {
    const p = this.profile;
    if (!p || !p.clear.length) return 1;
    const nx = px / this.w;
    const ny = py / this.h;
    let m = 1;
    for (const c of p.clear) {
      const d = Math.hypot((nx - c.x) / c.rx, (ny - c.y) / c.ry);
      m *= smooth(0.75, 1.15, d);
      if (m <= 0.001) return 0;
    }
    return m;
  }

  stats(): SnowStats {
    return {
      capacity: this.capacity,
      target: this.target(),
      active: this.activeCount(),
      layers: 3,
      fps: Math.round(this.fpsEma),
      quality: Math.round(this.quality * 100) / 100,
      wind: Math.round(this.windNow * 10) / 10,
      gusting: this.gusting,
      boost: Math.round(this.boost * 100) / 100,
    };
  }
}
