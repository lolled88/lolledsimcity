# Piano: più strutture da scegliere nel gioco (oltre le 51 famiglie)

Richiesta: aumentare il numero di strutture disponibili alla scelta nel gioco.
Oggi la palette ne offre poche: 51 famiglie (con dieci stili d'epoca l'una, 561
tipi, ma una sola voce per famiglia) e, fra le costruzioni speciali, piazze,
parchi, fontane e monumenti sono pochi esempi: una piazza sola (`plaza`), un
parco solo per taglia, un solo museo, un solo teatro. Prosegue
`docs/piano-catalogo-edifici.md` (le famiglie ×10) e
`docs/piano-grafica-edifici-2.md` (il motore dei volumi con cui gli sprite
si disegnano): qui si aggiungono **strutture nuove**, non solo stili.

## Perché serve e fin dove si può arrivare

- **Spazio dei codici**: in `types[]` (`Uint16Array`) le famiglie stanno sotto
  il 100 (oggi 7..72): 40..45 sono `ZONE_CODES` (densità) e 50..53 `ROAD_CODES`
  (strade e binari), quindi i posti liberi sono 58..62 e 73..99 (**32 posti**,
  non 42: 51 + 32 = **83 famiglie**, 913 tipi).
  Gli stili d'epoca usano `STYLE_CODE_BASE = 110` + indice famiglia × 10 +
  (stile − 1) (`styleCode` in `src/game/buildingStyles.ts`): con 51 famiglie
  arrivano a 619. Fino a **89 famiglie** gli stili restano sotto 1000
  (`110 + 88 × 10 + 9 = 999`), dove cominciano gli edifici dell'architetto
  (`CUSTOM_CODE_BASE = 1000`). Quindi il tetto è **89 famiglie = 890 stili =
  941 tipi** (51 + 38 nuove): 38 famiglie nuove è il massimo senza toccare il
  formato dei salvataggi.
- **Perché non 51 × 10 voci nella palette**: dieci pastiglie d'anno per ogni
  famiglia moltiplicano le voci (89 × 10 = 890 pulsanti). La palette resta
  leggibile con **sezioni per categoria, ricerca e "usati di recente"**, non
  con una fila unica di 890 pastiglie: si sceglie la famiglia (una voce per
  famiglia, come oggi) e, sotto, lo stile d'epoca.
- **Compatibilità**: le famiglie nuove vanno **in fondo** a
  `BASE_BUILDING_KEYS`, dopo `sports_park`: così gli indici delle 51 famiglie
  non cambiano e i codici 110..619 restano quelli di oggi. I codici di base
  nuovi 73..99 (e i buchi 40..45, 50..53, 58..62) sono fissi nel generatore
  `BASE_BUILDING_CODE` (`src/game/city.ts`). Il blob resta v8 (tipi a 2 byte):
  nessuna modifica a `codec.ts`. Un client vecchio che legge un codice nuovo
  deve scartarlo senza rompere il caricamento (vedi step 10).

## Cosa aggiungere (38 famiglie, nostre, nessun nome o dato del manuale)

