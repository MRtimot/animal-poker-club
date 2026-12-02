// 圣诞动物动画的运行时（整个应用只有一个）：登记每只正在显示的动物、共用的铃铛闸门与问候冷却、
// “完整动画”名额（角色太多时只给前几只做完整的圣诞动画）、调试统计。
// 每只动物的控制器在 AnimalModel 挂载时登记、卸载时注销（离开页面、换画面都会清理，不会越积越多）。
import { ChristmasAnimalRig, BellGate, GreetingCooldown, LAYER_PRIORITY, XMAS_QUALITY, classifyAnim, xmasAnimQuality, type XmasAnimQuality, type XmasMark } from './christmasAnimals';
import { ANIM_DURATION, useFx, type AnimName } from '../../store/fxStore';

let anon = 0;

function sessionStore(): Pick<Storage, 'getItem' | 'setItem'> | null {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  } catch {
    return null;
  }
}

export interface XmasAnimDebugToggles {
  /** 整层开关（调试：关掉后与没有圣诞季时完全一样） */
  layer: boolean;
  idle: boolean;
  greeting: boolean;
  interactions: boolean;
  secondary: boolean;
  bells: boolean;
}

class ChristmasAnimalRuntime {
  readonly rigs = new Map<string, ChristmasAnimalRig>();
  readonly bells = new BellGate();
  readonly greetings = new GreetingCooldown(sessionStore());
  quality: XmasAnimQuality = 'high';
  toggles: XmasAnimDebugToggles = { layer: true, idle: true, greeting: true, interactions: true, secondary: true, bells: true };
  errors = 0;
  /** 有圣诞装饰（圣诞树 / 壁炉 / 雪窗）的场景数：没有装饰的画面不做“看圣诞树”的互动 */
  decorScenes = 0;
  /** 等动物挂载后再标记的事件（例如结果先到、模型后挂载） */
  private pending = new Map<string, { state: XmasMark['state']; at: number; seconds: number }>();

  /** 登记一只动物；key 为空时（展示用的模型）给一个临时 id */
  register(key: string | undefined, seed: number): ChristmasAnimalRig {
    const id = key ?? `anon-${++anon}`;
    const rig = new ChristmasAnimalRig(id, seed);
    this.rigs.set(id, rig);
    const p = this.pending.get(id);
    const now = performance.now() / 1000;
    if (p && now - p.at < p.seconds) rig.markEvent(p.state, p.at, p.seconds);
    this.pending.delete(id);
    return rig;
  }

  unregister(rig: ChristmasAnimalRig) {
    if (this.rigs.get(rig.id) !== rig) return;
    this.rigs.delete(rig.id);
    this.bells.forget(rig.id);
    // 同一个座位的模型重新挂载（例如出局时先卸载、失败演出需要时再挂回来）：还没结束的标记交给下一次登记，
    // 否则失败演出期间新的模型会丢掉“失败”状态
    const m = rig.mark;
    if (m && m.until > performance.now() / 1000) this.pending.set(rig.id, { state: m.state, at: m.start, seconds: m.until - m.start });
  }

  /** 前 maxDetailed 只动物做完整动画（登记顺序；玩家自己、庄家、老虎机的动物通常先挂载） */
  isDetailed(rig: ChristmasAnimalRig): boolean {
    const max = XMAS_QUALITY[this.quality].maxDetailed;
    let i = 0;
    for (const r of this.rigs.values()) {
      if (r === rig) return i < max;
      i++;
    }
    return false;
  }

  setQuality(settingsQuality: XmasAnimQuality, mobile: boolean) {
    this.quality = xmasAnimQuality(settingsQuality, mobile);
  }

  /** 真实结果之后由导演调用：大奖 / 胜利 / 失败（动画本身不会决定这些） */
  mark(key: string | null | undefined, state: XmasMark['state'], seconds: number) {
    if (!key) return;
    const now = performance.now() / 1000;
    const rig = this.rigs.get(key);
    if (rig) rig.markEvent(state, now, seconds);
    else this.pending.set(key, { state, at: now, seconds });
  }

  /** 失败演出结束 / 离开牌桌：清掉所有临时状态，回到待机 */
  clearMarks(state?: XmasMark['state']) {
    for (const r of this.rigs.values()) if (r.mark && (!state || r.mark.state === state)) r.mark = null;
    for (const [k, p] of this.pending) if (!state || p.state === state) this.pending.delete(k);
  }

  /**
   * 按优先级播放一个圣诞动作：这只动物正在做更重要（或同样重要）的动作时不打断它，返回 false。
   * 例如收藏揭晓时的“拆礼物”不会盖掉牌局里的胜负反应，也不会打断失败演出。
   */
  playIfFree(key: string | null | undefined, name: AnimName): boolean {
    if (!key) return false;
    const fx = useFx.getState();
    const cur = fx.anims[key];
    const now = performance.now() / 1000;
    const want = LAYER_PRIORITY[classifyAnim(name).layer];
    if (cur) {
      const age = now - cur.start;
      const busy = age >= 0 && age <= (ANIM_DURATION[cur.name] || 0);
      if (busy && LAYER_PRIORITY[classifyAnim(cur.name).layer] >= want) return false;
    }
    const rig = this.rigs.get(key);
    if (rig?.mark && rig.mark.until > now && LAYER_PRIORITY[rig.mark.layer] >= want) return false;
    fx.play(key, name);
    return true;
  }

  stats() {
    const rigs = [...this.rigs.values()];
    return {
      count: rigs.length,
      active: rigs.filter((r) => r.layer !== 'IDLE').length,
      quality: this.quality,
      maxDetailed: XMAS_QUALITY[this.quality].maxDetailed,
      bells: { ...this.bells.stats },
      errors: this.errors,
      rigs: rigs.map((r) => r.snapshot()),
    };
  }

  /** 调试：全部重置（问候冷却、铃铛统计、临时状态） */
  resetAll() {
    for (const r of this.rigs.values()) r.reset();
    this.greetings.reset();
    this.bells.reset();
    this.pending.clear();
  }
}

export const christmasAnimals = new ChristmasAnimalRuntime();
