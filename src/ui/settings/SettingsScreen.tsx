import { useEffect, useRef, useState } from 'react';
import { Quality, ROOM_NAME, RoomTheme, useSettings } from '../../store/settingsStore';
import { useGame } from '../../store/gameStore';
import { useProfile } from '../../store/profileStore';
import { SaveError, applySave, exportSave, parseSave, readFileText, type SaveFile } from '../../save/saveFile';
import { levelFromXp } from '../../progress/progression';
import { useAccount } from '../../store/accountStore';
import { BackButton, Bold, Btn, Modal, Seg } from '../common/ui';
import { useConsent } from '../../privacy/consent';
import { useIsPC } from '../../utils/pc';
import { net } from '../../net/netClient';
import { voice } from '../../audio/voice';
import { DisplaySettings } from '../common/FullscreenUI';
import { PROFANITY_LEVELS } from '../../core/character/profanity';
import type { SeasonPreference } from '../../core/season/season';
import { useSeason } from '../../store/seasonStore';
import { appVersion, bugReportUrl, diagnosticsText, feedbackUrl, type DiagnosticsInput } from '../../utils/diagnostics';
import { useLanguage, useT } from '../../i18n';
import { LanguageSwitch } from '../common/LanguageSwitch';
import { INTL_LOCALE } from '../../i18n/types';

/** 选项顺序与原来的 Object.keys(QUALITY_NAME) / Object.keys(ROOM_NAME) 相同；显示文字来自词典 */
const QUALITIES: Quality[] = ['low', 'medium', 'high', 'ultra'];
const ROOM_THEMES = Object.keys(ROOM_NAME) as RoomTheme[];


/** iPhone / iPad（包括“桌面版网站”模式的 iPad） */
const IS_IOS = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

export function QuickSettings() {
  const s = useSettings();
  const seasonActive = useSeason((x) => x.active);
  const t = useT();
  const slider = (label: string, key: 'musicVolume' | 'sfxVolume' | 'ambientVolume' | 'cineVolume' | 'uiVolume') => (
    <div className="field">
      <label>{t('prefs.sound.volume', { label, pct: Math.round(s[key] * 100) })}</label>
      <input className="range" type="range" min={0} max={1} step={0.05} value={s[key]} onChange={(e) => s.set({ [key]: Number(e.target.value) } as any)} />
    </div>
  );
  return (
    <>
      <div className="field">
        <label>{t('prefs.room.label')}</label>
        <Seg options={ROOM_THEMES.map((r) => ({ value: r, label: t(`prefs.room.${r}`) }))} value={s.room} onChange={(r) => s.set({ room: r })} />
        <div className="small muted" style={{ marginTop: 6 }}>
          {t('prefs.room.hint')}
        </div>
      </div>
      <div className="field">
        <label>{t('prefs.season.label', { state: seasonActive === 'christmas' ? t('prefs.season.active') : t('prefs.season.none') })}</label>
        <Seg
          options={[
            { value: 'auto', label: t('prefs.season.auto') },
            { value: 'on', label: t('prefs.season.on') },
            { value: 'off', label: t('prefs.season.off') },
          ]}
          value={s.seasonTheme}
          onChange={(v) => s.set({ seasonTheme: v as SeasonPreference })}
        />
        <p className="muted small">{t('prefs.season.hint')}</p>
      </div>
      <label className="toggle">
        <span>{t('prefs.season.snow')}</span>
        <input type="checkbox" checked={s.snowEffects} onChange={(e) => s.set({ snowEffects: e.target.checked })} />
      </label>
      <div className="field">
        <label>{t('prefs.season.fx')}</label>
        <Seg
          options={[
            { value: 'full', label: t('prefs.season.fxFull') },
            { value: 'calm', label: t('prefs.season.fxCalm') },
          ]}
          value={s.seasonFx}
          onChange={(v) => s.set({ seasonFx: v as 'full' | 'calm' })}
        />
        <p className="muted small">{t('prefs.season.fxHint')}</p>
      </div>
      <div className="field">
        <label>{t('prefs.graphics.label')}</label>
        <Seg options={QUALITIES.map((q) => ({ value: q, label: t(`status.graphics.quality.${q}`) }))} value={s.quality} onChange={(q) => s.set({ quality: q, autoQuality: false })} />
        <div className="small muted" style={{ marginTop: 6 }}>
          {t('prefs.graphics.hint')}
        </div>
      </div>
      <label className="toggle">
        <span>{t('prefs.graphics.auto')}</span>
        <input type="checkbox" checked={s.autoQuality} onChange={(e) => s.set({ autoQuality: e.target.checked })} />
      </label>
      {/* 手机 / 平板：全屏与触感反馈（电脑版不显示） */}
      <DisplaySettings />
      <label className="toggle">
        <span>{t('prefs.sound.muted')}</span>
        <input type="checkbox" checked={s.muted} onChange={(e) => s.set({ muted: e.target.checked })} />
      </label>
      {IS_IOS && (
        <>
          <label className="toggle">
            <span>{t('prefs.sound.silent')}</span>
            <input type="checkbox" checked={s.silentModeSound} onChange={(e) => s.set({ silentModeSound: e.target.checked })} />
          </label>
          <div className="small muted" style={{ marginTop: -4, marginBottom: 10 }}>
            {t('prefs.sound.silentHint')}
          </div>
        </>
      )}
      {slider(t('prefs.sound.music'), 'musicVolume')}
      {slider(t('prefs.sound.sfx'), 'sfxVolume')}
      {slider(t('prefs.sound.ambient'), 'ambientVolume')}
      {slider(t('prefs.sound.cine'), 'cineVolume')}
      {slider(t('prefs.sound.ui'), 'uiVolume')}
      <label className="toggle">
        <span>{t('prefs.sound.christmas')}</span>
        <input type="checkbox" checked={s.christmasAudio} onChange={(e) => s.set({ christmasAudio: e.target.checked })} />
      </label>
      <VoiceSettings />
      <label className="toggle">
        <span>{t('prefs.sound.christmasAnimals')}</span>
        <input type="checkbox" checked={s.christmasAnimals} onChange={(e) => s.set({ christmasAnimals: e.target.checked })} />
      </label>
      <label className="toggle">
        <span>{t('prefs.graphics.autoCamera')}</span>
        <input type="checkbox" checked={s.autoCamera} onChange={(e) => s.set({ autoCamera: e.target.checked })} />
      </label>
      <label className="toggle">
        <span>{t('prefs.graphics.fps')}</span>
        <input type="checkbox" checked={s.showFps} onChange={(e) => s.set({ showFps: e.target.checked })} />
      </label>
    </>
  );
}

