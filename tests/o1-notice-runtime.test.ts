// Phase 7.2.4 R1：O1 通知语义的运行时测试（不是静态正则）。
// 用一个假的 WebSocket 把服务器原文（与 server/rooms.ts 发送的文字相同）交给真实的客户端：
// parseServerMessage → NetClient.handle → useGame.toast → <Toasts /> 渲染，检查实际的提示类别、文字、role 与 aria-live。
// 这是进程内的模拟（node 环境，react-dom/server 渲染），不是浏览器测试，也没有连接真实服务器。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, get length() { return m.size; } };
};
const g = globalThis as any;
g.window ??= globalThis;
g.addEventListener ??= () => {};
g.removeEventListener ??= () => {};

/** 假的 WebSocket：记录实例；测试决定何时“打开”、送来哪条消息 */
class FakeWS {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  static all: FakeWS[] = [];
  readyState = FakeWS.CONNECTING;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public url: string) {
    FakeWS.all.push(this);
  }
  send(d: string) {
    this.sent.push(d);
  }
  close() {
    if (this.readyState === FakeWS.CLOSED) return;
    this.readyState = FakeWS.CLOSED;
    this.onclose?.();
  }
  open() {
    this.readyState = FakeWS.OPEN;
    this.onopen?.();
  }
  recv(msg: unknown) {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
}

// 与 server/rooms.ts 实际发送的中文原文相同（协议不变：服务器仍只发中文）
const SHUTDOWN_TEXT = '服务器正在重启，当前房间将会失效。请稍后重新创建房间。';
const REPLACED_TEXT = '这个座位已在另一个标签页或页面上打开，本页面已断开。';

type Mods = {
  net: typeof import('../src/net/netClient').net;
  useGame: typeof import('../src/store/gameStore').useGame;
  useSettings: typeof import('../src/store/settingsStore').useSettings;
  Toasts: typeof import('../src/ui/common/ui').Toasts;
  translate: typeof import('../src/i18n').translate;
  PROTOCOL_VERSION: number;
};
let M: Mods;

/** 每个测试都用全新的模块（NetClient 是单例，versionWarned 等状态不能在测试之间残留） */
async function fresh(lang: 'zh-CN' | 'en'): Promise<Mods> {
  vi.resetModules();
  g.sessionStorage = mem();
  g.localStorage = mem();
  FakeWS.all = [];
  const [netMod, gameMod, settingsMod, uiMod, i18nMod, protoMod] = await Promise.all([
    import('../src/net/netClient'),
    import('../src/store/gameStore'),
    import('../src/store/settingsStore'),
    import('../src/ui/common/ui'),
    import('../src/i18n'),
    import('../src/core/protocol'),
  ]);
  settingsMod.useSettings.setState({ language: lang } as any);
  gameMod.useGame.setState({ toasts: [] } as any);
  return { net: netMod.net, useGame: gameMod.useGame, useSettings: settingsMod.useSettings, Toasts: uiMod.Toasts, translate: i18nMod.translate, PROTOCOL_VERSION: protoMod.PROTOCOL_VERSION };
}

async function until(cond: () => boolean, ms = 3000) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error('等待超时');
    await new Promise((r) => setTimeout(r, 5));
  }
}

/** 连接并收到 welcome（普通连接：协议版本相同、没有要恢复的房间） */
async function connected(welcome: Record<string, unknown> = {}): Promise<FakeWS> {
  M.net.connect();
  await until(() => FakeWS.all.length > 0);
  const ws = FakeWS.all.at(-1)!;
  ws.open();
  ws.recv({ t: 'welcome', sessionId: 's1', playerId: 'p1', protocol: M.PROTOCOL_VERSION, ...welcome });
  return ws;
}

const toasts = () => M.useGame.getState().toasts.map((t) => ({ kind: t.kind, text: t.text }));
/**
 * 渲染真实的 <Toasts />。react-dom/server 渲染时 zustand 读的是创建 store 时的初始状态（服务器快照），
 * 所以渲染前把当前的提示列表放进这个快照（只在测试里这样做；每个测试都是全新的模块）。
 */
const html = () => {
  (M.useGame.getInitialState() as { toasts: unknown }).toasts = M.useGame.getState().toasts;
  return renderToStaticMarkup(createElement(M.Toasts));
};

const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** 渲染出来的每一条提示：类别（class）与 role */
function rendered() {
  const out = html();
  const container = /^<div class="toasts"([^>]*)>/.exec(out)?.[1] ?? '';
  const items = [...out.matchAll(/<div class="toast (\w+)" role="(\w+)">([^<]*)<\/div>/g)].map((m) => ({ kind: m[1], role: m[2], text: decode(m[3]) }));
  return { container, items };
}

