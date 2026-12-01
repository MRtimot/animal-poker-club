// 首页、模式选择、在线大厅上方飘落的雪（只用 CSS，不占 3D 资源）。牌局与老虎机里不显示：
// 牌桌的雪在窗外（3D），不会落在牌面和按钮上。手机只用一层，减少动态效果时雪静止。
import { useSeason } from '../../store/seasonStore';
import { useSettings } from '../../store/settingsStore';
import { useSnowStatus } from '../../season/snow/snowSystem';
import { useGame } from '../../store/gameStore';
import { useIsPC } from '../../utils/pc';

const SCREENS = new Set(['home', 'quick', 'online', 'login']);

export function SeasonSnow() {
  const active = useSeason((s) => s.active);
  const screen = useGame((s) => s.screen);
  const pc = useIsPC();
  const failed = useSnowStatus((s) => s.failed);
  const enabled = useSettings((s) => s.snowEffects);
  // 只是后备：实时的雪（ChristmasSnowSystem）出错时才用这层很轻的 CSS 雪
  if (active !== 'christmas' || !failed || !enabled || !SCREENS.has(screen)) return null;
  return (
    <div className="season-snow" aria-hidden>
      {pc && <div className="season-snow-layer far" />}
      <div className="season-snow-layer near" />
    </div>
  );
}
