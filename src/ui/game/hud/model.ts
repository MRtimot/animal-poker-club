// 牌局界面的展示模型：只读取引擎给出的 TableView 与事件导演的“已演出”游标，
// 计算界面要显示的内容。这里不做任何扑克判断——谁赢、底池多少、轮到谁，全部来自引擎。
import type { SeatView, TableView } from '../../../core/game/view';
import type { GameEvent, LegalActions } from '../../../core/table/types';
import { SPECIES_MAP } from '../../../core/player/profile';
import { rankLabel, SUIT_SYMBOL, type Card } from '../../../core/cards/card';
import { formatChips } from '../../../utils/format';
// 显示文字按调用当时的语言（简体中文与原来的文字逐字相同，tests/hud-model.test.ts 核对）
import { t } from '../../../i18n';
import { actionName, handNameFromText, phaseName } from '../../common/gameText';
import { seatName } from '../../../i18n/names';

export interface Shown {
  hand: number;
  seq: number;
}

/** 当前这一手已经“演出”到的事件序号（导演还没播到的事件不显示，避免数字先变、筹码后到） */
function shownUpTo(view: Pick<TableView, 'handNumber'>, shown: Shown): number {
  // 演出进度未知（刚进入牌桌、特效被重置、画面重建）：直接以服务器状态为准
  if (shown.hand < 0) return Infinity;
  if (shown.hand === view.handNumber) return shown.seq;
  // 导演还停在上一手：这一手的事件一个都还没演出
  if (shown.hand < view.handNumber) return 0;
  // 新的一局（再来一局，从第 1 手重新开始）：以服务器状态为准
  return Infinity;
}

/**
 * 界面上显示的底池：随筹码飞行动画落地后才增加；派奖动画结束后归零。
 * 动画全部演完时与引擎的 potTotal 完全一致。
 */
export function presentedPot(view: Pick<TableView, 'handNumber' | 'events' | 'potTotal'>, shown: Shown): number {
  const upTo = shownUpTo(view, shown);
  const last = view.events.length ? view.events[view.events.length - 1].seq : 0;
  if (upTo >= last) return view.potTotal;
  let pot = 0;
  for (const e of view.events) {
    if (e.seq > upTo) break;
    if (e.type === 'blind') pot += e.amount;
    else if (e.type === 'action') pot += e.added;
    else if (e.type === 'refund') pot -= e.amount;
    else if (e.type === 'win') pot = 0;
  }
  return Math.max(0, pot);
}

export function speciesEmoji(p: Pick<SeatView, 'profile'>): string {
  return SPECIES_MAP[p.profile.animal.species]?.emoji ?? '🐾';
}

export function cardText(c: Card): string {
  return `${rankLabel(c.rank)}${SUIT_SYMBOL[c.suit]}`;
}

export interface FeedEntry {
  key: string;
  icon: string;
  text: string;
  tone: 'action' | 'raise' | 'fold' | 'street' | 'win' | 'blind';
}

type FeedVerb = 'sb' | 'bb' | 'bet' | 'raiseTo' | 'call' | 'allIn' | 'fold' | 'check' | 'win' | 'winHand';

