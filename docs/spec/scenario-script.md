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
- Scenari pronti: 17 (`SCENARIOS`), di cui 8 con script; fino a 8 scenari
  salvati per città nella libreria (`scenarioLibrary`); uno scenario attivo
  per città. Target rivisti sul banco delle città di partenza (Hamlet, Town
  grid, Station square, un giorno simulato): nessuno vinto o perso il primo
  giorno e ognuno si vince giocando entro i mesi.

| Scenario | Goal | Target | Mesi | Note |
| --- | --- | --- | --- | --- |
| Boomtown | population | 3.000 | 60 | |
| Metropolis | population | 10.000 | 96 | |
| Balanced Books | funds | 60.000 § | 72 | con il tesoro giornaliero (punto 1) si vince in ~31 giorni su 288 |
| Working City | jobs | 3.500 | 60 | |
| Clean and Green | clean | 65% | 48 | approvazione ≥ 65 con inquinamento ≤ 30 |
| Land Rush | landvalue | **95%** | 48 | al giorno 1 valore 86–91; con parchi, piazza e inceneritore sale a 100 |
| City of Scholars | education | **85%** | 48 | al giorno 1 istruzione 25–70; una biblioteca porta a 92, college e università a 100 |
| A Long Life | health | 75 anni | 60 | |
| Charming City | aura | **70** | 60 | al giorno 1 aura 38–64 con le città di partenza complete; con parchi e musei sale a 100 |
| First Steps | script | pop ≥ 250, approvazione ≥ 50 | 36 | |
| Flood Alert | script | approvazione ≥ 50 e **92 giorni** di tenuta | 60 | `start` letto in Add Goals, `dy` = giorno − inizio; incendi al giorno ~46, tornado ~91 |
| Power Crunch | script | eccedenza energia ≥ 100, approvazione ≥ 60 | 48 | |
| Green Horizon | script | aura **≥ 65**, inquinamento aria ≤ 30 | 48 | al giorno 1 aura 37–56 |
| Tidy Town | script | rifiuti ≤ 40, approvazione ≥ 55 | 48 | |
| Growth Spurt | script | popolazione ≥ 5.000 | 72 | |
| Quiet Streets | script | traffico ≤ 30, popolazione ≥ 3.000 | 48 | |
| Park Paradise | script | 6 parchi, popolazione ≥ 2.000 | 48 | |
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
- Flood Alert: senza giocare l'approvazione scende (rifiuti, traffico,
  criminalità) e allo scadere si perde; con i servizi e l'approvazione al
  50% fino al giorno 92 si vince dopo il tornado.
- Land Rush e City of Scholars: con le città di partenza il valore del
  terreno (86–91%) e l'istruzione (70%) non bastano più; si vincono con
  parchi e monumenti (valore 95–100%) o con biblioteche, college e
  università (istruzione 92–100%).
- Green Horizon: l'aura delle città di partenza (37–56) resta sotto 65 e
  sale con parchi e musei (fino a 100).
- Charming City: con le città di partenza complete (edifici su terra libera)
  Station square dà aura 64 al giorno 1, contro il target di 70; sale con
  parchi e musei (fino a 100).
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
«scenari: nessuno è vinto o perso il primo giorno (banco delle città di
partenza)», «scenari: Land Rush, City of Scholars, Green Horizon e Flood
Alert non si vincono al giorno 1 e sì giocando»,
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
