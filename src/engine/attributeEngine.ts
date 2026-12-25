import {
  GoaliePillarKey,
  GoaliePillarRatings,
  GoalieSubAttributes,
  GoalieSubStatKey,
  OwnedCardInstance,
  PlayerTemplate,
  SkaterPillarKey,
  SkaterPillarRatings,
  SkaterSubAttributes,
  SkaterSubStatKey,
  SlotCode,
} from '../types/game';

export interface SubStatMetaItem<K extends string = string> {
  key: K;
  code: string;
  label: string;
  hint: string;
}

export interface PillarMetaDefinition<PK extends string, SK extends string> {
  key: PK;
  code: string;
  label: string;
  description: string;
  subStats: SubStatMetaItem<SK>[];
}

export const SKATER_PILLAR_DEFINITIONS: PillarMetaDefinition<
  SkaterPillarKey,
  SkaterSubStatKey
>[] = [
  {
    key: 'bru',
    code: 'BRU',
    label: 'Bruslení',
    description: 'Rychlost v brejku, první kroky k dorážce, obratnost 1 na 1 a stabilita',
    subStats: [
      { key: 'ryc', code: 'RYC', label: 'Max. rychlost', hint: 'Úniky do brejku vs. stíhání brejků zezadu' },
      { key: 'zry', code: 'ZRY', label: 'Zrychlení', hint: 'První kroky, odskočení obránci a start k dorážce' },
      { key: 'agi', code: 'AGI', label: 'Obratnost', hint: 'Změna směru, uvolnění v rohu a bruslení pozadu' },
      { key: 'rov', code: 'ROV', label: 'Rovnováha', hint: 'Ustání souboje na bruslích bez ztráty stability' },
    ],
  },
  {
    key: 'str',
    code: 'STŘ',
    label: 'Střelba a zakončení',
    description: 'Švih ze slotu, golfák od modré a z první, tečování s dorážkou i samostatné úniky',
    subStats: [
      { key: 'zap', code: 'ZÁP', label: 'Střela zápěstím', hint: 'Rychlé a přesné zakončení z mezikruží a jízdy' },
      { key: 'nap', code: 'NÁP', label: 'Golfák a z první', hint: 'Dělovka od modré čáry i one-timer po křížném pasu' },
      { key: 'tec', code: 'TEČ', label: 'Tečování a dorážka', hint: 'Tečování střel ve vzduchu a pohotové dorážky vyražených puků v brankovišti' },
      { key: 'unik', code: 'ÚNI', label: 'Samostatný únik', hint: 'Chladnokrevné zakončení v samostatném úniku 1 na 0, trestném střílení a nájezdech' },
    ],
  },
  {
    key: 'kre',
    code: 'KRE',
    label: 'Kreativita a hokejka',
    description: 'Křížné pasy, první rozehrávka z pásma, kličky 1 na 1 a vhazování',
    subStats: [
      { key: 'pas', code: 'PAS', label: 'Přihrávka', hint: 'Křížné nahrávky přes pásmo a uvolnění střelce' },
      { key: 'roz', code: 'ROZ', label: 'Rozehrávka', hint: 'Přesný první pas z vlastního pásma proti forčekingu' },
      { key: 'kli', code: 'KLI', label: 'Kličky', hint: 'Individuální průnik 1 na 1, kontrola puku a nájezdy' },
      { key: 'vha', code: 'VHA', label: 'Vhazování', hint: 'Úspěšnost na buly ve všech třech pásmech' },
    ],
  },
  {
    key: 'obr',
    code: 'OBR',
    label: 'Obranná hra',
    description: 'Čtení přihrávek, vypichování holí, blokování střel a agresivní forčeking',
    subStats: [
      { key: 'poz', code: 'POZ', label: 'Poziční obrana', hint: 'Zachytávání křížných přihrávek a bránění přečíslení' },
      { key: 'vyp', code: 'VYP', label: 'Vypichování holí', hint: 'Čisté odebrání puku v souboji 1 na 1 bez faulu' },
      { key: 'blk', code: 'BLK', label: 'Blokování střel', hint: 'Zastavení střely tělem dřív, než doletí na bránu' },
      { key: 'for', code: 'NAP', label: 'Napadání', hint: 'Forčeking a presink na rozehrávající obránce soupeře' },
    ],
  },
  {
    key: 'fyz',
    code: 'FYZ',
    label: 'Fyzická hra',
    description: 'Tvrdé hity, přetlačování před brankovištěm, zisk volných puků a kondice',
    subStats: [
      { key: 'hit', code: 'HIT', label: 'Bodyčeky', hint: 'Odstavení soupeře tělem u mantinelu a na modré' },
      { key: 'sil', code: 'SÍL', label: 'Síla před bránou', hint: 'Udržení clony (Ú) vs. vyčištění brankoviště od dorážek (O)' },
      { key: 'odv', code: 'ODV', label: 'Boj o volný puk', hint: 'Zisk 50/50 odražených puků v rohu a po zblokované střele' },
      { key: 'vyd', code: 'VÝD', label: 'Výdrž a kondice', hint: 'Pomalý pokles energie při dlouhém střídání a oslabení' },
    ],
  },
  {
    key: 'iq',
    code: 'IQ',
    label: 'Hokejové IQ a psychika',
    description: 'Výběr místa ve slotu, disciplína bez faulů, klid v závěru a konzistence',
    subStats: [
      { key: 'vyb', code: 'VÝB', label: 'Výběr místa', hint: 'Náběh do volného prostoru na one-timer či dorážku' },
      { key: 'dis', code: 'DIS', label: 'Disciplína', hint: 'Minimální riziko faulu + získávání přesilovek' },
      { key: 'clu', code: 'CLU', label: 'Klid v závěru', hint: 'Bonus v posledních 2 minutách, prodloužení a nájezdech' },
      { key: 'kon', code: 'KON', label: 'Konzistence', hint: 'Stabilní výkon s nízkým výkyvem i pod tlakem' },
    ],
  },
];

