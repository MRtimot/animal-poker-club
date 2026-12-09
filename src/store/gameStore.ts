import { create } from 'zustand';
import type { TableView } from '../core/game/view';
import type { ChatMessage, RoomInfo } from '../core/protocol';
import type { BlackjackView } from '../core/blackjack/types';
import type { BaccaratView } from '../core/baccarat/types';
import type { SlotMachineId, SlotView } from '../core/slot/types';
import { type GameMode } from '../core/gameMode';
import { useSettings } from './settingsStore';

export type Screen = 'home' | 'login' | 'onboarding' | 'profile' | 'creator' | 'quick' | 'slots' | 'online' | 'room' | 'game' | 'collection' | 'settings';
export type CameraMode = 'overview' | 'player' | 'free';
export type ConnStatus = 'idle' | 'connecting' | 'connected' | 'disconnected';

export interface Toast {
  id: number;
  text: string;
  /** warning：操作被拒绝、额度用完等提醒（Phase 7.2.3.4-e，按服务器提示的代码决定） */
  kind: 'info' | 'error' | 'warning' | 'success' | 'unlock';
}

export interface GameState {
  screen: Screen;
  mode: 'local' | 'online' | null;
  /** 德州扑克牌桌（与 bj 同一时间只会有一个） */
  view: TableView | null;
  /** 21 点牌桌 */
  bj: BlackjackView | null;
  /** 百家乐牌桌（与 view / bj 同一时间只会有一个） */
  bac: BaccaratView | null;
  /** 老虎机（与其他牌桌同一时间只会有一个） */
  slot: SlotView | null;
  /** 扑克大厅里选中的游戏模式 */
  hubMode: GameMode;
  /** 老虎机大厅里选中的机器 */
  slotPick: SlotMachineId;
  room: RoomInfo | null;
  chat: ChatMessage[];
  conn: ConnStatus;
  playerId: string | null;
  cameraMode: CameraMode;
  toasts: Toast[];
  /** 牌桌上暂缓显示的奖励提示（成就、升级、解锁）：结果演出结束后再逐张显示，见 pumpRewards */
  rewardQueue: string[];
  /** 正在“占用画面”的结果演出 / 收藏揭晓（有任何一个时，奖励提示先排队） */
  rewardHolds: string[];
  modal: null | 'rules' | 'tutorial' | 'leave';
  clockOffset: number; // serverTime - localTime
  onlineTab: 'create' | 'join';
  /** 已发送、等待服务器确认的牌局动作 */
  pendingAction: { id: string; type: string; at: number } | null;
  /** 收到“服务器即将重启”通知（之后的断线不是普通网络问题，房间会失效） */
  serverRestarting: boolean;
  /** 与服务器的往返延迟（毫秒），用于调试面板 */
  latency: number | null;
  /** 这个标签页最近所在的在线房间代码（刷新后用来回到座位；离开 / 房间失效时清空） */
  lastRoom: string | null;

  setScreen: (s: Screen) => void;
  setView: (v: TableView | null) => void;
  setBj: (v: BlackjackView | null) => void;
  setBac: (v: BaccaratView | null) => void;
  setSlot: (v: SlotView | null) => void;
  setRoom: (r: RoomInfo | null) => void;
  addChat: (m: ChatMessage) => void;
  setChat: (m: ChatMessage[]) => void;
  toast: (text: string, kind?: Toast['kind']) => void;
  dismissToast: (id: number) => void;
  /** 结果演出 / 收藏揭晓开始（on = true）或结束时调用 */
  holdRewards: (key: string, on: boolean) => void;
  set: (p: Partial<GameState>) => void;
}

let toastId = 1;

/** 一张合并提示最多几行（更多的分成下一张） */
export const REWARD_LINES_PER_TOAST = 3;
/** 奖励提示显示多久：第一行 5.2 秒，每多一行加 1.2 秒 */
export const rewardToastMs = (lines: number) => 5200 + Math.max(0, lines - 1) * 1200;
/** 同一时刻产生的几条奖励提示（例如一局结束时的成就 + 升级）先等一下，合并成一张 */
const REWARD_GATHER_MS = 700;
let pumpTimer: ReturnType<typeof setTimeout> | null = null;

