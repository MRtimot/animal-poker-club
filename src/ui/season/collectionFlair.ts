// 收藏装备的称号 / 头像框 → 玩家资料（在线时其他玩家也看得到；服务器按白名单接受）
import { useCollection, equipped } from '../../store/collectionStore';
import { ITEM_BY_ID, titleText, type FrameId } from '../../core/season/collection';
import { setFlairSource } from '../../store/profileStore';
import type { PlayerProfile } from '../../core/player/profile';

export function flairOf(e = equipped()): PlayerProfile['flair'] | undefined {
  const title = titleText(e.title) ?? undefined;
  const fe = e.frame ? ITEM_BY_ID.get(e.frame)?.effect : undefined;
  const frame = fe?.kind === 'frame' ? (fe.frame as FrameId) : undefined;
  return title || frame ? { ...(title ? { title } : {}), ...(frame ? { frame } : {}) } : undefined;
}

setFlairSource(() => flairOf());

export function useMyFlair() {
  const save = useCollection((s) => s.save);
  return flairOf(equipped(save));
}
