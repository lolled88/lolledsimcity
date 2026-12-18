# Scenari, script a comandi, libreria e condivisione

## R — Riferimento
Scenario Creator pp. 155-197 (tutorial pp. 157-169; apertura/nuovo scenario
pp. 171-174; Script Editor pp. 175-177; Manager pp. 178-185; comandi
pp. 185-193; preparazione p. 193; FAQ pp. 195-197); Exchange pp. 198-200.

## Regole del manuale (riscritte con parole nostre)
- Uno scenario ha: nome, presentatore (advisor o petitioner), città di
  partenza, obiettivi, classifica, testi di dialogo, news ticker, variabili,
  presentatori e opzioni.
- **Script a comandi**: aritmetica (Add/Subtract/Multiply/Divide/Increment/
  Decrement/Compute Percentage/Generate Random Number/Set Variable), logica
  (If/IfElse/And/Or/Not/All Goals Met), goal (Add Goal/Mark Goal Status/Goal
  Status Is), dati città (aura, crime, land value, mesi trascorsi, inquinamento
  aria/acqua/rifiuti, popolazione, aliquote RCI, eccedenze, debito, traffico,
  fondi, data), strutture (contatori, senza energia/acqua), vicini (accordi),
  ordinanze, disastri (Start a disaster, Dispatch teams), presentazione
  (dialogo, messaggio, news ticker, muovi/zoom, suono, velocità), esiti
  (premio, fine scenario con testo dei risultati).
- **Condivisione**: codice `M3K1-S-…` (semplici) o `M3K1-S2-…` (con script) con
  import/export; libreria di scenari; preparazione per il caricamento (salva
  scenario + città di partenza).

## Cosa c'è oggi (WP-10)
- `src/game/scenarioScript.ts` — modello e validazione:
  - `ScenarioScript = { addGoals, addRanks, main }`: **Add Goals** e **Add Ranks**
    girano una volta all'avvio, **Main** (Repeat Regular) ogni giorno simulato;
  - `ScriptOp`: `set`, `add`, `sub`, `mul`, `div`, `inc`, `dec`, `pct`, `rand`,
    `get` (sorgente dati + argomento), `if` (condizione, `ops`, `elseOps`),
    `after` (giorni + comandi), `goalAdd`, `goalDone` (`ok: false` = fallito),
    `rankAdd`, `ticker` (priorità e ripetizioni massime), `dialog`, `message`,
    `disaster`, `dispatch` (`fire`/`police`/`repair`/`crop`), `reward`, `speed`,
    `view` (riga, colonna, zoom), `sound`, `end` (`won`, testo dei risultati);
  - `ScriptCond`: confronto `{ a, cmp, b }` con `eq/ne/gt/lt/ge/le`, `all`,
    `any`, `not`, `goal` (Goal Status Is), `allGoals` (All Goals Met);
  - argomenti: numero oppure `{ v: nomeVariabile }` (variabile letta al volo);
  - `DATA_SOURCES`: 30 sorgenti (aura, crime, landValue, months, pollutionAir/
    Water/Garbage, population, jobs, approval, funds, rciR/C/I, taxR/C/I,
    surplusPower, surplusWater, debt, traffic, day, month, year, count,
    unpowered, unwatered, businessDeals, dealActive, ordinance);
  - `validateScenarioScript(raw)` raccoglie gli errori con il percorso del
    comando (`main.2: unknown command "foo"`, `addGoals.0: bad variable name`,
    `main.1: missing ticker text`, …) e ripara i valori fuori misura (velocità
    1–3, `after` 1–3600 giorni, `max` 1–99, testi tagliati, zoom 0,5–2,2);
  - `describeOp`/`describeScript(script, nome)` danno le righe leggibili
    dell'editor (con profondità e percorso, es. `main.2.ops.0`);
  - `SCRIPT_TEMPLATES` (modello dei comandi per l'editor), `appendOp` e
    `removeOpAt(script, percorso)`; manager: `scriptGoals`, `scriptTickers`,
    `scriptVariables`, `scriptRanks`, `scriptDialogs`.
- `src/game/scenarioRuntime.ts` — esecuzione:
  - `ScenarioRuntimeState`: `vars`, `goals` (id, testo, bersaglio, fatto),
    `ranks`, `tickers` (percorso → volte), `timers` (percorso → giorno, −1 =
    scattato), `started`, `result`, `ended` (`won`/`lost`), `dialogText`,
    `dialogPresenter`; `freshRuntime()` e `cleanRuntime(raw)` (valori rotti
    riparati, tetti rispettati);
  - `ScenarioRuntime(script, stato)`: `start(ctx)` (Add Goals + Add Ranks una
    volta), `tick(ctx)` (eventi `after` scaduti, poi Main), `allGoalsMet()`;
  - `ScenarioContext` è l'interfaccia verso la città (dati, numeri casuali
    deterministici, disastri, squadre, premio, ticker, dialogo, messaggio,
    velocità, vista, suono, fine); `City.scenarioCtx()` la implementa con
    `scenarioData(src, arg)` (tutte le 30 sorgenti, contatori con
    `countBuildings`, accordi con `contracts`, ordinanze con `knobs`), numeri
    con `makeRng(seed:sx:sy:sc:giorno:percorso)`, `disaster`, `dispatch` (con
    crop duster), `reward`, `ticker` (`scriptNews`), `dialog` (`dialogs` +
    `dialogText`), `message` (`calendarNews`), `speed`, `view`, `sound`.
