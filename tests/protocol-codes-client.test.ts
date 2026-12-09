// Phase 7.2.3.4-e E1：客户端协议兼容层（可选的 code / params / sys）。
// 只测客户端：这里用手写的原始消息模拟“新服务器”“旧服务器”和坏数据（服务器发送代码的测试在 protocol-codes-server.test.ts，E2）。
// 这些都是进程内的单元测试，不是浏览器测试，也不是真人多人测试。
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { allKeys, translate, type MessageKey } from '../src/i18n';
import { zhCN } from '../src/i18n/messages/zh-CN';
import {
  MSG_CODES,
  MSG_PARAMS,
  PARAM_LIMITS,
  SYS_CODES,
  SYS_PARAMS,
  checkMsgMeta,
  checkSysRef,
  type MsgCode,
  type ParamSpec,
} from '../src/core/messageCodes';
import { MSG_REGISTRY, SYS_REGISTRY, entryKeys, placeholders, type KeyEntry } from '../src/ui/common/messageRegistry';
import { SERVER_MESSAGES, describeServerMessage, serverText, toastKind } from '../src/ui/common/serverText';
import { systemChatText } from '../src/ui/common/systemChat';
import { parseServerMessage } from '../src/net/validate';
import { PROTOCOL_VERSION } from '../src/core/protocol';
import { GAME_MODES } from '../src/core/gameMode';
import { AI_NAMES, PERSONALITIES } from '../src/core/ai/ai';
import { SLOT_MACHINE_IDS } from '../src/core/slot/types';
import { MACHINES } from '../src/core/slot/machines';
import { TABLE_TIERS } from '../src/core/blackjack/rules';
import { BAC_TIERS } from '../src/core/baccarat/rules';
import { EXPIRY_MESSAGE } from '../server/roomLifetime';
import { aiDisplayName } from '../src/i18n/names';

const ROOT = path.join(__dirname, '..');
const read = (f: string) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const HAN = /[一-鿿]/;
const zh = (k: MessageKey, p?: Record<string, string | number>) => translate('zh-CN', k, p);
const en = (k: MessageKey, p?: Record<string, string | number>) => translate('en', k, p);
const KEYS = new Set(allKeys(zhCN as any));

/** ed5ceb0 的反查表：这 92 条词典条目必须仍然全部能按原文认出（兼容旧服务器） */
const ED5CEB0_KEYS = [
  ...Object.keys(zhCN.server.conn).map((k) => `server.conn.${k}`),
  ...Object.keys(zhCN.server.room).map((k) => `server.room.${k}`),
  ...Object.keys(zhCN.server.game).map((k) => `server.game.${k}`),
  ...Object.keys(zhCN.house.betError).map((k) => `house.betError.${k}`),
];

/** 代码只能增加、不能改名：这是 E1 定下的代码表（以后只能在后面追加） */
const CODES_E1: MsgCode[] = [
  'SERVER_ERROR', 'BAD_MESSAGE', 'RATE_LIMIT_DISCONNECT', 'RATE_LIMITED', 'NOT_CONNECTED', 'SERVER_BUSY', 'SERVER_SHUTDOWN', 'SESSION_REPLACED',
  'INVALID_ROOM_SETTINGS', 'INVALID_SOLO_SETTINGS', 'ROOM_CREATE_FAILED', 'ROOM_NOT_FOUND', 'ROOM_EXPIRED', 'ROOM_FINISHED', 'ROOM_IN_PROGRESS', 'ROOM_FULL',
  'NOT_IN_ROOM', 'HOST_ONLY', 'ROOM_NOT_IN_LOBBY', 'GAME_ALREADY_STARTED', 'NOT_ENOUGH_PLAYERS', 'PLAYERS_NOT_READY', 'MODE_LOCKED', 'MODE_UNAVAILABLE',
  'NOT_SOLO', 'GAME_IN_PROGRESS', 'WAIT_ROUND_END', 'MODE_SOLO_ONLY', 'ROOM_CLOSED', 'NO_ACTIVE_GAME', 'INVALID_ACTION', 'STALE_ROUND', 'NOT_YOUR_TURN',
  'NOT_SEATED', 'DEALING', 'ACTION_NOT_ALLOWED', 'ALREADY_BET', 'DUPLICATE_ACTION', 'ILLEGAL_MOVE', 'INVALID_RAISE', 'INSUFFICIENT_CHIPS', 'INVALID_BET',
  'INSUFFICIENT_FUNDS', 'REFILL_NOT_NEEDED', 'REFILL_UNAVAILABLE', 'REFILL_DAILY_LIMIT', 'ROOM_REBUY_LIMIT', 'GAME_ERROR', 'INTERNAL',
];

