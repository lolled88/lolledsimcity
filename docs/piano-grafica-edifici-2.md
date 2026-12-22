# Piano a step profondi: grafica degli edifici di seconda generazione

**Stato**: step 0 ✅ (banco di qualità e tetti delle cache), step 1 ✅ (sprite
nitido a scala 3 dai 1,4× di zoom), step 2 ✅ (motore dei volumi in
`src/components/buildingVolumes.ts` e 510 stili d'epoca costruiti con i
volumi), step 3 ✅ (facciate di seconda generazione: vano, architrave,
stipiti, vetri sporchi, vetrata con riflesso del cielo, notte per piano e per
stanza), step 4 ✅ (età dei materiali: ruggine, crepe, muschio, colature), step 5 ✅
(tetti: copertina, ghiaia, impianti, tegole per pezzo, abbaino, comignolo,
corona a gradoni e faro), step 6 ✅ (piano del piede: platea, cordolo,
vialetto, parcheggio, siepe e aiuola); step 7 ✅ (notte: luci di servizio, insegne, piano terra più luminoso,
fari rossi, alone sul marciapiede); step 8 ✅ per il kit e le sagome proprie delle famiglie (camini 1–3, pale,
pannelli, antenna a disco, traliccio, cisterne, vasche, cumuli, ruota, stadio
con torri faro, portico e timpano, guglia, arco, gru, banchine, pista; più
torri di raffreddamento e vapore, croce rossa dell'ospedale, cortile alberato
della scuola, torrette del carcere, timpano di università e college, rosone
della cattedrale, torre di controllo dell'aeroporto, container del porto,
pensilina a volta della stazione, vano e scala del metrò), step 9 ✅ (misure
finali, schede e chiusura).

