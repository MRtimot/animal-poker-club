// Phase 7.1 第一批（产品路线图 docs/PRODUCT_ROADMAP.md）：只改前端显示与流程，不碰经济、规则、随机数与派彩。
// PB1-01 备份提醒：达到的时刻（升到 2 级、稀有以上藏品、圣诞收藏 25%）各提醒一次；关闭 / 导出后不再提醒；“不再提醒”全部关闭
// PB1-02 持久存储：每次打开页面最多申请一次；已经是持久存储时不再申请；浏览器不支持时什么都不做
// PB1-03 统计覆盖四种玩法：“已玩 N 局”是四种玩法的合计（以前只算德州：德州 1 手 + 21 点 1 局显示“已玩 1 局”）；
//        大厅统计跟着选中的玩法
// PB1-04 记住上次的玩法：保存在偏好设置里（校验非法值）；大厅换玩法时写入
// PB1-05 离开单人牌桌回到大厅，并停在刚才的玩法（以前回首页）；多人在线房间仍回首页
// PB1-06 反馈与版本号：诊断信息不含昵称 / 存档 / 令牌；GitHub 链接不带浏览器标识；版本号来自 index.html 的 meta
// PB1-07 构建版本：优先 Vercel 的提交编号，格式不对时回落；写进 index.html 而不是主程序
// PB1-08 21 点 / 百家乐：用鼠标点过筹码后按 Enter 不会再加一次筹码（以前 25 变 50）
// PB1-09 界面小修：老虎机大厅手机上不折行；牌桌上的收藏提示卡不挡顶部按钮与庄家条
// PB1-10 文案：首页、昵称卡、网页描述与分享文案提到四种玩法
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
g.localStorage = mem();
g.sessionStorage = mem();

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

import { HINTS_KEY, dismissHints, dueMoment, noteExported, reachedMoments, readHints, requestPersistence, resetPersistenceForTest } from '../src/save/backupHints';
import { EMPTY_STATS, normalizeStats, playTotals, xpForLevel } from '../src/progress/progression';
import { modeTiles } from '../src/ui/home/hubStats';
import { translate } from '../src/i18n';
import { GAME_MODES } from '../src/core/gameMode';
import { useSettings } from '../src/store/settingsStore';
import { useGame } from '../src/store/gameStore';
import { session } from '../src/net/session';
import { appVersion, bugReportUrl, diagnosticsText, feedbackUrl, type DiagnosticsInput } from '../src/utils/diagnostics';
import { buildVersion } from '../vite.config';
import { CHRISTMAS_COLLECTION } from '../src/core/season/collection';

const TOTAL = CHRISTMAS_COLLECTION.length;
const commons = CHRISTMAS_COLLECTION.filter((i) => i.rarity === 'COMMON' || i.rarity === 'UNCOMMON').map((i) => i.id);

beforeEach(() => {
  g.localStorage.clear();
});

