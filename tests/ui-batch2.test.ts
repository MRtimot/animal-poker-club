// Phase 7.2.2 第一批 UI/UX 改进（docs/PHASE_7_2_UI_UX_AUDIT.md 第 10 节）：只改前端显示与流程，不碰规则、随机数、派彩、服务器与存档格式。
// UI2-01 牌桌通知排队：结果演出期间奖励提示（成就 / 升级 / 解锁）先排队；之后一次一张（同时产生的最多 3 行合并）；
//        离开牌桌时全部显示，一条不丢；错误等其他提示、牌桌外的提示照旧
// UI2-02 收藏揭晓卡：牌桌上等结果演出与成就提示结束才出现，放在底部操作区上方（不盖住顶部按钮与比分条）
// UI2-03 在线断线：行动区 / 下注区在断线超过 1.5 秒时停用并说明原因；单人模式不受影响
// UI2-04 大厅主按钮固定在抽屉底部；四种玩法的主按钮文案统一（中文主文案 + 英文小字）、金色主按钮
// UI2-05 手机角色创建页：面板更紧凑、3D 画面把动物往上移（离开时恢复）；“进入游戏”是金色主按钮
// UI2-06 收藏页的下一个目标与默认排序：只读计算，结果与物品详情里的进度一致，不改变输入
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const g = globalThis as any;
g.window ??= globalThis;
g.addEventListener ??= () => {};
g.removeEventListener ??= () => {};

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

import { REWARD_LINES_PER_TOAST, pumpRewards, rewardToastMs, useGame } from '../src/store/gameStore';
import { CHRISTMAS_COLLECTION, ITEM_BY_ID, progressOf, type SeasonCounters } from '../src/core/season/collection';
import { NEAR_SORT_BELOW, defaultCollectionSort, goalPlace, nextGoal, unlockRatio } from '../src/core/season/nextGoal';
import { translate } from '../src/i18n';

const reset = (screen: 'game' | 'home' = 'game') => useGame.setState({ screen, toasts: [], rewardQueue: [], rewardHolds: [] });
const shown = () => useGame.getState().toasts;
const rewardLines = () =>
  shown()
    .filter((t) => t.kind === 'unlock')
    .flatMap((t) => t.text.split('\n'));

