# Piano: grafica degli edifici (tutti) — bake, ombre e dettagli

Richiesta: migliorare in modo significativo la grafica degli edifici, di tutti
i tipi. Prosegue `docs/piano-grafica-avanzata.md` (punti 0–7 chiusi) e
`docs/spec/rendering.md`: si alza il livello artistico del bake senza
regressioni di performance (stesse chiamate per frame, tempi entro +5% o
+0,2 ms, pixel entro i tetti aggiornati).

## Principi (quelli del piano grafico, invariati)

1. **Il dettaglio si cuoce, non si disegna a ogni frame.** Tutto entra negli
   sprite o nei canvas di lavoro del bake: un solo `drawImage` per edificio a
   frame, come oggi.
2. **Tutto procedurale e originale.** Nessun asset esterno; i riferimenti
   restano di studio, niente nomi o dati del manuale.
3. **Numeri in `src/game/renderSpec.ts`** (`LIGHT`, `SHADOW`, `FACADE`,
   `BAKE`, `NIGHT`, …): li usano `sprites.ts`, `iso.ts` e `anim.ts` e li
   verificano `tests/engine.test.ts` e `scenecheck.js`.
4. **Con gli helper condivisi vale per tutti.** Zone, lotti, edifici, progetti
   a blocchi, architetto e fattorie passano da `drawBox`, `windowGrid`,
   `glassWall`, `roofTiles`, `gableRoof`, `pyramidRoof`, `plinth`,
   `shadowDiamond`, `makeSprite`/`makeTightSprite`: un punto sui helper copre
   tutti gli edifici in una volta; il punto 4 cura i pittori propri (servizi,
   impianti, monumenti, trasporti, zone speciali).
5. **Niente filtri canvas.** `ctx.filter` non è affidabile ovunque (Safari):
   solo `createLinearGradient`/`createRadialGradient`, `globalCompositeOperation`
   (`source-in` su un canvas di lavoro) e più passate con alpha.
6. **Ogni punto si chiude** con misure accoppiate prima/dopo, test motore,
   `scenecheck.js`, scheda, `npx tsc --noEmit`, `npx eslint src tests`,
   `run_app`, verifica visiva a zoom 0,65× / 1× / 2,2×, commit, push, e2e live
   12/12.

## Cosa c'è oggi (base di partenza)

- Sprite cotto a scala 2 (`SCALE` 2, `sprites.ts` riga 35), poi `blit` con
  `zoom / sp.scale` (`iso.ts` riga 252): a zoom 2,2 c'è un ingrandimento
  dell'1,1×; sopra 1,55× terreno e strade tornano vettoriali
  (`RENDER_BUDGET.spriteMaxZoom`), gli edifici restano in sprite.
- Ombra: un rombo morbido sotto il piede (`shadowDiamond`, riga 383: bordo
  0,15 + nucleo `SHADOW.color` 0,34, offset `offsetX` 2,8 / `offsetY` 2,2,
  scala 1,08); le ombre non seguono l'altezza dell'edificio.
- Facciate: gradiente per faccia (`drawBox` riga 133), cinque materiali
  (mattoni, pietra, cemento, metallo, intonaco), cornice, zoccolo, fasce di
  occlusione; finestre con cornice, vetro scuro, riflesso, montanti, persiane,
  tende (`windowGrid` riga 394); vetrate con fasce (`glassWall` riga 563).
- Zone: 160 varianti (8 stili × 2 fasce × 10 temi) per livello, sprite
  stretti (`makeTightSprite`); edifici di servizio: un solo aspetto per tipo
  (`buildingSpec`, riga 4840); 127 chiamate a `shadowDiamond` nei pittori.
- Tetti di memoria (`SPRITE_CACHE_BUDGET`): zona 16M, lotti 20M, edifici 8M,
  fattorie 1,5M, progetti 6M (51,5M in tutto; i test accettano zona ≤ 32M,
  lotti ≤ 40M, edifici ≤ 16M, fattorie ≤ 4M, progetti ≤ 12M, totale ≤ 64M).
