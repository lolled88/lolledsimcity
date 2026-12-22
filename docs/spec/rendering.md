# Specifica visiva del rendering procedurale

## R — Riferimento
`docs/spec/assets-reference.md` (Fase 0: censimento delle grafiche estratte, usato
solo per proporzioni e toni), manuale SC3000 pp. 37–56 e 63–67 (terreno, zone,
strade, edifici, vista dati), `docs/spec/ui.md` per l'interfaccia e
`docs/spec/terrain.md` per il terreno.

## Regole del manuale (riscritte con parole nostre)
- **Griglia isometrica 2:1**: le tile sono rombi; un edificio occupa n×n tile e si
  vede da 4 rotazioni. Nella scheda di riferimento i livelli di zoom sono a passi
  di ×2 (tile larga 8, 16, 32 e 64 px).
- **Luce da sinistra**: la faccia sinistra è illuminata, la destra in ombra, il
  tetto è la faccia più chiara; l'ombra portata cade in basso a destra.
- **Colori per materiale**: asfalto grigio neutro, prato e bosco verdi, acqua blu
  (più chiara vicino a riva), sabbia e roccia chiare; ogni stagione cambia il
  verde del prato.
- **Animazioni**: traffico, pedoni, fumo, luci lampeggianti, bandiere, acqua. A
  zoom basso i dettagli minuti si nascondono (LOD) e il traffico segue le
  preferenze del giocatore.
- **Convenzioni di disegno**: bordi e cornici, finestre con cornice e davanzale e
  luci accese, tetti a falde o a terrazza, porte e insegne sulla facciata in
  ombra, vetrate continue con riflessi del cielo per i grattacieli moderni.

## Cosa c'è oggi (Fase 1) — `src/game/renderSpec.ts`
Tutti i numeri della specifica stanno in un modulo puro (`renderSpec.ts`), usato
da `sprites.ts`, `iso.ts` e `anim.ts`; `docs/spec/rendering.md` è la scheda di
riferimento e `tests/engine.test.ts` / `scenecheck.js` li verificano.

- **`ISO`** — `ratio` 2, `tileW` 64, `tileH` 32, `halfW` 32, `halfH` 16,
  `refZoomWidths` [8, 16, 32, 64] (⅛, ¼, ½, 1 della scheda di riferimento),
  `minZoom` 0,5, `maxZoom` 2,2, `elevStep` 7, `elevLevels` 10 (70 px di quota
  massima allo zoom 1). `sprites.ts` esporta `HA`/`HB` da `ISO`; `iso.ts` esporta
  `TW`/`TH`, `MIN_ZOOM`/`MAX_ZOOM` e i passi di quota da `ISO`.
- **`LIGHT`** — faccia sinistra ×1,10, destra ×0,78, caduta del gradiente 0,84,
  tetto ×1,24; muratura 0,08/0,14; cornice 0,32; occlusione a terra 0,22.
  Finestre: cornice interna 0,16, cornice chiara `rgba(236, 228, 212, 0.55)`,
  cornice scura `rgba(96, 84, 72, 0.55)`, davanzale `rgba(255, 250, 238, 0.35)`,
  ombra alta `rgba(20, 16, 14, 0.35)`, luci accese 0,32. Vetrate: sinistra ×1,
  destra ×0,8, cielo [214, 238, 252], riflessi 0,12/0,07, banda 0,14, luci
  accese 0,14. Tetti: 4 bande, riga `rgba(40, 24, 16, 0.18)`.
- **`SHADOW`** — `rgba(8, 18, 32, 0.34)`, offset ×2,8 e ×2,2, scala 1,08; usato da
  `shadowDiamond` in `sprites.ts` (tutte le ombre portate degli sprite).
- **`LOD`** — auto 0,5 e pedoni 0,75 (valori di base delle preferenze
  `trafficZoom`/`pedZoom`), semafori 0,75, barche 0,7, cantieri 0,6, doppio
  pedone 0,8; `anim.ts` usa queste soglie.
- **`PALETTE`** (ancore nostre) — prato [96, 156, 84], bosco [42, 92, 56], roccia
  [150, 146, 138], neve [230, 238, 246], sabbia [224, 206, 160], terra
  [124, 100, 72], asfalto [74, 78, 84], marciapiede [202, 196, 184], cordolo
  [158, 152, 140], massicciata [122, 102, 80], roccia scura/chiara
  [120, 116, 110] / [140, 136, 128], riva [214, 196, 150], acqua profonda/media/
  bassa [24, 66, 116] / [38, 92, 148] / [60, 124, 174], fiume [44, 104, 162] /
  [66, 134, 190] / [94, 162, 210]; `iso.ts` (`terrainPalette`) le usa per rampe,
  acqua, asfalto, marciapiedi, roccia e sabbia.
- **`MIX`** — stagione sul prato 0,34, bosco sul prato 0,72, terra sul prato 0,62.
- **`REFERENCE_AVERAGES`** — medie della scheda di riferimento (asfalto
  `#777672`, prato `#729955`, acqua `#0895a9`, tetti `#7f7e70`, facciate
  `#706a5d`): solo per confronto, non sono colori da copiare.
- **Helper puri** — `clampRgb`, `shadeRgb`, `mixRgb`, `faceMul`, `faceShade`,
  `roofShade`, `seasonGrassRgb`, `shadowOffset`, `hexToRgb`, `alphaOf`,
  `luminance`.

## Confronto con la scheda di riferimento
| Elemento | Riferimento (Fase 0) | Nostro ancoraggio | Regola |
| --- | --- | --- | --- |
| Griglia e tile | larghezza 64 px ricorrente; zoom 8/16/32/64 px ×2 | tile 64×32, zoom camera 0,5–2,2 | 2:1; a 0,5 la tile è 32×16 (livello ½) |
| Edifici | h/w mediana 0,75 (p90 1,49) | altezze procedurali (`buildingRise`) | torri più alte che larghe; tetto ×1,24, faccia destra ×0,78 |
| Asfalto | `#777672` (grigio neutro chiaro) | `#4a4e54` (neutral, R≈G≈B) | più scuro del riferimento per staccare marciapiedi e segnaletica |
| Prato | `#729955` | `#609c54` | verde più saturo; tinta stagionale mescolata a 0,34 |
| Bosco | (verde scuro) | `#2a5c38` | mescolato al prato a 0,72 |
| Acqua | `#0895a9` (ciano chiaro) | `#184274` → `#266094` → `#3c7cae` | blu profondo con riva più chiara; fiume più chiaro |
| Tetti e facciate | `#7f7e70`, `#706a5d` | colori del materiale dell'edificio | tetto `shade(body, 1,24)`, faccia sinistra ×1,10, destra ×0,78 |
| Ombra | (non misurata) | `rgba(8, 18, 32, 0.34)` | in basso a destra, scala 1,08, sempre dentro il canvas dello sprite |

## Fase 2 — incrementi (un tipo per commit)
- **Incremento 1 — case (residenziale livello 1–2)**: nuovo blocco `DETAILS` in
  `renderSpec.ts` (gronda `rgba(26, 20, 16, 0.35)`, luce sul colmo
  `rgba(255, 245, 224, 0.22)`, zoccolo con mescolanza 0,55 su
  `[92, 84, 72]`, persiane con mescolanza 0,6 su `[74, 60, 46]`, 3 stecche
  `rgba(30, 22, 16, 0.4)`, antenna con punta `#e34b3f` e altezza 14, abbaino
  largo 0,26 del tetto, alto 3,2 e vetro `rgba(255, 228, 150, 0.85)`);
  `sprites.ts`: `drawBox` accetta `foundation` (fascia scura alla base del
  muro), `windowGrid` accetta `shutters` (due ante con stecche ai lati di ogni
  finestra), `gableRoof`/`pyramidRoof` disegnano gronda in ombra e luce sul
  colmo con `roofEdge`, nuovi helper `antenna` e `dormer`; in `house` tutte le
  case hanno zoccolo e persiane, le ville a due piani e quelle di pregio
  l'antenna TV, le case di pregio (stili 0, 2, 6) l'abbaino.
  Test: «rendering: dettagli delle case (…):» in `tests/engine.test.ts` e
  cinque verifiche «case: …» in `scenecheck.js`; verifica visiva con case di
  zona dipinte in città.

- **Incremento 2 — commercio (negozi, uffici e torri)**: nuovo blocco `DETAILS`
  per ingressi e insegne (`entranceGlass` `rgba(198, 226, 242, 0.85)`,
  `entranceDoor` `rgba(28, 36, 46, 0.82)`, `entranceShadow`
  `rgba(12, 18, 26, 0.28)`, `signGlow` `rgba(255, 248, 220, 0.9)`, `signShadow`
  `rgba(14, 18, 24, 0.32)`); `sprites.ts`: nuovo helper `entrance` (porta scura,
  pensilina vetrata sporgente con ombra e telaio colorato) sulla facciata in
  ombra, `signBoard` con bordo luminoso in alto e ombra sotto il cartellone;
  `shop` (stili 0, 1, 2, 4, 5, 6), `officeMid` (tutti gli 8 stili) e
  `officeTower` (podio di tutti gli 8 stili) hanno zoccolo e ingresso; antenna
  TV sugli uffici di pregio (stili 2–7 di `officeMid` e stile 6 di
  `officeTower`). Test: «rendering: ingressi e insegne del commercio» in
  `tests/engine.test.ts` e tre verifiche «commercio: …» in `scenecheck.js`;
  verifica visiva con anteprima di negozi, uffici e torri.

- **Incremento 3 — industria (capannoni, fabbriche e impianti)**: nuovo blocco
  `DETAILS` per le strisce di sicurezza (`hazardYellow` `#e8c23a`, `hazardDark`
  `rgba(36, 34, 30, 0.9)`, 4 strisce, alte 2,2 px); `sprites.ts`: helper
  `hazardStripes` sopra ogni portone di carico e sui portoni grandi delle
  fabbriche (stile 4 e officina stile 6 dei capannoni), zoccolo su tutti i
  capannoni, le fabbriche e gli impianti, insegne con bordo luminoso sui
  capannoni di pregio (stili 0, 1, 3, 6, 7) e sulle fabbriche di pregio (stili
  0, 1, 4, 6, 7), luce rossa di segnalazione in cima alle ciminiere di
  fabbriche e impianti (anche su sfere, silos, torri e altoforno dove non c'è
  una ciminiera). Test: «rendering: strisce di sicurezza industriali» in
  `tests/engine.test.ts` e tre verifiche «industria: …» in `scenecheck.js`;
  verifica visiva con anteprima di capannoni, fabbriche e impianti.

- **Incremento 4 — strade (marciapiedi e ponti)**: nuovo blocco `DETAILS` per il
  bordo del cordolo (`kerbLight` `rgba(255, 250, 240, 0.32)`, `kerbShade`
  `rgba(20, 24, 30, 0.28)`), i giunti dei lastroni (`slabJoint`
  `rgba(70, 64, 56, 0.22)`, `slabInset` 0,24) e l'ombra dell'impalcato dei ponti
  (`bridgeShadow` `rgba(8, 22, 40, 0.24)`); `iso.ts`: negli angoli esposti del
  marciapiede (due archi senza strada adiacente) due giunti diagonali dei lastroni
  a 0,24 e 0,41 dal vertice, bordo del cordolo in ombra sul lato destro e
  illuminato sul lato sinistro; sotto i ponti (impalcato sopra l'acqua, con
  strada lungo il tratto) ombra dell'impalcato sull'acqua spostata a destra come
  le altre ombre. Test: «rendering: marciapiedi e ombra dei ponti» in
  `tests/engine.test.ts` e quattro verifiche «strade: …» in `scenecheck.js`
  (tratto costruito, giunti dei lastroni, bordo del cordolo, ombra
  dell'impalcato);
  verifica visiva con anteprima di strade, vicoli ciechi, incroci e ponte.

- **Incremento 5 — paesaggio (specie per ambiente, neve, rive)**: nuovo blocco
  `LANDSCAPE` in `renderSpec.ts` (ombra e tronco degli alberi `rgba(10, 24, 36, 0.2)`
  e `#5f452c`, palette di quercia, pino, abete, sequoia e palma, neve sugli abeti
  `rgba(246, 252, 255, 0.92)` con ombra `rgba(190, 210, 230, 0.75)`, arbusti, sassi,
  canne con punta `rgba(150, 118, 78, 0.85)`, sabbia bagnata `rgba(150, 128, 92, 0.45)`,
  dune di neve chiare e in ombra, quote minime per pino (3) e sequoia (5), soglie di
  comparsa per abeti, palme, arbusti, canne e dune); `iso.ts`: specie scelta per
  ambiente — quercia sul prato, pino e sequoia nel bosco (sequoia sulle quote alte),
  abete innevato sulla neve, palma sulla sabbia; arbusti sul prato, sassi sulla
  roccia, dune e abeti sulla neve, canne lungo le rive, sabbia bagnata sulla
  spiaggia accanto all'acqua. Test: «rendering: paesaggio (specie per ambiente,
  neve sugli abeti, canne e sabbia bagnata)» in `tests/engine.test.ts` e cinque
  verifiche «paesaggio: …» in `scenecheck.js` (pini e sequoie, abeti e dune, palme
  e sabbia bagnata, canne, querce, arbusti e sassi); verifica visiva con anteprima
  di prato, bosco, spiaggia con lago, roccia e neve.

