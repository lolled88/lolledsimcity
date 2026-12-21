# Schede di specifica (docs/spec)

Ogni scheda descrive un'area del gioco Metropolis 3000: cosa dice il manuale di
riferimento (`SIMCITY3UN Manual.pdf`, citato per pagine), i numeri scelti da noi,
i casi limite e i test che li verificano. I numeri stanno tutti in
`src/game/balance.ts` (`BALANCE`, `DIFFICULTY_INFO`, `INVENTIONS`, `LOOKS`,
`DEFAULT_CITY_OPTIONS`): se cambia un numero, si aggiorna la scheda e il test.

Regole comuni:

- Tutto il testo di gioco è in inglese; README, commenti e schede sono in italiano.
- Nessun asset esterno: grafica procedurale, nessun nome, edificio o testo copiato.
- I salvataggi restano leggibili: `CityState` ha campi opzionali e `version`
  (oggi 7); un campo mancante prende il valore di riserva
  (`cleanCityOptions`), uno rotto viene riparato senza errori.
- Un work package per volta, con test del motore, scenecheck, e2e live, commit e
  push.

| Scheda | Area | WP | Stato |
| --- | --- | --- | --- |
| [city-options.md](city-options.md) | Nuova città, difficoltà, anno, grafica, stato v7 | WP-00, WP-01 | Fatto |
| [terrain.md](terrain.md) | Editor del terreno pre-partita e in gioco, acqua, alberi giganti, città di partenza, terreni predefiniti | WP-02 | Fatto |
| [finance.md](finance.md) | Tasse, bilancio, sussidi, prestiti, ordinanze, accordi vicini | WP-04 | Fatto |
| [transport.md](transport.md) | Strade, ponti (causeway/sospesi), gallerie, treni, metro, bus, on-ramp, usura e scioperi | WP-03 | Fatto |
| [planning.md](planning.md) | Zone R/C/I, densità, zone speciali, valore del terreno, domanda | WP-05 | Fatto |
| [buildings.md](buildings.md) | Catalogo ×10: 51 famiglie × 10 stili d'epoca, codici 110..619, blob v8 e palette | Catalogo ×10 | Fatto |
| [environment.md](environment.md) | Inquinamento aria/acqua, rifiuti, discarica, riciclaggio, termovalorizzazione | WP-04 | Fatto |
| [safety.md](safety.md) | Polizia, vigili del fuoco, carceri, incendi, disastri, soccorsi | WP-07 | Fatto |
| [neighbors.md](neighbors.md) | Vicini, Meet, petizioni, Impact Analysis, Rewards & Opportunities | WP-09 | Fatto |
| [hea.md](hea.md) | Salute, istruzione, EQ per età, aspettativa di vita, forza lavoro, aura, approvazione | WP-05 | Fatto |
| [utilities.md](utilities.md) | Energia, acqua, tubi, pompe, trattamento, dissalazione, centrali e usura | WP-04 | Fatto |
| [ui.md](ui.md) | Barra info, ticker, query, layer, mappe dati, snapshot, Help, tutorial, Exchange | WP-06, WP-11 | Fatto |
| [architect.md](architect.md) | Edifici personalizzati, editor a blocchi, sostituzione, Peek-a-boo | WP-08 | Fatto |
| [scenario-script.md](scenario-script.md) | Scenari, obiettivi, script a comandi, libreria, contenuti | WP-10 | Fatto |
| [exchange.md](exchange.md) | Exchange, tutorial guidato, glossario, FAQ, advisor Q&A | WP-11 | Fatto |
| [assets-reference.md](assets-reference.md) | Riferimento delle grafiche estratte da SimCity 3000 (solo studio, nessun asset nel repo) | Fase 0 grafiche | Fatto |
| [rendering.md](rendering.md) | Specifica visiva: griglia 2:1, luce, ombra, palette, finestre, LOD e dettagli Fase 2 | Fase 1–2 grafiche | Fatto / In corso |

## Come si verifica

1. Motore: `./tests/run.sh` (compila in `/tmp/sc3js` e lancia `tests/engine.test.js`).
2. Rendering: `npx tsc -p /tmp/scenecheck.tsconfig.json` e `node <scratchpad>/scenecheck.js`.
3. Tipi e lint: `npx tsc --noEmit`, `npx eslint src tests`.
4. E2E live: dopo il deploy, `BASE_URL=https://lolledsimcity.vercel.app node --test tests/e2e.mjs`.
