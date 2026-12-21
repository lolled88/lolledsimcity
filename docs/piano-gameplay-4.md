# Piano di verifica del gameplay completo (quarta tornata) — Metropoli 3000

Richiesta: verificare il gameplay completo costruendo una città da zero —
lotti, strade, zone, elettricità, acqua, rifiuti, servizi, bilancio — e
correggere gli errori trovati. Metodo: sonde in Node sul motore compilato
(`./tests/run.sh` scrive in `/tmp/sc3js`) che fondano una città nuova
(30.000 §, difficoltà normal, anno 3000), cercano un'area pianeggiante,
posano una griglia di strade, zone R/C/I, una centrale con le linee, una
torre dell'acqua con i tubi, una discarica, scuola, polizia, vigili,
ospedale e parco, e simulano 400 giorni con `simulate`, `settleDay` e il
mese che avanza ogni 4 giorni come in `CityGame.tsx`. A questa partita si
aggiungono sonde a coppie (ordinanze 13..31 da 0% a 100%, città di
partenza su 4 terreni predefiniti × lotti veri, densità 0/1/2 con carbone o
eolico, blackout e sovraccarico, capacità dell'acqua, salvataggio e
caricamento, lotti 2×2 e 1×2, `regionLots`) e il confronto con le schede
(`docs/spec/*.md`) e con `src/game/balance.ts`. Ogni punto del piano si
chiude con test motore, scheda aggiornata, commit, push ed e2e live.

## Metodo

- **Partita di verifica**: città nuova sul lotto 1×1 (256×256), terreno
  spianato a prato in un'area 120×120, griglia di strade ogni 8–10 tile,
  zone R/C/I a bassa densità lungo le strade, centrale a carbone con linea
  elettrica, torre dell'acqua con tubi, discarica 2×2, scuola, polizia,
  vigili, ospedale e parco; 400 giorni con `simulate([], [])` +
  `settleDay()` e `month = (month + 1) % 12` ogni 4 giorni.
- **Sonde a coppie**: due città identiche (stesso seed, stesse opere, stessi
  giorni) che differiscono per una sola cosa (un knob di ordinanza 0% contro
  100%, una centrale a carbone contro una turbina eolica, la presenza di
  parchi, il carico elettrico sopra o sotto la capacità, il tipo di città di
  partenza, il salvataggio e il ricaricamento); si confrontano le statistiche
  di `stats` e le mappe di `City`.
- **Lotti**: `regionLots(seed)` e `generateTerrainArea` sui quattro terreni
  predefiniti (Archipelago, Green valley, Highland, Coastal desert), conteggio
  dei tile d'acqua/roccia per lotto, fondazione su lotti 2×2 (512×512) e 1×2
  (256×512), salvataggio e caricamento.

## Esito della verifica per area

| Area | Prova | Esito |
| --- | --- | --- |
| Lotti della regione | `regionLots` sui 4 terreni predefiniti: 1.830–1.919 lotti, misure 1×1 … 4×1, area ≤ 6 settori, coprono tutto il 64×64; città su lotto 2×2 (512×512) e 1×2 (256×512): fondazione, 60 giorni, salvataggio e caricamento | ✅ dopo il punto 1 l'isola rende edificabili i lotti tutti d'acqua (6.196 tile sull'esempio di Archipelago) |
| Strade e accesso | griglia 6×6 (612 opere, 576 tratti distinti): 5.760 § (10 § a tratto da `ROAD_INFO.road.cost`), accesso alle zone entro 3 tile | ✅ ok |
| Zone e crescita | R/C/I a bassa densità: 3.042 abitanti al giorno 30, 9.024 al 60, 9.072 al 120 (tetto della densità bassa); livelli 0–2; declassamento senza corrente o acqua | ✅ dopo il punto 3 la densità media cresce con la centrale a carbone (valore 0,404; livello 3, 1.320 abitanti) |
| Elettricità | carbone + linee: copertura 100%, capacità 2.387, sovraccarico, blackout dopo 60 giorni, esplosione dopo 120 con ricostruzione in 12 | ✅ dopo il punto 7 il blackout pesa su crescita, popolazione e approvazione (al 48% di fornitura popolazione 726 → 328 e approvazione 34 → 29); dopo il punto 10 `bulldoze` svuota la cache dei conteggi (centrale esplosa: `countBuildings('coal')` 0, prima 1) |
| Acqua | torre 500 § e raggio 40, tubi a 7 tile, pompe e dissalatori, inquinamento dell'acqua | ✅ dopo il punto 8 la domanda oltre la capacità riduce popolazione, crescita e copertura (9 isolati, una torre: popolazione 6.048 → 3.241 e `watered` 54%; con quattro torri torna 6.048 e 100%) |
| Rifiuti | discarica 2×2 (4 × 1.500 unità), inceneritore, riciclaggio, termovalorizzatore, avviso rifiuti | ✅ dopo il punto 10 l'avviso entra in coda appena i rifiuti superano il 70%, anche con altri dialoghi aperti (giorno 54 nella sonda) |
| Servizi | scuola, polizia, vigili, ospedale e parco: coperture, budget che moltiplica costo ed efficacia, scioperi sotto il 20% | ✅ ok |
| Bilancio | tesoro = entrate − uscite con `settleDay()`, prestiti con rata ≤ 25%, proiezione di fine anno | ✅ ok (punto 6: il 2% delle tasse è sul knob Welfare e il costo del 21 è quello di catalogo) |
| Ordinanze | 19 knob 13..31 | ✅ all'avvio sono spente (punto 4), tutte cambiano una statistica oltre a costo e incasso (punto 5) e Welfare/University sono al posto giusto (punto 6) |
| Città di partenza | 824 città di partenza su 4 terreni predefiniti e lotti veri | ✅ dopo il punto 2 gli edifici si posano su terra libera (`missing` vuoto sui 48 lotti con terra); i mancanti sono elencati (175 su 824) |
| Salvataggio e caricamento | `encodeCitySave` + `decodeCitySave` + `stateOf` + `applyState` su due semi diversi: stato identico e giorno dopo identico | ✅ ok |

## Problemi trovati (con prova)

1. **Lotti tutti d'acqua: nessun tile su cui costruire** —
   `generateTerrainArea` (`src/game/terrain.ts` riga 508) e
   `generateCityTerrain` (riga 682) lasciano il lotto com'è: l'acqua
   regionale non si tocca e `generateCityTerrain` modifica solo i tile di
   terra (`if (!land(t0)) continue`, riga 712) o aggiunge acqua (righe
   738–790), mai terra. Sui terreni veri: **Archipelago 508 lotti su 1.830
   tutti d'acqua (27,8%) e 699 (38,2%) con almeno il 95% d'acqua; Green
   valley 44 su 1.908 (2,3%) e 79 (4,1%); Coastal desert 121 su 640 lotti
   di un campione (18,9%) e 178 (27,8%); Highland 4 su 631 (0,6%) e 9
   (1,4%)**. Esempio: Archipelago, lotto (60,0) 1×3 settori, 196.608 tile
   su 196.608 d'acqua; `apply` di strada (128,128), strada (128,129) e
   zona R (128,130) → `{"changed":false,"cost":0,"message":"You cannot
   build on water or rock"}`; `canPlaceBuilding('desalination', 128, 128)`
   → «You cannot build on water»; la pompa → «A pumping station needs
   fresh water»; l'editor pre-partita (`editTerrain`, riga 2745) → «Cannot
   reshape water» e `demolish` sull'acqua naturale (riga 2800) → «Natural
   water cannot be drained». Il sindaco fonda la città e non può costruire
   nulla: popolazione 0 per sempre.
2. **Città di partenza senza centrale e senza servizi sul terreno della
   regione** — `starterTownOps` (`src/game/starterTowns.ts` righe 34–46)
   mette gli edifici a posizioni fisse attorno al centro del lotto;
   `City.applyStarterTown` (`src/game/city.ts` righe 2833–2849) chiama
   `applySingle` per ogni opera, che scarta i tile occupati (acqua, roccia,
   strade) e i divieti, ma **ignora i messaggi** e torna solo `placed`: se
   almeno un'opera entra, `message` è `undefined`. `plantStarter()`
   (`src/components/Regions.tsx` righe 1806–1818) mostra l'errore rosso
   solo quando `res.changed` è falso. Prova su 4 terreni predefiniti e
   lotti veri (824 città di partenza: 206 lotti × 4 piante): **489 (59,3%)
   con almeno un edificio mancante, 407 (49,4%) senza centrale**; per
   pianta: Hamlet 120/206 con mancanti e 104 senza centrale, Crossroads
   116 e 108, Town grid 128 e 93, Station square 125 e 102; edifici
   mancanti: parco 431, torre dell'acqua 428, centrale 407, scuola 314,
   polizia 109, piazza 107, stazione 108. Esempi: Archipelago (60,0) 1×3
   con Town grid → tutti e quattro gli edifici mancanti (dopo 60 giorni
   popolazione 0, corrente 0%, acqua 0%, fondi 21.960 §, nessun edificio);
   `city-probe-C` con Town grid → la centrale a (108,108) cade sull'acqua
   (`You cannot build on water`), 612 opere posate su 690, dopo 40 giorni
   popolazione 0, corrente 0%, 493 zone e solo parco, scuola e torre.
3. **Le zone a densità media non crescono con una centrale a carbone** —
   `updateLocalValue` (`src/game/city.ts` riga 1548) dà a ogni edificio
   inquinante una penalità locale pari a `-0,32 × inquinamento` sul raggio
   dell'edificio in blocchi 8×8 (riga 1541: `ceil(raggio / 8)`): la
   centrale a carbone (inquinamento 0,75, raggio 96) toglie **0,24** a ogni
   blocco entro 96 tile; la miscela con il valore globale (riga 1569:
   `v × 0,72 + globale × 0,38`) porta `valueAt` a **0,322** contro la
   soglia **0,40** della densità media (`balance.ts` riga 429, `city.ts`
   righe 3267–3269). Sonda: centrale a carbone, strade, tubi, torre
   dell'acqua e zone R/C a densità media, 60 giorni → **livello massimo 0,
   nessun tile cresciuto, popolazione 0, `valueAt` 0,322**; con una
   turbina eolica al posto del carbone `valueAt` 0,458 → livello 3, 125
   tile cresciuti, popolazione 6.820, posti 5.985. Con 2 parchi accanto
   alla centrale a carbone `valueAt` 1,000 → livello 4, popolazione 5.280.
   Anche la densità alta con l'eolico e senza parchi resta a 0 (0,458 <
   0,50): serve un parco, come vuole la scheda.
