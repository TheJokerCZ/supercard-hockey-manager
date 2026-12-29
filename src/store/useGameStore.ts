import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CaptaincySetup,
  CrestArchetype,
  DEFAULT_MATCH_TACTICS,
  LineFormation,
  MatchCategory,
  MatchHistoryEntry,
  MatchLengthMode,
  MatchOutcomeType,
  MatchTacticsState,
  OwnedCardInstance,
  PROFILE_SCHEMA_VERSION,
  PlayerCareerStats,
  PlayerTemplate,
  SavedMatchEvent,
  SavedMatchEventKind,
  SavedMatchPlayerStat,
  SavedMatchStar,
  SavedTeamBoxScore,
  SpecialTeamsSetup,
  TestCupProgress,
  UserClubProfile,
  createEmptyCareerStats,
  getXpRequiredForNextLevel,
} from '../types/game';
import { PLAYERS, getPlayerById } from '../data/players';
import {
  TEST_CUP_10_CONFIG,
  createEmptyTestCupProgress,
  evaluateEventOutcome,
} from '../data/events';
import { resolveCrestArchetype } from '../components/club/ClubCrest';
import { getEffectiveCardStats } from '../engine/cardMath';
import {
  PROFILE_STORAGE_KEY,
  RecoverySnapshot,
  appendLedgerEntry,
  clearRecoverySnapshots,
  loadRecoverySnapshots,
  normalizeLedger,
  saveRecoverySnapshot,
} from '../services/safetyGuard';
import type {
  MatchEventItem,
  MatchSimulationResult,
  PlayerMatchStatLine,
  TeamBoxScore,
} from '../engine/matchEngine';

