import {
  GoalieSubAttributes,
  GoalieSubStatKey,
  MatchLengthMode,
  MatchTacticsState,
  SkaterSubAttributes,
  SkaterSubStatKey,
} from '../../types/game';
import {
  getAbilityTargetSubStats,
  getEffectiveGoalieSubAttributes,
  getEffectiveSkaterSubAttributes,
} from '../attributeEngine';
import { StrengthBadge } from '../matchCommentary';
import { GoalMethod, MatchRosterSlot, MatchTeamSetup, resolveLogisticDuel } from '../matchEngine';
import { computePairComboSynergy } from '../matchMoments';
import {
  GOAL_LINE_X,
  PassCorridorEvaluation,
  SimGoalieEntity,
  SimSkaterEntity,
  clamp,
  dist2D,
  evaluatePassCorridor,
  evaluateShotGeometry,
} from './rinkPhysics';

export type ContextualSituationKind =
  | 'BREAKAWAY_1V0'
  | 'BLUE_LINE_DECISION'
  | 'ODD_MAN_RUSH_2V1'
  | 'SLOT_RELEASE'
  | 'OFF_FACEOFF_SETPLAY'
  | 'PHASE2_ONETIMER_FINISH'
  | 'PHASE2_CREASE_REBOUND'
  | 'DEFEND_RUSH_1V1'
  | 'DEFEND_ODD_MAN_2V1'
  | 'GOALIE_CRISIS_SAVE';

export type SituationRoleMode = 'USER_ATTACK' | 'USER_DEFENSE' | 'USER_GOALIE';

export interface TacticalVisualCorridor {
  optionId: string;
  kind: 'PASS' | 'SHOT' | 'DEKE' | 'TIP' | 'HIT' | 'BLOCK' | 'POKE';
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  risk01: number;
  interceptorPos?: { x: number; y: number; reach: number };
  screenerPos?: { x: number; y: number };
}

export interface OpponentReadInsight {
  opponentSlot: MatchRosterSlot;
  opponentStamina: number;
  postureTitle: string;
  postureHint: string;
  strongStat: { code: string; val: number };
  weakStat: { code: string; val: number };
  recommendedOptionId: string;
}

export interface EvaluatedContextualOption {
  id: string;
  label: string;
  shortTag: string;
  description: string;
  actionType: 'SHOT' | 'PASS_TO_PHASE2' | 'TIP_OR_REBOUND' | 'DEKE' | 'DEF_POKE' | 'DEF_HIT' | 'DEF_BLOCK' | 'DEF_COVER_PASS' | 'GOALIE_SAVE';
  /** Primary user actor performing this step */
  actorSlot: MatchRosterSlot;
  actorEntityId: string;
  actorStamina: number;
  /** Optional target teammate (for pass -> phase 2 or point tipper) */
  targetTeammateSlot?: MatchRosterSlot;
  targetTeammateEntityId?: string;
  /** Specific opponent contesting this exact choice (corridor defender or goalie!) */
  opponentSlot: MatchRosterSlot;
  opponentEntityId?: string;
  opponentStamina: number;
  userStats: [{ code: string; key: SkaterSubStatKey | GoalieSubStatKey; val: number }, { code: string; key: SkaterSubStatKey | GoalieSubStatKey; val: number }];
  oppStats: [{ code: string; key: SkaterSubStatKey | GoalieSubStatKey; val: number }, { code: string; key: SkaterSubStatKey | GoalieSubStatKey; val: number }];
  baseUserScore: number;
  baseOppScore: number;
  asymmetryBonus: number;
  geometryBonus: number;
  geometryNote: string;
  synergyBonus: number;
  synergyLabel: string | null;
  chemistryBonus: number;
  tacticalBonus: number;
  momentumBonus: number;
  mismatchPenalty: number;
  abilityName?: string;
  abilityPotentialBoost: number;
  finalUserScoreNoBoost: number;
  finalOppScore: number;
  /** Base win probability without spending a Boost token (12..94) */
  winProbPct: number;
  /** Win probability if Boost token is spent (15..96) */
  boostedWinProbPct: number;
  exploitsWeakness: boolean;
  leadsToPhase2: boolean;
  riskWarning?: string;
  extraUserStaminaCost: number;
  extraOppStaminaCost: number;
  consistencyBonus: number;
  corridor: TacticalVisualCorridor;
}

export interface ActiveContextualSituation {
  id: string;
  kind: ContextualSituationKind;
  phase: 1 | 2;
  roleMode: SituationRoleMode;
  title: string;
  subtitle: string;
  period: 1 | 2 | 3 | 4;
  clockSec: number;
  strengthBadge: StrengthBadge;
  isPowerPlay: boolean;
  isShortHanded: boolean;
  isClutch: boolean;
  /** Focus world point for the dynamic zoom camera */
  cameraFocus: { x: number; y: number; zoom: number };
  primaryActorSlot: MatchRosterSlot;
  primaryActorEntityId: string;
  chainedFromPasserSlot?: MatchRosterSlot;
  chainedPositionBonus?: number;
  opponentInsight: OpponentReadInsight;
  options: EvaluatedContextualOption[];
}

export interface ContextualResolutionOutcome {
  option: EvaluatedContextualOption;
  usedBoost: boolean;
  finalUserScore: number;
  finalOppScore: number;
  effectiveProbPct: number;
  succeeded: boolean;
  margin: number;
  outcomeKind:
    | 'GOAL_HOME'
    | 'GOAL_AWAY'
    | 'POST_HIT'
    | 'GOALIE_SAVE_FREEZE'
    | 'GOALIE_SAVE_REBOUND'
    | 'PASS_COMPLETED_PHASE2'
    | 'PASS_INTERCEPTED'
    | 'SHOT_BLOCKED'
    | 'DEFENSE_STOP_CLEAN'
    | 'DEFENSE_BIG_HIT'
    | 'DEFENSE_PASS_DENIED_PHASE2'
    | 'PENALTY_DRAWN_PP'
    | 'PENALTY_COMMITTED_PK';
  goalMethod?: GoalMethod;
  scorerSlot?: MatchRosterSlot;
  assist1Slot?: MatchRosterSlot | null;
  assist2Slot?: MatchRosterSlot | null;
  nextPhaseSituationKind?: 'PHASE2_ONETIMER_FINISH' | 'PHASE2_CREASE_REBOUND' | 'GOALIE_CRISIS_SAVE';
  nextActorEntityId?: string;
  chainedBonusForPhase2?: number;
  specialBanner?: string;
  duelBadge: string;
}

export interface RinkSituationInput {
  idSeed: number;
  kind: ContextualSituationKind;
  phase?: 1 | 2;
  period: 1 | 2 | 3 | 4;
  clockSec: number;
  homeTeam: MatchTeamSetup;
  awayTeam: MatchTeamSetup;
  homeSkaters: SimSkaterEntity[];
  awaySkaters: SimSkaterEntity[];
  homeGoalie: SimGoalieEntity;
  awayGoalie: SimGoalieEntity;
  actorEntityId: string;
  opponentActorEntityId?: string;
  chainedFromPasserSlot?: MatchRosterSlot;
  chainedPositionBonus?: number;
  tactics: MatchTacticsState;
  momentum: number;
  lengthMode: MatchLengthMode;
  strengthBadge: StrengthBadge;
  isPowerPlay: boolean;
  isShortHanded: boolean;
}

function getSkaterSub(
  slot: MatchRosterSlot,
  stamina: number,
  isClutch: boolean
): SkaterSubAttributes {
  return getEffectiveSkaterSubAttributes(slot.template, slot.instance, {
    assignedSlot: slot.assignedSlot,
    chemistryBonus: slot.chemistryBonus,
    energy: stamina,
    isClutchMoment: isClutch,
  });
}

function getGoalieSub(
  slot: MatchRosterSlot,
  stamina: number,
  isClutch: boolean
): GoalieSubAttributes {
  return getEffectiveGoalieSubAttributes(slot.template, slot.instance, {
    assignedSlot: 'G',
    energy: stamina,
    isClutchMoment: isClutch,
  });
}

function computeCoachTacticalBonus(
  roleMode: SituationRoleMode,
  actionType: EvaluatedContextualOption['actionType'],
  tactics: MatchTacticsState
): number {
  let b = 0;
  if (roleMode === 'USER_ATTACK') {
    if (tactics.risk === 'HIGH_PRESSURE') b += 1;
    else if (tactics.risk === 'CAUTIOUS') b -= 1;

    if (tactics.shooting === 'PATIENT_COMBO' && (actionType === 'PASS_TO_PHASE2' || actionType === 'DEKE')) {
      b += 1;
    } else if (tactics.shooting === 'SHOOT_OFTEN' && (actionType === 'SHOT' || actionType === 'TIP_OR_REBOUND')) {
      b += 1;
    }
    if (tactics.physical === 'HEAVY_HITS' && actionType === 'TIP_OR_REBOUND') b += 1;
  } else {
    if (tactics.risk === 'CAUTIOUS') b += 1;
    else if (tactics.risk === 'HIGH_PRESSURE') b -= 1;

    if (tactics.physical === 'HEAVY_HITS' && actionType === 'DEF_HIT') b += 2;
    else if (tactics.physical === 'DISCIPLINED' && (actionType === 'DEF_POKE' || actionType === 'DEF_COVER_PASS')) b += 2;
  }
  return clamp(b, -2, 2);
}

function getLengthCalibrationBeta(
  roleMode: SituationRoleMode,
  leadsToPhase2: boolean,
  phase: 1 | 2,
  lengthMode: MatchLengthMode
): number {
  if (leadsToPhase2 && phase === 1) {
    return 0.04;
  }
  if (roleMode === 'USER_ATTACK') {
    const attBase =
      lengthMode === 'FULL'
        ? -1.48
        : lengthMode === 'STANDARD'
        ? -1.16
        : -0.44;
    return phase === 2 ? attBase + 0.34 : attBase;
  }
  const defBase =
    lengthMode === 'FULL'
      ? -0.26
      : lengthMode === 'STANDARD'
      ? -0.48
      : -0.82;
  return phase === 2 ? defBase + 0.2 : defBase;
}

/**
 * Inspects actual 2D positions and opponent sub-attribute profiles to construct
 * 2–3 deeply contextual, asymmetric tactical choices.
 */
