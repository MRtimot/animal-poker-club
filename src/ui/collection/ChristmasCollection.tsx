// 🎁 圣诞收藏（CollectionUI）：进度、里程碑、展示柜、筛选 / 排序 / 搜索、物品格子、物品详情（预览、装备）、往年存档。
// 全部是装扮：每件物品都标明“纯装扮”，稀有度只代表收藏的难得程度，不代表任何胜率或派彩。
// 解锁是确定的进度（按这一季玩了多少），不是随机掉落，也不能购买。
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  CATEGORY_INFO,
  CHRISTMAS_COLLECTION,
  ITEM_BY_ID,
  MILESTONES,
  RARITY_INFO,
  RARITY_ORDER,
  completion,
  migrateCollection,
  progressOf,
  seasonCounters,
  snapshot,
  type CollectionCategory,
  type CollectionItem,
  type EquippedCosmetics,
} from '../../core/season/collection';
import { useCollection, ownedAll, collectedIn, equipped, TOTAL_ITEMS, ownerSave } from '../../store/collectionStore';
import { useSeason } from '../../store/seasonStore';
import { useProfile } from '../../store/profileStore';
import { useGame } from '../../store/gameStore';
import { SPECIES_MAP } from '../../core/player/profile';
import { isSpeciesUnlocked, levelFromXp } from '../../progress/progression';
import { CHIP_SKINS, TABLE_THEMES, isCardSkin, isChipSkin, isTableTheme } from '../../three/skins';
import { cardBackTexture } from '../../three/textures';
import { Avatar, Btn } from '../common/ui';
import { net } from '../../net/netClient';
import { sound } from '../../audio/sound';
import { defaultCollectionSort, goalPlace, nextGoal, unlockRatio } from '../../core/season/nextGoal';
import { useLanguage, useT } from '../../i18n';
import { categoryName, chipSkinName, collectionErrorText, conditionLabel, equippedTitleText, flairTitleName, itemDesc, itemName, rarityName, tableThemeName } from '../common/gameText';
import { animalName } from '../../i18n/names';

const CollectionViewer = lazy(() => import('./CollectionViewer'));

type Filter = 'ALL' | CollectionCategory;
type Sort = 'NEAR' | 'RARITY' | 'NEWEST' | 'COLLECTED' | 'LOCKED' | 'ALPHA';
const SORTS: Sort[] = ['NEAR', 'RARITY', 'NEWEST', 'COLLECTED', 'LOCKED', 'ALPHA'];
const SEL_KEY = 'apc-collection-selected';
/** 这次打开网页期间选过的排序（只在本标签页，不写进存档） */
const SORT_KEY = 'apc-collection-sort';

const stars = (r: CollectionItem['rarity']) => '★'.repeat(RARITY_INFO[r].stars);
const seasonYear = (key: string) => key.replace(/^christmas-/, '');

/** 装备槽（哪些类别可以装备到哪里） */
const SLOT_OF: Partial<Record<CollectionCategory, keyof EquippedCosmetics>> = { CARD_BACK: 'cardBack', CHIP: 'chip', TABLE: 'table', VFX: 'vfx', FRAME: 'frame', TITLE: 'title', EMOTE: 'emote' };

