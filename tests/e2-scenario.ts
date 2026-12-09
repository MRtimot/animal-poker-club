// Phase 7.2.3.4-e E2：进程内模拟场景（不是真实多人测试）。
// 用 RoomServer 与假连接（每个连接是一个“测试客户端”）跑一遍会产生服务器提示的操作，记录每个客户端收到的带文字的消息。
// E2 修改服务器之前先跑一次，把结果存成 tests/fixtures/e2-baseline.json；E2 之后再跑，去掉 code / params / sys 后必须逐字相同
// （文字、条数、顺序、接收人都不变）。这里不判断对错，只负责产生与记录。
import { openDatabase } from '../server/db/database';
import { AccountService } from '../server/account/accounts';
import { RoomServer } from '../server/rooms';
import { DEFAULT_ANIMAL } from '../src/core/player/profile';
import { REFILLS_PER_DAY, refillDay } from '../src/core/refill';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(cond: () => boolean, ms = 6000, what = '') {
  const t = Date.now();
  while (!cond()) {
    if (Date.now() - t > ms) throw new Error('等待超时 ' + what);
    await wait(5);
  }
}

/** 一个模拟客户端收到的全部原始消息（JSON 往返后，与线上收到的字节内容相同） */
export class SimClient {
  raw: any[] = [];
  room: any = null;
  bj: any = null;
  bac: any = null;
  slot: any = null;
  view: any = null;
  playerId = '';
  sessionId = '';
  closed = false;
  h!: ReturnType<RoomServer['connect']>;
  constructor(
    private srv: RoomServer,
    public label: string,
    public name: string,
    private userId: string | null = null,
  ) {
    this.open();
  }
  open() {
    this.h = this.srv.connect(
      {
        send: (m) => {
          const x = JSON.parse(JSON.stringify(m));
          this.raw.push(x);
          if (x.t === 'welcome') (this.playerId = x.playerId), (this.sessionId = x.sessionId);
          if (x.t === 'room') this.room = x.room;
          if (x.t === 'state') this.view = x.view;
          if (x.t === 'bjState') this.bj = x.view;
          if (x.t === 'bacState') this.bac = x.view;
          if (x.t === 'slotState') this.slot = x.view;
        },
        close: () => void (this.closed = true),
      },
      { userId: this.userId },
    );
  }
  send(m: unknown) {
    this.h.onMessage(typeof m === 'string' ? m : JSON.stringify(m));
  }
  async hello(sessionId?: string) {
    this.playerId = '';
    this.send({ t: 'hello', sessionId, profile: { name: this.name, animal: DEFAULT_ANIMAL, level: 1 } });
    await until(() => !!this.playerId, 6000, this.label + ' hello');
    return this;
  }
  drop() {
    this.h.onClose();
  }
  async reconnect() {
    this.open();
    await this.hello(this.sessionId);
  }
}

/** 房间代码是随机的：记录时换成 <CODE> */
const CODE = /(?<![A-Za-z0-9])[A-HJ-NP-Z2-9]{6}(?![A-Za-z0-9])/g;
const norm = (s: string) => s.replace(CODE, '<CODE>');

/** 一条带文字的消息 → 记录行（不含 code / params / sys：这几个字段由 E2 新增，另外检查） */
export function textLine(m: any): string | null {
  switch (m.t) {
    case 'error':
      return `error|${norm(m.message)}`;
    case 'ack':
      return m.ok ? null : `ack|${norm(m.message ?? '')}${m.duplicate ? '|duplicate' : ''}`;
    case 'notice':
      return `notice|${m.kind}|${m.message}`;
    case 'chat':
      return m.message.kind === 'system' ? `system|${norm(m.message.text)}` : null;
    case 'chatHistory':
      return `history|${m.messages.filter((c: any) => c.kind === 'system').map((c: any) => norm(c.text)).join(' ¦ ')}`;
    default:
      return null;
  }
}

export type Transcript = Record<string, string[]>;
export interface ScenarioResult {
  transcript: Transcript;
  clients: SimClient[];
}

const SET = { maxPlayers: 4, startingChips: 1000, smallBlind: 10, bigBlind: 20, turnSeconds: 30 };

