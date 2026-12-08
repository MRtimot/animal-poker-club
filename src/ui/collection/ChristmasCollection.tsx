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
  conditionText,
  migrateCollection,
  progressOf,
  seasonCounters,
  snapshot,
  titleText,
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
import { useLanguage } from '../../i18n';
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
    const t = window.setTimeout(() => setShownPct(pct), 60);
    return () => window.clearTimeout(t);
  }, [pct]);

  const items = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = CHRISTMAS_COLLECTION.filter((x) => (filter === 'ALL' || x.category === filter) && (!needle || `${x.name} ${x.id} ${x.description} ${CATEGORY_INFO[x.category].zh}`.toLowerCase().includes(needle)));
    const have = (x: CollectionItem) => (x.id in collected ? 1 : 0);
    const rar = (x: CollectionItem) => RARITY_ORDER.indexOf(x.rarity);
    const near = (x: CollectionItem) => (counters && current ? unlockRatio(x, counters, collectedSet) : 0);
    return [...list].sort((a, b) => {
      switch (sort) {
        case 'NEAR':
          return have(b) - have(a) || (have(a) ? (collected[b.id] ?? -1) - (collected[a.id] ?? -1) : near(b) - near(a)) || rar(a) - rar(b) || a.name.localeCompare(b.name, 'zh');
        case 'RARITY':
          return rar(b) - rar(a) || a.name.localeCompare(b.name, 'zh');
        case 'NEWEST':
          return (collected[b.id] ?? -1) - (collected[a.id] ?? -1);
        case 'COLLECTED':
          return have(b) - have(a) || rar(b) - rar(a);
        case 'LOCKED':
          return have(a) - have(b) || rar(a) - rar(b);
        case 'ALPHA':
          return a.name.localeCompare(b.name, 'zh');
      }
    });
  }, [filter, sort, q, collected, collectedSet, counters, current]);

  const sel = selected ? ITEM_BY_ID.get(selected) ?? null : null;
  const showcase = viewKey ? (o.seasons[viewKey]?.showcase ?? []) : [];
  const title = titleText(eq.title);
  const frame = (() => {
    const fx = eq.frame ? ITEM_BY_ID.get(eq.frame)?.effect : undefined;
    return fx?.kind === 'frame' ? fx.frame : null;
  })();

  return (
    <div className="xc">
      {/* 顶部：季节、进度、里程碑 */}
      <section className="xc-head" aria-label="圣诞收藏进度">
        <div className="xc-head-top">
          <div>
            <div className="xc-eyebrow">🎄 CHRISTMAS COLLECTION</div>
            <h3 className="xc-title">圣诞收藏 {viewKey ? `· Christmas ${seasonYear(viewKey)}` : ''}</h3>
            <div className="xc-status">
              季节状态：<b>{current ? '进行中' : viewKey ? '已存档（ARCHIVED）' : '还没有开始'}</b> · 全部是纯装扮，不影响任何结果
            </div>
          </div>
          <div className="xc-count" aria-label={`已收集 ${count} / ${TOTAL_ITEMS}`}>
            <div className="xc-count-num">
              <b>{count}</b>
              <span>/ {TOTAL_ITEMS}</span>
            </div>
            <small>已收集 · {pct}%</small>
          </div>
        </div>
        <div className="xc-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="收藏进度">
          <i style={{ width: `${shownPct}%` }} />
        </div>
        <div className="xc-milestones">
          {MILESTONES.map((m) => {
            const ok = pct >= m.pct;
            const id = `milestone-${m.pct}`;
            return (
              <button
                key={m.pct}
                type="button"
                className={`xc-ms${ok ? ' ok' : ''}${eq.title === id ? ' on' : ''}`}
                disabled={!ok}
                title={ok ? `称号「${m.title}」：点击装备 / 取下` : `收藏达到 ${m.pct}% 解锁称号「${m.title}」`}
                onClick={() => {
                  if (eq.title === id) (useCollection.getState().unequip('title'), sound.play('xmasUnequip'));
                  else if (viewKey && !useCollection.getState().equipMilestone(m.pct, viewKey)) sound.play('xmasEquip');
                  // 称号改变后由收藏跟踪器重新发送玩家资料（在线时其他玩家看得到）
                }}
              >
                <b>{m.pct}%</b> {ok ? m.title : '🔒'}
              </button>
            );
          })}
        </div>
      </section>

      {/* 下一个目标：最接近解锁的一件（只读当前进度） */}
      {goal && (
        <section className="xc-goal" aria-label="下一个目标">
          {/* 和格子里一样：没解锁的物品不显示名字与图标（保留惊喜），只显示稀有度、条件与进度 */}
          <button type="button" className={`xc-goal-item r-${goal.item.rarity.toLowerCase()}`} onClick={() => setSelected(goal.item.id)} aria-label="查看下一个目标的解锁条件">
            <span className="xc-goal-icon" aria-hidden>
              🔒
            </span>
          </button>
          <div className="xc-goal-body">
            <div className="xc-goal-eyebrow">下一个目标</div>
            <b className="xc-goal-name">
              ？？？ <small style={{ color: RARITY_INFO[goal.item.rarity].color }}>
                {stars(goal.item.rarity)} {RARITY_INFO[goal.item.rarity].zh} · {CATEGORY_INFO[goal.item.category].zh}
              </small>
            </b>
            <div className="xc-goal-cond">{conditionText(goal.item.unlock)}</div>
            <div className="xc-goal-bar" role="progressbar" aria-valuemin={0} aria-valuemax={goal.need} aria-valuenow={goal.done} aria-label={`进度 ${goal.done} / ${goal.need}`}>
              <i style={{ width: `${goal.need > 0 ? Math.round((goal.done / goal.need) * 100) : 100}%` }} />
            </div>
            <small className="xc-goal-num">
              {goal.done} / {goal.need}
            </small>
          </div>
          {goalWhere && (
            <Btn size="sm" className="xc-goal-go" onClick={goPlay}>
              去玩 →
            </Btn>
          )}
        </section>
      )}

      {/* 展示柜 */}
      <section className="xc-showcase" aria-label="我的圣诞展示柜">
        <Avatar animal={animal} size="lg" frame={frame} />
        <div className="xc-show-body">
          <div className="xc-show-name">
            {animalName(animal.species, lang)}
            {title && <span className="flair-title">{title}</span>}
          </div>
          <div className="xc-show-items" aria-label="精选物品">
            {showcase.length ? showcase.map((id) => <span key={id} title={ITEM_BY_ID.get(id)?.name}>{ITEM_BY_ID.get(id)?.icon}</span>) : <small className="muted">在物品详情里“加入展示柜”（最多 6 件）</small>}
          </div>
          <div className="xc-show-meta">
            {count} / {TOTAL_ITEMS} 已收集
          </div>
        </div>
      </section>

      {/* 筛选、排序、搜索 */}
      <div className="xc-tools">
        <input className="xc-search" type="search" placeholder="搜索物品（如 lion、雪）" value={q} onChange={(e) => setQ(e.target.value)} aria-label="搜索圣诞物品" />
        <select className="select xc-sort" value={sort} onChange={(e) => pickSort(e.target.value as Sort)} aria-label="排序">
          <option value="NEAR">接近解锁优先</option>
          <option value="RARITY">按稀有度</option>
          <option value="NEWEST">最新收集</option>
          <option value="COLLECTED">已收集优先</option>
          <option value="LOCKED">未解锁优先</option>
          <option value="ALPHA">按名称</option>
        </select>
      </div>
      <div className="xc-filters" role="tablist" aria-label="类别">
        {(['ALL', ...(Object.keys(CATEGORY_INFO) as CollectionCategory[])] as Filter[]).map((f) => (
          <button key={f} type="button" role="tab" aria-selected={filter === f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
            {f === 'ALL' ? '全部' : `${CATEGORY_INFO[f].icon} ${CATEGORY_INFO[f].zh}`}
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
              aria-label={have ? `${x.name}，${RARITY_INFO[x.rarity].zh}，已收集` : `未解锁的${CATEGORY_INFO[x.category].zh}，${RARITY_INFO[x.rarity].zh}`}
            >
              {isNew && <span className="xc-new">NEW</span>}
              <span className="xc-icon" aria-hidden>
                {have ? x.icon : '🔒'}
              </span>
              <span className="xc-name">{have ? x.name : '？？？'}</span>
              <span className="xc-rar" style={{ color: RARITY_INFO[x.rarity].color }}>
                {stars(x.rarity)} {RARITY_INFO[x.rarity].zh}
              </span>
              <span className="xc-state">{have ? (isEquipped(x, eq, animal) ? '已装备' : '已收集') : '未解锁'}</span>
            </button>
          );
        })}
        {!items.length && <div className="muted">没有找到符合的物品</div>}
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
    if (speciesLocked) return toast(`先按等级解锁「${SPECIES_MAP[(fx as { species: keyof typeof SPECIES_MAP }).species].name}」这种动物`, 'error');
    const err = useCollection.getState().equip(item.id);
    if (err) return toast(err, 'error');
    sound.play('xmasEquip');
    net.updateProfile();
    toast(`已装备「${item.name}」`, 'success');
  };
  const inShow = showcase.includes(item.id);
  const toggleShow = () => {
    const next = inShow ? showcase.filter((x) => x !== item.id) : [...showcase, item.id];
    if (!inShow && showcase.length >= 6) return toast('展示柜最多 6 件', 'error');
    useCollection.getState().setShowcase(next);
  };

  return (
    <div className="xc-detail-backdrop" onClick={onClose}>
      <div ref={box} tabIndex={-1} className={`xc-detail r-${item.rarity.toLowerCase()}`} role="dialog" aria-modal="true" aria-labelledby="xc-detail-name" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="xc-close" onClick={onClose} aria-label="关闭">
          ✕
        </button>
        <div className="xc-preview">{have ? <Preview item={item} /> : <span className="xc-big" aria-hidden>🔒</span>}</div>
        <div className="xc-info">
          <div className="xc-rar" style={{ color: RARITY_INFO[item.rarity].color }}>
            {stars(item.rarity)} {RARITY_INFO[item.rarity].zh} · {CATEGORY_INFO[item.category].icon} {CATEGORY_INFO[item.category].zh}
          </div>
          <h3 id="xc-detail-name">{have ? item.name : '？？？'}</h3>
          {have && <p>{item.description}</p>}
          <p className="xc-cosmetic">纯装扮（COSMETIC ONLY）：不影响随机数、胜率、派彩或任何规则。</p>
          <div className="xc-req">
            <b>解锁条件：</b>
            {conditionText(item.unlock)}
            {!have && counters && (
              <span className="xc-req-p">
                （{Math.min(done, need)} / {need}）
              </span>
            )}
            {!counters && !have && <span className="xc-req-p">（圣诞季开始后计算）</span>}
          </div>
          <div className="xc-status">状态：{have ? (on ? '已装备' : '已收集') : '未解锁'}</div>
          {have && (
            <div className="row wrap" style={{ gap: 8, marginTop: 10 }}>
              {(slot || fx.kind === 'animal' || fx.kind === 'outfit') &&
                (on && slot ? (
                  <Btn kind="ghost" onClick={() => (useCollection.getState().unequip(slot), sound.play('xmasUnequip'), net.updateProfile())}>
                    取下
                  </Btn>
                ) : (
                  <Btn kind="gold" disabled={on} onClick={equip}>
                    {on ? '已装备' : '装备'}
                  </Btn>
                ))}
              {fx.kind === 'auto' && <span className="muted small">圣诞季在这台机器自动使用</span>}
              {fx.kind === 'emote' && <span className="muted small">已出现在牌桌的表情栏里；装备后排在第一个，并可在动物创建器里预览</span>}
              <Btn kind="ghost" onClick={toggleShow}>
                {inShow ? '移出展示柜' : '加入展示柜'}
              </Btn>
            </div>
          )}
          {speciesLocked && <p className="muted small">这种动物还需要按等级解锁；解锁之后就可以装备。</p>}
        </div>
      </div>
    </div>
  );
}

