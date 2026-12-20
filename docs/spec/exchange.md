# Exchange, tutorial, glossario, FAQ e advisor Q&A

## R — Riferimento
SimCity Exchange pp. 198-200; SimLanguage glossary pp. 201-211; Advisor Q&A
pp. 121-126; Tutorial pp. 9-23; Scenario tutorials pp. 24-26.

## Regole del manuale (riscritte con parole nostre)
- **Exchange**: condividere città, scenari ed edifici tra sindaci (caricamento,
  elenco dei file, ricerca, download); un contenuto pubblicato si può togliere.
- **Tutorial**: undici passi guidati (avvio e caricamento, scelta dell'area,
  strade, zone RCI, energia, vita della città, acqua e rifiuti, protezione,
  finanze, mappe dati e grafici, disastro) più il tutorial degli scenari.
- **Glossario**: dizionario dei termini del gioco con definizioni brevi.
- **Advisor Q&A**: domande strategiche con risposte degli advisor.
- **FAQ**: domande frequenti su crescita, servizi, finanze, scenari ed
  Exchange.

## Cosa c'è oggi (WP-11)
- `src/game/exchange.ts` — modello e validazione dell'Exchange:
  - tipi `city`, `scenario`, `building`; `EXCHANGE_LIMITS` (nome 2–40,
    descrizione 160, ricerca 40, pagina 12 elementi, codice 24.000 caratteri,
    mappa 1.200.000, stato 200.000, 20 caricamenti per ora per utente);
  - `validateExchangeUpload(raw)` (async): scenario ed edificio passano come
    codice `M3K1-…` rivalidato (`decodeShare`, `cleanScenarioDef`,
    `cleanCustomBuilding`) e ricodificato (`M3K1-S2-…` per gli scenari con
    script, `M3K1-B2-…` per i progetti a blocchi); una città passa come mappa
    DEFLATE in base64 + stato JSON + misura del lotto: la mappa viene
    decodificata (`inflate` + `decodeCity`) e deve combaciare con il lotto
    (`plotW × plotH` settori); riepilogo `summary.detail` per l'elenco;
  - `cleanExchangeQuery` (tipo, testo, pagina 1..500), `likePattern` (%, _ e \
    escapati), `cleanSharedCityState` (azzera collegamenti, contratti, accordi
    e disastro attivo in arrivo da un'altra regione), `buildCityShare(city)`
    (blob base64 + stato + lotto), `cityShareSize(blob)`.
- `src/game/customBuilding.ts` — `cleanCustomBuilding` (nome 2–30, misura 1–3
  o 1–4 con progetto a blocchi, altezza 28–130, colori esadecimali, costo
  0–100.000, manutenzione 0–2.000, posti 0–1.000, energia/acqua −500..1.000,
  inquinamento 0–0,9): usata da `City` e dall'Exchange.
- `src/game/glossary.ts` — `GLOSSARY` (36 termini originali), `FAQ` (17
  domande strategiche), `ADVISOR_QA` (2 domande per ciascuno dei 7 advisor),
  `ADVISOR_ROLES`, `cleanSearch`, `searchGlossary`, `searchFaq`,
  `advisorQaFor`, `isAdvisorRole`.
- `src/game/tutorial.ts` — `TUTORIAL_STEPS` (11 passi con titolo, testo e
  selettore del controllo da evidenziare), `TUTORIAL_KEY` (`m3k-tutorial-v1`),
  `cleanTutorial`, `readTutorial`/`writeTutorial` (localStorage, non nel
  salvataggio), `tutorialStep`, `TUTORIAL_SCENARIO_ID` (`firststeps`).
- `src/game/scenarios.ts` — scenario guidato **First Steps** con script:
  goal "Keep approval at 50% or more" e "Reach 250 residents", rank
  "New Mayor", dialogo del secondo giorno, due ticker a 15 e 35 giorni, premio
  500 § alla fine.
- Database (`src/lib/db.ts`): tabella `exchange` (id, user_id, kind, name,
  description, payload jsonb, summary jsonb, downloads, created_at) con indici
  su tipo/data, utente e data di caricamento.
- API:
  - `GET /api/exchange?kind=&q=&page=` — elenco con autore, riepilogo,
    download, `mine`, totale e pagine (ricerca su nome e descrizione, `%` e `_`
    letterali);
  - `POST /api/exchange` — caricamento validato con `validateExchangeUpload`,
    limite di 20 caricamenti per utente nell'ultima ora (429 oltre);
  - `GET /api/exchange/[id]` — dettaglio con payload; con `?count=1` aumenta il
    contatore dei download;
  - `DELETE /api/exchange/[id]` — solo chi ha caricato l'elemento (404 per gli
    altri);
  - `POST /api/regions/[id]/cities/import` — importa una città condivisa in un
    lotto libero della regione: controlla proprietario della regione, lotto,
    misura del lotto uguale a quella della città, mappa decodificabile, lotto
    non occupato (409), inserisce la città con lo stato ripulito e aumenta i
    download.