beforeEach(() => {
  vi.useRealTimers();
  vi.stubGlobal('WebSocket', FakeWS);
  vi.stubGlobal('location', { protocol: 'http:', host: 'localhost:4010', hostname: 'localhost', origin: 'http://localhost:4010' });
  // 没有 BroadcastChannel：标签页会话检查立即通过（前一个测试留下的频道不会干扰）
  vi.stubGlobal('BroadcastChannel', undefined);
});
afterEach(() => {
  M?.net.disconnect();
  vi.unstubAllGlobals();
});

describe('R1-01 O1 运行时：五种情况的实际提示类别与读屏语义', () => {
  for (const lang of ['zh-CN', 'en'] as const) {
    it(`[${lang}] 服务器重启：warning（琥珀色），role=status，不是 alert；进入“服务器重启中”状态`, async () => {
      M = await fresh(lang);
      const ws = await connected();
      ws.recv({ t: 'notice', kind: 'shutdown', message: SHUTDOWN_TEXT });
      const text = lang === 'zh-CN' ? SHUTDOWN_TEXT : M.translate('en', 'server.conn.shutdown');
      expect(toasts()).toEqual([{ kind: 'warning', text }]);
      expect(M.useGame.getState().serverRestarting).toBe(true);
      const r = rendered();
      expect(r.container).toContain('aria-live="polite"');
      expect(r.items).toEqual([{ kind: 'warning', role: 'status', text }]);
      expect(html()).not.toContain('role="alert"');
    });

    it(`[${lang}] 会话被顶替：warning，role=status；本页停止连接、清除会话`, async () => {
      M = await fresh(lang);
      const ws = await connected();
      expect(g.sessionStorage.getItem('apc-session')).toBe('s1');
      ws.recv({ t: 'notice', kind: 'replaced', message: REPLACED_TEXT });
      const text = lang === 'zh-CN' ? REPLACED_TEXT : M.translate('en', 'server.conn.replaced');
      expect(toasts()).toEqual([{ kind: 'warning', text }]);
      expect(ws.readyState).toBe(FakeWS.CLOSED);
      expect(g.sessionStorage.getItem('apc-session')).toBeNull();
      expect(rendered().items).toEqual([{ kind: 'warning', role: 'status', text }]);
      expect(html()).not.toContain('role="alert"');
    });

    it(`[${lang}] 版本更新：warning，role=status；同一页面只提示一次`, async () => {
      M = await fresh(lang);
      const ws = await connected({ protocol: M.PROTOCOL_VERSION + 1 });
      const text = M.translate(lang, 'status.net.updated');
      expect(toasts()).toEqual([{ kind: 'warning', text }]);
      ws.recv({ t: 'welcome', sessionId: 's1', playerId: 'p1', protocol: M.PROTOCOL_VERSION + 1 });
      expect(toasts()).toHaveLength(1);
      expect(rendered().items).toEqual([{ kind: 'warning', role: 'status', text }]);
    });

    it(`[${lang}] 房间过期（服务器重启后旧会话不存在）：info，role=status；忘记上一个房间`, async () => {
      M = await fresh(lang);
      g.sessionStorage.setItem('apc-last-room', 'K7QX2M');
      await connected({ resumed: false });
      const text = M.translate(lang, 'status.net.roomExpired', { code: 'K7QX2M' });
      expect(text).toContain('K7QX2M');
      expect(toasts()).toEqual([{ kind: 'info', text }]);
      expect(g.sessionStorage.getItem('apc-last-room')).toBeNull();
      expect(rendered().items).toEqual([{ kind: 'info', role: 'status', text }]);
    });

    it(`[${lang}] 真正的错误（房间已满）：仍是 error，role=alert（立即朗读）`, async () => {
      M = await fresh(lang);
      const ws = await connected();
      // 新服务器：带代码；旧服务器：只有中文原文。两种都必须是错误
      ws.recv({ t: 'error', message: '房间已满', code: 'ROOM_FULL' });
      ws.recv({ t: 'error', message: '房间已满' });
      const text = lang === 'zh-CN' ? '房间已满' : M.translate('en', 'server.room.full');
      expect(toasts()).toEqual([
        { kind: 'error', text },
        { kind: 'error', text },
      ]);
      const r = rendered();
      expect(r.container).toContain('aria-live="polite"');
      expect(r.items).toEqual([
        { kind: 'error', role: 'alert', text },
        { kind: 'error', role: 'alert', text },
      ]);
    });
  }

  it('混合：错误与提醒同时出现时，各自的 role 不互相影响；不认识的服务器中文仍按错误处理', async () => {
    M = await fresh('en');
    const ws = await connected({ protocol: M.PROTOCOL_VERSION + 1 });
    ws.recv({ t: 'error', message: '某个以后才加入的新错误' });
    ws.recv({ t: 'notice', kind: 'shutdown', message: SHUTDOWN_TEXT });
    const items = rendered().items;
    expect(items.map((x) => [x.kind, x.role])).toEqual([
      ['warning', 'status'],
      ['error', 'alert'],
      ['warning', 'status'],
    ]);
    // 英文界面不显示服务器的中文原文
    for (const x of items) expect(/[一-鿿]/.test(x.text), x.text).toBe(false);
  });
});
