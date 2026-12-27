export type Position = 'F' | 'D' | 'G';
export type SlotCode = 'LW' | 'C' | 'RW' | 'LD' | 'RD' | 'G';

export type CardRarity =
  | 'BRONZE'
  | 'SILVER'
  | 'GOLD'
  | 'EMERALD'
  | 'RUBY'
  | 'DIAMOND'
  | 'LEGEND';

export type PlayerRole =
  | 'SNIPER'
  | 'PLAYMAKER'
  | 'POWER_FORWARD'
  | 'TWO_WAY'
  | 'OFFENSIVE_D'
  | 'SHUTDOWN_D'
  | 'ENFORCER_D'
  | 'REFLEX_G'
  | 'POSITIONAL_G'
  | 'HYBRID_G';

export type CrestArchetype =
  | 'kodiaks'
  | 'blades'
  | 'motors'
  | 'pumas'
  | 'nationals'
  | 'centurions'
  | 'storm'
  | 'oaks'
  | 'cyclones'
  | 'cannons'
  | 'demons'
  | 'tides'
  | 'marshals'
  | 'aviators'
  | 'emperors'
  | 'federals'
  | 'ravens'
  | 'blizzard'
  | 'comets'
  | 'frontier'
  | 'prowlers'
  | 'rhythm'
  | 'mastodons'
  | 'pilots'
  | 'mallards'
  | 'blaze'
  | 'drillers'
  | 'crowns'
  | 'makos'
  | 'leviathans'
  | 'orcas'
  | 'paladins';

export type Conference = 'Eastern' | 'Western';
export type Division = 'Atlantic' | 'Boreal' | 'Continental' | 'Pacific';

export const TOTAL_JERSEY_PATTERNS = 32;

export interface ClubTeam {
  id: string;
  code: string;
  city: string;
  name: string;
  fullName: string;
  conference: Conference;
  division: Division;
  primaryColor: string;
  secondaryColor: string;
  accentColor?: string;
  crest: CrestArchetype;
  jerseyPattern: number;
  foundedYear: number;
  titles: number;
}

export interface SkaterAttributes {
  sho: number; // Střela (legacy base anchor)
  pas: number; // Přihrávka
  def: number; // Obrana
  phy: number; // Fyzická hra
  dek: number; // Kličky / Technika
  spd: number; // Rychlost
}

export interface GoalieAttributes {
  ref: number; // Reflexy (legacy base anchor)
  glo: number; // Lapačka
  pos: number; // Poziční hra
  bre: number; // Nájezdy
  but: number; // Rozklek
  vis: number; // Přehled
}

/**
 * 24 detailních sub-atributů hráče v poli (Útočník F i Obránce D),
 * rozdělených po 4 do 6 hlavních pilířů na přední straně karty (BRU, STŘ, KRE, OBR, FYZ, IQ).
 */
export interface SkaterSubAttributes {
  // 1. BRU — Bruslení
  ryc: number; // Maximální rychlost
  zry: number; // Zrychlení (první kroky)
  agi: number; // Obratnost a změna směru
  rov: number; // Rovnováha a stabilita
  // 2. STŘ — Střelba a zakončení
  zap: number; // Střela zápěstím / švihem
  nap: number; // Golfák a střela z první
  tec: number; // Tečování a dorážka v brankovišti
  unik: number; // Samostatný únik a nájezdy (1 na 0)
  // 3. KRE — Kreativita a hokejka
  pas: number; // Přihrávka a přehled
  roz: number; // Rozehrávka (první pas z pásma)
  kli: number; // Kličky a kontrola puku
  vha: number; // Vhazování (buly)
  // 4. OBR — Obranná hra
  poz: number; // Poziční obrana a čtení hry
  vyp: number; // Vypichování holí
  blk: number; // Blokování střel
  for: number; // Napadání (forčeking a backčeking)
  // 5. FYZ — Fyzická hra
  hit: number; // Bodyčeky (srážky)
  sil: number; // Síla před brankou (clona vs. vyčištění brankoviště)
  odv: number; // Boj o volný puk (50/50 souboje)
  vyd: number; // Výdrž a kondice
  // 6. IQ — Hokejové IQ a psychika
  vyb: number; // Ofenzivní výběr místa
  dis: number; // Disciplína (odolnost proti faulům)
  clu: number; // Klid v závěru (Clutch)
  kon: number; // Konzistence (stabilita výkonu)
}

/**
 * 18 detailních sub-atributů brankáře (G),
 * rozdělených po 3 do 6 hlavních pilířů na přední straně karty (REF, POZ, KNT, PŘE, NÁJ, MNT).
 */
