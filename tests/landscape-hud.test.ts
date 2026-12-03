// 小屏手机横屏（宽 600–760、高 ≤ 520，例如 740×360、640×360、667×375）：
// 以前“宽 ≤ 760”的手机竖屏规则也会命中，底部操作区变成上下两层，占掉屏幕下面一大半，牌桌被挤到上面、名牌互相重叠；
// 德州的镜头取景也按竖屏的底部高度（196）往上推。现在这些尺寸与更宽的横屏手机一样左右排列。
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { hudInsets } from '../src/three/camera/CameraRig';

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

const SMALL_LANDSCAPE = '(max-height: 520px) and (min-width: 600px) and (max-width: 760px)';

describe('小屏手机横屏的牌局布局', () => {
  it('LAND-01 德州镜头取景：宽不到 760 的横屏按横屏的矮操作区取景，竖屏与电脑不变', () => {
    const landscape = { top: 48, bottom: 104 };
    for (const [w, h] of [
      [740, 360],
      [640, 360],
      [667, 375],
      [760, 360],
      [800, 360],
      [844, 390],
    ]) {
      expect(hudInsets(w, h, 'holdem'), `${w}×${h}`).toEqual(landscape);
    }
    // 手机竖屏、平板竖屏、电脑：保持原样
    expect(hudInsets(375, 812, 'holdem')).toEqual({ top: 54, bottom: 196 });
    expect(hudInsets(360, 740, 'holdem')).toEqual({ top: 54, bottom: 196 });
    expect(hudInsets(820, 1180, 'holdem')).toEqual({ top: 60, bottom: 210 });
    expect(hudInsets(1280, 720, 'holdem')).toEqual({ top: 60, bottom: 132 });
    // 窄而不矮（例如分屏的 700×600）仍然是手机竖屏的上下排列
    expect(hudInsets(700, 600, 'holdem')).toEqual({ top: 54, bottom: 196 });
  });

  it('LAND-02 底部操作区（德州 / 21 点共用）与百家乐在 600–760 宽的横屏恢复左右排列', () => {
    const hud = read('src/ui/game/hud/gameHud.css');
    const hudBlock = mediaBlock(hud, SMALL_LANDSCAPE);
    expect(hudBlock).toMatch(/\.gdock \{[^}]*flex-direction: row;/);
    expect(hudBlock).toMatch(/\.gdock-act,\s*\.gdock-wait \{[^}]*width: auto;/);
    // 必须写在“宽 ≤ 760”的竖屏规则之后才能覆盖它
    expect(hud.indexOf(`@media ${SMALL_LANDSCAPE}`)).toBeGreaterThan(hud.indexOf('@media (max-width: 760px) {'));
    // 公共牌条和更宽的横屏一样放在座位栏上方（竖屏规则把它改成了 static）
    expect(hud).toMatch(/@media \(max-width: 760px\) and \(max-height: 520px\) and \(min-width: 600px\) \{\s*\.board-rail \{\s*position: absolute;/);

    const bac = read('src/ui/baccarat/baccarat.css');
    const bacBlock = mediaBlock(bac, SMALL_LANDSCAPE);
    expect(bacBlock).toMatch(/\.bac-dock \{[^}]*flex-direction: row;/);
    expect(bacBlock).toMatch(/\.bac-board \{[^}]*right: auto;/);
    expect(bac.lastIndexOf(`@media ${SMALL_LANDSCAPE}`)).toBeGreaterThan(bac.lastIndexOf('@media (max-width: 760px) {'));
  });
});
