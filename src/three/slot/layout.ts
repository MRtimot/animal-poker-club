// 老虎机场景的布局：机器在房间中央（正面朝 +z），自己坐在机器左前方的高脚凳上，机器的动物站在右前方。
// 座位布局（SeatLayout）与牌桌游戏同一种格式：失败演出的镜头、转头、冷光、处决特效都直接复用。
// 两只动物都“面向中心”（与牌桌游戏的约定一致），镜头取景因此不需要为老虎机另写一套。
import type { MachineConfig, SlotMachineId } from '../../core/slot/types';
import { SLOT_HOST_ID } from '../../core/slot/types';
import type { SeatLayout, V3 } from '../layout';

/** 机器正面（面板）所在的 z（机器自己的坐标；机身、转轮、粒子都按机器自己的坐标摆放） */
export const FRONT_Z = 0.52;
/**
 * 机器在房间里的位置：放在中心点后面。中心点（世界原点）在机器前方，两只动物都“面向中心”
 * （与牌桌游戏的约定一致，失败演出的镜头按这个约定取景）：自己看着机器，机器的动物侧身看向自己与镜头。
 */
export const MACHINE_Z = -1.7;
/** 机器正面在世界坐标里的 z */
export const FRONT_WORLD_Z = MACHINE_Z + FRONT_Z;
export const MACHINE_DEPTH = 1.1;
/** 转轮窗口中心的高度 */
export const WINDOW_Y = 2.36;

export interface MachineFrame {
  bodyW: number;
  bodyH: number;
  cellW: number;
  cellH: number;
  gap: number;
  windowW: number;
  windowH: number;
}

export function machineFrame(m: MachineConfig): MachineFrame {
  const three = m.reels === 3;
  const cellH = three ? 0.6 : 0.5;
  const cellW = three ? 0.62 : 0.5;
  const gap = three ? 0.06 : 0.03;
  const windowW = m.reels * cellW + (m.reels - 1) * gap;
  const windowH = m.rows * cellH;
  return { bodyW: windowW + (three ? 0.9 : 0.62), bodyH: 3.35, cellW, cellH, gap, windowW, windowH };
}

const PLAYER_SEAT: V3 = [-1.25, 0.62, 2.45];
const HOST_STAND: V3 = [2.4, 0.08, -1.35];
export const HOST_SCALE = 1.1;
/** 站着的动物头部中心离脚底的高度（与 21 点庄家相同：未放大时约 1.80） */
const STAND_FACE_Y = 1.8;

/** 面向中心的角度（与 seatLayoutAt 的约定一致：0 = 正前方的自己） */
const angleOf = (p: V3) => Math.atan2(p[0], p[2]);

export function slotLayout(playerId: string): Map<string, SeatLayout> {
  const a = angleOf(PLAYER_SEAT);
  const hx = HOST_STAND;
  const ha = angleOf(hx);
  const toward = (p: V3, d: number, y: number): V3 => {
    const len = Math.hypot(p[0], p[2]) || 1;
    return [p[0] - (p[0] / len) * d, y, p[2] - (p[2] / len) * d];
  };
  // 自己面前（失败演出的“桌面特写”）：机器的操作台
  const deck: V3 = [-0.5, 1.32, FRONT_WORLD_Z + 0.32];
  const player: SeatLayout = {
    id: playerId,
    angle: a,
    seat: PLAYER_SEAT,
    cards: deck,
    bet: deck,
    stack: deck,
    head: [PLAYER_SEAT[0], PLAYER_SEAT[1] + 2.45, PLAYER_SEAT[2]],
    tag: [PLAYER_SEAT[0], PLAYER_SEAT[1] + 2.95, PLAYER_SEAT[2]],
    button: deck,
    muck: deck,
    isViewer: true,
  };
  const hostFace: V3 = [hx[0], hx[1] + STAND_FACE_Y * HOST_SCALE, hx[2]];
  const host: SeatLayout = {
    id: SLOT_HOST_ID,
    angle: ha,
    seat: hx,
    cards: toward(hx, 0.6, 1.2),
    bet: toward(hx, 0.6, 1.2),
    stack: toward(hx, 0.6, 1.2),
    head: [hx[0], hx[1] + (STAND_FACE_Y + 1.0) * HOST_SCALE, hx[2]],
    tag: [hx[0], hx[1] + 3.6 * HOST_SCALE, hx[2]],
    button: toward(hx, 0.6, 1.2),
    muck: toward(hx, 0.6, 1.2),
    isViewer: false,
    face: hostFace,
    faceScale: HOST_SCALE,
  };
  return new Map([
    [playerId, player],
    [SLOT_HOST_ID, host],
  ]);
}

/** 镜头焦点：转轮窗口的中心（世界坐标） */
export const REEL_CENTER: V3 = [0, WINDOW_Y, FRONT_WORLD_Z];

/** 大厅：五台机器沿一条弧线排开（中间那台正对镜头） */
export function hubSpot(index: number): { pos: V3; yaw: number } {
  const a = (index - 2) * 0.42;
  const r = 9;
  return { pos: [Math.sin(a) * r, 0, -Math.cos(a) * r + 9 - 2.2], yaw: -a };
}

export const HUB_ORDER: SlotMachineId[] = ['royal-lion', 'fox-fortune', 'panda-bamboo', 'tiger-rush', 'dark-moon'];
