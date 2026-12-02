// 圣诞收藏：登记表（全部纯装扮）、确定的解锁、只算这一季、不会重复、存档版本与迁移、装备、身份分开、
// 在线称号 / 头像框白名单、里程碑，以及与牌局完全分开。
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  CATEGORY_INFO,
  CHRISTMAS_COLLECTION,
  ITEM_BY_ID,
  MILESTONES,
  cleanFlair,
  completion,
  evaluateUnlocks,
  migrateCollection,
  seasonCounters,
  snapshot,
  titleText,
  type Baseline,
  type CollectionCategory,
  type SeasonCounters,
} from '../src/core/season/collection';
import { EMPTY_STATS, type Stats } from '../src/progress/progression';
import { sanitizeAnimal, DEFAULT_ANIMAL } from '../src/core/player/profile';
import { isCardSkin, isChipSkin, isTableTheme } from '../src/three/skins';
import { CHRISTMAS_EMOTES } from '../src/core/protocol';

const g = globalThis as any;
const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 };
};
g.window ??= globalThis;
g.addEventListener ??= () => {};
g.removeEventListener ??= () => {};
g.localStorage ??= mem();
g.sessionStorage ??= mem();

const zero = (): SeasonCounters => ({ plays: 0, wins: 0, texas: 0, texasWins: 0, bj: 0, bjWins: 0, blackjacks: 0, bac: 0, bacWins: 0, tieWins: 0, slot: 0, slotWins: 0, bigWins: 0, modes: 0, machines: { 'royal-lion': 0, 'fox-fortune': 0, 'panda-bamboo': 0, 'tiger-rush': 0, 'dark-moon': 0 } });
const huge = (): SeasonCounters => ({ plays: 9999, wins: 9999, texas: 9999, texasWins: 9999, bj: 9999, bjWins: 9999, blackjacks: 99, bac: 9999, bacWins: 9999, tieWins: 99, slot: 9999, slotWins: 9999, bigWins: 99, modes: 4, machines: { 'royal-lion': 999, 'fox-fortune': 999, 'panda-bamboo': 999, 'tiger-rush': 999, 'dark-moon': 999 } });
const statsWith = (o: { hands?: number; won?: number; spins?: number }): Stats => {
  const s = JSON.parse(JSON.stringify(EMPTY_STATS)) as Stats;
  s.handsPlayed = o.hands ?? 0;
  s.handsWon = o.won ?? 0;
  s.slot.spins = o.spins ?? 0;
  return s;
};

describe('登记表', () => {
  it('COL-01 每件物品都是纯装扮、编号唯一、效果都指向真实存在的外观；每个类别都有物品', () => {
    expect(new Set(CHRISTMAS_COLLECTION.map((x) => x.id)).size).toBe(CHRISTMAS_COLLECTION.length);
    expect(CHRISTMAS_COLLECTION.length).toBeGreaterThanOrEqual(45);
    for (const c of Object.keys(CATEGORY_INFO) as CollectionCategory[]) expect(CHRISTMAS_COLLECTION.some((x) => x.category === c), c).toBe(true);
    for (const x of CHRISTMAS_COLLECTION) {
      expect(x.cosmeticOnly).toBe(true);
      expect(x.season).toBe('CHRISTMAS');
      const e = x.effect;
      if (e.kind === 'cardBack') expect(isCardSkin(e.skin), x.id).toBe(true);
      if (e.kind === 'chip') expect(isChipSkin(e.skin), x.id).toBe(true);
      if (e.kind === 'table') expect(isTableTheme(e.theme), x.id).toBe(true);
      if (e.kind === 'emote') expect(CHRISTMAS_EMOTES).toContain(e.emoji);
      // 装扮的每个值都能通过服务器的外观校验（不会在别的玩家那里变回默认）
      if (e.kind === 'outfit') {
        const a = sanitizeAnimal({ ...DEFAULT_ANIMAL, ...e.patch });
        for (const [k, v] of Object.entries(e.patch)) expect((a as unknown as Record<string, unknown>)[k], `${x.id}.${k}`).toBe(v);
      }
    }
    // 登记表里没有任何会改变结果的字段
    const src = fs.readFileSync(path.resolve(__dirname, '../src/core/season/collection.ts'), 'utf8');
    expect(src).not.toMatch(/winRate|payoutBonus|odds|rngBias|luck\s*:/i);
  });

  it('COL-02 每一件都能靠正常游戏拿到（没有永远拿不到的物品）；全部收集 = 100%', () => {
    const all = evaluateUnlocks(huge(), new Set());
    expect(all.length).toBe(CHRISTMAS_COLLECTION.length);
    expect(completion(all.length)).toBe(100);
  });
});

