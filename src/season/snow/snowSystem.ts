// ChristmasSnowSystem：整个网页只有一个实例（这个模块里的 snowSystem）。
//   SnowController / SnowLifecycleManager：一张画布、一个 requestAnimationFrame 循环；换页面只换“雪的参数”，
//     不重建、不重置（已经在下的雪继续下）；离开时取消动画帧、移除监听；没有雪要画时整个循环停下（不占 CPU）。
//   SnowPerformanceManager / SnowQualityController：见 snowSim（按真实帧率平滑地增减粒子）；画布像素比封顶。
//   出错：记录警告、关闭雪、退回到很轻的 CSS 雪，游戏照常（绝不会因为雪而白屏）。
// 画布在 3D 画面之上、所有界面之下（pointer-events: none），不挡任何点击，也不会盖住按钮。
// 每个玩家的设备自己模拟雪，服务器不同步任何雪花（只有“现在是不是圣诞季”）。
import { create } from 'zustand';
import { SnowSim, type SnowProfile, type SnowStats } from './snowSim';
import { prefersReducedMotion } from '../../utils/reducedMotion';

export const useSnowStatus = create<{ failed: boolean; running: boolean }>()(() => ({ failed: false, running: false }));

type Sprites = HTMLCanvasElement[];

function makeCanvas(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

/** 预先画好的雪：柔光点（冷 / 暖）、六瓣冰晶、近景的大片模糊雪、一团雾。按颜色倾向缓存 */
function buildSprites(tint: [number, number, number]): Sprites {
  const [r, g, b] = tint;
  const soft = (warm: boolean, blur: number) => {
    const c = makeCanvas(64);
    const x = c.getContext('2d')!;
    const grd = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    const col = warm ? `255,232,196` : `${r},${g},${b}`;
    grd.addColorStop(0, `rgba(${col},1)`);
    grd.addColorStop(0.35 - blur * 0.15, `rgba(${col},0.85)`);
    grd.addColorStop(1, `rgba(${col},0)`);
    x.fillStyle = grd;
    x.fillRect(0, 0, 64, 64);
    return c;
  };
  const crystal = () => {
    const c = makeCanvas(64);
    const x = c.getContext('2d')!;
    x.strokeStyle = `rgba(${r},${g},${b},0.95)`;
    x.lineWidth = 3;
    x.lineCap = 'round';
    x.translate(32, 32);
    for (let i = 0; i < 6; i++) {
      x.rotate(Math.PI / 3);
      x.beginPath();
      x.moveTo(0, 0);
      x.lineTo(0, -26);
      x.moveTo(0, -13);
      x.lineTo(-7, -19);
      x.moveTo(0, -13);
      x.lineTo(7, -19);
      x.stroke();
    }
    x.fillStyle = `rgba(${r},${g},${b},1)`;
    x.beginPath();
    x.arc(0, 0, 3.5, 0, Math.PI * 2);
    x.fill();
    return c;
  };
  const fog = () => {
    const c = makeCanvas(128);
    const x = c.getContext('2d')!;
    const grd = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(170,178,205,0.55)');
    grd.addColorStop(1, 'rgba(170,178,205,0)');
    x.fillStyle = grd;
    x.fillRect(0, 0, 128, 128);
    return c;
  };
  return [soft(false, 0), soft(true, 0), crystal(), soft(false, 1), fog()];
}

const isMobile = () => typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600);

/** 设备与画质决定的上限：电脑高画质约 2000 粒，手机几百粒（再按屏幕面积与帧率调整） */
export function baseCount(quality: 'low' | 'medium' | 'high' | 'ultra', mobile: boolean, w: number, h: number): number {
  const desk = { low: 700, medium: 1100, high: 1800, ultra: 2400 }[quality];
  const phone = { low: 140, medium: 300, high: 520, ultra: 600 }[quality];
  const area = Math.max(0.6, Math.min(1.25, (w * h) / (1920 * 1080)));
  return Math.round((mobile ? phone : desk) * (mobile ? Math.max(0.7, area * 2.2) : area));
}

