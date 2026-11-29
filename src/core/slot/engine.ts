// 老虎机引擎：权威的状态机与结算（纯逻辑，不含计时器 / 网络 / 界面），五台机器共用。
// 转动时：校验下注 → 扣下注 → 随机数决定每一列的停止位置 → 按规则算出中奖与派彩（结果在这一刻就确定了）。
// 之后的“转轮转动、依次停下”只是把已经确定的结果演出来：动画、跳过、快速停止、断线、刷新都不可能改变结果。
// 随机数只用 crypto.getRandomValues（cryptoRandom，没有就报错）；引擎读不到玩家等级、历史、连胜连败、动物或外观。
import { cryptoRandom, randomId, type RNG } from '../utils/random';
import { SlotError, betError, evaluateSpin } from './evaluate';
import { machineById } from './machines';
import { revealDelay } from './timing';
import {
  SLOT_TRANSITIONS,
  type MachineConfig,
  type SlotEvent,
  type SlotEventBody,
  type SlotHistoryEntry,
  type SlotMachineId,
  type SlotPhase,
  type SlotSpinFacts,
  type SpinOutcome,
  type SpinRecord,
} from './types';

export { SlotError };

const HISTORY = 30;
const EVENTS = 40;

export interface SlotEngineState {
  machineId: SlotMachineId;
  phase: SlotPhase;
  round: number;
  playerId: string;
  playerName: string;
  balance: number;
  inPlay: number;
  lastBet: number;
  left: boolean;
  spin: SpinRecord | null;
  /** 这一转的完整结果（转动开始时就算好了；视图在公开之前不包含它） */
  outcome: SpinOutcome | null;
  /** 派彩是否已经入账 */
  paid: boolean;
  history: SlotHistoryEntry[];
  events: SlotEvent[];
  seq: number;
}

export class SlotEngine {
  readonly machine: MachineConfig;
  phase: SlotPhase = 'idle';
  round = 0;
  balance: number;
  inPlay = 0;
  lastBet: number;
  left = false;
  spin: SpinRecord | null = null;
  outcome: SpinOutcome | null = null;
  paid = false;
  history: SlotHistoryEntry[] = [];
  events: SlotEvent[] = [];
  private seq = 0;

  constructor(
    machineId: SlotMachineId,
    readonly playerId: string,
    readonly playerName: string,
    balance: number,
    private rng: RNG = cryptoRandom,
  ) {
    this.machine = machineById(machineId);
    this.balance = Math.max(0, Math.floor(balance));
    this.lastBet = this.machine.bets[0];
  }

  get minBet() {
    return this.machine.bets[0];
  }

  private go(next: SlotPhase) {
    if (!SLOT_TRANSITIONS[this.phase].includes(next)) throw new Error(`老虎机状态不能从 ${this.phase} 跳到 ${next}`);
    this.phase = next;
  }

  private emit(e: SlotEventBody) {
    this.events.push({ ...e, seq: ++this.seq } as SlotEvent);
    if (this.events.length > EVENTS) this.events.splice(0, this.events.length - EVENTS);
  }

  /** 可以转动（创建之后 / 一转结束之后） */
  open() {
    this.go('ready');
    this.emit({ type: 'ready', round: this.round });
  }

  canSpin(): boolean {
    return this.phase === 'ready' && !this.left && this.balance >= this.minBet;
  }

  /**
   * 转动：下注无效 / 余额不够 / 不在可以转动的阶段都抛 SlotError，余额不变。
   * 成功时扣下注，随机数决定停止位置，结果当场算好（还不公开）。
   */
  startSpin(bet: number, now: number): SpinRecord {
    if (this.left) throw new SlotError('你已经离开这台机器');
    if (this.phase !== 'ready') throw new SlotError(this.phase === 'spinning' ? '正在转动，请等这一转结束' : '现在不能转动');
    const err = betError(this.machine, bet, this.balance);
    if (err) throw new SlotError(err);
    // 停止位置：每一列独立、均匀（加密随机数）
    const stops = this.machine.strips.map((strip) => {
      const x = Math.floor(this.rng() * strip.length);
      if (!Number.isInteger(x) || x < 0 || x >= strip.length) throw new Error('随机数超出范围');
      return x;
    });
    const outcome = evaluateSpin(this.machine, stops, bet);
    this.go('spinning');
    this.round++;
    this.balance -= bet;
    this.inPlay = bet;
    this.lastBet = bet;
    this.outcome = outcome;
    this.paid = false;
    const spin: SpinRecord = { spinId: randomId(12), round: this.round, bet, stops, startedAt: now, revealAt: now + revealDelay(this.machine, outcome.grid), quick: false };
    this.spin = spin;
    this.emit({ type: 'spin', spinId: spin.spinId, round: spin.round, bet, stops: [...stops], startedAt: spin.startedAt, revealAt: spin.revealAt });
    return spin;
  }

