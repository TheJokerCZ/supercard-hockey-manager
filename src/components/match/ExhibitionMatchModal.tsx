import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Coins,
  FastForward,
  Flame,
  Link2,
  Play,
  RotateCcw,
  Shield,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Timer,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  MatchLengthMode,
  TacticalPhysicalMode,
  TacticalRiskMode,
  TacticalShootingMode,
  UserClubProfile,
} from '../../types/game';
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
  MATCH_LENGTH_PRESETS,
  ScheduledKeyMoment,
  evaluateDualCardMoment,
  evaluateKeyMomentCardOption,
  getEligibleUserSlotsForMoment,
  pickDefaultAiControlledUserSlot,
} from '../../engine/matchMoments';
import type { MatchCompletionPayload } from '../../store/useGameStore';
import { ClubCrest } from '../club/ClubCrest';
import { HockeyCard } from '../card/HockeyCard';
import { Match2DRinkCanvas } from './Match2DRinkCanvas';
import { MatchCardClashOverlay } from './MatchCardClashOverlay';
import { audio, useAudioPreferences } from '../../audio/audioEngine';

interface ExhibitionMatchModalProps {
  profile: UserClubProfile;
  onRecordResult: (payload: MatchCompletionPayload) => void;
  onClose: () => void;
}

type DifficultyMode = 'MATCHED' | 'FULL_PIL';
type PostTab = 'FEED' | 'STATS' | 'STARS';
type FeedFilter = 'IMPORTANT' | 'GOAL' | 'PENALTY' | 'ALL';
type StatsPeriodFilter = 'TOTAL' | 0 | 1 | 2 | 3;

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
  round: number;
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

function formatToi(sec: number): string {
  const mm = Math.floor(sec / 60);
  const ss = String(Math.round(sec % 60)).padStart(2, '0');
  return `${mm}:${ss}`;
}

