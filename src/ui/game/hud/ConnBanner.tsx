// 在线牌桌的连接横幅：短暂的换连接 / 网络抖动（不到 1.5 秒）不显示，避免频繁闪烁
import { useEffect, useState } from 'react';
import { useGame } from '../../../store/gameStore';
import { useT } from '../../../i18n';

/** 断线多久之后才算“连接中断”（显示横幅、锁定操作） */
export const CONN_LOST_DELAY = 1500;

/**
 * 在线模式下与服务器断开超过 1.5 秒：横幅提示，同时牌桌的行动 / 下注按钮暂时停用
 * （断线时点的操作会排队，等重新连上才送出，那时可能已经超时，玩家会以为操作被“吞了”）。
 * 单人模式（mode = 'local'）永远返回 false。只影响界面，不影响服务器的计时与自动操作。
 */
export function useConnLost() {
  const mode = useGame((s) => s.mode);
  const conn = useGame((s) => s.conn);
  const [lost, setLost] = useState(false);
  // 只看“连上 / 没连上”：重试时状态会在 连接中 ↔ 断开 之间来回切换，不能每次都重新计时（否则一直不算断线）
  const down = mode === 'online' && conn !== 'connected';
  useEffect(() => {
    if (!down) return setLost(false);
    const t = setTimeout(() => setLost(true), CONN_LOST_DELAY);
    return () => clearTimeout(t);
  }, [down]);
  return down && lost;
}

export function ConnBanner() {
  const restarting = useGame((s) => s.serverRestarting);
  const lost = useConnLost();
  const t = useT();
  if (!lost) return null;
  return (
    <div className="conn-banner" role="alert">
      {restarting ? t('conn.restarting') : t('conn.lost')}
    </div>
  );
}

/** 行动区 / 下注区停用时盖在上面的说明（不拦截点击之外的东西：按钮本身已经 disabled） */
export function ConnLockNote() {
  const t = useT();
  return (
    <div className="conn-lock-note" role="status">
      {t('conn.lockNote')}
    </div>
  );
}
