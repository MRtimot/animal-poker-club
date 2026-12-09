// 服务器提示的集中对照表（Phase 7.2.3.4-e E1）：代码 → 显示方式（严重程度）+ 词典的哪一条。
// 代码与参数白名单在 src/core/messageCodes.ts（与语言无关，服务器以后也用同一份）；
// 这里只放客户端才需要的东西：严重程度、对应的词典条目。所有显示服务器提示的地方都经过这里，界面组件不各自比较代码或文字。
import { translate, type MessageKey } from '../../i18n';
import type { MsgCode, MsgParams, SysCode } from '../../core/messageCodes';

/** 显示方式：error = 红色错误；warning = 琥珀色提醒（操作被拒绝、额度）；notice = 普通通知（例如房间按时关闭） */
export type Severity = 'error' | 'warning' | 'notice';

export interface KeyEntry {
  /** 没有细分参数（或参数不全）时显示的一条；null = 没有通用说法 */
  key: MessageKey | null;
  /** 按一个枚举参数细分成更具体的说法 */
  variants?: { param: string; keys: Readonly<Record<string, MessageKey>> };
}
export interface CodeEntry extends KeyEntry {
  severity: Severity;
}

const E = (key: MessageKey | null, variants?: KeyEntry['variants']): CodeEntry => ({ severity: 'error', key, variants });
const W = (key: MessageKey | null, variants?: KeyEntry['variants']): CodeEntry => ({ severity: 'warning', key, variants });
const N = (key: MessageKey | null, variants?: KeyEntry['variants']): CodeEntry => ({ severity: 'notice', key, variants });

/** error / ack 的代码 → 显示方式与词典条目（每个代码都必须有一条，测试核对） */
export const MSG_REGISTRY: Readonly<Record<MsgCode, CodeEntry>> = {
  // —— 连接 / 协议 ——
  SERVER_ERROR: E('server.conn.serverError'),
  BAD_MESSAGE: E('server.conn.badMessage'),
  RATE_LIMIT_DISCONNECT: E('server.conn.floodDisconnect'),
  RATE_LIMITED: W('server.conn.rateLimited'),
  NOT_CONNECTED: E('server.conn.notConnected'),
  SERVER_BUSY: E('server.conn.busy'),
  SERVER_SHUTDOWN: W('server.conn.shutdown'),
  SESSION_REPLACED: W('server.conn.replaced'),
  // —— 房间 ——
  INVALID_ROOM_SETTINGS: E('server.room.invalidSettings'),
  INVALID_SOLO_SETTINGS: E('server.room.invalidSolo'),
  ROOM_CREATE_FAILED: E('server.room.createFailed'),
  ROOM_NOT_FOUND: E('server.room.notFound'),
  ROOM_EXPIRED: E('server.room.expired'),
  ROOM_FINISHED: E('server.room.finished'),
  ROOM_IN_PROGRESS: E('server.room.inProgress'),
  ROOM_FULL: E('server.room.full'),
  NOT_IN_ROOM: W('server.room.notInRoom'),
  HOST_ONLY: W('server.generic.hostOnly', {
    param: 'action',
    keys: { addAI: 'server.room.hostAddAI', remove: 'server.room.hostRemove', start: 'server.room.hostStart', mode: 'server.room.hostMode', lobby: 'server.room.hostLobby' },
  }),
  ROOM_NOT_IN_LOBBY: W('server.generic.duringGame', { param: 'action', keys: { addAI: 'server.room.lockedAddAI', remove: 'server.room.lockedRemove' } }),
  GAME_ALREADY_STARTED: W('server.room.alreadyStarted'),
  NOT_ENOUGH_PLAYERS: W('server.room.notEnough'),
  PLAYERS_NOT_READY: W('server.room.notReady'),
  MODE_LOCKED: W('server.room.modeLocked'),
  MODE_UNAVAILABLE: W('server.room.modeUnavailable'),
  NOT_SOLO: W('server.room.notSolo'),
  GAME_IN_PROGRESS: W('server.room.inGame'),
  WAIT_ROUND_END: W('server.room.waitRound'),
  MODE_SOLO_ONLY: W('server.room.slotSolo'),
  ROOM_CLOSED: N('server.generic.roomClosed', {
    param: 'reason',
    keys: { waiting: 'server.room.closedWaiting', finished: 'server.room.closedFinished', empty: 'server.room.closedEmpty' },
  }),
  // —— 牌局操作 ——
  NO_ACTIVE_GAME: W('server.game.noGame', {
    param: 'variant',
    keys: {
      round: 'server.game.noRound',
      baccarat: 'server.game.noBaccarat',
      slot: 'server.game.noSlot',
      notStarted: 'server.game.notStarted',
      roundNotStarted: 'server.game.roundNotStarted',
      machine: 'server.game.machineNotReady',
    },
  }),
  INVALID_ACTION: W('server.game.invalidAction'),
  STALE_ROUND: W('server.game.roundOver', { param: 'variant', keys: { hand: 'server.game.handOver', spin: 'server.game.spinStarted' } }),
  NOT_YOUR_TURN: W('server.game.notYourTurn', { param: 'variant', keys: { act: 'server.game.notYourTurnAct' } }),
  NOT_SEATED: W('server.game.invalidPlayer', {
    param: 'variant',
    keys: { table: 'server.game.notAtTable', machine: 'server.game.notAtMachine', leftMachine: 'server.game.leftMachine' },
  }),
  DEALING: W('server.game.dealing'),
  ACTION_NOT_ALLOWED: W('server.game.notAllowed', {
    param: 'variant',
    keys: {
      bet: 'server.game.cantBet',
      act: 'server.game.cantAct',
      bettingClosed: 'server.game.bettingClosed',
      noBets: 'server.game.noBetsYet',
      spinning: 'server.game.spinning',
      spin: 'server.game.cantSpin',
    },
  }),
  ALREADY_BET: W('server.game.alreadyBet'),
  DUPLICATE_ACTION: N('server.game.duplicate'),
  ILLEGAL_MOVE: W('server.game.notAllowed', {
    param: 'move',
    keys: {
      check: 'server.game.cantCheck',
      call: 'server.game.cantCall',
      raise: 'server.game.cantRaise',
      allIn: 'server.game.cantAllIn',
      double: 'server.game.cantDouble',
      split: 'server.game.cantSplit',
    },
  }),
  INVALID_RAISE: W('server.game.raiseInvalid', { param: 'variant', keys: { min: 'server.game.raiseMin', above: 'server.game.raiseAbove' } }),
  INSUFFICIENT_CHIPS: W('server.game.notEnoughChips'),
  INVALID_BET: W('house.betError.invalid', {
    param: 'variant',
    keys: {
      amount: 'house.betError.invalidAmount',
      min: 'house.betError.min',
      max: 'house.betError.max',
      noSpot: 'house.betError.noSpot',
      spotMin: 'house.betError.spotMin',
      spotMax: 'house.betError.spotMax',
      pickSpot: 'house.betError.pickSpot',
      slot: 'server.game.slotBet',
    },
  }),
  INSUFFICIENT_FUNDS: W('house.betError.noCoins'),
  REFILL_NOT_NEEDED: W('server.game.refillNotNeeded', { param: 'variant', keys: { coins: 'server.game.coinsNotNeeded' } }),
  REFILL_UNAVAILABLE: W('server.game.refillUnavailable', { param: 'variant', keys: { coins: 'server.game.coinsUnavailable' } }),
  REFILL_DAILY_LIMIT: W('server.game.refillDaily'),
  ROOM_REBUY_LIMIT: W('server.game.roomRebuy'),
  GAME_ERROR: E('server.game.actionFailed', { param: 'variant', keys: { table: 'server.game.tableStuck', machine: 'server.game.machineStuck' } }),
  // 内部错误：没有专门的说法，按场景显示通用说明
  INTERNAL: E(null),
};

