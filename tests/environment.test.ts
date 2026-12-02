// 圣诞动态环境（ChristmasEnvironmentSystem）：档案选择、环境状态、平滑过渡、天色慢循环、大奖 / 胜利 / 失败、
// 简化特效、调试开关、暗月、灯光预算、与雪的连接、自己的时钟、只有一个实例、与牌局完全分开。
import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_PARAMS, ENV_PROFILES, EnvironmentController, LIGHT_BUDGET, envQuality, selectProfile, type EnvInput, type EnvParams } from '../src/season/environment/environment';
import { SnowSim } from '../src/season/snow/snowSim';
import { SNOW_PROFILES } from '../src/season/snow/snowProfiles';
import { seededRandom } from '../src/core/utils/random';
import { SLOT_MACHINE_IDS } from '../src/core/slot/types';

const input = (o: Partial<EnvInput> = {}): EnvInput => ({ season: true, loading: false, screen: 'home', kind: null, machine: null, defeat: 'none', ...o });
const settle = (c: EnvironmentController, seconds: number, fps = 60) => {
  for (let t = 0; t < seconds; t += 1 / fps) c.update(1 / fps);
  return c.now;
};
const KEYS = Object.keys(DEFAULT_PARAMS) as (keyof EnvParams)[];

describe('档案与状态', () => {
  it('ENV-01 按画面选环境：首页 = 圣诞夜、牌桌 = 雪夜（每种模式自己的档案）、暗月 = 黑暗圣诞、加载 = 冬日黄昏、不是圣诞季 = 默认', () => {
    expect(selectProfile(input())).toBe('home');
    expect(ENV_PROFILES.home.state).toBe('CHRISTMAS_NIGHT');
    expect(selectProfile(input({ loading: true }))).toBe('loading');
    expect(ENV_PROFILES.loading.state).toBe('WINTER_DUSK');
    expect(selectProfile(input({ screen: 'quick' }))).toBe('menu');
    expect(selectProfile(input({ screen: 'slots' }))).toBe('slotHub');
    expect(selectProfile(input({ screen: 'game', kind: 'texas' }))).toBe('texas');
    expect(selectProfile(input({ screen: 'game', kind: 'bj' }))).toBe('blackjack');
    expect(selectProfile(input({ screen: 'game', kind: 'bac' }))).toBe('baccarat');
    for (const id of SLOT_MACHINE_IDS) expect(selectProfile(input({ screen: 'game', kind: 'slot', machine: id }))).toBe(id);
    expect(ENV_PROFILES['dark-moon'].state).toBe('DARK_CHRISTMAS');
    for (const k of ['texas', 'blackjack', 'baccarat', 'slotHub'] as const) expect(ENV_PROFILES[k].state).toBe('SNOWY_NIGHT');
    expect(selectProfile(input({ season: false, screen: 'game', kind: 'slot', machine: 'dark-moon' }))).toBe('default');
    // 每个档案有自己的名字（奢华圣诞扑克夜、圣诞 21 点酒廊……）
    const names = Object.values(ENV_PROFILES).map((p) => p.name);
    expect(new Set(['texas', 'blackjack', 'baccarat', 'slotHub', ...SLOT_MACHINE_IDS].map((k) => ENV_PROFILES[k as keyof typeof ENV_PROFILES].name)).size).toBe(9);
    expect(names.length).toBeGreaterThan(10);
  });

  it('ENV-02 平时（不是圣诞季）所有倍率都是“不改变原来的样子”', () => {
    const c = new EnvironmentController();
    const n = settle(c, 5);
    expect(c.state).toBe('DEFAULT');
    expect([n.fireplace, n.lights, n.ambient, n.wind].map((x) => Math.round(x * 1000) / 1000)).toEqual([1, 1, 1, 1]);
    expect([n.fog, n.snow, n.moon, n.darkTree, n.celebrate].every((x) => x < 1e-6)).toBe(true);
  });

  it('ENV-03 换画面时所有数值平滑过渡（不会跳）：首页 → 暗月，每帧的变化都很小，几秒后到位', () => {
    const c = new EnvironmentController();
    c.setProfile('home');
    settle(c, 8);
    c.setProfile('dark-moon');
    let maxStep = 0;
    let prev = { ...c.now };
    for (let k = 0; k < 60 * 6; k++) {
      c.update(1 / 60);
      for (const key of KEYS) maxStep = Math.max(maxStep, Math.abs(c.now[key] - prev[key]));
      prev = { ...c.now };
    }
    expect(maxStep).toBeLessThan(0.03);
    expect(c.now.darkTree).toBeGreaterThan(0.98);
    expect(c.state).toBe('DARK_CHRISTMAS');
  });

  it('ENV-04 环境有自己的时钟：天色在一个很小的范围里极慢地变化（十分钟一圈），与电脑现在几点无关', () => {
    const run = () => {
      const c = new EnvironmentController();
      c.setProfile('home');
      const skies: number[] = [];
      for (let k = 0; k < 20 * 60 * 10; k++) {
        c.update(0.1);
        if (k % 50 === 0) skies.push(c.now.sky);
      }
      return skies;
    };
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-24T03:00:00Z'));
    const a = run();
    vi.setSystemTime(new Date('2026-12-24T15:00:00Z'));
    const b = run();
    vi.useRealTimers();
    expect(b).toEqual(a);
    const base = ENV_PROFILES.home.params.sky;
    expect(Math.max(...a) - base).toBeLessThan(0.14);
    expect(base - Math.min(...a)).toBeLessThan(0.14);
    for (let i = 1; i < a.length; i++) expect(Math.abs(a[i] - a[i - 1])).toBeLessThan(0.01);
  });
});

