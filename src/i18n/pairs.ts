// 成对写法：同一个键的简体中文与英文写在一起（['中文', 'English']），不容易漏译、也方便对照。
// zhOf() 取出中文字典（类型保留每个键），enOf() 取出英文字典；两者结构完全相同。
// 英文可以写复数：['{count} 局', { one: '{count} hand', other: '{count} hands' }]。
import type { Message, PartialMessages } from './types';

export type Pair = readonly [zh: string, en: Message];
export interface PairTree {
  readonly [key: string]: Pair | PairTree;
}

/** 中文字典的类型：每个叶子都是 string */
export type ZhOf<T> = { -readonly [K in keyof T]: T[K] extends Pair ? string : ZhOf<T[K]> };

function pick(tree: PairTree, i: 0 | 1): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(tree)) out[k] = Array.isArray(v) ? v[i] : pick(v as PairTree, i);
  return out;
}

export function zhOf<T extends PairTree>(tree: T): ZhOf<T> {
  return pick(tree, 0) as ZhOf<T>;
}

export function enOf<T extends PairTree>(tree: T): PartialMessages<ZhOf<T>> {
  return pick(tree, 1) as PartialMessages<ZhOf<T>>;
}
