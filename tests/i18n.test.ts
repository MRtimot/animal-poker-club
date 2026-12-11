// Phase 7.2.3.2 本地化基础（docs/PHASE_7_2_3_IMPLEMENTATION.md）
// I18N-01 默认语言、旧设置兼容、语言偏好持久保存（D1）
// I18N-02 翻译函数：回退简体中文、缺词通知（每个键一次）、参数插值、复数、Intl 格式化
// I18N-03 字典完整性：英文没有缺键；中文的网页标题 / 描述 / 加载文字与原来的界面逐字相同
// I18N-04 首屏（index.html）：英文玩家在 React 接手前看到的文字与英文字典一致（D7）
// I18N-05 动物与 AI 名称（D2）：只换显示名称，不换 ID；玩家自己的名字永远不翻译
// I18N-06 角色台词（D3）：中文和原来完全一样；英文没有这一句时返回 null（绝不显示中文）
// I18N-07 存档与账号同步不带语言：导入存档 / 登录不会覆盖玩家选的语言
// I18N-08 界面接线（静态检查）：语言切换的位置、台词调用点、术语表（D4 / D5 / D6）
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

import { DEFAULT_LANGUAGE, LANGUAGES, allKeys, formatDateTime, formatList, formatNumber, getLanguage, interpolate, isLanguage, missingKeys, onMissingTranslation, setLanguage, t, translate, type Dictionaries } from '../src/i18n';
import { zhCN } from '../src/i18n/messages/zh-CN';
import { en } from '../src/i18n/messages/en';
import { EN_AI_NAMES, EN_SPECIES_NAME, aiDisplayName, animalName } from '../src/i18n/names';
import { PLAYER_CATCHPHRASE_ID, clearDialoguePack, dialogueForLanguage, localizeDialogue, registerDialoguePack, resetDialoguePacks } from '../src/i18n/dialogue';
import { useSettings } from '../src/store/settingsStore';
import { AI_NAMES } from '../src/core/ai/ai';
import { SPECIES, SPECIES_MAP } from '../src/core/player/profile';
import { DIALOGUE, pickLine, renderDialogue } from '../src/core/character/dialogue';
import { PROFANITY_LEVELS } from '../src/core/character/profanity';
import { BOOT_STEPS, DEGRADED_LABEL, READY_LABEL, bootLabel } from '../src/boot/boot';
import { SEASONS } from '../src/core/season/season';
import { loaderLabel } from '../src/ui/boot/useLoaderFlow';

/** 重新载入设置（模拟刷新页面 / 重新打开游戏）：apc-settings 是 null 表示第一次进入 */
async function reload(settings: string | null) {
  vi.resetModules();
  g.localStorage = mem();
  g.sessionStorage = mem();
  if (settings !== null) g.localStorage.setItem('apc-settings', settings);
  const s = await import('../src/store/settingsStore');
  const i18n = await import('../src/i18n');
  await new Promise((r) => setTimeout(r, 10));
  return { useSettings: s.useSettings, i18n };
}
const saved = () => JSON.parse(g.localStorage.getItem('apc-settings') ?? 'null')?.state;