export const GOALIE_PILLAR_DEFINITIONS: PillarMetaDefinition<
  GoaliePillarKey,
  GoalieSubStatKey
>[] = [
  {
    key: 'ref',
    code: 'REF',
    label: 'Reflexy',
    description: 'Rychlé zákroky lapačkou, vyrážečkou a betony zblízka i po střele z první',
    subStats: [
      { key: 'lap', code: 'LAP', label: 'Lapačka', hint: 'Chytání střel pod víko s okamžitým přerušením hry' },
      { key: 'vyr', code: 'VYR', label: 'Vyrážečka', hint: 'Vyrážení ostrých střel na stranu mimo nebezpečný slot' },
      { key: 'bet', code: 'BET', label: 'Betony a spodek', hint: 'Zákroky po ledě, mezi betony a proti nízkým tečům' },
    ],
  },
  {
    key: 'poz',
    code: 'POZ',
    label: 'Poziční hra',
    description: 'Vykrývání střeleckých úhlů, přesuny tyč–tyč a práce s hloubkou brankoviště',
    subStats: [
      { key: 'uhl', code: 'ÚHL', label: 'Vykrývání úhlů', hint: 'Jistota proti čistým střelám z kruhů a od modré čáry' },
      { key: 'pres', code: 'PŘES', label: 'Boční přesun', hint: 'Bleskový přesun od tyče k tyči proti křížnému pasu' },
      { key: 'hlo', code: 'HLO', label: 'Hloubka pozice', hint: 'Správný výjezd proti střelci a včasný návrat do branky' },
    ],
  },
  {
    key: 'knt',
    code: 'KNT',
    label: 'Kontrola dorážek',
    description: 'Přikrytí puku, bezpečné směrování do rohu a druhý zákrok proti dorážkám',
    subStats: [
      { key: 'tlu', code: 'TLU', label: 'Tlumení střel', hint: 'Udržení puku u sebe bez vyražení zpět do hry' },
      { key: 'sme', code: 'SMĚ', label: 'Směrování puku', hint: 'Odražení těžké střely bezpečně do rohu místo na slot' },
      { key: 'dru', code: 'DRU', label: 'Druhý zákrok', hint: 'Bleskový zákrok v pádu přímo proti dorážce útočníka' },
    ],
  },
  {
    key: 'pre',
    code: 'PŘE',
    label: 'Přehled v provozu',
    description: 'Hledání puku přes clonu, reakce na teče před brankou a ustání závarů',
    subStats: [
      { key: 'clo', code: 'CLO', label: 'Čtení přes clonu', hint: 'Eliminuje stínění silových útočníků před brankovištěm' },
      { key: 'rte', code: 'RTE', label: 'Reakce na teč', hint: 'Reflexivní změna pohybu při tečované střele ve vzduchu' },
      { key: 'tlk', code: 'TLK', label: 'Odolnost v závaru', hint: 'Udržení pozice při tlaku a skrumáži v brankovišti' },
    ],
  },
  {
    key: 'naj',
    code: 'NÁJ',
    label: '1 na 1 a atletika',
    description: 'Samostatné úniky, nájezdy, aktivní vypíchnutí holí a akrobatické zákroky',
    subStats: [
      { key: 'uni', code: 'ÚNI', label: 'Úniky a nájezdy', hint: 'Trpělivost a čtení blafáku v souboji 1 na 0' },
      { key: 'hpk', code: 'HPK', label: 'Vypíchnutí holí', hint: 'Aktivní poke-check proti kličkujícímu útočníkovi' },
      { key: 'zak', code: 'ZÁK', label: 'Akrobatický zákrok', hint: 'Zázračný skok do odkryté branky v beznadějné pozici' },
    ],
  },
  {
    key: 'mnt',
    code: 'MNT',
    label: 'Hůl a psychika',
    description: 'Rozehrávka za brankou proti forčekingu, klid v koncovce a psychická odolnost',
    subStats: [
      { key: 'hul', code: 'HŮL', label: 'Hra holí', hint: 'Zastavování nahození za bránou a pomoc bekům s rozehrávkou' },
      { key: 'gclu', code: 'CLU', label: 'Klid v závěru', hint: 'Zákroky v prodloužení, nájezdech a těsné koncovce' },
      { key: 'odl', code: 'ODL', label: 'Psych. odolnost', hint: 'Odolnost vůči sérii střel a rychlé oklepání po gólu' },
    ],
  },
];

