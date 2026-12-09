// 失败演出的画面层：电影遮幅、暗角与克制的暗红边缘、冲击闪光、黑屏、“出局”画面、跳过按钮。
// 出局处决（完整版）：最后一句话的字幕、处决瞬间横过画面的一道刀光与“白 → 暗红”的闪光。
// 状态全部来自失败演出（animation/defeat）；这里不计时、不判断结果。
import { useEffect } from 'react';
import { useDefeat } from '../../../animation/defeat/defeatStore';
import { finishDefeat, skipDefeat } from '../../../animation/defeat/useDefeatDirector';
import type { DefeatPhase } from '../../../animation/defeat/defeatRules';
import { useSettings } from '../../../store/settingsStore';
import { useGame } from '../../../store/gameStore';
import { session } from '../../../net/session';
import { formatChips } from '../../../utils/format';
import { useLanguage, useT } from '../../../i18n';

const BARS: DefeatPhase[] = ['realize', 'winner', 'reaction', 'tension', 'lastword', 'prep', 'ecu', 'insert', 'silence', 'impact', 'headfall', 'collapse', 'aftermath'];
const TENSE: DefeatPhase[] = ['tension', 'lastword', 'prep', 'ecu', 'insert', 'silence'];
const SKIPPABLE: DefeatPhase[] = ['result', 'realize', 'winner', 'reaction', 'tension', 'lastword', 'prep', 'ecu', 'insert', 'silence', 'impact', 'headfall', 'collapse', 'aftermath', 'blackout'];

/**
 * 所有游戏模式共用的失败演出画面层。gameOver：德州整场比赛已经结束（只有德州有“整场”）。
 * 21 点 / 百家乐输光后回到牌桌就可以领取俱乐部补给（或在线房间的补充筹码）。
 */
export function DefeatOverlay({ gameOver = false }: { gameOver?: boolean }) {
  const seq = useDefeat((s) => s.seq);
  const phase = useDefeat((s) => s.phase);
  const skipped = useDefeat((s) => s.skipped);
  const seen = useSettings((s) => s.defeatSeen);
  const mode = useGame((s) => s.mode);
  const t = useT();
  const lang = useLanguage();

  // 电脑：Esc 跳过演出 / 在“出局”画面上继续
  useEffect(() => {
    if (!seq) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const ph = useDefeat.getState().phase;
      if (ph && SKIPPABLE.includes(ph) && useSettings.getState().defeatSeen) skipDefeat();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [seq?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!seq || !phase) return null;
  const full = seq.cut === 'full';
  const bars = BARS.includes(phase) || (!full && phase === 'defeated');
  const tense = TENSE.includes(phase);
  const dark = full && (phase === 'blackout' || phase === 'defeated');
  const canSkip = seen && SKIPPABLE.includes(phase) && !(skipped && full);
  const house = seq.mode !== 'texas-holdem';
  const slot = seq.mode === 'slot-machine';
  // 老虎机按“转”、用虚拟金币；其他庄家游戏按“局”；德州按“手”（每种组合一条完整的句子，方便翻译）
  const lostAll = slot ? 'table.defeat.lostAllSpin' : house ? 'table.defeat.lostAllRound' : 'table.defeat.lostAllHand';
  const lostTitle = slot ? 'table.defeat.lostSpin' : house ? 'table.defeat.lostRound' : 'table.defeat.lostHand';
  const lostLine = slot ? 'table.defeat.lostCoins' : 'table.defeat.lostChips';

  return (
    <div className={`dcine ${full ? 'full' : 'short'} ph-${phase}${seq.reduced ? ' reduced' : ''}`} aria-live="polite">
      <div className={`dcine-vig${tense ? ' tense' : ''}${phase !== 'result' && phase !== 'recover' ? ' on' : ''}`} aria-hidden />
      <div className={`dcine-bar top${bars ? ' on' : ''}`} aria-hidden />
      <div className={`dcine-bar bottom${bars ? ' on' : ''}`} aria-hidden />
      {phase === 'impact' && !skipped && <div key={seq.key} className={`dcine-flash${full ? ' exec' : ''}`} style={{ ['--flash' as string]: seq.profile.flash }} aria-hidden />}
      {/* 处决的一瞬间：一道刀光横过画面（减少动态效果时不显示，只保留柔和的闪光） */}
      {full && phase === 'impact' && !skipped && !seq.reduced && <div key={seq.key + '-slash'} className={`dcine-slash${seq.decap?.side === -1 ? ' flip' : ''}`} aria-hidden />}
      {/* 最后一句话：字幕（声音由角色语音播放；关闭语音时只有字幕） */}
      {/* 最后一句话是角色台词：英文台词完成之前，英文界面不显示中文字幕（D3） */}
      {full && phase === 'lastword' && !skipped && seq.decap?.lastWords && lang === 'zh-CN' && (
        <div key={seq.key + '-lw'} className="dcine-lastword" role="status">
          「{seq.decap.lastWords}」
        </div>
      )}
      {full && <div className={`dcine-black${dark ? ' on' : ''}`} aria-hidden />}
      {/* 黑屏之后边缘极淡的暗红残影，几秒内消失（不会一直留着） */}
      {full && phase === 'defeated' && !skipped && <div key={`${seq.key}-after`} className="dcine-after" aria-hidden />}

      {full && phase === 'defeated' && (
        <div className="dcine-card" role="dialog" aria-modal="true" aria-labelledby="dcine-title">
          <div className="dcine-eyebrow">DEFEATED</div>
          <h2 id="dcine-title" className="dcine-title">
            {t('table.defeat.out')}
          </h2>
          <div className="dcine-rule" aria-hidden />
          <p className="dcine-sub">{t(gameOver ? 'table.defeat.remembers' : lostAll)}</p>
          <div className="dcine-actions">
            {gameOver ? (
              <>
                <button type="button" className="dcine-btn primary" onClick={finishDefeat} autoFocus>
                  {t('table.defeat.results')}
                </button>
                <button type="button" className="dcine-btn" onClick={() => session.leave(mode === 'online' ? 'online' : slot ? 'slots' : 'quick')}>
                  {t('table.defeat.backClub')}
                </button>
              </>
            ) : (
              <>
                <button type="button" className="dcine-btn primary" onClick={finishDefeat} autoFocus>
                  {t(slot ? 'table.defeat.backMachine' : house ? 'table.defeat.backTable' : 'table.defeat.watch')}
                </button>
                <button type="button" className="dcine-btn" onClick={() => session.leave(mode === 'online' ? 'online' : slot ? 'slots' : 'quick')}>
                  {t(mode === 'online' ? 'table.hud.leaveRoom' : 'table.defeat.backClub')}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {!full && (phase === 'defeated' || phase === 'recover') && (
        <div className={`dcine-caption${phase === 'recover' ? ' out' : ''}`} role="status">
          <div className="dcine-eyebrow">DEFEATED</div>
          <div className="dcine-caption-title">{t(lostTitle)}</div>
          <div className="dcine-caption-sub">{t(lostLine, { n: formatChips(seq.lost), pct: Math.round(seq.ratio * 100) })}</div>
        </div>
      )}

      {canSkip && (
        <button type="button" className="dcine-skip" onClick={skipDefeat} aria-label={t('table.defeat.skipLabel')}>
          {t('table.defeat.skip')} <span aria-hidden>›</span>
        </button>
      )}
    </div>
  );
}
