// 扑克大厅里的老虎机卡片：不直接把玩家丢进某一台机器，而是打开“老虎机大厅”（五台机器的 3D 展示与选择）。
import { MACHINES } from '../../core/slot/machines';
import { SLOT_HOSTS } from '../../core/slot/hosts';
import { SPECIES_MAP } from '../../core/player/profile';
import { useGame } from '../../store/gameStore';
import { useProfile } from '../../store/profileStore';
import { sound } from '../../audio/sound';
import { formatChips } from '../../utils/format';
import { slotRates } from '../../progress/slotStats';
import { HUB_ORDER } from '../../three/slot/layout';
import { Btn } from '../common/ui';
import { CtaLabel, HubCta } from '../home/hubCta';
import { useLanguage, useT } from '../../i18n';
import { dealerName } from '../../i18n/names';

export function SlotSetup() {
  const setScreen = useGame((s) => s.setScreen);
  const stats = useProfile((s) => s.stats.slot);
  const r = slotRates(stats);
  const t = useT();
  const lang = useLanguage();
  return (
    <div className="mode-card bj-setup slot-setup">
      <div className="bj-setup-head">
        <span className="bj-setup-suit" aria-hidden>
          ♣
        </span>
        <div className="grow">
          <h3>SLOT MACHINE</h3>
          <div className="small muted">{t('slot.tagline')}</div>
        </div>
      </div>
      <div className="mode-virtual">
        <span>SLOT MACHINE · VIRTUAL GAME</span> · <span>{t('home.hub.virtualNote')}</span>
      </div>
      <ul className="slot-setup-list">
        {HUB_ORDER.map((id, i) => (
          <li key={id}>
            <b>{String(i + 1).padStart(2, '0')}</b> {MACHINES[id].en}
            <span className="muted small">
              {' '}
              · {SPECIES_MAP[SLOT_HOSTS[id].species].emoji} {dealerName(SLOT_HOSTS[id].name, SLOT_HOSTS[id].species, lang)}
            </span>
          </li>
        ))}
      </ul>
      {stats.spins > 0 && (
        <div className="small muted" style={{ marginBottom: 10 }}>
          {t('slot.record', { spins: stats.spins, rate: r.hitRate, big: formatChips(stats.biggestWin) })}
        </div>
      )}
      <HubCta>
        <Btn
          size="lg"
          block
          onClick={() => {
            sound.play('button');
            setScreen('slots');
          }}
        >
          <CtaLabel icon="🎰" id="slot" />
        </Btn>
      </HubCta>
    </div>
  );
}
