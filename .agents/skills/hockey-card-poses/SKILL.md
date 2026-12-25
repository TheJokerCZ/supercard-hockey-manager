---
name: hockey-card-poses
description: Katalog 32 ověřených póz hokejistů v poli (20) a brankářů (12) pro generování svislých sběratelských karet v Supercard Hockey Manažer. Použij vždy při tvorbě promptů nebo generování obrázků nových hráčských a brankářských karet.
---

# Katalog póz pro hokejové sběratelské karty (32 póz)

Tento dokument slouží jako referenční knihovna póz pro generování grafiky hráčů a brankářů na svislé sběratelské karty (poměr stran cca `2:3` nebo `3:4`).

## Pravidla pro placeholdery
Před použitím anglického promptu nahraď následující zástupné symboly:
- `[PLAYER_LOOK]`: Vzhled hráče, věk, výstroj, helma/bez helmy, vousy/obličej (např. `young athletic male ice hockey player, short dark hair, visor helmet, determined expression`).
- `[TEAM_COLORS]`: Barevná kombinace dresu, kalhot, štulpen a pruhů bez reálných klubových log (např. `navy blue and gold jersey with white stripes, matching hockey pants`).
- `[HAND]`: Držení hole:
  - Pro hráče v poli: `left-handed shot` (pravá ruka nahoře na konci shaftu, levá níže) nebo `right-handed shot` (levá ruka nahoře, pravá níže).
  - Pro brankáře: `regular goalie stance (trapper glove on left hand, blocker on right hand)` nebo `full-right goalie stance (trapper glove on right hand, blocker on left hand)`.

---

## Část A: Hráči v poli (20 póz)

### Herní akce a bruslení (1–9)

#### 1. Základní herní postoj / Skluz v pohotovosti (Athletic Ready / Glide Stance)
1. **Vhodná role a typ karty:** Útočník, Obránce | Typ: Akční (základní edice, standardní herní karta).
2. **Úhel kamery a kompozice pro svislou kartu:** Mírný 3/4 čelní pohled z úrovně pasu nebo lehký podhled; ořez od bruslí (celá postava) nebo od poloviny holení nahoru. Pohyb směřuje mírně šikmo k divákovi. Horní pravý nebo horní levý roh nechává prostor nad ramenem pro OVR badge; spodní třetina (pod koleny/přes led) je klidná pro jmenovku.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Hokejka držena oběma rukama v rukavicích šikmo před tělem zhruba ve výšce pasu/boků – horní ruka je u boku nad kyčlí, spodní ruka posunutá dopředu po shaftu; čepel hole se vznáší těsně nad ledem nebo po něm lehce klouže před přední bruslí.
4. **Prompt:**
   `Vertical trading card composition, [PLAYER_LOOK] in [TEAM_COLORS], athletic ready hockey glide stance, 3/4 front view, knees bent, leaning slightly forward, holding hockey stick diagonally across waist with both gloved hands ([HAND]), blade hovering just above ice, clean space in top corner for badge and bottom for nameplate, dramatic arena lighting, crisp sports photography.`

#### 2. Nízký postoj na buly (Low Crouched Faceoff / Pre-Draw Stance)
1. **Vhodná role a typ karty:** Útočník (především centr) | Typ: Akční (základní i speciální edice „Faceoff Specialist“).
2. **Úhel kamery a kompozice pro svislou kartu:** Nízký úhel kamery (low-angle) zepředu nebo z mírného 3/4 úhlu přímo na úrovni kruhu pro vhazování; celá postava od bruslí po helmu. Těžiště je dole, pohled hráče směřuje vpřed/mírně vzhůru přes kameru. Horní polovina karty nad skloněnými zády nabízí dostatek čistého tmavého pozadí pro OVR odznak a název edice.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Hluboký úchop nízko na shaftu – spodní rukavice je sjetá až k dolní třetině hole (často obráceným či zkráceným úchopem pro sílu na buly), horní ruka tlačí konec hole dolů. Shaft svírá ostrý úhel k ledu a čepel leží celou plochou pevně na buly bodu.
4. **Prompt:**
   `Vertical trading card composition, low-angle front 3/4 shot of [PLAYER_LOOK] in [TEAM_COLORS], deep crouched hockey faceoff stance, wide planted skates, torso pitched forward, eyes locked ahead, choked-down grip with both gloved hands low on stick ([HAND]), blade flat on ice, ample dark arena negative space above back for card UI and OVR badge, sharp sports action photo.`

#### 3. Plný sprint / Únik na branku (Full-Speed Forward Stride / Breakaway Skate)
1. **Vhodná role a typ karty:** Útočník (křídlo, rychlostní typy) | Typ: Akční (dynamická karta, edice „Speedster“ / „Breakaway“).
2. **Úhel kamery a kompozice pro svislou kartu:** Dynamický low-angle 3/4 bočně-čelní pohled; celá postava zachycená v silném diagonálním výpadu směrem dopředu (z jednoho spodního rohu ke středu). Zadní odrazová noha a ledová tříšť vytvářejí směr pohybu dozadu; volný prostor v horním rohu za/nad hlavou pro OVR badge a čistší pruh ledu dole pro jmenovku.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Varianta pro rychlost: hokejka držena buď v jedné (horní) ruce s těžištěm taženým za sebou či nataženým vpřed pro udržení rovnováhy, zatímco druhá ruka pumpuje v běhu; nebo oběma rukama nízko u boku na straně držení hole s čepelí připravenou převzít puk.
4. **Prompt:**
   `Vertical trading card composition, dynamic low-angle 3/4 action shot of [PLAYER_LOOK] in [TEAM_COLORS] mid-breakaway sprint, torso leaning 40 degrees forward, front knee driving hard, rear skate fully extended kicking up ice spray, stick held low on one side ([HAND]), strong diagonal motion with clear top corner for OVR badge, dramatic stadium spotlights.`

