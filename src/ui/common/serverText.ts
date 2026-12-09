// 服务器 / 牌局主机发来的中文提示 → 稳定代码 → 当前语言（Phase 7.2.3.4a）。
// 协议不变：服务器仍然只发中文 message，旧客户端照常显示原文。这是客户端唯一的对照表，界面组件不各自比较文字。
// - 简体中文：原样显示服务器的原文（与以前完全相同）。
// - 英文：按原文找到代码与词典的一条，换成英文；认不出的不显示中文，改用英文通用说明。
// 词典里每一条的简体中文都与服务器原文逐字相同（测试从源代码核对），所以两边不会悄悄对不上。
import { getLanguage, translate, type Language, type MessageKey } from '../../i18n';

/** 稳定的内部代码（只在客户端使用；以后协议新增可选的 code 字段时沿用这些名字） */
export type ServerCode =
  | 'SERVER_ERROR'
  | 'BAD_MESSAGE'
  | 'RATE_LIMIT_DISCONNECT'
  | 'RATE_LIMITED'
  | 'NOT_CONNECTED'
  | 'SERVER_BUSY'
  | 'SERVER_SHUTDOWN'
  | 'SESSION_REPLACED'
  | 'INVALID_ROOM_SETTINGS'
  | 'INVALID_SOLO_SETTINGS'
  | 'ROOM_CREATE_FAILED'
  | 'ROOM_NOT_FOUND'
  | 'ROOM_EXPIRED'
  | 'ROOM_FINISHED'
  | 'ROOM_IN_PROGRESS'
  | 'ROOM_FULL'
  | 'NOT_IN_ROOM'
  | 'HOST_ONLY'
  | 'ROOM_NOT_IN_LOBBY'
  | 'GAME_ALREADY_STARTED'
  | 'NOT_ENOUGH_PLAYERS'
  | 'PLAYERS_NOT_READY'
  | 'MODE_LOCKED'
  | 'MODE_UNAVAILABLE'
  | 'NOT_SOLO'
  | 'GAME_IN_PROGRESS'
  | 'WAIT_ROUND_END'
  | 'MODE_SOLO_ONLY'
  | 'ROOM_CLOSED'
  | 'NO_ACTIVE_GAME'
  | 'INVALID_ACTION'
  | 'STALE_ROUND'
  | 'NOT_YOUR_TURN'
  | 'NOT_SEATED'
  | 'DEALING'
  | 'ACTION_NOT_ALLOWED'
  | 'ALREADY_BET'
  | 'DUPLICATE_ACTION'
  | 'ILLEGAL_MOVE'
  | 'INVALID_RAISE'
  | 'INSUFFICIENT_CHIPS'
  | 'INVALID_BET'
  | 'INSUFFICIENT_FUNDS'
  | 'REFILL_NOT_NEEDED'
  | 'REFILL_UNAVAILABLE'
  | 'REFILL_DAILY_LIMIT'
  | 'ROOM_REBUY_LIMIT'
  | 'GAME_ERROR';