describe('I18N-01 语言状态与持久保存（D1）', () => {
  it('第一次进入（没有任何设置）是简体中文', async () => {
    const { useSettings, i18n } = await reload(null);
    expect(DEFAULT_LANGUAGE).toBe('zh-CN');
    expect(useSettings.getState().language).toBe('zh-CN');
    expect(i18n.getLanguage()).toBe('zh-CN');
    expect(i18n.t('common.play')).toBe('开始游戏');
  });
  it('旧版本设置（没有 language 字段）：其他设置保留，语言是简体中文', async () => {
    const old = JSON.stringify({ state: { musicVolume: 0.3, profanity: 'mild', quality: 'low', autoQuality: false }, version: 2 });
    const { useSettings } = await reload(old);
    const s = useSettings.getState();
    expect(s.language).toBe('zh-CN');
    expect(s.musicVolume).toBe(0.3);
    expect(s.profanity).toBe('mild');
    expect(s.quality).toBe('low');
  });
  it('设置里的语言值损坏 / 不支持：回到简体中文，不影响其他设置', async () => {
    for (const bad of ['fr', '', 42, null, { x: 1 }, 'EN', 'zh']) {
      const { useSettings } = await reload(JSON.stringify({ state: { language: bad, musicVolume: 0.4 }, version: 2 }));
      expect(useSettings.getState().language, String(bad)).toBe('zh-CN');
      expect(useSettings.getState().musicVolume).toBe(0.4);
    }
  });
  it('选了英文：写入 apc-settings；刷新 / 重新进入后恢复英文', async () => {
    const first = await reload(null);
    first.i18n.setLanguage('en');
    expect(first.useSettings.getState().language).toBe('en');
    expect(saved().language).toBe('en');
    const raw = g.localStorage.getItem('apc-settings');
    const again = await reload(raw);
    expect(again.useSettings.getState().language).toBe('en');
    expect(again.i18n.t('common.play')).toBe('Play Now');
    // 再切回中文也一样保存
    again.i18n.setLanguage('zh-CN');
    const third = await reload(g.localStorage.getItem('apc-settings'));
    expect(third.useSettings.getState().language).toBe('zh-CN');
  });
  it('切换语言只改 language 一项：其他设置不变', async () => {
    const { useSettings, i18n } = await reload(JSON.stringify({ state: { musicVolume: 0.25, voiceRate: 1.2, profanity: 'off', tutorialDone: true }, version: 2 }));
    const before = { ...useSettings.getState() } as Record<string, unknown>;
    i18n.setLanguage('en');
    const after = useSettings.getState() as unknown as Record<string, unknown>;
    for (const k of Object.keys(before)) if (k !== 'language' && typeof before[k] !== 'function') expect(after[k], k).toEqual(before[k]);
    expect(after.language).toBe('en');
  });
  it('不支持的语言代码被忽略', async () => {
    const { useSettings, i18n } = await reload(null);
    i18n.setLanguage('fr' as never);
    expect(useSettings.getState().language).toBe('zh-CN');
    expect(isLanguage('en')).toBe(true);
    expect(isLanguage('fr')).toBe(false);
    expect(LANGUAGES).toEqual(['zh-CN', 'en']);
  });
});