#### 4. Překládání / Ostrá zatáčka na hranách (Hard Crossover / Tight Turn Carve)
1. **Vhodná role a typ karty:** Útočník, Obránce (ofenzivní bek) | Typ: Akční (základní i speciální edice „Playmaker“).
2. **Úhel kamery a kompozice pro svislou kartu:** Low-angle z vnější strany oblouku (3/4 pohled), celá postava nakloněná do strany dovnitř karty. Hráč jakoby „padá“ do zatáčky směrem ke středu kompozice, čímž se přirozeně uvolňuje horní roh na straně náklonu pro OVR badge a prostor pod bruslemi pro jméno.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Obě ruce v rukavicích pevně na shaftu; hokejka je nakloněna společně s tělem směrem dovnitř oblouku – horní ruka je u vnějšího boku, spodní ruka vede čepel těsně nad ledem po vnitřní straně zatáčky pro ochranu puku nebo přihrávku.
4. **Prompt:**
   `Vertical trading card composition, low-angle action shot of [PLAYER_LOOK] in [TEAM_COLORS] executing a sharp hockey crossover turn, deep lateral body lean carving ice spray from skate edges, outside leg crossing over, stick angled toward inside of turn with both gloved hands ([HAND]) and blade low near ice, negative space in upper corner for badge, vivid arena lighting.`

#### 5. Hokejová brzda s gejzírem ledu (Hockey Stop / Spraying Ice Brake)
1. **Vhodná role a typ karty:** Obránce, Útočník | Typ: Akční / Speciální edice („Lockdown“ / „Grinder“).
2. **Úhel kamery a kompozice pro svislou kartu:** Bočně-čelní 3/4 záběr lehce pod úrovní pasu, celá postava. Boky jsou vytočené ke straně, horní polovina těla natočena k divákovi. Bílý oblak ledové tříště v dolní čtvrtině přirozeně podtrhuje spodní jmenovku karty, zatímco tmavé pozadí nad ramenem nechává místo pro OVR.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Hokejka držena oběma rukama v rukavicích téměř vodorovně nebo mírně šikmo před hrudníkem/pasem pro vyvážení brzdného momentu (čepel zvednutá mírně nad led nebo zapřená šikmo mimo proud tříště).
4. **Prompt:**
   `Vertical trading card composition, dynamic 3/4 front-side view of [PLAYER_LOOK] in [TEAM_COLORS] performing a hard hockey stop, skates planted parallel spraying a dramatic wall of white ice shavings, hips twisted sideways with upright balanced torso, holding stick diagonally across front of body with both gloved hands ([HAND]), space at top corner for OVR badge, crisp sports photography.`

#### 6. Nápřah na golfový úder (Slapshot Wind-Up / Backswing)
1. **Vhodná role a typ karty:** Obránce (od modré čáry), Útočník (kanonýr) | Typ: Akční / Speciální edice („Sniper“ / „Heavy Shot“).
2. **Úhel kamery a kompozice pro svislou kartu:** Mírný podhled 3/4 zepředu nebo z předo-boku střelecké strany, celá postava nebo ořez od bruslí/kotníků. Tělo je vytočené do nápřahu a vytváří silné napětí směřující k protějšímu okraji karty. OVR badge patří do protějšího horního rohu (kam hráč nezasahuje hokejkou).
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Ruce na shaftu široce od sebe (větší páka); váha spočívá na zadní noze, ramena vytočená vzad. Celá hokejka je zvednuta vysoko za rameno/hlavu v nejvyšším bodě nápřahu s čepelí mířící vzhůru a vzad.
4. **Prompt:**
   `Vertical trading card composition, dramatic low-angle 3/4 view of [PLAYER_LOOK] in [TEAM_COLORS] at peak of a powerful slapshot wind-up, weight coiled on back leg, shoulders twisted, gloved hands spaced wide on shaft with hockey stick raised high behind shoulder ([HAND]), intense focus toward target, open space on opposite upper corner for OVR badge, arena floodlights.`

#### 7. Švih / Protažení po střele (Wrist / Snap Shot Release & Follow-Through)
1. **Vhodná role a typ karty:** Útočník (střelec), Obránce | Typ: Akční (gólová / ofenzivní karta).
2. **Úhel kamery a kompozice pro svislou kartu:** 3/4 pohled ze směru střely (hráč střílí šikmo směrem ke kameře/kraji karty); ořez od bruslí nebo od poloviny holení. Váha přenesená na přední nohu, zadní noha ve vzduchu vytváří dynamickou siluetu. Čistý prostor nahoře nad protaženou hokejkou pro OVR badge a dole u ledu pro text.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Ruce jsou vytažené daleko dopředu před tělo, horní zápěstí přetočené směrem dolů/vpřed (snap), spodní ruka propnutá k cíli. Hokejka je v protažení (follow-through) prohnutá či mířící čepelí přímo směrem, kterým letí puk.
4. **Prompt:**
   `Vertical trading card composition, intense 3/4 front action shot of [PLAYER_LOOK] in [TEAM_COLORS] releasing a wrist shot follow-through, weight driven onto front skate with back skate lifted, torso twisting forward, arms extended with gloved hands whipping stick forward and blade pointing toward target ([HAND]), clear upper corner for OVR badge, sharp arena lighting.`

