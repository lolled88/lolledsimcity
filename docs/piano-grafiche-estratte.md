# Piano di utilizzo delle grafiche estratte da SimCity 3000

> **Premessa fondamentale.** Questo piano **non** prevede mai di copiare, modificare, ridistribuire o
> committare asset del gioco originale. SimCity 3000 / Unlimited è proprietà di EA/Maxis e i suoi
> sprite sono protetti da copyright. Il progetto Metropolis 3000 dichiara esplicitamente di essere
> originale ("nessun asset, nome o dato del gioco originale: tutto è originale") e il piano di
> sviluppo richiede "grafica procedurale" e "niente asset esterni" (vedi `README.md` e
> `docs/piano-sviluppo-sc3000-unlimited.md`, §0 e §6). Gli asset estratti con
> `tools/extract_sc3k.py` sono **materiale di studio locale**, fuori dal repository, e vanno usati
> solo come riferimento per migliorare il nostro rendering procedurale. Eventuale modalità "bring
> your own assets" è opzionale, locale, mai distribuita e a responsabilità dell'utente.

## 1. Obiettivo

Usare gli sprite/immagini estratti (≈ 66.000 grafiche in `out_full3/manifest.json`) come
**riferimento visivo e tecnico** per:
- migliorare la qualità, la coerenza e l'animazione della grafica procedurale esistente
  (`src/components/sprites.ts`, `src/components/iso.ts`, `src/components/anim.ts`);
- documentare le proporzioni isometriche, le palette, le ombre, i frame di animazione e le
  variazioni stagionali del gioco originale, traducendole in primitive e parametri nostri;
- (opzionale, avanzato) offrire un loader locale che, se l'utente possiede il gioco e ha estratto
  gli asset, li usa come override con fallback procedurale.

Non è obiettivo di questo piano spedire asset originali nel repository, nel bundle o nel deploy.

## 2. Materiale di partenza

- Estrattore: `tools/extract_sc3k.py` (committato, 0 errori su demo e gioco completo).
- Output di riferimento: `/private/tmp/out_full3/` (66.337 grafiche) con `manifest.json`.
- Rendering attuale: `src/components/sprites.ts` (sprite procedurali), `iso.ts` (canvas 2D isometrico),
  `anim.ts` (animazioni traffico/pedoni/effetti), `roadPaint.ts`.

## 3. Fasi di lavoro

### Fase 0 — Censimento e indicizzazione (solo analisi, nessun codice di gioco)

**R** — `out_full3/manifest.json` (66.337 voci).
**A** — produrre una scheda `docs/spec/assets-reference.md` con:
- tabella degli archivi sprite (`00000002_Residential` … `0000000B_Utilities`, `EffectSprites`,
  `FireSprites`, `00000014_CityObjects`, `00000015_Boats`, `00000009_Landscape`,
  `0000000A_Landmarks`, `00000007_People`, `00000006_Vehicles`, `00000005_Roads`,
  `00000010_Smoke`, `00000008_Other`) con conteggio, dimensioni min/max, palette dominante;
- per ogni edificio di zona (R/C/I livelli 1–4) e servizio civico: quante varianti, rotazioni,
  frame di animazione, dimensione in tile;
- dimensioni isometriche ricorrenti (8/16/32/64/128 px) e rapporto altezza/larghezza;
- colori ricorrenti (asfalto, tetti, facciate, acqua, erba) estratti come palette approssimate
  (valori medi, non copia pixel-per-pixel);
- effetti (`EffectSprites`, `FireSprites`, `Smoke`) con numero di frame e durata stimata.
**G** — nessun codice toccato; solo documentazione.
**T** — script di analisi Python su `manifest.json` + campionamento immagini (media colori, dimensioni).
**D** — scheda committata, nessuna regressione.

