import { useEffect, useState } from 'react';
import { useGame } from '../../store/gameStore';
import { useSettings } from '../../store/settingsStore';
import { BLIND_OPTIONS, CHIP_OPTIONS, MAX_ROOM_PLAYERS } from '../../core/protocol';
import { ROOM_CODE_LENGTH } from '../../core/utils/random';
import { net } from '../../net/netClient';
import { BUILT_IN_SERVER } from '../../net/serverAddress';
import { BackButton, Btn, Seg, useBusy } from '../common/ui';
import { formatChips } from '../../utils/format';
import { enterOnEntryGesture } from '../../display/fullscreen';
import { DEFAULT_GAME_MODE, MODE_SUIT, ROOM_GAME_MODES, isHouseGame, isRoomGameMode, type GameMode } from '../../core/gameMode';
import { OnlineVirtualNote } from '../notice/GameNotice';
import { useLanguage, useT } from '../../i18n';
import { modeName } from '../common/gameText';

function ConnStatus() {
  const conn = useGame((s) => s.conn);
  const t = useT();
  // 免费服务器闲置后会休眠：连接超过几秒还没成功，告诉玩家正在唤醒
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (conn === 'connected') return setSlow(false);
    const t = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(t);
  }, [conn]);
  const cls = conn === 'connected' ? '' : 'off';
  const text = t(`online.conn.${conn}`);
  return (
    <div style={{ marginBottom: 14 }}>
      <div className="row small">
        <span className={`dot ${cls}`} />
        <span className="muted">{text}</span>
      </div>
      {slow && conn !== 'connected' && (
        <div className="small muted" style={{ marginTop: 6, lineHeight: 1.6 }}>
          {t('online.conn.waking')}
        </div>
      )}
    </div>
  );
}

export function OnlineScreen() {
  const setScreen = useGame((s) => s.setScreen);
  const tab = useGame((s) => s.onlineTab);
  const set = useGame((s) => s.set);
  const conn = useGame((s) => s.conn);
  const serverUrl = useSettings((s) => s.serverUrl);
  const t = useT();
  const lang = useLanguage();

  // 从扑克大厅的 21 点过来时默认 21 点
  // 老虎机没有在线房间：从老虎机进来时默认德州扑克
  const [gameMode, setGameMode] = useState<GameMode>(() => {
    const m = useGame.getState().hubMode;
    return isRoomGameMode(m) ? m : DEFAULT_GAME_MODE;
  });
  const bj = isHouseGame(gameMode);
  const [players, setPlayers] = useState(6);
  const [chips, setChips] = useState(1000);
  const [blinds, setBlinds] = useState(0);
  const [turn, setTurn] = useState(30);
  const [code, setCode] = useState('');

  // 在线页面需要连接：打开时连接；连接被主动断开（conn 回到 idle）时重新连接，避免按钮一直不可用
  useEffect(() => {
    if (conn === 'idle') net.connect();
  }, [conn]);

  // 防止连续点击创建多个房间 / 重复加入
  const [busy, markBusy] = useBusy();

  const create = () => {
    if (!markBusy()) return;
    enterOnEntryGesture();
    const [sb, bb] = BLIND_OPTIONS[blinds];
    net.updateProfile();
    net.createRoom({ gameMode, maxPlayers: players, startingChips: chips, smallBlind: sb, bigBlind: bb, turnSeconds: turn });
  };
  const join = () => {
    const c = code.trim().toUpperCase();
    if (c.length !== ROOM_CODE_LENGTH) {
      useGame.getState().toast(t('online.entry.codeLength', { n: ROOM_CODE_LENGTH }), 'error');
      return;
    }
    if (!markBusy()) return;
    enterOnEntryGesture();
    net.updateProfile();
    net.joinRoom(c);
  };

  return (
    <div className="screen side-screen">
      <BackButton onClick={() => setScreen('home')} label={t('common.home')} />
      <div className="panel side-panel">
        <div className="panel-head">
          <h2 className="grow">{t('online.entry.title')}</h2>
        </div>
        <ConnStatus />
        <OnlineVirtualNote />
        <div className="field">
          <Seg
            options={[
              { value: 'create', label: t('online.entry.tabCreate') },
              { value: 'join', label: t('online.entry.tabJoin') },
            ]}
            value={tab}
            onChange={(v) => set({ onlineTab: v })}
          />
        </div>

        {tab === 'create' ? (
          <>
            <div className="field">
              <label>{t('online.entry.mode')}</label>
              <Seg options={ROOM_GAME_MODES.map((m) => ({ value: m, label: `${MODE_SUIT[m]} ${modeName(m, lang)}` }))} value={gameMode} onChange={setGameMode} />
            </div>
            <div className="field">
              <label>{t('online.entry.players')}</label>
              <Seg options={Array.from({ length: MAX_ROOM_PLAYERS - 1 }, (_, i) => i + 2).map((n) => ({ value: n, label: n }))} value={players} onChange={setPlayers} />
            </div>
            <div className="field">
              <label>{t('online.entry.chips')}</label>
              <Seg options={CHIP_OPTIONS.map((c) => ({ value: c, label: formatChips(c) }))} value={chips} onChange={setChips} />
            </div>
            <div className="field">
              <label>{t(bj ? 'online.entry.minBet' : 'online.entry.blinds')}</label>
              <Seg options={BLIND_OPTIONS.map(([s, b], i) => ({ value: i, label: bj ? String(b) : `${s} / ${b}` }))} value={blinds} onChange={setBlinds} />
            </div>
            <div className="field">
              <label>{t('online.entry.turnTime')}</label>
              <Seg options={[15, 20, 30, 45, 60].map((n) => ({ value: n, label: t('online.entry.seconds', { n }) }))} value={turn} onChange={setTurn} />
            </div>
            <Btn kind="pink" size="lg" block onClick={create} disabled={conn !== 'connected' || busy}>
              {t('online.entry.create')}
            </Btn>
            <p className="small muted" style={{ lineHeight: 1.7 }}>
              <CreateHint n={ROOM_CODE_LENGTH} />
            </p>
          </>
        ) : (
          <>
            <div className="field">
              <label>{t('online.entry.code')}</label>
              <input
                className="input code-input"
                maxLength={ROOM_CODE_LENGTH}
                placeholder="ABCD12"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                onKeyDown={(e) => e.key === 'Enter' && join()}
                autoFocus
              />
            </div>
            <Btn kind="pink" size="lg" block onClick={join} disabled={conn !== 'connected' || busy}>
              {t('online.entry.join')}
            </Btn>
          </>
        )}

        <div className="grow" />
        <p className="small muted" style={{ lineHeight: 1.7, marginTop: 16 }}>
          {t('online.entry.server', { name: serverUrl || t(BUILT_IN_SERVER ? 'online.entry.serverOfficial' : 'online.entry.serverSite') })}
          <br />
          {t('online.entry.serverNote')}
        </p>
      </div>
    </div>
  );
}

/** “创建后会生成 6 位房间代码（例如 ABCD12）…”：示例代码保持金色粗体 */
function CreateHint({ n }: { n: number }) {
  const t = useT();
  const [before, after] = t('online.entry.createHint', { n, example: '\u0000' }).split('\u0000');
  return (
    <>
      {before}
      <b className="gold">ABCD12</b>
      {after}
    </>
  );
}
