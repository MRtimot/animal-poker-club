// 老虎机：机器配置、判奖、理论返还率（与逐个枚举对照）、引擎状态机、下注校验、控制器节奏、快速停止、保存恢复、统计与成就、失败演出的判定
import { describe, expect, it, vi } from 'vitest';
import { MACHINES, spreadStrip } from '../src/core/slot/machines';
import { SlotEngine, SlotError } from '../src/core/slot/engine';
import { SlotController } from '../src/core/slot/controller';
import { betError, evaluateSpin, gridAt, lineWin, validateMachine } from '../src/core/slot/evaluate';
import { machineTheory } from '../src/core/slot/theory';
import { quickStopTimes, reelStopTimes, revealDelay, stopTimesFor, teaseBefore } from '../src/core/slot/timing';
import { slotHostProfile } from '../src/core/slot/hosts';
import { SLOT_DIALOGUE } from '../src/core/slot/dialogue';
import { SLOT_MACHINE_IDS, SLOT_TRANSITIONS, type MachineConfig, type SlotPhase } from '../src/core/slot/types';
import { seededRandom } from '../src/core/utils/random';
import { DEFAULT_ANIMAL } from '../src/core/player/profile';
import { applySlotSpin } from '../src/progress/rewards';
import { EMPTY_STATS, normalizeStats } from '../src/progress/progression';
import { newAchievements } from '../src/progress/rewards';
import { EMPTY_SLOT, mergeGuestSlot, normalizeSlot } from '../src/progress/slotStats';
import { verdictOf } from '../src/animation/defeat/defeatRules';
import { slotOutcome } from '../src/animation/defeat/houseResult';
import { GAME_MODES, ROOM_GAME_MODES, isGameMode, isRoomGameMode } from '../src/core/gameMode';
import { DIALOGUE_PRIORITY } from '../src/core/character/dialogue';

const prof = (name: string) => ({ name, animal: DEFAULT_ANIMAL, level: 1 });

/** 小机器（测试用）：3 列 × 3 行，短转轮，可以逐个枚举所有停止位置 */
function tiny(mode: 'lines' | 'ways', o: Partial<MachineConfig> = {}): MachineConfig {
  const symbols = [
    { id: 'W', name: 'W', en: 'W', kind: 'wild' as const, rarity: 'special' as const, pays: mode === 'lines' ? { 3: 50 } : {} },
    { id: 'S', name: 'S', en: 'S', kind: 'scatter' as const, rarity: 'special' as const, pays: { 2: 1, 3: 5 } },
    { id: 'A', name: 'A', en: 'A', kind: 'regular' as const, rarity: 'high' as const, pays: { 2: 2, 3: 10 } },
    { id: 'B', name: 'B', en: 'B', kind: 'regular' as const, rarity: 'low' as const, pays: { 3: 4 } },
    { id: 'C', name: 'C', en: 'C', kind: 'regular' as const, rarity: 'low' as const, pays: {} },
  ];
  const r1 = ['A', 'B', 'C', 'S', 'B', 'C', 'A'];
  const rw = ['A', 'W', 'B', 'C', 'S', 'B', 'C', 'A'];
  return {
    id: 'royal-lion',
    name: 't',
    en: 'T',
    theme: '',
    reels: 3,
    rows: 3,
    mode,
    lines: mode === 'lines' ? [[1, 1, 1], [0, 0, 0], [2, 2, 2], [0, 1, 2], [2, 1, 0]] : [],
    bets: mode === 'lines' ? [5, 10] : [4, 8],
    unit: mode === 'lines' ? 5 : 4,
    symbols,
    strips: mode === 'lines' ? [rw, rw, r1] : [r1, rw, rw],
    wildMultiplier: 1,
    wildMultiplierStacks: false,
    tiers: { big: 10, mega: 25, epic: 50 },
    timing: { firstStop: 1000, stagger: 300, anticipation: 800, settle: 300, quickStop: 300 },
    ...o,
  };
}

