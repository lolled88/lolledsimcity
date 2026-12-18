# Piano di analisi e sviluppo — Manuale SimCity 3000 Unlimited

Fonte: `SIMCITY3UN Manual.pdf` (226 pagine, `SC3UNpcMAN-tw`, manuale PC in inglese).
Progetto: **Metropolis 3000** (Next.js 16 App Router, React 19, motore TS puro in `src/game/`, renderer canvas in `src/components/`, Postgres Neon).

Questo piano serve a **analizzare il manuale punto per punto** e **sviluppare in sequenza** ciò che manca o è parziale, senza copiare testi, nomi, edifici o asset originali: si studiano le **regole di gioco** e si riscrivono con nomi, testi, grafica e contenuti nostri (vedi §6).

---

## 0. Metodo di lavoro (per ogni punto/WP)

Ogni punto del manuale diventa una scheda **WP** (work package) con:

1. **R — Riferimento**: capitolo e pagine del manuale (`pp. …`) e cosa descrive.
2. **A — Analisi**: si estrae la regola in una scheda tecnica in `docs/spec/` (tabella di numeri, formule, condizioni, casi limite, testi UI in inglese, nomi nostri).
3. **G — Gap**: confronto con il codice attuale (file, funzioni, campi di stato, UI) e classificazione ⬜ assente / 🟡 parziale / ✅ presente.
4. **S — Sviluppo**: modifiche mirate a motore (`src/game/`), rendering (`iso.ts`/`anim.ts`/`sprites.ts`), UI (`CityGame.tsx`/`Regions.tsx`), persistenza (`codec.ts`/`persist.ts`/`db.ts`/`api`), con formato salvataggio compatibile (versione incrementale).
5. **T — Test**: casi in `tests/engine.test.ts` (motore), `scratchpad/scenecheck.js` (rendering senza browser), `tests/e2e.mjs` (API live), più verifica visiva sul sito dopo il deploy.
6. **D — Definition of Done**: test verdi, `tsc`, `eslint`, e2e live, screenshot, commit + push (branch `main`, deploy Vercel automatico), risposta in italiano.

Legenda stato attuale: ✅ presente · 🟡 parziale · ⬜ assente.

Regole di progetto da rispettare sempre:
- Nessuna dipendenza nuova se non indispensabile; niente asset esterni; grafica procedurale.
- Tutto il testo di gioco in inglese, README/commenti in italiano.
- Salvataggi compatibili con i seed e i blob esistenti (codec v6, `CityState` con campi opzionali).
- Dopo ogni WP: test motore + scenecheck + e2e live + commit e push, con verifica visiva quando cambia la grafica.
- Un WP per volta, in ordine di dipendenza (§2), mai due WP in parallelo sullo stesso file.

---

## 1. Tracciabilità manuale → progetto (punto per punto)

| # | Sezione manuale (pagine) | Cosa descrive | Stato oggi | WP |
|---|---|---|---|---|
| 1 | Tutorial pp. 9-23; Scenario tutorials pp. 24-26 | 11 passi guidati + tutorial scenari | ✅ | WP-11 |
| 2 | Opening menu pp. 28-30; City options pp. 68-71 | Start New City: nome città, nome sindaco, difficoltà, anno iniziale, dimensione, disastri on/off, auto budget, grafica (paesaggio/alberi/edifici), edifici utente | 🟡 (solo nome e lotto da regione) | WP-01 |
| 3 | Terrain Editor pp. 30-32 | bordo mappa terra/costa, centro (fiumi/montagna/pianura/lago), rotazione, slider montagne/acqua/alberi, rigenera; micro-editing (alza/abbassa/livella/alberi/acqua superficiale/demolisci); Accept | ⬜ (solo alza/abbassa/livella/alberi in gioco) | WP-02 |
| 4 | Starter Town p. 32; Real City Terrain p. 33; Load City pp. 33, 68-71 | città pronte, terreni predefiniti, caricamento/scelta | ⬜ (load da DB una città per lotto) | WP-02 |
| 5 | Preferences pp. 35-36 | performance (zoom visibilità traffico/pedoni/animazioni), general (tips, auto go to disasters), sound | ⬜ (culling solo hardcoded) | WP-01 |
| 6 | Information Bar pp. 37-39 | nome, popolazione, fondi, data, news ticker colorato e cliccabile, velocità simulazione, RCI demand, Query Tool e finestra query | ✅ | WP-06 |
| 7 | Navigation Panel pp. 40-43 | mappa di navigazione, ruota, zoom, View City Layers (sopra/sotto/mappe dati), griglia terreno, nascondi barre | ✅ | WP-06 |
| 8 | Main Toolbar pp. 43-44 | menu/sottomenu, drop shadow blu/rosso, piazzamento click/drag, costo vivo, annulla con Shift | ✅ | WP-06 |
| 9 | Landscape pp. 44-45 | pianta alberi (riclic → sequoie/palme), crea acqua superficiale (stagni/laghi/fiumi/paludi), alza/abbassa/livella, demolizione | 🟡 (alza/abbassa/livella/alberi con costi; mancano acqua e vincoli strutture) | WP-02 |
| 10 | Zone pp. 45-49 | R/C/I leggero/medio/denso, de-zone, landfill come zona, airport e seaport come zone (misure minime, requisiti), costi e Shift | 🟡 (RCI + densità, de-zone via zone; landfill/airport/seaport sono edifici) | WP-05 |
| 11 | Build Transportation pp. 48-50 | strade, superstrade, incroci, on-ramp, ponti (causeway/sospesi), gallerie, treni + stazione, metropolitana + stazione, raccordo metro-rotaia | 🟡 (strade, rampe, ponti dritti, gallerie, treni; mancano bus, metro, on-ramp, superstrade elevate) | WP-03 |
| 12 | Build Utilities pp. 50-53 | linee elettriche, 9 centrali con anni di invenzione, tubi acqua, 3 tipi di pompe, rifiuti (recycling/inceneritore/waste-to-energy) | 🟡 (centrali, linee, tubi, torre/pompa, rifiuti; mancano regole 5/7 tile, tratamento/desalinizzazione, microonde, anni, landfill zona) | WP-04 |
| 13 | Place Civic/Special pp. 53-56 | polizia + carcere, vigili del fuoco, ospedale, scuola, college, biblioteca, museo, parchi, fontane, stagno, parco giochi, marina, zoo, parco sportivo, landmark (uno per tipo), premi | 🟡 (molti edifici ci sono; mancano carcere, college, parchi piccoli/grandi, fontana, stagno, parco giochi, marina, zoo, parco sportivo, premi separati) | WP-05 |
| 14 | Emergency pp. 56-58 | Go to disaster, sirena, dispatch polizia/pompieri/crop duster, disastri (fuoco/tornado/terremoto/tumulto/UFO/nube tossica/vortice/locuste/detriti spaziali), blocco velocità, toggle disastri | ✅ | WP-07 |
| 15 | Meet pp. 59-62 | 7 advisor (news/briefing/ordinanze), petizioni con Impact Analysis/accetta/rifiuta/dismiss, rewards & opportunities, vicini | ✅ | WP-09 |
| 16 | Neighbors pp. 62, 65; deals pp. 90 | connessioni per risorsa, contratti, finestra vicini, discuss/terminate, seaport/airport come connessioni | ✅ | WP-09 |
| 17 | Adjust & Review: snapshots pp. 63-65 | scatta (piccolo/medio/grande), didascalia, album per città, cronologia, elimina/ingrandisci | ✅ | WP-06 |
| 18 | Budget/Ordinances/Scenario status/View Data pp. 65-67 | facciate entrate/uscite, budget ottimo, prestiti, costo ordinanze, mappe dati, grafici (istruzione, salute, popolazione, elettricità) | 🟡 (budget, prestiti, ordinanze e mappe dati fatti; mancano grafici istruzione/salute/elettricità) | WP-04 / WP-06 |
| 19 | Financial Dept pp. 86-92 | Simoleons, formula tasse, budget 6 dipartimenti con ottimo, scioperi, prestiti, business/neighbor deals, finestra budget | ✅ | WP-04 |
| 20 | Transportation Dept pp. 93-96 | sistema privato/pubblico, incroci, on-ramp, ponti, gallerie, bus/treni/metro, budget manutenzione e scioperi | 🟡 | WP-03 |
| 21 | City Planning Dept pp. 97-101 | zone RCI/densità, RCI demand, land value, NIMBY, airport/seaport/landfill zone | ✅ | WP-05 |
| 22 | Environmental Dept pp. 102-105 | rifiuti, discarica, inceneritori, riciclaggio, deal rifiuti, inquinamento aria/acqua | ✅ | WP-04 |
| 23 | Public Safety Dept pp. 106-110 | polizia (distretto/radius/effetto/budget/sciopero), carceri, incendio, copertura, dispatch | ✅ | WP-07 |
| 24 | HEA Dept pp. 111-113 | salute/aspettativa di vita 59-90, istruzione EQ/decadimento adulti, aura, approvazione | ✅ | WP-05 |
| 25 | Utilities Dept pp. 114-120 | elettricità a 5 tile, linee a 5 tile, centrali e usura, blackout; acqua a 7 tile, 12 tile tra tubi, pompe, inquinamento | ✅ | WP-04 |
| 26 | Advisor Q&A pp. 121-126 | consigli strategici, FAQ | ✅ | WP-11 |
| 27 | Building Architect Plus pp. 127-154 | editor a blocchi (Construct/Paint/Detail/Props), 3 piani, 14 blocchi × 4 rotazioni, file/render | ✅ | WP-08 |
| 28 | Building Replacement pp. 72-84 | sostituzione singola/multipla, stesso tile size, Revert, Peek-a-boo, lista attiva | ✅ | WP-08 |
| 29 | Scenario Creator pp. 155-197 | script (comandi, goal/variabili/rank/testi/news/presenter), editor, libreria, preparazione | ✅ | WP-10 |
| 30 | SimCity Exchange pp. 198-200 | condividere città/scenari/edifici (upload/lista/ricerca/download) | ✅ | WP-11 |
| 31 | SimLanguage glossary pp. 201-211 | dizionario dei termini | ✅ | WP-11 |

