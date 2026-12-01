// 全局季节状态（整个网页只有这一份）：首页、加载页、模式选择、所有牌桌、老虎机、在线房间都读这里。
// 由玩家设置（自动 / 一直开 / 关闭）、网址 ?season=（测试用）与日期（UTC+8）决定；
// 写到 <html data-season="christmas">，界面样式只需要按这个属性切换，不需要每个组件自己判断。
// 直接打开任何页面、刷新、前进 / 后退、重连之后都一样，因为它不属于任何一个页面。
import { create } from 'zustand';
import { SEASONS, effectiveSeason, seasonKey, setDialogueSeason, type SeasonConfig, type SeasonId } from '../core/season/season';
import { useSettings } from './settingsStore';

interface SeasonState {
  active: SeasonId;
  /** 当前季节的配置（默认主题时为 null） */
  config: SeasonConfig | null;
  /** 这一季的编号（欢迎页只显示一次） */
  key: string;
}

const urlOverride = (): string | null => {
  try {
    return typeof location !== 'undefined' ? new URLSearchParams(location.search).get('season') : null;
  } catch {
    return null;
  }
};

function compute(): SeasonState {
  const active = effectiveSeason(useSettings.getState().seasonTheme, Date.now(), urlOverride());
  return { active, config: active === 'default' ? null : SEASONS[active], key: seasonKey(active) };
}

export const useSeason = create<SeasonState>()(() => compute());

function apply(s: SeasonState) {
  if (typeof document !== 'undefined') {
    if (s.active === 'default') delete document.documentElement.dataset.season;
    else document.documentElement.dataset.season = s.active;
  }
  // 本地对局的台词与玩家看到的季节一致（服务器只按日期）
  setDialogueSeason(s.active);
}

function refresh() {
  const next = compute();
  const cur = useSeason.getState();
  if (next.active !== cur.active || next.key !== cur.key) useSeason.setState(next);
  apply(useSeason.getState());
}

apply(useSeason.getState());
useSettings.subscribe((s, prev) => {
  if (s.seasonTheme !== prev.seasonTheme) refresh();
});
// 跨过季节的开始 / 结束日期（页面一直开着）：每 10 分钟检查一次，到期自动回到默认主题
if (typeof window !== 'undefined') window.setInterval(refresh, 10 * 60_000);

export const isChristmas = () => useSeason.getState().active === 'christmas';