export function ChristmasCollection() {
  const lang = useLanguage();
  const t = useT();
  const save = useCollection((s) => s.save);
  const fresh = useCollection((s) => s.fresh);
  const season = useSeason();
  const stats = useProfile((s) => s.stats);
  const animal = useProfile((s) => s.animal);
  const current = season.active === 'christmas' ? season.key : null;
  const o = ownerSave(save);
  // 往年 + 今年（今年不在季节里时，最近的一季就是“存档”）
  const seasonKeys = useMemo(() => Object.keys(o.seasons).sort().reverse(), [o.seasons]);
  const viewKey = current ?? seasonKeys[0] ?? null;
  const collected = viewKey ? collectedIn(viewKey, save) : {};
  const owned = ownedAll(save);
  const eq = equipped(save);
  const count = Object.keys(collected).length;
  const pct = completion(count);
  const counters = useMemo(() => {
    const base = viewKey ? o.seasons[viewKey]?.baseline : null;
    return base ? seasonCounters(snapshot(stats), base) : null;
  }, [viewKey, o.seasons, stats]);

  // 打开圣诞收藏：一声柔和的铃（圣诞声音关闭时是普通的提示音）
  useEffect(() => sound.play('xmasOpen'), []);
  const [filter, setFilter] = useState<Filter>('ALL');
  // 默认排序：收集不到四分之一时“接近解锁优先”（新玩家第一屏先看到拿得到的东西），之后按稀有度；玩家选过就沿用
  const [sort, setSort] = useState<Sort>(() => {
    try {
      const v = sessionStorage.getItem(SORT_KEY) as Sort | null;
      if (v && SORTS.includes(v)) return v;
    } catch {
      /* 忽略 */
    }
    return defaultCollectionSort(count, TOTAL_ITEMS);
  });
  const pickSort = (v: Sort) => {
    setSort(v);
    try {
      sessionStorage.setItem(SORT_KEY, v);
    } catch {
      /* 忽略 */
    }
  };
  const collectedSet = useMemo(() => new Set(Object.keys(collected)), [collected]);
  // 下一个目标：只在圣诞季进行中显示（季节结束后进度不再增加）
  const goal = useMemo(() => (current && viewKey === current ? nextGoal(CHRISTMAS_COLLECTION.filter((x) => !owned.has(x.id)), collectedSet, counters) : null), [current, viewKey, owned, collectedSet, counters]);
  const goalWhere = goal ? goalPlace(goal.item.unlock) : null;
  const goPlay = () => {
    if (!goalWhere) return;
    const g = useGame.getState();
    sound.play('button');
    g.set(goalWhere.machine ? { hubMode: goalWhere.mode, slotPick: goalWhere.machine } : { hubMode: goalWhere.mode });
    g.setScreen(goalWhere.machine ? 'slots' : 'quick');
  };
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(SEL_KEY);
    } catch {
      return null;
    }
  });
  useEffect(() => {
    try {
      if (selected) sessionStorage.setItem(SEL_KEY, selected);
      else sessionStorage.removeItem(SEL_KEY);
    } catch {
      /* 忽略 */
    }
  }, [selected]);

  // 进度条从 0 动画到当前值
  const [shownPct, setShownPct] = useState(0);
  useEffect(() => {
    const timer = window.setTimeout(() => setShownPct(pct), 60);
    return () => window.clearTimeout(timer);
  }, [pct]);

  const items = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = CHRISTMAS_COLLECTION.filter((x) => (filter === 'ALL' || x.category === filter) && (!needle || `${x.name} ${itemName(x, 'en')} ${x.id} ${x.description} ${itemDesc(x, 'en')} ${CATEGORY_INFO[x.category].zh} ${categoryName(x.category, 'en')}`.toLowerCase().includes(needle)));
    const have = (x: CollectionItem) => (x.id in collected ? 1 : 0);
    const rar = (x: CollectionItem) => RARITY_ORDER.indexOf(x.rarity);
    const byName = (x: CollectionItem, y: CollectionItem) => (lang === 'zh-CN' ? x.name.localeCompare(y.name, 'zh') : itemName(x, lang).localeCompare(itemName(y, lang), 'en'));
    const near = (x: CollectionItem) => (counters && current ? unlockRatio(x, counters, collectedSet) : 0);
    return [...list].sort((a, b) => {
      switch (sort) {
        case 'NEAR':
          return have(b) - have(a) || (have(a) ? (collected[b.id] ?? -1) - (collected[a.id] ?? -1) : near(b) - near(a)) || rar(a) - rar(b) || byName(a, b);
        case 'RARITY':
          return rar(b) - rar(a) || byName(a, b);
        case 'NEWEST':
          return (collected[b.id] ?? -1) - (collected[a.id] ?? -1);
        case 'COLLECTED':
          return have(b) - have(a) || rar(b) - rar(a);
        case 'LOCKED':
          return have(a) - have(b) || rar(a) - rar(b);
        case 'ALPHA':
          return byName(a, b);
      }
    });
  }, [filter, sort, q, collected, collectedSet, counters, current, lang]);

  const sel = selected ? ITEM_BY_ID.get(selected) ?? null : null;
  const showcase = viewKey ? (o.seasons[viewKey]?.showcase ?? []) : [];
  const title = equippedTitleText(eq.title, lang);
  const frame = (() => {
    const fx = eq.frame ? ITEM_BY_ID.get(eq.frame)?.effect : undefined;
    return fx?.kind === 'frame' ? fx.frame : null;
  })();

  return (
    <div className="xc">
      {/* 顶部：季节、进度、里程碑 */}
      <section className="xc-head" aria-label={t('collection.xmas.progressLabel')}>
        <div className="xc-head-top">
          <div>
            <div className="xc-eyebrow">🎄 CHRISTMAS COLLECTION</div>
            <h3 className="xc-title">{t('collection.xmas.title')} {viewKey ? `· Christmas ${seasonYear(viewKey)}` : ''}</h3>
            <div className="xc-status">
              {t('collection.xmas.statusLabel')}<b>{t(current ? 'collection.xmas.live' : viewKey ? 'collection.xmas.archived' : 'collection.xmas.notStarted')}</b>{t('collection.xmas.cosmeticAll')}
            </div>
          </div>
          <div className="xc-count" aria-label={t('collection.xmas.countLabel', { n: count, total: TOTAL_ITEMS })}>
            <div className="xc-count-num">
              <b>{count}</b>
              <span>/ {TOTAL_ITEMS}</span>
            </div>
            <small>{t('collection.xmas.countPct', { pct })}</small>
          </div>
        </div>
        <div className="xc-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={t('collection.xmas.barLabel')}>
          <i style={{ width: `${shownPct}%` }} />
        </div>
        <div className="xc-milestones">
          {MILESTONES.map((m) => {
            const ok = pct >= m.pct;
            const id = `milestone-${m.pct}`;
            const msTitle = flairTitleName(m.title, lang);
            return (
              <button
                key={m.pct}
                type="button"
                className={`xc-ms${ok ? ' ok' : ''}${eq.title === id ? ' on' : ''}`}
                disabled={!ok}
                title={ok ? t('collection.xmas.msOn', { title: msTitle }) : t('collection.xmas.msOff', { pct: m.pct, title: msTitle })}
                onClick={() => {
                  if (eq.title === id) (useCollection.getState().unequip('title'), sound.play('xmasUnequip'));
                  else if (viewKey && !useCollection.getState().equipMilestone(m.pct, viewKey)) sound.play('xmasEquip');
                  // 称号改变后由收藏跟踪器重新发送玩家资料（在线时其他玩家看得到）
                }}
              >
                <b>{m.pct}%</b> {ok ? msTitle : '🔒'}
              </button>
            );
          })}
        </div>
      </section>

      {/* 下一个目标：最接近解锁的一件（只读当前进度） */}
      {goal && (
        <section className="xc-goal" aria-label={t('collection.xmas.nextGoal')}>
          {/* 和格子里一样：没解锁的物品不显示名字与图标（保留惊喜），只显示稀有度、条件与进度 */}
          <button type="button" className={`xc-goal-item r-${goal.item.rarity.toLowerCase()}`} onClick={() => setSelected(goal.item.id)} aria-label={t('collection.xmas.nextGoalView')}>
            <span className="xc-goal-icon" aria-hidden>
              🔒
            </span>
          </button>
          <div className="xc-goal-body">
            <div className="xc-goal-eyebrow">{t('collection.xmas.nextGoal')}</div>
            <b className="xc-goal-name">
              {t('collection.xmas.hidden')} <small style={{ color: RARITY_INFO[goal.item.rarity].color }}>
                {stars(goal.item.rarity)} {rarityName(goal.item.rarity, lang)} · {categoryName(goal.item.category, lang)}
              </small>
            </b>
            <div className="xc-goal-cond">{conditionLabel(goal.item.unlock, lang)}</div>
            <div className="xc-goal-bar" role="progressbar" aria-valuemin={0} aria-valuemax={goal.need} aria-valuenow={goal.done} aria-label={t('collection.xmas.goalProgress', { done: goal.done, need: goal.need })}>
              <i style={{ width: `${goal.need > 0 ? Math.round((goal.done / goal.need) * 100) : 100}%` }} />
            </div>
            <small className="xc-goal-num">
              {goal.done} / {goal.need}
            </small>
          </div>
          {goalWhere && (
            <Btn size="sm" className="xc-goal-go" onClick={goPlay}>
              {t('collection.xmas.goPlay')}
            </Btn>
          )}
        </section>
      )}

      {/* 展示柜 */}
      <section className="xc-showcase" aria-label={t('collection.xmas.showcase')}>
        <Avatar animal={animal} size="lg" frame={frame} />
        <div className="xc-show-body">
          <div className="xc-show-name">
            {animalName(animal.species, lang)}
            {title && <span className="flair-title">{title}</span>}
          </div>
          <div className="xc-show-items" aria-label={t('collection.xmas.featured')}>
            {showcase.length ? showcase.map((id) => <span key={id} title={(() => { const it = ITEM_BY_ID.get(id); return it ? itemName(it, lang) : undefined; })()}>{ITEM_BY_ID.get(id)?.icon}</span>) : <small className="muted">{t('collection.xmas.showcaseHint')}</small>}
          </div>
          <div className="xc-show-meta">
            {t('collection.xmas.showMeta', { n: count, total: TOTAL_ITEMS })}
          </div>
        </div>
      </section>

      {/* 筛选、排序、搜索 */}
      <div className="xc-tools">
        <input className="xc-search" type="search" placeholder={t('collection.xmas.search')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('collection.xmas.searchLabel')} />
        <select className="select xc-sort" value={sort} onChange={(e) => pickSort(e.target.value as Sort)} aria-label={t('collection.xmas.sortLabel')}>
          {SORTS.map((v) => (
            <option key={v} value={v}>
              {t(`collection.xmas.sort.${v}`)}
            </option>
          ))}
        </select>
      </div>
      <div className="xc-filters" role="tablist" aria-label={t('collection.xmas.categories')}>
        {(['ALL', ...(Object.keys(CATEGORY_INFO) as CollectionCategory[])] as Filter[]).map((f) => (
          <button key={f} type="button" role="tab" aria-selected={filter === f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
            {f === 'ALL' ? t('collection.xmas.all') : `${CATEGORY_INFO[f].icon} ${categoryName(f, lang)}`}
          </button>
        ))}
      </div>

      {/* 物品格子 */}
      <div className="xc-grid">
        {items.map((x) => {
          const have = x.id in collected || owned.has(x.id);
          const isNew = fresh.includes(x.id);
          return (
            <button
              key={x.id}
              type="button"
              className={`xc-card r-${x.rarity.toLowerCase()}${have ? '' : ' locked'}`}
              onClick={() => setSelected(x.id)}
              aria-label={have ? t('collection.xmas.cardHave', { name: itemName(x, lang), rarity: rarityName(x.rarity, lang) }) : t('collection.xmas.cardLocked', { category: categoryName(x.category, lang), rarity: rarityName(x.rarity, lang) })}
            >
              {isNew && <span className="xc-new">NEW</span>}
              <span className="xc-icon" aria-hidden>
                {have ? x.icon : '🔒'}
              </span>
              <span className="xc-name">{have ? itemName(x, lang) : t('collection.xmas.hidden')}</span>
              <span className="xc-rar" style={{ color: RARITY_INFO[x.rarity].color }}>
                {stars(x.rarity)} {rarityName(x.rarity, lang)}
              </span>
              <span className="xc-state">{t(have ? (isEquipped(x, eq, animal) ? 'collection.xmas.equipped' : 'collection.xmas.collected') : 'collection.xmas.locked')}</span>
            </button>
          );
        })}
        {!items.length && <div className="muted">{t('collection.xmas.none')}</div>}
      </div>

      <Archive keys={seasonKeys} current={current} />
      <CollectionDebug seasonKey={current} />

      {sel && <ItemDetail item={sel} have={sel.id in collected || owned.has(sel.id)} counters={counters} collectedSet={collectedSet} showcase={showcase} onClose={() => setSelected(null)} />}
    </div>
  );
}

