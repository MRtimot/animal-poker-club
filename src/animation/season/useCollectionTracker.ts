// 圣诞收藏的进度跟踪：统计有变化时（每一局结算之后）检查有没有新解锁的物品。
// 解锁是确定的（同样的进度永远得到同样的结果），只在圣诞季进行；往年的收藏永远保留。
// 装备的称号 / 头像框改变时，重新发送玩家资料（在线房间里的其他玩家会看到）。
import { useEffect } from 'react';
import { useProfile } from '../../store/profileStore';
import { useSeason } from '../../store/seasonStore';
import { useCollection, equipped } from '../../store/collectionStore';
import { useAccount } from '../../store/accountStore';
import { net } from '../../net/netClient';
import '../../ui/season/collectionFlair';
import { sound } from '../../audio/sound';
import { ITEM_BY_ID } from '../../core/season/collection';

export function useCollectionTracker() {
  useEffect(() => {
    const run = () => {
      const season = useSeason.getState();
      if (season.active !== 'christmas') return;
      const fresh = useCollection.getState().check(useProfile.getState().stats, season.key);
      if (fresh.length) {
        const best = Math.max(...fresh.map((id) => ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'].indexOf(ITEM_BY_ID.get(id)?.rarity ?? 'COMMON')));
        sound.play(best >= 3 ? 'xmasBell' : 'xmasChime', 0.1);
      }
    };
    run();
    const offStats = useProfile.subscribe((s, prev) => {
      if (s.stats !== prev.stats) run();
    });
    const offSeason = useSeason.subscribe((s, prev) => {
      if (s.key !== prev.key || s.active !== prev.active) run();
    });
    // 换了身份（登录 / 退出）：换成那个身份的收藏
    const offAccount = useAccount.subscribe((s, prev) => {
      if (s.status !== prev.status || s.account?.createdAt !== prev.account?.createdAt) run();
    });
    let lastFlair = JSON.stringify(equipped());
    const offEquip = useCollection.subscribe((s) => {
      const now = JSON.stringify(equipped(s.save));
      if (now !== lastFlair) {
        lastFlair = now;
        net.updateProfile();
      }
    });
    return () => {
      offStats();
      offSeason();
      offAccount();
      offEquip();
    };
  }, []);
}