/** 一个合格的示例参数（按白名单的类型） */
function sampleValue(spec: ParamSpec): string | number | string[] {
  switch (spec.type) {
    case 'int':
      return 3;
    case 'text':
      return 'Bob';
    case 'names':
      return ['Bob', 'Amy'];
    case 'roomCode':
      return 'AB12CD';
    case 'enum':
      return spec.values[0];
  }
}
/** 这个代码的全部组合：不带细分参数一次 + 每个细分取值一次；其余参数都给示例值 */
function combos(specs: Readonly<Record<string, ParamSpec>>, entry: KeyEntry): Record<string, unknown>[] {
  const base: Record<string, unknown> = {};
  for (const [k, spec] of Object.entries(specs)) if (k !== entry.variants?.param) base[k] = sampleValue(spec);
  const out = [base];
  if (entry.variants) for (const v of Object.keys(entry.variants.keys)) out.push({ ...base, [entry.variants.param]: v });
  return out;
}

/** ed5ceb0 版本的 parseServerMessage 对这几种消息的检查（复制，用来证明“新服务器 + 旧客户端”仍被接受） */
function oldClientAccepts(raw: string): boolean {
  const m = JSON.parse(raw);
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
      return false;
  }
}

const chat = (over: Record<string, unknown>) => ({ id: 'c1', from: 'system', name: '', text: '', kind: 'system', time: 1, ...over });

describe('E1-01 集中对照表：代码、参数白名单、词典条目一一对应', () => {
  it('每个代码都有显示方式与词典条目；没有多余的', () => {
    expect(Object.keys(MSG_REGISTRY).sort()).toEqual([...MSG_CODES].sort());
    expect(Object.keys(SYS_REGISTRY).sort()).toEqual([...SYS_CODES].sort());
    for (const code of MSG_CODES) expect(['error', 'warning', 'notice']).toContain(MSG_REGISTRY[code].severity);
  });

  it('代码只增不改：E1 的代码都还在；代码名字是英文大写', () => {
    for (const c of CODES_E1) expect(MSG_CODES).toContain(c);
    expect([...MSG_CODES, ...SYS_CODES].every((c) => /^[A-Z][A-Z0-9_]+$/.test(c))).toBe(true);
  });

  it('细分参数的每个取值都有词典条目，词典条目的取值也都在白名单里', () => {
    const check = (specs: Readonly<Record<string, ParamSpec>>, entry: KeyEntry, label: string) => {
      if (!entry.variants) return;
      const spec = specs[entry.variants.param];
      expect(spec?.type, label).toBe('enum');
      if (spec?.type !== 'enum') return;
      expect(Object.keys(entry.variants.keys).sort(), label).toEqual([...spec.values].sort());
    };
    for (const c of MSG_CODES) check(MSG_PARAMS[c], MSG_REGISTRY[c], c);
    for (const c of SYS_CODES) check(SYS_PARAMS[c], SYS_REGISTRY[c], c);
  });

  it('词典条目都存在（中英文），模板里的变量都是这个代码允许的参数', () => {
    for (const c of MSG_CODES) {
      for (const key of entryKeys(MSG_REGISTRY[c])) {
        expect(KEYS.has(key), key).toBe(true);
        expect(en(key), key).not.toBe(zh(key));
        for (const p of placeholders(key)) expect(Object.keys(MSG_PARAMS[c]), `${c} ${key} {${p}}`).toContain(p);
      }
    }
    for (const c of SYS_CODES) {
      for (const key of entryKeys(SYS_REGISTRY[c])) {
        expect(KEYS.has(key), key).toBe(true);
        // 老虎机欢迎语的 {name} 由 machine 参数换来
        const allowed = [...Object.keys(SYS_PARAMS[c]), ...('machine' in SYS_PARAMS[c] ? ['name'] : [])];
        for (const p of placeholders(key)) expect(allowed, `${c} ${key} {${p}}`).toContain(p);
      }
    }
  });

  it('枚举参数与核心数据一致（游戏模式、性格、老虎机、牌桌等级）', () => {
    const vals = (s: ParamSpec) => (s.type === 'enum' ? [...s.values].sort() : []);
    expect(vals(SYS_PARAMS.MODE_CHANGED.mode)).toEqual(Object.keys(GAME_MODES).sort());
    expect(vals(SYS_PARAMS.AI_JOINED.personality)).toEqual(Object.keys(PERSONALITIES).sort());
    expect(vals(SYS_PARAMS.WELCOME_SLOT.machine)).toEqual([...SLOT_MACHINE_IDS].sort());
    expect(vals(SYS_PARAMS.WELCOME_BLACKJACK.tier)).toEqual(TABLE_TIERS.map((t) => t.id).sort());
    expect(vals(SYS_PARAMS.WELCOME_BACCARAT.tier)).toEqual(BAC_TIERS.map((t) => t.id).sort());
    expect(vals(MSG_PARAMS.ROOM_CLOSED.reason)).toEqual(Object.keys(EXPIRY_MESSAGE).sort());
  });

  it('按原文反查的表仍然包含 ed5ceb0 的全部 92 条（旧服务器兼容）；客户端自己的通用说法不参与反查', () => {
    const keys = SERVER_MESSAGES.map(([, k]) => k as string);
    expect(keys.sort()).toEqual([...ED5CEB0_KEYS].sort());
    expect(keys.length).toBe(92);
    expect(keys.some((k) => k.startsWith('server.generic.'))).toBe(false);
  });

  it('显示方式：房间按时关闭是通知，操作被拒绝是提醒，服务器失败是错误', () => {
    expect(MSG_REGISTRY.ROOM_CLOSED.severity).toBe('notice');
    expect(MSG_REGISTRY.DUPLICATE_ACTION.severity).toBe('notice');
    expect(MSG_REGISTRY.NOT_YOUR_TURN.severity).toBe('warning');
    expect(MSG_REGISTRY.INVALID_BET.severity).toBe('warning');
    expect(MSG_REGISTRY.REFILL_DAILY_LIMIT.severity).toBe('warning');
    expect(MSG_REGISTRY.SERVER_ERROR.severity).toBe('error');
    expect(MSG_REGISTRY.ROOM_NOT_FOUND.severity).toBe('error');
    expect(MSG_REGISTRY.INTERNAL.severity).toBe('error');
    expect(toastKind('error')).toBe('error');
    expect(toastKind('warning')).toBe('warning');
    expect(toastKind('notice')).toBe('info');
  });

  it('共享代码表与语言无关：不引用翻译模块，不含中文', () => {
    const src = read('src/core/messageCodes.ts');
    expect(src).not.toMatch(/from '[^']*i18n/);
    const code = src.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(HAN.test(code)).toBe(false);
  });
});

