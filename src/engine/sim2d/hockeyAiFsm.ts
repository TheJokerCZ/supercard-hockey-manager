import {
  DEFAULT_MATCH_TACTICS,
  MatchLengthMode,
  MatchTacticsState,
} from '../../types/game';
import {
  getEffectiveGoalieSubAttributes,
  getEffectiveSkaterSubAttributes,
} from '../attributeEngine';
import {
  StrengthBadge,
  formatCumulativeClock,
  formatGoalText,
  formatPenaltyText,
  formatPostHitText,
  formatPreMatchIntro,
  formatShotSaveText,
  formatStoppageText,
  getStrengthBadge,
  rollMatchEnvironment,
} from '../matchCommentary';
import {
  GoalMethod,
  MatchEventItem,
  MatchRosterSlot,
  MatchSimulationResult,
  MatchTeamSetup,
  PlayerMatchStatLine,
  TeamBoxScore,
  createEmptyBoxScore,
  resolveLogisticDuel,
} from '../matchEngine';
import {
  ActivePenalty,
  MATCH_LENGTH_PRESETS,
  ShootoutAttemptResult,
  ShootoutOutcome,
  ShootoutTacticalChoice,
  computeOneOnZeroScores,
} from '../matchMoments';
import {
  ActiveContextualSituation,
  ContextualResolutionOutcome,
  ContextualSituationKind,
  buildContextualSituation,
  pickBestAiContextualOption,
  resolveContextualOption,
} from './contextualDecisions';
import {
  BENCH_DOORS,
  BLUE_LINE_X,
  FACEOFF_SPOTS,
  FaceoffSpotId,
  GOAL_HALF_WIDTH,
  GOAL_LINE_X,
  IceScratchMark,
  IceSprayParticle,
  ImpactRingEffect,
  RINK_HALF_WID,
  SimGoalieEntity,
  SimPuckState,
  SimSkaterEntity,
  SkaterRoleOnIce,
  clamp,
  confineToRoundedRink,
  dist2D,
  evaluatePassCorridor,
  evaluateShotGeometry,
  resolveExteriorGoalCageCollision,
  resolveSkaterSeparations,
  stepGoalieKinematics,
  stepSkaterKinematics,
} from './rinkPhysics';

export type Sim2DPhase =
  | 'FACEOFF_SETUP'
  | 'LIVE_PLAY'
  | 'SITUATION_SLOWMO'
  | 'SITUATION_EXECUTION'
  | 'GOAL_CELEBRATION'
  | 'STOPPAGE_WHISTLE'
  | 'PERIOD_ENDED'
  | 'SHOOTOUT_READY'
  | 'SHOOTOUT_SKATING'
  | 'MATCH_FINISHED';

export type SimAudioCue =
  | { type: 'WHISTLE'; style: 'faceoff' | 'stoppage' }
  | { type: 'SLAP'; power: 'wrist' | 'slap' }
  | { type: 'HIT'; heavy: boolean }
  | { type: 'POST' }
  | { type: 'SAVE' }
  | { type: 'GOAL_HORN'; side: 'HOME' | 'AWAY' }
  | { type: 'BUZZER' };

export interface DelayedPenaltyState {
  offendingSide: 'HOME' | 'AWAY';
  offender: MatchRosterSlot;
  reason: string;
}

interface PendingExecutionState {
  situation: ActiveContextualSituation;
  resolution: ContextualResolutionOutcome;
  execMode: 'DIRECT_SHOT' | 'DEKE_AND_SHOOT' | 'POINT_TIP' | 'PASS' | 'DEF_CONTACT';
  elapsedSec: number;
  durationSec: number;
  shotReleaseSec: number;
  shotReleased: boolean;
  impactFired: boolean;
  shooterEntityId: string;
  tipperEntityId?: string;
  goalSide: 'HOME' | 'AWAY';
  fromX: number;
  fromY: number;
  midX?: number;
  midY?: number;
  targetX: number;
  targetY: number;
}

interface ShootoutLiveRunState {
  side: 'HOME' | 'AWAY';
  shooterSlot: MatchRosterSlot;
  goalieSlot: MatchRosterSlot;
  result: ShootoutAttemptResult;
  elapsedSec: number;
  durationSec: number;
  shotFired: boolean;
  completed: boolean;
}

const REG_CLOCK_PER_PHYS_SEC = 8.0; // 1200s period = ~150s physical skating (~75s at 2x, ~37s at 4x)
const OT_CLOCK_PER_PHYS_SEC = 5.4; // 300s 3v3 OT = ~55s physical skating

