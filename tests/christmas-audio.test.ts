// 圣诞声音（扩展原有的唯一声音引擎）：音乐档案与选择、旋律轮换不重复、乐句开头才切换、环境 → 声音的映射、
// 环境声只创建一次 / 关闭时清理、铃声的冷却 / 同时数量 / 优先级、圣诞声音开关、通道音量、与牌局完全分开。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { SoundEngine } from '../src/audio/sound';
import { BELLS, CHRISTMAS_MUSIC, MAX_BELLS, MotifRotation, environmentAudio, musicFor, type ChristmasMusicId } from '../src/audio/christmasAudio';
import { DEFAULT_PARAMS, ENV_PROFILES } from '../src/season/environment/environment';
import { useSettings } from '../src/store/settingsStore';
import { useSeason } from '../src/store/seasonStore';
import { seededRandom } from '../src/core/utils/random';

const param = () => {
  const p: any = { value: 0, target: 0 };
  p.setTargetAtTime = (v: number) => void (p.target = v);
  for (const k of ['setValueAtTime', 'exponentialRampToValueAtTime', 'cancelScheduledValues']) p[k] = () => undefined;
  return p;
};
class FakeCtx {
  state = 'suspended';
  currentTime = 10;
  sampleRate = 100;
  destination = {};
  onstatechange: (() => void) | null = null;
  nodes: any[] = [];
  resume() {
    return Promise.resolve().then(() => {
      this.state = 'running';
      this.onstatechange?.();
    });
  }
  suspend() {
    return Promise.resolve();
  }
  close() {
    return Promise.resolve();
  }
  private node(kind: string) {
    const n: any = { kind, gain: param(), frequency: param(), Q: param(), detune: param(), threshold: param(), ratio: param(), attack: param(), release: param(), pan: param(), playbackRate: param(), start: () => undefined, stop: vi.fn(), disconnect: vi.fn(), onended: null, loop: false };
    n.connect = (d: any) => d;
    this.nodes.push(n);
    return n;
  }
  createGain() { return this.node('gain'); }
  createDynamicsCompressor() { return this.node('comp'); }
  createConvolver() { return this.node('conv'); }
  createBiquadFilter() { return this.node('filter'); }
  createOscillator() { return this.node('osc'); }
  createBufferSource() { return this.node('buffer'); }
  createStereoPanner() { return this.node('pan'); }
  createBuffer(_c: number, len: number) { return { getChannelData: () => new Float32Array(len) }; }
}

async function ready() {
  const e = new SoundEngine();
  const ctx = new FakeCtx();
  e.createContext = () => ctx as any;
  e.detectPhone = () => false;
  e.unlock();
  for (let i = 0; i < 8; i++) await Promise.resolve();
  return { e, ctx };
}
const loops = (ctx: FakeCtx) => ctx.nodes.filter((n) => n.kind === 'buffer' && n.loop).length;

beforeEach(() => {
  vi.useFakeTimers();
  useSeason.setState({ active: 'christmas', config: null, key: 'christmas-2026' });
  useSettings.setState({ christmasAudio: true, muted: false, musicVolume: 0.35, ambientVolume: 0.4 });
});
afterEach(() => {
  vi.useRealTimers();
  useSettings.setState({ christmasAudio: true, muted: false, musicVolume: 0.35, ambientVolume: 0.4 });
});

