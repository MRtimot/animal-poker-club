import { useState } from 'react';
import { useGame } from '../../store/gameStore';
import { useSeason } from '../../store/seasonStore';
import { useCollection, ownedAll, TOTAL_ITEMS } from '../../store/collectionStore';
import { COLLECTION_TAB_KEY } from './CollectionReveal';
import { ChristmasCollection } from './ChristmasCollection';
import { useProfile } from '../../store/profileStore';
import { RARITY_COLOR, RARITY_NAME, SPECIES } from '../../core/player/profile';
import { ACHIEVEMENTS, isSpeciesUnlocked, levelFromXp } from '../../progress/progression';
import type { HandCategory } from '../../core/poker/handEvaluator';
import { Avatar, BackButton, Btn, LevelBar, Seg } from '../common/ui';
import { formatChips } from '../../utils/format';
import { BlackjackStatsGrid } from '../blackjack/BlackjackStats';
import { BaccaratStatsGrid } from '../baccarat/BaccaratStats';
import { SlotStatsGrid } from '../slot/SlotStats';
import { timeAgo, useLanguage, useT } from '../../i18n';
import { achievementDesc, achievementName, handName, lookName, speciesDesc, unlockLabel } from '../common/gameText';
import { animalName } from '../../i18n/names';

type Tab = 'xmas' | 'dex' | 'chars' | 'ach' | 'stats';
const TABS: Tab[] = ['xmas', 'dex', 'chars', 'ach', 'stats'];