/** 对照表：代码 → 词典的一条（简体中文 = 服务器原文）。同一个代码可以有几种原文说法 */
export const SERVER_MESSAGES: readonly (readonly [ServerCode, MessageKey])[] = [
  ['SERVER_ERROR', 'server.conn.serverError'],
  ['BAD_MESSAGE', 'server.conn.badMessage'],
  ['RATE_LIMIT_DISCONNECT', 'server.conn.floodDisconnect'],
  ['RATE_LIMITED', 'server.conn.rateLimited'],
  ['NOT_CONNECTED', 'server.conn.notConnected'],
  ['SERVER_BUSY', 'server.conn.busy'],
  ['SERVER_SHUTDOWN', 'server.conn.shutdown'],
  ['SESSION_REPLACED', 'server.conn.replaced'],
  ['INVALID_ROOM_SETTINGS', 'server.room.invalidSettings'],
  ['INVALID_SOLO_SETTINGS', 'server.room.invalidSolo'],
  ['ROOM_CREATE_FAILED', 'server.room.createFailed'],
  ['ROOM_NOT_FOUND', 'server.room.notFound'],
  ['ROOM_EXPIRED', 'server.room.expired'],
  ['ROOM_FINISHED', 'server.room.finished'],
  ['ROOM_IN_PROGRESS', 'server.room.inProgress'],
  ['ROOM_FULL', 'server.room.full'],
  ['NOT_IN_ROOM', 'server.room.notInRoom'],
  ['HOST_ONLY', 'server.room.hostAddAI'],
  ['HOST_ONLY', 'server.room.hostRemove'],
  ['HOST_ONLY', 'server.room.hostStart'],
  ['HOST_ONLY', 'server.room.hostMode'],
  ['HOST_ONLY', 'server.room.hostLobby'],
  ['ROOM_NOT_IN_LOBBY', 'server.room.lockedAddAI'],
  ['ROOM_NOT_IN_LOBBY', 'server.room.lockedRemove'],
  ['GAME_ALREADY_STARTED', 'server.room.alreadyStarted'],
  ['NOT_ENOUGH_PLAYERS', 'server.room.notEnough'],
  ['PLAYERS_NOT_READY', 'server.room.notReady'],
  ['MODE_LOCKED', 'server.room.modeLocked'],
  ['MODE_UNAVAILABLE', 'server.room.modeUnavailable'],
  ['NOT_SOLO', 'server.room.notSolo'],
  ['GAME_IN_PROGRESS', 'server.room.inGame'],
  ['WAIT_ROUND_END', 'server.room.waitRound'],
  ['MODE_SOLO_ONLY', 'server.room.slotSolo'],
  ['ROOM_CLOSED', 'server.room.closedWaiting'],
  ['ROOM_CLOSED', 'server.room.closedFinished'],
  ['ROOM_CLOSED', 'server.room.closedEmpty'],
  ['NO_ACTIVE_GAME', 'server.game.noGame'],
  ['NO_ACTIVE_GAME', 'server.game.noRound'],
  ['NO_ACTIVE_GAME', 'server.game.noBaccarat'],
  ['NO_ACTIVE_GAME', 'server.game.noSlot'],
  ['NO_ACTIVE_GAME', 'server.game.notStarted'],
  ['NO_ACTIVE_GAME', 'server.game.roundNotStarted'],
  ['NO_ACTIVE_GAME', 'server.game.machineNotReady'],
  ['INVALID_ACTION', 'server.game.invalidAction'],
  ['STALE_ROUND', 'server.game.handOver'],
  ['STALE_ROUND', 'server.game.roundOver'],
  ['STALE_ROUND', 'server.game.spinStarted'],
  ['NOT_YOUR_TURN', 'server.game.notYourTurn'],
  ['NOT_YOUR_TURN', 'server.game.notYourTurnAct'],
  ['NOT_SEATED', 'server.game.invalidPlayer'],
  ['NOT_SEATED', 'server.game.notAtTable'],
  ['NOT_SEATED', 'server.game.notAtMachine'],
  ['NOT_SEATED', 'server.game.leftMachine'],
  ['DEALING', 'server.game.dealing'],
  ['ACTION_NOT_ALLOWED', 'server.game.notAllowed'],
  ['ACTION_NOT_ALLOWED', 'server.game.cantBet'],
  ['ACTION_NOT_ALLOWED', 'server.game.cantAct'],
  ['ACTION_NOT_ALLOWED', 'server.game.bettingClosed'],
  ['ACTION_NOT_ALLOWED', 'server.game.noBetsYet'],
  ['ACTION_NOT_ALLOWED', 'server.game.spinning'],
  ['ACTION_NOT_ALLOWED', 'server.game.cantSpin'],
  ['ALREADY_BET', 'server.game.alreadyBet'],
  ['DUPLICATE_ACTION', 'server.game.duplicate'],
  ['ILLEGAL_MOVE', 'server.game.cantCheck'],
  ['ILLEGAL_MOVE', 'server.game.cantCall'],
  ['ILLEGAL_MOVE', 'server.game.cantRaise'],
  ['ILLEGAL_MOVE', 'server.game.cantAllIn'],
  ['ILLEGAL_MOVE', 'server.game.cantDouble'],
  ['ILLEGAL_MOVE', 'server.game.cantSplit'],
  ['INVALID_RAISE', 'server.game.raiseInvalid'],
  ['INVALID_RAISE', 'server.game.raiseMin'],
  ['INVALID_RAISE', 'server.game.raiseAbove'],
  ['INSUFFICIENT_CHIPS', 'server.game.notEnoughChips'],
  ['INVALID_BET', 'server.game.slotBet'],
  // 21 点 / 百家乐规则模块的下注错误：沿用 7.2.3.3 的 house.betError（本机下注面板也用同一组）
  ['INVALID_BET', 'house.betError.invalidAmount'],
  ['INVALID_BET', 'house.betError.min'],
  ['INVALID_BET', 'house.betError.max'],
  ['INSUFFICIENT_FUNDS', 'house.betError.noCoins'],
  ['INVALID_BET', 'house.betError.invalid'],
  ['INVALID_BET', 'house.betError.noSpot'],
  ['INVALID_BET', 'house.betError.spotMin'],
  ['INVALID_BET', 'house.betError.spotMax'],
  ['INVALID_BET', 'house.betError.pickSpot'],
  ['REFILL_NOT_NEEDED', 'server.game.refillNotNeeded'],
  ['REFILL_NOT_NEEDED', 'server.game.coinsNotNeeded'],
  ['REFILL_UNAVAILABLE', 'server.game.refillUnavailable'],
  ['REFILL_UNAVAILABLE', 'server.game.coinsUnavailable'],
  ['REFILL_DAILY_LIMIT', 'server.game.refillDaily'],
  ['ROOM_REBUY_LIMIT', 'server.game.roomRebuy'],
  ['GAME_ERROR', 'server.game.actionFailed'],
  ['GAME_ERROR', 'server.game.tableStuck'],
  ['GAME_ERROR', 'server.game.machineStuck'],
];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** 中文模板 → 正则：{x} 变成一个分组，首尾锚定 */
function compile(template: string): { re: RegExp; names: string[] } {
  const names: string[] = [];
  const body = template
    .split(/(\{\w+\})/)
    .map((part) => {
      const m = /^\{(\w+)\}$/.exec(part);
      if (!m) return escape(part);
      names.push(m[1]);
      return '(.+?)';
    })
    .join('');
  return { re: new RegExp(`^${body}$`), names };
}
const PATTERNS = SERVER_MESSAGES.map(([code, key]) => ({ code, key, ...compile(translate('zh-CN', key)) }));

