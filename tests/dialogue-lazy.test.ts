// Phase 7.2.4 R3：英文台词包按需加载。
// 简体中文玩家不下载；启动时语言是英文或切换到英文时下载一次；下载完成前英文台词是 null（不显示中文）；
// 快速来回切换不会重复下载；下载失败可以重试；构建时英文台词包是单独的文件（静态检查）。
// 每个测试都用全新的模块（vi.resetModules），模拟一次新打开的页面。这是进程内测试，不是浏览器测试。
import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.join(__dirname, '..');
const read = (f: string) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const HAN = /[一-鿿]/;

const mem = (init: Record<string, string> = {}) => {
  const m = new Map<string, string>(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, get length() { return m.size; } };
};
const g = globalThis as any;
g.window ??= globalThis;

/** 一次新打开的页面：可以指定本机保存的语言 */
async function page(savedLanguage?: 'zh-CN' | 'en') {
  vi.resetModules();
  g.localStorage = mem(savedLanguage ? { 'apc-settings': JSON.stringify({ state: { language: savedLanguage }, version: 2 }) } : {});
  const settings = await import('../src/store/settingsStore');
  const dialogue = await import('../src/i18n/dialogue');
  return { useSettings: settings.useSettings, ...dialogue };
}

const tick = () => new Promise((r) => setTimeout(r, 0));
async function until(cond: () => boolean, ms = 5000) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error('等待超时');
    await new Promise((r) => setTimeout(r, 5));
  }
}

// 一句普通台词和一句庄家报点（数字已经填好的中文）
const GREET = { id: 'cool.greet.0' };
const GREET_ZH = '……开始吧。';
const GREET_EN = '…Let’s begin.';

afterEach(() => {
  vi.doUnmock('../src/i18n/dialogue-en');
});

