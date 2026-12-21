# Piano: catalogo degli edifici ×10 e grafica di livello superiore

Richiesta: migliorare in modo significativo la grafica degli edifici e
aggiungere altre 10× tipologie di edifici. Prosegue
`docs/piano-grafica-edifici.md` (piano chiuso: ombre della sagoma, biselli,
occlusioni, vetri in gradiente, tapparelle, sporco, muffa, muschio, ruggine,
tre luci notturne, alberi ai margini).

## Lettura della richiesta

1. **Altre 10× tipologie**: portare il catalogo da 51 tipi di edificio a
   51 famiglie × (1 + 10) = **561 tipi**. Ogni famiglia (polizia, scuola,
   centrale, parco, porto, …) riceve dieci **stili d'epoca** con nome, aspetto,
   costo, capacità, posti, raggio, inquinamento e anno di invenzione propri.
   I 51 tipi di oggi restano lo stile 0 (codici e salvataggi invariati).
2. **Grafica di livello superiore**: seconda spinta dopo quella appena chiusa
   — gli stili d'epoca sono dieci architetture diverse per famiglia
   (materiale, volumetria, copertura, dettagli, luci), più il **LOD nitido**
   a scala 3 dai 1,4× di zoom (rinviato dal piano precedente).

## Cosa c'è oggi

- **Catalogo**: 51 tipi in `BUILDING_CODE` (`src/game/city.ts` riga 123:
  codici 7..72 con buchi 40–45, 50–53, 58–59, 73–99 liberi, 39 codici), zone
  1–3, strade 4–6, aree speciali 60–62, edifici dell'architetto 100–109
  (`CUSTOM_CODE_BASE` 100, `MAX_CUSTOM` 10). `City.types` è `Uint8Array`
  (0..255): spazio per ~90 tipi, non per 561.
- **Dati**: etichette, categoria, misura, colori e testi in
  `src/game/buildingTypes.ts` (`mk` legge i numeri da `BALANCE.buildings` in
  `src/game/balance.ts`); un pittore per tipo in `src/components/sprites.ts`
  (`buildingSpec`, 51 casi); `src/game/codec.ts` scrive `types` con RLE a un
  byte per tile (`rle(types, …)`, lettura in `new Uint8Array(TILE)`).
- **UI**: palette per categoria da `BUILDING_KEYS` (`CityGame.tsx` righe
  147–163, 3404), `KEY_HINT` per i tasti, `toolInfo.ts` per la scheda.
- **Grafica**: sprite a scala 2, ombra della sagoma in proporzione
  all'altezza (`SHADOW.castX` 0,46, `castMax` 60), biselli e occlusioni
  (`LIGHT`), vetri in gradiente, tapparelle, sporco, muffa, muschio, ruggine
  (`BAKE`), tre luci notturne e alone (`NIGHT`), alberi ai margini
  (`DRESSED`); cache edifici 12M (60 sprite su 102 del catalogo).
- **Test**: 559 test motore (catalogo, codici 7..99 in `tests/engine.test.ts`
  riga 1422, bilancio, salvataggio), 224 verifiche `scenecheck.js` (bake e
  pixel), 8 `uicheck.js`.

## Punti del piano

### Punto 0 — Codici, salvataggi e registro (prerequisito)

- `City.types`: `Uint8Array` → `Uint16Array` (2 byte per tile, 128 KB per
  città; `levA..levC` restano a un byte).
- Spazio dei codici: zone 1–3, strade 4–6, aree speciali 60–62 e i 51 tipi
  esistenti 7..72 **invariati**; nuovi tipi **110..619** (510 codici: famiglia
  × 10 + stile); edifici dell'architetto spostati a `CUSTOM_CODE_BASE` 1000
  (1000..1009).
- `src/game/codec.ts`: blob versione 2 (`types` a 2 byte per tile con RLE
  dedicata); lettura dei blob v1 (1 byte) in `Uint16Array`; round-trip v1 → v2.
- `CUSTOM_CODE_BASE` 100 → 1000: rivedere ogni confronto `c >= CUSTOM_CODE_BASE`
  (`city.ts` righe 1645, 4350; `persist.ts`; test riga 1422: codici < 1000).
- Test: unicità e intervalli dei codici; blobs v1 leggibili; salvataggio e
  caricamento con tipi nuovi e con l'architetto.