4. **Dodici ordinanze su diciannove non hanno alcun effetto** —
   `ORDINANCES` (`src/game/balance.ts` righe 354–373) dà a tutte e 19 un
   costo (e a due un incasso), e `simulate` le somma in `ordinanceCost` e
   `ordinanceIncome` (righe 3652–3660), ma i knob 13, 14, 15, 16, 17, 20,
   25, 26, 27, 29, 30 e 31 non entrano in nessun'altra formula: si pagano
   e basta. La sonda a coppie su Town grid (60 giorni, poi 8 giorni con il
   knob a 0% e a 100%) mostra per 13, 14, 15, 16, 17, 20, 26, 27, 29, 30 e
   31 solo `expenses` diverso (il loro costo), per 25 solo `income` (12 §
   al giorno × 48) e `expenses`; nessun'altra statistica cambia. Hanno un
   effetto solo 19 (pubblicità turistica: reddito, approvazione, valore,
   attrattiva), 22 (energia: inquinamento, valore, aura, pulizia), 23
   (ambiente: aura, pulizia, approvazione, valore), 24 (limiti alle
   fabbriche: inquinamento dell'aria e dell'acqua), 28 (iniziative verdi:
   pulizia, aura, approvazione, valore) e 18 (rifiuti: con una discarica e
   un inceneritore il knob 18 al 100% riempie la discarica di 1 unità in 4
   giorni contro 0 al 100% di knob a 0). La 21 (University Budget) cambia
   solo una spesa (problema 6). Il glossario (`src/game/glossary.ts` riga
   50) promette: «Every ordinance has a daily cost or income and can change
   approval, pollution or demand».
5. **Sedici ordinanze sono accese al 50–60% dalla fondazione** —
   `DEFAULT_KNOBS` (`src/game/city.ts` riga 165) mette i knob 13..31 a
   `[50, 60, 50, 50, 50, 50, 0, 50, 50, 50, 0, 50, 50, 50, 50, 0, 50, 50,
   50]`: 16 ordinanze su 19 sono già attive, 14 delle quali senza effetto.
   Sonda a città nuova: giorno 1 entrate 65 §/giorno, uscite **274
   §/giorno**; con i knob 13..31 a zero entrate 59 e uscite **132**: le
   ordinanze costano **142 §/giorno** (più della metà delle uscite) a chi
   non le ha mai accese, e 12 di loro non cambiano nulla. La scheda
   `finance.md` (righe 91–93) cita ~209 §/giorno di calo del tesoro per una
   città senza impianti: sono 73 §/giorno senza ordinanze e 209 con quelle
   accese.
6. **Welfare & Pensions e University Budget: knob 9 mai regolabile, 2% delle
   tasse nascosto sul 21** — `simulate` (`src/game/city.ts` riga 3684)
   calcola `pop × 0,02 × knob 9 / 100 + taxIncome × knob 21 / 100 × 0,02`.
   Il pannello Budget (`src/components/CityGame.tsx`) mostra Taxes 0–2
   (riga 3025), Subsidies 10–12 (3029), Services 3–8 (3184) e Ordinances
   13–31 (3194): **il knob 9 non c'è**, resta a 0 e la riga «popolazione ×
   0,02 × knob Welfare» vale sempre 0; il 2% delle tasse è invece legato al
   knob 21 «University Budget», che nel Budget mostra solo il suo costo di
   catalogo (`ordinanceYearly(25, 100)` = 1.200 §/anno). Sonda su Town
   grid dopo 60 giorni: knob 21 da 0 a 100 → uscite 594 → **820** (+226 §/
   giorno), cioè 25 § di catalogo più **≈ 201 §/giorno** (2% delle tasse),
   mentre il pannello ne dichiara 25. Inoltre il knob 21 non tocca le
   università: la copertura dell'università è del budget istruzione (knob
   7, `budgetKnobOf` riga 3563).
