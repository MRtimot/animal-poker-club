// 全屏相关的界面（只在手机 / 平板出现；电脑版不显示，也不改变电脑版的任何行为）
// 状态与操作全部来自 display/fullscreen.ts，这里只负责显示。
import { useFullscreen, clearDisplayNotice, displayMode, toggle, type MobileDisplayMode } from '../../display/fullscreen';
import { hapticsSupported } from '../../display/haptics';
import { FULLSCREEN_PREF_NAME, type FullscreenPreference, useSettings } from '../../store/settingsStore';
import { useIsPC } from '../../utils/pc';
import { Btn, Seg } from './ui';
import { useT } from '../../i18n';

function FsIcon({ exit }: { exit: boolean }) {
  // 四个角：进入 = 向外展开，退出 = 向内收拢
  const d = exit
    ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5'
    : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5';
  return (
    <svg className="fs-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden focusable="false">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** 牌桌顶栏里的全屏按钮：只在手机 / 平板、且浏览器支持网页全屏时出现 */
export function FullscreenButton({ className = 'gbar-btn' }: { className?: string }) {
  const pc = useIsPC();
  const supported = useFullscreen((s) => s.supported);
  const active = useFullscreen((s) => s.active);
  const standalone = useFullscreen((s) => s.standalone);
  const failed = useFullscreen((s) => s.failed);
  const t = useT();
  // 不能真正网页全屏（iPhone 浏览器、请求被拒绝、应用模式）时不显示：游戏已经使用沉浸式显示
  if (pc || !supported || (failed && !active) || (standalone && !active)) return null;
  const label = t(active ? 'status.fullscreen.exit' : 'status.fullscreen.enter');
  return (
    <button type="button" className={`${className} fs-btn${active ? ' on' : ''}`} aria-label={label} title={label} aria-pressed={active} onClick={() => void toggle()}>
      <FsIcon exit={active} />
    </button>
  );
}

/** 进入全屏 / 无法全屏时的短暂提示（1~2 秒后自动淡出，不一直显示） */
export function FullscreenNotice() {
  const notice = useFullscreen((s) => s.notice);
  const pc = useIsPC();
  const t = useT();
  if (!notice || pc) return null;
  // 不显示任何技术信息：没能全屏时只说明已经使用沉浸式显示
  const text = t(notice.kind === 'entered' ? 'status.fullscreen.entered' : 'status.fullscreen.immersive');
  return (
    <div key={notice.id} className={`fs-notice ${notice.kind}`} role="status" aria-live="polite" onAnimationEnd={() => clearDisplayNotice(notice.id)}>
      <FsIcon exit={false} />
      <span>{text}</span>
    </div>
  );
}

/** 全屏偏好的显示文字（与 FULLSCREEN_PREF_NAME 的中文逐字相同） */
const PREF_KEY = { auto: 'prefs.display.prefAuto', on: 'prefs.display.prefOn', off: 'prefs.display.prefOff' } as const;

/** 设置里的“显示”部分（手机 / 平板）：全屏偏好、立即进入 / 退出、触感反馈 */
export function DisplaySettings() {
  const pc = useIsPC();
  const fs = useFullscreen();
  const pref = useSettings((s) => s.fullscreenPreference);
  const haptics = useSettings((s) => s.haptics);
  const set = useSettings((s) => s.set);
  const t = useT();
  if (pc) return null;
  const mode = displayMode(fs, pref);
  // 这台设备能否真正网页全屏（请求被拒绝过的浏览器本次也按不能处理）
  const native = fs.supported && !fs.failed;
  const status: Record<MobileDisplayMode, string> = {
    'native-fullscreen': t('prefs.display.modeNative'),
    'immersive-fallback': t('prefs.display.modeImmersive'),
    'standalone-pwa': t('prefs.display.modeApp'),
    browser: t('prefs.display.modeBrowser'),
  };
  const note =
    mode === 'standalone-pwa'
      ? t('prefs.display.noteApp')
      : native
        ? pref === 'auto'
          ? t('prefs.display.noteAuto')
          : pref === 'on'
            ? t('prefs.display.noteOn')
            : t('prefs.display.noteOff')
        : pref === 'off'
          ? t('prefs.display.noteNoFsOff')
          : t('prefs.display.noteNoFsAuto');
  return (
    <>
      <div className="field">
        <label>
          {t('prefs.display.fullscreen')} <span className="fs-status">{t('prefs.display.current', { mode: status[mode] })}</span>
        </label>
        {mode !== 'standalone-pwa' && (
          <Seg
            options={(Object.keys(FULLSCREEN_PREF_NAME) as FullscreenPreference[]).map((v) => ({ value: v, label: t(PREF_KEY[v]) }))}
            value={pref}
            onChange={(v) => set({ fullscreenPreference: v })}
          />
        )}
        <div className="small muted" style={{ marginTop: 6 }}>
          {note}
        </div>
        {/* 只在真正能网页全屏的浏览器上提供“进入全屏”，不让按钮看起来能做到浏览器不允许的事 */}
        {native && mode !== 'standalone-pwa' && (
          <div style={{ marginTop: 8 }}>
            <Btn kind="ghost" size="sm" onClick={() => void toggle()}>
              {fs.active ? t('prefs.display.exit') : t('prefs.display.enter')}
            </Btn>
          </div>
        )}
      </div>
      {hapticsSupported() && (
        <label className="toggle">
          <span>{t('prefs.display.haptics')}</span>
          <input type="checkbox" checked={haptics} onChange={(e) => set({ haptics: e.target.checked })} />
        </label>
      )}
    </>
  );
}