describe('事件', () => {
  it('ENV-05 大奖：灯更亮、壁炉更暖、雪更大、所有灯同步庆祝；几秒后平滑回到原来的夜', () => {
    const c = new EnvironmentController();
    c.setProfile('royal-lion');
    const base = { ...settle(c, 8) };
    c.triggerBigWin(1);
    settle(c, 0.8);
    expect(c.state).toBe('BIG_WIN');
    expect(c.now.lights).toBeGreaterThan(base.lights * 1.35);
    expect(c.now.celebrate).toBeGreaterThan(0.5);
    expect(c.now.snow).toBeGreaterThan(base.snow + 0.15);
    expect(c.now.fireplace).toBeGreaterThan(base.fireplace);
    settle(c, 12);
    expect(c.state).toBe('SNOWY_NIGHT');
    expect(Math.abs(c.now.lights - base.lights)).toBeLessThan(0.02);
    expect(c.now.celebrate).toBeLessThan(0.02);
  });

  it('ENV-06 失败：圣诞还在（雪、月亮、树），灯暗下来、壁炉没那么暖、雾多一点；失败演出时是电影化状态；结束后恢复', () => {
    const c = new EnvironmentController();
    c.setProfile('texas');
    const base = { ...settle(c, 8) };
    c.defeat = 'result';
    settle(c, 4);
    expect(c.state).toBe('DEFEAT');
    expect(c.now.lights).toBeLessThan(base.lights * 0.65);
    expect(c.now.fireplace).toBeLessThan(base.fireplace * 0.7);
    expect(c.now.fog).toBeGreaterThan(base.fog + 0.1);
    expect(c.now.snow).toBeGreaterThan(0.2);
    expect(c.now.moon).toBeGreaterThan(0.4);
    expect(c.now.darkTree).toBe(0);
    c.defeat = 'cinematic';
    expect(c.state).toBe('CINEMATIC');
    c.defeat = 'none';
    settle(c, 8);
    expect(Math.abs(c.now.lights - base.lights)).toBeLessThan(0.02);
  });

  it('ENV-07 简化特效：没有雾、不同步闪光、雪更少；调试开关可以单独关掉每一项', () => {
    const c = new EnvironmentController();
    c.setProfile('dark-moon');
    c.calm = true;
    c.triggerBigWin(1);
    settle(c, 2);
    expect(c.now.fog).toBeLessThan(0.02);
    expect(c.now.celebrate).toBeLessThan(0.02);
    // 系统“减少动态效果”：没有同步闪光，但雾、雪、灯都还在（雾不是动态效果）
    const r = new EnvironmentController();
    r.setProfile('dark-moon');
    r.reducedMotion = true;
    r.triggerBigWin(1);
    settle(r, 3);
    expect(r.now.celebrate).toBeLessThan(0.02);
    expect(r.now.fog).toBeGreaterThan(0.3);
    expect(r.now.snow).toBeGreaterThan(0.4);
    const d = new EnvironmentController();
    d.setProfile('home');
    d.toggles = { env: true, snow: false, fog: false, fireplace: false, lights: false, moon: false };
    settle(d, 6);
    expect([d.now.snow, d.now.fog, d.now.fireplace, d.now.lights, d.now.moon].every((x) => x < 0.02)).toBe(true);
    d.toggles = { ...d.toggles, env: false };
    settle(d, 6);
    expect(d.state).toBe('DEFAULT');
  });

  it('ENV-08 暗月：黑色的树、最多的雾、最亮的月、较少的雪、更暗的室内', () => {
    const dm = ENV_PROFILES['dark-moon'].params;
    expect(dm.darkTree).toBe(1);
    expect(dm.snow).toBeCloseTo(0.45);
    for (const [k, p] of Object.entries(ENV_PROFILES)) {
      if (k === 'dark-moon' || k === 'default') continue;
      expect(p.params.darkTree, k).toBe(0);
      expect(dm.fog, k).toBeGreaterThan(p.params.fog);
      expect(dm.moon, k).toBeGreaterThanOrEqual(p.params.moon);
      expect(dm.ambient, k).toBeLessThan(p.params.ambient);
    }
  });
});

