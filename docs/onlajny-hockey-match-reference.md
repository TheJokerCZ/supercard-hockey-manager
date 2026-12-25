# Reference reálných hokejových zápasů z `onlajny.com` (režim „Všechno“)

Tento dokument ukládá strukturované poznatky získané podrobným přečtením **5 zadaných zápasů NHL** a **3 doplňkových hokejových zápasů** (2× NHL, 1× česká Tipsport Extraliga) na `www.onlajny.com`. U každého utkání byl přepnut filtr na **`Všechno`** (`/type/all`), aby se načetl kompletní průběh od předzápasových sestav (`m-status-0`) přes všechny třetiny (`00:01`–`60:00`), případné prodloužení (`60:01`–`65:00`) a samostatné nájezdy až po pozápasové statistiky a tři hvězdy utkání (`m-status-k`).

> **Poznámka k úplnosti pravidel:** V 8 analyzovaných zápasech nenastalo **10min. osobní vyloučení / trest do konce utkání** ani **trestné střílení (`penalty shot`)**. V návrzích herního enginu jsou tyto dvě situace doplněny podle standardních pravidel NHL/IIHF a jasně označeny.

---

## 1. Přehled 8 zanalyzovaných zápasů

### 1.1 Zadané zápasy NHL (5 utkání)

