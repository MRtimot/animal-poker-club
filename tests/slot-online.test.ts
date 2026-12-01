// 老虎机（登录玩家）：服务器裁决、账号虚拟筹码每转只结算一次、重复 / 过期 / 非法请求、转动途中离开、重新连接、补给；在线房间不接受老虎机
import { describe, expect, it } from 'vitest';
import { openDatabase } from '../server/db/database';
import { AccountService } from '../server/account/accounts';
import { RoomServer } from '../server/rooms';
import { DEFAULT_ANIMAL } from '../src/core/player/profile';
import { evaluateSpin } from '../src/core/slot/evaluate';
import { MACHINES } from '../src/core/slot/machines';
import type { SlotView } from '../src/core/slot/types';
import { parseServerMessage } from '../src/net/validate';
import { REFILL_USED_UP, refillDay } from '../src/core/refill';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(cond: () => boolean, ms = 6000, what = '') {
  const t = Date.now();
  while (!cond()) {
    if (Date.now() - t > ms) throw new Error('等待超时 ' + what);
    await wait(5);
  }
}

const SOLO = (machine: string) => ({ opponents: [], startingChips: 1000, smallBlind: 10, bigBlind: 20, slot: { machine } });

function setup() {
  const db = openDatabase(':memory:');
  const accounts = new AccountService(db);
  const { userId } = accounts.loginWithIdentity({ provider: 'dev', subject: 'slot', name: '测试' });
  const rooms = new RoomServer({ pace: 0.01, turnTimeMs: 500, disconnectGraceMs: 50, accounts });
  const conn = (uid: string | null, sessionId?: string) => {
    const out = { msgs: [] as any[], slot: null as SlotView | null, room: null as any, welcome: null as any, h: null as any, send: (_m: any) => undefined as void, n: 0 };
    out.h = rooms.connect(
      {
        send: (m) => {
          const x = JSON.parse(JSON.stringify(m));
          out.msgs.push(x);
          if (x.t === 'room') out.room = x.room;
          if (x.t === 'slotState') out.slot = x.view;
          if (x.t === 'welcome') out.welcome = x;
        },
      },
      { userId: uid },
    );
    out.send = (m) => out.h.onMessage(JSON.stringify(m));
    out.send({ t: 'hello', profile: { name: 'x', animal: DEFAULT_ANIMAL }, ...(sessionId ? { sessionId } : {}) });
    return out;
  };
  const achChips = () => Object.keys(accounts.getState(userId).achievements).length * 100;
  return { db, accounts, userId, rooms, conn, achChips };
}
type C = ReturnType<ReturnType<typeof setup>['conn']>;
let ids = 0;
const spin = (a: C, bet: number, round = a.slot!.round, id = 's' + ++ids) => {
  a.send({ t: 'slot', cmd: { type: 'spin', bet }, actionId: id, round });
  return id;
};
const ackOf = (a: C, id: string) => a.msgs.filter((m) => m.t === 'ack' && m.actionId === id);

