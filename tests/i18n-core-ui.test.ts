// Phase 7.2.3.3 核心界面与玩法翻译（docs/PHASE_7_2_3_IMPLEMENTATION.md 第 7.2.3.3 节）
// I18N-09 简体中文词典与原来的数据逐字相同（玩法名、牌型、阶段、动作、性格、难度、档次、结果、机器、主持、快捷聊天、成就、画质、备份提醒）
// I18N-10 英文：游戏数据都有英文，英文结果里没有中文；庄家 / 主持名字只在与原数据相同时才换
// I18N-11 规则模块给出的中文下注错误 → 当前语言（规则模块与协议不变）
// I18N-12 奖励提示、时间、补给面板：简体中文与原来逐字相同；英文没有中文
// I18N-13 逻辑不依赖翻译后的文字（AccountScreens 用错误代码、ActionDock 用 currentBet）
// I18N-14 已翻译的文件里没有写死的中文（注释、开发者日志与列表分隔符除外）；核心规则与服务器不引用翻译模块
// I18N-15 核心状态提示（账号、连接、创建房间入口、全屏、声音、备份提醒、画质、虚拟游戏标识）走词典，中文不变
// I18N-16 牌桌聊天的系统消息：主机 / 服务器仍发中文原文（协议不变），显示时反查；玩家名字不翻译
// I18N-17 英文版面修正（浏览器核验时发现）：只作用于英文或只放宽到不溢出，中文的样式不变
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

const ROOT = path.join(__dirname, '..');
const read = (f: string) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const CJK = /[一-鿿　-〿！-～]/;
const noCjk = (s: string) => !/[一-鿿]/.test(s);

import { timeAgo, translate } from '../src/i18n';
import { zhCN } from '../src/i18n/messages/zh-CN';
import { dealerName, dealerTrait, EN_AI_NAMES, EN_DEALERS } from '../src/i18n/names';
import { GAME_MODES, type GameMode } from '../src/core/gameMode';
import { HAND_NAME, HandCategory } from '../src/core/poker/handEvaluator';
import type { Rank } from '../src/core/cards/card';
import { ACTION_NAME, PHASE_NAME, type ActionType, type Phase } from '../src/core/table/types';
import { AI_NAMES, DIFFICULTY_NAME, PERSONALITIES, type AIDifficulty, type AIPersonality } from '../src/core/ai/ai';
import { SPECIES, SPECIES_MAP } from '../src/core/player/profile';
import { ACHIEVEMENTS, unlockText } from '../src/progress/progression';
import { BJ_ACTION_NAME, BJ_PHASE_NAME, type BjAction, type BlackjackPhase } from '../src/core/blackjack/types';
import { RESULT_NAME, TABLE_TIERS, betError, type HandResult as BjHandResult } from '../src/core/blackjack/rules';
import { BAC_PHASE_NAME, type BaccaratPhase } from '../src/core/baccarat/types';
import { BAC_TIERS, SPOT_NAME, bacBetError, type BacSpot } from '../src/core/baccarat/rules';
import { OUTCOME_TITLE } from '../src/animation/blackjack/cineStore';
import { WINNER_TITLE } from '../src/animation/baccarat/cineStore';
import { SLOT_MACHINE_IDS, WIN_TIER_NAME, type WinTier } from '../src/core/slot/types';
import { VOLATILITY_NAME, type Volatility } from '../src/core/slot/theory';
import { MACHINES } from '../src/core/slot/machines';
import { SLOT_HOSTS } from '../src/core/slot/hosts';
import { machineLook } from '../src/animation/slot/profiles';
import { DEALERS } from '../src/core/character/dealers';
import { QUICK_CHATS } from '../src/core/protocol';
import { REFILLS_PER_DAY, ROOM_REBUYS } from '../src/core/refill';
import { QUALITY_NAME } from '../src/store/settingsStore';
import { MOMENT_TEXT } from '../src/save/backupHints';
import { refillCopy } from '../src/ui/common/refill';
import { CARD_SKINS, CHIP_SKINS, TABLE_THEMES, type CardSkinId, type ChipSkinId, type TableThemeId } from '../src/three/skins';
import { systemChatText } from '../src/ui/common/systemChat';
import { handText as demoHandText } from '../src/ui/home/demoHand';
import {
  achievementName,
  achievementToast,
  cardSkinName,
  chipSkinName,
  tableThemeName,
  actionName,
  animalToast,
  bacPhaseName,
  bacSpotName,
  betErrorText,
  bjActionName,
  bjPhaseName,
  bjResultName,
  chipsToast,
  difficultyName,
  handName,
  handNameFromText,
  handText,
  levelUpToast,
  machineBlurb,
  machineName,
  machineTagline,
  machineTheme,
  modeName,
  personalityDesc,
  personalityName,
  phaseName,
  slotHostTrait,
  tierName,
  unlockLabel,
  volatilityName,
  winTierName,
} from '../src/ui/common/gameText';

const keysOf = <K extends string>(o: Record<K, unknown>) => Object.keys(o) as K[];
const zh = (k: Parameters<typeof translate>[1], p?: Record<string, string | number>) => translate('zh-CN', k, p);
const en = (k: Parameters<typeof translate>[1], p?: Record<string, string | number>) => translate('en', k, p);