---

## 2. Sequenza di sviluppo (ordine, dipendenze, sforzo)

| Ordine | WP | Tema | Dipende da | Effort | Rischio |
|---|---|---|---|---|---|
| 0 | **WP-00** | Fondamenta: `balance.ts`, schede `docs/spec/`, salvataggio v7, migrazioni DB | — | S | Basso |
| 1 | **WP-01** | Nuova città, opzioni e preferenze (pp. 28-36, 68-71) | WP-00 | M | Basso |
| 2 | **WP-02** | Editor del terreno e modelli città (pp. 30-33, 44-45) | WP-01 | M | Medio |
| 3 | **WP-03** | Trasporti: superstrade, bus, metro, ponti/gallerie, budget (pp. 48-50, 93-96) | WP-02 | L | Medio |
| 4 | **WP-04** | Utilities + Finanze + Ambiente (pp. 50-53, 86-92, 102-105, 114-120) | WP-03 | L | Medio |
| 5 | **WP-05** | Pianificazione, zone speciali, servizi civici e HEA (pp. 45-49, 53-56, 97-101, 111-113) | WP-04 | L | Medio |
| 6 | **WP-06** | Interfaccia SC3000: info bar, query, layer, mappe, grafici, snapshot (pp. 37-44, 63-67) | WP-05 | L | Basso |
| 7 | **WP-07** | Pubblica sicurezza ed emergenze (pp. 56-58, 106-110) | WP-05 | M | Medio |
| 8 | **WP-08** | Building Architect Plus e sostituzione edifici (pp. 72-84, 127-154) | WP-05 | XL | Alto |
| 9 | **WP-09** | Vicini, accordi, petizioni e advisor (pp. 59-62, 65, 90) | WP-05 | M | Medio |
| 10 | **WP-10** | Scenario Creator completo (pp. 155-197) | WP-05, WP-06 | XL | Alto |
| 11 | **WP-11** | Exchange, tutorial, glossario e rifiniture (pp. 9-26, 121-126, 198-211) | WP-01…WP-10 | L | Medio |

---

## 3. Dettaglio dei work package

### WP-00 — Fondamenta: costanti di bilanciamento, spec, salvataggio v7

**R** — tutto il manuale (numeri sparsi nelle pp. 86-120, 185-193).
**A** — creare `src/game/balance.ts` con tutte le costanti di gioco (costi, capacità, raggi, anni di invenzione, moltiplicatori tasse/budget) e `docs/spec/` con una scheda per dipartimento (`finance.md`, `transport.md`, `planning.md`, `environment.md`, `safety.md`, `hea.md`, `utilities.md`, `ui.md`, `architect.md`, `scenario-script.md`), ognuna con: regole del manuale, numeri nostri scelti, casi limite, test associati.
**G** — oggi i numeri sono sparsi in `city.ts`, `buildingTypes.ts`, `terrain.ts`, `scenarios.ts`; nessun modulo di bilanciamento; `CityState` ha campi opzionali ma niente `version` né `opts` (difficoltà/anno/mayor nome/preferenze).
**S** —
- `src/game/balance.ts`: esportare `BALANCE` (centrali con anno di invenzione, costi, uscita, inquinamento, usura; servizi con raggio, capacità, costo, manutenzione; trasporti con capacità e manutenzione; moltiplicatori di difficoltà; soglie RCI/land value/aura).
- `src/game/city.ts`/`buildingTypes.ts`: leggere i numeri da `BALANCE` invece che inline.
- `src/game/persist.ts`: `CityState` con `version?: number`, `opts?: CityOptionsState`, `prefs` (locale, non nel DB), campi opzionali per non rompere i salvataggi esistenti; test di round-trip.
- `src/lib/db.ts`: helper di migrazione idempotente `ADD COLUMN IF NOT EXISTS` per le nuove tabelle (exchange, snapshots, saves) previste dai WP successivi.
- `tests/engine.test.ts`: import `BALANCE`; test “tutte le centrali/servizi hanno costi e anni coerenti”; helper per gli scenari di test.
**T** — test motore (coerenza `BALANCE`, vecchi salvataggi ancora leggibili), e2e (creazione regione/città invariata).
**D** — `tsc` pulito, test verdi, e2e 4/4, nessuna regressione visiva; commit “Add balance module and versioned city options state”.
**Stato** — ✅ Fatto: `src/game/balance.ts` (BALANCE, DIFFICULTY_INFO, LOOKS, INVENTIONS, CityOptions, parseCityOptions/cleanCityOptions), `buildingTypes.ts`/`city.ts`/`ROAD_INFO` leggono da BALANCE, `CityState` v7 con `options`, invenzioni bloccate prima dell'anno, disastri casuali spegnibili, `endYear()` per Auto Budget, tono stagionale per grafica, API `POST /api/regions/[id]/cities` con `options` (400 fuori regola), `reset` che tiene le opzioni, 11 schede in `docs/spec/`, 29 test motore + test e2e `opzioni della città`.
**Dip.** — nessuna. **Effort** S.

---

### WP-01 — Nuova città, opzioni e preferenze

**R** — Opening Menu, New City Options pp. 28-30; Preferences pp. 35-36; City Options/Save/Exit pp. 68-71.
**A** — tabella opzioni:
- **City name** (max 50) e **Mayor name** (< 50): il sindaco appare in dialoghi, news ticker, snapshot e risultati scenari.
- **Difficulty** (Easy/Normal/Hard): fondi iniziali diversi (es. 50k/30k/20k §), moltiplicatore domanda/approvazione.
- **Start date** (anno, es. 1900-2100): abilita invenzioni (centrali, edifici, bonus) e cambia i costi.
- **City size**: nel nostro gioco la misura della città è il lotto della regione (1×1…3×2 settori = 256×256…768×512 tile): il wizard mostra la misura del lotto, senza contraddire il layout della regione.
- **Disasters** on/off: disattiva disastri casuali (i disastri attivati da scenario restano).
- **Auto budget**: il consulente finanziario mantiene i budget dall'anno successivo e apre la finestra solo se i fondi sono negativi.
- **Graphics preference**: look di paesaggio/alberi/edifici (tinte stagionali, specie di alberi, stile dei tetti) con anteprima; modificabile da City Options.
- **User-made buildings**: sceglie i progetti attivi (vedi WP-08).
**G** — `Regions.tsx` fonda una città solo con il nome (`cityName`), `POST /api/regions/[id]/cities` crea `freshCityState()` fisso a 30.000 § e anno 3000; niente sindaco/difficoltà/disastri/auto budget/grafica; nessun pannello Preferenze; `anim.ts` culla traffico/pedoni con soglie fisse (0.75/0.8).
**S** —
- Motore: `CityOptionsState { mayor, difficulty, startYear, disasters, autoBudget, look, terrainDraft? }` in `persist.ts`; `City` accetta opzioni (`new City(seed, sx, sy, levels, terrain, plotW, plotH, opts)`) e applica: fondi iniziali, anno iniziale, `disastersEnabled`, moltiplicatori domanda, look (colore stagioni/alberi/sprite).
- API: `POST /api/regions/[id]/cities` accetta `options` validati (difficoltà 0/1/2, anno 1800-3000 con default 3000, booleani, look 0..5 o nome, mayor 1-49; già fatto in WP-00), blob terreno opzionale base64 max N byte.
- UI: passi del wizard “Found city” in `Regions.tsx` (nome città → nome sindaco → difficoltà → anno → disastri/auto budget → look → conferma) e pannello `City options` in `CityGame.tsx` (cambio look/disastri/auto budget in gioco; salva con `Save`).
- Preferenze: `src/game/prefs.ts` con `getPrefs/savePrefs` (localStorage), schermata “Preferences” accessibile da menu `⋯`/header: Performance (traffic visible zoom, sims visible zoom, other animations, screen resolution?), General (show tips at startup, auto go to disasters), Sound (music, ambient, effects, volumi; audio procedurale WebAudio senza asset, toggle).
- Rendering: `anim.ts` legge le preferenze (soglie zoom traffico/pedoni, animazioni non essenziali) e `iso.ts`/`sprites.ts` leggono `look` per palette/alberi/tetti.
**T** — engine: difficoltà → fondi/domanda; anno iniziale → disponibilità edifici; disastri off → nessun disastro casuale in 200 giorni; auto budget → mantiene i knob a fine anno; look → palette/alberi diversi ma deterministici; round-trip salvataggio. e2e: crea regione + città con `options` e verifica `state` (fondi, anno, sindaco); opzioni non valide → 400. scenecheck: nessun crash con look diversi.
**D** — test verdi, e2e live 4/4+, screenshot del wizard e del pannello opzioni; commit + push.
**Stato** — ✅ Fatto: wizard *Found city* in 7 passi in `Regions.tsx` (nome, sindaco, difficoltà, anno con invenzioni `inventedBy`/`nextInvention`, disastri/auto budget, grafica, riepilogo) che invia `options` validate con `parseCityOptions`; pannello **City options** in `CityGame.tsx` (sindaco, difficoltà, anno solo prima dell'avvio, invenzioni, disastri, auto budget, grafica, fondi della difficoltà; *Apply options* segna da salvare); `src/game/prefs.ts` con `getPrefs`/`savePrefs`/`resetPrefs`/`cleanPrefs`/`setPrefsStore` (localStorage `m3k-prefs`, valori rotti riparati), pannello **Preferences** (zoom traffico/pedoni 50%–220%, animazioni non essenziali, consiglio all'avvio, vista sul disastro, suono con volume); `anim.ts` legge le preferenze (soglie auto/pedoni, niente nuvole/uccelli/fumo/cantieri/dirigibile con animazioni spente); audio procedurale WebAudio in `src/components/audio.ts` (musica, ambiente, effetti, clic/costruzione/avviso/errore/disastro) senza asset; scheda aggiornata in `docs/spec/city-options.md` e `docs/spec/ui.md`; 7 test motore + 2 verifiche scenecheck.
**Dip.** — WP-00. **Effort** M.

