// Phase 7.2.3.4-e E3：跨版本兼容测试的辅助脚本（不是测试文件本身）。
// 在某一个版本的代码里运行（当前工作区，或 git worktree 检出的旧版本），用进程内 RoomServer + 模拟客户端
// 跑 E2 的模拟场景，再加上 E3 补充的事件（重启通知、座位被取代、快捷聊天、普通聊天、AI 台词），
// 把每个模拟客户端收到的全部原始消息（JSON 往返后）写到一个文件，交给 client-eval.ts 用某个版本的客户端代码解析和显示。
// 用法（在要测试的版本的根目录）：npx tsx tests/e3/dump-server-messages.ts <输出文件>
// 这是模拟测试：不是真实网络，也不是真人多人。
import fs from 'node:fs';
import { RoomServer } from '../../server/rooms';
import { runScenario, SimClient } from '../e2-scenario';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(cond: () => boolean, ms = 8000, what = '') {
  const t = Date.now();
  while (!cond()) {
    if (Date.now() - t > ms) throw new Error('等待超时 ' + what);
    await wait(5);
  }
}

/** E3 补充事件：快捷聊天（双向）、普通聊天、德州牌桌（AI 可能说台词）、座位被另一个页面取代、服务器重启通知 */
async function extra(): Promise<Record<string, any[]>> {
  const srv = new RoomServer({ pace: 0.01, turnTimeMs: 300, disconnectGraceMs: 20 });
  clearInterval((srv as any).sweepTimer);
  const zh = new SimClient(srv, 'zh', '中文玩家');
  const en = new SimClient(srv, 'en', 'Emma');
  await zh.hello();
  await en.hello();
  zh.send({ t: 'createRoom', settings: { maxPlayers: 4, startingChips: 1000, smallBlind: 10, bigBlind: 20, turnSeconds: 30 } });
  await until(() => !!zh.room, 8000, 'room');
  en.send({ t: 'joinRoom', code: zh.room.code });
  await until(() => zh.room.members.length === 2, 8000, 'join');
  zh.send({ t: 'chat', text: '好牌！' }); // 快捷聊天：中文玩家发出
  await wait(30);
  en.send({ t: 'chat', text: '谢谢！' }); // 英文玩家点快捷聊天时，客户端发出的也是简体中文原文
  await wait(30);
  en.send({ t: 'chat', text: 'gl hf <b>' }); // 普通聊天
  await wait(30);
  zh.send({ t: 'addAI', personality: 'crazyFrog', difficulty: 'easy' });
  await wait(30);
  zh.send({ t: 'ready', ready: true });
  en.send({ t: 'ready', ready: true });
  await wait(30);
  zh.send({ t: 'startGame' });
  await until(() => !!zh.view, 8000, 'texas');
  // 让牌局跑一会（真人回合超时自动处理），AI 有机会说台词
  await wait(1500);
  // 同一个会话在另一个页面打开：旧连接收到“座位被取代”通知
  const en2 = new SimClient(srv, 'en-tab2', 'Emma');
  await en2.hello(en.sessionId);
  await wait(50);
  // 服务器重启通知
  srv.notifyShutdown();
  await wait(30);
  srv.dispose();
  return { zh: zh.raw, en: en.raw, 'en-tab2': en2.raw };
}

const out = process.argv[2];
if (!out) throw new Error('需要输出文件');
const { clients } = await runScenario();
const scenario = Object.fromEntries(clients.map((c) => [c.label, c.raw]));
const dump = { scenario, extra: await extra() };
fs.writeFileSync(out, JSON.stringify(dump));
const count = (g: Record<string, any[]>) => Object.values(g).reduce((a, b) => a + b.length, 0);
console.log(`dumped scenario=${count(scenario)} extra=${count(dump.extra)} → ${out}`);
process.exit(0);