/** 逐个枚举所有停止位置的真实平均返还率（用来核对理论公式） */
function bruteRtp(m: MachineConfig): number {
  const bet = m.bets[0];
  let sum = 0;
  let n = 0;
  const walk = (k: number, stops: number[]) => {
    if (k === m.reels) {
      sum += evaluateSpin(m, stops, bet).payout;
      n++;
      return;
    }
    for (let s = 0; s < m.strips[k].length; s++) walk(k + 1, [...stops, s]);
  };
  walk(0, []);
  return sum / n / bet;
}

describe('老虎机：机器配置与游戏模式', () => {
  it('SLOT-01 五台机器的配置都合法：下注是线数 / 单位的倍数（派彩永远是整数）、转轮里只有存在的符号、大奖门槛递增', () => {
    expect(SLOT_MACHINE_IDS).toHaveLength(5);
    for (const id of SLOT_MACHINE_IDS) {
      const m = MACHINES[id];
      expect(validateMachine(m), id).toEqual([]);
      expect(m.id).toBe(id);
      for (const b of m.bets) expect(b % m.unit).toBe(0);
    }
    // 五台机器真的不一样：列数 / 玩法 / 线数 / 百搭 / 分散 / 节奏
    const shape = SLOT_MACHINE_IDS.map((id) => {
      const m = MACHINES[id];
      return [m.reels, m.mode, m.lines.length, m.wildMultiplier, !!m.symbols.find((s) => s.kind === 'scatter'), m.timing.firstStop].join('|');
    });
    expect(new Set(shape).size).toBe(5);
    // 转轮是按个数确定地排开的（同样的配置永远同样的转轮）
    expect(spreadStrip([['a', 2], ['b', 3]])).toEqual(spreadStrip([['a', 2], ['b', 3]]));
    expect(spreadStrip([['a', 2], ['b', 3]]).filter((x) => x === 'a')).toHaveLength(2);
  });

  it('SLOT-02 老虎机是第四种游戏模式，但不进入在线多人房间（只有单人模式）', () => {
    expect(isGameMode('slot-machine')).toBe(true);
    expect(GAME_MODES['slot-machine'].name).toBe('老虎机');
    expect(Object.keys(GAME_MODES)).toEqual(['texas-holdem', 'blackjack-21', 'baccarat', 'slot-machine']);
    expect(ROOM_GAME_MODES).toEqual(['texas-holdem', 'blackjack-21', 'baccarat']);
    expect(isRoomGameMode('slot-machine')).toBe(false);
  });

  it('SLOT-03 每台机器都有自己的动物（现有的动物与庄家角色）与一整套台词，台词优先级都已登记', () => {
    const species = SLOT_MACHINE_IDS.map((id) => slotHostProfile(id).profile.animal.species);
    expect(species).toEqual(['lion', 'fox', 'panda', 'tiger', 'wolf']);
    for (const style of Object.keys(SLOT_DIALOGUE) as (keyof typeof SLOT_DIALOGUE)[]) {
      const t = SLOT_DIALOGUE[style];
      for (const tag of ['lion', 'fox', 'panda', 'tiger', 'moon'])
        for (const m of ['greet', 'spin', 'suspense', 'win', 'big', 'epic', 'lose']) {
          expect(t[`slot_${tag}_${m}` as keyof typeof t]?.length, `${tag}.${m}`).toBeGreaterThan(0);
          expect(DIALOGUE_PRIORITY[`slot_${tag}_${m}` as keyof typeof DIALOGUE_PRIORITY]).toBeGreaterThanOrEqual(0);
        }
    }
  });
});

