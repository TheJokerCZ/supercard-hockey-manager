import {
  GoalieSubAttributes,
  GoalieSubStatKey,
  SkaterSubAttributes,
  SkaterSubStatKey,
  SlotCode,
} from '../types/game';
import {
  getAbilityTargetSubStats,
  getEffectiveGoalieSubAttributes,
  getEffectiveSkaterSubAttributes,
} from './attributeEngine';
import {
  GoalMethod,
  MatchEventItem,
  MatchLineUnit,
  MatchRosterSlot,
  MatchSimulationResult,
  MatchTeamSetup,
  PlayerMatchStatLine,
  TeamBoxScore,
  createEmptyBoxScore,
  resolveLogisticDuel,
} from './matchEngine';

export type KeyMomentKind =
  | 'WRIST_SLOT'
  | 'ONE_TIMER'
  | 'POINT_DEFLECTION'
  | 'CREASE_REBOUND'
  | 'BREAKAWAY'
  | 'FACEOFF_PLAY'
  | 'SHOT_BLOCK'
  | 'BOARD_HIT'
  | 'POKE_DEFENSE'
  | 'GOALIE_PK_STAND';

export type AnimationPlayKind = KeyMomentKind | 'SHOOTOUT_ATTEMPT';

export type MomentRoleContext = 'USER_ATTACK' | 'USER_DEFENSE' | 'USER_GOALIE';

export interface KeyMomentScenarioMeta {
  kind: KeyMomentKind;
  title: string;
  subtitle: string;
  context: MomentRoleContext;
  isPowerPlayScenario?: boolean;
  userStatCodes: [string, string];
  oppStatCodes: [string, string];
  userSubKeys: Array<SkaterSubStatKey | GoalieSubStatKey>;
  oppSubKeys: Array<SkaterSubStatKey | GoalieSubStatKey>;
  recommendedSlots: SlotCode[];
}

export const KEY_MOMENT_SCENARIOS: Record<KeyMomentKind, KeyMomentScenarioMeta> = {
  WRIST_SLOT: {
    kind: 'WRIST_SLOT',
    title: 'Švih z mezikruží',
    subtitle: 'Uvolnění v pásmu 5v5 na osu kluziště a střela zápěstím přes obránce',
    context: 'USER_ATTACK',
    userStatCodes: ['ZÁP', 'KLI'],
    oppStatCodes: ['ÚHL', 'LAP'],
    userSubKeys: ['zap', 'kli', 'vyb'],
    oppSubKeys: ['uhl', 'lap'],
    recommendedSlots: ['LW', 'RW', 'C'],
  },
  ONE_TIMER: {
    kind: 'ONE_TIMER',
    title: 'Křížný pas & One-timer',
    subtitle: 'Přesilovková / útočná kombinace přes celé pásmo a střela z první do protipohybu',
    context: 'USER_ATTACK',
    isPowerPlayScenario: true,
    userStatCodes: ['NÁP', 'PAS'],
    oppStatCodes: ['PŘES', 'VYR'],
    userSubKeys: ['nap', 'pas', 'vyb'],
    oppSubKeys: ['pres', 'vyr'],
    recommendedSlots: ['RW', 'LW', 'LD', 'RD'],
  },
  POINT_DEFLECTION: {
    kind: 'POINT_DEFLECTION',
    title: 'Od modré + Clona a Teč',
    subtitle: 'Bomba od modré čáry v plném provozu 5v5 se stíněním a tečí před brankovištěm',
    context: 'USER_ATTACK',
    userStatCodes: ['TEČ', 'NÁP'],
    oppStatCodes: ['CLO', 'RTE'],
    userSubKeys: ['tec', 'nap', 'sil'],
    oppSubKeys: ['clo', 'rte'],
    recommendedSlots: ['C', 'LW', 'RW', 'LD', 'RD'],
  },
  CREASE_REBOUND: {
    kind: 'CREASE_REBOUND',
    title: 'Závar a Dorážka v brankovišti',
    subtitle: 'Tvrdá střela vyražená betonem před sebe — boj o volný puk a okamžitá dorážka',
    context: 'USER_ATTACK',
    userStatCodes: ['DOR', 'ZRY'],
    oppStatCodes: ['DRU', 'TLU'],
    userSubKeys: ['dor', 'zry', 'sil'],
    oppSubKeys: ['dru', 'tlu'],
    recommendedSlots: ['LW', 'C', 'RW'],
  },
  BREAKAWAY: {
    kind: 'BREAKAWAY',
    title: 'Samostatný únik do brejku',
    subtitle: 'Průnik za obranu — útočník ujíždí na gólmana stíhaný vracejícími se beky',
    context: 'USER_ATTACK',
    userStatCodes: ['RYC', 'KLI'],
    oppStatCodes: ['ÚNI', 'HPK'],
    userSubKeys: ['ryc', 'kli', 'zap'],
    oppSubKeys: ['uni', 'hpk'],
    recommendedSlots: ['C', 'LW', 'RW'],
  },
  FACEOFF_PLAY: {
    kind: 'FACEOFF_PLAY',
    title: 'Signál po buly v pásmu',
    subtitle: 'Rozestavení pětic na kruhu: vyhrané vhazování dozadu a okamžitá rána',
    context: 'USER_ATTACK',
    userStatCodes: ['VHA', 'ZÁP'],
    oppStatCodes: ['LAP', 'ÚHL'],
    userSubKeys: ['vha', 'zap', 'nap'],
    oppSubKeys: ['lap', 'uhl'],
    recommendedSlots: ['C', 'LW', 'RW', 'LD'],
  },
  SHOT_BLOCK: {
    kind: 'SHOT_BLOCK',
    title: 'Obětavý blok dělovky',
    subtitle: 'Tlak soupeře 5v5 v našem pásmu — padni do rány kanonýra dřív, než doletí na bránu!',
    context: 'USER_DEFENSE',
    userStatCodes: ['BLK', 'POZ'],
    oppStatCodes: ['NÁP', 'ZÁP'],
    userSubKeys: ['blk', 'poz', 'odv'],
    oppSubKeys: ['nap', 'zap'],
    recommendedSlots: ['LD', 'RD', 'C'],
  },
  BOARD_HIT: {
    kind: 'BOARD_HIT',
    title: 'Drtivý hit u mantinelu',
    subtitle: 'Agresivní forčeking pětky — odstav rozehrávajícího beka tělem a získej puk!',
    context: 'USER_DEFENSE',
    userStatCodes: ['HIT', 'NAP'],
    oppStatCodes: ['ROV', 'ROZ'],
    userSubKeys: ['hit', 'for', 'sil'],
    oppSubKeys: ['rov', 'roz'],
    recommendedSlots: ['RD', 'LD', 'LW', 'RW'],
  },
  POKE_DEFENSE: {
    kind: 'POKE_DEFENSE',
    title: 'Vypíchnutí proti průniku 1 na 1',
    subtitle: 'Hvězda soupeře kličkuje přes modrou čáru na střed — zastav ji čistě holí bez faulu!',
    context: 'USER_DEFENSE',
    userStatCodes: ['VYP', 'AGI'],
    oppStatCodes: ['KLI', 'ZRY'],
    userSubKeys: ['vyp', 'agi', 'poz'],
    oppSubKeys: ['kli', 'zry'],
    recommendedSlots: ['LD', 'RD', 'C'],
  },
  GOALIE_PK_STAND: {
    kind: 'GOALIE_PK_STAND',
    title: 'Zákrok gólmana v oslabení 4v5',
    subtitle: 'Přesilovkový kolotoč soupeře a křížný pas na odkrytou klec — podrž tým v brankovišti!',
    context: 'USER_GOALIE',
    isPowerPlayScenario: true,
    userStatCodes: ['PŘES', 'ZÁK'],
    oppStatCodes: ['NÁP', 'PAS'],
    userSubKeys: ['pres', 'zak', 'lap'],
    oppSubKeys: ['nap', 'pas'],
    recommendedSlots: ['G'],
  },
};