#### 8. Bekhendová klička / Vedení puku (Backhand Sweep / Stickhandling Deke)
1. **Vhodná role a typ karty:** Útočník (technik, tvůrce hry) | Typ: Akční („Dangler“ / „Skill“ karta).
2. **Úhel kamery a kompozice pro svislou kartu:** Nízký čelní 3/4 pohled z úrovně kolen; ořez od bruslí po hlavu nebo od půlky holení. Široký stabilní postoj zaplňuje střed karty; boční pohyb hokejky určuje směr akce. Horní levý/pravý roh nad helmou má volné pozadí pro OVR badge.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Hluboký podřep, ruce od sebe: spodní ruka vede shaft do strany napříč před tělem na bekhendovou stranu (nebo prudce stahuje puk zpět), horní ruka se odlepuje od boku pro maximální dosah. Čepel klouže těsně u ledu v ostrém úhlu.
4. **Prompt:**
   `Vertical trading card composition, low-angle front 3/4 view of [PLAYER_LOOK] in [TEAM_COLORS] executing a backhand stickhandling deke, low crouched torso over wide balanced skates, gloved hands separated sweeping stick laterally across body with blade close to ice on backhand side ([HAND]), dramatic arena backdrop with space at top corner for OVR badge.`

#### 9. Pokleknutí na jedno koleno / Nízký blok či teč (One-Knee Drop / Low Lunge)
1. **Vhodná role a typ karty:** Obránce (blokování střel), Útočník (one-timer / teč před brankou) | Typ: Akční / Speciální edice.
2. **Úhel kamery a kompozice pro svislou kartu:** Nízký úhel na úrovni očí klečícího hráče (3/4 pohled), celá postava. Kompaktní trojúhelníková silueta dává v horní třetině svislé karty mimořádně velký prostor pro hlavičku karty, OVR badge a speciální efekty.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Jedno koleno opřené o led, druhá noha zapřená bruslí vpředu. Hokejka držena buď v jedné (horní) ruce svisle/šikmo vedle pokleklého kolene jako opora či blok, nebo oběma rukama šikmo před tělem k zachycení nízké přihrávky.
4. **Prompt:**
   `Vertical trading card composition, eye-level low lunge 3/4 shot of [PLAYER_LOOK] in [TEAM_COLORS] dropping onto one knee on the ice with opposite skate planted forward, upright chest, stick held diagonally down across body or braced beside knee ([HAND]), generous clean upper background for OVR badge and bottom ice for nameplate, crisp sports photo.`

---

### Oslavy gólu (10–11)

#### 10. Obě ruce nahoře („V“ / Triumfální oslava) (Both Arms Raised Celebration)
1. **Vhodná role a typ karty:** Útočník, Obránce | Typ: Speciální edice („Milestone“ / „Clutch Goal“ / „All-Star“).
2. **Úhel kamery a kompozice pro svislou kartu:** Podhled (low-angle) zepředu nebo z mírného 3/4 úhlu; ořez od kolen nebo stehen nahoru (případně celá postava ve skluzu). Otevřená hruď a ruce do V vytvářejí monumentální siluetu. OVR badge umístit buď do horního středu mezi ruce, nebo do spodního/bočního okraje podle typu rámečku; spodní třetina pro text.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Obě paže v rukavicích vytržené vysoko nad hlavu do tvaru písmene V. Jedna ruka (typicky horní ruka úchopu podle `[HAND]`) pevně svírá konec nebo střed shaftu zvednuté hokejky mířící šikmo vzhůru, druhá ruka je volná v rukavici zvednutá proti ní.
4. **Prompt:**
   `Vertical trading card composition, heroic low-angle front shot from knees up of [PLAYER_LOOK] in [TEAM_COLORS] celebrating a goal in upright glide, chest proud, head tilted slightly up shouting in triumph, both gloved arms thrust overhead in a V-shape with hockey stick gripped high in one hand ([HAND]), dramatic arena spotlight flare, space at bottom for nameplate.`

#### 11. Zvednutá pěst / Hokejka k nebi (Single Fist Pump / Raised Stick Celebration)
1. **Vhodná role a typ karty:** Útočník, Obránce | Typ: Akční / Speciální edice („MVP“ / „Game Winner“).
2. **Úhel kamery a kompozice pro svislou kartu:** 3/4 čelní záběr z mírného podhledu, ořez od pasu/kolen nahoru. Asymetrická dynamika: jedna strana těla vystřeluje vzhůru, čímž vzniká perfektní volný roh na opačné straně nahoře pro velký OVR badge.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Jedna ruka v rukavici sevřená v pěst vystřelená vpřed/vzhůru (nebo zvedá hokejku čepelí přímo k stropu haly), zatímco druhá ruka drží hokejku dole u boku nebo ji spouští šikmo přes tělo.
4. **Prompt:**
   `Vertical trading card composition, 3/4 front low-angle shot from mid-thigh up of [PLAYER_LOOK] in [TEAM_COLORS] mid-celebration glide, intense joyful expression looking toward crowd, one gloved hand raised in a strong fist pump while the other grips hockey stick angled by side ([HAND]), clean opposite upper corner for OVR badge, atmospheric stadium lighting.`

---

### Studiové, portrétní a odpočinkové pózy (12–20)

