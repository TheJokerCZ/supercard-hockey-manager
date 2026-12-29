import {
  ClubTeam,
  CrestArchetype,
  DEFAULT_MATCH_TACTICS,
  MatchLengthMode,
  MatchTacticsState,
  OwnedCardInstance,
  PlayerTemplate,
  SlotCode,
  UserClubProfile,
} from '../types/game';
import { PLAYERS, getPlayerById, getPlayersByClub } from '../data/players';
import { getEffectiveSkaterSubAttributes } from './attributeEngine';
import { calculateLineChemistry, getEffectiveCardStats } from './cardMath';
import type { BroadcastImportance, StrengthBadge } from './matchCommentary';
import { runContinuous2DAutoSimulation } from './sim2d/hockeyAiFsm';

export type MatchEventKind =
  | 'PRE_MATCH'
  | 'FACEOFF'
  | 'GOAL'
  | 'SAVE'
  | 'REBOUND_SAVE'
  | 'SHOT_WIDE'
  | 'POST_HIT'
  | 'BLOCK'
  | 'HIT'
  | 'STOPPAGE'
  | 'BROKEN_STICK'
  | 'PENALTY'
  | 'PENALTY_END'
  | 'TIMEOUT'
  | 'GOALIE_PULL'
  | 'GOALIE_CHANGE'
  | 'INJURY'
  | 'PERIOD_END'
  | 'SHOOTOUT';

export type GoalMethod =
  | 'WRIST'
  | 'ONE_TIMER'
  | 'POINT_BOMB'
  | 'DEFLECTION'
  | 'REBOUND'
  | 'BREAKAWAY'
  | 'FACEOFF_PLAY'
  | 'EMPTY_NET'
  | 'PENALTY_SHOT'
  | 'COMBO_PLAY'
  | 'SHOOTOUT';

export interface MatchEventItem {
  id: string;
  period: 1 | 2 | 3 | 4 | 5; // 4 = OT (3v3), 5 = SO
  timeStr: string;
  cumTimeStr?: string;
  teamSide: 'HOME' | 'AWAY';
  kind: MatchEventKind;
  importance?: BroadcastImportance;
  strengthBadge?: StrengthBadge;
  goalMethod?: GoalMethod;
  isPowerPlay?: boolean;
  isShortHanded?: boolean;
  isEmptyNet?: boolean;
  isClutch?: boolean;
  isComboMoment?: boolean;
  plusPlayers?: string[];
  minusPlayers?: string[];
  headline: string;
  detail: string;
  duelBadge?: string;
  homeScore: number;
  awayScore: number;
}

export interface TeamBoxScore {
  goals: number;
  periodGoals: [number, number, number, number]; // P1, P2, P3, OT/SO
  shots: number;
  periodShots: [number, number, number, number];
  shotsWide: number;
  postsHit: number;
  faceoffsWon: number;
  faceoffsTotal: number;
  periodFaceoffsWon: [number, number, number, number];
  blockedShots: number;
  periodBlocks: [number, number, number, number];
  hits: number;
  periodHits: [number, number, number, number];
  reboundChances: number;
  reboundGoals: number;
  deflections: number;
  deflectionGoals: number;
  powerPlays: number;
  powerPlayGoals: number;
  shortHandedGoals: number;
  emptyNetGoals: number;
  penaltyMinutes: number;
  periodPIM: [number, number, number, number];
  timeInAttackSec: number;
}

export interface PlayerMatchStatLine {
  playerId: string;
  instanceId?: string;
  fullName: string;
  teamSide: 'HOME' | 'AWAY';
  position: 'F' | 'D' | 'G';
  slot: SlotCode;
  goals: number;
  assists: number;
  plusMinus: number;
  shots: number;
  shotsWide: number;
  postsHit: number;
  ppGoals: number;
  shGoals: number;
  gwGoals: number;
  blocks: number;
  hits: number;
  pim: number;
  faceoffsWon: number;
  faceoffsTaken: number;
  toiSec: number;
  ppToiSec: number;
  pkToiSec: number;
  stamina: number;
  minStamina: number;
  shifts: number;
  duelsWon: number;
  duelsPlayed: number;
  saves: number;
  shotsAgainst: number;
  goalsAgainst: number;
  goalieSec: number;
  reboundSaves: number;
  shootoutSaves: number;
  shootoutShotsAgainst: number;
  injuryOccurred?: {
    status: 'SHAKEN' | 'INJURED' | 'SUSPENDED';
    games: number;
    note: string;
  };
}