/** 牌局记录（这一手发生了什么）：只包含已经演出的事件 */
export function feedEntries(view: TableView, shown: Shown, limit = 5): FeedEntry[] {
  const upTo = shownUpTo(view, shown);
  const seat = new Map(view.players.map((p) => [p.id, p]));
  const who = (id: string) => {
    const p = seat.get(id);
    if (!p) return { icon: '🐾', name: t('table.feed.player'), self: false };
    const self = id === view.viewerId;
    return { icon: speciesEmoji(p), name: self ? t('table.feed.you') : seatName(p), self };
  };
  // 自己的动作用第二人称（英文“You call 40”，不是“You calls 40”）；中文两种写法结果相同
  const fk = <K extends FeedVerb>(w: { self: boolean }, k: K) => (w.self ? (`table.feed.self.${k}` as const) : (`table.feed.${k}` as const));
  const out: FeedEntry[] = [];
  // sub：同一个事件产生多行时（平分底池：每位赢家一行）区分每一行，否则列表的 key 会重复
  const push = (e: GameEvent, entry: Omit<FeedEntry, 'key'>, sub = '') => out.push({ key: `${view.handNumber}-${e.seq}${sub ? '-' + sub : ''}`, ...entry });
  // 这一街是否已经有人下注（翻牌前的盲注算作下注）：第一个“加注”其实是“下注”
  let streetBet = false;
  for (const e of view.events) {
    if (e.seq > upTo) break;
    if (e.type === 'blind') streetBet = true;
    else if (e.type === 'board') streetBet = false;
    switch (e.type) {
      case 'blind': {
        const w = who(e.playerId);
        push(e, { icon: w.icon, text: t(fk(w, e.kind === 'sb' ? 'sb' : 'bb'), { name: w.name, n: formatChips(e.amount) }), tone: 'blind' });
        break;
      }
      case 'action': {
        const w = who(e.playerId);
        const opening = e.action === 'raise' && !streetBet;
        if (e.action === 'raise' || e.action === 'allin') streetBet = true;
        const text =
          e.action === 'raise'
            ? opening
              ? t(fk(w, 'bet'), { name: w.name, n: formatChips(e.betTo) })
              : t(fk(w, 'raiseTo'), { name: w.name, n: formatChips(e.betTo) })
            : e.action === 'call'
              ? t(fk(w, 'call'), { name: w.name, n: formatChips(e.added) })
              : e.action === 'allin'
                ? t(fk(w, 'allIn'), { name: w.name, n: formatChips(e.betTo) })
                : t(fk(w, e.action === 'fold' ? 'fold' : 'check'), { name: w.name });
        push(e, { icon: w.icon, text, tone: e.action === 'fold' ? 'fold' : e.action === 'raise' || e.action === 'allin' ? 'raise' : 'action' });
        break;
      }
      case 'board': {
        const label = phaseName(e.street === 'flop' ? 'flop' : e.street === 'turn' ? 'turn' : 'river');
        push(e, { icon: '🂠', text: `${label} ${e.cards.map(cardText).join(' ')}`, tone: 'street' });
        break;
      }
      case 'showdown':
        push(e, { icon: '👀', text: phaseName('showdown'), tone: 'street' });
        break;
      case 'win': {
        const merged = new Map<string, number>();
        for (const a of e.awards) merged.set(a.playerId, (merged.get(a.playerId) ?? 0) + a.amount);
        for (const [id, amount] of merged) {
          const w = who(id);
          const hand = e.uncontested ? '' : view.summary?.winners.find((x) => x.playerId === id && x.handName)?.handName;
          const n = formatChips(amount);
          push(e, { icon: '🏆', text: hand ? t(fk(w, 'winHand'), { name: w.name, n, hand: handNameFromText(hand) }) : t(fk(w, 'win'), { name: w.name, n }), tone: 'win' }, id);
        }
        break;
      }
    }
  }
  return out.slice(-limit);
}

/**
 * 座位状态文字（名牌上的一行）：思考中 / 弃牌 / 全押 / 跟注 120 …
 * left：玩家已经离开房间（不是暂时断线）——座位保留到本局结束只为筹码结算
 */
export function seatStatus(p: SeatView, view: Pick<TableView, 'currentPlayerId'>, left = false): { text: string; cls: string } {
  if (left && !p.isAI) return { text: t('table.seat.left'), cls: 'out' };
  if (!p.connected && !p.isAI) return { text: t('table.seat.reconnecting'), cls: 'offline' };
  if (p.busted) return { text: t('table.seat.busted'), cls: 'out' };
  if (p.sittingOut) return { text: t('table.seat.sittingOut'), cls: 'out' };
  if (view.currentPlayerId === p.id) return { text: t('table.seat.thinking'), cls: 'thinking' };
  if (p.folded) return { text: t('table.seat.folded'), cls: 'fold' };
  if (p.allIn) return { text: actionName('allin'), cls: 'allin' };
  const la = p.lastAction;
  if (la) {
    if (la.type === 'sb') return { text: t('table.seat.sb', { n: formatChips(la.amount) }), cls: 'blind' };
    if (la.type === 'bb') return { text: t('table.seat.bb', { n: formatChips(la.amount) }), cls: 'blind' };
    if (la.type === 'raise') return { text: t('table.seat.raiseTo', { n: formatChips(la.amount) }), cls: 'raise' };
    if (la.type === 'call') return { text: t('table.seat.call', { n: formatChips(la.amount) }), cls: 'call' };
    return { text: actionName(la.type), cls: la.type };
  }
  return { text: '', cls: '' };
}

/** 位置标记：庄家 / 小盲 / 大盲（跟随引擎给出的真实座位） */
export function positionBadges(view: Pick<TableView, 'dealerId' | 'sbId' | 'bbId' | 'phase'>, id: string): { key: 'd' | 'sb' | 'bb'; label: string }[] {
  const out: { key: 'd' | 'sb' | 'bb'; label: string }[] = [];
  if (view.dealerId === id) out.push({ key: 'd', label: t('table.badge.dealer') });
  if (view.phase !== 'idle') {
    if (view.sbId === id) out.push({ key: 'sb', label: t('table.badge.sb') });
    if (view.bbId === id) out.push({ key: 'bb', label: t('table.badge.bb') });
  }
  return out;
}