describe('E1-02 参数白名单与类型检查', () => {
  it('合格的参数通过，结果是新的、冻结的、没有原型的副本', () => {
    const src = { names: ['小橘', 'Bob'] };
    const r = checkMsgMeta('PLAYERS_NOT_READY', src)!;
    expect(r.code).toBe('PLAYERS_NOT_READY');
    expect(r.params.names).toEqual(['小橘', 'Bob']);
    expect(Object.isFrozen(r.params)).toBe(true);
    expect(Object.getPrototypeOf(r.params)).toBe(null);
    src.names.push('Eve');
    expect(r.params.names).toEqual(['小橘', 'Bob']);
    expect(checkMsgMeta('ROOM_FULL', undefined)?.code).toBe('ROOM_FULL');
    expect(checkMsgMeta('NOT_ENOUGH_PLAYERS', { n: 2 })?.params.n).toBe(2);
  });

  it('未知代码、非字符串代码、原型上的名字一律不认', () => {
    for (const code of ['NOPE', 'room_full', '', 42, null, {}, ['ROOM_FULL'], '__proto__', 'constructor', 'toString', 'hasOwnProperty']) {
      expect(checkMsgMeta(code, undefined), String(code)).toBe(null);
    }
    for (const code of ['NOPE', '__proto__', 'constructor']) expect(checkSysRef({ code })).toBe(null);
  });

  it('参数不合格时整组不认（调用方按原文兜底）', () => {
    const bad: [MsgCode, unknown][] = [
      ['NOT_ENOUGH_PLAYERS', { n: '2' }],
      ['NOT_ENOUGH_PLAYERS', { n: -1 }],
      ['NOT_ENOUGH_PLAYERS', { n: 1.5 }],
      ['NOT_ENOUGH_PLAYERS', { n: PARAM_LIMITS.maxInt + 1 }],
      ['NOT_ENOUGH_PLAYERS', { n: 2, extra: 1 }],
      ['NOT_ENOUGH_PLAYERS', [2]],
      ['NOT_ENOUGH_PLAYERS', null],
      ['NOT_ENOUGH_PLAYERS', 'n=2'],
      ['ROOM_FULL', { anything: 1 }],
      ['PLAYERS_NOT_READY', { names: 'Bob' }],
      ['PLAYERS_NOT_READY', { names: [] }],
      ['PLAYERS_NOT_READY', { names: Array.from({ length: PARAM_LIMITS.maxNames + 1 }, (_, i) => `p${i}`) }],
      ['PLAYERS_NOT_READY', { names: ['x'.repeat(PARAM_LIMITS.maxText + 1)] }],
      ['PLAYERS_NOT_READY', { names: ['<img src=x onerror=alert(1)>'] }],
      ['PLAYERS_NOT_READY', { names: ['a\u0000b'] }],
      ['PLAYERS_NOT_READY', { names: [1, 2] }],
      ['HOST_ONLY', { action: 'delete' }],
      ['HOST_ONLY', { action: 1 }],
      ['ROOM_CLOSED', { reason: 'toString' }],
      ['INVALID_BET', { variant: 'min', n: { valueOf: 3 } }],
    ];
    for (const [code, params] of bad) expect(checkMsgMeta(code, params), `${code} ${JSON.stringify(params)}`).toBe(null);
    const many: Record<string, number> = {};
    for (let i = 0; i <= PARAM_LIMITS.maxKeys; i++) many[`k${i}`] = i;
    expect(checkMsgMeta('INVALID_BET', many)).toBe(null);
  });

  it('JSON 里的 __proto__ / constructor 键：不认、不污染原型', () => {
    const p1 = JSON.parse('{"__proto__": {"polluted": 1}}');
    const p2 = JSON.parse('{"constructor": {"prototype": {"polluted": 1}}}');
    expect(checkMsgMeta('ROOM_FULL', p1)).toBe(null);
    expect(checkMsgMeta('ROOM_FULL', p2)).toBe(null);
    expect(checkSysRef({ code: 'PLAYER_JOINED', params: JSON.parse('{"name":"Bob","__proto__":{"x":1}}') })).toBe(null);
    expect(({} as any).polluted).toBeUndefined();
    // 不是普通对象（类实例）的参数也不认
    class P {
      n = 2;
    }
    expect(checkMsgMeta('NOT_ENOUGH_PLAYERS', new P())).toBe(null);
  });

  it('系统聊天的 sys：同样按白名单检查', () => {
    expect(checkSysRef({ code: 'PLAYER_JOINED', params: { name: 'Bob' } })?.params.name).toBe('Bob');
    expect(checkSysRef({ code: 'ROOM_CREATED', params: { code: 'AB12CD' } })).not.toBe(null);
    expect(checkSysRef({ code: 'ROOM_CREATED', params: { code: 'ab12cd' } })).toBe(null);
    expect(checkSysRef({ code: 'ROOM_CREATED', params: { code: '<script>' } })).toBe(null);
    expect(checkSysRef({ code: 'WELCOME_SLOT', params: { machine: 'golden-goose' } })).toBe(null);
    expect(checkSysRef({ code: 'AI_JOINED', params: { name: 'x', personality: 'evilCat' } })).toBe(null);
    expect(checkSysRef('PLAYER_JOINED')).toBe(null);
    expect(checkSysRef(null)).toBe(null);
  });
});