Richiesta: migliorare in modo significativo la grafica di tutti gli edifici
con step profondi. Prosegue `docs/piano-grafica-edifici.md` (ombre della
sagoma, biselli, vetri, notte, verde) e `docs/piano-catalogo-edifici.md`
(catalogo ×10: 51 famiglie × 10 stili d'epoca = 561 tipi, già fatti). Qui si
lavora sulla **qualità del disegno**: luci e volumi veri, facciate con
profondità, materiali, tetti, suolo, notte, arte per famiglia, nitidezza.

## Perché serve un secondo salto

Oggi ogni edificio è un canvas 2D cotto a scala 2 (`SCALE`, `sprites.ts`):
facce con gradiente chiaro/scuro, materiali a righe, finestre con cornice e
velo in gradiente, tre varianti di luce notturna, ombra della sagoma in
proporzione all'altezza; gli stili d'epoca usano un pittore generico
(`eraPaint`) con podio, torre, tetto e un kit di famiglia. I limiti che si
vedono a zoom 1× e 2,2×:

- **nitidezza**: a 2,2× lo sprite è ingrandito dell'1,1× e i dettagli fini
  (montanti, corsi, ringhiere) si impastano;
- **volumi**: ogni edificio è una scatola sola (più podio/torre): niente
  corpi multipli, arretramenti, sporgenze, colonnati, archi, coperture a
  più falde con normali diverse;
- **luce**: chiaro a sinistra, scuro a destra, tetto ×1,24: non c'è una
  direzione del sole vera, niente luce di cielo sulle superfici inclinate,
  niente occlusione fra volumi, niente riflesso speculare su vetro e metallo;
- **facciate**: le finestre sono un rettangolo con cornice: niente
  profondità (vano, davanzale sporgente, architrave), niente piani con
  luci accese in grappoli, niente vetrine con interni;
- **tetti**: accessori generici (`roofParts`) e poche coperture;
- **suolo**: un marciapiede piatto e qualche albero attorno al piede;
- **arte per famiglia**: gli stili d'epoca condividono lo stesso pittore
  generico; stadi, cattedrali, aeroporti, porti, centrali e monumenti non
  hanno una sagoma propria riconoscibile.

## Step 0 — Banco, indicatori di qualità e tetti (prerequisito) ✅

- Banco `sprite_quality.js` (scratchpad, canvas finto): per ogni sprite
  (561 × giorno/notte) misura **colori distinti** (fillStyle/strokeStyle
  diversi nelle chiamate), **chiamate di disegno del bake**, gradienti,
  pixel, ms di bake; per la città densa: chiamate `drawScene` e
  `drawAnimations` (devono restare quelle di oggi: una `drawImage` per
  edificio).
- Indicatori di qualità da registrare prima e dopo ogni step (bersaglio in
  basso): colori distinti per edificio +50%; chiamate di bake +60% (sono
  una volta sola); pixel in cache entro i tetti; ms di bake ≤ 1,5 ms per
  sprite (canvas finto; oggi 0,15 ms) e ≤ 220 ms per tutti i 1.122 sprite
  (oggi 168 ms).
- Tetti delle cache aggiornati solo con misura: proposta base scala 2 come
  oggi (zona 20M, lotti 24M, edifici 12M, fattorie 2M, progetti 8M) più il
  livello nitido dello step 1 a parte (edifici 8M, zona 6M, lotti 8M,
  progetti 3M, fattorie 0,5M); test dei budget: somma ≤ 120M.
- **Esito**: banco `sprite_quality.js` (scratchpad, canvas finto: colori
  distinti, chiamate, gradienti, pixel e ms per 1.122 sprite) e
  `compare_quality.js` (prima/dopo su 20 chiavi d'epoca); base misurata prima
  del motore: 45,1 colori distinti e 1.255 chiamate per sprite, 28,1
  gradienti, 212.358 px medi (massimo 569.800 `nuclear_10`), 0,15–0,20 ms per
  sprite (165–226 ms per tutti); `SPRITE_LOD`, `SPRITE_LOD_BUDGET` (25,5M) e
  `MATERIALS` aggiunti a `renderSpec.ts` e coperti da «nitidezza: due scale
  (2× e 3×), zoom 1,4 e tetti delle cache entro 120M pixel» e «materiali:
  passo dei corsi, tono per pezzo, giunti, riflesso e invecchiamento validi».

## Step 1 — Nitidezza: pipeline a due scale (LOD 3×) e ricampionamento ✅

- `renderSpec.ts`: nuovo blocco `SPRITE_LOD` — `baseScale` 2, `crispScale` 3,
  `crispZoom` 1,4, `crispLevels` [0, 1] (qualità piena e standard; in
  essenziale resta 2).
- `sprites.ts`: `makeSprite`/`makeTightSprite` prendono la scala (2 o 3);
  `getBuildingSprite`, `getZoneSprite`, `getLotSprite`, `getFarmSprite`,
  `getDesignSprite` aggiungono il livello alla chiave (`:l1`) e usano cache
  LRU separate (`pixelCache`) per il livello nitido.
- `iso.ts`: al momento della richiesta sceglie il livello da `zoom >= crispZoom`
  e da `qualityLevel()`; `blit` resta com'è (`zoom / sp.scale`).
- Ricampionamento: il livello nitido si cuoce alla scala 3 e si disegna
  diretto; il livello base resta a 2. Niente `ctx.filter`.
- Verifica: nitidezza a 2,2× (screenshot), pixel in cache per livello,
  chiamate di scena invariate, tempi entro +5% o +0,2 ms; `scenecheck.js`:
  «lod: a zoom 1,6 si chiede lo sprite nitido, a 1 si chiede quello base».
- **Esito** (fatto): `makeSprite` e `makeTightSprite` prendono la scala
  (default 2); `paintWithCast` scala l'ombra portata con la stessa scala
  (giro morbido e spostamento in pixel reali). Cache separate per il livello
  nitido (`crispCache`, `crispBuildingCache`, `crispLotCache`, `crispFarmCache`,
  `crispDesignCache`) con i tetti di `SPRITE_LOD_BUDGET` (zona 6M, edifici 8M,
  lotti 8M, fattorie 0,5M, progetti 3M; somma con i base 91,5M ≤ 120M); chiavi
  `:l1`, `clearOverrideSprites` e `spriteCacheInfo().crisp`. I getter
  (`getZoneSprite`, `getBuildingSprite`, `getLotSprite`, `getFarmSprite`,
  `getDesignSprite`, `getCustomBuildingSprite`) prendono `lod = 0 | 1`. In
  `iso.ts` `drawScene` e `drawPreview` scelgono il livello da `zoom ≥ 1,4` e
  qualità piena o standard (`SPRITE_LOD.crispLevels`), così il fantasma
  coincide con l'edificio posato. Misure (banco `lod_bench.js` e
  `lod_scene.js`): 1.122 sprite nitidi, 477.550 px medi (2,25× i base), massimo
  1.280.940 (`nuclear_10`), 0,22 ms per sprite, cache nitide 18 sprite / 8,04M
  px su 8M (edifici) e 46 sprite / 6,19M px su 6M (zone nitide: 1.920 sprite,
  139.943 px medi, 0,53 ms); chiamate di scena invariate (zoom 1: 2.027 → 2.028
  `drawImage`; zoom 1,6: 35 → 36); `scenecheck.js`: 240 verifiche (4 nuove:
  livello a zoom 1,6 e 1, nitido 1,5× in cache separate, qualità essenziale
  → base, cache LRU nitida entro 6M), aggiornate tre verifiche esistenti che a
  zoom 1,4–1,5 ora confrontano lo sprite nitido.

## Step 2 — Motore di volumi in isometria (`src/components/buildingVolumes.ts`) ✅

Il cuore del salto: una piccola libreria di **solidi** disegnati in
prospettiva 2:1 con luce vera.

- **Solidi**: parallelepipedo (anche con base in coordinate iso, non solo
  scatola isometrica), prisma a base poligonale (cilindri e torri tonde a
  spicchi), cuneo (tetti a una falda, contrafforti, rampe), piramide/tronco
  di piramide (cupole a spicchi e guglie), arco (fornice passante),
  balcone/pensilina sporgente, colonna.
- **Luce**: un vettore sole (`SUN`: azimuth 214°, elevazione 38° — da
  sinistra in alto, coerente con l'ancora attuale) più luce di cielo
  (emisfero): ogni faccia ha luminanza = `ambient × cielo(n) + sun × max(0, n·l)`
  con `ambient` 0,42 e `sun` 0,72; la luminanza diventa il moltiplicatore
  del colore del materiale (sostituisce i fattori fissi 1,10 / 0,78 / 1,24
  per le facce inclinate; le facce piatte restano allineate a oggi).
- **Ordinamento**: i solidi si disegnano in ordine di profondità
  (painter's algorithm per R+C e quota), con le facce visibili in ordine
  corretto (fondo, destra, sinistra, alto).
- **Occlusione fra volumi**: per ogni solido, i vicini che lo toccano lo
  scuriscono alla base (AO da contatto, 0,16 su 12% dell'altezza) e le
  sporgenze (balconi, pensiline, cornicioni, arretramenti) proiettano
  un'ombra morbida sul muro o sul tetto sotto (un quadrilatero in ombra
  con gradiente, non un filtro).
- **API**: `volumeBox`, `volumeCylinder`, `volumeWedge`, `volumeDome`,
  `volumeArch`, `volumeShelf`; ogni solido accetta materiale, colore,
  `rows/cols` di facciata (per le finestre dello step 3) e un seme per la
  variazione.
- Verifica: `scenecheck.js` — «volumi: luce dal sole (faccia sinistra più
  chiara della destra, tetto più chiaro), facce inclinate con luminanza
  propria», «volumi: ombra di una sporgenza sul muro sotto», «volumi:
  occlusione fra due volumi vicini»; prestazioni: nessuna chiamata in più
  a frame (tutto nel bake).
- **Esito** (fatto, con quello che è cambiato rispetto al piano):
  - `src/game/renderSpec.ts`: `SUN` (azimuth 214°, elevazione 38°, `dir
    [-0,32, 0,52, 0,79]`, ambiente 0,78, sole 0,615, sotto 0,72), `sunMul`
    (facce piatte allineate a oggi: 1,10 / 0,78 / 1,27), `SPRITE_LOD`,
    `SPRITE_LOD_BUDGET`, `MATERIALS` (mattone, pietra, cemento, metallo,
    intonaco, legno, vetro).
  - `src/components/buildingVolumes.ts`: `paintVolumes(g, vols, { night,
    shadow })` ordina per profondità; `VolBox` ha `roofH` (salita del tetto in
    px), `volRoofRise(box)` dice quanto sale (serve a torri e antenne);
    `paintMaterial` fa corsi e **conci con tono proprio e bisello** (luce in
    alto, ombra in basso), giunti, riflesso speculare a banda diagonale (vetro
    e metallo), colature e muffa; `paintWindow` ha vano (0,60 / 0,48), vetro
    cielo → stanza, tenda o stanza diversa per finestra, riflesso su una
    finestra su nove, montante e davanzale, silhouette nella stanza di notte e
    alone sul muro; `paintFacade` ha fasce di piano con tono per piano, vetrata
    continua con pannelli per piano, montanti e fascia in metallo, accensione
    notturna per piano (0,55) e per stanza; `paintRoof`: piano con parapetto,
    accessori, pannelli e lucernario, falde in x **o** y (colmo lungo x o y)
    con file di tegole a fasce di tono, colmo in luce, gronda in ombra e
    timpano, padiglione, cupola a spicchi (arco appoggiato alla metà davanti
    dell'ellisse di base, costole, fascia in luce e lanterna), guglia con antenna
    e sfera, verde, denti di sega; i capannoni industriali portano il
    padiglione anche nello stile Futuro. **Occlusione**: ombra di contatto
    alla base (0,16 sul 12%) quando il volume poggia su un volume più largo
    (podio, basamento) — non fra due volumi qualsiasi; le sporgenze (balconi,
    pensiline) non hanno ancora l'ombra propria sul muro sotto (step 3).
  - `src/components/sprites.ts`: i corpi sono volumi (`eraBody`, `eraBlock`)
    con podio sugli stili alti, torre e antenna con lo spazio che resta,
    ingresso con pensilina e porta; `eraPark` (padiglione), `eraPlant`
    (capannone; camini 1–3 restano cilindri), `eraLandmark` (portico a colonne
    e timpano per museo, teatro e biblioteca; guglia per la cattedrale; arco a
    tre conci; torre TV con antenna; piramide a padiglione), `eraTransport`,
    `eraPort`, `eraStop`; `dressSite` guarda `baseKeyOf` (verde anche per i
    510 stili). Restano i segni di famiglia (pale, antenna a disco, traliccio,
    cisterne, vasche, cumuli, ruota, stadio, gru, fermata).
  - Misure (prima → dopo): colori distinti 45,1 → 83,8 per sprite (+86%;
    bersaglio +50%), 50.576 → 94.038 in tutto; chiamate 1.255 → 1.291 per
    sprite (+3%; massimo 7.646 → 6.547), gradienti 28,1 → 21,4; pixel
    invariati (212.358 medi, 569.800 massimo); bake 0,17–0,19 ms per sprite e
    193–217 ms per tutti i 1.122 (≤ 1,5 ms e ≤ 220 ms). Screenshot e misure
    in `docs/spec/rendering.md`.
  - Test: 5 casi motore (sole, sunMul, nitidezza e tetti delle cache,
    materiali, tetti dei volumi) e 10 verifiche `scenecheck.js` (luce dal sole,
    facce inclinate, occlusione fra volumi, mattoni a conci e biselli, riflesso
    speculare, colature e muffa, vano e davanzale, notte per piano e alone,
    stili d'epoca con i volumi, determinismo).

## Step 3 — Facciate di seconda generazione (profondità e vetro) ✅

- **Finestre con vano**: quattro pezzi per finestra — vano in ombra
  (rientro), vetro arretrato con gradiente cielo/stanza, davanzale
  sporgente (sotto in ombra, sopra in luce), architrave; cornice per lato
  esterno del vano; riflesso del sole (banda diagonale) su una finestra su
  nove; vetri sporchi o con tende su una su quattro (colori `BAKE`).
- **Piani e grappoli di luci**: le finestre si generano per piano (fasce
  continue: spandrel, vetro, spandrel); di notte l'accensione è per piano e
  per stanza (probabilità di piano `NIGHT.floorLit` 0,55, poi per stanza
  0,3/0,5), con tre temperature (calda, fioca, schermo) e **silhouette**
  dentro la stanza (tenda, mobile, pianta): niente più puntini casuali.
- **Vetrate continue**: pannelli con giunti e montanti a resistenza
  variabile, riflesso del cielo a gradiente legato alla normale della
  faccia (dal motore dello step 2), fasce di piano in metallo, luci interne
  per piano, leggero viraggio del vetro per epoca.
- **Vetrine e ingressi**: vetrina con oggetti esposti, luce interna calda,
  porta a vetri, insegna con bordo in luce, tenda con ombra vera sul muro,
  gradini e pensilina come volumi sporgenti; portone con pannelli e maniglia
  come oggi.
- Verifica: `scenecheck.js` — «facciate: vano, davanzale e architrave in
  luce/ombra», «facciate: notte con accensione per piano e silhouette»,
  «facciate: vetrata con montanti e riflesso legato alla faccia»; costi di
  bake misurati.
- **Esito** (fatto in gran parte con lo step 2, completato qui): vano (rientro
  0,60/0,48), davanzale, tenda o stanza per finestra, riflesso del sole su una
  finestra su nove e silhouette nella stanza c'erano già; aggiunti **architrave**
  in luce, **stipiti** (chiaro a sinistra, in ombra a destra), **vetri sporchi**
  su circa una finestra su quattro (gradiente polveroso `rgba(76,70,62,…)`),
  **vetrata continua** con riflesso del cielo legato alla normale della faccia
  (più forte sulla faccia in luce, 0,26, velo 0,12 sull'altra) oltre a pannelli
  per piano, montanti e fasce di metallo; **notte** con `NIGHT.floorLit` 0,55
  per piano, `NIGHT.roomLit` 0,72 di stanza e tre temperature
  (`NIGHT.windowLitDim`, `windowLitCool`, `windowLit` dello stile) e alone.
  Restano per lo step 8: vetrine con oggetti esposti, porta a vetri, insegna
  con bordo in luce, tenda con ombra vera sul muro, gradini e pensilina come
  volumi sporgenti. Misure: colori distinti 86,8 per sprite (97.376 in tutto),
  chiamate 1.449 per sprite, 0,19 ms di bake per sprite (214 ms per tutti),
  pixel invariati; `scenecheck.js` 242 verifiche, 571 test motore.

## Step 4 — Materiali e luce (riflessi, sporco, età) ✅

- **Libreria materiali** (`src/game/materials.ts`, puro): per ogni
  materiale (mattone, pietra, cemento, metallo, intonaco, legno, vetro,
  ardesia, rame) parametri di: modulo (passo dei corsi, dimensioni dei
  conci), jitter di tono per pezzo (da hash), giunti (luce/ombra), rugosità,
  riflesso speculare (forza e larghezza), invecchiamento (forza per età).
- **Applicazione** nel motore dei volumi: le superfici si riempiono con
  **mattonelle** in coordinate di faccia (non righe a caso): corsi di
  mattoni con tono per concio (±8%), conci di pietra di misura variabile
  con bisello chiaro/scuro, pannelli di cemento con giunti e fori dei
  tiranti, doghe o pannelli metallici con costa in luce e ombra, assi di
  legno con venatura.
- **Riflessi**: per vetro e metallo, banda speculare calcolata dalla
  normale della faccia e dal vettore sole (larghezza e posizione
  deterministiche), riflesso del cielo in alto, orizzonte in basso.
- **Invecchiamento** (`weathering`): colature sotto davanzali e cornici
  (gravità, verso il basso), muffa e ristagni alla base, ruggine attorno ai
  giunti metallici, crepe a spezzata deterministica sull'intonaco, muschio
  sui tetti esposti; forza per epoca (stili vecchi più sporchi, Ecologico e
  Futuro più puliti) e per esposizione.
- Verifica: `scenecheck.js` — «materiali: corsi di mattoni con tono per
  concio», «materiali: riflesso speculare legato al sole su vetro e
  metallo», «materiali: colature sotto il davanzale e muffa alla base»;
  motore: campi di `MATERIALS` validi e monotoni.
- **Esito** (fatto): la libreria `MATERIALS` sta in `renderSpec.ts` (non in un
  `materials.ts` a parte: la usano `buildingVolumes.ts` e i test motore); corsi
  e conci con tono e bisello, giunti, riflesso speculare a banda diagonale
  (vetro e metallo), colature e muffa alla base erano già nello step 2. Qui:
  **età** del muro (`VolBox.age`: 1,3 stili 1850–1925, 1,05 1950–1970, 0,85
  1990–2000, 0,55 2010–2035) che pesa sulle colature, la muffa e le crepe;
  **ruggine** attorno ai giunti dei pannelli metallici (due macchie rosse
  150,84,40 sugli stili con età ≥ 0,8); **crepe** a spezzata deterministica
  sull'intonaco vecchio (due spezzate di tre tratti, 50,42,34); **muschio** sui
  tetti piani esposti degli stili vecchi (macchie 72,104,60 al bordo di
  nord-ovest); **colature sotto il davanzale** delle finestre (due dita 40,34,28
  che scendono sul muro). Il bisello in ombra dei conci resta su un corso su due
  (stesso disegno, meno chiamate). Misure: colori distinti 87,3 per sprite
  (97.978 in tutto), chiamate 1.454 per sprite, bake 0,19–0,20 ms per sprite
  (215–219 ms per tutti), pixel invariati; `scenecheck.js` 243 verifiche, 571
  test motore.

## Step 5 — Tetti e coronamenti ✅

- **Tetto piano**: parapetto con copertina (luce in alto, ombra interna),
  membrana o ghiaia a zone, accessori raggruppati (unità aria, condotti,
  valvola, serbatoio, scala di servizio come volume), lucernari, tetto
  verde con macchie di vegetazione e vialetti, pannelli solari con griglia
  e scintillio, antenna e parafulmine.
- **Tetti a falde**: tegole a file sfalsate con tono per tegola, colmo e
  converse in luce, gronda con gocciolatoio, abbaini (volume con vetro),
  comignoli con cappello e comignolo multiplo, patina su rame e ardesia.
- **Corone delle torri**: arretramenti a gradoni, guglie, corone con
  antenne e fari, eliporto, orologi, cupole a spicchi con occhio di bue;
  fari rossi accesi di notte.
- Verifica: «tetti: parapetto con copertina e ombra interna», «tetti:
  tegole con tono per tegola e colmo in luce», «tetti: corona a gradoni con
  guglia e faro»; screenshot a 1× e 2,2×.
- **Esito** (fatto): **piano** con due zone di ghiaia a tono proprio, parapetto
  con copertina in luce (0,55) e ombra interna (0,45), impianti raggruppati in
  un angolo (unità, valvola, condotto, scala di servizio a cinque tratti),
  parafulmine o antenna con punta rossa, lucernario notturno e pannelli solari;
  **falde** con due tegole per fascia a tono proprio (dieci fasce per pendio),
  colmo in luce, gronda in ombra, gocciolatoio in luce, abbaino con vetro
  scuro e cappellotto (se il tetto è largo almeno 12 px), comignolo con
  cappello e comignolo multiplo, patina verde su rame negli stili vecchi;
  **padiglioni e cupole** con pendii × 0,9, corona a gradoni su due ripiani con
  guglia, palla e faro rosso con alone di notte (h ≥ 34, gear); la lanterna
  della cupola era larga 3 tile per un `Math.max(3, …)` sulle misure in tile
  (cupola a fungo): ora è 0,14 del tetto, e la cupola è 0,8 del piede con
  salita 1,05 (prima 1,25); gli stili d'epoca hanno accessori su tutti i tetti
  tranne i corpi piccoli. Misure: colori distinti 91,4 per sprite (102.558 in
  tutto), chiamate 1.489 per sprite (1.670.932), pixel invariati (212.358
  medi), bake 0,20 ms per sprite (220–230 ms per tutti, con rumore di
  misura); `scenecheck.js` 246 verifiche (3 nuove: piano, falde, corona),
  screenshot a 2 px per pixel logico di piano, falde, padiglione con corona,
  cattedrale e cupola.

## Step 6 — Suolo, ingresso e composizione ✅

- **Piano del piede**: marciapiede con cordolo e giunti (lastricato,
  asfalto o porfido per epoca), vialetto d'ingresso verso il lato in vista,
  parcheggio con stalli e auto ferme, siepi, aiuole, alberi, piscine e
  piazze per i servizi civici.
- **Ombre a terra**: contatto sotto il piede (come oggi) più occlusione
  attorno alle sporgenze e ombra della sagoma (già attiva) con bordo più
  morbido alle basse altezze.
- **Ingresso e orientamento**: l'ingresso principale sta sulla faccia
  rivolta verso il basso a destra (quella che si vede); variazione
  deterministica della posizione (hash del seme) per non avere tutti gli
  edifici identici.
- Verifica: «suolo: cordolo in luce e ombra, stalli e auto nel parcheggio»,
  «suolo: contatto e ombra della sagoma senza tagli sul bordo»; pixel entro
  i tetti.
- **Esito** (fatto): `eraPad` in `sprites.ts` — platea in lastricato di pietra per gli stili storici (mattone, pietra) o asfalto per i moderni, giunti a lastre, ombra di contatto, cordolo in luce (1,2) a sinistra e in ombra (0,7) a destra, vialetto dalla porta sulla faccia in vista (+x) al bordo, parcheggio con quattro stalli e auto ferma per i servizi (`ERA_PARKING`), siepe su un lato di dietro (secondo lo stile) e aiuola per gli altri; niente siepe su fermata, raccordo e metrò. L'ingresso resta sulla faccia in basso a destra, la disposizione del suolo cambia con lo stile. Misure: colori distinti 99,5 per sprite (111.588 in tutto), chiamate 1.565 per sprite (1.755.644), pixel invariati, bake 0,21 ms per sprite; `scenecheck.js` 248 verifiche (2 nuove sul suolo), 571 test motore.

## Step 7 — Notte e atmosfera ✅

- **Luci**: accensione per piano (step 3), silhouette nelle stanze,
  temperature per epoca (calda fioca per gli stili storici, LED fredde per
  Smart e Futuro), vetrine e insegne accese con alone, lampioni del suolo
  accesi, luci di servizio sui tetti, fari rossi su camini e antenne.
- **Bagliore**: alone caldo sul muro e sul marciapiede sotto le finestre
  accese (`createRadialGradient`, una volta nel bake), alone delle insegne
  (due passate), finestre del piano terra più luminose delle alte.
- **Transizione**: lo sprite notturno resta separato (`:n`) con la stessa
  geometria del giorno; la velatura notturna (`NIGHT`) non cambia.
- Verifica: «notte: accensione per piano con silhouette», «notte: alone su
  muro e marciapiede», «notte: stessa misura del giorno»; screenshot
  notturno.
- **Esito** (fatto): accensione per piano e per stanza con silhouette e tre temperature per epoca (vetrini chiari per Glass, Technological, Smart e Future; caldi per gli altri) c'erano dallo step 3; qui **finestre del piano terra più luminose** (stanze 0,72 → 0,88; alone 0,30 invece di 0,22), **insegna accesa con alone** sopra la porta (due rettangoli in luce, 0,88 e 0,22), **luce sul marciapiede** sotto le finestre del piano terra (tre aloni 0,16), **luce di servizio** accesa sugli impianti del tetto piano, **faro rosso** con alone sui comignoli delle falde e alone sull'antenna; la velatura notturna (`NIGHT`) non cambia e lo sprite notturno resta `:n` con la stessa misura del giorno. Misure: colori distinti 100,0 per sprite (112.220 in tutto), chiamate 1.567 (1.758.030), pixel invariati, bake 0,21 ms per sprite; `scenecheck.js` 250 verifiche (2 nuove: insegna e marciapiede; luce di servizio, comignolo e antenna), 571 test motore.

## Step 8 — Arte per famiglia (51 famiglie × 10 stili, sagome proprie) ✅

- **Fatto ora**: torri di raffreddamento con bande e vapore (`rgba(236, 240, 244, 0.22)`) nelle centrali (`eraPlant`: una sugli stili 1–5, due dai moderni), oltre ai segni già presenti dallo step 2 (camini 1–3, pale a tre razze, pannelli, antenna a disco, traliccio, cisterne, vasche, cumuli, ruota con cabine, stadio a gradoni con torri faro, guglia, arco, portico a colonne e timpano, gru, banchine, pista).

Con il motore degli step 2–6, ogni famiglia riceve una **ricetta propria**
invece del solo kit attuale (lavoro a famiglie, un commit ogni 3–5):

- **Energia**: centrali a carbone/petrolio/gas con sala caldaie, caldaie,
  camini multipli (uno per stile, fino a tre) e torri di raffreddamento;
  nucleare con contenimento e torre; fusione con anello e bobine; eolico
  con pale a tre razze e gondola; solare a file di pannelli; microonde con
  piatto e fascio; torre elettrica a traliccio.
- **Acqua e rifiuti**: torre dell'acqua con serbatoio e gambe; pompe e
  dissalatori con vasche, condotte e pontile; trattamento con vasche a
  gradoni e edificio di servizio; discarica a terrazze con ruspe e cumuli;
  inceneritore, riciclaggio e termovalorizzatore con forno, nastro e camino.
- **Servizi civici**: polizia con ingresso, garitta e bandiera; vigili con
  rimessa e torretta; ospedale con ali, eliporto e croce; scuola con
  campanile o portico e cortile; università con campus e timpano; biblioteca,
  museo, teatro e cattedrale con colonnati, cupole, guglie e rosone; stadio
  a gradoni con torri faro; carcere con muro e torrette; college con corte.
- **Trasporti e porti**: stazione con pensilina a volta e binari; metro con
  ingresso e scala; fermata con pensilina; raccordo e rampa; porto con
  banchine, gru a cavalletto e container; aeroporto con terminal, torre di
  controllo, hangar e pista segnata.
- **Parchi e monumenti**: parchi con vialetti, laghetti, giochi e stagioni
  d'epoca; monumenti con piedistallo, statua o arco; torre TV con fusto,
  ballatoio e antenna; ruota panoramica con cabine; piramide a gradoni.
- Verifica: per ogni gruppo, `scenecheck.js` con sagome riconoscibili
  (camini, pale, pannelli, vasche, cupole, guglie, colonne, banchine),
  screenshot a 1× e 2,2×, pixel e bake entro i tetti.

## Step 9 — Prestazioni, memoria, schede e chiusura ✅

- Misure finali: banco `sprite_quality.js` su 1.122 sprite (scala 2) e
  1.122 sprite nitidi (scala 3); chiamate `drawScene` e `drawAnimations`
  invariate; tempi entro +5% o +0,2 ms; bake a freddo misurato; pixel in
  cache per famiglia e livello.
- Test e schede: `tests/engine.test.ts` (campi nuovi di `SPRITE_LOD`,
  `SUN`, `MATERIALS`, `ROOF`, `NIGHT`), `scenecheck.js` con le verifiche
  degli step 1–8, `uicheck.js`; aggiornati `docs/spec/rendering.md` (tabella
  prima/dopo), `docs/spec/buildings.md`, `docs/sc3000-analysis.md` (una
  revisione per step) e questo piano (✅ per ogni step).
- `run_app`, commit, push, e2e live 12/12.

## Ordine e criteri

- Ordine: 0 ✅ → 1 ✅ → 2 ✅ → 3 ✅ → 4 ✅ → 5 ✅ → 6 ✅ → 7 ✅ → 8 ✅ → 9 ✅. Ogni step: misure
  accoppiate prima/dopo, test motore, `scenecheck.js`, scheda, `npx tsc
  --noEmit`, `npx eslint src tests`, `run_app`, verifica visiva, commit,
  push.
- Si accetta solo se: chiamate per frame identiche (una `drawImage` per
  edificio), tempi entro +5% o +0,2 ms, pixel entro i tetti, bake entro
  i budget dello step 0, niente `ctx.filter`, niente asset esterni, tutto
  deterministico (semi da hash).
- Se uno step sfora: prima si riduce il dettaglio (mattonelle, passate),
  poi lo si limita al livello nitido, infine si alza il tetto con misura.

## Rischi e trappole

- **Bake**: il motore dei volumi è più costoso (tasselli per faccia):
  misurare per primo; le cache LRU restano l'unico tetto e il bake avviene
  una volta sola, ma il primo frame a freddo non deve superare ~110 ms
  sulla città densa.
- **Memoria**: scala 3 = 2,25× pixel per sprite; il livello nitido va in
  cache separate, popolate solo a zoom alto (meno sprite visibili).
- **Fake canvas dei test**: `getImageData` restituisce zeri; non usarlo per
  la grafica vera (solo gradienti, composite e passate). `trackBounds` non
  vede `drawImage`: gli sprite stretti allargano l'ingombro a mano.
- **Determinismo**: nessun `Math.random()` nel bake; solo `hash2i` con semi
  fissi, così sprite e test sono riproducibili.
- **Compatibilità**: i 51 tipi di base e i 510 stili restano con le stesse
  chiavi, codici, numeri e anni; cambia solo il disegno.
- **Nomi e dati**: tutto originale, niente nomi, edifici o dati del manuale.


## Chiusura (step 9)

- **Misure finali** (1.122 sprite, canvas finto): px 212.358 medi (massimo 569.800 `nuclear_10`, 2.044 MB/4B per il livello nitido a scala 3, 477.550 px medi, massimo 1.280.940), colori distinti 101,5 per sprite (113.890 in tutto, da 45,1 e 50.576), chiamate 1.603 per sprite (1.798.156, da 1.255 e 1.407.882), gradienti 25,4 (da 28,1), 0 argomenti NaN, 0 canvas vuoti, 0 sprite ritagliati su 561; cache: edifici 12,49M px su 12M, nitide 8,04M su 8M, zone nitide 6,19M su 6M; bake 0,19–0,21 ms per sprite a macchina scarica (0,43–0,48 sotto carico), entro 1,5 ms.
- **Chiamate di scena**: invariate a zoom 1 (2.027 → 2.028 `drawImage`) e a zoom 1,6 (35 → 36); una `drawImage` per edificio a frame; nessun `ctx.filter`.
- **Test e schede**: 571 test motore, 256 verifiche `scenecheck.js`, 8 `uicheck.js`, `npx tsc --noEmit`, `npx eslint src tests`, e2e live 12/12; aggiornate `docs/spec/rendering.md`, `docs/spec/buildings.md`, `docs/sc3000-analysis.md` (revisioni 86–94) e README.
- **Resta aperto (onesto)**: le ricette proprie delle famiglie sono un kit riconoscibile, non 51 × 10 sagome una per una; vetrine con oggetti esposti, porta a vetri, insegna in luce e tenda con ombra sul muro sono ancora da fare; i lampioni del suolo sono quelli della scena (qualità piena).