describe('老虎机：判奖', () => {
  it('SLOT-04 画面：停在 s 时这一列从上到下是转轮上的 s、s+1、s+2（首尾相接）；超出范围的停止位置抛错', () => {
    const m = tiny('lines');
    // 第二列的转轮有 8 格：停在 6 时是第 6、7、0 格
    expect(gridAt(m, [0, 6, 5])).toEqual([
      ['A', 'W', 'B'],
      ['C', 'A', 'A'],
      ['C', 'A', 'A'],
    ]);
    expect(() => gridAt(m, [0, 0])).toThrow();
    expect(() => gridAt(m, [0, 0, 7])).toThrow();
    expect(() => gridAt(m, [0, 0, 1.5])).toThrow();
  });

  it('SLOT-05 连线：从最左边开始连续相同；百搭替代；只有百搭时按百搭的赔付；分散符号打断连线', () => {
    const m = tiny('lines');
    expect(lineWin(m, ['A', 'A', 'A'])).toMatchObject({ symbol: 'A', count: 3, units: 10 });
    expect(lineWin(m, ['A', 'A', 'B'])).toMatchObject({ symbol: 'A', count: 2, units: 2 });
    expect(lineWin(m, ['W', 'A', 'A'])).toMatchObject({ symbol: 'A', count: 3, units: 10 });
    expect(lineWin(m, ['W', 'W', 'B'])).toMatchObject({ symbol: 'B', count: 3, units: 4 });
    expect(lineWin(m, ['W', 'W', 'W'])).toMatchObject({ symbol: 'W', count: 3, units: 50 });
    expect(lineWin(m, ['B', 'A', 'A'])).toBeNull();
    expect(lineWin(m, ['A', 'S', 'A'])).toBeNull();
    expect(lineWin(m, ['C', 'C', 'C'])).toBeNull();
    // 狮王：每个参与的百搭 ×2（两个 ×4）；暗月：不论几个只 ×3
    const lion = MACHINES['royal-lion'];
    expect(lineWin(lion, ['crown', 'crown', 'crown'])?.units).toBe(120);
    expect(lineWin(lion, ['lion', 'crown', 'crown'])?.units).toBe(240);
    expect(lineWin(lion, ['lion', 'lion', 'crown'])?.units).toBe(480);
    expect(lineWin(lion, ['lion', 'lion', 'lion'])?.units).toBe(600);
    const moon = MACHINES['dark-moon'];
    expect(lineWin(moon, ['eye', 'raven', 'raven', 'eye', 'raven'])?.units).toBe(800 * 3);
    expect(lineWin(moon, ['raven', 'raven', 'raven', 'J', 'J'])?.units).toBe(40);
  });

  it('SLOT-06 完整判奖：所有线相加 + 分散符号（任何位置 × 总注）；派彩是整数；等级按倍数', () => {
    const m = tiny('lines');
    // 停在 [1,1,3]：第一列 W B C、第二列 W B C、第三列 S B C
    const o = evaluateSpin(m, [1, 1, 3], 5);
    expect(o.grid).toEqual([
      ['W', 'B', 'C'],
      ['W', 'B', 'C'],
      ['S', 'B', 'C'],
    ]);
    // 中间一行 B B B（线注 1 × 4）+ 分散 1 个（不赔）
    expect(o.wins.map((w) => [w.kind, w.symbol, w.count, w.amount])).toEqual([['line', 'B', 3, 4]]);
    expect(o.payout).toBe(4);
    expect(o.tier).toBe('win');
    expect(() => evaluateSpin(m, [0, 0, 0], 7)).toThrow(SlotError);
    for (const id of SLOT_MACHINE_IDS) {
      const mm = MACHINES[id];
      const rng = seededRandom(9);
      for (let i = 0; i < 3000; i++) {
        const stops = mm.strips.map((s) => Math.floor(rng() * s.length));
        const r = evaluateSpin(mm, stops, mm.bets[1]);
        expect(Number.isInteger(r.payout)).toBe(true);
        expect(r.payout).toBe(r.wins.reduce((s, w) => s + w.amount, 0));
        for (const w of r.wins) for (const [reel, row] of w.cells) expect(reel < mm.reels && row < mm.rows).toBe(true);
      }
    }
  });

  it('SLOT-07 243 路：每一列至少出现一次（百搭替代），路数 = 各列出现次数的乘积', () => {
    const m = tiny('ways');
    // 第一列 A B C，第二列 A W B，第三列 W B C：A 有 1 × 2 × 1 = 2 路，B 有 1 × 2 × 2 = 4 路
    const o = evaluateSpin(m, [0, 0, 1], 4);
    expect(o.grid).toEqual([
      ['A', 'B', 'C'],
      ['A', 'W', 'B'],
      ['W', 'B', 'C'],
    ]);
    const a = o.wins.find((w) => w.symbol === 'A')!;
    const b = o.wins.find((w) => w.symbol === 'B')!;
    expect([a.count, a.ways, a.amount]).toEqual([3, 2, 1 * 10 * 2]);
    expect([b.count, b.ways, b.amount]).toEqual([3, 4, 1 * 4 * 4]);
    // 猛虎的百搭不在第一列，也不单独赔付
    expect(validateMachine(MACHINES['tiger-rush'])).toEqual([]);
    expect(MACHINES['tiger-rush'].strips[0]).not.toContain('tiger');
  });

  it('SLOT-08 下注校验：只接受这台机器的下注选项；0、负数、小数、NaN、无穷大、超大数、字符串、超过余额都拒绝', () => {
    const m = MACHINES['fox-fortune'];
    expect(betError(m, 10, 1000)).toBeNull();
    for (const bad of [0, -10, 10.5, NaN, Infinity, -Infinity, 1e12, 15, '10', null, undefined, {}])
      expect(betError(m, bad, 1000), String(bad)).not.toBeNull();
    expect(betError(m, 500, 499)).toBe('虚拟金币不够这一注');
  });
});

