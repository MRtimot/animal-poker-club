// Redis 共享存储（用于 Vercel：多台函数实例共享房间状态）。
// 兼容任何标准 Redis，包括 Vercel 应用市场里的 Upstash Redis（免费额度）。
// 为了节省免费额度：每次修改房间只需要 1 条命令（Lua 脚本里完成“比较版本 → 写入 → 发布”）。
import type { Redis as RedisClient } from 'ioredis';
import type { SharedStore } from './store';

const ROOM = (code: string) => `apc:room:${code}`;
const VER = (code: string) => `apc:roomv:${code}`;
const CHANNEL = 'apc:events';

/** KEYS: room, version；ARGV: expected, next, json('' = 删除), ttlMs, channel, event */
const COMMIT_LUA = `
local cur = tonumber(redis.call('GET', KEYS[2]) or '0')
if cur ~= tonumber(ARGV[1]) then return 0 end
if ARGV[3] == '' then
  redis.call('DEL', KEYS[1], KEYS[2])
else
  redis.call('SET', KEYS[1], ARGV[3], 'PX', ARGV[4])
  redis.call('SET', KEYS[2], ARGV[2], 'PX', ARGV[4])
end
redis.call('PUBLISH', ARGV[5], ARGV[6])
return 1
`;

/** 读取房间记录与版本号（1 条命令） */
const LOAD_LUA = `return { redis.call('GET', KEYS[1]), redis.call('GET', KEYS[2]) }`;

/**
 * Redis 连接地址。Vercel 应用市场的 Redis 集成会自动设置环境变量（名称因集成而异）：
 * 优先使用 REDIS_URL / KV_URL；只有 REST 地址和令牌时（Upstash），换算成标准 Redis 地址。
 */
export function redisUrlFromEnv(env: Record<string, string | undefined> = process.env): string | null {
  const direct = env.REDIS_URL || env.KV_URL || env.UPSTASH_REDIS_URL;
  if (direct) return direct;
  const rest = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN;
  if (rest && token) {
    try {
      const host = new URL(rest).hostname;
      return `rediss://default:${encodeURIComponent(token)}@${host}:6379`;
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Redis 命令最长等待时间。以前没有设置：连接卡住（看起来还连着、但没有回应）时命令会一直等，
 * 同一台服务器上这个房间后面的所有操作都排在它后面，玩家的动作一直没有回应。
 * 超时后这一条消息回复“服务器处理失败，请重试”，排队的操作继续；写入是“比较版本号再写入”的原子操作，
 * 不会只写一半。如果超时的写入其实已经成功，它的房间事件照常通过发布 / 订阅送到所有服务器。
 */
export const REDIS_COMMAND_TIMEOUT_MS = 5_000;

/** ioredis 连接参数（Vercel 函数与本地服务器共用） */
export function redisClientOptions<T extends object>(extra: T = {} as T) {
  return { maxRetriesPerRequest: 3, commandTimeout: REDIS_COMMAND_TIMEOUT_MS, ...extra };
}

/**
 * @param makeClient 创建 Redis 连接（测试时可注入模拟实现）；需要两条连接：命令 + 订阅
 */
export function createRedisStore(instanceId: string, makeClient: () => RedisClient): SharedStore {
  const cmd = makeClient();
  const sub = makeClient();
  let handler: ((e: string) => void) | null = null;
  let reconnectHandler: (() => void) | null = null;
  let subscribed: Promise<unknown> | null = null;
  let subscribeFailed = false;
  let readyCount = 0;
  // 第一次连上不算；之后每次重新连上都说明可能错过了事件
  sub.on('ready', () => {
    if (readyCount++ > 0) reconnectHandler?.();
  });
  sub.on('message', (channel: string, message: string) => {
    if (channel === CHANNEL && handler) handler(message);
  });
  // 订阅频道。失败（超时、连接断开）时只记录，下次写入 / 发布时重试：
  // 以前失败的订阅是一个没人处理的 Promise 拒绝，Node 会因此让整个进程（所有房间）崩溃
  const ensureSubscribed = (): Promise<unknown> => {
    if (!handler) return Promise.resolve();
    if (!subscribed) {
      const retry = subscribeFailed;
      const p = sub.subscribe(CHANNEL).then(
        (r) => {
          subscribeFailed = false;
          // 之前订阅失败过：期间的房间事件收不到，丢弃本机缓存（与重新连上时相同）
          if (retry) reconnectHandler?.();
          return r;
        },
        (e: Error) => {
          subscribeFailed = true;
          if (subscribed === p) subscribed = null;
          throw e;
        },
      );
      p.catch((e: Error) => console.error('[Redis] 订阅失败，稍后重试', e.message));
      subscribed = p;
    }
    return subscribed;
  };
  // Redis 连接错误只记录，不让进程崩溃（客户端会自动重连）
  cmd.on('error', (e: Error) => console.error('[Redis] 命令连接出错', e.message));
  sub.on('error', (e: Error) => console.error('[Redis] 订阅连接出错', e.message));

  return {
    instanceId,
    async get(key) {
      return cmd.get(key);
    },
    async set(key, value, ttlMs) {
      await cmd.set(key, value, 'PX', ttlMs);
    },
    async loadRoom(code) {
      const [json, v] = (await cmd.eval(LOAD_LUA, 2, ROOM(code), VER(code))) as [string | null, string | null];
      if (!json) return null;
      return { v: Number(v ?? 0), json };
    },
    async commitRoom(code, expected, next, json, ttlMs, event) {
      await ensureSubscribed();
      const ok = await cmd.eval(COMMIT_LUA, 2, ROOM(code), VER(code), expected, next, json ?? '', ttlMs, CHANNEL, event);
      return Number(ok) === 1;
    },
    async touchRoom(code, ttlMs) {
      await cmd.pexpire(ROOM(code), ttlMs);
      await cmd.pexpire(VER(code), ttlMs);
    },
    async publish(event) {
      await ensureSubscribed();
      await cmd.publish(CHANNEL, event);
    },
    subscribe(fn) {
      handler = fn;
      void ensureSubscribed().catch(() => undefined);
    },
    onReconnect(fn) {
      reconnectHandler = fn;
    },
    async close() {
      handler = null;
      await Promise.allSettled([sub.quit(), cmd.quit()]);
    },
  };
}