- Pressione attuale: zona 504 sprite / 16,76M px su 16M, lotti 188 / 20,9M su
  20M, edifici 68 / 8,37M su 8M (LRU in tiro).
- Misure di riferimento: `drawScene` città densa zoom 1 = 1.699 chiamate
  (1.695 `drawImage`), 1,25–2,00 ms; `drawAnimations` 2.726 chiamate;
  primo frame a freddo 54–57 ms; città vetrina 36–40 ms a freddo e
  1,00–2,00 ms a caldo.
- Verifiche: 557 test motore, `scenecheck.js` 216, `uicheck.js` 8.

## Punti del piano

### Punto 0 — Banco, misure e tetti (prerequisito)

- Banco temporaneo (`beauty-preview`, poi tolto) e sonda in scratchpad: città
  vetrina con tutti i tipi — zone R/C/I livelli 1–4 e i 10 temi, servizi,
  impianti, monumenti, zone speciali, progetti, architetto, fattorie,
  cantieri — 1280×800, DPR 1× e 2×, zoom 0,65 / 1 / 1,55 / 2,2.
- Per ogni famiglia: ms di bake (primo sprite e a freddo), pixel medi per
  sprite, sprite e pixel in cache, scarti LRU; chiamate e ms di `drawScene` e
  `drawAnimations`.
- Tetti proposti: zona 16M → 20M, lotti 20M → 24M, edifici 8M → 12M, fattorie
  1,5M → 2M, progetti 6M → 8M (totale 51,5M → 66M); nel test dei budget
  (`tests/engine.test.ts` 6744–6750) il limite totale passa da 64M a 80M, gli
  altri restano.
- Criteri di accettazione per ogni punto: chiamate di scena e animazioni
  identiche (deterministiche), `drawScene` entro +5% o +0,2 ms, bake a freddo
  della vetrina ≤ 110 ms (una volta sola), pixel entro i tetti.

### Punto 1 — Ombre portate dalle sagome (tutti gli edifici)

Oggi l'ombra è un rombo: le torri non proiettano ombra e gli edifici bassi
sembrano tutti della stessa altezza. Nuovo: l'ombra è la sagoma
dell'edificio, spostata in basso a destra in proporzione all'altezza.

- `SHADOW` (`renderSpec.ts` riga 69): nuovi campi `castX` 0,46, `castY` 0,3
  (px di ombra per px di altezza), `castMax` 60, `castAlpha` 0,28,
  `castPasses` 3, `castSoft` 0,9; `scale` 1,08 → 1,04 e l'alpha del rombo di
  contatto 0,34 → 0,26 (resta il contatto, più stretto).
- `sprites.ts`: nuovo `castShadow(g, rise, ha, hb, paint)`:
  1. dipinge il painter in un canvas di lavoro (stessa scala, stessi margini),
     poi lo colora di `SHADOW.color` con `globalCompositeOperation = 'source-in'`
     e ripristina `source-over`;
  2. disegna la sagoma sul canvas finale traslata di
     `(min(castMax, rise × castX), min(castMax, rise × castY))` in
     `castPasses` passate (offset ±`castSoft` px, alpha 0,10 / 0,12 / 0,16)
     per il bordo morbido;
  3. `save`/`restore` attorno a ogni passata; chi ha `rise < 14` resta col solo
     rombo di contatto (parchi, stagni, piazzole).
- `makeSprite` (riga 919) e `makeTightSprite` (riga 878): il pittore passa per
  `castShadow`; i margini crescono — per gli edifici `padRight`/`padBottom`
  + `castMax × 0,5`, per gli sprite stretti l'ingombro si allarga a mano
  (`trackBounds` non vede `drawImage`). Per zone, lotti, fattorie e progetti
  la lunghezza segue `rise` del livello (`ZONE_RISE`, `lotRise`, 42/58,
  `h + 24`).