**Stato** — ✅ Fatto: `tools/analyze_sc3k_manifest.py` (analisi di `manifest.json` e campionamento PNG con Pillow, 8 livelli per canale) e scheda `docs/spec/assets-reference.md` con: struttura del manifest (66.337 voci, 0 errori, 0 file mancanti), tabella degli archivi sprite (conteggi, set, struttura, dimensioni, palette dominanti), struttura dei set (16 = 4 zoom × 4 rotazioni per edifici e oggetti, 20 = 5 zoom × 4 rotazioni per tasselli, veicoli 3 zoom × 4 rotazioni × 12 frame, pedoni 2 zoom × 8 direzioni × frame, effetti in ladder di zoom), lotti stimati per R/C/I e servizi (1×1…5×5) con classi di altezza, dimensioni isometriche ricorrenti (8/16/32/64/128 px, rapporto h/w), palette approssimate (asfalto, erba, acqua, sporco, ghiaia, camminamenti, siepi, tetti, facciate, paesaggio), effetti e animazioni (Smoke 23 frame × 5 zoom, EffectSprites 72 ladder in 9 famiglie, veicoli/pedoni/barche), limiti dell'analisi e comandi per rigenerare. Nessun asset nel repository; `FireSprites` non esiste in questa estrazione (segnalato nella scheda).

### Fase 1 — Specifica visiva (regole, non asset)

**R** — osservazione degli sprite estratti + manuale SC3000 (pp. 37–56, 63–67).
**A** — scheda `docs/spec/rendering.md` con regole originali nostre:
- griglia isometrica 2:1, tile base, altezza per livello, ombra portata (offset, opacità, sfocatura);
- palette procedurale per zona/livello (colori derivati, non copiati), variazioni stagionali;
- animazioni: frame rate, bobbing, rotazione ruote, fumo, bandiere, acqua;
- LOD per zoom (soglie già presenti in `anim.ts`/`iso.ts`);
- convenzioni di disegno (bordi, highlight, finestre, tetti, insegne).
**G** — confronto con `sprites.ts`/`iso.ts` attuali.
**S** — aggiornamento di `sprites.ts` e `iso.ts` per aderire alla specifica (solo primitive procedurali).
**T** — `scenecheck.js` (rendering) + verifica visiva.
**D** — test verdi, commit.

**Stato** — ✅ Fatto: `src/game/renderSpec.ts` (ISO con griglia 2:1, tile 64×32, metà tile 32×16, livelli di riferimento 8/16/32/64 px, zoom 0,5–2,2, quota 7×10; LIGHT con luce da sinistra ×1,10, destra ×0,78, tetto ×1,24, cornici e finestre; SHADOW con colore, offset e scala; LOD con soglie cantieri/barche/semafori/pedoni; PALETTE con 19 ancore; MIX con stagione 0,34, bosco 0,72, terra 0,62; REFERENCE_AVERAGES per confronto; helper puri) e uso in `sprites.ts` (drawBox, shadowDiamond, windowGrid, glassWall, roofTiles), `iso.ts` (TW/TH, zoom, quota, terrainPalette, acqua, asfalto, marciapiedi, roccia, sabbia) e `anim.ts` (semafori, barche, cantieri, doppio pedone); scheda `docs/spec/rendering.md` con regole, confronto con la scheda di riferimento, casi limite e test; 7 test motore «rendering: …» e 6 verifiche scenecheck «specifica: …»; rendering invariato (scenecheck verde).

### Fase 2 — Miglioramento procedurale degli edifici e del paesaggio

**R** — Fase 0/1.
**S** (incrementale, un tipo per commit):
- edifici residenziali/commerciali/industriali per livello: facciate più ricche, finestre, balconi,
  insegne, tetti a falde/terrazze, antenne, secondo la specifica (non sprite copiati);
- strade: asfalto, segnaletica, marciapiedi, incroci, rampe, ponti (già parzialmente fatti),
  miglioramento proporzioni e ombre;