describe('画质、灯光预算与雪', () => {
  it('ENV-09 灯光预算：画质越高，额外的灯（壁炉 → 圣诞树 → 月光）与粒子越多；手机最多“中”', () => {
    const order = ['low', 'medium', 'high', 'ultra'] as const;
    const lights = (q: (typeof order)[number]) => [LIGHT_BUDGET[q].fireplace, LIGHT_BUDGET[q].tree, LIGHT_BUDGET[q].moon].filter(Boolean).length;
    for (let i = 1; i < order.length; i++) {
      expect(lights(order[i])).toBeGreaterThanOrEqual(lights(order[i - 1]));
      expect(LIGHT_BUDGET[order[i]].embers).toBeGreaterThanOrEqual(LIGHT_BUDGET[order[i - 1]].embers);
    }
    expect(lights('low')).toBe(0);
    expect(envQuality('ultra', true)).toBe('medium');
    expect(envQuality('low', true)).toBe('low');
    expect(envQuality('ultra', false)).toBe('ultra');
  });

  it('ENV-10 环境只给雪“强度与风”：雪量随环境变化，粒子、物理与画质仍由雪系统负责', () => {
    const s = new SnowSim({ capacity: 2600, rng: seededRandom(5) });
    s.resize(1920, 1080);
    s.maxCount = 1000;
    s.setProfile(SNOW_PROFILES.home);
    const base = s.target();
    s.envSnow = 0.45 / 0.6;
    expect(s.target()).toBe(Math.round(base * 0.75));
    s.envSnow = 1 / 0.6;
    expect(s.target()).toBeGreaterThan(base * 1.6);
    // 粒子池的容量仍然是上限（环境不能让雪超过雪系统的预算）
    s.envSnow = 10;
    expect(s.target()).toBeLessThanOrEqual(Math.round(base * 1.8));
    s.envSnow = 0;
    expect(s.target()).toBe(0);
    s.envSnow = 1;
    s.envWind = 0;
    for (let k = 0; k < 120; k++) s.step(1 / 60, 1 / 60);
    expect(s.windNow).toBe(0);
  });
});

describe('生命周期与安全', () => {
  it('ENV-11 只有一个环境控制器，驱动只挂在共用的俱乐部房间里（换场景时数值继续平滑过渡，不会叠加多个系统）', () => {
    const root = path.resolve(__dirname, '..');
    const grep = (needle: string) => {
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
    };
    expect(grep('new EnvironmentController(')).toEqual(['src/season/environment/environment.ts']);
    expect(grep('<EnvironmentDriver />')).toEqual(['src/three/environment/ClubEnvironment.tsx']);
  });

  it('ENV-12 环境不读取、也不影响任何牌局代码；牌局代码也不读取环境', () => {
    const root = path.resolve(__dirname, '..');
    const env = fs.readFileSync(path.join(root, 'src/season/environment/environment.ts'), 'utf8');
    expect(env).not.toMatch(/import /);
    for (const f of ['src/core/slot/engine.ts', 'src/core/table/engine.ts', 'src/core/blackjack/engine.ts', 'src/core/baccarat/engine.ts', 'src/core/utils/random.ts', 'server/rooms.ts', 'server/account/accounts.ts']) {
      expect(fs.readFileSync(path.join(root, f), 'utf8'), f).not.toMatch(/environment\/environment|ChristmasEnvironment/);
    }
  });
});