#### 12. Hokejka svisle vedle těla (Vertical Stick Grounded Beside Body)
1. **Vhodná role a typ karty:** Útočník, Obránce (kapitáni, lídři) | Typ: Portrét (čistá základní karta, „Captain“ / „Base Portrait“).
2. **Úhel kamery a kompozice pro svislou kartu:** Rovný oční kontakt, čelní nebo lehký 3/4 postoj; celá postava nebo ořez od stehen nahoru (pokud od stehen, čepel není vidět, hokejka stojí svisle podél paže). Symetrické či lehce posunuté vyvážení nechává oba horní rohy čisté pro logo ligy a OVR badge, spodek pro jmenovku.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Hráč stojí rovně, jedna ruka v rukavici drží hokejku svisle podél těla v horní/střední třetině shaftu (podle `[HAND]` na straně držení), čepel spočívá naplocho na zemi/ledu vedle brusle; druhá paže je uvolněná podél druhého boku.
4. **Prompt:**
   `Vertical trading card studio portrait, full-body or thigh-up front 3/4 stance of [PLAYER_LOOK] in [TEAM_COLORS], standing tall and confident facing camera, hockey stick held vertically upright beside one side with one gloved hand around upper shaft and blade resting flat on floor ([HAND]), other arm relaxed at side, clean upper corners for OVR badge, moody studio rim lighting.`

#### 13. Hokejka svisle uprostřed před tělem (Vertical Stick Centered in Front)
1. **Vhodná role a typ karty:** Útočník, Obránce | Typ: Portrét / Speciální edice („Veteran“ / „Icon“).
2. **Úhel kamery a kompozice pro svislou kartu:** Přímý čelní symetrický záběr z úrovně hrudi, ořez od pasu/kolen nahoru nebo celá postava. Středová osa hokejky rozděluje kartu na dvě vyrovnané poloviny; horní rohy nad rameny jsou ideální pro OVR badge a symbol pozice.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Hokejka stojí svisle přímo před středem těla (čepelí opřenou na podlaze/ledu mezi bruslemi). Obě ruce v rukavicích jsou složené na sobě (stohované) na horním konci (butt-endu) shaftu před hrudníkem/břichem.
4. **Prompt:**
   `Vertical trading card studio portrait, symmetrical front-facing stance of [PLAYER_LOOK] in [TEAM_COLORS], standing proud with skates shoulder-width apart, hockey stick positioned vertically down centerline with blade on ground and both gloved hands stacked neatly on top of butt end ([HAND]), clean dark studio background with top corner space for OVR badge, crisp rim light.`

#### 14. Hokejka za krkem / přes ramena („Yoke“ / „Soldier“)
1. **Vhodná role a typ karty:** Obránce, Útočník (siloví hráči) | Typ: Portrét / Speciální edice („Powerhouse“ / „Draft“).
2. **Úhel kamery a kompozice pro svislou kartu:** Čelní nebo mírný 3/4 pohled z úrovně hrudníku, ořez od pasu či stehen nahoru. Široká silueta paží přes hokejku vyplňuje střední pásmo karty; nad hlavou a v horních rozích zůstává prostor pro OVR badge, dole na břiše/dresu prostor pro text.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Hokejka leží vodorovně za krkem na horní části trapézů a ramen (čepelí směřující na stranu podle `[HAND]`). Obě paže jsou zvednuté a zápěstí v rukavicích jsou přehozená přes horní stranu shaftu a volně jej svírají po obou stranách hlavy.
4. **Prompt:**
   `Vertical trading card studio portrait, waist-up front 3/4 shot of [PLAYER_LOOK] in [TEAM_COLORS], chin up, confident gaze, hockey stick resting horizontally behind neck across upper shoulders with both gloved hands draped comfortably over opposite ends of shaft ([HAND]), balanced silhouette leaving top corner clear for OVR badge and bottom area for nameplate, dramatic studio lighting.`

#### 15. Hokejka vodorovně / šikmo u pasu (Stick Held Horizontally / Diagonally at Waist)
1. **Vhodná role a typ karty:** Útočník, Obránce | Typ: Portrét (klasická týmová / základní karta).
2. **Úhel kamery a kompozice pro svislou kartu:** Čelní nebo velmi jemný 3/4 pohled, ořez od stehen/kolen nahoru. Hokejka tvoří pevnou horizontální nebo lehce šikmou linku v dolní polovině záběru, která přirozeně odděluje hráče od spodního jmenného banneru. Horní rohy volné pro OVR.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Obě rukavice rovnoměrně od sebe na shaftu ve výšce pasu nebo podbřišku; hokejka je držena pevně před tělem v mírně šikmém úhlu (čepel na dominantní straně dle `[HAND]` mírně výše nebo níže).
4. **Prompt:**
   `Vertical trading card studio portrait, thigh-up front-facing stance of [PLAYER_LOOK] in [TEAM_COLORS], squared shoulders, calm determined expression, holding hockey stick horizontally slightly angled across waist with both gloved hands evenly spaced on shaft ([HAND]), dark atmospheric background with clear upper corner for OVR badge, sharp editorial lighting.`

#### 16. Hokejka přes jedno rameno („Bat / Rifle“ Carry)
1. **Vhodná role a typ karty:** Útočník (střelec, „Showstopper“) | Typ: Portrét / Speciální edice („Rookie“ / „Spotlight“).
2. **Úhel kamery a kompozice pro svislou kartu:** 3/4 čelní nebo stylizovaný zadní 3/4 pohled s hlavou otočenou přes rameno přímo do kamery; ořez od pasu/boků nahoru. Diagonála hokejky přes jedno rameno směruje oko diváka k obličeji; protější horní roh je zcela volný pro OVR badge.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Shaft hole leží opřený přes jedno rameno (na straně dle `[HAND]`) a čepel trčí šikmo vzhůru za hlavou/zády. Přední ruka v rukavici drží spodní část shaftu před ramenem/hrudí, druhá ruka může být u boku nebo lehce podpírat konec hole.
4. **Prompt:**
   `Vertical trading card studio portrait, waist-up 3/4 shot of [PLAYER_LOOK] in [TEAM_COLORS], head turned confidently toward camera, resting hockey stick shaft over one shoulder with taped blade angled upward behind back, gloved hand gripping lower shaft in front ([HAND]), opposite upper corner completely clear for OVR badge, cinematic moody sports lighting.`

