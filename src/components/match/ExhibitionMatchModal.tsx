import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  Coins,
  FastForward,
  Flame,
  Layers,
  Lock,
  Play,
  RotateCcw,
  Shield,
  Shuffle,
  Sparkles,
  Swords,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { UserClubProfile } from '../../types/game';
import { CLUBS } from '../../data/clubs';
import {
  MatchEventItem,
  MatchRosterSlot,
  MatchSimulationResult,
  buildMatchTeamFromClub,
  buildMatchTeamFromUserProfile,
  simulateHockeyMatch,
} from '../../engine/matchEngine';
import {
  KEY_MOMENT_SCENARIOS,
  KeyMomentResolution,
  LiveMatchController,
  ScheduledKeyMoment,
  buildMatchKeyMomentsSchedule,
  buildOvertimeKeyMoment,
  evaluateKeyMomentCardOption,
  getEligibleUserSlotsForMoment,
  pickDefaultAiControlledUserSlot,
} from '../../engine/matchMoments';
import { ClubCrest } from '../club/ClubCrest';
import { HockeyCard } from '../card/HockeyCard';
import { Match2DRinkCanvas } from './Match2DRinkCanvas';
import { MatchCardClashOverlay } from './MatchCardClashOverlay';
import { sound } from '../../utils/sound';

interface ExhibitionMatchModalProps {
  profile: UserClubProfile;
  onRecordResult: (won: boolean, coinReward: number) => void;
  onClose: () => void;
}

type DifficultyMode = 'MATCHED' | 'FULL_PIL';
type PostTab = 'FEED' | 'STATS' | 'STARS';

type LiveMatchStage =
  | 'LOBBY'
  | 'CLOCK_RUNNING'
  | 'MOMENT_SELECT'
  | 'MOMENT_CLASH'
  | 'MOMENT_PLAYBACK'
  | 'INTERMISSION'
  | 'SHOOTOUT'
  | 'FINISHED';

interface ShootoutState {
  round: number; // 1..5+
  turn: 'HOME' | 'AWAY';
  homeHistory: boolean[];
  awayHistory: boolean[];
  homeOrder: MatchRosterSlot[];
  awayOrder: MatchRosterSlot[];
  animatingAttempt: {
    shooter: MatchRosterSlot;
    goalie: MatchRosterSlot;
    isGoal: boolean;
    side: 'HOME' | 'AWAY';
  } | null;
}

