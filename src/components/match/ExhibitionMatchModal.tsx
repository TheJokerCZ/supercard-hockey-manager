import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Bot,
  ChevronDown,
  ChevronUp,
  Coins,
  FastForward,
  Flag,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  MatchLengthMode,
  TacticalPhysicalMode,
  TacticalRiskMode,
  TacticalRotationMode,
  TacticalShootingMode,
  UserClubProfile,
} from '../../types/game';
import { CLUBS } from '../../data/clubs';
import {
  TEST_CUP_10_CONFIG,
  TestCupRound,
  evaluateEventOutcome,
} from '../../data/events';
import {
  MatchEventItem,
  MatchRosterSlot,
  MatchSimulationResult,
  buildMatchTeamFromClub,
  buildMatchTeamFromUserProfile,
  simulateHockeyMatch,
} from '../../engine/matchEngine';
import {
  MATCH_LENGTH_PRESETS,
  ShootoutTacticalChoice,
} from '../../engine/matchMoments';
import { Continuous2DMatchEngine } from '../../engine/sim2d/hockeyAiFsm';
import { pickBestAiContextualOption } from '../../engine/sim2d/contextualDecisions';
import { getEffectiveGoalieSubAttributes } from '../../engine/attributeEngine';
import { getActiveInstanceIds } from '../../engine/cardMath';
import type { MatchCompletionPayload } from '../../store/useGameStore';
import { ClubCrest } from '../club/ClubCrest';
import { HockeyCard } from '../card/HockeyCard';
import { FullRink2DCanvas } from './FullRink2DCanvas';
import { TacticalDecisionOverlay } from './TacticalDecisionOverlay';
import { GameRulesModal } from '../rules/GameRulesModal';
import { audio, useAudioPreferences } from '../../audio/audioEngine';

interface ExhibitionMatchModalProps {
  profile: UserClubProfile;
  isAdmin?: boolean;
  eventRound?: TestCupRound | null;
  onRecordResult: (payload: MatchCompletionPayload) => void;
  onClose: () => void;
}

type DifficultyMode = 'MATCHED' | 'FULL_PIL';
type PostTab = 'FEED' | 'STATS' | 'STARS';
type FeedFilter = 'IMPORTANT' | 'GOAL' | 'PENALTY' | 'ALL';
type StatsPeriodFilter = 'TOTAL' | 0 | 1 | 2 | 3;
type MatchModalStage = 'LOBBY' | 'ARENA' | 'FINISHED';

interface LiveShootoutTracker {
  round: number;
  turn: 'HOME' | 'AWAY';
  homeHistory: Array<'GOAL' | 'SAVE' | 'POST'>;
  awayHistory: Array<'GOAL' | 'SAVE' | 'POST'>;
  homeOrder: MatchRosterSlot[];
  awayOrder: MatchRosterSlot[];
  lastSummary: string | null;
  pendingAttemptOutcome: {
    side: 'HOME' | 'AWAY';
    shooter: MatchRosterSlot;
    tag: 'GOAL' | 'SAVE' | 'POST';
    summary: string;
  } | null;
}