const clampBase = (v: number) => Math.min(99, Math.max(50, Math.round(v)));
const clampMatch = (v: number) => Math.min(108, Math.max(40, Math.round(v * 10) / 10));

export function hashPlayerSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** Deterministic integer jitter in [-span, +span] from player id + salt */
function jitter(id: string, salt: string, span = 3): number {
  const h = hashPlayerSeed(`${id}:${salt}`);
  return (h % (span * 2 + 1)) - span;
}

export function getPlayerAge(template: PlayerTemplate): number {
  const h = hashPlayerSeed(template.id);
  return template.baseOvr <= 77 ? 17 + (h % 6) : 21 + (h % 11);
}

/**
 * Váhy sub-atributů pro 6 pilířů na přední straně karty podle přirozeného slotu (Sekce 5.1 blueprintu).
 */
type SkaterSlotGroup = 'C' | 'W' | 'D';

const SKATER_PILLAR_WEIGHTS: Record<
  SkaterSlotGroup,
  Record<SkaterPillarKey, [number, number, number, number]>
> = {
  C: {
    bru: [0.25, 0.25, 0.3, 0.2],
    str: [0.35, 0.25, 0.2, 0.2],
    kre: [0.35, 0.1, 0.25, 0.3],
    obr: [0.35, 0.3, 0.15, 0.2],
    fyz: [0.2, 0.3, 0.25, 0.25],
    iq: [0.3, 0.2, 0.25, 0.25],
  },
  W: {
    bru: [0.35, 0.3, 0.2, 0.15],
    str: [0.38, 0.24, 0.16, 0.22],
    kre: [0.4, 0.12, 0.43, 0.05],
    obr: [0.25, 0.25, 0.1, 0.4],
    fyz: [0.25, 0.3, 0.25, 0.2],
    iq: [0.35, 0.2, 0.25, 0.2],
  },
  D: {
    bru: [0.25, 0.2, 0.3, 0.25],
    str: [0.25, 0.65, 0.05, 0.05],
    kre: [0.3, 0.55, 0.15, 0.0],
    obr: [0.35, 0.3, 0.3, 0.05],
    fyz: [0.3, 0.35, 0.15, 0.2],
    iq: [0.15, 0.3, 0.25, 0.3],
  },
};

export function getSkaterSlotGroup(slot: SlotCode): SkaterSlotGroup {
  if (slot === 'C') return 'C';
  if (slot === 'LD' || slot === 'RD') return 'D';
  return 'W';
}

export function computeSkaterPillars(
  sub: SkaterSubAttributes,
  slot: SlotCode
): SkaterPillarRatings {
  const grp = getSkaterSlotGroup(slot);
  const w = SKATER_PILLAR_WEIGHTS[grp];

  const dot4 = (vals: [number, number, number, number], weights: [number, number, number, number]) =>
    clampBase(
      vals[0] * weights[0] +
        vals[1] * weights[1] +
        vals[2] * weights[2] +
        vals[3] * weights[3]
    );

  return {
    bru: dot4([sub.ryc, sub.zry, sub.agi, sub.rov], w.bru),
    str: dot4([sub.zap, sub.nap, sub.tec, sub.unik], w.str),
    kre: dot4([sub.pas, sub.roz, sub.kli, sub.vha], w.kre),
    obr: dot4([sub.poz, sub.vyp, sub.blk, sub.for], w.obr),
    fyz: dot4([sub.hit, sub.sil, sub.odv, sub.vyd], w.fyz),
    iq: dot4([sub.vyb, sub.dis, sub.clu, sub.kon], w.iq),
  };
}

export function computeGoaliePillars(sub: GoalieSubAttributes): GoaliePillarRatings {
  const avg3 = (a: number, b: number, c: number) =>
    clampBase(a * 0.34 + b * 0.33 + c * 0.33);

  return {
    ref: avg3(sub.lap, sub.vyr, sub.bet),
    poz: avg3(sub.uhl, sub.pres, sub.hlo),
    knt: avg3(sub.tlu, sub.sme, sub.dru),
    pre: avg3(sub.clo, sub.rte, sub.tlk),
    naj: avg3(sub.uni, sub.hpk, sub.zak),
    mnt: avg3(sub.hul, sub.gclu, sub.odl),
  };
}

