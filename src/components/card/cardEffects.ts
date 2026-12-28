export type CardEffectPreset =
  | 'legacy'
  | 'physical-foil'
  | 'arena-broadcast'
  | 'holo-prism'
  | 'hybrid';

export interface CardEffectPresetMeta {
  id: CardEffectPreset;
  code: '0' | 'A' | 'B' | 'C' | 'D';
  name: string;
  shortName: string;
  description: string;
  highlights: string[];
  recommended?: boolean;
}

export const CARD_EFFECT_PRESETS: CardEffectPresetMeta[] = [
  {
    id: 'legacy',
    code: '0',
    name: 'Současný stav',
    shortName: 'Legacy',
    description:
      'Aktuální verze ze hry: jednoduchý bílý bodový odlesk a animovaný pruh pouze u Immortal Patch ★.',
    highlights: ['Základní radial glare', 'Foil jen na Immortal ★'],
  },
  {
    id: 'physical-foil',
    code: 'A',
    name: 'Physical Foil & Refractors',
    shortName: 'Foil',
    description:
      'Autentické sběratelské povrchy (Upper Deck / Panini Prizm): každá z 5 sérií má vlastní kovový/lakovaný materiál, směrový odlesk přes tkaný patch a 3D parallax hloubku.',
    highlights: [
      'Copper: broušený měděný lesk',
      'Authentics: UV lak + kruhy',
      'Gold Arch: 24K fólie + perforace',
      'Patch / Immortal: titan & holo refraktor',
    ],
  },
  {
    id: 'arena-broadcast',
    code: 'B',
    name: 'Arena Broadcast FX',
    shortName: 'Arena',
    description:
      'Živá atmosféra hokejové arény v barvách klubu: procházející světelné kužely, ambientní záře okolo karty, jemný ledový třpyt a pulzující aura u elitních karet a schopností.',
    highlights: [
      'Klubové reflektory za hráčem',
      'Ambientní glow v barvách klubu',
      'Ledové jiskry a pulzující okraj',
    ],
  },
  {
    id: 'holo-prism',
    code: 'C',
    name: 'Holographic Prism Max',
    shortName: 'Prism',
    description:
      'Výrazný „Supercard / Holo“ styl: silný duhový color-dodge refraktor, diamantová mikromřížka vázaná na náklon, rotující prismatický rámeček a větší 3D odskok hráče.',
    highlights: [
      'Duhový refraktor dle náklonu',
      'Diamantový prism pattern',
      'Rotující okraj na top 2 sériích',
    ],
  },
  {
    id: 'hybrid',
    code: 'D',
    name: 'Hybrid (Foil + Arena Glow)',
    shortName: 'Hybrid ★',
    description:
      'Doporučená kombinace: fyzicky věrné sběratelské materiály na všech 5 sériích plus jemná klubová aura, arénové kužely světla a zlaté/ledové jiskry na elitních edicích.',
    highlights: [
      'Čistý fyzický tisk na všech kartách',
      'Klubové reflektory na top edicích',
      '3D parallax + lesk tkaného patche',
    ],
    recommended: true,
  },
];

export function getCardEffectPresetMeta(id: CardEffectPreset): CardEffectPresetMeta {
  return CARD_EFFECT_PRESETS.find((p) => p.id === id) ?? CARD_EFFECT_PRESETS[0];
}
