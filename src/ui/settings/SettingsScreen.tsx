import { useEffect, useRef, useState } from 'react';
import { QUALITY_NAME, Quality, ROOM_NAME, RoomTheme, useSettings } from '../../store/settingsStore';
import { useGame } from '../../store/gameStore';
import { useProfile } from '../../store/profileStore';
import { SaveError, applySave, exportSave, parseSave, readFileText, type SaveFile } from '../../save/saveFile';
import { levelFromXp } from '../../progress/progression';
import { useAccount } from '../../store/accountStore';
import { BackButton, Btn, Modal, Seg } from '../common/ui';
import { useConsent } from '../../privacy/consent';
import { useIsPC } from '../../utils/pc';
import { net } from '../../net/netClient';
import { voice } from '../../audio/voice';
import { DisplaySettings } from '../common/FullscreenUI';
import { PROFANITY_LEVELS, PROFANITY_NAME } from '../../core/character/profanity';
import type { SeasonPreference } from '../../core/season/season';
import { useSeason } from '../../store/seasonStore';
import { appVersion, bugReportUrl, diagnosticsText, feedbackUrl, type DiagnosticsInput } from '../../utils/diagnostics';
import { useLanguage, useT } from '../../i18n';
import { LanguageSwitch } from '../common/LanguageSwitch';

/** iPhone / iPad（包括“桌面版网站”模式的 iPad） */
const IS_IOS = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

