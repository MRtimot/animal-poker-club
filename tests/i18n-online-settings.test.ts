// Phase 7.2.3.4 a–d：服务器提示的客户端本地化、在线房间、设置页（docs/PHASE_7_2_3_4_LOCALIZATION_AUDIT.md 第 9 节）
// I18N-18 服务器 / 牌局主机的中文提示 → 稳定代码 → 当前语言：每一条的中文与源代码原文逐字相同；源代码里的提示全部认得；
//         简体中文原样显示；英文没有中文；认不出的英文显示通用说明；协议与服务器不变
// I18N-19 在线房间（创建 / 加入、等待页）：没有写死的中文；中文与原来逐字相同；AI 名字走 seatName（含服务器加的数字）；收藏称号
// I18N-20 快捷聊天：发出简体中文原文（与本地化之前相同），收到时按自己的语言显示同一句话
// I18N-21 设置页：没有写死的中文；中文与原来的数据逐字相同；存档导入错误按代码显示；诊断信息的中文不变
// I18N-22 删除账号：确认词按语言分别显示、验证同样严格；发给服务器的确认值不变
// I18N-23 兼容性：协议、存档格式、apc-settings 的结构不变；新词典中英文齐全
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const g = globalThis as any;
g.window ??= globalThis;
g.addEventListener ??= () => {};
g.removeEventListener ??= () => {};
const mem = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
};
g.localStorage ??= mem();
g.sessionStorage ??= mem();

import { allKeys, missingKeys, translate } from '../src/i18n';
import { zhCN } from '../src/i18n/messages/zh-CN';
import { aiDisplayName, seatName } from '../src/i18n/names';
import { AI_NAMES, PERSONALITIES, type AIPersonality } from '../src/core/ai/ai';
import { PROTOCOL_VERSION, QUICK_CHATS } from '../src/core/protocol';
import { REFILL_USED_UP, ROOM_REBUYS_USED_UP } from '../src/core/refill';
import { EXPIRY_MESSAGE } from '../server/roomLifetime';
import { SERVER_MESSAGES, httpErrorText, matchServerMessage, noticeText, serverText } from '../src/ui/common/serverText';
import { flairTitleName, quickChatText } from '../src/ui/common/gameText';
import { MILESTONES, CHRISTMAS_COLLECTION } from '../src/core/season/collection';
import { PROFANITY_NAME, PROFANITY_LEVELS } from '../src/core/character/profanity';
import { FULLSCREEN_PREF_NAME, QUALITY_NAME, ROOM_NAME } from '../src/store/settingsStore';
import { SaveError, parseSave } from '../src/save/saveFile';
import { bugReportUrl, diagnosticsText, type DiagnosticsInput } from '../src/utils/diagnostics';

const ROOT = path.join(__dirname, '..');
const read = (f: string) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const HAN = /[一-鿿]/;
const CJK = /[一-鿿　-〿！-～]/;
const zh = (k: any, p?: Record<string, string | number>) => translate('zh-CN', k, p);
const en = (k: any, p?: Record<string, string | number>) => translate('en', k, p);

const walk = (dir: string): string[] =>
  fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(`${dir}/${d.name}`) : /\.tsx?$/.test(d.name) ? [`${dir}/${d.name}`] : []));

/** 服务器、核心规则与本机牌局主机的源代码：服务器提示的原文都在这里 */
const SOURCES = [...walk('server'), ...walk('src/core'), 'src/net/localHost.ts', 'src/net/localBlackjack.ts', 'src/net/localBaccarat.ts', 'src/net/localSlot.ts'];
const SOURCE_TEXT = SOURCES.map(read).join('\n');

/** 中文模板（{n}）→ 在源代码里找原文：普通字符串里逐字出现，或模板字符串里 {n} 位置是 ${…} */
function inSource(template: string): boolean {
  if (!/\{\w+\}/.test(template)) return SOURCE_TEXT.includes(`'${template}'`) || SOURCE_TEXT.includes(`\`${template}\``);
  const esc = template.split(/\{\w+\}/).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp('`' + esc.join('\\$\\{[^}]+\\}') + '`').test(SOURCE_TEXT);
}