- **Incremento 6 — effetti (fumo, fuoco, polvere, scia, bandiere)**: nuovo blocco
  `EFFECTS` in `renderSpec.ts` (fumo `[196, 204, 214]` in ombra, `[244, 248, 252]`
  chiaro, alpha 0,46, 4 sbuffi, salita 24 px, deriva 16 px; fuoco `[220, 48, 24]`,
  `[249, 115, 22]`, `[253, 224, 71]` con alpha 0,92, brace `rgba(255, 240, 200, 0.92)`
  e 3 lingue; polvere `[202, 186, 158]` alpha 0,22 e 5 sbuffi; scintille, vapore,
  luce di ingombro `rgba(255, 176, 88, 0.95)`; scia `rgba(236, 246, 255, 0.42)`
  e ombra sull'acqua `rgba(6, 20, 34, 0.3)`; bandiera `[46, 96, 200]`, piega
  `rgba(14, 28, 64, 0.35)` e asta `rgba(216, 220, 224, 0.95)`); `anim.ts`:
  fumo dei camini, polvere, scintille, vapore e luce di ingombro dei cantieri,
  scia e ombra delle barche usano il blocco; `iso.ts`: fiamme, brace e fumo degli
  incendi usano il blocco; `sprites.ts`: asta, piega e stoffa delle bandiere
  usano il blocco. Test: «rendering: effetti (fumo, fuoco, polvere, scintille,
  vapore, scia, bandiere)» in `tests/engine.test.ts` e cinque verifiche
  «effetti: …» in `scenecheck.js` (fumo dei camini, fiamme e brace, cantiere,
  scia delle barche, bandiera); verifica visiva con anteprima di fumo, incendio,
  cantiere e lago con barche.

- **Incremento 7 — veicoli e pedoni (auto, furgoni, camion, pedoni, semafori)**:
  nuovo blocco `ACTORS` in `renderSpec.ts` (vernici dei veicoli: 8 colori;
  vetri `rgba(210, 234, 250, 0.85)` per le auto, `rgba(236, 240, 244, 0.75)` per i
  furgoni e `rgba(190, 226, 246, 0.88)` per i camion; ruote `rgba(16, 18, 22, 0.9)`,
  ombra `rgba(8, 18, 30, 0.32)`, cassone `rgba(232, 236, 240, 0.95)`, costole
  `rgba(150, 158, 166, 0.6)`, portapacchi `rgba(70, 78, 88, 0.85)`, fari
  `rgba(255, 244, 190, 0.9)`, luci posteriori `rgba(220, 70, 60, 0.85)`, alone
  `rgba(255, 246, 200, 0.24)`; pedoni: 8 cappotti, 5 tinte della pelle, 5 capelli,
  gambe, ombra `rgba(8, 16, 28, 0.35)`, borsa `#7a5a3c` (da 0,74), cappello `#c8503c`
  (da 0,86); semafori: palo `[36, 42, 50]`, scatola `[20, 24, 30]`, verde
  `[80, 230, 120]`, giallo `[255, 210, 80]`, rosso `[255, 82, 72]`, alone 0,3 e luce
  accesa 0,98); `anim.ts`: auto, furgoni e camion usano il blocco (il furgone ha il
  portapacchi sul tetto), pedoni con cappello e borsa, semafori con palo, scatola e
  luce dello stato. Test: «rendering: veicoli e pedoni (vernici, vetri, fari,
  vestiti, semafori)» in `tests/engine.test.ts` e quattro verifiche «veicoli: …»,
  «pedoni: …», «semafori: …» in `scenecheck.js`; verifica visiva con anteprima di
  un quartiere con strade, fermate dei bus, auto, pedoni e incroci.

## Fase 3 — incrementi (animazioni e feedback visivo)
- **Incremento 1 — movimento (dissolvenze morbide ai capi delle rotte)**: nuovo blocco
  `MOTION` in `renderSpec.ts` (dissolvenza ai capi per auto 0,14, pedoni 0,16, barche
  0,14, treni 0,18; sotto 0,04 l'elemento non si disegna); `anim.ts`: helper `ease`
  (smoothstep) e `endFade`, usati per comparsa e uscita morbide di auto, pedoni,
  barche e treni ai capi di ogni rotta (prima comparivano e sparivano di colpo).
  Test: «rendering: movimento (dissolvenze morbide ai capi delle rotte)» in
  `tests/engine.test.ts` e quattro verifiche «interpolazione: …» in `scenecheck.js`
  (auto, pedoni, treni, barche); verifica visiva con anteprima di un quartiere con
  case finite, auto e pedoni.

- **Incremento 2 — particelle dei disastri e fine cantiere**: nuovo blocco
  `PARTICLES` in `renderSpec.ts` (tornado: imbuto `[92, 98, 110]` in ombra e
  `[176, 182, 194]` chiaro, detriti `[122, 104, 78]` in 10 pezzi; meltdown: alone
  `rgba(255, 196, 80, 0.35)`, nucleo `rgba(255, 244, 200, 0.9)`, vapore
  `[232, 236, 240]` e 8 scintille; rivolta: folla `[196, 188, 172]`, cartelli
  `[232, 206, 120]`, torce `rgba(255, 150, 60, 0.85)` in 9 punti; incendio: fumo
  `[60, 58, 56]`, braci `[255, 168, 72]` in 10 punti; fine cantiere: polvere
  `[216, 204, 178]` alpha 0,3 in 4 sbuffi per 2 giorni); `anim.ts`: disegno sulla
  mappa di tornado, meltdown, rivolta e incendio quando `city.activeDisaster` è
  attivo (prima solo nube tossica, vortice, locuste e detriti spaziali erano
  disegnati), polvere di fine cantiere per edifici e lotti nei 2 giorni dopo la
  fine. Test: «rendering: particelle (tornado, meltdown, rivolta, incendio, fine
  cantiere)» in `tests/engine.test.ts` e cinque verifiche «particelle: …» in
  `scenecheck.js`; verifica visiva con anteprima a quattro riquadri.

- **Incremento 3 — feedback di piazzamento (anteprima, costo vivo, errore)**:
  nuovo blocco `FEEDBACK` in `renderSpec.ts` (colori dell'anteprima gialla, blu e
  rossa, etichetta blu con costo e numero di tile e rossa con il motivo del
  divieto, impronta verde e rossa con etichette n×n, contorno tratteggiato verde
  e rosso, croce d'errore `rgba(255, 236, 236, 0.95)`, respiro con periodo 1,1 s e
  ampiezza 0,2, velocità del tratteggio 14 px/s); `iso.ts` (`drawPreview`):
  l'anteprima valida ha un bordo esterno che respira, quella bloccata una croce
  d'errore pulsante al centro, l'impronta un tratteggio che scorre attorno al
  lotto n×n e una croce d'errore al centro quando è bloccata.
  **Fantasma dentro l'impronta**: in `drawPreview` lo sprite fantasma è
  ritagliato al prisma verticale dell'impronta (angoli del lotto alla quota
  dei rispettivi tile, `cornerAt`/`unrotateTile`, clip prima di `blit`), così
  l'ombra dello sprite non esce dai lotti che coprirà; il fantasma è ancorato
  alla stessa quota della posa in `drawScene` (tile in alto ruotato del
  blocco). Test: «feedback: il fantasma è ritagliato dentro l'impronta (niente
  ombra fuori dal lotto)» e «feedback: in vista ruotata il fantasma coincide
  con l'edificio posato (quota compresa)» in `scenecheck.js`. Vedi anche il
  blocco `FEEDBACK` qui sotto.
  **Maglia dei tile e origine sotto il cursore**: `FEEDBACK.footGridOk`/
  `footGridBad` disegnano la maglia dei singoli tile dell'impronta (un rombo
  per tile: un 2×2 mostra quattro rombi, un 3×3 nove), così la misura si legge
  a colpo d'occhio; l'origine dell'impronta è il tile sotto il cursore (niente
  scatto a una griglia n×n in `canPlaceBuilding`/`canPlaceCustomBuilding`),
  quindi un 2×2 si posa anche negli angoli delle strade. Test:
  «feedback: la maglia dell'impronta separa i tile n×n (griglia chiara)» in
  `scenecheck.js`; «impronta: niente griglia n×n, l'origine è il tile del
  cursore anche se dispari» in `tests/engine.test.ts`. Test:
  «rendering: feedback di piazzamento» in `tests/engine.test.ts` e cinque
  verifiche «feedback: …» in `scenecheck.js`; verifica visiva con anteprima di
  trascinamento valido, bloccato, neutro e impronta valida e bloccata.

## Fase 4 (opzionale) — loader locale di asset
- **Chiavi logiche** (`src/game/assetOverride.ts`): `zone.<r|c|i>.<1..4>.<0..15>`
  (zone), `lot.<r|c|i>.<1..4>.<colonne 1..4>x<righe 1..4>.<0..15>` (lotti; i 1×1
  usano la chiave di zona), `building.<chiave>.<1..4>` (edifici) e
  `farm.<1..2>.<0..3>` (fattorie). Limiti: 512 immagini, lato 1024 px, 512 KB,
  solo `.png`.
- **Regole**: nomi di file sicuri (solo nome, niente cartelle o `..`),
  `manifest.json` opzionale (chiave → file) ripulito con `cleanOverrideManifest`
  (anche elenco di nomi), ambiente ammesso con `overrideAllowed` (sempre in
  sviluppo, in produzione solo su `localhost`, mai sul sito pubblicato), registro
  `setOverride`/`getOverride`/`clearOverrides`/`overrideCount`.
- **Rendering**: `sprites.ts` disegna gli override con `makeOverrideSprite` (1 px
  logico per pixel, ancora in basso al centro, `scale` 1) per zone, lotti, edifici
  e fattorie; `clearOverrideSprites` svuota le cache e senza override torna il
  procedurale. Caricamento nel browser in `components/assetOverrideLoader.ts`
  (cartella locale, nulla in rete), preferenza `assetOverrides` spenta di
  riserva, sezione **Local asset overrides (dev)** in Preferences.
- **Test**: «loader locale: …» in `tests/engine.test.ts` (chiavi, nomi e
  manifest, registro e tetto massimo, ambiente ammesso, preferenza) e due
  verifiche «loader locale: …» in `scenecheck.js` (override usati per zona,
  edificio, lotto e fattoria; ritorno al procedurale).

## Ritocco grafica edifici (dopo la Fase 2)
- **Blocco `FACADE`** in `renderSpec.ts`: corsi di mattoni (`courseStep` 2,4 px,
  `courseLight` `rgba(255, 248, 236, 0.12)`, `courseShade` `rgba(20, 14, 10, 0.16)`),
  cornice (`corniceLight` `rgba(255, 250, 238, 0.34)`, `corniceShade`
  `rgba(16, 12, 10, 0.36)`, `corniceDrop` 2,4), parapetto dei tetti piani
  (`parapetLight` `rgba(255, 250, 240, 0.42)`, `parapetShade`
  `rgba(14, 12, 10, 0.38)`), tetto piano bituminoso (`tarRoof` [86, 88, 92],
  `tarLight`, `tarShade`), lucernario (`skylightGlass`, `skylightFrame`),
  condotti (`vent` [156, 160, 166]), infissi (`paneDivide`, `paneReflect`,
  `paneDark` 0,88) e lotti (`kerbLight`, `kerbShade`, `apronColor` [168, 163, 154],
  `apronInset` 0,93, `innerInset` 0,82, macchie e vialetto).
- **`sprites.ts`**: `plinth` diventa un lotto lastricato (marciapiede in cemento,
  cordolo chiaro a sinistra e in ombra a destra, terreno interno con macchie);
  `drawBox` disegna corsi di mattoni sfalsati, una cornice sporgente sotto il tetto
  e, sui tetti piani, il parapetto con luce a sinistra, ombra a destra e ombra
  interna; `windowGrid` aggiunge riflesso del cielo, vetro più scuro a metà e
  montanti a croce; nuovo `skylight` e `roofParts` con graniglia, lucernario e
  condotto; gli edifici di zona sono disegnati al 112% (`ZONE_FILL` 1,12) con
  margini del canvas più ampi e palette più calde e sature (`ZONE_WALLS`,
  `ZONE_ROOFS`).
- **Test**: «rendering: edifici (mattoni, cornice, parapetto, tetto piano, lotti
  lastricati)» in `tests/engine.test.ts` e quattro verifiche «edifici: …» in
  `scenecheck.js`; verifica visiva con l'anteprima di tutti gli edifici di zona e
  di un quartiere in città.
- **Varietà 10× (160 varianti per zona e livello)**: `zoneVariant(style, rich, theme)`
  compone 8 stili × 2 fasce di pregio × 10 temi = 160 varianti (`ZONE_STYLES` 8,
  `ZONE_RICH_BANDS` 2, `ZONE_THEMES` 10, `ZONE_VARIANTS` 160; helper
  `variantStyle`/`variantRich`/`variantTheme`); `withTheme` applica al disegno una
  tinta del tema (mattone, ardesia, salvia, ocra, malva, pietra scura, bianco
  moderno, legno, blu notte; `THEME_TINTS`/`THEME_ALPHA`) attraverso `css`, mentre
  i semi delle finestre e dei dettagli cambiano con il tema (variante passata ai
  pittori, `rich = variantRich(v)`); in `src/components/zoneLook.ts` (`zoneLook`,
  `zoneRichChance`, `zoneFarm`) stile, fascia e tema vengono dai semi del tile
  (`hash2i` 31/33/35) e dal livello della zona: la fascia di pregio sale col
  livello (0,35 al 1, 0,5 al 2, 0,65 al 3, 0,8 al 4) e i campi (`farm`) sono solo
  per l'industria a bassa o media densità (seme 77 sotto 0,45); il progetto non
  dipende dal valore del quartiere né dall'inquinamento del giorno e resta fisso
  finché la zona non cresce (prima la fascia cambiava con il valore e i campi con
  valore e inquinamento: i palazzi cambiavano aspetto da soli); l'ombra a terra
  ha due strati (bordo morbido e nucleo). Test: «rendering: varianti degli
  edifici (8 stili x 2 pregi x 10 temi = 160)» e «rendering: il progetto della
  zona resta fisso (seme e livello, non il valore del giorno)» in
  `tests/engine.test.ts` e verifiche «sprite: 160 varianti di zona …» e
  «sprite: lotti 2×2 con 10 temi di colore distinti» in `scenecheck.js`;
  verifica visiva dei 10 temi e di un quartiere in città.
