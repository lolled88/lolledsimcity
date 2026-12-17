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
| | 16. Aura | 249–262 | Effetto "aura" di edifici e quartieri | **Fatto**: aura 0–100 da parchi, cultura, servizi, inquinamento e criminalità, effetto su valore e approvazione, overlay "Neighborhood aura" |
| Parte 4 — Departments | 17. Utilities | 264–292 | Acqua, energia, reti, rifiuti, copertura | **Fatto e ampliato**: vista sotterranea, copertura, tubi, torri, pompaggio, rifiuti |
| | 18. Transportation | 293–318 | Strade, ponti, treni, metropolitana, porto, aeroporto | **Fatto e ampliato**: rampe, ponti con impalcato e piloni, rail, subway, porto, aereo |
| | 19. Public Safety | 319–333 | Polizia, vigili del fuoco, disastri | **Parziale**: stazioni, squadre di soccorso, disastri |
| | 20. Health | 334–342 | Ospedali, salute | **Fatto**: ospedale, copertura, statistiche |
| | 21. Education | 343–354 | Scuole, biblioteche, università | **Fatto**: scuola, università, biblioteca, livello educativo |
| | 22. Recreation | 355–358 | Parchi, sport, cultura | **Fatto**: parco, piazza, stadio, teatro, museo, cattedrale, ruota panoramica |
| | 23. Ordinances | 359–362 | Regolamenti comunali | **Fatto**: pannello Budget diviso in Taxes, Services, Subsidies e Ordinances (32 regolamenti) |
| | 24. Neighbors | 363–377 | Città vicine, collegamenti, contratti | **Fatto e ampliato**: domanda di collegamento al confine, cartello con il nome, pezzo di rete nella città vicina, flussi e accordi |
| | 25. Business Deals | 378–385 | Accordi commerciali tra città | **Fatto**: contratti con ogni città vicina per energia, acqua e rifiuti (vendita o acquisto), durata 2 anni (96 giorni), ricavi sull'eccedenza, capacità acquistata, penale di annullamento, scadenza con avviso, massimo 6 attivi, pannello nel Budget |
| | 26. Disasters | 386–407 | Incendi, tornado, terremoti, UFO, rivolte, meltdown | **Fatto**: eventi con squadre di soccorso e disastri attivi |
| | 27. Rewards | 408–420 | Premi e regali della Fondazione | **Fatto**: City Arch, reattore, donazioni, sblocchi |
| | 28. Landmarks | 421–429 | Monumenti e edifici unici | **Fatto**: Arco, ruota, piramide, torre TV, cattedrale, museo |
| | 29. Timeline of All Date-Activated Events | 430–431 | Eventi legati alla data | **Fatto**: 7 ricorrenze annuali (capodanno, primavera, estate, raccolto, costumi, elezioni, luci d'inverno) con cassa, approvazione e notizia, una sola volta l'anno |
| | 30. Special Report: Attracting Clean Industry | 432–441 | Industria pulita | **Fatto**: statistica `clean` 0–100 da vento, solare, fusione, riciclaggio, inceneritore, inquinamento, istruzione e regolamenti verdi; effetto su valore del terreno, aura e approvazione |
| Parte 5 — Unlimited City Creation | 31. New Features of SimCity 3000 Unlimited | 443–446 | Novità della versione Unlimited | **Parziale**: contenuti originali, niente Building Architect |
| | 32. Scenarios | 447–477 | Scenari con obiettivi | **Fatto**: 6 scenari con obiettivo, scadenza in mesi, medaglia, premio, progressione, dialogo di vittoria/fallimento e salvataggio |
| | 33. Making Your Own Scenario | 478–487 | Editor di scenari | **Fatto**: costruttore di scenari personalizzati (nome, obiettivo, bersaglio, mesi, premio) con validazione, avvio, stato e salvataggio |
| | 34. Building Architect Plus | 488–501 | Editor di edifici | **Fatto**: progettazione di edifici personalizzati (nome, 1×1–3×3, altezza, due colori, costo, manutenzione, posti di lavoro, energia, acqua, inquinamento, monumento), fino a 10 progetti, piazzamento sulla mappa, sprite dedicato, effetto su reti/simulazione/valore/aura, salvataggio e rimozione |
| | 35. The SimCity Community | 502–504 | Comunità e condivisione | **Fatto**: codici di condivisione `M3K1-B-…` e `M3K1-S-…` per edifici e scenari (copia negli appunti, import con rivalidazione) |
| Appendici | A. Cheats and Secrets | 505–509 | Trucchi e segreti | **Fatto**: 4 codici segreti digitati con Shift (goldenkey, greencity, boomtown, calmharbor) e elenco nei Controls |
| | B. Building Directory | 510–545 | Catalogo edifici con costi e requisiti | **Parziale**: catalogo in `src/game/buildingTypes.ts` e progetti personalizzati |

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
7. **Aura dei quartieri (cap. 16)** — statistica `aura` 0–100 calcolata da parchi, piazze, biblioteche, musei, teatri, cattedrali, stadi, torri TV e monumenti, meno inquinamento, rifiuti, criminalità e business; entra in valore del terreno e approvazione; overlay dedicato "Neighborhood aura" nella mappa dati e griglia 64×64 con contributi negativi dell'industria.
8. **Scenari (cap. 32)** — nuovo modulo `src/game/scenarios.ts` con 6 scenari (Boomtown, Metropolis, Balanced Books, Working City, Clean and Green, Land Rush): obiettivo, scadenza in mesi (4 giorni ciascuno), medaglia, premio in denaro; pannello 🎯 Scenario nella barra in basso per scegliere, seguire la barra di avanzamento, vedere i mesi rimasti, abbandonare o pulire; dialoghi di vittoria/fallimento e stato salvato nello `state`.
9. **Eventi del calendario (cap. 29)** — 7 ricorrenze annuali (New Year Festival, Spring Cleanup, Summer Festival, Harvest Fair, Costume Night, City Elections, Winter Lights): si attivano una sola volta per anno nel mese giusto (chiave `anno:id` salvata), danno cassa e approvazione, le elezioni premiano o puniscono in base all'approvazione, e la notizia compare nel ticker per ~16 giorni.
10. **Ordinances e bilancio (cap. 23)** — il pannello Budget ora separa le sezioni **Taxes**, **Services**, **Subsidies** e **Ordinances** con i 32 regolamenti.
11. **Accordi commerciali con i vicini (cap. 25)** — per ogni città vicina si possono firmare contratti di **vendita** o **acquisto** di energia, acqua e rifiuti: durata 2 anni (24 mesi), vendita dell'eccedenza di energia (+10% del surplus fino a 240 §/giorno) e acqua (+7% fino a 220 §/giorno), rifiuti presi dai vicini (+45 §/giorno, +4 di carico), acquisto di energia (+200 di capacità, −90 §/giorno), acqua (+160, −55 §/giorno) e smaltimento rifiuti (−40 §/giorno, +12 di smaltimento); annullamento con penale di 300 §, massimo 6 contratti attivi, scadenza con dialogo `deal_expired` e persistenza nello `state`.
12. **Industria pulita (cap. 30)** — statistica `clean` 0–100 da turbine eoliche, campi solari, fusione, riciclaggio, inceneritore, inquinamento, istruzione e regolamenti verdi; incide su valore del terreno, aura e approvazione; nuova riga "Clean industry" nel pannello City data.
13. **Editor di scenari (cap. 33)** — nel pannello 🎯 Scenario si può costruire uno scenario su misura: nome, obiettivo (popolazione, posti di lavoro, approvazione, fondi, città pulita, valore del terreno), bersaglio, mesi e premio; validazione dei valori, avvio, barra di avanzamento e salvataggio della definizione nello `state`.
14. **Building Architect Plus (cap. 34)** — pannello 🏗️ Architect: nome, misura 1×1–3×3, altezza 28–130 px, colori di pareti e tetto, costo, manutenzione, posti di lavoro, energia e acqua (positive producono, negative consumano), inquinamento e flag monumento; fino a 10 progetti salvati nello `state`, piazzamento a griglia su tile liberi con addebito del costo, sprite dedicato (facciate a finestre o vetrate, coronamento, antenna, ingresso), inserimento nella simulazione (lavoro, manutenzione, reti, inquinamento, valore e aura), salvataggio nel blob mappa con codici 100–109 e rimozione solo dopo aver raso al suolo gli edifici.
15. **Comunità (cap. 35)** — codici di condivisione `M3K1-B-…` (edificio) e `M3K1-S-…` (scenario) in `src/game/share.ts`: copia negli appunti dal pannello Architect o Scenario, incolla in “Community share codes” per importare con rivalidazione dei valori.
16. **Trucchi e segreti (App. A)** — quattro codici digitati tenendo premuto Shift: `goldenkey` (+10.000 §), `greencity` (rifiuti a zero, regolamenti verdi al 100%, approvazione +10), `boomtown` (sussidi RCI al 100%, +5.000 §), `calmharbor` (nessun disastro per 480 giorni); elenco nel pannello Controls.

## 5. Revisione profonda del gameplay (confronto con lo screenshot SC3000)

- **Icone e sottopalette annidate**: la barra a destra usa ora icone SVG pittografiche dedicate (vista, paesaggio, zone, trasporti, utilities, servizi civici, speciali, soccorso, ruspa) al posto delle emoji; le sottopalette sono ad accordion con icone di sezione (Water, Power, Waste, Roads, Rail & Transit, Air & Sea, Safety, Health, Education, Parks & Culture, Terrain, Greenery, Landmarks): cliccando Utilities si aprono le sezioni annidate e solo quella scelta mostra gli strumenti.
- **Richiesta di collegamento al confine**: il confine della città è disegnato con linea tratteggiata dorata e, per ogni città vicina non ancora collegata, compare un cartello con freccia e nome sul punto di confine corrispondente; se il tracciato tocca il bordo il gioco richiede i vicini freschi al server e mostra la domanda di collegamento. Se oltre il confine non c'è ancora una città si può collegarsi lo stesso: il collegamento resta **in attesa** sul settore adiacente (`neighborX`/`neighborY`, senza id/nome) e il cartello prende il nome quando la città vicina nasce e riceve il pezzo di rete. Vale per strada (tutte le varianti), elettricità e acqua.
- **Reti come layer indipendenti**: acqua (`City.pipes`) ed elettricità (`City.wires`) vivono in livelli dedicati (codec v5 con flag e migrazione automatica dei vecchi salvataggi), indipendenti dalla superficie: passano sotto/sopra strade, zone, edifici, alberi e acqua (il tubo solo a terra, la linea anche sull'acqua; niente su roccia). Zone ed edifici possono essere piazzati sopra tubi e linee, e tubi e linee si possono posare sotto/sopra di essi. La ruspa su un tile vuoto rimuove prima il tubo e poi la linea; su strada/edificio rimuove solo la superficie. Reti, overlay, minimappa, query, vista sotterranea e anteprima leggono i layer.
- **Varianti di trasporto (cap. 7)**: oltre alla strada normale (`road`, 10 §, capacità 10) ci sono **street** (6 §, capacità 5, asfalto stretto senza mezzeria), **avenue** (25 §, capacità 30, spartitraffico alberato e corsie laterali), **highway** (40 §, capacità 60, doppia linea gialla e bordi bianchi, non dà accesso diretto alle zone: servono street, road o avenue) e **railtrack** (15 §, capacità 12, solo terreno libero, non sull'acqua, massicciata con traversine e due rotaie). Le varianti stradali si possono potenziare l'una nell'altra, costruiscono ponti sull'acqua (costo `bridge` della variante) e riducono il traffico in proporzione alla capacità; la capacità totale della città somma i valori `ROAD_INFO[k].capacity` dei tile. Palette Transport → Roads (Street, Road, Avenue, Highway) e Rail & Transit (Rail Track); lo strumento Road accetta anche street/avenue/highway come collegamenti al confine.
- **Lotti piccoli per le case residenziali**: le zone residenziali di livello 1 usano al massimo lotti 1×2 o 2×1 (area ≤ 2); dal livello 2 in su tornano le forme più grandi (3×3, 4×3, 4×4 secondo il livello).
- **Grafica delle varianti**: asfalto più chiaro per street, più scuro per highway; marciapiedi più larghi per street; spartitraffico verde con alberi per avenue; doppia linea gialla e bordi bianchi per highway; corsie tratteggiate per avenue; massicciata, traversine e rotaie per railtrack; pali delle linee elettriche disegnati sopra qualunque superficie; anteprima della rete in posa colorata (azzurro per l'acqua, giallo per l'elettricità); minimappa, query e overlay reti con colori dedicati a street/avenue/highway/railtrack e ai layer.
- **Fasi di costruzione**: gli edifici appena piazzati e i lotti di zona dopo ogni crescita mostrano per alcuni giorni un cantiere in fasi (fondamenta, struttura che cresce, ponteggio, gru a torre, cartello e barra di avanzamento) prima dello sprite finito; i tempi sono salvati nello stato (`zoneStamps` recenti e `ages`).
- **Lotti al massimo spazio**: la scelta del lotto prova prima le forme più grandi che entrano nel terreno della zona (2×2 per il livello 1, fino a 3×3 per il livello 2, 4×3/3×4 per il livello 3, 4×4 per il livello 4, incluse le forme rettangolari) senza dipendere dal valore del quartiere e ammettendo anche tile della stessa zona non ancora cresciuti.
- **Popolazione e RCI sempre visibili (come SC3000)**: la barra in basso mostra sempre `Pop: …` accanto al nome della città e un indicatore RCI compatto con tre barre (R verde, C azzurra, I ambra) sopra/sotto la linea dello zero; il tooltip riporta i valori numerici e un clic fa scorrere le mappe della domanda (tutte le aree → R → C → I → normale). Il pannello City data spiega la domanda (“what the city wants”) e la griglia dati espone le tre aree separate (`rciR`, `rciC`, `rciI`) usate dalle mappe “RCI demand (all areas)”, “Residential demand (R)”, “Commercial demand (C)” e “Industrial demand (I)”.

## 3. Backlog prioritizzato (dal confronto con la guida)

| Priorità | Funzione | Capitolo | Note |
| --- | --- | --- | --- |
| Bassa | Criminalità più profonda | 15 | Quartieri, pattuglie, carceri |

## 4. Verifica

- `npx tsc --noEmit -p tsconfig.json`
- `npx eslint src tests`
- `./tests/run.sh` (motore puro, incluso il round-trip dei collegamenti e dei lotti rettangolari)
- `scenecheck.js` (rendering: lotti 2×1…4×4, vista sotterranea, cartelli dei collegamenti, varianti street/avenue/highway/railtrack, pali sopra zone e strade, overlay reti, anteprima della linea, impronta n×n verde/rossa con fantasma, vignetta, cantieri animati, uccelli e ombre delle nuvole)
- `node --test tests/e2e.mjs` sul sito pubblicato (API: `incoming` dei vicini e `connections` nello stato)

## 7. Revisione 3 — impronta in anteprima, catalogo verificato, grafica e cantieri animati

1. **Impronta dell'edificio prima di piazzarlo (come SimCity 3000)**: passando il mouse sulla mappa con un edificio selezionato (o con l'edificio dell'architetto) compaiono i tile dell'impronta agganciata alla griglia (`n×n`, verde se si può costruire, rossa se bloccata), lo sprite fantasma traslucido dell'edificio, l'etichetta `n×n` sopra l'impronta e una barra di stato con nome, misura, costo o motivo del divieto. `City.canPlaceBuilding` e `City.canPlaceCustomBuilding` calcolano origine e validità con le stesse regole del piazzamento reale (tile vuoti, terra, acqua per porto/pompa, fondi, limite di 10 monumenti); `applySingle` e `placeCustomBuilding` usano lo stesso controllo. Nella palette ogni edificio mostra la misura (es. `3×3`) e il pannello dello strumento elenca misura, costo, manutenzione, energia, acqua, posti di lavoro, inquinamento, raggio e capacità.
2. **Catalogo e costi/benefici verificati**: test automatici su tutti i 34 edifici (codici unici e senza conflitti con zone, strade e reti 50–53; misure 1–4; costi, manutenzione, energia, acqua, inquinamento, raggio e posti di lavoro validi; copertura di tutte le categorie). Corretti/aggiunti effetti reali: la stazione di pompaggio consuma 25 di energia (come diceva la descrizione), la stazione ferroviaria porta 45 pendolari esterni (più domanda residenziale), l'aeroporto alza la domanda commerciale (+0,05 per aeroporto), il porto alza la domanda industriale (+0,06 per porto). Nuovo pannello **City data → 🏢 Structures & costs**: strutture costruite, monumenti su 10, edifici dell'architetto, zone R/C/I, manutenzione di catalogo, posti di lavoro, energia e acqua prodotte/consumate, carico di inquinamento e tabella per categoria con misure, costi, manutenzione, benefici e stato (`×n` se costruito).
3. **Grafica e animazioni**: vignetta e luce atmosferica sulla mappa; più dettagli del terreno (ciuffi d'erba, fiori, increspature della sabbia, scintillio della neve e dell'acqua); cantieri statici più ricchi (tondini di ferro sul solaio, strisce di pericolo gialle e nere, mucchio di terra); animazioni dei cantieri (polvere che sale, scintille di saldatura, luce arancione lampeggiante e vapore sulla gru); ombre di nuvole in movimento, uccelli in volo, scintillio del sole sull'acqua, fumo più morbido a due strati e alone dei fari delle auto.

## 6. Revisione 2 — reti come layer, varianti, collegamento in attesa

1. **Zone ed edifici sopra le reti**: rimossi i divieti “Cannot zone/build over a water pipe”; i layer `pipes`/`wires` sono indipendenti dalla superficie e la ruspa li rimuove solo su tile vuoto.
2. **Lotti residenziali piccoli**: livello 1 limitato a 1×1, 1×2 e 2×1 (`lotCandidates(lvl, rnd, zone)` in `src/game/lots.ts`).
3. **Collegamento in attesa**: `City.connect` accetta un vicino senza id/nome; il dialogo propone “Connect anyway” quando nel settore adiacente non c'è ancora una città e il collegamento entra nel nuovo insediamento quando viene fondato.
4. **Varianti di trasporto**: `ROAD_CODES` 50–53 (`street`, `avenue`, `highway`, `railtrack`) con costi, ponti, capacità, accesso alle zone e resa grafica dedicata.
5. **Grafica**: asfalti e segnaletica per variante, spartitraffico alberato, ballast e rotaie, pali sopra ogni superficie, minimappa e query aggiornate.
