// 节日季（圣诞）：季节配置与日期边界、玩家开关、台词池、装扮、老虎机外观、表情、加载文字；
// 以及最重要的一点：节日只是表现层，绝不影响牌、随机数、转轮、派彩与胜率。
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { SEASONS, dialogueSeason, effectiveSeason, inSeason, seasonAt, seasonKey, setDialogueSeason } from '../src/core/season/season';
import { DIALOGUE, dialogueById, pickLine } from '../src/core/character/dialogue';
import { CHRISTMAS_LINES } from '../src/core/character/christmasLines';
import { DEFAULT_ANIMAL, CHRISTMAS_ITEMS, randomAnimal, sanitizeAnimal, SPECIES } from '../src/core/player/profile';
import { dressForSeason, christmasOutfitFor, CHRISTMAS_LOOK } from '../src/three/season/seasonalLook';
import { LOOKS, machineLook, CHRISTMAS_MACHINE } from '../src/animation/slot/profiles';
import { MACHINES } from '../src/core/slot/machines';
import { machineTheory } from '../src/core/slot/theory';
import { SlotEngine } from '../src/core/slot/engine';
import { SLOT_MACHINE_IDS } from '../src/core/slot/types';
import { seededRandom } from '../src/core/utils/random';
import { EMOTES, CHRISTMAS_EMOTES } from '../src/core/protocol';
import { EMOTE_ANIM } from '../src/animation/animalAnimations';
import { BOOT_STEPS, bootLabel } from '../src/boot/boot';
import { CARD_SKINS, CHIP_SKINS, TABLE_THEMES, CHRISTMAS_TABLE } from '../src/three/skins';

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

/** UTC+8 的某一刻 */
const my = (y: number, mo: number, d: number, h = 0, mi = 0) => Date.UTC(y, mo - 1, d, h - 8, mi);
const PROFANE = /该死|见鬼|搞什么|什么鬼|妈的|卧槽|扯淡|狗屎|混蛋|他妈|操|fuck|shit|damn|hell/i;
const BANNED = /你妈|你大爷|你全家|你祖宗|杀了你|弄死你|去死|智障|nigg|fag|retard/i;

describe('季节配置与日期', () => {
  it('SEA-01 圣诞季按 UTC+8 的日期：12 月 1 日 0 点开始、1 月 6 日最后一天；跨年正确；其他日子是默认主题', () => {
    expect(seasonAt(my(2026, 12, 1, 0, 0))).toBe('christmas');
    expect(seasonAt(my(2026, 11, 30, 23, 59))).toBe('default');
    expect(seasonAt(my(2026, 12, 25, 12))).toBe('christmas');
    expect(seasonAt(my(2027, 1, 1, 0, 5))).toBe('christmas');
    expect(seasonAt(my(2027, 1, 6, 23, 59))).toBe('christmas');
    expect(seasonAt(my(2027, 1, 7, 0, 0))).toBe('default');
    expect(seasonAt(my(2027, 7, 15))).toBe('default');
    // 不跨年的配置也正确
    expect(inSeason({ start: '03-01', end: '03-31' }, my(2027, 3, 15))).toBe(true);
    expect(inSeason({ start: '03-01', end: '03-31' }, my(2027, 4, 1))).toBe(false);
  });

  it('SEA-02 每一季有自己的编号（欢迎页每年显示一次）：跨年的日子算在开始的那一年', () => {
    expect(seasonKey('christmas', my(2026, 12, 2))).toBe('christmas-2026');
    expect(seasonKey('christmas', my(2027, 1, 3))).toBe('christmas-2026');
    expect(seasonKey('christmas', my(2027, 12, 3))).toBe('christmas-2027');
    expect(seasonKey('default', my(2027, 5, 1))).toBe('default');
  });

  it('SEA-03 玩家开关：关闭 = 默认主题；一直开 = 圣诞；自动 = 按日期；网址 ?season= 用于测试', () => {
    const july = my(2027, 7, 1);
    const dec = my(2026, 12, 20);
    expect(effectiveSeason('auto', dec)).toBe('christmas');
    expect(effectiveSeason('auto', july)).toBe('default');
    expect(effectiveSeason('off', dec)).toBe('default');
    expect(effectiveSeason('on', july)).toBe('christmas');
    expect(effectiveSeason('off', dec, 'christmas')).toBe('christmas');
    expect(effectiveSeason('on', dec, 'default')).toBe('default');
    expect(effectiveSeason('auto', dec, 'nonsense')).toBe('christmas');
  });

  it('SEA-04 设置：节日主题与欢迎页记录可以保存 / 读取；损坏的值退回默认', async () => {
    const { useSettings } = await import('../src/store/settingsStore');
    localStorage.setItem('apc-settings', JSON.stringify({ state: { seasonTheme: 'party', seasonIntroSeen: 42 }, version: 2 }));
    await useSettings.persist.rehydrate();
    expect(useSettings.getState().seasonTheme).toBe('auto');
    expect(useSettings.getState().seasonIntroSeen).toBe('');
    useSettings.getState().set({ seasonTheme: 'off', seasonIntroSeen: 'christmas-2026' });
    const saved = JSON.parse(localStorage.getItem('apc-settings')!).state;
    expect(saved.seasonTheme).toBe('off');
    expect(saved.seasonIntroSeen).toBe('christmas-2026');
  });

  it('SEA-05 加载文字：节日版本与真实的启动步骤一一对应（不增加、不伪造步骤；进度不变）', () => {
    const labels = SEASONS.christmas.bootLabels;
    const done = { core: false, gl: false, scene: false, shaders: false, frames: false };
    for (const st of BOOT_STEPS) {
      expect(bootLabel({ done: { ...done }, degraded: false }, labels)).toBe(labels[st.id]);
      expect(bootLabel({ done: { ...done }, degraded: false })).toBe(st.label);
      done[st.id] = true;
    }
    expect(bootLabel({ done, degraded: false }, labels)).toBe(labels.ready);
  });
});

