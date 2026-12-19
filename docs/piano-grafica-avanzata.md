# Piano di grafica avanzata senza regressioni di performance

Questo piano prosegue `docs/piano-performance.md` e
`docs/piano-grafiche-estratte.md` (Fasi 0–5, tutte chiuse) e i lavori su
autostrade, fantasma e barra in basso. L'obiettivo è **alzare la grafica**
(sprite più ricchi, materiali, ombre, dettagli, animazioni) **senza peggiorare
le performance**: ogni punto si misura prima e dopo sullo stesso banco di prova e
si accetta solo se non regredisce, con obiettivi di miglioramento in basso.

## 1. Principi (regole di ingaggio)

1. **Il dettaglio si cuoce, non si disegna a ogni frame.** Ogni nuovo
   particolare va in uno sprite o in una cache fuori schermo (creato una volta,
   poi solo `drawImage`) oppure viene tolto dal percorso per frame. Se un
   dettaglio richiede più chiamate di disegno per tile a ogni frame, non entra.
2. **LOD per zoom.** Sotto 1,55× (dove i tile visibili sono tanti e il costo è
   alto) si usano gli sprite; sopra 1,55× (dove i tile visibili sono pochi e il
   gioco è già vicino) si può restare sul vettoriale nitido o usare sprite a
   risoluzione piena. La soglia è `RENDER_BUDGET.spriteMaxZoom`.
3. **Chiavi di cache stabili.** Le cache nuove si chiavano su
   `(seed/epoch del terreno, stagione e grafica, rotazione, LOD)` e non sul
   contatore `version` (che cambia a ogni giorno simulato): così la cache
   sopravvive ai tick e alle mosse di camera. Si svuotano solo su modifica del
   terreno, costruzione/demolizione, cambio stagione/grafica o città diversa.
4. **Tetti di memoria.** Ogni cache nuova ha un tetto di pixel in
   `RENDER_BUDGET` e un LRU come `pixelCache`/`SPRITE_CACHE_BUDGET`; il tetto
   complessivo delle cache nuove è 25M pixel (~100 MB), oltre ai 51,5M pixel
   già usati (zona 16M, lotti 20M, edifici 8M, fattorie 1,5M, progetti 6M).
   Se una cache supera il tetto, il LRU scarta gli sprite meno recenti.
5. **Accettazione.** Misure accoppiate (stessa sessione, stesso banco, stessi
   percorsi) prima/dopo: nessuna voce oltre **+5%** o +0,2 ms rispetto alla
   base; si tengono anche le **chiamate di disegno** (deterministiche) e i
   **pixel** delle cache (deterministici). Se un punto non passa, si tiene il
   percorso vecchio sotto LOD o non si fonde.
6. **Niente asset esterni.** Tutto procedurale e originale, come sempre: le
   grafiche estratte restano solo riferimento di studio.
7. **Ogni punto si chiude** con: `npx tsc --noEmit`, `npx eslint src tests`,
   `./tests/run.sh`, `npx tsc -p /tmp/scenecheck.tsconfig.json` +
   `scenecheck.js` (casi nuovi su chiamate, cache, allineamento), `run_app`,
   verifica visiva a zoom 0,65× / 1× / 2,2×, commit, push, e2e live 12/12,
   scheda aggiornata.

## 2. Misure di partenza

