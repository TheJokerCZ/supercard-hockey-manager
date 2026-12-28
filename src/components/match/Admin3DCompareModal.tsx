import React, { Suspense, useMemo, useState } from 'react';
import { Box, Eye, Play, RotateCcw, ShieldCheck, X } from 'lucide-react';
import { UserClubProfile } from '../../types/game';
import { CLUBS } from '../../data/clubs';
import { buildMatchTeamFromClub, buildMatchTeamFromUserProfile } from '../../engine/matchEngine';
import { MomentVisualOutcome } from '../../engine/matchMoments';
import { Match2DRinkCanvas } from './Match2DRinkCanvas';

const LazyMatch3DRinkCanvas = React.lazy(() => import('./Match3DRinkCanvas'));

interface Admin3DCompareModalProps {
  profile: UserClubProfile;
  admin3DEnabled: boolean;
  onToggleAdmin3D: (next: boolean) => void;
  onClose: () => void;
}

type ViewMode = 'BOTH' | 'ONLY_3D' | 'ONLY_2D';
type CompareOutcome = Extract<MomentVisualOutcome, 'GOAL_HOME' | 'GOALIE_SAVE' | 'POST_HIT'>;

const OUTCOME_OPTIONS: Array<{ id: CompareOutcome; label: string }> = [
  { id: 'GOAL_HOME', label: 'GÓL' },
  { id: 'GOALIE_SAVE', label: 'ZÁKROK' },
  { id: 'POST_HIT', label: 'TYČKA' },
];