export function CollectionScreen() {
  const lang = useLanguage();
  const t = useT();
  const setScreen = useGame((s) => s.setScreen);
  const toast = useGame((s) => s.toast);
  const p = useProfile();
  const level = levelFromXp(p.xp);
  // 刷新后回到同一个标签（圣诞收藏有记录时默认打开它）
  const xcCount = useCollection((s) => ownedAll(s.save).size);
  const [tab, setTabState] = useState<Tab>(() => {
    try {
      const saved = sessionStorage.getItem(COLLECTION_TAB_KEY) as Tab | null;
      if (saved && TABS.includes(saved)) return saved;
    } catch {
      /* 忽略 */
    }
    return useSeason.getState().active === 'christmas' ? 'xmas' : 'dex';
  });
  const setTab = (next: Tab) => {
    setTabState(next);
    try {
      sessionStorage.setItem(COLLECTION_TAB_KEY, next);
    } catch {
      /* 忽略 */
    }
  };
  const unlocked = SPECIES.filter((s) => isSpeciesUnlocked(s.id, level, p.achievements)).length;

  return (
    <div className="screen collection">
      <BackButton onClick={() => setScreen('home')} label={t('collection.screen.home')} />
      <div className="panel">
        <div style={{ padding: '18px 18px 0' }}>
          <div className="row wrap" style={{ marginBottom: 12 }}>
            <h2 className="grow">{t('collection.screen.title')}</h2>
            <div style={{ minWidth: 260 }}>
              <LevelBar />
            </div>
          </div>
          <Seg
            options={[
              { value: 'xmas', label: t('collection.screen.tab.xmas', { n: xcCount, total: TOTAL_ITEMS }) },
              { value: 'dex', label: t('collection.screen.tab.dex', { n: unlocked, total: SPECIES.length }) },
              { value: 'chars', label: t('collection.screen.tab.chars', { n: p.characters.length }) },
              { value: 'ach', label: t('collection.screen.tab.ach', { n: Object.keys(p.achievements).length, total: ACHIEVEMENTS.length }) },
              { value: 'stats', label: t('collection.screen.tab.stats') },
            ]}
            value={tab}
            onChange={setTab}
          />
        </div>
        <div style={{ padding: 18, overflowY: 'auto', flex: 1 }}>
          {tab === 'xmas' && <ChristmasCollection />}
          {tab === 'dex' && (
            <>
              {(['common', 'rare', 'epic', 'legendary'] as const).map((r) => (
                <div key={r} style={{ marginBottom: 18 }}>
                  <h3 style={{ color: RARITY_COLOR[r], marginBottom: 10 }}>{lookName('rarity', { id: r, name: RARITY_NAME[r] }, lang)}</h3>
                  <div className="dex-grid">
                    {SPECIES.filter((s) => s.rarity === r).map((s) => {
                      const ok = isSpeciesUnlocked(s.id, level, p.achievements);
                      return (
                        <div key={s.id} className={`dex-card ${ok ? '' : 'locked'}`} style={{ borderColor: ok ? RARITY_COLOR[r] + '88' : 'transparent' }}>
                          <div className="e">{s.emoji}</div>
                          <div style={{ fontWeight: 800 }}>{animalName(s.id, lang)}</div>
                          <div className="rar" style={{ color: RARITY_COLOR[r] }}>
                            {lookName('rarity', { id: r, name: RARITY_NAME[r] }, lang)}
                          </div>
                          <div className="desc">{ok ? speciesDesc(s.id, lang) : `🔒 ${unlockLabel(s.id, lang)}`}</div>
                          {ok && (
                            <div className="small gold" style={{ marginTop: 4 }}>
                              {t('collection.screen.speciesWins', { n: p.stats.speciesWins[s.id] ?? 0 })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
              <p className="small muted">{t('collection.screen.dexNote')}</p>
            </>
          )}

          {tab === 'chars' && (
            <>
              {p.characters.length === 0 && <p className="muted">{t('collection.screen.noChars')}</p>}
              {p.characters.map((c) => (
                <div className="member" key={c.id}>
                  <Avatar animal={c.animal} />
                  <div className="info">
                    <div className="name">{c.name}</div>
                    <div className="sub">
                      {animalName(c.animal.species, lang)} · {timeAgo(c.createdAt)}
                    </div>
                  </div>
                  <Btn
                    size="sm"
                    onClick={() => {
                      p.useCharacter(c.id);
                      toast(t('collection.screen.switched', { name: c.name }), 'success');
                    }}
                  >
                    {t('collection.screen.use')}
                  </Btn>
                  <Btn size="sm" kind="ghost" onClick={() => p.deleteCharacter(c.id)}>
                    {t('collection.screen.delete')}
                  </Btn>
                </div>
              ))}
              <Btn kind="pink" onClick={() => setScreen('creator')}>
                {t('collection.screen.openCreator')}
              </Btn>
            </>
          )}

          {tab === 'ach' &&
            ACHIEVEMENTS.map((a) => {
              const at = p.achievements[a.id];
              return (
                <div key={a.id} className={`ach ${at ? '' : 'locked'}`}>
                  <div className="i">{a.icon}</div>
                  <div className="grow">
                    <div style={{ fontWeight: 800 }}>{achievementName(a.id, lang)}</div>
                    <div className="small muted">{achievementDesc(a.id, lang)}</div>
                  </div>
                  <div className="small">{at ? <span className="gold">✔ {timeAgo(at)}</span> : <span className="muted">{t('collection.screen.notDone')}</span>}</div>
                </div>
              );
            })}

          {tab === 'stats' && (
            <>
              <div className="stat-grid" style={{ marginBottom: 18 }}>
                {[
                  [t('collection.screen.stat.hands'), p.stats.handsPlayed],
                  [t('collection.screen.stat.handsWon'), p.stats.handsWon],
                  [t('collection.screen.stat.winRate'), p.stats.handsPlayed ? Math.round((p.stats.handsWon / p.stats.handsPlayed) * 100) + '%' : '0%'],
                  [t('collection.screen.stat.streak'), p.stats.currentStreak],
                  [t('collection.screen.stat.bestStreak'), p.stats.bestStreak],
                  [t('collection.screen.stat.allInWins'), p.stats.allInWins],
                  [t('collection.screen.stat.biggestPot'), formatChips(p.stats.biggestPot)],
                  [t('collection.screen.stat.bestHand'), p.stats.bestHand >= 0 ? handName(p.stats.bestHand as HandCategory, lang) : '—'],
                  [t('collection.screen.stat.games'), p.stats.gamesPlayed],
                  [t('collection.screen.stat.titles'), p.stats.gamesWon],
                  [t('collection.screen.stat.online'), p.stats.onlineHands],
                  [t('collection.screen.stat.xp'), p.xp],
                ].map(([k, v]) => (
                  <div className="stat" key={k as string}>
                    <b>{v}</b>
                    <span>{k}</span>
                  </div>
                ))}
              </div>
              <BlackjackStatsGrid s={p.stats.blackjack} />
              <BaccaratStatsGrid s={p.stats.baccarat} />
              <SlotStatsGrid s={p.stats.slot} />
              <h3 style={{ marginBottom: 10 }}>{t('collection.screen.recent')}</h3>
              {p.recent.length === 0 && <p className="muted">{t('collection.screen.noRecent')}</p>}
              {p.recent.map((r, i) => (
                <div key={i} className="rank-row">
                  <div className="place">{r.place === 1 ? '🥇' : r.place === 2 ? '🥈' : r.place === 3 ? '🥉' : r.place}</div>
                  <div className="grow">
                    <div style={{ fontWeight: 700 }}>
                      {t('collection.screen.recentPlayers', { mode: t(r.mode === 'online' ? 'collection.screen.recentOnline' : 'collection.screen.recentAI'), n: r.players })}
                    </div>
                    <div className="small muted">
                      {t('collection.screen.recentLine', { hands: r.hands, chips: formatChips(r.chips), ago: timeAgo(r.time) })}
                    </div>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