/** 🎙️ 角色语音设置（浏览器自带语音合成，免费、无需联网 API） */
function VoiceSettings() {
  const s = useSettings();
  const t = useT();
  const en = useLanguage() === 'en';
  const [status, setStatus] = useState(voice.status());
  useEffect(() => {
    // 部分浏览器的语音列表是异步加载的
    const timer = setInterval(() => setStatus(voice.status()), 800);
    return () => clearInterval(timer);
  }, []);
  const n = status === 'ok' ? voice.voiceCount() : 0;
  return (
    <div className="voice-settings">
      <div className="vs-title">{t('prefs.voice.title')}</div>
      <div className="small muted" style={{ marginBottom: 6 }}>
        {/* 英文界面检测英文语音（台词也是英文），中文界面检测中文语音 */}
        {status === 'unsupported'
          ? t('prefs.voice.unsupported')
          : status === 'no-chinese-voice'
            ? t('prefs.voice.noChinese')
            : status === 'no-english-voice'
              ? t('prefs.voice.noEnglish')
              : status === 'loading'
                ? t('prefs.voice.loading')
                : t(en ? 'prefs.voice.okEnglish' : 'prefs.voice.ok', { n })}
      </div>
      <div className="vs-quality">
        {t('prefs.voice.quality')}
        <b>{voice.quality === 'system' ? t('prefs.voice.system') : t('prefs.voice.none')}</b>
        <div className="small muted">{t('prefs.voice.qualityNote')}</div>
      </div>
      <label className="toggle">
        <span>{t('prefs.voice.enabled')}</span>
        <input type="checkbox" checked={s.voiceEnabled} onChange={(e) => s.set({ voiceEnabled: e.target.checked })} />
      </label>
      <label className="toggle">
        <span>{t('prefs.voice.natural')}</span>
        <input type="checkbox" checked={s.voiceNatural} disabled={!s.voiceEnabled} onChange={(e) => s.set({ voiceNatural: e.target.checked })} />
      </label>
      <div className="field">
        <label>{t('prefs.voice.volume', { pct: Math.round(s.voiceVolume * 100) })}</label>
        <input className="range" type="range" min={0} max={1} step={0.05} value={s.voiceVolume} disabled={!s.voiceEnabled} onChange={(e) => s.set({ voiceVolume: Number(e.target.value) })} />
      </div>
      <div className="field">
        <label>{t('prefs.voice.rate', { rate: s.voiceRate.toFixed(1) })}</label>
        <input className="range" type="range" min={0.6} max={1.6} step={0.1} value={s.voiceRate} disabled={!s.voiceEnabled} onChange={(e) => s.set({ voiceRate: Number(e.target.value) })} />
      </div>
      <label className="toggle">
        <span>{t('prefs.voice.aiTalk')}</span>
        <input type="checkbox" checked={s.aiTalk} onChange={(e) => s.set({ aiTalk: e.target.checked })} />
      </label>
      <label className="toggle">
        <span>{t('prefs.voice.trashTalk')}</span>
        <input type="checkbox" checked={s.trashTalk} disabled={!s.aiTalk} onChange={(e) => s.set({ trashTalk: e.target.checked })} />
      </label>
      <div className="field">
        <label>{t('prefs.voice.profanity', { name: t(`prefs.profanity.${s.profanity}`) })}</label>
        <Seg options={PROFANITY_LEVELS.map((p) => ({ value: p, label: t(`prefs.profanity.${p}`) }))} value={s.profanity} disabled={!s.aiTalk} onChange={(p) => s.set({ profanity: p })} />
        <p className="muted small">{t('prefs.voice.profanityNote', { hint: t(`prefs.profanity.${s.profanity}Hint`) })}</p>
      </div>
      <label className="toggle">
        <span>{t('prefs.voice.subtitles')}</span>
        <input type="checkbox" checked={s.subtitles} disabled={!s.aiTalk} onChange={(e) => s.set({ subtitles: e.target.checked })} />
      </label>
      {s.voiceEnabled && (
        <Btn kind="ghost" size="sm" onClick={() => s.set({ voiceEnabled: false })}>
          {t('prefs.voice.muteAll')}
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
  const t = useT();
  const lang = useLanguage();
  const copy = async () => {
    const text = diagnosticsText(collectDiagnostics(), true, lang);
    try {
      await navigator.clipboard.writeText(text);
      toast(t('prefs.feedback.copied'), 'success');
    } catch {
      toast(t('prefs.feedback.copyFailed'), 'error');
    }
  };
  return (
    <div className="field feedback-field" style={{ marginTop: 14 }}>
      <label>{t('prefs.feedback.title')}</label>
      <div className="small muted" style={{ marginBottom: 8, lineHeight: 1.6 }}>
        {t('prefs.feedback.note')}
      </div>
      <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
        <a className="btn btn-ghost btn-sm" href={bugReportUrl(collectDiagnostics(), lang)} target="_blank" rel="noopener noreferrer">
          {t('prefs.feedback.bug')}
        </a>
        <a className="btn btn-ghost btn-sm" href={feedbackUrl()} target="_blank" rel="noopener noreferrer">
          {t('prefs.feedback.idea')}
        </a>
        <Btn kind="ghost" size="sm" onClick={copy}>
          {t('prefs.feedback.copy')}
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
          <label>{t('prefs.server.label')}</label>
          <div className="row">
            <input className="input" placeholder={t('prefs.server.placeholder')} value={url} onChange={(e) => setUrl(e.target.value)} />
            <Btn
              size="sm"
              onClick={() => {
                setS({ serverUrl: url.trim() });
                // 只断开旧地址；真正进入在线页面时才连接新地址（设置页与首页不保持多人连接）
                net.disconnect();
                toast(t('prefs.server.saved'), 'success');
              }}
            >
              {t('prefs.server.save')}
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
              toast(t('prefs.misc.tutorialToast'));
            }}
          >
            {t('prefs.misc.tutorial')}
          </Btn>
          {pc && (
            <Btn kind="ghost" onClick={() => useConsent.getState().openSettings()}>
              {t('prefs.misc.cookies')}
            </Btn>
          )}
          {signedIn ? (
            <Btn kind="ghost" onClick={() => setScreen('profile')}>
              {t('prefs.misc.account')}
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
  const t = useT();
  const lang = useLanguage();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pendingSave, setPendingSave] = useState<SaveFile | null>(null);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      setPendingSave(parseSave(await readFileText(f)));
    } catch (e) {
      toast(e instanceof SaveError ? t(`prefs.save.error.${e.code}`) : t('prefs.save.readFailed'), 'error');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="field save-backup" style={{ marginTop: 14 }}>
      <label>{t('prefs.save.title')}</label>
      <div className="small muted" style={{ marginBottom: 8, lineHeight: 1.6 }}>
        {signedIn ? t('prefs.save.cloudNote') : t('prefs.save.guestNote')}
      </div>
      <div className="row" style={{ gap: 10 }}>
        <Btn kind="ghost" size="sm" onClick={() => (exportSave(), toast(t('prefs.save.exported'), 'success'))}>
          {t('prefs.save.export')}
        </Btn>
        {!signedIn && (
          <Btn kind="ghost" size="sm" onClick={() => fileRef.current?.click()}>
            {t('prefs.save.import')}
          </Btn>
        )}
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      </div>
      {pendingSave && (
        <Modal
          title={t('prefs.save.importTitle')}
          onClose={() => setPendingSave(null)}
          actions={
            <>
              <Btn kind="ghost" onClick={() => setPendingSave(null)}>
                {t('common.cancel')}
              </Btn>
              <Btn
                onClick={() => {
                  applySave(pendingSave);
                  setPendingSave(null);
                  toast(t('prefs.save.imported'), 'success');
                }}
              >
                {t('prefs.save.importConfirm')}
              </Btn>
            </>
          }
        >
          <p>
            <Bold
              text={t('prefs.save.summary', {
                name: '\u0000',
                level: levelFromXp(pendingSave.profile.xp),
                hands: pendingSave.profile.stats.handsPlayed,
                n: Object.keys(pendingSave.profile.achievements).length,
              })}
              bold={pendingSave.profile.name}
            />
          </p>
          <p className="muted small">{t('prefs.save.exportedAt', { time: new Date(pendingSave.exportedAt).toLocaleString(INTL_LOCALE[lang]) })}</p>
          <p className="muted small">{t('prefs.save.replaceNote')}</p>
        </Modal>
      )}
    </div>
  );
}