export function QuickSettings() {
  const s = useSettings();
  const seasonActive = useSeason((x) => x.active);
  const slider = (label: string, key: 'musicVolume' | 'sfxVolume' | 'ambientVolume' | 'cineVolume' | 'uiVolume') => (
    <div className="field">
      <label>
        {label}：{Math.round(s[key] * 100)}%
      </label>
      <input className="range" type="range" min={0} max={1} step={0.05} value={s[key]} onChange={(e) => s.set({ [key]: Number(e.target.value) } as any)} />
    </div>
  );
  return (
    <>
      <div className="field">
        <label>扑克房间</label>
        <Seg options={(Object.keys(ROOM_NAME) as RoomTheme[]).map((r) => ({ value: r, label: ROOM_NAME[r] }))} value={s.room} onChange={(r) => s.set({ room: r })} />
        <div className="small muted" style={{ marginTop: 6 }}>
          豪华会所：木材、皮革与吧台 · 夜景高层：落地窗外的城市夜景 · 森林小屋：壁炉与窗外森林
        </div>
      </div>
      <div className="field">
        <label>节日主题：{seasonActive === 'christmas' ? '🎄 圣诞季（进行中）' : '默认'}</label>
        <Seg
          options={[
            { value: 'auto', label: '自动' },
            { value: 'on', label: '一直开' },
            { value: 'off', label: '关闭' },
          ]}
          value={s.seasonTheme}
          onChange={(v) => s.set({ seasonTheme: v as SeasonPreference })}
        />
        <p className="muted small">自动：圣诞季（12 月 1 日 – 1 月 6 日，马来西亚时间）自动换上雪景、圣诞树、圣诞音乐与装扮。只改变外观、声音与台词，不影响牌局。</p>
      </div>
      <label className="toggle">
        <span>节日季下雪动画</span>
        <input type="checkbox" checked={s.snowEffects} onChange={(e) => s.set({ snowEffects: e.target.checked })} />
      </label>
      <div className="field">
        <label>节日环境特效</label>
        <Seg
          options={[
            { value: 'full', label: '完整' },
            { value: 'calm', label: '简化' },
          ]}
          value={s.seasonFx}
          onChange={(v) => s.set({ seasonFx: v as 'full' | 'calm' })}
        />
        <p className="muted small">简化：没有雾，圣诞灯不闪烁、不同步闪光，雪更少。节日主题与装饰仍然保留。</p>
      </div>
      <div className="field">
        <label>画质</label>
        <Seg options={(Object.keys(QUALITY_NAME) as Quality[]).map((q) => ({ value: q, label: QUALITY_NAME[q] }))} value={s.quality} onChange={(q) => s.set({ quality: q, autoQuality: false })} />
        <div className="small muted" style={{ marginTop: 6 }}>
          低：无阴影，适合旧手机 · 中：基础阴影与反射 · 高：柔和阴影 + 灰尘光束 · 极高：高清阴影 + 景深
        </div>
      </div>
      <label className="toggle">
        <span>⚡ 自动画质（帧率不足时自动降低画质）</span>
        <input type="checkbox" checked={s.autoQuality} onChange={(e) => s.set({ autoQuality: e.target.checked })} />
      </label>
      {/* 手机 / 平板：全屏与触感反馈（电脑版不显示） */}
      <DisplaySettings />
      <label className="toggle">
        <span>🔇 全部静音（音乐、音效、环境声、角色语音）</span>
        <input type="checkbox" checked={s.muted} onChange={(e) => s.set({ muted: e.target.checked })} />
      </label>
      {IS_IOS && (
        <>
          <label className="toggle">
            <span>📳 静音模式下也播放游戏声音</span>
            <input type="checkbox" checked={s.silentModeSound} onChange={(e) => s.set({ silentModeSound: e.target.checked })} />
          </label>
          <div className="small muted" style={{ marginTop: -4, marginBottom: 10 }}>
            需要 iOS 16.4 或更新版本。打开时可能会暂停其他 App 正在播放的音乐；较旧的系统请先关闭静音模式。
          </div>
        </>
      )}
      {slider('🎵 背景音乐', 'musicVolume')}
      {slider('🔊 音效', 'sfxVolume')}
      {slider('🌃 环境声音', 'ambientVolume')}
      {slider('🎬 演出', 'cineVolume')}
      {slider('🖱️ 界面', 'uiVolume')}
      <label className="toggle">
        <span>🎄 圣诞声音（圣诞音乐、风雪与壁炉、铃声）</span>
        <input type="checkbox" checked={s.christmasAudio} onChange={(e) => s.set({ christmasAudio: e.target.checked })} />
      </label>
      <VoiceSettings />
      <label className="toggle">
        <span>🐾 节日动物动画（圣诞季：每种动物自己的待机、问候、看圣诞树、围巾 / 帽子 / 铃铛跟着动）</span>
        <input type="checkbox" checked={s.christmasAnimals} onChange={(e) => s.set({ christmasAnimals: e.target.checked })} />
      </label>
      <label className="toggle">
        <span>🎥 自动镜头（下注、全押、摊牌、获胜时自动移动）</span>
        <input type="checkbox" checked={s.autoCamera} onChange={(e) => s.set({ autoCamera: e.target.checked })} />
      </label>
      <label className="toggle">
        <span>📈 显示帧率（FPS）</span>
        <input type="checkbox" checked={s.showFps} onChange={(e) => s.set({ showFps: e.target.checked })} />
      </label>
    </>
  );
}

