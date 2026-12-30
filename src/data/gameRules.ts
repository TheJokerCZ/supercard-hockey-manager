import {
  CARD_SERIES_LIST,
} from './cardSeries';
import { CLUBS } from './clubs';
import { PLAYERS } from './players';
import { GOAL_HORNS } from '../audio/goalHorns';
import {
  GOALIE_PILLAR_DEFINITIONS,
  SKATER_PILLAR_DEFINITIONS,
} from '../engine/attributeEngine';
import {
  KEY_MOMENT_SCENARIOS,
  MATCH_LENGTH_PRESETS,
} from '../engine/matchMoments';
import {
  RARITY_META,
  RARITY_ORDER,
  SALARY_CAP_MILLIONS,
  TOTAL_JERSEY_PATTERNS,
} from '../types/game';

export type RulesSectionId =
  | 'OVERVIEW'
  | 'CARDS'
  | 'ATTRS'
  | 'LINEUP'
  | 'MATCH'
  | 'FATIGUE'
  | 'REWARDS'
  | 'GLOSSARY';

export interface RulesSectionTab {
  id: RulesSectionId;
  label: string;
  shortLabel: string;
}

export const RULES_SECTIONS: RulesSectionTab[] = [
  { id: 'OVERVIEW', label: 'Základy hry', shortLabel: 'Základy' },
  { id: 'CARDS', label: 'Karty & Sběr', shortLabel: 'Karty' },
  { id: 'ATTRS', label: 'Atributy (24+18)', shortLabel: 'Atributy' },
  { id: 'LINEUP', label: 'Sestava & Chemie', shortLabel: 'Sestava' },
  { id: 'MATCH', label: 'Zápas & Momenty', shortLabel: 'Zápas' },
  { id: 'FATIGUE', label: 'Únava, Tresty & Zranění', shortLabel: 'Únava' },
  { id: 'REWARDS', label: 'OT, Nájezdy & Odměny', shortLabel: 'Odměny' },
  { id: 'GLOSSARY', label: 'Slovník & Tipy', shortLabel: 'Slovník' },
];

export const GAME_FACTS = {
  clubCount: CLUBS.length,
  divisionCount: 4,
  playerCount: PLAYERS.length,
  salaryCap: SALARY_CAP_MILLIONS,
  starterCoins: 600,
  starterRosterCount: 20,
  activeSlotsCount: 20,
  goalHornsCount: GOAL_HORNS.length,
  jerseyPatternsCount: TOTAL_JERSEY_PATTERNS,
  cardSeriesCount: CARD_SERIES_LIST.length,
  rarities: RARITY_ORDER.map((r) => RARITY_META[r]),
  series: CARD_SERIES_LIST,
  skaterPillars: SKATER_PILLAR_DEFINITIONS,
  goaliePillars: GOALIE_PILLAR_DEFINITIONS,
  matchPresets: [
    MATCH_LENGTH_PRESETS.QUICK,
    MATCH_LENGTH_PRESETS.STANDARD,
    MATCH_LENGTH_PRESETS.FULL,
  ],
  singleMoments: Object.values(KEY_MOMENT_SCENARIOS).filter((s) => s.cardCount === 1),
  comboMoments: Object.values(KEY_MOMENT_SCENARIOS).filter((s) => s.cardCount === 2),
};

export interface RuleEntry {
  title: string;
  badge?: string;
  description: string;
  bullets?: string[];
  formula?: string;
}

