// 收集到新物品时的揭晓提示：屏幕上方一张小卡片（不挡游戏、不需要点、几秒后自己消失），
// 稀有度越高光越多（普通轻微发光 → 传说完整的金光）。这是确定的进度，不是随机抽奖，也不做“开箱”式的演出。
import { useEffect } from 'react';
import { sound } from '../../audio/sound';
import { useCollection } from '../../store/collectionStore';
import { ITEM_BY_ID, RARITY_INFO } from '../../core/season/collection';
import { useLanguage, useT } from '../../i18n';
import { categoryName, itemName, rarityName } from '../common/gameText';
import { useGame } from '../../store/gameStore';
import { christmasAnimals } from '../../animation/season/christmasAnimalRuntime';
import { useSettings } from '../../store/settingsStore';
import { useSeason } from '../../store/seasonStore';
import { useRewardHold } from '../common/rewardHold';

export const COLLECTION_TAB_KEY = 'apc-collection-tab';

export function CollectionReveal() {
  const lang = useLanguage();
  const t = useT();
  const id = useCollection((s) => s.reveal[0] ?? null);
  const more = useCollection((s) => s.revealMore[0] ?? 0);
  const item = id ? ITEM_BY_ID.get(id) : null;
  // 牌桌上：卡片放在底部操作区的上方（和其他提示同一个位置，不挡顶部按钮、庄家条与百家乐比分条）
  const inGame = useGame((s) => s.screen === 'game');
  // 牌桌上等这一局的结果演出、画面上的成就提示都结束后才揭晓（一次只出现一张，不挤在一起）
  const waiting = useGame((s) => s.screen === 'game' && (s.rewardHolds.some((k) => k !== 'reveal') || s.toasts.some((t) => t.kind === 'unlock')));
  const showing = !!item && !waiting;
  useRewardHold('reveal', inGame && showing);
  useEffect(() => {
    if (!id || waiting) return;
    // 揭晓的声音：按稀有度（普通一声叮 → 传说：铃声 + 低沉的一下 + 温暖的长音）；不是开箱式的赌博音效
    if (item) sound.rarityReveal(item.rarity);
    // 自己的动物（在牌桌上时）看一眼礼物、开心起来——只在它没有更重要的动作时（不打断牌局反应或失败演出）
    if (item && useSeason.getState().active === 'christmas' && useSettings.getState().christmasAnimals) christmasAnimals.playIfFree(useGame.getState().playerId, 'giftReact');
    const ms = item?.rarity === 'LEGENDARY' ? 4200 : item?.rarity === 'EPIC' ? 3400 : 2600;
    const t = window.setTimeout(() => useCollection.getState().shiftReveal(), ms);
    return () => window.clearTimeout(t);
  }, [id, item?.rarity, waiting]);
  if (!item || !showing) return null;
  const view = () => {
    try {
      sessionStorage.setItem(COLLECTION_TAB_KEY, 'xmas');
      sessionStorage.setItem('apc-collection-selected', item.id);
    } catch {
      /* 忽略 */
    }
    useCollection.getState().shiftReveal();
    // 牌局进行中不打断：只在不在牌桌时直接打开收藏
    if (useGame.getState().screen !== 'game') useGame.getState().setScreen('collection');
    else useGame.getState().toast(t('collection.xmas.revealToast', { name: itemName(item, lang) }), 'unlock');
  };
  return (
    <div className={`xc-reveal r-${item.rarity.toLowerCase()}${inGame ? ' in-game' : ''}`} role="status" aria-live="polite" key={item.id}>
      <div className="xc-reveal-glow" aria-hidden />
      <div className="xc-reveal-eyebrow">{t('collection.xmas.revealNew')}{more > 0 ? t('collection.xmas.revealMore', { n: more }) : ''}</div>
      <div className="xc-reveal-main">
        <span className="xc-reveal-icon" aria-hidden>
          {item.icon}
        </span>
        <div>
          <b>{itemName(item, lang)}</b>
          <small style={{ color: RARITY_INFO[item.rarity].color }}>
            {t('collection.xmas.revealMeta', { stars: '★'.repeat(RARITY_INFO[item.rarity].stars), rarity: rarityName(item.rarity, lang), category: categoryName(item.category, lang) })}
          </small>
        </div>
        <button type="button" onClick={view}>
          {t('collection.xmas.view')}
        </button>
      </div>
    </div>
  );
}
