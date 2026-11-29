// 老虎机控制器：驱动引擎的节奏（转动 → 到时公开结果 → 派彩 → 可以再转），
// 与 21 点 / 百家乐的控制器同形（tick / nextWakeAt / toState / fromState / handle / getView）：
// 浏览器（游客本地）与服务器（登录玩家）共用；状态可以 JSON 保存，任何一台服务器都能接手。
// 规则、随机数与结果全部在 SlotEngine；这里只决定“什么时候走下一步”。
import type { PlayerProfile } from '../player/profile';
import { cryptoRandom, type RNG } from '../utils/random';
import { SlotEngine, SlotError, type SlotEngineState } from './engine';
import { SLOT_HOST_ID, type SlotCommand, type SlotEconomy, type SlotMachineId, type SlotSpinFacts, type SlotView } from './types';

export interface SlotOptions {
  machineId: SlotMachineId;
  player: { id: string; profile: PlayerProfile };
  economy?: SlotEconomy;
  /** 开始时的虚拟金币（profile：读取持久金币；table：练习用的金币） */
  chips: number;
  /** 补给时补到多少（table 模式） */
  refillTo?: number;
  host: { profile: PlayerProfile; trait: string };
  rng?: RNG;
  autoRun?: boolean;
  /** 节奏倍率（测试用：0 = 立即） */
  pace?: number;
}

export interface SlotHooks {
  /** 持久金币 / 账号筹码的真实余额（转动之前核对：同一账号可能在别的牌桌上刚押过） */
  balanceOf?: (playerId: string) => number | null;
  /** 金币不够最低下注时补充：返回补充后的数额；文字 = 不允许的原因；null = 暂时不能补充 */
  refill?: (playerId: string, tableChips: number) => number | string | null;
  refillsLeft?: (playerId: string) => number | null;
  /** 一转结算（每转恰好一次；转动途中离开的在离开时另外结算） */
  onRound?: (facts: SlotSpinFacts) => void;
}

export type SlotPending = { kind: 'reveal'; at: number };

interface Opts {
  machineId: SlotMachineId;
  economy: SlotEconomy;
  refillTo: number;
  pace: number;
}

export interface SlotState {
  kind: 'slot';
  engine: SlotEngineState;
  pending: SlotPending | null;
  opts: Opts;
  host: { profile: PlayerProfile; trait: string };
  player: { id: string; profile: PlayerProfile };
}

export class SlotController {
  engine: SlotEngine;
  hooks: SlotHooks = {};
  private pending: SlotPending | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;
  private autoRun: boolean;
  private listeners = new Set<() => void>();
  private opts: Opts;
  private clock = 0;
  readonly host: { profile: PlayerProfile; trait: string };
  readonly player: { id: string; profile: PlayerProfile };

  constructor(o: SlotOptions) {
    this.opts = { machineId: o.machineId, economy: o.economy ?? 'table', refillTo: o.refillTo ?? 500, pace: o.pace ?? 1 };
    this.autoRun = o.autoRun ?? true;
    this.host = o.host;
    this.player = o.player;
    this.engine = new SlotEngine(o.machineId, o.player.id, o.player.profile.name, o.chips, o.rng ?? cryptoRandom);
  }

  // ───────────── 运行 ─────────────

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private notify() {
    for (const fn of [...this.listeners]) fn();
  }
  private now() {
    return Math.max(Date.now(), this.clock);
  }

  start() {
    if (this.engine.phase === 'idle') this.engine.open();
    this.syncWallet();
    this.notify();
  }