export interface ServerMessageMatch {
  code: ServerCode;
  key: MessageKey;
  params: Record<string, string>;
}

/** 按服务器原文找到代码与词典的一条；认不出返回 null */
export function matchServerMessage(text: string): ServerMessageMatch | null {
  const s = text.trim();
  for (const p of PATTERNS) {
    const m = p.re.exec(s);
    if (!m) continue;
    const params: Record<string, string> = {};
    p.names.forEach((n, i) => (params[n] = m[i + 1]));
    return { code: p.code, key: p.key, params };
  }
  return null;
}

/** 认不出时的通用说明：error = 一般错误；action = 牌局操作没有完成 */
export type ServerFallback = 'error' | 'action';

/**
 * 服务器 / 牌局主机的提示 → 当前语言。
 * 简体中文原样返回；英文认不出时返回英文通用说明（不会显示中文原文）。
 */
export function serverText(text: string, lang: Language = getLanguage(), fallback: ServerFallback = 'error'): string {
  if (lang === 'zh-CN') return text;
  const hit = matchServerMessage(text);
  if (!hit) return translate(lang, fallback === 'action' ? 'server.fallback.action' : 'server.fallback.error');
  const params: Record<string, string> = { ...hit.params };
  // 玩家名字原样显示（不翻译），只把简体中文的列表分隔符换成英文的
  if (params.names) params.names = params.names.split('、').join(', ');
  return translate(lang, hit.key, params);
}

/** 服务器通知：按已有的 kind 选文字（不看原文）；简体中文原样显示服务器原文 */
export function noticeText(kind: 'shutdown' | 'replaced', message: string, lang: Language = getLanguage()): string {
  if (lang === 'zh-CN') return message;
  return translate(lang, kind === 'replaced' ? 'server.conn.replaced' : 'server.conn.shutdown');
}

/**
 * 账号接口（HTTP）返回的中文错误：协议不变，服务器仍然只发中文 { error }。
 * 简体中文原样显示；英文界面不显示中文原文，改用这一场景的英文说明（例如“保存失败，请稍后再试”）。
 */
export function httpErrorText(message: string, fallback: MessageKey, lang: Language = getLanguage()): string {
  return lang === 'zh-CN' ? message : translate(lang, fallback);
}
