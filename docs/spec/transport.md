# Trasporti: strade, ponti, gallerie, treni, metro, bus, porto e aereo

## R — Riferimento
Build Transportation pp. 48-50; Transportation Dept pp. 93-96; Main toolbar
pp. 43-44.

## Regole del manuale (riscritte con parole nostre)
- Varianti: **street** (stretta, economica), **road**, **avenue** (viale con
  spartitraffico alberato), **highway** (superstrada veloce), **railtrack**
  (binario), **subway** (metropolitana sotterranea, WP-03).
- Ogni tratto si paga a tile; i **ponti** si costruiscono solo su acqua (dritti,
  da riva a riva, con la terraferma ai due capi) e costano di più; le **gallerie**
  passano sotto roccia/neve (arco di pietra agli imbocchi) e si pagano a tile.
- Le **strade costruite si collegano alle superstrade/ferrovie regionali**;
  queste ultime non si distruggono né si costruiscono sopra.
- **Autostrade regionali dritte**: ogni autostrada regionale è una fascia di
  3 tile che segue una riga (o una colonna) di tile; cambia quota solo ai
  confini di 16 settori con un angolo di 90° e un tratto verticale (o
  orizzontale) di 3 tile che raccorda i due tratti. Dentro un settore
  l'autostrada è quindi perfettamente dritta, senza scalini di un tile; il
  contorno del lotto reso nel gioco è un blocco di asfalto pieno all'angolo.
  Vedi `terrain.md` per la formula e i test.
- Le zone hanno bisogno di una **strada di accesso** (street/road/avenue) entro
  3 tile, non della superstrada.
- **Trasporti pubblici** (WP-03): fermata bus lungo la strada, stazione metro
  su binario metro, raccordo metro-rotaia, stazione treni su rotaia; riducono
  il traffico e l'inquinamento.
- **Manutenzione** (WP-03): le strade si usurano, la capacità cala e il budget
  trasporti (knob 3) la mantiene; sotto budget arrivano gli scioperi.

## Numeri nostri (`BALANCE.roads`, `BALANCE.transport`)
| Variante | Costo | Ponte | Galleria | Capacità | Manutenzione/tile | Usura |
| --- | --- | --- | --- | --- | --- | --- |
| street | 6 | 15 | 18 | 5 | 0,2 | 30 anni |
| road | 10 | 25 | 30 | 10 | 0,4 | 25 anni |
| avenue | 25 | 45 | 75 | 30 | 1,2 | 20 anni |
| highway | 40 | 70 | 120 | 60 | 2,5 | 15 anni |
| railtrack | 15 | 22 | 45 | 12 | 0,8 | 20 anni |
| subway (layer) | 20 | — | — | — | 0,6 | — |

Usura e manutenzione: la manutenzione oraria per tile e `upkeep / 4` (4 giorni
per mese), moltiplicata per il budget Trasporti `k(3) = 0,4 + knob 3 / 100 × 1,2`.

| Edificio | Anno | Costo | Manutenzione | Energia | Posti | Note |
| --- | --- | --- | --- | --- | --- | --- |
| Train Station | — | 2.200 | 70 | −5 | 120 (+45 pendolari esterni) | porta domanda residenziale |
| Subway Station | 1912 | 3.000 | 90 | −10 | 80 | raggio 44; vuole un binario accanto; capacità traffico +1.800, −inquinamento auto |
| Bus Stop | — | 150 | 12 | 0 | 0 | raggio 10, capacità 150 (`BALANCE.transit.busCapacity`); vuole una strada (street/road/avenue) accanto |
| Subway-to-Rail | — | 900 | 30 | −4 | 10 | vuole una rotaia e un binario metro accanto |
| On-Ramp | — | 300 | 20 | 0 | 0 | angolo tra superstrada e strada (o superstrada e superstrada) |
| Seaport | — | 6.000 | 180 | −20 | 300 | su acqua; +0,06 domanda I per porto (max 0,25); ordinanza 29 (Port Regulation): × (1 + 0,25 × knob 29 / 100) |
| Airport | 1915 | 15.000 | 450 | −40 | 500 | +0,05 domanda C per aeroporto (max 0,25), inquinamento 0,5; ordinanza 30 (Aviation Regulation): × (1 + 0,25 × knob 30 / 100) |

Capacità traffico: `200 + somma capacità strade × usura + 150 × fermate bus +
1.800 × stazioni metro + 400 × stazioni treni` (i mezzi pubblici valgono 0
durante lo sciopero). Auto: `(min(lavoro, posti) × 0,6 + popolazione × 0,15 +
posti I × 0,1) × (1 − quota mezzi × 0,5)`; traffico = auto / max(160, capacità)
× (1 − 0,15 × knob 20 / 100) (ordinanza 20, Traffic Regulation).

## Casi limite
- Fondi insufficienti: l'opera è rifiutata con «Insufficient funds (N)»;
  il trascinamento posa solo i tratti che il tesoro copre e l'anteprima dice
  «Not enough funds · need § M more».