describe('E1-03 解析：可选字段不合格时只删掉这些字段，消息本身保留', () => {
  const parse = (o: unknown) => parseServerMessage(JSON.stringify(o)) as any;

  it('旧格式（没有 code）：照常接受，内容不变', () => {
    const m = parse({ t: 'error', message: '房间已满' });
    expect(m).toEqual({ t: 'error', message: '房间已满' });
    expect(parse({ t: 'ack', actionId: 'a1', ok: false, message: '还没轮到你' })).toEqual({ t: 'ack', actionId: 'a1', ok: false, message: '还没轮到你' });
  });

  it('新格式：认得的代码与合格参数保留（规范化）', () => {
    const m = parse({ t: 'error', message: '至少需要 2 名玩家（可以添加 AI）', code: 'NOT_ENOUGH_PLAYERS', params: { n: 2 } });
    expect(m.message).toBe('至少需要 2 名玩家（可以添加 AI）');
    expect(m.code).toBe('NOT_ENOUGH_PLAYERS');
    expect({ ...m.params }).toEqual({ n: 2 });
    const a = parse({ t: 'ack', actionId: 'a1', ok: false, message: '还没轮到你', code: 'NOT_YOUR_TURN' });
    expect(a.code).toBe('NOT_YOUR_TURN');
    expect('params' in a).toBe(false);
  });

  it('未知代码 / 不合格参数：删掉 code 与 params，保留 message（不会整条丢弃）', () => {
    for (const extra of [{ code: 'FUTURE_CODE' }, { code: 'NOT_ENOUGH_PLAYERS', params: { n: 'two' } }, { code: 7 }, { params: { n: 2 } }, { code: 'ROOM_FULL', params: { x: 1 } }]) {
      const m = parse({ t: 'error', message: '房间已满', ...extra });
      expect(m, JSON.stringify(extra)).toEqual({ t: 'error', message: '房间已满' });
    }
    const a = parse({ t: 'ack', actionId: 'a1', ok: false, message: '还没轮到你', code: '__proto__' });
    expect(a).toEqual({ t: 'ack', actionId: 'a1', ok: false, message: '还没轮到你' });
  });

  it('必需字段仍然必需：只有 code、没有 message 的 error 照旧不接受', () => {
    expect(parse({ t: 'error', code: 'ROOM_FULL' })).toBe(null);
    expect(parse({ t: 'ack', ok: false, code: 'ROOM_FULL' })).toBe(null);
  });

  it('系统聊天：合格的 sys 保留；不合格的删掉；玩家聊天带 sys 一律删掉（不能冒充系统消息）', () => {
    const good = parse({ t: 'chat', message: chat({ text: 'Bob 加入了房间', sys: { code: 'PLAYER_JOINED', params: { name: 'Bob' } } }) });
    expect(good.message.sys.code).toBe('PLAYER_JOINED');
    const bad = parse({ t: 'chat', message: chat({ text: 'Bob 加入了房间', sys: { code: 'PLAYER_JOINED', params: { name: 42 } } }) });
    expect(bad.message.text).toBe('Bob 加入了房间');
    expect('sys' in bad.message).toBe(false);
    const fake = parse({ t: 'chat', message: chat({ from: 'p1', name: 'Eve', kind: 'chat', text: 'hi', sys: { code: 'NEW_HOST', params: { name: 'Eve' } } }) });
    expect(fake.message.kind).toBe('chat');
    expect('sys' in fake.message).toBe(false);
  });

  it('新旧混合的聊天记录（重连后服务器重发）：逐条处理，整批都接受', () => {
    const h = parse({
      t: 'chatHistory',
      messages: [
        chat({ id: '1', text: 'Bob 加入了房间' }),
        chat({ id: '2', text: 'Amy 断线了', sys: { code: 'PLAYER_DISCONNECTED', params: { name: 'Amy' } } }),
        chat({ id: '3', text: 'Amy 重新连接了', sys: { code: 'NOPE' } }),
        { id: '4', from: 'p1', name: 'Bob', text: '好牌！', kind: 'chat', time: 2 },
      ],
    });
    expect(h.messages.map((m: any) => m.sys?.code ?? null)).toEqual([null, 'PLAYER_DISCONNECTED', null, null]);
    expect(h.messages.map((m: any) => m.text)).toEqual(['Bob 加入了房间', 'Amy 断线了', 'Amy 重新连接了', '好牌！']);
  });

  it('新服务器 + 旧客户端：带新字段的消息，旧版检查全部接受（多出的字段被忽略）', () => {
    const raws = [
      { t: 'error', message: '房间已满', code: 'ROOM_FULL' },
      { t: 'error', message: '还有玩家没有准备：Bob', code: 'PLAYERS_NOT_READY', params: { names: ['Bob'] } },
      { t: 'ack', actionId: 'a', ok: false, message: '加注至少到 40', code: 'INVALID_RAISE', params: { variant: 'min', n: 40 } },
      { t: 'chat', message: chat({ text: 'Bob 加入了房间', sys: { code: 'PLAYER_JOINED', params: { name: 'Bob' } } }) },
      { t: 'chatHistory', messages: [chat({ text: 'x', sys: { code: 'BACK_TO_LOBBY' } }), chat({ text: 'y' })] },
    ].map((o) => JSON.stringify(o));
    for (const raw of raws) expect(oldClientAccepts(raw), raw).toBe(true);
  });

  it('协议版本仍是 5；notice 不加字段', () => {
    expect(PROTOCOL_VERSION).toBe(5);
    expect(parse({ t: 'notice', kind: 'shutdown', message: '服务器正在重启，当前房间将会失效。请稍后重新创建房间。' }).kind).toBe('shutdown');
  });
});

