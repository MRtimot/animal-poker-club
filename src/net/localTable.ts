// 本地牌桌只会有一张：开新的一桌（不管哪种模式）之前先停掉上一桌；离开时也从这里停。
let stop: (() => void) | null = null;
let unloadWired = false;

/**
 * 页面真正被卸载（刷新、关闭标签页、离开网站）时也走“中途离开”：
 * 21 点按放弃结算、百家乐 / 老虎机按已经确定的真实结果结算，与点“离开”按钮相同，不能靠刷新逃掉输的那一注。
 * 进入往返缓存（persisted = true）的页面之后可能原样回来继续玩，这时不停桌。
 * 结算写入本机存档是同步的，在 pagehide 里完成。
 */
function wireUnload() {
  if (unloadWired || typeof window === 'undefined') return;
  unloadWired = true;
  window.addEventListener('pagehide', (e: PageTransitionEvent) => {
    if (!e.persisted) stopLocalTable();
  });
}

export function claimLocalTable(stopFn: () => void) {
  wireUnload();
  if (stop && stop !== stopFn) stop();
  stop = stopFn;
}

export function stopLocalTable() {
  stop?.();
  stop = null;
}