7. **Il blackout non cambia la crescita né l'approvazione** —
   `simulate` (`src/game/city.ts` righe 3398–3407) calcola `powerStress`,
   `blackout` e `supplyFactor` (35% al giorno 120), ma `supplyFactor` entra
   solo in `s.power.supplied`: la crescita usa `siteOk` = `powered` (riga
   3203) che viene dalla copertura, e la formula dell'approvazione (righe
   3512–3520) non ha né blackout né fornitura. Sonda: centrale a carbone
   (capacità 2.389) e 18 file di zone R/C/I (domanda 3.586–3.862), 200
   giorni — dal giorno 10 `powerStress` sale di 1 al giorno, dal 60
   `blackout` è vero fino al 120: popolazione **8.718 al giorno 60 →
   15.036 al giorno 120** (cresce durante il blackout), `powered` 98% per
   tutto, `supplied` 3.522 → **1.327** (37%); al giorno 120 esplode la
   centrale (capacità 2.389 → 1.197, `powered` 0%, popolazione 15.036 →
   1.322 al giorno 130) e al 132 è ricostruita. L'approvazione scende da
   27 a 2 per rifiuti e traffico, non per il blackout.
8. **La capacità dell'acqua non limita nulla** — `simulate`
   (`src/game/city.ts` righe 3358–3379 e 3406) calcola `waterCap` e
   `s.water.supplied = min(domanda, capacità) × quota annaffiata`, ma
   `wateredZones` viene da `siteLayers()` (righe 3100–3145: solo copertura
   di torri, pompe, dissalatori e tubi) e la popolazione usa
   `wateredZones[i] ? 1 : 0,15` senza guardare la capacità. Sonda: una
   torre dell'acqua e una centrale a carbone, nove isolati R/C/I a bassa
   densità dentro il raggio della torre — giorno 30: popolazione 3.042,
   acqua 672/675 su capacità 1.199; giorno 60: popolazione 9.024, acqua
   **1.193/2.176** su 1.197; giorno 120: popolazione 9.072, acqua
   **1.190/2.738** su 1.195, `watered` 100%. La domanda è più del doppio
   della capacità e la città cresce come se nulla fosse.
9. **RCI: `stats.rci` fermo a [10, 0, 0] e testi dell'advisor sbagliati** —
   `City.rci` si aggiorna ogni giorno (riga 3308) ma `stats.rci` no:
   `blankStats` (righe 494 e 1580) lo mette a `[10, 0, 0]` e nessuno lo
   riscrive. Sonda: `city.rci` 0,12 / 0,09 / 0,09 dopo 5 giorni, `stats.rci`
   10 / 0 / 0; `stateOf` (`src/game/persist.ts` riga 203) salva `stats` con
   il valore fermo e i test lo confrontano (righe 198 e 239) senza
   accorgersene. In `CityGame.tsx` il testo dell'advisor mostra i decimali
   grezzi (`city.rci.join(' / ')`, righe 311 e 341: «0.7 / 0.77 / 0.09»)
   mentre barre e tooltip moltiplicano per 100, e la soglia della domanda
   residenziale forte è `city.rci[0] > 60` (riga 369) su valori −0,4..1: non
   è mai vera.
10. **Piccole incoerenze** — (a) `bulldoze` (`src/game/city.ts` righe
    3009–3036) non chiama `invalidateBuildings()`: dopo l'esplosione di una
    centrale (riga 3415) `countBuildings('coal')` resta 1 dal giorno 120 al
    131 mentre la capacità è calata da 2.389 a 1.197 e `powered` è 0%
    (sonda del problema 7), e i pulsanti di soccorso (`CityGame.tsx` righe
    2441–2444) e le fermate bus (`anim.ts` riga 146) leggono quel
    conteggio; (b) l'avviso dei rifiuti (`city.ts` riga 3862) entra in coda
    solo se `dialogs.length === 0` e `generated % 160 === 0`: su Town grid
    400 giorni con rifiuti al 100% dal giorno 80 e i dialoghi `gift_arco`,
    `gift_fusion` e `offer` in coda, il dialogo `garbage` non arriva mai
    (giorni 160 e 320 compresi); su Hamlet lo fermano `casino` e `offer`.

## Punti del piano (in ordine)

### 1. Lotti senza terra: un'isola per i lotti tutti d'acqua — ✅

- **Errore**: i lotti che cadono in mezzo al mare non hanno tile
  edificabili (problema 1): 508 lotti su 1.830 in Archipelago, 44 su 1.908
  in Green valley, 121 su 640 in Coastal desert (campione); la città si
  fonda ma non si costruisce nulla.
- **Correzione**: in `src/game/terrain.ts` la funzione pura
  `hasBuildableTile(terrain)` dice se c'è almeno un tile edificabile (non
  acqua, fiume, roccia, neve, autostrada o rotaia); in `generateCityTerrain`,
  quando non ce n'è nemmeno uno (tutta acqua, roccia o neve), alza un'isola
  tonda al centro del lotto: raggio `0,18 × lato minore`, bordo irregolare
  dal rumore `nWet`, prato in mezzo, sabbia sulla riva, quota 0,2, niente
  alberi né roccia; le rotte regionali restano intatte, il bordo `region`
  non cambia e il calcolo è deterministico da `seedNum`; il ritorno
  anticipato con i cursori a zero vale solo se c'è terra, quindi l'isola
  nasce anche con i cursori a zero e `Re-generate`. In `Regions.tsx`,
  entrando nel passo Terrain (riga 1657), se `!hasBuildableTile(c.terrain)`
  la bozza si rigenera subito con `generateCityTerrain(..., w.terrain, 0)`
  (`terrainRegenerate`) e si segna il terreno come modificato: l'isola
  compare nella mini-mappa e nel salvataggio.