export const OVERVIEW_RULES: RuleEntry[] = [
  {
    title: 'O čem je Supercard Hockey Manažer',
    badge: 'PIL',
    description:
      'Sbíráš hokejové karty z originální ligy Prime Ice League (PIL), skládáš 20člennou sestavu pod platovým stropem, ladíš chemii i taktiku a vedeš svůj klub v interaktivních 2D zápasech nebo rychlé simulaci.',
    bullets: [
      `${GAME_FACTS.clubCount} originálních klubů ve 4 divizích (Atlantic, Boreal, Continental, Pacific) a 2 konferencích (Eastern, Western).`,
      `${GAME_FACTS.playerCount} unikátních hráčských a brankářských karet napříč 5 sběratelskými sériemi.`,
      `${GAME_FACTS.jerseyPatternsCount} vzorů dresů, ${GAME_FACTS.clubCount} klubových znaků a ${GAME_FACTS.goalHornsCount} gólových sirén.`,
      'Ukládání postupu probíhá automaticky do zařízení i do cloudu (Firebase) — po propojení účtu (Google / e-mail) lze klub bezpečně přenést na jiné zařízení.',
    ],
  },
  {
    title: 'Startovní kádr a první kroky',
    description:
      'Při založení klubu zvolíš název, 3znakový kód, barvy, znak, vzor dresu a gólovou sirénu. Okamžitě dostaneš startovní balíček do začátku:',
    bullets: [
      `Rozpočet ${GAME_FACTS.starterCoins} mincí na první balíčky v Obchodě.`,
      '20 startovních karet (OVR 75–77): 12 útočníků (4 centři + 8 křídel), 6 obránců a 2 brankáři.',
      'Automaticky složené 4 lajny, speciální formace (PP, PK, 3v3, nájezdy) i kapitáni (C/A).',
    ],
  },
  {
    title: 'Hlavní obrazovky aplikace',
    description: 'Celá hra se ovládá z 5 základních záložek:',
    bullets: [
      'Přehled — rychlý start exhibičního zápasu, síla týmu (OVR), volný platový strop, nejlepší karty a náhled ligy.',
      'Sestava — 4 útočné trojice, 3 obranné páry, brankáři, speciální formace (PP/PK/OT/SN), kapitáni (C/A) a taktika.',
      'Karty — kompletní sbírka i katalog všech karet ligy s filtry (pozice, série, klub, hledání) a řazením podle statistik.',
      'Obchod — nákup a interaktivní otevírání balíčků karet s různými garancemi OVR.',
      'Klub — úprava identity, výběr gólové sirény, nastavení zvuku, tabulky statistik kádru, historie posledních 10 zápasů a přehled 32 klubů ligy.',
    ],
  },
];

export const CARD_RULES: RuleEntry[] = [
  {
    title: 'Úrovně (Level), XP a PRO karty',
    badge: 'PROGRES',
    description:
      'Každá vlastněná karta sbírá po odehraných zápasech zkušenosti (XP) a automaticky zvyšuje svůj level i hodnocení.',
    formula: 'Potřebné XP na další level = 55 + (level − 1) × 35',
    bullets: [
      'Běžná karta: max. level 10. PRO karta: max. level 15.',
      'Bonus za level: +0,4 ke každému atributu za každý level nad 1 (zaokrouhleno dolů, tedy každých 2–3 levely +1).',
      'Bonus za status PRO ★: +3 ke všem atributům a OVR navíc a přechod na nejvyšší vizuální sérii Immortal Patch ★.',
      'Po dosažení maximálního levelu už XP nepřekračují strop dané úrovně.',
    ],
  },
  {
    title: 'Speciální schopnosti karet',
    description:
      'Karty mohou mít speciální schopnost (Ability), která přímo navyšuje vybrané sub-atributy v zápase.',
    bullets: [
      'Pokud klíčový moment odpovídá zaměření schopnosti (např. střela, přihrávka, blok nebo zákrok), karta získá plný bonus schopnosti.',
      'V ostatních scénářích poskytuje schopnost částečný bonus (přibližně 55 %, minimálně +2).',
      'Detail každé karty navíc porovnává její atributy s průměrem stejné pozice a kvalitativní série a zvýrazňuje nadprůměrné (silné a podpisové) dovednosti.',
    ],
  },
  {
    title: 'Hráčské milníky (Achievementy)',
    description:
      'V detailu každé karty na záložce Kariéra se sledují osobní kariérní milníky rozdělené do úrovní Bronz, Stříbro, Zlato a Legenda:',
    bullets: [
      'Hráč v poli (15 milníků): Debut, 15 a 40 zápasů, 1/10/25 gólů, 10 asistencí, 20 bodů, 2 vítězné góly (GWG), 3 góly v přesilovce (PPG), 15 hitů, 12 bloků, 25 vyhraných buly, 3× hvězda zápasu, PRO status.',
      'Brankář (10 milníků): Debut, 1 a 10 výher, 50 a 150 zákroků, 1 a 3 čistá konta (SO), 3 chycené nájezdy, 3× hvězda zápasu, PRO status.',
    ],
  },
];

