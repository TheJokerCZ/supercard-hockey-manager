export type CardSeriesId =
  | 'victory-copper'
  | 'prime-authentics'
  | 'gold-arch'
  | 'authentic-patch'
  | 'master-immortal';

export interface CardSeriesMeta {
  id: CardSeriesId;
  index: number;
  name: string;
  shortName: string;
  editionBadge: string;
  ovrRangeLabel: string;
  serialMax: number;
  sampleOvr: number;
  description: string;
  accentHex: string;
}

export const CARD_SERIES_LIST: CardSeriesMeta[] = [
  {
    id: 'victory-copper',
    index: 1,
    name: 'Victory Copper',
    shortName: 'Victory',
    editionBadge: 'BASE SERIES',
    ovrRangeLabel: '75–76 OVR',
    serialMax: 999,
    sampleOvr: 76,
    description:
      'Klasická broušená měděná edice s levým zkoseným rámem, šestihranným výřezem pro klubový znak a stadionovým pozadím.',
    accentHex: '#C87A35',
  },
  {
    id: 'prime-authentics',
    index: 2,
    name: 'Prime Authentics',
    shortName: 'Authentics',
    editionBadge: 'ROOKIE & CORE',
    ovrRangeLabel: '77–79 OVR',
    serialMax: 499,
    sampleOvr: 79,
    description:
      'Čistá lesklá bílá karta se svislým hřbetem vlevo, soustřednými kovovými kruhy v barvě klubu a obloukovou jmenovkou.',
    accentHex: '#0284C7',
  },
  {
    id: 'gold-arch',
    index: 3,
    name: 'Gold Edition',
    shortName: 'Gold Arch',
    editionBadge: 'GAME EDITION',
    ovrRangeLabel: '80–82 OVR',
    serialMax: 199,
    sampleOvr: 82,
    description:
      'Perleťově bílá a broušené 24K zlato s tečkovanou perforací, obřím dutým číslem dresu, raženým sériovým číslem a tmavým portálem.',
    accentHex: '#D4A843',
  },
  {
    id: 'authentic-patch',
    index: 4,
    name: 'Authentic Patch',
    shortName: 'Game Patch',
    editionBadge: 'FABRIC PATCH',
    ovrRangeLabel: '83–84 OVR',
    serialMax: 50,
    sampleOvr: 84,
    description:
      'Broušená ocelová křídla s gravírovanými rysky, horní jmenovka a okénko s realistickou tkanou látkou herního dresu klubu.',
    accentHex: '#94A3B8',
  },
  {
    id: 'master-immortal',
    index: 5,
    name: 'Immortal Patch ★',
    shortName: 'Immortal ★',
    editionBadge: 'LIMITED PRO',
    ovrRangeLabel: '85+ / PRO ★',
    serialMax: 10,
    sampleOvr: 92,
    description:
      'Vrcholná mistrovská série: tmavý obsidián, zlatá křídla, holografický odlesk a dvoubarevný vyšívaný patch dresu (/10).',
    accentHex: '#F5C451',
  },
];

export function getCardSeriesFromOvr(effectiveOvr: number, isPro = false): CardSeriesId {
  if (isPro || effectiveOvr >= 85) return 'master-immortal';
  if (effectiveOvr >= 83) return 'authentic-patch';
  if (effectiveOvr >= 80) return 'gold-arch';
  if (effectiveOvr >= 77) return 'prime-authentics';
  return 'victory-copper';
}

export function getCardSeriesMeta(id: CardSeriesId): CardSeriesMeta {
  return CARD_SERIES_LIST.find((s) => s.id === id) ?? CARD_SERIES_LIST[0];
}

export function formatSeriesSerial(playerId: string, seriesId: CardSeriesId): string {
  const meta = getCardSeriesMeta(seriesId);
  let h = 0;
  for (let i = 0; i < playerId.length; i++) {
    h = (h * 31 + playerId.charCodeAt(i)) % 100000;
  }
  const num = (h % meta.serialMax) + 1;
  const pad = meta.serialMax >= 100 ? 3 : 2;
  return `${String(num).padStart(pad, '0')}/${meta.serialMax}`;
}
