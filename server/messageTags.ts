// 服务器提示的稳定代码（Phase 7.2.3.4-e E2）：在服务器发出消息的出口，给中文原文附上可选的 code / params、系统聊天附上 sys。
//
// - 代码、参数名、参数类型与取值只来自 src/core/messageCodes.ts（E1）：这里只引用它的类型与校验函数，不另外定义代码或参数。
//   每个结果发出前都经过 checkMsgMeta / checkSysRef；不合格就不附（消息照常发出，客户端按原文兜底）。
// - 中文原文（message / text）一个字都不改；这里只决定“附不附代码、附哪个”。
// - 引擎、控制器、规则模块的文字不在 src/core 里改：它们经牌局的 reply() 出口发出时，由 tagMessage 按原文查代码。
//   查不到的文字不附代码（不猜）；只在程序出错时出现的内部错误附 INTERNAL（不带参数）。
// - 所有参数都是服务器自己的数据（固定取值、规则里的数字、服务器保存的名字），不取客户端发来的任何字段。
// 客户端的反查表（src/ui/common/serverText.ts，依赖界面词典）不能打包进服务器；两边对同一条原文得到同一个词典条目由测试逐条核对。
import { checkMsgMeta, checkSysRef, type MsgCode, type SysCode, type SysRef } from '../src/core/messageCodes';
import { REFILLS_PER_DAY, REFILL_USED_UP, ROOM_REBUYS, ROOM_REBUYS_USED_UP } from '../src/core/refill';

/** 参数的原始值（校验前） */
type RawParams = Record<string, string | number | readonly string[]>;
/** 附在 error / ack 上的字段：没有代码时是空对象（展开后什么都不加） */
export type MsgMeta = { code?: MsgCode; params?: Record<string, string | number | string[]> };

/** 通过 E1 白名单后，变成普通对象（JSON 往返、保存到共享存储都和原来的消息一样） */
function plain(p: Readonly<Record<string, string | number | readonly string[]>>): Record<string, string | number | string[]> {
  const out: Record<string, string | number | string[]> = {};
  for (const k of Object.keys(p)) {
    const v = p[k];
    out[k] = Array.isArray(v) ? [...v] : (v as string | number);
  }
  return out;
}

/** 一个代码 + 参数 → 附加字段；参数不通过 E1 校验时返回 {}（不附代码） */
export function meta(code: MsgCode, params?: RawParams): MsgMeta {
  const ok = checkMsgMeta(code, params);
  if (!ok) return {};
  return Object.keys(ok.params).length ? { code: ok.code, params: plain(ok.params) } : { code: ok.code };
}

/** 系统聊天的 sys；不通过 E1 校验时返回 undefined（不附 sys，text 照常发出） */
export function sysRef(code: SysCode, params?: RawParams): SysRef | undefined {
  const ok = checkSysRef(params === undefined ? { code } : { code, params });
  if (!ok) return undefined;
  return Object.keys(ok.params).length ? { code: ok.code, params: plain(ok.params) } : { code: ok.code };
}

// —— 牌局 reply() 出口：原文 → 代码 ——

type Rule = readonly [MsgCode, RawParams?];