| ID | Datum | Zápas a skóre | Třetiny | Střely | PP | TM | Diváci | Klíčové herní události |
|---|---|---|---|---|---|---|---|---|
| `544690` | 2026-12-23 | **Tampa Bay Lightning – St. Louis Blues 1:2 po s.n.** | `0:1, 0:0, 1:0 – 0:0`, `0:1 s.n.` | `30:32` | `0/2 – 0/1` | `11:13` | 19 092 | 161 herních záznamů. Bitka `5+5 min` (`02:20` Sabourin vs. Johnston); **neuznaný gól (`unrecognizedGoal`) po kopnutí a úspěšné trenérské výzvě STL** (`02:37`); trest pro lavici za příliš mnoho hráčů (`04:17`); tyčka v oslabení (`08:25`); současné vyloučení `2+2 min` za držení a nafilmovaný pád -> hra `4/4` (`17:10`); šarvátka se sirénou (`40:00`); zlomení hole z frustrace (`53:58`); opakované odvolání brankáře Vasilevského (`57:34`, návrat na buly, znovu `58:12`); **vyrovnávací gól `6/5`** (`59:09` Guentzel); prodloužení `3/3` s úniky; 3 série nájezdů (McMichael rozhodl `0:1`). |
| `544691` | 2026-12-23 | **New York Islanders – Boston Bruins 5:2** | `2:0, 2:1, 1:1` | `25:19` | `2/2 – 1/2` | `11:11` | 17 345 | 109 záznamů. Tyčka Zachy a bleskové 2 góly (`00:54`, `02:32`); bitka `5+5 min` (`16:33` MacLean vs. Clifton); skrumáž + trest pro lavici BOS (`18:45`); **gól při hře `4/4`** (`20:07` Peterka); přihrávka rukou (`25:08`); **otočený verdikt po trenérské výzvě NYI** — původně neuznaný gól po videopřezkumu uznán na `3:1` (`33:14`); krátké ošetření po krosčeku (`34:00`); mezitřetinové `expertComment` statistiky (`Střely na branku, Střely mimo, Zablokované střely, Vhazování, Hity, Trestné minuty`). |
| `544678` | 2026-12-20 | **Detroit Red Wings – Tampa Bay Lightning 4:1** | `0:0, 2:1, 2:0` | `28:23` | `2/3 – 0/2` | `8:10` | neuvedeno | 119 záznamů. Český brankář Michal Postava jako jednička (`95.7 %`, 22 zákroků); tyč (`11:46`); úvodní gól z úniku (`29:41` Kučerov); **dvojitý menší trest `2 min. + 2 min.` hrubost** (D'Astous) vs. `2 min.` (Kolesar) -> využitá přesilovka `31:40`; ponechaná výhoda (`40:30`); neuznaný gól do prázdné branky kvůli ofsajdu (`56:48`); oddechový čas TBL (`57:55`); platný **gól do prázdné branky (ENG)** (`58:13` DeBrincat). |
| `544693` | 2026-12-23 | **Pittsburgh Penguins – Buffalo Sabres 3:4** | `1:1, 2:2, 0:1` | `34:21` | `0/4 – 0/2` | `4:8` | 18 103 | 123 záznamů. Posunutá branka (`03:22`); 2 tyčky (`21:00`, `27:27`); zdržování hry — vyhození puku mimo hrací plochu (`25:53`); **zlomená hokejka Crosbyho při střele** (`40:20`); brzké odvolání gólmana už v `56:45`; timeouty obou týmů (`57:43`, `59:24`); **odvolání brankáře ve vlastním oslabení (hra `5/5` bez brankáře)** v `59:35`. |
| `544694` | 2026-12-23 | **Columbus Blue Jackets – Montreal Canadiens 4:3 po pr.** | `0:1, 3:1, 0:1 – 1:0` | `28:20` | `1/1 – 0/2` | `4:2` | 16 648 | 102 záznamů. Tyčka Slafkovského dorážkou ze vzduchu (`03:47`); pasáž **10 min 8 s bez přerušení** + rozpažené zakázané uvolnění (`52:16`); **vyvrácená branka a neuznaný gól po videopřezkumu během komerční přestávky** (`52:28`); přenos trestu z `58:01` do prodloužení -> **start OT ve formátu `4 na 4` a přechod na `3 na 3` až při prvním přerušení** (`61:17`); vítězný gól `3/3` (`62:12` Coyle). |

Odkazy na zdroje (`/type/all`):
- https://www.onlajny.com/match/index/date/2026-12-23/id/544690/type/all
- https://www.onlajny.com/match/index/date/2026-12-23/id/544691/type/all
- https://www.onlajny.com/match/index/date/2026-12-20/id/544678/type/all
- https://www.onlajny.com/match/index/date/2026-12-23/id/544693/type/all
- https://www.onlajny.com/match/index/date/2026-12-23/id/544694/type/all

### 1.2 Doplňkové hokejové zápasy (3 utkání)

| ID | Liga / Datum | Zápas a skóre | Třetiny | Klíčové herní události |
|---|---|---|---|---|
| `544698` | NHL, 2026-12-23 | **Minnesota Wild – Los Angeles Kings 3:9** | `3:4, 0:4, 0:1` | 115 záznamů, střely `30:25`, PP `0/2 – 3/3`, TM `6:4`, 19 055 diváků. Debakl s **dvojím střídáním brankářů**: `13:00` Wallstedt -> Gustavsson po 3. gólu (`change m-status-1`), `40:00` návrat Wallstedta do 3. třetiny (`change m-status-3`); hattrick Kempeho (`3+2`). |
| `544696` | NHL, 2026-12-23 | **Nashville Predators – Winnipeg Jets 2:3 po s.n.** | `0:1, 1:1, 1:0 – 0:0`, `0:1 s.n.` | 127 záznamů, střely `31:39`, PP `0/2 – 1/1`, TM `2:4`. Tyčka (`01:56`), přesilovkový gól `5/4` (`03:55`), **zlomená hůl v prodloužení 3 na 3** (`61:24` — domácí bránili chvíli prakticky ve dvou), 3 série nájezdů (Scheifele rozhodl ve svém 1000. zápase NHL). |
| `533107` | TELH, 2026-12-20 | **HC Sparta Praha – Rytíři Kladno 4:3 po s.n.** | `1:0, 0:2, 2:1 – 0:0`, `1:0 s.n.` | 146 záznamů, 15 123 diváků. Záložka **`Zápasové statistiky`** (Souhrn po třetinách, Rozestavení, Boxscore hráčů s `Icetime, Stříd., Ø čas, G, A, B, +/-, TM, S, Hit, Buly`). **Zranění brankáře Pavláta s vynuceným střídáním + hromadná šarvátka s 5 současnými tresty** (`29:52`: 3× SPA vs. 2× KLA); tyčka i horní tyčka (`52:30`, `62:19`); timeout + vyrovnávací přesilovkový gól při hře bez brankáře **`6/4` v čase `59:57` (3 s před sirénou!)**; 5 sérií nájezdů. |

Odkazy na doplňkové zdroje:
- https://www.onlajny.com/match/index/date/2026-12-23/id/544698/type/all
- https://www.onlajny.com/match/index/date/2026-12-23/id/544696/type/all
- https://www.onlajny.com/match/index/date/2026-12-20/id/533107/type/all

---

## 2. Taxonomie DOM tříd, stavů, filtrů a sledovaných statistik na `onlajny.com`

### 2.1 Struktura tabulky `table.prubehZapasu`
Standardní řádek `<tr>` obsahuje 3 buňky:
1. `<td class="first">` — ikona/značka typu události (CSS sprite).
2. `<td class="second" nowrap="nowrap">` — čas `MM:SS` (příp. `1. série 0:0` u nájezdů, nebo prázdné u předzápasových/mezitřetinových textů); u `goal` navíc logo týmu (`img.znak`) a odznak poměru sil (`5/5`, `5/4`, `4/4`, `6/5`, `6/4`, `3/3`).
3. `<td class="third">` — komentář; u `goal` navíc bloky `<div class="players-goal plus">` a `<div class="players-goal minus">` se všemi hráči na ledě pro výpočet `+/-`.

Výjimkou jsou řádky `multimedia`, které používají `<td colspan="3" class="full">` a vkládají video klip (`<video>` MP4 s třídou `gfy`) nebo embedovaný příspěvek (např. `@telhcz`).

### 2.2 Třídy typů událostí
| Třída řádku | Význam / role v přenosu |
|---|---|
| `normal` | Běžný průběh hry, přerušení (icing, ofsajd, ochranná síť), předzápasové a pozápasové texty, přestávkové shrnutí |
| `important` | Zvýrazněné klíčové šance, tyčky/břevna, velké zákroky, úniky, bitky, trenérské výzvy, oddechové časy / odvolání brankáře |
| `goal` | Uznaná branka (logo týmu, poměr sil `5/5`, `5/4`, `4/4`, `6/5`, `6/4`, `3/3`, `Asistence:`, výpis `+/-` hráčů na ledě) |
| `unrecognizedGoal` | Neuznaná branka (`Gól je odvolán!`) |
| `exclusion` | Vyloučení (`Vyloučení v týmu ...` nebo `Současné vyloučení:`) |
| `change` | Střídání (typicky brankářů: `ze hřiště odchází X, přichází Y.`) |
| `time` | Začátek / konec třetiny, prodloužení, nájezdů a utkání |
| `multimedia` (+ `gfy`) | Videoklip gólu, neuznaného gólu nebo bitky těsně nad souvisejícím řádkem |
| `expertComment` | Zvýrazněný statistický/redakční blok (mezitřetinové statistiky, hlášení návštěvy, pozápasové souhrny) |
| `shootoutSuccess` / `shootoutFail` | V kombinaci s `normal` — proměněný / neproměněný samostatný nájezd |

### 2.3 Fáze utkání (`m-status-*`) a filtry přenosu
- **Fáze utkání:** `m-status-0` (před zápasem), `m-status-1`, `m-status-2`, `m-status-3` (1.–3. třetina), `m-status-1p`, `m-status-2p`, `m-status-3p` (přestávky), `m-status-4`, `m-status-4p` (prodloužení a pauza před nájezdy), `m-status-n` (samostatné nájezdy), `m-status-k` / `-kp` / `-kn` (konec po základní době / prodloužení / nájezdech).
- **Filtry streamu:** `Posl. 20` (`/type/last`), `Všechno` (`/type/all`), `Vše od nejstaršího` (`/type/all_desc`), `Branky` (`/type/goal`), `Důležité situace` (`/type/important`), `Vyloučení` (`/type/exclusion`), `Skrýt multimedia`.
- **Formát času:** Kumulativní `MM:SS` (`00:01`–`65:00`, občas bez úvodní nuly podle reportéra, např. `0:27`). U nájezdů bez času: `1. série 0:0`, `3. série 0:1`, `5. série 1:0`.

### 2.4 Sledované týmové a hráčské statistiky
- **Základní NHL souhrn (v přenosu i pravém panelu):**
  - Týmové: `Střely na bránu`, `Přesilová hra` (`X/Y`), `Trestné minuty` (plus v mezitřetinovém `expertComment`: `Střely mimo`, `Zablokované střely`, `Vhazování`, `Hity`).
  - Brankáři: `zákroky`, `OG` (inkasované góly), `SV%`, `TOI`.
  - Hráči: `G+A`, `+/-`, `SOG`, `TM`, `čas na ledě` (v sekci `Česká a slovenská stopa`).
  - Ocenění: **`Tři hvězdy utkání`** (1.–3. hráč s body nebo zákroky).
  - Strukturovaný zápis: `Branky a nahrávky`, `Rozhodčí`, `Vyloučení`, `Využití`, `V oslabení`, `Diváci`, `Průběh zápasu` (vizuální časová osa).
- **Rozšířený extraligový modul (`Zápasové statistiky` v `533107`):**
  - Tabulka po třetinách (`1. tř, 2. tř, 3. tř, Prod., Celkem`): `Branky`, `Střely`, `Střely mimo`, `Zblokované střely`, `Bloky`, `Hity`, `Vhazování` (`W/T`), `Úspěšnost vhazování` (`%`), `Trestné minuty`, `Ø Icetime`, `Ø Čas na střídání`.
  - Hráčský boxscore (s přepínačem po třetinách): `#, U, P, Jméno, Icetime, Stříd., Ø čas, G, A, B, +/-, TM, S, Hit, Buly`.
  - Ocenění v TELH: `Nejlepší hráči utkání` (1 z každého týmu).

---

## 3. Katalog autentických českých komentátorských formulací (doslovné citace)

### a) Předzápasové úvody a sestavy
- `m-status-0` `[normal]`: „Vítáme vás u on-line přenosu. Utkání začíná v 01:00.“ *(544690)*
- `m-status-0` `[normal]`: „Úvodní sestavy: Tampa Bay Lightning: Vasilevskij (Hildeby) – Carlson, D'Astous, Černák, McDonagh (A), Moser, Crozier – Kučerov (A), Point, Guentzel – Goncalves, S. O'Reilly, Cirelli – Hedman (C), Girgensons, Michejev – Sabourin, Mercuri, Viel. Trenér: Jon Cooper ... Rozhodčí: St-Laurent, Maaskant – Fournier, McNamara.“ *(544690)*
- `m-status-0` `[normal]`: „Oba týmy již nastupují na led. Budeme začínat.“ *(544698)*
- `00:01` `[normal]`: „Utkání začalo, v brance Detroitu se nakonec objevil jako startující gólman Michal Postava.“ *(544678)*

### b) Vhazování, přechod do pásma, rotace, forčeking a střídání
- `00:06` `[normal]`: „Domácí se ujali po vyhraném buly kotouče a rozjíždějí první útok.“ *(544690)*
- `40:00` `[change]`: „Úvodní buly vyhráli hráči Wild. Taktéž došlo k dalšímu střídání brankářů.“ *(544698)*
- `41:35` `[normal]`: „Dva sparťanské útoky v rychlém sledu ztroskotaly na neúspěšném přechodu přes modrou čáru. Hrát můžou Rytíři.“ *(533107)*
- `46:38` `[normal]`: „V útočné třetině rotuje čtvrtý útok Red Wings, jejich další snahu ale zastavila hra vysokou holí a vhazovat se bude ve středním pásmu.“ *(544678)*
- `04:44` `[normal]`: „David Pastrňák skvěle forčekoval, následná přihrávka vzduchem se ovšem už tolik nepovedla. Kotouč posléze skončil na jedné ze střídaček.“ *(544691)*
- `17:33` `[normal]`: „Slafkovský vystihl nepřesnou rozehrávku zrovna ve chvíli, kdy zbytek formace střídal, a proti přesile se pak neprosadil.“ *(544694)*
- `48:46` `[normal]`: „Velký tlak domácích. Raymond hledal po naskočení ze střídačky prostor mezi betony hostující brankáře, Sögaard je ale stihl sklapnout.“ *(544678)*

### c) Střely, tyčky, přečíslení a zákroky/hra brankáře
- `05:49` `[normal]`: „Kapanenovu ukrytou střelu zápěstím raději Greaves podržel v lapačce.“ *(544694)*
- `50:52` `[normal]`: „Pionkův příklep od pravého mantinelu zastavil Saros a hra je přerušena.“ *(544696)*
- `30:28` `[normal]`: „Saros musel zasahovat znovu, tentokrát proti golfáku od modré Ferrara.“ *(544696)*
- `38:56` `[important]`: „Chlapík se ze středního pásma přes dva kladenské hráče protáhl až do zakončení, bekhendový pokus z bezprostřední blízkosti ale skončil nad horní tyčkou.“ *(533107)*
- `31:45` `[normal]`: „Nicholas Robertson šikovně tečoval přihrávku spoluhráče těsně před Ellisem, ten však stačil zasáhnout svojí lapačkou a puk do ní schoval.“ *(544693)*
- `31:19` `[important]`: „Mason McTavish vystřelil po ledě. Vasilevskij vyrazil levým betonem k Justinu Barronovi, který netrefil částečně odkrytou klec!“ *(544690)*
- `14:25` `[normal]`: „Hned po vhazování zleva dvakrát pálil Ojamäki, úspěšnější ale byly sparťanské bloky.“ *(533107)*
- `03:47` `[important]`: „...Slafkovský se výborně zorientoval a dorážel rovnou ze vzduchu padající kotouč bekhendem za záda Jeta Greavese, jehož zachránila levá tyčka!“ *(544694)*
- `52:30` `[important]`: „Další kladenské přečíslení! Marcel se na levé straně rozhodl pro individuální zakončení a skoro mu to vyšlo. Za Kovářem zacinkala horní tyčka!“ *(533107)*
- `61:53` `[important]`: „Tu poslední měl domácí Jake Guentzel, který jel sám na Hofera, ovšem brankář Blues zasáhl levou nohou!“ *(544690)*
- `56:09` `[important]`: „Dylan Holloway řešil přečíslení 2 na 1 střelou z pravého kruhu, kterou Vasilevskij vyrazil!“ *(544690)*
- `26:39` `[normal]`: „Winnipeg rozjel akci 3 na 2, Mercer si krásně prohodil puk mezi nohama bránícího hráče a nahodil na Sarosovu branku...“ *(544696)*
- `28:05` `[normal]`: „Joel Hofer vyrazil za branku, aby zastavil nahozený kotouč. Úspěšně a hrát tak mohou hosté.“ *(544690)*
- `59:30` `[important]`: „Hostům ještě zatrnulo po výletu Joela Hofera za branku! Brankář St. louis málem namazal puk soupeři.“ *(544690)*
- `39:57` `[normal]`: „Výborný semafor předvedl po nepřehledné situaci s několika střílenými přihrávkami před bránu a odrazy Jet Greaves proti ráně Lanea Hutsona.“ *(544694)*

### d) Přerušení hry a mimořádné situace na ledě
- **Icing a rozpažený icing:** `15:25` `[normal]`: „Zakázané uvolnění Montrealu.“ *(544694)* · `52:16` `[normal]`: „Montreal vyhazuje, ale čárový rozhdočí nakonec rozpažil, nejedná se o zakázané uvolnění.“ *(544694)*
- **Ofsajd:** `23:22` `[normal]`: „Domácím pískáno postavení mimo hru.“ *(544690)* · `56:58` `[normal]`: „...jejich úsilí ale přerušila píšťalka čárových. Ofsajd.“ *(544696)*
- **Ochranná síť, střídačka a komerční přestávka:** `56:53` `[normal]`: „Kotouč se dotkl ochranné sítě za brankou. Poslední reklamní přestávka.“ *(544690)* · `10:42` `[normal]`: „Kotouč se dotkl střídačky Bruins a tak je tu opět komerční přestávka. Vhazovat se bude ve středním pásmu.“ *(544691)*
- **Přihrávka rukou a vysoká hůl:** `47:25` `[normal]`: „Na konci dlouhé pasáže bez přerušení byla Spartě odpískána přihrávka rukou. Po komerční přestávce proběhne vhazování ve středovém kruhu.“ *(533107)* · `13:18` `[normal]`: „Blue Jackets se dopustili hry vysokou holí a musejí vyklidit útočné pásmo. Následuje reklamní přestávka.“ *(544694)*
- **Posunutá branka:** `03:22` `[normal]`: „Posunutá brána Buffala znamená přerušení hry.“ *(544693)*
- **Zlomená hokejka:** `40:20` `[normal]`: „Sidney Crosby při svém zakončení zlomil hokejku a Ellise tak neohrozil.“ *(544693)* · `61:24` `[normal]`: „O´Reilly zlomil hůl a domácí teď hráli chvíli ve dvou.“ *(544696)*
- **Zranění:** `29:52` `[important]`: „Při sparťanském návratu do útočného došlo ke kolizi hráčů s brankářem Pavlátem, který v bolestech dlouho ležel na ledě. Nakonec odjel za asistenci lékaře na střídačku...“ *(533107)*

### e) Tresty, šarvátky, ponechaná výhoda a speciální týmy
- **Menší trest 2 min.:** `33:25` `[exclusion]`: „Vyloučení v týmu Minnesota Wild: Joel Eriksson Ek – 2 min., nedovolené bránění.“ *(544698)*
- **Zdržování hry (puk mimo hřiště):** `25:53` `[exclusion]`: „Vyloučení v týmu Buffalo Sabres: Jason Polin – 2 min., zdržování hry / vystřelení nebo vyhození puku mimo hrací plochu.“ *(544693)*
- **Dvojitý menší trest 2+2 min.:** `30:50` `[exclusion]`: „Vyloučení v týmu Tampa Bay Lightning: Charle-Edouard D'Astous – 2 min. + 2 min., hrubost.“ *(544678)*
- **Vyšší trest 5 min. (bitka):** `16:33` `[exclusion]`: „Vyloučení v týmu New York Islanders: Kyle MacLean – 5 min., bitka. Vyloučení v týmu Boston Bruins: Connor Clifton – 5 min., bitka.“ *(544691)*
- **Trest pro hráčskou lavici:** `04:17` `[exclusion]`: „Domácí dostávají trest za příliš mnoho hráčů na ledě. Přesilovka pro Bluesmany.“ *(544690)* · `18:45` `[exclusion]`: „Vyloučení v týmu Boston Bruins: HL – příliš mnoho hráčů na ledě, odpyká Mark Kastelic.“ *(544691)*
- **Současná vyloučení (4 na 4 a hromadná šarvátka):** `17:10` `[exclusion]`: „Robert Thomas si přidržel Erika Černáka. Zákrok je potrestán, ovšem domácí obránce je také vyloučen. Podle sudích pád přihrál. Hrát se bude 4 na 4.“ *(544690)* · `29:52` `[exclusion]`: „Současné vyloučení: Vyloučení v týmu HC Sparta Praha: Jiří Pospíšil – 2 min., nedovolené bránění, Jiří Sekáč – 2 min., hrubost, Michael Špaček – 2 min., hrubost. Vyloučení v týmu Rytíři Kladno: Phil Pietroniro – 2 min., hrubost, Kryštof Hrabík – 2 min., hrubost.“ *(533107)*
- **Ponechaná výhoda:** `40:30` `[normal]`: „Tampa má ponechanou výhodu, domácí se provinili proti pravidlům a budou se bránit přesilovce.“ *(544678)*
- **Průběh přesilovky / oslabení a návrat do plného počtu:** `28:49` `[normal]`: „K vidění je jen další výhoz LA, tohle zatím není moc dobrá výhoda ze strany Wild.“ *(544698)* · `16:53` `[normal]`: „Pražané podruhé v rychlém sledu posílají kotouč přes všechny čáry.“ *(533107)* · `55:06` `[normal]`: „Hosté přečkali horké chvíle a hrají v plném počtu.“ *(533107)* · `32:17` `[normal]`: „Domácí v plném počtu.“ *(544694)*

### f) Góly podle poměru sil, video a trenérská výzva (`Coach's Challenge`)
- **`5/5`:** `07:04` `[goal]`: „St. Louis právě vstřelil branku! Čtvrtá hostující formace dokonale rozebrala obranu soupeře! ... Asistence: Alexej Toropčenko a Aleksanteri Kaskimäki.“ *(544690)*
- **`4/4`:** `20:07` `[goal]`: „Boston právě vstřelil branku! Rychlý start druhé části! Bruins využili prostoru při hře ve čtyřech, když se ke střele dostal JJ PETERKA, který poprvé prostřelil Varlamova – 2:1. Bez asistence.“ *(544691)*
- **`5/4` PPG:** `28:39` `[goal]`: „Columbus právě vstřelil branku! Čtyři vteřiny před vypršením prvního trestu zápasu domácí svůj přesilovkový zámek dovedli do zdárného konce, když dělovou ranou od modré čáry propálil hostujícího brankáře IVAN PROVOROV. Asistence: Damon Severson a Conor Garland.“ *(544694)*
- **`6/5` bez brankáře:** `59:09` `[goal]`: „Tampa právě vstřelila branku! Domácí přeci jen vyrovnávají! ... Asistence: Nikita Kučerov a John Carlson.“ *(544690)*
- **`6/4` bez brankáře + přesilovka:** `59:57` `[goal]`: „Sparta právě vstřelila branku! O2 arena explodovala nadšením! Domácímu celku se tři vteřiny před koncem základní hrací doby podařilo využít přesilovku, když po střílené přihrávce Chlapíka usměrnil kotouč za záda Brízgaly DEVIN SHORE. Asistence: Filip Chlapík, Matěj Blümel.“ *(533107)*
- **Prázdná branka (ENG):** `58:13` `[goal]`: „Detroit právě vstřelil branku. Finnie vyvezl kotouč z obranného pásma, do jeho vyhození sáhl ALEX DEBRINCAT a černá guma pomalu doklouzala až do opuštěné svatyně Tampy – 4:1. Asistence: Emmitt Finnie a Andrew Copp.“ *(544678)*
- **`3/3` v prodloužení:** `62:12` `[goal]`: „Columbus právě vstřelil branku! Je rozhodnuto... CHARLIE COYLE se projel přes celé kluziště rozvážným tempem, zasekl si kotouč a přesným zakončením dává pokyn historickému polnímu dělu k palbě na oslavu vítězného gólu. Bez asistence.“ *(544694)*
- **Neuznané góly a video:**
  - `02:37` `[unrecognizedGoal]`: „Gól je odvolán! ... Pomohl si ale příliš výrazným kopnutím. Hostům tedy challenge vyšla.“ *(544690)*
  - `33:14` `[important]` → `[goal]`: „Islanders si nakonec berou coach challenge! Rozhodčí už situaci přezkoumávají na videu.“ → „5/5 Islanders právě vstřelili branku! Branka domácích nakonec po trenérské výzvě platí!“ *(544691)*
  - `52:28` `[normal]`: „Rozhodčí během reklamní přestávky prohlíželi video, ale nakonec gól neuznali, Coyle střílel již do zjevně zcela posunuté brány.“ *(544694)*

### g) Taktické momenty v průběhu a závěru utkání
- **Oddechový čas:** `57:55` `[normal]`: „Oddechový čas pro tým Tampa Bay Lightning.“ *(544678)* · `58:54` `[important]`: „Pražané si před koncovkou utkání berou oddechový čas.“ *(533107)*
- **Odvolání brankáře:** `57:34` `[important]`: „Andrej Vasilevskij míří na střídačku a pouští do hry šestého hráče!“ *(544690)* · `59:35` `[normal]`: „Domácí vyvezli puk do bezpečí a zkouší to bez brankáře ve hře 5/5.“ *(544693)*
- **Střídání brankářů:** `13:00` `[change]`: „Střídání v týmu Minnesota Wild: ze hřiště odchází Jesper Wallstedt, přichází Filip Gustavsson.“ *(544698)* · `29:52` `[change]`: „Střídání v týmu Rytíři Kladno: ze hřiště odchází Dominik Pavlát, přichází Adam Brízgala.“ *(533107)*

### h) Přestávky, prodloužení (`4/4 -> 3/3`), nájezdy a konec utkání
- **Přestávkové shrnutí:** `20:00` `[time]`: „První třetina skončila.“ → `[expertComment]`: „Statistiky po první třetině: Střely na branku: 10 – 6 | Střely mimo: 5 – 6 | Zablokované střely: 5 – 4 | Vhazování: 13 – 9 | Hity: 5 – 12 | Trestné minuty: 7 – 9“ *(544691)*
- **Přenos trestu do prodloužení:** `60:55` `[normal]`: „Hraje se do příštího přerušení 4 na 4...“ → `61:17` `[normal]`: „Ofsajd Columbusu, čtvrtí hráči opouštějí na obou stranách ledovou plochu.“ *(544694)*
- **Samostatné nájezdy:** `[time]`: „Samostatné nájezdy začínají.“ · `1. série 0:0` `[normal shootoutFail]`: „O´Reilly s blafákem proti Skinnerovi neuspěl.“ *(544696)* · `1. série 0:1` `[normal shootoutSuccess]`: „Scheifele prostřelil Sarose mezi nohy.“ *(544696)* · `[goal]`: „V samostatných nájezdech zvítězil tým St. Louis Blues. Autorem vítězné branky je CONNOR MCMICHAEL.“ *(544690)*
- **Pozápasový souhrn:** `[time]`: „Konec zápasu.“ · `Tři hvězdy utkání: 1. Andrej Vasilevskij (TBL) 31 zákroků, 2. Joel Hofer (STL) 29 zákroků, 3. Jake Guentzel (TBL) 1+0` *(544690)* · TELH: `Nejlepší hráči utkání: HC Sparta Praha – Devin Shore, Rytíři Kladno – Nicolas Hlava` *(533107)*.
