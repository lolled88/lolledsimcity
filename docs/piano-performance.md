# Piano di performance e grafica — Metropoli 3000

Richiesta: aumentare la grafica e migliorare le performance del renderer.
Il piano parte dalle misure fatte nel browser (1280×800) su una città di prova
da 510 zone (`perf2`), a zoom 1 salvo dove indicato, e procede per punti: ogni
punto si chiude con test, verifica visiva, commit e deploy. Il piano è
completato: punti 1–5 fatti.

## Misure di partenza (prima del punto 1)

| Voce | Misura |
| --- | --- |
| `drawScene` zoom 1 | ~10 ms |
| overlay «pol» | 16–24 ms |
| `drawScene` zoom 2,2 | ~4 ms |
| `drawAnimations` | 5–8 ms per frame (ciclo a 30 fps) |
| `drawPreview` | 0–1 ms |
| sprite di zona | 80k pixel in media (~0,30 MB); 640 in cache ≈ 196 MB |
| sprite di lotto | 253k pixel in media (~0,97 MB) |
| potenziale massimo | ~2,6 GB (160 varianti di zona e lotti a piena griglia) |

In più, l'ombra a terra di alcuni edifici usciva dal canvas: fino a 57,8 px
logici di contenuto oltre il bordo su r4, c3, c4, c2 e i2.

## 1. Memoria e cache degli sprite — ✅ Fatto

- **Cache con tetto di pixel** (`SPRITE_CACHE_BUDGET` in `sprites.ts`): zona
  16M, lotti 20M, edifici 8M, fattorie 1,5M, progetti 6M (pixel, ~64 MB di
  canvas al massimo per famiglia; tetto rigido ~197 MB). Ogni cache è un
  elenco LRU: superato il tetto si scartano gli sprite usati meno di recente
  e si libera subito il canvas (`width = height = 0`) senza aspettare il
  garbage collector; `clearOverrideSprites` svuota tutte e cinque le cache;
  `spriteCacheInfo()` espone sprite e pixel in memoria per misure e test.
- **Sprite ritagliati sull'ingombro** (`makeTightSprite`/`trackBounds`): prima
  passata su un canvas 1×1 con un contesto che misura l'ingombro del disegno,
  seconda passata su un canvas della sola area disegnata (margine 3 px logici).
  Zone e lotti usano gli sprite stretti; gli altri restano come prima.
- **Ombre non tagliate**: gli offset dell'ombra a terra sono scesi (da
  `h * 0.3` a `h * 0.18`, e da 34/32/30/28/26/24/22/20/18/16/15/14 px a 12–13
  px): su 384 sprite di zona e un campione di lotti l'uscita dal canvas è 0.

**Risultato**: sprite di zona 37,1k pixel in media (~0,14 MB, −53%); lotti
65k pixel (−74%); in `perf2` la cache di zona tiene 230 sprite / 8,45M pixel
(~32 MB) sotto il tetto di 51,5M pixel. Esempi di misure dopo il taglio:
r1 156×106, r2 171×149, r4 236×262, c3 235×290, i1 191×130, i2 233×201,
lotto 2×2 261×178; l'edificio «coal 2» resta 364×380.

**Verifiche**: caso «prestazioni: tetto di memoria delle cache degli sprite
(pixel)» in `tests/engine.test.ts`; quattro verifiche «prestazioni: …» in
`scenecheck.js` (sprite ritagliati, cache LRU di zona, sprite recente valido
dopo il taglio, cache LRU dei lotti); `tsc`, `eslint`, test motore e
`scenecheck.js` verdi.

## 2. Scena: overlay e `drawScene` — ✅ Fatto

Misure rifatte con un banco di prova temporaneo (pagina `perf2-preview`, poi
tolta; città di 900 zone e 8 edifici, 1280×800, misure a coppie: base e
variante alternati, mediana della differenza):

| Voce | Prima | Dopo |
| --- | --- | --- |
| `drawScene` zoom 1 (senza overlay) | 4,2–5,7 ms | 4,3–5,7 ms (invariato, dentro il rumore) |
| costo in più dell'overlay «pol» | ~1,8 ms | ~0,7–1,0 ms |
| costo in più dell'overlay «zones» | ~1,6 ms | ~0,7 ms |
| overlay «net» | ~0,8 ms | ~0–0,3 ms |
| `drawScene` zoom 2,2 | 1,2–1,4 ms | 1,2–1,4 ms |
| `drawAnimations` | 1,4–2,7 ms | 1,4–2,7 ms |
| `overlayData()` (griglia 64×64) | 2–3 ms | 2–3 ms (rifatta solo se la città cambia) |

