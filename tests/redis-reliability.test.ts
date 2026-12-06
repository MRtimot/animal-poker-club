// 第六阶段 6.2：Redis 卡住（连接看起来还在，但不回应）时的行为
// REDIS-01 Redis 命令有超时：用真实的 ioredis 连接一个“接受连接但从不回应”的服务器，命令在超时后失败，不会一直等
// REDIS-02 房间系统：Redis 卡住时建房回复“服务器处理失败，请重试”，同一房间后面的操作不会被卡住；
//          订阅失败不会变成未处理的 Promise 拒绝（会让 Vercel 函数进程崩溃）
// REDIS-03 订阅失败后，下一次写入前重新订阅成功，并丢弃本机缓存（失败期间的房间事件收不到）
import { describe, it, expect, afterEach } from 'vitest';
import { EventEmitter } from 'node:events';
import net from 'node:net';
import { Redis } from 'ioredis';
import { createRedisStore, redisClientOptions, REDIS_COMMAND_TIMEOUT_MS } from '../server/redisStore';
import { RoomServer } from '../server/rooms';
import { DEFAULT_ANIMAL } from '../src/core/player/profile';

/** 接受 TCP 连接、读走数据、永远不回应的“卡住的 Redis” */
async function stalledRedis() {
  const sockets = new Set<net.Socket>();
  const server = net.createServer((s) => {
    sockets.add(s);
    s.on('data', () => undefined);
    s.on('error', () => undefined);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as net.AddressInfo).port;
  return {
    url: `redis://127.0.0.1:${port}`,
    close: async () => {
      for (const s of sockets) s.destroy();
      await new Promise<void>((r) => server.close(() => r()));
    },
  };
}

const cleanups: (() => Promise<unknown> | void)[] = [];
afterEach(async () => {
  for (const c of cleanups.splice(0).reverse()) await c();
});

describe('REDIS-01 Redis 命令超时', () => {
  it('默认参数带有命令超时；卡住的 Redis 上命令在超时后失败', async () => {
    expect(REDIS_COMMAND_TIMEOUT_MS).toBeGreaterThan(0);
    expect(REDIS_COMMAND_TIMEOUT_MS).toBeLessThanOrEqual(10_000);
    expect(redisClientOptions().commandTimeout).toBe(REDIS_COMMAND_TIMEOUT_MS);
    expect(redisClientOptions({ enableAutoPipelining: true })).toMatchObject({ commandTimeout: REDIS_COMMAND_TIMEOUT_MS, maxRetriesPerRequest: 3, enableAutoPipelining: true });

    const stalled = await stalledRedis();
    cleanups.push(stalled.close);
    const client = new Redis(stalled.url, redisClientOptions({ commandTimeout: 300, enableReadyCheck: false }));
    client.on('error', () => undefined);
    cleanups.push(() => client.disconnect());
    const t0 = Date.now();
    const result = await Promise.race([
      client.get('apc:test').then(
        () => 'replied',
        () => 'failed',
      ),
      new Promise((r) => setTimeout(() => r('still waiting'), 3000)),
    ]);
    expect(result).toBe('failed');
    expect(Date.now() - t0).toBeLessThan(2000);
  });
});

describe('REDIS-02 房间系统在 Redis 卡住时', () => {
  it('建房失败时回复错误、后面的操作不被卡住，没有未处理的 Promise 拒绝', async () => {
    const stalled = await stalledRedis();
    cleanups.push(stalled.close);
    const unhandled: unknown[] = [];
    const onUnhandled = (e: unknown) => unhandled.push(e);
    process.on('unhandledRejection', onUnhandled);
    cleanups.push(() => void process.off('unhandledRejection', onUnhandled));

    const clients: Redis[] = [];
    const store = createRedisStore('stalled', () => {
      const c = new Redis(stalled.url, redisClientOptions({ commandTimeout: 300, enableReadyCheck: false }));
      c.on('error', () => undefined);
      clients.push(c);
      return c;
    });
    const errorLog = console.error;
    console.error = () => undefined; // 预期中的“[Redis] … / [房间] …”错误日志
    cleanups.push(() => void (console.error = errorLog));
    const rooms = new RoomServer({ store });
    cleanups.push(() => {
      rooms.dispose();
      for (const c of clients) c.disconnect();
    });

    const msgs: any[] = [];
    const h = rooms.connect({ send: (m) => msgs.push(m), close: () => undefined });
    h.onMessage(JSON.stringify({ t: 'hello', profile: { name: '卡住测试', animal: DEFAULT_ANIMAL } }));
    const waitFor = async (f: (m: any) => boolean, ms: number) => {
      const t = Date.now();
      while (Date.now() - t < ms) {
        const i = msgs.findIndex(f);
        if (i >= 0) return msgs.splice(i, 1)[0];
        await new Promise((r) => setTimeout(r, 10));
      }
      return null;
    };
    expect(await waitFor((m) => m.t === 'welcome', 2000)).not.toBeNull();
    const settings = { maxPlayers: 2, startingChips: 1000, smallBlind: 10, bigBlind: 20, turnSeconds: 30 };
    h.onMessage(JSON.stringify({ t: 'createRoom', settings, requestId: 'stalled-1' }));
    expect(await waitFor((m) => m.t === 'error', 3000)).toMatchObject({ message: '服务器处理失败，请重试' });
    // 第二次请求也会在超时后得到回应（没有被前一个卡住的操作永远挡住）
    h.onMessage(JSON.stringify({ t: 'createRoom', settings, requestId: 'stalled-2' }));
    expect(await waitFor((m) => m.t === 'error', 3000)).not.toBeNull();
    // 订阅命令也会超时：等它失败后确认没有未处理的拒绝
    await new Promise((r) => setTimeout(r, 600));
    expect(unhandled).toEqual([]);
  });
});

describe('REDIS-03 订阅失败后重试', () => {
  it('第一次订阅失败：写入前重新订阅，成功后通知丢弃缓存，写入照常进行', async () => {
    const results = ['fail', 'ok'];
    let made = 0;
    const subCalls: string[] = [];
    const evals: unknown[][] = [];
    const make = () => {
      const isSub = made++ === 1; // 第 1 个是命令连接，第 2 个是订阅连接
      return Object.assign(new EventEmitter(), {
        subscribe: async (ch: string) => {
          subCalls.push(ch);
          if (!isSub) throw new Error('命令连接不应该订阅');
          if (results.shift() === 'fail') throw new Error('Command timed out');
          return 1;
        },
        eval: async (...args: unknown[]) => {
          evals.push(args);
          return 1;
        },
        publish: async () => 1,
        get: async () => null,
        quit: async () => 'OK',
      }) as any;
    };
    const errorLog = console.error;
    console.error = () => undefined;
    cleanups.push(() => void (console.error = errorLog));
    const unhandled: unknown[] = [];
    const onUnhandled = (e: unknown) => unhandled.push(e);
    process.on('unhandledRejection', onUnhandled);
    cleanups.push(() => void process.off('unhandledRejection', onUnhandled));

    const store = createRedisStore('retry', make);
    let dropped = 0;
    store.onReconnect?.(() => dropped++);
    store.subscribe(() => undefined);
    await new Promise((r) => setTimeout(r, 20)); // 第一次订阅失败
    expect(subCalls.length).toBe(1);
    expect(await store.commitRoom('ABC123', 0, 1, '{}', 60_000, '{}')).toBe(true);
    expect(subCalls.length).toBe(2);
    expect(dropped).toBe(1);
    expect(evals.length).toBe(1);
    // 已经订阅成功：后面的写入不再重复订阅
    await store.commitRoom('ABC123', 1, 2, '{}', 60_000, '{}');
    expect(subCalls.length).toBe(2);
    expect(unhandled).toEqual([]);
  });
});
