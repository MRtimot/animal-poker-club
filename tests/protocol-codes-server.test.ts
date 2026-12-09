// Phase 7.2.3.4-e E2：服务器在现有消息上附加可选的 code / params（error、ack）与 sys（系统聊天）。
// 这里全部是进程内测试：RoomServer + 假连接（“模拟客户端”）。它们是模拟测试，不是浏览器测试，也不是真人多人测试。
//
// E2-01 发送位置：rooms.ts 的每个 error / ack / 系统聊天都附代码；代码只来自 E1 的 messageCodes.ts
// E2-02 tagMessage：服务器可能发出的每条原文都有代码，并且与客户端（E1 的 MSG_REGISTRY 反查）选到同一个词典条目
// E2-03 模板参数：多个数值、多个名字、多种牌桌等级 / 机器 / 盲注 / 模式都取到正确的参数
// E2-04 原文一致：模拟场景的全部提示与 E2 之前的快照逐字相同（文字、条数、顺序、接收人）
// E2-05 兼容：旧客户端（ed5ceb0 的检查）、E1 客户端、混合的新旧系统聊天、中文 / 英文显示
// E2-06 安全：客户端不能伪造 code / params / sys；参数只来自服务器；内部错误不公开细节
// E2-07 重复动作、房间到期（三种原因）、老虎机遗漏的 4 条
// E2-08 协议：版本仍是 5，消息种类不变；fallback（未知原文、缺失 / 无效参数）
// E2-09 覆盖率：E1 的每个代码 / 枚举取值是否由服务器发出；每个发出的组合都有英文翻译（未覆盖项逐条列出）
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { openDatabase } from '../server/db/database';
import { AccountService } from '../server/account/accounts';
import { PERSONALITIES } from '../src/core/ai/ai';
import { RoomServer } from '../server/rooms';
import { meta, sysRef, tagMessage } from '../server/messageTags';
import { EXPIRY_MESSAGE } from '../server/roomLifetime';
import { MSG_CODES, MSG_PARAMS, SYS_CODES, SYS_PARAMS, checkMsgMeta, checkSysRef, isMsgCode, isSysCode } from '../src/core/messageCodes';
import { MSG_REGISTRY, SYS_REGISTRY, pickKey } from '../src/ui/common/messageRegistry';
import { describeServerMessage, matchServerMessage } from '../src/ui/common/serverText';
import { systemChatText } from '../src/ui/common/systemChat';
import { parseServerMessage } from '../src/net/validate';
import { PROTOCOL_VERSION, BLIND_OPTIONS } from '../src/core/protocol';
import { GAME_MODES, ROOM_GAME_MODES } from '../src/core/gameMode';
import { REFILL_USED_UP, ROOM_REBUYS_USED_UP, REFILLS_PER_DAY, ROOM_REBUYS } from '../src/core/refill';
import { TABLE_TIERS, betError as bjBetError } from '../src/core/blackjack/rules';
import { BAC_TIERS, bacBetError } from '../src/core/baccarat/rules';
import { MACHINES } from '../src/core/slot/machines';
import { betError as slotBetError } from '../src/core/slot/evaluate';
import { runScenario, SimClient, textLine, type Transcript } from './e2-scenario';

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

/** ed5ceb0 版本的 parseServerMessage 对这几种消息的检查（复制；与 E1 测试里的同一份），证明“新服务器 + 旧客户端”仍被接受 */
function oldClientAccepts(m: any): boolean {
  const isObj = (x: unknown) => typeof x === 'object' && x !== null && !Array.isArray(x);
  const validChat = (c: any) => isObj(c) && typeof c.id === 'string' && typeof c.from === 'string' && typeof c.text === 'string' && typeof c.kind === 'string';
  switch (m.t) {
    case 'ack':
      return typeof m.actionId === 'string' && typeof m.ok === 'boolean';
    case 'error':
    case 'notice':
      return typeof m.message === 'string';
    case 'chat':
      return validChat(m.message);
    case 'chatHistory':
      return Array.isArray(m.messages) && m.messages.every(validChat);
    default:
      return true;
  }
}

/** 一条 error / ack：服务器给的代码 + 参数，与客户端只看原文时反查到的是不是同一个词典条目 */
function sameEntry(message: string, tag: { code?: string; params?: Record<string, unknown> }) {
  const hit = matchServerMessage(message);
  if (!hit || !tag.code) return { hit: !!hit, same: false };
  const ok = checkMsgMeta(tag.code, tag.params);
  if (!ok) return { hit: true, same: false };
  return { hit: true, same: ok.code === hit.code && pickKey(MSG_REGISTRY[ok.code], ok.params) === hit.key };
}

/** 进程内服务器 + 一个登录玩家（老虎机需要账号） */
function setup(opts: Partial<ConstructorParameters<typeof RoomServer>[0]> = {}) {
  const db = openDatabase(':memory:');
  const accounts = new AccountService(db);
  const { userId } = accounts.loginWithIdentity({ provider: 'dev', subject: 'e2t', name: '测试' });
  const srv = new RoomServer({ pace: 0.01, turnTimeMs: 600_000, disconnectGraceMs: 20, accounts, ...opts });
  clearInterval((srv as any).sweepTimer);
  return { db, accounts, userId, srv };
}
const sysOf = (c: SimClient) => c.raw.filter((m) => m.t === 'chat' && m.message.kind === 'system').map((m) => m.message);
const errorsOf = (c: SimClient) => c.raw.filter((m) => m.t === 'error' || (m.t === 'ack' && !m.ok));

// ─────────────────────────────────────────────────────────────