export interface GoalieSubAttributes {
  // 1. REF — Reflexy
  lap: number; // Lapačka (vršek + přerušení hry)
  vyr: number; // Vyrážečka (strana)
  bet: number; // Betony (spodek a mezírka)
  // 2. POZ — Poziční hra
  uhl: number; // Vykrývání úhlů
  pres: number; // Boční přesun tyč–tyč (proti one-timerům)
  hlo: number; // Hloubka v brankovišti
  // 3. KNT — Kontrola dorážek
  tlu: number; // Tlumení střel / přikrytí puku
  sme: number; // Směrování vyražených puků do rohu
  dru: number; // Druhý zákrok v pádu (přímo proti tečování a dorážkám TEČ)
  // 4. PŘE — Přehled v provozu
  clo: number; // Čtení přes clonu
  rte: number; // Reakce na teč ve vzduchu
  tlk: number; // Odolnost v závaru v brankovišti
  // 5. NÁJ — 1 na 1 a atletika
  uni: number; // Samostatné úniky a nájezdy
  hpk: number; // Vypíchnutí holí v úniku
  zak: number; // Akrobatický zákrok (zoufalka)
  // 6. MNT — Hůl a psychika
  hul: number; // Rozehrávka holí za brankou
  gclu: number; // Klid v závěru (Clutch)
  odl: number; // Psychická odolnost a výdrž
}

export type SkaterPillarKey = 'bru' | 'str' | 'kre' | 'obr' | 'fyz' | 'iq';
export type GoaliePillarKey = 'ref' | 'poz' | 'knt' | 'pre' | 'naj' | 'mnt';
export type PillarKey = SkaterPillarKey | GoaliePillarKey;

export type SkaterPillarRatings = Record<SkaterPillarKey, number>;
export type GoaliePillarRatings = Record<GoaliePillarKey, number>;

export type SkaterSubStatKey = keyof SkaterSubAttributes;
export type GoalieSubStatKey = keyof GoalieSubAttributes;
export type SubStatKey = SkaterSubStatKey | GoalieSubStatKey;

export type StatKey = keyof SkaterAttributes | keyof GoalieAttributes;

export interface SpecialAbility {
  id: string;
  name: string;
  description: string;
  statKey: StatKey;
  subStatKeys?: SubStatKey[];
  boost: number;
}

export interface PlayerTemplate {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  clubId: string;
  number: number;
  position: Position;
  slot: SlotCode;
  defaultLine: 1 | 2 | 3 | 4;
  goalieRole?: 'Starter' | 'Backup';
  hand: 'L' | 'R';
  nation: string;
  role: PlayerRole;
  baseOvr: number;
  salaryCapHit: number;
  skaterStats?: SkaterAttributes;
  goalieStats?: GoalieAttributes;
  skaterSubStats?: Partial<SkaterSubAttributes>;
  goalieSubStats?: Partial<GoalieSubAttributes>;
  ability?: SpecialAbility;
}

export interface PlayerCareerStats {
  gamesPlayed: number;
  goals: number;
  assists: number;
  plusMinus: number;
  shots: number;
  shotsWide: number;
  postsHit: number;
  ppGoals: number;
  shGoals: number;
  gwGoals: number;
  hits: number;
  blocks: number;
  pim: number;
  faceoffsWon: number;
  faceoffsTaken: number;
  toiSec: number;
  shifts: number;
  duelsWon: number;
  duelsPlayed: number;
  starsCount: number;
  // Goalie metrics
  goalieSec: number;
  wins: number;
  losses: number;
  saves: number;
  shotsAgainst: number;
  goalsAgainst: number;
  shutouts: number;
  reboundSaves: number;
  shootoutSaves: number;
  shootoutShotsAgainst: number;
}

export function createEmptyCareerStats(): PlayerCareerStats {
  return {
    gamesPlayed: 0,
    goals: 0,
    assists: 0,
    plusMinus: 0,
    shots: 0,
    shotsWide: 0,
    postsHit: 0,
    ppGoals: 0,
    shGoals: 0,
    gwGoals: 0,
    hits: 0,
    blocks: 0,
    pim: 0,
    faceoffsWon: 0,
    faceoffsTaken: 0,
    toiSec: 0,
    shifts: 0,
    duelsWon: 0,
    duelsPlayed: 0,
    starsCount: 0,
    goalieSec: 0,
    wins: 0,
    losses: 0,
    saves: 0,
    shotsAgainst: 0,
    goalsAgainst: 0,
    shutouts: 0,
    reboundSaves: 0,
    shootoutSaves: 0,
    shootoutShotsAgainst: 0,
  };
}

