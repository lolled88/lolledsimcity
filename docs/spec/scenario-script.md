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
  (If/IfElse/And/Or/Begin Block/End Block/Equal/Greater Than/Not Equal/All
  Goals Met), goal (Add Goal/Mark Goal Status/Goal Status Is), dati città
  (aura, crime, land value, mesi trascorsi, inquinamento aria/acqua/rifiuti,
  popolazione, aliquote RCI, eccedenze, debito, traffico, fondi, data),
  strutture (contatori, Near, senza energia/acqua), vicini (accordi), ordinanze,
  disastri, presentazione (dialogo, messaggio, news ticker, muovi/zoom, suono,
  velocità), esiti (risultati, fine scenario, premio).
- **Condivisione**: codice `M3K1-S-…` con import/export; libreria di scenari;
  preparazione per il caricamento (salva scenario + città di partenza).

## Cosa c'è oggi (`src/game/scenarios.ts`, `city.ts`, `CityGame.tsx`)
- `ScenarioDef`: `id`, `name`, `brief`, `goal` (`population`, `jobs`,
  `approval`, `funds`, `clean`, `landvalue`), `target`, `months` (1–240, 4
  giorni ciascuno), `reward` (0–100.000), `medal` (gold/silver/bronze);
  6 scenari (`SCENARIOS`) con obiettivo unico e scadenza.
- `City.startScenario`/`stopScenario`/`scenarioInfo`: avanzamento e giorni
  rimasti; vittoria → premio + dialogo `scenario_won`; tempo scaduto →
  `scenario_lost`; stato salvato in `CityState.scenario`.
- Scenari personalizzati (`startCustomScenario`): nome, obiettivo, bersaglio,
  mesi, premio, medaglia; validazione; definizione salvata nello `state` e
  condivisa con `encodeScenarioShare`/`decodeShare` (codice `M3K1-S-…`).
- `CityGame.tsx`: pannello 🎯 Scenario con elenco, avvio, avanzamento,
  abbandono, creazione e condivisione; dialogo di vittoria/fallimento.
- `CITY_STATE_VERSION` 7, `state.version` 7: gli scenari restano come prima.

## Numeri nostri
- `DAYS_PER_MONTH` = 4; scadenza = `months × 4` giorni.
- Scenari pronti: 6 (`SCENARIOS`), più uno personalizzato attivo per città.
- Obiettivo `clean`: valore solo se `pollution <= 30`, altrimenti 0.
- Premio accreditato ai fondi alla vittoria; medaglia nel risultato.
- **Comandi e runtime** (WP-10): nuovo modulo `scenarioScript.ts` (script
  tipizzato, validazione, esecuzione, salvataggio in `M3K1-S2-…`) e
  `scenarioRuntime.ts` (trigger giornalieri/orari, `Repeat Regular`, Eventi a
  tempo, disastri programmati, `Set Scenario Speed`, `Offer Reward`,
  `End Scenario`); `CityState.scenario` avrà campi opzionali per non rompere
  i salvataggi attuali (`id`, `started`, `status`, `custom`).

## Casi limite
- Obiettivo non tra i 6: rifiutato.
- `target <= 0`, `months < 1` o `> 240`, `reward` fuori 0–100.000: rifiutati.
- Scenario già attivo: il nuovo lo sostituisce (uno solo per città).
- Scenario personalizzato con nome vuoto: diventa `Custom scenario`.
- Scenario con `disasters: false` nella città: i disastri dello scenario (se
  previsti in WP-10) restano; oggi gli scenari non chiamano disastri.
- Script a comandi, variabili, rank, news ticker, presentatori e libreria
  completa: WP-10.

## Test
`tests/engine.test.ts`: «scenari: elenco con obiettivi, scadenze e premi»,
«scenari: avvio di uno scenario valido e rifiuto di uno sconosciuto», «scenari:
obiettivo raggiunto, premio e dialogo di vittoria», «scenari: il dialogo di
vittoria si chiude», «scenari: tempo scaduto, scenario fallito», «scenari: lo
scenario resta nel salvataggio», «scenari personalizzati: avvio con valori
validi», «scenari personalizzati: valori non validi rifiutati», «scenari
personalizzati: obiettivo raggiunto con premio», «scenari personalizzati:
definizione e stato restano nel salvataggio», «comunità: codice scenario
codifica e decodifica», «comunità: uno scenario condiviso si importa e parte»,
«comunità: codici non validi rifiutati».
`tests/e2e.mjs`: lo stato con `scenario` (id, started, status) e `version` 7
resta dopo il PUT/GET.