describe('E1-04 显示：先用代码，再按原文，最后通用说明', () => {
  it('旧服务器（只有中文）：与 ed5ceb0 的 serverText 完全相同', () => {
    const sample = (t: string) => t.replace(/\{n\}/g, '3').replace(/\{names\}/g, '小橘、Bob');
    for (const [code, key] of SERVER_MESSAGES) {
      const text = sample(zh(key));
      for (const lang of ['zh-CN', 'en'] as const) {
        const n = describeServerMessage({ message: text }, lang);
        expect(n.text, `${lang} ${key}`).toBe(serverText(text, lang));
        expect(n.code).toBe(code);
        expect(n.via).toBe('text');
      }
    }
  });

  it('新服务器：按代码 + 参数显示；每个代码、每种细分都没有中文', () => {
    for (const code of MSG_CODES) {
      if (code === 'INTERNAL') continue;
      for (const params of combos(MSG_PARAMS[code], MSG_REGISTRY[code])) {
        const n = describeServerMessage({ code, params }, 'en');
        expect(n.via, `${code} ${JSON.stringify(params)}`).toBe('code');
        expect(n.code).toBe(code);
        expect(n.severity).toBe(MSG_REGISTRY[code].severity);
        expect(HAN.test(n.text), n.text).toBe(false);
      }
    }
  });

  it('简体中文界面：有原文就原样显示原文；只有代码时显示词典的中文', () => {
    const n = describeServerMessage({ message: '房间已满', code: 'ROOM_FULL' }, 'zh-CN');
    expect(n.text).toBe('房间已满');
    expect(n.via).toBe('code');
    expect(describeServerMessage({ code: 'HOST_ONLY', params: { action: 'start' } }, 'zh-CN').text).toBe('只有房主可以开始游戏');
    expect(describeServerMessage({ message: '任何没见过的提示' }, 'zh-CN').text).toBe('任何没见过的提示');
    expect(describeServerMessage({ message: '' }, 'zh-CN').text).toBe('');
  });

  it('名字里带“、”：按代码显示时不会被拆开（反查做不到）', () => {
    const msg = { message: '还有玩家没有准备：小、橘、Bob', code: 'PLAYERS_NOT_READY', params: { names: ['小、橘', 'Bob'] } };
    expect(describeServerMessage(msg, 'en').text).toBe('Some players aren’t ready yet: 小、橘, Bob');
    expect(describeServerMessage({ message: msg.message }, 'en').text).toBe('Some players aren’t ready yet: 小, 橘, Bob');
  });

  it('细分参数：有就显示具体说法；没有就显示这个代码的通用说法', () => {
    expect(describeServerMessage({ code: 'HOST_ONLY', params: { action: 'mode' } }, 'en').text).toBe(en('server.room.hostMode'));
    expect(describeServerMessage({ code: 'HOST_ONLY' }, 'en').text).toBe('Only the host can do that.');
    expect(describeServerMessage({ code: 'ROOM_CLOSED', params: { reason: 'empty' } }, 'en').text).toBe(en('server.room.closedEmpty'));
    expect(describeServerMessage({ code: 'ROOM_CLOSED' }, 'en').text).toBe('The room has closed.');
    expect(describeServerMessage({ code: 'ILLEGAL_MOVE', params: { move: 'split' } }, 'en').text).toBe(en('server.game.cantSplit'));
  });

  it('缺少参数：具体说法需要的数字没有时退回通用说法；没有通用说法时按原文反查，再退回通用说明', () => {
    expect(describeServerMessage({ code: 'INVALID_RAISE', params: { variant: 'min' } }, 'en').text).toBe(en('server.game.raiseInvalid'));
    expect(describeServerMessage({ code: 'INVALID_BET', params: { variant: 'spotMax' } }, 'en').text).toBe(en('house.betError.invalid'));
    const withText = describeServerMessage({ message: '至少需要 2 名玩家（可以添加 AI）', code: 'NOT_ENOUGH_PLAYERS' }, 'en');
    expect(withText).toMatchObject({ text: 'At least 2 players are needed (you can add AI players).', via: 'text', severity: 'warning' });
    const bare = describeServerMessage({ code: 'NOT_ENOUGH_PLAYERS' }, 'en', 'action');
    expect(bare).toMatchObject({ text: en('server.fallback.action'), via: 'fallback', code: 'NOT_ENOUGH_PLAYERS', severity: 'warning' });
  });

  it('无效参数：当作没有代码，按原文反查', () => {
    const n = describeServerMessage({ message: '至少需要 2 名玩家（可以添加 AI）', code: 'NOT_ENOUGH_PLAYERS', params: { n: '<b>2</b>' } }, 'en');
    expect(n).toMatchObject({ text: 'At least 2 players are needed (you can add AI players).', via: 'text' });
  });

  it('未知代码：按原文反查；原文也认不出时英文显示通用说明、按错误显示', () => {
    expect(describeServerMessage({ message: '房间已满', code: 'ROOM_FULL_V2' }, 'en')).toMatchObject({ text: en('server.room.full'), via: 'text', code: 'ROOM_FULL' });
    const n = describeServerMessage({ message: '服务器以后新增的提示', code: 'SOMETHING_NEW' }, 'en');
    expect(n).toMatchObject({ text: en('server.fallback.error'), via: 'fallback', severity: 'error', code: null });
    expect(describeServerMessage({ message: '服务器以后新增的提示', code: 'SOMETHING_NEW' }, 'zh-CN').text).toBe('服务器以后新增的提示');
  });

  it('内部错误：英文显示按场景的通用说明，不显示阶段名；中文仍显示原文（与以前相同）', () => {
    const msg = { message: '非法的阶段跳转：betting → dealing', code: 'INTERNAL' };
    expect(describeServerMessage(msg, 'en', 'action')).toMatchObject({ text: en('server.fallback.action'), severity: 'error' });
    expect(describeServerMessage(msg, 'en').text).toBe(en('server.fallback.error'));
    expect(describeServerMessage(msg, 'zh-CN').text).toBe(msg.message);
  });

  it('代码与原文不一致：英文以代码为准；中文显示原文', () => {
    const msg = { message: '房间已满', code: 'ROOM_NOT_FOUND' };
    expect(describeServerMessage(msg, 'en').text).toBe(en('server.room.notFound'));
    expect(describeServerMessage(msg, 'zh-CN').text).toBe('房间已满');
  });

  it('房间按时关闭：新旧服务器都按通知显示（不再是红色错误）', () => {
    for (const [reason, text] of Object.entries(EXPIRY_MESSAGE)) {
      expect(describeServerMessage({ message: text }, 'en')).toMatchObject({ severity: 'notice', code: 'ROOM_CLOSED', text: en(`server.room.closed${reason[0].toUpperCase()}${reason.slice(1)}` as MessageKey) });
      expect(describeServerMessage({ message: text, code: 'ROOM_CLOSED', params: { reason } }, 'en').severity).toBe('notice');
      expect(toastKind(describeServerMessage({ message: text }, 'zh-CN').severity)).toBe('info');
    }
  });

  it('参数只当文字：名字里的 HTML 不会被当成标记（被白名单挡下后按原文反查）', () => {
    const n = describeServerMessage({ message: '还有玩家没有准备：Bob', code: 'PLAYERS_NOT_READY', params: { names: ['<b>Bob</b>'] } }, 'en');
    expect(n.via).toBe('text');
    expect(n.text).not.toContain('<b>');
  });
});