class ChristmasSnowSystem {
  sim: SnowSim | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private raf: number | null = null;
  private last = 0;
  private dpr = 1;
  private sprites: Sprites | null = null;
  private spriteKey = '';
  private quality: 'low' | 'medium' | 'high' | 'ultra' = 'high';
  private mq: MediaQueryList | null = null;
  /** 调试面板的开关（只在本机） */
  forceOff = false;
  /** 已经挂上画布的次数（测试 / 调试：同一时间只能有一个） */
  attachments = 0;

  attach(canvas: HTMLCanvasElement) {
    if (this.canvas === canvas) return;
    if (this.canvas) this.detach();
    try {
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('2D canvas unavailable');
      this.canvas = canvas;
      this.ctx = ctx;
      this.attachments++;
      const mobile = isMobile();
      this.sim ??= new SnowSim({ capacity: mobile ? 700 : 2600, reducedMotion: prefersReducedMotion(), targetFps: mobile ? 45 : 55 });
      this.mq = window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null;
      this.mq?.addEventListener?.('change', this.onMotion);
      window.addEventListener('resize', this.onResize);
      this.onResize();
      this.kick();
    } catch (err) {
      this.fail(err);
    }
  }

  detach() {
    this.stop();
    window.removeEventListener('resize', this.onResize);
    this.mq?.removeEventListener?.('change', this.onMotion);
    this.mq = null;
    if (this.ctx && this.canvas) this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.canvas = null;
    this.ctx = null;
    if (this.attachments > 0) this.attachments--;
  }

  setQuality(q: 'low' | 'medium' | 'high' | 'ultra') {
    if (q === this.quality) return;
    this.quality = q;
    this.onResize();
  }

  /** 换画面（或关闭）：雪不重置，只是平滑地过渡到新的参数 */
  setProfile(p: SnowProfile | null) {
    if (!this.sim) return;
    const prev = this.sim.profile;
    if (prev?.id === p?.id && prev?.z === p?.z) return;
    this.sim.setProfile(this.forceOff ? null : p);
    if (this.canvas && p) this.canvas.style.zIndex = String(p.z);
    if (p) this.ensureSprites(p.tint);
    this.kick();
  }

  /** 环境系统给的雪量与风（倍率，1 = 原来的量）；同时调整窗外 3D 雪的密度感 */
  setEnvironment(snow: number, wind: number) {
    if (!this.sim) return;
    this.sim.envSnow = snow;
    this.sim.envWind = wind;
  }

  /** 大奖等时刻让雪大一点（只是画面，自动恢复） */
  boost(level: number) {
    if (this.sim) this.sim.boost = Math.max(this.sim.boost, Math.min(1, level));
  }

  stats(): (SnowStats & { running: boolean; failed: boolean; reducedMotion: boolean; mobile: boolean; profile: string | null }) | null {
    if (!this.sim) return null;
    return { ...this.sim.stats(), running: this.raf !== null, failed: useSnowStatus.getState().failed, reducedMotion: prefersReducedMotion(), mobile: isMobile(), profile: this.sim.profile?.id ?? null };
  }

  setForceOff(off: boolean, current: SnowProfile | null) {
    this.forceOff = off;
    if (this.sim) this.sim.profile = null;
    this.setProfile(current);
  }

  private ensureSprites(tint: [number, number, number]) {
    const key = tint.join(',');
    if (this.sprites && key === this.spriteKey) return;
    this.sprites = buildSprites(tint);
    this.spriteKey = key;
  }

  private onMotion = () => this.sim?.setReducedMotion(prefersReducedMotion());

  private onResize = () => {
    const c = this.canvas;
    if (!c || !this.sim) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    // 画布像素比封顶：雪是柔和的点，不需要 3 倍像素（手机省电）
    this.dpr = Math.min(window.devicePixelRatio || 1, isMobile() ? 1.25 : 1.5);
    c.width = Math.round(w * this.dpr);
    c.height = Math.round(h * this.dpr);
    c.style.width = `${w}px`;
    c.style.height = `${h}px`;
    this.sim.resize(w, h);
    this.sim.maxCount = baseCount(this.quality, isMobile(), w, h);
  };

  /** 需要时启动循环（已经在跑就什么都不做：永远只有一个动画帧循环） */
  private kick() {
    if (this.raf !== null || !this.canvas || useSnowStatus.getState().failed) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
    useSnowStatus.setState({ running: true });
  }

  private stop() {
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    this.raf = null;
    if (useSnowStatus.getState().running) useSnowStatus.setState({ running: false });
  }

