// 筹码用完时补给面板的文字（21 点、百家乐、老虎机共用）。次数由服务器 / 本地主机在视图里给出，这里只负责显示。
import { REFILLS_PER_DAY, ROOM_REBUYS } from '../../core/refill';
import { getLanguage, translate, type Language } from '../../i18n';

export interface RefillCopy {
  /** 还能不能补充 */
  canRefill: boolean;
  button: string;
  /** 次数说明（没有限制时为空） */
  note: string;
}

/** 文字按语言取（简体中文与原来逐字相同，tests 核对）；能不能补充只看服务器给的次数 */
export function refillCopy(v: { economy: 'profile' | 'table'; refillsLeft: number | null }, lang: Language = getLanguage()): RefillCopy {
  const left = v.refillsLeft;
  const tr = (key: Parameters<typeof translate>[1], params?: Record<string, number>) => translate(lang, key, params);
  if (v.economy === 'profile') {
    if (left === null) return { canRefill: true, button: tr('house.refill.claim'), note: '' };
    if (left <= 0) return { canRefill: false, button: tr('house.refill.usedUp'), note: tr('house.refill.usedUpNote', { n: REFILLS_PER_DAY }) };
    return { canRefill: true, button: tr('house.refill.claimLeft', { left }), note: tr('house.refill.dailyNote', { n: REFILLS_PER_DAY }) };
  }
  if (left === null) return { canRefill: true, button: tr('house.refill.rebuy'), note: '' };
  if (left <= 0) return { canRefill: false, button: tr('house.refill.rebuyUsedUp'), note: tr('house.refill.rebuyUsedUpNote', { n: ROOM_REBUYS }) };
  return { canRefill: true, button: tr('house.refill.rebuyLeft', { left }), note: tr('house.refill.rebuyNote', { n: ROOM_REBUYS }) };
}