export const LINEUP_RULES: RuleEntry[] = [
  {
    title: 'Složení kádru a platový strop',
    badge: `$${SALARY_CAP_MILLIONS.toFixed(1)}M`,
    description:
      'Do zápasu nastupuje aktivní 20členná sestava. Každá karta má svůj platový dopad (Salary Cap Hit).',
    bullets: [
      '12 útočníků (4 lajny po LW, C, RW), 6 obránců (3 páry LD, RD), 2 brankáři (1. jednička + 2. náhradník).',
      `Platový strop je $${SALARY_CAP_MILLIONS.toFixed(1)}M — v Přehledu i v Sestavě vidíš aktuální čerpání a volný prostor.`,
      'Sestavu můžeš upravovat ručně po slotech, nechat ji automaticky optimalizovat (tlačítko Auto), nebo ji kompletně vyčistit.',
    ],
  },
  {
    title: 'Postavení mimo přirozený post',
    badge: 'PENALIZACE',
    description:
      'Nasazení hráče na nepřirozený post snižuje jeho efektivní sub-atributy v zápase:',
    bullets: [
      'Stejný post (např. LW → LW): 0 (bez postihu).',
      'Centr na křídle (C → LW/RW): −1.',
      'Opačné křídlo nebo opačná strana obrany (LW ↔ RW, LD ↔ RD): −2.',
      'Křídlo postavené na centra (LW/RW → C): −4.',
      'Útočník v obraně nebo obránce v útoku (F ↔ D): −10.',
      'Hráč z pole v brance nebo brankář v poli (G ↔ F/D): −20.',
    ],
  },
  {
    title: 'Chemie a souhra formace',
    badge: 'MAX +3 / KARTU',
    description:
      'Hráči v téže pětce (resp. útočné trojici 4. lajny) získávají bonusy do soubojů podle společných vazeb. Celkový bonus chemie na jednu kartu je omezen na +3:',
    bullets: [
      'Klubová souhra: 2–3 hráči ze stejného klubu (+1), 4+ hráči (+2).',
      'Národní vazba: 2–3 hráči stejné národnosti (+1), 4+ hráči (+2).',
      'Kompletní útok (+1): 3 různé role v útočné trojici (LW, C, RW).',
      'Vyvážený pár (+1): ofenzivní bek (OFD) + defenzivní/tvrdý bek (DFD/ENF).',
      'Modrá & clona (+1): silový útočník (PWF) + ofenzivní bek (OFD).',
      'Mistr buly (+1): centr (C) s atributem vhazování VHA 85+.',
    ],
  },
  {
    title: 'Kapitán (C) a asistenti (A)',
    description:
      'Lídři kabiny dostávají pevný bonus do každého zápasového souboje (navíc k chemii, přičemž otřesení hráče dává −2):',
    bullets: [
      'Kapitán (C): +2 ke všem soubojovým bonusům.',
      'Asistenti (A1, A2): +1 ke všem soubojovým bonusům.',
    ],
  },
  {
    title: 'Speciální formace',
    description:
      'Mimo hru 5 na 5 používá engine tvé speciální formace (pokud nejsou vyplněny nebo jsou hráči nedostupní, automaticky doplní nejlepší hráče ze základních lajn):',
    bullets: [
      'Přesilovka PP1 a PP2 (5 na 4): 4 útočníci + 1 rozehrávající bek na modré (QB).',
      'Oslabení PK1 a PK2 (4 na 5): 2 útočníci + 2 obránci (při hře 3 na 5 se vybírají 3 hráči).',
      'Prodloužení OT1 a OT2 (3 na 3): 2 útočníci + 1 obránce.',
      'Pořadí nájezdů (SN): 1. až 5. exekutor (při náhlé smrti pokračují další hráči týmu).',
    ],
  },
  {
    title: 'Taktika týmu (4 nastavení)',
    description:
      'Taktiku nastavuješ trvale v záložce Sestava → Taktika a během zápasu ji můžeš kdykoli měnit přes Střídačku:',
    bullets: [
      'Riziko a forčeking: Jistota (+1 obrana, −1 útok, spotřeba staminy ×0,88) · Střed (neutrální) · Tlak (+1 útok, −1 obrana, stamina ×1,18).',
      'Styl střelby: Pálit (+1 na švih, teč, dorážky, signál po buly) · Mix (vyvážený) · Kombo (+1 na 2-karetní komba, one-timer, únik a trestné střílení).',
      'Fyzický důraz: Čistě (+2 vypichování, +1 obrana 2v1, −1 bodyček, stamina ×0,94, méně faulů) · Normál · Tvrdě (+2 bodyček, +1 závar/clona/dorážky, −1 vypichování, stamina ×1,12, více faulů a šance na 5+DKU).',
      'Vytížení lajn: 1.–2. lajna (hvězdy hrají častěji, rychleji se unaví) · Střední (vyvážené TOI) · 4 lajny (rovnoměrné rozložení, šetří staminu na závěr).',
      'Rychlé předvolby: Vyvážený, Tlak & kombo (ofenzivní), Beton & hity (defenzivní).',
    ],
  },
];

