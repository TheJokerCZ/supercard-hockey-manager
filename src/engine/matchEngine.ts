import {
  ClubTeam,
  CrestArchetype,
  GoalieSubAttributes,
  OwnedCardInstance,
  PlayerTemplate,
  SkaterSubAttributes,
  SlotCode,
  UserClubProfile,
} from '../types/game';
import { PLAYERS, getPlayerById, getPlayersByClub } from '../data/players';
import {
  getEffectiveGoalieSubAttributes,
  getEffectiveSkaterSubAttributes,
} from './attributeEngine';
import { calculateLineChemistry, getEffectiveCardStats } from './cardMath';

export type MatchEventKind =
  | 'FACEOFF'
  | 'GOAL'
  | 'SAVE'
  | 'REBOUND_SAVE'
  | 'BLOCK'
  | 'HIT'
  | 'PENALTY'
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
  | 'SHOOTOUT';

export interface MatchEventItem {
  id: string;
  period: 1 | 2 | 3 | 4 | 5; // 4 = OT (3v3), 5 = SO
  timeStr: string;
  teamSide: 'HOME' | 'AWAY';
  kind: MatchEventKind;
  goalMethod?: GoalMethod;
  isPowerPlay?: boolean;
  isClutch?: boolean;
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
  faceoffsWon: number;
  faceoffsTotal: number;
  blockedShots: number;
  hits: number;
  reboundChances: number;
  reboundGoals: number;
  deflections: number;
  deflectionGoals: number;
  powerPlays: number;
  powerPlayGoals: number;
  penaltyMinutes: number;
}

export interface PlayerMatchStatLine {
  playerId: string;
  fullName: string;
  teamSide: 'HOME' | 'AWAY';
  position: 'F' | 'D' | 'G';
  slot: SlotCode;
  goals: number;
  assists: number;
  shots: number;
  blocks: number;
  hits: number;
  faceoffsWon: number;
  faceoffsTaken: number;
  saves: number;
  shotsAgainst: number;
  reboundSaves: number;
}

export interface MatchRosterSlot {
  assignedSlot: SlotCode;
  template: PlayerTemplate;
  instance?: Pick<OwnedCardInstance, 'level' | 'isPro'>;
  chemistryBonus: number;
  ovr: number;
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
  name: string;
  shortCode: string;
  primaryColor: string;
  secondaryColor: string;
  crest: CrestArchetype;
  avgOvr: number;
  avgFaceoff: number;
  totalChemistry: number;
  lines: [MatchLineUnit, MatchLineUnit, MatchLineUnit, MatchLineUnit];
  goalie: MatchRosterSlot;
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
 * Univerzální logistická rovnice souboje ze Sekce 5.3 blueprintu:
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
    faceoffsWon: 0,
    faceoffsTotal: 0,
    blockedShots: 0,
    hits: 0,
    reboundChances: 0,
    reboundGoals: 0,
    deflections: 0,
    deflectionGoals: 0,
    powerPlays: 0,
    powerPlayGoals: 0,
    penaltyMinutes: 0,
  };
}

