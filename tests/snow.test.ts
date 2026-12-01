// 圣诞下雪系统（ChristmasSnowSystem）：粒子池、三层深度、自然运动、风与阵风、帧率质量、平滑过渡、
// 减少动态效果、避开牌桌 / 转轮、五台机器各自的雪、只有一个实例、出错退回、与牌局完全分开。
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { SnowSim, type SnowProfile } from '../src/season/snow/snowSim';
import { MACHINE_SNOW, SNOW_PROFILES } from '../src/season/snow/snowProfiles';
import { baseCount } from '../src/season/snow/snowSystem';
import { seededRandom } from '../src/core/utils/random';
import { SLOT_MACHINE_IDS } from '../src/core/slot/types';

const make = (p: SnowProfile = SNOW_PROFILES.home, o: { reduced?: boolean; fps?: number; cap?: number } = {}) => {
  const s = new SnowSim({ capacity: o.cap ?? 2600, rng: seededRandom(7), reducedMotion: o.reduced, targetFps: o.fps ?? 55 });
  s.resize(1920, 1080);
  s.maxCount = 2000;
  s.setProfile(p);
  return s;
};
const run = (s: SnowSim, seconds: number, fps = 60) => {
  for (let t = 0; t < seconds; t += 1 / fps) s.step(1 / fps, 1 / fps);
};