describe('解锁', () => {
  it('COL-03 确定的：同样的进度永远得到同样的结果；什么都没玩就什么都没有', () => {
    expect(evaluateUnlocks(zero(), new Set())).toEqual([]);
    const c = { ...zero(), plays: 1, texas: 1, modes: 1 };
    const a = evaluateUnlocks(c, new Set());
    expect(a).toEqual(evaluateUnlocks(c, new Set()));
    expect(a).toContain('xmas-hat-santa');
    expect(a).toContain('xmas-emote-tree');
    expect(a).not.toContain('xmas-animal-lion');
  });

  it('COL-04 只算这一季：基线之前的统计不算；统计变小（换了身份）按 0 算', () => {
    const base = snapshot(statsWith({ hands: 500, won: 200 }));
    const now = snapshot(statsWith({ hands: 503, won: 201 }));
    const c = seasonCounters(now, base);
    expect(c.plays).toBe(3);
    expect(c.wins).toBe(1);
    expect(c.texas).toBe(3);
    expect(c.modes).toBe(1);
    const smaller = seasonCounters(snapshot(statsWith({ hands: 10 })), base);
    expect(smaller.plays).toBe(0);
  });

  it('COL-05 不会重复：已经拥有的不会再出现；收藏进度类的条件会连续生效（收齐老虎机 → 黑暗圣诞称号与暗月挂饰）', () => {
    const c = { ...zero(), slot: 20, plays: 20, modes: 1, machines: { 'royal-lion': 15, 'fox-fortune': 15, 'panda-bamboo': 15, 'tiger-rush': 15, 'dark-moon': 15 } };
    const first = evaluateUnlocks(c, new Set());
    expect(first).toEqual(expect.arrayContaining(['xmas-slot-royal', 'xmas-slot-moon', 'xmas-title-dark', 'xmas-special-moon']));
    const again = evaluateUnlocks(c, new Set(first));
    expect(again).toEqual([]);
    expect(new Set(first).size).toBe(first.length);
  });
});

describe('存档', () => {
  it('COL-06 迁移：旧格式（版本 0）、损坏的数据、不认识的物品、伪造的装备都安全处理，绝不让存档坏掉', () => {
    expect(migrateCollection(null).owners).toEqual({});
    expect(migrateCollection('garbage').owners).toEqual({});
    expect(migrateCollection([1, 2]).owners).toEqual({});
    const v0 = migrateCollection({ seasons: { 'christmas-2026': { collected: ['xmas-hat-santa', 'fake-item'], baseline: { plays: 5, machines: { 'dark-moon': 2 } } } } });
    expect(v0.v).toBe(1);
    expect(Object.keys(v0.owners.guest.seasons['christmas-2026'].collected)).toEqual(['xmas-hat-santa']);
    expect(v0.owners.guest.seasons['christmas-2026'].baseline?.plays).toBe(5);
    expect(v0.owners.guest.seasons['christmas-2026'].baseline?.machines['dark-moon']).toBe(2);
    const forged = migrateCollection({
      v: 1,
      owners: { guest: { seasons: { 'christmas-2026': { collected: { 'xmas-card-dark': 1 } }, 'hack-season': {} }, equipped: { cardBack: 'xmas-chip-gold', chip: 'xmas-chip-gold', title: 'milestone-50', frame: '<img>' } } },
    });
    expect(Object.keys(forged.owners.guest.seasons)).toEqual(['christmas-2026']);
    expect(forged.owners.guest.equipped.cardBack).toBeNull();
    expect(forged.owners.guest.equipped.chip).toBe('xmas-chip-gold');
    expect(forged.owners.guest.equipped.title).toBe('milestone-50');
    expect(forged.owners.guest.equipped.frame).toBeNull();
    // 未来版本多出来的字段不会让读取失败
    expect(() => migrateCollection({ v: 9, owners: { guest: { seasons: {}, equipped: {}, newThing: [1, 2] } } })).not.toThrow();
  });

  it('COL-07 存档与装备：第一次只记基线；之后的进度才解锁；装备写进存档；刷新后还在；未拥有的不能装备', async () => {
    const { useCollection, collectedIn, equipped, COLLECTION_KEY } = await import('../src/store/collectionStore');
    const { useProfile } = await import('../src/store/profileStore');
    const key = 'christmas-2026';
    useProfile.setState({ stats: statsWith({ hands: 100, won: 40 }) });
    expect(useCollection.getState().check(useProfile.getState().stats, key)).toEqual([]);
    expect(Object.keys(collectedIn(key))).toEqual([]);
    const fresh = useCollection.getState().check(statsWith({ hands: 106, won: 41 }), key);
    expect(fresh).toEqual(expect.arrayContaining(['xmas-hat-santa', 'xmas-sweater', 'xmas-emote-tree', 'xmas-emote-gift', 'xmas-title-merry', 'xmas-card-snowflake']));
    expect(useCollection.getState().check(statsWith({ hands: 106, won: 41 }), key)).toEqual([]);
    expect(useCollection.getState().equip('xmas-animal-lion')).toBe('还没有收集到');
    expect(useCollection.getState().equip('xmas-card-snowflake')).toBeNull();
    expect(equipped().cardBack).toBe('xmas-card-snowflake');
    expect(useCollection.getState().equip('xmas-sweater')).toBeNull();
    expect(useProfile.getState().animal.outfit).toBe('xmasSweater');
    expect(useCollection.getState().equip('xmas-title-merry')).toBeNull();
    expect(titleText(equipped().title)).toBe('圣诞赢家');
    // 刷新：从本机存档读回来
    const raw = JSON.parse(localStorage.getItem(COLLECTION_KEY)!);
    expect(raw.state.save.owners.guest.equipped.cardBack).toBe('xmas-card-snowflake');
    // 模拟刷新：内存里清空（这一步也会写存档），再把刷新前的存档放回去，从存档读取
    const before = localStorage.getItem(COLLECTION_KEY)!;
    useCollection.setState({ save: { v: 1, owners: {} } });
    localStorage.setItem(COLLECTION_KEY, before);
    await useCollection.persist.rehydrate();
    expect(Object.keys(collectedIn(key)).length).toBe(fresh.length);
    expect(equipped().title).toBe('xmas-title-merry');
    // 里程碑称号：没达到就不能装备
    expect(useCollection.getState().equipMilestone(100, key)).toBe('还没有达到这个里程碑');
  });
});

