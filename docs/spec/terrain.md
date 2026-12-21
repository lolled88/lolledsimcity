# Terreno: editor pre-partita e in gioco, acqua superficiale, alberi giganti, città di partenza

## R — Riferimento
Terrain Editor pp. 30-32; Starter Town pp. 32-33; Real City Terrain p. 33;
Landscape pp. 44-45.

## Regole del manuale (riscritte con parole nostre)
- **Pre-partita** (prima di fondare): il terreno del lotto si può rigenerare e
  ritoccare gratis — cursori per montagne/colline, acqua e alberi, bordo e
  centro, *Re-generate*, micro-tools (*lower*, *raise*, *level*, *plant trees*,
  *create surface water*, *demolish*), *Undo* e *Accept*.
- **In gioco** (Landscape): alza/abbassa di un gradino, livella alla media dei
  vicini, pianta alberi (ricliccando diventano sequoie o palme, qui **albero
  gigante**), crea acqua superficiale (stagni, laghi, fiumi, paludi).
- **Vincoli**: non si alza/abbassa/livella con strade, edifici o strutture
  coinvolte; non si demoliscono le montagne; non si livella l'acqua; le rocce e
  le infrastrutture regionali non si toccano.
- **Costi in gioco**: 6/6/7/12 § per tile (alza/abbassa/livella/alberi), acqua
  da definire (qui 15 § per tile).
- **Città di partenza**: piante pronte (strade + zone + servizi) applicate prima
  di giocare.
- **Terreni predefiniti**: quattro mondi con opzioni e seed propri
  (arcipelago, valle, altopiano, deserto costiero).

## Codici dei tile (`T` in `terrain.ts`)
`GRASS 0`, `FOREST 1`, `ROCK 2`, `SAND 3`, `WATER 4`, `RIVER 5`, `RAIL 6`,
`HIGHWAY 7`, `SUBWAY 8`, `SNOW 9`, `TREES 10`, `GIANT_TREE 11`.

I codici stanno in un byte del blob `SC3W` v6 (RLE del terreno modificato):
nessun cambio di versione, i salvataggi vecchi restano leggibili. Il terreno
modificato entra nel blob solo se diverso da quello della regione
(`encodeCitySave`); altrimenti si rigenera dal seed.

## Numeri nostri (`BALANCE.rules.terrain`)
| Voce | Valore |
| --- | --- |
| Alza / abbassa | 6 § per tile |
| Livella | 7 § per tile |
| Pianta albero | 12 § (`T.TREES`) |
| Albero gigante | 12 § (secondo clic su `T.TREES` → `T.GIANT_TREE`) |
| Ruspa albero / albero gigante | 4 § / 6 § |
| Crea acqua | 15 § per tile (`pond`) |
| Prosciuga acqua scavata | 8 § |
| Riva di sabbia | gratis, 8 tile attorno allo stagno |

## Motore (`city.ts`, `terrain.ts`)
- `TerrainOp = 'raise' | 'lower' | 'level' | 'tree' | 'pond'`. L'op dell'acqua
  si chiama **`pond`** perché `water` è la chiave della torre dell'acqua
  (`Op` e `NON_OP_KEYWORDS`).
- `editTerrain` (privato) con `dry`: controlla senza modificare (usato da
  `terrainCheck(op,row,col)` per anteprima e costo vivo). `raise/lower/level`:
  bloccati da acqua/fiume, roccia/neve, autostrade/ferrovie regionali, spiagge,
  strade, zone, edifici, cavi e tubi. Escursione 0..10 gradini (0 = livello del
  mare, 10 = cima).
- `tree`: solo su `T.GRASS` libero → `T.TREES`; secondo clic → `T.GIANT_TREE`;
  terzo clic: «A giant tree already grows here». La strada o una zona che
  arriva sul tile toglie l'albero (anche gigante) e lo riporta a `T.GRASS`.
