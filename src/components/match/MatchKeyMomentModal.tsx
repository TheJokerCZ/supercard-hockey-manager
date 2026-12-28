import React, { Suspense } from 'react';
import {
  Box,
  Check,
  ChevronRight,
  Link2,
  Shield,
  Sparkles,
  Target,
  Timer,
  Zap,
} from 'lucide-react';
import { ROLE_SHORT_CS } from '../../types/game';
import { MatchRosterSlot } from '../../engine/matchEngine';
import {
  CardMomentAvailability,
  DualCardOptionEvaluation,
  KEY_MOMENT_SCENARIOS,
  KeyMomentResolution,
  LiveMatchController,
  MatchupTier,
  MomentPlayChoice,
  OpponentScoutingReport,
  ScheduledKeyMoment,
  TacticalPlayChoiceId,
  evaluateKeyMomentCardOption,
} from '../../engine/matchMoments';
import { getAbilityTargetSubStats } from '../../engine/attributeEngine';
import { ClubCrest } from '../club/ClubCrest';
import { HockeyCard } from '../card/HockeyCard';
import { Match2DRinkCanvas } from './Match2DRinkCanvas';
import { MatchCardClashOverlay } from './MatchCardClashOverlay';
import { audio } from '../../audio/audioEngine';
import {
  isPlayKindSupportedIn3D,
  useAdmin3DPreference,
} from '../../hooks/useAdmin3DPreference';

const LazyMatch3DRinkCanvas = React.lazy(() => import('./Match3DRinkCanvas'));

interface MatchKeyMomentModalProps {
  stage: 'MOMENT_SELECT' | 'MOMENT_CLASH' | 'MOMENT_PLAYBACK';
  isAdmin?: boolean;
  liveCtrl: LiveMatchController;
  activeMoment: ScheduledKeyMoment;
  activeResolution: KeyMomentResolution | null;
  momentOutcomeRevealed: boolean;
  liveHomeScore: number;
  liveAwayScore: number;
  periodHeadline: string;
  momentIndex: number;
  momentTotal: number;
  boostTokensLeft: number;
  boostTokensMax: number;
  userGoalHornId: string;
  // Selection state
  selectedSlot1: MatchRosterSlot | null;
  selectedSlot2: MatchRosterSlot | null;
  previewRinkFallbackSlot1: MatchRosterSlot;
  candidatesLeg1: MatchRosterSlot[];
  candidatesLeg2: MatchRosterSlot[];
  availLeg1: Record<string, CardMomentAvailability>;
  availLeg2: Record<string, CardMomentAvailability>;
  editingLeg: 1 | 2;
  selectedPlayChoice: TacticalPlayChoiceId;
  playChoices: [MomentPlayChoice, MomentPlayChoice, MomentPlayChoice];
  scoutingReport: OpponentScoutingReport | null;
  dualPreview: DualCardOptionEvaluation | null;
  momentUserOnIce?: MatchRosterSlot[];
  momentAiOnIce?: MatchRosterSlot[];
  // Callbacks
  onSelectPlayChoice: (id: TacticalPlayChoiceId) => void;
  onSetEditingLeg: (leg: 1 | 2) => void;
  onSelectCard: (slot: MatchRosterSlot, leg: 1 | 2) => void;
  onInspectCard: (slot: MatchRosterSlot) => void;
  onPlayMoment: (useBoost: boolean, useAiAuto?: boolean) => void;
  onUseTimeout: () => void;
  onClashComplete: () => void;
  onOutcomeTriggered: () => void;
  onPlaybackComplete: () => void;
}

const renderMatchupMini = (tier: MatchupTier) => {
  if (tier === 'ADVANTAGE') {
    return (
      <span className="rounded px-1 py-[1px] bg-emerald-500/22 border border-emerald-400/50 text-emerald-300 font-mono-num text-[7.5px] font-extrabold leading-none">
        Výhoda
      </span>
    );
  }
  if (tier === 'TOUGH') {
    return (
      <span className="rounded px-1 py-[1px] bg-rose-500/22 border border-rose-400/50 text-rose-300 font-mono-num text-[7.5px] font-extrabold leading-none">
        Těžký
      </span>
    );
  }
  return (
    <span className="rounded px-1 py-[1px] bg-amber-500/22 border border-amber-400/50 text-amber-300 font-mono-num text-[7.5px] font-extrabold leading-none">
      Vyrov.
    </span>
  );
};

function formatCooldownLabel(turns: number): string {
  if (turns === 1) return '1 tah';
  if (turns >= 2 && turns <= 4) return `${turns} tahy`;
  return `${turns} tahů`;
}

