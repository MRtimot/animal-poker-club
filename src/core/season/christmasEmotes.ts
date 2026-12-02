// 圣诞表情登记表：每个表情有自己的圣诞动作、声音、台词场合、时长、冷却、稀有度与解锁条件。
// 解锁走圣诞收藏（collection.ts 里同一个 id 的物品）；表情本身走原有的聊天 / 表情通道（服务器只转发登记过的表情），
// 每个客户端收到后在本机播放动作与声音。纯装扮：不影响任何牌局。
import type { XmasAnimName } from '../../animation/season/christmasAnimals';
import type { Rarity } from './collection';

export type XmasEmoteCategory = 'GREETING' | 'CELEBRATION' | 'REACTION' | 'WINTER';

export interface ChristmasEmote {
  id: string;
  emoji: string;
  name: string;
  category: XmasEmoteCategory;
  /** 播放的动作（现有动画系统里的动画名） */
  animation: XmasAnimName | 'clap';
  /** 声音：圣诞铃的种类，或原有的音效 */
  audio: { bell?: 'soft' | 'bright' | 'magical'; sfx?: 'xmasChime' | 'xmasBell' };
  /** 台词场合（同一套台词系统；表情本身不说话，这里只给以后的台词联动用） */
  voiceContext: 'greet' | 'win' | 'react_taunt' | 'none';
  /** 动作时长（秒） */
  duration: number;
  /** 自己再次发送前的冷却（毫秒） */
  cooldownMs: number;
  rarity: Rarity;
  /** 圣诞收藏里解锁它的物品 id */
  unlockItem: string;
}

export const CHRISTMAS_EMOTE_LIST: ChristmasEmote[] = [
  { id: 'happy-christmas', emoji: '🎄', name: '圣诞快乐', category: 'CELEBRATION', animation: 'xmasCheer', audio: { sfx: 'xmasChime' }, voiceContext: 'greet', duration: 2.2, cooldownMs: 3000, rarity: 'COMMON', unlockItem: 'xmas-emote-tree' },
  { id: 'gift-reaction', emoji: '🎁', name: '拆礼物', category: 'REACTION', animation: 'giftReact', audio: { bell: 'magical' }, voiceContext: 'win', duration: 2.4, cooldownMs: 3000, rarity: 'COMMON', unlockItem: 'xmas-emote-gift' },
  { id: 'snow-excitement', emoji: '⛄', name: '下雪啦', category: 'WINTER', animation: 'snowExcite', audio: { bell: 'soft' }, voiceContext: 'none', duration: 2.2, cooldownMs: 3000, rarity: 'UNCOMMON', unlockItem: 'xmas-emote-snow' },
  { id: 'bell-ring', emoji: '🔔', name: '摇铃', category: 'CELEBRATION', animation: 'clap', audio: { bell: 'bright' }, voiceContext: 'none', duration: 2, cooldownMs: 3000, rarity: 'UNCOMMON', unlockItem: 'xmas-emote-bell' },
  { id: 'christmas-wave', emoji: '🧤', name: '圣诞挥手', category: 'GREETING', animation: 'xmasWave', audio: { bell: 'soft' }, voiceContext: 'greet', duration: 1.9, cooldownMs: 2500, rarity: 'COMMON', unlockItem: 'xmas-emote-wave' },
  { id: 'winter-shiver', emoji: '🥶', name: '好冷', category: 'WINTER', animation: 'winterShiver', audio: {}, voiceContext: 'none', duration: 2, cooldownMs: 3000, rarity: 'COMMON', unlockItem: 'xmas-emote-shiver' },
  { id: 'santa-greeting', emoji: '🎅', name: '吼吼吼', category: 'GREETING', animation: 'santaGreet', audio: { sfx: 'xmasBell' }, voiceContext: 'greet', duration: 2.4, cooldownMs: 4000, rarity: 'UNCOMMON', unlockItem: 'xmas-emote-santa' },
  { id: 'christmas-laugh', emoji: '🤶', name: '圣诞大笑', category: 'REACTION', animation: 'xmasLaugh', audio: {}, voiceContext: 'react_taunt', duration: 2.2, cooldownMs: 3000, rarity: 'UNCOMMON', unlockItem: 'xmas-emote-laugh' },
  { id: 'cute-cheer', emoji: '🍪', name: '可爱欢呼', category: 'CELEBRATION', animation: 'cuteCheer', audio: { bell: 'soft' }, voiceContext: 'win', duration: 2, cooldownMs: 3000, rarity: 'UNCOMMON', unlockItem: 'xmas-emote-cute' },
  { id: 'christmas-dance', emoji: '🎶', name: '圣诞舞', category: 'CELEBRATION', animation: 'xmasDance', audio: { bell: 'bright' }, voiceContext: 'win', duration: 3.2, cooldownMs: 5000, rarity: 'RARE', unlockItem: 'xmas-emote-dance' },
  { id: 'royal-toast', emoji: '🥂', name: '皇家举杯', category: 'CELEBRATION', animation: 'royalToast', audio: { sfx: 'xmasChime' }, voiceContext: 'win', duration: 2.6, cooldownMs: 5000, rarity: 'EPIC', unlockItem: 'xmas-emote-toast' },
];

export const XMAS_EMOTE_BY_EMOJI = new Map(CHRISTMAS_EMOTE_LIST.map((e) => [e.emoji, e]));
export const XMAS_EMOTE_BY_ID = new Map(CHRISTMAS_EMOTE_LIST.map((e) => [e.id, e]));
/** 表情 → 动作（给现有的 EMOTE_ANIM 用） */
export const XMAS_EMOTE_ANIM: Record<string, XmasAnimName | 'clap'> = Object.fromEntries(CHRISTMAS_EMOTE_LIST.map((e) => [e.emoji, e.animation]));