/** 系统聊天（ChatMessage.sys）的代码 → 词典条目（table.sys.*） */
export const SYS_REGISTRY: Readonly<Record<SysCode, KeyEntry>> = {
  WELCOME_TEXAS: { key: 'table.sys.welcomeTexas' },
  WELCOME_BLACKJACK: { key: 'table.sys.welcomeBj' },
  WELCOME_BACCARAT: { key: 'table.sys.welcomeBac' },
  WELCOME_SLOT: { key: 'table.sys.welcomeSlot' },
  GAME_STARTED: { key: null, variants: { param: 'mode', keys: { 'texas-holdem': 'table.sys.startTexas', 'blackjack-21': 'table.sys.startBj', baccarat: 'table.sys.startBac' } } },
  ROOM_CREATED: { key: 'table.sys.roomCreated' },
  BACK_TO_LOBBY: { key: 'table.sys.backToLobby' },
  MODE_CHANGED: { key: 'table.sys.modeChanged' },
  PLAYER_JOINED: { key: 'table.sys.joined' },
  PLAYER_RECONNECTED: { key: 'table.sys.reconnected' },
  PLAYER_DISCONNECTED: { key: 'table.sys.disconnected' },
  NEW_HOST: { key: 'table.sys.newHost' },
  AI_JOINED: { key: 'table.sys.aiJoined' },
  MEMBER_REMOVED: {
    key: null,
    variants: {
      param: 'reason',
      keys: { left: 'table.sys.left', kicked: 'table.sys.kicked', idle: 'table.sys.idleRemoved', ai: 'table.sys.aiRemoved', closed: 'table.sys.closed' },
    },
  },
};

/** 一条词典的变量名（来自简体中文模板，例如“加注至少到 {n}” → ['n']） */
export function placeholders(key: MessageKey): string[] {
  return [...translate('zh-CN', key).matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
}

/**
 * 按代码与参数选出词典的一条：先用细分参数选具体说法；那一条需要的变量不全时退回通用说法；
 * 通用说法也用不了（没有、或同样缺变量）返回 null，由调用方按原文兜底。
 * slots：显示时会额外补上的变量（例如老虎机欢迎语的 {name} 由 machine 参数换来）。
 */
export function pickKey(entry: KeyEntry, params: MsgParams, slots: readonly string[] = []): MessageKey | null {
  const ok = (key: MessageKey | null): key is MessageKey => key !== null && placeholders(key).every((p) => p in params || slots.includes(p));
  if (entry.variants) {
    const v = params[entry.variants.param];
    const key = typeof v === 'string' && Object.prototype.hasOwnProperty.call(entry.variants.keys, v) ? entry.variants.keys[v] : null;
    if (ok(key)) return key;
  }
  return ok(entry.key) ? entry.key : null;
}

/** 反查用：每个代码可能对应的全部词典条目（通用说法 + 细分说法） */
export function entryKeys(entry: KeyEntry): MessageKey[] {
  const keys = entry.variants ? Object.values(entry.variants.keys) : [];
  return entry.key && !keys.includes(entry.key) ? [entry.key, ...keys] : keys;
}