/** 逐字相同的原文（引擎 / 控制器 / 规则模块 / rooms.ts 的 reply 来源；位置见 docs/PHASE_7_2_3_4E_E2_PLAN.md 第 2.3 节） */
const EXACT = new Map<string, Rule>([
  // rooms.ts 的 reply 来源
  ['当前没有进行中的游戏', ['NO_ACTIVE_GAME']],
  ['当前没有进行中的牌局', ['NO_ACTIVE_GAME', { variant: 'round' }]],
  ['当前没有进行中的百家乐牌局', ['NO_ACTIVE_GAME', { variant: 'baccarat' }]],
  ['当前没有老虎机', ['NO_ACTIVE_GAME', { variant: 'slot' }]],
  ['无效操作', ['INVALID_ACTION']],
  ['这一手牌已经结束', ['STALE_ROUND', { variant: 'hand' }]],
  // 控制器 / 引擎
  ['还没轮到你', ['NOT_YOUR_TURN']],
  ['还没轮到你行动', ['NOT_YOUR_TURN', { variant: 'act' }]],
  ['无效的玩家', ['NOT_SEATED']],
  ['你不在这张牌桌上', ['NOT_SEATED', { variant: 'table' }]],
  ['你不在这台机器前', ['NOT_SEATED', { variant: 'machine' }]],
  ['你已经离开这台机器', ['NOT_SEATED', { variant: 'leftMachine' }]],
  ['请稍候，正在发牌', ['DEALING']],
  ['这一局已经结束', ['STALE_ROUND']],
  ['这一转已经开始了', ['STALE_ROUND', { variant: 'spin' }]],
  ['现在不能执行这个操作', ['ACTION_NOT_ALLOWED']],
  ['现在不能下注', ['ACTION_NOT_ALLOWED', { variant: 'bet' }]],
  ['当前无法行动', ['ACTION_NOT_ALLOWED', { variant: 'act' }]],
  ['已经停止下注', ['ACTION_NOT_ALLOWED', { variant: 'bettingClosed' }]],
  ['还没有人下注', ['ACTION_NOT_ALLOWED', { variant: 'noBets' }]],
  ['正在转动，请等这一转结束', ['ACTION_NOT_ALLOWED', { variant: 'spinning' }]],
  ['现在不能转动', ['ACTION_NOT_ALLOWED', { variant: 'spin' }]],
  ['你已经下注了', ['ALREADY_BET']],
  ['这个操作已经处理过了', ['DUPLICATE_ACTION']],
  ['当前不能过牌，需要跟注或弃牌', ['ILLEGAL_MOVE', { move: 'check' }]],
  ['当前不能跟注', ['ILLEGAL_MOVE', { move: 'call' }]],
  ['当前不能加注', ['ILLEGAL_MOVE', { move: 'raise' }]],
  ['当前不能全押', ['ILLEGAL_MOVE', { move: 'allIn' }]],
  ['现在不能加倍', ['ILLEGAL_MOVE', { move: 'double' }]],
  ['现在不能分牌', ['ILLEGAL_MOVE', { move: 'split' }]],
  ['加注金额无效', ['INVALID_RAISE']],
  ['加注金额必须高于当前下注', ['INVALID_RAISE', { variant: 'above' }]],
  ['筹码不足', ['INSUFFICIENT_CHIPS']],
  ['下注无效', ['INVALID_BET']],
  ['下注金额无效', ['INVALID_BET', { variant: 'amount' }]],
  ['没有这个下注区', ['INVALID_BET', { variant: 'noSpot' }]],
  ['请先选择下注区', ['INVALID_BET', { variant: 'pickSpot' }]],
  ['无效的下注', ['INVALID_BET', { variant: 'slot' }]],
  ['金币不足', ['INSUFFICIENT_FUNDS']],
  ['筹码还够，不需要补充', ['REFILL_NOT_NEEDED']],
  ['虚拟金币还够，不需要补充', ['REFILL_NOT_NEEDED', { variant: 'coins' }]],
  ['暂时无法补充筹码', ['REFILL_UNAVAILABLE']],
  ['暂时无法补充虚拟金币', ['REFILL_UNAVAILABLE', { variant: 'coins' }]],
  ['操作失败', ['GAME_ERROR']],
  ['牌局暂时无法继续', ['GAME_ERROR', { variant: 'table' }]],
  ['机器暂时无法继续', ['GAME_ERROR', { variant: 'machine' }]],
  // 老虎机下注检查（src/core/slot/evaluate.ts betError；E1 最终审查发现的 4 条中的 3 条，第 4 条“只能是 …”见下面的模板）
  ['下注必须是整数', ['INVALID_BET', { variant: 'slot' }]],
  ['下注必须大于 0', ['INVALID_BET', { variant: 'slot' }]],
  ['虚拟金币不够这一注', ['INSUFFICIENT_FUNDS']],
  // 补给次数用完（常量原文；次数取规则常量，不从文字里解析）
  [REFILL_USED_UP, ['REFILL_DAILY_LIMIT', { n: REFILLS_PER_DAY }]],
  [ROOM_REBUYS_USED_UP, ['ROOM_REBUY_LIMIT', { n: ROOM_REBUYS }]],
  // 内部错误（正常流程到不了玩家；只附 INTERNAL、不带参数，原文不变）
  ['玩家已在桌上', ['INTERNAL']],
  ['牌桌已满', ['INTERNAL']],
  ['牌桌已满（最多 8 人）', ['INTERNAL']],
  ['上一手牌尚未结束', ['INTERNAL']],
  ['至少需要 2 名有筹码的玩家', ['INTERNAL']],
  ['未知操作', ['INTERNAL']],
  ['现在不能发牌', ['INTERNAL']],
  ['现在不是庄家的回合', ['INTERNAL']],
  ['现在不能停止下注', ['INTERNAL']],
  ['现在不能开牌', ['INTERNAL']],
  ['还有牌没有公开', ['INTERNAL']],
  ['随机数超出范围', ['INTERNAL']],
  ['没有正在进行的转动', ['INTERNAL']],
]);

/** 带数字的原文（模板）。数字只来自服务器自己的规则，正则首尾锚定、只接受十进制整数 */
const PATTERNS: readonly (readonly [RegExp, (m: RegExpExecArray) => Rule])[] = [
  [/^加注至少到 (\d{1,13})$/, (m) => ['INVALID_RAISE', { variant: 'min', n: Number(m[1]) }]],
  [/^最低下注 (\d{1,13})$/, (m) => ['INVALID_BET', { variant: 'min', n: Number(m[1]) }]],
  [/^最高下注 (\d{1,13})$/, (m) => ['INVALID_BET', { variant: 'max', n: Number(m[1]) }]],
  [/^每个区最低 (\d{1,13})$/, (m) => ['INVALID_BET', { variant: 'spotMin', n: Number(m[1]) }]],
  [/^每个区最高 (\d{1,13})$/, (m) => ['INVALID_BET', { variant: 'spotMax', n: Number(m[1]) }]],
  // 这台机器的下注只能是 5 / 10 / 25 …：下注选项列表不在 E1 白名单里，不传，只附 variant
  [/^这台机器的下注只能是 \d{1,13}(?: \/ \d{1,13})*$/, () => ['INVALID_BET', { variant: 'slot' }]],
  // 内部错误（带阶段名）：只附 INTERNAL，不把阶段名放进参数
  [/^非法的阶段跳转：/, () => ['INTERNAL']],
  [/^老虎机状态不能从 /, () => ['INTERNAL']],
];

/**
 * 牌局 reply() 出口的一条原文 → 附加字段。
 * 认得 → { code, params? }（已经过 E1 校验）；认不出 → {}（保持原来的行为：只有中文原文）。
 */
export function tagMessage(text: string): MsgMeta {
  const exact = EXACT.get(text);
  if (exact) return meta(exact[0], exact[1]);
  for (const [re, make] of PATTERNS) {
    const m = re.exec(text);
    if (m) {
      const [code, params] = make(m);
      return meta(code, params);
    }
  }
  return {};
}