describe('圣诞音乐', () => {
  it('XA-01 十套音乐档案都完整（四小节和弦、每段旋律四小节 × 四个位置、权重一一对应）；按画面与状态选择', () => {
    const ids: ChristmasMusicId[] = ['HOME', 'LOBBY', 'POKER', 'BLACKJACK', 'BACCARAT', 'SLOT', 'DARK_MOON', 'CINEMATIC', 'VICTORY', 'DEFEAT'];
    for (const id of ids) {
      const p = CHRISTMAS_MUSIC[id];
      expect(p.chords.length, id).toBe(4);
      expect(p.weights.length).toBe(p.motifs.length);
      for (const m of p.motifs) {
        expect(m.length).toBe(4);
        for (const bar of m) expect(bar.length).toBe(4);
      }
    }
    expect(musicFor('home', 'CHRISTMAS_NIGHT')).toBe('HOME');
    expect(musicFor('menu', 'CHRISTMAS_NIGHT')).toBe('LOBBY');
    expect(musicFor('texas', 'SNOWY_NIGHT')).toBe('POKER');
    expect(musicFor('blackjack', 'SNOWY_NIGHT')).toBe('BLACKJACK');
    expect(musicFor('baccarat', 'SNOWY_NIGHT')).toBe('BACCARAT');
    expect(musicFor('tiger-rush', 'SNOWY_NIGHT')).toBe('SLOT');
    expect(musicFor('dark-moon', 'DARK_CHRISTMAS')).toBe('DARK_MOON');
    expect(musicFor('texas', 'BIG_WIN')).toBe('VICTORY');
    expect(musicFor('texas', 'DEFEAT')).toBe('DEFEAT');
    expect(musicFor('texas', 'CINEMATIC')).toBe('CINEMATIC');
    // 暗月、演出、失败没有雪橇铃（不是快乐的音乐）
    for (const id of ['DARK_MOON', 'CINEMATIC', 'DEFEAT'] as const) expect(CHRISTMAS_MUSIC[id].sleigh).toBe(0);
  });

  it('XA-02 旋律轮换：按权重，但绝不会连着两次用同一段', () => {
    const r = new MotifRotation(seededRandom(3));
    const p = CHRISTMAS_MUSIC.HOME;
    const picks: number[] = [];
    for (let i = 0; i < 2000; i++) picks.push(r.next(p));
    for (let i = 1; i < picks.length; i++) expect(picks[i]).not.toBe(picks[i - 1]);
    const count = (k: number) => picks.filter((x) => x === k).length;
    expect(count(0)).toBeGreaterThan(count(1));
    expect(new Set(picks).size).toBe(p.motifs.length);
  });

  it('XA-03 换画面时，音乐在下一小节的开头切换（不会在小节中间断掉，也不会等太久）', async () => {
    const { e, ctx } = await ready();
    e.setEnvironment({ ...environmentAudio(ENV_PROFILES.home.params, 'CHRISTMAS_NIGHT', 0), music: 'HOME' });
    e.startMusic();
    vi.advanceTimersByTime(100);
    expect(e.christmasStats().music).toBe('HOME');
    e.setEnvironment({ ...environmentAudio(ENV_PROFILES['dark-moon'].params, 'DARK_CHRISTMAS', 0), music: 'DARK_MOON' });
    // 像真实播放一样一小段一小段地推进时间（时间跳太多时引擎会跳过错过的音符，不会一次补上）
    const play = (sec: number) => {
      for (let k = 0; k < sec / 0.3; k++) {
        ctx.currentTime += 0.3;
        vi.advanceTimersByTime(100);
      }
    };
    // 还在这一小节里（74 BPM 一小节约 3.2 秒）：还是原来那一套
    play(1.2);
    expect(e.christmasStats().music).toBe('HOME');
    // 下一小节开头：换成暗月（最多等一小节）
    play(4.5);
    expect(e.christmasStats().music).toBe('DARK_MOON');
    e.dispose();
  });
});

