// 带少量格式的翻译（Phase 7.2.4）：词典里用 <b>…</b>（粗体）与 <g>…</g>（金色粗体）标出强调的词，
// 这里把它们换成 React 元素。中文界面得到的 DOM 与原来手写的 JSX 相同（文字节点 + <b> / <b className="gold">）。
// 只认这几种简单标记、不支持嵌套；参数先插值（参数是数字或游戏数据，不含标记），没有登记的标记按纯文字显示。
import { Fragment, type ReactNode } from 'react';

export type RichTags = Record<string, (children: string) => ReactNode>;

export const DEFAULT_RICH_TAGS: RichTags = {
  b: (c) => <b>{c}</b>,
  g: (c) => <b className="gold">{c}</b>,
};

export function rich(text: string, tags: RichTags = DEFAULT_RICH_TAGS): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /<(\w+)>(.*?)<\/\1>/g;
  let last = 0;
  let key = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const make = tags[m[1]];
    out.push(make ? <Fragment key={key++}>{make(m[2])}</Fragment> : m[2]);
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** 去掉标记，只留文字（读屏标签、测试用） */
export const plain = (text: string) => text.replace(/<(\w+)>(.*?)<\/\1>/g, (_m, _tag: string, inner: string) => inner);