- paesaggio: alberi (specie per clima), erba, acqua, spiagge, rocce, neve;
- effetti: fumo, fuoco, polvere, spruzzi, bandiere, luci notturne;
- veicoli e pedoni: forme, animazioni, semafori.
**T** — `scenecheck.js` con controlli nuovi per ogni elemento; `tsc`/`eslint`; verifica visiva.
**D** — un commit per gruppo, deploy Vercel.

**Stato** — ✅ Fatto (incrementi 1–7): **case** (livello 1–2): gronda in ombra e luce sul colmo, zoccolo, persiane con stecche, antenna TV su ville a due piani e case di pregio, abbaino con vetro acceso (stili 0, 2, 6); **commercio** (negozi, uffici, torri): ingressi con porta scura e pensilina vetrata, zoccolo, insegne con bordo luminoso e ombra, antenna sugli uffici e sulle torri di pregio; **industria** (capannoni, fabbriche, impianti): strisce di sicurezza gialle e scure su banchine e portoni, zoccolo, insegne con bordo luminoso sui capannoni e sulle fabbriche di pregio, luce rossa di segnalazione in cima a ciminiere, sfere, silos, torri e altoforno; **strade**: giunti dei lastroni del marciapiede e bordo del cordolo (in ombra a destra, illuminato a sinistra) negli angoli esposti, ombra dell'impalcato sull'acqua sotto i ponti; **paesaggio**: specie di alberi per ambiente (quercia sul prato, pino e sequoia nel bosco, abete innevato sulla neve, palma sulla sabbia), arbusti, sassi, dune e abeti sulla neve, canne lungo le rive, sabbia bagnata sulla spiaggia; **effetti**: fumo dei camini con ombra e luce, fiamme e brace degli incendi, polvere, scintille, vapore e luce di ingombro dei cantieri, scia e ombra delle barche, bandiere degli arredi; **veicoli e pedoni**: vernici, vetri, ruote, fari e alone dei veicoli, furgoni con portapacchi, camion con cassone e costole, pedoni con cappotti, pelle, capelli, ombra, cappelli e borse, semafori con palo e scatola scuri e luci verde, gialla e rossa. `DETAILS`, `LANDSCAPE`, `EFFECTS` e `ACTORS` in `renderSpec.ts`, helper `roofEdge`/`antenna`/`dormer`/`entrance`/`hazardStripes` in `sprites.ts`, scheda `rendering.md` aggiornata, 7 test motore e 29 verifiche scenecheck nuove, anteprime visive. Prossimo passo: Fase 3 (animazioni e feedback visivo).

### Fase 3 — Animazioni e feedback visivo

**S** — migliorare `anim.ts`:
- cicli di animazione coerenti con i frame osservati (senza copiare frame), interpolazione;
- particelle per costruzione/demolizione, crescita lotti, disastri;
- feedback di piazzamento (anteprima, costo vivo, errore).
**T** — scenecheck + verifica visiva.
**D** — commit.

**Stato** — ✅ Fatto (incrementi 1–3): **movimento**: `MOTION` in `renderSpec.ts` con le frazioni di dissolvenza ai capi delle rotte (auto 0,14, pedoni 0,16, barche 0,14, treni 0,18, taglio 0,04) e helper `ease`/`endFade` in `anim.ts` per comparsa e uscita morbide di auto, pedoni, barche e treni; **particelle**: `PARTICLES` in `renderSpec.ts` e disegno sulla mappa di tornado (imbuto e detriti), meltdown (alone, nucleo, vapore, scintille), rivolta (folla, cartelli, torce) e incendio (fumo e braci) quando `city.activeDisaster` è attivo, più polvere leggera di fine cantiere per edifici e lotti per 2 giorni; **feedback di piazzamento**: `FEEDBACK` in `renderSpec.ts` e in `iso.ts` bordo dell'anteprima valida che respira, croce d'errore pulsante su anteprima e impronta bloccate, tratteggio che scorre attorno al lotto n×n, etichette con costo vivo e motivo del divieto. Scheda `rendering.md` aggiornata, 3 test motore e 14 verifiche scenecheck nuove, anteprime visive. Prossimo passo: Fase 5 (verifica finale e documentazione).

