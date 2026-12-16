# SimCity 3000 Unlimited — analisi della guida Prima e confronto con Metropolis 3000

Fonte: *SimCity 3000 Unlimited — Prima's Official Strategy Guide* (Greg Kramer, Prima Games, 2000, 545 pagine, ISBN 7615-2984-5), documento Scribd <https://www.scribd.com/doc/303581554/SimCity-3000-Unlimited-Prima-Guide>. L'indice completo del volume è stato estratto dal documento; i capitoli sono elencati sotto con l'intervallo di pagine, seguiti dal confronto con il nostro motore e dal piano di sviluppo.

## 1. Struttura del libro, capitolo per capitolo

| Parte | Capitolo | Pagine | Contenuto | Stato in Metropolis 3000 |
| --- | --- | --- | --- | --- |
| Intro | Introduction | 1–6 | Filosofia del gioco, il ruolo del sindaco | Documentato nel README |
| Parte 1 — Introduction to City Creation | 1. New City Options | 8–11 | Scelta del sito, terreno, città nuova | **Fatto**: settore 256×256 rigenerato dal seed, 16×16 settori nella regione |
| | 2. Basic Landscaping | 12–17 | Alzare/abbassare/livellare, alberi | **Fatto**: raise/lower/level/tree, quota e spiagge |
| | 3. Basic City Building | 18–50 | Strade, zone R/C/I, energia, acqua, servizi | **Fatto**: strade con rampe e ponti, zone con densità, reti, edifici |
| | 4. Vital Information | 51–61 | Bilancio, finestre informative, query | **Fatto**: bilancio, query tile, pannello dati, ticker |
| | 5. Causes and Effects | 62–82 | Come le scelte influenzano valore, traffico, inquinamento | **Fatto**: land value, pollution, traffic, RCI, servizi |
| | 6. Summary of Quick Tips | 83–88 | Consigli rapidi | **Parziale**: advisor e ticker con suggerimenti |
| Parte 2 — Preparing for Your City | 7. Landscaping | 90–97 | Paesaggio avanzato, acqua, dislivelli | **Fatto**: fiumi, laghi, spiagge, plateau, viste ruotate |
| | 8. Getting Information | 98–111 | Query, overlay dati, grafici | **Fatto**: overlay reti/valore/inquinamento/traffico/RCI |
| | 9. Budgeting and Finance | 112–126 | Tasse, prestiti, spese, entrate | **Fatto**: 32 knob (tasse e regolamenti), bilancio giornaliero |
| | 10. Zoning | 127–150 | Zone R/C/I, densità, lotti | **Fatto e ampliato**: lotti 1×1, 2×1, 1×2, 2×2, 3×1, 1×3, 3×2, 2×3, 3×3, 4×2, 2×4, 4×3, 3×4, 4×4 |
| | 11. Demand | 151–173 | Domanda RCI, occupazione, pendolarismo | **Fatto**: domanda RCI, posti di lavoro, flussi tra settori vicini |
| | 12. Development | 174–195 | Crescita, livelli, edifici | **Fatto**: 4 livelli R/C, 3 I, 16 varianti per zona/livello, progetto per ogni lotto |
| Parte 3 — Structures and Effects | 13. Land Value | 197–213 | Valore del terreno e fattori | **Fatto**: parchi, servizi, inquinamento, centro città, lotti di pregio |
| | 14. Pollution | 214–235 | Sorgenti e diffusione | **Fatto**: fabbriche, centrali, traffico, diffusione regionale |
| | 15. Crime | 236–248 | Criminalità e protezione | **Parziale**: stazioni di polizia, statistiche, eventi |
| | 16. Aura | 249–262 | Effetto "aura" di edifici e quartieri | **Da fare**: non modellato (solo land value) |
| Parte 4 — Departments | 17. Utilities | 264–292 | Acqua, energia, reti, rifiuti, copertura | **Fatto e ampliato**: vista sotterranea, copertura, tubi, torri, pompaggio, rifiuti |
| | 18. Transportation | 293–318 | Strade, ponti, treni, metropolitana, porto, aeroporto | **Fatto e ampliato**: rampe, ponti con impalcato e piloni, rail, subway, porto, aereo |
| | 19. Public Safety | 319–333 | Polizia, vigili del fuoco, disastri | **Parziale**: stazioni, squadre di soccorso, disastri |
| | 20. Health | 334–342 | Ospedali, salute | **Fatto**: ospedale, copertura, statistiche |
| | 21. Education | 343–354 | Scuole, biblioteche, università | **Fatto**: scuola, università, biblioteca, livello educativo |
| | 22. Recreation | 355–358 | Parchi, sport, cultura | **Fatto**: parco, piazza, stadio, teatro, museo, cattedrale, ruota panoramica |
| | 23. Ordinances | 359–362 | Regolamenti comunali | **Fatto**: regolamenti nei knob del bilancio |
| | 24. Neighbors | 363–377 | Città vicine, collegamenti, contratti | **Fatto e ampliato**: domanda di collegamento al confine, cartello con il nome, pezzo di rete nella città vicina, flussi e accordi |
| | 25. Business Deals | 378–385 | Accordi commerciali tra città | **Parziale**: accordi energia/acqua/rifiuti con i vicini |
| | 26. Disasters | 386–407 | Incendi, tornado, terremoti, UFO, rivolte, meltdown | **Fatto**: eventi con squadre di soccorso e disastri attivi |
| | 27. Rewards | 408–420 | Premi e regali della Fondazione | **Fatto**: City Arch, reattore, donazioni, sblocchi |
| | 28. Landmarks | 421–429 | Monumenti e edifici unici | **Fatto**: Arco, ruota, piramide, torre TV, cattedrale, museo |
| | 29. Timeline of All Date-Activated Events | 430–431 | Eventi legati alla data | **Da fare**: eventi calendario |
| | 30. Special Report: Attracting Clean Industry | 432–441 | Industria pulita | **Parziale**: vento, solare, fusione, riciclaggio, inceneritore |
| Parte 5 — Unlimited City Creation | 31. New Features of SimCity 3000 Unlimited | 443–446 | Novità della versione Unlimited | **Parziale**: contenuti originali, niente Building Architect |
| | 32. Scenarios | 447–477 | Scenari con obiettivi | **Da fare** |
| | 33. Making Your Own Scenario | 478–487 | Editor di scenari | **Da fare** |
| | 34. Building Architect Plus | 488–501 | Editor di edifici | **Da fare** |
| | 35. The SimCity Community | 502–504 | Comunità e condivisione | **Da fare** |
| Appendici | A. Cheats and Secrets | 505–509 | Trucchi e segreti | **Da fare** (solo scorciatoie da tastiera) |
| | B. Building Directory | 510–545 | Catalogo edifici con costi e requisiti | **Parziale**: catalogo in `src/game/buildingTypes.ts` |

