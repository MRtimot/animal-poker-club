// 老虎机结算（游客，在本机）：与服务器使用同一套规则 applySlotSpin；每转只结算一次（spinId）。
// 登录玩家的奖励由服务器结算并推送，这里什么都不做。
import type { SlotEconomy, SlotSpinFacts } from '../core/slot/types';
import { SPECIES } from '../core/player/profile';
import { sound } from '../audio/sound';
import { useGame } from '../store/gameStore';
import { isAccountMode, useProfile } from '../store/profileStore';
import { isSpeciesUnlocked, levelFromXp } from './progression';
import { applySlotSpin } from './rewards';
import { achievementToast, levelUpToast, animalToast } from '../ui/common/gameText';

/** 成就 / 升级提示在中奖演出之后再出现 */
const TOAST_DELAY = 2600;

export function settleGuestSlot(f: SlotSpinFacts, economy: SlotEconomy) {
  if (isAccountMode()) return;
  const st = useProfile.getState();
  const before = { level: levelFromXp(st.xp), ach: st.achievements };
  const { stats, xp } = applySlotSpin(st.stats, f);
  const res = st.settleTableRound(`slot:${f.spinId}`, xp, stats, economy === 'profile' ? f.profit : 0);
  if (!res || (!res.newAchievements.length && !res.levelUp)) return;
  setTimeout(() => {
    const toast = useGame.getState().toast;
    for (const id of res.newAchievements) {
      const text = achievementToast(id);
      if (text) toast(text, 'unlock');
    }
    if (res.levelUp) toast(levelUpToast(res.levelUp), 'unlock');
    sound.play('unlock', 0.4);
    const now = useProfile.getState();
    const lvl = res.levelUp ?? before.level;
    for (const s of SPECIES) if (!isSpeciesUnlocked(s.id, before.level, before.ach) && isSpeciesUnlocked(s.id, lvl, now.achievements)) toast(animalToast(s.id), 'unlock');
  }, TOAST_DELAY);
}