const BASE_SKATER_CACHE = new Map<string, SkaterSubAttributes>();
const BASE_GOALIE_CACHE = new Map<string, GoalieSubAttributes>();

/**
 * Deterministicky vygeneruje (a nacachuje) všech 24 sub-atributů pro hráče v poli
 * ze základního profilu karty, role, slotu, věku a případných ručních přepisů `skaterSubStats`.
 */
export function getBaseSkaterSubAttributes(template: PlayerTemplate): SkaterSubAttributes {
  const cached = BASE_SKATER_CACHE.get(template.id);
  if (cached) return cached;

  const base = template.skaterStats ?? {
    sho: template.baseOvr,
    pas: template.baseOvr,
    def: template.baseOvr,
    phy: template.baseOvr,
    dek: template.baseOvr,
    spd: template.baseOvr,
  };

  const age = getPlayerAge(template);
  const isProspect = age <= 20;
  const isVeteran = age >= 28;
  const role = template.role;
  const slot = template.slot;
  const id = template.id;

  // Age offsets: young players have explosive legs; veterans have poise, discipline & faceoff craft
  const ageSpeed = isProspect ? 2 : isVeteran ? -2 : 0;
  const ageStamina = isProspect ? 2 : isVeteran ? -1 : 1;
  const ageMental = isProspect ? -4 : isVeteran ? 4 : 0;

  let ryc = base.spd + ageSpeed + jitter(id, 'ryc', 2);
  let zry = base.spd + ageSpeed + jitter(id, 'zry', 2);
  let agi = Math.round(base.spd * 0.6 + base.dek * 0.4) + jitter(id, 'agi', 2);
  let rov = Math.round(base.phy * 0.6 + base.spd * 0.4) + jitter(id, 'rov', 2);

  let zap = base.sho + jitter(id, 'zap', 2);
  let nap = base.sho + jitter(id, 'nap', 2);
  let tec = Math.round(base.sho * 0.52 + base.phy * 0.48) + jitter(id, 'tec', 3);
  let unik = Math.round(base.dek * 0.42 + base.sho * 0.36 + base.spd * 0.22) + jitter(id, 'unik', 3);

  let pas = base.pas + jitter(id, 'pas', 2);
  let roz = Math.round(base.pas * 0.65 + base.def * 0.35) + jitter(id, 'roz', 2);
  let kli = base.dek + jitter(id, 'kli', 2);
  let vha = 60;

  let poz = base.def + (isVeteran ? 2 : 0) + jitter(id, 'poz', 2);
  let vyp = base.def + jitter(id, 'vyp', 2);
  let blk = Math.round(base.def * 0.65 + base.phy * 0.35) + jitter(id, 'blk', 3);
  let fore = Math.round(base.def * 0.5 + base.spd * 0.25 + base.phy * 0.25) + jitter(id, 'for', 2);

  let hit = base.phy + jitter(id, 'hit', 3);
  let sil = base.phy + jitter(id, 'sil', 2);
  let odv = Math.round(base.phy * 0.55 + base.def * 0.45) + jitter(id, 'odv', 2);
  const ironLungBonus = hashPlayerSeed(`${id}:iron`) % 100 < 14 ? 4 : 0;
  let vyd =
    Math.round(base.spd * 0.45 + base.phy * 0.35 + template.baseOvr * 0.2) +
    ageStamina +
    jitter(id, 'vyd-trait', 6) +
    ironLungBonus;

  let vyb = Math.round(base.sho * 0.45 + base.pas * 0.35 + base.dek * 0.2) + jitter(id, 'vyb', 2);
  let dis = Math.round(template.baseOvr * 0.6 + base.def * 0.4) + ageMental + jitter(id, 'dis', 4);
  let clu = template.baseOvr + ageMental + jitter(id, 'clu', 3);
  let kon = Math.round(template.baseOvr * 0.65 + base.def * 0.35) + ageMental + jitter(id, 'kon', 3);

  // Archetype differentiation
  switch (role) {
    case 'SNIPER':
      zap += 4;
      nap += 3;
      unik += 5;
      tec -= 1;
      vyb += 4;
      ryc += 2;
      zry += 2;
      poz -= 3;
      blk -= 5;
      roz -= 2;
      vyd -= 2;
      break;
    case 'PLAYMAKER':
      pas += 5;
      kli += 4;
      unik += 4;
      agi += 3;
      zry += 2;
      roz += 2;
      vyb += 2;
      zap -= 1;
      nap -= 3;
      tec -= 4;
      hit -= 5;
      sil -= 3;
      blk -= 3;
      break;
    case 'POWER_FORWARD':
      tec += 7; // Tečování a dorážky před brankou!
      unik -= 2;
      sil += 5;
      hit += 4;
      rov += 4;
      odv += 3;
      fore += 2;
      agi -= 3;
      kli -= 2;
      dis -= 3;
      vyd += 1;
      break;
    case 'TWO_WAY':
      poz += 4;
      vyp += 4;
      fore += 4;
      blk += 2;
      tec += 2;
      unik += 1;
      odv += 2;
      dis += 3;
      kon += 3;
      vyd += 5;
      break;
    case 'OFFENSIVE_D':
      roz += 6; // Elitní první pas z pásma
      nap += 5; // Bomba od modré
      pas += 3;
      agi += 3;
      ryc += 2;
      zap += 1;
      unik += 1;
      tec = 55 + Math.max(0, jitter(id, 'dtec', 6));
      fore -= 6;
      blk -= 3;
      sil -= 3;
      hit -= 3;
      vyd += 3;
      break;
    case 'SHUTDOWN_D':
      poz += 5; // Čtení přihrávek
      blk += 6; // Obětavé blokování střel
      vyp += 4; // Čisté vypichování holí
      sil += 3; // Čištění brankoviště
      roz += 2;
      dis += 3;
      kon += 3;
      zap -= 5;
      nap -= 1;
      kli -= 4;
      unik -= 6;
      vyb -= 6;
      tec = 53 + Math.max(0, jitter(id, 'dtec', 4));
      fore -= 8;
      vyd += 4;
      break;
    case 'ENFORCER_D':
      hit += 7; // Drtivé srážky
      sil += 7; // Vymetení clony a dorážejících útočníků z brankoviště!
      blk += 4;
      vyd -= 4;
      rov += 4;
      odv += 3;
      nap += 2; // Tvrdý golfák
      zap -= 6;
      agi -= 4;
      ryc -= 3;
      kli -= 6;
      unik -= 9;
      roz -= 3;
      dis -= 7; // Vyšší riziko 2min trestu!
      vyb -= 8;
      tec = 52 + Math.max(0, jitter(id, 'dtec', 4));
      fore -= 8;
      break;
    default:
      break;
  }

  // Faceoffs (VHA) strictly differentiated by natural slot + specialist trait
  if (slot === 'C') {
    const specialistRoll = hashPlayerSeed(`${id}:fo-spec`) % 100;
    const specialistBonus =
      role === 'TWO_WAY'
        ? 6
        : specialistRoll < 22
        ? 7 // Depth faceoff specialist (e.g., 3rd/4th line buly master!)
        : role === 'PLAYMAKER'
        ? 2
        : role === 'POWER_FORWARD'
        ? 1
        : -1;
    vha =
      Math.round(template.baseOvr * 0.58 + base.def * 0.24 + base.phy * 0.18) +
      specialistBonus +
      (isVeteran ? 3 : isProspect ? -2 : 0) +
      jitter(id, 'vha', 3);
  } else if (slot === 'LW' || slot === 'RW') {
    vha =
      Math.round(template.baseOvr * 0.75) -
      5 +
      (role === 'TWO_WAY' ? 6 : 0) +
      jitter(id, 'vha', 4);
  } else {
    // Defenseman rarely takes faceoffs
    vha = 48 + Math.max(0, jitter(id, 'vha', 6));
  }

  const computed: SkaterSubAttributes = {
    ryc: clampBase(ryc),
    zry: clampBase(zry),
    agi: clampBase(agi),
    rov: clampBase(rov),
    zap: clampBase(zap),
    nap: clampBase(nap),
    tec: clampBase(tec),
    unik: clampBase(unik),
    pas: clampBase(pas),
    roz: clampBase(roz),
    kli: clampBase(kli),
    vha: clampBase(vha),
    poz: clampBase(poz),
    vyp: clampBase(vyp),
    blk: clampBase(blk),
    for: clampBase(fore),
    hit: clampBase(hit),
    sil: clampBase(sil),
    odv: clampBase(odv),
    vyd: clampBase(vyd),
    vyb: clampBase(vyb),
    dis: clampBase(dis),
    clu: clampBase(clu),
    kon: clampBase(kon),
    ...(template.skaterSubStats ?? {}),
  };

  BASE_SKATER_CACHE.set(template.id, computed);
  return computed;
}