export const MATCH_MECHANICS_RULES: RuleEntry[] = [
  {
    title: 'Jak funguje zápas (Živý 2D vs. Simulace)',
    description:
      'Oba režimy běží na naprosto stejném simulátoru (LiveMatchController). Všech 100 % gólů vzniká výhradně v klíčových momentech — mezi nimi běží čas, buly, střely, hity, bloky, vyloučení a střídání lajn na pozadí.',
    bullets: [
      'Živý 2D zápas: sleduješ kluziště, čas, únavu i skóre a při každém klíčovém momentu sám vybíráš kartu (nebo dvojici karet) a případně použiješ Boost.',
      'Rychlá simulace: okamžitě odehraje celý zápas za použití stejných pravidel, momentů, taktiky i statistik.',
      'AI Auto režim: v živém zápase můžeš přepnout výběr karet na AI (při zamknutí AI se přestávky samy odpočítávají 8 sekund).',
      'Obtížnost soupeře: Vyrovnaný (Matched) upraví sílu soupeře podle tvého OVR; Plná síla PIL postaví soupeře v jeho reálné sile (+45 mincí při výhře).',
    ],
  },
  {
    title: 'Akční nabití karet a Cooldown (❄️ Střídá — 4 tahy)',
    badge: 'LIMITY',
    description:
      'Aby nešlo celý zápas točit jedinou hvězdu, má každý hráč v poli omezený počet plných nasazení podle délky zápasu a po odehrání momentu si musí odpočinout po dobu dalších 4 klíčových tahů (událostí):',
    bullets: [
      'Základní počet nabití na zápas: Rychlý (2), Standardní (3), Plný přenos (4).',
      'Bonusové nabití: +1 při výdrži VÝD ≥ 85 a +1 u PRO ★ karty (strop 3 / 4 / 5 dle režimu). Brankáři nejsou nabitími ani cooldownem omezeni.',
      'Cooldown (❄️ Střídá — 4 tahy): odehraná karta v poli je globálně zamčená na další 4 klíčové momenty (4 → 3 → 2 → 1 → 0) a přenáší se i přes přestávku třetin.',
      'Nouzové Přetížení (−5 / −6): pokud by na ledě nebyl dostatek dostupných karet (včetně 2-karetních komb), hra automaticky odemkne kartu s nejmenší zbývající pauzou s postihem −5 (−6 bez nabití) a extra ztrátou staminy.',
    ],
  },
  {
    title: 'Scouting soupeře a 3 taktické volby provedení',
    badge: 'TAKTIKA',
    description:
      'V každém klíčovém momentu vidíš předem pouze scouting protihráče (jeho nejsilnější a nejslabší atribut v souboji) — přesná procenta šance zůstávají skrytá až do samotného střetu!',
    bullets: [
      'Vždy si vybíráš kartu ručně (nic není předvybrané) a současně volíš 1 ze 3 způsobů provedení akce, které mění testované páry sub-atributů:',
      'Technické řešení (např. Klička na osu / Vypíchnout holí): v útoku s elitními kličkami (KLI 80+) může vynutit 2 min přesilovku; v obraně šetří staminu, ale u nízké disciplíny (DIS) riskuje 2 min podražení!',
      'Silové řešení (např. Tvrdá dělovka / Tvrdě tělem): maximální razance nebo drtivý hit (−8 % staminy soupeři); pomalý obránce ale může propadnout proti mrštnému hráči.',
      'Chytré / bezpečné řešení (např. Clona & Teč / Obětavý blok): stabilnější vyhodnocení a nižší rozptyl, v obraně stojí extra staminu.',
    ],
  },
  {
    title: 'Výpočet každého souboje (Logistická rovnice)',
    badge: 'ENGINE',
    description:
      'Každá karta se hodnotí přesně podle 2 hlavních atributů daného momentu, ovlivněných únavou, chemií, kapitánským bonusem, schopností, taktikou a momentem zápasu.',
    formula: 'P(úspěch) = 1 / (1 + e^(−k · (A − D + β₀ + ε)))',
    bullets: [
      'A je tvoje finální skóre karty (průměr 2 relevantních atributů + bonusy). D je skóre soupeře.',
      'ε je náhodná odchylka podle atributu Konzistence (KON) — vyšší KON znamená menší rozptyl (σ klesá ze 4,5 při KON 50 až na ~1,5 při KON 99).',
      'β₀ kalibruje realistickou úspěšnost podle typu šance (např. trestné střílení má vyšší šanci než střela z dálky) i délky zápasu.',
      'Momentum (−100 až +100) se mění po gólech, hitech, vyloučeních a oddechovém čase — přidává do souboje až ±2 body.',
      'Clutch bonus platí v závěru zápasu, prodloužení a nájezdech: škáluje atributy podle CLU (až cca +8 % při CLU 99).',
    ],
  },
  {
    title: 'Boost žetony (2 na zápas)',
    badge: '×2',
    description:
      'V každém zápase (bez ohledu na délku) máš k dispozici 2 Boost žetony, které můžeš aktivovat v rozhodujících klíčových momentech.',
    bullets: [
      'Posouvá logistickou šanci na úspěch (+0,38 k β₀ — výrazné zvýšení pravděpodobnosti výhry souboje).',
      'Zaručuje minimální bonus chemie +1 pro zvolenou kartu.',
      'U 2-karetního komba se při použití Boostu aplikuje posílení na oba dílčí souboje.',
    ],
  },
  {
    title: '2-karetní kombo momenty a synergie dvojice',
    badge: 'KOMBO',
    description:
      'V části klíčových momentů (cca 25–36 % podle režimu délky) vybíráš 2 karty najednou. Obě musí projít vlastním soubojem, a vzájemná chemie dvojice přidává bonus (max. +4):',
    bullets: [
      'Stejný klub: +2 · Stejná národnost: +1.',
      'Doplňkové role (+2): PLM+SNP, OFD+PWF, TWF+(SNP/PLM), nebo DFD/ENF+Brankář.',
      'Pokud vyhraješ 2/2 v útoku → gól (s asistencí 1. karty). Při 1/2 může přijít zákrok či tyčka. U 6v5 hrozí při 0/2 gól soupeře do prázdné branky!',
      'V obraně 2/2 = čistě zastavená akce; 1/2 = částečné vykrytí; 0/2 = velké riziko inkasovaného gólu.',
    ],
  },
  {
    title: 'Střídačka a trenérské zásahy',
    description:
      'Během živého zápasu můžeš kdykoli otevřít Střídačku a reagovat na vývoj:',
    bullets: [
      'Oddechový čas (1× za zápas): zastaví tlak soupeře, zruší zakázané uvolnění, doplní +28 % staminy všem hráčům v poli (+18 % brankáři), vrátí +1 akční nabití všem kartám, zkrátí cooldowny o 1 tah a zvedne Momentum o +22.',
      'Hra bez brankáře (6v5): můžeš odvolat brankáře do pole pro extra útočníka — hrozí však gól do prázdné branky (EMPTY_NET). V prodloužení 3v3 se gólman automaticky vrací.',
      'Střídání brankářů: kdykoli přepneš mezi 1. brankářem a náhradníkem (+10 Momentum). AI soupeře střídá gólmana automaticky, pokud inkasuje 4+ góly v prvních dvou třetinách.',
      'Změna taktiky za běhu: upravíš riziko, styl střelby, fyzický důraz i vytížení lajn.',
    ],
  },
];

