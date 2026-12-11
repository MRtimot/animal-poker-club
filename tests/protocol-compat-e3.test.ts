// Phase 7.2.3.4-e E3：兼容性测试（E1 客户端兼容层 + E2 服务器消息代码）。
// 环境：本机 Node，用 server/index.ts 的 createServer 在 localhost 上开一个真正的 WebSocket 服务器（ws 库），
// 房间存储用进程内的 MemoryHub（不连接 Redis / Upstash）。客户端是测试里的 ws 连接 + 客户端的显示函数。
// 这些是模拟测试：本机回环网络，不是真实网络环境；两个“玩家”是测试代码，不是真人。
//
// E3-04 未知代码与异常参数（客户端解析 + 显示）
// E3-05 WebSocket 生命周期（正常连接、主动断开、网络中断、重连、断线期间房间变化、新旧格式混合、重复、迟到的消息）
// E3-06 中英文玩家同房（两个连接，各自按自己的语言显示同一批服务器消息）
// E3-07 房间关闭与正常通知（显示方式与翻译）
// E3-08 系统聊天安全（经过真实 WebSocket 伪造）
// E3-01 / E3-02 的跨版本部分由 tests/e3/*.ts 在 git worktree 检出的旧版本里运行（见报告）
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import WebSocket from 'ws';

const g = globalThis as any;
const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 };
};
g.window ??= globalThis;
g.addEventListener ??= () => {};
g.removeEventListener ??= () => {};
g.localStorage ??= mem();
g.sessionStorage ??= mem();

import { createServer } from '../server/index';
import { MemoryHub } from '../server/store';
import { EXPIRY_MESSAGE } from '../server/roomLifetime';
import { parseServerMessage } from '../src/net/validate';
import { describeServerMessage, noticeText, toastKind } from '../src/ui/common/serverText';
import { systemChatText } from '../src/ui/common/systemChat';
import { quickChatText } from '../src/ui/common/gameText';
import { localizeDialogue } from '../src/i18n/dialogue';
import { MSG_REGISTRY } from '../src/ui/common/messageRegistry';
import { DEFAULT_ANIMAL } from '../src/core/player/profile';
import { PROTOCOL_VERSION } from '../src/core/protocol';

const ROOT = path.join(__dirname, '..');
const read = (f: string) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const HAN = /[一-鿿]/;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(cond: () => boolean, ms = 6000, what = '') {
  const t = Date.now();
  while (!cond()) {
    if (Date.now() - t > ms) throw new Error('等待超时 ' + what);
    await wait(5);
  }
}

let srv: Awaited<ReturnType<typeof createServer>>;
beforeAll(async () => {
  srv = await createServer(0, { pace: 0.02, turnTimeMs: 400, disconnectGraceMs: 30, lobbyGraceMs: 60_000, hostGraceMs: 60_000, store: new MemoryHub().store('e3'), devLogin: false, google: null });
});
afterAll(async () => {
  await srv.close();
});

/** 一个通过真实 WebSocket 连接的测试客户端；raw = 收到的原始字符串（逐字节），msgs = E1 客户端解析后的消息 */
class WsClient {
  ws!: WebSocket;
  raw: string[] = [];
  msgs: any[] = [];
  sessionId = '';
  playerId = '';
  room: any = null;
  constructor(public name: string) {}
  async connect(sessionId?: string) {
    this.ws = new WebSocket(`ws://localhost:${srv.port}/ws`);
    this.ws.on('message', (d) => {
      const s = d.toString();
      this.raw.push(s);
      const m = parseServerMessage(s) as any;
      expect(m, s).not.toBeNull();
      this.msgs.push(m);
      if (m.t === 'welcome') (this.sessionId = m.sessionId), (this.playerId = m.playerId);
      if (m.t === 'room') this.room = m.room;
    });
    await new Promise<void>((r) => this.ws.on('open', () => r()));
    this.playerId = '';
    this.send({ t: 'hello', sessionId, profile: { name: this.name, animal: DEFAULT_ANIMAL } });
    await until(() => !!this.playerId, 6000, this.name);
    return this;
  }
  send(m: unknown) {
    this.ws.send(typeof m === 'string' ? m : JSON.stringify(m));
  }
  /** 主动断开（发送关闭帧） */
  close() {
    this.ws.close();
  }
  /** 网络中断（不发关闭帧，直接断掉 TCP） */
  cut() {
    this.ws.terminate();
  }
  sys() {
    return this.msgs.filter((m) => m.t === 'chat' && m.message.kind === 'system').map((m) => m.message);
  }
  errors() {
    return this.msgs.filter((m) => m.t === 'error' || (m.t === 'ack' && !m.ok));
  }
}
const SET = { maxPlayers: 4, startingChips: 1000, smallBlind: 10, bigBlind: 20, turnSeconds: 30 };
async function room(host: WsClient, ...guests: WsClient[]) {
  host.send({ t: 'createRoom', settings: SET });
  await until(() => !!host.room, 6000, 'create');
  for (const g of guests) {
    g.send({ t: 'joinRoom', code: host.room.code });
    await until(() => g.room?.code === host.room.code, 6000, 'join');
  }
  return host.room.code as string;
}
/** 客户端显示：与 netClient / ChatPanel 相同的调用 */
const show = {
  error: (m: any, lang: 'zh-CN' | 'en') => describeServerMessage(m, lang, m.t === 'ack' ? 'action' : 'error'),
  system: (c: any, lang: 'zh-CN' | 'en') => systemChatText(c.text, lang, c.sys),
  chat: (c: any, lang: 'zh-CN' | 'en') => (c.dialogue ? localizeDialogue(c.dialogue, c.text, lang, 'off') : quickChatText(c.text, lang)),
};

