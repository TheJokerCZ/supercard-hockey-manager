import React, { useMemo, useState } from 'react';
import { Layers, RotateCw, X } from 'lucide-react';
import { PlayerTemplate, Position } from '../../types/game';
import { PLAYERS } from '../../data/players';
import { CARD_SERIES_LIST, CardSeriesId } from '../../data/cardSeries';
import { useDesignTheme } from '../../themes/ThemeContext';
import { HockeyCard } from '../card/HockeyCard';
import { sound } from '../../utils/sound';

interface DesignStudioModalProps {
  sampleTemplate?: PlayerTemplate | null;
}

export const DesignStudioModal: React.FC<DesignStudioModalProps> = ({ sampleTemplate }) => {
  const { isStudioOpen, closeStudio } = useDesignTheme();
  const [mode, setMode] = useState<'ALL' | 'DETAIL'>('ALL');
  const [posSample, setPosSample] = useState<Position>('F');
  const [activeSeries, setActiveSeries] = useState<CardSeriesId>('authentic-patch');
  const [flipped, setFlipped] = useState(false);

  const player = useMemo(() => {
    if (posSample === 'F') {
      if (sampleTemplate && sampleTemplate.position === 'F') return sampleTemplate;
      return PLAYERS.find((p) => p.position === 'F' && p.baseOvr >= 84) ?? PLAYERS[0];
    }
    if (posSample === 'D') {
      return PLAYERS.find((p) => p.position === 'D' && p.baseOvr >= 83) ?? PLAYERS.find((p) => p.position === 'D') ?? PLAYERS[0];
    }
    return PLAYERS.find((p) => p.position === 'G' && p.baseOvr >= 84) ?? PLAYERS.find((p) => p.position === 'G') ?? PLAYERS[0];
  }, [posSample, sampleTemplate]);

  if (!isStudioOpen) return null;

  const selectedMeta = CARD_SERIES_LIST.find((s) => s.id === activeSeries) ?? CARD_SERIES_LIST[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-2 sm:p-4 animate-subtle-pop"
      onClick={closeStudio}
    >
      <div
        className="t-modal w-full max-w-[424px] max-h-[91dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-[var(--border-color)]">
          <div className="flex items-center gap-2 min-w-0">
            <Layers className="w-4 h-4 t-accent-text shrink-0" />
            <div className="min-w-0">
              <h2 className="font-heading text-base font-bold leading-tight t-text">
                Nové série karet (5 edic)
              </h2>
              <p className="text-[11px] t-text-muted truncate">
                Reální hráči a brankáři · fyzický styl karet
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              closeStudio();
            }}
            className="w-8 h-8 rounded-lg t-btn-ghost flex items-center justify-center"
            aria-label="Zavřít"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode & Position Toggle */}
        <div className="shrink-0 px-4 pt-3 pb-2 space-y-2 border-b border-[var(--border-color)]">
          <div className="grid grid-cols-2 p-0.5 t-segmented">
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                setMode('ALL');
              }}
              className={`py-1.5 text-xs font-semibold rounded-lg transition ${
                mode === 'ALL' ? 't-btn-primary' : 't-text-muted'
              }`}
            >
              Všech 5 sérií
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                setMode('DETAIL');
              }}
              className={`py-1.5 text-xs font-semibold rounded-lg transition ${
                mode === 'DETAIL' ? 't-btn-primary' : 't-text-muted'
              }`}
            >
              3D Detail & Zadní strana
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                ['F', 'Útočník'],
                ['D', 'Obránce'],
                ['G', 'Brankář'],
              ] as Array<[Position, string]>
            ).map(([p, label]) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  sound.playClick();
                  setPosSample(p);
                }}
                className={`py-1 text-[11px] font-semibold ${
                  posSample === p ? 't-chip-active' : 't-chip'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3.5">
          {mode === 'ALL' ? (
            CARD_SERIES_LIST.map((series) => (
              <div key={series.id} className="t-panel p-3.5">
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: series.accentHex }}
                      />
                      <h3 className="font-heading text-sm font-bold t-text truncate">
                        {series.index}. {series.name}
                      </h3>
                    </div>
                    <p className="text-[10.5px] t-text-muted mt-0.5">
                      {series.ovrRangeLabel} · limit /{series.serialMax}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      setActiveSeries(series.id);
                      setFlipped(false);
                      setMode('DETAIL');
                    }}
                    className="shrink-0 t-btn-ghost px-2.5 py-1 text-[11px]"
                  >
                    3D náhled
                  </button>
                </div>

                <div className="flex justify-center">
                  <HockeyCard
                    template={player}
                    seriesOverride={series.id}
                    overrideOvr={series.sampleOvr}
                    instance={{
                      level: series.id === 'master-immortal' ? 15 : 1,
                      isPro: series.id === 'master-immortal',
                    }}
                    size="hero"
                    interactiveTilt
                    allowTapFlip
                  />
                </div>

                <p className="mt-2.5 text-[11px] t-text-muted leading-relaxed">
                  {series.description}
                </p>
              </div>
            ))
          ) : (
            <div className="space-y-3.5">
              <div className="grid grid-cols-5 gap-1">
                {CARD_SERIES_LIST.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      setActiveSeries(s.id);
                      setFlipped(false);
                    }}
                    className={`px-1 py-1.5 text-[9.5px] font-semibold whitespace-nowrap truncate ${
                      activeSeries === s.id ? 't-chip-active' : 't-chip'
                    }`}
                  >
                    {s.shortName}
                  </button>
                ))}
              </div>

              <div className="t-panel p-4 flex flex-col items-center">
                <div className="w-full flex items-center justify-between mb-3 text-[11px]">
                  <span className="font-semibold t-text">{selectedMeta.name}</span>
                  <span className="font-mono-num t-text-muted">{selectedMeta.ovrRangeLabel}</span>
                </div>

                <HockeyCard
                  template={player}
                  seriesOverride={activeSeries}
                  overrideOvr={selectedMeta.sampleOvr}
                  instance={{
                    level: activeSeries === 'master-immortal' ? 15 : 1,
                    isPro: activeSeries === 'master-immortal',
                  }}
                  size="hero"
                  interactiveTilt
                  isFlipped={flipped}
                  onClick={() => {
                    sound.playCardFlip();
                    setFlipped((v) => !v);
                  }}
                />

                <button
                  type="button"
                  onClick={() => {
                    sound.playCardFlip();
                    setFlipped((v) => !v);
                  }}
                  className="mt-3.5 w-full t-btn-primary py-2.5 text-xs inline-flex items-center justify-center gap-1.5"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  {flipped ? 'Zobrazit přední stranu' : 'Otočit na zadní stranu (statistiky)'}
                </button>

                <p className="mt-2.5 text-[11px] t-text-muted text-center leading-relaxed">
                  {selectedMeta.description}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
