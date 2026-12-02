// 雪的画布（整个应用只挂一次，在 App 里）。按现在的画面选择雪的参数，交给全局唯一的 snowSystem。
// 换页面、换模式、进出老虎机都只是换参数：系统、画布、动画循环与正在下的雪都不重建。
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSeason } from '../../store/seasonStore';
import { useSettings } from '../../store/settingsStore';
import { useGame } from '../../store/gameStore';
import { useGameNotice } from '../../privacy/gameNotice';
import { snowSystem, useSnowStatus } from './snowSystem';
import { sound } from '../../audio/sound';
import { MACHINE_SNOW, SNOW_PROFILES } from './snowProfiles';
import type { SnowProfile } from './snowSim';
import { ENV_PROFILES, environment, type EnvToggles } from '../environment/environment';
import { christmasAnimals } from '../../animation/season/christmasAnimalRuntime';
import { useFx, type AnimName } from '../../store/fxStore';
import { XMAS_EMOTE_BY_ID } from '../../core/season/christmasEmotes';
import { equipped } from '../../store/collectionStore';

/** 现在这个画面应该下什么样的雪（不是圣诞季、玩家关闭了雪、或系统出错时为 null） */
export function useSnowProfile(): SnowProfile | null {
  const xmas = useSeason((s) => s.active === 'christmas');
  const enabled = useSettings((s) => s.snowEffects);
  const loaderGone = useGameNotice((s) => s.loaderGone);
  const screen = useGame((s) => s.screen);
  const machine = useGame((s) => s.slot?.machineId ?? null);
  const kind = useGame((s) => (s.slot ? 'slot' : s.bac ? 'bac' : s.bj ? 'bj' : s.view ? 'texas' : null));
  return useMemo(() => {
    if (!xmas || !enabled) return null;
    if (!loaderGone) return SNOW_PROFILES.loading;
    if (screen === 'home') return SNOW_PROFILES.home;
    if (screen === 'slots') return SNOW_PROFILES.slotHub;
    if (screen === 'game') {
      if (kind === 'slot' && machine) return MACHINE_SNOW[machine];
      if (kind === 'bac') return SNOW_PROFILES.baccarat;
      if (kind === 'bj') return SNOW_PROFILES.blackjack;
      return SNOW_PROFILES.texas;
    }
    return SNOW_PROFILES.menu;
  }, [xmas, enabled, loaderGone, screen, machine, kind]);
}

export function SnowLayer() {
  const ref = useRef<HTMLCanvasElement>(null);
  const profile = useSnowProfile();
  const quality = useSettings((s) => s.quality);
  const failed = useSnowStatus((s) => s.failed);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    snowSystem.attach(c);
    return () => snowSystem.detach();
  }, []);
  useEffect(() => snowSystem.setQuality(quality), [quality]);
  useEffect(() => snowSystem.setProfile(profile), [profile]);
  if (failed) return null;
  return <canvas ref={ref} className="snow-canvas" aria-hidden />;
}

/** 开发调试（Christmas Environment Debug）：?snowdebug（或开发模式）显示环境与雪的状态，可以单独开 / 关每一项 */
export function SnowDebug() {
  const show = import.meta.env.DEV || (typeof location !== 'undefined' && new URLSearchParams(location.search).has('snowdebug'));
  const profile = useSnowProfile();
  const [, tick] = useState(0);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!show || !open) return;
    const t = window.setInterval(() => tick((x) => x + 1), 500);
    return () => window.clearInterval(t);
  }, [show, open]);
  if (!show || !profile) return null;
  const st = snowSystem.stats();
  const e = environment.now;
  const n = (x: number) => x.toFixed(2);
  const toggle = (k: keyof EnvToggles) => {
    environment.toggles = { ...environment.toggles, [k]: !environment.toggles[k] };
    tick((x) => x + 1);
  };
  return (
    <div className="snow-debug">
      <button type="button" onClick={() => setOpen((o) => !o)}>
        🎄 Environment Debug
      </button>
      {open && st && (
        <div className="snow-debug-body">
          <div>
            Environment: {environment.state} · profile {ENV_PROFILES[environment.profile].name} ({environment.profile})
          </div>
          <div>
            Sky {n(e.sky)} · Moon {n(e.moon)} (phase {n(e.moonPhase)}) · Clouds {n(e.clouds)} · Fog {n(e.fog)}
          </div>
          <div>
            Snow {n(e.snow)} · Wind {n(e.wind)} · Fireplace {n(e.fireplace)} · Lights {n(e.lights)} · Celebrate {n(e.celebrate)} · Dark tree {n(e.darkTree)}
          </div>
          <div>
            Snow particles {st.active} / target {st.target} / pool {st.capacity} · profile {st.profile ?? '—'}
          </div>
          <div>
            FPS {st.fps} · snow quality {st.quality} · wind {st.wind}
            {st.gusting ? ' (gust)' : ''} · boost {st.boost}
          </div>
          <div>
            Reduced motion {st.reducedMotion ? 'yes' : 'no'} · mobile {st.mobile ? 'yes' : 'no'} · calm {environment.calm ? 'yes' : 'no'} · running {st.running ? 'yes' : 'no'}
          </div>
          {(Object.keys(environment.toggles) as (keyof EnvToggles)[]).map((k) => (
            <button key={k} type="button" onClick={() => toggle(k)}>
              {k} {environment.toggles[k] ? 'ON' : 'OFF'}
            </button>
          ))}
          <button type="button" onClick={() => snowSystem.setForceOff(!snowSystem.forceOff, profile)}>
            Snow layer {snowSystem.forceOff ? 'OFF' : 'ON'}
          </button>
          <button
            type="button"
            onClick={() => {
              snowSystem.boost(1);
              environment.triggerBigWin(1);
            }}
          >
            Big win
          </button>
          <AudioDebug />
          <AnimalDebug />
        </div>
      )}
    </div>
  );
}