describe('台词', () => {
  it('SEA-06 节日台词只在圣诞季说；没有设置季节（例如服务器还没开启、测试）时绝不出现', () => {
    const lion = { id: 'l', species: 'lion' as const, isAI: true };
    const seasonalPicked = (n: number) => {
      const rng = seededRandom(9);
      let hits = 0;
      for (let i = 0; i < n; i++) {
        const r = pickLine(lion, 'greet', rng);
        if (r && dialogueById(r.ref.id)?.season) hits++;
      }
      return hits;
    };
    setDialogueSeason(null);
    expect(dialogueSeason()).toBe('default');
    expect(seasonalPicked(600)).toBe(0);
    setDialogueSeason('default');
    expect(seasonalPicked(600)).toBe(0);
    setDialogueSeason('christmas');
    const hits = seasonalPicked(600);
    // 大约一半的时候说节日的话（不是每句都“圣诞快乐”）
    expect(hits).toBeGreaterThan(150);
    expect(hits).toBeLessThan(450);
    setDialogueSeason('auto');
    expect(dialogueSeason(my(2027, 7, 1))).toBe('default');
    expect(dialogueSeason(my(2026, 12, 24))).toBe('christmas');
    setDialogueSeason(null);
  });

  it('SEA-07 节日台词：每种说话风格都有开场；干净版没有脏话；带劲版本按同一套分级；没有禁用内容', () => {
    for (const [style, table] of Object.entries(CHRISTMAS_LINES)) {
      expect(table.greet?.length, style).toBeGreaterThan(0);
      for (const lines of Object.values(table))
        for (const l of lines!) {
          expect(l.season).toBe('christmas');
          expect(PROFANE.test(l.text), `${style}: ${l.text}`).toBe(false);
          for (const t of [l.text, ...Object.values(l.x ?? {})]) expect(BANNED.test(t), t).toBe(false);
          if (l.x?.mild) expect(/妈的|卧槽|他妈|操|fuck|shit/i.test(l.x.mild), l.x.mild).toBe(false);
          if (l.x?.medium) expect(/他妈|我操|操|fuck|shit/i.test(l.x.medium), l.x.medium).toBe(false);
        }
    }
    // 节日台词接在最后：平时的台词编号不变（在线对局里新旧客户端看到同一句）
    for (const [style, table] of Object.entries(DIALOGUE))
      for (const lines of Object.values(table)) {
        const first = lines!.findIndex((l) => l.season);
        if (first >= 0) expect(lines!.slice(first).every((l) => l.season), style).toBe(true);
      }
  });
});

