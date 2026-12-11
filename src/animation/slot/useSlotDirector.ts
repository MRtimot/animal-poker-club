// 老虎机演出导演：引擎 / 服务器的事件与结果 → 声音、灯光、镜头、粒子、动物动作、台词、中奖演出（BigWinManager）。
// 只负责表现：结果在转动开始时就已经确定，演出可以随时跳过或打断；数字永远数到真实派彩为止。
// 按事件序号去重：同一次转动不会演两次；刷新 / 重连后不重播已经结束的转动，正在转的接着转。
import { useEffect, useRef } from 'react';
import { useSeason } from '../../store/seasonStore';
import { machineLook } from './profiles';
import { localizeDialogue } from '../../i18n/dialogue';
import { DialogueDirector } from '../../core/character/dialogue';
import { slotEvent, type SlotMoment } from '../../core/slot/dialogue';
import { SLOT_HOSTS } from '../../core/slot/hosts';
import { machineById } from '../../core/slot/machines';
import { gridAt } from '../../core/slot/evaluate';
import { stopTimesFor, teaseBefore } from '../../core/slot/timing';
import { SLOT_HOST_ID, type SlotView, type SpinOutcome } from '../../core/slot/types';
import { sound } from '../../audio/sound';
import { haptic } from '../../display/haptics';
import { useFx } from '../../store/fxStore';
import { useGame } from '../../store/gameStore';
import { prefersReducedMotion } from '../../utils/reducedMotion';
import { FRONT_WORLD_Z, WINDOW_Y } from '../../three/slot/layout';
import { defeatActive } from '../defeat/defeatStore';
import { verdictOf } from '../defeat/defeatRules';
import { slotOutcome } from '../defeat/houseResult';
import { dialogueAllowed, playDialogue } from '../dialoguePlayback';
import { TimerBag } from '../timerBag';
import { useSlotCine, resetSlotCine, slotCineBusy } from './cineStore';
import { TIER_MS } from './profiles';
import { dealerName } from '../../i18n/names';

let skip: (() => void) | null = null;
/** 跳过中奖演出（只跳过画面：派彩、余额都不变；数字直接显示真实派彩） */
export function skipSlotCine() {
  skip?.();
}

const serverNow = () => Date.now() + useGame.getState().clockOffset;
const cellsOf = (o: SpinOutcome, only?: number) => new Set((only === undefined ? o.wins : [o.wins[only]]).flatMap((w) => w.cells.map(([r, row]) => `${r},${row}`)));

