import { useState } from 'react';
import { useGame } from '../../store/gameStore';
import { useSeasonCopy } from '../season/SeasonUI';
import { net } from '../../net/netClient';
import { session } from '../../net/session';
import { AIDifficulty, AIPersonality, PERSONALITIES } from '../../core/ai/ai';
import { Avatar, Btn, Modal, Seg, useBusy } from '../common/ui';
import { ChatPanel } from '../game/ChatPanel';
import { formatChips } from '../../utils/format';
import { useIsPC } from '../../utils/pc';
import { enterOnEntryGesture } from '../../display/fullscreen';
import { GAME_MODES, MODE_SUIT, ROOM_GAME_MODES, gameModeOf, isHouseGame } from '../../core/gameMode';
import { VirtualTag } from '../notice/GameNotice';
import { useLanguage, useT } from '../../i18n';
import { INTL_LOCALE } from '../../i18n/types';
import { seatName } from '../../i18n/names';
import { difficultyName, flairTitleName, modeName, personalityDesc, personalityName } from '../common/gameText';

export function RoomLobby() {
  const room = useGame((s) => s.room);
  const me = useGame((s) => s.playerId);
  const toast = useGame((s) => s.toast);
  const seasonCopy = useSeasonCopy();
  const t = useT();
  const lang = useLanguage();
  const [addOpen, setAddOpen] = useState(false);
  const [aiP, setAiP] = useState<AIPersonality>('smartCat');
  const [aiD, setAiD] = useState<AIDifficulty>('easy');
  const [confirmLeave, setConfirmLeave] = useState(false);
  // 电脑版顶栏显示房间状态（移动端顶栏保持原样）；自己的连接中断时如实显示，而不是看起来一切正常
  const pc = useIsPC();
  const conn = useGame((s) => s.conn);
  // 防止重复点击“开始游戏”（房间状态改变或出现错误时恢复）。Hook 必须在提前返回之前调用
  const [starting, markStarting] = useBusy(room?.status);
  if (!room) return null;

  const isHost = room.hostId === me;
  const mine = room.members.find((m) => m.id === me);
  const full = room.members.length >= room.settings.maxPlayers;
  const notReady = room.members.filter((m) => !m.isAI && !m.ready);
  const mode = gameModeOf(room.settings);
  const bj = isHouseGame(mode);
  const minPlayers = GAME_MODES[mode].minPlayers;
  const canStart = isHost && room.members.length >= minPlayers && notReady.length === 0;
  const humans = room.members.filter((m) => !m.isAI).length;
  // 玩家名字原样显示；AI 按当前语言显示英文名（与牌桌名牌相同的 seatName）
  const nameOf = (m: (typeof room.members)[number]) => seatName({ name: m.profile.name, isAI: m.isAI }, lang);
  const listSep = lang === 'zh-CN' ? '、' : ', ';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      toast(t('online.lobby.copied', { code: room.code }), 'success');
    } catch {
      toast(t('online.lobby.codeIs', { code: room.code }));
    }
  };

  return (
    <div className="screen side-screen lobby-screen">
      {/* 房间顶栏：返回 · 房间代码 · 人数 · 开始 / 准备 */}
      <header className="lbar">
        <button type="button" className="lbar-btn" aria-label={t('online.lobby.leave')} title={t('online.lobby.leave')} onClick={() => setConfirmLeave(true)}>
          <span aria-hidden>←</span>
          <span className="lbar-btn-text">{t('online.lobby.back')}</span>
        </button>
        <div className="lbar-center">
          <span className="lbar-cap">{t('online.lobby.room')}</span>
          <button type="button" className="lbar-code" onClick={copy} title={t('online.lobby.copyTip')} aria-label={t('online.lobby.copyLabel', { code: room.code })}>
            {room.code}
          </button>
          <span className="lbar-sep" aria-hidden />
          {pc && (
            <span className={`lbar-status ${conn !== 'connected' ? 'lost' : canStart ? 'ready' : ''}`} role="status">
              {conn !== 'connected'
                ? t('online.lobby.statusLost')
                : room.members.length < minPlayers
                  ? t('online.lobby.statusWaiting')
                  : notReady.length
                    ? t('online.lobby.statusNotReady', { n: notReady.length, count: notReady.length })
                    : t('online.lobby.statusReady')}
            </span>
          )}
          <span className="lbar-count" aria-label={t('online.lobby.count', { n: room.members.length, max: room.settings.maxPlayers })}>
            {/* 中文“3 / 6 名玩家”、英文“3 / 6 players”：数字加粗，其余文字来自词典 */}
            <b>{room.members.length}</b>
            {t('online.lobby.count', { n: '', max: room.settings.maxPlayers })}
            {humans < room.members.length && <small>{t('online.lobby.aiCount', { n: room.members.length - humans, count: room.members.length - humans })}</small>}
          </span>
        </div>
        <div className="lbar-right">
          {isHost ? (
            <Btn
              kind="pink"
              onClick={() => {
                if (!markStarting()) return;
                enterOnEntryGesture();
                net.startGame();
              }}
              disabled={!canStart || starting}
              title={canStart ? t('online.lobby.start') : room.members.length < minPlayers ? t('online.lobby.needPlayers', { n: minPlayers }) : t('online.lobby.someNotReady')}
            >
              {starting ? t('online.lobby.starting') : t('online.lobby.start')}
            </Btn>
          ) : (
            <Btn kind={mine?.ready ? 'ghost' : 'green'} onClick={() => net.ready(!mine?.ready)}>
              {mine?.ready ? t('online.lobby.unready') : t('online.lobby.ready')}
            </Btn>
          )}
        </div>
      </header>
      <ChatPanel side="left" />
      <div className="panel side-panel">
        <div className="panel-head">
          <div className="grow">
            <div className="small muted">{seasonCopy ? t('online.lobby.codeCaptionSeason', { room: seasonCopy.room }) : t('online.lobby.codeCaption')}</div>
            <div className="room-code" onClick={copy} style={{ cursor: 'pointer' }} title={t('online.lobby.copyShort')}>
              {room.code}
            </div>
          </div>
          <Btn kind="ghost" size="sm" onClick={copy}>
            {t('online.lobby.copy')}
          </Btn>
        </div>
        <div className="row wrap small muted" style={{ marginBottom: 14, gap: 6 }}>
          <span className="tag">👥 {room.members.length} / {room.settings.maxPlayers}</span>
          <span className="tag">🪙 {formatChips(room.settings.startingChips)}</span>
          <span className="tag">{bj ? t('online.lobby.minBetTag', { n: room.settings.bigBlind }) : t('online.lobby.blindsTag', { sb: room.settings.smallBlind, bb: room.settings.bigBlind })}</span>
          <span className="tag">⏱ {t('online.lobby.secondsTag', { n: room.settings.turnSeconds })}</span>
          {room.expiresAt ? (
            <span className="tag" title={t('online.lobby.keepTip')}>
              ⏳ {t('online.lobby.keepUntil', { time: new Date(room.expiresAt - net.serverOffset).toLocaleTimeString(INTL_LOCALE[lang], { hour: '2-digit', minute: '2-digit' }) })}
            </span>
          ) : null}
        </div>
        <VirtualTag compact className="lobby-virtual" />

        <div className="field lobby-mode">
          <label>{isHost ? t('online.lobby.modeLabel') : t('online.lobby.modeByHost')}</label>
          {isHost ? (
            <Seg options={ROOM_GAME_MODES.map((m) => ({ value: m, label: `${MODE_SUIT[m]} ${modeName(m, lang)}` }))} value={mode} onChange={(m) => m !== mode && net.setMode(m)} />
          ) : (
            <div className="tag">
              {/* 中文保留原来的“中文名 · 英文名”；英文只显示一次英文名（D4） */}
              {MODE_SUIT[mode]} {modeName(mode, lang)}
              {lang === 'zh-CN' ? ` · ${modeName(mode, 'en')}` : ''}
            </div>
          )}
        </div>

        <div style={{ flex: 1, overflowY: 'auto' }}>
          {room.members.map((m, i) => (
            <div className="member" key={m.id}>
              <Avatar animal={m.profile.animal} src={m.profile.avatar} frame={m.profile.flair?.frame} />
              <div className="info">
                <div className="name">
                  {nameOf(m)} {m.id === me && <span className="gold small">{t('online.lobby.you')}</span>}
                  {m.profile.flair?.title && flairTitleName(m.profile.flair.title, lang) && <span className="flair-title">{flairTitleName(m.profile.flair.title, lang)}</span>}
                </div>
                <div className="sub">
                  {!m.isAI && !m.connected && <span className="conn-lost">{t('online.lobby.connLost')}</span>}
                  {m.isHost
                    ? t('online.lobby.host')
                    : m.isAI
                      ? `${m.aiPersonality && PERSONALITIES[m.aiPersonality] ? personalityName(m.aiPersonality, lang) : 'AI'} · ${difficultyName(m.aiDifficulty ?? 'normal', lang)}`
                      : t('online.lobby.playerN', { n: i })}{' '}
                  · 🪙 {formatChips(m.chips)}
                </div>
              </div>
              <span className={`dot ${m.connected ? '' : 'warn'}`} title={m.connected ? t('online.lobby.online') : t('online.lobby.offlineTip')} />
              {m.isHost ? (
                <span className="tag host">{t('online.lobby.hostTag')}</span>
              ) : m.isAI ? (
                <span className="tag">AI</span>
              ) : m.ready ? (
                <span className="tag ready">{t('online.lobby.readyTag')}</span>
              ) : (
                <span className="tag wait">{t('online.lobby.waitTag')}</span>
              )}
              {isHost && m.id !== me && (
                <button className="icon-btn" style={{ width: 32, height: 32, fontSize: 14 }} title={t('online.lobby.remove')} aria-label={t('online.lobby.remove')} onClick={() => net.removeMember(m.id)}>
                  ✕
                </button>
              )}
            </div>
          ))}
          {Array.from({ length: room.settings.maxPlayers - room.members.length }, (_, i) => (
            <div className="member" key={'empty' + i} style={{ opacity: 0.45 }}>
              <div className="avatar">❔</div>
              <div className="info">
                <div className="name">{t('online.lobby.emptySeat')}</div>
              </div>
            </div>
          ))}
        </div>

        <div style={{ display: 'grid', gap: 10, marginTop: 12 }}>
          {isHost && (
            <Btn kind="ghost" block onClick={() => setAddOpen(true)} disabled={full}>
              {t('online.lobby.addAI')}
            </Btn>
          )}
          {isHost && !canStart && (
            <div className="small muted center">
              {room.members.length < minPlayers ? t('online.lobby.needPlayersAI', { n: minPlayers }) : t('online.lobby.waitingFor', { names: notReady.map(nameOf).join(listSep) })}
            </div>
          )}
          {!isHost && <div className="small muted center">{mine?.ready ? t('online.lobby.guestReady') : t('online.lobby.guestHint')}</div>}
          <Btn kind="ghost" size="sm" onClick={() => setConfirmLeave(true)}>
            {t('online.lobby.leave')}
          </Btn>
        </div>
      </div>

      {addOpen && (
        <Modal
          title={t('online.lobby.addAI')}
          onClose={() => setAddOpen(false)}
          actions={
            <>
              <Btn kind="ghost" onClick={() => setAddOpen(false)}>
                {t('common.cancel')}
              </Btn>
              <Btn
                onClick={() => {
                  net.addAI(aiP, aiD);
                  setAddOpen(false);
                }}
              >
                {t('online.lobby.add')}
              </Btn>
            </>
          }
        >
          <div className="field">
            <label>{t('online.lobby.personality')}</label>
            <Seg options={(Object.keys(PERSONALITIES) as AIPersonality[]).map((k) => ({ value: k, label: personalityName(k, lang) }))} value={aiP} onChange={setAiP} />
            <div className="small muted" style={{ marginTop: 6 }}>
              {personalityDesc(aiP, lang)}
            </div>
          </div>
          <div className="field">
            <label>{t('online.lobby.difficulty')}</label>
            <Seg options={(['easy', 'normal', 'hard', 'expert'] as AIDifficulty[]).map((d) => ({ value: d, label: difficultyName(d, lang) }))} value={aiD} onChange={setAiD} />
          </div>
          <div className="small muted">{t('online.lobby.aiNote')}</div>
        </Modal>
      )}
      {confirmLeave && (
        <Modal
          title={t('online.lobby.leaveTitle')}
          onClose={() => setConfirmLeave(false)}
          actions={
            <>
              <Btn kind="ghost" onClick={() => setConfirmLeave(false)}>
                {t('online.lobby.stay')}
              </Btn>
              <Btn kind="red" onClick={() => session.leave('online')}>
                {t('online.lobby.leaveConfirm')}
              </Btn>
            </>
          }
        >
          <p className="muted">
            {/* 与服务器一致：还有其他真人玩家时把房主交给他们；只剩自己（或只有 AI）时房间会关闭 */}
            {isHost ? (humans > 1 ? t('online.lobby.leaveHostHandover') : t('online.lobby.leaveHostClose')) : t('online.lobby.leaveGuest')}
          </p>
        </Modal>
      )}
    </div>
  );
}