/**
 * Deterministicky vygeneruje (a nacachuje) všech 18 sub-atributů brankáře (G).
 */
export function getBaseGoalieSubAttributes(template: PlayerTemplate): GoalieSubAttributes {
  const cached = BASE_GOALIE_CACHE.get(template.id);
  if (cached) return cached;

  const base = template.goalieStats ?? {
    ref: template.baseOvr,
    glo: template.baseOvr,
    pos: template.baseOvr,
    bre: template.baseOvr,
    but: template.baseOvr,
    vis: template.baseOvr,
  };

  const age = getPlayerAge(template);
  const isProspect = age <= 20;
  const isVeteran = age >= 28;
  const ageMental = isProspect ? -3 : isVeteran ? 4 : 0;
  const id = template.id;

  let lap = base.glo + jitter(id, 'lap', 2);
  let vyr = Math.round(base.ref * 0.6 + base.glo * 0.4) + jitter(id, 'vyr', 2);
  let bet = base.but + jitter(id, 'bet', 2);

  let uhl = base.pos + jitter(id, 'uhl', 2);
  let pres = Math.round(base.ref * 0.55 + base.pos * 0.45) + jitter(id, 'pres', 2);
  let hlo = base.pos + jitter(id, 'hlo', 2);

  let tlu = Math.round(base.pos * 0.55 + base.glo * 0.45) + jitter(id, 'tlu', 3);
  let sme = Math.round(base.pos * 0.5 + base.but * 0.5) + jitter(id, 'sme', 3);
  let dru = Math.round(base.ref * 0.6 + base.but * 0.4) + jitter(id, 'dru', 2);

  let clo = base.vis + jitter(id, 'clo', 2);
  let rte = Math.round(base.vis * 0.55 + base.ref * 0.45) + jitter(id, 'rte', 2);
  let tlk = Math.round(base.pos * 0.5 + base.but * 0.5) + jitter(id, 'tlk', 3);

  let uni = base.bre + jitter(id, 'uni', 2);
  let hpk = Math.round(base.bre * 0.6 + base.vis * 0.4) + jitter(id, 'hpk', 3);
  let zak = base.ref + (isProspect ? 2 : 0) + jitter(id, 'zak', 3);

  let hul = Math.round(base.vis * 0.65 + template.baseOvr * 0.35) - 2 + jitter(id, 'hul', 4);
  let gclu = template.baseOvr + ageMental + jitter(id, 'gclu', 3);
  let odl = Math.round(template.baseOvr * 0.6 + base.pos * 0.4) + ageMental + jitter(id, 'odl', 3);

  switch (template.role) {
    case 'REFLEX_G':
      lap += 4;
      vyr += 3;
      bet += 3;
      dru += 4; // Skvělý druhý zákrok proti dorážce!
      zak += 5; // Semafor a akrobacie
      uni += 3;
      hpk += 2;
      rte += 2;
      tlu -= 3; // Častěji vyráží puk před sebe
      uhl -= 2;
      hlo -= 2;
      break;
    case 'POSITIONAL_G':
      uhl += 5;
      hlo += 4;
      tlu += 5; // Puky lepí a nepouští dorážky!
      sme += 4;
      clo += 4;
      odl += 3;
      zak -= 4;
      hpk -= 3;
      dru -= 2;
      break;
    case 'HYBRID_G':
      pres += 3;
      rte += 3;
      clo += 2;
      tlk += 2;
      hul += 3;
      gclu += 2;
      tlu += 2;
      dru += 2;
      break;
    default:
      break;
  }

  const computed: GoalieSubAttributes = {
    lap: clampBase(lap),
    vyr: clampBase(vyr),
    bet: clampBase(bet),
    uhl: clampBase(uhl),
    pres: clampBase(pres),
    hlo: clampBase(hlo),
    tlu: clampBase(tlu),
    sme: clampBase(sme),
    dru: clampBase(dru),
    clo: clampBase(clo),
    rte: clampBase(rte),
    tlk: clampBase(tlk),
    uni: clampBase(uni),
    hpk: clampBase(hpk),
    zak: clampBase(zak),
    hul: clampBase(hul),
    gclu: clampBase(gclu),
    odl: clampBase(odl),
    ...(template.goalieSubStats ?? {}),
  };

  BASE_GOALIE_CACHE.set(template.id, computed);
  return computed;
}