export const FATIGUE_PENALTY_RULES: RuleEntry[] = [
  {
    title: 'Stamina a dopad únavy na výkon',
    badge: '0–100 %',
    description:
      'Každý hráč i brankář má během zápasu vlastní energii (Stamina). Otřesený hráč (SHAKEN) začíná s energií 88 %. Únava neovlivňuje všechny atributy stejně:',
    bullets: [
      '86–100 %: 100 % výkonu (bez postihu).',
      '55–85 %: mírný pokles z 100 % na 90 %.',
      '25–54 %: znatelný pokles z 90 % na 78 %.',
      'Pod 25 %: výrazné vyčerpání (až 68 % základního výkonu).',
      'Explozivní atributy (RYC, ZRY, AGI, ROV, ÚNI, NAP, HIT, SÍL, ODV, PŘES, DRU, ZÁK) klesají nejrychleji (×1,18 poklesu, minimum 0,64).',
      'Mentální atributy (VÝB, CLU, KON, CLO) jsou nejodolnější (×0,45 poklesu, minimum 0,84).',
    ],
  },
  {
    title: 'Rychlost únavy, situace a regenerace',
    description:
      'Spotřebu energie řídí atribut Výdrž (VÝD u hráčů, ODL u gólmanů), taktika a délka pobytu na ledě:',
    bullets: [
      'Dlouhé střídání bez přerušení zrychluje únavu: nad 42 s (×1,34) a nad 80 s (×1,68).',
      'Násobitel situace: 3v5 (×2,15), oslabení PK (×1,78), obrana 6v5 (×1,60), prodloužení 3v3 (×1,35), útok 6v5 (×1,22), hra 5v5 (×1,06), přesilovka PP (×0,76).',
      'Na střídačce hráč regeneruje energii — maximální strop obnovy ale postupně klesá s celkovým časem na ledě (TOI), minimálně na 75 %.',
      'Hrubá hra: tvrdé bodyčeky navíc ubírají energii zasaženému soupeři.',
    ],
  },
  {
    title: 'Vyloučení a tresty (PIM / TM)',
    description:
      'Tresty vznikají v průběhu hry podle disciplíny (DIS), přísnosti rozhodčího a nastaveného důrazu:',
    bullets: [
      'Menší trest (2 min): běžný faul (držení, krosček, seknutí, zdržování hry) — soupeř získává přesilovku 5v4.',
      'Příliš mnoho hráčů na ledě (2 min): týmový menší trest (lavička).',
      'Souběžné tresty (2 + 2 min): oba týmy po 2 minutách — hra 4 na 4.',
      'Dvojitý menší trest (2 + 2 min = 4 min): vysoká hůl / hrubost.',
      'Bitka (5 + 5 min): souběžné pětiminutové tresty pro oba hráče (nemění počet hráčů na ledě).',
      'Vzácně 5 min + do konce utkání (DKU, 25 TM): možné při nastavené tvrdé taktice (HEAVY_HITS) — hráč navíc dostane disciplinární stopku na 1 zápas.',
    ],
  },
  {
    title: 'Zranění, šrámy a disciplinární stopky',
    description:
      'Po tvrdých střetech může dojít ke zranění (riziko stoupá z 0,5 % na 1,2 % při tvrdé taktice a dále ×1,65 u hráče s únavou pod 45 %):',
    bullets: [
      'HEALTHY — plně fit, bez omezení.',
      'SHAKEN (Šrám) — hráč může nastoupit, ale startuje s energií 88 % a postihem −2 do soubojů. Po odehrání 1 zápasu bez dalšího střetu se uzdraví.',
      'INJURED (Zranění) — mimo sestavu na 1–5 zápasů (u lehčího otřesení možnost návratu po ošetření ještě v témže utkání).',
      'SUSPENDED (Stopka) — mimo sestavu na 1 zápas (po 5+DKU).',
      'Automatický náhradník: pokud máš v sestavě zraněného/potrestaného hráče, engine za něj do zápasu automaticky nasadí nejlepší dostupnou rezervu stejné pozice.',
      'Karty, které zápas vynechají (sedí mimo sestavu), se po každém utkání zotaví o 1 zápas.',
    ],
  },
];

