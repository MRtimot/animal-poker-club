// 在线客户端：自建 WebSocket 服务器连接、自动重连、状态同步（无任何第三方服务）
import { PROTOCOL_VERSION, type ClientMessage, type RoomSettings, type ServerMessage, type SoloSettings } from '../core/protocol';
import { onIdentityChanged, onServerAccount, onServerProgress } from '../store/accountStore';
import type { PlayerAction } from '../core/table/types';
import type { BjCommand } from '../core/blackjack/types';
import type { BacCommand } from '../core/baccarat/types';
import type { SlotCommand } from '../core/slot/types';
import type { GameMode } from '../core/gameMode';
import type { AIDifficulty, AIPersonality } from '../core/ai/ai';
import { useGame } from '../store/gameStore';
import { currentProfile } from '../store/profileStore';
import { safeStorage } from '../utils/format';
import { serverWsUrl } from './serverAddress';
import { parseServerMessage } from './validate';
import { startTabSession } from './tabSession';
import { getLanguage, t } from '../i18n';
import { describeServerMessage, noticeText, toastKind } from '../ui/common/serverText';

const SESSION_KEY = 'apc-session';
const LAST_ROOM_KEY = 'apc-last-room';

/**
 * 在线会话保存在 sessionStorage：每个浏览器标签页是一名独立玩家，刷新页面仍能回到原来的座位。
 * （localStorage 会让同一浏览器的两个标签页共用一个座位，互相挤掉）
 */
function tabStorage(): Storage | undefined {
  try {
    const s = window.sessionStorage;
    s.getItem('x');
    return s;
  } catch {
    return safeStorage();
  }
}

/** 记录 / 清除本标签页所在的房间（同时更新界面可以订阅的 lastRoom） */
function rememberRoom(code: string | null) {
  if (code) tabStorage()?.setItem(LAST_ROOM_KEY, code);
  else tabStorage()?.removeItem(LAST_ROOM_KEY);
  if (useGame.getState().lastRoom !== code) useGame.getState().set({ lastRoom: code });
}

export type CreateRoomResult = { ok: true; code: string } | { ok: false; message: string };