export function useSlotDirector(view: SlotView | null) {
  const viewRef = useRef(view);
  viewRef.current = view;
  const lastSeq = useRef<number | null>(null);
  const machineKey = useRef<string | null>(null);
  const spinTimers = useRef(new TimerBag()).current;
  const cineTimers = useRef(new TimerBag()).current;
  const loop = useRef<{ stop: () => void } | null>(null);
  const counter = useRef<{ stop: () => void } | null>(null);
  const ambience = useRef<{ stop: (fade?: number) => void } | null>(null);
  const talk = useRef(new DialogueDirector(Math.random, { minIntervalMs: 6000, perSpeakerMs: 7000, maxPerHand: 2, thinkMs: 20000 })).current;
  const revealed = useRef<string | null>(null);

  const stopSounds = () => {
    loop.current?.stop();
    loop.current = null;
    counter.current?.stop();
    counter.current = null;
  };
  const restoreMix = () => {
    // 失败演出进行中：混音由失败演出控制（结束时它自己恢复）
    if (!defeatActive()) sound.resetMix(0.6);
  };
  const clearCue = () => {
    const fx = useFx.getState();
    if (fx.cue?.type === 'focus') fx.setCue(null);
  };
  const cleanupAll = () => {
    spinTimers.cancelAll();
    cineTimers.cancelAll();
    stopSounds();
    ambience.current?.stop(0.3);
    ambience.current = null;
    clearCue();
    restoreMix();
    resetSlotCine();
    lastSeq.current = null;
    machineKey.current = null;
    revealed.current = null;
  };

  const say = (v: SlotView, moment: SlotMoment) => {
    if (defeatActive()) return;
    const host = SLOT_HOSTS[v.machineId];
    const line = talk.consider({ id: SLOT_HOST_ID, species: host.species, isAI: true }, slotEvent(host.tag, moment), v.round);
    if (!line || !dialogueAllowed(line.ref)) return;
    // 当前语言没有这一句主持台词：不显示、不朗读（D3）
    const text = localizeDialogue(line.ref, line.text);
    if (text === null) return;
    void playDialogue(SLOT_HOST_ID, text, line.ref, host.animal, { name: dealerName(host.name, host.species) });
  };

  const ensureAmbience = (v: SlotView) => {
    if (ambience.current) return;
    const a = sound.slotAmbience(machineLook(v.machineId, useSeason.getState().active).audio);
    // 声音还没解锁时返回的是空操作：下次再试
    if (sound.ctx && sound.ctx.state === 'running') ambience.current = a;
  };

  /** 推近镜头（看向转轮窗口） */
  const push = (amt: number, ms: number, speed = 1.6) => {
    if (amt <= 0) return;
    useFx.getState().setCue({ type: 'focus', focus: { eye: [0.2, WINDOW_Y + 0.4, FRONT_WORLD_Z + 3.4], look: [0, WINDOW_Y - 0.05, FRONT_WORLD_Z], amt, speed }, duration: ms });
  };

  /** 开始转动（resume：刷新 / 重连时接着转，不再播放“开始”的声音） */
  const beginSpin = (v: SlotView, resume: boolean) => {
    const spin = v.spin;
    if (!spin) return;
    const look = machineLook(v.machineId, useSeason.getState().active);
    cineTimers.cancelAll();
    stopSounds();
    clearCue();
    revealed.current = null;
    ensureAmbience(v);
    useSlotCine.setState({ spinId: spin.spinId, phase: 'spinning', tier: 'none', bet: spin.bet, payout: 0, wins: [], countAt: 0, countMs: 0, winIndex: -1, lit: new Set(), dim: 0, light: 0, tension: look.lighting.spinDim * 0.5, showerAt: 0, skipped: false });
    if (!resume) {
      sound.slotSpinStart(look.audio);
      haptic('tap');
      if (look.audio.spin === 'impact') useFx.getState().doShake(look.camera.shake);
    }
    loop.current = sound.slotSpinLoop(look.audio);
    if (look.audio.spinDuck < 1) sound.setMix({ music: look.audio.spinDuck, ambient: Math.max(0.3, look.audio.spinDuck), sfx: 1 }, 0.4);
    const fx = useFx.getState();
    fx.play(SLOT_HOST_ID, look.animal.spin);
    fx.play(v.viewerId, 'bet');
    if (!resume && Math.random() < 0.3) say(v, 'spin');
    scheduleStops(v);
  };

  /** 每一列停下的声音、悬念、心跳（与转轮画面用同一个时间表；快速停止后重新安排） */
  const scheduleStops = (v: SlotView) => {
    const spin = v.spin;
    if (!spin) return;
    spinTimers.cancelAll();
    const m = machineById(v.machineId);
    const look = machineLook(v.machineId, useSeason.getState().active);
    const grid = gridAt(m, spin.stops);
    const at = stopTimesFor(m, spin);
    const now = serverNow();
    const reduced = prefersReducedMotion();
    at.forEach((t, k) => {
      const last = k === at.length - 1;
      if (t > now)
        spinTimers.later(() => {
          sound.slotReelStop(look.audio, k, last);
          if (last) {
            loop.current?.stop();
            loop.current = null;
            if (look.camera.shake > 0 && !reduced) useFx.getState().doShake(look.camera.shake * (look.reel.style === 'rapid' ? 1 : 0.6));
            haptic(look.reel.style === 'rapid' || look.reel.style === 'mechanical' ? 'impact' : 'tap');
          }
        }, t - now);
      // 悬念：前一列停下时，这一列要多转一会儿
      if (k > 0 && teaseBefore(m, grid, k) && !spin.quick) {
        const from = at[k - 1];
        const secs = (t - from) / 1000;
        if (from > now - 50)
          spinTimers.later(() => {
            const c = useSlotCine.getState();
            if (c.spinId !== spin.spinId) return;
            useSlotCine.setState({ phase: 'tease', tension: Math.min(1, look.lighting.spinDim + 0.4) });
            sound.slotTease(look.audio, secs);
            push(look.camera.teasePush, secs * 1000 + 400, 1.2);
            useFx.getState().play(SLOT_HOST_ID, look.animal.tease);
            say(v, 'suspense');
          }, Math.max(0, from - now));
      }
    });
    // 暗月：心跳越来越快，直到最后一列停下；然后是一片寂静
    if (look.audio.heartbeat) {
      const end = at[at.length - 1];
      let t = Math.max(now + 200, spin.startedAt + 300);
      let gap = 900;
      let i = 0;
      while (t < end - 150 && i < 40) {
        const strength = 0.5 + Math.min(0.7, i * 0.06);
        spinTimers.later(() => sound.cineHeartbeat(strength), t - now);
        t += gap;
        gap = Math.max(520, gap * 0.93);
        i++;
      }
    }
  };

  /** 转轮全部停下、结果揭晓 */
  const reveal = (v: SlotView) => {
    const o = v.outcome;
    const spin = v.spin;
    if (!o || !spin || revealed.current === spin.spinId) return;
    revealed.current = spin.spinId;
    stopSounds();
    spinTimers.cancelAll();
    const look = machineLook(v.machineId, useSeason.getState().active);
    const fx = useFx.getState();
    const reduced = prefersReducedMotion();
    // 净输得很重 / 输光（会接上全局失败演出）：不演“中奖”，按没中奖处理（中了的小奖照常入账、照常显示在余额里）
    const so = slotOutcome(v);
    const defeat = !!so && !!verdictOf(so);
    if (o.payout <= 0 || defeat) {
      useSlotCine.setState({ phase: 'revealed', tier: 'none', payout: o.payout, bet: spin.bet, wins: [], lit: new Set(), dim: 0.3, light: 0, tension: 0 });
      sound.slotLose(look.audio);
      fx.play(SLOT_HOST_ID, look.animal.lose.anim);
      fx.setMood(SLOT_HOST_ID, look.animal.lose.emoji, look.animal.lose.face, 1600);
      if (Math.random() < 0.35) say(v, 'lose');
      cineTimers.later(() => {
        clearCue();
        restoreMix();
        useSlotCine.setState({ phase: 'complete', dim: 0 });
      }, 700);
      return;
    }
    // 中奖（BigWinManager）：压低混音 → 推近镜头 → 灯光 → 高亮符号 → 数字从 0 数到真实派彩 → 粒子 → 动物反应 → 台词 → 最后的数字 → 余韵 → 可以再转
    const tier = o.tier;
    const big = tier === 'big' || tier === 'mega' || tier === 'epic';
    const ms = reduced ? Math.min(TIER_MS[tier], 1200) : TIER_MS[tier];
    const hold = big ? 1500 : 500;
    const start = performance.now() + (big ? 350 : 120);
    useSlotCine.setState({ phase: 'presenting', tier, payout: o.payout, bet: spin.bet, wins: o.wins, countAt: start, countMs: ms, winIndex: o.wins.length > 1 ? -1 : 0, lit: cellsOf(o), dim: 0.55, light: big ? 1 : 0.6, tension: 0, showerAt: big ? start : 0, skipped: false });
    sound.slotWin(look.audio, tier);
    cineTimers.later(() => {
      counter.current = sound.slotCount(look.audio, ms);
    }, start - performance.now());
    if (big) {
      sound.setMix({ music: 0.3, ambient: 0.35, sfx: 1 }, 0.3);
      push(look.camera.bigPush, ms + hold + 600, 1.4);
      if (!reduced && look.camera.shake > 0) cineTimers.later(() => useFx.getState().doShake(look.camera.shake * 1.4), 380);
      fx.play(SLOT_HOST_ID, look.animal.big.anim);
      fx.setMood(SLOT_HOST_ID, look.animal.big.emoji, look.animal.big.face, ms + 1200);
      fx.play(v.viewerId, tier === 'epic' ? 'win' : 'happy');
      if (look.audio.roar) cineTimers.later(() => sound.animal(SLOT_HOSTS[v.machineId].species, 'happy'), 500);
      cineTimers.later(() => say(v, tier === 'big' ? 'big' : 'epic'), 900);
      haptic('impact');
    } else {
      sound.duck(0.7, 900);
      push(look.camera.winPush, ms + 700, 2);
      fx.play(SLOT_HOST_ID, look.animal.win.anim);
      fx.setMood(SLOT_HOST_ID, look.animal.win.emoji, look.animal.win.face, 1800);
      if (Math.random() < 0.45) say(v, 'win');
    }
    // 多个中奖：先一起亮，然后逐条显示
    if (o.wins.length > 1) {
      const per = Math.max(700, Math.min(1300, (ms + hold) / o.wins.length));
      o.wins.forEach((_, i) => cineTimers.later(() => useSlotCine.setState({ winIndex: i, lit: cellsOf(o, i) }), 900 + i * per));
      cineTimers.later(() => useSlotCine.setState({ winIndex: -1, lit: cellsOf(o) }), 900 + o.wins.length * per);
    }
    cineTimers.later(() => {
      counter.current?.stop();
      counter.current = null;
      clearCue();
      restoreMix();
      useSlotCine.setState({ phase: 'complete', light: 0.25, dim: 0.25, lit: cellsOf(o), winIndex: -1 });
    }, start - performance.now() + ms + hold);
  };

  // 跳过：数字直接显示真实派彩，声音、镜头、灯光恢复
  useEffect(() => {
    skip = () => {
      const c = useSlotCine.getState();
      if (c.phase !== 'presenting' && c.phase !== 'revealed') return;
      cineTimers.cancelAll();
      counter.current?.stop();
      counter.current = null;
      clearCue();
      restoreMix();
      useSlotCine.setState({ phase: 'complete', countMs: 0, skipped: true, light: 0.2, dim: c.payout > 0 ? 0.25 : 0, winIndex: -1 });
    };
    return () => {
      skip = null;
    };
  });

  useEffect(() => () => cleanupAll(), []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const v = view;
    if (!v) {
      if (machineKey.current) cleanupAll();
      return;
    }
    const evs = v.events;
    const last = evs.length ? evs[evs.length - 1].seq : 0;
    // 换了机器 / 新的一台（序号从头开始）：当作第一次看到
    if (machineKey.current !== v.machineId || (lastSeq.current !== null && last < lastSeq.current)) {
      if (machineKey.current) cleanupAll();
      machineKey.current = v.machineId;
      lastSeq.current = null;
    }
    if (lastSeq.current === null) {
      lastSeq.current = last;
      ensureAmbience(v);
      // 刷新 / 重连时正在转：接着转（结果不变）
      if (v.phase === 'spinning' && v.spin) beginSpin(v, true);
      else if (v.outcome && v.spin) revealed.current = v.spin.spinId;
      if (v.round === 0) window.setTimeout(() => viewRef.current?.machineId === v.machineId && say(v, 'greet'), 1100);
      return;
    }
    for (const e of evs) {
      if (e.seq <= lastSeq.current) continue;
      if (e.type === 'spin') beginSpin(v, false);
      else if (e.type === 'quickStop') scheduleStops(v);
    }
    lastSeq.current = last;
    // 结果到了：等到公开的时刻（服务器时间）再揭晓（本机的转轮也在这时停好）
    if (v.outcome && v.spin && revealed.current !== v.spin.spinId && useSlotCine.getState().spinId === v.spin.spinId) {
      const wait = v.spin.revealAt - serverNow();
      if (wait > 30) cineTimers.later(() => viewRef.current && reveal(viewRef.current), Math.min(wait, 4000));
      else reveal(v);
    }
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** 现在按“转动”应该做什么：转动中 = 快速停止；中奖演出中 = 跳过演出；否则 = 转动 */
export function slotPrimaryAction(): 'stop' | 'skip' | 'spin' {
  const p = useSlotCine.getState().phase;
  if (p === 'spinning' || p === 'tease') return 'stop';
  if (p === 'presenting' || p === 'revealed') return 'skip';
  return 'spin';
}

export { slotCineBusy };
