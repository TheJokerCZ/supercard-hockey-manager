import {
  CardRarity,
  GoalieAttributes,
  GoaliePillarRatings,
  GoalieSubAttributes,
  LineFormation,
  OwnedCardInstance,
  PlayerTemplate,
  RARITY_META,
  RARITY_ORDER,
  SALARY_CAP_MILLIONS,
  SkaterAttributes,
  SkaterPillarRatings,
  SkaterSubAttributes,
  UserClubProfile,
  getRarityFromOvr,
} from '../types/game';
import { getClubById } from '../data/clubs';
import { getPlayerById } from '../data/players';
import {
  computeGoaliePillars,
  computeSkaterPillars,
  getEffectiveGoalieSubAttributes,
  getEffectiveSkaterSubAttributes,
} from './attributeEngine';

export interface EffectiveCardStats {
  ovr: number;
  rarity: CardRarity;
  maxLevel: number;
  levelBonus: number;
  proBonus: number;
  skaterStats?: SkaterAttributes;
  goalieStats?: GoalieAttributes;
  skaterSubStats?: SkaterSubAttributes;
  goalieSubStats?: GoalieSubAttributes;
  skaterPillars?: SkaterPillarRatings;
  goaliePillars?: GoaliePillarRatings;
}

const clampStat = (val: number) => Math.min(99, Math.max(50, val));

export function getEffectiveCardStats(
  template: PlayerTemplate,
  instance?: Pick<OwnedCardInstance, 'level' | 'isPro'>
): EffectiveCardStats {
  const level = instance?.level ?? 1;
  const isPro = instance?.isPro ?? false;
  const levelBonus = Math.floor((level - 1) * 0.4);
  const proBonus = isPro ? 3 : 0;
  const totalBonus = levelBonus + proBonus;

  const ovr = clampStat(template.baseOvr + totalBonus);
  const rarity = getRarityFromOvr(ovr);

  const isGoalie = template.position === 'G';
  const skaterSubStats = !isGoalie
    ? getEffectiveSkaterSubAttributes(template, instance)
    : undefined;
  const goalieSubStats = isGoalie
    ? getEffectiveGoalieSubAttributes(template, instance)
    : undefined;
  const skaterPillars = skaterSubStats
    ? computeSkaterPillars(skaterSubStats, template.slot)
    : undefined;
  const goaliePillars = goalieSubStats
    ? computeGoaliePillars(goalieSubStats)
    : undefined;

  return {
    ovr,
    rarity,
    maxLevel: isPro ? 15 : 10,
    levelBonus,
    proBonus,
    skaterStats: template.skaterStats
      ? {
          sho: clampStat(template.skaterStats.sho + totalBonus),
          pas: clampStat(template.skaterStats.pas + totalBonus),
          def: clampStat(template.skaterStats.def + totalBonus),
          phy: clampStat(template.skaterStats.phy + totalBonus),
          dek: clampStat(template.skaterStats.dek + totalBonus),
          spd: clampStat(template.skaterStats.spd + totalBonus),
        }
      : undefined,
    goalieStats: template.goalieStats
      ? {
          ref: clampStat(template.goalieStats.ref + totalBonus),
          glo: clampStat(template.goalieStats.glo + totalBonus),
          pos: clampStat(template.goalieStats.pos + totalBonus),
          bre: clampStat(template.goalieStats.bre + totalBonus),
          but: clampStat(template.goalieStats.but + totalBonus),
          vis: clampStat(template.goalieStats.vis + totalBonus),
        }
      : undefined,
    skaterSubStats,
    goalieSubStats,
    skaterPillars,
    goaliePillars,
  };
}

export interface SynergyBadge {
  id: string;
  type: 'club' | 'nation' | 'role';
  label: string;
  detail: string;
  bonus: number;
  count?: number;
}