export type PlayerHealthStatus = 'HEALTHY' | 'SHAKEN' | 'INJURED' | 'SUSPENDED';

export interface PlayerConditionState {
  status: PlayerHealthStatus;
  gamesRemaining: number;
  note?: string;
}

export function getXpRequiredForNextLevel(level: number): number {
  return 55 + (Math.max(1, level) - 1) * 35;
}

export interface OwnedCardInstance {
  instanceId: string;
  templateId: string;
  level: number; // 1..10 normal, 1..15 PRO
  xp: number;
  isPro: boolean;
  acquiredAt: number;
  careerStats?: PlayerCareerStats;
  condition?: PlayerConditionState;
}

export interface PowerPlayUnit {
  f1: string | null;
  f2: string | null;
  f3: string | null;
  f4: string | null;
  d1: string | null;
}

export interface PenaltyKillUnit {
  f1: string | null;
  f2: string | null;
  d1: string | null;
  d2: string | null;
}

export interface OvertimeUnit {
  f1: string | null;
  f2: string | null;
  d1: string | null;
}

export interface SpecialTeamsSetup {
  pp1: PowerPlayUnit;
  pp2: PowerPlayUnit;
  pk1: PenaltyKillUnit;
  pk2: PenaltyKillUnit;
  ot1: OvertimeUnit;
  ot2: OvertimeUnit;
  shootoutOrder: [string | null, string | null, string | null, string | null, string | null];
}

export interface CaptaincySetup {
  captainId: string | null;
  alternate1Id: string | null;
  alternate2Id: string | null;
}

export type MatchLengthMode = 'QUICK' | 'STANDARD' | 'FULL';
export type TacticalRiskMode = 'CAUTIOUS' | 'BALANCED' | 'HIGH_PRESSURE';
export type TacticalShootingMode = 'SHOOT_OFTEN' | 'MIXED' | 'PATIENT_COMBO';
export type TacticalPhysicalMode = 'DISCIPLINED' | 'NORMAL' | 'HEAVY_HITS';
export type TacticalRotationMode = 'STARS_HEAVY' | 'BALANCED_LINES' | 'FOUR_LINES_FRESH';

export interface MatchTacticsState {
  risk: TacticalRiskMode;
  shooting: TacticalShootingMode;
  physical: TacticalPhysicalMode;
  rotation: TacticalRotationMode;
}

export const DEFAULT_MATCH_TACTICS: MatchTacticsState = {
  risk: 'BALANCED',
  shooting: 'MIXED',
  physical: 'NORMAL',
  rotation: 'BALANCED_LINES',
};

export type MatchCategory = 'EVENT' | 'EXHIBITION';

export type MatchOutcomeType = 'REG_WIN' | 'OT_WIN' | 'OT_LOSS' | 'REG_LOSS';

export interface SavedMatchStar {
  playerId: string;
  fullName: string;
  teamSide: 'HOME' | 'AWAY';
  position: Position;
  slot: SlotCode;
  goals: number;
  assists: number;
  shots: number;
  hits: number;
  blocks: number;
  saves: number;
  shotsAgainst: number;
  plusMinus: number;
}

export interface SavedMatchPlayerStat {
  playerId: string;
  fullName: string;
  teamSide: 'HOME' | 'AWAY';
  position: Position;
  slot: SlotCode;
  goals: number;
  assists: number;
  plusMinus: number;
  shots: number;
  hits: number;
  blocks: number;
  pim: number;
  toiSec: number;
  saves: number;
  shotsAgainst: number;
  goalsAgainst: number;
}

export type SavedMatchEventKind =
  | 'GOAL'
  | 'PENALTY'
  | 'POST_HIT'
  | 'INJURY'
  | 'GOALIE_CHANGE'
  | 'GOALIE_PULL'
  | 'TIMEOUT'
  | 'SHOOTOUT'
  | 'PERIOD_END';

export interface SavedMatchEvent {
  id: string;
  period: 1 | 2 | 3 | 4 | 5;
  timeStr: string;
  cumTimeStr?: string;
  teamSide: 'HOME' | 'AWAY';
  kind: SavedMatchEventKind;
  strengthBadge?: string;
  isPowerPlay?: boolean;
  isShortHanded?: boolean;
  isEmptyNet?: boolean;
  isComboMoment?: boolean;
  headline: string;
  detail: string;
  duelBadge?: string;
  homeScore: number;
  awayScore: number;
}

export interface SavedTeamBoxScore {
  goals: number;
  periodGoals: [number, number, number, number];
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
  powerPlays: number;
  powerPlayGoals: number;
  shortHandedGoals: number;
  emptyNetGoals: number;
  penaltyMinutes: number;
  periodPIM: [number, number, number, number];
}