### Punto 1 — Famiglie, epoche e tabella dei 510 tipi

- Nuovo modulo puro `src/game/buildingStyles.ts`: per ognuna delle 51
  famiglie dieci stili (1..10) con: chiave `<famiglia>_<stile>`, etichetta
  inglese, anno, moltiplicatori di costo/manutenzione/capacità/posti/raggio/
  inquinamento/energia/acqua, materiale, ricetta di massa, copertura, colori,
  nota. Le etichette, i colori e gli stili sono nostri (niente nomi o dati del
  manuale).
- Epoche proposte (un anno di partenza per famiglia, poi uno stile per epoca,
  dal 1850 al 2035): **Fondamenta** 1850 (mattone, tetto a capanna),
  **Industriale** 1900 (mattone e ferro, camini), **Déco** 1925 (pietra
  chiara, cornici, torre scala), **Razionalista** 1950 (cemento, tetto piano),
  **Brutalista** 1970 (cemento, volumi pieni), **Vetro** 1990 (facciata
  continua, podio), **Tecnologico** 2000 (metallo, vetro, antenne),
  **Ecologico** 2010 (tetto verde, pannelli solari, legno), **Smart** 2020
  (LED, sensori, vetro), **Futuro** 2035 (struttura leggera, giardini
  pensili).
- Moltiplicatori (proposta da tarare con le sonde): capacità/posti da ×0,5
  (Fondamenta) a ×4,5 (Futuro); costo da ×0,6 a ×3,5; manutenzione in
  proporzione; inquinamento da ×1,3 (stili vecchi) a ×0,25 (Ecologico/Futuro);
  raggio da ×0,8 a ×1,4; energia e acqua in proporzione alla capacità (gli
  stili Ecologico/Futuro consumano meno). Casi a parte: centrali (produzione
  ×0,6…×3), parchi e monumenti (raggio e aura), edifici su acqua (porto,
  marina, dissalatore).
- `buildingTypes.ts`: le 510 righe si generano dalla tabella (etichetta,
  categoria e misura della famiglia salvo eccezioni; colori e testo per
  stile); `BuildingKey` resta un'unione di stringhe con il template
  `${Famiglia}_${Stile}`; `buildingType(key)` legge dalla mappa generata.
- `balance.ts`: `BALANCE.buildings` generato dalla stessa tabella (costo,
  uscita, produzione, inquinamento, raggio, capacità, posti, anno) + i casi
  speciali; gli stili si sbloccano con l'anno (prima «Not invented yet
  (year)»).
- `city.ts`: `BUILDING_CODE` generato (codice 110 + famiglia × 10 + stile),
  `CODE_BUILDING` popolata; dove oggi ci sono rami per chiave (`key === '…'`)
  si passa alla categoria o alla famiglia.
- Test: 561 tipi, codici unici, ogni tipo con riga di bilancio, pittore,
  etichetta e anno; `build` con fondi, anno e misura; `queryDetails`.

### Punto 2 — Pittori parametrici: una famiglia, dieci stili

- `src/components/sprites.ts`: i 51 pittori diventano **famiglie** con firma
  `paint(g, ha, hb, style)`; `buildingSpec(key, n, style)`; ogni stile pesca
  materiale, volumetria, copertura e colori dalla tabella.
- Nuovo modulo `src/components/buildingMassing.ts` con i costruttori condivisi
  dei volumi: podio, ala, torre, arretramento, portico, colonnato, cupola,
  guglia, denti di sega, camino, serbatoio, antenna, insegna, pensilina,
  giardino pensile, pannelli solari. Ogni famiglia compone la sua ricetta con
  1–3 volumi e la copertura dello stile; i pittori esistenti restano lo stile
  0 e non cambiano misura.
- Esempi: centrale a carbone — Fondamenta a capanna con camino basso,
  Industriale con due camini, Razionalista a tetto piano, Futuro con camino
  a vapore e pannelli; scuola — Fondamenta in mattoni con campanile, Déco con
  portico, Razionalista con ali, Ecologico con tetto verde; ospedale — corpo
  unico, poi ali, torre con eliporto, vetrate.