export interface LineChemistryResult {
  badges: SynergyBadge[];
  totalBonusPoints: number;
  cardBonuses: Record<string, number>; // keyed by template.id
}

export function calculateLineChemistry(cards: PlayerTemplate[]): LineChemistryResult {
  const validCards = cards.filter(Boolean);
  const badges: SynergyBadge[] = [];
  const cardBonuses: Record<string, number> = {};

  if (validCards.length === 0) {
    return { badges, totalBonusPoints: 0, cardBonuses };
  }

  const clubCounts: Record<string, number> = {};
  const nationCounts: Record<string, number> = {};

  for (const c of validCards) {
    clubCounts[c.clubId] = (clubCounts[c.clubId] || 0) + 1;
    nationCounts[c.nation] = (nationCounts[c.nation] || 0) + 1;
  }

  for (const [clubId, count] of Object.entries(clubCounts)) {
    if (count >= 2) {
      const club = getClubById(clubId);
      const bonus = count >= 4 ? 2 : 1;
      badges.push({
        id: `club-${clubId}`,
        type: 'club',
        label: `${club?.code ?? clubId.toUpperCase()} ×${count}`,
        detail: `Klubová souhra (${club?.name ?? clubId})`,
        bonus,
        count,
      });
    }
  }

  for (const [nation, count] of Object.entries(nationCounts)) {
    if (count >= 2) {
      const bonus = count >= 4 ? 2 : 1;
      badges.push({
        id: `nation-${nation}`,
        type: 'nation',
        label: `${nation} ×${count}`,
        detail: `Národní vazba (${nation})`,
        bonus,
        count,
      });
    }
  }

  // Tactical Role Combo — Forward Trio
  const forwards = validCards.filter((c) => c.position === 'F');
  if (forwards.length === 3) {
    const uniqueRoles = new Set(forwards.map((f) => f.role));
    if (uniqueRoles.size === 3) {
      badges.push({
        id: 'role-forward-trio',
        type: 'role',
        label: 'Kompletní útok',
        detail: '3 různé role v útočné trojici',
        bonus: 1,
      });
    }
  }

  // Tactical Role Combo — Defense Pair
  const defenders = validCards.filter((c) => c.position === 'D');
  if (defenders.length === 2) {
    const hasOff = defenders.some((d) => d.role === 'OFFENSIVE_D');
    const hasDef = defenders.some(
      (d) => d.role === 'SHUTDOWN_D' || d.role === 'ENFORCER_D'
    );
    if (hasOff && hasDef) {
      badges.push({
        id: 'role-defense-pair',
        type: 'role',
        label: 'Vyvážený pár',
        detail: 'Ofenzivní + Defenzivní obránce',
        bonus: 1,
      });
    }
  }

  // Tactical Combo — Screen & Point Bomb (Power Forward + Offensive D)
  const hasPowerFwd = forwards.some((f) => f.role === 'POWER_FORWARD');
  const hasOffDef = defenders.some((d) => d.role === 'OFFENSIVE_D');
  if (hasPowerFwd && hasOffDef) {
    badges.push({
      id: 'role-screen-point',
      type: 'role',
      label: 'Modrá & clona',
      detail: 'Střela od modré + teče a dorážky před brankou',
      bonus: 1,
    });
  }

  // Faceoff Master Synergy — Center with elite VHA >= 85
  const faceoffMaster = forwards.find(
    (f) => f.slot === 'C' && getEffectiveSkaterSubAttributes(f).vha >= 85
  );
  if (faceoffMaster) {
    badges.push({
      id: 'role-faceoff-master',
      type: 'role',
      label: 'Mistr buly',
      detail: `${faceoffMaster.lastName} dominuje na vhazování (VHA 85+)`,
      bonus: 1,
    });
  }

  const hasFwdCombo = badges.some((b) => b.id === 'role-forward-trio');
  const hasDefCombo = badges.some((b) => b.id === 'role-defense-pair');
  const hasScreenCombo = badges.some((b) => b.id === 'role-screen-point');
  const hasFoCombo = badges.some((b) => b.id === 'role-faceoff-master');

  for (const c of validCards) {
    let bonus = 0;
    if (clubCounts[c.clubId] >= 2) bonus += clubCounts[c.clubId] >= 4 ? 2 : 1;
    if (nationCounts[c.nation] >= 2) bonus += nationCounts[c.nation] >= 4 ? 2 : 1;
    if (hasFwdCombo && c.position === 'F') bonus += 1;
    if (hasDefCombo && c.position === 'D') bonus += 1;
    if (hasScreenCombo && (c.role === 'POWER_FORWARD' || c.role === 'OFFENSIVE_D')) bonus += 1;
    if (hasFoCombo && c.position === 'F') bonus += 1;
    if (bonus > 0) cardBonuses[c.id] = Math.min(3, bonus);
  }

  badges.sort((a, b) => b.bonus - a.bonus);
  const totalBonusPoints = badges.reduce((sum, b) => sum + b.bonus, 0);

  return { badges, totalBonusPoints, cardBonuses };
}