describe('E1-05 系统聊天：先用 sys，再按原文', () => {
  const ai = AI_NAMES.smartCat[0];

  it('简体中文：有 sys 也原样显示原文', () => {
    expect(systemChatText('Bob 加入了房间', 'zh-CN', { code: 'PLAYER_JOINED', params: { name: 'Bob' } })).toBe('Bob 加入了房间');
  });

  it('英文：按 sys 显示；ID 换成英文名称，AI 名字换成英文名，玩家名字原样', () => {
    expect(systemChatText('x', 'en', { code: 'PLAYER_JOINED', params: { name: '小明' } })).toBe('小明 joined the room');
    expect(systemChatText('x', 'en', { code: 'AI_JOINED', params: { name: ai, personality: 'smartCat' } })).toBe(
      en('table.sys.aiJoined', { name: aiDisplayName(ai, true, 'en'), personality: translate('en', 'game.personality.smartCat') }),
    );
    expect(systemChatText('x', 'en', { code: 'MEMBER_REMOVED', params: { name: ai, reason: 'ai' } })).toBe(`${aiDisplayName(ai, true, 'en')} was removed from the table`);
    expect(systemChatText('x', 'en', { code: 'MEMBER_REMOVED', params: { name: ai, reason: 'kicked' } })).toBe(`${ai} was removed from the room by the host`);
    expect(systemChatText('x', 'en', { code: 'WELCOME_SLOT', params: { machine: 'royal-lion' } })).toBe('Welcome to Royal Lion! Virtual coins, for entertainment only');
    expect(systemChatText('x', 'en', { code: 'GAME_STARTED', params: { mode: 'baccarat' } })).toBe(en('table.sys.startBac'));
    expect(systemChatText('x', 'en', { code: 'MODE_CHANGED', params: { mode: 'blackjack-21' } })).toBe(en('table.sys.modeChanged', { mode: translate('en', 'game.mode.blackjack-21') }));
    expect(systemChatText('x', 'en', { code: 'WELCOME_TEXAS', params: { sb: 10, bb: 20 } })).toBe('Welcome to Animal Poker Club! Blinds are 10/20. Good luck 🍀');
    expect(systemChatText('x', 'en', { code: 'ROOM_CREATED', params: { code: 'AB12CD' } })).toBe(en('table.sys.roomCreated', { code: 'AB12CD' }));
  });

  it('每个 sys 代码、每种细分都能显示，且没有中文（名字用英文示例）', () => {
    for (const code of SYS_CODES) {
      for (const params of combos(SYS_PARAMS[code], SYS_REGISTRY[code])) {
        if (SYS_REGISTRY[code].key === null && !(SYS_REGISTRY[code].variants!.param in params)) continue;
        const out = systemChatText('原文', 'en', { code, params });
        expect(out, `${code} ${JSON.stringify(params)}`).not.toBe('原文');
        expect(HAN.test(out), out).toBe(false);
      }
    }
  });

  it('sys 认不出 / 参数不全 / 参数不合格：照旧按原文反查（与没有 sys 时相同）', () => {
    const text = 'Bob 断线了';
    const plain = systemChatText(text, 'en');
    expect(plain).toBe('Bob disconnected');
    for (const sys of [{ code: 'NOPE' }, { code: 'PLAYER_DISCONNECTED' }, { code: 'PLAYER_DISCONNECTED', params: { name: 3 } }, { code: 'MEMBER_REMOVED', params: { name: 'Bob' } }, 'PLAYER_DISCONNECTED', null]) {
      expect(systemChatText(text, 'en', sys), JSON.stringify(sys)).toBe(plain);
    }
  });

  it('sys 与原文不一致：英文以 sys 为准', () => {
    expect(systemChatText('Bob 断线了', 'en', { code: 'PLAYER_RECONNECTED', params: { name: 'Bob' } })).toBe('Bob reconnected');
  });

  it('机器名与牌桌等级按 ID 查（不再反查中文名称）', () => {
    for (const id of SLOT_MACHINE_IDS) {
      const out = systemChatText('x', 'en', { code: 'WELCOME_SLOT', params: { machine: id } });
      expect(out.toLowerCase()).toContain(MACHINES[id].en.toLowerCase());
    }
    expect(systemChatText('x', 'en', { code: 'WELCOME_BACCARAT', params: { tier: 'high' } })).toBe(
      en('table.sys.welcomeBac', { tier: translate('en', 'house.tier.high') }),
    );
  });
});