## 2. Punti sviluppati in questo aggiornamento

1. **Collegamenti ai confini (cap. 24, Neighbors)** — quando una strada, una linea elettrica o una conduttura dell'acqua tocca il bordo del settore e accanto c'è una città fondata, il gioco chiede se collegarsi. Se si accetta:
   - nella città attuale nasce un **cartello** con il nome della città collegata (strada blu, corrente ambra, acqua azzurra; bordo chiaro se il collegamento è in arrivo);
   - il collegamento viene salvato nello `state` della città (`connections`) e lo stradario del vicino lo legge al caricamento successivo;
   - la **città vicina** vede entrare dal proprio confine un **pezzo di strada/rete** (fino a 4 tile verso l'interno, solo su terreno libero) e il cartello con il nome della città che l'ha collegata.
   - API: `GET /api/cities/[id]` restituisce `neighbors` con `id`/`name` e `incoming` con i tile tradotti sul bordo opposto.
2. **Vista sotterranea delle condutture (cap. 17, Utilities)** — con lo strumento Water Pipe la vista si attiva da sola; c'è anche il pulsante **Underground pipe view** nel menu Utilities:
   - velo scuro sulla superficie, tubi come linee e nodi azzurri con alone di copertura locale;
   - zone rifornite evidenziate in azzurro, zone a secco in rosso;
   - linee elettriche in giallo;
   - ellissi di copertura degli impianti (torri dell'acqua, stazioni di pompaggio, centrali) al raggio reale in tile;
   - anteprima azzurra delle condutture in posa durante il trascinamento.
3. **Menu per categoria con sottosezioni (interfaccia)** — le palette ora mostrano sottotitoli e gruppi separati: Utilities → **Water**, **Power**, **Waste**; Transport → **Roads**, **Rail & Transit**, **Air & Sea**; Civic → **Safety**, **Health**, **Education**, **Parks & Culture**; Landscape → **Terrain**, **Greenery**; Specials → **Landmarks**.
4. **Lotti della città più grandi e rettangolari (cap. 10 e 12)** — oltre ai 2×2 e 3×3 dedicati: 2×1, 1×2, 3×1, 1×3, 3×2, 2×3, 4×2, 2×4, 4×3, 3×4, 4×4. I lotti grandi nascono solo nei quartieri di pregio; ogni forma ha un progetto generico su misura (villette, condomini, torri su podio, negozi, uffici, capannoni, fabbriche) e i lotti rettangolari restano tali anche ruotando la vista di 90°.
5. **Vista regione (cap. 7 e 8)** — rilievo ombreggiato a luce da nord-ovest, acque profonde/chiare, spiagge umide, fiumi vettoriali con sponde, autostrade e ferrovie regionali, griglia, scala, rosa dei venti, mini-mappa nelle schede delle regioni, settore sotto il mouse con il terreno dominante.
6. **Login e logo** — nuovo marchio isometrico (componente `Logo`, icona SVG `src/app/icon.svg`), schermata di accesso a due colonne con presentazione, validazione inline, mostra/nascondi password, indicatore di robustezza e stato di attesa.

## 3. Backlog prioritizzato (dal confronto con la guida)

| Priorità | Funzione | Capitolo | Note |
| --- | --- | --- | --- |
| Alta | Accordi commerciali completi (vendita/acquisto con penali e scadenze) | 25 | Oggi ci sono solo energia/acqua/rifiuti con i flussi dei vicini |
| Alta | Aura dei quartieri | 16 | Modello separato dal land value, effetto su crescita e criminalità |
| Alta | Scenari con obiettivi | 32 | Obiettivi a tempo, medaglie, punteggio |
| Media | Editor di scenari | 33 | Regole e condizioni salvabili |
| Media | Eventi legati alla data | 29 | Calendario (feste, ricorrenze) |
| Media | Industria pulita e certificazioni | 30 | Incentivi, sgravi, domanda |
| Media | Criminalità più profonda | 15 | Quartieri, pattuglie, carceri |
| Bassa | Building Architect Plus | 34 | Editor di edifici condivisibili |
| Bassa | Comunità e condivisione | 35 | Scambi di città e scenari |
| Bassa | Trucchi e segreti | App. A | Comandi speciali |

## 4. Verifica

- `npx tsc --noEmit -p tsconfig.json`
- `npx eslint src tests`
- `./tests/run.sh` (motore puro, incluso il round-trip dei collegamenti e dei lotti rettangolari)
- `scenecheck.js` (rendering: lotti 2×1…4×4, vista sotterranea, cartelli dei collegamenti)
- `node --test tests/e2e.mjs` sul sito pubblicato (API: `incoming` dei vicini e `connections` nello stato)