---

### WP-02 — Editor del terreno (pre-partita e in gioco) e modelli di città

**R** — Terrain Editor pp. 30-32; Starter Town pp. 32-33; Real City Terrain p. 33; Landscape pp. 44-45.
**A** — regole da estrarre: bordo mappa terra/costa (4 lati, anche penisola), centro (fiumi/montagna/pianura/lago), slider montagne/acqua/alberi, Re-generate Terrain, micro-tool (lower/raise/level/plant trees/create surface water/demolish), alberi che ricliccando diventano sequoie/palme, vincoli di modifica (non abbassare/alzare con edifici o strutture coinvolte; non demolire montagne; non livellare acqua), costo in gioco (6/6/7/12 § per tile, acqua da definire), gratis prima di fondare; modalità “Accept This Terrain”.
**G** — `terrain.ts` genera il terreno da seed/settore/clima; `city.ts` ha `editTerrain` per `raise/lower/level/tree` (blocca acqua/roccia, non blocca strade/edifici); nessun tool `water` superficiale né alberi giganti né bordo/centro mappa né editor pre-partita; `city.terrain` viene rigenerato se non salvato (`persist.ts`).
**S** —
- Motore: `TerrainOp` esteso con `'water'` (stagno/lago/fiume/palude) e `'tree'` con contatore di riclic (da `T.TREES` a `T.TREES` “maturo” o tile speciale `T.GIANT_TREE`), vincoli su strade/edifici/zone/ponti/gallerie per `raise/lower/level/water`; `City.editTerrain` aggiornato con costi da `BALANCE`; `City.terrainDraft` per modifiche pre-partita senza costo.
- Pre-partita: nel wizard “New City” un editor terrain su canvas (mini-mappa 2D del lotto, cursori montagne/acqua/alberi, bordo/centro, pulsanti Re-generate/Accept/Undo) che lavora su una bozza `City` client-side; alla fondazione, salvare subito `encodeCitySave` via `PUT /api/cities/[id]` (o inviare `data` base64 a `POST .../cities`) così il terreno modificato è persistito.
- Modelli: `src/game/starterTowns.ts` con 3-4 piante originali (griglia strade + zone + servizi iniziali) applicate come `Op[]` dopo la generazione; `src/game/terrainPresets.ts` con 4 terreni originali (arcipelago, valle, altopiano, deserto costiero) come `RegionOptions`+seed base deterministici.
- UI: tool Landscape in `CityGame.tsx` aggiunge “Water” (trascina per stagni/laghi/fiumi), indicatore costo vivo, Shift per annullare, drop shadow blu/rosso.
**T** — engine: raise/lower/level bloccati da strade/edifici/ponti; water crea stagno/lago con tile `WATER` e sand; alberi ricliccati crescono; starterTown applica ops valide e non sovrascrive il terreno; loader di città salvata con terreno modificato conserva le modifiche dopo reload; codec v7 (o v6 con ops) compatibile. scenecheck: rendering di acqua superficiale, alberi giganti, anteprima blu/rossa. e2e: crea città, modifica terreno (PUT), ricarica e verifica tile modificati.
**D** — test verdi, e2e, screenshot editor pre-partita e Landscape in gioco; commit + push.
**Stato** — ✅ Fatto: `TerrainOp` con `pond` (stagni e laghi con riva di sabbia; `water` resta la torre dell'acqua) e `T.GIANT_TREE` (albero gigante ricliccando `T.TREES`); `editTerrain` con vincoli su strade/zone/edifici/reti/spiagge e `terrainCheck` (controllo senza modifiche); ruspa che prosciuga solo l'acqua scavata (`naturalWaterAt`, cache `genWaterCache`) e abbatte alberi/alberi giganti; `terrainDraft`/`terrainRegenerate`/`applyStarterTown` gratis prima di fondare; `generateCityTerrain` con cursori rilievo/acqua/alberi, bordo `region`/`coast`/`bay`, centro `plain`/`lake`/`hills`/`river` e sale (rotte regionali intatte); `starterTowns.ts` (Hamlet, Crossroads, Town grid, Station square); `terrainPresets.ts` (Archipelago, Green valley, Highland, Coastal desert) nel wizard regione; wizard *Found city* in 8 passi con passo **Terrain** (mini-mappa, strumenti, Re-generate, Undo, città di partenza) e salvataggio immediato con `PUT /api/cities/[id]`; palette Landscape con **Water → Create water**, anteprima blu/rossa con costo vivo e Shift per annullare; rendering albero gigante e acqua; 29 test motore + 4 verifiche scenecheck; scheda `docs/spec/terrain.md`.
**Dip.** — WP-01. **Effort** M.

---

### WP-03 — Trasporti: superstrade, bus, metropolitana, ponti e gallerie

**R** — Build Transportation pp. 48-50; Transportation Department pp. 93-96.
**A** — tabella regole: tipi (street, road, avenue, highway, rail, subway, bus), capacità e costi; incroci automatici; **on-ramp** per superstrade (angolo tra superstrada e strada o superstrada e superstrada); **ponti**: causeway su breve tratto, sospeso su lungo tratto, pendenza/terra stabile ai capi, drop shadow rosso sull'acqua finché non si raggiunge la terra; **gallerie** automatiche su pendenza troppo ripida (roccia/neve), costo accettato; **bus**: fermate lungo la strada, uso se vicine, riducono traffico e inquinamento; **treni**: rotaia + stazione adiacente, passeggeri; **metropolitana**: binario sotterraneo (vista sotterranea automatica), stazione sopra/vicino al binario, raccordo metro-rotaia adiacente a entrambi; budget manutenzione: strade/usura/buche, mezzi pubblici in deterioramento, scioperi se sottofinanziato.
**G** — `city.ts` ha `ROAD_CODES` (street/avenue/highway/railtrack), `ROAD_INFO`, ponti solo su acqua (dritti), gallerie su roccia/neve, rampe via `cornerLifts`; `subway` è solo un edificio stazione; nessun binario metro (tunnel sotterraneo), nessun bus/fermata, nessun on-ramp/overpass, nessun tipo di ponte, nessuna usura/manutenzione trasporti né scioperi; `anim.ts` disegna auto e treni ma non mezzi pubblici; `City.roadStep` non conosce "strada sopraelevata".
**S** —
- Motore: `ROAD_CODES`/`ROAD_INFO` estesi (costi ponte/tunnel/on-ramp, capacità, manutenzione); nuovo layer sotterraneo `subway?: Uint8Array` (o `types` codice `subway` 54) con versione codec 7; `City.placeSubway`, `placeStation` (verifica adiacenza rotaia/metro), `placeBusStop` (verifica strada adiacente), `placeOnRamp` (angolo strada/superstrada); `ROAD_INFO` usura: età delle strade (per tile o per tratto) → capacità cala, scioperi se budget trasporti basso; mezzo pubblico: capacità di traffico ridotta in proporzione a copertura bus/metro/treni e abitanti; inquinamento da traffico ridotto dai mezzi pubblici; `editTerrain`/`pianificazione` bloccano dove passa la metro.
- Rendering: `iso.ts` disegna binari metro sotterranei (overlay underground), stazioni metro (sopra e sotto), fermate bus, on-ramp/overpass (strada sopraelevata con pilastri), tipi di ponte (causeway con piloni bassi, sospeso con torri e cavi), usura/buche su strade; `anim.ts` disegna bus, metro sui binari sotterranei (o in vista sotterranea), auto che usano le rampe.
- UI: `CityGame.tsx` palette Transport con Rail (Lay Rail, Train Station), Subway (Lay Subway Rail, Subway Station, Subway-to-Rail), Bus Stop, On-Ramp; viste sotterranee automatiche quando si sceglie metro/tubi; pannello Budget con sezione Trasporti (budget strade e mezzi pubblici con ottimo).
**T** — engine: subway station richiede binario adiacente; subway-to-rail richiede rotaia + metro; bus stop richiede strada; on-ramp solo su angolo valido; ponte sospeso oltre soglia lunghezza; tunnel automatico su discesa; capacità traffico ridotta da bus/metro; sciopero se budget basso; usura dopo anni; round-trip salvataggio. scenecheck: rendering metro sotterranea, bus, on-ramp, ponte sospeso. e2e: salvataggio con nuova rete.
**D** — test verdi, e2e, screenshot ponte sospeso/on-ramp/metro; commit + push.
**Stato** — ✅ Fatto: layer sotterraneo `subway` (codec v7, flag bit 5, RLE) con op `subwayrail` (20 §/tile), **Subway Station** che vuole un binario accanto, **Subway-to-Rail** (rotaia + binario), **Bus Stop** (150 §, vuole strada), **On-Ramp** (300 §, angolo superstrada/strada o superstrada/superstrada, anche regionale); `transitInfo` con copertura bus/metro/treni (capacita +150/+1.800/+400, auto −quota×0,5, inquinamento −quota×0,04) e sciopero sotto budget Trasporti 20 (dialogo `transport_strike`); `roadWear` (usura con anni e budget, buche `roadHoleAt`), manutenzione strade e mezzi nel budget (`k(3)`); `bridgeInfo` con causeway (≤8 tile) e sospeso (torri e cavi in `iso.ts`); sprite bus stop, raccordo, on-ramp; bus in `anim.ts`; vista sotterranea viola e anteprima; palette Transport in 5 sezioni; 23 test motore + 4 verifiche scenecheck; `docs/spec/transport.md` aggiornata.
**Dip.** — WP-02. **Effort** L.

---

### WP-04 — Utilities, finanze e ambiente

**R** — Build Utilities pp. 50-53; Utilities Dept pp. 114-120; Financial Dept pp. 86-92; Environmental Dept pp. 102-105.
**A** — regole da estrarre:
- **Elettricità**: edifici/zone entro 5 tile da un edificio alimentato sono alimentati (catena); le linee elettriche portano energia a qualsiasi distanza e irradiano 5 tile lungo il percorso; attraversano acqua/terreno, non montagna; centrali con anni di invenzione (coal 1900, oil 1900, gas 1955, nuclear 1965, wind 1980, solar 1990, microwave 2020, fusion 2050) + gift reactor; usura/blackout, esplosione se sopra capacità per mesi.
- **Acqua**: i tubi annaffiano entro 7 tile (non a catena), spaziatura consigliata ≤ 12 tile; pompe: pumping station vicino acqua dolce e alimentata, water tower ovunque, water treatment (1935) riduce inquinamento, desalinization (1960) vicino acqua salata; l'acqua non arriva a densità media/alta senza tubi; inquinamento acqua riduce efficienza pompe.
- **Rifiuti**: landfill come **zona** (capacità per tile, decomposizione lenta, non bulldozabile con rifiuti, richiede strada, cala land value); inceneritore (1920) grande capacità, molto inquinamento; waste-to-energy (2000) produce energia; riciclaggio (1970) riduce rifiuti, ordinanza Trash Presort; usura/efficienza; deal con vicini (import/export) con penale.
- **Finanze**: formula tasse = tasso × popolazione × land value × costante; 6 budget di dipartimento (police, fire, roads, mass transit, healthcare, education) con livello ottimo (marcatore azzurro), sottofinanziamento → scioperi; prestiti/obbligazioni (tasso, durata, debito massimo); business deals (casinò, prigione); finestra budget con facciate Entrate/Uscite, proiezione fine anno in nero/rosso; ordinanze con costo/entrata annuale.
- **Ambiente**: inquinamento aria (traffico, industrie, alberi/parchi/ordinanze), inquinamento acqua (industrie, impianti trattamento), grafici inquinamento/rifiuti/acqua.
**G** — `city.ts`: `siteLayers()` usa flood su zone/strade/edifici (non raggio 5/7 né catena elettrica); centrali: coal/gas/oil/nuclear/wind/solar/fusion/fusion_plant/tower (mancano microwave, water treatment, desalination); `incinerator` produce 320 power, `recycling` 14, `landfill` edificio; `KNOB_NAMES` 32 (taxes, services, subsidies, regulations; senza costo/incasso) e `simulate` usa i knob con formule sparse; nessun prestito; `garbage` stat con capacità fissa; nessuna usura/sciopero né esplosione centrali; `incinerator`/`recycling` non hanno anno; `pompa` richiede solo vicinanza acqua (non dolce/salata), `needsWater: false`.
**S** —
- Motore (`city.ts`): riscrivere `siteLayers()`: `powered` = chiusura per catena a 5 tile (BFS su edifici/zone/linee con raggio 5); `watered` = zone/edifici entro 7 tile da un tubo alimentato da una pompa; `powerRaw` separato per vista sotterranea; linee elettriche: propagazione su `wires`, non su strade; `subway` layer sotterraneo integrato con WP-03; `BUILDINGS` aggiunge microwave, desalination, treatment e `needsWater` per pompe; `ROAD_INFO`/`BALANCE` per usura centrali (`ageFactor`), blackout progressivo, esplosione oltre capacità per N mesi; `editTerrain`/`place` bloccano piazzamento su acqua salata/dolce secondo tipo; `garbage`: landfill come zona (`ZoneType` esteso o `types` codice landfill) con capacità per tile, decomposizione giornaliera, blocco bulldozer con rifiuti, land value; inceneritori/ricicli con anni di invenzione; `simulate`: incassi/uscite ordinanze (`knob` con `cost`), tassa formula con land value, prestiti (`loans` in `CityState`: importo, tasso, durata, rata mensile), proiezione fine anno, auto-budget (mantiene knob se attivo), business deals (casinò/prigione già presenti) con stipendio mensile; inquinamento aria/acqua separati e calcolo pompe/trattamento/desalinizzazione.
- Rendering: `iso.ts` disegna landfill come area (tile per tile con rifiuti che crescono), trattamento/desalinizzazione, linee elettriche a 5 tile di alone, tubi blu sotterranei (già overlay net), usura strade (già presente) e buche; `anim.ts` fumo inceneritori/centrali, uccelli, ecc.
- UI: `CityGame.tsx`: Budget window a due facciate **Income/Expenditures** con slider di reparto, marcatore optimum, sezione Loans (Richiedi/Rimborsa), proiezione fine anno (verde/rosso), Ordinances con costo/incasso annuale; scelta centrali filtrata dall'anno; tooltip con “Invention year”; indicatore rifiuti con barra capacità; pannello Utility con “Water treatment/Desalination”.
**T** — engine: catena elettrica a 5 tile; linea elettrica a 5 tile; tubo a 7 tile e non a catena; pompa dolce/salata; trattamento riduce inquinamento; usura centrale e blackout; sciopero sotto budget; prestito accredita e addebita; formula tasse con land value; landfill zona decomposizione e blocco bulldozer; inceneritore anni; riciclaggio + ordinanza; inquinamento acqua da industria → pompa meno efficiente; auto-budget. scenecheck: rendering landfill zonalo, trattamento/desalinizzazione, linee elettriche. e2e: salvataggio con loans/ordinances/garbage.
**D** — test verdi, e2e, screenshot pannello budget con prestiti e landfill; commit + push.
**Stato** — ✅ Fatto: `City.siteLayers()` riscritto con **catena elettrica a 5 tile** fra edifici, **linee elettriche** che portano corrente a qualsiasi distanza e irradiano 5 tile (le strade non conducono più), **tubi a 7 tile non a catena** (solo se alimentati da torri, pompe o dissalatori; pompe e dissalatori devono essere alimentati; le zone a densità media/alta vogliono i tubi); `isSeaWater` in `terrain.ts` (opzione `sea` del wizard) per distinguere mare e acque dolci: **pompa** solo su acqua dolce, **dissalatore** solo sul mare (1960, +2.500 di acqua); **trattamento acque** (1935) che riduce l'inquinamento dell'acqua, formula `waterPoll` con industrie/inceneritori/discariche/termovalorizzatori e efficienza di pompe e dissalatori `× (1 − inquinamento × 0,4)`; nuove centrali **Microwave Power Plant** (2020, +3.500) e **Waste-to-Energy Plant** (2000, +600, brucia rifiuti); `powerStress` con **blackout** progressivo dopo 60 giorni ed **esplosione** di una centrale dopo 120 (ricostruzione in coda, contatore azzerato); discariche con `garbageFills` (capacità 4 × 1.500 unità, prelievo 16/giorno, decomposizione 0,2%/giorno, blocco ruspa con rifiuti: *The landfill still holds garbage*) e `stats.garbageStored`; finanze: tasse `× (0,8 + valore del terreno × 0,5)`, **19 ordinanze** (knob 13..31) con costo e incasso giornalieri, **business deal** da 40 §/giorno, **prestiti** (`takeLoan`/`repayLoan`: 1.000–50.000 §, 6% annuo, 120 mesi, massimo 3, rata ≤ 25% delle entrate, rata ogni 4 giorni) e `yearProjection()`; `CityState` v7 con campi opzionali `loans`, `garbageFills`, `powerStress` validati in `applyState`/`stateOf`; sprite nuovi per trattamento, dissalazione, microonde e termovalorizzatore, alone dorato di 5 tile per le linee nella vista sotterranea; pannello **Budget & ordinances** a due facciate **Income** / **Expenditures** (proiezione di fine anno verde/rossa, tasse, sussidi, accordi, contratti, prestiti con Richiedi/Rimborsa; servizi con marcatore azzurro del livello ottimale; ordinanze con costo annuo); City data con **Landfill** (barra), **Water pollution** e avviso **Blackout**; ticker e advisor aggiornati; 15 test motore + 5 verifiche scenecheck; e2e con `loans`, `garbageFills`, `powerStress`; schede `utilities.md`, `finance.md`, `environment.md`, `ui.md` aggiornate.
**Dip.** — WP-03. **Effort** L.

---

### WP-05 — Pianificazione, servizi civici e HEA

**R** — Zone pp. 45-49; City Planning Dept pp. 97-101; Place Civic/Special pp. 53-56; HEA Dept pp. 111-113.
**A** — regole da estrarre: zone R/C/I light/medium/dense, de-zone, **landfill zone**, **airport zone** (≥ 3×5, alimentazione, acqua, strada accanto, 1915), **seaport zone** (≥ 2×6, alimentazione, acqua, strada, linea di costa, collegamento al bordo mappa); land value (fattori positivi/negativi, NIMBY, densità massima legata a land value); RCI demand; servizi: polizia, carcere, vigili del fuoco, ospedale, scuola, **college**, biblioteca, museo, parchi (piccolo/grande), fontana, stagno, parco giochi, marina, zoo, parco sportivo, landmark (uno per tipo), premi; HEA: vita media 59-90 in base alla salute, EQ istruzione per età, decadimento adulti senza biblioteche/musei, aura quartiere, approvazione, regali dei Sims.
**G** — `city.ts`: `BUILDINGS` ha police/fire/hospital/school/university/park/museum/library/theater/stadium/cathedral/plaza/tv_tower e landmark (arco/fusion/ferris/pyramid) con `coverageOf` a raggio; mancano jail, college (università fa da college), parchi piccolo/grande, fontana, stagno, parco giochi, marina, zoo, parco sportivo; `landfill/seaport/airport` edifici (non zone) con misure 2/3/4; `zoneTiles` e `levelOf` crescita con `siteOk`; `stats.health/education/aura/approval`; mancano vita media, EQ per età, decadimento, NIMBY/HIMBY, requisiti di sportello per land value; `zone growth` non dipende dal land value per densità (max dens sempre possibile).
**S** —
- Motore: tipi di zona: mantenere R/C/I e aggiungere zone speciali (`lot`/`special` in `types`: landfill 60, airport 61, seaport 62?) con dimensioni minime e requisiti di piazzamento; crescita: densità massima legata a land value (light < LV basso, dense solo LV alto) e servizi; `zoneTiles` inclusa landfill con capacità/decomposizione (WP-04); `BUILDINGS`/`types.ts`: nuove chiavi (jail, college, small_park, large_park, fountain, pond, playground, marina, zoo, sports_park); `CityStats` aggiunge `lifeExpectancy`, `eqYoung`, `eqAdult`, `eqOld`, `workforcePct`, `desirability`; `simulate`: land value con fattori (parchi, servizi, inquinamento, criminalità, NIMBY), `desire`, `aura` per quartiere (già `localValue`/aura), approvazione e regali (dialoghi); `scenarios.ts` obiettivi estesi (`clean`, `education`, `health`, `aura`).
- Rendering: `sprites.ts` sprite originali per nuovi edifici; `iso.ts` anteprima della zona airport/seaport/landfill (misura minima, shoreline, collegamento al bordo mappa); particelle/animazioni per parco giochi/zoo/marina.
- UI: palette Zones con sottomenu densità (click lungo), de-zone tool, zone airport/seaport/landfill; pannello “City Planning” con land value map (WP-06); pannello Structures & costs aggiornato con anni e requisiti.
**T** — engine: ogni nuovo edificio piazzabile con requisiti; zone airport/seaport solo su dimensioni minime, shoreline/bordo; landfill zone blocca ruspa con rifiuti; land value alza densità; vita media cresce con ospedali; EQ sale con scuole e cala senza biblioteche/musei; aura e regali; `stats` nel salvataggio. scenecheck: sprite nuovi e anteprime zone. e2e: salvataggio e ricarica.
**D** — test verdi, e2e, screenshot zone speciali e nuovi servizi; commit + push.
**Stato** — ✅ Fatto: **zone speciali** in `types[]` (codici 60..62: Landfill zone, Airport zone, Seaport zone) disegnate trascinando un rettangolo (`Op` `special`, `City.canPlaceSpecial` controlla misura minima 2×2 / 5×3 / 6×2, invenzioni — aeroporto 1915 — terreno edificabile, strada accanto e, per il porto, linea di costa con acqua collegata al bordo mappa via `waterReachesEdge`); `City.specialAreas()` raggruppa i tile 4-collegati; discarica a zona con capacità 1.500 unità per tile, prelievo 4 per tile al giorno, decomposizione 0,2% e blocco di ruspa e de-zone con rifiuti (*The landfill still holds garbage*); aeroporto e porto serviti da corrente e acqua danno 500/300 posti di lavoro, turismo o merci e inquinamento; **De-zone** (`dezone`, 1 §/tile) senza toccare strada e reti; **densità** media e alta legata al valore del quartiere (`valueAt` ≥ 0,40 e ≥ 0,50, alta con tubi); dieci **servizi civici** nuovi (Jail, College, Small Park, Large Park, Fountain, Park Pond, Playground, Marina che vuole acqua accanto, Zoo, Sports Park; codici 63..72) con sprite procedurali; **HEA**: `stats.lifeExpectancy` 59–90 (ospedali e istruzione), `eqYoung`/`eqAdult`/`eqOld` con decadimento senza biblioteche/musei, `workforcePct`, `desirability`, NIMBY nel valore del terreno e nel quartiere (carcere, discariche, aeroporto, porto), parchi ponderati, carcere che abbassa la criminalità, regalo `gift_cash` con aura ≥ 60; obiettivi scenario `education`/`health`/`aura` con tre scenari nuovi; rendering di discarica, pista dell'aeroporto e banchina del porto; palette Zones con Special zones e De-zone, City data con vite e EQ, anteprima blu/rossa del rettangolo; 14 test motore + 7 verifiche scenecheck + test e2e dedicato; schede `planning.md`, `hea.md`, `safety.md`, `ui.md` aggiornate.
**Dip.** — WP-04. **Effort** L.

---

### WP-06 — Interfaccia stile SC3000: info bar, query, layer, mappe, grafici, snapshot

**R** — Information Bar pp. 37-40 (incluso Query Tool); Navigation Panel/View City Layers pp. 40-43; Main Toolbar pp. 43-44; Adjust & Review snapshots pp. 63-65; View Data pp. 66-67.
**A** — regole da estrarre:
- **News Ticker**: 4 colori (arancione = informazione, verde sottolineato = advisor/petitioner cliccabile, giallo = stato/pausa, rosso sottolineato = emergenza cliccabile che centra la vista); priorità; max ripetizioni (scenario).
- **Query Tool/Window**: nome, dati edificio (capacità, uso, energia/acqua, valore, densità), stato abbandonato con motivo, “Make Historical” (protezione da demolizione, può comunque andare in abbandono), “Replace” verso custom (WP-08).
- **View City Layers**: Above ground (transportation, power lines, flora, zoned buildings, other buildings, zones), Underground (subways, water pipes), City Data Views (Aura, Crime, Density, Electric Power, Flammability, Land Value, Pollution, Traffic), Apply, Default View, Terrain Grid, Checkmark; **Use As Map** per la mini-mappa.
- **Snapshots**: piccolo/medio/grande, cursore, Spazio per cambiare misura, click per scattare, didascalia, album per città, cronologia, elimina, + ingrandisci, salva.
- **Hide toolbars**: toggle barre; hotkey visibili.
- **Main toolbar**: drop shadow blu/rosso, costo vivo, annulla con Shift.
**G** — `CityGame.tsx`: info bar con Pop/volume/data/RCI ma niente news ticker scorrevole colorato; `queryTile`/`describeTile` pannello laterale (non finestra), senza storico/motivo abbandono/replace; overlay solo `none/pol/lv/tr/rci/rciR/rciC/rciI/aura/net` (mancano crime, density, power, flammability, water, zones); nessun toggle layer, nessun “use as map”, nessuna griglia terreno oltre `G`; nessuno snapshot; nessun hide bars; annullamento drag con Shift assente.
**S** —
- `GridSnapshot`/`City.overlay` esteso con new maps (crime, density, power, flammability, water, zones) calcolate in `city.overlayData()` (nuovo metodo) e salvate nel `GridSnapshot` (retrocompatibile con campi opzionali).
- UI: barra inferiore con ticker scorrevole e classi colore (`newsTicker` in `city.ts`/`CityGame`), click su verde/rosso apre Meet o centra il disastro; pannello “View City Layers” con checkbox/radio e Apply; “Use As Map” imposta la mappa di navigazione (`miniMap` layer); “Hide toolbars” (nasconde barre, icona per ripristinare); pannello snapshot: modalità scatto con dimensioni, cattura canvas (`toDataURL`), album persistito in DB (`snapshots` table: id, city_id, user_id, data bytea, caption, created_at, size) o locale se offline, vista cronologica con descrizione e zoom; “Terrain Grid” toggle (già tasto G).
- Rendering: `iso.ts` overlay nuovi colori (crime rosso, density blu, power blu/bianco, flammability rosso, water blu, zones colori zona), mini-map con layer scelto.
- Motore: `describeTile`/`queryDetails(city,row,col)` ampliato; `City.overlays` per mappe; `ticker` priority/colors.
**T** — engine: nuovi overlay presenti e non NaN; query details (capacità, uso, abbandono); ticker priorità/colore; storico; salvataggio snapshot/city state. scenecheck: overlay nuovi disegnati. e2e: upload/lista/eliminazione snapshot (nuova route `api/cities/[id]/snapshots`).
**D** — test verdi, e2e, screenshot info bar/layer/snapshot; commit + push.
**Stato** — ✅ Fatto: **news ticker** scorrevole (`ticker-track`) in quattro colori con `City.newsTicker(paused)` (priorità: emergenza 4 — disastro attivo o `disaster_*`, blackout, rifiuti, acqua, sciopero —, stato 3 — pausa o servizi sotto il 60% con zone —, advisor 2, informazione 1), clic che centra la vista o apre il dialogo; **finestra Query** con `City.queryDetails(row,col)` (terreno, zona, zona speciale, strada, edificio con capacità/uso/anno/età, reti, giorni dall'ultima crescita), pulsanti **Make Historical** (`City.makeHistorical`, la ruspa rifiuta: *Historical buildings cannot be demolished*) e **Replace…** (apre l'Architect, WP-08 completa); **abbandono**: edificio senza corrente o acqua per 45 giorni (`No power`/`No water`, niente posti di lavoro, si riprende se servito, crollo dopo 90 giorni anche se storico) salvato in `CityState.historical`/`abandoned`; **mappe dati**: `City.overlayData()` (alias `dataGrid()`) con sei mappe nuove 64×64 (`crime`, `dens`, `power`, `flam`, `water`, `zones`) in `GridSnapshot` (campi opzionali) e colori in `iso.ts`; pannello **View City Layers** (layer sopra/sotto terra, mappe dati, Terrain Grid, Use as mini-map con `overlaySwatch`, Default View, Apply) con `viewLayers` rispettati da `drawScene`; **snapshot album** (small/medium/large 480/800/1200 px, didascalia, `toDataURL` JPEG 0,72, cronologia, zoom, elimina, ripiego `localStorage`) con tabella `snapshots` e route `api/cities/[id]/snapshots` (GET/POST) e `[snapId]` (DELETE); **Hide UI** con pulsante Show UI; 8 test motore + 3 verifiche scenecheck + test e2e snapshot; scheda `ui.md` aggiornata.
**Dip.** — WP-05. **Effort** L.

---

### WP-07 — Pubblica sicurezza ed emergenze

**R** — Emergency pp. 56-58; Public Safety Dept pp. 106-110; Police/Jail/Fire pp. 54; Disasters.
**A** — regole: distretto di polizia (raggio funzione del budget, efficacia decrescente con distanza, additiva in sovrapposizione), carceri (se poche, i criminali tornano liberi), dispatch (unità = stazioni + 1, sempre ≥ 1, pylon blu), incendio (copertura, efficacia, propagazione/flammabilità, firebreak, dispatch rosso); disastri: fire, tornado, earthquake, riot, UFO, toxic cloud/meltdown, whirlpool, plague of locusts, space junk; sirena (false allarmi); crop duster (max 3 per locuste); blocco velocità in disastro; disastri off; edifici storici protetti dal fuoco.
**G** — `city.ts`: `coverageOf` a raggio da edifici; `crime`/`fire` non hanno distretto/efficacia/sovrapposizione additiva né scioperi; `dispatch(kind)` con costi 800/600/900 e decremento giorni; `disaster(kind)` con 6 tipi; nessun jail; nessun incendio persistente con propagazione; nessuna sirena/crop duster; `activeDisaster` con giorni; `dialogs` con `disaster_*`.
**S** —
- Motore: `City` con `precincts` polizia/fuoco (raggio = base × budget, efficacia = f(distanza, budget), sovrapposizione additiva), `criminals`/jail; `fire` persistente su tile (y) con probabilità da `flammability` (industria, rifiuti, densità), propagazione ai vicini, estinzione automatica se coperto, firebreak via bulldoze; dispatch: unità = stazioni + 1, costo e riduzione giorni; `disaster` tipi mancanti (toxic cloud, whirlpool, locusts, space junk) con effetti su edifici/zone/terreni; `warningSiren` con false alarm; `cropDust` max 3; `disastersEnabled`; blocco velocità in `CityGame` quando `activeDisaster`.
- Rendering (`iso.ts`/`anim.ts`): fiamme animate, fumo, idranti; recinzione/distruzione; pylon polizia/fuoco; nube tossica/vortice/locuste/detriti; sirena (onda sonora); aereo crop duster con spruzzo.
- UI: palette Emergency con Go to Disaster, Warning Siren, Dispatch Police/Fire/Crop Dusters (costo), Start Disaster (selettore tipo), Toggle disastri in City Options; Budget con Police/Fire budgets (optimum, sciopero); Structures & costs per jail.
**T** — engine: raggio distretto cresce col budget; efficacia additiva; carceri; sciopero; dispatch (n+1); incendio si propaga/estingue; firebreak; disastri nuovi e toggle; siren/crop dusters; blocco velocità. scenecheck: rendering fiamme/fumo/nube/pylon. e2e: salvataggio stato disastri.
**D** — test verdi, e2e, screenshot incendio e disastro; commit + push.
**Dip.** — WP-05. **Effort** M.
**Stato** — ✅ Fatto: `BALANCE.rules.safety` (distretti polizia/pompieri con raggio 20 + 14 × budget, efficacia 0,5 + 0,5 × budget, sciopero sotto 20; propagazione 0,4 × infiammabilità e 8 giorni di fiamme; carceri 0,02 criminali per abitante e ritorno 0,25; sirena 2 giorni; crop duster 3 × 1.200 §, raggio 12, protezione 0,85, 3 giorni; disastri nuovi con raggio e giorni) e `BALANCE.rules.dispatch` a 1 giorno per unità; `City.serviceEfficacy`/`serviceAverage`/`serviceStrike` (sovrapposizione additiva, calo con la distanza, 0 in sciopero) e criminalità con polizia, budget e carceri (`jailStatus`: posti 500 per carcere, chi non trova posto torna libero e riduce l'effetto); incendi persistenti `fires` (infiammabilità per terreno e uso, edifici storici 0, propagazione ai 4 vicini con `hash2i`, spegnimento da soli o con i vigili, crollo dell'edificio bruciato in coda di ricostruzione, tagliafuoco con la ruspa a 2 §); `dispatch` con unità = stazioni + 1, costi 800/600/900 § e giorni tolti a incendi e disastri (polizia anche per detriti spaziali); `disaster` esteso ai 10 tipi (fuoco a focolai, vortice solo su porti e marine, locuste che mangiano le zone tranne i campi irrorati, nube tossica e detriti che si spostano); `siren`/`sirenActive` (falso allarme −1 approvazione), `cropDuster`/`sprayedAt`, dialoghi `disaster_toxic`/`disaster_whirlpool`/`disaster_locusts`/`disaster_junk`/`police_strike`/`fire_strike` in `DIALOG_KINDS`, ticker e `CityStats.fires`/`criminals`; rendering in `iso.ts` (fiamme, fumo e giorni rimasti, onde della sirena, nube tossica, vortice, sciame con aereo irroratore, detriti con scia, velo dei campi trattati) e suono `siren` in `audio.ts`; palette **Emergency** in `CityGame.tsx` (Go to Disaster, Warning Siren, Fire/Police/Rescue, Crop Dusters, Start Disaster), velocità bloccata a 1 durante un disastro, City data con **Fires** e **Criminals in jail**, avviso di sciopero e nota nel Budget; 11 test motore + 3 verifiche scenecheck + test e2e dedicato; scheda `safety.md` e `ui.md` aggiornate.

---

### WP-08 — Building Architect Plus e sostituzione edifici

**R** — Building Architect Plus pp. 127-154 (tutorial pp. 129-138, reference pp. 139-154); Building Replacement pp. 72-84.
**A** — regole: workspace in 5 modalità (Construct, Paint, Detail, Props, File Options & Exit), 4 aree (workspace, toolbar, palette, navigation panel); Construct: 3 piani di edit (Left, Right, Bottom), 14 tipi di blocco × 4 rotazioni, strumenti Single Block/Line/Plane, block selection/highlight, plane widget colorati; Paint: Fill (contiguo), Paintbrush (singolo/trascina), palette texture/tinte; Detail: decal per categoria (finestre, porte, cornici, …), applicazione ritagliata; Props: posizionamento su blocchi; Edit tools (copia/incolla/ruota/elimina/undo); File: New Building (tile size), Save/Save As (nome architetto, descrizione), Load, Render to Building List (controlli), Exit; Replacement: Query → Replace (tutte le istanze), finestra replacement con lista filtrata per tile size, preview/descrizione, Replace/Revert/Peek-a-boo; sostituzione multipla via City Options “User-Made Buildings” (lista attiva, look in, replace/revert); selezione in New City Options.
**G** — `city.ts`: `CustomBuilding` è un modello piatto (nome, size 1-3, height, color, accent, cost, upkeep, jobs, power, water, pollution, landmark), `getCustomBuildingSprite` genera uno sprite procedurale, max 10 progetti, condivisione `M3K1-B-…`; niente editor a blocchi, paint/detail/props, file/render, sostituzione per tile size, sostituzione automatica, revert, peek-a-boo, lista attiva pre-città.
**S** —
- Nuovo formato progetto: `BuildingDesign` (size 1..4, layers per piano: blocchi/rotazioni/materiali, paints, decals, props, metadati architetto/descrizione, nome) serializzato in JSON compatto e codificato in `M3K1-B2-…`; `CustomBuilding` retrocompatibile (i progetti vecchi restano leggibili come design 1 blocco colorato).
- Editor UI (`src/components/Architect.tsx` nuovo componente): griglia 2.5D con 3 piani (Left/Right/Bottom), palette 14 blocchi × 4 rotazioni, strumenti Single/Line/Plane, Paint fill/pennello con texture procedurali, Detail decal originali, Props (alberi/auto/lampioni), copy/paste/rotate/undo, navigazione, Salva/Carica/Nuovo/Render; rendering sprite del design via `sprites.ts` (blocchi + paint + decal + props → cache sprite, usato da `iso.ts`).
- Sostituzione: `City` con `replacements: Map<number, number>` (tipo edificio → custom id) e `activeCustom: number[]`; Query → Replace apre finestra con lista filtrata per tile size (dimensione uguale), Replace/Revert/Peek-a-boo; City Options “User-Made Buildings” per sostituzione multipla (per chiave/tipo) e lista attiva pre-città; salvataggio in `CityState`.
- Persistenza: `CustomBuilding` design in `CityState.customBuildings` (già); per lista globale utente: futura tabella `designs` (WP-11); DB salvataggio progetti nel blob di stato.
**T** — engine: round-trip design, sprite generato, piazzamento con footprint, sostituzione singola/multipla stesso tile size (4×4 solo con 4×4), revert, peek-a-boo flag, condivisione/import validato. scenecheck: sprite del design disegnato, sostituzione visibile. e2e: salva/ricarica progetto e sostituzione.
**D** — test verdi, e2e, screenshot editor e sostituzione; commit + push.
**Dip.** — WP-05. **Effort** XL (spezzare in 3 sotto-commit: modello+render, editor UI, sostituzione).
**Stato** — ✅ Fatto: `src/game/design.ts` con `BuildingDesign` (footprint 1..4, 6 livelli, 3 piani Bottom/Left/Right, 14 materiali `DESIGN_MATERIALS` × 4 rotazioni, 6 decal `DESIGN_DECALS`, 5 props `DESIGN_PROPS`, limiti 192/48/16) e helper puri (`withBlock`, `withBlockLine`, `paintBlocks`, `withDecal`, `withProp`, `rotateDesign`, `resizeDesign`, `cleanDesign`, `designKey`); `CustomBuilding` con `architect`, `desc`, `design` (1..4 con design, 1..3 senza, colori dal materiale principale), `replaceCustomBuilding` (Load + Save), `removeCustomBuilding` che pulisce anche sostituzioni e lista attiva; codice di condivisione `M3K1-B2-…` (con `M3K1-B-…` ancora letto); `sprites.ts` con `getDesignSprite` (blocchi come scatole isometriche con 4 texture di rotazione, decal, props, torre semplice senza blocchi, cache separata) e `iso.ts` con `customSprite`, sostituzioni visibili e `peekReplacements` (Peek-a-boo); `City.replacements`/`activeCustom` con `replacementFor`, `replaceBuilding` (stessa misura), `revertReplacement`, `replaceAllOfSize`, `revertAllReplacements`, `setActiveCustom`, `activateAllCustom`, `queryDetails().building.replacement`; `CityState.replacements`/`activeCustom` validati al caricamento; nuovo `src/components/Architect.tsx` (anteprima 2.5D, piani, livelli 1–6, strumenti Single/Line/Plane/Paint/Detail/Props/Erase, palette 14 materiali × 4 rotazioni, riempi/pennello, Undo 30 passi, Rotate 90°, Copy/Paste, New, Load, Save, Save as new, Copy design code, lista salvati con Edit/Copy/Place/Remove) montato nel modale 🏗️ Architect di `CityGame.tsx` con i codici di condivisione; finestra **Replace** dalla Query (progetti della stessa misura, Replace, All n×n, Revert, Peek-a-boo), sezione **User-Made Buildings** in City Options e riga `Replaced by` nella Query; 7 test motore + 3 verifiche scenecheck + test e2e dedicato; schede `architect.md` e `ui.md` aggiornate.

---

### WP-09 — Vicini, accordi, petizioni e advisor

**R** — Neighbors pp. 62, 65; Deals p. 90; Meet/Advisors/Petitioners pp. 59-62; Environmental garbage deals pp. 102-105; Utilities neighbor deals pp. 114-120.
**A** — regole: connessione per risorsa (energia → linea elettrica; acqua → tubo; rifiuti → strada/superstrada/rotaia/porto), seaport/airport sono connessioni per tutti (porto richiede collegamento dal bordo mappa); condizioni per proporre deal (eccesso/carenza), aggiornamento periodico termini; finestra Neighbors (popolazione, nome, posizione, deal attivi), Meet With Neighbor, Discuss Deal/terminate con penale; petizioni con Impact Analysis (7 advisor) e accetta/rifiuta/dismiss; rewards & opportunities finestra con descrizione; news topics/briefing/ordinanze per advisor.
**G** — `city.ts`: `CityConnection` (dir/kind/tiles), `receiveConnection`, `deals` (power/water/garbage buy/sell con importi fissi), `contracts` (sell/buy 2 anni, max 6, penale 300), `connect`, `cancelDeal`, `signDeal`; `CityGame` Budget panel ha buy/sell power/water/garbage + business deals con i vicini; `dialogs` (gift, offer, casino, prison, petition, deal_renegotiate, garbage); advisor text sintetico; mancano: requisiti connessione per risorsa, seaport/airport come connessioni, Neighbors window (popolazione/nome/posizione), Meet with Neighbor, Discuss Deal, Impact Analysis, Dismiss Petitioner, Rewards & Opportunities window, news topics/briefings/ordinanze per advisor.
**S** —
- Motore: `City.connectionFor(resource)` verifica connessione al bordo (wire per power, pipe per water, road/highway/rail/seaport per garbage; seaport/airport connessione globale se collegati al bordo); `City.dealTerms(resource, neighbor)` calcola prezzo/quantità in base a surplus/carenza e aggiorna ogni N giorni; `City.signDeal` richiede connessione; `terminationFee` in `BALANCE`; `impactAnalysis(dialog)` restituisce stime per i 7 advisor; `dismissPetitioner`; `rewards` (lista premi disponibili con descrizione) e `City.pendingRewards`.
- API: `GET /api/cities/[id]` neighbors con connessioni per risorsa e stato; `POST /api/cities/[id]/deals` opzionale per firmare/chiudere deal validati; condivisione vicini via DB (`neighbors` calcolati come oggi).
- UI: finestra “Neighbors” (lista con popolazione/nome/posizione, deal attivi, Meet with Neighbor, Discuss Deal/Terminate con costo), “Meet” con 3 tab (News Topics, Briefings, Ordinances) per ogni advisor, sezione Petitioners con Impact Analysis/Accept/Reject/Dismiss, finestra Rewards & Opportunities nel menu Civic/Special, news ticker con voci advisor ordinarie/brevi.
**T** — engine: deal power richiede wire, water pipe, garbage strada/rotaia/porto; seaport collega tutti; penale; Impact Analysis; petizione accetta/rifiuta; rewards. e2e: deal via API con connessione presente/assente.
**D** — test verdi, e2e, screenshot finestra Neighbors e Meet; commit + push.
**Dip.** — WP-05. **Effort** M.
**Stato** — ✅ Fatto: `src/game/neighbors.ts` (regole pure: `DEAL_CONNECTION` energia → linea, acqua → tubo, rifiuti → strada; `hasConnection` con porto/aeroporto globale; `dealTermsFrom` con eccedenza/carenza, quota del vicino 0,5, tetti 240/220, rifiuti sotto 50% e sopra 70%, aggiornamento ogni 30 giorni); `City.connectionFor`, `activePort` (porto o aeroporto servito con cache per giorno), `dealTerms`, `signDeal` che ora richiede il collegamento, `cancelDeal` con penale 300 §, `dismissPetitioner`, `rewards()` (9 voci), `impactAnalysis()` (7 advisor con before/after/Δ e testo), `advisorTip()` e voce breve nel ticker; `GET /api/cities/[id]` con `connections` e `deals` per vicino e nuova `POST /api/cities/[id]/deals` (sell/buy/terminate con validazione di collegamento, vicinato di bordo, massimo 6 contratti e penale); finestra **🤝 Neighbors** (collegamenti, termini, Sell/Buy/Terminate, Meet with neighbor), **🤝 Meet** con 7 advisor e tre schede News Topics / Briefings / Ordinances, **📊 Impact Analysis** e **Dismiss** nel dialogo, finestra **🏆 Rewards & opportunities** in City data, messaggi di collegamento mancante nel Budget; 5 test motore + test e2e «vicini e accordi: deal via API»; schede `neighbors.md`, `finance.md` e `ui.md` aggiornate.

---

### WP-10 — Scenario Creator completo

**R** — Scenario Creator tutorial pp. 157-169; reference pp. 170-197 (Opening/New Scenario pp. 171-174; Script Editor pp. 175-177; Manager pp. 178-185; Comandi pp. 185-193; preparazione pp. 193; FAQ pp. 195-197).
**A** — regole: scenario = nome, presentatore (advisor o petitioner), città di partenza, script (Main, Add Goals, Add Ranks + script utente), editor con: codice, menu script, comandi, descrizione, argomenti, giorni/ore/minuti, goal, news ticker, variabili, rank, dialog text, presentatori, opzioni (allineamento, errori, sintassi), checkmark; manager: Goal (nome, aggiungi all'avvio, commenti, testo, inserisci variabile, rimuovi), News Ticker (colore, priorità Critical/Notable/Trivial, max ripetizioni, testo), Variable (nome, commenti, testo, rimuovi), Rank (nome, testo, commenti), Dialog Text (testo, presentatore), Presenters; comandi: aritmetica (Add/Subtract/Multiply/Divide/Increment/Decrement/Compute Percentage/Generate Random Number/Set Variable/Assign), logica (If/IfElse/And/EndAnd/Or/EndOr/Begin Block/End Block/Equal/Greater Than/Not Equal/All Goals Met), goal (Add Goal/Mark Goal Status/Goal Status Is), dati città (Get Aura, Get Crime, Get Land Value, Get Months Elapsed, Get Pollution (air/water/garbage), Get Population, Get RCI Tax Rates, Get Surplus Power/Water, Get Total Debt, Get Traffic Density, Get Funds Available, Get Current Date), strutture (Count Generic/Specific, Near, Unpowered/Unwatered), vicini (Business Deal Status Is, Neighbor Connection/Deal Status Is, Enable/Disable Neighbor Deal, Enable/Disable Business Deals, Offer Business Deal), ordinanze (Ordinance Status Is), disastri (Start an Earthquake/Fire/Tornado/UFO/Locusts/Space Junk/Toxic Cloud/Whirlpool/Riot, Enable Disable Disasters, Dispatch Crop Dusters?), presentazione (Make Dialog Text, Pop Up Message, Show a Newsticker, Move And Zoom City View, Play Sound, Set Scenario Speed), esiti (Set Results Dialog, End Scenario, Offer Reward); preparazione per il caricamento (salva città + scenario, libreria); FAQ su variabili e script.
**G** — `scenarios.ts`: `ScenarioDef` semplice (id, name, brief, goal tra 6, target, months, reward, medal); 6 scenari; `CityState.scenario.custom`; `CityGame` Scenario panel (scegli scenario, avvia, abbandona, crea scenario personalizzato con goal/target/mesi/medaglia/premio, copia/importa codice `M3K1-S-…`). Mancano: script a comandi, goal multipli, condizioni, variabili, rank, testi dialog, news ticker, presentatori, disastri programmati, eventi a tempo, risultati, libreria e import/export preparato.
**S** —
- Nuovo modulo `src/game/scenarioScript.ts`: tipo `ScenarioScript` (script list, istruzioni tipizzate, validazione statica, compilazione in bytecode/JSON, esecuzione su `ScenarioContext` con stats città, variabili, save/load in `CityState.scenario`), parser/serializer compatto e `M3K1-S2-…`; aggiungere campi opzionali a `CityState.scenario`.
- Nuovo `src/game/scenarioRuntime.ts`: esecuzione giornaliera/mensile: trigger `Repeat Regular`, esecuzione script Main/Add Goals/Add Ranks, condizioni (If/And/Or/Block), eventi a tempo (giorni/ore/minuti), disastri programmati, `Set Scenario Speed`, `Move And Zoom City View` (callback UI), `Offer Reward`/`Offer Business Deal`, `End Scenario` con rank → `resultsDialog`.
- Nuovo `ScenarioDef` esteso (compatibile con i 6 esistenti: un `scenarioDef` semplice si converte in script base con un goal); libreria `SCENARIOS` con altri 6 scenari originali + “Roadless Paradise”-like originale.
- UI: `src/components/ScenarioCreator.tsx` con Overview, Script Editor (menu script, comandi, argomenti, giorni/ore/minuti, errori/sintassi), manager (Goals, News Tickers con color/priority/max repeat, Variables, Ranks, Dialog Text, Presenters, Options), libreria, import/export codice, “Prepara per il caricamento” (salva scenario + città di partenza).
- API: `POST /api/cities/[id]/scenario` o `PUT state` esistente; condivisione con codice; futuro DB `scenarios` in WP-11.
**T** — engine: validazione script (comando sconosciuto, argomenti mancanti, tipi), esecuzione (goal aggiunto a metà partita, variabili, condizione If, rank, disastro a tempo, reward, results dialog), round-trip `M3K1-S2`, conversione vecchi `M3K1-S`, determinismo; scenecheck non coinvolto; e2e: salva/ricarica scenario script nella città.
**D** — test verdi, e2e, screenshot Scenario Creator con script e risultati; commit + push (spezzare: motore script, runtime, UI, libreria/condivisione).
**Dip.** — WP-05, WP-06. **Effort** XL.

**Stato** — ✅ Fatto: `src/game/scenarioScript.ts` (ScenarioScript, ScriptOp con 25 comandi, ScriptCond con all/any/not/goal/allGoals, 30 sorgenti `DATA_SOURCES`, `SCRIPT_LIMITS`, `validateScenarioScript` con errori per percorso, `describeScript`, `SCRIPT_TEMPLATES`, `appendOp`/`removeOpAt`, manager `scriptGoals`/`scriptTickers`/`scriptVariables`/`scriptRanks`/`scriptDialogs`) e `src/game/scenarioRuntime.ts` (`ScenarioRuntimeState`, `freshRuntime`/`cleanRuntime`, `ScenarioContext`, `ScenarioRuntime` con `start`/`tick`/`allGoalsMet`, eventi `after`, `rand` deterministico); `City` collega il runtime (`startScenario`, `startCustomScenario`, `startLibraryScenario`, `stopScenario`, `takeScenarioRequests`, `scenarioData` con 30 sorgenti, `scenarioInfo` con goal e risultati, `simulate` con premio e dialoghi, `newsTicker` con il ticker dello script); sette scenari pronti con script (`floodalert`, `powercrunch`, `greenhorizon`, `tidytown`, `growthspurt`, `quietstreets`, `parkparadise`) e `cleanScenarioDef`; libreria della città (`scenarioLibrary`, max 8, `saveScenarioToLibrary`/`removeScenarioFromLibrary`) e stato salvato (`scenarioRuntime`, `scenarioLibrary`, `scenario.custom` con script/presentatore/risultati); codici `M3K1-S2-…`; `src/components/ScenarioCreator.tsx` (Overview, Script Editor, Managers, Library, Share code, Save to library, Start scenario) e `CityGame` (pulsante ✎ Scenario Creator, Your scenarios, goal e risultati, dialogo dello script, richieste velocità/vista/suono); 38 test motore, test e2e dedicato, scenecheck, schede `scenario-script.md` e `ui.md` aggiornate.

---

### WP-11 — SimCity Exchange, tutorial, glossario e rifiniture

**R** — SimCity Exchange pp. 198-200; SimLanguage glossary pp. 201-211; Advisor Q&A pp. 121-126; Tutorial pp. 9-23; Scenario tutorials pp. 24-26.
**A** — regole: Exchange = condividere città, scenari, edifici (registrazione, upload, elenco file, ricerca, download); tutorial = 11 passi (launch/load, select area, roads, zoning RCI, power, city life, water & garbage, protecting cities, finances, data maps/charts/graphs, disaster) + tutorial scenari; glossario = termini (Simoleons, RCI, Aura, Land Value, NIMBY, EQ, Life Expectancy, Precinct, Flammability, Desirability, ecc.) con nostre definizioni originali; FAQ strategiche.
**G** — `share.ts` codici `M3K1-B-…`/`M3K1-S-…`; niente Exchange (liste/upload/download), niente tutorial, niente glossario/help, niente FAQ.
**S** —
- DB/API: nuove tabelle `designs`, `scenarios_share`, `cities_share` (id, user_id, name, kind, payload bytea/json, visibility, downloads, created_at) con indici e limiti; API `/api/exchange` (lista con ricerca/pagina), `/api/exchange/[id]` (download), `POST /api/exchange` (upload validato con `decodeShare`/`decodeCity`), moderazione/rimozione (solo proprietario), rate limit; privacy: di default privato, pubblicare solo su richiesta esplicita.
- UI: nuova finestra “Exchange” in `CityGame.tsx`/`Workspace.tsx` (tab Città/Scenari/Edifici, upload del proprio contenuto, ricerca, download con import, contatore download); caricamento città condivisa come città? le città condivise si importano come scenari/città di partenza in un lotto? decidere: una città condivisa si importa solo come scenario/terreno (non nel DB regioni per privacy), oppure come città in una regione dell'utente (nuova rotta `POST /api/regions/[id]/cities/import`); definire nel WP.
- Tutorial in-game: overlay `src/components/Tutorial.tsx` con 11 passi guidati che evidenziano i controlli reali (evidenzia pulsante, testo, “Next/Skip”), stato in localStorage/prefs, tutorial scenari come scenari guidati con obiettivi script; “Show tips at startup” (WP-01).
- Glossario/FAQ: `docs`/pagina `/glossary` o pannello “Help” con termini (nostri testi) e FAQ; ricerca; link contestuali.
**T** — engine: validazione Exchange payload, import round-trip; e2e: upload/lista/download/delete contenuto Exchange, tutorial flag non rompe salvataggi; verifica accessibilità/hotkey.
**D** — test verdi, e2e, screenshot Exchange/tutorial/glossario; commit + push.
**Dip.** — WP-01…WP-10. **Effort** L.

**Stato** — ✅ Fatto: `src/game/exchange.ts` (EXCHANGE_LIMITS, validateExchangeUpload, cleanExchangeQuery, likePattern, cleanSharedCityState, buildCityShare, cityShareSize) e `src/game/customBuilding.ts` (cleanCustomBuilding condiviso con City); tabella `exchange` in `db.ts` (payload, summary, downloads, indici); API `GET/POST /api/exchange`, `GET/DELETE /api/exchange/[id]`, `POST /api/regions/[id]/cities/import`; `src/components/Exchange.tsx` (Città/Scenari/Edifici, ricerca, pagine, upload, download con import o codice, contatore, Delete) in `CityGame.tsx` e `Workspace.tsx`; tutorial: `src/game/tutorial.ts` (11 passi, stato nel browser `m3k-tutorial-v1`, First Steps) e `src/components/Tutorial.tsx` (evidenzia i controlli con `data-tut`, Back/Next/Skip, Try First Steps) con apertura automatica alla prima città; scenario guidato `firststeps` in `scenarios.ts`; `src/game/glossary.ts` (36 termini, 17 FAQ, 14 advisor Q&A con ricerca) e `src/components/HelpPanel.tsx` (Controls/Glossary/FAQ, Start tutorial) con Advisor Q&A nel pannello Advisors e ❓ Help in Workspace; 14 test motore, test e2e dedicato, schede `exchange.md` e `ui.md` aggiornate.

---

## 4. Protocollo di verifica e rilascio (per ogni WP)

1. **Analisi**: aggiornare `docs/spec/<area>.md` con regole, numeri e casi limite prima di scrivere codice.
2. **Motore**: aggiungere test in `tests/engine.test.ts` (casi positivi, negativi, limiti, determinismo, round-trip di salvataggio). Eseguire `./tests/run.sh` (compila in `/tmp/sc3js` e lancia i test).
3. **Rendering**: aggiornare `scratchpad/scenecheck.js` con almeno un controllo nuovo per ogni elemento grafico (sprite, overlay, animazione) e lanciare `npx tsc -p /tmp/scenecheck.tsconfig.json` + `node scenecheck.js`.
4. **Tipi/lint**: `npx tsc --noEmit` e `npx eslint src tests` puliti.
5. **E2E**: aggiornare `tests/e2e.mjs` per ogni nuova API o campo di stato; dopo ogni push attendere il deploy Vercel (~55 s) e lanciare `BASE_URL=https://lolledsimcity.vercel.app node --test tests/e2e.mjs`.
6. **Verifica visiva**: aprire il sito, percorso reale (regione → città → strumento), screenshot delle modifiche; per funzioni senza UI visibile, verifica con scenecheck e query dal vivo.
7. **Commit e push**: messaggi in inglese, un commit per WP (o per sotto-passo), `GIT_TERMINAL_PROMPT=0 git push origin main`, mai committare il PDF del manuale né `.env`.
8. **Risposta**: in italiano, breve, con commit, esito test ed eventuali screenshot.

---

## 5. Rischi e decisioni da confermare

- **Dimensione città**: il lotto viene dal layout della regione; il manuale chiede una “City Size” sceglibile. Proposta: mostrare la misura del lotto nel wizard e non contraddire il layout della regione (oppure permettere di scegliere il lotto, non la misura). Da confermare.
- **Superstrade elevate e on-ramp**: richiedono stato del piano stradale sopraelevato e rendering con pilastri; impatto su `City.roadStep`, `roadSet`, traffico e salvataggio. Stima inclusa in WP-03; in alternativa si può iniziare con on-ramp a raso e passaggio a livello.
- **Subway layer**: introduce un nuovo layer in `types` (codice 54) o un array dedicato; richiede codec v7 e migrazione. Da confermare il codice (54 libero? 50-53 sono le varianti strada).
- **Snapshot e Exchange**: richiedono tabelle DB e storage; limite dimensione blob (max 2 MB per contenuto) e moderazione. Da confermare se gli snapshot restano locali o vanno nel DB.
- **Suoni/musica**: nessun asset esterno; proposta WebAudio procedurale (toggles di volume). Da confermare se serve davvero.
- **Testi**: nomi di edifici, advisor, scenari, tutorial e glossario devono restare **originali**; non copiare nomi/celebrità/testi del manuale né usare asset del gioco originale.
- **Compatibilità**: ogni WP mantiene la lettura di salvataggi e codici di condivisione precedenti (`M3K1-B-…`, `M3K1-S-…`, `CityState` campi opzionali) e test di regressione.

---

## 6. Ordine consigliato di esecuzione (riassunto)

1. WP-00 → WP-01 (fondamenta e nuova città/preferenze).
2. WP-02 (terreno e modelli).
3. WP-03 (trasporti).
4. WP-04 (utilities, finanze, ambiente).
5. WP-05 (pianificazione, servizi, HEA).
6. WP-06 (interfaccia).
7. WP-07 (sicurezza/emergenze).
8. WP-09 (vicini/advisor).
9. WP-08 (Building Architect Plus e sostituzione).
10. WP-10 (Scenario Creator).
11. WP-11 (Exchange, tutorial, glossario).

Dopo ogni WP: test motore, scenecheck, e2e live, verifica visiva, commit e push; aggiornare `docs/sc3000-analysis.md` con la voce della revisione corrispondente.