- Interfaccia:
  - `src/components/Exchange.tsx` — finestra **🌐 Exchange** (in città e nella
    pagina delle regioni): schede Cities / Scenarios / Buildings, ricerca,
    pagina, contatore download, riepilogo, **⬆ Upload** (dalla città aperta:
    la città, gli scenari della libreria o il progetto attivo, i progetti
    dell'architetto; dalla pagina delle regioni: regione → città → contenuto),
    download (città: import nel primo lotto libero della regione scelta;
    scenario ed edificio: import diretto in città, oppure codice da copiare),
    **Delete** per i propri elementi; se dopo un Delete la pagina chiesta
    supera `pages`, l'elenco torna a `clampExchangePage(page, pages)` (ultima
    pagina piena) e ricarica una volta; il contatore mostra la pagina
    ripulita; «No shared … yet» compare solo a pagina 1 (a pagina oltre la
    prima vuota «No more … on this page.»);
  - `src/components/Tutorial.tsx` — overlay con scheda del passo, evidenzia
    del controllo vero (`data-tut` su palette, mappa, velocità, Budget,
    Layers, City data), barra dei passi, Back / Next / Skip tour, **Try First
    Steps** nell'ultimo passo; si apre da solo alla prima città (preferenza
    «Show tips at startup», tutorial non finito) o da Help;
  - `src/components/HelpPanel.tsx` — **Help** con schede Controls, Glossary e
    FAQ, ricerca per parola, pulsante **Start tutorial**; si apre dal pannello
    Help in città e da ❓ Help nella pagina delle regioni;
  - `src/components/CityGame.tsx` — pulsante 🌐 Exchange nella barra in alto,
    advisor con domande e risposte espandibili (Advisor Q&A) nel pannello
    Advisors, Help con il nuovo pannello, tutorial alla prima città;
  - `src/components/Workspace.tsx` — pulsanti 🌐 Exchange e ❓ Help
    nell'intestazione, con ricarica dell'elenco delle regioni dopo un import;
    Esc chiude Exchange e Help (con `useEscape`, anche in città) purché il
    fuoco non sia in un campo di testo.

## Numeri nostri
- `EXCHANGE_LIMITS`: nome 2–40, descrizione 160, ricerca 40, 12 elementi per
  pagina, 500 pagine al massimo, codice 24.000 caratteri, mappa 1.200.000
  caratteri base64, stato 200.000 caratteri, 20 caricamenti all'ora per utente.
- `summary.detail`: scenari `mesi · premio · script`; edifici
  `misura×misura · altezza · costo · progetto a blocchi`; città
  `lotto in settori · abitanti · anno`.
- Tutorial: 11 passi; 10 controlli evidenziati (`map`, `view`, `transport`,
  `zones`, `utilities`, `civic`, `data`, `dispatch`, `budget`, `layers`); stato
  salvato nel browser con `{ done, step }`.
- Glossario: 36 termini; FAQ: 17 domande; advisor Q&A: 14 domande (2 per
  ruolo).
