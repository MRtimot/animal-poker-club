// 扑克大厅的主按钮（开始对局 / 进入老虎机大厅）：渲染到抽屉底部固定的按钮区，
// 不管玩法设置有多长，主按钮一直在屏幕上（以前在手机上要往下滚 1–2 屏才看得到）。
// 按钮的状态与点击逻辑仍然留在各自的玩法组件里，这里只决定它“显示在哪里”。
import { createContext, useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export const HubCtaContext = createContext<HTMLElement | null>(null);

export function HubCta({ children }: { children: ReactNode }) {
  const el = useContext(HubCtaContext);
  return el ? createPortal(children, el) : <>{children}</>;
}

/** 主按钮的文字：中文主文案 + 英文小字（四种玩法同一种格式） */
export function CtaLabel({ icon, zh, en }: { icon: string; zh: string; en: string }) {
  return (
    <span className="cta-label">
      <span className="cta-zh">
        <span aria-hidden>{icon}</span> {zh}
      </span>
      <small className="cta-en" aria-hidden>
        {en}
      </small>
    </span>
  );
}