- Ponte non dritto o senza terra ai capi: rifiutato («A bridge must be straight
  and join land on both sides»).
- Galleria: solo su roccia/neve; serve un tile d'ingresso libero o già strada;
  il binario non entra in una galleria occupata.
- Linea elettrica su strada: vietata (rimuovere prima il cavo); le strade
  costruite non si posano sopra una linea.
- Superstrada/ferrovia regionale: ruspa, zona, alzare/abbassare/livellare ed
  edifici rifiutati; `roadStep` e `hasRoadAccess` le riconoscono.
- Ponte su fiume/lago regionale: valido solo sull'acqua interna al lotto.
- Porto e pompa: richiedono acqua entro 2 tile (e la terra per il porto).
- Stazione metro senza binario accanto: «A subway station needs a subway rail
  beside it»; raccordo senza rotaia o senza binario: «A subway-to-rail link
  needs a rail track and a subway rail beside it»; fermata bus senza strada:
  «A bus stop needs a street, road or avenue beside it»; on-ramp senza angolo:
  «An on-ramp needs a highway on one side and a road on a perpendicular side».
- Binario metro già presente: nessun cambio (come le reti); ruspa sul tile vuoto
  toglie il binario, sotto strada/edificio resta.
- Blob v6 (senza metropolitana) letto ancora: `subway` assente; nuovo blob v7
  con bit 5 e layer RLE.

## Test
`tests/engine.test.ts`: «varianti: costi e codici di street, road, avenue,
highway e railtrack», «varianti: capacità di traffico crescenti», «varianti: i
binari sull'acqua sono un ponte solo da riva a riva», «varianti: la superstrada
non dà accesso diretto alle zone», «varianti: il viale ha più capacità e meno
traffico della strada», «ponti: ponte dritto costruito da riva a riva», «ponti:
anche i binari attraversano l'acqua su un ponte», «ponti: impalcato alla quota
della riva più alta», «rampe: la strada sale alla quota della strada vicina più
alta», «gallerie: la strada passa sotto la montagna a tunnel», «gallerie: anche i
binari passano sotto la montagna», «regione: l'autostrada regionale non si
distrugge», «regione: la strada si collega all'autostrada regionale», «strutture:
la stazione ferroviaria porta pendolari e alza la domanda residenziale»,
«strutture: porto e stazione di pompaggio consumano energia», «strutture:
l'aeroporto alza la domanda commerciale», «strutture: il porto alza la domanda
industriale», «bilancio: strade, viali e superstrade hanno capacità, costo e
manutenzione crescenti»; con le ordinanze (WP-11): «ordinanze: ognuna delle 19
cambia una statistica oltre a costo e incasso (0% contro 100%)» (29 porto:
domanda I +0,015; 30 aeroporto: domanda C +0,0125) e «ordinanza 20:
regolazione del traffico abbassa il traffico» (19 → 16).
`scratchpad/scenecheck.js`: incroci, curve, ponti, gallerie, portali, corsie.


## WP-03 — Trasporti pubblici, metropolitana, ponti sospesi, usura e scioperi

### Metropolitana (layer sotterraneo `subway`)
- `City.subway` (`Uint8Array`, 1 = binario) è un layer indipendente dalla
  superficie, come `pipes` e `wires`: si posa con lo strumento **Lay Subway
  Rail** (op `subwayrail`, 20 § per tile da `BALANCE.subway.cost`) sotto strade,
  zone, edifici, acqua e terreno; `SUBWAY_INFO` descrive lo strumento.
- `canPlaceBuilding`: **Subway Station** (`subway`, 2×2, raggio 44) vuole un
  binario metro adiacente al blocco; **Subway-to-Rail** (`subway_rail`, 1×1)
  vuole sia una rotaia (`roadKindAt === 'railtrack'`, anche regionale) sia un
  binario metro adiacenti. La vecchia regola della stazione «edificio normale»
  non vale più: senza binario la stazione è rifiutata.
- Codec **v7**: nuovo flag `F_SUBWAY = 32` (bit 5) con RLE del layer dopo le
  linee elettriche; `encodeCity(..., width, height, subway)`, `decodeCity`
  restituisce `subway`; i blob v2–v6 restano leggibili (senza layer).
  `encodeCitySave`/`decodeCitySave` passano il layer.
- Ruspa: sul tile vuoto toglie prima tubo, poi linea, poi binario (4 §); sotto
  strada o edificio il binario resta.

### Fermata bus, on-ramp e mezzi pubblici
- **Bus Stop** (`busstop`, 1×1, 150 §, raggio 10): vuole una strada di
  accesso (street, road o avenue) adiacente al tile.
- **On-Ramp** (`onramp`, 1×1, 300 §): angolo con una superstrada di lato
  (`roadKindAt === 'highway'`, anche regionale `T.HIGHWAY`) e una strada o
  superstrada perpendicolare (`onRampCorner`, lato su/giù + lato destra/sinistra).