function formatClock(sec: number): string {
  const clamped = Math.min(1200, Math.max(0, Math.round(sec)));
  const mm = String(Math.floor(clamped / 60)).padStart(2, '0');
  const ss = String(clamped % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export const ExhibitionMatchModal: React.FC<ExhibitionMatchModalProps> = ({
  profile,
  onRecordResult,
  onClose,
}) => {
  const [selectedClubId, setSelectedClubId] = useState<string>(() => {
    const idx = Math.floor(Math.random() * CLUBS.length);
    return CLUBS[idx]?.id ?? 'hkd';
  });
  const [difficulty, setDifficulty] = useState<DifficultyMode>('MATCHED');

  // Match Stage & Controller
  const [stage, setStage] = useState<LiveMatchStage>('LOBBY');
  const controllerRef = useRef<LiveMatchController | null>(null);
  const [finalResult, setFinalResult] = useState<MatchSimulationResult | null>(null);
  const [rewardClaimed, setRewardClaimed] = useState(false);
  const [activeTab, setActiveTab] = useState<PostTab>('FEED');

  // Live Clock, Period & Tactical 1-Card-Per-Period Token
  const [period, setPeriod] = useState<1 | 2 | 3 | 4>(1);
  const [clockSec, setClockSec] = useState<number>(0);
  const [clockSpeed, setClockSpeed] = useState<1 | 2>(1);
  const [activeLineNum, setActiveLineNum] = useState<1 | 2 | 3 | 4>(1);
  const [currentZone, setCurrentZone] = useState<'DEF' | 'NEU' | 'OFF'>('NEU');
  const [liveTicker, setLiveTicker] = useState<string>('Úvodní buly připraveno ve středovém kruhu.');
  const [, setTickVersion] = useState<number>(0);

  // Rule: Player gets 1 Card Activation per Period (resets each period + OT),
  // and each deployed card is marked used for the rest of regulation so multiple stars shine!
  const [periodCardAvailable, setPeriodCardAvailable] = useState<boolean>(true);
  const [usedCardIdsInMatch, setUsedCardIdsInMatch] = useState<string[]>([]);

  // Scheduled Key Moments (2-4 per period)
  const [schedule, setSchedule] = useState<Record<1 | 2 | 3 | 4, ScheduledKeyMoment[]>>({
    1: [],
    2: [],
    3: [],
    4: [],
  });
  const [periodMomentsTotal, setPeriodMomentsTotal] = useState<Record<1 | 2 | 3 | 4, number>>({
    1: 3,
    2: 3,
    3: 3,
    4: 1,
  });

  // Active Key Moment Selection / Clash / 2D Playback
  const [activeMoment, setActiveMoment] = useState<ScheduledKeyMoment | null>(null);
  const [previewSlotId, setPreviewSlotId] = useState<string | null>(null);
  const [activeResolution, setActiveResolution] = useState<KeyMomentResolution | null>(null);

  // Shootout State
  const [shootout, setShootout] = useState<ShootoutState | null>(null);

  const userSetup = useMemo(() => buildMatchTeamFromUserProfile(profile), [profile]);

  const opponentClub = useMemo(
    () => CLUBS.find((c) => c.id === selectedClubId) ?? CLUBS[0],
    [selectedClubId]
  );

  const opponentPreview = useMemo(
    () =>
      buildMatchTeamFromClub(
        opponentClub,
        difficulty === 'MATCHED' ? userSetup.avgOvr : undefined
      ),
    [opponentClub, difficulty, userSetup.avgOvr]
  );

  const finalizeMatch = useCallback(
    (sim: MatchSimulationResult) => {
      setFinalResult(sim);
      setStage('FINISHED');
      if (!rewardClaimed) {
        const won = sim.winner === 'HOME';
        const reward =
          (won ? 135 : 50) +
          (difficulty === 'FULL_PIL' && won ? 45 : 0) +
          sim.homeStats.goals * 5;
        onRecordResult(won, reward);
        setRewardClaimed(true);
        if (won) sound.playWinChime();
      }
    },
    [difficulty, onRecordResult, rewardClaimed]
  );

  // Start Instant Fast Simulation
  const startInstantSimulation = () => {
    sound.playClick();
    const sim = simulateHockeyMatch(userSetup, opponentPreview);
    setRewardClaimed(false);
    setActiveTab('FEED');
    finalizeMatch(sim);
  };

  // Start Interactive Live 2D Match
  const startInteractiveMatch = () => {
    sound.playWhistle();
    const ctrl = new LiveMatchController(userSetup, opponentPreview);
    controllerRef.current = ctrl;

    const regSched = buildMatchKeyMomentsSchedule();
    const otMoment = buildOvertimeKeyMoment();
    const fullSched: Record<1 | 2 | 3 | 4, ScheduledKeyMoment[]> = {
      1: regSched[1],
      2: regSched[2],
      3: regSched[3],
      4: [otMoment],
    };

    setSchedule(fullSched);
    setPeriodMomentsTotal({
      1: regSched[1].length,
      2: regSched[2].length,
      3: regSched[3].length,
      4: 1,
    });
    setPeriod(1);
    setClockSec(0);
    setActiveLineNum(1);
    setCurrentZone('NEU');
    setLiveTicker(`Utkání zahájeno! ${userSetup.name} vs. ${opponentPreview.name}.`);
    setPeriodCardAvailable(true);
    setUsedCardIdsInMatch([]);
    setActiveMoment(null);
    setActiveResolution(null);
    setShootout(null);
    setFinalResult(null);
    setRewardClaimed(false);
    setActiveTab('FEED');
    setStage('CLOCK_RUNNING');
  };

  // Trigger a scheduled Key Moment
  const enterKeyMoment = useCallback(
    (moment: ScheduledKeyMoment) => {
      const ctrl = controllerRef.current;
      if (!ctrl) return;

      sound.playWhistle();
      setActiveMoment(moment);
      setActiveLineNum(moment.userLineNumber);

      if (periodCardAvailable) {
        // Pre-select the first available (not previously used in earlier periods) recommended card!
        const candidates = getEligibleUserSlotsForMoment(ctrl.homeTeam, moment);
        const meta = KEY_MOMENT_SCENARIOS[moment.kind];
        const available = candidates.filter(
          (c) => !usedCardIdsInMatch.includes(c.template.id)
        );
        const pool = available.length > 0 ? available : candidates;
        const preferred =
          pool.find((c) => meta.recommendedSlots.includes(c.assignedSlot)) ?? pool[0];

        setPreviewSlotId(preferred?.template.id ?? candidates[0]?.template.id ?? null);
        setActiveResolution(null);
        setStage('MOMENT_SELECT');
      } else {
        // Period's 1/1 card token already spent -> auto-pick on-ice player and go straight to 2D Playback!
        const autoSlot = pickDefaultAiControlledUserSlot(
          ctrl.homeTeam,
          ctrl.awayTeam,
          moment
        );
        const res = ctrl.resolveKeyMoment(moment, autoSlot, false);
        setActiveResolution(res);
        setTickVersion((v) => v + 1);
        setStage('MOMENT_PLAYBACK');
      }
    },
    [periodCardAvailable, usedCardIdsInMatch]
  );

  // Main Clock Loop during CLOCK_RUNNING
  useEffect(() => {
    if (stage !== 'CLOCK_RUNNING') return;
    const ctrl = controllerRef.current;
    if (!ctrl) return;

    const maxClock = period === 4 ? 300 : 1200;
    const stepSec = period === 4 ? 26 : 36;
    const intervalMs = clockSpeed === 2 ? 260 : 480;

    const timer = window.setInterval(() => {
      const nextClock = Math.min(maxClock, clockSec + stepSec);
      const pending = schedule[period] ?? [];
      const hit = pending.find((m) => m.clockSec <= nextClock);

      if (hit) {
        window.clearInterval(timer);
        setClockSec(hit.clockSec);
        setSchedule((prev) => ({
          ...prev,
          [period]: prev[period].filter((m) => m.id !== hit.id),
        }));
        enterKeyMoment(hit);
        return;
      }

      // Simulate background hockey shift (shots, faceoffs, energy, zone movement)
      const nextLine = ((((Math.floor(nextClock / 95) + period - 1) % 4) + 1) as 1 | 2 | 3 | 4);
      setActiveLineNum(nextLine);
      const bg = ctrl.simulateBackgroundTick(period, nextClock, nextLine);
      setCurrentZone(bg.zone);
      setLiveTicker(bg.tickerText);
      setClockSec(nextClock);
      setTickVersion((v) => v + 1);

      if (nextClock >= maxClock) {
        window.clearInterval(timer);
        if (period < 3) {
          ctrl.recordPeriodEnd(period as 1 | 2);
          sound.playWhistle();
          setStage('INTERMISSION');
        } else if (period === 3) {
          ctrl.recordPeriodEnd(3);
          sound.playWhistle();
          if (ctrl.homeStats.goals !== ctrl.awayStats.goals) {
            finalizeMatch(ctrl.buildFinalResult());
          } else {
            // Tied after 60:00 -> 3-on-3 Overtime with fresh 1/1 OT card token!
            ctrl.wentToOvertime = true;
            setPeriod(4);
            setClockSec(0);
            setPeriodCardAvailable(true);
            setLiveTicker('Prodloužení 3 na 3! Náhlá smrt — první gól rozhoduje!');
            setStage('INTERMISSION');
          }
        } else {
          // End of 3v3 OT -> if still tied, start interactive Shootout!
          if (ctrl.homeStats.goals !== ctrl.awayStats.goals) {
            finalizeMatch(ctrl.buildFinalResult());
          } else {
            ctrl.wentToShootout = true;
            setShootout({
              round: 1,
              turn: 'HOME',
              homeHistory: [],
              awayHistory: [],
              homeOrder: ctrl.getTopShootoutOrder('HOME'),
              awayOrder: ctrl.getTopShootoutOrder('AWAY'),
              animatingAttempt: null,
            });
            setStage('SHOOTOUT');
          }
        }
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [clockSec, clockSpeed, enterKeyMoment, finalizeMatch, period, schedule, stage]);

  // Deploy Chosen Card (spends 1/1 period token -> 3D Card Clash -> 2D Ice Playback!)
  const handleDeployCard = (slot: MatchRosterSlot) => {
    const ctrl = controllerRef.current;
    if (!ctrl || !activeMoment) return;
    sound.playClick();

    setPeriodCardAvailable(false);
    setUsedCardIdsInMatch((prev) =>
      prev.includes(slot.template.id) ? prev : [...prev, slot.template.id]
    );

    const res = ctrl.resolveKeyMoment(activeMoment, slot, true);
    setActiveResolution(res);
    setTickVersion((v) => v + 1);
    setStage('MOMENT_CLASH');
  };

  // Save Period Token & Let AI Play Out the 2D Situation
  const handleSaveTokenAndPlayAI = () => {
    const ctrl = controllerRef.current;
    if (!ctrl || !activeMoment) return;
    sound.playClick();

    const autoSlot = pickDefaultAiControlledUserSlot(
      ctrl.homeTeam,
      ctrl.awayTeam,
      activeMoment
    );
    const res = ctrl.resolveKeyMoment(activeMoment, autoSlot, false);
    setActiveResolution(res);
    setTickVersion((v) => v + 1);
    setStage('MOMENT_PLAYBACK');
  };

  // Resume Clock After 2D Playback Completes
  const handleFinish2DPlayback = useCallback(() => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;

    // Sudden-death check in 3v3 Overtime!
    if (period === 4 && ctrl.homeStats.goals !== ctrl.awayStats.goals) {
      finalizeMatch(ctrl.buildFinalResult());
      return;
    }

    setActiveMoment(null);
    setActiveResolution(null);
    setStage('CLOCK_RUNNING');
  }, [finalizeMatch, period]);

  // Start Next Period from Intermission (refreshes 1/1 card token!)
  const handleStartNextPeriod = () => {
    sound.playWhistle();
    if (period < 3 && clockSec >= 1200) {
      const nextP = (period + 1) as 2 | 3;
      setPeriod(nextP);
      setClockSec(0);
      setPeriodCardAvailable(true);
      setLiveTicker(`Začíná ${nextP}. třetina! Taktická karta třetiny obnovena (1/1).`);
      setStage('CLOCK_RUNNING');
    } else if (period === 4) {
      setClockSec(0);
      setPeriodCardAvailable(true);
      setStage('CLOCK_RUNNING');
    }
  };

  // Fast-forward rest of live match to final whistle
  const handleSkipRemainingMatch = () => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    sound.playClick();

    // Resolve remaining scheduled moments automatically via AI so stats remain realistic
    for (const p of [1, 2, 3] as const) {
      if (p < period) continue;
      const rem = schedule[p] ?? [];
      for (const m of rem) {
        const auto = pickDefaultAiControlledUserSlot(ctrl.homeTeam, ctrl.awayTeam, m);
        ctrl.resolveKeyMoment(m, auto, false);
      }
      for (let b = 0; b < 6; b++) {
        ctrl.simulateBackgroundTick(p, 300 + b * 140, ((b % 4) + 1) as 1 | 2 | 3 | 4);
      }
      ctrl.recordPeriodEnd(p);
    }

    if (ctrl.homeStats.goals === ctrl.awayStats.goals) {
      const hOrder = ctrl.getTopShootoutOrder('HOME');
      const aOrder = ctrl.getTopShootoutOrder('AWAY');
      const hWin = Math.random() < 0.52;
      ctrl.finalizeShootoutWinner(
        hWin ? 'HOME' : 'AWAY',
        hWin ? hOrder[0] : aOrder[0],
        hWin ? 2 : 1,
        hWin ? 1 : 2
      );
    }

    finalizeMatch(ctrl.buildFinalResult());
  };

  // Execute Next Shootout Attempt with 2D Rink Animation!
  const handleRunShootoutAttempt = () => {
    const ctrl = controllerRef.current;
    if (!ctrl || !shootout || shootout.animatingAttempt) return;
    sound.playClick();

    const isHomeTurn = shootout.turn === 'HOME';
    const idx = (shootout.round - 1) % shootout.homeOrder.length;
    const shooter = isHomeTurn ? shootout.homeOrder[idx] : shootout.awayOrder[idx];
    const goalie = isHomeTurn ? ctrl.awayTeam.goalie : ctrl.homeTeam.goalie;
    const res = ctrl.evaluateShootoutAttempt(shooter, goalie);

    setShootout({
      ...shootout,
      animatingAttempt: {
        shooter,
        goalie,
        isGoal: res.isGoal,
        side: isHomeTurn ? 'HOME' : 'AWAY',
      },
    });
  };

  const handleCompleteShootoutAnimation = () => {
    const ctrl = controllerRef.current;
    if (!ctrl || !shootout || !shootout.animatingAttempt) return;

    const { isGoal, side, shooter } = shootout.animatingAttempt;
    const nextHomeHist =
      side === 'HOME' ? [...shootout.homeHistory, isGoal] : shootout.homeHistory;
    const nextAwayHist =
      side === 'AWAY' ? [...shootout.awayHistory, isGoal] : shootout.awayHistory;

    if (side === 'HOME') {
      setShootout({
        ...shootout,
        turn: 'AWAY',
        homeHistory: nextHomeHist,
        animatingAttempt: null,
      });
      return;
    }

    // Both teams shot in this round — check clinch or sudden death!
    const hGoals = nextHomeHist.filter(Boolean).length;
    const aGoals = nextAwayHist.filter(Boolean).length;
    const completedRound = shootout.round;
    const remStdRounds = Math.max(0, 5 - completedRound);

    let winnerSide: 'HOME' | 'AWAY' | null = null;
    if (completedRound < 5) {
      if (hGoals > aGoals + remStdRounds) winnerSide = 'HOME';
      else if (aGoals > hGoals + remStdRounds) winnerSide = 'AWAY';
    } else if (hGoals !== aGoals) {
      winnerSide = hGoals > aGoals ? 'HOME' : 'AWAY';
    } else if (completedRound >= 10) {
      winnerSide = 'HOME';
    }

    if (winnerSide) {
      const hero =
        winnerSide === 'HOME'
          ? shootout.homeOrder[(completedRound - 1) % shootout.homeOrder.length]
          : shooter;
      ctrl.finalizeShootoutWinner(winnerSide, hero, hGoals, aGoals);
      finalizeMatch(ctrl.buildFinalResult());
    } else {
      setShootout({
        ...shootout,
        round: completedRound + 1,
        turn: 'HOME',
        homeHistory: nextHomeHist,
        awayHistory: nextAwayHist,
        animatingAttempt: null,
      });
    }
  };

  // Live Derived Data
  const liveCtrl = controllerRef.current;
  const displayResult = finalResult ?? (liveCtrl ? liveCtrl.buildFinalResult() : null);

  const liveHomeScore = finalResult
    ? finalResult.homeStats.goals
    : liveCtrl?.homeStats.goals ?? 0;
  const liveAwayScore = finalResult
    ? finalResult.awayStats.goals
    : liveCtrl?.awayStats.goals ?? 0;

  const periodHeadline = useMemo(() => {
    if (stage === 'FINISHED' && finalResult) {
      if (finalResult.wentToShootout) return 'Konec po nájezdech';
      if (finalResult.wentToOvertime) return 'Konec v prodloužení';
      return 'Konec zápasu';
    }
    if (stage === 'SHOOTOUT') return `Samostatné nájezdy · ${shootout?.round ?? 1}. série`;
    if (period === 4) return `Prodloužení 3v3 · ${formatClock(clockSec)}`;
    return `${period}. třetina · ${formatClock(clockSec)}`;
  }, [clockSec, finalResult, period, shootout?.round, stage]);

  // Moment Selection Candidates & Preview Evaluation
  const momentCandidates = useMemo(() => {
    if (!activeMoment || !liveCtrl) return [];
    return getEligibleUserSlotsForMoment(liveCtrl.homeTeam, activeMoment);
  }, [activeMoment, liveCtrl]);

  const selectedPreviewSlot = useMemo(() => {
    if (momentCandidates.length === 0) return null;
    return (
      momentCandidates.find((s) => s.template.id === previewSlotId) ?? momentCandidates[0]
    );
  }, [momentCandidates, previewSlotId]);

  const previewEvaluation = useMemo(() => {
    if (!activeMoment || !liveCtrl || !selectedPreviewSlot) return null;
    return evaluateKeyMomentCardOption(
      selectedPreviewSlot,
      liveCtrl.homeTeam,
      liveCtrl.awayTeam,
      activeMoment,
      true
    );
  }, [activeMoment, liveCtrl, selectedPreviewSlot]);

  const aiFallbackEvaluation = useMemo(() => {
    if (!activeMoment || !liveCtrl || !selectedPreviewSlot) return null;
    return evaluateKeyMomentCardOption(
      selectedPreviewSlot,
      liveCtrl.homeTeam,
      liveCtrl.awayTeam,
      activeMoment,
      false
    );
  }, [activeMoment, liveCtrl, selectedPreviewSlot]);

  const coinRewardEarned = finalResult
    ? (finalResult.winner === 'HOME' ? 135 : 50) +
      (difficulty === 'FULL_PIL' && finalResult.winner === 'HOME' ? 45 : 0) +
      finalResult.homeStats.goals * 5
    : 0;

  const renderEventStyle = (ev: MatchEventItem) => {
    if (ev.kind === 'GOAL' || ev.kind === 'SHOOTOUT') {
      return ev.teamSide === 'HOME'
        ? 'border-emerald-400/50 bg-emerald-500/12'
        : 'border-rose-400/50 bg-rose-500/12';
    }
    if (ev.kind === 'REBOUND_SAVE' || ev.kind === 'SAVE') {
      return 'border-sky-400/35 bg-sky-500/10';
    }
    if (ev.kind === 'BLOCK' || ev.kind === 'HIT') {
      return 'border-amber-400/40 bg-amber-500/10';
    }
    if (ev.kind === 'PERIOD_END') {
      return 'border-[var(--border-strong)] bg-[var(--surface-3)]';
    }
    return 'border-[var(--border-color)] bg-[var(--surface-2)]';
  };

  const periodBadge = (p: number) => (p === 5 ? 'SN' : p === 4 ? 'PP' : `${p}.T`);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-2.5 sm:p-3 animate-subtle-pop"
      onClick={() => {
        if (stage === 'LOBBY' || stage === 'FINISHED') onClose();
      }}
    >
      <div
        className="t-modal w-full max-w-[422px] max-h-[94dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Header */}
        <div className="px-3.5 py-2.5 border-b border-[var(--border-color)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg t-accent-pill flex items-center justify-center shrink-0">
              <Swords className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-heading text-sm font-bold t-text leading-none truncate">
                2D Zápasová Aréna · SuperCard
              </h2>
              <p className="text-[10px] t-text-muted mt-0.5 truncate">
                Plné formace 5v5/5v4 · 2–4 situace za třetinu · 1 karta na třetinu
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            className="w-8 h-8 rounded-lg t-btn-ghost flex items-center justify-center shrink-0"
            aria-label="Zavřít"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ===================================================================
            STAGE 1: PRE-MATCH LOBBY
           =================================================================== */}
        {stage === 'LOBBY' ? (
          <div className="p-4 space-y-3.5 overflow-y-auto">
            {/* Matchup Banner */}
            <div className="t-panel-inset p-3.5">
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
                <div className="flex flex-col items-center gap-1 min-w-0">
                  <ClubCrest
                    crest={userSetup.crest}
                    primaryColor={userSetup.primaryColor}
                    secondaryColor={userSetup.secondaryColor}
                    size={42}
                  />
                  <p className="font-heading text-xs font-bold t-text truncate w-full">
                    {userSetup.name}
                  </p>
                  <span className="font-mono-num text-[10.5px] font-bold t-accent-text">
                    OVR {userSetup.avgOvr} · VHA {userSetup.avgFaceoff}
                  </span>
                </div>

                <div className="px-1">
                  <span className="font-heading text-xs font-extrabold t-text-muted">VS</span>
                </div>

                <div className="flex flex-col items-center gap-1 min-w-0">
                  <ClubCrest
                    crest={opponentPreview.crest}
                    primaryColor={opponentPreview.primaryColor}
                    secondaryColor={opponentPreview.secondaryColor}
                    size={42}
                  />
                  <p className="font-heading text-xs font-bold t-text truncate w-full">
                    {opponentPreview.name}
                  </p>
                  <span className="font-mono-num text-[10.5px] font-bold t-text-sec">
                    OVR {opponentPreview.avgOvr} · VHA {opponentPreview.avgFaceoff}
                  </span>
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-[var(--border-color)] grid grid-cols-2 gap-2 text-[10px]">
                <div>
                  <span className="t-text-muted block">Tvůj 1. gólman</span>
                  <strong className="t-text truncate block">
                    {userSetup.goalie.template.fullName} ({userSetup.goalie.ovr})
                  </strong>
                </div>
                <div className="text-right">
                  <span className="t-text-muted block">Gólman soupeře</span>
                  <strong className="t-text truncate block">
                    {opponentPreview.goalie.template.fullName} ({opponentPreview.goalie.ovr})
                  </strong>
                </div>
              </div>
            </div>

            {/* Rules Pill Card */}
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-[11px] space-y-1">
              <div className="flex items-center gap-1.5 font-heading font-bold text-amber-400 text-xs">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>Pravidla 2D klíčových momentů</span>
              </div>
              <p className="t-text-sec leading-snug text-[10.5px]">
                V každé třetině nastanou <strong>2 až 4 klíčové 2D situace</strong> (útok i obrana
                napříč 1.–4. lajnou). V každé třetině máš <strong>1 taktický zásah kartou (1/1)</strong>
                — buď kartu ze své pětky na ledě vyneseš hned, nebo ji pošetříš na další šanci!
              </p>
            </div>

            {/* Opponent Selector */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold t-text-sec">
                  Soupeř z Prime Ice League (32 klubů)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    const others = CLUBS.filter((c) => c.id !== selectedClubId);
                    const pick = others[Math.floor(Math.random() * others.length)];
                    if (pick) setSelectedClubId(pick.id);
                  }}
                  className="inline-flex items-center gap-1 text-[10.5px] font-semibold t-accent-text"
                >
                  <Shuffle className="w-3 h-3" />
                  Náhodný klub
                </button>
              </div>
              <select
                value={selectedClubId}
                onChange={(e) => setSelectedClubId(e.target.value)}
                className="w-full t-input px-3 py-2 text-xs font-semibold"
              >
                {CLUBS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {c.fullName} ({c.division})
                  </option>
                ))}
              </select>
            </div>

            {/* Difficulty Toggle */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold t-text-sec block">
                Úroveň soupeře
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    setDifficulty('MATCHED');
                  }}
                  className={`p-2.5 rounded-xl border text-left transition ${
                    difficulty === 'MATCHED'
                      ? 'border-[var(--accent)] bg-[var(--accent)]/12'
                      : 'border-[var(--border-color)] t-panel-inset'
                  }`}
                >
                  <p className="text-xs font-bold t-text">Vyrovnaný duel</p>
                  <p className="text-[10px] t-text-muted mt-0.5 leading-snug">
                    Kalibrace k OVR tvé sestavy — rozhodují karty a volba v šancích.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    setDifficulty('FULL_PIL');
                  }}
                  className={`p-2.5 rounded-xl border text-left transition ${
                    difficulty === 'FULL_PIL'
                      ? 'border-[var(--accent)] bg-[var(--accent)]/12'
                      : 'border-[var(--border-color)] t-panel-inset'
                  }`}
                >
                  <p className="text-xs font-bold t-text">Plná síla PIL (+45)</p>
                  <p className="text-[10px] t-text-muted mt-0.5 leading-snug">
                    Skutečná soupiska klubu bez úprav (+bonus mincí za výhru).
                  </p>
                </button>
              </div>
            </div>

            {/* Start Buttons */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={startInteractiveMatch}
                className="t-btn-primary py-2.5 px-3 text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5" />
                Živý 2D zápas
              </button>
              <button
                type="button"
                onClick={startInstantSimulation}
                className="t-btn-ghost py-2.5 px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <FastForward className="w-3.5 h-3.5" />
                Rychlá simulace
              </button>
            </div>
          </div>
        ) : (
          /* ===================================================================
             LIVE MATCH / KEY MOMENT 2D ARENA / SHOOTOUT / POST-MATCH
             =================================================================== */
          <div className="flex-1 flex flex-col min-h-0">
            {/* Persistent Scoreboard */}
            <div className="px-3.5 py-2.5 bg-[var(--surface-2)] border-b border-[var(--border-color)] shrink-0">
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ClubCrest
                    crest={userSetup.crest}
                    primaryColor={userSetup.primaryColor}
                    secondaryColor={userSetup.secondaryColor}
                    size={32}
                  />
                  <div className="min-w-0">
                    <p className="font-heading text-xs font-bold t-text truncate">
                      {userSetup.shortCode}
                    </p>
                    <p className="font-mono-num text-[9.5px] t-text-muted">
                      OVR {userSetup.avgOvr}
                    </p>
                  </div>
                </div>

                <div className="text-center px-2">
                  <div className="font-mono-num text-2xl font-extrabold t-text leading-none tracking-tight">
                    {liveHomeScore} : {liveAwayScore}
                  </div>
                  <p className="font-mono-num text-[9.5px] t-accent-text font-semibold mt-1">
                    {periodHeadline}
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 min-w-0 text-right">
                  <div className="min-w-0">
                    <p className="font-heading text-xs font-bold t-text truncate">
                      {opponentPreview.shortCode}
                    </p>
                    <p className="font-mono-num text-[9.5px] t-text-muted">
                      OVR {opponentPreview.avgOvr}
                    </p>
                  </div>
                  <ClubCrest
                    crest={opponentPreview.crest}
                    primaryColor={opponentPreview.primaryColor}
                    secondaryColor={opponentPreview.secondaryColor}
                    size={32}
                  />
                </div>
              </div>

              {/* Tactical Status Bar (1 Card Token per Period + Speed / Skip) */}
              {stage !== 'FINISHED' ? (
                <div className="mt-2 pt-2 border-t border-[var(--border-color)] flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono-num text-[10px] font-bold border ${
                      periodCardAvailable
                        ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                        : 'bg-[var(--surface-3)] border-[var(--border-color)] t-text-muted'
                    }`}
                  >
                    <Layers className="w-3 h-3" />
                    {periodCardAvailable
                      ? 'Karta třetiny: 1/1 k dispozici'
                      : 'Karta třetiny: 0/1 (využita)'}
                  </span>

                  <div className="flex items-center gap-1.5">
                    {stage === 'CLOCK_RUNNING' && (
                      <button
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          setClockSpeed((s) => (s === 1 ? 2 : 1));
                        }}
                        className="t-btn-ghost px-2 py-0.5 text-[10px] font-mono-num font-bold"
                      >
                        {clockSpeed}×
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleSkipRemainingMatch}
                      className="t-btn-ghost px-2 py-0.5 text-[10px] font-semibold inline-flex items-center gap-1"
                    >
                      <FastForward className="w-2.5 h-2.5" />
                      Do konce
                    </button>
                  </div>
                </div>
              ) : finalResult ? (
                <div className="mt-2 pt-2 border-t border-[var(--border-color)] flex items-center justify-between text-[10.5px]">
                  <span className="font-mono-num t-text-muted">
                    Třetiny: {finalResult.homeStats.periodGoals[0]}:
                    {finalResult.awayStats.periodGoals[0]},{' '}
                    {finalResult.homeStats.periodGoals[1]}:
                    {finalResult.awayStats.periodGoals[1]},{' '}
                    {finalResult.homeStats.periodGoals[2]}:
                    {finalResult.awayStats.periodGoals[2]}
                    {finalResult.wentToOvertime
                      ? ` (${finalResult.wentToShootout ? 'SN' : 'PP'} ${finalResult.homeStats.periodGoals[3]}:${finalResult.awayStats.periodGoals[3]})`
                      : ''}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full t-badge-success px-2 py-0.5 font-mono-num font-bold">
                    <Coins className="w-3 h-3" />+{coinRewardEarned}
                  </span>
                </div>
              ) : null}
            </div>

            {/* ===============================================================
                STAGE 2A: KEY MOMENT — TACTICAL 2D PREVIEW & REAL HOCKEYCARD PICK
               =============================================================== */}
            {stage === 'MOMENT_SELECT' &&
              activeMoment &&
              liveCtrl &&
              selectedPreviewSlot &&
              previewEvaluation && (
                <div className="flex-1 overflow-y-auto p-3 space-y-2.5 min-h-0">
                  {/* Situation VS Banner */}
                  {(() => {
                    const meta = KEY_MOMENT_SCENARIOS[activeMoment.kind];
                    const isAtt = meta.context === 'USER_ATTACK';
                    const doneInPeriod =
                      periodMomentsTotal[period] - (schedule[period]?.length ?? 0);
                    return (
                      <div className="rounded-xl border border-amber-400/45 bg-slate-900/90 px-3 py-2 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[10px]">
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-mono-num font-extrabold ${
                              isAtt
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-sky-500/20 text-sky-300'
                            }`}
                          >
                            {isAtt ? '⚡ ÚTOČNÁ ŠANCE' : '🛡️ OBRANNÁ SITUACE'} ·{' '}
                            {activeMoment.userLineNumber}. LAJNA
                          </span>
                          <span className="font-mono-num text-slate-400">
                            Situace {doneInPeriod}/{periodMomentsTotal[period]} ve třetině
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-heading text-xs font-extrabold text-white">
                            {meta.title}
                          </p>
                          <span className="font-mono-num text-[10px] font-bold text-amber-300 shrink-0">
                            {meta.userStatCodes.join('+')} vs {meta.oppStatCodes.join('+')}
                          </span>
                        </div>
                        <p className="text-[10.5px] text-slate-300 leading-snug">
                          {meta.subtitle}
                        </p>
                      </div>
                    );
                  })()}

                  {/* Full-Formation 2D Rink Tactical Preview (All 11/10 Players on Ice!) */}
                  <Match2DRinkCanvas
                    mode="PREVIEW"
                    playKind={activeMoment.kind}
                    userTeam={liveCtrl.homeTeam}
                    aiTeam={liveCtrl.awayTeam}
                    userLine={
                      liveCtrl.homeTeam.lines[activeMoment.userLineNumber - 1] ??
                      liveCtrl.homeTeam.lines[0]
                    }
                    aiLine={
                      liveCtrl.awayTeam.lines[activeMoment.aiLineNumber - 1] ??
                      liveCtrl.awayTeam.lines[0]
                    }
                    activeUserSlot={selectedPreviewSlot}
                    activeOpponentSlot={previewEvaluation.opponentSlot}
                    isPowerPlay={activeMoment.isPowerPlay}
                    faceoffSide={activeMoment.faceoffSide}
                  />

                  {/* Strip of User's ACTUAL <HockeyCard /> Cards from Current Line on Ice! */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[10.5px] px-0.5">
                      <span className="font-semibold t-text">
                        Ťukni na kartu hráče na ledě pro náhled:
                      </span>
                      <span className="font-mono-num text-[10px] text-amber-400 font-bold">
                        Šance s kartou: {previewEvaluation.winProbabilityPct} %
                      </span>
                    </div>

                    <div className="flex gap-2 overflow-x-auto pb-1 pt-0.5 px-0.5">
                      {momentCandidates.map((cand) => {
                        const isSelected = cand.template.id === selectedPreviewSlot.template.id;
                        const isAlreadyUsedInMatch = usedCardIdsInMatch.includes(
                          cand.template.id
                        );
                        const candEval = evaluateKeyMomentCardOption(
                          cand,
                          liveCtrl.homeTeam,
                          liveCtrl.awayTeam,
                          activeMoment,
                          true
                        );

                        return (
                          <button
                            key={cand.template.id}
                            type="button"
                            onClick={() => {
                              sound.playClick();
                              setPreviewSlotId(cand.template.id);
                            }}
                            className={`relative w-[82px] shrink-0 flex flex-col items-center gap-1 rounded-xl p-1 border transition ${
                              isSelected
                                ? 'border-amber-400 bg-amber-500/15 shadow-[0_0_14px_rgba(251,191,36,0.3)] -translate-y-0.5'
                                : 'border-[var(--border-color)] bg-[var(--surface-2)] opacity-85 hover:opacity-100'
                            }`}
                          >
                            <div
                              className={`w-full relative ${
                                isAlreadyUsedInMatch ? 'grayscale opacity-55' : ''
                              }`}
                            >
                              <HockeyCard
                                template={cand.template}
                                instance={cand.instance}
                                chemistryBonus={cand.chemistryBonus}
                                size="slot"
                              />
                              {isAlreadyUsedInMatch && (
                                <div className="absolute inset-0 rounded-[10px] bg-slate-950/65 flex flex-col items-center justify-center text-amber-200 p-1">
                                  <Lock className="w-3.5 h-3.5 mb-0.5" />
                                  <span className="font-mono-num text-[8px] font-extrabold uppercase">
                                    Využita
                                  </span>
                                </div>
                              )}
                            </div>

                            <div className="w-full flex items-center justify-between px-0.5 text-[9.5px] font-mono-num">
                              <span className="font-bold t-text-sec">{cand.assignedSlot}</span>
                              <span className="font-extrabold text-emerald-400">
                                {candEval.winProbabilityPct}%
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Selected Card Stat Breakdown + Deploy vs. Save Period Token Actions */}
                  {(() => {
                    const isLocked = usedCardIdsInMatch.includes(
                      selectedPreviewSlot.template.id
                    );
                    const allCandidatesLocked = momentCandidates.every((c) =>
                      usedCardIdsInMatch.includes(c.template.id)
                    );
                    const canDeployThisCard = !isLocked || allCandidatesLocked;

                    return (
                      <div className="space-y-2 pt-0.5">
                        <div className="t-panel-inset px-2.5 py-2 flex items-center justify-between gap-2 text-[10.5px]">
                          <div className="min-w-0">
                            <p className="font-heading font-bold t-text text-xs truncate">
                              #{selectedPreviewSlot.template.number}{' '}
                              {selectedPreviewSlot.template.fullName} ({selectedPreviewSlot.assignedSlot})
                            </p>
                            <p className="font-mono-num text-[10px] t-text-muted truncate">
                              {previewEvaluation.stat1Code} {previewEvaluation.stat1Val} ·{' '}
                              {previewEvaluation.stat2Code} {previewEvaluation.stat2Val}
                              {previewEvaluation.abilityName
                                ? ` · ★ ${previewEvaluation.abilityName} +${previewEvaluation.abilityBoost}`
                                : ''}
                            </p>
                          </div>
                          <div className="text-right shrink-0 font-mono-num">
                            <span className="block text-xs font-extrabold text-amber-400">
                              {previewEvaluation.winProbabilityPct} %
                            </span>
                            <span className="block text-[9px] t-text-muted">
                              AI bez karty: {aiFallbackEvaluation?.winProbabilityPct ?? 45} %
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-1.5">
                          <button
                            type="button"
                            disabled={!canDeployThisCard}
                            onClick={() => handleDeployCard(selectedPreviewSlot)}
                            className={`py-2.5 px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition ${
                              canDeployThisCard
                                ? 't-btn-primary shadow-lg'
                                : 'bg-[var(--surface-3)] t-text-muted cursor-not-allowed'
                            }`}
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            {canDeployThisCard
                              ? `Vynést kartu #${selectedPreviewSlot.template.number} ${selectedPreviewSlot.template.lastName} (1/1)`
                              : 'Tato karta už byla v zápase vynesená — zvol jinou'}
                          </button>

                          <button
                            type="button"
                            onClick={handleSaveTokenAndPlayAI}
                            className="t-btn-ghost py-2 px-3 rounded-xl text-[11px] font-semibold inline-flex items-center justify-center gap-1.5"
                          >
                            <Shield className="w-3.5 h-3.5" />
                            Šetřit kartu na další šanci ve třetině · Dohrát AI
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

            {/* ===============================================================
                STAGE 2B: SUPERCARD 3D FLIP & ABILITY CLASH OVERLAY
               =============================================================== */}
            {stage === 'MOMENT_CLASH' && activeMoment && activeResolution && (
              <div className="flex-1 overflow-y-auto p-3.5 flex flex-col justify-center space-y-3">
                <MatchCardClashOverlay
                  evaluation={activeResolution.evalResult}
                  scenarioTitle={KEY_MOMENT_SCENARIOS[activeMoment.kind].title}
                  usedCardToken={activeResolution.usedCardToken}
                  onClashComplete={() => setStage('MOMENT_PLAYBACK')}
                />
              </div>
            )}

            {/* ===============================================================
                STAGE 2C: FULL-FORMATION 2D CHOREOGRAPHED ICE PLAYBACK
               =============================================================== */}
            {stage === 'MOMENT_PLAYBACK' && activeMoment && activeResolution && liveCtrl && (
              <div className="flex-1 overflow-y-auto p-3 space-y-2.5 flex flex-col justify-between">
                <div className="space-y-2.5">
                  <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-heading text-xs font-extrabold t-text truncate">
                        {KEY_MOMENT_SCENARIOS[activeMoment.kind].title}
                      </p>
                      <p className="font-mono-num text-[10px] t-accent-text truncate">
                        #{activeResolution.evalResult.slot.template.number}{' '}
                        {activeResolution.evalResult.slot.template.lastName} vs. #
                        {activeResolution.evalResult.opponentSlot.template.number}{' '}
                        {activeResolution.evalResult.opponentSlot.template.lastName} ·{' '}
                        {activeResolution.duelBadge}
                      </p>
                    </div>
                    {activeResolution.usedCardToken ? (
                      <span className="shrink-0 rounded bg-amber-500/20 border border-amber-400/50 px-1.5 py-0.5 font-mono-num text-[9px] font-bold text-amber-300">
                        ★ KARTA
                      </span>
                    ) : (
                      <span className="shrink-0 rounded bg-[var(--surface-3)] px-1.5 py-0.5 font-mono-num text-[9px] t-text-muted">
                        AI HRA
                      </span>
                    )}
                  </div>

                  <Match2DRinkCanvas
                    mode="PLAYBACK"
                    playKind={activeMoment.kind}
                    userTeam={liveCtrl.homeTeam}
                    aiTeam={liveCtrl.awayTeam}
                    userLine={
                      liveCtrl.homeTeam.lines[activeMoment.userLineNumber - 1] ??
                      liveCtrl.homeTeam.lines[0]
                    }
                    aiLine={
                      liveCtrl.awayTeam.lines[activeMoment.aiLineNumber - 1] ??
                      liveCtrl.awayTeam.lines[0]
                    }
                    activeUserSlot={activeResolution.evalResult.slot}
                    activeOpponentSlot={activeResolution.evalResult.opponentSlot}
                    isPowerPlay={activeMoment.isPowerPlay}
                    faceoffSide={activeMoment.faceoffSide}
                    userWonDuel={activeResolution.userWonDuel}
                    goalScoredBy={activeResolution.goalScoredBy}
                    userGoalHornId={profile.goalHornId}
                    onPlaybackComplete={handleFinish2DPlayback}
                  />

                  <div className="t-panel-inset p-2.5 text-[11px] space-y-0.5">
                    <p className="font-heading font-bold t-text text-xs">
                      {activeResolution.headline}
                    </p>
                    <p className="t-text-muted text-[10.5px]">{activeResolution.detail}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleFinish2DPlayback}
                  className="w-full t-btn-ghost py-2 text-xs font-semibold inline-flex items-center justify-center gap-1"
                >
                  Pokračovat v zápase
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* ===============================================================
                STAGE 3: INTERMISSION BETWEEN PERIODS
               =============================================================== */}
            {stage === 'INTERMISSION' && liveCtrl && (
              <div className="flex-1 p-5 flex flex-col items-center justify-center text-center space-y-3.5">
                <div className="w-12 h-12 rounded-2xl t-accent-pill flex items-center justify-center">
                  <Sparkles className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-heading text-base font-extrabold t-text">
                    {period === 4
                      ? 'Nerozhodně po 60 minutách — Prodloužení 3 na 3!'
                      : `Konec ${period}. třetiny (${liveHomeScore}:${liveAwayScore})`}
                  </h3>
                  <p className="text-xs t-text-muted mt-1">
                    Střely na bránu {liveCtrl.homeStats.shots}:{liveCtrl.awayStats.shots} · Buly{' '}
                    {liveCtrl.homeStats.faceoffsWon}:{liveCtrl.awayStats.faceoffsWon}
                  </p>
                </div>

                <div className="w-full t-panel-inset p-3 text-xs space-y-1">
                  <p className="font-bold text-amber-400">
                    🃏 Taktická karta obnovena (1/1) na{' '}
                    {period === 4 ? 'prodloužení!' : `${period + 1}. třetinu!`}
                  </p>
                  <p className="text-[10.5px] t-text-muted">
                    Formace si během přestávky doplnily energii na střídačce.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleStartNextPeriod}
                  className="w-full t-btn-primary py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" />
                  {period === 4
                    ? 'Zahájit prodloužení 3 na 3'
                    : `Zahájit ${period + 1}. třetinu`}
                </button>
              </div>
            )}

            {/* ===============================================================
                STAGE 4: INTERACTIVE SHOOTOUT (5 ROUNDS + SUDDEN DEATH)
               =============================================================== */}
            {stage === 'SHOOTOUT' && shootout && liveCtrl && (
              <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
                {/* 5-Puck Tracker */}
                <div className="t-panel-inset p-3 space-y-2 text-center">
                  <p className="font-heading text-xs font-extrabold t-text uppercase">
                    {shootout.round <= 5
                      ? `${shootout.round}. série samostatných nájezdů`
                      : `Náhlá smrt · ${shootout.round}. série`}
                  </p>
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    {[
                      { code: userSetup.shortCode, hist: shootout.homeHistory, side: 'HOME' },
                      {
                        code: opponentPreview.shortCode,
                        hist: shootout.awayHistory,
                        side: 'AWAY',
                      },
                    ].map((row) => (
                      <div key={row.side} className="flex flex-col items-center gap-1">
                        <span className="font-mono-num text-[10px] font-bold t-text-sec">
                          {row.code}
                        </span>
                        <div className="flex items-center gap-1">
                          {Array.from({ length: Math.max(5, shootout.round) }).map((_, i) => {
                            const val = row.hist[i];
                            return (
                              <span
                                key={i}
                                className={`w-4 h-4 rounded-full font-mono-num text-[9px] font-extrabold flex items-center justify-center border ${
                                  val === true
                                    ? 'bg-emerald-500 border-emerald-300 text-slate-950'
                                    : val === false
                                    ? 'bg-rose-600 border-rose-300 text-white'
                                    : 'bg-[var(--surface-3)] border-[var(--border-color)] t-text-muted'
                                }`}
                              >
                                {val === true ? '✓' : val === false ? '✕' : i + 1}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {shootout.animatingAttempt ? (
                  <Match2DRinkCanvas
                    mode="PLAYBACK"
                    playKind="SHOOTOUT_ATTEMPT"
                    userTeam={liveCtrl.homeTeam}
                    aiTeam={liveCtrl.awayTeam}
                    userLine={liveCtrl.homeTeam.lines[0]}
                    aiLine={liveCtrl.awayTeam.lines[0]}
                    activeUserSlot={
                      shootout.animatingAttempt.side === 'HOME'
                        ? shootout.animatingAttempt.shooter
                        : liveCtrl.homeTeam.goalie
                    }
                    activeOpponentSlot={
                      shootout.animatingAttempt.side === 'HOME'
                        ? liveCtrl.awayTeam.goalie
                        : shootout.animatingAttempt.shooter
                    }
                    userWonDuel={
                      shootout.animatingAttempt.side === 'HOME'
                        ? shootout.animatingAttempt.isGoal
                        : !shootout.animatingAttempt.isGoal
                    }
                    goalScoredBy={
                      shootout.animatingAttempt.isGoal
                        ? shootout.animatingAttempt.side
                        : null
                    }
                    userGoalHornId={profile.goalHornId}
                    onPlaybackComplete={handleCompleteShootoutAnimation}
                  />
                ) : (
                  (() => {
                    const idx = (shootout.round - 1) % shootout.homeOrder.length;
                    const isUserShooting = shootout.turn === 'HOME';
                    const userCardSlot = isUserShooting
                      ? shootout.homeOrder[idx]
                      : liveCtrl.homeTeam.goalie;
                    const oppCardSlot = isUserShooting
                      ? liveCtrl.awayTeam.goalie
                      : shootout.awayOrder[idx];

                    return (
                      <div className="space-y-3">
                        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                          <div className="flex flex-col items-center gap-1">
                            <span className="font-mono-num text-[9.5px] font-bold text-amber-300">
                              {isUserShooting ? 'TVŮJ STŘELEC' : 'TVŮJ BRANKÁŘ'}
                            </span>
                            <div className="w-[116px]">
                              <HockeyCard
                                template={userCardSlot.template}
                                instance={userCardSlot.instance}
                                size="grid"
                              />
                            </div>
                          </div>

                          <span className="font-heading text-xs font-black t-text-muted">VS</span>

                          <div className="flex flex-col items-center gap-1">
                            <span className="font-mono-num text-[9.5px] font-bold text-rose-300">
                              {isUserShooting ? 'GÓLMAN SOUPEŘE' : 'STŘELEC SOUPEŘE'}
                            </span>
                            <div className="w-[116px]">
                              <HockeyCard
                                template={oppCardSlot.template}
                                instance={oppCardSlot.instance}
                                size="grid"
                              />
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={handleRunShootoutAttempt}
                          className="w-full t-btn-primary py-2.5 text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                        >
                          <Play className="w-3.5 h-3.5" />
                          {isUserShooting
                            ? `Jet nájezd (#${userCardSlot.template.number} ${userCardSlot.template.lastName})`
                            : `Čelit nájezdu (#${oppCardSlot.template.number} ${oppCardSlot.template.lastName})`}
                        </button>
                      </div>
                    );
                  })()
                )}
              </div>
            )}

            {/* ===============================================================
                STAGE 5: CLOCK RUNNING & FINISHED — ZONE TRACKER, FEED, STATS, STARS
               =============================================================== */}
            {(stage === 'CLOCK_RUNNING' || stage === 'FINISHED') && displayResult && (
              <>
                {/* Live Zone & 4-Line Energy Dashboard while clock is running */}
                {stage === 'CLOCK_RUNNING' && liveCtrl && (
                  <div className="px-3.5 pt-2.5 space-y-2 shrink-0">
                    {/* 3-Zone Ice Pressure Bar */}
                    <div className="t-panel-inset p-2.5 space-y-1.5">
                      <div className="grid grid-cols-3 gap-1 text-[9.5px] font-mono-num font-bold text-center">
                        <span
                          className={`py-0.5 rounded ${
                            currentZone === 'DEF'
                              ? 'bg-rose-500/25 text-rose-300 border border-rose-400/40'
                              : 't-text-muted'
                          }`}
                        >
                          OBRANNÉ PÁSMO
                        </span>
                        <span
                          className={`py-0.5 rounded ${
                            currentZone === 'NEU'
                              ? 'bg-sky-500/25 text-sky-300 border border-sky-400/40'
                              : 't-text-muted'
                          }`}
                        >
                          STŘEDNÍ PÁSMO
                        </span>
                        <span
                          className={`py-0.5 rounded ${
                            currentZone === 'OFF'
                              ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/40'
                              : 't-text-muted'
                          }`}
                        >
                          ÚTOČNÉ PÁSMO
                        </span>
                      </div>
                      <p className="text-[10.5px] t-text leading-snug truncate">{liveTicker}</p>
                    </div>

                    {/* 4 Lines Live Energy & Active Shift Highlight */}
                    <div className="grid grid-cols-4 gap-1.5">
                      {liveCtrl.homeTeam.lines.map((ln) => {
                        const isOnIce = ln.lineNumber === activeLineNum;
                        return (
                          <div
                            key={ln.lineNumber}
                            className={`rounded-lg px-2 py-1 border text-[9.5px] font-mono-num ${
                              isOnIce
                                ? 'border-[var(--accent)] bg-[var(--accent)]/12 t-text font-bold'
                                : 'border-[var(--border-color)] bg-[var(--surface-2)] t-text-muted'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span>{ln.lineNumber}.L</span>
                              <span>{Math.round(ln.energy)}%</span>
                            </div>
                            <div className="mt-1 h-1 rounded-full bg-black/30 overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{
                                  width: `${Math.round(ln.energy)}%`,
                                  backgroundColor:
                                    ln.energy > 60 ? '#10B981' : ln.energy > 38 ? '#F59E0B' : '#EF4444',
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Sub-Tabs */}
                <div className="px-3.5 pt-2.5 shrink-0">
                  <div className="grid grid-cols-3 p-0.5 t-segmented">
                    {(
                      [
                        ['FEED', `Přenos (${displayResult.events.length})`],
                        ['STATS', 'Statistiky'],
                        ['STARS', '3 hvězdy'],
                      ] as Array<[PostTab, string]>
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          setActiveTab(id);
                        }}
                        className={`py-1.5 text-[11px] font-semibold rounded-[7px] transition ${
                          activeTab === id ? 't-btn-primary' : 't-text-muted'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Tab Content */}
                <div className="flex-1 overflow-y-auto p-3.5 space-y-2 min-h-0">
                  {activeTab === 'FEED' &&
                    (displayResult.events.length === 0 ? (
                      <p className="text-center text-xs t-text-muted py-6">
                        Časomíra běží — čekáme na první klíčový moment třetiny...
                      </p>
                    ) : (
                      [...displayResult.events].reverse().map((ev) => (
                        <div
                          key={ev.id}
                          className={`rounded-xl border p-2.5 transition ${renderEventStyle(ev)}`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono-num font-extrabold px-1.5 py-0.5 rounded bg-black/25 text-white">
                                {periodBadge(ev.period)} {ev.timeStr !== 'SN' ? ev.timeStr : ''}
                              </span>
                              <span className="font-mono-num font-bold t-text-sec">
                                {ev.teamSide === 'HOME'
                                  ? displayResult.homeTeam.shortCode
                                  : displayResult.awayTeam.shortCode}
                              </span>
                              {ev.isPowerPlay && (
                                <span className="rounded bg-amber-500/25 text-amber-300 px-1 py-[1px] font-mono-num text-[8.5px] font-bold">
                                  PP 5v4
                                </span>
                              )}
                              {ev.isClutch && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-fuchsia-500/25 text-fuchsia-200 px-1 py-[1px] font-mono-num text-[8.5px] font-bold">
                                  <Flame className="w-2.5 h-2.5" />
                                  CLUTCH
                                </span>
                              )}
                            </div>
                            {ev.duelBadge && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-900/70 border border-white/15 px-2 py-0.5 font-mono-num text-[9px] font-bold text-sky-300">
                                <Zap className="w-2.5 h-2.5 text-amber-300" />
                                {ev.duelBadge}
                              </span>
                            )}
                          </div>
                          <p className="font-heading text-xs font-bold t-text mt-1.5 leading-snug">
                            {ev.headline}
                          </p>
                          <p className="text-[10.5px] t-text-muted mt-0.5 leading-snug">
                            {ev.detail}
                          </p>
                        </div>
                      ))
                    ))}

                  {activeTab === 'STATS' && (
                    <div className="space-y-2">
                      {[
                        {
                          label: 'Střely na bránu',
                          h: displayResult.homeStats.shots,
                          a: displayResult.awayStats.shots,
                        },
                        {
                          label: 'Vyhraná vhazování (Buly)',
                          h: `${displayResult.homeStats.faceoffsWon} (${Math.round(
                            (displayResult.homeStats.faceoffsWon /
                              Math.max(1, displayResult.homeStats.faceoffsTotal)) *
                              100
                          )} %)`,
                          a: `${displayResult.awayStats.faceoffsWon} (${Math.round(
                            (displayResult.awayStats.faceoffsWon /
                              Math.max(1, displayResult.awayStats.faceoffsTotal)) *
                              100
                          )} %)`,
                          hRaw: displayResult.homeStats.faceoffsWon,
                          aRaw: displayResult.awayStats.faceoffsWon,
                        },
                        {
                          label: 'Šance a góly z dorážek (DOR)',
                          h: `${displayResult.homeStats.reboundGoals} / ${displayResult.homeStats.reboundChances}`,
                          a: `${displayResult.awayStats.reboundGoals} / ${displayResult.awayStats.reboundChances}`,
                          hRaw: displayResult.homeStats.reboundChances,
                          aRaw: displayResult.awayStats.reboundChances,
                        },
                        {
                          label: 'Tečované střely a góly (TEČ)',
                          h: `${displayResult.homeStats.deflectionGoals} / ${displayResult.homeStats.deflections}`,
                          a: `${displayResult.awayStats.deflectionGoals} / ${displayResult.awayStats.deflections}`,
                          hRaw: displayResult.homeStats.deflections,
                          aRaw: displayResult.awayStats.deflections,
                        },
                        {
                          label: 'Zblokované střely (BLK)',
                          h: displayResult.homeStats.blockedShots,
                          a: displayResult.awayStats.blockedShots,
                        },
                        {
                          label: 'Rozdané hity (HIT)',
                          h: displayResult.homeStats.hits,
                          a: displayResult.awayStats.hits,
                        },
                        {
                          label: 'Využité přesilovky',
                          h: `${displayResult.homeStats.powerPlayGoals} / ${displayResult.homeStats.powerPlays}`,
                          a: `${displayResult.awayStats.powerPlayGoals} / ${displayResult.awayStats.powerPlays}`,
                          hRaw: displayResult.homeStats.powerPlayGoals,
                          aRaw: displayResult.awayStats.powerPlayGoals,
                        },
                      ].map((row) => {
                        const hv = typeof row.h === 'number' ? row.h : row.hRaw ?? 0;
                        const av = typeof row.a === 'number' ? row.a : row.aRaw ?? 0;
                        const sum = hv + av || 1;
                        const hPct = Math.round((hv / sum) * 100);
                        return (
                          <div key={row.label} className="t-panel-inset p-2.5 space-y-1.5">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-mono-num font-bold t-text">{row.h}</span>
                              <span className="text-[10.5px] t-text-muted font-medium">
                                {row.label}
                              </span>
                              <span className="font-mono-num font-bold t-text">{row.a}</span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-[var(--surface-3)] overflow-hidden flex">
                              <div
                                className="h-full transition-all"
                                style={{
                                  width: `${hv === 0 && av === 0 ? 50 : hPct}%`,
                                  backgroundColor: 'var(--accent)',
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {activeTab === 'STARS' && (
                    <div className="space-y-2">
                      {displayResult.threeStars.map((star, idx) => (
                        <div
                          key={`${star.teamSide}-${star.playerId}`}
                          className="t-panel-inset p-3 flex items-center justify-between gap-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-full t-accent-pill flex items-center justify-center font-mono-num text-xs font-extrabold shrink-0">
                              {idx + 1}★
                            </div>
                            <div className="min-w-0">
                              <p className="font-heading text-xs font-bold t-text truncate">
                                {star.fullName}
                              </p>
                              <p className="text-[10.5px] t-text-muted">
                                {star.teamSide === 'HOME'
                                  ? displayResult.homeTeam.name
                                  : displayResult.awayTeam.name}{' '}
                                · {star.slot}
                              </p>
                            </div>
                          </div>
                          <div className="text-right font-mono-num text-[11px] shrink-0">
                            {star.position === 'G' ? (
                              <>
                                <p className="font-bold t-accent-text">
                                  {star.saves}/{star.shotsAgainst} zák.
                                </p>
                                <p className="text-[9.5px] t-text-muted">
                                  {Math.round(
                                    (star.saves / Math.max(1, star.shotsAgainst)) * 100
                                  )}{' '}
                                  % · {star.reboundSaves} dor.
                                </p>
                              </>
                            ) : (
                              <>
                                <p className="font-bold t-accent-text">
                                  {star.goals}G + {star.assists}A
                                </p>
                                <p className="text-[9.5px] t-text-muted">
                                  {star.shots} stř
                                  {star.faceoffsTaken > 0
                                    ? ` · Buly ${star.faceoffsWon}/${star.faceoffsTaken}`
                                    : star.blocks > 0
                                    ? ` · ${star.blocks} blk`
                                    : ''}
                                </p>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Post-Match Footer */}
                {stage === 'FINISHED' && (
                  <div className="p-3 border-t border-[var(--border-color)] grid grid-cols-2 gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        setFinalResult(null);
                        setRewardClaimed(false);
                        setStage('LOBBY');
                      }}
                      className="t-btn-primary py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Další zápas
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        onClose();
                      }}
                      className="t-btn-ghost py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <Trophy className="w-3.5 h-3.5" />
                      Hotovo
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