export const useGame = create<GameState>()((set, get) => ({
  screen: 'home',
  mode: null,
  view: null,
  bj: null,
  bac: null,
  slot: null,
  // 大厅停在上次选的玩法（保存在偏好设置里；不允许保存偏好时只在本次打开期间记住）
  hubMode: useSettings.getState().lastMode,
  slotPick: 'royal-lion',
  room: null,
  chat: [],
  conn: 'idle',
  playerId: null,
  cameraMode: 'overview',
  toasts: [],
  rewardQueue: [],
  rewardHolds: [],
  modal: null,
  clockOffset: 0,
  onlineTab: 'create',
  pendingAction: null,
  serverRestarting: false,
  latency: null,
  lastRoom: null,

  setScreen: (screen) => set({ screen }),
  setView: (view) => {
    if (view) set({ view, bj: null, bac: null, slot: null, clockOffset: view.serverTime - Date.now() });
    else set({ view: null });
  },
  setBj: (bj) => {
    if (bj) set({ bj, view: null, bac: null, slot: null, clockOffset: bj.serverTime - Date.now() });
    else set({ bj: null });
  },
  setBac: (bac) => {
    if (bac) set({ bac, view: null, bj: null, slot: null, clockOffset: bac.serverTime - Date.now() });
    else set({ bac: null });
  },
  setSlot: (slot) => {
    if (slot) set({ slot, view: null, bj: null, bac: null, clockOffset: slot.serverTime - Date.now() });
    else set({ slot: null });
  },
  setRoom: (room) => set({ room }),
  addChat: (m) => set({ chat: [...get().chat, m].slice(-80) }),
  setChat: (chat) => set({ chat }),
  toast: (text, kind = 'info') => {
    // 牌桌上的奖励提示不立即显示：先让玩家看清这一局的结果，再一次一张地显示（见 pumpRewards）
    if (kind === 'unlock' && get().screen === 'game') {
      set({ rewardQueue: [...get().rewardQueue, text] });
      schedulePump(REWARD_GATHER_MS);
      return;
    }
    const id = toastId++;
    set({ toasts: [...get().toasts, { id, text, kind }].slice(-4) });
    setTimeout(() => get().dismissToast(id), kind === 'unlock' ? 5200 : 3200);
  },
  dismissToast: (id) => {
    const wasReward = get().toasts.some((t) => t.id === id && t.kind === 'unlock');
    set({ toasts: get().toasts.filter((t) => t.id !== id) });
    if (wasReward && get().rewardQueue.length) schedulePump(400);
  },
  holdRewards: (key, on) => {
    const holds = get().rewardHolds;
    if (on === holds.includes(key)) return;
    set({ rewardHolds: on ? [...holds, key] : holds.filter((k) => k !== key) });
    if (!on && get().rewardQueue.length) schedulePump(400);
  },
  set: (p) => set(p),
}));

function schedulePump(ms: number) {
  if (pumpTimer) clearTimeout(pumpTimer);
  pumpTimer = setTimeout(() => {
    pumpTimer = null;
    pumpRewards();
  }, ms);
}

/**
 * 显示排队中的奖励提示。
 * - 在牌桌上：没有结果演出 / 收藏揭晓、画面上也没有其他奖励提示时，才显示下一张（最多 3 行合并成一张）；
 * - 离开牌桌后：排队中的全部显示（合并成尽量少的几张），一条也不丢。
 */
export function pumpRewards() {
  const s = useGame.getState();
  if (!s.rewardQueue.length) return;
  const inGame = s.screen === 'game';
  if (inGame && (s.rewardHolds.length > 0 || s.toasts.some((t) => t.kind === 'unlock'))) return;
  const queue = [...s.rewardQueue];
  const chunks: string[][] = [];
  if (inGame) chunks.push(queue.splice(0, REWARD_LINES_PER_TOAST));
  else while (queue.length) chunks.push(queue.splice(0, REWARD_LINES_PER_TOAST));
  const added = chunks.map((lines) => ({ id: toastId++, text: lines.join('\n'), kind: 'unlock' as const, lines: lines.length }));
  useGame.setState({ rewardQueue: queue, toasts: [...s.toasts, ...added.map(({ lines: _l, ...t }) => t)] });
  for (const t of added) setTimeout(() => useGame.getState().dismissToast(t.id), rewardToastMs(t.lines));
}

// 离开牌桌：结果演出的占用一并结束，排队中的奖励提示马上显示
useGame.subscribe((s, p) => {
  if (p.screen === 'game' && s.screen !== 'game') {
    if (s.rewardHolds.length) useGame.setState({ rewardHolds: [] });
    if (s.rewardQueue.length) pumpRewards();
  }
});

// 大厅换了玩法：记进偏好设置（下次打开 / 刷新后大厅停在这里）
useGame.subscribe((s, p) => {
  if (s.hubMode !== p.hubMode && useSettings.getState().lastMode !== s.hubMode) useSettings.getState().set({ lastMode: s.hubMode });
});