describe('I18N-02 翻译函数', () => {
  beforeEach(() => useSettings.setState({ language: 'zh-CN' }));
  afterEach(() => useSettings.setState({ language: 'zh-CN' }));

  const dicts: Dictionaries = {
    'zh-CN': { common: { play: '开始游戏', version: '版本 {version}' }, extra: { only: '只有中文' } } as never,
    en: { common: { play: 'Play Now' } } as never,
  };

  it('当前语言有这个词：直接用', () => {
    expect(translate('en', 'common.play', undefined, dicts)).toBe('Play Now');
    expect(translate('zh-CN', 'common.play', undefined, dicts)).toBe('开始游戏');
  });
  it('英文缺词：回退简体中文，并通知一次（同一个键不重复通知）', () => {
    const seen: string[] = [];
    const restore = onMissingTranslation((lang, key) => seen.push(`${lang}:${key}`));
    try {
      expect(translate('en', 'extra.only', undefined, dicts)).toBe('只有中文');
      expect(translate('en', 'extra.only', undefined, dicts)).toBe('只有中文');
      expect(translate('en', 'common.version', { version: 'abc1234' }, dicts)).toBe('版本 abc1234');
      expect(seen).toEqual(['en:extra.only', 'en:common.version']);
    } finally {
      restore();
    }
  });
  it('中文本身缺词：显示键名（容易在画面上发现），不通知', () => {
    const seen: string[] = [];
    const restore = onMissingTranslation((lang, key) => seen.push(`${lang}:${key}`));
    try {
      expect(translate('zh-CN', 'nope.key', undefined, dicts)).toBe('nope.key');
      expect(translate('en', 'nope.key', undefined, dicts)).toBe('nope.key');
      expect(seen).toEqual(['en:nope.key']);
    } finally {
      restore();
    }
  });
  it('开发环境的缺词警告：console.warn，只警告一次', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const restore = onMissingTranslation(() => {}); // 清空“已通知”记录
    restore(); // 换回默认的开发警告
    try {
      translate('en', 'extra.only', undefined, dicts);
      translate('en', 'extra.only', undefined, dicts);
      if (import.meta.env?.DEV) {
        expect(warn).toHaveBeenCalledTimes(1);
        expect(String(warn.mock.calls[0][0])).toMatch(/\[i18n\] en 缺少翻译：extra\.only/);
      } else expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
      onMissingTranslation(() => {})();
    }
  });
  it('参数插值：提供的参数替换，没提供的保持原样', () => {
    expect(interpolate('版本 {version}', { version: 'af1ad64' })).toBe('版本 af1ad64');
    expect(interpolate('{a} + {b} = {c}', { a: 1, b: 2 })).toBe('1 + 2 = {c}');
    expect(interpolate('{a}{a}', { a: 'x' })).toBe('xx');
    expect(interpolate('没有参数', undefined)).toBe('没有参数');
    expect(t('common.errorDetail', { message: 'boom' })).toBe('错误信息：boom');
  });
  it('复数：英文按 count 选 one / other；没有数量用 other', () => {
    const d: Dictionaries = { 'zh-CN': { x: { hands: '{count} 局' } } as never, en: { x: { hands: { one: '{count} hand', other: '{count} hands' } } } as never };
    expect(translate('en', 'x.hands', { count: 1 }, d)).toBe('1 hand');
    expect(translate('en', 'x.hands', { count: 2 }, d)).toBe('2 hands');
    expect(translate('en', 'x.hands', { count: 0 }, d)).toBe('0 hands');
    expect(translate('en', 'x.hands', { n: 1, count: 1 }, d)).toBe('1 hand');
    expect(translate('zh-CN', 'x.hands', { count: 1 }, d)).toBe('1 局');
  });
  it('t() 跟着当前语言', () => {
    expect(t('hub.title')).toBe('扑克大厅');
    setLanguage('en');
    expect(getLanguage()).toBe('en');
    expect(t('hub.title')).toBe('Poker Lobby');
  });
  it('Intl 数字 / 日期 / 列表', () => {
    expect(formatNumber(1234567, undefined, 'en')).toBe('1,234,567');
    expect(formatNumber(1234567, undefined, 'zh-CN')).toBe('1,234,567');
    const ts = Date.UTC(2026, 11, 9, 4, 5);
    expect(formatDateTime(ts, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }, 'en')).toBe('December 9, 2026');
    expect(formatDateTime(ts, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }, 'zh-CN')).toBe('2026年12月9日');
    expect(formatList(['Fox', 'Cat', 'Frog'], 'en')).toBe('Fox, Cat, and Frog');
    expect(formatList(['狐狸', '猫', '青蛙'], 'zh-CN')).toBe('狐狸、猫和青蛙');
  });
});

