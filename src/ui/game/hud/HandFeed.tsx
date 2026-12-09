// 牌局记录：这一手刚刚发生了什么（只显示已经演出的事件，不会提前剧透摊牌结果）
import { useMemo } from 'react';
import type { TableView } from '../../../core/game/view';
import { useFx } from '../../../store/fxStore';
import { feedEntries } from './model';
import { useLanguage, useT } from '../../../i18n';

export function HandFeed({ view }: { view: TableView }) {
  const shown = useFx((s) => s.shown);
  const t = useT();
  // 语言改变时重新生成记录文字
  const lang = useLanguage();
  const items = useMemo(() => feedEntries(view, shown, 5), [view, shown, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!items.length || view.handNumber === 0) return null;
  return (
    <aside className="gfeed" aria-label={t('table.feed.label', { n: view.handNumber })}>
      <div className="gfeed-head">{t('table.feed.head')}</div>
      <ol aria-live="polite">
        {items.map((it) => (
          <li key={it.key} className={`gfeed-${it.tone}`}>
            <span className="gfeed-ico" aria-hidden>
              {it.icon}
            </span>
            <span>{it.text}</span>
          </li>
        ))}
      </ol>
    </aside>
  );
}