export function buildContextualSituation(input: RinkSituationInput): ActiveContextualSituation {
  const {
    kind,
    period,
    clockSec,
    homeSkaters,
    awaySkaters,
    homeGoalie,
    awayGoalie,
    tactics,
    momentum,
    lengthMode,
    strengthBadge,
    isPowerPlay,
    isShortHanded,
  } = input;
  const phase: 1 | 2 = input.phase ?? (kind.startsWith('PHASE2_') ? 2 : 1);
  const isClutch = period === 4 || (period === 3 && clockSec >= 980);
  const momentumBonus = Math.round(clamp(momentum / 38, -2, 2));

  const roleMode: SituationRoleMode =
    kind === 'GOALIE_CRISIS_SAVE'
      ? 'USER_GOALIE'
      : kind === 'DEFEND_RUSH_1V1' || kind === 'DEFEND_ODD_MAN_2V1'
      ? 'USER_DEFENSE'
      : 'USER_ATTACK';

  const activeHomeSkaters = homeSkaters.filter((s) => !s.changingToSlot);
  const activeAwaySkaters = awaySkaters.filter((s) => !s.changingToSlot);

  const userSkater =
    activeHomeSkaters.find((s) => s.id === input.actorEntityId) ??
    homeSkaters[0];

  const oppAttackingSkater =
    activeAwaySkaters.find((s) => s.id === input.opponentActorEntityId) ??
    activeAwaySkaters.reduce(
      (best, cur) => (cur.x < best.x ? cur : best),
      activeAwaySkaters[0] ?? awaySkaters[0]
    );

  interface RawOptionDraft {
    id: string;
    label: string;
    shortTag: string;
    description: string;
    actionType: EvaluatedContextualOption['actionType'];
    actorSlot: MatchRosterSlot;
    actorEntityId: string;
    actorStamina: number;
    targetTeammate?: SimSkaterEntity;
    oppSlot: MatchRosterSlot;
    oppEntityId?: string;
    oppStamina: number;
    uKeys: [SkaterSubStatKey | GoalieSubStatKey, SkaterSubStatKey | GoalieSubStatKey];
    uCodes: [string, string];
    oKeys: [SkaterSubStatKey | GoalieSubStatKey, SkaterSubStatKey | GoalieSubStatKey];
    oCodes: [string, string];
    asymmetryBonus: number;
    geometryBonus: number;
    geometryNote: string;
    leadsToPhase2: boolean;
    riskWarning?: string;
    extraUserStaminaCost?: number;
    extraOppStaminaCost?: number;
    consistencyBonus?: number;
    corridor: TacticalVisualCorridor;
  }

  const drafts: RawOptionDraft[] = [];
  let title = '';
  let subtitle = '';
  let cameraFocus = { x: userSkater?.x ?? 16, y: (userSkater?.y ?? 0) * 0.45, zoom: 1.58 };
  let postureTitle = '';
  let postureHint = '';
  let insightOppSlot: MatchRosterSlot = awayGoalie.slot;
  let insightOppSta = awayGoalie.stamina;

  const oppGSub = getGoalieSub(awayGoalie.slot, awayGoalie.stamina, isClutch);

  // Helper to find best open passing teammate in offensive zone
  const findBestPassTarget = (
    from: SimSkaterEntity,
    preferCrease = false
  ): { target: SimSkaterEntity; corridor: PassCorridorEvaluation } | null => {
    const cands = activeHomeSkaters.filter((s) => s.id !== from.id);
    if (cands.length === 0) return null;
    let best = cands[0];
    let bestScore = -999;
    let bestCorr = evaluatePassCorridor(from, best, activeAwaySkaters);

    for (const c of cands) {
      const corr = evaluatePassCorridor(from, c, activeAwaySkaters);
      const distNet = dist2D(c.x, c.y, GOAL_LINE_X, 0);
      const cSub = getSkaterSub(c.slot, c.stamina, isClutch);
      const posScore = preferCrease
        ? (distNet < 6.5 ? 25 : 12 - distNet) + cSub.tec * 0.25
        : (c.x > 12 ? 18 : 6) +
          (Math.abs(c.y - from.y) > 4.2 ? 12 : 3) +
          Math.max(cSub.nap, cSub.zap) * 0.22 -
          corr.laneRisk01 * 18;
      if (posScore > bestScore) {
        bestScore = posScore;
        best = c;
        bestCorr = corr;
      }
    }
    return { target: best, corridor: bestCorr };
  };

  if (kind === 'BREAKAWAY_1V0') {
    title = `Samostatný únik! #${userSkater.slot.template.number} ${userSkater.slot.template.lastName}`;
    cameraFocus = { x: clamp((userSkater.x + GOAL_LINE_X) * 0.52, 14, 22.8), y: userSkater.y * 0.45, zoom: 2.38 };
    insightOppSlot = awayGoalie.slot;
    insightOppSta = awayGoalie.stamina;

    // Asymmetric goalie posture read: compare poke/deke defense vs high glove/angle vs five-hole pads!
    const goalieDistFromLine = Math.abs(GOAL_LINE_X - awayGoalie.x);
    const isHighChallenge = goalieDistFromLine > 1.05 || oppGSub.uhl >= oppGSub.hpk + 4;
    const isReflexPoke = oppGSub.hpk >= oppGSub.lap + 3;

    const dekeAsym = isHighChallenge ? 4 : isReflexPoke ? -3 : 0;
    const highShotAsym = isReflexPoke ? 4 : isHighChallenge ? -3 : 0;
    const fiveHoleAsym = oppGSub.bet < Math.min(oppGSub.lap, oppGSub.hpk) ? 4 : awayGoalie.lateralStress > 0.35 ? 3 : 1;

    postureTitle = isHighChallenge
      ? 'Vyjetý vysoko z brankoviště'
      : isReflexPoke
      ? 'Nízký reflexní postoj s aktivní holí'
      : 'Široký postoj na čáře';
    postureHint = isHighChallenge
      ? 'Zavírá střelecký úhel pod víko, ale je zranitelný bočním blafákem!'
      : isReflexPoke
      ? 'Číhá na vypíchnutí kličky (HPK), ale nechává místo nad lapačkou!'
      : 'Sleduj slabší atribut mezi lapačkou a betony.';
    subtitle = `${awayGoalie.slot.template.lastName}: ${postureTitle}. Zvol zakončení podle jeho slabiny!`;

    drafts.push(
      {
        id: 'OPT_DEKE',
        label: 'Blafák do strany',
        shortTag: isHighChallenge ? '🎯 Trestá vyjetí' : 'Klička 1 na 0',
        description: 'Rozhýbat brankáře do strany a zasunout kotouč kolem betonu.',
        actionType: 'DEKE',
        actorSlot: userSkater.slot,
        actorEntityId: userSkater.id,
        actorStamina: userSkater.stamina,
        oppSlot: awayGoalie.slot,
        oppStamina: awayGoalie.stamina,
        uKeys: ['kli', 'unik'],
        uCodes: ['KLI', 'ÚNI'],
        oKeys: ['hpk', 'uni'],
        oCodes: ['HPK', 'ÚNI'],
        asymmetryBonus: dekeAsym,
        geometryBonus: isHighChallenge ? 2 : 0,
        geometryNote: isHighChallenge ? 'Vyjetý gólman (+6 blafák)' : 'Souboj 1 na 0',
        leadsToPhase2: false,
        corridor: {
          optionId: 'OPT_DEKE',
          kind: 'DEKE',
          fromX: userSkater.x,
          fromY: userSkater.y,
          toX: GOAL_LINE_X - 0.6,
          toY: userSkater.y >= 0 ? -1.15 : 1.15,
          risk01: 0.25,
        },
      },
      {
        id: 'OPT_SNIPE_HIGH',
        label: 'Švih pod víko',
        shortTag: isReflexPoke ? '🎯 Nad lapačku' : 'Prudká střela',
        description: 'Blesková střela zápěstím z jízdy do horního růžku.',
        actionType: 'SHOT',
        actorSlot: userSkater.slot,
        actorEntityId: userSkater.id,
        actorStamina: userSkater.stamina,
        oppSlot: awayGoalie.slot,
        oppStamina: awayGoalie.stamina,
        uKeys: ['zap', 'unik'],
        uCodes: ['ZÁP', 'ÚNI'],
        oKeys: ['lap', 'uhl'],
        oCodes: ['LAP', 'ÚHL'],
        asymmetryBonus: highShotAsym,
        geometryBonus: isReflexPoke ? 2 : 0,
        geometryNote: isReflexPoke ? 'Volný horní roh (+6 švih)' : 'Čistá osa střely',
        leadsToPhase2: false,
        corridor: {
          optionId: 'OPT_SNIPE_HIGH',
          kind: 'SHOT',
          fromX: userSkater.x,
          fromY: userSkater.y,
          toX: GOAL_LINE_X,
          toY: 0.55,
          risk01: 0.2,
        },
      },
      {
        id: 'OPT_FIVE_HOLE',
        label: 'Rána mezi betony',
        shortTag: 'Klid v koncovce',
        description: 'Chladnokrevné zakončení po ledě do mezírky mezi betony.',
        actionType: 'SHOT',
        actorSlot: userSkater.slot,
        actorEntityId: userSkater.id,
        actorStamina: userSkater.stamina,
        oppSlot: awayGoalie.slot,
        oppStamina: awayGoalie.stamina,
        uKeys: ['zap', 'clu'],
        uCodes: ['ZÁP', 'CLU'],
        oKeys: ['bet', 'hlo'],
        oCodes: ['BET', 'HLO'],
        asymmetryBonus: fiveHoleAsym,
        geometryBonus: 1,
        geometryNote: 'Nízké riziko minout bránu',
        leadsToPhase2: false,
        consistencyBonus: 8,
        corridor: {
          optionId: 'OPT_FIVE_HOLE',
          kind: 'SHOT',
          fromX: userSkater.x,
          fromY: userSkater.y,
          toX: GOAL_LINE_X,
          toY: 0,
          risk01: 0.18,
        },
      }
    );
  } else if (kind === 'BLUE_LINE_DECISION') {
    title = `Rozhodnutí na modré: #${userSkater.slot.template.number} ${userSkater.slot.template.lastName}`;
    cameraFocus = { x: 18.0, y: userSkater.y * 0.25, zoom: 1.92 };
    const shotGeo = evaluateShotGeometry(
      userSkater,
      'AWAY',
      activeHomeSkaters,
      activeAwaySkaters,
      awayGoalie,
      userSkater.id
    );
    const crossPick = findBestPassTarget(userSkater, false);
    const tipPick = findBestPassTarget(userSkater, true);
    const tipper = shotGeo.screener ?? tipPick?.target ?? activeHomeSkaters.find((s) => s.id !== userSkater.id) ?? userSkater;
    const crossTarget =
      crossPick?.target && crossPick.target.id !== tipper.id
        ? crossPick.target
        : activeHomeSkaters.find((s) => s.id !== userSkater.id && s.id !== tipper.id) ??
          crossPick?.target ??
          tipper;
    const passCorr = evaluatePassCorridor(userSkater, crossTarget, activeAwaySkaters);
    const laneDefender = passCorr.interceptor ?? activeAwaySkaters[0] ?? userSkater;

    insightOppSlot = awayGoalie.slot;
    insightOppSta = awayGoalie.stamina;
    postureTitle = shotGeo.isGoalieScreened
      ? `Zacloněný výhled (${tipper.slot.template.lastName} před bránou)`
      : passCorr.laneStatus === 'OPEN'
      ? 'Odkrytá osa na křížnou přihrávku'
      : 'Zahuštěný střed obrany';
    postureHint = shotGeo.isGoalieScreened
      ? 'Gólman přes clonu hůř vidí nahození na teč!'
      : passCorr.laneStatus === 'OPEN'
      ? `Volný koridor na #${crossTarget.slot.template.number} ${crossTarget.slot.template.lastName} do 2. fáze!`
      : `Obránce ${laneDefender.slot.template.lastName} hlídá přihrávku holí.`;
    subtitle = `Na modré máš puk: nahoď na teč, prostrč křížný pas do 2. fáze, nebo vypal dělovku!`;

    drafts.push(
      {
        id: 'OPT_CROSS_PASS',
        label: `Křížný pas → #${crossTarget.slot.template.number} ${crossTarget.slot.template.lastName}`,
        shortTag:
          passCorr.laneStatus === 'OPEN'
            ? '🔗 Volný koridor (2 fáze)'
            : passCorr.laneStatus === 'CONTESTED'
            ? '🔗 Přes hůl beka (2 fáze)'
            : '⚠️ Těsný koridor (2 fáze)',
        description: `Prostrčit puk na ${crossTarget.slot.template.lastName}. Když projde přes ${laneDefender.slot.template.lastName}, následuje 2. fáze zakončení!`,
        actionType: 'PASS_TO_PHASE2',
        actorSlot: userSkater.slot,
        actorEntityId: userSkater.id,
        actorStamina: userSkater.stamina,
        targetTeammate: crossTarget,
        oppSlot: laneDefender.slot,
        oppEntityId: laneDefender.id,
        oppStamina: laneDefender.stamina,
        uKeys: ['pas', 'roz'],
        uCodes: ['PAS', 'ROZ'],
        oKeys: ['poz', 'vyp'],
        oCodes: ['POZ', 'VYP'],
        asymmetryBonus: passCorr.laneStatus === 'OPEN' ? 3 : 0,
        geometryBonus: passCorr.geometryBonus,
        geometryNote:
          passCorr.laneStatus === 'OPEN'
            ? `Volná osa (${passCorr.interceptorPerpDist} m od hole)`
            : `Hůl ${laneDefender.slot.template.lastName} ${passCorr.interceptorPerpDist} m od osy`,
        leadsToPhase2: true,
        riskWarning:
          passCorr.laneRisk01 > 0.58
            ? 'Vysoké riziko vypíchnutí v koridoru a brejku!'
            : undefined,
        corridor: {
          optionId: 'OPT_CROSS_PASS',
          kind: 'PASS',
          fromX: userSkater.x,
          fromY: userSkater.y,
          toX: crossTarget.x,
          toY: crossTarget.y,
          risk01: passCorr.laneRisk01,
          interceptorPos: passCorr.interceptor
            ? { x: passCorr.interceptor.x, y: passCorr.interceptor.y, reach: 1.5 }
            : undefined,
        },
      },
      {
        id: 'OPT_DUMP_TIP',
        label: `Nahození na teč (#${tipper.slot.template.number} ${tipper.slot.template.lastName})`,
        shortTag: shotGeo.isGoalieScreened ? '🎯 Clona před G' : 'Teč / Dorážka',
        description: `Střílené nahození do ohně, kde ${tipper.slot.template.lastName} cloní a tečuje (nebo vytvoří dorážku do 2. fáze).`,
        actionType: 'TIP_OR_REBOUND',
        actorSlot: tipper.slot,
        actorEntityId: tipper.id,
        actorStamina: tipper.stamina,
        targetTeammate: userSkater,
        oppSlot: awayGoalie.slot,
        oppStamina: awayGoalie.stamina,
        uKeys: ['tec', 'sil'],
        uCodes: ['TEČ', 'SÍL'],
        oKeys: ['clo', 'rte'],
        oCodes: ['CLO', 'RTE'],
        asymmetryBonus: shotGeo.isGoalieScreened ? 4 : 2,
        geometryBonus: clamp(shotGeo.geometryBonus + 2, -4, 7),
        geometryNote: shotGeo.isGoalieScreened
          ? 'Clona zakrývá gólmanovi výhled (+4)'
          : 'Šance na teč či vyražený puk',
        leadsToPhase2: false,
        consistencyBonus: 6,
        extraOppStaminaCost: 4.5,
        corridor: {
          optionId: 'OPT_DUMP_TIP',
          kind: 'TIP',
          fromX: userSkater.x,
          fromY: userSkater.y,
          toX: GOAL_LINE_X - 1.5,
          toY: clamp(tipper.y, -1.8, 1.8),
          risk01: 0.22,
          screenerPos: { x: tipper.x, y: tipper.y },
        },
      },
      {
        id: 'OPT_POINT_BOMB',
        label: 'Golfák od modré',
        shortTag: shotGeo.blocker ? '⚠️ Hrozí blok' : '💥 Čistý průstřel',
        description: shotGeo.blocker
          ? `Maximální dělovka! V ose ale klečí ${shotGeo.blocker.slot.template.lastName} (BLK).`
          : 'Tvrdá dělovka bez přípravy volným průhledem přímo na branku!',
        actionType: 'SHOT',
        actorSlot: userSkater.slot,
        actorEntityId: userSkater.id,
        actorStamina: userSkater.stamina,
        oppSlot: shotGeo.blocker && shotGeo.blockRisk01 > 0.48 ? shotGeo.blocker.slot : awayGoalie.slot,
        oppEntityId: shotGeo.blocker && shotGeo.blockRisk01 > 0.48 ? shotGeo.blocker.id : undefined,
        oppStamina:
          shotGeo.blocker && shotGeo.blockRisk01 > 0.48
            ? shotGeo.blocker.stamina
            : awayGoalie.stamina,
        uKeys: ['nap', 'zap'],
        uCodes: ['NÁP', 'ZÁP'],
        oKeys:
          shotGeo.blocker && shotGeo.blockRisk01 > 0.48
            ? ['blk', 'poz']
            : ['uhl', 'vyr'],
        oCodes:
          shotGeo.blocker && shotGeo.blockRisk01 > 0.48
            ? ['BLK', 'POZ']
            : ['ÚHL', 'VYR'],
        asymmetryBonus: !shotGeo.blocker ? 3 : -2,
        geometryBonus: shotGeo.geometryBonus,
        geometryNote: shotGeo.blocker
          ? `V ose stojí ${shotGeo.blocker.slot.template.lastName} (riziko bloku)`
          : `Volný průhled z ${shotGeo.distanceMeters} m`,
        leadsToPhase2: false,
        extraUserStaminaCost: 2.5,
        corridor: {
          optionId: 'OPT_POINT_BOMB',
          kind: 'SHOT',
          fromX: userSkater.x,
          fromY: userSkater.y,
          toX: GOAL_LINE_X,
          toY: userSkater.y > 0 ? -0.45 : 0.45,
          risk01: shotGeo.blockRisk01,
          interceptorPos: shotGeo.blocker
            ? { x: shotGeo.blocker.x, y: shotGeo.blocker.y, reach: 1.2 }
            : undefined,
        },
      }
    );
  } else if (kind === 'ODD_MAN_RUSH_2V1') {
    const partnerPick = findBestPassTarget(userSkater, false);
    const partner = partnerPick?.target ?? activeHomeSkaters.find((s) => s.id !== userSkater.id) ?? userSkater;
    const passCorr = evaluatePassCorridor(userSkater, partner, activeAwaySkaters, true);
    const loneDef = passCorr.interceptor ?? activeAwaySkaters[0] ?? userSkater;
    const shotGeo = evaluateShotGeometry(userSkater, 'AWAY', activeHomeSkaters, activeAwaySkaters, awayGoalie, userSkater.id);

    title = `Přečíslení 2 na 1! ${userSkater.slot.template.lastName} & ${partner.slot.template.lastName}`;
    cameraFocus = { x: clamp((userSkater.x + GOAL_LINE_X) * 0.52, 13, 21.5), y: 0, zoom: 2.10 };
    insightOppSlot = loneDef.slot;
    insightOppSta = loneDef.stamina;

    const defCommitsToPass = passCorr.laneRisk01 >= 0.48;
    postureTitle = defCommitsToPass
      ? `Bek ${loneDef.slot.template.lastName} couvá do přihrávky`
      : `Bek ${loneDef.slot.template.lastName} vystupuje proti střelci`;
    postureHint = defCommitsToPass
      ? 'Obránce si hlídá zadní tyč — otevírá ti prostor na vlastní střelu!'
      : `Křížná žabička na #${partner.slot.template.number} ${partner.slot.template.lastName} roztrhne brankáře!`;
    subtitle = postureHint;

    drafts.push(
      {
        id: 'OPT_RUSH_CROSS_PASS',
        label: `Žabička → #${partner.slot.template.number} ${partner.slot.template.lastName}`,
        shortTag: !defCommitsToPass ? '🎯 Odkrytá zadní tyč (2 fáze)' : '🔗 Přes hůl beka (2 fáze)',
        description: `Křížný pas přes obránce. Když projde, ${partner.slot.template.lastName} pálí ve 2. fázi do přesouvajícího se gólmana!`,
        actionType: 'PASS_TO_PHASE2',
        actorSlot: userSkater.slot,
        actorEntityId: userSkater.id,
        actorStamina: userSkater.stamina,
        targetTeammate: partner,
        oppSlot: loneDef.slot,
        oppEntityId: loneDef.id,
        oppStamina: loneDef.stamina,
        uKeys: ['pas', 'kli'],
        uCodes: ['PAS', 'KLI'],
        oKeys: ['poz', 'vyp'],
        oCodes: ['POZ', 'VYP'],
        asymmetryBonus: !defCommitsToPass ? 4 : -1,
        geometryBonus: passCorr.geometryBonus,
        geometryNote: !defCommitsToPass ? 'Bek u tebe — volná zadní tyč!' : 'Bek čte přihrávku v ose',
        leadsToPhase2: true,
        corridor: {
          optionId: 'OPT_RUSH_CROSS_PASS',
          kind: 'PASS',
          fromX: userSkater.x,
          fromY: userSkater.y,
          toX: partner.x,
          toY: partner.y,
          risk01: passCorr.laneRisk01,
          interceptorPos: { x: loneDef.x, y: loneDef.y, reach: 1.45 },
        },
      },
      {
        id: 'OPT_RUSH_FAKE_SHOT',
        label: 'Naznačit pas a vystřelit sám',
        shortTag: defCommitsToPass ? '🎯 Volný střelecký koridor' : 'Švih z jízdy',
        description: 'Podívat se na spoluhráče, zmrazit gólmana a poslat ostrý švih na bližší tyč!',
        actionType: 'SHOT',
        actorSlot: userSkater.slot,
        actorEntityId: userSkater.id,
        actorStamina: userSkater.stamina,
        oppSlot: awayGoalie.slot,
        oppStamina: awayGoalie.stamina,
        uKeys: ['zap', 'unik'],
        uCodes: ['ZÁP', 'ÚNI'],
        oKeys: ['uhl', 'lap'],
        oCodes: ['ÚHL', 'LAP'],
        asymmetryBonus: defCommitsToPass ? 4 : 0,
        geometryBonus: shotGeo.geometryBonus,
        geometryNote: defCommitsToPass ? 'Gólman čeká pas (+4 střela)' : `Střela z kruhu (${shotGeo.distanceMeters} m)`,
        leadsToPhase2: false,
        corridor: {
          optionId: 'OPT_RUSH_FAKE_SHOT',
          kind: 'SHOT',
          fromX: userSkater.x,
          fromY: userSkater.y,
          toX: GOAL_LINE_X,
          toY: userSkater.y >= 0 ? 0.55 : -0.55,
          risk01: 0.2,
        },
      },
      {
        id: 'OPT_RUSH_PAD_REBOUND',
        label: 'Střela o beton na dorážku',
        shortTag: 'Chytrý odraz (1–2 fáze)',
        description: `Prudká střela po ledě na vzdálenější beton s cílem vyrobit dorážku pro ${partner.slot.template.lastName}.`,
        actionType: 'TIP_OR_REBOUND',
        actorSlot: userSkater.slot,
        actorEntityId: userSkater.id,
        actorStamina: userSkater.stamina,
        targetTeammate: partner,
        oppSlot: awayGoalie.slot,
        oppStamina: awayGoalie.stamina,
        uKeys: ['zap', 'vyb'],
        uCodes: ['ZÁP', 'VÝB'],
        oKeys: ['sme', 'bet'],
        oCodes: ['SMĚ', 'BET'],
        asymmetryBonus: oppGSub.sme < 78 ? 4 : 1,
        geometryBonus: 2,
        geometryNote: oppGSub.sme < 78 ? 'Gólman vyráží puky před sebe!' : 'Kontrolovaný odraz do slotu',
        leadsToPhase2: false,
        consistencyBonus: 6,
        corridor: {
          optionId: 'OPT_RUSH_PAD_REBOUND',
          kind: 'TIP',
          fromX: userSkater.x,
          fromY: userSkater.y,
          toX: GOAL_LINE_X - 0.5,
          toY: userSkater.y >= 0 ? -0.6 : 0.6,
          risk01: 0.16,
        },
      }
    );
  } else if (kind === 'PHASE2_ONETIMER_FINISH') {
    const passerName = input.chainedFromPasserSlot?.template.lastName ?? 'spoluhráče';
    const posBonus = input.chainedPositionBonus ?? 5;
    title = `2. FÁZE — Zakončení! #${userSkater.slot.template.number} ${userSkater.slot.template.lastName}`;
    subtitle = `Křížný pas od ${passerName} prošel! ${awayGoalie.slot.template.lastName} se nestíhá přesunout!`;
    cameraFocus = { x: 21.8, y: userSkater.y * 0.45, zoom: 2.35 };
    insightOppSlot = awayGoalie.slot;
    insightOppSta = awayGoalie.stamina;

    const slowSlide = oppGSub.pres < oppGSub.lap;
    postureTitle = 'Brankář v zoufalém bočním přesunu';
    postureHint = slowSlide
      ? `Slabší přesun (PŘES ${Math.round(oppGSub.pres)}) — rána z první míří do odkryté klece!`
      : 'Rychle se přesouvá po ledě — zvednutí pod víko překoná rozklek!';

    drafts.push(
      {
        id: 'OPT_P2_ONETIMER',
        label: 'Golfák z první (One-timer)',
        shortTag: slowSlide ? '🎯 Odkrytá klec!' : '💥 Rána bez přípravy',
        description: 'Opřít se do letícího puku z první dřív, než se gólman přesune k tyči!',
        actionType: 'SHOT',
        actorSlot: userSkater.slot,
        actorEntityId: userSkater.id,
        actorStamina: userSkater.stamina,
        targetTeammate: undefined,
        oppSlot: awayGoalie.slot,
        oppStamina: awayGoalie.stamina,
        uKeys: ['nap', 'vyb'],
        uCodes: ['NÁP', 'VÝB'],
        oKeys: ['pres', 'vyr'],
        oCodes: ['PŘES', 'VYR'],
        asymmetryBonus: slowSlide ? 4 : 2,
        geometryBonus: posBonus,
        geometryNote: `Rozhozený gólman (+${posBonus} z přihrávky)`,
        leadsToPhase2: false,
        extraUserStaminaCost: 2.0,
        corridor: {
          optionId: 'OPT_P2_ONETIMER',
          kind: 'SHOT',
          fromX: userSkater.x,
          fromY: userSkater.y,
          toX: GOAL_LINE_X,
          toY: userSkater.y >= 0 ? 0.65 : -0.65,
          risk01: 0.14,
        },
      },
      {
        id: 'OPT_P2_SETTLE_SNIPE',
        label: 'Stáhnout a švih pod víko',
        shortTag: !slowSlide ? '🎯 Nad beton v rozkleku' : 'Přesné míření',
        description: 'Vteřinu počkat, nechat gólmana sklouznout do rozkleku a zavěsit pod horní tyč.',
        actionType: 'SHOT',
        actorSlot: userSkater.slot,
        actorEntityId: userSkater.id,
        actorStamina: userSkater.stamina,
        oppSlot: awayGoalie.slot,
        oppStamina: awayGoalie.stamina,
        uKeys: ['zap', 'kli'],
        uCodes: ['ZÁP', 'KLI'],
        oKeys: ['lap', 'zak'],
        oCodes: ['LAP', 'ZÁK'],
        asymmetryBonus: !slowSlide ? 4 : 1,
        geometryBonus: Math.max(2, posBonus - 1),
        geometryNote: 'Míření nad padajícího brankáře',
        leadsToPhase2: false,
        corridor: {
          optionId: 'OPT_P2_SETTLE_SNIPE',
          kind: 'SHOT',
          fromX: userSkater.x,
          fromY: userSkater.y,
          toX: GOAL_LINE_X,
          toY: 0,
          risk01: 0.16,
        },
      },
      {
        id: 'OPT_P2_LOW_FIVEHOLE',
        label: 'Po ledě pod přesouvající beton',
        shortTag: 'Jistá koncovka',
        description: 'Poslat puk po ledě do otevřeného trojúhelníku mezi betony během přesunu.',
        actionType: 'SHOT',
        actorSlot: userSkater.slot,
        actorEntityId: userSkater.id,
        actorStamina: userSkater.stamina,
        oppSlot: awayGoalie.slot,
        oppStamina: awayGoalie.stamina,
        uKeys: ['zap', 'clu'],
        uCodes: ['ZÁP', 'CLU'],
        oKeys: ['bet', 'dru'],
        oCodes: ['BET', 'DRU'],
        asymmetryBonus: oppGSub.bet < oppGSub.zak ? 3 : 1,
        geometryBonus: Math.max(2, posBonus - 1),
        geometryNote: 'Otevřený spodek při skluzu',
        leadsToPhase2: false,
        consistencyBonus: 8,
        corridor: {
          optionId: 'OPT_P2_LOW_FIVEHOLE',
          kind: 'SHOT',
          fromX: userSkater.x,
          fromY: userSkater.y,
          toX: GOAL_LINE_X,
          toY: userSkater.y >= 0 ? -0.2 : 0.2,
          risk01: 0.12,
        },
      }
    );
  } else if (kind === 'PHASE2_CREASE_REBOUND') {
    const posBonus = input.chainedPositionBonus ?? 4;
    title = `2. FÁZE — Dorážka v brankovišti! #${userSkater.slot.template.number} ${userSkater.slot.template.lastName}`;
    subtitle = `Vyražený kotouč leží volný před betonem ${awayGoalie.slot.template.lastName}!`;
    cameraFocus = { x: 23.4, y: 0, zoom: 2.52 };
    insightOppSlot = awayGoalie.slot;
    insightOppSta = awayGoalie.stamina;

    const weakSecondSave = oppGSub.dru < oppGSub.tlk;
    postureTitle = 'Brankář na ledě po prvním zákroku';
    postureHint = weakSecondSave
      ? `Pomalý druhý zákrok (DRU ${Math.round(oppGSub.dru)}) — zvedni puk nad beton!`
      : 'Drží spodek, ale pod břevnem je volné místo!';

    drafts.push(
      {
        id: 'OPT_P2_ROOF_BACKHAND',
        label: 'Zvednout pod horní tyč',
        shortTag: '🎯 Nad ležícího gólmana',
        description: 'Pohotově podebrat volný puk a poslat ho pod břevno.',
        actionType: 'SHOT',
        actorSlot: userSkater.slot,
        actorEntityId: userSkater.id,
        actorStamina: userSkater.stamina,
        oppSlot: awayGoalie.slot,
        oppStamina: awayGoalie.stamina,
        uKeys: ['tec', 'kli'],
        uCodes: ['TEČ', 'KLI'],
        oKeys: ['zak', 'dru'],
        oCodes: ['ZÁK', 'DRU'],
        asymmetryBonus: oppGSub.zak < 80 ? 4 : 2,
        geometryBonus: posBonus,
        geometryNote: 'Odkrytý vršek branky',
        leadsToPhase2: false,
        corridor: {
          optionId: 'OPT_P2_ROOF_BACKHAND',
          kind: 'SHOT',
          fromX: userSkater.x,
          fromY: userSkater.y,
          toX: GOAL_LINE_X,
          toY: 0.4,
          risk01: 0.16,
        },
      },
      {
        id: 'OPT_P2_JAM_POWER',
        label: 'Dotlačit silou po ledě',
        shortTag: '💥 Důraz v brankovišti',
        description: 'Opřít se do dorážky silou v závaru před brankovou čárou.',
        actionType: 'SHOT',
        actorSlot: userSkater.slot,
        actorEntityId: userSkater.id,
        actorStamina: userSkater.stamina,
        oppSlot: awayGoalie.slot,
        oppStamina: awayGoalie.stamina,
        uKeys: ['tec', 'sil'],
        uCodes: ['TEČ', 'SÍL'],
        oKeys: ['tlk', 'dru'],
        oCodes: ['TLK', 'DRU'],
        asymmetryBonus: oppGSub.tlk < 79 ? 4 : 1,
        geometryBonus: posBonus,
        geometryNote: 'Souboj na brankovišti',
        leadsToPhase2: false,
        consistencyBonus: 7,
        extraOppStaminaCost: 5.0,
        corridor: {
          optionId: 'OPT_P2_JAM_POWER',
          kind: 'SHOT',
          fromX: userSkater.x,
          fromY: userSkater.y,
          toX: GOAL_LINE_X,
          toY: 0,
          risk01: 0.14,
        },
      }
    );
  } else if (kind === 'SLOT_RELEASE' || kind === 'OFF_FACEOFF_SETPLAY') {
    const isFo = kind === 'OFF_FACEOFF_SETPLAY';
    title = isFo
      ? `Signál po buly! #${userSkater.slot.template.number} ${userSkater.slot.template.lastName}`
      : `Šance mezi kruhy! #${userSkater.slot.template.number} ${userSkater.slot.template.lastName}`;
    cameraFocus = { x: 20.4, y: userSkater.y * 0.35, zoom: 2.18 };
    const shotGeo = evaluateShotGeometry(userSkater, 'AWAY', activeHomeSkaters, activeAwaySkaters, awayGoalie, userSkater.id);
    const backdoor = findBestPassTarget(userSkater, false);
    const partner = backdoor?.target ?? activeHomeSkaters.find((s) => s.id !== userSkater.id) ?? userSkater;
    const passCorr = evaluatePassCorridor(userSkater, partner, activeAwaySkaters);
    const nearDef = shotGeo.blocker ?? passCorr.interceptor ?? activeAwaySkaters[0] ?? userSkater;

    insightOppSlot = awayGoalie.slot;
    insightOppSta = awayGoalie.stamina;
    postureTitle = shotGeo.isGoalieScreened
      ? 'Brankář přes clonu nevidí odjezd puku'
      : passCorr.laneStatus === 'OPEN'
      ? `Volný spoluhráč #${partner.slot.template.number} ${partner.slot.template.lastName} na zadní tyči`
      : 'Brankář drží osu střely';
    postureHint =
      oppGSub.lap < oppGSub.pres
        ? `Slabší lapačka (${Math.round(oppGSub.lap)}) — skrytý švih má výhodu!`
        : `Silný v postoji, ale přihrávka na ${partner.slot.template.lastName} ho donutí k přesunu!`;
    subtitle = postureHint;

    drafts.push(
      {
        id: 'OPT_SLOT_WRIST',
        label: isFo ? 'Bleskový švih po buly' : 'Skrytý švih přes obránce',
        shortTag: oppGSub.lap < oppGSub.pres ? '🎯 Proti lapačce' : 'Rychlé zakončení',
        description: 'Využít obránce jako clonu a poslat prudký švih zápěstím.',
        actionType: 'SHOT',
        actorSlot: userSkater.slot,
        actorEntityId: userSkater.id,
        actorStamina: userSkater.stamina,
        oppSlot: awayGoalie.slot,
        oppStamina: awayGoalie.stamina,
        uKeys: ['zap', 'vyb'],
        uCodes: ['ZÁP', 'VÝB'],
        oKeys: shotGeo.isGoalieScreened ? ['clo', 'lap'] : ['lap', 'uhl'],
        oCodes: shotGeo.isGoalieScreened ? ['CLO', 'LAP'] : ['LAP', 'ÚHL'],
        asymmetryBonus: oppGSub.lap < oppGSub.pres ? 3 : 1,
        geometryBonus: shotGeo.geometryBonus,
        geometryNote: shotGeo.isGoalieScreened ? 'Skrytá střela přes clonu' : `Slot (${shotGeo.distanceMeters} m)`,
        leadsToPhase2: false,
        corridor: {
          optionId: 'OPT_SLOT_WRIST',
          kind: 'SHOT',
          fromX: userSkater.x,
          fromY: userSkater.y,
          toX: GOAL_LINE_X,
          toY: userSkater.y >= 0 ? -0.5 : 0.5,
          risk01: shotGeo.blockRisk01,
        },
      },
      {
        id: 'OPT_SLOT_BACKDOOR_PASS',
        label: `Přihrávka → #${partner.slot.template.number} ${partner.slot.template.lastName}`,
        shortTag: passCorr.laneStatus === 'OPEN' ? '🔗 Volná zadní tyč (2 fáze)' : '🔗 Kombinace (2 fáze)',
        description: `Uvolnit ${partner.slot.template.lastName} do 2. fáze zakončení z první!`,
        actionType: 'PASS_TO_PHASE2',
        actorSlot: userSkater.slot,
        actorEntityId: userSkater.id,
        actorStamina: userSkater.stamina,
        targetTeammate: partner,
        oppSlot: (passCorr.interceptor ?? nearDef).slot,
        oppEntityId: (passCorr.interceptor ?? nearDef).id,
        oppStamina: (passCorr.interceptor ?? nearDef).stamina,
        uKeys: ['pas', 'kli'],
        uCodes: ['PAS', 'KLI'],
        oKeys: ['poz', 'vyp'],
        oCodes: ['POZ', 'VYP'],
        asymmetryBonus: passCorr.laneStatus === 'OPEN' ? 3 : 0,
        geometryBonus: passCorr.geometryBonus,
        geometryNote: passCorr.laneStatus === 'OPEN' ? 'Volný koridor na zadní tyč' : 'Přihrávka přes obranu',
        leadsToPhase2: true,
        corridor: {
          optionId: 'OPT_SLOT_BACKDOOR_PASS',
          kind: 'PASS',
          fromX: userSkater.x,
          fromY: userSkater.y,
          toX: partner.x,
          toY: partner.y,
          risk01: passCorr.laneRisk01,
          interceptorPos: passCorr.interceptor
            ? { x: passCorr.interceptor.x, y: passCorr.interceptor.y, reach: 1.4 }
            : undefined,
        },
      },
      {
        id: 'OPT_SLOT_DRIVE_DEKE',
        label: 'Klička na osu 1 na 1',
        shortTag: '⚡ Šance vynutit PP',
        description: `Stáhnout puk na střed přes ${nearDef.slot.template.lastName}; při zastavení může vynutit 2m faul.`,
        actionType: 'DEKE',
        actorSlot: userSkater.slot,
        actorEntityId: userSkater.id,
        actorStamina: userSkater.stamina,
        oppSlot: awayGoalie.slot,
        oppStamina: awayGoalie.stamina,
        uKeys: ['kli', 'zry'],
        uCodes: ['KLI', 'ZRY'],
        oKeys: ['hpk', 'bet'],
        oCodes: ['HPK', 'BET'],
        asymmetryBonus: oppGSub.hpk < 78 ? 3 : 0,
        geometryBonus: 1,
        geometryNote: 'Průnik do brankoviště',
        leadsToPhase2: false,
        corridor: {
          optionId: 'OPT_SLOT_DRIVE_DEKE',
          kind: 'DEKE',
          fromX: userSkater.x,
          fromY: userSkater.y,
          toX: GOAL_LINE_X - 1.2,
          toY: 0,
          risk01: 0.28,
        },
      }
    );
  } else if (kind === 'DEFEND_RUSH_1V1' || kind === 'DEFEND_ODD_MAN_2V1') {
    const is2v1 = kind === 'DEFEND_ODD_MAN_2V1';
    const oppSub = getSkaterSub(oppAttackingSkater.slot, oppAttackingSkater.stamina, isClutch);
    const secondAtt =
      activeAwaySkaters.find((s) => s.id !== oppAttackingSkater.id && s.x < -8) ??
      activeAwaySkaters.find((s) => s.id !== oppAttackingSkater.id) ??
      oppAttackingSkater;

    title = is2v1
      ? `Obrana přečíslení 2 na 1! Brání #${userSkater.slot.template.number} ${userSkater.slot.template.lastName}`
      : `Obrana průniku 1 na 1! Brání #${userSkater.slot.template.number} ${userSkater.slot.template.lastName}`;
    cameraFocus = { x: clamp((oppAttackingSkater.x - GOAL_LINE_X) * 0.52, -21.5, -13), y: oppAttackingSkater.y * 0.38, zoom: 2.10 };
    insightOppSlot = oppAttackingSkater.slot;
    insightOppSta = oppAttackingSkater.stamina;

    const agileDangler = oppSub.kli >= oppSub.rov + 4 || oppSub.agi >= 84;
    postureTitle = agileDangler
      ? 'Technický hračička v plné rychlosti'
      : 'Silový tah přímo do brány';
    postureHint = agileDangler
      ? `Pozor na tvrdý hit — obratný útočník (AGI ${Math.round(oppSub.agi)}) tě může obehrát, lepší je hůl nebo blok!`
      : `Slabší kontrola na holi (KLI ${Math.round(oppSub.kli)}) — čistý bodyček nebo vypíchnutí ho zastaví!`;
    subtitle = postureHint;

    if (is2v1) {
      drafts.push({
        id: 'OPT_DEF2V1_TAKE_PASS',
        label: 'Zavřít přihrávku (2. fáze gólman)',
        shortTag: '🔗 Pokryje pas → náš G',
        description: `Zalehnout křížný pas na ${secondAtt.slot.template.lastName} a nechat střelce z úhlu našemu brankáři (+4 bonus pro G)!`,
        actionType: 'DEF_COVER_PASS',
        actorSlot: userSkater.slot,
        actorEntityId: userSkater.id,
        actorStamina: userSkater.stamina,
        targetTeammate: undefined,
        oppSlot: oppAttackingSkater.slot,
        oppEntityId: oppAttackingSkater.id,
        oppStamina: oppAttackingSkater.stamina,
        uKeys: ['poz', 'vyp'],
        uCodes: ['POZ', 'VYP'],
        oKeys: ['pas', 'kli'],
        oCodes: ['PAS', 'KLI'],
        asymmetryBonus: 3,
        geometryBonus: 2,
        geometryNote: 'Zavře zadní tyč pro našeho gólmana',
        leadsToPhase2: true,
        corridor: {
          optionId: 'OPT_DEF2V1_TAKE_PASS',
          kind: 'POKE',
          fromX: userSkater.x,
          fromY: userSkater.y,
          toX: (oppAttackingSkater.x + secondAtt.x) * 0.5,
          toY: (oppAttackingSkater.y + secondAtt.y) * 0.5,
          risk01: 0.22,
        },
      });
    } else {
      drafts.push({
        id: 'OPT_DEF_POKE',
        label: 'Vypíchnout puk holí',
        shortTag: agileDangler ? '🎯 Proti kličce' : '⚠️ Riziko 2m u nízké DIS',
        description: 'Načasovat vypíchnutí puku z hole soupeře a okamžitě otočit hru.',
        actionType: 'DEF_POKE',
        actorSlot: userSkater.slot,
        actorEntityId: userSkater.id,
        actorStamina: userSkater.stamina,
        oppSlot: oppAttackingSkater.slot,
        oppEntityId: oppAttackingSkater.id,
        oppStamina: oppAttackingSkater.stamina,
        uKeys: ['vyp', 'agi'],
        uCodes: ['VYP', 'AGI'],
        oKeys: ['kli', 'zry'],
        oCodes: ['KLI', 'ZRY'],
        asymmetryBonus: agileDangler ? 3 : 1,
        geometryBonus: 1,
        geometryNote: 'Dosah hokejky v souboji 1 na 1',
        leadsToPhase2: false,
        extraUserStaminaCost: -1.0,
        corridor: {
          optionId: 'OPT_DEF_POKE',
          kind: 'POKE',
          fromX: userSkater.x,
          fromY: userSkater.y,
          toX: oppAttackingSkater.x,
          toY: oppAttackingSkater.y,
          risk01: 0.28,
        },
      });
    }

    drafts.push(
      {
        id: 'OPT_DEF_BODY_HIT',
        label: 'Odstavit tvrdým bodyčekem',
        shortTag: !agileDangler ? '🎯 Drtivý střet (-8% STA)' : '💥 Riziko obehrání',
        description: 'Jít přímo do těla, sebrat útočníkovi −8 % staminy a zastavit akci u mantinelu.',
        actionType: 'DEF_HIT',
        actorSlot: userSkater.slot,
        actorEntityId: userSkater.id,
        actorStamina: userSkater.stamina,
        oppSlot: oppAttackingSkater.slot,
        oppEntityId: oppAttackingSkater.id,
        oppStamina: oppAttackingSkater.stamina,
        uKeys: ['hit', 'sil'],
        uCodes: ['HIT', 'SÍL'],
        oKeys: ['rov', 'agi'],
        oCodes: ['ROV', 'AGI'],
        asymmetryBonus: !agileDangler ? 4 : -2,
        geometryBonus: Math.abs(oppAttackingSkater.y) > 5.2 ? 3 : 0,
        geometryNote: Math.abs(oppAttackingSkater.y) > 5.2 ? 'U mantinelu (+3 hit)' : 'Otevřený led',
        leadsToPhase2: false,
        extraOppStaminaCost: 8.0,
        corridor: {
          optionId: 'OPT_DEF_BODY_HIT',
          kind: 'HIT',
          fromX: userSkater.x,
          fromY: userSkater.y,
          toX: oppAttackingSkater.x,
          toY: oppAttackingSkater.y,
          risk01: agileDangler ? 0.52 : 0.25,
        },
      },
      {
        id: 'OPT_DEF_SHADOW_BLOCK',
        label: 'Vykrokovat a zblokovat střelu',
        shortTag: '🛡️ Spolehlivý blok (-5% STA)',
        description: 'Držet vnitřní stopu před brankovištěm a obětavě kleknout do střely.',
        actionType: 'DEF_BLOCK',
        actorSlot: userSkater.slot,
        actorEntityId: userSkater.id,
        actorStamina: userSkater.stamina,
        oppSlot: oppAttackingSkater.slot,
        oppEntityId: oppAttackingSkater.id,
        oppStamina: oppAttackingSkater.stamina,
        uKeys: ['blk', 'poz'],
        uCodes: ['BLK', 'POZ'],
        oKeys: ['nap', 'zap'],
        oCodes: ['NÁP', 'ZÁP'],
        asymmetryBonus: 2,
        geometryBonus: 2,
        geometryNote: 'Krytí střeleckého kuželu',
        leadsToPhase2: false,
        consistencyBonus: 8,
        extraUserStaminaCost: 5.0,
        corridor: {
          optionId: 'OPT_DEF_SHADOW_BLOCK',
          kind: 'BLOCK',
          fromX: userSkater.x,
          fromY: userSkater.y,
          toX: (-GOAL_LINE_X + oppAttackingSkater.x) * 0.5,
          toY: oppAttackingSkater.y * 0.5,
          risk01: 0.2,
        },
      }
    );
  } else {
    // GOALIE_CRISIS_SAVE (1st phase PK/scramble OR 2nd phase after 2v1 pass denied!)
    const posBonus = input.chainedPositionBonus ?? 0;
    const oppSub = getSkaterSub(oppAttackingSkater.slot, oppAttackingSkater.stamina, isClutch);
    title =
      phase === 2
        ? `2. FÁZE — Zákrok brankáře! #${homeGoalie.slot.template.number} ${homeGoalie.slot.template.lastName}`
        : `Brankář v ohni! #${homeGoalie.slot.template.number} ${homeGoalie.slot.template.lastName}`;
    cameraFocus = { x: -22.2, y: oppAttackingSkater.y * 0.35, zoom: 2.42 };
    insightOppSlot = oppAttackingSkater.slot;
    insightOppSta = oppAttackingSkater.stamina;

    const shooterIsSlapper = oppSub.nap >= Math.max(oppSub.zap, oppSub.kli) + 2;
    const shooterIsDeker = oppSub.kli >= oppSub.zap + 3;
    postureTitle = shooterIsSlapper
      ? 'Střelec se napřahuje k dělovce z první'
      : shooterIsDeker
      ? 'Útočník míchá pukem na kličku / dorážku'
      : 'Střelec míří švihem z kruhu';
    postureHint = shooterIsSlapper
      ? 'Bleskový přesun od tyče k tyči pokryje one-timer!'
      : shooterIsDeker
      ? 'Rozklek a aktivní hůl po ledě zastaví blafák i dorážku!'
      : 'Vyjet proti úhlu a schovat švih do lapačky (přeruší tlak)!';
    subtitle =
      posBonus > 0
        ? `Obránce zavřel přihrávku (+${posBonus} bonus)! Vychytej střelu ${oppAttackingSkater.slot.template.lastName}!`
        : postureHint;

    drafts.push(
      {
        id: 'OPT_G_GLOVE_FREEZE',
        label: 'Vykrýt úhel & Lapačka',
        shortTag: !shooterIsSlapper && !shooterIsDeker ? '🎯 Přeruší tlak' : 'Lapačka & buly',
        description: 'Vyjet na hranu brankoviště, chytit střelu do lapačky a přerušit hru pro vystřídání.',
        actionType: 'GOALIE_SAVE',
        actorSlot: homeGoalie.slot,
        actorEntityId: homeGoalie.id,
        actorStamina: homeGoalie.stamina,
        oppSlot: oppAttackingSkater.slot,
        oppEntityId: oppAttackingSkater.id,
        oppStamina: oppAttackingSkater.stamina,
        uKeys: ['lap', 'uhl'],
        uCodes: ['LAP', 'ÚHL'],
        oKeys: ['zap', 'vyb'],
        oCodes: ['ZÁP', 'VÝB'],
        asymmetryBonus: !shooterIsSlapper && !shooterIsDeker ? 4 : 0,
        geometryBonus: posBonus + 1,
        geometryNote: posBonus > 0 ? `Zavřený pas (+${posBonus})` : 'Kontrola úhlu střely',
        leadsToPhase2: false,
        corridor: {
          optionId: 'OPT_G_GLOVE_FREEZE',
          kind: 'BLOCK',
          fromX: oppAttackingSkater.x,
          fromY: oppAttackingSkater.y,
          toX: homeGoalie.x,
          toY: homeGoalie.y,
          risk01: 0.22,
        },
      },
      {
        id: 'OPT_G_ACRO_SLIDE',
        label: 'Bleskový přesun tyč–tyč',
        shortTag: shooterIsSlapper ? '🎯 Proti ráně z první' : 'Atletický zákrok',
        description: 'Odrazit se hranou brusle k odkryté tyči proti křížné dělovce.',
        actionType: 'GOALIE_SAVE',
        actorSlot: homeGoalie.slot,
        actorEntityId: homeGoalie.id,
        actorStamina: homeGoalie.stamina,
        oppSlot: oppAttackingSkater.slot,
        oppEntityId: oppAttackingSkater.id,
        oppStamina: oppAttackingSkater.stamina,
        uKeys: ['pres', 'zak'],
        uCodes: ['PŘES', 'ZÁK'],
        oKeys: ['nap', 'pas'],
        oCodes: ['NÁP', 'PAS'],
        asymmetryBonus: shooterIsSlapper ? 4 : 1,
        geometryBonus: posBonus,
        geometryNote: 'Boční přesun v brankovišti',
        leadsToPhase2: false,
        extraUserStaminaCost: 2.0,
        corridor: {
          optionId: 'OPT_G_ACRO_SLIDE',
          kind: 'BLOCK',
          fromX: oppAttackingSkater.x,
          fromY: oppAttackingSkater.y,
          toX: -GOAL_LINE_X + 0.5,
          toY: oppAttackingSkater.y >= 0 ? -0.75 : 0.75,
          risk01: 0.25,
        },
      },
      {
        id: 'OPT_G_POKE_BUTTERFLY',
        label: 'Rozklek & Aktivní hůl',
        shortTag: shooterIsDeker ? '🎯 Proti kličce a dorážce' : 'Utěsnit led',
        description: 'Utěsnit spodek branky betony a aktivně vypíchnout puk z brankoviště.',
        actionType: 'GOALIE_SAVE',
        actorSlot: homeGoalie.slot,
        actorEntityId: homeGoalie.id,
        actorStamina: homeGoalie.stamina,
        oppSlot: oppAttackingSkater.slot,
        oppEntityId: oppAttackingSkater.id,
        oppStamina: oppAttackingSkater.stamina,
        uKeys: ['bet', 'hpk'],
        uCodes: ['BET', 'HPK'],
        oKeys: ['kli', 'tec'],
        oCodes: ['KLI', 'TEČ'],
        asymmetryBonus: shooterIsDeker ? 4 : 1,
        geometryBonus: posBonus + 1,
        geometryNote: 'Zavřený spodek a brankoviště',
        leadsToPhase2: false,
        consistencyBonus: 7,
        corridor: {
          optionId: 'OPT_G_POKE_BUTTERFLY',
          kind: 'POKE',
          fromX: homeGoalie.x,
          fromY: homeGoalie.y,
          toX: oppAttackingSkater.x,
          toY: oppAttackingSkater.y,
          risk01: 0.2,
        },
      }
    );
  }

  // Evaluate each draft option quantitatively
  const evaluatedOptions: EvaluatedContextualOption[] = drafts.map((d) => {
    const uIsG = d.actorSlot.template.position === 'G';
    const oIsG = d.oppSlot.template.position === 'G';
    const uEff = uIsG
      ? getGoalieSub(d.actorSlot, d.actorStamina, isClutch)
      : getSkaterSub(d.actorSlot, d.actorStamina, isClutch);
    const oEff = oIsG
      ? getGoalieSub(d.oppSlot, d.oppStamina, isClutch)
      : getSkaterSub(d.oppSlot, d.oppStamina, isClutch);

    const uVal1 = Math.round(
      uIsG
        ? (uEff as GoalieSubAttributes)[d.uKeys[0] as GoalieSubStatKey] ?? d.actorSlot.ovr
        : (uEff as SkaterSubAttributes)[d.uKeys[0] as SkaterSubStatKey] ?? d.actorSlot.ovr
    );
    const uVal2 = Math.round(
      uIsG
        ? (uEff as GoalieSubAttributes)[d.uKeys[1] as GoalieSubStatKey] ?? d.actorSlot.ovr
        : (uEff as SkaterSubAttributes)[d.uKeys[1] as SkaterSubStatKey] ?? d.actorSlot.ovr
    );
    const oVal1 = Math.round(
      oIsG
        ? (oEff as GoalieSubAttributes)[d.oKeys[0] as GoalieSubStatKey] ?? d.oppSlot.ovr
        : (oEff as SkaterSubAttributes)[d.oKeys[0] as SkaterSubStatKey] ?? d.oppSlot.ovr
    );
    const oVal2 = Math.round(
      oIsG
        ? (oEff as GoalieSubAttributes)[d.oKeys[1] as GoalieSubStatKey] ?? d.oppSlot.ovr
        : (oEff as SkaterSubAttributes)[d.oKeys[1] as SkaterSubStatKey] ?? d.oppSlot.ovr
    );

    const baseUserScore = Math.round(uVal1 * 0.58 + uVal2 * 0.42);
    const baseOppScore = Math.round(oVal1 * 0.58 + oVal2 * 0.42);

    const synPartner = d.targetTeammate?.slot ?? input.chainedFromPasserSlot;
    const syn =
      synPartner && synPartner.template.id !== d.actorSlot.template.id
        ? computePairComboSynergy(d.actorSlot, synPartner)
        : { bonus: 0, label: null };

    const chemistryBonus = Math.max(0, d.actorSlot.chemistryBonus);
    const tacticalBonus = computeCoachTacticalBonus(roleMode, d.actionType, tactics);

    const mismatchPenalty =
      d.actionType === 'DEF_HIT' &&
      !uIsG &&
      !oIsG &&
      (oEff as SkaterSubAttributes).agi >= 84 &&
      (uEff as SkaterSubAttributes).agi < 74
        ? -3
        : 0;

    let abilityPotentialBoost = 3; // Base spotlight boost
    let abilityName: string | undefined;
    if (d.actorSlot.template.ability) {
      const targets = getAbilityTargetSubStats(d.actorSlot.template);
      const matches = targets.some((k) => (d.uKeys as string[]).includes(k));
      abilityPotentialBoost += matches
        ? d.actorSlot.template.ability.boost
        : Math.max(2, Math.round(d.actorSlot.template.ability.boost * 0.55));
      abilityName = d.actorSlot.template.ability.name;
    }

    const manAdvBonus =
      roleMode === 'USER_ATTACK'
        ? strengthBadge === '5/3' || strengthBadge === '6/4'
          ? 3
          : isPowerPlay || strengthBadge === '6/5'
          ? 2
          : isShortHanded
          ? -1
          : 0
        : isShortHanded
        ? -2
        : isPowerPlay
        ? 1
        : 0;

    const combinedReadAndGeo = clamp(d.asymmetryBonus + d.geometryBonus, -6, 6);
    const finalUserScoreNoBoost =
      baseUserScore +
      combinedReadAndGeo +
      syn.bonus +
      chemistryBonus +
      tacticalBonus +
      momentumBonus +
      manAdvBonus +
      mismatchPenalty;

    const finalOppScore = baseOppScore;

    const k = 0.084;
    const beta0 = getLengthCalibrationBeta(roleMode, d.leadsToPhase2, phase, lengthMode);
    const logitNoBoost = k * (finalUserScoreNoBoost - finalOppScore) + beta0;
    const probNoBoost = 1 / (1 + Math.exp(-logitNoBoost));
    const winProbPct = clamp(Math.round(probNoBoost * 100), 12, 93);

    const logitBoost =
      k * (finalUserScoreNoBoost + abilityPotentialBoost - finalOppScore) + beta0 + 0.34;
    const probBoost = 1 / (1 + Math.exp(-logitBoost));
    const boostedWinProbPct = clamp(Math.round(probBoost * 100), Math.min(95, winProbPct + 7), 96);

    return {
      id: d.id,
      label: d.label,
      shortTag: d.shortTag,
      description: d.description,
      actionType: d.actionType,
      actorSlot: d.actorSlot,
      actorEntityId: d.actorEntityId,
      actorStamina: Math.round(d.actorStamina),
      targetTeammateSlot: d.targetTeammate?.slot,
      targetTeammateEntityId: d.targetTeammate?.id,
      opponentSlot: d.oppSlot,
      opponentEntityId: d.oppEntityId,
      opponentStamina: Math.round(d.oppStamina),
      userStats: [
        { code: d.uCodes[0], key: d.uKeys[0], val: uVal1 },
        { code: d.uCodes[1], key: d.uKeys[1], val: uVal2 },
      ],
      oppStats: [
        { code: d.oCodes[0], key: d.oKeys[0], val: oVal1 },
        { code: d.oCodes[1], key: d.oKeys[1], val: oVal2 },
      ],
      baseUserScore,
      baseOppScore,
      asymmetryBonus: d.asymmetryBonus,
      geometryBonus: d.geometryBonus,
      geometryNote: d.geometryNote,
      synergyBonus: syn.bonus,
      synergyLabel: syn.label,
      chemistryBonus,
      tacticalBonus,
      momentumBonus,
      mismatchPenalty,
      abilityName,
      abilityPotentialBoost,
      finalUserScoreNoBoost,
      finalOppScore,
      winProbPct,
      boostedWinProbPct,
      exploitsWeakness: false,
      leadsToPhase2: d.leadsToPhase2,
      riskWarning: d.riskWarning,
      extraUserStaminaCost: d.extraUserStaminaCost ?? 0,
      extraOppStaminaCost: d.extraOppStaminaCost ?? 0,
      consistencyBonus: d.consistencyBonus ?? 0,
      corridor: d.corridor,
    };
  });

  // Mark the best tactical read option and extract opponent strongest/weakest contested stat
  let bestOpt = evaluatedOptions[0];
  const oppSeenStats: Array<{ code: string; val: number }> = [];
  for (const opt of evaluatedOptions) {
    if (opt.winProbPct > bestOpt.winProbPct) bestOpt = opt;
    for (const st of opt.oppStats) {
      if (!oppSeenStats.some((x) => x.code === st.code)) {
        oppSeenStats.push({ code: st.code, val: st.val });
      }
    }
  }
  bestOpt.exploitsWeakness = true;
  oppSeenStats.sort((a, b) => a.val - b.val);
  const weakStat = oppSeenStats[0] ?? { code: 'POZ', val: insightOppSlot.ovr };
  const strongStat = oppSeenStats[oppSeenStats.length - 1] ?? weakStat;

  const primaryActorSlot =
    roleMode === 'USER_GOALIE' ? homeGoalie.slot : userSkater.slot;
  const primaryActorEntityId =
    roleMode === 'USER_GOALIE' ? homeGoalie.id : userSkater.id;

  return {
    id: `ctx-${period}-${Math.round(clockSec)}-${input.idSeed}`,
    kind,
    phase,
    roleMode,
    title,
    subtitle,
    period,
    clockSec,
    strengthBadge,
    isPowerPlay,
    isShortHanded,
    isClutch,
    cameraFocus,
    primaryActorSlot,
    primaryActorEntityId,
    chainedFromPasserSlot: input.chainedFromPasserSlot,
    chainedPositionBonus: input.chainedPositionBonus,
    opponentInsight: {
      opponentSlot: insightOppSlot,
      opponentStamina: Math.round(insightOppSta),
      postureTitle,
      postureHint,
      strongStat,
      weakStat,
      recommendedOptionId: bestOpt.id,
    },
    options: evaluatedOptions,
  };
}