export interface ScheduledKeyMoment {
  id: string;
  period: 1 | 2 | 3 | 4;
  clockSec: number; // ascending 45..1150 in reg, 30..275 in OT
  timeStr: string;
  userLineNumber: 1 | 2 | 3 | 4;
  aiLineNumber: 1 | 2 | 3 | 4;
  kind: KeyMomentKind;
  isPowerPlay: boolean;
  isClutch: boolean;
  faceoffSide: 'LEFT' | 'RIGHT';
}

export interface CardOptionEvaluation {
  slot: MatchRosterSlot;
  stat1Code: string;
  stat1Val: number;
  stat2Code: string;
  stat2Val: number;
  baseScore: number;
  abilityBoost: number;
  abilityName?: string;
  chemistryBoost: number;
  spotlightCardBonus: number;
  finalUserScore: number;
  opponentSlot: MatchRosterSlot;
  oppStat1Code: string;
  oppStat1Val: number;
  oppStat2Code: string;
  oppStat2Val: number;
  opponentScore: number;
  winProbabilityPct: number;
}

export interface KeyMomentResolution {
  moment: ScheduledKeyMoment;
  usedCardToken: boolean;
  evalResult: CardOptionEvaluation;
  userWonDuel: boolean;
  goalScoredBy: 'HOME' | 'AWAY' | null; // HOME = user, AWAY = AI
  passerSlot?: MatchRosterSlot;
  pointShooterSlot?: MatchRosterSlot;
  headline: string;
  detail: string;
  duelBadge: string;
}