function isEquipped(x: CollectionItem, eq: EquippedCosmetics, animal: ReturnType<typeof useProfile.getState>['animal']): boolean {
  const slot = SLOT_OF[x.category];
  if (slot) return eq[slot] === x.id;
  const fx = x.effect;
  if (fx.kind === 'animal') return animal.species === fx.species;
  if (fx.kind === 'outfit') return Object.entries(fx.patch).every(([k, v]) => k === 'outfitColor' || (animal as unknown as Record<string, unknown>)[k] === v);
  return false;
}

function ItemDetail({ item, have, counters, collectedSet, showcase, onClose }: { item: CollectionItem; have: boolean; counters: ReturnType<typeof seasonCounters> | null; collectedSet: Set<string>; showcase: string[]; onClose: () => void }) {
  const lang = useLanguage();
  const t = useT();
  const save = useCollection((s) => s.save);
  const animal = useProfile((s) => s.animal);
  const xp = useProfile((s) => s.xp);
  const achievements = useProfile((s) => s.achievements);
  const toast = useGame((s) => s.toast);
  const eq = equipped(save);
  const box = useRef<HTMLDivElement>(null);
  const [done, need] = counters ? progressOf(item.unlock, counters, collectedSet) : [0, 1];
  const on = isEquipped(item, eq, animal);
  const slot = SLOT_OF[item.category];
  const fx = item.effect;
  const speciesLocked = fx.kind === 'animal' && !isSpeciesUnlocked(fx.species, levelFromXp(xp), achievements);
  useEffect(() => {
    box.current?.focus();
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  const equip = () => {
    if (speciesLocked) return toast(t('collection.xmas.speciesLocked', { name: animalName((fx as { species: keyof typeof SPECIES_MAP }).species, lang) }), 'error');
    const err = useCollection.getState().equip(item.id);
    if (err) return toast(collectionErrorText(err, lang), 'error');
    sound.play('xmasEquip');
    net.updateProfile();
    toast(t('collection.xmas.equippedToast', { name: itemName(item, lang) }), 'success');
  };
  const inShow = showcase.includes(item.id);
  const toggleShow = () => {
    const next = inShow ? showcase.filter((x) => x !== item.id) : [...showcase, item.id];
    if (!inShow && showcase.length >= 6) return toast(t('collection.xmas.showcaseFull'), 'error');
    useCollection.getState().setShowcase(next);
  };

  return (
    <div className="xc-detail-backdrop" onClick={onClose}>
      <div ref={box} tabIndex={-1} className={`xc-detail r-${item.rarity.toLowerCase()}`} role="dialog" aria-modal="true" aria-labelledby="xc-detail-name" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="xc-close" onClick={onClose} aria-label={t('collection.xmas.close')}>
          ✕
        </button>
        <div className="xc-preview">{have ? <Preview item={item} /> : <span className="xc-big" aria-hidden>🔒</span>}</div>
        <div className="xc-info">
          <div className="xc-rar" style={{ color: RARITY_INFO[item.rarity].color }}>
            {stars(item.rarity)} {rarityName(item.rarity, lang)} · {CATEGORY_INFO[item.category].icon} {categoryName(item.category, lang)}
          </div>
          <h3 id="xc-detail-name">{have ? itemName(item, lang) : t('collection.xmas.hidden')}</h3>
          {have && <p>{itemDesc(item, lang)}</p>}
          <p className="xc-cosmetic">{t('collection.xmas.cosmetic')}</p>
          <div className="xc-req">
            <b>{t('collection.xmas.requirement')}</b>
            {conditionLabel(item.unlock, lang)}
            {!have && counters && (
              <span className="xc-req-p">
                {t('collection.xmas.reqProgress', { done: Math.min(done, need), need })}
              </span>
            )}
            {!counters && !have && <span className="xc-req-p">{t('collection.xmas.reqLater')}</span>}
          </div>
          <div className="xc-status">{t('collection.xmas.state', { state: t(have ? (on ? 'collection.xmas.equipped' : 'collection.xmas.collected') : 'collection.xmas.locked') })}</div>
          {have && (
            <div className="row wrap" style={{ gap: 8, marginTop: 10 }}>
              {(slot || fx.kind === 'animal' || fx.kind === 'outfit') &&
                (on && slot ? (
                  <Btn kind="ghost" onClick={() => (useCollection.getState().unequip(slot), sound.play('xmasUnequip'), net.updateProfile())}>
                    {t('collection.xmas.unequip')}
                  </Btn>
                ) : (
                  <Btn kind="gold" disabled={on} onClick={equip}>
                    {t(on ? 'collection.xmas.equipped' : 'collection.xmas.equip')}
                  </Btn>
                ))}
              {fx.kind === 'auto' && <span className="muted small">{t('collection.xmas.auto')}</span>}
              {fx.kind === 'emote' && <span className="muted small">{t('collection.xmas.emoteNote')}</span>}
              <Btn kind="ghost" onClick={toggleShow}>
                {t(inShow ? 'collection.xmas.showRemove' : 'collection.xmas.showAdd')}
              </Btn>
            </div>
          )}
          {speciesLocked && <p className="muted small">{t('collection.xmas.speciesNeedLevel')}</p>}
        </div>
      </div>
    </div>
  );
}

/** 预览：动物 / 装扮用 3D（按需加载），牌背显示真实的牌背图，筹码 / 牌桌显示颜色，其他显示大图标 */
function Preview({ item }: { item: CollectionItem }) {
  const lang = useLanguage();
  const t = useT();
  const fx = item.effect;
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (fx.kind !== 'cardBack' || !isCardSkin(fx.skin)) return;
    try {
      const img = cardBackTexture(fx.skin).image as HTMLCanvasElement;
      setUrl(img.toDataURL());
    } catch {
      setUrl(null);
    }
  }, [fx]);
  if (fx.kind === 'animal' || fx.kind === 'outfit' || fx.kind === 'emote')
    return (
      <Suspense fallback={<span className="xc-big">{item.icon}</span>}>
        <CollectionViewer effect={fx} />
      </Suspense>
    );
  if (fx.kind === 'cardBack') return url ? <img className="xc-cardback" src={url} alt={t('collection.xmas.cardBackAlt', { name: itemName(item, lang) })} /> : <span className="xc-big">{item.icon}</span>;
  if (fx.kind === 'chip' && isChipSkin(fx.skin)) {
    const skin = CHIP_SKINS[fx.skin];
    return (
      <div className="xc-chips" aria-label={t('collection.xmas.chipColors', { name: chipSkinName(fx.skin, lang) })}>
        {[1, 5, 25, 100, 500].map((v) => (
          <i key={v} style={{ background: skin.colors[v] ?? '#888' }} />
        ))}
      </div>
    );
  }
  if (fx.kind === 'table' && isTableTheme(fx.theme)) return <div className="xc-felt" style={{ background: `radial-gradient(circle at 50% 40%, ${TABLE_THEMES[fx.theme].felt}, #050505)`, borderColor: TABLE_THEMES[fx.theme].rail }} aria-label={t('collection.xmas.feltLabel', { name: tableThemeName(fx.theme, lang) })} />;
  if (fx.kind === 'frame') return <Avatar animal={useProfile.getState().animal} size="lg" frame={fx.frame} />;
  if (fx.kind === 'title') return <span className="flair-title big">{flairTitleName(fx.title, lang) || fx.title}</span>;
  if (fx.kind === 'vfx') return <span className="xc-big xc-vfx" style={{ color: fx.color, textShadow: `0 0 24px ${fx.color}` }}>{item.icon}</span>;
  return <span className="xc-big">{item.icon}</span>;
}

