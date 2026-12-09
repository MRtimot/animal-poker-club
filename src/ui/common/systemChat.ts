// 牌桌聊天里的系统消息（Phase 7.2.3.3）：牌局主机 / 服务器仍然发中文原文（协议不变），显示时按原文反查成当前语言。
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

export function systemChatText(text: string, lang: Language = getLanguage()): string {
  if (lang === 'zh-CN') return text;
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