describe('I18N-03 字典完整性', () => {
  it('英文字典没有缺键（missingKeys 为空）', () => {
    expect(missingKeys('en')).toEqual([]);
    expect(allKeys().length).toBeGreaterThan(80);
  });
  it('英文字典没有中文字典里不存在的多余键', () => {
    const zh = new Set(allKeys(zhCN));
    expect(allKeys(en).filter((k) => !zh.has(k))).toEqual([]);
  });
  it('英文字典里没有中文字（语言名称 / 双语标题除外）', () => {
    const bilingual = new Set(['language.title', 'language.switchLabel']);
    const offenders = allKeys(en).filter((k) => !bilingual.has(k) && /[一-鿿]/.test(translate('en', k)));
    expect(offenders).toEqual([]);
  });
  it('两种语言的参数占位符一致（{name} 不会在翻译里丢掉）', () => {
    const ph = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
    for (const k of allKeys()) expect(ph(translate('en', k)), k).toBe(ph(translate('zh-CN', k)));
  });
  it('占位符一致：逐条检查每个词条的原始写法，复数词条的 one 与 other 两种形式都检查（Phase 7.2.4 R2）', () => {
    // 上一项用 translate() 取文字，复数词条没有数量时只取到 other：one 形式从来没有被检查过。这里直接读词典里的原始值
    const ph = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
    const raw = (d: unknown, k: string) => k.split('.').reduce<unknown>((o, p) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[p] : undefined), d);
    const forms = (v: unknown): [string, string][] =>
      typeof v === 'string' ? [['', v]] : v && typeof v === 'object' && 'other' in v ? Object.entries(v as Record<string, string>) : [];
    const keys = allKeys(zhCN);
    let checked = 0;
    let pluralKeys = 0;
    let pluralForms = 0;
    for (const k of keys) {
      const z = forms(raw(zhCN, k));
      const e = forms(raw(en, k));
      expect(z.length, `中文 ${k}`).toBeGreaterThan(0);
      expect(e.length, `英文 ${k}`).toBeGreaterThan(0);
      // 中文没有单复数：每一种英文形式都必须与中文（other）的占位符完全相同
      const zh = ph((z.find(([f]) => f === 'other') ?? z[0])[1]);
      for (const [form, text] of e) expect(ph(text), `${k}${form ? `.${form}` : ''}：${text}`).toBe(zh);
      if (e.length > 1) {
        pluralKeys++;
        pluralForms += e.length;
        expect(e.map(([f]) => f).sort(), `${k} 复数形式`).toEqual(['one', 'other']);
      }
      // 渲染后不能留下 {xxx}：数量取 1 和 2（分别走 one / other），其他参数给示例值
      for (const n of [1, 2]) {
        const p: Record<string, string | number> = { n, count: n };
        for (const m of zh.split(',').filter(Boolean)) if (!(m in p)) p[m] = 'X';
        expect(translate('en', k, p), `${k} n=${n}`).not.toMatch(/\{\w+\}/);
        expect(translate('zh-CN', k, p), `${k} n=${n}`).not.toMatch(/\{\w+\}/);
      }
      checked++;
    }
    // 不允许悄悄变少（Phase 7.2.4 时：2,022 个词条，其中 32 个复数词条 = 64 种形式）；以后增加词条时这些下限仍然成立
    expect(checked).toBe(keys.length);
    expect(checked).toBeGreaterThanOrEqual(2022);
    expect(pluralKeys).toBeGreaterThanOrEqual(32);
    expect(pluralForms).toBe(pluralKeys * 2);
  });
  it('中文网页标题 / 描述与 index.html 原来的文字相同（中文分享不变）', () => {
    const html = read('index.html');
    expect(html).toContain(`<title>${zhCN.meta.title}</title>`);
    expect(html).toContain(`<meta name="description" content="${zhCN.meta.description}" />`);
  });
  it('中文加载文字与原来的启动步骤 / 节日说法逐字相同', () => {
    for (const st of BOOT_STEPS) expect(zhCN.loading.step[st.id], st.id).toBe(st.label);
    expect(zhCN.loading.step.ready).toBe(READY_LABEL);
    expect(zhCN.loading.step.degraded).toBe(DEGRADED_LABEL);
    expect(zhCN.loading.christmas).toEqual(SEASONS.christmas.bootLabels);
  });
  it('加载页状态文字：中文走原来的 bootLabel（完全相同），英文按同一个步骤取字典', () => {
    const none = { core: false, gl: false, scene: false, shaders: false, frames: false };
    const cases = [
      { done: none, degraded: false },
      { done: { ...none, core: true }, degraded: false },
      { done: { ...none, core: true, gl: true, scene: true }, degraded: false },
      { done: { core: true, gl: true, scene: true, shaders: true, frames: true }, degraded: false },
      { done: { ...none, core: true }, degraded: true },
      { done: none, degraded: true },
    ];
    const xmas = SEASONS.christmas.bootLabels;
    for (const c of cases) {
      expect(loaderLabel(c, false, null, 'zh-CN')).toBe(bootLabel(c));
      expect(loaderLabel(c, false, xmas, 'zh-CN')).toBe(bootLabel(c, xmas));
      const e = loaderLabel(c, false, null, 'en');
      const ex = loaderLabel(c, false, xmas, 'en');
      expect(e).not.toMatch(/[一-鿿]/);
      expect(ex).not.toMatch(/[一-鿿]/);
    }
    expect(loaderLabel(cases[0], true, null, 'zh-CN')).toBe('正在进入俱乐部');
    expect(loaderLabel(cases[0], true, null, 'en')).toBe('Entering the club');
    expect(loaderLabel(cases[1], false, null, 'en')).toBe('Setting up the tables');
    expect(loaderLabel(cases[1], false, xmas, 'en')).toBe('Setting up the Christmas tables');
    expect(loaderLabel(cases[4], false, xmas, 'en')).toBe('3D graphics are unavailable right now. Entering in simplified mode');
  });
});