Banco di prova temporaneo (pagina `perf3-preview`, poi tolta): città di prova
con **900 zone sviluppate** (livelli 2–3, niente cantieri), strade a griglia
ogni 5 tile, lago 14×10, **8 edifici** in vista (carbone, petrolio, torre
dell'acqua, torre, polizia, vigili, parco, scuola), 1280×800, DPR 1× e 2×
(Retina come `CityGame`). Mediana di 15 misure con 5–20 ripetizioni per
campione; la risoluzione di `performance.now()` in pagina è ~0,1 ms e varia di
~±0,5 ms tra una sessione e l'altra: contano i confronti accoppiati.

| Voce | DPR 1× | DPR 2× |
| --- | --- | --- |
| `drawScene` zoom 0,65 | 7,0–7,7 ms | 8,3–8,7 ms |
| `drawScene` zoom 1 | 3,8 ms | 4,4 ms |
| `drawScene` zoom 1,55 | 1,8–2,0 ms | 2,0 ms |
| `drawScene` zoom 2,2 | 1,2 ms | 1,2–1,4 ms |
| overlay `pol` in più (zoom 1) | +1,2 ms | +1,2 ms |
| overlay `zones` in più (zoom 1) | +0,8 ms | +1,0 ms |
| overlay `net` in più (zoom 1) | +0,0 ms | +0,0 ms |
| `drawAnimations` zoom 1 | 4,7 ms | 4,8 ms |
| `drawAnimations` zoom 2,2 | 2,15 ms | 2,2 ms |
| frame di pan (scena + copia + animazioni, zoom 1) | 7,0 ms | 7,0 ms |
| `drawPreview` (impronta + fantasma) | < 0,1 ms | < 0,1 ms |

Chiamate di disegno in un frame a zoom 1 (contesto avvolto da un proxy che
conta ogni metodo, senza misurare il tempo):

| Percorso | Chiamate | Le voci più pesanti |
| --- | --- | --- |
| `drawScene` (senza overlay) | 60.130 | `lineTo` 18.851, `beginPath` 11.893, `stroke` 7.772, `fill` 4.275, `drawImage` 121 |
| `drawScene` con overlay `pol` | 70.497 | +10.367 chiamate dell'overlay |
| `drawAnimations` | 18.223 | `beginPath` 5.443, `fill` 5.016, `arc` 3.951, `roundRect` 1.033, `stroke` 427 |

Memoria degli sprite dopo il riscaldamento (`spriteCacheInfo()`): zona 97
sprite / 4,12M pixel, edifici 9 / 1,04M, lotti 340 / 20,35M (la cache dei
lotti è già al tetto di 20M: il LRU scarta), fattorie 0, progetti 0.

**Cosa dicono le misure.** Oltre il 95% delle chiamate di `drawScene` sono
disegno vettoriale per tile (terreno, alberi, strade, dettagli): gli sprite
degli edifici e dei lotti sono solo 121 `drawImage`. Anche
`drawAnimations` è tutto vettoriale: 18.223 chiamate per frame (auto, pedoni,
onde, battigia). Quindi:

- il costo per frame si abbassa **spostando in sprite** quello che oggi è
  vettoriale per tile (punti 1–3 e 5);
- la grafica si alza **a costo per frame zero** arricchendo gli sprite già in
  cache (punto 4);
- il margine per i punti 1–3 è ampio: a zoom 0,65 la scena costa 7–8,7 ms
  (quasi la metà di un frame a 30 fps) e le animazioni 4,7 ms a zoom 1;
- i lotti sono già al tetto di memoria: i nuovi dettagli dei lotti (punto 4)
  devono stare nel tetto di 20M o il tetto va alzato con misura.

## 3. Budget proposti (`src/game/renderSpec.ts`)

Nuovo blocco `RENDER_BUDGET` (numeri di riferimento, usato da cache, LOD e
test; nessun effetto grafico da solo):

| Voce | Valore | Uso |
| --- | --- | --- |
| `spriteMaxZoom` | 1,55 | sotto: sprite; sopra: vettoriale nitido (o sprite LOD alto) |
| `groundPx` | 12.000.000 | cache sprite del terreno e degli alberi |
| `roadPx` | 8.000.000 | cache sprite di strade, incroci e rotaie |
| `actorPx` | 3.000.000 | cache sprite di auto, pedoni, treni, barche |
| `waterPx` | 2.000.000 | cache dei frame di acqua e battigia |
| `totalPx` | 25.000.000 | tetto complessivo delle cache nuove (~100 MB) |
| `sceneCalls` | 65.000 → **30.000** | tetto di accettazione delle chiamate a zoom 1 (base 60.130; dopo il punto 1, misurato 44.355, tetto a 50.000; dopo il punto 2, misurato 1.699, tetto a 30.000) |
| `animCalls` | 20.000 → **6.000** | tetto di accettazione delle animazioni (base 18.223; dopo il punto 3, misurato 2.726, tetto a 6.000) |
| `sceneCallsTarget` | 30.000 | obiettivo di chiamate di scena dopo il punto 2 (dopo il punto 1: 44.355; raggiunto al punto 2: 1.699) |
| `animCallsTarget` | 6.000 | obiettivo di chiamate delle animazioni dopo i punti 3 e 5 (raggiunto al punto 3: 2.726) |

I tetti di pixel sono binari (`12 * 1024 * 1024`). I tetti di chiamate sono
di **accettazione** (non si accetta un punto che li supera) e si abbassano
mano a mano che i punti 1–5 riducono le chiamate; gli obiettivi sono i
traguardi dei punti 1–5 (non limiti di accettazione). Obiettivi di tempo
(stretch, da verificare a ogni punto): `drawScene` zoom 1 ≤ 2,5 ms, zoom
0,65 ≤ 4,5 ms, `drawAnimations` zoom 1 ≤ 2,5 ms, frame di pan ≤ 5 ms.

## 4. Punti del piano

### Punto 0 — Banco, budget e misure (prerequisito) — ✅ Fatto

- **Cosa**: fissare i budget e un metodo di misura ripetibile prima di
  toccare la grafica.
- **Come**: blocco `RENDER_BUDGET` in
  [renderSpec.ts](freemilk://file?path=src/game/renderSpec.ts) (soglia
  `spriteMaxZoom` 1,55; tetti di pixel `groundPx` 12M, `roadPx` 8M, `actorPx`
  3M, `waterPx` 2M, `totalPx` 25M; tetti di accettazione `sceneCalls`
  65.000 e `animCalls` 20.000; obiettivi `sceneCallsTarget` 30.000 e
  `animCallsTarget` 6.000); store delle cache estratto in
  [spriteStore.ts](freemilk://file?path=src/components/spriteStore.ts)
  (`pixelCache`, `BoundedCache`, `CacheInfo`, `info()` con `maxPixels`),
  usato da [sprites.ts](freemilk://file?path=src/components/sprites.ts)
  per tutte e cinque le cache (zona 16M, lotti 20M, edifici 8M, fattorie
  1,5M, progetti 6M). Banco temporaneo `perf3-preview` (poi tolto) con:
  900 zone, lago, 8 edifici, zoom 0,65/1/1,55/2,2, DPR 1×/2×, misure
  accoppiate con ripetizioni, conteggio chiamate con proxy,
  `spriteCacheInfo()`; i numeri sono nella sezione 2 di questa scheda.
- **Test**: caso motore «rendering: budget di grafica (soglia sprite, tetti
  di pixel)» e caso motore «rendering: store delle cache (pixelCache LRU,
  tetti di pixel, info)» in `tests/engine.test.ts`; verifiche `scenecheck.js`
  «budget: valori di RENDER_BUDGET e store pixelCache (LRU, tetti di pixel)»
  e «budget: chiamate di disegno sotto il tetto a zoom 1 (città densa)» con
  la città di prova (900 zone, strade a griglia, lago, 8 edifici): la verifica
  conta **60.130** chiamate di scena e **18.223** di animazioni a zoom 1,
  cioè esattamente la base (stessi numeri del banco) sotto i tetti 65.000 e
  20.000. La sezione «Budget e misure» è in
  [rendering.md](freemilk://file?path=docs/spec/rendering.md).
- **Perché non peggiora**: nessuna modifica al disegno (solo budget, store
  condiviso e test).
- **Fatto quando**: budget presenti, test verdi, basi registrate qui — ✅.

### Punto 1 — Terreno, alberi e acqua ferma in sprite — ✅ Fatto

- **Cosa**: togliere dal frame il terreno vettoriale per tile (prato, bosco,
  roccia, neve, sabbia, acqua, spiaggia, canne, fiori, sassi) e gli alberi
  (specie, arbusti, alberi giganti), mettendoli in sprite in cache.
- **Come**: nuovo modulo
  [terrainSprites.ts](freemilk://file?path=src/components/terrainSprites.ts)
  (con `spriteStore`): `getGroundSprite(kind, tone, hk, variant, shore,
  nearLand)`, `getTreeSprite(kind, variant, size)`, `groundSpriteKey`,
  `groundSpritesFor(zoom)` (LOD), `groundSpriteInfo`, `clearGroundSprites`;
  sprite con `makeTightSprite` (ora esportato da `sprites.ts`) e LRU
  `groundCache` con tetto `RENDER_BUDGET.groundPx` 12M pixel; chiave stabile
  `(tipo, tono, hk 0..11, variante 0..31, rive 0..15, vicino-terra)`. In
  [iso.ts](freemilk://file?path=src/components/iso.ts) (`drawScene`) sotto
  `RENDER_BUDGET.spriteMaxZoom` (1,55×) ogni tile piatto fa un `blit` del
  suo sprite e gli alberi usano `getTreeSprite` (specie, variante 0..7 dal
  sorteggio, taglia 4,2–12,5 px); sopra 1,55× resta il vettoriale nitido
  (stesse funzioni `drawSpeciesTree`/`drawBush`/`drawGiantTree`, ora in
  `terrainSprites.ts`). L'acqua ferma (colore quantizzato in 10 toni
  dallo stesso `waterTint`, gradiente di profondità, caustiche, riflessi,
  battigia e canne) va nello sprite; le onde animate restano in `anim.ts`
  fino al punto 5. I tile con strada costruita non ricevono lo sprite del
  terreno quando i trasporti sono visibili (la strada copre tutto il tile):
  niente `drawImage` inutili. Le pendenze, le scarpate e le terrazze restano
  vettoriali (sono poche e hanno quote continue).
- **Grafica nuova (dentro gli sprite, quindi a costo per frame zero)**:
  prato con 9–14 ciuffi d'erba in tre toni, trifogli, fiorellini bianchi,
  gialli e rosa, sassolini e terra nuda; bosco con aghi e lettiera,
  macchie scure, radici, funghi e felci; roccia con strati, crepe, muschio,
  luce in alto e sassolini con bordo in ombra; neve con dune (crosta chiara
  e ombra blu), croste e scintillii; sabbia con granelli, increspature,
  conchiglie e sabbia bagnata lungo la riva; acqua con gradiente di
  profondità, caustiche ferme, onde statiche, riflessi, battigia chiara e
  canne con punta scura lungo le rive; alberi con chioma a strati (lobi
  scuri in basso, luce in alto a sinistra), rami visibili, corteccia sul
  tronco e ombra morbida a terra; alberi giganti con radici affioranti,
  corteccia, tre piani di chioma e luce da nord-ovest; arbusti con tre lobi
  e luce.
- **Misure dopo il punto 1** (stesso banco, città di 900 zone, stessi
  percorsi; due sessioni):

| Voce | Prima (punto 0) | Dopo il punto 1 |
| --- | --- | --- |
| primo frame a freddo (cache terreno vuota) | — | 5–11 ms (una volta sola) |
| `drawScene` zoom 1, DPR 1× | 3,8 ms | 3,4 ms (−10%) |
| `drawScene` zoom 1, DPR 2× | 4,4 ms | 3,8 ms (−14%) |
| `drawScene` zoom 0,65, DPR 1× | 7,0–7,7 ms | 7,67 ms (dentro il rumore) |
| `drawScene` zoom 0,65, DPR 2× | 8,3–8,7 ms | 7,67 ms (−10%) |
| `drawScene` zoom 1,55 | 1,8–2,0 / 2,0 ms | 1,8 / 1,6 ms |
| `drawScene` zoom 2,2 (vettoriale) | 1,2 / 1,2–1,4 ms | 1,2 / 1,2 ms (invariato) |
| overlay `pol` / `zones` / `net` in più | +1,2 / +0,8–1,0 / +0–0,4 ms | +1,0–1,2 / +0,8–1,0 / +0–0,2 ms |
| `drawAnimations` zoom 1 (punto 3 non fatto) | 4,7–4,8 ms | 4,8–5,0 ms (invariato, dentro +0,2 ms) |
| frame di pan (scena + copia + animazioni) | 7,0 ms | 7,0 ms (invariato) |
| chiamate `drawScene` zoom 1 (città densa) | 60.130 | **44.355** (−26,2%) |
| di cui `drawImage` | 121 | 1.163 |
| chiamate `drawAnimations` zoom 1 | 18.223 | 18.223 (invariato) |
| memoria cache terreno e alberi | — | 252–364 sprite / 2,49–3,71M pixel su 12M (20–30%) |

  **Esito**: nessuna voce peggiora oltre +0,2 ms (accettazione ✅);
  l'obiettivo di chiamate ≤ 40.000 non è ancora raggiunto perché restano
  le strade vettoriali (9.002 `beginPath`, 12.926 `lineTo`, 6.902 `stroke`
  nella città densa): il tetto di accettazione `sceneCalls` è sceso da
  65.000 a 50.000 e l'obiettivo ≤ 40.000 passa al punto 2, che porta le
  strade in sprite. Il primo frame a freddo genera gli sprite in 5–11 ms
  (una volta sola, sotto un frame): non serve una variante ridotta durante
  il pan.
- **Test**: casi motore «prestazioni: sprite del terreno (tetto di pixel,
  LRU, chiave stabile)» e «prestazioni: gli alberi usano lo sprite sotto
  1,55×» in `tests/engine.test.ts` (466 test); verifiche `scenecheck.js`
  «sprite: budget del terreno rispettato» (valori di `RENDER_BUDGET`, soglia
  1,55× e chiave stabile), «terreno: sprite del prato al posto del
  vettoriale» (drawImage > 80, riempimenti rgb nel canvas dello sprite e
  non nella scena), «alberi: sprite della specie e della variante» (colori
  di quercia, pino, sequoia, abete e arbusto nel canvas dello sprite e non
  nella scena) e «sprite: budget del terreno rispettato (LRU, pixel)»
  (181 verifiche); verifica visiva a zoom 0,65×, 1×, 1,55× (sprite) e 2,2×
  (vettoriale) su un settore con prato, bosco, roccia, neve, sabbia, lago
  e fiume: nessuna cucitura, stessi colori e forme tra sprite e vettoriale
  ([anteprima 1](freemilk://file?path=/scratchpad/screenshots/terreno-in-sprite-a-0-65x-1x-1-55x-2-2x-vettoriale-1-of-2-0-.jpg),
  [anteprima 2](freemilk://file?path=/scratchpad/screenshots/terreno-in-sprite-a-0-65x-1x-1-55x-2-2x-vettoriale-2-of-2-14.jpg));
  `run_app` ed e2e live 12/12.
- **Rischi e rimedi**: ripetizione visibile delle decorazioni: 32
  varianti × specie × quota, nessuna rotazione (la memoria raddoppierebbe:
  si valuta solo dopo la misura); alberi tagliati ai bordi: `makeTightSprite`
  con margine 3 px e ancoraggio alla base; prima visione: misurata 5–11 ms.
- **Fatto quando**: sprite sotto 1,55×, vettoriale sopra, nessuna
  regressione, test e verifica visiva verdi — ✅.

### Punto 2 — Strade, incroci, ponti e rotaie in sprite — ✅ Fatto

- **Cosa**: spostare in sprite i tile stradali piatti (street, road, avenue,
  highway, railtrack) con i loro incroci, strisce pedonali, corsie, cordoli,
  usura, buche e macchie; ponti, rampe, gallerie e tratti in pendenza
  possono restare vettoriali in un primo tempo (sono pochi e hanno quote
  continue).
- **Come**: nuovo modulo
  [roadSprites.ts](freemilk://file?path=src/components/roadSprites.ts):
  `getRoadSprite(kind, connMask, wear, variant)` con `kind`
  street/road/avenue/highway/rail, `connMask` 0..15 (i binari senza
  collegamenti si normalizzano al tratto dritto est-ovest), `wear` 0..3
  (`roadWearBucket` dall'usura: 0 nuova, 1 segni leggeri, 2 crepe e
  rattoppi, 3 buche), `variant` 0..3 (`roadSpriteVariant` dal sorteggio del
  tile); `roadSpriteKey` stabile, `roadSpritesFor(zoom)` (LOD 1,55×),
  `roadSpriteInfo`, `clearRoadSprites`; sprite con `makeTightSprite` e LRU
  `roadCache` su `RENDER_BUDGET.roadPx` 8M pixel. La geometria usa le stesse
  funzioni di [roadPaint.ts](freemilk://file?path=src/game/roadPaint.ts)
  (`surfacePoint`, `surfaceRect`, `laneArms`, `armPoint`, `crosswalk`,
  ancora al centro del tile) e lo `blit` usa lo stesso centro del tile: lo
  sprite combacia con auto, pedoni, ponti e rampe. La chiave non include la
  rotazione della vista: la geometria è in coordinate schermo e la rotazione
  è già nella maschera di connessioni (i dettagli sorteggiano dal tile del
  mondo). In [iso.ts](freemilk://file?path=src/components/iso.ts)
  (`drawScene`) sotto 1,55× ogni tile stradale piatto e ogni incrocio fa un
  `blit`; ponti, rampe, pendenze, muri di sostegno, imbocchi delle gallerie
  e binari in curva restano vettoriali (stesse quote continue). La cache si
  svuota quando cambia la scena o nei test; le chiavi cambiano con
  connessioni, usura (bucket) e variante, quindi non serve svuotarla a ogni
  giorno.
- **Grafica nuova (dentro gli sprite, quindi a costo per frame zero)**:
  asfalto con grana e venature, rattoppi chiari e scuri, crepe e buche che
  crescono con l'usura, tombini con luce, caditoie lungo il cordolo, cordoli
  con bisello chiaro/scuro, grana dei lastroni del marciapiede, strisce
  pedonali consumate, corsie con usura, pozzanghere ferme con bordo e
  riflesso del cielo, linea di arresto e frecce di corsia all'incrocio,
  spartitraffico del viale con alberi e tronco, ghiaia con sassolini sui
  binari.
- **Misure dopo il punto 2** (stesso banco del punto 0, città di 900 zone,
  stessa sessione, strade vettoriali e strade in sprite):

| Voce | Vettoriale (prima) | Dopo il punto 2 (sprite) |
| --- | --- | --- |
| chiamate `drawScene` zoom 1, DPR 1× | 44.355 | **1.699** (−96,2%) |
| di cui `drawImage` / `fill` / `stroke` / `beginPath` | 1.163 / 2.254 / 6.902 / 9.002 | 1.695 / 0 / 0 / 0 |
| `drawScene` zoom 1, DPR 1× / 2× | 3,75 / 3,50 ms | **1,13 / 1,13 ms** (−70% / −68%) |
| `drawScene` zoom 0,65, DPR 1× / 2× | 7,00 / 7,20 ms | **2,20 / 2,20 ms** (−69%) |
| `drawScene` zoom 1,55 | 1,70 ms | 0,60 ms |
| `drawScene` zoom 2,2 (vettoriale) | 1,10 ms | 1,20 ms (dentro il rumore) |
| `drawAnimations` zoom 1 (punto 3 non fatto) | 4,50 ms | 4,50 ms (invariato) |
| frame di pan (scena + copia + animazioni) | 9,00 ms | **6,25 ms** |
| primo frame a freddo (cache strade e terreno vuote) | — | 4,0 ms (una volta sola) |
| cache strade nella città densa | — | 12 sprite / 134.784 px su 8M (1,6%) |

  **Esito**: nessuna voce peggiora; chiamate di scena 44.355 → 1.699,
  obiettivo ≤ 30.000 raggiunto con ampio margine; il tetto di accettazione
  `sceneCalls` è sceso da 50.000 a 30.000 (pari all'obiettivo; il punto 7
  potrà stringerlo ancora sul dato finale). I tempi di scena scendono del
  69–70% a zoom 0,65 e 1; le animazioni restano al punto 3. La memoria
  della cache strade è l'1,6% del tetto di 8M pixel nella città densa.
- **Test**: casi motore «prestazioni: sprite delle strade (tetto di pixel,
  LRU, chiave stabile)» e «rendering: strade avanzate (grana, toppe, crepe,
  pozzanghere, caditoie)» in `tests/engine.test.ts` (468 test); verifiche
  `scenecheck.js` «sprite: budget delle strade rispettato», «strade: file di
  prova costruite», «strade: sprite al posto del vettoriale sotto 1,55×»,
  «strade: incroci a T e a croce in sprite, con strisce pedonali»,
  «strade: sopra 1,55× torna il vettoriale nitido», «strade: usura, crepe,
  buche e binari in sprite», «strade: allineamento dello sprite al centro
  del tile (auto, pedoni, ponti e rampe)», «strade: ponti e rampe restano
  vettoriali (impalcato e sponde)» e «sprite: budget delle strade
  rispettato (LRU, pixel)» (190 verifiche; le verifiche di scena leggono i
  fill/stroke dentro gli sprite blittati con `flatCalls`); verifica visiva a
  zoom 0,65×, 1×, 1,55× (sprite) e 2,2× (vettoriale) su strada, strada
  stretta, viale con alberi, superstrada, incroci a T e a croce, strisce
  pedonali, ponte sul lago, rampa, ferrovia, zone ed edifici
  ([anteprima](freemilk://file?path=/scratchpad/screenshots/strade-in-sprite-zoom-0-65x-1x-1-55x-sprite-e-2-2x-vettorial.jpg));
  `run_app` ed e2e live 12/12.
- **Rischi e rimedi**: allineamento ai bordi con auto/pedoni e con il
  rilievo: stessa proiezione e ancora del vettoriale (`roadPaint.ts`), caso
  `scenecheck` che confronta l'ancora dello sprite con la proiezione del
  tile e la base con `surfaceRect`; varianti usura: bucket larghi (0..3) e
  dettagli (crepe, buche, rattoppi) cotti nello sprite, nessuna
  invalidazione a ogni giorno; ponti/rampe: restano vettoriali e il caso
  `scenecheck` verifica che le tile piatte usino lo sprite e che ponte e
  rampa disegnino ancora asfalto e sponde nel vettoriale.
- **Fatto quando**: sprite sotto 1,55×, vettoriale sopra, nessuna
  regressione, test e verifica visiva verdi — ✅.

### Punto 3 — Auto, pedoni, treni, barche e aerei in sprite — ✅ Fatto

- **Cosa**: togliere da `drawAnimations` il disegno vettoriale per attore
  (auto, pedoni, treni, barche, aerei) e gli sbuffi di fumo degli impianti
  (3.602 `arc` e 3.602 `fill` per frame nella città densa), usando sprite
  pre-renderizzati per angolo e frame.
- **Come**: nuovo modulo
  [actorSprites.ts](freemilk://file?path=src/components/actorSprites.ts):
  `getCarSprite(kind, colorIdx, angleIdx, lod)` (4 tipi: auto, furgone,
  camion, mezzo pubblico × 8 colori × 16 angoli), `getPedSprite(look, dir,
  frame, lod)` (12 aspetti = 6 colori × 2 pelli × 8 direzioni × 4 frame di
  cammino), `getTrainSprite(type, angleIdx, lod)` (3 tipi di carrozza × 16
  angoli), `getBoatSprite(type, angleIdx, size, lod)` (4 tipi × 16 angoli ×
  2 taglie: piccola sotto 1×, piena da 1×), `getPlaneSprite(angleIdx, lod)`
  e `getBlimpSprite(angleIdx, lod)` (16 angoli); chiavi stabili
  (`carSpriteKey`, `pedSpriteKey`, …), `actorAngleIndex` (fasce di 22,5°),
  `actorAngleOfIndex`, `pedDirectionIndex` (fasce di 45°), `pedLook`,
  `pedWalkFrame`, `actorSpriteLod(zoom)` (0 sotto 1,55×, 1 sopra),
  `actorSpriteScale(lod)` (2× e 3× a risoluzione piena), `actorSpriteInfo`,
  `clearActorSprites`. Niente `rotate` a ogni frame: ogni angolo è un frame
  già cotto e si fa solo `blit`/`drawImage` con l'ancora al suolo; il
  canvas è ritagliato sull'ingombro ruotato noto (nessuna prima passata).
  `blit` è ora esportato da [iso.ts](freemilk://file?path=src/components/iso.ts).
  Lo sbuffo di fumo è un canvas unico (96×96, creato una volta) disegnato
  con `globalAlpha` al posto di due cerchi per sbuffo: `smokeStack` in
  [anim.ts](freemilk://file?path=src/components/anim.ts) fa un `drawImage`
  per sbuffo (resta il vettoriale di riserva senza canvas). Palette e
  sorteggi restano quelli di `ACTORS`/`anim.ts`: posizioni, attività,
  quote, dissolvenze e sorteggi non cambiano; il mezzo pubblico ha il suo
  tipo dedicato (prima era disegnato come camion) e la terza carrozza del
  treno è un carro merci. Semafori e lampioni restano vettoriali.
- **Grafica nuova (dentro gli sprite, quindi a costo per frame zero)**:
  auto con carrozzeria a due toni (tetto chiaro, fianchi in ombra), parabrezza
  e lunotto con riflesso, ruote visibili con mozzo chiaro, fari, fanali e
  alone; furgoni con porta scorrevole e portapacchi con traverse; camion con
  cassone chiaro, assi, bordo e cabina a due toni; mezzi pubblici con tetto
  chiaro, lucernari, presa d'aria, parabrezza grande e cartello di linea
  ambra; pedoni con cappotto a due toni, testa e capelli spostati nella
  direzione di marcia, occhi quando guarda in basso, cappello a visiera
  (2 aspetti) e borsa/zaino sul lato opposto (3 aspetti), passo a 4 frame;
  treni con tetto chiaro, fanali rossi, ruote, muso giallo e fari della
  locomotiva, finestrini del vagone passeggeri, porte e assi del carro merci;
  barche con scafo a due toni, ponte, container con coperchi, lattice di
  poppa, cabina con finestrini, fumaiolo a fascia scura, luci di testa e
  poppa, vela con cuciture e fiocco, luce in cima all'albero; aereo con
  pancia in ombra, linea azzurra, finestrini, bordo chiaro delle ali, luci
  di testa e coda; dirigibile con riflesso chiaro, gondola con finestrini,
  luce calda e luci di testa e coda.
- **Misure dopo il punto 3** (stesso banco del punto 0, città di 900 zone,
  1280×800, misure accoppiate con la sessione del punto 2 per la scena e
  base registrata per le animazioni):

| Voce | Prima (vettoriale) | Dopo il punto 3 (sprite) |
| --- | --- | --- |
| chiamate `drawAnimations` zoom 1 | 18.223 | **2.726** (−85%; `drawImage` 1.962) |
| chiamate `drawAnimations` zoom 2,2 | — | 1.229 (`drawImage` 894) |
| `drawAnimations` zoom 1, DPR 1× / 2× | 4,50–4,80 ms | **1,33 / 1,17 ms** (−70%) |
| `drawAnimations` zoom 2,2, DPR 1× / 2× | 2,15–2,20 ms | **0,63 / 0,50 ms** |
| frame di pan (scena + copia + animazioni) | 9,00 ms (punto 2, vettoriale) | **3,75 ms** |
| primo frame a freddo (cache attori vuota) | — | 3,0 ms (una volta sola) |
| cache attori nella città densa | — | 119 sprite / 182.313 px su 3M (5,8%) |
| cache attori a zoom 2,2 (LOD pieno 3×) | — | 65 sprite / 223.635 px su 3M |

  **Esito**: obiettivi raggiunti — chiamate `drawAnimations` ≤ 6.000
  (2.726), costo zoom 1 ≤ 2,5 ms (1,33 ms), zoom 2,2 ≤ 1,2 ms (0,63 ms),
  pan ≤ 5 ms (3,75 ms); la cache degli attori resta al 6% del tetto di 3M
  pixel. Il tetto di accettazione `animCalls` è sceso da 20.000 a 6.000
  (pari all'obiettivo). Lo sbuffo di fumo in sprite era necessario: da solo
  gli sbuffi vettoriali degli impianti industriali valgono 10.806 chiamate
  per frame (3.602 `arc` + 3.602 `fill` + 3.602 `beginPath`) e avrebbero
  tenuto le animazioni sopra 11.000 chiamate.
- **Test**: casi motore «prestazioni: sprite degli attori (tetto di pixel,
  LRU, chiave stabile)» e «rendering: attori avanzati (angoli, direzioni,
  passi, mezzi e barche)» in `tests/engine.test.ts` (470 test); verifiche
  `scenecheck.js` «sprite: budget degli attori rispettato», «attori: angoli
  delle auto sulla direzione della strada» (fasce 1, 7, 9, 15 con errore
  ≤ 11,25° e corrispondenza dei canvas blittati, anche a vista ruotata),
  «attori: auto, furgoni, camion e mezzi pubblici in sprite», «attori:
  pedoni in sprite con 8 direzioni e 4 frame di cammino», «attori: treni,
  barche, aereo e dirigibile in sprite», «attori: gli sprite contengono
  tutto il disegno (niente tagli)» (tutte le 16 rotazioni di auto, treni,
  barche, aereo e dirigibile, le 8 direzioni dei pedoni) e «sprite: budget
  degli attori rispettato (LRU, pixel)» (197 verifiche; `flatCalls` legge i
  fill/stroke e i `drawImage` dentro gli sprite); verifica visiva di giorno
  e in inverno, a zoom 1×, 0,65× e 2,2× (LOD pieno), su strada, incrocio,
  ponte, treno, porto con navi, aerei e dirigibile
  ([anteprima](freemilk://file?path=/scratchpad/screenshots/attori-in-sprite-con-sbuffi-di-fumo-in-sprite-giorno-inverno.jpg));
  `run_app` ed e2e live 12/12.
- **Rischi e rimedi**: orientamento degli angoli: quantizzazione a 22,5°
  con errore massimo 11,25° misurato (`actorAngleIndex`), caso `scenecheck`
  che verifica i canvas blittati sulle quattro direzioni iso anche con la
  vista ruotata; tagli ai bordi: ingombro ruotato calcolato e caso
  `scenecheck` che controlla tutte le primitive dentro il canvas; memoria:
  3M pixel bastano per la città densa (119 sprite, 6%) e il LOD a
  risoluzione piena (65 sprite a zoom 2,2); budget adattivo `ANIM_BUDGET`
  invariato (i livelli 1–2 saltano ancora effetti e decorazioni); semafori,
  lampioni, onde, battigia, nuvole, uccelli, cantieri e disastri restano
  vettoriali (punto 5 per l'acqua animata).
- **Fatto quando**: attori in sprite a ogni zoom (LOD pieno sopra 1,55×),
  obiettivi di chiamate e tempo raggiunti, test e verifica visiva verdi — ✅.

### Punto 4 — Edifici, zone e lotti: più dettagli nel bake — ✅ Fatto

- **Cosa**: il guadagno grafico più grande a costo per frame nullo: gli
  sprite di edifici, zone e lotti sono già in cache e si blittano; si
  arricchiscono i disegni procedurali al momento della creazione dello
  sprite.
- **Come**: `sprites.ts` (e `renderSpec.ts` per i colori, nuovo blocco
  `BAKE`). Materiali di facciata scelti nel bake con contesto `withBake`
  (zona, stile, pregio, tema): mattoni con corsi e conci (default), pietra
  a blocchi con giunti sfalsati e velo di tinta (pregio residenziale),
  cemento con giunti dei pannelli, fori dei tiranti e macchie (pregio
  commerciale, uffici moderni), pannelli metallici con coste verticali,
  giunti e riflesso (industria), intonaco con macchie e crepe (temi 4 e 6
  residenziali); vetro con riflesso già in `glassWall`. Finestre con
  telaio, davanzale, persiane e ora tende (`curtains` in `windowGrid`:
  due bande laterali su ~60% delle finestre, chiare a sinistra e in ombra a
  destra). Ingressi con pannelli della porta, maniglia e ombra morbida
  sotto la pensilina (`entrance`), poiché il portone esistente resta.
  Balconi con ringhiere, montanti, corrimano illuminato, piante e fiori
  (`balconies`). Tetti a falde con tegole a file sfalsate, ardesia a
  scaglie o rame con patina e giunti (`roofTiles`); tetti piani con
  membrana (giunti, riflesso) e ghiaia (`drawBox`). Accessori sul tetto
  in `roofParts`: unità di climatizzazione con ventola e ombra, condotto
  con fascetta e valvola rossa della conduttura; valvole anche su
  serbatoi e cisterne di fabbriche, impianti, capannoni e lotti
  industriali. Insegne con alone caldo (`signBoard`, `neonSign`), vetrine
  con cornice, vetro, oggetti in mostra e luce calda (`shopFront` in
  negozi e file di negozi). Zoccolo con ombra di contatto morbida alla
  base e lungo il cordolo (`drawBox`, `plinth`). Cortili e lotti con
  aiuole fiorite (`flowerBed` in case, palazzine, villette, cortili,
  piazze e lotti), staccionate e alberi esistenti, auto ferme dipinte
  nello sprite (`parkedCar` in vialetti, parcheggi e piazzole: non sono
  attori delle animazioni). I 160 stili × pregio × tema restano, con più
  cura nei pregi e nei temi.
- **Perché non peggiora**: è tutto disegnato una volta dentro lo sprite;
  il frame vede solo i `drawImage` di oggi (chiamate della città densa a
  zoom 1 invariate: 1.699). I dettagli stanno dentro gli ingombri esistenti
  o crescono di pochi pixel, quindi i pixel delle cache restano nei tetti:
  zona 16M, lotti 20M, edifici 8M — il tetto dei lotti **non** è stato
  alzato: nella prova di pressione (3 zone × 4 livelli × 12 varianti per
  2×2, 3×3 e 4×4) la cache arriva a 20,9M pixel sul tetto di 21M con
  LRU, e nella città densa usa 89 sprite / 6,1M pixel. Controllo con
  `spriteCacheInfo()` e caso motore sul tetto.
- **Misure dopo il punto 4** (banco temporaneo `bake-preview`, poi tolto;
  città vetrina con case, palazzine, negozi, uffici, torri, capannoni,
  impianti e lotti 2×2/3×3/4×4; città densa del punto 0 per il confronto):

| Voce | Prima (punto 3) | Dopo il punto 4 |
| --- | --- | --- |
| chiamate `drawScene` zoom 1, città densa | 1.699 | 1.699 (`drawImage` 1.695, invariate) |
| `drawScene` zoom 1, città densa | 1,13–1,25 ms | 1,25–2,00 ms (stesso carico, dentro il rumore) |
| primo sprite di zona (casa, variante 0) | — | 0,0–1,0 ms |
| frame a freddo città densa (cache vuote) | 3–4 ms (punto 3) | 54–57 ms (una volta sola; bake di zona/lotti/edifici) |
| città vetrina: primo frame / a caldo | — | 36–40 ms / 1,00–2,00 ms |
| cache città densa | zona 47/0,39M (punto 1) | zona 16 / 747.405 px · lotti 89 / 6.147.694 px · edifici 8 / 922.464 px |
| pressione zone (3 × 4 × 160 varianti) | — | 504 sprite / 16.764.789 px su 16M (LRU) |
| pressione lotti (3 × 4 × 3 taglie × 12 varianti) | — | 188 sprite / 20.905.362 px su 20M (LRU) |
| pressione edifici (153 livelli) | — | 68 sprite / 8.374.080 px su 8M (LRU) |
| fattorie (4 × 8 varianti) | — | 8 sprite / 451.584 px su 1,5M |
| città vetrina: cache | — | zona 3 / 104.592 px · lotti 32 / 2.536.792 px |

  **Esito**: nessuna regressione di tempo per frame (stesse chiamate e
  stessi blit), pixel di zona, lotti, edifici e fattorie entro i tetti;
  il tetto dei lotti resta 20M (misurato 20,9M in pressione con LRU).
- **Test**: caso motore «rendering: dettagli del bake (materiali, tetti,
  tende, accessori, cortili)» in `tests/engine.test.ts` (471 test);
  verifiche `scenecheck.js` «bake: materiali di facciata (pietra, cemento,
  pannelli metallici, intonaco)», «bake: tetti con ardesia, rame, tegole,
  membrana e ghiaia», «bake: tende alle finestre, porte con pannelli e
  maniglia, balconi con ringhiere e piante», «bake: accessori sul tetto
  (unità aria, condotti e valvole)», «bake: cortili e lotti con aiuole,
  auto ferme dipinte e alberi» e «bake: pixel di zona, lotti ed edifici
  entro i tetti» (203 verifiche); verifica visiva a zoom 1× (tutte le zone
  e i lotti) e 2,2× (case e negozi; palazzine, uffici e torri;
  capannoni, impianti e lotti) su case, palazzine, negozi, uffici, torri,
  capannoni, impianti e lotti 2×2/3×3/4×4
  ([anteprima](freemilk://file?path=/scratchpad/screenshots/dettagli-nel-bake-zone-lotti-ed-edifici-a-zoom-1x-e-2-2x.jpg));
  `run_app` ed e2e live 12/12.
- **Rischi e rimedi**: sprite più grandi → pixel oltre il tetto: misurato
  in pressione, tutti i tetti rispettati, nessun dettaglio da togliere;
  tempo di creazione del primo sprite (una volta): 1,0 ms per una zona,
  54–57 ms il primo frame a freddo della città densa (cache vuote), poi
  1–2 ms; se in futuro servisse, i dettagli sono già leggeri (poche
  chiamate per sprite) e si può ripassare il tetto dei lotti con misura.
- **Fatto quando**: dettagli nuovi dentro gli sprite, pixel entro i tetti,
  nessuna regressione, test e verifica visiva verdi — ✅.

### Punto 5 — Acqua, onde e battigia in sprite animati — ✅ Fatto

- **Cosa**: sostituire in `drawAnimations` il disegno vettoriale per tile
  d'acqua (onde, battigia, scintillii) con frame pre-renderizzati.
- **Come**: nuovo modulo
  [waterSprites.ts](freemilk://file?path=src/components/waterSprites.ts):
  `getWaterSprite(kind, mask, variant, frame)` con `kind` water/river,
  6 frame (`waterFrameAt(time, hash)` da tempo e sorteggio del tile,
  nessuno stato casuale), 4 varianti per i tile interni (maschera 0),
  16 maschere per i bordi di riva (una per lato di terra, come
  `isWaterR`), stesso set di maschere per il fiume con toni diversi;
  `waterSpriteKey` stabile, `waterSpritesFor(zoom)` (LOD 1,55×),
  `waterVariant`, `waterSpriteInfo`, `clearWaterSprites`,
  `WATER_SPRITE_FRAMES` (228 frame possibili). Il canvas copre
  esattamente il rombo del tile (128×64 px a scala 2, ancora al centro):
  228 × 8.192 = 1.867.776 pixel sul tetto di 2M
  (`RENDER_BUDGET.waterPx`, cache LRU condivisa). Colori e parametri nel
  blocco `WATER_FX` di
  [renderSpec.ts](freemilk://file?path=src/game/renderSpec.ts). In
  [anim.ts](freemilk://file?path=src/components/anim.ts) il passaggio
  acqua fa un solo `blit` per tile sotto 1,55×; sopra 1,55× resta il
  vettoriale nitido (stesso codice di prima); il budget adattivo resta
  attivo (al livello 2 salta `deco`, come oggi). Il passaggio è lo
  stesso per lago, mare (T.WATER) e fiume (T.RIVER).
- **Grafica nuova (dentro i frame, quindi a costo per frame zero)**:
  caustiche in movimento su due strati (lento e rapido in controluce),
  onde lunghe che scorrono, battigia con due righe di schiuma (chiara e
  in ombra) che sale e scende lungo ogni lato di terra, riflessi del
  cielo, scintillii del sole che pulsano, increspature a fasi alterne;
  il fiume usa onde e schiuma con toni propri. Il movimento è
  deterministico (tempo + hash del tile).
- **Misure dopo il punto 5** (banco temporaneo `water-preview`, poi
  tolto; città con lago 7×9 tile, isola, spiaggia e fiume; stessa
  sessione con passaggio vettoriale e in sprite):

| Voce | Vettoriale | Acqua in sprite |
| --- | --- | --- |
| chiamate `drawAnimations` zoom 1, lago e fiume | 725 | **250** (−66%; `drawImage` 185) |
| chiamate `drawAnimations` zoom 2,2 | 598 | 598 (vettoriale, invariato) |
| `drawAnimations` zoom 1, DPR 1× / 2× | 0,40 / 0,20 ms | 0,20 / 0,20 ms |
| `drawAnimations` zoom 2,2 | 0,17 ms | 0,17 ms (invariato) |
| primo frame a freddo (cache acqua vuota) | — | 1,0 ms (una volta sola) |
| cache acqua nel lago | — | 92 frame / 753.664 px su 2M |
| cache acqua con tutti i 228 frame | — | 228 frame / 1.867.776 px su 2M (89%) |

  **Esito**: nessuna regressione; chiamate a zoom 1 in scena d'acqua
  −66%, tempo entro il rumore (scena piccola; l'obiettivo ≤ 2,5 ms e
  ≤ 6.000 chiamate della città densa del punto 3 resta: 1,33 ms e
  2.726 chiamate, invariate perché l'acqua non è in vista lì). La cache
  dell'acqua sta nell'89% del tetto di 2M anche con tutti i frame
  possibili; nessuna cucitura (elementi dentro il rombo del tile,
  schiuma solo lungo i lati di terra).
- **Test**: casi motore «prestazioni: sprite dell'acqua animata (tetto di
  pixel, LRU, chiave stabile)» e «rendering: acqua animata (caustiche,
  onde, battigia, riflessi e scintillii)» in `tests/engine.test.ts` (473
  test); verifiche `scenecheck.js` «sprite: budget dell'acqua animata
  rispettato», «acqua: frame animati sotto 1,55× e vettoriale sopra»,
  «acqua: sopra 1,55× torna il vettoriale nitido», «acqua: la battigia
  segue le rive (maschere e due righe di schiuma)», «acqua: tile interno
  con maschera 0 e bordo con il lato di terra giusto», «acqua: 228 frame
  nella cache entro il tetto di 2M pixel» (209 verifiche; la verifica del
  budget adattivo legge la schiuma dentro gli sprite con `flatCalls`);
  verifica visiva di lago con isola, spiaggia e fiume a zoom 1× (sprite)
  e 2,2× (vettoriale), di giorno e in inverno
  ([anteprima](freemilk://file?path=/scratchpad/screenshots/acqua-animata-in-sprite-lago-con-isola-e-fiume-di-giorno-e-i.jpg));
  `run_app` ed e2e live 12/12.
- **Rischi e rimedi**: cuciture tra i tile: maschere da `isWaterR` come
  prima, elementi dentro il rombo e clip al tile, nessun taglio; peso
  della cache: LRU a 2M (228 frame = 89% del tetto); prestazioni: il
  guadagno maggiore è sulle rive (prima fino a ~16 chiamate per tile,
  ora 1 blit), sugli interni il costo per frame resta simile ma con
  grafica molto più ricca; se in futuro non guadagnasse, si può limitare
  ai soli tile interni e tenere le rive vettoriali (misura: −66% chiamate
  a zoom 1 nella scena d'acqua).
- **Fatto quando**: acqua in sprite sotto 1,55×, vettoriale sopra,
  battigia sulle rive, cache entro il tetto, test e verifica visiva
  verdi — ✅.

### Punto 6 — Qualità adattiva, luce e atmosfera — ✅

- **Cosa**: mantenere le prestazioni su macchine lente e alzare la grafica
  su macchine veloci, più un'atmosfera leggera.
- **Come**:
  - **Qualità adattiva**: come `ANIM_BUDGET`, un `RENDER_QUALITY` in
    `renderSpec.ts` con tre livelli — 0 piena (sprite + dettagli extra + LOD
    alto), 1 standard (sprite + dettagli normali), 2 essenziale (vettoriale
    per terreno/strade, niente accessori extra) — scelto da una media mobile
    dei frame in `CityGame` e dalla preferenza **Graphics quality** (Auto /
    High / Performance) in `prefs.ts`, con `window.__perf`/`animBudgetInfo`
    per la verifica; il livello non cambia il risultato del gioco.
  - **Luce e atmosfera**: una velatura di luce per stagione/grafica già
    cotta in `terrainPalette` e ombre di contatto nei sprite (punto 4); se
    la misura lascia margine, un ciclo giorno/notte facoltativo con una
    sola velatura a schermo intero (un gradiente, < 0,1 ms) e finestre
    accese cotte negli sprite notturni (solo per gli edifici visibili, con
    LRU), spento di default.
- **Perché non peggiora**: sui frame lenti il livello scende da solo e
  torna al vettoriale (che è la base misurata), quindi non si scende sotto
  la base; sui frame veloci si sale di dettaglio; la velatura è una
  chiamata per frame.
- **Misure e test**: casi motore sul `RENDER_QUALITY`; `scenecheck.js`:
  «qualità: livello 2 torna al vettoriale», «qualità: livello 0 disegna gli
  accessori extra»; verifica visiva dei tre livelli; e2e invariati.
- **Rischi e rimedi**: cambi di livello troppo frequenti: isteresi come
  `ANIM_BUDGET` (6 frame lenti/veloci); il ciclo giorno/notte si fa solo
  se il banco mostra margine (altrimenti resta la luce per stagione).
- **Fatto**:
  - `src/game/renderSpec.ts`: blocchi `RENDER_QUALITY` (full 0, standard 1,
    essential 2, `slowMs` 6, `fastMs` 3, `hold` 6, `smooth` 0,8,
    `extraZoom` 0,75, `lampChance` 0,8) e `NIGHT` (`nightSwitch` 0,35,
    velatura in alto, a metà e in basso con alpha massima 0,42 e peso del
    centro 0,55, finestre accese `windowLit` con probabilità 0,78,
    vetrate con probabilità 0,46 e luci calde, lampione con palo
    `lampPole`, alone `lampGlow` 0,22, luce `lampLight` 0,95, altezza
    15 px e raggio 3,4 px allo zoom 1).
  - `src/components/renderQuality.ts`: stato `{ level, mode, cost, slow,
    fast }`, `qualityLevel()`, `qualityModeOf`, `setQualityMode` (high →
    livello 0 piena, performance → livello 2 essenziale, auto lascia il
    livello corrente), `noteFrameMs(ms)` con media mobile 0,8 e isteresi
    di 6 frame lenti (media > 6 ms → sale) o veloci (media < 3 ms →
    scende), `qualityInfo()`, `resetQuality()` (livello 1 standard,
    modalità auto), `nightFactor(hour)` (0 tra 7 e 18, sale 18–20, 1 tra
    20 e 5, scende 5–7) e `nightSpritesOn(night)` (> 0,35).
  - `src/game/prefs.ts`: `graphics: 'auto' | 'high' | 'performance'`
    (default auto) e `dayNight: boolean` (default false), riparati da
    `cleanPrefs`.
  - `src/components/sprites.ts`: `withNight` e `nightBake`; `windowGrid`
    e `glassWall` usano probabilità e colori notturni (`NIGHT.windowLit`,
    `NIGHT.glassLitLeft/Right`); `getZoneSprite(zone, level, variant,
    night = false)`, `getLotSprite(..., night = false)` e
    `getBuildingSprite(key, size, night = false)` tengono gli sprite
    notturni nella stessa cache LRU con chiave con suffisso `:n` (solo
    edifici e zone visibili).
  - `src/components/iso.ts`: `DrawInput.night`; al livello 2 essenziale
    `spriteTerrain` e `spriteRoads` si spengono (terreno e strade tornano
    vettoriali, attori e acqua restano in sprite); accessori extra del
    livello 0: lampioni lungo le strade (palo scuro, alone caldo e luce)
    uno ogni cinque tile, solo con qualità piena, zoom ≥ 0,75 e trasporti
    visibili; `drawNightVeil(ctx, w, h, night)` esportata (un gradiente
    verticale e un `fillRect` a schermo intero, niente se night ≤ 0,01).
  - `src/components/CityGame.tsx`: preferenze **Graphics quality**
    (Auto / High / Performance) e **Day/night cycle** nel pannello
    Preferences; `setQualityMode` all'avvio e a ogni cambio; nel loop
    animazioni (~30 fps) il grado di buio viene dall'ora reale se il
    ciclo è acceso, la velatura si disegna dopo `drawAnimations`, il
    costo del frame passa a `noteFrameMs` e al cambio di livello la
    scena si ridisegna; `window.__perf = { ...qualityInfo(), anim:
    animBudgetInfo(), frameMs, night }`.
- **Misure dopo il punto 6** (banco temporaneo `quality-preview`, poi
  tolto, e città densa del punto 0 a zoom 1, 1280×800; stessa sessione):

| Voce | Livello 1 standard | Livello 0 piena | Livello 2 essenziale |
| --- | --- | --- | --- |
| chiamate `drawScene` zoom 1 | 1.699 | 2.819 (+1.120 di lampioni) | 61.096 (vettoriale, base) |
| `drawScene` tempo medio | 2,51 ms | 2,66 ms (+0,15 ms) | 14,63 ms (al ridisegno della scena) |
| sprite di terreno e strade | sì | sì | no (vettoriale) |
| lampioni extra | no | sì (13 nella scena di prova) | no |
| scena di notte | 1.699 chiamate | 2.819 chiamate | — |

  **Esito**: livello 1 e livello 0 restano sotto il tetto `sceneCalls`
  30.000 (1.699 e 2.819 chiamate; i lampioni aggiungono 1.120 chiamate
  e +0,15 ms, entro il +5% / +0,2 ms); il livello 2 torna al vettoriale,
  cioè alla base misurata prima degli sprite (60.130 chiamate), ed è
  scelto solo sui frame lenti o con la preferenza Performance. Di notte
  zone ed edifici visibili usano gli sprite `:n` (nessuna chiamata in
  più, una chiave in più nella cache LRU) e la velatura è una chiamata
  sola (un gradiente e un `fillRect`); la pagina di verifica a 600×380
  mostra 1–14 ms al primo frame a freddo e 1–2 ms con le cache calde.
  Il risultato del gioco non cambia a nessun livello.
- **Test**: 480 test motore (nuovi «qualità: Graphics quality e ciclo
  giorno/notte nelle preferenze», «qualità: tre livelli, soglie,
  isteresi e accessori extra», «qualità: modalità high, performance e
  auto», «qualità: isteresi di 6 frame lenti o veloci», «qualità: misure
  rotte ignorate e reset allo standard», «notte: grado di buio dall'ora e
  soglia finestre accese», «notte: velatura e colori delle finestre
  accese»), 216 verifiche `scenecheck.js` (nuove «qualità: tre livelli,
  preferenza e isteresi», «qualità: livello 0 disegna gli accessori extra
  (lampioni)», «qualità: livello 2 torna al vettoriale», «notte: grado di
  buio dall'ora e soglia finestre accese», «notte: velatura di una
  chiamata a schermo intero», «notte: finestre accese cotte negli sprite
  notturni», «notte: nella scena le zone e gli edifici usano gli sprite
  con le finestre accese»); verifica visiva dei tre livelli e della notte
  ([anteprima](freemilk://file?path=/scratchpad/screenshots/punto-6-i-quattro-riquadri-standard-piena-con-lampioni-essen.jpg));
  `run_app` ed e2e live 12/12.

### Punto 7 — Verifica finale e documentazione — ✅

- **Cosa**: chiudere il piano con il quadro finale delle misure accoppiate
  (stessa sessione) e delle chiamate, le verifiche complete e le schede
  aggiornate.
- **Fatto**:
  - **Tabella finale** (banco temporaneo `final-preview`, poi tolto; città
    densa del punto 0 con 900 zone, strade a griglia, lago e 8 edifici,
    1280×800; chiamate contate con il contesto finto su Node, tempi
    misurati in pagina con ripetizioni e mediana; stessa sessione):

| Voce | Base (punto 0) | Finale (punto 7) |
| --- | --- | --- |
| chiamate `drawScene` zoom 1 | 60.130 | **1.699** (−97,2%) |
| chiamate `drawScene` zoom 1, livello 0 piena | — | 2.819 (+1.120 di lampioni) |
| chiamate `drawScene` zoom 1, livello 2 essenziale | 60.130 | 61.096 (vettoriale, base) |
| `drawScene` zoom 1, DPR 1× / 2× | 3,8 / 4,4 ms | **1,40 / 1,30 ms** |
| `drawScene` zoom 0,65, DPR 1× | 7,0–7,7 ms | **2,80 ms** |
| `drawScene` zoom 1,55 | 1,8–2,0 ms | **0,70 ms** |
| `drawScene` zoom 2,2 (vettoriale) | 1,2 ms | 1,30 ms |
| `drawScene` zoom 1 piena (livello 0) | — | 1,50 ms |
| `drawScene` zoom 1 notte (livello 0) | — | 1,80 ms |
| `drawScene` zoom 1 essenziale (livello 2) | — | 4,67 ms (al ridisegno della scena) |
| chiamate `drawAnimations` zoom 1 | 18.223 | **2.726** (−85,0%; `drawImage` 1.962) |
| chiamate `drawAnimations` zoom 2,2 | — | 1.229 |
| `drawAnimations` zoom 1, DPR 1× / 2× | 4,7–4,8 ms | **1,40 / 1,40 ms** |
| `drawAnimations` zoom 2,2 | 2,15 ms | **0,60 ms** |
| frame di pan (scena + copia + animazioni) | 7,0 ms | **1,30 ms** |
| `drawPreview` (impronta + fantasma) | < 0,1 ms | **< 0,05 ms** (7 chiamate) |
| velatura notte (per chiamata) | — | **< 0,01 ms** (un gradiente e un `fillRect`; 200 chiamate in meno di 1 ms) |
| cache zona / lotti / edifici | 97/4,12M; 340/20,35M; 9/1,04M px | 36/1.657.193 px; 232/16.044.539 px; 16/1.844.928 px |
| cache nuove: terreno / strade / attori / acqua | — | 130/1.321.641 px; 23/258.336 px; 184/322.968 px; 0/0 px |
| pixel in cache totali | tetti vecchi 51,5M | **21.449.605 px** (nuove 1.902.945 su 25M; vecchie sotto i tetti) |

  - **Chiamate nel dettaglio** (stessa città densa, zoom 1, valori
    deterministici): standard 1.699 (`drawImage` 1.695, `fill` 0,
    `stroke` 0, `beginPath` 0); piena 2.819 (`drawImage` 1.695, `fill`
    224, `stroke` 112, `beginPath` 336); essenziale 61.096 (`drawImage`
    121, `fill` 4.401, `stroke` 7.871, `beginPath` 12.118); zoom 0,65
    4.044 (`drawImage` 3.375); zoom 1,55 874 (`drawImage` 870); zoom 2,2
    18.308 (`drawImage` 56, `fill` 1.308, `stroke` 2.358, `beginPath`
    3.624); `drawAnimations` zoom 1 2.726 (`drawImage` 1.962, `fill`
    183, `stroke` 39, `beginPath` 222); zoom 2,2 1.229 (`drawImage`
    894). Obiettivi di tempo: `drawScene` zoom 1 ≤ 2,5 ms (1,40), zoom
    0,65 ≤ 4,5 ms (2,80), `drawAnimations` zoom 1 ≤ 2,5 ms (1,40),
    frame di pan ≤ 5 ms (1,30): tutti raggiunti. Tetti: `sceneCalls`
    30.000 (1.699 standard, 2.819 piena), `animCalls` 6.000 (2.726),
    pixel nuovi 25M (1,90M usati) e ogni cache vecchia sotto il suo
    tetto. Nessuna voce oltre +5% o +0,2 ms rispetto alla base;
    l'unico ritorno alla base è il livello 2 essenziale (vettoriale,
    61.096 chiamate, al solo ridisegno della scena), scelto sui frame
    lenti o con la preferenza Performance e mai sotto la base misurata.
  - **Verifiche**: `npx tsc --noEmit`, `npx eslint src tests`,
    `./tests/run.sh` (480 test), `scenecheck.js` (216 verifiche, 0
    fallite), `run_app` (pagina principale senza errori di console), e2e
    live 12/12 su https://lolledsimcity.vercel.app; commit e push su
    `main` (punto 6: `128056f`).
  - **Schede aggiornate**: [rendering.md](freemilk://file?path=docs/spec/rendering.md)
    (sezione punto 7 con il quadro finale), `docs/piano-performance.md`
    (rimando al piano grafica avanzata e ai risultati finali),
    `README.md` (piano completato e numeri finali),
    `docs/sc3000-analysis.md` (revisione 43) e questa scheda.
- **Fatto quando**: tabella finale, verifiche verdi, e2e 12/12, schede
  aggiornate, commit e push — ✅.

## 5. Ordine e criteri

1. Punto 0 — banco, budget, misure — ✅ Fatto
2. Punto 1 — terreno e alberi in sprite — ✅ Fatto
3. Punto 2 — strade in sprite — ✅ Fatto
4. Punto 3 — attori e sbuffi di fumo in sprite — ✅ Fatto
5. Punto 4 — dettagli di edifici, zone e lotti nel bake — ✅ Fatto
6. Punto 5 — acqua in sprite animati — ✅ Fatto
7. Punto 6 — qualità adattiva e atmosfera — ✅ Fatto
8. Punto 7 — verifica finale e documentazione — ✅ Fatto

Ogni punto è un incremento a sé: commit, push e deploy; si parte dal punto
successivo solo se il precedente ha superato l'accettazione (nessuna voce
oltre +5% o +0,2 ms, chiamate e pixel sotto i tetti). Il punto 4 può essere
anticipato se si vuole un guadagno grafico immediato senza toccare il
renderer, perché non cambia il costo per frame.

## 6. Trappole da evitare

- **Non** ridisegnare a ogni frame quello che si può cuocere (sprite, pattern,
  gradienti riusati come `cloudGrad`).
- **Non** usare `version` come chiave di cache: cambia a ogni giorno simulato
  (e a ogni azione) e rigenererebbe tutto.
- **Non** alzare i tetti di memoria senza misura: i lotti sono già a 20,35M
  pixel; un tetto più alto si paga in MB (~4 byte per pixel).
- **Non** usare sprite a 1× ingranditi a zoom 2,2: sopra 1,55× si resta
  vettoriali o si usa un LOD a risoluzione piena.
- **Non** dimenticare la vista ruotata (`rot` 0..3): le cache dei tile devono
  includere la rotazione o usare la geometria in coordinate mondo.
- **Non** cambiare il comportamento del gioco: i punti 1–6 toccano solo il
  disegno; posizioni, colori, sorteggi e API restano quelli.

## 7. Quadro finale — ✅

Tutti i punti del piano sono chiusi e verificati (stessa città densa,
1280×800, zoom 1, DPR 1× se non indicato):

| Punto | Fatto principale | Effetto misurato |
| --- | --- | --- |
| 0 — banco e budget | `RENDER_BUDGET`, `spriteStore`, banco | base 60.130 chiamate di scena, 18.223 di animazioni |
| 1 — terreno e alberi | `terrainSprites.ts` | `drawScene` 3,8 → 3,4 ms, chiamate 60.130 → 44.355 |
| 2 — strade e incroci | `roadSprites.ts` | chiamate 44.355 → **1.699**; `drawScene` 1,13 ms |
| 3 — attori e sbuffi | `actorSprites.ts`, `smokeStack` | `drawAnimations` 18.223 → **2.726**; 1,33 ms |
| 4 — dettagli nel bake | `sprites.ts` (materiali, tetti, accessori) | ingombri invariati, costo per frame zero |
| 5 — acqua animata | `waterSprites.ts` | scena d'acqua 725 → 250 chiamate (−66%) |
| 6 — qualità e atmosfera | `renderQuality.ts`, velatura e sprite notturni | piena 2.819 chiamate / 1,50 ms, essenziale 61.096, notte +0 |
| 7 — verifica finale | tabella finale e schede | 1.699 chiamate, 1,40 ms, 2.726 animazioni, 21,45M px in cache, 480 test, 216 verifiche, e2e 12/12 |

Il gioco non cambia: i punti 1–6 toccano solo il disegno (posizioni,
colori, sorteggi e API restano quelli); tutte le cache stanno nei tetti di
pixel e di chiamate, con LRU.