function makeInstanceId(templateId: string): string {
  return `inst-${templateId}-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36).slice(-4)}`;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface NewClubInput {
  clubName: string;
  shortCode: string;
  primaryColor: string;
  secondaryColor: string;
  crest: CrestArchetype;
  jerseyPattern: number;
  goalHornId: string;
}

export interface MatchCompletionPayload {
  category: MatchCategory;
  eventId?: string;
  roundNumber?: number;
  opponentTargetOvr?: number;
  won: boolean;
  coinReward: number;
  result: MatchSimulationResult;
  opponentClubId: string;
  lengthMode: MatchLengthMode;
}

const KEY_EVENT_KINDS = new Set<string>([
  'GOAL',
  'PENALTY',
  'POST_HIT',
  'INJURY',
  'GOALIE_CHANGE',
  'GOALIE_PULL',
  'TIMEOUT',
  'SHOOTOUT',
  'PERIOD_END',
]);

function serializeBoxScore(b: TeamBoxScore): SavedTeamBoxScore {
  return {
    goals: b.goals,
    periodGoals: [...b.periodGoals] as [number, number, number, number],
    shots: b.shots,
    periodShots: [...b.periodShots] as [number, number, number, number],
    shotsWide: b.shotsWide,
    postsHit: b.postsHit,
    faceoffsWon: b.faceoffsWon,
    faceoffsTotal: b.faceoffsTotal,
    periodFaceoffsWon: [...b.periodFaceoffsWon] as [number, number, number, number],
    blockedShots: b.blockedShots,
    periodBlocks: [...b.periodBlocks] as [number, number, number, number],
    hits: b.hits,
    periodHits: [...b.periodHits] as [number, number, number, number],
    powerPlays: b.powerPlays,
    powerPlayGoals: b.powerPlayGoals,
    shortHandedGoals: b.shortHandedGoals,
    emptyNetGoals: b.emptyNetGoals,
    penaltyMinutes: b.penaltyMinutes,
    periodPIM: [...b.periodPIM] as [number, number, number, number],
  };
}

function serializeKeyEvents(events: MatchEventItem[]): SavedMatchEvent[] {
  return events
    .filter((ev) => KEY_EVENT_KINDS.has(ev.kind))
    .map((ev) => ({
      id: ev.id,
      period: ev.period,
      timeStr: ev.timeStr,
      cumTimeStr: ev.cumTimeStr,
      teamSide: ev.teamSide,
      kind: ev.kind as SavedMatchEventKind,
      strengthBadge: ev.strengthBadge,
      isPowerPlay: ev.isPowerPlay,
      isShortHanded: ev.isShortHanded,
      isEmptyNet: ev.isEmptyNet,
      isComboMoment: ev.isComboMoment,
      headline: ev.headline,
      detail: ev.detail,
      duelBadge: ev.duelBadge,
      homeScore: ev.homeScore,
      awayScore: ev.awayScore,
    }));
}

function serializeMatchEntry(
  payload: MatchCompletionPayload,
  effectiveCoinReward: number,
  extra: { pointsEarned?: number; outcomeType?: MatchOutcomeType }
): MatchHistoryEntry {
  const { result, opponentClubId, lengthMode, won, category, eventId, roundNumber, opponentTargetOvr } =
    payload;
  const threeStars: SavedMatchStar[] = result.threeStars.map((s) => ({
    playerId: s.playerId,
    fullName: s.fullName,
    teamSide: s.teamSide,
    position: s.position,
    slot: s.slot,
    goals: s.goals,
    assists: s.assists,
    shots: s.shots,
    hits: s.hits,
    blocks: s.blocks,
    saves: s.saves,
    shotsAgainst: s.shotsAgainst,
    plusMinus: s.plusMinus,
  }));

  const playerBoxScore: SavedMatchPlayerStat[] = Object.values(result.playerStats)
    .filter((p) => p.toiSec > 0 || p.goalieSec > 0 || p.shots > 0 || p.saves > 0)
    .map((p) => ({
      playerId: p.playerId,
      fullName: p.fullName,
      teamSide: p.teamSide,
      position: p.position,
      slot: p.slot,
      goals: p.goals,
      assists: p.assists,
      plusMinus: p.plusMinus,
      shots: p.shots,
      hits: p.hits,
      blocks: p.blocks,
      pim: p.pim,
      toiSec: Math.round(p.toiSec),
      saves: p.saves,
      shotsAgainst: p.shotsAgainst,
      goalsAgainst: p.goalsAgainst,
    }));

  return {
    id: `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    playedAt: Date.now(),
    opponentClubId,
    opponentName: result.awayTeam.name,
    opponentCode: result.awayTeam.shortCode,
    homeGoals: result.homeStats.goals,
    awayGoals: result.awayStats.goals,
    periodGoalsHome: [...result.homeStats.periodGoals] as [number, number, number, number],
    periodGoalsAway: [...result.awayStats.periodGoals] as [number, number, number, number],
    homeShots: result.homeStats.shots,
    awayShots: result.awayStats.shots,
    wentToOvertime: result.wentToOvertime,
    wentToShootout: result.wentToShootout,
    won,
    coinReward: effectiveCoinReward,
    lengthMode,
    threeStarNames: result.threeStars.map((s) => s.fullName),
    category,
    eventId,
    roundNumber,
    opponentTargetOvr,
    pointsEarned: extra.pointsEarned,
    outcomeType: extra.outcomeType,
    homeBoxScore: serializeBoxScore(result.homeStats),
    awayBoxScore: serializeBoxScore(result.awayStats),
    threeStars,
    keyEvents: serializeKeyEvents(result.events),
    playerBoxScore,
  };
}

function normalizeTestCupProgress(raw?: Partial<TestCupProgress>): TestCupProgress {
  const base = createEmptyTestCupProgress();
  if (!raw) return base;
  const completedRounds = Array.isArray(raw.completedRounds)
    ? Array.from(new Set(raw.completedRounds.filter((n) => Number.isInteger(n) && n >= 1 && n <= 10))).sort(
        (a, b) => a - b
      )
    : [];
  const regWins = Math.max(0, Number(raw.regWins) || 0);
  const otWins = Math.max(0, Number(raw.otWins) || 0);
  const otLosses = Math.max(0, Number(raw.otLosses) || 0);
  const regLosses = Math.max(0, Number(raw.regLosses) || 0);
  const gamesPlayed = regWins + otWins + otLosses + regLosses;
  return {
    eventId: 'test-cup-10',
    starterBonusClaimed: Boolean(raw.starterBonusClaimed),
    startedAt: typeof raw.startedAt === 'number' ? raw.startedAt : undefined,
    completedAt: typeof raw.completedAt === 'number' ? raw.completedAt : undefined,
    completedRounds,
    gamesPlayed,
    regWins,
    otWins,
    otLosses,
    regLosses,
    goalsFor: Math.max(0, Number(raw.goalsFor) || 0),
    goalsAgainst: Math.max(0, Number(raw.goalsAgainst) || 0),
    points: regWins * 3 + otWins * 2 + otLosses,
  };
}

function isAvailableForLineup(inst: OwnedCardInstance): boolean {
  if (!inst.condition || inst.condition.gamesRemaining <= 0) return true;
  return inst.condition.status === 'HEALTHY' || inst.condition.status === 'SHAKEN';
}

function normalizeInstance(inst: OwnedCardInstance): OwnedCardInstance {
  const isPro = Boolean(inst.isPro);
  const maxLevel = isPro ? 15 : 10;
  const level = Math.min(maxLevel, Math.max(1, Math.round(Number(inst.level) || 1)));
  const xp = Math.max(0, Math.round(Number(inst.xp) || 0));
  return {
    ...inst,
    isPro,
    level,
    xp,
    careerStats: {
      ...createEmptyCareerStats(),
      ...(inst.careerStats ?? {}),
    },
    condition: inst.condition
      ? {
          status: inst.condition.status,
          gamesRemaining: Math.max(0, inst.condition.gamesRemaining ?? 0),
          note: inst.condition.note,
        }
      : { status: 'HEALTHY', gamesRemaining: 0 },
  };
}

function arrangeForwardsIntoTrios(
  items: Array<{ inst: OwnedCardInstance; tpl: PlayerTemplate; ovr: number; vha: number }>
): Array<{ lw: string | null; c: string | null; rw: string | null }> {
  const remaining = [...items];

  const popBest = (scoreFn: (x: (typeof items)[number]) => number): string | null => {
    if (remaining.length === 0) return null;
    let bestIdx = 0;
    let bestScore = scoreFn(remaining[0]);
    for (let i = 1; i < remaining.length; i++) {
      const sc = scoreFn(remaining[i]);
      if (sc > bestScore) {
        bestScore = sc;
        bestIdx = i;
      }
    }
    return remaining.splice(bestIdx, 1)[0].inst.instanceId;
  };

  const centers: Array<string | null> = [];
  for (let l = 0; l < 4; l++) {
    centers.push(popBest((x) => x.ovr * 1.0 + x.vha * 0.45 + (x.tpl.slot === 'C' ? 8 : 0)));
  }

  const trios: Array<{ lw: string | null; c: string | null; rw: string | null }> = [];
  for (let l = 0; l < 4; l++) {
    const lw = popBest((x) => x.ovr + (x.tpl.slot === 'LW' ? 2.5 : x.tpl.slot === 'RW' ? 0.5 : 0));
    const rw = popBest((x) => x.ovr + (x.tpl.slot === 'RW' ? 2.5 : x.tpl.slot === 'LW' ? 0.5 : 0));
    trios.push({ lw, c: centers[l] ?? null, rw });
  }
  return trios;
}

function arrangeDefendersIntoPairs(
  items: Array<{ inst: OwnedCardInstance; tpl: PlayerTemplate; ovr: number }>
): Array<{ ld: string | null; rd: string | null }> {
  const remaining = [...items];
  const popBest = (preferSlot: 'LD' | 'RD'): string | null => {
    if (remaining.length === 0) return null;
    let bestIdx = 0;
    let bestScore = remaining[0].ovr + (remaining[0].tpl.slot === preferSlot ? 2 : 0);
    for (let i = 1; i < remaining.length; i++) {
      const sc = remaining[i].ovr + (remaining[i].tpl.slot === preferSlot ? 2 : 0);
      if (sc > bestScore) {
        bestScore = sc;
        bestIdx = i;
      }
    }
    return remaining.splice(bestIdx, 1)[0].inst.instanceId;
  };

  const pairs: Array<{ ld: string | null; rd: string | null }> = [];
  for (let p = 0; p < 3; p++) {
    pairs.push({ ld: popBest('LD'), rd: popBest('RD') });
  }
  return pairs;
}

export function buildAutoSpecialTeamsAndCaptaincy(
  collection: OwnedCardInstance[],
  lines: [LineFormation, LineFormation, LineFormation, LineFormation]
): { specialTeams: SpecialTeamsSetup; captaincy: CaptaincySetup } {
  const activeSkaterIds = new Set<string>();
  for (const l of lines) {
    if (l.lw) activeSkaterIds.add(l.lw);
    if (l.c) activeSkaterIds.add(l.c);
    if (l.rw) activeSkaterIds.add(l.rw);
    if (l.ld) activeSkaterIds.add(l.ld);
    if (l.rd) activeSkaterIds.add(l.rd);
  }

  const enriched = collection
    .map((inst) => {
      const tpl = getPlayerById(inst.templateId);
      if (!tpl || tpl.position === 'G') return null;
      const eff = getEffectiveCardStats(tpl, inst);
      if (!eff.skaterSubStats) return null;
      return {
        inst,
        tpl,
        eff,
        sub: eff.skaterSubStats,
        active: activeSkaterIds.has(inst.instanceId),
        healthy: isAvailableForLineup(inst),
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const rank = (
    pos: 'F' | 'D' | 'ANY',
    scoreFn: (x: (typeof enriched)[number]) => number
  ) => {
    const pool = enriched.filter((x) => pos === 'ANY' || x.tpl.position === pos);
    const preferred = pool.filter((x) => x.active && x.healthy);
    const secondary = pool.filter((x) => !(x.active && x.healthy));
    return [
      ...preferred.sort((a, b) => scoreFn(b) - scoreFn(a)),
      ...secondary.sort((a, b) => scoreFn(b) - scoreFn(a)),
    ];
  };

  const ppF = rank(
    'F',
    (x) => x.sub.zap * 0.3 + x.sub.nap * 0.25 + x.sub.pas * 0.25 + x.sub.tec * 0.2
  );
  const ppD = rank('D', (x) => x.sub.nap * 0.45 + x.sub.pas * 0.3 + x.sub.roz * 0.25);

  const pkF = rank('F', (x) => x.sub.vha * 0.35 + x.sub.poz * 0.35 + x.sub.vyp * 0.3);
  const pkD = rank('D', (x) => x.sub.blk * 0.4 + x.sub.poz * 0.35 + x.sub.sil * 0.25);

  const otF = rank(
    'F',
    (x) => x.sub.ryc * 0.32 + x.sub.unik * 0.28 + x.sub.kli * 0.22 + x.sub.zap * 0.18
  );
  const otD = rank('D', (x) => x.sub.ryc * 0.35 + x.sub.agi * 0.3 + x.sub.roz * 0.35);

  const soPool = rank(
    'ANY',
    (x) => x.sub.unik * 0.46 + x.sub.kli * 0.26 + x.sub.zap * 0.16 + x.sub.clu * 0.12
  );
  const capPool = rank('ANY', (x) => x.eff.ovr + x.sub.clu * 0.4 + (x.sub.dis * 0.15));

  const idAt = (arr: typeof enriched, idx: number): string | null =>
    arr[idx]?.inst.instanceId ?? arr[idx % Math.max(1, arr.length)]?.inst.instanceId ?? null;

  const specialTeams: SpecialTeamsSetup = {
    pp1: {
      f1: idAt(ppF, 0),
      f2: idAt(ppF, 1),
      f3: idAt(ppF, 2),
      f4: idAt(ppF, 3),
      d1: idAt(ppD, 0),
    },
    pp2: {
      f1: idAt(ppF, 4),
      f2: idAt(ppF, 5),
      f3: idAt(ppF, 6),
      f4: idAt(ppF, 7),
      d1: idAt(ppD, 1),
    },
    pk1: {
      f1: idAt(pkF, 0),
      f2: idAt(pkF, 1),
      d1: idAt(pkD, 0),
      d2: idAt(pkD, 1),
    },
    pk2: {
      f1: idAt(pkF, 2),
      f2: idAt(pkF, 3),
      d1: idAt(pkD, 2),
      d2: idAt(pkD, 3),
    },
    ot1: {
      f1: idAt(otF, 0),
      f2: idAt(otF, 1),
      d1: idAt(otD, 0),
    },
    ot2: {
      f1: idAt(otF, 2),
      f2: idAt(otF, 3),
      d1: idAt(otD, 1),
    },
    shootoutOrder: [
      idAt(soPool, 0),
      idAt(soPool, 1),
      idAt(soPool, 2),
      idAt(soPool, 3),
      idAt(soPool, 4),
    ],
  };

  const captaincy: CaptaincySetup = {
    captainId: idAt(capPool, 0),
    alternate1Id: idAt(capPool, 1),
    alternate2Id: idAt(capPool, 2),
  };

  return { specialTeams, captaincy };
}

export function createEmptySpecialTeamsAndCaptaincy(): {
  specialTeams: SpecialTeamsSetup;
  captaincy: CaptaincySetup;
} {
  return {
    specialTeams: {
      pp1: { f1: null, f2: null, f3: null, f4: null, d1: null },
      pp2: { f1: null, f2: null, f3: null, f4: null, d1: null },
      pk1: { f1: null, f2: null, d1: null, d2: null },
      pk2: { f1: null, f2: null, d1: null, d2: null },
      ot1: { f1: null, f2: null, d1: null },
      ot2: { f1: null, f2: null, d1: null },
      shootoutOrder: [null, null, null, null, null],
    },
    captaincy: {
      captainId: null,
      alternate1Id: null,
      alternate2Id: null,
    },
  };
}

function createStarterProfile(input: NewClubInput, ownerUid?: string): UserClubProfile {
  const now = Date.now();
  const starterPool = PLAYERS.filter((p) => p.baseOvr >= 75 && p.baseOvr <= 77);

  const centersPool = shuffle(starterPool.filter((p) => p.position === 'F' && p.slot === 'C')).slice(0, 4);
  const centerIds = new Set(centersPool.map((p) => p.id));
  const wingsPool = shuffle(starterPool.filter((p) => p.position === 'F' && !centerIds.has(p.id))).slice(0, 8);

  const forwards = [...centersPool, ...wingsPool].sort((a, b) => b.baseOvr - a.baseOvr);
  const defenders = shuffle(starterPool.filter((p) => p.position === 'D'))
    .slice(0, 6)
    .sort((a, b) => b.baseOvr - a.baseOvr);
  const goalies = shuffle(starterPool.filter((p) => p.position === 'G'))
    .slice(0, 2)
    .sort((a, b) => b.baseOvr - a.baseOvr);

  const makeInst = (tpl: PlayerTemplate): OwnedCardInstance => ({
    instanceId: makeInstanceId(tpl.id),
    templateId: tpl.id,
    level: 1,
    xp: 0,
    isPro: false,
    acquiredAt: now,
    careerStats: createEmptyCareerStats(),
    condition: { status: 'HEALTHY', gamesRemaining: 0 },
  });

  const fItems = forwards.map((tpl) => {
    const inst = makeInst(tpl);
    const eff = getEffectiveCardStats(tpl, inst);
    return { inst, tpl, ovr: eff.ovr, vha: eff.skaterSubStats?.vha ?? 65 };
  });
  const dItems = defenders.map((tpl) => {
    const inst = makeInst(tpl);
    return { inst, tpl, ovr: getEffectiveCardStats(tpl, inst).ovr };
  });
  const gInsts = goalies.map(makeInst);

  const trios = arrangeForwardsIntoTrios(fItems);
  const pairs = arrangeDefendersIntoPairs(dItems);

  const lines: [LineFormation, LineFormation, LineFormation, LineFormation] = [
    { lineNumber: 1, ...trios[0], ...pairs[0] },
    { lineNumber: 2, ...trios[1], ...pairs[1] },
    { lineNumber: 3, ...trios[2], ...pairs[2] },
    { lineNumber: 4, ...trios[3] },
  ];

  const collection = [...fItems.map((x) => x.inst), ...dItems.map((x) => x.inst), ...gInsts];
  const { specialTeams, captaincy } = buildAutoSpecialTeamsAndCaptaincy(collection, lines);

  return {
    schemaVersion: PROFILE_SCHEMA_VERSION,
    updatedAt: now,
    ...(ownerUid ? { ownerUid } : {}),
    clubName: input.clubName.trim() || 'HC Polární Vlci',
    shortCode:
      input.shortCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'PVL',
    primaryColor: input.primaryColor,
    secondaryColor: input.secondaryColor,
    crest: input.crest,
    jerseyPattern: input.jerseyPattern,
    goalHornId: input.goalHornId,
    coins: 600,
    wins: 0,
    losses: 0,
    packsOpened: 0,
    collection,
    lines,
    starterGoalieId: gInsts[0]?.instanceId ?? null,
    backupGoalieId: gInsts[1]?.instanceId ?? null,
    specialTeams,
    captaincy,
    tactics: { ...DEFAULT_MATCH_TACTICS },
    matchHistory: [],
    eventHistory: [],
    exhibitionHistory: [],
    testCup10: createEmptyTestCupProgress(),
    economyLedger: appendLedgerEntry([], {
      at: now,
      kind: 'CLUB_CREATED',
      deltaCoins: 600,
      balanceAfter: 600,
      cardsDelta: collection.length,
      totalCardsAfter: collection.length,
      label: 'Založení klubu a startovní balíček',
    }),
  };
}

export function normalizeProfile(raw: unknown): UserClubProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const parsed = raw as Partial<UserClubProfile>;
  if (!Array.isArray(parsed.collection) || !Array.isArray(parsed.lines) || parsed.lines.length !== 4) {
    return null;
  }

  const collection = parsed.collection.slice(0, 1000).map(normalizeInstance);
  const lines = parsed.lines as [LineFormation, LineFormation, LineFormation, LineFormation];
  const auto = buildAutoSpecialTeamsAndCaptaincy(collection, lines);

  const legacyHistory = Array.isArray(parsed.matchHistory) ? parsed.matchHistory : [];
  const exhibitionHistory = Array.isArray(parsed.exhibitionHistory)
    ? parsed.exhibitionHistory.slice(0, 20)
    : legacyHistory.slice(0, 20).map((m) => ({ ...m, category: m.category ?? 'EXHIBITION' }));
  const eventHistory = Array.isArray(parsed.eventHistory) ? parsed.eventHistory.slice(0, 10) : [];

  const updatedAt =
    typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt) && parsed.updatedAt >= 0
      ? Math.round(parsed.updatedAt)
      : Date.now();

  const ownerUid = typeof parsed.ownerUid === 'string' && parsed.ownerUid.trim() ? parsed.ownerUid.trim() : undefined;

  return {
    schemaVersion: PROFILE_SCHEMA_VERSION,
    updatedAt,
    ...(ownerUid ? { ownerUid } : {}),
    clubName: typeof parsed.clubName === 'string' && parsed.clubName.trim() ? parsed.clubName.trim().slice(0, 40) : 'HC Klub',
    shortCode:
      typeof parsed.shortCode === 'string' && parsed.shortCode.trim()
        ? parsed.shortCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'PIL'
        : 'PIL',
    primaryColor: typeof parsed.primaryColor === 'string' && parsed.primaryColor ? parsed.primaryColor : '#1D4ED8',
    secondaryColor: typeof parsed.secondaryColor === 'string' && parsed.secondaryColor ? parsed.secondaryColor : '#E2E8F0',
    goalHornId: typeof parsed.goalHornId === 'string' && parsed.goalHornId ? parsed.goalHornId : 'pil-kodiaks',
    coins: Math.min(100_000_000, Math.max(0, Math.round(Number(parsed.coins) || 0))),
    wins: Math.min(1_000_000, Math.max(0, Math.round(Number(parsed.wins) || 0))),
    losses: Math.min(1_000_000, Math.max(0, Math.round(Number(parsed.losses) || 0))),
    packsOpened: Math.max(0, Math.round(Number(parsed.packsOpened) || 0)),
    crest: resolveCrestArchetype(parsed.crest),
    jerseyPattern: Math.min(32, Math.max(1, Number(parsed.jerseyPattern) || 1)),
    collection,
    lines,
    starterGoalieId: parsed.starterGoalieId ?? null,
    backupGoalieId: parsed.backupGoalieId ?? null,
    specialTeams: parsed.specialTeams ?? auto.specialTeams,
    captaincy: parsed.captaincy ?? auto.captaincy,
    tactics: { ...DEFAULT_MATCH_TACTICS, ...(parsed.tactics ?? {}) },
    matchHistory: legacyHistory.slice(0, 20),
    eventHistory,
    exhibitionHistory,
    testCup10: normalizeTestCupProgress(parsed.testCup10),
    economyLedger: normalizeLedger(parsed.economyLedger),
  };
}

function loadProfile(): UserClubProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return null;
    return normalizeProfile(JSON.parse(raw));
  } catch {
    return null;
  }
}

export type SlotTarget =
  | { kind: 'LINE'; lineNumber: 1 | 2 | 3 | 4; slot: 'lw' | 'c' | 'rw' | 'ld' | 'rd' }
  | { kind: 'GOALIE'; role: 'starter' | 'backup' };

export function useGameStore() {
  const [profile, setProfile] = useState<UserClubProfile | null>(() => loadProfile());
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [snapshots, setSnapshots] = useState<RecoverySnapshot[]>(() => loadRecoverySnapshots());
  const profileRef = useRef<UserClubProfile | null>(profile);
  const lastAutoCheckpointRef = useRef(0);
  profileRef.current = profile;

  const captureSnapshot = useCallback((target: UserClubProfile | null, reason: string) => {
    if (!target) return;
    setSnapshots(saveRecoverySnapshot(target, reason));
  }, []);

  const maybeAutoCheckpoint = useCallback(() => {
    const now = Date.now();
    if (profileRef.current && now - lastAutoCheckpointRef.current > 5 * 60 * 1000) {
      lastAutoCheckpointRef.current = now;
      captureSnapshot(profileRef.current, 'Automatický bod obnovy');
    }
  }, [captureSnapshot]);

  useEffect(() => {
    try {
      if (profile) {
        localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
      } else {
        localStorage.removeItem(PROFILE_STORAGE_KEY);
      }
      setStorageWarning(null);
    } catch {
      setStorageWarning(
        'Místní úložiště prohlížeče je plné nebo blokované — propoj účet v cloudu nebo stáhni zálohu (JSON).'
      );
    }
  }, [profile]);

  const createClub = useCallback((input: NewClubInput, ownerUid?: string) => {
    setProfile(createStarterProfile(input, ownerUid));
  }, []);

  const updateClubIdentity = useCallback(
    (patch: Partial<NewClubInput>) => {
      maybeAutoCheckpoint();
      setProfile((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        schemaVersion: PROFILE_SCHEMA_VERSION,
        updatedAt: Date.now(),
        ...(patch.clubName !== undefined ? { clubName: patch.clubName } : {}),
        ...(patch.shortCode !== undefined
          ? {
              shortCode:
                patch.shortCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) ||
                prev.shortCode,
            }
          : {}),
        ...(patch.primaryColor !== undefined ? { primaryColor: patch.primaryColor } : {}),
        ...(patch.secondaryColor !== undefined ? { secondaryColor: patch.secondaryColor } : {}),
        ...(patch.crest !== undefined ? { crest: patch.crest } : {}),
        ...(patch.jerseyPattern !== undefined ? { jerseyPattern: patch.jerseyPattern } : {}),
        ...(patch.goalHornId !== undefined ? { goalHornId: patch.goalHornId } : {}),
      };
    });
  }, [maybeAutoCheckpoint]);

  const assignCardToSlot = useCallback(
    (target: SlotTarget, instanceId: string) => {
      maybeAutoCheckpoint();
      setProfile((prev) => {
      if (!prev) return prev;

      const nextLines = prev.lines.map((line) => ({
        ...line,
        lw: line.lw === instanceId ? null : line.lw,
        c: line.c === instanceId ? null : line.c,
        rw: line.rw === instanceId ? null : line.rw,
        ld: line.ld === instanceId ? null : line.ld,
        rd: line.rd === instanceId ? null : line.rd,
      })) as [LineFormation, LineFormation, LineFormation, LineFormation];

      let nextStarter = prev.starterGoalieId === instanceId ? null : prev.starterGoalieId;
      let nextBackup = prev.backupGoalieId === instanceId ? null : prev.backupGoalieId;

      if (target.kind === 'GOALIE') {
        if (target.role === 'starter') nextStarter = instanceId;
        else nextBackup = instanceId;
      } else {
        const idx = target.lineNumber - 1;
        nextLines[idx] = {
          ...nextLines[idx],
          [target.slot]: instanceId,
        };
      }

      return {
        ...prev,
        schemaVersion: PROFILE_SCHEMA_VERSION,
        updatedAt: Date.now(),
        lines: nextLines,
        starterGoalieId: nextStarter,
        backupGoalieId: nextBackup,
      };
    });
  }, [maybeAutoCheckpoint]);

  const updateSpecialTeams = useCallback((specialTeams: SpecialTeamsSetup) => {
    setProfile((prev) => {
      if (!prev) return prev;
      return { ...prev, schemaVersion: PROFILE_SCHEMA_VERSION, updatedAt: Date.now(), specialTeams };
    });
  }, []);

  const updateCaptaincy = useCallback((captaincy: CaptaincySetup) => {
    setProfile((prev) => {
      if (!prev) return prev;
      return { ...prev, schemaVersion: PROFILE_SCHEMA_VERSION, updatedAt: Date.now(), captaincy };
    });
  }, []);

  const updateTactics = useCallback((patch: Partial<MatchTacticsState>) => {
    setProfile((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        schemaVersion: PROFILE_SCHEMA_VERSION,
        updatedAt: Date.now(),
        tactics: {
          ...DEFAULT_MATCH_TACTICS,
          ...(prev.tactics ?? {}),
          ...patch,
        },
      };
    });
  }, []);

  const clearSlot = useCallback((target: SlotTarget) => {
    setProfile((prev) => {
      if (!prev) return prev;
      if (target.kind === 'GOALIE') {
        return {
          ...prev,
          schemaVersion: PROFILE_SCHEMA_VERSION,
          updatedAt: Date.now(),
          starterGoalieId: target.role === 'starter' ? null : prev.starterGoalieId,
          backupGoalieId: target.role === 'backup' ? null : prev.backupGoalieId,
        };
      }
      const nextLines = prev.lines.map((line, idx) =>
        idx === target.lineNumber - 1 ? { ...line, [target.slot]: null } : line
      ) as [LineFormation, LineFormation, LineFormation, LineFormation];
      return { ...prev, schemaVersion: PROFILE_SCHEMA_VERSION, updatedAt: Date.now(), lines: nextLines };
    });
  }, []);

  const clearLineup = useCallback(() => {
    setProfile((prev) => {
      if (!prev) return prev;
      const lines: [LineFormation, LineFormation, LineFormation, LineFormation] = [
        { lineNumber: 1, lw: null, c: null, rw: null, ld: null, rd: null },
        { lineNumber: 2, lw: null, c: null, rw: null, ld: null, rd: null },
        { lineNumber: 3, lw: null, c: null, rw: null, ld: null, rd: null },
        { lineNumber: 4, lw: null, c: null, rw: null },
      ];
      const { specialTeams, captaincy } = createEmptySpecialTeamsAndCaptaincy();
      return {
        ...prev,
        schemaVersion: PROFILE_SCHEMA_VERSION,
        updatedAt: Date.now(),
        lines,
        starterGoalieId: null,
        backupGoalieId: null,
        specialTeams,
        captaincy,
      };
    });
  }, []);

  const autoOptimizeLineup = useCallback(() => {
    maybeAutoCheckpoint();
    setProfile((prev) => {
      if (!prev) return prev;
      const scored = prev.collection
        .map((inst) => {
          const tpl = getPlayerById(inst.templateId);
          if (!tpl) return null;
          const eff = getEffectiveCardStats(tpl, inst);
          return {
            inst,
            tpl,
            ovr: eff.ovr,
            vha: eff.skaterSubStats?.vha ?? 60,
            healthy: isAvailableForLineup(inst),
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .sort((a, b) => {
          if (a.healthy !== b.healthy) return a.healthy ? -1 : 1;
          return b.ovr - a.ovr;
        });

      const usedTemplates = new Set<string>();
      const pickBestItems = (pos: 'F' | 'D' | 'G', count: number) => {
        const picked: typeof scored = [];
        for (const item of scored) {
          if (picked.length >= count) break;
          if (item.tpl.position === pos && !usedTemplates.has(item.tpl.id)) {
            usedTemplates.add(item.tpl.id);
            picked.push(item);
          }
        }
        if (picked.length < count) {
          for (const item of scored) {
            if (picked.length >= count) break;
            if (
              item.tpl.position === pos &&
              !picked.some((p) => p.inst.instanceId === item.inst.instanceId)
            ) {
              picked.push(item);
            }
          }
        }
        return picked;
      };

      const fs = pickBestItems('F', 12);
      const ds = pickBestItems('D', 6);
      const gs = pickBestItems('G', 2);

      const trios = arrangeForwardsIntoTrios(fs);
      const pairs = arrangeDefendersIntoPairs(ds);

      const lines: [LineFormation, LineFormation, LineFormation, LineFormation] = [
        { lineNumber: 1, ...trios[0], ...pairs[0] },
        { lineNumber: 2, ...trios[1], ...pairs[1] },
        { lineNumber: 3, ...trios[2], ...pairs[2] },
        { lineNumber: 4, ...trios[3] },
      ];

      const { specialTeams, captaincy } = buildAutoSpecialTeamsAndCaptaincy(
        prev.collection,
        lines
      );

      return {
        ...prev,
        schemaVersion: PROFILE_SCHEMA_VERSION,
        updatedAt: Date.now(),
        lines,
        starterGoalieId: gs[0]?.inst.instanceId ?? null,
        backupGoalieId: gs[1]?.inst.instanceId ?? null,
        specialTeams,
        captaincy,
      };
    });
  }, [maybeAutoCheckpoint]);

  const openPack = useCallback(
    (templateIds: string[], cost: number, packName?: string): OwnedCardInstance[] => {
      const current = profileRef.current;
      if (current && current.coins >= cost) {
        captureSnapshot(current, `Před balíčkem (${packName ?? 'Obchod'})`);
      }

      const now = Date.now();
      const newInstances: OwnedCardInstance[] = templateIds.map((tid) => ({
        instanceId: makeInstanceId(tid),
        templateId: tid,
        level: 1,
        xp: 0,
        isPro: false,
        acquiredAt: now,
        careerStats: createEmptyCareerStats(),
        condition: { status: 'HEALTHY', gamesRemaining: 0 },
      }));

      setProfile((prev) => {
        if (!prev || prev.coins < cost) return prev;
        const nextCoins = prev.coins - cost;
        const nextCollection = [...newInstances, ...prev.collection];
        return {
          ...prev,
          schemaVersion: PROFILE_SCHEMA_VERSION,
          updatedAt: Date.now(),
          coins: nextCoins,
          packsOpened: prev.packsOpened + 1,
          collection: nextCollection,
          economyLedger: appendLedgerEntry(prev.economyLedger, {
            kind: 'PACK_OPENED',
            deltaCoins: -cost,
            balanceAfter: nextCoins,
            cardsDelta: newInstances.length,
            totalCardsAfter: nextCollection.length,
            label: `Balíček: ${packName ?? 'Karty'} (+${newInstances.length} karet)`,
          }),
        };
      });

      return newInstances;
    },
    [captureSnapshot]
  );

  const addCoins = useCallback((amount: number) => {
    setProfile((prev) => {
      if (!prev) return prev;
      const nextCoins = Math.max(0, prev.coins + amount);
      return {
        ...prev,
        schemaVersion: PROFILE_SCHEMA_VERSION,
        updatedAt: Date.now(),
        coins: nextCoins,
        economyLedger: appendLedgerEntry(prev.economyLedger, {
          kind: 'DEV_GRANT',
          deltaCoins: nextCoins - prev.coins,
          balanceAfter: nextCoins,
          cardsDelta: 0,
          totalCardsAfter: prev.collection.length,
          label: 'Testovací připsání mincí (Dev)',
        }),
      };
    });
  }, []);

  const claimTestCupStarterBonus = useCallback(() => {
    setProfile((prev) => {
      if (!prev) return prev;
      const cup = normalizeTestCupProgress(prev.testCup10);
      if (cup.starterBonusClaimed) return prev;
      const bonus = TEST_CUP_10_CONFIG.starterBonusCoins;
      const nextCoins = prev.coins + bonus;
      return {
        ...prev,
        schemaVersion: PROFILE_SCHEMA_VERSION,
        updatedAt: Date.now(),
        coins: nextCoins,
        testCup10: {
          ...cup,
          starterBonusClaimed: true,
          startedAt: cup.startedAt ?? Date.now(),
        },
        economyLedger: appendLedgerEntry(prev.economyLedger, {
          kind: 'STARTER_BONUS',
          deltaCoins: bonus,
          balanceAfter: nextCoins,
          cardsDelta: 0,
          totalCardsAfter: prev.collection.length,
          label: 'Startovní bonus TEST CUP 10',
        }),
      };
    });
  }, []);

  const recordMatchResult = useCallback(
    (payload: MatchCompletionPayload) => {
      if (profileRef.current) {
        captureSnapshot(profileRef.current, 'Před uložením výsledku zápasu');
      }
      setProfile((prev) => {
      if (!prev) return prev;
      const { won, result, category, eventId, roundNumber } = payload;

      const isTestCupEvent =
        category === 'EVENT' &&
        eventId === TEST_CUP_10_CONFIG.id &&
        typeof roundNumber === 'number' &&
        roundNumber >= 1 &&
        roundNumber <= 10;

      const currentCup = normalizeTestCupProgress(prev.testCup10);

      // Guard against counting the same TEST CUP 10 round twice
      if (isTestCupEvent && currentCup.completedRounds.includes(roundNumber)) {
        return prev;
      }

      const eventOutcome = isTestCupEvent
        ? evaluateEventOutcome(won, result.wentToOvertime, result.wentToShootout)
        : null;
      const effectiveCoinReward = isTestCupEvent && eventOutcome ? eventOutcome.coinReward : 0;
      const starterBonusGrant =
        isTestCupEvent && !currentCup.starterBonusClaimed
          ? TEST_CUP_10_CONFIG.starterBonusCoins
          : 0;

      const homeStatsList = Object.values(result.playerStats).filter(
        (p) => p.teamSide === 'HOME'
      );
      const byInstanceId = new Map<string, PlayerMatchStatLine>();
      const byTemplateId = new Map<string, PlayerMatchStatLine>();
      for (const line of homeStatsList) {
        if (line.instanceId) byInstanceId.set(line.instanceId, line);
        byTemplateId.set(line.playerId, line);
      }

      const starSet = new Set(
        result.threeStars
          .filter((s) => s.teamSide === 'HOME')
          .map((s) => s.instanceId ?? s.playerId)
      );

      const decisionGoalieId =
        result.homeTeam.goalie.instanceId ?? result.homeTeam.goalie.template.id;

      const nextCollection = prev.collection.map((rawInst) => {
        const inst = normalizeInstance(rawInst);
        const line =
          byInstanceId.get(inst.instanceId) ??
          (rawInst.instanceId && byInstanceId.size === 0
            ? byTemplateId.get(inst.templateId)
            : undefined);

        const played =
          Boolean(line) &&
          ((line!.toiSec ?? 0) > 0 || (line!.goalieSec ?? 0) > 0 || line!.shots > 0 || line!.saves > 0);

        if (!line || !played) {
          // Cards sitting out recover 1 game toward HEALTHY
          if (inst.condition && inst.condition.gamesRemaining > 0) {
            const left = inst.condition.gamesRemaining - 1;
            return {
              ...inst,
              condition:
                left <= 0
                  ? { status: 'HEALTHY' as const, gamesRemaining: 0 }
                  : { ...inst.condition, gamesRemaining: left },
            };
          }
          return inst;
        }

        const c: PlayerCareerStats = { ...(inst.careerStats ?? createEmptyCareerStats()) };
        c.gamesPlayed += 1;
        c.goals += line.goals;
        c.assists += line.assists;
        c.plusMinus += line.plusMinus ?? 0;
        c.shots += line.shots;
        c.shotsWide += line.shotsWide ?? 0;
        c.postsHit += line.postsHit ?? 0;
        c.ppGoals += line.ppGoals ?? 0;
        c.shGoals += line.shGoals ?? 0;
        c.gwGoals += line.gwGoals ?? 0;
        c.hits += line.hits;
        c.blocks += line.blocks;
        c.pim += line.pim ?? 0;
        c.faceoffsWon += line.faceoffsWon;
        c.faceoffsTaken += line.faceoffsTaken;
        c.toiSec += line.toiSec ?? 0;
        c.shifts += line.shifts ?? 0;
        c.duelsWon += line.duelsWon ?? 0;
        c.duelsPlayed += line.duelsPlayed ?? 0;

        const gotStar = starSet.has(inst.instanceId) || starSet.has(inst.templateId);
        if (gotStar) c.starsCount += 1;

        let gotShutout = false;
        if (line.position === 'G' && (line.goalieSec ?? 0) > 0) {
          const gSec = line.goalieSec ?? 0;
          const ga = line.goalsAgainst ?? Math.max(0, line.shotsAgainst - line.saves);
          c.goalieSec += gSec;
          c.saves += line.saves;
          c.shotsAgainst += line.shotsAgainst;
          c.goalsAgainst += ga;
          c.reboundSaves += line.reboundSaves;
          c.shootoutSaves += line.shootoutSaves ?? 0;
          c.shootoutShotsAgainst += line.shootoutShotsAgainst ?? 0;

          if (inst.instanceId === decisionGoalieId || line.playerId === result.homeTeam.goalie.template.id) {
            if (won) c.wins += 1;
            else c.losses += 1;
          }
          if (ga === 0 && result.awayStats.goals === 0 && gSec >= 2700) {
            c.shutouts += 1;
            gotShutout = true;
          }
        }

        // XP & Level-up Progression!
        const xpGain =
          18 +
          line.goals * 16 +
          line.assists * 10 +
          line.hits * 2 +
          line.blocks * 2 +
          (line.duelsWon ?? 0) * 7 +
          (gotStar ? 20 : 0) +
          (line.position === 'G' ? Math.round(line.saves * 1.4) + (gotShutout ? 25 : 0) : 0) +
          (won ? 12 : 5);

        const maxLevel = inst.isPro ? 15 : 10;
        let nextXp = inst.xp + xpGain;
        let nextLevel = inst.level;
        while (nextLevel < maxLevel && nextXp >= getXpRequiredForNextLevel(nextLevel)) {
          nextXp -= getXpRequiredForNextLevel(nextLevel);
          nextLevel += 1;
        }
        if (nextLevel >= maxLevel) {
          nextXp = Math.min(nextXp, getXpRequiredForNextLevel(maxLevel));
        }

        // Condition / Injury / Suspension update
        let nextCondition = inst.condition ?? { status: 'HEALTHY' as const, gamesRemaining: 0 };
        if (line.injuryOccurred) {
          nextCondition = {
            status: line.injuryOccurred.status,
            gamesRemaining: line.injuryOccurred.games,
            note: line.injuryOccurred.note,
          };
        } else if (nextCondition.status === 'SHAKEN') {
          nextCondition = { status: 'HEALTHY', gamesRemaining: 0 };
        }

        return {
          ...inst,
          level: nextLevel,
          xp: nextXp,
          careerStats: c,
          condition: nextCondition,
        };
      });

      const historyEntry = serializeMatchEntry(payload, effectiveCoinReward, {
        pointsEarned: eventOutcome?.pointsEarned,
        outcomeType: eventOutcome?.outcomeType,
      });

      let nextEventHistory = prev.eventHistory ?? [];
      let nextExhibitionHistory = prev.exhibitionHistory ?? [];
      let nextTestCup = currentCup;

      if (isTestCupEvent && eventOutcome) {
        nextEventHistory = [historyEntry, ...nextEventHistory].slice(0, 10);
        const completedRounds = [...currentCup.completedRounds, roundNumber].sort((a, b) => a - b);
        const regWins = currentCup.regWins + (eventOutcome.outcomeType === 'REG_WIN' ? 1 : 0);
        const otWins = currentCup.otWins + (eventOutcome.outcomeType === 'OT_WIN' ? 1 : 0);
        const otLosses = currentCup.otLosses + (eventOutcome.outcomeType === 'OT_LOSS' ? 1 : 0);
        const regLosses = currentCup.regLosses + (eventOutcome.outcomeType === 'REG_LOSS' ? 1 : 0);
        const gamesPlayed = regWins + otWins + otLosses + regLosses;
        nextTestCup = {
          eventId: 'test-cup-10',
          starterBonusClaimed: true,
          startedAt: currentCup.startedAt ?? Date.now(),
          completedAt: gamesPlayed >= 10 ? Date.now() : currentCup.completedAt,
          completedRounds,
          gamesPlayed,
          regWins,
          otWins,
          otLosses,
          regLosses,
          goalsFor: currentCup.goalsFor + result.homeStats.goals,
          goalsAgainst: currentCup.goalsAgainst + result.awayStats.goals,
          points: regWins * 3 + otWins * 2 + otLosses,
        };
      } else {
        nextExhibitionHistory = [historyEntry, ...nextExhibitionHistory].slice(0, 20);
      }

      const totalCoinGain = effectiveCoinReward + starterBonusGrant;
      const nextCoins = Math.max(0, prev.coins + totalCoinGain);
      const matchLabel = `${
        isTestCupEvent ? `TEST CUP K${roundNumber}` : 'Exhibice'
      } vs. ${result.awayTeam.shortCode} (${result.homeStats.goals}:${result.awayStats.goals})${
        starterBonusGrant > 0 ? ' + startovní bonus' : ''
      }`;

      return {
        ...prev,
        schemaVersion: PROFILE_SCHEMA_VERSION,
        updatedAt: Date.now(),
        wins: prev.wins + (won ? 1 : 0),
        losses: prev.losses + (won ? 0 : 1),
        coins: nextCoins,
        collection: nextCollection,
        matchHistory: [historyEntry, ...(prev.matchHistory ?? [])].slice(0, 20),
        eventHistory: nextEventHistory,
        exhibitionHistory: nextExhibitionHistory,
        testCup10: nextTestCup,
        economyLedger: appendLedgerEntry(prev.economyLedger, {
          kind: 'MATCH_REWARD',
          deltaCoins: totalCoinGain,
          balanceAfter: nextCoins,
          cardsDelta: 0,
          totalCardsAfter: nextCollection.length,
          label: matchLabel,
        }),
      };
    });
  }, [captureSnapshot]);

  const replaceProfile = useCallback((next: UserClubProfile | null) => {
    if (next === null) {
      setProfile(null);
      return;
    }
    const normalized = normalizeProfile(next);
    if (normalized) {
      setProfile(normalized);
    }
  }, []);

  const stampOwnerUid = useCallback((uid: string) => {
    setProfile((prev) => {
      if (!prev || prev.ownerUid === uid) return prev;
      return { ...prev, ownerUid: uid };
    });
  }, []);

  const createManualSnapshot = useCallback(
    (reason = 'Ruční záchranný bod'): boolean => {
      if (!profileRef.current) return false;
      captureSnapshot(profileRef.current, reason);
      return true;
    },
    [captureSnapshot]
  );

  const restoreSnapshot = useCallback(
    (snapshotId: string): UserClubProfile | null => {
      const list = loadRecoverySnapshots();
      const snap = list.find((s) => s.id === snapshotId);
      if (!snap) return null;
      const normalized = normalizeProfile(snap.profile);
      if (!normalized) return null;

      if (profileRef.current) {
        captureSnapshot(profileRef.current, 'Před návratem k záchrannému bodu');
      }

      const restored: UserClubProfile = {
        ...normalized,
        schemaVersion: PROFILE_SCHEMA_VERSION,
        updatedAt: Date.now(),
        economyLedger: appendLedgerEntry(normalized.economyLedger, {
          kind: 'SNAPSHOT_RESTORED',
          deltaCoins: 0,
          balanceAfter: normalized.coins,
          cardsDelta: 0,
          totalCardsAfter: normalized.collection.length,
          label: `Návrat k bodu: ${snap.reason}`,
        }),
      };
      setProfile(restored);
      return restored;
    },
    [captureSnapshot]
  );

  const exportProfileJson = useCallback((): string | null => {
    if (!profile) return null;
    try {
      return JSON.stringify(
        {
          ...profile,
          schemaVersion: PROFILE_SCHEMA_VERSION,
          exportedAt: new Date().toISOString(),
        },
        null,
        2
      );
    } catch {
      return null;
    }
  }, [profile]);

  const importProfileJson = useCallback(
    (jsonText: string, ownerUid?: string): { ok: boolean; error?: string } => {
      try {
        const parsed = JSON.parse(jsonText) as unknown;
        const normalized = normalizeProfile(parsed);
        if (!normalized) {
          return {
            ok: false,
            error: 'Soubor neobsahuje platný profil klubu (chybí sestava nebo kolekce karet).',
          };
        }
        if (profileRef.current) {
          captureSnapshot(profileRef.current, 'Před obnovou ze souboru JSON');
        }
        const { ownerUid: _ignoredOwnerUid, ...restNormalized } = normalized;
        void _ignoredOwnerUid;
        setProfile({
          ...restNormalized,
          ...(ownerUid ? { ownerUid } : {}),
          schemaVersion: PROFILE_SCHEMA_VERSION,
          updatedAt: Date.now(),
          economyLedger: appendLedgerEntry(restNormalized.economyLedger, {
            kind: 'JSON_IMPORT',
            deltaCoins: 0,
            balanceAfter: restNormalized.coins,
            cardsDelta: 0,
            totalCardsAfter: restNormalized.collection.length,
            label: 'Obnoveno ze souboru JSON',
          }),
        });
        return { ok: true };
      } catch {
        return {
          ok: false,
          error: 'Nepodařilo se přečíst JSON zálohu. Zkontroluj, že jde o platný soubor zálohy.',
        };
      }
    },
    [captureSnapshot]
  );

  const clearSnapshots = useCallback(() => {
    clearRecoverySnapshots();
    setSnapshots([]);
  }, []);

  const resetClub = useCallback(() => {
    clearRecoverySnapshots();
    setSnapshots([]);
    setProfile(null);
  }, []);

  return {
    profile,
    storageWarning,
    snapshots,
    createClub,
    updateClubIdentity,
    assignCardToSlot,
    clearSlot,
    clearLineup,
    updateSpecialTeams,
    updateCaptaincy,
    updateTactics,
    autoOptimizeLineup,
    openPack,
    addCoins,
    claimTestCupStarterBonus,
    recordMatchResult,
    replaceProfile,
    stampOwnerUid,
    createManualSnapshot,
    restoreSnapshot,
    clearSnapshots,
    exportProfileJson,
    importProfileJson,
    resetClub,
  };
}
