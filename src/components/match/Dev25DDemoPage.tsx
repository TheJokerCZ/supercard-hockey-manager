import React, { useMemo, useState } from 'react';
import { Eye, Layers, Play, RotateCcw } from 'lucide-react';
import { CLUBS } from '../../data/clubs';
import { buildMatchTeamFromClub } from '../../engine/matchEngine';
import { MomentVisualOutcome } from '../../engine/matchMoments';
import { Match2DRinkCanvas } from './Match2DRinkCanvas';
import { Match3DRinkCanvas } from './Match3DRinkCanvas';

type CompareOutcome = Extract<MomentVisualOutcome, 'GOAL_HOME' | 'GOALIE_SAVE' | 'POST_HIT'>;

const OUTCOME_OPTIONS: Array<{ id: CompareOutcome; label: string }> = [
  { id: 'GOAL_HOME', label: 'GÓL' },
  { id: 'GOALIE_SAVE', label: 'ZÁKROK' },
  { id: 'POST_HIT', label: 'TYČKA' },
];

export const Dev25DDemoPage: React.FC = () => {
  const [outcome, setOutcome] = useState<CompareOutcome>('GOAL_HOME');
  const [animMode, setAnimMode] = useState<'PLAYBACK' | 'PREVIEW'>('PREVIEW');
  const [replayKey, setReplayKey] = useState(0);
  const [homeClubId, setHomeClubId] = useState('nfb'); // Blades (blue & gold)
  const [awayClubId, setAwayClubId] = useState('fdt'); // Motors (red & white)

  const matchSetup = useMemo(() => {
    const homeClub = CLUBS.find((c) => c.id === homeClubId) ?? CLUBS[1];
    const awayClub = CLUBS.find((c) => c.id === awayClubId && c.id !== homeClub.id) ?? CLUBS[2];
    const userTeam = buildMatchTeamFromClub(homeClub);
    const aiTeam = buildMatchTeamFromClub(awayClub);
    const userLine = userTeam.lines[0];
    const aiLine = aiTeam.lines[0];
    return {
      homeClub,
      awayClub,
      userTeam,
      aiTeam,
      userLine,
      aiLine,
      activeUserSlot: userLine.c,
      activeOpponentSlot: aiTeam.goalie,
    };
  }, [homeClubId, awayClubId]);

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
    userGoalHornId: matchSetup.homeClub.id,
    strengthLabel: `HRA 5v5 · ${matchSetup.homeClub.code} vs ${matchSetup.awayClub.code}`,
    heightClassName: 'h-[320px] sm:h-[400px]',
  };

  return (
    <div className="min-h-dvh w-full bg-[#040a16] text-slate-100 p-4 sm:p-6">
      <div className="max-w-[1280px] mx-auto space-y-4">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/15 border border-cyan-400/50 px-2.5 py-0.5 text-[11px] font-mono font-bold text-cyan-200">
                <Layers className="w-3.5 h-3.5" /> REÁLNÁ 2.5D UKÁZKA
              </span>
              <h1 className="font-heading text-lg sm:text-xl font-extrabold text-white">
                BREAKAWAY — Porovnání skutečné 2D vs 2.5D animace
              </h1>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Používá skutečnou situaci <code className="text-sky-300">BREAKAWAY</code>, skutečné kluby ({matchSetup.homeClub.fullName} vs {matchSetup.awayClub.fullName}), skutečné hráče (
              #{matchSetup.activeUserSlot.template.number} {matchSetup.activeUserSlot.template.fullName} vs #{matchSetup.activeOpponentSlot.template.number} {matchSetup.activeOpponentSlot.template.fullName}
              ) a skutečné přebarvené postavy z <code className="text-sky-300">src/assets/athletes/</code>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={homeClubId}
              onChange={(e) => {
                setHomeClubId(e.target.value);
                setReplayKey((k) => k + 1);
              }}
              className="rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1.5 text-slate-100"
            >
              {CLUBS.map((c) => (
                <option key={c.id} value={c.id}>
                  Domácí: {c.code} ({c.fullName})
                </option>
              ))}
            </select>
            <select
              value={awayClubId}
              onChange={(e) => {
                setAwayClubId(e.target.value);
                setReplayKey((k) => k + 1);
              }}
              className="rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1.5 text-slate-100"
            >
              {CLUBS.filter((c) => c.id !== homeClubId).map((c) => (
                <option key={c.id} value={c.id}>
                  Hosté: {c.code} ({c.fullName})
                </option>
              ))}
            </select>
          </div>
        </header>

        {/* Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-2.5">
          <div className="flex items-center gap-1 bg-slate-900 p-0.5 rounded-lg border border-white/10 text-xs">
            {OUTCOME_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setOutcome(opt.id);
                  setAnimMode('PLAYBACK');
                  setReplayKey((k) => k + 1);
                }}
                className={`px-3 py-1 rounded-md font-bold transition cursor-pointer ${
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

          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                setAnimMode((m) => (m === 'PLAYBACK' ? 'PREVIEW' : 'PLAYBACK'));
                setReplayKey((k) => k + 1);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-slate-200 font-semibold transition cursor-pointer"
            >
              {animMode === 'PLAYBACK' ? (
                <>
                  <Eye className="w-3.5 h-3.5 text-sky-300" /> Taktický náhled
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
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Přehrát znovu
            </button>
          </div>
        </div>

        {/* Side-by-Side Real 2D vs Real 2.5D */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs px-1">
              <span className="font-bold text-slate-200">Současná 2D animace (Match2DRinkCanvas.tsx)</span>
              <span className="font-mono text-slate-400">Zvuk ztišen</span>
            </div>
            <Match2DRinkCanvas
              key={`demo-2d-${replayKey}-${outcome}-${animMode}-${homeClubId}-${awayClubId}`}
              {...commonProps}
              muted
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs px-1">
              <span className="font-bold text-cyan-200">Nová 2.5D diorama (Match3DRinkCanvas.tsx)</span>
              <span className="font-mono text-cyan-300">Three.js + real athletes</span>
            </div>
            <Match3DRinkCanvas
              key={`demo-25d-${replayKey}-${outcome}-${animMode}-${homeClubId}-${awayClubId}`}
              {...commonProps}
              muted={false}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dev25DDemoPage;
