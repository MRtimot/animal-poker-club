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

/** 开发调试：?snowdebug（或开发模式）显示雪的状态，可以开 / 关 */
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
  return (
    <div className="snow-debug">
      <button type="button" onClick={() => setOpen((o) => !o)}>
        ❄ Snow Debug
      </button>
      {open && st && (
        <div className="snow-debug-body">
          <div>Snow: {snowSystem.forceOff ? 'OFF' : 'ON'} · profile {st.profile ?? '—'}</div>
          <div>
            particles {st.active} / target {st.target} / pool {st.capacity}
          </div>
          <div>
            FPS {st.fps} · quality {st.quality} · layers {st.layers}
          </div>
          <div>
            wind {st.wind}
            {st.gusting ? ' (gust)' : ''} · boost {st.boost}
          </div>
          <div>
            reduced motion {st.reducedMotion ? 'yes' : 'no'} · mobile {st.mobile ? 'yes' : 'no'} · running {st.running ? 'yes' : 'no'}
          </div>
          <button type="button" onClick={() => snowSystem.setForceOff(!snowSystem.forceOff, profile)}>
            Snow {snowSystem.forceOff ? 'ON' : 'OFF'}
          </button>
          <button type="button" onClick={() => snowSystem.boost(1)}>
            Boost
          </button>
        </div>
      )}
    </div>
  );
}