- `pond`: solo su terra libera senza strade, zone, edifici, cavi o tubi e non su
  roccia/neve/acqua/rotte regionali → `T.WATER` con altezza 0, tile tolto da
  `emptyLand`; gli 8 vicini di terra libera diventano `T.SAND` con altezza 0
  (riva di sabbia). Messaggi: «Water is already here», «Rock cannot be
  reshaped», «Regional routes cannot be reshaped», «Needs empty land: roads,
  zones, buildings and networks stay dry».
- Ruspa su `T.WATER`: prosciuga solo l'acqua **scavata** (non quella generata
  dalla regione, `naturalWaterAt`, cache `genWaterCache`): torna `T.GRASS`,
  altezza 0, tile di nuovo in `emptyLand`. Sui laghi e fiumi della regione:
  «Natural water cannot be drained». `T.RIVER` non si prosciuga mai.
- **Editor pre-partita**: `City.terrainDraft(op, row, col)` (`op` anche
  `'demolish'`: toglie alberi e alberi giganti, prosciuga l'acqua scavata),
  `City.terrainRegenerate(terrain)` (sostituisce il terreno della bozza),
  `City.applyStarterTown(key)` (pianta una città di partenza). Tutti e tre
  funzionano **solo con `generated === 0`** e non toccano i fondi (gratis);
  dopo il primo giorno simulato: «The city has already started».
- **`generateCityTerrain(seed, sx, sy, plotW, plotH, opts, salt)`**: parte da
  `generateTerrainArea` e applica:
  - `relief` (0–1): colline sul terreno con rumore `fbm` (solo dentro il lotto);
  - `water` (0–1): stagni dove il rumore supera la soglia, con riva di sabbia;
  - `trees` (0–1): boschi `T.FOREST` e alberi `T.TREES` sparsi;
  - `border`: `region` (fascia di bordo dell'8%, 8–40 tile, invariata: il bordo
    esterno del lotto resta quello della regione), `coast` (mare + sabbia lungo
    i lati est e sud), `bay` (baia che entra da est, larga il 22% del lato);
  - `center`: `plain`, `lake` (lago tondo con rive di sabbia), `hills` (collina
    al centro), `river` (fiume largo 3–9 tile da nord a sud);
  - `salt`: ogni *Re-generate* lo aumenta e cambia la forma; il risultato è
    deterministico per seed, lotto, opzioni e sale; con i cursori a zero e
    `region`/`plain` il terreno è **identico** a `generateTerrainArea` (dove
    c'è terra);
  - **lotto senza tile edificabili** (tutta acqua, roccia o neve, oppure solo
    rotte regionali): `hasBuildableTile(terrain)` (funzione pura esportata) è
    falso → isola tonda al centro del lotto: raggio `0,18 × lato minore`,
    bordo irregolare dal rumore `nWet`, prato in mezzo, sabbia sulla riva,
    quota 0,2, niente alberi né roccia; le rotte regionali restano intatte e
    il bordo `region` non cambia; deterministica da seed, lotto e sale e
    l'isola si crea anche con i cursori a zero;
  - autostrade e ferrovie regionali (`T.HIGHWAY`, `T.RAIL`) restano sempre
    intatte; l'acqua naturale non viene toccata.
  `cleanCityTerrain` ripara i valori rotti (numeri 0–1, bordo e centro validi).
- **`applyStarterTown`** (`starterTowns.ts`): `STARTER_TOWNS` — Hamlet,
  Crossroads, Town grid, Station square. `starterTownOps(key, w, h, year)` mette
  prima gli edifici (saltando quelli non ancora inventati nell'anno scelto), poi
  strade/viali e zone attorno al centro del lotto; `applySingle` scarta da solo
  i tile occupati (acqua, roccia, strade già presenti) quindi il terreno non
  viene mai sovrascritto (salvo togliere gli alberi sotto strade e zone).
  Gli edifici si posano sul **posto libero più vicino** al centro: se
  `canPlaceBuilding(key, row, col)` non è valido, `City.starterBuildingSpot`
  prova gli anelli attorno (raggio 1…64 tile, prima i lati dritti, limitato al
  riquadro della terra edificabile) senza coprire le strade della pianta; il
  risultato è `{ changed, placed, missing }` con le chiavi che non hanno
  trovato posto (lotto tutto d'acqua o stretto; le piante restano gratuite).
  Nel wizard, `plantStarter()` mostra il riquadro rosso con i nomi mancanti
  («Starter town planted without Coal Power Plant, School: no free land. Build
  them before you start.») e il riepilogo Confirm ha la riga «Starter town —
  Without …: no free land».
- **Autostrade regionali dritte con angoli** (`hwSegCenter`, `onHwRow`,
  `onHwCol`, `hwRowPath`, `hwColPath`): le basi sono i settori 16 e 48. Una
  regione è lunga 64 settori: `HW_RUN_W`/`HW_RUN_H` = 16 settori (4.096 tile)
  dividono l'autostrada in 4 tratti rettilinei; `HW_STEP` = 24 tile e
  `HW_SHIFTS` = `[0, 2, -1, -2, 1]` (scostamenti ciclici dal centro del
  settore, mai fuori fascia) spostano ogni tratto di 0–48 tile dalla riga (o
  colonna) di base, con due tratti consecutivi sempre diversi di almeno 24
  tile. Tra un tratto e il successivo, nelle colonne (o righe) dell'angolo
  (confine di 16 settori, ±1 tile) `onHwRow`/`onHwCol` disegnano il tratto
  perpendicolare di 3 tile che raccorda le due quote: l'angolo è un vero
  angolo di 90° (asfalto pieno nel blocco 3×3 in `iso.ts`), non uno scalino
  di un tile; dentro un settore lontano dagli angoli l'autostrada è una fascia
  di 3 tile perfettamente dritta per tutta la larghezza. `regionRoutes`
  restituisce per le autostrade tracciati vettoriali (0..1) con i punti
  esatti degli angoli (`hwRowPath`/`hwColPath`), mentre ferrovie (`railRowCenter`/
  `railColCenter`) e fiumi restano morbidi. Test: «regione: due autostrade
  orizzontali e due verticali, dritte con angoli ad arco», «autostrada
  regionale dritta nel settore: fascia di 3 tile senza scalini», «angolo
  dell'autostrada regionale: raccordo verticale e poi di nuovo dritta»,
  «autostrada regionale continua tra i settori».
- **`terrainPresets.ts`**: `TERRAIN_PRESETS` — Archipelago, Green valley,
  Highland, Coastal desert, ognuno con `RegionOptions` (0–1) e seed base di 16
  caratteri esadecimali; nel wizard regione si scelgono con un clic.

## Interfaccia
- **Landscape → Water → Create water** (palette Landscape, strumento
  `pond`): si trascina per stagni, laghi e canali; il
  cursore mostra l'anteprima **blu** con `N tiles · § costo`, oppure **rossa**
  con il motivo del divieto; **Shift** annulla il trascinamento (avviso
  «Cancelled», nessun lavoro né costo), l'etichetta dice «Release Shift to
  build».
- **Landscape → Greenery → Plant trees**: primo clic albero, secondo clic albero
  gigante; il pannello dello strumento elenca i costi dal bilancio.
- Il pannello dello strumento e la legenda dei Controls spiegano acqua, alberi
  giganti e ruspa (che prosciuga l'acqua scavata).
- **Wizard "Found city" → passo Terrain** (8 passi): mini-mappa 2D del lotto
  con i sei strumenti (Lower, Raise, Level, Trees, Water, Clear), cursori
  Relief/Water/Trees, bordo e centro, **Re-generate terrain**, **Undo** (fino a
  40 passi, pezze 3×3), **Plant starter town**, e alla conferma la città nasce
  con il terreno salvato subito (`PUT /api/cities/[id]` con blob e stato della
  bozza).
- **Wizard regione → Real city terrains**: quattro pulsanti che impostano
  opzioni e seed base.

## Casi limite
- Fondi insufficienti: alzare, abbassare, livellare, alberi, stagno e ruspa
  sono rifiutati con «Insufficient funds (N)».
- `raise/lower/level` su tile occupato, acqua, roccia, neve, spiaggia, rotta
  regionale: rifiutati con messaggio (nessun addebito).
- `pond` su tile con cavo o tubo: rifiutato; su `T.WATER`/`T.RIVER`:
  «Water is already here».
- `demolish` su acqua naturale: «Natural water cannot be drained»; su tile con
  strada, zona o edificio: «Cannot clear roads, zones or buildings here».
- Città già avviata: `terrainDraft`, `terrainRegenerate`, `applyStarterTown`
  rifiutati.
- Lotto senza tile edificabili (tutta acqua, roccia o neve): `generateCityTerrain`
  alza l'isola tonda al centro (prato e sabbia, niente alberi né roccia);
  entrando nel passo Terrain del wizard, se la bozza non ha tile edificabili
  (`hasBuildableTile` falso) il terreno si rigenera subito con
  `generateCityTerrain(..., found.terrain, 0)` e risulta modificato (isola
  nella mini-mappa e nel salvataggio). Con i cursori a zero dove c'è terra
  non nasce nessuna isola: il terreno resta quello della regione.
- Starter town in un lotto quasi tutto d'acqua o roccia: piazza quello che
  può, `placed` può essere minore; se non piazza nulla: «No room for this
  starter town». Gli edifici senza posto libero (lotto tutto d'acqua, stretto o
  con terra lontana oltre 64 tile) sono elencati in `missing` e mostrati nel
  wizard; le strade della pianta non vengono coperte dagli edifici spostati.
- Anno iniziale 1850: la città di partenza salta carbone (1900) e ogni altro
  edificio non ancora inventato; restano strade, zone e servizi senza anno.
- Lotto 4×4 settori (1024×1024 tile): la generazione e la mini-mappa scalano
  (campione ogni 2 tile, canvas 512).

## Test
`tests/engine.test.ts` (blocco «WP-02: editor del terreno, acqua, alberi
giganti e città di partenza»): stagno con riva di sabbia; divieti su strada,
zona, tubo, roccia e acqua; ruspa che prosciuga solo l'acqua scavata (lago
naturale protetto); albero → albero gigante → ruspa e strada; albero gigante
salvato e ricaricato; alza/abbassa/livella bloccati da strada, zona, parco e
tubo (`terrainCheck` non modifica); editor pre-partita gratis e bloccato dopo
l'avvio; `generateCityTerrain` con i cursori a zero identico alla regione,
cursori acqua/alberi, bordo `region` invariato all'esterno, costa e baia, lago
e colline e fiume al centro, sale e determinismo, rotte regionali intatte,
`cleanCityTerrain`; lotti senza terra (un lotto tutto d'acqua di Archipelago
riceve l'isola edificabile al centro, deterministica, bordo della regione
intatto, strada, zona R, centrale e torre dell'acqua con crescita dopo 60
giorni; gli altri terreni predefiniti; cursori a zero dove c'è terra, nessuna
isola); città di partenza (terreno e fondi intatti, carbone nel
1850 assente e nel 2000 presente, tutte le piante, dopo l'avvio rifiutata;
edifici su terra libera vicino al centro su 12 lotti veri dei quattro terreni
con `missing` vuoto; su un lotto stretto di 6×6 tile in mezzo all'acqua
scuola e parco sono elencati in `missing`);
terreni predefiniti (opzioni valide, seed esadecimali, `encodeRegionSeed`).
`scratchpad/scenecheck.js`: albero gigante (tronco e chioma a tre piani), tile
d'acqua in blu, anteprima blu con costo vivo, anteprima rossa con motivo del
divieto.


Il banco del gameplay in quarta tornata (`tests/engine.test.ts`): «gameplay:
blackout, capacità dell'acqua e lotti senza terra» (lotto tutto d'acqua di
Archipelago: isola, strada, zone, centrale e torre, popolazione dopo 60 giorni)
e «gameplay: città di partenza su lotti veri» (12 lotti dei quattro terreni ×
4 piante = 48 città: `missing` vuoto e tutti gli edifici attesi; 10 lotti su 12
crescono in 120 giorni con Town grid).