- `City.transitInfo()`: copertura `zoneCoverageOf` di fermate bus, stazioni
  metro e stazioni treni sulle zone; `quota = min(0,6; 0,35 × bus + 0,5 × metro
  + 0,3 × treni)`; con `knob 3 < 20` (`BALANCE.transit.strikeBudget`) scatta
  lo **sciopero**: quota 0, capacita dei mezzi 0, dialogo `transport_strike`
  ogni 200 giorni (a `generated % 200 === 100`).
- Traffico: capacita `200 + strade × usura + 150 × fermate + 1.800 × stazioni
  metro + 400 × stazioni treni`; auto ridotte del `quota × 0,5`; inquinamento
  `− quota × 0,04` (oltre al traffico ridotto). Spese: manutenzione di strade
  (`upkeep / 4` per tile), treni, metro, fermate, raccordo e rampe, tutto
  moltiplicato per `k(3)`.

### Ponti: causeway e sospeso
- `City.bridgeInfo(i)`: per un tile di strada sull'acqua restituisce `span`
  (lunghezza del tratto dritto in tile), `pos`, `first`/`last` e `kind`:
  `causeway` fino a 8 tile d'acqua (`BALANCE.transit.suspendedSpan`), `suspended`
  oltre. `bridgeOk` resta invariato (dritto, terra ai due capi, max 64 tile).
- Rendering (`iso.ts`): il causeway tiene i piloni bassi ogni due tile; il
  sospeso ha torri (due pali con traversa, 44 px) all'inizio e alla fine del
  tratto, tiranti verso l'interno e cavi bassi lungo i lati dell'impalcato.

### Usura e buche
- `City.roadWear()` (`1 → 0,55`): scende con gli anni (`generated / 365 / 50`)
  e con il budget trasporti basso (`0,35 + (1 − budget) × 0,35`); moltiplica la
  capacita delle strade.
- `City.roadHoleAt(i)`: buca deterministica per tile e periodo (60 giorni) con
  probabilita `(1 − usura) / (1 − 0,55) × 0,5`; `iso.ts` disegna una macchia
  scura sul tile.

### Rendering e interfaccia
- Sprite nuovi (`sprites.ts`): `drawBusStop` (pensilina blu, cartello
  arancione), `drawSubwayLink` (binario in superficie, scala, cartello viola),
  `drawOnRamp` (corsia inclinata, linea gialla, guardrail, pilastri).
- Vista sotterranea: binari della metropolitana viola (`rgba(214, 168, 255,
  0.98)`) con alone e nodi `#d6a8ff`; stazioni metro e raccordo con alone
  viola del raggio reale (44 tile). L'anteprima del binario in posa e viola
  (`ghostKind: 'subway'`). Si apre da sola con lo strumento Lay Subway Rail
  (come il tubo dell'acqua) e la legenda ha la voce *Subway rail*.
- `anim.ts`: bus (kind 2) in giro sulle strade quando ci sono fermate
  (`busShare = min(0,35; 0,08 + 0,02 × fermate)`, 0 durante lo sciopero).
- `CityGame.tsx`: palette Transport in cinque sezioni — **Roads**, **Rail**
  (Rail Track, Train Station), **Subway** (Lay Subway Rail, Subway Station,
  Subway-to-Rail), **Bus & Ramp** (Bus Stop, On-Ramp), **Air & Sea** (Airport,
  Seaport). Dettagli dello strumento con costi dal bilancio, guida viva
  dell'anticipo (blu con costo, rossa con motivo), `describeTile` mostra
  «Subway rail (underground layer)»; dialogo `transport_strike` in
  `DIALOG_TEXT`; riga Controls su palette Transport e Transit.
- `City.apply` ora distingue gli edifici nella deduplica (`build:key:row:col`),
  così più edifici dello stesso tipo si possono piazzare in una sola chiamata.

### Test
`tests/engine.test.ts` (blocco «WP-03: trasporti pubblici, metropolitana, ponti
e usura»): binario a 20 § per tile; convivenza con strada, tubo e linea; ruspa
del binario libero e non sotto la strada; stazione metro e raccordo metro-rotaia
con i loro requisiti; codec v7 con bit 5 e vecchi blob; salvataggio e ricarica
di binario e stazioni; on-ramp su strada/superstrada, superstrada/superstrada e
superstrada regionale; fermata bus (150 §, vuole la strada); mezzi pubblici che
coprono le zone e riducono traffico, inquinamento e aumentano le spese; sciopero
con budget basso (dialogo `transport_strike`, traffico che risale, spese
minori); usura che cresce con gli anni e il budget basso con buche; causeway e
sospeso (span 6 e 12, primo/ultimo, costo impalcato, salvataggio).
In punto 9 (terza tornata gameplay): «fermata bus: capacità 150 nel catalogo
e nella formula del traffico» (catalogo e `BALANCE.transit.busCapacity`
uguali) e «ponti: l'impalcato di un ponte di un tile segue anche la riva
sotto» (`City.roadStep` guarda tutti e quattro i vicini).
`scratchpad/scenecheck.js`: ponte sospeso con torri e cavi; sprite di fermata
bus e on-ramp; vista sotterranea con binario viola e alone della stazione;
anteprima viola del binario in posa.
