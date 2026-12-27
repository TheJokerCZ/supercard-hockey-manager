import type { EconomyLedgerEntry, EconomyLedgerKind, UserClubProfile } from '../types/game';

export const PROFILE_STORAGE_KEY = 'iceclash_profile_v1';
export const SNAPSHOTS_STORAGE_KEY = 'iceclash_snapshots_v1';
export const MAX_RECOVERY_SNAPSHOTS = 4;
export const MAX_LEDGER_ENTRIES = 50;

export interface RecoverySnapshot {
  id: string;
  createdAt: number;
  reason: string;
  clubName: string;
  shortCode: string;
  coins: number;
  cardsCount: number;
  matchesCount: number;
  profile: UserClubProfile;
}

export interface SanityRegressionAlert {
  reasons: string[];
  baselineProfile: UserClubProfile;
  candidateProfile: UserClubProfile;
}

const VALID_LEDGER_KINDS = new Set<EconomyLedgerKind>([
  'CLUB_CREATED',
  'PACK_OPENED',
  'MATCH_REWARD',
  'STARTER_BONUS',
  'DEV_GRANT',
  'SNAPSHOT_RESTORED',
  'JSON_IMPORT',
]);

export function compactProfileForSnapshot(profile: UserClubProfile): UserClubProfile {
  const clean = JSON.parse(JSON.stringify(profile)) as UserClubProfile;
  clean.matchHistory = [];

  if (Array.isArray(clean.exhibitionHistory)) {
    for (const entry of clean.exhibitionHistory) {
      delete entry.keyEvents;
      delete entry.playerBoxScore;
    }
  }
  if (Array.isArray(clean.eventHistory)) {
    for (const entry of clean.eventHistory) {
      delete entry.keyEvents;
      delete entry.playerBoxScore;
    }
  }
  return clean;
}

export function loadRecoverySnapshots(): RecoverySnapshot[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SNAPSHOTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is RecoverySnapshot => {
        if (!item || typeof item !== 'object') return false;
        const s = item as Partial<RecoverySnapshot>;
        return (
          typeof s.id === 'string' &&
          typeof s.createdAt === 'number' &&
          typeof s.reason === 'string' &&
          Boolean(s.profile) &&
          typeof s.profile === 'object'
        );
      })
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, MAX_RECOVERY_SNAPSHOTS);
  } catch {
    return [];
  }
}

export function saveRecoverySnapshot(
  profile: UserClubProfile,
  reason: string
): RecoverySnapshot[] {
  if (typeof window === 'undefined') return [];
  const existing = loadRecoverySnapshots();
  const now = Date.now();
  const coins = Math.max(0, Math.round(Number(profile.coins) || 0));
  const cardsCount = Array.isArray(profile.collection) ? profile.collection.length : 0;
  const matchesCount =
    Math.max(0, Math.round(Number(profile.wins) || 0)) +
    Math.max(0, Math.round(Number(profile.losses) || 0));

  const top = existing[0];
  if (
    top &&
    top.coins === coins &&
    top.cardsCount === cardsCount &&
    top.matchesCount === matchesCount &&
    top.reason === reason &&
    now - top.createdAt < 5000
  ) {
    return existing;
  }

  let compact: UserClubProfile;
  try {
    compact = compactProfileForSnapshot(profile);
  } catch {
    return existing;
  }

  const snapshot: RecoverySnapshot = {
    id: `snap-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: now,
    reason,
    clubName: String(profile.clubName || 'HC Klub').slice(0, 40),
    shortCode: String(profile.shortCode || 'PIL').slice(0, 3),
    coins,
    cardsCount,
    matchesCount,
    profile: compact,
  };

  const next = [snapshot, ...existing].slice(0, MAX_RECOVERY_SNAPSHOTS);
  try {
    localStorage.setItem(SNAPSHOTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Retry with fewer snapshots if quota is tight
    const trimmed = next.slice(0, 2);
    try {
      localStorage.setItem(SNAPSHOTS_STORAGE_KEY, JSON.stringify(trimmed));
      return trimmed;
    } catch {
      return existing;
    }
  }
  return next;
}

export function clearRecoverySnapshots(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(SNAPSHOTS_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function appendLedgerEntry(
  existing: EconomyLedgerEntry[] | undefined,
  entry: Omit<EconomyLedgerEntry, 'id' | 'at'> & { at?: number }
): EconomyLedgerEntry[] {
  const at = entry.at ?? Date.now();
  const nextEntry: EconomyLedgerEntry = {
    id: `tx-${at.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    at,
    kind: entry.kind,
    deltaCoins: Math.round(Number(entry.deltaCoins) || 0),
    balanceAfter: Math.max(0, Math.round(Number(entry.balanceAfter) || 0)),
    cardsDelta: Math.round(Number(entry.cardsDelta) || 0),
    totalCardsAfter: Math.max(0, Math.round(Number(entry.totalCardsAfter) || 0)),
    label: String(entry.label || '').slice(0, 100),
  };
  const base = Array.isArray(existing) ? existing : [];
  return [nextEntry, ...base].slice(0, MAX_LEDGER_ENTRIES);
}

export function normalizeLedger(raw: unknown): EconomyLedgerEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is EconomyLedgerEntry => {
      if (!item || typeof item !== 'object') return false;
      const e = item as Partial<EconomyLedgerEntry>;
      return (
        typeof e.id === 'string' &&
        typeof e.at === 'number' &&
        typeof e.kind === 'string' &&
        VALID_LEDGER_KINDS.has(e.kind as EconomyLedgerKind) &&
        typeof e.label === 'string'
      );
    })
    .map((e) => ({
      id: e.id,
      at: Math.round(e.at),
      kind: e.kind,
      deltaCoins: Math.round(Number(e.deltaCoins) || 0),
      balanceAfter: Math.max(0, Math.round(Number(e.balanceAfter) || 0)),
      cardsDelta: Math.round(Number(e.cardsDelta) || 0),
      totalCardsAfter: Math.max(0, Math.round(Number(e.totalCardsAfter) || 0)),
      label: e.label.slice(0, 100),
    }))
    .slice(0, MAX_LEDGER_ENTRIES);
}