### Fase 4 (opzionale, avanzato) — Loader locale "bring your own assets"

> Solo se si vuole permettere a chi possiede il gioco di vedere gli sprite originali come override.
> Mai distribuito, mai committato, mai attivo di default.

**S**:
- modulo `src/game/assetOverride.ts` (o in `components/`) che, se presente una cartella locale
  configurata dall'utente (via preferenze o variabile d'ambiente dev), carica PNG per chiave
  logica (es. `residential.low.1`) e li usa al posto del procedurale; altrimenti fallback;
- chiavi documentate, nessun asset nel repo;
- disabilitato in produzione (Vercel) per default; solo dev/locale;
- nessun riferimento a path del gioco originale nel codice spedito (solo chiavi astratte).
**T** — test unitari del loader con fixture procedurali (non asset originali); test di fallback.
**Rischi** — legali: l'utente è responsabile di possedere il gioco e di non ridistribuire.
**D** — documentazione in `README.md` (sezione dev) + commit.

**Stato** — ✅ Fatto (opzionale): `src/game/assetOverride.ts` con chiavi logiche (`zone.*`, `lot.*`, `building.*`, `farm.*`), controllo di nomi e manifest, ambiente ammesso (sviluppo o `localhost`, mai il sito pubblicato) e registro con tetto di 512 immagini; `src/components/assetOverrideLoader.ts` carica i PNG da una cartella locale (file nominati con la chiave o `manifest.json`, limiti 1024 px e 512 KB, tutto nel browser); `sprites.ts` usa gli override per zone, lotti, edifici e fattorie e torna al procedurale se mancano; preferenza `assetOverrides` (spenta) e sezione **Local asset overrides (dev)** nel pannello Preferences; documentazione in `README.md`; test motore e scenecheck nuovi; verifica visiva con una fixture procedurale (nessun asset del gioco).

### Fase 5 — Verifica finale e documentazione

- `npx tsc --noEmit`, `npx eslint src tests`, `./tests/run.sh`, `scenecheck.js`, e2e live;
- aggiornamento di `docs/sc3000-analysis.md` (stato grafica) e `README.md`;
- commit e deploy.

**Stato** — ✅ Fatto: verifica finale eseguita (tsc, eslint, 439 test motore di cui 17 di rendering, 142 verifiche `scenecheck.js` tutte verdi, e2e live 12/12), `docs/sc3000-analysis.md` (Revisione 19) e `README.md` aggiornati, commit e deploy Vercel pubblicati. Anche la Fase 4 (loader locale "bring your own assets") è stata fatta: vedi la sua scheda qui sopra.

## 4. Cosa NON fare

- Non aggiungere file PNG/BMP/JPG del gioco originale a `public/`, `src/`, `docs/` o al repository.
- Non committare `manifest.json` o output di estrazione.
- Non distribuire asset originali in alcuna forma (bundle, release, screenshot pubblici che li
  mostrino come prodotto).
- Non copiare nomi proprietari (edifici, advisor, scenari) dal gioco originale; usare i nostri.

## 5. Dipendenze e ordine

Fase 0 → Fase 1 → Fase 2 (incrementale) → Fase 3 → Fase 5.
Fase 4 è indipendente e opzionale; va fatta solo dopo Fase 1 e con revisione legale.

## 6. Effort stimato

- Fase 0: S (1–2 giorni)
- Fase 1: M (2–4 giorni)
- Fase 2: L–XL (2–4 settimane, incrementale)
- Fase 3: M (3–5 giorni)
- Fase 4: M (3–5 giorni, opzionale)
- Fase 5: S (1 giorno)

## 7. Prossimo passo consigliato

