// 游客存档保护：向浏览器申请“持久存储”，并在几个关键时刻温和地提醒导出备份。
// 游客进度只保存在这台设备的浏览器里（线上没有云存档）；浏览器可能在空间不足或长时间没有访问时清除网站数据。
// 这里不上传、不收集任何东西：提醒记录只保存在本机，也不写进存档文件（每台设备各自提醒）。
import { levelFromXp } from '../progress/progression';
import { ITEM_BY_ID, type Rarity } from '../core/season/collection';
import { safeStorage } from '../utils/format';

export const HINTS_KEY = 'apc-backup-hints';

/** 提醒的时刻（每种只提醒一次） */
export type BackupMoment = 'level2' | 'rare' | 'collection25';

export const BACKUP_MOMENTS: BackupMoment[] = ['level2', 'rare', 'collection25'];

const RARE_UP: Rarity[] = ['RARE', 'EPIC', 'LEGENDARY'];

export interface HintRecord {
  /** 已经提醒过的时刻 */
  shown: BackupMoment[];
  /** 玩家选择“不再提醒” */
  off: boolean;
  /** 最近一次导出存档的时间 */
  exportedAt: number;
}

const EMPTY: HintRecord = { shown: [], off: false, exportedAt: 0 };

export function readHints(): HintRecord {
  try {
    const raw = JSON.parse(safeStorage()?.getItem(HINTS_KEY) ?? 'null');
    if (!raw || typeof raw !== 'object') return { ...EMPTY, shown: [] };
    return {
      shown: Array.isArray(raw.shown) ? raw.shown.filter((m: unknown): m is BackupMoment => BACKUP_MOMENTS.includes(m as BackupMoment)) : [],
      off: raw.off === true,
      exportedAt: typeof raw.exportedAt === 'number' && Number.isFinite(raw.exportedAt) ? raw.exportedAt : 0,
    };
  } catch {
    return { ...EMPTY, shown: [] };
  }
}

function writeHints(r: HintRecord) {
  try {
    safeStorage()?.setItem(HINTS_KEY, JSON.stringify(r));
  } catch {
    /* 存储已满：这次打开期间不再提醒即可 */
  }
}

/** 现在已经达到的提醒时刻（只看本机进度：等级、拥有的收藏） */
export function reachedMoments(xp: number, owned: Iterable<string>, totalItems: number): BackupMoment[] {
  const ids = [...owned];
  const out: BackupMoment[] = [];
  if (levelFromXp(xp) >= 2) out.push('level2');
  if (ids.some((id) => RARE_UP.includes(ITEM_BY_ID.get(id)?.rarity as Rarity))) out.push('rare');
  if (totalItems > 0 && ids.filter((id) => ITEM_BY_ID.has(id)).length / totalItems >= 0.25) out.push('collection25');
  return out;
}

/** 要显示的提醒（没有就返回 null）：达到了、还没提醒过、玩家没有关闭 */
export function dueMoment(reached: BackupMoment[], rec: HintRecord): BackupMoment | null {
  if (rec.off) return null;
  return reached.find((m) => !rec.shown.includes(m)) ?? null;
}

/** 关闭提醒：现在已经达到的时刻都算提醒过（同时达到几个时只提醒一次） */
export function dismissHints(reached: BackupMoment[], forever = false) {
  const r = readHints();
  writeHints({ ...r, shown: [...new Set([...r.shown, ...reached])], off: r.off || forever });
}

/** 导出了存档：现在已经达到的时刻不必再提醒 */
export function noteExported(reached: BackupMoment[] = []) {
  const r = readHints();
  writeHints({ ...r, shown: [...new Set([...r.shown, ...reached])], exportedAt: Date.now() });
}

export const MOMENT_TEXT: Record<BackupMoment, string> = {
  level2: '你升级了！',
  rare: '你收集到了稀有藏品！',
  collection25: '圣诞收藏已经完成四分之一！',
};

let persistAsked = false;

/**
 * 向浏览器申请持久存储（降低存档被自动清除的机会，但不保证）。
 * 每次打开页面最多申请一次；已经是持久存储、或浏览器不支持时什么都不做。
 * 只在玩家已经有进度时调用：个别浏览器（Firefox）会询问玩家，没有进度时不该打扰。
 */
export async function requestPersistence(): Promise<boolean | null> {
  if (persistAsked) return null;
  const storage = typeof navigator !== 'undefined' ? (navigator as Navigator & { storage?: StorageManager }).storage : undefined;
  if (!storage?.persist) return null;
  persistAsked = true;
  try {
    if (storage.persisted && (await storage.persisted())) return true;
    return await storage.persist();
  } catch {
    return null;
  }
}

/** 仅测试用 */
export function resetPersistenceForTest() {
  persistAsked = false;
}
