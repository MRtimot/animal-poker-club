// 节日季的事件导演：不是新的演出系统，只是听现有的演出状态，在合适的时刻加一层节日的声音与灯光。
//   老虎机中奖演出（cineStore）：小奖一声钢片琴的叮，大奖 / 巨奖 / 史诗大奖响起圣诞铃、节日灯更亮；
//   全局失败演出（defeatStore）：出现“DEFEATED”时远处一声低沉的钟。
//   圣诞动物动画：真实结果确定之后才标记“大奖 / 胜利 / 失败”（老虎机大奖、21 点黑杰克、百家乐押中和局、失败演出），
//   动物按自己的性格庆祝；失败演出期间只让配饰下垂，原有的失败 / 处决动画完全不变。
// 结果、派彩、演出流程本身都不变；节日主题关闭时什么都不做。整个页面只挂一次（App），离开时取消订阅。
import { useEffect } from 'react';
import { environment } from '../../season/environment/environment';
import { snowSystem } from '../../season/snow/snowSystem';
import { useSlotCine } from '../slot/cineStore';
import { useDefeat } from '../defeat/defeatStore';
import { useSeason } from '../../store/seasonStore';
import { sound } from '../../audio/sound';
import { seasonGlow } from '../../three/season/ChristmasDecor';
import { christmasAnimals } from './christmasAnimalRuntime';
import { useBjCine } from '../blackjack/cineStore';
import { useBacCine } from '../baccarat/cineStore';
import { useGame } from '../../store/gameStore';
import { useSettings } from '../../store/settingsStore';
import { isTouchPrimary } from '../../audio/sound';
import { SLOT_HOST_ID } from '../../core/slot/types';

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
        // 老虎机的动物与玩家：大奖的圣诞庆祝（结果已经确定，动画只是表现）
        christmasAnimals.mark(SLOT_HOST_ID, 'CHRISTMAS_BIG_WIN', c.tier === 'big' ? 3.5 : 5);
        christmasAnimals.mark(useGame.getState().slot?.viewerId ?? useGame.getState().playerId, 'CHRISTMAS_BIG_WIN', c.tier === 'big' ? 3.5 : 5);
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
    // 失败演出：输家进入“失败”层（圣诞层不碰身体，只让围巾 / 帽子下垂、铃铛不响）；演出结束后赢家平静地庆祝
    const offDefeatAnim = useDefeat.subscribe((d, prev) => {
      if (!xmas()) return;
      if (d.seq && d.seq !== prev.seq) christmasAnimals.mark(d.seq.loserId, 'CHRISTMAS_DEFEAT', 40);
      if (!d.seq && prev.seq) {
        christmasAnimals.clearMarks('CHRISTMAS_DEFEAT');
        if (prev.seq.winnerId && !prev.skipped) christmasAnimals.mark(prev.seq.winnerId, 'CHRISTMAS_VICTORY', 3.5);
      }
    });
    // 21 点黑杰克、百家乐押中和局：玩家自己的圣诞大奖庆祝
    const offBj = useBjCine.subscribe((c, prev) => {
      if (!xmas() || !c.cine || c.cine.phase !== 'verdict' || prev.cine?.phase === 'verdict') return;
      if (c.cine.outcome === 'blackjack') christmasAnimals.mark(useGame.getState().bj?.viewerId ?? useGame.getState().playerId, 'CHRISTMAS_BIG_WIN', 3.5);
    });
    const offBac = useBacCine.subscribe((c, prev) => {
      if (!xmas() || !c.cine || c.cine.phase !== 'verdict' || prev.cine?.phase === 'verdict') return;
      if (c.cine.winner === 'tie' && (c.cine.profit ?? 0) > 0) christmasAnimals.mark(useGame.getState().bac?.viewerId ?? useGame.getState().playerId, 'CHRISTMAS_BIG_WIN', 3.5);
    });
    // 圣诞动物动画的画质跟着设置走（手机最多“中”）
    const applyQuality = () => christmasAnimals.setQuality(useSettings.getState().quality, isTouchPrimary());
    applyQuality();
    const offQuality = useSettings.subscribe((st, prev) => {
      if (st.quality !== prev.quality) applyQuality();
    });
    return () => {
      offSlot();
      offDefeat();
      offDefeatAnim();
      offBj();
      offBac();
      offQuality();
    };
  }, []);
}