Fasi 0, 1, 2, 3, 4 e 5 sono fatte (`docs/spec/assets-reference.md`,
`docs/spec/rendering.md`, `src/game/renderSpec.ts`, il loader locale in
`src/game/assetOverride.ts`). Non restano passi del piano: eventuali ritocchi
grafici possono seguire le regole di `docs/spec/rendering.md`, con
`scenecheck.js` e verifica visiva.

**Ritocco grafica edifici** (dopo la Fase 2, su richiesta): blocco `FACADE` in
`renderSpec.ts` e, in `sprites.ts`, lotti lastricati con cordolo, corsi di mattoni
sfalsati, cornice sporgente, parapetto e lucernari/condotti sui tetti piani, vetri
con riflesso e montanti, edifici di zona al 112% con palette più calde e sature,
ombre a terra a due strati e **160 varianti per zona e livello** (8 stili × 2 fasce
di pregio × 10 temi di colore, `ZONE_VARIANTS` 160); scheda `rendering.md`
aggiornata, test motore e scenecheck nuovi, anteprime visive.

**Prestazioni e memoria (punto 1 di `docs/piano-performance.md`)**: cache degli
sprite con tetto di pixel (LRU, canvas liberato subito), sprite di zone e lotti
ritagliati sull'ingombro del disegno (−53% e −74% di pixel) e ombre non più
tagliate dal canvas; scheda `rendering.md`, test motore e scenecheck nuovi;
piani 2–5 (overlay e `drawScene`, budget delle animazioni, più dettagli grafici,
misure) nel piano di performance.

**Scena e overlay (punto 2 di `docs/piano-performance.md`)**: stili di
riempimento dell'overlay preparati per colore e fascia di alpha (stesse 8
fasce, «zones» a 0,55), niente allocazioni per tile (`worldAt` e rotazione in
linea, closure fuori dai rami, grado delle strade senza `filter`), forme dei
lotti (`lotCandidates`) in cache; costo dell'overlay «pol» circa dimezzato
(~1,8 → ~0,7–1,0 ms), scheda `rendering.md`, test motore e scenecheck nuovi;
punto 3 (budget delle animazioni) nel piano di performance.

**Budget delle animazioni (punto 3 di `docs/piano-performance.md`)**: budget
adattivo in `anim.ts` (media mobile del costo per frame; dopo 6 frame lenti si
spengono prima gli effetti non essenziali e poi anche onde, semafori, fontane,
luci e aerei, con auto e pedoni sempre presenti), tabella dei tile visibili per
rotazione al posto di `unrotateTile` nei passaggi e gradiente delle nuvole
riusato; chiamate di disegno per frame da 1542 a 673 (livello 1) e 501 (livello
2) nel banco di prova, `drawAnimations` da 1,40 a 1,20 ms (0,80 ms con effetti
spenti); scheda `rendering.md` e quattro verifiche scenecheck nuove; punto 4
(più dettagli grafici con la memoria liberata) nel piano di performance.

**Dettagli fini (punto 4 di `docs/piano-performance.md`)**: pluviali in ghisa
sulle case (tutti gli stili) e sulle palazzine, fioriere con legno, foglie e
fiori sotto le finestre del piano terra (case, palazzine di pregio, villette
dei lotti), cortili dei lotti grandi con capanno degli attrezzi, stendino o
orto a sorteggio; ingombri degli sprite uguali a prima (i dettagli stanno
dentro la sagoma), 5 verifiche scenecheck «dettagli: …» e caso nel motore
nuovi, verifica visiva con l'anteprima ingrandita; scheda `rendering.md`
aggiornata.

**Quadro finale (punto 5 di `docs/piano-performance.md`)**: banco di prova
completo (drawScene 2,67 ms a zoom 1, overlay «pol» +1,00 ms, zoom 2,2 1,25 ms,
`drawAnimations` 1,25 ms, `drawPreview` sotto il millisecondo, cache sprite
4,8M pixel su 51,5M di tetto) e batteria di verifica finale (450 test motore,
172 verifiche `scenecheck.js`, e2e live 12/12): il piano di performance e
grafica è completato.