  private fail(err: unknown) {
    console.warn('[圣诞雪] 雪的动画出错，已关闭（游戏不受影响），改用简化的雪', err);
    this.stop();
    try {
      if (this.ctx && this.canvas) this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    } catch {
      /* 忽略 */
    }
    useSnowStatus.setState({ failed: true, running: false });
  }

  private frame = (now: number) => {
    this.raf = null;
    try {
      const sim = this.sim!;
      const ctx = this.ctx!;
      const frameDt = (now - this.last) / 1000;
      this.last = now;
      const alive = sim.step(frameDt, frameDt);
      this.draw(ctx, sim);
      // 没有雪了（关闭或换到不下雪的画面，而且最后一片也落完了）：停止循环，不再占用 CPU
      if (!sim.profile && alive === 0) {
        ctx.clearRect(0, 0, this.canvas!.width, this.canvas!.height);
        useSnowStatus.setState({ running: false });
        return;
      }
      this.raf = requestAnimationFrame(this.frame);
    } catch (err) {
      this.fail(err);
    }
  };

  private draw(ctx: CanvasRenderingContext2D, sim: SnowSim) {
    const sp = this.sprites;
    const c = this.canvas!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    if (!sp) return;
    const d = this.dpr;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    const p = sim.profile;
    // 雾（暗月）：几团很淡的大雾在下半部分缓慢飘过
    if (p?.fog) {
      for (let k = 0; k < p.fog; k++) {
        const t = sim.time * (0.012 + k * 0.004) + k * 1.7;
        const fx = (((Math.sin(t) * 0.5 + 0.5) * 1.4 - 0.2) * sim.w) | 0;
        const fy = sim.h * (0.55 + 0.35 * ((k * 0.37) % 1));
        const fr = sim.h * (0.35 + 0.1 * Math.sin(t * 1.3));
        ctx.globalAlpha = 0.07 + 0.03 * Math.sin(t * 2.1);
        ctx.drawImage(sp[4], fx - fr, fy - fr, fr * 2, fr * 2);
      }
    }
    const warm = p?.warm ?? [];
    const moon = p?.moon;
    const W = sim.w;
    const H = sim.h;
    for (let i = 0; i < sim.capacity; i++) {
      if (!sim.alive[i]) continue;
      const x = sim.x[i];
      const y = sim.y[i];
      let a = sim.opacity[i] * sim.clearMask(x, y);
      // 刚出生的雪淡入（不会凭空“冒”出来）
      if (sim.life[i] < 0.6) a *= sim.life[i] / 0.6;
      // 多出来的雪：0.8 秒内淡出
      if (sim.fading[i] > 0) a *= sim.fading[i] / 0.8;
      if (a < 0.01) continue;
      let spr = sim.sprite[i];
      // 圣诞灯附近：略暖、略亮
      for (const z of warm) {
        const dd = Math.hypot(x / W - z.x, y / H - z.y);
        if (dd < z.r) {
          a *= 1 + 0.35 * (1 - dd / z.r);
          if (spr === 0) spr = 1;
        }
      }
      // 月光：经过的雪有一点银色高光
      if (moon) {
        const dd = Math.hypot(x / W - moon.x, y / H - moon.y);
        if (dd < moon.r) a *= 1 + 0.6 * (1 - dd / moon.r);
      }
      ctx.globalAlpha = Math.min(1, a);
      const s = sim.size[i];
      if (spr === 2) {
        const r = sim.rot[i];
        const cs = Math.cos(r) * d;
        const sn = Math.sin(r) * d;
        ctx.setTransform(cs, sn, -sn, cs, x * d, y * d);
        ctx.drawImage(sp[2], -s * 1.6, -s * 1.6, s * 3.2, s * 3.2);
        ctx.setTransform(d, 0, 0, d, 0, 0);
      } else {
        const k = spr === 3 ? 2.2 : 1.8;
        ctx.drawImage(sp[spr], x - s * k, y - s * k, s * k * 2, s * k * 2);
      }
    }
    ctx.globalAlpha = 1;
  }
}

/** 全局唯一的雪系统 */
export const snowSystem = new ChristmasSnowSystem();
if (import.meta.env?.DEV && typeof window !== 'undefined') (window as unknown as { __snow: ChristmasSnowSystem }).__snow = snowSystem;