export const ExhibitionMatchModal: React.FC<ExhibitionMatchModalProps> = ({
  profile,
  onRecordResult,
  onClose,
}) => {
  const { prefs: audioPrefs } = useAudioPreferences();
  const [audioMenuOpen, setAudioMenuOpen] = useState(false);

  const [selectedClubId, setSelectedClubId] = useState<string>(() => {
    const idx = Math.floor(Math.random() * CLUBS.length);
    return CLUBS[idx]?.id ?? 'hkd';
  });
  const [difficulty, setDifficulty] = useState<DifficultyMode>('MATCHED');
  const [lengthMode, setLengthMode] = useState<MatchLengthMode>('STANDARD');

  // Match Stage & Controller
  const [stage, setStage] = useState<LiveMatchStage>('LOBBY');
  const controllerRef = useRef<LiveMatchController | null>(null);
  const [finalResult, setFinalResult] = useState<MatchSimulationResult | null>(null);
  const [rewardClaimed, setRewardClaimed] = useState(false);

  // Clean On-Demand Panels
  const [activeTab, setActiveTab] = useState<PostTab>('FEED');
  const [feedFilter, setFeedFilter] = useState<FeedFilter>('IMPORTANT');
  const [statsPeriod, setStatsPeriod] = useState<StatsPeriodFilter>('TOTAL');
  const [showPlayerBoxscore, setShowPlayerBoxscore] = useState(false);
  const [benchExpanded, setBenchExpanded] = useState(false);

  // Live Clock, Period & Boost Tokens
  const [period, setPeriod] = useState<1 | 2 | 3 | 4>(1);
  const [clockSec, setClockSec] = useState<number>(0);
  const [clockSpeed, setClockSpeed] = useState<1 | 2>(1);
  const [activeLineNum, setActiveLineNum] = useState<1 | 2 | 3 | 4>(1);
  const [currentZone, setCurrentZone] = useState<'DEF' | 'NEU' | 'OFF'>('NEU');
  const [liveTicker, setLiveTicker] = useState<string>('Úvodní buly připraveno.');
  const [, setTickVersion] = useState<number>(0);

  const [boostTokensLeft, setBoostTokensLeft] = useState<number>(2);
  const [momentTimes, setMomentTimes] = useState<Record<1 | 2 | 3 | 4, number[]>>({
    1: [],
    2: [],
    3: [],
    4: [],
  });
  const [periodMomentsTotal, setPeriodMomentsTotal] = useState<Record<1 | 2 | 3 | 4, number>>({
    1: 4,
    2: 4,
    3: 4,
    4: 2,
  });

  // Active Key Moment Selection (supports 1-Card & 2-Card Combo!)
  const [activeMoment, setActiveMoment] = useState<ScheduledKeyMoment | null>(null);
  const [previewSlot1Id, setPreviewSlot1Id] = useState<string | null>(null);
  const [previewSlot2Id, setPreviewSlot2Id] = useState<string | null>(null);
  const [editingLeg, setEditingLeg] = useState<1 | 2>(1);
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
        const lengthBonus = lengthMode === 'FULL' ? 35 : lengthMode === 'STANDARD' ? 15 : 0;
        const reward =
          (won ? 135 : 50) +
          (difficulty === 'FULL_PIL' && won ? 45 : 0) +
          lengthBonus +
          sim.homeStats.goals * 5;
        onRecordResult({
          won,
          coinReward: reward,
          result: sim,
          opponentClubId: opponentClub.id,
          lengthMode,
        });
        setRewardClaimed(true);
        if (won) audio.playMatchVictory();
        else audio.playMatchDefeat();
      }
    },
    [difficulty, lengthMode, onRecordResult, opponentClub.id, rewardClaimed]
  );

  const startInstantSimulation = () => {
    const sim = simulateHockeyMatch(userSetup, opponentPreview, lengthMode);
    setRewardClaimed(false);
    setActiveTab('FEED');
    setFeedFilter('IMPORTANT');
    finalizeMatch(sim);
  };

  const startInteractiveMatch = () => {
    audio.playWhistle('faceoff');
    const ctrl = new LiveMatchController(userSetup, opponentPreview, lengthMode);
    controllerRef.current = ctrl;

    const p1 = ctrl.buildMomentTimestampsForPeriod(1);
    const p2 = ctrl.buildMomentTimestampsForPeriod(2);
    const p3 = ctrl.buildMomentTimestampsForPeriod(3);
    const p4 = ctrl.buildMomentTimestampsForPeriod(4);
    const preset = MATCH_LENGTH_PRESETS[lengthMode];

    setMomentTimes({ 1: p1, 2: p2, 3: p3, 4: p4 });
    setPeriodMomentsTotal({ 1: p1.length, 2: p2.length, 3: p3.length, 4: p4.length });
    setPeriod(1);
    setClockSec(0);
    setActiveLineNum(1);
    setCurrentZone('NEU');
    setLiveTicker(`Utkání zahájeno! ${userSetup.name} vs. ${opponentPreview.name}.`);
    setBoostTokensLeft(preset.boostTokensPerPeriod);
    setActiveMoment(null);
    setActiveResolution(null);
    setShootout(null);
    setFinalResult(null);
    setRewardClaimed(false);
    setActiveTab('FEED');
    setFeedFilter('IMPORTANT');
    setBenchExpanded(false);
    setStage('CLOCK_RUNNING');
  };

  const openMomentSelection = useCallback((moment: ScheduledKeyMoment) => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;

    const meta = KEY_MOMENT_SCENARIOS[moment.kind];
    const auto1 = pickDefaultAiControlledUserSlot(ctrl.homeTeam, ctrl.awayTeam, moment, 1);
    setActiveMoment(moment);
    setActiveLineNum(moment.userLineNumber);
    setPreviewSlot1Id(auto1.template.id);
    if (meta.cardCount === 2) {
      const auto2 = pickDefaultAiControlledUserSlot(
        ctrl.homeTeam,
        ctrl.awayTeam,
        moment,
        2,
        auto1.template.id
      );
      setPreviewSlot2Id(auto2.template.id);
    } else {
      setPreviewSlot2Id(null);
    }
    setEditingLeg(1);
    setActiveResolution(null);
    setStage('MOMENT_SELECT');
  }, []);

  // Main Clock Loop during CLOCK_RUNNING
  useEffect(() => {
    if (stage !== 'CLOCK_RUNNING') return;
    const ctrl = controllerRef.current;
    if (!ctrl) return;

    const maxClock = period === 4 ? 300 : 1200;
    const stepSec = period === 4 ? 25 : 36;
    const intervalMs = clockSpeed === 2 ? 250 : 470;

    const timer = window.setInterval(() => {
      const nextClock = Math.min(maxClock, clockSec + stepSec);
      const pending = momentTimes[period] ?? [];
      const hitClock = pending.find((t) => t <= nextClock);

      if (hitClock !== undefined) {
        window.clearInterval(timer);
        setClockSec(hitClock);
        setMomentTimes((prev) => ({
          ...prev,
          [period]: prev[period].filter((t) => t !== hitClock),
        }));
        const dynMoment = ctrl.createDynamicMomentAt(period, hitClock);
        openMomentSelection(dynMoment);
        return;
      }

      const bg = ctrl.simulateBackgroundTick(period, nextClock, stepSec);
      setCurrentZone(bg.zone);
      setActiveLineNum(bg.activeLineNum);
      setLiveTicker(bg.tickerText);
      setClockSec(nextClock);
      setTickVersion((v) => v + 1);

      if (nextClock >= maxClock) {
        window.clearInterval(timer);
        if (period < 3) {
          ctrl.recordPeriodEnd(period as 1 | 2);
          audio.playPeriodBuzzer();
          setStage('INTERMISSION');
        } else if (period === 3) {
          ctrl.recordPeriodEnd(3);
          audio.playPeriodBuzzer();
          if (ctrl.homeStats.goals !== ctrl.awayStats.goals) {
            finalizeMatch(ctrl.buildFinalResult());
          } else {
            ctrl.wentToOvertime = true;
            ctrl.homeTeam.isGoaliePulled = false;
            ctrl.awayTeam.isGoaliePulled = false;
            setPeriod(4);
            setClockSec(0);
            setBoostTokensLeft(1);
            setLiveTicker('Prodloužení 3 na 3! Náhlá smrt — první gól rozhoduje!');
            setStage('INTERMISSION');
          }
        } else {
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
  }, [clockSec, clockSpeed, finalizeMatch, momentTimes, openMomentSelection, period, stage]);

  const handlePlayMoment = (useBoost: boolean, useAiAuto = false) => {
    const ctrl = controllerRef.current;
    if (!ctrl || !activeMoment) return;

    const meta = KEY_MOMENT_SCENARIOS[activeMoment.kind];
    const cands1 = getEligibleUserSlotsForMoment(ctrl.homeTeam, activeMoment, 1);
    const cands2 = getEligibleUserSlotsForMoment(ctrl.homeTeam, activeMoment, 2);

    const s1 = useAiAuto
      ? pickDefaultAiControlledUserSlot(ctrl.homeTeam, ctrl.awayTeam, activeMoment, 1)
      : cands1.find((s) => s.template.id === previewSlot1Id) ?? cands1[0];

    let s2: MatchRosterSlot | undefined;
    if (meta.cardCount === 2) {
      s2 = useAiAuto
        ? pickDefaultAiControlledUserSlot(
            ctrl.homeTeam,
            ctrl.awayTeam,
            activeMoment,
            2,
            s1.template.id
          )
        : cands2.find((s) => s.template.id === previewSlot2Id && s.template.id !== s1.template.id) ??
          cands2.find((s) => s.template.id !== s1.template.id) ??
          cands2[0];
    }

    const actuallyBoosted = useBoost && boostTokensLeft > 0;
    if (actuallyBoosted) {
      setBoostTokensLeft((prev) => Math.max(0, prev - 1));
    }

    const res = ctrl.resolveKeyMoment(activeMoment, s1, actuallyBoosted, s2, actuallyBoosted);
    setActiveResolution(res);
    setTickVersion((v) => v + 1);
    setStage(useAiAuto ? 'MOMENT_PLAYBACK' : 'MOMENT_CLASH');
  };

  const handleFinish2DPlayback = useCallback(() => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    if (period === 4 && ctrl.homeStats.goals !== ctrl.awayStats.goals) {
      finalizeMatch(ctrl.buildFinalResult());
      return;
    }
    setActiveMoment(null);
    setActiveResolution(null);
    setStage('CLOCK_RUNNING');
  }, [finalizeMatch, period]);

  const handleStartNextPeriod = () => {
    audio.playWhistle('faceoff');
    const preset = MATCH_LENGTH_PRESETS[lengthMode];
    if (period < 3 && clockSec >= 1200) {
      const nextP = (period + 1) as 2 | 3;
      setPeriod(nextP);
      setClockSec(0);
      setBoostTokensLeft(preset.boostTokensPerPeriod);
      setLiveTicker(`Začíná ${nextP}. třetina! Boosty obnoveny (${preset.boostTokensPerPeriod}/${preset.boostTokensPerPeriod}).`);
      setStage('CLOCK_RUNNING');
    } else if (period === 4) {
      setClockSec(0);
      setBoostTokensLeft(1);
      setStage('CLOCK_RUNNING');
    }
  };

  const handleSkipRemainingMatch = () => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;

    for (const p of [1, 2, 3] as const) {
      if (p < period) continue;
      const startSec = p === period ? clockSec + 36 : 36;
      const pending = [...(momentTimes[p] ?? [])];
      let mIdx = 0;

      for (let sec = startSec; sec <= 1200; sec += 36) {
        ctrl.simulateBackgroundTick(p, sec, 36);
        while (mIdx < pending.length && pending[mIdx] <= sec) {
          const m = ctrl.createDynamicMomentAt(p, pending[mIdx]);
          const s1 = pickDefaultAiControlledUserSlot(ctrl.homeTeam, ctrl.awayTeam, m, 1);
          const s2 =
            KEY_MOMENT_SCENARIOS[m.kind].cardCount === 2
              ? pickDefaultAiControlledUserSlot(ctrl.homeTeam, ctrl.awayTeam, m, 2, s1.template.id)
              : undefined;
          ctrl.resolveKeyMoment(m, s1, false, s2, false);
          mIdx += 1;
        }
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

  const handleRunShootoutAttempt = () => {
    const ctrl = controllerRef.current;
    if (!ctrl || !shootout || shootout.animatingAttempt) return;
    const isHomeTurn = shootout.turn === 'HOME';
    const idx = (shootout.round - 1) % shootout.homeOrder.length;
    const shooter = isHomeTurn ? shootout.homeOrder[idx] : shootout.awayOrder[idx];
    const goalie = isHomeTurn ? ctrl.awayTeam.goalie : ctrl.homeTeam.goalie;
    const res = ctrl.evaluateShootoutAttempt(shooter, goalie, isHomeTurn ? 'AWAY' : 'HOME');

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
      setShootout({ ...shootout, turn: 'AWAY', homeHistory: nextHomeHist, animatingAttempt: null });
      return;
    }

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

  // Coach Live Actions
  const handleSetTactic = (
    patch:
      | { risk: TacticalRiskMode }
      | { shooting: TacticalShootingMode }
      | { physical: TacticalPhysicalMode }
  ) => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    ctrl.setTactics(patch);
    setTickVersion((v) => v + 1);
  };

  const handleUseTimeout = () => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    if (ctrl.useCoachTimeout('HOME', period, clockSec)) {
      audio.playWhistle('stoppage');
      setLiveTicker('Oddechový čas! Všem lajnám přibylo +30 % energie.');
      setTickVersion((v) => v + 1);
    }
  };

  const handleTogglePullGoalie = () => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    const nextPulled = !ctrl.homeTeam.isGoaliePulled;
    audio.playWhistle('stoppage');
    ctrl.togglePullGoalie('HOME', nextPulled, period, clockSec);
    setTickVersion((v) => v + 1);
    if (nextPulled && stage === 'CLOCK_RUNNING') {
      // Immediately launch dramatic 6v5 siege 2-card combo moment!
      const siegeMoment = ctrl.createDynamicMomentAt(period, clockSec, 'COMBO_6V5_SIEGE');
      openMomentSelection(siegeMoment);
    }
  };

  const handleSwapGoalie = () => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    if (ctrl.swapActiveGoalie('HOME', period, clockSec)) {
      audio.playWhistle('stoppage');
      setLiveTicker(`Nový brankář v brance: ${ctrl.homeTeam.goalie.template.fullName}.`);
      setTickVersion((v) => v + 1);
    }
  };

  // Derived UI Data
  const liveCtrl = controllerRef.current;
  const displayResult = finalResult ?? (liveCtrl ? liveCtrl.buildFinalResult() : null);
  const liveCounts = liveCtrl ? liveCtrl.getSkaterCounts(period === 4) : null;
  const liveHomeScore = finalResult ? finalResult.homeStats.goals : liveCtrl?.homeStats.goals ?? 0;
  const liveAwayScore = finalResult ? finalResult.awayStats.goals : liveCtrl?.awayStats.goals ?? 0;
  const momentumVal = liveCtrl?.momentum ?? 0;
  const momentumHomePct = Math.round(((momentumVal + 100) / 200) * 100);

  const periodHeadline = useMemo(() => {
    if (stage === 'FINISHED' && finalResult) {
      if (finalResult.wentToShootout) return 'Konec po nájezdech';
      if (finalResult.wentToOvertime) return 'Konec v prodloužení';
      return 'Konec zápasu';
    }
    if (stage === 'SHOOTOUT') return `Nájezdy · ${shootout?.round ?? 1}. série`;
    const cumMin = Math.floor(((period - 1) * 1200 + clockSec) / 60);
    const cumSec = Math.round(((period - 1) * 1200 + clockSec) % 60);
    const cumStr = `${String(cumMin).padStart(2, '0')}:${String(cumSec).padStart(2, '0')}`;
    if (period === 4) return `PP 3v3 · ${cumStr}`;
    return `${period}. tř. · ${cumStr}`;
  }, [clockSec, finalResult, period, shootout?.round, stage]);

  const momentMeta = activeMoment ? KEY_MOMENT_SCENARIOS[activeMoment.kind] : null;
  const isDualMoment = momentMeta?.cardCount === 2;

  const candidatesLeg1 = useMemo(
    () => (activeMoment && liveCtrl ? getEligibleUserSlotsForMoment(liveCtrl.homeTeam, activeMoment, 1) : []),
    [activeMoment, liveCtrl]
  );
  const candidatesLeg2 = useMemo(
    () => (activeMoment && liveCtrl ? getEligibleUserSlotsForMoment(liveCtrl.homeTeam, activeMoment, 2) : []),
    [activeMoment, liveCtrl]
  );

  const selectedSlot1 = useMemo(
    () => candidatesLeg1.find((s) => s.template.id === previewSlot1Id) ?? candidatesLeg1[0] ?? null,
    [candidatesLeg1, previewSlot1Id]
  );
  const selectedSlot2 = useMemo(() => {
    if (!isDualMoment) return null;
    return (
      candidatesLeg2.find(
        (s) => s.template.id === previewSlot2Id && s.template.id !== selectedSlot1?.template.id
      ) ??
      candidatesLeg2.find((s) => s.template.id !== selectedSlot1?.template.id) ??
      null
    );
  }, [candidatesLeg2, isDualMoment, previewSlot2Id, selectedSlot1]);

  const dualPreview = useMemo(() => {
    if (!activeMoment || !liveCtrl || !selectedSlot1 || !selectedSlot2) return null;
    return evaluateDualCardMoment(
      selectedSlot1,
      selectedSlot2,
      liveCtrl.homeTeam,
      liveCtrl.awayTeam,
      activeMoment,
      boostTokensLeft > 0,
      liveCtrl.momentum,
      liveCtrl.lengthMode
    );
  }, [activeMoment, boostTokensLeft, liveCtrl, selectedSlot1, selectedSlot2]);

  const singlePreview = useMemo(() => {
    if (!activeMoment || !liveCtrl || !selectedSlot1 || isDualMoment) return null;
    return evaluateKeyMomentCardOption(
      selectedSlot1,
      liveCtrl.homeTeam,
      liveCtrl.awayTeam,
      activeMoment,
      boostTokensLeft > 0,
      1,
      0,
      liveCtrl.momentum,
      liveCtrl.lengthMode
    );
  }, [activeMoment, boostTokensLeft, isDualMoment, liveCtrl, selectedSlot1]);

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
  }, [displayResult, feedFilter]);

  const coinRewardEarned = finalResult
    ? (finalResult.winner === 'HOME' ? 135 : 50) +
      (difficulty === 'FULL_PIL' && finalResult.winner === 'HOME' ? 45 : 0) +
      (lengthMode === 'FULL' ? 35 : lengthMode === 'STANDARD' ? 15 : 0) +
      finalResult.homeStats.goals * 5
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
    if (ev.kind === 'PERIOD_END') return 'border-[var(--border-strong)] bg-[var(--surface-3)]';
    return 'border-[var(--border-color)] bg-[var(--surface-2)]';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-2 sm:p-3 animate-subtle-pop"
      onClick={() => {
        if (stage === 'LOBBY' || stage === 'FINISHED') onClose();
      }}
    >
      <div
        className="t-modal w-full max-w-[428px] max-h-[95dvh] flex flex-col overflow-hidden"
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
                Zápasová Aréna · SuperCard
              </h2>
              <p className="text-[10px] t-text-muted mt-0.5 truncate">
                100 % gólů z klíčových momentů · 1 i 2-karetní komba
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setAudioMenuOpen((v) => !v)}
              className={`w-8 h-8 rounded-lg t-btn-ghost flex items-center justify-center ${
                audioPrefs.masterEnabled ? 't-accent-text' : 't-text-muted opacity-70'
              }`}
              aria-label="Nastavení zvuku zápasu"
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

        {/* ===================================================================
            STAGE 1: LOBBY (Length Mode + Opponent + Difficulty)
           =================================================================== */}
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

            {/* Match Length Selector */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold t-text-sec block">
                Délka zápasu & počet klíčových momentů
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(['QUICK', 'STANDARD', 'FULL'] as MatchLengthMode[]).map((m) => {
                  const p = MATCH_LENGTH_PRESETS[m];
                  const active = lengthMode === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setLengthMode(m);
                      }}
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
                        {p.durationLabel} · {p.boostTokensPerPeriod}⚡
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Opponent Selector */}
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
                    {c.code} · {c.fullName} ({c.division})
                  </option>
                ))}
              </select>
            </div>

            {/* Difficulty Toggle */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setDifficulty('MATCHED');
                }}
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
                onClick={() => {
                  setDifficulty('FULL_PIL');
                }}
                className={`p-2 rounded-xl border text-left transition ${
                  difficulty === 'FULL_PIL'
                    ? 'border-[var(--accent)] bg-[var(--accent)]/12'
                    : 'border-[var(--border-color)] t-panel-inset'
                }`}
              >
                <p className="text-[11px] font-bold t-text">Plná síla PIL (+45)</p>
                <p className="text-[9.5px] t-text-muted mt-0.5">Skutečná soupiska bez úprav</p>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={startInteractiveMatch}
                className="t-btn-primary py-2.5 px-3 text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5" /> Živý 2D zápas
              </button>
              <button
                type="button"
                onClick={startInstantSimulation}
                className="t-btn-ghost py-2.5 px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <FastForward className="w-3.5 h-3.5" /> Rychlá simulace
              </button>
            </div>
          </div>
        ) : (
          /* ===================================================================
             LIVE MATCH / CLASH / PLAYBACK / POST-MATCH
             =================================================================== */
          <div className="flex-1 flex flex-col min-h-0">
            {/* Scoreboard + Strength Pill + Momentum Bar */}
            <div className="px-3.5 py-2 bg-[var(--surface-2)] border-b border-[var(--border-color)] shrink-0 space-y-1.5">
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <ClubCrest
                    crest={userSetup.crest}
                    primaryColor={userSetup.primaryColor}
                    secondaryColor={userSetup.secondaryColor}
                    size={28}
                  />
                  <div className="min-w-0">
                    <p className="font-heading text-xs font-bold t-text truncate">
                      {userSetup.shortCode}
                    </p>
                    <p className="font-mono-num text-[9px] t-text-muted">
                      G: {liveCtrl?.homeTeam.goalie.template.lastName ?? userSetup.starterGoalie.template.lastName}
                      {liveCtrl?.homeTeam.isGoaliePulled ? ' (VEN)' : ''}
                    </p>
                  </div>
                </div>

                <div className="text-center px-1">
                  <div className="font-mono-num text-2xl font-extrabold t-text leading-none">
                    {liveHomeScore} : {liveAwayScore}
                  </div>
                  <div className="mt-0.5 flex items-center justify-center gap-1">
                    <span className="font-mono-num text-[9.5px] t-accent-text font-bold">
                      {periodHeadline}
                    </span>
                    {stage !== 'FINISHED' && liveCounts && (
                      <span
                        className={`rounded px-1 py-[1px] font-mono-num text-[8.5px] font-extrabold ${
                          liveCounts.homeHasPP
                            ? 'bg-emerald-500/25 text-emerald-300'
                            : liveCounts.awayHasPP
                            ? 'bg-rose-500/25 text-rose-300'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {liveCounts.strengthForHome}
                        {liveCounts.shortestPenaltySec > 0
                          ? ` ${formatClock(liveCounts.shortestPenaltySec).slice(1)}`
                          : ''}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-1.5 min-w-0 text-right">
                  <div className="min-w-0">
                    <p className="font-heading text-xs font-bold t-text truncate">
                      {opponentPreview.shortCode}
                    </p>
                    <p className="font-mono-num text-[9px] t-text-muted">
                      G: {liveCtrl?.awayTeam.goalie.template.lastName ?? opponentPreview.starterGoalie.template.lastName}
                    </p>
                  </div>
                  <ClubCrest
                    crest={opponentPreview.crest}
                    primaryColor={opponentPreview.primaryColor}
                    secondaryColor={opponentPreview.secondaryColor}
                    size={28}
                  />
                </div>
              </div>

              {/* Momentum Tug-of-War Bar (Tlakoměr) */}
              {stage !== 'FINISHED' && (
                <div className="flex items-center gap-1.5">
                  <Flame className="w-3 h-3 text-amber-400 shrink-0" />
                  <div className="flex-1 h-1.5 rounded-full bg-rose-500/40 overflow-hidden flex">
                    <div
                      className="h-full transition-all duration-300"
                      style={{
                        width: `${momentumHomePct}%`,
                        background: 'linear-gradient(90deg, #0ea5e9, #10b981)',
                      }}
                    />
                  </div>
                  <span className="font-mono-num text-[8.5px] font-bold t-text-muted w-9 text-right">
                    {momentumVal >= 0 ? `+${momentumVal}` : momentumVal}
                  </span>
                </div>
              )}

              {/* Boost Token & Speed Controls */}
              {stage !== 'FINISHED' ? (
                <div className="flex items-center justify-between gap-1.5 pt-0.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono-num text-[9.5px] font-bold border ${
                      boostTokensLeft > 0
                        ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                        : 'bg-[var(--surface-3)] border-[var(--border-color)] t-text-muted'
                    }`}
                  >
                    <Zap className="w-2.5 h-2.5" />
                    Boost: {boostTokensLeft}/{period === 4 ? 1 : MATCH_LENGTH_PRESETS[lengthMode].boostTokensPerPeriod}
                  </span>

                  <div className="flex items-center gap-1">
                    {stage === 'CLOCK_RUNNING' && (
                      <button
                        type="button"
                        onClick={() => {
                          setBenchExpanded((v) => !v);
                        }}
                        className="t-btn-ghost px-2 py-0.5 text-[9.5px] font-bold inline-flex items-center gap-1"
                      >
                        <SlidersHorizontal className="w-2.5 h-2.5" />
                        Taktika
                        {benchExpanded ? (
                          <ChevronUp className="w-2.5 h-2.5" />
                        ) : (
                          <ChevronDown className="w-2.5 h-2.5" />
                        )}
                      </button>
                    )}
                    {stage === 'CLOCK_RUNNING' && (
                      <button
                        type="button"
                        onClick={() => {
                          setClockSpeed((s) => (s === 1 ? 2 : 1));
                        }}
                        className="t-btn-ghost px-2 py-0.5 text-[9.5px] font-mono-num font-bold"
                      >
                        {clockSpeed}×
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleSkipRemainingMatch}
                      className="t-btn-ghost px-2 py-0.5 text-[9.5px] font-semibold inline-flex items-center gap-0.5"
                    >
                      <FastForward className="w-2.5 h-2.5" /> Konec
                    </button>
                  </div>
                </div>
              ) : finalResult ? (
                <div className="flex items-center justify-between text-[10px] pt-0.5">
                  <span className="font-mono-num t-text-muted">
                    Třetiny: {finalResult.homeStats.periodGoals[0]}:{finalResult.awayStats.periodGoals[0]},{' '}
                    {finalResult.homeStats.periodGoals[1]}:{finalResult.awayStats.periodGoals[1]},{' '}
                    {finalResult.homeStats.periodGoals[2]}:{finalResult.awayStats.periodGoals[2]}
                    {finalResult.wentToOvertime
                      ? ` (${finalResult.wentToShootout ? 'SN' : 'PP'})`
                      : ''}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full t-badge-success px-2 py-0.5 font-mono-num font-bold">
                    <Coins className="w-3 h-3" />+{coinRewardEarned}
                  </span>
                </div>
              ) : null}

              {/* Collapsible Live Tactical Bench Drawer (NO Coach's Challenge!) */}
              {stage === 'CLOCK_RUNNING' && benchExpanded && liveCtrl && (
                <div className="mt-1.5 pt-2 border-t border-[var(--border-color)] space-y-2 animate-subtle-pop">
                  <div className="space-y-1.5 text-[9.5px]">
                    <div className="grid grid-cols-[62px_1fr] items-center gap-1.5">
                      <span className="t-text-muted font-semibold">Riziko</span>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            ['CAUTIOUS', 'Jistota'],
                            ['BALANCED', 'Střed'],
                            ['HIGH_PRESSURE', 'Tlak'],
                          ] as Array<[TacticalRiskMode, string]>
                        ).map(([val, lbl]) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => handleSetTactic({ risk: val })}
                            className={`py-1 rounded-md font-bold border transition ${
                              liveCtrl.tactics.risk === val
                                ? 'border-[var(--accent)] bg-[var(--accent)]/20 t-text'
                                : 'border-[var(--border-color)] t-text-muted'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-[62px_1fr] items-center gap-1.5">
                      <span className="t-text-muted font-semibold">Střelba</span>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            ['SHOOT_OFTEN', 'Pálit'],
                            ['MIXED', 'Mix'],
                            ['PATIENT_COMBO', 'Kombo'],
                          ] as Array<[TacticalShootingMode, string]>
                        ).map(([val, lbl]) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => handleSetTactic({ shooting: val })}
                            className={`py-1 rounded-md font-bold border transition ${
                              liveCtrl.tactics.shooting === val
                                ? 'border-[var(--accent)] bg-[var(--accent)]/20 t-text'
                                : 'border-[var(--border-color)] t-text-muted'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-[62px_1fr] items-center gap-1.5">
                      <span className="t-text-muted font-semibold">Důraz</span>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            ['DISCIPLINED', 'Čistě'],
                            ['NORMAL', 'Normál'],
                            ['HEAVY_HITS', 'Tvrdě'],
                          ] as Array<[TacticalPhysicalMode, string]>
                        ).map(([val, lbl]) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => handleSetTactic({ physical: val })}
                            className={`py-1 rounded-md font-bold border transition ${
                              liveCtrl.tactics.physical === val
                                ? 'border-[var(--accent)] bg-[var(--accent)]/20 t-text'
                                : 'border-[var(--border-color)] t-text-muted'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Coach Actions: Timeout / Pull Goalie / Swap Goalie */}
                  <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                    <button
                      type="button"
                      disabled={!liveCtrl.homeTimeoutLeft}
                      onClick={handleUseTimeout}
                      className={`py-1.5 rounded-lg text-[9.5px] font-bold border inline-flex items-center justify-center gap-1 ${
                        liveCtrl.homeTimeoutLeft
                          ? 'border-amber-400/50 bg-amber-500/15 text-amber-300'
                          : 'border-[var(--border-color)] t-text-muted opacity-50'
                      }`}
                    >
                      <Timer className="w-3 h-3" /> Timeout {liveCtrl.homeTimeoutLeft ? '1/1' : '0/1'}
                    </button>
                    <button
                      type="button"
                      disabled={period < 3 && !liveCtrl.homeTeam.isGoaliePulled}
                      onClick={handleTogglePullGoalie}
                      className={`py-1.5 rounded-lg text-[9.5px] font-bold border inline-flex items-center justify-center gap-1 ${
                        liveCtrl.homeTeam.isGoaliePulled
                          ? 'border-rose-400/60 bg-rose-500/20 text-rose-200'
                          : period >= 3
                          ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                          : 'border-[var(--border-color)] t-text-muted opacity-50'
                      }`}
                    >
                      {liveCtrl.homeTeam.isGoaliePulled ? 'Vrátit G' : 'Odvolat G'}
                    </button>
                    <button
                      type="button"
                      onClick={handleSwapGoalie}
                      className="py-1.5 rounded-lg text-[9.5px] font-bold border border-[var(--border-strong)] bg-[var(--surface-3)] t-text inline-flex items-center justify-center gap-1"
                    >
                      <Users className="w-3 h-3" /> Střídat G
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* ===============================================================
                STAGE 2A: KEY MOMENT — 1-CARD OR 2-CARD COMBO SELECTION
               =============================================================== */}
            {stage === 'MOMENT_SELECT' &&
              activeMoment &&
              momentMeta &&
              liveCtrl &&
              selectedSlot1 && (
                <div className="flex-1 overflow-y-auto p-3 space-y-2.5 min-h-0">
                  <div className="rounded-xl border border-amber-400/45 bg-slate-900/90 px-3 py-2 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[9.5px]">
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-mono-num font-extrabold ${
                          momentMeta.context === 'USER_ATTACK'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-sky-500/20 text-sky-300'
                        }`}
                      >
                        {isDualMoment
                          ? '🔗 KOMBO 2 KARET'
                          : momentMeta.context === 'USER_ATTACK'
                          ? 'ÚTOČNÁ ŠANCE'
                          : 'OBRANNÁ HROZBA'}{' '}
                        · {activeMoment.strengthBadge}
                      </span>
                      <span className="font-mono-num text-slate-400">
                        {periodMomentsTotal[period] - (momentTimes[period]?.length ?? 0)}/{periodMomentsTotal[period]}
                      </span>
                    </div>
                    <p className="font-heading text-xs font-extrabold text-white">
                      {momentMeta.title}
                    </p>
                    <p className="text-[10px] text-slate-300 leading-snug">
                      {momentMeta.subtitle}
                    </p>
                  </div>

                  {/* 2D Rink Tactical Preview */}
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
                    activeUserSlot={selectedSlot1}
                    secondaryUserSlot={selectedSlot2 ?? undefined}
                    activeOpponentSlot={
                      dualPreview?.leg1.opponentSlot ?? singlePreview?.opponentSlot ?? liveCtrl.awayTeam.goalie
                    }
                    isPowerPlay={activeMoment.isPowerPlay}
                    strengthLabel={`${activeMoment.strengthBadge} · ${activeMoment.userLineNumber}.L`}
                    defGoaliePulled={
                      momentMeta.context === 'USER_ATTACK'
                        ? liveCtrl.awayTeam.isGoaliePulled
                        : liveCtrl.homeTeam.isGoaliePulled
                    }
                    faceoffSide={activeMoment.faceoffSide}
                  />

                  {/* Dual-Card Slot Toggle Bar */}
                  {isDualMoment && selectedSlot2 && dualPreview && (
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLeg(1);
                          }}
                          className={`p-2 rounded-xl border text-left transition ${
                            editingLeg === 1
                              ? 'border-amber-400 bg-amber-500/15'
                              : 'border-[var(--border-color)] t-panel-inset'
                          }`}
                        >
                          <span className="block font-mono-num text-[9px] text-amber-300 font-bold">
                            {momentMeta.slot1Label ?? '1. karta'} ({momentMeta.userStatCodes.join('+')})
                          </span>
                          <span className="block font-heading text-xs font-bold t-text truncate">
                            #{selectedSlot1.template.number} {selectedSlot1.template.lastName}
                          </span>
                          <span className="font-mono-num text-[9.5px] text-emerald-400 font-bold">
                            {dualPreview.leg1.winProbabilityPct} %
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setEditingLeg(2);
                          }}
                          className={`p-2 rounded-xl border text-left transition ${
                            editingLeg === 2
                              ? 'border-amber-400 bg-amber-500/15'
                              : 'border-[var(--border-color)] t-panel-inset'
                          }`}
                        >
                          <span className="block font-mono-num text-[9px] text-amber-300 font-bold">
                            {momentMeta.slot2Label ?? '2. karta'} ({(momentMeta.slot2StatCodes ?? momentMeta.userStatCodes).join('+')})
                          </span>
                          <span className="block font-heading text-xs font-bold t-text truncate">
                            #{selectedSlot2.template.number} {selectedSlot2.template.lastName}
                          </span>
                          <span className="font-mono-num text-[9.5px] text-emerald-400 font-bold">
                            {dualPreview.leg2.winProbabilityPct} %
                          </span>
                        </button>
                      </div>

                      <div className="flex items-center justify-between rounded-lg bg-amber-500/12 border border-amber-400/35 px-2.5 py-1 text-[10px]">
                        <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                          <Link2 className="w-3 h-3" />
                          {dualPreview.comboSynergyBonus > 0
                            ? `Kombo synergie: ${dualPreview.comboSynergyLabel}`
                            : 'Vyber 2 karty ze stejného klubu/země pro bonus'}
                        </span>
                        <span className="font-mono-num font-extrabold text-emerald-400">
                          Šance {dualPreview.combinedWinProbPct} %
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Selectable Cards Strip */}
                  <div className="flex gap-2 overflow-x-auto pb-1 pt-0.5 px-0.5">
                    {(editingLeg === 2 && isDualMoment ? candidatesLeg2 : candidatesLeg1).map((cand) => {
                      const isPicked1 = cand.template.id === selectedSlot1.template.id;
                      const isPicked2 = isDualMoment && cand.template.id === selectedSlot2?.template.id;
                      const activePick = editingLeg === 2 && isDualMoment ? isPicked2 : isPicked1;

                      return (
                        <button
                          key={cand.template.id}
                          type="button"
                          onClick={() => {
                            if (isDualMoment) {
                              if (editingLeg === 1) {
                                if (cand.template.id === selectedSlot2?.template.id) {
                                  setPreviewSlot2Id(selectedSlot1.template.id);
                                }
                                setPreviewSlot1Id(cand.template.id);
                              } else {
                                if (cand.template.id === selectedSlot1.template.id) {
                                  setPreviewSlot1Id(selectedSlot2?.template.id ?? null);
                                }
                                setPreviewSlot2Id(cand.template.id);
                              }
                            } else {
                              setPreviewSlot1Id(cand.template.id);
                            }
                          }}
                          className={`relative w-[78px] shrink-0 flex flex-col items-center gap-0.5 rounded-xl p-1 border transition ${
                            activePick
                              ? 'border-amber-400 bg-amber-500/18 -translate-y-0.5 shadow-lg'
                              : isPicked1 || isPicked2
                              ? 'border-emerald-400/60 bg-emerald-500/10'
                              : 'border-[var(--border-color)] bg-[var(--surface-2)] opacity-90'
                          }`}
                        >
                          <div className="w-full">
                            <HockeyCard
                              template={cand.template}
                              instance={cand.instance}
                              chemistryBonus={cand.chemistryBonus}
                              size="slot"
                            />
                          </div>
                          <span className="font-mono-num text-[8.5px] font-bold t-text-sec">
                            {isPicked1 && isDualMoment ? '1. ' : isPicked2 ? '2. ' : ''}
                            {cand.assignedSlot}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Single Card Breakdown */}
                  {!isDualMoment && singlePreview && (
                    <div className="t-panel-inset px-2.5 py-1.5 flex items-center justify-between text-[10.5px]">
                      <div className="min-w-0">
                        <p className="font-heading font-bold t-text text-xs truncate">
                          #{selectedSlot1.template.number} {selectedSlot1.template.fullName}
                        </p>
                        <p className="font-mono-num text-[9.5px] t-text-muted">
                          {singlePreview.stat1Code} {singlePreview.stat1Val} · {singlePreview.stat2Code}{' '}
                          {singlePreview.stat2Val}
                          {singlePreview.abilityName ? ` · ★ ${singlePreview.abilityName}` : ''}
                        </p>
                      </div>
                      <span className="font-mono-num text-sm font-extrabold text-amber-400 shrink-0">
                        {singlePreview.winProbabilityPct} %
                      </span>
                    </div>
                  )}

                  {/* Always-Available Card Play Buttons */}
                  <div className="space-y-1.5 pt-0.5">
                    {boostTokensLeft > 0 && (
                      <button
                        type="button"
                        onClick={() => handlePlayMoment(true, false)}
                        className="w-full t-btn-primary py-2.5 px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-lg"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        {isDualMoment
                          ? `Odehrát kombo s Boostem (${boostTokensLeft}⚡)`
                          : `Odehrát s Boostem (${boostTokensLeft}⚡)`}
                      </button>
                    )}

                    <div className="grid grid-cols-[1fr_auto] gap-1.5">
                      <button
                        type="button"
                        onClick={() => handlePlayMoment(false, false)}
                        className={`py-2 px-3 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1.5 ${
                          boostTokensLeft === 0 ? 't-btn-primary' : 't-btn-ghost'
                        }`}
                      >
                        {isDualMoment ? 'Odehrát 2 karty (bez Boostu)' : 'Odehrát kartu (bez Boostu)'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePlayMoment(false, true)}
                        className="t-btn-ghost px-2.5 py-2 rounded-xl text-[10.5px] font-semibold inline-flex items-center gap-1"
                        title="Nechat AI automaticky vybrat nejvhodnější kartu"
                      >
                        <Shield className="w-3.5 h-3.5" /> AI
                      </button>
                    </div>
                  </div>
                </div>
              )}

            {/* ===============================================================
                STAGE 2B: 1v1 OR 2v2 DUAL-CARD CLASH OVERLAY
               =============================================================== */}
            {stage === 'MOMENT_CLASH' && activeMoment && activeResolution && (
              <div className="flex-1 overflow-y-auto p-3 flex flex-col justify-center">
                <MatchCardClashOverlay
                  evaluation={activeResolution.evalResult}
                  secondaryEvaluation={activeResolution.secondaryEvalResult}
                  scenarioTitle={KEY_MOMENT_SCENARIOS[activeMoment.kind].title}
                  usedCardToken={activeResolution.usedCardToken}
                  usedSecondaryToken={activeResolution.usedSecondaryToken}
                  comboSynergyBonus={activeResolution.comboSynergyBonus}
                  comboSynergyLabel={activeResolution.comboSynergyLabel}
                  combinedWinProbPct={
                    activeResolution.secondaryEvalResult
                      ? Math.round(
                          (activeResolution.evalResult.winProbabilityPct +
                            activeResolution.secondaryEvalResult.winProbabilityPct) /
                            2
                        )
                      : activeResolution.evalResult.winProbabilityPct
                  }
                  onClashComplete={() => setStage('MOMENT_PLAYBACK')}
                />
              </div>
            )}

            {/* ===============================================================
                STAGE 2C: 2D ICE PLAYBACK
               =============================================================== */}
            {stage === 'MOMENT_PLAYBACK' && activeMoment && activeResolution && liveCtrl && (
              <div className="flex-1 overflow-y-auto p-3 space-y-2.5 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 py-1.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-heading text-xs font-extrabold t-text truncate">
                        {KEY_MOMENT_SCENARIOS[activeMoment.kind].title}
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
                    secondaryUserSlot={activeResolution.secondaryEvalResult?.slot}
                    activeOpponentSlot={activeResolution.evalResult.opponentSlot}
                    isPowerPlay={activeMoment.isPowerPlay}
                    strengthLabel={`${activeMoment.strengthBadge} · ${activeMoment.userLineNumber}.L`}
                    defGoaliePulled={Boolean(activeResolution.isEmptyNetGoal)}
                    hitPost={Boolean(activeResolution.hitPost)}
                    faceoffSide={activeMoment.faceoffSide}
                    userWonDuel={activeResolution.userWonDuel}
                    goalScoredBy={activeResolution.goalScoredBy}
                    userGoalHornId={profile.goalHornId}
                    onPlaybackComplete={handleFinish2DPlayback}
                  />

                  <div className="t-panel-inset p-2.5 space-y-0.5">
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
                  Pokračovat v zápase <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* ===============================================================
                STAGE 3: INTERMISSION
               =============================================================== */}
            {stage === 'INTERMISSION' && liveCtrl && (
              <div className="flex-1 p-5 flex flex-col items-center justify-center text-center space-y-3">
                <div className="w-11 h-11 rounded-2xl t-accent-pill flex items-center justify-center">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-heading text-base font-extrabold t-text">
                    {period === 4
                      ? 'Nerozhodně — Prodloužení 3 na 3!'
                      : `Konec ${period}. třetiny (${liveHomeScore}:${liveAwayScore})`}
                  </h3>
                  <p className="text-[11px] t-text-muted mt-1 font-mono-num">
                    Střely {liveCtrl.homeStats.shots}:{liveCtrl.awayStats.shots} · Buly{' '}
                    {liveCtrl.homeStats.faceoffsWon}:{liveCtrl.awayStats.faceoffsWon} · Hity{' '}
                    {liveCtrl.homeStats.hits}:{liveCtrl.awayStats.hits} · TM{' '}
                    {liveCtrl.homeStats.penaltyMinutes}:{liveCtrl.awayStats.penaltyMinutes}
                  </p>
                </div>

                <div className="w-full t-panel-inset p-3 text-xs space-y-1">
                  <p className="font-bold text-amber-400">
                    ⚡ Boosty obnoveny (
                    {period === 4 ? 1 : MATCH_LENGTH_PRESETS[lengthMode].boostTokensPerPeriod}
                    /{period === 4 ? 1 : MATCH_LENGTH_PRESETS[lengthMode].boostTokensPerPeriod})
                  </p>
                  <p className="text-[10.5px] t-text-muted">
                    Formace si o přestávce odpočinuly (+22 % energie).
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleStartNextPeriod}
                  className="w-full t-btn-primary py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" />
                  {period === 4 ? 'Zahájit prodloužení 3v3' : `Zahájit ${period + 1}. třetinu`}
                </button>
              </div>
            )}

            {/* ===============================================================
                STAGE 4: INTERACTIVE SHOOTOUT
               =============================================================== */}
            {stage === 'SHOOTOUT' && shootout && liveCtrl && (
              <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
                <div className="t-panel-inset p-3 text-center space-y-2">
                  <p className="font-heading text-xs font-extrabold t-text uppercase">
                    {shootout.round <= 5
                      ? `${shootout.round}. série nájezdů`
                      : `Náhlá smrt · ${shootout.round}. série`}
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { code: userSetup.shortCode, hist: shootout.homeHistory, side: 'HOME' },
                      { code: opponentPreview.shortCode, hist: shootout.awayHistory, side: 'AWAY' },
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
                      shootout.animatingAttempt.isGoal ? shootout.animatingAttempt.side : null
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
                            <div className="w-[114px]">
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
                            <div className="w-[114px]">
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
                STAGE 5: CLOCK RUNNING & FINISHED — CLEAN ON-DEMAND PANELS
               =============================================================== */}
            {(stage === 'CLOCK_RUNNING' || stage === 'FINISHED') && displayResult && (
              <>
                {stage === 'CLOCK_RUNNING' && liveCtrl && (
                  <div className="px-3.5 pt-2 space-y-1.5 shrink-0">
                    <div className="t-panel-inset p-2 space-y-1">
                      <div className="grid grid-cols-3 gap-1 text-[8.5px] font-mono-num font-bold text-center">
                        <span
                          className={`py-0.5 rounded ${
                            currentZone === 'DEF'
                              ? 'bg-rose-500/25 text-rose-300'
                              : 't-text-muted'
                          }`}
                        >
                          OBRANNÉ
                        </span>
                        <span
                          className={`py-0.5 rounded ${
                            currentZone === 'NEU'
                              ? 'bg-sky-500/25 text-sky-300'
                              : 't-text-muted'
                          }`}
                        >
                          STŘEDNÍ
                        </span>
                        <span
                          className={`py-0.5 rounded ${
                            currentZone === 'OFF'
                              ? 'bg-emerald-500/25 text-emerald-300'
                              : 't-text-muted'
                          }`}
                        >
                          ÚTOČNÉ
                        </span>
                      </div>
                      <p className="text-[10.5px] t-text truncate">{liveTicker}</p>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5">
                      {liveCtrl.homeTeam.lines.map((ln) => {
                        const isOnIce = ln.lineNumber === activeLineNum;
                        return (
                          <div
                            key={ln.lineNumber}
                            className={`rounded-lg px-2 py-1 border text-[9px] font-mono-num ${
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
                                    ln.energy > 60
                                      ? '#10B981'
                                      : ln.energy > 38
                                      ? '#F59E0B'
                                      : '#EF4444',
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 3 Clean On-Demand Tabs */}
                <div className="px-3.5 pt-2 shrink-0">
                  <div className="grid grid-cols-3 p-0.5 t-segmented">
                    {(
                      [
                        ['FEED', 'Momenty'],
                        ['STATS', 'Statistiky'],
                        ['STARS', '3 hvězdy'],
                      ] as Array<[PostTab, string]>
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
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

                {/* Tab Body */}
                <div className="flex-1 overflow-y-auto p-3.5 space-y-2 min-h-0">
                  {activeTab === 'FEED' && (
                    <>
                      {/* Subtle User-Controlled Filter Chips */}
                      <div className="flex items-center gap-1 pb-1">
                        {(
                          [
                            ['IMPORTANT', 'Důležité'],
                            ['GOAL', 'Góly'],
                            ['PENALTY', 'Tresty'],
                            ['ALL', `Všechno (${displayResult.events.length})`],
                          ] as Array<[FeedFilter, string]>
                        ).map(([f, label]) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => {
                              setFeedFilter(f);
                            }}
                            className={`px-2 py-0.5 rounded-full text-[9.5px] font-semibold transition ${
                              feedFilter === f ? 't-chip-active' : 't-chip'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>

                      {filteredEvents.length === 0 ? (
                        <p className="text-center text-xs t-text-muted py-6">
                          Zatím žádné vyfiltrované události...
                        </p>
                      ) : (
                        [...filteredEvents].reverse().map((ev) => (
                          <div
                            key={ev.id}
                            className={`rounded-xl border p-2.5 ${renderEventStyle(ev)}`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[9.5px]">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-mono-num font-extrabold px-1.5 py-0.5 rounded bg-black/30 text-white">
                                  {ev.cumTimeStr ?? ev.timeStr}
                                </span>
                                <span className="font-mono-num font-bold t-text-sec">
                                  {ev.teamSide === 'HOME'
                                    ? displayResult.homeTeam.shortCode
                                    : displayResult.awayTeam.shortCode}
                                </span>
                                {ev.strengthBadge && (
                                  <span className="rounded bg-slate-800 text-amber-300 px-1 py-[1px] font-mono-num text-[8.5px] font-bold">
                                    {ev.strengthBadge}
                                  </span>
                                )}
                                {ev.isComboMoment && (
                                  <span className="rounded bg-fuchsia-500/20 text-fuchsia-200 px-1 py-[1px] font-mono-num text-[8.5px] font-bold">
                                    2K
                                  </span>
                                )}
                              </div>
                              {ev.duelBadge && (
                                <span className="font-mono-num text-[8.5px] font-bold text-sky-300 truncate max-w-[140px]">
                                  {ev.duelBadge}
                                </span>
                              )}
                            </div>
                            <p className="font-heading text-xs font-bold t-text mt-1 leading-snug">
                              {ev.headline}
                            </p>
                            <p className="text-[10px] t-text-muted mt-0.5 leading-snug">
                              {ev.detail}
                            </p>
                            {ev.plusPlayers && ev.minusPlayers && (
                              <div className="mt-1.5 pt-1 border-t border-white/10 flex flex-col gap-0.5 text-[9px] font-mono-num">
                                <span className="text-emerald-300 truncate">
                                  + {ev.plusPlayers.join(', ')}
                                </span>
                                <span className="text-rose-300 truncate">
                                  − {ev.minusPlayers.join(', ')}
                                </span>
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </>
                  )}

                  {activeTab === 'STATS' && (
                    <div className="space-y-2">
                      {/* Period Toggle */}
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
                            onClick={() => {
                              setStatsPeriod(p);
                            }}
                            className={`flex-1 py-1 rounded-md text-[9.5px] font-bold ${
                              statsPeriod === p ? 't-chip-active' : 't-chip'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>

                      {(statsPeriod === 'TOTAL'
                        ? [
                            { label: 'Střely na bránu', h: displayResult.homeStats.shots, a: displayResult.awayStats.shots },
                            { label: 'Střely mimo / Tyčky', h: `${displayResult.homeStats.shotsWide} (${displayResult.homeStats.postsHit})`, a: `${displayResult.awayStats.shotsWide} (${displayResult.awayStats.postsHit})`, hv: displayResult.homeStats.shotsWide, av: displayResult.awayStats.shotsWide },
                            {
                              label: 'Vhazování (Buly %)',
                              h: `${displayResult.homeStats.faceoffsWon} (${Math.round((displayResult.homeStats.faceoffsWon / Math.max(1, displayResult.homeStats.faceoffsTotal)) * 100)}%)`,
                              a: `${displayResult.awayStats.faceoffsWon} (${Math.round((displayResult.awayStats.faceoffsWon / Math.max(1, displayResult.awayStats.faceoffsTotal)) * 100)}%)`,
                              hv: displayResult.homeStats.faceoffsWon,
                              av: displayResult.awayStats.faceoffsWon,
                            },
                            { label: 'Hity', h: displayResult.homeStats.hits, a: displayResult.awayStats.hits },
                            { label: 'Zblokované střely', h: displayResult.homeStats.blockedShots, a: displayResult.awayStats.blockedShots },
                            {
                              label: 'Přesilovky',
                              h: `${displayResult.homeStats.powerPlayGoals}/${displayResult.homeStats.powerPlays}`,
                              a: `${displayResult.awayStats.powerPlayGoals}/${displayResult.awayStats.powerPlays}`,
                              hv: displayResult.homeStats.powerPlayGoals,
                              av: displayResult.awayStats.powerPlayGoals,
                            },
                            { label: 'Trestné minuty (TM)', h: displayResult.homeStats.penaltyMinutes, a: displayResult.awayStats.penaltyMinutes },
                          ]
                        : [
                            { label: 'Branky', h: displayResult.homeStats.periodGoals[statsPeriod], a: displayResult.awayStats.periodGoals[statsPeriod] },
                            { label: 'Střely na bránu', h: displayResult.homeStats.periodShots[statsPeriod], a: displayResult.awayStats.periodShots[statsPeriod] },
                            { label: 'Vyhraná buly', h: displayResult.homeStats.periodFaceoffsWon[statsPeriod], a: displayResult.awayStats.periodFaceoffsWon[statsPeriod] },
                            { label: 'Hity', h: displayResult.homeStats.periodHits[statsPeriod], a: displayResult.awayStats.periodHits[statsPeriod] },
                            { label: 'Bloky', h: displayResult.homeStats.periodBlocks[statsPeriod], a: displayResult.awayStats.periodBlocks[statsPeriod] },
                            { label: 'Trestné minuty', h: displayResult.homeStats.periodPIM[statsPeriod], a: displayResult.awayStats.periodPIM[statsPeriod] },
                          ]
                      ).map((row) => {
                        const hv = typeof row.h === 'number' ? row.h : (row as { hv?: number }).hv ?? 0;
                        const av = typeof row.a === 'number' ? row.a : (row as { av?: number }).av ?? 0;
                        const sum = hv + av || 1;
                        return (
                          <div key={row.label} className="t-panel-inset p-2 space-y-1">
                            <div className="flex items-center justify-between text-[10.5px]">
                              <span className="font-mono-num font-bold t-text">{row.h}</span>
                              <span className="text-[10px] t-text-muted">{row.label}</span>
                              <span className="font-mono-num font-bold t-text">{row.a}</span>
                            </div>
                            <div className="h-1.5 rounded-full bg-[var(--surface-3)] overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${hv === 0 && av === 0 ? 50 : Math.round((hv / sum) * 100)}%`,
                                  backgroundColor: 'var(--accent)',
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}

                      {/* Expandable Player Boxscore */}
                      <button
                        type="button"
                        onClick={() => {
                          setShowPlayerBoxscore((v) => !v);
                        }}
                        className="w-full t-btn-ghost py-2 text-[11px] font-bold inline-flex items-center justify-center gap-1"
                      >
                        {showPlayerBoxscore ? 'Skrýt statistiky hráčů' : 'Zobrazit statistiky hráčů v zápase'}
                        {showPlayerBoxscore ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>

                      {showPlayerBoxscore && (
                        <div className="t-panel-inset overflow-x-auto">
                          <table className="w-full text-[9.5px] font-mono-num border-collapse">
                            <thead>
                              <tr className="border-b border-[var(--border-color)] text-left t-text-muted">
                                <th className="py-1.5 pl-2 pr-1">Hráč</th>
                                <th className="text-center px-1">G</th>
                                <th className="text-center px-1">A</th>
                                <th className="text-center px-1">+/-</th>
                                <th className="text-center px-1">S</th>
                                <th className="text-center px-1">H</th>
                                <th className="text-center px-1">B</th>
                                <th className="text-center px-1">TM</th>
                                <th className="text-right pr-2 pl-1">TOI</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                              {Object.values(displayResult.playerStats)
                                .filter((p) => p.teamSide === 'HOME' && p.position !== 'G' && (p.toiSec > 0 || p.shots > 0))
                                .sort((a, b) => b.goals + b.assists - (a.goals + a.assists) || b.shots - a.shots)
                                .map((p) => (
                                  <tr key={p.playerId}>
                                    <td className="py-1 pl-2 pr-1 font-sans font-semibold t-text truncate max-w-[100px]">
                                      {p.fullName.split(' ').slice(-1)[0]}
                                    </td>
                                    <td className="text-center px-1 t-text font-bold">{p.goals}</td>
                                    <td className="text-center px-1 t-text-sec">{p.assists}</td>
                                    <td className={`text-center px-1 font-bold ${p.plusMinus > 0 ? 'text-emerald-400' : p.plusMinus < 0 ? 'text-rose-400' : 't-text-muted'}`}>
                                      {p.plusMinus > 0 ? `+${p.plusMinus}` : p.plusMinus}
                                    </td>
                                    <td className="text-center px-1 t-text-sec">{p.shots}</td>
                                    <td className="text-center px-1 t-text-sec">{p.hits}</td>
                                    <td className="text-center px-1 t-text-sec">{p.blocks}</td>
                                    <td className="text-center px-1 t-text-sec">{p.pim}</td>
                                    <td className="text-right pr-2 pl-1 t-text-muted">{formatToi(p.toiSec)}</td>
                                  </tr>
                                ))}
                            </tbody>
                          </table>
                        </div>
                      )}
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
                              <p className="text-[10px] t-text-muted">
                                {star.teamSide === 'HOME'
                                  ? displayResult.homeTeam.name
                                  : displayResult.awayTeam.name}{' '}
                                · {star.slot}
                              </p>
                            </div>
                          </div>
                          <div className="text-right font-mono-num text-[10.5px] shrink-0">
                            {star.position === 'G' ? (
                              <>
                                <p className="font-bold t-accent-text">
                                  {star.saves}/{star.shotsAgainst} zák.
                                </p>
                                <p className="text-[9.5px] t-text-muted">
                                  {star.shotsAgainst > 0
                                    ? `${Math.round((star.saves / star.shotsAgainst) * 100)} %`
                                    : '—'}
                                </p>
                              </>
                            ) : (
                              <>
                                <p className="font-bold t-accent-text">
                                  {star.goals}G + {star.assists}A
                                </p>
                                <p className="text-[9.5px] t-text-muted">
                                  {star.shots} stř · {star.hits} hit · {star.blocks} blk
                                </p>
                              </>
                            )}
                          </div>
                        </div>
                      ))}

                      {stage === 'FINISHED' && (
                        <div className="t-panel-inset p-2.5 text-center text-[10.5px] t-text-sec">
                          Statistiky hráčů, zranění, XP a výsledek byly uloženy do profilu klubu a karet.
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {stage === 'FINISHED' && (
                  <div className="p-3 border-t border-[var(--border-color)] grid grid-cols-2 gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setFinalResult(null);
                        setRewardClaimed(false);
                        setStage('LOBBY');
                      }}
                      className="t-btn-primary py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Další zápas
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                      }}
                      className="t-btn-ghost py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <Trophy className="w-3.5 h-3.5" /> Hotovo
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
