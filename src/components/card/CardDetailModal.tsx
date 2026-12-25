import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Check,
  ChevronLeft,
  ChevronRight,
  Layers,
  RotateCw,
  Star,
  Trophy,
  User,
  X,
  Zap,
} from 'lucide-react';
import {
  OwnedCardInstance,
  PlayerTemplate,
  POSITION_LABEL_CS,
  ROLE_LABEL_CS,
  createEmptyCareerStats,
  getXpRequiredForNextLevel,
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
import {
  computePlayerStandoutAttributes,
  getCardCollectorMeta,
  getEffectiveCardStats,
} from '../../engine/cardMath';
import { HockeyCard } from './HockeyCard';
import { PlayerCutoutAvatar } from '../player/PlayerCutoutAvatar';
import { PlayerProfileModal } from '../player/PlayerProfileModal';
import { audio } from '../../audio/audioEngine';

export interface InspectableCardItem {
  key: string;
  template: PlayerTemplate;
  instance?: OwnedCardInstance;
  contextLabel?: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface CardDetailModalProps {
  template: PlayerTemplate;
  instance?: OwnedCardInstance;
  allowProPreview?: boolean;
  actionLabel?: string;
  onAction?: () => void;
  items?: InspectableCardItem[];
  currentIndex?: number;
  onSelectIndex?: (nextIdx: number) => void;
  contextLabel?: string;
  onClose: () => void;
}

type DetailTab = 'ATTRS' | 'CAREER';

function formatAvgToi(totalSec: number, gp: number): string {
  if (gp <= 0) return '—';
  const avg = totalSec / gp;
  const m = Math.floor(avg / 60);
  const s = String(Math.round(avg % 60)).padStart(2, '0');
  return `${m}:${s}`;
}

export const CardDetailModal: React.FC<CardDetailModalProps> = ({
  template,
  instance,
  allowProPreview = true,
  actionLabel,
  onAction,
  items,
  currentIndex,
  onSelectIndex,
  contextLabel,
  onClose,
}) => {
  const [previewPro, setPreviewPro] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [selectedPillarCode, setSelectedPillarCode] = useState<string | 'ALL'>('ALL');
  const [detailTab, setDetailTab] = useState<DetailTab>('ATTRS');
  const [profileOpen, setProfileOpen] = useState(false);

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const didSwipeRef = useRef(false);

  const canBrowse = Boolean(items && items.length > 1 && currentIndex !== undefined && onSelectIndex);
  const activeItem = canBrowse && items && currentIndex !== undefined ? items[currentIndex] : undefined;
  const activeContextLabel = activeItem?.contextLabel ?? contextLabel;
  const resolvedActionLabel = activeItem?.actionLabel ?? actionLabel;
  const resolvedOnAction = activeItem?.onAction ?? onAction;

  const goPrev = () => {
    if (!canBrowse || !items || currentIndex === undefined || !onSelectIndex) return;
    audio.playCardFlip();
    onSelectIndex((currentIndex - 1 + items.length) % items.length);
  };

  const goNext = () => {
    if (!canBrowse || !items || currentIndex === undefined || !onSelectIndex) return;
    audio.playCardFlip();
    onSelectIndex((currentIndex + 1) % items.length);
  };

  useEffect(() => {
    setPreviewPro(false);
  }, [template.id, currentIndex]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (profileOpen) return;
      if (e.key === 'ArrowLeft' && canBrowse) {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'ArrowRight' && canBrowse) {
        e.preventDefault();
        goNext();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  });

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!canBrowse) return;
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY };
    didSwipeRef.current = false;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!canBrowse || !touchStartRef.current) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStartRef.current.x;
    const dy = t.clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    if (Math.abs(dx) >= 44 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      didSwipeRef.current = true;
      if (dx < 0) goNext();
      else goPrev();
    }
  };

  const club = getClubById(template.clubId);
  const activeInstance: Pick<OwnedCardInstance, 'level' | 'isPro'> = previewPro
    ? { level: 15, isPro: true }
    : instance ?? { level: 1, isPro: false };
  const eff = getEffectiveCardStats(template, activeInstance);
  const seriesId = getCardSeriesFromOvr(eff.ovr, activeInstance.isPro);
  const seriesMeta = getCardSeriesMeta(seriesId);
  const serial = formatSeriesSerial(template.id, seriesId);
  const collectorMeta = getCardCollectorMeta(template, eff, activeInstance.isPro);
  const standouts = useMemo(
    () => computePlayerStandoutAttributes(template, eff, eff.ovr),
    [template, eff]
  );

  const boostedSubSet = useMemo(() => new Set(getAbilityTargetSubStats(template)), [template]);

  const pillarSections = useMemo(() => {
    if (template.position === 'G' && eff.goaliePillars && eff.goalieSubStats) {
      return GOALIE_PILLAR_DEFINITIONS.map((def) => ({
        code: def.code,
        label: def.label,
        description: def.description,
        value: eff.goaliePillars![def.key],
        isStandout: standouts.standoutPillarCodes.has(def.code),
        subs: def.subStats.map((s) => ({
          key: s.key,
          code: s.code,
          label: s.label,
          hint: s.hint,
          value: eff.goalieSubStats![s.key],
          boosted: boostedSubSet.has(s.key),
          standout: standouts.standoutSubMap.get(s.key),
        })),
      }));
    }
    if (eff.skaterPillars && eff.skaterSubStats) {
      return SKATER_PILLAR_DEFINITIONS.map((def) => ({
        code: def.code,
        label: def.label,
        description: def.description,
        value: eff.skaterPillars![def.key],
        isStandout: standouts.standoutPillarCodes.has(def.code),
        subs: def.subStats.map((s) => ({
          key: s.key,
          code: s.code,
          label: s.label,
          hint: s.hint,
          value: eff.skaterSubStats![s.key],
          boosted: boostedSubSet.has(s.key),
          standout: standouts.standoutSubMap.get(s.key),
        })),
      }));
    }
    return [];
  }, [template, eff, boostedSubSet, standouts]);

  const visibleSections =
    selectedPillarCode === 'ALL'
      ? pillarSections
      : pillarSections.filter((p) => p.code === selectedPillarCode);

  const totalSubCount = template.position === 'G' ? 18 : 24;
  const career = instance?.careerStats ?? createEmptyCareerStats();
  const cond = instance?.condition ?? { status: 'HEALTHY' as const, gamesRemaining: 0 };
  const xpNext = instance ? getXpRequiredForNextLevel(instance.level) : 55;
  const xpPct = instance ? Math.min(100, Math.round((instance.xp / Math.max(1, xpNext)) * 100)) : 0;

  const points = career.goals + career.assists;
  const shootPct = career.shots > 0 ? `${((career.goals / career.shots) * 100).toFixed(1)} %` : '—';
  const foPct =
    career.faceoffsTaken > 0
      ? `${((career.faceoffsWon / career.faceoffsTaken) * 100).toFixed(1)} %`
      : '—';
  const duelPct =
    career.duelsPlayed > 0
      ? `${Math.round((career.duelsWon / career.duelsPlayed) * 100)} %`
      : '—';
  const gaa =
    career.goalieSec > 0
      ? ((career.goalsAgainst / (career.goalieSec / 3600))).toFixed(2)
      : '—';
  const svPct =
    career.shotsAgainst > 0
      ? `${((career.saves / career.shotsAgainst) * 100).toFixed(1)} %`
      : '—';
  const soPct =
    career.shootoutShotsAgainst > 0
      ? `${Math.round((career.shootoutSaves / career.shootoutShotsAgainst) * 100)} %`
      : '—';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3.5 animate-subtle-pop"
      onClick={() => {
        onClose();
      }}
    >
      <div
        className="t-modal w-full max-w-[388px] max-h-[92dvh] overflow-y-auto p-4 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={() => {
            onClose();
          }}
          className="absolute top-3.5 right-3.5 w-8 h-8 rounded-lg t-btn-ghost flex items-center justify-center"
          aria-label="Zavřít"
        >
          <X className="w-4 h-4" />
        </button>

        {canBrowse && items && currentIndex !== undefined && (
          <div className="mb-2.5 flex items-center justify-between gap-2 rounded-xl t-panel-inset px-2 py-1.5 mr-9">
            <button
              type="button"
              onClick={goPrev}
              className="w-7 h-7 rounded-lg t-btn-ghost flex items-center justify-center shrink-0"
              aria-label="Předchozí karta"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0 text-center">
              <span className="font-mono-num text-[11px] font-extrabold t-text">
                {currentIndex + 1} / {items.length}
              </span>
              {activeContextLabel && (
                <span className="block text-[9.5px] t-accent-text font-semibold truncate">
                  {activeContextLabel}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={goNext}
              className="w-7 h-7 rounded-lg t-btn-ghost flex items-center justify-center shrink-0"
              aria-label="Další karta"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="pr-10 mb-3 flex items-center gap-2.5">
          <PlayerCutoutAvatar template={template} size="sm" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="rounded-full px-2.5 py-0.5 text-[10.5px] font-bold text-slate-950"
                style={{ backgroundColor: seriesMeta.accentHex }}
              >
                {seriesMeta.name}
              </span>
              <span className="font-mono-num text-[11px] t-text-muted">{serial}</span>
            </div>
            <p className="text-[11px] t-text-muted mt-1 truncate">
              {POSITION_LABEL_CS[template.position]} ({template.slot}) · {ROLE_LABEL_CS[template.role]} ·{' '}
              {club?.fullName}
            </p>
          </div>
        </div>

        <div className="flex flex-col items-center">
          <div
            className="relative w-full flex items-center justify-center"
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            {canBrowse && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goPrev();
                }}
                aria-label="Předchozí karta"
                className="absolute left-0 z-30 w-8 h-12 rounded-xl bg-slate-950/65 hover:bg-slate-900/90 border border-white/15 text-white flex items-center justify-center shadow-lg transition backdrop-blur-sm"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            <HockeyCard
              template={template}
              instance={activeInstance}
              size="hero"
              interactiveTilt
              isFlipped={flipped}
              onClick={() => {
                if (didSwipeRef.current) {
                  didSwipeRef.current = false;
                  return;
                }
                audio.playCardFlip();
                setFlipped((v) => !v);
              }}
            />

            {canBrowse && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goNext();
                }}
                aria-label="Další karta"
                className="absolute right-0 z-30 w-8 h-12 rounded-xl bg-slate-950/65 hover:bg-slate-900/90 border border-white/15 text-white flex items-center justify-center shadow-lg transition backdrop-blur-sm"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>

          <div className="mt-3 flex items-center gap-2 w-full">
            <button
              onClick={() => {
                audio.playCardFlip();
                setFlipped((v) => !v);
              }}
              className="flex-1 t-btn-ghost flex items-center justify-center gap-1.5 py-2 px-3 text-xs"
            >
              <RotateCw className="w-3.5 h-3.5" />
              {flipped ? 'Přední strana' : 'Zadní strana'}
            </button>

            {allowProPreview && (
              <button
                onClick={() => {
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

          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="mt-2 w-full t-btn-ghost flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-bold"
          >
            <User className="w-3.5 h-3.5 t-accent-text" />
            Profil hráče · Kariéra &amp; úspěchy
          </button>
        </div>

        <div className="mt-3 t-panel-inset overflow-hidden">
          <div className="grid grid-cols-6 divide-x divide-[var(--border-color)] text-center">
            {collectorMeta.sixStats.map((s) => {
              const isSelected = selectedPillarCode === s.code && detailTab === 'ATTRS';
              return (
                <button
                  key={s.code}
                  type="button"
                  onClick={() => {
                    setDetailTab('ATTRS');
                    setSelectedPillarCode((prev) => (prev === s.code ? 'ALL' : s.code));
                  }}
                  className={`py-2 px-0.5 transition ${isSelected ? 'bg-[var(--accent)]/15' : 'hover:opacity-85'}`}
                >
                  <span className="block text-[9px] t-text-muted font-semibold leading-none">
                    {s.code}
                  </span>
                  <span
                    className={`block font-mono-num text-sm mt-0.5 leading-none ${
                      isSelected || s.isBest ? 'font-extrabold t-accent-text' : 'font-semibold t-text'
                    }`}
                  >
                    {s.value}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Toggle between Attributes & Career Stats (when owned) */}
        {instance && (
          <div className="mt-2.5 grid grid-cols-2 p-0.5 t-segmented">
            <button
              type="button"
              onClick={() => {
                setDetailTab('ATTRS');
              }}
              className={`py-1.5 text-[11px] font-bold rounded-[7px] inline-flex items-center justify-center gap-1 transition ${
                detailTab === 'ATTRS' ? 't-btn-primary' : 't-text-muted'
              }`}
            >
              <Layers className="w-3 h-3" /> Atributy ({totalSubCount})
            </button>
            <button
              type="button"
              onClick={() => {
                setDetailTab('CAREER');
              }}
              className={`py-1.5 text-[11px] font-bold rounded-[7px] inline-flex items-center justify-center gap-1 transition ${
                detailTab === 'CAREER' ? 't-btn-primary' : 't-text-muted'
              }`}
            >
              <Trophy className="w-3 h-3" /> Kariéra ({career.gamesPlayed} Z)
            </button>
          </div>
        )}

        {detailTab === 'CAREER' && instance ? (
          <div className="mt-3 space-y-2.5">
            {/* Condition & XP Progress */}
            <div className="t-panel-inset p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold t-text">
                  <Activity className="w-3.5 h-3.5 t-accent-text" />
                  Kondice & XP progres
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    cond.status === 'HEALTHY'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : cond.status === 'SHAKEN'
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-rose-500/20 text-rose-300'
                  }`}
                >
                  {cond.status === 'HEALTHY'
                    ? 'Zdravý 100 %'
                    : cond.status === 'SHAKEN'
                    ? 'Lehký šrám'
                    : cond.status === 'SUSPENDED'
                    ? `Stopka (${cond.gamesRemaining} z.)`
                    : `Zraněn (${cond.gamesRemaining} z.)`}
                </span>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[10.5px] font-mono-num t-text-sec">
                  <span>Level {instance.level}/{eff.maxLevel}</span>
                  <span>{instance.xp} / {xpNext} XP</span>
                </div>
                <div className="h-2 rounded-full bg-[var(--surface-3)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${xpPct}%`, backgroundColor: 'var(--accent)' }}
                  />
                </div>
              </div>
            </div>

            {template.position === 'G' ? (
              <div className="grid grid-cols-3 gap-1.5 text-center">
                {[
                  ['Zápasy', String(career.gamesPlayed)],
                  ['V – P', `${career.wins}–${career.losses}`],
                  ['Minuty', `${Math.round(career.goalieSec / 60)}`],
                  ['GAA (Ø OG)', gaa],
                  ['SV %', svPct],
                  ['Čistá konta', String(career.shutouts)],
                  ['Zákroky', `${career.saves}/${career.shotsAgainst}`],
                  ['Dorážky', String(career.reboundSaves)],
                  ['Nájezdy %', soPct],
                  ['Duely karet', duelPct],
                  ['Hvězdy ★', String(career.starsCount)],
                ].map(([label, val]) => (
                  <div key={label} className="t-panel-inset py-2 px-1">
                    <p className="text-[9px] t-text-muted leading-none">{label}</p>
                    <p className="font-mono-num text-xs font-extrabold t-text mt-1">{val}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-1.5 text-center">
                {[
                  ['Zápasy', String(career.gamesPlayed)],
                  ['Body (G+A)', `${points} (${career.goals}+${career.assists})`],
                  ['+/-', career.plusMinus > 0 ? `+${career.plusMinus}` : String(career.plusMinus)],
                  ['Střely (S %)', `${career.shots} (${shootPct})`],
                  ['Tyčky / Mimo', `${career.postsHit} / ${career.shotsWide}`],
                  ['PPG/SHG/GWG', `${career.ppGoals}/${career.shGoals}/${career.gwGoals}`],
                  ['Hity (HIT)', String(career.hits)],
                  ['Bloky (BLK)', String(career.blocks)],
                  ['Tresty (TM)', String(career.pim)],
                  ['Buly (W/T)', `${career.faceoffsWon}/${career.faceoffsTaken}`],
                  ['Úsp. buly', foPct],
                  ['Ø TOI', formatAvgToi(career.toiSec, career.gamesPlayed)],
                  ['Duely karet', `${career.duelsWon}/${career.duelsPlayed} (${duelPct})`],
                  ['Hvězdy ★', String(career.starsCount)],
                  ['B/Z', career.gamesPlayed > 0 ? (points / career.gamesPlayed).toFixed(2) : '—'],
                ].map(([label, val]) => (
                  <div key={label} className="t-panel-inset py-2 px-1">
                    <p className="text-[9px] t-text-muted leading-none">{label}</p>
                    <p className="font-mono-num text-[11px] font-extrabold t-text mt-1">{val}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="mt-2.5 grid grid-cols-5 gap-1 text-center">
              <div className="t-panel-inset py-1.5 px-0.5">
                <p className="text-[8.5px] t-text-muted">Post</p>
                <p className="font-mono-num text-[11px] font-bold t-text">
                  {template.slot}·{template.hand}
                </p>
              </div>
              <div className="t-panel-inset py-1.5 px-0.5">
                <p className="text-[8.5px] t-text-muted">Věk</p>
                <p className="font-mono-num text-[11px] font-bold t-text">{collectorMeta.age}</p>
              </div>
              <div className="t-panel-inset py-1.5 px-0.5">
                <p className="text-[8.5px] t-text-muted">Level</p>
                <p className="font-mono-num text-[11px] font-bold t-accent-text">
                  {activeInstance.level}/{eff.maxLevel}
                </p>
              </div>
              <div className="t-panel-inset py-1.5 px-0.5">
                <p className="text-[8.5px] t-text-muted">Výdrž</p>
                <p className="font-mono-num text-[11px] font-bold text-emerald-400">
                  {eff.skaterSubStats?.vyd ?? eff.goalieSubStats?.odl ?? 75}
                </p>
              </div>
              <div className="t-panel-inset py-1.5 px-0.5">
                <p className="text-[8.5px] t-text-muted">Plat</p>
                <p className="font-mono-num text-[11px] font-bold t-text">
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

            <div className="mt-3 space-y-2">
              <div className="flex items-center justify-between px-0.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold t-text">
                  <Layers className="w-3.5 h-3.5 t-accent-text" />
                  Detailní sub-atributy ({totalSubCount})
                </span>
                {selectedPillarCode !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPillarCode('ALL');
                    }}
                    className="text-[10.5px] font-semibold t-accent-text"
                  >
                    Všech 6 →
                  </button>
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
                          {sec.isStandout && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-amber-400/20 border border-amber-400/45 px-1 py-[1px] text-[8.5px] font-bold text-amber-300">
                              <Star className="w-2.5 h-2.5 fill-amber-300" />
                              Silný
                            </span>
                          )}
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
                              {sub.standout && (
                                <span
                                  className={`inline-flex items-center gap-0.5 rounded px-1 py-[1px] font-mono-num text-[8px] font-bold shrink-0 ${
                                    sub.standout.tier === 'SIGNATURE'
                                      ? 'bg-sky-500/20 text-sky-300 border border-sky-400/45'
                                      : 'bg-teal-500/18 text-teal-300 border border-teal-400/35'
                                  }`}
                                >
                                  ★ +{sub.standout.delta.toFixed(0)} nad úrovní
                                </span>
                              )}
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
          </>
        )}

        {resolvedActionLabel && resolvedOnAction && (
          <button
            onClick={() => {
              resolvedOnAction();
            }}
            className="mt-3 w-full t-btn-primary py-2.5 text-sm"
          >
            {resolvedActionLabel}
          </button>
        )}
      </div>

      {profileOpen && (
        <PlayerProfileModal
          template={template}
          instance={instance}
          onPrev={canBrowse ? goPrev : undefined}
          onNext={canBrowse ? goNext : undefined}
          positionLabel={
            canBrowse && items && currentIndex !== undefined
              ? `${currentIndex + 1} / ${items.length}`
              : undefined
          }
          onClose={() => setProfileOpen(false)}
        />
      )}
    </div>
  );
};
