// 圣诞动物动画层（叠加在现有程序化动画上）：状态由真实游戏事件决定、优先级与打断、每种动物的待机特色、
// 问候与冷却、看圣诞树 / 壁炉 / 雪窗、大奖只来自真实结果、失败演出期间不碰身体、配饰弹簧与铃铛闸门、画质与名额、
// 登记 / 注销不泄漏、圣诞表情登记表与收藏 / 协议 / 服务器白名单一致、与牌局完全分开。
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  BellGate,
  BELL_COOLDOWN_MS,
  BELL_GLOBAL_GAP_MS,
  BELL_MAX_CONCURRENCY,
  BELL_VELOCITY_THRESHOLD,
  ChristmasAnimalRig,
  GREETING_COOLDOWN_MS,
  GreetingCooldown,
  INTERACTION_COOLDOWN,
  Spring,
  XMAS_ANIMS,
  XMAS_PROFILES,
  XMAS_QUALITY,
  classifyAnim,
  styleFor,
  xmasAnimQuality,
  type XmasFrameInput,
} from '../src/animation/season/christmasAnimals';
import { christmasAnimals } from '../src/animation/season/christmasAnimalRuntime';
import { animatePose, basePose, EMOTE_ANIM, type Pose } from '../src/animation/animalAnimations';
import { ANIM_DURATION, useFx } from '../src/store/fxStore';
import { CHRISTMAS_EMOTE_LIST, XMAS_EMOTE_BY_EMOJI } from '../src/core/season/christmasEmotes';
import { CHRISTMAS_EMOTES, EMOTES } from '../src/core/protocol';
import { ITEM_BY_ID, migrateCollection } from '../src/core/season/collection';
import type { Species } from '../src/core/player/profile';

const pose = (time = 1, species: Species = 'cat'): Pose => basePose(time, 3, true, false, false, species);
const input = (over: Partial<XmasFrameInput> = {}): XmasFrameInput => ({
  now: 10,
  dt: 1 / 60,
  species: 'cat',
  envProfile: 'texas',
  anim: null,
  speaking: false,
  quality: XMAS_QUALITY.high,
  detailed: true,
  reduced: false,
  wind: 0,
  rand: () => 0.5,
  ...over,
});
/** 跑 n 帧（每帧 1/60 秒），返回最后一帧 */
function run(rig: ChristmasAnimalRig, from: number, frames: number, over: (t: number) => Partial<XmasFrameInput> = () => ({})) {
  let out = rig.apply(pose(from), input({ now: from, ...over(from) }));
  for (let i = 1; i < frames; i++) {
    const t = from + i / 60;
    out = rig.apply(pose(t), input({ now: t, ...over(t) }));
  }
  return out;
}
const BODY: (keyof Pose)[] = ['y', 'lean', 'turn', 'roll', 'headX', 'headY', 'headZ', 'armLX', 'armLZ', 'armRX', 'armRZ', 'mouth', 'eyeOpen', 'tail', 'squash', 'ear'];

