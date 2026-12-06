// 第六阶段 6.1：实时连接的来源限制（APC_ALLOWED_ORIGINS）
// ORIGIN-01 没有设置允许列表时，其他网站的网页不能连接（以前不限制任何来源）
// ORIGIN-02 设置允许列表后严格匹配：大小写 / 默认端口标准化，协议、端口、相似域名、"null" 都不能绕过
// ORIGIN-03 允许列表解析：多个地址、通配只匹配子域名、共享平台通配与带路径的条目被忽略
// ORIGIN-04 * 只放开实时连接，不放开登录 Cookie / 跨站接口用的 inAllowList
// ORIGIN-05 同站判断：X-Forwarded-Host 多个值只取第一个、默认端口
// ORIGIN-06 合法的同站连接：建房、加入、用会话号重连回到同一房间
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import WebSocket from 'ws';
import type http from 'node:http';
import { createServer } from '../server/index';
import { inAllowList, isSameSite, parseAllowList } from '../server/origins';
import { DEFAULT_ANIMAL } from '../src/core/player/profile';

let srv: Awaited<ReturnType<typeof createServer>>;
const prevEnv = process.env.APC_ALLOWED_ORIGINS;
beforeAll(async () => {
  delete process.env.APC_ALLOWED_ORIGINS;
  srv = await createServer(0, { connLimits: { perIp: 1000, perMinute: 10000 } });
});
afterAll(async () => {
  await srv.close();
});
afterEach(() => {
  if (prevEnv === undefined) delete process.env.APC_ALLOWED_ORIGINS;
  else process.env.APC_ALLOWED_ORIGINS = prevEnv;
});

type Outcome = { result: 'welcome' | 'rejected'; status?: number };
/** 用指定 Origin 连接（undefined = 不带 Origin），看能不能收到 welcome */
function tryConnect(origin: string | undefined): Promise<Outcome> {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://localhost:${srv.port}/api/ws`, origin === undefined ? {} : { headers: { origin } });
    let done = false;
    const finish = (o: Outcome) => {
      if (done) return;
      done = true;
      try {
        ws.terminate();
      } catch {
        /* ignore */
      }
      resolve(o);
    };
    ws.on('unexpected-response', (_req, res) => finish({ result: 'rejected', status: res.statusCode }));
    ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', profile: { name: '来源测试', animal: DEFAULT_ANIMAL } })));
    ws.on('message', (d) => {
      if (JSON.parse(d.toString()).t === 'welcome') finish({ result: 'welcome' });
    });
    ws.on('close', () => finish({ result: 'rejected' }));
    ws.on('error', () => finish({ result: 'rejected' }));
    setTimeout(() => finish({ result: 'rejected' }), 3000);
  });
}

const SITE = 'https://animal-poker-club.vercel.app';

describe('ORIGIN-01 没有设置允许列表：只允许同一个网站', () => {
  it('其他网站被拒绝（握手阶段 403），同站与不带 Origin 的客户端可以连接', async () => {
    delete process.env.APC_ALLOWED_ORIGINS;
    expect(await tryConnect('https://evil.example.com')).toEqual({ result: 'rejected', status: 403 });
    expect(await tryConnect(SITE)).toEqual({ result: 'rejected', status: 403 });
    expect((await tryConnect(`http://localhost:${srv.port}`)).result).toBe('welcome');
    expect((await tryConnect(undefined)).result).toBe('welcome');
  });
});

describe('ORIGIN-02 设置允许列表后严格匹配', () => {
  it('写法标准化后匹配；协议、端口、相似域名、"null" 都被拒绝', async () => {
    process.env.APC_ALLOWED_ORIGINS = ' HTTPS://Animal-Poker-Club.Vercel.App:443/ , https://second.example.org ';
    expect((await tryConnect(SITE)).result).toBe('welcome');
    expect((await tryConnect('https://second.example.org')).result).toBe('welcome');
    for (const bad of [
      'https://evil.example.com',
      'http://animal-poker-club.vercel.app',
      'https://animal-poker-club.vercel.app:8443',
      'https://animal-poker-club.vercel.app.evil.io',
      'https://evil-animal-poker-club.vercel.app',
      'https://x.animal-poker-club.vercel.app',
      'null',
      'not a url',
    ]) {
      expect(await tryConnect(bad), bad).toEqual({ result: 'rejected', status: 403 });
    }
  });
});