/**
 * Vrátí konkrétní sub-atributy, které posiluje speciální schopnost karty.
 */
export function getAbilityTargetSubStats(template: PlayerTemplate): string[] {
  const ab = template.ability;
  if (!ab) return [];
  if (ab.subStatKeys && ab.subStatKeys.length > 0) return ab.subStatKeys;

  switch (ab.statKey) {
    case 'sho':
      return template.role === 'POWER_FORWARD' ? ['tec', 'zap', 'sil'] : ['nap', 'zap', 'unik'];
    case 'pas':
      return template.position === 'D' ? ['roz', 'pas'] : ['pas', 'vyb', 'kli'];
    case 'dek':
      return ['kli', 'unik', 'agi'];
    case 'spd':
      return ['ryc', 'zry', 'agi'];
    case 'def':
      return template.slot === 'C'
        ? ['poz', 'vyp', 'vha']
        : template.position === 'D'
        ? ['poz', 'blk', 'vyp']
        : ['poz', 'for', 'vyp'];
    case 'phy':
      return template.role === 'POWER_FORWARD'
        ? ['sil', 'tec', 'hit']
        : ['hit', 'sil', 'odv'];
    case 'ref':
      return ['lap', 'vyr', 'dru', 'zak'];
    case 'glo':
      return ['lap', 'tlu'];
    case 'pos':
      return ['uhl', 'pres', 'hlo'];
    case 'bre':
      return ['uni', 'hpk'];
    case 'but':
      return ['bet', 'dru', 'rte'];
    case 'vis':
      return ['clo', 'rte', 'hul'];
    default:
      return [];
  }
}

