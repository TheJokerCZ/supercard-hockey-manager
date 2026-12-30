export type BroadcastImportance = 'GOAL' | 'IMPORTANT' | 'PENALTY' | 'DETAIL';

export type StrengthBadge =
  | '5/5'
  | '5/4'
  | '5/3'
  | '4/5'
  | '3/5'
  | '4/4'
  | '3/3'
  | '6/5'
  | '6/4'
  | '5/6'
  | 'PB'
  | 'TS'
  | 'SN';

const REF_PAIRS = [
  'Kovář, Veselý – Dvořák, Svoboda',
  'Novotný, Marek – Beneš, Kratochvíl',
  'Procházka, Kučera – Vlček, Urban',
  'St-Laurent, Maaskant – Fournier, McNamara',
  'Rehman, Schrader – Cherrey, Deschamps',
  'South, Charron – Hughes, Blujus',
];

const ARENAS = [
  'Prime Ice Arena',
  'Polar Dome',
  'Severní Aréna',
  'Ocelářský Palác',
  'Crystal Garden',
  'Harbor Center',
];

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)] ?? arr[0];
}

export function formatCumulativeClock(period: 1 | 2 | 3 | 4, secInPeriod: number): string {
  const offset = (period - 1) * 1200;
  const maxSec = period === 4 ? 3900 : 3600;
  const total = Math.min(maxSec, Math.max(1, Math.round(offset + secInPeriod)));
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function getStrengthBadge(
  attSkaters: number,
  defSkaters: number,
  defGoaliePulled: boolean
): StrengthBadge {
  if (defGoaliePulled) return 'PB';
  const key = `${attSkaters}/${defSkaters}`;
  const valid: Record<string, StrengthBadge> = {
    '5/5': '5/5',
    '5/4': '5/4',
    '5/3': '5/3',
    '4/5': '4/5',
    '3/5': '3/5',
    '4/4': '4/4',
    '3/3': '3/3',
    '6/5': '6/5',
    '6/4': '6/4',
    '5/6': '5/6',
  };
  return valid[key] ?? '5/5';
}

export function rollMatchEnvironment() {
  const refs = pick(REF_PAIRS);
  const arena = pick(ARENAS);
  const attendance = 15200 + Math.floor(Math.random() * 4200);
  const refereeStrictness = 0.85 + Math.random() * 0.4; // 0.85..1.25
  const strictnessLabel =
    refereeStrictness > 1.12
      ? 'přísný metr'
      : refereeStrictness < 0.94
      ? 'volnější metr'
      : 'vyvážený metr';
  return { refs, arena, attendance, refereeStrictness, strictnessLabel };
}

export function formatPreMatchIntro(
  homeName: string,
  homeGoalies: string,
  awayName: string,
  awayGoalies: string,
  arena: string,
  attendance: number,
  refs: string,
  strictnessLabel: string
): { headline: string; detail: string } {
  return {
    headline: `Vítejte u přenosu: ${homeName} – ${awayName}`,
    detail: `V brankovišti: ${homeGoalies} vs. ${awayGoalies}. Aréna: ${arena} (${attendance.toLocaleString('cs-CZ')} diváků). Rozhodčí: ${refs} (${strictnessLabel}).`,
  };
}

export type StoppageKind =
  | 'ICING'
  | 'WAIVED_ICING'
  | 'OFFSIDE'
  | 'NETTING'
  | 'BLOCKED_NETTING'
  | 'GOALIE_FREEZE'
  | 'INJURY_STOP'
  | 'HAND_PASS'
  | 'HIGH_STICK'
  | 'COMMERCIAL'
  | 'DISLODGED_NET'
  | 'BROKEN_STICK'
  | 'PK_CLEAR';

export function formatStoppageText(
  kind: StoppageKind,
  teamName: string,
  playerLast?: string
): { headline: string; detail: string } {
  switch (kind) {
    case 'ICING':
      return {
        headline: `Zakázané uvolnění (${teamName})`,
        detail: 'Bránící pětka nesmí vystřídat — unavení hráči zůstávají na buly před svým gólmanem.',
      };
    case 'WAIVED_ICING':
      return {
        headline: `Čárový rozpažil zakázané uvolnění`,
        detail: `${teamName} dokázal puk vyhodit bez přerušení, hra plynule pokračuje.`,
      };
    case 'OFFSIDE':
      return {
        headline: `Postavení mimo hru (${teamName})`,
        detail: pick([
          'Útočný přechod přes modrou čáru zastavila píšťalka čárových rozhodčích.',
          'Příliš rychlý vstup do útočného pásma, vhazovat se bude ve středním pásmu.',
        ]),
      };
    case 'NETTING':
      return {
        headline: 'Kotouč v ochranné síti',
        detail: 'Po teči zamířil puk mimo hrací plochu — krátké přerušení a vhazování.',
      };
    case 'BLOCKED_NETTING':
      return {
        headline: pick([
          'Zblokovaná střela letí do hlediště',
          'Tečovaný puk v ochranné síti',
        ]),
        detail:
          'Po obětavém bloku byl kotouč přizvednut mimo ledovou plochu — vhazuje se v pásmu.',
      };
    case 'GOALIE_FREEZE':
      return {
        headline: `${playerLast ?? 'Brankář'} přikryl kotouč před dotírajícími hráči`,
        detail:
          'V hustém provozu kolem brankoviště raději podržel puk do přerušení hry.',
      };
    case 'INJURY_STOP':
      return {
        headline: `Přerušení hry kvůli zranění (${playerLast ?? teamName})`,
        detail:
          'Rozhodčí okamžitě píská, otřesený hráč potřebuje ošetření na ledě.',
      };
    case 'HAND_PASS':
      return {
        headline: `Přihrávka rukou (${teamName})`,
        detail: 'Rozhodčí přerušili dlouhou pasáž bez přerušení, buly proběhne ve středním pásmu.',
      };
    case 'HIGH_STICK':
      return {
        headline: `Hra vysokou holí (${teamName})`,
        detail: 'Útočící formace musí vyklidit pásmo po dotyku puku nad úrovní ramen.',
      };
    case 'COMMERCIAL':
      return {
        headline: 'Komerční přestávka',
        detail: 'Oba týmy dostávají krátký čas na vydýchání a doplnění energie prvních formací.',
      };
    case 'DISLODGED_NET':
      return {
        headline: `Posunutá branka (${teamName})`,
        detail: 'Po důrazu v brankovišti je konstrukce vychýlená ze své pozice, hra je přerušena.',
      };
    case 'BROKEN_STICK':
      return {
        headline: `Zlomená hokejka (${playerLast ?? teamName})`,
        detail: `${playerLast ?? 'Hráč'} zlomil hůl při souboji a tým musel chvíli bránit s nevýhodou!`,
      };
    case 'PK_CLEAR':
      return {
        headline: `Vyhození přes všechny čáry (${teamName})`,
        detail: 'Oslabení zvládá tlak a posílá kotouč bezpečně až za branku soupeře.',
      };
  }
}

export function formatPenaltyText(
  kind: 'MINOR' | 'DOUBLE_MINOR' | 'FIGHT' | 'BENCH' | 'COINCIDENTAL' | 'GAME_MISCONDUCT',
  teamName: string,
  playerFull: string,
  reason: string,
  oppPlayerFull?: string
): { headline: string; detail: string } {
  switch (kind) {
    case 'MINOR':
      return {
        headline: `Vyloučení 2 min: ${playerFull} (${teamName})`,
        detail: `Trest za ${reason}. Soupeř dostává výhodu přesilové hry.`,
      };
    case 'DOUBLE_MINOR':
      return {
        headline: `Dvojitý menší trest 2+2 min: ${playerFull} (${teamName})`,
        detail: `Tvrdší zákrok (${reason}) znamená čtyřminutové oslabení.`,
      };
    case 'FIGHT':
      return {
        headline: `Bitka na ledě! ${playerFull} vs. ${oppPlayerFull ?? 'soupeř'}`,
        detail: `Oba hráči inkasují vyšší trest 5 min., bitka. Po oba tresty se pokračuje v plném počtu.`,
      };
    case 'BENCH':
      return {
        headline: `Trest pro lavici (${teamName}) – příliš mnoho hráčů`,
        detail: `Zbytečná chyba při střídání: 2 min. odpyká ${playerFull}.`,
      };
    case 'COINCIDENTAL':
      return {
        headline: `Současné vyloučení 2+2: hra 4 na 4`,
        detail: `${playerFull} (${reason}) a ${oppPlayerFull ?? 'protihráč'} usedají na trestnou lavici.`,
      };
    case 'GAME_MISCONDUCT':
      return {
        headline: `Trest 5 min + do konce utkání: ${playerFull} (${teamName})`,
        detail: `Těžký zákrok (${reason}). Hráč odchází do kabin, soupeř má dlouhou 5min. přesilovku!`,
      };
  }
}

export function formatShotSaveText(
  shooterLast: string,
  goalieLast: string,
  isFreeze: boolean
): { headline: string; detail: string } {
  const shotStyles = [
    `skrytou střelu zápěstím`,
    `příklep od pravého kruhu`,
    `golfák od modré čáry`,
    `tečovaný pokus z předbrankového prostoru`,
    `rychlý bekhend zblízka`,
  ];
  const style = pick(shotStyles);
  if (isFreeze) {
    return {
      headline: `${goalieLast} kryje střelu ${shooterLast}`,
      detail: `Ukryl ${style} bezpečně do lapačky a přerušil hru.`,
    };
  }
  return {
    headline: `Zákrok ${goalieLast} proti pokusu ${shooterLast}`,
    detail: `Vyrážečkou nebo betonem odrazil ${style} mimo nebezpečný slot.`,
  };
}

export function formatPostHitText(
  shooterFull: string,
  goalieLast: string,
  isCrossbar: boolean
): { headline: string; detail: string } {
  return {
    headline: isCrossbar
      ? `Horní tyčka! ${shooterFull} rozezvučel břevno!`
      : `Tyčka! ${shooterFull} těsně minul síť!`,
    detail: `${goalieLast} už na kotouč nedosáhl, ale zachránila ho branková konstrukce!`,
  };
}

export function formatGoalText(
  teamName: string,
  scorerFull: string,
  strength: StrengthBadge,
  methodLabel: string,
  a1Last?: string,
  a2Last?: string,
  isEmptyNet = false,
  isOvertime = false
): { headline: string; detail: string } {
  const assistText = a1Last
    ? a2Last && a2Last !== a1Last
      ? `Asistence: ${a1Last}, ${a2Last}.`
      : `Asistence: ${a1Last}.`
    : 'Bez asistence.';

  if (isEmptyNet) {
    return {
      headline: `GÓL DO PRÁZDNÉ BRANKY! ${scorerFull} (${teamName})`,
      detail: `Kotouč doklouzal do opuštěné svatyně. ${assistText}`,
    };
  }
  if (isOvertime) {
    return {
      headline: `ROZHODUJÍCÍ GÓL V PRODLOUŽENÍ! ${scorerFull} (${teamName})`,
      detail: `${methodLabel} v náhlé smrti (${strength}). ${assistText}`,
    };
  }
  return {
    headline: `GÓL (${strength})! ${scorerFull} (${teamName})`,
    detail: `${methodLabel}. ${assistText}`,
  };
}
