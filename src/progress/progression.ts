// 等级、经验值与成就（纯本地，不涉及任何真实货币）
import { HandCategory } from '../core/poker/handEvaluator';
import { SPECIES, Species } from '../core/player/profile';
import { EMPTY_BLACKJACK, normalizeBlackjack, type BlackjackStats } from './blackjackStats';
import { EMPTY_BACCARAT, normalizeBaccarat, type BaccaratStats } from './baccaratStats';
import { EMPTY_SLOT, MASTER_SPINS, machineMaster, machinesPlayed, machinesWon, normalizeSlot, type SlotStats } from './slotStats';

export const XP_RULES = {
  handPlayed: 30,
  handWon: 100,
  streakBonusPer: 20,
  streakBonusMax: 100,
  gameWon: 300,
};

/** 到达等级 L 需要的累计经验：100·L·(L-1) */
export function xpForLevel(level: number): number {
  return 100 * level * (level - 1);
}

/** 最高等级 */
export const MAX_LEVEL = 100;

export function levelFromXp(xp: number): number {
  let l = 1;
  while (l < MAX_LEVEL && xp >= xpForLevel(l + 1)) l++;
  return l;
}

export function levelProgress(xp: number) {
  const level = levelFromXp(xp);
  const cur = xpForLevel(level);
  if (level >= MAX_LEVEL) return { level, into: xp - cur, need: xp - cur || 1, ratio: 1 };
  const next = xpForLevel(level + 1);
  return { level, into: xp - cur, need: next - cur, ratio: (xp - cur) / (next - cur) };
}

export interface Stats {
  handsPlayed: number;
  handsWon: number;
  gamesPlayed: number;
  gamesWon: number;
  biggestPot: number;
  bestHand: number; // HandCategory，-1 = 无
  currentStreak: number;
  bestStreak: number;
  allInWins: number;
  uncontestedWins: number;
  onlineHands: number;
  folds: number;
  allIns: number;
  /** 单手最大盈利（赢得 − 投入） */
  biggestProfit: number;
  totalBet: number;
  totalWinnings: number;
  speciesWins: Partial<Record<Species, number>>;
  /** 21 点 */
  blackjack: BlackjackStats;
  /** 百家乐 */
  baccarat: BaccaratStats;
  /** 老虎机 */
  slot: SlotStats;
}

export const EMPTY_STATS: Stats = {
  handsPlayed: 0,
  handsWon: 0,
  gamesPlayed: 0,
  gamesWon: 0,
  biggestPot: 0,
  bestHand: -1,
  currentStreak: 0,
  bestStreak: 0,
  allInWins: 0,
  uncontestedWins: 0,
  onlineHands: 0,
  folds: 0,
  allIns: 0,
  biggestProfit: 0,
  totalBet: 0,
  totalWinnings: 0,
  speciesWins: {},
  blackjack: EMPTY_BLACKJACK,
  baccarat: EMPTY_BACCARAT,
  slot: EMPTY_SLOT,
};

/** 旧存档缺少的统计字段补 0（数据版本升级时不丢失存档） */
export function normalizeStats(s: any): Stats {
  const out: any = { ...EMPTY_STATS, speciesWins: {}, blackjack: normalizeBlackjack(s?.blackjack), baccarat: normalizeBaccarat(s?.baccarat), slot: normalizeSlot(s?.slot) };
  if (s && typeof s === 'object') {
    for (const k of Object.keys(EMPTY_STATS) as (keyof Stats)[]) {
      if (k === 'speciesWins' || k === 'blackjack' || k === 'baccarat' || k === 'slot') continue;
      const v = Number(s[k]);
      if (Number.isFinite(v)) out[k] = Math.floor(v);
    }
    if (s.speciesWins && typeof s.speciesWins === 'object') {
      for (const sp of SPECIES) {
        const v = Number(s.speciesWins[sp.id]);
        if (Number.isFinite(v) && v > 0) out.speciesWins[sp.id] = Math.floor(v);
      }
    }
  }
  return out;
}