- Verifica: sonda pixel (pixel d'ombra a destra della base, nessuno in alto a
  sinistra, canvas più grande entro il tetto); `scenecheck.js`: «bake: l'ombra
  portata usa la sagoma (drawImage in basso a destra, tre passate, niente
  filtri)» e «bake: gli sprite bassi restano col solo contatto»; screenshot
  1× e 2,2× di torri, palazzine, capannoni, servizi.

### Punto 2 — Luce, biselli e occlusioni (tutti gli edifici)

- `LIGHT` (`renderSpec.ts` riga 32): nuovi campi `edgeLight` 0,34,
  `edgeShade` 0,28, `aoTop` 0,18, `aoBottom` 0,2, `groundBounce` 0,06,
  `skyRim` 0,1; `leftMul` 1,1 / `rightMul` 0,78 / `leftFalloff` 0,84 restano.
- `drawBox` (riga 133), per ogni edificio: bordo verticale esterno sinistro
  chiaro (1,2 px, dall'alto alla base) e destro scuro; fascia di occlusione
  sotto il tetto (12% dell'altezza, verso l'alto); luce di rimbalzo del prato
  sulla fascia bassa (12%); luce del cielo sul bordo alto delle facciate;
  ombra sotto cornici, pensiline e risalti.
- Tetti (`roofTiles`, `gableRoof`, `pyramidRoof`, `drawBox` con `top`):
  bordo sinistro chiaro, bordo destro in ombra, gocciolatoio, ombra sotto il
  colmo e occlusione nel risvolto.
- `plinth`/`shadowDiamond`: base più stretta e scura al centro, bordo morbido;
  il lastricato resta.
- Test motore sui nuovi campi (`edgeLight` in (0, 0,5), `aoTop` in (0, 0,3),
  somma dei pesi entro 1) e `scenecheck.js`: «edifici: bordo sinistro chiaro e
  destro scuro su ogni scatola», «edifici: occlusione sotto il tetto e rimbalzo
  del prato alla base».

### Punto 3 — Facciate, materiali e finestre (tutti gli edifici)

- `windowGrid` (riga 394): vetro con gradiente verticale (cielo in alto, stanza
  in basso, `createLinearGradient` sui due punti della finestra); infisso
  esterno per lato; architrave e davanzale con ombra sotto; tapparelle a metà
  su ~30% delle finestre (hash); luci accese con tre varianti (tenda chiara,
  stanza buia, luce fredda di schermo) e alone caldo sul muro accanto
  (`createRadialGradient`, notte); riflesso del sole su una finestra ogni 9.
- `glassWall` (riga 563): fasce di piano più marcate, montanti ogni 1–2
  colonne, riflesso del cielo in diagonale, luci interne diverse per piano,
  bordo della facciata in ombra.
- Materiali di `drawBox` (righe 178–300): mattoni con due tinte alternate per
  corso (±6%) e malta chiara; pietra con conci di misura diversa (corsi 4–7 px)
  e bisello chiaro/scuro; cemento con strisce verticali di sporco sotto le
  finestre; metallo con riflesso orizzontale, macchie di ruggine sotto i
  giunti; intonaco con crepe, macchie d'umidità alla base e sotto i davanzali.
- Nuovo `weathering` in `BAKE` (`renderSpec.ts` riga 160): strisce sotto i
  davanzali (alpha 0,1), muffa alla base (0,16), muschio sui tetti esposti
  (0,12), percentuali di tile da hash.
- `shopFront`/`entrance` (in `sprites.ts`): oggetti in vetrina, luce interna,
  ombra della pensilina; vicoli e ingressi secondari sui corpi laterali.
- `scenecheck.js`: «bake: finestre con gradiente e infisso», «bake: sporco
  sotto i davanzali e muffa alla base», «bake: vetrate delle torri con fasce e
  montanti».

### Punto 4 — Sagoma e massa: tutti i tipi

Rassegna dei pittori propri (righe 3094–4895), per famiglia:

- **Servizi civici** (`drawPolice`, `drawFire`, `drawHospital`, `drawSchool`,
  `drawUniversity`, `drawLibrary`, `drawMuseum`, `drawTheater`, `drawCathedral`,
  `drawStadium`, `drawPlaza`, `drawJail`, `drawCollege`): corpo articolato (ali,
  portico, torre scala), ingresso principale con gradini e pensilina, insegna,
  bandiera, giardino o parcheggio; due varianti visive per scuola, polizia,
  vigili, ospedale e parco (`buildingVariant(key, row, col)` da hash, chiave
  cache `b:{key}:{n}:{v}:{night}`).
- **Impianti e energia** (`drawCoal`, `drawOil`, `drawGas`, `drawNuclear`,
  `drawFusion`, `drawWind`, `drawSolar`, `drawMicrowave`, `drawIncinerator`,
  `drawWte`, `drawRecycling`, `drawTreatment`, `drawDesalination`,
  `drawWaterTower`, `drawPump`, `drawTower`): camini con anelli e luce rossa,
  torri di raffreddamento con vapore in `anim.ts`, cisterne, silos, tubazioni,
  tralicci, pannelli, pale.
- **Monumenti e attrazioni** (`drawTvTower`, `drawFerris`, `drawPyramid`,
  `drawArco`, `drawMarina`, `drawZoo`, `drawSportsPark`, `drawPlayground`,
  `drawPark`, `drawSmallPark`, `drawLargePark`, `drawFountain`,
  `drawParkPond`): dettagli propri (statue, giochi d'acqua, recinzioni, pali,
  insegne).
- **Trasporti e zone speciali** (`drawRail`, `drawSubway`, `drawBusStop`,
  `drawSubwayLink`, `drawOnRamp`, `drawSeaport`, `drawAirport`,
  `drawLandfill`, `drawWire`): pensiline, banchine, piste, hangar, cumuli.
- **Zone e lotti**: archetipi mancanti per i livelli 3–4 (podio, arretramento,
  corona, terrazza verde) e dettagli dei lotti per tutti i livelli.
- **Progetti a blocchi e architetto** (`getDesignSprite`,
  `getCustomBuildingSprite`): ereditano i punti 1–3; al progetto si aggiunge
  tetto con parapetto e impianti; **fattorie** (`paintFarm`): silos, fienile,
  trattore, recinzione.
- Costo memoria delle varianti: misurato al punto 0; se sfora il tetto edifici
  (12M), varianti solo per scuola, polizia, vigili, ospedale e parco.
- Verifica: rassegna a zoom 1× e 2,2× di ogni tipo (screenshot in
  `screenshots/`), `scenecheck.js` per famiglia, test motore sulla variante.

### Punto 5 — Notte e luci (tutti gli edifici)

- `withNight`/`NIGHT` (`renderSpec.ts` riga 618): finestre accese con tre
  varianti (tenda chiara, stanza buia, luce fredda), vetrine accese, insegne al
  neon con alone, lampioni dei lotti accesi, luci rosse su camini e antenne,
  alone caldo sul muro accanto (`createRadialGradient`), portone illuminato.
- Lo sprite notturno resta separato (`:n`) con la stessa geometria e la stessa
  ombra del giorno: misure del canvas identiche.
- `scenecheck.js`: «notte: finestre accese con tre varianti e alone sul muro»,
  «notte: vetrine e insegne accese», «notte: la sagoma notturna è uguale a
  quella del giorno»; screenshot notturno.

### Punto 6 — Prestazioni, memoria e verifica finale

- Misure accoppiate finali su tutte le voci del punto 0; tetti aggiornati
  (`SPRITE_CACHE_BUDGET`, test dei budget), `spriteCacheInfo()` con le voci
  nuove; chiamate `drawScene`/`drawAnimations` identiche; tempi entro +5% o
  +0,2 ms; primo frame a freddo misurato.
- `docs/spec/rendering.md`: tabella prima/dopo (pixel, tempi, chiamate),
  elenco dei campi nuovi di `LIGHT`/`SHADOW`/`BAKE`/`NIGHT`, test aggiunti.
- `docs/sc3000-analysis.md`: nuova revisione con richiesta, modifiche, sonde,
  test e schede.
- `docs/piano-grafica-edifici.md`: ogni punto segnato ✅ con i numeri misurati.
- Facoltativo (solo se le misure lo permettono): sprite a scala 3 dai 1,4× di
  zoom, solo in qualità piena (`RENDER_QUALITY.full`) e per gli edifici, con
  cache e tetto a parte; altrimenti si resta a 2 (a 2,2× l'ingrandimento è
  1,1×).

## Ordine e criteri di accettazione

- Ordine: 0 → 1 → 2 → 3 → 4 → 5 → 6. Ogni punto: misure prima/dopo sullo
  stesso banco, test motore, `scenecheck.js`, scheda, `npx tsc --noEmit`,
  `npx eslint src tests`, `run_app`, verifica visiva, commit, push, e2e live.
- Si accetta solo se: chiamate identiche, tempi entro +5% o +0,2 ms, pixel
  entro i tetti, nessun filtro canvas, nessun asset esterno, nessuna chiamata
  di disegno in più per frame.
- Se un punto sfora: prima si riduce il parametro (cast, passate, alpha), poi
  lo si limita al LOD di zoom alto, infine si alza il tetto con misura.

## Trappole da evitare

- `ctx.filter` non affidabile (Safari): solo gradienti, composite e passate.
- `globalCompositeOperation` va sempre riportato a `source-over` e racchiuso in
  `save`/`restore`; il canvas di lavoro è un `<canvas>` nuovo per sprite, mai
  condiviso tra chiamate.
- Le ombre non devono uscire dal canvas né finire sopra il costruito: la sagoma
  si disegna prima del corpo e con i margini calcolati da `castX`/`castY`.
- `trackBounds` non vede `drawImage`: negli sprite stretti l'ingombro si allarga
  a mano, altrimenti l'ombra viene tagliata.
- Non cambiare le chiavi delle cache esistenti senza motivo: variante e LOD
  entrano nella chiave solo dove servono (`b:{key}:{n}:{v}:{night}`).
- Non alzare i tetti senza misura; le chiavi restano stabili (niente
  `version`), il LRU resta in `pixelCache`.
- Aggiornare i numeri dei test esistenti che contano pixel, cache e misure
  (come nelle revisioni precedenti), non solo aggiungerne di nuovi.

## Esito (revisione 83)

Fatti i punti 0–5 e 6: tetti delle cache alzati (zona 20M, lotti 24M, edifici
12M, fattorie 2M, progetti 8M; test dei budget: somma ≤ 80M); ombra della
sagoma per tutti gli edifici (`paintWithCast`, tre passate morbide, `source-in`);
biselli, occlusioni, luce del cielo e rimbalzo del prato in `drawBox` e sulle
coste dei tetti; finestre con velo in gradiente, riflesso del sole, tapparelle,
sporco sotto i davanzali; materiali più ricchi (mattoni, pietra, cemento,
metallo con ruggine); muffa alla base e muschio sui tetti; tre varianti di luce
notturna e alone sul muro; alberi ai margini per servizi civici, impianti e
monumenti (`dressSite`).

Misure (banco `sprite_bench.js`, prima → dopo): edifici 161.062 → 198.935 px
medi (+23%), bake 14 → 24 ms; zone 39.642 → 65.592 px (+65%), 30 → 46 ms; lotti
86.620 → 146.257 px (+69%), 70 → 103 ms; cache edifici 60 sprite / 12,43M px su
12M, zona 3,94M su 20M, lotti 14,04M su 24M; chiamate di scena e animazioni
invariate. 559 test motore, 224 verifiche `scenecheck.js`, `run_app` ed e2e live
12/12. Rimandate: le due varianti visive per i servizi (memoria: la cache
edifici tiene 60 sprite su 102 del catalogo) e lo sprite a scala 3 dai 1,4× di
zoom.
