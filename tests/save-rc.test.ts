// 发布候选审计：存档导出 / 导入要带上节日收藏，以及声音 / 语音 / 脏话 / 节日偏好。
// SAVE-RC-01 以前导出的文件只有 9 项基本设置、没有收藏：换设备导入后圣诞收藏（已收集的物品、装备的称号 / 头像框）
//            与圣诞声音 / 脏话强度等偏好全部丢失（浏览器实测：导入后头像框与称号变回空、脏话强度从“极端”变回“轻度”）
// SAVE-RC-02 导入的收藏与偏好经过清理（未知物品、坏的装备、超出范围的数值都被丢掉 / 限制）
// SAVE-RC-03 旧存档（没有这些字段）仍可导入，并且不会清掉本机现有的收藏与偏好
import { beforeEach, describe, expect, it } from 'vitest';
import { applySave, buildSave, parseSave } from '../src/save/saveFile';
import { useCollection, ownerSave } from '../src/store/collectionStore';
import { useSettings } from '../src/store/settingsStore';
import { EMPTY_EQUIPPED } from '../src/core/season/collection';

const SEASON = 'christmas-2026';
const owned = {
  seasons: { [SEASON]: { baseline: null, collected: { 'xmas-frame-snow': 1700000000000, 'xmas-title-merry': 1700000000001 }, showcase: ['xmas-frame-snow'] } },
  equipped: { ...EMPTY_EQUIPPED, frame: 'xmas-frame-snow', title: 'xmas-title-merry' },
};

beforeEach(() => {
  useCollection.setState({ save: { v: 1, owners: {} } });
  useSettings.getState().set({ christmasAudio: true, profanity: 'mild', muted: false, voiceRate: 1, snowEffects: true });
});

describe('发布候选：存档导出 / 导入', () => {
  it('SAVE-RC-01 导出 → 导入：节日收藏与声音 / 脏话 / 节日偏好都能搬到另一台设备', () => {
    useCollection.setState({ save: { v: 1, owners: { guest: owned } } });
    useSettings.getState().set({ christmasAudio: false, profanity: 'extreme', muted: true, voiceRate: 1.4, snowEffects: false, seasonFx: 'calm' });
    const text = JSON.stringify(buildSave());

    // “另一台设备”：收藏是空的，设置是默认值
    useCollection.setState({ save: { v: 1, owners: {} } });
    useSettings.getState().set({ christmasAudio: true, profanity: 'mild', muted: false, voiceRate: 1, snowEffects: true, seasonFx: 'full' });
    applySave(parseSave(text));

    const o = ownerSave();
    expect(Object.keys(o.seasons[SEASON].collected).sort()).toEqual(['xmas-frame-snow', 'xmas-title-merry']);
    expect(o.seasons[SEASON].showcase).toEqual(['xmas-frame-snow']);
    expect(o.equipped.frame).toBe('xmas-frame-snow');
    expect(o.equipped.title).toBe('xmas-title-merry');
    const s = useSettings.getState();
    expect([s.christmasAudio, s.profanity, s.muted, s.voiceRate, s.snowEffects, s.seasonFx]).toEqual([false, 'extreme', true, 1.4, false, 'calm']);
  });

  it('SAVE-RC-02 导入的收藏与偏好会被清理', () => {
    const s = parseSave(
      JSON.stringify({
        format: 'animal-poker-save',
        version: 1,
        profile: { name: '测试' },
        settings: { profanity: 'nuclear', voiceRate: 9, uiVolume: -3, seasonFx: 'wild', seasonTheme: 'always', christmasAudio: 'yes', serverUrl: 'ws://evil', bacTable: 'royal' },
        collection: {
          seasons: { [SEASON]: { collected: { 'not-a-real-item': 1, 'xmas-frame-snow': 'bad-date' } }, 'bad key!': { collected: { 'xmas-title-merry': 1 } } },
          equipped: { frame: 'not-a-real-item', title: '<script>' },
        },
      }),
    );
    expect(s.settings).toEqual({ voiceRate: 1.6, uiVolume: 0 });
    const c = s.collection!;
    expect(Object.keys(c.seasons)).toEqual([SEASON]);
    expect(c.seasons[SEASON].collected).not.toHaveProperty('not-a-real-item');
    expect(c.equipped.frame).toBeNull();
    expect(c.equipped.title).toBeNull();
  });

  it('SAVE-RC-03 旧存档（没有收藏与新偏好）仍可导入，不会清掉本机的收藏与偏好', () => {
    useCollection.setState({ save: { v: 1, owners: { guest: owned } } });
    useSettings.getState().set({ profanity: 'strong', christmasAudio: false });
    const old = { format: 'animal-poker-save', version: 1, exportedAt: 1, profile: { name: '旧存档', xp: 10 }, settings: { quality: 'low' } };
    const s = parseSave(JSON.stringify(old));
    expect(s.collection).toBeUndefined();
    applySave(s);
    expect(ownerSave().equipped.frame).toBe('xmas-frame-snow');
    expect(useSettings.getState().profanity).toBe('strong');
    expect(useSettings.getState().christmasAudio).toBe(false);
    expect(useSettings.getState().quality).toBe('low');
  });
});