export function evaluateProfileRegression(
  baseline: UserClubProfile,
  candidate: UserClubProfile
): SanityRegressionAlert | null {
  const reasons: string[] = [];
  const baseCards = Array.isArray(baseline.collection) ? baseline.collection.length : 0;
  const candCards = Array.isArray(candidate.collection) ? candidate.collection.length : 0;
  if (candCards < baseCards) {
    reasons.push(`Počet karet klesl z ${baseCards} na ${candCards}`);
  }

  const baseMatches =
    Math.max(0, Number(baseline.wins) || 0) + Math.max(0, Number(baseline.losses) || 0);
  const candMatches =
    Math.max(0, Number(candidate.wins) || 0) + Math.max(0, Number(candidate.losses) || 0);
  if (candMatches < baseMatches) {
    reasons.push(`Počet odehraných zápasů klesl z ${baseMatches} na ${candMatches}`);
  }

  const baseCupGames = Math.max(0, Number(baseline.testCup10?.gamesPlayed) || 0);
  const candCupGames = Math.max(0, Number(candidate.testCup10?.gamesPlayed) || 0);
  if (candCupGames < baseCupGames) {
    reasons.push(`Odehrané zápasy TEST CUP 10 klesly z ${baseCupGames} na ${candCupGames}`);
  }

  if (reasons.length === 0) return null;
  return {
    reasons,
    baselineProfile: baseline,
    candidateProfile: candidate,
  };
}

export function buildDiagnosticReport(opts: { error?: Error | null; extraNote?: string } = {}): string {
  const appVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'unknown';
  const buildId = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'unknown';
  const builtAt = typeof __APP_BUILD_TIME__ !== 'undefined' ? __APP_BUILD_TIME__ : 'unknown';

  let profileSummary: Record<string, unknown> | null = null;
  let snapshotsCount = 0;

  if (typeof window !== 'undefined') {
    snapshotsCount = loadRecoverySnapshots().length;
    try {
      const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<UserClubProfile>;
        profileSummary = {
          clubName: parsed.clubName ?? null,
          shortCode: parsed.shortCode ?? null,
          coins: parsed.coins ?? null,
          wins: parsed.wins ?? null,
          losses: parsed.losses ?? null,
          packsOpened: parsed.packsOpened ?? null,
          cardsCount: Array.isArray(parsed.collection) ? parsed.collection.length : null,
          testCupGames: parsed.testCup10?.gamesPlayed ?? 0,
          updatedAt: parsed.updatedAt ? new Date(parsed.updatedAt).toISOString() : null,
          schemaVersion: parsed.schemaVersion ?? null,
          recentLedger: Array.isArray(parsed.economyLedger)
            ? parsed.economyLedger.slice(0, 10)
            : [],
        };
      }
    } catch {
      profileSummary = { parseError: true };
    }
  }

  return JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      app: { version: appVersion, buildId, builtAt },
      device: {
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
        onLine: typeof navigator !== 'undefined' ? navigator.onLine : null,
        url: typeof window !== 'undefined' ? window.location.href : 'unknown',
      },
      snapshotsCount,
      profileSummary,
      ...(opts.extraNote ? { note: opts.extraNote } : {}),
      ...(opts.error
        ? {
            error: {
              name: opts.error.name,
              message: opts.error.message,
              stack: opts.error.stack ?? null,
            },
          }
        : {}),
    },
    null,
    2
  );
}
