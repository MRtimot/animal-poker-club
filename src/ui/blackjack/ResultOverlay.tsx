// 结果演出的画面层：安静 → 揭晓 → 派彩。不计时、不判断结果；可以跳过（只跳过画面）
import { defeatActive, useDefeat } from '../../animation/defeat/defeatStore';
import { useEffect } from 'react';
import type { BlackjackView } from '../../core/blackjack/types';
import { OUTCOME_TITLE, useBjCine } from '../../animation/blackjack/cineStore';
import { skipBjCine } from '../../animation/blackjack/useBlackjackDirector';
import { formatChips } from '../../utils/format';
import { hotkeyBlocked } from './hotkeys';
import { useRewardHold } from '../common/rewardHold';
import { useLanguage, useT } from '../../i18n';

export function ResultOverlay({ view }: { view: BlackjackView }) {
  const cine = useBjCine((s) => s.cine);
  const playing = cine !== null;
  useEffect(() => {
    if (!playing) return;
    const onKey = (e: KeyboardEvent) => {
      // 失败演出进行中：Esc 交给失败演出（跳过它自己的画面）
      if (e.key !== 'Escape' || hotkeyBlocked(e) || defeatActive()) return;
      skipBjCine();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [playing]);
  // 失败演出接管画面后（输家特写开始）不再显示，避免挡住镜头
  const defeatTook = useDefeat((d) => !!d.phase && d.phase !== 'result');
  // 结果演出期间，成就 / 升级 / 收藏提示先排队（不和结果挤在一起）
  useRewardHold('bj-result', !defeatTook && !!cine && cine.roundId === view.roundId);
  const tr = useT();
  const en = useLanguage() === 'en';
  if (defeatTook || !cine || cine.roundId !== view.roundId) return null;
  const t = OUTCOME_TITLE[cine.outcome];
  const open = cine.phase !== 'hush';
  const sign = cine.profit > 0 ? `+${formatChips(cine.profit)}` : cine.profit < 0 ? `−${formatChips(-cine.profit)}` : formatChips(cine.bet);
  return (
    <div className={`bjr ${cine.outcome} ph-${cine.phase}`}>
      <div className="bjr-vig" aria-hidden />
      {open && (
        <div className="bjr-card" role="status" aria-live="assertive">
          <div className="bjr-rule" aria-hidden />
          <div className="bjr-en">{t.en}</div>
          {/* 英文界面：上面的英文大标题已经说明结果，不重复（D4） */}
          {!en && <div className="bjr-zh">{tr(`bj.outcome.${cine.outcome}`)}</div>}
          <div className="bjr-vals">
            {cine.outcome === 'bust' ? (
              <span>{tr('bj.points', { n: cine.value })}</span>
            ) : (
              <>
                <span>{tr('bj.you', { n: cine.value })}</span>
                <i aria-hidden />
                <span>{tr('bj.dealerN', { n: cine.dealerValue })}</span>
              </>
            )}
          </div>
          <div className={`bjr-profit ${cine.profit > 0 ? 'up' : cine.profit < 0 ? 'down' : ''}`}>
            {cine.profit === 0 ? tr('house.refund') : ''}
            {sign}
          </div>
          <div className="bjr-rule" aria-hidden />
        </div>
      )}
      <button type="button" className="bjr-skip" onClick={skipBjCine} aria-label={tr('house.skipCine')}>
        {tr('house.skipShort')} <span aria-hidden>›</span>
      </button>
    </div>
  );
}