- `src/game/scenarios.ts` — `ScenarioDef` esteso (campi opzionali `script`,
  `presenter`, `resultsText`), sette scenari originali con script
  (`floodalert`, `powercrunch`, `greenhorizon`, `tidytown`, `growthspurt`,
  `quietstreets`, `parkparadise`), `scenarioHasScript`, `cleanScenarioDef`
  (nome 2–40, bersaglio > 0, mesi 1–240, premio 0–100.000, script validato e
  ripulito; se lo script è rotto lo scenario viene rifiutato).
- `src/game/city.ts` — `startScenario(id)` (scenari pronti), `startCustomScenario(def)`
  (scenario del creator), `startLibraryScenario(id)` (scenario della libreria
  della città), `stopScenario()`, `beginScenarioRuntime(def)`,
  `takeScenarioRequests()` (velocità, vista, suono per l'interfaccia),
  `saveScenarioToLibrary(raw)` (max 8, stesso id sostituisce),
  `removeScenarioFromLibrary(id)`, `scenarioData(src, arg)`, `scenarioInfo()`
  (per gli script: goal fatti/totali, elenco `goals` e `result`);
  `simulate` esegue `rt.start`/`rt.tick` a ogni giorno: `ended === 'won'` →
  stato won, premio accreditato e dialogo `scenario_won`; `lost` o scadenza →
  `scenario_lost`; `resolveDialog('news')` svuota il testo del dialogo;
  `newsTicker` mostra il ticker dello script (critico = emergenza 4, notevole
  = stato 3, banale = informazione 1) prima delle notizie normali.
- `src/game/persist.ts` — `CityState.scenarioRuntime` e
  `CityState.scenarioLibrary` (copia JSON, `cleanRuntime` per il runtime solo
  se lo scenario attivo ha uno script, `cleanScenarioDef` per libreria e
  scenario personalizzato, max 8 voci, voci rotte scartate); anche lo
  `scenario.custom` con script, presentatore e testo dei risultati resta.
- `src/game/share.ts` — `encodeScenarioShare`: `M3K1-S2-…` se lo scenario ha
  uno script, `M3K1-S-…` se è semplice; `decodeShare` legge entrambi.
- `src/components/ScenarioCreator.tsx` — finestra **✎ Scenario Creator** con
  cinque schede: **Overview** (nome, testo, mesi, premio, medaglia,
  presentatore, testo dei risultati e goal classico usato senza script),
  **Script Editor** (schede Add Goals / Add Ranks / Main, modello dei comandi
  con esempio, righe descritte con rientro e rimozione ✕, controllo di
  validità), **Managers** (goal, news ticker con priorità e max ripetizioni,
  variabili, rank, dialog text, presentatori), **Library** (scenari pronti e
  scenari salvati nella città con Load/Remove) e **Share code** (copia e
  importa `M3K1-S2-…`); pulsanti **Save to city library** e **Start scenario**.
- `src/components/CityGame.tsx` — pulsante **✎ Scenario Creator** nel pannello
  🎯 Scenarios, elenco **Your scenarios** (Start/Remove), obiettivi con
  segni di spunta e testo dei risultati nel pannello dello scenario attivo,
  finestra del dialogo dello script (testo e presentatore), richieste dello
  script applicate nel ciclo di simulazione (velocità, vista, suono),
  importazione dei codici che conserva script, presentatore e testo.

## Numeri nostri
- `DAYS_PER_MONTH` = 4; scadenza = `months × 4` giorni.
- Scenari pronti: 13 (`SCENARIOS`), di cui 7 con script; fino a 8 scenari
  salvati per città nella libreria (`scenarioLibrary`); uno scenario attivo
  per città.
- Tetti dello script (`SCRIPT_LIMITS`): 160 comandi per script, 12 goal, 16
  variabili, 8 ticker, 4 rank, `after` fino a 3600 giorni, 8 argomenti per
  condizione, annidamento comandi 4, condizioni 6 livelli.
- Variabili: nomi `[a-z][a-zA-Z0-9_]{0,15}`, valori arrotondati a 3 decimali,
  divisione per zero = 0, `rand` intero in `[min, max]` da `makeRng` con giorno
  e percorso (stesso seed → stesso risultato).
- Ticker: priorità `critical` (emergenza, 12 giorni), `notable` (stato),
  `trivial` (informazione); `max` ripetizioni per comando, contate per
  percorso.
- Eventi `after`: il timer si programma al primo giorno in cui il comando è
  incontrato (`giorno + giorni`) e scatta quando il giorno lo raggiunge.
- Dialogo: `dialog` apre `news` con testo (max 240) e presentatore (max 30);
  `message` scrive in `calendarNews` per 12 giorni.
- `give up`/scadenza: scenario perso senza premio; vittoria solo con
  `end won` dello script o con goal e target di uno scenario semplice.
- Obiettivo `clean` (scenari semplici): valore solo se `pollution <= 30`,
  altrimenti 0. Premio accreditato ai fondi alla vittoria.

## Casi limite
- Obiettivo non tra i 9: diventa `population`; `target <= 0`, `months < 1` o
  `> 240`, `reward` fuori 0–100.000: scenario rifiutato.
- Script con comando sconosciuto, variabile non valida, sorgente dati
  sconosciuta, argomento mancante per `count`/`dealActive`/`ordinance`, testo
  del ticker/dialogo/messaggio vuoto, confronto o suono sconosciuto: scenario
  rifiutato al salvataggio/avvio e codice rifiutato all'import; il caricamento
  dello stato tiene lo scenario semplice se lo script è rotto.
- Scenario già attivo: il nuovo lo sostituisce (uno solo per città).
- Scenario personalizzato con nome vuoto: rifiutato dal creator (2–40
  caratteri); un nome troppo corto mostra il messaggio di errore.
- `disasters: false` nella città: i disastri lanciati dallo script restano.
- Script senza comandi: lo scenario si comporta come semplice (goal classico).
- Codice `M3K1-S2-…` con base64 rotto: rifiutato (`decodeShare` → null).
- Salvataggio con più di 8 scenari in libreria: restano i primi 8; voci con
  id duplicato o dati rotti vengono scartate.

## Test
`tests/engine.test.ts`: «scenario script: script valido ripulito senza errori»,
«scenario script: errori segnalati con il percorso del comando», «scenario
script: script non oggetto rifiutato», «scenario script: valori fuori misura
riparati», «scenario script: modello dei comandi e descrizione per l'editor»,
«scenario script: rimozione del comando al percorso indicato», «scenario
script: manager di goal, variabili, ticker, rank e dialoghi», «scenario script:
Add Goals e Add Ranks girano una volta sola all'avvio», «scenario script:
variabili, dati della città e condizioni al primo giorno», «scenario script:
goal non fatto quando la condizione cambia e timer in attesa», «scenario script:
timer After, goal fatti e fine scenario con premio», «scenario script:
condizioni Any e Not con fine persa», «scenario script: aritmetica con
divisione per zero a 0», «scenario script: runtime riparato dal salvataggio»,
«scenario script: runtime vuoto per dati non validi», «scenario script:
scenario del creator avviato con Add Goals e Add Ranks», «scenario script:
Main gira ogni giorno, legge i dati della città e aggiorna i goal», «scenario
script: goal completati, fine scenario con premio e testo dei risultati»,
«scenario script: richieste di velocità, vista e suono lette una volta sola»,
«scenario script: dialogo, messaggio, disastro e squadre chiesti dallo
script», «scenario script: chiuso il dialogo dello script il testo si svuota»,
«scenario script: abbandonare lo scenario cancella runtime e notizie»,
«scenario script: ticker critico come emergenza e limite delle ripetizioni»,
«scenario script: ticker notevole come notizia di stato», «scenario script:
scenario della libreria con script, goal di Add Goals e rank», «scenario
script: il goal dello scenario segue i dati della città», «scenario script:
evento After di uno scenario della libreria chiede velocità e vista»,
«scenario script: cleanScenarioDef rifiuta valori e script non validi»,
«scenario script: cleanScenarioDef tiene script, presentatore e testo dei
risultati», «scenario script: codice M3K1-S2- per gli scenari con script»,
«scenario script: codice M3K1-S- per gli scenari semplici», «scenario script:
scenario salvato nella libreria della città», «scenario script: stesso id
sostituisce lo scenario in libreria», «scenario script: la libreria tiene al
massimo 8 scenari», «scenario script: scenario della libreria avviato con Add
Goals», «scenario script: libreria e runtime restano nel salvataggio»,
«scenario script: voci rotte della libreria scartate al caricamento»,
«scenario script: al caricamento restano al massimo 8 scenari in libreria»,
più i test degli scenari semplici e dei codici già presenti.
`tests/e2e.mjs`: nuovo test «scenario script: script a comandi, runtime e
libreria restano nel salvataggio» (PUT/GET con script, runtime e libreria,
permessi di un altro utente).
