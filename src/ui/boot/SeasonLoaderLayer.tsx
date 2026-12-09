// 加载页的节日层（电脑版与手机版共用）：窗外的雪、远处圣诞树灯的暖色光斑、标题下方的“圣诞季”。
// 只用 CSS（几层背景图慢慢移动），不加 3D、不加计时器，几乎不占 GPU；系统开启“减少动态效果”时雪停在原处。
import { useSeason } from '../../store/seasonStore';
import { useSnowStatus } from '../../season/snow/snowSystem';
import { t, useLanguage } from '../../i18n';

export function SeasonLoaderBackdrop() {
  const active = useSeason((s) => s.active);
  const failed = useSnowStatus((s) => s.failed);
  if (active !== 'christmas') return null;
  // 雪由实时的雪系统画在加载页上面；只有它出错时才用这两层 CSS 雪
  return (
    <>
      <div className="apl-layer xmas-bokeh" aria-hidden />
      {failed && <div className="apl-layer xmas-snow far" aria-hidden />}
      {failed && <div className="apl-layer xmas-snow near" aria-hidden />}
    </>
  );
}

export function SeasonLoaderBadge() {
  const config = useSeason((s) => s.config);
  const en = useLanguage() === 'en';
  if (!config) return null;
  // 读屏文字：英文界面用字典里的名字（与大厅的 SeasonBadge 相同）
  return (
    <div className="xmas-season-line" aria-label={en ? t('home.season.name') : config.name}>
      <i aria-hidden>❄</i>
      <span>{config.en}</span>
      <i aria-hidden>❄</i>
    </div>
  );
}