/** 🎙️ 角色语音设置（浏览器自带语音合成，免费、无需联网 API） */
function VoiceSettings() {
  const s = useSettings();
  const [status, setStatus] = useState(voice.status());
  useEffect(() => {
    // 部分浏览器的语音列表是异步加载的
    const t = setInterval(() => setStatus(voice.status()), 800);
    return () => clearInterval(t);
  }, []);
  const zh = status === 'ok' ? voice.chineseVoices().length : 0;
  return (
    <div className="voice-settings">
      <div className="vs-title">🎙️ 角色语音</div>
      <div className="small muted" style={{ marginBottom: 6 }}>
        {status === 'unsupported'
          ? '🔇 当前设备不支持角色语音，只显示台词字幕'
          : status === 'no-chinese-voice'
            ? '🔇 当前设备没有中文语音，只显示台词字幕'
            : status === 'loading'
              ? '正在检测设备上的语音…'
              : `使用设备自带的语音合成（检测到 ${zh} 个中文语音），每只动物的音高、语速和语气不同`}
      </div>
      <div className="vs-quality">
        声音质量：<b>{voice.quality === 'system' ? '系统语音（System Voice）' : '无（只显示字幕）'}</b>
        <div className="small muted">音色来自你的设备 / 浏览器，不是真人级 AI 语音；不同设备听起来会不一样。台词的停顿、语调、情绪由游戏控制。</div>
      </div>
      <label className="toggle">
        <span>角色语音</span>
        <input type="checkbox" checked={s.voiceEnabled} onChange={(e) => s.set({ voiceEnabled: e.target.checked })} />
      </label>
      <label className="toggle">
        <span>自然语调（停顿、语气变化）</span>
        <input type="checkbox" checked={s.voiceNatural} disabled={!s.voiceEnabled} onChange={(e) => s.set({ voiceNatural: e.target.checked })} />
      </label>
      <div className="field">
        <label>语音音量：{Math.round(s.voiceVolume * 100)}%</label>
        <input className="range" type="range" min={0} max={1} step={0.05} value={s.voiceVolume} disabled={!s.voiceEnabled} onChange={(e) => s.set({ voiceVolume: Number(e.target.value) })} />
      </div>
      <div className="field">
        <label>语速：{s.voiceRate.toFixed(1)} 倍</label>
        <input className="range" type="range" min={0.6} max={1.6} step={0.1} value={s.voiceRate} disabled={!s.voiceEnabled} onChange={(e) => s.set({ voiceRate: Number(e.target.value) })} />
      </div>
      <label className="toggle">
        <span>AI 动物说话</span>
        <input type="checkbox" checked={s.aiTalk} onChange={(e) => s.set({ aiTalk: e.target.checked })} />
      </label>
      <label className="toggle">
        <span>扑克垃圾话（挑衅台词）</span>
        <input type="checkbox" checked={s.trashTalk} disabled={!s.aiTalk} onChange={(e) => s.set({ trashTalk: e.target.checked })} />
      </label>
      <div className="field">
        <label>脏话强度：{PROFANITY_NAME[s.profanity].zh}</label>
        <Seg options={PROFANITY_LEVELS.map((p) => ({ value: p, label: PROFANITY_NAME[p].zh }))} value={s.profanity} disabled={!s.aiTalk} onChange={(p) => s.set({ profanity: p })} />
        <p className="muted small">{PROFANITY_NAME[s.profanity].hint}。每只动物骂得多少、最多骂到哪一档由它的性格决定；关闭时会换成同样意思的干净说法。只影响台词，不影响牌局。</p>
      </div>
      <label className="toggle">
        <span>台词字幕</span>
        <input type="checkbox" checked={s.subtitles} disabled={!s.aiTalk} onChange={(e) => s.set({ subtitles: e.target.checked })} />
      </label>
      {s.voiceEnabled && (
        <Btn kind="ghost" size="sm" onClick={() => s.set({ voiceEnabled: false })}>
          🔇 静音全部角色
        </Btn>
      )}
    </div>
  );
}

/** 诊断信息（不含昵称、存档内容、登录信息或任何令牌） */
function collectDiagnostics(): DiagnosticsInput {
  const st = useSettings.getState();
  return {
    version: appVersion(),
    screen: useGame.getState().screen,
    quality: st.quality,
    autoQuality: st.autoQuality,
    identity: useAccount.getState().status === 'signedIn' ? 'signedIn' : 'guest',
    viewport: { w: window.innerWidth, h: window.innerHeight, dpr: Math.round((window.devicePixelRatio || 1) * 100) / 100 },
    touch: (navigator.maxTouchPoints ?? 0) > 0,
    language: navigator.language || '',
    userAgent: navigator.userAgent,
    time: new Date(),
  };
}