Cosa è cambiato in `src/components/iso.ts`:

- **Stili dell'overlay pronti** (`ovStyle`, `ovBucket`): le fasce di alpha
  restano le stesse di prima (0,08 + k × 0,088 per k 0..7, cioè 0,08…0,696
  arrotondati a 2 decimali, più 0,55 per «zones»), ma la stringa di
  riempimento si prepara una volta per colore e fascia invece di comporre
  `${col}${a.toFixed(2)})` a ogni tile. Verificato anche con `scenecheck.js`
  («overlay polizia: ogni tile usa una delle 8 fasce pronte», «overlay zone:
  tinta 0,55 solo dai colori delle zone», «overlay aura», «overlay RCI»).
- **Via le allocazioni per tile**: `worldAt` e il tile del passaggio terreno
  calcolano l'inversa della rotazione con l'aritmetica in linea (niente array
  `[wr, wc]` per chiamata, prima ~10 per tile); `isLandNeighbor` e `slopeCol`
  nascono solo nei rami che li usano; il grado delle strade e dei binari conta
  i 4 vicini senza `filter(Boolean)`; `lotCandidates` prepara le forme una
  volta per zona, livello (fino a 4) e sorteggio (7 classi) e le riusa dal
  disegno precedente (nuovo caso «prestazioni: le forme dei lotti si riusano
  dalla cache» in `tests/engine.test.ts`).
- **Tentativo scartato**: raccogliere le losanghe dell'overlay in un solo
  tracciato per fascia e riempirlo con un `fill` (8 riempimenti di un
  tracciato che copre tutto lo schermo): misurato più lento (+2,3–2,7 ms),
  quindi si è tornati al riempimento per tile con gli stili pronti.
- Non è stato necessario lo sfondo in un canvas fuori schermo: il costo base
  resta sulle percentuali misurate e il margine è nei punti 3–4.

## 3. Animazioni: budget adattivo — ✅ Fatto

Cosa è cambiato in `src/components/anim.ts`:

- **Budget adattivo** (`ANIM_BUDGET`: `slowMs` 6, `fastMs` 3,5, `hold` 6,
  `maxLevel` 2; `animBudgetInfo()`, `resetAnimBudget()`): ogni chiamata di
  `drawAnimations` misura il proprio tempo con una media mobile (0,8 vecchio +
  0,2 nuovo). Dopo 6 frame lenti di fila si sale di livello; dopo 6 frame
  veloci di fila si scende. **Livello 0**: tutto. **Livello 1**: si spengono
  gli effetti non essenziali (ombre delle nuvole, fumo delle zone e degli
  edifici, cantieri e polvere di fine cantiere, dirigibile, uccelli) anche se
  la preferenza è accesa; i disastri restano. **Livello 2**: si saltano anche
  onde e battigia, semafori, fontane, luci lampeggianti, riflessi sulle
  vetrate, luci delle torri, aerei e particelle dei disastri. Auto, pedoni,
  treni e barche restano sempre. Sopra i 3,5 ms e sotto i 6 ms il livello
  resta quello che è (niente oscillazioni).
- **Tabella dei tile visibili** (`worldIndexTable`): un `Int32Array` per
  rotazione con l'indice del tile del mondo per ogni (R, C). I passaggi di
  acqua, auto, semafori, pedoni, treni, binari, navi, fumo e luci non
  chiamano più `unrotateTile` (un array a ogni tile, ~10.000 per frame);
  `worldR` legge la tabella.
- **Gradiente delle nuvole riusato**: un solo gradiente unitario (creato alla
  prima chiamata) con `translate`/`scale`, invece di 5 gradienti radiali e 15
  fermate a ogni frame.

**Misure** (città di prova 900 zone con lago, 1280×800, mediana):

