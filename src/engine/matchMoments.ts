import {
  DEFAULT_MATCH_TACTICS,
  GoalieSubAttributes,
  GoalieSubStatKey,
  MatchLengthMode,
  MatchTacticsState,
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
} from './matchCommentary';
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
  | 'PENALTY_SHOT_LIVE'
  | 'SHOT_BLOCK'
  | 'BOARD_HIT'
  | 'POKE_DEFENSE'
  | 'GOALIE_PK_STAND'
  // Dual-Card (2v2) Combo Scenarios!
  | 'COMBO_PASS_ONETIMER'
  | 'COMBO_POINT_TIP'
  | 'COMBO_2ON1_RUSH'
  | 'COMBO_6V5_SIEGE'
  | 'COMBO_DEFEND_2ON1'
  | 'COMBO_PK_CREASE_CRISIS';

export type AnimationPlayKind = KeyMomentKind | 'SHOOTOUT_ATTEMPT';

export type MomentRoleContext = 'USER_ATTACK' | 'USER_DEFENSE' | 'USER_GOALIE';

export interface KeyMomentScenarioMeta {
  kind: KeyMomentKind;
  title: string;
  subtitle: string;
  context: MomentRoleContext;
  cardCount: 1 | 2;
  isPowerPlayScenario?: boolean;
  userStatCodes: [string, string];
  oppStatCodes: [string, string];
  userSubKeys: Array<SkaterSubStatKey | GoalieSubStatKey>;
  oppSubKeys: Array<SkaterSubStatKey | GoalieSubStatKey>;
  recommendedSlots: SlotCode[];
  // Optional 2nd leg for Dual-Card Combo scenarios
  slot2Label?: string;
  slot1Label?: string;
  slot2StatCodes?: [string, string];
  opp2StatCodes?: [string, string];
  user2SubKeys?: Array<SkaterSubStatKey | GoalieSubStatKey>;
  opp2SubKeys?: Array<SkaterSubStatKey | GoalieSubStatKey>;
  slot2RecommendedSlots?: SlotCode[];
}

export const KEY_MOMENT_SCENARIOS: Record<KeyMomentKind, KeyMomentScenarioMeta> = {
  WRIST_SLOT: {
    kind: 'WRIST_SLOT',
    title: 'Švih z mezikruží',
    subtitle: 'Uvolnění v pásmu na osu kluziště a střela zápěstím přes obránce',
    context: 'USER_ATTACK',
    cardCount: 1,
    userStatCodes: ['ZÁP', 'KLI'],
    oppStatCodes: ['ÚHL', 'LAP'],
    userSubKeys: ['zap', 'kli', 'vyb'],
    oppSubKeys: ['uhl', 'lap'],
    recommendedSlots: ['LW', 'RW', 'C'],
  },
  ONE_TIMER: {
    kind: 'ONE_TIMER',
    title: 'Křížný pas & One-timer',
    subtitle: 'Přesilovková / útočná kombinace přes pásmo a rána z první do protipohybu',
    context: 'USER_ATTACK',
    cardCount: 1,
    isPowerPlayScenario: true,
    userStatCodes: ['NÁP', 'PAS'],
    oppStatCodes: ['PŘES', 'VYR'],
    userSubKeys: ['nap', 'pas', 'vyb'],
    oppSubKeys: ['pres', 'vyr'],
    recommendedSlots: ['RW', 'LW', 'LD', 'RD'],
  },
  POINT_DEFLECTION: {
    kind: 'POINT_DEFLECTION',
    title: 'Od modré + Teč před bránou',
    subtitle: 'Bomba od modré čáry v plném provozu se stíněním a tečí před brankou',
    context: 'USER_ATTACK',
    cardCount: 1,
    userStatCodes: ['TEČ', 'NÁP'],
    oppStatCodes: ['CLO', 'RTE'],
    userSubKeys: ['tec', 'nap', 'sil'],
    oppSubKeys: ['clo', 'rte'],
    recommendedSlots: ['C', 'LW', 'RW', 'LD', 'RD'],
  },
  CREASE_REBOUND: {
    kind: 'CREASE_REBOUND',
    title: 'Závar a Dorážka v brankovišti',
    subtitle: 'Vyražený kotouč před betonem — boj o volný puk a pohotová dorážka',
    context: 'USER_ATTACK',
    cardCount: 1,
    userStatCodes: ['TEČ', 'SÍL'],
    oppStatCodes: ['DRU', 'TLU'],
    userSubKeys: ['tec', 'sil', 'zry'],
    oppSubKeys: ['dru', 'tlu'],
    recommendedSlots: ['LW', 'C', 'RW'],
  },
  BREAKAWAY: {
    kind: 'BREAKAWAY',
    title: 'Samostatný únik do brejku',
    subtitle: 'Průnik za obranu — nájezd na gólmana stíhaný vracejícími se beky',
    context: 'USER_ATTACK',
    cardCount: 1,
    userStatCodes: ['ÚNI', 'RYC'],
    oppStatCodes: ['ÚNI', 'HPK'],
    userSubKeys: ['unik', 'ryc', 'kli'],
    oppSubKeys: ['uni', 'hpk'],
    recommendedSlots: ['C', 'LW', 'RW'],
  },
  FACEOFF_PLAY: {
    kind: 'FACEOFF_PLAY',
    title: 'Signál po buly v pásmu',
    subtitle: 'Vyhrané vhazování v útočném pásmu a okamžité zakončení z kruhu',
    context: 'USER_ATTACK',
    cardCount: 1,
    userStatCodes: ['VHA', 'ZÁP'],
    oppStatCodes: ['LAP', 'ÚHL'],
    userSubKeys: ['vha', 'zap', 'nap'],
    oppSubKeys: ['lap', 'uhl'],
    recommendedSlots: ['C', 'LW', 'RW', 'LD'],
  },
  PENALTY_SHOT_LIVE: {
    kind: 'PENALTY_SHOT_LIVE',
    title: 'Trestné střílení!',
    subtitle: 'Faul při samostatném úniku — přímý souboj střelce s brankářem 1 na 0!',
    context: 'USER_ATTACK',
    cardCount: 1,
    userStatCodes: ['ÚNI', 'KLI'],
    oppStatCodes: ['ÚNI', 'HPK'],
    userSubKeys: ['unik', 'kli', 'clu'],
    oppSubKeys: ['uni', 'hpk'],
    recommendedSlots: ['LW', 'C', 'RW'],
  },
  SHOT_BLOCK: {
    kind: 'SHOT_BLOCK',
    title: 'Nebezpečná rána — Blok!',
    subtitle: 'Soupeř má volnou osu ke střele — padni do rány, jinak hrozí gól!',
    context: 'USER_DEFENSE',
    cardCount: 1,
    userStatCodes: ['BLK', 'POZ'],
    oppStatCodes: ['NÁP', 'ZÁP'],
    userSubKeys: ['blk', 'poz', 'odv'],
    oppSubKeys: ['nap', 'zap'],
    recommendedSlots: ['LD', 'RD', 'C'],
  },
  BOARD_HIT: {
    kind: 'BOARD_HIT',
    title: 'Souboj u mantinelu — Hit!',
    subtitle: 'Soupeř tlačí do pásma — odstav ho čistým bodyčekem a zastav gólovou akci!',
    context: 'USER_DEFENSE',
    cardCount: 1,
    userStatCodes: ['HIT', 'NAP'],
    oppStatCodes: ['ROV', 'ROZ'],
    userSubKeys: ['hit', 'for', 'sil'],
    oppSubKeys: ['rov', 'roz'],
    recommendedSlots: ['RD', 'LD', 'LW', 'RW'],
  },
  POKE_DEFENSE: {
    kind: 'POKE_DEFENSE',
    title: 'Průnik 1 na 1 — Vypíchnutí!',
    subtitle: 'Hvězda soupeře míří do slotu — čistě jí vypíchni puk bez faulu!',
    context: 'USER_DEFENSE',
    cardCount: 1,
    userStatCodes: ['VYP', 'AGI'],
    oppStatCodes: ['KLI', 'ZRY'],
    userSubKeys: ['vyp', 'agi', 'poz'],
    oppSubKeys: ['kli', 'zry'],
    recommendedSlots: ['LD', 'RD', 'C'],
  },
  GOALIE_PK_STAND: {
    kind: 'GOALIE_PK_STAND',
    title: 'Gólman v oslabení!',
    subtitle: 'Soupeř rozjel přesilovkový kolotoč — vytáhni klíčový zákrok v brankovišti!',
    context: 'USER_GOALIE',
    cardCount: 1,
    isPowerPlayScenario: true,
    userStatCodes: ['PŘES', 'ZÁK'],
    oppStatCodes: ['NÁP', 'PAS'],
    userSubKeys: ['pres', 'zak', 'lap'],
    oppSubKeys: ['nap', 'pas'],
    recommendedSlots: ['G'],
  },
  // ========== 2-CARD COMBO SCENARIOS ==========
  COMBO_PASS_ONETIMER: {
    kind: 'COMBO_PASS_ONETIMER',
    title: 'Kombo: Žabička & One-timer',
    subtitle: '2 karty: Nahrávač prolomí obranu křížným pasem + střelec pálí z první!',
    context: 'USER_ATTACK',
    cardCount: 2,
    slot1Label: '1. Nahrávač',
    slot2Label: '2. Střelec z první',
    userStatCodes: ['PAS', 'KLI'],
    oppStatCodes: ['POZ', 'VYP'],
    userSubKeys: ['pas', 'kli'],
    oppSubKeys: ['poz', 'vyp'],
    recommendedSlots: ['C', 'LW', 'LD'],
    slot2StatCodes: ['NÁP', 'VÝB'],
    opp2StatCodes: ['PŘES', 'VYR'],
    user2SubKeys: ['nap', 'vyb'],
    opp2SubKeys: ['pres', 'vyr'],
    slot2RecommendedSlots: ['RW', 'LW', 'RD'],
  },
  COMBO_POINT_TIP: {
    kind: 'COMBO_POINT_TIP',
    title: 'Kombo: Bomba od modré + Teč',
    subtitle: '2 karty: Bek propálí první linii + útočník před brankovištěm clonu tečuje!',
    context: 'USER_ATTACK',
    cardCount: 2,
    slot1Label: '1. Bek na modré',
    slot2Label: '2. Clona & Teč',
    userStatCodes: ['NÁP', 'ROZ'],
    oppStatCodes: ['BLK', 'POZ'],
    userSubKeys: ['nap', 'roz'],
    oppSubKeys: ['blk', 'poz'],
    recommendedSlots: ['LD', 'RD'],
    slot2StatCodes: ['TEČ', 'SÍL'],
    opp2StatCodes: ['CLO', 'RTE'],
    user2SubKeys: ['tec', 'sil'],
    opp2SubKeys: ['clo', 'rte'],
    slot2RecommendedSlots: ['C', 'LW', 'RW'],
  },
  COMBO_2ON1_RUSH: {
    kind: 'COMBO_2ON1_RUSH',
    title: 'Kombo: Přečíslení 2 na 1',
    subtitle: '2 karty: Rychlé založení přečíslení + chladnokrevná koncovka!',
    context: 'USER_ATTACK',
    cardCount: 2,
    slot1Label: '1. Rychlý nahrávač',
    slot2Label: '2. Zakončovatel',
    userStatCodes: ['RYC', 'PAS'],
    oppStatCodes: ['POZ', 'AGI'],
    userSubKeys: ['ryc', 'pas'],
    oppSubKeys: ['poz', 'agi'],
    recommendedSlots: ['LW', 'C'],
    slot2StatCodes: ['ÚNI', 'ZÁP'],
    opp2StatCodes: ['PŘES', 'ÚNI'],
    user2SubKeys: ['unik', 'zap'],
    opp2SubKeys: ['pres', 'uni'],
    slot2RecommendedSlots: ['RW', 'LW', 'C'],
  },
  COMBO_6V5_SIEGE: {
    kind: 'COMBO_6V5_SIEGE',
    title: 'Kombo: Zámek bez brankáře (6v5)',
    subtitle: '2 karty: Vabank! Při prohře 0/2 soupeř může skórovat do prázdné branky!',
    context: 'USER_ATTACK',
    cardCount: 2,
    slot1Label: '1. Tvůrce zámku',
    slot2Label: '2. Dorážeč (Clutch)',
    userStatCodes: ['PAS', 'ROZ'],
    oppStatCodes: ['BLK', 'VYP'],
    userSubKeys: ['pas', 'roz'],
    oppSubKeys: ['blk', 'vyp'],
    recommendedSlots: ['C', 'LD', 'RD'],
    slot2StatCodes: ['TEČ', 'CLU'],
    opp2StatCodes: ['TLK', 'GCLU'],
    user2SubKeys: ['tec', 'clu'],
    opp2SubKeys: ['tlk', 'gclu'],
    slot2RecommendedSlots: ['LW', 'RW', 'C'],
  },
  COMBO_DEFEND_2ON1: {
    kind: 'COMBO_DEFEND_2ON1',
    title: 'Kombo obrany: Brejk soupeře 2 na 1',
    subtitle: '2 karty: Bek přeruší přihrávku + brankář zavře tyčku proti zakončení!',
    context: 'USER_DEFENSE',
    cardCount: 2,
    slot1Label: '1. Obránce',
    slot2Label: '2. Náš brankář',
    userStatCodes: ['POZ', 'VYP'],
    oppStatCodes: ['PAS', 'RYC'],
    userSubKeys: ['poz', 'vyp'],
    oppSubKeys: ['pas', 'ryc'],
    recommendedSlots: ['LD', 'RD', 'C'],
    slot2StatCodes: ['PŘES', 'ÚNI'],
    opp2StatCodes: ['NÁP', 'ZÁP'],
    user2SubKeys: ['pres', 'uni'],
    opp2SubKeys: ['nap', 'zap'],
    slot2RecommendedSlots: ['G'],
  },
  COMBO_PK_CREASE_CRISIS: {
    kind: 'COMBO_PK_CREASE_CRISIS',
    title: 'Kombo obrany: Závar před brankovištěm',
    subtitle: '2 karty: Vyčisti prostor před gólmanem + vytáhni druhý zákrok proti dorážce!',
    context: 'USER_DEFENSE',
    cardCount: 2,
    slot1Label: '1. Čistič před bránou',
    slot2Label: '2. Náš brankář',
    userStatCodes: ['SÍL', 'BLK'],
    oppStatCodes: ['SÍL', 'TEČ'],
    userSubKeys: ['sil', 'blk'],
    oppSubKeys: ['sil', 'tec'],
    recommendedSlots: ['LD', 'RD'],
    slot2StatCodes: ['DRU', 'TLK'],
    opp2StatCodes: ['TEČ', 'ZÁP'],
    user2SubKeys: ['dru', 'tlk'],
    opp2SubKeys: ['tec', 'zap'],
    slot2RecommendedSlots: ['G'],
  },
};

export interface MatchLengthPreset {
  mode: MatchLengthMode;
  label: string;
  subtitle: string;
  momentsRange: [number, number];
  otMoments: number;
  boostTokensPerMatch: number;
  baseCardCharges: number;
  maxCardChargesCap: number;
  comboChance: number;
  durationLabel: string;
}

export const MATCH_LENGTH_PRESETS: Record<MatchLengthMode, MatchLengthPreset> = {
  QUICK: {
    mode: 'QUICK',
    label: 'Rychlý (Sprint)',
    subtitle: '2–3 momenty / tř. · 2 nabití/kartu · 2 Boosty',
    momentsRange: [2, 3],
    otMoments: 1,
    boostTokensPerMatch: 2,
    baseCardCharges: 2,
    maxCardChargesCap: 3,
    comboChance: 0.25,
    durationLabel: '3–4 min',
  },
  STANDARD: {
    mode: 'STANDARD',
    label: 'Standardní (NHL)',
    subtitle: '4–5 momentů / tř. · 3 nabití/kartu · 2 Boosty',
    momentsRange: [4, 5],
    otMoments: 2,
    boostTokensPerMatch: 2,
    baseCardCharges: 3,
    maxCardChargesCap: 4,
    comboChance: 0.32,
    durationLabel: '5–8 min',
  },
  FULL: {
    mode: 'FULL',
    label: 'Plný přenos',
    subtitle: '6–7 momentů / tř. · 4 nabití/kartu · 2 Boosty',
    momentsRange: [6, 7],
    otMoments: 3,
    boostTokensPerMatch: 2,
    baseCardCharges: 4,
    maxCardChargesCap: 5,
    comboChance: 0.36,
    durationLabel: '9–12 min',
  },
};

export function getMaxCardChargesForSlot(
  slot: MatchRosterSlot,
  lengthMode: MatchLengthMode
): number {
  if (slot.template.position === 'G') return 99;
  const preset = MATCH_LENGTH_PRESETS[lengthMode];
  const vyd = getEffectiveSkaterSubAttributes(slot.template, slot.instance).vyd;
  const bonus = (vyd >= 85 ? 1 : 0) + (slot.instance?.isPro ? 1 : 0);
  return Math.min(preset.maxCardChargesCap, preset.baseCardCharges + bonus);
}

export type TacticalPlayChoiceId = 'SKILL' | 'POWER' | 'CRAFT';

export type ShootoutTacticalChoice =
  | 'DEKE'
  | 'HIGH_SHOT'
  | 'FIVE_HOLE'
  | 'GOALIE_POKE'
  | 'GOALIE_ANGLE'
  | 'GOALIE_BUTTERFLY';

export interface MomentPlayChoice {
  id: TacticalPlayChoiceId;
  label: string;
  shortBadge: string;
  description: string;
  userStatCodes: [string, string];
  oppStatCodes: [string, string];
  userSubKeys: [SkaterSubStatKey | GoalieSubStatKey, SkaterSubStatKey | GoalieSubStatKey];
  oppSubKeys: [SkaterSubStatKey | GoalieSubStatKey, SkaterSubStatKey | GoalieSubStatKey];
  slot2StatCodes?: [string, string];
  opp2StatCodes?: [string, string];
  user2SubKeys?: [SkaterSubStatKey | GoalieSubStatKey, SkaterSubStatKey | GoalieSubStatKey];
  opp2SubKeys?: [SkaterSubStatKey | GoalieSubStatKey, SkaterSubStatKey | GoalieSubStatKey];
  betaShift?: number;
  consistencyBonus?: number;
  extraUserStaminaCost?: number;
  extraOppStaminaCost?: number;
}

