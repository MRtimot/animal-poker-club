import { useEffect, useMemo, useRef, useState } from 'react';
import { useGame } from '../../store/gameStore';
import { ITEM_BY_ID } from '../../core/season/collection';
import { useCollection, ownedAll, equipped } from '../../store/collectionStore';
import { XMAS_EMOTE_BY_EMOJI } from '../../core/season/christmasEmotes';
import { useSettings } from '../../store/settingsStore';
import { localizeDialogue, useDialoguePacks } from '../../i18n/dialogue';
import { useLanguage, useT } from '../../i18n';
import { CHRISTMAS_EMOTES, EMOTES, QUICK_CHATS } from '../../core/protocol';
import { useSeason } from '../../store/seasonStore';
import { session } from '../../net/session';
import { sound } from '../../audio/sound';
import { isPC } from '../../utils/pc';
import { systemChatText } from '../common/systemChat';
import { QUICK_CHAT_KEYS, quickChatText } from '../common/gameText';
import { dealerName, seatName } from '../../i18n/names';
import { DEALER_ID } from '../../core/blackjack/types';
import type { Language } from '../../i18n';


const NAME_COLORS = ['#ffb36b', '#5fe1ff', '#ff8cc4', '#9ff0b8', '#d6a8ff', '#ffe08a', '#8ab8ff', '#ff9a9a'];
function colorFor(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return NAME_COLORS[h % NAME_COLORS.length];
}

function isNarrow() {
  return typeof window !== 'undefined' && window.innerWidth <= 900;
}

