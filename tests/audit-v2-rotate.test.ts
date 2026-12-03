// 审计 v2：无缝换连接（Vercel 单条连接 300 秒上限）。新连接比旧连接慢一点时，换连接仍然必须无缝完成：
// 不能出现“连接中断”、不能多建一条重连、玩家不会被标记为断线。
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createServer } from '../server/index';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 };
};
const g = globalThis as any;
g.window ??= globalThis;
g.addEventListener ??= () => {};
g.removeEventListener ??= () => {};
g.sessionStorage ??= mem();
g.localStorage ??= mem();

// 记录客户端创建的每一条连接；“慢”的连接收到的消息晚一点送达（模拟新连接走了更慢的线路）
const Native = g.WebSocket as typeof WebSocket;
const created: WebSocket[] = [];
let slowMs = 0;
class Tracked extends Native {
  constructor(url: string | URL, protocols?: string | string[]) {
    super(url, protocols);
    created.push(this);
    const delay = slowMs;
    if (delay > 0) {
      const add = this.addEventListener.bind(this);
      let handler: ((ev: MessageEvent) => void) | null = null;
      add('message', (ev: MessageEvent) => {
        setTimeout(() => {
          if (this.readyState === Native.OPEN) handler?.call(this, ev);
        }, delay);
      });
      Object.defineProperty(this, 'onmessage', {
        get: () => handler,
        set: (fn) => (handler = fn),
        configurable: true,
      });
    }
  }
}
g.WebSocket = Tracked;

let srv: Awaited<ReturnType<typeof createServer>>;
let net: typeof import('../src/net/netClient').net;
let useGame: typeof import('../src/store/gameStore').useGame;

beforeAll(async () => {
  srv = await createServer(0, { pace: 0.02, turnTimeMs: 600, lobbyGraceMs: 60000, maxConnectionMs: 300_000, connLimits: { perIp: 1000, perMinute: 10000 } } as any);
  g.location = { protocol: 'http:', host: `127.0.0.1:${srv.port}`, hostname: '127.0.0.1', origin: `http://127.0.0.1:${srv.port}` };
  ({ net } = await import('../src/net/netClient'));
  ({ useGame } = await import('../src/store/gameStore'));
});
afterAll(async () => {
  net.disconnect();
  g.WebSocket = Native;
  await srv.close();
});

async function until(cond: () => boolean, ms = 10000) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error('等待超时');
    await new Promise((r) => setTimeout(r, 10));
  }
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('审计 v2：无缝换连接', () => {
  it('ROT-01 新连接比旧连接慢 80 毫秒：换连接一次完成，不出现“连接中断”，不额外重连，玩家一直在线', async () => {
    net.connect();
    net.createRoom({ gameMode: 'texas-holdem', maxPlayers: 4, startingChips: 1000, smallBlind: 10, bigBlind: 20, turnSeconds: 30 });
    await until(() => !!useGame.getState().room && useGame.getState().conn === 'connected');
    const code = useGame.getState().room!.code;
    const me = useGame.getState().playerId;
    for (let k = 0; k < 5; k++) {
      const before = created.length;
      const states: string[] = [];
      const unsub = useGame.subscribe((s, p) => {
        if (s.conn !== p.conn) states.push(s.conn);
      });
      slowMs = 80;
      (net as any).rotate(300_000);
      slowMs = 0;
      await wait(900);
      unsub();
      expect(states, `第 ${k + 1} 次换连接的连接状态变化`).toEqual([]);
      expect(created.length - before, `第 ${k + 1} 次换连接新建的连接数`).toBe(1);
      expect((net as any).ws).toBe(created.at(-1));
      expect(useGame.getState().conn).toBe('connected');
    }
    // 旧连接都由客户端关闭（服务器不再马上关闭旧连接，所以必须确认没有留下打开的连接）
    await until(() => created.slice(0, -1).every((w) => w.readyState === Native.CLOSED), 3000);
    expect(created.at(-1)!.readyState).toBe(Native.OPEN);
    // 服务器上玩家一直在线，没有“断线了”的系统消息
    const room = await (srv.rooms as any).getRoom(code);
    const m = room?.members?.find((x: any) => x.id === me);
    expect(m?.connected).toBe(true);
    expect(room.chat.some((c: any) => String(c.text).includes('断线'))).toBe(false);
    expect(useGame.getState().room?.code).toBe(code);
  }, 30000);

  it('ROT-02 换连接进行到一半时完全断开（回到首页）：新旧连接都关闭，不会自己再连上', async () => {
    net.connect();
    await until(() => useGame.getState().conn === 'connected');
    const before = created.length;
    slowMs = 80;
    (net as any).rotate(300_000);
    slowMs = 0;
    await wait(20);
    net.disconnect();
    await wait(600);
    const mine = created.slice(before - 1);
    expect(mine.every((w) => w.readyState === Native.CLOSED || w.readyState === Native.CLOSING)).toBe(true);
    expect((net as any).ws).toBe(null);
    expect((net as any).rotating ?? null).toBe(null);
    expect(useGame.getState().conn).toBe('idle');
    expect(created.length - before).toBe(1);
  }, 15000);
});
