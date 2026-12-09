// 统一的牌局接口：本地 AI 对战与在线房间使用相同的 UI
import type { PlayerAction } from '../core/table/types';
import { useGame, type Screen } from '../store/gameStore';
import { useFx } from '../store/fxStore';
import { useAccount } from '../store/accountStore';
import { voice } from '../audio/voice';
import { sound } from '../audio/sound';
import type { BjCommand } from '../core/blackjack/types';
import type { BacCommand } from '../core/baccarat/types';
import type { SlotCommand } from '../core/slot/types';
import type { GameMode } from '../core/gameMode';
import { localAction, localChat, restartLocalGame } from './localHost';
import { blackjackChat, blackjackCommand } from './localBlackjack';
import { baccaratChat, baccaratCommand } from './localBaccarat';
import { slotCommand } from './localSlot';
import { stopLocalTable } from './localTable';
import { net } from './netClient';
import { getLanguage } from '../i18n';
import { describeServerMessage, toastKind } from '../ui/common/serverText';

/** 清理牌桌上的临时表现：角色语音、气泡、动画、说话状态、音乐紧张度（不碰玩家永久存档） */
function clearTableFx() {
  voice.stop();
  useFx.getState().reset();
  sound.stopTransient();
}

/** 本机牌局主机返回的原因（只有中文原文）：按原文换成当前语言，显示方式按认出的代码决定 */
function localError(err: string) {
  const n = describeServerMessage({ message: err }, getLanguage(), 'action');
  useGame.getState().toast(n.text, toastKind(n.severity));
}

export const session = {
  action(a: PlayerAction) {
    const g = useGame.getState();
    if (g.mode === 'local') {
      const err = localAction(a);
      if (err) localError(err);
    } else if (g.mode === 'online') {
      net.action(a, g.view?.handNumber);
    }
  },
  /** 21 点命令（下注、要牌、停牌、加倍、分牌、下一局、补给） */
  blackjack(cmd: BjCommand) {
    const g = useGame.getState();
    if (!g.bj) return;
    const ref = { round: g.bj.round, token: g.bj.token };
    if (g.mode === 'local') {
      const err = blackjackCommand(cmd, ref);
      if (err) localError(err);
    } else if (g.mode === 'online') net.blackjack(cmd, ref);
  },
  /** 百家乐命令（确认下注、不下注、下一局、补给） */
  baccarat(cmd: BacCommand) {
    const g = useGame.getState();
    if (!g.bac) return;
    const ref = { round: g.bac.round };
    if (g.mode === 'local') {
      const err = baccaratCommand(cmd, ref);
      if (err) localError(err);
    } else if (g.mode === 'online') net.baccarat(cmd, ref);
  },
  /** 老虎机命令（转动、快速停止、补给） */
  slot(cmd: SlotCommand) {
    const g = useGame.getState();
    if (!g.slot) return;
    const ref = { round: g.slot.round };
    if (g.mode === 'local') {
      const err = slotCommand(cmd, ref);
      if (err) localError(err);
    } else if (g.mode === 'online') net.slot(cmd, ref);
  },
  chat(text: string) {
    const t = text.trim().slice(0, 100);
    if (!t) return;
    const g = useGame.getState();
    if (g.mode === 'local' && g.bj) blackjackChat(t, 'chat');
    else if (g.mode === 'local' && g.bac) baccaratChat(t, 'chat');
    else if (g.mode === 'local') localChat(t, 'chat');
    else net.chat(t);
  },
  emote(e: string) {
    const g = useGame.getState();
    if (g.mode === 'local' && g.bj) blackjackChat(e, 'emote');
    else if (g.mode === 'local' && g.bac) baccaratChat(e, 'emote');
    else if (g.mode === 'local') localChat(e, 'emote');
    else net.emote(e);
  },

  /**
   * 单人牌桌（本机 AI / 登录玩家的服务器单人局）离开后回大厅；多人在线房间回首页（与以前一样）
   */
  exitTarget(): Screen {
    const g = useGame.getState();
    return g.mode === 'online' && !g.room?.solo ? 'home' : 'quick';
  },

  /**
   * 离开牌桌 / 房间，回到指定页面（默认首页）。所有“离开”按钮都走这里：
   * 停止本地 AI 与计时器 → 通知服务器离开房间（游客随后断开连接）→ 停止语音与动画 → 清空临时牌局状态 → 切换页面。
   * 玩家永久存档（等级、经验、金币、动物、成就、设置）不受影响。
   * 同步执行且可重复调用：连续点击只会多发一次无害的“离开”消息。
   */
  leave(to: Screen = 'home') {
    const g = useGame.getState();
    if (g.mode === 'local') stopLocalTable();
    // 游客回首页 / 大厅时断开连接（首页不保持多人连接）；回到“在线”页面要继续创建 / 加入房间，保持连接
    if (g.mode === 'online' || g.room) net.leaveRoom({ disconnect: useAccount.getState().status !== 'signedIn' && to !== 'online' });
    clearTableFx();
    // 回到大厅：停在刚才玩的玩法（老虎机有自己的大厅）
    const played: GameMode | null = g.bj ? 'blackjack-21' : g.bac ? 'baccarat' : g.slot ? 'slot-machine' : g.view ? 'texas-holdem' : null;
    g.set({ mode: null, view: null, bj: null, bac: null, slot: null, room: null, chat: [], pendingAction: null, modal: null, cameraMode: 'overview', ...(to === 'quick' && played ? { hubMode: played } : {}) });
    g.setScreen(to);
  },

  /** 再来一局：开始一场全新的对局（不沿用上一局的牌局状态） */
  playAgain() {
    const g = useGame.getState();
    clearTableFx();
    g.set({ pendingAction: null, modal: null });
    if (g.room?.solo) net.restartSolo();
    else if (g.mode === 'local') restartLocalGame();
  },
};