export const REWARDS_RULES: RuleEntry[] = [
  {
    title: 'Prodloužení 3 na 3 (OT)',
    badge: 'NÁHLÁ SMRT',
    description:
      'Pokud je po 60 minutách (3 třetinách) nerozhodný stav, následuje prodloužení 3 na 3:',
    bullets: [
      'Používají se speciální formace OT1 a OT2 (2 útočníci + 1 obránce).',
      'Počet klíčových momentů v OT: Rychlý (1), Standardní (2), Plný přenos (3).',
      'Brankáři odvolaní v 3. třetině se na začátku prodloužení automaticky vrací do branky.',
      'První gól okamžitě ukončuje zápas. Pokud gól nepadne, rozhodují nájezdy.',
    ],
  },
  {
    title: 'Samostatné nájezdy (Shootout)',
    badge: '1 NA 0',
    description:
      'Rozhodující disciplína porovnává schopnosti exekutora a brankáře v přímém souboji 1 na 0. V živém zápase si před každým nájezdem sám volíš 1 ze 3 taktických provedení:',
    bullets: [
      'Jako střelec volíš: Blafák (KLI + ÚNI vs. HPK), Švih pod víko (ZÁP + ÚNI vs. LAP/ÚHL), nebo Mezi betony (CLU + ZÁP vs. BET/HLO).',
      'Jako brankář volíš: Vypíchnout holí (HPK), Vykrýt úhel (ÚHL + LAP), nebo Trpělivý rozklek (BET + ZÁK).',
      'Součástí nájezdů je i šance na trefení tyčky (POST).',
      'Pořadí prvních 5 exekutorů si určuješ v Sestavě (Speciální → 3v3 & SN).',
    ],
  },
  {
    title: 'Odměny v mincích po zápase',
    badge: 'MINCE',
    description: 'Mince se získávají v turnaji TEST CUP 10. Exhibiční zápasy slouží jen k tréninku a testování sestavy (bez odměny mincí, ale stále dávají XP a statistiky):',
    formula: 'TEST CUP 10: Výhra +60 · PP/SN +50 · Remíza/PPP +40 · Prohra +20',
    bullets: [
      'Startovní bonus do turnaje TEST CUP 10: +250 mincí.',
      'Výhra v základní hrací době (3 b.): +60 mincí · Výhra v PP/SN (2 b.): +50 mincí.',
      'Prohra v PP/SN (1 b.): +40 mincí · Prohra v základní hrací době (0 b.): +20 mincí.',
      'Exhibiční test: 0 mincí (pouze XP pro karty a záznam do testovací historie).',
    ],
  },
  {
    title: 'Zisk XP pro karty po zápase',
    badge: 'XP',
    description: 'Každý hráč, který nastoupil na led, dostane zkušenosti podle svého výkonu:',
    bullets: [
      'Základ za účast v zápase: +18 XP.',
      'Výsledek týmu: Výhra +12 XP · Prohra +5 XP.',
      'Kanadské body: Gól +16 XP · Asistence +10 XP.',
      'Ostatní akce: Vyhraný souboj v momentu +7 XP · Hit +2 XP · Blok +2 XP · Hvězda zápasu +20 XP.',
      'Brankář navíc: +1,4 XP za každý zákrok (zaokrouhleno) · Čisté konto (SO) +25 XP.',
    ],
  },
  {
    title: 'Vyhlášení 3 hvězd zápasu',
    description: 'Po siréně se počítá skóre pro každého hráče a vyberou se 3 nejlepší:',
    bullets: [
      'Hráč v poli: G × 8,5 + A × 5,0 + Střela × 0,6 + Blok × 1,2 + Hit × 0,9 + (při 3+ buly: úspěšnost × 3,5) + bonus za výhru.',
      'Brankář: Úspěšnost SV% × 18 + Zákroky × 0,35 + Zákroky proti dorážkám × 1,4 + bonus za výhru.',
    ],
  },
  {
    title: 'Balíčky v Obchodě a pravděpodobnosti',
    description: 'Každý balíček obsahuje 3 karty, přičemž 3. karta má garantovanou minimální úroveň OVR:',
    bullets: [
      'Copper & Authentics (100 mincí, garance 76+): Copper 65 % · Authentics 28 % · Gold Arch 7 % (rozsah 75–80 OVR).',
      'Gold Edition Hobby (250 mincí, garance 79+): Authentics 30 % · Gold Arch 62 % · Game Patch 8 % (rozsah 77–84 OVR).',
      'Authentic Patch Box (500 mincí, garance 82+): Gold Arch 36 % · Game Patch 44 % · Immortal ★ 20 % (rozsah 81–85 OVR).',
    ],
  },
];