export const MatchKeyMomentModal: React.FC<MatchKeyMomentModalProps> = ({
  stage,
  isAdmin = false,
  liveCtrl,
  activeMoment,
  activeResolution,
  momentOutcomeRevealed,
  liveHomeScore,
  liveAwayScore,
  periodHeadline,
  momentIndex,
  momentTotal,
  boostTokensLeft,
  boostTokensMax,
  userGoalHornId,
  selectedSlot1,
  selectedSlot2,
  previewRinkFallbackSlot1,
  candidatesLeg1,
  candidatesLeg2,
  availLeg1,
  availLeg2,
  editingLeg,
  selectedPlayChoice,
  playChoices,
  scoutingReport,
  dualPreview,
  momentUserOnIce,
  momentAiOnIce,
  onSelectPlayChoice,
  onSetEditingLeg,
  onSelectCard,
  onInspectCard,
  onPlayMoment,
  onUseTimeout,
  onClashComplete,
  onOutcomeTriggered,
  onPlaybackComplete,
}) => {
  const momentMeta = KEY_MOMENT_SCENARIOS[activeMoment.kind];
  const admin3D = useAdmin3DPreference(isAdmin);
  const canUse3D = isAdmin && isPlayKindSupportedIn3D(activeMoment.kind);
  const use3DCanvas = canUse3D && admin3D.enabled;
  const isDualMoment = momentMeta.cardCount === 2;
  const activeChoiceMeta =
    playChoices.find((c) => c.id === selectedPlayChoice) ?? playChoices[0];
  const canSubmit = Boolean(selectedSlot1) && (!isDualMoment || Boolean(selectedSlot2));

  const legNow: 1 | 2 = editingLeg === 2 && isDualMoment ? 2 : 1;
  const activeCandidates = legNow === 2 ? candidatesLeg2 : candidatesLeg1;
  const activeAvailMap = legNow === 2 ? availLeg2 : availLeg1;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/88 backdrop-blur-md p-2 sm:p-3 animate-subtle-pop"
      role="dialog"
      aria-modal="true"
      aria-label={momentMeta.title}
    >
      <div className="t-modal w-full max-w-[432px] max-h-[96dvh] flex flex-col overflow-hidden border border-amber-400/50 shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
        {/* 1. Pinned Top Match Context Header */}
        <div className="px-3 py-2 bg-[var(--surface-2)] border-b border-[var(--border-color)] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex items-center gap-1">
              <ClubCrest
                crest={liveCtrl.homeTeam.crest}
                primaryColor={liveCtrl.homeTeam.primaryColor}
                secondaryColor={liveCtrl.homeTeam.secondaryColor}
                size={22}
              />
              <span className="font-mono-num text-sm font-extrabold t-text">
                {liveHomeScore}:{liveAwayScore}
              </span>
              <ClubCrest
                crest={liveCtrl.awayTeam.crest}
                primaryColor={liveCtrl.awayTeam.primaryColor}
                secondaryColor={liveCtrl.awayTeam.secondaryColor}
                size={22}
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <span className="font-mono-num text-[9.5px] font-bold t-accent-text truncate">
                  {periodHeadline}
                </span>
                <span
                  className={`rounded px-1 py-[1px] font-mono-num text-[8.5px] font-extrabold ${
                    activeMoment.isPowerPlay
                      ? 'bg-emerald-500/25 text-emerald-300'
                      : activeMoment.isShortHanded
                      ? 'bg-rose-500/25 text-rose-300'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {activeMoment.strengthBadge}
                </span>
              </div>
              <p className="font-mono-num text-[8.5px] t-text-muted leading-none mt-0.5">
                Moment {momentIndex}/{momentTotal} · {activeMoment.userLineNumber}. lajna
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-mono-num text-[9.5px] font-bold border ${
                boostTokensLeft > 0
                  ? 'bg-amber-500/18 border-amber-400/55 text-amber-300'
                  : 'bg-[var(--surface-3)] border-[var(--border-color)] t-text-muted'
              }`}
            >
              <Zap className="w-2.5 h-2.5" />
              {boostTokensLeft}/{boostTokensMax}
            </span>
            {stage === 'MOMENT_SELECT' && liveCtrl.homeTimeoutLeft && (
              <button
                type="button"
                onClick={onUseTimeout}
                className="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-mono-num text-[9px] font-bold border border-sky-400/50 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25 transition"
                title="Oddechový čas: +28 % staminy, +1 nabití a −1 tah cooldownu"
              >
                <Timer className="w-2.5 h-2.5" /> TO
              </button>
            )}
          </div>
        </div>

        {/* ===============================================================
            STAGE A: MOMENT_SELECT — ZERO-SCROLL COMMAND OVERVIEW
           =============================================================== */}
        {stage === 'MOMENT_SELECT' && (
          <>
            <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2 min-h-0">
              {/* Scenario Title + Live Required Inputs Checklist */}
              <div className="rounded-xl border border-amber-400/45 bg-gradient-to-br from-slate-900 via-slate-900/95 to-slate-950 px-2.5 py-2 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-mono-num text-[8.5px] font-extrabold ${
                      momentMeta.context === 'USER_ATTACK'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : momentMeta.context === 'USER_GOALIE'
                        ? 'bg-amber-500/25 text-amber-200'
                        : 'bg-sky-500/20 text-sky-300'
                    }`}
                  >
                    {isDualMoment
                      ? '🔗 KOMBO 2 KARET'
                      : momentMeta.context === 'USER_ATTACK'
                      ? 'ÚTOČNÁ ŠANCE'
                      : momentMeta.context === 'USER_GOALIE'
                      ? 'GÓLMAN V OSLABENÍ'
                      : 'OBRANNÁ HROZBA'}
                  </span>
                  <span className="font-mono-num text-[8.5px] font-bold text-amber-300 uppercase tracking-wider">
                    Důležitý tah
                  </span>
                </div>
                <div>
                  <p className="font-heading text-[13px] font-extrabold text-white leading-tight">
                    {momentMeta.title}
                  </p>
                  <p className="text-[9.5px] text-slate-300 leading-snug mt-0.5">
                    {momentMeta.subtitle}
                  </p>
                </div>

                {/* Live Input Checklist Pills ("CO JE TŘEBA ZADAT") */}
                <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/50 bg-emerald-500/18 px-2 py-0.5 text-[9px] font-bold text-emerald-200">
                    <Check className="w-2.5 h-2.5" />
                    1. Taktika: {activeChoiceMeta.label}
                  </span>

                  <button
                    type="button"
                    onClick={() => onSetEditingLeg(1)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-bold transition ${
                      selectedSlot1
                        ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-200'
                        : editingLeg === 1
                        ? 'border-amber-400 bg-amber-500/25 text-amber-200 animate-pulse'
                        : 'border-amber-400/45 bg-amber-500/12 text-amber-200'
                    }`}
                  >
                    {selectedSlot1 ? (
                      <>
                        <Check className="w-2.5 h-2.5" />
                        {isDualMoment ? '2. ' : '2. Hráč: '}#{selectedSlot1.template.number}{' '}
                        {selectedSlot1.template.lastName}
                      </>
                    ) : (
                      <>⚠ {isDualMoment ? '2. Vyber 1. kartu' : '2. Vyber hráče'}</>
                    )}
                  </button>

                  {isDualMoment && (
                    <button
                      type="button"
                      onClick={() => onSetEditingLeg(2)}
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-bold transition ${
                        selectedSlot2
                          ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-200'
                          : editingLeg === 2
                          ? 'border-amber-400 bg-amber-500/25 text-amber-200 animate-pulse'
                          : 'border-amber-400/45 bg-amber-500/12 text-amber-200'
                      }`}
                    >
                      {selectedSlot2 ? (
                        <>
                          <Check className="w-2.5 h-2.5" />
                          3. #{selectedSlot2.template.number} {selectedSlot2.template.lastName}
                        </>
                      ) : (
                        <>⚠ 3. Vyber 2. kartu</>
                      )}
                    </button>
                  )}

                  {isDualMoment && dualPreview && dualPreview.comboSynergyBonus > 0 && (
                    <span className="inline-flex items-center gap-0.5 rounded-full border border-amber-400/60 bg-amber-500/20 px-2 py-0.5 text-[9px] font-extrabold text-amber-200">
                      <Link2 className="w-2.5 h-2.5" />
                      {dualPreview.comboSynergyLabel}
                    </span>
                  )}
                </div>
              </div>

              {/* Compact Rink Preview (+ Admin 2D/3D Toggle) + Docked 1-Row Scouting Bar */}
              <div className="space-y-1">
                {canUse3D && (
                  <div className="flex items-center justify-end">
                    <div className="inline-flex items-center gap-1 rounded-full border border-sky-400/45 bg-slate-950/90 p-0.5 text-[9px] font-mono-num font-extrabold">
                      <span className="inline-flex items-center gap-1 px-1.5 text-sky-300">
                        <Box className="w-2.5 h-2.5" /> ADMIN
                      </span>
                      <button
                        type="button"
                        onClick={() => admin3D.setEnabled(false)}
                        className={`rounded-full px-2 py-0.5 transition ${
                          !admin3D.enabled
                            ? 'bg-amber-400 text-slate-950'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        2D
                      </button>
                      <button
                        type="button"
                        onClick={() => admin3D.setEnabled(true)}
                        className={`rounded-full px-2 py-0.5 transition ${
                          admin3D.enabled
                            ? 'bg-cyan-400 text-slate-950'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        3D
                      </button>
                    </div>
                  </div>
                )}

                {(() => {
                  const previewRinkProps = {
                    mode: 'PREVIEW' as const,
                    compact: true,
                    playKind: activeMoment.kind,
                    userTeam: liveCtrl.homeTeam,
                    aiTeam: liveCtrl.awayTeam,
                    userLine:
                      liveCtrl.homeTeam.lines[activeMoment.userLineNumber - 1] ??
                      liveCtrl.homeTeam.lines[0],
                    aiLine:
                      liveCtrl.awayTeam.lines[activeMoment.aiLineNumber - 1] ??
                      liveCtrl.awayTeam.lines[0],
                    activeUserSlot: previewRinkFallbackSlot1,
                    secondaryUserSlot: selectedSlot2 ?? undefined,
                    activeOpponentSlot:
                      scoutingReport?.opponentSlot ?? liveCtrl.awayTeam.goalie,
                    hasExplicitUserSelection: Boolean(selectedSlot1),
                    playChoiceId: selectedPlayChoice,
                    isPowerPlay: activeMoment.isPowerPlay,
                    strengthLabel: `${activeMoment.strengthBadge} · ${activeMoment.userLineNumber}.L`,
                    defGoaliePulled:
                      momentMeta.context === 'USER_ATTACK'
                        ? liveCtrl.awayTeam.isGoaliePulled
                        : liveCtrl.homeTeam.isGoaliePulled,
                    faceoffSide: activeMoment.faceoffSide,
                    playSide: activeMoment.playSide,
                    attSkaterCount:
                      momentMeta.context === 'USER_ATTACK'
                        ? activeMoment.homeSkatersCount
                        : activeMoment.awaySkatersCount,
                    defSkaterCount:
                      momentMeta.context === 'USER_ATTACK'
                        ? activeMoment.awaySkatersCount
                        : activeMoment.homeSkatersCount,
                    userOnIce: momentUserOnIce,
                    aiOnIce: momentAiOnIce,
                  };
                  return use3DCanvas ? (
                    <Suspense fallback={<Match2DRinkCanvas {...previewRinkProps} />}>
                      <LazyMatch3DRinkCanvas {...previewRinkProps} />
                    </Suspense>
                  ) : (
                    <Match2DRinkCanvas {...previewRinkProps} />
                  );
                })()}

                {scoutingReport && (
                  <div className="rounded-lg border border-sky-400/35 bg-sky-950/45 px-2.5 py-1.5 flex items-center justify-between gap-2 text-[9px]">
                    <span className="font-heading font-bold text-white truncate min-w-0">
                      Soupeř: #{scoutingReport.opponentSlot.template.number}{' '}
                      {scoutingReport.opponentSlot.template.lastName}{' '}
                      <span className="font-mono-num text-[8.5px] text-slate-300 font-normal">
                        ({ROLE_SHORT_CS[scoutingReport.opponentSlot.template.role]} ·{' '}
                        {scoutingReport.oppStamina}%)
                      </span>
                    </span>
                    <div className="flex items-center gap-1 shrink-0 font-mono-num">
                      <span className="rounded bg-rose-500/22 border border-rose-400/45 px-1.5 py-[1px] text-rose-200 font-bold">
                        +{scoutingReport.strongestStat.code} {scoutingReport.strongestStat.val}
                      </span>
                      <span className="rounded bg-emerald-500/22 border border-emerald-400/45 px-1.5 py-[1px] text-emerald-200 font-bold">
                        −{scoutingReport.weakestStat.code} {scoutingReport.weakestStat.val}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Step 1: 3 Tactical Execution Choices */}
              <div className="space-y-1">
                <div className="flex items-center justify-between px-0.5 text-[9.5px] font-bold">
                  <span className="t-text-sec uppercase tracking-wide">
                    1. Styl provedení
                  </span>
                  <span className="t-text-muted font-normal truncate max-w-[60%]">
                    {activeChoiceMeta.description}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {playChoices.map((ch) => {
                    const active = ch.id === selectedPlayChoice;
                    const exploitsWeakness =
                      scoutingReport?.weakestStat.exploitChoiceId === ch.id;
                    const codes =
                      isDualMoment && legNow === 2 && ch.slot2StatCodes
                        ? ch.slot2StatCodes
                        : ch.userStatCodes;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => {
                          audio.playConfirm();
                          onSelectPlayChoice(ch.id);
                        }}
                        className={`relative p-1.5 rounded-xl border text-left transition ${
                          active
                            ? 'border-amber-400 bg-amber-500/20 shadow-sm'
                            : 'border-[var(--border-color)] t-panel-inset hover:border-[var(--border-strong)]'
                        }`}
                      >
                        {exploitsWeakness && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/25 border border-emerald-400/50 px-1 py-[1px] font-mono-num text-[7px] font-extrabold text-emerald-200 mb-0.5">
                            <Target className="w-2 h-2" /> Na slabinu
                          </span>
                        )}
                        <p
                          className={`font-heading text-[10px] font-extrabold leading-tight truncate ${
                            active ? 'text-amber-300' : 't-text'
                          }`}
                        >
                          {ch.label}
                        </p>
                        <p className="font-mono-num text-[9px] font-bold t-accent-text mt-0.5">
                          {codes.join(' + ')}
                        </p>
                        <p className="text-[7.5px] t-text-muted leading-tight mt-0.5 line-clamp-1">
                          {ch.shortBadge}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dual-card slot selector tabs when combo */}
              {isDualMoment && (
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSetEditingLeg(1)}
                    className={`px-2 py-1.5 rounded-lg border text-left transition ${
                      legNow === 1
                        ? 'border-amber-400 bg-amber-500/18'
                        : 'border-[var(--border-color)] t-panel-inset'
                    }`}
                  >
                    <span className="block font-mono-num text-[8.5px] text-amber-300 font-bold">
                      {momentMeta.slot1Label ?? '1. karta'} (
                      {activeChoiceMeta.userStatCodes.join('+')})
                    </span>
                    <span className="block font-heading text-[11px] font-bold t-text truncate">
                      {selectedSlot1
                        ? `#${selectedSlot1.template.number} ${selectedSlot1.template.lastName}`
                        : 'Vyber 1. kartu ↓'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetEditingLeg(2)}
                    className={`px-2 py-1.5 rounded-lg border text-left transition ${
                      legNow === 2
                        ? 'border-amber-400 bg-amber-500/18'
                        : 'border-[var(--border-color)] t-panel-inset'
                    }`}
                  >
                    <span className="block font-mono-num text-[8.5px] text-amber-300 font-bold">
                      {momentMeta.slot2Label ?? '2. karta'} (
                      {(activeChoiceMeta.slot2StatCodes ?? activeChoiceMeta.userStatCodes).join(
                        '+'
                      )}
                      )
                    </span>
                    <span className="block font-heading text-[11px] font-bold t-text truncate">
                      {selectedSlot2
                        ? `#${selectedSlot2.template.number} ${selectedSlot2.template.lastName}`
                        : 'Vyber 2. kartu ↓'}
                    </span>
                  </button>
                </div>
              )}

              {/* Step 2: Eligible On-Ice Player Cards Strip */}
              <div className="space-y-1">
                <div className="flex items-center justify-between px-0.5 text-[9.5px] font-bold">
                  <span className="t-text-sec uppercase tracking-wide">
                    {isDualMoment
                      ? `2. Vyber kartu — ${
                          legNow === 1
                            ? momentMeta.slot1Label ?? '1. pozice'
                            : momentMeta.slot2Label ?? '2. pozice'
                        }`
                      : '2. Vyber hráče na ledě'}
                  </span>
                  <span className="font-mono-num text-[8.5px] t-text-muted">
                    ❄ = pauza 4 tahy
                  </span>
                </div>

                <div className="flex gap-2 overflow-x-auto pb-1 pt-0.5 px-0.5">
                  {activeCandidates.map((cand) => {
                    const avail = activeAvailMap[cand.template.id] ?? {
                      status: 'READY' as const,
                      selectable: true,
                      chargesLeft: 3,
                      maxCharges: 3,
                      cooldownLeft: 0,
                      overloadPenalty: 0,
                    };
                    const isPicked1 = selectedSlot1?.template.id === cand.template.id;
                    const isPicked2 =
                      isDualMoment && selectedSlot2?.template.id === cand.template.id;
                    const activePick = legNow === 2 ? isPicked2 : isPicked1;
                    const candSta = liveCtrl.getPlayerStamina('HOME', cand);
                    const staColor =
                      candSta > 65 ? '#10B981' : candSta > 42 ? '#F59E0B' : '#EF4444';

                    const candEval = evaluateKeyMomentCardOption(
                      cand,
                      liveCtrl.homeTeam,
                      liveCtrl.awayTeam,
                      activeMoment,
                      false,
                      legNow,
                      0,
                      liveCtrl.momentum,
                      liveCtrl.lengthMode,
                      liveCtrl.tactics,
                      liveCtrl.playerStamina,
                      liveCtrl.playerStamina,
                      selectedPlayChoice,
                      avail.overloadPenalty
                    );

                    const activeSubKeys =
                      legNow === 2 && activeChoiceMeta.user2SubKeys
                        ? activeChoiceMeta.user2SubKeys
                        : activeChoiceMeta.userSubKeys;
                    const abilityMatches =
                      Boolean(cand.template.ability) &&
                      getAbilityTargetSubStats(cand.template).some((k) =>
                        (activeSubKeys as string[]).includes(k)
                      );

                    const statColor = (v: number) =>
                      v >= 85
                        ? 'text-amber-300 bg-amber-500/20 border-amber-400/50'
                        : v >= 80
                        ? 'text-emerald-300 bg-emerald-500/18 border-emerald-400/45'
                        : v >= 75
                        ? 'text-sky-200 bg-sky-500/15 border-sky-400/35'
                        : 'text-rose-300 bg-rose-500/15 border-rose-400/35';

                    const isGoalieCard = cand.template.position === 'G';

                    return (
                      <div
                        key={cand.template.id}
                        className={`relative w-[104px] shrink-0 flex flex-col gap-1 rounded-xl p-1.5 border transition-all duration-200 ${
                          activePick
                            ? 'border-amber-400 bg-amber-500/20 -translate-y-0.5 shadow-[0_8px_18px_rgba(251,191,36,0.28)]'
                            : isPicked1 || isPicked2
                            ? 'border-emerald-400/60 bg-emerald-500/10'
                            : !avail.selectable
                            ? 'border-[var(--border-color)] bg-[var(--surface-2)] opacity-55'
                            : 'border-[var(--border-color)] bg-[var(--surface-2)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[8px] font-mono-num font-bold leading-none px-0.5">
                          <span className="t-text-sec truncate">
                            {isPicked1 && isDualMoment ? '1.' : isPicked2 ? '2.' : ''}
                            {cand.assignedSlot} · {ROLE_SHORT_CS[cand.template.role]}
                          </span>
                          {isGoalieCard ? (
                            <span className="text-sky-300">G</span>
                          ) : (
                            <span
                              className="flex items-center gap-[2px] shrink-0"
                              title={`Zbývá ${avail.chargesLeft}/${avail.maxCharges} nabití`}
                            >
                              {Array.from({ length: Math.min(5, avail.maxCharges) }).map(
                                (_, idx) => (
                                  <span
                                    key={idx}
                                    className={`w-[5px] h-[5px] rounded-full ${
                                      idx < avail.chargesLeft
                                        ? 'bg-amber-400'
                                        : 'bg-slate-600/70'
                                    }`}
                                  />
                                )
                              )}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={!avail.selectable}
                          onClick={() => {
                            if (!avail.selectable) return;
                            audio.playConfirm();
                            onSelectCard(cand, legNow);
                          }}
                          className="relative w-full text-left disabled:cursor-not-allowed"
                        >
                          <HockeyCard
                            template={cand.template}
                            instance={cand.instance}
                            chemistryBonus={cand.chemistryBonus}
                            size="slot"
                          />

                          {abilityMatches && avail.selectable && (
                            <span
                              className="absolute top-1 right-1 z-20 w-4 h-4 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center text-[9px] font-black shadow animate-ability-pulse"
                              title={`Schopnost sedí na tento tah: ${cand.template.ability?.name}`}
                            >
                              ★
                            </span>
                          )}

                          {avail.status === 'EMERGENCY_OVERLOAD' && (
                            <span className="absolute bottom-1 inset-x-1 z-20 rounded bg-amber-500/95 text-slate-950 px-1 py-[1px] text-center font-mono-num text-[7.5px] font-extrabold leading-tight">
                              ⚠ Přetížení {avail.overloadPenalty}
                            </span>
                          )}

                          {avail.status === 'COOLDOWN_LOCKED' && (
                            <div className="absolute inset-0 z-20 rounded-[10px] bg-sky-950/82 backdrop-blur-[1.5px] flex flex-col items-center justify-center text-center p-1">
                              <span className="text-sm leading-none">❄️</span>
                              <span className="font-mono-num text-[8.5px] font-extrabold text-sky-100 mt-1">
                                Střídá
                              </span>
                              <span className="font-mono-num text-[8px] font-bold text-amber-300 mt-0.5">
                                {formatCooldownLabel(avail.cooldownLeft)}
                              </span>
                            </div>
                          )}

                          {avail.status === 'EXHAUSTED_LOCKED' && (
                            <div className="absolute inset-0 z-20 rounded-[10px] bg-slate-950/82 backdrop-blur-[1.5px] flex flex-col items-center justify-center text-center p-1">
                              <span className="font-mono-num text-[9px] font-extrabold text-rose-300">
                                0/{avail.maxCharges}
                              </span>
                              <span className="font-mono-num text-[8px] font-bold text-slate-300 mt-0.5">
                                Vyčerpán
                              </span>
                            </div>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            audio.playCardFlip();
                            onInspectCard(cand);
                          }}
                          className="absolute top-[22px] left-[8px] z-30 w-5 h-5 rounded-full bg-slate-950/85 border border-white/30 text-white text-[10px] font-bold flex items-center justify-center hover:bg-slate-800 shadow"
                          title="Otočit a zobrazit všech 24/18 atributů"
                          aria-label="Inspekce karty"
                        >
                          ↻
                        </button>

                        <div className="grid grid-cols-2 gap-1 pt-0.5">
                          <span
                            className={`rounded border px-1 py-[2px] font-mono-num text-[8px] font-extrabold text-center leading-none ${statColor(
                              candEval.stat1Val
                            )}`}
                          >
                            {candEval.stat1Code} {candEval.stat1Val}
                          </span>
                          <span
                            className={`rounded border px-1 py-[2px] font-mono-num text-[8px] font-extrabold text-center leading-none ${statColor(
                              candEval.stat2Val
                            )}`}
                          >
                            {candEval.stat2Code} {candEval.stat2Val}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-1 px-0.5">
                          {renderMatchupMini(candEval.matchupTier)}
                          <span
                            className="font-mono-num text-[7.5px] font-bold"
                            style={{ color: staColor }}
                          >
                            {candSta}%
                          </span>
                        </div>
                        <div className="h-[3px] w-full rounded-full bg-black/40 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{ width: `${candSta}%`, backgroundColor: staColor }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Pinned Sticky Action Footer (ALWAYS visible without scrolling!) */}
            <div className="px-3 py-2.5 border-t border-[var(--border-color)] bg-[var(--surface-2)] space-y-1.5 shrink-0">
              {!canSubmit ? (
                <div className="rounded-lg border border-dashed border-amber-400/50 bg-amber-500/10 px-2.5 py-1.5 text-center text-[10px] font-bold text-amber-200">
                  {isDualMoment
                    ? !selectedSlot1
                      ? 'Zvol 1. kartu z nabídky výše'
                      : 'Zvol ještě 2. kartu do komba'
                    : 'Zvol hráče z nabídky výše'}
                </div>
              ) : null}

              <div className="grid grid-cols-[1fr_auto] gap-1.5">
                {boostTokensLeft > 0 ? (
                  <button
                    type="button"
                    disabled={!canSubmit}
                    onClick={() => onPlayMoment(true, false)}
                    className="t-btn-primary py-2.5 px-3 rounded-xl text-[11.5px] font-extrabold inline-flex items-center justify-center gap-1.5 shadow-lg disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {isDualMoment
                      ? `Boost kombo (${boostTokensLeft}⚡)`
                      : `Odehrát s Boostem (${boostTokensLeft}⚡)`}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!canSubmit}
                    onClick={() => onPlayMoment(false, false)}
                    className="t-btn-primary py-2.5 px-3 rounded-xl text-[11.5px] font-extrabold inline-flex items-center justify-center gap-1.5 shadow-lg disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {isDualMoment ? 'Odehrát 2 karty' : 'Odehrát tah'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onPlayMoment(false, true)}
                  className="t-btn-ghost px-3 py-2.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1"
                  title="Nechat AI vybrat kartu i taktiku"
                >
                  <Shield className="w-3.5 h-3.5" /> AI
                </button>
              </div>

              {boostTokensLeft > 0 && (
                <button
                  type="button"
                  disabled={!canSubmit}
                  onClick={() => onPlayMoment(false, false)}
                  className="w-full t-btn-ghost py-1.5 px-3 rounded-lg text-[10.5px] font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {isDualMoment
                    ? 'Odehrát kombo bez Boostu'
                    : 'Odehrát kartu bez Boostu'}
                </button>
              )}
            </div>
          </>
        )}

        {/* ===============================================================
            STAGE B: MOMENT_CLASH (1v1 or 2v2 Card Clash Overlay)
           =============================================================== */}
        {stage === 'MOMENT_CLASH' && activeResolution && (
          <div className="flex-1 overflow-y-auto p-3 flex flex-col justify-center">
            <MatchCardClashOverlay
              evaluation={activeResolution.evalResult}
              secondaryEvaluation={activeResolution.secondaryEvalResult}
              scenarioTitle={momentMeta.title}
              playChoiceLabel={activeResolution.playChoiceLabel}
              userWonDuel={activeResolution.userWonDuel}
              visualOutcome={activeResolution.visualOutcome}
              legsWon={activeResolution.legsWon}
              specialEffectLabel={activeResolution.specialEffectLabel}
              usedCardToken={activeResolution.usedCardToken}
              usedSecondaryToken={activeResolution.usedSecondaryToken}
              comboSynergyBonus={activeResolution.comboSynergyBonus}
              comboSynergyLabel={activeResolution.comboSynergyLabel}
              onClashComplete={onClashComplete}
            />
          </div>
        )}

        {/* ===============================================================
            STAGE C: MOMENT_PLAYBACK (2D Ice Action Live)
           =============================================================== */}
        {stage === 'MOMENT_PLAYBACK' && activeResolution && (
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 py-1.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-heading text-xs font-extrabold t-text truncate">
                    {momentMeta.title}
                  </p>
                  <p className="font-mono-num text-[9.5px] t-accent-text truncate">
                    {activeResolution.duelBadge}
                  </p>
                </div>
                {activeResolution.usedCardToken && (
                  <span className="shrink-0 rounded bg-amber-500/20 border border-amber-400/50 px-1.5 py-0.5 font-mono-num text-[8.5px] font-bold text-amber-300">
                    ⚡ BOOST
                  </span>
                )}
              </div>

              {canUse3D && (
                <div className="flex items-center justify-end">
                  <div className="inline-flex items-center gap-1 rounded-full border border-sky-400/45 bg-slate-950/90 p-0.5 text-[9px] font-mono-num font-extrabold">
                    <span className="inline-flex items-center gap-1 px-1.5 text-sky-300">
                      <Box className="w-2.5 h-2.5" /> ADMIN
                    </span>
                    <button
                      type="button"
                      onClick={() => admin3D.setEnabled(false)}
                      className={`rounded-full px-2 py-0.5 transition ${
                        !admin3D.enabled
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      2D
                    </button>
                    <button
                      type="button"
                      onClick={() => admin3D.setEnabled(true)}
                      className={`rounded-full px-2 py-0.5 transition ${
                        admin3D.enabled
                          ? 'bg-cyan-400 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      3D
                    </button>
                  </div>
                </div>
              )}

              {(() => {
                const playbackRinkProps = {
                  mode: 'PLAYBACK' as const,
                  playKind: activeMoment.kind,
                  userTeam: liveCtrl.homeTeam,
                  aiTeam: liveCtrl.awayTeam,
                  userLine:
                    liveCtrl.homeTeam.lines[activeMoment.userLineNumber - 1] ??
                    liveCtrl.homeTeam.lines[0],
                  aiLine:
                    liveCtrl.awayTeam.lines[activeMoment.aiLineNumber - 1] ??
                    liveCtrl.awayTeam.lines[0],
                  activeUserSlot: activeResolution.evalResult.slot,
                  secondaryUserSlot: activeResolution.secondaryEvalResult?.slot,
                  activeOpponentSlot: activeResolution.evalResult.opponentSlot,
                  playChoiceId: activeResolution.playChoiceId,
                  visualOutcome: activeResolution.visualOutcome,
                  postSide: activeResolution.postSide,
                  isPowerPlay: activeMoment.isPowerPlay,
                  strengthLabel: `${activeMoment.strengthBadge} · ${activeMoment.userLineNumber}.L`,
                  defGoaliePulled: activeResolution.defendingGoaliePulled,
                  hitPost: Boolean(activeResolution.hitPost),
                  faceoffSide: activeMoment.faceoffSide,
                  playSide: activeMoment.playSide,
                  attSkaterCount:
                    momentMeta.context === 'USER_ATTACK'
                      ? activeMoment.homeSkatersCount
                      : activeMoment.awaySkatersCount,
                  defSkaterCount:
                    momentMeta.context === 'USER_ATTACK'
                      ? activeMoment.awaySkatersCount
                      : activeMoment.homeSkatersCount,
                  userOnIce: momentUserOnIce,
                  aiOnIce: momentAiOnIce,
                  userWonDuel: activeResolution.userWonDuel,
                  goalScoredBy: activeResolution.goalScoredBy,
                  userGoalHornId,
                  onOutcomeTriggered,
                  onPlaybackComplete,
                };
                return use3DCanvas ? (
                  <Suspense fallback={<Match2DRinkCanvas {...playbackRinkProps} />}>
                    <LazyMatch3DRinkCanvas {...playbackRinkProps} />
                  </Suspense>
                ) : (
                  <Match2DRinkCanvas {...playbackRinkProps} />
                );
              })()}

              <div className="t-panel-inset p-2.5 space-y-0.5">
                {momentOutcomeRevealed ? (
                  <>
                    <p className="font-heading font-bold t-text text-xs">
                      {activeResolution.headline}
                    </p>
                    <p className="t-text-muted text-[10.5px]">{activeResolution.detail}</p>
                  </>
                ) : (
                  <>
                    <p className="font-heading font-bold t-text text-xs">
                      Probíhá akce na ledě: {momentMeta.title}...
                    </p>
                    <p className="t-text-muted text-[10.5px]">
                      #{activeResolution.evalResult.slot.template.number}{' '}
                      {activeResolution.evalResult.slot.template.fullName} v klíčovém souboji!
                    </p>
                  </>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={onPlaybackComplete}
              className="w-full t-btn-ghost py-2 text-xs font-semibold inline-flex items-center justify-center gap-1"
            >
              Pokračovat v zápase <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