export function getPlayChoicesForMoment(
  kind: KeyMomentKind
): [MomentPlayChoice, MomentPlayChoice, MomentPlayChoice] {
  switch (kind) {
    case 'BREAKAWAY':
    case 'PENALTY_SHOT_LIVE':
      return [
        {
          id: 'SKILL',
          label: 'Blafák do forhendu',
          shortBadge: 'Klička 1 na 1',
          description: 'Rozhýbat gólmana kličkou a zasunout puk kolem betonu.',
          userStatCodes: ['KLI', 'ÚNI'],
          oppStatCodes: ['HPK', 'ÚNI'],
          userSubKeys: ['kli', 'unik'],
          oppSubKeys: ['hpk', 'uni'],
        },
        {
          id: 'POWER',
          label: 'Švih pod víko',
          shortBadge: 'Proti lapačce',
          description: 'Rychlá, prudká střela zápěstím nad lapačku brankáře.',
          userStatCodes: ['ZÁP', 'ÚNI'],
          oppStatCodes: ['LAP', 'ÚHL'],
          userSubKeys: ['zap', 'unik'],
          oppSubKeys: ['lap', 'uhl'],
          betaShift: 0.04,
        },
        {
          id: 'CRAFT',
          label: 'Střela mezi betony',
          shortBadge: 'Klid v koncovce',
          description: 'Chladnokrevná rána po ledě na slabé místo v postoji.',
          userStatCodes: ['ZÁP', 'CLU'],
          oppStatCodes: ['BET', 'HLO'],
          userSubKeys: ['zap', 'clu'],
          oppSubKeys: ['bet', 'hlo'],
          consistencyBonus: 8,
        },
      ];

    case 'WRIST_SLOT':
    case 'ONE_TIMER':
    case 'POINT_DEFLECTION':
    case 'CREASE_REBOUND':
    case 'FACEOFF_PLAY':
      return [
        {
          id: 'SKILL',
          label: kind === 'FACEOFF_PLAY' ? 'Buly & Rychlý švih' : 'Klička na osu',
          shortBadge: '⚡ Šance vynutit PP',
          description:
            'Uvolnění do střeleckého úhlu; při neúspěchu s elitními kličkami může vynutit 2 min přesilovku.',
          userStatCodes: kind === 'FACEOFF_PLAY' ? ['VHA', 'ZÁP'] : ['KLI', 'ZÁP'],
          oppStatCodes: ['LAP', 'ÚHL'],
          userSubKeys: kind === 'FACEOFF_PLAY' ? ['vha', 'zap'] : ['kli', 'zap'],
          oppSubKeys: ['lap', 'uhl'],
        },
        {
          id: 'POWER',
          label: 'Tvrdá dělovka',
          shortBadge: '💥 Průrazná rána',
          description: 'Maximální razance střely z první proti bočnímu přesunu a vyrážečce.',
          userStatCodes: ['NÁP', 'ZÁP'],
          oppStatCodes: ['PŘES', 'VYR'],
          userSubKeys: ['nap', 'zap'],
          oppSubKeys: ['pres', 'vyr'],
          betaShift: 0.05,
          extraUserStaminaCost: 2.5,
        },
        {
          id: 'CRAFT',
          label: 'Clona & Teč',
          shortBadge: '🎯 Unaví obranu',
          description: 'Tlak do brankoviště, clonění a tečování; vyčerpává bránící stranu.',
          userStatCodes: ['TEČ', 'SÍL'],
          oppStatCodes: ['DRU', 'CLO'],
          userSubKeys: ['tec', 'sil'],
          oppSubKeys: ['dru', 'clo'],
          consistencyBonus: 8,
          extraOppStaminaCost: 5.5,
        },
      ];

    case 'SHOT_BLOCK':
    case 'BOARD_HIT':
    case 'POKE_DEFENSE':
      return [
        {
          id: 'SKILL',
          label: 'Vypíchnout holí',
          shortBadge: '⚠️ Riziko 2m (nízká DIS)',
          description: 'Šetří energii, ale při neúspěchu u méně disciplinovaného hráče hrozí 2 min podražení.',
          userStatCodes: ['VYP', 'AGI'],
          oppStatCodes: ['KLI', 'ZRY'],
          userSubKeys: ['vyp', 'agi'],
          oppSubKeys: ['kli', 'zry'],
          extraUserStaminaCost: -1.5,
        },
        {
          id: 'POWER',
          label: 'Tvrdě tělem',
          shortBadge: '💥 -8 % STA soupeři',
          description: 'Odstaví soupeře silou a výrazně mu ubere staminu; pomalý bek ale riskuje obehrání.',
          userStatCodes: ['HIT', 'SÍL'],
          oppStatCodes: ['ROV', 'ROZ'],
          userSubKeys: ['hit', 'sil'],
          oppSubKeys: ['rov', 'roz'],
          extraOppStaminaCost: 8.0,
        },
        {
          id: 'CRAFT',
          label: 'Obětavý blok',
          shortBadge: '🛡️ Jistota (-6 % STA)',
          description: 'Spolehlivé padnutí do rány za cenu vyšší vlastní únavy.',
          userStatCodes: ['BLK', 'POZ'],
          oppStatCodes: ['NÁP', 'ZÁP'],
          userSubKeys: ['blk', 'poz'],
          oppSubKeys: ['nap', 'zap'],
          betaShift: 0.09,
          consistencyBonus: 8,
          extraUserStaminaCost: 5.5,
        },
      ];

    case 'GOALIE_PK_STAND':
      return [
        {
          id: 'SKILL',
          label: 'Lapačka & Hůl',
          shortBadge: 'Přerušení hry',
          description: 'Agresivní práce holí a chytání do lapačky s cílem přerušit tlak.',
          userStatCodes: ['LAP', 'HPK'],
          oppStatCodes: ['ZÁP', 'PAS'],
          userSubKeys: ['lap', 'hpk'],
          oppSubKeys: ['zap', 'pas'],
        },
        {
          id: 'POWER',
          label: 'Přesun & Akrobacie',
          shortBadge: 'Proti křížnému pasu',
          description: 'Bleskový přesun od tyče k tyči a akrobatický zákrok proti one-timeru.',
          userStatCodes: ['PŘES', 'ZÁK'],
          oppStatCodes: ['NÁP', 'VÝB'],
          userSubKeys: ['pres', 'zak'],
          oppSubKeys: ['nap', 'vyb'],
          betaShift: 0.05,
          extraUserStaminaCost: 2.5,
        },
        {
          id: 'CRAFT',
          label: 'Poziční rozklek',
          shortBadge: 'Bez dorážky',
          description: 'Klidné vykrytí úhlu a bezpečné utlumení střely bez vyražení.',
          userStatCodes: ['ÚHL', 'TLU'],
          oppStatCodes: ['TEČ', 'ZÁP'],
          userSubKeys: ['uhl', 'tlu'],
          oppSubKeys: ['tec', 'zap'],
          consistencyBonus: 8,
        },
      ];

    case 'COMBO_PASS_ONETIMER':
    case 'COMBO_POINT_TIP':
    case 'COMBO_2ON1_RUSH':
    case 'COMBO_6V5_SIEGE':
      return [
        {
          id: 'SKILL',
          label: 'Křížná žabička',
          shortBadge: '⚡ Šance vynutit PP',
          description: 'Technické přečíslení s křížnou přihrávkou a rychlým švihem.',
          userStatCodes: ['PAS', 'KLI'],
          oppStatCodes: ['POZ', 'VYP'],
          userSubKeys: ['pas', 'kli'],
          oppSubKeys: ['poz', 'vyp'],
          slot2StatCodes: ['ZÁP', 'VÝB'],
          opp2StatCodes: ['PŘES', 'LAP'],
          user2SubKeys: ['zap', 'vyb'],
          opp2SubKeys: ['pres', 'lap'],
        },
        {
          id: 'POWER',
          label: 'Golfák z první',
          shortBadge: '💥 Maximální razance',
          description: 'Přímá kombinace do rány z první bez přípravy.',
          userStatCodes: ['PAS', 'ROZ'],
          oppStatCodes: ['BLK', 'POZ'],
          userSubKeys: ['pas', 'roz'],
          oppSubKeys: ['blk', 'poz'],
          slot2StatCodes: ['NÁP', 'ÚNI'],
          opp2StatCodes: ['PŘES', 'VYR'],
          user2SubKeys: ['nap', 'unik'],
          opp2SubKeys: ['pres', 'vyr'],
          betaShift: 0.05,
          extraUserStaminaCost: 2.5,
        },
        {
          id: 'CRAFT',
          label: 'Od modré & Teč',
          shortBadge: '🎯 Clona před bránou',
          description: 'Nahození od modré čáry na clonu a teč v předbrankovém prostoru.',
          userStatCodes: ['NÁP', 'ROZ'],
          oppStatCodes: ['BLK', 'POZ'],
          userSubKeys: ['nap', 'roz'],
          oppSubKeys: ['blk', 'poz'],
          slot2StatCodes: ['TEČ', 'SÍL'],
          opp2StatCodes: ['CLO', 'RTE'],
          user2SubKeys: ['tec', 'sil'],
          opp2SubKeys: ['clo', 'rte'],
          consistencyBonus: 8,
          extraOppStaminaCost: 5.0,
        },
      ];

    case 'COMBO_DEFEND_2ON1':
    case 'COMBO_PK_CREASE_CRISIS':
      return [
        {
          id: 'SKILL',
          label: 'Vypíchnout & Lapačka',
          shortBadge: '⚠️ Riziko 2m (nízká DIS)',
          description: 'Obránce zkouší přečíst přihrávku holí a gólman kryje prostor lapačkou.',
          userStatCodes: ['POZ', 'VYP'],
          oppStatCodes: ['PAS', 'RYC'],
          userSubKeys: ['poz', 'vyp'],
          oppSubKeys: ['pas', 'ryc'],
          slot2StatCodes: ['PŘES', 'LAP'],
          opp2StatCodes: ['NÁP', 'ZÁP'],
          user2SubKeys: ['pres', 'lap'],
          opp2SubKeys: ['nap', 'zap'],
        },
        {
          id: 'POWER',
          label: 'Tělem & Druhý zákrok',
          shortBadge: '💥 -8 % STA soupeři',
          description: 'Tvrdé vyčištění brankoviště s podporou gólmanova druhého zákroku.',
          userStatCodes: ['HIT', 'SÍL'],
          oppStatCodes: ['ROV', 'TEČ'],
          userSubKeys: ['hit', 'sil'],
          oppSubKeys: ['rov', 'tec'],
          slot2StatCodes: ['DRU', 'TLK'],
          opp2StatCodes: ['TEČ', 'SÍL'],
          user2SubKeys: ['dru', 'tlk'],
          opp2SubKeys: ['tec', 'sil'],
          extraOppStaminaCost: 7.5,
        },
        {
          id: 'CRAFT',
          label: 'Blok osy & Rozklek',
          shortBadge: '🛡️ Jistota (-5 % STA)',
          description: 'Zablokování nebezpečné osy a spolehlivé utlumení střely.',
          userStatCodes: ['BLK', 'POZ'],
          oppStatCodes: ['NÁP', 'PAS'],
          userSubKeys: ['blk', 'poz'],
          oppSubKeys: ['nap', 'pas'],
          slot2StatCodes: ['ÚHL', 'TLU'],
          opp2StatCodes: ['ZÁP', 'TEČ'],
          user2SubKeys: ['uhl', 'tlu'],
          opp2SubKeys: ['zap', 'tec'],
          betaShift: 0.08,
          consistencyBonus: 8,
          extraUserStaminaCost: 4.5,
        },
      ];
  }
}

export type MatchupTier = 'ADVANTAGE' | 'EVEN' | 'TOUGH';

export interface OpponentScoutingReport {
  opponentSlot: MatchRosterSlot;
  oppStamina: number;
  strongestStat: { code: string; val: number };
  weakestStat: {
    code: string;
    val: number;
    exploitChoiceId: TacticalPlayChoiceId;
    exploitChoiceLabel: string;
  };
}

export function getQualitativeMatchupTier(scoreDiff: number): MatchupTier {
  if (scoreDiff >= 3) return 'ADVANTAGE';
  if (scoreDiff <= -3) return 'TOUGH';
  return 'EVEN';
}

export type CardAvailabilityStatus =
  | 'READY'
  | 'COOLDOWN_LOCKED'
  | 'EXHAUSTED_LOCKED'
  | 'EMERGENCY_OVERLOAD';

export interface CardMomentAvailability {
  status: CardAvailabilityStatus;
  selectable: boolean;
  chargesLeft: number;
  maxCharges: number;
  cooldownLeft: number;
  overloadPenalty: number;
}

export interface ActivePenalty {
  id: string;
  side: 'HOME' | 'AWAY';
  player: MatchRosterSlot;
  remainingSec: number;
  totalSec: number;
  isMajor: boolean;
  isDoubleMinor: boolean;
  isCoincidental: boolean;
  reason: string;
}

export const SKATER_COOLDOWN_TURNS = 4;

export type MomentVisualOutcome =
  | 'GOAL_HOME'
  | 'GOAL_AWAY'
  | 'GOALIE_SAVE'
  | 'POST_HIT'
  | 'SKATER_BLOCK'
  | 'BOARD_HIT'
  | 'POKE_CHECK'
  | 'PENALTY_FOUL';

export interface ScheduledKeyMoment {
  id: string;
  period: 1 | 2 | 3 | 4;
  clockSec: number;
  timeStr: string;
  cumTimeStr: string;
  userLineNumber: 1 | 2 | 3 | 4;
  aiLineNumber: 1 | 2 | 3 | 4;
  kind: KeyMomentKind;
  isPowerPlay: boolean;
  isShortHanded: boolean;
  isEmptyNetRisk: boolean;
  strengthBadge: StrengthBadge;
  isClutch: boolean;
  faceoffSide: 'LEFT' | 'RIGHT';
  playSide: 'LEFT' | 'RIGHT';
  homeSkatersCount: number;
  awaySkatersCount: number;
  unavailableHomeIds: string[];
  unavailableAwayIds: string[];
  homeOnIceIds?: string[];
  awayOnIceIds?: string[];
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
  tacticalBonus: number;
  momentumBonus: number;
  overloadPenalty: number;
  mismatchPenalty: number;
  playChoiceId: TacticalPlayChoiceId;
  playChoiceLabel: string;
  matchupTier: MatchupTier;
  finalUserScore: number;
  playerStamina: number;
  oppStamina: number;
  fatigueDelta: number;
  opponentSlot: MatchRosterSlot;
  oppStat1Code: string;
  oppStat1Val: number;
  oppStat2Code: string;
  oppStat2Val: number;
  opponentScore: number;
  winProbabilityPct: number;
}

export type ShootoutOutcome = 'GOAL' | 'SAVE' | 'POST';

export interface ShootoutAttemptResult {
  outcome: ShootoutOutcome;
  visualOutcome: 'GOAL_HOME' | 'GOAL_AWAY' | 'GOALIE_SAVE' | 'POST_HIT';
  postSide?: 'LEFT' | 'RIGHT';
  isGoal: boolean;
  hitPost: boolean;
  finishStyle: 'DEKE' | 'SHOT';
  shooterScore: number;
  goalieScore: number;
  probPct: number;
  summaryText: string;
}

/**
 * Samostatný nájezd / únik 1 na 0: porovnává atribut ÚNI (+ KLI/ZÁP + CLU) střelce
 * proti brankářovu ÚNI (+ HPK/ZÁK proti blafáku nebo ÚHL/LAP/BET proti ostré střele).
 */
export function computeOneOnZeroScores(
  sEff: SkaterSubAttributes,
  gEff: GoalieSubAttributes,
  isLiveRush: boolean
): { sVal: number; gVal: number; finishStyle: 'DEKE' | 'SHOT' } {
  const finishStyle: 'DEKE' | 'SHOT' = sEff.kli >= sEff.zap ? 'DEKE' : 'SHOT';
  const highFinish = Math.max(sEff.kli, sEff.zap);
  const lowFinish = Math.min(sEff.kli, sEff.zap);

  const sVal = isLiveRush
    ? Math.round(
        0.38 * sEff.unik +
          0.24 * sEff.ryc +
          0.2 * highFinish +
          0.08 * sEff.zry +
          0.1 * sEff.clu
      )
    : Math.round(
        0.46 * sEff.unik + 0.24 * highFinish + 0.15 * lowFinish + 0.15 * sEff.clu
      );

  const gVal =
    finishStyle === 'DEKE'
      ? Math.round(0.48 * gEff.uni + 0.27 * gEff.hpk + 0.13 * gEff.zak + 0.12 * gEff.gclu)
      : Math.round(
          0.45 * gEff.uni +
            0.25 * gEff.uhl +
            0.18 * ((gEff.lap + gEff.bet) / 2) +
            0.12 * gEff.gclu
        );

  return { sVal, gVal, finishStyle };
}

function computeTacticalMomentBonus(
  moment: ScheduledKeyMoment,
  tactics: MatchTacticsState
): number {
  const meta = KEY_MOMENT_SCENARIOS[moment.kind];
  let bonus = 0;

  if (meta.context === 'USER_ATTACK') {
    if (tactics.risk === 'HIGH_PRESSURE') bonus += 1;
    else if (tactics.risk === 'CAUTIOUS') bonus -= 1;

    if (
      tactics.shooting === 'PATIENT_COMBO' &&
      (meta.cardCount === 2 ||
        moment.kind === 'ONE_TIMER' ||
        moment.kind === 'BREAKAWAY' ||
        moment.kind === 'PENALTY_SHOT_LIVE')
    ) {
      bonus += 1;
    } else if (
      tactics.shooting === 'SHOOT_OFTEN' &&
      (moment.kind === 'WRIST_SLOT' ||
        moment.kind === 'POINT_DEFLECTION' ||
        moment.kind === 'CREASE_REBOUND' ||
        moment.kind === 'FACEOFF_PLAY')
    ) {
      bonus += 1;
    }

    if (
      tactics.physical === 'HEAVY_HITS' &&
      (moment.kind === 'CREASE_REBOUND' ||
        moment.kind === 'POINT_DEFLECTION' ||
        moment.kind === 'COMBO_POINT_TIP' ||
        moment.kind === 'COMBO_6V5_SIEGE')
    ) {
      bonus += 1;
    }
  } else {
    if (tactics.risk === 'CAUTIOUS') bonus += 1;
    else if (tactics.risk === 'HIGH_PRESSURE') bonus -= 1;

    if (tactics.physical === 'HEAVY_HITS') {
      if (moment.kind === 'BOARD_HIT') bonus += 2;
      else if (moment.kind === 'COMBO_PK_CREASE_CRISIS') bonus += 1;
      else if (moment.kind === 'POKE_DEFENSE') bonus -= 1;
    } else if (tactics.physical === 'DISCIPLINED') {
      if (moment.kind === 'POKE_DEFENSE') bonus += 2;
      else if (moment.kind === 'COMBO_DEFEND_2ON1') bonus += 1;
      else if (moment.kind === 'BOARD_HIT') bonus -= 1;
    }
  }

  return Math.max(-2, Math.min(2, bonus));
}

export interface DualCardOptionEvaluation {
  leg1: CardOptionEvaluation;
  leg2: CardOptionEvaluation;
  comboSynergyBonus: number;
  comboSynergyLabel: string | null;
  combinedWinProbPct: number;
}

export interface KeyMomentResolution {
  moment: ScheduledKeyMoment;
  playChoiceId: TacticalPlayChoiceId;
  playChoiceLabel: string;
  specialEffectLabel?: string | null;
  usedCardToken: boolean;
  usedSecondaryToken?: boolean;
  evalResult: CardOptionEvaluation;
  secondaryEvalResult?: CardOptionEvaluation;
  comboSynergyBonus?: number;
  comboSynergyLabel?: string | null;
  legsWon?: 0 | 1 | 2;
  userWonDuel: boolean;
  goalScoredBy: 'HOME' | 'AWAY' | null;
  visualOutcome: MomentVisualOutcome;
  postSide?: 'LEFT' | 'RIGHT';
  defendingGoaliePulled: boolean;
  hitPost?: boolean;
  isEmptyNetGoal?: boolean;
  passerSlot?: MatchRosterSlot;
  pointShooterSlot?: MatchRosterSlot;
  headline: string;
  detail: string;
  duelBadge: string;
}