describe('ORIGIN-03 允许列表解析', () => {
  it('多个地址、通配子域名；共享平台通配、顶级域名通配、带路径的条目被忽略', () => {
    const l = parseAllowList('https://a.example.com, https://*.preview.example.com, https://*.vercel.app, https://*.com, https://b.example.com/path, ftp://c.example.com, *bad*');
    expect([...l.exact]).toEqual(['https://a.example.com']);
    expect(l.wild).toEqual([{ protocol: 'https:', suffix: 'preview.example.com', port: '' }]);
    expect(l.rejected.map((r) => r.entry)).toEqual(['https://*.vercel.app', 'https://*.com', 'https://b.example.com/path', 'ftp://c.example.com', '*bad*']);
    expect(inAllowList('https://pr-1.preview.example.com', l)).toBe(true);
    expect(inAllowList('https://PR-1.Preview.Example.com', l)).toBe(true);
    expect(inAllowList('https://preview.example.com', l)).toBe(false);
    expect(inAllowList('http://pr-1.preview.example.com', l)).toBe(false);
    expect(inAllowList('https://pr-1.preview.example.com:8443', l)).toBe(false);
    expect(inAllowList('https://anyone.vercel.app', l)).toBe(false);
    expect(parseAllowList('https://*.myapp.vercel.app').wild).toEqual([]);
  });
});

describe('ORIGIN-04 * 只放开实时连接', () => {
  it('任何网页都能建立连接，但 inAllowList（登录 Cookie / 跨站接口）不认 *', async () => {
    process.env.APC_ALLOWED_ORIGINS = '*';
    expect((await tryConnect('https://evil.example.com')).result).toBe('welcome');
    expect(inAllowList('https://evil.example.com')).toBe(false);
  });
});

describe('ORIGIN-05 同站判断', () => {
  const req = (headers: Record<string, string>) => ({ headers }) as unknown as http.IncomingMessage;
  it('X-Forwarded-Host 只取第一个值；默认端口与大小写标准化；不同端口不算同站', () => {
    expect(isSameSite(req({ host: 'internal:3000', 'x-forwarded-host': 'animal-poker-club.vercel.app, evil.example.com' }), SITE)).toBe(true);
    expect(isSameSite(req({ host: 'internal:3000', 'x-forwarded-host': 'evil.example.com, animal-poker-club.vercel.app' }), SITE)).toBe(false);
    expect(isSameSite(req({ host: 'Animal-Poker-Club.vercel.app:443' }), SITE)).toBe(true);
    expect(isSameSite(req({ host: 'localhost:5173' }), 'http://localhost:5173')).toBe(true);
    expect(isSameSite(req({ host: 'localhost:5173' }), 'http://localhost:3001')).toBe(false);
    expect(isSameSite(req({ host: 'localhost:5173' }), 'null')).toBe(false);
    expect(isSameSite(req({}), SITE)).toBe(false);
  });
});

describe('ORIGIN-06 合法的同站连接不受影响', () => {
  it('建房、另一名玩家加入、用会话号重连回到同一房间', async () => {
    delete process.env.APC_ALLOWED_ORIGINS;
    const origin = `http://localhost:${srv.port}`;
    const open = (sessionId?: string) =>
      new Promise<{ ws: WebSocket; msgs: any[]; welcome: any }>((resolve, reject) => {
        const ws = new WebSocket(`ws://localhost:${srv.port}/api/ws`, { headers: { origin } });
        const msgs: any[] = [];
        ws.on('message', (d) => {
          const m = JSON.parse(d.toString());
          msgs.push(m);
          if (m.t === 'welcome') resolve({ ws, msgs, welcome: m });
        });
        ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', sessionId, profile: { name: '同站玩家', animal: DEFAULT_ANIMAL } })));
        ws.on('error', reject);
      });
    const until = async (msgs: any[], f: (m: any) => boolean) => {
      for (let i = 0; i < 200; i++) {
        const m = msgs.find(f);
        if (m) return m;
        await new Promise((r) => setTimeout(r, 10));
      }
      throw new Error('等待超时');
    };
    const a = await open();
    a.ws.send(JSON.stringify({ t: 'createRoom', settings: { maxPlayers: 2, startingChips: 1000, smallBlind: 10, bigBlind: 20, turnSeconds: 30 }, requestId: 'origin-06' }));
    const code = (await until(a.msgs, (m) => m.t === 'room' && m.room)).room.code;
    const b = await open();
    b.ws.send(JSON.stringify({ t: 'joinRoom', code }));
    await until(b.msgs, (m) => m.t === 'room' && m.room?.code === code);
    await until(a.msgs, (m) => m.t === 'room' && m.room?.members.length === 2);
    b.ws.close();
    const b2 = await open(b.welcome.sessionId);
    expect(b2.welcome.resumed).toBe(true);
    expect(b2.welcome.playerId).toBe(b.welcome.playerId);
    expect((await until(b2.msgs, (m) => m.t === 'room' && m.room)).room.code).toBe(code);
    a.ws.close();
    b2.ws.close();
  });
});