describe('I18N-04 首屏英文（index.html，React 接手前）', () => {
  const html = read('index.html');
  it('head 脚本：apc-settings 选了英文时设置 lang 与英文标题（和字典相同）', () => {
    expect(html).toMatch(/s\.state\.language === 'en'/);
    expect(html).toContain(`document.title = '${en.meta!.title}'`);
    expect(html).toMatch(/document\.documentElement\.lang = 'en'/);
  });
  it('data-en 文字与英文字典一致', () => {
    const vals = (attr: string) => [...html.matchAll(new RegExp(`${attr}="([^"]*)"`, 'g'))].map((m) => m[1]);
    const enVals = new Set(vals('data-en'));
    expect(enVals).toEqual(new Set([en.brand!.name, en.brand!.tagline, en.loading!.step!.core, en.loading!.tester, 'NO REAL-MONEY GAMBLING']));
    expect(new Set(vals('data-en-label'))).toEqual(new Set([en.loading!.progress, en.loading!.notice]));
    expect(new Set(vals('data-en-valuetext'))).toEqual(new Set([en.loading!.step!.core]));
  });
  it('替换脚本在主程序之前、只在英文时执行；中文首屏不变', () => {
    const swap = html.indexOf("querySelectorAll('[data-en],[data-en-label],[data-en-valuetext],[data-en-hide]')");
    const main = html.indexOf('src="/src/main.tsx"');
    expect(swap).toBeGreaterThan(0);
    expect(main).toBeGreaterThan(swap);
    expect(html).toContain('<html lang="zh-CN"');
    expect(html).toContain('<h1 class="apl-title" data-en="Animal Poker Club">动物扑克俱乐部</h1>');
  });
  it('分享内容：中文句子保留在最前面，后面附英文；新增英文地区', () => {
    expect(html).toMatch(/<meta property="og:description" content="每一张牌，都有自己的故事。3D 动物扑克俱乐部：德州扑克、21 点、百家乐、老虎机，AI 对战与好友在线房间，全程虚拟筹码。Every card has a story: [^"]*Virtual chips only\." \/>/);
    expect(html).toMatch(/<meta name="twitter:description" content="每一张牌，都有自己的故事。3D 动物扑克俱乐部：德州扑克、21 点、百家乐、老虎机，免费游玩。Every card has a story: [^"]*Free to play\." \/>/);
    expect(html).toContain('<meta property="og:locale" content="zh_CN" />');
    expect(html).toContain('<meta property="og:locale:alternate" content="en_US" />');
  });
});

describe('I18N-05 动物与 AI 名称（D2）', () => {
  it('每个物种都有英文名；中文就是原来的名字', () => {
    for (const s of SPECIES) {
      expect(EN_SPECIES_NAME[s.id], s.id).toMatch(/^[A-Z][a-z]+$/);
      expect(animalName(s.id, 'zh-CN')).toBe(SPECIES_MAP[s.id].name);
      expect(animalName(s.id, 'en')).toBe(EN_SPECIES_NAME[s.id]);
    }
  });
  it('AI 英文名与 AI_NAMES 一一对应（数量相同、没有重复）', () => {
    expect(Object.keys(EN_AI_NAMES).sort()).toEqual(Object.keys(AI_NAMES).sort());
    for (const [p, names] of Object.entries(AI_NAMES)) expect(EN_AI_NAMES[p as keyof typeof EN_AI_NAMES].length, p).toBe(names.length);
    const all = Object.values(EN_AI_NAMES).flat();
    expect(new Set(all).size).toBe(all.length);
  });
  it('只翻译 AI：真人玩家同名也原样显示；中文不变；不认识的名字原样', () => {
    const [fox] = AI_NAMES.aggressiveFox;
    expect(aiDisplayName(fox, true, 'en')).toBe(EN_AI_NAMES.aggressiveFox[0]);
    expect(aiDisplayName(fox, false, 'en')).toBe(fox);
    expect(aiDisplayName(fox, true, 'zh-CN')).toBe(fox);
    expect(aiDisplayName('玩家自己取的名字', true, 'en')).toBe('玩家自己取的名字');
  });
  it('名称只用于显示：原始数据（ID 与中文名字）没有被修改', () => {
    expect(SPECIES_MAP.fox.name).not.toBe('Fox');
    expect(AI_NAMES.aggressiveFox).not.toContain('Mr. Fox');
  });
});