let actionSeq = 0;
const newActionId = () => `a${Date.now().toString(36)}${(actionSeq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

class NetClient {
  private ws: WebSocket | null = null;
  private retry = 0;
  private retryTimer: number | null = null;
  private queue: ClientMessage[] = [];
  private wanted = false;
  private pingTimer: number | null = null;
  /** 服务器时间 − 本机时间（来自心跳；只用于显示房间保留到几点） */
  serverOffset = 0;
  /** 回到前台后确认连接还活着：等不到回应就换一条新连接 */
  private probeTimer: number | null = null;
  private hiddenAt: number | null = null;
  /**
   * 已经发出“离开房间”、还没收到服务器确认（room: null）。
   * 这期间服务器之前已经发出的牌局状态 / 房间更新 / 聊天可能还在路上，必须忽略，
   * 否则玩家回到首页后会被旧消息“拉回”牌桌，看到一张卡住的旧牌桌。
   */
  private leavingRoom = false;
  /** 离开确认后断开连接（游客不需要一直保持空闲连接） */
  private disconnectAfterLeave = false;
  /** 离开之后玩家已经开始新的房间操作（创建 / 加入 / 开始对局） */
  private intentSinceLeave = false;
  private versionWarned = false;
  /**
   * 复制出来的标签页会带着同一个会话编号：第一次连接前确认没有别的标签页在用它（见 tabSession.ts），
   * 否则两个标签页会互相挤下线、无限重连。
   */
  private tabCheck: Promise<boolean> | null =
    typeof window !== 'undefined'
      ? startTabSession({
          getSessionId: () => this.sessionId,
          resetSession: () => {
            tabStorage()?.removeItem(SESSION_KEY);
            rememberRoom(null);
          },
        }).ready
      : null;

  url(): string {
    return serverWsUrl();
  }

  get sessionId(): string | undefined {
    return tabStorage()?.getItem(SESSION_KEY) ?? undefined;
  }

  /** 这个标签页刷新前是否在某个房间里（是的话打开页面时自动重连回座位） */
  get wasInRoom(): boolean {
    return !!tabStorage()?.getItem(LAST_ROOM_KEY);
  }

  connect() {
    this.wanted = true;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) return;
    const g = useGame.getState();
    g.set({ conn: 'connecting' });
    if (this.tabCheck) {
      // 先确认会话没有被另一个标签页占用（最多等 0.2 秒），之后再连接；期间要发送的消息进入队列
      const check = this.tabCheck;
      void check.then(() => {
        if (this.tabCheck === check) this.tabCheck = null;
        if (this.wanted) this.connect();
      });
      return;
    }
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.url());
    } catch {
      g.set({ conn: 'disconnected' });
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      this.raw({ t: 'hello', sessionId: this.sessionId, profile: currentProfile(), v: PROTOCOL_VERSION });
      const q = this.queue;
      this.queue = [];
      // 离开消息可能随旧连接一起丢了：重新连上后再说一次，而且必须排在之后的“创建 / 加入房间”前面。
      // （以前是收到 welcome 后才补发，排在新请求后面，会把玩家从刚进入的新房间里踢出去）
      if (this.leavingRoom && !q.some((m) => m.t === 'leaveRoom')) q.unshift({ t: 'leaveRoom' });
      q.forEach((m) => this.raw(m));
      this.startPing();
    };
    this.bind(ws);
  }

  /** 绑定一条已经成为“当前连接”的 WebSocket 的消息与关闭处理 */
  private bind(ws: WebSocket) {
    ws.onmessage = (ev) => {
      // 结构不对的消息（版本不一致、被截断）直接丢弃，不让界面崩溃
      const msg = parseServerMessage(ev.data);
      if (!msg) {
        if (import.meta.env.DEV) console.warn('[联机] 忽略格式不正确的服务器消息', String(ev.data).slice(0, 200));
        return;
      }
      this.handle(msg);
    };
    ws.onclose = () => this.lost(ws);
    ws.onerror = () => {
      /* onclose 会处理 */
    };
  }

  /** 当前连接断开（或已确认失效）：清理这条连接的计时器，需要时重连 */
  private lost(ws: WebSocket) {
    if (this.ws !== ws) return;
    // 正在换连接、新连接已经打开：旧连接被关闭通常就是因为服务器已经把会话移到了新连接上
    // （服务器收到新连接的 hello 时会关闭旧连接，这可能比新连接的 welcome 先到）。直接改用新连接，
    // 不出现“连接中断”、不另外重连；welcome 随后在新连接上照常处理
    if (this.rotating && this.wanted && this.rotating.ws.readyState === WebSocket.OPEN) {
      this.rotating.adopt();
      return;
    }
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
    if (this.rotateTimer) clearTimeout(this.rotateTimer);
    this.rotateTimer = null;
    this.ws = null;
    if (this.probeTimer) clearTimeout(this.probeTimer);
    this.probeTimer = null;
    useGame.getState().set({ conn: 'disconnected' });
    if (this.wanted) this.scheduleReconnect();
  }

  private startPing() {
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.raw({ t: 'ping', time: Date.now() });
    this.pingTimer = window.setInterval(() => {
      const ws = this.ws;
      this.raw({ t: 'ping', time: Date.now() });
      // 静默断网（数据发不出去也收不到，但连接看起来还在）时浏览器可能很久都不触发 onclose，
      // 玩家一直看到“已连接”、牌桌却不动。心跳 10 秒没有回应就当作连接失效，换一条新连接
      if (ws && ws.readyState === WebSocket.OPEN && !this.probeTimer) this.probe(ws, 10_000);
    }, 20000);
  }

  // ───────────── 无缝换连接（Vercel 免费方案每条连接最长 300 秒） ─────────────

  private rotateTimer: number | null = null;
  /** 正在建立、还没换上的新连接（adopt：立即把它换成当前连接） */
  private rotating: { ws: WebSocket; adopt: () => void; drop: () => void } | null = null;

  /** 放弃正在建立的新连接（完全断开 / 换身份重连时） */
  private dropRotation() {
    const r = this.rotating;
    this.rotating = null;
    r?.drop();
  }

  private scheduleRotate(maxMs: number) {
    if (this.rotateTimer) clearTimeout(this.rotateTimer);
    // 在平台强制断开前 30 秒，先建立新连接再关闭旧连接，玩家感觉不到
    this.rotateTimer = window.setTimeout(() => this.rotate(maxMs), Math.max(10_000, maxMs - 30_000));
  }

  private rotate(maxMs: number) {
    this.rotateTimer = null;
    this.dropRotation();
    const old = this.ws;
    if (!old || old.readyState !== WebSocket.OPEN || !this.wanted) return;
    let next: WebSocket;
    try {
      next = new WebSocket(this.url());
    } catch {
      return;
    }
    let swapped = false;
    const giveUp = window.setTimeout(() => {
      if (!swapped) next.close();
    }, 10_000);
    /** 把新连接换成当前连接，关闭旧连接 */
    const adopt = () => {
      swapped = true;
      if (this.rotating?.ws === next) this.rotating = null;
      clearTimeout(giveUp);
      this.ws = next;
      this.bind(next);
      old.onclose = null;
      old.onmessage = null;
      old.onerror = null;
      try {
        old.close();
      } catch {
        /* 已经关闭 */
      }
      if (this.probeTimer) clearTimeout(this.probeTimer);
      this.probeTimer = null;
      this.startPing();
      // 离开确认可能正好发到刚关闭的旧连接上：没有开始新的房间操作时再说一次
      if (this.leavingRoom && !this.intentSinceLeave) this.raw({ t: 'leaveRoom' });
    };
    this.rotating = {
      ws: next,
      adopt,
      drop: () => {
        clearTimeout(giveUp);
        next.onopen = null;
        next.onmessage = null;
        next.onclose = null;
        try {
          next.close();
        } catch {
          /* 已经关闭 */
        }
      },
    };
    next.onopen = () => next.send(JSON.stringify({ t: 'hello', sessionId: this.sessionId, profile: currentProfile(), rotate: true, v: PROTOCOL_VERSION } satisfies ClientMessage));
    next.onmessage = (ev) => {
      const msg = parseServerMessage(ev.data);
      if (!msg) return;
      if (!swapped && msg.t === 'welcome') {
        if (this.ws !== old) {
          // 期间旧连接已经断开并重新连接过：放弃这条
          if (this.rotating?.ws === next) this.rotating = null;
          next.close();
          return;
        }
        adopt();
      }
      this.handle(msg);
    };
    next.onclose = () => {
      clearTimeout(giveUp);
      if (this.rotating?.ws === next) this.rotating = null;
      // 换连接失败：稍后再试（旧连接仍然可用）
      if (!swapped && this.ws === old) this.scheduleRotate(Math.min(maxMs, 90_000));
    };
  }

  noteHidden() {
    this.hiddenAt = Date.now();
  }

  /** 回到前台 / 网络恢复 */
  wake() {
    const away = this.hiddenAt ? Date.now() - this.hiddenAt : Infinity;
    this.hiddenAt = null;
    if (!this.wanted) return;
    const ws = this.ws;
    if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
      // 跳过剩下的退避等待，马上重连
      if (this.retryTimer) clearTimeout(this.retryTimer);
      this.retryTimer = null;
      this.retry = 0;
      this.connect();
      return;
    }
    if (ws.readyState !== WebSocket.OPEN || away < 3000 || this.probeTimer) return;
    this.raw({ t: 'ping', time: Date.now() });
    this.probe(ws, 4000);
  }

  /** 已经发出 ping：ms 内没有收到 pong 就丢弃这条连接并重连（收到 pong 时清除） */
  private probe(ws: WebSocket, ms: number) {
    this.probeTimer = window.setTimeout(() => {
      this.probeTimer = null;
      // 没有回应：这条连接已经失效（例如锁屏期间被系统断开但浏览器还不知道）。
      // 不能只调用 close() 再等 onclose：对方已经不在时，浏览器要等关闭握手超时才触发 onclose（可能要很久），
      // 这期间玩家一直卡在“连接中断”。直接丢弃这条连接（之后它的任何消息都不再处理），马上换一条新连接
      if (this.ws === ws && ws.readyState === WebSocket.OPEN) {
        this.retry = 0;
        ws.onclose = null;
        ws.onmessage = null;
        ws.onerror = null;
        try {
          ws.close();
        } catch {
          /* 已经关闭 */
        }
        this.lost(ws);
      }
    }, ms);
  }

  private scheduleReconnect() {
    if (this.retryTimer) return;
    const delay = Math.min(8000, 500 * 2 ** this.retry++);
    this.retryTimer = window.setTimeout(() => {
      this.retryTimer = null;
      if (this.wanted) this.connect();
    }, delay);
  }

  /** 完全断开：关闭连接并清理所有计时器（心跳、换连接、重连）与待发消息 */
  disconnect() {
    this.wanted = false;
    this.dropRotation();
    const ws = this.ws;
    this.ws = null;
    if (ws) {
      ws.onclose = null;
      ws.onmessage = null;
      ws.onerror = null;
      ws.onopen = null;
      ws.close();
    }
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
    if (this.rotateTimer) clearTimeout(this.rotateTimer);
    this.rotateTimer = null;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    if (this.probeTimer) clearTimeout(this.probeTimer);
    this.probeTimer = null;
    this.retry = 0;
    this.queue = [];
    this.soloWaiter?.(false);
    this.creating?.done({ ok: false, message: t('status.net.disconnected') });
    useGame.getState().set({ conn: 'idle', latency: null });
  }

  /**
   * 同一个会话在另一个标签页 / 页面上连接了，服务器把座位交给了那边：
   * 这里停止自动重连（否则两边会互相挤掉、无限重连），清除本标签页的会话，下次连接时成为一名新玩家。
   */
  private replaced(message: string) {
    tabStorage()?.removeItem(SESSION_KEY);
    rememberRoom(null);
    this.leavingRoom = false;
    this.disconnectAfterLeave = false;
    this.disconnect();
    const g = useGame.getState();
    if (g.mode === 'online' || g.room) {
      g.set({ mode: null, view: null, bj: null, bac: null, slot: null, room: null, chat: [], pendingAction: null });
      if (g.screen === 'room' || g.screen === 'game') g.setScreen('online');
    }
    // 不是错误：本页面只是让位给另一个页面（提醒，琥珀色）
    g.toast(noticeText('replaced', message), 'warning');
  }

  /** 登录 / 退出后重新连接，让服务器用新的身份识别这条连接 */
  reconnect() {
    const ws = this.ws;
    if (!ws) return;
    // 正在建立的新连接属于旧身份：一起放弃
    this.dropRotation();
    this.ws = null;
    // 身份变了（登录 / 退出）：旧身份的座位不能再用。先在旧连接上离开房间，让服务器立即释放座位，
    // 而不是让其他玩家看到一个“断线”的座位直到超时清理
    const g = useGame.getState();
    if (ws.readyState === WebSocket.OPEN && (g.room || g.mode === 'online')) {
      try {
        ws.send(JSON.stringify({ t: 'leaveRoom' } satisfies ClientMessage));
      } catch {
        /* 连接已经断开：交给服务器的断线清理 */
      }
      rememberRoom(null);
      g.set({ room: null, view: null, bj: null, bac: null, slot: null, mode: null, chat: [], pendingAction: null });
      if (g.screen === 'room' || g.screen === 'game') g.setScreen(g.room?.solo ? 'quick' : 'online');
    }
    // 旧连接上还在路上的消息属于旧身份，不能再处理
    ws.onclose = null;
    ws.onmessage = null;
    ws.onerror = null;
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
    if (this.rotateTimer) clearTimeout(this.rotateTimer);
    this.rotateTimer = null;
    ws.close();
    tabStorage()?.removeItem(SESSION_KEY);
    this.connect();
  }

  get connected() {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  private raw(m: ClientMessage) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
    else this.queue.push(m);
  }

  send(m: ClientMessage) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      this.connect();
      this.queue.push(m);
      return;
    }
    this.raw(m);
  }

  private handle(msg: ServerMessage) {
    const g = useGame.getState();
    if (this.leavingRoom) {
      if (msg.t === 'room') {
        if (msg.room) return; // 离开前就发出的旧房间更新
        this.leavingRoom = false;
        rememberRoom(null);
        if (this.disconnectAfterLeave) {
          this.disconnectAfterLeave = false;
          this.disconnect();
        }
        return;
      }
      // 所有牌桌 / 机器的状态都要忽略（以前漏了百家乐：离开在线百家乐房间后，路上的旧状态会把玩家从首页拉回一张卡住的牌桌）
      if (msg.t === 'state' || msg.t === 'bjState' || msg.t === 'bacState' || msg.t === 'slotState' || msg.t === 'chat' || msg.t === 'chatHistory') return;
    }
    switch (msg.t) {
      case 'welcome': {
        // 服务器已经更新到新版本，而这个页面还是旧代码：提示刷新（只提示一次，不自动刷新）
        if (typeof msg.protocol === 'number' && msg.protocol !== PROTOCOL_VERSION && !this.versionWarned) {
          this.versionWarned = true;
          g.toast(t('status.net.updated'), 'warning');
        }
        tabStorage()?.setItem(SESSION_KEY, msg.sessionId);
        if (msg.rotateInMs) this.scheduleRotate(msg.rotateInMs);
        g.set({ conn: 'connected', playerId: msg.playerId, pendingAction: null, serverRestarting: false });
        // 服务器重启后旧会话不存在：房间已经消失，友好地告诉玩家（房间只在服务器运行期间存在）
        const lastRoom = tabStorage()?.getItem(LAST_ROOM_KEY);
        if (msg.resumed === false && lastRoom) {
          rememberRoom(null);
          // 房间随服务器重启结束（与 ROOM_CLOSED 一样是通知，不是错误）
          g.toast(t('status.net.roomExpired', { code: lastRoom }), 'info');
          if (g.mode === 'online') {
            g.set({ mode: null, view: null, bj: null, bac: null, slot: null, room: null, chat: [] });
            if (g.screen === 'room' || g.screen === 'game') g.setScreen('online');
          }
          // 刷新后在首页等待回到房间，房间已经不存在：首页不保持多人连接
          if (useGame.getState().screen === 'home') queueMicrotask(() => this.releaseIfIdle());
        }
        break;
      }
      case 'ack': {
        const p = g.pendingAction;
        if (p && p.id === msg.actionId) g.set({ pendingAction: null });
        if (!msg.ok && !msg.duplicate && (msg.message || msg.code)) {
          // 先用可选的 code / params，没有时按中文原文；显示方式（错误 / 警告 / 通知）按代码决定
          const n = describeServerMessage(msg, getLanguage(), 'action');
          g.toast(n.text, toastKind(n.severity));
        }
        break;
      }
      case 'notice':
        if (msg.kind === 'replaced') {
          this.replaced(msg.message);
          break;
        }
        g.set({ serverRestarting: true });
        // 服务器重启是需要玩家注意的提醒（琥珀色），不是玩家操作出错
        g.toast(noticeText('shutdown', msg.message), 'warning');
        break;
      case 'room': {
        const prev = g.room;
        const hadLast = g.lastRoom;
        g.setRoom(msg.room);
        rememberRoom(msg.room ? msg.room.code : null);
        if (!msg.room) {
          if (g.mode === 'online') {
            g.set({ mode: null, view: null, bj: null, bac: null, slot: null });
            if (g.screen === 'room' || g.screen === 'game') g.setScreen(prev?.solo ? 'quick' : 'online');
          }
          // 在首页等待回到原来的房间，但已经不在房间里了（例如断线期间被移出）：首页不保持多人连接
          if (hadLast && !prev && useGame.getState().screen === 'home') queueMicrotask(() => this.releaseIfIdle());
          return;
        }
        g.set({ mode: 'online' });
        this.soloWaiter?.(true);
        if (!msg.room.solo) this.creating?.done({ ok: true, code: msg.room.code });
        if (msg.room.solo) {
          if (g.screen !== 'game') g.setScreen('game');
          break;
        }
        if (msg.room.status === 'lobby') {
          if (g.screen === 'game' || g.screen === 'online' || !prev || prev.code !== msg.room.code || g.screen === 'home') {
            g.set({ view: null, bj: null, bac: null, slot: null });
            g.setScreen('room');
          }
        } else if (g.screen !== 'game') {
          g.setScreen('game');
        }
        break;
      }
      case 'state': {
        let view = msg.view;
        if (view.eventsDelta) {
          // 只收到了新增事件：追加到本手牌已有的事件后面
          const prev = g.view;
          const prevLast = prev?.events.length ? prev.events[prev.events.length - 1].seq : 0;
          const firstNew = view.events[0]?.seq;
          if (!prev || prev.handNumber !== view.handNumber || (firstNew !== undefined && firstNew > prevLast + 1)) {
            this.send({ t: 'resync' });
            if (!prev) break;
          }
          const base = prev && prev.handNumber === view.handNumber ? prev.events : [];
          const prevProfiles = new Map(prev?.players.map((p) => [p.id, p.profile]) ?? []);
          // 增量更新省略了没变化的外观；如果本地也没有这名玩家的外观，就请求完整状态，不能显示一只“没有外观”的动物
          if (view.players.some((p) => !p.profile && !prevProfiles.get(p.id))) {
            this.send({ t: 'resync' });
            break;
          }
          view = {
            ...view,
            events: [...base, ...view.events.filter((e) => e.seq > prevLast)],
            players: view.players.map((p) => (p.profile ? p : { ...p, profile: prevProfiles.get(p.id)! })),
            eventsDelta: undefined,
          };
        }
        g.setView(view);
        // 轮到别人了：之前的动作一定已经处理完
        if (g.pendingAction && view.currentPlayerId !== view.viewerId) g.set({ pendingAction: null });
        if (g.screen !== 'game') g.setScreen('game');
        break;
      }
      case 'bjState': {
        let view = msg.view;
        const prev = g.bj;
        if (view.eventsDelta) {
          // 与德州扑克相同：只收到新增事件与变化的外观，接在本局已有的后面；接不上就请求完整状态
          const same = prev && prev.round === view.round ? prev : null;
          const prevLast = same?.events.length ? same.events[same.events.length - 1].seq : 0;
          const firstNew = view.events[0]?.seq;
          const profiles = new Map(prev?.players.map((p) => [p.id, p.profile]) ?? []);
          if (!same || (firstNew !== undefined && firstNew > prevLast + 1) || view.players.some((p) => !p.profile && !profiles.get(p.id))) {
            this.send({ t: 'resync' });
            break;
          }
          view = {
            ...view,
            events: [...same.events, ...view.events.filter((e) => e.seq > prevLast)],
            players: view.players.map((p) => (p.profile ? p : { ...p, profile: profiles.get(p.id)! })),
            eventsDelta: undefined,
          };
        }
        g.setBj(view);
        // 状态已经变化：之前的动作一定处理完了
        if (g.pendingAction && prev && (prev.token !== view.token || prev.phase !== view.phase)) g.set({ pendingAction: null });
        if (g.screen !== 'game') g.setScreen('game');
        break;
      }
      case 'bacState': {
        let view = msg.view;
        const prev = g.bac;
        if (view.eventsDelta) {
          // 只收到新增事件与变化的外观：接在本局已有的后面（按序号去重）；接不上就请求完整状态
          const same = prev && prev.round === view.round ? prev : null;
          const prevLast = same?.events.length ? same.events[same.events.length - 1].seq : 0;
          const firstNew = view.events[0]?.seq;
          const profiles = new Map(prev?.players.map((p) => [p.id, p.profile]) ?? []);
          if (!same || (firstNew !== undefined && firstNew > prevLast + 1) || view.players.some((p) => !p.profile && !profiles.get(p.id))) {
            this.send({ t: 'resync' });
            break;
          }
          view = {
            ...view,
            events: [...same.events, ...view.events.filter((e) => e.seq > prevLast)],
            players: view.players.map((p) => (p.profile ? p : { ...p, profile: profiles.get(p.id)! })),
            eventsDelta: undefined,
          };
        }
        g.setBac(view);
        if (g.pendingAction && prev && (prev.round !== view.round || prev.phase !== view.phase)) g.set({ pendingAction: null });
        if (g.screen !== 'game') g.setScreen('game');
        break;
      }
      case 'slotState': {
        const prev = g.slot;
        g.setSlot(msg.view);
        if (g.pendingAction && prev && (prev.round !== msg.view.round || prev.phase !== msg.view.phase || prev.balance !== msg.view.balance)) g.set({ pendingAction: null });
        if (g.screen !== 'game') g.setScreen('game');
        break;
      }
      case 'chat':
        g.addChat(msg.message);
        break;
      case 'chatHistory':
        g.setChat(msg.messages);
        break;
      case 'error': {
        // 先用可选的 code / params，没有时按中文原文；认不出时英文界面显示通用说明。显示方式按代码决定（例如房间按时关闭是通知，不是红色错误）
        const n = describeServerMessage(msg);
        g.toast(n.text, toastKind(n.severity));
        this.creating?.done({ ok: false, message: n.text });
        break;
      }
      case 'pong': {
        const rtt = Math.max(0, Date.now() - msg.time);
        g.set({ latency: rtt });
        if (typeof msg.serverTime === 'number') this.serverOffset = msg.serverTime + rtt / 2 - Date.now();
        if (this.probeTimer) clearTimeout(this.probeTimer);
        this.probeTimer = null;
        break;
      }
      case 'account':
        onServerAccount(msg.state);
        break;
      case 'progress':
        onServerProgress(msg.event, msg.state);
        break;
    }
  }

  private soloWaiter: ((ok: boolean) => void) | null = null;
  private soloStarting: Promise<boolean> | null = null;

  /**
   * 与 AI 对战（在服务器上运行，由服务器结算奖励）。服务器无法连接时返回 false。
   * 正在开始时再次调用（连续点击）：返回同一个结果，不会发出第二次请求。
   * 以前第二次调用会覆盖等待者，第一次调用 5 秒后超时返回 false，把已经开始的服务器对局切换成离线对局。
   */
  startSolo(settings: SoloSettings, timeoutMs = 5000): Promise<boolean> {
    if (this.soloStarting) return this.soloStarting;
    const p = new Promise<boolean>((resolve) => {
      const waiter = (ok: boolean) => {
        clearTimeout(timer);
        if (this.soloWaiter === waiter) this.soloWaiter = null;
        this.soloStarting = null;
        resolve(ok);
      };
      const timer = window.setTimeout(() => {
        // 超时后玩家会改打离线对局：撤回请求，否则之后连上服务器时会被突然拉进另一张牌桌
        const before = this.queue.length;
        this.queue = this.queue.filter((m) => m.t !== 'startSolo');
        if (this.queue.length === before) this.leaveRoom(); // 已经发出去了：让服务器关掉那一局，忽略迟到的消息
        waiter(false);
      }, timeoutMs);
      this.soloWaiter = waiter;
      const g = useGame.getState();
      g.set({ chat: [], view: null, bj: null, bac: null, slot: null });
      this.newIntent();
      this.send({ t: 'startSolo', settings });
    });
    this.soloStarting = p;
    return p;
  }
  restartSolo() {
    this.send({ t: 'restartSolo' });
  }
  pause(paused: boolean) {
    if (this.ws?.readyState === WebSocket.OPEN) this.raw({ t: 'pause', paused });
  }

  // ───────────── 便捷方法 ─────────────
  createRoom(settings: RoomSettings) {
    this.newIntent();
    this.send({ t: 'createRoom', settings });
  }

  private creating: { id: string; promise: Promise<CreateRoomResult>; done: (r: CreateRoomResult) => void } | null = null;

  /** 是否有一个“创建房间”请求正在等待服务器回应 */
  get creatingRoom(): boolean {
    return !!this.creating;
  }

  /**
   * 创建房间并等待结果（电脑版首页的“创建房间”入口使用）。
   * - 正在创建时再次调用（连续点击）：返回同一个结果，不会发出第二次请求；
   * - 请求带 requestId：服务器收到重复的请求（例如断线后重发）也只创建一个房间；
   * - 房间信息到达后，现有的房间流程会自动进入房间大厅；
   * - timeoutMs 内没有结果（服务器无法连接）：撤回还没发出的请求并返回失败（免费服务器唤醒通常不到 1 分钟）。
   */
  requestCreateRoom(settings: RoomSettings, timeoutMs = 60_000): Promise<CreateRoomResult> {
    if (this.creating) return this.creating.promise;
    const id = 'c' + newActionId();
    let done!: (r: CreateRoomResult) => void;
    const promise = new Promise<CreateRoomResult>((resolve) => {
      const timer = window.setTimeout(() => {
        // 还没发出去的请求（一直没连上服务器）撤回：之后连上也不会再创建
        this.queue = this.queue.filter((m) => !(m.t === 'createRoom' && m.requestId === id));
        done({ ok: false, message: t('status.net.unreachable') });
      }, timeoutMs);
      done = (r) => {
        clearTimeout(timer);
        if (this.creating?.id !== id) return;
        this.creating = null;
        resolve(r);
      };
    });
    this.creating = { id, promise, done };
    this.updateProfile();
    this.newIntent();
    this.send({ t: 'createRoom', settings, requestId: id });
    return promise;
  }
  joinRoom(code: string) {
    this.newIntent();
    this.send({ t: 'joinRoom', code });
  }
  /** 离开当前房间：通知服务器，并立刻清空本地房间 / 牌局状态（之后到达的旧消息会被忽略） */
  leaveRoom(opts: { disconnect?: boolean } = {}) {
    this.send({ t: 'leaveRoom' });
    this.leavingRoom = true;
    this.intentSinceLeave = false;
    this.disconnectAfterLeave = !!opts.disconnect;
    rememberRoom(null);
    const g = useGame.getState();
    g.set({ room: null, view: null, bj: null, bac: null, slot: null, mode: null, chat: [], pendingAction: null });
  }

  /**
   * 回到首页且不在任何房间里：断开连接并停止重连（首页不需要多人服务器；
   * 例如服务器离线时从在线页返回首页，不能在后台一直重试）。正在等待离开确认时由确认流程负责断开。
   */
  releaseIfIdle() {
    const g = useGame.getState();
    if (this.leavingRoom || this.creating || g.room || g.mode === 'online') return;
    if (this.ws || this.retryTimer || this.wanted) this.disconnect();
  }

  /** 玩家开始新的房间操作：不要在离开确认后断开连接 */
  private newIntent() {
    this.intentSinceLeave = true;
    this.disconnectAfterLeave = false;
  }
  ready(ready: boolean) {
    this.send({ t: 'ready', ready });
  }
  addAI(personality: AIPersonality, difficulty: AIDifficulty) {
    this.send({ t: 'addAI', personality, difficulty });
  }
  removeMember(id: string) {
    this.send({ t: 'removeMember', id });
  }
  startGame() {
    this.send({ t: 'startGame' });
  }
  /** 发送牌局动作：带 actionId（重复点击只执行一次）和手数（过期动作会被服务器拒绝），等待服务器确认 */
  action(action: PlayerAction, hand?: number) {
    const g = useGame.getState();
    if (g.pendingAction) return;
    const id = newActionId();
    g.set({ pendingAction: { id, type: action.type, at: Date.now() } });
    this.send({ t: 'action', action, actionId: id, hand });
    // 网络异常时不让按钮永远卡在“处理中”
    window.setTimeout(() => {
      if (useGame.getState().pendingAction?.id === id) useGame.getState().set({ pendingAction: null });
    }, 6000);
  }
  /** 21 点命令：同样带 actionId、局号与行动令牌，等待服务器确认 */
  blackjack(cmd: BjCommand, ref: { round: number; token: number }) {
    const g = useGame.getState();
    if (g.pendingAction) return;
    const id = newActionId();
    g.set({ pendingAction: { id, type: cmd.type, at: Date.now() } });
    this.send({ t: 'bj', cmd, actionId: id, round: ref.round, token: ref.token });
    window.setTimeout(() => {
      if (useGame.getState().pendingAction?.id === id) useGame.getState().set({ pendingAction: null });
    }, 6000);
  }
  /** 百家乐命令：带 actionId 与局号，等待服务器确认 */
  baccarat(cmd: BacCommand, ref: { round: number }) {
    const g = useGame.getState();
    if (g.pendingAction) return;
    const id = newActionId();
    g.set({ pendingAction: { id, type: cmd.type, at: Date.now() } });
    this.send({ t: 'bac', cmd, actionId: id, round: ref.round });
    window.setTimeout(() => {
      if (useGame.getState().pendingAction?.id === id) useGame.getState().set({ pendingAction: null });
    }, 6000);
  }
  /** 老虎机命令：带 actionId 与第几转（重复点击 / 过期请求只执行一次或被拒绝），等待服务器确认 */
  slot(cmd: SlotCommand, ref: { round: number }) {
    const g = useGame.getState();
    // 快速停止不排队：转动途中的“停”不能被“正在处理”挡住
    if (g.pendingAction && cmd.type !== 'stop') return;
    const id = newActionId();
    if (cmd.type !== 'stop') g.set({ pendingAction: { id, type: cmd.type, at: Date.now() } });
    this.send({ t: 'slot', cmd, actionId: id, round: ref.round });
    window.setTimeout(() => {
      if (useGame.getState().pendingAction?.id === id) useGame.getState().set({ pendingAction: null });
    }, 6000);
  }
  setMode(gameMode: GameMode) {
    this.send({ t: 'setMode', gameMode });
  }
  chat(text: string) {
    this.send({ t: 'chat', text });
  }
  emote(emoji: string) {
    this.send({ t: 'emote', emoji });
  }
  updateProfile() {
    if (this.ws?.readyState === WebSocket.OPEN) this.raw({ t: 'updateProfile', profile: currentProfile() });
  }
  backToLobby() {
    this.send({ t: 'backToLobby' });
  }
}

export const net = new NetClient();

// 手机切到后台 / 锁屏 / 换网络时，连接可能已经悄悄断了（或者重连在等退避时间）。
// 回到前台或网络恢复时：没连上就立刻重连；看起来连着就发一次心跳确认，几秒内没有回应就换一条新连接。
// 断线不等于离开：服务器会保留座位与房间，重新连上后自动回到原来的房间与牌局。
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const wake = () => net.wake();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') net.noteHidden();
    else wake();
  });
  window.addEventListener('online', wake);
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) wake();
  });
}
// 刷新前所在的房间（本标签页）：界面据此显示“正在回到房间”
if (typeof window !== 'undefined') useGame.getState().set({ lastRoom: tabStorage()?.getItem(LAST_ROOM_KEY) ?? null });
onIdentityChanged(() => net.reconnect());