/** 四种玩法的局数（德州按手、21 点与百家乐按局、老虎机按转）与合计；只是显示用的汇总，不改变任何统计 */
export function playTotals(s: Stats) {
  const texas = { played: s.handsPlayed, won: s.handsWon };
  const blackjack = { played: s.blackjack.rounds, won: s.blackjack.wins };
  const baccarat = { played: s.baccarat.rounds, won: s.baccarat.wins };
  const slot = { played: s.slot.spins, won: s.slot.wins };
  return {
    texas,
    blackjack,
    baccarat,
    slot,
    played: texas.played + blackjack.played + baccarat.played + slot.played,
    won: texas.won + blackjack.won + baccarat.won + slot.won,
  };
}

export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  icon: string;
  check: (s: Stats) => boolean;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_hand', name: '第一局', desc: '完成你的第一手牌', icon: '🃏', check: (s) => s.handsPlayed >= 1 },
  { id: 'first_win', name: '第一场胜利', desc: '赢下你的第一手牌', icon: '🏆', check: (s) => s.handsWon >= 1 },
  { id: 'streak5', name: '连胜 5 局', desc: '连续赢下 5 手牌（解锁：狼）', icon: '🔥', check: (s) => s.bestStreak >= 5 },
  { id: 'quads', name: '四条', desc: '用四条赢下一手牌', icon: '🎲', check: (s) => s.bestHand >= HandCategory.FourOfAKind },
  { id: 'royal', name: '皇家同花顺', desc: '用皇家同花顺赢下一手牌', icon: '👑', check: (s) => s.bestHand >= HandCategory.RoyalFlush },
  { id: 'full_house', name: '葫芦玩家', desc: '用葫芦或更大的牌型赢牌', icon: '🏠', check: (s) => s.bestHand >= HandCategory.FullHouse },
  { id: 'first_allin', name: '全押', desc: '第一次全押', icon: '🎯', check: (s) => s.allIns >= 1 },
  { id: 'allin_win', name: '全押获胜', desc: '全押后赢下底池（解锁：青蛙）', icon: '💥', check: (s) => s.allInWins >= 1 },
  { id: 'hands100', name: '100 局完成', desc: '累计完成 100 手牌', icon: '💯', check: (s) => s.handsPlayed >= 100 },
  { id: 'fox_master', name: '狐狸大师', desc: '使用狐狸赢下 30 手牌', icon: '🦊', check: (s) => (s.speciesWins.fox ?? 0) >= 30 },
  { id: 'champion', name: '扑克之王', desc: '赢得一整场比赛的冠军', icon: '🥇', check: (s) => s.gamesWon >= 1 },
  { id: 'bluffer', name: '诈唬大师', desc: '让所有对手弃牌赢下 10 次底池', icon: '🎭', check: (s) => s.uncontestedWins >= 10 },
  { id: 'big_pot', name: '大赢家', desc: '单手赢得 5,000 以上筹码', icon: '💰', check: (s) => s.biggestPot >= 5000 },
  { id: 'online', name: '在线初体验', desc: '完成一手在线对局', icon: '🌏', check: (s) => s.onlineHands >= 1 },
  { id: 'bj_first', name: '黑杰克', desc: '21 点：第一次拿到黑杰克', icon: '♠️', check: (s) => s.blackjack.blackjacks >= 1 },
  { id: 'bj_ten', name: '黑杰克行家', desc: '21 点：累计拿到 10 次黑杰克', icon: '💫', check: (s) => s.blackjack.blackjacks >= 10 },
  { id: 'bj_win10', name: '庄家克星', desc: '21 点：赢下 10 局', icon: '🎩', check: (s) => s.blackjack.wins >= 10 },
  { id: 'bj_double', name: '加倍成功', desc: '21 点：加倍之后赢下这一手', icon: '⏫', check: (s) => s.blackjack.doubleWins >= 1 },
  { id: 'bj_exact', name: '刚好 21', desc: '21 点：用三张以上的 21 点赢下一手', icon: '🎯', check: (s) => s.blackjack.wins21 >= 1 },
  { id: 'bj_comeback', name: '绝地反击', desc: '21 点：连输 3 局之后赢回一局', icon: '🌅', check: (s) => s.blackjack.comebacks >= 1 },
  { id: 'bac_first', name: '初入百家乐', desc: '百家乐：完成第一局', icon: '♦️', check: (s) => s.baccarat.rounds >= 1 },
  { id: 'bac_player', name: '站在闲家', desc: '百家乐：押闲赢一次', icon: '🟦', check: (s) => s.baccarat.playerBetWins >= 1 },
  { id: 'bac_banker', name: '跟着庄家', desc: '百家乐：押庄赢一次', icon: '🟥', check: (s) => s.baccarat.bankerBetWins >= 1 },
  { id: 'bac_tie', name: '难得一和', desc: '百家乐：押和命中一次', icon: '🟩', check: (s) => s.baccarat.tieBetWins >= 1 },
  { id: 'bac_10', name: '百家乐常客', desc: '百家乐：完成 10 局', icon: '🃏', check: (s) => s.baccarat.rounds >= 10 },
  { id: 'bac_100', name: '百家乐老手', desc: '百家乐：完成 100 局', icon: '🎴', check: (s) => s.baccarat.rounds >= 100 },
  { id: 'bac_1000', name: '百家乐大师', desc: '百家乐：完成 1000 局', icon: '👑', check: (s) => s.baccarat.rounds >= 1000 },
  { id: 'bac_bigwin', name: '一局大赢', desc: '百家乐：一局净赢 1,000 以上', icon: '💰', check: (s) => s.baccarat.largestWin >= 1000 },
  { id: 'bac_streak5', name: '五连胜', desc: '百家乐：连续 5 局净赢', icon: '🔥', check: (s) => s.baccarat.bestWinStreak >= 5 },
  { id: 'slot_first', name: '第一转', desc: '老虎机：转动第一次', icon: '🎰', check: (s) => s.slot.spins >= 1 },
  { id: 'slot_100', name: '转轮常客', desc: '老虎机：累计转动 100 次', icon: '🎡', check: (s) => s.slot.spins >= 100 },
  { id: 'slot_1000', name: '转轮老手', desc: '老虎机：累计转动 1000 次', icon: '🌀', check: (s) => s.slot.spins >= 1000 },
  { id: 'slot_big', name: '第一次大奖', desc: '老虎机：一转赢得总注 10 倍以上（BIG WIN）', icon: '💥', check: (s) => s.slot.bigWins >= 1 },
  { id: 'slot_mega', name: '第一次巨奖', desc: '老虎机：一转赢得总注 25 倍以上（MEGA WIN）', icon: '🌟', check: (s) => s.slot.megaWins >= 1 },
  { id: 'slot_all5', name: '五台都玩过', desc: '老虎机：五台机器都转过', icon: '🗝️', check: (s) => machinesPlayed(s.slot) >= 5 },
  { id: 'slot_winall', name: '台台有奖', desc: '老虎机：在每一台机器上都中过奖', icon: '🏅', check: (s) => machinesWon(s.slot) >= 5 },
  { id: 'slot_master', name: '机器大师', desc: `老虎机：每台机器都转满 ${MASTER_SPINS} 次`, icon: '👑', check: (s) => machineMaster(s.slot) },
];

export function isSpeciesUnlocked(id: Species, level: number, achievements: Record<string, number>): boolean {
  const info = SPECIES.find((s) => s.id === id)!;
  if (info.unlock.level && level < info.unlock.level) return false;
  if (info.unlock.achievement && !achievements[info.unlock.achievement]) return false;
  return true;
}

export function unlockText(id: Species): string {
  const info = SPECIES.find((s) => s.id === id)!;
  if (info.unlock.level) return `达到 ${info.unlock.level} 级解锁`;
  if (info.unlock.achievement) {
    const a = ACHIEVEMENTS.find((x) => x.id === info.unlock.achievement);
    return `完成成就「${a?.name ?? ''}」解锁`;
  }
  return '默认解锁';
}

export interface RecentGame {
  time: number;
  mode: 'local' | 'online';
  place: number;
  players: number;
  hands: number;
  chips: number;
}