describe('I18N-09 简体中文词典与原数据逐字相同', () => {
  it('四种玩法名（GAME_MODES）', () => {
    for (const m of keysOf(GAME_MODES) as GameMode[]) {
      expect(modeName(m, 'zh-CN')).toBe(GAME_MODES[m].name);
      expect(noCjk(modeName(m, 'en')), m).toBe(true);
    }
  });
  it('牌型（HAND_NAME）、阶段（PHASE_NAME）、动作（ACTION_NAME）', () => {
    for (const c of keysOf(HAND_NAME).map(Number) as HandCategory[]) expect(handName(c, 'zh-CN')).toBe(HAND_NAME[c]);
    for (const p of keysOf(PHASE_NAME) as Phase[]) expect(phaseName(p, 'zh-CN')).toBe(PHASE_NAME[p]);
    for (const a of keysOf(ACTION_NAME) as ActionType[]) expect(actionName(a, 'zh-CN')).toBe(ACTION_NAME[a]);
    expect(zh('game.act.bet')).toBe('下注');
  });
  it('牌型 + 点数：与首页原来的 handText 相同', () => {
    const hands = [
      { category: HandCategory.TwoPair, ranks: [14, 14, 13, 13, 7] as Rank[] },
      { category: HandCategory.OnePair, ranks: [12, 12, 9, 5, 3] as Rank[] },
      { category: HandCategory.ThreeOfAKind, ranks: [7, 7, 7, 14, 2] as Rank[] },
      { category: HandCategory.Flush, ranks: [14, 11, 8, 6, 2] as Rank[] },
    ];
    for (const h of hands) expect(handText(h, 'zh-CN')).toBe(demoHandText({ ...h, name: HAND_NAME[h.category] } as any));
    expect(handText(hands[0], 'en')).toBe('Two Pair (A & K)');
  });
  it('AI 性格（名称与说明）、难度', () => {
    for (const p of keysOf(PERSONALITIES) as AIPersonality[]) {
      expect(personalityName(p, 'zh-CN')).toBe(PERSONALITIES[p].name);
      expect(personalityDesc(p, 'zh-CN')).toBe(PERSONALITIES[p].desc);
    }
    for (const d of keysOf(DIFFICULTY_NAME) as AIDifficulty[]) expect(difficultyName(d, 'zh-CN')).toBe(DIFFICULTY_NAME[d]);
  });
  it('动物解锁条件：与 progression.unlockText 相同（每个物种）', () => {
    for (const s of SPECIES) expect(unlockLabel(s.id, 'zh-CN')).toBe(unlockText(s.id));
  });
  it('成就名：每个成就都在词典里，中文与 ACHIEVEMENTS 相同', () => {
    for (const a of ACHIEVEMENTS) {
      expect(zh(`game.achievement.${a.id}` as any), a.id).toBe(a.name);
      expect(achievementName(a.id, 'zh-CN')).toBe(a.name);
    }
    expect(Object.keys(zhCN.game.achievement).sort()).toEqual(ACHIEVEMENTS.map((a) => a.id).sort());
  });
  it('21 点：牌桌档次、阶段、动作、每手结果、结果演出标题', () => {
    for (const t of TABLE_TIERS) expect(tierName(t, 'zh-CN')).toBe(t.name);
    for (const t of TABLE_TIERS) expect(zh(`house.tier.${t.id}` as any)).toBe(t.name);
    for (const p of keysOf(BJ_PHASE_NAME) as BlackjackPhase[]) expect(bjPhaseName(p, 'zh-CN')).toBe(BJ_PHASE_NAME[p]);
    for (const a of keysOf(BJ_ACTION_NAME) as BjAction[]) expect(bjActionName(a, 'zh-CN')).toBe(BJ_ACTION_NAME[a]);
    for (const r of keysOf(RESULT_NAME) as BjHandResult[]) expect(bjResultName(r, 'zh-CN')).toBe(RESULT_NAME[r]);
    for (const o of keysOf(OUTCOME_TITLE)) expect(zh(`bj.outcome.${o}` as any)).toBe(OUTCOME_TITLE[o].zh);
  });
  it('百家乐：牌桌档次、阶段、下注区、结果演出标题', () => {
    for (const t of BAC_TIERS) expect(tierName(t, 'zh-CN')).toBe(t.name);
    for (const p of keysOf(BAC_PHASE_NAME) as BaccaratPhase[]) expect(bacPhaseName(p, 'zh-CN')).toBe(BAC_PHASE_NAME[p]);
    for (const s of keysOf(SPOT_NAME) as BacSpot[]) expect(bacSpotName(s, 'zh-CN')).toBe(SPOT_NAME[s]);
    for (const w of keysOf(WINNER_TITLE)) expect(zh(`bac.outcome.${w}` as any)).toBe(WINNER_TITLE[w].zh);
  });
  it('老虎机：波动性、中奖等级、机器主题 / 介绍 / 圣诞副标题、主持性格', () => {
    for (const v of keysOf(VOLATILITY_NAME) as Volatility[]) expect(volatilityName(v, 'zh-CN')).toBe(VOLATILITY_NAME[v]);
    for (const w of keysOf(WIN_TIER_NAME) as WinTier[]) expect(winTierName(w, 'zh-CN')).toBe(WIN_TIER_NAME[w].zh);
    for (const id of SLOT_MACHINE_IDS) {
      expect(zh(`slot.machine.${id}.theme` as any)).toBe(MACHINES[id].theme);
      expect(zh(`slot.machine.${id}.blurb` as any)).toBe(machineLook(id, 'default').blurb);
      // 圣诞版的中文副标题（profiles.ts 的 CHRISTMAS_MACHINE，没有导出）：核对源文件里的原文
      expect(read('src/animation/slot/profiles.ts')).toContain(`tagline: '${zh(`slot.machine.${id}.xmas` as any)}'`);
      expect(zh(`slot.machine.${id}.hostTrait` as any)).toBe(SLOT_HOSTS[id].trait);
      expect(machineName(MACHINES[id], 'zh-CN')).toBe(MACHINES[id].name);
    }
  });
  it('快捷聊天：与 QUICK_CHATS 逐字相同、顺序相同', () => {
    expect(Object.values(zhCN.table.chat.quick)).toEqual(QUICK_CHATS);
  });
  it('外观的名字（牌桌主题 / 牌面 / 筹码）：中文与 skins.ts 相同，每一个都有英文', () => {
    for (const id of keysOf(TABLE_THEMES) as TableThemeId[]) {
      expect(tableThemeName(id, 'zh-CN')).toBe(TABLE_THEMES[id].name);
      expect(noCjk(tableThemeName(id, 'en')), id).toBe(true);
    }
    for (const id of keysOf(CARD_SKINS) as CardSkinId[]) {
      expect(cardSkinName(id, 'zh-CN')).toBe(CARD_SKINS[id].name);
      expect(noCjk(cardSkinName(id, 'en')), id).toBe(true);
    }
    for (const id of keysOf(CHIP_SKINS) as ChipSkinId[]) {
      expect(chipSkinName(id, 'zh-CN')).toBe(CHIP_SKINS[id].name);
      expect(noCjk(chipSkinName(id, 'en')), id).toBe(true);
    }
    expect(Object.keys(zhCN.game.skin.table).sort()).toEqual(Object.keys(TABLE_THEMES).sort());
    expect(Object.keys(zhCN.game.skin.card).sort()).toEqual(Object.keys(CARD_SKINS).sort());
    expect(Object.keys(zhCN.game.skin.chip).sort()).toEqual(Object.keys(CHIP_SKINS).sort());
  });
  it('画质名称（QUALITY_NAME）与备份提醒的时刻（MOMENT_TEXT）', () => {
    for (const q of keysOf(QUALITY_NAME)) expect(zh(`status.graphics.quality.${q}` as any)).toBe(QUALITY_NAME[q]);
    for (const m of keysOf(MOMENT_TEXT)) expect(zh(`status.backup.${m}` as any)).toBe(MOMENT_TEXT[m]);
  });
});