describe('老虎机：理论返还率（精确计算）', () => {
  it('SLOT-09 理论公式与逐个枚举所有停止位置的结果完全一致（线 / 路 / 分散 / 百搭乘数）', () => {
    for (const m of [tiny('lines'), tiny('ways'), tiny('lines', { wildMultiplier: 2, wildMultiplierStacks: true }), tiny('lines', { wildMultiplier: 3, wildMultiplierStacks: false })]) {
      expect(machineTheory(m).rtp).toBeCloseTo(bruteRtp(m), 12);
    }
    // 真正的狮王御宝：3 列 × 32 = 32,768 种停止位置，逐个算一遍
    const lion = MACHINES['royal-lion'];
    expect(machineTheory(lion).rtp).toBeCloseTo(bruteRtp(lion), 12);
  });

  it('SLOT-10 五台机器的理论返还率都在 94%–97% 之间（虚拟游戏的配置说明；不会根据玩家调整）', () => {
    for (const id of SLOT_MACHINE_IDS) {
      const t = machineTheory(MACHINES[id]);
      expect(t.rtp, id).toBeGreaterThan(0.94);
      expect(t.rtp, id).toBeLessThan(0.97);
      expect(t.rtpBase + t.rtpScatter).toBeCloseTo(t.rtp, 12);
      expect(t.scatterOdds.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    }
  });
});

describe('老虎机：引擎状态机', () => {
  it('SLOT-11 状态只能按表前进：ready → spinning → result → payout → round-end → ready；非法跳转抛错', () => {
    const order: SlotPhase[] = ['idle', 'ready', 'spinning', 'result', 'payout', 'round-end'];
    for (const p of order) expect(SLOT_TRANSITIONS[p]).toHaveLength(1);
    const e = new SlotEngine('panda-bamboo', 'me', 'me', 1000, seededRandom(1));
    expect(() => e.reveal()).toThrow();
    expect(() => e.startSpin(20, 0)).toThrow(SlotError);
    e.open();
    expect(() => e.open()).toThrow();
    e.startSpin(20, 0);
    expect(() => e.open()).toThrow();
    expect(() => e.startSpin(20, 0)).toThrow('正在转动');
    e.reveal();
    expect(e.phase).toBe('round-end');
    expect(() => e.reveal()).toThrow();
    e.open();
    expect(e.phase).toBe('ready');
  });

  it('SLOT-12 转动：先扣下注，结果在转动开始时确定；公开后派彩入账一次；事件顺序固定', () => {
    const e = new SlotEngine('dark-moon', 'me', 'me', 1000, seededRandom(5));
    e.open();
    const s = e.startSpin(100, 1000);
    expect(e.balance).toBe(900);
    expect(e.inPlay).toBe(100);
    const o = e.outcome!;
    expect(o.stops).toEqual(s.stops);
    expect(evaluateSpin(e.machine, s.stops, 100)).toEqual(o);
    expect(s.revealAt - s.startedAt).toBe(revealDelay(e.machine, o.grid));
    e.reveal();
    expect(e.balance).toBe(900 + o.payout);
    expect(e.inPlay).toBe(0);
    expect(e.events.map((x) => x.type)).toEqual(['ready', 'spin', 'result', 'payout', 'roundEnd']);
    expect(e.facts()).toMatchObject({ bet: 100, payout: o.payout, profit: o.payout - 100, machineId: 'dark-moon' });
    // 失败的转动：余额不变
    const before = e.balance;
    e.open();
    expect(() => e.startSpin(15, 0)).toThrow(SlotError);
    expect(() => e.startSpin(1e9, 0)).toThrow(SlotError);
    expect(e.balance).toBe(before);
    expect(e.phase).toBe('ready');
  });
});

describe('老虎机控制器', () => {
  const make = (o: Partial<ConstructorParameters<typeof SlotController>[0]> = {}) => {
    const c = new SlotController({ machineId: 'fox-fortune', player: { id: 'me', profile: prof('me') }, chips: 1000, host: slotHostProfile('fox-fortune'), autoRun: false, rng: seededRandom(2), ...o });
    c.start();
    return c;
  };

  it('SLOT-13 重复 / 过期的转动请求被拒绝；转动中不能再转；到公开的时刻才结算，每转只结算一次', () => {
    const facts: string[] = [];
    const c = make();
    c.hooks = { onRound: (f) => facts.push(f.spinId) };
    expect(c.handle('me', { type: 'spin', bet: 10 }, { round: 0 })).toBeNull();
    // 同一个请求再来一次（连点 / 重发）：局号已经过期
    expect(c.handle('me', { type: 'spin', bet: 10 }, { round: 0 })).toBe('这一转已经开始了');
    expect(c.handle('me', { type: 'spin', bet: 10 }, { round: 1 })).toMatch(/正在转动/);
    expect(c.handle('other', { type: 'spin', bet: 10 }, { round: 1 })).toBe('你不在这台机器前');
    const v = c.getView('me');
    expect(v.phase).toBe('spinning');
    expect(v.outcome).toBeNull(); // 中奖与派彩在公开之前不在视图里
    expect(v.spin!.stops).toHaveLength(5);
    const at = c.nextWakeAt()!;
    expect(c.tick(at - 1)).toBe(false);
    expect(facts).toEqual([]);
    expect(c.tick(at)).toBe(true);
    expect(facts).toHaveLength(1);
    expect(c.tick(at + 10_000)).toBe(false);
    const after = c.getView('me');
    expect(after.phase).toBe('ready');
    expect(after.outcome!.stops).toEqual(v.spin!.stops);
    expect(after.balance).toBe(1000 - 10 + after.outcome!.payout);
    expect(facts).toHaveLength(1);
  });

  it('SLOT-14 快速停止只把公开的时刻提前（最少还要转一小会儿）；结果、停止位置、派彩都不变', () => {
    const c = make({ machineId: 'dark-moon', host: slotHostProfile('dark-moon') });
    const t0 = Date.now();
    vi.useFakeTimers({ now: t0 });
    try {
      c.handle('me', { type: 'spin', bet: 10 }, { round: 0 });
      const spin = { ...c.getView('me').spin! };
      const full = c.nextWakeAt()!;
      vi.setSystemTime(t0 + 100);
      expect(c.handle('me', { type: 'stop' }, { round: 1 })).toBeNull();
      const quick = c.getView('me').spin!;
      expect(quick.quick).toBe(true);
      expect(quick.revealAt).toBe(t0 + MACHINES['dark-moon'].timing.quickStop);
      expect(quick.revealAt).toBeLessThan(full);
      expect(quick.stops).toEqual(spin.stops);
      // 再按一次没有作用
      c.handle('me', { type: 'stop' }, { round: 1 });
      expect(c.getView('me').spin!.revealAt).toBe(quick.revealAt);
      expect(c.nextWakeAt()).toBe(quick.revealAt);
      c.tick(quick.revealAt);
      expect(c.getView('me').outcome!.stops).toEqual(spin.stops);
    } finally {
      vi.useRealTimers();
    }
  });

  it('SLOT-15 保存 / 恢复（服务器换一台机器接手、刷新）：转动途中恢复，到点公开同一个结果', () => {
    const c = make();
    c.handle('me', { type: 'spin', bet: 20 }, { round: 0 });
    const saved = JSON.parse(JSON.stringify(c.toState()));
    const stops = c.getView('me').spin!.stops;
    const expected = evaluateSpin(MACHINES['fox-fortune'], stops, 20).payout;
    const d = SlotController.fromState(saved, { autoRun: false, rng: seededRandom(999) });
    expect(d.getView('me').phase).toBe('spinning');
    d.tick(d.nextWakeAt()!);
    const v = d.getView('me');
    expect(v.outcome!.stops).toEqual(stops);
    expect(v.balance).toBe(1000 - 20 + expected);
  });

  it('SLOT-16 转动途中离开：按真实结果结算一次；离开之后不再接受命令、不再结算', () => {
    const facts: number[] = [];
    const c = make();
    c.hooks = { onRound: (f) => facts.push(f.payout) };
    c.handle('me', { type: 'spin', bet: 10 }, { round: 0 });
    const f = c.leaveFacts()!;
    expect(f.payout).toBe(evaluateSpin(MACHINES['fox-fortune'], c.getView('me').spin!.stops, 10).payout);
    c.leave();
    expect(c.leaveFacts()).toBeNull();
    expect(c.handle('me', { type: 'spin', bet: 10 }, { round: 1 })).toBe('你不在这台机器前');
    c.tick(Date.now() + 60_000);
    expect(facts).toEqual([]);
  });

  it('SLOT-17 补给：只有不够最低下注时才能补；补到配置的数额；持久金币按挂钩的规则（次数用完返回原因）', () => {
    const c = make({ chips: 5, economy: 'profile' });
    let left = 1;
    c.hooks = { balanceOf: () => 5, refill: () => (left-- > 0 ? 500 : '今天的补给已经用完'), refillsLeft: () => Math.max(0, left) };
    expect(c.handle('me', { type: 'spin', bet: 10 }, { round: 0 })).toBe('虚拟金币不够这一注');
    expect(c.handle('me', { type: 'rebuy' }, { round: 0 })).toBeNull();
    expect(c.getView('me').balance).toBe(500);
    c.hooks.balanceOf = () => 500;
    expect(c.handle('me', { type: 'rebuy' }, { round: 0 })).toBe('虚拟金币还够，不需要补充');
    const d = make({ chips: 5, economy: 'profile' });
    d.hooks = { balanceOf: () => 5, refill: () => '今天的补给已经用完' };
    expect(d.handle('me', { type: 'rebuy' }, { round: 0 })).toBe('今天的补给已经用完');
  });

  it('SLOT-18 转动前核对真实余额（同一账号在别处刚花掉）：余额不够就拒绝', () => {
    const c = make({ economy: 'profile' });
    c.hooks = { balanceOf: () => 15 };
    expect(c.handle('me', { type: 'spin', bet: 20 }, { round: 0 })).toBe('虚拟金币不够这一注');
    expect(c.handle('me', { type: 'spin', bet: 10 }, { round: 0 })).toBeNull();
    expect(c.getView('me').balance).toBe(5);
  });
});

describe('老虎机：节奏', () => {
  it('SLOT-19 每列依次停下；悬念只看已经停下的列（分散符号够多 / 三轮机器前两列对上）；快速停止后不晚于原来', () => {
    for (const id of SLOT_MACHINE_IDS) {
      const m = MACHINES[id];
      const rng = seededRandom(4);
      for (let i = 0; i < 400; i++) {
        const grid = gridAt(m, m.strips.map((s) => Math.floor(rng() * s.length)));
        const t = reelStopTimes(m, grid);
        for (let k = 1; k < t.length; k++) expect(t[k]).toBeGreaterThan(t[k - 1]);
        // 悬念只取决于前面的列：把后面的列换掉，判断不变
        for (let k = 2; k < m.reels; k++) {
          const other = grid.map((col, r) => (r >= k ? [...grid[(r + 1) % m.reels]] : col));
          expect(teaseBefore(m, other, k)).toBe(teaseBefore(m, grid, k));
        }
        const q = quickStopTimes(m, t, 200, 600);
        q.forEach((x, k) => expect(x).toBeLessThanOrEqual(t[k]));
      }
    }
    const fox = MACHINES['fox-fortune'];
    const grid = [['moon', 'A', 'K'], ['Q', 'moon', 'J'], ['A', 'K', 'Q'], ['J', 'J', 'J'], ['A', 'A', 'A']];
    expect(teaseBefore(fox, grid, 2)).toBe(true);
    const plain = reelStopTimes(fox, [['A', 'K', 'Q'], ['Q', 'A', 'J'], ['A', 'K', 'Q'], ['J', 'J', 'J'], ['A', 'A', 'A']]);
    expect(reelStopTimes(fox, grid)[4] - plain[4]).toBe(fox.timing.anticipation * 3);
    // 画面与声音共用的停止时刻：没有快速停止时就是开始时刻 + 正常时刻
    const spin = { stops: [0, 0, 0, 0, 0], startedAt: 1000, revealAt: 1000 + revealDelay(fox, gridAt(fox, [0, 0, 0, 0, 0])), quick: false };
    expect(stopTimesFor(fox, spin)).toEqual(reelStopTimes(fox, gridAt(fox, [0, 0, 0, 0, 0])).map((t) => 1000 + t));
  });
});

describe('老虎机：统计、成就、失败演出的判定', () => {
  const facts = (o: Partial<Parameters<typeof applySlotSpin>[1]> = {}) => ({ spinId: 's', machineId: 'royal-lion' as const, bet: 10, payout: 0, profit: -10, multiple: 0, tier: 'none' as const, scatters: 0, ...o });

  it('SLOT-20 一转的统计与经验：中奖 / 没中奖、每台机器分开记、大奖等级累计（巨奖也算一次大奖）', () => {
    let s = normalizeStats({});
    expect(s.slot).toEqual(EMPTY_SLOT);
    const a = applySlotSpin(s, facts());
    s = a.stats;
    expect([s.slot.spins, s.slot.losses, s.slot.totalBet, a.xp]).toEqual([1, 1, 10, 2]);
    const b = applySlotSpin(s, facts({ payout: 300, profit: 290, multiple: 30, tier: 'mega', scatters: 3 }));
    s = b.stats;
    expect(s.slot).toMatchObject({ spins: 2, wins: 1, bigWins: 1, megaWins: 1, epicWins: 0, biggestWin: 300, biggestMultiple: 30, scatterHits: 1, totalPayout: 300 });
    expect(s.slot.machines['royal-lion']).toEqual({ spins: 2, wins: 1, totalBet: 20, totalPayout: 300, biggestWin: 300 });
    expect(b.xp).toBe(2 + 2 + 50);
    // 存档损坏 / 旧存档：补零
    expect(normalizeSlot({ spins: 'x', machines: { 'royal-lion': { spins: -3 } } })).toEqual(EMPTY_SLOT);
  });

  it('SLOT-21 成就：第一转、100 / 1000 转、第一次大奖 / 巨奖、五台都玩过、台台有奖、机器大师', () => {
    let s = normalizeStats({});
    const got = () => newAchievements(s, {});
    s = applySlotSpin(s, facts()).stats;
    expect(got()).toContain('slot_first');
    expect(got()).not.toContain('slot_all5');
    for (const id of SLOT_MACHINE_IDS) s = applySlotSpin(s, facts({ machineId: id, payout: 20, profit: 10, multiple: 2, tier: 'win' })).stats;
    expect(got()).toEqual(expect.arrayContaining(['slot_all5', 'slot_winall']));
    expect(got()).not.toContain('slot_master');
    s = applySlotSpin(s, facts({ payout: 120, profit: 110, multiple: 12, tier: 'big' })).stats;
    expect(got()).toContain('slot_big');
    expect(got()).not.toContain('slot_mega');
    for (const id of SLOT_MACHINE_IDS) s.slot.machines[id].spins = 100;
    expect(got()).toContain('slot_master');
  });

  it('SLOT-22 游客存档合并进账号：计数相加、最佳值取较大者、不合理的数字先收紧', () => {
    const guest = normalizeSlot({ spins: 10, wins: 50, bigWins: 99, biggestWin: 1e12, machines: { 'fox-fortune': { spins: 10, wins: 4, totalBet: 100, totalPayout: 80, biggestWin: 40 } } });
    const merged = mergeGuestSlot(normalizeSlot({ spins: 3, wins: 1, biggestWin: 50 }), guest, { rounds: 1000, chips: 100_000 });
    expect(merged.spins).toBe(13);
    expect(merged.wins).toBe(11); // 游客的 wins 不能超过 spins
    expect(merged.bigWins).toBe(10);
    expect(merged.biggestWin).toBe(100_000);
    expect(merged.machines['fox-fortune']).toEqual({ spins: 10, wins: 4, totalBet: 100, totalPayout: 80, biggestWin: 40 });
  });

  it('SLOT-23 失败演出（与所有模式同一个标准）：输光 = 完整版；一转输掉一半以上且至少 10 个最低下注 = 简短版；普通没中奖、中奖都不演', () => {
    const view = (balance: number, bet: number, payout: number) =>
      ({ kind: 'slot', machineId: 'royal-lion', phase: 'ready', balance, spin: { spinId: 's', bet }, outcome: { payout } }) as never;
    // 余额 3 < 最低下注 5：输光
    expect(verdictOf(slotOutcome(view(3, 250, 0))!)?.cut).toBe('full');
    // 一转前 300，押 250 没中：输掉 83%，且 ≥ 10 × 5
    expect(verdictOf(slotOutcome(view(50, 250, 0))!)?.cut).toBe('short');
    // 中了一点但比下注少，仍然净输很重：简短版
    expect(verdictOf(slotOutcome(view(70, 250, 20))!)?.cut).toBe('short');
    // 普通没中奖
    expect(verdictOf(slotOutcome(view(990, 10, 0))!)).toBeNull();
    // 中奖
    expect(verdictOf(slotOutcome(view(1200, 10, 210))!)).toBeNull();
    // 转动中不判定
    expect(slotOutcome({ kind: 'slot', machineId: 'royal-lion', phase: 'spinning', balance: 0, spin: { bet: 5 }, outcome: null } as never)).toBeNull();
  });
});

describe('老虎机：引擎不读取玩家信息', () => {
  it('SLOT-24 引擎的构造与转动只依赖机器、余额与随机数（没有等级、历史、动物、外观、VIP 的入口）', () => {
    const e = new SlotEngine('tiger-rush', 'me', 'me', 1000, seededRandom(1));
    e.open();
    const params = SlotEngine.prototype.startSpin.length;
    expect(params).toBe(2); // (bet, now)
    const keys = Object.keys(e.toState()).sort();
    expect(keys).toEqual(['balance', 'events', 'history', 'inPlay', 'lastBet', 'left', 'machineId', 'outcome', 'paid', 'phase', 'playerId', 'playerName', 'round', 'seq', 'spin'].sort());
    void EMPTY_STATS;
  });
});
