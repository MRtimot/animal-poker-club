// 牌桌上的收藏装扮（牌背 / 筹码 / 桌布）：装备了就用（任何季节都可以），
// 没装备时圣诞季自动用“经典圣诞”。只改变外观：牌的身份、面额、规则与结果完全不变。
import { useCollection, equipped } from '../../store/collectionStore';
import { useSeason } from '../../store/seasonStore';
import { ITEM_BY_ID } from '../../core/season/collection';
import { CHRISTMAS_TABLE, isCardSkin, isChipSkin, isTableTheme, type CardSkinId, type ChipSkinId, type TableThemeId } from '../skins';

export interface TableCosmetics {
  table: TableThemeId | null;
  card: CardSkinId | null;
  chip: ChipSkinId | null;
}

export function useTableCosmetics(): TableCosmetics {
  const save = useCollection((s) => s.save);
  const xmas = useSeason((s) => s.active === 'christmas');
  const e = equipped(save);
  const fx = (id: string | null) => (id ? ITEM_BY_ID.get(id)?.effect : undefined);
  const t = fx(e.table);
  const c = fx(e.cardBack);
  const ch = fx(e.chip);
  const table = t?.kind === 'table' && isTableTheme(t.theme) ? t.theme : xmas ? CHRISTMAS_TABLE.table : null;
  const card = c?.kind === 'cardBack' && isCardSkin(c.skin) ? c.skin : xmas ? CHRISTMAS_TABLE.card : null;
  const chip = ch?.kind === 'chip' && isChipSkin(ch.skin) ? ch.skin : xmas ? CHRISTMAS_TABLE.chip : null;
  return { table, card, chip };
}

/** 装备的大奖特效颜色（没有装备时为 null，用机器自己的颜色） */
export function useWinVfxColor(): string | null {
  const save = useCollection((s) => s.save);
  const id = equipped(save).vfx;
  const fx = id ? ITEM_BY_ID.get(id)?.effect : undefined;
  return fx?.kind === 'vfx' ? fx.color : null;
}