export interface MatchRosterSlot {
  assignedSlot: SlotCode;
  template: PlayerTemplate;
  instance?: Pick<OwnedCardInstance, 'level' | 'isPro'>;
  instanceId?: string;
  chemistryBonus: number;
  ovr: number;
  captainRole?: 'C' | 'A';
  isShaken?: boolean;
  substitutedFor?: string;
}

export interface MatchLineUnit {
  lineNumber: 1 | 2 | 3 | 4;
  lw: MatchRosterSlot;
  c: MatchRosterSlot;
  rw: MatchRosterSlot;
  ld: MatchRosterSlot;
  rd: MatchRosterSlot;
  energy: number; // 0..100
}

export interface MatchTeamSetup {
  clubId?: string;
  name: string;
  shortCode: string;
  primaryColor: string;
  secondaryColor: string;
  crest: CrestArchetype;
  avgOvr: number;
  avgFaceoff: number;
  totalChemistry: number;
  lines: [MatchLineUnit, MatchLineUnit, MatchLineUnit, MatchLineUnit];
  goalie: MatchRosterSlot; // Currently active goalie in net
  starterGoalie: MatchRosterSlot;
  backupGoalie: MatchRosterSlot;
  activeGoalieRole: 'STARTER' | 'BACKUP';
  isGoaliePulled: boolean;
  ppUnits: [MatchRosterSlot[], MatchRosterSlot[]];
  pkUnits: [MatchRosterSlot[], MatchRosterSlot[]];
  otUnits: [MatchRosterSlot[], MatchRosterSlot[]];
  shootoutPickOrder: MatchRosterSlot[];
  captainId: string | null;
  alternateIds: string[];
  defaultTactics?: MatchTacticsState;
}

export interface MatchSimulationResult {
  homeTeam: MatchTeamSetup;
  awayTeam: MatchTeamSetup;
  homeStats: TeamBoxScore;
  awayStats: TeamBoxScore;
  events: MatchEventItem[];
  wentToOvertime: boolean;
  wentToShootout: boolean;
  winner: 'HOME' | 'AWAY';
  threeStars: PlayerMatchStatLine[];
  playerStats: Record<string, PlayerMatchStatLine>;
  lengthMode: MatchLengthMode;
  momentumFinal: number;
}

/** Standard normal variate via Box-Muller */
function randNormal(): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

/**
 * Univerzální logistická rovnice souboje:
 * P = 1 / (1 + exp(-k * (A - D + beta0 + eps)))
 */
export function resolveLogisticDuel(
  attackVal: number,
  defenseVal: number,
  k: number,
  beta0: number,
  consistencyStat = 78
): { success: boolean; prob: number; margin: number } {
  const sigma = Math.max(1.2, 4.5 - 3.0 * ((consistencyStat - 50) / 49));
  const eps = randNormal() * sigma;
  const delta = attackVal - defenseVal + eps;
  const exactLogit = k * delta + beta0;
  const prob = 1 / (1 + Math.exp(-exactLogit));
  const roll = Math.random();
  return {
    success: roll < prob,
    prob,
    margin: delta,
  };
}

export function createEmptyBoxScore(): TeamBoxScore {
  return {
    goals: 0,
    periodGoals: [0, 0, 0, 0],
    shots: 0,
    periodShots: [0, 0, 0, 0],
    shotsWide: 0,
    postsHit: 0,
    faceoffsWon: 0,
    faceoffsTotal: 0,
    periodFaceoffsWon: [0, 0, 0, 0],
    blockedShots: 0,
    periodBlocks: [0, 0, 0, 0],
    hits: 0,
    periodHits: [0, 0, 0, 0],
    reboundChances: 0,
    reboundGoals: 0,
    deflections: 0,
    deflectionGoals: 0,
    powerPlays: 0,
    powerPlayGoals: 0,
    shortHandedGoals: 0,
    emptyNetGoals: 0,
    penaltyMinutes: 0,
    periodPIM: [0, 0, 0, 0],
    timeInAttackSec: 0,
  };
}