/**
 * Penalizace za postavení mimo přirozený slot (Sekce 5.2 blueprintu).
 */
export function getOutOfPositionPenalty(naturalSlot: SlotCode, assignedSlot?: SlotCode): number {
  if (!assignedSlot || naturalSlot === assignedSlot) return 0;
  if (naturalSlot === 'G' || assignedSlot === 'G') return -20;

  const natIsD = naturalSlot === 'LD' || naturalSlot === 'RD';
  const assIsD = assignedSlot === 'LD' || assignedSlot === 'RD';
  if (natIsD !== assIsD) return -10; // Útočník v obraně nebo obránce v útoku

  if (assignedSlot === 'C' && naturalSlot !== 'C') return -4; // Křídlo na centru
  if (naturalSlot === 'C' && (assignedSlot === 'LW' || assignedSlot === 'RW')) return -1; // Centr na křídle je běžný
  return -2; // Opačné křídlo / opačná strana obrany (LW<->RW, LD<->RD)
}

export interface MatchStatModifiers {
  chemistryBonus?: number;
  assignedSlot?: SlotCode;
  energy?: number; // 0..100 (default 100)
  isClutchMoment?: boolean;
  includeAbility?: boolean;
}

export type FatigueCategory = 'EXPLOSIVE' | 'TECHNICAL' | 'MENTAL';

export function getFatigueMultiplier(energy = 100): number {
  const clamped = Math.max(0, Math.min(100, energy));
  if (clamped >= 86) return 1.0;
  if (clamped >= 55) return 0.9 + 0.1 * ((clamped - 55) / 31);
  if (clamped >= 25) return 0.78 + 0.12 * ((clamped - 25) / 30);
  return 0.68 + 0.1 * (clamped / 25);
}

export function getCategoryFatigueMultiplier(
  energy = 100,
  category: FatigueCategory
): number {
  const baseMult = getFatigueMultiplier(energy);
  const drop = 1 - baseMult;
  if (drop <= 0) return 1.0;
  if (category === 'EXPLOSIVE') return Math.max(0.64, 1 - drop * 1.18);
  if (category === 'MENTAL') return Math.max(0.84, 1 - drop * 0.45);
  return baseMult;
}

const SKATER_FATIGUE_CATEGORY: Record<SkaterSubStatKey, FatigueCategory | 'CAPACITY'> = {
  ryc: 'EXPLOSIVE',
  zry: 'EXPLOSIVE',
  agi: 'EXPLOSIVE',
  rov: 'EXPLOSIVE',
  zap: 'TECHNICAL',
  nap: 'TECHNICAL',
  tec: 'TECHNICAL',
  unik: 'EXPLOSIVE',
  pas: 'TECHNICAL',
  roz: 'TECHNICAL',
  kli: 'TECHNICAL',
  vha: 'TECHNICAL',
  poz: 'TECHNICAL',
  vyp: 'TECHNICAL',
  blk: 'TECHNICAL',
  for: 'EXPLOSIVE',
  hit: 'EXPLOSIVE',
  sil: 'EXPLOSIVE',
  odv: 'EXPLOSIVE',
  vyd: 'CAPACITY',
  vyb: 'MENTAL',
  dis: 'TECHNICAL',
  clu: 'MENTAL',
  kon: 'MENTAL',
};

const GOALIE_FATIGUE_CATEGORY: Record<GoalieSubStatKey, FatigueCategory | 'CAPACITY'> = {
  lap: 'TECHNICAL',
  vyr: 'TECHNICAL',
  bet: 'TECHNICAL',
  uhl: 'TECHNICAL',
  pres: 'EXPLOSIVE',
  hlo: 'TECHNICAL',
  tlu: 'TECHNICAL',
  sme: 'TECHNICAL',
  dru: 'EXPLOSIVE',
  clo: 'MENTAL',
  rte: 'TECHNICAL',
  tlk: 'TECHNICAL',
  uni: 'TECHNICAL',
  hpk: 'TECHNICAL',
  zak: 'EXPLOSIVE',
  hul: 'TECHNICAL',
  gclu: 'MENTAL',
  odl: 'CAPACITY',
};

export function getClutchMultiplier(cluStat: number, isClutchMoment = false): number {
  if (!isClutchMoment) return 1.0;
  return 1 + 0.08 * ((cluStat - 75) / 24);
}

