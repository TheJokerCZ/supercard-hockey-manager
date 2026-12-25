export type DesignThemeId =
  | 'pil-broadcast'
  | 'ceramic-studio'
  | 'slate-command'
  | 'ice-bento'
  | 'scouting-sheet'
  | 'midnight-hybrid';

export type NavPlacement =
  | 'bottom-capsule'
  | 'bottom-line'
  | 'bottom-dock'
  | 'top-segmented'
  | 'bottom-underline'
  | 'bottom-slab';

export type HomeLayoutType =
  | 'inspector'
  | 'split-console'
  | 'bento'
  | 'dossier'
  | 'desk-carousel';

export interface DesignThemeMeta {
  id: DesignThemeId;
  index: number;
  shortName: string;
  title: string;
  subtitle: string;
  layoutSummary: string;
  description: string;
  fontLabel: string;
  cardStyleName: string;
  navPlacement: NavPlacement;
  homeLayout: HomeLayoutType;
  isLight: boolean;
  swatches: [string, string, string, string];
  previewBg: string;
}

export const DESIGN_THEMES: DesignThemeMeta[] = [
  {
    id: 'pil-broadcast',
    index: 1,
    shortName: 'Broadcast',
    title: 'PIL Broadcast OLED',
    subtitle: 'OLED černá · NHL Broadcast rozhraní',
    layoutSummary: 'Matchday hub + spodní kapsule',
    description:
      'Věrná adaptace oficiální NHL aplikace. Čistá OLED černá, kontrastní bílé pilulky, elektrická modř pro data a interakce, dělené kruhy zápasů a spodní navigační kapsule.',
    fontLabel: 'Inter + JetBrains Mono',
    cardStyleName: 'Broadcast OLED (1:1)',
    navPlacement: 'bottom-capsule',
    homeLayout: 'bento',
    isLight: false,
    swatches: ['#000000', '#0D0E10', '#FFFFFF', '#0A9CFF'],
    previewBg: '#000000',
  },
  {
    id: 'ceramic-studio',
    index: 2,
    shortName: 'Ceramic',
    title: 'Ceramic Studio',
    subtitle: 'Originální desktop HM · světlá keramika',
    layoutSummary: 'Inspektor karty + spodní lišta',
    description:
      'Přesná přenosná verze referenčního návrhu. Sněhově bílá keramika, jemné 1px linky, KPI lišta, tmavě břidlicová tlačítka a čisté Inter + JetBrains Mono.',
    fontLabel: 'Inter + JetBrains Mono',
    cardStyleName: 'Keramika & Akryl (1:1)',
    navPlacement: 'bottom-line',
    homeLayout: 'inspector',
    isLight: true,
    swatches: ['#F3F6FA', '#FFFFFF', '#0F172A', '#0EA5E9'],
    previewBg: '#F3F6FA',
  },
  {
    id: 'slate-command',
    index: 3,
    shortName: 'Slate',
    title: 'Slate Command',
    subtitle: 'Tmavé IDE / Linear rozhraní',
    layoutSummary: 'Split konzole + plovoucí dock',
    description:
      'Precizní tmavý režim pro noční hraní bez křiklavého neonu. Dvousloupcová domovská konzole, plovoucí pilulkový dock dole a karbonové karty.',
    fontLabel: 'Plus Jakarta + Mono',
    cardStyleName: 'Grafitový karbon',
    navPlacement: 'bottom-dock',
    homeLayout: 'split-console',
    isLight: false,
    swatches: ['#0B0F17', '#111826', '#F8FAFC', '#38BDF8'],
    previewBg: '#0B0F17',
  },
  {
    id: 'ice-bento',
    index: 4,
    shortName: 'Bento',
    title: 'Ice Bento',
    subtitle: 'Tmavá Bento mřížka · barvy Slate',
    layoutSummary: 'Bento dlaždice + podtržené taby',
    description:
      'Bento rozvržení v tmavých barvách Slate: spodní lišta s podtrženými taby, ploché Bento dlaždice bez stínů a tmavé karty s rámovaným ledovým oknem.',
    fontLabel: 'DM Sans + Mono',
    cardStyleName: 'Rámované ledové okno (Dark)',
    navPlacement: 'bottom-underline',
    homeLayout: 'bento',
    isLight: false,
    swatches: ['#0B0F17', '#111826', '#F8FAFC', '#38BDF8'],
    previewBg: '#0B0F17',
  },
  {
    id: 'scouting-sheet',
    index: 5,
    shortName: 'Dossier',
    title: 'Scouting Dossier',
    subtitle: 'Technický papír · analytické tabulky',
    layoutSummary: 'Skautský ledger + podtržené taby',
    description:
      'Vzhled profesionálního skautského softwaru. Teplý papírový podklad, tabulkové řádky s tečkovanými linkami a technická karta s bary atributů 2×3.',
    fontLabel: 'Space Grotesk + Mono',
    cardStyleName: 'Skautský report (2×3 bary)',
    navPlacement: 'bottom-underline',
    homeLayout: 'dossier',
    isLight: true,
    swatches: ['#F5F4EF', '#FFFFFF', '#18181B', '#0F766E'],
    previewBg: '#F5F4EF',
  },
  {
    id: 'midnight-hybrid',
    index: 6,
    shortName: 'Hybrid',
    title: 'Midnight Desk',
    subtitle: 'Tmavý stůl + bílé sběratelské karty',
    layoutSummary: 'Karusel hvězd + 2×2 GM panel',
    description:
      'Nejlepší z obou světů: klidný tmavomodrý manažerský stůl, na kterém září bílé keramické karty ve stylu sběratelského pouzdra (slab).',
    fontLabel: 'Manrope + Mono',
    cardStyleName: 'Graded Collector Slab',
    navPlacement: 'bottom-slab',
    homeLayout: 'desk-carousel',
    isLight: false,
    swatches: ['#0C1320', '#131E30', '#FFFFFF', '#38BDF8'],
    previewBg: '#0C1320',
  },
];

export function getDesignThemeMeta(id: DesignThemeId): DesignThemeMeta {
  return DESIGN_THEMES.find((t) => t.id === id) ?? DESIGN_THEMES[0];
}
