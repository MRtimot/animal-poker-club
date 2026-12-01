// 深度审查回归：游客刷新 / 关闭页面时本地牌桌按“中途离开”结算（四种模式共用 localTable 的 pagehide）；防重复结算记录定期清理
import { describe, expect, it } from 'vitest';
import { openDatabase } from '../server/db/database';
import { AccountService, EVENT_RETENTION_MS } from '../server/account/accounts';
import type { SlotSpinFacts } from '../src/core/slot/types';

const g = globalThis as any;
const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 };
};
// 能真正派发事件的 window（只为 pagehide）
const listeners = new Map<string, Set<(e: unknown) => void>>();
g.window ??= globalThis;
g.addEventListener = (t: string, fn: (e: unknown) => void) => {
  if (!listeners.has(t)) listeners.set(t, new Set());
  listeners.get(t)!.add(fn);
};
g.removeEventListener = (t: string, fn: (e: unknown) => void) => listeners.get(t)?.delete(fn);
const fire = (t: string, e: Record<string, unknown>) => listeners.get(t)?.forEach((fn) => fn(e));
g.localStorage ??= mem();
g.sessionStorage ??= mem();

describe('游客本地牌桌：页面卸载', () => {
  it('AUDL-01 老虎机转动途中刷新 / 关闭页面：按已经确定的真实结果结算一次（扣下注、加派彩）；往返缓存的 pagehide 不停桌', async () => {
    const { useProfile } = await import('../src/store/profileStore');
    const { useGame } = await import('../src/store/gameStore');
    const { startLocalSlot, slotCommand } = await import('../src/net/localSlot');
    useProfile.setState({ chips: 1000 });
    startLocalSlot('fox-fortune');
    const before = useProfile.getState().chips;
    expect(slotCommand({ type: 'spin', bet: 100 }, { round: useGame.getState().slot!.round })).toBeNull();
    const v = useGame.getState().slot!;
    expect(v.phase).toBe('spinning');
    // 进入往返缓存：页面可能原样回来，不停桌、不结算
    fire('pagehide', { persisted: true });
    expect(useProfile.getState().chips).toBe(before);
    expect(slotCommand({ type: 'stop' }, { round: useGame.getState().slot!.round })).toBeNull();
    // 真正卸载：按这一转的真实结果结算（转动前就确定了）
    fire('pagehide', { persisted: false });
    const after = useProfile.getState().chips;
    const stats = useProfile.getState().stats.slot;
    expect(stats.spins).toBe(1);
    expect(stats.totalBet).toBe(100);
    expect(after - before).toBe(stats.totalPayout - stats.totalBet);
    // 桌已经停了：再卸载一次不会重复结算
    fire('pagehide', { persisted: false });
    expect(useProfile.getState().chips).toBe(after);
    expect(slotCommand({ type: 'spin', bet: 100 }, { round: 1 })).toBe('机器还没有准备好');
  });
});

describe('防重复结算记录的清理', () => {
  const facts = (spinId: string): SlotSpinFacts => ({ spinId, machineId: 'royal-lion', bet: 10, payout: 0, profit: -10, multiple: 0, tier: 'none' as SlotSpinFacts['tier'], scatters: 0 });

  it('AUDL-03 数据库第 6 版有按时间的索引；超过保留期的记录被删除，最近的保留并且照样防止重复结算', () => {
    const db = openDatabase(':memory:');
    expect((db.prepare('SELECT version FROM schema_meta').get() as { version: number }).version).toBeGreaterThanOrEqual(6);
    expect(db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_events_created'").get()).toBeTruthy();
    const acc = new AccountService(db);
    const { userId: id } = acc.loginWithIdentity({ provider: 'dev', subject: 'audit-prune' });
    expect(acc.recordSlot(id, 'old:slot:1', facts('1'), true)).not.toBeNull();
    expect(acc.recordSlot(id, 'new:slot:2', facts('2'), true)).not.toBeNull();
    const now = Date.now();
    db.prepare("UPDATE processed_events SET created_at = ? WHERE event_key = 'old:slot:1'").run(now - EVENT_RETENTION_MS - 1000);
    expect(acc.pruneEvents(now)).toBe(1);
    const keys = (db.prepare('SELECT event_key FROM processed_events').all() as { event_key: string }[]).map((r) => r.event_key);
    expect(keys).toEqual(['new:slot:2']);
    // 最近的记录还在：同一转重放不会再结算
    expect(acc.recordSlot(id, 'new:slot:2', facts('2'), true)).toBeNull();
    expect(acc.pruneEvents(now)).toBe(0);
  });
});
