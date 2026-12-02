// 雪的画布（整个应用只挂一次，在 App 里）。按现在的画面选择雪的参数，交给全局唯一的 snowSystem。
// 换页面、换模式、进出老虎机都只是换参数：系统、画布、动画循环与正在下的雪都不重建。
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSeason } from '../../store/seasonStore';
import { useSettings } from '../../store/settingsStore';
import { useGame } from '../../store/gameStore';
import { useGameNotice } from '../../privacy/gameNotice';
import { snowSystem, useSnowStatus } from './snowSystem';
import { MACHINE_SNOW, SNOW_PROFILES } from './snowProfiles';
import type { SnowProfile } from './snowSim';
import { ENV_PROFILES, environment, type EnvToggles } from '../environment/environment';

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
        </div>
      )}
    </div>
  );
}