describe('E1-06 接线与显示样式', () => {
  it('在线客户端：error 与 ack 整条交给 describeServerMessage；ack 只有代码、没有原文时也显示', () => {
    const net = read('src/net/netClient.ts');
    expect(net).toMatch(/!msg\.ok && !msg\.duplicate && \(msg\.message \|\| msg\.code\)/);
    expect(net.match(/toastKind\(n\.severity\)/g)?.length).toBe(2);
    expect(net).not.toMatch(/serverText\(/);
  });

  it('聊天面板把 sys 交给 systemChatText；界面组件不自己比较代码', () => {
    expect(read('src/ui/game/ChatPanel.tsx')).toContain('systemChatText(m.text, lang, m.sys)');
    const walk = (dir: string): string[] =>
      fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(`${dir}/${d.name}`) : /\.tsx?$/.test(d.name) ? [`${dir}/${d.name}`] : []));
    const ui = walk('src/ui').filter((f) => !/(serverText|systemChat|messageRegistry)\.ts$/.test(f));
    expect(ui.filter((f) => /MSG_REGISTRY|SYS_REGISTRY|checkMsgMeta|checkSysRef|\.code === '[A-Z_]+'/.test(read(f)))).toEqual([]);
  });

  it('提醒样式存在；“处理中”按钮在错误或提醒出现时都会解除', () => {
    expect(read('src/styles.css')).toMatch(/\.toast\.warning \{/);
    expect(read('src/ui/common/ui.tsx')).toMatch(/t\.kind === 'error' \|\| t\.kind === 'warning'/);
  });

  it('服务器只通过 messageCodes.ts 引用代码与校验（E2 起）：只有 messageTags.ts 用它的值，rooms.ts 只用类型；server/ 不另外定义代码或参数', () => {
    const walk = (dir: string): string[] =>
      fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(`${dir}/${d.name}`) : /\.ts$/.test(d.name) ? [`${dir}/${d.name}`] : []));
    expect(walk('server').filter((f) => read(f).includes('messageCodes'))).toEqual(['server/messageTags.ts', 'server/rooms.ts']);
    expect(read('server/rooms.ts')).toMatch(/import type \{ SysRef \} from '\.\.\/src\/core\/messageCodes';/);
    for (const f of walk('server')) expect(read(f)).not.toMatch(/MSG_PARAMS|SYS_PARAMS|ParamSpec|PARAM_LIMITS/);
    // protocol.ts 只引用类型（编译后消失），不会把代码表打包进服务器
    expect(read('src/core/protocol.ts')).toMatch(/import type \{ MsgCode, MsgParams, SysRef \} from '\.\/messageCodes';/);
  });
});
