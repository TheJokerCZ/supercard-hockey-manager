import React, { useMemo, useState } from 'react';
import { Check, Layers, RotateCw, Star, X, Zap } from 'lucide-react';
import {
  OwnedCardInstance,
  PlayerTemplate,
  POSITION_LABEL_CS,
  ROLE_LABEL_CS,
} from '../../types/game';
import { getClubById } from '../../data/clubs';
import {
  formatSeriesSerial,
  getCardSeriesFromOvr,
  getCardSeriesMeta,
} from '../../data/cardSeries';
import {
  GOALIE_PILLAR_DEFINITIONS,
  SKATER_PILLAR_DEFINITIONS,
  getAbilityTargetSubStats,
} from '../../engine/attributeEngine';
import { getCardCollectorMeta, getEffectiveCardStats } from '../../engine/cardMath';
import { HockeyCard } from './HockeyCard';
import { sound } from '../../utils/sound';

interface CardDetailModalProps {
  template: PlayerTemplate;
  instance?: OwnedCardInstance;
  allowProPreview?: boolean;
  actionLabel?: string;
  onAction?: () => void;
  onClose: () => void;
}

export const CardDetailModal: React.FC<CardDetailModalProps> = ({
  template,
  instance,
  allowProPreview = true,
  actionLabel,
  onAction,
  onClose,
}) => {
  const [previewPro, setPreviewPro] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [selectedPillarCode, setSelectedPillarCode] = useState<string | 'ALL'>('ALL');

  const club = getClubById(template.clubId);
  const activeInstance: Pick<OwnedCardInstance, 'level' | 'isPro'> = previewPro
    ? { level: 15, isPro: true }
    : instance ?? { level: 1, isPro: false };
  const eff = getEffectiveCardStats(template, activeInstance);
  const seriesId = getCardSeriesFromOvr(eff.ovr, activeInstance.isPro);
  const seriesMeta = getCardSeriesMeta(seriesId);
  const serial = formatSeriesSerial(template.id, seriesId);
  const collectorMeta = getCardCollectorMeta(template, eff, activeInstance.isPro);

  const boostedSubSet = useMemo(
    () => new Set(getAbilityTargetSubStats(template)),
    [template]
  );

  const pillarSections = useMemo(() => {
    if (template.position === 'G' && eff.goaliePillars && eff.goalieSubStats) {
      return GOALIE_PILLAR_DEFINITIONS.map((def) => ({
        code: def.code,
        label: def.label,
        description: def.description,
        value: eff.goaliePillars![def.key],
        subs: def.subStats.map((s) => ({
          key: s.key,
          code: s.code,
          label: s.label,
          hint: s.hint,
          value: eff.goalieSubStats![s.key],
          boosted: boostedSubSet.has(s.key),
        })),
      }));
    }
    if (eff.skaterPillars && eff.skaterSubStats) {
      return SKATER_PILLAR_DEFINITIONS.map((def) => ({
        code: def.code,
        label: def.label,
        description: def.description,
        value: eff.skaterPillars![def.key],
        subs: def.subStats.map((s) => ({
          key: s.key,
          code: s.code,
          label: s.label,
          hint: s.hint,
          value: eff.skaterSubStats![s.key],
          boosted: boostedSubSet.has(s.key),
        })),
      }));
    }
    return [];
  }, [template, eff, boostedSubSet]);

  const visibleSections =
    selectedPillarCode === 'ALL'
      ? pillarSections
      : pillarSections.filter((p) => p.code === selectedPillarCode);

  const totalSubCount = template.position === 'G' ? 18 : 24;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3.5 animate-subtle-pop"
      onClick={() => {
        sound.playClick();
        onClose();
      }}
    >
      <div
        className="t-modal w-full max-w-[388px] max-h-[92dvh] overflow-y-auto p-4 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={() => {
            sound.playClick();
            onClose();
          }}
          className="absolute top-3.5 right-3.5 w-8 h-8 rounded-lg t-btn-ghost flex items-center justify-center"
          aria-label="Zavřít"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Top Series & Meta Line */}
        <div className="pr-10 mb-3">
          <div className="flex items-center gap-2">
            <span
              className="rounded-full px-2.5 py-0.5 text-[10.5px] font-bold text-slate-950"
              style={{ backgroundColor: seriesMeta.accentHex }}
            >
              {seriesMeta.name}
            </span>
            <span className="font-mono-num text-[11px] t-text-muted">{serial}</span>
          </div>
          <p className="text-[11px] t-text-muted mt-1">
            {POSITION_LABEL_CS[template.position]} ({template.slot}) · {ROLE_LABEL_CS[template.role]} ·{' '}
            {club?.fullName}
          </p>
        </div>

        {/* Hero Physical Card */}
        <div className="flex flex-col items-center">
          <HockeyCard
            template={template}
            instance={activeInstance}
            size="hero"
            interactiveTilt
            isFlipped={flipped}
            onClick={() => {
              sound.playCardFlip();
              setFlipped((v) => !v);
            }}
          />

          <div className="mt-3 flex items-center gap-2 w-full">
            <button
              onClick={() => {
                sound.playCardFlip();
                setFlipped((v) => !v);
              }}
              className="flex-1 t-btn-ghost flex items-center justify-center gap-1.5 py-2 px-3 text-xs"
            >
              <RotateCw className="w-3.5 h-3.5" />
              {flipped ? 'Přední strana' : 'Zadní strana (24/18)'}
            </button>

            {allowProPreview && (
              <button
                onClick={() => {
                  sound.playClick();
                  setPreviewPro((v) => !v);
                }}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-[10px] transition ${
                  previewPro ? 't-btn-primary' : 't-btn-ghost'
                }`}
              >
                {previewPro ? <Check className="w-3.5 h-3.5" /> : <Star className="w-3.5 h-3.5" />}
                {previewPro ? 'Immortal PRO ★' : 'Náhled PRO ★'}
              </button>
            )}
          </div>
        </div>

        {/* Interactive 6-Pillar Strip (Tap any pillar to focus its sub-attributes) */}
        <div className="mt-3 t-panel-inset overflow-hidden">
          <div className="grid grid-cols-6 divide-x divide-[var(--border-color)] text-center">
            {collectorMeta.sixStats.map((s) => {
              const isSelected = selectedPillarCode === s.code;
              return (
                <button
                  key={s.code}
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    setSelectedPillarCode((prev) => (prev === s.code ? 'ALL' : s.code));
                  }}
                  className={`py-2 px-0.5 transition ${
                    isSelected ? 'bg-[var(--accent)]/15' : 'hover:opacity-85'
                  }`}
                  title={`Zobrazit detail pilíře ${s.code}`}
                >
                  <span className="block text-[9px] t-text-muted font-semibold leading-none">
                    {s.code}
                  </span>
                  <span
                    className={`block font-mono-num text-sm mt-0.5 leading-none ${
                      isSelected || s.isBest
                        ? 'font-extrabold t-accent-text'
                        : 'font-semibold t-text'
                    }`}
                  >
                    {s.value}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Compact Contract & Stick/Position Row */}
        <div className="mt-2.5 grid grid-cols-4 gap-1.5 text-center">
          <div className="t-panel-inset py-1.5 px-1">
            <p className="text-[9px] t-text-muted">Post & Hůl</p>
            <p className="font-mono-num text-xs font-bold t-text">
              {template.slot} · {template.hand === 'R' ? 'Pravá' : 'Levá'}
            </p>
          </div>
          <div className="t-panel-inset py-1.5 px-1">
            <p className="text-[9px] t-text-muted">Věk</p>
            <p className="font-mono-num text-xs font-bold t-text">{collectorMeta.age} let</p>
          </div>
          <div className="t-panel-inset py-1.5 px-1">
            <p className="text-[9px] t-text-muted">Level</p>
            <p className="font-mono-num text-xs font-bold t-accent-text">
              {activeInstance.level}/{eff.maxLevel}
            </p>
          </div>
          <div className="t-panel-inset py-1.5 px-1">
            <p className="text-[9px] t-text-muted">Plat</p>
            <p className="font-mono-num text-xs font-bold t-text">
              ${template.salaryCapHit.toFixed(1)}M
            </p>
          </div>
        </div>

        {template.ability && (
          <div className="mt-2.5 flex items-center gap-2 rounded-xl t-badge-warn px-3 py-2">
            <Zap className="w-3.5 h-3.5 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold leading-none">
                {template.ability.name} (+{template.ability.boost})
              </p>
              <p className="text-[10.5px] opacity-90 leading-snug mt-0.5">
                {template.ability.description}
              </p>
            </div>
          </div>
        )}

        {/* Full Sub-Attributes Breakdown Section */}
        <div className="mt-3 space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold t-text">
              <Layers className="w-3.5 h-3.5 t-accent-text" />
              Detailní sub-atributy ({totalSubCount})
            </span>
            {selectedPillarCode !== 'ALL' ? (
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  setSelectedPillarCode('ALL');
                }}
                className="text-[10.5px] font-semibold t-accent-text"
              >
                Zobrazit všech 6 pilířů →
              </button>
            ) : (
              <span className="text-[10px] t-text-muted">Ťukni na pilíř nahoře pro filtr</span>
            )}
          </div>

          {visibleSections.map((sec) => (
            <div key={sec.code} className="t-panel-inset p-2.5 space-y-2">
              <div className="flex items-center justify-between border-b border-[var(--border-color)] pb-1.5">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-num text-[10.5px] font-extrabold t-accent-text">
                      {sec.code}
                    </span>
                    <span className="font-heading text-xs font-bold t-text">{sec.label}</span>
                  </div>
                  <p className="text-[9.5px] t-text-muted leading-snug mt-0.5">
                    {sec.description}
                  </p>
                </div>
                <span className="font-mono-num text-base font-extrabold t-text shrink-0 pl-2">
                  {sec.value}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-1.5">
                {sec.subs.map((sub) => {
                  const pct = Math.min(100, Math.max(12, ((sub.value - 50) / 49) * 100));
                  return (
                    <div key={sub.key} className="space-y-0.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-mono-num text-[9.5px] font-bold t-text-muted w-7 shrink-0">
                            {sub.code}
                          </span>
                          <span className="font-medium t-text truncate">{sub.label}</span>
                          {sub.boosted && template.ability && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-amber-400/20 px-1 py-[1px] font-mono-num text-[8.5px] font-bold text-amber-400">
                              <Zap className="w-2.5 h-2.5" />+{template.ability.boost}
                            </span>
                          )}
                        </div>
                        <span
                          className={`font-mono-num font-bold ${
                            sub.value >= 85 ? 't-accent-text' : 't-text'
                          }`}
                        >
                          {sub.value}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[var(--surface-3)] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: sub.boosted
                              ? '#F59E0B'
                              : sub.value >= 85
                              ? 'var(--accent)'
                              : seriesMeta.accentHex,
                          }}
                        />
                      </div>
                      <p className="text-[9.5px] t-text-muted leading-tight">{sub.hint}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {actionLabel && onAction && (
          <button
            onClick={() => {
              sound.playClick();
              onAction();
            }}
            className="mt-3 w-full t-btn-primary py-2.5 text-sm"
          >
            {actionLabel}
          </button>
        )}
      </div>
    </div>
  );
};