describe('PB1-01 存档备份提醒', () => {
  it('新玩家（1 级、没有收藏）：没有要提醒的', () => {
    expect(reachedMoments(0, [], TOTAL)).toEqual([]);
    expect(dueMoment([], readHints())).toBeNull();
  });

  it('升到 2 级、收集到稀有藏品、圣诞收藏达到 25%：分别达到', () => {
    expect(reachedMoments(xpForLevel(2), [], TOTAL)).toEqual(['level2']);
    expect(reachedMoments(xpForLevel(2) - 1, [], TOTAL)).toEqual([]);
    expect(reachedMoments(0, ['xmas-animal-fox'], TOTAL)).toEqual(['rare']);
    expect(reachedMoments(0, ['xmas-animal-cat'], TOTAL)).toEqual([]); // 少见不算
    const quarter = commons.slice(0, Math.ceil(TOTAL / 4));
    expect(quarter.length).toBe(Math.ceil(TOTAL / 4));
    expect(reachedMoments(0, quarter, TOTAL)).toEqual(['collection25']);
    expect(reachedMoments(0, quarter.slice(1), TOTAL)).toEqual([]);
    // 不认识的物品不算进比例
    expect(reachedMoments(0, [...quarter.slice(1), 'unknown-item'], TOTAL)).toEqual([]);
  });

  it('每种时刻只提醒一次；同时达到几个时关一次就都算提醒过', () => {
    const reached = reachedMoments(xpForLevel(3), ['xmas-animal-fox'], TOTAL);
    expect(reached).toEqual(['level2', 'rare']);
    expect(dueMoment(reached, readHints())).toBe('level2');
    dismissHints(reached);
    expect(dueMoment(reached, readHints())).toBeNull();
    // 之后达到新的时刻：再提醒一次
    const later = [...reached, 'collection25' as const];
    expect(dueMoment(later, readHints())).toBe('collection25');
  });

  it('导出存档之后：已经达到的时刻不再提醒，并记下导出时间', () => {
    noteExported(['level2']);
    const r = readHints();
    expect(r.shown).toEqual(['level2']);
    expect(r.exportedAt).toBeGreaterThan(0);
    expect(dueMoment(['level2'], r)).toBeNull();
  });

  it('“不再提醒”：以后的时刻也不提醒', () => {
    dismissHints(['level2'], true);
    expect(dueMoment(['level2', 'rare', 'collection25'], readHints())).toBeNull();
  });

  it('提醒记录损坏 / 被手动修改：当作没有提醒过，不抛错', () => {
    for (const raw of ['{oops', 'null', '[]', '{"shown":"x","off":"yes"}', '{"shown":["level2","hack"],"exportedAt":"1"}']) {
      g.localStorage.setItem(HINTS_KEY, raw);
      const r = readHints();
      expect(r.off).toBe(false);
      expect(r.shown.every((m) => ['level2', 'rare', 'collection25'].includes(m))).toBe(true);
      expect(r.exportedAt).toBe(0);
    }
  });

  it('提醒只在首页 / 大厅出现，而且只对游客（源码约束）', () => {
    const src = read('src/ui/common/BackupHint.tsx');
    expect(src).toMatch(/HINT_SCREENS = new Set\(\['home', 'quick'\]\)/);
    expect(src).toMatch(/if \(!guest \|\| isAccountMode\(\)/);
    expect(read('src/App.tsx')).toMatch(/<BackupHintLayer \/>/);
    // 导出存档（设置页 / 提醒卡）都会记下导出
    expect(read('src/save/saveFile.ts')).toMatch(/noteExported\(reachedMoments\(/);
  });
});

describe('PB1-02 申请持久存储', () => {
  const realNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  afterEach(() => {
    if (realNavigator) Object.defineProperty(globalThis, 'navigator', realNavigator);
    resetPersistenceForTest();
  });
  const stub = (storage: unknown) => Object.defineProperty(globalThis, 'navigator', { value: { storage }, configurable: true });

  it('还不是持久存储：申请一次；同一次打开页面不再重复申请', async () => {
    const persist = vi.fn(async () => true);
    const persisted = vi.fn(async () => false);
    stub({ persist, persisted });
    expect(await requestPersistence()).toBe(true);
    expect(await requestPersistence()).toBeNull();
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it('已经是持久存储：不再申请', async () => {
    const persist = vi.fn(async () => true);
    stub({ persist, persisted: async () => true });
    expect(await requestPersistence()).toBe(true);
    expect(persist).not.toHaveBeenCalled();
  });

  it('浏览器不支持 / 申请出错：什么都不做，不抛错', async () => {
    stub(undefined);
    expect(await requestPersistence()).toBeNull();
    resetPersistenceForTest();
    stub({ persist: async () => Promise.reject(new Error('denied')) });
    expect(await requestPersistence()).toBeNull();
  });

  it('只在游客已经有进度时申请（源码约束：个别浏览器会询问玩家）', () => {
    expect(read('src/ui/common/BackupHint.tsx')).toMatch(/if \(guest && !isAccountMode\(\) && \(xp > 0 \|\| played > 0\)\) void requestPersistence\(\)/);
  });
});

describe('PB1-03 统计覆盖四种玩法', () => {
  const stats = normalizeStats({
    ...EMPTY_STATS,
    handsPlayed: 1,
    handsWon: 0,
    blackjack: { rounds: 1, wins: 1, losses: 0, blackjacks: 1, bestWinStreak: 1 },
    baccarat: { rounds: 4, wins: 2, losses: 2, tieBetWins: 1, bestWinStreak: 2 },
    slot: { spins: 10, wins: 3, losses: 7, totalBet: 100, totalPayout: 50, biggestWin: 1250, bigWins: 1, megaWins: 0 },
  });

  it('“已玩 N 局”：德州 1 手 + 21 点 1 局 = 2（以前只算德州，显示 1）', () => {
    const only = normalizeStats({ ...EMPTY_STATS, handsPlayed: 1, blackjack: { rounds: 1, wins: 1 } });
    expect(playTotals(only).played).toBe(2);
    expect(playTotals(only).won).toBe(1);
    const t = playTotals(stats);
    expect([t.texas.played, t.blackjack.played, t.baccarat.played, t.slot.played, t.played]).toEqual([1, 1, 4, 10, 16]);
    expect(t.won).toBe(0 + 1 + 2 + 3);
    // Phase 7.2.3.3：文字移到字典，简体中文与原来逐字相同
    expect(read('src/ui/account/AccountScreens.tsx')).toMatch(/tr\('home\.account\.played', \{ played: totals\.played, won: totals\.won \}\)/);
    expect(translate('zh-CN', 'home.account.played', { played: 16, won: 6 })).toBe('已玩 16 局 · 赢 6 局');
  });

  it('大厅统计跟着选中的玩法；数值来自存档，不改变任何统计', () => {
    const before = JSON.stringify(stats);
    // 标签是翻译键（Phase 7.2.3.3）；这里按简体中文核对，与原来的标签逐字相同
    const tile = (m: Parameters<typeof modeTiles>[0]) => Object.fromEntries(modeTiles(m, stats, 7).map(([k, v]) => [translate('zh-CN', k), v]));
    expect(tile('texas-holdem')).toMatchObject({ 完成局数: 1, 获胜局数: 0, 胜率: '0%', 成就: 7 });
    expect(tile('blackjack-21')).toMatchObject({ 完成局数: 1, 赢: 1, 黑杰克: 1, 最高连胜: 1, 成就: 7 });
    expect(tile('baccarat')).toMatchObject({ 完成局数: 4, 净赢局数: 2, 押中和: 1, 最高连胜: 2 });
    expect(tile('slot-machine')).toMatchObject({ 转动次数: 10, 中奖次数: 3, '10 倍以上大奖': 1, 最大单转: '1,250' });
    for (const m of ['texas-holdem', 'blackjack-21', 'baccarat', 'slot-machine'] as const) expect(modeTiles(m, stats, 0)).toHaveLength(6);
    expect(JSON.stringify(stats)).toBe(before);
  });
});

describe('PB1-04 记住上次的玩法', () => {
  it('大厅换玩法 → 写进偏好设置', () => {
    useGame.getState().set({ hubMode: 'texas-holdem' });
    useGame.getState().set({ hubMode: 'baccarat' });
    expect(useSettings.getState().lastMode).toBe('baccarat');
    // 写进了偏好设置的持久存储（测试里模块先于假 localStorage 加载，所以通过持久化接口读取）
    const saved = (useSettings as any).persist.getOptions().storage.getItem('apc-settings');
    expect(saved?.state?.lastMode).toBe('baccarat');
  });

  it('读取时校验：非法值回落到默认（德州）', async () => {
    const { useSettings: fresh } = await import('../src/store/settingsStore');
    const merge = (fresh as any).persist.getOptions().merge;
    const cur = fresh.getState();
    expect(merge({ lastMode: 'slot-machine' }, cur).lastMode).toBe('slot-machine');
    expect(merge({ lastMode: 'roulette' }, { ...cur, lastMode: 'texas-holdem' }).lastMode).toBe('texas-holdem');
    expect(merge({ lastMode: 42 }, { ...cur, lastMode: 'texas-holdem' }).lastMode).toBe('texas-holdem');
  });

  it('首页主按钮：老玩家显示“继续 · 玩法”，老虎机直接进老虎机大厅（源码约束）', () => {
    const home = read('src/ui/home/HomeScreen.tsx');
    expect(home).toMatch(/const resume = created && hasPlayed \? lastMode : null;/);
    expect(home).toMatch(/resume === 'slot-machine' \? 'slots' : 'quick'/);
    expect(read('src/ui/home/sections/HeroSection.tsx')).toMatch(/a\.resume \? t\('home\.hero\.resume', \{ mode: modeName\(a\.resume, lang\) \}\) : t\('common\.play'\)/);
    for (const m of Object.values(GAME_MODES)) expect(translate('zh-CN', 'home.hero.resume', { mode: translate('zh-CN', `game.mode.${m.id}`) })).toBe(`继续 · ${m.name}`);
    expect(translate('zh-CN', 'common.play')).toBe('开始游戏');
  });
});

describe('PB1-05 离开单人牌桌回到大厅', () => {
  afterEach(() => useGame.getState().set({ mode: null, view: null, bj: null, bac: null, slot: null, room: null, screen: 'home' }));

  it('离开 21 点 / 百家乐 / 德州回大厅：大厅停在刚才的玩法', () => {
    for (const [key, mode] of [['bj', 'blackjack-21'], ['bac', 'baccarat'], ['view', 'texas-holdem']] as const) {
      useGame.getState().set({ hubMode: 'slot-machine', mode: 'local', screen: 'game', [key]: { fake: true } as any });
      expect(session.exitTarget()).toBe('quick');
      session.leave(session.exitTarget());
      const s = useGame.getState();
      expect([s.screen, s.hubMode, s.bj, s.bac, s.view, s.mode]).toEqual(['quick', mode, null, null, null, null]);
    }
  });

  it('多人在线房间：仍然回首页（与以前一样）；登录玩家的服务器单人局：回大厅', () => {
    useGame.getState().set({ mode: 'online', room: { solo: false } as any });
    expect(session.exitTarget()).toBe('home');
    useGame.getState().set({ mode: 'online', room: { solo: true } as any });
    expect(session.exitTarget()).toBe('quick');
  });

  it('回首页时不改大厅选中的玩法', () => {
    useGame.getState().set({ hubMode: 'baccarat', mode: 'local', bj: { fake: true } as any, screen: 'game' });
    session.leave('home');
    expect(useGame.getState().hubMode).toBe('baccarat');
  });

  it('界面上的入口：21 点 / 百家乐结果条是“返回大厅”；离开确认与失败演出走单人回大厅（源码约束）', () => {
    for (const f of ['src/ui/blackjack/BlackjackHUD.tsx', 'src/ui/baccarat/BaccaratHUD.tsx']) {
      const src = read(f);
      // 文字来自词典（Phase 7.2.3.3）：简体中文仍是“返回大厅”
      expect(src).toMatch(/session\.leave\('quick'\)\)\}>\s*\{tr\('house\.backToHub'\)\}/);
      expect(src).not.toMatch(/返回首页|common\.home|slot\.backHome/);
      expect(src).toMatch(/<Btn kind="red" onClick=\{\(\) => session\.leave\(session\.exitTarget\(\)\)\}>/);
    }
    expect(translate('zh-CN', 'house.backToHub')).toBe('返回大厅');
    expect(read('src/ui/game/GameHUD.tsx')).toMatch(/onClick=\{\(\) => session\.leave\(session\.exitTarget\(\)\)\}/);
    expect(read('src/ui/game/hud/DefeatOverlay.tsx')).toMatch(/session\.leave\(mode === 'online' \? 'online' : slot \? 'slots' : 'quick'\)/);
    expect(read('src/ui/useBrowserBack.ts')).toMatch(/session\.leave\(g\.screen === 'game' \? session\.exitTarget\(\) : 'home'\)/);
  });
});

describe('PB1-06 反馈与版本号', () => {
  const d: DiagnosticsInput = {
    version: 'abc1234',
    screen: 'settings',
    quality: 'high',
    autoQuality: true,
    identity: 'guest',
    viewport: { w: 390, h: 844, dpr: 3 },
    touch: true,
    language: 'zh-CN',
    userAgent: 'Mozilla/5.0 (iPhone) TestUA',
    time: new Date('2026-12-07T00:00:00Z'),
  };

  it('诊断信息：版本、页面、画质、画面；“复制”带浏览器标识，GitHub 链接不带', () => {
    const text = diagnosticsText(d);
    expect(text).toContain('版本：abc1234');
    expect(text).toContain('画面：390×844 @3x · 触摸屏');
    expect(text).toContain('浏览器：Mozilla/5.0 (iPhone) TestUA');
    const url = new URL(bugReportUrl(d));
    expect(url.origin + url.pathname).toBe('https://github.com/MRtimot/animal-poker-club/issues/new');
    expect(url.searchParams.get('template')).toBe('bug_report.md');
    const body = url.searchParams.get('body')!;
    expect(body).toContain('版本：abc1234');
    expect(body).not.toContain('TestUA');
    expect(body).toContain('请不要填写密码、登录令牌、邮箱等私人资料');
    expect(new URL(feedbackUrl()).searchParams.get('template')).toBe('player_feedback.md');
  });

  it('诊断信息不读取昵称、存档、账号或令牌（源码约束）', () => {
    const src = read('src/utils/diagnostics.ts') + read('src/ui/settings/SettingsScreen.tsx').match(/function collectDiagnostics[\s\S]*?\n}\n/)![0];
    expect(src).not.toMatch(/useProfile|\.name\b|nickname|token|cookie|localStorage|apc-profile|email/i);
  });

  it('版本号：读 index.html 的 meta；没有或格式不对时是 dev', () => {
    const doc = (content: string | null) => ({ querySelector: () => (content === null ? null : { content }) }) as any;
    expect(appVersion(doc('1a2b3c4'))).toBe('1a2b3c4');
    expect(appVersion(doc(null))).toBe('dev');
    expect(appVersion(doc('<script>'))).toBe('dev');
    expect(appVersion(undefined)).toBe('dev');
    // 文字移到了字典（Phase 7.2.3.2）：中文仍是“版本 xxx”
    expect(read('src/ui/settings/SettingsScreen.tsx')).toMatch(/t\('common\.version', \{ version: appVersion\(\) \}\)/);
    expect(read('src/i18n/messages/zh-CN.ts')).toMatch(/version: '版本 \{version\}'/);
  });
});

describe('PB1-07 构建版本', () => {
  it('优先使用 Vercel 的提交编号（取前 7 位）；格式不对时不采用', () => {
    expect(buildVersion({ VERCEL_GIT_COMMIT_SHA: '0123456789abcdef0123456789abcdef01234567' } as any)).toBe('0123456');
    const fallback = buildVersion({ VERCEL_GIT_COMMIT_SHA: 'not a sha' } as any);
    expect(fallback).toMatch(/^([0-9a-f]{7}|dev)$/);
  });

  it('只写进 index.html（meta），不写进主程序：只改文档的提交不会改变主程序的文件名', () => {
    const cfg = read('vite.config.ts');
    expect(cfg).toMatch(/transformIndexHtml: \(\) => \[\{ tag: 'meta', attrs: \{ name: 'apc-build'/);
    expect(cfg).not.toMatch(/define:/);
  });
});

describe('PB1-08 21 点 / 百家乐：点过筹码后按 Enter', () => {
  it('调整下注的按钮用鼠标点击时不拿走焦点（Enter 交给“确认下注”，键盘 Tab 操作不变）', async () => {
    const { noMouseFocus } = await import('../src/ui/blackjack/hotkeys');
    const e = { preventDefault: vi.fn() };
    noMouseFocus.onMouseDown(e);
    expect(e.preventDefault).toHaveBeenCalledTimes(1);
    const bj = read('src/ui/blackjack/BetPanel.tsx');
    expect(bj.match(/\{\.\.\.noMouseFocus\}/g)).toHaveLength(5); // −、+、筹码、清空、最大
    expect(bj).toMatch(/<button key=\{c\} type="button" \{\.\.\.noMouseFocus\} className="bj-chip"/);
    const bac = read('src/ui/baccarat/BetPanel.tsx');
    expect(bac.match(/\{\.\.\.noMouseFocus\}/g)).toHaveLength(4); // 选区、筹码、清空、重复
    // “确认下注”本身没有加：用 Tab 移到它上面按 Enter 仍然确认
    expect(bj).not.toMatch(/noMouseFocus\} className="bj-btn primary"/);
  });
});

describe('PB1-09 界面小修', () => {
  it('老虎机大厅：返回按钮与“虚拟金币”不折行，标题可以缩短', () => {
    const css = read('src/ui/slot/slot.css');
    expect(css).toMatch(/\.slot-hub-top > \.slot-btn,\n\.slot-hub-wallet \{\n  flex-shrink: 0;\n  white-space: nowrap;/);
    expect(css).toMatch(/\.slot-hub-title \{[^}]*min-width: 0;/);
  });

  // Phase 7.2.2 起改为底部操作区上方（右上角会盖住百家乐的比分条与 21 点的庄家点数，见 docs/PHASE_7_2_UI_UX_AUDIT.md G1）
  it('牌桌上的收藏提示卡：不放在顶部（不盖住顶部按钮、庄家条与比分条），放在底部操作区上方', () => {
    const css = read('src/styles.css');
    const rule = css.match(/\.xc-reveal\.in-game \{[^}]*\}/)![0];
    expect(rule).toMatch(/top: auto/);
    expect(rule).toMatch(/bottom: calc\(var\(--hud-bottom/);
    expect(read('src/ui/collection/CollectionReveal.tsx')).toMatch(/\$\{inGame \? ' in-game' : ''\}/);
  });
});

describe('PB1-10 文案提到四种玩法', () => {
  it('网页描述与分享文案、昵称卡、首页副标题', () => {
    const html = read('index.html');
    for (const name of ['description', 'og:description', 'twitter:description']) {
      const m = html.match(new RegExp(`(?:name|property)="${name}" content="([^"]+)"`));
      expect(m, name).not.toBeNull();
      for (const mode of ['德州扑克', '21 点', '百家乐', '老虎机']) expect(m![1], `${name}：${mode}`).toContain(mode);
    }
    // Phase 7.2.4：登录页副标题走词典（简体中文逐字不变）
    expect(read('src/ui/account/AccountScreens.tsx')).toMatch(/<p className="login-sub">\{t\('account\.login\.modes'\)\}<\/p>/);
    expect(translate('zh-CN', 'account.login.modes')).toBe('德州扑克 · 21 点 · 百家乐 · 老虎机');
    expect(read('src/ui/home/sections/HeroSection.tsx')).toContain("t('home.hero.note')");
    expect(translate('zh-CN', 'home.hero.note')).toMatch(/德州扑克、21 点、百家乐，或者转一转老虎机/);
  });

  it('本机存储说明列出新的记录（备份提醒、节日收藏、上次选的玩法）', () => {
    // 文字移到词典（Phase 7.2.3.3）：说明面板按 ID 列出，中文与原来相同
    const ui = read('src/ui/privacy/ConsentUI.tsx');
    expect(ui).toMatch(/'backup'/);
    expect(ui).toMatch(/'collection'/);
    expect(translate('zh-CN', 'status.consent.item.backup.name')).toBe('存档备份提醒（apc-backup-hints）');
    expect(translate('zh-CN', 'status.consent.item.collection.name')).toBe('节日收藏（apc-xmas-collection）');
    expect(translate('zh-CN', 'status.consent.prefsNote')).toContain('上次选的玩法');
    expect(translate('en', 'status.consent.item.backup.name')).toContain('apc-backup-hints');
  });
});