/** 往年的收藏（不会消失） */
function Archive({ keys, current }: { keys: string[]; current: string | null }) {
  const t = useT();
  const save = useCollection((s) => s.save);
  const past = keys.filter((k) => k !== current);
  if (!past.length) return null;
  return (
    <section className="xc-archive" aria-label={t('collection.xmas.archive')}>
      <h4>{t('collection.xmas.archiveTitle')}</h4>
      {past.map((k) => {
        const n = Object.keys(collectedIn(k, save)).length;
        const pct = completion(n);
        return (
          <div key={k} className="xc-arch-row">
            <b>Christmas {seasonYear(k)}</b>
            <span>
              {t('collection.xmas.archiveRow', { n, total: TOTAL_ITEMS, pct, ms: MILESTONES.filter((m) => pct >= m.pct).length, msTotal: MILESTONES.length })}
            </span>
          </div>
        );
      })}
    </section>
  );
}

/** 仅开发模式：收藏调试 */
function CollectionDebug({ seasonKey }: { seasonKey: string | null }) {
  const save = useCollection((s) => s.save);
  const [out, setOut] = useState('');
  if (!import.meta.env.DEV) return null;
  const o = ownerSave(save);
  const key = seasonKey ?? 'christmas-2026';
  const n = Object.keys(collectedIn(key, save)).length;
  return (
    <section className="xc-debug">
      <b>Christmas Collection Debug</b> · 总数 {TOTAL_ITEMS} · 已收集 {n} ({completion(n)}%) · 存档版本 {save.v} · 季节 {Object.keys(o.seasons).join(', ') || '—'} · 装备 {JSON.stringify(o.equipped)}
      <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
        <Btn
          size="sm"
          kind="ghost"
          onClick={() => {
            const next = CHRISTMAS_COLLECTION.find((x) => !(x.id in collectedIn(key, useCollection.getState().save)));
            if (next) useCollection.getState().debugUnlock(next.id, key);
          }}
        >
          解锁一件测试物品
        </Btn>
        <Btn size="sm" kind="ghost" onClick={() => useCollection.getState().debugReset()}>
          重置测试收藏
        </Btn>
        <Btn
          size="sm"
          kind="ghost"
          onClick={() => {
            const v0 = { seasons: { 'christmas-2026': { collected: ['xmas-hat-santa', 'not-a-real-item'], baseline: { plays: 3 } } } };
            const r = migrateCollection(v0);
            setOut(`迁移测试：v0 → v${r.v}，游客 ${Object.keys(r.owners.guest?.seasons['christmas-2026']?.collected ?? {}).join(', ')}`);
          }}
        >
          迁移测试
        </Btn>
      </div>
      {out && <div className="small">{out}</div>}
    </section>
  );
}