export interface GlossaryItem {
  term: string;
  meaning: string;
}

export const GLOSSARY_ITEMS: GlossaryItem[] = [
  { term: 'OVR', meaning: 'Celkové hodnocení karty nebo průměrná síla týmu (50–99).' },
  { term: 'PRO ★', meaning: 'Vylepšená verze karty (+3 ke všem atributům, max. level 15, styl Immortal Patch).' },
  { term: 'PIL', meaning: 'Prime Ice League — originální liga s 32 kluby, 4 divizemi a 738 kartami.' },
  { term: 'VHA', meaning: 'Vhazování (buly). Rozhoduje o držení puku a spouští synergii Mistr buly (85+).' },
  { term: 'TEČ', meaning: 'Tečování střel ve vzduchu a pohotové dorážky v brankovišti.' },
  { term: 'ÚNI', meaning: 'Samostatný únik 1 na 0, trestné střílení a nájezdy (u hráčů i brankářů).' },
  { term: 'CLU', meaning: 'Klid v závěru (Clutch) — bonus v posledních minutách, OT a nájezdech.' },
  { term: 'VÝD / ODL', meaning: 'Výdrž hráče v poli / psychická odolnost brankáře proti únavě.' },
  { term: 'TOI', meaning: 'Time On Ice — celkový odehraný čas hráče na ledě.' },
  { term: 'PP / PK', meaning: 'Přesilová hra (Power Play 5v4) / Oslabení (Penalty Kill 4v5, 3v5).' },
  { term: 'OT / SN', meaning: 'Prodloužení 3 na 3 (Overtime) / Samostatné nájezdy (Shootout).' },
  { term: 'PPG / SHG / GWG', meaning: 'Gól v přesilovce / gól v oslabení / vítězný gól zápasu.' },
  { term: 'TM / PIM / DKU', meaning: 'Trestné minuty / Penaltový čas / Do konce utkání (5+20 = 25 TM + stopka).' },
  { term: 'SV% / GAA / SO', meaning: 'Úspěšnost zákroků (%) / Průměr inkasovaných gólů na 60 min / Čisté konto (nula).' },
  { term: '+/−', meaning: 'Bilance účasti na ledě při vstřelených a inkasovaných gólech.' },
  { term: 'Momentum', meaning: 'Psychická převaha týmu v zápase (−100 až +100), až ±2 do soubojů.' },
  { term: 'Strop ($82,5M)', meaning: 'Maximální doporučený součet platů aktivní 20členné sestavy.' },
  { term: 'SHAKEN', meaning: 'Lehký šrám po hitu: hráč hraje s 88 % energie a postihem −2 do dalšího zápasu.' },
];

