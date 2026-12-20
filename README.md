# Metropoli 3000

City builder isometrico per il web, ispirato nello spirito a SimCity 3000 (nessun asset, nome o dato del gioco originale: tutto è originale). Pensato per risolvere i due limiti delle mappe classiche: **mappe troppo piccole** e **città non collegate tra loro**.

- Ogni città è un settore **256×256 tile** (≈ 2×2 km) generato in modo deterministico dal seed.
- Una regione è una griglia **64×64 settori** (fino a **4.096 lotti di città**), con terreno continuo: laghi, altopiani, due **fiumi che attraversano i confini** dei settori e, se scelto, il **mare con costa a est/sud**; **poche autostrade e ferrovie regionali** (tratti dritti con rare curve ad angolo, non una griglia) proseguono da un settore all'altro.
- Il **wizard di creazione regione** (stile SimCity 3000) chiede nome e come si vuole il mondo: preset (Plains, Rolling hills, Mountain range, Lake district, River valley, Deep forest, Coast & islands) e cursori per rilievo, acqua, fiume, alberi, neve e mare, con **anteprima dal vivo** prima di creare la regione (le opzioni sono codificate nel seed).
- La vista regione (mappa 2D e rilievo 3D) si **naviga**: trascina per spostarti, rotella o pulsanti `+`/`−` per lo zoom fino al 500%, `Fit` per rivedere tutta la regione.
- **Trasporti**: strade, viali, superstrade e binari hanno **ponti** dritti sull'acqua (da riva a riva), **rampe** verso i tratti vicini più alti e **gallerie** sotto la montagna (roccia/neve, con arco di pietra agli imbocchi); le **autostrade e ferrovie regionali non si distruggono** né si costruiscono sopra, e le strade costruite si **collegano** ad esse. Gli incroci delle superstrade sono asfalto pieno con corsie che si fermano prima del riquadro giallo, e le curve hanno corsie morbide.
- La regione è già divisa in **lotti di città** di dimensioni diverse (piccoli, grandi, quadrati e rettangolari, da 1×1 a 4×1 o 3×2 settori): il giocatore sceglie il lotto, non la misura. Ogni città usa il proprio lotto (fino a 768×512 tile) con terreno cucito dai settori vicini. Dalla vista regione si può **resettare una città** o **eliminare una città o l'intera regione**.
- La vista regione è disponibile anche in **3D** (rilievo isometrico con fianchi, luce da nord-ovest, confini dei lotti e città) oltre alla mappa 2D; ogni nuova regione ha seed a 64 bit e clima/lotti randomizzati (laghi, foreste, rocce, neve, fiumi e rilievo diversi).
- I settori confinanti si scambiano flussi (energia, acqua, inquinamento, traffico, domanda RCI) ad ogni salvataggio.
- Simulazione giorno per giorno (RCI, servizi, bilancio, advisor, regali, disastri), 32 regolamenti/tasse, vista dati sovrapposta, pannello bilancio.
- **Interfaccia stile SC3000**: news ticker scorrevole in quattro colori (arancione informazione, verde advisor, giallo stato/pausa, rosso emergenza cliccabile), finestra **Query** con capacità, uso, storico (Make Historical), motivo di abbandono e Replace, pannello **View City Layers** (sopra/sotto terra, mappe dati, griglia del terreno, Use as mini-map, Default View), **snapshot album** (small/medium/large, didascalia, salvataggio nel database o nel browser se offline), **Hide UI**, sei nuove mappe dati (criminalità, densità, corrente, infiammabilità, inquinamento dell'acqua, zone) e barra in basso su due righe (stato della città e menu).
- **Pianificazione, servizi civici e HEA**: zone R/C/I con densità legata al valore del quartiere, **zone speciali** disegnate trascinando (discarica 2×2+, aeroporto 5×3+ del 1915, porto 6×2+ con costa e bordo mappa) e **De-zone**; dieci servizi civici nuovi (carcere, college, parco piccolo/grande, fontana, stagno, parco giochi, marina, zoo, parco sportivo); vita media 59–90 anni, EQ per età con decadimento senza biblioteche/musei, forza lavoro, attrattiva, NIMBY e regalo dei cittadini con aura alta.
- **Pubblica sicurezza ed emergenze**: distretti di polizia e vigili del fuoco con raggio ed efficacia legati al budget (sovrapposizione additiva, scioperi sotto il 20%), carceri con 500 posti (chi resta fuori torna libero), **incendi** che si propagano per infiammabilità, si spengono da soli o con i vigili e si fermano con la ruspa (tagliafuoco 2 §), edifici storici che non bruciano; soccorsi con unità = stazioni + 1; palette **Emergency** con Go to Disaster, **Warning Siren** (falso allarme), Crop Dusters (3 per ondata di locuste, 1.200 §) e Start Disaster; dieci disastri (anche nube tossica, vortice su porti e marine, locuste, detriti spaziali) e velocità bloccata a 1 durante i disastri.
- **Building Architect Plus e sostituzione**: editor a blocchi con tre piani (Bottom, Left, Right), sei livelli, 14 materiali × 4 rotazioni, strumenti Single / Line / Plane / Paint / Detail / Props / Erase, Undo, rotazione, copia/incolla, Nuovo / Carica / Salva / Save as new, anteprima 2.5D e progetti fino a 4×4; codice di condivisione `M3K1-B2-…`; sostituzione dalla Query con progetti della stessa misura, Replace, All n×n, Revert e **Peek-a-boo**; lista **User-Made Buildings** in City Options.
- **Vicini, Meet e Rewards**: gli accordi vogliono il **collegamento** giusto al confine (linea elettrica per l'energia, tubo per l'acqua, strada o porto/aeroporto per i rifiuti), termini aggiornati ogni 30 giorni con quantità e prezzo che salgono se il vicino ha bisogno, contratti di 2 anni con penale di 300 § e API `POST /api/cities/[id]/deals`; finestra **🤝 Neighbors** (collegamenti, termini, Sell/Buy/Terminate, Meet with neighbor), **Meet** con News Topics / Briefings / Ordinances per i 7 advisor, **📊 Impact Analysis** e **Dismiss** nel dialogo, finestra **🏆 Rewards & opportunities** e voce breve dell'advisor nel ticker.
- **Scenario Creator e scenari a script**: scenari a comandi con tre script (**Add Goals** e **Add Ranks** all'avvio, **Main** ogni giorno simulato) — aritmetica e variabili, condizioni If/Any/Not/All Goals Met, goal multipli, 30 sorgenti dati della città (anche contatori, accordi e ordinanze), disastri e squadre, dialogo, messaggio, news ticker, velocità, vista, suono, premio e fine scenario con testo dei risultati; sette scenari pronti con script (`Flood Alert`, `Power Crunch`, `Green Horizon`, `Tidy Town`, `Growth Spurt`, `Quiet Streets`, `Park Paradise`), runtime salvato nella città (`scenarioRuntime`) con eventi a tempo e numeri deterministici, libreria della città con 8 scenari salvati (`scenarioLibrary`), finestra **✎ Scenario Creator** (Overview, Script Editor, Managers, Library, Share code) e codici `M3K1-S2-…` (i semplici restano `M3K1-S-…`).
- **Exchange, tutorial e guida**: finestra **🌐 Exchange** (in città e nella pagina delle regioni) con schede Cities / Scenarios / Buildings, ricerca, pagine, contatore download, caricamento dalla città o dalla regione scelta, download con import (una città in un lotto libero della regione, scenario ed edificio in città) e rimozione dei propri elementi; tabella `exchange` e API `/api/exchange`, `/api/exchange/[id]`, `POST /api/regions/[id]/cities/import`; **tutorial guidato** di 11 passi che evidenzia i controlli veri (palette, mappa, velocità, Budget, Layers, City data) con stato nel browser e scenario guidato **First Steps**; pannello **Help** con Controls, **Glossario** (36 termini), **FAQ** (17 domande) e ricerca; **Advisor Q&A** (2 domande per advisor) nel pannello Advisors.
- **Utilities, finanze e ambiente**: elettricità per catena a 5 tile e linee elettriche che irradiano 5 tile, acqua da torri/pompe/dissalatori con tubi a 7 tile, trattamento acque e inquinamento dell'acqua, centrali con usura, blackout ed esplosione, discariche con capacità e blocco della ruspa, termovalorizzatore; prestiti, ordinanze con costo/incasso, tasse col valore del terreno, business deals e proiezione di fine anno nel pannello Budget a due facciate Income/Expenditures.
- Accesso solo per **utenti registrati** (email + password); ogni utente vede e modifica solo le proprie regioni.

## Come si gioca

1. Registrati o accedi dalla pagina iniziale.
2. Crea una regione (nome libero) e entra: vedrai la mappa 32×32 dei settori con l'anteprima del terreno; scegli il settore e la misura del lotto della città (1×1, 2×1, 1×2, 2×2).
3. Clicca un settore libero e **fonda una città** con il wizard *Found city* (nome, sindaco, difficoltà, anno iniziale, disastri, auto budget, grafica, editor del terreno pre-partita con Re-generate, Undo e città di partenza); oppure apri una città esistente. Trascina la mappa per spostarti, rotella o `+`/`−` per lo zoom, `Fit` per l'intera regione.
4. Nella città: barra a sinistra per zone (R/C/I), strade, cavi, tubi, edifici e demolitore; pannello a destra con i dati della città; rotella per lo zoom, trascina con la mano (o barra spaziatrice / tasto destro) per spostarti; `Budget` per tasse e regolamenti; `City options` per sindaco, difficoltà, anno, disastri, auto budget e grafica; `Preferences` per performance, consigli e suono procedurale; `Save` (e autosalvataggio ogni 15 s) per salvare su Postgres.

La crescita della città parte da sola nel tempo: servono energia, acqua e accesso stradale; R/C/I crescono in base a domanda, tasse e servizi. Energia e acqua seguono le regole di Utilities: catena elettrica entro 5 tile, linee elettriche con alone di 5 tile, tubi entro 7 tile da torri, pompe (acqua dolce) o dissalatori (mare), solo se alimentati.

## Architettura

- **Motore** (`src/game/`): TypeScript puro, deterministico, senza dipendenze dal browser.
  - `balance.ts`: **tutti i numeri del gioco** in un solo modulo — `BALANCE` (centrali con anno di invenzione, costi, uscita, inquinamento e usura; servizi con raggio, capacità, costo e manutenzione; trasporti con capacità e manutenzione; strade; zone; soglie di RCI, valore del terreno, aura, copertura e approvazione; finanze e regole), `DIFFICULTY_INFO` (Easy/Normal/Hard), `LOOKS` (6 grafiche con tono stagionale), `INVENTIONS` (anno di invenzione di ogni edificio), `CityOptions`/`DEFAULT_CITY_OPTIONS`, `parseCityOptions`/`cleanCityOptions`. Le schede in `docs/spec/` spiegano ogni numero con casi limite e test.
  - `terrain.ts`: terreno regionale continuo (rumore + fiumi in coordinate mondo), autostrade dritte con angoli di 90° ai confini di 16 settori e ferrovie curve (`regionRoutes`), opzioni del wizard (`encodeRegionSeed`/`regionOptions`, preset e clima) e anteprime antialiasate per mappa, rilievo 3D e miniature.
  - `renderSpec.ts`: specifica visiva usata da `sprites.ts`, `iso.ts` e `anim.ts`: `ISO` (griglia 2:1, tile 64×32, zoom 0,5–2,2, quota), `LIGHT`, `SHADOW`, `LOD`, `PALETTE`, `MIX`, `REFERENCE_AVERAGES` e i blocchi dei dettagli `DETAILS` (case, commercio, industria, strade), `LANDSCAPE` (specie di alberi per ambiente, neve, rive), `EFFECTS` (fumo, fuoco, polvere, scia, bandiere), `ACTORS` (veicoli, pedoni, semafori), `MOTION` (dissolvenze ai capi delle rotte), `PARTICLES` (disastri e fine cantiere), `FEEDBACK` (anteprima, etichette, impronta ed errore) e `RENDER_BUDGET` (soglia degli sprite, tetti di pixel e di chiamate del piano grafica avanzata); vedi `docs/spec/rendering.md`.
  - `exchange.ts`: condivisione tra sindaci (`validateExchangeUpload`, `cleanExchangeQuery`, `likePattern`, `cleanSharedCityState`, `buildCityShare`); `glossary.ts`: glossario, FAQ e advisor Q&A con ricerca; `tutorial.ts`: 11 passi del tutorial e stato nel browser; `customBuilding.ts`: pulizia dei progetti dell'architetto.
  - `city.ts`: stato città (tipi, livelli RCI, edifici, reti, binari metro, bilancio, advisor) e simulazione giornaliera; `simulate(imported, exported)` riceve i flussi dei vicini; `options` (sindaco, difficoltà, anno iniziale, disastri, auto budget, grafica) con fondi dalla difficoltà, invenzioni bloccate prima dell'anno (`Not invented yet`), disastri casuali spegnibili, `endYear()` per l'auto budget e colori stagionali per grafica; paesaggio con alza/abbassa/livella (bloccati da strade, zone, edifici e reti), alberi che ricliccando diventano **alberi giganti** (`T.GIANT_TREE`) e **acqua superficiale** (op `pond`: stagni e laghi con riva di sabbia, ruspa che prosciuga solo l'acqua scavata); `terrainCheck`, `terrainDraft`/`terrainRegenerate`/`applyStarterTown` per l'editor pre-partita; **trasporti pubblici**: layer sotterraneo `subway` (binario della metropolitana), fermate bus, raccordo metro-rotaia, on-ramp, copertura bus/metro/treni che riduce traffico e inquinamento, usura delle strade con buche, manutenzione nel budget Trasporti e sciopero sotto budget; ponti causeway/sospesi (`bridgeInfo`); **utilities** (WP-04): `siteLayers()` con catena elettrica a 5 tile, linee elettriche a 5 tile di alone, tubi a 7 tile non a catena, sorgenti torre/pompa/dissalatore (pompa e dissalatore solo se alimentati, pompa su acqua dolce, dissalatore sul mare con `isSeaWater`), inquinamento dell'acqua e trattamento, `powerStress` con blackout ed esplosione, discariche con `garbageFills` (capacità 4 × 1.500 unità, decomposizione, blocco ruspa), tasse col valore del terreno, ordinanze (19 voci con costo/incasso), business deal giornalieri, prestiti `takeLoan`/`repayLoan` e `yearProjection()`; **interfaccia** (WP-06): `overlayData()` con 15 mappe 64×64 (anche crime, dens, power, flam, water, zones), `queryDetails()` con storico e abbandono, `newsTicker(paused)` con priorità e colori, `makeHistorical()`; edifici abbandonati senza servizi per 45 giorni e crollo dopo 90, storici protetti dalla ruspa; **pianificazione e HEA** (WP-05): zone speciali `SPECIAL_CODES` (discarica 60, aeroporto 61, porto 62) con `canPlaceSpecial` (misura minima, strada, costa e acqua fino al bordo mappa) e `specialAreas`, `dezone` e blocco ruspa delle discariche con rifiuti, densità media/alta legata a `valueAt`, servizi civici nuovi, `stats.lifeExpectancy`/`eqYoung`/`eqAdult`/`eqOld`/`workforcePct`/`desirability`, NIMBY e regalo `gift_cash`, obiettivi scenario `education`/`health`/`aura`; **pubblica sicurezza** (WP-07): `serviceEfficacy`/`serviceAverage`/`serviceStrike` (distretti con raggio ed efficacia dal budget, sovrapposizione additiva, sciopero sotto il 20%), `jailStatus` (500 posti per carcere, criminali oltre i posti liberi), `fires` con `flammabilityAt`/`ignite` e propagazione, `dispatch` con unità = stazioni + 1, `siren`/`sirenActive`, `cropDuster`/`sprayedAt`, `disaster()` esteso a 10 tipi, `stats.fires` e `stats.criminals`; **Scenario Creator** (WP-10): `startScenario`/`startCustomScenario`/`startLibraryScenario`/`stopScenario`, `scenarioData` (30 sorgenti), `scenarioInfo` con goal e risultati, `takeScenarioRequests`, `saveScenarioToLibrary`/`removeScenarioFromLibrary`, `scriptNews` nel ticker.
  - `terrain.ts`: terreno regionale continuo, tile `T.GIANT_TREE` (11), **`generateCityTerrain`** (Re-generate dell'editor pre-partita: cursori rilievo/acqua/alberi, bordo `region`/`coast`/`bay`, centro `plain`/`lake`/`hills`/`river`, sale; rotte regionali intatte) e `cleanCityTerrain`.
  - `starterTowns.ts`: quattro città di partenza originali (Hamlet, Crossroads, Town grid, Station square) come `Op[]` gratuite su terra libera, con gli edifici non ancora inventati saltati.
  - `terrainPresets.ts`: quattro terreni predefiniti originali (Archipelago, Green valley, Highland, Coastal desert) con opzioni regione e seed base, usati dal wizard.
  - `buildingTypes.ts`: catalogo di etichette, colori e misure; costi, uscite, produzione, raggi, capacità e anni si leggono da `BALANCE`.
  - `codec.ts`: salvataggio `SC3W` v7 — RLE dei tile, 4 array di livelli completi, knob opzionali, terreno modificato, tubi, linee elettriche e metropolitana (bit 5) — compresso con DEFLATE; i blob v2–v6 restano leggibili.
  - `persist.ts`: stato JSON della città (`CityState`, versione 8 con `options`, `arcoGift`, `loans`, `garbageFills`, `powerStress`, `historical`, `abandoned`, `scenarioRuntime`, `scenarioLibrary`) + encode/decode del blob; gli stati vecchi senza questi campi restano leggibili con i valori di riserva.
  - `prefs.ts`: preferenze del giocatore in `localStorage` (chiave `m3k-prefs`), non nel database: soglie di zoom per auto e pedoni (50%–220%), animazioni non essenziali, consiglio all'avvio, vista sul disastro, override locali di asset (spenti), qualità grafica (auto, high, performance), ciclo giorno/notte (spento), suono (musica, ambiente, effetti, volume); valori rotti riparati con la riserva.
  - `assetOverride.ts`: loader locale di asset (Fase 4 opzionale) — chiavi logiche (`zone.*`, `lot.*`, `building.*`, `farm.*`), controllo dei nomi e del manifest, ambiente ammesso (sviluppo o `localhost`) e registro degli override; il caricamento dei PNG è in `components/assetOverrideLoader.ts` e `sprites.ts` usa gli override al posto degli sprite procedurali (con ritorno al procedurale se mancano).
- **Schede di specifica** (`docs/spec/`): una scheda per area (opzioni città, finanze, trasporti, pianificazione, ambiente, sicurezza, salute e istruzione, utilities, interfaccia, architetto, scenari, Exchange) con regole del manuale, numeri nostri, casi limite e test; `docs/spec/rendering.md` è la scheda del rendering procedurale (Fasi 0–3 del piano grafiche: specifica visiva, dettagli delle case, commercio, industria, strade, paesaggio, effetti, veicoli e pedoni, movimento, particelle e feedback di piazzamento, con casi limite e test); `docs/spec/assets-reference.md` è il riferimento delle grafiche estratte da SimCity 3000 (solo studio: conteggi, dimensioni e palette approssimate, nessun asset nel repository; vedi `docs/piano-grafiche-estratte.md` e `tools/`); `docs/piano-performance.md` è il piano di performance e grafica, completato (punti 1–5: cache degli sprite con tetto di pixel e sprite ritagliati, scena e overlay, budget delle animazioni, dettagli fini di facciate e cortili, quadro finale delle misure e regressione). `docs/piano-gameplay.md` è il piano di verifica del gameplay, completato (metodo, esito per area e cinque punti di correzione: zone di densità media e alta, livello industriale, minimappa, scheda pianificazione e pulizia). `docs/piano-gameplay-2.md` è la seconda tornata di verifica (raggi di copertura di centrali e sorgenti d'acqua, crollo degli edifici abbandonati senza ricostruzione, centro del lotto per il bonus valore, fondo dell'interfaccia non più sovrapposto). `docs/piano-gameplay-3.md` è la terza tornata: piano di correzione delle problematiche del gameplay trovate con sonde e fuzz sul motore (tesoro che riceveva 1/24 del bilancio mostrato, acquisti senza controllo fondi, budget di sanità, istruzione e parchi senza efficacia, regalo del reattore a fusione incassabile all'infinito, prestiti a città nuova, petizione e Impact Analysis non coerenti, scenari vinti il primo giorno, costo annuo delle ordinanze su 365 giorni invece dei 48 dell'anno di gioco, piccole incoerenze di capacità e testi). `docs/piano-ui.md` è il piano di correzione dell'interfaccia, completato (undici punti ✅: uscita con salvataggio e avviso `beforeunload`, pulsante Save con modifiche pendenti, Esc su tutte le finestre, fuoco e Spazio, coordinate leggibili, mini-mappa e Normal map, tutorial Skip/Start, testi allineati al codice, finestre con ruolo e nome, Exchange con pagina riportata all'ultima, numeri del bilancio nei pannelli; quadro finale: 513 test motore, 7 controlli `uicheck.js`, 216 verifiche `scenecheck.js`, e2e 12/12). `docs/piano-grafica-avanzata.md` è il piano per aumentare la grafica senza regressioni di performance, completato (punti 0–7 ✅: misure di partenza, budget di pixel e chiamate, terreno e alberi in sprite, strade e incroci in sprite, attori e sbuffi di fumo in sprite, dettagli di edifici, zone e lotti nel bake, acqua animata in sprite, qualità adattiva con luce e atmosfera, verifica finale; quadro finale: 1.699 chiamate di scena e 2.726 di animazioni a zoom 1 nella città densa, `drawScene` 1,40 ms, `drawAnimations` 1,40 ms, 21,45M pixel in cache, 480 test motore e 216 verifiche `scenecheck.js`).
- **API Next.js** (`src/app/api/`): route handlers Node (`pg`, `node:crypto`).
  - `auth`: `register`, `login`, `logout`, `me` (password con `scrypt`, sessione con token casuale hashata in DB, cookie `sc_session` httpOnly, 30 giorni).
  - `regions`: elenco/creazione/eliminazione; `regions/[id]` dettaglio con città e flussi; `regions/[id]/cities` fondazione città (accetta `options`: sindaco, difficoltà 0–2, anno 1800–3000, disastri, auto budget, grafica 0–5; valori fuori regola → 400).
  - `cities/[id]`: GET della città (blob base64 + stato + flussi dei 4 vicini), PUT del salvataggio; `cities/[id]/reset` azzera mappa e stato tenendo nome, lotto e opzioni.
  - `cities/[id]/snapshots` e `cities/[id]/snapshots/[snapId]`: album degli snapshot (GET elenco cronologico, POST immagine base64 + didascalia + misura, DELETE); tabella `snapshots` creata da `db.ts`.
  - `exchange` e `exchange/[id]`: elenco con ricerca, tipo e pagina, caricamento validato (20 per ora), dettaglio con contatore download, rimozione del proprietario; `regions/[id]/cities/import`: import di una città condivisa in un lotto libero.
  - Tutte le route verificano la sessione e la proprietà della regione; senza login rispondono `401`.
- **Database** (`src/lib/db.ts`): Postgres (Neon/Supabase, piano gratuito). Lo schema (`users`, `sessions`, `regions`, `cities`) viene creato automaticamente al primo uso con `CREATE TABLE IF NOT EXISTS`: nessuna migrazione manuale.
  - `cities.data bytea`: mappa RLE+DEFLATE (il terreno non si salva: è rigenerato dal seed e dal settore).
  - `cities.state jsonb`: fondi, data, giorno, knob, RCI, dialoghi, statistiche, `lastFlow`, `options`, prestiti, rifiuti in discarica, sovraccarico elettrico, edifici storici e abbandonati, scenario e runtime dello script, libreria degli scenari.
  - `exchange`: elementi condivisi (tipo, nome, descrizione, payload, riepilogo, download, autore) con indici su tipo/data e utente.
- **Interfaccia** (`src/components/`): `AppShell` → `AuthForm` / `Workspace` → `RegionsList`, `RegionView` (canvas regione, wizard regione e wizard *Found city*) e `CityGame` (canvas isometrico + HUD + strumenti, pannelli City options e Preferences), `Architect` (Building Architect Plus), `ScenarioCreator` (scenari a script), `Exchange` (condivisione), `Tutorial` (tutorial guidato) e `HelpPanel` (controls, glossario, FAQ). Il renderer è in `iso.ts` (canvas 2D, 2:1, profondità ordinata, rilievo, stagioni, overlay), gli sprite in `sprites.ts` con cache LRU condivisa in `spriteStore.ts` (tetto di pixel), il terreno e gli alberi in sprite in `terrainSprites.ts` e le strade, gli incroci e i binari piatti in `roadSprites.ts` (sotto 1,55×, vettoriale sopra), gli attori (auto, pedoni, treni, barche, aerei, dirigibile) e gli sbuffi di fumo in sprite in `actorSprites.ts`/`anim.ts` (LOD a risoluzione piena sopra 1,55×), i dettagli di edifici, zone e lotti cotti nel bake in `sprites.ts` (materiali di facciata, tetti, tende, accessori sul tetto, aiuole e auto ferme dipinte), l'acqua animata (caustiche, onde, battigia, riflessi e scintillii) in sprite in `waterSprites.ts` sotto 1,55× (vettoriale sopra); la qualità adattiva (tre livelli da una media mobile dei frame, preferenza Graphics quality) e il ciclo giorno/notte facoltativo (velatura e finestre accese cotte negli sprite) in `renderQuality.ts` e le animazioni in `anim.ts` (soglie di zoom e animazioni non essenziali dalle preferenze); l'editor a blocchi è in `Architect.tsx`; `audio.ts` genera musica, ambiente ed effetti con WebAudio, senza file audio.

La simulazione è **lazy**: il settore attivo viene simulato nel browser e salvato; i vicini avanzano quando qualcuno li apre e condividono l'ultimo `lastFlow` salvato. Questo evita di dover tenere un processo sempre acceso (non compatibile con le funzioni serverless di Vercel) e sfrutta il determinismo del motore.

## Sviluppo locale

```bash
npm install
# in .env.local: DATABASE_URL=postgresql://... (Postgres gratuito Neon, vedi sotto)
npm run dev
```

Senza `DATABASE_URL` l'app si avvia comunque ma login/registrazione rispondono `503` con un avviso. Lo schema viene creato alla prima richiesta utile. Per il DB gratuito: crea un progetto su Neon (neon.com) o installa l'integrazione Neon dal Marketplace Vercel e incolla la stringa di connessione in `DATABASE_URL` (`.env.local` è ignorato da Git).

Test del motore (senza browser):

```bash
npm test
```

### Loader locale di asset (opzionale, solo sviluppo)

Il gioco disegna tutto con primitive procedurali; in più, **solo in sviluppo o su `localhost`** (mai sul sito pubblicato), si possono usare PNG scelti da chi gioca al posto degli sprite procedurali. Nessun asset è incluso nel repository: i file restano nel browser, non vengono caricati in rete e ognuno usa solo immagini di cui ha il diritto d'uso.

1. Apri una città → **Preferences** → sezione **Local asset overrides (dev)** e accendi **Use local PNG overrides**.
2. Prepara una cartella con PNG nominati con la **chiave logica** (`chiave.png`), oppure con un `manifest.json` che mappa `chiave` → nome del file:
   - `zone.r.1.0.png` … `zone.r.1.15.png` (zone `r`/`c`/`i`, livello 1–4, variante 0–15; anche `zone.c.*`, `zone.i.*`);
   - `lot.r.2.2x2.0.png` (lotti: zona, livello, colonne `1..4`x righe `1..4`, variante 0–15; i lotti 1×1 usano la chiave `zone.*`);
   - `building.coal.2.png` (edifici: chiave dell'edificio, misura 1–4);
   - `farm.1.0.png` (fattorie: livello 1–2, variante 0–3).
3. Premi **Load folder…** e scegli la cartella: le immagini caricate sostituiscono gli sprite corrispondenti; **Clear overrides** torna al procedurale.

Regole: solo `.png`, al massimo 512 file, 1024 px di lato e 512 KB per file; l'immagine si disegna 1:1 a zoom 1 con il centro del bordo inferiore sull'ancora del tile; chiavi o file non validi vengono saltati. Il loader è spento in produzione (su Vercel vale solo su `localhost`), la preferenza è salvata solo nel browser e la cartella si sceglie a ogni sessione.

## Deploy su Vercel con database gratuito (Neon)

1. Accedi alla CLI e collega la cartella:
   ```bash
   vercel login
   vercel link
   ```
2. Crea il Postgres gratuito dal Marketplace Vercel e collegalo al progetto — dal dashboard: **Storage → Create → Neon (Free)** e connect al progetto, oppure da CLI:
   ```bash
   vercel integration add neon
   ```
   L'integrazione imposta da sola `DATABASE_URL` nelle variabili d'ambiente del progetto.
3. (opzionale) Scarica le variabili in locale: `vercel env pull .env.local`
4. Deploy:
   ```bash
   vercel --prod
   ```

Lo schema viene creato al primo accesso all'app; non servono migrazioni. Le variabili `DATABASE_URL` non vanno committate.



## Comandi (scorciatoie in stile SimCity 3000)

| Tasto | Azione |
|---|---|
| `1`–`5` | Livelli di zoom |
| `Q` / `W` / `E` | Zona residenziale bassa / media / alta |
| `A` / `S` / `D` | Zona commerciale bassa / media / alta |
| `Z` / `X` / `C` | Zona industriale bassa / media / alta |
| `R` | Strada · `L` cavo elettrico · `I` tubo acqua |
| `B` o `V` | Demolisci (anche `Alt` + clic su una tile) |
| `H` / `P` / `F` | Ospedale / Polizia / Pompieri |
| `J` / `K` / `M` | Parco / Scuola / Museo |
| `G` | Griglia dei blocchi on/off |
| `O` | Bilancio e regolamenti |
| `M` | Ciclo viste dati (normale, reti, valore, inquinamento, traffico, RCI) |
| `?` o `/` | Pausa · `>` e `<` velocità |
| frecce | Sposta la vista |
| `Ctrl+S` | Salva |
| `Esc` | Chiude pannelli / torna alla mano |

## Riferimenti su SimCity 3000

Confronto fatto su Wikipedia (SimCity 3000), StrategyWiki (SimCity 3000, Controls, Concepts) e SimCity Wiki (Fandom). Il manuale ufficiale PDF e la guida Prima non sono scaricabili direttamente da qui; i dati di gioco sono stati verificati su Wikipedia/Fandom e sui controlli di StrategyWiki.
