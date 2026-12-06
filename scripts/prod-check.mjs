// 线上健康检查（只读、低频率，可以每天跑一次）：npm run check:prod [网址]
// 检查：首页、首页引用的所有文件、安全响应头与缓存、缺失文件 404、/api/ws、其他网站的来源被拒绝、
//       WebSocket 连接 + 心跳、建房 → 用新连接加入（跨实例共享房间）→ 离开。
// 不需要任何密钥；只发送游戏本身允许的消息；不读取、不修改玩家数据。
import WebSocket from 'ws';

const SITE = (process.argv[2] || process.env.APC_PROD_URL || 'https://animal-poker-club.vercel.app').replace(/\/$/, '');
const WS_URL = SITE.replace(/^http/, 'ws') + '/api/ws';
const results = [];
const rec = (name, ok, note = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${note ? '  ' + note : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function timed(url, init) {
  const t = Date.now();
  const res = await fetch(url, { redirect: 'manual', ...init });
  const body = await res.arrayBuffer();
  return { res, ms: Date.now() - t, size: body.byteLength, text: () => Buffer.from(body).toString('utf8') };
}

class Client {
  constructor(name) {
    this.name = name;
    this.msgs = [];
  }
  async open() {
    this.ws = new WebSocket(WS_URL, { origin: SITE });
    this.ws.on('message', (d) => {
      try {
        const m = JSON.parse(d.toString());
        this.msgs.push(m);
        if (m.t === 'welcome') this.playerId = m.playerId;
        if (m.t === 'room') this.room = m.room;
      } catch {}
    });
    await new Promise((resolve, reject) => {
      this.ws.once('open', resolve);
      this.ws.once('error', reject);
      setTimeout(() => reject(new Error('连接超时')), 15000);
    });
    this.send({ t: 'hello', profile: { name: this.name, animal: { species: 'cat' } }, v: 5 });
    return this.wait(() => !!this.playerId, 15000);
  }
  send(m) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }
  async wait(cond, ms = 10000) {
    const t = Date.now();
    while (!cond()) {
      if (Date.now() - t > ms) return false;
      await sleep(25);
    }
    return true;
  }
  close() {
    this.ws?.close();
  }
}

async function main() {
  console.log(`线上健康检查：${SITE}（${new Date().toISOString()}）\n`);
  // 1. 首页
  const home = await timed(SITE + '/');
  const html = home.text();
  rec('首页 200', home.res.status === 200 && html.includes('Animal Poker Club'), `${home.res.status}，${home.ms} ms`);
  // 2. 首页引用的文件 + 主程序里引用的分包
  const refs = new Set([...html.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((m) => m[1]).filter((u) => !u.startsWith('//')));
  const main = [...refs].find((u) => /^\/assets\/index-.*\.js$/.test(u));
  if (main) {
    const js = (await timed(SITE + main)).text();
    for (const m of js.matchAll(/assets\/[A-Za-z0-9_.-]+\.(?:js|css)/g)) refs.add('/' + m[0]);
  }
  const bad = [];
  for (const u of refs) {
    const r = await fetch(SITE + u, { method: 'HEAD' });
    const type = r.headers.get('content-type') || '';
    // 找不到的文件会被改写成首页（200 + text/html），所以 .js / .css 还要检查类型
    if (r.status !== 200 || (/\.js$/.test(u) && !/javascript/.test(type)) || (/\.css$/.test(u) && !/css/.test(type))) bad.push(`${r.status} ${type} ${u}`);
  }
  rec(`静态文件（${refs.size} 个）`, refs.size > 0 && bad.length === 0, bad.slice(0, 5).join(' | '));
  // 安全响应头（vercel.json）：防止类型混淆、防止被其他网站嵌入
  const h = home.res.headers;
  const missingHdr = [
    ['x-content-type-options', /^nosniff$/i],
    ['x-frame-options', /^deny$/i],
    ['content-security-policy', /frame-ancestors 'none'/],
    ['referrer-policy', /./],
  ].filter(([k, re]) => !re.test(h.get(k) || '')).map(([k]) => k);
  rec('安全响应头', missingHdr.length === 0, missingHdr.length ? '缺少 ' + missingHdr.join(', ') : '');
  // 带哈希的文件长期缓存；缺失的文件回 404（不是首页内容）
  if (main) {
    const cc = (await fetch(SITE + main, { method: 'HEAD' })).headers.get('cache-control') || '';
    rec('主程序长期缓存', /immutable/.test(cc) && /max-age=31536000/.test(cc), cc);
  }
  const missing = await fetch(SITE + '/assets/__apc_health_missing__.js', { method: 'HEAD' });
  rec('缺失的 /assets 文件回 404', missing.status === 404, `${missing.status} ${missing.headers.get('content-type') || ''}`);
  // 3. /api/ws（普通 HTTP 请求应该回 426）
  const api = await timed(SITE + '/api/ws');
  rec('/api/ws 函数可用', api.res.status === 426, `${api.res.status}，${api.ms} ms`);
  // 其他网站的网页不能连接（APC_ALLOWED_ORIGINS / 同站默认值）：握手阶段应该被拒绝
  const foreign = await new Promise((resolve) => {
    const ws = new WebSocket(WS_URL, { origin: 'https://evil.example.com' });
    const done = (r) => {
      try {
        ws.terminate();
      } catch {}
      resolve(r);
    };
    ws.on('unexpected-response', (_q, res) => done(`拒绝 ${res.statusCode}`));
    ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', profile: { name: '来源检查', animal: { species: 'cat' } }, v: 5 })));
    ws.on('message', (d) => {
      try {
        if (JSON.parse(d.toString()).t === 'welcome') done('收到 welcome');
      } catch {}
    });
    ws.on('error', () => done('连接失败'));
    setTimeout(() => done('超时'), 15000);
  });
  rec('其他网站的来源被拒绝', /^拒绝 403$/.test(foreign), foreign);
  // 4. WebSocket：连接、welcome、心跳
  const a = new Client('健康检查');
  const t0 = Date.now();
  const welcomed = await a.open().catch((e) => (console.log('  ', e.message), false));
  rec('WebSocket 连接 + welcome', welcomed, `${Date.now() - t0} ms`);
  if (welcomed) {
    const rtts = [];
    for (let i = 0; i < 5; i++) {
      const n = a.msgs.length;
      const t = Date.now();
      a.send({ t: 'ping', time: t });
      if (await a.wait(() => a.msgs.slice(n).some((m) => m.t === 'pong'), 5000)) rtts.push(Date.now() - t);
      await sleep(200);
    }
    rec('心跳 ping / pong', rtts.length === 5, `往返 ${rtts.join(' / ')} ms`);
    // 5. 建房 → 另一条新连接加入（房间需要在实例之间共享）→ 两人离开
    a.send({ t: 'createRoom', settings: { maxPlayers: 2, startingChips: 1000, smallBlind: 10, bigBlind: 20, turnSeconds: 30 }, requestId: 'health-' + Date.now() });
    const created = await a.wait(() => !!a.room?.code);
    const b = new Client('健康检查客人');
    let joined = false;
    if (created && (await b.open().catch(() => false))) {
      b.send({ t: 'joinRoom', code: a.room.code });
      joined = await b.wait(() => b.room?.code === a.room.code) && (await a.wait(() => a.room.members.length === 2));
    }
    rec('建房 + 新连接加入同一房间', created && joined, created ? '' : '建房失败');
    b.send({ t: 'leaveRoom' });
    a.send({ t: 'leaveRoom' });
    await sleep(500);
    b.close();
  }
  a.close();
  const fails = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length} 项，失败 ${fails}`);
  process.exit(fails ? 1 : 0);
}
main().catch((e) => {
  console.error('检查中断：', e.message);
  process.exit(1);
});