function formatClock(sec: number): string {
  const clamped = Math.min(1200, Math.max(0, Math.round(sec)));
  const mm = String(Math.floor(clamped / 60)).padStart(2, '0');
  const ss = String(clamped % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function formatToi(sec: number): string {
  const mm = Math.floor(sec / 60);
  const ss = String(Math.round(sec % 60)).padStart(2, '0');
  return `${mm}:${ss}`;
}

export const ExhibitionMatchModal: React.FC<ExhibitionMatchModalProps> = ({
  profile,
  eventRound = null,
  onRecordResult,
  onClose,
}) => {
  const isEventMode = Boolean(eventRound);
  const allowQuickSim = isEventMode ? Boolean(TEST_CUP_10_CONFIG.allowQuickSim) : true;
  const { prefs: audioPrefs } = useAudioPreferences();
  const [audioMenuOpen, setAudioMenuOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);

  const [selectedClubId, setSelectedClubId] = useState<string>(() => {
    if (eventRound) return eventRound.clubId;
    const idx = Math.floor(Math.random() * CLUBS.length);
    return CLUBS[idx]?.id ?? 'hkd';
  });
  const [difficulty, setDifficulty] = useState<DifficultyMode>('MATCHED');
  const [lengthMode, setLengthMode] = useState<MatchLengthMode>(
    eventRound ? TEST_CUP_10_CONFIG.lengthMode : 'STANDARD'
  );
  const effectiveClubId = eventRound ? eventRound.clubId : selectedClubId;
  const effectiveLengthMode: MatchLengthMode = eventRound
    ? TEST_CUP_10_CONFIG.lengthMode
    : lengthMode;

  const [stage, setStage] = useState<MatchModalStage>('LOBBY');
  const engineRef = useRef<Continuous2DMatchEngine | null>(null);
  const [, setSyncTick] = useState(0);
  const [finalResult, setFinalResult] = useState<MatchSimulationResult | null>(null);
  const rewardClaimedRef = useRef(false);

  // Live Arena Controls
  const [speedMultiplier, setSpeedMultiplier] = useState<1 | 2 | 4>(2);
  const [isPaused, setIsPaused] = useState(false);
  const [aiAutoLocked, setAiAutoLocked] = useState(false);
  const [coachDrawerOpen, setCoachDrawerOpen] = useState(false);
  const [studioDrawerOpen, setStudioDrawerOpen] = useState(false);
  const [intermissionSecLeft, setIntermissionSecLeft] = useState<number | null>(null);

  // Tactical Decision Selection State
  const [selectedOptionId, setSelectedOptionId] = useState<string>('');
  const [boostArmed, setBoostArmed] = useState<boolean>(false);
  const [inspectedSlot, setInspectedSlot] = useState<MatchRosterSlot | null>(null);
  const [inspectorFlipped, setInspectorFlipped] = useState(true);

  // Shootout Tracker
  const [shootout, setShootout] = useState<LiveShootoutTracker | null>(null);

  // Studio Drawer / Post-Match Tabs
  const [activeTab, setActiveTab] = useState<PostTab>('FEED');
  const [feedFilter, setFeedFilter] = useState<FeedFilter>('IMPORTANT');
  const [statsPeriod, setStatsPeriod] = useState<StatsPeriodFilter>('TOTAL');
  const [showPlayerBoxscore, setShowPlayerBoxscore] = useState(false);

  const activeRosterCount = useMemo(() => getActiveInstanceIds(profile).size, [profile]);
  const userSetup = useMemo(() => buildMatchTeamFromUserProfile(profile), [profile]);
  const opponentClub = useMemo(
    () => CLUBS.find((c) => c.id === effectiveClubId) ?? CLUBS[0],
    [effectiveClubId]
  );
  const opponentPreview = useMemo(
    () =>
      buildMatchTeamFromClub(
        opponentClub,
        eventRound
          ? eventRound.targetOvr
          : difficulty === 'MATCHED'
          ? userSetup.avgOvr
          : undefined
      ),
    [opponentClub, eventRound, difficulty, userSetup.avgOvr]
  );

  const finalizeMatch = useCallback(
    (sim: MatchSimulationResult) => {
      setFinalResult(sim);
      setAiAutoLocked(false);
      setIsPaused(false);
      setIntermissionSecLeft(null);
      setCoachDrawerOpen(false);
      setStudioDrawerOpen(false);
      setStage('FINISHED');

      if (!rewardClaimedRef.current) {
        rewardClaimedRef.current = true;
        const won = sim.winner === 'HOME';
        const reward = eventRound
          ? evaluateEventOutcome(won, sim.wentToOvertime, sim.wentToShootout).coinReward
          : 0;
        onRecordResult({
          category: eventRound ? 'EVENT' : 'EXHIBITION',
          eventId: eventRound ? TEST_CUP_10_CONFIG.id : undefined,
          roundNumber: eventRound?.roundNumber,
          opponentTargetOvr: eventRound?.targetOvr,
          won,
          coinReward: reward,
          result: sim,
          opponentClubId: opponentClub.id,
          lengthMode: effectiveLengthMode,
        });
        if (won) audio.playMatchVictory();
        else audio.playMatchDefeat();
      }
    },
    [effectiveLengthMode, eventRound, onRecordResult, opponentClub.id]
  );

  const startInstantSimulation = () => {
    rewardClaimedRef.current = false;
    const sim = simulateHockeyMatch(userSetup, opponentPreview, effectiveLengthMode);
    setActiveTab('FEED');
    setFeedFilter('IMPORTANT');
    finalizeMatch(sim);
  };

  const startLive2DMatch = () => {
    rewardClaimedRef.current = false;
    const eng = new Continuous2DMatchEngine(userSetup, opponentPreview, effectiveLengthMode);
    engineRef.current = eng;
    setFinalResult(null);
    setIsPaused(false);
    setAiAutoLocked(false);
    setCoachDrawerOpen(false);
    setStudioDrawerOpen(false);
    setIntermissionSecLeft(null);
    setSelectedOptionId('');
    setBoostArmed(false);
    setShootout(null);
    setActiveTab('FEED');
    setFeedFilter('IMPORTANT');
    setStatsPeriod('TOTAL');
    setStage('ARENA');
    setSyncTick((v) => v + 1);
  };

  const engine = engineRef.current;
  const activeSituation = engine?.activeSituation ?? null;

  // Reset default option & boost toggle whenever a new contextual situation phase opens
  useEffect(() => {
    if (!activeSituation) return;
    setSelectedOptionId(activeSituation.options[0]?.id ?? '');
    setBoostArmed(false);
    setCoachDrawerOpen(false);
  }, [activeSituation?.id]);

  // Sync callback invoked by FullRink2DCanvas on phase transitions, events, or 6 Hz tick
  const handleEngineSync = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;

    if (eng.phase === 'MATCH_FINISHED' && stage === 'ARENA') {
      finalizeMatch(eng.buildFinalResult());
      return;
    }

    if (eng.phase === 'SHOOTOUT_READY') {
      setShootout((prev) => {
        if (!prev) {
          return {
            round: 1,
            turn: 'HOME',
            homeHistory: [],
            awayHistory: [],
            homeOrder: eng.getTopShootoutOrder('HOME'),
            awayOrder: eng.getTopShootoutOrder('AWAY'),
            lastSummary: null,
            pendingAttemptOutcome: null,
          };
        }
        if (!prev.pendingAttemptOutcome) return prev;

        // Commit completed live 2D shootout attempt!
        const { side, shooter, tag, summary } = prev.pendingAttemptOutcome;
        const nextHome = side === 'HOME' ? [...prev.homeHistory, tag] : prev.homeHistory;
        const nextAway = side === 'AWAY' ? [...prev.awayHistory, tag] : prev.awayHistory;

        if (side === 'HOME') {
          return {
            ...prev,
            turn: 'AWAY',
            homeHistory: nextHome,
            lastSummary: summary,
            pendingAttemptOutcome: null,
          };
        }

        const hGoals = nextHome.filter((x) => x === 'GOAL').length;
        const aGoals = nextAway.filter((x) => x === 'GOAL').length;
        const completedRound = prev.round;
        const remStd = Math.max(0, 5 - completedRound);

        let winSide: 'HOME' | 'AWAY' | null = null;
        if (completedRound < 5) {
          if (hGoals > aGoals + remStd) winSide = 'HOME';
          else if (aGoals > hGoals + remStd) winSide = 'AWAY';
        } else if (hGoals !== aGoals) {
          winSide = hGoals > aGoals ? 'HOME' : 'AWAY';
        } else if (completedRound >= 10) {
          winSide = 'HOME';
        }

        if (winSide) {
          const hero =
            winSide === 'HOME'
              ? prev.homeOrder[(completedRound - 1) % prev.homeOrder.length]
              : shooter;
          eng.finalizeShootoutWinner(winSide, hero, hGoals, aGoals);
          queueMicrotask(() => finalizeMatch(eng.buildFinalResult()));
          return {
            ...prev,
            homeHistory: nextHome,
            awayHistory: nextAway,
            lastSummary: summary,
            pendingAttemptOutcome: null,
          };
        }

        return {
          ...prev,
          round: completedRound + 1,
          turn: 'HOME',
          homeHistory: nextHome,
          awayHistory: nextAway,
          lastSummary: summary,
          pendingAttemptOutcome: null,
        };
      });
    }

    setSyncTick((v) => v + 1);
  }, [finalizeMatch, stage]);

  const handleConfirmContextualOption = (optionId: string, useBoost: boolean) => {
    const eng = engineRef.current;
    if (!eng || !eng.activeSituation) return;
    eng.submitSituationChoice(optionId, useBoost);
    setBoostArmed(false);
    setSyncTick((v) => v + 1);
  };

  const handleAiSingleTurn = () => {
    const eng = engineRef.current;
    if (!eng || !eng.activeSituation) return;
    const pick = pickBestAiContextualOption(eng.activeSituation);
    eng.submitSituationChoice(pick.id, false);
    setBoostArmed(false);
    setSyncTick((v) => v + 1);
  };

  const handleStartNextPeriod = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    setIntermissionSecLeft(null);
    eng.startNextPeriod();
    setSyncTick((v) => v + 1);
  }, []);

  // Auto-advance intermission countdown when AI Auto is locked
  useEffect(() => {
    if (stage !== 'ARENA' || engine?.phase !== 'PERIOD_ENDED' || !aiAutoLocked) {
      setIntermissionSecLeft(null);
      return;
    }
    if (intermissionSecLeft === null) {
      setIntermissionSecLeft(6);
      return;
    }
    if (intermissionSecLeft <= 0) {
      handleStartNextPeriod();
      return;
    }
    const t = window.setTimeout(() => {
      setIntermissionSecLeft((p) => (p === null ? null : p - 1));
    }, 1000);
    return () => window.clearTimeout(t);
  }, [aiAutoLocked, engine?.phase, handleStartNextPeriod, intermissionSecLeft, stage]);

  const handleLaunchShootoutAttempt = useCallback(
    (choice?: ShootoutTacticalChoice) => {
      const eng = engineRef.current;
      if (!eng || !shootout || eng.phase !== 'SHOOTOUT_READY' || shootout.pendingAttemptOutcome) {
        return;
      }
      const isHomeTurn = shootout.turn === 'HOME';
      const idx = (shootout.round - 1) % shootout.homeOrder.length;
      const shooter = isHomeTurn ? shootout.homeOrder[idx] : shootout.awayOrder[idx];
      const res = eng.startLiveShootoutRun(shootout.turn, shooter, choice);
      const tag: 'GOAL' | 'SAVE' | 'POST' = res.isGoal ? 'GOAL' : res.hitPost ? 'POST' : 'SAVE';
      setShootout({
        ...shootout,
        pendingAttemptOutcome: {
          side: shootout.turn,
          shooter,
          tag,
          summary: res.summaryText,
        },
      });
      setSyncTick((v) => v + 1);
    },
    [shootout]
  );

  // Auto-play shootout under AI Auto lock
  useEffect(() => {
    if (
      stage !== 'ARENA' ||
      engine?.phase !== 'SHOOTOUT_READY' ||
      !aiAutoLocked ||
      !shootout ||
      shootout.pendingAttemptOutcome
    ) {
      return;
    }
    const t = window.setTimeout(() => {
      handleLaunchShootoutAttempt();
    }, 850);
    return () => window.clearTimeout(t);
  }, [aiAutoLocked, engine?.phase, handleLaunchShootoutAttempt, shootout, stage]);

  const handleSkipRemaining = () => {
    const eng = engineRef.current;
    if (!eng) return;
    const sim = eng.skipRemainingToFinish();
    finalizeMatch(sim);
  };

  const handleSetTactic = (
    patch:
      | { risk: TacticalRiskMode }
      | { shooting: TacticalShootingMode }
      | { physical: TacticalPhysicalMode }
      | { rotation: TacticalRotationMode }
  ) => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.setTactics(patch);
    setSyncTick((v) => v + 1);
  };

  const displayResult = finalResult ?? (engine ? engine.buildFinalResult() : null);
  const liveCounts = engine ? engine.getSkaterCounts(engine.period === 4) : null;

  const filteredEvents = useMemo(() => {
    if (!displayResult) return [];
    const list = displayResult.events;
    if (feedFilter === 'GOAL') return list.filter((e) => e.kind === 'GOAL' || e.kind === 'SHOOTOUT');
    if (feedFilter === 'PENALTY') return list.filter((e) => e.kind === 'PENALTY' || e.kind === 'PENALTY_END');
    if (feedFilter === 'IMPORTANT') {
      return list.filter(
        (e) =>
          e.importance === 'GOAL' ||
          e.importance === 'IMPORTANT' ||
          e.importance === 'PENALTY' ||
          e.kind === 'GOAL' ||
          e.kind === 'PENALTY' ||
          e.kind === 'POST_HIT' ||
          e.kind === 'PERIOD_END' ||
          e.kind === 'GOALIE_CHANGE' ||
          e.kind === 'INJURY'
      );
    }
    return list;
  }, [displayResult, feedFilter, engine?.events.length]);

  const coinRewardEarned =
    finalResult && eventRound
      ? evaluateEventOutcome(
          finalResult.winner === 'HOME',
          finalResult.wentToOvertime,
          finalResult.wentToShootout
        ).coinReward
      : 0;

  const renderEventStyle = (ev: MatchEventItem) => {
    if (ev.kind === 'GOAL' || ev.kind === 'SHOOTOUT') {
      return ev.teamSide === 'HOME'
        ? 'border-emerald-400/50 bg-emerald-500/12'
        : 'border-rose-400/50 bg-rose-500/12';
    }
    if (ev.kind === 'PENALTY') return 'border-amber-400/50 bg-amber-500/10';
    if (ev.kind === 'POST_HIT') return 'border-yellow-400/45 bg-yellow-500/10';
    if (ev.kind === 'INJURY' || ev.kind === 'GOALIE_CHANGE' || ev.kind === 'TIMEOUT') {
      return 'border-sky-400/40 bg-sky-500/10';
    }
    if (ev.kind === 'PERIOD_END') return 'border-white/20 bg-slate-800/70';
    return 'border-white/10 bg-slate-900/70';
  };

  const renderBroadcastStudioContent = (res: MatchSimulationResult) => (
    <>
      <div className="px-3.5 pt-2 shrink-0">
        <div className="grid grid-cols-3 p-0.5 rounded-xl bg-slate-900 border border-white/10">
          {(
            [
              ['FEED', `Události (${res.events.length})`],
              ['STATS', 'Statistiky'],
              ['STARS', '3 hvězdy'],
            ] as Array<[PostTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`py-1.5 text-[11px] font-bold rounded-[9px] transition ${
                activeTab === id ? 't-btn-primary' : 'text-slate-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-2 min-h-0">
        {activeTab === 'FEED' && (
          <>
            <div className="flex items-center gap-1 pb-1 flex-wrap">
              {(
                [
                  ['IMPORTANT', 'Důležité'],
                  ['GOAL', 'Góly'],
                  ['PENALTY', 'Tresty'],
                  ['ALL', `Všechno (${res.events.length})`],
                ] as Array<[FeedFilter, string]>
              ).map(([f, label]) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFeedFilter(f)}
                  className={`px-2.5 py-0.5 rounded-full text-[9.5px] font-bold transition ${
                    feedFilter === f
                      ? 'bg-sky-500 text-slate-950'
                      : 'bg-slate-900 border border-white/10 text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {filteredEvents.length === 0 ? (
              <p className="text-center text-xs text-slate-400 py-6">
                Zatím žádné vyfiltrované události...
              </p>
            ) : (
              [...filteredEvents].reverse().map((ev) => (
                <div key={ev.id} className={`rounded-xl border p-2.5 ${renderEventStyle(ev)}`}>
                  <div className="flex items-center justify-between gap-2 text-[9.5px]">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono-num font-extrabold px-1.5 py-0.5 rounded bg-black/40 text-white">
                        {ev.cumTimeStr ?? ev.timeStr}
                      </span>
                      <span className="font-mono-num font-bold text-slate-300">
                        {ev.teamSide === 'HOME' ? res.homeTeam.shortCode : res.awayTeam.shortCode}
                      </span>
                      {ev.strengthBadge && (
                        <span className="rounded bg-slate-800 text-amber-300 px-1 py-[1px] font-mono-num text-[8.5px] font-bold">
                          {ev.strengthBadge}
                        </span>
                      )}
                    </div>
                    {ev.duelBadge && (
                      <span className="font-mono-num text-[8.5px] font-bold text-sky-300 truncate max-w-[165px]">
                        {ev.duelBadge}
                      </span>
                    )}
                  </div>
                  <p className="font-heading text-xs font-bold text-white mt-1 leading-snug">
                    {ev.headline}
                  </p>
                  <p className="text-[10px] text-slate-300 mt-0.5 leading-snug">{ev.detail}</p>
                  {ev.plusPlayers && ev.minusPlayers && (
                    <div className="mt-1.5 pt-1 border-t border-white/10 flex flex-col gap-0.5 text-[9px] font-mono-num">
                      <span className="text-emerald-300 truncate">+ {ev.plusPlayers.join(', ')}</span>
                      <span className="text-rose-300 truncate">− {ev.minusPlayers.join(', ')}</span>
                    </div>
                  )}
                </div>
              ))
            )}
          </>
        )}

        {activeTab === 'STATS' && (
          <div className="space-y-2">
            <div className="flex items-center gap-1">
              {(
                [
                  ['TOTAL', 'Celkem'],
                  [0, '1. tř.'],
                  [1, '2. tř.'],
                  [2, '3. tř.'],
                  [3, 'PP'],
                ] as Array<[StatsPeriodFilter, string]>
              ).map(([p, lbl]) => (
                <button
                  key={String(p)}
                  type="button"
                  onClick={() => setStatsPeriod(p)}
                  className={`flex-1 py-1 rounded-md text-[9.5px] font-bold ${
                    statsPeriod === p
                      ? 'bg-sky-500 text-slate-950'
                      : 'bg-slate-900 border border-white/10 text-slate-300'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {(statsPeriod === 'TOTAL'
              ? [
                  { label: 'Střely na bránu', h: res.homeStats.shots, a: res.awayStats.shots },
                  {
                    label: 'Střely mimo (Tyčky)',
                    h: `${res.homeStats.shotsWide} (${res.homeStats.postsHit})`,
                    a: `${res.awayStats.shotsWide} (${res.awayStats.postsHit})`,
                    hv: res.homeStats.shotsWide,
                    av: res.awayStats.shotsWide,
                  },
                  {
                    label: 'Vhazování (Buly %)',
                    h: `${res.homeStats.faceoffsWon} (${Math.round(
                      (res.homeStats.faceoffsWon / Math.max(1, res.homeStats.faceoffsTotal)) * 100
                    )}%)`,
                    a: `${res.awayStats.faceoffsWon} (${Math.round(
                      (res.awayStats.faceoffsWon / Math.max(1, res.awayStats.faceoffsTotal)) * 100
                    )}%)`,
                    hv: res.homeStats.faceoffsWon,
                    av: res.awayStats.faceoffsWon,
                  },
                  { label: 'Hity', h: res.homeStats.hits, a: res.awayStats.hits },
                  { label: 'Zblokované střely', h: res.homeStats.blockedShots, a: res.awayStats.blockedShots },
                  {
                    label: 'Přesilovky',
                    h: `${res.homeStats.powerPlayGoals}/${res.homeStats.powerPlays}`,
                    a: `${res.awayStats.powerPlayGoals}/${res.awayStats.powerPlays}`,
                    hv: res.homeStats.powerPlayGoals,
                    av: res.awayStats.powerPlayGoals,
                  },
                  { label: 'Trestné minuty (TM)', h: res.homeStats.penaltyMinutes, a: res.awayStats.penaltyMinutes },
                ]
              : [
                  { label: 'Branky', h: res.homeStats.periodGoals[statsPeriod], a: res.awayStats.periodGoals[statsPeriod] },
                  { label: 'Střely na bránu', h: res.homeStats.periodShots[statsPeriod], a: res.awayStats.periodShots[statsPeriod] },
                  { label: 'Vyhraná buly', h: res.homeStats.periodFaceoffsWon[statsPeriod], a: res.awayStats.periodFaceoffsWon[statsPeriod] },
                  { label: 'Hity', h: res.homeStats.periodHits[statsPeriod], a: res.awayStats.periodHits[statsPeriod] },
                  { label: 'Bloky', h: res.homeStats.periodBlocks[statsPeriod], a: res.awayStats.periodBlocks[statsPeriod] },
                  { label: 'Trestné minuty', h: res.homeStats.periodPIM[statsPeriod], a: res.awayStats.periodPIM[statsPeriod] },
                ]
            ).map((row) => {
              const hv = typeof row.h === 'number' ? row.h : (row as { hv?: number }).hv ?? 0;
              const av = typeof row.a === 'number' ? row.a : (row as { av?: number }).av ?? 0;
              const sum = hv + av || 1;
              return (
                <div key={row.label} className="rounded-xl bg-slate-900/80 border border-white/10 p-2 space-y-1">
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span className="font-mono-num font-bold text-white">{row.h}</span>
                    <span className="text-[10px] text-slate-400">{row.label}</span>
                    <span className="font-mono-num font-bold text-white">{row.a}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-rose-500/35 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-sky-400"
                      style={{
                        width: `${hv === 0 && av === 0 ? 50 : Math.round((hv / sum) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              onClick={() => setShowPlayerBoxscore((v) => !v)}
              className="w-full rounded-xl border border-white/15 bg-slate-900 hover:bg-slate-800 py-2 text-[11px] font-bold text-slate-200 inline-flex items-center justify-center gap-1"
            >
              {showPlayerBoxscore ? 'Skrýt statistiky hráčů' : 'Zobrazit statistiky hráčů v zápase'}
              {showPlayerBoxscore ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>

            {showPlayerBoxscore && (
              <div className="rounded-xl bg-slate-900/90 border border-white/10 overflow-x-auto">
                <table className="w-full text-[9.5px] font-mono-num border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 text-left text-slate-400">
                      <th className="py-1.5 pl-2 pr-1">Hráč</th>
                      <th className="text-center px-1">G</th>
                      <th className="text-center px-1">A</th>
                      <th className="text-center px-1">+/-</th>
                      <th className="text-center px-1">S</th>
                      <th className="text-center px-1">H</th>
                      <th className="text-center px-1">B</th>
                      <th className="text-center px-1">TM</th>
                      <th className="text-center px-1">STA</th>
                      <th className="text-right pr-2 pl-1">TOI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {Object.values(res.playerStats)
                      .filter((p) => p.teamSide === 'HOME' && p.position !== 'G' && (p.toiSec > 0 || p.shots > 0))
                      .sort((a, b) => b.goals + b.assists - (a.goals + a.assists) || b.shots - a.shots)
                      .map((p) => {
                        const staPct = Math.round(p.stamina ?? 100);
                        return (
                          <tr key={p.playerId}>
                            <td className="py-1 pl-2 pr-1 font-sans font-semibold text-white truncate max-w-[110px]">
                              {p.fullName.split(' ').slice(-1)[0]}
                            </td>
                            <td className="text-center px-1 text-white font-bold">{p.goals}</td>
                            <td className="text-center px-1 text-slate-300">{p.assists}</td>
                            <td
                              className={`text-center px-1 font-bold ${
                                p.plusMinus > 0
                                  ? 'text-emerald-400'
                                  : p.plusMinus < 0
                                  ? 'text-rose-400'
                                  : 'text-slate-400'
                              }`}
                            >
                              {p.plusMinus > 0 ? `+${p.plusMinus}` : p.plusMinus}
                            </td>
                            <td className="text-center px-1 text-slate-300">{p.shots}</td>
                            <td className="text-center px-1 text-slate-300">{p.hits}</td>
                            <td className="text-center px-1 text-slate-300">{p.blocks}</td>
                            <td className="text-center px-1 text-slate-300">{p.pim}</td>
                            <td
                              className={`text-center px-1 font-bold ${
                                staPct > 65
                                  ? 'text-emerald-400'
                                  : staPct > 42
                                  ? 'text-amber-400'
                                  : 'text-rose-400'
                              }`}
                            >
                              {staPct}%
                            </td>
                            <td className="text-right pr-2 pl-1 text-slate-400">{formatToi(p.toiSec)}</td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === 'STARS' && (
          <div className="space-y-2">
            {res.threeStars.map((star, idx) => (
              <div
                key={`${star.teamSide}-${star.playerId}`}
                className="rounded-xl bg-slate-900/85 border border-white/10 p-3 flex items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-amber-400/20 border border-amber-400/50 text-amber-300 flex items-center justify-center font-mono-num text-xs font-extrabold shrink-0">
                    {idx + 1}★
                  </div>
                  <div className="min-w-0">
                    <p className="font-heading text-xs font-bold text-white truncate">
                      {star.fullName}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      {star.teamSide === 'HOME' ? res.homeTeam.name : res.awayTeam.name} · {star.slot}
                    </p>
                  </div>
                </div>
                <div className="text-right font-mono-num text-[10.5px] shrink-0">
                  {star.position === 'G' ? (
                    <>
                      <p className="font-bold text-sky-300">
                        {star.saves}/{star.shotsAgainst} zák.
                      </p>
                      <p className="text-[9.5px] text-slate-400">
                        {star.shotsAgainst > 0
                          ? `${Math.round((star.saves / star.shotsAgainst) * 100)} %`
                          : '—'}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="font-bold text-sky-300">
                        {star.goals}G + {star.assists}A
                      </p>
                      <p className="text-[9.5px] text-slate-400">
                        {star.shots} stř · {star.hits} hit · {star.blocks} blk
                      </p>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );

  // =========================================================================
  // STAGE 2: FULL-SCREEN LIVE 2D ARENA
  // =========================================================================
  if (stage === 'ARENA' && engine && liveCounts) {
    const recentEvents = engine.events.slice(-2).reverse();
    const periodTag =
      engine.phase === 'SHOOTOUT_READY' || engine.phase === 'SHOOTOUT_SKATING'
        ? `NÁJEZDY · ${shootout?.round ?? 1}. SÉRIE`
        : engine.period === 4
        ? `PP 3v3 · ${formatClock(engine.clockSec)}`
        : `${engine.period}. TŘ · ${formatClock(engine.clockSec)}`;

    return (
      <div className="fixed inset-0 z-50 w-screen h-dvh flex flex-col bg-[#030712] text-slate-100 overflow-hidden select-none">
        {/* 1. TOP BROADCAST SCOREBUG BAR */}
        <header className="relative z-30 shrink-0 px-2.5 sm:px-4 py-1.5 bg-slate-950/92 border-b border-white/12 flex flex-wrap items-center justify-between gap-2">
          {/* Score + Teams + Strength */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="flex items-center gap-1.5">
              <ClubCrest
                crest={userSetup.crest}
                primaryColor={userSetup.primaryColor}
                secondaryColor={userSetup.secondaryColor}
                size={26}
              />
              <div className="leading-none">
                <span className="font-heading text-xs sm:text-sm font-extrabold text-white block">
                  {userSetup.shortCode}
                </span>
                <span className="font-mono-num text-[8.5px] text-slate-400">
                  SOG {engine.homeStats.shots}
                </span>
              </div>
            </div>

            <div className="px-2.5 py-0.5 rounded-xl bg-slate-900 border border-white/15 text-center">
              <span className="font-mono-num text-lg sm:text-xl font-black text-white leading-none">
                {engine.homeStats.goals} : {engine.awayStats.goals}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="leading-none text-right">
                <span className="font-heading text-xs sm:text-sm font-extrabold text-white block">
                  {opponentPreview.shortCode}
                </span>
                <span className="font-mono-num text-[8.5px] text-slate-400">
                  SOG {engine.awayStats.shots}
                </span>
              </div>
              <ClubCrest
                crest={opponentPreview.crest}
                primaryColor={opponentPreview.primaryColor}
                secondaryColor={opponentPreview.secondaryColor}
                size={26}
              />
            </div>

            <div className="pl-1 sm:pl-2 border-l border-white/10 flex items-center gap-1.5">
              <span className="font-mono-num text-[10.5px] sm:text-xs font-extrabold text-sky-300">
                {periodTag}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 font-mono-num text-[9px] font-extrabold ${
                  liveCounts.homeHasPP
                    ? 'bg-emerald-500/25 border border-emerald-400/50 text-emerald-200'
                    : liveCounts.awayHasPP
                    ? 'bg-rose-500/25 border border-rose-400/50 text-rose-200'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                {liveCounts.strengthForHome}
                {liveCounts.shortestPenaltySec > 0
                  ? ` ${formatClock(liveCounts.shortestPenaltySec)}`
                  : ''}
              </span>
            </div>
          </div>

          {/* Right Controls: Boosts, Speed 1x/2x/4x, Pause, AI Auto, Sim to End, Audio */}
          <div className="flex items-center gap-1 sm:gap-1.5 ml-auto">
            <span className="hidden md:inline-flex items-center gap-0.5 rounded-full bg-amber-500/18 border border-amber-400/45 px-2 py-0.5 font-mono-num text-[9.5px] font-extrabold text-amber-300">
              <Zap className="w-3 h-3" />
              {engine.boostTokensLeft}/{engine.boostTokensMax}
            </span>

            <div className="inline-flex items-center rounded-lg bg-slate-900 border border-white/12 p-0.5 font-mono-num text-[9.5px] font-bold">
              {([1, 2, 4] as const).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => {
                    setSpeedMultiplier(spd);
                    setIsPaused(false);
                  }}
                  className={`px-1.5 py-0.5 rounded transition ${
                    !isPaused && speedMultiplier === spd
                      ? 'bg-sky-500 text-slate-950 font-extrabold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {spd}×
                </button>
              ))}
              <button
                type="button"
                onClick={() => setIsPaused((p) => !p)}
                className={`px-1.5 py-0.5 rounded transition ${
                  isPaused ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
                title={isPaused ? 'Pokračovat ve hře' : 'Pozastavit hru'}
              >
                {isPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setAiAutoLocked((v) => !v)}
              className={`px-2 py-1 rounded-lg border text-[10px] font-bold inline-flex items-center gap-1 transition ${
                aiAutoLocked
                  ? 'border-emerald-400/70 bg-emerald-500/22 text-emerald-200'
                  : 'border-white/15 bg-slate-900 text-slate-300 hover:text-white'
              }`}
              title="Automatické AI řešení klíčových situací se zachováním živého 2D přenosu"
            >
              {aiAutoLocked ? <Lock className="w-3 h-3" /> : <Bot className="w-3 h-3" />}
              <span className="hidden sm:inline">AI Auto</span>
            </button>

            {allowQuickSim && (
              <button
                type="button"
                onClick={handleSkipRemaining}
                className="px-2 py-1 rounded-lg border border-white/15 bg-slate-900 hover:bg-slate-800 text-[10px] font-bold text-slate-200 inline-flex items-center gap-1 transition"
                title="Okamžitě dosimulovat zbytek zápasu"
              >
                <FastForward className="w-3 h-3 text-amber-300" />
                <span className="hidden lg:inline">Dosimulovat</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setStudioDrawerOpen((v) => !v)}
              className={`px-2 py-1 rounded-lg border text-[10px] font-bold inline-flex items-center gap-1 transition ${
                studioDrawerOpen
                  ? 'border-sky-400 bg-sky-500/22 text-sky-200'
                  : 'border-white/15 bg-slate-900 hover:bg-slate-800 text-slate-200'
              }`}
              title="Výpis událostí a statistiky zápasu"
            >
              <BarChart3 className="w-3 h-3 text-sky-400" />
              <span className="hidden sm:inline">Výpis & Stat.</span>
              <span className="rounded bg-white/10 px-1 py-[1px] font-mono-num text-[8.5px] leading-none">
                {engine.events.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => audio.toggleMaster()}
              className="w-7 h-7 rounded-lg bg-slate-900 border border-white/12 flex items-center justify-center text-slate-300 hover:text-white"
              title="Přepnout zvuk zápasu"
            >
              {audioPrefs.masterEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-sky-300" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-slate-500" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              className="w-7 h-7 rounded-lg bg-slate-900 border border-white/12 flex items-center justify-center text-slate-300 hover:text-white"
              title="Pravidla herního systému"
            >
              <BookOpen className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* 2. FULL-BLEED 2D RINK VIEWPORT + CONTEXTUAL HUD OVERLAYS */}
        <div className="relative flex-1 min-h-0 w-full overflow-hidden">
          <FullRink2DCanvas
            engine={engine}
            speedMultiplier={speedMultiplier}
            isPaused={isPaused}
            aiAutoLocked={aiAutoLocked}
            highlightedOptionId={selectedOptionId || null}
            boostArmed={boostArmed && engine.boostTokensLeft > 0}
            userGoalHornId={profile.goalHornId}
            onEngineSync={handleEngineSync}
          />

          {/* Top-Center Floating Arena Badges (Stoppage/Faceoff, Slow-Mo Lead-In, Delayed Penalty, Execution Verdict, Goal Alert) */}
          <div className="pointer-events-none absolute top-2.5 inset-x-3 z-20 flex flex-col items-center gap-1.5">
            {(engine.phase === 'STOPPAGE_WHISTLE' || engine.phase === 'FACEOFF_SETUP') &&
              engine.activeStoppageBanner && (
                <div className="rounded-full border border-sky-400/70 bg-slate-950/90 backdrop-blur-md px-3.5 py-1 font-mono-num text-[10px] font-extrabold text-sky-200 inline-flex items-center gap-1.5 shadow-xl">
                  <span>⏸ {engine.activeStoppageBanner.label}</span>
                  <span className="text-slate-400">·</span>
                  <span className="text-amber-300">{engine.activeStoppageBanner.spotLabel}</span>
                </div>
              )}

            {engine.phase === 'SITUATION_SLOWMO' &&
              engine.situationLeadInSec > 0 &&
              activeSituation &&
              !aiAutoLocked && (
                <div className="rounded-xl border border-amber-400/80 bg-slate-950/90 backdrop-blur-md px-4 py-1.5 shadow-2xl animate-subtle-pop text-center">
                  <p className="font-heading text-xs sm:text-sm font-black text-amber-300">
                    ⚡ KLÍČOVÝ MOMENT — {activeSituation.title}
                  </p>
                </div>
              )}

            {engine.delayedOffsideSide && (
              <div className="rounded-full border border-orange-400/80 bg-orange-950/90 backdrop-blur-md px-3 py-0.5 font-mono-num text-[9.5px] font-extrabold text-orange-200 inline-flex items-center gap-1.5 shadow-lg">
                <Flag className="w-3 h-3 text-orange-300" />
                SIGNALIZOVANÝ OFSAJD ({engine.delayedOffsideSide === 'HOME' ? userSetup.shortCode : opponentPreview.shortCode}) — vyklizení pásma!
              </div>
            )}

            {engine.delayedPenalty && (
              <div className="rounded-full border border-amber-400 bg-amber-500/25 backdrop-blur-md px-3 py-1 font-mono-num text-[10px] font-extrabold text-amber-200 inline-flex items-center gap-1.5 shadow-lg animate-pulse">
                <Flag className="w-3 h-3 text-amber-300" />
                PONECHANÁ VÝHODA ({engine.delayedPenalty.offendingSide === 'AWAY' ? userSetup.shortCode : opponentPreview.shortCode}) — 6 HRÁČŮ NA LEDĚ!
              </div>
            )}

            {engine.phase === 'SITUATION_EXECUTION' && engine.lastResolution && (
              <div
                className={`rounded-xl border px-3.5 py-1.5 backdrop-blur-md shadow-2xl animate-subtle-pop text-center ${
                  engine.lastResolution.succeeded
                    ? 'border-emerald-400/70 bg-emerald-950/85 text-emerald-200'
                    : 'border-rose-400/70 bg-rose-950/85 text-rose-200'
                }`}
              >
                <p className="font-heading text-xs font-extrabold">
                  {engine.lastResolution.specialBanner ??
                    (engine.lastResolution.succeeded
                      ? `✓ ${engine.lastResolution.option.label} — ÚSPĚCH!`
                      : `✕ ${engine.lastResolution.option.label} — ZASTAVENO`)}
                </p>
                <p className="font-mono-num text-[9.5px] opacity-90">
                  {engine.lastResolution.duelBadge}
                </p>
              </div>
            )}

            {engine.phase === 'GOAL_CELEBRATION' && engine.events.length > 0 && (
              <div className="rounded-2xl border-2 border-amber-300 bg-slate-950/90 backdrop-blur-md px-4 py-2 shadow-[0_0_36px_rgba(251,191,36,0.45)] animate-subtle-pop text-center max-w-[440px]">
                <p className="font-heading text-sm sm:text-base font-black text-amber-300">
                  🚨 {engine.events[engine.events.length - 1].headline}
                </p>
                <p className="text-[10.5px] text-slate-200 mt-0.5">
                  {engine.events[engine.events.length - 1].detail}
                </p>
              </div>
            )}
          </div>

          {/* Floating Bench Lines & Coach Drawer Button (hidden during active card decision to keep view clean) */}
          {engine.phase !== 'SITUATION_SLOWMO' &&
            engine.phase !== 'SHOOTOUT_READY' &&
            engine.phase !== 'PERIOD_ENDED' && (
              <div className="absolute bottom-2 left-2 right-2 z-20 flex items-center justify-between gap-1.5 pointer-events-none">
                {/* 4 Lines Live Stamina Strip */}
                <div className="pointer-events-auto inline-flex items-center gap-0.5 sm:gap-1 rounded-xl bg-slate-950/82 backdrop-blur-md border border-white/12 p-1 shrink min-w-0 overflow-x-auto">
                  {engine.homeTeam.lines.map((ln) => {
                    const onIce = ln.lineNumber === engine.activeHomeLineNum;
                    const eColor =
                      ln.energy > 64 ? '#10b981' : ln.energy > 40 ? '#f59e0b' : '#ef4444';
                    return (
                      <div
                        key={ln.lineNumber}
                        className={`px-1.5 sm:px-2 py-0.5 rounded-lg font-mono-num text-[8.5px] sm:text-[9px] shrink-0 transition ${
                          onIce
                            ? 'bg-sky-500/22 border border-sky-400/60 text-white font-extrabold'
                            : 'text-slate-400'
                        }`}
                      >
                        <div className="flex items-center gap-1">
                          <span>{ln.lineNumber}.L</span>
                          <span style={{ color: eColor }}>{Math.round(ln.energy)}%</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Coach Tactical Controls Button */}
                <button
                  type="button"
                  onClick={() => setCoachDrawerOpen((v) => !v)}
                  className="pointer-events-auto shrink-0 px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-950/85 backdrop-blur-md border border-white/20 hover:border-sky-400/60 text-[11px] sm:text-xs font-bold text-white inline-flex items-center gap-1.5 shadow-lg transition"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>
                    Taktika <span className="hidden min-[380px]:inline">&amp; Střídačka</span>
                  </span>
                  {engine.homeTeam.isGoaliePulled && (
                    <span className="rounded bg-amber-400 text-slate-950 px-1 py-[1px] font-mono-num text-[8.5px] font-black">
                      6v5
                    </span>
                  )}
                </button>
              </div>
            )}

          {/* Responsive Viewport-Safe Coach Tactics & Bench Drawer */}
          {coachDrawerOpen &&
            engine.phase !== 'SITUATION_SLOWMO' &&
            engine.phase !== 'SHOOTOUT_READY' &&
            engine.phase !== 'PERIOD_ENDED' && (
              <>
                <div
                  className="fixed inset-0 z-30 bg-black/35 sm:bg-transparent"
                  onClick={() => setCoachDrawerOpen(false)}
                />
                <div className="absolute z-40 left-2 right-2 bottom-12 sm:left-auto sm:right-3 sm:w-[336px] max-md:landscape:left-auto max-md:landscape:right-3 max-md:landscape:w-[500px] max-h-[calc(100%-3.5rem)] rounded-2xl border border-sky-400/35 bg-slate-950/96 backdrop-blur-md shadow-2xl flex flex-col overflow-hidden animate-subtle-pop">
                  <div className="shrink-0 px-3 py-2 border-b border-white/10 flex items-center justify-between">
                    <span className="font-heading text-xs font-extrabold text-white inline-flex items-center gap-1.5">
                      <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />
                      Trenérská taktika naživo
                    </span>
                    <button
                      type="button"
                      onClick={() => setCoachDrawerOpen(false)}
                      className="w-6 h-6 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-300 hover:text-white"
                      aria-label="Zavřít taktiku"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto p-2.5 sm:p-3 grid grid-cols-1 max-md:landscape:grid-cols-2 gap-2 text-[9.5px]">
                    <div>
                      <span className="text-slate-400 block mb-0.5">Napadání & Riziko</span>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            ['CAUTIOUS', 'Opatrně'],
                            ['BALANCED', 'Vyváženě'],
                            ['HIGH_PRESSURE', 'Presink'],
                          ] as Array<[TacticalRiskMode, string]>
                        ).map(([id, lbl]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => handleSetTactic({ risk: id })}
                            className={`py-1.5 rounded-lg font-bold border ${
                              engine.tactics.risk === id
                                ? 'border-sky-400 bg-sky-500/25 text-sky-200'
                                : 'border-white/10 bg-slate-900 text-slate-400'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="text-slate-400 block mb-0.5">Styl v útočném pásmu</span>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            ['SHOOT_OFTEN', 'Pálit hned'],
                            ['MIXED', 'Mix'],
                            ['PATIENT_COMBO', 'Kombinace'],
                          ] as Array<[TacticalShootingMode, string]>
                        ).map(([id, lbl]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => handleSetTactic({ shooting: id })}
                            className={`py-1.5 rounded-lg font-bold border ${
                              engine.tactics.shooting === id
                                ? 'border-sky-400 bg-sky-500/25 text-sky-200'
                                : 'border-white/10 bg-slate-900 text-slate-400'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="text-slate-400 block mb-0.5">Důraz & Fyzická hra</span>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            ['DISCIPLINED', 'Čistě'],
                            ['NORMAL', 'Normální'],
                            ['HEAVY_HITS', 'Tvrdé hity'],
                          ] as Array<[TacticalPhysicalMode, string]>
                        ).map(([id, lbl]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => handleSetTactic({ physical: id })}
                            className={`py-1.5 rounded-lg font-bold border ${
                              engine.tactics.physical === id
                                ? 'border-sky-400 bg-sky-500/25 text-sky-200'
                                : 'border-white/10 bg-slate-900 text-slate-400'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="text-slate-400 block mb-0.5">Rotace 4 formací</span>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            ['STARS_HEAVY', 'Hvězdy'],
                            ['BALANCED_LINES', 'Standard'],
                            ['FOUR_LINES_FRESH', 'Všechny 4'],
                          ] as Array<[TacticalRotationMode, string]>
                        ).map(([id, lbl]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => handleSetTactic({ rotation: id })}
                            className={`py-1.5 rounded-lg font-bold border ${
                              engine.tactics.rotation === id
                                ? 'border-sky-400 bg-sky-500/25 text-sky-200'
                                : 'border-white/10 bg-slate-900 text-slate-400'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 px-2.5 sm:px-3 py-2 border-t border-white/10 grid grid-cols-3 gap-1.5 text-[9.5px] font-bold">
                    <button
                      type="button"
                      disabled={!engine.homeTimeoutLeft}
                      onClick={() => {
                        engine.useCoachTimeout('HOME');
                        setSyncTick((v) => v + 1);
                      }}
                      className="py-1.5 px-1 rounded-lg border border-sky-400/45 bg-sky-500/15 text-sky-200 disabled:opacity-35"
                    >
                      Oddech. čas
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        engine.togglePullGoalie('HOME');
                        setSyncTick((v) => v + 1);
                      }}
                      className={`py-1.5 px-1 rounded-lg border ${
                        engine.homeTeam.isGoaliePulled
                          ? 'border-amber-400 bg-amber-400 text-slate-950'
                          : 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                      }`}
                    >
                      {engine.homeTeam.isGoaliePulled ? 'Vrátit G' : 'Odvolat G'}
                    </button>
                    <button
                      type="button"
                      disabled={
                        engine.homeTeam.starterGoalie.template.id ===
                        engine.homeTeam.backupGoalie.template.id
                      }
                      onClick={() => {
                        engine.swapActiveGoalie('HOME');
                        setSyncTick((v) => v + 1);
                      }}
                      className="py-1.5 px-1 rounded-lg border border-white/15 bg-slate-900 text-slate-200 disabled:opacity-35"
                    >
                      Střídat G
                    </button>
                  </div>
                </div>
              </>
            )}

          {/* CONTEXTUAL BULLET-TIME DECISION OVERLAY (full-area responsive no-scroll modal after slow-mo lead-in) */}
          {engine.phase === 'SITUATION_SLOWMO' &&
            engine.situationLeadInSec <= 0 &&
            activeSituation &&
            !aiAutoLocked && (
              <TacticalDecisionOverlay
                engine={engine}
                situation={activeSituation}
                selectedOptionId={selectedOptionId}
                boostArmed={boostArmed}
                boostTokensLeft={engine.boostTokensLeft}
                boostTokensMax={engine.boostTokensMax}
                canUseTimeout={engine.homeTimeoutLeft}
                onSelectOption={setSelectedOptionId}
                onToggleBoost={() => setBoostArmed((v) => !v)}
                onConfirmOption={handleConfirmContextualOption}
                onAutoResolve={handleAiSingleTurn}
                onUseTimeout={() => {
                  engine.useCoachTimeout('HOME');
                  setSyncTick((v) => v + 1);
                }}
                onInspectCard={(slot) => {
                  setInspectorFlipped(true);
                  setInspectedSlot(slot);
                }}
              />
            )}

          {/* INTERMISSION OVERLAY CARD */}
          {engine.phase === 'PERIOD_ENDED' && (
            <div className="absolute inset-0 z-30 bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-3">
              <div className="w-full max-w-[440px] rounded-2xl border border-sky-400/45 bg-slate-950/92 p-4 shadow-2xl space-y-3 animate-subtle-pop">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-mono-num text-[9.5px] font-extrabold uppercase tracking-wider text-sky-300">
                      Přestávka & Úprava ledu rolbou
                    </span>
                    <h3 className="font-heading text-base font-extrabold text-white">
                      {engine.period === 3
                        ? `Nerozhodně ${engine.homeStats.goals}:${engine.awayStats.goals} — Prodloužení 3 na 3!`
                        : `Konec ${engine.period}. třetiny — stav ${engine.homeStats.goals}:${engine.awayStats.goals}`}
                    </h3>
                  </div>
                  <Sparkles className="w-5 h-5 text-sky-400 shrink-0" />
                </div>

                <div className="grid grid-cols-4 gap-1.5 text-center font-mono-num text-[10px]">
                  <div className="rounded-xl bg-slate-900 border border-white/10 py-1.5">
                    <span className="block text-slate-400 text-[8.5px]">Střely</span>
                    <strong className="text-white">
                      {engine.homeStats.shots}:{engine.awayStats.shots}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-slate-900 border border-white/10 py-1.5">
                    <span className="block text-slate-400 text-[8.5px]">Buly</span>
                    <strong className="text-white">
                      {engine.homeStats.faceoffsWon}:{engine.awayStats.faceoffsWon}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-slate-900 border border-white/10 py-1.5">
                    <span className="block text-slate-400 text-[8.5px]">Hity</span>
                    <strong className="text-white">
                      {engine.homeStats.hits}:{engine.awayStats.hits}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-slate-900 border border-white/10 py-1.5">
                    <span className="block text-slate-400 text-[8.5px]">Bloky</span>
                    <strong className="text-white">
                      {engine.homeStats.blockedShots}:{engine.awayStats.blockedShots}
                    </strong>
                  </div>
                </div>

                <p className="text-[11px] text-slate-300 leading-snug">
                  Formace si v kabině odpočinuly (+24 % staminy), led je čistě vyžehlený. Zbývající Boosty:{' '}
                  <strong className="text-amber-300 font-mono-num">
                    {engine.boostTokensLeft}/{engine.boostTokensMax}
                  </strong>
                  .
                </p>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('STATS');
                      setStudioDrawerOpen(true);
                    }}
                    className="rounded-xl border border-white/15 bg-slate-900 hover:bg-slate-800 py-2.5 text-xs font-bold text-slate-200"
                  >
                    Detailní statistiky
                  </button>
                  <button
                    type="button"
                    onClick={handleStartNextPeriod}
                    className="t-btn-primary rounded-xl py-2.5 text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {engine.period === 3
                      ? 'Hrát prodloužení 3v3'
                      : `Začít ${engine.period + 1}. třetinu`}
                    {aiAutoLocked && intermissionSecLeft !== null ? ` (${intermissionSecLeft}s)` : ''}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* LIVE 2D SHOOTOUT HUD */}
          {(engine.phase === 'SHOOTOUT_READY' || engine.phase === 'SHOOTOUT_SKATING') && shootout && (
            <>
              {/* Top Series Dots */}
              <div className="pointer-events-none absolute top-2.5 inset-x-3 z-20 flex justify-center">
                <div className="rounded-xl border border-amber-400/50 bg-slate-950/88 backdrop-blur-md px-3.5 py-1.5 flex items-center gap-4 text-[10.5px] font-mono-num shadow-xl">
                  <div className="flex items-center gap-1">
                    <span className="font-bold text-white mr-1">{userSetup.shortCode}</span>
                    {Array.from({ length: Math.max(5, shootout.homeHistory.length) }).map((_, i) => {
                      const v = shootout.homeHistory[i];
                      return (
                        <span
                          key={i}
                          className={`w-3.5 h-3.5 rounded-full flex items-center justify-center text-[8px] font-black ${
                            v === 'GOAL'
                              ? 'bg-emerald-400 text-slate-950'
                              : v
                              ? 'bg-rose-500/40 text-rose-200'
                              : 'bg-slate-800 text-slate-500'
                          }`}
                        >
                          {v === 'GOAL' ? '✓' : v ? '✕' : '·'}
                        </span>
                      );
                    })}
                  </div>
                  <span className="text-amber-300 font-extrabold">{shootout.round}. SÉRIE</span>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: Math.max(5, shootout.awayHistory.length) }).map((_, i) => {
                      const v = shootout.awayHistory[i];
                      return (
                        <span
                          key={i}
                          className={`w-3.5 h-3.5 rounded-full flex items-center justify-center text-[8px] font-black ${
                            v === 'GOAL'
                              ? 'bg-emerald-400 text-slate-950'
                              : v
                              ? 'bg-rose-500/40 text-rose-200'
                              : 'bg-slate-800 text-slate-500'
                          }`}
                        >
                          {v === 'GOAL' ? '✓' : v ? '✕' : '·'}
                        </span>
                      );
                    })}
                    <span className="font-bold text-white ml-1">{opponentPreview.shortCode}</span>
                  </div>
                </div>
              </div>

              {engine.phase === 'SHOOTOUT_READY' && !aiAutoLocked && (() => {
                const isUserShooting = shootout.turn === 'HOME';
                const idx = (shootout.round - 1) % shootout.homeOrder.length;
                const userCard = isUserShooting
                  ? shootout.homeOrder[idx]
                  : engine.homeTeam.goalie;
                const oppCard = isUserShooting
                  ? engine.awayTeam.goalie
                  : shootout.awayOrder[idx];

                const gScout = isUserShooting
                  ? getEffectiveGoalieSubAttributes(oppCard.template, oppCard.instance, {
                      isClutchMoment: true,
                    })
                  : null;
                const gWeak = gScout
                  ? [
                      { code: 'HPK', val: Math.round(gScout.hpk), hint: 'na blafák' },
                      { code: 'LAP', val: Math.round(gScout.lap), hint: 'pod víko' },
                      { code: 'BET', val: Math.round(gScout.bet), hint: 'mezi betony' },
                    ].sort((a, b) => a.val - b.val)[0]
                  : null;

                const actions: Array<{ id: ShootoutTacticalChoice; label: string; sub: string }> =
                  isUserShooting
                    ? [
                        { id: 'DEKE', label: 'Blafák do strany', sub: 'KLI + ÚNI vs. HPK' },
                        { id: 'HIGH_SHOT', label: 'Švih pod víko', sub: 'ZÁP + ÚNI vs. LAP' },
                        { id: 'FIVE_HOLE', label: 'Střela mezi betony', sub: 'CLU + ZÁP vs. BET' },
                      ]
                    : [
                        { id: 'GOALIE_POKE', label: 'Vypíchnout holí', sub: 'HPK proti kličce' },
                        { id: 'GOALIE_ANGLE', label: 'Vyjet a vykrýt úhel', sub: 'ÚHL + LAP vršek' },
                        { id: 'GOALIE_BUTTERFLY', label: 'Poziční rozklek', sub: 'BET + ZÁK spodek' },
                      ];

                return (
                  <div className="absolute inset-x-0 bottom-2 z-30 max-w-[560px] mx-auto px-3">
                    <div className="rounded-2xl border border-amber-400/55 bg-slate-950/90 backdrop-blur-md p-3 space-y-2 shadow-2xl animate-subtle-pop">
                      {shootout.lastSummary && (
                        <p className="text-center text-[10px] text-sky-300 font-semibold">
                          {shootout.lastSummary}
                        </p>
                      )}
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-heading font-extrabold text-amber-300">
                          {isUserShooting
                            ? `Tvůj nájezd: #${userCard.template.number} ${userCard.template.fullName}`
                            : `Chytá: #${userCard.template.number} ${userCard.template.fullName}`}
                        </span>
                        {gWeak && (
                          <span className="rounded bg-emerald-500/20 border border-emerald-400/45 px-2 py-0.5 font-mono-num text-[9px] text-emerald-200 font-bold">
                            Slabina G: {gWeak.code} {gWeak.val} ({gWeak.hint})
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {actions.map((act) => (
                          <button
                            key={act.id}
                            type="button"
                            onClick={() => handleLaunchShootoutAttempt(act.id)}
                            className="p-2 rounded-xl border border-sky-400/45 bg-sky-500/15 hover:bg-sky-500/28 text-center transition"
                          >
                            <p className="font-heading text-[11px] font-extrabold text-white">
                              {act.label}
                            </p>
                            <p className="font-mono-num text-[8.5px] text-sky-300 mt-0.5">
                              {act.sub}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })()}
            </>
          )}
        </div>

        {/* 3. BOTTOM LIVE PLAY-BY-PLAY COMMENTARY STRIP (Full-Width Unobstructed) */}
        <footer className="relative z-30 shrink-0 bg-slate-950/96 border-t border-white/12 px-3 sm:px-4 py-2">
          <div className="max-w-[1360px] mx-auto w-full space-y-0.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className="shrink-0 inline-flex items-center gap-1 rounded bg-emerald-500/20 border border-emerald-400/50 px-1.5 py-[1px] font-mono-num text-[8.5px] font-extrabold text-emerald-300">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                ŽIVĚ
              </span>
              <p className="text-[11.5px] sm:text-xs font-semibold text-white truncate">
                {isPaused ? '⏸ Zápas pozastaven — můžeš upravit taktiku nebo otevřít statistiky.' : engine.liveTickerText}
              </p>
            </div>

            {recentEvents[0] && (
              <p className="text-[10px] text-slate-400 truncate font-mono-num">
                <span className="text-sky-300 font-bold mr-1.5">
                  {recentEvents[0].cumTimeStr ?? recentEvents[0].timeStr}
                </span>
                {recentEvents[0].headline}
                {recentEvents[1] ? `  ·  ${recentEvents[1].cumTimeStr ?? recentEvents[1].timeStr} ${recentEvents[1].headline}` : ''}
              </p>
            )}
          </div>
        </footer>

        {/* Slide-Up Broadcast Studio Drawer while in Arena */}
        {studioDrawerOpen && displayResult && (
          <div
            className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4"
            onClick={() => setStudioDrawerOpen(false)}
          >
            <div
              className="w-full max-w-[540px] max-h-[84dvh] rounded-2xl border border-white/15 bg-slate-950 flex flex-col overflow-hidden shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between">
                <span className="font-heading text-sm font-extrabold text-white">
                  Zápasové studio · {userSetup.shortCode} {engine.homeStats.goals}:{engine.awayStats.goals}{' '}
                  {opponentPreview.shortCode}
                </span>
                <button
                  type="button"
                  onClick={() => setStudioDrawerOpen(false)}
                  className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {renderBroadcastStudioContent(displayResult)}
            </div>
          </div>
        )}

        {/* 3D Hero Card Inspector Modal */}
        {inspectedSlot && (
          <div
            className="fixed inset-0 z-[85] flex flex-col items-center justify-center gap-3 bg-slate-950/90 backdrop-blur-md p-4 animate-subtle-pop"
            onClick={() => setInspectedSlot(null)}
          >
            <p className="text-[11px] font-mono-num font-bold text-slate-300">
              Ťukni na kartu pro otočení (všech 24 / 18 atributů)
            </p>
            <div onClick={(e) => e.stopPropagation()}>
              <HockeyCard
                template={inspectedSlot.template}
                instance={inspectedSlot.instance}
                chemistryBonus={inspectedSlot.chemistryBonus}
                size="hero"
                isFlipped={inspectorFlipped}
                interactiveTilt
                onClick={() => {
                  audio.playCardFlip();
                  setInspectorFlipped((v) => !v);
                }}
              />
            </div>
            <button
              type="button"
              onClick={() => setInspectedSlot(null)}
              className="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white"
            >
              Zavřít inspekci
            </button>
          </div>
        )}

        {rulesOpen && (
          <GameRulesModal initialSection="MATCH" onClose={() => setRulesOpen(false)} />
        )}
      </div>
    );
  }

  // =========================================================================
  // STAGE 1 (LOBBY) & STAGE 3 (POST-MATCH FINISHED)
  // =========================================================================
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 backdrop-blur-sm p-2 sm:p-3 animate-subtle-pop"
      onClick={() => {
        if (stage === 'LOBBY' || stage === 'FINISHED') {
          audio.stopGoalHorn();
          onClose();
        }
      }}
    >
      <div
        className="t-modal w-full max-w-[440px] max-h-[95dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="relative px-3.5 py-2.5 border-b border-[var(--border-color)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg t-accent-pill flex items-center justify-center shrink-0">
              <Swords className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-heading text-sm font-bold t-text leading-none truncate">
                {eventRound
                  ? `${TEST_CUP_10_CONFIG.name} · Kolo ${eventRound.roundNumber}/10`
                  : '2D Zápasová Aréna · SuperCard'}
              </h2>
              <p className="text-[10px] t-text-muted mt-0.5 truncate">
                {eventRound
                  ? 'Živá 2D simulace · Započítává se do globálního žebříčku'
                  : 'Kontinuální 2D hokej s vícefázovými karetními souboji'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setAudioMenuOpen(false);
                setRulesOpen(true);
              }}
              className="w-8 h-8 rounded-lg t-btn-ghost flex items-center justify-center t-text-sec hover:t-text"
              title="Pravidla zápasu a herního systému"
            >
              <BookOpen className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setAudioMenuOpen((v) => !v)}
              className={`w-8 h-8 rounded-lg t-btn-ghost flex items-center justify-center ${
                audioPrefs.masterEnabled ? 't-accent-text' : 't-text-muted opacity-70'
              }`}
              title="Zvuky zápasu a gólových sirén"
            >
              {audioPrefs.masterEnabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
            </button>
            <button
              onClick={() => {
                audio.stopGoalHorn();
                onClose();
              }}
              className="w-8 h-8 rounded-lg t-btn-ghost flex items-center justify-center shrink-0"
              aria-label="Zavřít"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {audioMenuOpen && (
            <div className="absolute right-3 top-[52px] z-50 w-56 rounded-xl border border-[var(--border-color)] bg-[var(--surface-1)] shadow-2xl p-2 space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider t-text-muted px-1.5">
                Zvuky v zápase
              </p>
              <button
                type="button"
                onClick={() => audio.toggleMaster()}
                className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-[var(--surface-2)] text-xs font-medium t-text"
              >
                <span>Všechny zvuky</span>
                <span className="font-mono-num text-[10px] font-bold t-accent-text">
                  {audioPrefs.masterEnabled ? 'ZAP' : 'VYP'}
                </span>
              </button>
              <button
                type="button"
                disabled={!audioPrefs.masterEnabled}
                onClick={() => audio.toggleCategory('goalHorns')}
                className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-[var(--surface-2)] text-xs font-medium t-text disabled:opacity-45"
              >
                <span>Gólové sirény</span>
                <span className="font-mono-num text-[10px] font-bold t-accent-text">
                  {audioPrefs.categories.goalHorns ? 'ZAP' : 'VYP'}
                </span>
              </button>
              <button
                type="button"
                disabled={!audioPrefs.masterEnabled}
                onClick={() => audio.toggleCategory('matchArena')}
                className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-[var(--surface-2)] text-xs font-medium t-text disabled:opacity-45"
              >
                <span>Zápas a aréna</span>
                <span className="font-mono-num text-[10px] font-bold t-accent-text">
                  {audioPrefs.categories.matchArena ? 'ZAP' : 'VYP'}
                </span>
              </button>
            </div>
          )}
        </div>

        {stage === 'LOBBY' ? (
          <div className="p-3.5 space-y-3 overflow-y-auto">
            <div className="t-panel-inset p-3">
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
                <div className="flex flex-col items-center gap-1 min-w-0">
                  <ClubCrest
                    crest={userSetup.crest}
                    primaryColor={userSetup.primaryColor}
                    secondaryColor={userSetup.secondaryColor}
                    size={40}
                  />
                  <p className="font-heading text-xs font-bold t-text truncate w-full">
                    {userSetup.name}
                  </p>
                  <span className="font-mono-num text-[10px] font-bold t-accent-text">
                    OVR {userSetup.avgOvr} · VHA {userSetup.avgFaceoff}
                  </span>
                </div>
                <span className="font-heading text-xs font-extrabold t-text-muted">VS</span>
                <div className="flex flex-col items-center gap-1 min-w-0">
                  <ClubCrest
                    crest={opponentPreview.crest}
                    primaryColor={opponentPreview.primaryColor}
                    secondaryColor={opponentPreview.secondaryColor}
                    size={40}
                  />
                  <p className="font-heading text-xs font-bold t-text truncate w-full">
                    {opponentPreview.name}
                  </p>
                  <span className="font-mono-num text-[10px] font-bold t-text-sec">
                    OVR {opponentPreview.avgOvr} · VHA {opponentPreview.avgFaceoff}
                  </span>
                </div>
              </div>
              <div className="mt-2.5 pt-2 border-t border-[var(--border-color)] grid grid-cols-2 gap-2 text-[10px]">
                <div>
                  <span className="t-text-muted block">Brankáři (1. / 2.)</span>
                  <strong className="t-text truncate block">
                    {userSetup.starterGoalie.template.lastName} /{' '}
                    {userSetup.backupGoalie.template.lastName}
                  </strong>
                </div>
                <div className="text-right">
                  <span className="t-text-muted block">Brankáři soupeře</span>
                  <strong className="t-text truncate block">
                    {opponentPreview.starterGoalie.template.lastName} /{' '}
                    {opponentPreview.backupGoalie.template.lastName}
                  </strong>
                </div>
              </div>
            </div>

            {isEventMode && eventRound ? (
              <div className="t-panel-inset p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded bg-[#0a9cff]/15 border border-[#0a9cff]/35 px-2 py-0.5 text-[10px] font-bold text-[#0a9cff]">
                    KOLO {eventRound.roundNumber}/10 · {eventRound.label.toUpperCase()}
                  </span>
                  <span className="font-mono-num text-[10px] font-bold t-text-sec">
                    STANDARD · OVR {eventRound.targetOvr}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 text-center font-mono-num text-[9.5px]">
                  <div className="rounded-lg bg-black/25 border border-white/10 py-1.5">
                    <span className="block text-emerald-400 font-bold">+60</span>
                    <span className="t-text-muted">Výhra (3b)</span>
                  </div>
                  <div className="rounded-lg bg-black/25 border border-white/10 py-1.5">
                    <span className="block text-sky-400 font-bold">+50</span>
                    <span className="t-text-muted">V PP/SN (2b)</span>
                  </div>
                  <div className="rounded-lg bg-black/25 border border-white/10 py-1.5">
                    <span className="block text-amber-300 font-bold">+40</span>
                    <span className="t-text-muted">Rem./PPP (1b)</span>
                  </div>
                  <div className="rounded-lg bg-black/25 border border-white/10 py-1.5">
                    <span className="block text-rose-400 font-bold">+20</span>
                    <span className="t-text-muted">Prohra (0b)</span>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold t-text-sec block">
                    Hustota interaktivních situací v 2D simulaci
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['QUICK', 'STANDARD', 'FULL'] as MatchLengthMode[]).map((m) => {
                      const p = MATCH_LENGTH_PRESETS[m];
                      const active = lengthMode === m;
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setLengthMode(m)}
                          className={`p-2 rounded-xl border text-left transition ${
                            active
                              ? 'border-[var(--accent)] bg-[var(--accent)]/14'
                              : 'border-[var(--border-color)] t-panel-inset'
                          }`}
                        >
                          <p className="text-[10.5px] font-extrabold t-text leading-tight">
                            {p.label.split(' ')[0]}
                          </p>
                          <p className="font-mono-num text-[9.5px] t-accent-text font-bold mt-0.5">
                            {p.momentsRange[0]}–{p.momentsRange[1]} / tř.
                          </p>
                          <p className="text-[9px] t-text-muted mt-0.5">
                            Celý led 2D · {p.boostTokensPerMatch}⚡
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-semibold t-text-sec">
                      Soupeř (32 klubů PIL)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const others = CLUBS.filter((c) => c.id !== selectedClubId);
                        const pick = others[Math.floor(Math.random() * others.length)];
                        if (pick) setSelectedClubId(pick.id);
                      }}
                      className="inline-flex items-center gap-1 text-[10.5px] font-semibold t-accent-text"
                    >
                      <Shuffle className="w-3 h-3" /> Náhodný
                    </button>
                  </div>
                  <select
                    value={selectedClubId}
                    onChange={(e) => setSelectedClubId(e.target.value)}
                    className="w-full t-input px-3 py-2 text-xs font-semibold"
                  >
                    {CLUBS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.division})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDifficulty('MATCHED')}
                    className={`p-2 rounded-xl border text-left transition ${
                      difficulty === 'MATCHED'
                        ? 'border-[var(--accent)] bg-[var(--accent)]/12'
                        : 'border-[var(--border-color)] t-panel-inset'
                    }`}
                  >
                    <p className="text-[11px] font-bold t-text">Vyrovnaný duel</p>
                    <p className="text-[9.5px] t-text-muted mt-0.5">Kalibrace k OVR tvé sestavy</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDifficulty('FULL_PIL')}
                    className={`p-2 rounded-xl border text-left transition ${
                      difficulty === 'FULL_PIL'
                        ? 'border-[var(--accent)] bg-[var(--accent)]/12'
                        : 'border-[var(--border-color)] t-panel-inset'
                    }`}
                  >
                    <p className="text-[11px] font-bold t-text">Plná síla PIL</p>
                    <p className="text-[9.5px] t-text-muted mt-0.5">Skutečná soupiska bez úprav</p>
                  </button>
                </div>
              </>
            )}

            {activeRosterCount < 20 && (
              <div className="rounded-xl border border-amber-400/45 bg-amber-500/12 px-3 py-2 flex items-start gap-2 text-[10.5px] text-amber-200">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                <p className="leading-snug">
                  Neúplná sestava (<strong className="font-mono-num">{activeRosterCount}/20</strong>). Prázdné posty v utkání automaticky doplní náhradníci s OVR ≤ 76.
                </p>
              </div>
            )}

            <div className={`grid gap-2 pt-1 ${allowQuickSim ? 'grid-cols-2' : 'grid-cols-1'}`}>
              <button
                type="button"
                onClick={startLive2DMatch}
                className="t-btn-primary py-2.5 px-3 text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5" /> Živá 2D Aréna
              </button>
              {allowQuickSim && (
                <button
                  type="button"
                  onClick={startInstantSimulation}
                  className="t-btn-ghost py-2.5 px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <FastForward className="w-3.5 h-3.5" /> Rychlá simulace
                </button>
              )}
            </div>
          </div>
        ) : (
          /* STAGE 3: FINISHED POST-MATCH SUMMARY */
          finalResult && (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="px-3.5 py-3 bg-[var(--surface-2)] border-b border-[var(--border-color)] shrink-0 space-y-2">
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <ClubCrest
                      crest={finalResult.homeTeam.crest}
                      primaryColor={finalResult.homeTeam.primaryColor}
                      secondaryColor={finalResult.homeTeam.secondaryColor}
                      size={32}
                    />
                    <div className="min-w-0">
                      <p className="font-heading text-xs font-bold t-text truncate">
                        {finalResult.homeTeam.shortCode}
                      </p>
                      <span className="font-mono-num text-[9.5px] t-text-muted">
                        SOG {finalResult.homeStats.shots}
                      </span>
                    </div>
                  </div>

                  <div className="text-center">
                    <p className="font-mono-num text-2xl font-black t-text leading-none">
                      {finalResult.homeStats.goals} : {finalResult.awayStats.goals}
                    </p>
                    <span className="font-mono-num text-[9.5px] font-bold t-accent-text">
                      {finalResult.wentToShootout
                        ? 'Konec po nájezdech'
                        : finalResult.wentToOvertime
                        ? 'Konec v prodloužení'
                        : 'Konec zápasu'}
                    </span>
                  </div>

                  <div className="flex items-center justify-end gap-2 min-w-0">
                    <div className="min-w-0 text-right">
                      <p className="font-heading text-xs font-bold t-text truncate">
                        {finalResult.awayTeam.shortCode}
                      </p>
                      <span className="font-mono-num text-[9.5px] t-text-muted">
                        SOG {finalResult.awayStats.shots}
                      </span>
                    </div>
                    <ClubCrest
                      crest={finalResult.awayTeam.crest}
                      primaryColor={finalResult.awayTeam.primaryColor}
                      secondaryColor={finalResult.awayTeam.secondaryColor}
                      size={32}
                    />
                  </div>
                </div>

                {coinRewardEarned > 0 && (
                  <div className="rounded-xl bg-amber-500/15 border border-amber-400/45 px-3 py-1.5 flex items-center justify-center gap-1.5 text-xs font-bold text-amber-200">
                    <Coins className="w-3.5 h-3.5 text-amber-300" />
                    Odměna za turnajový zápas: +{coinRewardEarned} mincí
                  </div>
                )}
              </div>

              {renderBroadcastStudioContent(finalResult)}

              <div
                className={`p-3 border-t border-[var(--border-color)] shrink-0 ${
                  isEventMode ? '' : 'grid grid-cols-2 gap-2'
                }`}
              >
                {!isEventMode && (
                  <button
                    type="button"
                    onClick={() => {
                      setFinalResult(null);
                      setStage('LOBBY');
                    }}
                    className="t-btn-primary py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Další zápas
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    audio.stopGoalHorn();
                    onClose();
                  }}
                  className={`${
                    isEventMode ? 'w-full t-btn-primary font-bold' : 't-btn-ghost font-semibold'
                  } py-2.5 text-xs inline-flex items-center justify-center gap-1.5`}
                >
                  <Trophy className="w-3.5 h-3.5" /> {isEventMode ? 'Zpět do přehledu' : 'Hotovo'}
                </button>
              </div>
            </div>
          )
        )}
      </div>

      {rulesOpen && <GameRulesModal initialSection="MATCH" onClose={() => setRulesOpen(false)} />}
    </div>
  );
};