export interface MatchHistoryEntry {
  id: string;
  playedAt: number;
  opponentClubId: string;
  opponentName: string;
  opponentCode: string;
  homeGoals: number;
  awayGoals: number;
  periodGoalsHome: [number, number, number, number];
  periodGoalsAway: [number, number, number, number];
  homeShots: number;
  awayShots: number;
  wentToOvertime: boolean;
  wentToShootout: boolean;
  won: boolean;
  coinReward: number;
  lengthMode: MatchLengthMode;
  threeStarNames: string[];
  category?: MatchCategory;
  eventId?: string;
  roundNumber?: number;
  opponentTargetOvr?: number;
  pointsEarned?: number;
  outcomeType?: MatchOutcomeType;
  homeBoxScore?: SavedTeamBoxScore;
  awayBoxScore?: SavedTeamBoxScore;
  threeStars?: SavedMatchStar[];
  keyEvents?: SavedMatchEvent[];
  playerBoxScore?: SavedMatchPlayerStat[];
}

export interface TestCupProgress {
  eventId: 'test-cup-10';
  starterBonusClaimed: boolean;
  startedAt?: number;
  completedAt?: number;
  completedRounds: number[];
  gamesPlayed: number;
  regWins: number;
  otWins: number;
  otLosses: number;
  regLosses: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
}

export interface LineFormation {
  lineNumber: 1 | 2 | 3 | 4;
  lw: string | null;
  c: string | null;
  rw: string | null;
  ld?: string | null;
  rd?: string | null;
}

export const PROFILE_SCHEMA_VERSION = 2;

export type EconomyLedgerKind =
  | 'CLUB_CREATED'
  | 'PACK_OPENED'
  | 'MATCH_REWARD'
  | 'STARTER_BONUS'
  | 'DEV_GRANT'
  | 'SNAPSHOT_RESTORED'
  | 'JSON_IMPORT';

export interface EconomyLedgerEntry {
  id: string;
  at: number;
  kind: EconomyLedgerKind;
  deltaCoins: number;
  balanceAfter: number;
  cardsDelta: number;
  totalCardsAfter: number;
  label: string;
}

export interface UserClubProfile {
  schemaVersion?: number;
  updatedAt?: number;
  ownerUid?: string;
  clubName: string;
  shortCode: string;
  primaryColor: string;
  secondaryColor: string;
  crest: CrestArchetype;
  jerseyPattern: number;
  goalHornId: string;
  coins: number;
  wins: number;
  losses: number;
  packsOpened: number;
  collection: OwnedCardInstance[];
  lines: [LineFormation, LineFormation, LineFormation, LineFormation];
  starterGoalieId: string | null;
  backupGoalieId: string | null;
  specialTeams?: SpecialTeamsSetup;
  captaincy?: CaptaincySetup;
  tactics?: MatchTacticsState;
  matchHistory?: MatchHistoryEntry[];
  eventHistory?: MatchHistoryEntry[];
  exhibitionHistory?: MatchHistoryEntry[];
  testCup10?: TestCupProgress;
  economyLedger?: EconomyLedgerEntry[];
}

export type AppTab = 'HOME' | 'LINEUP' | 'CARDS' | 'SHOP' | 'CLUB';

export const SALARY_CAP_MILLIONS = 82.5;

export function getRarityFromOvr(effectiveOvr: number): CardRarity {
  if (effectiveOvr >= 89) return 'LEGEND';
  if (effectiveOvr >= 85) return 'DIAMOND';
  if (effectiveOvr >= 83) return 'RUBY';
  if (effectiveOvr >= 81) return 'EMERALD';
  if (effectiveOvr >= 79) return 'GOLD';
  if (effectiveOvr >= 77) return 'SILVER';
  return 'BRONZE';
}

export interface RarityMeta {
  id: CardRarity;
  label: string;
  shortLabel: string;
  minOvr: number;
  maxOvr: number;
  accentHex: string;
  badgeBg: string;
  badgeText: string;
  barColor: string;
}

export const RARITY_ORDER: CardRarity[] = [
  'BRONZE',
  'SILVER',
  'GOLD',
  'EMERALD',
  'RUBY',
  'DIAMOND',
  'LEGEND',
];