function isInstanceUnavailable(inst: OwnedCardInstance | undefined): boolean {
  if (!inst?.condition) return false;
  return (
    (inst.condition.status === 'INJURED' || inst.condition.status === 'SUSPENDED') &&
    inst.condition.gamesRemaining > 0
  );
}

/**
 * Sestaví zápasový tým z profilu hráče včetně 2. brankáře, speciálních formací (PP/PK/OT/SN),
 * kapitána (C/A) a automatického náhradníka za zraněné / potrestané karty.
 */
export function buildMatchTeamFromUserProfile(profile: UserClubProfile): MatchTeamSetup {
  const byId = new Map(profile.collection.map((i) => [i.instanceId, i]));
  const fallbackF = PLAYERS.filter((p) => p.position === 'F' && p.baseOvr <= 76);
  const fallbackD = PLAYERS.filter((p) => p.position === 'D' && p.baseOvr <= 76);
  const fallbackG = PLAYERS.filter((p) => p.position === 'G' && p.baseOvr <= 76);

  const usedReserveIds = new Set<string>();
  const lineupIds = new Set<string>();
  for (const l of profile.lines) {
    if (l.lw) lineupIds.add(l.lw);
    if (l.c) lineupIds.add(l.c);
    if (l.rw) lineupIds.add(l.rw);
    if (l.ld) lineupIds.add(l.ld);
    if (l.rd) lineupIds.add(l.rd);
  }
  if (profile.starterGoalieId) lineupIds.add(profile.starterGoalieId);
  if (profile.backupGoalieId) lineupIds.add(profile.backupGoalieId);

  const findHealthyReserve = (pos: 'F' | 'D' | 'G'): OwnedCardInstance | undefined => {
    return profile.collection
      .filter((inst) => {
        if (lineupIds.has(inst.instanceId) || usedReserveIds.has(inst.instanceId)) return false;
        if (isInstanceUnavailable(inst)) return false;
        const tpl = getPlayerById(inst.templateId);
        return tpl?.position === pos;
      })
      .sort((a, b) => {
        const ta = getPlayerById(a.templateId);
        const tb = getPlayerById(b.templateId);
        const oa = ta ? getEffectiveCardStats(ta, a).ovr : 0;
        const ob = tb ? getEffectiveCardStats(tb, b).ovr : 0;
        return ob - oa;
      })[0];
  };

  const resolveSlot = (
    instId: string | null | undefined,
    assignedSlot: SlotCode,
    fallbackIdx: number
  ): {
    template: PlayerTemplate;
    instance?: Pick<OwnedCardInstance, 'level' | 'isPro'>;
    instanceId?: string;
    isShaken?: boolean;
    substitutedFor?: string;
  } => {
    const pos: 'F' | 'D' | 'G' =
      assignedSlot === 'G' ? 'G' : assignedSlot === 'LD' || assignedSlot === 'RD' ? 'D' : 'F';
    const inst = instId ? byId.get(instId) : undefined;
    const tpl = inst ? getPlayerById(inst.templateId) : undefined;

    if (inst && tpl) {
      if (!isInstanceUnavailable(inst)) {
        return {
          template: tpl,
          instance: inst,
          instanceId: inst.instanceId,
          isShaken: inst.condition?.status === 'SHAKEN',
        };
      }
      // Injured or suspended -> substitute best healthy reserve of matching position!
      const reserve = findHealthyReserve(pos);
      if (reserve) {
        const resTpl = getPlayerById(reserve.templateId);
        if (resTpl) {
          usedReserveIds.add(reserve.instanceId);
          return {
            template: resTpl,
            instance: reserve,
            instanceId: reserve.instanceId,
            substitutedFor: tpl.fullName,
          };
        }
      }
    }

    const fb =
      pos === 'G'
        ? fallbackG[fallbackIdx % fallbackG.length]
        : pos === 'D'
        ? fallbackD[fallbackIdx % fallbackD.length]
        : fallbackF[fallbackIdx % fallbackF.length];
    return { template: fb, substitutedFor: tpl?.fullName };
  };

  const captainId = profile.captaincy?.captainId ?? null;
  const alternateIds = [
    profile.captaincy?.alternate1Id,
    profile.captaincy?.alternate2Id,
  ].filter((x): x is string => Boolean(x));

  const getCaptainRole = (instanceId?: string): 'C' | 'A' | undefined => {
    if (!instanceId) return undefined;
    if (captainId === instanceId) return 'C';
    if (alternateIds.includes(instanceId)) return 'A';
    return undefined;
  };

  const dPairs: Array<[ReturnType<typeof resolveSlot>, ReturnType<typeof resolveSlot>]> = [
    [resolveSlot(profile.lines[0]?.ld, 'LD', 0), resolveSlot(profile.lines[0]?.rd, 'RD', 1)],
    [resolveSlot(profile.lines[1]?.ld, 'LD', 2), resolveSlot(profile.lines[1]?.rd, 'RD', 3)],
    [resolveSlot(profile.lines[2]?.ld, 'LD', 4), resolveSlot(profile.lines[2]?.rd, 'RD', 5)],
  ];

  let totalChemistry = 0;
  const ovrs: number[] = [];
  const centerFaceoffs: number[] = [];
  const slotByInstanceId = new Map<string, MatchRosterSlot>();

  const builtLines = ([0, 1, 2, 3] as const).map((idx) => {
    const lf = profile.lines[idx];
    const lwRaw = resolveSlot(lf?.lw, 'LW', idx * 3);
    const cRaw = resolveSlot(lf?.c, 'C', idx * 3 + 1);
    const rwRaw = resolveSlot(lf?.rw, 'RW', idx * 3 + 2);
    const [ldRaw, rdRaw] = dPairs[idx < 3 ? idx : 0];

    const chem = calculateLineChemistry(
      idx < 3
        ? [lwRaw.template, cRaw.template, rwRaw.template, ldRaw.template, rdRaw.template]
        : [lwRaw.template, cRaw.template, rwRaw.template]
    );
    totalChemistry += chem.totalBonusPoints;

    const makeUnitSlot = (
      raw: ReturnType<typeof resolveSlot>,
      assignedSlot: SlotCode
    ): MatchRosterSlot => {
      const eff = getEffectiveCardStats(raw.template, raw.instance);
      const capRole = getCaptainRole(raw.instanceId);
      const capBonus = capRole === 'C' ? 2 : capRole === 'A' ? 1 : 0;
      const shakenPenalty = raw.isShaken ? -2 : 0;
      const cb = Math.max(-2, (chem.cardBonuses[raw.template.id] ?? 0) + capBonus + shakenPenalty);
      if (idx < 3 || (assignedSlot !== 'LD' && assignedSlot !== 'RD')) {
        ovrs.push(eff.ovr);
      }
      if (assignedSlot === 'C') {
        const cSub = getEffectiveSkaterSubAttributes(raw.template, raw.instance, {
          assignedSlot: 'C',
          chemistryBonus: cb,
        });
        centerFaceoffs.push(cSub.vha);
      }
      const slotObj: MatchRosterSlot = {
        assignedSlot,
        template: raw.template,
        instance: raw.instance,
        instanceId: raw.instanceId,
        chemistryBonus: cb,
        ovr: eff.ovr,
        captainRole: capRole,
        isShaken: raw.isShaken,
        substitutedFor: raw.substitutedFor,
      };
      if (raw.instanceId && !slotByInstanceId.has(raw.instanceId)) {
        slotByInstanceId.set(raw.instanceId, slotObj);
      }
      return slotObj;
    };

    return {
      lineNumber: (idx + 1) as 1 | 2 | 3 | 4,
      lw: makeUnitSlot(lwRaw, 'LW'),
      c: makeUnitSlot(cRaw, 'C'),
      rw: makeUnitSlot(rwRaw, 'RW'),
      ld: makeUnitSlot(ldRaw, 'LD'),
      rd: makeUnitSlot(rdRaw, 'RD'),
      energy: 100,
    };
  }) as [MatchLineUnit, MatchLineUnit, MatchLineUnit, MatchLineUnit];

  const starterRaw = resolveSlot(profile.starterGoalieId, 'G', 0);
  const backupRaw = resolveSlot(profile.backupGoalieId ?? profile.starterGoalieId, 'G', 1);

  const makeGoalieSlot = (raw: ReturnType<typeof resolveSlot>): MatchRosterSlot => {
    const eff = getEffectiveCardStats(raw.template, raw.instance);
    return {
      assignedSlot: 'G',
      template: raw.template,
      instance: raw.instance,
      instanceId: raw.instanceId,
      chemistryBonus: raw.isShaken ? -2 : 0,
      ovr: eff.ovr,
      isShaken: raw.isShaken,
      substitutedFor: raw.substitutedFor,
    };
  };

  const starterGoalie = makeGoalieSlot(starterRaw);
  const backupGoalie = makeGoalieSlot(backupRaw);
  ovrs.push(starterGoalie.ovr);

  // Resolve Special Teams Units (falling back to regular lines if unset or unavailable)
  const resolveList = (ids: Array<string | null | undefined>, fallback: MatchRosterSlot[]) => {
    const out: MatchRosterSlot[] = [];
    const seen = new Set<string>();
    for (const id of ids) {
      if (!id || seen.has(id)) continue;
      const found = slotByInstanceId.get(id);
      if (found) {
        out.push(found);
        seen.add(id);
      }
    }
    for (const fb of fallback) {
      if (out.length >= fallback.length) break;
      const key = fb.instanceId ?? fb.template.id;
      if (!seen.has(key)) {
        out.push(fb);
        seen.add(key);
      }
    }
    return out;
  };

  const st = profile.specialTeams;
  const l1 = builtLines[0];
  const l2 = builtLines[1];
  const l3 = builtLines[2];

  const pp1 = resolveList(
    st ? [st.pp1.f1, st.pp1.f2, st.pp1.f3, st.pp1.f4, st.pp1.d1] : [],
    [l1.lw, l1.c, l1.rw, l2.lw, l1.ld]
  );
  const pp2 = resolveList(
    st ? [st.pp2.f1, st.pp2.f2, st.pp2.f3, st.pp2.f4, st.pp2.d1] : [],
    [l2.c, l2.rw, l3.lw, l3.rw, l2.ld]
  );
  const pk1 = resolveList(
    st ? [st.pk1.f1, st.pk1.f2, st.pk1.d1, st.pk1.d2] : [],
    [l3.c, l3.lw, l1.rd, l2.rd]
  );
  const pk2 = resolveList(
    st ? [st.pk2.f1, st.pk2.f2, st.pk2.d1, st.pk2.d2] : [],
    [l2.c, l1.c, l3.ld, l3.rd]
  );
  const ot1 = resolveList(st ? [st.ot1.f1, st.ot1.f2, st.ot1.d1] : [], [l1.c, l1.rw, l1.ld]);
  const ot2 = resolveList(st ? [st.ot2.f1, st.ot2.f2, st.ot2.d1] : [], [l2.c, l2.lw, l2.ld]);
  const shootoutPickOrder = resolveList(st ? st.shootoutOrder : [], [
    l1.lw,
    l1.c,
    l1.rw,
    l2.lw,
    l2.rw,
  ]);

  const avgOvr = Math.round(ovrs.reduce((a, b) => a + b, 0) / Math.max(1, ovrs.length));
  const avgFaceoff = Math.round(
    centerFaceoffs.reduce((a, b) => a + b, 0) / Math.max(1, centerFaceoffs.length)
  );

  return {
    name: profile.clubName,
    shortCode: profile.shortCode,
    primaryColor: profile.primaryColor,
    secondaryColor: profile.secondaryColor,
    crest: profile.crest,
    avgOvr,
    avgFaceoff,
    totalChemistry,
    lines: builtLines,
    goalie: starterGoalie,
    starterGoalie,
    backupGoalie,
    activeGoalieRole: 'STARTER',
    isGoaliePulled: false,
    ppUnits: [pp1, pp2],
    pkUnits: [pk1, pk2],
    otUnits: [ot1, ot2],
    shootoutPickOrder,
    captainId,
    alternateIds,
    defaultTactics: { ...DEFAULT_MATCH_TACTICS, ...(profile.tactics ?? {}) },
  };
}