describe('I18N-10 英文游戏数据', () => {
  it('所有游戏数据的英文结果里没有中文', () => {
    const out: string[] = [];
    for (const c of keysOf(HAND_NAME).map(Number) as HandCategory[]) out.push(handName(c, 'en'), handNameFromText(HAND_NAME[c], 'en'));
    for (const p of keysOf(PHASE_NAME) as Phase[]) out.push(phaseName(p, 'en'));
    for (const a of keysOf(ACTION_NAME) as ActionType[]) out.push(actionName(a, 'en'));
    for (const p of keysOf(PERSONALITIES) as AIPersonality[]) out.push(personalityName(p, 'en'), personalityDesc(p, 'en'));
    for (const d of keysOf(DIFFICULTY_NAME) as AIDifficulty[]) out.push(difficultyName(d, 'en'));
    for (const s of SPECIES) out.push(unlockLabel(s.id, 'en'));
    for (const a of ACHIEVEMENTS) out.push(achievementName(a.id, 'en'));
    for (const t of [...TABLE_TIERS, ...BAC_TIERS]) out.push(tierName(t, 'en'));
    for (const p of keysOf(BJ_PHASE_NAME) as BlackjackPhase[]) out.push(bjPhaseName(p, 'en'));
    for (const a of keysOf(BJ_ACTION_NAME) as BjAction[]) out.push(bjActionName(a, 'en'));
    for (const r of keysOf(RESULT_NAME) as BjHandResult[]) out.push(bjResultName(r, 'en'));
    for (const p of keysOf(BAC_PHASE_NAME) as BaccaratPhase[]) out.push(bacPhaseName(p, 'en'));
    for (const s of keysOf(SPOT_NAME) as BacSpot[]) out.push(bacSpotName(s, 'en'));
    for (const v of keysOf(VOLATILITY_NAME) as Volatility[]) out.push(volatilityName(v, 'en'));
    for (const w of keysOf(WIN_TIER_NAME) as WinTier[]) out.push(winTierName(w, 'en'));
    for (const id of SLOT_MACHINE_IDS) {
      const m = MACHINES[id];
      const host = SLOT_HOSTS[id];
      out.push(
        machineName(m, 'en'),
        machineTheme(id, m.theme, 'en'),
        machineBlurb(id, machineLook(id, 'default').blurb, 'en'),
        machineTagline(id, machineLook(id, 'christmas').tagline, 'en'),
        slotHostTrait(id, host.trait, 'en'),
        dealerName(host.name, host.species, 'en'),
      );
    }
    for (const d of DEALERS) out.push(dealerName(d.name, d.species, 'en'), dealerTrait(d.trait, d.species, 'en'));
    expect(out.filter((s) => !noCjk(s))).toEqual([]);
    expect(out.every((s) => s.length > 0)).toBe(true);
  });
  it('牌型反查：不认识的文字原样返回（不会猜）', () => {
    expect(handNameFromText('不是牌型', 'en')).toBe('不是牌型');
    expect(handNameFromText(HAND_NAME[HandCategory.FullHouse], 'zh-CN')).toBe('葫芦');
  });
  it('机器名：英文来自原来就有的 MACHINES[id].en（只改大小写）', () => {
    for (const id of SLOT_MACHINE_IDS) expect(machineName(MACHINES[id], 'en').toUpperCase()).toBe(MACHINES[id].en.toUpperCase());
  });
  it('庄家：每个庄家都有英文名字与性格；中文不变；文字与原数据不同（例如玩家自己取的名字）时原样显示', () => {
    for (const d of DEALERS) {
      expect(EN_DEALERS[d.species], d.species).toBeTruthy();
      expect(dealerName(d.name, d.species, 'zh-CN')).toBe(d.name);
      expect(dealerTrait(d.trait, d.species, 'zh-CN')).toBe(d.trait);
    }
    const cat = DEALERS.find((d) => d.species === 'cat')!;
    expect(dealerName('小明', cat.species, 'en')).toBe('小明');
  });
  it('老虎机文字只在与词典的中文相同时才换（数据以后改了也不会显示错的英文）', () => {
    expect(machineBlurb('royal-lion', '别的介绍', 'en')).toBe('别的介绍');
  });
  it('快捷聊天的英文与中文一一对应（数量相同、都不是中文）', () => {
    const e = Object.keys(zhCN.table.chat.quick).map((k) => en(`table.chat.quick.${k}` as any));
    expect(e).toHaveLength(QUICK_CHATS.length);
    expect(e.every(noCjk)).toBe(true);
  });
});

describe('I18N-11 下注错误（规则模块不变，只换显示）', () => {
  const bjRules = { minBet: 10, maxBet: 200 };
  const bjMsgs = [betError('x', 1000, bjRules), betError(5, 1000, bjRules), betError(500, 1000, bjRules), betError(100, 50, bjRules)];
  const bacMsgs = [
    bacBetError(null, 1000, bjRules),
    bacBetError({ dragon: 10 }, 1000, bjRules),
    bacBetError({ player: -1 }, 1000, bjRules),
    bacBetError({ player: 5 }, 1000, bjRules),
    bacBetError({ banker: 500 }, 1000, bjRules),
    bacBetError({}, 1000, bjRules),
    bacBetError({ tie: 100 }, 50, bjRules),
  ];
  it('规则模块给出的每一种原因都能反查（简体中文原样、英文没有中文）', () => {
    const all = [...bjMsgs, ...bacMsgs];
    expect(all.every((m) => typeof m === 'string')).toBe(true);
    for (const m of all as string[]) {
      expect(betErrorText(m, 'zh-CN')).toBe(m);
      const e = betErrorText(m, 'en');
      expect(noCjk(e), `${m} → ${e}`).toBe(true);
    }
    expect(betErrorText('最低下注 10', 'en')).toBe(en('house.betError.min', { n: 10 }));
    expect(betErrorText('每个区最高 200', 'en')).toContain('200');
  });
  it('不认识的原因原样显示（例如服务器的错误）', () => {
    expect(betErrorText('服务器说不行', 'en')).toBe('服务器说不行');
  });
});