describe('R3-01 英文台词包按需加载', () => {
  it('简体中文玩家：不下载英文台词包；中文台词照常', async () => {
    let loads = 0;
    vi.doMock('../src/i18n/dialogue-en', async (orig) => {
      loads++;
      return await orig();
    });
    const d = await page('zh-CN');
    await new Promise((r) => setTimeout(r, 100));
    expect(loads).toBe(0);
    expect(d.useSettings.getState().language).toBe('zh-CN');
    expect(d.dialoguePackReady('en')).toBe(false);
    expect(d.useDialoguePacks.getState().version).toBe(0);
    expect(d.localizeDialogue(GREET, GREET_ZH, 'zh-CN', 'mild')).toBe(GREET_ZH);
    // 没有下载时英文是 null（调用方不显示、不朗读），绝不是中文
    expect(d.localizeDialogue(GREET, GREET_ZH, 'en', 'mild')).toBeNull();
  });

  it('启动时本机保存的语言是英文：自动下载，完成后英文台词可用并通知界面', async () => {
    const d = await page('en');
    expect(d.useSettings.getState().language).toBe('en');
    await until(() => d.dialoguePackReady('en'));
    expect(d.useDialoguePacks.getState().version).toBe(1);
    expect(d.localizeDialogue(GREET, GREET_ZH, 'en', 'mild')).toBe(GREET_EN);
  });

  it('从中文切换到英文：切换时下载；下载完成前是 null，完成后是英文', async () => {
    const d = await page('zh-CN');
    d.useSettings.setState({ language: 'en' } as any);
    // 切换后立即：还在下载，英文台词是 null（不是中文）
    expect(d.dialoguePackReady('en')).toBe(false);
    expect(d.localizeDialogue(GREET, GREET_ZH, 'en', 'mild')).toBeNull();
    await until(() => d.dialoguePackReady('en'));
    expect(d.localizeDialogue(GREET, GREET_ZH, 'en', 'mild')).toBe(GREET_EN);
    // 庄家报点：数字照样填入（与同步内置时行为相同）
    const stand = Object.entries((await import('../src/core/character/dialogue')).DIALOGUE.cool)
      .flatMap(([ev, lines]) => lines.map((l, i) => ({ id: `cool.${ev}.${i}`, text: l.text })))
      .find((x) => x.text.includes('{v}'));
    if (stand) {
      const out = d.localizeDialogue({ id: stand.id }, stand.text.split('{v}').join('19'), 'en', 'mild');
      expect(out).toContain('19');
      expect(HAN.test(out ?? '')).toBe(false);
    }
  });

  it('快速来回切换语言：只下载一次，不重复注册，最后结果正确', async () => {
    let loads = 0;
    vi.doMock('../src/i18n/dialogue-en', async (orig) => {
      loads++;
      return await orig();
    });
    const d = await page('zh-CN');
    const p1 = d.loadDialoguePack('en');
    const p2 = d.loadDialoguePack('en');
    expect(p1).toBe(p2);
    for (const l of ['en', 'zh-CN', 'en', 'zh-CN', 'en'] as const) d.useSettings.setState({ language: l } as any);
    expect(await p1).toBe(true);
    await tick();
    expect(loads).toBe(1);
    expect(d.useDialoguePacks.getState().version).toBe(1);
    expect(d.localizeDialogue(GREET, GREET_ZH, 'en', 'mild')).toBe(GREET_EN);
    // 切回中文后中文台词不受影响
    expect(d.localizeDialogue(GREET, GREET_ZH, 'zh-CN', 'mild')).toBe(GREET_ZH);
  });

  it('下载失败（例如断网）：返回 false、英文台词仍是 null；之后可以重试成功', async () => {
    vi.doMock('../src/i18n/dialogue-en', () => {
      throw new Error('network');
    });
    const d = await page('zh-CN');
    expect(await d.loadDialoguePack('en')).toBe(false);
    expect(d.dialoguePackReady('en')).toBe(false);
    expect(d.localizeDialogue(GREET, GREET_ZH, 'en', 'mild')).toBeNull();
    vi.doUnmock('../src/i18n/dialogue-en');
    expect(await d.loadDialoguePack('en')).toBe(true);
    expect(d.localizeDialogue(GREET, GREET_ZH, 'en', 'mild')).toBe(GREET_EN);
  });

  it('动物创建器试听与首页 AI 试听：先等台词包下载完再取句子；聊天记录与首页订阅下载完成的通知', () => {
    // 两个试听入口都经过 previewDialogue（下载完成后按当时的语言取句子），不再在 await 之后用点击时的 lang
    const creator = read('src/ui/creator/CreatorScreen.tsx');
    expect(creator).toMatch(/const \[text\] = \(await previewDialogue\(\[sample\]\)\)\.texts;/);
    expect(creator).not.toMatch(/loadDialoguePack|dialogueForLanguage\(/);
    const home = read('src/ui/home/sections/AISection.tsx');
    const listen = home.slice(home.indexOf('const listen = async'), home.indexOf('return (', home.indexOf('const listen = async')));
    expect(listen).toMatch(/const now = await previewDialogue\(\[lines\.think, lines\.call\]\);/);
    // 下载完成后的句子、说话人名字、提示文字都按 now.lang，不用组件渲染时的 lang / name / t
    expect(listen).not.toMatch(/loadDialoguePack|dialogueForLanguage\(/);
    expect(listen).not.toMatch(/\bt\(|[{,]\s*name\s*[,}]/);
    expect(listen).toMatch(/animalName\(wolf\.species, now\.lang\)/);
    expect(home).toMatch(/useDialoguePacks\(\(s\) => s\.version\)/);
    expect(read('src/ui/game/ChatPanel.tsx')).toMatch(/useDialoguePacks\(\(s\) => s\.version\)/);
  });

  it('打包：src/ 里没有任何文件静态导入 dialogue-en（只有 dialogue.ts 的动态 import），主程序不包含英文台词包', () => {
    const files: string[] = [];
    const walk = (d: string) => {
      for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) {
        const p = `${d}/${e.name}`;
        if (e.isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(e.name)) files.push(p);
      }
    };
    walk('src');
    const users = files.filter((f) => /dialogue-en['"]/.test(read(f)));
    expect(users).toEqual(['src/i18n/dialogue.ts']);
    const d = read('src/i18n/dialogue.ts');
    expect(d).toMatch(/import\('\.\/dialogue-en'\)/);
    expect(d).not.toMatch(/^import [^;]*from '\.\/dialogue-en'/m);
  });
});

/** 可以控制什么时候“下载完成”的英文台词包（模拟慢网络）；loads 记录真正下载的次数 */
function slowPack() {
  const ctl = { loads: 0, release: () => {} };
  const gate = new Promise<void>((r) => (ctl.release = r));
  vi.doMock('../src/i18n/dialogue-en', async (orig) => {
    ctl.loads++;
    await gate;
    return await orig();
  });
  return ctl;
}

describe('R3-02 试听的语言竞态（下载期间切换语言）', () => {
  it('英文点试听、下载完成前切回简体中文：用中文原句，不用英文（旧写法会读出英文）', async () => {
    const pack = slowPack();
    const d = await page('zh-CN');
    d.useSettings.setState({ language: 'en' } as any); // 切到英文：开始下载（还没完成）
    const pending = d.previewDialogue([{ ref: GREET, text: GREET_ZH }]); // 玩家在英文界面点了试听
    await tick();
    expect(d.dialoguePackReady('en')).toBe(false);
    d.useSettings.setState({ language: 'zh-CN' } as any); // 下载完成前切回简体中文
    pack.release();
    const r = await pending;
    expect(r.lang).toBe('zh-CN');
    expect(r.texts).toEqual([GREET_ZH]);
    // 竞态确实存在：台词包已经下载好，按点击时的旧语言（en）取就会得到英文
    expect(d.dialoguePackReady('en')).toBe(true);
    expect(d.dialogueForLanguage(GREET, GREET_ZH, 'en')).toBe(GREET_EN);
    expect(pack.loads).toBe(1);
  });

  it('下载期间语言没有变：仍是英文台词（按需加载照常，只下载一次）', async () => {
    const pack = slowPack();
    const d = await page('zh-CN');
    d.useSettings.setState({ language: 'en' } as any);
    const pending = d.previewDialogue([{ ref: GREET, text: GREET_ZH }]);
    await tick();
    pack.release();
    const r = await pending;
    expect(r).toEqual({ lang: 'en', texts: [GREET_EN] });
    expect(pack.loads).toBe(1);
    expect(d.useDialoguePacks.getState().version).toBe(1);
  });

  it('中文点试听后立即切到英文：等英文台词包下载完，再用英文（不会误报“没有台词”，也不会读中文）', async () => {
    const pack = slowPack();
    const d = await page('zh-CN');
    const pending = d.previewDialogue([{ ref: GREET, text: GREET_ZH }]);
    d.useSettings.setState({ language: 'en' } as any);
    await tick();
    pack.release();
    const r = await pending;
    expect(r).toEqual({ lang: 'en', texts: [GREET_EN] });
    expect(pack.loads).toBe(1);
  });

  it('简体中文、台词包没下载：直接是中文原句，不触发下载', async () => {
    const pack = slowPack();
    const d = await page('zh-CN');
    expect(await d.previewDialogue([{ ref: GREET, text: GREET_ZH }])).toEqual({ lang: 'zh-CN', texts: [GREET_ZH] });
    expect(pack.loads).toBe(0);
  });
});