// ─────────────────────────────────────────────────────────────

describe('E3-04 未知代码与异常参数：客户端不崩溃、不显示对象、不信任未验证的内容', () => {
  const msg = '只有房主可以开始游戏';
  const cases: [string, Record<string, unknown>][] = [
    ['1 未知 code', { t: 'error', message: msg, code: 'FUTURE_CODE_X' }],
    ['2 code 存在但没有 params', { t: 'error', message: msg, code: 'HOST_ONLY' }],
    ['3 params 类型错误（字符串）', { t: 'error', message: msg, code: 'HOST_ONLY', params: 'start' }],
    ['3b params 类型错误（数组）', { t: 'error', message: msg, code: 'HOST_ONLY', params: ['start'] }],
    ['3c params 值类型错误（对象）', { t: 'error', message: '至少需要 2 名玩家（可以添加 AI）', code: 'NOT_ENOUGH_PLAYERS', params: { n: { toString: 'x' } } }],
    ['4 缺少必需字段（只有 variant，没有 n）', { t: 'ack', actionId: 'a1', ok: false, message: '最低下注 20', code: 'INVALID_BET', params: { variant: 'min' } }],
    ['5 参数超长', { t: 'error', message: '还有玩家没有准备：x', code: 'PLAYERS_NOT_READY', params: { names: ['x'.repeat(65)] } }],
    ['5b 名字太多', { t: 'error', message: '还有玩家没有准备：x', code: 'PLAYERS_NOT_READY', params: { names: Array.from({ length: 9 }, (_, i) => 'p' + i) } }],
    ['6 特殊字符', { t: 'error', message: '还有玩家没有准备：x', code: 'PLAYERS_NOT_READY', params: { names: ['<img src=x onerror=alert(1)>'] } }],
    ['6b 原型污染', JSON.parse('{"t":"error","message":"只有房主可以开始游戏","code":"HOST_ONLY","params":{"__proto__":{"action":"start"}}}')],
    ['8 没有 code / params（旧服务器）', { t: 'error', message: msg }],
    ['8b 没有 message、只有 code（ack）', { t: 'ack', actionId: 'a2', ok: false, code: 'ROOM_FULL' }],
    ['8c 完全认不出', { t: 'error', message: '某条以后才有的提示' }],
  ];
  for (const [name, m] of cases)
    it(name, () => {
      const parsed = parseServerMessage(JSON.stringify(m)) as any;
      expect(parsed).not.toBeNull();
      for (const lang of ['zh-CN', 'en'] as const) {
        const n = show.error(parsed, lang);
        expect(typeof n.text).toBe('string');
        expect(n.text.trim()).not.toBe('');
        expect(n.text).not.toMatch(/\[object Object\]|undefined|\{\w+\}|<img/);
        // 中文：有原文就原样显示（旧行为）
        if (lang === 'zh-CN' && typeof m.message === 'string') expect(n.text).toBe(m.message);
        if (lang === 'en') expect(HAN.test(n.text)).toBe(false);
      }
      // 不合格的代码 / 参数被丢弃，不会原样留在消息里
      if (parsed.code !== undefined) expect(MSG_REGISTRY[parsed.code as keyof typeof MSG_REGISTRY]).toBeDefined();
      if (parsed.params) expect(Object.getPrototypeOf(parsed.params)).toBe(null);
    });

  it('7 sys 不属于允许的代码 / 参数不合格 / 出现在普通聊天上：都被丢弃，显示退回原文反查', () => {
    const base = { id: 'c', from: 'system', name: '系统', time: 1, kind: 'system', text: 'Bob 加入了房间' };
    const variants = [
      { ...base, sys: { code: 'ROOM_ADMIN_GRANTED', params: { name: 'Bob' } } },
      { ...base, sys: { code: 'PLAYER_JOINED', params: { name: { x: 1 } } } },
      { ...base, sys: { code: 'PLAYER_JOINED', params: { name: 'Bob', extra: 'x' } } },
      { ...base, sys: 'PLAYER_JOINED' },
      { ...base, from: 'p1', kind: 'chat', text: '房主将大家带回了大厅', sys: { code: 'BACK_TO_LOBBY' } },
    ];
    for (const c of variants) {
      const parsed = parseServerMessage(JSON.stringify({ t: 'chat', message: c })) as any;
      expect(parsed).not.toBeNull();
      expect('sys' in parsed.message).toBe(false);
      const en = parsed.message.kind === 'system' ? show.system(parsed.message, 'en') : show.chat(parsed.message, 'en');
      expect(en).not.toMatch(/\[object Object\]|\{\w+\}/);
      // 普通聊天：不会被当成系统消息翻译（原样显示玩家写的字）
      if (parsed.message.kind === 'chat') expect(en).toBe('房主将大家带回了大厅');
      else expect(en).toBe('Bob joined the room');
    }
  });
});

