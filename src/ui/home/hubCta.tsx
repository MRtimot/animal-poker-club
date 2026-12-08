// 扑克大厅的主按钮（开始对局 / 进入老虎机大厅）：渲染到抽屉底部固定的按钮区，
// 不管玩法设置有多长，主按钮一直在屏幕上（以前在手机上要往下滚 1–2 屏才看得到）。
// 按钮的状态与点击逻辑仍然留在各自的玩法组件里，这里只决定它“显示在哪里”。
import { createContext, useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLanguage, useT } from '../../i18n';

export const HubCtaContext = createContext<HTMLElement | null>(null);

export function HubCta({ children }: { children: ReactNode }) {
  const el = useContext(HubCtaContext);
  return el ? createPortal(children, el) : <>{children}</>;
}

export type HubCtaId = 'texas' | 'blackjack' | 'baccarat' | 'slot';

/** 主按钮下方的英文小字（装饰）：只在中文界面显示；英文界面主文案已经是英文，不再重复（D4） */
export const CTA_DECOR_EN: Record<HubCtaId, string> = {
  texas: 'PLAY TEXAS HOLD’EM',
  blackjack: 'PLAY BLACKJACK',
  baccarat: 'PLAY BACCARAT',
  slot: 'SLOT MACHINES',
};

/** 主按钮的文字：主文案（当前语言）+ 中文界面下的英文小字（四种玩法同一种格式） */
export function CtaLabel({ icon, id }: { icon: string; id: HubCtaId }) {
  const t = useT();
  const en = useLanguage() === 'en';
  return (
    <span className="cta-label">
      <span className="cta-zh">
        <span aria-hidden>{icon}</span> {t(`hub.cta.${id}`)}
      </span>
      {!en && (
        <small className="cta-en" aria-hidden>
          {CTA_DECOR_EN[id]}
        </small>
      )}
    </span>
  );
}