export interface RaisePreset {
  label: string;
  to: number;
  allIn?: boolean;
}

/**
 * 加注快捷金额（全部是“加注到”的总额，并限制在引擎给出的最小 / 最大范围内）：
 * - 翻牌前无人加注：2× / 2.5× / 3× 大盲
 * - 已有人加注：2× / 2.5× / 3× 当前下注
 * - 翻牌后：⅓ / ½ / ¾ / 1× 底池（底池按“先跟注后的底池”计算）
 * - 最后一个永远是全押
 */
export function raisePresets(view: Pick<TableView, 'phase' | 'currentBet' | 'bigBlind' | 'potTotal'>, legal: LegalActions): RaisePreset[] {
  const out: RaisePreset[] = [];
  const add = (label: string, to: number) => {
    const v = Math.max(legal.minRaiseTo, Math.min(legal.maxRaiseTo, Math.round(to)));
    if (v >= legal.maxRaiseTo) return; // 等于全押的金额交给“全押”按钮
    if (!out.some((p) => p.to === v)) out.push({ label, to: v });
  };
  if (view.phase === 'preflop' || view.currentBet > 0) {
    const base = view.phase === 'preflop' && view.currentBet <= view.bigBlind ? view.bigBlind : view.currentBet;
    add('2×', base * 2);
    add('2.5×', base * 2.5);
    add('3×', base * 3);
  }
  if (view.phase !== 'preflop') {
    const potAfterCall = view.potTotal + legal.toCall;
    add(t('table.preset.third'), view.currentBet + potAfterCall / 3);
    add(t('table.preset.half'), view.currentBet + potAfterCall / 2);
    add(t('table.preset.threeQuarter'), view.currentBet + potAfterCall * 0.75);
    add(t('table.preset.pot'), view.currentBet + potAfterCall);
  }
  if (!out.length) add(t('table.preset.min'), legal.minRaiseTo);
  out.push({ label: actionName('allin'), to: legal.maxRaiseTo, allIn: true });
  return out;
}

/** 加注滑块的步长：半个大盲，至少 1 */
export function raiseStep(bigBlind: number): number {
  return Math.max(1, Math.round(bigBlind / 2));
}

/** 把任意金额规整到合法范围，并对齐步长（最小 / 最大值本身总是允许，最大值即全押） */
export function snapRaise(amount: number, legal: Pick<LegalActions, 'minRaiseTo' | 'maxRaiseTo'>, step: number): number {
  if (!isFinite(amount)) return legal.minRaiseTo;
  if (amount >= legal.maxRaiseTo) return legal.maxRaiseTo;
  if (amount <= legal.minRaiseTo) return legal.minRaiseTo;
  const snapped = Math.round(amount / step) * step;
  return Math.max(legal.minRaiseTo, Math.min(legal.maxRaiseTo, snapped));
}

/** 当前这一手是否已经演出到某类事件（例如摊牌） */
export function eventShown(view: Pick<TableView, 'handNumber' | 'events'>, shown: Shown, type: GameEvent['type']): boolean {
  const upTo = shownUpTo(view, shown);
  return view.events.some((e) => e.type === type && e.seq <= upTo);
}

/** 每位玩家面前“已经落地”的下注额（与筹码飞行动画同步）；全部演完时与引擎的 bet 一致 */
export function presentedBets(view: Pick<TableView, 'handNumber' | 'events' | 'players'>, shown: Shown): Map<string, number> {
  const upTo = shownUpTo(view, shown);
  const last = view.events.length ? view.events[view.events.length - 1].seq : 0;
  const out = new Map<string, number>();
  if (upTo >= last) {
    for (const p of view.players) if (p.bet > 0) out.set(p.id, p.bet);
    return out;
  }
  for (const e of view.events) {
    if (e.seq > upTo) break;
    if (e.type === 'blind') out.set(e.playerId, e.amount);
    else if (e.type === 'action') out.set(e.playerId, e.betTo);
    else if (e.type === 'refund') out.set(e.playerId, Math.max(0, (out.get(e.playerId) ?? 0) - e.amount));
    else if (e.type === 'collect' || e.type === 'win') out.clear();
  }
  for (const [k, v] of out) if (v <= 0) out.delete(k);
  return out;
}
