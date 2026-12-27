import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Coins,
  FastForward,
  Flame,
  Link2,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Timer,
  Trophy,
  Unlock,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  MatchLengthMode,
  ROLE_SHORT_CS,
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
  KEY_MOMENT_SCENARIOS,
  KeyMomentResolution,
  LiveMatchController,
  MATCH_LENGTH_PRESETS,
  MatchupTier,
  ScheduledKeyMoment,
  ShootoutTacticalChoice,
  TacticalPlayChoiceId,
  evaluateDualCardMoment,
  evaluateKeyMomentCardOption,
  getActiveSkatersOnIce,
  getEligibleUserSlotsForMoment,
  getOpponentScoutingForMoment,
  getPlayChoicesForMoment,
  pickBestAiPlayForMoment,
} from '../../engine/matchMoments';
import {
  getAbilityTargetSubStats,
  getEffectiveGoalieSubAttributes,
} from '../../engine/attributeEngine';
import { getActiveInstanceIds } from '../../engine/cardMath';
import type { MatchCompletionPayload } from '../../store/useGameStore';
import { ClubCrest } from '../club/ClubCrest';
import { HockeyCard } from '../card/HockeyCard';
import { Match2DRinkCanvas } from './Match2DRinkCanvas';
import { MatchCardClashOverlay } from './MatchCardClashOverlay';
import { GameRulesModal } from '../rules/GameRulesModal';
import { audio, useAudioPreferences } from '../../audio/audioEngine';

