// 本地老虎机：在浏览器里运行与服务器同一套控制器（完全离线）。
// 游客的下注使用持久金币（profile）；登录玩家连不上服务器时只能玩练习机（table，不影响账号）。
// 本地离线模式不以防作弊为目标：转动与存档都在玩家自己的设备上。登录玩家的转动由服务器裁决。
import { SlotController } from '../core/slot/controller';
import { slotHostProfile } from '../core/slot/hosts';
import type { SlotCommand, SlotEconomy, SlotMachineId } from '../core/slot/types';
import { REFILL_CHIPS } from '../core/blackjack/rules';
import { settleGuestSlot } from '../progress/slotTracker';
import { useGame } from '../store/gameStore';
import { currentProfile, isAccountMode, useProfile } from '../store/profileStore';
import { LOCAL_PLAYER_ID } from './localHost';
import { claimLocalTable } from './localTable';

const PRACTICE_CHIPS = 1000;

let controller: SlotController | null = null;
let unsub: (() => void) | null = null;

export function startLocalSlot(machine: SlotMachineId) {
  claimLocalTable(stopLocalSlot);
  stopLocalSlot();
  const economy: SlotEconomy = isAccountMode() ? 'table' : 'profile';
  const c = new SlotController({
    machineId: machine,
    player: { id: LOCAL_PLAYER_ID, profile: currentProfile() },
    economy,
    chips: economy === 'profile' ? useProfile.getState().chips : PRACTICE_CHIPS,
    refillTo: economy === 'profile' ? REFILL_CHIPS : PRACTICE_CHIPS,
    host: slotHostProfile(machine),
  });
  controller = c;
  c.hooks = {
    balanceOf: (id) => (economy === 'profile' && id === LOCAL_PLAYER_ID ? useProfile.getState().chips : null),
    refill: (id) => (economy === 'profile' && id === LOCAL_PLAYER_ID ? useProfile.getState().refillChips(c.engine.minBet) : PRACTICE_CHIPS),
    refillsLeft: (id) => (economy === 'profile' && id === LOCAL_PLAYER_ID ? useProfile.getState().refillsLeft() : null),
    onRound: (facts) => settleGuestSlot(facts, economy),
  };
  const g = useGame.getState();
  g.set({ mode: 'local', room: null, chat: [], playerId: LOCAL_PLAYER_ID, view: null, bj: null, bac: null, slot: null });
  unsub = c.subscribe(() => {
    if (controller === c) useGame.getState().setSlot(c.getView(LOCAL_PLAYER_ID));
  });
  c.start();
  useGame.getState().setSlot(c.getView(LOCAL_PLAYER_ID));
}

/** 转动途中离开：结果在转动开始时已经确定，按真实结果结算一次（不能靠离开逃掉输的那一注） */
export function stopLocalSlot() {
  unsub?.();
  unsub = null;
  const c = controller;
  controller = null;
  if (!c) return;
  const facts = c.leaveFacts();
  if (facts) settleGuestSlot(facts, c.getView(LOCAL_PLAYER_ID).economy);
  c.leave();
  c.stop();
}

export function slotCommand(cmd: SlotCommand, ref: { round: number }): string | null {
  if (!controller) return '机器还没有准备好';
  return controller.handle(LOCAL_PLAYER_ID, cmd, ref);
}

/** 仅开发模式：让下一转停在指定的结果上（只是挑选停止位置，判奖与派彩照常由引擎计算） */
export async function debugForceSlot(kind: 'lose' | 'win' | 'big' | 'mega' | 'epic' | 'scatter' | 'tease'): Promise<string> {
  if (!import.meta.env.DEV || !controller) return '不可用';
  const c = controller;
  if (c.engine.phase !== 'ready') return '只能在可以转动时使用';
  const { rigSlotNext } = await import('../core/slot/debug');
  return rigSlotNext(c, kind) ? `下一转：${kind}` : '找不到这样的结果';
}
