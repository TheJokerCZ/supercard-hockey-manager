import React from 'react';
import {
  Bell,
  Package,
  Radio,
  Swords,
  Vibrate,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AudioCategory } from '../../audio/types';
import { audio, useAudioPreferences } from '../../audio/audioEngine';

const CATEGORY_ROWS: Array<{
  id: AudioCategory;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'goalHorns',
    label: 'Gólové sirény',
    desc: '32 unikátních sirén týmů PIL a oslava gólu',
    icon: Radio,
  },
  {
    id: 'matchArena',
    label: 'Zápas a aréna',
    desc: 'Hvizd, siréna třetiny, střely, tyčky, hity a zákroky',
    icon: Swords,
  },
  {
    id: 'packsAndCards',
    label: 'Balíčky a karty',
    desc: 'Trhání fólie, otáčení karet a fanfáry vzácností',
    icon: Package,
  },
  {
    id: 'uiSubtle',
    label: 'Jemná UI odezva',
    desc: 'Potvrzení klíčových akcí, mince a chyby',
    icon: Bell,
  },
];

export const AudioSettingsPanel: React.FC = () => {
  const { prefs } = useAudioPreferences();
  const volPct = Math.round(prefs.masterVolume * 100);

  return (
    <div className="t-panel p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {prefs.masterEnabled ? (
            <Volume2 className="w-4 h-4" style={{ color: 'var(--success-ink)' }} />
          ) : (
            <VolumeX className="w-4 h-4" style={{ color: 'var(--danger-ink)' }} />
          )}
          <div>
            <p className="text-xs font-bold t-text leading-tight">Zvukový systém</p>
            <p className="text-[10px] t-text-muted">Ovládej hlasitost i jednotlivé sekce</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => audio.toggleMaster()}
          className={`px-3 py-1 rounded-full text-[10.5px] font-bold transition ${
            prefs.masterEnabled ? 't-accent-pill' : 't-chip'
          }`}
        >
          {prefs.masterEnabled ? 'ZAP' : 'VYP'}
        </button>
      </div>

      {/* Master volume slider */}
      <div className={`space-y-1 transition-opacity ${prefs.masterEnabled ? '' : 'opacity-45'}`}>
        <div className="flex items-center justify-between text-[10.5px]">
          <span className="t-text-muted font-medium">Celková hlasitost</span>
          <span className="font-mono-num font-bold t-text">{volPct} %</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={volPct}
          disabled={!prefs.masterEnabled}
          onChange={(e) => audio.setMasterVolume(Number(e.target.value) / 100)}
          className="w-full accent-[var(--accent)] cursor-pointer disabled:cursor-not-allowed"
          aria-label="Celková hlasitost"
        />
      </div>

      {/* Category toggles */}
      <div
        className={`divide-y divide-[var(--border-color)] rounded-xl border border-[var(--border-color)] overflow-hidden transition-opacity ${
          prefs.masterEnabled ? '' : 'opacity-45'
        }`}
      >
        {CATEGORY_ROWS.map(({ id, label, desc, icon: Icon }) => {
          const enabled = prefs.categories[id];
          return (
            <button
              type="button"
              key={id}
              onClick={() => audio.toggleCategory(id)}
              disabled={!prefs.masterEnabled}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 text-left bg-[var(--surface-2)] hover:bg-[var(--surface-3)] transition disabled:cursor-not-allowed"
            >
              <Icon className="w-4 h-4 shrink-0 t-accent-text" />
              <div className="flex-1 min-w-0">
                <p className="text-[11.5px] font-semibold t-text leading-tight">{label}</p>
                <p className="text-[9.5px] t-text-muted truncate">{desc}</p>
              </div>
              <span
                className={`shrink-0 px-2 py-0.5 rounded-full font-mono-num text-[9.5px] font-bold border transition ${
                  enabled && prefs.masterEnabled
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-[var(--surface-1)] border-[var(--border-color)] t-text-muted'
                }`}
              >
                {enabled ? 'ZAP' : 'VYP'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Haptics toggle */}
      <button
        type="button"
        onClick={() => {
          const next = !prefs.haptics;
          audio.setHapticsEnabled(next);
          if (next) audio.haptic(20);
        }}
        className="w-full t-btn-ghost flex items-center justify-between px-3 py-2 text-xs"
      >
        <span className="inline-flex items-center gap-2 font-medium t-text">
          <Vibrate
            className="w-3.5 h-3.5"
            style={{ color: prefs.haptics ? 'var(--success-ink)' : 'var(--text-muted)' }}
          />
          Haptické vibrace
        </span>
        <span className="font-mono-num text-[10px] font-bold t-text-muted">
          {prefs.haptics ? 'ZAP' : 'VYP'}
        </span>
      </button>
    </div>
  );
};
