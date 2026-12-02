// 圣诞装饰在俱乐部房间里的位置（动物“看一眼圣诞树 / 壁炉 / 雪窗”用）。
// 与 ChristmasDecor / ClubEnvironment 里的摆放一致：圣诞树在 0.78π、半径 12.3；壁炉在 1.22π 的墙边；雪窗在 0.85π 附近的墙上。
import * as THREE from 'three';

const at = (angle: number, r: number, y: number) => new THREE.Vector3(Math.sin(angle) * r, y, Math.cos(angle) * r);

export const XMAS_TREE_ANGLE = Math.PI * 0.78;
export const XMAS_TARGETS = {
  tree: at(XMAS_TREE_ANGLE, 12.3, 2.2),
  fireplace: at(Math.PI * 1.22, 14.4, 1.1),
  window: at(Math.PI * 0.85, 14.8, 3.2),
} as const;