/**
 * Sestaví AI soupeře z libovolného klubu Prime Ice League včetně 2. brankáře a speciálních formací.
 */
export function buildMatchTeamFromClub(
  club: ClubTeam,
  targetOvr?: number
): MatchTeamSetup {
  const roster = getPlayersByClub(club.id);
  const forwards = roster
    .filter((p) => p.position === 'F')
    .sort((a, b) => b.baseOvr - a.baseOvr);
  const defenders = roster
    .filter((p) => p.position === 'D')
    .sort((a, b) => b.baseOvr - a.baseOvr);
  const goalies = roster
    .filter((p) => p.position === 'G')
    .sort((a, b) => b.baseOvr - a.baseOvr);

  const remF = [...forwards];
  const popF = (preferSlot: 'C' | 'LW' | 'RW'): PlayerTemplate => {
    let bestIdx = 0;
    let bestSc = -999;
    for (let i = 0; i < remF.length; i++) {
      const p = remF[i];
      const vha = getEffectiveSkaterSubAttributes(p).vha;
      const sc =
        preferSlot === 'C'
          ? p.baseOvr + vha * 0.4 + (p.slot === 'C' ? 8 : 0)
          : p.baseOvr + (p.slot === preferSlot ? 3 : 0);
      if (sc > bestSc) {
        bestSc = sc;
        bestIdx = i;
      }
    }
    return remF.splice(bestIdx, 1)[0] ?? forwards[0];
  };

  const cSlots = [popF('C'), popF('C'), popF('C'), popF('C')];
  const lwSlots = [popF('LW'), popF('LW'), popF('LW'), popF('LW')];
  const rwSlots = [popF('RW'), popF('RW'), popF('RW'), popF('RW')];

  const rawAvg =
    [...cSlots, ...lwSlots, ...rwSlots, ...defenders.slice(0, 6), goalies[0]]
      .filter(Boolean)
      .reduce((s, p) => s + p.baseOvr, 0) / 19;

  let virtualLevel = 1;
  let virtualPro = false;
  if (targetOvr !== undefined) {
    const diff = targetOvr - rawAvg;
    if (diff >= 3) {
      virtualPro = true;
      virtualLevel = Math.min(15, 1 + Math.round((diff - 3) * 2.5));
    } else if (diff > 0) {
      virtualLevel = Math.min(10, 1 + Math.round(diff * 2.5));
    }
  }
  const virtualInst = { level: virtualLevel, isPro: virtualPro };

  const scaleShift =
    targetOvr !== undefined && targetOvr < rawAvg - 1.5
      ? Math.max(-6, Math.round(targetOvr - rawAvg))
      : 0;

  const adjustTpl = (tpl: PlayerTemplate): PlayerTemplate => {
    if (scaleShift === 0) return tpl;
    const clamp = (n: number) => Math.min(99, Math.max(52, n + scaleShift));
    return {
      ...tpl,
      baseOvr: clamp(tpl.baseOvr),
      skaterStats: tpl.skaterStats
        ? {
            sho: clamp(tpl.skaterStats.sho),
            pas: clamp(tpl.skaterStats.pas),
            def: clamp(tpl.skaterStats.def),
            phy: clamp(tpl.skaterStats.phy),
            dek: clamp(tpl.skaterStats.dek),
            spd: clamp(tpl.skaterStats.spd),
          }
        : undefined,
      goalieStats: tpl.goalieStats
        ? {
            ref: clamp(tpl.goalieStats.ref),
            glo: clamp(tpl.goalieStats.glo),
            pos: clamp(tpl.goalieStats.pos),
            bre: clamp(tpl.goalieStats.bre),
            but: clamp(tpl.goalieStats.but),
            vis: clamp(tpl.goalieStats.vis),
          }
        : undefined,
    };
  };

  let totalChemistry = 0;
  const ovrs: number[] = [];
  const centerFaceoffs: number[] = [];

  const lines = ([0, 1, 2, 3] as const).map((idx) => {
    const dIdx = idx < 3 ? idx * 2 : 0;
    const lwT = adjustTpl(lwSlots[idx]);
    const cT = adjustTpl(cSlots[idx]);
    const rwT = adjustTpl(rwSlots[idx]);
    const ldT = adjustTpl(defenders[dIdx] ?? defenders[0]);
    const rdT = adjustTpl(defenders[dIdx + 1] ?? defenders[1] ?? defenders[0]);

    const chem = calculateLineChemistry(
      idx < 3 ? [lwT, cT, rwT, ldT, rdT] : [lwT, cT, rwT]
    );
    totalChemistry += chem.totalBonusPoints;

    const mk = (tpl: PlayerTemplate, slot: SlotCode): MatchRosterSlot => {
      const eff = getEffectiveCardStats(tpl, virtualInst);
      const cb = Math.min(2, chem.cardBonuses[tpl.id] ?? 1);
      if (idx < 3 || (slot !== 'LD' && slot !== 'RD')) ovrs.push(eff.ovr);
      if (slot === 'C') {
        centerFaceoffs.push(
          getEffectiveSkaterSubAttributes(tpl, virtualInst, {
            assignedSlot: 'C',
            chemistryBonus: cb,
          }).vha
        );
      }
      return {
        assignedSlot: slot,
        template: tpl,
        instance: virtualInst,
        chemistryBonus: cb,
        ovr: eff.ovr,
      };
    };

    return {
      lineNumber: (idx + 1) as 1 | 2 | 3 | 4,
      lw: mk(lwT, 'LW'),
      c: mk(cT, 'C'),
      rw: mk(rwT, 'RW'),
      ld: mk(ldT, 'LD'),
      rd: mk(rdT, 'RD'),
      energy: 100,
    };
  }) as [MatchLineUnit, MatchLineUnit, MatchLineUnit, MatchLineUnit];

  const g1Tpl = adjustTpl(goalies[0]);
  const g2Tpl = adjustTpl(goalies[1] ?? goalies[0]);
  const g1Eff = getEffectiveCardStats(g1Tpl, virtualInst);
  const g2Eff = getEffectiveCardStats(g2Tpl, virtualInst);
  ovrs.push(g1Eff.ovr);

  const starterGoalie: MatchRosterSlot = {
    assignedSlot: 'G',
    template: g1Tpl,
    instance: virtualInst,
    chemistryBonus: 0,
    ovr: g1Eff.ovr,
  };
  const backupGoalie: MatchRosterSlot = {
    assignedSlot: 'G',
    template: g2Tpl,
    instance: virtualInst,
    chemistryBonus: 0,
    ovr: g2Eff.ovr,
  };

  const l1 = lines[0];
  const l2 = lines[1];
  const l3 = lines[2];
  l1.c.captainRole = 'C';
  l1.ld.captainRole = 'A';
  l2.c.captainRole = 'A';

  return {
    clubId: club.id,
    name: club.fullName,
    shortCode: club.code,
    primaryColor: club.primaryColor,
    secondaryColor: club.secondaryColor,
    crest: club.crest,
    avgOvr: Math.round(ovrs.reduce((a, b) => a + b, 0) / Math.max(1, ovrs.length)),
    avgFaceoff: Math.round(
      centerFaceoffs.reduce((a, b) => a + b, 0) / Math.max(1, centerFaceoffs.length)
    ),
    totalChemistry,
    lines,
    goalie: starterGoalie,
    starterGoalie,
    backupGoalie,
    activeGoalieRole: 'STARTER',
    isGoaliePulled: false,
    ppUnits: [
      [l1.lw, l1.c, l1.rw, l2.lw, l1.ld],
      [l2.c, l2.rw, l3.lw, l3.rw, l2.ld],
    ],
    pkUnits: [
      [l3.c, l3.lw, l1.rd, l2.rd],
      [l2.c, l1.c, l3.ld, l3.rd],
    ],
    otUnits: [
      [l1.c, l1.rw, l1.ld],
      [l2.c, l2.lw, l2.ld],
    ],
    shootoutPickOrder: [l1.lw, l1.c, l1.rw, l2.lw, l2.rw],
    captainId: l1.c.template.id,
    alternateIds: [l1.ld.template.id, l2.c.template.id],
  };
}

/**
 * Sjednocený automatický simulátor: běží přes naprosto stejný kontinuální 2D engine
 * (Continuous2DMatchEngine) a vícefázové kontextové situace jako živý 2D zápas.
 */
export function simulateHockeyMatch(
  homeSetup: MatchTeamSetup,
  awaySetup: MatchTeamSetup,
  lengthMode: MatchLengthMode = 'STANDARD'
): MatchSimulationResult {
  return runContinuous2DAutoSimulation(homeSetup, awaySetup, lengthMode);
}