/**
 * Resolves the user's (or AI's) chosen option in the current phase, determining
 * whether it scores, chains into Phase 2, hits the post, draws a penalty, or turns over!
 */
export function resolveContextualOption(
  situation: ActiveContextualSituation,
  optionId: string,
  useBoost: boolean,
  awayGoaliePulled: boolean,
  homeGoaliePulled: boolean,
  canAddPenalty: boolean
): ContextualResolutionOutcome {
  const opt =
    situation.options.find((o) => o.id === optionId) ?? situation.options[0];

  const finalUserScore =
    opt.finalUserScoreNoBoost + (useBoost ? opt.abilityPotentialBoost : 0);
  const finalOppScore = opt.finalOppScore;
  const effectiveProbPct = useBoost ? opt.boostedWinProbPct : opt.winProbPct;

  const userKon =
    opt.actorSlot.template.position === 'G'
      ? Math.min(99, getGoalieSub(opt.actorSlot, opt.actorStamina, situation.isClutch).odl + opt.consistencyBonus)
      : Math.min(99, getSkaterSub(opt.actorSlot, opt.actorStamina, situation.isClutch).kon + opt.consistencyBonus);

  // Calibrate beta0 back from effectiveProbPct so resolveLogisticDuel adds realistic consistency variance
  const pClamped = clamp(effectiveProbPct / 100, 0.08, 0.96);
  const impliedLogit = Math.log(pClamped / (1 - pClamped));
  const k = 0.084;
  const beta0 = impliedLogit - k * (finalUserScore - finalOppScore);

  const duel = resolveLogisticDuel(finalUserScore, finalOppScore, k, beta0, userKon);
  const succeeded = duel.success;

  const duelBadge = `${opt.userStats[0].code} ${finalUserScore} vs ${opt.oppStats[0].code} ${finalOppScore}`;

  // 1. OFFENSIVE SITUATIONS
  if (situation.roleMode === 'USER_ATTACK') {
    if (opt.actionType === 'PASS_TO_PHASE2') {
      if (succeeded && opt.targetTeammateEntityId) {
        const chainBonus = clamp(4 + Math.round(Math.max(0, duel.margin) * 0.25), 3, 7);
        return {
          option: opt,
          usedBoost: useBoost,
          finalUserScore,
          finalOppScore,
          effectiveProbPct,
          succeeded: true,
          margin: duel.margin,
          outcomeKind: 'PASS_COMPLETED_PHASE2',
          assist1Slot: opt.actorSlot,
          nextPhaseSituationKind: 'PHASE2_ONETIMER_FINISH',
          nextActorEntityId: opt.targetTeammateEntityId,
          chainedBonusForPhase2: chainBonus,
          specialBanner: `✓ Přihrávka prošla (+${chainBonus} do zakončení)!`,
          duelBadge,
        };
      }
      return {
        option: opt,
        usedBoost: useBoost,
        finalUserScore,
        finalOppScore,
        effectiveProbPct,
        succeeded: false,
        margin: duel.margin,
        outcomeKind: 'PASS_INTERCEPTED',
        specialBanner: `✕ ${opt.opponentSlot.template.lastName} srazil přihrávku holí!`,
        duelBadge,
      };
    }

    if (opt.actionType === 'TIP_OR_REBOUND') {
      if (succeeded) {
        // 62% direct deflection/tip goal, 38% juicy rebound right onto tape for Phase 2!
        const directGoal = awayGoaliePulled || Math.random() < 0.64;
        if (directGoal) {
          return {
            option: opt,
            usedBoost: useBoost,
            finalUserScore,
            finalOppScore,
            effectiveProbPct,
            succeeded: true,
            margin: duel.margin,
            outcomeKind: 'GOAL_HOME',
            goalMethod: awayGoaliePulled ? 'EMPTY_NET' : 'DEFLECTION',
            scorerSlot: opt.actorSlot,
            assist1Slot: opt.targetTeammateSlot ?? situation.chainedFromPasserSlot ?? null,
            duelBadge,
          };
        }
        const reboundActorId = opt.targetTeammateEntityId && opt.id === 'OPT_RUSH_PAD_REBOUND'
          ? opt.targetTeammateEntityId
          : opt.actorEntityId;
        return {
          option: opt,
          usedBoost: useBoost,
          finalUserScore,
          finalOppScore,
          effectiveProbPct,
          succeeded: true,
          margin: duel.margin,
          outcomeKind: 'GOALIE_SAVE_REBOUND',
          assist1Slot: opt.targetTeammateSlot ?? opt.actorSlot,
          nextPhaseSituationKind: 'PHASE2_CREASE_REBOUND',
          nextActorEntityId: reboundActorId,
          chainedBonusForPhase2: 5,
          specialBanner: '⚡ Vyražený puk před betonem — 2. fáze: Dorážka!',
          duelBadge,
        };
      }
      // Failed tip/rebound: even on near-miss, 24% chance to kick out a contested rebound!
      if (!awayGoaliePulled && duel.margin > -3.2 && Math.random() < 0.24) {
        const reboundActorId = opt.targetTeammateEntityId && opt.id === 'OPT_RUSH_PAD_REBOUND'
          ? opt.targetTeammateEntityId
          : opt.actorEntityId;
        return {
          option: opt,
          usedBoost: useBoost,
          finalUserScore,
          finalOppScore,
          effectiveProbPct,
          succeeded: false,
          margin: duel.margin,
          outcomeKind: 'GOALIE_SAVE_REBOUND',
          assist1Slot: opt.actorSlot,
          nextPhaseSituationKind: 'PHASE2_CREASE_REBOUND',
          nextActorEntityId: reboundActorId,
          chainedBonusForPhase2: 2,
          specialBanner: '⚡ Odražený kotouč v brankovišti — šance na dorážku!',
          duelBadge,
        };
      }
      return {
        option: opt,
        usedBoost: useBoost,
        finalUserScore,
        finalOppScore,
        effectiveProbPct,
        succeeded: false,
        margin: duel.margin,
        outcomeKind: 'GOALIE_SAVE_FREEZE',
        duelBadge,
      };
    }

    // Direct SHOT or DEKE finish
    if (succeeded) {
      const gMethod: GoalMethod = awayGoaliePulled
        ? 'EMPTY_NET'
        : situation.kind === 'BREAKAWAY_1V0'
        ? 'BREAKAWAY'
        : situation.kind === 'PHASE2_ONETIMER_FINISH'
        ? 'ONE_TIMER'
        : situation.kind === 'PHASE2_CREASE_REBOUND'
        ? 'REBOUND'
        : situation.kind === 'OFF_FACEOFF_SETPLAY'
        ? 'FACEOFF_PLAY'
        : opt.id === 'OPT_POINT_BOMB'
        ? 'POINT_BOMB'
        : 'WRIST';

      return {
        option: opt,
        usedBoost: useBoost,
        finalUserScore,
        finalOppScore,
        effectiveProbPct,
        succeeded: true,
        margin: duel.margin,
        outcomeKind: 'GOAL_HOME',
        goalMethod: gMethod,
        scorerSlot: opt.actorSlot,
        assist1Slot: situation.chainedFromPasserSlot ?? null,
        duelBadge,
      };
    }

    // Failed SHOT or DEKE: check block, post hit, drawn penalty on deke, or goalie save!
    if (opt.opponentSlot.template.position !== 'G' || awayGoaliePulled) {
      return {
        option: opt,
        usedBoost: useBoost,
        finalUserScore,
        finalOppScore,
        effectiveProbPct,
        succeeded: false,
        margin: duel.margin,
        outcomeKind: 'SHOT_BLOCKED',
        duelBadge,
      };
    }

    if (
      opt.actionType === 'DEKE' &&
      canAddPenalty &&
      situation.period <= 3 &&
      duel.margin > -4.0 &&
      getSkaterSub(opt.actorSlot, opt.actorStamina, situation.isClutch).kli >= 80 &&
      Math.random() < 0.25
    ) {
      return {
        option: opt,
        usedBoost: useBoost,
        finalUserScore,
        finalOppScore,
        effectiveProbPct,
        succeeded: false,
        margin: duel.margin,
        outcomeKind: 'PENALTY_DRAWN_PP',
        specialBanner: '⚡ Vynucený faul na kličce — 2 min přesilovka!',
        duelBadge,
      };
    }

    if (duel.margin > -4.5 && Math.random() < 0.16) {
      return {
        option: opt,
        usedBoost: useBoost,
        finalUserScore,
        finalOppScore,
        effectiveProbPct,
        succeeded: false,
        margin: duel.margin,
        outcomeKind: 'POST_HIT',
        specialBanner: '🔔 Zvonivá tyčka za zády brankáře!',
        duelBadge,
      };
    }

    const freezes = Math.random() < 0.48;
    return {
      option: opt,
      usedBoost: useBoost,
      finalUserScore,
      finalOppScore,
      effectiveProbPct,
      succeeded: false,
      margin: duel.margin,
      outcomeKind: freezes ? 'GOALIE_SAVE_FREEZE' : 'GOALIE_SAVE_REBOUND',
      duelBadge,
    };
  }

  // 2. DEFENSIVE & GOALIE SITUATIONS
  if (opt.actionType === 'DEF_COVER_PASS') {
    if (succeeded) {
      if (homeGoaliePulled) {
        return {
          option: opt,
          usedBoost: useBoost,
          finalUserScore,
          finalOppScore,
          effectiveProbPct,
          succeeded: true,
          margin: duel.margin,
          outcomeKind: 'DEFENSE_STOP_CLEAN',
          specialBanner: '✓ Přihrávka do prázdné brány sražena!',
          duelBadge,
        };
      }
      return {
        option: opt,
        usedBoost: useBoost,
        finalUserScore,
        finalOppScore,
        effectiveProbPct,
        succeeded: true,
        margin: duel.margin,
        outcomeKind: 'DEFENSE_PASS_DENIED_PHASE2',
        nextPhaseSituationKind: 'GOALIE_CRISIS_SAVE',
        chainedBonusForPhase2: 4,
        specialBanner: '✓ Křížný pas zavřen! 2. fáze: Střela z úhlu na našeho gólmana (+4)!',
        duelBadge,
      };
    }
    // Failed to deny 2v1 pass -> opponent gets high-danger shot (70% goal, 30% emergency goalie phase!)
    if (!homeGoaliePulled && duel.margin > -3.5 && Math.random() < 0.35) {
      return {
        option: opt,
        usedBoost: useBoost,
        finalUserScore,
        finalOppScore,
        effectiveProbPct,
        succeeded: false,
        margin: duel.margin,
        outcomeKind: 'DEFENSE_PASS_DENIED_PHASE2',
        nextPhaseSituationKind: 'GOALIE_CRISIS_SAVE',
        chainedBonusForPhase2: -3,
        specialBanner: '⚠️ Pas prošel na zadní tyč — poslední šance pro našeho gólmana!',
        duelBadge,
      };
    }
    return {
      option: opt,
      usedBoost: useBoost,
      finalUserScore,
      finalOppScore,
      effectiveProbPct,
      succeeded: false,
      margin: duel.margin,
      outcomeKind: 'GOAL_AWAY',
      goalMethod: homeGoaliePulled ? 'EMPTY_NET' : 'ONE_TIMER',
      scorerSlot: opt.opponentSlot,
      duelBadge,
    };
  }

  if (succeeded) {
    if (opt.actionType === 'DEF_HIT') {
      return {
        option: opt,
        usedBoost: useBoost,
        finalUserScore,
        finalOppScore,
        effectiveProbPct,
        succeeded: true,
        margin: duel.margin,
        outcomeKind: 'DEFENSE_BIG_HIT',
        specialBanner: `💥 Drtivý bodyček! ${opt.opponentSlot.template.lastName} −8 % staminy`,
        duelBadge,
      };
    }
    if (opt.actionType === 'GOALIE_SAVE') {
      const freeze = opt.id === 'OPT_G_GLOVE_FREEZE' || Math.random() < 0.45;
      return {
        option: opt,
        usedBoost: useBoost,
        finalUserScore,
        finalOppScore,
        effectiveProbPct,
        succeeded: true,
        margin: duel.margin,
        outcomeKind: freeze ? 'GOALIE_SAVE_FREEZE' : 'DEFENSE_STOP_CLEAN',
        duelBadge,
      };
    }
    return {
      option: opt,
      usedBoost: useBoost,
      finalUserScore,
      finalOppScore,
      effectiveProbPct,
      succeeded: true,
      margin: duel.margin,
      outcomeKind: opt.actionType === 'DEF_BLOCK' ? 'SHOT_BLOCKED' : 'DEFENSE_STOP_CLEAN',
      duelBadge,
    };
  }

  // Defensive failure: check emergency tripping penalty on POKE before conceding goal!
  if (
    opt.actionType === 'DEF_POKE' &&
    canAddPenalty &&
    situation.period <= 3 &&
    !homeGoaliePulled &&
    opt.actorSlot.template.position !== 'G'
  ) {
    const dis = getSkaterSub(opt.actorSlot, opt.actorStamina, situation.isClutch).dis;
    const foulProb = dis < 75 ? 0.32 : dis < 82 ? 0.18 : 0.08;
    if (Math.random() < foulProb) {
      return {
        option: opt,
        usedBoost: useBoost,
        finalUserScore,
        finalOppScore,
        effectiveProbPct,
        succeeded: false,
        margin: duel.margin,
        outcomeKind: 'PENALTY_COMMITTED_PK',
        specialBanner: '⚠️ Záchranný faul holí — gól nepadl, ale hrajeme 2 min oslabení!',
        duelBadge,
      };
    }
  }

  return {
    option: opt,
    usedBoost: useBoost,
    finalUserScore,
    finalOppScore,
    effectiveProbPct,
    succeeded: false,
    margin: duel.margin,
    outcomeKind: 'GOAL_AWAY',
    goalMethod: homeGoaliePulled ? 'EMPTY_NET' : 'WRIST',
    scorerSlot: opt.opponentSlot,
    duelBadge,
  };
}

export function pickBestAiContextualOption(
  situation: ActiveContextualSituation
): EvaluatedContextualOption {
  return situation.options.reduce(
    (best, cur) => (cur.winProbPct > best.winProbPct ? cur : best),
    situation.options[0]
  );
}