describe('I18N-12 奖励提示、时间、补给面板', () => {
  it('奖励提示：简体中文与原来的写法逐字相同', () => {
    for (const a of ACHIEVEMENTS) expect(achievementToast(a.id, 'zh-CN')).toBe(`${a.icon} 达成成就：${a.name}`);
    expect(achievementToast('no-such-id', 'zh-CN')).toBeNull();
    expect(levelUpToast(7, 'zh-CN')).toBe('🎉 升级！你现在是 7 级');
    for (const s of SPECIES) expect(animalToast(s.id, 'zh-CN')).toBe(`${s.emoji} 解锁新动物：${SPECIES_MAP[s.id].name}！`);
    expect(chipsToast(12500, 'zh-CN')).toBe('🪙 获得 12,500 虚拟筹码');
  });
  it('奖励提示：英文', () => {
    expect(achievementToast('first_win', 'en')).toBe('🏆 Achievement unlocked: First Win');
    expect(levelUpToast(7, 'en')).toBe('🎉 Level up! You’re now level 7');
    expect(animalToast('wolf', 'en')).toMatch(/^\S+ New animal unlocked: Wolf!$/);
    expect(chipsToast(12500, 'en')).toBe('🪙 You received 12,500 virtual chips');
    for (const a of ACHIEVEMENTS) expect(noCjk(achievementToast(a.id, 'en')!)).toBe(true);
    for (const s of SPECIES) expect(noCjk(animalToast(s.id, 'en'))).toBe(true);
  });
  it('游客结算（四种玩法）与登录结算都用同一组提示函数，不再写死中文', () => {
    for (const f of ['src/progress/tracker.ts', 'src/progress/blackjackTracker.ts', 'src/progress/baccaratTracker.ts', 'src/progress/slotTracker.ts', 'src/store/accountStore.ts']) {
      const src = read(f);
      expect(src, f).not.toMatch(/达成成就|解锁新动物|升级！/);
      expect(src, f).toMatch(/achievementToast\(/);
      expect(src, f).toMatch(/levelUpToast\(/);
      expect(src, f).toMatch(/animalToast\(/);
    }
    expect(read('src/store/accountStore.ts')).toMatch(/chipsToast\(event\.chipsGained\)/);
  });
  it('“多久以前”：简体中文与原来的 timeAgo 相同；英文有单复数', () => {
    const now = 1_800_000_000_000;
    expect(timeAgo(now - 30_000, 'zh-CN', now)).toBe('刚刚');
    expect(timeAgo(now - 5 * 60_000, 'zh-CN', now)).toBe('5 分钟前');
    expect(timeAgo(now - 3 * 3_600_000, 'zh-CN', now)).toBe('3 小时前');
    expect(timeAgo(now - 2 * 86_400_000, 'zh-CN', now)).toBe('2 天前');
    expect(timeAgo(now - 30_000, 'en', now)).toBe('just now');
    expect(timeAgo(now - 60_000, 'en', now)).toBe('1 minute ago');
    expect(timeAgo(now - 5 * 60_000, 'en', now)).toBe('5 minutes ago');
    expect(timeAgo(now - 3_600_000, 'en', now)).toBe('1 hour ago');
    expect(timeAgo(now - 2 * 86_400_000, 'en', now)).toBe('2 days ago');
    expect(read('src/utils/format.ts')).not.toMatch(/export function timeAgo/);
  });
  it('补给面板：简体中文与原来的 6 种情况逐字相同；能不能补充只看次数', () => {
    const cases: [Parameters<typeof refillCopy>[0], { canRefill: boolean; button: string; note: string }][] = [
      [{ economy: 'profile', refillsLeft: null }, { canRefill: true, button: '领取俱乐部补给', note: '' }],
      [{ economy: 'profile', refillsLeft: 0 }, { canRefill: false, button: '今天的补给已经用完', note: `今天的 ${REFILLS_PER_DAY} 次俱乐部补给已经用完，明天 0 点（马来西亚时间）恢复。` }],
      [{ economy: 'profile', refillsLeft: 2 }, { canRefill: true, button: '领取俱乐部补给（今天还剩 2 次）', note: `每天 ${REFILLS_PER_DAY} 次，21 点、百家乐和老虎机共用。` }],
      [{ economy: 'table', refillsLeft: null }, { canRefill: true, button: '补充筹码', note: '' }],
      [{ economy: 'table', refillsLeft: 0 }, { canRefill: false, button: '补充次数已经用完', note: `这个房间里的 ${ROOM_REBUYS} 次补充筹码已经用完，接下来只能旁观。` }],
      [{ economy: 'table', refillsLeft: 1 }, { canRefill: true, button: '补充筹码（还剩 1 次）', note: `每个房间每人最多补充 ${ROOM_REBUYS} 次。` }],
    ];
    for (const [v, want] of cases) {
      expect(refillCopy(v, 'zh-CN')).toEqual(want);
      const e = refillCopy(v, 'en');
      expect(e.canRefill).toBe(want.canRefill);
      expect(noCjk(e.button) && noCjk(e.note)).toBe(true);
    }
  });
});

describe('I18N-13 逻辑不依赖翻译后的文字', () => {
  it('保存资料失败：按错误代码回到昵称这一步，不再检查文字里有没有“昵称”', () => {
    const screens = read('src/ui/account/AccountScreens.tsx');
    expect(screens).toMatch(/e\.code === 'nickname'/);
    expect(screens).not.toMatch(/\.includes\('昵称'\)/);
    const store = read('src/store/accountStore.ts');
    expect(store).toMatch(/export type ProfileErrorCode = 'nickname' \| 'offline' \| 'failed'/);
    expect(store).toMatch(/Promise<ProfileError \| null>/);
  });
  it('下注 / 加注面板：按 currentBet 判断，不比较显示文字', () => {
    const dock = read('src/ui/game/hud/ActionDock.tsx');
    expect(dock).toMatch(/const isBet = view\.currentBet === 0;/);
    expect(dock).not.toMatch(/word === /);
    expect(dock).not.toMatch(/=== '下注'|=== '加注'/);
  });
});

/** 去掉注释（块注释、JSX 注释、行注释）后的代码行 */
function codeLines(src: string): [number, string][] {
  const noBlock = src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  return noBlock.split('\n').map((l, i) => [i + 1, l.replace(/(^|[^:'"`\\])\/\/.*$/, '$1')]);
}
/** 允许留下的中文：只有简体中文才用的列表分隔符、只在简体中文显示的台词引号、开发者日志 / 内部错误 */
const ALLOWED = [/lang === 'zh-CN' \? '、'/, /「\{seq\.decap\.lastWords\}」/, /console\.(warn|error|log)\(/, /throw new Error\(/];
function cjkOffenders(file: string, src = read(file)): string[] {
  return codeLines(src)
    .filter(([, l]) => CJK.test(l) && !ALLOWED.some((re) => re.test(l)))
    .map(([n, l]) => `${file}:${n}: ${l.trim().slice(0, 120)}`);
}

describe('I18N-14 已翻译的界面没有写死的中文', () => {
  const FILES = [
    // 首页与大厅
    'src/ui/home/HubScreen.tsx',
    'src/ui/home/hubStats.ts',
    'src/ui/home/RoomCTA.tsx',
    'src/ui/home/sections/AISection.tsx',
    'src/ui/home/sections/AnimalsSection.tsx',
    'src/ui/home/sections/FinalSection.tsx',
    'src/ui/home/sections/GameplaySection.tsx',
    'src/ui/home/sections/HeroSection.tsx',
    'src/ui/home/sections/OnlineSection.tsx',
    'src/ui/home/sections/TableSection.tsx',
    'src/ui/season/SeasonUI.tsx',
    // 德州牌桌
    'src/ui/game/GameHUD.tsx',
    'src/ui/game/ChatPanel.tsx',
    'src/ui/game/hud/ActionDock.tsx',
    'src/ui/game/hud/BoardRail.tsx',
    'src/ui/game/hud/DefeatOverlay.tsx',
    'src/ui/game/hud/GameTopBar.tsx',
    'src/ui/game/hud/HandFeed.tsx',
    'src/ui/game/hud/PlayerDock.tsx',
    'src/ui/game/hud/WinnerPresentation.tsx',
    'src/ui/game/hud/bits.tsx',
    'src/ui/game/hud/model.ts',
    'src/three/scenes/SeatHud.tsx',
    'src/animation/director.ts',
    'src/animation/defeat/useDefeatDirector.ts',
    // 21 点
    'src/ui/blackjack/BlackjackSetup.tsx',
    'src/ui/blackjack/BlackjackHUD.tsx',
    'src/ui/blackjack/BetPanel.tsx',
    'src/ui/blackjack/HandPanel.tsx',
    'src/ui/blackjack/DealerStrip.tsx',
    'src/ui/blackjack/ActionBar.tsx',
    'src/ui/blackjack/ResultOverlay.tsx',
    'src/three/blackjack/SeatPlates.tsx',
    // 百家乐
    'src/ui/baccarat/BaccaratSetup.tsx',
    'src/ui/baccarat/BaccaratHUD.tsx',
    'src/ui/baccarat/BetPanel.tsx',
    'src/ui/baccarat/Board.tsx',
    'src/ui/baccarat/ResultOverlay.tsx',
    'src/ui/baccarat/Cosmetics.tsx',
    'src/three/baccarat/SeatPlates.tsx',
    // 老虎机
    'src/ui/slot/SlotHub.tsx',
    'src/ui/slot/SlotHUD.tsx',
    'src/ui/slot/SlotSetup.tsx',
    // 共用与状态提示
    'src/ui/common/ui.tsx',
    'src/ui/common/refill.ts',
    'src/ui/common/AudioResumeHint.tsx',
    'src/ui/common/BackupHint.tsx',
    'src/ui/boot/SeasonLoaderLayer.tsx',
    'src/ui/notice/GameNotice.tsx',
    'src/ui/privacy/ConsentUI.tsx',
    'src/net/quickRoom.ts',
    'src/net/netClient.ts',
    'src/progress/tracker.ts',
    'src/progress/blackjackTracker.ts',
    'src/progress/baccaratTracker.ts',
    'src/progress/slotTracker.ts',
  ];
  it('这些文件的代码里没有中文（注释除外）', () => {
    expect(FILES.flatMap((f) => cjkOffenders(f))).toEqual([]);
  });
  it('“虚拟游戏”标识（大厅、老虎机）已翻译；首次进入的游戏说明弹窗留到下一批', () => {
    const src = read('src/ui/notice/GameNotice.tsx');
    const tag = src.slice(src.indexOf('export function VirtualTag'), src.indexOf('export function OnlineVirtualNote'));
    expect(tag.length).toBeGreaterThan(100);
    expect(cjkOffenders('src/ui/notice/GameNotice.tsx', tag)).toEqual([]);
    expect(zh('status.virtualTag.text')).toBe('仅限虚拟金币 · 不涉及真钱赌博');
    expect(zh('status.virtualTag.label')).toBe('虚拟游戏：只使用虚拟金币，不涉及真钱赌博');
  });
  it('全屏：牌桌按钮与提示已翻译（设置页的“显示”部分随设置页一起翻译）', () => {
    const src = read('src/ui/common/FullscreenUI.tsx');
    const table = src.slice(0, src.indexOf('export function DisplaySettings'));
    expect(cjkOffenders('src/ui/common/FullscreenUI.tsx', table)).toEqual([]);
    expect(table).toMatch(/t\(active \? 'status\.fullscreen\.exit' : 'status\.fullscreen\.enter'\)/);
  });
  it('检查本身有效：写死的中文会被找出来，注释里的不会', () => {
    expect(cjkOffenders('x.tsx', "// 注释\nconst a = '中文';\n/* 块注释 */ const b = 1;\n{/* 说明 */}")).toEqual(["x.tsx:2: const a = '中文';"]);
  });
  it('核心规则与服务器不引用翻译模块（显示文字只在界面层决定，协议不变）', () => {
    const walk = (dir: string): string[] =>
      fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(`${dir}/${d.name}`) : /\.tsx?$/.test(d.name) ? [`${dir}/${d.name}`] : []));
    const offenders = [...walk('src/core'), ...walk('server')].filter((f) => /from '[^']*(\/i18n|ui\/common\/gameText)[^']*'/.test(read(f)));
    expect(offenders).toEqual([]);
  });
});

describe('I18N-15 核心状态提示', () => {
  it('简体中文与原来的提示逐字相同', () => {
    expect(zh('status.net.updated')).toBe('游戏已经更新，请刷新页面以使用最新版本（当前页面的在线功能可能不正常）。');
    expect(zh('status.net.roomExpired', { code: 'AB12' })).toBe('房间 AB12 已失效：服务器刚刚重启过。在线房间只在服务器运行期间存在，请重新创建房间。');
    expect(zh('status.net.roomCreated', { code: 'AB12' })).toBe('房间已创建 · AB12，把房间代码发给朋友吧');
    expect(zh('status.cta.creatingLabel', { sub: zh('status.cta.waking') })).toBe('正在创建房间，服务器正在唤醒，通常不到 1 分钟');
    expect(zh('status.cta.failedLabel', { message: '连接失败' })).toBe('创建房间失败：连接失败。点击重试');
    expect(zh('status.graphics.autoLowered', { name: QUALITY_NAME.medium })).toBe('为保持流畅，画质已自动调整为「中」');
    expect(zh('status.audioResume')).toBe('🔊 点击继续声音');
    expect(zh('status.account.offlineCache')).toBe('服务器暂时无法同步你的资料，正在显示离线缓存。');
  });
  it('调用处走词典：账号同步、连接、创建房间、画质、全屏、声音、备份提醒', () => {
    const store = read('src/store/accountStore.ts');
    for (const k of ['offlineCache', 'migrateLater', 'expired', 'signedOut', 'deleteFailed', 'networkFailed', 'saveFailed']) expect(store).toContain(`'status.account.${k}'`);
    const net = read('src/net/netClient.ts');
    expect(net).toContain("t('status.net.updated')");
    expect(net).toContain("t('status.net.roomExpired', { code: lastRoom })");
    expect(read('src/net/quickRoom.ts')).toContain("t('status.net.roomCreated', { code: r.code })");
    const app = read('src/App.tsx');
    expect(app).toContain("t('status.graphics.reloading')");
    expect(app).toMatch(/t\('status\.graphics\.autoLowered'/);
    expect(read('src/ui/common/AudioResumeHint.tsx')).toContain("t('status.audioResume')");
    expect(read('src/ui/common/BackupHint.tsx')).toMatch(/t\(`status\.backup\.\$\{due\}`\)/);
    expect(read('src/ui/home/RoomCTA.tsx')).toMatch(/useLanguage\(\);/);
  });
  it('游戏说明与在线房间说明：简体中文与原来逐字相同（含原来的英文小字）；英文只显示英文', () => {
    expect(zh('status.notice.leadBefore') + zh('status.notice.leadBold') + zh('status.notice.leadAfter')).toBe('动物扑克俱乐部是一款虚拟娱乐游戏。');
    expect(en('status.notice.leadBefore') + en('status.notice.leadBold') + en('status.notice.leadAfter')).toBe('Animal Poker Club is a virtual entertainment game.');
    expect(zh('status.notice.body')).toBe('以上均为虚拟游戏玩法，只使用游戏内的虚拟金币与筹码。');
    expect(en('status.notice.body')).toBe('Presented as virtual game modes using virtual in-game Coins and Chips only.');
    expect([zh('status.notice.noBetting'), zh('status.notice.noCashOut'), zh('status.notice.noRewards')]).toEqual(['不提供真钱下注', '不提供提现', '不提供现实货币奖励']);
    expect([en('status.notice.noBetting'), en('status.notice.noCashOut'), en('status.notice.noRewards')]).toEqual(['No real-money betting', 'No cash-out', 'No real-world monetary rewards']);
    expect(zh('status.notice.modesLabel')).toBe('游戏模式：德州扑克、21 点、百家乐、老虎机');
    expect(zh('status.onlineNote.body')).toBe('房间里的所有金币与筹码都是虚拟的，没有任何现实货币价值；不提供真钱下注或提现。');
    expect(en('status.onlineNote.body')).toBe('All Coins and Chips are virtual and have no real-world monetary value. No real-money betting or cash-out.');
    const src = read('src/ui/notice/GameNotice.tsx');
    // 简体中文界面仍是“德州扑克 Texas Hold’em”与“仅供娱乐 · For entertainment purposes only”
    expect(src).toContain("`${modeName(m, lang)} ${MODE_EN[m]}`");
    expect(src).toContain("`${t('status.notice.foot')} · ${inEnglish('status.notice.foot')}`");
    expect(src).toMatch(/<span className="gnx-title-en">GAME NOTICE<\/span>\s*\{!en && <span className="gnx-title-zh">\{t\('status\.notice\.title'\)\}<\/span>\}/);
  });
  it('Cookie 与本机存储：简体中文与原来逐字相同；必要存储的清单不变', () => {
    expect(zh('status.consent.barBefore') + zh('status.consent.barStrong') + zh('status.consent.barAfter')).toBe('我们只使用让游戏正常运行所必需的存储（登录、断线重连、游戏存档），不使用任何分析或广告追踪。');
    const items = ['session', 'room', 'profile', 'collection', 'backup', 'account', 'choice', 'notice'].map((k) => [zh(`status.consent.item.${k}.name` as any), zh(`status.consent.item.${k}.desc` as any)]);
    expect(items).toEqual([
      ['登录会话（Cookie：apc_sid、apc_nonce）', '只在使用账号登录时设置；HttpOnly，网页脚本读不到。用于保持登录。'],
      ['在线房间（本标签页：apc-session、apc-last-room）', '刷新页面或断线后回到原来的座位。关闭标签页后自动清除。'],
      ['游戏存档（apc-profile）', '游客的等级、经验、动物、角色与成就，只保存在这台电脑上。'],
      ['节日收藏（apc-xmas-collection）', '你收集的节日装扮、展示柜与装备，只保存在这台电脑上。'],
      ['存档备份提醒（apc-backup-hints）', '记住哪些备份提醒已经出现过、你是否选择不再提醒，以及上次导出存档的时间。'],
      ['账号离线缓存（apc-account-cache、apc-account-outbox）', '登录玩家在网络断开时查看资料、恢复网络后补发修改。'],
      ['你的选择（apc-consent、apc-guest-ok）', '记住这里的设置，以及你选择以游客身份游玩。'],
      ['游戏说明（apc-game-notice）', '记住你已经看过“虚拟娱乐游戏”说明，之后不再重复显示。'],
    ]);
    // 英文的清单里同样列出每一个键名（玩家看得到存了什么）
    for (const k of ['session', 'room', 'profile', 'collection', 'backup', 'account', 'choice', 'notice']) {
      const keys = zh(`status.consent.item.${k}.name` as any).match(/apc[-_][a-z-_]+/g)!;
      for (const key of keys) expect(en(`status.consent.item.${k}.name` as any)).toContain(key);
    }
    expect(read('src/ui/privacy/ConsentUI.tsx')).toContain('new Date(consent.timestamp).toLocaleString(lang)');
  });
  it('服务器发来的错误文字：7.2.3.4a 起经 serverText 换成当前语言；7.2.3.4-e E1 起整条消息交给 describeServerMessage（先用可选 code，再按原文），显示方式按代码决定（详见 I18N-24）', () => {
    const net = read('src/net/netClient.ts');
    expect(net).toMatch(/case 'error': \{[\s\S]{0,240}const n = describeServerMessage\(msg\);\s*g\.toast\(n\.text, toastKind\(n\.severity\)\)/);
  });
});


describe('I18N-16 牌桌聊天的系统消息（主机 / 服务器发中文原文，协议不变；显示时反查）', () => {
  const bj = TABLE_TIERS[1];
  const bac = BAC_TIERS[2];
  const cat = DEALERS.find((d) => d.species === 'cat')!;
  const lion = MACHINES['royal-lion'];
  // 与 src/net/localHost.ts / localBlackjack.ts / localBaccarat.ts、server/rooms.ts 发出的原文写法相同
  const ORIGINAL: [string, string][] = [
    ['welcomeTexas', `欢迎来到动物扑克俱乐部！本局盲注 10/20，祝你好运 🍀`],
    ['welcomeBjLocal', `欢迎来到 21 点牌桌！${bj.name} ${bj.minBet}–${bj.maxBet}，庄家 ${cat.name}（练习桌：不影响账号筹码）`],
    ['welcomeBjLocal', `欢迎来到 21 点牌桌！${bj.name} ${bj.minBet}–${bj.maxBet}，庄家 ${cat.name}`],
    ['welcomeBacLocal', `欢迎来到百家乐牌桌！${bac.name} ${bac.minBet}–${bac.maxBet}，庄家 ${cat.name}。闲 1:1 · 庄 1:1 抽 5% · 和 8:1`],
    ['welcomeBj', `欢迎来到 21 点牌桌！${bj.name}，祝你好运 🍀`],
    ['welcomeBac', `欢迎来到百家乐牌桌！${bac.name}，闲 1:1 · 庄 1:1 抽 5% · 和 8:1`],
    ['welcomeSlot', `欢迎来到${lion.name}（${lion.en}）！虚拟金币，仅供娱乐`],
    ['startTexas', '游戏开始！祝大家好运 🍀'],
    ['startBj', '21 点开始！祝大家好运 🍀'],
    ['startBac', '百家乐开始！闲 1:1 · 庄 1:1 抽 5% · 和 8:1'],
    ['roomCreated', '房间 AB12 已创建，把房间代码发给朋友吧！'],
    ['backToLobby', '房主将大家带回了大厅'],
    ['modeChanged', `房主把游戏模式切换为「${GAME_MODES.baccarat.name}」`],
    ['aiJoined', `${AI_NAMES.smartCat[0]}（${PERSONALITIES.smartCat.name} · AI）加入了牌桌`],
    ['aiRemoved', `${AI_NAMES.aggressiveFox[0]} 已被移出牌桌`],
    ['kicked', '小明 已被房主移出房间'],
    ['idleRemoved', '小明 长时间离线，已移出房间'],
    ['closed', '小明 房间已关闭'],
    ['left', '小明 离开了房间'],
    ['reconnected', '小明 重新连接了'],
    ['disconnected', '小明 断线了'],
    ['newHost', '小明 成为了新房主'],
    ['joined', '小明 加入了房间'],
  ];
  it('原文的写法仍在主机 / 服务器源码里（模板没有改动）', () => {
    const local = read('src/net/localHost.ts') + read('src/net/localBlackjack.ts') + read('src/net/localBaccarat.ts');
    expect(local).toContain('欢迎来到动物扑克俱乐部！本局盲注 ${settings.smallBlind}/${settings.bigBlind}，祝你好运 🍀');
    expect(local).toContain("欢迎来到 21 点牌桌！${tier.name} ${tier.minBet}–${tier.maxBet}，庄家 ${c.dealer.profile.name}${economy === 'table' ? '（练习桌：不影响账号筹码）' : ''}");
    expect(local).toContain("欢迎来到百家乐牌桌！${tier.name} ${tier.minBet}–${tier.maxBet}，庄家 ${c.dealer.profile.name}。闲 1:1 · 庄 1:1 抽 5% · 和 8:1${economy === 'table' ? '（练习桌：不影响账号筹码）' : ''}");
    const rooms = read('server/rooms.ts');
    for (const s of [
      '欢迎来到${machineById(solo.slot.machine).name}（${machineById(solo.slot.machine).en}）！虚拟金币，仅供娱乐',
      '欢迎来到百家乐牌桌！${bacTierById(solo.baccarat.tier).name}，闲 1:1 · 庄 1:1 抽 5% · 和 8:1',
      '欢迎来到 21 点牌桌！${tierById(solo.blackjack.tier).name}，祝你好运 🍀',
      '欢迎来到动物扑克俱乐部！本局盲注 ${solo.smallBlind}/${solo.bigBlind}，祝你好运 🍀',
      // E2 起系统聊天多了第二个参数 sys（中文原文不变）
      "tx.system('游戏开始！祝大家好运 🍀', ",
      "tx.system('21 点开始！祝大家好运 🍀', ",
      "tx.system('百家乐开始！闲 1:1 · 庄 1:1 抽 5% · 和 8:1', ",
      '房间 ${code} 已创建，把房间代码发给朋友吧！',
      "tx.system('房主将大家带回了大厅', ",
      '房主把游戏模式切换为「${GAME_MODES[msg.gameMode].name}」',
      '${name}（${PERSONALITIES[personality].name} · AI）加入了牌桌',
      // E2 起离开原因是枚举，中文原文集中在 REMOVED_TEXT（逐字不变）
      "ai: '已被移出牌桌'",
      "kicked: '已被房主移出房间'",
      "idle: '长时间离线，已移出房间'",
      "closed: '房间已关闭'",
      "left: '离开了房间'",
      '${m.profile.name} 重新连接了',
      '${m.profile.name} 断线了',
      '${next.profile.name} 成为了新房主',
      '${s.profile.name} 加入了房间',
      'tx.system(`${m.profile.name} ${REMOVED_TEXT[reason]}`, ',
    ])
      expect(rooms, s).toContain(s);
  });
  it('简体中文：原样显示；词典模板与原文一致（每一种都认得出来）', () => {
    for (const [, text] of ORIGINAL) expect(systemChatText(text, 'zh-CN')).toBe(text);
    expect(zh('table.sys.welcomeTexas', { sb: 10, bb: 20 })).toBe(ORIGINAL[0][1]);
    expect(zh('table.sys.welcomeSlot', { name: `${lion.name}（${lion.en}）` })).toBe(ORIGINAL[6][1]);
    for (const [key, text] of ORIGINAL) {
      const out = systemChatText(text, 'en');
      expect(out, `${key}: ${text}`).not.toBe(text);
    }
  });
  it('英文：没有中文（玩家自己取的名字除外）', () => {
    for (const [key, text] of ORIGINAL) {
      const out = systemChatText(text, 'en').replace('小明', '');
      expect(noCjk(out), `${key} → ${out}`).toBe(true);
    }
    expect(systemChatText(ORIGINAL[0][1], 'en')).toBe('Welcome to Animal Poker Club! Blinds are 10/20. Good luck 🍀');
    expect(systemChatText(ORIGINAL[1][1], 'en')).toBe(
      `Welcome to the Blackjack table! ${en(`house.tier.${bj.id}` as any)} ${bj.minBet}–${bj.maxBet}, dealer: ${EN_DEALERS.cat.name} (Practice table: doesn’t affect your account chips)`,
    );
    expect(systemChatText(ORIGINAL[6][1], 'en')).toBe('Welcome to Royal Lion! Virtual coins, for entertainment only');
  });
  it('玩家的名字不翻译；只有确定是 AI 的消息才换 AI 的英文名', () => {
    expect(systemChatText('小明 加入了房间', 'en')).toBe('小明 joined the room');
    // 玩家也可能叫“狐狸先生”：普通消息里不换
    expect(systemChatText(`${AI_NAMES.aggressiveFox[0]} 加入了房间`, 'en')).toBe(`${AI_NAMES.aggressiveFox[0]} joined the room`);
    expect(systemChatText(`${AI_NAMES.aggressiveFox[0]} 已被移出牌桌`, 'en')).toBe(`${EN_AI_NAMES.aggressiveFox[0]} was removed from the table`);
    expect(systemChatText(ORIGINAL[13][1], 'en')).toBe(`${EN_AI_NAMES.smartCat[0]} (Smart Cat · AI) joined the table`);
  });
  it('不认识的消息原样显示；练习桌说明不会接到别的消息上', () => {
    expect(systemChatText('服务器维护通知', 'en')).toBe('服务器维护通知');
    expect(systemChatText('游戏开始！祝大家好运 🍀（练习桌：不影响账号筹码）', 'en')).toBe('游戏开始！祝大家好运 🍀（练习桌：不影响账号筹码）');
  });
  it('聊天面板的系统消息经过 systemChatText', () => {
    // 7.2.3.4-e E1：同时传入可选的 sys（代码 + 参数），认不出时仍按原文反查
    expect(read('src/ui/game/ChatPanel.tsx')).toMatch(/\{systemChatText\(m\.text, lang, m\.sys\)\}/);
  });
});

describe('I18N-17 英文版面修正（手机）', () => {
  const styles = read('src/styles.css');
  const mobileEn = (() => {
    const i = styles.indexOf("html[lang='en'] .hero-title");
    const start = styles.lastIndexOf('@media (max-width: 760px)', i);
    return styles.slice(start, styles.indexOf('\n}\n', i) + 3);
  })();
  it('首页 / 结尾大标题只在英文、手机宽度下缩小', () => {
    expect(mobileEn).toMatch(/html\[lang='en'\] \.hero-title \{[^}]*font-size: calc\(\(100vw - 48px\) \/ 10\.6\)/);
    expect(mobileEn).toMatch(/html\[lang='en'\] \.final-title \{[^}]*font-size: calc\(\(100vw - 56px\) \/ 11\.6\)/);
  });
  it('“虚拟游戏”说明在英文手机上可以换行（不把 21 点 / 百家乐下注页的 Rules 挤出屏幕）；中文仍不换行', () => {
    expect(mobileEn).toMatch(/html\[lang='en'\] \.mode-virtual span \{\s*white-space: normal;/);
    expect(read('src/ui/notice/notice.css')).toMatch(/\.mode-virtual span \{\s*white-space: nowrap;/);
  });
  it('百家乐手机牌条：英文的 Player / Banker 叠在点数上方（不把另一边挤出屏幕），中文仍是“闲 / 庄”在左右两端', () => {
    const bac = read('src/ui/baccarat/baccarat.css');
    const i = bac.indexOf("html[lang='en'] .bac-hand {");
    expect(i).toBeGreaterThan(0);
    const block = bac.slice(bac.lastIndexOf('@media (max-width: 760px)', i), bac.indexOf('\n}\n', i));
    expect(block).toMatch(/grid-template-areas: 'cards label' 'cards score';/);
    expect(block).toMatch(/\.bac-hand\.banker \{[^}]*grid-template-areas: 'label cards' 'score cards';/);
    // 这一段里每条规则都只作用于英文
    const selectors = [...block.matchAll(/([^{}]+)\{/g)].map((m) => m[1].trim()).filter((x) => !x.startsWith('@'));
    expect(selectors.length).toBe(6);
    for (const sel of selectors) expect(sel).toMatch(/^html\[lang='en'\] /);
    expect(bac).toMatch(/\.bac-hand\.banker \{\s*flex-direction: row-reverse;/);
  });
  it('手机加载页的英文标题缩小字号与字距（保持一行、不贴边），中文标题的样式不变', () => {
    const html = read('index.html');
    expect(html).toMatch(/\.apm-title \{\s*margin: 10px 0 0;\s*font-size: clamp\(30px, 9\.4vw, 46px\);[^}]*letter-spacing: 0\.1em;/);
    expect(html).toMatch(/html\[lang='en'\] \.apm-title \{ font-size: clamp\(24px, 8\.4vw, 40px\); letter-spacing: 0\.04em; text-indent: 0\.04em; \}/);
    // 横屏手机：英文仍按高度缩放（写在横屏规则里，排在通用规则之后）
    const land = html.slice(html.indexOf('@media (orientation: landscape) and (max-height: 540px)'));
    expect(land).toMatch(/html\[lang='en'\] \.apm-title \{ font-size: clamp\(22px, 6\.6vh, 30px\); \}/);
    expect(html.indexOf("html[lang='en'] .apm-title { font-size: clamp(24px")).toBeLessThan(html.indexOf('@media (orientation: landscape) and (max-height: 540px)'));
  });
  it('老虎机大厅在手机上不会被顶栏文字撑得比屏幕宽', () => {
    const slot = read('src/ui/slot/slot.css');
    const m = slot.slice(slot.indexOf('/* ───────── 手机竖屏 ───────── */'));
    expect(m).toMatch(/\.slot-hub \{[^}]*grid-template-columns: minmax\(0, 1fr\);/);
  });
});