function formatClockAsc(sec: number): string {
  const clamped = Math.min(1200, Math.max(0, Math.round(sec)));
  const mm = String(Math.floor(clamped / 60)).padStart(2, '0');
  const ss = String(clamped % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export class Continuous2DMatchEngine {
  public homeTeam: MatchTeamSetup;
  public awayTeam: MatchTeamSetup;
  public homeStats: TeamBoxScore;
  public awayStats: TeamBoxScore;
  public events: MatchEventItem[] = [];
  public playerStats: Record<string, PlayerMatchStatLine> = {};
  public wentToOvertime = false;
  public wentToShootout = false;
  public lengthMode: MatchLengthMode;
  public tactics: MatchTacticsState;
  public momentum = 5; // -100..+100

  public period: 1 | 2 | 3 | 4 = 1;
  public clockSec = 0; // 0..1200 (0..300 in OT)
  public phase: Sim2DPhase = 'FACEOFF_SETUP';
  public phaseTimerSec = 1.05;
  public activeFaceoffSpot: FaceoffSpotId = 'CENTER';

  public homeSkaters: SimSkaterEntity[] = [];
  public awaySkaters: SimSkaterEntity[] = [];
  public homeGoalie: SimGoalieEntity;
  public awayGoalie: SimGoalieEntity;
  public puck: SimPuckState;

  public scratches: IceScratchMark[] = [];
  public particles: IceSprayParticle[] = [];
  public impactRings: ImpactRingEffect[] = [];
  public cameraShake = 0;
  public goalLampSide: 'HOME' | 'AWAY' | null = null;
  public goalLampTimerSec = 0;

  public activeSituation: ActiveContextualSituation | null = null;
  public situationLeadInSec = 0;
  public activeStoppageBanner: { label: string; spotLabel: string } | null = null;
  public faceoffDropAnimSec = 0;
  public lastResolution: ContextualResolutionOutcome | null = null;
  public liveTickerText = 'Týmy se staví k úvodnímu buly ve středovém kruhu.';
  public boostTokensLeft: number;
  public boostTokensMax: number;

  public activePenalties: ActivePenalty[] = [];
  public delayedPenalty: DelayedPenaltyState | null = null;
  public delayedOffsideSide: 'HOME' | 'AWAY' | null = null;
  /** True in OT when a penalty expired during live play -> 4v4 until next whistle! */
  public otCarryoverFourOnFour = false;
  public icingLock = { HOME: false, AWAY: false };
  public homeTimeoutLeft = true;
  public awayTimeoutLeft = true;
  public refereeStrictness: number;
  public playerStamina: Record<string, number> = {};

  public activeHomeLineNum: 1 | 2 | 3 | 4 = 1;
  public activeAwayLineNum: 1 | 2 | 3 | 4 = 1;
  public shootoutLiveRun: ShootoutLiveRunState | null = null;

  private pendingExecution: PendingExecutionState | null = null;
  private audioQueue: SimAudioCue[] = [];
  private shiftElapsedGameSec = { HOME: 0, AWAY: 0 };
  private homeLineRotIdx = 0;
  private awayLineRotIdx = 0;
  private aiDecisionDelaySec = 0;
  private actionDecisionTimerSec = 0.65;
  private interactiveCooldownGameSec = 42;
  private interactiveMomentsThisPeriod = 0;
  private commercialBreaksUsed = [0, 0, 0];
  private rushOffsideSlipId: string | null = null;
  private matchTempoFactor = 1.0;
  private aiStyle = { pressure: 0, shootBias: 0, physicalBias: 0 };
  private tempInjuries: Array<{
    key: string;
    playerId: string;
    side: 'HOME' | 'AWAY';
    slot: MatchRosterSlot;
    returnAtCumSec: number;
  }> = [];
  private matchInjuryCount = 0;
  private eventCounter = 1;
  private penCounter = 1;
  private sitSeed = 1;
  private lastGoalSide: 'HOME' | 'AWAY' | null = null;
  private lastScorerStatKey: string | null = null;
  private homeGwgCandidateKey: string | null = null;
  private awayGwgCandidateKey: string | null = null;
  private nextStoppageSpot: FaceoffSpotId = 'CENTER';

  constructor(
    homeSetup: MatchTeamSetup,
    awaySetup: MatchTeamSetup,
    lengthMode: MatchLengthMode = 'STANDARD'
  ) {
    this.lengthMode = lengthMode;
    const preset = MATCH_LENGTH_PRESETS[lengthMode];
    this.boostTokensMax = preset.boostTokensPerMatch;
    this.boostTokensLeft = preset.boostTokensPerMatch;
    this.tactics = { ...DEFAULT_MATCH_TACTICS, ...(homeSetup.defaultTactics ?? {}) };

    this.homeTeam = {
      ...homeSetup,
      isGoaliePulled: false,
      activeGoalieRole: 'STARTER',
      goalie: homeSetup.starterGoalie,
      lines: homeSetup.lines.map((l) => ({ ...l, energy: 100 })) as MatchTeamSetup['lines'],
    };
    this.awayTeam = {
      ...awaySetup,
      isGoaliePulled: false,
      activeGoalieRole: 'STARTER',
      goalie: awaySetup.starterGoalie,
      lines: awaySetup.lines.map((l) => ({ ...l, energy: 100 })) as MatchTeamSetup['lines'],
    };

    this.homeStats = createEmptyBoxScore();
    this.awayStats = createEmptyBoxScore();

    for (const [side, team] of [
      ['HOME', this.homeTeam],
      ['AWAY', this.awayTeam],
    ] as const) {
      this.ensureStatLine(team.starterGoalie, side);
      this.ensureStatLine(team.backupGoalie, side);
      this.initStamina(side, team.starterGoalie);
      this.initStamina(side, team.backupGoalie);
      for (const l of team.lines) {
        for (const sk of [l.lw, l.c, l.rw, l.ld, l.rd]) {
          this.ensureStatLine(sk, side);
          this.initStamina(side, sk);
        }
      }
      for (const u of [...team.ppUnits, ...team.pkUnits, ...team.otUnits]) {
        for (const sk of u) {
          this.ensureStatLine(sk, side);
          this.initStamina(side, sk);
        }
      }
      this.syncLineEnergies(side);
    }

    this.homeGoalie = this.createGoalieEntity('HOME', this.homeTeam.goalie);
    this.awayGoalie = this.createGoalieEntity('AWAY', this.awayTeam.goalie);
    this.puck = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      carrierId: null,
      flightKind: 'LOOSE',
      passTargetId: null,
      intendedGoalSide: null,
      flightElapsedSec: 0,
      shotOriginX: 0,
      shotOriginY: 0,
      lastTouchSide: 'HOME',
      lastTouchSlot: null,
      prevAssistSlot: null,
      prevAssistSide: null,
      secondAssistSlot: null,
      secondAssistSide: null,
      trail: [],
    };

    const env = rollMatchEnvironment();
    this.refereeStrictness = env.refereeStrictness;
    this.matchTempoFactor = 0.84 + Math.random() * 0.34;
    this.aiStyle = {
      pressure: (Math.random() - 0.5) * 2.4,
      shootBias: (Math.random() - 0.5) * 0.16,
      physicalBias: (Math.random() - 0.5) * 0.18,
    };
    const intro = formatPreMatchIntro(
      this.homeTeam.name,
      `${this.homeTeam.starterGoalie.template.lastName} (${this.homeTeam.backupGoalie.template.lastName})`,
      this.awayTeam.name,
      `${this.awayTeam.starterGoalie.template.lastName} (${this.awayTeam.backupGoalie.template.lastName})`,
      env.arena,
      env.attendance,
      env.refs,
      env.strictnessLabel
    );
    this.pushEvent({
      period: 1,
      timeStr: '00:00',
      cumTimeStr: '00:00',
      teamSide: 'HOME',
      kind: 'PRE_MATCH',
      importance: 'DETAIL',
      headline: intro.headline,
      detail: intro.detail,
    });

    this.setupFaceoff('CENTER', true);
  }

  public drainAudioCues(): SimAudioCue[] {
    if (this.audioQueue.length === 0) return [];
    const copy = [...this.audioQueue];
    this.audioQueue = [];
    return copy;
  }

  private emitAudio(cue: SimAudioCue): void {
    this.audioQueue.push(cue);
  }

  private initStamina(side: 'HOME' | 'AWAY', slot: MatchRosterSlot): void {
    const key = `${side}:${slot.template.id}`;
    if (this.playerStamina[key] === undefined) {
      const start = slot.isShaken ? 88 : 100;
      this.playerStamina[key] = start;
      const st = this.playerStats[key];
      if (st) {
        st.stamina = start;
        st.minStamina = start;
      }
    }
  }

  public ensureStatLine(slot: MatchRosterSlot, side: 'HOME' | 'AWAY'): PlayerMatchStatLine {
    const key = `${side}:${slot.template.id}`;
    if (!this.playerStats[key]) {
      const startSta = slot.isShaken ? 88 : 100;
      this.playerStats[key] = {
        playerId: slot.template.id,
        instanceId: slot.instanceId,
        fullName: slot.template.fullName,
        teamSide: side,
        position: slot.template.position,
        slot: slot.assignedSlot,
        goals: 0,
        assists: 0,
        plusMinus: 0,
        shots: 0,
        shotsWide: 0,
        postsHit: 0,
        ppGoals: 0,
        shGoals: 0,
        gwGoals: 0,
        blocks: 0,
        hits: 0,
        pim: 0,
        faceoffsWon: 0,
        faceoffsTaken: 0,
        toiSec: 0,
        ppToiSec: 0,
        pkToiSec: 0,
        stamina: startSta,
        minStamina: startSta,
        shifts: 0,
        duelsWon: 0,
        duelsPlayed: 0,
        saves: 0,
        shotsAgainst: 0,
        goalsAgainst: 0,
        goalieSec: 0,
        reboundSaves: 0,
        shootoutSaves: 0,
        shootoutShotsAgainst: 0,
      };
    }
    return this.playerStats[key];
  }

  public getPlayerStamina(side: 'HOME' | 'AWAY', slot: MatchRosterSlot): number {
    return Math.round(this.playerStamina[`${side}:${slot.template.id}`] ?? 100);
  }

  private adjustPlayerStamina(side: 'HOME' | 'AWAY', slot: MatchRosterSlot, delta: number): void {
    const key = `${side}:${slot.template.id}`;
    const curr = this.playerStamina[key] ?? 100;
    const next = clamp(curr + delta, 12, 100);
    this.playerStamina[key] = next;
    const st = this.ensureStatLine(slot, side);
    st.stamina = Math.round(next);
    st.minStamina = Math.min(st.minStamina, Math.round(next));
  }

  private syncLineEnergies(side: 'HOME' | 'AWAY'): void {
    const team = side === 'HOME' ? this.homeTeam : this.awayTeam;
    for (const l of team.lines) {
      const skaters = [l.lw, l.c, l.rw, ...(l.lineNumber <= 3 ? [l.ld, l.rd] : [])];
      const sum = skaters.reduce(
        (acc, sk) => acc + (this.playerStamina[`${side}:${sk.template.id}`] ?? 100),
        0
      );
      l.energy = Math.round(sum / Math.max(1, skaters.length));
    }
  }

  public pushEvent(item: Omit<MatchEventItem, 'id' | 'homeScore' | 'awayScore'>): MatchEventItem {
    const ev: MatchEventItem = {
      ...item,
      id: `sim2d-ev-${this.eventCounter++}`,
      homeScore: this.homeStats.goals,
      awayScore: this.awayStats.goals,
    };
    this.events.push(ev);
    this.liveTickerText = ev.headline;
    return ev;
  }

  public shiftMomentum(delta: number): void {
    this.momentum = clamp(Math.round(this.momentum + delta), -100, 100);
  }

  public setTactics(patch: Partial<MatchTacticsState>): void {
    this.tactics = { ...this.tactics, ...patch };
  }

  private createGoalieEntity(side: 'HOME' | 'AWAY', slot: MatchRosterSlot): SimGoalieEntity {
    const netX = side === 'HOME' ? -GOAL_LINE_X + 0.75 : GOAL_LINE_X - 0.75;
    return {
      id: `${side}:G:${slot.template.id}`,
      side,
      slot,
      x: netX,
      y: 0,
      vx: 0,
      vy: 0,
      targetX: netX,
      targetY: 0,
      facingAngle: side === 'HOME' ? 0 : Math.PI,
      stamina: this.getPlayerStamina(side, slot),
      butterflySec: 0,
      pokeSec: 0,
      lateralStress: 0,
      skatingToBench: false,
      isOffIce: false,
    };
  }

  public getUnavailableIds(side: 'HOME' | 'AWAY'): Set<string> {
    const out = new Set<string>();
    for (const p of this.activePenalties) {
      if (p.side === side && p.remainingSec > 0) {
        out.add(p.player.template.id);
      }
    }
    for (const ti of this.tempInjuries) {
      if (ti.side === side) {
        out.add(ti.playerId);
      }
    }
    for (const st of Object.values(this.playerStats)) {
      if (
        st.teamSide === side &&
        (st.injuryOccurred?.status === 'INJURED' || st.injuryOccurred?.status === 'SUSPENDED')
      ) {
        out.add(st.playerId);
      }
    }
    return out;
  }

  private getCumulativeGameSec(): number {
    return (this.period - 1) * 1200 + this.clockSec;
  }

  private getFaceoffSpotLabelCs(spotId: FaceoffSpotId): string {
    switch (spotId) {
      case 'CENTER':
        return 'Středový kruh';
      case 'HOME_TOP':
      case 'HOME_BOT':
        return `Obranné pásmo ${this.homeTeam.shortCode}`;
      case 'AWAY_TOP':
      case 'AWAY_BOT':
        return `Útočné pásmo ${this.homeTeam.shortCode}`;
      default:
        return 'Střední pásmo';
    }
  }

  /**
   * Computes exact NHL/IIHF skater counts on ice, including 3v3 OT power plays (4v3/5v3),
   * OT penalty-expiry 4v4 carryover until whistle, pulled goalies, and delayed-penalty 6th skater!
   */
  public getSkaterCounts(isOvertime = this.period === 4): {
    homeSkaters: number;
    awaySkaters: number;
    strengthForHome: StrengthBadge;
    homeHasPP: boolean;
    awayHasPP: boolean;
    shortestPenaltySec: number;
  } {
    const hPens = this.activePenalties.filter((p) => p.side === 'HOME' && !p.isCoincidental);
    const aPens = this.activePenalties.filter((p) => p.side === 'AWAY' && !p.isCoincidental);
    const hDown = Math.min(2, hPens.length);
    const aDown = Math.min(2, aPens.length);

    const homeExtra =
      this.homeTeam.isGoaliePulled ||
      (this.delayedPenalty?.offendingSide === 'AWAY' && this.homeGoalie.isOffIce)
        ? 1
        : 0;
    const awayExtra =
      this.awayTeam.isGoaliePulled ||
      (this.delayedPenalty?.offendingSide === 'HOME' && this.awayGoalie.isOffIce)
        ? 1
        : 0;

    let homeSkaters: number;
    let awaySkaters: number;

    if (isOvertime) {
      if (hDown > 0 || aDown > 0) {
        homeSkaters = Math.min(5, 3 + aDown) + homeExtra;
        awaySkaters = Math.min(5, 3 + hDown) + awayExtra;
      } else if (this.otCarryoverFourOnFour) {
        homeSkaters = 4 + homeExtra;
        awaySkaters = 4 + awayExtra;
      } else {
        homeSkaters = 3 + homeExtra;
        awaySkaters = 3 + awayExtra;
      }
    } else {
      homeSkaters = Math.max(3, 5 - hDown) + homeExtra;
      awaySkaters = Math.max(3, 5 - aDown) + awayExtra;
    }

    const strengthForHome = getStrengthBadge(
      homeSkaters,
      awaySkaters,
      this.awayTeam.isGoaliePulled
    );
    const allTimers = [...hPens, ...aPens].map((p) => p.remainingSec);

    return {
      homeSkaters,
      awaySkaters,
      strengthForHome,
      homeHasPP: homeSkaters - homeExtra > awaySkaters - awayExtra,
      awayHasPP: awaySkaters - awayExtra > homeSkaters - homeExtra,
      shortestPenaltySec: allTimers.length > 0 ? Math.min(...allTimers) : 0,
    };
  }

  /**
   * Selects the desired unit of skaters for a side given current strength, line number & special teams.
   */
  private selectDesiredUnitSlots(
    side: 'HOME' | 'AWAY',
    lineNum: 1 | 2 | 3 | 4,
    desiredCount: number
  ): MatchRosterSlot[] {
    const team = side === 'HOME' ? this.homeTeam : this.awayTeam;
    const counts = this.getSkaterCounts(this.period === 4);
    const isPP = side === 'HOME' ? counts.homeHasPP : counts.awayHasPP;
    const isPK = side === 'HOME' ? counts.awayHasPP : counts.homeHasPP;
    const unavail = this.getUnavailableIds(side);

    const line = team.lines[lineNum - 1] ?? team.lines[0];
    let raw: MatchRosterSlot[];

    if (this.period === 4 && !isPP && !isPK && team.otUnits[0]?.length >= 3) {
      const u0 = team.otUnits[0];
      const u1 = team.otUnits[1]?.length >= 3 ? team.otUnits[1] : u0;
      raw = lineNum % 2 === 1 ? u0 : u1;
    } else if (isPP && team.ppUnits[0]?.length >= 4) {
      raw = lineNum <= 2 ? team.ppUnits[0] : team.ppUnits[1] ?? team.ppUnits[0];
    } else if (isPK && team.pkUnits[0]?.length >= 3) {
      raw = lineNum % 2 === 1 ? team.pkUnits[0] : team.pkUnits[1] ?? team.pkUnits[0];
    } else if (lineNum === 4 && this.period <= 3) {
      // Pair 4th forward trio with freshest D-pair from lines 1-3
      const bestDPair = [0, 1, 2]
        .map((i) => [team.lines[i].ld, team.lines[i].rd])
        .sort(
          (a, b) =>
            this.getPlayerStamina(side, b[0]) +
            this.getPlayerStamina(side, b[1]) -
            (this.getPlayerStamina(side, a[0]) + this.getPlayerStamina(side, a[1]))
        )[0];
      raw = [line.c, line.lw, line.rw, bestDPair[0], bestDPair[1]];
    } else {
      raw = [line.c, line.lw, line.rw, line.ld, line.rd];
    }

    const picked: MatchRosterSlot[] = [];
    const seen = new Set<string>();
    for (const s of raw) {
      if (!s || seen.has(s.template.id) || unavail.has(s.template.id)) continue;
      if (picked.length >= desiredCount) break;
      seen.add(s.template.id);
      picked.push(s);
    }

    if (picked.length < desiredCount) {
      const allPool: MatchRosterSlot[] = [];
      for (const l of team.lines) {
        allPool.push(l.c, l.lw, l.rw, l.ld, l.rd);
      }
      allPool.sort(
        (a, b) =>
          this.getPlayerStamina(side, b) + b.ovr * 0.5 - (this.getPlayerStamina(side, a) + a.ovr * 0.5)
      );
      for (const cand of allPool) {
        if (picked.length >= desiredCount) break;
        if (!seen.has(cand.template.id) && !unavail.has(cand.template.id)) {
          seen.add(cand.template.id);
          picked.push(cand);
        }
      }
    }

    return picked.slice(0, desiredCount);
  }

  private assignRolesToSlots(slots: MatchRosterSlot[]): Array<{ slot: MatchRosterSlot; role: SkaterRoleOnIce }> {
    const count = slots.length;
    if (count === 3) {
      const roles: SkaterRoleOnIce[] = ['C', 'LW', 'LD'];
      return slots.map((slot, i) => ({ slot, role: roles[i] ?? 'RW' }));
    }
    if (count === 4) {
      const roles: SkaterRoleOnIce[] = ['C', 'LW', 'LD', 'RD'];
      return slots.map((slot, i) => ({ slot, role: roles[i] ?? 'RD' }));
    }
    const roles: SkaterRoleOnIce[] = ['C', 'LW', 'RW', 'LD', 'RD', 'EXTRA'];
    return slots.map((slot, i) => ({ slot, role: roles[i] ?? 'EXTRA' }));
  }

  private pickNextRotationLine(side: 'HOME' | 'AWAY'): 1 | 2 | 3 | 4 {
    if (this.icingLock[side]) {
      return side === 'HOME' ? this.activeHomeLineNum : this.activeAwayLineNum;
    }
    const isClutch = this.period === 4 || (this.period === 3 && this.clockSec >= 980);
    if (side === 'HOME') {
      const seq: Array<1 | 2 | 3 | 4> = isClutch
        ? [1, 2, 1, 2, 3, 1]
        : this.tactics.rotation === 'STARS_HEAVY'
        ? [1, 2, 1, 2, 3, 1, 2, 4]
        : this.tactics.rotation === 'FOUR_LINES_FRESH'
        ? [1, 2, 3, 4]
        : [1, 2, 3, 1, 2, 4, 3, 1, 2];
      const next = seq[this.homeLineRotIdx % seq.length];
      this.homeLineRotIdx += 1;
      return next;
    }
    const aiSeq: Array<1 | 2 | 3 | 4> = isClutch ? [1, 2, 1, 3, 1, 2] : [1, 2, 3, 1, 2, 4, 1, 2, 3];
    const next = aiSeq[this.awayLineRotIdx % aiSeq.length];
    this.awayLineRotIdx += 1;
    return next;
  }

  private pickNearestNeutralSpot(x: number, y: number): FaceoffSpotId {
    return x >= 0
      ? y < 0
        ? 'NEU_AWAY_TOP'
        : 'NEU_AWAY_BOT'
      : y < 0
      ? 'NEU_HOME_TOP'
      : 'NEU_HOME_BOT';
  }

  private pickPenaltyFaceoffSpot(offendingSide: 'HOME' | 'AWAY', refY: number): FaceoffSpotId {
    return offendingSide === 'AWAY'
      ? refY < 0
        ? 'AWAY_TOP'
        : 'AWAY_BOT'
      : refY < 0
      ? 'HOME_TOP'
      : 'HOME_BOT';
  }

  private whistleOffside(attSide: 'HOME' | 'AWAY'): void {
    const team = attSide === 'HOME' ? this.homeTeam : this.awayTeam;
    const txt = formatStoppageText('OFFSIDE', team.name);
    this.delayedOffsideSide = null;
    this.rushOffsideSlipId = null;
    this.pushEvent({
      period: this.period,
      timeStr: formatClockAsc(this.clockSec),
      cumTimeStr: formatCumulativeClock(this.period, this.clockSec),
      teamSide: attSide,
      kind: 'STOPPAGE',
      importance: 'DETAIL',
      headline: txt.headline,
      detail: txt.detail,
    });
    const spot: FaceoffSpotId =
      attSide === 'HOME'
        ? this.puck.y < 0
          ? 'NEU_AWAY_TOP'
          : 'NEU_AWAY_BOT'
        : this.puck.y < 0
        ? 'NEU_HOME_TOP'
        : 'NEU_HOME_BOT';
    this.triggerWhistleStoppage(spot, 'OFSAJD');
  }

  private orderUnitForFaceoff(
    side: 'HOME' | 'AWAY',
    slots: MatchRosterSlot[]
  ): Array<{ slot: MatchRosterSlot; role: SkaterRoleOnIce }> {
    if (slots.length === 0) return [];
    const forwardsPool = slots.filter((s) => s.template.position === 'F');
    const takerPool = forwardsPool.length > 0 ? forwardsPool : slots;

    let taker = takerPool[0];
    let bestVha = -999;
    for (const cand of takerPool) {
      const sub = getEffectiveSkaterSubAttributes(cand.template, cand.instance, {
        energy: this.getPlayerStamina(side, cand),
      });
      const score =
        sub.vha + (cand.assignedSlot === 'C' || cand.template.slot === 'C' ? 6 : 0);
      if (score > bestVha) {
        bestVha = score;
        taker = cand;
      }
    }

    const rest = slots.filter((s) => s.template.id !== taker.template.id);
    const restF = rest.filter((s) => s.template.position === 'F');
    const restD = rest.filter((s) => s.template.position !== 'F');

    const ordered: Array<{ slot: MatchRosterSlot; role: SkaterRoleOnIce }> = [
      { slot: taker, role: 'C' },
    ];
    const fRoles: SkaterRoleOnIce[] = ['LW', 'RW', 'EXTRA'];
    const dRoles: SkaterRoleOnIce[] = ['LD', 'RD'];
    for (let i = 0; i < restF.length; i++) {
      ordered.push({ slot: restF[i], role: fRoles[i] ?? 'EXTRA' });
    }
    for (let i = 0; i < restD.length; i++) {
      ordered.push({ slot: restD[i], role: dRoles[i] ?? 'RD' });
    }
    return ordered;
  }

  private computeFaceoffFormation(
    spotId: FaceoffSpotId,
    side: 'HOME' | 'AWAY',
    orderedUnit: Array<{ slot: MatchRosterSlot; role: SkaterRoleOnIce }>,
    oppCount: number
  ): Array<{ slot: MatchRosterSlot; role: SkaterRoleOnIce; x: number; y: number }> {
    const spot = FACEOFF_SPOTS[spotId];
    const count = orderedUnit.length;
    if (count === 0) return [];

    const attDir = side === 'HOME' ? 1 : -1;
    const defDir = -attDir; // Points toward side's own goal
    const isTop = spot.y < 0;
    const boardSign = isTop ? -1 : 1;
    const slotSign = -boardSign;
    const isCenterSpot = spotId === 'CENTER';
    const isEndZone =
      spotId === 'HOME_TOP' ||
      spotId === 'HOME_BOT' ||
      spotId === 'AWAY_TOP' ||
      spotId === 'AWAY_BOT';
    const isAttackingZone = isEndZone && spot.x * attDir > 0;
    const isPowerPlayDraw = count > oppCount;
    const isShortHandedDraw = count < oppCount;

    const taker = orderedUnit[0];
    const others = orderedUnit.slice(1);
    const otherF = others.filter((o) => o.slot.template.position === 'F');
    const otherD = others.filter((o) => o.slot.template.position !== 'F');

    const placements: Array<{ slot: MatchRosterSlot; role: SkaterRoleOnIce; x: number; y: number }> = [
      {
        slot: taker.slot,
        role: 'C',
        x: clamp(spot.x + defDir * 0.85, -GOAL_LINE_X + 2.4, GOAL_LINE_X - 2.4),
        y: clamp(spot.y, -RINK_HALF_WID + 1.5, RINK_HALF_WID - 1.5),
      },
    ];

    const pushAt = (
      item: { slot: MatchRosterSlot; role: SkaterRoleOnIce } | undefined,
      x: number,
      y: number
    ) => {
      if (!item) return;
      placements.push({
        slot: item.slot,
        role: item.role,
        x: clamp(x, -GOAL_LINE_X + 2.4, GOAL_LINE_X - 2.4),
        y: clamp(y, -RINK_HALF_WID + 1.5, RINK_HALF_WID - 1.5),
      });
    };

    if (isEndZone && isAttackingZone) {
      // Attacking order: forwards on circle edges, defensemen at blue line
      const attPool = [...otherF, ...otherD];
      const dPool = [...otherD, ...[...otherF].reverse()];
      if (count >= 5) {
        if (!isPowerPlayDraw) {
          pushAt(attPool[0], spot.x - attDir * 1.15, spot.y + slotSign * 4.68);
          pushAt(attPool[1], spot.x - attDir * 0.35, spot.y + boardSign * 4.75);
          const rem = others.filter(
            (o) => o !== attPool[0] && o !== attPool[1]
          );
          pushAt(rem[0] ?? dPool[0], attDir * 10.8, spot.y + boardSign * 1.1);
          pushAt(rem[1] ?? dPool[1], attDir * 11.1, slotSign * 3.2);
          if (rem[2]) pushAt(rem[2], spot.x - attDir * 0.35, spot.y + boardSign * 4.75);
        } else {
          // 5v4 / 5v3 / 6v5 / 6v4 Umbrella / Set-Play
          const qb = otherD[0] ?? attPool[attPool.length - 1];
          const nonQb = others.filter((o) => o !== qb);
          pushAt(nonQb[0], spot.x - attDir * 1.15, spot.y + slotSign * 4.68);
          pushAt(nonQb[1], spot.x + attDir * 1.35, spot.y + slotSign * 4.55);
          pushAt(nonQb[2], attDir * 16.0, slotSign * 5.6);
          pushAt(qb, attDir * 11.2, spot.y * 0.55);
          if (nonQb[3]) pushAt(nonQb[3], spot.x - attDir * 0.35, spot.y + boardSign * 4.75);
        }
      } else if (count === 4) {
        if (isPowerPlayDraw) {
          // 4v3 PP: 1 Point QB + 2 Flanks + 1 Center
          const qb = otherD[0] ?? attPool[attPool.length - 1];
          const flanks = others.filter((o) => o !== qb);
          pushAt(flanks[0], spot.x - attDir * 1.15, spot.y + slotSign * 4.68);
          pushAt(flanks[1], attDir * 17.6, slotSign * 4.6);
          pushAt(qb, attDir * 11.3, spot.y * 0.4);
        } else {
          // 4v4: 1 Winger + 2 Point D
          const wing = otherF[0] ?? attPool[0];
          const points = others.filter((o) => o !== wing);
          pushAt(wing, spot.x - attDir * 1.1, spot.y + slotSign * 4.68);
          pushAt(points[0], attDir * 10.9, spot.y * 0.9);
          pushAt(points[1], attDir * 11.2, slotSign * 3.3);
        }
      } else if (count === 3) {
        const wing = otherF[0] ?? attPool[0];
        const point = others.find((o) => o !== wing);
        pushAt(wing, spot.x - attDir * 1.1, spot.y + slotSign * 4.68);
        pushAt(point, attDir * 11.4, spot.y * 0.3);
      } else {
        for (let i = 0; i < others.length; i++) {
          pushAt(others[i], attDir * 11.2, (i === 0 ? slotSign : boardSign) * 3.8);
        }
      }
      return placements;
    }

    if (isEndZone && !isAttackingZone) {
      // Defending: real Defensemen guard crease/slot and board hashmark FIRST
      const defFirst = [...otherD, ...otherF];
      if (count >= 5) {
        const d1 = defFirst[0];
        const d2 = defFirst[1];
        const rem = others.filter((o) => o !== d1 && o !== d2);
        pushAt(d1, spot.x + defDir * 2.4, spot.y + slotSign * 4.05);
        pushAt(d2, spot.x + defDir * 1.6, spot.y + boardSign * 4.45);
        pushAt(rem[0], spot.x + defDir * 0.25, spot.y + slotSign * 4.72);
        pushAt(rem[1], spot.x - defDir * 1.4, slotSign * 2.4);
        if (rem[2]) pushAt(rem[2], spot.x + defDir * 0.25, spot.y + boardSign * 4.75);
      } else if (count === 4) {
        // 4v5 / 4v6 PK or 4v4
        const d1 = defFirst[0];
        const d2 = defFirst[1];
        const w = others.find((o) => o !== d1 && o !== d2);
        pushAt(d1, spot.x + defDir * 2.4, spot.y + slotSign * 4.05);
        pushAt(d2, spot.x + defDir * 1.6, spot.y + boardSign * 4.45);
        pushAt(w, spot.x - defDir * 0.35, spot.y + slotSign * 4.72);
      } else if (count === 3) {
        const d1 = defFirst[0];
        const second = others.find((o) => o !== d1);
        pushAt(d1, spot.x + defDir * 2.45, spot.y + slotSign * 4.0);
        if (isShortHandedDraw) {
          // 3v5 / 3v4 PK compact triangle
          pushAt(second, spot.x + defDir * 1.55, spot.y + boardSign * 4.45);
        } else {
          // 3v3 OT
          pushAt(second, spot.x + defDir * 0.25, spot.y + slotSign * 4.72);
        }
      } else {
        for (let i = 0; i < others.length; i++) {
          pushAt(others[i], spot.x + defDir * 2.4, spot.y + (i === 0 ? slotSign : boardSign) * 4.1);
        }
      }
      return placements;
    }

    // CENTER or NEUTRAL-ZONE DOTS
    const fFirst = [...otherF, ...otherD];
    const dFirst = [...otherD, ...otherF];
    if (count >= 5) {
      const f1 = fFirst[0];
      const f2 = fFirst[1];
      const rem = others.filter((o) => o !== f1 && o !== f2);
      if (isCenterSpot) {
        pushAt(f1, defDir * 0.95, -4.85);
        pushAt(f2, defDir * 0.95, 4.85);
        pushAt(rem[0], defDir * 6.8, -4.0);
        pushAt(rem[1], defDir * 6.8, 4.0);
        if (rem[2]) pushAt(rem[2], defDir * 5.2, 0);
      } else {
        pushAt(f1, spot.x + defDir * 1.1, spot.y + boardSign * 3.8);
        pushAt(f2, spot.x + defDir * 1.2, spot.y + slotSign * 4.8);
        pushAt(rem[0], clamp(spot.x + defDir * 6.4, -22.5, 22.5), spot.y * 0.72);
        pushAt(rem[1], clamp(spot.x + defDir * 6.7, -22.5, 22.5), slotSign * 3.4);
        if (rem[2]) pushAt(rem[2], spot.x + defDir * 3.4, slotSign * 1.4);
      }
    } else if (count === 4) {
      if (isPowerPlayDraw) {
        // 4v3 PP: 2 Wingers + 1 D
        const d1 = dFirst[0];
        const wings = others.filter((o) => o !== d1);
        if (isCenterSpot) {
          pushAt(wings[0], defDir * 1.0, -4.85);
          pushAt(wings[1], defDir * 1.0, 4.85);
        } else {
          pushAt(wings[0], spot.x + defDir * 1.15, spot.y + slotSign * 4.6);
          pushAt(wings[1], spot.x + defDir * 1.1, spot.y + boardSign * 3.8);
        }
        pushAt(d1, clamp(spot.x + defDir * 6.5, -22.5, 22.5), 0);
      } else {
        // 4v4 / 4v5 PK: 1 Winger + 2 D
        const w = fFirst[0];
        const ds = others.filter((o) => o !== w);
        if (isCenterSpot) {
          pushAt(w, defDir * 1.0, -4.85);
        } else {
          pushAt(w, spot.x + defDir * 1.15, spot.y + slotSign * 4.6);
        }
        pushAt(ds[0], clamp(spot.x + defDir * 6.3, -22.5, 22.5), -3.5);
        pushAt(ds[1], clamp(spot.x + defDir * 6.3, -22.5, 22.5), 3.5);
      }
    } else if (count === 3) {
      if (isShortHandedDraw) {
        // 3v5 / 3v4 PK: 2 D
        pushAt(dFirst[0], clamp(spot.x + defDir * 5.8, -22.5, 22.5), -3.2);
        pushAt(dFirst[1], clamp(spot.x + defDir * 5.8, -22.5, 22.5), 3.2);
      } else {
        // 3v3 OT: 1 Winger + 1 D
        const w = fFirst[0];
        const d1 = others.find((o) => o !== w);
        if (isCenterSpot) {
          pushAt(w, defDir * 1.05, -4.85);
        } else {
          pushAt(w, spot.x + defDir * 1.15, spot.y + slotSign * 4.6);
        }
        pushAt(d1, clamp(spot.x + defDir * 6.4, -22.5, 22.5), spot.y * 0.25);
      }
    } else {
      for (let i = 0; i < others.length; i++) {
        pushAt(others[i], clamp(spot.x + defDir * 5.5, -22.5, 22.5), (i === 0 ? -1 : 1) * 3.0);
      }
    }

    return placements;
  }

  /**
   * Positions both units cleanly around any of the 9 official faceoff spots.
   */
  public setupFaceoff(spotId: FaceoffSpotId, snapPositions = false): void {
    if (this.period === 4 && this.otCarryoverFourOnFour) {
      const hPens = this.activePenalties.filter((p) => p.side === 'HOME' && !p.isCoincidental);
      const aPens = this.activePenalties.filter((p) => p.side === 'AWAY' && !p.isCoincidental);
      if (hPens.length === 0 && aPens.length === 0) {
        this.otCarryoverFourOnFour = false;
      }
    }

    this.activeFaceoffSpot = spotId;
    const spot = FACEOFF_SPOTS[spotId];
    this.phase = 'FACEOFF_SETUP';
    this.phaseTimerSec = 1.3;
    this.activeSituation = null;
    this.situationLeadInSec = 0;
    this.pendingExecution = null;
    this.delayedPenalty = null;
    this.delayedOffsideSide = null;
    this.rushOffsideSlipId = null;
    if (!this.activeStoppageBanner) {
      this.activeStoppageBanner = {
        label:
          this.clockSec === 0
            ? `ZAČÁTEK ${this.period === 4 ? 'PRODLOUŽENÍ' : `${this.period}. TŘETINY`}`
            : 'VHAZOVÁNÍ',
        spotLabel: this.getFaceoffSpotLabelCs(spotId),
      };
    }

    if (!this.icingLock.HOME) {
      this.activeHomeLineNum = this.pickNextRotationLine('HOME');
      this.shiftElapsedGameSec.HOME = 0;
    }
    if (!this.icingLock.AWAY) {
      this.activeAwayLineNum = this.pickNextRotationLine('AWAY');
      this.shiftElapsedGameSec.AWAY = 0;
    }

    // Clear icing lock once the faceoff is lined up
    this.icingLock.HOME = false;
    this.icingLock.AWAY = false;

    const counts = this.getSkaterCounts(this.period === 4);

    // Sync goalies back into net unless explicitly coach-pulled
    this.homeGoalie.slot = this.homeTeam.goalie;
    this.awayGoalie.slot = this.awayTeam.goalie;
    this.homeGoalie.skatingToBench = this.homeTeam.isGoaliePulled;
    this.homeGoalie.isOffIce = this.homeTeam.isGoaliePulled;
    if (!this.homeTeam.isGoaliePulled) {
      this.homeGoalie.x = -GOAL_LINE_X + 0.75;
      this.homeGoalie.y = 0;
      this.homeGoalie.lateralStress = 0;
    }
    this.awayGoalie.skatingToBench = this.awayTeam.isGoaliePulled;
    this.awayGoalie.isOffIce = this.awayTeam.isGoaliePulled;
    if (!this.awayTeam.isGoaliePulled) {
      this.awayGoalie.x = GOAL_LINE_X - 0.75;
      this.awayGoalie.y = 0;
      this.awayGoalie.lateralStress = 0;
    }

    const buildSideEntities = (
      side: 'HOME' | 'AWAY',
      lineNum: 1 | 2 | 3 | 4,
      count: number,
      oppCount: number,
      existing: SimSkaterEntity[]
    ): SimSkaterEntity[] => {
      const slots = this.selectDesiredUnitSlots(side, lineNum, count);
      const ordered = this.orderUnitForFaceoff(side, slots);
      const formation = this.computeFaceoffFormation(spotId, side, ordered, oppCount);
      const faceHeading = side === 'HOME' ? 0 : Math.PI;
      const faceStick = faceHeading + (side === 'HOME' ? 0.18 : -0.18);

      return formation.map(({ slot, role, x: tx, y: ty }) => {
        const prev = existing.find((e) => e.slot.template.id === slot.template.id);
        if (!prev) {
          this.ensureStatLine(slot, side).shifts += 1;
        }
        let sx = snapPositions ? tx : prev ? prev.x : BENCH_DOORS[side].x;
        let sy = snapPositions ? ty : prev ? prev.y : BENCH_DOORS[side].y;
        if (!snapPositions) {
          const distFromTarget = dist2D(sx, sy, tx, ty);
          if (distFromTarget > 14) {
            const ang = Math.atan2(sy - ty, sx - tx);
            sx = clamp(tx + Math.cos(ang) * 9, -GOAL_LINE_X + 2.4, GOAL_LINE_X - 2.4);
            sy = clamp(ty + Math.sin(ang) * 9, -RINK_HALF_WID + 1.5, RINK_HALF_WID - 1.5);
          }
        }
        return {
          id: `${side}:${slot.template.id}`,
          side,
          slot,
          roleOnIce: role,
          x: sx,
          y: sy,
          vx: 0,
          vy: 0,
          heading: faceHeading,
          stickAngle: faceStick,
          targetX: tx,
          targetY: ty,
          stamina: this.getPlayerStamina(side, slot),
          recoverySec: 0,
          celebrateSec: 0,
          changingToSlot: null,
          pickupCooldownSec: 0,
        };
      });
    };

    this.homeSkaters = buildSideEntities(
      'HOME',
      this.activeHomeLineNum,
      counts.homeSkaters,
      counts.awaySkaters,
      this.homeSkaters
    );
    this.awaySkaters = buildSideEntities(
      'AWAY',
      this.activeAwayLineNum,
      counts.awaySkaters,
      counts.homeSkaters,
      this.awaySkaters
    );

    this.puck.carrierId = null;
    this.puck.flightKind = 'LOOSE';
    this.puck.passTargetId = null;
    this.puck.x = spot.x;
    this.puck.y = spot.y;
    this.puck.shotOriginX = spot.x;
    this.puck.shotOriginY = spot.y;
    this.puck.vx = 0;
    this.puck.vy = 0;
    this.puck.trail = [];
  }

  private resolveFaceoffDrop(): void {
    const hCenter =
      this.homeSkaters.find((s) => s.roleOnIce === 'C') ?? this.homeSkaters[0];
    const aCenter =
      this.awaySkaters.find((s) => s.roleOnIce === 'C') ?? this.awaySkaters[0];
    if (!hCenter || !aCenter) {
      this.phase = 'LIVE_PLAY';
      return;
    }

    const hSub = getEffectiveSkaterSubAttributes(hCenter.slot.template, hCenter.slot.instance, {
      energy: hCenter.stamina,
    });
    const aSub = getEffectiveSkaterSubAttributes(aCenter.slot.template, aCenter.slot.instance, {
      energy: aCenter.stamina,
    });

    const pIdx = Math.min(3, this.period - 1);
    const fo = resolveLogisticDuel(
      0.84 * hSub.vha + 0.16 * hSub.sil + 1.2,
      0.84 * aSub.vha + 0.16 * aSub.sil,
      0.058,
      0,
      hSub.kon
    );

    this.homeStats.faceoffsTotal += 1;
    this.awayStats.faceoffsTotal += 1;
    this.ensureStatLine(hCenter.slot, 'HOME').faceoffsTaken += 1;
    this.ensureStatLine(aCenter.slot, 'AWAY').faceoffsTaken += 1;

    const winSide: 'HOME' | 'AWAY' = fo.success ? 'HOME' : 'AWAY';
    const winners = winSide === 'HOME' ? this.homeSkaters : this.awaySkaters;
    if (winSide === 'HOME') {
      this.homeStats.faceoffsWon += 1;
      this.homeStats.periodFaceoffsWon[pIdx] += 1;
      this.ensureStatLine(hCenter.slot, 'HOME').faceoffsWon += 1;
      this.shiftMomentum(2);
    } else {
      this.awayStats.faceoffsWon += 1;
      this.awayStats.periodFaceoffsWon[pIdx] += 1;
      this.ensureStatLine(aCenter.slot, 'AWAY').faceoffsWon += 1;
      this.shiftMomentum(-2);
    }

    // Win cleanly back to LD/RD or winger!
    const winTarget =
      winners.find((s) => s.roleOnIce === 'LD') ??
      winners.find((s) => s.roleOnIce === 'LW') ??
      winners[0];
    const winCenter = winSide === 'HOME' ? hCenter : aCenter;

    this.activeStoppageBanner = null;
    this.faceoffDropAnimSec = 0.42;
    this.emitAudio({ type: 'WHISTLE', style: 'faceoff' });
    this.givePuckToSkater(winTarget, winCenter.slot);
    this.phase = 'LIVE_PLAY';
    this.actionDecisionTimerSec = 0.45;

    this.liveTickerText = `${winCenter.slot.template.lastName} (${
      winSide === 'HOME' ? this.homeTeam.shortCode : this.awayTeam.shortCode
    }) vyhrál buly na ${winTarget.slot.template.lastName}.`;

    // Clean offensive-zone faceoff win by HOME has a chance to trigger an immediate set-play situation!
    const isOffZoneSpot =
      this.activeFaceoffSpot === 'AWAY_TOP' || this.activeFaceoffSpot === 'AWAY_BOT';
    if (
      winSide === 'HOME' &&
      isOffZoneSpot &&
      this.canTriggerInteractiveSituation() &&
      Math.random() < 0.44
    ) {
      const shooter =
        this.homeSkaters.find((s) => s.roleOnIce === 'LW' || s.roleOnIce === 'RW') ?? winTarget;
      this.givePuckToSkater(shooter, winCenter.slot);
      this.openInteractiveSituation('OFF_FACEOFF_SETPLAY', shooter.id);
    }
  }

  private givePuckToSkater(sk: SimSkaterEntity, passerSlot?: MatchRosterSlot | null): void {
    if (this.puck.lastTouchSide !== sk.side) {
      this.puck.prevAssistSlot = null;
      this.puck.prevAssistSide = null;
      this.puck.secondAssistSlot = null;
      this.puck.secondAssistSide = null;
    } else if (passerSlot && passerSlot.template.id !== sk.slot.template.id) {
      if (this.puck.prevAssistSlot && this.puck.prevAssistSlot.template.id !== passerSlot.template.id) {
        this.puck.secondAssistSlot = this.puck.prevAssistSlot;
        this.puck.secondAssistSide = sk.side;
      }
      this.puck.prevAssistSlot = passerSlot;
      this.puck.prevAssistSide = sk.side;
    }

    this.puck.carrierId = sk.id;
    this.puck.flightKind = 'CARRIED';
    this.puck.passTargetId = null;
    this.puck.intendedGoalSide = null;
    this.puck.lastTouchSide = sk.side;
    this.puck.lastTouchSlot = sk.slot;
    this.puck.x = sk.x + Math.cos(sk.heading) * 0.72;
    this.puck.y = sk.y + Math.sin(sk.heading) * 0.72;
    this.puck.vx = sk.vx;
    this.puck.vy = sk.vy;

    // Check if delayed penalty opponent touched the puck -> blow whistle immediately!
    if (this.delayedPenalty && this.delayedPenalty.offendingSide === sk.side) {
      this.commitDelayedPenalty();
    }
  }

  private findSkaterById(id: string | null): SimSkaterEntity | undefined {
    if (!id) return undefined;
    return (
      this.homeSkaters.find((s) => s.id === id) ??
      this.awaySkaters.find((s) => s.id === id)
    );
  }

  private canTriggerInteractiveSituation(isEmergencyBreakaway = false): boolean {
    if (isEmergencyBreakaway) {
      if (this.interactiveCooldownGameSec > 28) return false;
    } else if (this.interactiveCooldownGameSec > 0) {
      return false;
    }
    const preset = MATCH_LENGTH_PRESETS[this.lengthMode];
    const maxCap =
      this.period === 4 ? preset.otMoments : preset.momentsRange[1];
    return this.interactiveMomentsThisPeriod < maxCap + (isEmergencyBreakaway ? 2 : 1);
  }

  private getInteractiveSpacingGameSec(): number {
    const base =
      this.period === 4
        ? 52
        : this.lengthMode === 'QUICK'
        ? 220
        : this.lengthMode === 'FULL'
        ? 105
        : 145;
    return Math.max(
      24,
      (base * (0.55 + Math.random() * 0.85)) / Math.max(0.7, this.matchTempoFactor)
    );
  }

  private openInteractiveSituation(
    kind: ContextualSituationKind,
    actorEntityId: string,
    opts?: {
      phase?: 1 | 2;
      opponentActorEntityId?: string;
      chainedFromPasserSlot?: MatchRosterSlot;
      chainedPositionBonus?: number;
    }
  ): void {
    const counts = this.getSkaterCounts(this.period === 4);
    const sit = buildContextualSituation({
      idSeed: this.sitSeed++,
      kind,
      phase: opts?.phase ?? 1,
      period: this.period,
      clockSec: this.clockSec,
      homeTeam: this.homeTeam,
      awayTeam: this.awayTeam,
      homeSkaters: this.homeSkaters,
      awaySkaters: this.awaySkaters,
      homeGoalie: this.homeGoalie,
      awayGoalie: this.awayGoalie,
      actorEntityId,
      opponentActorEntityId: opts?.opponentActorEntityId,
      chainedFromPasserSlot: opts?.chainedFromPasserSlot,
      chainedPositionBonus: opts?.chainedPositionBonus,
      tactics: this.tactics,
      momentum: this.momentum,
      lengthMode: this.lengthMode,
      strengthBadge: counts.strengthForHome,
      isPowerPlay: counts.homeHasPP,
      isShortHanded: counts.awayHasPP,
    });

    this.activeSituation = sit;
    this.situationLeadInSec = (opts?.phase ?? 1) === 1 ? 0.65 : 0.25;
    this.phase = 'SITUATION_SLOWMO';
    this.aiDecisionDelaySec = 0.45;
    if ((opts?.phase ?? 1) === 1) {
      this.interactiveMomentsThisPeriod += 1;
      this.interactiveCooldownGameSec = this.getInteractiveSpacingGameSec();
    }
  }

  /**
   * User (or AI Auto) submits the selected option for the currently active Bullet-Time situation!
   */
  public submitSituationChoice(optionId: string, requestBoost = false): ContextualResolutionOutcome | null {
    if (!this.activeSituation || this.phase !== 'SITUATION_SLOWMO') return null;

    const useBoost = requestBoost && this.boostTokensLeft > 0;
    if (useBoost) {
      this.boostTokensLeft = Math.max(0, this.boostTokensLeft - 1);
    }

    const res = resolveContextualOption(
      this.activeSituation,
      optionId,
      useBoost,
      this.awayGoalie.isOffIce || this.awayTeam.isGoaliePulled,
      this.homeGoalie.isOffIce || this.homeTeam.isGoaliePulled,
      this.activePenalties.length < 3
    );

    this.lastResolution = res;
    const actorSt = this.ensureStatLine(
      res.option.actorSlot,
      this.activeSituation.roleMode === 'USER_ATTACK' ? 'HOME' : 'HOME'
    );
    actorSt.duelsPlayed += 1;
    if (res.succeeded) actorSt.duelsWon += 1;

    // Drain burst stamina from both duel actors
    const burst = this.activeSituation.isShortHanded ? -4.8 : -3.2;
    this.adjustPlayerStamina('HOME', res.option.actorSlot, burst - res.option.extraUserStaminaCost);
    this.adjustPlayerStamina('AWAY', res.option.opponentSlot, -3.0 - res.option.extraOppStaminaCost);
    this.syncLineEnergies('HOME');
    this.syncLineEnergies('AWAY');

    // Launch live physical execution on the 2D ice!
    const c = res.option.corridor;
    const isUserAttack = this.activeSituation.roleMode === 'USER_ATTACK';
    const goalSide: 'HOME' | 'AWAY' = isUserAttack ? 'AWAY' : 'HOME';
    const netX = goalSide === 'AWAY' ? GOAL_LINE_X : -GOAL_LINE_X;
    const intoNetX = goalSide === 'AWAY' ? GOAL_LINE_X + 0.62 : -GOAL_LINE_X - 0.62;
    const goalieEnt = goalSide === 'AWAY' ? this.awayGoalie : this.homeGoalie;
    const isGoalOutcome = res.outcomeKind === 'GOAL_HOME' || res.outcomeKind === 'GOAL_AWAY';
    const isPass =
      res.outcomeKind === 'PASS_COMPLETED_PHASE2' || res.outcomeKind === 'PASS_INTERCEPTED';

    const actorEnt = this.findSkaterById(res.option.actorEntityId);
    const oppEnt =
      this.findSkaterById(res.option.opponentEntityId ?? null) ??
      (isUserAttack ? this.awaySkaters[0] : this.awaySkaters[0]);

    let execMode: PendingExecutionState['execMode'] = 'DIRECT_SHOT';
    let shotReleaseSec = 0;
    let shotReleased = false;
    let durationSec = 0.92;
    let shooterEntityId = actorEnt?.id ?? this.homeSkaters[0]?.id ?? '';
    let tipperEntityId: string | undefined;
    let fromX = this.puck.x;
    let fromY = this.puck.y;
    let midX: number | undefined;
    let midY: number | undefined;
    let targetX = c.toX;
    let targetY = c.toY;

    if (isPass && actorEnt) {
      execMode = 'PASS';
      fromX = actorEnt.x;
      fromY = actorEnt.y;
      targetX =
        res.outcomeKind === 'PASS_INTERCEPTED' && c.interceptorPos
          ? c.interceptorPos.x
          : c.toX;
      targetY =
        res.outcomeKind === 'PASS_INTERCEPTED' && c.interceptorPos
          ? c.interceptorPos.y
          : c.toY;
      this.puck.carrierId = null;
      this.puck.x = fromX;
      this.puck.y = fromY;
      this.puck.shotOriginX = fromX;
      this.puck.shotOriginY = fromY;
      const dx = targetX - fromX;
      const dy = targetY - fromY;
      const d = Math.max(0.5, Math.hypot(dx, dy));
      const spd = 18.0;
      this.puck.vx = (dx / d) * spd;
      this.puck.vy = (dy / d) * spd;
      this.puck.flightKind = 'PASS';
      this.puck.passTargetId = res.option.targetTeammateEntityId ?? null;
      shotReleased = true;
      durationSec = clamp(d / spd + 0.16, 0.5, 0.78);
      this.emitAudio({ type: 'SLAP', power: 'wrist' });
    } else if (
      isUserAttack &&
      res.option.actionType === 'TIP_OR_REBOUND' &&
      res.option.targetTeammateEntityId &&
      res.option.id === 'OPT_DUMP_TIP'
    ) {
      const pointEnt = this.findSkaterById(res.option.targetTeammateEntityId) ?? actorEnt;
      const tipperEnt = actorEnt;
      execMode = 'POINT_TIP';
      shooterEntityId = pointEnt?.id ?? shooterEntityId;
      tipperEntityId = tipperEnt?.id;
      fromX = pointEnt?.x ?? 11.5;
      fromY = pointEnt?.y ?? 0;
      midX = tipperEnt?.x ?? GOAL_LINE_X - 2.6;
      midY = tipperEnt?.y ?? 0;
      targetX = isGoalOutcome
        ? intoNetX
        : res.outcomeKind === 'POST_HIT'
        ? netX
        : res.outcomeKind === 'SHOT_BLOCKED'
        ? (c.interceptorPos?.x ?? (fromX + midX) * 0.5)
        : goalieEnt.x - 0.25;
      targetY = isGoalOutcome
        ? clamp(c.toY, -0.75, 0.75)
        : res.outcomeKind === 'POST_HIT'
        ? (c.toY >= 0 ? 0.98 : -0.98)
        : res.outcomeKind === 'SHOT_BLOCKED'
        ? (c.interceptorPos?.y ?? 0)
        : goalieEnt.y;
      this.puck.carrierId = null;
      this.puck.x = fromX;
      this.puck.y = fromY;
      this.puck.shotOriginX = fromX;
      this.puck.shotOriginY = fromY;
      shotReleaseSec = 0.36;
      shotReleased = false;
      const dx = midX - fromX;
      const dy = midY - fromY;
      const d = Math.max(0.5, Math.hypot(dx, dy));
      const spd = d / shotReleaseSec;
      this.puck.vx = (dx / d) * spd;
      this.puck.vy = (dy / d) * spd;
      this.puck.flightKind = 'SHOT';
      durationSec = 0.98;
      this.emitAudio({ type: 'SLAP', power: 'slap' });
    } else if (isUserAttack && res.option.actionType === 'DEKE' && actorEnt) {
      execMode = 'DEKE_AND_SHOOT';
      shooterEntityId = actorEnt.id;
      shotReleaseSec = 0.42;
      shotReleased = false;
      fromX = actorEnt.x;
      fromY = actorEnt.y;
      const sideCut = actorEnt.y >= 0 ? -1.1 : 1.1;
      actorEnt.targetX = GOAL_LINE_X - 2.3;
      actorEnt.targetY = sideCut;
      targetX = isGoalOutcome
        ? intoNetX
        : res.outcomeKind === 'POST_HIT'
        ? netX
        : goalieEnt.x - 0.25;
      targetY = isGoalOutcome
        ? (actorEnt.y >= 0 ? -0.55 : 0.55)
        : res.outcomeKind === 'POST_HIT'
        ? (actorEnt.y >= 0 ? -0.98 : 0.98)
        : goalieEnt.y;
      this.puck.shotOriginX = fromX;
      this.puck.shotOriginY = fromY;
      durationSec = 0.98;
    } else if (isUserAttack && actorEnt) {
      execMode = 'DIRECT_SHOT';
      shooterEntityId = actorEnt.id;
      fromX = actorEnt.x;
      fromY = actorEnt.y;
      targetX = isGoalOutcome
        ? intoNetX
        : res.outcomeKind === 'POST_HIT'
        ? netX
        : res.outcomeKind === 'SHOT_BLOCKED'
        ? (c.interceptorPos?.x ?? (oppEnt?.x ?? GOAL_LINE_X - 4.0))
        : goalieEnt.x - 0.25;
      targetY = isGoalOutcome
        ? clamp(c.toY, -0.78, 0.78)
        : res.outcomeKind === 'POST_HIT'
        ? (c.toY >= 0 ? 0.98 : -0.98)
        : res.outcomeKind === 'SHOT_BLOCKED'
        ? (c.interceptorPos?.y ?? (oppEnt?.y ?? 0))
        : goalieEnt.y;
      this.puck.carrierId = null;
      this.puck.x = fromX;
      this.puck.y = fromY;
      this.puck.shotOriginX = fromX;
      this.puck.shotOriginY = fromY;
      const dx = targetX - fromX;
      const dy = targetY - fromY;
      const d = Math.max(0.5, Math.hypot(dx, dy));
      const spd = 18.5;
      this.puck.vx = (dx / d) * spd;
      this.puck.vy = (dy / d) * spd;
      this.puck.flightKind = 'SHOT';
      shotReleased = true;
      durationSec = clamp(d / spd + 0.34, 0.74, 1.08);
      this.emitAudio({
        type: 'SLAP',
        power: res.option.id.includes('BOMB') || res.option.id.includes('ONETIMER') ? 'slap' : 'wrist',
      });
    } else if (
      !isUserAttack &&
      (res.outcomeKind === 'DEFENSE_BIG_HIT' ||
        res.outcomeKind === 'PENALTY_COMMITTED_PK' ||
        (res.outcomeKind === 'DEFENSE_STOP_CLEAN' &&
          (res.option.actionType === 'DEF_HIT' || res.option.actionType === 'DEF_POKE')))
    ) {
      execMode = 'DEF_CONTACT';
      shooterEntityId = oppEnt?.id ?? '';
      if (actorEnt && oppEnt) {
        actorEnt.targetX = oppEnt.x;
        actorEnt.targetY = oppEnt.y;
      }
      targetX = oppEnt?.x ?? c.toX;
      targetY = oppEnt?.y ?? c.toY;
      durationSec = 0.68;
    } else {
      // Defensive / Goalie outcome where a shot visibly flies toward HOME net!
      const awayShooter =
        this.findSkaterById(res.option.opponentEntityId ?? null) ??
        this.awaySkaters.find((s) => s.slot.template.id === this.activeSituation?.opponentInsight.opponentSlot.template.id) ??
        this.awaySkaters[0];
      execMode = 'DIRECT_SHOT';
      shooterEntityId = awayShooter?.id ?? '';
      fromX = awayShooter?.x ?? -16.0;
      fromY = awayShooter?.y ?? 0;
      const delayedForSidestep =
        res.option.actionType === 'DEF_HIT' || res.option.actionType === 'DEF_POKE';
      shotReleaseSec = delayedForSidestep ? 0.28 : 0;
      targetX = isGoalOutcome
        ? intoNetX
        : res.outcomeKind === 'SHOT_BLOCKED'
        ? (actorEnt?.x ?? -20.5)
        : goalieEnt.x + 0.25;
      targetY = isGoalOutcome
        ? clamp(c.toY, -0.78, 0.78)
        : res.outcomeKind === 'SHOT_BLOCKED'
        ? (actorEnt?.y ?? 0)
        : goalieEnt.y;
      this.puck.shotOriginX = fromX;
      this.puck.shotOriginY = fromY;

      if (shotReleaseSec === 0) {
        this.puck.carrierId = null;
        this.puck.x = fromX;
        this.puck.y = fromY;
        const dx = targetX - fromX;
        const dy = targetY - fromY;
        const d = Math.max(0.5, Math.hypot(dx, dy));
        const spd = 18.5;
        this.puck.vx = (dx / d) * spd;
        this.puck.vy = (dy / d) * spd;
        this.puck.flightKind = 'SHOT';
        shotReleased = true;
        durationSec = clamp(d / spd + 0.34, 0.74, 1.08);
        this.emitAudio({ type: 'SLAP', power: 'wrist' });
      } else {
        shotReleased = false;
        const d = Math.max(0.5, Math.hypot(targetX - fromX, targetY - fromY));
        durationSec = clamp(shotReleaseSec + d / 18.5 + 0.34, 0.88, 1.22);
      }
    }

    this.pendingExecution = {
      situation: this.activeSituation,
      resolution: res,
      execMode,
      elapsedSec: 0,
      durationSec,
      shotReleaseSec,
      shotReleased,
      impactFired: false,
      shooterEntityId,
      tipperEntityId,
      goalSide,
      fromX,
      fromY,
      midX,
      midY,
      targetX,
      targetY,
    };
    this.activeSituation = null;
    this.phase = 'SITUATION_EXECUTION';
    return res;
  }

  private finalizeSituationExecution(exec: PendingExecutionState): void {
    const { situation, resolution: res } = exec;
    const opt = res.option;
    const pIdx = Math.min(3, this.period - 1);
    const timeStr = formatClockAsc(this.clockSec);
    const cumTimeStr = formatCumulativeClock(this.period, this.clockSec);

    switch (res.outcomeKind) {
      case 'PASS_COMPLETED_PHASE2': {
        const receiver =
          this.findSkaterById(res.nextActorEntityId ?? null) ??
          this.homeSkaters[0];
        if (receiver) {
          this.givePuckToSkater(receiver, opt.actorSlot);
          this.awayGoalie.lateralStress = 0.92;
          this.impactRings.push({
            x: receiver.x,
            y: receiver.y,
            color: '#38bdf8',
            ageSec: 0,
            maxAgeSec: 0.45,
            maxRadius: 1.9,
          });
          this.openInteractiveSituation('PHASE2_ONETIMER_FINISH', receiver.id, {
            phase: 2,
            chainedFromPasserSlot: opt.actorSlot,
            chainedPositionBonus: res.chainedBonusForPhase2 ?? 5,
          });
          return;
        }
        this.phase = 'LIVE_PLAY';
        return;
      }

      case 'PASS_INTERCEPTED': {
        const interceptor =
          this.findSkaterById(opt.opponentEntityId ?? null) ?? this.awaySkaters[0];
        this.emitAudio({ type: 'SLAP', power: 'wrist' });
        if (interceptor) {
          this.impactRings.push({
            x: interceptor.x,
            y: interceptor.y,
            color: '#f43f5e',
            ageSec: 0,
            maxAgeSec: 0.5,
            maxRadius: 2.0,
          });
          this.givePuckToSkater(interceptor, null);
        }
        this.shiftMomentum(-4);
        this.pushEvent({
          period: this.period,
          timeStr,
          cumTimeStr,
          teamSide: 'AWAY',
          kind: 'BLOCK',
          importance: 'DETAIL',
          headline: `Vypíchnutá přihrávka! ${opt.opponentSlot.template.lastName} přečetl pas ${opt.actorSlot.template.lastName}`,
          detail: 'Soupeř vložil hůl do přihrávkového koridoru a otáčí hru do protiútoku!',
          duelBadge: res.duelBadge,
        });
        this.phase = 'LIVE_PLAY';
        this.actionDecisionTimerSec = 0.45;
        return;
      }

      case 'GOAL_HOME': {
        const scorer = res.scorerSlot ?? opt.actorSlot;
        const a1 = res.assist1Slot ?? this.puck.prevAssistSlot;
        const a2 =
          a1 && this.puck.secondAssistSlot && this.puck.secondAssistSlot.template.id !== a1.template.id
            ? this.puck.secondAssistSlot
            : null;
        this.homeStats.shots += 1;
        this.homeStats.periodShots[pIdx] += 1;
        this.ensureStatLine(scorer, 'HOME').shots += 1;
        if (!this.awayGoalie.isOffIce) {
          this.ensureStatLine(this.awayGoalie.slot, 'AWAY').shotsAgainst += 1;
        }
        this.recordGoal(
          'HOME',
          scorer,
          a1,
          a2,
          res.goalMethod ?? 'WRIST',
          `${situation.title} · ${opt.label}`,
          res.duelBadge
        );
        return;
      }

      case 'GOAL_AWAY': {
        const scorer = res.scorerSlot ?? opt.opponentSlot;
        const a1 = this.awaySkaters.find((s) => s.slot.template.id !== scorer.template.id)?.slot ?? null;
        this.awayStats.shots += 1;
        this.awayStats.periodShots[pIdx] += 1;
        this.ensureStatLine(scorer, 'AWAY').shots += 1;
        if (!this.homeGoalie.isOffIce) {
          this.ensureStatLine(this.homeGoalie.slot, 'HOME').shotsAgainst += 1;
        }
        this.recordGoal(
          'AWAY',
          scorer,
          a1,
          null,
          res.goalMethod ?? 'WRIST',
          `${opt.opponentSlot.template.lastName} překonal obranu`,
          res.duelBadge
        );
        return;
      }

      case 'POST_HIT': {
        this.emitAudio({ type: 'POST' });
        this.cameraShake = 0.35;
        this.homeStats.postsHit += 1;
        this.homeStats.shotsWide += 1;
        const shSt = this.ensureStatLine(opt.actorSlot, 'HOME');
        shSt.postsHit += 1;
        shSt.shotsWide += 1;
        const txt = formatPostHitText(
          opt.actorSlot.template.fullName,
          this.awayGoalie.slot.template.lastName,
          Math.random() < 0.35
        );
        this.pushEvent({
          period: this.period,
          timeStr,
          cumTimeStr,
          teamSide: 'HOME',
          kind: 'POST_HIT',
          importance: 'IMPORTANT',
          headline: txt.headline,
          detail: `${txt.detail} (${opt.label})`,
          duelBadge: res.duelBadge,
        });
        this.impactRings.push({
          x: GOAL_LINE_X,
          y: 0.9,
          color: '#fbbf24',
          ageSec: 0,
          maxAgeSec: 0.65,
          maxRadius: 2.6,
        });
        // Puck ricochets live into corner — play continues seamlessly!
        this.puck.carrierId = null;
        this.puck.flightKind = 'REBOUND';
        this.puck.x = GOAL_LINE_X - 0.6;
        this.puck.y = 0.95;
        this.puck.vx = -6.5;
        this.puck.vy = (Math.random() < 0.5 ? 1 : -1) * 8.5;
        this.phase = 'LIVE_PLAY';
        return;
      }

      case 'GOALIE_SAVE_REBOUND': {
        this.emitAudio({ type: 'SAVE' });
        this.homeStats.shots += 1;
        this.homeStats.periodShots[pIdx] += 1;
        this.ensureStatLine(opt.actorSlot, 'HOME').shots += 1;
        const gSt = this.ensureStatLine(this.awayGoalie.slot, 'AWAY');
        gSt.shotsAgainst += 1;
        gSt.saves += 1;
        gSt.reboundSaves += 1;
        this.awayGoalie.butterflySec = 1.1;

        if (res.nextPhaseSituationKind === 'PHASE2_CREASE_REBOUND') {
          const rebSkater =
            this.findSkaterById(res.nextActorEntityId ?? null) ??
            this.homeSkaters[0];
          if (rebSkater) {
            rebSkater.x = clamp(GOAL_LINE_X - 2.3, 18, 24.4);
            rebSkater.y = clamp(rebSkater.y, -2.2, 2.2);
            this.givePuckToSkater(rebSkater, res.assist1Slot ?? opt.actorSlot);
            this.homeStats.reboundChances += 1;
            this.openInteractiveSituation('PHASE2_CREASE_REBOUND', rebSkater.id, {
              phase: 2,
              chainedFromPasserSlot: res.assist1Slot ?? opt.actorSlot,
              chainedPositionBonus: res.chainedBonusForPhase2 ?? 4,
            });
            return;
          }
        }

        // Otherwise rebound kicked to corner — continuous play!
        const txt = formatShotSaveText(
          opt.actorSlot.template.lastName,
          this.awayGoalie.slot.template.lastName,
          false
        );
        this.pushEvent({
          period: this.period,
          timeStr,
          cumTimeStr,
          teamSide: 'AWAY',
          kind: 'SAVE',
          importance: 'IMPORTANT',
          headline: txt.headline,
          detail: txt.detail,
          duelBadge: res.duelBadge,
        });
        this.puck.carrierId = null;
        this.puck.flightKind = 'REBOUND';
        this.puck.x = GOAL_LINE_X - 1.4;
        this.puck.y = this.awayGoalie.y;
        this.puck.vx = -5.5;
        this.puck.vy = (this.awayGoalie.y >= 0 ? 1 : -1) * 7.8;
        this.phase = 'LIVE_PLAY';
        return;
      }

      case 'GOALIE_SAVE_FREEZE': {
        this.emitAudio({ type: 'SAVE' });
        const isUserAttack = situation.roleMode === 'USER_ATTACK';
        const attStats = isUserAttack ? this.homeStats : this.awayStats;
        const goalieEnt = isUserAttack ? this.awayGoalie : this.homeGoalie;
        const goalieSide = isUserAttack ? 'AWAY' : 'HOME';
        const shooterSlot = isUserAttack ? opt.actorSlot : opt.opponentSlot;

        attStats.shots += 1;
        attStats.periodShots[pIdx] += 1;
        this.ensureStatLine(shooterSlot, isUserAttack ? 'HOME' : 'AWAY').shots += 1;
        const gSt = this.ensureStatLine(goalieEnt.slot, goalieSide);
        gSt.shotsAgainst += 1;
        gSt.saves += 1;
        goalieEnt.butterflySec = 1.2;

        const txt = formatShotSaveText(
          shooterSlot.template.lastName,
          goalieEnt.slot.template.lastName,
          true
        );
        this.pushEvent({
          period: this.period,
          timeStr,
          cumTimeStr,
          teamSide: goalieSide,
          kind: 'SAVE',
          importance: 'IMPORTANT',
          headline: txt.headline,
          detail: txt.detail,
          duelBadge: res.duelBadge,
        });
        this.shiftMomentum(isUserAttack ? -3 : 7);

        const refY = Math.abs(this.puck.shotOriginY) > 0.4 ? this.puck.shotOriginY : this.puck.y;
        const spot: FaceoffSpotId = isUserAttack
          ? refY < 0
            ? 'AWAY_TOP'
            : 'AWAY_BOT'
          : refY < 0
          ? 'HOME_TOP'
          : 'HOME_BOT';
        this.triggerWhistleStoppage(spot, 'BRANKÁŘ DRŽÍ PUK');
        return;
      }

      case 'SHOT_BLOCKED': {
        this.emitAudio({ type: 'HIT', heavy: false });
        const isUserBlocking = situation.roleMode !== 'USER_ATTACK';
        const defSide: 'HOME' | 'AWAY' = isUserBlocking ? 'HOME' : 'AWAY';
        const blockerSlot = isUserBlocking ? opt.actorSlot : opt.opponentSlot;
        const blockerEnt = this.findSkaterById(
          isUserBlocking ? opt.actorEntityId : opt.opponentEntityId ?? null
        );
        const defStats = defSide === 'HOME' ? this.homeStats : this.awayStats;
        defStats.blockedShots += 1;
        defStats.periodBlocks[pIdx] += 1;
        this.ensureStatLine(blockerSlot, defSide).blocks += 1;
        if (blockerEnt) {
          blockerEnt.recoverySec = 0.85;
          this.impactRings.push({
            x: blockerEnt.x,
            y: blockerEnt.y,
            color: '#10b981',
            ageSec: 0,
            maxAgeSec: 0.5,
            maxRadius: 2.1,
          });
        }
        this.shiftMomentum(isUserBlocking ? 6 : -3);
        this.pushEvent({
          period: this.period,
          timeStr,
          cumTimeStr,
          teamSide: defSide,
          kind: 'BLOCK',
          importance: 'IMPORTANT',
          headline: `Obětavý blok! ${blockerSlot.template.fullName} padl do střely!`,
          detail: 'Puk se odrazil od chráničů mimo nebezpečný prostor.',
          duelBadge: res.duelBadge,
        });
        if (Math.random() < 0.18) {
          const defTeam = defSide === 'HOME' ? this.homeTeam : this.awayTeam;
          const stopTxt = formatStoppageText('BLOCKED_NETTING', defTeam.name);
          this.pushEvent({
            period: this.period,
            timeStr,
            cumTimeStr,
            teamSide: defSide,
            kind: 'STOPPAGE',
            importance: 'DETAIL',
            headline: stopTxt.headline,
            detail: stopTxt.detail,
          });
          const inDefZone =
            defSide === 'AWAY' ? this.puck.x > BLUE_LINE_X : this.puck.x < -BLUE_LINE_X;
          const spot: FaceoffSpotId = inDefZone
            ? defSide === 'AWAY'
              ? this.puck.y < 0
                ? 'AWAY_TOP'
                : 'AWAY_BOT'
              : this.puck.y < 0
              ? 'HOME_TOP'
              : 'HOME_BOT'
            : this.pickNearestNeutralSpot(this.puck.x, this.puck.y);
          this.triggerWhistleStoppage(spot, 'PUK V HLEDIŠTI');
          return;
        }
        this.puck.carrierId = null;
        this.puck.flightKind = 'LOOSE';
        this.puck.vx = isUserBlocking ? 7.5 : -7.5;
        this.puck.vy = (Math.random() - 0.5) * 9.0;
        this.phase = 'LIVE_PLAY';
        return;
      }

      case 'DEFENSE_BIG_HIT': {
        this.emitAudio({ type: 'HIT', heavy: true });
        this.cameraShake = 0.48;
        this.homeStats.hits += 1;
        this.homeStats.periodHits[pIdx] += 1;
        this.ensureStatLine(opt.actorSlot, 'HOME').hits += 1;
        const victim = this.findSkaterById(opt.opponentEntityId ?? null);
        const hitter = this.findSkaterById(opt.actorEntityId);
        if (victim) {
          victim.recoverySec = 1.25;
          this.spawnIceSpray(victim.x, victim.y, 14, '#e2e8f0');
          this.impactRings.push({
            x: victim.x,
            y: victim.y,
            color: '#f59e0b',
            ageSec: 0,
            maxAgeSec: 0.6,
            maxRadius: 2.6,
          });
        }
        if (hitter) {
          this.givePuckToSkater(hitter, null);
        }
        this.shiftMomentum(8);
        this.pushEvent({
          period: this.period,
          timeStr,
          cumTimeStr,
          teamSide: 'HOME',
          kind: 'HIT',
          importance: 'IMPORTANT',
          headline: `Drtivý hit! ${opt.actorSlot.template.fullName} smetl ${opt.opponentSlot.template.lastName}!`,
          detail: 'Čistým bodyčekem zastavil útok soupeře a vybojoval puk pro protiútok!',
          duelBadge: res.duelBadge,
        });
        this.phase = 'LIVE_PLAY';
        return;
      }

      case 'DEFENSE_STOP_CLEAN': {
        this.emitAudio({ type: 'SLAP', power: 'wrist' });
        const defender = this.findSkaterById(opt.actorEntityId) ?? this.homeSkaters[0];
        if (defender && opt.actorSlot.template.position !== 'G') {
          this.givePuckToSkater(defender, null);
        } else {
          // Goalie deflected puck safely to our defenseman!
          this.ensureStatLine(this.homeGoalie.slot, 'HOME').shotsAgainst += 1;
          this.ensureStatLine(this.homeGoalie.slot, 'HOME').saves += 1;
          this.awayStats.shots += 1;
          this.awayStats.periodShots[pIdx] += 1;
          const dMan = this.homeSkaters.find((s) => s.roleOnIce === 'LD' || s.roleOnIce === 'RD') ?? this.homeSkaters[0];
          if (dMan) this.givePuckToSkater(dMan, null);
        }
        this.shiftMomentum(7);
        this.pushEvent({
          period: this.period,
          timeStr,
          cumTimeStr,
          teamSide: 'HOME',
          kind: opt.actorSlot.template.position === 'G' ? 'SAVE' : 'BLOCK',
          importance: 'IMPORTANT',
          headline:
            opt.actorSlot.template.position === 'G'
              ? `Skvělý zákrok! ${this.homeGoalie.slot.template.fullName} podržel tým!`
              : `Čisté odebrání puku! ${opt.actorSlot.template.fullName} zastavil ${opt.opponentSlot.template.lastName}!`,
          detail: 'Obrana získala kotouč pod kontrolu a zakládá rychlý protiútok.',
          duelBadge: res.duelBadge,
        });
        this.phase = 'LIVE_PLAY';
        return;
      }

      case 'DEFENSE_PASS_DENIED_PHASE2': {
        const oppShooter =
          this.findSkaterById(opt.opponentEntityId ?? null) ?? this.awaySkaters[0];
        if (oppShooter) {
          this.givePuckToSkater(oppShooter, null);
          this.openInteractiveSituation('GOALIE_CRISIS_SAVE', this.homeGoalie.id, {
            phase: 2,
            opponentActorEntityId: oppShooter.id,
            chainedPositionBonus: res.chainedBonusForPhase2 ?? 4,
          });
          return;
        }
        this.phase = 'LIVE_PLAY';
        return;
      }

      case 'PENALTY_DRAWN_PP': {
        const offender =
          this.awaySkaters.find((s) => s.roleOnIce === 'LD' || s.roleOnIce === 'RD')?.slot ??
          this.awayTeam.lines[0].ld;
        this.issueMinorPenalty('AWAY', offender, 'hákování', res.duelBadge);
        this.triggerWhistleStoppage(
          this.pickPenaltyFaceoffSpot('AWAY', this.puck.shotOriginY || this.puck.y),
          'VYLOUČENÍ'
        );
        return;
      }

      case 'PENALTY_COMMITTED_PK': {
        this.issueMinorPenalty('HOME', opt.actorSlot, 'podražení', res.duelBadge);
        this.triggerWhistleStoppage(
          this.pickPenaltyFaceoffSpot('HOME', this.puck.shotOriginY || this.puck.y),
          'VYLOUČENÍ'
        );
        return;
      }
    }
  }

  private issueMinorPenalty(
    offendingSide: 'HOME' | 'AWAY',
    offender: MatchRosterSlot,
    reason: string,
    duelBadge?: string
  ): void {
    const pIdx = Math.min(3, this.period - 1);
    const offStats = offendingSide === 'HOME' ? this.homeStats : this.awayStats;
    const oppStats = offendingSide === 'HOME' ? this.awayStats : this.homeStats;
    const offTeam = offendingSide === 'HOME' ? this.homeTeam : this.awayTeam;

    this.activePenalties.push({
      id: `pen2d-${this.penCounter++}`,
      side: offendingSide,
      player: offender,
      remainingSec: 120,
      totalSec: 120,
      isMajor: false,
      isDoubleMinor: false,
      isCoincidental: false,
      reason,
    });

    offStats.penaltyMinutes += 2;
    offStats.periodPIM[pIdx] += 2;
    oppStats.powerPlays += 1;
    this.ensureStatLine(offender, offendingSide).pim += 2;
    this.shiftMomentum(offendingSide === 'HOME' ? -7 : 7);

    const txt = formatPenaltyText('MINOR', offTeam.name, offender.template.fullName, reason);
    this.pushEvent({
      period: this.period,
      timeStr: formatClockAsc(this.clockSec),
      cumTimeStr: formatCumulativeClock(this.period, this.clockSec),
      teamSide: offendingSide,
      kind: 'PENALTY',
      importance: 'PENALTY',
      headline: txt.headline,
      detail: txt.detail,
      duelBadge,
    });
  }

  private commitDelayedPenalty(): void {
    if (!this.delayedPenalty) return;
    const dp = this.delayedPenalty;
    this.delayedPenalty = null;
    this.issueMinorPenalty(dp.offendingSide, dp.offender, dp.reason);
    this.triggerWhistleStoppage(
      this.pickPenaltyFaceoffSpot(dp.offendingSide, this.puck.y),
      'VYLOUČENÍ'
    );
  }

  private triggerWhistleStoppage(spot: FaceoffSpotId, bannerLabel?: string): void {
    this.emitAudio({ type: 'WHISTLE', style: 'stoppage' });
    this.nextStoppageSpot = spot;
    this.activeStoppageBanner = {
      label: bannerLabel ?? 'PŘERUŠENÍ HRY',
      spotLabel: this.getFaceoffSpotLabelCs(spot),
    };
    this.phase = 'STOPPAGE_WHISTLE';
    this.phaseTimerSec = 1.05;
    this.puck.carrierId = null;
    this.puck.vx = 0;
    this.puck.vy = 0;

    // Organic mid-period media rest (at most 1 per reg period, never after icing)
    const pIdx = Math.min(2, this.period - 1);
    if (
      this.period <= 3 &&
      !this.icingLock.HOME &&
      !this.icingLock.AWAY &&
      this.commercialBreaksUsed[pIdx] < 1 &&
      this.clockSec > 520 &&
      this.clockSec < 820 &&
      Math.random() < 0.45
    ) {
      this.commercialBreaksUsed[pIdx] += 1;
      for (const [side, team] of [
        ['HOME', this.homeTeam],
        ['AWAY', this.awayTeam],
      ] as const) {
        for (const l of team.lines) {
          for (const sk of [l.lw, l.c, l.rw, l.ld, l.rd]) {
            this.adjustPlayerStamina(side, sk, 9);
          }
        }
        this.syncLineEnergies(side);
      }
      const txt = formatStoppageText('COMMERCIAL', this.homeTeam.name);
      this.pushEvent({
        period: this.period,
        timeStr: formatClockAsc(this.clockSec),
        cumTimeStr: formatCumulativeClock(this.period, this.clockSec),
        teamSide: 'HOME',
        kind: 'STOPPAGE',
        importance: 'DETAIL',
        headline: txt.headline,
        detail: txt.detail,
      });
    }
  }

  private maybeTriggerInjuryStoppage(
    victim: SimSkaterEntity,
    causeLabel: string,
    baseProb: number
  ): boolean {
    if (this.matchInjuryCount >= 2) return false;
    const isFatigued = victim.stamina < 42;
    if (Math.random() >= baseProb * (isFatigued ? 1.6 : 1.0)) return false;

    this.matchInjuryCount += 1;
    const vSt = this.ensureStatLine(victim.slot, victim.side);
    const vTeam = victim.side === 'HOME' ? this.homeTeam : this.awayTeam;
    const cumSec = this.getCumulativeGameSec();
    const timeStr = formatClockAsc(this.clockSec);
    const cumTimeStr = formatCumulativeClock(this.period, this.clockSec);
    const roll = Math.random();

    if (roll < 0.55) {
      // Minor: temporary locker-room treatment with live in-match return
      this.tempInjuries.push({
        key: `${victim.side}:${victim.slot.template.id}`,
        playerId: victim.slot.template.id,
        side: victim.side,
        slot: victim.slot,
        returnAtCumSec: cumSec + 240 + Math.random() * 320,
      });
      vSt.injuryOccurred = {
        status: 'SHAKEN',
        games: 1,
        note: 'Otřesen po souboji — po ošetření se vrátil do hry',
      };
      this.pushEvent({
        period: this.period,
        timeStr,
        cumTimeStr,
        teamSide: victim.side,
        kind: 'INJURY',
        importance: 'IMPORTANT',
        headline: `Otřesený ${victim.slot.template.fullName} zamířil s lékařem do kabiny (návrat do hry je možný)`,
        detail: `${causeLabel}. Tým musí dočasně hrát bez něj.`,
      });
    } else if (roll < 0.88) {
      // Moderate: out for rest of match + 1-2 games
      const games = 1 + Math.floor(Math.random() * 2);
      vSt.injuryOccurred = {
        status: 'INJURED',
        games,
        note: `${causeLabel} (chybí ${games} záp.)`,
      };
      this.pushEvent({
        period: this.period,
        timeStr,
        cumTimeStr,
        teamSide: victim.side,
        kind: 'INJURY',
        importance: 'IMPORTANT',
        headline: `Zranění! ${victim.slot.template.fullName} dnešní utkání nedohraje (chybí ${games} záp.)`,
        detail: `${causeLabel}. Lékařské vyšetření potvrdilo výpadek na ${games} utkání.`,
      });
    } else {
      // Serious: out for rest of match + 3-5 games
      const games = 3 + Math.floor(Math.random() * 3);
      vSt.injuryOccurred = {
        status: 'INJURED',
        games,
        note: `${causeLabel} (vážnější, chybí ${games} záp.)`,
      };
      this.pushEvent({
        period: this.period,
        timeStr,
        cumTimeStr,
        teamSide: victim.side,
        kind: 'INJURY',
        importance: 'IMPORTANT',
        headline: `Vážnější zranění! ${victim.slot.template.fullName} odkulhal do kabin (mimo hru ${games} záp.)`,
        detail: `${causeLabel}. Hráče čeká delší rekonvalescence.`,
      });
    }

    const stopTxt = formatStoppageText('INJURY_STOP', vTeam.name, victim.slot.template.lastName);
    this.pushEvent({
      period: this.period,
      timeStr,
      cumTimeStr,
      teamSide: victim.side,
      kind: 'STOPPAGE',
      importance: 'DETAIL',
      headline: stopTxt.headline,
      detail: stopTxt.detail,
    });

    const spot: FaceoffSpotId =
      this.puck.x > BLUE_LINE_X
        ? victim.side === 'HOME' && this.puck.lastTouchSide === 'HOME'
          ? this.puck.y < 0
            ? 'NEU_AWAY_TOP'
            : 'NEU_AWAY_BOT'
          : this.puck.y < 0
          ? 'AWAY_TOP'
          : 'AWAY_BOT'
        : this.puck.x < -BLUE_LINE_X
        ? victim.side === 'AWAY' && this.puck.lastTouchSide === 'AWAY'
          ? this.puck.y < 0
            ? 'NEU_HOME_TOP'
            : 'NEU_HOME_BOT'
          : this.puck.y < 0
          ? 'HOME_TOP'
          : 'HOME_BOT'
        : this.pickNearestNeutralSpot(this.puck.x, this.puck.y);
    this.triggerWhistleStoppage(spot, 'ZRANĚNÍ');
    return true;
  }

  private clearMinorPenaltyOnPPG(defendingSide: 'HOME' | 'AWAY'): void {
    const idx = this.activePenalties.findIndex(
      (p) => p.side === defendingSide && !p.isMajor && !p.isCoincidental
    );
    if (idx < 0) return;
    const pen = this.activePenalties[idx];
    if (pen.isDoubleMinor && pen.remainingSec > 120) {
      pen.remainingSec = 120;
      pen.isDoubleMinor = false;
    } else {
      this.activePenalties.splice(idx, 1);
    }
  }

  private recordGoal(
    side: 'HOME' | 'AWAY',
    scorer: MatchRosterSlot,
    a1: MatchRosterSlot | null | undefined,
    a2: MatchRosterSlot | null | undefined,
    gMethod: GoalMethod,
    methodLabel: string,
    duelBadge?: string
  ): void {
    const pIdx = Math.min(3, this.period - 1);
    const stats = side === 'HOME' ? this.homeStats : this.awayStats;
    const oppStats = side === 'HOME' ? this.awayStats : this.homeStats;
    const scoringTeam = side === 'HOME' ? this.homeTeam : this.awayTeam;
    const oppGoalie = side === 'HOME' ? this.awayGoalie : this.homeGoalie;
    const counts = this.getSkaterCounts(this.period === 4);
    const isPP = side === 'HOME' ? counts.homeHasPP : counts.awayHasPP;
    const isSH = side === 'HOME' ? counts.awayHasPP : counts.homeHasPP;
    const isEN = oppGoalie.isOffIce || (side === 'HOME' ? this.awayTeam.isGoaliePulled : this.homeTeam.isGoaliePulled);

    // If delayed penalty was pending against the team that just got scored on, cancel it!
    if (this.delayedPenalty && this.delayedPenalty.offendingSide !== side) {
      this.delayedPenalty = null;
    }

    stats.goals += 1;
    stats.periodGoals[pIdx] += 1;
    if (isPP) stats.powerPlayGoals += 1;
    if (isSH) stats.shortHandedGoals += 1;
    if (isEN) stats.emptyNetGoals += 1;
    if (gMethod === 'DEFLECTION') stats.deflectionGoals += 1;
    if (gMethod === 'REBOUND') stats.reboundGoals += 1;

    const sSt = this.ensureStatLine(scorer, side);
    sSt.goals += 1;
    if (isPP) sSt.ppGoals += 1;
    if (isSH) sSt.shGoals += 1;

    const validA1 = a1 && a1.template.id !== scorer.template.id ? a1 : null;
    const validA2 =
      a2 && a2.template.id !== scorer.template.id && (!validA1 || a2.template.id !== validA1.template.id)
        ? a2
        : null;
    if (validA1) this.ensureStatLine(validA1, side).assists += 1;
    if (validA2) this.ensureStatLine(validA2, side).assists += 1;

    if (!isEN) {
      this.ensureStatLine(oppGoalie.slot, side === 'HOME' ? 'AWAY' : 'HOME').goalsAgainst += 1;
    }

    const leadDiff = stats.goals - oppStats.goals;
    const key = `${side}:${scorer.template.id}`;
    if (leadDiff === 1) {
      if (side === 'HOME') this.homeGwgCandidateKey = key;
      else this.awayGwgCandidateKey = key;
    }
    this.lastGoalSide = side;
    this.lastScorerStatKey = key;

    // Authentic +/- on ice
    const scoringSkaters = side === 'HOME' ? this.homeSkaters : this.awaySkaters;
    const defendingSkaters = side === 'HOME' ? this.awaySkaters : this.homeSkaters;
    const plusPlayers = scoringSkaters.map((s) => s.slot.template.lastName);
    const minusPlayers = defendingSkaters.map((s) => s.slot.template.lastName);
    if (!isPP) {
      const defSide = side === 'HOME' ? 'AWAY' : 'HOME';
      for (const s of scoringSkaters) this.ensureStatLine(s.slot, side).plusMinus += 1;
      for (const s of defendingSkaters) this.ensureStatLine(s.slot, defSide).plusMinus -= 1;
    }

    if (isPP) this.clearMinorPenaltyOnPPG(side === 'HOME' ? 'AWAY' : 'HOME');
    this.shiftMomentum(side === 'HOME' ? 18 : -18);

    const gTxt = formatGoalText(
      scoringTeam.name,
      scorer.template.fullName,
      isEN ? 'PB' : counts.strengthForHome,
      methodLabel,
      validA1?.template.lastName,
      validA2?.template.lastName,
      isEN,
      this.period === 4
    );

    this.pushEvent({
      period: this.period,
      timeStr: formatClockAsc(this.clockSec),
      cumTimeStr: formatCumulativeClock(this.period, this.clockSec),
      teamSide: side,
      kind: 'GOAL',
      importance: 'GOAL',
      strengthBadge: isEN ? 'PB' : counts.strengthForHome,
      goalMethod: gMethod,
      isPowerPlay: isPP,
      isShortHanded: isSH,
      isEmptyNet: isEN,
      isClutch: this.period === 4 || (this.period === 3 && this.clockSec >= 980),
      plusPlayers,
      minusPlayers,
      headline: gTxt.headline,
      detail: gTxt.detail,
      duelBadge,
    });

    // Puck rests inside the net + goal horn + lamp + team celebration huddle!
    this.puck.carrierId = null;
    this.puck.vx = 0;
    this.puck.vy = 0;
    this.puck.x = side === 'HOME' ? GOAL_LINE_X + 0.65 : -GOAL_LINE_X - 0.65;
    this.puck.y = 0;
    this.goalLampSide = side === 'HOME' ? 'AWAY' : 'HOME';
    this.goalLampTimerSec = 2.4;
    this.cameraShake = 0.55;
    this.emitAudio({ type: 'GOAL_HORN', side });

    const huddleX = side === 'HOME' ? 18.0 : -18.0;
    const huddleY = -6.0;
    for (const sk of scoringSkaters) {
      sk.celebrateSec = 2.1;
      sk.targetX = huddleX + (Math.random() - 0.5) * 2.2;
      sk.targetY = huddleY + (Math.random() - 0.5) * 2.2;
    }

    // Sudden-death overtime winner ends match immediately after celebration!
    if (this.period === 4) {
      this.wentToOvertime = true;
    }
    this.phase = 'GOAL_CELEBRATION';
    this.phaseTimerSec = 2.1;
  }

  private spawnIceSpray(x: number, y: number, count = 8, color = '#f8fafc'): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.2 + Math.random() * 3.8;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        lifeSec: 0,
        maxLifeSec: 0.35 + Math.random() * 0.25,
        color,
        size: 1.4 + Math.random() * 1.8,
      });
    }
    if (this.particles.length > 90) {
      this.particles.splice(0, this.particles.length - 90);
    }
  }

  /**
   * Main continuous simulation step!
   * @param physDtSec Physical simulation delta in seconds (e.g. 0.016s * speedMultiplier at 60fps, or 0.08s in headless Quick Sim).
   * @param autoResolveSituations If true (AI Auto lock or headless Quick Sim), automatically picks & executes decisions!
   */
  public step(physDtSec: number, autoResolveSituations = false): void {
    if (this.phase === 'PERIOD_ENDED' || this.phase === 'MATCH_FINISHED' || this.phase === 'SHOOTOUT_READY') {
      return;
    }

    const dt = clamp(physDtSec, 0.001, 0.12);

    // Decay visual effects
    if (this.cameraShake > 0) this.cameraShake = Math.max(0, this.cameraShake - dt * 1.4);
    if (this.faceoffDropAnimSec > 0) this.faceoffDropAnimSec = Math.max(0, this.faceoffDropAnimSec - dt);
    if (this.goalLampTimerSec > 0) {
      this.goalLampTimerSec = Math.max(0, this.goalLampTimerSec - dt);
      if (this.goalLampTimerSec <= 0) this.goalLampSide = null;
    }
    this.particles = this.particles.filter((p) => {
      p.lifeSec += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
      return p.lifeSec < p.maxLifeSec;
    });
    this.impactRings = this.impactRings.filter((r) => {
      r.ageSec += dt;
      return r.ageSec < r.maxAgeSec;
    });
    for (let i = this.scratches.length - 1; i >= 0; i--) {
      this.scratches[i].alpha -= dt * 0.018;
      if (this.scratches[i].alpha <= 0.02) this.scratches.splice(i, 1);
    }

    // Shootout live skating animation
    if (this.phase === 'SHOOTOUT_SKATING' && this.shootoutLiveRun) {
      this.stepShootoutSkating(dt);
      return;
    }

    // Interactive Bullet-Time Slow-Mo
    if (this.phase === 'SITUATION_SLOWMO') {
      if (autoResolveSituations) {
        this.situationLeadInSec = 0;
      } else if (this.situationLeadInSec > 0) {
        this.situationLeadInSec = Math.max(0, this.situationLeadInSec - dt);
      }
      const slowDt = this.situationLeadInSec > 0 ? dt * 0.16 : dt * 0.035;
      for (const sk of [...this.homeSkaters, ...this.awaySkaters]) {
        stepSkaterKinematics(sk, slowDt, true, this.puck.carrierId === sk.id);
      }
      stepGoalieKinematics(this.homeGoalie, this.puck, slowDt, true);
      stepGoalieKinematics(this.awayGoalie, this.puck, slowDt, true);
      this.syncCarriedPuck();

      if (autoResolveSituations && this.activeSituation) {
        this.aiDecisionDelaySec -= dt;
        if (this.aiDecisionDelaySec <= 0) {
          const pick = pickBestAiContextualOption(this.activeSituation);
          const shouldBoost =
            this.boostTokensLeft > 0 &&
            this.period >= 3 &&
            Math.abs(this.homeStats.goals - this.awayStats.goals) <= 1;
          this.submitSituationChoice(pick.id, shouldBoost);
        }
      }
      return;
    }

    // Dramatic Action Execution after card choice
    if (this.phase === 'SITUATION_EXECUTION' && this.pendingExecution) {
      const exec = this.pendingExecution;
      exec.elapsedSec += dt;
      for (const sk of [...this.homeSkaters, ...this.awaySkaters]) {
        stepSkaterKinematics(sk, dt * 0.85, false, this.puck.carrierId === sk.id);
      }
      stepGoalieKinematics(this.homeGoalie, this.puck, dt * 0.85, false);
      stepGoalieKinematics(this.awayGoalie, this.puck, dt * 0.85, false);

      const triggerImpactAtTarget = () => {
        if (exec.impactFired) return;
        exec.impactFired = true;
        this.puck.x = exec.targetX;
        this.puck.y = exec.targetY;
        const ok = exec.resolution.outcomeKind;
        const attDir = exec.goalSide === 'AWAY' ? 1 : -1;
        if (ok === 'GOAL_HOME' || ok === 'GOAL_AWAY') {
          this.puck.vx = 0;
          this.puck.vy = 0;
          this.goalLampSide = exec.goalSide;
          this.goalLampTimerSec = 2.6;
          this.cameraShake = 0.42;
          this.impactRings.push({
            x: exec.targetX,
            y: exec.targetY,
            color: ok === 'GOAL_HOME' ? '#10b981' : '#f43f5e',
            ageSec: 0,
            maxAgeSec: 0.65,
            maxRadius: 2.8,
          });
        } else if (ok === 'POST_HIT') {
          this.puck.vx = -attDir * 5.5;
          this.puck.vy = (exec.targetY >= 0 ? 1 : -1) * 7.0;
          this.emitAudio({ type: 'POST' });
          this.impactRings.push({
            x: exec.targetX,
            y: exec.targetY,
            color: '#fbbf24',
            ageSec: 0,
            maxAgeSec: 0.55,
            maxRadius: 2.4,
          });
        } else if (ok === 'SHOT_BLOCKED') {
          this.puck.vx = -attDir * 4.5;
          this.puck.vy = (exec.targetY >= 0 ? -1 : 1) * 6.0;
          this.impactRings.push({
            x: exec.targetX,
            y: exec.targetY,
            color: '#10b981',
            ageSec: 0,
            maxAgeSec: 0.45,
            maxRadius: 2.0,
          });
        } else if (ok === 'GOALIE_SAVE_FREEZE' || ok === 'GOALIE_SAVE_REBOUND' || (ok === 'DEFENSE_STOP_CLEAN' && exec.execMode === 'DIRECT_SHOT')) {
          const g = exec.goalSide === 'AWAY' ? this.awayGoalie : this.homeGoalie;
          g.butterflySec = 1.1;
          this.puck.vx = 0;
          this.puck.vy = 0;
          this.impactRings.push({
            x: exec.targetX,
            y: exec.targetY,
            color: '#38bdf8',
            ageSec: 0,
            maxAgeSec: 0.45,
            maxRadius: 1.9,
          });
        } else {
          this.puck.vx = 0;
          this.puck.vy = 0;
        }
      };

      // Handle delayed shot release (DEKE cut, sidestepped defender shot, or point deflection)
      if (!exec.shotReleased && exec.elapsedSec >= exec.shotReleaseSec) {
        exec.shotReleased = true;
        if (exec.execMode === 'POINT_TIP' && exec.midX !== undefined && exec.midY !== undefined) {
          this.impactRings.push({
            x: exec.midX,
            y: exec.midY,
            color: '#fbbf24',
            ageSec: 0,
            maxAgeSec: 0.45,
            maxRadius: 2.0,
          });
          this.puck.x = exec.midX;
          this.puck.y = exec.midY;
          const dx = exec.targetX - this.puck.x;
          const dy = exec.targetY - this.puck.y;
          const d = Math.max(0.4, Math.hypot(dx, dy));
          const spd = Math.max(12, d / 0.32);
          this.puck.vx = (dx / d) * spd;
          this.puck.vy = (dy / d) * spd;
          this.puck.flightKind = 'SHOT';
          this.emitAudio({ type: 'SLAP', power: 'wrist' });
        } else if (exec.execMode === 'DEKE_AND_SHOOT' || exec.execMode === 'DIRECT_SHOT') {
          const shooter = this.findSkaterById(exec.shooterEntityId);
          const sx = shooter ? shooter.x : exec.fromX;
          const sy = shooter ? shooter.y : exec.fromY;
          this.puck.carrierId = null;
          this.puck.x = sx;
          this.puck.y = sy;
          this.puck.shotOriginX = sx;
          this.puck.shotOriginY = sy;
          const dx = exec.targetX - sx;
          const dy = exec.targetY - sy;
          const d = Math.max(0.4, Math.hypot(dx, dy));
          const spd = 17.5;
          this.puck.vx = (dx / d) * spd;
          this.puck.vy = (dy / d) * spd;
          this.puck.flightKind = 'SHOT';
          this.emitAudio({ type: 'SLAP', power: 'wrist' });
        }
      }

      if (exec.execMode === 'DEKE_AND_SHOOT' && !exec.shotReleased) {
        this.syncCarriedPuck();
        this.updatePuckTrail(dt);
      } else if (exec.execMode === 'DEF_CONTACT') {
        this.syncCarriedPuck();
      } else if (this.puck.carrierId === null) {
        if (!exec.impactFired) {
          const remX = exec.targetX - this.puck.x;
          const remY = exec.targetY - this.puck.y;
          const remDist = Math.hypot(remX, remY);
          const stepX = this.puck.vx * dt;
          const stepY = this.puck.vy * dt;
          const stepDist = Math.hypot(stepX, stepY);
          if (exec.shotReleased && (remDist <= stepDist + 0.15 || remX * stepX + remY * stepY < 0)) {
            triggerImpactAtTarget();
          } else {
            this.puck.x += stepX;
            this.puck.y += stepY;
          }
        } else if (exec.resolution.outcomeKind === 'POST_HIT' || exec.resolution.outcomeKind === 'SHOT_BLOCKED') {
          this.puck.x += this.puck.vx * dt;
          this.puck.y += this.puck.vy * dt;
        }
        this.updatePuckTrail(dt);
      } else {
        this.syncCarriedPuck();
      }

      if (exec.elapsedSec >= exec.durationSec) {
        const done = this.pendingExecution;
        this.pendingExecution = null;
        this.finalizeSituationExecution(done);
      }
      return;
    }

    // Goal Celebration Huddle
    if (this.phase === 'GOAL_CELEBRATION') {
      this.phaseTimerSec -= dt;
      for (const sk of [...this.homeSkaters, ...this.awaySkaters]) {
        stepSkaterKinematics(sk, dt * 0.75, false, false);
      }
      if (this.phaseTimerSec <= 0) {
        if (this.period === 4 && this.homeStats.goals !== this.awayStats.goals) {
          this.phase = 'MATCH_FINISHED';
          return;
        }
        this.setupFaceoff('CENTER', false);
      }
      return;
    }

    // Whistle Stoppage Pause
    if (this.phase === 'STOPPAGE_WHISTLE') {
      this.phaseTimerSec -= dt;
      for (const sk of [...this.homeSkaters, ...this.awaySkaters]) {
        stepSkaterKinematics(sk, dt * 0.5, false, false);
      }
      if (this.phaseTimerSec <= 0) {
        this.setupFaceoff(this.nextStoppageSpot, false);
      }
      return;
    }

    // Faceoff Alignment & Puck Drop
    if (this.phase === 'FACEOFF_SETUP') {
      this.phaseTimerSec -= dt;
      for (const sk of [...this.homeSkaters, ...this.awaySkaters]) {
        const faceHeading = sk.side === 'HOME' ? 0 : Math.PI;
        if (this.phaseTimerSec <= 0.45) {
          sk.x = sk.targetX;
          sk.y = sk.targetY;
          sk.vx = 0;
          sk.vy = 0;
          sk.heading = faceHeading;
          sk.stickAngle = faceHeading;
        } else {
          stepSkaterKinematics(sk, dt * 2.35, false, false);
        }
      }
      stepGoalieKinematics(this.homeGoalie, this.puck, dt, false);
      stepGoalieKinematics(this.awayGoalie, this.puck, dt, false);
      if (this.phaseTimerSec <= 0) {
        this.resolveFaceoffDrop();
      }
      return;
    }

    // ================= LIVE_PLAY =================
    const clockRatio = this.period === 4 ? OT_CLOCK_PER_PHYS_SEC : REG_CLOCK_PER_PHYS_SEC;
    const gameDeltaSec = dt * clockRatio;
    const maxPeriodClock = this.period === 4 ? 300 : 1200;

    this.clockSec = Math.min(maxPeriodClock, this.clockSec + gameDeltaSec);
    this.shiftElapsedGameSec.HOME += gameDeltaSec;
    this.shiftElapsedGameSec.AWAY += gameDeltaSec;
    if (this.interactiveCooldownGameSec > 0) {
      this.interactiveCooldownGameSec = Math.max(0, this.interactiveCooldownGameSec - gameDeltaSec);
    }

    // 1. Tick active penalties & let returning skater jump back onto the ice!
    this.tickPenaltiesAndRosterCount(gameDeltaSec);

    // 2. Drain / recover individual Stamina & accumulate authentic TOI
    this.tickStaminaAndToi(gameDeltaSec);

    // 3. Check automatic AI late-game goalie pull or goalie swap
    this.checkAutomatedCoachMoves();

    // 4. Check on-the-fly line changes when shift exceeds ~48s and puck is safe
    this.checkOnTheFlyLineChanges();

    // 5. Assign tactical AI targets to all 10 skaters
    this.updateTacticalTargets();

    // 6. Advance skater & goalie kinematics
    const isClutch = this.period === 4 || (this.period === 3 && this.clockSec >= 980);
    for (const sk of [...this.homeSkaters, ...this.awaySkaters]) {
      const prevX = sk.x;
      const prevY = sk.y;
      const attDir: 1 | -1 = sk.side === 'HOME' ? 1 : -1;
      const holdBlueLine =
        sk.id !== this.puck.carrierId &&
        !sk.changingToSlot &&
        sk.id !== this.rushOffsideSlipId &&
        this.puck.x * attDir <= BLUE_LINE_X + 0.12 &&
        sk.x * attDir <= BLUE_LINE_X + 0.05
          ? attDir
          : null;
      const { sharpStopSpray } = stepSkaterKinematics(
        sk,
        dt,
        isClutch,
        this.puck.carrierId === sk.id,
        holdBlueLine
      );
      if (sharpStopSpray && Math.random() < 0.35) {
        this.spawnIceSpray(sk.x, sk.y, 5);
      }
      if (Math.hypot(sk.vx, sk.vy) > 4.2 && Math.random() < 0.28) {
        this.scratches.push({ x1: prevX, y1: prevY, x2: sk.x, y2: sk.y, alpha: 0.26 });
        if (this.scratches.length > 160) this.scratches.shift();
      }
      // Turnover abort: if opponent gains possession and changer is still far from bench & needed back
      if (sk.changingToSlot) {
        const door = BENCH_DOORS[sk.side];
        const carrier = this.findSkaterById(this.puck.carrierId);
        const possSide = carrier ? carrier.side : this.puck.lastTouchSide;
        if (possSide !== sk.side && dist2D(sk.x, sk.y, door.x, door.y) > 5.5) {
          const teamList = sk.side === 'HOME' ? this.homeSkaters : this.awaySkaters;
          const attDir = sk.side === 'HOME' ? 1 : -1;
          const activeDefsBack = teamList.filter(
            (t) =>
              t.id !== sk.id &&
              !t.changingToSlot &&
              t.recoverySec <= 0 &&
              t.x * attDir < this.puck.x * attDir
          ).length;
          if (activeDefsBack < 2) {
            sk.changingToSlot = null;
          }
        }
      }
      // Complete on-the-fly bench swap when skater reaches bench door!
      if (sk.changingToSlot) {
        const door = BENCH_DOORS[sk.side];
        if (dist2D(sk.x, sk.y, door.x, door.y) < 1.35) {
          const incoming = sk.changingToSlot;
          sk.slot = incoming;
          sk.id = `${sk.side}:${incoming.template.id}`;
          sk.stamina = this.getPlayerStamina(sk.side, incoming);
          sk.changingToSlot = null;
          this.ensureStatLine(incoming, sk.side).shifts += 1;
        }
      }
    }
    resolveSkaterSeparations([...this.homeSkaters, ...this.awaySkaters]);
    stepGoalieKinematics(this.homeGoalie, this.puck, dt, isClutch);
    stepGoalieKinematics(this.awayGoalie, this.puck, dt, isClutch);

    // 7. Step puck flight / carrier decisions / loose puck pickups / triggers!
    this.stepPuckAndDecisions(dt);

    // 8. Check Period End!
    if (this.clockSec >= maxPeriodClock && this.phase === 'LIVE_PLAY') {
      this.handlePeriodBuzzer();
    }
  }

  private tickPenaltiesAndRosterCount(gameDeltaSec: number): void {
    const expired: ActivePenalty[] = [];
    this.activePenalties = this.activePenalties.filter((pen) => {
      pen.remainingSec -= gameDeltaSec;
      if (pen.remainingSec <= 0) {
        expired.push(pen);
        return false;
      }
      return true;
    });

    for (const ex of expired) {
      const tName = ex.side === 'HOME' ? this.homeTeam.name : this.awayTeam.name;
      if (this.period === 4 && !ex.isCoincidental) {
        // Authentic NHL OT rule: penalty expiry during live 4v3 puts returning skater on ice for 4v4 until whistle!
        this.otCarryoverFourOnFour = true;
      }
      this.pushEvent({
        period: this.period,
        timeStr: formatClockAsc(this.clockSec),
        cumTimeStr: formatCumulativeClock(this.period, this.clockSec),
        teamSide: ex.side,
        kind: 'PENALTY_END',
        importance: 'DETAIL',
        headline: `${tName} v plném počtu`,
        detail: `${ex.player.template.lastName} naskakuje z trestné lavice přímo do hry!`,
      });
    }

    // Check temporary minor-injury returns after locker-room treatment
    if (this.tempInjuries.length > 0) {
      const cumSec = this.getCumulativeGameSec();
      const returned: typeof this.tempInjuries = [];
      this.tempInjuries = this.tempInjuries.filter((ti) => {
        if (cumSec >= ti.returnAtCumSec) {
          returned.push(ti);
          return false;
        }
        return true;
      });
      for (const r of returned) {
        this.pushEvent({
          period: this.period,
          timeStr: formatClockAsc(this.clockSec),
          cumTimeStr: formatCumulativeClock(this.period, this.clockSec),
          teamSide: r.side,
          kind: 'INJURY',
          importance: 'IMPORTANT',
          headline: `#${r.slot.template.number} ${r.slot.template.fullName} se po ošetření vrací na střídačku a pokračuje v zápase!`,
          detail: 'Lékaři dali hráči zelenou pro návrat do utkání.',
        });
      }
    }

    // Dynamically adjust on-ice skater count if extra attacker / returning penalty skater enters or leaves
    const counts = this.getSkaterCounts(this.period === 4);
    this.reconcileLiveSkaterCount('HOME', counts.homeSkaters);
    this.reconcileLiveSkaterCount('AWAY', counts.awaySkaters);
  }

  private reconcileLiveSkaterCount(side: 'HOME' | 'AWAY', targetCount: number): void {
    const list = side === 'HOME' ? this.homeSkaters : this.awaySkaters;
    const lineNum = side === 'HOME' ? this.activeHomeLineNum : this.activeAwayLineNum;

    while (list.length < targetCount) {
      const desired = this.selectDesiredUnitSlots(side, lineNum, targetCount);
      const nextSlot = desired.find(
        (d) => !list.some((e) => e.slot.template.id === d.template.id)
      );
      if (!nextSlot) break;
      const door = BENCH_DOORS[side];
      const assignedRoles = this.assignRolesToSlots([...list.map((x) => x.slot), nextSlot]);
      const role = assignedRoles[assignedRoles.length - 1]?.role ?? 'EXTRA';
      this.ensureStatLine(nextSlot, side).shifts += 1;
      list.push({
        id: `${side}:${nextSlot.template.id}`,
        side,
        slot: nextSlot,
        roleOnIce: role,
        x: door.x,
        y: door.y + 0.5,
        vx: 0,
        vy: 3.5,
        heading: Math.PI * 0.5,
        stickAngle: Math.PI * 0.5,
        targetX: 0,
        targetY: 0,
        stamina: this.getPlayerStamina(side, nextSlot),
        recoverySec: 0,
        celebrateSec: 0,
        changingToSlot: null,
        pickupCooldownSec: 0,
      });
    }

    if (list.length > targetCount) {
      // Remove non-carrier extra skater
      for (let i = list.length - 1; i >= 0 && list.length > targetCount; i--) {
        if (list[i].id !== this.puck.carrierId) {
          list.splice(i, 1);
        }
      }
    }
  }

  private tickStaminaAndToi(gameDeltaSec: number): void {
    const counts = this.getSkaterCounts(this.period === 4);
    const homeTacMult =
      (this.tactics.risk === 'HIGH_PRESSURE' ? 1.15 : this.tactics.risk === 'CAUTIOUS' ? 0.9 : 1.0) *
      (this.tactics.physical === 'HEAVY_HITS' ? 1.12 : 1.0);

    for (const [side, team, activeList] of [
      ['HOME', this.homeTeam, this.homeSkaters],
      ['AWAY', this.awayTeam, this.awaySkaters],
    ] as const) {
      const isPP = side === 'HOME' ? counts.homeHasPP : counts.awayHasPP;
      const isPK = side === 'HOME' ? counts.awayHasPP : counts.homeHasPP;
      const sitMult = isPK ? 1.72 : isPP ? 0.78 : this.period === 4 ? 1.3 : 1.04;
      const tacMult = side === 'HOME' ? homeTacMult : 1.0;

      const onIceSet = new Set(activeList.map((s) => s.slot.template.id));
      const seenBench = new Set<string>();

      for (const skEnt of activeList) {
        const slot = skEnt.slot;
        const st = this.ensureStatLine(slot, side);
        const vyd = getEffectiveSkaterSubAttributes(slot.template, slot.instance).vyd;
        const vydNorm = clamp((vyd - 50) / 49, 0, 1);
        const drain = gameDeltaSec * 0.16 * (1.42 - 0.8 * vydNorm) * sitMult * tacMult;
        this.adjustPlayerStamina(side, slot, -drain);
        skEnt.stamina = this.getPlayerStamina(side, slot);
        st.toiSec += gameDeltaSec;
        if (isPP) st.ppToiSec += gameDeltaSec;
        if (isPK) st.pkToiSec += gameDeltaSec;
      }

      for (const l of team.lines) {
        for (const slot of [l.lw, l.c, l.rw, l.ld, l.rd]) {
          if (onIceSet.has(slot.template.id) || seenBench.has(slot.template.id)) continue;
          seenBench.add(slot.template.id);
          const st = this.ensureStatLine(slot, side);
          const vyd = getEffectiveSkaterSubAttributes(slot.template, slot.instance).vyd;
          const vydNorm = clamp((vyd - 50) / 49, 0, 1);
          const wearCap = Math.max(76, 100 - (st.toiSec / 60) * (0.95 - 0.4 * vydNorm));
          const curr = this.getPlayerStamina(side, slot);
          if (curr < wearCap) {
            const rec = gameDeltaSec * 0.14 * (0.82 + 0.4 * vydNorm);
            this.adjustPlayerStamina(side, slot, Math.min(wearCap - curr, rec));
          }
        }
      }

      const gEnt = side === 'HOME' ? this.homeGoalie : this.awayGoalie;
      if (!gEnt.isOffIce) {
        const gSt = this.ensureStatLine(gEnt.slot, side);
        gSt.goalieSec += gameDeltaSec;
        this.adjustPlayerStamina(side, gEnt.slot, -gameDeltaSec * (isPK ? 0.038 : 0.014));
        gEnt.stamina = this.getPlayerStamina(side, gEnt.slot);
      }

      this.syncLineEnergies(side);
    }

    if (this.puck.lastTouchSide === 'HOME' && this.puck.x > BLUE_LINE_X) {
      this.homeStats.timeInAttackSec += gameDeltaSec;
    } else if (this.puck.lastTouchSide === 'AWAY' && this.puck.x < -BLUE_LINE_X) {
      this.awayStats.timeInAttackSec += gameDeltaSec;
    }
  }

  private checkAutomatedCoachMoves(): void {
    // AI away team pulls goalie late in P3 when trailing by 1-2 goals and possessing puck past center
    if (
      this.period === 3 &&
      this.clockSec >= 1075 &&
      this.homeStats.goals - this.awayStats.goals >= 1 &&
      this.homeStats.goals - this.awayStats.goals <= 2 &&
      !this.awayTeam.isGoaliePulled &&
      this.puck.lastTouchSide === 'AWAY' &&
      this.puck.x < 0
    ) {
      this.togglePullGoalie('AWAY', true);
    }
    if (
      this.period <= 2 &&
      this.homeStats.goals >= 4 &&
      this.awayTeam.activeGoalieRole === 'STARTER'
    ) {
      this.swapActiveGoalie('AWAY', 'Trenér soupeře střídá brankáře po čtvrtém inkasovaném gólu.');
    }
  }

  private checkOnTheFlyLineChanges(): void {
    const carrier = this.findSkaterById(this.puck.carrierId);
    const possSide = carrier ? carrier.side : this.puck.lastTouchSide;
    const counts = this.getSkaterCounts(this.period === 4);

    for (const side of ['HOME', 'AWAY'] as const) {
      if (this.icingLock[side]) continue;
      const isPK = side === 'HOME' ? counts.awayHasPP : counts.homeHasPP;
      const shiftThreshold = isPK ? 44 : 58 + (side === 'HOME' ? 0 : 4);
      const list = side === 'HOME' ? this.homeSkaters : this.awaySkaters;
      const currentlyChanging = list.filter((s) => s.changingToSlot !== null).length;

      // Finish staggered wave first before rotating again
      const currentLineNum = side === 'HOME' ? this.activeHomeLineNum : this.activeAwayLineNum;
      const desiredSlots = this.selectDesiredUnitSlots(side, currentLineNum, list.length);
      const unswappedNeedChange = list.filter(
        (s) =>
          !s.changingToSlot &&
          s.id !== this.puck.carrierId &&
          !desiredSlots.some((ds) => ds.template.id === s.slot.template.id)
      );

      const attDir = side === 'HOME' ? 1 : -1;
      const opps = side === 'HOME' ? this.awaySkaters : this.homeSkaters;
      const minOppDistToPuck = opps.reduce(
        (best, o) => Math.min(best, dist2D(o.x, o.y, this.puck.x, this.puck.y)),
        999
      );
      const isSafeToChange =
        (possSide === side &&
          (this.puck.x * attDir > -6.0 || minOppDistToPuck > 6.5)) ||
        (!carrier && this.puck.x * attDir > 8.0 && this.puck.vx * attDir >= -1.5);

      const lineAvgStamina =
        list.reduce((acc, s) => acc + s.stamina, 0) / Math.max(1, list.length);
      const isRareBadChange =
        !isSafeToChange &&
        this.shiftElapsedGameSec[side] > 78 &&
        lineAvgStamina < 40 &&
        Math.abs(this.puck.x) < 14 &&
        Math.random() < 0.045;

      // Check if it's time to initiate a new line shift
      const needNewRotation =
        this.shiftElapsedGameSec[side] >= shiftThreshold && currentlyChanging === 0;
      const continueWave = unswappedNeedChange.length > 0 && this.shiftElapsedGameSec[side] < 24;

      if (!needNewRotation && !continueWave) continue;
      if (!isSafeToChange && !isRareBadChange) continue;
      if (currentlyChanging >= 2) continue;

      if (needNewRotation) {
        // Rare bench minor penalty on sloppy tired change
        if (
          isRareBadChange &&
          Math.random() < 0.14 &&
          this.period <= 3 &&
          this.activePenalties.length < 2 &&
          !this.delayedPenalty
        ) {
          const team = side === 'HOME' ? this.homeTeam : this.awayTeam;
          const server = list[0]?.slot ?? team.lines[0].lw;
          const pIdx = Math.min(3, this.period - 1);
          const offStats = side === 'HOME' ? this.homeStats : this.awayStats;
          const oppStats = side === 'HOME' ? this.awayStats : this.homeStats;
          this.activePenalties.push({
            id: `pen2d-${this.penCounter++}`,
            side,
            player: server,
            remainingSec: 120,
            totalSec: 120,
            isMajor: false,
            isDoubleMinor: false,
            isCoincidental: false,
            reason: 'příliš mnoho hráčů na ledě',
          });
          offStats.penaltyMinutes += 2;
          offStats.periodPIM[pIdx] += 2;
          oppStats.powerPlays += 1;
          this.ensureStatLine(server, side).pim += 2;
          const txt = formatPenaltyText(
            'BENCH',
            team.name,
            server.template.fullName,
            'příliš mnoho hráčů na ledě'
          );
          this.pushEvent({
            period: this.period,
            timeStr: formatClockAsc(this.clockSec),
            cumTimeStr: formatCumulativeClock(this.period, this.clockSec),
            teamSide: side,
            kind: 'PENALTY',
            importance: 'PENALTY',
            headline: txt.headline,
            detail: txt.detail,
          });
          this.triggerWhistleStoppage(
            this.pickPenaltyFaceoffSpot(side, this.puck.y),
            'VYLOUČENÍ (LAVICE)'
          );
          return;
        }

        const nextLine = this.pickNextRotationLine(side);
        if (side === 'HOME') this.activeHomeLineNum = nextLine;
        else this.activeAwayLineNum = nextLine;
        this.shiftElapsedGameSec[side] = 0;
      }

      const activeLineNow = side === 'HOME' ? this.activeHomeLineNum : this.activeAwayLineNum;
      const nextSlots = this.selectDesiredUnitSlots(side, activeLineNow, list.length);
      const maxToSend = 2 - currentlyChanging;
      let sent = 0;
      let defsChanging = list.filter(
        (s) => s.changingToSlot && (s.roleOnIce === 'LD' || s.roleOnIce === 'RD')
      ).length;
      const deepOffZone = this.puck.x * attDir > 12;

      // Prioritize tired Forwards before Defensemen
      const candidates = list
        .filter(
          (s) =>
            !s.changingToSlot &&
            s.id !== this.puck.carrierId &&
            !nextSlots.some((ns) => ns.template.id === s.slot.template.id)
        )
        .sort((a, b) => {
          const aIsD = a.roleOnIce === 'LD' || a.roleOnIce === 'RD' ? 1 : 0;
          const bIsD = b.roleOnIce === 'LD' || b.roleOnIce === 'RD' ? 1 : 0;
          if (aIsD !== bIsD) return aIsD - bIsD;
          return a.stamina - b.stamina;
        });

      for (const sk of candidates) {
        if (sent >= maxToSend) break;
        const isDef = sk.roleOnIce === 'LD' || sk.roleOnIce === 'RD';
        if (isDef && defsChanging >= 1 && !deepOffZone) continue;

        const replacement = nextSlots.find(
          (ns) =>
            !list.some(
              (other) =>
                other.slot.template.id === ns.template.id ||
                other.changingToSlot?.template.id === ns.template.id
            )
        );
        if (replacement && replacement.template.id !== sk.slot.template.id) {
          sk.changingToSlot = replacement;
          sent += 1;
          if (isDef) defsChanging += 1;
        }
      }
    }
  }

  /**
   * Computes authentic 5-man / 4-man / 3-man / PP 1-3-1 hockey formation targets for every
   * skater on ice based on puck zone, possession side, man advantage, and bench changes.
   */
  private updateTacticalTargets(): void {
    const carrier = this.findSkaterById(this.puck.carrierId);
    const possSide = carrier ? carrier.side : this.puck.lastTouchSide;
    const px = this.puck.x;
    const py = this.puck.y;
    const activeHomeCount = this.homeSkaters.filter((s) => !s.changingToSlot).length;
    const activeAwayCount = this.awaySkaters.filter((s) => !s.changingToSlot).length;

    for (const [side, list, oppList] of [
      ['HOME', this.homeSkaters, this.awaySkaters],
      ['AWAY', this.awaySkaters, this.homeSkaters],
    ] as const) {
      const attDir = side === 'HOME' ? 1 : -1; // HOME attacks +X, AWAY attacks -X
      const hasPoss = possSide === side;
      const relPuckX = px * attDir; // > 8.8 means puck is in this side's offensive zone!
      const sideHasAdvantage =
        side === 'HOME'
          ? activeHomeCount > activeAwayCount
          : activeAwayCount > activeHomeCount;

      // Nearest non-changing skater to a loose puck chases it (respecting pickupCooldownSec & delayed offside tag-up)!
      let chaserId: string | null = null;
      let secondChaserId: string | null = null;
      const puckInDelayedOffsideZone =
        this.delayedOffsideSide === side && relPuckX > BLUE_LINE_X;
      if (!carrier && !puckInDelayedOffsideZone) {
        const sortedLoose = list
          .filter((s) => !s.changingToSlot && s.recoverySec <= 0)
          .sort((a, b) => {
            const aReady = a.pickupCooldownSec <= 0 ? 0 : 1;
            const bReady = b.pickupCooldownSec <= 0 ? 0 : 1;
            if (aReady !== bReady) return aReady - bReady;
            const apx = px + this.puck.vx * 0.22;
            const apy = py + this.puck.vy * 0.22;
            return dist2D(a.x, a.y, apx, apy) - dist2D(b.x, b.y, apx, apy);
          });

        if (sortedLoose.length > 0) {
          chaserId = sortedLoose[0].id;
          if (sideHasAdvantage && relPuckX > BLUE_LINE_X - 1.5 && sortedLoose.length > 1) {
            secondChaserId = sortedLoose[1].id;
          }
        } else {
          // Emergency fallback: abort nearest changing skater so somebody ALWAYS pursues loose puck
          const nearestChanger = [...list].sort(
            (a, b) => dist2D(a.x, a.y, px, py) - dist2D(b.x, b.y, px, py)
          )[0];
          if (nearestChanger) {
            nearestChanger.changingToSlot = null;
            chaserId = nearestChanger.id;
          }
        }
      }

      // Strong-side defending presser for natural box/gap defense
      let primaryDefPresserId: string | null = null;
      if (!hasPoss && relPuckX < -BLUE_LINE_X) {
        const defCands = list.filter(
          (s) =>
            !s.changingToSlot &&
            s.recoverySec <= 0 &&
            (s.roleOnIce === 'C' || s.roleOnIce === 'LD' || s.roleOnIce === 'RD')
        );
        if (defCands.length > 0) {
          defCands.sort((a, b) => dist2D(a.x, a.y, px, py) - dist2D(b.x, b.y, px, py));
          primaryDefPresserId = defCands[0].id;
        }
      }

      // Adaptive AI opponent pressure shifts dynamically by score & period
      const awayScoreLead = this.awayStats.goals - this.homeStats.goals;
      const awayAdaptivePressure =
        this.aiStyle.pressure +
        (this.period === 3 && awayScoreLead < 0
          ? 2.8
          : this.period === 3 && awayScoreLead > 0
          ? -2.2
          : 0);

      for (let idx = 0; idx < list.length; idx++) {
        const sk = list[idx];
        if (sk.changingToSlot) {
          const door = BENCH_DOORS[side];
          sk.targetX = door.x;
          sk.targetY = door.y;
          continue;
        }

        // Strict Blue-Line Tag-Up Priority (prevents wandering offside or hanging inside during delayed offside)
        const isNotCarrier = !carrier || carrier.id !== sk.id;
        if (
          isNotCarrier &&
          (relPuckX <= BLUE_LINE_X - 0.12 || this.delayedOffsideSide === side) &&
          sk.x * attDir > BLUE_LINE_X - 0.1
        ) {
          sk.targetX = attDir * (BLUE_LINE_X - 1.5);
          sk.targetY = clamp(sk.y, -11, 11);
          continue;
        }

        if (chaserId === sk.id || secondChaserId === sk.id) {
          const predX = clamp(px + this.puck.vx * 0.22, -28.2, 28.2);
          const predY = clamp(py + this.puck.vy * 0.22, -13.6, 13.6);
          sk.targetX = predX;
          sk.targetY = predY;
          continue;
        }

        if (carrier && carrier.id === sk.id) {
          const defsInFront = oppList.filter(
            (d) =>
              !d.changingToSlot &&
              d.recoverySec <= 0 &&
              d.x * attDir > sk.x * attDir + 0.5 &&
              Math.abs(d.y - sk.y) < 5.5
          );
          if (relPuckX > BLUE_LINE_X - 1.0 && defsInFront.length === 0) {
            // Open lane / breakaway: drive directly into prime slot (ALL roles!)
            sk.targetX = attDir * 22.8;
            sk.targetY = clamp(
              sk.y * 0.35 + Math.sin(this.clockSec * 1.7) * 1.2,
              -2.5,
              2.5
            );
          } else if (relPuckX >= GOAL_LINE_X - 0.55) {
            // Behind goal line: curl smoothly out around the post instead of hitting net mesh
            sk.targetX = attDir * 23.6;
            sk.targetY = (sk.y >= 0 ? 1 : -1) * 3.8;
          } else if (relPuckX < 14.5) {
            const laneY =
              sk.roleOnIce === 'LW'
                ? -6.2
                : sk.roleOnIce === 'RW'
                ? 6.2
                : clamp(sk.y + Math.sin(this.clockSec * 1.3 + idx) * 1.4, -5.8, 5.8);
            sk.targetX = clamp((relPuckX + 9.5) * attDir, -23.5, 23.5);
            sk.targetY = laneY;
          } else if (
            (sk.roleOnIce === 'LD' || sk.roleOnIce === 'RD') &&
            relPuckX < 16.5
          ) {
            // Walk the blue line to open shooting/passing lanes
            sk.targetX = attDir * 11.4;
            sk.targetY = clamp(
              sk.roleOnIce === 'LD'
                ? -4.8 + Math.sin(this.clockSec * 1.1) * 2.2
                : 4.8 + Math.cos(this.clockSec * 1.1) * 2.2,
              -10,
              10
            );
          } else {
            // Active offensive circle / high-slot weave (never stops at a static point!)
            sk.targetX = attDir * (18.5 + Math.sin(this.clockSec * 1.4 + idx) * 2.8);
            sk.targetY = clamp(
              (sk.y >= 0 ? 4.2 : -4.2) * Math.cos(this.clockSec * 0.9 + idx),
              -8.5,
              8.5
            );
          }
          continue;
        }

        if (hasPoss) {
          const leadX = clamp(relPuckX, -22, 21);
          if (relPuckX > BLUE_LINE_X && sideHasAdvantage) {
            // AUTHENTIC POWER-PLAY / 6v5 1-3-1 UMBRELLA PRESSURE
            switch (sk.roleOnIce) {
              case 'LD':
                sk.targetX = attDir * 11.0;
                sk.targetY = clamp(py * 0.35, -3.6, 3.6);
                break;
              case 'LW':
                sk.targetX = attDir * 17.8;
                sk.targetY = -6.3;
                break;
              case 'RW':
                sk.targetX = attDir * 17.8;
                sk.targetY = 6.3;
                break;
              case 'RD':
                sk.targetX = attDir * 17.2;
                sk.targetY = clamp(-py * 0.18, -1.8, 1.8);
                break;
              case 'C':
                sk.targetX = attDir * 23.1;
                sk.targetY = clamp(-py * 0.2, -1.6, 1.6);
                break;
              case 'EXTRA':
                sk.targetX = attDir * 21.6;
                sk.targetY = py >= 0 ? -3.4 : 3.4;
                break;
            }
          } else if (relPuckX > BLUE_LINE_X) {
            // Even-Strength Offensive Zone Cycle / Support
            switch (sk.roleOnIce) {
              case 'C':
                sk.targetX = attDir * 22.6;
                sk.targetY = clamp(-py * 0.25, -2.4, 2.4);
                break;
              case 'LW':
                sk.targetX = attDir * 19.2;
                sk.targetY = -6.8;
                break;
              case 'RW':
                sk.targetX = attDir * 19.2;
                sk.targetY = 6.8;
                break;
              case 'LD':
                sk.targetX = attDir * 11.4;
                sk.targetY = -6.2;
                break;
              case 'RD':
                sk.targetX = attDir * 11.4;
                sk.targetY = 6.2;
                break;
              case 'EXTRA':
                sk.targetX = attDir * 17.5;
                sk.targetY = 0;
                break;
            }
          } else {
            // Neutral Zone Breakout & Rush respecting Blue-Line Offside!
            const isSlipWinger =
              this.rushOffsideSlipId === sk.id &&
              (sk.roleOnIce === 'LW' || sk.roleOnIce === 'RW');
            const rushCap = isSlipWinger
              ? BLUE_LINE_X + 0.85
              : Math.min(BLUE_LINE_X - 1.25, Math.max(BLUE_LINE_X - 1.25, leadX + 4.5));
            switch (sk.roleOnIce) {
              case 'C':
                sk.targetX = attDir * Math.min(rushCap, leadX + 4.2);
                sk.targetY = 0;
                break;
              case 'LW':
                sk.targetX = attDir * Math.min(rushCap, leadX + 5.6);
                sk.targetY = -7.4;
                break;
              case 'RW':
                sk.targetX = attDir * Math.min(rushCap, leadX + 5.6);
                sk.targetY = 7.4;
                break;
              case 'LD':
                sk.targetX = attDir * clamp(leadX - 5.5, -23, 10.2);
                sk.targetY = -4.8;
                break;
              case 'RD':
                sk.targetX = attDir * clamp(leadX - 5.5, -23, 10.2);
                sk.targetY = 4.8;
                break;
              case 'EXTRA':
                sk.targetX = attDir * Math.min(rushCap, leadX + 2.5);
                sk.targetY = 2.2;
                break;
            }
          }
        } else {
          // DEFENSIVE COVERAGE (Forecheck -> Neutral Trap -> Strong-Side Angling + Slot Protection)
          const pressureShift =
            side === 'HOME'
              ? this.tactics.risk === 'HIGH_PRESSURE'
                ? 3.2
                : this.tactics.risk === 'CAUTIOUS'
                ? -2.8
                : 0
              : awayAdaptivePressure;

          if (relPuckX < -BLUE_LINE_X) {
            if (primaryDefPresserId === sk.id) {
              // Strong-side defender angles carrier goal-side!
              sk.targetX = clamp(px - attDir * 0.9, -24.5, 24.5);
              sk.targetY = clamp(py * 0.95, -13.0, 13.0);
              continue;
            }
            const is4ManPK = list.length <= 4 && this.period <= 3;
            if (is4ManPK) {
              const boxSpots = [
                { x: -attDir * 16.5, y: -3.2 },
                { x: -attDir * 16.5, y: 3.2 },
                { x: -attDir * 22.6, y: clamp(py * 0.3, -2.4, 2.4) },
                { x: -attDir * 21.8, y: clamp(-py * 0.25, -3.2, 3.2) },
              ];
              const bi = idx % 4;
              sk.targetX = boxSpots[bi].x;
              sk.targetY = boxSpots[bi].y + clamp(py * 0.16, -1.6, 1.6);
            } else {
              switch (sk.roleOnIce) {
                case 'C':
                  sk.targetX = -attDir * 16.8;
                  sk.targetY = clamp(-py * 0.25, -3.5, 3.5);
                  break;
                case 'LW':
                  sk.targetX = -attDir * 13.5;
                  sk.targetY = clamp(-5.2 + py * 0.2, -9, -1.5);
                  break;
                case 'RW':
                  sk.targetX = -attDir * 13.5;
                  sk.targetY = clamp(5.2 + py * 0.2, 1.5, 9);
                  break;
                case 'LD':
                  sk.targetX = -attDir * 22.8;
                  sk.targetY = py < -2 ? clamp(py * 0.55, -7.2, -1.6) : -2.2;
                  break;
                case 'RD':
                  sk.targetX = -attDir * 22.8;
                  sk.targetY = py > 2 ? clamp(py * 0.55, 1.6, 7.2) : 2.2;
                  break;
                default:
                  sk.targetX = -attDir * 18.5;
                  sk.targetY = 0;
                  break;
              }
            }
          } else {
            switch (sk.roleOnIce) {
              case 'C':
                sk.targetX = attDir * clamp(relPuckX - (3.8 - pressureShift), -22, 20);
                sk.targetY = clamp(py * 0.65, -8, 8);
                break;
              case 'LW':
                sk.targetX = attDir * clamp(relPuckX - (2.2 - pressureShift), -20, 21);
                sk.targetY = py < 0 ? py : -5.8;
                break;
              case 'RW':
                sk.targetX = attDir * clamp(relPuckX - (2.2 - pressureShift), -20, 21);
                sk.targetY = py >= 0 ? py : 5.8;
                break;
              case 'LD':
                sk.targetX = attDir * clamp(relPuckX - (10.2 - pressureShift * 0.45), -23.5, 4.5);
                sk.targetY = -4.0 + py * 0.22;
                break;
              case 'RD':
                sk.targetX = attDir * clamp(relPuckX - (10.2 - pressureShift * 0.45), -23.5, 4.5);
                sk.targetY = 4.0 + py * 0.22;
                break;
              default:
                sk.targetX = -attDir * 10;
                sk.targetY = 0;
                break;
            }
            // Forecheckers never wander into the attacking zone before the puck enters!
            if (relPuckX <= BLUE_LINE_X && sk.targetX * attDir > BLUE_LINE_X - 0.9) {
              sk.targetX = attDir * (BLUE_LINE_X - 0.9);
            }
          }
        }
      }
    }
  }

  private syncCarriedPuck(): void {
    const carrier = this.findSkaterById(this.puck.carrierId);
    if (!carrier) {
      this.puck.carrierId = null;
      return;
    }
    this.puck.x = carrier.x + Math.cos(carrier.stickAngle) * 0.78;
    this.puck.y = carrier.y + Math.sin(carrier.stickAngle) * 0.78;
    this.puck.vx = carrier.vx;
    this.puck.vy = carrier.vy;
  }

  private updatePuckTrail(dt: number): void {
    this.puck.trail.push({ x: this.puck.x, y: this.puck.y, ageSec: 0 });
    this.puck.trail = this.puck.trail.filter((pt) => {
      pt.ageSec += dt;
      return pt.ageSec < 0.28;
    });
  }

  private evaluateOffsideAndDelayedState(
    prevPuckX: number,
    carrier: SimSkaterEntity | undefined
  ): boolean {
    // 1. Update delayed-offside tag-up clearance
    if (this.delayedOffsideSide) {
      const dSide = this.delayedOffsideSide;
      const dDir = dSide === 'HOME' ? 1 : -1;
      const dTeam = dSide === 'HOME' ? this.homeSkaters : this.awaySkaters;
      const anyInside = dTeam.some(
        (s) => !s.changingToSlot && s.x * dDir > BLUE_LINE_X + 0.12
      );
      if (!anyInside || (this.puck.x * dDir <= BLUE_LINE_X - 0.15 && !anyInside)) {
        this.delayedOffsideSide = null;
      }
    }

    // 2. If puck exited offensive zone while attacking skaters are still inside -> delayed offside
    for (const side of ['HOME', 'AWAY'] as const) {
      const dir = side === 'HOME' ? 1 : -1;
      if (prevPuckX * dir > BLUE_LINE_X - 0.12 && this.puck.x * dir <= BLUE_LINE_X - 0.12) {
        const team = side === 'HOME' ? this.homeSkaters : this.awaySkaters;
        const anyInside = team.some(
          (s) => !s.changingToSlot && s.x * dir > BLUE_LINE_X + 0.25
        );
        if (anyInside) {
          this.delayedOffsideSide = side;
        }
      }
    }

    // 3. Delayed offside touch whistle if attacking team carries puck inside their attacking zone
    if (
      carrier &&
      this.delayedOffsideSide === carrier.side &&
      this.puck.x * (carrier.side === 'HOME' ? 1 : -1) > BLUE_LINE_X
    ) {
      this.whistleOffside(carrier.side);
      return true;
    }

    // 4. Zone-entry crossing check (evaluated AFTER puck position was updated for this frame!)
    for (const attSide of ['HOME', 'AWAY'] as const) {
      const attDir = attSide === 'HOME' ? 1 : -1;
      if (
        prevPuckX * attDir <= BLUE_LINE_X + 0.12 &&
        this.puck.x * attDir > BLUE_LINE_X + 0.12
      ) {
        // Defending team bringing puck back into their own zone waves off offside
        if (this.puck.lastTouchSide !== attSide) {
          if (this.delayedOffsideSide === attSide) this.delayedOffsideSide = null;
          continue;
        }

        const mates = attSide === 'HOME' ? this.homeSkaters : this.awaySkaters;
        const offsidePlayer = mates.find(
          (tm) =>
            tm.id !== carrier?.id &&
            !tm.changingToSlot &&
            tm.x * attDir > BLUE_LINE_X + 0.35
        );
        if (offsidePlayer) {
          if (
            (carrier && carrier.side === attSide) ||
            this.puck.flightKind === 'PASS' ||
            (this.puck.flightKind === 'SHOT' && this.puck.intendedGoalSide !== null)
          ) {
            this.whistleOffside(attSide);
            return true;
          }
          // Dump / clear / loose puck entered while teammates are inside -> delayed offside!
          this.delayedOffsideSide = attSide;
        }
      }
    }

    return false;
  }

  private stepPuckAndDecisions(dt: number): void {
    const prevPuckX = this.puck.x;
    const carrier = this.findSkaterById(this.puck.carrierId);
    const activeHomeCount = this.homeSkaters.filter((s) => !s.changingToSlot).length;
    const activeAwayCount = this.awaySkaters.filter((s) => !s.changingToSlot).length;

    // A) FREE / IN-FLIGHT PUCK
    if (!carrier) {
      this.puck.carrierId = null;
      this.puck.flightElapsedSec += dt;
      this.puck.x += this.puck.vx * dt;
      this.puck.y += this.puck.vy * dt;

      // Ice friction
      const drag = this.puck.flightKind === 'SHOT' ? 0.65 : 0.48;
      this.puck.vx *= Math.pow(drag, dt);
      this.puck.vy *= Math.pow(drag, dt);
      this.updatePuckTrail(dt);

      if (this.evaluateOffsideAndDelayedState(prevPuckX, undefined)) {
        return;
      }

      // Power-Play / 6v5 blue-line keep-in by point men against clears!
      if (
        (this.puck.flightKind === 'CLEAR' || this.puck.flightKind === 'LOOSE') &&
        Math.abs(this.puck.x) >= BLUE_LINE_X - 1.2 &&
        Math.abs(this.puck.x) <= BLUE_LINE_X + 1.2
      ) {
        const ppSide: 'HOME' | 'AWAY' | null =
          activeHomeCount > activeAwayCount && this.puck.x > 0
            ? 'HOME'
            : activeAwayCount > activeHomeCount && this.puck.x < 0
            ? 'AWAY'
            : null;
        if (ppSide && this.puck.lastTouchSide !== ppSide) {
          const ppTeam = ppSide === 'HOME' ? this.homeSkaters : this.awaySkaters;
          const keeper = ppTeam.find(
            (s) =>
              !s.changingToSlot &&
              s.recoverySec <= 0 &&
              dist2D(s.x, s.y, this.puck.x, this.puck.y) < 2.15
          );
          if (keeper) {
            const eff = getEffectiveSkaterSubAttributes(keeper.slot.template, keeper.slot.instance, {
              energy: keeper.stamina,
            });
            if (Math.random() < 0.46 + (eff.poz + eff.roz - 100) / 220) {
              this.givePuckToSkater(keeper, null);
              this.liveTickerText = `${keeper.slot.template.lastName} udržel pásmo na modré čáře!`;
              return;
            }
          }
        }
      }

      // Loose crease puck goalie freeze under pressure
      if (
        this.puck.flightElapsedSec > 0.22 &&
        Math.hypot(this.puck.vx, this.puck.vy) < 6.0
      ) {
        for (const gSide of ['HOME', 'AWAY'] as const) {
          const gEnt = gSide === 'HOME' ? this.homeGoalie : this.awayGoalie;
          if (gEnt.isOffIce) continue;
          if (dist2D(gEnt.x, gEnt.y, this.puck.x, this.puck.y) < 1.85) {
            const opps = gSide === 'HOME' ? this.awaySkaters : this.homeSkaters;
            const nearOpps = opps.filter(
              (o) => !o.changingToSlot && dist2D(o.x, o.y, gEnt.x, gEnt.y) < 4.8
            ).length;
            if (nearOpps >= 1) {
              const gTeam = gSide === 'HOME' ? this.homeTeam : this.awayTeam;
              const txt = formatStoppageText('GOALIE_FREEZE', gTeam.name, gEnt.slot.template.lastName);
              this.pushEvent({
                period: this.period,
                timeStr: formatClockAsc(this.clockSec),
                cumTimeStr: formatCumulativeClock(this.period, this.clockSec),
                teamSide: gSide,
                kind: 'STOPPAGE',
                importance: 'DETAIL',
                headline: txt.headline,
                detail: txt.detail,
              });
              const refY = Math.abs(this.puck.shotOriginY) > 0.4 ? this.puck.shotOriginY : this.puck.y;
              const spot: FaceoffSpotId =
                gSide === 'AWAY'
                  ? refY < 0
                    ? 'AWAY_TOP'
                    : 'AWAY_BOT'
                  : refY < 0
                  ? 'HOME_TOP'
                  : 'HOME_BOT';
              this.triggerWhistleStoppage(spot, 'BRANKÁŘ DRŽÍ PUK');
              return;
            }
          }
        }
      }

      // Routine background SHOT reaching goal plane (NEVER scores randomly — produces live Save / Block / Wide!)
      if (this.puck.flightKind === 'SHOT' && this.puck.intendedGoalSide) {
        const gSide = this.puck.intendedGoalSide;
        const gEnt = gSide === 'HOME' ? this.homeGoalie : this.awayGoalie;
        const netX = gSide === 'HOME' ? -GOAL_LINE_X : GOAL_LINE_X;
        const reachedGoal =
          (gSide === 'AWAY' && this.puck.x >= netX - 0.85) ||
          (gSide === 'HOME' && this.puck.x <= netX + 0.85);

        if (reachedGoal) {
          this.resolveRoutineShotAtNet(gSide, gEnt);
          return;
        }
      }

      // Authentic ICING check: must originate BEHIND center red line & miss goal frame!
      const attSide = this.puck.lastTouchSide;
      const attDir = attSide === 'HOME' ? 1 : -1;
      if (
        (this.puck.flightKind === 'CLEAR' || this.puck.flightKind === 'DUMP') &&
        this.puck.shotOriginX * attDir < -0.2 &&
        Math.abs(this.puck.y) > GOAL_HALF_WIDTH + 0.15 &&
        ((attSide === 'HOME' && prevPuckX < GOAL_LINE_X && this.puck.x >= GOAL_LINE_X) ||
          (attSide === 'AWAY' && prevPuckX > -GOAL_LINE_X && this.puck.x <= -GOAL_LINE_X))
      ) {
        const counts = this.getSkaterCounts(this.period === 4);
        const isShortHanded = attSide === 'HOME' ? counts.awayHasPP : counts.homeHasPP;
        if (!isShortHanded && Math.random() < 0.34) {
          this.icingLock[attSide] = true;
          const team = attSide === 'HOME' ? this.homeTeam : this.awayTeam;
          const txt = formatStoppageText('ICING', team.name);
          this.pushEvent({
            period: this.period,
            timeStr: formatClockAsc(this.clockSec),
            cumTimeStr: formatCumulativeClock(this.period, this.clockSec),
            teamSide: attSide,
            kind: 'STOPPAGE',
            importance: 'DETAIL',
            headline: txt.headline,
            detail: txt.detail,
          });
          const spot: FaceoffSpotId =
            attSide === 'HOME'
              ? this.puck.shotOriginY < 0
                ? 'HOME_TOP'
                : 'HOME_BOT'
              : this.puck.shotOriginY < 0
              ? 'AWAY_TOP'
              : 'AWAY_BOT';
          this.triggerWhistleStoppage(spot, 'ZAKÁZANÉ UVOLNĚNÍ');
          return;
        }
      }

      const hitWall = confineToRoundedRink(this.puck, 0.25, 0.68);
      if (hitWall && Math.hypot(this.puck.vx, this.puck.vy) > 12 && Math.random() < 0.08) {
        const team = this.puck.lastTouchSide === 'HOME' ? this.homeTeam : this.awayTeam;
        const txt = formatStoppageText('NETTING', team.name);
        this.pushEvent({
          period: this.period,
          timeStr: formatClockAsc(this.clockSec),
          cumTimeStr: formatCumulativeClock(this.period, this.clockSec),
          teamSide: this.puck.lastTouchSide,
          kind: 'STOPPAGE',
          importance: 'DETAIL',
          headline: txt.headline,
          detail: txt.detail,
        });
        let spot: FaceoffSpotId;
        if (this.puck.x > BLUE_LINE_X) {
          spot =
            this.puck.lastTouchSide === 'AWAY'
              ? this.puck.y < 0
                ? 'AWAY_TOP'
                : 'AWAY_BOT'
              : this.puck.y < 0
              ? 'NEU_AWAY_TOP'
              : 'NEU_AWAY_BOT';
        } else if (this.puck.x < -BLUE_LINE_X) {
          spot =
            this.puck.lastTouchSide === 'HOME'
              ? this.puck.y < 0
                ? 'HOME_TOP'
                : 'HOME_BOT'
              : this.puck.y < 0
              ? 'NEU_HOME_TOP'
              : 'NEU_HOME_BOT';
        } else {
          spot = this.pickNearestNeutralSpot(this.puck.x, this.puck.y);
        }
        this.triggerWhistleStoppage(spot, 'PUK V OCHRANNÉ SÍTI');
        return;
      }
      resolveExteriorGoalCageCollision(this.puck);

      // Check skater pickup / pass reception / shot block in flight!
      const allSkaters = [...this.homeSkaters, ...this.awaySkaters];
      for (const sk of allSkaters) {
        if (sk.changingToSlot || sk.recoverySec > 0 || sk.pickupCooldownSec > 0) continue;
        const d = dist2D(sk.x, sk.y, this.puck.x, this.puck.y);
        const isIntendedReceiver = this.puck.passTargetId === sk.id;
        const isBlockingShot = this.puck.flightKind === 'SHOT' && sk.side !== this.puck.lastTouchSide;
        const reach = isBlockingShot ? 1.52 : isIntendedReceiver ? 1.45 : 1.05;
        if (d > reach) continue;

        if (isBlockingShot) {
          const eff = getEffectiveSkaterSubAttributes(sk.slot.template, sk.slot.instance, {
            energy: sk.stamina,
          });
          if (Math.random() < 0.22 + ((eff.blk - 50) / 49) * 0.3) {
            const pIdx = Math.min(3, this.period - 1);
            const defStats = sk.side === 'HOME' ? this.homeStats : this.awayStats;
            defStats.blockedShots += 1;
            defStats.periodBlocks[pIdx] += 1;
            this.ensureStatLine(sk.slot, sk.side).blocks += 1;
            sk.recoverySec = 0.65;
            this.emitAudio({ type: 'HIT', heavy: false });

            if (this.maybeTriggerInjuryStoppage(sk, 'Zásah zblokovanou střelou', 0.003)) {
              return;
            }
            if (Math.random() < 0.11) {
              const defTeam = sk.side === 'HOME' ? this.homeTeam : this.awayTeam;
              const txt = formatStoppageText('BLOCKED_NETTING', defTeam.name);
              this.pushEvent({
                period: this.period,
                timeStr: formatClockAsc(this.clockSec),
                cumTimeStr: formatCumulativeClock(this.period, this.clockSec),
                teamSide: sk.side,
                kind: 'STOPPAGE',
                importance: 'DETAIL',
                headline: txt.headline,
                detail: txt.detail,
              });
              const inDefZone =
                sk.side === 'AWAY' ? this.puck.x > BLUE_LINE_X : this.puck.x < -BLUE_LINE_X;
              const spot: FaceoffSpotId = inDefZone
                ? sk.side === 'AWAY'
                  ? this.puck.y < 0
                    ? 'AWAY_TOP'
                    : 'AWAY_BOT'
                  : this.puck.y < 0
                  ? 'HOME_TOP'
                  : 'HOME_BOT'
                : this.pickNearestNeutralSpot(this.puck.x, this.puck.y);
              this.triggerWhistleStoppage(spot, 'PUK V HLEDIŠTI');
              return;
            }

            this.puck.flightKind = 'LOOSE';
            this.puck.vx = -this.puck.vx * 0.35;
            this.puck.vy = (Math.random() - 0.5) * 7;
            this.liveTickerText = `${sk.slot.template.lastName} zblokoval střelu!`;
            return;
          }
          continue;
        }

        if (
          this.puck.flightKind === 'PASS' &&
          sk.side !== this.puck.lastTouchSide &&
          this.puck.flightElapsedSec < 0.14
        ) {
          continue;
        }

        // Delayed offside touch whistle if attacking skater plays puck in offensive zone
        if (
          this.delayedOffsideSide === sk.side &&
          this.puck.x * (sk.side === 'HOME' ? 1 : -1) > BLUE_LINE_X
        ) {
          this.whistleOffside(sk.side);
          return;
        }

        this.givePuckToSkater(
          sk,
          sk.side === this.puck.lastTouchSide ? this.puck.lastTouchSlot : null
        );
        this.actionDecisionTimerSec = 0.42 + Math.random() * 0.32;
        return;
      }
      return;
    }

    // B) SKATER IS CARRYING THE PUCK
    this.syncCarriedPuck();
    this.puck.trail = [];

    if (this.evaluateOffsideAndDelayedState(prevPuckX, carrier)) {
      return;
    }

    const opponents = carrier.side === 'HOME' ? this.awaySkaters : this.homeSkaters;
    const teammates = carrier.side === 'HOME' ? this.homeSkaters : this.awaySkaters;
    const attDir = carrier.side === 'HOME' ? 1 : -1;
    const relX = carrier.x * attDir;

    // Occasionally let one eager low-VYB winger slip slightly ahead on a neutral-zone rush (~5% organic offside chance)
    if (relX > -4 && relX < BLUE_LINE_X - 2.0) {
      if (!this.rushOffsideSlipId && Math.random() < dt * 0.055) {
        const wingers = teammates.filter(
          (t) =>
            t.id !== carrier.id &&
            !t.changingToSlot &&
            (t.roleOnIce === 'LW' || t.roleOnIce === 'RW')
        );
        if (wingers.length > 0) {
          const w = wingers[Math.floor(Math.random() * wingers.length)];
          const wVyb = getEffectiveSkaterSubAttributes(w.slot.template, w.slot.instance, {
            energy: w.stamina,
          }).vyb;
          if (wVyb < 86) {
            this.rushOffsideSlipId = w.id;
          }
        }
      }
    } else if (this.rushOffsideSlipId) {
      this.rushOffsideSlipId = null;
    }
    const carrierHasAdvantage =
      carrier.side === 'HOME'
        ? activeHomeCount > activeAwayCount
        : activeAwayCount > activeHomeCount;

    // 1. Check live bodycheck / stick battle when defender closes within 1.45 m!
    for (const def of opponents) {
      if (def.changingToSlot || def.recoverySec > 0) continue;
      const d = dist2D(carrier.x, carrier.y, def.x, def.y);
      if (d < 1.42 && Math.random() < dt * 2.4) {
        const cSub = getEffectiveSkaterSubAttributes(carrier.slot.template, carrier.slot.instance, {
          energy: carrier.stamina,
        });
        const dSub = getEffectiveSkaterSubAttributes(def.slot.template, def.slot.instance, {
          energy: def.stamina,
        });

        // Check rare penalty foul on physical contact!
        const foulRate =
          0.045 *
          this.refereeStrictness *
          (def.side === 'HOME' && this.tactics.physical === 'HEAVY_HITS'
            ? 1.45
            : def.side === 'HOME' && this.tactics.physical === 'DISCIPLINED'
            ? 0.6
            : 1.0) *
          (dSub.dis < 74 ? 1.35 : 0.85);

        if (this.period <= 3 && this.activePenalties.length < 3 && !this.delayedPenalty && Math.random() < foulRate) {
          const reasons = ['hákování', 'podražení', 'držení', 'krosček', 'seknutí'];
          const reason = reasons[Math.floor(Math.random() * reasons.length)];
          this.delayedPenalty = {
            offendingSide: def.side,
            offender: def.slot,
            reason,
          };
          const benefitGoalie = carrier.side === 'HOME' ? this.homeGoalie : this.awayGoalie;
          benefitGoalie.skatingToBench = true;
          this.liveTickerText = `Ponechaná výhoda pro ${
            carrier.side === 'HOME' ? this.homeTeam.shortCode : this.awayTeam.shortCode
          }! (${def.slot.template.lastName} – ${reason})`;
          break;
        }

        const goForHit =
          Math.abs(carrier.y) > 4.8 ||
          dSub.hit > dSub.vyp + 3 ||
          (def.side === 'HOME' && this.tactics.physical === 'HEAVY_HITS') ||
          (def.side === 'AWAY' && this.aiStyle.physicalBias > 0.06);

        if (goForHit) {
          const hitDuel = resolveLogisticDuel(
            dSub.hit * 0.65 + dSub.sil * 0.35,
            cSub.rov * 0.6 + cSub.agi * 0.4,
            0.06,
            -0.25,
            dSub.kon
          );
          if (hitDuel.success) {
            const pIdx = Math.min(3, this.period - 1);
            const defStats = def.side === 'HOME' ? this.homeStats : this.awayStats;
            defStats.hits += 1;
            defStats.periodHits[pIdx] += 1;
            this.ensureStatLine(def.slot, def.side).hits += 1;
            this.adjustPlayerStamina(carrier.side, carrier.slot, -4.5);
            carrier.recoverySec = 0.95;
            carrier.pickupCooldownSec = 1.2;
            this.emitAudio({ type: 'HIT', heavy: Math.abs(carrier.y) > 5.5 });
            this.spawnIceSpray(carrier.x, carrier.y, 9);
            this.givePuckToSkater(def, null);
            this.liveTickerText = `${def.slot.template.lastName} odstavil ${carrier.slot.template.lastName} tvrdým hitem!`;

            const boardHit = Math.abs(carrier.y) > 8.5 ? 1.45 : 1.0;
            if (
              this.maybeTriggerInjuryStoppage(
                carrier,
                `Tvrdý zákrok od ${def.slot.template.lastName}`,
                0.0045 * boardHit
              )
            ) {
              return;
            }
            return;
          }
        } else {
          const pokeDuel = resolveLogisticDuel(
            dSub.vyp * 0.65 + dSub.poz * 0.35,
            cSub.kli * 0.65 + cSub.rov * 0.35,
            0.06,
            -0.35,
            dSub.kon
          );
          if (pokeDuel.success) {
            carrier.pickupCooldownSec = 1.0;
            this.givePuckToSkater(def, null);
            this.liveTickerText = `${def.slot.template.lastName} čistě vypíchl puk ${carrier.slot.template.lastName}.`;
            return;
          }
        }
      }
    }

    // 2. Deterministic Alone-in-Front Check + Organic Interactive Situation Triggers!
    const defsBetween = opponents.filter(
      (d) =>
        !d.changingToSlot &&
        d.recoverySec <= 0 &&
        d.x * attDir > carrier.x * attDir + 0.4 &&
        Math.abs(d.y) < 6.5
    );
    const isAloneInFront =
      relX > 15.0 &&
      relX < GOAL_LINE_X - 0.5 &&
      Math.abs(carrier.y) < 6.0 &&
      defsBetween.length === 0;

    if (isAloneInFront) {
      if (carrier.side === 'HOME' && !this.awayGoalie.isOffIce && this.canTriggerInteractiveSituation(true)) {
        this.openInteractiveSituation(relX < 19.5 ? 'BREAKAWAY_1V0' : 'SLOT_RELEASE', carrier.id);
        return;
      }
      if (carrier.side === 'AWAY' && !this.homeGoalie.isOffIce && this.canTriggerInteractiveSituation(true)) {
        this.openInteractiveSituation('GOALIE_CRISIS_SAVE', this.homeGoalie.id, {
          opponentActorEntityId: carrier.id,
        });
        return;
      }
      // During brief cooldown after a recent prompt, act decisively immediately!
      this.actionDecisionTimerSec = Math.min(this.actionDecisionTimerSec, 0.16);
    }

    if (this.canTriggerInteractiveSituation(false) && relX > BLUE_LINE_X + 0.8) {
      if (carrier.side === 'HOME') {
        const defsAhead = this.awaySkaters.filter(
          (d) => !d.changingToSlot && d.recoverySec <= 0 && d.x > carrier.x + 0.6
        );
        const homeSupportAhead = this.homeSkaters.filter(
          (h) => h.id !== carrier.id && !h.changingToSlot && h.x > BLUE_LINE_X
        );

        if (defsAhead.length === 0 && carrier.x > 13.5 && !this.awayGoalie.isOffIce && Math.random() < dt * 4.2) {
          this.openInteractiveSituation('BREAKAWAY_1V0', carrier.id);
          return;
        }
        if (defsAhead.length === 1 && homeSupportAhead.length >= 1 && carrier.x > 12.0 && carrier.x < 20.5 && Math.random() < dt * 3.4) {
          this.openInteractiveSituation('ODD_MAN_RUSH_2V1', carrier.id);
          return;
        }
        if (
          (carrier.roleOnIce === 'LD' || carrier.roleOnIce === 'RD' || carrier.x < 15.8) &&
          carrier.x >= 9.6 &&
          carrier.x <= 16.5 &&
          homeSupportAhead.length >= 2 &&
          Math.random() < dt * (carrierHasAdvantage ? 3.8 : 2.8)
        ) {
          this.openInteractiveSituation('BLUE_LINE_DECISION', carrier.id);
          return;
        }
        if (carrier.x > 16.8 && Math.abs(carrier.y) < 7.5 && Math.random() < dt * (carrierHasAdvantage ? 3.4 : 2.4)) {
          this.openInteractiveSituation('SLOT_RELEASE', carrier.id);
          return;
        }
      } else {
        const homeDefsBack = this.homeSkaters.filter(
          (d) => !d.changingToSlot && d.recoverySec <= 0 && d.x < carrier.x - 0.6
        );
        const awaySupport = this.awaySkaters.filter(
          (a) => a.id !== carrier.id && !a.changingToSlot && a.x < -BLUE_LINE_X
        );
        const nearestHomeDef = [...this.homeSkaters]
          .filter((d) => !d.changingToSlot)
          .sort((a, b) => dist2D(a.x, a.y, carrier.x, carrier.y) - dist2D(b.x, b.y, carrier.x, carrier.y))[0];

        if (
          (carrierHasAdvantage || carrier.x < -19.5) &&
          carrier.x < -16.5 &&
          !this.homeGoalie.isOffIce &&
          Math.random() < dt * (carrierHasAdvantage ? 3.4 : 1.45)
        ) {
          this.openInteractiveSituation('GOALIE_CRISIS_SAVE', this.homeGoalie.id, {
            opponentActorEntityId: carrier.id,
          });
          return;
        }
        if (
          homeDefsBack.length <= 1 &&
          awaySupport.length >= 1 &&
          carrier.x < -12.5 &&
          nearestHomeDef &&
          Math.random() < dt * 3.0
        ) {
          this.openInteractiveSituation('DEFEND_ODD_MAN_2V1', nearestHomeDef.id, {
            opponentActorEntityId: carrier.id,
          });
          return;
        }
        if (carrier.x < -15.5 && nearestHomeDef && Math.random() < dt * 2.3) {
          this.openInteractiveSituation('DEFEND_RUSH_1V1', nearestHomeDef.id, {
            opponentActorEntityId: carrier.id,
          });
          return;
        }
      }
    }

    // 3. Autonomous AI Passing / PK Clearing / Routine Shots (ZERO fallthrough stall!)
    this.actionDecisionTimerSec -= dt;
    if (this.actionDecisionTimerSec > 0) return;
    this.actionDecisionTimerSec = carrierHasAdvantage
      ? 0.30 + Math.random() * 0.22
      : 0.42 + Math.random() * 0.32;

    const counts = this.getSkaterCounts(this.period === 4);
    const carrierIsPK =
      carrier.side === 'HOME' ? counts.awayHasPP : counts.homeHasPP;

    // 100% immediate high-danger wrist shot when completely alone in front of the goalie!
    if (isAloneInFront) {
      const targetNetSide: 'HOME' | 'AWAY' = carrier.side === 'HOME' ? 'AWAY' : 'HOME';
      const netX = targetNetSide === 'HOME' ? -GOAL_LINE_X : GOAL_LINE_X;
      const dx = netX - carrier.x;
      const dy = (Math.random() - 0.5) * 1.15 - carrier.y;
      const d = Math.max(0.6, Math.hypot(dx, dy));
      this.puck.carrierId = null;
      this.puck.shotOriginX = carrier.x;
      this.puck.shotOriginY = carrier.y;
      this.puck.flightKind = 'SHOT';
      this.puck.intendedGoalSide = targetNetSide;
      this.puck.flightElapsedSec = 0;
      this.puck.vx = (dx / d) * 26.0;
      this.puck.vy = (dy / d) * 26.0;
      carrier.pickupCooldownSec = 0.4;
      this.emitAudio({ type: 'SLAP', power: 'wrist' });
      this.liveTickerText = `${carrier.slot.template.lastName} zakončuje sám před brankářem!`;
      return;
    }

    // Shorthanded conservative PK clearing / dump-and-change!
    if (carrierIsPK && relX < -BLUE_LINE_X && Math.random() < 0.72) {
      this.puck.carrierId = null;
      this.puck.shotOriginX = carrier.x;
      this.puck.shotOriginY = carrier.y;
      this.puck.flightKind = 'CLEAR';
      this.puck.vx = attDir * 22.0;
      this.puck.vy = (Math.random() - 0.5) * 7.5;
      carrier.pickupCooldownSec = 0.5;
      this.emitAudio({ type: 'SLAP', power: 'slap' });
      const team = carrier.side === 'HOME' ? this.homeTeam : this.awayTeam;
      this.liveTickerText = formatStoppageText('PK_CLEAR', team.name).headline;
      return;
    }
    if (carrierIsPK && relX >= -BLUE_LINE_X && defsBetween.length >= 1 && Math.random() < 0.7) {
      this.puck.carrierId = null;
      this.puck.shotOriginX = carrier.x;
      this.puck.shotOriginY = carrier.y;
      this.puck.flightKind = 'DUMP';
      this.puck.vx = attDir * 19.0;
      this.puck.vy = (carrier.y >= 0 ? -1 : 1) * 5.2;
      carrier.pickupCooldownSec = 0.5;
      this.liveTickerText = `${carrier.slot.template.lastName} nahazuje kotouč do hloubky, aby oslabení mohlo vystřídat.`;
      return;
    }

    // Evaluate Shot Geometry & Open Pass Corridors
    const targetNetSide: 'HOME' | 'AWAY' = carrier.side === 'HOME' ? 'AWAY' : 'HOME';
    const targetGoalie = targetNetSide === 'HOME' ? this.homeGoalie : this.awayGoalie;
    const canShoot = relX > 10.8 && relX < GOAL_LINE_X - 0.55;
    const shotGeo = canShoot
      ? evaluateShotGeometry(carrier, targetNetSide, teammates, opponents, targetGoalie, carrier.id)
      : null;

    const shootBias =
      carrier.side === 'AWAY'
        ? 0.56 + this.aiStyle.shootBias + (carrierHasAdvantage ? 0.14 : 0)
        : this.tactics.shooting === 'SHOOT_OFTEN'
        ? 0.64 + (carrierHasAdvantage ? 0.12 : 0)
        : this.tactics.shooting === 'PATIENT_COMBO'
        ? 0.36 + (carrierHasAdvantage ? 0.1 : 0)
        : 0.50 + (carrierHasAdvantage ? 0.12 : 0);

    const openTeammates = teammates.filter(
      (tm) =>
        tm.id !== carrier.id &&
        !tm.changingToSlot &&
        tm.recoverySec <= 0 &&
        (relX > BLUE_LINE_X + 2
          ? tm.x * attDir > BLUE_LINE_X + 0.5
          : tm.x * attDir >= carrier.x * attDir - 4.5)
    );

    const scoredPasses = openTeammates
      .map((tm) => {
        const corr = evaluatePassCorridor(carrier, tm, opponents);
        const advanceBonus = tm.x * attDir > carrier.x * attDir ? 0.16 : 0;
        const pointCycleBonus =
          relX > 17.5 && (tm.roleOnIce === 'LD' || tm.roleOnIce === 'RD') ? 0.18 : 0;
        const utility = (1 - corr.laneRisk01) + advanceBonus + pointCycleBonus;
        return { tm, corr, utility };
      })
      .sort((a, b) => b.utility - a.utility);

    if (shotGeo && (shotGeo.geometryBonus >= 2 || Math.random() < shootBias)) {
      const netX = targetNetSide === 'HOME' ? -GOAL_LINE_X : GOAL_LINE_X;
      const dx = netX - carrier.x;
      const dy = (Math.random() - 0.5) * 1.3 - carrier.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      this.puck.carrierId = null;
      this.puck.shotOriginX = carrier.x;
      this.puck.shotOriginY = carrier.y;
      this.puck.flightKind = 'SHOT';
      this.puck.intendedGoalSide = targetNetSide;
      this.puck.flightElapsedSec = 0;
      this.puck.vx = (dx / d) * 24.5;
      this.puck.vy = (dy / d) * 24.5;
      carrier.pickupCooldownSec = 0.4;
      this.emitAudio({ type: 'SLAP', power: relX < 16 ? 'slap' : 'wrist' });
      this.liveTickerText = `${carrier.slot.template.lastName} pálí na branku!`;
      return;
    }

    if (scoredPasses.length > 0 && scoredPasses[0].corr.laneRisk01 < 0.72) {
      const best = scoredPasses[0].tm;
      const dx = best.x + best.vx * 0.24 - carrier.x;
      const dy = best.y + best.vy * 0.24 - carrier.y;
      const d = Math.max(0.8, Math.hypot(dx, dy));
      this.puck.carrierId = null;
      this.puck.shotOriginX = carrier.x;
      this.puck.shotOriginY = carrier.y;
      this.puck.flightKind = 'PASS';
      this.puck.passTargetId = best.id;
      this.puck.flightElapsedSec = 0;
      this.puck.vx = (dx / d) * 18.0;
      this.puck.vy = (dy / d) * 18.0;
      carrier.pickupCooldownSec = 0.45;
      this.liveTickerText = `${carrier.slot.template.lastName} kombinuje s ${best.slot.template.lastName}.`;
      return;
    }

    // Fallback chip/dump or corner cycle when pressured with no pass/shot lane (prevents stalling!)
    const nearestOppDist = opponents.reduce(
      (best, o) => (!o.changingToSlot ? Math.min(best, dist2D(o.x, o.y, carrier.x, carrier.y)) : best),
      999
    );
    if (nearestOppDist < 2.2 || relX >= GOAL_LINE_X - 0.55) {
      this.puck.carrierId = null;
      this.puck.shotOriginX = carrier.x;
      this.puck.shotOriginY = carrier.y;
      this.puck.flightKind = 'DUMP';
      this.puck.vx = relX >= GOAL_LINE_X - 0.55 ? -attDir * 10.5 : attDir * 14.5;
      this.puck.vy = (carrier.y >= 0 ? -1 : 1) * 8.2;
      carrier.pickupCooldownSec = 0.55;
      this.liveTickerText = `${carrier.slot.template.lastName} nahazuje puk po mantinelu do prostoru.`;
    }
  }

  private resolveRoutineShotAtNet(goalSide: 'HOME' | 'AWAY', goalie: SimGoalieEntity): void {
    const shooterSide: 'HOME' | 'AWAY' = goalSide === 'AWAY' ? 'HOME' : 'AWAY';
    const attStats = shooterSide === 'HOME' ? this.homeStats : this.awayStats;
    const pIdx = Math.min(3, this.period - 1);
    const shooter =
      this.puck.lastTouchSlot ??
      (shooterSide === 'HOME' ? this.homeTeam.lines[0].c : this.awayTeam.lines[0].c);

    this.puck.intendedGoalSide = null;

    // If net is empty on a routine perimeter shot, defenseman sweeps it out from crease!
    if (goalie.isOffIce) {
      const defStats = goalSide === 'HOME' ? this.homeStats : this.awayStats;
      defStats.blockedShots += 1;
      defStats.periodBlocks[pIdx] += 1;
      this.puck.flightKind = 'LOOSE';
      this.puck.vx = goalSide === 'HOME' ? 8.5 : -8.5;
      this.puck.vy = (Math.random() - 0.5) * 9;
      return;
    }

    const roll = Math.random();
    if (roll < 0.22) {
      // Shot wide off the end boards!
      attStats.shotsWide += 1;
      this.ensureStatLine(shooter, shooterSide).shotsWide += 1;
      this.puck.flightKind = 'LOOSE';
      this.puck.vx = -this.puck.vx * 0.42;
      this.puck.vy = (Math.random() < 0.5 ? 1 : -1) * 7.5;
      this.liveTickerText = `${shooter.template.lastName} minul branku ${goalie.slot.template.lastName}.`;
      return;
    }

    // Saved shot on goal!
    attStats.shots += 1;
    attStats.periodShots[pIdx] += 1;
    this.ensureStatLine(shooter, shooterSide).shots += 1;
    const gSt = this.ensureStatLine(goalie.slot, goalSide);
    gSt.shotsAgainst += 1;
    gSt.saves += 1;
    goalie.butterflySec = 0.85;
    this.emitAudio({ type: 'SAVE' });

    const gSub = getEffectiveGoalieSubAttributes(goalie.slot.template, goalie.slot.instance, {
      energy: goalie.stamina,
    });

    // High shot deflection off mask/shoulder into protective netting
    if (Math.random() < 0.09) {
      const gTeam = goalSide === 'HOME' ? this.homeTeam : this.awayTeam;
      const txt = formatStoppageText('NETTING', gTeam.name);
      this.pushEvent({
        period: this.period,
        timeStr: formatClockAsc(this.clockSec),
        cumTimeStr: formatCumulativeClock(this.period, this.clockSec),
        teamSide: goalSide,
        kind: 'STOPPAGE',
        importance: 'DETAIL',
        headline: txt.headline,
        detail: txt.detail,
      });
      const refY = Math.abs(this.puck.shotOriginY) > 0.4 ? this.puck.shotOriginY : this.puck.y;
      const spot: FaceoffSpotId =
        goalSide === 'AWAY'
          ? refY < 0
            ? 'AWAY_TOP'
            : 'AWAY_BOT'
          : refY < 0
          ? 'HOME_TOP'
          : 'HOME_BOT';
      this.triggerWhistleStoppage(spot, 'PUK V OCHRANNÉ SÍTI');
      return;
    }

    // Traffic-aware goalie freeze probability
    const opps = goalSide === 'HOME' ? this.awaySkaters : this.homeSkaters;
    const mates = goalSide === 'HOME' ? this.homeSkaters : this.awaySkaters;
    const counts = this.getSkaterCounts(this.period === 4);
    const goalieSideIsPK = goalSide === 'HOME' ? counts.awayHasPP : counts.homeHasPP;
    const nearOpps = opps.filter(
      (o) => !o.changingToSlot && dist2D(o.x, o.y, goalie.x, goalie.y) < 5.5
    ).length;
    const crashOpps = opps.filter(
      (o) => !o.changingToSlot && dist2D(o.x, o.y, goalie.x, goalie.y) < 3.2
    ).length;

    let freezeProb = 0.09;
    if (nearOpps >= 2 || crashOpps >= 1 || goalieSideIsPK) {
      freezeProb = 0.72 + ((gSub.tlu - 50) / 49) * 0.18;
    } else if (nearOpps === 1) {
      freezeProb = 0.30 + ((gSub.tlu - 50) / 49) * 0.14;
    }

    if (Math.random() < freezeProb) {
      const txt =
        nearOpps >= 2 || crashOpps >= 1
          ? formatStoppageText('GOALIE_FREEZE', '', goalie.slot.template.lastName)
          : formatShotSaveText(shooter.template.lastName, goalie.slot.template.lastName, true);
      if (nearOpps >= 2 || crashOpps >= 1 || Math.random() < 0.55) {
        this.pushEvent({
          period: this.period,
          timeStr: formatClockAsc(this.clockSec),
          cumTimeStr: formatCumulativeClock(this.period, this.clockSec),
          teamSide: goalSide,
          kind: 'SAVE',
          importance: 'DETAIL',
          headline: txt.headline,
          detail: txt.detail,
        });
      } else {
        this.liveTickerText = txt.headline;
      }
      const refY = Math.abs(this.puck.shotOriginY) > 0.4 ? this.puck.shotOriginY : this.puck.y;
      const spot: FaceoffSpotId =
        goalSide === 'AWAY'
          ? refY < 0
            ? 'AWAY_TOP'
            : 'AWAY_BOT'
          : refY < 0
          ? 'HOME_TOP'
          : 'HOME_BOT';
      this.triggerWhistleStoppage(spot, 'BRANKÁŘ DRŽÍ PUK');
    } else if (nearOpps === 0 && !goalieSideIsPK) {
      // Unpressured goalie moves puck cleanly to nearby D-man to keep flow alive!
      const openDef = mates
        .filter(
          (m) =>
            !m.changingToSlot &&
            m.recoverySec <= 0 &&
            (m.roleOnIce === 'LD' || m.roleOnIce === 'RD') &&
            dist2D(m.x, m.y, goalie.x, goalie.y) < 9.0
        )
        .sort((a, b) => dist2D(a.x, a.y, goalie.x, goalie.y) - dist2D(b.x, b.y, goalie.x, goalie.y))[0];
      if (openDef) {
        const dx = openDef.x - goalie.x;
        const dy = openDef.y - goalie.y;
        const d = Math.max(0.6, Math.hypot(dx, dy));
        this.puck.carrierId = null;
        this.puck.shotOriginX = goalie.x;
        this.puck.shotOriginY = goalie.y;
        this.puck.flightKind = 'PASS';
        this.puck.passTargetId = openDef.id;
        this.puck.flightElapsedSec = 0;
        this.puck.lastTouchSide = goalSide;
        this.puck.lastTouchSlot = goalie.slot;
        this.puck.vx = (dx / d) * 14.5;
        this.puck.vy = (dy / d) * 14.5;
        this.liveTickerText = `${goalie.slot.template.lastName} rychle rozehrává na ${openDef.slot.template.lastName}.`;
      } else {
        this.puck.flightKind = 'REBOUND';
        this.puck.x = goalie.x + (goalSide === 'AWAY' ? -0.9 : 0.9);
        this.puck.vx = (goalSide === 'AWAY' ? -1 : 1) * (4.5 + Math.random() * 3.5);
        this.puck.vy = (Math.random() < 0.5 ? 1 : -1) * (6.5 + Math.random() * 3.0);
        this.liveTickerText = `${goalie.slot.template.lastName} vyrazil střelu ${shooter.template.lastName} do rohu.`;
      }
    } else {
      // Rebound steered into corner!
      this.puck.flightKind = 'REBOUND';
      this.puck.x = goalie.x + (goalSide === 'AWAY' ? -0.9 : 0.9);
      this.puck.vx = (goalSide === 'AWAY' ? -1 : 1) * (4.5 + Math.random() * 3.5);
      this.puck.vy = (Math.random() < 0.5 ? 1 : -1) * (6.5 + Math.random() * 3.0);
      this.liveTickerText = `${goalie.slot.template.lastName} vyrazil střelu ${shooter.template.lastName} do rohu.`;
    }
  }

  private handlePeriodBuzzer(): void {
    this.emitAudio({ type: 'BUZZER' });
    this.delayedPenalty = null;

    if (this.period <= 3) {
      // Intermission Stamina recovery + clean ice resurface!
      for (const [side, team] of [
        ['HOME', this.homeTeam],
        ['AWAY', this.awayTeam],
      ] as const) {
        const seen = new Set<string>();
        for (const l of team.lines) {
          for (const sk of [l.lw, l.c, l.rw, l.ld, l.rd]) {
            if (seen.has(sk.template.id)) continue;
            seen.add(sk.template.id);
            const st = this.ensureStatLine(sk, side);
            const vyd = getEffectiveSkaterSubAttributes(sk.template, sk.instance).vyd;
            const vydNorm = clamp((vyd - 50) / 49, 0, 1);
            const wearCap = Math.min(100, Math.max(76, 100 - (st.toiSec / 60) * (0.95 - 0.4 * vydNorm)) + 8);
            const curr = this.getPlayerStamina(side, sk);
            this.adjustPlayerStamina(side, sk, Math.min(wearCap - curr, 24));
          }
        }
        this.adjustPlayerStamina(side, team.goalie, 18);
        this.syncLineEnergies(side);
      }

      this.icingLock.HOME = false;
      this.icingLock.AWAY = false;

      this.pushEvent({
        period: this.period,
        timeStr: '20:00',
        cumTimeStr: formatCumulativeClock(this.period, 1200),
        teamSide: this.homeStats.goals >= this.awayStats.goals ? 'HOME' : 'AWAY',
        kind: 'PERIOD_END',
        importance: 'IMPORTANT',
        headline: `Konec ${this.period}. třetiny — stav ${this.homeStats.goals}:${this.awayStats.goals}`,
        detail: `Střely ${this.homeStats.shots}:${this.awayStats.shots} · Buly ${this.homeStats.faceoffsWon}:${this.awayStats.faceoffsWon} · Hity ${this.homeStats.hits}:${this.awayStats.hits} · Bloky ${this.homeStats.blockedShots}:${this.awayStats.blockedShots} · TM ${this.homeStats.penaltyMinutes}:${this.awayStats.penaltyMinutes}`,
      });

      if (this.period === 3 && this.homeStats.goals !== this.awayStats.goals) {
        this.phase = 'MATCH_FINISHED';
        return;
      }
      this.phase = 'PERIOD_ENDED';
      return;
    }

    // Period 4 (3v3 OT) ended tied -> go to Shootout!
    if (this.homeStats.goals !== this.awayStats.goals) {
      this.phase = 'MATCH_FINISHED';
    } else {
      this.wentToOvertime = true;
      this.wentToShootout = true;
      this.prepareShootoutArena();
    }
  }

  public startNextPeriod(): void {
    if (this.phase !== 'PERIOD_ENDED') return;
    // Zamboni resurfaced the ice!
    this.scratches = [];
    this.particles = [];
    this.impactRings = [];
    this.interactiveMomentsThisPeriod = 0;
    this.interactiveCooldownGameSec = 28;

    // Return any players whose locker-room treatment completes at start of next period
    const nextCumSec = (this.period < 3 ? this.period : 3) * 1200;
    if (this.tempInjuries.length > 0) {
      const returned: typeof this.tempInjuries = [];
      this.tempInjuries = this.tempInjuries.filter((ti) => {
        if (nextCumSec >= ti.returnAtCumSec) {
          returned.push(ti);
          return false;
        }
        return true;
      });
      for (const r of returned) {
        this.pushEvent({
          period: this.period < 3 ? ((this.period + 1) as 2 | 3) : 4,
          timeStr: '00:00',
          cumTimeStr: formatCumulativeClock(this.period < 3 ? ((this.period + 1) as 2 | 3) : 4, 0),
          teamSide: r.side,
          kind: 'INJURY',
          importance: 'IMPORTANT',
          headline: `#${r.slot.template.number} ${r.slot.template.fullName} se po přestávce vrací do zápasu!`,
          detail: 'Po ošetření v kabině je připraven naskočit do hry.',
        });
      }
    }

    if (this.period < 3) {
      this.period = (this.period + 1) as 2 | 3;
      this.clockSec = 0;
      this.setupFaceoff('CENTER', true);
    } else if (this.period === 3) {
      this.wentToOvertime = true;
      this.homeTeam.isGoaliePulled = false;
      this.awayTeam.isGoaliePulled = false;
      this.period = 4;
      this.clockSec = 0;
      this.setupFaceoff('CENTER', true);
      this.liveTickerText = 'Prodloužení 3 na 3! Náhlá smrt — první gól rozhoduje!';
    }
  }

  // ================= COACH ACTIONS =================

  public useCoachTimeout(side: 'HOME' | 'AWAY' = 'HOME'): boolean {
    if (side === 'HOME' && !this.homeTimeoutLeft) return false;
    if (side === 'AWAY' && !this.awayTimeoutLeft) return false;
    if (side === 'HOME') this.homeTimeoutLeft = false;
    else this.awayTimeoutLeft = false;

    const team = side === 'HOME' ? this.homeTeam : this.awayTeam;
    const seen = new Set<string>();
    for (const l of team.lines) {
      for (const sk of [l.lw, l.c, l.rw, l.ld, l.rd]) {
        if (seen.has(sk.template.id)) continue;
        seen.add(sk.template.id);
        this.adjustPlayerStamina(side, sk, 28);
      }
    }
    this.adjustPlayerStamina(side, team.goalie, 18);
    this.syncLineEnergies(side);
    for (const ent of side === 'HOME' ? this.homeSkaters : this.awaySkaters) {
      ent.stamina = this.getPlayerStamina(side, ent.slot);
    }
    this.icingLock[side] = false;
    this.shiftMomentum(side === 'HOME' ? 22 : -22);
    this.emitAudio({ type: 'WHISTLE', style: 'stoppage' });

    this.pushEvent({
      period: this.period,
      timeStr: formatClockAsc(this.clockSec),
      cumTimeStr: formatCumulativeClock(this.period, this.clockSec),
      teamSide: side,
      kind: 'TIMEOUT',
      importance: 'IMPORTANT',
      headline: `Oddechový čas: ${team.name}`,
      detail: 'Trenér uklidnil tým, zastavil tlak soupeře a doplnil +28 % staminy všem formacím.',
    });
    return true;
  }

  public togglePullGoalie(side: 'HOME' | 'AWAY', pulled?: boolean): void {
    const team = side === 'HOME' ? this.homeTeam : this.awayTeam;
    const next = pulled ?? !team.isGoaliePulled;
    if (team.isGoaliePulled === next) return;
    team.isGoaliePulled = next;

    const gEnt = side === 'HOME' ? this.homeGoalie : this.awayGoalie;
    if (next) {
      gEnt.skatingToBench = true;
    } else {
      gEnt.skatingToBench = false;
      gEnt.isOffIce = false;
      gEnt.x = BENCH_DOORS[side].x;
      gEnt.y = BENCH_DOORS[side].y + 0.4;
    }

    this.pushEvent({
      period: this.period,
      timeStr: formatClockAsc(this.clockSec),
      cumTimeStr: formatCumulativeClock(this.period, this.clockSec),
      teamSide: side,
      kind: 'GOALIE_PULL',
      importance: 'IMPORTANT',
      headline: next
        ? `${team.goalie.template.lastName} spěchá na střídačku — hra bez brankáře!`
        : `${team.goalie.template.lastName} se vrací zpět do brankoviště`,
      detail: next
        ? `${team.name} posílá na led šestého hráče do pole!`
        : 'Tým znovu obsazuje branku.',
    });
  }

  public swapActiveGoalie(side: 'HOME' | 'AWAY', reasonText?: string): boolean {
    const team = side === 'HOME' ? this.homeTeam : this.awayTeam;
    if (team.starterGoalie.template.id === team.backupGoalie.template.id) return false;

    const outgoing = team.goalie;
    const nextRole = team.activeGoalieRole === 'STARTER' ? 'BACKUP' : 'STARTER';
    const incoming = nextRole === 'BACKUP' ? team.backupGoalie : team.starterGoalie;
    team.activeGoalieRole = nextRole;
    team.goalie = incoming;
    team.isGoaliePulled = false;

    const gEnt = side === 'HOME' ? this.homeGoalie : this.awayGoalie;
    gEnt.slot = incoming;
    gEnt.id = `${side}:G:${incoming.template.id}`;
    gEnt.stamina = this.getPlayerStamina(side, incoming);
    gEnt.skatingToBench = false;
    gEnt.isOffIce = false;

    this.shiftMomentum(side === 'HOME' ? 10 : -10);
    this.pushEvent({
      period: this.period,
      timeStr: formatClockAsc(this.clockSec),
      cumTimeStr: formatCumulativeClock(this.period, this.clockSec),
      teamSide: side,
      kind: 'GOALIE_CHANGE',
      importance: 'IMPORTANT',
      headline: `Střídání brankářů (${team.shortCode}): ${incoming.template.fullName}`,
      detail:
        reasonText ??
        `Z ledu odchází ${outgoing.template.fullName}, do branky nastupuje ${incoming.template.fullName}.`,
    });
    return true;
  }

  // ================= LIVE 2D SHOOTOUT =================

  public prepareShootoutArena(): void {
    this.phase = 'SHOOTOUT_READY';
    this.homeSkaters = [];
    this.awaySkaters = [];
    this.homeGoalie.isOffIce = false;
    this.homeGoalie.skatingToBench = false;
    this.homeGoalie.x = -GOAL_LINE_X + 0.8;
    this.homeGoalie.y = 0;
    this.awayGoalie.isOffIce = false;
    this.awayGoalie.skatingToBench = false;
    this.awayGoalie.x = GOAL_LINE_X - 0.8;
    this.awayGoalie.y = 0;
    this.puck.carrierId = null;
    this.puck.x = 0;
    this.puck.y = 0;
    this.puck.vx = 0;
    this.puck.vy = 0;
    this.scratches = [];
    this.liveTickerText = 'Samostatné nájezdy začínají!';
  }

  public getTopShootoutOrder(side: 'HOME' | 'AWAY'): MatchRosterSlot[] {
    const team = side === 'HOME' ? this.homeTeam : this.awayTeam;
    if (team.shootoutPickOrder.length >= 5) return team.shootoutPickOrder;
    const map = new Map<string, MatchRosterSlot>();
    for (const l of team.lines) {
      for (const s of [l.lw, l.c, l.rw, l.ld, l.rd]) {
        if (!map.has(s.template.id)) map.set(s.template.id, s);
      }
    }
    return [...map.values()].sort((a, b) => {
      const ea = getEffectiveSkaterSubAttributes(a.template, a.instance, { isClutchMoment: true });
      const eb = getEffectiveSkaterSubAttributes(b.template, b.instance, { isClutchMoment: true });
      return eb.unik + Math.max(eb.kli, eb.zap) - (ea.unik + Math.max(ea.kli, ea.zap));
    });
  }

  public evaluateShootoutAttempt(
    shooter: MatchRosterSlot,
    goalie: MatchRosterSlot,
    goalieSide: 'HOME' | 'AWAY',
    tacticalChoice?: ShootoutTacticalChoice
  ): ShootoutAttemptResult {
    const sEff = getEffectiveSkaterSubAttributes(shooter.template, shooter.instance, {
      isClutchMoment: true,
    });
    const gEff = getEffectiveGoalieSubAttributes(goalie.template, goalie.instance, {
      isClutchMoment: true,
    });

    let { sVal, gVal, finishStyle } = computeOneOnZeroScores(sEff, gEff, false);
    let konVal = sEff.kon;

    if (tacticalChoice === 'DEKE') {
      sVal = Math.round(0.48 * sEff.unik + 0.37 * sEff.kli + 0.15 * sEff.clu);
      gVal = Math.round(0.46 * gEff.uni + 0.32 * gEff.hpk + 0.12 * gEff.zak + 0.1 * gEff.gclu);
      finishStyle = 'DEKE';
    } else if (tacticalChoice === 'HIGH_SHOT') {
      sVal = Math.round(0.44 * sEff.unik + 0.41 * sEff.zap + 0.15 * sEff.clu);
      gVal = Math.round(0.42 * gEff.uni + 0.28 * gEff.lap + 0.18 * gEff.uhl + 0.12 * gEff.gclu);
      finishStyle = 'SHOT';
    } else if (tacticalChoice === 'FIVE_HOLE') {
      sVal = Math.round(0.42 * sEff.unik + 0.33 * sEff.zap + 0.25 * sEff.clu);
      gVal = Math.round(0.42 * gEff.uni + 0.34 * gEff.bet + 0.14 * gEff.hlo + 0.1 * gEff.gclu);
      finishStyle = 'SHOT';
      konVal = Math.min(99, sEff.kon + 8);
    } else if (tacticalChoice === 'GOALIE_POKE') {
      gVal = Math.round(0.45 * gEff.uni + 0.38 * gEff.hpk + 0.17 * gEff.gclu);
    } else if (tacticalChoice === 'GOALIE_ANGLE') {
      gVal = Math.round(0.42 * gEff.uni + 0.34 * gEff.uhl + 0.24 * gEff.lap);
    } else if (tacticalChoice === 'GOALIE_BUTTERFLY') {
      gVal = Math.round(0.42 * gEff.uni + 0.34 * gEff.bet + 0.24 * gEff.zak);
    }

    const duel = resolveLogisticDuel(sVal, gVal, 0.082, -0.52, konVal);
    const gSt = this.ensureStatLine(goalie, goalieSide);
    gSt.shootoutShotsAgainst += 1;

    const shooterSide: 'HOME' | 'AWAY' = goalieSide === 'AWAY' ? 'HOME' : 'AWAY';
    const shooterStats = shooterSide === 'HOME' ? this.homeStats : this.awayStats;

    let outcome: ShootoutOutcome;
    let visualOutcome: 'GOAL_HOME' | 'GOAL_AWAY' | 'GOALIE_SAVE' | 'POST_HIT';
    let isGoal = false;
    let hitPost = false;
    let summaryText = '';

    if (duel.success) {
      outcome = 'GOAL';
      visualOutcome = shooterSide === 'HOME' ? 'GOAL_HOME' : 'GOAL_AWAY';
      isGoal = true;
      summaryText =
        finishStyle === 'DEKE'
          ? `${shooter.template.lastName} rozhýbal ${goalie.template.lastName} blafákem a skóroval do odkryté brány!`
          : `${shooter.template.lastName} zavěsil švihem přesně nad beton ${goalie.template.lastName}!`;
    } else {
      const postProb = finishStyle === 'SHOT' ? 0.16 : 0.1;
      hitPost = Math.random() < postProb;
      if (hitPost) {
        outcome = 'POST';
        visualOutcome = 'POST_HIT';
        shooterStats.postsHit += 1;
        this.ensureStatLine(shooter, shooterSide).postsHit += 1;
        summaryText = `Tyčka! ${shooter.template.lastName} rozezvučel konstrukci za ${goalie.template.lastName}!`;
      } else {
        outcome = 'SAVE';
        visualOutcome = 'GOALIE_SAVE';
        gSt.shootoutSaves += 1;
        summaryText = `${goalie.template.lastName} vychytal nájezd ${shooter.template.lastName}!`;
      }
    }

    return {
      outcome,
      visualOutcome,
      isGoal,
      hitPost,
      finishStyle,
      shooterScore: sVal,
      goalieScore: gVal,
      probPct: clamp(Math.round(duel.prob * 100), 18, 88),
      summaryText,
    };
  }

  /**
   * Launches a live 2D full-ice shootout run from center ice (0,0) all the way to the crease!
   */
  public startLiveShootoutRun(
    shooterSide: 'HOME' | 'AWAY',
    shooter: MatchRosterSlot,
    tacticalChoice?: ShootoutTacticalChoice
  ): ShootoutAttemptResult {
    const goalieSide: 'HOME' | 'AWAY' = shooterSide === 'HOME' ? 'AWAY' : 'HOME';
    const goalieSlot = goalieSide === 'AWAY' ? this.awayGoalie.slot : this.homeGoalie.slot;
    const res = this.evaluateShootoutAttempt(shooter, goalieSlot, goalieSide, tacticalChoice);

    const dir = shooterSide === 'HOME' ? 1 : -1;
    const skEnt: SimSkaterEntity = {
      id: `${shooterSide}:${shooter.template.id}`,
      side: shooterSide,
      slot: shooter,
      roleOnIce: 'C',
      x: 0,
      y: 0,
      vx: dir * 6.5,
      vy: 0,
      heading: dir > 0 ? 0 : Math.PI,
      stickAngle: dir > 0 ? 0.2 : Math.PI + 0.2,
      targetX: dir * 21.5,
      targetY: 0,
      stamina: 100,
      recoverySec: 0,
      celebrateSec: 0,
      changingToSlot: null,
      pickupCooldownSec: 0,
    };

    if (shooterSide === 'HOME') {
      this.homeSkaters = [skEnt];
      this.awaySkaters = [];
    } else {
      this.awaySkaters = [skEnt];
      this.homeSkaters = [];
    }

    this.givePuckToSkater(skEnt, null);
    this.emitAudio({ type: 'WHISTLE', style: 'faceoff' });
    this.shootoutLiveRun = {
      side: shooterSide,
      shooterSlot: shooter,
      goalieSlot,
      result: res,
      elapsedSec: 0,
      durationSec: 2.35,
      shotFired: false,
      completed: false,
    };
    this.phase = 'SHOOTOUT_SKATING';
    this.liveTickerText = `Nájezd: #${shooter.template.number} ${shooter.template.fullName} vs. ${goalieSlot.template.lastName}...`;
    return res;
  }

  private stepShootoutSkating(dt: number): void {
    const run = this.shootoutLiveRun;
    if (!run) return;
    run.elapsedSec += dt;

    const sk = run.side === 'HOME' ? this.homeSkaters[0] : this.awaySkaters[0];
    const dir = run.side === 'HOME' ? 1 : -1;
    const goalie = run.side === 'HOME' ? this.awayGoalie : this.homeGoalie;

    if (sk) {
      if (run.elapsedSec < 1.45) {
        // Serpentine NHL shootout approach!
        const sway = Math.sin(run.elapsedSec * 4.2) * 3.4;
        sk.targetX = dir * 22.2;
        sk.targetY = sway;
        stepSkaterKinematics(sk, dt * 1.25, true, true);
        this.syncCarriedPuck();
      } else {
        if (!run.shotFired) {
          run.shotFired = true;
          this.puck.carrierId = null;
          const netX = dir * GOAL_LINE_X;
          const targetY = run.result.isGoal ? 0.52 : run.result.hitPost ? 1.05 : 0.1;
          const dx = netX - sk.x;
          const dy = targetY - sk.y;
          const d = Math.max(0.5, Math.hypot(dx, dy));
          this.puck.vx = (dx / d) * 24;
          this.puck.vy = (dy / d) * 24;
          this.puck.flightKind = 'SHOT';
          this.emitAudio({ type: 'SLAP', power: 'wrist' });
          sk.targetX = dir * 22.5;
          sk.targetY = dir * 4.5;
        }
        stepSkaterKinematics(sk, dt, true, false);
        this.puck.x += this.puck.vx * dt;
        this.puck.y += this.puck.vy * dt;
        this.updatePuckTrail(dt);

        const reachedNet = dir > 0 ? this.puck.x >= GOAL_LINE_X - 0.3 : this.puck.x <= -GOAL_LINE_X + 0.3;
        if (reachedNet && !run.completed) {
          run.completed = true;
          goalie.butterflySec = 1.0;
          if (run.result.isGoal) {
            this.puck.vx = 0;
            this.puck.vy = 0;
            this.puck.x = dir * (GOAL_LINE_X + 0.55);
            this.goalLampSide = run.side === 'HOME' ? 'AWAY' : 'HOME';
            this.goalLampTimerSec = 1.5;
            this.emitAudio({ type: 'GOAL_HORN', side: run.side });
            sk.celebrateSec = 1.2;
          } else if (run.result.hitPost) {
            this.emitAudio({ type: 'POST' });
            this.cameraShake = 0.35;
            this.puck.vx = -dir * 7.5;
            this.puck.vy = 8.5;
          } else {
            this.emitAudio({ type: 'SAVE' });
            this.puck.vx = -dir * 5.0;
            this.puck.vy = -6.5;
          }
          this.liveTickerText = run.result.summaryText;
        }
      }
    }

    stepGoalieKinematics(goalie, this.puck, dt, true);

    if (run.elapsedSec >= run.durationSec) {
      this.phase = 'SHOOTOUT_READY';
    }
  }

  public finalizeShootoutWinner(
    winSide: 'HOME' | 'AWAY',
    decidingShooter: MatchRosterSlot,
    homeSoGoals: number,
    awaySoGoals: number
  ): void {
    this.wentToOvertime = true;
    this.wentToShootout = true;
    const st = winSide === 'HOME' ? this.homeStats : this.awayStats;
    st.goals += 1;
    st.periodGoals[3] += 1;
    const ds = this.ensureStatLine(decidingShooter, winSide);
    ds.goals += 1;
    ds.gwGoals += 1;
    this.lastGoalSide = winSide;
    this.lastScorerStatKey = `${winSide}:${decidingShooter.template.id}`;

    this.pushEvent({
      period: 5,
      timeStr: 'SN',
      cumTimeStr: '65:00',
      teamSide: winSide,
      kind: 'SHOOTOUT',
      importance: 'GOAL',
      strengthBadge: 'SN',
      goalMethod: 'SHOOTOUT',
      isClutch: true,
      headline: `ROZHODUJÍCÍ NÁJEZD! ${decidingShooter.template.fullName} rozhodl (${homeSoGoals}:${awaySoGoals})!`,
      detail: `Vítězný bod v nájezdech bere ${
        winSide === 'HOME' ? this.homeTeam.shortCode : this.awayTeam.shortCode
      }.`,
      duelBadge: `Nájezdy ${homeSoGoals}:${awaySoGoals}`,
    });
    this.phase = 'MATCH_FINISHED';
  }

  public skipRemainingToFinish(): MatchSimulationResult {
    let safety = 0;
    while (
      this.phase !== 'MATCH_FINISHED' &&
      this.phase !== 'SHOOTOUT_READY' &&
      safety < 25000
    ) {
      safety += 1;
      if (this.phase === 'PERIOD_ENDED') {
        this.startNextPeriod();
      } else {
        this.step(0.08, true);
      }
    }

    if (this.phase === 'SHOOTOUT_READY' || this.homeStats.goals === this.awayStats.goals) {
      this.autoResolveShootout();
    }
    this.activeStoppageBanner = null;
    this.situationLeadInSec = 0;
    this.phase = 'MATCH_FINISHED';
    return this.buildFinalResult();
  }

  public autoResolveShootout(): void {
    this.wentToOvertime = true;
    this.wentToShootout = true;
    const hOrder = this.getTopShootoutOrder('HOME');
    const aOrder = this.getTopShootoutOrder('AWAY');
    let hGoals = 0;
    let aGoals = 0;
    let round = 0;
    let hero = hOrder[0];

    while (round < 10) {
      const hs = hOrder[round % hOrder.length];
      const as = aOrder[round % aOrder.length];
      const hTry = this.evaluateShootoutAttempt(hs, this.awayTeam.goalie, 'AWAY');
      if (hTry.isGoal) {
        hGoals += 1;
        hero = hs;
      }
      const aTry = this.evaluateShootoutAttempt(as, this.homeTeam.goalie, 'HOME');
      if (aTry.isGoal) {
        aGoals += 1;
        if (aGoals > hGoals) hero = as;
      }
      round += 1;
      if (round >= 5 && hGoals !== aGoals) break;
      if (round < 5) {
        const rem = 5 - round;
        if (hGoals > aGoals + rem || aGoals > hGoals + rem) break;
      }
    }

    const winSide: 'HOME' | 'AWAY' =
      hGoals > aGoals ? 'HOME' : aGoals > hGoals ? 'AWAY' : Math.random() < 0.5 ? 'HOME' : 'AWAY';
    if (hGoals === aGoals) {
      if (winSide === 'HOME') {
        hGoals += 1;
        hero = hOrder[0];
      } else {
        aGoals += 1;
        hero = aOrder[0];
      }
    }
    this.finalizeShootoutWinner(winSide, hero, hGoals, aGoals);
  }

  public buildFinalResult(): MatchSimulationResult {
    const winner: 'HOME' | 'AWAY' =
      this.homeStats.goals >= this.awayStats.goals ? 'HOME' : 'AWAY';

    const gwgKey =
      winner === 'HOME'
        ? this.homeGwgCandidateKey ?? (this.lastGoalSide === 'HOME' ? this.lastScorerStatKey : null)
        : this.awayGwgCandidateKey ?? (this.lastGoalSide === 'AWAY' ? this.lastScorerStatKey : null);
    if (gwgKey && this.playerStats[gwgKey] && this.playerStats[gwgKey].gwGoals === 0) {
      this.playerStats[gwgKey].gwGoals = 1;
    }

    const allLines = Object.values(this.playerStats);
    const scoreStar = (p: PlayerMatchStatLine): number => {
      const winBonus = p.teamSide === winner ? 2.5 : 0;
      if (p.position === 'G') {
        if (p.shotsAgainst === 0) return 0;
        const svPct = p.saves / p.shotsAgainst;
        return svPct * 18 + p.saves * 0.35 + p.reboundSaves * 1.4 + winBonus;
      }
      return (
        p.goals * 8.5 +
        p.assists * 5.0 +
        p.shots * 0.6 +
        p.blocks * 1.2 +
        p.hits * 0.9 +
        (p.faceoffsTaken >= 3 ? (p.faceoffsWon / p.faceoffsTaken) * 3.5 : 0) +
        winBonus
      );
    };

    const threeStars = [...allLines]
      .sort((a, b) => scoreStar(b) - scoreStar(a))
      .slice(0, 3);

    return {
      homeTeam: this.homeTeam,
      awayTeam: this.awayTeam,
      homeStats: this.homeStats,
      awayStats: this.awayStats,
      events: [...this.events],
      wentToOvertime: this.wentToOvertime,
      wentToShootout: this.wentToShootout,
      winner,
      threeStars,
      playerStats: { ...this.playerStats },
      lengthMode: this.lengthMode,
      momentumFinal: this.momentum,
    };
  }
}

/**
 * Headless continuous 2D auto-simulation (used by Quick Sim so Quick Sim & Live 2D Match
 * run through the exact same physics, shifts, fatigue, and contextual multi-phase engine!).
 */
export function runContinuous2DAutoSimulation(
  homeSetup: MatchTeamSetup,
  awaySetup: MatchTeamSetup,
  lengthMode: MatchLengthMode = 'STANDARD'
): MatchSimulationResult {
  const engine = new Continuous2DMatchEngine(homeSetup, awaySetup, lengthMode);
  return engine.skipRemainingToFinish();
}