describe('粒子与运动', () => {
  it('SNOW-01 第一次出现时整个画面已经在下雪；每片雪都有自己的大小、速度、透明度、漂移、旋转与深度（不是一起往下掉）', () => {
    const s = make();
    const n = s.activeCount();
    expect(n).toBe(2000);
    const ids = [...Array(s.capacity).keys()].filter((i) => s.alive[i]);
    const uniq = (a: Float32Array) => new Set(ids.map((i) => a[i])).size;
    expect(uniq(s.speed)).toBeGreaterThan(1500);
    expect(uniq(s.size)).toBeGreaterThan(1000);
    expect(uniq(s.opacity)).toBeGreaterThan(1000);
    expect(uniq(s.drift)).toBeGreaterThan(1000);
    // 透明度从很淡到比较明显，没有一片是 1
    const op = ids.map((i) => s.opacity[i]);
    expect(Math.min(...op)).toBeLessThan(0.2);
    expect(Math.max(...op)).toBeLessThan(0.8);
    // 出生位置铺满整个画面
    const ys = ids.map((i) => s.y[i]);
    expect(Math.min(...ys)).toBeLessThan(100);
    expect(Math.max(...ys)).toBeGreaterThan(980);
  });

  it('SNOW-02 三层深度：远景小而慢而淡，中景是主体，近景大而快（只占很少一部分）', () => {
    const s = make();
    const ids = [...Array(s.capacity).keys()].filter((i) => s.alive[i]);
    const layer = (lo: number, hi: number) => ids.filter((i) => s.z[i] >= lo && s.z[i] < hi);
    const far = layer(0, 0.33);
    const mid = layer(0.33, 0.82);
    const near = layer(0.82, 1.01);
    for (const l of [far, mid, near]) expect(l.length).toBeGreaterThan(0);
    const avg = (l: number[], a: Float32Array) => l.reduce((x, i) => x + a[i], 0) / l.length;
    expect(avg(far, s.size)).toBeLessThan(avg(mid, s.size));
    expect(avg(mid, s.size)).toBeLessThan(avg(near, s.size));
    expect(avg(far, s.speed)).toBeLessThan(avg(mid, s.speed));
    expect(avg(mid, s.speed)).toBeLessThan(avg(near, s.speed));
    expect(avg(far, s.opacity)).toBeLessThan(avg(mid, s.opacity));
    expect(near.length / ids.length).toBeLessThan(0.1);
    expect(mid.length).toBeGreaterThan(far.length * 0.8);
  });

  it('SNOW-03 自然的运动：一直往下落、同时左右漂移、旋转；同一层的雪也不会同步', () => {
    const s = make();
    const i = [...Array(s.capacity).keys()].find((k) => s.alive[k] && s.y[k] < 300 && s.z[k] > 0.4 && s.z[k] < 0.8)!;
    const xs: number[] = [];
    const ys: number[] = [];
    const r0 = s.rot[i];
    for (let k = 0; k < 120; k++) {
      s.step(1 / 60, 1 / 60);
      xs.push(s.x[i]);
      ys.push(s.y[i]);
    }
    for (let k = 1; k < ys.length; k++) expect(ys[k]).toBeGreaterThan(ys[k - 1]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(1);
    expect(s.rot[i]).not.toBe(r0);
    // 两片雪的水平位移不同（每片有自己的种子）
    const j = [...Array(s.capacity).keys()].find((k) => k !== i && s.alive[k] && s.z[k] > 0.4 && s.z[k] < 0.8)!;
    const x0 = [s.x[i], s.x[j]];
    run(s, 1);
    expect(Math.abs(s.x[i] - x0[0] - (s.x[j] - x0[1]))).toBeGreaterThan(0.5);
  });

  it('SNOW-04 粒子池：落出画面的雪回收再用，长时间运行数量稳定，不分配新的粒子', () => {
    const s = make();
    const arrays = [s.x, s.y, s.z, s.speed];
    run(s, 120);
    expect(s.activeCount()).toBeGreaterThan(1900);
    expect(s.activeCount()).toBeLessThanOrEqual(2000);
    expect([s.x, s.y, s.z, s.speed]).toEqual(arrays);
    expect(s.capacity).toBe(2600);
    // 所有雪都还在画面附近（没有跑丢的）
    for (let i = 0; i < s.capacity; i++) if (s.alive[i]) expect(s.y[i]).toBeLessThan(1080 + 60);
  });
});

describe('风', () => {
  it('SNOW-05 平时是微风；偶尔有阵风（0.5–2 秒，之后恢复）；阵风不会太频繁', () => {
    const s = make(SNOW_PROFILES.home);
    let gusts = 0;
    let gustTime = 0;
    let was = false;
    let longest = 0;
    let cur = 0;
    const dt = 1 / 30;
    for (let t = 0; t < 300; t += dt) {
      s.step(dt, dt);
      if (s.gusting) {
        gustTime += dt;
        cur += dt;
        longest = Math.max(longest, cur);
      } else cur = 0;
      if (s.gusting && !was) gusts++;
      was = s.gusting;
    }
    expect(gusts).toBeGreaterThanOrEqual(5);
    expect(gusts).toBeLessThanOrEqual(25);
    expect(longest).toBeLessThanOrEqual(2.1);
    expect(gustTime / 300).toBeLessThan(0.15);
  });

  it('SNOW-06 减少动态效果：雪更少、更慢、没有阵风、没有近景，但主题保留（仍然在下雪）', () => {
    const s = make(SNOW_PROFILES.home, { reduced: true });
    expect(s.activeCount()).toBe(500);
    const ids = [...Array(s.capacity).keys()].filter((i) => s.alive[i]);
    expect(ids.every((i) => s.z[i] < 0.82)).toBe(true);
    const normal = make();
    const avg = (x: SnowSim) => {
      const k = [...Array(x.capacity).keys()].filter((i) => x.alive[i]);
      return k.reduce((a, i) => a + x.speed[i], 0) / k.length;
    };
    expect(avg(s)).toBeLessThan(avg(normal) * 0.5);
    let gust = false;
    for (let t = 0; t < 200; t += 1 / 30) {
      s.step(1 / 30, 1 / 30);
      gust ||= s.gusting;
    }
    expect(gust).toBe(false);
  });
});

describe('画质与过渡', () => {
  it('SNOW-07 帧率低于目标：慢慢减少雪；恢复后再慢慢加回去（不会从 2000 一下跳到 100）', () => {
    const s = make();
    const counts: number[] = [];
    // 30 FPS 持续 8 秒
    for (let k = 0; k < 240; k++) {
      s.step(1 / 30, 1 / 30);
      counts.push(s.activeCount());
    }
    expect(s.quality).toBeLessThan(0.6);
    expect(s.activeCount()).toBeLessThan(1500);
    for (let k = 1; k < counts.length; k++) expect(counts[k - 1] - counts[k]).toBeLessThan(120);
    const low = s.quality;
    // 恢复到 60 FPS
    for (let k = 0; k < 60 * 12; k++) s.step(1 / 60, 1 / 60);
    expect(s.quality).toBeGreaterThan(low + 0.2);
  });

  it('SNOW-08 换画面不重置：已经在下的雪继续下，数量平滑地过渡到新画面的密度', () => {
    const s = make(SNOW_PROFILES.home);
    run(s, 1);
    const before = s.activeCount();
    s.setProfile(SNOW_PROFILES.texas);
    expect(s.activeCount()).toBe(before);
    const seq: number[] = [];
    for (let k = 0; k < 60 * 30; k++) {
      s.step(1 / 60, 1 / 60);
      if (k % 30 === 0) seq.push(s.activeCount());
    }
    // 平滑：每半秒最多少三成左右，不会一下子从满屏变成几片
    for (let k = 1; k < seq.length; k++) expect(seq[k - 1] - seq[k]).toBeLessThan(seq[k - 1] * 0.3 + 5);
    expect(s.activeCount()).toBeLessThanOrEqual(s.target());
    expect(s.target()).toBe(Math.round(2000 * SNOW_PROFILES.texas.density));
    // 关闭：不再补充，落完为止
    s.setProfile(null);
    run(s, 40);
    expect(s.activeCount()).toBe(0);
  });

  it('SNOW-09 大奖时雪大一点（只是画面），几秒后恢复', () => {
    const s = make(MACHINE_SNOW['royal-lion']);
    const base = s.target();
    s.boost = 1;
    expect(s.target()).toBeGreaterThan(base * 1.4);
    run(s, 5);
    expect(s.boost).toBe(0);
    expect(s.target()).toBe(base);
  });

  it('SNOW-10 设备上限：电脑高画质约 2000 粒，手机几百粒，低画质更少', () => {
    expect(baseCount('high', false, 1920, 1080)).toBeGreaterThanOrEqual(1200);
    expect(baseCount('ultra', false, 2560, 1440)).toBeLessThanOrEqual(3000);
    expect(baseCount('medium', false, 1920, 1080)).toBeGreaterThanOrEqual(600);
    expect(baseCount('high', true, 390, 844)).toBeGreaterThanOrEqual(300);
    expect(baseCount('high', true, 390, 844)).toBeLessThanOrEqual(700);
    expect(baseCount('low', true, 360, 800)).toBeLessThanOrEqual(300);
  });
});

describe('画面与机器', () => {
  it('SNOW-11 牌桌与老虎机：雪绕开中间的牌桌 / 转轮窗口与底部操作栏；首页不绕', () => {
    const t = make(SNOW_PROFILES.texas);
    expect(t.clearMask(960, 560)).toBe(0);
    expect(t.clearMask(960, 1060)).toBe(0);
    expect(t.clearMask(60, 120)).toBeGreaterThan(0.9);
    const slot = make(MACHINE_SNOW['dark-moon']);
    expect(slot.clearMask(960, 430)).toBe(0);
    expect(make(SNOW_PROFILES.home).clearMask(960, 540)).toBe(1);
  });

  it('SNOW-12 五台机器各有自己的雪（同一个系统、不同参数）；暗月有雾与月光；猛虎最快、熊猫最慢', () => {
    const ids = SLOT_MACHINE_IDS;
    expect(new Set(ids.map((id) => JSON.stringify(MACHINE_SNOW[id]))).size).toBe(5);
    expect(MACHINE_SNOW['dark-moon'].fog).toBeGreaterThan(0);
    expect(MACHINE_SNOW['dark-moon'].moon).toBeTruthy();
    const speed = (id: (typeof ids)[number]) => MACHINE_SNOW[id].speed;
    expect(Math.max(...ids.map(speed))).toBe(speed('tiger-rush'));
    expect(Math.min(...ids.map(speed))).toBeLessThanOrEqual(speed('panda-bamboo'));
    for (const id of ids) expect(MACHINE_SNOW[id].clear.length).toBeGreaterThan(0);
  });
});

describe('生命周期与安全', () => {
  it('SNOW-13 整个应用只挂一个雪系统：画布只在 App 里挂一次；系统是模块里唯一的实例', () => {
    const root = path.resolve(__dirname, '..');
    const app = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
    expect(app.match(/<SnowLayer \/>/g)?.length).toBe(1);
    const all = execGrep(root, 'new ChristmasSnowSystem(');
    expect(all).toEqual(['src/season/snow/snowSystem.ts']);
    const sys = fs.readFileSync(path.join(root, 'src/season/snow/snowSystem.ts'), 'utf8');
    // 出错时关闭雪、退回 CSS 雪（绝不抛到界面）；离开时取消动画帧、移除监听
    expect(sys).toMatch(/catch \(err\) \{\s*this\.fail\(err\)/);
    expect(sys).toMatch(/cancelAnimationFrame/);
    expect(sys).toMatch(/removeEventListener\('resize'/);
  });

  it('SNOW-14 雪不读取、也不影响任何牌局代码；牌局代码也不读取雪', () => {
    const root = path.resolve(__dirname, '..');
    for (const f of ['src/season/snow/snowSim.ts', 'src/season/snow/snowSystem.ts', 'src/season/snow/snowProfiles.ts']) {
      const src = fs.readFileSync(path.join(root, f), 'utf8');
      expect(src, f).not.toMatch(/from '\.\.\/\.\.\/core\/(slot\/engine|table|blackjack|baccarat|cards)|cryptoRandom|controller/);
    }
    for (const f of ['src/core/slot/engine.ts', 'src/core/table/engine.ts', 'src/core/blackjack/engine.ts', 'src/core/baccarat/engine.ts', 'server/rooms.ts']) {
      expect(fs.readFileSync(path.join(root, f), 'utf8'), f).not.toMatch(/snow/i);
    }
  });
});

function execGrep(root: string, needle: string): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(e.name) && fs.readFileSync(p, 'utf8').includes(needle)) out.push(path.relative(root, p));
    }
  };
  walk(path.join(root, 'src'));
  return out;
}