- Test: `scenecheck.js` campiona tutte le 51 famiglie × 10 stili (volumi,
  materiale, copertura, insegna) e controlla che ogni tipo si dipinga; pixel
  per famiglia entro i tetti.

### Punto 3 — Grafica: secondo salto (LOD nitido e volumetria)

- **LOD nitido**: `SPRITE_SCALE` a due livelli — 2 fino a 1,4× (come oggi),
  3 dai 1,4×, solo in qualità piena (`RENDER_QUALITY.full`); la scala entra
  nella chiave della cache; cache dedicate per il livello nitido (edifici 8M,
  zona 8M, lotti 10M, progetti 4M, fattorie 1M), popolate solo a zoom alto
  (meno sprite visibili); per i 1.122 sprite (561 × giorno/notte) il LRU resta
  l'unico tetto; misure prima/dopo.
- **Volumetria**: ogni famiglia riceve una ricetta a più volumi (podio, ali,
  torre, arretramenti) invece del corpo unico; coperture per stile (capanna,
  padiglione, piano con parapetto, denti di sega, cupola, guglia, tetto verde,
  pannelli solari); materiali per epoca (mattone, pietra, ferro, cemento,
  vetro, metallo, legno).
- **Dettagli d'epoca**: lesene, cornici, ingressi, pensiline, scale
  antincendio, insegne, camini, serbatoi, antenne, giardini pensili, pannelli
  solari; sporco e ruggine più forti sugli stili vecchi, verde e superfici
  pulite sui nuovi; ombra della sagoma più lunga per gli stili alti.
- Verifica: misure accoppiate (chiamate `drawScene`/`drawAnimations`
  invariate, tempi entro +5% o +0,2 ms, pixel entro i tetti), screenshot a
  1× e 2,2× per famiglia, `scenecheck.js` con le nuove verifiche.

### Punto 4 — Notte, luci e ambiente per i 561 tipi

- `NIGHT`: stili storici con luci calde e fioche, stili moderni con vetrate
  LED fredde; insegne al neon accese, lampioni, luci rosse su camini e
  antenne, portoni illuminati, alone sul muro (`windowSpill`).
- Ambiente: `dressSite` per stile (alberi, siepi, parcheggi, vialetti,
  bandiere, aiuole, piscine, campi); niente verde per gli stili su acqua
  (porto, marina, dissalatore) e per le aree speciali.
- Test: notte per ogni famiglia (stessa geometria del giorno), luci delle
  insegne, due scene notturne a zoom 1 e 2,2.

### Punto 5 — UI: palette, ricerca, schede e anteprime

- Palette raggruppata per categoria e famiglia: 51 famiglie, ognuna con 11
  tipi (originale + 10 stili) in una griglia a scorrimento; filtro per anno
  (stile non inventato spento, con «Not invented yet (year)»), ricerca per
  nome; `toolInfo` con etichetta, costo, manutenzione, capacità, posti, anno
  e nota; miniatura del tipo nel pannello (colori dello sprite, solo nel
  pannello: nessuna chiamata in più nella scena).
- `KEY_HINT` resta per le famiglie (un tasto sceglie la famiglia, lo stile si
  sceglie nella griglia).
- `uicheck.js`: verifiche su etichette, filtri, ricerca, aria; test motore per
  la posa dei 561 tipi (1×1…3×3, anno, fondi, ruspa) e per i campi nuovi.

### Punto 6 — Prestazioni, memoria e verifica finale

- Misure: banco `sprite_bench.js` per famiglia × stile (561 × giorno/notte =
  1.122 sprite), pixel medi, tempi di bake, pressione LRU, chiamate di scena e
  animazioni, tempi per frame; tetti proposti: edifici 16M, zona 20M, lotti
  24M, fattorie 2M, progetti 8M (somma ≤ 120M con test) più il livello nitido
  a parte.
- `scenecheck.js`: campione di tutte le famiglie × stili, budget pixel,
  chiamate; `tests/engine.test.ts`: catalogo, codici, bilancio, codec v2,
  posa, notte.
- Schede: nuovo `docs/spec/buildings.md` (tabella dei 561 tipi e regole),
  aggiornati `docs/spec/rendering.md`, `docs/spec/ui.md`,
  `docs/spec/planning.md`, `docs/spec/utilities.md`, `docs/spec/hea.md`,
  `docs/spec/safety.md`, `docs/spec/transport.md` (dove sono elencati i 51
  tipi), `docs/sc3000-analysis.md` (nuove revisioni) e questo piano (✅).