describe('装扮与外观', () => {
  it('SEA-08 非玩家角色在圣诞季换上节日装（同一个对象只生成一次）；平时原样；原有的帽子（狮王的王冠）保留', () => {
    const tiger = { ...DEFAULT_ANIMAL, species: 'tiger' as const, outfit: 'suit' as const, hat: 'cowboy' as const };
    expect(dressForSeason(tiger, 'default')).toBe(tiger);
    const x = dressForSeason(tiger, 'christmas');
    expect(x).not.toBe(tiger);
    expect(x.outfit).toBe(CHRISTMAS_LOOK.tiger.outfit);
    expect(x.hat).toBe('cowboy');
    expect(dressForSeason(tiger, 'christmas')).toBe(x);
    expect(tiger.outfit).toBe('suit');
    const panda = { ...DEFAULT_ANIMAL, species: 'panda' as const, hat: 'none' as const };
    expect(dressForSeason(panda, 'christmas').hat).toBe('santa');
    // 每种动物都有设计；一键圣诞装一定戴上节日的帽子（或保留王冠）
    for (const s of SPECIES) {
      expect(CHRISTMAS_LOOK[s.id], s.id).toBeTruthy();
      expect(christmasOutfitFor({ ...DEFAULT_ANIMAL, species: s.id }).hat).not.toBe('none');
    }
  });

  it('SEA-09 随机生成的动物平时不会穿圣诞装；圣诞装扮能通过服务器的外观校验，伪造的外观被拒绝', () => {
    const rng = seededRandom(3);
    const xmasIds = new Set<string>([...CHRISTMAS_ITEMS.outfits, ...CHRISTMAS_ITEMS.hats, ...CHRISTMAS_ITEMS.accessories]);
    for (let i = 0; i < 3000; i++) {
      const a = randomAnimal(rng);
      expect(xmasIds.has(a.outfit) || xmasIds.has(a.hat) || xmasIds.has(a.accessory)).toBe(false);
    }
    const ok = sanitizeAnimal({ ...DEFAULT_ANIMAL, outfit: 'velvet', hat: 'santa', accessory: 'scarf' });
    expect([ok.outfit, ok.hat, ok.accessory]).toEqual(['velvet', 'santa', 'scarf']);
    const bad = sanitizeAnimal({ ...DEFAULT_ANIMAL, outfit: 'goldenCheatCoat', accessory: '<script>' } as never);
    expect(bad.outfit).toBe('none');
    expect(bad.accessory).toBe('none');
  });

  it('SEA-10 五台老虎机各有自己的圣诞版本（名字、灯光、粒子都不同），而且机器的转轮、符号、赔付表与理论返还率完全不变', () => {
    const before = JSON.stringify(MACHINES);
    const rtp = SLOT_MACHINE_IDS.map((id) => machineTheory(MACHINES[id]).rtp);
    const names = new Set<string>();
    const fills = new Set<string>();
    for (const id of SLOT_MACHINE_IDS) {
      expect(machineLook(id, 'default')).toBe(LOOKS[id]);
      const x = machineLook(id, 'christmas');
      expect(x).toBe(machineLook(id, 'christmas'));
      expect(x.vfx.ambient).toBe('snow');
      expect(x.tagline).toBe(CHRISTMAS_MACHINE[id].name);
      names.add(x.tagline);
      fills.add(x.lighting.fill);
      // 只换外观，音色与镜头不变
      expect(x.audio).toBe(LOOKS[id].audio);
      expect(x.camera).toBe(LOOKS[id].camera);
    }
    expect(names.size).toBe(5);
    expect(fills.size).toBe(5);
    expect(JSON.stringify(MACHINES)).toBe(before);
    expect(SLOT_MACHINE_IDS.map((id) => machineTheory(MACHINES[id]).rtp)).toEqual(rtp);
  });

  it('SEA-11 圣诞外观：牌桌 / 牌背 / 筹码都在原有的外观系统里（纯外观）；圣诞牌只换牌背，牌面与经典牌一样', () => {
    expect(TABLE_THEMES[CHRISTMAS_TABLE.table]).toBeTruthy();
    expect(CHIP_SKINS[CHRISTMAS_TABLE.chip]).toBeTruthy();
    const x = CARD_SKINS[CHRISTMAS_TABLE.card];
    expect([x.paper, x.black, x.red]).toEqual([CARD_SKINS.classic.paper, CARD_SKINS.classic.black, CARD_SKINS.classic.red]);
  });

  it('SEA-12 圣诞表情是合法表情（服务器接受），每个都有动作', () => {
    for (const e of CHRISTMAS_EMOTES) {
      expect(EMOTES).toContain(e);
      expect(EMOTE_ANIM[e], e).toBeTruthy();
    }
    expect(new Set(EMOTES).size).toBe(EMOTES.length);
  });
});

describe('节日不影响牌局', () => {
  it('SEA-13 同一个随机数序列：圣诞季与平时的老虎机结果、派彩完全一样', () => {
    const run = () => {
      const out: string[] = [];
      for (const id of SLOT_MACHINE_IDS) {
        const e = new SlotEngine(id, 'me', '我', 100000, seededRandom(77));
        e.open();
        for (let i = 0; i < 40; i++) {
          const s = e.startSpin(MACHINES[id].bets[0], 0);
          e.reveal();
          out.push(`${s.stops.join(',')}:${e.balance}`);
          e.open();
        }
      }
      return out.join('|');
    };
    setDialogueSeason('default');
    const plain = run();
    setDialogueSeason('christmas');
    const xmas = run();
    setDialogueSeason(null);
    expect(xmas).toBe(plain);
  });

  it('SEA-14 牌组、牌靴、转轮、引擎、判奖、结算与服务器裁决的代码不读取季节', () => {
    const root = path.resolve(__dirname, '..');
    const files = [
      'src/core/cards/deck.ts',
      'src/core/table/engine.ts',
      'src/core/blackjack/engine.ts',
      'src/core/blackjack/shoe.ts',
      'src/core/baccarat/engine.ts',
      'src/core/baccarat/shoe.ts',
      'src/core/slot/engine.ts',
      'src/core/slot/evaluate.ts',
      'src/core/slot/machines.ts',
      'src/core/utils/random.ts',
      'src/progress/rewards.ts',
      'server/account/accounts.ts',
    ].filter((f) => fs.existsSync(path.join(root, f)));
    expect(files.length).toBeGreaterThanOrEqual(10);
    for (const f of files) expect(fs.readFileSync(path.join(root, f), 'utf8'), f).not.toMatch(/season|christmas|seasonStore/i);
  });
});