/** 🎧 Christmas Audio Debug：声音的状态（任何时候可看）与测试按钮（仅开发模式） */
function AudioDebug() {
  const a = sound.christmasStats();
  const st = useSettings.getState();
  const n = (x: number | undefined) => (typeof x === 'number' ? x.toFixed(2) : '—');
  const dev = import.meta.env.DEV;
  return (
    <div style={{ marginTop: 8, borderTop: '1px solid rgba(255,255,255,0.12)', paddingTop: 6 }}>
      <div>
        🎧 Christmas Audio: {a.enabled ? 'ON' : 'OFF'} · AudioContext {a.ctx} · music {a.musicName ?? '默认音乐'} ({a.music ?? '—'} → {a.target ?? '—'}) · motif {a.motif}
      </div>
      <div>
        Volumes: music {st.musicVolume.toFixed(2)} · ambience {st.ambientVolume.toFixed(2)} · sfx {st.sfxVolume.toFixed(2)} · voice {st.voiceVolume.toFixed(2)} · cinematic {st.cineVolume.toFixed(2)} · ui {st.uiVolume.toFixed(2)}
      </div>
      <div>
        Ambience beds {a.beds ? 'ON' : 'OFF'} · wind {n(a.env?.wind)} · snow {n(a.env?.snow)} · fire {n(a.env?.fire)} · night {n(a.env?.night)}
      </div>
      <div>
        Active sources {a.activeSources} · active bells {a.activeBells} (played {a.bells.played}, blocked {a.bells.blocked}) · ducking music×{a.mix.music.toFixed(2)} ambience×{a.mix.ambient.toFixed(2)}
      </div>
      {dev && (
        <div>
          {(['soft', 'bright', 'distant', 'magical', 'cinematic'] as const).map((k) => (
            <button key={k} type="button" onClick={() => sound.bell(k)}>
              Bell {k}
            </button>
          ))}
          {(['wind', 'snow', 'fire', 'night'] as const).map((k) => (
            <button key={k} type="button" onClick={() => (sound.bedToggles[k] = !sound.bedToggles[k])}>
              {k} {sound.bedToggles[k] ? 'ON' : 'OFF'}
            </button>
          ))}
          <button type="button" onClick={() => sound.rarityReveal('LEGENDARY')}>
            Legendary reveal
          </button>
          <button type="button" onClick={() => environment.triggerVictory(1)}>
            Victory
          </button>
          <button type="button" onClick={() => sound.play('xmasToll')}>
            Defeat toll
          </button>
          <button type="button" onClick={() => (sound.debugMuteChristmas = !sound.debugMuteChristmas)}>
            {sound.debugMuteChristmas ? 'Resume' : 'Stop all'} Christmas audio
          </button>
          <button
            type="button"
            onClick={() => {
              sound.debugMuteChristmas = false;
              sound.bedToggles = { wind: true, snow: true, fire: true, night: true };
              sound.resetMix(0.3);
            }}
          >
            Reset audio
          </button>
        </div>
      )}
    </div>
  );
}

