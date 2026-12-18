# Piano di performance e grafica — Metropoli 3000

Richiesta: aumentare la grafica e migliorare le performance del renderer.
Il piano parte dalle misure fatte nel browser (1280×800) su una città di prova
da 510 zone (`perf2`), a zoom 1 salvo dove indicato, e procede per punti: ogni
punto si chiude con test, verifica visiva, commit e deploy. Il punto 1 è fatto;
i punti 2–5 restano da fare.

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

## 2. Scena: overlay e `drawScene` — da fare

- **Overlay «pol» (16–24 ms)**: è la voce più pesante. La griglia dell'overlay
  (polizia, vigili, copertura dei servizi) viene ricalcolata tile per tile ad
  ogni frame: mettere in cache per tile e per campione di zoom la griglia
  calcolata (come già si fa per gli sprite), riusare gli array e salire di
  livello solo quando cambiano stile, zoom o città. Se serve, scrivere
  l'overlay in un canvas fuori schermo per porzione e ridisegnarlo solo quando
  la mappa cambia. Obiettivo: sotto 5 ms.
- **`drawScene` (~10 ms)**: ridurre le allocazioni per tile (riusare oggetti e
  coordinate), fare un solo passaggio in ordine di profondità e scartare prima
  le tile fuori dalla vista (culling con margine di una tile). Tenere il fondo
  (terreno e acqua) in un canvas fuori schermo e ridisegnarlo solo quando
  cambia. Obiettivo: sotto 5 ms a zoom 1.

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
  `scenecheck.js`, `run_app` e e2e live; riferimento del punto 1: test motore
  448, verifiche `scenecheck.js` 160, e2e live 12/12.

## Ordine

1. Memoria e cache degli sprite ✅
2. Scena: overlay e `drawScene`
3. Animazioni: budget adattivo
4. Grafica: più qualità con la memoria liberata
5. Misure e regressione
