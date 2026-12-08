// 语言切换（D5）：设置页的完整版本 + 大厅抬头的紧凑版本（中 / EN）。
// 只改设置里的 language 一项：当前页面立即用新语言重新渲染，不刷新网页、不重置牌局、不动其他设置与存档。
// 语言名称用各自的文字显示（简体中文 / English），看不懂当前语言的玩家也能找到自己的语言。
import { LANGUAGES, LANGUAGE_NATIVE_NAME, LANGUAGE_SHORT, setLanguage, useLanguage, useT, type Language } from '../../i18n';
import { sound } from '../../audio/sound';
import { Seg } from './ui';

export function LanguageSwitch({ compact = false }: { compact?: boolean }) {
  const lang = useLanguage();
  const t = useT();
  if (compact) {
    return (
      <div className="lang-switch" role="group" aria-label={t('language.switchLabel')}>
        {LANGUAGES.map((l) => (
          <button
            key={l}
            type="button"
            lang={l}
            className={l === lang ? 'on' : ''}
            aria-pressed={l === lang}
            aria-label={LANGUAGE_NATIVE_NAME[l]}
            title={LANGUAGE_NATIVE_NAME[l]}
            onClick={() => {
              if (l === lang) return;
              sound.play('tick');
              setLanguage(l);
            }}
          >
            {LANGUAGE_SHORT[l]}
          </button>
        ))}
      </div>
    );
  }
  return (
    <div className="field lang-field">
      <label>{t('language.title')}</label>
      <Seg<Language>
        options={LANGUAGES.map((l) => ({ value: l, label: <span lang={l}>{LANGUAGE_NATIVE_NAME[l]}</span> }))}
        value={lang}
        onChange={(l) => setLanguage(l)}
      />
      <p className="muted small">{t('language.hint')}</p>
    </div>
  );
}