export const PRO_TIPS: string[] = [
  'Na centra (C) vždy stavěj hráče s nejvyšším VHA (85+ navíc přidává týmovou synergii Mistr buly +1 celé trojici).',
  'Šetři akční nabití svých hvězd (2–4 na zápas podle délky) na přesilovky, 2-karetní kombo momenty a vyrovnanou 3. třetinu — a čti slabiny soupeře ve scoutingu!',
  'Oba Boost žetony si schovávej na vyrovnanou 3. třetinu, přesilovku nebo 2-karetní kombo momenty — právě tam nejčastěji rozhodují zápas.',
  'V kombo momentech páruj hráče ze stejného klubu (+2), národa (+1) nebo doplňkových rolí (PLM+SNP, OFD+PWF) — až +4 zdarma do obou duelů.',
  'Po dlouhé šňůře bez přerušení nebo před klíčovým momentem 3. třetiny použij Oddechový čas (1× za zápas) — vrátí +28 % staminy, +1 akční nabití všem kartám, zkrátí cooldowny o 1 tah a přidá +22 Momentum.',
  'Nechat unaveného hráče (<45 % energie) při tvrdé taktice výrazně zvyšuje riziko zranění po bodyčeku. Sleduj kondici a střídej 4 lajny!',
  'Vyplatí se šetřit na Authentic Patch Box (500 mincí): dává garanci 82+ OVR a 20% šanci na vrcholnou kartu Immortal ★.',
  'Zápas proti soupeři v „Plné síle PIL“ vynese +45 mincí navíc při výhře, a mód „Plný přenos“ přidá dalších +35 mincí i víc příležitostí pro sběr XP.',
];

export const PILLAR_WEIGHT_NOTES: string[] = [
  'Centři (C) mají vyšší váhu na VHA (30 %), POZ (35 %) a VÝB (30 %) — ideální obousměrní tahouni.',
  'Křídla (LW/RW) mají vyšší váhu na RYC (35 %), ZÁP (38 %), KLI (43 %), NAP (40 %) a téměř nulovou na VHA (5 %).',
  'Obránci (LD/RD) mají nejvyšší váhu na NÁP (65 %), ROZ (55 %), POZ (35 %), BLK (30 %) a SÍL (35 %).',
  'Brankářům (G) se všech 6 pilířů počítá rovnoměrně ze 3 sub-atributů (34 % / 33 % / 33 %).',
];
