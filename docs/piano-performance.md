# Piano di performance e grafica — Metropoli 3000

Richiesta: aumentare la grafica e migliorare le performance del renderer.
Il piano parte dalle misure fatte nel browser (1280×800) su una città di prova
da 510 zone (`perf2`), a zoom 1 salvo dove indicato, e procede per punti: ogni
punto si chiude con test, verifica visiva, commit e deploy. I punti 1 e 2 sono
fatti; i punti 3–5 restano da fare.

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

## 3. Animazioni: budget adattivo — da fare

- `drawAnimations` costa 5–8 ms per frame: mantenere un budget di tempo per
  frame (per esempio 12 ms) e, quando la scena è lenta, saltare le animazioni
  non essenziali (legato alla preferenza «animazioni non essenziali») o
  alternare i frame; riusare gradienti e tracciati; mettere un tetto alle
  particelle attive. Obiettivo: nessun calo di fluibilità a 30 fps in città
  piene.

## 4. Grafica: più qualità con la memoria liberata — da fare

- Con le cache limitate e gli sprite ritagliati c'è margine per alzare il
  dettaglio senza tornare a centinaia di MB: più archetipi e varianti sugli
  stili che ne hanno meno, dettagli a zoom alto (cornici, persiane, balconi,
  insegne), ombre più morbide e superfici dei lotti più varie. Ogni aggiunta
  va misurata con `spriteCacheInfo()` (sprite e pixel per famiglia) e con il
  tetto `SPRITE_CACHE_BUDGET`, e verificata con `scenecheck.js` e anteprima
  visiva.

## 5. Misure e regressione — da fare

- Ripristinare una pagina di prova temporanea (in `src/app/…`, da togliere
  prima del commit) o uno script che misuri `drawScene`, overlay «pol»,
  `drawAnimations`, `drawPreview` e i pixel in cache; riportare i numeri in
  questo documento dopo ogni punto.
- A ogni punto: `npx tsc --noEmit`, `npx eslint src tests`, `./tests/run.sh`,
  `scenecheck.js`, `run_app` e e2e live; riferimenti: punto 1 con 448 test
  motore e 160 verifiche `scenecheck.js`; punto 2 con 449 test motore e 163
  verifiche `scenecheck.js`; e2e live 12/12.

## Ordine

1. Memoria e cache degli sprite ✅
2. Scena: overlay e `drawScene` ✅
3. Animazioni: budget adattivo
4. Grafica: più qualità con la memoria liberata
5. Misure e regressione