describe('E2-01 发送位置：每个 error / ack / 系统聊天都附代码；代码只来自 E1', () => {
  const rooms = read('server/rooms.ts');
  const tags = read('server/messageTags.ts');

  it('rooms.ts：每个 tx.error / err 都带第二个参数（meta 或 reply 的 tag）；每个直接构造的 error / 失败 ack 都展开 meta', () => {
    const errCalls = [...rooms.matchAll(/(?:\berr|tx\.error)\(([^;\n]*)\);?/g)].map((m) => m[0]).filter((s) => !/^err\(message/.test(s));
    expect(errCalls.length).toBeGreaterThanOrEqual(30);
    expect(errCalls.filter((s) => !/, (?:meta\(|tag\))/.test(s))).toEqual([]);
    const literal = rooms.split('\n').filter((l) => /t: 'error', message|ok: false, message:/.test(l));
    // 11 个直接发送的位置 + Tx.error 与 err 两个辅助函数（展开 tag）
    expect(literal.length).toBe(13);
    expect(literal.filter((l) => !/\.\.\.(?:meta\(|tag\b)/.test(l))).toEqual([]);
    // 4 个牌局出口：同一个 tag 同时给 ack 与 error
    expect(rooms.match(/const tag = message \? tagMessage\(message\) : \{\};/g)?.length).toBe(4);
    expect(rooms.match(/\.\.\.tag, \.\.\.\(duplicate \? \{ duplicate \} : \{\}\)/g)?.length).toBe(4);
    expect(rooms.match(/if \(message\) tx\.error\(message, tag\);/g)?.length).toBe(4);
  });

  it('rooms.ts：每个系统聊天都带 sysRef；removeMember 的 5 个调用都用 E1 的离开原因；到期用 roomLifetime 的原因', () => {
    const sys = [...rooms.matchAll(/\b(?:tx|t)\.system\(([^\n]*)\);/g)].map((m) => m[0]);
    expect(sys.length).toBe(17);
    expect(sys.filter((s) => !s.includes('sysRef('))).toEqual([]);
    const removes = [...rooms.matchAll(/this\.removeMember\(tx, [^,]+, ([^)]*?)(?:, true)?\);/g)].map((m) => m[1]);
    expect(removes).toEqual(["'closed'", "'idle'", "target.isAI ? 'ai' : 'kicked'", "'left'"]);
    const reasons = (SYS_PARAMS.MEMBER_REMOVED.reason as { values: readonly string[] }).values;
    const table = /const REMOVED_TEXT = \{([^}]+)\}/.exec(rooms)![1];
    expect([...table.matchAll(/(\w+): '/g)].map((m) => m[1]).sort()).toEqual([...reasons].sort());
    expect(rooms).toContain("this.expireRoom(tx, e.reason);");
    expect(rooms).toContain("...meta('ROOM_CLOSED', { reason })");
  });

  it('服务器里出现的每个代码都是 E1 的代码；server/ 不另外定义代码表、参数类型或校验', () => {
    const quoted = [...(rooms + tags).matchAll(/(?:meta|sysRef)\('([A-Z_]+)'|\['([A-Z_]+)'(?:, \{|\])/g)].map((m) => m[1] ?? m[2]);
    expect(quoted.length).toBeGreaterThan(80);
    expect(quoted.filter((c) => !isMsgCode(c) && !isSysCode(c))).toEqual([]);
    const walk = (dir: string): string[] =>
      fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(`${dir}/${d.name}`) : /\.ts$/.test(d.name) ? [`${dir}/${d.name}`] : []));
    // 只有 messageTags.ts 引用 messageCodes（值）；rooms.ts 只引用类型
    expect(walk('server').filter((f) => /from '\.\.\/src\/core\/messageCodes'/.test(read(f)))).toEqual(['server/messageTags.ts', 'server/rooms.ts']);
    expect(rooms).toMatch(/import type \{ SysRef \} from '\.\.\/src\/core\/messageCodes';/);
    expect(tags).toMatch(/import \{ checkMsgMeta, checkSysRef, type MsgCode, type SysCode, type SysRef \} from '\.\.\/src\/core\/messageCodes';/);
    for (const f of walk('server')) expect(read(f)).not.toMatch(/MSG_PARAMS|SYS_PARAMS|ParamSpec|oneOf\(|PARAM_LIMITS/);
  });
});

// ─────────────────────────────────────────────────────────────

/** 服务器可能发给玩家的全部原文（与 I18N-18 相同的提取方式，加上 E1 最终审查补充的 4 条与老虎机 betError 的 4 条） */
function serverTexts(): string[] {
  const rooms = read('server/rooms.ts');
  const fromRooms = [
    ...[...rooms.matchAll(/(?:\berr|tx\.error|reply)\(\s*'([^']+)'/g)].map((m) => m[1]),
    ...[...rooms.matchAll(/(?:\berr|tx\.error|reply)\(\s*`([^`]+)`/g)].map((m) => m[1]),
    ...[...rooms.matchAll(/message: '([^']+)'/g)].map((m) => m[1]),
    ...[...rooms.matchAll(/\? '([^']*[一-鿿][^']*)'\s*$/gm)].map((m) => m[1]),
    '这一手牌已经结束',
  ];
  const ctrl = ['src/core/game/controller.ts', 'src/core/blackjack/controller.ts', 'src/core/baccarat/controller.ts', 'src/core/slot/controller.ts'];
  const fromCtrl = ctrl.flatMap((f) => [...read(f).matchAll(/return '([^']*[一-鿿][^']*)'/g)].map((m) => m[1]));
  const slotPhase = [...read('src/core/slot/controller.ts').matchAll(/\? '([^'\n]*[一-鿿][^'\n]*)' : '([^'\n]*[一-鿿][^'\n]*)'/g)].flatMap((m) => [m[1], m[2]]);
  const engines = ['src/core/table/engine.ts', 'src/core/blackjack/engine.ts', 'src/core/baccarat/engine.ts', 'src/core/slot/engine.ts', 'src/core/slot/evaluate.ts'];
  const fromEngines = engines.flatMap((f) => [...read(f).matchAll(/new (?:Poker|Blackjack|Baccarat|Slot)Error\(\s*(?:[^'`()]*\?\s*)?['`]([^'`]+)['`](?:\s*:\s*'([^']+)')?/g)].flatMap((m) => [m[1], m[2]].filter(Boolean) as string[]));
  const rules = ['src/core/blackjack/rules.ts', 'src/core/baccarat/rules.ts', 'src/core/slot/evaluate.ts'].flatMap((f) => [...read(f).matchAll(/return ['`]([^'`]*[一-鿿][^'`]*)['`]/g)].map((m) => m[1]));
  // 老虎机 betError 的“只能是 …”是带 join 的模板字符串，上面的正则取不到，直接加上（与 NEW_SLOT 相同）
  return [...new Set([...fromRooms, ...fromCtrl, ...slotPhase, ...fromEngines, ...rules, ...NEW_SLOT, REFILL_USED_UP, ROOM_REBUYS_USED_UP])]
    .map((s) => s.replace(/\$\{m\.bets\.join\(' \/ '\)\}/, '5 / 10 / 25').replace(/\$\{this\.phase\}|\$\{to\}|\$\{next\}/g, 'betting').replace(/\$\{[^}]+\}/g, '3'))
    .filter((s) => HAN.test(s) && !s.includes('${'));
}
/** 由房间寿命规则发出（ROOM_CLOSED，直接附代码，不经过 tagMessage） */
const EXPIRY_TEXTS = new Set(Object.values(EXPIRY_MESSAGE));
/** 只在程序出错时出现的内部错误（与 I18N-18 的列表相同） */
const INTERNAL = [/^非法的阶段跳转/, /^玩家已在桌上$/, /^牌桌已满/, /^上一手牌尚未结束$/, /^至少需要 2 名有筹码的玩家$/, /^现在不能开牌$/, /^还有牌没有公开$/, /^现在不是庄家的回合$/, /^未知操作$/, /^现在不能停止下注$/, /^现在不能发牌$/, /^老虎机状态不能/, /^随机数超出范围$/, /^没有正在进行的转动$/];
const NEW_SLOT = ['下注必须是整数', '下注必须大于 0', '这台机器的下注只能是 5 / 10 / 25', '虚拟金币不够这一注'];

describe('E2-02 tagMessage：服务器原文 → E1 代码（与客户端反查选到同一个词典条目）', () => {
  const all = serverTexts();

  it('提取到的原文数量合理，包含老虎机 betError 的 4 条与 evaluateSpin 的“无效的下注”', () => {
    expect(all.length).toBeGreaterThan(90);
    for (const s of [...NEW_SLOT, '无效的下注']) expect(all).toContain(s);
  });

  it('每条（房间直接发送的除外）都得到代码，且通过 E1 校验；内部错误只附 INTERNAL、不带参数', () => {
    const missing: string[] = [];
    for (const s of all) {
      const t = tagMessage(s);
      const internal = INTERNAL.some((re) => re.test(s));
      if (!t.code) {
        // 只在 rooms.ts 的发送位置直接附代码的原文（例如“房间已满”）不经过 tagMessage
        if (!matchServerMessage(s) && !EXPIRY_TEXTS.has(s)) missing.push(s);
        continue;
      }
      expect(checkMsgMeta(t.code, t.params), s).not.toBeNull();
      if (internal) expect(t, s).toEqual({ code: 'INTERNAL' });
    }
    expect(missing).toEqual([]);
    for (const s of all.filter((x) => INTERNAL.some((re) => re.test(x)))) expect(tagMessage(s), s).toEqual({ code: 'INTERNAL' });
  });

  it('tagMessage 给出的代码 + 参数与客户端只看原文时反查到的词典条目相同（92 条反查范围内的每一条）', () => {
    const checked: string[] = [];
    const differ: string[] = [];
    for (const s of all) {
      const t = tagMessage(s);
      if (!t.code || !matchServerMessage(s)) continue;
      checked.push(s);
      if (!sameEntry(s, t).same) differ.push(`${s} → ${JSON.stringify(t)}`);
    }
    expect(differ).toEqual([]);
    const tagged = all.filter((s) => tagMessage(s).code);
    const internal = all.filter((s) => INTERNAL.some((re) => re.test(s)));
    console.log(`E2-02 原文 ${all.length} 条：tagMessage 认得 ${tagged.length}（其中内部错误 ${internal.length}），与客户端反查逐条比较 ${checked.length} 条，不同 ${differ.length}；只在发送位置直接附代码 ${all.length - tagged.length}`);
    expect(checked.length).toBeGreaterThan(50);
  });

  it('老虎机遗漏的 4 条：INVALID_BET（variant slot）/ INSUFFICIENT_FUNDS；下注选项列表不进参数；英文有具体说法', () => {
    expect(NEW_SLOT.map((s) => tagMessage(s))).toEqual([
      { code: 'INVALID_BET', params: { variant: 'slot' } },
      { code: 'INVALID_BET', params: { variant: 'slot' } },
      { code: 'INVALID_BET', params: { variant: 'slot' } },
      { code: 'INSUFFICIENT_FUNDS' },
    ]);
    for (const s of NEW_SLOT) {
      const before = describeServerMessage({ message: s }, 'en', 'action');
      const after = describeServerMessage({ message: s, ...tagMessage(s) }, 'en', 'action');
      expect(before.via, s).toBe('fallback');
      expect(after.via, s).toBe('code');
      expect(HAN.test(after.text), s).toBe(false);
      expect(describeServerMessage({ message: s, ...tagMessage(s) }, 'zh-CN').text).toBe(s);
    }
  });

  it('认不出的文字不附代码（不猜）；相似但不同的文字也不附', () => {
    for (const s of ['', ' ', '随便一句话', '无效操作 ', ' 无效操作', '最低下注', '最低下注 abc', '最低下注 -5', '最低下注 1.5', '最低下注 99999999999999', '这台机器的下注只能是 abc', '加注至少到 ', 'INTERNAL', '__proto__', 'constructor', 'toString'])
      expect(tagMessage(s), JSON.stringify(s)).toEqual({});
  });
});

// ─────────────────────────────────────────────────────────────

describe('E2-03 模板参数：多个取值都正确', () => {
  it('21 点最低 / 最高下注：每个牌桌等级（规则模块真实产生的原文）', () => {
    for (const tier of TABLE_TIERS) {
      const lo = bjBetError(tier.minBet - 1, 1e9, tier)!;
      const hi = bjBetError(tier.maxBet + 1, 1e9, tier)!;
      expect(tagMessage(lo)).toEqual({ code: 'INVALID_BET', params: { variant: 'min', n: tier.minBet } });
      expect(tagMessage(hi)).toEqual({ code: 'INVALID_BET', params: { variant: 'max', n: tier.maxBet } });
      expect(describeServerMessage({ message: lo, ...tagMessage(lo) }, 'en').text).toBe(describeServerMessage({ message: lo }, 'en').text);
    }
  });

  it('百家乐每个区最低 / 最高：每个牌桌等级', () => {
    for (const tier of BAC_TIERS) {
      const lo = bacBetError({ player: tier.minBet - 1 }, 1e9, tier)!;
      const hi = bacBetError({ banker: tier.maxBet + 1 }, 1e9, tier)!;
      expect(tagMessage(lo)).toEqual({ code: 'INVALID_BET', params: { variant: 'spotMin', n: tier.minBet } });
      expect(tagMessage(hi)).toEqual({ code: 'INVALID_BET', params: { variant: 'spotMax', n: tier.maxBet } });
    }
  });

  it('老虎机：每台机器的“只能是 …”都附 variant slot、不带下注列表', () => {
    for (const m of Object.values(MACHINES)) {
      const s = slotBetError(m, 7777, 1e9)!;
      expect(s).toMatch(/^这台机器的下注只能是 /);
      expect(tagMessage(s)).toEqual({ code: 'INVALID_BET', params: { variant: 'slot' } });
    }
  });

  it('加注至少到 n、补给次数：多个数值', () => {
    for (const n of [0, 1, 40, 1234, 999_999_999]) expect(tagMessage(`加注至少到 ${n}`)).toEqual({ code: 'INVALID_RAISE', params: { variant: 'min', n } });
    expect(tagMessage(REFILL_USED_UP)).toEqual({ code: 'REFILL_DAILY_LIMIT', params: { n: REFILLS_PER_DAY } });
    expect(tagMessage(ROOM_REBUYS_USED_UP)).toEqual({ code: 'ROOM_REBUY_LIMIT', params: { n: ROOM_REBUYS } });
    expect(describeServerMessage({ message: REFILL_USED_UP, ...tagMessage(REFILL_USED_UP) }, 'en').text).toBe(describeServerMessage({ message: REFILL_USED_UP }, 'en').text);
  });

  it('还有玩家没有准备 / 人数不够（模拟客户端）：1～3 个名字（含空格、间隔号）；人数取玩法的最少人数', async () => {
    const { srv } = setup();
    const host = new SimClient(srv, 'h', '房主');
    await host.hello();
    host.send({ t: 'createRoom', settings: { maxPlayers: 6, startingChips: 1000, smallBlind: 10, bigBlind: 20, turnSeconds: 30 } });
    await until(() => !!host.room);
    host.send({ t: 'startGame' });
    await until(() => errorsOf(host).length === 1);
    expect(errorsOf(host)[0]).toEqual({ t: 'error', message: `至少需要 ${GAME_MODES['texas-holdem'].minPlayers} 名玩家（可以添加 AI）`, code: 'NOT_ENOUGH_PLAYERS', params: { n: 2 } });
    const names = ['小橘', 'Bob Lee', '阿·福'];
    for (let i = 0; i < names.length; i++) {
      const g = new SimClient(srv, 'g' + i, names[i]);
      await g.hello();
      g.send({ t: 'joinRoom', code: host.room.code });
      await until(() => host.room.members.length === i + 2);
      host.send({ t: 'startGame' });
      await until(() => errorsOf(host).length === i + 2);
      const e = errorsOf(host).at(-1);
      expect(e.message).toBe(`还有玩家没有准备：${names.slice(0, i + 1).join('、')}`);
      expect(e.params).toEqual({ names: names.slice(0, i + 1) });
      expect(describeServerMessage(e, 'en').text).toContain(names.slice(0, i + 1).join(', '));
    }
    // 昵称规则（nicknameError）不允许“、”，所以名字列表按“、”拆分不会出错；带代码时名字整体来自参数
    expect(describeServerMessage(errorsOf(host).at(-1), 'en').text).toContain('小橘, Bob Lee, 阿·福');
    srv.dispose();
  }, 20_000);

  it('欢迎语（模拟客户端）：每个牌桌等级、每台机器、每种盲注；参数与原文用的是同一份数据', async () => {
    const { srv, userId } = setup();
    const seen: { text: string; sys: any }[] = [];
    let i = 0;
    const solo = async (settings: object, uid: string | null = null) => {
      const c = new SimClient(srv, 'w' + i, '欢迎' + i++, uid);
      await c.hello();
      c.send({ t: 'startSolo', settings: { startingChips: 1000, smallBlind: 10, bigBlind: 20, opponents: [], ...settings } });
      await until(() => sysOf(c).length > 0);
      seen.push(sysOf(c)[0]);
      c.send({ t: 'leaveRoom' });
      await wait(20);
    };
    for (const t of TABLE_TIERS) await solo({ blackjack: { dealer: 'auto', tier: t.id } });
    for (const t of BAC_TIERS) await solo({ baccarat: { dealer: 'auto', tier: t.id } });
    for (const [sb, bb] of BLIND_OPTIONS) await solo({ smallBlind: sb, bigBlind: bb, opponents: [{ personality: 'smartCat', difficulty: 'easy' }] });
    for (const m of Object.values(MACHINES)) await solo({ slot: { machine: m.id } }, userId);
    expect(seen.map((x) => x.sys)).toEqual([
      ...TABLE_TIERS.map((t) => ({ code: 'WELCOME_BLACKJACK', params: { tier: t.id } })),
      ...BAC_TIERS.map((t) => ({ code: 'WELCOME_BACCARAT', params: { tier: t.id } })),
      ...BLIND_OPTIONS.map(([sb, bb]) => ({ code: 'WELCOME_TEXAS', params: { sb, bb } })),
      ...Object.values(MACHINES).map((m) => ({ code: 'WELCOME_SLOT', params: { machine: m.id } })),
    ]);
    for (const x of seen) {
      expect(systemChatText(x.text, 'zh-CN', x.sys)).toBe(x.text);
      // 有 sys 与只看原文，英文结果相同（原文反查本来就认得这些欢迎语）
      expect(systemChatText(x.text, 'en', x.sys), x.text).toBe(systemChatText(x.text, 'en'));
      expect(HAN.test(systemChatText(x.text, 'en', x.sys)), x.text).toBe(false);
    }
    srv.dispose();
  }, 30_000);

  it('模式切换、AI 加入（每种性格）、房间代码（模拟客户端）', async () => {
    const { srv } = setup();
    const host = new SimClient(srv, 'h', '房主');
    await host.hello();
    host.send({ t: 'createRoom', settings: { maxPlayers: 6, startingChips: 1000, smallBlind: 10, bigBlind: 20, turnSeconds: 30 } });
    await until(() => !!host.room);
    for (const mode of ['blackjack-21', 'baccarat', 'texas-holdem']) {
      host.send({ t: 'setMode', gameMode: mode });
      await until(() => sysOf(host).some((m) => m.sys?.code === 'MODE_CHANGED' && m.sys.params.mode === mode));
    }
    for (const p of ['aggressiveFox', 'cautiousPanda', 'crazyFrog', 'smartCat', 'luckyRabbit']) {
      host.send({ t: 'addAI', personality: p, difficulty: 'easy' });
      await until(() => sysOf(host).some((m) => m.sys?.code === 'AI_JOINED' && m.sys.params.personality === p), 6000, p);
    }
    const created = sysOf(host)[0];
    expect(created.sys).toEqual({ code: 'ROOM_CREATED', params: { code: host.room.code } });
    for (const m of sysOf(host)) {
      expect(checkSysRef(m.sys), m.text).not.toBeNull();
      expect(systemChatText(m.text, 'en', m.sys), m.text).toBe(systemChatText(m.text, 'en'));
    }
    srv.dispose();
  }, 20_000);
});

// ─────────────────────────────────────────────────────────────

describe('E2-04～05 模拟场景：原文与 E2 之前逐字相同；新旧客户端都能读', () => {
  let result: Awaited<ReturnType<typeof runScenario>>;
  const get = async () => (result ??= await runScenario());

  it('全部提示的文字、条数、顺序、接收人与 E2 之前的快照（tests/fixtures/e2-baseline.json）相同', async () => {
    const { transcript } = await get();
    const baseline = JSON.parse(read('tests/fixtures/e2-baseline.json')) as Transcript;
    expect(transcript).toEqual(baseline);
    expect(Object.values(baseline).flat().length).toBe(156);
  }, 60_000);

  it('每条 error / 失败 ack 都带 E1 代码（参数已规范化）；每条系统聊天都带 sys；notice 不变', async () => {
    const { clients } = await get();
    let errors = 0;
    let systems = 0;
    for (const c of clients)
      for (const m of c.raw) {
        if (m.t === 'error' || (m.t === 'ack' && !m.ok)) {
          errors++;
          expect(m.code, m.message).toBeDefined();
          const ok = checkMsgMeta(m.code, m.params);
          expect(ok, m.message).not.toBeNull();
          expect(m.params ?? {}).toEqual({ ...ok!.params });
          if (m.params) expect(Object.keys(m.params).length).toBeGreaterThan(0);
        }
        if (m.t === 'ack' && m.ok) expect('code' in m || 'params' in m).toBe(false);
        for (const s of m.t === 'chat' ? [m.message] : m.t === 'chatHistory' ? m.messages : []) {
          if (s.kind !== 'system') {
            expect('sys' in s).toBe(false);
            continue;
          }
          systems++;
          expect(checkSysRef(s.sys), s.text).not.toBeNull();
        }
        if (m.t === 'notice') expect(Object.keys(m).sort()).toEqual(['kind', 'message', 't']);
      }
    expect(errors).toBe(84);
    expect(systems).toBeGreaterThan(100);
  }, 60_000);

  it('旧客户端（ed5ceb0 的检查）接受全部消息；E1 客户端解析后保留 code / params / sys', async () => {
    const { clients } = await get();
    for (const c of clients)
      for (const m of c.raw) {
        expect(oldClientAccepts(m), JSON.stringify(m)).toBe(true);
        const parsed = parseServerMessage(JSON.stringify(m)) as any;
        expect(parsed, m.t).not.toBeNull();
        if (m.code) expect([parsed.code, parsed.params ?? {}]).toEqual([m.code, m.params ?? {}]);
        if (m.t === 'chat' && m.message.sys) expect(parsed.message.sys).toEqual(m.message.sys);
      }
  }, 60_000);

  it('中文显示与原文逐字相同；英文：有代码与只看原文结果相同（反查认得的），没有中文', async () => {
    const { clients } = await get();
    const diff: string[] = [];
    for (const c of clients)
      for (const m of c.raw) {
        if (m.t === 'error' || (m.t === 'ack' && !m.ok)) {
          const fb = m.t === 'ack' ? 'action' : 'error';
          expect(describeServerMessage(m, 'zh-CN', fb).text).toBe(m.message);
          const withCode = describeServerMessage(m, 'en', fb);
          const textOnly = describeServerMessage({ message: m.message }, 'en', fb);
          expect(withCode.via, m.message).toBe('code');
          // 玩家名字原样显示（可能是中文），去掉名字后不应再有中文
          const names: string[] = m.params?.names ?? [];
          expect(HAN.test(names.reduce((t, n) => t.split(n).join(''), withCode.text)), m.message).toBe(false);
          if (textOnly.via !== 'fallback' && (withCode.text !== textOnly.text || withCode.severity !== textOnly.severity)) diff.push(m.message);
        }
        for (const s of m.t === 'chat' ? [m.message] : m.t === 'chatHistory' ? m.messages : []) {
          if (s.kind !== 'system') continue;
          expect(systemChatText(s.text, 'zh-CN', s.sys)).toBe(s.text);
          if (systemChatText(s.text, 'en', s.sys) !== systemChatText(s.text, 'en')) diff.push(s.text);
        }
      }
    expect(diff).toEqual([]);
  }, 60_000);

  it('同一房间两位玩家收到的系统聊天逐字节相同（服务器不按语言区分）', async () => {
    const { clients } = await get();
    const byId = new Map<string, string>();
    let shared = 0;
    for (const c of clients)
      for (const m of c.raw.filter((x) => x.t === 'chat')) {
        const s = JSON.stringify(m);
        const prev = byId.get(m.message.id);
        if (prev !== undefined) {
          shared++;
          expect(s).toBe(prev);
        } else byId.set(m.message.id, s);
      }
    expect(shared).toBeGreaterThan(20);
  }, 60_000);

  it('新旧系统聊天混合（旧实例写入的没有 sys、新实例写入的有）：E1 客户端逐条处理，显示与原来相同', async () => {
    const { clients } = await get();
    const history = clients.find((c) => c.label === 'B')!.raw.filter((m) => m.t === 'chatHistory').at(-1);
    const mixed = { ...history, messages: history.messages.map((s: any, i: number) => (i % 2 ? (({ sys, ...rest }) => rest)(s) : s)) };
    const parsed = parseServerMessage(JSON.stringify(mixed)) as any;
    expect(parsed.messages.filter((s: any) => s.sys).length).toBe(Math.ceil(history.messages.length / 2));
    expect(parsed.messages.map((s: any) => systemChatText(s.text, 'en', s.sys))).toEqual(history.messages.map((s: any) => systemChatText(s.text, 'en', s.sys)));
    expect(oldClientAccepts(mixed)).toBe(true);
  }, 60_000);
});

// ─────────────────────────────────────────────────────────────

describe('E2-06 安全：客户端不能伪造 code / params / sys；参数只来自服务器', () => {
  it('聊天带伪造的 kind / sys / code / params：广播出去的是普通聊天，没有这些字段；冒充系统文字也只是普通聊天', async () => {
    const { srv } = setup();
    const a = new SimClient(srv, 'a', '甲');
    const b = new SimClient(srv, 'b', '乙');
    await a.hello();
    await b.hello();
    a.send({ t: 'createRoom', settings: { maxPlayers: 4, startingChips: 1000, smallBlind: 10, bigBlind: 20, turnSeconds: 30 } });
    await until(() => !!a.room);
    b.send({ t: 'joinRoom', code: a.room.code });
    await until(() => a.room.members.length === 2);
    a.send({ t: 'chat', text: '房主将大家带回了大厅', kind: 'system', from: 'system', sys: { code: 'BACK_TO_LOBBY' }, code: 'ROOM_CLOSED', params: { reason: 'waiting' } });
    a.send({ t: 'chat', text: 'hi', message: { kind: 'system', sys: { code: 'NEW_HOST', params: { name: '乙' } } } });
    await until(() => b.raw.filter((m) => m.t === 'chat' && m.message.from === a.playerId).length === 2);
    for (const m of b.raw.filter((x) => x.t === 'chat' && x.message.from === a.playerId)) {
      expect(m.message.kind).toBe('chat');
      expect(Object.keys(m.message).sort()).toEqual(['from', 'id', 'kind', 'name', 'text', 'time']);
      expect('code' in m || 'params' in m).toBe(false);
    }
    srv.dispose();
  });

  it('牌局动作带伪造的 code / params：ack 的代码只由服务器的原文决定', async () => {
    const { srv } = setup();
    const a = new SimClient(srv, 'a', '甲');
    await a.hello();
    a.send({ t: 'startSolo', settings: { startingChips: 1000, smallBlind: 10, bigBlind: 20, opponents: [], blackjack: { dealer: 'auto', tier: 'low' } } });
    await until(() => a.bj?.phase === 'betting');
    a.send({ t: 'bj', cmd: { type: 'bet', amount: 1, code: 'INTERNAL' }, actionId: 'f1', round: a.bj.round, code: 'SERVER_SHUTDOWN', params: { action: 'start', n: 999 }, sys: { code: 'NEW_HOST' } });
    await until(() => a.raw.some((m) => m.t === 'ack' && m.actionId === 'f1'));
    const ack = a.raw.find((m) => m.t === 'ack' && m.actionId === 'f1');
    expect(ack).toEqual({ t: 'ack', actionId: 'f1', ok: false, message: '最低下注 10', code: 'INVALID_BET', params: { variant: 'min', n: 10 } });
    srv.dispose();
  });

  it('名字由服务器清理后才进参数：不合规的昵称（DEL、尖括号、控制字符、“、”、冒充系统）换成服务器生成的名字，sys 的 name 与原文相同', async () => {
    const { srv } = setup();
    const host = new SimClient(srv, 'h', '房主');
    await host.hello();
    host.send({ t: 'createRoom', settings: { maxPlayers: 6, startingChips: 1000, smallBlind: 10, bigBlind: 20, turnSeconds: 30 } });
    await until(() => !!host.room);
    const odd = ['甲\u007f乙', '<b>丙</b>', 'x\u0001y', '小、橘', '系统'];
    // 'x\u0001y' 去掉控制字符后是合规的 'xy'；其余的换成服务器生成的“玩家 + 数字”
    for (const [i, n] of odd.entries()) {
      const g = new SimClient(srv, 'g' + i, n);
      await g.hello();
      g.send({ t: 'joinRoom', code: host.room.code });
      await until(() => host.room.members.length === i + 2);
    }
    await until(() => sysOf(host).filter((m) => m.text.endsWith(' 加入了房间')).length === odd.length);
    const joins = sysOf(host).filter((m) => m.text.endsWith(' 加入了房间'));
    expect(joins.map((j) => j.sys.params.name).filter((n) => !/^玩家\d{4}$/.test(n))).toEqual(['xy']);
    for (const j of joins) {
      expect(j.sys.code).toBe('PLAYER_JOINED');
      expect(j.sys.params.name).not.toMatch(/[<>\u0000-\u001f\u007f、]|系统/);
      expect(j.text).toBe(`${j.sys.params.name} 加入了房间`);
    }
    srv.dispose();
  });

  it('参数不合格时不附代码（消息照常）：meta / sysRef 都经过 E1 白名单', () => {
    expect(meta('HOST_ONLY', { action: 'bogus' })).toEqual({});
    expect(meta('HOST_ONLY', { action: 'start', extra: 1 })).toEqual({});
    expect(meta('NOT_ENOUGH_PLAYERS', { n: -1 })).toEqual({});
    expect(meta('NOT_ENOUGH_PLAYERS', { n: 1.5 })).toEqual({});
    expect(meta('PLAYERS_NOT_READY', { names: Array.from({ length: 9 }, (_, i) => 'p' + i) })).toEqual({});
    expect(meta('PLAYERS_NOT_READY', { names: ['a<b'] })).toEqual({});
    expect(meta('ROOM_CLOSED', { reason: 'boom' })).toEqual({});
    expect(meta('NOPE' as any)).toEqual({});
    expect(sysRef('PLAYER_JOINED', { name: 'a\u007f' })).toBeUndefined();
    expect(sysRef('PLAYER_JOINED', { name: 'x'.repeat(65) })).toBeUndefined();
    expect(sysRef('ROOM_CREATED', { code: 'abc' })).toBeUndefined();
    expect(sysRef('NOPE' as any)).toBeUndefined();
    // 合格的结果是普通对象（不是冻结的无原型对象），JSON 往返相同
    const ok = meta('PLAYERS_NOT_READY', { names: ['甲', '乙'] });
    expect(Object.getPrototypeOf(ok.params)).toBe(Object.prototype);
    expect(JSON.parse(JSON.stringify(ok))).toEqual(ok);
    expect(meta('ROOM_FULL')).toEqual({ code: 'ROOM_FULL' });
  });

  it('内部错误：只附 INTERNAL、没有参数，阶段名等细节不会进入参数；原文与以前相同（公开范围不变）', () => {
    for (const s of ['非法的阶段跳转：betting → dealing', '老虎机状态不能从 idle 跳到 spinning', '未知操作', '随机数超出范围']) {
      expect(tagMessage(s)).toEqual({ code: 'INTERNAL' });
      const n = describeServerMessage({ message: s, ...tagMessage(s) }, 'en', 'action');
      expect(n.text).not.toMatch(/betting|dealing|idle|spinning/);
    }
    // 服务器源代码里没有把错误对象的 stack / 内部字段放进任何消息
    expect(read('server/rooms.ts')).not.toMatch(/\.stack|message: String\(err|message: err\.|message: e\./);
  });
});

// ─────────────────────────────────────────────────────────────

describe('E2-07 重复动作、房间到期、补给', () => {
  it('重复动作：第二次的 ack 文字、代码、参数与第一次相同，duplicate=true；recentActions 仍只保存原文', async () => {
    const { srv } = setup();
    const a = new SimClient(srv, 'a', '甲');
    await a.hello();
    a.send({ t: 'startSolo', settings: { startingChips: 1000, smallBlind: 10, bigBlind: 20, opponents: [], baccarat: { dealer: 'auto', tier: 'mid' } } });
    await until(() => a.bac?.phase === 'betting');
    for (let i = 0; i < 2; i++) a.send({ t: 'bac', cmd: { type: 'bet', bets: { tie: 1 } }, actionId: 'd1', round: a.bac.round });
    await until(() => a.raw.filter((m) => m.t === 'ack' && m.actionId === 'd1').length === 2);
    const [first, second] = a.raw.filter((m) => m.t === 'ack' && m.actionId === 'd1');
    expect(first).toEqual({ t: 'ack', actionId: 'd1', ok: false, message: '每个区最低 50', code: 'INVALID_BET', params: { variant: 'spotMin', n: 50 } });
    expect(second).toEqual({ ...first, duplicate: true });
    const rec = srv.getRoom(a.room.code)!.members.find((m: any) => !m.isAI)!.recentActions;
    expect(rec).toEqual([['d1', '每个区最低 50']]);
    srv.dispose();
  });

  it('房间到期的三种原因：每位在线的人收到 ROOM_CLOSED + 原因，原文就是 EXPIRY_MESSAGE；客户端显示为普通通知', async () => {
    for (const reason of ['waiting', 'finished', 'empty'] as const) {
      const { srv } = setup();
      const a = new SimClient(srv, 'a', '甲');
      const b = new SimClient(srv, 'b', '乙');
      await a.hello();
      await b.hello();
      a.send({ t: 'createRoom', settings: { maxPlayers: 4, startingChips: 1000, smallBlind: 10, bigBlind: 20, turnSeconds: 30 } });
      await until(() => !!a.room);
      const code = a.room.code;
      b.send({ t: 'joinRoom', code });
      await until(() => a.room.members.length === 2);
      const long = Date.now() - 365 * 24 * 3600_000;
      await (srv as any).mutate(code, null, (tx: any) => {
        if (reason === 'waiting') tx.room.waitingSince = long;
        if (reason === 'finished') (tx.room.status = 'finished'), (tx.room.finishedAt = long);
        if (reason === 'empty') tx.room.emptySince = long;
        tx.touch();
      });
      (srv as any).sweep();
      await until(() => a.room === null && b.room === null, 6000, reason);
      for (const c of [a, b]) {
        const e = c.raw.filter((m) => m.t === 'error').at(-1);
        expect(e).toEqual({ t: 'error', message: EXPIRY_MESSAGE[reason], code: 'ROOM_CLOSED', params: { reason } });
        expect(describeServerMessage(e, 'en').severity).toBe('notice');
        expect(describeServerMessage(e, 'zh-CN').text).toBe(EXPIRY_MESSAGE[reason]);
      }
      srv.dispose();
    }
  }, 30_000);

  it('离开 / 移出 / 长时间离线 / AI 移出：系统聊天原文不变，sys 的 reason 与原文对应', async () => {
    const { transcript, clients } = await runScenario();
    const reasons: Record<string, string> = { '离开了房间': 'left', '已被房主移出房间': 'kicked', '长时间离线，已移出房间': 'idle', '已被移出牌桌': 'ai' };
    const found = new Set<string>();
    for (const c of clients)
      for (const m of c.raw)
        if (m.t === 'chat' && m.message.sys?.code === 'MEMBER_REMOVED') {
          const { name, reason } = m.message.sys.params;
          expect(m.message.text).toBe(`${name} ${Object.keys(reasons).find((k) => reasons[k] === reason)}`);
          found.add(reason);
        }
    expect([...found].sort()).toEqual(['ai', 'idle', 'kicked', 'left']);
    expect(transcript.B.length).toBeGreaterThan(0);
  }, 60_000);
});

// ─────────────────────────────────────────────────────────────

describe('E2-08 协议不变；客户端兜底', () => {
  it('PROTOCOL_VERSION 仍是 5；ServerMessage 的种类与 E1 相同；E1 的代码表没有变', () => {
    expect(PROTOCOL_VERSION).toBe(5);
    const proto = read('src/core/protocol.ts');
    const union = /export type ServerMessage =([\s\S]*?);\n\n/.exec(proto)![1];
    expect([...union.matchAll(/\{ t: '(\w+)'/g)].map((m) => m[1])).toEqual(['welcome', 'ack', 'notice', 'room', 'state', 'bjState', 'bacState', 'slotState', 'chat', 'chatHistory', 'error', 'pong', 'account', 'progress']);
    expect(MSG_CODES.length).toBe(49);
    expect(SYS_CODES.length).toBe(14);
    expect(Object.keys(MSG_PARAMS)).toEqual(MSG_CODES);
  });

  it('客户端收到缺失 / 无效参数、未知代码：中文显示原文；英文退回原文反查或通用说法', () => {
    const msg = '只有房主可以开始游戏';
    const cases = [
      { message: msg, code: 'HOST_ONLY' },
      { message: msg, code: 'HOST_ONLY', params: { action: 'bogus' } },
      { message: msg, code: 'NOT_A_CODE' },
      { message: msg, code: 'HOST_ONLY', params: { action: 'start', n: 1 } },
    ];
    for (const c of cases) {
      expect(describeServerMessage(c, 'zh-CN').text).toBe(msg);
      expect(HAN.test(describeServerMessage(c, 'en').text)).toBe(false);
    }
    // 只有代码、没有参数：通用的“只有房主可以…”
    expect(describeServerMessage(cases[0], 'en').via).toBe('code');
    // 参数不合格：丢掉代码，按原文反查（得到具体的说法）
    expect(describeServerMessage(cases[1], 'en').text).toBe(describeServerMessage({ message: msg }, 'en').text);
    // 认不出的原文 + 认不出的代码：英文通用说明
    expect(describeServerMessage({ message: '某条以后才有的提示', code: 'FUTURE_CODE' }, 'en').via).toBe('fallback');
  });

  it('textLine 只是记录工具：去掉 code / params / sys 后的内容（用来对比 E2 之前的快照）', () => {
    expect(textLine({ t: 'error', message: '房间已满', code: 'ROOM_FULL' })).toBe('error|房间已满');
    expect(textLine({ t: 'chat', message: { kind: 'system', text: 'x', sys: { code: 'BACK_TO_LOBBY' } } })).toBe('system|x');
  });
});

// ─────────────────────────────────────────────────────────────

describe('E2-09 覆盖率：E1 代码 / 参数 / 系统聊天 / 翻译', () => {
  type Emit = { code: string; params: Record<string, string | number | string[]> };
  const enumKeys = (specs: Record<string, any>) => Object.keys(specs).filter((k) => specs[k].type === 'enum');

  /** 服务器能发出的 error / ack 组合：rooms.ts 直接写的 meta(...)（字面量参数）+ tagMessage 对全部原文的结果 + 到期原因 */
  function emittedMsg(): Emit[] {
    const rooms = read('server/rooms.ts');
    const out: Emit[] = [];
    for (const m of rooms.matchAll(/meta\('([A-Z_]+)'(?:, \{ ([^}]*) \})?\)/g)) {
      const params: Emit['params'] = {};
      for (const kv of (m[2] ?? '').split(',').map((x) => x.trim()).filter(Boolean)) {
        const lit = /^(\w+): '([^']+)'$/.exec(kv);
        const sample = /^(\w+)(?:: (.+))?$/.exec(kv)!;
        const key = lit ? lit[1] : sample[1];
        // 非字面量参数（人数、名字、到期原因）：用服务器真实会出现的取值
        params[key] = lit ? lit[2] : key === 'n' ? 2 : key === 'names' ? ['小橘'] : key === 'reason' ? 'waiting' : '?';
      }
      if (m[1] === 'ROOM_CLOSED') for (const r of Object.keys(EXPIRY_MESSAGE)) out.push({ code: 'ROOM_CLOSED', params: { reason: r } });
      else out.push({ code: m[1], params });
    }
    for (const t of serverTexts()) {
      const g = tagMessage(t);
      if (g.code) out.push({ code: g.code, params: g.params ?? {} });
    }
    return out;
  }

  /** 服务器能发出的系统聊天组合（参数取值来自与原文相同的数据） */
  function emittedSys(): Emit[] {
    const rooms = read('server/rooms.ts');
    const out: Emit[] = [];
    const fixed = (code: string) => [...rooms.matchAll(new RegExp(`sysRef\\('${code}', \\{ mode: '([^']+)' \\}\\)`, 'g'))].map((m) => m[1]);
    for (const code of new Set([...rooms.matchAll(/sysRef\('([A-Z_]+)'/g)].map((m) => m[1]))) {
      switch (code) {
        case 'GAME_STARTED':
          for (const mode of fixed(code)) out.push({ code, params: { mode } });
          break;
        case 'MEMBER_REMOVED':
          for (const reason of [...(/const REMOVED_TEXT = \{([^}]+)\}/.exec(rooms)![1].matchAll(/(\w+): '/g))].map((m) => m[1])) out.push({ code, params: { name: '小橘', reason } });
          break;
        case 'MODE_CHANGED':
          for (const mode of ROOM_GAME_MODES) out.push({ code, params: { mode } });
          break;
        case 'AI_JOINED':
          for (const personality of Object.keys(PERSONALITIES)) out.push({ code, params: { name: '狐狸先生', personality } });
          break;
        case 'WELCOME_BLACKJACK':
          for (const t of TABLE_TIERS) out.push({ code, params: { tier: t.id } });
          break;
        case 'WELCOME_BACCARAT':
          for (const t of BAC_TIERS) out.push({ code, params: { tier: t.id } });
          break;
        case 'WELCOME_SLOT':
          for (const m of Object.values(MACHINES)) out.push({ code, params: { machine: m.id } });
          break;
        case 'WELCOME_TEXAS':
          for (const [sb, bb] of BLIND_OPTIONS) out.push({ code, params: { sb, bb } });
          break;
        case 'ROOM_CREATED':
          out.push({ code, params: { code: 'ABC234' } });
          break;
        case 'BACK_TO_LOBBY':
          out.push({ code, params: {} });
          break;
        default:
          out.push({ code, params: { name: '小橘' } });
      }
    }
    return out;
  }

  it('error / ack：每个发出的组合都通过 E1 白名单；E1 的代码与枚举取值中，服务器没有发出的只有下面列出的几项', () => {
    const emits = emittedMsg();
    for (const e of emits) expect(checkMsgMeta(e.code, e.params), JSON.stringify(e)).not.toBeNull();
    const codes = new Set(emits.map((e) => e.code));
    const notEmitted = MSG_CODES.filter((c) => !codes.has(c));
    const missingValues: string[] = [];
    for (const c of MSG_CODES) {
      const specs = MSG_PARAMS[c] as Record<string, any>;
      for (const k of enumKeys(specs))
        for (const v of specs[k].values as string[]) if (!emits.some((e) => e.code === c && e.params[k] === v)) missingValues.push(`${c}.${k}=${v}`);
    }
    console.log(`E2-09 MSG 覆盖：${MSG_CODES.length - notEmitted.length}/${MSG_CODES.length} 个代码；未发出的代码 ${JSON.stringify(notEmitted)}；未发出的枚举取值 ${JSON.stringify(missingValues)}`);
    // 重启 / 座位被取代仍用 notice 的 kind（E2 不改 notice）；notStarted / roundNotStarted / machine 只在浏览器本机牌局出现
    expect(notEmitted).toEqual(['SERVER_SHUTDOWN', 'SESSION_REPLACED']);
    expect(missingValues).toEqual(['NO_ACTIVE_GAME.variant=notStarted', 'NO_ACTIVE_GAME.variant=roundNotStarted', 'NO_ACTIVE_GAME.variant=machine']);
  });

  it('error / ack：每个发出的组合在英文都按代码显示（INTERNAL 按设计没有具体说法，显示通用说明），没有中文、没有残留的占位符', () => {
    const bad: string[] = [];
    for (const e of emittedMsg()) {
      const n = describeServerMessage({ message: '某条原文', code: e.code, params: e.params }, 'en', 'action');
      const ok = e.code === 'INTERNAL' ? n.via === 'fallback' : n.via === 'code';
      const names = (e.params.names as string[] | undefined) ?? [];
      const text = names.reduce((t, x) => t.split(x).join(''), n.text);
      if (!ok || HAN.test(text) || /\{\w+\}/.test(n.text)) bad.push(`${JSON.stringify(e)} → ${n.via}: ${n.text}`);
      if (e.code !== 'INTERNAL') expect(pickKey(MSG_REGISTRY[e.code as keyof typeof MSG_REGISTRY], checkMsgMeta(e.code, e.params)!.params)).not.toBeNull();
    }
    expect(bad).toEqual([]);
  });

  it('系统聊天：14 个代码全部由服务器发出；枚举取值中没有发出的只有 MODE_CHANGED 的老虎机（在线房间没有老虎机）', () => {
    const emits = emittedSys();
    for (const e of emits) expect(checkSysRef({ code: e.code, params: e.params }), JSON.stringify(e)).not.toBeNull();
    const codes = new Set(emits.map((e) => e.code));
    const missingValues: string[] = [];
    for (const c of SYS_CODES) {
      const specs = SYS_PARAMS[c] as Record<string, any>;
      for (const k of enumKeys(specs))
        for (const v of specs[k].values as string[]) if (!emits.some((e) => e.code === c && e.params[k] === v)) missingValues.push(`${c}.${k}=${v}`);
    }
    console.log(`E2-09 SYS 覆盖：${SYS_CODES.filter((c) => codes.has(c)).length}/${SYS_CODES.length} 个代码；${emits.length} 个组合；未发出的枚举取值 ${JSON.stringify(missingValues)}`);
    expect(SYS_CODES.filter((c) => !codes.has(c))).toEqual([]);
    expect(missingValues).toEqual(['MODE_CHANGED.mode=slot-machine']);
    // rooms.ts 的系统聊天调用数（17）= 20 个模板（欢迎语 4 个分支各一次调用；GAME_STARTED 3 次；MEMBER_REMOVED 1 次调用 5 种原因；NEW_HOST 2 次调用 1 个模板）
    expect(read('server/rooms.ts').match(/\b(?:tx|t)\.system\(/g)?.length).toBe(17);
  });

  it('系统聊天：每个组合在英文都有翻译（SYS_REGISTRY），没有中文（玩家名字除外）、没有残留占位符', () => {
    const bad: string[] = [];
    for (const e of emittedSys()) {
      const ref = checkSysRef({ code: e.code, params: e.params })!;
      const key = pickKey(SYS_REGISTRY[ref.code], ref.params, 'machine' in ref.params ? ['name'] : []);
      const out = systemChatText('某条原文', 'en', { code: e.code, params: e.params });
      const stripped = ['小橘', '狐狸先生'].reduce((t, x) => t.split(x).join(''), out);
      if (!key || out === '某条原文' || HAN.test(stripped) || /\{\w+\}/.test(out)) bad.push(`${JSON.stringify(e)} → ${out}`);
    }
    expect(bad).toEqual([]);
  });
});
