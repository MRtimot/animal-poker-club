// 牌桌聊天里的系统消息（Phase 7.2.3.3）：牌局主机 / 服务器仍然发中文原文，显示时按原文反查成当前语言。
// 7.2.3.4-e E1：消息带可选的 sys（代码 + 参数）时优先用它，不解析中文（参数里是 ID 与名字，没有名字歧义）；
// sys 认不出或参数不全时照旧按原文反查。简体中文界面永远显示原文。
// 模板就是词典里 table.sys 的简体中文（与发出的原文逐字相同，测试核对），所以两边不会对不上；不认识的消息原样显示。
// 玩家自己取的名字永远不翻译；只有确定是 AI 的名字（“…· AI）加入了牌桌”“已被移出牌桌”）才换成英文名。
import { getLanguage, translate, type Language, type MessageKey } from '../../i18n';
import { zhCN } from '../../i18n/messages/zh-CN';
import { aiDisplayName, dealerName } from '../../i18n/names';
import { DEALERS } from '../../core/character/dealers';
import { GAME_MODES, type GameMode } from '../../core/gameMode';
import { PERSONALITIES, type AIPersonality } from '../../core/ai/ai';
import { TABLE_TIERS } from '../../core/blackjack/rules';
import { BAC_TIERS } from '../../core/baccarat/rules';
import { MACHINES } from '../../core/slot/machines';
import { machineName, modeName, personalityName, tierName } from './gameText';
import { checkSysRef, type MsgParams, type SysCode } from '../../core/messageCodes';
import type { SlotMachineId } from '../../core/slot/types';
import { SYS_REGISTRY, pickKey } from './messageRegistry';

type SysKey = keyof typeof zhCN.table.sys;

/** 练习桌的附加说明（本机 21 点 / 百家乐的欢迎消息末尾） */
const PRACTICE = zhCN.table.sys.practice;

/** 匹配顺序：先具体、后通用（“{name} …”这类放最后） */
const ORDER: SysKey[] = [
  'welcomeTexas',
  'welcomeBjLocal',
  'welcomeBacLocal',
  'welcomeBj',
  'welcomeBac',
  'welcomeSlot',
  'startTexas',
  'startBj',
  'startBac',
  'roomCreated',
  'backToLobby',
  'modeChanged',
  'aiJoined',
  'aiRemoved',
  'kicked',
  'idleRemoved',
  'closed',
  'left',
  'reconnected',
  'disconnected',
  'newHost',
  'joined',
];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** 词典的中文模板 → 正则：{x} 变成一个分组（尽量短），首尾锚定 */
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
const PATTERNS = ORDER.map((key) => ({ key, ...compile(zhCN.table.sys[key]) }));

/** 原文里的名字 → 当前语言（只换原数据里认得出的名字，其余原样） */
function localizeParam(key: SysKey, name: string, value: string, lang: Language): string {
  switch (name) {
    case 'tier': {
      const tier = [...TABLE_TIERS, ...BAC_TIERS].find((t) => t.name === value);
      return tier ? tierName(tier, lang) : value;
    }
    case 'dealer': {
      const d = DEALERS.find((x) => x.name === value);
      return d ? dealerName(value, d.species, lang) : value;
    }
    case 'mode': {
      const mode = (Object.keys(GAME_MODES) as GameMode[]).find((m) => GAME_MODES[m].name === value);
      return mode ? modeName(mode, lang) : value;
    }
    case 'personality': {
      const p = (Object.keys(PERSONALITIES) as AIPersonality[]).find((x) => PERSONALITIES[x].name === value);
      return p ? personalityName(p, lang) : value;
    }
    case 'name': {
      if (key === 'welcomeSlot') {
        const m = Object.values(MACHINES).find((x) => `${x.name}（${x.en}）` === value);
        return m ? machineName(m, lang) : value;
      }
      // 只有确定是 AI 的消息才换名字；玩家的名字原样显示
      return key === 'aiJoined' || key === 'aiRemoved' ? aiDisplayName(value, true, lang) : value;
    }
    default:
      return value;
  }
}

/** sys 的参数 → 词典变量：ID 换成当前语言的名称；确定是 AI 的名字换成英文名；玩家名字原样 */
function sysVars(code: SysCode, params: MsgParams, lang: Language): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) {
    if (typeof v !== 'string') {
      out[k] = String(v);
      continue;
    }
    switch (k) {
      case 'tier': {
        const tier = (code === 'WELCOME_BACCARAT' ? BAC_TIERS : TABLE_TIERS).find((t) => t.id === v);
        out.tier = tier ? tierName(tier, lang) : v;
        break;
      }
      case 'machine':
        out.name = machineName(MACHINES[v as SlotMachineId], lang);
        break;
      case 'mode':
        out.mode = modeName(v as GameMode, lang);
        break;
      case 'personality':
        out.personality = personalityName(v as AIPersonality, lang);
        break;
      case 'name':
        out.name = code === 'AI_JOINED' || (code === 'MEMBER_REMOVED' && params.reason === 'ai') ? aiDisplayName(v, true, lang) : v;
        break;
      default:
        out[k] = v;
    }
  }
  return out;
}

/** 按 sys 显示；认不出或参数不全返回 null（调用方按原文反查） */
function sysText(sys: unknown, lang: Language): string | null {
  const ref = checkSysRef(sys);
  if (!ref) return null;
  // 老虎机欢迎语的 {name} 由 machine 参数换来
  const key = pickKey(SYS_REGISTRY[ref.code], ref.params, 'machine' in ref.params ? ['name'] : []);
  return key ? translate(lang, key, sysVars(ref.code, ref.params, lang)) : null;
}

export function systemChatText(text: string, lang: Language = getLanguage(), sys?: unknown): string {
  if (lang === 'zh-CN') return text;
  if (sys !== undefined) {
    const out = sysText(sys, lang);
    if (out !== null) return out;
  }
  const practice = text.endsWith(PRACTICE);
  const core = practice ? text.slice(0, -PRACTICE.length) : text;
  for (const p of PATTERNS) {
    const m = p.re.exec(core);
    if (!m) continue;
    // 练习桌说明只出现在本机 21 点 / 百家乐的欢迎消息里
    if (practice && p.key !== 'welcomeBjLocal' && p.key !== 'welcomeBacLocal') continue;
    const params: Record<string, string> = {};
    p.names.forEach((n, i) => (params[n] = localizeParam(p.key, n, m[i + 1], lang)));
    const out = translate(lang, `table.sys.${p.key}` as MessageKey, params);
    return practice ? out + translate(lang, 'table.sys.practice') : out;
  }
  return text;
}