  stop() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.listeners.clear();
  }

  private schedule(at: number) {
    this.pending = { kind: 'reveal', at };
    this.arm();
  }

  private arm() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const p = this.pending;
    if (!this.autoRun || this.stopped || !p) return;
    this.timer = setTimeout(
      () => {
        this.timer = null;
        if (this.pending === p) this.tick(Math.max(Date.now(), p.at));
      },
      Math.max(0, p.at - Date.now()),
    );
  }

  nextWakeAt(): number | null {
    return this.stopped ? null : (this.pending?.at ?? null);
  }

  tick(now = Date.now()): boolean {
    const p = this.pending;
    if (this.stopped || !p || p.at > now) return false;
    this.clock = now;
    try {
      this.pending = null;
      this.finishSpin();
    } finally {
      this.clock = 0;
    }
    return true;
  }

  /** 到了公开的时刻：公开结果、派彩、结算，然后马上可以再转 */
  private finishSpin() {
    const e = this.engine;
    if (e.phase !== 'spinning') return;
    e.reveal();
    const facts = e.facts();
    if (facts && !e.left) this.hooks.onRound?.(facts);
    e.open();
    this.notify();
  }

  // ───────────── 玩家命令 ─────────────

  /** round：命令针对第几转（view.round）；过期 / 重复的转动请求一律拒绝 */
  handle(playerId: string, cmd: SlotCommand, ref: { round?: number } = {}): string | null {
    const e = this.engine;
    if (playerId !== e.playerId || e.left) return '你不在这台机器前';
    if (!cmd || typeof cmd !== 'object') return '无效操作';
    try {
      switch (cmd.type) {
        case 'spin': {
          if (ref.round !== undefined && ref.round !== e.round) return '这一转已经开始了';
          if (e.phase !== 'ready') return e.phase === 'spinning' ? '正在转动，请等这一转结束' : '现在不能转动';
          this.syncWallet();
          const spin = e.startSpin(cmd.bet, this.now());
          this.schedule(this.revealTime(spin));
          this.notify();
          return null;
        }
        case 'stop': {
          if (e.phase !== 'spinning') return null;
          if (e.quickStop(this.now()) && e.spin) this.schedule(this.revealTime(e.spin));
          this.notify();
          return null;
        }
        case 'rebuy': {
          if (e.phase !== 'ready') return '现在不能执行这个操作';
          this.syncWallet();
          if (e.balance >= e.minBet) return '虚拟金币还够，不需要补充';
          const next = this.hooks.refill ? this.hooks.refill(playerId, this.opts.refillTo) : this.opts.economy === 'profile' ? null : this.opts.refillTo;
          if (typeof next === 'string') return next;
          if (next === null) return '暂时无法补充虚拟金币';
          e.refilled(next);
          this.notify();
          return null;
        }
        default:
          return '无效操作';
      }
    } catch (err) {
      if (err instanceof SlotError) return err.message;
      console.error('[老虎机] 处理操作出错', err);
      return '机器暂时无法继续';
    }
  }

  /** 安排公开结果的时刻（测试可以用 pace 加快；正式运行 pace = 1，就是 revealAt） */
  private revealTime(s: { startedAt: number; revealAt: number }) {
    return s.startedAt + (s.revealAt - s.startedAt) * this.opts.pace;
  }

  /** 转动之前核对真实余额（持久金币 / 账号筹码） */
  private syncWallet() {
    const real = this.hooks.balanceOf?.(this.engine.playerId);
    if (typeof real === 'number' && !this.engine.inRound()) this.engine.setBalance(real);
  }

  /** 转动途中离开：结果已经确定，按真实结果结算一次（不能靠离开逃掉输的那一注） */
  leaveFacts(): SlotSpinFacts | null {
    const e = this.engine;
    if (e.left || e.phase !== 'spinning') return null;
    return e.facts();
  }

  /** 离开机器（之后不再接受命令、不再结算） */
  leave() {
    this.engine.leave();
    this.pending = null;
    this.arm();
    this.notify();
  }

  /** 断线 / 重新连接：单人机器不需要等人，转动照常按时公开、结算（重新连上后看到的就是权威结果） */
  setConnected(_playerId: string, _connected: boolean) {}

  /** 房间系统移除玩家（离开 / 超时）：调用者先用 leaveFacts 结算 */
  removePlayer(playerId: string) {
    if (playerId === this.engine.playerId) this.leave();
  }

  /** 正在转动的下注（同一账号在别处下注时扣除） */
  heldBy(playerId: string): number {
    return playerId === this.engine.playerId && this.engine.inRound() ? this.engine.inPlay : 0;
  }

  betweenRounds(): boolean {
    return !this.engine.inRound();
  }

  // ───────────── 保存 / 恢复 / 视图 ─────────────

  toState(): SlotState {
    return { kind: 'slot', engine: this.engine.toState(), pending: this.pending, opts: { ...this.opts }, host: this.host, player: this.player };
  }

  static fromState(s: SlotState, extra: Pick<SlotOptions, 'autoRun' | 'rng'> = {}): SlotController {
    const c = new SlotController({
      machineId: s.opts.machineId,
      player: s.player,
      economy: s.opts.economy,
      chips: s.engine.balance,
      refillTo: s.opts.refillTo,
      host: s.host,
      pace: s.opts.pace,
      autoRun: extra.autoRun ?? false,
      rng: extra.rng,
    });
    c.engine = SlotEngine.fromState(s.engine, extra.rng ?? cryptoRandom);
    c.pending = s.pending;
    c.arm();
    return c;
  }

  /** 发给玩家的视图：转动途中只有停止位置（转轮朝它停下），中奖与派彩在公开之后才有 */
  getView(viewerId: string): SlotView {
    const e = this.engine;
    const revealed = e.phase === 'result' || e.phase === 'payout' || e.phase === 'round-end' || (e.phase === 'ready' && e.paid);
    return {
      kind: 'slot',
      viewerId,
      machineId: e.machine.id,
      round: e.round,
      phase: e.phase,
      economy: this.opts.economy,
      refillsLeft: this.hooks.refillsLeft?.(viewerId) ?? null,
      balance: e.balance,
      inPlay: e.inPlay,
      lastBet: e.lastBet,
      spin: e.spin ? { ...e.spin, stops: [...e.spin.stops] } : null,
      outcome: revealed && e.outcome ? (JSON.parse(JSON.stringify(e.outcome)) as SlotView['outcome']) : null,
      host: { profile: this.host.profile, trait: this.host.trait },
      player: { id: this.player.id, name: this.player.profile.name, profile: this.player.profile },
      history: e.history.slice(-20).map((h) => ({ ...h })),
      events: e.events.map((x) => ({ ...x })),
      serverTime: Date.now(),
    };
  }
}

export { SLOT_HOST_ID };
