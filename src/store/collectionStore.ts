// 圣诞收藏的本机存档与管理（CollectionManager / UnlockManager / EquipManager / ShowcaseManager）。
// 离线优先：保存在本机（localStorage，与其他存档同样的安全读写），不需要任何付费服务。
// 每个身份（游客 / 每个账号）分开记录，因为解锁是按“这一季”的统计增加量算的，不同身份的统计不同。
// 装备只改变外观：动物 / 装扮走动物创建器同一条路（保存角色 → 同步到服务器 → 其他玩家看得到）；
// 牌背 / 筹码 / 牌桌走原有的外观系统；称号 / 头像框写进玩家资料（服务器按白名单接受）。
// 注意：本机存档可以被玩家自己修改；第一版的收藏只是装扮，不涉及任何金币、经验或结果。
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  CHRISTMAS_COLLECTION,
  COLLECTION_SAVE_VERSION,
  EMPTY_EQUIPPED,
  ITEM_BY_ID,
  MILESTONES,
  evaluateUnlocks,
  migrateCollection,
  seasonCounters,
  snapshot,
  type CollectionSave,
  type EquippedCosmetics,
  type OwnerCollectionSave,
  type SeasonCollectionSave,
} from '../core/season/collection';
import { safeStorage } from '../utils/format';
import { useProfile } from './profileStore';
import { useAccount } from './accountStore';
import { useSeason } from './seasonStore';
import { christmasOutfitFor } from '../three/season/seasonalLook';
import type { Stats } from '../progress/progression';

export const COLLECTION_KEY = 'apc-xmas-collection';

const RANK = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'];
/** 一批里最稀有的那件（揭晓时展示它） */
const bestOf = (ids: string[]) => [...ids].sort((a, b) => RANK.indexOf(ITEM_BY_ID.get(b)?.rarity ?? 'COMMON') - RANK.indexOf(ITEM_BY_ID.get(a)?.rarity ?? 'COMMON'))[0];

/** 现在是谁（游客 / 某个账号） */
export function ownerKey(): string {
  const a = useAccount.getState();
  return a.status === 'signedIn' && a.account ? `acct-${a.account.createdAt}` : 'guest';
}

interface CollectionState {
  save: CollectionSave;
  /** 刚解锁、还没播放揭晓动画的物品（不保存）；同一次解锁很多件时只揭晓最稀有的一件，其他合并成“等 N 件” */
  reveal: string[];
  revealMore: number[];
  /** 这次打开以来新收集的（界面上标记“新”；不保存） */
  fresh: string[];
  /** 检查有没有新解锁（每次统计变化时调用）；返回新解锁的物品 */
  check: (stats: Stats, seasonKey: string) => string[];
  equip: (id: string) => string | null;
  unequip: (slot: keyof EquippedCosmetics) => void;
  /** 装备里程碑称号（必须已经达到那个里程碑）；返回错误原因或 null */
  equipMilestone: (pct: number, seasonKey: string) => string | null;
  setShowcase: (ids: string[]) => void;
  shiftReveal: () => void;
  /** 仅开发调试 */
  debugUnlock: (id: string, seasonKey: string) => void;
  debugReset: () => void;
}

const storage = createJSONStorage(() => ({
  getItem: (k: string) => safeStorage()?.getItem(k) ?? null,
  setItem: (k: string, v: string) => {
    try {
      safeStorage()?.setItem(k, v);
    } catch {
      /* 存储已满：这次打开期间仍然有效 */
    }
  },
  removeItem: (k: string) => safeStorage()?.removeItem(k),
}));

const owner = (save: CollectionSave, key = ownerKey()): OwnerCollectionSave => save.owners[key] ?? { seasons: {}, equipped: { ...EMPTY_EQUIPPED } };
const seasonOf = (o: OwnerCollectionSave, key: string): SeasonCollectionSave => o.seasons[key] ?? { baseline: null, collected: {}, showcase: [] };

function withOwner(save: CollectionSave, fn: (o: OwnerCollectionSave) => OwnerCollectionSave): CollectionSave {
  const key = ownerKey();
  return { ...save, v: COLLECTION_SAVE_VERSION, owners: { ...save.owners, [key]: fn(owner(save, key)) } };
}