export function getActiveInstanceIds(profile: UserClubProfile): Set<string> {
  const ids = new Set<string>();
  if (profile.starterGoalieId) ids.add(profile.starterGoalieId);
  if (profile.backupGoalieId) ids.add(profile.backupGoalieId);
  for (const line of profile.lines) {
    if (line.lw) ids.add(line.lw);
    if (line.c) ids.add(line.c);
    if (line.rw) ids.add(line.rw);
    if (line.ld) ids.add(line.ld);
    if (line.rd) ids.add(line.rd);
  }
  return ids;
}

export function getLineCards(
  profile: UserClubProfile,
  line: LineFormation
): Array<{ slot: 'LW' | 'C' | 'RW' | 'LD' | 'RD'; instance: OwnedCardInstance; template: PlayerTemplate }> {
  const byId = new Map(profile.collection.map((i) => [i.instanceId, i]));
  const result: Array<{ slot: 'LW' | 'C' | 'RW' | 'LD' | 'RD'; instance: OwnedCardInstance; template: PlayerTemplate }> = [];
  const entries: Array<['LW' | 'C' | 'RW' | 'LD' | 'RD', string | null | undefined]> = [
    ['LW', line.lw],
    ['C', line.c],
    ['RW', line.rw],
    ['LD', line.ld],
    ['RD', line.rd],
  ];
  for (const [slot, instId] of entries) {
    if (!instId) continue;
    const inst = byId.get(instId);
    if (!inst) continue;
    const tpl = getPlayerById(inst.templateId);
    if (!tpl) continue;
    result.push({ slot, instance: inst, template: tpl });
  }
  return result;
}

export interface TeamPowerSummary {
  assignedCount: number;
  requiredCount: number;
  isRosterComplete: boolean;
  avgOvr: number;
  exactAvgOvr: number;
  offRating: number;
  defRating: number;
  goalieRating: number;
  capUsed: number;
  capLimit: number;
  isOverCap: boolean;
  tier: CardRarity;
  nextTier: CardRarity | null;
  tierProgressPct: number;
  totalChemistryPoints: number;
  starInstance: OwnedCardInstance | null;
  starTemplate: PlayerTemplate | null;
}