- `run_app`, commit, push, e2e live 12/12.

## Ordine e criteri

- Ordine: 0 → 1 → 2 → 3 → 4 → 5 → 6. Ogni punto si chiude con test motore,
  `scenecheck.js`, misure, scheda, `npx tsc --noEmit`, `npx eslint src tests`,
  `run_app`, verifica visiva, commit, push.
- Criteri: i 51 tipi esistenti e i loro codici restano invariati (i
  salvataggi v1 si leggono); nessuna chiamata di disegno in più per frame
  (tutto nel bake); tempi entro +5% o +0,2 ms; pixel entro i tetti; tutto
  procedurale e originale; niente nomi o dati del manuale.

## Rischi e trappole

- `types` a 2 byte: raddoppia la mappa dei codici (128 KB per città) e il blob
  del salvataggio cresce: RLE dedicata, lettura v1, test del codec aggiornati.
- `CUSTOM_CODE_BASE` 100 → 1000: ogni confronto `>= CUSTOM_CODE_BASE` da
  rivedere (city.ts, persist, test).
- 561 tipi × 2 = 1.122 sprite: cache LRU e tetti; miniature solo nel pannello;
  tipi esistenti non devono cambiare aspetto né misura.
- Test che enumerano il catalogo (codici, `BALANCE.buildings`,
  `BUILDING_CODE`, `buildings` di `scenecheck.js`) vanno aggiornati con i
  numeri misurati; nessuna chiave orfana tra `BUILDINGS`, `BUILDING_CODE`,
  `BALANCE.buildings` e `buildingSpec`.
- Gli stili non inventati non si costruiscono (anno), ma restano nel catalogo
  e nelle schede: i test devono coprire sia il caso «anno passato» sia «anno
  futuro».

## Esito (revisione 84)

Fatti i punti 0–5 e 6 (lo sprite nitido a scala 3 resta rimandato):

- **Punto 0**: `City.types` a 2 byte (`Uint16Array`), codici nuovi 110..619,
  architetto a `CUSTOM_CODE_BASE` 1000, blob v8 (tipi a 2 byte) con lettura
  dei blob v2–v7 (1 byte) in `Uint16Array`.
- **Punto 1**: `docs/spec/buildings.md` e `src/game/buildingStyles.ts`
  (51 famiglie × 10 stili d'epoca, anni +12 per stile, moltiplicatori di
  costo 0,6..3,5, capacità 0,6..4,5, inquinamento 1,3..0,25, raggio
  0,8..1,4); `BUILDINGS` e `BALANCE.buildings` generati (561 tipi).
- **Punto 2**: `buildingSpec` con stile; `eraPaint` in `sprites.ts` con
  corpo d'epoca (podio, torre, finestre o vetrate, tetto a capanna,
  padiglione, piano, verde o cupola) e kit della famiglia (camini, pale,
  pannelli, antenne, cisterne, vasche, cumuli, ruota, guglia, arco, stadio,
  banchina, gru, fermata, parco).
- **Punto 3**: la volumetria e le coperture per stile sono nel pittore; lo
  sprite nitido a scala 3 dai 1,4× di zoom resta da fare (misurato: 1.122
  sprite, 212.358 px medi, 908,9 MB se tutti in cache; il LRU ne tiene 56).
- **Punto 4**: luci notturne per stile (calde fioche per gli stili storici,
  LED fredde per i moderni) nelle finestre e nelle vetrate; verde e ambiente
  nel kit del parco.
- **Punto 5**: palette con dieci pastiglie d'anno sotto ogni famiglia
  (spente se non inventate), icona e scheda della famiglia, tasto rapido
  invariato.
- **Punto 6**: banco `catalog_bench.js` (561 tipi × giorno/notte = 1.122
  sprite, 0 argomenti NaN, 0 canvas vuoti, 168 ms di bake, cache edifici 56
  sprite / 12,49M px su 12M); 563 test motore, 226 verifiche
  `scenecheck.js`, 8 `uicheck.js`; il comportamento degli stili segue la
  famiglia (`countBuildings`, `findBuildings`, rifiuti, parchi, NIMBY, posa).