Ogni famiglia nuova porta i suoi numeri (costo, uscita, posti di lavoro,
capacità, raggio, corrente, acqua, inquinamento, anno d'invenzione, taglia),
dieci stili d'epoca con i moltiplicatori di `ERA_STYLES`, la voce in palette e
una ricetta grafica nel motore dei volumi.

| Gruppo | Famiglie (chiavi di lavoro) | Effetto nel gioco |
|---|---|---|
| **Piazze e spazi aperti** (9) | `piazza_small`, `piazza_obelisk`, `piazza_fountain`, `piazza_market`, `plaza_belvedere`, `plaza_amphitheater`, `plaza_garden`, `plaza_orchard`, `plaza_skate` | valore del terreno e approvazione (aura di `plaza`), posti di lavoro per il mercato, niente NIMBY |
| **Cultura e servizi civici** (8) | `city_hall`, `courthouse`, `post_office`, `community_center`, `cinema`, `auditorium`, `observatory`, `botanical_garden` | servizi (copertura distretti), approvazione, istruzione e valore |
| **Salute e istruzione** (4) | `clinic`, `research_center`, `academy`, `nursery` | copertura salute o istruzione con raggio minore. costo minore |
| **Trasporti e porti** (6) | `parking_garage`, `rail_freight`, `bus_terminal`, `heliport`, `customs`, `monorail_station` | parcheggi e scambi che tolgono traffico, posti di lavoro; niente reti nuove in questo giro |
| **Energia e acqua** (5) | `geothermal`, `hydro`, `biogas`, `battery_farm`, `solar_tower` | sorgenti di corrente (o accumulo) con costi, capacità e inquinamento propri; idroelettrico solo su fiume o lago |
| **Monumenti e attrazioni** (6) | `lighthouse`, `castle`, `clock_tower`, `carousel`, `monument`, `fortress` | categoria `gift` (monumenti), costo alto, grande aura e approvazione, NIMBY spento |

Regole comuni: niente doppioni pieni (ogni famiglia ha forma, taglia e numeri
diversi); le taglie stanno fra 1×1 e 3×3 (come le famiglie di oggi); nulla
che richieda un layer nuovo (binari, funivia, monorotaia) nel primo giro:
eventuali scambi si appoggiano alle reti che ci sono (strade, corrente, acqua).

## Step 0 — Censimento, spazio dei codici e misure di partenza ✅

- **Esito** (censimento, sonda sul motore compilato): 561 tipi, 51 famiglie,
  categorie `power` 9, `water` 4, `civic` 23, `utility` 4, `transport` 7,
  `gift` 4; codici base usati 51, **liberi 42** (40..45, 50..53, 58..62,
  73..99); stili d'epoca 110..619, tetto 89 famiglie (110..999). Palette:
  30 voci esplicite (`keysOf`) più `keysIn` per le altre; 10 pastiglie d'anno
  per famiglia (spente se l'anno dell'epoca è dopo quello della città).
- **Misure di partenza**: 1.122 sprite (giorno e notte), 212.358 px medi,
  massimo 569.800 (`nuclear_10`), 101,5 colori distinti per sprite (113.890
  in tutto), 1.603 chiamate di bake per sprite (1.798.156), 25,4 gradienti,
  0,19–0,21 ms di bake per sprite a macchina scarica, livello nitido 477.550
  px medi (massimo 1.280.940), cache edifici 56 sprite / 12,49M px su 12M,
  cache nitide 8,04M su 8M, 0 sprite ritagliati su 561; 256 verifiche
  `scenecheck.js`, 571 test motore, 8 controlli `uicheck.js`, 12 e2e.

- Leggere e mettere in tabella: famiglie per categoria (`civic` 23, `power` 9,
  `transport` 7, `gift` 4, `utility` 4, `water` 4, `zone` 4), codici liberi
  (40..45, 50..53, 58..62, 73..99), stili liberi (620..999), tetto 89 famiglie.
- Misure di partenza (banchi `catalog_bench.js`, `sprite_quality.js`,
  `lod_bench.js`, `lod_scene.js`, `uicheck.js`): 561 tipi, 1.122 sprite,
  212.358 px medi, 101,5 colori distinti per sprite, 1.603 chiamate di bake,
  0,19–0,21 ms per sprite, 256 verifiche `scenecheck.js`, 571 test motore, 8
  controlli `uicheck.js`, 12 e2e; numero di nodi della palette (famiglie +
  pastiglie d'anno).
- Criterio di riuscita: ogni famiglia nuova compare nella palette, si piazza
  con le regole della sua categoria, si disegna in dieci stili (giorno e notte)
  e resta dentro i budget di pixel, chiamate e tempi.

## Step 1 — Fondazioni: famiglie generate, codici e bilancio ✅

- **Esito** (fatto, con la correzione dei codici): 32 famiglie nuove (9 piazze,
  6 cultura, 3 salute, 5 trasporti, 4 energia, 5 monumenti), **83 famiglie** e
  **913 tipi**; codici base 58..62 e 73..99 (usati 58..62 trasporti, 73..76
  energia, 77..81 monumenti, 82..90 piazze, 91..96 cultura, 97..99 salute),
  stili 110..939 (le 51 famiglie di oggi restano 110..619); `BASE_BUILDING_KEYS`
  con le chiavi nuove in fondo, `EXTRA_BALANCE` in `balance.ts`,
  `EXTRA_TYPES` in `buildingTypes.ts`, codici in `BASE_BUILDING_CODE`,
  unione `BaseBuildingKey` in `types.ts`, `ERA_KIT` e `baseBuildingSpec` in
  `sprites.ts` (piazze → 'park'/`drawPlaza`, cultura e salute → 'civic',
  trasporti → 'transport'/'port', energia → 'stack'/'basin'/'solar',
  monumenti → 'landmark'/'wheel'). Test aggiornato «catalogo ×10: 913 tipi
  (83 famiglie e 10 stili l'una), codici 110..939 e architetto dal 1000»;
  571 test motore, 256 verifiche `scenecheck.js`, 8 `uicheck.js`; banco:
  1.826 sprite, 199.249 px medi, massimo 569.800, bake 0,22 ms per sprite;
  0 sprite ritagliati su 913. **Palette**: le famiglie nuove entrano nelle
  sezioni di oggi (`Parks & Culture`: piazze, cinema, auditorium; `Health`:
  clinica; nuova `Civic`: municipio, tribunale, posta, centro civico, ricerca,
  accademia; `Rail`: merci, stazione di transito, parcheggio; `Bus & Ramp`:
  terminal; `Air & Sea`: eliporto; `Power` e `Landmarks` per categoria),
  quindi sono già scegliibili; sezioni pieghevoli e ricerca restano allo
  step 7.

- `src/game/buildingStyles.ts`: le famiglie nuove in fondo a
  `BASE_BUILDING_KEYS` (dopo `sports_park`); nessun cambio a `STYLE_CODE_BASE`
  né a `styleCode`.
- `src/game/city.ts`: `BASE_BUILDING_CODE` con i codici fissi assegnati alle
  chiavi nuove (73..99 prima, poi i buchi); `BUILDING_CODE`/`CODE_BUILDING`
  restano generati; `CUSTOM_CODE_BASE` 1000 invariato.
- `src/game/balance.ts`: `BASE_BALANCE` con una riga per famiglia nuova
  (costo, uscita, posti, capacità, raggio, corrente, acqua, inquinamento,
  anno, taglia, categoria) e `BUILDINGS_BALANCE` generato (89 × 10); i
  moltiplicatori d'epoca restano quelli di `ERA_STYLES`; `inventionYear` e
  `styleYear` valgono per le famiglie nuove come per le 51 di oggi.
- `src/game/buildingTypes.ts`: `BASE_BUILDINGS` con etichetta, categoria,
  descrizione, taglia, colori (base e accento), `needsPower`, `needsWater`,
  `landmark` dove serve.
- Test motore: codici unici su 941 tipi; ogni famiglia nuova ha bilancio e
  tipo; gli stili nuovi cadono fra 620 e 999; gli stili delle 51 famiglie
  restano 110..619; `inventionYear` delle famiglie nuove è un anno fra 1850 e
  2035; il costo di una famiglia nuova cresce con lo stile.

## Step 2 — Piazze e spazi aperti (la richiesta esplicita) — in corso

- **Fatto ora**: effetti veri per le nove piazze: `plazaUnits(key)` in `city.ts`
  dà il peso di aura e valore (piazza di oggi 1, nuove 0,5..1,3, stili
  compresi) e `City.plazaCount()` somma i pesi degli edifici; le formule di
  approvazione (aura) e valore del terreno usano `plazaCount()` al posto del
  solo `countBuildings('plaza')`; in `traffic.ts` piazze e spazi aperti
  riducono il traffico come il parco. Test motore «piazze: peso di aura e
  valore per famiglia (piazza 1, nuove 0,5..1,3, stili compresi)». Restano le
  ricette grafiche proprie (obelisco, statua, vasche, banchi, gradoni, orti) e
  i test di posa e aura in città.
- **Grafica** (fatto): `eraPlaza` in `sprites.ts` (kit `plaza` in `ERA_KIT`, nove
  disegni distinti): piazzetta con panchina, aiuola e siepe; segno in pietra e
  accento con obelisco o statua su piedistallo, vasche e zampillo, banchi con
  tende a righe, belvedere con ringhiera, gradoni ad arco, giardino con siepe e
  aiuola, orto con sei alberi, vasca dello skate in cemento; dieci stili con
  `eraPad`. Verifica `scenecheck.js` «famiglie: piazze con obelisco, statua,
  vasche, banchi, gradoni, giardini, orti e pista (disegni distinti)» (257
  verifiche).

- Nove famiglie (`piazza_small`, `piazza_obelisk`, `piazza_fountain`,
  `piazza_market`, `plaza_belvedere`, `plaza_amphitheater`, `plaza_garden`,
  `plaza_orchard`, `plaza_skate`): taglie 1×1 (piazza piccola), 2×2 (obelisco,
  mercato, belvedere, anfiteatro, orto, skate), 3×3 (fontana monumentale,
  giardino formale).
- Numeri: costo 120..2.400, uscita 4..40, posti 0..14 (mercato e anfiteatro),
  aura 0,12..0,34, approvazione 0,05..0,18, raggio 4..8, corrente e acqua
  bassi (fontana monumentale 6 di acqua), inquinamento 0, NIMBY spento,
  invenzione 1850..1975 (skate park 1975, orto urbano 1960).
- Motore: `canPlaceBuilding` per taglia e strada; effetto aura come `plaza`
  (`DESIRABILITY` / `zoneCoverageOf`), nessuna rete nuova; demolizione
  restituisce il 25% come oggi.
- Grafica (motore dei volumi, `sprites.ts`): kit `plaza` con obelisco, statua,
  fontana a vasche, banchi del mercato, pergola, gradoni dell'anfiteatro,
  aiuole e orti; dieci stili d'epoca con `eraBody` (platea, cordolo, giunti,
  luci notturne).
- Test e verifica: motore (aura, posti, taglia, posa), `scenecheck.js`
  (sagome: obelisco, statua, vasche, banchi, gradoni), screenshot a 1× e 2,2×.

## Step 3 — Cultura e servizi civici, salute e istruzione (9 famiglie nel giro attuale) — in corso

- **Fatto ora**: le famiglie nuove contano nei servizi: `COVER_EXTRA` in
  `city.ts` — `clinic` → ospedale (0,6), `academy` → scuola (0,4) e università
  (0,5), `research_center` → università (0,5), `community_center` → biblioteca
  (0,4), parco (0,2) e stadio (0,2), `post_office` → biblioteca (0,2),
  `auditorium` → museo (0,5) e teatro (0,5), `cinema` → teatro (0,5);
  `coverageOf` somma questi pesi alla copertura di oggi, quindi istruzione,
  salute, cultura, aura e valore li sentono. Test motore «servizi nuovi:
  clinica, accademia, ricerca, cinema, auditorium e centro civico aggiungono
  copertura con peso» (573 test motore). Mancano: ricette grafiche proprie per
  cinema, auditorium, municipio, tribunale, posta, centro civico, clinica,
  ricerca, accademia (oggi usano i pittori di museo, teatro, scuola, biblioteca,
  università, ospedale) e test di copertura in città.

- `city_hall`, `courthouse`, `post_office`, `community_center`, `cinema`,
  `auditorium`, `observatory`, `botanical_garden`, `clinic`,
  `research_center`, `academy`, `nursery`.
- Regole: servizi civici con raggio 10..16 (come `police`/`library`), NIMBY su
  `courthouse` e `observatory` (0,2), valore e approvazione positivi; clinica e
  asilo con raggio 6..8 e costo basso; `research_center` e `academy` con
  istruzione alta; `cinema` e `auditorium` con approvazione e valore.
- Grafica: kit `civic_plus` (portico e timpano, insegna illuminata, cupola
  dell'osservatorio, serra del giardino botanico), riusando `eraBody` e il
  portico a colonne; dieci stili; niente sfori nel bake.

## Step 4 — Trasporti, energia e acqua (9 famiglie nel giro attuale) — in corso

- **Fatto ora**: transito pubblico — `TRANSIT_UNITS` e `transitUnits` in
  `city.ts` (`busstop` 1, `bus_terminal` 1,5, `subway` 1, `monorail_station`
  1), `City.transitBus()` e `City.transitRail()` usati per la capacità del
  transito (bus, metrò) e per la copertura dei trasporti (`bus_terminal` 0,8,
  `monorail_station` 0,6); le nuove sorgenti di corrente (`geothermal` 900,
  `hydro` 1400, `biogas` 420, `solar_tower` 700) sono già sorgenti perché
  hanno `power > 0` (la centrale elettrica parte da lì). Test motore «trasporti
  nuovi: terminal dei bus e stazione di transito contano nel transito
  pubblico». Restano: parcheggio multipiano (togliere auto alle strade),
  regole di posa (idroelettrico su fiume o lago, biogas che brucia i rifiuti)
  e ricette grafiche proprie.

- Trasporti: `parking_garage` (toglie traffico come un parcheggio, 8 posti),
  `rail_freight` (posti e traffico merci), `bus_terminal` (raccoglie le fermate
  vicine, 10 posti), `heliport` (posti e approvazione), `customs` (posti e
  traffico), `monorail_station` (solo stazione, nessun layer nuovo).
- Energia: `geothermal` (sorgente 900, inquinamento 0,3, dove c'è acqua
  termale: basta un tile d'acqua vicino), `hydro` (fiume o lago, 1.400, costo
  alto), `biogas` (brucia rifiuti e produce corrente), `battery_farm`
  (capacità di accumulo, nessun inquinamento), `solar_tower` (sorgente 700 di
  giorno, 200 di notte).
- Regole: stesse della famiglia analoga (`wind`, `coal`, `solar`, `pump`,
  `subway`), con test per ognuna: sorgente effettiva, inquinamento,
  copertura, costo in bilancio.

## Step 5 — Monumenti e attrazioni (5 famiglie nel giro attuale, categoria `gift`) — in corso

- **Fatto ora**: `MONUMENT_UNITS` e `monumentUnits` in `city.ts` (castello 1,
  torre dell'orologio 0,6, faro 0,5, monumento 0,5, giostra 0,4, stili
  compresi), `City.monumentCount()` aggiunto alle formule di aura (approvazione)
  e valore del terreno con il peso della piazza; sono nella sezione `Landmarks`
  della palette perché di categoria `gift`. Test motore «monumenti nuovi: faro,
  castello, torre dell'orologio, giostra e monumento danno aura e valore con
  peso». Restano: ricette grafiche proprie (faro con lanterna e fascio, mura e
  torri, quadrante, cabine della giostra).
- **Posa** (fatta): `canPlaceBuilding` — l'idroelettrico vuole acqua dolce
  (fiume o lago: «A hydro plant needs fresh water (river or lake)»), il faro
  vuole la costa («A lighthouse must be on the coast»); test motore «posa:
  idroelettrico vuole il fiume o il lago, faro vuole la costa; niente acqua
  dolce sui campi» (576 test verdi).

- `lighthouse` (solo costa, come `seaport`), `castle`, `clock_tower`,
  `carousel`, `monument`, `fortress`: costo 3.000..18.000, uscita 40..180,
  grande aura (0,2..0,4) e approvazione (0,08..0,2), NIMBY spento, nessun
  posto di lavoro o pochi (20..40), `landmark` vero dove serve.
- Grafica: kit `monument` (faro con lanterna e fascio, mura e torri, torre
  dell'orologio con quadrante, giostra con cabine, piedistallo e statua),
  dieci stili.

## Step 6 — Grafica: kit nuovi nel motore dei volumi

- `ERA_KIT` (`src/components/sprites.ts`): nuovi kit `plaza`, `civic_plus`,
  `energy_plus`, `monument`; ogni kit ha una ricetta sua (volumi con
  `eraBody`/`eraBlock`, accessori con `eraPad`, `cylinder`, `flagpole`,
  `parkedCar`, `containers`), non un pittore unico per tutte.
- Piazze: obelisco a guglia su piedistallo, statua a piedistallo, fontana a
  vasche con zampillo, banchi del mercato, pergola, gradoni, aiuole, orti,
  piste dello skate; notte: luci basse e lampioni accesi.
- Cultura e monumenti: insegna con bordo in luce, quadrante dell'orologio,
  lanterna del faro con fascio e faro rosso di notte, mura con torri,
  cabine della giostra.
- Budget: colori distinti e chiamate misurati per ogni kit; pixel entro i
  tetti; bake ≤ 1,5 ms per sprite e 1.890 sprite (890 × giorno e notte) con
  cache edifici misurata (se serve, si alza il tetto con misura: oggi 12M px
  per 56 sprite, gli sprite nuovi sono in coda e la LRU li scarta).

## Step 7 — Palette: sezioni, ricerca e "usati di recente"

- `src/components/CityGame.tsx`: le voci della palette nascono da liste
  esplicite (`keysOf`/`keysIn` per sezione): aggiungere le sezioni nuove
  (`Plazas & Open space`, `Culture & Services`, `Health & Education`,
  `Energy`, `Landmarks`) e le famiglie ai gruppi esistenti.
- Con 89 famiglie la palette va resa più leggibile: **sezioni pieghevoli**,
  **ricerca** per nome e categoria, una riga **"usati di recente"** (in
  `prefs.ts`, come gli override), una pastiglia per famiglia con le dieci
  d'anno sotto (come oggi: spente se non ancora inventate), conteggio delle
  voci, nessun pulsante nuovo per frame (la palette si ridisegna solo quando
  serve).
- Accessibilità e tastiera: ogni pulsante con etichetta e stato, ricerca con
  `aria-label`, frecce fra i risultati, Esc che chiude la ricerca, fuoco che
  torna alla pastiglia scelta; `uicheck.js` con i casi nuovi.

## Step 8 — Dintorni del gioco

- Effetti: `DESIRABILITY` (peso di piazze e cultura), `serviceCoverage` per i
  servizi nuovi, approvazione e valore del terreno, NIMBY, posti e traffico;
  niente nuove voci di stato se non servono (i campi esistenti bastano).
- Testi: `toolInfo.ts` (nome, descrizione, costo, capacità, raggio), advisor
  e glossario, tutorial; scenari e script (`type: 'build'` con le chiavi nuove),
  condivisione Exchange e architetto (una famiglia nuova deve passare
  `encodeBuildingShare` e la sostituzione).
- Test motore: ogni famiglia nuova nel balance, nel tipo, nel codice; posa,
  costo, capacità, effetti; salvataggio e ricarica con un codice nuovo;
  client che non conosce il codice: scarta la voce e prosegue.

## Step 9 — Test, bancos e chiusura

- Motore: codici unici 941 tipi, 89 famiglie, stili 110..999 senza buchi nei
  codici vecchi, bilancio e tipo per ogni famiglia, `inventionYear` e
  `styleYear`, posa ed effetti delle famiglie nuove.
- `scenecheck.js`: uno sprite (giorno e notte) per ognuna delle 890 famiglie ×
  stili con la stessa misura del giorno, sagome riconoscibili (obelisco,
  statua, vasche, banchi, gradoni, quadrante, lanterna, mura, cabine), nessuno
  sprite ritagliato, stessi colori a ogni bake.
- Banchi: `catalog_bench.js`, `sprite_quality.js`, `lod_bench.js`,
  `lod_scene.js`, `lod_probe.js`; pixel, chiamate, tempi e cache per 941 tipi
  (1.882 sprite): cifre prima/dopo in `docs/spec/rendering.md`.
- `npx tsc --noEmit`, `npx eslint src tests`, `run_app`, `uicheck.js`, e2e
  live 12/12; schede: `docs/spec/buildings.md`, `docs/spec/rendering.md`,
  `docs/spec/ui.md`, `docs/sc3000-analysis.md` (una revisione per step),
  README e questo piano (✅ per ogni step).

## Ordine e criteri

- Ordine: 0 ✅ → 1 ✅ → 2 (in corso) → 3 (in corso) → 4 (in corso) → 5 (in corso) → 6 → 7 → 8 → 9. Ogni giro: codice, test
  motore, `scenecheck.js`, banchi, `npx tsc --noEmit`, `npx eslint src tests`,
  `run_app`, verifica visiva, commit, push, e2e live.
- Si accetta solo se: codici unici e vecchi codici intatti; palette usabile
  (sezioni, ricerca, tastiera, `uicheck.js`); una `drawImage` per edificio a
  frame; pixel in cache entro i tetti (o tetti alzati con misura); bake ≤ 1,5 ms
  per sprite; tutto deterministico (semi da hash, niente `Math.random()`);
  nessuna regressione nei test esistenti e e2e 12/12.
- Se uno step sfora: prima si riduce il dettaglio delle famiglie nuove (una
  ricetta per gruppo, non per famiglia), poi si limitano al livello nitido,
  infine si alza il tetto con misura.

## Rischi e trappole

- **Spazio dei codici**: i codici liberi sono 32 (58..62, 73..99): 83 famiglie,
  stili fino a 939. Una famiglia in più porta il primo stile a 1000, dove
  stanno gli edifici dell'architetto: se serve, si cambia `STYLE_CODE_BASE` con
  una migrazione del blob (versione 9), non prima.
- **Salvataggi**: le famiglie nuove vanno in fondo alle chiavi (indici vecchi
  intatti); un codice nuovo in un blob letto da un client vecchio deve essere
  scartato con grazia (guardia su `CODE_BUILDING` e su `BUILDINGS_BALANCE`).
- **Palette**: 89 famiglie × 10 pastiglie = 890 pulsanti se tutte aperte: con
  sezioni pieghevoli, ricerca e "usati di recente" i nodi restano poche
  decine; la palette non deve disegnare nulla a ogni frame.
- **Cache e memoria**: gli sprite sono in coda alla LRU (cache edifici 12M px);
  il livello nitido raddoppia: misurare, non stimare.
- **Numeri**: ogni famiglia nuova deve pagarsi (costo/uscita, posti, capacità)
  senza rompere l'economia delle città esistenti: test sul bilancio e su una
  città di prova a 400 giorni prima e dopo.
- **Nomi e dati**: tutto originale, niente nomi, edifici o dati del manuale;
  testi del gioco in inglese, schede e piano in italiano.


## Stato e chiusura del giro (quello che c'è e quello che resta)

- **Fatto**: step 0 (censimento), step 1 (32 famiglie nuove, 83 famiglie,
  biogas che brucia i rifiuti a monte (0,6 dell'inceneritore, con test),
  913 tipi, codici 58..62 e 73..99, stili 110..939 con le 51 famiglie di oggi
  intatte), piazze con peso di aura e valore e traffico ridotto (step 2),
  disegni propri delle nove piazze con kit `plaza` (step 2 grafica), servizi
  nuovi nella copertura (`COVER_EXTRA`: clinica, accademia, ricerca, cinema,
  auditorium, centro civico, posta; step 3), transito pubblico per terminal
  dei bus e stazione di transito e sorgenti nuove con `power > 0` (step 4),
  monumenti nuovi con aura e valore (`MONUMENT_UNITS`; step 5), posa
  dell'idroelettrico sul fiume o lago e del faro sulla costa; voci nelle
  sezioni della palette (`Parks & Culture`, `Health`, nuova `Civic`, `Rail`,
  `Bus & Ramp`, `Air & Sea`, `Power` e `Landmarks` per categoria).
- **Numeri**: 913 tipi (83 × 11), 1.826 sprite (giorno e notte),
  0 sprite ritagliati su 913; **576 test motore** verdi; `scenecheck.js` 257
  verifiche (una in più sulle piazze); `uicheck.js` 8; e2e live 12/12 a ogni
  giro; banco: 199.249 px medi, massimo 569.800 (`nuclear_10`), bake 0,22 ms
  per sprite (0,20–0,22 a seconda del carico; il bersaglio di 220 ms per tutti
  oscilla con il rumore di misura).
- **Resta aperto**: ricette grafiche proprie per cultura, salute, trasporti,
  energia e monumenti nuovi (oggi usano i pittori delle famiglie vicine: museo,
  teatro, scuola, biblioteca, università, ospedale, arco, torre TV, ruota);
  parcheggio multipiano che toglie auto alle strade; palette con sezioni pieghevoli, ricerca e "usati di recente" (step
  7); testi e advisor (step 8); revisione finale con misure complete (step 9).
  Il tetto resta 89 famiglie con gli stili a 110 + indice × 10: altre sei
  famiglie richiedono una migrazione del blob (versione 9) o `STYLE_CODE_BASE`
  diverso.