interface ExhibitionMatchModalProps {
  profile: UserClubProfile;
  eventRound?: TestCupRound | null;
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
  homeHistory: Array<'GOAL' | 'SAVE' | 'POST'>;
  awayHistory: Array<'GOAL' | 'SAVE' | 'POST'>;
  homeOrder: MatchRosterSlot[];
  awayOrder: MatchRosterSlot[];
  lastSummary: string | null;
  animatingAttempt: {
    shooter: MatchRosterSlot;
    goalie: MatchRosterSlot;
    isGoal: boolean;
    hitPost: boolean;
    side: 'HOME' | 'AWAY';
    summaryText: string;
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
  const [clockSpeed, setClockSpeed] = useState<1 | 1.5 | 2>(1);
  const [isClockPaused, setIsClockPaused] = useState<boolean>(false);
  const [aiAutoLocked, setAiAutoLocked] = useState<boolean>(false);
  const [intermissionSecLeft, setIntermissionSecLeft] = useState<number | null>(null);
  const [activeLineNum, setActiveLineNum] = useState<1 | 2 | 3 | 4>(1);
  const [currentZone, setCurrentZone] = useState<'DEF' | 'NEU' | 'OFF'>('NEU');
  const [liveTicker, setLiveTicker] = useState<string>('Úvodní buly připraveno.');
  const [, setTickVersion] = useState<number>(0);

  const [boostTokensLeft, setBoostTokensLeft] = useState<number>(2);
  const [completedPeriodNum, setCompletedPeriodNum] = useState<1 | 2 | 3>(1);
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
  const [selectedPlayChoice, setSelectedPlayChoice] = useState<TacticalPlayChoiceId>('SKILL');
  const [inspectedSlot, setInspectedSlot] = useState<MatchRosterSlot | null>(null);
  const [inspectorFlipped, setInspectorFlipped] = useState(true);
  const [editingLeg, setEditingLeg] = useState<1 | 2>(1);
  const [activeResolution, setActiveResolution] = useState<KeyMomentResolution | null>(null);
  const [momentOutcomeRevealed, setMomentOutcomeRevealed] = useState<boolean>(false);
  const [preMomentSnapshot, setPreMomentSnapshot] = useState<{
    counts: ReturnType<LiveMatchController['getSkaterCounts']>;
    momentum: number;
  } | null>(null);

  // Shootout State
  const [shootout, setShootout] = useState<ShootoutState | null>(null);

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
      setIsClockPaused(false);
      setIntermissionSecLeft(null);
      setStage('FINISHED');
      if (!rewardClaimed) {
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
        setRewardClaimed(true);
        if (won) audio.playMatchVictory();
        else audio.playMatchDefeat();
      }
    },
    [difficulty, effectiveLengthMode, eventRound, onRecordResult, opponentClub.id, rewardClaimed]
  );

  const startInstantSimulation = () => {
    const sim = simulateHockeyMatch(userSetup, opponentPreview, effectiveLengthMode);
    setRewardClaimed(false);
    setActiveTab('FEED');
    setFeedFilter('IMPORTANT');
    finalizeMatch(sim);
  };

  const startInteractiveMatch = () => {
    audio.playWhistle('faceoff');
    const ctrl = new LiveMatchController(userSetup, opponentPreview, effectiveLengthMode);
    controllerRef.current = ctrl;

    const p1 = ctrl.buildMomentTimestampsForPeriod(1);
    const p2 = ctrl.buildMomentTimestampsForPeriod(2);
    const p3 = ctrl.buildMomentTimestampsForPeriod(3);
    const p4 = ctrl.buildMomentTimestampsForPeriod(4);
    const preset = MATCH_LENGTH_PRESETS[effectiveLengthMode];

    setMomentTimes({ 1: p1, 2: p2, 3: p3, 4: p4 });
    setPeriodMomentsTotal({ 1: p1.length, 2: p2.length, 3: p3.length, 4: p4.length });
    setPeriod(1);
    setClockSec(0);
    setIsClockPaused(false);
    setAiAutoLocked(false);
    setIntermissionSecLeft(null);
    setCompletedPeriodNum(1);
    setActiveLineNum(1);
    setCurrentZone('NEU');
    setLiveTicker(`Utkání zahájeno! ${userSetup.name} vs. ${opponentPreview.name}.`);
    setBoostTokensLeft(preset.boostTokensPerMatch);
    setActiveMoment(null);
    setActiveResolution(null);
    setMomentOutcomeRevealed(false);
    setPreMomentSnapshot(null);
    setShootout(null);
    setFinalResult(null);
    setRewardClaimed(false);
    setActiveTab('FEED');
    setFeedFilter('IMPORTANT');
    setStatsPeriod('TOTAL');
    setBenchExpanded(false);
    setStage('CLOCK_RUNNING');
  };

  const openMomentSelection = useCallback((moment: ScheduledKeyMoment) => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;

    const firstChoice = getPlayChoicesForMoment(moment.kind)[0];
    const meta = KEY_MOMENT_SCENARIOS[moment.kind];
    const cands1 = getEligibleUserSlotsForMoment(ctrl.homeTeam, moment, 1);
    const cands2 = meta.cardCount === 2 ? getEligibleUserSlotsForMoment(ctrl.homeTeam, moment, 2) : [];
    setActiveMoment(moment);
    setActiveLineNum(moment.userLineNumber);
    // Auto-select when there is only one eligible candidate (e.g. goalie-only slot)
    setPreviewSlot1Id(cands1.length === 1 ? cands1[0].template.id : null);
    setPreviewSlot2Id(cands2.length === 1 ? cands2[0].template.id : null);
    setSelectedPlayChoice(firstChoice.id);
    setInspectedSlot(null);
    setEditingLeg(1);
    setActiveResolution(null);
    setMomentOutcomeRevealed(false);
    setPreMomentSnapshot(null);
    setStage('MOMENT_SELECT');
  }, []);

  const runAiMomentPlayback = useCallback(
    (moment: ScheduledKeyMoment) => {
      const ctrl = controllerRef.current;
      if (!ctrl) return;
      const pick = pickBestAiPlayForMoment(ctrl, moment);
      const shouldBoost =
        boostTokensLeft > 0 &&
        moment.period >= 3 &&
        Math.abs(ctrl.homeStats.goals - ctrl.awayStats.goals) <= 1;
      if (shouldBoost) {
        setBoostTokensLeft((prev) => Math.max(0, prev - 1));
      }
      setPreMomentSnapshot({
        counts: ctrl.getSkaterCounts(moment.period === 4),
        momentum: ctrl.momentum,
      });
      setMomentOutcomeRevealed(false);
      const res = ctrl.resolveKeyMoment(
        moment,
        pick.slot1,
        shouldBoost,
        pick.slot2,
        shouldBoost,
        pick.playChoiceId
      );
      setActiveMoment(moment);
      setActiveLineNum(moment.userLineNumber);
      setActiveResolution(res);
      setTickVersion((v) => v + 1);
      setStage('MOMENT_PLAYBACK');
    },
    [boostTokensLeft]
  );

  // Main Clock Loop during CLOCK_RUNNING
  useEffect(() => {
    if (stage !== 'CLOCK_RUNNING' || isClockPaused) return;
    const ctrl = controllerRef.current;
    if (!ctrl) return;

    const maxClock = period === 4 ? 300 : 1200;
    const stepSec = period === 4 ? 25 : 36;
    const intervalMs = clockSpeed === 2 ? 380 : clockSpeed === 1.5 ? 580 : 880;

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
        if (aiAutoLocked) {
          runAiMomentPlayback(dynMoment);
        } else {
          openMomentSelection(dynMoment);
        }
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
          setCompletedPeriodNum(period as 1 | 2);
          setActiveTab('STATS');
          setStatsPeriod((period - 1) as 0 | 1);
          setShowPlayerBoxscore(false);
          setBenchExpanded(false);
          setIntermissionSecLeft(aiAutoLocked ? 8 : null);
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
            setCompletedPeriodNum(3);
            setPeriod(4);
            setClockSec(0);
            setActiveTab('STATS');
            setStatsPeriod(2);
            setShowPlayerBoxscore(false);
            setBenchExpanded(false);
            setIntermissionSecLeft(aiAutoLocked ? 8 : null);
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
              lastSummary: null,
              animatingAttempt: null,
            });
            setStage('SHOOTOUT');
          }
        }
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [
    aiAutoLocked,
    clockSec,
    clockSpeed,
    finalizeMatch,
    isClockPaused,
    momentTimes,
    openMomentSelection,
    period,
    runAiMomentPlayback,
    stage,
  ]);

  const handlePlayMoment = (useBoost: boolean, useAiAuto = false) => {
    const ctrl = controllerRef.current;
    if (!ctrl || !activeMoment) return;

    const meta = KEY_MOMENT_SCENARIOS[activeMoment.kind];
    const cands1 = getEligibleUserSlotsForMoment(ctrl.homeTeam, activeMoment, 1);
    const cands2 = getEligibleUserSlotsForMoment(ctrl.homeTeam, activeMoment, 2);

    let s1: MatchRosterSlot;
    let s2: MatchRosterSlot | undefined;
    let playChoiceToUse: TacticalPlayChoiceId = selectedPlayChoice;

    if (useAiAuto) {
      const pick = pickBestAiPlayForMoment(ctrl, activeMoment);
      s1 = pick.slot1;
      s2 = pick.slot2;
      playChoiceToUse = pick.playChoiceId;
    } else {
      const picked1 =
        cands1.length === 1
          ? cands1[0]
          : cands1.find((s) => s.template.id === previewSlot1Id);
      if (!picked1) return;
      s1 = picked1;
      if (meta.cardCount === 2) {
        const picked2 =
          cands2.length === 1 && cands2[0].template.id !== s1.template.id
            ? cands2[0]
            : cands2.find(
                (s) => s.template.id === previewSlot2Id && s.template.id !== s1.template.id
              );
        if (!picked2) return;
        s2 = picked2;
      }
    }

    const actuallyBoosted = useBoost && boostTokensLeft > 0;
    if (actuallyBoosted) {
      setBoostTokensLeft((prev) => Math.max(0, prev - 1));
    }

    setInspectedSlot(null);
    setPreMomentSnapshot({
      counts: ctrl.getSkaterCounts(activeMoment.period === 4),
      momentum: ctrl.momentum,
    });
    setMomentOutcomeRevealed(false);
    const res = ctrl.resolveKeyMoment(
      activeMoment,
      s1,
      actuallyBoosted,
      s2,
      actuallyBoosted,
      playChoiceToUse
    );
    setActiveResolution(res);
    setTickVersion((v) => v + 1);
    setStage(useAiAuto ? 'MOMENT_PLAYBACK' : 'MOMENT_CLASH');
  };

  const handleFinish2DPlayback = useCallback(() => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    setMomentOutcomeRevealed(false);
    setPreMomentSnapshot(null);
    if (period === 4 && ctrl.homeStats.goals !== ctrl.awayStats.goals) {
      finalizeMatch(ctrl.buildFinalResult());
      return;
    }
    setActiveMoment(null);
    setActiveResolution(null);
    setStage('CLOCK_RUNNING');
  }, [finalizeMatch, period]);

  const handleStartNextPeriod = useCallback(() => {
    audio.playWhistle('faceoff');
    setIntermissionSecLeft(null);
    setIsClockPaused(false);
    setBenchExpanded(false);
    if (period < 3 && clockSec >= 1200) {
      const nextP = (period + 1) as 2 | 3;
      setPeriod(nextP);
      setClockSec(0);
      setLiveTicker(
        `Začíná ${nextP}. třetina! Zbývající boosty: ${boostTokensLeft}/${MATCH_LENGTH_PRESETS[lengthMode].boostTokensPerMatch}.`
      );
      setStage('CLOCK_RUNNING');
    } else if (period === 4) {
      setClockSec(0);
      setStage('CLOCK_RUNNING');
    }
  }, [boostTokensLeft, clockSec, lengthMode, period]);

  // If user locks AI Auto while already choosing cards, immediately let AI resolve and animate
  useEffect(() => {
    if (stage === 'MOMENT_SELECT' && aiAutoLocked && activeMoment) {
      runAiMomentPlayback(activeMoment);
    }
  }, [activeMoment, aiAutoLocked, runAiMomentPlayback, stage]);

  // 8-second Intermission Timer under AI Auto lock (last 3 seconds show visible countdown)
  useEffect(() => {
    if (stage !== 'INTERMISSION' || !aiAutoLocked) {
      setIntermissionSecLeft(null);
      return;
    }
    if (intermissionSecLeft === null) {
      setIntermissionSecLeft(8);
      return;
    }
    if (intermissionSecLeft <= 0) {
      handleStartNextPeriod();
      return;
    }
    const timer = window.setTimeout(() => {
      setIntermissionSecLeft((prev) => (prev === null ? null : prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [aiAutoLocked, handleStartNextPeriod, intermissionSecLeft, stage]);

  const handleSkipRemainingMatch = () => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    let remBoosts = boostTokensLeft;

    for (const p of [1, 2, 3] as const) {
      if (p < period) continue;
      const startSec = p === period ? clockSec + 36 : 36;
      const pending = [...(momentTimes[p] ?? [])];
      let mIdx = 0;

      for (let sec = startSec; sec <= 1200; sec += 36) {
        ctrl.simulateBackgroundTick(p, sec, 36);
        while (mIdx < pending.length && pending[mIdx] <= sec) {
          const m = ctrl.createDynamicMomentAt(p, pending[mIdx]);
          const pick = pickBestAiPlayForMoment(ctrl, m);
          const useB = remBoosts > 0 && p >= 3 && Math.abs(ctrl.homeStats.goals - ctrl.awayStats.goals) <= 1;
          if (useB) remBoosts -= 1;
          ctrl.resolveKeyMoment(m, pick.slot1, useB, pick.slot2, useB, pick.playChoiceId);
          mIdx += 1;
        }
      }
      ctrl.recordPeriodEnd(p);
    }
    setBoostTokensLeft(remBoosts);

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

  const handleRunShootoutAttempt = useCallback(
    (tacticalChoice?: ShootoutTacticalChoice) => {
      const ctrl = controllerRef.current;
      if (!ctrl || !shootout || shootout.animatingAttempt) return;
      const isHomeTurn = shootout.turn === 'HOME';
      const idx = (shootout.round - 1) % shootout.homeOrder.length;
      const shooter = isHomeTurn ? shootout.homeOrder[idx] : shootout.awayOrder[idx];
      const goalie = isHomeTurn ? ctrl.awayTeam.goalie : ctrl.homeTeam.goalie;
      const res = ctrl.evaluateShootoutAttempt(
        shooter,
        goalie,
        isHomeTurn ? 'AWAY' : 'HOME',
        tacticalChoice
      );

      setShootout({
        ...shootout,
        animatingAttempt: {
          shooter,
          goalie,
          isGoal: res.isGoal,
          hitPost: res.hitPost,
          side: isHomeTurn ? 'HOME' : 'AWAY',
          summaryText: res.summaryText,
        },
      });
    },
    [shootout]
  );

  // Auto-run shootout rounds sequentially when AI Auto is locked
  useEffect(() => {
    if (stage !== 'SHOOTOUT' || !aiAutoLocked || !shootout || shootout.animatingAttempt) return;
    const timer = window.setTimeout(() => {
      handleRunShootoutAttempt();
    }, 950);
    return () => window.clearTimeout(timer);
  }, [aiAutoLocked, handleRunShootoutAttempt, shootout, stage]);

  const handleCompleteShootoutAnimation = () => {
    const ctrl = controllerRef.current;
    if (!ctrl || !shootout || !shootout.animatingAttempt) return;
    const { isGoal, hitPost, side, shooter, summaryText } = shootout.animatingAttempt;
    const outcomeTag: 'GOAL' | 'SAVE' | 'POST' = isGoal ? 'GOAL' : hitPost ? 'POST' : 'SAVE';
    const nextHomeHist =
      side === 'HOME' ? [...shootout.homeHistory, outcomeTag] : shootout.homeHistory;
    const nextAwayHist =
      side === 'AWAY' ? [...shootout.awayHistory, outcomeTag] : shootout.awayHistory;

    if (side === 'HOME') {
      setShootout({
        ...shootout,
        turn: 'AWAY',
        homeHistory: nextHomeHist,
        lastSummary: summaryText,
        animatingAttempt: null,
      });
      return;
    }

    const hGoals = nextHomeHist.filter((x) => x === 'GOAL').length;
    const aGoals = nextAwayHist.filter((x) => x === 'GOAL').length;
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
        lastSummary: summaryText,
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
      | { rotation: TacticalRotationMode }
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
      setLiveTicker('Oddechový čas! +28 % energie, +1 nabití karet a zrušení cooldownů.');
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

  // Derived UI Data — hold goal score, strength & momentum until puck actually hits net in 2D playback!
  const liveCtrl = controllerRef.current;
  const displayResult = finalResult ?? (liveCtrl ? liveCtrl.buildFinalResult() : null);
  const liveCounts = liveCtrl ? liveCtrl.getSkaterCounts(period === 4) : null;
  const isPendingReveal =
    (stage === 'MOMENT_CLASH' || stage === 'MOMENT_PLAYBACK') &&
    !momentOutcomeRevealed &&
    activeResolution !== null;
  const pendingHomeGoal =
    isPendingReveal && activeResolution?.goalScoredBy === 'HOME' ? 1 : 0;
  const pendingAwayGoal =
    isPendingReveal && activeResolution?.goalScoredBy === 'AWAY' ? 1 : 0;
  const liveHomeScore = finalResult
    ? finalResult.homeStats.goals
    : Math.max(0, (liveCtrl?.homeStats.goals ?? 0) - pendingHomeGoal);
  const liveAwayScore = finalResult
    ? finalResult.awayStats.goals
    : Math.max(0, (liveCtrl?.awayStats.goals ?? 0) - pendingAwayGoal);
  const displayedCounts =
    isPendingReveal && preMomentSnapshot ? preMomentSnapshot.counts : liveCounts;
  const momentumVal =
    isPendingReveal && preMomentSnapshot
      ? preMomentSnapshot.momentum
      : liveCtrl?.momentum ?? 0;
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
  const playChoices = activeMoment ? getPlayChoicesForMoment(activeMoment.kind) : null;
  const activeChoiceMeta =
    playChoices?.find((c) => c.id === selectedPlayChoice) ?? playChoices?.[0] ?? null;

  const candidatesLeg1 = useMemo(
    () => (activeMoment && liveCtrl ? getEligibleUserSlotsForMoment(liveCtrl.homeTeam, activeMoment, 1) : []),
    [activeMoment, liveCtrl]
  );
  const candidatesLeg2 = useMemo(
    () => (activeMoment && liveCtrl ? getEligibleUserSlotsForMoment(liveCtrl.homeTeam, activeMoment, 2) : []),
    [activeMoment, liveCtrl]
  );

  const availLeg1 = useMemo(
    () => (activeMoment && liveCtrl ? liveCtrl.getMomentCandidateAvailabilities(activeMoment, 1) : {}),
    [activeMoment, liveCtrl]
  );
  const availLeg2 = useMemo(
    () =>
      activeMoment && liveCtrl && isDualMoment
        ? liveCtrl.getMomentCandidateAvailabilities(activeMoment, 2)
        : {},
    [activeMoment, isDualMoment, liveCtrl]
  );

  // Explicitly null until user picks a card, except when only one eligible candidate exists
  const selectedSlot1 = useMemo(() => {
    if (candidatesLeg1.length === 1) return candidatesLeg1[0];
    return previewSlot1Id ? candidatesLeg1.find((s) => s.template.id === previewSlot1Id) ?? null : null;
  }, [candidatesLeg1, previewSlot1Id]);
  const selectedSlot2 = useMemo(() => {
    if (!isDualMoment) return null;
    if (candidatesLeg2.length === 1) {
      return candidatesLeg2[0].template.id !== selectedSlot1?.template.id ? candidatesLeg2[0] : null;
    }
    if (!previewSlot2Id) return null;
    return (
      candidatesLeg2.find(
        (s) => s.template.id === previewSlot2Id && s.template.id !== selectedSlot1?.template.id
      ) ?? null
    );
  }, [candidatesLeg2, isDualMoment, previewSlot2Id, selectedSlot1]);

  const previewRinkFallbackSlot1 = useMemo(() => {
    if (selectedSlot1) return selectedSlot1;
    return candidatesLeg1.find((c) => availLeg1[c.template.id]?.selectable) ?? candidatesLeg1[0] ?? null;
  }, [availLeg1, candidatesLeg1, selectedSlot1]);

  const scoutingReport = useMemo(() => {
    if (!activeMoment || !liveCtrl) return null;
    return getOpponentScoutingForMoment(
      liveCtrl.awayTeam,
      activeMoment,
      isDualMoment ? editingLeg : 1,
      liveCtrl.playerStamina
    );
  }, [activeMoment, editingLeg, isDualMoment, liveCtrl]);

  const momentUserOnIce = useMemo(() => {
    if (!activeMoment || !liveCtrl) return undefined;
    return getActiveSkatersOnIce(liveCtrl.homeTeam, activeMoment.userLineNumber, {
      period: activeMoment.period,
      isPowerPlay: activeMoment.isPowerPlay,
      isShortHanded: activeMoment.isShortHanded,
      skatersCount: activeMoment.homeSkatersCount,
      isGoaliePulled: liveCtrl.homeTeam.isGoaliePulled,
      unavailableIds: new Set(activeMoment.unavailableHomeIds),
    });
  }, [activeMoment, liveCtrl]);

  const momentAiOnIce = useMemo(() => {
    if (!activeMoment || !liveCtrl) return undefined;
    return getActiveSkatersOnIce(liveCtrl.awayTeam, activeMoment.aiLineNumber, {
      period: activeMoment.period,
      isPowerPlay: activeMoment.isShortHanded,
      isShortHanded: activeMoment.isPowerPlay,
      skatersCount: activeMoment.awaySkatersCount,
      isGoaliePulled: liveCtrl.awayTeam.isGoaliePulled,
      unavailableIds: new Set(activeMoment.unavailableAwayIds),
    });
  }, [activeMoment, liveCtrl]);

  const tacticsRisk = liveCtrl?.tactics.risk ?? 'BALANCED';
  const tacticsShooting = liveCtrl?.tactics.shooting ?? 'MIXED';
  const tacticsPhysical = liveCtrl?.tactics.physical ?? 'NORMAL';
  const tacticsRotation = liveCtrl?.tactics.rotation ?? 'BALANCED_LINES';

  // Fixed bug: ALWAYS evaluate base preview with useBoost=false so bonuses aren't inflated before Boost click!
  const dualPreview = useMemo(() => {
    if (!activeMoment || !liveCtrl || !selectedSlot1 || !selectedSlot2) return null;
    return evaluateDualCardMoment(
      selectedSlot1,
      selectedSlot2,
      liveCtrl.homeTeam,
      liveCtrl.awayTeam,
      activeMoment,
      false,
      liveCtrl.momentum,
      liveCtrl.lengthMode,
      liveCtrl.tactics,
      liveCtrl.playerStamina,
      liveCtrl.playerStamina,
      selectedPlayChoice,
      availLeg1[selectedSlot1.template.id]?.overloadPenalty ?? 0,
      availLeg2[selectedSlot2.template.id]?.overloadPenalty ?? 0
    );
  }, [
    activeMoment,
    availLeg1,
    availLeg2,
    liveCtrl,
    selectedPlayChoice,
    selectedSlot1,
    selectedSlot2,
    tacticsPhysical,
    tacticsRisk,
    tacticsRotation,
    tacticsShooting,
  ]);

  const singlePreview = useMemo(() => {
    if (!activeMoment || !liveCtrl || !selectedSlot1 || isDualMoment) return null;
    return evaluateKeyMomentCardOption(
      selectedSlot1,
      liveCtrl.homeTeam,
      liveCtrl.awayTeam,
      activeMoment,
      false,
      1,
      0,
      liveCtrl.momentum,
      liveCtrl.lengthMode,
      liveCtrl.tactics,
      liveCtrl.playerStamina,
      liveCtrl.playerStamina,
      selectedPlayChoice,
      availLeg1[selectedSlot1.template.id]?.overloadPenalty ?? 0
    );
  }, [
    activeMoment,
    availLeg1,
    isDualMoment,
    liveCtrl,
    selectedPlayChoice,
    selectedSlot1,
    tacticsPhysical,
    tacticsRisk,
    tacticsRotation,
    tacticsShooting,
  ]);

  const renderMatchupBadge = (tier: MatchupTier) => {
    if (tier === 'ADVANTAGE') {
      return (
        <span className="shrink-0 rounded-full border border-emerald-400/55 bg-emerald-500/20 px-2 py-0.5 font-mono-num text-[9.5px] font-extrabold text-emerald-300">
          Výhoda
        </span>
      );
    }
    if (tier === 'TOUGH') {
      return (
        <span className="shrink-0 rounded-full border border-rose-400/55 bg-rose-500/20 px-2 py-0.5 font-mono-num text-[9.5px] font-extrabold text-rose-300">
          Těžký duel
        </span>
      );
    }
    return (
      <span className="shrink-0 rounded-full border border-amber-400/55 bg-amber-500/20 px-2 py-0.5 font-mono-num text-[9.5px] font-extrabold text-amber-300">
        Vyrovnané
      </span>
    );
  };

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

  const coinRewardEarned = finalResult && eventRound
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
                {eventRound
                  ? `${TEST_CUP_10_CONFIG.name} · Kolo ${eventRound.roundNumber}/10`
                  : 'Exhibiční test · SuperCard'}
              </h2>
              <p className="text-[10px] t-text-muted mt-0.5 truncate">
                {eventRound
                  ? 'Standardní délka · Započítává se do globálního žebříčku'
                  : 'Tréninkový režim · Bez odměny mincí · Historie max. 20'}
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
              aria-label="Pravidla zápasu a herního systému"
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
                            {p.durationLabel} · {p.baseCardCharges} nabití · {p.boostTokensPerMatch}⚡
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
                    {stage !== 'FINISHED' && displayedCounts && (
                      <span
                        className={`rounded px-1 py-[1px] font-mono-num text-[8.5px] font-extrabold ${
                          displayedCounts.homeHasPP
                            ? 'bg-emerald-500/25 text-emerald-300'
                            : displayedCounts.awayHasPP
                            ? 'bg-rose-500/25 text-rose-300'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {displayedCounts.strengthForHome}
                        {displayedCounts.shortestPenaltySec > 0
                          ? ` ${formatClock(displayedCounts.shortestPenaltySec).slice(1)}`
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

              {/* Boost Token, Pause, AI Auto Lock & Tactics Controls */}
              {stage !== 'FINISHED' ? (
                <div className="space-y-1.5 pt-0.5">
                  <div className="flex items-center justify-between gap-1 flex-wrap">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono-num text-[9.5px] font-bold border ${
                        boostTokensLeft > 0
                          ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                          : 'bg-[var(--surface-3)] border-[var(--border-color)] t-text-muted'
                      }`}
                      title="2 boosty na celý zápas (bez obnovy o přestávce)"
                    >
                      <Zap className="w-2.5 h-2.5" />
                      Boost: {boostTokensLeft}/{MATCH_LENGTH_PRESETS[lengthMode].boostTokensPerMatch}
                    </span>

                    <div className="flex items-center gap-1 flex-wrap">
                      {(stage === 'CLOCK_RUNNING' ||
                        stage === 'MOMENT_SELECT' ||
                        stage === 'INTERMISSION') && (
                        <button
                          type="button"
                          onClick={() => setBenchExpanded((v) => !v)}
                          className={`px-2 py-0.5 text-[9.5px] font-bold inline-flex items-center gap-1 rounded-lg border transition ${
                            benchExpanded
                              ? 'border-[var(--accent)] bg-[var(--accent)]/20 t-text'
                              : 't-btn-ghost border-transparent'
                          }`}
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
                          onClick={() => setIsClockPaused((p) => !p)}
                          className={`px-2 py-0.5 text-[9.5px] font-bold inline-flex items-center gap-1 rounded-lg border transition ${
                            isClockPaused
                              ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                              : 't-btn-ghost border-transparent'
                          }`}
                          title="Pozastavit / obnovit běh třetiny"
                        >
                          {isClockPaused ? (
                            <>
                              <Play className="w-2.5 h-2.5" /> Hrát
                            </>
                          ) : (
                            <>
                              <Pause className="w-2.5 h-2.5" /> Pauza
                            </>
                          )}
                        </button>
                      )}

                      {stage === 'CLOCK_RUNNING' && (
                        <button
                          type="button"
                          onClick={() =>
                            setClockSpeed((s) => (s === 1 ? 1.5 : s === 1.5 ? 2 : 1))
                          }
                          className="t-btn-ghost px-2 py-0.5 text-[9.5px] font-mono-num font-bold"
                          title="Rychlost simulace (1× / 1.5× / 2×)"
                        >
                          {clockSpeed}×
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setAiAutoLocked((prev) => {
                            const next = !prev;
                            if (next) {
                              setIsClockPaused(false);
                              if (stage === 'INTERMISSION') setIntermissionSecLeft(8);
                            } else {
                              setIntermissionSecLeft(null);
                            }
                            return next;
                          });
                        }}
                        className={`px-2 py-0.5 text-[9.5px] font-bold inline-flex items-center gap-1 rounded-lg border transition ${
                          aiAutoLocked
                            ? 'border-emerald-400/65 bg-emerald-500/20 text-emerald-200'
                            : 't-btn-ghost border-transparent'
                        }`}
                        title={
                          aiAutoLocked
                            ? 'Odemknout AI a vrátit se do manuálního řízení'
                            : 'Zamknout AI postupnou simulaci celého zápasu'
                        }
                      >
                        {aiAutoLocked ? (
                          <>
                            <Lock className="w-2.5 h-2.5" /> AI Auto
                          </>
                        ) : (
                          <>
                            <Bot className="w-2.5 h-2.5" /> AI Auto
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleSkipRemainingMatch}
                        className="t-btn-ghost px-2 py-0.5 text-[9.5px] font-semibold inline-flex items-center gap-0.5"
                      >
                        <FastForward className="w-2.5 h-2.5" /> Konec
                      </button>
                    </div>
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
                  {coinRewardEarned > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full t-badge-success px-2 py-0.5 font-mono-num font-bold">
                      <Coins className="w-3 h-3" />+{coinRewardEarned}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/5 border border-white/10 px-2 py-0.5 text-[9.5px] font-semibold t-text-muted">
                      Exhibice · 0 mincí
                    </span>
                  )}
                </div>
              ) : null}

              {/* Collapsible Live Tactical Bench Drawer (CLOCK_RUNNING / paused / MOMENT_SELECT / INTERMISSION) */}
              {(stage === 'CLOCK_RUNNING' ||
                stage === 'MOMENT_SELECT' ||
                stage === 'INTERMISSION') &&
                benchExpanded &&
                liveCtrl && (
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

                    <div className="grid grid-cols-[62px_1fr] items-center gap-1.5">
                      <span className="t-text-muted font-semibold">Rotace</span>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            ['STARS_HEAVY', '1.–2.L'],
                            ['BALANCED_LINES', 'Střed'],
                            ['FOUR_LINES_FRESH', '4 lajny'],
                          ] as Array<[TacticalRotationMode, string]>
                        ).map(([val, lbl]) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => handleSetTactic({ rotation: val })}
                            className={`py-1 rounded-md font-bold border transition ${
                              liveCtrl.tactics.rotation === val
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
                      disabled={
                        !liveCtrl.homeTimeoutLeft ||
                        (stage !== 'CLOCK_RUNNING' && stage !== 'MOMENT_SELECT')
                      }
                      onClick={handleUseTimeout}
                      className={`py-1.5 rounded-lg text-[9.5px] font-bold border inline-flex items-center justify-center gap-1 ${
                        liveCtrl.homeTimeoutLeft &&
                        (stage === 'CLOCK_RUNNING' || stage === 'MOMENT_SELECT')
                          ? 'border-amber-400/50 bg-amber-500/15 text-amber-300'
                          : 'border-[var(--border-color)] t-text-muted opacity-50'
                      }`}
                    >
                      <Timer className="w-3 h-3" /> Timeout {liveCtrl.homeTimeoutLeft ? '1/1' : '0/1'}
                    </button>
                    <button
                      type="button"
                      disabled={
                        stage !== 'CLOCK_RUNNING' ||
                        (period < 3 && !liveCtrl.homeTeam.isGoaliePulled)
                      }
                      onClick={handleTogglePullGoalie}
                      className={`py-1.5 rounded-lg text-[9.5px] font-bold border inline-flex items-center justify-center gap-1 ${
                        liveCtrl.homeTeam.isGoaliePulled && stage === 'CLOCK_RUNNING'
                          ? 'border-rose-400/60 bg-rose-500/20 text-rose-200'
                          : stage === 'CLOCK_RUNNING' && period >= 3
                          ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                          : 'border-[var(--border-color)] t-text-muted opacity-50'
                      }`}
                    >
                      {liveCtrl.homeTeam.isGoaliePulled ? 'Vrátit G' : 'Odvolat G'}
                    </button>
                    <button
                      type="button"
                      disabled={stage !== 'CLOCK_RUNNING' && stage !== 'INTERMISSION'}
                      onClick={handleSwapGoalie}
                      className="py-1.5 rounded-lg text-[9.5px] font-bold border border-[var(--border-strong)] bg-[var(--surface-3)] t-text inline-flex items-center justify-center gap-1 disabled:opacity-50"
                    >
                      <Users className="w-3 h-3" /> Střídat G
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* ===============================================================
                STAGE 2A: KEY MOMENT — SCOUTING + 3 TACTICS + CARD HUD
               =============================================================== */}
            {stage === 'MOMENT_SELECT' &&
              activeMoment &&
              momentMeta &&
              liveCtrl &&
              previewRinkFallbackSlot1 && (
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
                    activeUserSlot={previewRinkFallbackSlot1}
                    secondaryUserSlot={selectedSlot2 ?? undefined}
                    activeOpponentSlot={
                      scoutingReport?.opponentSlot ?? liveCtrl.awayTeam.goalie
                    }
                    isPowerPlay={activeMoment.isPowerPlay}
                    strengthLabel={`${activeMoment.strengthBadge} · ${activeMoment.userLineNumber}.L`}
                    defGoaliePulled={
                      momentMeta.context === 'USER_ATTACK'
                        ? liveCtrl.awayTeam.isGoaliePulled
                        : liveCtrl.homeTeam.isGoaliePulled
                    }
                    faceoffSide={activeMoment.faceoffSide}
                    playSide={activeMoment.playSide}
                    attSkaterCount={
                      momentMeta.context === 'USER_ATTACK'
                        ? activeMoment.homeSkatersCount
                        : activeMoment.awaySkatersCount
                    }
                    defSkaterCount={
                      momentMeta.context === 'USER_ATTACK'
                        ? activeMoment.awaySkatersCount
                        : activeMoment.homeSkatersCount
                    }
                    userOnIce={momentUserOnIce}
                    aiOnIce={momentAiOnIce}
                  />

                  {/* Opponent Scouting Banner (no exact win % spoiler!) */}
                  {scoutingReport && (
                    <div className="rounded-xl border border-sky-400/35 bg-sky-950/35 px-2.5 py-2 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <span className="font-heading font-bold text-white truncate">
                          Scouting soupeře: #{scoutingReport.opponentSlot.template.number}{' '}
                          {scoutingReport.opponentSlot.template.lastName}{' '}
                          <span className="font-mono-num text-[9px] text-slate-300">
                            ({ROLE_SHORT_CS[scoutingReport.opponentSlot.template.role]} · STA{' '}
                            {scoutingReport.oppStamina}%)
                          </span>
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap text-[9.5px] font-mono-num">
                        <span className="rounded-md bg-rose-500/20 border border-rose-400/45 px-1.5 py-0.5 text-rose-200 font-bold">
                          Silný: {scoutingReport.strongestStat.code} {scoutingReport.strongestStat.val}
                        </span>
                        <span className="rounded-md bg-emerald-500/20 border border-emerald-400/45 px-1.5 py-0.5 text-emerald-200 font-bold">
                          Slabina: {scoutingReport.weakestStat.code} {scoutingReport.weakestStat.val}
                        </span>
                        <span className="text-[9px] text-sky-200 truncate">
                          Tip: {scoutingReport.weakestStat.exploitChoiceLabel}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* 3 Tactical Execution Choice Selector */}
                  {playChoices && activeChoiceMeta && (
                    <div className="space-y-1">
                      <div className="grid grid-cols-3 gap-1.5">
                        {playChoices.map((ch) => {
                          const active = ch.id === selectedPlayChoice;
                          const codes =
                            isDualMoment && editingLeg === 2 && ch.slot2StatCodes
                              ? ch.slot2StatCodes
                              : ch.userStatCodes;
                          return (
                            <button
                              key={ch.id}
                              type="button"
                              onClick={() => {
                                audio.playConfirm();
                                setSelectedPlayChoice(ch.id);
                              }}
                              className={`p-1.5 rounded-xl border text-left transition ${
                                active
                                  ? 'border-amber-400 bg-amber-500/18 shadow-sm'
                                  : 'border-[var(--border-color)] t-panel-inset hover:border-[var(--border-strong)]'
                              }`}
                            >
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
                              <p className="text-[8px] t-text-muted leading-tight mt-0.5 line-clamp-1">
                                {ch.shortBadge}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[9.5px] t-text-muted px-0.5 leading-snug">
                        {activeChoiceMeta.description}
                      </p>
                    </div>
                  )}

                  {/* Dual-Card Slot Toggle Bar */}
                  {isDualMoment && (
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
                            {momentMeta.slot1Label ?? '1. karta'} (
                            {(activeChoiceMeta?.userStatCodes ?? momentMeta.userStatCodes).join('+')})
                          </span>
                          <span className="block font-heading text-xs font-bold t-text truncate">
                            {selectedSlot1
                              ? `#${selectedSlot1.template.number} ${selectedSlot1.template.lastName}`
                              : 'Vyber 1. kartu ↓'}
                          </span>
                          {dualPreview && (
                            <div className="mt-1 flex items-center justify-between gap-1">
                              <span className="font-mono-num text-[9px] t-text-sec">
                                {dualPreview.leg1.stat1Code} {dualPreview.leg1.stat1Val} ·{' '}
                                {dualPreview.leg1.stat2Code} {dualPreview.leg1.stat2Val}
                              </span>
                              {renderMatchupBadge(dualPreview.leg1.matchupTier)}
                            </div>
                          )}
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
                            {momentMeta.slot2Label ?? '2. karta'} (
                            {(
                              activeChoiceMeta?.slot2StatCodes ??
                              momentMeta.slot2StatCodes ??
                              momentMeta.userStatCodes
                            ).join('+')}
                            )
                          </span>
                          <span className="block font-heading text-xs font-bold t-text truncate">
                            {selectedSlot2
                              ? `#${selectedSlot2.template.number} ${selectedSlot2.template.lastName}`
                              : 'Vyber 2. kartu ↓'}
                          </span>
                          {dualPreview && (
                            <div className="mt-1 flex items-center justify-between gap-1">
                              <span className="font-mono-num text-[9px] t-text-sec">
                                {dualPreview.leg2.stat1Code} {dualPreview.leg2.stat1Val} ·{' '}
                                {dualPreview.leg2.stat2Code} {dualPreview.leg2.stat2Val}
                              </span>
                              {renderMatchupBadge(dualPreview.leg2.matchupTier)}
                            </div>
                          )}
                        </button>
                      </div>

                      <div className="flex items-center justify-between rounded-lg bg-amber-500/12 border border-amber-400/35 px-2.5 py-1 text-[10px]">
                        <span className="inline-flex items-center gap-1 font-bold text-amber-300 truncate">
                          <Link2 className="w-3 h-3 shrink-0" />
                          {dualPreview && dualPreview.comboSynergyBonus > 0
                            ? `Kombo synergie: ${dualPreview.comboSynergyLabel}`
                            : 'Vyber 2 karty ze stejného klubu/země/rolí pro bonus'}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Selectable Cards Strip (104px wide) with Always-Visible Key Attributes, Limits & 3D Inspector */}
                  <div className="flex gap-2 overflow-x-auto pb-1.5 pt-1 px-0.5">
                    {(editingLeg === 2 && isDualMoment ? candidatesLeg2 : candidatesLeg1).map(
                      (cand) => {
                        const legNow: 1 | 2 = editingLeg === 2 && isDualMoment ? 2 : 1;
                        const availMap = legNow === 2 ? availLeg2 : availLeg1;
                        const avail = availMap[cand.template.id] ?? {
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
                          legNow === 2 && activeChoiceMeta?.user2SubKeys
                            ? activeChoiceMeta.user2SubKeys
                            : activeChoiceMeta?.userSubKeys ?? [];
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
                                ? 'border-amber-400 bg-amber-500/18 -translate-y-1 shadow-[0_8px_20px_rgba(251,191,36,0.28)]'
                                : isPicked1 || isPicked2
                                ? 'border-emerald-400/60 bg-emerald-500/10'
                                : !avail.selectable
                                ? 'border-[var(--border-color)] bg-[var(--surface-2)] opacity-60'
                                : 'border-[var(--border-color)] bg-[var(--surface-2)] hover:border-[var(--border-strong)]'
                            }`}
                          >
                            {/* Top micro-header: Slot · Role + Charge pips */}
                            <div className="flex items-center justify-between gap-1 text-[8px] font-mono-num font-bold leading-none px-0.5">
                              <span className="t-text-sec truncate">
                                {isPicked1 && isDualMoment ? '1.' : isPicked2 ? '2.' : ''}
                                {cand.assignedSlot} · {ROLE_SHORT_CS[cand.template.role]}
                              </span>
                              {isGoalieCard ? (
                                <span className="text-sky-300">G</span>
                              ) : (
                                <span className="flex items-center gap-[2px] shrink-0" title={`Zbývá ${avail.chargesLeft}/${avail.maxCharges} nabití`}>
                                  {Array.from({ length: Math.min(5, avail.maxCharges) }).map((_, idx) => (
                                    <span
                                      key={idx}
                                      className={`w-[5px] h-[5px] rounded-full ${
                                        idx < avail.chargesLeft
                                          ? 'bg-amber-400'
                                          : 'bg-slate-600/70'
                                      }`}
                                    />
                                  ))}
                                </span>
                              )}
                            </div>

                            {/* Clickable Card Body */}
                            <button
                              type="button"
                              disabled={!avail.selectable}
                              onClick={() => {
                                if (!avail.selectable) return;
                                audio.playConfirm();
                                if (isDualMoment) {
                                  if (legNow === 1) {
                                    if (cand.template.id === selectedSlot2?.template.id) {
                                      setPreviewSlot2Id(selectedSlot1?.template.id ?? null);
                                    }
                                    setPreviewSlot1Id(cand.template.id);
                                    if (!previewSlot2Id) setEditingLeg(2);
                                  } else {
                                    if (cand.template.id === selectedSlot1?.template.id) {
                                      setPreviewSlot1Id(selectedSlot2?.template.id ?? null);
                                    }
                                    setPreviewSlot2Id(cand.template.id);
                                  }
                                } else {
                                  setPreviewSlot1Id(cand.template.id);
                                }
                              }}
                              className="relative w-full text-left disabled:cursor-not-allowed"
                            >
                              <HockeyCard
                                template={cand.template}
                                instance={cand.instance}
                                chemistryBonus={cand.chemistryBonus}
                                size="slot"
                              />

                              {/* Matching Special Ability Pulse Badge */}
                              {abilityMatches && avail.selectable && (
                                <span
                                  className="absolute top-1 right-1 z-20 w-4 h-4 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center text-[9px] font-black shadow animate-ability-pulse"
                                  title={`Schopnost sedí na tento tah: ${cand.template.ability?.name}`}
                                >
                                  ★
                                </span>
                              )}

                              {/* Emergency Overload Badge */}
                              {avail.status === 'EMERGENCY_OVERLOAD' && (
                                <span className="absolute bottom-1 inset-x-1 z-20 rounded bg-amber-500/95 text-slate-950 px-1 py-[1px] text-center font-mono-num text-[7.5px] font-extrabold leading-tight">
                                  ⚠ Přetížení −6
                                </span>
                              )}

                              {/* Cooldown Lock Overlay */}
                              {avail.status === 'COOLDOWN_LOCKED' && (
                                <div className="absolute inset-0 z-20 rounded-[10px] bg-sky-950/75 backdrop-blur-[1.5px] flex flex-col items-center justify-center text-center p-1">
                                  <span className="text-sm">❄️</span>
                                  <span className="font-mono-num text-[8.5px] font-extrabold text-sky-200 mt-0.5">
                                    Střídá
                                  </span>
                                </div>
                              )}

                              {/* Exhausted Lock Overlay */}
                              {avail.status === 'EXHAUSTED_LOCKED' && (
                                <div className="absolute inset-0 z-20 rounded-[10px] bg-slate-950/80 backdrop-blur-[1.5px] flex flex-col items-center justify-center text-center p-1">
                                  <span className="font-mono-num text-[9px] font-extrabold text-rose-300">
                                    0/{avail.maxCharges}
                                  </span>
                                  <span className="font-mono-num text-[8px] font-bold text-slate-300 mt-0.5">
                                    Vyčerpán
                                  </span>
                                </div>
                              )}
                            </button>

                            {/* Quick Full-Size 3D Card Inspector Button (↻) */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                audio.playCardFlip();
                                setInspectorFlipped(true);
                                setInspectedSlot(cand);
                              }}
                              className="absolute top-[22px] left-[8px] z-30 w-5 h-5 rounded-full bg-slate-950/85 border border-white/30 text-white text-[10px] font-bold flex items-center justify-center hover:bg-slate-800 shadow"
                              title="Otočit a zobrazit všech 24/18 atributů"
                              aria-label="Inspekce karty"
                            >
                              ↻
                            </button>

                            {/* Always-Visible 2 Key Attributes Dock */}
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

                            {/* Stamina bar */}
                            <div className="w-full px-0.5 space-y-0.5">
                              <div className="h-[3px] w-full rounded-full bg-black/40 overflow-hidden">
                                <div
                                  className="h-full rounded-full transition-all"
                                  style={{ width: `${candSta}%`, backgroundColor: staColor }}
                                />
                              </div>
                              <div className="flex items-center justify-between font-mono-num text-[7.5px] font-bold">
                                <span className="t-text-muted">STA</span>
                                <span style={{ color: staColor }}>{candSta}%</span>
                              </div>
                            </div>
                          </div>
                        );
                      }
                    )}
                  </div>

                  {/* Single Card Breakdown (Qualitative Matchup Badge, NO exact % spoiler) */}
                  {!isDualMoment && selectedSlot1 && singlePreview && (
                    <div className="t-panel-inset px-2.5 py-2 flex items-center justify-between gap-2 text-[10.5px]">
                      <div className="min-w-0">
                        <p className="font-heading font-bold t-text text-xs truncate">
                          #{selectedSlot1.template.number} {selectedSlot1.template.fullName}
                        </p>
                        <p className="font-mono-num text-[9.5px] t-text-muted mt-0.5">
                          {singlePreview.stat1Code} {singlePreview.stat1Val} ·{' '}
                          {singlePreview.stat2Code} {singlePreview.stat2Val} · STA{' '}
                          <span
                            className={
                              singlePreview.playerStamina > 65
                                ? 'text-emerald-400 font-bold'
                                : singlePreview.playerStamina > 42
                                ? 'text-amber-400 font-bold'
                                : 'text-rose-400 font-bold'
                            }
                          >
                            {singlePreview.playerStamina}%
                          </span>
                          {singlePreview.fatigueDelta < 0 ? ` (${singlePreview.fatigueDelta})` : ''}
                          {singlePreview.chemistryBoost > 0 ? ` · Chem +${singlePreview.chemistryBoost}` : ''}
                          {singlePreview.tacticalBonus !== 0
                            ? ` · Takt ${singlePreview.tacticalBonus > 0 ? `+${singlePreview.tacticalBonus}` : singlePreview.tacticalBonus}`
                            : ''}
                          {singlePreview.overloadPenalty < 0 ? ` · Přetížení ${singlePreview.overloadPenalty}` : ''}
                          {singlePreview.mismatchPenalty < 0 ? ` · Obehrán ${singlePreview.mismatchPenalty}` : ''}
                          {selectedSlot1.template.position !== 'G'
                            ? ` · ⚡ ${availLeg1[selectedSlot1.template.id]?.chargesLeft ?? 0}→${Math.max(
                                0,
                                (availLeg1[selectedSlot1.template.id]?.chargesLeft ?? 0) - 1
                              )}`
                            : ''}
                        </p>
                      </div>
                      {renderMatchupBadge(singlePreview.matchupTier)}
                    </div>
                  )}

                  {/* Hint when no card selected yet */}
                  {((!isDualMoment && !selectedSlot1) ||
                    (isDualMoment && (!selectedSlot1 || !selectedSlot2))) && (
                    <div className="rounded-xl border border-dashed border-amber-400/45 bg-amber-500/8 px-3 py-2 text-center text-[10.5px] font-semibold text-amber-200">
                      {isDualMoment
                        ? !selectedSlot1
                          ? 'Vyber 1. kartu z pětky výše.'
                          : 'Nyní vyber 2. kartu do komba.'
                        : 'Zvol kartu z pětky výše podle klíčových atributů a scoutingu.'}
                    </div>
                  )}

                  {/* Play Buttons */}
                  <div className="space-y-1.5 pt-0.5">
                    {boostTokensLeft > 0 && (
                      <button
                        type="button"
                        disabled={
                          !selectedSlot1 || (isDualMoment && !selectedSlot2)
                        }
                        onClick={() => handlePlayMoment(true, false)}
                        className="w-full t-btn-primary py-2.5 px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-lg disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        {isDualMoment
                          ? `Odehrát kombo s Boostem (+3 + schopnost · ${boostTokensLeft}⚡)`
                          : `Odehrát s Boostem (+3 + schopnost · ${boostTokensLeft}⚡)`}
                      </button>
                    )}

                    <div className="grid grid-cols-[1fr_auto] gap-1.5">
                      <button
                        type="button"
                        disabled={
                          !selectedSlot1 || (isDualMoment && !selectedSlot2)
                        }
                        onClick={() => handlePlayMoment(false, false)}
                        className={`py-2 px-3 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed ${
                          boostTokensLeft === 0 ? 't-btn-primary' : 't-btn-ghost'
                        }`}
                      >
                        {isDualMoment
                          ? 'Odehrát 2 karty (bez Boostu)'
                          : 'Odehrát kartu (bez Boostu)'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePlayMoment(false, true)}
                        className="t-btn-ghost px-2.5 py-2 rounded-xl text-[10.5px] font-semibold inline-flex items-center gap-1"
                        title="Nechat AI automaticky vybrat kartu i taktiku"
                      >
                        <Shield className="w-3.5 h-3.5" /> AI
                      </button>
                    </div>
                  </div>
                </div>
              )}

            {/* ===============================================================
                STAGE 2B: 1v1 OR 2v2 DUAL-CARD 4-STAGE CLASH OVERLAY
               =============================================================== */}
            {stage === 'MOMENT_CLASH' && activeMoment && activeResolution && (
              <div className="flex-1 overflow-y-auto p-3 flex flex-col justify-center">
                <MatchCardClashOverlay
                  evaluation={activeResolution.evalResult}
                  secondaryEvaluation={activeResolution.secondaryEvalResult}
                  scenarioTitle={KEY_MOMENT_SCENARIOS[activeMoment.kind].title}
                  playChoiceLabel={activeResolution.playChoiceLabel}
                  userWonDuel={activeResolution.userWonDuel}
                  legsWon={activeResolution.legsWon}
                  specialEffectLabel={activeResolution.specialEffectLabel}
                  usedCardToken={activeResolution.usedCardToken}
                  usedSecondaryToken={activeResolution.usedSecondaryToken}
                  comboSynergyBonus={activeResolution.comboSynergyBonus}
                  comboSynergyLabel={activeResolution.comboSynergyLabel}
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
                    playSide={activeMoment.playSide}
                    attSkaterCount={
                      KEY_MOMENT_SCENARIOS[activeMoment.kind].context === 'USER_ATTACK'
                        ? activeMoment.homeSkatersCount
                        : activeMoment.awaySkatersCount
                    }
                    defSkaterCount={
                      KEY_MOMENT_SCENARIOS[activeMoment.kind].context === 'USER_ATTACK'
                        ? activeMoment.awaySkatersCount
                        : activeMoment.homeSkatersCount
                    }
                    userOnIce={momentUserOnIce}
                    aiOnIce={momentAiOnIce}
                    userWonDuel={activeResolution.userWonDuel}
                    goalScoredBy={activeResolution.goalScoredBy}
                    userGoalHornId={profile.goalHornId}
                    onOutcomeTriggered={() => setMomentOutcomeRevealed(true)}
                    onPlaybackComplete={handleFinish2DPlayback}
                  />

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
                          Probíhá akce na ledě: {KEY_MOMENT_SCENARIOS[activeMoment.kind].title}...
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
                  onClick={handleFinish2DPlayback}
                  className="w-full t-btn-ghost py-2 text-xs font-semibold inline-flex items-center justify-center gap-1"
                >
                  Pokračovat v zápase <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* ===============================================================
                STAGE 3: INTERMISSION HEADER MOVED INTO SHARED STATS STUDIO BELOW
               =============================================================== */}

            {/* ===============================================================
                STAGE 4: INTERACTIVE SHOOTOUT
               =============================================================== */}
            {stage === 'SHOOTOUT' && shootout && liveCtrl && (
              <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
                <div className="t-panel-inset p-3 text-center space-y-2">
                  <div className="flex items-center justify-center gap-2">
                    <p className="font-heading text-xs font-extrabold t-text uppercase">
                      {shootout.round <= 5
                        ? `${shootout.round}. série nájezdů`
                        : `Náhlá smrt · ${shootout.round}. série`}
                    </p>
                    {aiAutoLocked && (
                      <span className="rounded-full bg-emerald-500/20 border border-emerald-400/50 px-1.5 py-[1px] font-mono-num text-[8.5px] font-bold text-emerald-300">
                        🔒 AI
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { code: userSetup.shortCode, hist: shootout.homeHistory, side: 'HOME' },
                      { code: opponentPreview.shortCode, hist: shootout.awayHistory, side: 'AWAY' },
                    ].map((row) => (
                      <div key={row.side} className="flex flex-col items-center gap-1">
                        <span className="font-mono-num text-[10px] font-bold t-text-sec">
                          {row.code}
                        </span>
                        <div className="flex items-center gap-1 flex-wrap justify-center">
                          {Array.from({ length: Math.max(5, shootout.round) }).map((_, i) => {
                            const val = row.hist[i];
                            return (
                              <span
                                key={i}
                                title={
                                  val === 'GOAL'
                                    ? 'Gól'
                                    : val === 'POST'
                                    ? 'Tyčka!'
                                    : val === 'SAVE'
                                    ? 'Zákrok'
                                    : undefined
                                }
                                className={`w-4 h-4 rounded-full font-mono-num text-[9px] font-extrabold flex items-center justify-center border ${
                                  val === 'GOAL'
                                    ? 'bg-emerald-500 border-emerald-300 text-slate-950'
                                    : val === 'POST'
                                    ? 'bg-amber-400 border-yellow-200 text-slate-950'
                                    : val === 'SAVE'
                                    ? 'bg-rose-600 border-rose-300 text-white'
                                    : 'bg-[var(--surface-3)] border-[var(--border-color)] t-text-muted'
                                }`}
                              >
                                {val === 'GOAL' ? '✓' : val === 'POST' ? 'T' : val === 'SAVE' ? '✕' : i + 1}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                  {shootout.lastSummary && !shootout.animatingAttempt && (
                    <p className="text-[10.5px] t-text-sec border-t border-[var(--border-color)] pt-1.5 leading-snug">
                      {shootout.lastSummary}
                    </p>
                  )}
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
                    hitPost={shootout.animatingAttempt.hitPost}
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

                    const goalieScouting = isUserShooting
                      ? getEffectiveGoalieSubAttributes(oppCardSlot.template, oppCardSlot.instance, {
                          isClutchMoment: true,
                        })
                      : null;
                    const goalieStats = goalieScouting
                      ? [
                          { code: 'HPK', val: Math.round(goalieScouting.hpk), label: 'proti blafáku' },
                          { code: 'LAP', val: Math.round(goalieScouting.lap), label: 'vršek' },
                          { code: 'BET', val: Math.round(goalieScouting.bet), label: 'spodek' },
                        ].sort((a, b) => a.val - b.val)
                      : null;

                    const shooterActions: Array<{
                      id: ShootoutTacticalChoice;
                      label: string;
                      sub: string;
                    }> = isUserShooting
                      ? [
                          { id: 'DEKE', label: 'Blafák', sub: 'KLI + ÚNI vs. HPK' },
                          { id: 'HIGH_SHOT', label: 'Švih pod víko', sub: 'ZÁP + ÚNI vs. LAP' },
                          { id: 'FIVE_HOLE', label: 'Mezi betony', sub: 'CLU + ZÁP vs. BET' },
                        ]
                      : [
                          { id: 'GOALIE_POKE', label: 'Vypíchnout holí', sub: 'HPK proti blafáku' },
                          { id: 'GOALIE_ANGLE', label: 'Vykrýt úhel', sub: 'ÚHL + LAP proti střele' },
                          { id: 'GOALIE_BUTTERFLY', label: 'Rozklek', sub: 'BET + ZÁK spodek' },
                        ];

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
                            <span className="font-mono-num text-[9.5px] font-bold t-accent-text">
                              #{userCardSlot.template.number} {userCardSlot.template.lastName}
                            </span>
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
                            <span className="font-mono-num text-[9.5px] font-bold text-rose-300">
                              #{oppCardSlot.template.number} {oppCardSlot.template.lastName}
                            </span>
                          </div>
                        </div>

                        {goalieStats && (
                          <div className="rounded-xl border border-sky-400/35 bg-sky-950/35 px-2.5 py-1.5 flex items-center justify-center gap-2 flex-wrap text-[9.5px] font-mono-num">
                            <span className="rounded bg-emerald-500/20 border border-emerald-400/45 px-1.5 py-0.5 text-emerald-200 font-bold">
                              Slabina: {goalieStats[0].code} {goalieStats[0].val} ({goalieStats[0].label})
                            </span>
                            <span className="rounded bg-rose-500/20 border border-rose-400/45 px-1.5 py-0.5 text-rose-200 font-bold">
                              Silný: {goalieStats[2].code} {goalieStats[2].val}
                            </span>
                          </div>
                        )}

                        <div className="grid grid-cols-3 gap-1.5">
                          {shooterActions.map((act) => (
                            <button
                              key={act.id}
                              type="button"
                              onClick={() => handleRunShootoutAttempt(act.id)}
                              className="p-2 rounded-xl border border-[var(--accent)]/50 bg-[var(--accent)]/12 hover:bg-[var(--accent)]/22 transition text-center space-y-0.5"
                            >
                              <p className="font-heading text-[10.5px] font-extrabold t-text leading-tight">
                                {act.label}
                              </p>
                              <p className="font-mono-num text-[8px] t-accent-text leading-tight">
                                {act.sub}
                              </p>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })()
                )}
              </div>
            )}

            {/* ===============================================================
                STAGE 5: CLOCK RUNNING, INTERMISSION & FINISHED — STATS STUDIO
               =============================================================== */}
            {(stage === 'CLOCK_RUNNING' || stage === 'INTERMISSION' || stage === 'FINISHED') &&
              displayResult && (
              <>
                {stage === 'INTERMISSION' && liveCtrl && (
                  <div className="px-3.5 pt-2 shrink-0 space-y-1.5">
                    <div className="rounded-xl border border-[var(--accent)]/45 bg-[var(--accent)]/12 px-3 py-2 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-heading text-xs font-extrabold t-text truncate">
                            {period === 4
                              ? 'Nerozhodně — Prodloužení 3 na 3!'
                              : `Přestávka po ${completedPeriodNum}. třetině (${liveHomeScore}:${liveAwayScore})`}
                          </p>
                          <p className="font-mono-num text-[9.5px] t-text-sec">
                            Třetiny: {liveCtrl.homeStats.periodGoals[0]}:{liveCtrl.awayStats.periodGoals[0]}
                            {completedPeriodNum >= 2
                              ? `, ${liveCtrl.homeStats.periodGoals[1]}:${liveCtrl.awayStats.periodGoals[1]}`
                              : ''}
                            {completedPeriodNum >= 3
                              ? `, ${liveCtrl.homeStats.periodGoals[2]}:${liveCtrl.awayStats.periodGoals[2]}`
                              : ''}{' '}
                            · Odpočinek +22 % · Boosty {boostTokensLeft}/
                            {MATCH_LENGTH_PRESETS[lengthMode].boostTokensPerMatch}
                          </p>
                        </div>
                        <Sparkles className="w-4 h-4 t-accent-text shrink-0" />
                      </div>

                      {aiAutoLocked && intermissionSecLeft !== null && (
                        <div className="pt-1.5 border-t border-[var(--border-color)] flex items-center justify-between gap-2">
                          {intermissionSecLeft <= 3 && intermissionSecLeft >= 1 ? (
                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 text-slate-950 px-2.5 py-1 font-heading text-[11px] font-extrabold animate-subtle-pop">
                              Další část začíná za {intermissionSecLeft} s...
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-300">
                              <Lock className="w-3 h-3" />
                              AI Auto: Přehled třetiny ({intermissionSecLeft} s)
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setAiAutoLocked(false);
                              setIntermissionSecLeft(null);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/25 bg-slate-950/60 px-2 py-1 text-[9.5px] font-bold text-white hover:bg-slate-900 transition shrink-0"
                          >
                            <Unlock className="w-2.5 h-2.5" />
                            {intermissionSecLeft <= 3
                              ? 'Zrušit odpočet'
                              : 'Přerušit (Manuálně)'}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}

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
                      <p className="text-[10.5px] t-text truncate">
                        {isClockPaused ? '⏸ Hra pozastavena — nastav taktiku a pokračuj.' : liveTicker}
                      </p>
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
                                <th className="text-center px-1">STA</th>
                                <th className="text-right pr-2 pl-1">TOI</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                              {Object.values(displayResult.playerStats)
                                .filter((p) => p.teamSide === 'HOME' && p.position !== 'G' && (p.toiSec > 0 || p.shots > 0))
                                .sort((a, b) => b.goals + b.assists - (a.goals + a.assists) || b.shots - a.shots)
                                .map((p) => {
                                  const staPct = Math.round(p.stamina ?? 100);
                                  return (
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
                                    <td className="text-right pr-2 pl-1 t-text-muted">{formatToi(p.toiSec)}</td>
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

                {stage === 'INTERMISSION' && (
                  <div className="p-3 border-t border-[var(--border-color)] shrink-0">
                    <button
                      type="button"
                      onClick={handleStartNextPeriod}
                      className="w-full t-btn-primary py-2.5 text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5" />
                      {period === 4
                        ? 'Zahájit prodloužení 3v3'
                        : `Zahájit ${period + 1}. třetinu`}
                      {aiAutoLocked && intermissionSecLeft !== null && intermissionSecLeft <= 3
                        ? ` (${intermissionSecLeft} s)`
                        : ''}
                    </button>
                  </div>
                )}

                {stage === 'FINISHED' && (
                  <div className={`p-3 border-t border-[var(--border-color)] shrink-0 ${isEventMode ? '' : 'grid grid-cols-2 gap-2'}`}>
                    {!isEventMode && (
                      <button
                        type="button"
                        onClick={() => {
                          setFinalResult(null);
                          setRewardClaimed(false);
                          setStage('LOBBY');
                        }}
                        className="t-btn-primary py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Další test
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                      }}
                      className={`${isEventMode ? 'w-full t-btn-primary font-bold' : 't-btn-ghost font-semibold'} py-2.5 text-xs inline-flex items-center justify-center gap-1.5`}
                    >
                      <Trophy className="w-3.5 h-3.5" /> {isEventMode ? 'Zpět do přehledu' : 'Hotovo'}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
      {inspectedSlot && (
        <div
          className="fixed inset-0 z-[80] flex flex-col items-center justify-center gap-3 bg-slate-950/90 backdrop-blur-md p-4 animate-subtle-pop"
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
            className="t-btn-ghost px-5 py-2 text-xs font-bold"
          >
            Zavřít inspekci
          </button>
        </div>
      )}
      {rulesOpen && (
        <GameRulesModal
          initialSection="MATCH"
          onClose={() => setRulesOpen(false)}
        />
      )}
    </div>
  );
};
