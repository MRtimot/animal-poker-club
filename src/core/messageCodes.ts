// 服务器提示的稳定代码与参数白名单（Phase 7.2.3.4-e，方案 B）。
// 与语言无关：这里没有任何翻译文字，也不引用 i18n；客户端与（以后的）服务器共用同一份。
//
// 协议约定（全部是可选字段，PROTOCOL_VERSION 不变）：
//   { t: 'error'; message; code?; params? }、{ t: 'ack'; …; message?; code?; params? }、ChatMessage.sys?: { code; params? }
// - message / text 永远是中文原文：旧客户端、简体中文界面只看它。
// - code 只能增加，不能改名或复用；params 只放原始数据（数字、名字、ID），不放任何显示文字。
// - 严重程度（错误 / 警告 / 通知）由客户端按代码决定，不在线上传输。
// - 参数校验失败时只丢弃 code / params（客户端按原文兜底），不拒绝整条消息。
import type { GameMode } from './gameMode';
import type { AIPersonality } from './ai/ai';
import type { SlotMachineId } from './slot/types';

/** 参数类型：int = 非负安全整数；text = 一个名字（玩家 / AI）；names = 名字列表；roomCode = 房间代码；enum = 固定取值 */
export type ParamSpec =
  | { type: 'int' }
  | { type: 'text' }
  | { type: 'names' }
  | { type: 'roomCode' }
  | { type: 'enum'; values: readonly string[] };

const INT = { type: 'int' } as const;
const TEXT = { type: 'text' } as const;
const NAMES = { type: 'names' } as const;
const ROOM_CODE = { type: 'roomCode' } as const;
const oneOf = <T extends string>(...values: T[]) => ({ type: 'enum', values }) as const;

/** 限制：单个字符串最多 64 个字符、名字列表最多 8 项、每条最多 8 个参数、整数最大 1e12 */
export const PARAM_LIMITS = { maxText: 64, maxNames: 8, maxKeys: 8, maxInt: 1e12 } as const;

const GAME_MODE_IDS = ['texas-holdem', 'blackjack-21', 'baccarat', 'slot-machine'] as const satisfies readonly GameMode[];
const PERSONALITY_IDS = ['aggressiveFox', 'cautiousPanda', 'crazyFrog', 'smartCat', 'luckyRabbit'] as const satisfies readonly AIPersonality[];
const MACHINE_IDS = ['royal-lion', 'fox-fortune', 'panda-bamboo', 'tiger-rush', 'dark-moon'] as const satisfies readonly SlotMachineId[];
/** 21 点与百家乐的牌桌等级 ID（两者相同） */
const TIER_IDS = ['low', 'mid', 'high'] as const;

/**
 * error / ack 的代码 → 允许的参数（白名单）。
 * 同一个判断只有一个代码；同一含义的几种说法用一个枚举参数（action / reason / variant / move）区分，
 * 客户端没有收到这个参数时显示这个代码的通用说法。
 */
export const MSG_PARAMS = {
  // —— 连接 / 协议 ——
  SERVER_ERROR: {},
  BAD_MESSAGE: {},
  RATE_LIMIT_DISCONNECT: {},
  RATE_LIMITED: {},
  NOT_CONNECTED: {},
  SERVER_BUSY: {},
  SERVER_SHUTDOWN: {},
  SESSION_REPLACED: {},
  // —— 房间 ——
  INVALID_ROOM_SETTINGS: {},
  INVALID_SOLO_SETTINGS: {},
  ROOM_CREATE_FAILED: {},
  ROOM_NOT_FOUND: {},
  ROOM_EXPIRED: {},
  ROOM_FINISHED: {},
  ROOM_IN_PROGRESS: {},
  ROOM_FULL: {},
  NOT_IN_ROOM: {},
  HOST_ONLY: { action: oneOf('addAI', 'remove', 'start', 'mode', 'lobby') },
  ROOM_NOT_IN_LOBBY: { action: oneOf('addAI', 'remove') },
  GAME_ALREADY_STARTED: {},
  NOT_ENOUGH_PLAYERS: { n: INT },
  PLAYERS_NOT_READY: { names: NAMES },
  MODE_LOCKED: {},
  MODE_UNAVAILABLE: {},
  NOT_SOLO: {},
  GAME_IN_PROGRESS: {},
  WAIT_ROUND_END: {},
  MODE_SOLO_ONLY: {},
  /** 房间按寿命规则关闭（server/roomLifetime.ts 的三种原因）：正常的系统通知，不是错误 */
  ROOM_CLOSED: { reason: oneOf('waiting', 'finished', 'empty') },
  // —— 牌局操作 ——
  NO_ACTIVE_GAME: { variant: oneOf('round', 'baccarat', 'slot', 'notStarted', 'roundNotStarted', 'machine') },
  INVALID_ACTION: {},
  STALE_ROUND: { variant: oneOf('hand', 'spin') },
  NOT_YOUR_TURN: { variant: oneOf('act') },
  NOT_SEATED: { variant: oneOf('table', 'machine', 'leftMachine') },
  DEALING: {},
  ACTION_NOT_ALLOWED: { variant: oneOf('bet', 'act', 'bettingClosed', 'noBets', 'spinning', 'spin') },
  ALREADY_BET: {},
  DUPLICATE_ACTION: {},
  ILLEGAL_MOVE: { move: oneOf('check', 'call', 'raise', 'allIn', 'double', 'split') },
  INVALID_RAISE: { variant: oneOf('min', 'above'), n: INT },
  INSUFFICIENT_CHIPS: {},
  INVALID_BET: { variant: oneOf('amount', 'min', 'max', 'noSpot', 'spotMin', 'spotMax', 'pickSpot', 'slot'), n: INT },
  INSUFFICIENT_FUNDS: {},
  REFILL_NOT_NEEDED: { variant: oneOf('coins') },
  REFILL_UNAVAILABLE: { variant: oneOf('coins') },
  REFILL_DAILY_LIMIT: { n: INT },
  ROOM_REBUY_LIMIT: { n: INT },
  GAME_ERROR: { variant: oneOf('table', 'machine') },
  /** 只在程序出错时出现（例如非法的阶段跳转）：不带任何参数，客户端显示通用说明 */
  INTERNAL: {},
} as const satisfies Record<string, Record<string, ParamSpec>>;