function formatClock(secondsElapsedInPeriod: number): string {
  const clamped = Math.min(1199, Math.max(5, Math.round(secondsElapsedInPeriod)));
  const mm = String(Math.floor(clamped / 60)).padStart(2, '0');
  const ss = String(clamped % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

/**
 * Sestaví zápasový tým z profilu hráče (doplní případná prázdná místa náhradníky).
 */
export function buildMatchTeamFromUserProfile(profile: UserClubProfile): MatchTeamSetup {
  const byId = new Map(profile.collection.map((i) => [i.instanceId, i]));
  const fallbackF = PLAYERS.filter((p) => p.position === 'F' && p.baseOvr <= 76);
  const fallbackD = PLAYERS.filter((p) => p.position === 'D' && p.baseOvr <= 76);
  const fallbackG = PLAYERS.filter((p) => p.position === 'G' && p.baseOvr <= 76);

  const resolveSlot = (
    instId: string | null | undefined,
    assignedSlot: SlotCode,
    fallbackIdx: number
  ): { template: PlayerTemplate; instance?: Pick<OwnedCardInstance, 'level' | 'isPro'> } => {
    const inst = instId ? byId.get(instId) : undefined;
    const tpl = inst ? getPlayerById(inst.templateId) : undefined;
    if (tpl) return { template: tpl, instance: inst };
    if (assignedSlot === 'G') {
      return { template: fallbackG[fallbackIdx % fallbackG.length] };
    }
    if (assignedSlot === 'LD' || assignedSlot === 'RD') {
      return { template: fallbackD[fallbackIdx % fallbackD.length] };
    }
    return { template: fallbackF[fallbackIdx % fallbackF.length] };
  };

  // Resolve 3 defensive pairs so 4th forward line rotates with top D pair
  const dPairs: Array<[ReturnType<typeof resolveSlot>, ReturnType<typeof resolveSlot>]> = [
    [resolveSlot(profile.lines[0]?.ld, 'LD', 0), resolveSlot(profile.lines[0]?.rd, 'RD', 1)],
    [resolveSlot(profile.lines[1]?.ld, 'LD', 2), resolveSlot(profile.lines[1]?.rd, 'RD', 3)],
    [resolveSlot(profile.lines[2]?.ld, 'LD', 4), resolveSlot(profile.lines[2]?.rd, 'RD', 5)],
  ];

  let totalChemistry = 0;
  const ovrs: number[] = [];
  const centerFaceoffs: number[] = [];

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
      const cb = chem.cardBonuses[raw.template.id] ?? 0;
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
      return {
        assignedSlot,
        template: raw.template,
        instance: raw.instance,
        chemistryBonus: cb,
        ovr: eff.ovr,
      };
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

  const goalieRaw = resolveSlot(
    profile.starterGoalieId ?? profile.backupGoalieId,
    'G',
    0
  );
  const goalieEff = getEffectiveCardStats(goalieRaw.template, goalieRaw.instance);
  ovrs.push(goalieEff.ovr);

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
    goalie: {
      assignedSlot: 'G',
      template: goalieRaw.template,
      instance: goalieRaw.instance,
      chemistryBonus: 0,
      ovr: goalieEff.ovr,
    },
  };
}

/**
 * Sestaví AI soupeře z libovolného klubu Prime Ice League.
 * V režimu `targetOvr` jemně zkalibruje soupeře k úrovni hráčova týmu pro vyrovnanou exhibici.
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

  // Pick 4 best centers for C slots, rest on wings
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

  // Optional level/tier adjustment for matched exhibition mode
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

  // If targetOvr is lower than PIL club's stars (e.g. Bronze starter 76 OVR), pick depth roster cards first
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

  const gTpl = adjustTpl(goalies[0]);
  const gEff = getEffectiveCardStats(gTpl, virtualInst);
  ovrs.push(gEff.ovr);

  return {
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
    goalie: {
      assignedSlot: 'G',
      template: gTpl,
      instance: virtualInst,
      chemistryBonus: 0,
      ovr: gEff.ovr,
    },
  };
}

/**
 * Hlavní simulátor hokejového zápasu podle kompletní matematiky v `attribute_simulation_blueprint.md`.
 */
export function simulateHockeyMatch(
  homeSetup: MatchTeamSetup,
  awaySetup: MatchTeamSetup
): MatchSimulationResult {
  // Clone line energies so inputs remain pure
  const home: MatchTeamSetup = {
    ...homeSetup,
    lines: homeSetup.lines.map((l) => ({ ...l, energy: 100 })) as MatchTeamSetup['lines'],
  };
  const away: MatchTeamSetup = {
    ...awaySetup,
    lines: awaySetup.lines.map((l) => ({ ...l, energy: 100 })) as MatchTeamSetup['lines'],
  };

  const homeStats = createEmptyBoxScore();
  const awayStats = createEmptyBoxScore();
  const events: MatchEventItem[] = [];
  const playerStats: Record<string, PlayerMatchStatLine> = {};

  const ensureStatLine = (slot: MatchRosterSlot, side: 'HOME' | 'AWAY'): PlayerMatchStatLine => {
    const key = `${side}:${slot.template.id}`;
    if (!playerStats[key]) {
      playerStats[key] = {
        playerId: slot.template.id,
        fullName: slot.template.fullName,
        teamSide: side,
        position: slot.template.position,
        slot: slot.assignedSlot,
        goals: 0,
        assists: 0,
        shots: 0,
        blocks: 0,
        hits: 0,
        faceoffsWon: 0,
        faceoffsTaken: 0,
        saves: 0,
        shotsAgainst: 0,
        reboundSaves: 0,
      };
    }
    return playerStats[key];
  };

  // Pre-register all roster players
  for (const [side, team] of [
    ['HOME', home],
    ['AWAY', away],
  ] as const) {
    ensureStatLine(team.goalie, side);
    for (const l of team.lines) {
      ensureStatLine(l.lw, side);
      ensureStatLine(l.c, side);
      ensureStatLine(l.rw, side);
      ensureStatLine(l.ld, side);
      ensureStatLine(l.rd, side);
    }
  }

  let eventCounter = 1;
  const pushEvent = (item: Omit<MatchEventItem, 'id' | 'homeScore' | 'awayScore'>) => {
    events.push({
      ...item,
      id: `ev-${eventCounter++}`,
      homeScore: homeStats.goals,
      awayScore: awayStats.goals,
    });
  };

  const getSkaterEff = (
    slot: MatchRosterSlot,
    energy: number,
    isClutch: boolean
  ): SkaterSubAttributes =>
    getEffectiveSkaterSubAttributes(slot.template, slot.instance, {
      assignedSlot: slot.assignedSlot,
      chemistryBonus: slot.chemistryBonus,
      energy,
      isClutchMoment: isClutch,
    });

  const getGoalieEff = (slot: MatchRosterSlot, isClutch: boolean): GoalieSubAttributes =>
    getEffectiveGoalieSubAttributes(slot.template, slot.instance, {
      assignedSlot: 'G',
      isClutchMoment: isClutch,
    });

  const pickActiveLine = (
    team: MatchTeamSetup,
    situation: 'EVEN' | 'PP' | 'PK' | 'CLUTCH'
  ): MatchLineUnit => {
    const baseWeights =
      situation === 'PP' || situation === 'CLUTCH'
        ? [0.54, 0.34, 0.09, 0.03]
        : situation === 'PK'
        ? [0.22, 0.24, 0.32, 0.22]
        : [0.35, 0.29, 0.21, 0.15];

    const weights = team.lines.map((l, idx) => {
      const freshness = 0.45 + 0.55 * (l.energy / 100);
      return baseWeights[idx] * freshness;
    });
    const total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    for (let i = 0; i < 4; i++) {
      r -= weights[i];
      if (r <= 0) return team.lines[i];
    }
    return team.lines[0];
  };

  const updateEnergiesAfterShift = (
    team: MatchTeamSetup,
    activeLineNum: 1 | 2 | 3 | 4,
    tempoCost = 9.5
  ) => {
    for (const line of team.lines) {
      if (line.lineNumber === activeLineNum) {
        const avgVyd =
          (getEffectiveSkaterSubAttributes(line.lw.template, line.lw.instance).vyd +
            getEffectiveSkaterSubAttributes(line.c.template, line.c.instance).vyd +
            getEffectiveSkaterSubAttributes(line.rw.template, line.rw.instance).vyd) /
          3;
        const drain = tempoCost * (1.3 - 0.5 * ((avgVyd - 50) / 49));
        line.energy = Math.max(22, line.energy - drain);
      } else {
        line.energy = Math.min(100, line.energy + 5.2);
      }
    }
  };

  let powerPlaySide: 'HOME' | 'AWAY' | null = null;
  let powerPlayShiftsLeft = 0;
  let nextFaceoffZone: 'NEUTRAL' | 'HOME_OFF' | 'AWAY_OFF' = 'NEUTRAL';

  const runShift = (
    period: 1 | 2 | 3 | 4,
    clockSec: number,
    is3v3 = false
  ): boolean => {
    const timeStr = formatClock(clockSec);
    const isClose = Math.abs(homeStats.goals - awayStats.goals) <= 1;
    const isClutch = is3v3 || (period === 3 && clockSec >= 1080 && isClose);

    const homeSit =
      powerPlaySide === 'HOME'
        ? 'PP'
        : powerPlaySide === 'AWAY'
        ? 'PK'
        : isClutch
        ? 'CLUTCH'
        : 'EVEN';
    const awaySit =
      powerPlaySide === 'AWAY'
        ? 'PP'
        : powerPlaySide === 'HOME'
        ? 'PK'
        : isClutch
        ? 'CLUTCH'
        : 'EVEN';

    const hLine = pickActiveLine(home, homeSit);
    const aLine = pickActiveLine(away, awaySit);

    if (powerPlayShiftsLeft > 0) {
      powerPlayShiftsLeft -= 1;
      if (powerPlayShiftsLeft === 0) {
        // Keep powerPlaySide active for this shift, clear at end
      }
    }

    // 1. FACEOFF (VHA + SÍL + Hand L/R bonus)
    const dotSide: 'L' | 'R' | 'C' =
      nextFaceoffZone === 'NEUTRAL' ? 'C' : Math.random() < 0.5 ? 'L' : 'R';
    const hCenterEff = getSkaterEff(hLine.c, hLine.energy, isClutch);
    const aCenterEff = getSkaterEff(aLine.c, aLine.energy, isClutch);

    const hHandBonus = dotSide !== 'C' && hLine.c.template.hand === dotSide ? 2.5 : 0;
    const aHandBonus = dotSide !== 'C' && aLine.c.template.hand === dotSide ? 2.5 : 0;

    const hFoVal = 0.85 * hCenterEff.vha + 0.15 * hCenterEff.sil + hHandBonus;
    const aFoVal = 0.85 * aCenterEff.vha + 0.15 * aCenterEff.sil + aHandBonus;

    const foDuel = resolveLogisticDuel(hFoVal, aFoVal, 0.055, 0, hCenterEff.kon);
    const homeWonFo = foDuel.success;

    homeStats.faceoffsTotal += 1;
    awayStats.faceoffsTotal += 1;
    ensureStatLine(hLine.c, 'HOME').faceoffsTaken += 1;
    ensureStatLine(aLine.c, 'AWAY').faceoffsTaken += 1;

    if (homeWonFo) {
      homeStats.faceoffsWon += 1;
      ensureStatLine(hLine.c, 'HOME').faceoffsWon += 1;
    } else {
      awayStats.faceoffsWon += 1;
      ensureStatLine(aLine.c, 'AWAY').faceoffsWon += 1;
    }

    let attSide: 'HOME' | 'AWAY' = homeWonFo ? 'HOME' : 'AWAY';
    let wonOffZoneFaceoff =
      (attSide === 'HOME' && nextFaceoffZone === 'HOME_OFF') ||
      (attSide === 'AWAY' && nextFaceoffZone === 'AWAY_OFF');

    // Log notable offensive-zone or clutch faceoff wins occasionally
    if (wonOffZoneFaceoff && Math.abs(foDuel.margin) >= 8.5 && Math.random() < 0.22) {
      const winC = attSide === 'HOME' ? hLine.c : aLine.c;
      const loseC = attSide === 'HOME' ? aLine.c : hLine.c;
      const winVha = Math.round(attSide === 'HOME' ? hCenterEff.vha : aCenterEff.vha);
      const loseVha = Math.round(attSide === 'HOME' ? aCenterEff.vha : hCenterEff.vha);
      pushEvent({
        period,
        timeStr,
        teamSide: attSide,
        kind: 'FACEOFF',
        isClutch,
        headline: `${winC.template.lastName} čistě ovládl buly v útočném pásmu`,
        detail: `Přehrál ${loseC.template.lastName} (${dotSide === 'L' ? 'levý' : 'pravý'} kruh) a připravil okamžitý tlak.`,
        duelBadge: `VHA ${winVha} vs ${loseVha}`,
      });
    }

    nextFaceoffZone = 'NEUTRAL';

    // Helper to access attacking and defending units dynamically
    const getContext = (side: 'HOME' | 'AWAY') => {
      const isHome = side === 'HOME';
      const attTeam = isHome ? home : away;
      const defTeam = isHome ? away : home;
      const attLine = isHome ? hLine : aLine;
      const defLine = isHome ? aLine : hLine;
      const attStats = isHome ? homeStats : awayStats;
      const defStats = isHome ? awayStats : homeStats;
      const isPP = powerPlaySide === side;
      return { attTeam, defTeam, attLine, defLine, attStats, defStats, isPP };
    };

    let isQuickFaceoffPlay = wonOffZoneFaceoff && Math.abs(foDuel.margin) >= 6.5;
    let isCounterBreakaway = false;

    // 2. TRANSITION & FORECHECK (unless immediate offensive-zone faceoff shot)
    if (!isQuickFaceoffPlay) {
      const ctx = getContext(attSide);
      const d1 = Math.random() < 0.5 ? ctx.attLine.ld : ctx.attLine.rd;
      const d1Eff = getSkaterEff(d1, ctx.attLine.energy, isClutch);
      const gAttEff = getGoalieEff(ctx.attTeam.goalie, isClutch);

      const forechecker = [ctx.defLine.lw, ctx.defLine.c, ctx.defLine.rw][
        Math.floor(Math.random() * 3)
      ];
      const foreEff = getSkaterEff(forechecker, ctx.defLine.energy, isClutch);

      const breakoutVal =
        0.52 * d1Eff.roz +
        0.24 * d1Eff.agi +
        0.14 * d1Eff.odv +
        0.1 * gAttEff.hul +
        (ctx.isPP ? 6 : 0);
      const forecheckVal = 0.46 * foreEff.for + 0.3 * foreEff.zry + 0.24 * foreEff.hit;

      const transDuel = resolveLogisticDuel(breakoutVal, forecheckVal, 0.075, 0.35, d1Eff.kon);

      if (!transDuel.success) {
        // Turnover on forecheck! Switch attacking side -> quick counter / rush!
        if (foreEff.hit >= 81 && Math.random() < 0.45) {
          ctx.defStats.hits += 1;
          ensureStatLine(forechecker, attSide === 'HOME' ? 'AWAY' : 'HOME').hits += 1;
          if (Math.random() < 0.16) {
            pushEvent({
              period,
              timeStr,
              teamSide: attSide === 'HOME' ? 'AWAY' : 'HOME',
              kind: 'HIT',
              headline: `Drtivý forčeking! ${forechecker.template.lastName} odstavil ${d1.template.lastName}`,
              detail: `Tvrdý hit za brankou vynutil ztrátu puku v nebezpečném prostoru.`,
              duelBadge: `HIT ${Math.round(foreEff.hit)} vs ROV ${Math.round(d1Eff.rov)}`,
            });
          }
        }
        attSide = attSide === 'HOME' ? 'AWAY' : 'HOME';
        isCounterBreakaway = Math.random() < (is3v3 ? 0.65 : 0.42);
      }
    }

    const { attTeam, defTeam, attLine, defLine, attStats, defStats, isPP } =
      getContext(attSide);
    const defSide: 'HOME' | 'AWAY' = attSide === 'HOME' ? 'AWAY' : 'HOME';

    const fSlots = [attLine.lw, attLine.c, attLine.rw];
    const dSlots = [attLine.ld, attLine.rd];
    const defDSlots = [defLine.ld, defLine.rd];

    const fEffs = fSlots.map((s) => getSkaterEff(s, attLine.energy, isClutch));
    const dEffs = dSlots.map((s) => getSkaterEff(s, attLine.energy, isClutch));
    const defDEffs = defDSlots.map((s) => getSkaterEff(s, defLine.energy, isClutch));
    const goalieEff = getGoalieEff(defTeam.goalie, isClutch);

    // Check for Discipline / 2-min Penalty during zone entry (when not already on PP or 3v3)
    if (!powerPlaySide && !is3v3) {
      const carrierIdx = Math.floor(Math.random() * 3);
      const carrier = fSlots[carrierIdx];
      const carrierEff = fEffs[carrierIdx];
      const defIdx = Math.floor(Math.random() * 2);
      const defender = defDSlots[defIdx];
      const defenderEff = defDEffs[defIdx];

      const speedPressure = Math.max(0, (carrierEff.zry + carrierEff.kli) / 2 - (defenderEff.agi + defenderEff.vyp) / 2);
      const indisciplineFactor = 1.45 - 0.95 * ((defenderEff.dis - 50) / 49);
      const foulProb = Math.min(0.14, Math.max(0.015, (0.048 + speedPressure * 0.0025) * indisciplineFactor));

      if (Math.random() < foulProb) {
        powerPlaySide = attSide;
        powerPlayShiftsLeft = 4; // ~2 minutes of game time
        attStats.powerPlays += 1;
        defStats.penaltyMinutes += 2;
        nextFaceoffZone = attSide === 'HOME' ? 'HOME_OFF' : 'AWAY_OFF';

        const foulReason =
          defenderEff.hit > defenderEff.vyp ? 'Nedovolené bránění / vražení' : 'Hákování / podrážení holí';
        pushEvent({
          period,
          timeStr,
          teamSide: defSide,
          kind: 'PENALTY',
          headline: `Vyloučení 2 min: ${defender.template.fullName} (${defTeam.shortCode})`,
          detail: `${foulReason} na unikajícího ${carrier.template.lastName}. Přesilovka 5 na 4 pro ${attTeam.shortCode}!`,
          duelBadge: `DIS ${Math.round(defenderEff.dis)} vs KLI ${Math.round(carrierEff.kli)}`,
        });

        updateEnergiesAfterShift(home, hLine.lineNumber, 10);
        updateEnergiesAfterShift(away, aLine.lineNumber, 10);
        return false;
      }
    }

    // Check whether shift produces an offensive play (~78% even strength, ~90% PP / 3v3)
    const chanceGeneratedProb = isPP || is3v3 ? 0.9 : isQuickFaceoffPlay ? 0.95 : 0.78;
    if (Math.random() > chanceGeneratedProb) {
      if (powerPlayShiftsLeft === 0) powerPlaySide = null;
      updateEnergiesAfterShift(home, hLine.lineNumber);
      updateEnergiesAfterShift(away, aLine.lineNumber);
      return false;
    }

    // 3. SELECT PLAY TYPE BY ROLES ON ICE
    type PlayKind = 'CROSS_PASS' | 'SLOT_WRIST' | 'POINT_BOMB' | 'BREAKAWAY' | 'FACEOFF_SNAP';
    let playKind: PlayKind = 'SLOT_WRIST';

    if (isQuickFaceoffPlay) {
      playKind = 'FACEOFF_SNAP';
    } else if (isCounterBreakaway) {
      // Rush race: RYC + ZRY vs defender RYC + POZ
      const rusherIdx = fEffs[0].ryc >= fEffs[2].ryc ? 0 : 2;
      const rusherEff = fEffs[rusherIdx];
      const chaserEff = defDEffs[0].ryc >= defDEffs[1].ryc ? defDEffs[0] : defDEffs[1];
      const breakDuel = resolveLogisticDuel(
        0.55 * rusherEff.ryc + 0.45 * rusherEff.zry,
        0.55 * chaserEff.ryc + 0.45 * chaserEff.poz,
        0.075,
        -0.35,
        rusherEff.kon
      );
      playKind = breakDuel.success ? 'BREAKAWAY' : 'SLOT_WRIST';
    } else {
      const hasPlaymaker = fSlots.some((s) => s.template.role === 'PLAYMAKER');
      const hasSniper = fSlots.some((s) => s.template.role === 'SNIPER');
      const hasPowerFwd = fSlots.some((s) => s.template.role === 'POWER_FORWARD');
      const hasOffDef = dSlots.some((s) => s.template.role === 'OFFENSIVE_D');

      const wCross = 28 + (hasPlaymaker ? 14 : 0) + (hasSniper ? 10 : 0) + (isPP ? 14 : 0);
      const wWrist = 32 + (hasSniper ? 12 : 0) + (is3v3 ? 18 : 0);
      const wPoint = is3v3 ? 10 : 26 + (hasOffDef ? 16 : 0) + (hasPowerFwd ? 16 : 0) + (isPP ? 8 : 0);

      const roll = Math.random() * (wCross + wWrist + wPoint);
      if (roll < wCross) playKind = 'CROSS_PASS';
      else if (roll < wCross + wWrist) playKind = 'SLOT_WRIST';
      else playKind = 'POINT_BOMB';
    }

    // Pick shooter, passer, and net-front screener/tipper intelligently
    const pickBestForwardIdx = (scoreFn: (s: SkaterSubAttributes) => number, excludeIdx = -1) => {
      let best = excludeIdx === 0 ? 1 : 0;
      let bestVal = -999;
      for (let i = 0; i < 3; i++) {
        if (i === excludeIdx) continue;
        const v = scoreFn(fEffs[i]) + Math.random() * 6;
        if (v > bestVal) {
          bestVal = v;
          best = i;
        }
      }
      return best;
    };

    let shooter: MatchRosterSlot;
    let shooterEff: SkaterSubAttributes;
    let primaryAssist: MatchRosterSlot | null = null;
    let secondaryAssist: MatchRosterSlot | null = null;

    const defBlockerIdx = defDEffs[0].blk >= defDEffs[1].blk ? 0 : 1;
    const defBlocker = defDSlots[defBlockerIdx];
    const defBlockerEff = defDEffs[defBlockerIdx];

    if (playKind === 'POINT_BOMB') {
      const pointIdx = dEffs[0].nap + Math.random() * 5 >= dEffs[1].nap ? 0 : 1;
      shooter = dSlots[pointIdx];
      shooterEff = dEffs[pointIdx];
      const passerIdx = pickBestForwardIdx((s) => s.pas);
      primaryAssist = fSlots[passerIdx];
      secondaryAssist = dSlots[1 - pointIdx];
    } else if (playKind === 'CROSS_PASS') {
      const passerIdx = pickBestForwardIdx((s) => s.pas * 0.7 + s.kli * 0.3);
      const shooterIdx = pickBestForwardIdx((s) => s.nap * 0.6 + s.vyb * 0.4, passerIdx);
      shooter = fSlots[shooterIdx];
      shooterEff = fEffs[shooterIdx];
      primaryAssist = fSlots[passerIdx];
      secondaryAssist = dSlots[0];

      // Defender can intercept cross-ice pass (POZ + VYP vs PAS + VÝB)
      const passerEff = fEffs[passerIdx];
      const passDuel = resolveLogisticDuel(
        0.6 * passerEff.pas + 0.4 * shooterEff.vyb + (isPP ? 5 : 0),
        0.6 * defBlockerEff.poz + 0.4 * defBlockerEff.vyp,
        0.075,
        0.45,
        passerEff.kon
      );
      if (!passDuel.success) {
        if (powerPlayShiftsLeft === 0) powerPlaySide = null;
        updateEnergiesAfterShift(home, hLine.lineNumber);
        updateEnergiesAfterShift(away, aLine.lineNumber);
        return false;
      }
    } else if (playKind === 'FACEOFF_SNAP') {
      // Center wins faceoff cleanly back to winger sniper or offensive D
      const wingIdx = fEffs[0].zap >= fEffs[2].zap ? 0 : 2;
      shooter = fSlots[wingIdx];
      shooterEff = fEffs[wingIdx];
      primaryAssist = attLine.c;
    } else if (playKind === 'BREAKAWAY') {
      const rushIdx = pickBestForwardIdx((s) => s.ryc * 0.5 + s.kli * 0.5);
      shooter = fSlots[rushIdx];
      shooterEff = fEffs[rushIdx];
      primaryAssist = dEffs[0].roz >= dEffs[1].roz ? dSlots[0] : dSlots[1];
    } else {
      // SLOT_WRIST: 1v1 creation (KLI + AGI + ROV vs VYP + AGI + HIT)
      const sIdx = pickBestForwardIdx((s) => s.zap * 0.55 + s.kli * 0.45);
      shooter = fSlots[sIdx];
      shooterEff = fEffs[sIdx];
      const pIdx = pickBestForwardIdx((s) => s.pas, sIdx);
      primaryAssist = fSlots[pIdx];

      const dekeDuel = resolveLogisticDuel(
        0.45 * shooterEff.kli + 0.35 * shooterEff.agi + 0.2 * shooterEff.rov + (isPP ? 4 : 0),
        0.45 * defBlockerEff.vyp + 0.3 * defBlockerEff.agi + 0.25 * defBlockerEff.hit,
        0.075,
        0.55,
        shooterEff.kon
      );
      if (!dekeDuel.success) {
        if (defBlockerEff.hit > defBlockerEff.vyp && Math.random() < 0.5) {
          defStats.hits += 1;
          ensureStatLine(defBlocker, defSide).hits += 1;
        }
        if (powerPlayShiftsLeft === 0) powerPlaySide = null;
        updateEnergiesAfterShift(home, hLine.lineNumber);
        updateEnergiesAfterShift(away, aLine.lineNumber);
        return false;
      }
    }

    // 4. SHOT BLOCK CHECK (Defender BLK vs Shot Release, skipped on clean 1-on-0 breakaway)
    if (playKind !== 'BREAKAWAY') {
      const releaseVal =
        playKind === 'POINT_BOMB'
          ? 0.6 * shooterEff.nap + 0.4 * shooterEff.pas
          : 0.55 * shooterEff.zap + 0.45 * shooterEff.zry;
      const blockBeta = isPP ? -1.75 : playKind === 'POINT_BOMB' ? -1.15 : -1.45;
      const blockDuel = resolveLogisticDuel(
        defBlockerEff.blk,
        releaseVal,
        0.065,
        blockBeta,
        defBlockerEff.kon
      );

      if (blockDuel.success) {
        defStats.blockedShots += 1;
        ensureStatLine(defBlocker, defSide).blocks += 1;
        if (defBlockerEff.blk >= 84 && Math.random() < 0.18) {
          pushEvent({
            period,
            timeStr,
            teamSide: defSide,
            kind: 'BLOCK',
            headline: `Obětavý blok! ${defBlocker.template.lastName} lehl do střely ${shooter.template.lastName}`,
            detail: `Zastavil nebezpečný pokus tělem ještě před brankovištěm.`,
            duelBadge: `BLK ${Math.round(defBlockerEff.blk)}`,
          });
        }
        if (powerPlayShiftsLeft === 0) powerPlaySide = null;
        updateEnergiesAfterShift(home, hLine.lineNumber);
        updateEnergiesAfterShift(away, aLine.lineNumber);
        return false;
      }
    }

    // Shot reaches the net! Record SOG
    attStats.shots += 1;
    ensureStatLine(defTeam.goalie, defSide).shotsAgainst += 1;

    // 5. NET-FRONT BATTLE: SCREEN & DEFLECTION (TEČ + SÍL vs SÍL + HIT/POZ)
    let wasDeflected = false;
    let screenPenalty = 0;
    const netFrontIdx = pickBestForwardIdx(
      (s) => s.tec * 0.55 + s.sil * 0.45,
      shooter.template.position === 'F' ? fSlots.indexOf(shooter) : -1
    );
    const netFrontFwd = fSlots[netFrontIdx];
    const netFrontEff = fEffs[netFrontIdx];
    const creaseDefIdx = defDEffs[0].sil >= defDEffs[1].sil ? 0 : 1;
    const creaseDef = defDSlots[creaseDefIdx];
    const creaseDefEff = defDEffs[creaseDefIdx];

    if (playKind === 'POINT_BOMB' || (playKind === 'SLOT_WRIST' && isPP)) {
      const aScreen = 0.65 * netFrontEff.sil + 0.35 * netFrontEff.rov + (isPP ? 4 : 0);
      const dScreen = 0.65 * creaseDefEff.sil + 0.35 * creaseDefEff.hit;
      const screenDuel = resolveLogisticDuel(aScreen, dScreen, 0.075, 0.0, netFrontEff.kon);

      if (screenDuel.success) {
        // Attacker holds the crease! Apply screen penalty vs goalie CLO & attempt deflection (TEČ)
        screenPenalty = Math.max(0, aScreen - goalieEff.clo) * 0.45;

        if (playKind === 'POINT_BOMB') {
          const tipDuel = resolveLogisticDuel(
            0.7 * netFrontEff.tec + 0.3 * netFrontEff.vyb,
            0.6 * creaseDefEff.poz + 0.4 * creaseDefEff.vyp,
            0.07,
            -1.1,
            netFrontEff.kon
          );
          if (tipDuel.success) {
            wasDeflected = true;
            attStats.deflections += 1;
            // The tipping player becomes the official shooter on goal; point shooter gets primary assist!
            secondaryAssist = primaryAssist;
            primaryAssist = shooter;
            shooter = netFrontFwd;
            shooterEff = netFrontEff;
          }
        }
      }
    }

    ensureStatLine(shooter, attSide).shots += 1;

    // 6. GOALIE SAVE EVALUATION
    let shotAttack = 80;
    let goalieDefense = 80;
    let shotK = 0.07;
    let shotBeta = -1.85;
    let method: GoalMethod = 'WRIST';
    let badgeText = '';

    if (wasDeflected) {
      method = 'DEFLECTION';
      shotAttack = 0.72 * shooterEff.tec + 0.28 * shooterEff.vyb;
      goalieDefense = 0.55 * goalieEff.rte + 0.3 * goalieEff.bet + 0.15 * goalieEff.clo;
      shotK = 0.075;
      shotBeta = -1.85;
      badgeText = `TEČ ${Math.round(shooterEff.tec)} vs RTE ${Math.round(goalieEff.rte)}`;
    } else if (playKind === 'BREAKAWAY') {
      method = 'BREAKAWAY';
      shotAttack = 0.55 * shooterEff.kli + 0.45 * shooterEff.zap;
      goalieDefense = 0.5 * goalieEff.uni + 0.25 * goalieEff.hpk + 0.25 * goalieEff.lap;
      shotK = 0.075;
      shotBeta = -2.05;
      badgeText = `KLI ${Math.round(shooterEff.kli)} vs ÚNI ${Math.round(goalieEff.uni)}`;
    } else if (playKind === 'CROSS_PASS') {
      method = 'ONE_TIMER';
      shotAttack = 0.65 * shooterEff.nap + 0.35 * shooterEff.vyb;
      goalieDefense = 0.45 * goalieEff.pres + 0.3 * goalieEff.lap + 0.25 * goalieEff.vyr;
      shotK = 0.075;
      shotBeta = isPP ? -1.98 : -2.28;
      badgeText = `NÁP ${Math.round(shooterEff.nap)} vs PŘES ${Math.round(goalieEff.pres)}`;
    } else if (playKind === 'FACEOFF_SNAP') {
      method = 'FACEOFF_PLAY';
      shotAttack = 0.65 * shooterEff.zap + 0.35 * shooterEff.nap;
      goalieDefense = 0.45 * goalieEff.lap + 0.3 * goalieEff.uhl + 0.25 * goalieEff.clo - screenPenalty;
      shotK = 0.07;
      shotBeta = -2.48;
      badgeText = `ZÁP ${Math.round(shooterEff.zap)} po buly`;
    } else if (playKind === 'POINT_BOMB') {
      method = 'POINT_BOMB';
      shotAttack = 0.8 * shooterEff.nap + 0.2 * shooterEff.pas;
      goalieDefense =
        0.5 * goalieEff.uhl + 0.25 * goalieEff.vyr + 0.25 * goalieEff.bet - screenPenalty;
      shotK = 0.065;
      shotBeta = screenPenalty > 0 ? -3.05 : -3.65;
      badgeText =
        screenPenalty > 0
          ? `NÁP ${Math.round(shooterEff.nap)} + Clona vs CLO ${Math.round(goalieEff.clo)}`
          : `NÁP ${Math.round(shooterEff.nap)} vs ÚHL ${Math.round(goalieEff.uhl)}`;
    } else {
      method = 'WRIST';
      shotAttack = 0.7 * shooterEff.zap + 0.3 * shooterEff.vyb;
      goalieDefense =
        0.4 * goalieEff.uhl + 0.35 * goalieEff.lap + 0.25 * goalieEff.bet - screenPenalty;
      shotK = 0.07;
      shotBeta = -2.78;
      badgeText = `ZÁP ${Math.round(shooterEff.zap)} vs LAP ${Math.round(goalieEff.lap)}`;
    }

    const saveTest = resolveLogisticDuel(
      shotAttack,
      goalieDefense,
      shotK,
      shotBeta,
      shooterEff.kon
    );

    const registerGoal = (
      scorer: MatchRosterSlot,
      a1: MatchRosterSlot | null,
      a2: MatchRosterSlot | null,
      gMethod: GoalMethod,
      duelChip: string,
      headlineText: string,
      detailText: string
    ): boolean => {
      attStats.goals += 1;
      const pIdx = period <= 3 ? period - 1 : 3;
      attStats.periodGoals[pIdx] += 1;
      if (isPP) attStats.powerPlayGoals += 1;
      if (gMethod === 'DEFLECTION') attStats.deflectionGoals += 1;
      if (gMethod === 'REBOUND') attStats.reboundGoals += 1;

      ensureStatLine(scorer, attSide).goals += 1;
      if (a1 && a1.template.id !== scorer.template.id) {
        ensureStatLine(a1, attSide).assists += 1;
      }
      if (
        a2 &&
        a2.template.id !== scorer.template.id &&
        (!a1 || a2.template.id !== a1.template.id)
      ) {
        ensureStatLine(a2, attSide).assists += 1;
      }

      pushEvent({
        period,
        timeStr,
        teamSide: attSide,
        kind: 'GOAL',
        goalMethod: gMethod,
        isPowerPlay: isPP,
        isClutch,
        headline: headlineText,
        detail: detailText,
        duelBadge: duelChip,
      });

      // Minor penalty ends on a 5v4 Power Play goal!
      if (isPP) {
        powerPlaySide = null;
        powerPlayShiftsLeft = 0;
      }
      nextFaceoffZone = 'NEUTRAL';
      updateEnergiesAfterShift(home, hLine.lineNumber);
      updateEnergiesAfterShift(away, aLine.lineNumber);
      return true;
    };

    if (saveTest.success) {
      // Direct GOAL!
      const assistLabel = primaryAssist
        ? secondaryAssist && secondaryAssist.template.id !== primaryAssist.template.id
          ? `Asistence: ${primaryAssist.template.lastName}, ${secondaryAssist.template.lastName}.`
          : `Asistence: ${primaryAssist.template.lastName}.`
        : 'Bez asistence.';

      const methodHeadline: Record<GoalMethod, string> = {
        DEFLECTION: `GÓL Z TEČE! ${shooter.template.fullName} tečoval dělovku od modré!`,
        ONE_TIMER: `GÓL Z PRVNÍ! ${shooter.template.fullName} propálil přesouvajícího se gólmana!`,
        BREAKAWAY: `GÓL Z ÚNIKU! ${shooter.template.fullName} vykoupal brankáře v samostatném brejku!`,
        POINT_BOMB: `BOMBA OD MODRÉ! ${shooter.template.fullName} trefil přesně k tyči!`,
        FACEOFF_PLAY: `GÓL HNED PO BULY! ${shooter.template.fullName} zakončil bleskový signál!`,
        WRIST: `GÓL! ${shooter.template.fullName} zavěsil švihem z mezikruží!`,
        REBOUND: `GÓL Z DORÁŽKY! ${shooter.template.fullName}!`,
        SHOOTOUT: `Rozhodující nájezd: ${shooter.template.fullName}!`,
      };

      return registerGoal(
        shooter,
        primaryAssist,
        secondaryAssist,
        method,
        badgeText,
        methodHeadline[method],
        `${isPP ? 'Využitá přesilovka! ' : ''}${assistLabel}`
      );
    }

    // Goalie made the initial save!
    ensureStatLine(defTeam.goalie, defSide).saves += 1;

    // 7. REBOUND & CREASE CONTROL CHAIN (TLU -> SMĚ -> Race -> DOR vs DRU + ZÁK)
    const freezeDefense = 0.55 * goalieEff.tlu + 0.45 * goalieEff.lap;
    const shotPowerForRebound =
      0.7 * (playKind === 'POINT_BOMB' || playKind === 'CROSS_PASS' ? shooterEff.nap : shooterEff.zap) +
      0.3 * (75 + screenPenalty);

    const freezeDuel = resolveLogisticDuel(
      freezeDefense,
      shotPowerForRebound,
      0.065,
      0.2,
      goalieEff.odl
    );

    if (freezeDuel.success) {
      // Goalie freezes the puck cleanly -> offensive zone faceoff next shift!
      nextFaceoffZone = attSide === 'HOME' ? 'HOME_OFF' : 'AWAY_OFF';
      if (shotAttack >= 86 && Math.random() < 0.25) {
        pushEvent({
          period,
          timeStr,
          teamSide: defSide,
          kind: 'SAVE',
          isClutch,
          headline: `Jistá lapačka! ${defTeam.goalie.template.lastName} ukryl střelu ${shooter.template.lastName}`,
          detail: `Nepovolil žádnou dorážku a přerušil tlak soupeře.`,
          duelBadge: `LAP ${Math.round(goalieEff.lap)} · TLU ${Math.round(goalieEff.tlu)}`,
        });
      }
    } else {
      // Puck rebounds! Check goalie SMĚ (safe corner redirection vs dangerous slot rebound)
      const cornerRedirect = resolveLogisticDuel(goalieEff.sme, 79, 0.065, 0.15, goalieEff.odl);
      if (!cornerRedirect.success) {
        // DANGEROUS REBOUND IN THE CREASE!
        const crasherIdx = pickBestForwardIdx((s) => s.dor * 0.45 + s.vyb * 0.35 + s.sil * 0.2);
        const crasher = fSlots[crasherIdx];
        const crasherEff = fEffs[crasherIdx];

        const raceAttack =
          0.45 * crasherEff.vyb + 0.35 * crasherEff.zry + 0.2 * crasherEff.sil + (isPP ? 4 : 0);
        const raceDefense =
          0.45 * creaseDefEff.poz + 0.35 * creaseDefEff.sil + 0.2 * creaseDefEff.vyp;

        const reboundRace = resolveLogisticDuel(
          raceAttack,
          raceDefense,
          0.075,
          -0.25,
          crasherEff.kon
        );

        if (reboundRace.success) {
          // Attacker gets to the loose puck first -> REBOUND SHOT!
          attStats.reboundChances += 1;
          attStats.shots += 1;
          ensureStatLine(crasher, attSide).shots += 1;
          ensureStatLine(defTeam.goalie, defSide).shotsAgainst += 1;

          const dorAttack = 0.75 * crasherEff.dor + 0.25 * crasherEff.kli;
          const druDefense =
            0.6 * goalieEff.dru + 0.25 * goalieEff.zak + 0.15 * goalieEff.bet;

          const reboundShot = resolveLogisticDuel(
            dorAttack,
            druDefense,
            0.08,
            -1.52,
            crasherEff.kon
          );

          if (reboundShot.success) {
            return registerGoal(
              crasher,
              shooter,
              primaryAssist,
              'REBOUND',
              `DOR ${Math.round(crasherEff.dor)} vs DRU ${Math.round(goalieEff.dru)}`,
              `GÓL Z DORÁŽKY! ${crasher.template.fullName} uklidil vyražený puk!`,
              `Vyhrál souboj před brankovištěm proti ${creaseDef.template.lastName} po střele ${shooter.template.lastName}.`
            );
          } else {
            ensureStatLine(defTeam.goalie, defSide).saves += 1;
            ensureStatLine(defTeam.goalie, defSide).reboundSaves += 1;
            nextFaceoffZone = attSide === 'HOME' ? 'HOME_OFF' : 'AWAY_OFF';
            pushEvent({
              period,
              timeStr,
              teamSide: defSide,
              kind: 'REBOUND_SAVE',
              isClutch,
              headline: `ZÁZRAČNÝ DRUHÝ ZÁKROK! ${defTeam.goalie.template.fullName} vychytal dorážku!`,
              detail: `V pádu vytáhl beton proti dorážejícímu ${crasher.template.lastName}!`,
              duelBadge: `DRU ${Math.round(goalieEff.dru)} vs DOR ${Math.round(crasherEff.dor)}`,
            });
          }
        }
      }
    }

    if (powerPlayShiftsLeft === 0) powerPlaySide = null;
    updateEnergiesAfterShift(home, hLine.lineNumber);
    updateEnergiesAfterShift(away, aLine.lineNumber);
    return false;
  };

  // Simulate 3 regulation periods (40 shifts per period = 120 possessions ~ realistic NHL pace)
  const SHIFTS_PER_PERIOD = 40;
  for (const period of [1, 2, 3] as const) {
    for (let s = 0; s < SHIFTS_PER_PERIOD; s++) {
      const baseSec = (s / SHIFTS_PER_PERIOD) * 1170 + 8 + Math.random() * 20;
      runShift(period, baseSec, false);
    }
    // Intermission energy recovery
    for (const l of home.lines) l.energy = Math.min(100, l.energy + 20);
    for (const l of away.lines) l.energy = Math.min(100, l.energy + 20);

    pushEvent({
      period,
      timeStr: '20:00',
      teamSide: homeStats.goals >= awayStats.goals ? 'HOME' : 'AWAY',
      kind: 'PERIOD_END',
      headline: `Konec ${period}. třetiny — stav ${homeStats.goals}:${awayStats.goals}`,
      detail: `Střely na bránu ${homeStats.shots}:${awayStats.shots} · Buly ${homeStats.faceoffsWon}:${awayStats.faceoffsWon}`,
    });
  }

  let wentToOvertime = false;
  let wentToShootout = false;

  // 3-on-3 Overtime (sudden death, up to 6 open-ice shifts)
  if (homeStats.goals === awayStats.goals) {
    wentToOvertime = true;
    powerPlaySide = null;
    powerPlayShiftsLeft = 0;
    for (let s = 0; s < 6; s++) {
      const otSec = 25 + s * 45 + Math.random() * 20;
      const scored = runShift(4, otSec, true);
      if (scored) break;
    }
  }

  // Shootout if still tied after 3v3 OT!
  if (homeStats.goals === awayStats.goals) {
    wentToShootout = true;
    const pickShootoutOrder = (team: MatchTeamSetup): MatchRosterSlot[] => {
      const allF = team.lines.flatMap((l) => [l.lw, l.c, l.rw]);
      const unique = new Map<string, MatchRosterSlot>();
      for (const f of allF) unique.set(f.template.id, f);
      return [...unique.values()].sort((a, b) => {
        const ea = getEffectiveSkaterSubAttributes(a.template, a.instance, { isClutchMoment: true });
        const eb = getEffectiveSkaterSubAttributes(b.template, b.instance, { isClutchMoment: true });
        return 0.5 * eb.kli + 0.3 * eb.zap + 0.2 * eb.clu - (0.5 * ea.kli + 0.3 * ea.zap + 0.2 * ea.clu);
      });
    };

    const hShooters = pickShootoutOrder(home);
    const aShooters = pickShootoutOrder(away);
    const hGEff = getGoalieEff(home.goalie, true);
    const aGEff = getGoalieEff(away.goalie, true);

    let hSoGoals = 0;
    let aSoGoals = 0;
    let round = 0;
    let decidingShooter: MatchRosterSlot = hShooters[0];

    while (round < 12) {
      const hs = hShooters[round % hShooters.length];
      const as = aShooters[round % aShooters.length];
      const hsEff = getSkaterEff(hs, 95, true);
      const asEff = getSkaterEff(as, 95, true);

      const hTry = resolveLogisticDuel(
        0.5 * hsEff.kli + 0.3 * hsEff.zap + 0.2 * hsEff.clu,
        0.5 * aGEff.uni + 0.25 * aGEff.hpk + 0.25 * aGEff.gclu,
        0.075,
        -0.65,
        hsEff.kon
      );
      if (hTry.success) {
        hSoGoals += 1;
        decidingShooter = hs;
      }

      const aTry = resolveLogisticDuel(
        0.5 * asEff.kli + 0.3 * asEff.zap + 0.2 * asEff.clu,
        0.5 * hGEff.uni + 0.25 * hGEff.hpk + 0.25 * hGEff.gclu,
        0.075,
        -0.65,
        asEff.kon
      );
      if (aTry.success) {
        aSoGoals += 1;
        if (aSoGoals > hSoGoals) decidingShooter = as;
      }

      round += 1;
      if (round >= 3 && hSoGoals !== aSoGoals) break;
    }

    if (hSoGoals === aSoGoals) {
      // Final tiebreaker flip weighted by clutch
      if (hGEff.uni + Math.random() * 10 >= aGEff.uni + Math.random() * 10) {
        hSoGoals += 1;
        decidingShooter = hShooters[0];
      } else {
        aSoGoals += 1;
        decidingShooter = aShooters[0];
      }
    }

    const soWinSide: 'HOME' | 'AWAY' = hSoGoals > aSoGoals ? 'HOME' : 'AWAY';
    const winStats = soWinSide === 'HOME' ? homeStats : awayStats;
    winStats.goals += 1;
    winStats.periodGoals[3] += 1;
    ensureStatLine(decidingShooter, soWinSide).goals += 1;

    pushEvent({
      period: 5,
      timeStr: 'SN',
      teamSide: soWinSide,
      kind: 'SHOOTOUT',
      goalMethod: 'SHOOTOUT',
      isClutch: true,
      headline: `ROZHODUJÍCÍ NÁJEZD! ${decidingShooter.template.fullName} rozhodl sérii (${hSoGoals}:${aSoGoals})!`,
      detail: `Chladnokrevný blafák v samostatných nájezdech přisoudil bod navíc pro ${
        soWinSide === 'HOME' ? home.shortCode : away.shortCode
      }.`,
      duelBadge: `Nájezdy ${hSoGoals}:${aSoGoals}`,
    });
  }

  const winner: 'HOME' | 'AWAY' = homeStats.goals > awayStats.goals ? 'HOME' : 'AWAY';

  // Compute Three Stars of the Game
  const allLines = Object.values(playerStats);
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
      p.blocks * 1.1 +
      p.hits * 0.8 +
      (p.faceoffsTaken >= 5 ? (p.faceoffsWon / p.faceoffsTaken) * 3.5 : 0) +
      winBonus
    );
  };

  const threeStars = [...allLines]
    .sort((a, b) => scoreStar(b) - scoreStar(a))
    .slice(0, 3);

  return {
    homeTeam: home,
    awayTeam: away,
    homeStats,
    awayStats,
    events,
    wentToOvertime,
    wentToShootout,
    winner,
    threeStars,
    playerStats,
  };
}