export const RARITY_META: Record<CardRarity, RarityMeta> = {
  BRONZE: {
    id: 'BRONZE',
    label: 'Bronzová',
    shortLabel: 'BRONZ',
    minOvr: 70,
    maxOvr: 76,
    accentHex: '#CD7F42',
    badgeBg: 'bg-amber-900/50 border-amber-600/50',
    badgeText: 'text-amber-300',
    barColor: '#CD7F42',
  },
  SILVER: {
    id: 'SILVER',
    label: 'Stříbrná',
    shortLabel: 'STŘÍBRO',
    minOvr: 77,
    maxOvr: 78,
    accentHex: '#CBD5E1',
    badgeBg: 'bg-slate-600/40 border-slate-300/40',
    badgeText: 'text-slate-100',
    barColor: '#CBD5E1',
  },
  GOLD: {
    id: 'GOLD',
    label: 'Zlatá',
    shortLabel: 'ZLATO',
    minOvr: 79,
    maxOvr: 80,
    accentHex: '#F59E0B',
    badgeBg: 'bg-yellow-500/20 border-yellow-400/50',
    badgeText: 'text-yellow-300',
    barColor: '#FBBF24',
  },
  EMERALD: {
    id: 'EMERALD',
    label: 'Smaragdová',
    shortLabel: 'SMARAGD',
    minOvr: 81,
    maxOvr: 82,
    accentHex: '#10B981',
    badgeBg: 'bg-emerald-500/20 border-emerald-400/50',
    badgeText: 'text-emerald-300',
    barColor: '#10B981',
  },
  RUBY: {
    id: 'RUBY',
    label: 'Rubínová',
    shortLabel: 'RUBÍN',
    minOvr: 83,
    maxOvr: 84,
    accentHex: '#F43F5E',
    badgeBg: 'bg-rose-500/20 border-rose-400/50',
    badgeText: 'text-rose-300',
    barColor: '#FB7185',
  },
  DIAMOND: {
    id: 'DIAMOND',
    label: 'Diamantová',
    shortLabel: 'DIAMANT',
    minOvr: 85,
    maxOvr: 88,
    accentHex: '#38BDF8',
    badgeBg: 'bg-sky-500/20 border-sky-300/60',
    badgeText: 'text-sky-200',
    barColor: '#38BDF8',
  },
  LEGEND: {
    id: 'LEGEND',
    label: 'Legendární Holo',
    shortLabel: 'LEGEND',
    minOvr: 89,
    maxOvr: 99,
    accentHex: '#E879F9',
    badgeBg: 'bg-gradient-to-r from-amber-400/30 via-fuchsia-500/30 to-cyan-400/30 border-amber-300/70',
    badgeText: 'text-amber-100',
    barColor: '#E879F9',
  },
};

export const POSITION_LABEL_CS: Record<Position, string> = {
  F: 'Útočník',
  D: 'Obránce',
  G: 'Brankář',
};

export const ROLE_LABEL_CS: Record<PlayerRole, string> = {
  SNIPER: 'Kanonýr',
  PLAYMAKER: 'Tvůrce hry',
  POWER_FORWARD: 'Silový útočník',
  TWO_WAY: 'Univerzál',
  OFFENSIVE_D: 'Ofenzivní bek',
  SHUTDOWN_D: 'Defenzivní bek',
  ENFORCER_D: 'Tvrdý obránce',
  REFLEX_G: 'Reflexní gólman',
  POSITIONAL_G: 'Poziční gólman',
  HYBRID_G: 'Hybridní gólman',
};

export const ROLE_SHORT_CS: Record<PlayerRole, string> = {
  SNIPER: 'SNP',
  PLAYMAKER: 'PLM',
  POWER_FORWARD: 'PWF',
  TWO_WAY: 'TWF',
  OFFENSIVE_D: 'OFD',
  SHUTDOWN_D: 'DFD',
  ENFORCER_D: 'ENF',
  REFLEX_G: 'REF',
  POSITIONAL_G: 'POS',
  HYBRID_G: 'HYB',
};

export const STAT_LABEL_CS: Record<StatKey, string> = {
  sho: 'Střela',
  pas: 'Přihrávka',
  def: 'Obrana',
  phy: 'Fyz. hra',
  dek: 'Kličky',
  spd: 'Rychlost',
  ref: 'Reflexy',
  glo: 'Lapačka',
  pos: 'Pozice',
  bre: 'Nájezdy',
  but: 'Rozklek',
  vis: 'Přehled',
};

export const STAT_SHORT_CS: Record<StatKey, string> = {
  sho: 'SHO',
  pas: 'PAS',
  def: 'DEF',
  phy: 'PHY',
  dek: 'DEK',
  spd: 'SPD',
  ref: 'REF',
  glo: 'GLO',
  pos: 'POS',
  bre: 'BRE',
  but: 'BUT',
  vis: 'VIS',
};