  /** 快速停止：只把公开的时刻提前（结果早就确定了） */
  quickStop(now: number): boolean {
    const s = this.spin;
    if (this.phase !== 'spinning' || !s || s.quick) return false;
    const at = Math.max(now, s.startedAt + this.machine.timing.quickStop);
    if (at >= s.revealAt) return false;
    s.revealAt = at;
    s.quick = true;
    this.emit({ type: 'quickStop', spinId: s.spinId, revealAt: at });
    return true;
  }

  /** 公开结果 → 派彩入账 → 这一转结束（三步按顺序，每一步都按状态表检查） */
  reveal() {
    const o = this.outcome;
    const s = this.spin;
    if (this.phase !== 'spinning' || !o || !s) throw new Error('没有正在进行的转动');
    this.go('result');
    this.emit({ type: 'result', spinId: s.spinId, payout: o.payout, multiple: o.multiple, tier: o.tier, wins: o.wins.length });
    this.go('payout');
    this.balance += o.payout;
    this.inPlay = 0;
    this.paid = true;
    this.emit({ type: 'payout', spinId: s.spinId, amount: o.payout, profit: o.payout - s.bet });
    this.go('round-end');
    this.history.push({ spinId: s.spinId, round: s.round, bet: s.bet, payout: o.payout, tier: o.tier });
    if (this.history.length > HISTORY) this.history.splice(0, this.history.length - HISTORY);
    this.emit({ type: 'roundEnd', spinId: s.spinId });
  }

  /** 这一转的结算事实（一转结束后；或者转动途中离开时按真实结果结算） */
  facts(): SlotSpinFacts | null {
    const o = this.outcome;
    const s = this.spin;
    if (!o || !s) return null;
    return { spinId: s.spinId, machineId: this.machine.id, bet: s.bet, payout: o.payout, profit: o.payout - s.bet, multiple: o.multiple, tier: o.tier, scatters: o.scatters };
  }

  inRound(): boolean {
    return this.phase === 'spinning' || this.phase === 'result' || this.phase === 'payout';
  }

  /** 核对持久金币 / 补给后的余额（只能在没有转动的时候） */
  setBalance(n: number) {
    if (this.inRound()) return;
    this.balance = Math.max(0, Math.floor(n));
  }

  refilled(n: number) {
    this.setBalance(n);
    this.emit({ type: 'refill', balance: this.balance });
  }

  /** 离开：转动途中离开时结果照常（调用者先用 facts() 结算） */
  leave() {
    this.left = true;
  }

  toState(): SlotEngineState {
    return {
      machineId: this.machine.id,
      phase: this.phase,
      round: this.round,
      playerId: this.playerId,
      playerName: this.playerName,
      balance: this.balance,
      inPlay: this.inPlay,
      lastBet: this.lastBet,
      left: this.left,
      spin: this.spin ? { ...this.spin, stops: [...this.spin.stops] } : null,
      outcome: this.outcome ? (JSON.parse(JSON.stringify(this.outcome)) as SpinOutcome) : null,
      paid: this.paid,
      history: this.history.map((h) => ({ ...h })),
      events: this.events.map((e) => ({ ...e })),
      seq: this.seq,
    };
  }

  static fromState(s: SlotEngineState, rng: RNG = cryptoRandom): SlotEngine {
    const e = new SlotEngine(s.machineId, s.playerId, s.playerName, s.balance, rng);
    e.phase = s.phase;
    e.round = s.round;
    e.inPlay = s.inPlay;
    e.lastBet = s.lastBet;
    e.left = s.left;
    e.spin = s.spin ? { ...s.spin, stops: [...s.spin.stops] } : null;
    e.outcome = s.outcome ? (JSON.parse(JSON.stringify(s.outcome)) as SpinOutcome) : null;
    e.paid = s.paid;
    e.history = s.history.map((h) => ({ ...h }));
    e.events = s.events.map((x) => ({ ...x }));
    e.seq = s.seq;
    return e;
  }
}