describe('I18N-06 角色台词（D3）', () => {
  afterEach(() => resetDialoguePacks());
  const spicy = Object.entries(DIALOGUE)
    .flatMap(([style, evs]) => Object.entries(evs).flatMap(([ev, lines]) => lines.map((l, i) => ({ id: `${style}.${ev}.${i}`, l }))))
    .find((x) => !!x.l.x)!;

  it('简体中文：和原来的 renderDialogue 完全相同（所有脏话档位）', () => {
    for (const lvl of PROFANITY_LEVELS) {
      expect(localizeDialogue({ id: spicy.id, heat: 4 }, spicy.l.text, 'zh-CN', lvl)).toBe(renderDialogue({ id: spicy.id, heat: 4 }, spicy.l.text, lvl));
    }
    expect(localizeDialogue({ id: 'cool.greet.0' }, '你好', 'zh-CN', 'off')).toBe(renderDialogue({ id: 'cool.greet.0' }, '你好', 'off'));
  });
  it('英文台词包里没有这一句：返回 null（不显示、不朗读中文）', () => {
    const line = pickLine({ id: 'x', species: 'fox', isAI: true }, 'greet', () => 0.3)!;
    clearDialoguePack('en');
    expect(localizeDialogue(line.ref, line.text, 'en', 'mild')).toBeNull();
    expect(dialogueForLanguage(line.ref, line.text, 'en')).toBeNull();
  });
  it('玩家自己写的口头禅：任何语言都原样显示', () => {
    const line = pickLine({ id: 'x', species: 'cat', isAI: false, catchphrase: '喵喵喵！' }, 'catchphrase', () => 0.3)!;
    expect(line.ref.id).toBe(PLAYER_CATCHPHRASE_ID);
    expect(localizeDialogue(line.ref, line.text, 'en', 'mild')).toBe('喵喵喵！');
    expect(dialogueForLanguage(line.ref, line.text, 'en')).toBe('喵喵喵！');
  });
  it('注册英文台词包后按同一个 ID 取英文（选哪一句仍由原来的规则决定）', () => {
    const line = pickLine({ id: 'x', species: 'fox', isAI: true }, 'greet', () => 0.3)!;
    registerDialoguePack('en', { [line.ref.id]: 'Evening, everyone.' });
    expect(localizeDialogue(line.ref, line.text, 'en', 'mild')).toBe('Evening, everyone.');
    expect(localizeDialogue(line.ref, line.text, 'zh-CN', 'mild')).toBe(renderDialogue(line.ref, line.text, 'mild'));
    clearDialoguePack('en');
    expect(localizeDialogue(line.ref, line.text, 'en', 'mild')).toBeNull();
  });
  it('创建器试听与首页 AI 介绍：中文原句不经过脏话设置（和原来一样）', () => {
    expect(dialogueForLanguage({ id: spicy.id }, spicy.l.text, 'zh-CN')).toBe(spicy.l.text);
  });
});

describe('I18N-07 存档与账号同步不带语言', () => {
  it('存档文件的设置列表不包含 language（导入存档不会覆盖语言）', () => {
    const src = read('src/save/saveFile.ts');
    const keys = src.match(/const SETTING_KEYS = \[([\s\S]*?)\] as const;/)![1];
    expect(keys).toMatch(/'profanity'/);
    expect(keys).not.toMatch(/language/);
  });
  it('账号同步的设置列表不包含 language（登录 / 同步不会覆盖语言）', () => {
    const src = read('src/store/accountStore.ts');
    const map = src.match(/const SETTINGS_MAP: \(keyof AccountSettings\)\[\] = \[([^\]]*)\]/)![1];
    expect(map).toMatch(/'quality'/);
    expect(map).not.toMatch(/language/);
  });
});