#### 17. Detail obličeje s hokejkou u mřížky / brady (Close-Up Stick / Blade Frame by Face)
1. **Vhodná role a typ karty:** Útočník, Obránce | Typ: Speciální edice („Face-Off“ / „Close-Up“ / „Rivalry“).
2. **Úhel kamery a kompozice pro svislou kartu:** Těsný portrétní detail (ořez od hrudníku/ramen po temeno hlavy). Oči upřené přímo do objektivu. Vertikální nebo lehce šikmý shaft/čepel po jedné straně obličeje rámuje tvář; opačný horní roh a spodní hrana přes ramena jsou pro OVR badge a jmenovku.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Hokejka držena jednou nebo oběma rukavicemi těsně před hrudí tak, aby omotaná čepel nebo horní část shaftu procházela svisle či mírně šikmo bezprostředně vedle brady a čelisti (na straně dle `[HAND]`), aniž by zakrývala oči.
4. **Prompt:**
   `Vertical trading card tight close-up portrait, chest-up shot of [PLAYER_LOOK] in [TEAM_COLORS], intense eyes locked directly on camera, hockey stick shaft or taped blade held vertically right alongside jaw and chin without blocking face ([HAND]), gloved hand visible at bottom edge, clean opposite upper corner for OVR badge, high-contrast dramatic rim lighting.`

#### 18. Opření brady / předloktí o svislou hokejku (Resting Chin / Forearms on Vertical Stick)
1. **Vhodná role a typ karty:** Útočník, Obránce (zkušený lídr, „Mentor“) | Typ: Portrét / Speciální edice („Legend“ / „Media Day“).
2. **Úhel kamery a kompozice pro svislou kartu:** Čelní nebo lehký 3/4 pohled z úrovně očí, ořez od stehen nahoru nebo celá postava. Mírný předklon v kyčlích vytváří uvolněnou, ale sebevědomou pózu. Oba horní rohy jsou volné pro odznaky karty a spodní pruh pro jméno.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Hokejka zapřená svisle čepelí o led/podlahu přímo před hráčem; obě rukavice jsou položené na konci shaftu (jedna ruka obepíná butt-end, druhá leží přes ni) a brada nebo předloktí hráče se uvolněně opírají o hřbet horní rukavice.
4. **Prompt:**
   `Vertical trading card portrait, thigh-up front 3/4 view of [PLAYER_LOOK] in [TEAM_COLORS], relaxed confident posture with slight hip hinge, hockey stick planted vertically in front with both gloved hands stacked on butt end and chin or forearms resting lightly on top of gloves ([HAND]), dark clean studio backdrop with space at top corners for OVR badge.`

#### 19. Opření o mantinel (Leaning Over Dasher Boards)
1. **Vhodná role a typ karty:** Obránce, Útočník | Typ: Portrét / Speciální edice („Rinkside“ / „Clubhouse“).
2. **Úhel kamery a kompozice pro svislou kartu:** Záběr zpoza mantinelu nebo mírně ze strany v úrovni ramen (3/4 pohled), ořez od horního okraje hrazení/pasu nahoru. Linka mantinelu v dolní třetině poskytuje přirozenou vodorovnou polici pro jmenovku a statistiky, nad hlavou je prostor ledu/tribun pro OVR badge.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Hráč je nakloněný hrudí a předloktími přes horní hranu mantinelu; hokejka leží vodorovně podél hrazení nebo ji rukavice drží opřenou šikmo o horní lištu mantinelu čepelí na straně dle `[HAND]`.
4. **Prompt:**
   `Vertical trading card rinkside portrait, waist-up 3/4 view of [PLAYER_LOOK] in [TEAM_COLORS] leaning forward casually over arena dasher boards, forearms resting on top rail, hockey stick held horizontally along board ledge with gloved hands ([HAND]), blurred ice rink and arena lights behind, clear upper corner for OVR badge and board edge framing bottom nameplate.`

#### 20. Sed na střídačce / v šatně (Bench / Locker Room Seated Portrait)
1. **Vhodná role a typ karty:** Útočník, Obránce | Typ: Speciální edice („Locker Room“ / „Behind the Scenes“ / „Playoff Grit“).
2. **Úhel kamery a kompozice pro svislou kartu:** Mírný podhled nebo oční úroveň sedícího hráče (3/4 nebo čelní pohled), celá postava od bruslí na podlaze po hlavu. Široce rozkročená kolena tvoří pevný základ pro spodní jmenovku; horní část pozadí (skříňky nebo zázemí střídačky) nabízí prostor v rohu pro OVR badge.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Hráč sedí na lavici s lokty či předloktími na stehnech; hokejka v rukavicích (nebo bez rukavic s helmou u nohou) spočívá šikmo přes klín a kolena čepelí opřenou u jedné brusle dle `[HAND]`, případně stojí opřená svisle o skříňku těsně vedle ramene.
4. **Prompt:**
   `Vertical trading card documentary portrait, full-body front 3/4 view of [PLAYER_LOOK] in [TEAM_COLORS] seated on wooden bench or locker room stall, knees wide, forearms resting on thighs, hockey stick angled diagonally across lap and knees ([HAND]), helmet beside skates on floor, moody warm locker room lighting with clean top corner for OVR badge.`