describe('圣诞动物动画', () => {
  it('XAN-01 每种动物有自己的圣诞性格（狮子 / 狐狸 / 熊猫 / 老虎 / 兔子不同），暗月画面里统一变成黑暗圣诞', () => {
    const ids = (['lion', 'fox', 'panda', 'tiger', 'rabbit'] as Species[]).map((s) => styleFor(s, 'texas').id);
    expect(new Set(ids).size).toBe(5);
    expect(styleFor('lion', 'texas').greet).toBe('nod');
    expect(styleFor('fox', 'texas').ear.period).toBeLessThan(styleFor('lion', 'texas').ear.period); // 狐狸抖耳更快
    expect(styleFor('panda', 'texas').sleepyBlink).toBeGreaterThan(0); // 熊猫困困的眨眼
    expect(styleFor('tiger', 'texas').breath).toBeGreaterThan(styleFor('lion', 'texas').breath); // 老虎呼吸更有力
    expect(styleFor('rabbit', 'texas').ear.amp).toBe(1); // 兔子耳朵最忙
    for (const s of ['lion', 'fox', 'panda', 'tiger', 'rabbit'] as Species[]) expect(styleFor(s, 'dark-moon').id).toBe('dark');
    // 同一时刻不同动物的姿态不一样（不是同一套待机动画）
    const poses = (['lion', 'fox', 'panda', 'tiger'] as Species[]).map((s) => {
      const r = new ChristmasAnimalRig(s, 3);
      const p = pose(5.3, s);
      r.apply(p, input({ now: 5.3, species: s }));
      return JSON.stringify(BODY.map((k) => Number((p[k] as number).toFixed(4))));
    });
    expect(new Set(poses).size).toBe(4);
    expect(Object.keys(XMAS_PROFILES).length).toBeGreaterThanOrEqual(6);
  });

  it('XAN-02 状态由现有导演播放的动画（真实游戏事件）决定', () => {
    expect(classifyAnim('win')).toEqual({ state: 'CHRISTMAS_WIN', layer: 'REACTION' });
    expect(classifyAnim('lose').state).toBe('CHRISTMAS_LOSS');
    expect(classifyAnim('surprised').state).toBe('CHRISTMAS_SURPRISED');
    expect(classifyAnim('angry').state).toBe('CHRISTMAS_ANGRY');
    expect(classifyAnim('laugh').state).toBe('CHRISTMAS_LAUGH');
    expect(classifyAnim('realizeDeflate')).toEqual({ state: 'CHRISTMAS_DEFEAT', layer: 'DEFEAT' });
    expect(classifyAnim('collapseSlump').layer).toBe('DEFEAT');
    expect(classifyAnim('headlessTopple')).toEqual({ state: 'CINEMATIC', layer: 'CINEMATIC' });
    expect(classifyAnim('stackChips').layer).toBe('CINEMATIC');
    expect(classifyAnim('xmasVictory').layer).toBe('VICTORY');
    expect(classifyAnim('xmasDance')).toEqual({ state: 'CHRISTMAS_EMOTE', layer: 'EMOTE' });
    expect(classifyAnim('idle').state).toBe('IDLE');
    // 一只动物在一帧里只有一个状态
    const rig = new ChristmasAnimalRig('a', 1);
    const out = rig.apply(pose(), input({ anim: { name: 'win', age: 1, duration: ANIM_DURATION.win } }));
    expect(out.state).toBe('CHRISTMAS_WIN');
    expect(rig.state).toBe('CHRISTMAS_WIN');
  });

  it('XAN-03 问候：空闲时开始；更高优先级（牌局反应 / 说话）出现时淡出，不会叠在一起', () => {
    const rig = new ChristmasAnimalRig('g', 1);
    rig.scheduleGreeting(10, 0.5);
    expect(run(rig, 10, 20).state).toBe('IDLE'); // 还没到时间
    const o1 = run(rig, 10.6, 30, () => ({ cameraYaw: 0.4 }));
    expect(o1.state).toBe('CHRISTMAS_GREETING');
    expect(rig.action?.kind).toBe('greet');
    // 牌局里赢了：问候立刻被打断，状态变成赢
    const o2 = rig.apply(pose(11.2), input({ now: 11.2, anim: { name: 'win', age: 0.05, duration: ANIM_DURATION.win } }));
    expect(o2.state).toBe('CHRISTMAS_WIN');
    expect(rig.lastInterrupt).toMatchObject({ from: 'GREETING', to: 'REACTION' });
    run(rig, 11.25, 30, (t) => ({ anim: { name: 'win', age: t - 11.15, duration: ANIM_DURATION.win } }));
    expect(rig.action).toBeNull(); // 0.25 秒内淡出并结束
    // 正在打其他更重要的事时，问候时间到了也不开始
    const r2 = new ChristmasAnimalRig('g2', 1);
    r2.scheduleGreeting(0, 0);
    r2.apply(pose(), input({ now: 0.1, anim: { name: 'lose', age: 0.2, duration: ANIM_DURATION.lose } }));
    expect(r2.action).toBeNull();
    expect(r2.greetAt).toBeNull();
    // 说话时也不开始问候
    const r3 = new ChristmasAnimalRig('g3', 1);
    r3.scheduleGreeting(0, 0);
    r3.apply(pose(), input({ now: 0.1, speaking: true }));
    expect(r3.action).toBeNull();
    // 问候会看向镜头（偏航角限制在 ±0.75）
    const r4 = new ChristmasAnimalRig('g4', 1);
    r4.scheduleGreeting(0, 0);
    r4.apply(pose(), input({ now: 0, cameraYaw: 3 }));
    expect(r4.action?.yaw).toBeCloseTo(0.75);
  });

  it('XAN-04 大奖 / 胜利只来自真实结果的标记；时间到自动回到待机（重连 / 刷新不会卡住）；低优先级不覆盖高优先级', () => {
    const rig = new ChristmasAnimalRig('b', 2);
    // 没有标记：怎么跑都不会出现大奖
    for (let i = 0; i < 600; i++) expect(rig.apply(pose(i / 60), input({ now: i / 60 })).state).not.toBe('CHRISTMAS_BIG_WIN');
    rig.markEvent('CHRISTMAS_BIG_WIN', 20, 3);
    expect(rig.apply(pose(20.5), input({ now: 20.5, anim: { name: 'win', age: 0.5, duration: 3.6 } })).state).toBe('CHRISTMAS_BIG_WIN');
    // 大奖期间来了“胜利”标记：不降级
    rig.markEvent('CHRISTMAS_VICTORY', 21, 3);
    expect(rig.mark?.state).toBe('CHRISTMAS_BIG_WIN');
    // 失败（更高）可以覆盖
    rig.markEvent('CHRISTMAS_DEFEAT', 21.5, 3);
    expect(rig.mark?.state).toBe('CHRISTMAS_DEFEAT');
    expect(rig.apply(pose(30), input({ now: 30 })).state).toBe('IDLE');
    expect(rig.mark).toBeNull();
    // 大奖期间每种动物的庆祝不同（老虎张嘴吼、狮子抬头）
    const tiger = new ChristmasAnimalRig('t', 2);
    tiger.markEvent('CHRISTMAS_BIG_WIN', 0, 4);
    const pt = pose(0.8, 'tiger');
    tiger.apply(pt, input({ now: 0.8, species: 'tiger' }));
    expect(pt.mouth).toBeGreaterThan(0.5);
    const lion = new ChristmasAnimalRig('l', 2);
    lion.markEvent('CHRISTMAS_BIG_WIN', 0, 4);
    const before = pose(1.5, 'lion');
    const pl = { ...before };
    lion.apply(pl, input({ now: 1.5, species: 'lion' }));
    expect(pl.headX).toBeLessThan(before.headX - 0.1);
  });

  it('XAN-05 失败 / 处决演出期间：圣诞层完全不改身体姿势（原有失败动画不变），铃铛不响，配饰下垂', () => {
    for (const name of ['realizeDeflate', 'collapseFaint', 'headlessSlump', 'gravePause']) {
      const rig = new ChristmasAnimalRig('d', 4);
      let out = null as ReturnType<ChristmasAnimalRig['apply']> | null;
      for (let i = 0; i < 90; i++) {
        const p = pose(5 + i / 60);
        const copy = { ...p };
        out = rig.apply(p, input({ now: 5 + i / 60, anim: { name, age: 0.5 + i / 60, duration: ANIM_DURATION[name as keyof typeof ANIM_DURATION] } }));
        for (const k of BODY) expect(p[k]).toBe(copy[k]);
        expect(p.face).toBe(copy.face);
      }
      expect(out!.bellSpeed).toBe(0);
      expect(out!.scarf.x).toBeGreaterThan(0.1); // 围巾垂下
    }
    // 标记的失败（动画已结束、演出还没结束）也一样
    const rig = new ChristmasAnimalRig('dm', 4);
    rig.markEvent('CHRISTMAS_DEFEAT', 0, 10);
    const p = pose(2);
    const copy = { ...p };
    rig.apply(p, input({ now: 2 }));
    for (const k of BODY) expect(p[k]).toBe(copy[k]);
  });

  it('XAN-06 待机不是静止的：呼吸、耳朵、眨眼随时间变化；熊猫会慢慢闭眼；减少动态效果时幅度更小', () => {
    const rig = new ChristmasAnimalRig('i', 5);
    const samples = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const p = pose(i * 0.37);
      rig.apply(p, input({ now: i * 0.37 }));
      samples.add(`${p.squash.toFixed(3)}|${p.ear.toFixed(3)}|${p.headY.toFixed(3)}`);
    }
    expect(samples.size).toBeGreaterThan(30);
    const panda = new ChristmasAnimalRig('p', 0);
    let minEye = 1;
    for (let i = 0; i < 60 * 10; i++) {
      const p = pose(i / 60, 'panda');
      p.eyeOpen = 1;
      panda.apply(p, input({ now: i / 60, species: 'panda' }));
      minEye = Math.min(minEye, p.eyeOpen);
    }
    expect(minEye).toBeLessThan(0.3);
    // 减少动态效果：问候只点头（不挥手）
    const r = new ChristmasAnimalRig('rm', 0);
    r.greetNow(0);
    const pr = pose(1.2, 'panda');
    const armBefore = pr.armRX;
    r.apply(pr, input({ now: 1.2, species: 'panda', reduced: true }));
    expect(pr.armRX).toBeCloseTo(armBefore);
    const r2 = new ChristmasAnimalRig('rm2', 0);
    r2.greetNow(0);
    const pw = pose(1.2, 'panda');
    r2.apply(pw, input({ now: 1.2, species: 'panda' }));
    expect(pw.armRX).toBeLessThan(armBefore - 0.5); // 正常时熊猫挥手
  });

  it('XAN-07 看圣诞树 / 壁炉 / 雪窗：只在空闲时、有冷却、看不到的目标跳过、低画质与说话时不做', () => {
    const targets = { tree: 0.3, fireplace: -0.5, window: 2.8 };
    const rig = new ChristmasAnimalRig('x', 1);
    rig.apply(pose(), input({ now: 0, targets })); // 第一帧只安排检查
    rig.nextCheck = 0;
    rig.apply(pose(), input({ now: 1, targets, rand: () => 0.1 }));
    expect(rig.action?.kind).toBe('interaction');
    expect(['tree', 'fireplace']).toContain(rig.action?.target); // 窗户在身后（2.8 弧度），不看
    expect(rig.state).toBe('CHRISTMAS_INTERACTION');
    // 冷却：看完后马上再检查，不会再看
    rig.action = null;
    rig.nextCheck = 0;
    rig.apply(pose(), input({ now: 1 + INTERACTION_COOLDOWN / 2, targets, rand: () => 0.1 }));
    expect(rig.action).toBeNull();
    rig.nextCheck = 0;
    rig.apply(pose(), input({ now: 1 + INTERACTION_COOLDOWN + 0.1, targets, rand: () => 0.1 }));
    expect(rig.snapshot().action).toMatch(/^interaction/);
    // 低画质、说话、不在名额里、正在做牌局动作：都不看
    for (const over of [{ quality: XMAS_QUALITY.low }, { speaking: true }, { detailed: false }, { anim: { name: 'bet', age: 0.2, duration: 1.1 } }] as Partial<XmasFrameInput>[]) {
      const r = new ChristmasAnimalRig('y', 1);
      r.apply(pose(), input({ now: 0, targets }));
      r.nextCheck = 0;
      r.apply(pose(), input({ now: 1, targets, rand: () => 0.1, ...over }));
      expect(r.action).toBeNull();
    }
    // 所有目标都在身后：不看
    const r = new ChristmasAnimalRig('z', 1);
    r.apply(pose(), input({ now: 0, targets: { tree: 3, fireplace: -3, window: 2.5 } }));
    r.nextCheck = 0;
    r.apply(pose(), input({ now: 1, targets: { tree: 3, fireplace: -3, window: 2.5 }, rand: () => 0.1 }));
    expect(r.action).toBeNull();
  });

  it('XAN-08 配饰二次运动：转头时围巾 / 帽尖晃过去再慢慢停下；大的 dt 也稳定', () => {
    const rig = new ChristmasAnimalRig('s', 1);
    const still = (t: number) => {
      const p = pose(0);
      p.headY = 0;
      return p;
    };
    for (let i = 0; i < 30; i++) rig.apply(still(i), input({ now: i / 60 }));
    // 快速转头
    let maxScarf = 0;
    let maxHat = 0;
    for (let i = 0; i < 12; i++) {
      const p = still(0);
      p.headY = (i / 11) * 0.6;
      const o = rig.apply(p, input({ now: 0.5 + i / 60 }));
      maxScarf = Math.max(maxScarf, Math.abs(o.scarf.z));
      maxHat = Math.max(maxHat, Math.abs(o.hat.z));
    }
    expect(maxScarf).toBeGreaterThan(0.05);
    expect(maxHat).toBeGreaterThan(0.05);
    // 停下后 3 秒内归位（头停在 0.6 不动）
    let o = rig.apply(Object.assign(still(0), { headY: 0.6 }), input({ now: 1 }));
    for (let i = 1; i < 180; i++) o = rig.apply(Object.assign(still(0), { headY: 0.6 }), input({ now: 1 + i / 60 }));
    expect(Math.abs(o.scarf.z)).toBeLessThan(0.01);
    expect(Math.abs(o.hat.z)).toBeLessThan(0.01);
    // 弹簧：一次很大的 dt（后台回来）不会爆
    const s = new Spring();
    s.step(1, 5);
    expect(Number.isFinite(s.x)).toBe(true);
    expect(Math.abs(s.x)).toBeLessThan(2);
    // 风：完整画质时围巾随风轻摆，基础画质不受风
    const w1 = new ChristmasAnimalRig('w1', 1);
    const w2 = new ChristmasAnimalRig('w2', 1);
    let a1 = 0;
    let a2 = 0;
    for (let i = 0; i < 240; i++) {
      const t = 3 + i / 60;
      a1 = Math.max(a1, Math.abs(w1.apply(still(0), input({ now: t, wind: 1.4 })).scarf.z));
      a2 = Math.max(a2, Math.abs(w2.apply(still(0), input({ now: t, wind: 1.4, quality: XMAS_QUALITY.low })).scarf.z));
    }
    expect(a1).toBeGreaterThan(a2);
  });

  it('XAN-09 铃铛：速度阈值 + 每只动物的冷却 + 所有动物之间的间隔 + 同时数量上限', () => {
    const g = new BellGate();
    expect(g.check('a', BELL_VELOCITY_THRESHOLD * 0.9, 0)).toBe(false); // 动得不够大
    expect(g.check('a', BELL_VELOCITY_THRESHOLD * 1.5, 0)).toBe(true);
    expect(g.check('a', 10, BELL_COOLDOWN_MS - 1)).toBe(false); // 冷却中
    expect(g.check('b', 10, BELL_GLOBAL_GAP_MS - 1)).toBe(false); // 别的动物也要隔开
    expect(g.check('b', 10, BELL_GLOBAL_GAP_MS + 1)).toBe(true);
    expect(g.check('c', 10, BELL_GLOBAL_GAP_MS * 2 + 2)).toBe(false); // 同时最多 BELL_MAX_CONCURRENCY 个
    expect(BELL_MAX_CONCURRENCY).toBe(2);
    expect(g.stats.blockedConcurrency).toBe(1);
    expect(g.check('a', 10, 5000)).toBe(true);
    // 每一帧都在晃的动物：一分钟最多响 60000 / 冷却 次
    const h = new BellGate();
    let rung = 0;
    for (let ms = 0; ms < 60000; ms += 16) if (h.check('x', 5, ms)) rung++;
    expect(rung).toBeLessThanOrEqual(Math.ceil(60000 / BELL_COOLDOWN_MS));
    // 阈值的校准：待机 / 说话 / 下注时铃铛不响；赢牌、欢呼时会响
    const maxSpeed = (name: string | null, secs: number) => {
      const rig = new ChristmasAnimalRig('cal', 1);
      let max = 0;
      for (let i = 0; i < secs * 60; i++) {
        const t = i / 60;
        let p = basePose(t, 1, true, false, false, 'fox');
        if (name) p = animatePose(p, name as never, t, true, 'fox');
        const o = rig.apply(p, input({ now: t, species: 'fox', wind: 1.4, anim: name ? { name, age: t, duration: secs } : null }));
        if (i > 3) max = Math.max(max, o.bellSpeed);
      }
      return max;
    };
    expect(maxSpeed(null, 30)).toBeLessThan(BELL_VELOCITY_THRESHOLD);
    for (const n of ['talk', 'bet']) expect(maxSpeed(n, ANIM_DURATION[n as 'talk']), n).toBeLessThan(BELL_VELOCITY_THRESHOLD);
    for (const n of ['win', 'happy', 'laugh', 'xmasCheer']) expect(maxSpeed(n, ANIM_DURATION[n as 'win']), n).toBeGreaterThan(BELL_VELOCITY_THRESHOLD);
  });

  it('XAN-10 问候冷却：同一只动物两分钟内只问候一次；会话存储记住；存储坏了也不出错', () => {
    const mem = new Map<string, string>();
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    const c = new GreetingCooldown(store);
    expect(c.take('dealer:lion', 1000)).toBe(true);
    expect(c.take('dealer:lion', 1000 + GREETING_COOLDOWN_MS - 1)).toBe(false);
    expect(c.take('p2:fox', 2000)).toBe(true);
    // 刷新页面（新的实例读同一个会话存储）：还在冷却
    const c2 = new GreetingCooldown(store);
    expect(c2.take('dealer:lion', 5000)).toBe(false);
    expect(c2.take('dealer:lion', 1000 + GREETING_COOLDOWN_MS + 1)).toBe(true);
    const broken = { getItem: () => '{not json', setItem: () => { throw new Error('quota'); } };
    const c3 = new GreetingCooldown(broken);
    expect(c3.take('a', 0)).toBe(true);
    expect(c3.take('a', 10)).toBe(false);
    expect(new GreetingCooldown(null).take('a', 0)).toBe(true);
  });

  it('XAN-11 画质与名额：手机最多“中”；只有前几只做完整动画；登记 / 注销不泄漏；先到的结果在模型挂载后补上', () => {
    expect(xmasAnimQuality('ultra', true)).toBe('medium');
    expect(xmasAnimQuality('low', true)).toBe('low');
    expect(xmasAnimQuality('ultra', false)).toBe('ultra');
    expect(XMAS_QUALITY.low.interactions).toBe(false);
    expect(XMAS_QUALITY.low.maxDetailed).toBeLessThan(XMAS_QUALITY.ultra.maxDetailed);
    christmasAnimals.setQuality('low', false);
    const before = christmasAnimals.rigs.size;
    const rigs = Array.from({ length: 6 }, (_, i) => christmasAnimals.register(`seat-${i}`, i));
    expect(rigs.map((r) => christmasAnimals.isDetailed(r))).toEqual([true, true, true, false, false, false]);
    for (const r of rigs) christmasAnimals.unregister(r);
    expect(christmasAnimals.rigs.size).toBe(before);
    // 反复进出画面 50 次：登记数不增长
    for (let i = 0; i < 50; i++) christmasAnimals.unregister(christmasAnimals.register('dealer', 1));
    expect(christmasAnimals.rigs.size).toBe(before);
    // 结果先到：模型挂载时补上标记
    christmasAnimals.mark('late-seat', 'CHRISTMAS_BIG_WIN', 5);
    const late = christmasAnimals.register('late-seat', 1);
    expect(late.mark?.state).toBe('CHRISTMAS_BIG_WIN');
    christmasAnimals.unregister(late);
    christmasAnimals.setQuality('high', false);
  });

  it('XAN-12 圣诞表情：11 个，字段齐全；与圣诞收藏、协议（服务器白名单）、动画表一致', () => {
    expect(CHRISTMAS_EMOTE_LIST.length).toBeGreaterThanOrEqual(10);
    expect(new Set(CHRISTMAS_EMOTE_LIST.map((e) => e.emoji)).size).toBe(CHRISTMAS_EMOTE_LIST.length);
    expect(new Set(CHRISTMAS_EMOTE_LIST.map((e) => e.id)).size).toBe(CHRISTMAS_EMOTE_LIST.length);
    for (const e of CHRISTMAS_EMOTE_LIST) {
      expect(e.name && e.category && e.animation && e.voiceContext && e.rarity).toBeTruthy();
      expect(e.cooldownMs).toBeGreaterThan(0);
      expect(e.duration).toBeCloseTo(ANIM_DURATION[e.animation]);
      expect(CHRISTMAS_EMOTES).toContain(e.emoji);
      expect(EMOTES).toContain(e.emoji); // 服务器用同一个列表检查表情
      expect(EMOTE_ANIM[e.emoji]).toBe(e.animation);
      const item = ITEM_BY_ID.get(e.unlockItem)!;
      expect(item.category).toBe('EMOTE');
      expect(item.effect).toEqual({ kind: 'emote', emoji: e.emoji });
      expect(item.cosmeticOnly).toBe(true);
    }
    for (const n of ['Christmas Wave', 'Santa Greeting', 'Happy Christmas', 'Snow Excitement', 'Gift Reaction', 'Christmas Laugh', 'Christmas Dance', 'Royal Toast', 'Cute Cheer', 'Winter Shiver']) {
      const id = n.toLowerCase().replace(/ /g, '-').replace('happy-christmas', 'happy-christmas');
      expect(CHRISTMAS_EMOTE_LIST.some((e) => e.id === id), n).toBe(true);
    }
    expect(XMAS_EMOTE_BY_EMOJI.get('🥂')?.rarity).toBe('EPIC');
    // 装备的表情：旧存档没有这个栏位 → null；伪造的 id → null；合法的表情物品保留
    const save = migrateCollection({ v: 1, owners: { guest: { seasons: {}, equipped: { emote: 'xmas-emote-dance' } }, bad: { seasons: {}, equipped: { emote: 'xmas-chip-gold' } }, old: { seasons: {}, equipped: {} } } });
    expect(save.owners.guest.equipped.emote).toBe('xmas-emote-dance');
    expect(save.owners.bad.equipped.emote).toBeNull();
    expect(save.owners.old.equipped.emote).toBeNull();
  });

  it('XAN-13 每个圣诞动作都能播放：中途与待机不同、数值有限、结束后回到待机', () => {
    for (const name of XMAS_ANIMS) {
      const d = ANIM_DURATION[name];
      expect(d).toBeGreaterThan(0);
      for (const seated of [true, false]) {
        const base = basePose(2, 1, seated, false, false, 'fox');
        const mid = animatePose(base, name, d / 2, seated, 'fox');
        expect(BODY.some((k) => Math.abs((mid[k] as number) - (base[k] as number)) > 0.01), name).toBe(true);
        for (const k of BODY) expect(Number.isFinite(mid[k] as number), `${name}.${k}`).toBe(true);
        expect(animatePose(base, name, d + 0.1, seated, 'fox')).toBe(base);
      }
    }
  });

  it('XAN-14 按优先级播放（收藏揭晓的“拆礼物”）：不打断牌局反应、失败演出与大奖', () => {
    const fx = useFx.getState();
    fx.play('me', 'win');
    expect(christmasAnimals.playIfFree('me', 'giftReact')).toBe(false);
    expect(useFx.getState().anims.me.name).toBe('win');
    fx.play('me', 'realizeDeflate');
    expect(christmasAnimals.playIfFree('me', 'giftReact')).toBe(false);
    useFx.setState({ anims: { ...useFx.getState().anims, me: { name: 'win', start: performance.now() / 1000 - 10 } } });
    expect(christmasAnimals.playIfFree('me', 'giftReact')).toBe(true);
    expect(useFx.getState().anims.me.name).toBe('giftReact');
    const r = christmasAnimals.register('me2', 1);
    christmasAnimals.mark('me2', 'CHRISTMAS_BIG_WIN', 5);
    expect(christmasAnimals.playIfFree('me2', 'giftReact')).toBe(false);
    christmasAnimals.unregister(r);
    expect(christmasAnimals.playIfFree(null, 'giftReact')).toBe(false);
  });

  it('XAN-16 同一个座位的模型重新挂载（出局时先卸载、失败演出时再挂回来）：失败标记不会丢；清除失败标记不影响别的暂存标记', () => {
    const a = christmasAnimals.register('remount-me', 1);
    christmasAnimals.mark('remount-me', 'CHRISTMAS_DEFEAT', 40);
    christmasAnimals.unregister(a);
    const b = christmasAnimals.register('remount-me', 1);
    expect(b).not.toBe(a);
    expect(b.mark?.state).toBe('CHRISTMAS_DEFEAT');
    // 演出结束：清掉失败标记（已登记的与暂存的都清）
    christmasAnimals.unregister(b);
    christmasAnimals.mark('late-bigwin', 'CHRISTMAS_BIG_WIN', 5);
    christmasAnimals.clearMarks('CHRISTMAS_DEFEAT');
    expect(christmasAnimals.register('remount-me', 1).mark).toBeNull();
    const late = christmasAnimals.register('late-bigwin', 1);
    expect(late.mark?.state).toBe('CHRISTMAS_BIG_WIN');
    christmasAnimals.unregister(late);
    christmasAnimals.unregister(christmasAnimals.rigs.get('remount-me')!);
    christmasAnimals.clearMarks();
    // 没有标记的模型卸载不会留下任何暂存
    christmasAnimals.unregister(christmasAnimals.register('plain', 1));
    expect(christmasAnimals.register('plain', 1).mark).toBeNull();
    christmasAnimals.unregister(christmasAnimals.rigs.get('plain')!);
  });

  it('XAN-15 与牌局完全分开：圣诞动物动画不引用任何牌局引擎、随机数、牌组、派彩或服务器代码', () => {
    const files = ['src/animation/season/christmasAnimals.ts', 'src/animation/season/christmasAnimalRuntime.ts', 'src/core/season/christmasEmotes.ts', 'src/three/season/christmasTargets.ts'];
    for (const f of files) {
      const src = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
      const imports = [...src.matchAll(/from '([^']+)'/g)].map((m) => m[1]);
      for (const imp of imports) expect(imp, `${f} → ${imp}`).not.toMatch(/core\/(game|blackjack|baccarat|slot|cards)|rng|random|engine|payout|server|net\//);
      // 只在“什么时候看一眼圣诞树”用到随机数，而且是从外面传进来的
      expect(src).not.toMatch(/Math\.random/);
    }
  });
});
