import { useGame } from '../../store/gameStore';
import { useDefeat } from '../../animation/defeat/defeatStore';

/** 快捷键不生效的情况：打开了任何对话框、正在输入文字、组合键、一直按住（重复键）、失败演出接管了画面 */
export function hotkeyBlocked(e: KeyboardEvent): boolean {
  const d = useDefeat.getState();
  if (d.seq && d.phase && d.phase !== 'result') return true;
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || useGame.getState().modal || document.querySelector('.modal-backdrop')) return true;
  const tag = (e.target as HTMLElement)?.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

/**
 * 调整下注的按钮（筹码、加减、清空、最大）：用鼠标 / 手指点击时不拿走键盘焦点。
 * 否则点过筹码后按 Enter，浏览器会把 Enter 当成“再点一次这个筹码”（实测 25 变成 50），而不是确认下注。
 * 用 Tab 移到按钮上再按 Enter / 空格仍然照常（键盘操作不受影响）。
 */
export const noMouseFocus = { onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault() };
