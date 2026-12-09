// 牌局顶栏（游戏内导航）：离开、品牌、牌局信息（第几局 / 盲注 / 房间）、阶段进度、工具按钮
import type { TableView } from '../../../core/game/view';
import { STREET_STEPS } from '../../../core/table/stateMachine';
import { useGame } from '../../../store/gameStore';
import { useSettings } from '../../../store/settingsStore';
import { sound } from '../../../audio/sound';
import { formatChips } from '../../../utils/format';
import { useIsPC } from '../../../utils/pc';
import { FullscreenButton } from '../../common/FullscreenUI';
import { t as tNow, useT } from '../../../i18n';
import { phaseName } from '../../common/gameText';

const CAMERA_ORDER = ['overview', 'player', 'free'] as const;
const CAMERA_KEY = { overview: 'table.bar.camera.overview', player: 'table.bar.camera.player', free: 'table.bar.camera.free' } as const;

function PhaseSteps({ view }: { view: TableView }) {
  const idx = STREET_STEPS.indexOf(view.phase);
  const done = view.phase === 'complete';
  const t = useT();
  const label = view.handNumber === 0 || view.phase === 'idle' ? t('table.bar.preparing') : done ? t('game.phase.complete') : t(`game.phase.${view.phase}`);
  return (
    <div className="gbar-phase" aria-label={t('table.bar.phaseNow', { phase: label })}>
      <ol className="gbar-steps" aria-hidden>
        {STREET_STEPS.map((s, i) => (
          <li key={s} className={done || i < idx ? 'past' : i === idx ? 'now' : ''}>
            <span>{phaseName(s)}</span>
          </li>
        ))}
      </ol>
      <span className="gbar-phase-now">{label}</span>
    </div>
  );
}

/** 顶栏右侧的工具：视角、音乐、规则、全屏、设置（德州扑克与 21 点共用） */
export function TableTools({ onRules, onSettings }: { onRules: () => void; onSettings: () => void }) {
  const cameraMode = useGame((s) => s.cameraMode);
  const set = useGame((s) => s.set);
  // 全部静音时音乐也算关着；这时点音乐按钮会取消静音
  const musicVolume = useSettings((s) => s.musicVolume);
  const muted = useSettings((s) => s.muted);
  const music = muted ? 0 : musicVolume;
  const setS = useSettings((s) => s.set);
  const t = useT();
  const nextCam = () => {
    const next = CAMERA_ORDER[(CAMERA_ORDER.indexOf(cameraMode) + 1) % CAMERA_ORDER.length];
    set({ cameraMode: next });
    sound.play('button');
    useGame.getState().toast(`📷 ${tNow(CAMERA_KEY[next])}`);
  };
  return (
    <div className="gbar-right">
      <button type="button" className="gbar-btn" title={t('table.bar.switchCam', { cam: t(CAMERA_KEY[cameraMode]) })} aria-label={t('table.bar.switchCamLabel')} onClick={nextCam}>
        <span aria-hidden>{cameraMode === 'overview' ? '🎥' : cameraMode === 'player' ? '👀' : '🕹️'}</span>
      </button>
      <button
        type="button"
        className="gbar-btn hide-xs"
        title={t(music > 0 ? 'table.bar.musicOff' : 'table.bar.musicOn')}
        aria-label={t(music > 0 ? 'table.bar.musicOff' : 'table.bar.musicOn')}
        aria-pressed={music > 0}
        onClick={() => setS(music > 0 ? { musicVolume: 0 } : { muted: false, musicVolume: musicVolume || 0.35 })}
      >
        <span aria-hidden>{music > 0 ? '🎵' : '🔇'}</span>
      </button>
      <button type="button" className="gbar-btn hide-xs" title={t('common.rules')} aria-label={t('common.rules')} onClick={onRules}>
        <span aria-hidden>📖</span>
      </button>
      {/* 手机 / 平板且浏览器支持时：进入 / 退出全屏（电脑版不显示） */}
      <FullscreenButton />
      <button type="button" className="gbar-btn" title={t('common.settings')} aria-label={t('common.settings')} onClick={onSettings}>
        <span aria-hidden>⚙️</span>
      </button>
    </div>
  );
}

export function GameTopBar({ view, onRules, onSettings }: { view: TableView; onRules: () => void; onSettings: () => void }) {
  const set = useGame((s) => s.set);
  const room = useGame((s) => s.room);
  const mode = useGame((s) => s.mode);
  const online = mode === 'online' && room && !room.solo;
  const t = useT();
  // 电脑版顶栏额外显示当前需要跟到的下注额（移动端顶栏空间不够，保持原样）
  const pc = useIsPC();
  return (
    <header className="gbar">
      <div className="gbar-left">
        <button type="button" className="gbar-btn" aria-label={t('table.bar.leave')} title={t('table.bar.leave')} onClick={() => set({ modal: 'leave' })}>
          <span aria-hidden>←</span>
        </button>
        <div className="gbar-brand with-virtual">
          <span className="gbar-mark" aria-hidden>
            🐾
          </span>
          <span className="gbar-brand-text">
            <span className="gbar-name">{t('brand.name')}</span>
            <span className="gbar-virtual">{t('table.bar.virtual')}</span>
          </span>
        </div>
      </div>
      <div className="gbar-center">
        <div className="gbar-meta">
          <span className="gbar-game">{t('table.bar.game')}</span>
          <span className="gbar-item">
            <small>{t('table.bar.hand')}</small>
            <b>#{Math.max(1, view.handNumber)}</b>
          </span>
          <span className="gbar-item">
            <small>{t('table.bar.blinds')}</small>
            <b>
              {view.smallBlind}/{view.bigBlind}
            </b>
          </span>
          {pc && ['preflop', 'flop', 'turn', 'river'].includes(view.phase) && (
            <span className="gbar-item">
              <small>{t('table.bar.currentBet')}</small>
              <b>{formatChips(view.currentBet)}</b>
            </span>
          )}
          {online && (
            <span className="gbar-item gbar-room">
              <small>{t('table.bar.room')}</small>
              <b>{room!.code}</b>
            </span>
          )}
        </div>
        <PhaseSteps view={view} />
      </div>
      <TableTools onRules={onRules} onSettings={onSettings} />
    </header>
  );
}