function formatClockAsc(sec: number): string {
  const clamped = Math.min(1200, Math.max(1, Math.round(sec)));
  const mm = String(Math.floor(clamped / 60)).padStart(2, '0');
  const ss = String(clamped % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function computePairComboSynergy(
  slot1: MatchRosterSlot,
  slot2: MatchRosterSlot
): { bonus: number; label: string | null } {
  if (slot1.template.id === slot2.template.id) return { bonus: 0, label: null };
  let bonus = 0;
  const tags: string[] = [];

  if (slot1.template.clubId === slot2.template.clubId) {
    bonus += 2;
    tags.push('Klub +2');
  }
  if (slot1.template.nation === slot2.template.nation) {
    bonus += 1;
    tags.push(`${slot1.template.nation} +1`);
  }
  const r1 = slot1.template.role;
  const r2 = slot2.template.role;
  const isComplimentary =
    (r1 === 'PLAYMAKER' && r2 === 'SNIPER') ||
    (r1 === 'SNIPER' && r2 === 'PLAYMAKER') ||
    (r1 === 'OFFENSIVE_D' && r2 === 'POWER_FORWARD') ||
    (r1 === 'POWER_FORWARD' && r2 === 'OFFENSIVE_D') ||
    (r1 === 'TWO_WAY' && (r2 === 'SNIPER' || r2 === 'PLAYMAKER')) ||
    (r2 === 'TWO_WAY' && (r1 === 'SNIPER' || r1 === 'PLAYMAKER')) ||
    (slot2.template.position === 'G' && (r1 === 'SHUTDOWN_D' || r1 === 'ENFORCER_D')) ||
    (slot1.template.position === 'G' && (r2 === 'SHUTDOWN_D' || r2 === 'ENFORCER_D'));

  if (isComplimentary) {
    bonus += 2;
    tags.push('Role +2');
  }
  const capped = Math.min(4, bonus);
  return { bonus: capped, label: tags.length > 0 ? tags.join(' · ') : null };
}

const GOALIE_STAT_KEYS = new Set<string>([
  'lap',
  'vyr',
  'bet',
  'uhl',
  'pres',
  'hlo',
  'tlu',
  'sme',
  'dru',
  'clo',
  'rte',
  'tlk',
  'uni',
  'hpk',
  'zak',
  'hul',
  'gclu',
  'odl',
]);

export function getActiveSkatersOnIce(
  team: MatchTeamSetup,
  lineNumber: 1 | 2 | 3 | 4,
  opts: {
    period: 1 | 2 | 3 | 4;
    isPowerPlay: boolean;
    isShortHanded: boolean;
    skatersCount: number;
    isGoaliePulled: boolean;
    unavailableIds?: Set<string>;
    frozenIds?: string[];
    cooldownMap?: Record<string, number>;
    staminaMap?: Record<string, number>;
    side?: 'HOME' | 'AWAY';
  }
): MatchRosterSlot[] {
  const unavailable = opts.unavailableIds ?? new Set<string>();
  const line = team.lines[lineNumber - 1] ?? team.lines[0];
  const baseLine = [line.lw, line.c, line.rw, line.ld, line.rd];
  const targetCount = Math.max(3, Math.min(6, opts.skatersCount));
  const sideKey = opts.side ?? 'HOME';

  const rosterMap = new Map<string, MatchRosterSlot>();
  for (const l of team.lines) {
    for (const sk of [l.lw, l.c, l.rw, l.ld, l.rd]) {
      if (!rosterMap.has(sk.template.id)) rosterMap.set(sk.template.id, sk);
    }
  }
  for (const u of [...team.ppUnits, ...team.pkUnits, ...team.otUnits]) {
    for (const sk of u) {
      if (!rosterMap.has(sk.template.id)) rosterMap.set(sk.template.id, sk);
    }
  }

  // If frozen IDs were captured when the moment spawned, always preserve the exact same on-ice skaters!
  if (opts.frozenIds && opts.frozenIds.length > 0) {
    const frozenResolved: MatchRosterSlot[] = [];
    const seenFrozen = new Set<string>();
    for (const id of opts.frozenIds) {
      if (seenFrozen.has(id)) continue;
      const found = rosterMap.get(id);
      if (found) {
        seenFrozen.add(id);
        frozenResolved.push(found);
      }
    }
    if (frozenResolved.length > 0) {
      return frozenResolved.slice(0, targetCount);
    }
  }

  const unitScore = (u: MatchRosterSlot[]) => {
    if (u.length === 0) return -999;
    let unlocked = 0;
    let staSum = 0;
    for (const sk of u) {
      if (unavailable.has(sk.template.id)) continue;
      if ((opts.cooldownMap?.[sk.template.id] ?? 0) === 0) unlocked += 1;
      staSum += opts.staminaMap?.[`${sideKey}:${sk.template.id}`] ?? 100;
    }
    return unlocked * 40 + staSum / Math.max(1, u.length);
  };

  let initialUnit: MatchRosterSlot[];
  if (opts.period === 4 && !opts.isPowerPlay && !opts.isShortHanded && team.otUnits[0]?.length >= 3) {
    const u0 = team.otUnits[0];
    const u1 = team.otUnits[1]?.length >= 3 ? team.otUnits[1] : u0;
    const otPicked =
      opts.cooldownMap || opts.staminaMap
        ? unitScore(u1) > unitScore(u0) + 12
          ? u1
          : u0
        : team.otUnits[(lineNumber - 1) % 2]?.length >= 3
        ? team.otUnits[(lineNumber - 1) % 2]
        : u0;
    initialUnit = otPicked.slice(0, targetCount);
  } else if (opts.isPowerPlay && team.ppUnits[0]?.length >= 4) {
    const u0 = team.ppUnits[0];
    const u1 = team.ppUnits[1]?.length >= 4 ? team.ppUnits[1] : u0;
    const ppPicked =
      opts.cooldownMap || opts.staminaMap
        ? unitScore(u1) > unitScore(u0) + 12
          ? u1
          : u0
        : lineNumber === 1
        ? u0
        : u1;
    initialUnit = ppPicked.slice(0, Math.min(5, targetCount));
  } else if (opts.isShortHanded && team.pkUnits[0]?.length >= 3) {
    const u0 = team.pkUnits[0];
    const u1 = team.pkUnits[1]?.length >= 3 ? team.pkUnits[1] : u0;
    const pkPicked =
      opts.cooldownMap || opts.staminaMap
        ? unitScore(u1) > unitScore(u0) + 12
          ? u1
          : u0
        : team.pkUnits[lineNumber % 2]?.length >= 3
        ? team.pkUnits[lineNumber % 2]
        : u0;
    initialUnit = pkPicked.slice(0, Math.max(3, Math.min(4, targetCount)));
  } else if (!opts.isPowerPlay && !opts.isShortHanded && targetCount === 4 && opts.period <= 3) {
    // 4v4 even strength: authentic 2F + 2D pairing
    const bestWing = line.lw.ovr >= line.rw.ovr ? line.lw : line.rw;
    initialUnit = [line.c, bestWing, line.ld, line.rd];
  } else if (!opts.isPowerPlay && !opts.isShortHanded && lineNumber === 4 && opts.period <= 3) {
    // 4th line at 5v5: pair [LW, C, RW] with the freshest / most-unlocked defense pair from lines 1-3
    const dPairs = [0, 1, 2].map((idx) => [team.lines[idx].ld, team.lines[idx].rd]);
    const bestPair = dPairs.reduce((best, curr) =>
      unitScore(curr) > unitScore(best) ? curr : best
    , dPairs[0]);
    initialUnit = [line.lw, line.c, line.rw, bestPair[0], bestPair[1]];
  } else {
    initialUnit = baseLine;
  }

  const seen = new Set<string>();
  const result: MatchRosterSlot[] = [];
  for (const s of initialUnit) {
    if (!s || seen.has(s.template.id) || unavailable.has(s.template.id)) continue;
    seen.add(s.template.id);
    result.push(s);
  }

  if (opts.isGoaliePulled || result.length < targetCount) {
    const missingDef =
      !opts.isGoaliePulled &&
      result.filter((s) => s.template.position === 'D').length <
        (targetCount >= 5 ? 2 : 1);
    const candidates = [...rosterMap.values()]
      .filter((sk) => !seen.has(sk.template.id) && !unavailable.has(sk.template.id))
      .sort((a, b) => {
        const aUnlocked = (opts.cooldownMap?.[a.template.id] ?? 0) === 0 ? 1 : 0;
        const bUnlocked = (opts.cooldownMap?.[b.template.id] ?? 0) === 0 ? 1 : 0;
        if (opts.cooldownMap && aUnlocked !== bUnlocked) return bUnlocked - aUnlocked;
        if (opts.isGoaliePulled) {
          const af = a.template.position === 'F' ? 1 : 0;
          const bf = b.template.position === 'F' ? 1 : 0;
          if (af !== bf) return bf - af;
        } else if (missingDef) {
          const ad = a.template.position === 'D' ? 1 : 0;
          const bd = b.template.position === 'D' ? 1 : 0;
          if (ad !== bd) return bd - ad;
        }
        return b.ovr - a.ovr;
      });
    for (const c of candidates) {
      if (result.length >= targetCount) break;
      seen.add(c.template.id);
      result.push(c);
    }
  }

  if (result.length === 0) return baseLine.slice(0, targetCount);
  return result.slice(0, targetCount);
}

function sortByPriority(
  slots: MatchRosterSlot[],
  scoreFn: (s: MatchRosterSlot) => number
): MatchRosterSlot[] {
  return [...slots].sort((a, b) => scoreFn(b) - scoreFn(a) || b.ovr - a.ovr);
}

function getRawRoleFilteredSlots(
  onIce: MatchRosterSlot[],
  moment: ScheduledKeyMoment,
  leg: 1 | 2
): { filtered: MatchRosterSlot[]; fallbackPos: 'F' | 'D' | null } {
  const isDef = (s: MatchRosterSlot) =>
    s.template.position === 'D' || s.assignedSlot === 'LD' || s.assignedSlot === 'RD';
  const isFwd = (s: MatchRosterSlot) =>
    s.template.position === 'F' ||
    s.assignedSlot === 'LW' ||
    s.assignedSlot === 'C' ||
    s.assignedSlot === 'RW';
  const isCenter = (s: MatchRosterSlot) => s.assignedSlot === 'C' || s.template.slot === 'C';
  const isPhysicalRole = (s: MatchRosterSlot) =>
    s.template.role === 'ENFORCER_D' ||
    s.template.role === 'SHUTDOWN_D' ||
    s.template.role === 'POWER_FORWARD';

  const defs = onIce.filter(isDef);
  const fwds = onIce.filter(isFwd);

  switch (moment.kind) {
    case 'SHOT_BLOCK':
    case 'POKE_DEFENSE':
    case 'COMBO_DEFEND_2ON1': {
      // Defensemen first, then centers (and on PK/4v4 all skaters on ice can block/defend)
      const base =
        onIce.length <= 4
          ? onIce
          : onIce.filter((s) => isDef(s) || isCenter(s));
      const pool = base.length > 0 ? base : onIce;
      return {
        filtered: sortByPriority(pool, (s) => (isDef(s) ? 30 : isCenter(s) ? 18 : 8)),
        fallbackPos: 'D',
      };
    }
    case 'COMBO_PK_CREASE_CRISIS': {
      const base = defs.length > 0 ? defs : onIce;
      return {
        filtered: sortByPriority(base, (s) => (isDef(s) ? 30 : 10)),
        fallbackPos: 'D',
      };
    }
    case 'BOARD_HIT': {
      // All on-ice skaters, physical defenders & power forwards prioritized
      return {
        filtered: sortByPriority(
          onIce,
          (s) => (isDef(s) ? 20 : 10) + (isPhysicalRole(s) ? 14 : 0)
        ),
        fallbackPos: null,
      };
    }
    case 'POINT_DEFLECTION':
    case 'ONE_TIMER':
    case 'FACEOFF_PLAY':
    case 'COMBO_PASS_ONETIMER':
    case 'COMBO_6V5_SIEGE': {
      if (moment.kind === 'COMBO_6V5_SIEGE' && leg === 2) {
        const pool = fwds.length >= 2 ? fwds : onIce;
        return {
          filtered: sortByPriority(pool, (s) => (isFwd(s) ? 20 : 5)),
          fallbackPos: 'F',
        };
      }
      const isPassLeg =
        moment.kind === 'COMBO_PASS_ONETIMER' && leg === 1;
      const isPointLeg =
        moment.kind === 'POINT_DEFLECTION' ||
        (moment.kind === 'COMBO_6V5_SIEGE' && leg === 1);
      return {
        filtered: sortByPriority(onIce, (s) => {
          if (moment.kind === 'FACEOFF_PLAY') return isCenter(s) ? 30 : isFwd(s) ? 16 : 12;
          if (isPassLeg) return isCenter(s) ? 25 : s.template.role === 'PLAYMAKER' ? 24 : 12;
          if (isPointLeg) return isDef(s) ? 24 : isCenter(s) ? 18 : 14;
          return isFwd(s) ? 20 : 12;
        }),
        fallbackPos: null,
      };
    }
    case 'WRIST_SLOT':
    case 'CREASE_REBOUND':
    case 'BREAKAWAY':
    case 'PENALTY_SHOT_LIVE': {
      // All forwards on ice; expand to all on-ice skaters when < 2 forwards (e.g. OT / PK)
      const pool = fwds.length >= 2 ? fwds : onIce;
      return {
        filtered: sortByPriority(pool, (s) => (isFwd(s) ? 20 : 6)),
        fallbackPos: 'F',
      };
    }
    case 'COMBO_2ON1_RUSH': {
      // On 3v3 OT / 4v5 PK or when fewer than 3 forwards are on ice, include all on-ice skaters so Leg 1 & Leg 2 never trap!
      const pool = onIce.length <= 4 || fwds.length < 3 ? onIce : fwds;
      return {
        filtered: sortByPriority(pool, (s) =>
          leg === 1
            ? (isFwd(s) ? 18 : 10) + (s.template.role === 'PLAYMAKER' ? 8 : 0)
            : (isFwd(s) ? 18 : 10) + (s.template.role === 'SNIPER' ? 8 : 0)
        ),
        fallbackPos: 'F',
      };
    }
    case 'COMBO_POINT_TIP': {
      if (leg === 1) {
        // Point shooter: defensemen prioritized; expand to all on-ice skaters (sorted by NAP+ROZ) if < 2 defensemen (e.g. 4F+1D PP / 2F+1D OT)
        const pool = defs.length >= 2 ? defs : onIce;
        return {
          filtered: sortByPriority(pool, (s) => {
            const sub = getEffectiveSkaterSubAttributes(s.template, s.instance);
            return (isDef(s) ? 45 : 0) + (sub.nap + sub.roz) * 0.25;
          }),
          fallbackPos: 'D',
        };
      }
      // Net-front tipper: forwards prioritized; expand if < 2 forwards
      const pool = fwds.length >= 2 ? fwds : onIce;
      return {
        filtered: sortByPriority(pool, (s) => (isFwd(s) ? 20 : 5)),
        fallbackPos: 'F',
      };
    }
    default:
      return { filtered: onIce, fallbackPos: null };
  }
}

export function getEligibleUserSlotsForMoment(
  userTeam: MatchTeamSetup,
  moment: ScheduledKeyMoment,
  leg: 1 | 2 = 1
): MatchRosterSlot[] {
  if (moment.kind === 'GOALIE_PK_STAND') {
    return [userTeam.goalie];
  }
  if (
    leg === 2 &&
    (moment.kind === 'COMBO_DEFEND_2ON1' || moment.kind === 'COMBO_PK_CREASE_CRISIS')
  ) {
    return [userTeam.goalie];
  }

  const onIce = getActiveSkatersOnIce(userTeam, moment.userLineNumber, {
    period: moment.period,
    isPowerPlay: moment.isPowerPlay,
    isShortHanded: moment.isShortHanded,
    skatersCount:
      moment.homeSkatersCount ??
      (moment.period === 4
        ? 3
        : moment.isShortHanded
        ? 4
        : userTeam.isGoaliePulled
        ? 6
        : 5),
    isGoaliePulled: userTeam.isGoaliePulled,
    unavailableIds: new Set(moment.unavailableHomeIds ?? []),
    frozenIds: moment.homeOnIceIds,
    side: 'HOME',
  });

  const { filtered } = getRawRoleFilteredSlots(onIce, moment, leg);
  const isSkaterCombo =
    moment.kind === 'COMBO_PASS_ONETIMER' ||
    moment.kind === 'COMBO_POINT_TIP' ||
    moment.kind === 'COMBO_2ON1_RUSH' ||
    moment.kind === 'COMBO_6V5_SIEGE';

  if (isSkaterCombo) {
    const leg1Pool = getRawRoleFilteredSlots(onIce, moment, 1).filtered;
    const leg2Pool = getRawRoleFilteredSlots(onIce, moment, 2).filtered;
    const unionCount = new Set([...leg1Pool, ...leg2Pool].map((s) => s.template.id)).size;
    if (filtered.length < 2 || unionCount < 2) {
      return onIce;
    }
  }

  return filtered;
}

function pickOpponentActorForLeg(
  aiTeam: MatchTeamSetup,
  aiLine: MatchLineUnit,
  moment: ScheduledKeyMoment,
  leg: 1 | 2
): MatchRosterSlot {
  const meta = KEY_MOMENT_SCENARIOS[moment.kind];
  const oppOnIce = getActiveSkatersOnIce(aiTeam, moment.aiLineNumber, {
    period: moment.period,
    isPowerPlay: moment.isShortHanded,
    isShortHanded: moment.isPowerPlay,
    skatersCount:
      moment.awaySkatersCount ??
      (moment.period === 4 ? 3 : aiTeam.isGoaliePulled ? 6 : 5),
    isGoaliePulled: aiTeam.isGoaliePulled,
    unavailableIds: new Set(moment.unavailableAwayIds ?? []),
    frozenIds: moment.awayOnIceIds,
    side: 'AWAY',
  });
  const pool = oppOnIce.length > 0 ? oppOnIce : [aiLine.lw, aiLine.c, aiLine.rw, aiLine.ld, aiLine.rd];

  if (meta.context === 'USER_ATTACK') {
    if (aiTeam.isGoaliePulled) {
      const defPool = pool.filter((s) => s.template.position === 'D');
      const search = defPool.length > 0 ? defPool : pool;
      return search.reduce((best, curr) => {
        const bS = getEffectiveSkaterSubAttributes(best.template, best.instance);
        const cS = getEffectiveSkaterSubAttributes(curr.template, curr.instance);
        const bVal = moment.kind === 'BREAKAWAY' ? bS.ryc + bS.poz : bS.blk + bS.poz;
        const cVal = moment.kind === 'BREAKAWAY' ? cS.ryc + cS.poz : cS.blk + cS.poz;
        return cVal > bVal ? curr : best;
      }, search[0]);
    }
    if (moment.kind === 'COMBO_PASS_ONETIMER' && leg === 1) {
      return pool.find((s) => s.assignedSlot === 'LD') ?? pool.find((s) => s.template.position === 'D') ?? pool[0];
    }
    if (moment.kind === 'COMBO_POINT_TIP' && leg === 1) {
      return pool.find((s) => s.assignedSlot === 'RD') ?? pool.find((s) => s.template.position === 'D') ?? pool[0];
    }
    if (moment.kind === 'COMBO_2ON1_RUSH' && leg === 1) {
      return pool.find((s) => s.assignedSlot === 'LD') ?? pool.find((s) => s.template.position === 'D') ?? pool[0];
    }
    if (moment.kind === 'COMBO_6V5_SIEGE' && leg === 1) {
      return pool.find((s) => s.assignedSlot === 'RD') ?? pool.find((s) => s.template.position === 'D') ?? pool[0];
    }
    return aiTeam.goalie;
  }

  if (moment.kind === 'BOARD_HIT') {
    const side = moment.playSide ?? moment.faceoffSide;
    const fwds = pool.filter((s) => s.template.position === 'F');
    const search = fwds.length > 0 ? fwds : pool;
    const targetWing: SlotCode = side === 'RIGHT' ? 'RW' : 'LW';
    const wingMatch = search.find((s) => s.assignedSlot === targetWing);
    if (wingMatch) return wingMatch;
    return search.reduce((best, curr) => {
      const bS = getEffectiveSkaterSubAttributes(best.template, best.instance);
      const cS = getEffectiveSkaterSubAttributes(curr.template, curr.instance);
      return cS.rov + cS.roz > bS.rov + bS.roz ? curr : best;
    }, search[0]);
  }

  if (leg === 1 && meta.cardCount === 2) {
    return pool.reduce((best, curr) => {
      const bS = getEffectiveSkaterSubAttributes(best.template, best.instance);
      const cS = getEffectiveSkaterSubAttributes(curr.template, curr.instance);
      return cS.pas + cS.ryc > bS.pas + bS.ryc ? curr : best;
    }, pool[0]);
  }
  return pool.reduce((best, curr) => {
    const bS = getEffectiveSkaterSubAttributes(best.template, best.instance);
    const cS = getEffectiveSkaterSubAttributes(curr.template, curr.instance);
    const bVal = moment.kind === 'POKE_DEFENSE' ? bS.kli + bS.zry : bS.nap + bS.zap;
    const cVal = moment.kind === 'POKE_DEFENSE' ? cS.kli + cS.zry : cS.nap + cS.zap;
    return cVal > bVal ? curr : best;
  }, pool[0]);
}

function getDuelCalibration(
  kind: KeyMomentKind,
  usedCardToken: boolean,
  isComboLeg = false,
  lengthMode: MatchLengthMode = 'STANDARD'
): { k: number; beta0: number } {
  const boostShift = usedCardToken ? 0.38 : 0;
  const meta = KEY_MOMENT_SCENARIOS[kind];
  const isAttack = meta.context === 'USER_ATTACK';
  // Keep combined game totals realistic (~5.2–6.4 goals) & balanced win rate across all 3 lengths!
  const lengthShift =
    lengthMode === 'FULL'
      ? isAttack
        ? -0.78
        : 0.22
      : lengthMode === 'STANDARD'
      ? isAttack
        ? -0.45
        : -0.02
      : isAttack
      ? -0.05
      : -0.35;

  if (isComboLeg) {
    return {
      k: 0.08,
      beta0: (isAttack ? -0.25 : -0.35) + boostShift + lengthShift,
    };
  }
  switch (kind) {
    case 'PENALTY_SHOT_LIVE':
      return { k: 0.085, beta0: -0.15 + boostShift };
    case 'BREAKAWAY':
    case 'ONE_TIMER':
      return { k: 0.085, beta0: -0.5 + boostShift + lengthShift };
    case 'WRIST_SLOT':
    case 'POINT_DEFLECTION':
    case 'CREASE_REBOUND':
    case 'FACEOFF_PLAY':
      return { k: 0.085, beta0: -0.68 + boostShift + lengthShift };
    case 'SHOT_BLOCK':
    case 'BOARD_HIT':
    case 'POKE_DEFENSE':
    case 'GOALIE_PK_STAND':
      return { k: 0.085, beta0: -0.28 + boostShift + lengthShift };
    default:
      return { k: 0.085, beta0: -0.3 + boostShift + lengthShift };
  }
}

export function getOpponentScoutingForMoment(
  aiTeam: MatchTeamSetup,
  moment: ScheduledKeyMoment,
  leg: 1 | 2 = 1,
  awayStaminaMap?: Record<string, number>
): OpponentScoutingReport {
  const aLine = aiTeam.lines[moment.aiLineNumber - 1] ?? aiTeam.lines[0];
  const oppSlot = pickOpponentActorForLeg(aiTeam, aLine, moment, leg);
  const oppEnergy = awayStaminaMap?.[`AWAY:${oppSlot.template.id}`] ?? aLine.energy;

  const gEff =
    oppSlot.template.position === 'G'
      ? getEffectiveGoalieSubAttributes(oppSlot.template, oppSlot.instance, {
          assignedSlot: 'G',
          energy: oppEnergy,
          isClutchMoment: moment.isClutch,
        })
      : null;
  const skEff =
    oppSlot.template.position !== 'G'
      ? getEffectiveSkaterSubAttributes(oppSlot.template, oppSlot.instance, {
          assignedSlot: oppSlot.assignedSlot,
          chemistryBonus: oppSlot.chemistryBonus,
          energy: oppEnergy,
          isClutchMoment: moment.isClutch,
        })
      : null;

  const choices = getPlayChoicesForMoment(moment.kind);
  const seen = new Set<string>();
  const statEntries: Array<{
    key: string;
    code: string;
    val: number;
    choiceId: TacticalPlayChoiceId;
    choiceLabel: string;
  }> = [];

  for (const ch of choices) {
    const rawOKeys = leg === 2 && ch.opp2SubKeys ? ch.opp2SubKeys : ch.oppSubKeys;
    const rawOCodes = leg === 2 && ch.opp2StatCodes ? ch.opp2StatCodes : ch.oppStatCodes;
    const needsSkaterFallback =
      oppSlot.template.position !== 'G' && rawOKeys.some((k) => GOALIE_STAT_KEYS.has(k));
    const oKeys: Array<SkaterSubStatKey | GoalieSubStatKey> = needsSkaterFallback
      ? ['blk', 'poz']
      : rawOKeys;
    const oCodes: [string, string] = needsSkaterFallback ? ['BLK', 'POZ'] : rawOCodes;
    oKeys.forEach((k, idx) => {
      if (seen.has(k)) return;
      seen.add(k);
      const val = Math.round(
        gEff
          ? gEff[k as GoalieSubStatKey] ?? oppSlot.ovr
          : skEff
          ? skEff[k as SkaterSubStatKey] ?? oppSlot.ovr
          : oppSlot.ovr
      );
      statEntries.push({
        key: k,
        code: oCodes[idx] ?? k.toUpperCase(),
        val,
        choiceId: ch.id,
        choiceLabel: ch.label,
      });
    });
  }

  let strongest = statEntries[0] ?? {
    key: 'ovr',
    code: 'OVR',
    val: oppSlot.ovr,
    choiceId: 'SKILL' as TacticalPlayChoiceId,
    choiceLabel: choices[0].label,
  };
  let weakest = strongest;
  for (const item of statEntries) {
    if (item.val > strongest.val) strongest = item;
    if (item.val < weakest.val) weakest = item;
  }

  return {
    opponentSlot: oppSlot,
    oppStamina: Math.round(oppEnergy),
    strongestStat: { code: strongest.code, val: strongest.val },
    weakestStat: {
      code: weakest.code,
      val: weakest.val,
      exploitChoiceId: weakest.choiceId,
      exploitChoiceLabel: weakest.choiceLabel,
    },
  };
}

export function evaluateKeyMomentCardOption(
  userSlot: MatchRosterSlot,
  userTeam: MatchTeamSetup,
  aiTeam: MatchTeamSetup,
  moment: ScheduledKeyMoment,
  useCardToken: boolean,
  leg: 1 | 2 = 1,
  synergyBonus = 0,
  momentum = 0,
  lengthMode: MatchLengthMode = 'STANDARD',
  tactics: MatchTacticsState = DEFAULT_MATCH_TACTICS,
  homeStaminaMap?: Record<string, number>,
  awayStaminaMap?: Record<string, number>,
  playChoiceId: TacticalPlayChoiceId = 'SKILL',
  overloadPenalty = 0
): CardOptionEvaluation {
  const meta = KEY_MOMENT_SCENARIOS[moment.kind];
  const choices = getPlayChoicesForMoment(moment.kind);
  const choice = choices.find((c) => c.id === playChoiceId) ?? choices[0];

  const uLine = userTeam.lines[moment.userLineNumber - 1] ?? userTeam.lines[0];
  const aLine = aiTeam.lines[moment.aiLineNumber - 1] ?? aiTeam.lines[0];
  const oppSlot = pickOpponentActorForLeg(aiTeam, aLine, moment, leg);

  const userEnergy = homeStaminaMap?.[`HOME:${userSlot.template.id}`] ?? uLine.energy;
  const oppEnergy = awayStaminaMap?.[`AWAY:${oppSlot.template.id}`] ?? aLine.energy;

  const statCodes = leg === 2 && choice.slot2StatCodes ? choice.slot2StatCodes : choice.userStatCodes;
  const rawOppCodes = leg === 2 && choice.opp2StatCodes ? choice.opp2StatCodes : choice.oppStatCodes;
  const uKeys = leg === 2 && choice.user2SubKeys ? choice.user2SubKeys : choice.userSubKeys;
  const rawOKeys = leg === 2 && choice.opp2SubKeys ? choice.opp2SubKeys : choice.oppSubKeys;
  const oppNeedsSkaterFallback =
    oppSlot.template.position !== 'G' && rawOKeys.some((k) => GOALIE_STAT_KEYS.has(k));
  const oppCodes: [string, string] = oppNeedsSkaterFallback ? ['BLK', 'POZ'] : rawOppCodes;
  const oKeys: Array<SkaterSubStatKey | GoalieSubStatKey> = oppNeedsSkaterFallback
    ? ['blk', 'poz']
    : rawOKeys;

  let s1Val = userSlot.ovr;
  let s2Val = userSlot.ovr;
  let freshS1Val = userSlot.ovr;
  let freshS2Val = userSlot.ovr;
  let userSkEff: SkaterSubAttributes | null = null;
  if (userSlot.template.position === 'G') {
    const gEff: GoalieSubAttributes = getEffectiveGoalieSubAttributes(
      userSlot.template,
      userSlot.instance,
      { assignedSlot: 'G', energy: userEnergy, isClutchMoment: moment.isClutch }
    );
    const gFresh: GoalieSubAttributes = getEffectiveGoalieSubAttributes(
      userSlot.template,
      userSlot.instance,
      { assignedSlot: 'G', energy: 100, isClutchMoment: moment.isClutch }
    );
    s1Val = Math.round(gEff[(uKeys[0] as GoalieSubStatKey) ?? 'pres'] ?? userSlot.ovr);
    s2Val = Math.round(gEff[(uKeys[1] as GoalieSubStatKey) ?? 'zak'] ?? userSlot.ovr);
    freshS1Val = Math.round(gFresh[(uKeys[0] as GoalieSubStatKey) ?? 'pres'] ?? userSlot.ovr);
    freshS2Val = Math.round(gFresh[(uKeys[1] as GoalieSubStatKey) ?? 'zak'] ?? userSlot.ovr);
  } else {
    const skEff: SkaterSubAttributes = getEffectiveSkaterSubAttributes(
      userSlot.template,
      userSlot.instance,
      {
        assignedSlot: userSlot.assignedSlot,
        chemistryBonus: userSlot.chemistryBonus,
        energy: userEnergy,
        isClutchMoment: moment.isClutch,
      }
    );
    const skFresh: SkaterSubAttributes = getEffectiveSkaterSubAttributes(
      userSlot.template,
      userSlot.instance,
      {
        assignedSlot: userSlot.assignedSlot,
        chemistryBonus: userSlot.chemistryBonus,
        energy: 100,
        isClutchMoment: moment.isClutch,
      }
    );
    userSkEff = skEff;
    s1Val = Math.round(skEff[(uKeys[0] as SkaterSubStatKey) ?? 'zap'] ?? userSlot.ovr);
    s2Val = Math.round(skEff[(uKeys[1] as SkaterSubStatKey) ?? 'kli'] ?? userSlot.ovr);
    freshS1Val = Math.round(skFresh[(uKeys[0] as SkaterSubStatKey) ?? 'zap'] ?? userSlot.ovr);
    freshS2Val = Math.round(skFresh[(uKeys[1] as SkaterSubStatKey) ?? 'kli'] ?? userSlot.ovr);
  }

  let o1Val = oppSlot.ovr;
  let o2Val = oppSlot.ovr;
  let oppSkEff: SkaterSubAttributes | null = null;
  if (oppSlot.template.position === 'G') {
    const gEff = getEffectiveGoalieSubAttributes(oppSlot.template, oppSlot.instance, {
      assignedSlot: 'G',
      energy: oppEnergy,
      isClutchMoment: moment.isClutch,
    });
    o1Val = Math.round(gEff[(oKeys[0] as GoalieSubStatKey) ?? 'uhl'] ?? oppSlot.ovr);
    o2Val = Math.round(gEff[(oKeys[1] as GoalieSubStatKey) ?? 'lap'] ?? oppSlot.ovr);
  } else {
    const skEff = getEffectiveSkaterSubAttributes(oppSlot.template, oppSlot.instance, {
      assignedSlot: oppSlot.assignedSlot,
      chemistryBonus: oppSlot.chemistryBonus,
      energy: oppEnergy,
      isClutchMoment: moment.isClutch,
    });
    oppSkEff = skEff;
    o1Val = Math.round(skEff[(oKeys[0] as SkaterSubStatKey) ?? 'nap'] ?? oppSlot.ovr);
    o2Val = Math.round(skEff[(oKeys[1] as SkaterSubStatKey) ?? 'zap'] ?? oppSlot.ovr);
  }

  const baseScore = Math.round(s1Val * 0.58 + s2Val * 0.42);
  const freshBaseScore = Math.round(freshS1Val * 0.58 + freshS2Val * 0.42);
  const opponentScore = Math.round(o1Val * 0.58 + o2Val * 0.42);

  const fatigueDelta = baseScore - freshBaseScore;

  // Heavy defender exposed by an agile skater on defensive POWER hit choice
  const mismatchPenalty =
    meta.context === 'USER_DEFENSE' &&
    choice.id === 'POWER' &&
    userSkEff !== null &&
    oppSkEff !== null &&
    oppSkEff.agi >= 84 &&
    userSkEff.agi < 74
      ? -3
      : 0;

  let abilityBoost = 0;
  let abilityName: string | undefined;
  if (useCardToken && userSlot.template.ability) {
    const abilitySubTargets = getAbilityTargetSubStats(userSlot.template);
    const matchesScenario = abilitySubTargets.some((k) => (uKeys as string[]).includes(k));
    abilityBoost = matchesScenario
      ? userSlot.template.ability.boost
      : Math.max(2, Math.round(userSlot.template.ability.boost * 0.55));
    abilityName = userSlot.template.ability.name;
  }

  const chemistryBoost = useCardToken ? Math.max(1, userSlot.chemistryBonus) : Math.max(0, userSlot.chemistryBonus);
  const spotlightCardBonus = useCardToken ? 3 : 0;
  const momentumBonus = Math.round(Math.max(-2, Math.min(2, momentum / 35)));
  const tacticalBonus = computeTacticalMomentBonus(moment, tactics);

  const finalUserScore =
    baseScore +
    abilityBoost +
    chemistryBoost +
    spotlightCardBonus +
    synergyBonus +
    momentumBonus +
    tacticalBonus +
    overloadPenalty +
    mismatchPenalty;

  const { k, beta0 } = getDuelCalibration(moment.kind, useCardToken, meta.cardCount === 2, lengthMode);
  const adjustedBeta0 = beta0 + (choice.betaShift ?? 0);
  const logit = k * (finalUserScore - opponentScore) + adjustedBeta0;
  const prob = 1 / (1 + Math.exp(-logit));
  const winProbabilityPct = Math.min(93, Math.max(12, Math.round(prob * 100)));
  const matchupTier = getQualitativeMatchupTier(finalUserScore - opponentScore);

  return {
    slot: userSlot,
    stat1Code: statCodes[0],
    stat1Val: s1Val,
    stat2Code: statCodes[1],
    stat2Val: s2Val,
    baseScore,
    abilityBoost,
    abilityName,
    chemistryBoost,
    spotlightCardBonus,
    tacticalBonus,
    momentumBonus,
    overloadPenalty,
    mismatchPenalty,
    playChoiceId: choice.id,
    playChoiceLabel: choice.label,
    matchupTier,
    finalUserScore,
    playerStamina: Math.round(userEnergy),
    oppStamina: Math.round(oppEnergy),
    fatigueDelta,
    opponentSlot: oppSlot,
    oppStat1Code: oppCodes[0],
    oppStat1Val: o1Val,
    oppStat2Code: oppCodes[1],
    oppStat2Val: o2Val,
    opponentScore,
    winProbabilityPct,
  };
}

export function evaluateDualCardMoment(
  slot1: MatchRosterSlot,
  slot2: MatchRosterSlot,
  userTeam: MatchTeamSetup,
  aiTeam: MatchTeamSetup,
  moment: ScheduledKeyMoment,
  useBoost: boolean,
  momentum = 0,
  lengthMode: MatchLengthMode = 'STANDARD',
  tactics: MatchTacticsState = DEFAULT_MATCH_TACTICS,
  homeStaminaMap?: Record<string, number>,
  awayStaminaMap?: Record<string, number>,
  playChoiceId: TacticalPlayChoiceId = 'SKILL',
  overloadPenalty1 = 0,
  overloadPenalty2 = 0
): DualCardOptionEvaluation {
  const syn = computePairComboSynergy(slot1, slot2);
  const halfSyn = Math.ceil(syn.bonus / 2);
  const leg1 = evaluateKeyMomentCardOption(
    slot1,
    userTeam,
    aiTeam,
    moment,
    useBoost,
    1,
    halfSyn,
    momentum,
    lengthMode,
    tactics,
    homeStaminaMap,
    awayStaminaMap,
    playChoiceId,
    overloadPenalty1
  );
  const leg2 = evaluateKeyMomentCardOption(
    slot2,
    userTeam,
    aiTeam,
    moment,
    useBoost,
    2,
    syn.bonus - halfSyn,
    momentum,
    lengthMode,
    tactics,
    homeStaminaMap,
    awayStaminaMap,
    playChoiceId,
    overloadPenalty2
  );
  const p1 = leg1.winProbabilityPct / 100;
  const p2 = leg2.winProbabilityPct / 100;
  // Full success (2/2) + partial conversion (1/2) weighted by 50%
  const combined = p1 * p2 + 0.5 * (p1 * (1 - p2) + (1 - p1) * p2);
  return {
    leg1,
    leg2,
    comboSynergyBonus: syn.bonus,
    comboSynergyLabel: syn.label,
    combinedWinProbPct: Math.min(95, Math.max(15, Math.round(combined * 100))),
  };
}

export function pickDefaultAiControlledUserSlot(
  userTeam: MatchTeamSetup,
  aiTeam: MatchTeamSetup,
  moment: ScheduledKeyMoment,
  leg: 1 | 2 = 1,
  excludeId?: string,
  homeStaminaMap?: Record<string, number>,
  awayStaminaMap?: Record<string, number>,
  playChoiceId: TacticalPlayChoiceId = 'SKILL',
  availMap?: Record<string, CardMomentAvailability>
): MatchRosterSlot {
  const allLeg = getEligibleUserSlotsForMoment(userTeam, moment, leg).filter(
    (s) => s.template.id !== excludeId
  );
  const fallbackPool =
    allLeg.length > 0 ? allLeg : getEligibleUserSlotsForMoment(userTeam, moment, leg);
  const selectablePool = availMap
    ? fallbackPool.filter((s) => availMap[s.template.id]?.selectable !== false)
    : fallbackPool;
  const pool = selectablePool.length > 0 ? selectablePool : fallbackPool;

  const meta = KEY_MOMENT_SCENARIOS[moment.kind];
  const rec = leg === 2 && meta.slot2RecommendedSlots ? meta.slot2RecommendedSlots : meta.recommendedSlots;
  let best = pool[0];
  let bestVal = -999;
  for (const c of pool) {
    const overloadPenalty = availMap?.[c.template.id]?.overloadPenalty ?? 0;
    const ev = evaluateKeyMomentCardOption(
      c,
      userTeam,
      aiTeam,
      moment,
      false,
      leg,
      0,
      0,
      'STANDARD',
      DEFAULT_MATCH_TACTICS,
      homeStaminaMap,
      awayStaminaMap,
      playChoiceId,
      overloadPenalty
    );
    const slotPref = rec.includes(c.assignedSlot) ? 2 : 0;
    if (ev.finalUserScore + slotPref > bestVal) {
      bestVal = ev.finalUserScore + slotPref;
      best = c;
    }
  }
  return best;
}

export function pickBestAiPlayForMoment(
  ctrl: LiveMatchController,
  moment: ScheduledKeyMoment
): {
  slot1: MatchRosterSlot;
  slot2?: MatchRosterSlot;
  playChoiceId: TacticalPlayChoiceId;
} {
  const meta = KEY_MOMENT_SCENARIOS[moment.kind];
  const choices = getPlayChoicesForMoment(moment.kind);
  const avail1 = ctrl.getMomentCandidateAvailabilities(moment, 1);
  const avail2 = meta.cardCount === 2 ? ctrl.getMomentCandidateAvailabilities(moment, 2) : undefined;

  let bestScore = -9999;
  let bestChoiceId: TacticalPlayChoiceId = choices[0].id;
  let bestSlot1 = pickDefaultAiControlledUserSlot(
    ctrl.homeTeam,
    ctrl.awayTeam,
    moment,
    1,
    undefined,
    ctrl.playerStamina,
    ctrl.playerStamina,
    choices[0].id,
    avail1
  );
  let bestSlot2: MatchRosterSlot | undefined;

  for (const ch of choices) {
    const s1 = pickDefaultAiControlledUserSlot(
      ctrl.homeTeam,
      ctrl.awayTeam,
      moment,
      1,
      undefined,
      ctrl.playerStamina,
      ctrl.playerStamina,
      ch.id,
      avail1
    );
    if (meta.cardCount === 2) {
      const s2 = pickDefaultAiControlledUserSlot(
        ctrl.homeTeam,
        ctrl.awayTeam,
        moment,
        2,
        s1.template.id,
        ctrl.playerStamina,
        ctrl.playerStamina,
        ch.id,
        avail2
      );
      const dual = evaluateDualCardMoment(
        s1,
        s2,
        ctrl.homeTeam,
        ctrl.awayTeam,
        moment,
        false,
        ctrl.momentum,
        ctrl.lengthMode,
        ctrl.tactics,
        ctrl.playerStamina,
        ctrl.playerStamina,
        ch.id,
        avail1[s1.template.id]?.overloadPenalty ?? 0,
        avail2?.[s2.template.id]?.overloadPenalty ?? 0
      );
      if (dual.combinedWinProbPct > bestScore) {
        bestScore = dual.combinedWinProbPct;
        bestChoiceId = ch.id;
        bestSlot1 = s1;
        bestSlot2 = s2;
      }
    } else {
      const ev = evaluateKeyMomentCardOption(
        s1,
        ctrl.homeTeam,
        ctrl.awayTeam,
        moment,
        false,
        1,
        0,
        ctrl.momentum,
        ctrl.lengthMode,
        ctrl.tactics,
        ctrl.playerStamina,
        ctrl.playerStamina,
        ch.id,
        avail1[s1.template.id]?.overloadPenalty ?? 0
      );
      if (ev.winProbabilityPct > bestScore) {
        bestScore = ev.winProbabilityPct;
        bestChoiceId = ch.id;
        bestSlot1 = s1;
      }
    }
  }

  return { slot1: bestSlot1, slot2: bestSlot2, playChoiceId: bestChoiceId };
}

export class LiveMatchController {
  public homeTeam: MatchTeamSetup;
  public awayTeam: MatchTeamSetup;
  public homeStats: TeamBoxScore;
  public awayStats: TeamBoxScore;
  public events: MatchEventItem[] = [];
  public playerStats: Record<string, PlayerMatchStatLine> = {};
  public wentToOvertime = false;
  public wentToShootout = false;
  public lengthMode: MatchLengthMode;
  public tactics: MatchTacticsState = { ...DEFAULT_MATCH_TACTICS };
  public momentum = 5; // -100 (away) to +100 (home)
  public activePenalties: ActivePenalty[] = [];
  public icingLock = { HOME: false, AWAY: false };
  public homeTimeoutLeft = true;
  public awayTimeoutLeft = true;
  public refereeStrictness: number;
  public playerStamina: Record<string, number> = {};
  public cardChargesLeft: Record<string, number> = {};
  public cardMaxCharges: Record<string, number> = {};
  public cardCooldowns: Record<string, number> = {};
  private consecutiveIceSec: Record<string, number> = {};
  private homeUnitTickIndex = 0;
  private awayUnitTickIndex = 0;
  private lastActiveHomeLineNum: 1 | 2 | 3 | 4 = 1;
  private lastActiveAwayLineNum: 1 | 2 | 3 | 4 = 1;
  private commercialBreaksUsed = [0, 0, 0];
  private eventCounter = 1;
  private penCounter = 1;
  private lastGoalSide: 'HOME' | 'AWAY' | null = null;
  private lastScorerStatKey: string | null = null;
  private homeGwgCandidateKey: string | null = null;
  private awayGwgCandidateKey: string | null = null;

  constructor(
    homeSetup: MatchTeamSetup,
    awaySetup: MatchTeamSetup,
    lengthMode: MatchLengthMode = 'STANDARD'
  ) {
    this.lengthMode = lengthMode;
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
        this.ensureStatLine(l.lw, side);
        this.ensureStatLine(l.c, side);
        this.ensureStatLine(l.rw, side);
        this.ensureStatLine(l.ld, side);
        this.ensureStatLine(l.rd, side);
        this.initStamina(side, l.lw);
        this.initStamina(side, l.c);
        this.initStamina(side, l.rw);
        this.initStamina(side, l.ld);
        this.initStamina(side, l.rd);
      }
      this.syncLineEnergies(side);
    }

    // Initialize tactical Action Charges & Cooldowns for all HOME cards
    const initHomeSlot = (slot: MatchRosterSlot) => {
      const id = slot.template.id;
      if (this.cardMaxCharges[id] !== undefined) return;
      const max = getMaxCardChargesForSlot(slot, this.lengthMode);
      this.cardMaxCharges[id] = max;
      this.cardChargesLeft[id] = max;
      this.cardCooldowns[id] = 0;
    };
    initHomeSlot(this.homeTeam.starterGoalie);
    initHomeSlot(this.homeTeam.backupGoalie);
    for (const l of this.homeTeam.lines) {
      initHomeSlot(l.lw);
      initHomeSlot(l.c);
      initHomeSlot(l.rw);
      initHomeSlot(l.ld);
      initHomeSlot(l.rd);
    }
    for (const u of [...this.homeTeam.ppUnits, ...this.homeTeam.pkUnits, ...this.homeTeam.otUnits]) {
      for (const sk of u) initHomeSlot(sk);
    }

    const env = rollMatchEnvironment();
    this.refereeStrictness = env.refereeStrictness;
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
  }

  public setTactics(patch: Partial<MatchTacticsState>) {
    this.tactics = { ...this.tactics, ...patch };
  }

  private initStamina(side: 'HOME' | 'AWAY', slot: MatchRosterSlot) {
    const key = `${side}:${slot.template.id}`;
    if (this.playerStamina[key] === undefined) {
      const start = slot.isShaken ? 88 : 100;
      this.playerStamina[key] = start;
      this.consecutiveIceSec[key] = 0;
      const st = this.playerStats[key];
      if (st) {
        st.stamina = start;
        st.minStamina = start;
      }
    }
  }

  public getCardCharges(slot: MatchRosterSlot): { left: number; max: number } {
    if (slot.template.position === 'G') return { left: 99, max: 99 };
    const id = slot.template.id;
    const max = this.cardMaxCharges[id] ?? getMaxCardChargesForSlot(slot, this.lengthMode);
    const left = this.cardChargesLeft[id] ?? max;
    return { left, max };
  }

  public getCardCooldown(slot: MatchRosterSlot): number {
    if (slot.template.position === 'G') return 0;
    return this.cardCooldowns[slot.template.id] ?? 0;
  }

  public getMomentCandidateAvailabilities(
    moment: ScheduledKeyMoment,
    leg: 1 | 2 = 1
  ): Record<string, CardMomentAvailability> {
    const meta = KEY_MOMENT_SCENARIOS[moment.kind];
    const isDual = meta.cardCount === 2;
    const cands1 = getEligibleUserSlotsForMoment(this.homeTeam, moment, 1);
    const cands2 = isDual ? getEligibleUserSlotsForMoment(this.homeTeam, moment, 2) : [];

    const buildPoolMap = (slots: MatchRosterSlot[]): Record<string, CardMomentAvailability> => {
      const m: Record<string, CardMomentAvailability> = {};
      for (const s of slots) {
        const id = s.template.id;
        if (s.template.position === 'G') {
          m[id] = {
            status: 'READY',
            selectable: true,
            chargesLeft: 99,
            maxCharges: 99,
            cooldownLeft: 0,
            overloadPenalty: 0,
          };
          continue;
        }
        const { left, max } = this.getCardCharges(s);
        const cd = this.getCardCooldown(s);
        if (cd > 0) {
          m[id] = {
            status: 'COOLDOWN_LOCKED',
            selectable: false,
            chargesLeft: left,
            maxCharges: max,
            cooldownLeft: cd,
            overloadPenalty: 0,
          };
        } else if (left > 0) {
          m[id] = {
            status: 'READY',
            selectable: true,
            chargesLeft: left,
            maxCharges: max,
            cooldownLeft: 0,
            overloadPenalty: 0,
          };
        } else {
          m[id] = {
            status: 'EXHAUSTED_LOCKED',
            selectable: false,
            chargesLeft: 0,
            maxCharges: max,
            cooldownLeft: 0,
            overloadPenalty: 0,
          };
        }
      }
      return m;
    };

    const unionMap = new Map<string, MatchRosterSlot>();
    for (const s of [...cands1, ...cands2]) unionMap.set(s.template.id, s);
    const allSlots = [...unionMap.values()];
    const out = buildPoolMap(allSlots);

    const unlockPoolIfShort = (slots: MatchRosterSlot[], minSelectable: number) => {
      const need = Math.min(minSelectable, slots.length);
      let selCount = slots.filter((s) => out[s.template.id]?.selectable).length;
      if (selCount >= need) return;

      // 1st priority: promote EXHAUSTED_LOCKED (highest stamina first) to EMERGENCY_OVERLOAD (-6)
      const exhausted = slots
        .filter((s) => out[s.template.id]?.status === 'EXHAUSTED_LOCKED')
        .sort((a, b) => this.getPlayerStamina('HOME', b) - this.getPlayerStamina('HOME', a));
      for (const s of exhausted) {
        if (selCount >= need) break;
        const cur = out[s.template.id];
        out[s.template.id] = {
          ...cur,
          status: 'EMERGENCY_OVERLOAD',
          selectable: true,
          overloadPenalty: -6,
        };
        selCount += 1;
      }

      // 2nd priority: promote COOLDOWN_LOCKED (lowest cooldownLeft first, then highest chargesLeft & stamina) as EMERGENCY_OVERLOAD (-5 / -6)
      if (selCount < need) {
        const cooled = slots
          .filter((s) => out[s.template.id]?.status === 'COOLDOWN_LOCKED')
          .sort(
            (a, b) =>
              (out[a.template.id]?.cooldownLeft ?? 4) - (out[b.template.id]?.cooldownLeft ?? 4) ||
              (out[b.template.id]?.chargesLeft ?? 0) - (out[a.template.id]?.chargesLeft ?? 0) ||
              this.getPlayerStamina('HOME', b) - this.getPlayerStamina('HOME', a)
          );
        for (const s of cooled) {
          if (selCount >= need) break;
          const cur = out[s.template.id];
          const isExhausted = cur.chargesLeft <= 0;
          out[s.template.id] = {
            ...cur,
            status: 'EMERGENCY_OVERLOAD',
            selectable: true,
            overloadPenalty: isExhausted ? -6 : -5,
          };
          selCount += 1;
        }
      }
    };

    const requiredUnion = isDual ? 2 : 1;
    unlockPoolIfShort(allSlots, requiredUnion);
    if (leg === 1) unlockPoolIfShort(cands1, 1);
    if (leg === 2 && cands2.length > 0) unlockPoolIfShort(cands2, 1);

    const legSlots = leg === 2 ? cands2 : cands1;
    const filtered: Record<string, CardMomentAvailability> = {};
    for (const s of legSlots) {
      filtered[s.template.id] = out[s.template.id];
    }
    return filtered;
  }

  public getPlayerStamina(side: 'HOME' | 'AWAY', slot: MatchRosterSlot): number {
    return Math.round(this.playerStamina[`${side}:${slot.template.id}`] ?? 100);
  }

  private adjustPlayerStamina(side: 'HOME' | 'AWAY', slot: MatchRosterSlot, delta: number) {
    const key = `${side}:${slot.template.id}`;
    const curr = this.playerStamina[key] ?? 100;
    const next = Math.max(12, Math.min(100, curr + delta));
    this.playerStamina[key] = next;
    const st = this.ensureStatLine(slot, side);
    st.stamina = Math.round(next);
    st.minStamina = Math.min(st.minStamina, Math.round(next));
  }

  private syncLineEnergies(side: 'HOME' | 'AWAY') {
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

  public getSkaterCounts(isOvertime = false): {
    homeSkaters: number;
    awaySkaters: number;
    strengthForHome: StrengthBadge;
    homeHasPP: boolean;
    awayHasPP: boolean;
    shortestPenaltySec: number;
  } {
    const base = isOvertime ? 3 : 5;
    const hPens = this.activePenalties.filter((p) => p.side === 'HOME' && !p.isCoincidental);
    const aPens = this.activePenalties.filter((p) => p.side === 'AWAY' && !p.isCoincidental);

    const hDown = Math.min(2, hPens.length);
    const aDown = Math.min(2, aPens.length);

    let homeSkaters = Math.max(3, base - hDown) + (this.homeTeam.isGoaliePulled ? 1 : 0);
    let awaySkaters = Math.max(3, base - aDown) + (this.awayTeam.isGoaliePulled ? 1 : 0);
    if (isOvertime && (hDown > 0 || aDown > 0)) {
      // NHL OT rule: opponent gets extra skater instead of going below 3!
      homeSkaters = Math.min(5, 3 + aDown) + (this.homeTeam.isGoaliePulled ? 1 : 0);
      awaySkaters = Math.min(5, 3 + hDown) + (this.awayTeam.isGoaliePulled ? 1 : 0);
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
      homeHasPP: homeSkaters > awaySkaters && !this.homeTeam.isGoaliePulled,
      awayHasPP: awaySkaters > homeSkaters && !this.awayTeam.isGoaliePulled,
      shortestPenaltySec: allTimers.length > 0 ? Math.min(...allTimers) : 0,
    };
  }

  public shiftMomentum(delta: number) {
    this.momentum = Math.max(-100, Math.min(100, Math.round(this.momentum + delta)));
  }

  public useCoachTimeout(
    side: 'HOME' | 'AWAY',
    period: 1 | 2 | 3 | 4,
    clockSec: number
  ): boolean {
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
        this.consecutiveIceSec[`${side}:${sk.template.id}`] = 0;
      }
    }
    this.adjustPlayerStamina(side, team.goalie, 18);
    this.syncLineEnergies(side);
    this.icingLock[side] = false;
    this.shiftMomentum(side === 'HOME' ? 22 : -22);

    if (side === 'HOME') {
      for (const id of Object.keys(this.cardCooldowns)) {
        this.cardCooldowns[id] = Math.max(0, (this.cardCooldowns[id] ?? 0) - 1);
      }
      for (const id of Object.keys(this.cardChargesLeft)) {
        const max = this.cardMaxCharges[id] ?? 3;
        if (max < 99) {
          this.cardChargesLeft[id] = Math.min(max, (this.cardChargesLeft[id] ?? 0) + 1);
        }
      }
    }

    this.pushEvent({
      period,
      timeStr: formatClockAsc(clockSec),
      cumTimeStr: formatCumulativeClock(period, clockSec),
      teamSide: side,
      kind: 'TIMEOUT',
      importance: 'IMPORTANT',
      headline: `Oddechový čas: ${team.name}`,
      detail:
        side === 'HOME'
          ? 'Trenér uklidnil tým, doplnil +28 % energie, vrátil +1 nabití karet a zkrátil pauzy (cooldown) o 1 tah.'
          : 'Trenér uklidnil tým, zastavil tlak soupeře a doplnil +28 % energie všem formacím.',
    });
    return true;
  }

  public togglePullGoalie(
    side: 'HOME' | 'AWAY',
    pulled: boolean,
    period: 1 | 2 | 3 | 4,
    clockSec: number
  ) {
    const team = side === 'HOME' ? this.homeTeam : this.awayTeam;
    if (team.isGoaliePulled === pulled) return;
    team.isGoaliePulled = pulled;

    this.pushEvent({
      period,
      timeStr: formatClockAsc(clockSec),
      cumTimeStr: formatCumulativeClock(period, clockSec),
      teamSide: side,
      kind: 'GOALIE_PULL',
      importance: 'IMPORTANT',
      headline: pulled
        ? `${team.goalie.template.lastName} opouští branku — hra bez gólmana!`
        : `${team.goalie.template.lastName} se vrací zpět do brankoviště`,
      detail: pulled
        ? `${team.name} zkouší vabank s šestým hráčem v poli!`
        : 'Tým znovu obsazuje branku před pokračováním hry.',
    });
  }

  public swapActiveGoalie(
    side: 'HOME' | 'AWAY',
    period: 1 | 2 | 3 | 4,
    clockSec: number,
    reasonText?: string
  ): boolean {
    const team = side === 'HOME' ? this.homeTeam : this.awayTeam;
    if (team.starterGoalie.template.id === team.backupGoalie.template.id) return false;

    const outgoing = team.goalie;
    const nextRole = team.activeGoalieRole === 'STARTER' ? 'BACKUP' : 'STARTER';
    const incoming = nextRole === 'BACKUP' ? team.backupGoalie : team.starterGoalie;
    team.activeGoalieRole = nextRole;
    team.goalie = incoming;
    team.isGoaliePulled = false;

    this.shiftMomentum(side === 'HOME' ? 10 : -10);
    this.pushEvent({
      period,
      timeStr: formatClockAsc(clockSec),
      cumTimeStr: formatCumulativeClock(period, clockSec),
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

  public buildMomentTimestampsForPeriod(period: 1 | 2 | 3 | 4): number[] {
    const preset = MATCH_LENGTH_PRESETS[this.lengthMode];
    if (period === 4) {
      const cnt = preset.otMoments;
      const out: number[] = [];
      for (let i = 0; i < cnt; i++) {
        out.push(Math.round(55 + (i * 210) / Math.max(1, cnt) + Math.random() * 45));
      }
      return out.sort((a, b) => a - b);
    }
    const [minC, maxC] = preset.momentsRange;
    const cnt = minC + Math.floor(Math.random() * (maxC - minC + 1));
    const seg = 1060 / cnt;
    const out: number[] = [];
    for (let i = 0; i < cnt; i++) {
      out.push(Math.min(1170, Math.round(70 + i * seg + Math.random() * (seg * 0.6))));
    }
    return out.sort((a, b) => a - b);
  }

  public getUnavailablePlayerIds(side: 'HOME' | 'AWAY'): Set<string> {
    const out = new Set<string>();
    for (const p of this.activePenalties) {
      if (p.side === side && p.remainingSec > 0) {
        out.add(p.player.template.id);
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

  public createDynamicMomentAt(
    period: 1 | 2 | 3 | 4,
    clockSec: number,
    forceKind?: KeyMomentKind
  ): ScheduledKeyMoment {
    const preset = MATCH_LENGTH_PRESETS[this.lengthMode];
    const isOT = period === 4;
    const counts = this.getSkaterCounts(isOT);
    const isClutch = isOT || (period === 3 && clockSec >= 980);

    // Line selection weighted by tactics.rotation, active shift continuity, and unlocked (cooldown === 0) skaters
    const rot = this.tactics.rotation;
    const baseWeights: Record<1 | 2 | 3 | 4, number> =
      isClutch || counts.homeHasPP
        ? rot === 'FOUR_LINES_FRESH'
          ? { 1: 38, 2: 34, 3: 20, 4: 8 }
          : { 1: 48, 2: 34, 3: 14, 4: 4 }
        : rot === 'STARS_HEAVY'
        ? { 1: 40, 2: 34, 3: 18, 4: 8 }
        : rot === 'FOUR_LINES_FRESH'
        ? { 1: 27, 2: 26, 3: 25, 4: 22 }
        : { 1: 32, 2: 30, 3: 22, 4: 16 };

    const homeUnavailable = this.getUnavailablePlayerIds('HOME');
    const lineNums: Array<1 | 2 | 3 | 4> = [1, 2, 3, 4];
    const lineWeights = lineNums.map((ln) => {
      if (this.icingLock.HOME) return ln === this.lastActiveHomeLineNum ? 100 : 0;
      const line = this.homeTeam.lines[ln - 1];
      const skaters = ln === 4 ? [line.lw, line.c, line.rw] : [line.lw, line.c, line.rw, line.ld, line.rd];
      const unlockedCount = skaters.filter(
        (s) => !homeUnavailable.has(s.template.id) && (this.cardCooldowns[s.template.id] ?? 0) === 0
      ).length;
      const freshnessMult = unlockedCount >= 3 ? 1.45 : unlockedCount >= 2 ? 1.05 : unlockedCount === 1 ? 0.65 : 0.2;
      const continuityBonus = ln === this.lastActiveHomeLineNum && unlockedCount >= 2 ? 1.15 : 1.0;
      return Math.max(1, baseWeights[ln] * freshnessMult * continuityBonus);
    });
    const weightSum = lineWeights.reduce((a, b) => a + b, 0);
    let rW = Math.random() * weightSum;
    let userLineNumber: 1 | 2 | 3 | 4 = 1;
    for (let i = 0; i < lineNums.length; i++) {
      rW -= lineWeights[i];
      if (rW <= 0) {
        userLineNumber = lineNums[i];
        break;
      }
    }

    const lineRoll = Math.random();
    const aiLineNumber: 1 | 2 | 3 | 4 = this.icingLock.AWAY
      ? this.lastActiveAwayLineNum
      : lineRoll < 0.36
      ? 1
      : lineRoll < 0.68
      ? 2
      : lineRoll < 0.88
      ? 3
      : 4;

    let kind: KeyMomentKind;
    if (forceKind) {
      kind = forceKind;
    } else if (this.homeTeam.isGoaliePulled) {
      kind = 'COMBO_6V5_SIEGE';
    } else if (this.awayTeam.isGoaliePulled) {
      if (Math.random() < 0.58) {
        kind = Math.random() < 0.55 ? 'BREAKAWAY' : 'WRIST_SLOT';
      } else {
        kind = Math.random() < 0.5 ? 'SHOT_BLOCK' : 'POKE_DEFENSE';
      }
    } else {
      // Tactical risk influences Attack vs Defense share!
      let attackProb = 0.55 + this.momentum * 0.0018;
      if (this.tactics.risk === 'HIGH_PRESSURE') attackProb += 0.1;
      if (this.tactics.risk === 'CAUTIOUS') attackProb -= 0.08;
      if (counts.homeHasPP) attackProb += 0.22;
      if (counts.awayHasPP) attackProb -= 0.22;
      attackProb = Math.min(0.84, Math.max(0.24, attackProb));

      const isAttack = Math.random() < attackProb;
      let comboProb = preset.comboChance;
      if (this.tactics.shooting === 'PATIENT_COMBO') comboProb += 0.15;
      if (counts.homeSkaters >= 5 && counts.awaySkaters <= 3) comboProb += 0.28;
      const isCombo = Math.random() < comboProb;

      if (isAttack) {
        if (isCombo) {
          const comboAttack: KeyMomentKind[] =
            this.tactics.shooting === 'SHOOT_OFTEN'
              ? ['COMBO_POINT_TIP', 'COMBO_2ON1_RUSH', 'COMBO_PASS_ONETIMER']
              : this.tactics.shooting === 'PATIENT_COMBO'
              ? ['COMBO_PASS_ONETIMER', 'COMBO_PASS_ONETIMER', 'COMBO_2ON1_RUSH']
              : ['COMBO_PASS_ONETIMER', 'COMBO_POINT_TIP', 'COMBO_2ON1_RUSH'];
          kind = comboAttack[Math.floor(Math.random() * comboAttack.length)];
        } else {
          const singleAttack: KeyMomentKind[] =
            this.tactics.shooting === 'SHOOT_OFTEN'
              ? ['WRIST_SLOT', 'CREASE_REBOUND', 'POINT_DEFLECTION', 'FACEOFF_PLAY', 'BREAKAWAY']
              : this.tactics.shooting === 'PATIENT_COMBO'
              ? ['ONE_TIMER', 'BREAKAWAY', 'WRIST_SLOT', 'FACEOFF_PLAY']
              : ['WRIST_SLOT', 'ONE_TIMER', 'POINT_DEFLECTION', 'CREASE_REBOUND', 'BREAKAWAY', 'FACEOFF_PLAY'];
          kind = singleAttack[Math.floor(Math.random() * singleAttack.length)];
        }
      } else {
        if (isCombo) {
          kind = counts.awayHasPP ? 'COMBO_PK_CREASE_CRISIS' : 'COMBO_DEFEND_2ON1';
        } else if (counts.awayHasPP) {
          kind = Math.random() < 0.6 ? 'GOALIE_PK_STAND' : 'SHOT_BLOCK';
        } else if (this.tactics.risk === 'HIGH_PRESSURE' && Math.random() < 0.45) {
          kind = Math.random() < 0.5 ? 'COMBO_DEFEND_2ON1' : 'POKE_DEFENSE';
        } else {
          // Never schedule GOALIE_PK_STAND during 5v5 or user Power Play!
          const singleDef: KeyMomentKind[] = ['SHOT_BLOCK', 'BOARD_HIT', 'POKE_DEFENSE'];
          kind = singleDef[Math.floor(Math.random() * singleDef.length)];
        }
      }
    }

    const playSide: 'LEFT' | 'RIGHT' = Math.random() < 0.5 ? 'RIGHT' : 'LEFT';
    const unavailableHomeIds = [...homeUnavailable];
    const unavailableAwayIds = [...this.getUnavailablePlayerIds('AWAY')];
    const homeOnIceSlots = getActiveSkatersOnIce(this.homeTeam, userLineNumber, {
      period,
      isPowerPlay: counts.homeHasPP,
      isShortHanded: counts.awayHasPP,
      skatersCount: counts.homeSkaters,
      isGoaliePulled: this.homeTeam.isGoaliePulled,
      unavailableIds: homeUnavailable,
      cooldownMap: this.cardCooldowns,
      staminaMap: this.playerStamina,
      side: 'HOME',
    });
    const awayOnIceSlots = getActiveSkatersOnIce(this.awayTeam, aiLineNumber, {
      period,
      isPowerPlay: counts.awayHasPP,
      isShortHanded: counts.homeHasPP,
      skatersCount: counts.awaySkaters,
      isGoaliePulled: this.awayTeam.isGoaliePulled,
      unavailableIds: new Set(unavailableAwayIds),
      staminaMap: this.playerStamina,
      side: 'AWAY',
    });

    return {
      id: `km-p${period}-${Math.round(clockSec)}-${this.eventCounter}`,
      period,
      clockSec,
      timeStr: formatClockAsc(clockSec),
      cumTimeStr: formatCumulativeClock(period, clockSec),
      userLineNumber,
      aiLineNumber,
      kind,
      isPowerPlay: counts.homeHasPP,
      isShortHanded: counts.awayHasPP,
      isEmptyNetRisk: this.homeTeam.isGoaliePulled || this.awayTeam.isGoaliePulled,
      strengthBadge: counts.strengthForHome,
      isClutch,
      faceoffSide: playSide,
      playSide,
      homeSkatersCount: counts.homeSkaters,
      awaySkatersCount: counts.awaySkaters,
      unavailableHomeIds,
      unavailableAwayIds,
      homeOnIceIds: homeOnIceSlots.map((s) => s.template.id),
      awayOnIceIds: awayOnIceSlots.map((s) => s.template.id),
    };
  }

  /**
   * Pozadí zápasu mezi klíčovými momenty — 0 % NÁHODNÝCH GÓLŮ!
   * Plně využívá 24/18 sub-atributů, frontu trestů, icingLock, hity, bloky, tyčky, komerční přestávky a energii.
   */
  public simulateBackgroundTick(
    period: 1 | 2 | 3 | 4,
    clockSec: number,
    elapsedDeltaSec = 36
  ): { zone: 'DEF' | 'NEU' | 'OFF'; tickerText: string; activeLineNum: 1 | 2 | 3 | 4 } {
    const pIdx = Math.min(3, period - 1);
    const timeStr = formatClockAsc(clockSec);
    const cumTimeStr = formatCumulativeClock(period, clockSec);
    const isOT = period === 4;

    // 1. Tick active penalties down!
    const expired: ActivePenalty[] = [];
    this.activePenalties = this.activePenalties.filter((pen) => {
      pen.remainingSec -= elapsedDeltaSec;
      if (pen.remainingSec <= 0) {
        expired.push(pen);
        return false;
      }
      return true;
    });
    for (const ex of expired) {
      const tName = ex.side === 'HOME' ? this.homeTeam.name : this.awayTeam.name;
      this.pushEvent({
        period,
        timeStr,
        cumTimeStr,
        teamSide: ex.side,
        kind: 'PENALTY_END',
        importance: 'DETAIL',
        headline: `${tName} hraje v plném počtu`,
        detail: `${ex.player.template.lastName} se vrací z trestné lavice na led.`,
      });
    }

    const counts = this.getSkaterCounts(isOT);

    // Choose active line/unit respecting icingLock, PP/PK special teams & rotation tactics!
    const pickEvenStrengthLine = (team: MatchTeamSetup, side: 'HOME' | 'AWAY'): MatchLineUnit => {
      if (this.icingLock[side]) return team.lines[0];
      const tickIdx = side === 'HOME' ? this.homeUnitTickIndex++ : this.awayUnitTickIndex++;
      if (side === 'HOME') {
        if (this.tactics.rotation === 'STARS_HEAVY') {
          const seq = [0, 1, 0, 1, 2, 0, 1, 3];
          return team.lines[seq[tickIdx % seq.length]];
        }
        if (this.tactics.rotation === 'FOUR_LINES_FRESH') {
          return team.lines[tickIdx % 4];
        }
      }
      const seq = [0, 1, 2, 0, 1, 3, 2, 0, 1];
      return team.lines[seq[tickIdx % seq.length]];
    };

    const hLine = pickEvenStrengthLine(this.homeTeam, 'HOME');
    const aLine = pickEvenStrengthLine(this.awayTeam, 'AWAY');
    this.lastActiveHomeLineNum = hLine.lineNumber;
    this.lastActiveAwayLineNum = aLine.lineNumber;

    // Resolve actual skaters on ice (PP/PK/OT/5v5) so PK defenders drain WAY more than PP attackers!
    const collectRosterSkaters = (team: MatchTeamSetup): MatchRosterSlot[] => {
      const map = new Map<string, MatchRosterSlot>();
      for (const l of team.lines) {
        for (const sk of [l.lw, l.c, l.rw, l.ld, l.rd]) {
          if (!map.has(sk.template.id)) map.set(sk.template.id, sk);
        }
      }
      for (const unit of [...team.ppUnits, ...team.pkUnits, ...team.otUnits]) {
        for (const sk of unit) {
          if (!map.has(sk.template.id)) map.set(sk.template.id, sk);
        }
      }
      return [...map.values()];
    };

    const pickSpecialTeamUnit = (
      units: MatchRosterSlot[][],
      side: 'HOME' | 'AWAY',
      maxCount: number
    ): MatchRosterSlot[] => {
      const u0 = units[0] ?? [];
      const u1 = units[1] ?? u0;
      const avgSta = (u: MatchRosterSlot[]) =>
        u.length === 0
          ? 100
          : u.reduce((s, sk) => s + (this.playerStamina[`${side}:${sk.template.id}`] ?? 100), 0) /
            u.length;
      // Keep tired PK1 on ice when iced; otherwise swap to fresher unit when avg stamina < 56%
      const useSecond =
        !this.icingLock[side] && u1.length > 0 && avgSta(u0) < 56 && avgSta(u1) > avgSta(u0) + 6;
      const chosen = useSecond ? u1 : u0;
      return chosen.slice(0, maxCount);
    };

    const getSituationForSide = (side: 'HOME' | 'AWAY') => {
      const mySk = side === 'HOME' ? counts.homeSkaters : counts.awaySkaters;
      const oppSk = side === 'HOME' ? counts.awaySkaters : counts.homeSkaters;
      const myPulled = side === 'HOME' ? this.homeTeam.isGoaliePulled : this.awayTeam.isGoaliePulled;
      const oppPulled = side === 'HOME' ? this.awayTeam.isGoaliePulled : this.homeTeam.isGoaliePulled;
      const isPP = mySk > oppSk && !myPulled;
      const isPK = mySk < oppSk && !oppPulled;
      const is3v5 = isPK && mySk <= 3 && !isOT;
      const isDefending6v5 = oppPulled && !isPK;
      const isAttacking6v5 = myPulled;
      return { mySk, oppSk, isPP, isPK, is3v5, isDefending6v5, isAttacking6v5 };
    };

    // 2. Track Individual Player Stamina, Consecutive Shift Time, TOI, PP/PK TOI & Goalie Stamina
    const homeTacticsDrainMult =
      (this.tactics.risk === 'HIGH_PRESSURE' ? 1.18 : this.tactics.risk === 'CAUTIOUS' ? 0.88 : 1.0) *
      (this.tactics.physical === 'HEAVY_HITS' ? 1.12 : this.tactics.physical === 'DISCIPLINED' ? 0.94 : 1.0);

    const updateTeamStaminaAndToi = (
      team: MatchTeamSetup,
      evenLine: MatchLineUnit,
      side: 'HOME' | 'AWAY'
    ): { onIce: MatchRosterSlot[]; avgSta: number; isPK: boolean } => {
      const sit = getSituationForSide(side);
      const unavailable = this.getUnavailablePlayerIds(side);
      const rawOnIce = sit.isPP
        ? pickSpecialTeamUnit(team.ppUnits, side, Math.min(5, sit.mySk))
        : sit.isPK
        ? pickSpecialTeamUnit(team.pkUnits, side, sit.is3v5 ? 3 : 4)
        : isOT
        ? pickSpecialTeamUnit(team.otUnits, side, 3)
        : [evenLine.lw, evenLine.c, evenLine.rw, evenLine.ld, evenLine.rd];

      const onIceIds = new Set<string>();
      const onIce: MatchRosterSlot[] = [];
      for (const sk of rawOnIce) {
        if (!sk || onIceIds.has(sk.template.id) || unavailable.has(sk.template.id)) continue;
        onIceIds.add(sk.template.id);
        onIce.push(sk);
      }
      const targetIceCount = Math.max(3, Math.min(6, sit.mySk));
      if (onIce.length < targetIceCount) {
        const replacements = collectRosterSkaters(team)
          .filter((sk) => !onIceIds.has(sk.template.id) && !unavailable.has(sk.template.id))
          .sort((a, b) => b.ovr - a.ovr);
        for (const r of replacements) {
          if (onIce.length >= targetIceCount) break;
          onIceIds.add(r.template.id);
          onIce.push(r);
        }
      }
      const situationMult = sit.is3v5
        ? 2.15
        : sit.isPK
        ? 1.78
        : sit.isDefending6v5
        ? 1.6
        : isOT
        ? 1.35
        : sit.isAttacking6v5
        ? 1.22
        : sit.isPP
        ? 0.76
        : 1.06;

      const tacMult = side === 'HOME' ? homeTacticsDrainMult : 1.0;

      for (const sk of collectRosterSkaters(team)) {
        const key = `${side}:${sk.template.id}`;
        const st = this.ensureStatLine(sk, side);
        const vyd = getEffectiveSkaterSubAttributes(sk.template, sk.instance).vyd;
        const vydNorm = Math.max(0, Math.min(1, (vyd - 50) / 49));
        const curr = this.playerStamina[key] ?? 100;

        if (onIceIds.has(sk.template.id)) {
          const prevConsec = this.consecutiveIceSec[key] ?? 0;
          const nextConsec = prevConsec + elapsedDeltaSec;
          this.consecutiveIceSec[key] = nextConsec;
          const shiftDurationMult =
            nextConsec > 80 ? 1.68 : nextConsec > 42 ? 1.34 : 1.0;
          const vydFactor = 1.48 - 0.84 * vydNorm;
          const drain =
            elapsedDeltaSec * 0.165 * vydFactor * situationMult * shiftDurationMult * tacMult;
          const nextSta = Math.max(12, Math.min(100, curr - drain));
          this.playerStamina[key] = nextSta;
          st.stamina = Math.round(nextSta);
          st.minStamina = Math.min(st.minStamina, Math.round(nextSta));
          st.toiSec += elapsedDeltaSec;
          if (sit.isPP) st.ppToiSec += elapsedDeltaSec;
          if (sit.isPK) st.pkToiSec += elapsedDeltaSec;
          st.shifts += prevConsec === 0 ? 1 : 0;
        } else {
          this.consecutiveIceSec[key] = 0;
          const wearCap = Math.max(75, 100 - (st.toiSec / 60) * (1.05 - 0.45 * vydNorm));
          const recover = elapsedDeltaSec * 0.135 * (0.8 + 0.42 * vydNorm);
          const nextSta = curr < wearCap ? Math.min(wearCap, curr + recover) : curr;
          this.playerStamina[key] = nextSta;
          st.stamina = Math.round(nextSta);
        }
      }

      if (!team.isGoaliePulled) {
        const gKey = `${side}:${team.goalie.template.id}`;
        const gSt = this.ensureStatLine(team.goalie, side);
        gSt.goalieSec += elapsedDeltaSec;
        const gOdl = getEffectiveGoalieSubAttributes(team.goalie.template, team.goalie.instance).odl;
        const gOdlFactor = 1.3 - 0.55 * Math.max(0, Math.min(1, (gOdl - 50) / 49));
        const gDrain = elapsedDeltaSec * (sit.isPK ? 0.045 : 0.015) * gOdlFactor;
        const gNext = Math.max(35, (this.playerStamina[gKey] ?? 100) - gDrain);
        this.playerStamina[gKey] = gNext;
        gSt.stamina = Math.round(gNext);
        gSt.minStamina = Math.min(gSt.minStamina, Math.round(gNext));
      }

      this.syncLineEnergies(side);
      const avgSta =
        onIce.length === 0
          ? 100
          : onIce.reduce((s, sk) => s + (this.playerStamina[`${side}:${sk.template.id}`] ?? 100), 0) /
            onIce.length;
      return { onIce, avgSta, isPK: sit.isPK };
    };

    const hIceState = updateTeamStaminaAndToi(this.homeTeam, hLine, 'HOME');
    const aIceState = updateTeamStaminaAndToi(this.awayTeam, aLine, 'AWAY');

    // Clear icingLock after this shift
    this.icingLock.HOME = false;
    this.icingLock.AWAY = false;

    // 3. Commercial break check (up to 3 per reg period)
    if (
      period <= 3 &&
      this.commercialBreaksUsed[pIdx] < 3 &&
      ((clockSec >= 340 && this.commercialBreaksUsed[pIdx] === 0) ||
        (clockSec >= 610 && this.commercialBreaksUsed[pIdx] === 1) ||
        (clockSec >= 860 && this.commercialBreaksUsed[pIdx] === 2)) &&
      Math.random() < 0.35
    ) {
      this.commercialBreaksUsed[pIdx] += 1;
      for (const [side, team] of [
        ['HOME', this.homeTeam],
        ['AWAY', this.awayTeam],
      ] as const) {
        for (const sk of collectRosterSkaters(team)) {
          this.adjustPlayerStamina(side, sk, 9);
          this.consecutiveIceSec[`${side}:${sk.template.id}`] = 0;
        }
        this.syncLineEnergies(side);
      }
      const txt = formatStoppageText('COMMERCIAL', this.homeTeam.name);
      this.pushEvent({
        period,
        timeStr,
        cumTimeStr,
        teamSide: 'HOME',
        kind: 'STOPPAGE',
        importance: 'DETAIL',
        headline: txt.headline,
        detail: txt.detail,
      });
      return {
        zone: 'NEU',
        tickerText: 'Komerční přestávka — týmy doplňují Staminu před vhazováním.',
        activeLineNum: hLine.lineNumber,
      };
    }

    // 4. Faceoff (real VHA + SÍL + individual Stamina!)
    const pickFaceoffCenter = (ice: MatchRosterSlot[], fallback: MatchRosterSlot): MatchRosterSlot => {
      if (ice.length === 0) return fallback;
      const center = ice.find((s) => s.assignedSlot === 'C');
      if (center) return center;
      return ice.reduce((best, cur) => {
        const bV = getEffectiveSkaterSubAttributes(best.template, best.instance).vha;
        const cV = getEffectiveSkaterSubAttributes(cur.template, cur.instance).vha;
        return cV > bV ? cur : best;
      }, ice[0]);
    };
    const hCenter = pickFaceoffCenter(hIceState.onIce, hLine.c);
    const aCenter = pickFaceoffCenter(aIceState.onIce, aLine.c);
    const hC = getEffectiveSkaterSubAttributes(hCenter.template, hCenter.instance, {
      energy: this.getPlayerStamina('HOME', hCenter),
    });
    const aC = getEffectiveSkaterSubAttributes(aCenter.template, aCenter.instance, {
      energy: this.getPlayerStamina('AWAY', aCenter),
    });
    const fo = resolveLogisticDuel(
      0.85 * hC.vha + 0.15 * hC.sil + 1.5,
      0.85 * aC.vha + 0.15 * aC.sil,
      0.055,
      0,
      hC.kon
    );
    this.homeStats.faceoffsTotal += 1;
    this.awayStats.faceoffsTotal += 1;
    this.ensureStatLine(hCenter, 'HOME').faceoffsTaken += 1;
    this.ensureStatLine(aCenter, 'AWAY').faceoffsTaken += 1;
    if (fo.success) {
      this.homeStats.faceoffsWon += 1;
      this.homeStats.periodFaceoffsWon[pIdx] += 1;
      this.ensureStatLine(hCenter, 'HOME').faceoffsWon += 1;
      this.shiftMomentum(2);
    } else {
      this.awayStats.faceoffsWon += 1;
      this.awayStats.periodFaceoffsWon[pIdx] += 1;
      this.ensureStatLine(aCenter, 'AWAY').faceoffsWon += 1;
      this.shiftMomentum(-2);
    }

    const roll = Math.random();

    // 5. Real Penalties (tired defenders commit noticeably more tripping/hooking fouls!)
    const homeFoulsMult =
      this.refereeStrictness *
      (this.tactics.physical === 'HEAVY_HITS'
        ? 1.48
        : this.tactics.physical === 'DISCIPLINED'
        ? 0.58
        : 1.0) *
      (hIceState.avgSta < 52 ? 1.18 : 1.0);
    const awayFoulsMult = aIceState.avgSta < 52 ? 1.18 : 1.0;
    const fatiguePenaltyBoost =
      hIceState.avgSta < 52 || aIceState.avgSta < 52 ? 1.18 : 1.0;
    if (
      !isOT &&
      this.activePenalties.length < 3 &&
      roll < 0.085 * this.refereeStrictness * fatiguePenaltyBoost
    ) {
      const offendingSide: 'HOME' | 'AWAY' =
        Math.random() < homeFoulsMult / (homeFoulsMult + awayFoulsMult) ? 'HOME' : 'AWAY';
      const offTeam = offendingSide === 'HOME' ? this.homeTeam : this.awayTeam;
      const oppTeam = offendingSide === 'HOME' ? this.awayTeam : this.homeTeam;
      const offLine = offendingSide === 'HOME' ? hLine : aLine;
      const oppLine = offendingSide === 'HOME' ? aLine : hLine;
      const offIce = offendingSide === 'HOME' ? hIceState.onIce : aIceState.onIce;
      const offStats = offendingSide === 'HOME' ? this.homeStats : this.awayStats;
      const oppStats = offendingSide === 'HOME' ? this.awayStats : this.homeStats;

      const candidates =
        offIce.length > 0 ? offIce : [offLine.lw, offLine.c, offLine.rw, offLine.ld, offLine.rd];
      // Lower DIS + higher fatigue (lower Stamina) increases foul chance!
      const offender = candidates.reduce((worst, cur) => {
        const wSta = this.getPlayerStamina(offendingSide, worst);
        const cSta = this.getPlayerStamina(offendingSide, cur);
        const wD =
          getEffectiveSkaterSubAttributes(worst.template, worst.instance).dis -
          (100 - wSta) * 0.28 -
          Math.random() * 14;
        const cD =
          getEffectiveSkaterSubAttributes(cur.template, cur.instance).dis -
          (100 - cSta) * 0.28 -
          Math.random() * 14;
        return cD < wD ? cur : worst;
      }, candidates[0]);

      const reasons = [
        'hákování',
        'podražení',
        'nedovolené bránění',
        'držení',
        'krosček',
        'seknutí',
        'zdržování hry (puk mimo hřiště)',
      ];
      const reason = reasons[Math.floor(Math.random() * reasons.length)];
      const typeRoll = Math.random();

      if (typeRoll < 0.07) {
        // Fight! 5m + 5m coincidental
        const oppFighter = oppLine.rd;
        this.activePenalties.push(
          {
            id: `pen-${this.penCounter++}`,
            side: offendingSide,
            player: offender,
            remainingSec: 300,
            totalSec: 300,
            isMajor: true,
            isDoubleMinor: false,
            isCoincidental: true,
            reason: 'bitka',
          },
          {
            id: `pen-${this.penCounter++}`,
            side: offendingSide === 'HOME' ? 'AWAY' : 'HOME',
            player: oppFighter,
            remainingSec: 300,
            totalSec: 300,
            isMajor: true,
            isDoubleMinor: false,
            isCoincidental: true,
            reason: 'bitka',
          }
        );
        offStats.penaltyMinutes += 5;
        offStats.periodPIM[pIdx] += 5;
        oppStats.penaltyMinutes += 5;
        oppStats.periodPIM[pIdx] += 5;
        this.ensureStatLine(offender, offendingSide).pim += 5;
        this.ensureStatLine(oppFighter, offendingSide === 'HOME' ? 'AWAY' : 'HOME').pim += 5;
        const txt = formatPenaltyText(
          'FIGHT',
          offTeam.name,
          offender.template.fullName,
          'bitka',
          oppFighter.template.fullName
        );
        this.pushEvent({
          period,
          timeStr,
          cumTimeStr,
          teamSide: offendingSide,
          kind: 'PENALTY',
          importance: 'PENALTY',
          headline: txt.headline,
          detail: txt.detail,
        });
        return { zone: 'NEU', tickerText: txt.headline, activeLineNum: hLine.lineNumber };
      } else if (typeRoll < 0.14) {
        // Coincidental 2+2 -> 4v4!
        const oppPen = oppLine.lw;
        this.activePenalties.push(
          {
            id: `pen-${this.penCounter++}`,
            side: offendingSide,
            player: offender,
            remainingSec: 120,
            totalSec: 120,
            isMajor: false,
            isDoubleMinor: false,
            isCoincidental: false,
            reason,
          },
          {
            id: `pen-${this.penCounter++}`,
            side: offendingSide === 'HOME' ? 'AWAY' : 'HOME',
            player: oppPen,
            remainingSec: 120,
            totalSec: 120,
            isMajor: false,
            isDoubleMinor: false,
            isCoincidental: false,
            reason: 'hrubost',
          }
        );
        offStats.penaltyMinutes += 2;
        offStats.periodPIM[pIdx] += 2;
        oppStats.penaltyMinutes += 2;
        oppStats.periodPIM[pIdx] += 2;
        this.ensureStatLine(offender, offendingSide).pim += 2;
        this.ensureStatLine(oppPen, offendingSide === 'HOME' ? 'AWAY' : 'HOME').pim += 2;
        const txt = formatPenaltyText(
          'COINCIDENTAL',
          offTeam.name,
          offender.template.fullName,
          reason,
          oppPen.template.fullName
        );
        this.pushEvent({
          period,
          timeStr,
          cumTimeStr,
          teamSide: offendingSide,
          kind: 'PENALTY',
          importance: 'PENALTY',
          headline: txt.headline,
          detail: txt.detail,
        });
        return { zone: 'NEU', tickerText: txt.headline, activeLineNum: hLine.lineNumber };
      } else if (typeRoll < 0.21) {
        // Bench minor — too many men
        this.activePenalties.push({
          id: `pen-${this.penCounter++}`,
          side: offendingSide,
          player: offender,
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
        this.ensureStatLine(offender, offendingSide).pim += 2;
        const txt = formatPenaltyText('BENCH', offTeam.name, offender.template.fullName, reason);
        this.pushEvent({
          period,
          timeStr,
          cumTimeStr,
          teamSide: offendingSide,
          kind: 'PENALTY',
          importance: 'PENALTY',
          headline: txt.headline,
          detail: txt.detail,
        });
        return { zone: 'NEU', tickerText: txt.headline, activeLineNum: hLine.lineNumber };
      } else if (typeRoll < 0.26) {
        // Double minor 2+2
        this.activePenalties.push({
          id: `pen-${this.penCounter++}`,
          side: offendingSide,
          player: offender,
          remainingSec: 240,
          totalSec: 240,
          isMajor: false,
          isDoubleMinor: true,
          isCoincidental: false,
          reason: 'vysoká hůl / hrubost',
        });
        offStats.penaltyMinutes += 4;
        offStats.periodPIM[pIdx] += 4;
        oppStats.powerPlays += 1;
        this.ensureStatLine(offender, offendingSide).pim += 4;
        const txt = formatPenaltyText(
          'DOUBLE_MINOR',
          offTeam.name,
          offender.template.fullName,
          'vysoká hůl / hrubost'
        );
        this.pushEvent({
          period,
          timeStr,
          cumTimeStr,
          teamSide: offendingSide,
          kind: 'PENALTY',
          importance: 'PENALTY',
          headline: txt.headline,
          detail: txt.detail,
        });
        return { zone: 'NEU', tickerText: txt.headline, activeLineNum: hLine.lineNumber };
      } else if (typeRoll < 0.28 && this.tactics.physical === 'HEAVY_HITS') {
        // Rare 5m + Game Misconduct!
        this.activePenalties.push({
          id: `pen-${this.penCounter++}`,
          side: offendingSide,
          player: offender,
          remainingSec: 300,
          totalSec: 300,
          isMajor: true,
          isDoubleMinor: false,
          isCoincidental: false,
          reason: 'zásah do oblasti hlavy',
        });
        offStats.penaltyMinutes += 25;
        offStats.periodPIM[pIdx] += 25;
        oppStats.powerPlays += 1;
        const offSt = this.ensureStatLine(offender, offendingSide);
        offSt.pim += 25;
        offSt.injuryOccurred = {
          status: 'SUSPENDED',
          games: 1,
          note: 'Disciplinární stopka (DKU)',
        };
        const txt = formatPenaltyText(
          'GAME_MISCONDUCT',
          offTeam.name,
          offender.template.fullName,
          'zásah do oblasti hlavy'
        );
        this.pushEvent({
          period,
          timeStr,
          cumTimeStr,
          teamSide: offendingSide,
          kind: 'PENALTY',
          importance: 'IMPORTANT',
          headline: txt.headline,
          detail: txt.detail,
        });
        return { zone: 'NEU', tickerText: txt.headline, activeLineNum: hLine.lineNumber };
      } else {
        // Standard 2m minor
        this.activePenalties.push({
          id: `pen-${this.penCounter++}`,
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
        this.shiftMomentum(offendingSide === 'HOME' ? -8 : 8);
        const txt = formatPenaltyText('MINOR', offTeam.name, offender.template.fullName, reason);
        this.pushEvent({
          period,
          timeStr,
          cumTimeStr,
          teamSide: offendingSide,
          kind: 'PENALTY',
          importance: 'PENALTY',
          headline: `${txt.headline}`,
          detail: `${txt.detail} Přesilovka pro ${oppTeam.shortCode}.`,
        });
        return { zone: 'NEU', tickerText: txt.headline, activeLineNum: hLine.lineNumber };
      }
    }

    // 6. Regular Play (ZERO GOALS — only Shots/Saves, Shots Wide, Posts, Hits, Blocks, Stoppages, Broken Sticks, Injuries!)
    const homeAttackShare =
      0.5 +
      (counts.homeHasPP ? 0.16 : counts.awayHasPP ? -0.16 : 0) +
      (this.tactics.risk === 'HIGH_PRESSURE' ? 0.06 : this.tactics.risk === 'CAUTIOUS' ? -0.05 : 0) +
      this.momentum * 0.0012;

    const attSide: 'HOME' | 'AWAY' = Math.random() < homeAttackShare ? 'HOME' : 'AWAY';
    const defSide: 'HOME' | 'AWAY' = attSide === 'HOME' ? 'AWAY' : 'HOME';
    const attTeam = attSide === 'HOME' ? this.homeTeam : this.awayTeam;
    const defTeam = attSide === 'HOME' ? this.awayTeam : this.homeTeam;
    const attLine = attSide === 'HOME' ? hLine : aLine;
    const defLine = attSide === 'HOME' ? aLine : hLine;
    const attStats = attSide === 'HOME' ? this.homeStats : this.awayStats;
    const defStats = attSide === 'HOME' ? this.awayStats : this.homeStats;

    if (attSide === 'HOME') this.homeStats.timeInAttackSec += Math.round(elapsedDeltaSec * 0.65);
    else this.awayStats.timeInAttackSec += Math.round(elapsedDeltaSec * 0.65);

    const attIce = attSide === 'HOME' ? hIceState.onIce : aIceState.onIce;
    const defIce = defSide === 'HOME' ? hIceState.onIce : aIceState.onIce;
    const shooters = attIce.length > 0 ? attIce : [attLine.lw, attLine.c, attLine.rw, attLine.ld, attLine.rd];
    const shooter = shooters[Math.floor(Math.random() * shooters.length)];
    const defCands = defIce.filter((s) => s.template.position === 'D' || s.assignedSlot === 'C');
    const defendersPool = defCands.length > 0 ? defCands : defIce.length > 0 ? defIce : [defLine.ld, defLine.rd, defLine.c];
    const defender = defendersPool[Math.floor(Math.random() * defendersPool.length)];

    // Tactical shooting cadence boosts shot attempts
    const shotBoost =
      attSide === 'HOME' && this.tactics.shooting === 'SHOOT_OFTEN'
        ? 0.16
        : attSide === 'HOME' && this.tactics.shooting === 'PATIENT_COMBO'
        ? -0.08
        : 0;

    if (roll < 0.56 + shotBoost) {
      // Shot attempt -> Block / Wide / Rare Post / Saved SOG (NEVER a goal!)
      const shSub = getEffectiveSkaterSubAttributes(shooter.template, shooter.instance, {
        energy: this.getPlayerStamina(attSide, shooter),
      });
      const defSub = getEffectiveSkaterSubAttributes(defender.template, defender.instance, {
        energy: this.getPlayerStamina(defSide, defender),
      });
      const outcomeRoll = Math.random();

      if (resolveLogisticDuel(defSub.blk, shSub.zap * 0.6 + shSub.nap * 0.4, 0.06, -1.35, defSub.kon).success) {
        defStats.blockedShots += 1;
        defStats.periodBlocks[pIdx] += 1;
        this.ensureStatLine(defender, defSide).blocks += 1;
        this.adjustPlayerStamina(defSide, defender, -3.2);
        this.syncLineEnergies(defSide);
        if (Math.random() < 0.25) {
          this.pushEvent({
            period,
            timeStr,
            cumTimeStr,
            teamSide: defSide,
            kind: 'BLOCK',
            importance: 'DETAIL',
            headline: `Zblokovaná střela: ${defender.template.lastName} zastavil ${shooter.template.lastName}`,
            detail: 'Obětavý blok zmařil nadějnou střeleckou pozici.',
          });
        }
        return {
          zone: attSide === 'HOME' ? 'OFF' : 'DEF',
          tickerText: `${defender.template.lastName} zblokoval ránu ${shooter.template.lastName}.`,
          activeLineNum: hLine.lineNumber,
        };
      }

      if (outcomeRoll < 0.2) {
        // Shot wide
        attStats.shotsWide += 1;
        this.ensureStatLine(shooter, attSide).shotsWide += 1;
        return {
          zone: attSide === 'HOME' ? 'OFF' : 'DEF',
          tickerText: `${shooter.template.lastName} pálil mimo branku ${defTeam.goalie.template.lastName}.`,
          activeLineNum: hLine.lineNumber,
        };
      }

      if (outcomeRoll < 0.235) {
        // Dramatic post/crossbar ring (no goal!)
        attStats.postsHit += 1;
        attStats.shotsWide += 1;
        const shSt = this.ensureStatLine(shooter, attSide);
        shSt.postsHit += 1;
        shSt.shotsWide += 1;
        const txt = formatPostHitText(
          shooter.template.fullName,
          defTeam.goalie.template.lastName,
          Math.random() < 0.35
        );
        this.pushEvent({
          period,
          timeStr,
          cumTimeStr,
          teamSide: attSide,
          kind: 'POST_HIT',
          importance: 'IMPORTANT',
          headline: txt.headline,
          detail: txt.detail,
        });
        this.shiftMomentum(attSide === 'HOME' ? 6 : -6);
        return {
          zone: attSide === 'HOME' ? 'OFF' : 'DEF',
          tickerText: txt.headline,
          activeLineNum: hLine.lineNumber,
        };
      }

      // Shot on goal -> SAVED!
      attStats.shots += 1;
      attStats.periodShots[pIdx] += 1;
      this.ensureStatLine(shooter, attSide).shots += 1;
      const gSt = this.ensureStatLine(defTeam.goalie, defSide);
      gSt.shotsAgainst += 1;
      gSt.saves += 1;
      this.adjustPlayerStamina(defSide, defTeam.goalie, -0.7);
      const txt = formatShotSaveText(
        shooter.template.lastName,
        defTeam.goalie.template.lastName,
        Math.random() < 0.45
      );
      if (Math.random() < 0.28) {
        this.pushEvent({
          period,
          timeStr,
          cumTimeStr,
          teamSide: defSide,
          kind: 'SAVE',
          importance: 'DETAIL',
          headline: txt.headline,
          detail: txt.detail,
        });
      }
      return {
        zone: attSide === 'HOME' ? 'OFF' : 'DEF',
        tickerText: txt.headline,
        activeLineNum: hLine.lineNumber,
      };
    }

    // 7. Physical hits (draining opponent energy!) + Stoppages + Broken Sticks + Rare Injury
    const hitChance =
      defSide === 'HOME' && this.tactics.physical === 'HEAVY_HITS'
        ? 0.65
        : defSide === 'HOME' && this.tactics.physical === 'DISCIPLINED'
        ? 0.25
        : 0.42;

    if (Math.random() < hitChance) {
      defStats.hits += 1;
      defStats.periodHits[pIdx] += 1;
      this.ensureStatLine(defender, defSide).hits += 1;
      // Heavy hits wear down victim's individual Stamina!
      const hitDrain =
        this.tactics.physical === 'HEAVY_HITS' && defSide === 'HOME' ? -6.2 : -3.8;
      this.adjustPlayerStamina(attSide, shooter, hitDrain);
      this.adjustPlayerStamina(defSide, defender, -1.5);
      this.syncLineEnergies(attSide);
      this.syncLineEnergies(defSide);
      this.shiftMomentum(defSide === 'HOME' ? 3 : -3);

      // Rare injury knock from heavy physicality (much higher when fatigued < 45%!)
      const victimSta = this.getPlayerStamina(attSide, shooter);
      const injProb =
        (this.tactics.physical === 'HEAVY_HITS' ? 0.012 : 0.005) *
        (victimSta < 45 ? 1.65 : 1.0);
      if (Math.random() < injProb) {
        const victim = shooter;
        const vSt = this.ensureStatLine(victim, attSide);
        const isOut = Math.random() < 0.35;
        vSt.injuryOccurred = {
          status: isOut ? 'INJURED' : 'SHAKEN',
          games: isOut ? 1 + Math.floor(Math.random() * 2) : 1,
          note: isOut ? 'Zranění po tvrdém střetu' : 'Lehký šrám po hitu',
        };
        this.pushEvent({
          period,
          timeStr,
          cumTimeStr,
          teamSide: attSide,
          kind: 'INJURY',
          importance: 'IMPORTANT',
          headline: isOut
            ? `Zranění! ${victim.template.fullName} zamířil do kabiny`
            : `Otřesený ${victim.template.fullName} odjel na střídačku`,
          detail: `Po tvrdém střetu s ${defender.template.lastName} bude potřeba ošetření.`,
        });
      }
      return {
        zone: 'NEU',
        tickerText: `${defender.template.lastName} rozdal tvrdý hit proti ${shooter.template.lastName}.`,
        activeLineNum: hLine.lineNumber,
      };
    }

    // Stoppages & icingLock & broken sticks
    const stopKinds: Array<'ICING' | 'WAIVED_ICING' | 'OFFSIDE' | 'NETTING' | 'HAND_PASS' | 'HIGH_STICK' | 'DISLODGED_NET' | 'BROKEN_STICK' | 'PK_CLEAR'> =
      counts.awayHasPP
        ? ['PK_CLEAR', 'PK_CLEAR', 'OFFSIDE', 'ICING']
        : ['ICING', 'WAIVED_ICING', 'OFFSIDE', 'NETTING', 'HAND_PASS', 'HIGH_STICK', 'DISLODGED_NET', 'BROKEN_STICK'];
    const sk = stopKinds[Math.floor(Math.random() * stopKinds.length)];
    if (sk === 'ICING') this.icingLock[attSide] = true;

    const stTxt = formatStoppageText(sk, attTeam.name, shooter.template.lastName);
    this.pushEvent({
      period,
      timeStr,
      cumTimeStr,
      teamSide: attSide,
      kind: sk === 'BROKEN_STICK' ? 'BROKEN_STICK' : 'STOPPAGE',
      importance: sk === 'BROKEN_STICK' ? 'IMPORTANT' : 'DETAIL',
      headline: stTxt.headline,
      detail: stTxt.detail,
    });
    return {
      zone: 'NEU',
      tickerText: stTxt.headline,
      activeLineNum: hLine.lineNumber,
    };
  }

  private applyPlusMinusOnGoal(
    scoringSide: 'HOME' | 'AWAY',
    scoringUnit: MatchRosterSlot[],
    defendingUnit: MatchRosterSlot[],
    isPowerPlay: boolean
  ): { plusPlayers: string[]; minusPlayers: string[] } {
    const plusPlayers = scoringUnit.map((s) => s.template.lastName);
    const minusPlayers = defendingUnit.map((s) => s.template.lastName);
    if (!isPowerPlay) {
      // Standard NHL +/- rule (skip PP goals)
      const defSide = scoringSide === 'HOME' ? 'AWAY' : 'HOME';
      for (const s of scoringUnit) this.ensureStatLine(s, scoringSide).plusMinus += 1;
      for (const s of defendingUnit) this.ensureStatLine(s, defSide).plusMinus -= 1;
    }
    return { plusPlayers, minusPlayers };
  }

  private clearMinorPenaltyOnPPG(defendingSide: 'HOME' | 'AWAY') {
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

  /**
   * Vyhodnotí 1-karetní NEBO 2-karetní Kombo Klíčový moment.
   * Toto je JEDINÉ místo, kde může během zápasu (mimo nájezdy) padnout gól!
   */
  public resolveKeyMoment(
    moment: ScheduledKeyMoment,
    primarySlot: MatchRosterSlot,
    usePrimaryBoost: boolean,
    secondarySlot?: MatchRosterSlot,
    useSecondaryBoost = false,
    playChoiceId: TacticalPlayChoiceId = 'SKILL'
  ): KeyMomentResolution {
    const meta = KEY_MOMENT_SCENARIOS[moment.kind];
    const choices = getPlayChoicesForMoment(moment.kind);
    const choice = choices.find((c) => c.id === playChoiceId) ?? choices[0];
    const isDual = meta.cardCount === 2 && Boolean(secondarySlot);
    const uLine = this.homeTeam.lines[moment.userLineNumber - 1] ?? this.homeTeam.lines[0];
    const aLine = this.awayTeam.lines[moment.aiLineNumber - 1] ?? this.awayTeam.lines[0];
    const pIdx = moment.period <= 3 ? moment.period - 1 : 3;

    const uSkatersOnIce = getActiveSkatersOnIce(this.homeTeam, moment.userLineNumber, {
      period: moment.period,
      isPowerPlay: moment.isPowerPlay,
      isShortHanded: moment.isShortHanded,
      skatersCount: moment.homeSkatersCount ?? (moment.period === 4 ? 3 : 5),
      isGoaliePulled: this.homeTeam.isGoaliePulled,
      unavailableIds: new Set(moment.unavailableHomeIds ?? []),
      frozenIds: moment.homeOnIceIds,
      side: 'HOME',
    });
    const aSkatersOnIce = getActiveSkatersOnIce(this.awayTeam, moment.aiLineNumber, {
      period: moment.period,
      isPowerPlay: moment.isShortHanded,
      isShortHanded: moment.isPowerPlay,
      skatersCount: moment.awaySkatersCount ?? (moment.period === 4 ? 3 : 5),
      isGoaliePulled: this.awayTeam.isGoaliePulled,
      unavailableIds: new Set(moment.unavailableAwayIds ?? []),
      frozenIds: moment.awayOnIceIds,
      side: 'AWAY',
    });

    const availMap1 = this.getMomentCandidateAvailabilities(moment, 1);
    const availMap2 = isDual ? this.getMomentCandidateAvailabilities(moment, 2) : undefined;
    const overload1 = availMap1[primarySlot.template.id]?.overloadPenalty ?? 0;
    const overload2 = secondarySlot ? availMap2?.[secondarySlot.template.id]?.overloadPenalty ?? 0 : 0;

    let evalResult: CardOptionEvaluation;
    let secondaryEvalResult: CardOptionEvaluation | undefined;
    let comboSynergyBonus = 0;
    let comboSynergyLabel: string | null = null;
    let legsWon: 0 | 1 | 2 | undefined;
    let userWonDuel = false;
    let hitPost = false;
    let postSide: 'LEFT' | 'RIGHT' | undefined;
    let visualOutcome: MomentVisualOutcome = 'GOALIE_SAVE';
    const defendingGoaliePulled =
      meta.context === 'USER_ATTACK'
        ? this.awayTeam.isGoaliePulled
        : this.homeTeam.isGoaliePulled;
    let isEmptyNetGoal = false;
    let duelBadge = '';
    let specialEffectLabel: string | null = null;

    const rollWithConsistency = (probPct: number): boolean => {
      if ((choice.consistencyBonus ?? 0) > 0) {
        const p = probPct / 100;
        const tighter = p >= 0.5 ? p + (1 - p) * 0.06 : p * 0.96;
        return Math.random() < tighter;
      }
      return Math.random() * 100 < probPct;
    };

    if (isDual && secondarySlot) {
      const dual = evaluateDualCardMoment(
        primarySlot,
        secondarySlot,
        this.homeTeam,
        this.awayTeam,
        moment,
        usePrimaryBoost || useSecondaryBoost,
        this.momentum,
        this.lengthMode,
        this.tactics,
        this.playerStamina,
        this.playerStamina,
        choice.id,
        overload1,
        overload2
      );
      evalResult = dual.leg1;
      secondaryEvalResult = dual.leg2;
      comboSynergyBonus = dual.comboSynergyBonus;
      comboSynergyLabel = dual.comboSynergyLabel;

      const w1 = rollWithConsistency(dual.leg1.winProbabilityPct);
      const w2 = rollWithConsistency(dual.leg2.winProbabilityPct);
      legsWon = ((w1 ? 1 : 0) + (w2 ? 1 : 0)) as 0 | 1 | 2;

      const p1St = this.ensureStatLine(primarySlot, 'HOME');
      const p2St = this.ensureStatLine(secondarySlot, 'HOME');
      p1St.duelsPlayed += 1;
      p2St.duelsPlayed += 1;
      if (w1) p1St.duelsWon += 1;
      if (w2) p2St.duelsWon += 1;

      if (legsWon === 2) {
        userWonDuel = true;
      } else if (legsWon === 1) {
        userWonDuel = Math.random() < 0.54;
        if (!userWonDuel && meta.context === 'USER_ATTACK' && !this.awayTeam.isGoaliePulled) {
          hitPost = Math.random() < 0.16;
        }
      } else {
        userWonDuel = false;
      }
      duelBadge = `Kombo ${legsWon}/2${comboSynergyBonus ? ` · +${comboSynergyBonus} syn.` : ''} (${dual.combinedWinProbPct} %)`;
    } else {
      evalResult = evaluateKeyMomentCardOption(
        primarySlot,
        this.homeTeam,
        this.awayTeam,
        moment,
        usePrimaryBoost,
        1,
        0,
        this.momentum,
        this.lengthMode,
        this.tactics,
        this.playerStamina,
        this.playerStamina,
        choice.id,
        overload1
      );
      userWonDuel = rollWithConsistency(evalResult.winProbabilityPct);
      if (!userWonDuel && meta.context === 'USER_ATTACK' && !this.awayTeam.isGoaliePulled) {
        if (moment.kind === 'BREAKAWAY' || moment.kind === 'PENALTY_SHOT_LIVE') {
          const isClose = evalResult.finalUserScore >= evalResult.opponentScore - 5;
          hitPost = Math.random() < (isClose ? 0.16 : 0.1);
        } else {
          hitPost = Math.random() < 0.12;
        }
      }
      const pSt = this.ensureStatLine(primarySlot, 'HOME');
      pSt.duelsPlayed += 1;
      if (userWonDuel) pSt.duelsWon += 1;

      duelBadge = `${evalResult.stat1Code} ${evalResult.finalUserScore} vs ${evalResult.oppStat1Code} ${evalResult.opponentScore} (${evalResult.winProbabilityPct} %)`;
    }

    if (hitPost) {
      postSide = Math.random() < 0.5 ? 'LEFT' : 'RIGHT';
    }

    const passerSlot =
      isDual && secondarySlot
        ? primarySlot
        : uSkatersOnIce.find((s) => s.template.id !== primarySlot.template.id) ?? uLine.c;
    const scorerSlot = isDual && secondarySlot ? secondarySlot : primarySlot;
    const pointShooterSlot =
      primarySlot.assignedSlot === 'LD' || primarySlot.assignedSlot === 'RD'
        ? primarySlot
        : uLine.ld;

    let goalScoredBy: 'HOME' | 'AWAY' | null = null;
    let headline = '';
    let detail = '';

    const recordGoal = (
      side: 'HOME' | 'AWAY',
      scorer: MatchRosterSlot,
      a1: MatchRosterSlot | null,
      a2: MatchRosterSlot | null,
      gMethod: GoalMethod,
      isEN: boolean
    ) => {
      goalScoredBy = side;
      const stats = side === 'HOME' ? this.homeStats : this.awayStats;
      const oppStats = side === 'HOME' ? this.awayStats : this.homeStats;
      const oppTeam = side === 'HOME' ? this.awayTeam : this.homeTeam;
      const scoringTeam = side === 'HOME' ? this.homeTeam : this.awayTeam;
      const counts = this.getSkaterCounts(moment.period === 4);
      const isPP = side === 'HOME' ? counts.homeHasPP : counts.awayHasPP;
      const isSH = side === 'HOME' ? counts.awayHasPP : counts.homeHasPP;

      stats.goals += 1;
      stats.periodGoals[pIdx] += 1;
      if (isPP) stats.powerPlayGoals += 1;
      if (isSH) stats.shortHandedGoals += 1;
      if (isEN) stats.emptyNetGoals += 1;
      if (gMethod === 'DEFLECTION' || moment.kind === 'COMBO_POINT_TIP') stats.deflectionGoals += 1;
      if (gMethod === 'REBOUND') stats.reboundGoals += 1;

      const sSt = this.ensureStatLine(scorer, side);
      sSt.goals += 1;
      if (isPP) sSt.ppGoals += 1;
      if (isSH) sSt.shGoals += 1;
      if (a1 && a1.template.id !== scorer.template.id) {
        this.ensureStatLine(a1, side).assists += 1;
      }
      if (a2 && a2.template.id !== scorer.template.id && (!a1 || a2.template.id !== a1.template.id)) {
        this.ensureStatLine(a2, side).assists += 1;
      }
      if (!isEN && !oppTeam.isGoaliePulled) {
        this.ensureStatLine(oppTeam.goalie, side === 'HOME' ? 'AWAY' : 'HOME').goalsAgainst += 1;
      }

      const leadDiff = stats.goals - oppStats.goals;
      const key = `${side}:${scorer.template.id}`;
      if (leadDiff === 1) {
        if (side === 'HOME') this.homeGwgCandidateKey = key;
        else this.awayGwgCandidateKey = key;
      }
      this.lastGoalSide = side;
      this.lastScorerStatKey = key;

      const { plusPlayers, minusPlayers } = this.applyPlusMinusOnGoal(
        side,
        side === 'HOME' ? uSkatersOnIce : aSkatersOnIce,
        side === 'HOME' ? aSkatersOnIce : uSkatersOnIce,
        isPP
      );

      if (isPP) this.clearMinorPenaltyOnPPG(side === 'HOME' ? 'AWAY' : 'HOME');
      this.shiftMomentum(side === 'HOME' ? 18 : -18);

      const gTxt = formatGoalText(
        scoringTeam.name,
        scorer.template.fullName,
        isEN ? 'PB' : moment.strengthBadge,
        `${meta.title} · ${choice.label}`,
        a1?.template.lastName,
        a2?.template.lastName,
        isEN,
        moment.period === 4
      );
      headline = gTxt.headline;
      detail = gTxt.detail;

      this.pushEvent({
        period: moment.period,
        timeStr: moment.timeStr,
        cumTimeStr: moment.cumTimeStr,
        teamSide: side,
        kind: 'GOAL',
        importance: 'GOAL',
        strengthBadge: isEN ? 'PB' : moment.strengthBadge,
        goalMethod: gMethod,
        isPowerPlay: isPP,
        isShortHanded: isSH,
        isEmptyNet: isEN,
        isClutch: moment.isClutch,
        isComboMoment: isDual,
        plusPlayers,
        minusPlayers,
        headline,
        detail,
        duelBadge,
      });
    };

    if (meta.context === 'USER_ATTACK') {
      if (moment.kind === 'POINT_DEFLECTION' || moment.kind === 'COMBO_POINT_TIP') {
        this.homeStats.deflections += 1;
      }
      if (moment.kind === 'CREASE_REBOUND') this.homeStats.reboundChances += 1;

      if (userWonDuel) {
        isEmptyNetGoal = this.awayTeam.isGoaliePulled;
        visualOutcome = 'GOAL_HOME';
        hitPost = false;
        postSide = undefined;
        this.homeStats.shots += 1;
        this.homeStats.periodShots[pIdx] += 1;
        this.ensureStatLine(scorerSlot, 'HOME').shots += 1;
        if (!this.awayTeam.isGoaliePulled) {
          this.ensureStatLine(this.awayTeam.goalie, 'AWAY').shotsAgainst += 1;
        }
        const gMethod: GoalMethod = isEmptyNetGoal
          ? 'EMPTY_NET'
          : isDual
          ? 'COMBO_PLAY'
          : moment.kind === 'BREAKAWAY'
          ? 'BREAKAWAY'
          : moment.kind === 'PENALTY_SHOT_LIVE'
          ? 'PENALTY_SHOT'
          : moment.kind === 'POINT_DEFLECTION'
          ? 'DEFLECTION'
          : moment.kind === 'CREASE_REBOUND'
          ? 'REBOUND'
          : moment.kind === 'ONE_TIMER'
          ? 'ONE_TIMER'
          : moment.kind === 'FACEOFF_PLAY'
          ? 'FACEOFF_PLAY'
          : 'WRIST';
        recordGoal('HOME', scorerSlot, passerSlot, null, gMethod, isEmptyNetGoal);
      } else if (this.homeTeam.isGoaliePulled && isDual && legsWon === 0) {
        isEmptyNetGoal = true;
        visualOutcome = 'GOAL_AWAY';
        hitPost = false;
        postSide = undefined;
        recordGoal('AWAY', evalResult.opponentSlot, aLine.c, null, 'EMPTY_NET', true);
      } else if (hitPost && !this.awayTeam.isGoaliePulled) {
        visualOutcome = 'POST_HIT';
        postSide = postSide ?? (Math.random() < 0.5 ? 'LEFT' : 'RIGHT');
        this.homeStats.postsHit += 1;
        this.homeStats.shotsWide += 1;
        const shSt = this.ensureStatLine(scorerSlot, 'HOME');
        shSt.postsHit += 1;
        shSt.shotsWide += 1;
        const txt = formatPostHitText(
          scorerSlot.template.fullName,
          this.awayTeam.goalie.template.lastName,
          Math.random() < 0.4
        );
        headline = txt.headline;
        detail = `${txt.detail} (${choice.label})`;
        this.pushEvent({
          period: moment.period,
          timeStr: moment.timeStr,
          cumTimeStr: moment.cumTimeStr,
          teamSide: 'HOME',
          kind: 'POST_HIT',
          importance: 'IMPORTANT',
          isComboMoment: isDual,
          headline,
          detail,
          duelBadge,
        });
      } else if (this.awayTeam.isGoaliePulled) {
        visualOutcome = 'SKATER_BLOCK';
        hitPost = false;
        postSide = undefined;
        this.awayStats.blockedShots += 1;
        this.awayStats.periodBlocks[pIdx] += 1;
        this.ensureStatLine(evalResult.opponentSlot, 'AWAY').blocks += 1;
        headline = `Zblokováno před prázdnou! ${evalResult.opponentSlot.template.fullName} zastavil střelu ${scorerSlot.template.lastName}!`;
        detail = `Obránce soupeře obětavě zabránil gólu do prázdné branky (${choice.label}).`;
        this.shiftMomentum(-3);
        this.pushEvent({
          period: moment.period,
          timeStr: moment.timeStr,
          cumTimeStr: moment.cumTimeStr,
          teamSide: 'AWAY',
          kind: 'BLOCK',
          importance: 'IMPORTANT',
          isComboMoment: isDual,
          headline,
          detail,
          duelBadge,
        });
      } else {
        visualOutcome = 'GOALIE_SAVE';
        hitPost = false;
        postSide = undefined;
        this.homeStats.shots += 1;
        this.homeStats.periodShots[pIdx] += 1;
        this.ensureStatLine(scorerSlot, 'HOME').shots += 1;
        this.ensureStatLine(this.awayTeam.goalie, 'AWAY').shotsAgainst += 1;
        this.ensureStatLine(this.awayTeam.goalie, 'AWAY').saves += 1;
        if (moment.kind === 'CREASE_REBOUND') {
          this.ensureStatLine(this.awayTeam.goalie, 'AWAY').reboundSaves += 1;
        }
        headline = `Zákrok! ${this.awayTeam.goalie.template.fullName} vychytal ${scorerSlot.template.lastName}!`;
        detail = `Klíčová šance (${choice.label}) skončila na brankáři soupeře.`;
        this.shiftMomentum(-4);
        this.pushEvent({
          period: moment.period,
          timeStr: moment.timeStr,
          cumTimeStr: moment.cumTimeStr,
          teamSide: 'AWAY',
          kind: moment.kind === 'CREASE_REBOUND' ? 'REBOUND_SAVE' : 'SAVE',
          importance: 'IMPORTANT',
          isComboMoment: isDual,
          headline,
          detail,
          duelBadge,
        });

        // Tactical Attack SKILL: elite KLI can draw a 2-min power play!
        if (
          choice.id === 'SKILL' &&
          moment.period <= 3 &&
          this.activePenalties.length < 3 &&
          scorerSlot.template.position !== 'G'
        ) {
          const scorerKli = getEffectiveSkaterSubAttributes(scorerSlot.template, scorerSlot.instance).kli;
          if (
            scorerKli >= 80 &&
            evalResult.finalUserScore >= evalResult.opponentScore - 3 &&
            Math.random() < 0.24
          ) {
            const foulDef = aLine.ld;
            this.activePenalties.push({
              id: `pen-${this.penCounter++}`,
              side: 'AWAY',
              player: foulDef,
              remainingSec: 120,
              totalSec: 120,
              isMajor: false,
              isDoubleMinor: false,
              isCoincidental: false,
              reason: 'hákování',
            });
            this.awayStats.penaltyMinutes += 2;
            this.awayStats.periodPIM[pIdx] += 2;
            this.homeStats.powerPlays += 1;
            this.ensureStatLine(foulDef, 'AWAY').pim += 2;
            this.shiftMomentum(8);
            specialEffectLabel = '⚡ Vynucený faul soupeře! Přesilovka 2 min';
            this.pushEvent({
              period: moment.period,
              timeStr: moment.timeStr,
              cumTimeStr: moment.cumTimeStr,
              teamSide: 'AWAY',
              kind: 'PENALTY',
              importance: 'PENALTY',
              headline: `Vynucený faul! ${foulDef.template.fullName} (2 min — hákování)`,
              detail: `${scorerSlot.template.lastName} rychlou kličkou donutil obránce faulovat. Přesilovka pro ${this.homeTeam.shortCode}!`,
            });
          }
        }
      }
    } else {
      // USER_DEFENSE / USER_GOALIE — stopping an opponent scoring chance!
      hitPost = false;
      postSide = undefined;
      if (userWonDuel) {
        if (isDual && secondarySlot?.template.position === 'G') {
          visualOutcome = 'GOALIE_SAVE';
          this.awayStats.shots += 1;
          this.awayStats.periodShots[pIdx] += 1;
          this.ensureStatLine(evalResult.opponentSlot, 'AWAY').shots += 1;
          const gSt = this.ensureStatLine(this.homeTeam.goalie, 'HOME');
          gSt.shotsAgainst += 1;
          gSt.saves += 1;
          gSt.reboundSaves += 1;
          if (choice.id === 'CRAFT') {
            this.homeStats.blockedShots += 1;
            this.homeStats.periodBlocks[pIdx] += 1;
            this.ensureStatLine(primarySlot, 'HOME').blocks += 1;
            headline = `Ubráněno (Kombo)! ${primarySlot.template.lastName} (blok) & ${this.homeTeam.goalie.template.lastName}!`;
          } else if (choice.id === 'POWER') {
            this.homeStats.hits += 1;
            this.homeStats.periodHits[pIdx] += 1;
            this.ensureStatLine(primarySlot, 'HOME').hits += 1;
            headline = `Ubráněno (Kombo)! ${primarySlot.template.lastName} (hit) & ${this.homeTeam.goalie.template.lastName}!`;
          } else {
            headline = `Ubráněno (Kombo)! ${primarySlot.template.lastName} & ${this.homeTeam.goalie.template.lastName}!`;
          }
          detail = `Soupeř (${evalResult.opponentSlot.template.lastName}) neprolomil naši defenzivu (${choice.label}).`;
        } else if (choice.id === 'CRAFT' && moment.kind !== 'GOALIE_PK_STAND') {
          visualOutcome = 'SKATER_BLOCK';
          this.homeStats.blockedShots += 1;
          this.homeStats.periodBlocks[pIdx] += 1;
          this.ensureStatLine(primarySlot, 'HOME').blocks += 1;
          headline = `Obětavý blok! ${primarySlot.template.fullName} lehl do rány!`;
          detail = `Zastavil gólovou střelu ${evalResult.opponentSlot.template.lastName}.`;
        } else if (choice.id === 'POWER' && moment.kind !== 'GOALIE_PK_STAND') {
          visualOutcome = 'BOARD_HIT';
          this.homeStats.hits += 1;
          this.homeStats.periodHits[pIdx] += 1;
          this.ensureStatLine(primarySlot, 'HOME').hits += 1;
          headline = `Drtivý hit! ${primarySlot.template.fullName} zastavil akci soupeře!`;
          detail = `Čistým bodyčekem odstavil ${evalResult.opponentSlot.template.lastName} a získal puk.`;
        } else if (choice.id === 'SKILL' && moment.kind !== 'GOALIE_PK_STAND') {
          visualOutcome = 'POKE_CHECK';
          headline = `Čisté vypíchnutí! ${primarySlot.template.fullName} obral soupeře o puk!`;
          detail = `Výbornou prací holí zastavil nájezd ${evalResult.opponentSlot.template.lastName} bez faulu.`;
        } else {
          visualOutcome = 'GOALIE_SAVE';
          this.awayStats.shots += 1;
          this.awayStats.periodShots[pIdx] += 1;
          this.ensureStatLine(evalResult.opponentSlot, 'AWAY').shots += 1;
          const gSt = this.ensureStatLine(this.homeTeam.goalie, 'HOME');
          gSt.shotsAgainst += 1;
          gSt.saves += 1;
          gSt.reboundSaves += 1;
          headline = isDual
            ? `Ubráněno (Kombo)! ${primarySlot.template.lastName} & ${this.homeTeam.goalie.template.lastName}!`
            : `Skvělý zákrok! ${this.homeTeam.goalie.template.fullName} podržel tým!`;
          detail = `Soupeř (${evalResult.opponentSlot.template.lastName}) neprolomil naši defenzivu (${choice.label}).`;
        }
        this.shiftMomentum(8);
        this.pushEvent({
          period: moment.period,
          timeStr: moment.timeStr,
          cumTimeStr: moment.cumTimeStr,
          teamSide: 'HOME',
          kind:
            visualOutcome === 'BOARD_HIT'
              ? 'HIT'
              : visualOutcome === 'SKATER_BLOCK' || visualOutcome === 'POKE_CHECK'
              ? 'BLOCK'
              : 'REBOUND_SAVE',
          importance: 'IMPORTANT',
          isComboMoment: isDual,
          headline,
          detail,
          duelBadge,
        });
      } else {
        // Defense SKILL risk: low DIS can turn a failed poke-check into a 2-min tripping penalty (preventing goal!)
        let savedByEmergencyFoul = false;
        if (
          meta.context === 'USER_DEFENSE' &&
          choice.id === 'SKILL' &&
          moment.period <= 3 &&
          this.activePenalties.length < 3 &&
          !this.homeTeam.isGoaliePulled &&
          primarySlot.template.position !== 'G'
        ) {
          const dis = getEffectiveSkaterSubAttributes(primarySlot.template, primarySlot.instance).dis;
          const foulProb = dis < 75 ? 0.3 : dis < 82 ? 0.16 : 0.06;
          if (Math.random() < foulProb) {
            savedByEmergencyFoul = true;
            visualOutcome = 'PENALTY_FOUL';
            this.activePenalties.push({
              id: `pen-${this.penCounter++}`,
              side: 'HOME',
              player: primarySlot,
              remainingSec: 120,
              totalSec: 120,
              isMajor: false,
              isDoubleMinor: false,
              isCoincidental: false,
              reason: 'podražení',
            });
            this.homeStats.penaltyMinutes += 2;
            this.homeStats.periodPIM[pIdx] += 2;
            this.awayStats.powerPlays += 1;
            this.ensureStatLine(primarySlot, 'HOME').pim += 2;
            this.shiftMomentum(-6);
            headline = `Záchranný faul! ${primarySlot.template.fullName} zastavil šanci za 2 min!`;
            detail = 'Při pokusu o vypíchnutí holí trefil brusle soupeře — následuje oslabení.';
            specialEffectLabel = '⚠️ Záchranný faul — 2 min oslabení!';
            this.pushEvent({
              period: moment.period,
              timeStr: moment.timeStr,
              cumTimeStr: moment.cumTimeStr,
              teamSide: 'HOME',
              kind: 'PENALTY',
              importance: 'PENALTY',
              headline,
              detail,
              duelBadge,
            });
          }
        }

        if (!savedByEmergencyFoul) {
          visualOutcome = 'GOAL_AWAY';
          this.awayStats.shots += 1;
          this.awayStats.periodShots[pIdx] += 1;
          const aiScorer = secondaryEvalResult?.opponentSlot ?? evalResult.opponentSlot;
          this.ensureStatLine(aiScorer, 'AWAY').shots += 1;
          if (!this.homeTeam.isGoaliePulled) {
            this.ensureStatLine(this.homeTeam.goalie, 'HOME').shotsAgainst += 1;
          }
          isEmptyNetGoal = this.homeTeam.isGoaliePulled;
          recordGoal(
            'AWAY',
            aiScorer,
            aLine.c.template.id !== aiScorer.template.id ? aLine.c : aLine.lw,
            null,
            isEmptyNetGoal ? 'EMPTY_NET' : isDual ? 'COMBO_PLAY' : 'WRIST',
            isEmptyNetGoal
          );
        }
      }
    }

    // Effort burst Stamina drain + tactical extra drain (+ overload drain)
    const actorBurstDrain = moment.isShortHanded
      ? -5.5
      : moment.isPowerPlay
      ? -2.5
      : meta.context === 'USER_DEFENSE' || moment.kind === 'BREAKAWAY'
      ? -5.0
      : -3.5;
    const extraUserCost = choice.extraUserStaminaCost ?? 0;
    const extraOppCost = choice.extraOppStaminaCost ?? 0;
    this.adjustPlayerStamina(
      'HOME',
      primarySlot,
      actorBurstDrain - extraUserCost - (overload1 < 0 ? 4 : 0)
    );
    if (secondarySlot) {
      this.adjustPlayerStamina(
        'HOME',
        secondarySlot,
        actorBurstDrain - extraUserCost - (overload2 < 0 ? 4 : 0)
      );
    }
    this.adjustPlayerStamina('AWAY', evalResult.opponentSlot, -3.5 - extraOppCost);
    if (secondaryEvalResult) {
      this.adjustPlayerStamina('AWAY', secondaryEvalResult.opponentSlot, -3.5 - extraOppCost);
    }
    this.syncLineEnergies('HOME');
    this.syncLineEnergies('AWAY');

    if (extraOppCost >= 5 && !specialEffectLabel) {
      specialEffectLabel = `💥 Soupeř ztratil −${Math.round(3.5 + extraOppCost)} % staminy`;
    }

    // Update Tactical Card Action Charges & Global 4-Turn (4-Event) Cooldown across the ENTIRE roster
    const playedIds = new Set<string>();
    if (primarySlot.template.position !== 'G') playedIds.add(primarySlot.template.id);
    if (secondarySlot && secondarySlot.template.position !== 'G') {
      playedIds.add(secondarySlot.template.id);
    }
    for (const id of Object.keys(this.cardCooldowns)) {
      if (!playedIds.has(id)) {
        this.cardCooldowns[id] = Math.max(0, (this.cardCooldowns[id] ?? 0) - 1);
      }
    }
    for (const id of playedIds) {
      this.cardChargesLeft[id] = Math.max(0, (this.cardChargesLeft[id] ?? 0) - 1);
      this.cardCooldowns[id] = SKATER_COOLDOWN_TURNS;
    }

    return {
      moment,
      playChoiceId: choice.id,
      playChoiceLabel: choice.label,
      specialEffectLabel,
      usedCardToken: usePrimaryBoost,
      usedSecondaryToken: useSecondaryBoost,
      evalResult,
      secondaryEvalResult,
      comboSynergyBonus,
      comboSynergyLabel,
      legsWon,
      userWonDuel,
      goalScoredBy,
      visualOutcome,
      postSide,
      defendingGoaliePulled,
      hitPost,
      isEmptyNetGoal,
      passerSlot,
      pointShooterSlot,
      headline,
      detail,
      duelBadge,
    };
  }

  public recordPeriodEnd(period: 1 | 2 | 3) {
    for (const [side, team] of [
      ['HOME', this.homeTeam],
      ['AWAY', this.awayTeam],
    ] as const) {
      const seen = new Set<string>();
      for (const l of team.lines) {
        for (const sk of [l.lw, l.c, l.rw, l.ld, l.rd]) {
          if (seen.has(sk.template.id)) continue;
          seen.add(sk.template.id);
          const key = `${side}:${sk.template.id}`;
          const st = this.ensureStatLine(sk, side);
          const vyd = getEffectiveSkaterSubAttributes(sk.template, sk.instance).vyd;
          const vydNorm = Math.max(0, Math.min(1, (vyd - 50) / 49));
          const wearCap = Math.min(100, Math.max(75, 100 - (st.toiSec / 60) * (1.05 - 0.45 * vydNorm)) + 8);
          const next = Math.min(wearCap, (this.playerStamina[key] ?? 100) + 24);
          this.playerStamina[key] = next;
          st.stamina = Math.round(next);
          this.consecutiveIceSec[key] = 0;
        }
      }
      this.adjustPlayerStamina(side, team.goalie, 18);
      this.syncLineEnergies(side);
    }
    this.icingLock.HOME = false;
    this.icingLock.AWAY = false;
    // Keep global 4-turn cooldowns intact across period breaks so players still rest for their full 4 events.

    this.pushEvent({
      period,
      timeStr: '20:00',
      cumTimeStr: formatCumulativeClock(period, 1200),
      teamSide: this.homeStats.goals >= this.awayStats.goals ? 'HOME' : 'AWAY',
      kind: 'PERIOD_END',
      importance: 'IMPORTANT',
      headline: `Konec ${period}. třetiny — stav ${this.homeStats.goals}:${this.awayStats.goals}`,
      detail: `Střely ${this.homeStats.shots}:${this.awayStats.shots} · Buly ${this.homeStats.faceoffsWon}:${this.awayStats.faceoffsWon} · Hity ${this.homeStats.hits}:${this.awayStats.hits} · TM ${this.homeStats.penaltyMinutes}:${this.awayStats.penaltyMinutes}`,
    });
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
      const sa =
        0.46 * ea.unik + 0.24 * Math.max(ea.kli, ea.zap) + 0.15 * Math.min(ea.kli, ea.zap) + 0.15 * ea.clu;
      const sb =
        0.46 * eb.unik + 0.24 * Math.max(eb.kli, eb.zap) + 0.15 * Math.min(eb.kli, eb.zap) + 0.15 * eb.clu;
      return sb - sa;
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
    let postSide: 'LEFT' | 'RIGHT' | undefined;
    let isGoal = false;
    let hitPost = false;
    let summaryText = '';

    if (duel.success) {
      outcome = 'GOAL';
      visualOutcome = shooterSide === 'HOME' ? 'GOAL_HOME' : 'GOAL_AWAY';
      isGoal = true;
      summaryText =
        finishStyle === 'DEKE'
          ? `${shooter.template.lastName} rozhýbal ${goalie.template.lastName} blafákem a zakončil do odkryté sítě!`
          : `${shooter.template.lastName} přesně zamířil zápěstím nad beton ${goalie.template.lastName}!`;
    } else {
      const nearMiss = duel.margin > -4.2;
      const postProb = (finishStyle === 'SHOT' ? 0.16 : 0.1) + (nearMiss ? 0.04 : 0);
      hitPost = Math.random() < postProb;

      if (hitPost) {
        outcome = 'POST';
        visualOutcome = 'POST_HIT';
        postSide = Math.random() < 0.5 ? 'LEFT' : 'RIGHT';
        shooterStats.postsHit += 1;
        this.ensureStatLine(shooter, shooterSide).postsHit += 1;
        summaryText =
          finishStyle === 'SHOT'
            ? `Tyčka! ${shooter.template.lastName} překonal ${goalie.template.lastName}, ale jeho rána zazvonila o konstrukci!`
            : `Tyčka! Puk po blafáku ${shooter.template.lastName} sklouzl jen na vnější tyč!`;
      } else {
        outcome = 'SAVE';
        visualOutcome = 'GOALIE_SAVE';
        gSt.shootoutSaves += 1;
        summaryText =
          finishStyle === 'DEKE'
            ? `${goalie.template.lastName} skvěle přečetl kličku a vypíchl / vykryl nájezd ${shooter.template.lastName}!`
            : `${goalie.template.lastName} vytáhl pohotový zákrok lapačkou/betonem proti střele ${shooter.template.lastName}!`;
      }
    }

    return {
      outcome,
      visualOutcome,
      postSide,
      isGoal,
      hitPost,
      finishStyle,
      shooterScore: sVal,
      goalieScore: gVal,
      probPct: Math.min(88, Math.max(18, Math.round(duel.prob * 100))),
      summaryText,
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
      detail: `Vítězný bod v nájezdech získává ${
        winSide === 'HOME' ? this.homeTeam.shortCode : this.awayTeam.shortCode
      }.`,
      duelBadge: `Nájezdy ${homeSoGoals}:${awaySoGoals}`,
    });
  }

  public buildFinalResult(): MatchSimulationResult {
    const winner: 'HOME' | 'AWAY' =
      this.homeStats.goals >= this.awayStats.goals ? 'HOME' : 'AWAY';

    // Mark game-winning goal on winner's deciding scorer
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
 * Spustí kompletní automatický zápas přes LiveMatchController (100 % gólů jen z klíčových momentů).
 */
export function runUnifiedAutoSimulation(
  homeSetup: MatchTeamSetup,
  awaySetup: MatchTeamSetup,
  lengthMode: MatchLengthMode = 'STANDARD'
): MatchSimulationResult {
  const ctrl = new LiveMatchController(homeSetup, awaySetup, lengthMode);
  const preset = MATCH_LENGTH_PRESETS[lengthMode];

  let boostLeft = preset.boostTokensPerMatch;

  for (const period of [1, 2, 3] as const) {
    const momentTimes = ctrl.buildMomentTimestampsForPeriod(period);
    let mIdx = 0;

    for (let sec = 36; sec <= 1200; sec += 36) {
      ctrl.simulateBackgroundTick(period, sec, 36);
      while (mIdx < momentTimes.length && momentTimes[mIdx] <= sec) {
        const m = ctrl.createDynamicMomentAt(period, momentTimes[mIdx]);
        const pick = pickBestAiPlayForMoment(ctrl, m);
        const useBoost = boostLeft > 0;
        if (useBoost) boostLeft -= 1;
        ctrl.resolveKeyMoment(m, pick.slot1, useBoost, pick.slot2, useBoost, pick.playChoiceId);
        mIdx += 1;
      }
      // AI pulls goalie late when trailing by 1–2 goals
      if (period === 3 && sec >= 1060 && ctrl.awayStats.goals - ctrl.homeStats.goals >= 1 && ctrl.awayStats.goals - ctrl.homeStats.goals <= 2 && !ctrl.homeTeam.isGoaliePulled) {
        ctrl.togglePullGoalie('HOME', true, 3, sec);
      }
      if (period === 3 && sec >= 1060 && ctrl.homeStats.goals - ctrl.awayStats.goals >= 1 && ctrl.homeStats.goals - ctrl.awayStats.goals <= 2 && !ctrl.awayTeam.isGoaliePulled) {
        ctrl.togglePullGoalie('AWAY', true, 3, sec);
      }
      // AI backup goalie swap after conceding 4+ goals in first two periods
      if (period <= 2 && ctrl.homeStats.goals >= 4 && ctrl.awayTeam.activeGoalieRole === 'STARTER') {
        ctrl.swapActiveGoalie('AWAY', period, sec, 'Trenér soupeře reaguje po čtvrtém inkasovaném gólu.');
      }
    }
    ctrl.recordPeriodEnd(period);
  }

  // 3v3 Overtime
  if (ctrl.homeStats.goals === ctrl.awayStats.goals) {
    ctrl.wentToOvertime = true;
    ctrl.homeTeam.isGoaliePulled = false;
    ctrl.awayTeam.isGoaliePulled = false;
    const otTimes = ctrl.buildMomentTimestampsForPeriod(4);
    for (const otSec of otTimes) {
      ctrl.simulateBackgroundTick(4, otSec, 30);
      const m = ctrl.createDynamicMomentAt(4, otSec);
      const pick = pickBestAiPlayForMoment(ctrl, m);
      const useBoost = boostLeft > 0;
      if (useBoost) boostLeft -= 1;
      ctrl.resolveKeyMoment(m, pick.slot1, useBoost, pick.slot2, useBoost, pick.playChoiceId);
      if (ctrl.homeStats.goals !== ctrl.awayStats.goals) break;
    }
  }

  // Shootout
  if (ctrl.homeStats.goals === ctrl.awayStats.goals) {
    ctrl.wentToShootout = true;
    const hOrder = ctrl.getTopShootoutOrder('HOME');
    const aOrder = ctrl.getTopShootoutOrder('AWAY');
    let hGoals = 0;
    let aGoals = 0;
    let round = 0;
    let hero = hOrder[0];

    while (round < 10) {
      const hs = hOrder[round % hOrder.length];
      const as = aOrder[round % aOrder.length];
      const hTry = ctrl.evaluateShootoutAttempt(hs, ctrl.awayTeam.goalie, 'AWAY');
      if (hTry.isGoal) {
        hGoals += 1;
        hero = hs;
      }
      const aTry = ctrl.evaluateShootoutAttempt(as, ctrl.homeTeam.goalie, 'HOME');
      if (aTry.isGoal) {
        aGoals += 1;
        if (aGoals > hGoals) hero = as;
      }
      round += 1;
      if (round >= 3 && hGoals !== aGoals) break;
    }

    const winSide: 'HOME' | 'AWAY' =
      hGoals > aGoals ? 'HOME' : aGoals > hGoals ? 'AWAY' : Math.random() < 0.5 ? 'HOME' : 'AWAY';
    if (hGoals === aGoals) {
      if (winSide === 'HOME') hGoals += 1;
      else aGoals += 1;
    }
    ctrl.finalizeShootoutWinner(winSide, hero, hGoals, aGoals);
  }

  return ctrl.buildFinalResult();
}
