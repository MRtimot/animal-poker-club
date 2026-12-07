// 首页操作（Context）：所有按钮都连接到现有的真实页面，不做假功能
import { createContext, useContext } from 'react';
import type { HomeSectionId } from './homeTimeline';
import type { GameMode } from '../../core/gameMode';

/** 首页上的所有操作（全部连接到现有的真实页面，不做假功能） */
export interface HomeActions {
  /** 开始游戏；老玩家回到上次的玩法 */
  play: () => void;
  /** 老玩家上次玩的玩法（首页主按钮显示“继续 · 21 点”）；新玩家为 null */
  resume: GameMode | null;
  createRoom: () => void;
  joinRoom: () => void;
  aiMode: () => void;
  /** 21 点：直接打开扑克大厅的 21 点 */
  blackjack: () => void;
  /** 百家乐：直接打开扑克大厅的百家乐 */
  baccarat: () => void;
  /** 老虎机：打开老虎机大厅（五台机器） */
  slots: () => void;
  creator: () => void;
  collection: () => void;
  settings: () => void;
  rules: () => void;
  scrollTo: (id: HomeSectionId | 'top') => void;
}

export const HomeActionsContext = createContext<HomeActions | null>(null);
export function useHomeActions(): HomeActions {
  const a = useContext(HomeActionsContext);
  if (!a) throw new Error('HomeActionsContext 未提供');
  return a;
}