// ─────────────────────────────────────────────────────────────

describe('E3-05 WebSocket 生命周期（本机真实 WebSocket，模拟网络）', () => {
  it('正常连接 → 主动断开 → 同一会话重连：其他人看到“断线 / 重新连接”（带 sys），重连的人收到房间与聊天记录', async () => {
    const a = await new WsClient('阿福').connect();
    const b = await new WsClient('Emma').connect();
    await room(a, b);
    const sid = b.sessionId;
    b.close();
    await until(() => a.sys().some((s) => s.sys?.code === 'PLAYER_DISCONNECTED'), 6000, 'disc');
    const b2 = await new WsClient('Emma').connect(sid);
    await until(() => a.sys().some((s) => s.sys?.code === 'PLAYER_RECONNECTED'), 6000, 'recon');
    await until(() => b2.msgs.some((m) => m.t === 'chatHistory') && !!b2.room);
    expect(b2.playerId).toBe(b.playerId);
    const hist = b2.msgs.filter((m) => m.t === 'chatHistory').at(-1).messages;
    expect(hist.filter((c: any) => c.kind === 'system').every((c: any) => c.sys)).toBe(true);
    expect(a.sys().map((s) => show.system(s, 'en'))).toEqual(expect.arrayContaining(['Emma disconnected', 'Emma reconnected']));
    a.close();
    b2.close();
  });

  it('网络中断（不发关闭帧）后重连；断线期间房主离开：重连后看到“离开 / 新房主”，房间状态一致', async () => {
    const a = await new WsClient('阿福').connect();
    const b = await new WsClient('Emma').connect();
    await room(a, b);
    const sid = b.sessionId;
    b.cut();
    await wait(80);
    a.send({ t: 'leaveRoom' });
    await until(() => a.room === null);
    const b2 = await new WsClient('Emma').connect(sid);
    await until(() => !!b2.room && b2.msgs.some((m) => m.t === 'chatHistory'));
    expect(b2.room.hostId).toBe(b2.playerId);
    expect(b2.room.members.map((m: any) => m.profile.name)).toEqual(['Emma']);
    const sys = b2.msgs.filter((m) => m.t === 'chatHistory').at(-1).messages.filter((c: any) => c.kind === 'system');
    const codes = sys.map((c: any) => c.sys?.code);
    expect(codes).toEqual(expect.arrayContaining(['MEMBER_REMOVED', 'NEW_HOST']));
    expect(sys.map((c: any) => show.system(c, 'en'))).toEqual(expect.arrayContaining(['阿福 left the room', 'Emma is now the host']));
    b2.close();
  });

  it('重连后收到新旧格式混合的聊天记录（旧实例写的系统消息没有 sys）：逐条正确显示', async () => {
    const a = await new WsClient('阿福').connect();
    const b = await new WsClient('Emma').connect();
    const code = await room(a, b);
    // 模拟旧版本函数实例写入的系统消息（没有 sys）：直接写进房间记录
    await (srv.rooms as any).mutate(code, null, (tx: any) => {
      tx.room.chat.push({ id: 'legacy1', from: 'system', name: '系统', text: 'Bob 加入了房间', kind: 'system', time: Date.now() });
      tx.room.chat.push({ id: 'legacy2', from: 'system', name: '系统', text: '房主将大家带回了大厅', kind: 'system', time: Date.now() });
      tx.touch();
    });
    const sid = b.sessionId;
    b.cut();
    await wait(60);
    const b2 = await new WsClient('Emma').connect(sid);
    await until(() => b2.msgs.some((m) => m.t === 'chatHistory'));
    const hist = b2.msgs.filter((m) => m.t === 'chatHistory').at(-1).messages.filter((c: any) => c.kind === 'system');
    expect(hist.some((c: any) => c.sys) && hist.some((c: any) => !c.sys)).toBe(true);
    const en = hist.map((c: any) => show.system(c, 'en'));
    expect(en).toEqual(expect.arrayContaining(['Bob joined the room', 'The host brought everyone back to the lobby', 'Emma joined the room']));
    for (const t of en) expect(HAN.test(t.replace('阿福', ''))).toBe(false);
    expect(hist.map((c: any) => show.system(c, 'zh-CN'))).toEqual(hist.map((c: any) => c.text));
    a.close();
    b2.close();
  });

  it('重复消息：同一个 actionId 发两次，第二次 ack 带 duplicate 且文字 / 代码相同；客户端只提示一次', async () => {
    const a = await new WsClient('阿福').connect();
    a.send({ t: 'startSolo', settings: { startingChips: 1000, smallBlind: 10, bigBlind: 20, opponents: [], blackjack: { dealer: 'auto', tier: 'low' } } });
    await until(() => a.msgs.some((m) => m.t === 'bjState' && m.view.phase === 'betting'));
    const round = a.msgs.filter((m) => m.t === 'bjState').at(-1).view.round;
    a.send({ t: 'bj', cmd: { type: 'bet', amount: 1 }, actionId: 'dup1', round });
    a.send({ t: 'bj', cmd: { type: 'bet', amount: 1 }, actionId: 'dup1', round });
    await until(() => a.msgs.filter((m) => m.t === 'ack' && m.actionId === 'dup1').length === 2);
    const [x, y] = a.msgs.filter((m) => m.t === 'ack' && m.actionId === 'dup1');
    expect({ ...y, duplicate: undefined }).toEqual({ ...x, duplicate: undefined });
    expect(y.duplicate).toBe(true);
    // netClient 的提示条件（与源代码相同）：重复的 ack 不再提示
    const toasted = [x, y].filter((m) => !m.ok && !m.duplicate && (m.message || m.code));
    expect(toasted).toHaveLength(1);
    expect(read('src/net/netClient.ts')).toContain('if (!msg.ok && !msg.duplicate && (msg.message || msg.code))');
    a.close();
  });

  it('迟到的消息：离开房间后才到的 ack / error 仍能安全显示（客户端显示不依赖房间状态）；消息顺序与发送顺序一致', async () => {
    const a = await new WsClient('阿福').connect();
    a.send({ t: 'startSolo', settings: { startingChips: 1000, smallBlind: 10, bigBlind: 20, opponents: [], baccarat: { dealer: 'auto', tier: 'low' } } });
    await until(() => a.msgs.some((m) => m.t === 'bacState' && m.view.phase === 'betting'));
    const round = a.msgs.filter((m) => m.t === 'bacState').at(-1).view.round;
    a.send({ t: 'bac', cmd: { type: 'bet', bets: { player: 1 } }, actionId: 'late1', round });
    a.send({ t: 'leaveRoom' });
    a.send({ t: 'bac', cmd: { type: 'bet', bets: { player: 1 } }, actionId: 'late2', round });
    await until(() => a.msgs.some((m) => m.t === 'ack' && m.actionId === 'late2'));
    const late1 = a.msgs.findIndex((m) => m.t === 'ack' && m.actionId === 'late1');
    // startSolo 开始时也会先发一次 room:null（清空旧房间），这里取 late1 之后的那一次
    const left = a.msgs.findIndex((m, i) => i > late1 && m.t === 'room' && m.room === null);
    const late2 = a.msgs.findIndex((m) => m.t === 'ack' && m.actionId === 'late2');
    expect(late1).toBeLessThan(left);
    expect(left).toBeLessThan(late2);
    expect(a.msgs[late2]).toMatchObject({ ok: false, message: '当前没有进行中的游戏', code: 'NO_ACTIVE_GAME' });
    for (const i of [late1, late2]) for (const l of ['zh-CN', 'en'] as const) expect(show.error(a.msgs[i], l).text.length).toBeGreaterThan(0);
    a.close();
  });
});