---

## Část B: Brankáři (12 póz)

### Zákroky a hra v brankovišti (21–26)

#### 21. Základní brankářský postoj v brankovišti (Goalie Basic Ready / Crease Stance)
1. **Vhodná role a typ karty:** Brankář | Typ: Akční (základní herní karta brankáře).
2. **Úhel kamery a kompozice pro svislou kartu:** Nízký čelní nebo mírný 3/4 pohled přímo z osy brankoviště; celá postava včetně betonů a bruslí na čáře brankoviště (v pozadí červená tyčka a síť). Kompaktní široký podřep nechává nad helmou v horním rohu místo pro OVR badge a na ledě před betony prostor pro jmenovku.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Široký postoj bruslí, kolena hluboce pokrčená, trup v předklonu. Ruka s vyrážečkou drží zúženou horní část příložníku (paddle) tak, aby široká čepel brankářské hole ležela celou plochou na ledě přímo před mezerou mezi betony (five-hole). Ruka s lapačkou je vysunuta vpřed a otevřená ve výšce hrudi/ramene. Betony pevně svírají úhel ke střelci.
4. **Prompt:**
   `Vertical trading card action shot, low-angle front 3/4 view of [PLAYER_LOOK] goalie in [TEAM_COLORS] in basic crease ready stance, wide skates, deeply bent knees, torso pitched forward tracking puck, [HAND] with wide goalie stick blade flat on ice sealing five-hole, open trapper glove raised at chest height, leg pads angled forward, goal net behind, top corner space for OVR badge.`

#### 22. Plný motýlek (Full Butterfly Save)
1. **Vhodná role a typ karty:** Brankář | Typ: Akční (ikona brankářské techniky, základní i speciální edice).
2. **Úhel kamery a kompozice pro svislou kartu:** Velmi nízký úhel kamery (téměř z úrovně ledu) čelně nebo z lehkého 3/4 úhlu; celá postava. Roztažené betony tvoří širokou spodní základnu podél dolního okraje karty (ideální podklad pod jmenovku), vzpřímený trup ve středu nechává oba horní rohy čisté pro OVR badge.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Oba betony jsou sklopené koleny dovnitř a ploše položené na ledě do symetrického tvaru V/křídel (butterfly). Vyrážečka tlačí brankářskou hokejku dolů tak, aby příložník a čepel dokonale utěsnily prostor mezi koleny na ledě. Lapačka je vytažená do šířky a otevřená na straně rukavice, připravená chytat nad ramenem/bokem.
4. **Prompt:**
   `Vertical trading card action shot, ice-level front view of [PLAYER_LOOK] goalie in [TEAM_COLORS] dropping into a symmetric full butterfly save, both leg pads flared flat across ice sealing lower net, upright chest, [HAND] with blocker pressing goalie stick blade tight across five-hole and open trapper glove poised wide, goal crease and red posts behind, clean upper corner for OVR badge.`

#### 23. Poloviční motýlek / Rozklek s vytaženou lapačkou (Half-Butterfly / Pad Kick & Glove Extension)
1. **Vhodná role a typ karty:** Brankář | Typ: Akční / Speciální edice („Flashy Save“ / „Glove Save“).
2. **Úhel kamery a kompozice pro svislou kartu:** Dynamický low-angle 3/4 pohled ze strany zákroku; celá postava. Rozhozená noha a natažená ruka vytvářejí výraznou diagonálu přes celou výšku svislé karty. OVR badge patří do horního rohu na straně pokrčeného kolene (mimo nataženou lapačku).
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Jeden beton je položený na ledě pod tělem, druhá noha s betonem vykopnutá prudce do strany do rozštěpu/skluzu. Vyrážečka s hokejkou zametá nízko po ledě před tělem, zatímco ruka s lapačkou je plně natažená vysoko do horního rohu pro efektní zákrok (windmill/glove snatch).
4. **Prompt:**
   `Vertical trading card dynamic action shot, low-angle 3/4 view of [PLAYER_LOOK] goalie in [TEAM_COLORS] making an acrobatic half-butterfly save, one leg pad flat on ice while opposite leg kicks out laterally in pad stack/split, [HAND] with stick swept low via blocker and trapper glove stretched high and wide snagging top corner, ice spray, space in opposite top corner for OVR badge.`

#### 24. Zoufalecký zákrok / „Stack-the-Pads“ (Desperation / Sprawled / Stack-the-Pads Save)
1. **Vhodná role a typ karty:** Brankář | Typ: Speciální edice („Robbery“ / „Save of the Year“).
2. **Úhel kamery a kompozice pro svislou kartu:** Nízký bočně-čelní pohled z brankové čáry nebo z kruhu; celá postava ve skluzu či skoku. Tělo je nízko u ledu v dolních dvou třetinách karty, což dává velký horní prostor se sítí a halou pro OVR badge a speciální nadpis.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Brankář padá na bok nebo se přetáčí na záda se dvěma betony naskládanými vodorovně na sobě („stack-the-pads“) či vykopnutými vzhůru. Hokejka v vyrážečce je vytrčená dopředu k vypíchnutí puku (poke check) nebo stažená přes břicho; lapačka sahá vysoko do vzduchu proti prázdné části branky.
4. **Prompt:**
   `Vertical trading card action shot, low ice-level 3/4 view of [PLAYER_LOOK] goalie in [TEAM_COLORS] executing a desperate sprawling stack-the-pads save, diving sideways across crease with both leg pads stacked horizontally, [HAND] with blocker extending goalie stick in poke sweep and trapper glove reaching skyward, flying ice spray, ample upper background for OVR badge.`