/** 代码行（去掉注释）；与 I18N-14 相同的规则 */
function codeLines(src: string): [number, string][] {
  const noBlock = src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  return noBlock.split('\n').map((l, i) => [i + 1, l.replace(/(^|[^:'"`\\])\/\/.*$/, '$1')]);
}
// 允许：只在简体中文用的列表分隔符与全角括号（7.2.3.2 的 D4 写法）、开发者日志 / 内部错误
const ALLOWED = [/lang === 'zh-CN' \? '、'/, /en \? ' \(Founder of APEX\)' : '（Founder of APEX）'/, /console\.(warn|error|log)\(/, /throw new Error\(/];
function cjkOffenders(file: string, src = read(file)): string[] {
  return codeLines(src)
    .filter(([, l]) => CJK.test(l) && !ALLOWED.some((re) => re.test(l)))
    .map(([n, l]) => `${file}:${n}: ${l.trim().slice(0, 120)}`);
}

/** 示例参数：{n} 用数字，{names} 用两个名字 */
const sample = (template: string) => template.replace(/\{n\}/g, '3').replace(/\{names\}/g, '小橘、Bob');

describe('I18N-18 服务器 / 牌局主机的提示（协议不变；客户端按原文换成当前语言）', () => {
  it('对照表的每一条：简体中文与源代码里的原文逐字相同', () => {
    const missing = SERVER_MESSAGES.filter(([, key]) => !inSource(zh(key))).map(([, key]) => `${key}: ${zh(key)}`);
    expect(missing).toEqual([]);
  });

  it('源代码里所有发给玩家的提示都认得（服务器 error / ack / notice、规则模块、控制器、补给常量、房间过期）', () => {
    const rooms = read('server/rooms.ts');
    const fromRooms = [
      ...[...rooms.matchAll(/(?:\berr|tx\.error|reply)\(\s*'([^']+)'/g)].map((m) => m[1]),
      ...[...rooms.matchAll(/(?:\berr|tx\.error|reply)\(\s*`([^`]+)`/g)].map((m) => m[1]),
      ...[...rooms.matchAll(/message: '([^']+)'/g)].map((m) => m[1]),
      ...[...rooms.matchAll(/\? '([^']*[一-鿿][^']*)'\s*$/gm)].map((m) => m[1]),
    ];
    const ctrl = ['src/core/game/controller.ts', 'src/core/blackjack/controller.ts', 'src/core/baccarat/controller.ts', 'src/core/slot/controller.ts'];
    const fromCtrl = ctrl.flatMap((f) => [...read(f).matchAll(/return '([^']*[一-鿿][^']*)'/g)].map((m) => m[1]));
    // 一行里的三元式：e.phase === 'spinning' ? '正在转动…' : '现在不能转动'
    const slotPhase = [...read('src/core/slot/controller.ts').matchAll(/\? '([^'\n]*[一-鿿][^'\n]*)' : '([^'\n]*[一-鿿][^'\n]*)'/g)].flatMap((m) => [m[1], m[2]]);
    const engines = ['src/core/table/engine.ts', 'src/core/blackjack/engine.ts', 'src/core/baccarat/engine.ts', 'src/core/slot/engine.ts', 'src/core/slot/evaluate.ts'];
    const fromEngines = engines.flatMap((f) => [...read(f).matchAll(/new (?:Poker|Blackjack|Baccarat|Slot)Error\(\s*(?:[^'`()]*\?\s*)?'([^']+)'(?:\s*:\s*'([^']+)')?/g)].flatMap((m) => [m[1], m[2]].filter(Boolean) as string[]));
    const rules = ['src/core/blackjack/rules.ts', 'src/core/baccarat/rules.ts'].flatMap((f) => [...read(f).matchAll(/return ['`]([^'`]*[一-鿿][^'`]*)['`]/g)].map((m) => m[1].replace(/\$\{[^}]+\}/g, '3')));
    const local = ['src/net/localHost.ts', 'src/net/localBlackjack.ts', 'src/net/localBaccarat.ts'].flatMap((f) => [...read(f).matchAll(/if \(!controller\) return '([^']+)'/g)].map((m) => m[1]));
    const all = [...new Set([...fromRooms, ...fromCtrl, ...slotPhase, ...fromEngines, ...rules, ...local, REFILL_USED_UP, ROOM_REBUYS_USED_UP, ...Object.values(EXPIRY_MESSAGE)])]
      .map((s) => s.replace(/\$\{[^}]+\}/g, '3'))
      .filter((s) => HAN.test(s));
    // 只在程序出错时才会出现、正常流程到不了玩家的内部错误（审计 G20）：认不出时英文显示通用说明
    const INTERNAL = [/^非法的阶段跳转/, /^玩家已在桌上$/, /^牌桌已满/, /^上一手牌尚未结束$/, /^至少需要 2 名有筹码的玩家$/, /^现在不能开牌$/, /^还有牌没有公开$/, /^现在不是庄家的回合$/, /^未知操作$/, /^现在不能停止下注$/, /^现在不能发牌$/, /^老虎机状态不能/, /^随机数超出范围$/, /^没有正在进行的转动$/];
    const unknown = all.filter((s) => !INTERNAL.some((re) => re.test(s)) && !matchServerMessage(s));
    expect(unknown).toEqual([]);
    // 覆盖率：玩家可能看到的提示 100% 认得
    expect(all.filter((s) => !INTERNAL.some((re) => re.test(s))).length).toBeGreaterThan(80);
  });

  it('简体中文：原样显示服务器原文（与以前完全相同）', () => {
    for (const [, key] of SERVER_MESSAGES) {
      const text = sample(zh(key));
      expect(serverText(text, 'zh-CN')).toBe(text);
    }
    expect(serverText('任何没见过的提示', 'zh-CN')).toBe('任何没见过的提示');
    expect(noticeText('shutdown', '服务器原文', 'zh-CN')).toBe('服务器原文');
  });

  it('英文：每一条都换成英文，没有中文；参数照常带上', () => {
    for (const [code, key] of SERVER_MESSAGES) {
      const out = serverText(sample(zh(key)), 'en');
      expect(out, `${code} ${key}`).toBe(en(key, { n: '3', names: '小橘, Bob' }));
      if (key !== 'server.room.notReady') expect(HAN.test(out), out).toBe(false);
    }
    expect(serverText('至少需要 2 名玩家（可以添加 AI）', 'en')).toBe('At least 2 players are needed (you can add AI players).');
    expect(serverText(REFILL_USED_UP, 'en')).toBe('You’ve used all 3 club refills for today. They reset at midnight (Malaysia time).');
    expect(serverText(ROOM_REBUYS_USED_UP, 'en')).toBe('You’ve used all 3 chip top-ups in this room.');
    expect(serverText('最低下注 50', 'en')).toBe('Minimum bet 50');
  });

  it('玩家名字原样显示（不翻译），只把列表分隔符换成英文的', () => {
    expect(serverText('还有玩家没有准备：小橘、Bob', 'en')).toBe('Some players aren’t ready yet: 小橘, Bob');
  });

  it('认不出的提示：英文不显示中文原文，改用通用说明', () => {
    for (const text of ['非法的阶段跳转：betting → dealing', '服务器以后新增的提示', '']) {
      expect(serverText(text, 'en')).toBe('Something went wrong. Please try again.');
      expect(serverText(text, 'en', 'action')).toBe('That action couldn’t be completed.');
    }
  });

  it('服务器通知按已有的 kind 选文字；房间过期的三种原因都认得', () => {
    expect(noticeText('shutdown', '随便什么', 'en')).toBe(en('server.conn.shutdown'));
    expect(noticeText('replaced', '随便什么', 'en')).toBe(en('server.conn.replaced'));
    expect(Object.values(EXPIRY_MESSAGE).map((m) => matchServerMessage(m)?.code)).toEqual(['ROOM_CLOSED', 'ROOM_CLOSED', 'ROOM_CLOSED']);
    expect(matchServerMessage('服务器正在重启，当前房间将会失效。请稍后重新创建房间。')?.code).toBe('SERVER_SHUTDOWN');
  });

  it('同一种判断只有一个代码；代码名字是英文大写', () => {
    expect(SERVER_MESSAGES.every(([c]) => /^[A-Z][A-Z_]+$/.test(c))).toBe(true);
    expect(new Set(SERVER_MESSAGES.map(([, k]) => k)).size).toBe(SERVER_MESSAGES.length);
    expect(matchServerMessage('房间不存在，请检查房间代码')?.code).toBe('ROOM_NOT_FOUND');
    expect(matchServerMessage('房间已满')?.code).toBe('ROOM_FULL');
    expect(matchServerMessage('还没轮到你')?.code).toBe('NOT_YOUR_TURN');
    expect(matchServerMessage('无效操作')?.code).toBe('INVALID_ACTION');
    expect(matchServerMessage('每个区最低 100')?.code).toBe('INVALID_BET');
  });

  it('接线：在线客户端与本机牌局的提示都经过 serverText；界面组件不自己比较服务器文字', () => {
    // 7.2.3.4-e E1：error / ack 整条交给 describeServerMessage（先用可选 code / params，再按原文）
    const net = read('src/net/netClient.ts');
    expect(net).toMatch(/describeServerMessage\(msg, getLanguage\(\), 'action'\)/);
    expect(net).toMatch(/noticeText\('shutdown', msg\.message\)/);
    expect(net).toMatch(/noticeText\('replaced', message\)/);
    expect(net).toMatch(/const n = describeServerMessage\(msg\);[\s\S]{0,80}this\.creating\?\.done\(\{ ok: false, message: n\.text \}\)/);
    expect(net).not.toMatch(/g\.toast\(msg\.message/);
    const session = read('src/net/session.ts');
    expect(session.match(/if \(err\) localError\(err\);/g)?.length).toBe(4);
    expect(session).toMatch(/describeServerMessage\(\{ message: err \}, getLanguage\(\), 'action'\)/);
    expect(session).not.toMatch(/g\.toast\(err,/);
    const ui = walk('src/ui').filter((f) => !f.endsWith('serverText.ts'));
    expect(ui.filter((f) => /matchServerMessage|SERVER_MESSAGES/.test(read(f)))).toEqual([]);
  });

  it('账号接口（HTTP）的中文错误：英文界面改用这一场景的英文说明', () => {
    expect(httpErrorText('请求格式错误', 'status.account.saveFailed', 'zh-CN')).toBe('请求格式错误');
    expect(httpErrorText('请求格式错误', 'status.account.saveFailed', 'en')).toBe(en('status.account.saveFailed'));
    const store = read('src/store/accountStore.ts');
    expect(store).not.toMatch(/toast\(e\.message/);
    expect(store.match(/httpErrorText\(e\.message/g)?.length).toBe(4);
  });

  it('服务器与核心规则没有改动文字的方式：仍然不引用翻译模块或 serverText', () => {
    const offenders = [...walk('src/core'), ...walk('server')].filter((f) => /from '[^']*(\/i18n|ui\/common\/(gameText|serverText))[^']*'/.test(read(f)));
    expect(offenders).toEqual([]);
  });
});

describe('I18N-19 在线房间', () => {
  it('创建 / 加入页与房间等待页没有写死的中文（含 3D 舞台上的名牌）', () => {
    expect([...cjkOffenders('src/ui/lobby/OnlineScreen.tsx'), ...cjkOffenders('src/ui/lobby/RoomLobby.tsx')]).toEqual([]);
    const scene = read('src/three/scenes/ShowcaseScenes.tsx');
    const lobby = scene.slice(scene.indexOf('export function LobbyScene'));
    expect(cjkOffenders('src/three/scenes/ShowcaseScenes.tsx', lobby)).toEqual([]);
    expect(lobby).toMatch(/seatName\(\{ name: m\.profile\.name, isAI: m\.isAI \}, lang\)/);
    expect([zh('online.lobby.readyTag'), zh('online.lobby.waitTag'), zh('online.lobby.offlineTag')]).toEqual(['已准备', '未准备', '离线']);
  });

  it('简体中文与原来的界面逐字相同（抽查各区）', () => {
    expect(zh('online.entry.title')).toBe('🌏 在线房间');
    expect(zh('online.entry.codeLength', { n: 6 })).toBe('房间代码是 6 位字母或数字');
    expect(zh('online.entry.seconds', { n: 30 })).toBe('30 秒');
    expect(zh('online.entry.createHint', { n: 6, example: 'ABCD12' })).toBe('创建后会生成 6 位房间代码（例如 ABCD12），把它发给朋友即可加入。人数不够时房主可以添加本地 AI。');
    expect(zh('online.conn.disconnected')).toBe('无法连接服务器，正在重试…');
    expect(zh('online.lobby.statusNotReady', { n: 2, count: 2 })).toBe('等待 2 位玩家准备');
    expect(zh('online.lobby.count', { n: '', max: 6 })).toBe(' / 6 名玩家');
    expect(zh('online.lobby.aiCount', { n: 1, count: 1 })).toBe('（1 个 AI）');
    expect(zh('online.lobby.waitingFor', { names: '小橘、阿宝' })).toBe('等待 小橘、阿宝 准备');
    expect(zh('online.lobby.leaveGuest')).toBe('离开后需要重新输入房间代码才能回来。');
    expect(zh('online.lobby.guestHint')).toBe('点击右上角「准备」，所有玩家准备后由房主开始游戏');
  });

  it('英文：复数与人数', () => {
    expect(en('online.lobby.statusNotReady', { n: 1, count: 1 })).toBe('Waiting for 1 player to get ready');
    expect(en('online.lobby.statusNotReady', { n: 3, count: 3 })).toBe('Waiting for 3 players to get ready');
    expect(en('online.lobby.count', { n: 3, max: 6 })).toBe('3 / 6 players');
  });

  it('AI 名字：成员列表用 seatName（与牌桌名牌相同）；服务器加了数字的 AI 名字也能换；玩家名字不换', () => {
    const lobby = read('src/ui/lobby/RoomLobby.tsx');
    expect(lobby).toMatch(/seatName\(\{ name: m\.profile\.name, isAI: m\.isAI \}, lang\)/);
    expect(lobby).not.toMatch(/\{m\.profile\.name\}/);
    expect(seatName({ name: '狐狸先生', isAI: true }, 'en')).toBe('Mr. Fox');
    expect(aiDisplayName('狐狸先生6', true, 'en')).toBe('Mr. Fox 6');
    // 性格名 + 数字（服务器用完名字列表时）；“聪明猫”同时也是一个 AI 名字，按 AI 名字换（Clever Cat）
    for (const p of Object.keys(PERSONALITIES) as AIPersonality[]) {
      const asAiName = Object.values(AI_NAMES).flat().includes(PERSONALITIES[p].name);
      const want = asAiName ? `${aiDisplayName(PERSONALITIES[p].name, true, 'en')} 4` : `${en(`game.personality.${p}`)} 4`;
      expect(aiDisplayName(`${PERSONALITIES[p].name}4`, true, 'en')).toBe(want);
      expect(HAN.test(aiDisplayName(`${PERSONALITIES[p].name}4`, true, 'en'))).toBe(false);
    }
    expect(aiDisplayName('狐狸先生6', false, 'en')).toBe('狐狸先生6');
    expect(aiDisplayName('狐狸先生6', true, 'zh-CN')).toBe('狐狸先生6');
    expect(aiDisplayName('Bob7', true, 'en')).toBe('Bob7');
    expect(AI_NAMES.smartCat[0]).toBe('聪明猫');
  });

  it('收藏称号：中文与收藏数据逐字相同；英文认得的换成英文，认不出的不显示中文', () => {
    const itemTitles = CHRISTMAS_COLLECTION.flatMap((i) => (i.effect.kind === 'title' ? [i.effect.title] : []));
    const titles = [...itemTitles, ...MILESTONES.map((m) => m.title)];
    expect(titles.length).toBe(10);
    for (const ti of titles) {
      expect(flairTitleName(ti, 'zh-CN')).toBe(ti);
      const out = flairTitleName(ti, 'en');
      expect(out.length).toBeGreaterThan(0);
      expect(HAN.test(out)).toBe(false);
    }
    expect(flairTitleName('没有的称号', 'en')).toBe('');
    expect(flairTitleName('Custom', 'en')).toBe('Custom');
  });

  it('房间保留时间按当前语言格式化（中文仍是 zh-CN）', () => {
    const lobby = read('src/ui/lobby/RoomLobby.tsx');
    expect(lobby).toMatch(/toLocaleTimeString\(INTL_LOCALE\[lang\], \{ hour: '2-digit', minute: '2-digit' \}\)/);
    expect(lobby).not.toMatch(/'zh-CN', \{ hour/);
  });
});

describe('I18N-20 快捷聊天跨语言', () => {
  it('发出简体中文原文（QUICK_CHATS），按钮显示自己的语言', () => {
    const chat = read('src/ui/game/ChatPanel.tsx');
    expect(chat).toMatch(/session\.chat\(QUICK_CHATS\[i\]\)/);
    expect(chat).not.toMatch(/session\.chat\(q\)/);
    expect(chat).toMatch(/quickChatText\(m\.text, lang\)/);
    // 气泡：聊天与短回复（例如本机 AI 的“哼～”按表情发送）都按自己的语言显示（Phase 7.2.4）
    expect(read('src/animation/director.ts')).toMatch(/fx\.bubble\(m\.from, quickChatText\(m\.text\), m\.kind === 'emote' \? 'emote' : 'chat'\)/);
  });

  it('收到时：中文或英文的快捷聊天都显示成自己的语言；其他文字原样', () => {
    QUICK_CHATS.forEach((q, i) => {
      const k = (['niceHand', 'thanks', 'haha', 'bluff', 'allIn', 'next'] as const)[i];
      expect(quickChatText(q, 'en')).toBe(en(`table.chat.quick.${k}`));
      expect(quickChatText(q, 'zh-CN')).toBe(q);
      expect(quickChatText(en(`table.chat.quick.${k}`), 'zh-CN')).toBe(q);
    });
    expect(quickChatText('好牌！！', 'en')).toBe('好牌！！');
    expect(quickChatText('gg', 'en')).toBe('gg');
  });
});

describe('I18N-21 设置页', () => {
  it('设置页（含牌桌的快速设置与角色语音）与“显示”部分没有写死的中文', () => {
    expect([...cjkOffenders('src/ui/settings/SettingsScreen.tsx'), ...cjkOffenders('src/ui/common/FullscreenUI.tsx'), ...cjkOffenders('src/utils/diagnostics.ts')]).toEqual([]);
  });

  it('简体中文与原来的数据逐字相同（房间主题、画质、全屏偏好、脏话强度）', () => {
    for (const r of Object.keys(ROOM_NAME) as (keyof typeof ROOM_NAME)[]) expect(zh(`prefs.room.${r}`)).toBe(ROOM_NAME[r]);
    for (const q of Object.keys(QUALITY_NAME) as (keyof typeof QUALITY_NAME)[]) expect(zh(`status.graphics.quality.${q}`)).toBe(QUALITY_NAME[q]);
    expect([zh('prefs.display.prefAuto'), zh('prefs.display.prefOn'), zh('prefs.display.prefOff')]).toEqual([FULLSCREEN_PREF_NAME.auto, FULLSCREEN_PREF_NAME.on, FULLSCREEN_PREF_NAME.off]);
    for (const p of PROFANITY_LEVELS) {
      expect(zh(`prefs.profanity.${p}`)).toBe(PROFANITY_NAME[p].zh);
      expect(zh(`prefs.profanity.${p}Hint`)).toBe(PROFANITY_NAME[p].hint);
    }
    expect(zh('prefs.sound.volume', { label: '🎵 背景音乐', pct: 80 })).toBe('🎵 背景音乐：80%');
    expect(zh('prefs.voice.rate', { rate: '1.0' })).toBe('语速：1.0 倍');
  });

  it('英文：没有中文；脏话强度只描述强度，不举脏话的例子', () => {
    const leaves = (o: unknown, p = ''): string[] => (typeof o === 'string' ? [p] : Object.entries(o as object).flatMap(([k, v]) => leaves(v, p ? `${p}.${k}` : k)));
    for (const ns of ['prefs', 'online', 'server'] as const) {
      for (const k of leaves((zhCN as any)[ns], ns)) {
        if (k === 'prefs.deleteAccount.word') continue;
        expect(HAN.test(en(k)), k).toBe(false);
      }
    }
    expect(PROFANITY_LEVELS.map((p) => en(`prefs.profanity.${p}Hint`))).toEqual([
      'No swearing at all (clean lines that mean the same thing)',
      'Light swearing',
      'Moderate swearing',
      'Strong swearing',
      'The harshest version (still only about the game, never at people)',
    ]);
  });

  it('存档导入错误：中文原文不变，另有稳定代码；界面按代码显示', () => {
    const cases: [string, string][] = [
      ['x'.repeat(3_000_000), 'tooBig'],
      ['不是 JSON', 'invalid'],
      ['{"format":"other"}', 'notOurs'],
    ];
    for (const [text, code] of cases) {
      try {
        parseSave(text);
        throw new Error('应当失败');
      } catch (e) {
        expect(e).toBeInstanceOf(SaveError);
        expect((e as SaveError).code).toBe(code);
        expect((e as SaveError).message).toBe(zh(`prefs.save.error.${code}`));
      }
    }
    expect(read('src/ui/settings/SettingsScreen.tsx')).toMatch(/t\(`prefs\.save\.error\.\$\{e\.code\}`\)/);
  });

  it('诊断信息：简体中文与原来逐字相同；英文没有中文', () => {
    const d: DiagnosticsInput = { version: 'abc1234', screen: 'settings', quality: 'high', autoQuality: true, identity: 'guest', viewport: { w: 390, h: 844, dpr: 3 }, touch: true, language: 'en-US', userAgent: 'UA', time: new Date('2026-12-09T00:00:00Z') };
    expect(diagnosticsText(d, true, 'zh-CN')).toBe(
      ['版本：abc1234', '页面：settings', '画质：high（自动）', '身份：游客', '画面：390×844 @3x · 触摸屏', '语言：en-US', '时间：2026-12-09T00:00:00.000Z', '浏览器：UA'].join('\n'),
    );
    expect(HAN.test(diagnosticsText(d, true, 'en'))).toBe(false);
    expect(HAN.test(decodeURIComponent(bugReportUrl(d, 'en')))).toBe(false);
    expect(new URL(bugReportUrl(d, 'zh-CN')).searchParams.get('title')).toBe('[问题] ');
  });

  it('英文模式下角色语音检测英文语音（Phase 7.2.4：动物有英文台词了），中文不变', () => {
    const src = read('src/ui/settings/SettingsScreen.tsx');
    expect(src).toMatch(/status === 'no-english-voice'\s*\n\s*\? t\('prefs\.voice\.noEnglish'\)/);
    expect(src).toMatch(/t\(en \? 'prefs\.voice\.okEnglish' : 'prefs\.voice\.ok', \{ n \}\)/);
    expect(src).not.toMatch(/prefs\.voice\.enNote/);
    expect(zh('prefs.voice.noChinese')).toBe('🔇 当前设备没有中文语音，只显示台词字幕');
  });
});

describe('I18N-22 删除账号', () => {
  it('确认词按语言分别显示；必须完整输入当前显示的那一个', () => {
    expect(zh('prefs.deleteAccount.word')).toBe('删除账号');
    expect(en('prefs.deleteAccount.word')).toBe('DELETE ACCOUNT');
    const screens = read('src/ui/account/AccountScreens.tsx');
    expect(screens).toMatch(/const confirmWord = tr\('prefs\.deleteAccount\.word'\);/);
    expect(screens).toMatch(/disabled=\{typed\.trim\(\) !== confirmWord \|\| busy\}/);
    expect(screens).not.toMatch(/'删除账号'/);
  });

  it('发给服务器的确认值不变，服务器的检查不变（协议不变）', () => {
    expect(read('src/account/api.ts')).toMatch(/deleteAccount: \(\) => api\('DELETE', '\/api\/player\/account', \{ confirm: '删除账号' \}\)/);
    expect(read('server/api.ts')).toMatch(/if \(body\?\.confirm !== '删除账号'\)/);
  });

  it('中文的说明与原来逐字相同', () => {
    expect(zh('prefs.deleteAccount.body', { strong: '永久删除' })).toBe('这会永久删除你的玩家档案：等级、经验、虚拟筹码、成就、解锁的动物、保存的角色、统计和设置，全部无法恢复。');
    expect(zh('prefs.deleteAccount.prompt', { word: '删除账号' })).toBe('请输入「删除账号」以确认');
  });
});

describe('I18N-23 兼容性', () => {
  it('协议兼容：error / ack 仍有中文 message，7.2.3.4-e 起只多了可选的 code / params；notice 不变；协议版本仍是 5', () => {
    const proto = read('src/core/protocol.ts');
    expect(proto).toMatch(/\| \{ t: 'error'; message: string; code\?: MsgCode; params\?: MsgParams \}/);
    expect(proto).toMatch(/\| \{ t: 'ack'; actionId: string; ok: boolean; message\?: string; code\?: MsgCode; params\?: MsgParams; duplicate\?: boolean \}/);
    expect(proto).toMatch(/\| \{ t: 'notice'; kind: 'shutdown' \| 'replaced'; message: string \}/);
    expect(proto).toMatch(/sys\?: SysRef;/);
    expect(PROTOCOL_VERSION).toBe(5);
  });

  it('新词典（server / online / prefs）中英文齐全', () => {
    expect(missingKeys('en')).toEqual([]);
    const keys = allKeys(zhCN as any);
    expect(keys.filter((k) => /^(server|online|prefs)\./.test(k)).length).toBeGreaterThan(250);
  });
});