// ─────────────────────────────────────────────────────────────

describe('E3-06 中英文玩家同房（两个模拟客户端：A 简体中文，B English）', () => {
  it('同一批服务器消息逐字节相同；各自按自己的语言显示；系统消息、玩家聊天、AI 台词、操作提示分别走各自的显示函数', async () => {
    const A = await new WsClient('阿福').connect(); // 简体中文
    const B = await new WsClient('Emma').connect(); // English
    await room(A, B);
    // 快捷聊天：两边客户端发出的都是简体中文原文（与本地化之前相同）
    A.send({ t: 'chat', text: '好牌！' });
    B.send({ t: 'chat', text: '谢谢！' });
    B.send({ t: 'chat', text: 'Emma 加入了房间' }); // 玩家打的字看起来像系统消息
    await until(() => A.msgs.filter((m) => m.t === 'chat' && m.message.kind === 'chat').length === 3);
    // 操作提示：B 不是房主，开始游戏被拒绝（只发给 B）
    B.send({ t: 'startGame' });
    await until(() => B.errors().length === 1);
    A.send({ t: 'addAI', personality: 'crazyFrog', difficulty: 'easy' });
    A.send({ t: 'ready', ready: true });
    B.send({ t: 'ready', ready: true });
    await until(() => A.room.members.length === 3 && A.room.members.every((m: any) => m.ready));
    A.send({ t: 'startGame' });
    await until(() => A.room.status === 'playing' && B.room?.status === 'playing');
    await wait(1200);

    // 1～2 同一个房间，房间信息一致
    expect(JSON.stringify(B.room)).toBe(JSON.stringify(A.room));
    // 3 同一个服务器事件：两边收到的字节相同（服务器不知道玩家的语言）
    const chats = (c: WsClient) => new Map(c.raw.filter((s) => s.startsWith('{"t":"chat"')).map((s) => [JSON.parse(s).message.id, s]));
    const ca = chats(A);
    const cb = chats(B);
    const shared = [...ca.keys()].filter((id) => cb.has(id));
    expect(shared.length).toBeGreaterThan(5);
    for (const id of shared) expect(cb.get(id)).toBe(ca.get(id));
    expect(read('src/core/protocol.ts')).not.toMatch(/language|lang\b/);
    // 系统消息：A 中文原文，B 英文
    for (const s of A.sys()) expect(show.system(s, 'zh-CN')).toBe(s.text);
    const bSys = B.sys().map((s) => show.system(s, 'en'));
    expect(bSys).toEqual(expect.arrayContaining(['Emma joined the room', 'The game has started! Good luck, everyone 🍀']));
    for (const t of bSys) expect(HAN.test(t.replace('阿福', '')), t).toBe(false);
    // 4～5 快捷聊天：A 看到中文，B 看到英文（双向）
    const quick = (c: WsClient, lang: 'zh-CN' | 'en') => c.msgs.filter((m) => m.t === 'chat' && m.message.kind === 'chat' && !m.message.dialogue).map((m) => show.chat(m.message, lang));
    expect(quick(A, 'zh-CN')).toEqual(['好牌！', '谢谢！', 'Emma 加入了房间']);
    expect(quick(B, 'en')).toEqual(['Nice hand!', 'Thanks!', 'Emma 加入了房间']);
    // 玩家打的“Emma 加入了房间”是普通聊天：不会被当成系统消息翻译，也没有 sys
    expect(B.msgs.filter((m) => m.t === 'chat' && m.message.text === 'Emma 加入了房间' && m.message.kind === 'chat').every((m) => !('sys' in m.message))).toBe(true);
    // 操作提示：只发给 B，B 用英文
    expect(A.errors()).toEqual([]);
    expect(show.error(B.errors()[0], 'en').text).toBe('Only the host can start the game.');
    // AI 台词：中文按原文；英文有翻译就显示英文，没有就不显示（不会出现中文）
    const lines = A.msgs.filter((m) => m.t === 'chat' && m.message.dialogue).map((m) => m.message);
    for (const l of lines) {
      expect(show.chat(l, 'zh-CN')).toBe(l.text);
      const en = show.chat(l, 'en');
      if (en !== null) expect(HAN.test(en)).toBe(false);
    }
    // 6 系统消息不会改变服务器状态：两边看到的房间与牌桌一致（语言只影响显示）
    const lastView = (c: WsClient) => c.msgs.filter((m) => m.t === 'state').at(-1)?.view;
    expect(lastView(A)?.handNumber).toBe(lastView(B)?.handNumber);
    // 7 四类文字各走各的显示函数（ChatPanel / netClient）
    const panel = read('src/ui/game/ChatPanel.tsx');
    expect(panel).toContain("m.dialogue ? localizeDialogue(m.dialogue, m.text, lang, profanity) : quickChatText(m.text, lang)");
    expect(panel).toContain('systemChatText(m.text, lang, m.sys)');
    expect(read('src/net/netClient.ts')).toMatch(/describeServerMessage\(msg/);
    console.log(`E3-06 shared chat=${shared.length} AI lines=${lines.length} (en shown ${lines.filter((l) => show.chat(l, 'en') !== null).length})`);
    A.close();
    B.close();
  }, 20_000);
});

// ─────────────────────────────────────────────────────────────

describe('E3-07 房间关闭与正常通知', () => {
  it('ROOM_CLOSED 三种原因经真实 WebSocket 送达：普通通知（info），不是错误；中英文都正确', async () => {
    for (const reason of ['waiting', 'finished', 'empty'] as const) {
      const a = await new WsClient('阿福').connect();
      const b = await new WsClient('Emma').connect();
      const code = await room(a, b);
      const long = Date.now() - 365 * 24 * 3600_000;
      await (srv.rooms as any).mutate(code, null, (tx: any) => {
        if (reason === 'waiting') tx.room.waitingSince = long;
        if (reason === 'finished') (tx.room.status = 'finished'), (tx.room.finishedAt = long);
        if (reason === 'empty') tx.room.emptySince = long;
        tx.touch();
      });
      (srv.rooms as any).sweep();
      await until(() => a.room === null && b.room === null, 6000, reason);
      for (const c of [a, b]) {
        const e = c.msgs.filter((m) => m.t === 'error').at(-1);
        expect(e).toEqual({ t: 'error', message: EXPIRY_MESSAGE[reason], code: 'ROOM_CLOSED', params: { reason } });
        const en = show.error(e, 'en');
        expect([en.severity, toastKind(en.severity)]).toEqual(['notice', 'info']);
        expect(HAN.test(en.text)).toBe(false);
        expect(show.error(e, 'zh-CN').text).toBe(EXPIRY_MESSAGE[reason]);
      }
      a.close();
      b.close();
    }
  }, 20_000);

  it('服务器重启 / 座位被另一个页面取代：经真实 WebSocket 送达，中英文按 kind 显示；断线 / 重连提示有英文', async () => {
    const a = await new WsClient('阿福').connect();
    const a2 = await new WsClient('阿福').connect(a.sessionId);
    await until(() => a.msgs.some((m) => m.t === 'notice'));
    const replaced = a.msgs.find((m) => m.t === 'notice');
    expect(replaced.kind).toBe('replaced');
    expect(Object.keys(replaced).sort()).toEqual(['kind', 'message', 't']);
    expect(noticeText('replaced', replaced.message, 'zh-CN')).toBe(replaced.message);
    expect(noticeText('replaced', replaced.message, 'en')).toBe('This seat was opened in another tab or page, so this page has been disconnected.');
    srv.rooms.notifyShutdown();
    await until(() => a2.msgs.some((m) => m.t === 'notice' && m.kind === 'shutdown'));
    const shut = a2.msgs.find((m) => m.t === 'notice' && m.kind === 'shutdown');
    expect(noticeText('shutdown', shut.message, 'en')).toBe('The server is restarting and this room will close. Please create a new room in a moment.');
    expect(systemChatText('Emma 断线了', 'en', { code: 'PLAYER_DISCONNECTED', params: { name: 'Emma' } })).toBe('Emma disconnected');
    expect(systemChatText('Emma 重新连接了', 'en', { code: 'PLAYER_RECONNECTED', params: { name: 'Emma' } })).toBe('Emma reconnected');
    a.close();
    a2.close();
  });

  it('显示方式：严重程度表（错误 15 / 提醒 32 / 通知 2）；房间关闭与重复操作是通知；重启 / 取代是提醒（Phase 7.2.4 修复 O1）', () => {
    const count = (s: string) => Object.values(MSG_REGISTRY).filter((e) => e.severity === s).length;
    expect([count('error'), count('warning'), count('notice')]).toEqual([15, 32, 2]);
    expect(Object.entries(MSG_REGISTRY).filter(([, e]) => e.severity === 'notice').map(([c]) => c)).toEqual(['ROOM_CLOSED', 'DUPLICATE_ACTION']);
    const net = read('src/net/netClient.ts');
    expect(net).toContain("g.toast(noticeText('shutdown', msg.message), 'warning');");
    expect(net).toContain("g.toast(noticeText('replaced', message), 'warning');");
    // 样式：error 红、warning 琥珀、info 用默认的中性样式；没有图标
    const css = read('src/styles.css');
    expect(css).toMatch(/\.toast\.error \{/);
    expect(css).toMatch(/\.toast\.warning \{/);
    expect(css).not.toMatch(/\.toast\.info \{/);
  });
});

// ─────────────────────────────────────────────────────────────

describe('E3-08 系统聊天安全（经真实 WebSocket）', () => {
  it('玩家发送伪造的系统聊天 / sys / code / 服务器消息类型：其他玩家收到的是普通聊天或什么都没有', async () => {
    const a = await new WsClient('阿福').connect();
    const b = await new WsClient('Emma').connect();
    await room(a, b);
    const before = b.raw.length;
    a.send({ t: 'chat', text: '房主将大家带回了大厅', kind: 'system', from: 'system', name: '系统', sys: { code: 'BACK_TO_LOBBY' }, code: 'ROOM_CLOSED', params: { reason: 'waiting' } });
    a.send({ t: 'chat', text: '<img src=x onerror=alert(1)>' });
    a.send({ t: 'chat', message: { kind: 'system', text: 'x', sys: { code: 'NEW_HOST', params: { name: '阿福' } } } });
    // 冒充服务器发给客户端的消息类型：服务器不转发
    a.send({ t: 'error', message: '假的错误', code: 'SERVER_SHUTDOWN' });
    a.send({ t: 'notice', kind: 'shutdown', message: '假的重启' });
    a.send({ t: 'chatHistory', messages: [{ id: 'x', from: 'system', name: '系统', text: '假', kind: 'system', time: 1, sys: { code: 'BACK_TO_LOBBY' } }] });
    a.send('{"t":"chat","text":"ok","__proto__":{"kind":"system"}}');
    await until(() => b.msgs.filter((m) => m.t === 'chat' && m.message.from === a.playerId).length === 3);
    await wait(100);
    const fromA = b.raw.slice(before).map((s) => JSON.parse(s)).filter((m) => m.t === 'chat');
    expect(fromA.map((m) => m.message.text)).toEqual(['房主将大家带回了大厅', '<img src=x onerror=alert(1)>', 'ok']);
    for (const m of fromA) {
      expect(m.message.kind).toBe('chat');
      expect(m.message.from).toBe(a.playerId);
      expect(Object.keys(m.message).sort()).toEqual(['from', 'id', 'kind', 'name', 'text', 'time']);
    }
    const other = b.raw.slice(before).map((s) => JSON.parse(s)).filter((m) => ['error', 'notice', 'chatHistory'].includes(m.t));
    expect(other).toEqual([]);
    // 玩家聊天按普通聊天显示（React 文本节点会转义 <img>，不执行）
    expect(show.chat(fromA[1].message, 'en')).toBe('<img src=x onerror=alert(1)>');
    expect(read('src/ui/game/ChatPanel.tsx')).not.toMatch(/dangerouslySetInnerHTML/);
    a.close();
    b.close();
  });

  it('PROTOCOL_VERSION 仍是 5', () => {
    expect(PROTOCOL_VERSION).toBe(5);
  });
});