export function calculateTeamPowerAndTier(profile: UserClubProfile): TeamPowerSummary {
  const byId = new Map(profile.collection.map((i) => [i.instanceId, i]));
  const activeIds = getActiveInstanceIds(profile);

  const ovrs: number[] = [];
  const offOvrs: number[] = [];
  const defOvrs: number[] = [];
  const goalieOvrs: number[] = [];
  let capUsed = 0;

  let starInstance: OwnedCardInstance | null = null;
  let starTemplate: PlayerTemplate | null = null;
  let starOvr = -1;

  for (const id of activeIds) {
    const inst = byId.get(id);
    if (!inst) continue;
    const tpl = getPlayerById(inst.templateId);
    if (!tpl) continue;
    const eff = getEffectiveCardStats(tpl, inst);
    ovrs.push(eff.ovr);
    capUsed += tpl.salaryCapHit;

    if (tpl.position === 'F') offOvrs.push(eff.ovr);
    else if (tpl.position === 'D') defOvrs.push(eff.ovr);
    else goalieOvrs.push(eff.ovr);

    if (eff.ovr > starOvr) {
      starOvr = eff.ovr;
      starInstance = inst;
      starTemplate = tpl;
    }
  }

  let totalChemistryPoints = 0;
  for (const line of profile.lines) {
    const cards = getLineCards(profile, line).map((e) => e.template);
    totalChemistryPoints += calculateLineChemistry(cards).totalBonusPoints;
  }

  const avg = (arr: number[]) =>
    arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0;
  const exactAvgOvr = ovrs.length
    ? ovrs.reduce((a, b) => a + b, 0) / ovrs.length
    : 0;
  const avgOvr = Math.round(exactAvgOvr);
  const tier = getRarityFromOvr(avgOvr || 75);
  const tierIdx = RARITY_ORDER.indexOf(tier);
  const nextTier =
    tierIdx >= 0 && tierIdx < RARITY_ORDER.length - 1
      ? RARITY_ORDER[tierIdx + 1]
      : null;

  let tierProgressPct = 100;
  if (nextTier) {
    const currentFloor = Math.max(74, RARITY_META[tier].minOvr);
    const nextMin = RARITY_META[nextTier].minOvr;
    const span = Math.max(1, nextMin - currentFloor);
    tierProgressPct = Math.min(
      100,
      Math.max(4, Math.round(((exactAvgOvr - currentFloor) / span) * 100))
    );
  }

  return {
    assignedCount: activeIds.size,
    requiredCount: 20,
    isRosterComplete: activeIds.size === 20,
    avgOvr,
    exactAvgOvr,
    offRating: avg(offOvrs),
    defRating: avg(defOvrs),
    goalieRating: avg(goalieOvrs),
    capUsed: Math.round(capUsed * 10) / 10,
    capLimit: SALARY_CAP_MILLIONS,
    isOverCap: capUsed > SALARY_CAP_MILLIONS,
    tier,
    nextTier,
    tierProgressPct,
    totalChemistryPoints,
    starInstance,
    starTemplate,
  };
}

export interface CollectorStatCell {
  code: string;
  value: number;
  isBest: boolean;
}