| Voce | Prima | Dopo |
| --- | --- | --- |
| `drawAnimations` zoom 1 | 1,40 ms | 1,20 ms |
| `drawAnimations` zoom 1 con effetti spenti (come il livello 1) | 1,00 ms | 0,80 ms |
| `drawAnimations` zoom 2,2 | 0,80 ms | 0,60–0,80 ms |

Chiamate di disegno per frame nel banco di prova di `scenecheck.js` (città
con acqua, incroci, semafori, case, parco e centrale): **1542** al livello 0,
**673** al livello 1 (−56%), **501** al livello 2 (−67%), con auto e pedoni
sempre disegnati. Il budget adattivo è il vero rimedio per le città piene:
quando i frame restano lenti, il costo delle animazioni scende circa di due
terzi in pochi frame e risale appena la scena torna veloce.

**Test**: in `scenecheck.js` quattro verifiche nuove «budget animazioni: …»
(livello 0 disegna tutto; con frame lenti sale al livello 2; al livello 2
restano auto e pedoni ma niente onde, semafori e uccelli; con frame veloci
torna al livello 0 con gli effetti di nuovo presenti), con un contesto finto
che ritarda ogni chiamata di 0,05 ms per simulare un frame lento.

## 4. Grafica: più dettagli con la memoria liberata — ✅ Fatto

Con le cache limitate e gli sprite ritagliati si è alzato il dettaglio senza
allargare gli sprite: i nuovi particolari stanno dentro l'ingombro già usato
e le misure dei pixel restano quelle del punto 1.

Cosa è cambiato in `src/game/renderSpec.ts` (`FACADE`) e `src/components/sprites.ts`:

- **Pluviali in ghisa** (`downspout`, colori `pipeShade`, `pipeLight`,
  `pipeBracket`): tubo in ombra con riga di luce, due fascette di sostegno e
  curva in basso sul cantonale visibile; su tutte le case (8 stili), su tutte
  le palazzine con scatola (stili 0, 1, 2, 3, 5, 6) e sulle villette dei lotti
  2×2 e 3×3.
- **Fioriere sotto le finestre del piano terra** (opzione `box` di
  `windowGrid`; colori `planterWood`, `planterShade`, `planterLeaf`,
  `planterBlooms`): cassetta di legno, fascia di foglie e due ciuffi di fiori
  (rosa o gialli a seconda del sorteggio); su tutte le case, sulle palazzine
  di pregio (non su quelle modeste), sulle villette dei lotti (2×2, 3×3 e
  generici) e sui lotti delle case.
  Le misure sono in frazioni dell'altezza del muro (v 0 in cima, 1 alla base):
  la prima stesura usava pixel al posto di frazioni e le fioriere uscivano
  come lunghe strisce sotto il lotto, corrette con la verifica visiva.
- **Cortili dei lotti grandi** (`lotGeneric`, case di livello 1–2 con celle
  da 1,25 tile in su): a seconda del sorteggio un **capanno degli attrezzi**
  (`yardShed`: scatola in legno, porta scura, tetto a due falde; colori
  `shedWall`, `shedShade`, `shedRoof`), uno **stendino** (`clothesline`: due
  pali, corda e quattro panni colorati; `clothesPole`, `clothesLine`,
  `clothes`) o un **orto** (`veggiePatch`: terra smossa e file di verdure;
  `veggieSoil`, `veggieRow`).

**Misure** (`spriteCacheInfo()` e ingombri): `r1` 156×106 (16,5k px), `r2`
171×149 (25,5k px), `r3` 192×168 (32,3k px; di pregio 192×174), `r4` 236×262
(61,8k px), `c3` 235×290 (68,2k px), `i1` 191×130 (24,8k px); lotti 2×2
261×178 (46,5k px) e 4×4 509×284 (144,6k px); 160 varianti di `r1` in cache =
2,84M pixel, sotto il tetto di 16M pixel della zona. Tutti gli ingombri sono
uguali a prima del punto 4 (i dettagli stanno dentro la sagoma).

**Verifiche**: 5 verifiche nuove «dettagli: …» in `scenecheck.js` (pluviale in
ghisa su tutte le case; fioriere con legno, foglie e fiori; palazzine di pregio
con fioriere e pluviale, le modeste senza fioriere; villette dei lotti con
fioriere, pluviale e staccionata; cortili grandi con capanno, stendino e orto)
e caso «rendering: dettagli fini (pluviali, fioriere, capanni, stendini e
orti)» in `tests/engine.test.ts`; verifica visiva con l'anteprima ingrandita
di case, palazzine e lotti (immagini in `screenshots/`).

