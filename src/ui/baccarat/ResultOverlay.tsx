// 结果演出的画面层：安静 → 宣布 → 派彩。只读取已经确定的结果；可以跳过（只跳过画面）
import { defeatActive, useDefeat } from '../../animation/defeat/defeatStore';
import { useEffect } from 'react';
import type { BaccaratView } from '../../core/baccarat/types';
import { WINNER_TITLE, useBacCine } from '../../animation/baccarat/cineStore';
import { skipBacCine } from '../../animation/baccarat/useBaccaratDirector';
import { formatChips } from '../../utils/format';
import { hotkeyBlocked } from '../blackjack/hotkeys';
import { useRewardHold } from '../common/rewardHold';
import { useLanguage, useT } from '../../i18n';
import { bacSpotName } from '../common/gameText';

export function BacResultOverlay({ view }: { view: BaccaratView }) {
  const cine = useBacCine((s) => s.cine);
  const playing = cine !== null;
  useEffect(() => {
    if (!playing) return;
    const onKey = (e: KeyboardEvent) => {
      // 失败演出进行中：Esc 交给失败演出（跳过它自己的画面）
      if (e.key !== 'Escape' || hotkeyBlocked(e) || defeatActive()) return;
      skipBacCine();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [playing]);
  // 失败演出接管画面后（输家特写开始）不再显示，避免挡住镜头
  const defeatTook = useDefeat((d) => !!d.phase && d.phase !== 'result');
  // 结果演出期间，成就 / 升级 / 收藏提示先排队（不和结果挤在一起）
  useRewardHold('bac-result', !defeatTook && !!cine && cine.roundId === view.roundId);
  const tr = useT();
  const lang = useLanguage();
  if (defeatTook || !cine || cine.roundId !== view.roundId) return null;
  const t = WINNER_TITLE[cine.winner];
  const open = cine.phase !== 'hush';
  return (
    <div className={`bacr ${cine.winner} ph-${cine.phase}`}>
      <div className="bacr-vig" aria-hidden />
      {open && (
        <div className="bacr-card" role="status" aria-live="assertive">
          <div className="bacr-rule" aria-hidden />
          <div className="bacr-en">{t.en}</div>
          {/* 英文界面：上面的英文大标题已经说明结果，只在例牌时补一句（D4） */}
          {(lang === 'zh-CN' || cine.natural) && (
            <div className="bacr-zh">
              {lang === 'zh-CN' && tr(`bac.outcome.${cine.winner}`)}
              {cine.natural ? (lang === 'zh-CN' ? tr('bac.naturalSuffix') : tr('bac.natural')) : ''}
            </div>
          )}
          <div className="bacr-vals">
            <span className={cine.winner === 'player' ? 'win' : ''}>{tr('bac.sideN', { side: bacSpotName('player', lang), n: cine.player })}</span>
            <i aria-hidden />
            <span className={cine.winner === 'banker' ? 'win' : ''}>{tr('bac.sideN', { side: bacSpotName('banker', lang), n: cine.banker })}</span>
          </div>
          {cine.profit !== null && (
            <div className={`bacr-profit ${cine.profit > 0 ? 'up' : cine.profit < 0 ? 'down' : ''}`}>
              {cine.profit > 0 ? `+${formatChips(cine.profit)}` : cine.profit < 0 ? `−${formatChips(-cine.profit)}` : tr('bac.refund', { n: formatChips(cine.bet) })}
            </div>
          )}
          <div className="bacr-rule" aria-hidden />
        </div>
      )}
      <button type="button" className="bacr-skip" onClick={skipBacCine} aria-label={tr('house.skipCine')}>
        {tr('house.skipShort')} <span aria-hidden>›</span>
      </button>
    </div>
  );
}
