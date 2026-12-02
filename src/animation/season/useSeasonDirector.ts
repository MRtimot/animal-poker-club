// 节日季的事件导演：不是新的演出系统，只是听现有的演出状态，在合适的时刻加一层节日的声音与灯光。
//   老虎机中奖演出（cineStore）：小奖一声钢片琴的叮，大奖 / 巨奖 / 史诗大奖响起圣诞铃、节日灯更亮；
//   全局失败演出（defeatStore）：出现“DEFEATED”时远处一声低沉的钟。
// 结果、派彩、演出流程本身都不变；节日主题关闭时什么都不做。整个页面只挂一次（App），离开时取消订阅。
import { useEffect } from 'react';
import { environment } from '../../season/environment/environment';
import { snowSystem } from '../../season/snow/snowSystem';
import { useSlotCine } from '../slot/cineStore';
import { useDefeat } from '../defeat/defeatStore';
import { useSeason } from '../../store/seasonStore';
import { sound } from '../../audio/sound';
import { seasonGlow } from '../../three/season/ChristmasDecor';

const TIER_GLOW = { none: 0, win: 0.35, big: 0.8, mega: 1, epic: 1 } as const;

export function useSeasonDirector() {
  useEffect(() => {
    const xmas = () => useSeason.getState().active === 'christmas';
    const offSlot = useSlotCine.subscribe((c, prev) => {
      if (!xmas() || c.phase === prev.phase || c.phase !== 'presenting' || c.skipped) return;
      const glow = TIER_GLOW[c.tier] ?? 0;
      if (glow > 0) seasonGlow.boost = Math.max(seasonGlow.boost, glow);
      // 大奖时雪也大一点（只是画面，几秒后恢复）
      if (c.tier === 'big' || c.tier === 'mega' || c.tier === 'epic') {
        snowSystem.boost(glow);
        // 环境进入“大奖”：灯更亮、壁炉更暖、雪更大、灯同步庆祝，几秒后平滑回到原来的夜
        environment.triggerBigWin(glow);
      } else if (c.tier === 'win') environment.triggerVictory(0.5);
      if (c.tier === 'win') sound.play('xmasChime', 0.15);
      else if (c.tier === 'big') sound.play('xmasBell', 0.25);
      else if (c.tier === 'mega' || c.tier === 'epic') {
        sound.play('xmasBell', 0.2);
        sound.play('xmasBell', 1.4);
      }
    });
    const offDefeat = useDefeat.subscribe((d, prev) => {
      if (!xmas() || d.phase === prev.phase || d.skipped) return;
      // 失败的结果确认时：一声低沉的铃（之后交给原有的失败演出：沉默、冲击、风、雪）；“DEFEATED”时远处的钟
      if (d.phase === 'result') sound.bell('cinematic', 0.05);
      if (d.phase === 'defeated') sound.play('xmasToll', 0.1);
    });
    return () => {
      offSlot();
      offDefeat();
    };
  }, []);
}