/** 聊天窗口：文字、快捷消息、表情 */
export function ChatPanel({ side = 'right' }: { side?: 'left' | 'right' }) {
  const chat = useGame((s) => s.chat);
  const me = useGame((s) => s.playerId);
  // 英文台词包按需下载：下载完成后重新取句子（之前跳过的台词也会出现）
  useDialoguePacks((s) => s.version);
  const profanity = useSettings((s) => s.profanity);
  const lang = useLanguage();
  const t = useT();
  const xmas = useSeason((s) => s.active === 'christmas');
  // 圣诞表情：在圣诞收藏里解锁后才出现在表情栏
  const collectionSave = useCollection((s) => s.save);
  const ownedEmotes = useMemo(
    () =>
      new Set(
        [...ownedAll(collectionSave)].flatMap((id) => {
          const fx = ITEM_BY_ID.get(id)?.effect;
          return fx?.kind === 'emote' ? [fx.emoji] : [];
        }),
      ),
    [collectionSave],
  );
  // 装备的圣诞表情排在第一个；圣诞表情各有冷却（连点不会刷屏，也不会让动物一直重复同一个动作）
  const equippedEmote = useCollection((st) => equipped(st.save).emote);
  const emoteBar = useMemo(() => {
    const list = EMOTES.filter((e) => !CHRISTMAS_EMOTES.includes(e) || (xmas && ownedEmotes.has(e)));
    const fav = equippedEmote ? (ITEM_BY_ID.get(equippedEmote)?.effect as { emoji?: string } | undefined)?.emoji : undefined;
    return fav && list.includes(fav) ? [fav, ...list.filter((e) => e !== fav)] : list;
  }, [xmas, ownedEmotes, equippedEmote]);
  const emoteSent = useRef(new Map<string, number>());
  const sendEmote = (e: string) => {
    const cd = XMAS_EMOTE_BY_EMOJI.get(e)?.cooldownMs ?? 0;
    const now = performance.now();
    if (cd && now - (emoteSent.current.get(e) ?? -1e9) < cd) return;
    emoteSent.current.set(e, now);
    session.emote(e);
  };
  // 默认展开：电脑版在 1600 宽以上才展开（更窄时会挡住右侧座位）；其他设备保持原来的规则
  const [open, setOpen] = useState(typeof window !== 'undefined' && window.innerWidth > (side === 'left' ? 1400 : isPC() ? 1599 : 1280));
  const [text, setText] = useState('');
  // 记住看过的最后一条消息（不能用条数：聊天最多保留 80 条，满了以后条数不再变化，未读数会一直是 0）
  const [seenId, setSeenId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) setSeenId(chat.at(-1)?.id ?? null);
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat, open]);

  const unread = chat.length - 1 - (seenId ? chat.findIndex((m) => m.id === seenId) : -1);
  const send = () => {
    if (!text.trim()) return;
    session.chat(text);
    setText('');
  };
  // 靠左时避开横屏手机一侧的挖孔 / 圆角（安全区为 0 时与原来的 14px / 70px 相同，电脑版不变）
  const sideStyle = side === 'left' ? { left: 'calc(14px + var(--safe-left))', right: 'auto' } : undefined;

  if (!open) {
    return (
      <div className="chat-fab" style={side === 'left' && !isNarrow() ? { left: 'calc(14px + var(--safe-left))', right: 'auto', top: 'calc(70px + var(--safe-top))', bottom: 'auto' } : undefined}>
        <button
          className="icon-btn"
          style={{ position: 'relative', width: 52, height: 52, fontSize: 24 }}
          onClick={() => {
            sound.play('button');
            setOpen(true);
          }}
          title={t('table.chat.title')}
        >
          💬
          {unread > 0 && <span className="unread">{unread > 99 ? '99+' : unread}</span>}
        </button>
      </div>
    );
  }

  return (
    <div className="chat-panel panel" style={isNarrow() ? undefined : (sideStyle as any)}>
      <div className="chat-head">
        <span>{t('table.chat.head')}</span>
        <button className="icon-btn" style={{ width: 30, height: 30, fontSize: 14 }} onClick={() => setOpen(false)} title={t('table.chat.collapse')}>
          ✕
        </button>
      </div>
      <div className="chat-list" ref={listRef}>
        {chat.length === 0 && <div className="chat-msg system">{t('table.chat.empty')}</div>}
        {chat.map((m) => {
          // 角色台词按当前语言显示；当前语言还没有这一句时不列出（不显示中文台词，D3）
          const line = m.dialogue ? localizeDialogue(m.dialogue, m.text, lang, profanity) : quickChatText(m.text, lang);
          if (line === null) return null;
          return m.kind === 'system' ? (
            <div key={m.id} className="chat-msg system">
              {systemChatText(m.text, lang, m.sys)}
            </div>
          ) : (
            <div key={m.id} className={`chat-msg ${m.kind}`}>
              <span className="who" style={{ color: m.from === me ? '#5fe1ff' : colorFor(m.from) }}>
                {chatName(m, lang)}
                {m.from === me ? t('table.hud.youMark') : ''}:
              </span>
              <span className="txt">{line}</span>
            </div>
          );
        })}
      </div>
      <div className="quick-chats">
        {/* 显示自己的语言，发出简体中文原文（QUICK_CHATS）：其他玩家按各自的语言看到同一句话，AI 的反应不受语言影响 */}
        {QUICK_CHAT_KEYS.map((k, i) => (
          <button key={k} onClick={() => session.chat(QUICK_CHATS[i])}>
            {t(k)}
          </button>
        ))}
      </div>
      <div className="emotes">
        {emoteBar.map((e) => (
          <button key={e} onClick={() => sendEmote(e)} title={(lang === 'zh-CN' && XMAS_EMOTE_BY_EMOJI.get(e)?.name) || t('table.chat.emote')}>
            {e}
          </button>
        ))}
      </div>
      <div className="chat-input">
        <input
          className="input"
          value={text}
          maxLength={100}
          placeholder={t('table.chat.placeholder')}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') send();
          }}
        />
        <button className="btn btn-sm" onClick={send}>
          {t('table.chat.send')}
        </button>
      </div>
    </div>
  );
}

/** 聊天记录里的名字：和座位名牌一样（AI / 庄家的名字按当前语言；真人玩家的名字原样；已经离开的按真人处理） */
function chatName(m: { from: string; name: string }, lang: Language): string {
  const g = useGame.getState();
  if (m.from === DEALER_ID) {
    const d = (g.bj ?? g.bac)?.dealer.profile;
    return d ? dealerName(m.name, d.animal.species, lang) : m.name;
  }
  const p = (g.view ?? g.bj ?? g.bac)?.players.find((x) => x.id === m.from);
  return seatName({ name: m.name, isAI: p?.isAI ?? false }, lang);
}