export type MsgCode = keyof typeof MSG_PARAMS;
export const MSG_CODES = Object.keys(MSG_PARAMS) as MsgCode[];

/** 系统聊天（ChatMessage.sys）的代码 → 允许的参数 */
export const SYS_PARAMS = {
  WELCOME_TEXAS: { sb: INT, bb: INT },
  WELCOME_BLACKJACK: { tier: oneOf(...TIER_IDS) },
  WELCOME_BACCARAT: { tier: oneOf(...TIER_IDS) },
  WELCOME_SLOT: { machine: oneOf(...MACHINE_IDS) },
  GAME_STARTED: { mode: oneOf('texas-holdem', 'blackjack-21', 'baccarat') },
  ROOM_CREATED: { code: ROOM_CODE },
  BACK_TO_LOBBY: {},
  MODE_CHANGED: { mode: oneOf(...GAME_MODE_IDS) },
  PLAYER_JOINED: { name: TEXT },
  PLAYER_RECONNECTED: { name: TEXT },
  PLAYER_DISCONNECTED: { name: TEXT },
  NEW_HOST: { name: TEXT },
  AI_JOINED: { name: TEXT, personality: oneOf(...PERSONALITY_IDS) },
  /** 离开房间：自己离开 / 被房主移出 / 长时间离线被移出 / AI 被移出 / 房间关闭 */
  MEMBER_REMOVED: { name: TEXT, reason: oneOf('left', 'kicked', 'idle', 'ai', 'closed') },
} as const satisfies Record<string, Record<string, ParamSpec>>;

export type SysCode = keyof typeof SYS_PARAMS;
export const SYS_CODES = Object.keys(SYS_PARAMS) as SysCode[];

/** 通过校验的参数：只有字符串、数字、字符串数组；没有原型（__proto__ 之类的键不会生效） */
export type MsgParams = Readonly<Record<string, string | number | readonly string[]>>;
export interface SysRef {
  code: SysCode;
  params?: MsgParams;
}

const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const isPlainObject = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x) && (Object.getPrototypeOf(x) === Object.prototype || Object.getPrototypeOf(x) === null);
/** 名字里不允许控制字符与尖括号（服务器的 sanitizeName 已经去掉，这里再挡一次） */
const BAD_TEXT = /[\u0000-\u001f\u007f<>]/;
const validText = (x: unknown): x is string => typeof x === 'string' && x.length > 0 && x.length <= PARAM_LIMITS.maxText && !BAD_TEXT.test(x);

function validValue(spec: ParamSpec, v: unknown): boolean {
  switch (spec.type) {
    case 'int':
      return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= PARAM_LIMITS.maxInt;
    case 'text':
      return validText(v);
    case 'names':
      return Array.isArray(v) && v.length > 0 && v.length <= PARAM_LIMITS.maxNames && v.every(validText);
    case 'roomCode':
      return typeof v === 'string' && /^[A-Z0-9]{4,8}$/.test(v);
    case 'enum':
      return typeof v === 'string' && spec.values.includes(v);
  }
}

/**
 * 按白名单检查参数：参数名必须属于这个代码，类型与取值必须正确。
 * 通过时返回一份新的、没有原型的副本（不保留原对象）；不通过返回 null。没有参数返回 {}。
 */
function checkParams(specs: Readonly<Record<string, ParamSpec>>, params: unknown): MsgParams | null {
  if (params === undefined) return Object.freeze(Object.create(null));
  if (!isPlainObject(params)) return null;
  const keys = Object.keys(params);
  if (keys.length > PARAM_LIMITS.maxKeys) return null;
  const out: Record<string, string | number | readonly string[]> = Object.create(null);
  for (const k of keys) {
    if (!has(specs, k)) return null;
    const v = params[k];
    if (!validValue(specs[k], v)) return null;
    out[k] = Array.isArray(v) ? Object.freeze([...v]) : (v as string | number);
  }
  return Object.freeze(out);
}

export const isMsgCode = (x: unknown): x is MsgCode => typeof x === 'string' && has(MSG_PARAMS, x);
export const isSysCode = (x: unknown): x is SysCode => typeof x === 'string' && has(SYS_PARAMS, x);

/** error / ack 的 code + params：认得的代码且参数通过白名单时返回规范化的结果，否则 null（调用方按原文兜底） */
export function checkMsgMeta(code: unknown, params: unknown): { code: MsgCode; params: MsgParams } | null {
  if (!isMsgCode(code)) return null;
  const p = checkParams(MSG_PARAMS[code], params);
  return p ? { code, params: p } : null;
}

/** 系统聊天的 sys：同上 */
export function checkSysRef(sys: unknown): { code: SysCode; params: MsgParams } | null {
  if (!isPlainObject(sys) || !isSysCode(sys.code)) return null;
  const p = checkParams(SYS_PARAMS[sys.code], sys.params);
  return p ? { code: sys.code, params: p } : null;
}