/** 反馈与问题报告：打开预先填好的 GitHub 页面（提交前玩家可以查看、修改），或复制诊断信息。游戏本身不上传任何东西 */
function FeedbackSection() {
  const toast = useGame((s) => s.toast);
  const copy = async () => {
    const text = diagnosticsText(collectDiagnostics());
    try {
      await navigator.clipboard.writeText(text);
      toast('诊断信息已复制，可以贴到问题报告或发给开发者', 'success');
    } catch {
      toast('无法复制：浏览器不允许使用剪贴板', 'error');
    }
  };
  return (
    <div className="field feedback-field" style={{ marginTop: 14 }}>
      <label>🛟 反馈与问题报告</label>
      <div className="small muted" style={{ marginBottom: 8, lineHeight: 1.6 }}>
        会在新标签页打开 GitHub（需要 GitHub 账号），内容已经预先填好，提交前可以查看、修改。游戏不会自动上传任何资料。
      </div>
      <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
        <a className="btn btn-ghost btn-sm" href={bugReportUrl(collectDiagnostics())} target="_blank" rel="noopener noreferrer">
          报告问题
        </a>
        <a className="btn btn-ghost btn-sm" href={feedbackUrl()} target="_blank" rel="noopener noreferrer">
          意见与建议
        </a>
        <Btn kind="ghost" size="sm" onClick={copy}>
          复制诊断信息
        </Btn>
      </div>
    </div>
  );
}

export function SettingsScreen() {
  const setScreen = useGame((s) => s.setScreen);
  const toast = useGame((s) => s.toast);
  const serverUrl = useSettings((s) => s.serverUrl);
  const setS = useSettings((s) => s.set);
  const resetAll = useProfile((s) => s.resetAll);
  const signedIn = useAccount((s) => s.status === 'signedIn');
  // 电脑版：可以重新打开 Cookie 与本机存储设置（移动端界面不变）
  const pc = useIsPC();
  const canLogin = useAccount((s) => !!s.config && s.config.accounts !== false && (!!s.config.googleClientId || s.config.devLogin));
  const [url, setUrl] = useState(serverUrl);
  const [confirm, setConfirm] = useState(false);
  const t = useT();
  const en = useLanguage() === 'en';

  return (
    <div className="screen side-screen">
      <BackButton onClick={() => setScreen('home')} label={t('common.home')} />
      <div className="panel side-panel">
        <div className="panel-head">
          <h2 className="grow">{t('settings.title')}</h2>
        </div>
        <LanguageSwitch />
        <QuickSettings />
        <div className="field" style={{ marginTop: 10 }}>
          <label>在线服务器地址（留空 = 使用默认的游戏服务器）</label>
          <div className="row">
            <input className="input" placeholder="例如 ws://192.168.1.8:3001" value={url} onChange={(e) => setUrl(e.target.value)} />
            <Btn
              size="sm"
              onClick={() => {
                setS({ serverUrl: url.trim() });
                // 只断开旧地址；真正进入在线页面时才连接新地址（设置页与首页不保持多人连接）
                net.disconnect();
                toast('服务器地址已保存', 'success');
              }}
            >
              保存
            </Btn>
          </div>
        </div>
        <SaveBackup signedIn={signedIn} />
        <FeedbackSection />
        <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
          <Btn
            kind="ghost"
            onClick={() => {
              setS({ tutorialDone: false });
              toast('下次进入牌桌时会再次显示新手教程');
            }}
          >
            📘 重新观看新手教程
          </Btn>
          {pc && (
            <Btn kind="ghost" onClick={() => useConsent.getState().openSettings()}>
              🍪 Cookie 与本机存储设置
            </Btn>
          )}
          {signedIn ? (
            <Btn kind="ghost" onClick={() => setScreen('profile')}>
              👤 账号与云端存档
            </Btn>
          ) : (
            <Btn kind="red" onClick={() => setConfirm(true)}>
              {t('settings.resetData')}
            </Btn>
          )}
        </div>
        <div className="grow" />
        <p className="small muted" style={{ marginTop: 16, lineHeight: 1.7 }}>
          {t('settings.disclaimer')}
          <br />
          {/* 中文界面保留原来的英文声明；英文界面上面那句已经是英文，不重复（D4） */}
          {!en && (
            <>
              <span lang="en">This game is designed as a virtual entertainment experience and does not provide real-money gambling or wagering services.</span>
              <br />
            </>
          )}
          {signedIn ? t('settings.storageCloud') : canLogin ? t('settings.storageGuestLogin') : t('settings.storageGuest')}
          <br />
          {t('settings.founder')}
          <b className="gold">T</b>
          {en ? ' (Founder of APEX)' : '（Founder of APEX）'}
          <br />
          <span className="app-version">{t('common.version', { version: appVersion() })}</span>
        </p>
      </div>
      {confirm && (
        <Modal
          title={t('settings.resetTitle')}
          onClose={() => setConfirm(false)}
          actions={
            <>
              <Btn kind="ghost" onClick={() => setConfirm(false)}>
                {t('common.cancel')}
              </Btn>
              <Btn
                kind="red"
                onClick={() => {
                  resetAll();
                  setConfirm(false);
                  toast(t('settings.resetDone'));
                }}
              >
                {t('settings.resetConfirm')}
              </Btn>
            </>
          }
        >
          <p className="muted">{t('settings.resetBody')}</p>
        </Modal>
      )}
    </div>
  );
}

