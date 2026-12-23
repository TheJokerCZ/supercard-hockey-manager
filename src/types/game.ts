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
  | 'bear'
  | 'blade'
  | 'turbine'
  | 'puma'
  | 'fleur'
  | 'shield'
  | 'bolt'
  | 'husky'
  | 'cyclone'
  | 'star'
  | 'flame'
  | 'anchor'
  | 'crown'
  | 'hammer'
  | 'wing'
  | 'falcon'
  | 'mountain'
  | 'wolf'
  | 'note'
  | 'drop'
  | 'fin'
  | 'trident'
  | 'wave';

export type Conference = 'Eastern' | 'Western';
export type Division = 'Atlantic' | 'Boreal' | 'Continental' | 'Pacific';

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
  crest: CrestArchetype;
  jerseyPattern: 1 | 2 | 3 | 4 | 5;
  foundedYear: number;
  titles: number;
}

export interface SkaterAttributes {
  sho: number; // Střela
  pas: number; // Přihrávka
  def: number; // Obrana
  phy: number; // Fyzická hra
  dek: number; // Kličky / Technika
  spd: number; // Rychlost
}

export interface GoalieAttributes {
  ref: number; // Reflexy
  glo: number; // Lapačka
  pos: number; // Poziční hra
  bre: number; // Nájezdy
  but: number; // Rozklek
  vis: number; // Přehled
}

export type StatKey = keyof SkaterAttributes | keyof GoalieAttributes;

export interface SpecialAbility {
  id: string;
  name: string;
  description: string;
  statKey: StatKey;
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
  ability?: SpecialAbility;
}

export interface OwnedCardInstance {
  instanceId: string;
  templateId: string;
  level: number; // 1..10 normal, 1..15 PRO
  xp: number;
  isPro: boolean;
  acquiredAt: number;
}

export interface LineFormation {
  lineNumber: 1 | 2 | 3 | 4;
  lw: string | null;
  c: string | null;
  rw: string | null;
  ld?: string | null;
  rd?: string | null;
}

export interface UserClubProfile {
  clubName: string;
  shortCode: string;
  primaryColor: string;
  secondaryColor: string;
  crest: CrestArchetype;
  jerseyPattern: 1 | 2 | 3 | 4 | 5;
  goalHornId: string;
  coins: number;
  wins: number;
  losses: number;
  packsOpened: number;
  collection: OwnedCardInstance[];
  lines: [LineFormation, LineFormation, LineFormation, LineFormation];
  starterGoalieId: string | null;
  backupGoalieId: string | null;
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