describe('UI2-01 牌桌通知排队', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    reset('game');
  });
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    reset('home');
  });

  it('同一时刻的几条奖励提示合并成一张，先等一下（不和结果同时跳出）', () => {
    const { toast } = useGame.getState();
    toast('🏅 达成成就：第一局', 'unlock');
    toast('🏅 达成成就：第一场胜利', 'unlock');
    toast('🎉 升级！你现在是 2 级', 'unlock');
    expect(shown()).toHaveLength(0);
    vi.advanceTimersByTime(699);
    expect(shown()).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(shown()).toHaveLength(1);
    expect(shown()[0].kind).toBe('unlock');
    expect(shown()[0].text.split('\n')).toEqual(['🏅 达成成就：第一局', '🏅 达成成就：第一场胜利', '🎉 升级！你现在是 2 级']);
  });

  it('结果演出期间一直排队，演出结束后才显示', () => {
    const s = useGame.getState();
    s.holdRewards('bj-result', true);
    s.toast('🏅 达成成就：第一局', 'unlock');
    vi.advanceTimersByTime(10_000);
    expect(shown()).toHaveLength(0);
    s.holdRewards('bj-result', false);
    vi.advanceTimersByTime(399);
    expect(shown()).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(rewardLines()).toEqual(['🏅 达成成就：第一局']);
  });

  it('同时最多一张奖励提示；上一张消失后才显示下一张；全部送达、顺序不变', () => {
    const s = useGame.getState();
    const texts = ['A1', 'A2', 'A3', 'A4', 'A5'];
    for (const t of texts) s.toast(t, 'unlock');
    vi.advanceTimersByTime(700);
    expect(shown().filter((t) => t.kind === 'unlock')).toHaveLength(1);
    expect(rewardLines()).toEqual(['A1', 'A2', 'A3']);
    expect(REWARD_LINES_PER_TOAST).toBe(3);
    const seen = [...rewardLines()];
    vi.advanceTimersByTime(rewardToastMs(3) - 1);
    expect(rewardLines()).toEqual(['A1', 'A2', 'A3']);
    vi.advanceTimersByTime(1);
    expect(shown()).toHaveLength(0);
    vi.advanceTimersByTime(400);
    expect(rewardLines()).toEqual(['A4', 'A5']);
    seen.push(...rewardLines());
    expect(seen).toEqual(texts);
    vi.advanceTimersByTime(rewardToastMs(2));
    expect(shown()).toHaveLength(0);
    expect(useGame.getState().rewardQueue).toEqual([]);
  });

  it('离开牌桌：排队中的全部马上显示（不丢），演出占用一并清除', () => {
    const s = useGame.getState();
    s.holdRewards('texas-result', true);
    for (const t of ['B1', 'B2', 'B3', 'B4']) s.toast(t, 'unlock');
    vi.advanceTimersByTime(5000);
    expect(shown()).toHaveLength(0);
    s.setScreen('quick');
    expect(useGame.getState().rewardHolds).toEqual([]);
    expect(rewardLines()).toEqual(['B1', 'B2', 'B3', 'B4']);
    expect(useGame.getState().rewardQueue).toEqual([]);
  });

  it('牌桌上的错误 / 普通提示照旧马上显示；牌桌外的奖励提示也照旧', () => {
    const s = useGame.getState();
    s.holdRewards('bac-result', true);
    s.toast('虚拟金币不够这一注', 'error');
    expect(shown().map((t) => t.text)).toEqual(['虚拟金币不够这一注']);
    reset('home');
    useGame.getState().toast('🎉 升级！', 'unlock');
    expect(shown().map((t) => t.text)).toEqual(['🎉 升级！']);
  });

  it('pumpRewards 在有演出占用时什么都不做（不会提前显示）', () => {
    const s = useGame.getState();
    s.holdRewards('reveal', true);
    useGame.setState({ rewardQueue: ['C1'] });
    pumpRewards();
    expect(shown()).toHaveLength(0);
  });

  it('四种结果演出都会占用画面；合并提示按行显示', () => {
    expect(read('src/ui/game/hud/WinnerPresentation.tsx')).toMatch(/useRewardHold\('texas-result', showing\)/);
    expect(read('src/ui/blackjack/ResultOverlay.tsx')).toMatch(/useRewardHold\('bj-result'/);
    expect(read('src/ui/baccarat/ResultOverlay.tsx')).toMatch(/useRewardHold\('bac-result'/);
    expect(read('src/ui/slot/SlotHUD.tsx')).toMatch(/useRewardHold\('slot-result', c\.phase === 'spinning' \|\| c\.phase === 'tease' \|\| c\.phase === 'presenting'\)/);
    expect(read('src/styles.css')).toMatch(/\.toast \{\n  white-space: pre-line;/);
  });
});

describe('UI2-02 收藏揭晓卡', () => {
  it('牌桌上等结果演出与奖励提示结束才出现，出现时也占用画面', () => {
    const src = read('src/ui/collection/CollectionReveal.tsx');
    expect(src).toMatch(/rewardHolds\.some\(\(k\) => k !== 'reveal'\) \|\| s\.toasts\.some\(\(t\) => t\.kind === 'unlock'\)/);
    expect(src).toMatch(/useRewardHold\('reveal', inGame && showing\)/);
    // 等待期间不开始倒计时（不会在看不到的时候就被跳过）
    expect(src).toMatch(/if \(!id \|\| waiting\) return;/);
  });
  it('放在底部操作区上方，不在顶部', () => {
    const rule = read('src/styles.css').match(/\.xc-reveal\.in-game \{[^}]*\}/)![0];
    expect(rule).toMatch(/top: auto/);
    expect(rule).toMatch(/bottom: calc\(var\(--hud-bottom/);
  });
  it('21 点 / 百家乐：提示与揭晓卡按底部面板的实际高度（--game-dock）避开手牌与下注面板', () => {
    const css = read('src/ui/game/hud/gameHud.css');
    expect(css).toMatch(/body\.in-blackjack \.toasts,[\s\S]*body\.in-baccarat \.xc-reveal\.in-game \{\s*bottom: calc\(var\(--game-dock, 330px\)/);
    for (const f of ['src/ui/blackjack/BlackjackHUD.tsx', 'src/ui/baccarat/BaccaratHUD.tsx']) {
      const src = read(f);
      expect(src).toMatch(/document\.body\.style\.setProperty\('--game-dock', h\)/);
      // 离开牌桌时清掉，不影响其他画面
      expect(src).toMatch(/document\.body\.style\.removeProperty\('--game-dock'\)/);
    }
  });
});

describe('UI2-03 在线断线时停用操作', () => {
  it('useConnLost：只在在线模式、断线超过 1.5 秒时为真', () => {
    const src = read('src/ui/game/hud/ConnBanner.tsx');
    expect(src).toMatch(/export const CONN_LOST_DELAY = 1500;/);
    expect(src).toMatch(/const down = mode === 'online' && conn !== 'connected';/);
    expect(src).toMatch(/return down && lost;/);
  });
  it('德州行动区：停用并在点击 / 快捷键时直接返回', () => {
    const src = read('src/ui/game/hud/ActionDock.tsx');
    expect(src).toMatch(/const offline = useConnLost\(\);\n  const busy = !!submitted \|\| !!netPending \|\| offline;/);
    expect(src).toMatch(/if \(!legal \|\| lock\.current \|\| netPending \|\| offline\) return;/);
    expect(src).toMatch(/\{offline && <ConnLockNote \/>\}/);
  });
  it('21 点行动与下注、百家乐下注：确认 / 不下注 / 补充筹码停用', () => {
    const bj = read('src/ui/blackjack/ActionBar.tsx');
    expect(bj).toMatch(/const busy = !!sent \|\| !!pending \|\| !ready \|\| offline;/);
    expect(bj).toMatch(/\|\| !ready \|\| offline\) return;/);
    for (const f of ['src/ui/blackjack/BetPanel.tsx', 'src/ui/baccarat/BetPanel.tsx']) {
      const src = read(f);
      expect(src, f).toMatch(/const offline = useConnLost\(\);/);
      expect(src, f).toMatch(/&& !pending && !offline;/);
      expect(src, f).toMatch(/if \(lock\.current \|\| pending \|\| offline\) return;/);
      expect(src, f).toMatch(/disabled=\{sent \|\| !!pending \|\| offline\} onClick=\{\(\) => once\('skip'\)\}/);
      expect(src, f).toMatch(/disabled=\{!refill\.canRefill \|\| sent \|\| !!pending \|\| offline\}/);
    }
  });
  it('停用时变暗、不能点，并显示原因', () => {
    const css = read('src/ui/game/hud/gameHud.css');
    expect(css).toMatch(/\.bac-panel\.offline > :not\(\.conn-lock-note\) \{\n  opacity: 0\.38;\n  filter: saturate\(0\.4\);\n  pointer-events: none;/);
    // 文字移到了字典（Phase 7.2.3.2）：中文与原来相同
    expect(read('src/ui/game/hud/ConnBanner.tsx')).toMatch(/t\('conn\.lockNote'\)/);
    expect(read('src/i18n/messages/zh-CN.ts')).toMatch(/lockNote: '正在重新连接… 连上后可以继续操作'/);
  });
});

describe('UI2-04 大厅主按钮', () => {
  it('主按钮渲染到抽屉底部固定的按钮区', () => {
    const hub = read('src/ui/home/HubScreen.tsx');
    expect(hub).toMatch(/<HubCtaContext\.Provider value=\{ctaEl\}>/);
    expect(hub).toMatch(/<div className="hub-cta-bar" ref=\{setCtaEl\} \/>/);
    const css = read('src/styles.css');
    expect(css).toMatch(/\.hub-cta-bar \{\n  position: sticky;\n[^}]*bottom: -22px;/);
    expect(css).toMatch(/\.hub-cta-bar \{\n    bottom: calc\(-18px - var\(--safe-b\)\);/);
    expect(css).toMatch(/\.hub-cta-bar:empty \{\n  display: none;/);
  });
  it('四种玩法：同一种文案格式、金色主按钮（不再是酒红色）', () => {
    // 文案移到了字典（Phase 7.2.3.2）：按玩法 ID 取当前语言的文字；中文与原来相同，中文界面仍有英文小字
    const files = {
      'src/ui/home/HubScreen.tsx': /<CtaLabel icon="🃏" id="texas" \/>/,
      'src/ui/blackjack/BlackjackSetup.tsx': /<CtaLabel icon="♠" id="blackjack" \/>/,
      'src/ui/baccarat/BaccaratSetup.tsx': /<CtaLabel icon="♦" id="baccarat" \/>/,
      'src/ui/slot/SlotSetup.tsx': /<CtaLabel icon="🎰" id="slot" \/>/,
    };
    const zh = read('src/i18n/messages/zh-CN.ts');
    for (const line of ["texas: '开始对局 · 德州扑克'", "blackjack: '开始 · 21 点'", "baccarat: '开始 · 百家乐'", "slot: '进入老虎机大厅'"]) expect(zh).toContain(line);
    const cta = read('src/ui/home/hubCta.tsx');
    for (const line of ["texas: 'PLAY TEXAS HOLD’EM'", "blackjack: 'PLAY BLACKJACK'", "baccarat: 'PLAY BACCARAT'", "slot: 'SLOT MACHINES'"]) expect(cta).toContain(line);
    for (const [f, re] of Object.entries(files)) {
      const src = read(f);
      expect(src, f).toMatch(re);
      expect(src, f).toMatch(/<HubCta>\n\s*<Btn\s+size="lg"\s+block/);
      expect(src, f).not.toMatch(/kind="pink"/);
    }
  });
});

describe('UI2-05 手机角色创建页', () => {
  it('3D 画面：手机竖屏把动物往上移、稍微拉远；离开时恢复', () => {
    const src = read('src/three/scenes/ShowcaseScenes.tsx');
    expect(src).toMatch(/const phone = size\.width <= CREATOR_PHONE_MAX_W && size\.width \/ size\.height < 0\.9;/);
    expect(src).toMatch(/cam\.setViewOffset\(size\.width, size\.height, 0, Math\.round\(size\.height \* CREATOR_PHONE_SHIFT\), size\.width, size\.height\);/);
    expect(src).toMatch(/\(\) => \(\) => \{\n      const cam = camera as THREE\.PerspectiveCamera;\n      cam\.clearViewOffset\(\);\n      cam\.zoom = 1;\n      cam\.updateProjectionMatrix\(\);/);
  });
  it('面板更紧凑；“进入游戏”是金色主按钮、“保存角色”是次要按钮', () => {
    const css = read('src/styles.css');
    const tail = css.slice(css.indexOf('角色创建：手机竖屏让动物露出来'));
    expect(tail).toMatch(/\.creator-left \{\n      height: 38dvh;/);
    expect(tail).toMatch(/\.creator-name-field label \{\n    position: absolute;/);
    const src = read('src/ui/creator/CreatorScreen.tsx');
    // Phase 7.2.4：文字走词典（简体中文逐字不变）
    expect(src).toMatch(/<label htmlFor="creator-name">\{tr\('account\.creator\.nameLabel'\)\}<\/label>/);
    expect(translate('zh-CN', 'account.creator.nameLabel')).toBe('动物名字（显示在头顶）');
    expect(translate('zh-CN', 'account.creator.needName')).toBe('请先给动物取个名字');
    expect(src).toMatch(/<Btn\n              className="grow"\n              onClick=\{\(\) => \{\n                if \(!name\.trim\(\)\) return toast\(tr\('account\.creator\.needName'\), 'error'\);\n                save\(\);\n                net\.updateProfile\(\);\n                setScreen\('quick'\);/);
    expect(src).not.toMatch(/kind="pink"/);
  });
});

const counters = (over: Partial<SeasonCounters> = {}): SeasonCounters => ({
  plays: 0,
  wins: 0,
  texas: 0,
  texasWins: 0,
  bj: 0,
  bjWins: 0,
  blackjacks: 0,
  bac: 0,
  bacWins: 0,
  tieWins: 0,
  slot: 0,
  slotWins: 0,
  bigWins: 0,
  modes: 0,
  machines: { 'royal-lion': 0, 'fox-fortune': 0, 'panda-bamboo': 0, 'tiger-rush': 0, 'dark-moon': 0 },
  ...over,
});

describe('UI2-06 收藏页：下一个目标与默认排序', () => {
  it('全新进度：下一个目标是最容易的一件（第一局就能拿到的圣诞帽）', () => {
    const g0 = nextGoal(CHRISTMAS_COLLECTION, new Set(), counters())!;
    expect(g0.item.id).toBe('xmas-hat-santa');
    expect([g0.done, g0.need]).toEqual([0, 1]);
  });

  it('选出进度比例最高的一件；进度与物品详情（progressOf）一致', () => {
    const c = counters({ plays: 3, slot: 3, machines: { 'royal-lion': 14, 'fox-fortune': 0, 'panda-bamboo': 0, 'tiger-rush': 0, 'dark-moon': 0 } });
    // 已经拿到的不算（例如圣诞帽）
    const have = new Set(CHRISTMAS_COLLECTION.filter((x) => unlockRatio(x, c, new Set()) >= 1).map((x) => x.id));
    const goal = nextGoal(CHRISTMAS_COLLECTION.filter((x) => !have.has(x.id)), have, c)!;
    expect(have.has(goal.item.id)).toBe(false);
    const [done, need] = progressOf(goal.item.unlock, c, have);
    expect([goal.done, goal.need]).toEqual([Math.min(done, need), need]);
    // 没有别的未收集物品比它更接近
    const best = Math.max(...CHRISTMAS_COLLECTION.filter((x) => !have.has(x.id)).map((x) => unlockRatio(x, c, have)));
    expect(unlockRatio(goal.item, c, have)).toBe(best);
    expect(ITEM_BY_ID.get('xmas-slot-royal')!.unlock).toEqual({ type: 'MACHINE_SPINS', machine: 'royal-lion', n: 15 });
    expect(goal.item.id).toBe('xmas-slot-royal');
    expect([goal.done, goal.need]).toEqual([14, 15]);
  });

  it('没有本季计数（季节已结束 / 未开始）或全部收集完：不显示', () => {
    expect(nextGoal(CHRISTMAS_COLLECTION, new Set(), null)).toBeNull();
    const all = new Set(CHRISTMAS_COLLECTION.map((x) => x.id));
    expect(nextGoal(CHRISTMAS_COLLECTION, all, counters())).toBeNull();
  });

  it('只读：不改变传入的物品、收藏与计数', () => {
    const c = counters({ plays: 2 });
    const frozenC = JSON.stringify(c);
    const set = new Set(['xmas-hat-santa']);
    const items = CHRISTMAS_COLLECTION.slice();
    const before = JSON.stringify(items);
    nextGoal(items, set, c);
    expect(JSON.stringify(c)).toBe(frozenC);
    expect([...set]).toEqual(['xmas-hat-santa']);
    expect(JSON.stringify(items)).toBe(before);
  });

  it('“去玩”按条件指向对应的玩法 / 机器；没有固定玩法时不给按钮', () => {
    expect(goalPlace({ type: 'PLAY_COUNT', n: 3, mode: 'bj' })).toEqual({ mode: 'blackjack-21' });
    expect(goalPlace({ type: 'WIN_COUNT', n: 3, mode: 'texas' })).toEqual({ mode: 'texas-holdem' });
    expect(goalPlace({ type: 'MACHINE_SPINS', machine: 'dark-moon', n: 100 })).toEqual({ mode: 'slot-machine', machine: 'dark-moon' });
    expect(goalPlace({ type: 'STAT', key: 'tieWins', n: 1, label: '' })).toEqual({ mode: 'baccarat' });
    expect(goalPlace({ type: 'PLAY_COUNT', n: 1 })).toBeNull();
    expect(goalPlace({ type: 'GAME_MODES', n: 2 })).toBeNull();
    expect(goalPlace({ type: 'COLLECTION_PROGRESS', pct: 50 })).toBeNull();
  });

  it('默认排序：收集不到四分之一时“接近解锁优先”，之后按稀有度', () => {
    expect(NEAR_SORT_BELOW).toBe(0.25);
    expect(defaultCollectionSort(0, 59)).toBe('NEAR');
    expect(defaultCollectionSort(14, 59)).toBe('NEAR');
    expect(defaultCollectionSort(15, 59)).toBe('RARITY');
    const src = read('src/ui/collection/ChristmasCollection.tsx');
    // Phase 7.2.4：排序选项按 SORTS 生成、文字走词典（简体中文逐字不变）
    expect(src).toMatch(/const SORTS: Sort\[\] = \['NEAR', 'RARITY', 'NEWEST', 'COLLECTED', 'LOCKED', 'ALPHA'\];/);
    expect(src).toMatch(/\{SORTS\.map\(\(v\) => \(\n\s*<option key=\{v\} value=\{v\}>/);
    expect(translate('zh-CN', 'collection.xmas.sort.NEAR')).toBe('接近解锁优先');
    // 玩家选的排序只记在本标签页（sessionStorage），不写进存档
    expect(src).toMatch(/const SORT_KEY = 'apc-collection-sort';/);
    expect(src).toMatch(/sessionStorage\.setItem\(SORT_KEY, v\)/);
    expect(src).not.toMatch(/localStorage/);
  });

  it('下一个目标卡和格子一样不透露没解锁物品的名字与图标', () => {
    const src = read('src/ui/collection/ChristmasCollection.tsx');
    const card = src.slice(src.indexOf('<section className="xc-goal"'), src.indexOf('</section>', src.indexOf('<section className="xc-goal"')));
    expect(card).not.toMatch(/goal\.item\.name/);
    expect(card).not.toMatch(/goal\.item\.icon/);
    expect(card).toMatch(/t\('collection\.xmas\.hidden'\)/);
    expect(translate('zh-CN', 'collection.xmas.hidden')).toBe('？？？');
  });
});