/** 预览：动物 / 装扮用 3D（按需加载），牌背显示真实的牌背图，筹码 / 牌桌显示颜色，其他显示大图标 */
function Preview({ item }: { item: CollectionItem }) {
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
  if (fx.kind === 'cardBack') return url ? <img className="xc-cardback" src={url} alt={`${item.name}的牌背`} /> : <span className="xc-big">{item.icon}</span>;
  if (fx.kind === 'chip' && isChipSkin(fx.skin)) {
    const skin = CHIP_SKINS[fx.skin];
    return (
      <div className="xc-chips" aria-label={`${skin.name}的颜色`}>
        {[1, 5, 25, 100, 500].map((v) => (
          <i key={v} style={{ background: skin.colors[v] ?? '#888' }} />
        ))}
      </div>
    );
  }
  if (fx.kind === 'table' && isTableTheme(fx.theme)) return <div className="xc-felt" style={{ background: `radial-gradient(circle at 50% 40%, ${TABLE_THEMES[fx.theme].felt}, #050505)`, borderColor: TABLE_THEMES[fx.theme].rail }} aria-label={`${TABLE_THEMES[fx.theme].name}的桌布`} />;
  if (fx.kind === 'frame') return <Avatar animal={useProfile.getState().animal} size="lg" frame={fx.frame} />;
  if (fx.kind === 'title') return <span className="flair-title big">{fx.title}</span>;
  if (fx.kind === 'vfx') return <span className="xc-big xc-vfx" style={{ color: fx.color, textShadow: `0 0 24px ${fx.color}` }}>{item.icon}</span>;
  return <span className="xc-big">{item.icon}</span>;
}

/** 往年的收藏（不会消失） */
function Archive({ keys, current }: { keys: string[]; current: string | null }) {
  const save = useCollection((s) => s.save);
  const past = keys.filter((k) => k !== current);
  if (!past.length) return null;
  return (
    <section className="xc-archive" aria-label="往年的圣诞收藏">
      <h4>📚 季节存档</h4>
      {past.map((k) => {
        const n = Object.keys(collectedIn(k, save)).length;
        const pct = completion(n);
        return (
          <div key={k} className="xc-arch-row">
            <b>Christmas {seasonYear(k)}</b>
            <span>
              {n} / {TOTAL_ITEMS} · {pct}% · 里程碑 {MILESTONES.filter((m) => pct >= m.pct).length} / {MILESTONES.length}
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
