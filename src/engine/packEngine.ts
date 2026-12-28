import { PlayerTemplate, RARITY_ORDER, getRarityFromOvr } from '../types/game';
import { PLAYERS } from '../data/players';
import { CARD_SERIES_LIST, getCardSeriesFromOvr } from '../data/cardSeries';

export interface PackDef {
  id: string;
  name: string;
  subtitle: string;
  tierTag: string;
  cost: number;
  cardsCount: number;
  description: string;
  pillBg: string;
  pillText: string;
  accentHex: string;
  secondaryHex: string;
  odds: Array<{ label: string; pct: string }>;
  minOvr: number;
  maxOvr: number;
  guaranteedMinOvr: number;
  rollPool: () => Array<{ min: number; max: number; weight: number }>;
}

export const PACK_DEFS: PackDef[] = [
  {
    id: 'victory',
    name: 'Copper & Authentics',
    subtitle: 'BASE EDITION',
    tierTag: 'BASE',
    cost: 100,
    cardsCount: 3,
    description: 'Měděné karty Copper a bílé Rookie/Prime Authentics (75–80 OVR).',
    pillBg: 'rgba(180, 108, 60, 0.20)',
    pillText: '#F1C194',
    accentHex: '#C77C34',
    secondaryHex: '#334155',
    odds: [
      { label: 'Copper', pct: '65 %' },
      { label: 'Authentics', pct: '28 %' },
      { label: 'Gold Arch', pct: '7 %' },
    ],
    minOvr: 75,
    maxOvr: 80,
    guaranteedMinOvr: 76,
    rollPool: () => [
      { min: 75, max: 76, weight: 65 },
      { min: 77, max: 78, weight: 28 },
      { min: 79, max: 80, weight: 7 },
    ],
  },
  {
    id: 'gold-edition',
    name: 'Gold Edition Hobby',
    subtitle: '24K HOBBY BOX',
    tierTag: '/199',
    cost: 250,
    cardsCount: 3,
    description: 'Garance 79+ OVR, limitované Gold Arch /199 a šance na jersey Patch /50.',
    pillBg: 'rgba(202, 162, 74, 0.22)',
    pillText: '#FDE68A',
    accentHex: '#D4A843',
    secondaryHex: '#18140C',
    odds: [
      { label: 'Authentics', pct: '30 %' },
      { label: 'Gold Arch', pct: '62 %' },
      { label: 'Game Patch', pct: '8 %' },
    ],
    minOvr: 77,
    maxOvr: 84,
    guaranteedMinOvr: 79,
    rollPool: () => [
      { min: 77, max: 78, weight: 30 },
      { min: 79, max: 80, weight: 42 },
      { min: 81, max: 82, weight: 20 },
      { min: 83, max: 84, weight: 8 },
    ],
  },
  {
    id: 'game-patch',
    name: 'Authentic Patch Box',
    subtitle: 'MEMORABILIA SERIES',
    tierTag: 'PATCH /50',
    cost: 500,
    cardsCount: 3,
    description: 'Prémiový box s garancí 82+ OVR, látkovými Patch /50 a Immortal ★ /10.',
    pillBg: 'rgba(56, 189, 248, 0.20)',
    pillText: '#7DD3FC',
    accentHex: '#38BDF8',
    secondaryHex: '#F5C451',
    odds: [
      { label: 'Gold Arch', pct: '36 %' },
      { label: 'Game Patch', pct: '44 %' },
      { label: 'Immortal ★', pct: '20 %' },
    ],
    minOvr: 81,
    maxOvr: 85,
    guaranteedMinOvr: 82,
    rollPool: () => [
      { min: 81, max: 82, weight: 36 },
      { min: 83, max: 84, weight: 44 },
      { min: 85, max: 85, weight: 20 },
    ],
  },
];

function getSeriesRank(ovr: number): number {
  const sid = getCardSeriesFromOvr(ovr, false);
  const idx = CARD_SERIES_LIST.findIndex((s) => s.id === sid);
  return idx >= 0 ? idx : 0;
}

/**
 * Draws cards for a pack and ALWAYS sorts them ascending from weakest to strongest
 * so the final card is guaranteed to be the best pull.
 */
export function drawSortedPackTemplates(
  pack: PackDef,
  opts?: { forceSuperstar?: boolean }
): PlayerTemplate[] {
  const ranges = pack.rollPool();
  const pickByRange = (
    min: number,
    max: number,
    exclude: Set<string>
  ): PlayerTemplate => {
    const candidates = PLAYERS.filter(
      (p) => p.baseOvr >= min && p.baseOvr <= max && !exclude.has(p.id)
    );
    const pool =
      candidates.length > 0
        ? candidates
        : PLAYERS.filter((p) => p.baseOvr >= pack.minOvr && !exclude.has(p.id));
    return pool[Math.floor(Math.random() * pool.length)] ?? PLAYERS[0];
  };

  const results: PlayerTemplate[] = [];
  const used = new Set<string>();

  for (let i = 0; i < pack.cardsCount; i++) {
    if (i === pack.cardsCount - 1) {
      if (opts?.forceSuperstar) {
        const elitePool = PLAYERS.filter(
          (p) => p.baseOvr >= 85 && !used.has(p.id)
        );
        const star =
          elitePool[Math.floor(Math.random() * elitePool.length)] ??
          pickByRange(pack.guaranteedMinOvr, pack.maxOvr, used);
        used.add(star.id);
        results.push(star);
        continue;
      }
      const guaranteed = pickByRange(pack.guaranteedMinOvr, pack.maxOvr, used);
      used.add(guaranteed.id);
      results.push(guaranteed);
      continue;
    }

    const totalW = ranges.reduce((s, r) => s + r.weight, 0);
    let roll = Math.random() * totalW;
    let chosen = ranges[0];
    for (const r of ranges) {
      roll -= r.weight;
      if (roll <= 0) {
        chosen = r;
        break;
      }
    }
    const tpl = pickByRange(chosen.min, chosen.max, used);
    used.add(tpl.id);
    results.push(tpl);
  }

  return results.sort((a, b) => {
    const ovrDiff = a.baseOvr - b.baseOvr;
    if (ovrDiff !== 0) return ovrDiff;
    const rankDiff = getSeriesRank(a.baseOvr) - getSeriesRank(b.baseOvr);
    if (rankDiff !== 0) return rankDiff;
    const rA = RARITY_ORDER.indexOf(getRarityFromOvr(a.baseOvr));
    const rB = RARITY_ORDER.indexOf(getRarityFromOvr(b.baseOvr));
    return rA - rB;
  });
}

export function getPackExplosionTier(ovr: number): 'base' | 'gold' | 'elite' {
  if (ovr >= 83) return 'elite';
  if (ovr >= 80) return 'gold';
  return 'base';
}