export function getEffectiveSkaterSubAttributes(
  template: PlayerTemplate,
  instance?: Pick<OwnedCardInstance, 'level' | 'isPro'>,
  mods?: MatchStatModifiers
): SkaterSubAttributes {
  const base = getBaseSkaterSubAttributes(template);
  const level = instance?.level ?? 1;
  const isPro = instance?.isPro ?? false;
  const levelBonus = Math.floor((level - 1) * 0.4);
  const proBonus = isPro ? 3 : 0;
  const chemBonus = mods?.chemistryBonus ?? 0;
  const slotPenalty = getOutOfPositionPenalty(template.slot, mods?.assignedSlot);
  const flatBonus = levelBonus + proBonus + chemBonus + slotPenalty;

  const boostedKeys =
    mods?.includeAbility !== false && template.ability
      ? new Set(getAbilityTargetSubStats(template))
      : null;
  const abBoost = template.ability?.boost ?? 0;

  const rawClu = Math.min(99, base.clu + levelBonus + proBonus);
  const mClutch = getClutchMultiplier(rawClu, mods?.isClutchMoment);
  const applyEnergy = mods?.energy !== undefined;

  const calc = (key: SkaterSubStatKey): number => {
    const ab = boostedKeys?.has(key) ? abBoost : 0;
    const cat = SKATER_FATIGUE_CATEGORY[key];
    const mFatigue =
      applyEnergy && cat !== 'CAPACITY'
        ? getCategoryFatigueMultiplier(mods!.energy, cat)
        : 1.0;
    const val = (base[key] + flatBonus + ab) * mFatigue * mClutch;
    return mods ? clampMatch(val) : clampBase(val);
  };

  return {
    ryc: calc('ryc'),
    zry: calc('zry'),
    agi: calc('agi'),
    rov: calc('rov'),
    zap: calc('zap'),
    nap: calc('nap'),
    tec: calc('tec'),
    unik: calc('unik'),
    pas: calc('pas'),
    roz: calc('roz'),
    kli: calc('kli'),
    vha: calc('vha'),
    poz: calc('poz'),
    vyp: calc('vyp'),
    blk: calc('blk'),
    for: calc('for'),
    hit: calc('hit'),
    sil: calc('sil'),
    odv: calc('odv'),
    vyd: calc('vyd'),
    vyb: calc('vyb'),
    dis: calc('dis'),
    clu: calc('clu'),
    kon: calc('kon'),
  };
}

export function getEffectiveGoalieSubAttributes(
  template: PlayerTemplate,
  instance?: Pick<OwnedCardInstance, 'level' | 'isPro'>,
  mods?: MatchStatModifiers
): GoalieSubAttributes {
  const base = getBaseGoalieSubAttributes(template);
  const level = instance?.level ?? 1;
  const isPro = instance?.isPro ?? false;
  const levelBonus = Math.floor((level - 1) * 0.4);
  const proBonus = isPro ? 3 : 0;
  const chemBonus = mods?.chemistryBonus ?? 0;
  const flatBonus = levelBonus + proBonus + chemBonus;

  const boostedKeys =
    mods?.includeAbility !== false && template.ability
      ? new Set(getAbilityTargetSubStats(template))
      : null;
  const abBoost = template.ability?.boost ?? 0;

  const rawClu = Math.min(99, base.gclu + levelBonus + proBonus);
  const mClutch = getClutchMultiplier(rawClu, mods?.isClutchMoment);
  const applyEnergy = mods?.energy !== undefined;

  const calc = (key: GoalieSubStatKey): number => {
    const ab = boostedKeys?.has(key) ? abBoost : 0;
    const cat = GOALIE_FATIGUE_CATEGORY[key];
    const mFatigue =
      applyEnergy && cat !== 'CAPACITY'
        ? getCategoryFatigueMultiplier(mods!.energy, cat)
        : 1.0;
    const val = (base[key] + flatBonus + ab) * mFatigue * mClutch;
    return mods ? clampMatch(val) : clampBase(val);
  };

  return {
    lap: calc('lap'),
    vyr: calc('vyr'),
    bet: calc('bet'),
    uhl: calc('uhl'),
    pres: calc('pres'),
    hlo: calc('hlo'),
    tlu: calc('tlu'),
    sme: calc('sme'),
    dru: calc('dru'),
    clo: calc('clo'),
    rte: calc('rte'),
    tlk: calc('tlk'),
    uni: calc('uni'),
    hpk: calc('hpk'),
    zak: calc('zak'),
    hul: calc('hul'),
    gclu: calc('gclu'),
    odl: calc('odl'),
  };
}

export function getPlayerStaminaRating(
  template: PlayerTemplate,
  instance?: Pick<OwnedCardInstance, 'level' | 'isPro'>
): number {
  if (template.position === 'G') {
    return getEffectiveGoalieSubAttributes(template, instance).odl;
  }
  return getEffectiveSkaterSubAttributes(template, instance).vyd;
}