/** Date.now 可以快进（只在这个场景里；结束时恢复） */
function clock() {
  const real = Date.now;
  let skew = 0;
  Date.now = () => real.call(Date) + skew;
  return { later: (ms: number) => void (skew += ms), restore: () => void (Date.now = real) };
}

export function transcriptOf(clients: SimClient[]): Transcript {
  const out: Transcript = {};
  for (const c of clients) out[c.label] = c.raw.map(textLine).filter((x): x is string => x !== null);
  return out;
}
/** 最近一次场景的客户端（场景中途失败时用来查看已经收到的消息） */
export let lastClients: SimClient[] = [];

export async function runScenario(): Promise<ScenarioResult> {
  const time = clock();
  const db = openDatabase(':memory:');
  const accounts = new AccountService(db);
  const { userId } = accounts.loginWithIdentity({ provider: 'dev', subject: 'e2', name: '测试' });
  const srv = new RoomServer({ pace: 0.01, turnTimeMs: 600_000, disconnectGraceMs: 20, lobbyGraceMs: 150, hostGraceMs: 150, accounts });
  clearInterval((srv as any).sweepTimer);
  const sweep = async () => {
    (srv as any).sweep();
    await wait(60);
  };
  const clients: SimClient[] = [];
  const mk = (label: string, name: string, uid: string | null = null) => {
    const c = new SimClient(srv, label, name, uid);
    clients.push(c);
    return c;
  };
  const step = async (c: SimClient, m: unknown) => {
    c.send(m);
    await wait(30);
  };
  try {
    // —— 连接层 ——
    const raw = mk('raw', '无名');
    await step(raw, { t: 'createRoom', settings: SET }); // 还没有 hello
    await step(raw, '{bad json');

    const A = await mk('A', '主持人').hello();
    const B = await mk('B', '小橘').hello();
    const C = await mk('C', 'Bob').hello();
    const D = await mk('D', '迟到者').hello();

    // —— 不在房间里 ——
    await step(A, { t: 'joinRoom', code: 'zz' });
    await step(A, { t: 'joinRoom', code: 'ABCDEF' });
    await step(A, { t: 'startGame' });
    await step(A, { t: 'action', action: { type: 'fold' }, actionId: 'n1' });
    await step(A, { t: 'createRoom', settings: { ...SET, maxPlayers: 99 } });
    await step(A, { t: 'startSolo', settings: {} });

    // 限流按每条连接 10 秒计数：每段操作前把服务器时间往前拨 11 秒（限流部分除外）
    const gap = () => time.later(11_000);
    gap();
    // —— 房间 1（德州） ——
    await step(A, { t: 'createRoom', settings: SET });
    await until(() => !!A.room, 6000, 'room1');
    const code1 = A.room.code;
    await step(B, { t: 'joinRoom', code: code1 });
    await step(C, { t: 'joinRoom', code: code1 });
    await step(B, { t: 'startGame' });
    await step(B, { t: 'addAI', personality: 'smartCat', difficulty: 'easy' });
    await step(B, { t: 'setMode', gameMode: 'baccarat' });
    await step(B, { t: 'removeMember', id: C.playerId });
    await step(B, { t: 'backToLobby' });
    await step(B, { t: 'restartSolo' });
    await step(A, { t: 'startGame' }); // 还有玩家没有准备：小橘、Bob
    await step(A, { t: 'setMode', gameMode: 'slot-machine' });
    await step(A, { t: 'setMode', gameMode: 'blackjack-21' });
    await step(A, { t: 'setMode', gameMode: 'texas-holdem' });
    await step(A, { t: 'backToLobby' });
    await step(A, { t: 'addAI', personality: 'aggressiveFox', difficulty: 'easy' });
    await step(D, { t: 'joinRoom', code: code1 }); // 房间已满（4 人）
    await step(A, { t: 'addAI', personality: 'crazyFrog', difficulty: 'easy' }); // 房间已满
    gap();
    const ai = A.room.members.find((m: any) => m.isAI);
    await step(A, { t: 'removeMember', id: ai.id });
    await step(A, { t: 'removeMember', id: C.playerId });
    // 断线、重新连接、长时间离线被移出、再加入
    B.drop();
    await wait(80);
    await B.reconnect();
    await wait(40);
    B.drop();
    await wait(200);
    await sweep();
    await B.reconnect();
    await wait(40);
    await step(B, { t: 'joinRoom', code: code1 });
    // 开局
    await step(A, { t: 'ready', ready: true });
    await step(B, { t: 'ready', ready: true });
    await step(A, { t: 'startGame' });
    await until(() => !!A.view, 6000, 'texas view');
    gap();
    await step(A, { t: 'action', action: { type: 'bogus' }, actionId: 'x1' });
    await step(A, { t: 'action', action: { type: 'fold' }, actionId: 'x2', hand: 999 });
    await step(A, { t: 'action', action: { type: 'fold' }, actionId: 'x2', hand: 999 }); // 重复
    await step(A, { t: 'action', action: { type: 'fold' }, hand: 999 }); // 没有 actionId：error
    await step(D, { t: 'joinRoom', code: code1 }); // 游戏已经开始
    await step(A, { t: 'addAI', personality: 'smartCat', difficulty: 'easy' });
    await step(A, { t: 'removeMember', id: B.playerId });
    await step(A, { t: 'setMode', gameMode: 'baccarat' });
    await step(A, { t: 'startGame' });
    await step(A, { t: 'backToLobby' });
    await step(A, { t: 'restartSolo' });
    await step(A, { t: 'bj', cmd: { type: 'hit' }, actionId: 'x3', round: 0 });
    await step(A, { t: 'bac', cmd: { type: 'deal' }, actionId: 'x4', round: 0 });
    await step(A, { t: 'slot', cmd: { type: 'spin', bet: 10 }, actionId: 'x5', round: 0 });
    // 房主离开：离开 + 新房主
    await step(A, { t: 'leaveRoom' });

    gap();
    // —— 房间 2（21 点） ——
    await step(A, { t: 'createRoom', settings: { ...SET, gameMode: 'blackjack-21' } });
    await until(() => !!A.room && A.room.code !== code1, 6000, 'room2');
    const code2 = A.room.code;
    await step(B, { t: 'joinRoom', code: code2 });
    await step(A, { t: 'ready', ready: true });
    await step(B, { t: 'ready', ready: true });
    await step(A, { t: 'startGame' });
    await until(() => !!A.bj && A.bj.phase === 'betting', 6000, 'bj betting');
    const r2 = () => A.bj.round;
    await step(A, { t: 'bj', cmd: { type: 'bet', amount: 1 }, actionId: 'b1', round: r2() });
    await step(A, { t: 'bj', cmd: { type: 'bet', amount: 99_999_999 }, actionId: 'b2', round: r2() });
    await step(A, { t: 'bj', cmd: { type: 'bet', amount: 15.5 }, actionId: 'b3', round: r2() });
    await step(A, { t: 'bj', cmd: { type: 'hit' }, actionId: 'b4', round: r2(), token: A.bj.token });
    await step(A, { t: 'bj', cmd: { type: 'bet', amount: 50 }, actionId: 'b5', round: 999 });
    await step(A, { t: 'bj', cmd: { type: 'bet', amount: 50 }, actionId: 'b6' });
    await step(A, { t: 'bj', cmd: { type: 'rebuy' }, actionId: 'b7', round: r2() });
    await step(A, { t: 'bj', cmd: { type: 'bet', amount: 1 }, actionId: 'b1', round: r2() }); // 重复
    await step(A, { t: 'bj', cmd: { type: 'bet', amount: 1 }, round: r2() }); // 没有 actionId：error
    await step(A, { t: 'backToLobby' });
    await step(A, { t: 'leaveRoom' });
    await step(B, { t: 'leaveRoom' });

    gap();
    // —— 房间 3（百家乐） ——
    await step(A, { t: 'createRoom', settings: { ...SET, gameMode: 'baccarat' } });
    await until(() => !!A.room && A.room.code !== code2, 6000, 'room3');
    const code3 = A.room.code;
    await step(B, { t: 'joinRoom', code: code3 });
    await step(A, { t: 'ready', ready: true });
    await step(B, { t: 'ready', ready: true });
    await step(A, { t: 'startGame' });
    await until(() => !!A.bac && A.bac.phase === 'betting', 6000, 'bac betting');
    const r3 = () => A.bac.round;
    await step(A, { t: 'bac', cmd: { type: 'bet', bets: { foo: 10 } }, actionId: 'c1', round: r3() });
    await step(A, { t: 'bac', cmd: { type: 'bet', bets: { player: 1 } }, actionId: 'c2', round: r3() });
    await step(A, { t: 'bac', cmd: { type: 'bet', bets: {} }, actionId: 'c3', round: r3() });
    await step(A, { t: 'bac', cmd: { type: 'bet', bets: { player: 99_999_999 } }, actionId: 'c4', round: r3() });
    await step(A, { t: 'bac', cmd: { type: 'bet', bets: { player: 'x' } }, actionId: 'c5', round: r3() });
    await step(A, { t: 'bac', cmd: { type: 'bet', bets: { player: 50 } }, actionId: 'c6', round: 999 });
    await step(A, { t: 'bac', cmd: { type: 'rebuy' }, actionId: 'c7', round: r3() });
    await step(A, { t: 'leaveRoom' });
    await step(B, { t: 'leaveRoom' });

    gap();
    // —— 单人练习房的欢迎语（游客） ——
    const solo = { startingChips: 1000, smallBlind: 10, bigBlind: 20 };
    await step(C, { t: 'startSolo', settings: { ...solo, opponents: [{ personality: 'smartCat', difficulty: 'easy' }] } });
    await step(C, { t: 'startSolo', settings: { ...solo, opponents: [], blackjack: { dealer: 'auto', tier: 'mid' } } });
    await step(C, { t: 'startSolo', settings: { ...solo, opponents: [], baccarat: { dealer: 'auto', tier: 'high' } } });
    await step(C, { t: 'leaveRoom' });

    // —— 老虎机（登录玩家）：欢迎语、下注检查的 4 条、补给 ——
    const S = await mk('S', '转转', userId).hello();
    await step(S, { t: 'startSolo', settings: { ...solo, opponents: [], slot: { machine: 'royal-lion' } } });
    await until(() => !!S.slot && S.slot.phase === 'ready', 6000, 'slot ready');
    const rs = () => S.slot.round;
    await step(S, { t: 'slot', cmd: { type: 'spin', bet: 1.5 }, actionId: 's1', round: rs() });
    await step(S, { t: 'slot', cmd: { type: 'spin', bet: 0 }, actionId: 's2', round: rs() });
    await step(S, { t: 'slot', cmd: { type: 'spin', bet: 7 }, actionId: 's3', round: rs() });
    await step(S, { t: 'slot', cmd: { type: 'spin', bet: 10 }, actionId: 's4', round: rs() + 5 });
    await step(S, { t: 'slot', cmd: { type: 'rebuy' }, actionId: 's5', round: rs() });
    await step(S, { t: 'slot', cmd: { type: 'bogus' }, actionId: 's6', round: rs() });
    db.prepare('UPDATE player_progress SET virtual_chips = 3, refill_day = ?, refill_used = ? WHERE user_id = ?').run(refillDay(), REFILLS_PER_DAY, userId);
    await step(S, { t: 'slot', cmd: { type: 'spin', bet: 5 }, actionId: 's7', round: rs() });
    await step(S, { t: 'slot', cmd: { type: 'rebuy' }, actionId: 's8', round: rs() });
    await step(S, { t: 'slot', cmd: { type: 'spin', bet: 1.5 }, actionId: 's1', round: rs() }); // 重复
    await step(S, { t: 'leaveRoom' });

    gap();
    // —— 房间 4：等人太久，按时关闭 ——
    await step(A, { t: 'createRoom', settings: SET });
    await until(() => !!A.room && A.room.code !== code3, 6000, 'room4');
    const code4 = A.room.code;
    await step(B, { t: 'joinRoom', code: code4 });
    time.later(121 * 60_000);
    await sweep();
    await step(D, { t: 'joinRoom', code: code4 });

    // —— 限流 ——
    const E = await mk('E', '手快').hello();
    for (let i = 0; i < 16; i++) E.send({ t: 'action', action: { type: 'fold' }, actionId: 'r' + i });
    E.send({ t: 'action', action: { type: 'fold' } });
    await wait(60);
    const F = await mk('F', '刷屏').hello();
    for (let i = 0; i < 125; i++) F.send({ t: 'ping', time: i });
    await wait(60);
  } finally {
    time.restore();
    srv.dispose();
    lastClients = clients;
  }
  return { transcript: transcriptOf(clients), clients };
}
