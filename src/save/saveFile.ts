// 本地存档的导出 / 导入（animal-poker-save.json）
// 游客进度只保存在浏览器里；导出文件让玩家可以备份，或者手动搬到另一台设备
import { ACHIEVEMENTS, normalizeStats, type RecentGame } from '../progress/progression';
import { sanitizeAnimal, sanitizeName } from '../core/player/profile';
import { useProfile, type SavedCharacter } from '../store/profileStore';
import { useSettings, type SettingsState } from '../store/settingsStore';
import { STARTING_CHIPS } from '../core/account/types';
import { isProfanityLevel } from '../core/character/profanity';
import { isSeasonPreference } from '../core/season/season';
import { COLLECTION_SAVE_VERSION, migrateCollection, type OwnerCollectionSave } from '../core/season/collection';
import { TOTAL_ITEMS, ownedAll, ownerKey, ownerSave, useCollection } from '../store/collectionStore';
import { noteExported, reachedMoments } from './backupHints';

export const SAVE_FORMAT = 'animal-poker-save';
export const SAVE_VERSION = 1;
export const SAVE_FILENAME = 'animal-poker-save.json';
const MAX_FILE_BYTES = 512 * 1024;
const MAX_XP = 1_000_000_000;

/**
 * 会写入存档文件的设置（不包含服务器地址、iPhone 静音模式、全屏、百家乐外观等只属于这台设备的设置）。
 * 第一版之后加入的声音 / 语音 / 脏话 / 节日偏好都是可选字段：旧存档没有这些字段时保持本机当前的设置。
 */
const SETTING_KEYS = [
  'quality', 'autoQuality', 'room', 'musicVolume', 'sfxVolume', 'ambientVolume', 'autoCamera', 'showFps', 'tutorialDone',
  'muted', 'cineVolume', 'uiVolume', 'voiceEnabled', 'voiceVolume', 'voiceRate', 'voiceNatural', 'aiTalk', 'trashTalk', 'subtitles', 'profanity',
  'seasonTheme', 'snowEffects', 'seasonFx', 'christmasAudio', 'christmasAnimals', 'haptics',
] as const;
type SavedSettings = Partial<Pick<SettingsState, (typeof SETTING_KEYS)[number]>>;

export interface SaveFile {
  format: typeof SAVE_FORMAT;
  version: number;
  exportedAt: number;
  profile: {
    name: string;
    animal: ReturnType<typeof sanitizeAnimal>;
    characters: SavedCharacter[];
    xp: number;
    stats: ReturnType<typeof normalizeStats>;
    achievements: Record<string, number>;
    recent: RecentGame[];
    createdCharacter: boolean;
    /** 虚拟金币（旧存档没有：按起始数额） */
    chips: number;
  };
  settings: SavedSettings;
  /** 节日收藏（已收集的物品、展示柜、装备的称号 / 头像框等，纯外观）；旧存档没有：导入时保留本机的收藏 */
  collection?: OwnerCollectionSave;
}

export function buildSave(): SaveFile {
  const p = useProfile.getState();
  const s = useSettings.getState() as any;
  return {
    format: SAVE_FORMAT,
    version: SAVE_VERSION,
    exportedAt: Date.now(),
    profile: {
      name: p.name,
      animal: p.animal,
      characters: p.characters,
      xp: p.xp,
      stats: p.stats,
      achievements: p.achievements,
      recent: p.recent,
      createdCharacter: p.createdCharacter,
      chips: p.chips,
    },
    settings: Object.fromEntries(SETTING_KEYS.map((k) => [k, s[k]])) as SavedSettings,
    collection: ownerSave(),
  };
}

