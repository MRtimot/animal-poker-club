// 结果演出占用画面时，牌桌上的奖励提示（成就、升级、解锁、收藏）先排队，演出结束后再一次一张地显示。
// 只影响提示出现的时间与位置，不影响成就、收藏的判定与发放。
import { useEffect } from 'react';
import { useGame } from '../../store/gameStore';

export function useRewardHold(key: string, active: boolean) {
  useEffect(() => {
    if (!active) return;
    useGame.getState().holdRewards(key, true);
    return () => useGame.getState().holdRewards(key, false);
  }, [key, active]);
}