#### 25. Zavření tyčky / Postoj RVH u brankové konstrukce (Post-Hug / Reverse VH Against Goalpost)
1. **Vhodná role a typ karty:** Brankář (poziční, technický styl) | Typ: Akční („Wall“ / „Shutdown“ edice).
2. **Úhel kamery a kompozice pro svislou kartu:** Těsný 3/4 pohled z rohu kluziště nebo zpoza brankové čáry směrem k bližší tyčce; celá postava těsně u svislé červené tyčky branky. Konstrukce branky přirozeně rámuje jednu stranu karty, opačný horní roh nad ramenem má čistý prostor pro OVR badge.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Vnitřní beton/brusle je pevně přitisknutý k červené tyčce branky (RVH nebo VH postoj), vnější beton zaklekává nebo se zapírá pro odraz; trup je vytočený čelem k rohu kluziště. Vyrážečka drží hokejku svisle či mírně šikmo k utěsnění mezery u tyčky a ledu, lapačka hlídá horní růžek u ramene.
4. **Prompt:**
   `Vertical trading card action shot, tight 3/4 corner-angle view of [PLAYER_LOOK] goalie in [TEAM_COLORS] anchored tight against the red goalpost in Reverse VH stance, inside leg pad sealed firmly to post, torso angled toward corner, [HAND] with paddle covering short-side post gap and trapper glove tucked ready near shoulder, net mesh visible, space in upper corner for OVR badge.`

#### 26. Rozehrávka puku za brankou (Goalie Playing the Puck / Skater-Style Grip)
1. **Vhodná role a typ karty:** Brankář (puck-handling brankář) | Typ: Akční / Speciální edice („Playmaker Goalie“).
2. **Úhel kamery a kompozice pro svislou kartu:** 3/4 pohled za brankou nebo na úrovni brankové čáry; celá postava v mírném bruslařském postoji mimo brankoviště. Nahrávací nápřah směřuje pohled do strany, čímž vzniká jasný prostor pro OVR badge v horním rohu za zády nebo nad helmou.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Brankář mění úchop hole – horní ruka (lapačka nebo vyrážečka podle `[HAND]`) sjíždí ke konci shaftu a spodní ruka chytá hůl níže u příložníku (případně obráceně u lapačky v horní ruce), aby mohl prudce rozehrát po mantinelu; betony jsou v polosedu/kroku pro stabilní odraz.
4. **Prompt:**
   `Vertical trading card action shot, 3/4 view behind or beside goal net of [PLAYER_LOOK] goalie in [TEAM_COLORS] playing the puck outside crease, skating crouch with shoulders rotated to pass, [HAND] using skater-style two-handed grip higher on goalie stick shaft with both blocker and trapper driving blade along ice, arena boards behind, space at top corner for OVR badge.`

---

### Oslava brankáře (27)

#### 27. Vítězná oslava brankáře (Goalie Victory — Stick & Glove Raised High)
1. **Vhodná role a typ karty:** Brankář | Typ: Speciální edice („Shutout“ / „Playoff Win“ / „MVP“).
2. **Úhel kamery a kompozice pro svislou kartu:** Silný podhled (low-angle) zepředu nebo z mírného 3/4 úhlu; ořez od kolen/betonů nahoru nebo celá postava. Brankář vypadá mohutně a vítězně. OVR badge umístit do horního středu nebo na stranu k lapačce podle zvednuté hokejky, spodek přes betony pro jmenovku.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Brankář stojí vzpřímeně (nebo klečí vítězně na jednom/obou betonech s otevřenou hrudí). Ruka s vyrážečkou je vystřelená vysoko nad hlavu a zvedá celou brankářskou hokejku k nebi; druhá ruka s lapačkou je buď taktéž vysoko nahoře, nebo sevřená v triumfálním gestu na úrovni ramene.
4. **Prompt:**
   `Vertical trading card celebration shot, heroic low-angle front 3/4 view of [PLAYER_LOOK] goalie in [TEAM_COLORS] celebrating a shutout victory, standing tall with chest open, [HAND] with blocker arm thrust skyward raising goalie stick high overhead and trapper arm raised in triumph, leg pads framed at bottom for nameplate, dramatic stadium spotlights.`

---

### Portrétní a studiové pózy brankářů (28–32)

#### 28. Postoj uprostřed před brankou v plné výstroji (Standing Centered in Front of Net)
1. **Vhodná role a typ karty:** Brankář | Typ: Portrét (hlavní základní brankářská karta).
2. **Úhel kamery a kompozice pro svislou kartu:** Přímý čelní pohled z úrovně hrudi/pasu mírně pod horizontem, celá postava vycentrovaná před brankovou konstrukcí. Červená tyčka a bílá síť tvoří přirozený symetrický rámec; oba horní rohy jsou volné pro OVR badge, spodek přes betony pro jméno.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Vzpřímený postoj s betony mírně vytočenými ven. Vyrážečka drží brankářskou hokejku svisle u boku/kyčle s čepelí položenou naplocho na ledě vedle betonu; otevřená lapačka je přirozeně natočená směrem vpřed ve výšce pasu nebo hrudníku.
4. **Prompt:**
   `Vertical trading card portrait, symmetrical full-body front view of [PLAYER_LOOK] goalie in [TEAM_COLORS] standing centered directly in front of hockey goal net, leg pads angled slightly outward, [HAND] with blocker holding goalie stick vertically at hip with blade flat on ice and open trapper glove poised at waist height, clean top corners for OVR badge, crisp arena lighting.`