function formatClockAsc(sec: number): string {
  const clamped = Math.min(1195, Math.max(8, Math.round(sec)));
  const mm = String(Math.floor(clamped / 60)).padStart(2, '0');
  const ss = String(clamped % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

/**
 * Vygeneruje rozvrh 2–4 klíčových situací na každou třetinu (celkem 6–12 za zápas)
 * s přesným vytížením lajn podle původních pravidel hry:
 * - 4. lajna: přesně 1 situace za zápas
 * - 3. lajna: 1 až 2 situace za zápas
 * - 1. a 2. elitní lajna: zbytek situací (nadpoloviční většina zápasu)
 */
export function buildMatchKeyMomentsSchedule(): Record<1 | 2 | 3, ScheduledKeyMoment[]> {
  const counts: [number, number, number] = [
    2 + Math.floor(Math.random() * 3), // 2, 3, or 4
    2 + Math.floor(Math.random() * 3), // 2, 3, or 4
    2 + Math.floor(Math.random() * 3), // 2, 3, or 4
  ];
  const total = counts[0] + counts[1] + counts[2]; // 6..12

  const line4Count = 1;
  const line3Count = total <= 6 ? 1 : Math.random() < 0.55 ? 2 : 1;
  const remTop = total - line4Count - line3Count;
  const line1Count = Math.max(2, Math.ceil(remTop * 0.56));
  const line2Count = Math.max(1, remTop - line1Count);

  const linePool: Array<1 | 2 | 3 | 4> = [
    4,
    ...Array(line3Count).fill(3),
    ...Array(line1Count).fill(1),
    ...Array(line2Count).fill(2),
  ];

  // Fisher-Yates shuffle
  for (let i = linePool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [linePool[i], linePool[j]] = [linePool[j], linePool[i]];
  }

  const attackPool: KeyMomentKind[] = [
    'WRIST_SLOT',
    'ONE_TIMER',
    'POINT_DEFLECTION',
    'CREASE_REBOUND',
    'BREAKAWAY',
    'FACEOFF_PLAY',
  ];
  const defensePool: KeyMomentKind[] = [
    'SHOT_BLOCK',
    'BOARD_HIT',
    'POKE_DEFENSE',
    'GOALIE_PK_STAND',
  ];

  const schedule: Record<1 | 2 | 3, ScheduledKeyMoment[]> = { 1: [], 2: [], 3: [] };
  let ptr = 0;
  let lastKind: KeyMomentKind | null = null;

  ([1, 2, 3] as const).forEach((period) => {
    const cnt = counts[period - 1];
    // Evenly spaced windows within 20-minute period (1200s) so clock ticks smoothly between moments
    const segLen = 1060 / cnt;
    const periodList: ScheduledKeyMoment[] = [];

    for (let idx = 0; idx < cnt; idx++) {
      const clockSec = Math.round(75 + idx * segLen + Math.random() * (segLen * 0.58));
      const userLine = linePool[ptr++] ?? 1;
      const aiLineRoll = Math.random();
      const aiLine: 1 | 2 | 3 | 4 =
        aiLineRoll < 0.38 ? 1 : aiLineRoll < 0.68 ? 2 : aiLineRoll < 0.88 ? 3 : 4;

      // ~65% offensive key moments, ~35% defensive/goalie key moments, guaranteeing variety
      const isOffense = idx === cnt - 1 && periodList.every((m) => KEY_MOMENT_SCENARIOS[m.kind].context !== 'USER_ATTACK')
        ? true
        : Math.random() < 0.65;

      const sourcePool = isOffense ? attackPool : defensePool;
      const candidates = sourcePool.filter((k) => k !== lastKind);
      const kind = candidates[Math.floor(Math.random() * candidates.length)] ?? sourcePool[0];
      lastKind = kind;

      const meta = KEY_MOMENT_SCENARIOS[kind];
      const isPowerPlay = Boolean(meta.isPowerPlayScenario || (kind === 'ONE_TIMER' && Math.random() < 0.6));
      const isClutch = period === 3 && clockSec >= 980;

      periodList.push({
        id: `km-p${period}-${idx + 1}`,
        period,
        clockSec,
        timeStr: formatClockAsc(clockSec),
        userLineNumber: userLine,
        aiLineNumber: aiLine,
        kind,
        isPowerPlay,
        isClutch,
        faceoffSide: Math.random() < 0.5 ? 'RIGHT' : 'LEFT',
      });
    }

    schedule[period] = periodList.sort((a, b) => a.clockSec - b.clockSec);
  });

  return schedule;
}

export function buildOvertimeKeyMoment(): ScheduledKeyMoment {
  const otKinds: KeyMomentKind[] = ['BREAKAWAY', 'ONE_TIMER', 'WRIST_SLOT'];
  const kind = otKinds[Math.floor(Math.random() * otKinds.length)];
  const clockSec = 115 + Math.floor(Math.random() * 110);
  return {
    id: 'km-ot-1',
    period: 4,
    clockSec,
    timeStr: formatClockAsc(clockSec),
    userLineNumber: 1,
    aiLineNumber: 1,
    kind,
    isPowerPlay: false,
    isClutch: true,
    faceoffSide: 'RIGHT',
  };
}

/**
 * Vrací kandidáty z hráčovy aktuální formace na ledě pro daný klíčový moment.
 * V poli vrací všech 5 hráčů aktivní pětky (LW, C, RW, LD, RD), u GOALIE_PK_STAND i brankáře G!
 */
export function getEligibleUserSlotsForMoment(
  userTeam: MatchTeamSetup,
  moment: ScheduledKeyMoment
): MatchRosterSlot[] {
  const line = userTeam.lines[moment.userLineNumber - 1] ?? userTeam.lines[0];
  if (moment.kind === 'GOALIE_PK_STAND') {
    return [userTeam.goalie, line.ld, line.rd, line.c];
  }
  return [line.lw, line.c, line.rw, line.ld, line.rd];
}

function pickOpponentDuelActor(
  aiTeam: MatchTeamSetup,
  aiLine: MatchLineUnit,
  moment: ScheduledKeyMoment
): MatchRosterSlot {
  const meta = KEY_MOMENT_SCENARIOS[moment.kind];
  if (meta.context === 'USER_ATTACK') {
    return aiTeam.goalie;
  }
  if (moment.kind === 'BOARD_HIT') {
    return aiLine.ld.ovr >= aiLine.rd.ovr ? aiLine.ld : aiLine.rd;
  }
  // Best AI shooter on ice for SHOT_BLOCK / POKE_DEFENSE / GOALIE_PK_STAND
  const skaters = [aiLine.lw, aiLine.c, aiLine.rw, aiLine.ld, aiLine.rd];
  return skaters.reduce((best, curr) => {
    const bSub = getEffectiveSkaterSubAttributes(best.template, best.instance);
    const cSub = getEffectiveSkaterSubAttributes(curr.template, curr.instance);
    const bVal = moment.kind === 'POKE_DEFENSE' ? bSub.kli + bSub.zry : bSub.nap + bSub.zap;
    const cVal = moment.kind === 'POKE_DEFENSE' ? cSub.kli + cSub.zry : cSub.nap + cSub.zap;
    return cVal > bVal ? curr : best;
  }, skaters[0]);
}

function getDuelCalibration(kind: KeyMomentKind, usedCardToken: boolean): { k: number; beta0: number } {
  // Spotlight card activation gives tangible tactical leverage, while keeping real hockey drama!
  switch (kind) {
    case 'BREAKAWAY':
    case 'ONE_TIMER':
      return { k: 0.085, beta0: usedCardToken ? 0.35 : -0.65 };
    case 'WRIST_SLOT':
    case 'POINT_DEFLECTION':
    case 'CREASE_REBOUND':
    case 'FACEOFF_PLAY':
      return { k: 0.085, beta0: usedCardToken ? 0.22 : -0.82 };
    case 'SHOT_BLOCK':
    case 'BOARD_HIT':
    case 'POKE_DEFENSE':
    case 'GOALIE_PK_STAND':
      return { k: 0.085, beta0: usedCardToken ? 0.65 : -0.15 };
  }
}

export function evaluateKeyMomentCardOption(
  userSlot: MatchRosterSlot,
  userTeam: MatchTeamSetup,
  aiTeam: MatchTeamSetup,
  moment: ScheduledKeyMoment,
  useCardToken: boolean
): CardOptionEvaluation {
  const meta = KEY_MOMENT_SCENARIOS[moment.kind];
  const uLine = userTeam.lines[moment.userLineNumber - 1] ?? userTeam.lines[0];
  const aLine = aiTeam.lines[moment.aiLineNumber - 1] ?? aiTeam.lines[0];
  const oppSlot = pickOpponentDuelActor(aiTeam, aLine, moment);

  let s1Val = 80;
  let s2Val = 80;

  if (userSlot.template.position === 'G') {
    const gEff: GoalieSubAttributes = getEffectiveGoalieSubAttributes(
      userSlot.template,
      userSlot.instance,
      { assignedSlot: 'G', isClutchMoment: moment.isClutch }
    );
    const k1 = (meta.userSubKeys[0] as GoalieSubStatKey) ?? 'pres';
    const k2 = (meta.userSubKeys[1] as GoalieSubStatKey) ?? 'zak';
    s1Val = Math.round(gEff[k1] ?? userSlot.ovr);
    s2Val = Math.round(gEff[k2] ?? userSlot.ovr);
  } else {
    const skEff: SkaterSubAttributes = getEffectiveSkaterSubAttributes(
      userSlot.template,
      userSlot.instance,
      {
        assignedSlot: userSlot.assignedSlot,
        chemistryBonus: userSlot.chemistryBonus,
        energy: uLine.energy,
        isClutchMoment: moment.isClutch,
      }
    );
    const k1 = (meta.userSubKeys[0] as SkaterSubStatKey) ?? 'zap';
    const k2 = (meta.userSubKeys[1] as SkaterSubStatKey) ?? 'kli';
    s1Val = Math.round(skEff[k1] ?? userSlot.ovr);
    s2Val = Math.round(skEff[k2] ?? userSlot.ovr);
  }

  let o1Val = 80;
  let o2Val = 80;
  if (oppSlot.template.position === 'G') {
    const gEff = getEffectiveGoalieSubAttributes(oppSlot.template, oppSlot.instance, {
      assignedSlot: 'G',
      isClutchMoment: moment.isClutch,
    });
    const ok1 = (meta.oppSubKeys[0] as GoalieSubStatKey) ?? 'uhl';
    const ok2 = (meta.oppSubKeys[1] as GoalieSubStatKey) ?? 'lap';
    o1Val = Math.round(gEff[ok1] ?? oppSlot.ovr);
    o2Val = Math.round(gEff[ok2] ?? oppSlot.ovr);
  } else {
    const skEff = getEffectiveSkaterSubAttributes(oppSlot.template, oppSlot.instance, {
      assignedSlot: oppSlot.assignedSlot,
      chemistryBonus: oppSlot.chemistryBonus,
      energy: aLine.energy,
      isClutchMoment: moment.isClutch,
    });
    const ok1 = (meta.oppSubKeys[0] as SkaterSubStatKey) ?? 'nap';
    const ok2 = (meta.oppSubKeys[1] as SkaterSubStatKey) ?? 'zap';
    o1Val = Math.round(skEff[ok1] ?? oppSlot.ovr);
    o2Val = Math.round(skEff[ok2] ?? oppSlot.ovr);
  }

  const baseScore = Math.round(s1Val * 0.58 + s2Val * 0.42);
  const opponentScore = Math.round(o1Val * 0.58 + o2Val * 0.42);

  // Special ability & spotlight bonus when player actively deploys their period card!
  let abilityBoost = 0;
  let abilityName: string | undefined;
  if (useCardToken && userSlot.template.ability) {
    const abilitySubTargets = getAbilityTargetSubStats(userSlot.template);
    const matchesScenario = abilitySubTargets.some((k) =>
      (meta.userSubKeys as string[]).includes(k)
    );
    abilityBoost = matchesScenario
      ? userSlot.template.ability.boost
      : Math.max(2, Math.round(userSlot.template.ability.boost * 0.55));
    abilityName = userSlot.template.ability.name;
  }

  const chemistryBoost = useCardToken ? Math.max(1, userSlot.chemistryBonus) : 0;
  const spotlightCardBonus = useCardToken ? 3 : 0;

  const finalUserScore = baseScore + abilityBoost + chemistryBoost + spotlightCardBonus;
  const { k, beta0 } = getDuelCalibration(moment.kind, useCardToken);
  const logit = k * (finalUserScore - opponentScore) + beta0;
  const prob = 1 / (1 + Math.exp(-logit));
  const winProbabilityPct = Math.min(94, Math.max(14, Math.round(prob * 100)));

  return {
    slot: userSlot,
    stat1Code: meta.userStatCodes[0],
    stat1Val: s1Val,
    stat2Code: meta.userStatCodes[1],
    stat2Val: s2Val,
    baseScore,
    abilityBoost,
    abilityName,
    chemistryBoost,
    spotlightCardBonus,
    finalUserScore,
    opponentSlot: oppSlot,
    oppStat1Code: meta.oppStatCodes[0],
    oppStat1Val: o1Val,
    oppStat2Code: meta.oppStatCodes[1],
    oppStat2Val: o2Val,
    opponentScore,
    winProbabilityPct,
  };
}

/**
 * Vybere automaticky nejvhodnějšího hráče z aktivní pětky, když uživatel šetří kartu (Dohrát AI)
 * nebo už kartu v této třetině spotřeboval.
 */
export function pickDefaultAiControlledUserSlot(
  userTeam: MatchTeamSetup,
  aiTeam: MatchTeamSetup,
  moment: ScheduledKeyMoment
): MatchRosterSlot {
  const candidates = getEligibleUserSlotsForMoment(userTeam, moment);
  const meta = KEY_MOMENT_SCENARIOS[moment.kind];
  let best = candidates[0];
  let bestVal = -999;
  for (const c of candidates) {
    const ev = evaluateKeyMomentCardOption(c, userTeam, aiTeam, moment, false);
    const slotPref = meta.recommendedSlots.includes(c.assignedSlot) ? 3 : 0;
    if (ev.finalUserScore + slotPref > bestVal) {
      bestVal = ev.finalUserScore + slotPref;
      best = c;
    }
  }
  return best;
}

/**
 * Živý stav interaktivního zápasu, který kombinuje rychlá běžná střídání na pozadí
 * a 2–4 klíčové 2D situace v každé třetině.
 */
export class LiveMatchController {
  public homeTeam: MatchTeamSetup;
  public awayTeam: MatchTeamSetup;
  public homeStats: TeamBoxScore;
  public awayStats: TeamBoxScore;
  public events: MatchEventItem[] = [];
  public playerStats: Record<string, PlayerMatchStatLine> = {};
  public wentToOvertime = false;
  public wentToShootout = false;
  private eventCounter = 1;

  constructor(homeSetup: MatchTeamSetup, awaySetup: MatchTeamSetup) {
    this.homeTeam = {
      ...homeSetup,
      lines: homeSetup.lines.map((l) => ({ ...l, energy: 100 })) as MatchTeamSetup['lines'],
    };
    this.awayTeam = {
      ...awaySetup,
      lines: awaySetup.lines.map((l) => ({ ...l, energy: 100 })) as MatchTeamSetup['lines'],
    };
    this.homeStats = createEmptyBoxScore();
    this.awayStats = createEmptyBoxScore();

    for (const [side, team] of [
      ['HOME', this.homeTeam],
      ['AWAY', this.awayTeam],
    ] as const) {
      this.ensureStatLine(team.goalie, side);
      for (const l of team.lines) {
        this.ensureStatLine(l.lw, side);
        this.ensureStatLine(l.c, side);
        this.ensureStatLine(l.rw, side);
        this.ensureStatLine(l.ld, side);
        this.ensureStatLine(l.rd, side);
      }
    }
  }

  public ensureStatLine(slot: MatchRosterSlot, side: 'HOME' | 'AWAY'): PlayerMatchStatLine {
    const key = `${side}:${slot.template.id}`;
    if (!this.playerStats[key]) {
      this.playerStats[key] = {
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
    return this.playerStats[key];
  }

  public pushEvent(item: Omit<MatchEventItem, 'id' | 'homeScore' | 'awayScore'>): MatchEventItem {
    const ev: MatchEventItem = {
      ...item,
      id: `live-ev-${this.eventCounter++}`,
      homeScore: this.homeStats.goals,
      awayScore: this.awayStats.goals,
    };
    this.events.push(ev);
    return ev;
  }

  /**
   * Nasimuluje krátké běžné střídání mezi klíčovými momenty (buly, střely, zákroky, hity, energie lajn),
   * aby běžící časomíra žila realistickými hokejovými statistikami (~30 střel za zápas).
   */
  public simulateBackgroundTick(
    period: 1 | 2 | 3 | 4,
    clockSec: number,
    activeLineNum: 1 | 2 | 3 | 4
  ): { zone: 'DEF' | 'NEU' | 'OFF'; tickerText: string } {
    const timeStr = formatClockAsc(clockSec);
    const hLine = this.homeTeam.lines[activeLineNum - 1] ?? this.homeTeam.lines[0];
    const aLine = this.awayTeam.lines[(activeLineNum + period) % 4] ?? this.awayTeam.lines[0];

    // Drain active line energy & recover bench lines
    for (const l of this.homeTeam.lines) {
      l.energy = l.lineNumber === hLine.lineNumber ? Math.max(32, l.energy - 4.5) : Math.min(100, l.energy + 2.5);
    }
    for (const l of this.awayTeam.lines) {
      l.energy = l.lineNumber === aLine.lineNumber ? Math.max(32, l.energy - 4.5) : Math.min(100, l.energy + 2.5);
    }

    // Faceoff
    const hC = getEffectiveSkaterSubAttributes(hLine.c.template, hLine.c.instance);
    const aC = getEffectiveSkaterSubAttributes(aLine.c.template, aLine.c.instance);
    const fo = resolveLogisticDuel(hC.vha, aC.vha, 0.055, 0, hC.kon);
    this.homeStats.faceoffsTotal += 1;
    this.awayStats.faceoffsTotal += 1;
    this.ensureStatLine(hLine.c, 'HOME').faceoffsTaken += 1;
    this.ensureStatLine(aLine.c, 'AWAY').faceoffsTaken += 1;

    if (fo.success) {
      this.homeStats.faceoffsWon += 1;
      this.ensureStatLine(hLine.c, 'HOME').faceoffsWon += 1;
    } else {
      this.awayStats.faceoffsWon += 1;
      this.ensureStatLine(aLine.c, 'AWAY').faceoffsWon += 1;
    }

    const roll = Math.random();
    if (roll < 0.36) {
      // Home regular shot & save
      const shooters = [hLine.lw, hLine.c, hLine.rw, hLine.ld];
      const sh = shooters[Math.floor(Math.random() * shooters.length)];
      this.homeStats.shots += 1;
      this.ensureStatLine(sh, 'HOME').shots += 1;
      this.ensureStatLine(this.awayTeam.goalie, 'AWAY').shotsAgainst += 1;
      this.ensureStatLine(this.awayTeam.goalie, 'AWAY').saves += 1;

      if (Math.random() < 0.25) {
        this.pushEvent({
          period,
          timeStr,
          teamSide: 'HOME',
          kind: 'SAVE',
          headline: `${this.awayTeam.goalie.template.lastName} kryje pokus ${sh.template.lastName}`,
          detail: `${hLine.lineNumber}. formace kombinuje v útočném pásmu, brankář soupeře drží čistý zákrok.`,
        });
      }
      return {
        zone: 'OFF',
        tickerText: `${hLine.lineNumber}. lajna v útočném pásmu — ${sh.template.lastName} prověřil ${this.awayTeam.goalie.template.lastName}.`,
      };
    }

    if (roll < 0.72) {
      // Away regular shot & save (or occasional AI background goal if huge OVR gap, rare so key moments shine!)
      const shooters = [aLine.lw, aLine.c, aLine.rw, aLine.rd];
      const sh = shooters[Math.floor(Math.random() * shooters.length)];
      this.awayStats.shots += 1;
      this.ensureStatLine(sh, 'AWAY').shots += 1;
      this.ensureStatLine(this.homeTeam.goalie, 'HOME').shotsAgainst += 1;

      const ovrEdge = this.awayTeam.avgOvr - this.homeTeam.avgOvr;
      const rareBgGoalProb = period === 4 ? 0 : Math.max(0.025, Math.min(0.08, 0.042 + ovrEdge * 0.004));
      if (Math.random() < rareBgGoalProb) {
        this.awayStats.goals += 1;
        this.awayStats.periodGoals[Math.min(3, period - 1)] += 1;
        this.ensureStatLine(sh, 'AWAY').goals += 1;
        this.ensureStatLine(aLine.c, 'AWAY').assists += sh.template.id !== aLine.c.template.id ? 1 : 0;
        this.pushEvent({
          period,
          timeStr,
          teamSide: 'AWAY',
          kind: 'GOAL',
          goalMethod: 'WRIST',
          headline: `Rychlý úder soupeře: ${sh.template.fullName} (${this.awayTeam.shortCode})!`,
          detail: `Nenápadné nahození z rychlého protiútoku zapadlo za záda ${this.homeTeam.goalie.template.lastName}.`,
        });
        return {
          zone: 'DEF',
          tickerText: `Gól soupeře z rychlého brejku — ${sh.template.lastName} upravuje na ${this.homeStats.goals}:${this.awayStats.goals}.`,
        };
      }

      this.ensureStatLine(this.homeTeam.goalie, 'HOME').saves += 1;
      if (Math.random() < 0.25) {
        this.pushEvent({
          period,
          timeStr,
          teamSide: 'HOME',
          kind: 'SAVE',
          headline: `${this.homeTeam.goalie.template.lastName} podržel tým proti střele ${sh.template.lastName}`,
          detail: `Jistý zákrok vyrážečkou uklidnil hru v obranném pásmu.`,
        });
      }
      return {
        zone: 'DEF',
        tickerText: `Obranné pásmo: ${this.homeTeam.goalie.template.lastName} likviduje střelu ${sh.template.lastName}.`,
      };
    }

    // Neutral zone hit / block / battle
    if (Math.random() < 0.5) {
      this.homeStats.hits += 1;
      this.ensureStatLine(hLine.rd, 'HOME').hits += 1;
      return {
        zone: 'NEU',
        tickerText: `Střední pásmo: #${hLine.rd.template.number} ${hLine.rd.template.lastName} přitvrdil hru u mantinelu.`,
      };
    } else {
      this.homeStats.blockedShots += 1;
      this.ensureStatLine(hLine.ld, 'HOME').blocks += 1;
      return {
        zone: 'NEU',
        tickerText: `Boj o střední pásmo — ${hLine.c.template.lastName} vybojoval kotouč pro ${hLine.lineNumber}. lajnu.`,
      };
    }
  }

  /**
   * Vyhodnotí klíčovou 2D situaci (s vynesenou kartou třetiny nebo v režimu Dohrát AI)
   * a zapíše přesné hokejové statistiky i událost do přenosu.
   */
  public resolveKeyMoment(
    moment: ScheduledKeyMoment,
    chosenSlot: MatchRosterSlot,
    usedCardToken: boolean
  ): KeyMomentResolution {
    const evalResult = evaluateKeyMomentCardOption(
      chosenSlot,
      this.homeTeam,
      this.awayTeam,
      moment,
      usedCardToken
    );

    const roll = Math.random() * 100;
    const userWonDuel = roll < evalResult.winProbabilityPct;

    const uLine = this.homeTeam.lines[moment.userLineNumber - 1] ?? this.homeTeam.lines[0];
    const aLine = this.awayTeam.lines[moment.aiLineNumber - 1] ?? this.awayTeam.lines[0];
    const meta = KEY_MOMENT_SCENARIOS[moment.kind];
    const pIdx = moment.period <= 3 ? moment.period - 1 : 3;

    // Pick supporting teammates for assists & 2D choreography
    const passers = [uLine.c, uLine.lw, uLine.rw, uLine.ld].filter(
      (s) => s.template.id !== chosenSlot.template.id
    );
    const passerSlot = passers[0] ?? uLine.c;
    const pointShooterSlot =
      chosenSlot.assignedSlot === 'LD' || chosenSlot.assignedSlot === 'RD'
        ? chosenSlot
        : uLine.ld;

    if (moment.isPowerPlay) {
      if (meta.context === 'USER_ATTACK') this.homeStats.powerPlays += 1;
      else this.awayStats.powerPlays += 1;
    }

    const duelBadge = `${evalResult.stat1Code} ${evalResult.finalUserScore} vs ${evalResult.oppStat1Code} ${evalResult.opponentScore} (${evalResult.winProbabilityPct} %)`;

    let goalScoredBy: 'HOME' | 'AWAY' | null = null;
    let headline = '';
    let detail = '';

    if (meta.context === 'USER_ATTACK') {
      // User is attacking!
      this.homeStats.shots += 1;
      this.ensureStatLine(chosenSlot, 'HOME').shots += 1;
      this.ensureStatLine(this.awayTeam.goalie, 'AWAY').shotsAgainst += 1;
      if (moment.kind === 'POINT_DEFLECTION') this.homeStats.deflections += 1;
      if (moment.kind === 'CREASE_REBOUND') this.homeStats.reboundChances += 1;
      if (moment.kind === 'FACEOFF_PLAY') {
        this.homeStats.faceoffsTotal += 1;
        this.awayStats.faceoffsTotal += 1;
        this.homeStats.faceoffsWon += 1;
        this.ensureStatLine(uLine.c, 'HOME').faceoffsTaken += 1;
        this.ensureStatLine(uLine.c, 'HOME').faceoffsWon += 1;
      }

      if (userWonDuel) {
        goalScoredBy = 'HOME';
        this.homeStats.goals += 1;
        this.homeStats.periodGoals[pIdx] += 1;
        if (moment.isPowerPlay) this.homeStats.powerPlayGoals += 1;
        if (moment.kind === 'POINT_DEFLECTION') this.homeStats.deflectionGoals += 1;
        if (moment.kind === 'CREASE_REBOUND') this.homeStats.reboundGoals += 1;

        this.ensureStatLine(chosenSlot, 'HOME').goals += 1;
        if (passerSlot && passerSlot.template.id !== chosenSlot.template.id) {
          this.ensureStatLine(passerSlot, 'HOME').assists += 1;
        }

        const methodMap: Partial<Record<KeyMomentKind, GoalMethod>> = {
          WRIST_SLOT: 'WRIST',
          ONE_TIMER: 'ONE_TIMER',
          POINT_DEFLECTION: 'DEFLECTION',
          CREASE_REBOUND: 'REBOUND',
          BREAKAWAY: 'BREAKAWAY',
          FACEOFF_PLAY: 'FACEOFF_PLAY',
        };

        headline = `🚨 GÓL (${meta.title})! #${chosenSlot.template.number} ${chosenSlot.template.fullName}!`;
        detail = `${usedCardToken ? '★ Vynesená karta rozhodla! ' : ''}Překonal ${evalResult.opponentSlot.template.lastName}. Asistence: ${passerSlot.template.lastName}.`;

        this.pushEvent({
          period: moment.period,
          timeStr: moment.timeStr,
          teamSide: 'HOME',
          kind: 'GOAL',
          goalMethod: methodMap[moment.kind] ?? 'WRIST',
          isPowerPlay: moment.isPowerPlay,
          isClutch: moment.isClutch,
          headline,
          detail,
          duelBadge,
        });
      } else {
        this.ensureStatLine(this.awayTeam.goalie, 'AWAY').saves += 1;
        if (moment.kind === 'CREASE_REBOUND') {
          this.ensureStatLine(this.awayTeam.goalie, 'AWAY').reboundSaves += 1;
        }
        headline = `🧤 ZÁKROK! ${evalResult.opponentSlot.template.fullName} vychytal ${chosenSlot.template.lastName}!`;
        detail = `Velká šance (${meta.title}) — gólman soupeře vytáhl klíčový zákrok.`;

        this.pushEvent({
          period: moment.period,
          timeStr: moment.timeStr,
          teamSide: 'AWAY',
          kind: moment.kind === 'CREASE_REBOUND' ? 'REBOUND_SAVE' : 'SAVE',
          isPowerPlay: moment.isPowerPlay,
          isClutch: moment.isClutch,
          headline,
          detail,
          duelBadge,
        });
      }
    } else {
      // Defensive / Goalie Stand Scenario (SHOT_BLOCK, BOARD_HIT, POKE_DEFENSE, GOALIE_PK_STAND)
      if (userWonDuel) {
        if (moment.kind === 'SHOT_BLOCK') {
          this.homeStats.blockedShots += 1;
          this.ensureStatLine(chosenSlot, 'HOME').blocks += 1;
          headline = `🛡️ OBĚTAVÝ BLOK! #${chosenSlot.template.number} ${chosenSlot.template.fullName} lehl do dělovky!`;
          detail = `Zastavil ránu ${evalResult.opponentSlot.template.lastName} a odrazil puk mimo nebezpečí.`;
          this.pushEvent({
            period: moment.period,
            timeStr: moment.timeStr,
            teamSide: 'HOME',
            kind: 'BLOCK',
            isClutch: moment.isClutch,
            headline,
            detail,
            duelBadge,
          });
        } else if (moment.kind === 'BOARD_HIT') {
          this.homeStats.hits += 1;
          this.ensureStatLine(chosenSlot, 'HOME').hits += 1;
          headline = `💥 DRTIVÝ HIT! #${chosenSlot.template.number} ${chosenSlot.template.fullName} ovládl mantinel!`;
          detail = `Čistým bodyčekem odstavil ${evalResult.opponentSlot.template.lastName} a vybojoval puk pro náš tým.`;
          this.pushEvent({
            period: moment.period,
            timeStr: moment.timeStr,
            teamSide: 'HOME',
            kind: 'HIT',
            isClutch: moment.isClutch,
            headline,
            detail,
            duelBadge,
          });
        } else if (moment.kind === 'POKE_DEFENSE') {
          headline = `⚡ ČISTÉ VYPÍCHNUTÍ! #${chosenSlot.template.number} ${chosenSlot.template.fullName} zastavil průnik!`;
          detail = `Skvělou prací holí obral unikajícího ${evalResult.opponentSlot.template.lastName} bez faulu.`;
          this.pushEvent({
            period: moment.period,
            timeStr: moment.timeStr,
            teamSide: 'HOME',
            kind: 'BLOCK',
            isClutch: moment.isClutch,
            headline,
            detail,
            duelBadge,
          });
        } else {
          // GOALIE_PK_STAND win
          this.awayStats.shots += 1;
          this.ensureStatLine(evalResult.opponentSlot, 'AWAY').shots += 1;
          this.ensureStatLine(this.homeTeam.goalie, 'HOME').shotsAgainst += 1;
          this.ensureStatLine(this.homeTeam.goalie, 'HOME').saves += 1;
          this.ensureStatLine(this.homeTeam.goalie, 'HOME').reboundSaves += 1;
          headline = `🧤 HEROICKÝ ZÁKROK V OSLABENÍ! ${this.homeTeam.goalie.template.fullName}!`;
          detail = `Bleskovým přesunem od tyče k tyči ukradl jasný gól ${evalResult.opponentSlot.template.lastName}!`;
          this.pushEvent({
            period: moment.period,
            timeStr: moment.timeStr,
            teamSide: 'HOME',
            kind: 'REBOUND_SAVE',
            isPowerPlay: true,
            isClutch: moment.isClutch,
            headline,
            detail,
            duelBadge,
          });
        }
      } else {
        // User lost defensive duel -> opponent gets dangerous shot on goal (68% results in AI goal, 32% goalie bails them out unless GOALIE_PK_STAND)
        this.awayStats.shots += 1;
        this.ensureStatLine(evalResult.opponentSlot, 'AWAY').shots += 1;
        this.ensureStatLine(this.homeTeam.goalie, 'HOME').shotsAgainst += 1;

        const aiScoresOnBreak = moment.kind === 'GOALIE_PK_STAND' ? true : Math.random() < 0.72;
        if (aiScoresOnBreak) {
          goalScoredBy = 'AWAY';
          this.awayStats.goals += 1;
          this.awayStats.periodGoals[pIdx] += 1;
          if (moment.isPowerPlay) this.awayStats.powerPlayGoals += 1;
          this.ensureStatLine(evalResult.opponentSlot, 'AWAY').goals += 1;
          this.ensureStatLine(aLine.c, 'AWAY').assists +=
            aLine.c.template.id !== evalResult.opponentSlot.template.id ? 1 : 0;

          headline = `🚨 GÓL SOUPEŘE! ${evalResult.opponentSlot.template.fullName} (${this.awayTeam.shortCode}) skóruje!`;
          detail = `Soupeř přetlačil naši obranu (${meta.title}) a nekompromisně zakončil.`;
          this.pushEvent({
            period: moment.period,
            timeStr: moment.timeStr,
            teamSide: 'AWAY',
            kind: 'GOAL',
            goalMethod: moment.kind === 'GOALIE_PK_STAND' ? 'ONE_TIMER' : 'WRIST',
            isPowerPlay: moment.isPowerPlay,
            isClutch: moment.isClutch,
            headline,
            detail,
            duelBadge,
          });
        } else {
          // Goalie saved the day after defensive lapse — keep goalScoredBy null so 2D shows save!
          this.ensureStatLine(this.homeTeam.goalie, 'HOME').saves += 1;
          headline = `🧤 ${this.homeTeam.goalie.template.lastName} zachránil obranu po průniku ${evalResult.opponentSlot.template.lastName}!`;
          detail = `Obránce nestihl zakročit, ale náš gólman vytáhl pohotový beton.`;
          this.pushEvent({
            period: moment.period,
            timeStr: moment.timeStr,
            teamSide: 'HOME',
            kind: 'SAVE',
            isClutch: moment.isClutch,
            headline,
            detail,
            duelBadge,
          });
        }
      }
    }

    return {
      moment,
      usedCardToken,
      evalResult,
      userWonDuel,
      goalScoredBy,
      passerSlot,
      pointShooterSlot,
      headline,
      detail,
      duelBadge,
    };
  }

  public recordPeriodEnd(period: 1 | 2 | 3) {
    for (const l of this.homeTeam.lines) l.energy = Math.min(100, l.energy + 22);
    for (const l of this.awayTeam.lines) l.energy = Math.min(100, l.energy + 22);
    this.pushEvent({
      period,
      timeStr: '20:00',
      teamSide: this.homeStats.goals >= this.awayStats.goals ? 'HOME' : 'AWAY',
      kind: 'PERIOD_END',
      headline: `Konec ${period}. třetiny — stav ${this.homeStats.goals}:${this.awayStats.goals}`,
      detail: `Střely ${this.homeStats.shots}:${this.awayStats.shots} · Buly ${this.homeStats.faceoffsWon}:${this.awayStats.faceoffsWon} · Hity ${this.homeStats.hits}:${this.awayStats.hits}`,
    });
  }

  public getTopShootoutOrder(side: 'HOME' | 'AWAY'): MatchRosterSlot[] {
    const team = side === 'HOME' ? this.homeTeam : this.awayTeam;
    const map = new Map<string, MatchRosterSlot>();
    for (const l of team.lines) {
      for (const s of [l.lw, l.c, l.rw, l.ld, l.rd]) {
        if (!map.has(s.template.id)) map.set(s.template.id, s);
      }
    }
    return [...map.values()].sort((a, b) => {
      const ea = getEffectiveSkaterSubAttributes(a.template, a.instance, { isClutchMoment: true });
      const eb = getEffectiveSkaterSubAttributes(b.template, b.instance, { isClutchMoment: true });
      return 0.5 * eb.kli + 0.35 * eb.zap + 0.15 * eb.clu - (0.5 * ea.kli + 0.35 * ea.zap + 0.15 * ea.clu);
    });
  }

  public evaluateShootoutAttempt(
    shooter: MatchRosterSlot,
    goalie: MatchRosterSlot
  ): { isGoal: boolean; shooterScore: number; goalieScore: number; probPct: number } {
    const sEff = getEffectiveSkaterSubAttributes(shooter.template, shooter.instance, {
      isClutchMoment: true,
    });
    const gEff = getEffectiveGoalieSubAttributes(goalie.template, goalie.instance, {
      isClutchMoment: true,
    });
    const sVal = Math.round(0.5 * sEff.kli + 0.35 * sEff.zap + 0.15 * sEff.clu);
    const gVal = Math.round(0.5 * gEff.uni + 0.25 * gEff.hpk + 0.25 * gEff.gclu);
    const duel = resolveLogisticDuel(sVal, gVal, 0.08, -0.45, sEff.kon);
    return {
      isGoal: duel.success,
      shooterScore: sVal,
      goalieScore: gVal,
      probPct: Math.min(88, Math.max(18, Math.round(duel.prob * 100))),
    };
  }

  public finalizeShootoutWinner(
    winSide: 'HOME' | 'AWAY',
    decidingShooter: MatchRosterSlot,
    homeSoGoals: number,
    awaySoGoals: number
  ) {
    this.wentToOvertime = true;
    this.wentToShootout = true;
    const st = winSide === 'HOME' ? this.homeStats : this.awayStats;
    st.goals += 1;
    st.periodGoals[3] += 1;
    this.ensureStatLine(decidingShooter, winSide).goals += 1;

    this.pushEvent({
      period: 5,
      timeStr: 'SN',
      teamSide: winSide,
      kind: 'SHOOTOUT',
      goalMethod: 'SHOOTOUT',
      isClutch: true,
      headline: `ROZHODUJÍCÍ NÁJEZD! ${decidingShooter.template.fullName} rozhodl sérii (${homeSoGoals}:${awaySoGoals})!`,
      detail: `Vítězný bod v samostatných nájezdech získává ${
        winSide === 'HOME' ? this.homeTeam.shortCode : this.awayTeam.shortCode
      }.`,
      duelBadge: `Nájezdy ${homeSoGoals}:${awaySoGoals}`,
    });
  }

  public buildFinalResult(): MatchSimulationResult {
    const winner: 'HOME' | 'AWAY' =
      this.homeStats.goals >= this.awayStats.goals ? 'HOME' : 'AWAY';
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
    };
  }
}