export const useCollection = create<CollectionState>()(
  persist(
    (set, get) => ({
      save: { v: COLLECTION_SAVE_VERSION, owners: {} },
      reveal: [],
      revealMore: [],
      fresh: [],
      check: (stats, seasonKey) => {
        const now = snapshot(stats);
        const o = owner(get().save);
        const s = seasonOf(o, seasonKey);
        // 第一次在这一季：记下基线（这之前的统计不算进这一季）
        if (!s.baseline) {
          set({ save: withOwner(get().save, (x) => ({ ...x, seasons: { ...x.seasons, [seasonKey]: { ...s, baseline: now } } })) });
          return [];
        }
        const collected = new Set(Object.keys(s.collected));
        const fresh = evaluateUnlocks(seasonCounters(now, s.baseline), collected);
        if (!fresh.length) return [];
        const t = Date.now();
        set({
          save: withOwner(get().save, (x) => {
            const cur = seasonOf(x, seasonKey);
            const add = Object.fromEntries(fresh.filter((id) => !(id in cur.collected)).map((id) => [id, t]));
            return { ...x, seasons: { ...x.seasons, [seasonKey]: { ...cur, collected: { ...cur.collected, ...add } } } };
          }),
          reveal: [...get().reveal, bestOf(fresh)],
          revealMore: [...get().revealMore, fresh.length - 1],
          fresh: [...get().fresh, ...fresh],
        });
        return fresh;
      },
      equip: (id) => {
        const item = ITEM_BY_ID.get(id);
        if (!item) return '没有这件物品';
        const o = owner(get().save);
        const owned = Object.values(o.seasons).some((s) => id in s.collected);
        if (!owned) return '还没有收集到';
        const e = item.effect;
        switch (e.kind) {
          case 'animal': {
            const p = useProfile.getState();
            p.setAnimal(christmasOutfitFor({ ...p.animal, species: e.species }));
            return null;
          }
          case 'outfit': {
            const p = useProfile.getState();
            p.setAnimal({ ...p.animal, ...e.patch });
            return null;
          }
          case 'cardBack':
          case 'chip':
          case 'table':
          case 'vfx':
          case 'frame':
          case 'title':
          case 'emote': {
            const slot = ({ cardBack: 'cardBack', chip: 'chip', table: 'table', vfx: 'vfx', frame: 'frame', title: 'title', emote: 'emote' } as const)[e.kind];
            set({ save: withOwner(get().save, (x) => ({ ...x, equipped: { ...x.equipped, [slot]: id } })) });
            return null;
          }
          default:
            return '这件物品不需要装备';
        }
      },
      equipMilestone: (pct, seasonKey) => {
        const m = MILESTONES.find((x) => x.pct === pct);
        if (!m) return '没有这个里程碑';
        const n = Object.keys(seasonOf(owner(get().save), seasonKey).collected).length;
        if ((n / CHRISTMAS_COLLECTION.length) * 100 < pct) return '还没有达到这个里程碑';
        set({ save: withOwner(get().save, (x) => ({ ...x, equipped: { ...x.equipped, title: `milestone-${pct}` } })) });
        return null;
      },
      unequip: (slot) => set({ save: withOwner(get().save, (x) => ({ ...x, equipped: { ...x.equipped, [slot]: null } })) }),
      setShowcase: (ids) => {
        const key = useSeason.getState().key;
        set({
          save: withOwner(get().save, (x) => {
            const cur = seasonOf(x, key);
            return { ...x, seasons: { ...x.seasons, [key]: { ...cur, showcase: ids.filter((id) => id in cur.collected).slice(0, 6) } } };
          }),
        });
      },
      shiftReveal: () => set({ reveal: get().reveal.slice(1), revealMore: get().revealMore.slice(1) }),
      debugUnlock: (id, seasonKey) => {
        if (!import.meta.env.DEV || !ITEM_BY_ID.has(id)) return;
        set({
          save: withOwner(get().save, (x) => {
            const cur = seasonOf(x, seasonKey);
            return { ...x, seasons: { ...x.seasons, [seasonKey]: { ...cur, collected: { ...cur.collected, [id]: Date.now() } } } };
          }),
          reveal: [...get().reveal, id],
          revealMore: [...get().revealMore, 0],
          fresh: [...get().fresh, id],
        });
      },
      debugReset: () => {
        if (!import.meta.env.DEV) return;
        set({ save: withOwner(get().save, () => ({ seasons: {}, equipped: { ...EMPTY_EQUIPPED } })), reveal: [], revealMore: [], fresh: [] });
      },
    }),
    {
      name: COLLECTION_KEY,
      storage,
      version: COLLECTION_SAVE_VERSION,
      partialize: (s) => ({ save: s.save }) as unknown as CollectionState,
      // 任何版本、任何损坏的存档都先迁移 / 清理（绝不因为收藏让游戏打不开）
      migrate: (old) => ({ save: migrateCollection((old as { save?: unknown } | null)?.save ?? old) }) as unknown as CollectionState,
      merge: (persisted, current) => ({ ...current, save: migrateCollection((persisted as { save?: unknown } | null)?.save) }),
    },
  ),
);

// ───────────── 读取 ─────────────

export function ownerSave(save = useCollection.getState().save): OwnerCollectionSave {
  return owner(save);
}

/** 某一季已经收集的物品 */
export function collectedIn(seasonKey: string, save = useCollection.getState().save): Record<string, number> {
  return seasonOf(owner(save), seasonKey).collected;
}

/** 所有季节里拥有的物品（往年的收藏不会消失） */
export function ownedAll(save = useCollection.getState().save): Set<string> {
  return new Set(Object.values(owner(save).seasons).flatMap((s) => Object.keys(s.collected)));
}

export function equipped(save = useCollection.getState().save): EquippedCosmetics {
  return owner(save).equipped;
}

export const TOTAL_ITEMS = CHRISTMAS_COLLECTION.length;
