// 老虎机公平性：结果只由加密随机数与机器配置决定；与玩家无关；大量模拟逐转核对并与精确理论值比较
import fs from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SlotEngine } from '../src/core/slot/engine';
import { SlotController } from '../src/core/slot/controller';
import { MACHINES } from '../src/core/slot/machines';
import { chiLimit, simulateSlot } from '../src/core/slot/simulate';
import { slotHostProfile } from '../src/core/slot/hosts';
import { SLOT_MACHINE_IDS } from '../src/core/slot/types';
import { cryptoRandom, seededRandom } from '../src/core/utils/random';
import { DEFAULT_ANIMAL } from '../src/core/player/profile';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('老虎机公平性', () => {
  it('SLOTF-01 默认只用加密随机数：转动时不调用 Math.random；环境没有安全随机数时直接报错（不退回 Math.random）', () => {
    const spy = vi.spyOn(Math, 'random');
    const e = new SlotEngine('fox-fortune', 'me', 'me', 100_000);
    e.open();
    for (let i = 0; i < 200; i++) {
      e.startSpin(10, i);
      e.reveal();
      e.open();
    }
    expect(spy).not.toHaveBeenCalled();
    vi.stubGlobal('crypto', undefined);
    const f = new SlotEngine('fox-fortune', 'me', 'me', 1000);
    f.open();
    expect(() => f.startSpin(10, 0)).toThrow('安全随机数');
    expect(f.balance).toBe(1000);
    const c = new SlotController({ machineId: 'royal-lion', player: { id: 'me', profile: { name: 'me', animal: DEFAULT_ANIMAL } }, chips: 1000, host: slotHostProfile('royal-lion'), autoRun: false });
    c.start();
    expect(c.handle('me', { type: 'spin', bet: 5 }, { round: 0 })).toBe('机器暂时无法继续');
    expect(c.getView('me').balance).toBe(1000);
  });

  it('SLOTF-02 停止位置只取决于随机数：名字、余额、下注大小、输赢历史完全不同，同样的随机数得到同样的停止位置', () => {
    const play = (name: string, balance: number, betOf: (i: number) => number) => {
      const e = new SlotEngine('dark-moon', name, name, balance, seededRandom(77));
      e.open();
      const out: string[] = [];
      for (let i = 0; i < 400; i++) {
        if (e.balance < 500) e.setBalance(balance);
        e.startSpin(betOf(i), i);
        out.push(e.spin!.stops.join(','));
        e.reveal();
        e.open();
      }
      return out;
    };
    const a = play('新手', 1000, () => 10);
    const b = play('VIP 大户', 1e9, (i) => (i % 2 ? 500 : 20));
    expect(a).toEqual(b);
  });

  it('SLOTF-03 引擎、判奖、配置里没有任何依据玩家情况调整的代码；停止位置只来自 rng()', () => {
    const src = (f: string) => fs.readFileSync(new URL('../src/core/slot/' + f, import.meta.url), 'utf8');
    for (const f of ['engine.ts', 'evaluate.ts', 'machines.ts', 'theory.ts', 'timing.ts', 'controller.ts']) expect(src(f), f).not.toMatch(/Math\.random|streak|pity|luck|vip|level|winRate|lossCount/i);
    const engine = src('engine.ts');
    expect([...engine.matchAll(/this\.rng\(\)/g)]).toHaveLength(1);
    // 决定停止位置的那一段只读转轮长度与随机数（不读历史、余额、统计）
    const draw = engine.slice(engine.indexOf('const stops = this.machine.strips.map'), engine.indexOf('const outcome = evaluateSpin'));
    expect(draw).toMatch(/this\.rng\(\) \* strip\.length/);
    expect(draw).not.toMatch(/history|balance|stats|lastBet|round/);
    // 只有开发模式的调试工具会挑选停止位置（正式构建不包含）
    expect(src('debug.ts')).toMatch(/仅开发模式/);
  });

  it('SLOTF-04 五台机器各 60,000 转（加密随机数）：逐转核对没有问题；返还率与精确理论值的偏差在 4.5 个标准误以内；停止位置均匀', () => {
    for (const id of SLOT_MACHINE_IDS) {
      const r = simulateSlot(id, 60_000, cryptoRandom);
      expect(r.problems, id).toEqual([]);
      expect(Math.abs(r.z), `${id} z=${r.z}`).toBeLessThan(4.5);
      // 五台机器一共 23 列同时检验：用 Bonferroni 校正（整组的误报率 0.1%，每列 0.1% ÷ 23 → z ≈ 3.93）。
      // 以前每列单独用 0.1%，公平的加密随机数也有约 2% 的机会让整个测试偶尔失败。
      r.chi.forEach((c, k) => expect(c, `${id} 第 ${k + 1} 列`).toBeLessThan(chiLimit(r.chiDf[k], 3.93)));
    }
  }, 120_000);

  it('SLOTF-05 结果在转动开始时就确定：快速停止、跳过、断线恢复都不改变停止位置与派彩', () => {
    for (const id of SLOT_MACHINE_IDS) {
      const m = MACHINES[id];
      const mk = () => {
        const c = new SlotController({ machineId: id, player: { id: 'me', profile: { name: 'me', animal: DEFAULT_ANIMAL } }, chips: 10_000, host: slotHostProfile(id), autoRun: false, rng: seededRandom(42) });
        c.start();
        c.handle('me', { type: 'spin', bet: m.bets[0] }, { round: 0 });
        return c;
      };
      const normal = mk();
      normal.tick(normal.nextWakeAt()!);
      const quick = mk();
      quick.handle('me', { type: 'stop' }, { round: 1 });
      quick.tick(quick.nextWakeAt()!);
      const restored = SlotController.fromState(JSON.parse(JSON.stringify(mk().toState())), { autoRun: false });
      restored.tick(restored.nextWakeAt()!);
      const sig = (c: SlotController) => JSON.stringify([c.getView('me').outcome, c.getView('me').balance]);
      expect(sig(quick)).toBe(sig(normal));
      expect(sig(restored)).toBe(sig(normal));
    }
  });

  it('SLOTF-06 校正后的卡方上限仍然抓得到不公平的随机数：稍微偏向小数字的随机源，停止位置检验一定不通过', () => {
    const skewed = () => Math.pow(cryptoRandom(), 1.25);
    const r = simulateSlot('panda-bamboo', 60_000, skewed);
    expect(r.chi.some((c, k) => c > chiLimit(r.chiDf[k], 3.93))).toBe(true);
  });
});
