import { MatchLengthMode, MatchOutcomeType, TestCupProgress } from '../types/game';

export interface TestCupRound {
  roundNumber: number;
  clubId: string;
  targetOvr: number;
  rawOvr: number;
  label: string;
}

export const TEST_CUP_10_CONFIG = {
  id: 'test-cup-10' as const,
  name: 'TEST CUP 10',
  subtitle: '10 soupeřů od nejlehčího po nejtěžší · Globální žebříček',
  starterBonusCoins: 250,
  lengthMode: 'STANDARD' as MatchLengthMode,
  /**
   * Výjimka pouze pro tuto testovací sezónu TEST CUP 10.
   * PRAVIDLO PRO KAŽDÝ DALŠÍ NOVÝ EVENT: allowQuickSim musí být false —
   * rychlá simulace zápasu je povolena pouze pro exhibici, v eventech se musí odehrát běžně.
   */
  allowQuickSim: true,
  rewards: {
    regWin: 60,
    otWin: 50,
    otLoss: 40,
    regLoss: 20,
  },
  points: {
    regWin: 3,
    otWin: 2,
    otLoss: 1,
    regLoss: 0,
  },
  rounds: [
    { roundNumber: 1, clubId: 'fdt', targetOvr: 74, rawOvr: 78.4, label: 'Rozehřátí' },
    { roundNumber: 2, clubId: 'bsm', targetOvr: 75, rawOvr: 78.5, label: 'První test' },
    { roundNumber: 3, clubId: 'hkd', targetOvr: 76, rawOvr: 78.5, label: 'Vyrovnaný duel' },
    { roundNumber: 4, clubId: 'lsm', targetOvr: 77, rawOvr: 78.6, label: 'Stoupající tempo' },
    { roundNumber: 5, clubId: 'ocm', targetOvr: 78, rawOvr: 78.8, label: 'Polovina turnaje' },
    { roundNumber: 6, clubId: 'slv', targetOvr: 79, rawOvr: 79.0, label: 'Ligová prověrka' },
    { roundNumber: 7, clubId: 'rvb', targetOvr: 80, rawOvr: 79.3, label: 'Těžká váha' },
    { roundNumber: 8, clubId: 'ctc', targetOvr: 81, rawOvr: 79.5, label: 'Čtvrtfinále síly' },
    { roundNumber: 9, clubId: 'sbp', targetOvr: 82, rawOvr: 79.7, label: 'Semifinálový tlak' },
    { roundNumber: 10, clubId: 'gbs', targetOvr: 84, rawOvr: 80.2, label: 'Finále poháru' },
  ] as TestCupRound[],
};

export interface EvaluatedEventOutcome {
  outcomeType: MatchOutcomeType;
  coinReward: number;
  pointsEarned: number;
  label: string;
}

export function evaluateEventOutcome(
  won: boolean,
  wentToOvertime: boolean,
  wentToShootout: boolean
): EvaluatedEventOutcome {
  const isOtOrSo = wentToOvertime || wentToShootout;
  if (won && !isOtOrSo) {
    return {
      outcomeType: 'REG_WIN',
      coinReward: TEST_CUP_10_CONFIG.rewards.regWin,
      pointsEarned: TEST_CUP_10_CONFIG.points.regWin,
      label: 'Výhra',
    };
  }
  if (won && isOtOrSo) {
    return {
      outcomeType: 'OT_WIN',
      coinReward: TEST_CUP_10_CONFIG.rewards.otWin,
      pointsEarned: TEST_CUP_10_CONFIG.points.otWin,
      label: wentToShootout ? 'Výhra SN' : 'Výhra PP',
    };
  }
  if (!won && isOtOrSo) {
    return {
      outcomeType: 'OT_LOSS',
      coinReward: TEST_CUP_10_CONFIG.rewards.otLoss,
      pointsEarned: TEST_CUP_10_CONFIG.points.otLoss,
      label: wentToShootout ? 'Remíza / Prohra SN' : 'Remíza / Prohra PP',
    };
  }
  return {
    outcomeType: 'REG_LOSS',
    coinReward: TEST_CUP_10_CONFIG.rewards.regLoss,
    pointsEarned: TEST_CUP_10_CONFIG.points.regLoss,
    label: 'Prohra',
  };
}

export function createEmptyTestCupProgress(): TestCupProgress {
  return {
    eventId: 'test-cup-10',
    starterBonusClaimed: false,
    completedRounds: [],
    gamesPlayed: 0,
    regWins: 0,
    otWins: 0,
    otLosses: 0,
    regLosses: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    points: 0,
  };
}

export function getNextTestCupRound(progress?: TestCupProgress): TestCupRound | null {
  const done = new Set(progress?.completedRounds ?? []);
  return TEST_CUP_10_CONFIG.rounds.find((r) => !done.has(r.roundNumber)) ?? null;
}

export function getUpcomingTestCupRounds(progress?: TestCupProgress): TestCupRound[] {
  const done = new Set(progress?.completedRounds ?? []);
  return TEST_CUP_10_CONFIG.rounds.filter((r) => !done.has(r.roundNumber));
}