export interface CardCollectorMeta {
  tierPill: string;
  tierTone: 'ceramics' | 'acrylic' | 'porcelain' | 'gold';
  pillBgLight: string;
  pillTextLight: string;
  pillBgDark: string;
  pillTextDark: string;
  accentBar: string;
  materialCaption: string;
  serialCode: string;
  age: number;
  sixStats: CollectorStatCell[];
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Generates clean Hockey Manager collector metadata matching the reference card anatomy:
 * Tier pill (Prospect / Impact / Elite / Franchise), serial code (J01 · 088), age,
 * material caption, and the 6 Czech attributes (BRU, STŘ, PŘI, OBR, FYZ, IQ).
 */
export function getCardCollectorMeta(
  template: PlayerTemplate,
  effectiveStats: EffectiveCardStats,
  isPro = false
): CardCollectorMeta {
  const ovr = effectiveStats.ovr;
  const h = hashString(template.id);
  const age = ovr <= 77 ? 17 + (h % 6) : 21 + (h % 11);
  const seriesNum = ovr >= 85 ? 'S03' : ovr >= 83 ? 'S02' : ovr >= 79 ? 'S01' : 'J01';
  const serialCode = `${seriesNum} · ${String(template.number).padStart(3, '0')}`;

  let tierPill = 'Prospect';
  let tierTone: CardCollectorMeta['tierTone'] = 'ceramics';
  let pillBgLight = '#E0F2FE';
  let pillTextLight = '#0369A1';
  let pillBgDark = 'rgba(14, 165, 233, 0.18)';
  let pillTextDark = '#7DD3FC';
  let accentBar = '#0284C7';
  let materialCaption = 'Matná sněhová keramika · Mládež a základ kádru';

  if (isPro || ovr >= 92) {
    tierPill = isPro ? 'Elite ★' : 'Franchise';
    tierTone = 'gold';
    pillBgLight = '#FEF3C7';
    pillTextLight = '#92400E';
    pillBgDark = 'rgba(245, 158, 11, 0.22)';
    pillTextDark = '#FCD34D';
    accentBar = '#D97706';
    materialCaption = 'Zlatý sběratelský porcelán · Tvář organizace';
  } else if (ovr >= 85) {
    tierPill = 'Elite';
    tierTone = 'gold';
    pillBgLight = '#FEF3C7';
    pillTextLight = '#92400E';
    pillBgDark = 'rgba(234, 179, 8, 0.2)';
    pillTextDark = '#FDE047';
    accentBar = '#D97706';
    materialCaption = 'Porcelán se zlatým nádechem · Elitní hvězdy';
  } else if (ovr >= 83) {
    tierPill = 'Elite';
    tierTone = 'porcelain';
    pillBgLight = '#FEF3C7';
    pillTextLight = '#92400E';
    pillBgDark = 'rgba(245, 158, 11, 0.18)';
    pillTextDark = '#FCD34D';
    accentBar = '#B45309';
    materialCaption = 'Šampaňský porcelán · Klíčoví lídři (83–84 OVR)';
  } else if (ovr >= 79) {
    tierPill = 'Impact';
    tierTone = 'acrylic';
    pillBgLight = '#E0E7FF';
    pillTextLight = '#3730A3';
    pillBgDark = 'rgba(99, 102, 241, 0.2)';
    pillTextDark = '#A5B4FC';
    accentBar = '#4338CA';
    materialCaption = 'Ledovcový akryl · Opory kádru (79–82 OVR)';
  }

  const rawSix: Array<{ code: string; value: number }> =
    template.position === 'G' && effectiveStats.goaliePillars
      ? [
          { code: 'REF', value: effectiveStats.goaliePillars.ref },
          { code: 'POZ', value: effectiveStats.goaliePillars.poz },
          { code: 'KNT', value: effectiveStats.goaliePillars.knt },
          { code: 'PŘE', value: effectiveStats.goaliePillars.pre },
          { code: 'NÁJ', value: effectiveStats.goaliePillars.naj },
          { code: 'MNT', value: effectiveStats.goaliePillars.mnt },
        ]
      : effectiveStats.skaterPillars
      ? [
          { code: 'BRU', value: effectiveStats.skaterPillars.bru },
          { code: 'STŘ', value: effectiveStats.skaterPillars.str },
          { code: 'KRE', value: effectiveStats.skaterPillars.kre },
          { code: 'OBR', value: effectiveStats.skaterPillars.obr },
          { code: 'FYZ', value: effectiveStats.skaterPillars.fyz },
          { code: 'IQ', value: effectiveStats.skaterPillars.iq },
        ]
      : [];

  const maxVal = rawSix.reduce((m, s) => Math.max(m, s.value), -1);
  let markedBest = false;
  const sixStats: CollectorStatCell[] = rawSix.map((s) => {
    const isBest = !markedBest && s.value === maxVal;
    if (isBest) markedBest = true;
    return { ...s, isBest };
  });

  return {
    tierPill,
    tierTone,
    pillBgLight,
    pillTextLight,
    pillBgDark,
    pillTextDark,
    accentBar,
    materialCaption,
    serialCode,
    age,
    sixStats,
  };
}