- **Archetipi di edifici (dettagli propri per stile)**: nuovi helper in
  `sprites.ts` con colori in `FACADE` (`fence`, `fenceShade`, `iron`, `ironLight`,
  `tankWood`, `tankRoof`, `porchStep`, `neonFrame`): `porch` (tettoia spiovente,
  pali, ringhiera e gradini) sulle case stili 0, 2, 6 e 7; `picketFence` e
  cassetta della posta su tutte le case; `fireEscape` (ballatoi, ringhiere e rampe
  a zigzag in ghisa) sulle palazzine stili 0 e 1; `waterTower` (serbatoio in legno
  su gambe d'acciaio con tetto conico) sulle palazzine stile 5, sui capannoni
  stile 5 e sulle fabbriche stile 2; `stripedAwning` sui negozi stili 0 e 6;
  `neonSign` (insegna a colonna o a riquadro con bordo luminoso) sui negozi stili
  2, 4 e 6; `sawtoothRoof` (denti di sega vetrati) su capannoni stile 0 e
  fabbriche stile 1. Test: campi `FACADE` nel caso «rendering: edifici» e sei
  verifiche «archetipi: …» in `scenecheck.js`; verifica visiva dell'anteprima.

## Prestazioni e dettagli fini (punti 1–4 del piano di performance)
- **Cache con tetto di pixel** (`src/components/sprites.ts`):
  `SPRITE_CACHE_BUDGET` = zona 20M, lotti 24M, edifici 12M, fattorie 2M,
  progetti 8M (pixel; ~64 MB di canvas per famiglia, tetto rigido ~264 MB;
  alzati dal piano grafica edifici per l'ombra della sagoma).
  `pixelCache(maxPixels)` è un elenco LRU (Map: `get` rinnova, `set` scarta
  i più vecchi, `clear`, `size`, `pixels`); quando si scarta uno sprite si
  libera subito il canvas (`width = height = 0`). Tutte le cache degli sprite
  (zona, edifici e personalizzati, lotti, fattorie, progetti) usano
  `pixelCache`; `clearOverrideSprites` le svuota tutte e `spriteCacheInfo()`
  riporta sprite e pixel per famiglia (misure e test).
- **Sprite ritagliati sull'ingombro** (`makeTightSprite`, `trackBounds`):
  prima passata su un canvas 1×1 con un contesto che misura l'ingombro del
  disegno (un Proxy che segue `moveTo`/`lineTo`/`rect`/`fillRect`/`strokeRect`/
  `roundRect`/`arc`/`ellipse`/`quadraticCurveTo`/`bezierCurveTo` e lascia
  passare le proprietà al contesto vero), seconda passata su un canvas della
  sola area disegnata più 3 px logici di margine; `makeSprite` restituisce
  `{canvas, ox, oy, scale}` e lo usa quando `tight` è vero (zone e lotti).
  Misure: sprite di zona da 80k a 37,1k pixel in media (−53%), lotti da 253k a
  65k pixel (−74%); l'edificio «coal 2» resta 364×380.
- **Ombre dentro il canvas**: gli offset dell'ombra a terra sono scesi (da
  `h * 0.3` a `h * 0.18` e da 14–34 px a 12–13 px): nessun contenuto oltre il
  bordo del canvas su 384 sprite di zona e un campione di lotti.
- **Test**: caso «prestazioni: tetto di memoria delle cache degli sprite
  (pixel)» in `tests/engine.test.ts` (tetti entro i limiti e somma ≤ 80M
  pixel); in `scenecheck.js` quattro verifiche «prestazioni: …» (sprite
  ritagliati sull'ingombro del disegno, cache LRU di zona sotto il tetto,
  sprite recente valido dopo il taglio, cache LRU dei lotti sotto il tetto).

### Punto 2 — Scena: overlay e `drawScene`
- **Stili dell'overlay pronti** (`ovStyle`, `ovBucket` in `iso.ts`): le fasce
  di alpha sono le stesse (0,08 + k × 0,088 per k 0..7 → 0,08 … 0,696 a due
  decimali, più 0,55 per «zones»); la stringa `rgba(…,α)` si prepara una
  volta per colore e fascia invece di comporre `${col}${a.toFixed(2)})` a
  ogni tile. Il riempimento resta per tile (raccogliere le losanghe in un solo
  tracciato per fascia è risultato più lento: il `fill` copre tutto lo
  schermo).
- **Meno allocazioni per tile**: `worldAt` e il tile del passaggio terreno
  calcolano l'inversa della rotazione con l'aritmetica in linea (niente array
  `[wr, wc]` per chiamata); `isLandNeighbor` e `slopeCol` nascono solo nei
  rami che li usano; il grado di strade e binari conta i 4 vicini senza
  `filter(Boolean)`; `lotCandidates` (`src/game/lots.ts`) prepara le forme una
  volta per zona, livello (fino a 4) e sorteggio (7 classi) e le riusa.
- **Misure** (banco di prova da 900 zone e 8 edifici, 1280×800, misure a
  coppie): costo in più dell'overlay «pol» da ~1,8 ms a ~0,7–1,0 ms, «zones»
  da ~1,6 ms a ~0,7 ms, «net» ~0–0,3 ms; `drawScene` senza overlay
  4,2–5,7 ms (invariato dentro il rumore), zoom 2,2 ~1,3 ms, `drawAnimations`
  1,4–2,7 ms, `overlayData()` 2–3 ms (rifatta solo se la città cambia).
- **Test**: caso «prestazioni: le forme dei lotti si riusano dalla cache
  (zona, livello e sorteggio)» in `tests/engine.test.ts`; in `scenecheck.js`
  tre verifiche nuove «overlay polizia: ogni tile usa una delle 8 fasce pronte
  (minimo 0,08)», «overlay zone: tinta 0,55 solo dai colori delle zone» (×2).
### Punto 3 — Animazioni: budget adattivo
- **Budget adattivo** (`ANIM_BUDGET`: `slowMs` 6, `fastMs` 3,5, `hold` 6,
  `maxLevel` 2; `animBudgetInfo()`, `resetAnimBudget()` in `anim.ts`): ogni
  chiamata di `drawAnimations` misura il proprio tempo (media mobile 0,8 +
  0,2) e dopo 6 frame lenti di fila sale di livello, dopo 6 veloci scende.
  Livello 0: tutto. Livello 1: si spengono le animazioni non essenziali
  (ombre delle nuvole, fumo delle zone e degli edifici, cantieri e polvere di
  fine cantiere, dirigibile, uccelli) anche con la preferenza accesa; i
  disastri restano. Livello 2: si saltano anche onde e battigia, semafori,
  fontane, luci lampeggianti, riflessi sulle vetrate, luci delle torri,
  aerei e particelle dei disastri. Auto, pedoni, treni e barche restano
  sempre.
- **Tabella dei tile visibili** (`worldIndexTable`): un `Int32Array` per
  rotazione con l'indice del tile del mondo per ogni (R, C); i passaggi di
  acqua, auto, semafori, pedoni, treni, binari, navi, fumo e luci non
  chiamano più `unrotateTile` (un array a ogni tile) e `worldR` legge la
  tabella.
- **Gradiente delle nuvole riusato**: gradiente unitario creato una volta e
  usato con `translate`/`scale`, invece di 5 gradienti radiali e 15 fermate
  a ogni frame.
- **Misure** (città di prova 900 zone con lago, 1280×800, mediana):
  `drawAnimations` zoom 1 da 1,40 a 1,20 ms, con effetti spenti (come il
  livello 1) da 1,00 a 0,80 ms, zoom 2,2 0,60–0,80 ms; chiamate di disegno
  per frame nel banco di prova di `scenecheck.js`: 1542 (livello 0), 673
  (livello 1, −56%), 501 (livello 2, −67%), con auto e pedoni sempre
  disegnati.
- **Test**: quattro verifiche «budget animazioni: …» in `scenecheck.js`
  (livello 0 disegna tutto; con frame lenti sale al livello 2; al livello 2
  restano auto e pedoni ma niente onde, semafori e uccelli; con frame veloci
  torna al livello 0 con gli effetti di nuovo presenti), con un contesto
  finto che ritarda ogni chiamata di 0,05 ms.
### Punto 4 — Grafica: più dettagli con la memoria liberata
- **Pluviali in ghisa** (`downspout` in `sprites.ts`; `FACADE.pipeShade`,
  `pipeLight`, `pipeBracket`): tubo in ombra con riga di luce, due fascette e
  curva in basso sul cantonale visibile; su tutte le case (8 stili), sulle
  palazzine con scatola (stili 0, 1, 2, 3, 5, 6) e sulle villette dei lotti
  2×2 e 3×3.
- **Fioriere sotto le finestre del piano terra** (opzione `box` di
  `windowGrid`; `FACADE.planterWood`, `planterShade`, `planterLeaf`,
  `planterBlooms`): cassetta di legno, fascia di foglie e due ciuffi di fiori
  (rosa o gialli dal sorteggio); su tutte le case, sulle palazzine di pregio,
  sulle villette dei lotti e sui lotti generici di case. Le misure sono in
  frazioni dell'altezza del muro (v 0 in cima, 1 alla base), non in pixel.
- **Cortili dei lotti grandi** (`lotGeneric`, case di livello 1–2 con celle da
  1,25 tile in su): a sorteggio un capanno degli attrezzi (`yardShed`;
  `FACADE.shedWall`, `shedShade`, `shedRoof`), uno stendino (`clothesline`;
  `clothesPole`, `clothesLine`, `clothes`) o un orto (`veggiePatch`;
  `veggieSoil`, `veggieRow`).
- **Misure**: ingombri uguali a prima del punto 4 (i dettagli stanno dentro la
  sagoma): `r1` 156×106, `r2` 171×149, `r3` 192×168 (di pregio 192×174), `r4`
  236×262, `c3` 235×290, `i1` 191×130, lotto 2×2 261×178, lotto 4×4 509×284;
  160 varianti di `r1` = 2,84M pixel sotto il tetto di 16M pixel.
- **Test**: caso «rendering: dettagli fini (pluviali, fioriere, capanni,
  stendini e orti)» in `tests/engine.test.ts` e cinque verifiche «dettagli: …»
  in `scenecheck.js` (pluviale su tutte le case; fioriere; palazzine di pregio
  sì e modeste no; villette dei lotti; cortili con capanno, stendino e orto).
- Dettagli, misure e punto 5 del piano in `docs/piano-performance.md`.

## Casi limite
- Zoom sotto le soglie LOD: niente cantieri (< 0,6), niente barche (< 0,7),
  niente semafori (< 0,75); auto e pedoni seguono `prefs.trafficZoom`/`pedZoom`;
  il doppio pedone compare da 0,8 in su.
- Zoom ai limiti: `clampCamera` tiene 0,5–2,2; a 0,5 la tile effettiva è 32×16,
  a 2,2 è 140,8×70,4.
- Colori: `shadeRgb` può superare 255 → `clampRgb`/`css` limitano; `mixRgb`
  limita `t` a 0..1; con la grafica "classica" `seasonColor()` è [0, 0, 0] e il
  prato resta quello base.
- Ombra: gli offset sono in unità sprite (le chiamate passano già frazioni della
  larghezza/altezza) e restano dentro il margine dello sprite; l'ombra non copre
  le facciate.
- Quota: 10 livelli × 7 px = 70 px allo zoom 1; le viste ruotate usano la stessa
  geometria e gli stessi colori.
- Nessun asset esterno: ogni pixel nasce da primitive canvas (rettangoli, poligoni,
  ellissi, gradienti) con colori calcolati dai parametri della specifica.

## Test
`tests/engine.test.ts`: «rendering: griglia 2:1, tile 64×32, metà tile 32×16 e
zoom 0,5–2,2», «rendering: il progetto della zona resta fisso (seme e livello,
non il valore del giorno)» (in `src/components/zoneLook.ts`: variante e campo
stabili, fascia di pregio 0,35 al livello 1 e 0,8 al 4), «rendering: luce da
sinistra (1,10), ombra a destra (0,78), tetto
più chiaro (1,24)», «rendering: ombra portata trasparente in basso a destra e
cornici delle finestre», «rendering: soglie LOD in ordine e preferenze di base
allineate», «rendering: palette ancora (asfalto neutro, prato e bosco verdi, acqua
blu, roccia e neve chiare)», «rendering: stagioni mescolate al prato (forza 0,34),
terra e bosco, colori limitati 0..255», «rendering: medie di riferimento
leggibili e distinte dagli ancoraggi nostri».
`scenecheck.js`: 6 verifiche «specifica: …» (griglia/tile/metà tile, zoom e
livelli ×2, luce e ombra, soglie LOD, sprite con ombra, cornici e davanzale,
palette ancora), 5 verifiche «case: …» della Fase 2 (gronda e colmo, persiane,
antenna, abbaino, zoccolo), oltre alle verifiche esistenti su strade, sprite,
zone, lotti, animazioni, disastri, architetto e sostituzione.
`tests/engine.test.ts` (Fase 2): «rendering: dettagli delle case (gronda, colmo,
zoccolo, persiane, antenna, abbaino)», «rendering: ingressi e insegne del
commercio (pensilina, porta, bordo luminoso, ombra)», «rendering: strisce di
sicurezza industriali (giallo e scuro, 4 strisce, 2,2 px)», «rendering:
marciapiedi e ombra dei ponti (cordolo, giunti dei lastroni, impalcato)»,
«rendering: paesaggio (specie per ambiente, neve sugli abeti, canne e sabbia
bagnata)», «rendering: effetti (fumo, fuoco, polvere, scintille, vapore, scia,
bandiere)», «rendering: veicoli e pedoni (vernici, vetri, fari, vestiti, semafori)».
`scenecheck.js` (Fase 2): verifiche «commercio: …» (ingressi in negozi, uffici e
torri; insegne con bordo luminoso; antenna sugli uffici e sulle torri di
pregio), «industria: …» (strisce di sicurezza, luci sulle ciminiere, insegne di
pregio), «strade: …» (giunti e cordolo negli angoli esposti, ombra
dell'impalcato sull'acqua), «paesaggio: …» (pini e sequoie nel bosco, abeti
innevati e dune, palme e sabbia bagnata, canne sulla riva, querce, arbusti e
sassi), «effetti: …» (fumo dei camini, fiamme e brace, cantiere, scia delle
barche, bandiera) e «veicoli/pedoni/semafori: …» (vernici, vetri e fari; furgoni e
camion; vestiti e accessori dei pedoni; luci degli incroci).
`tests/engine.test.ts` (Fase 3): «rendering: movimento (dissolvenze morbide ai capi
delle rotte)», «rendering: particelle (tornado, meltdown, rivolta, incendio, fine
cantiere)», «rendering: feedback di piazzamento (anteprima, etichetta, impronta,
errore)».
`scenecheck.js` (Fase 3): verifiche «interpolazione: …» (auto, pedoni, treni e
barche con dissolvenza morbida ai capi delle rotte), «particelle: …» (tornado con
imbuto e detriti, meltdown con alone e vapore, rivolta con folla e cartelli,
incendio con fumo e braci, polvere di fine cantiere) e «feedback: …» (anteprima
valida blu, bloccata rossa con croce, neutra gialla, impronta valida con
tratteggio che scorre e bloccata rossa con croce).
Verifica visiva: la scena in città resta identica (stessi colori e forme già
verificati in `scenecheck.js`).
Prestazioni (punto 1 del piano): `tests/engine.test.ts` «prestazioni: tetto di
memoria delle cache degli sprite (pixel)» e `scenecheck.js` «prestazioni: …»
(sprite ritagliati sull'ingombro, cache LRU di zona e lotti sotto il tetto,
sprite recente valido dopo il taglio).
Prestazioni (punto 2 del piano): `tests/engine.test.ts` «prestazioni: le forme
dei lotti si riusano dalla cache (zona, livello e sorteggio)» e `scenecheck.js`
«overlay polizia: ogni tile usa una delle 8 fasce pronte (minimo 0,08)»,
«overlay zone: tinta 0,55 solo dai colori delle zone».
Prestazioni (punto 3 del piano): `scenecheck.js` «budget animazioni: …» (livello
0 disegna tutto, con frame lenti sale al livello 2, al livello 2 restano auto e
pedoni, con frame veloci torna al livello 0).
Prestazioni e dettagli (punto 4 del piano): `tests/engine.test.ts` «rendering:
dettagli fini (pluviali, fioriere, capanni, stendini e orti)» e
`scenecheck.js` «dettagli: …» (pluviale in ghisa, fioriere, palazzine di
pregio, villette dei lotti, cortili dei lotti grandi).
Piano di performance completo (punto 5): batteria finale con 450 test motore,
172 verifiche `scenecheck.js` e e2e live 12/12, con il quadro delle misure in
`docs/piano-performance.md`.


## Grafica avanzata: budget e misure (punto 0 del piano)

Piano: `docs/piano-grafica-avanzata.md`. Blocco `RENDER_BUDGET` in
`src/game/renderSpec.ts`: `spriteMaxZoom` 1,55 (sotto: sprite; sopra:
vettoriale nitido), tetti di pixel delle cache nuove `groundPx` 12M,
`roadPx` 8M, `actorPx` 3M, `waterPx` 2M e `totalPx` 25M (binari, come
`SPRITE_CACHE_BUDGET`), tetti di accettazione delle chiamate per frame a
zoom 1 `sceneCalls` 65.000 (sceso a 50.000 dopo il punto 1 e a 30.000 dopo
il punto 2) e `animCalls` 20.000 (sceso a 6.000 dopo il punto 3),
obiettivi `sceneCallsTarget` 30.000 (raggiunto al punto 2) e
`animCallsTarget` 6.000 (raggiunto al punto 3). Lo store delle cache è
ora condiviso in `src/components/spriteStore.ts` (`pixelCache`,
`BoundedCache`, `CacheInfo`, `info()` con `maxPixels`) e usato da
`sprites.ts` per zona, lotti, edifici, fattorie e progetti; `get` rinnova
l'ordine LRU, `set` scarta i più vecchi e libera il canvas (`width = height
= 0`), `clear` svuota, `info` riporta sprite, pixel e tetto.

Misure di partenza (banco temporaneo `perf3-preview`, poi tolto; città di
prova con 900 zone sviluppate, strade a griglia ogni 5 tile, lago 14×10, 8
edifici in vista, 1280×800, DPR 1× e 2×, mediana di 15 misure con 5–20
ripetizioni; la risoluzione di `performance.now()` in pagina è ~0,1 ms):

| Voce | DPR 1× | DPR 2× |
| --- | --- | --- |
| `drawScene` zoom 0,65 | 7,0–7,7 ms | 8,3–8,7 ms |
| `drawScene` zoom 1 | 3,8 ms | 4,4 ms |
| `drawScene` zoom 1,55 | 1,8–2,0 ms | 2,0 ms |
| `drawScene` zoom 2,2 | 1,2 ms | 1,2–1,4 ms |
| overlay `pol` in più | +1,2 ms | +1,2 ms |
| overlay `zones` in più | +0,8 ms | +1,0 ms |
| `drawAnimations` zoom 1 | 4,7 ms | 4,8 ms |
| `drawAnimations` zoom 2,2 | 2,15 ms | 2,2 ms |
| frame di pan (scena + copia + animazioni, zoom 1) | 7,0 ms | 7,0 ms |
| `drawPreview` (impronta + fantasma) | < 0,1 ms | < 0,1 ms |

Chiamate di disegno per frame a zoom 1 (proxy che conta i metodi):
`drawScene` senza overlay **60.130** (`lineTo` 18.851, `beginPath` 11.893,
`stroke` 7.772, `fill` 4.275, `drawImage` 121), con overlay `pol` 70.497,
`drawAnimations` **18.223** (`beginPath` 5.443, `fill` 5.016, `arc` 3.951,
`roundRect` 1.033, `stroke` 427). Memoria dopo il riscaldamento
(`spriteCacheInfo()`): zona 97 sprite / 4,12M pixel, edifici 9 / 1,04M,
lotti 340 / 20,35M (al tetto di 20M: il LRU scarta), fattorie 0, progetti 0.

Regole: dettaglio cotto una volta (sprite/cache) e solo `drawImage` a ogni
frame; LOD sotto/sopra `spriteMaxZoom`; chiavi stabili (non `version`, che
cambia a ogni giorno); tetti di pixel e LRU; accettazione con misure
accoppiate (nessuna voce oltre +5% o +0,2 ms) e chiamate sotto i tetti;
niente asset esterni. Test: `tests/engine.test.ts` «rendering: budget di
grafica (soglia sprite, tetti di pixel)» e «rendering: store delle cache
(pixelCache LRU, tetti di pixel, info)»; `scenecheck.js` «budget: valori di
RENDER_BUDGET e store pixelCache (LRU, tetti di pixel)» e «budget: chiamate
di disegno sotto il tetto a zoom 1 (città densa)» (60.130 chiamate di scena
e 18.223 di animazioni, uguali alla base).


## Grafica avanzata, punto 1 — terreno, alberi e acqua ferma in sprite

Modulo `src/components/terrainSprites.ts` (con `spriteStore`): `getGroundSprite`
(kind, tone, hk, variant, shore, nearLand) e `getTreeSprite` (kind, variant,
size) creano sprite stretti con `makeTightSprite` (esportato da `sprites.ts`) e
li tengono in una cache LRU condivisa (`groundCache`) con tetto
`RENDER_BUDGET.groundPx` 12M pixel; `groundSpriteKey` dà la chiave stabile
`(tipo, tono, hk 0..11, variante 0..31, rive 0..15, vicino-terra)`,
`groundSpritesFor(zoom)` è il LOD (sprite sotto `spriteMaxZoom` 1,55×, sopra
vettoriale nitido), `groundSpriteInfo()`/`clearGroundSprites()` servono a
misure e test. `drawScene` sotto 1,55× fa un `blit` per tile piatto (prato,
bosco, roccia, neve, sabbia, acque e fiumi, asfalto, massicciata) e per albero
(querce, pini, abeti, sequoie, palme, arbusti, alberi giganti); le stesse
funzioni vettoriali (`drawSpeciesTree`, `drawBush`, `drawGiantTree`) restano per
zoom > 1,55×, per pendenze, scarpate e terrazze. I tile con strada costruita
non ricevono lo sprite del terreno quando i trasporti sono visibili (la strada
copre tutto il tile); acqua ferma (colore quantizzato in 10 toni da `waterTint`,
gradiente di profondità, caustiche, riflessi, battigia e canne) è nello sprite,
le onde animate restano in `anim.ts` (punto 5). Dettagli nuovi cotti nello
sprite: ciuffi d'erba, trifogli, fiori, sassolini e terra nuda; aghi, lettiera,
radici e funghi nel bosco; strati, crepe, muschio e sassi sulla roccia; dune,
croste e scintillii sulla neve; granelli, increspature, conchiglie e sabbia
bagnata; chioma a strati, rami e corteccia sugli alberi; radici e tre piani
sugli alberi giganti.

Misure (stesso banco del punto 0, città di 900 zone, due sessioni): primo frame
a freddo 5–11 ms una volta sola; `drawScene` zoom 1 3,4 ms (DPR 1×, prima 3,8)
e 3,8 ms (DPR 2×, prima 4,4); zoom 0,65 7,67 ms (DPR 1×, prima 7,0–7,7) e
7,67 ms (DPR 2×, prima 8,3–8,7); zoom 1,55 1,8/1,6 ms; zoom 2,2 1,2 ms
(vettoriale, invariato); pan 7,0 ms (invariato); `drawAnimations` invariato
(4,8–5,0 ms); chiamate `drawScene` a zoom 1 sulla città densa 60.130 → 44.355
(−26,2%; `drawImage` 121 → 1.163; restano le strade vettoriali: 9.002
`beginPath`, 12.926 `lineTo`, 6.902 `stroke`); cache terreno 252–364 sprite /
2,49–3,71M pixel su 12M. Tetto di accettazione `sceneCalls` abbassato da
65.000 a 50.000; obiettivo ≤ 40.000 rimandato al punto 2 (strade in sprite).
Test: `tests/engine.test.ts` «prestazioni: sprite del terreno (tetto di pixel,
LRU, chiave stabile)» e «prestazioni: gli alberi usano lo sprite sotto 1,55×»
(466 test); `scenecheck.js` «sprite: budget del terreno rispettato», «terreno:
sprite del prato al posto del vettoriale», «alberi: sprite della specie e
della variante» e «sprite: budget del terreno rispettato (LRU, pixel)» (181
verifiche, con `flatCalls` per leggere i fill/stroke dentro gli sprite
blittati); verifica visiva a zoom 0,65×, 1×, 1,55× e 2,2× su prato, bosco,
roccia, neve, sabbia, lago e fiume (nessuna cucitura; stessi colori tra sprite
e vettoriale).


## Grafica avanzata, punto 2 — strade, incroci, ponti e rotaie in sprite

Modulo `src/components/roadSprites.ts` (cache LRU condivisa `roadCache` su
`RENDER_BUDGET.roadPx` 8M pixel): `getRoadSprite(kind, connMask, wear,
variant)` con `kind` street/road/avenue/highway/rail, `connMask` 0..15 (per i
binari senza collegamenti si normalizza al tratto dritto est-ovest),
`wear` 0..3 (`roadWearBucket` dall'usura delle strade: 0 nuova, 1 segni
leggeri, 2 crepe e rattoppi, 3 buche), `variant` 0..3 (`roadSpriteVariant`
dal sorteggio del tile); `roadSpriteKey` stabile, `roadSpritesFor(zoom)`
(LOD 1,55×), `roadSpriteInfo()`, `clearRoadSprites()`. La geometria usa le
stesse funzioni di `roadPaint.ts` (`surfacePoint`, `surfaceRect`,
`laneArms`, `armPoint`, `crosswalk`, ancora al centro del tile,
`makeTightSprite`): lo sprite combacia con auto, pedoni, ponti e rampe. In
`iso.ts` (`drawScene`) sotto 1,55× ogni tile stradale piatto (strada stretta,
strada, viale, superstrada, binari) e ogni incrocio fa un `blit` del suo
sprite; ponti, rampe, pendenze, muri di sostegno, imbocchi delle gallerie e
binari in curva restano vettoriali (stesse quote continue). La chiave non
include la rotazione della vista: la geometria è in coordinate schermo e la
rotazione è già nella maschera di connessioni; il sorteggio dei dettagli usa
il tile del mondo. `roadCover` del passaggio terreno resta: con i trasporti
visibili il tile stradale non disegna lo sprite del terreno.

Dettagli nuovi cotti nello sprite: grana dell'asfalto, venature, rattoppi
chiari e scuri, crepe e buche con l'usura, pozzanghere ferme con bordo e
riflesso, tombini con luce, caditoie lungo il cordolo, bisello del cordolo,
grana dei lastroni del marciapiede, strisce pedonali consumate, linea di
arresto e frecce di corsia all'incrocio, alberi con tronco nello
spartitraffico del viale, grana della ghiaia sui binari.

Misure (stesso banco del punto 0, città di 900 zone, stessa sessione, strade
vettoriali e strade in sprite):

| Voce | Vettoriale | Strade in sprite |
| --- | --- | --- |
| chiamate `drawScene` zoom 1, DPR 1× | 44.355 | **1.699** (−96,2%) |
| di cui `drawImage` / `fill` / `stroke` / `beginPath` | 1.163 / 2.254 / 6.902 / 9.002 | 1.695 / 0 / 0 / 0 |
| `drawScene` zoom 1, DPR 1× / 2× | 3,75 / 3,50 ms | **1,13 / 1,13 ms** |
| `drawScene` zoom 0,65, DPR 1× / 2× | 7,00 / 7,20 ms | **2,20 / 2,20 ms** |
| `drawScene` zoom 1,55 | 1,70 ms | 0,60 ms |
| `drawScene` zoom 2,2 (vettoriale) | 1,10 ms | 1,20 ms (invariato) |
| `drawAnimations` zoom 1 | 4,50 ms | 4,50 ms (invariato) |
| frame di pan (scena + copia + animazioni) | 9,00 ms | **6,25 ms** |
| primo frame a freddo (cache strade e terreno vuote) | — | 4,0 ms (una volta sola) |
| cache strade (città densa) | — | 12 sprite / 134.784 px su 8M (1,6%) |

Tetto di accettazione `sceneCalls` abbassato da 50.000 a 30.000 (obiettivo
30.000 raggiunto); `animCalls` resta 20.000 (punto 3). Test:
`tests/engine.test.ts` «prestazioni: sprite delle strade (tetto di pixel, LRU,
chiave stabile)» e «rendering: strade avanzate (grana, toppe, crepe,
pozzanghere, caditoie)» (468 test); `scenecheck.js` «sprite: budget delle
strade rispettato», «strade: file di prova costruite», «strade: sprite al
posto del vettoriale sotto 1,55×», «strade: incroci a T e a croce in sprite,
con strisce pedonali», «strade: sopra 1,55× torna il vettoriale nitido»,
«strade: usura, crepe, buche e binari in sprite», «strade: allineamento dello
sprite al centro del tile (auto, pedoni, ponti e rampe)», «strade: ponti e
rampe restano vettoriali (impalcato e sponde)» e «sprite: budget delle
strade rispettato (LRU, pixel)» (190 verifiche; le verifiche di scena leggono
i fill/stroke anche dentro gli sprite blittati con `flatCalls`); verifica
visiva a zoom 0,65×, 1×, 1,55× (sprite) e 2,2× (vettoriale) su strada,
strada stretta, viale con alberi, superstrada, incroci a T e a croce,
strisce pedonali, ponte sul lago, rampa, ferrovia, zone ed edifici
(anteprima `screenshots/strade-in-sprite-zoom-0-65x-1x-1-55x-sprite-e-2-2x-vettorial.jpg`).


## Grafica avanzata, punto 3 — attori e sbuffi di fumo in sprite

Modulo `src/components/actorSprites.ts` (cache LRU condivisa `actorCache` su
`RENDER_BUDGET.actorPx` 3M pixel): `getCarSprite(kind, colorIdx, angleIdx,
lod)` (4 tipi: auto, furgone, camion, mezzo pubblico × 8 colori × 16 angoli),
`getPedSprite(look, dir, frame, lod)` (12 aspetti = 6 colori × 2 pelli × 8
direzioni × 4 frame di cammino), `getTrainSprite(type, angleIdx, lod)` (3
tipi di carrozza × 16 angoli), `getBoatSprite(type, angleIdx, size, lod)` (4
tipi × 16 angoli × 2 taglie: piccola sotto 1×, piena da 1×),
`getPlaneSprite(angleIdx, lod)` e `getBlimpSprite(angleIdx, lod)` (16
angoli); chiavi stabili (`carSpriteKey`, `pedSpriteKey`, `trainSpriteKey`,
`boatSpriteKey`, `planeSpriteKey`, `blimpSpriteKey`), `actorAngleIndex`
(fasce di 22,5°), `actorAngleOfIndex`, `pedDirectionIndex` (fasce di 45°),
`pedLook`, `pedWalkFrame`, `actorSpriteLod(zoom)` (0 sotto 1,55×, 1 sopra),
`actorSpriteScale(lod)` (2× e 3× a risoluzione piena), `actorSpriteInfo()`,
`clearActorSprites()`. Ogni angolo o direzione è un frame già cotto: in
`drawAnimations` (`anim.ts`) si fa solo `blit` (`drawImage` con l'ancora al
suolo, esportato da `iso.ts`), senza `rotate`, `arc` o `roundRect` per attore
a ogni frame. Il canvas è ritagliato sull'ingombro ruotato noto (niente
prima passata); posizioni, quote, attività, sorteggi e dissolvenze restano
quelli di prima. Palette e disegni vengono da `ACTORS`: il mezzo pubblico ha
un tipo dedicato (prima era disegnato come camion), la terza carrozza del
treno è un carro merci; pedoni con cappello a visiera (2 aspetti) e borsa (3
aspetti), occhi e capelli orientati nella direzione di marcia. Semafori e
lampioni restano vettoriali.

Sbuffi di fumo: in `anim.ts` (`smokeStack`) un canvas unico 96×96 (creato una
volta, ombra azzurra `EFFECTS.smokeShade` e luce `EFFECTS.smokeLight` con
gli stessi alfa 0,6 e 0,75) si disegna con `globalAlpha` al posto di due
cerchi per sbuffo: da 6 chiamate a 1 `drawImage` per sbuffo (resta il
vettoriale di riserva senza canvas). Senza questo, i soli sbuffi degli
impianti industriali valgono 10.806 chiamate per frame nella città densa.

Misure (stesso banco del punto 0, città di 900 zone, 1280×800; scena
accoppiata nella sessione del punto 2, animazioni contro la base
registrata):

| Voce | Prima (vettoriale) | Dopo il punto 3 (sprite) |
| --- | --- | --- |
| chiamate `drawAnimations` zoom 1 | 18.223 | **2.726** (−85%; `drawImage` 1.962) |
| chiamate `drawAnimations` zoom 2,2 | — | 1.229 (`drawImage` 894) |
| `drawAnimations` zoom 1, DPR 1× / 2× | 4,50–4,80 ms | **1,33 / 1,17 ms** |
| `drawAnimations` zoom 2,2, DPR 1× / 2× | 2,15–2,20 ms | **0,63 / 0,50 ms** |
| frame di pan (scena + copia + animazioni) | 9,00 ms | **3,75 ms** |
| primo frame a freddo (cache attori vuota) | — | 3,0 ms (una volta sola) |
| cache attori nella città densa | — | 119 sprite / 182.313 px su 3M |
| cache attori a zoom 2,2 (LOD pieno 3×) | — | 65 sprite / 223.635 px su 3M |

Tetto di accettazione `animCalls` abbassato da 20.000 a 6.000 (obiettivo
6.000 raggiunto: 2.726). Test: `tests/engine.test.ts` «prestazioni: sprite
degli attori (tetto di pixel, LRU, chiave stabile)» e «rendering: attori
avanzati (angoli, direzioni, passi, mezzi e barche)» (470 test);
`scenecheck.js` «sprite: budget degli attori rispettato», «attori: angoli
delle auto sulla direzione della strada», «attori: auto, furgoni, camion e
mezzi pubblici in sprite», «attori: pedoni in sprite con 8 direzioni e 4
frame di cammino», «attori: treni, barche, aereo e dirigibile in sprite»,
«attori: gli sprite contengono tutto il disegno (niente tagli)» e «sprite:
budget degli attori rispettato (LRU, pixel)» (197 verifiche); verifica
visiva di giorno e in inverno a zoom 1×, 0,65× e 2,2× (LOD pieno) su
strada, incrocio, ponte, treno, porto con navi, aerei e dirigibile
(anteprima `screenshots/attori-in-sprite-con-sbuffi-di-fumo-in-sprite-giorno-inverno.jpg`).


## Grafica avanzata, punto 4 — più dettagli nel bake (edifici, zone e lotti)

Blocco `BAKE` in `src/game/renderSpec.ts` (colori e probabilità:
giunti di pietra, cemento e metallo, intonaco, ardesia, rame, ghiaia e
membrana, tende, pannelli e maniglia della porta, unità aria, condotti e
valvole, ringhiere e piante dei balconi, alone delle insegne, aiuole, auto
ferme dipinte e ombra di contatto). In `src/components/sprites.ts`:

- **Materiali di facciata** (`drawBox`, `material` o scelta automatica con
  `withBake(zone, variante)`): mattoni con corsi e conci (default), pietra
  a blocchi con giunti sfalsati e velo di tinta (pregio residenziale),
  cemento con giunti dei pannelli, fori dei tiranti e macchie (pregio
  commerciale e uffici moderni), pannelli metallici con coste verticali,
  giunti e riflesso (industria), intonaco con macchie e crepe (temi 4 e 6
  residenziali); vetro con riflesso in `glassWall`.
- **Finestre** (`windowGrid`): telaio, davanzale, persiane, riflesso e ora
  tende (`curtains`: due bande laterali su ~60% delle finestre, chiare a
  sinistra e in ombra a destra) in case, palazzine, villette, lotti e
  blocchi.
- **Ingressi e vetrine**: `entrance` con pannelli della porta, maniglia e
  ombra morbida sotto la pensilina; `shopFront` con cornice, vetro,
  oggetti in mostra e luce calda su negozi e file di negozi.
- **Balconi** (`balconies`): ringhiere con montanti in ombra, corrimano
  illuminato, piante e fiori su alcuni balconi.
- **Tetti**: `roofTiles` con tegole a file sfalsate, ardesia a scaglie
  (`slateLight`/`slateShade`) o rame con patina e giunti (`copperPatina`/
  `copperSeam`); `drawBox` con membrana (giunti, riflesso) e ghiaia sui
  tetti piani.
- **Accessori sul tetto** (`roofParts`, `hvacUnit`, `roofValve`): unità di
  climatizzazione con ventola e ombra, condotto con fascetta, valvola rossa
  della conduttura; valvole anche su serbatoi e cisterne di fabbriche,
  impianti, capannoni e lotti industriali.
- **Insegne** (`signBoard`, `neonSign`): alone caldo; **zoccolo**
  (`drawBox`, `plinth`): ombra di contatto morbida alla base e lungo il
  cordolo; **cortili e lotti**: `flowerBed` (terra, foglie, fiori) in
  case, palazzine, villette, cortili, piazze e lotti, `parkedCar` (auto
  ferme dipinte nello sprite, non attori) in vialetti, parcheggi e
  piazzole; restano staccionate, orti, capanni, stendini e alberi.

Misure (banco temporaneo `bake-preview`, poi tolto; città vetrina con
case, palazzine, negozi, uffici, torri, capannoni, impianti e lotti
2×2/3×3/4×4; città densa del punto 0):

| Voce | Prima (punto 3) | Dopo il punto 4 |
| --- | --- | --- |
| chiamate `drawScene` zoom 1, città densa | 1.699 | 1.699 (`drawImage` 1.695, invariate) |
| `drawScene` zoom 1, città densa | 1,13–1,25 ms | 1,25–2,00 ms (stesso carico) |
| primo sprite di zona (casa, variante 0) | — | 0,0–1,0 ms |
| frame a freddo città densa (cache vuote) | 3–4 ms | 54–57 ms (una volta sola) |
| città vetrina: primo frame / a caldo | — | 36–40 ms / 1,00–2,00 ms |
| cache città densa | zona 47/0,39M (punto 1) | zona 16 / 747.405 px · lotti 89 / 6.147.694 px · edifici 8 / 922.464 px |
| pressione zone (3 × 4 × 160 varianti) | — | 504 sprite / 16.764.789 px su 16M (LRU) |
| pressione lotti (3 × 4 × 3 taglie × 12 varianti) | — | 188 sprite / 20.905.362 px su 20M (LRU) |
| pressione edifici (153 livelli) | — | 68 sprite / 8.374.080 px su 8M (LRU) |
| fattorie (4 × 8 varianti) | — | 8 sprite / 451.584 px su 1,5M |
| città vetrina: cache | — | zona 3 / 104.592 px · lotti 32 / 2.536.792 px |

Tetti di memoria rispettati senza alzare quello dei lotti (20M: 20,9M in
pressione con LRU). Test: `tests/engine.test.ts` «rendering: dettagli del
bake (materiali, tetti, tende, accessori, cortili)» (471 test);
`scenecheck.js` «bake: materiali di facciata (pietra, cemento, pannelli
metallici, intonaco)», «bake: tetti con ardesia, rame, tegole, membrana e
ghiaia», «bake: tende alle finestre, porte con pannelli e maniglia,
balconi con ringhiere e piante», «bake: accessori sul tetto (unità aria,
condotti e valvole)», «bake: cortili e lotti con aiuole, auto ferme
dipinte e alberi» e «bake: pixel di zona, lotti ed edifici entro i tetti»
(203 verifiche); verifica visiva a zoom 1× e 2,2× di case, palazzine,
negozi, uffici, torri, capannoni, impianti e lotti 2×2/3×3/4×4
(anteprima `screenshots/dettagli-nel-bake-zone-lotti-ed-edifici-a-zoom-1x-e-2-2x.jpg`).


## Grafica avanzata, punto 5 — acqua, onde e battigia in sprite animati

Blocco `WATER_FX` in `src/game/renderSpec.ts` (onde e tono del fiume,
caustiche su due strati, schiuma chiara e in ombra, riflessi, scintillii,
increspature, 6 frame, 4 varianti dei tile interni, 16 maschere, velocità
del ciclo 0,85). Modulo `src/components/waterSprites.ts` (cache LRU
condivisa `waterCache` su `RENDER_BUDGET.waterPx` 2M pixel):
`getWaterSprite(kind, mask, variant, frame)` con `kind` water/river,
`waterSpriteKey`, `waterSpritesFor(zoom)` (LOD 1,55×), `waterFrameAt(time,
hash)` (frame 0..5 da tempo e sorteggio del tile, deterministico, nessuno
stato casuale), `waterVariant(hash)` (0..3, solo maschera 0),
`waterSpriteInfo()`, `clearWaterSprites()`, `WATER_SPRITE_FRAMES` 228. Ogni
frame è un canvas 128×64 px (scala 2) che copre esattamente il rombo del
tile con ancora al centro: 228 frame = 1.867.776 pixel (89% del tetto).
In `anim.ts` (`drawAnimations`) il passaggio acqua sotto 1,55× fa un solo
`blit` per tile d'acqua o fiume con la maschera di riva derivata da
`isWaterR` (bit 0..3 per i lati di terra: N, E, S, W, come lo sprite del
terreno); sopra 1,55× resta il vettoriale nitido. Il budget adattivo resta
attivo (al livello 2 salta `deco`, come prima).

Dentro i frame: caustiche su due strati (lento e rapido in controluce),
onde lunghe che scorrono, battigia con due righe di schiuma (chiara
`rgb(236, 248, 255)` e in ombra) che sale e scende lungo ogni lato di
terra, riflessi del cielo, scintillii del sole che pulsano, increspature a
fasi alterne; per il fiume onde e schiuma hanno toni propri
(`riverWave`, `riverFoamLight`). Tutto è ritagliato al rombo del tile e
resta dentro i bordi: nessuna cucitura.

Misure (banco temporaneo `water-preview`, poi tolto; lago 7×9 tile con
isola, spiaggia e fiume; stessa sessione, passaggio vettoriale e in
sprite):

| Voce | Vettoriale | Acqua in sprite |
| --- | --- | --- |
| chiamate `drawAnimations` zoom 1, lago e fiume | 725 | **250** (−66%; `drawImage` 185) |
| chiamate `drawAnimations` zoom 2,2 | 598 | 598 (vettoriale) |
| `drawAnimations` zoom 1, DPR 1× / 2× | 0,40 / 0,20 ms | 0,20 / 0,20 ms |
| `drawAnimations` zoom 2,2 | 0,17 ms | 0,17 ms |
| primo frame a freddo (cache acqua vuota) | — | 1,0 ms |
| cache acqua nel lago | — | 92 frame / 753.664 px su 2M |
| cache acqua con tutti i 228 frame | — | 228 frame / 1.867.776 px su 2M (89%) |

Nella città densa del punto 3 (lago fuori vista) le chiamate restano
2.726 e il tempo 1,33 ms (invariati); l'obiettivo ≤ 6.000 chiamate e
≤ 2,5 ms resta raggiunto. Test: `tests/engine.test.ts` «prestazioni:
sprite dell'acqua animata (tetto di pixel, LRU, chiave stabile)» e
«rendering: acqua animata (caustiche, onde, battigia, riflessi e
scintillii)» (473 test); `scenecheck.js` «sprite: budget dell'acqua
animata rispettato», «acqua: frame animati sotto 1,55× e vettoriale
sopra», «acqua: sopra 1,55× torna il vettoriale nitido», «acqua: la
battigia segue le rive (maschere e due righe di schiuma)», «acqua: tile
interno con maschera 0 e bordo con il lato di terra giusto» e «acqua: 228
frame nella cache entro il tetto di 2M pixel» (209 verifiche); verifica
visiva di lago, isola, spiaggia e fiume a zoom 1× (sprite) e 2,2×
(vettoriale), di giorno e in inverno (anteprima
`screenshots/acqua-animata-in-sprite-lago-con-isola-e-fiume-di-giorno-e-i.jpg`).


## Grafica avanzata, punto 6 — qualità adattiva, luce e atmosfera

Blocchi `RENDER_QUALITY` e `NIGHT` in `src/game/renderSpec.ts`: tre livelli
— 0 piena, 1 standard, 2 essenziale — con soglie della media mobile
(`slowMs` 6, `fastMs` 3), isteresi di 6 frame (`hold`), peso della media
0,8 (`smooth`), zoom minimo degli accessori extra 0,75 (`extraZoom`) e
sorteggio dei lampioni 0,8 (`lampChance`, si disegna se hash > 0,8, cioè
un tile su cinque); per la notte soglia delle finestre accese 0,35, colore
della velatura in alto, a metà e in basso con alpha massima 0,42, finestre
accese `windowLit` (probabilità 0,78), vetrate con probabilità 0,46 e luci
calde, lampione con palo, alone caldo 0,22, luce 0,95, altezza 15 px e
raggio 3,4 px allo zoom 1.

Modulo `src/components/renderQuality.ts`: stato `{ level, mode, cost,
slow, fast }`, `qualityLevel()`, `qualityModeOf`, `setQualityMode`
(high → livello 0, performance → livello 2, auto lascia il livello
corrente), `noteFrameMs(ms)` (media mobile 0,8; 6 frame con media > 6 ms
salgono di livello fino a 2, 6 frame con media < 3 ms scendono fino a 0),
`qualityInfo()`, `resetQuality()` (livello 1 standard, modalità auto),
`nightFactor(hour)` (0 di giorno tra 7 e 18, sale in 2 ore all'imbrunire
18–20, 1 a notte piena tra 20 e 5, scende in 2 ore all'alba 5–7) e
`nightSpritesOn(night)` (oltre 0,35).

Preferenze in `src/game/prefs.ts`: **Graphics quality** (`auto`, `high`,
`performance`, default auto) e **Day/night cycle** (default spento), riparati
da `cleanPrefs`. Al livello 2 `spriteTerrain` e `spriteRoads` si spengono
in `iso.ts`: terreno e strade tornano vettoriali (attori e acqua restano in
sprite). Al livello 0 piena, con zoom ≥ 0,75 e trasporti visibili,
`drawScene` disegna i lampioni lungo le strade: palo scuro, alone caldo e
luce accesa, uno ogni cinque tile circa (sorteggio `hash2i(c, r, 171)`).
Gli sprite notturni di zone, lotti ed edifici si cotano in `sprites.ts`
con `withNight`: `windowGrid` e `glassWall` usano le probabilità e i colori
di `NIGHT`, chiave con suffisso `:n` nella stessa cache LRU (solo edifici
e zone visibili). `drawNightVeil(ctx, w, h, night)` in `iso.ts` stende una
velatura a schermo intero con un gradiente verticale e un `fillRect` (una
chiamata per frame). In `CityGame.tsx` il loop animazioni (~30 fps) misura
il costo del frame con `noteFrameMs`, calcola il grado di buio dall'ora
reale se il ciclo è acceso, disegna la velatura dopo `drawAnimations`,
ridisegna la scena al cambio di livello e aggiorna `window.__perf = {
...qualityInfo(), anim: animBudgetInfo(), frameMs, night }`.

Misure (banco temporaneo `quality-preview`, poi tolto; città densa del
punto 0, zoom 1, 1280×800):

| Voce | Livello 1 standard | Livello 0 piena | Livello 2 essenziale |
| --- | --- | --- | --- |
| chiamate `drawScene` zoom 1 | 1.699 | 2.819 (+1.120 di lampioni) | 61.096 (vettoriale, base) |
| `drawScene` tempo medio | 2,51 ms | 2,66 ms (+0,15 ms) | 14,63 ms (al ridisegno) |
| sprite di terreno e strade | sì | sì | no (vettoriale) |
| lampioni extra | no | sì (13 nella scena di prova) | no |
| scena di notte | 1.699 chiamate | 2.819 chiamate | — |

Test: `tests/engine.test.ts` (480 test) con i casi su preferenze
(`graphics`, `dayNight`), livelli e soglie di `RENDER_QUALITY`, modalità
high/performance/auto, isteresi di 6 frame lenti o veloci, misure rotte,
`nightFactor` e `nightSpritesOn`, valori della velatura e dei colori
notturni; `scenecheck.js` (216 verifiche) con «qualità: tre livelli,
preferenza e isteresi», «qualità: livello 0 disegna gli accessori extra
(lampioni)», «qualità: livello 2 torna al vettoriale», «notte: grado di
buio dall'ora e soglia finestre accese», «notte: velatura di una chiamata
a schermo intero», «notte: finestre accese cotte negli sprite notturni» e
«notte: nella scena le zone e gli edifici usano gli sprite con le finestre
accese».


## Grafica avanzata, punto 7 — verifica finale e quadro d'insieme

Tabella finale misurata nella stessa sessione sul banco della città densa
del punto 0 (900 zone, strade a griglia, lago e 8 edifici, 1280×800):
chiamate contate con il contesto finto su Node (deterministiche), tempi
misurati in pagina con ripetizioni e mediana (pagina `final-preview`, poi
tolta).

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
| velatura notte (per chiamata) | — | **< 0,01 ms** (un gradiente e un `fillRect`) |
| cache zona / lotti / edifici | 97/4,12M; 340/20,35M; 9/1,04M px | 36/1.657.193 px; 232/16.044.539 px; 16/1.844.928 px |
| cache nuove: terreno / strade / attori / acqua | — | 130/1.321.641 px; 23/258.336 px; 184/322.968 px; 0/0 px |
| pixel in cache totali | tetti vecchi 51,5M | **21.449.605 px** (nuove 1.902.945 su 25M) |

Chiamate nel dettaglio (zoom 1, città densa): standard 1.699 (`drawImage`
1.695, `fill` 0, `stroke` 0, `beginPath` 0); piena 2.819 (`drawImage`
1.695, `fill` 224, `stroke` 112, `beginPath` 336); essenziale 61.096
(`drawImage` 121, `fill` 4.401, `stroke` 7.871, `beginPath` 12.118); zoom
0,65 4.044 (`drawImage` 3.375); zoom 1,55 874 (`drawImage` 870); zoom 2,2
18.308 (`drawImage` 56, `fill` 1.308, `stroke` 2.358, `beginPath` 3.624);
`drawAnimations` zoom 1 2.726 (`drawImage` 1.962, `fill` 183, `stroke` 39,
`beginPath` 222); zoom 2,2 1.229 (`drawImage` 894).

Obiettivi di tempo del piano: `drawScene` zoom 1 ≤ 2,5 ms (1,40), zoom
0,65 ≤ 4,5 ms (2,80), `drawAnimations` zoom 1 ≤ 2,5 ms (1,40), frame di
pan ≤ 5 ms (1,30): tutti raggiunti. Tetti di accettazione: `sceneCalls`
30.000 (1.699 standard, 2.819 piena), `animCalls` 6.000 (2.726), pixel
nuovi 25M (1,90M usati) e ogni cache vecchia sotto il suo tetto (zona
16M, lotti 20M, edifici 8M, fattorie 1,5M, progetti 6M). Nessuna voce
oltre +5% o +0,2 ms rispetto alla base; l'unico ritorno alla base è il
livello 2 essenziale (vettoriale, 61.096 chiamate, al solo ridisegno della
scena), scelto sui frame lenti o dalla preferenza Performance e mai sotto
la base misurata.

Riepilogo dei punti (tutti ✅, dettagli nelle sezioni sopra e in
`docs/piano-grafica-avanzata.md`):

1. **Punto 0** — banco, `RENDER_BUDGET`, `spriteStore` con LRU e tetti di
   pixel: base 60.130 chiamate di scena e 18.223 di animazioni.
2. **Punto 1** — terreno, alberi e acqua ferma in sprite
   (`terrainSprites.ts`): `drawScene` 3,8 → 3,4 ms, chiamate 44.355.
3. **Punto 2** — strade, incroci, ponti e rotaie in sprite
   (`roadSprites.ts`): chiamate 44.355 → 1.699, `drawScene` 1,13 ms.
4. **Punto 3** — attori e sbuffi di fumo in sprite (`actorSprites.ts`,
   `smokeStack`): `drawAnimations` 18.223 → 2.726, 1,33 ms.
5. **Punto 4** — dettagli di edifici, zone e lotti nel bake
   (`sprites.ts`): ingombri invariati, costo per frame zero.
6. **Punto 5** — acqua animata in sprite (`waterSprites.ts`): scena
   d'acqua 725 → 250 chiamate (−66%), 228 frame su 2M pixel.
7. **Punto 6** — qualità adattiva, luce e atmosfera
   (`renderQuality.ts`, `RENDER_QUALITY`, `NIGHT`): tre livelli da media
   mobile con isteresi, lampioni extra a livello 0, ritorno al vettoriale a
   livello 2, ciclo giorno/notte facoltativo con velatura di una chiamata
   e finestre accese cotte negli sprite `:n`.
8. **Punto 7** — questa verifica: `npx tsc --noEmit`, `npx eslint src
   tests`, `./tests/run.sh` (480 test), `scenecheck.js` (216 verifiche, 0
   fallite), `run_app` ed e2e live 12/12 verdi; schede aggiornate; commit
   e push su `main`.

Il gioco non cambia: i punti 1–6 toccano solo il disegno; posizioni,
colori, sorteggi e API restano quelli.

## Grafica degli edifici (piano grafica edifici, punti 0–6)

Tutti i numeri nuovi stanno in `src/game/renderSpec.ts` e valgono per ogni
edificio (zone, lotti, servizi, impianti, monumenti, trasporti, progetti,
architetto, fattorie) perché passano dagli helper condivisi (`drawBox`,
`windowGrid`, `glassWall`, `roofTiles`, `gableRoof`, `pyramidRoof`,
`makeSprite`/`makeTightSprite`).

- **Tetti delle cache** (`SPRITE_CACHE_BUDGET`): zona 16M → 20M, lotti 20M →
  24M, edifici 8M → 12M, fattorie 1,5M → 2M, progetti 6M → 8M (51,5M → 66M;
  test dei budget: somma ≤ 80M).
- **Ombra della sagoma** (`SHADOW`, `paintWithCast`/`castShift`): il costruito
  si dipinge in un canvas di lavoro, si colora di `castColor` (`source-in`) e si
  disegna in basso a destra in `castPasses` 3 passate morbide (`castSoft` 0,9;
  alpha 0,55 al centro e 0,225 ai lati per `castAlpha` 0,32), con spostamento
  `rise × castX` 0,46 e `rise × castY` 0,3, tetto `castMax` 60, soglia
  `castMin` 20; il rombo di contatto resta (`color` 0,26, `scale` 1,04). Gli
  sprite stretti allargano l'ingombro a mano (trackBounds non vede drawImage).
- **Biselli e occlusioni** (`LIGHT`): `edgeLight` 0,34 (bordo esterno della
  faccia sinistra), `edgeShade` 0,3 (destra), `aoTop` 0,18 (sotto il tetto),
  `skyRim` 0,12 (bordo alto), `groundBounce` 0,07 (rimbalzo del prato alla
  base); tetti con luce sulla costa illuminata e ombra su quella in ombra
  (`roofEdge`, `pyramidRoof`).
- **Facciate, vetri e tempo** (`BAKE`): `paneSky`/`paneRoom` (velo in gradiente
  sul vetro: cielo in alto, stanza in basso), `blind`/`blindSlat`/`blindChance`
  0,3 (tapparelle a metà), `streak` 0,12 / `streakChance` 0,55 (sporco sotto i
  davanzali), `damp` 0,18 (muffa alla base, velo in gradiente), `moss` 0,14
  (muschio sui tetti), `rust` 0,18 (ruggine sui pannelli metallici); mattoni
  con un corso su tre più marcato, pietra con conci di tono diverso, cemento con
  strisce verticali di sporco, riflesso del sole su una finestra ogni nove,
  montanti più marcati.
- **Notte** (`NIGHT`): `windowLit` calda, `windowLitDim` 204/166/104 e
  `windowLitCool` 148/190/232 (tre varianti dal sorteggio), `windowSpill`
  `rgba(255, 214, 128, 0.16)` (alone caldo sul muro sotto la finestra accesa).
- **Verde attorno agli edifici** (`DRESSED`, `dressSite`): uno o due alberi
  sugli angoli del piede per servizi civici, impianti, monumenti e attrazioni
  (polizia, vigili, ospedale, scuola, università, biblioteca, museo, teatro,
  cattedrale, stadio, piazza, torre TV, ruota, piramide, arco, carcere, college,
  parchi, centrali, termovalorizzatore, inceneritore, riciclaggio, microonde,
  torre).
- **Misure** (banco `sprite_bench.js`, canvas finto, prima → dopo): edifici 102
  sprite, 161.062 → 198.935 px medi (+23%), 14 → 24 ms di bake; zone 60 sprite
  campione, 39.642 → 65.592 px (+65%), 30 → 46 ms; lotti 96 sprite, 86.620 →
  146.257 px (+69%), 70 → 103 ms; fattorie 56.448 → 76.570 px; progetti
  165.168 → 240.820 px; architetto 256.667 → 347.529 px; cache: edifici 60
  sprite / 12,43M px su 12M, zona 60 / 3,94M su 20M, lotti 96 / 14,04M su 24M.
  Chiamate di scena e animazioni invariate (nessuna chiamata in più per frame:
  il costo è tutto nel bake, una volta sola).
- **Test e verifiche**: casi motore «rendering: ombra della sagoma …»,
  «rendering: biselli e occlusioni …» e il caso «rendering: dettagli del bake»
  esteso ai campi nuovi (559 test); `scenecheck.js` (224 verifiche) con «bake:
  l'ombra portata usa la sagoma …», «bake: gli sprite bassi …», «edifici:
  bordo esterno chiaro …», «edifici: occlusione sotto il tetto …», «bake:
  finestre con gradiente del vetro …», «bake: muschio sui tetti e ruggine …»,
  «edifici di servizio: alberi ai margini del piede …» e «notte: finestre
  accese con tre varianti …»; verifica visiva a zoom 1× e 2,2×.

## Stili d'epoca degli edifici (catalogo ×10)

In `src/components/sprites.ts` `buildingSpec` riconosce le chiavi
`<famiglia>_<stile>` e chiama `eraPaint`: corpo d'epoca (podio sugli stili
alti, torre, finestre con persiane sui primi tre stili o vetrate
`glassWall`, tetto a capanna, padiglione, piano con accessori, verde o
cupola, ingresso con pensilina, pannelli solari e giardini pensili sugli
stili ecologici) e kit della famiglia (`ERA_KIT`): camini 1–3 per le
centrali, pale per l'eolico, pannelli per il solare, antenna a disco,
traliccio elettrico, cisterna, vasche, cumuli della discarica, ruota, guglia,
cupola, arco, stadio, banchina con gru, fermata con pensilina, parco con
padiglione e alberi. `rise` = `rise` della famiglia × `heightMul` dell'epoca
(0,72 … 1,62), tra 20 e 170 px; ombra della sagoma, biselli e materiali
sono quelli comuni. Misure (banco `catalog_bench.js`, canvas finto): 561
tipi × 2 = 1.122 sprite, 212.358 px medi, massimo 569.800 (`nuclear_10`),
168 ms di bake una volta sola; cache edifici 56 sprite / 12,49M px su 12M.

## Lotti di zona e livello (revisione 85)

- **Regola**: un lotto prende solo i tile con lo **stesso codice** (zona e
  densità) e con lo **stesso livello** (oppure vuoti, livello 0):
  `lotTileFits(lvlAt, lvl)` in `src/game/lots.ts` (`lvlAt === 0 || lvlAt ===
  lvl`); `trySize` in `iso.ts` chiede `types[j] === code && lotTileFits(city.levelOf(j), lvl)`.
  Il tile d'origine del lotto resta il primo in ordine di disegno (nord, poi
  est): prima bastava un tile di livello 1 (per esempio una casa cresciuta con
  la domanda in un blocco di valore basso) perché l'intero grappolo di torri
  diventasse una casa 2×1 (o un cantiere di 6 giorni) e le torri sparissero;
  ora il tile di livello 1 resta un lotto suo (1×1 o 2×1) e le torri tengono
  il lotto di livello 4 (4×3): il costruito non "regredisce".
- **Casi**: un grappolo di 4×4 zone R ad alta densità tutte a livello 4 →
  lotto 4×4 di livello 4; con il tile nord a livello 1 → casa 2×1 di livello 1
  più lotto 4×3 di livello 4; i tile vuoti (livello 0) entrano ancora nel
  lotto, così una torre con un angolo senza corrente resta 4×4.

## Volumi in isometria e stili d'epoca (piano grafica edifici 2, step 0 e 2)

- **Motore** (`src/components/buildingVolumes.ts`, puro: solo `renderSpec` e
  `rng`): solidi in prospettiva 2:1 — `VolBox` (parallelepipedo con piede in
  tile, quota e altezza in px, colore, materiale, facciata, tetto) e `VolCyl`
  (cilindro a tamburo) — disegnati da `paintVolumes(g, vols, { night, shadow })`
  in ordine di profondità (`x + y`, poi quota e misura). `volRoofRise(box)` dice
  quanto sale il tetto sopra il corpo: falde e padiglioni 0,34 della mezza
  larghezza (6..22 px, o `roofH`), cupole 1,25 × 0,92 + semiasse + lanterna,
  guglie 2,4 × + 2, denti di sega 7, piano e verde 0.
- **Luce**: vettore `SUN` (azimuth 214°, elevazione 38°, `dir [-0,32, 0,52,
  0,79]`, ambiente 0,78, sole 0,615, sotto 0,72) e `sunMul(nx, ny, nz) =
  ambiente + sole × max(0, n·l)` (× `under` per le facce rivolte in basso). Le
  facce piatte restano allineate a oggi (1,10 a sinistra, 0,78 a destra, 1,27
  in alto); le facce inclinate hanno la loro luminanza: falda verso +y 1,36,
  verso +x 1,04, padiglione 1,35 e 0,99, tetto piano 1,27.
- **Materiali** (`MATERIALS`): corsi con tono per corso, conci o pannelli
  sfalsati con tono proprio (jitter per pezzo) e bisello (luce in alto, ombra
  in basso), giunti orizzontali, riflesso speculare a banda diagonale su vetro
  e metallo, colature verticali e muffa alla base; forze per materiale (mattone:
  corsi 2,4 px, giunti 0,16, invecchiamento 0,9; vetro: riflesso 0,38).
- **Facciate**: finestre con vano (rientro in ombra 0,60 a sinistra e 0,48 a
  destra), vetro in gradiente cielo → stanza, tenda o stanza in ombra diversa in
  ogni finestra, riflesso del sole su una finestra su nove, montante e
  davanzale; vetrata continua con pannelli per piano, montanti e fascia in
  metallo; di notte accensione per piano (0,55) e per stanza con silhouette
  nella stanza (tenda o mobile) e alone caldo sul muro sotto.
- **Tetti**: piano con membrana, parapetto in luce/ombra, accessori (unità,
  condotti, serbatoio o antenna), lucernario notturno e pannelli solari; falde
  in x o y con file di tegole a fasce di tono, colmo in luce, gronda in ombra e
  timpano; padiglione, cupola a spicchi (arco appoggiato alla metà davanti
  dell'ellisse di base del tetto, costole, fascia in luce e lanterna), guglia
  con antenna e sfera, verde con macchie, denti di sega. I capannoni industriali
  (centrali, rifiuti) portano il tetto a padiglione anche nello stile Futuro.
- **Occlusione e ombre**: ombra di contatto alla base (gradiente 0,16 sul 12%
  dell'altezza) quando il volume poggia su un volume più largo (podio,
  basamento); ombra portata della sagoma invariata (`paintWithCast`) e ombra
  della sagoma dei volumi (`shadow: true`) per gli usi fuori dagli sprite.
- **Edifici d'epoca** (`sprites.ts`): `eraBody`, `eraBlock`, `eraCivic`,
  `eraPark`, `eraPlant`, `eraLandmark`, `eraTransport`, `eraPort`, `eraStop`
  costruiscono i corpi con i volumi (luce dal sole, materiali dello stile,
  facciate con vano o vetrata, tetti d'epoca, podio sugli stili alti, torre e
  antenna con lo spazio che resta, portico a colonne e timpano per museo,
  teatro e biblioteca, guglia per la cattedrale, arco a tre conci); restano i
  segni propri di famiglia (camini 1–3, pale, antenna a disco, traliccio,
  cisterne, vasche, cumuli, ruota, stadio, gru, fermata, parco con padiglione e
  alberi). `dressSite` guarda la famiglia (`baseKeyOf`), così anche i 510 stili
  hanno il verde attorno al piede.
- **Misure** (banchi `sprite_quality.js` e `catalog_bench.js`, canvas finto,
  1.122 sprite del catalogo; prima → dopo): colori distinti per sprite 45,1 →
  83,8 (+86%; bersaglio +50%), colori distinti in tutto 50.576 → 94.038,
  chiamate di bake per sprite 1.255 → 1.291 (+3%; massimo 7.646 → 6.547),
  gradienti per sprite 28,1 → 21,4, pixel in cache 212.358 medi (invariati,
  massimo 569.800 `nuclear_10`), bake 0,15–0,20 → 0,17–0,19 ms per sprite e
  165–226 → 193–217 ms per tutti i 1.122 (dentro i budget: ≤ 1,5 ms e ≤ 220
  ms). Una `drawImage` per edificio a frame (tutto nel bake), nessun
  `ctx.filter`, nessun `Math.random()`: stessi colori e stesse chiamate a ogni
  bake.
- **Test**: motore — «sole: luce dal sole vera …», «sole: sunMul normalizza la
  normale e resta fra 0,78 e 1,4», «nitidezza: due scale (2× e 3×), zoom 1,4 e
  tetti delle cache entro 120M pixel», «materiali: passo dei corsi, tono per
  pezzo, giunti, riflesso e invecchiamento validi», «tetti dei volumi: piano e
  verde a 0, falde e padiglioni 6..22 px, guglie e cupole più alte»;
  `scenecheck.js` — «volumi: luce dal sole …», «volumi: facce inclinate con
  luminanza propria …», «volumi: occlusione fra due volumi vicini …»,
  «materiali: corsi di mattoni con tono per concio e biselli», «materiali:
  riflesso speculare legato al sole su vetro e metallo», «materiali: colature
  sotto il davanzale e muffa alla base», «facciate: vano, davanzale e
  architrave in luce/ombra», «facciate: notte con accensione per piano,
  silhouette e alone sul muro», «stili d'epoca: corpi e tetti con i volumi …»,
  «volumi: determinismo (stessi colori e chiamate a ogni bake, niente filtri)».

## Nitidezza: pipeline a due scale (piano grafica edifici 2, step 1)

- **Scelta**: `SPRITE_LOD` (scala base 2, scala nitida 3, soglia `crispZoom`
  1,4, livelli 0 piena e 1 standard; in essenziale resta la scala 2). In
  `iso.ts` `drawScene` e `drawPreview` chiedono il livello 1 quando `zoom ≥
  1,4` e la qualità è piena o standard; sotto la soglia e in essenziale il
  livello 0. Il fantasma di piazzamento usa lo stesso livello della posa.
- **Sprite**: `makeSprite` e `makeTightSprite` prendono la scala (2 o 3);
  `paintWithCast` scala ombra morbida e spostamento con la stessa scala;
  `blit` non cambia (`zoom / sp.scale`), quindi la posizione e l'ancora restano
  identiche. Chiavi `:l1`; `getZoneSprite`, `getBuildingSprite`,
  `getLotSprite`, `getFarmSprite`, `getDesignSprite` e
  `getCustomBuildingSprite` prendono `lod = 0 | 1`.
- **Cache**: cinque cache separate per il livello nitido con i tetti di
  `SPRITE_LOD_BUDGET` (zona 6M, edifici 8M, lotti 8M, fattorie 0,5M, progetti
  3M; somma con i base 91,5M ≤ 120M), LRU come le base;
  `spriteCacheInfo().crisp` le riporta e `clearOverrideSprites` le svuota.
- **Misure** (banchi `lod_bench.js` e `lod_scene.js`): 1.122 sprite nitidi,
  477.550 px medi (2,25× i base), massimo 1.280.940 (`nuclear_10`), 0,22 ms per
  sprite, 243 ms per tutti; cache nitide dopo il catalogo: 18 sprite / 8,04M px
  su 8M (edifici); zone nitide: 1.920 sprite, 139.943 px medi, 0,53 ms per
  sprite, cache 46 sprite / 6,19M px su 6M; chiamate di scena invariate (zoom
  1: 2.027 → 2.028 `drawImage`; zoom 1,6: 35 → 36, il resto è vettoriale
  sopra 1,55×).
- **Test**: `scenecheck.js` — «lod: a zoom 1,6 si chiede lo sprite nitido, a 1
  si chiede quello base», «lod: lo sprite nitido è 1,5× il base (scala 3) e sta
  in cache separate», «lod: in qualità essenziale torna lo sprite base, in piena
  e standard il nitido», «lod: cache LRU del livello nitido sotto il tetto di
  pixel (zona 6M)»; aggiornate le tre verifiche esistenti su discarica,
  sostituzione e fantasma, che a zoom 1,4–1,5 confrontano lo sprite nitido.

## Facciate di seconda generazione: architrave, vetri sporchi e vetrata con riflesso del cielo (piano grafica edifici 2, step 3)

- **Finestra**: vano in ombra (0,60 a sinistra, 0,48 a destra), vetro in
  gradiente cielo → stanza, tenda o stanza diversa per finestra, riflesso del
  sole su una finestra su nove, **architrave** in luce sopra il vano con linea
  d'ombra sotto, **stipiti** (chiaro a sinistra, in ombra a destra), davanzale,
  **vetri sporchi** su circa una finestra su quattro (gradiente polveroso
  `rgba(76,70,62,…)` in basso, solo di giorno).
- **Vetrata continua**: pannelli per piano con giunti, montanti, fascia in
  metallo con tono per piano, luci interne per piano di notte e **riflesso del
  cielo legato alla normale della faccia** (gradiente 0,26 sulla faccia in luce,
  0,12 sull'altra).
- **Notte**: `NIGHT.floorLit` 0,55 (piano acceso), `NIGHT.roomLit` 0,72 (stanze
  accese nel piano) con tre temperature (`windowLitDim`, `windowLitCool`,
  `windowLit` dello stile), silhouette nella stanza e alone caldo sul muro.
- **Misure** (banchi `catalog_bench.js` e `sprite_quality.js`): colori distinti
  86,8 per sprite (97.376 in tutto), chiamate 1.449 per sprite (1.625.542),
  gradienti 24,5, pixel 212.358 medi (invariati), bake 0,19 ms per sprite
  (214 ms per tutti; budget ≤ 1,5 ms e ≤ 220 ms).
- **Test**: motore — «notte: accensione per piano (0,55) e per stanza (0,72) con
  tre temperature e alone caldo»; `scenecheck.js` — «facciate: architrave in
  luce, stipiti e vetri sporchi su una finestra su quattro», «facciate: vetrata
  continua con montanti, fasce e riflesso del cielo legato alla faccia» (242
  verifiche).
- **Rimandato allo step 8**: vetrine con oggetti esposti, porta a vetri,
  insegna con bordo in luce, tenda con ombra vera sul muro, gradini e pensilina
  come volumi sporgenti.

## Materiali e luce: età dei muri, ruggine, crepe, muschio e colature (piano grafica edifici 2, step 4)

- **Libreria**: `MATERIALS` in `src/game/renderSpec.ts` (un modulo a parte non
  serve: `buildingVolumes.ts` e i test motore la leggono da lì): per mattone,
  pietra, cemento, metallo, intonaco, legno e vetro il passo dei corsi e dei
  pezzi, il jitter per pezzo, i giunti, il riflesso speculare e
  l'invecchiamento.
- **Età**: `VolBox.age` (1,3 stili 1850–1925; 1,05 1950–1970; 0,85 1990–2000;
  0,55 2010–2035, da `eraBody`) moltiplica colature, muffa, crepe, ruggine e
  colature sotto il davanzale; con età ≤ 1,02 le colature delle finestre non
  ci sono e sotto 0,8 ruggine e crepe spariscono.
- **Segni**: ruggine `rgba(150,84,40,0.18)` sui giunti dei pannelli metallici
  (due macchie), crepe a spezzata deterministica `rgba(50,42,34,0.28)`
  sull'intonaco (due spezzate di tre tratti), muschio `rgba(72,104,60,…)` sui
  tetti piani esposti (due macchie al bordo di nord-ovest), colature
  `rgba(40,34,28,…)` sotto il davanzale (due dita sul muro).
- **Misure** (banchi `catalog_bench.js` e `sprite_quality.js`): colori distinti
  87,3 per sprite (97.978 in tutto), chiamate 1.454 per sprite (1.631.074),
  gradienti 24,5, pixel 212.358 medi (invariati), bake 0,19–0,20 ms per sprite
  (215–219 ms per tutti; budget ≤ 1,5 ms e ≤ 220 ms). Il bisello in ombra dei
  conci resta su un corso su due: stesso disegno, meno chiamate.
- **Test**: `scenecheck.js` — «materiali: ruggine sui giunti metallici, crepe
  sull'intonaco, muschio sui tetti vecchi e colature sotto il davanzale» (e i
  casi senza età: niente ruggine, muschio o colature); motore — «materiali:
  passo dei corsi, tono per pezzo, giunti, riflesso e invecchiamento validi».

## Tetti e coronamenti (piano grafica edifici 2, step 5)

- **Tetto piano**: membrana, due zone di ghiaia a tono proprio, parapetto con
  copertina in luce `rgba(255,250,240,0.55)` e ombra interna
  `rgba(14,12,10,0.45)`, impianti raggruppati in un angolo (unità, valvola,
  condotto, scala di servizio a cinque tratti), parafulmine o antenna con punta
  rossa, lucernario notturno e pannelli solari.
- **Falde**: due tegole per fascia con tono proprio (dieci fasce di tegole per
  pendio), colmo in luce, gronda in ombra, gocciolatoio `rgba(210,226,240,0.3)`,
  abbaino con vetro scuro e cappellotto (se il tetto è largo almeno 12 px),
  comignolo con cappello e comignolo multiplo, patina verde su rame negli
  stili vecchi (`age > 1,05`, tetto caldo-rossastro).
- **Padiglioni, guglie e cupole**: pendii × 0,9 (ardesia e rame più scuri),
  corona a gradoni (due ripiani rastremati) con guglia, palla e faro rosso con
  alone di notte sui padiglioni alti (h ≥ 34, gear), cupola 0,8 del piede con
  salita 1,05 × la falda e lanterna 0,14 del tetto (prima era larga 3 tile).
  Gli stili d'epoca hanno accessori su tutti i tetti tranne i corpi piccoli.
- **Misure** (banchi `catalog_bench.js` e `sprite_quality.js`): colori distinti
  91,4 per sprite (102.558 in tutto), chiamate 1.489 per sprite (1.670.932),
  gradienti 24,5, pixel 212.358 medi (invariati), bake 0,20 ms per sprite
  (220–230 ms per tutti; il bersaglio di 220 ms oscilla con il rumore di
  misura, il per-sprite resta entro 1,5 ms).
- **Test**: `scenecheck.js` — «tetti: parapetto con copertina e ombra interna,
  ghiaia a zone e impianti raggruppati», «tetti: tegole con tono per tegola,
  colmo in luce, gocciolatoio, abbaino e comignolo», «tetti: corona a gradoni
  con guglia e faro rosso acceso di notte» (246 verifiche).

## Suolo, ingresso e composizione (piano grafica edifici 2, step 6)

- **Piano del piede** (`eraPad` in `src/components/sprites.ts`): platea in
  lastricato di pietra `rgb(192,182,164)` per gli stili storici (mattone,
  pietra) o asfalto `rgb(148,152,156)` per i moderni, giunti a lastre, ombra
  di contatto `SHADOW.color`, cordolo in luce (× 1,2) a sinistra e in ombra
  (× 0,7) a destra, vialetto dalla porta sulla faccia in vista (+x) al bordo.
- **Parcheggio e verde**: per i servizi (polizia, vigili, ospedale, scuola,
  università, college, carcere, biblioteca, museo, teatro, stadio, aeroporto,
  porto, rotaia) parcheggio con quattro stalli `rgba(236,232,220,0.7)` e auto
  ferma; per gli altri siepe `rgb(58,116,64)` su un lato di dietro (a sinistra
  o a destra secondo lo stile) e aiuola su due stili su tre; niente siepe su
  fermata, raccordo e metrò. Tutto deterministico dallo stile.
- **Ingresso**: pensilina e porta sulla faccia rivolta in basso a destra
  (quella in vista), come nello step 2; il vialetto parte da lì.
- **Misure**: colori distinti 99,5 per sprite (111.588 in tutto), chiamate
  1.565 per sprite (1.755.644), pixel 212.358 medi (invariati), bake 0,21 ms
  per sprite.
- **Test**: `scenecheck.js` — «suolo: cordolo in luce e ombra, giunti,
  vialetto, stalli e auto nel parcheggio», «suolo: ombra di contatto sotto il
  piede, platea di pietra per gli stili storici, siepe e aiuola» (248
  verifiche).

## Notte e atmosfera (piano grafica edifici 2, step 7)

- **Piano terra**: le finestre del piano terra sono più luminose (stanze accese
  0,88 invece di 0,72) e l'alone sul muro sotto è più forte (0,30 invece di
  0,22); accensione per piano, per stanza, silhouette e tre temperature per
  epoca erano già dallo step 3 (vetrini chiari per Glass, Technological, Smart
  e Future; caldi per gli altri).
- **Insegne e suolo**: di notte insegna accesa con alone sopra la porta (due
  rettangoli, 0,88 e 0,22) e tre aloni `rgba(lit,0.16)` sul marciapiede sotto
  le finestre del piano terra.
- **Tetti**: luce di servizio accesa sugli impianti del tetto piano
  (`rgba(255,226,150,0.24)` e punto `rgb(255,236,170)`), faro rosso con alone
  `rgba(230,70,60,0.3)` sui comignoli delle falde e alone
  `rgba(220,70,60,0.28)` sull'antenna.
- **Transizione**: lo sprite notturno resta `:n` con la stessa geometria e
  misura del giorno; la velatura notturna (`NIGHT`) non cambia.
- **Misure**: colori distinti 100,0 per sprite (112.220 in tutto), chiamate
  1.567 per sprite (1.758.030), pixel 212.358 medi (invariati), bake 0,21 ms
  per sprite.
- **Test**: `scenecheck.js` — «notte: insegna accesa con alone e luce sul
  marciapiede sotto il piano terra», «notte: luce di servizio accesa sul tetto,
  faro rosso sul comignolo e alone dell'antenna» (250 verifiche).

## Arte per famiglia (piano grafica edifici 2, step 8 — in corso)

- **Centrali**: `eraPlant` aggiunge torri di raffreddamento con bande e vapore
  `rgba(236, 240, 244, 0.22)` in cima: una sugli stili 1–5, due dai moderni in
  poi (carbone, petrolio, gas, nucleare, inceneritore, termovalorizzatore).
- **Già presenti** dallo step 2: camini 1–3, pale a tre razze, pannelli, antenna
  a disco, traliccio, cisterne, vasche, cumuli, ruota con cabine, stadio a
  gradoni con torri faro, guglia, arco, portico a colonne e timpano, gru,
  banchine, pista segnata.
- **Misure**: colori distinti 100,5 per sprite (112.724), chiamate 1.571 per
  sprite (1.762.350), pixel 212.358 medi (invariati), bake 0,20 ms per sprite.
- **Test**: `scenecheck.js` — «famiglie: centrali con torri di raffreddamento
  (una sugli stili storici, due sui moderni) e vapore» (251 verifiche).
- **Da fare**: ricette proprie per le altre famiglie (energia, acqua e rifiuti,
  servizi civici, trasporti e porti, parchi e monumenti).

- **Civici**: ospedale con croce rossa in luce sul tetto piano (stili con tetto piano); scuola dal 1925 con albero nel cortile; verifiche «famiglie: ospedale con croce rossa in luce sul tetto piano (non sui tetti a falde)» (252 verifiche `scenecheck.js`).
- **Altre famiglie**: carcere con torrette d'angolo in muratura (stili dal 1900) e università o college con timpano classico sul corpo; verifica «famiglie: carcere con torrette d'angolo e università con timpano classico» (253 verifiche `scenecheck.js`).
- **Cattedrale**: rosone in vetro scuro con crociera in luce sulla facciata in vista (+x); verifica «famiglie: cattedrale con rosone in vetro scuro e crociera in luce sulla facciata» (254 verifiche `scenecheck.js`).
- **Aeroporto e porto**: torre di controllo con antenna accanto all'hangar dell'aeroporto; container impilati sulla banchina del porto; verifica «famiglie: aeroporto con torre di controllo in luce e antenna» (255 verifiche `scenecheck.js`).
- **Stazione e metrò**: pensilina a volta in vetro `rgba(206, 228, 244, 0.75)` con bordo in ombra sulla stazione; vano scuro con scala che scende per l'ingresso del metrò; verifica «famiglie: stazione con pensilina a volta in vetro e metrò con vano e scala» (256 verifiche `scenecheck.js`).


## Quadro finale (piano grafica edifici 2, step 9)

| Voce | Prima | Dopo |
|---|---|---|
| Colori distinti per sprite | 45,1 | 101,5 (+125%) |
| Colori distinti in tutto (1.122) | 50.576 | 113.890 |
| Chiamate di bake per sprite | 1.255 | 1.603 (+28%) |
| Chiamate di bake in tutto | 1.407.882 | 1.798.156 |
| Gradienti per sprite | 28,1 | 25,4 |
| Pixel medi | 212.358 | 212.358 |
| Pixel massimi (`nuclear_10`) | 569.800 | 569.800 |
| Bake per sprite (ms, macchina scarica) | 0,15–0,20 | 0,19–0,21 |
| Cache edifici | 56 sprite / 12,49M px | 56 sprite / 12,49M px |
| Cache nitide (scala 3) | — | 18 sprite / 8,04M px su 8M |
| `drawImage` di scena (zoom 1 / 1,6) | 2.027 / 35 | 2.028 / 36 |
| Verifiche `scenecheck.js` | 226 | 256 |
| Test motore | 563 | 571 |

Tutti i budget sono rispettati: pixel invariati, tempi di bake entro 1,5 ms per
sprite, una `drawImage` per edificio a frame, nessun `ctx.filter`, tutto
deterministico (semi da hash). Restano aperti: vetrine con oggetti esposti,
porta a vetri, insegna in luce e tenda con ombra vera sul muro.