## 5. Misure e regressione — ✅ Fatto

Banco di prova temporaneo (pagina `perf2-preview`, poi tolta; città di prova
con 430 zone, strade, lago e 6 edifici, 1280×800, misure a coppie e mediane),
stessa batteria di misure per tutti i punti:

| Voce | Valore finale |
| --- | --- |
| `drawScene` zoom 1 (senza overlay) | 2,67 ms |
| overlay «pol» in più | +1,00 ms (3,67 ms con l'overlay) |
| overlay «zones» in più | +0,33 ms |
| `drawScene` zoom 2,2 | 1,25 ms |
| `overlayData()` griglia 64×64 | 2,50 ms (rifatta solo se la città cambia) |
| `drawAnimations` zoom 1 | 1,25 ms (budget livello 0, costo medio 1,16 ms) |
| `drawPreview` (cursore e tracciato) | 0,00 ms (sotto il millisecondo) |
| cache sprite | zona 16 sprite/0,5M, lotti 107/3,8M, fattorie 8/0,4M = 4,8M pixel su un tetto di 51,5M (~197 MB) |

Ingombri degli sprite (dopo il punto 4): `r1` 156×106, `r2` 171×149, `r3`
192×168, `r4` 236×262, `c3` 235×290, `i1` 191×130, lotti 2×2 261×178 e 4×4
509×284 pixel logici.

Riepilogo dei punti:

1. **Memoria e cache degli sprite**: cache LRU con tetto di pixel e canvas
   liberato, sprite di zone e lotti ritagliati sull'ingombro (−53% e −74% di
   pixel), ombre dentro il canvas.
2. **Scena e overlay**: stili dell'overlay preparati per colore e fascia
   (costo in più circa dimezzato), niente allocazioni per tile, forme dei
   lotti in cache.
3. **Animazioni**: budget adattivo (livello 1 e 2), tabella dei tile visibili
   al posto di `unrotateTile`, gradiente delle nuvole riusato; chiamate di
   disegno per frame da 1542 a 673 (livello 1) e 501 (livello 2).
4. **Dettagli fini**: pluviali, fioriere, capanni, stendini e orti, con
   ingombri degli sprite invariati e sotto il tetto di memoria.
5. **Misure e regressione**: questo quadro, con la batteria completa: `npx tsc
   --noEmit`, `npx eslint src tests`, `./tests/run.sh` (450 test motore),
   `scenecheck.js` (172 verifiche), `run_app` e e2e live (12/12) verdi.

## Ordine

1. Memoria e cache degli sprite ✅
2. Scena: overlay e `drawScene` ✅
3. Animazioni: budget adattivo ✅
4. Grafica: più dettagli con la memoria liberata ✅
5. Misure e regressione ✅


## Rimando — Piano di grafica avanzata (docs/piano-grafica-avanzata.md) — ✅

Il piano di grafica avanzata (`docs/piano-grafica-avanzata.md`) prosegue
questo piano e i suoi punti 0–7 sono tutti chiusi: terreno e alberi in
sprite, strade e incroci in sprite, attori e sbuffi di fumo in sprite,
più dettagli nel bake di edifici, zone e lotti, acqua animata in sprite,
qualità adattiva con luce e atmosfera e verifica finale. I budget di
questo piano (`RENDER_BUDGET`: `sceneCalls` 30.000, `animCalls` 6.000,
pixel nuovi 25M) sono stati rispettati e il tetto delle chiamate di scena
è sceso da 65.000 a 30.000; le cache vecchie (zona 16M, lotti 20M, edifici
8M, fattorie 1,5M, progetti 6M) restano sotto i loro tetti. Quadro finale
misurato nella stessa sessione (città densa, 1280×800, zoom 1): 1.699
chiamate di scena (da 60.130), 2.726 di animazioni (da 18.223),
`drawScene` 1,40 ms, `drawAnimations` 1,40 ms, frame di pan 1,30 ms, cache
totali 21,45M pixel; dettagli e tabella completa in
`docs/spec/rendering.md` (sezione punto 7).