- **Verifica**: sonda sul primo lotto tutto d'acqua di Archipelago (53,0) 2×1
  settori (512×256 tile): prima 124.876 tile d'acqua, nessuno edificabile;
  dopo la correzione **5.945 tile d'erba, 251 di sabbia, 6.196 edificabili**
  (nessun albero né roccia), centro prato a quota 0,2, bordo esterno uguale
  alla regione, isola identica a ogni chiamata; la città nasce sul lotto
  (`terrainRegenerate` vero), `apply` di 21 tratti di strada, 63 zone R,
  centrale a carbone e torre dell'acqua riesce (5.090 §), dopo 60 giorni
  **popolazione 2.484**, corrente e acqua al 100%, livelli 0/1/2 (1, 5, 57).
  Su **20 lotti tutti d'acqua dei quattro terreni predefiniti nessuno
  resta senza tile edificabili** dopo l'isola. Prova dal vivo (pagina
  temporanea `ui-preview/regions` con `RegionView` e un finto
  `/api/regions/1`, poi tolta): clic sul settore (53,0) → «Terrain: Lake»
  e «Lot 2×1 sectors · 512×256 tiles»; wizard fino al passo Terrain →
  «Lot 512×256 tiles · terrain edited» e mini-mappa con l'isola verde
  (5.945 pixel d'erba, 124.876 d'acqua, centro [103, 160, 90])
  ([anteprima](freemilk://file?path=/scratchpad/screenshots/punto-1-nell-editor-del-terreno-del-wizard-found-city-il-lot.jpg)).
- **Test**: 7 casi motore nuovi e verdi — «lotti: in Archipelago c'è un
  lotto tutto d'acqua», «lotti: un lotto tutto d'acqua riceve un'isola
  edificabile al centro (rigenerazione)» (erba > 2.000, sabbia > 200, niente
  alberi né roccia, centro prato, bordo uguale, deterministica),
  «lotti: sull'isola si costruiscono strada, zona, centrale e acqua e la
  città cresce» (63 zone, popolazione > 0), «lotti: i lotti tutti d'acqua
  degli altri terreni ricevono l'isola», «lotti: in Green valley c'è un
  lotto con terra» e «lotti: i cursori a zero lasciano il terreno della
  regione com'è (nessuna isola dove c'è terra)»; il caso «terreno: i quattro
  terreni predefiniti» e gli altri restano verdi (519 test motore).
- **Schede**: `terrain.md` (isola per i lotti senza terra, `hasBuildableTile`,
  casi limite, test), `planning.md` (lotti della regione, test),
  `city-options.md` (passo 7 Terrain), `README.md` (`terrain.ts`),
  `sc3000-analysis.md` (revisione 65).

### 2. Città di partenza: edifici su terra libera e mancanti dichiarati — ✅

- **Errore**: gli edifici della città di partenza cadono su acqua o roccia
  e spariscono senza avviso (problema 2): 489/824 città di partenza con
  almeno un edificio mancante, 407/824 senza centrale.
- **Correzione**: `City.applyStarterTown` (`src/game/city.ts`) posa gli
  edifici con una ricerca del posto libero più vicino: se
  `canPlaceBuilding(key, row, col)` non è valido, `starterBuildingSpot`
  prova gli anelli attorno (raggio 1…64 tile, prima i lati dritti, limitato
  al riquadro dei tile edificabili `isBuildableTerrain`) e posa sul primo
  tile libero dentro il lotto senza coprire le strade della pianta; se non lo
  trova, mette la chiave in `missing`. Il risultato diventa `{ changed,
  placed, missing }` (le piante restano gratuite e non toccano il terreno).
  In `Regions.tsx` `plantStarter()` mostra il riquadro rosso anche quando
  `res.changed` è vero ma `res.missing` non è vuoto: «Starter town planted
  without Coal Power Plant, School: no free land. Build them before you
  start.»; il riepilogo del passo Confirm ha la riga «Starter town —
  Without …: no free land». Con la città di partenza completa Station
  square vinceva Charming City al giorno 1 (aura 64): il target sale a 70.
- **Verifica**: sonda sugli stessi 824 abbinamenti sul terreno grezzo dei
  quattro terreni (206 lotti × 4 piante): **175 con edifici mancanti
  elencati in `missing` (734 edifici), 649 senza mancanti** (prima 489 con
  mancanti e 1.904 edifici); i mancanti restano nei lotti senza terra
  (31 lotti su 206 del campione, 124 abbinamenti) o con terra oltre 64 tile
  (51). Sui **12 lotti veri con terra × 4 piante (48 prove) `missing` è
  vuoto in 48 su 48**. `city-probe-C` con Town grid: 4 edifici (centrale,
  scuola, torre dell'acqua, parco), `missing` vuoto, dopo 40 giorni
  popolazione 4.068, corrente e acqua al 100% (prima senza centrale e
  popolazione 0). Archipelago (60,0) 1×3 con l'isola del punto 1 e Town
  grid: 1.093 opere, `missing` vuoto, dopo 60 giorni popolazione 9.528.
  Lotto stretto di 6×6 tile in mezzo all'acqua: centrale e torre dell'acqua
  posate, scuola e parco in `missing` (2). Prova dal vivo (pagina temporanea
  `ui-preview/regions` con `RegionView` e un finto `/api/regions/1`, poi
  tolta): settore (46,1) → lotto 1×2 → wizard fino a Terrain → Town grid →
  «Starter town planted without Coal Power Plant, School: no free land. Build
  them before you start.», e in Confirm la riga «Starter town — Without Coal
  Power Plant, School: no free land»
  ([anteprima](freemilk://file?path=/scratchpad/screenshots/punto-2-riepilogo-confirm-del-wizard-found-city-su-un-lotto-.jpg)).
- **Test**: 521 test motore — nuovi «città di partenza: gli edifici si
  posano su terra libera vicino al centro» (12 lotti veri dei quattro
  terreni: tutte le piante pongono tutti gli edifici, `missing` vuoto) e
  «città di partenza: su un lotto stretto gli edifici che non entrano sono
  elencati in `missing`» (6×6 tile: scuola e parco); aggiornati «città di
  partenza: tutte le piante si applicano» (ora anche `missing` vuoto) e
  «scenari: nessuno è vinto o perso il primo giorno» (Charming City 70);
  sistemati «petizione» (il dialogo `petition` sparisce, non tutti i
  dialoghi: con la città completa arrivano i regali) e «scenari: obiettivi
  education, health e aura» (target 70).
- **Schede**: `terrain.md` (applyStarterTown, casi limite, test),
  `scenario-script.md` (Charming City 70), `README.md` (`starterTowns.ts`),
  `sc3000-analysis.md` (revisione 66).

### 3. Densità media: la centrale a carbone non spegne più il quartiere — ✅

- **Errore**: la penalità locale della centrale a carbone manda il valore
  del quartiere a 0,322, sotto la soglia 0,40 della densità media
  (problema 3); anche la densità alta con l'eolico resta a 0,458 < 0,50 senza
  parchi.
- **Correzione**: in `updateLocalValue` (`src/game/city.ts` righe 1541 e
  1548) la penalità degli edifici inquinanti diventa `-0,16 × inquinamento`
  (la centrale a carbone toglie 0,12 invece di 0,24) e il raggio locale si
  ferma a 6 blocchi (`Math.min(6, ceil(raggio / 8))`): la penalità resta
  locale attorno all'impianto e il valore del quartiere delle zone vicine
  arriva a 0,40 senza parchi; la densità alta resta sopra 0,50 solo con
  parchi o servizi, come vuole la scheda; la soglia e la miscela con il
  valore globale restano quelle di prima.
- **Verifica**: sonda dopo la correzione — carbone e densità media senza
  parchi: valore 0,404 al giorno 1 e 0,914 dopo 60 giorni, livello 3,
  popolazione 1.320 (sonda grande con R e C: 6.820 abitanti, 5.985 posti,
  `valueAt` 1,000 dopo 120 giorni); carbone e densità alta senza parchi:
  `valueAt` 0,408 < 0,50, crescita 0; con 2 parchi: livello 4, popolazione
  5.280; eolico e densità alta con parchi: livello 4, popolazione 14.880; la
  penalità locale vicino al carbone è 0,074 in meno (≤ 0,12) e a 7 blocchi
  (56 tile) è uguale a 8 blocchi (0,478). Il caso motore esistente
  «densità: le zone ad alta densità crescono solo dove il valore del
  quartiere è alto (parco)» resta verde (senza parco la torre dà 0,455 <
  0,50).
- **Test**: 523 test motore — nuovi «densità: con la centrale a carbone le
  zone a densità media crescono (valore ≥ 0,40)» e «densità: la centrale a
  carbone non toglie più di 6 blocchi di valore (penalità locale 0,12)».
- **Schede**: `planning.md` (riga della densità, valore del quartiere,
  casi limite, test), `utilities.md` (inquinamento delle centrali),
  `sc3000-analysis.md` (revisione 67).

### 4. Ordinanze spente all'avvio — ✅

- **Errore**: 16 ordinanze su 19 partono al 50–60% e costano 142 §/giorno
  dalla fondazione (problema 5).
- **Correzione**: `DEFAULT_KNOBS` (`src/game/city.ts`) porta i knob 13..31
  a zero: `[50 × 9, 0 × 23]` (tasse e budget dei servizi 50, welfare e
  sussidi 0, ordinanze spente); una città nuova spende solo le uscite base
  (132 §/giorno, entrate 59, calo 73 §/giorno) e il sindaco accende le
  ordinanze che vuole dal Budget (es. Rifiuti al 100% → uscite 160, +28 §).
  I salvataggi esistenti tengono i loro knob.
- **Verifica**: sonda a città nuova: giorno 1 entrate 59 §/giorno, uscite
  132, saldo −73 §/giorno, proiezione di fine anno −3.504 § (prima 274 e
  209 con le 16 ordinanze accese al 50–60%); costo delle ordinanze 0 nel
  giorno 1; con le stesse ordinanze accese la sonda torna 274 e 209; il
  caso motore «tesoro: senza impianti…» dà entrate 59, uscite 132, saldo
  −73; `prestiti: a città nuova…` ora ha reddito 59 (1.300 § sì, 1.400 §
  no, servono 64 §/giorno).
- **Test**: 524 test motore — nuovo «ordinanze: a città nuova tutte le 19
  ordinanze sono spente (knob 13..31 a zero) e il costo del giorno 1 è
  quello base»; aggiornati «tesoro: senza impianti le uscite base superano
  le entrate e il tesoro scende» (59 / 132 / −73) e «prestiti: a città
  nuova la rata oltre il 25% viene rifiutata» (reddito 59, 1.300 § sì,
  1.400 § no, servono 64 §/giorno).
- **Schede**: `finance.md` (numeri del tesoro senza impianti, ordinanze,
  casi limite, test), `ui.md` (pannello Ordinances all'avvio),
  `sc3000-analysis.md` (revisione 68).

### 5. Ordinanze: un effetto per ognuna delle dodici mute — ✅

- **Errore**: 12 ordinanze su 19 si pagavano e basta (problema 4).
- **Correzione**: in `simulate` (`src/game/city.ts`) ognuna delle dodici
  entra in una formula, con i pesi in `BALANCE.thresholds.ordinances`
  (`pollution 0.2, landValue 0.08, fireSpread 0.4, flammability 0.4, parks 0.5,
  traffic 0.15, jobsC 0.1, development 0.05, tax 0.15, freight 0.25,
  tourism 0.25, growth 0.25`), così che dal Budget (0%) al 100% cambi una
  statistica oltre a costo e incasso:

  | Knob | Ordinanza | Effetto al 100% |
  | --- | --- | --- |
  | 13 | Pollution Regulation | inquinamento dell'aria −20% (`pollution` × (1 − 0,20 × knob/100)) |
  | 14 | Land Elasticity | valore del terreno +0,08 (`ordT.landValue`) |
  | 15 | Building Code | propagazione degli incendi −40% (`fsT.chance` × (1 − 0,40 × knob/100)) |
  | 16 | Fire Prevention | infiammabilità −40% (`flammabilityAt` × (1 − 0,40 × knob/100)) |
  | 17 | Parks Regulation | bonus dei parchi sul valore +50% (`parks × parkBonus` × (1 + 0,50 × knob/100)) |
  | 20 | Traffic Regulation | traffico −15% (`traffic` × (1 − 0,15 × knob/100)) |
  | 25 | Telecom Laws | posti di lavoro commerciali +10% (`jobsC` × (1 + 0,10 × knob/100)) |
  | 26 | Development Costs | domanda R/C/I +0,05 (`+ knobs[26]/100 × 0,05` nelle tre domande e nella barra R) |
  | 27 | Tax Evasion | tasse −15% (`taxIncome` × (1 − 0,15 × knob/100)) |
  | 29 | Port Regulation | merci del porto +25% (`freight` × (1 + 0,25 × knob/100)) |
  | 30 | Aviation Regulation | turismo dell'aeroporto +25% (`tourism` × (1 + 0,25 × knob/100)) |
  | 31 | Growth Code | crescita +25% (`n` × (1 + 0,25 × knob/100)) |

  La 18 (Waste Management) resta sullo smaltimento dei rifiuti (con
  discarica o inceneritore), la 19 sul turismo, la 22 sull'inquinamento
  delle centrali, la 23 sull'aura, la 24 sulle fabbriche, la 28 sulla
  pulizia, la 21 sull'università (punto 6).
- **Verifica**: sonda a coppie (0% contro 100%) — 13 inquinamento 9 → 7 (sei
  centrali a carbone); 14 valore 36 → 44; 15 picco incendi 13 → 9; 16
  infiammabilità 0,25 → 0,15; 17 valore 53 → 60 (tre parchi); 18 rifiuti 9 → 0
  e discarica 272 → 443 unità; 20 traffico 19 → 16; 21 uscite 132 → 158
  (+26: 25 di catalogo e la quota welfare 2%); 22 inquinamento 9 → 6; 23 aura
  24 → 32; 24 inquinamento acqua 17 → 12; 25 posti 38 → 39; 26 domanda
  0,12 / 0,09 / 0,09 → 0,17 / 0,14 / 0,14; 27 reddito 59 → 50; 28 pulizia
  22 → 40; 29 domanda I 0,150 → 0,165 (porto a zona); 30 domanda C 0,140 →
  0,153 (aeroporto a zona); 31 livelli 4 → 5 in un giorno. I 12 casi della
  vecchia sonda non finiscono più in «NESSUN EFFETTO».
- **Test**: 529 test motore — nuovo caso «ordinanze: ognuna delle 19 cambia
  una statistica oltre a costo e incasso (0% contro 100%)» e casi singoli per
  le più visibili («ordinanza 16: prevenzione incendi abbassa
  l'infiammabilità del 40%», «ordinanza 20: regolazione del traffico abbassa
  il traffico», «ordinanza 27: evasione fiscale abbassa le tasse»,
  «ordinanza 31: codice della crescita alza la crescita»).
- **Schede**: `finance.md` (tabella delle 19 ordinanze con effetti e pesi,
  casi limite, test), `glossary.ts` (testo dell'ordinanza), `environment.md`
  (13, 22, 23, 24, 28: inquinamento, pulizia e aura), `safety.md` (15 e 16:
  incendi e infiammabilità), `transport.md` (20, 29 e 30: traffico, porto e
  aeroporto), `planning.md` (14 e 17: valore), `sc3000-analysis.md`
  (revisione 69).

### 6. Welfare & Pensions e University Budget al posto giusto — ✅

- **Errore**: il 2% delle tasse era sul knob 21 «University Budget» e
  mostrava solo 25 §/giorno nel Budget, mentre il knob 9 «Welfare & Pensions»
  non era regolabile e la sua riga di manutenzione valeva sempre 0 (problema 6).
- **Correzione**: in `simulate` (`src/game/city.ts`) il 2% delle tasse si lega
  al knob 9: `taxIncome × knobs[9]/100 × fin.welfare` (con il knob 9 a zero la
  città nuova non paga welfare); il pannello Budget (`CityGame.tsx`, sezione
  Services) mostra anche il knob 9 «Welfare & Pensions» (percentuale, senza
  marcatore di ottimo: `SERVICE_OPTIMUM` non ha la voce 9) e la nota della
  sezione dice che paga il 2% delle tasse e il 2% della popolazione; il knob 21
  «University Budget» alza la copertura dell'università: `coverageOf('university')`
  × (1 + 0,50 × knobs[21]/100) limitata a 1 (`thresholds.ordinances.university`
  0.5).
- **Verifica**: sonda — knob 9 in una città con popolazione 2.016 e reddito
  2.271: uscite 386 → 429 al 50% → 472 al 100% (86 §/giorno = 2% della
  popolazione 40 + 2% delle tasse 45); il knob 21 con metà delle zone coperte
  dall'università: educazione 40 → 44 → 48 ed EQ adulti 21 → 25 → 28; il costo
  del 21 nel Budget è quello di catalogo (uscite 132 → 157, +25 §/giorno, non
  1.200 §/anno). Prova dal vivo (pagina temporanea `ui-preview` con `CityGame`
  e un finto `/api/cities/c1`, poi tolta): Budget → Expenditures → Services
  mostra «Welfare & Pensions 0%» e la nota «pays 2% of taxes and 2% of
  population at 100%»; le ordinanze sono tutte a 0%
  ([anteprima](freemilk://file?path=/scratchpad/screenshots/punto-6-pannello-budget-scheda-expenditures-la-sezione-servi.jpg)).
- **Test**: 532 test motore — nuovi «welfare: il knob 9 paga il 2% delle tasse
  e il 2% della popolazione», «ordinanze: il costo del 21 nel Budget combacia
  con le uscite» e «ordinanza 21: il budget dell'università alza la copertura
  dell'università»; aggiornato «ordinanze: ognuna delle 19…» (21: educazione
  ed EQ adulti); `uicheck.js` con 8 controlli (il pannello mostra il knob 9).
- **Schede**: `finance.md` (manutenzione, ordinanze, Budget, casi limite,
  test), `hea.md` (università, ordinanza 21, test), `ui.md` (pannello Budget,
  sezione Services), `sc3000-analysis.md` (revisione 70).

### 7. Blackout con conseguenze su crescita e approvazione — ✅

- **Errore**: durante il blackout `supplyFactor` cambia solo
  `s.power.supplied`: la città continua a crescere e l'approvazione non ne
  risente (problema 7).
- **Correzione**: in `simulate` (`src/game/city.ts`) `powerDemand`,
  `powerCap`, `powerStress` e `supplyFactor` si calcolano all'inizio del
  giorno (stesse formule, prima della crescita e della popolazione): la
  capacità delle zone alimentate diventa `pw = poweredZones[i] ?
  supplyFactor : 0,12`, la crescita giornaliera `n` si moltiplica per
  `supplyFactor`, e l'approvazione perde `(1 − supplyFactor) × 0,12` (nuova
  voce `blackout: 0.12` in `BALANCE.thresholds.approval`): al 48% di
  fornitura la popolazione cala del 52%, la crescita si ferma quasi e
  l'approvazione perde 6,2 punti; il ticker continua a segnalare «Blackout:
  the power grid is overloaded».
- **Verifica**: sonde — partita di verifica con 18 file di zone R/C/I
  (domanda 3.574–3.862) e una centrale a carbone (capacità 2.394): al giorno
  60 (inizio blackout) fornitura 3.510/3.574, popolazione 8.718, posti 7.387,
  approvazione 13; al giorno 70 popolazione 9.881, approvazione 2; al giorno
  110 fornitura 1.730/3.844 (45%), capacità 2.390, popolazione **6.729** e
  posti **5.607** (prima 14.988); al giorno 119 popolazione 5.376; al giorno
  120 esplode la centrale (`powerStress` torna 0) e la popolazione è 5.223
  (prima 15.036); al giorno 121 capacità 1.198, popolazione 1.523, posti
  1.229, `powered` 0%, approvazione 7; al giorno 130 popolazione 1.268
  (prima 1.322). Prova a coppie (`ord5`, 4 isolati R/C/I, carbone e torre
  dell'acqua, 8 giorni): una città con `powerStress` 109 → fornitura 71/149,
  popolazione 726 → **328**, posti 466 → **205**, approvazione 34 → **29**
  (−5: −6,2 di penalità del blackout e +1 di traffico in meno, 19 → 9),
  livelli +7 → +3; con capacità sufficiente (contatore a 0 o a 60, che
  scende a 59) nessun blackout e nulla cambia: popolazione 726, posti 466,
  approvazione 34, fornitura 149/149.
- **Test**: 535 test motore — nuovi «blackout: la fornitura ridotta abbassa
  popolazione e posti», «blackout: l'approvazione perde punti con la
  fornitura ridotta» e «blackout: con capacità sufficiente popolazione e
  approvazione non cambiano».
- **Schede**: `utilities.md` (sovraccarico, blackout, casi limite, test),
  `hea.md` (approvazione, casi limite, test), `sc3000-analysis.md`
  (revisione 71).

### 8. Capacità dell'acqua: la domanda oltre la capacità riduce l'erogazione — ✅

- **Errore**: la capacità dell'acqua non entra nella popolazione né nella
  crescita (problema 8): fornitura 1.190 su domanda 2.738 e `watered` 100%.
- **Correzione**: in `simulate` (`src/game/city.ts`) `waterDemand` e
  `waterCap` si calcolano prima della crescita e della popolazione (stesse
  formule, con `ageFactor`, `wear` e `pumpEff`); la quota d'acqua per le
  zone annaffiate diventa `waterFactor = domanda > 0 ? min(1, capacità /
  domanda) : 1`, usata in `wt = wateredZones[i] ? waterFactor : 0,15` e in
  crescita (`n` × `waterFactor`); `s.watered = arrotonda(quota annaffiata ×
  waterFactor × 100)` (la riga Water mostra la copertura effettiva); il
  ticker aggiunge «Water supply is short: build pumps and towers» quando la
  fornitura è sotto il 99% e la copertura non basta (prima di «Water at X%»).
- **Verifica**: sonde — città `water8` (9 isolati R/C/I a bassa densità,
  carbone e torri dell'acqua, 120 giorni): prima della correzione una
  torre (capacità 1.195) e domanda 2.255 → popolazione 6.048, posti 9.171,
  `watered` 100%; dopo la correzione: giorno 60 fornitura 1.197/1.617 (74%),
  popolazione 4.479, posti 4.903; giorno 120 fornitura 1.195/2.230 (54%),
  popolazione **3.241**, posti 4.879, approvazione 2; con 2 torri (capacità
  1.691) popolazione 4.537 e `watered` 75%; con 3 torri (2.188) popolazione
  5.868 e `watered` 97%; con 4 torri (capacità 2.684) la popolazione torna
  a **6.048** e `watered` 100% (fornitura 2.255/2.255); con 5 torri
  (3.180) gli stessi numeri (capacità in eccesso: niente cambia); il ticker
  segnala «Water supply is short: build pumps and towers» (stato, priorità 3)
  con una torre e non con quattro; una città senza zone dense (3 isolati
  `ord5`, domanda 149 su capacità 700) non cambia.
- **Test**: 538 test motore — nuovi «acqua: la domanda oltre la capacità
  riduce popolazione e copertura annaffiata», «acqua: con capacità
  sufficiente la popolazione non cambia» e «acqua: il ticker segnala la
  fornitura corta»; la città di prova grande (`buildCity`) ha ora quattro
  torri dell'acqua (capacità 2.646 sulla domanda 2.339) e resta coperta al
  100% (popolazione 11.442).
- **Schede**: `utilities.md` (acqua, capacità, casi limite, test),
  `planning.md` (crescita e servizi), `sc3000-analysis.md` (revisione 72).

### 9. RCI: `stats.rci` aggiornato e testi dell'advisor in percentuale — ✅

- **Errore**: `stats.rci` resta [10, 0, 0] (problema 9), i testi
  dell'advisor mostrano decimali grezzi e la soglia `city.rci[0] > 60` non
  è mai vera.
- **Correzione**: in `simulate` (`src/game/city.ts`) `s.rci = [this.rci[0],
  this.rci[1], this.rci[2]]` dopo il calcolo della domanda; il valore
  iniziale di `rci` diventa `[0,1, 0, 0]` in `City`, in `blankStats` e in
  `freshCityState` (`persist.ts`), come i valori −0,4..1 della domanda; i
  testi dell'advisor passano in `src/game/advisor.ts` (dati puri, come
  `dialogText.ts`): `advisorTopics` e `advisorBriefing` mostrano
  `rciPercent(city.rci)` = `city.rci.map((v) => Math.round(v * 100)).join(' / ')`
  e la soglia della domanda residenziale forte è `city.rci[0] > 0,6`
  («Strong residential demand: zone new areas.»).
- **Verifica**: sonde — città nuova: `rci` e `stats.rci` a 0,1 / 0 / 0;
  città `rci9` (3 isolati R/C/I, carbone e torre dell'acqua): giorno 1
  0,12 / 0,09 / 0,09, giorno 2 0,39 / 0,09 / 0,09, giorno 3 0,13 / 0,10 /
  0,09, giorno 4 0,43 / 0,11 / 0,09, giorno 5 0,12 / 0,12 / 0,09, con
  `stats.rci` uguale a `city.rci` a ogni giorno; dopo il salvataggio e il
  caricamento 0,18 / 0,14 / 0,09 e il giorno dopo 0,224 / 0,149 / 0,090;
  con la domanda R a 1,0 l'advisor Planning dice «Strong residential
  demand: zone new areas.», a 0,6 e 0,59 «Land value at 60%: good
  planning.»; i testi mostrano la domanda in percentuale («RCI demand
  18 / 14 / 9»).
- **Test**: 541 test motore — nuovi «RCI: il valore iniziale è 0,1 / 0 / 0
  (scala −0,4..1)», «RCI: `stats.rci` segue `city.rci` ogni giorno e dopo
  il salvataggio» e «advisor: i testi dicono la domanda RCI in percentuale
  e la soglia 0,6» (`src/game/advisor.ts`).
- **Schede**: `ui.md` (City data, advisor, RCI), `planning.md` (domanda
  RCI), `finance.md` (RCI nel salvataggio), `sc3000-analysis.md`
  (revisione 73).

### 10. Piccole incoerenze — ✅

- **Cache dei conteggi**: `bulldoze` (`src/game/city.ts`) azzera la cache dei
  conteggi (`invalidateBuildings()`) e quella dei quartieri (`deckCache`):
  dopo l'esplosione di una centrale `countBuildings('coal')` torna **0**
  (prima 1) e i pulsanti di soccorso e `anim.ts` leggono il conteggio
  giusto; la ruspa diretta cala subito il conteggio (1 → 0) senza toccare
  quello del parco (1).
- **Avviso rifiuti**: in `simulate` (`city.ts`) il dialogo `garbage` entra in
  coda quando `this.garbage > gb.alert` (70) e non è già in coda, senza
  aspettare `dialogs.length === 0` né il multiplo di 160 giorni (resta in
  coda dietro agli altri e arriva appena si libera il posto): sonda `ten10`
  (9 isolati R/C/I, carbone e quattro torri, 80 giorni con `gift_arco` e
  `gift_fusion` in coda) → il dialogo `garbage` arriva al **giorno 54**
  (rifiuti 71%, prima mai); una sola voce in coda.
- **Test**: 543 test motore — nuovi «ruspa: i conteggi degli edifici si
  aggiornano subito (centrale esplosa)» e «rifiuti: l'avviso entra in coda
  appena i rifiuti superano la soglia, anche con altri dialoghi aperti».
- **Schede**: `ui.md` (avvisi e dialoghi, ruspa), `environment.md`
  (rifiuti), `sc3000-analysis.md` (revisione 74).

### 11. Banco di verifica del gameplay completo — ✅

- **Banco**: cinque casi motore in `tests/engine.test.ts` che costruiscono una
  città da zero con le stesse mosse della partita di verifica (`benchCity`:
  30.000 §, griglia di strade 4×4 ogni 8 tile, 4 isolati R/C/I a bassa
  densità di 2 righe, centrale a carbone con linea elettrica, due torri
  dell'acqua con tubi sotto tutte le strade, due discariche, scuola, polizia,
  vigili e parco; 548 test in tutto):
  - «gameplay: una città nuova con strade, zone, centrale, acqua, rifiuti e
    servizi cresce e resta coerente» — dopo 180 giorni: popolazione 1.176,
    corrente e acqua al 100% (fornitura = domanda), rifiuti 64% (22% stoccato
    nelle discariche), entrate 1.662 §/giorno contro 824 di uscite, tesoro
    154.732 § (= 15.230 dopo le opere da 14.770 § + 138.602 di bilanci
    giornalieri + 900 del festival di Capodanno, minimo 12.871 § al giorno 4),
    livelli massimi 2 (entro `zoneLevelCap`), nessun edificio abbandonato,
    `stats.rci` uguale a `city.rci`, nessun dialogo;
  - «gameplay: densità media e alta, ordinanze e bilancio sotto controllo» —
    densità media: livello 3 e acqua al 100%; densità alta con due parchi
    grandi: livello 4; ordinanze 13..31 a 100% contro 0% dopo 60 giorni:
    inquinamento 7 contro 11, valore 90 contro 63, aura 48 contro 30,
    traffico 30 contro 35, pulizia 55 contro 24, rifiuti 0 contro 19,
    inquinamento dell'acqua 31 contro 41, posti 1.714 contro 1.666, uscite
    1.183 contro 826, approvazione 50 contro 43, domanda C e I più alta;
    a città nuova le 19 ordinanze sono spente e il bilancio resta in attivo;
  - «gameplay: blackout, capacità dell'acqua e lotti senza terra» — blackout
    (contatore 109): popolazione 564 contro 1.176 e approvazione 40 contro
    44; una torre contro due con densità alta: fornitura 1.192 su 1.491,
    `watered` 80% contro 100%, popolazione 5.373 contro 6.720; lotto tutto
    d'acqua di Archipelago: isola, strada, zone, centrale e torre, popolazione
    dopo 60 giorni;
  - «gameplay: salvataggio e caricamento in mezzo alla partita» — giorno 90:
    `encodeCitySave` + `stateOf` → `decodeCitySave` + `applyState`: stato
    identico (popolazione 1.176, entrate 1.681, uscite 825, approvazione 43)
    e stesso giorno successivo (1.176, 1.681, 825, 43);
  - «gameplay: città di partenza su lotti veri» — 12 lotti dei quattro
    terreni × 4 piante = 48 città: `missing` vuoto e tutti gli edifici
    attesi; con Town grid 10 lotti su 12 ricevono le zone e crescono in 120
    giorni (2 lotti non hanno tile liberi per le zone).
- **Verifica**: `./tests/run.sh` verde con 548 test; sonda della partita
  completa di 400 giorni (banco + ospedale, mese che avanza ogni 4 giorni):
  popolazione 1.176, corrente e acqua al 100% (542/542), rifiuti al 100% (40%
  stoccato), entrate 1.616 contro 981 di uscite, tesoro 302.892 § (minimo
  7.229 §), approvazione 38, livelli 2, nessun edificio abbandonato;
  salvataggio a metà partita identico anche il giorno dopo.
- **Schede**: `planning.md`, `utilities.md`, `finance.md`, `environment.md`,
  `terrain.md` (riferimento ai casi del banco), `sc3000-analysis.md`
  (revisione 75); il piano si chiude con il quadro finale delle misure.

## Verifiche

A ogni punto: `npx tsc --noEmit`, `npx eslint src tests`, `./tests/run.sh`,
`npx tsc -p /tmp/scenecheck.tsconfig.json` + `scenecheck.js` (se tocca il
disegno), `run_app`, verifica dal vivo della parte toccata (pagina temporanea
con `CityGame` e un finto server, poi tolta), commit, push e e2e live 12/12.
A ogni punto si aggiornano le schede indicate e `docs/sc3000-analysis.md`
(revisione nuova); il piano si chiude con il quadro finale delle misure
(partita di verifica: popolazione, coperture, rifiuti, bilancio e
salvataggio).

## Ordine

1. Lotti senza terra: un'isola per i lotti tutti d'acqua — ✅
2. Città di partenza: edifici su terra libera e mancanti dichiarati — ✅
3. Densità media: la centrale a carbone non spegne più il quartiere — ✅
4. Ordinanze spente all'avvio — ✅
5. Ordinanze: un effetto per ognuna delle dodici mute — ✅
6. Welfare & Pensions e University Budget al posto giusto — ✅
7. Blackout con conseguenze su crescita e approvazione — ✅
8. Capacità dell'acqua: la domanda oltre la capacità riduce l'erogazione — ✅
9. RCI: `stats.rci` aggiornato e testi dell'advisor in percentuale — ✅
10. Piccole incoerenze — ✅
11. Banco di verifica del gameplay completo — ✅

## Criteri di accettazione

- Ogni problema dei dieci ha il suo caso motore (e dove serve la verifica dal
  vivo) e la scheda aggiornata; `tests/run.sh` verde.
- Sui quattro terreni predefiniti nessun lotto resta senza terra e ogni
  città di partenza posa tutti i suoi edifici o li dichiara in `missing`.
- Con la centrale a carbone le zone a densità media crescono; con parchi e
  servizi cresce la densità alta.
- Tutte le 19 ordinanze cambiano una statistica oltre a costo e incasso; a
  città nuova sono spente; il 2% delle tasse è del knob Welfare e il budget
  dell'università alza la copertura dell'università.
- Blackout e capacità dell'acqua riducono popolazione e crescita; `stats.rci`
  segue `city.rci` ogni giorno; l'avviso dei rifiuti entra in coda appena
  serve.
- Il banco di verifica del gameplay costruisce una città da zero e controlla
  lotti, strade, zone, elettricità, acqua, rifiuti, servizi, ordinanze,
  bilancio e salvataggio; nessuna regressione sui tempi e sulle chiamate del
  rendering (`drawScene` 1,40 ms, `drawAnimations` 1,40 ms, 216 verifiche
  `scenecheck.js`, e2e 12/12).



## Quadro finale delle misure

Motore dopo i punti 1–10, misure del banco del punto 11 (180 giorni) e della
partita di verifica (banco + ospedale, 400 giorni con il mese che avanza ogni
4 giorni):

| Misura | Banco 180 giorni | Partita di verifica 400 giorni |
| --- | --- | --- |
| Popolazione | 1.176 | 1.176 |
| Posti di lavoro | 1.666 | 1.666 |
| Corrente | 100%, fornitura = domanda | 100% (190/190) |
| Acqua | 100%, fornitura = domanda | 100% (542/542) |
| Rifiuti | 64% (22% stoccato) | 100% (40% stoccato) |
| Entrate / uscite | 1.662 / 824 §/giorno | 1.616 / 981 §/giorno |
| Tesoro | 154.732 § (minimo 12.871 §) | 302.892 § (minimo 7.229 §) |
| Approvazione | 38 | 38 |
| Livelli delle zone (massimo) | 2 | 2 |
| Edifici abbandonati | 0 | 0 |
| Salvataggio al giorno 90 | stato identico; giorno dopo: popolazione 1.176, entrate 1.681, uscite 825, approvazione 43 | |

Nessuna regressione: `./tests/run.sh` 548 test verdi, `npx tsc --noEmit` e
`npx eslint src tests` puliti, `uicheck.js` 8 controlli, `scenecheck.js` 216
verifiche, e2e live 12/12.