- Download: contatore aumentato a ogni `GET /api/exchange/[id]?count=1` e a
  ogni import di città.
- Import città: lo stato perde collegamenti, contratti, accordi e disastro
  attivo; la mappa resta quella condivisa; il nome resta quello dell'elemento.

## Casi limite
- Caricamento con nome fuori 2–40 caratteri, tipo sconosciuto, codice di
  condivisione non valido, codice oltre 24.000 caratteri, stato mancante o
  oltre 200.000 caratteri, mappa non base64, mappa che non si decodifica,
  misura del lotto mancante o fuori 1..4, mappa che non combacia con il lotto:
  rifiutato con un messaggio (400).
- Oltre 20 caricamenti in un'ora: 429 finché non passa un'ora.
- Import in un settore che non è l'inizio di un lotto, in un lotto di misura
  diversa, con `exchangeId` non trovato o non di tipo città: 400/404; lotto
  già occupato: 409; regione di un altro utente: 404.
- `DELETE` di un elemento non proprio o inesistente: 404.
- Elenco: pagina chiesta oltre `pages` (per esempio dopo un Delete) →
  l'elenco torna a `clampExchangePage(page, pages)` e ricarica; con una
  ricerca attiva resta il messaggio «Nothing matches …». `pages` 0 o negativo
  conta come 1, pagina 0 come 1.
- Elenco o caricamento senza accesso: 401; database non configurato: 503.
- Ricerca con `%` o `_`: trattati come caratteri letterali (LIKE escapato).
- Tutorial: passo fuori intervallo o stato rotto → riparte dal passo 0; il
  tutorial non tocca il salvataggio della città; con «Show tips at startup»
  spento non si apre da solo (resta in Help).
- Scenari ed edifici scaricati senza una città aperta: si ottiene il codice di
  condivisione (textarea + Copy code); in città lo scenario si avvia subito e
  l'edificio entra nei progetti (al massimo 10).
- Scenari con script: `M3K1-S2-…`; scenari semplici: `M3K1-S-…`; progetti a
  blocchi: `M3K1-B2-…`.

## Test
`tests/engine.test.ts`: «glossario: voci complete, uniche e ricerca per
parola», «FAQ: domande uniche, ricerca e advisor Q&A per ruolo», «tutorial:
undici passi con id unici, testi e controlli da evidenziare», «tutorial: stato
salvato ripulito (passo fuori intervallo e dati rotti)», «tutorial: scenario
guidato First Steps con goal, rank e presentatore», «tutorial: il dialogo
guidato arriva il secondo giorno (evento After)», «Exchange: parametri di
ricerca e pagina ripuliti», «Exchange: pagina oltre l'ultima riportata
all'ultima pagina» (`clampExchangePage`: 3 su 2 → 2, 5 su 0 → 1, 0 su 4 → 1),
«Exchange: scenario caricato con codice M3K1-S2- e
riepilogo», «Exchange: caricamenti non validi rifiutati con un messaggio»,
«Exchange: edificio semplice e a blocchi validati», «Exchange: città condivisa
con mappa decodificata e lotto combaciante», «Exchange: città malformate
rifiutate (lotto, mappa, stato e dimensione)», «Exchange: lo stato importato
azzera i legami con i vicini della regione di origine», «Exchange: progetto
dell'architetto ripulito (misura, altezza, colore e costo)».
`tests/e2e.mjs`: nuovo test «Exchange: carica città, scenari ed edifici,
cerca, scarica, importa e cancella» (permessi, validazione, ricerca, conteggio
download, import in un'altra regione, lotto occupato, rimozione).
La prova dal vivo (pagina temporanea con il componente `Exchange` e un finto
server da 13 elementi, 12 per pagina, poi tolta): pagina 1 → «1 / 2» con 12
elementi; Next → pagina 2 → «2 / 2» con 1 elemento; Delete → la pagina 2
risponde vuota con `pages` 1, l'elenco torna a pagina 1 (richieste: 1, 2, 2,
1), contatore «1 / 1», lista piena e nessun «No shared cities yet».