/** 存档备份：导出 / 导入 animal-poker-save.json（游客进度只保存在本机浏览器） */
function SaveBackup({ signedIn }: { signedIn: boolean }) {
  const toast = useGame((s) => s.toast);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pendingSave, setPendingSave] = useState<SaveFile | null>(null);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      setPendingSave(parseSave(await readFileText(f)));
    } catch (e) {
      toast(e instanceof SaveError ? e.message : '无法读取存档文件', 'error');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="field save-backup" style={{ marginTop: 14 }}>
      <label>💾 存档备份</label>
      <div className="small muted" style={{ marginBottom: 8, lineHeight: 1.6 }}>
        {signedIn
          ? '你的进度保存在云端账号中。也可以导出一份副本留作纪念。'
          : '游客进度只保存在这台设备的浏览器里（清除浏览器数据会丢失）。导出存档可以备份，或在另一台设备上导入。'}
      </div>
      <div className="row" style={{ gap: 10 }}>
        <Btn kind="ghost" size="sm" onClick={() => (exportSave(), toast('存档已导出：animal-poker-save.json', 'success'))}>
          导出存档
        </Btn>
        {!signedIn && (
          <Btn kind="ghost" size="sm" onClick={() => fileRef.current?.click()}>
            导入存档
          </Btn>
        )}
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      </div>
      {pendingSave && (
        <Modal
          title="导入存档？"
          onClose={() => setPendingSave(null)}
          actions={
            <>
              <Btn kind="ghost" onClick={() => setPendingSave(null)}>
                取消
              </Btn>
              <Btn
                onClick={() => {
                  applySave(pendingSave);
                  setPendingSave(null);
                  toast('存档已导入', 'success');
                }}
              >
                导入并替换
              </Btn>
            </>
          }
        >
          <p>
            存档：<b>{pendingSave.profile.name}</b> · Lv.{levelFromXp(pendingSave.profile.xp)} · 已玩 {pendingSave.profile.stats.handsPlayed} 手 · 成就{' '}
            {Object.keys(pendingSave.profile.achievements).length} 个
          </p>
          <p className="muted small">导出时间：{new Date(pendingSave.exportedAt).toLocaleString('zh-CN')}</p>
          <p className="muted small">这会替换本机当前的游客进度。</p>
        </Modal>
      )}
    </div>
  );
}
