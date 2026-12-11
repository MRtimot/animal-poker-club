// 手机 QA：布局问题的回归测试（在无头 Chrome 的手机模拟里量到的问题，这里锁住修复用到的样式）。
// MQA-01 21 点：小屏横屏（667×375）庄家条盖住右上角的 🎥 / ⚙️ 按钮
// MQA-02 老虎机大厅：小屏横屏（667×375、740×360）介绍面板盖住机器列表；Safari 横屏带工具栏（844×340）“开始”按钮超出屏幕底部
// MQA-03 动物创建器：按钮行在窄面板里不换行，“重新设置”被挤出面板；平板 / 电脑面板比屏幕高时“保存角色”被挤出屏幕
// MQA-04 圣诞收藏：手机竖屏整页被筛选条撑宽（375 宽时内容宽 531）
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

/** 取出某个媒体查询块的内容（只看第一层花括号） */
function mediaBlock(css: string, query: string): string {
  const at = css.indexOf(`@media ${query} {`);
  expect(at, `找不到 @media ${query}`).toBeGreaterThanOrEqual(0);
  let depth = 0;
  for (let i = css.indexOf('{', at); i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) return css.slice(at, i + 1);
  }
  throw new Error('媒体查询块没有结束');
}

const LANDSCAPE = '(max-height: 520px) and (min-width: 600px)';
const SMALL_LANDSCAPE = '(max-height: 520px) and (min-width: 600px) and (max-width: 760px)';

describe('手机 QA：布局回归', () => {
  it('MQA-01 21 点横屏：庄家条按内容宽度，不再拉到右边盖住右上角按钮', () => {
    const css = read('src/ui/blackjack/blackjack.css');
    const block = mediaBlock(css, LANDSCAPE);
    expect(block).toMatch(/\.bj-dealer \{[^}]*right: auto;/);
    // 必须写在“宽 ≤ 760”的竖屏规则（right: 8px）之后才能覆盖它
    expect(css.indexOf(`@media ${LANDSCAPE} {`)).toBeGreaterThan(css.indexOf('@media (max-width: 760px) {'));
  });

  it('MQA-02 老虎机大厅横屏：机器列表与介绍左右排列，介绍面板不超出屏幕', () => {
    const css = read('src/ui/slot/slot.css');
    const land = mediaBlock(css, LANDSCAPE);
    expect(land).toMatch(/\.slot-hub \{[^}]*grid-template-rows: auto minmax\(0, 1fr\);/);
    expect(land).toMatch(/\.slot-hub-detail \{[^}]*max-height: 100%;[^}]*overflow-y: auto;/);
    expect(land).toMatch(/\.slot-hub-facts \{[^}]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/);

    const small = mediaBlock(css, SMALL_LANDSCAPE);
    expect(small).toMatch(/\.slot-hub-list \{[^}]*grid-column: 1;[^}]*grid-row: 2;[^}]*flex-direction: column;[^}]*overflow-y: auto;/);
    expect(small).toMatch(/\.slot-hub-detail \{[^}]*grid-column: 3;[^}]*grid-row: 2;/);
    // 竖屏规则（列表放第 3 行、介绍放第 4 行）写在前面，横屏规则要在它之后
    const portrait = css.indexOf('@media (max-width: 760px) {');
    expect(css.indexOf(`@media ${LANDSCAPE} {`)).toBeGreaterThan(portrait);
    expect(css.indexOf(`@media ${SMALL_LANDSCAPE} {`)).toBeGreaterThan(portrait);
  });

  it('MQA-03 动物创建器：按钮行可以换行，平板 / 电脑面板放不下时在面板里滚动', () => {
    const tsx = read('src/ui/creator/CreatorScreen.tsx');
    const at = tsx.indexOf("tr('account.creator.random')");
    const row = tsx.slice(tsx.lastIndexOf('<div className=', at), tsx.indexOf('</div>', at));
    expect(row).toMatch(/^<div className="row wrap">/);
    // 三个按钮（随机 / 圣诞系列 / 重新设置）都用小号按钮，窄面板里两个一行
    expect(row.match(/size="sm"/g)).toHaveLength(3);

    const css = read('src/styles.css');
    const wide = mediaBlock(css, '(min-width: 761px)');
    expect(wide).toMatch(/\.creator \{[^}]*grid-template-rows: minmax\(0, 1fr\);/);
    expect(wide).toMatch(/\.creator-right \{[^}]*max-height: 100%;[^}]*overflow-y: auto;/);
  });

  it('MQA-04 圣诞收藏：单列网格不被内容撑宽', () => {
    const css = read('src/styles.css');
    expect(css).toMatch(/\.xc \{[^}]*grid-template-columns: minmax\(0, 1fr\);/);
  });
});