#### 29. Portrét s maskou nahoře na čele / bez masky (Mask Pushed Up / Helmet Off Portrait)
1. **Vhodná role a typ karty:** Brankář | Typ: Portrét / Speciální edice („Unmasked“ / „Face of the Franchise“).
2. **Úhel kamery a kompozice pro svislou kartu:** Ořez od pasu/horních stehen nahoru, mírný 3/4 pohled na úrovni očí, aby jasně vynikl obličej brankáře. Široké brankářské chrániče ramen zaplňují dolní část snímku, horní rohy nad zvednutou maskou jsou čisté pro OVR badge.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Brankářská maska je vytažená vysoko na čelo/temeno (nebo držená v ruce u boku / úplně mimo záběr). Hokejka je hozená příložníkem přes jedno rameno nebo držena šikmo před tělem vyrážečkou, zatímco lapačka spočívá u hrudi či volně u pasu.
4. **Prompt:**
   `Vertical trading card studio portrait, waist-up 3/4 view of [PLAYER_LOOK] goalie in [TEAM_COLORS] with goalie mask pushed up onto forehead showing face clearly, calm confident expression, [HAND] with goalie stick resting casually over one shoulder via blocker while trapper glove rests near chest, dark moody studio backdrop with clear upper corner for OVR badge.`

#### 30. Brankářská hokejka za krkem / na ramenou („Yoke“) (Goalie Stick Behind Neck / Shoulders)
1. **Vhodná role a typ karty:** Brankář | Typ: Portrét / Speciální edice („Ironman“ / „Studio Icon“).
2. **Úhel kamery a kompozice pro svislou kartu:** Čelní (případně symbolický zadní pohled čelem k brance s pohledem přes rameno), ořez od pasu/horních betonů nahoru. Výrazná široká silueta s brankářskou výstrojí; dostatek místa v horních rozích pro OVR badge a dole na drese pro jméno.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Široká brankářská hokejka je vyvážená vodorovně za krkem na vrcholu ramen/chráničů. Na jedné straně ji přes konec shaftu drží vyrážečka, na protější straně přes příložník/krček ji přidržuje lapačka (v orientaci dle `[HAND]`).
4. **Prompt:**
   `Vertical trading card studio portrait, waist-up front view of [PLAYER_LOOK] goalie in [TEAM_COLORS], squared bulky shoulders, [HAND] with wide goalie stick balanced horizontally behind neck across upper shoulders gripped at both ends by blocker and trapper glove, dramatic rim lighting, clean upper corners for OVR badge and bottom chest area for nameplate.`

#### 31. Opření o břevno / konstrukci branky (Leaning on Goal Net / Crossbar)
1. **Vhodná role a typ karty:** Brankář | Typ: Portrét / Speciální edice („Crease Boss“ / „Home Ice“).
2. **Úhel kamery a kompozice pro svislou kartu:** Záběr ze zadní nebo šikmé přední strany branky v úrovni očí, ořez od pasu/horní tyčky nahoru. Červené břevno branky prochází vodorovně dolní třetinou obrazu a vytváří přirozenou polici pro text karty; nad hlavou je volný prostor pro OVR badge.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Brankář je nakloněný hrudí a předloktími na horní červené břevno nebo síťovinu branky, hledí přímo do kamery. Vyrážečka i lapačka leží na tyči před ním (případně brankářská hokejka stojí svisle opřená o tyčku či zasunutá podél betonu v orientaci dle `[HAND]`).
4. **Prompt:**
   `Vertical trading card rinkside portrait, waist-up eye-level view of [PLAYER_LOOK] goalie in [TEAM_COLORS] leaning forward comfortably over top red crossbar of hockey goal net looking directly at camera, [HAND] with blocker and trapper resting on crossbar and goalie stick propped neatly against goalpost beside pad, blurred arena lights behind, top corner clear for OVR badge.`

#### 32. Po zápase v šatně / u skříňky (Post-Match / Locker Room Seated)
1. **Vhodná role a typ karty:** Brankář | Typ: Speciální edice („Post-Game“ / „Road Warrior“ / „Documentary“).
2. **Úhel kamery a kompozice pro svislou kartu:** Mírný 3/4 pohled ze stoje či sedu v úrovni hrudi sedícího brankáře, celá postava s masivními betony (buď stále připnutými na nohou, nebo opřenými před koleny). Horní část dřevěné/kovové skříňky v rohu nese prostor pro OVR badge, spodek přes brusle a betony pro jmenovku.
3. **Přesná mechanika hole a rukavic:** `[HAND]`. Brankář sedí v šatně na lavici (často bez masky, která leží vedle nebo na poličce) v dresu a betonech; brankářská hokejka stojí svisle opřená o okraj skříňky nebo ji drží vyrážečka svisle vedle ramene/kolene, zatímco lapačka leží uvolněně na stehně nebo na lavici dle `[HAND]`.
4. **Prompt:**
   `Vertical trading card documentary portrait, full-body 3/4 view of [PLAYER_LOOK] goalie in [TEAM_COLORS] seated in locker room stall post-game with goalie leg pads strapped on and mask off resting beside him, [HAND] with goalie stick standing upright against stall beside shoulder and blocker/trapper relaxed near knees, warm dramatic overhead locker lighting, clear upper corner for OVR badge.`