describe('老虎机：服务器裁决与账号结算', () => {
  it('SLOTO-01 单人机器：账号的虚拟筹码；转动中视图只有停止位置；公开后余额 = 之前 − 下注 + 派彩；账号只结算一次', async () => {
    const { accounts, userId, rooms, conn, achChips } = setup();
    const a = conn(userId);
    a.send({ t: 'startSolo', settings: SOLO('fox-fortune') });
    await until(() => a.slot?.phase === 'ready', 6000, '入座');
    expect(parseServerMessage(JSON.stringify({ t: 'slotState', view: a.slot }))).not.toBeNull();
    expect([a.slot!.economy, a.slot!.machineId, a.room.solo, a.room.settings.gameMode]).toEqual(['profile', 'fox-fortune', true, 'slot-machine']);
    const start = accounts.chipsOf(userId);
    expect(a.slot!.balance).toBe(start);
    spin(a, 50);
    await until(() => a.slot?.phase === 'spinning');
    expect(a.slot!.outcome).toBeNull();
    expect(a.slot!.balance).toBe(start - 50);
    const stops = a.slot!.spin!.stops;
    await until(() => a.slot?.phase === 'ready' && !!a.slot.outcome, 6000, '公开');
    const payout = evaluateSpin(MACHINES['fox-fortune'], stops, 50).payout;
    expect(a.slot!.outcome!.payout).toBe(payout);
    expect(a.slot!.balance).toBe(start - 50 + payout);
    await wait(30);
    const st = accounts.getState(userId);
    expect(accounts.chipsOf(userId)).toBe(start - 50 + payout + achChips());
    expect(st.stats.slot.spins).toBe(1);
    expect(st.stats.slot.machines['fox-fortune'].spins).toBe(1);
    expect(st.achievements.slot_first).toBeTruthy();
    // 服务器把结算推送给客户端（经验 / 成就）
    expect(a.msgs.some((m) => m.t === 'progress')).toBe(true);
    rooms.dispose();
  });

  it('SLOTO-02 重复的请求只执行一次；过期的第几转、转动中再转、非法下注都被拒绝，余额不变', async () => {
    const { accounts, userId, rooms, conn } = setup();
    const a = conn(userId);
    a.send({ t: 'startSolo', settings: SOLO('royal-lion') });
    await until(() => a.slot?.phase === 'ready');
    const start = a.slot!.balance;
    for (const bad of [0, -5, 2.5, null, 'abc', 1e9, 7, Infinity]) {
      const id = spin(a, bad as number);
      await until(() => ackOf(a, id).length === 1);
      expect(ackOf(a, id)[0].ok, String(bad)).toBe(false);
    }
    expect(a.slot!.balance).toBe(start);
    expect(a.slot!.round).toBe(0);
    const id = spin(a, 5);
    // 同一个请求重发 5 次（连点 / 网络重发）
    for (let i = 0; i < 5; i++) a.send({ t: 'slot', cmd: { type: 'spin', bet: 5 }, actionId: id, round: 0 });
    await until(() => a.slot?.round === 1);
    await until(() => ackOf(a, id).length >= 5);
    expect(ackOf(a, id).filter((x) => x.duplicate).length).toBeGreaterThanOrEqual(4);
    // 新的请求但还带着上一转的局号
    const stale = spin(a, 5, 0);
    await until(() => ackOf(a, stale).length === 1);
    expect(ackOf(a, stale)[0]).toMatchObject({ ok: false });
    await until(() => a.slot?.phase === 'ready' && !!a.slot.outcome);
    expect(a.slot!.round).toBe(1);
    expect(accounts.getState(userId).stats.slot.spins).toBe(1);
    rooms.dispose();
  });

  it('SLOTO-03 转动途中离开：按真实结果结算一次（不能靠离开逃掉输的那一注）', async () => {
    const { accounts, userId, rooms, conn, achChips } = setup();
    const a = conn(userId);
    a.send({ t: 'startSolo', settings: SOLO('dark-moon') });
    await until(() => a.slot?.phase === 'ready');
    const start = accounts.chipsOf(userId);
    spin(a, 100);
    await until(() => a.slot?.phase === 'spinning');
    const stops = a.slot!.spin!.stops;
    a.send({ t: 'leaveRoom' });
    await until(() => a.room === null);
    await wait(80);
    const payout = evaluateSpin(MACHINES['dark-moon'], stops, 100).payout;
    expect(accounts.chipsOf(userId)).toBe(start - 100 + payout + achChips());
    expect(accounts.getState(userId).stats.slot.spins).toBe(1);
    rooms.dispose();
  });

  it('SLOTO-04 转动途中断线再连上（同一个会话）：拿到同一转、同一个停止位置，到点看到同一个结果；不会重复结算', async () => {
    const { accounts, userId, rooms, conn } = setup();
    const rooms2 = rooms as any;
    const a = conn(userId);
    a.send({ t: 'startSolo', settings: SOLO('panda-bamboo') });
    await until(() => a.slot?.phase === 'ready');
    // 让这一转慢一点，确保在转动途中重连
    await rooms2.mutate(a.room.code, null, (tx: any) => {
      tx.slot().opts.pace = 1;
      tx.touch();
    });
    spin(a, 20);
    await until(() => a.slot?.phase === 'spinning');
    const s1 = a.slot!.spin!;
    a.h.onClose();
    const b = conn(userId, a.welcome.sessionId);
    await until(() => b.slot !== null, 6000, '重连');
    expect(b.slot!.phase).toBe('spinning');
    expect(b.slot!.spin!.spinId).toBe(s1.spinId);
    expect(b.slot!.spin!.stops).toEqual(s1.stops);
    await until(() => b.slot?.phase === 'ready' && !!b.slot.outcome, 8000, '公开');
    expect(b.slot!.outcome!.stops).toEqual(s1.stops);
    await wait(30);
    expect(accounts.getState(userId).stats.slot.spins).toBe(1);
    rooms.dispose();
  }, 15_000); // 真实等待转轮停下（约 4.3 秒），默认 5 秒的上限太紧，机器忙时偶尔超时

  it('SLOTO-05 补给：账号虚拟筹码不够最低下注时每天 3 次（与 21 点、百家乐共用）；用完后服务器拒绝并说明原因', async () => {
    const { accounts, userId, rooms, conn, db } = setup();
    db.prepare('UPDATE player_progress SET virtual_chips = 3, refill_day = ?, refill_used = 2 WHERE user_id = ?').run(refillDay(), userId);
    const a = conn(userId);
    a.send({ t: 'startSolo', settings: SOLO('tiger-rush') });
    await until(() => a.slot?.phase === 'ready');
    expect([a.slot!.balance, a.slot!.refillsLeft]).toEqual([3, 1]);
    a.send({ t: 'slot', cmd: { type: 'rebuy' }, actionId: 'rb1', round: a.slot!.round });
    await until(() => a.slot?.balance === 500);
    expect(accounts.chipsOf(userId)).toBe(500);
    expect(a.slot!.refillsLeft).toBe(0);
    db.prepare('UPDATE player_progress SET virtual_chips = 3 WHERE user_id = ?').run(userId);
    a.send({ t: 'slot', cmd: { type: 'rebuy' }, actionId: 'rb2', round: a.slot!.round });
    await until(() => ackOf(a, 'rb2').length === 1);
    expect([ackOf(a, 'rb2')[0].ok, ackOf(a, 'rb2')[0].message]).toEqual([false, REFILL_USED_UP]);
    rooms.dispose();
  });

  it('SLOTO-06 在线多人房间不接受老虎机：建房时当作德州扑克，大厅里切换到老虎机被拒绝；单人设置不接受同桌', async () => {
    const { rooms, conn } = setup();
    const a = conn(null);
    a.send({ t: 'createRoom', settings: { gameMode: 'slot-machine', maxPlayers: 4, startingChips: 1000, smallBlind: 10, bigBlind: 20, turnSeconds: 30 } });
    await until(() => !!a.room);
    expect(a.room.settings.gameMode).toBe('texas-holdem');
    a.send({ t: 'setMode', gameMode: 'slot-machine' });
    await until(() => a.msgs.some((m) => m.t === 'error' && /没有这个游戏模式/.test(m.message)));
    expect(a.room.settings.gameMode).toBe('texas-holdem');
    const b = conn(null);
    b.send({ t: 'startSolo', settings: { ...SOLO('royal-lion'), opponents: [{ personality: 'smartCat', difficulty: 'easy' }] } });
    await until(() => b.msgs.some((m) => m.t === 'error'));
    expect(b.room).toBeNull();
    const c = conn(null);
    c.send({ t: 'startSolo', settings: SOLO('no-such-machine') });
    await until(() => c.msgs.some((m) => m.t === 'error'));
    rooms.dispose();
  });

  it('SLOTO-07 没有账号系统的单人机器（游客连到服务器）：练习用的虚拟金币，不碰任何账号', async () => {
    const db = openDatabase(':memory:');
    void db;
    const rooms = new RoomServer({ pace: 0.01, turnTimeMs: 500, disconnectGraceMs: 50 });
    const out = { slot: null as SlotView | null };
    const h = rooms.connect({ send: (m) => void (m.t === 'slotState' && (out.slot = JSON.parse(JSON.stringify(m.view)))) });
    h.onMessage(JSON.stringify({ t: 'hello', profile: { name: 'g', animal: DEFAULT_ANIMAL } }));
    h.onMessage(JSON.stringify({ t: 'startSolo', settings: SOLO('royal-lion') }));
    await until(() => out.slot?.phase === 'ready');
    expect([out.slot!.economy, out.slot!.balance]).toEqual(['table', 1000]);
    h.onMessage(JSON.stringify({ t: 'slot', cmd: { type: 'spin', bet: 25 }, actionId: 'g1', round: 0 }));
    await until(() => out.slot?.phase === 'ready' && !!out.slot.outcome);
    expect(out.slot!.balance).toBe(1000 - 25 + out.slot!.outcome!.payout);
    rooms.dispose();
  });
});