describe('I18N-08 界面接线（静态检查）', () => {
  it('语言切换：设置页（完整）+ 大厅抬头（紧凑），不在牌桌的快速设置里', () => {
    expect(read('src/ui/settings/SettingsScreen.tsx')).toMatch(/<LanguageSwitch \/>\s*\n\s*<QuickSettings/);
    expect(read('src/ui/home/HubScreen.tsx')).toMatch(/<LanguageSwitch compact \/>/);
    const qs = path.join(__dirname, '..', 'src/ui/settings');
    for (const f of fs.readdirSync(qs).filter((x) => x !== 'SettingsScreen.tsx')) expect(fs.readFileSync(path.join(qs, f), 'utf8'), f).not.toMatch(/LanguageSwitch/);
  });
  it('切换语言只调用 setLanguage（不刷新网页、不重置牌局）', () => {
    const src = read('src/ui/common/LanguageSwitch.tsx');
    expect(src).toMatch(/setLanguage\(l\)/);
    expect(src).not.toMatch(/location\.reload|resetGame|leaveTable|setScreen/);
  });
  it('所有显示角色台词的地方都经过语言选择（不会把中文台词给英文玩家）', () => {
    expect(read('src/animation/director.ts')).toMatch(/const line = localizeDialogue\(m\.dialogue, m\.text\);\n\s*if \(line === null\) continue;/);
    expect(read('src/animation/slot/useSlotDirector.ts')).toMatch(/const text = localizeDialogue\(line\.ref, line\.text\);\n\s*if \(text === null\) return;/);
    expect(read('src/ui/game/ChatPanel.tsx')).toMatch(/localizeDialogue\(m\.dialogue, m\.text, lang, profanity\)/);
    // 创建器试听经过 previewDialogue（下载完成后按当时的语言调用 dialogueForLanguage，R3-B）
    expect(read('src/ui/creator/CreatorScreen.tsx')).toMatch(/await previewDialogue\(\[sample\]\)/);
    expect(read('src/i18n/dialogue.ts')).toMatch(/texts: lines\.map\(\(l\) => dialogueForLanguage\(l\.ref, l\.text, lang\)\)/);
    const ai = read('src/ui/home/sections/AISection.tsx');
    expect(ai).toMatch(/const think = dialogueForLanguage\(lines\.think\.ref, lines\.think\.text, lang\);/);
    expect(ai).toMatch(/\{think !== null && \(/);
    expect(ai).toMatch(/\{call !== null && \(/);
    expect(ai).not.toMatch(/\{lines\.(think|call)\.text\}/); // 示范气泡不直接显示原句
    for (const f of ['src/animation/director.ts', 'src/animation/slot/useSlotDirector.ts', 'src/ui/game/ChatPanel.tsx']) expect(read(f), f).not.toMatch(/renderDialogue\(/);
  });
  it('网页语言在启动时同步一次，之后跟着设置改变', () => {
    expect(read('src/main.tsx')).toMatch(/initDocumentLanguage\(\);/);
  });
  it('D4：英文模式隐藏重复的英文装饰副标题', () => {
    expect(read('src/ui/home/hubCta.tsx')).toMatch(/\{!en && \(\n\s*<small className="cta-en" aria-hidden>/);
    expect(read('src/ui/home/HomeNav.tsx')).toMatch(/\{!en && <small>ANIMAL POKER CLUB<\/small>\}/);
  });
  it('D6 术语表：虚拟金币（钱包）与筹码（牌桌）分开，英文 coins ≠ chips', () => {
    expect(zhCN.terms).toEqual({ coins: '虚拟金币', coinsShort: '金币', chips: '筹码', virtualChips: '虚拟筹码' });
    expect(en.terms).toEqual({ coins: 'virtual coins', coinsShort: 'coins', chips: 'chips', virtualChips: 'virtual chips' });
  });
  it('翻译文字不参与逻辑判断：i18n 目录不引用牌局 / 经济 / 服务器模块', () => {
    const dir = path.join(__dirname, '..', 'src/i18n');
    const files: string[] = [];
    const walk = (d: string) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : files.push(path.join(d, e.name))));
    walk(dir);
    for (const f of files) expect(fs.readFileSync(f, 'utf8'), f).not.toMatch(/from '\.\.\/(server|net|core\/(table|poker|blackjack|baccarat|slot|economy))/);
  });
});