/** 下载存档文件 */
export function exportSave() {
  const blob = new Blob([JSON.stringify(buildSave(), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = SAVE_FILENAME;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  // 刚导出过：现在已经达到的备份提醒时刻不必再提醒
  noteExported(reachedMoments(useProfile.getState().xp, ownedAll(), TOTAL_ITEMS));
}

/** 导入存档的错误：message 仍是原来的中文（不变），code 是稳定代码，界面按代码显示当前语言 */
export type SaveErrorCode = 'tooBig' | 'invalid' | 'notOurs' | 'newer';
export class SaveError extends Error {
  constructor(
    message: string,
    public code: SaveErrorCode,
  ) {
    super(message);
  }
}

const num = (v: unknown, min: number, max: number, def: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def);

function cleanSettings(x: any): SavedSettings {
  const out: any = {};
  if (!x || typeof x !== 'object') return out;
  if (['low', 'medium', 'high', 'ultra'].includes(x.quality)) out.quality = x.quality;
  if (['casino', 'penthouse', 'cabin'].includes(x.room)) out.room = x.room;
  for (const k of ['autoQuality', 'autoCamera', 'showFps', 'tutorialDone', 'muted', 'voiceEnabled', 'voiceNatural', 'aiTalk', 'trashTalk', 'subtitles', 'snowEffects', 'christmasAudio', 'christmasAnimals', 'haptics'])
    if (typeof x[k] === 'boolean') out[k] = x[k];
  for (const k of ['musicVolume', 'sfxVolume', 'ambientVolume', 'cineVolume', 'uiVolume', 'voiceVolume']) if (typeof x[k] === 'number') out[k] = num(x[k], 0, 1, 0.5);
  if (typeof x.voiceRate === 'number') out.voiceRate = num(x.voiceRate, 0.6, 1.6, 1);
  if (isProfanityLevel(x.profanity)) out.profanity = x.profanity;
  if (isSeasonPreference(x.seasonTheme)) out.seasonTheme = x.seasonTheme;
  if (x.seasonFx === 'full' || x.seasonFx === 'calm') out.seasonFx = x.seasonFx;
  return out;
}

/** 解析并校验存档文件；格式错误时抛出中文提示 */
export function parseSave(text: string): SaveFile {
  if (text.length > MAX_FILE_BYTES) throw new SaveError('存档文件过大', 'tooBig');
  let raw: any;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SaveError('这不是有效的存档文件', 'invalid');
  }
  if (!raw || raw.format !== SAVE_FORMAT || !raw.profile) throw new SaveError('这不是《动物扑克俱乐部》的存档文件', 'notOurs');
  if (typeof raw.version !== 'number' || raw.version > SAVE_VERSION) throw new SaveError('存档来自更新版本的游戏，请先更新游戏', 'newer');
  const p = raw.profile;
  const known = new Set(ACHIEVEMENTS.map((a) => a.id));
  const achievements: Record<string, number> = {};
  if (p.achievements && typeof p.achievements === 'object')
    for (const [k, v] of Object.entries(p.achievements)) if (known.has(k) && typeof v === 'number' && v > 0) achievements[k] = v;
  const characters: SavedCharacter[] = Array.isArray(p.characters)
    ? p.characters
        .filter((c: any) => c && typeof c === 'object' && typeof c.id === 'string')
        .slice(0, 12)
        .map((c: any) => ({ id: String(c.id).slice(0, 24), name: sanitizeName(c.name), animal: sanitizeAnimal(c.animal), createdAt: num(c.createdAt, 0, Date.now(), Date.now()) }))
    : [];
  const recent: RecentGame[] = Array.isArray(p.recent)
    ? p.recent
        .filter((r: any) => r && typeof r === 'object')
        .slice(0, 12)
        .map((r: any) => ({
          time: num(r.time, 0, Date.now(), Date.now()),
          mode: r.mode === 'online' ? 'online' : 'local',
          place: Math.floor(num(r.place, 1, 8, 1)),
          players: Math.floor(num(r.players, 2, 8, 2)),
          hands: Math.floor(num(r.hands, 0, 100000, 0)),
          chips: Math.floor(num(r.chips, 0, 1e9, 0)),
        }))
    : [];
  return {
    format: SAVE_FORMAT,
    version: SAVE_VERSION,
    exportedAt: num(raw.exportedAt, 0, Date.now() + 86400_000, Date.now()),
    profile: {
      name: sanitizeName(p.name),
      animal: sanitizeAnimal(p.animal),
      characters,
      xp: Math.floor(num(p.xp, 0, MAX_XP, 0)),
      stats: normalizeStats(p.stats),
      achievements,
      recent,
      createdCharacter: !!p.createdCharacter,
      chips: Math.floor(num(p.chips, 0, 1e9, STARTING_CHIPS)),
    },
    settings: cleanSettings(raw.settings),
    // 收藏用收藏系统自己的迁移 / 清理（未知物品、坏的日期、坏的装备都会被丢掉）
    ...(raw.collection && typeof raw.collection === 'object' ? { collection: migrateCollection({ v: COLLECTION_SAVE_VERSION, owners: { guest: raw.collection } }).owners.guest } : {}),
  };
}

/** 用存档替换当前本机进度 */
export function applySave(save: SaveFile) {
  useProfile.setState({ ...save.profile });
  if (Object.keys(save.settings).length) useSettings.getState().set(save.settings);
  if (save.collection) {
    const c = useCollection.getState().save;
    useCollection.setState({ save: { ...c, v: COLLECTION_SAVE_VERSION, owners: { ...c.owners, [ownerKey()]: save.collection } }, reveal: [], revealMore: [], fresh: [] });
  }
}

export function readFileText(file: File): Promise<string> {
  if (file.size > MAX_FILE_BYTES) return Promise.reject(new SaveError('存档文件过大', 'tooBig'));
  return file.text();
}