describe('环境声与铃声', () => {
  it('XA-04 环境 → 声音：雪与风越大风声越大、阵风时更大；失败时没有远处的铃、风更明显；暗月更低沉、铃声更少', () => {
    const night = environmentAudio(ENV_PROFILES.home.params, 'CHRISTMAS_NIGHT', 0);
    const snowy = environmentAudio(ENV_PROFILES['tiger-rush'].params, 'SNOWY_NIGHT', 0);
    const gust = environmentAudio(ENV_PROFILES['tiger-rush'].params, 'SNOWY_NIGHT', 1);
    expect(snowy.wind).toBeGreaterThan(night.wind);
    expect(gust.wind).toBeGreaterThan(snowy.wind);
    const defeat = environmentAudio(ENV_PROFILES.texas.params, 'DEFEAT', 0);
    expect(defeat.bellChance).toBe(0);
    expect(defeat.wind).toBeGreaterThan(environmentAudio(ENV_PROFILES.texas.params, 'SNOWY_NIGHT', 0).wind);
    const dark = environmentAudio(ENV_PROFILES['dark-moon'].params, 'DARK_CHRISTMAS', 0);
    expect(dark.dark).toBe(1);
    expect(dark.bellChance).toBeLessThan(night.bellChance);
    expect(environmentAudio(DEFAULT_PARAMS, 'DEFAULT', 0).snow).toBe(0);
  });

  it('XA-05 持续的环境声（风 / 雪 / 壁炉 / 夜）只创建一次；关闭圣诞声音时淡出并停止、断开；再打开也只有一套', async () => {
    const { e, ctx } = await ready();
    e.setEnvironment({ ...environmentAudio(ENV_PROFILES.home.params, 'CHRISTMAS_NIGHT', 0), music: 'HOME' });
    e.startMusic();
    const baseLoops = loops(ctx);
    for (let k = 0; k < 20; k++) {
      ctx.currentTime += 0.5;
      vi.advanceTimersByTime(100);
    }
    expect(e.christmasStats().beds).toBe(true);
    expect(loops(ctx) - baseLoops).toBe(3); // 风、雪、壁炉（夜是一个振荡器）
    useSettings.setState({ christmasAudio: false });
    vi.advanceTimersByTime(100);
    expect(e.christmasStats().beds).toBe(false);
    const bedSources = ctx.nodes.filter((n) => n.kind === 'buffer' && n.loop).slice(-3);
    for (const n of bedSources) expect(n.stop).toHaveBeenCalled();
    expect(e.christmasStats().music).toBeNull();
    useSettings.setState({ christmasAudio: true });
    for (let k = 0; k < 10; k++) {
      ctx.currentTime += 0.5;
      vi.advanceTimersByTime(100);
    }
    expect(loops(ctx) - baseLoops).toBe(6);
    e.dispose();
    expect(e.christmasStats().beds).toBe(false);
  });

  it('XA-06 铃声：同一种有冷却、同时最多 3 个、演出压低音乐时远处的铃不响、关闭圣诞声音后都不响', async () => {
    const { e } = await ready();
    expect(e.bell('soft')).toBe(true);
    expect(e.bell('soft')).toBe(false);
    const nowSpy = vi.spyOn(performance, 'now');
    let t = 100000;
    nowSpy.mockImplementation(() => (t += 1000));
    expect(e.bell('bright')).toBe(true);
    expect(e.bell('magical')).toBe(true);
    // 已经 3 个在响：第 4 个不响
    expect(e.bell('cinematic')).toBe(false);
    expect(MAX_BELLS).toBe(3);
    e.setMix({ music: 0.3, ambient: 0.3, sfx: 1 });
    expect(BELLS.distant.priority).toBe('LOW');
    expect(e.bell('distant')).toBe(false);
    e.resetMix();
    useSettings.setState({ christmasAudio: false });
    t += 100000;
    expect(e.bell('soft')).toBe(false);
    nowSpy.mockRestore();
    e.dispose();
  });

  it('XA-07 通道：演出与界面有自己的音量（经过同一个总音量与静音）', async () => {
    const { e } = await ready();
    useSettings.setState({ cineVolume: 0.3, uiVolume: 0.55 });
    e.applyVolumes();
    expect((e.cine.gain as unknown as { target: number }).target).toBe(0.3);
    expect((e.ui.gain as unknown as { target: number }).target).toBe(0.55);
    useSettings.setState({ muted: true });
    e.applyVolumes();
    expect((e.master.gain as unknown as { target: number }).target).toBe(0);
    useSettings.setState({ cineVolume: 0.8, uiVolume: 0.7 });
    e.dispose();
  });
});

describe('与牌局分开', () => {
  it('XA-08 声音只表现已经确定的结果：圣诞声音的代码不读取任何牌局 / 随机数 / 派彩，牌局代码也不读取声音', () => {
    const root = path.resolve(__dirname, '..');
    const xa = fs.readFileSync(path.join(root, 'src/audio/christmasAudio.ts'), 'utf8');
    expect(xa).not.toMatch(/from '\.\.\/core\/(slot\/engine|table|blackjack|baccarat|cards|utils\/random)|cryptoRandom/);
    for (const f of ['src/core/slot/engine.ts', 'src/core/table/engine.ts', 'src/core/blackjack/engine.ts', 'src/core/baccarat/engine.ts', 'src/core/utils/random.ts', 'server/rooms.ts']) {
      expect(fs.readFileSync(path.join(root, f), 'utf8'), f).not.toMatch(/christmasAudio|audio\/sound/);
    }
  });
});