export const Admin3DCompareModal: React.FC<Admin3DCompareModalProps> = ({
  profile,
  admin3DEnabled,
  onToggleAdmin3D,
  onClose,
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('BOTH');
  const [outcome, setOutcome] = useState<CompareOutcome>('GOAL_HOME');
  const [animMode, setAnimMode] = useState<'PLAYBACK' | 'PREVIEW'>('PLAYBACK');
  const [replayKey, setReplayKey] = useState(0);

  const matchSetup = useMemo(() => {
    const userTeam = buildMatchTeamFromUserProfile(profile);
    const opponentClub =
      CLUBS.find((c) => c.code.toUpperCase() !== profile.shortCode.toUpperCase()) ?? CLUBS[0];
    const aiTeam = buildMatchTeamFromClub(opponentClub);
    const userLine = userTeam.lines[0];
    const aiLine = aiTeam.lines[0];
    return {
      userTeam,
      aiTeam,
      userLine,
      aiLine,
      activeUserSlot: userLine.c,
      activeOpponentSlot: aiTeam.goalie,
    };
  }, [profile]);

  const commonProps = {
    mode: animMode,
    playKind: 'BREAKAWAY' as const,
    userTeam: matchSetup.userTeam,
    aiTeam: matchSetup.aiTeam,
    userLine: matchSetup.userLine,
    aiLine: matchSetup.aiLine,
    activeUserSlot: matchSetup.activeUserSlot,
    activeOpponentSlot: matchSetup.activeOpponentSlot,
    visualOutcome: outcome,
    postSide: 'RIGHT' as const,
    hitPost: outcome === 'POST_HIT',
    goalScoredBy: outcome === 'GOAL_HOME' ? ('HOME' as const) : null,
    userWonDuel: outcome === 'GOAL_HOME',
    userGoalHornId: profile.goalHornId,
    strengthLabel: 'ÚNIK 1v0 · DEMO',
    heightClassName: viewMode === 'BOTH' ? 'h-[196px] sm:h-[228px]' : 'h-[248px] sm:h-[280px]',
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/85 backdrop-blur-md p-2.5 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[780px] rounded-2xl border border-sky-400/40 bg-[#081020] shadow-2xl overflow-hidden flex flex-col max-h-[94dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2 bg-slate-950/70">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 border border-sky-400/50 px-2 py-0.5 text-[9.5px] font-mono-num font-extrabold text-sky-200">
                <ShieldCheck className="w-3 h-3" /> ADMIN ONLY
              </span>
              <h2 className="font-heading text-sm sm:text-base font-extrabold text-white truncate">
                2D vs 3D Diorama — Samostatný únik
              </h2>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5 truncate">
              Situace <code className="text-sky-300">BREAKAWAY</code> · #{matchSetup.activeUserSlot.template.number}{' '}
              {matchSetup.activeUserSlot.template.fullName} vs. {matchSetup.aiTeam.shortCode}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 transition"
            aria-label="Zavřít porovnání"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Controls */}
        <div className="px-3.5 py-2.5 border-b border-white/10 bg-slate-900/50 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1 bg-slate-950/80 p-0.5 rounded-lg border border-white/10">
            {(
              [
                ['BOTH', 'Porovnání (2D + 3D)'],
                ['ONLY_3D', 'Jen 3D'],
                ['ONLY_2D', 'Jen 2D'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setViewMode(id)}
                className={`px-2 py-1 rounded-md font-semibold transition ${
                  viewMode === id
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 bg-slate-950/80 p-0.5 rounded-lg border border-white/10">
            {OUTCOME_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setOutcome(opt.id);
                  setAnimMode('PLAYBACK');
                  setReplayKey((k) => k + 1);
                }}
                className={`px-2 py-1 rounded-md font-mono-num font-bold transition ${
                  outcome === opt.id
                    ? opt.id === 'GOAL_HOME'
                      ? 'bg-amber-400 text-slate-950'
                      : opt.id === 'POST_HIT'
                      ? 'bg-orange-500 text-slate-950'
                      : 'bg-cyan-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setAnimMode((m) => (m === 'PLAYBACK' ? 'PREVIEW' : 'PLAYBACK'));
                setReplayKey((k) => k + 1);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-slate-200 font-semibold transition"
            >
              {animMode === 'PLAYBACK' ? (
                <>
                  <Eye className="w-3.5 h-3.5 text-sky-300" /> Náhled
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 text-emerald-300" /> Přehrát akci
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setAnimMode('PLAYBACK');
                setReplayKey((k) => k + 1);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold transition"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Přehrát znovu
            </button>
          </div>
        </div>

        {/* Canvases */}
        <div className="p-3.5 overflow-y-auto space-y-3">
          <div className={viewMode === 'BOTH' ? 'grid grid-cols-1 md:grid-cols-2 gap-3' : 'grid grid-cols-1'}>
            {(viewMode === 'BOTH' || viewMode === 'ONLY_2D') && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-300 px-0.5">
                  <span>Současná 2D animace (Canvas)</span>
                  <span className="font-mono-num text-[10px] text-slate-400">
                    {viewMode === 'BOTH' ? 'Zvuk ztišen (synchronizováno s 3D)' : 'Originál'}
                  </span>
                </div>
                <Match2DRinkCanvas
                  key={`cmp-2d-${replayKey}-${outcome}-${animMode}-${viewMode}`}
                  {...commonProps}
                  muted={viewMode === 'BOTH'}
                />
              </div>
            )}

            {(viewMode === 'BOTH' || viewMode === 'ONLY_3D') && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-sky-200 px-0.5">
                  <span className="inline-flex items-center gap-1">
                    <Box className="w-3.5 h-3.5 text-cyan-300" /> Nová 3D diorama (Three.js)
                  </span>
                  <span className="font-mono-num text-[10px] text-cyan-300">Varianta 1</span>
                </div>
                <Suspense
                  fallback={
                    <div
                      className={`w-full ${commonProps.heightClassName} rounded-2xl border border-sky-400/30 bg-[#040a16] flex items-center justify-center text-xs text-sky-200`}
                    >
                      Načítám 3D scénu…
                    </div>
                  }
                >
                  <LazyMatch3DRinkCanvas
                    key={`cmp-3d-${replayKey}-${outcome}-${animMode}-${viewMode}`}
                    {...commonProps}
                    muted={false}
                  />
                </Suspense>
              </div>
            )}
          </div>

          {/* Admin Toggle Footer */}
          <div className="rounded-xl border border-sky-400/25 bg-sky-950/30 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="text-[11px] leading-snug">
              <p className="font-bold text-white">Používat 3D v zápasech (jen Admin)</p>
              <p className="text-slate-400">
                Aktivuje 3D taktické diorama pouze pro tvůj účet u podporovaných situací (aktuálně{' '}
                <code className="text-sky-300">BREAKAWAY</code>).
              </p>
            </div>
            <button
              type="button"
              onClick={() => onToggleAdmin3D(!admin3DEnabled)}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border transition shrink-0 ${
                admin3DEnabled
                  ? 'bg-cyan-400 border-cyan-200 text-slate-950'
                  : 'bg-slate-900 border-white/20 text-slate-200 hover:bg-slate-800'
              }`}
            >
              {admin3DEnabled ? '3D Zapnuto' : '3D Vypnuto'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