/** 🐾 Christmas Animal Animation Debug：每只动物的圣诞动画状态（任何时候可看）与测试按钮（仅开发模式） */
function AnimalDebug() {
  const [pick, setPick] = useState(0);
  const st = christmasAnimals.stats();
  const dev = import.meta.env.DEV;
  const rigs = st.rigs;
  const cur = rigs.length ? rigs[pick % rigs.length] : null;
  const fx = useFx.getState();
  const id = cur?.id ?? '';
  const a = fx.anims[id];
  const mood = fx.moods[id];
  const sp = fx.speech[id];
  const nowMs = performance.now();
  const g = useGame.getState();
  const gameState = g.slot ? `slot` : g.bj ? `bj:${g.bj.phase}` : g.bac ? `bac:${g.bac.phase}` : g.view ? `texas:${g.view.phase}` : g.screen;
  const t = christmasAnimals.toggles;
  // 调试按钮只播放动画 / 标记圣诞层的状态，不会触发任何牌局、派彩或失败演出
  const play = (name: AnimName) => id && fx.play(id, name);
  const emoteAnim = (): AnimName => {
    const e = equipped().emote;
    const em = e ? [...XMAS_EMOTE_BY_ID.values()].find((x) => x.unlockItem === e) : undefined;
    return em?.animation ?? 'xmasWave';
  };
  return (
    <div style={{ marginTop: 8, borderTop: '1px solid rgba(255,255,255,0.12)', paddingTop: 6 }}>
      <div>
        🐾 Christmas Animals: {t.layer ? 'ON' : 'OFF'} · rigs {st.count} · active {st.active} · quality {st.quality} (detailed ≤ {st.maxDetailed}) · decor scenes {christmasAnimals.decorScenes} · errors {st.errors}
      </div>
      {cur ? (
        <>
          <div>
            Current Animal: {cur.id} · Animation {a ? `${a.name} (${(nowMs / 1000 - a.start).toFixed(1)}s)` : 'idle'} · State {cur.state} · Layer {cur.layer} · Emotion {mood && mood.until > nowMs ? mood.face : 'normal'}
          </div>
          <div>
            Game {gameState} · Voice {sp && nowMs <= sp.until ? sp.phase : 'silent'} · Queue {cur.greetAt !== null ? `greet @${cur.greetAt.toFixed(1)}s` : '—'} · Action {cur.action ?? '—'} · Mark {cur.mark ?? '—'} · Interrupt{' '}
            {cur.interrupt ? `${cur.interrupt.from}→${cur.interrupt.to}` : '—'} · FPS {cur.fps} · LOD {rigs.indexOf(cur) < st.maxDetailed ? 'detailed' : 'basic'}
          </div>
        </>
      ) : (
        <div>（这个画面没有登记的动物；圣诞季关闭或“节日动物动画”关闭时也没有）</div>
      )}
      <div>
        Bells: rung {st.bells.rung} · blocked cooldown {st.bells.blockedCooldown} · blocked concurrency {st.bells.blockedConcurrency}
      </div>
      {dev && (
        <div>
          <button type="button" onClick={() => setPick((p) => p + 1)}>
            Next animal
          </button>
          <button type="button" onClick={() => christmasAnimals.rigs.get(id)?.greetNow(performance.now() / 1000)}>
            Play Greeting
          </button>
          <button type="button" onClick={() => play('win')}>
            Play Win
          </button>
          <button type="button" onClick={() => (play('win'), christmasAnimals.mark(id, 'CHRISTMAS_BIG_WIN', 4))}>
            Play Big Win
          </button>
          <button type="button" onClick={() => play('lose')}>
            Play Loss
          </button>
          <button type="button" onClick={() => (play('realizeDeflate'), christmasAnimals.mark(id, 'CHRISTMAS_DEFEAT', 3.2))}>
            Play Defeat (pose only)
          </button>
          <button type="button" onClick={() => (play('xmasVictory'), christmasAnimals.mark(id, 'CHRISTMAS_VICTORY', 3.4))}>
            Play Victory
          </button>
          <button type="button" onClick={() => play(emoteAnim())}>
            Play Christmas Emote
          </button>
          <button type="button" onClick={() => christmasAnimals.rigs.get(id)?.reset()}>
            Reset Animation
          </button>
          <button type="button" onClick={() => (play('idle'), christmasAnimals.rigs.get(id)?.reset())}>
            Force Idle
          </button>
          {(['layer', 'idle', 'greeting', 'interactions', 'secondary', 'bells'] as const).map((k) => (
            <button key={k} type="button" onClick={() => (christmasAnimals.toggles[k] = !christmasAnimals.toggles[k])}>
              {k} {t[k] ? 'ON' : 'OFF'}
            </button>
          ))}
          <button type="button" onClick={() => christmasAnimals.resetAll()}>
            Reset all (cooldowns)
          </button>
        </div>
      )}
    </div>
  );
}