describe('在线与安全', () => {
  it('COL-08 在线的称号 / 头像框只接受登记表里的值（伪造的文字、HTML、不存在的框一律丢掉）', () => {
    expect(cleanFlair({ title: '圣诞赢家', frame: 'royal' })).toEqual({ title: '圣诞赢家', frame: 'royal' });
    expect(cleanFlair({ title: MILESTONES[4].title })).toEqual({ title: MILESTONES[4].title });
    expect(cleanFlair({ title: '<script>alert(1)</script>', frame: 'diamond' })).toBeUndefined();
    expect(cleanFlair({ title: '管理员', frame: 'snow' })).toEqual({ frame: 'snow' });
    expect(cleanFlair('x')).toBeUndefined();
    const server = fs.readFileSync(path.resolve(__dirname, '../server/rooms.ts'), 'utf8');
    expect(server.match(/cleanFlair\(p\?\.flair\)/g)?.length).toBe(2);
  });

  it('COL-09 收藏不读取、也不影响任何牌局代码；牌局代码也不读取收藏', () => {
    const root = path.resolve(__dirname, '..');
    const col = fs.readFileSync(path.join(root, 'src/core/season/collection.ts'), 'utf8');
    expect(col).not.toMatch(/from '\.\.\/(slot\/engine|table|blackjack|baccarat|cards|utils\/random)/);
    for (const f of ['src/core/slot/engine.ts', 'src/core/slot/evaluate.ts', 'src/core/table/engine.ts', 'src/core/blackjack/engine.ts', 'src/core/baccarat/engine.ts', 'src/core/utils/random.ts', 'src/progress/rewards.ts', 'server/account/accounts.ts']) {
      expect(fs.readFileSync(path.join(root, f), 'utf8'), f).not.toMatch(/collection/i);
    }
  });

  it('COL-10 里程碑：10 / 25 / 50 / 75 / 100%，奖励只有称号（不发金币、不发经验）', () => {
    expect(MILESTONES.map((m) => m.pct)).toEqual([10, 25, 50, 75, 100]);
    for (const m of MILESTONES) expect(Object.keys(m).sort()).toEqual(['pct', 'title']);
    expect(ITEM_BY_ID.get('xmas-animal-lion')?.unlock).toEqual({ type: 'COLLECTION_PROGRESS', pct: 75 });
  });
});

void (0 as unknown as Baseline);
