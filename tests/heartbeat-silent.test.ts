// 在线压力测试：静默断网（连接看起来还在，但数据发不出去也收不到，浏览器很久都不触发 onclose）。
// 客户端定期心跳收不到回应时必须自己发现，显示“连接中断”并重新连接；网络恢复后回到原来的房间。
// 正常（即使延迟较高）时心跳不能误判。
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import netmod from 'node:net';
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

/** 代理：silent = 数据（包括关闭）全部积压，新连接也挂起；restore 后按顺序送出 */
class Proxy {
  srv!: netmod.Server;
  port = 0;
  delayMs = 0;
  silent = false;
  pairs = new Set<{ c: netmod.Socket; up: netmod.Socket; q: (() => void)[] }>();
  constructor(public target: number) {}
  async start() {
    this.srv = netmod.createServer((c) => {
      const up = netmod.connect(this.target, '127.0.0.1');
      const pair = { c, up, q: [] as (() => void)[] };
      this.pairs.add(pair);
      const fwd = (from: netmod.Socket, to: netmod.Socket) => {
        from.on('data', (d) => {
          const go = () => (this.delayMs ? setTimeout(() => !to.destroyed && to.write(d), this.delayMs) : !to.destroyed && to.write(d));
          if (this.silent || pair.q.length) pair.q.push(go);
          else go();
        });
        from.on('close', () => {
          const end = () => {
            to.destroy();
            this.pairs.delete(pair);
          };
          if (this.silent || pair.q.length) pair.q.push(end);
          else end();
        });
        from.on('error', () => {});
      };
      fwd(c, up);
      fwd(up, c);
    });
    await new Promise<void>((r) => this.srv.listen(0, '127.0.0.1', () => r()));
    this.port = (this.srv.address() as netmod.AddressInfo).port;
  }
  restore() {
    this.silent = false;
    for (const p of [...this.pairs]) {
      const q = p.q;
      p.q = [];
      q.forEach((f) => f());
    }
  }
  async close() {
    for (const p of this.pairs) {
      p.c.destroy();
      p.up.destroy();
    }
    await new Promise<void>((r) => this.srv.close(() => r()));
  }
}

let srv: Awaited<ReturnType<typeof createServer>>;
let proxy: Proxy;
let net: typeof import('../src/net/netClient').net;
let useGame: typeof import('../src/store/gameStore').useGame;

async function until(cond: () => boolean, ms = 10000) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) return false;
    await new Promise((r) => setTimeout(r, 20));
  }
  return true;
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

beforeAll(async () => {
  // 只把 setInterval 换成可控的（心跳每 20 秒一次）；setTimeout 仍是真实的
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  srv = await createServer(0, { pace: 0.02, disconnectGraceMs: 300, lobbyGraceMs: 600_000, connLimits: { perIp: 1000, perMinute: 10000 } } as any);
  proxy = new Proxy(srv.port);
  await proxy.start();
  g.location = { protocol: 'http:', host: `127.0.0.1:${proxy.port}`, hostname: '127.0.0.1', origin: `http://127.0.0.1:${proxy.port}` };
  ({ net } = await import('../src/net/netClient'));
  ({ useGame } = await import('../src/store/gameStore'));
});
afterAll(async () => {
  net.disconnect();
  vi.useRealTimers();
  await proxy.close();
  await srv.close();
});

describe('静默断网：心跳没有回应时客户端自己发现并重连', () => {
  it('HB-01 静默断网后一次心跳没有回应：客户端显示连接中断；网络恢复后回到同一个房间、同一个身份', async () => {
    net.connect();
    net.createRoom({ gameMode: 'texas-holdem', maxPlayers: 4, startingChips: 1000, smallBlind: 10, bigBlind: 20, turnSeconds: 30 });
    expect(await until(() => !!useGame.getState().room && useGame.getState().conn === 'connected')).toBe(true);
    const code = useGame.getState().room!.code;
    const me = useGame.getState().playerId;
    const old = (net as any).ws;
    proxy.silent = true;
    // 到了下一次心跳：ping 发不出去，也收不到 pong
    vi.advanceTimersByTime(20_000);
    const noticed = await until(() => useGame.getState().conn !== 'connected', 12_000);
    expect(noticed, '心跳没有回应时应该发现连接已经失效').toBe(true);
    expect((net as any).ws).not.toBe(old);
    proxy.restore();
    expect(await until(() => useGame.getState().conn === 'connected' && useGame.getState().room?.code === code, 15_000)).toBe(true);
    expect(useGame.getState().playerId).toBe(me);
    await wait(300);
    const room = await (srv.rooms as any).getRoom(code);
    expect(room.members.filter((m: any) => m.id === me)).toHaveLength(1);
    expect(room.members.find((m: any) => m.id === me).connected).toBe(true);
    const live = [...(srv.rooms as any).sessions.values()].filter((s: any) => s.playerId === me && s.conn);
    expect(live).toHaveLength(1);
  }, 40000);

  it('HB-02 正常但延迟较高（每个方向 1.5 秒）：连续几次心跳都不会误判为断线，也不换连接', async () => {
    proxy.restore();
    await until(() => useGame.getState().conn === 'connected');
    proxy.delayMs = 1500;
    const ws = (net as any).ws;
    const states: string[] = [];
    const unsub = useGame.subscribe((s, p) => {
      if (s.conn !== p.conn) states.push(s.conn);
    });
    let pings = 0;
    const raw = (net as any).raw.bind(net);
    (net as any).raw = (m: any) => {
      if (m.t === 'ping') pings++;
      raw(m);
    };
    // 每次前进 15 秒：服务器自己的心跳（15 秒）每步只跳一次；客户端心跳（20 秒）在 4 步里跳 3 次。
    // 每步都等 pong 回来（来回 3 秒）再继续
    for (let k = 0; k < 4; k++) {
      vi.advanceTimersByTime(15_000);
      await wait(4500);
    }
    (net as any).raw = raw;
    expect(pings).toBe(3);
    unsub();
    proxy.delayMs = 0;
    expect(states).toEqual([]);
    expect((net as any).ws).toBe(ws);
    expect(useGame.getState().latency).toBeGreaterThanOrEqual(2900);
  }, 40000);
});
