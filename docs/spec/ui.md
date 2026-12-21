# Interfaccia: barra info, ticker, query, layer, mappe dati, snapshot

## R — Riferimento
Information Bar pp. 37-40 (Query Tool incluso); Navigation Panel / View City
Layers pp. 40-43; Main Toolbar pp. 43-44; Adjust & Review / snapshots
pp. 63-65; View Data pp. 65-67.

## Regole del manuale (riscritte con parole nostre)
- **Barra informazioni**: nome della città, popolazione, fondi, data, domanda
  RCI, velocità di simulazione e **news ticker** scorrevole con colori:
  arancione = informazione, verde sottolineato = advisor/petitioner cliccabile,
  giallo = stato/pausa, rosso sottolineato = emergenza cliccabile che centra
  la vista sul disastro.
- **Query Tool**: clic su un tile → finestra con terreno, quota, zona o
  edificio, capacità, uso, energia/acqua, valore, densità; edificio abbandonato
  con il motivo; “Make Historical” e “Replace” (WP-08).
- **View City Layers**: sopra terra (trasporti, linee elettriche, alberi,
  edifici, zone), sotto terra (metropolitana, tubi), mappe dati (aura,
  criminalità, densità, energia, infiammabilità, valore del terreno,
  inquinamento, traffico), Apply, Default View, Terrain Grid, “Use As Map”.
- **Snapshot**: piccolo/medio/grande, didascalia, album per città, cronologia,
  elimina, ingrandisci.
- **Hide toolbars**: nasconde le barre con un tasto o un'icona.
- **Toolbar principale**: anteprima blu/rossa, costo vivo, annulla con Shift.
  Il trascinamento di strade, zone, reti, de-zone e ruspa mostra il costo
  vivo «N tile · § costo» con il fantasma giallo; se il tesoro non basta il
  fantasma diventa rosso con la croce d'errore e l'etichetta «Not enough funds
  · need § M more». Il paesaggio resta blu (valido) o rosso (divieto o fondi
  corti); edifici e zone speciali mostrano costo e motivo del divieto. Il
  rilascio applica solo le opere che il tesoro copre e avvisa con
  «Insufficient funds (N)».
- **Regalo della Fondazione (City Arch)**: il dialogo `gift_arco` si risolve
  una volta sola (`City.arcoGift`: `idle` → `accepted` o `refused`). Rifiutando
  non torna più; accettando si entra in **modalità di piazzamento** (`giftPlace`
  in `CityGame.tsx`, con banner «Placing City Arch (3×3)»), il cursore si
  muove libero anche con lo strumento mano (il pan è sospeso finché si posa),
  e si vede il **fantasma** dell'arco e l'**impronta** 3×3 (tile verdi/rossi,
  tratteggio e etichetta 3×3) già ritagliata dentro il lotto. Il click posa
  l'arco sul lotto 3×3 valido (anche in vista ruotata), poi la modalità
  finisce e il dialogo non torna; Esc/Done interrompe la posa (l'arco resta
  nel catalogo Specials → Landmarks). Se il salvataggio è accettato ma l'arco
  non è ancora posato, ricaricando la città si riprende la modalità di posa.
  Anche la finestra Rewards segna il regalo come non più disponibile.
- **Regalo del benefattore (S.C. 3000 Reactor)**: il dialogo `gift_fusion` si
  risolve una volta sola (`City.fusionGift`: `idle` → `accepted` o `refused`).
  Accettando si ricevono 60.000 § per i lavori (una volta sola: un secondo
  invio non paga di nuovo) e si entra in **modalità di piazzamento**
  (`fusionPlace` in `CityGame.tsx`, banner «Placing S.C. 3000 Reactor (4×4,
  free gift)»): il reattore si posa gratis sul lotto 4×4 scelto dal sindaco
  (`City.placeFusionGift`, con fantasma, impronta 4×4 e etichetta «4×4
  S.C. 3000 Reactor · Click to place — § 0»); su un tile occupato non entra e
  la posa resta; il click lo posa, poi la modalità finisce e il dialogo non
  torna; Esc/Done interrompe la posa e al ricaricamento si riprende. Il
  pulsante Rewards segna il regalo non più disponibile; rifiutando non torna.

## Cosa c'è oggi
- `CityGame.tsx`: barra in basso su **due righe** chiare: la prima con icona,
  nome della città, settore, popolazione, data, fondi, entrate/uscite (§/giorno,
  gli stessi valori che il ciclo aggiunge al tesoro con `City.settleDay()`), RCI,
  velocità e salvataggio; la seconda con i menu (Controls, Advisors, Neighbors,
  Architect, Exchange, Scenario, Budget, City options, Preferences, Layers,
  Snapshot, Hide UI) e a destra Region ed Exit. I pulsanti non si schiacciano
  (`shrink-0`, testo `whitespace-nowrap`), hanno testo scuro leggibile e stato
  attivo giallo con testo scuro; la riga dei menu va a capo se non ci sta.
  Palette a destra (View, Landscape, Zones, Transport,
  Utilities, Civic, Specials, Emergency, Demolish) con sottosezioni; pannello
  **Budget & ordinances** a due facciate **Income** / **Expenditures**
  (`budgetTab`): Income con proiezione di fine anno (verde/rosso), tasse,
  sussidi, accordi con i vicini, contratti commerciali e **prestiti**
  (importo, Richiedi prestito, elenco con rata/mesi e Rimborsa); Expenditures
  con i budget di servizio e il **marcatore azzurro del livello ottimale**
  (50%): ogni budget (3..8) moltiplica costo ed efficacia (40% al 0%, 100% al
  50%, 160% al 100%; polizia e vigili regolano raggio e forza, sotto il 20%
  sciopero), come dice la nota del pannello, la sezione mostra anche il knob 9
  **Welfare & Pensions** (0% all'avvio, senza marcatore di ottimo) e la nota
  dice che paga il 2% delle tasse e il 2% della popolazione, e le **19
  ordinanze** (knob
  13..31) con il costo e l'incasso annui dell'anno di gioco (48 giorni, 12
  mesi × 4, `ordinanceYearly`), non su 365 giorni; a città nuova sono tutte
  spente (0%, costo annuo zero) e si accendono dal pannello;
  pannelli City data, Structures & costs, Advisors, News, Help, Scenario,
  Architect, Community; zoom, rotazione 90°, pan, griglia con `G`, overlay con
  `M`, pausa/velocità con `?` o `/`, `<` o `,`, `>` o `.` (Help: `? or / · < or >`),
  salvataggio con `F2`/`Ctrl+S`,
  anteprima dell'impronta con costo e motivo del divieto, notifiche in alto.
- **Exchange, tutorial e Help** (WP-11): pulsante **🌐 Exchange** nella barra
  in alto in città e nella pagina delle regioni, con ricerca, pagine, upload,
  download/import e Delete; **tutorial guidato** con evidenzia del controllo
  vero (`data-tut` su palette, mappa, velocità, Budget, Layers, City data),
  Back / Next / Skip tour, **Try First Steps** nell'ultimo passo; pannello
  **Help** con Controls, Glossary e FAQ e ricerca; **Advisor Q&A** espandibili
  nel pannello Advisors; pannello delle regioni con ❓ Help e aggiornamento
  dopo un import.
- **Scenario Creator** (WP-10): finestra **✎ Scenario Creator** aperta dal
  pannello 🎯 Scenarios, con cinque schede: **Overview** (nome, testo, mesi,
  premio, medaglia, presentatore, testo dei risultati e goal classico usato
  senza script), **Script Editor** (schede Add Goals / Add Ranks / Main,
  modello dei comandi raggruppato con esempio, righe descritte con rientro e
  rimozione ✕, controllo di validità con elenco degli errori), **Managers**
  (goal, news ticker con priorità Critical/Notable/Trivial e max ripetizioni,
  variabili, rank, dialog text e presentatori), **Library** (scenari pronti e
  scenari salvati nella città con Load/Remove) e **Share code** (copia e importa
  `M3K1-S2-…`); pulsanti **Save to city library** e **Start scenario**. Nel
  pannello 🎯 Scenarios: elenco **Your scenarios** con Start/Remove, badge
  `Script` sugli scenari con script, elenco dei goal con spunta e testo dei
  risultati dello scenario attivo; la finestra del dialogo mostra il testo e il
  presentatore chiesti dallo script; il ciclo di simulazione applica le
  richieste dello script (velocità, vista, suono).
- **News ticker** (WP-06): striscia scorrevole (`ticker-track`,
  `@keyframes ticker-scroll`) in basso con quattro colori: **arancione** =
  informazione (notizie del calendario o di colore), **verde sottolineato** =
  advisor/petizione cliccabile (apre il dialogo), **giallo** = stato/pausa
  (o servizi sotto il 60%), **rosso sottolineato** = emergenza cliccabile
  (disastro, blackout, rifiuti, acqua sporca, sciopero) che centra la vista
  sulla posizione o apre il disastro. `City.newsTicker(paused)` sceglie per
  priorità: emergenza 4 > stato 3 > advisor 2 > informazione 1.
- **Query window** (WP-06): finestra `🔍 Query · Tile (r, c)` con i dati di
  `City.queryDetails(row, col)` — terreno e quota, zona (densità, livello,
  capacità, corrente/acqua/strada, valore del blocco e soglia della densità),
  **Growth** (motivo della crescita: servizi mancanti, tetto della densità,
  primo edificio con la domanda, valore del quartiere richiesto per il livello
  successivo o «ok»), zona speciale (tile, attiva, rifiuti
  stoccati), strada (variante, ponte, galleria, usura, buca), edificio
  (nome, misura, capacità, posti, energia/acqua, inquinamento, anno di
  invenzione, anno di costruzione, età, **storico**, **abbandonato** con
  motivo), reti (linea viva, tubo bagnato, binario) e giorni dall'ultima
  crescita; pulsanti **Make Historical** (la ruspa non demolisce più
  l'edificio, che può comunque andare in abbandono) e **Replace…** (apre
  l'Architect con nome e misura; WP-08 completa la sostituzione).
- **Palette degli edifici ×10** (piano catalogo edifici): ogni famiglia del
  catalogo mostra il tipo di base con il tasto rapido e, sotto, dieci
  pastiglie con l'anno dell'epoca (1850, 1900, 1925, 1950, 1970, 1990, 2000,
  2010, 2020, 2035): la pastiglia spenta è uno stile non ancora inventato
  («Not invented yet (available in year)» nel titolo); l'icona e la misura
  sono quelle della famiglia.
- **View City Layers** (WP-06): pannello con Above ground (Transportation,
  Power lines, Flora, Zoned buildings, Other buildings, Zones), Underground
  (Subways, Water pipes), City data views (Aura, Crime, Density, Electric
  Power, Flammability, Land Value, Pollution, Traffic, Water pollution,
  Zones, RCI demand, Networks), **Terrain Grid** (`G`), **Use as mini-map**,
  **Default View** e **Apply**; gli interruttori passano a `drawScene` come
  `viewLayers` e la minimappa può sovrapporre la mappa dati scelta.
- **Minimappa** (`src/game/minimap.ts`): 64×64 celle con il colore del
  terreno (acqua, roccia, sabbia, bosco, prato), sopra strade (strada, via,
  viale, superstrada, binario), zone di **tutte** le densità con il loro
  colore (R verde, C azzurro, I giallo, anche codici 40..45), edifici grigi e
  pallini di tubi e linee elettriche; con **Use as mini-map** la mappa dati
  scelta si sovrappone alle celle; tornando a **Normal map** (`none`), col
  tasto `M` o con le barre RCI fino a `none`, la sovrapposizione si spegne:
  `nextMiniLayer` in `minimap.ts` torna `'normal'` quando la vista è `none`,
  altrimenti segue la vista se la mini-mappa è attiva (o resta `'normal'`).
- **Snapshot album** (WP-06): pannello `📷 Snapshot album` con misura
  **small** 480 px, **medium** 800 px, **large** 1200 px, didascalia (max 80
  caratteri), **Take snapshot** (`canvas.toDataURL('image/jpeg', 0.72)`),
  album in ordine cronologico con didascalia, misura, data, click per
  ingrandire e **Delete**; salvataggio in Postgres (`POST/GET
  /api/cities/[id]/snapshots`, `DELETE /api/cities/[id]/snapshots/[snapId]`)
  o in `localStorage` (`m3k-snapshots:<cityId>`) se offline.
- **Hide UI** (WP-06): nasconde barre, palette, pannelli, minimappa, legenda
  e ticker; il pulsante **▣ Show UI** in alto a destra li riporta.
- **Emergency palette** (WP-07): il gruppo si chiama **Emergency** e contiene
  **Go to Disaster** (centra la vista sul disastro attivo o avvisa «No disaster
  in progress»), **Warning Siren** (`City.siren()` con suono `siren`, suona 2
  giorni; senza incendi avvisa «false alarm» e toglie 1 di approvazione),
  **Fire brigade** 800 §, **Police** 600 §, **Rescue teams** 900 § (unità =
  stazioni + 1; gli avvisi spiegano perché non sono disponibili), **Crop
  Dusters** (solo durante le locuste, 3 per ondata, 1.200 §, irrora il riquadro
  attorno al centro della vista) e **Start Disaster** con selettore dei 10
  disastri e pulsante **Start**. Con un disastro attivo la velocità torna a 1
  e resta lì (`runSpeed`): i tasti 2 e 3 sono spenti, anche da tastiera, e il
  banner rosso in mappa mostra titolo, giorni rimasti e soccorsi.
- **Pubblica sicurezza** (WP-07): la finestra Query aggiunge la riga
  `Fire: N days burning`; la palette Emergency e il banner dei disastri; City
  data mostra **Fires** (tile in fiamme), **Criminals in jail** e l'avviso di
  **sciopero** di polizia o pompieri (budget sotto il 20%); il pannello Budget
  ripete l'avviso di sciopero sotto i budget di servizio; l'advisor Safety
  parla di scioperi, incendi, carceri e polizia.
- **Building Architect Plus** (WP-08): il modale 🏗️ Architect ospita
  `<Architect>` con anteprima 2.5D, piani Bottom/Left/Right, livelli 1–6,
  strumenti Single / Line / Plane / Paint / Detail / Props / Erase, palette
  dei 14 materiali × 4 rotazioni, riempi o pennello, decal, props, Undo,
  Rotate 90°, Copy/Paste, New, Load, Save, Save as new, Copy design code e
  lista dei progetti salvati (Edit, Copy, Place, Remove); sotto restano i
  **Community share codes** (`M3K1-B2-…`).
- **Sostituzione** (WP-08): dalla Query il pulsante **Replace…** apre la
  finestra `🔄 Replace · <edificio> (n×n)` con i progetti della stessa
  misura (Replace, All n×n, stato attivo), **Revert**, **Peek-a-boo** che
  mostra gli originali in mappa; la Query riporta `Replaced by: nome (#id)`;
  City Options ha la sezione **User-Made Buildings** con le caselle della
  lista attiva e **Use all**.
- **Neighbors** (WP-09): pulsante **🤝 Neighbors** nella barra in basso; la
  finestra elenca i vicini con nome, settore, popolazione e posti di lavoro,
  i tre collegamenti (✓/— energia, acqua, rifiuti), i termini dell'accordo
  (vendita/acquisto, quantità e §/giorno), i contratti attivi con mesi
  rimasti, **Sell**/**Buy** (spenti senza collegamento), **Terminate
  (−300 §)** e **Meet with neighbor**.
- **Meet** (WP-09): finestra `🤝 Meet with <vicino>` con i 7 advisor in alto
  e tre schede — **News Topics** (notizie brevi), **Briefings** (testo
  dell'advisor e numeri chiave), **Ordinances** (regolamenti del ruolo con
  −/+ del 10%).
- **Dialogo con Impact Analysis e Dismiss** (WP-09): nel dialogo il pulsante
  **📊 Impact Analysis** apre le 7 stime `Advisor · voce prima → dopo (Δ)` con
  il testo; per la petizione c'è anche **Dismiss** (chiude senza rispondere,
  senza effetti). Le righe dicono solo effetti che il motore fa davvero: la
  petizione dà +4 di approvazione e taglia le aliquote residenziali di 20
  punti (valore +1, traffico/inquinamento/criminalità invariati); l'advisor
  `advice` ha tutte le righe a 0 (consiglia soltanto) e entra in coda una
  volta sola finché resta aperto (460 giorni al 90% → una sola voce); il
  ticker mostra una voce breve dell'advisor più urgente quando non ci sono
  notizie.
- **Rewards & opportunities** (WP-09): pulsante **🏆 Rewards & opportunities**
  in City data; la finestra elenca i 9 premi/proposte con stato **Waiting**
  (in attesa), **Available** (condizioni soddisfatte) o **Locked** e **Open**
  per aprire il dialogo in attesa.
- Overlay disponibili: `none`, `net`, `lv`, `pol` (inquinamento), `tr` (traffico),
  `rci`, `rciR`, `rciC`, `rciI`, `aura`, `crime`, `dens` (densità), `power`
  (corrente), `flam` (infiammabilità), `water` (inquinamento acqua), `zones`.
- `City.overlayData()` (alias `dataGrid()`): griglia 64×64 con sole/acqua,
  RCI totale e per area, inquinamento, valore, traffico, aura e le mappe di
  WP-06: criminalità (rosso), densità (blu), corrente (azzurro), infiammabilità
  (arancio), inquinamento dell'acqua (blu), zone (verde R, azzurro C, giallo
  I, grigio aeroporto, turchese porto, marrone discarica).
- **Stato edifici** (WP-06): `City.historical` e `City.abandoned`; va in
  abbandono solo l'edificio che consuma il servizio che gli manca (valore
  negativo: ospedale, scuola, polizia, vigili, pompe, dissalatori, trattamento
  acque…): senza corrente o acqua per 45 giorni (`No power`/`No water`) non dà
  più posti di lavoro, si riprende se torna servito e crolla dopo 90 giorni di
  abbandono (anche se storico): il crollo lo toglie dalla mappa e non lo rimette
  in coda di ricostruzione (quella è per incendi e disastri), così non rinasce
  all'infinito senza servizi. Centrali, torri dell'acqua, parchi e servizi senza
  consumo (valore ≥ 0) non dipendono dall'altra rete e restano in piedi (prima
  andavano in abbandono e crollavano dopo 135 giorni: la città perdeva corrente
  e acqua e si spegneva).
- **Auto budget** (WP-00): a fine anno, con l'opzione attiva, il pannello
  Budget si apre da solo se i fondi sono negativi, con un avviso.
- **Anno di invenzione** nel pannello dello strumento: riga
  `Invention year: YYYY (not available before)`.
- **City options** e **Preferences** (WP-01): pulsanti nella barra in basso;
  il primo apre il pannello delle opzioni della città (sindaco, difficoltà,
  anno, disastri, auto budget, grafica), il secondo le preferenze locali
  (performance, generali, suono). Vedi `city-options.md`.
- **Transport** (WP-03): sezioni Roads, Rail (Rail Track, Train Station),
  Subway (Lay Subway Rail, Subway Station, Subway-to-Rail), Bus & Ramp (Bus
  Stop, On-Ramp), Air & Sea (Airport, Seaport); la vista sotterranea si apre
  da sola con Lay Subway Rail e la legenda mostra anche *Subway rail*; il
  pannello Budget ha il budget Trasporti (knob 3) che mantiene strade e mezzi
  pubblici (sotto 20 scatta lo sciopero, dialogo `transport_strike`).
- **Landscape** (WP-02): sezioni Terrain (Raise, Lower, Level), **Water**
  (Create water), Greenery (Plant trees). Durante il trascinamento compare
  l'anteprima **blu** con «N tiles · § costo» se si può costruire, **rossa**
  con il motivo del divieto se bloccata; **Shift** annulla (avviso
  «Cancelled»); il cursore del tile resta giallo. La ruspa prosciuga l'acqua
  scavata e abbatte alberi e alberi giganti. Vedi `terrain.md`.
- **Ticker**: `cityNews` sceglie la notizia in base allo stato della città;
  le notizie del calendario restano visibili 16 giorni; il pannello News apre
  la lista.
- **Utilities** (WP-04): sezioni Water (Water Pipe, Water Tower, Pumping
  Station, **Water Treatment Plant**, **Desalination Plant**), Power (Power Line,
  centrali, **Microwave Power Plant**) e Waste (Landfill, Incinerator, Recycling
  Center, **Waste-to-Energy Plant**); icone 🚰 🧪 🛰️ ♻️.
- **City data**: righe Garbage e **Landfill** con barre di riempimento,
  **Water pollution** e avviso rosso **Blackout** quando la domanda supera la
  capacità; righe HEA **Life expectancy**, **EQ young · adult · old**,
  **Workforce** e **Desirability**; in WP-07 le righe **Fires** (tile in
  fiamme) e **Criminals in jail** con l'avviso di sciopero; il ticker dà
  priorità a blackout e inquinamento dell'acqua. Le barre RCI (pannello
  City data e minimappa) mostrano la domanda in percentuale (`Math.round(v × 100)`,
  valori fra −40 e 100: 0,1 = 10, non 0,1).
- **Zones** (WP-05): griglia R/C/I × Low/Medium/High, sezione **Special zones**
  con **Landfill**, **Airport** e **Seaport** (si disegnano trascinando; la
  striscia in basso dice misura, costo o motivo del divieto), pulsanti
  **De-zone** e **Demolish**; la nota ricorda che media e alta densità vogliono
  valore del quartiere (e i tubi).

## Numeri e regole di interfaccia
- Testi delle notizie e dei dialoghi in inglese; nessun nome o testo originale.
  I dialoghi stanno in `src/game/dialogText.ts` (dati puri); casinò e prigione
  dicono anche «approval drops by 2», come l'Impact Analysis (approvazione −2).
  I testi degli advisor stanno in `src/game/advisor.ts` (dati puri): News
  Topics e Briefings del Meet mostrano la domanda RCI in percentuale
  (`rciPercent`: `59 / 0 / 0`, `100 / 0 / 0`) e la voce «Strong residential
  demand: zone new areas.» parte da `city.rci[0] > 0,6`.
- Impaginazione: la mappa (canvas, palette, pannello dati, minimappa, ticker,
  riquadri di aiuto e finestre) sta in un'area che finisce sopra il **footer**;
  il footer è in flusso a colonna con due righe (`flex-wrap` in ciascuna), non
  si schiaccia e non copre il resto; il pannello «City data» ha
  l'altezza massima con scorrimento (`max-h-[calc(100%-12rem)]`) e non finisce
  dietro la minimappa; il riquadro dello strumento sta a sinistra della
  minimappa (`right-[9.5rem]`); il ticker è centrato nello spazio libero a
  sinistra del pannello (`right-[23.75rem]`); l'etichetta «Simulation Paused»
  è una pillola sopra il ticker (`bottom-[5.25rem]`); il riquadro delle
  coordinate del cursore (`tile (r, c)`, `bottom-20`) ha testo chiaro
  `#e6edff` semibold su `bg-slate-950/80`: contrasto ≥ 10:1 anche nel caso
  peggiore (sopra la neve), come l'anteprima e l'avviso accanto.
- Salvataggio e uscita: il salvataggio automatico gira ogni 15 s e quando la
  scheda diventa nascosta (`visibilitychange`); «← Region» ed «Exit» escono
  solo se il salvataggio riesce (altrimenti si resta in città con l'avviso e
  il pulsante «Retry save»); un salvataggio già in corso si aspetta con la
  stessa promessa (`savingPromiseRef`); le modifiche arrivate durante il
  salvataggio restano segnate da salvare (`dirtyRef` torna vero in caso di
  errore) e la simulazione si ferma mentre si esce; con modifiche non
  salvate `beforeunload` chiede conferma al browser. Il pulsante Save dice
  «Saved ✓» solo se non ci sono modifiche pendenti (`editSeq === cleanSeq`,
  contatori delle modifiche e dell'ultimo salvataggio riuscito, `markDirty`
  le conta): con modifiche pendenti torna «💾 Save» e, se l'ultimo tentativo
  è fallito, resta «Retry save».
- Esc: chiude ogni finestra e pannello, in città (Query, domanda di
  collegamento al confine, ingrandimento dello snapshot, palette, pannelli e
  dialogo di posa) e fuori città (Region builder, wizard Found city, conferme
  di Reset/Delete, Exchange e Help con `useEscape`), e riporta la mano; con il
  fuoco in un campo di testo (input, textarea, select o contentEditable) non
  chiude nulla. Nelle regioni la conferma in sospeso si annulla come Cancel e
  il Region builder non si chiude mentre la creazione è in corso (`pending`).
- Spazio e fuoco: la canvas della mappa è focalizzabile (`tabIndex={-1}`) e
  prende il fuoco al `pointerdown`; Spazio centra la vista sul tile del
  cursore (annulla il default della pagina) quando il fuoco è sulla canvas,
  sul body o su un pulsante non raggiunto da tastiera; con il fuoco da
  tastiera (`:focus-visible`) su un pulsante o legame (`button`, `a`,
  `summary`, `[role="button"]`) Spazio attiva l'elemento (nessun
  `preventDefault`, `spaceForControl`) e la vista non si muove.
- Ticker: priorità emergenza 4 (disastro attivo o dialogo `disaster_*`,
  blackout, rifiuti > 70, inquinamento acqua > 65, sciopero dei trasporti,
  incendi accesi con posizione, sciopero di polizia o pompieri), stato 3
  (pausa, corrente o acqua < 60% con zone), advisor 2 (altri dialoghi),
  informazione 1 (notizia del calendario o di colore).
- Snapshot: small 480 px, medium 800 px, large 1200 px di larghezza (altezza in
  proporzione), JPEG qualità 0,72, didascalia max 80 caratteri, massimo 40
  per città, immagine max 900.000 caratteri base64; misura sconosciuta → medium.
- Mappe dati: 15 array da 4096 celle (64×64), valori tra 0 e 1 tranne RCI e
  zone (1 R, 2 C, 3 I, 4 aeroporto, 5 porto, 6 discarica).
- Overlay: scala di trasparenza 0,08–0,70 in 8 passi (`ovAlpha`).
- Mappa dati: 64×64 celle su qualunque misura di lotto (256×256 … 768×512 tile).
- Pannello Budget: 4 sezioni; `BUDGET_KNOBS` = 9 (tasse, servizi, sussidi).
- Preferenze (WP-01): `src/game/prefs.ts` in localStorage, non nel DB.

## Casi limite
- Città senza zone: RCI ai valori di partenza (0,1 / 0 / 0, poi 0,12 / 0,09 /
  0,09), overlay vuoti, minimappa senza attività.
- Pack di lotti rettangolari: griglia 64×64 schiacciata in larghezza o altezza.
- Finestra stretta: palette in colonna, pannelli sovrapposti al canvas.
- Salvataggio: PUT in errore o rete giù → l'uscita resta in città con
  l'avviso e «Retry save» e le modifiche restano da salvare; chiudere o
  ricaricare la scheda con modifiche pendenti chiede conferma
  (`beforeunload`), dopo un salvataggio riuscito senza modifiche nuove no.
  Il pulsante non dice «Saved ✓» con modifiche pendenti: torna «💾 Save» alla
  prima modifica e «Saved ✓» solo dopo un salvataggio riuscito (o il giro
  automatico) che copra tutte le modifiche.
- Esc con il fuoco in un campo (nome regione, nome città, ricerca di Help o
  Glossary) non chiude la finestra; con il fuoco fuori dai campi sì (anche
  Query, domanda di collegamento e zoom dello snapshot in città).
- Spazio con il fuoco da tastiera su un pulsante (per esempio «💰 Budget»
  dopo Tab): il pulsante si attiva e la vista resta ferma; con il fuoco sulla
  mappa (dopo un click sul canvas) o sul body centra la vista sul cursore;
  con il fuoco in un campo di testo non tocca nulla.
- Coordinate del cursore: il riquadro `tile (r, c)` resta leggibile su
  qualunque terreno (neve compresa): testo `#e6edff` su `bg-slate-950/80`,
  contrasto da 10:1 (neve) a 17:1 (fondo scuro).
- Accessibilità: le 21 finestre modali (CityGame, Regions, Workspace) hanno
  `role="dialog" aria-modal="true"` e un `aria-label`; ogni pulsante ✕ ha
  l'`aria-label`; le canvas (mappa della città, mappa della regione,
  minimappa, editor del terreno, anteprima dell'architetto) hanno un nome e la
  miniatura della regione è `aria-hidden="true"`; il select della mappa dati
  ha `aria-label="City data map"`; la seconda copia animata del ticker è
  `aria-hidden`; schede e interruttori (Exchange, Help, Scenario Creator,
  Income/Expenditures, Map/3D) hanno `aria-pressed`; le ricerche di Help ed
  Exchange hanno `aria-label`; le ricerche di Help ed
  Exchange hanno `aria-label` e la sezione Services del Budget mostra il knob
  9 (Welfare & Pensions). La sonda `scratchpad/uicheck.js` legge i
  sorgenti di `src/components` e verifica tutto (0 mancanti).
- Numeri del pannello dello strumento e di Structures & costs: costo del cavo
  (`BALANCE.rules.wireCost` 5 §), del tubo (`BALANCE.rules.pipeCost` 5 §),
  della zona (`BALANCE.zones.cost` 10 §) e limite dei monumenti
  (`BALANCE.rules.maxLandmarks` 10) vengono dal bilancio; i tipi e i testi
  degli strumenti stanno in `src/components/toolInfo.ts` (puro, senza React)
  e si provano nei test.
- Tutorial: «Skip tour» al passo 3 → `{"done":true,"step":2}` e il tour non
  riappare alla città dopo; «▶ Start tutorial» in Help riporta lo stato a
  `{"done":false,"step":0}` e riparte dal passo 1 di 11; finito l'ultimo
  passo lo stato è `{"done":true,"step":0}`.
- Accessibilità: le finestre modali si annunciano come dialoghi con il loro
  nome; i pulsanti ✕ hanno un nome (chiusura del pannello o della finestra);
  le ricerche hanno un'etichetta anche se mostrano solo il placeholder; lo
  stato premuto di schede e interruttori è in `aria-pressed`.
- Con `disasters: false`: nessuna notizia di disastro casuale, il ticker mostra
  solo stato e calendario.
- Snapshot offline o senza DB: l'album resta in `localStorage` e lo mostra;
  immagine non base64 → 400; troppo grande → 413; città di un altro utente →
  404; eliminazione di uno snapshot inesistente → 404.
- Ticker: senza zone non mostra l'avviso di corrente/acqua; con pausa e
  petizione vince lo stato (priorità 3); con disastro attivo vince l'emergenza
  e il clic centra la vista o apre il dialogo.
- Query: edificio storico → la ruspa è rifiutata (`Historical buildings cannot
  be demolished`), ma può andare in abbandono e crollare; senza edificio i
  pulsanti Make Historical/Replace non compaiono.
- Ruspa: i conteggi degli edifici si aggiornano subito (pulsanti di soccorso e
  `anim.ts`): dopo l'esplosione di una centrale `countBuildings('coal')` torna
  0 (prima 1); la ruspa diretta cala subito il conteggio del tipo toccato e
  lascia gli altri (parco 1).
- Dialoghi: l'avviso rifiuti entra in coda appena i rifiuti superano il 70%
  (`garbage > alert`), anche con altri dialoghi aperti; resta dietro di loro e
  arriva appena si libera il posto, una sola voce alla volta (sonda: giorno 54
  con `gift_arco` e `gift_fusion` in coda).
- View layers: tutti attivi di default; Default View riporta overlay, layer e
  mini-mappa normali; Use as mini-map richiede una mappa dati attiva e, con
  la vista su Normal map, torna spenta e disabilitata (la mini-mappa è di
  nuovo normale).
- Disastro attivo: la velocità resta a 1 (tasti 2 e 3 spenti e `>` ignorato da
  tastiera) finché il disastro non finisce; il banner rosso mostra giorni e
  soccorsi; senza disastro Go to Disaster avvisa e non muove la vista.
- Sirena: senza incendi è un falso allarme (avviso e −1 approvazione); la
  scritta gialla resta 2 giorni.
- Crop duster: fuori dalle locuste, dopo 3 trattamenti o senza fondi avvisa e
  non spende; l'avviso ricorda il raggio di 12 tile e i trattamenti usati.
- **Exchange** (WP-11): finestra 🌐 Exchange in città e nella pagina delle
  regioni (vedi `exchange.md`): senza una città aperta, scaricare uno scenario
  o un edificio mostra il codice di condivisione da copiare; una città si
  importa solo in un lotto libero della misura giusta; il caricamento di
  scenari ed edifici dalla pagina delle regioni chiede prima regione e città.
- **Tutorial e Help** (WP-11): il tutorial di 11 passi si apre da solo alla
  prima città se «Show tips at startup» è attivo e il tutorial non è finito
  (localStorage `m3k-tutorial-v1`, non nel salvataggio); la preferenza «Show
  tips at startup» accende sia il consiglio «Tip: drag to pan…» all'avvio sia
  l'apertura del tutorial, e la sua descrizione in Preferenze lo dice («A
  short controls tip and the guided tutorial when a city opens.»);
  **Skip tour** segna
  `done: true` conservando il passo (`skipTutorial`) e il tour non riappare
  da solo alla città dopo; finire l'ultimo passo segna `done: true` e passo
  0 (`finishTutorial`); **▶ Start tutorial** in Help riscrive
  `restartTutorial()` (`done: false`, passo 0) e riparte dal passo 1; i passi
  senza controllo visibile mostrano solo la scheda; i testi dicono i raggi
  veri (passo 5: la centrale copre 96 tile e le linee elettriche portano la
  corrente oltre quel raggio; passo 7: la torre dell'acqua copre 40 tile e i
  tubi servono per le zone dense e oltre il raggio); Help ha tre schede
  (Controls, Glossary, FAQ) con ricerca; le domande degli advisor si aprono
  nel pannello Advisors.

## Test
`tests/engine.test.ts`: «glossario: voci complete, uniche e ricerca per
parola», «FAQ: domande uniche, ricerca e advisor Q&A per ruolo», «tutorial:
undici passi con id unici, testi e controlli da evidenziare», «tutorial: stato
salvato ripulito (passo fuori intervallo e dati rotti)», «tutorial: salta e
finito segnano done, Start riparte dal primo passo», «help: i controlli della
velocità dicono ? e / (non ÷)» (`CONTROLS` in `src/game/helpControls.ts`),
«dialoghi: casino e prigione dicono −2 di approvazione come l'Impact
Analysis» (`DIALOG_TEXT` in `src/game/dialogText.ts`), «tool: i testi del
pannello usano i numeri del bilancio (zona 10 §, cavo e tubo 5 §, 10
monumenti)» (`toolDetails` in `src/components/toolInfo.ts`), «tutorial: la
centrale copre 96 tile, la torre dell'acqua 40 e linee e tubi vanno oltre il
raggio», «tutorial: scenario
guidato First Steps con goal, rank e presentatore», «tutorial: il dialogo
guidato arriva il secondo giorno (evento After)», «advisor: l'avviso di aliquota
alta entra in coda una sola volta (460 giorni al 90%)», «Exchange: parametri di
ricerca e pagina ripuliti», «Exchange: scenario caricato con codice M3K1-S2- e
riepilogo», «Exchange: caricamenti non validi rifiutati con un messaggio»,
«Exchange: edificio semplice e a blocchi validati», «Exchange: città condivisa
con mappa decodificata e lotto combaciante», «Exchange: città malformate
rifiutate (lotto, mappa, stato e dimensione)», «Exchange: lo stato importato
azzera i legami con i vicini della regione di origine», «Exchange: progetto
dell'architetto ripulito (misura, altezza, colore e costo)», «RCI: la griglia
distingue residenziale, commerciale e industriale», «RCI: i valori delle tre aree restano dentro il totale», «RCI: il valore iniziale è 0,1 / 0 / 0 (scala −0,4..1)»,
«RCI: `stats.rci` segue `city.rci` ogni giorno e dopo il salvataggio»,
«advisor: i testi dicono la domanda RCI in percentuale e la soglia 0,6»
(`src/game/advisor.ts`), «ruspa: i conteggi degli edifici si aggiornano subito
(centrale esplosa)», «rifiuti: l'avviso entra in coda appena i rifiuti superano
la soglia, anche con altri dialoghi aperti», «aura:
griglia dati con valori di aura», «popolazione: lo storico giornaliero cresce e
resta negli ultimi 48 giorni», «prestazioni: tick sotto i 15ms» (overlay e
pannelli non rallentano il motore).
`scratchpad/scenecheck.js` verifica il disegno degli overlay e delle viste.
In WP-05 si aggiungono 7 verifiche: sprite di carcere e college, parchi e verde
(parchetto, parco grande, fontana, stagno, parco giochi), marina/zoo/parco
sportivo, piastrelle di discarica, aeroporto e porto a zona, anteprima blu/rossa
della zona speciale con misura e costo.
Casi «minimappa: zone di ogni densità con il loro colore (bassa, media e alta)»
e «minimappa: colori del terreno (acqua, roccia, sabbia, bosco, prato)»; in
punto 6 del piano UI si aggiunge «minimappa: tornando a Normal map la
sovrapposizione si spegne» (`nextMiniLayer`: `'normal'` da `none`, segue la
vista solo se la mini-mappa è attiva).
In WP-04 si aggiungono le verifiche di rendering degli impianti nuovi (4 sprite),
della discarica disegnata nella scena e dell'alone dorato delle linee
elettriche nella vista sotterranea; il pannello Budget è verificato da tipi,
lint e test del motore su prestiti, ordinanze (costo annuo = giornaliero × 48
giorni di gioco) e proiezione di fine anno.
In WP-06 si aggiungono 8 test nel motore: «mappe dati: 15 mappe 64×64 (anche
criminalità, densità, corrente, infiammabilità, acqua e zone) senza NaN»,
«mappa acqua: il trattamento acque abbassa i valori», «query: zona (capacità,
corrente, acqua, strada, crescita) e strada (usura)», «query: zona media e alta
dicono il valore del blocco e la soglia (0,40 e 0,50)», «query: edificio con uso,
età e storico (la ruspa non lo demolisce)», «abbandono: dopo 45 giorni senza
servizi l'edificio è abbandonato con il motivo (anche se storico)», «abbandono:
l'edificio storico si riprende se torna servito e crolla dopo 90 giorni»,
«abbandono: senza l'altra rete restano centrali, torri dell'acqua e parchi (solo
chi consuma va in abbandono)»,
«salvataggio: edificio storico e motivo di abbandono restano dopo il reload»,
«ticker: quattro categorie con priorità». In `scenecheck.js`: «mappe dati:
criminalità, densità, corrente, infiammabilità, acqua e zone disegnate»,
«Terrain Grid», «layer: togliendo i trasporti spariscono le strade, le zone e i
pali elettrici». In e2e: «snapshot: carica, elenco con didascalia, elimina e
permessi».
In WP-07 si aggiungono: nel ticker «sirena» e gli incendi in mappa (fiamme,
fumo, giorni rimasti, nube tossica, vortice, locuste con crop duster, detriti);
in `scenecheck.js`: «incendi: fiamme rosse, arancio e gialle, fumo grigio e
giorni rimasti sul tile», «sirena: onde sonore gialle che si allargano dal
centro città», «disastri nuovi: nube tossica verde, vortice a spirale, locuste
con aereo irroratore e detriti con scia»; in e2e: «pubblica sicurezza:
disastro in corso, dialoghi nuovi e contatori restano nel salvataggio».
In WP-08: «architetto a blocchi» in `scenecheck.js` per sprite del progetto e
sostituzione con Peek-a-boo; in e2e: «Building Architect Plus: progetto a
blocchi, lista attiva e sostituzione restano nel salvataggio».
In WP-09: finestra Neighbors, Meet e Rewards & opportunities, Impact Analysis
e Dismiss nel dialogo, voce breve dell'advisor nel ticker (test motore
dedicati, vedi `neighbors.md`).
La verifica dal vivo (pagina temporanea con `CityGame` e un finto server)
copre la UI: uscita con salvataggio fallito (si resta con l'avviso e «Retry
save», poi si esce quando la PUT torna a 200), `beforeunload` con modifiche
non salvate (annullato con modifiche pendenti o dopo un errore, non dopo un
salvataggio riuscito) e pulsante Save (salva → «Saved ✓»; una strada posata
lo riporta a «💾 Save»; salva ancora → «Saved ✓»; PUT in errore → «Retry
save», poi «Saved ✓»). La stessa pagina copre Esc: chiude Query, domanda di
collegamento, zoom dello snapshot, Region builder, Found city, conferma Delete
region, Exchange e Help; con il fuoco in un campo (nome regione, ricerca di
Help) non chiude. Spazio: con il fuoco da tastiera su «💰 Budget» attiva il
pulsante (Budget aperto, evento non annullato); il click sulla mappa porta il
fuoco sulla canvas e Spazio centra la vista sul tile del cursore (evento
annullato; la Query al centro legge il tile vicino a quello del cursore).
Il riquadro delle coordinate è verificato dal vivo con una schermata e con il
calcolo del contrasto dai colori calcolati (testo `rgb(230, 237, 255)` su
`bg-slate-950/80`: 10:1 sopra la neve, 13,5:1 sull'erba, 17,4:1 sul nero;
prima `#2c3a60` su `bg-slate-950/75`: 1,2–1,8:1).
La mini-mappa è verificata dal vivo con i pixel del suo canvas: con
«Pollution» e «Use as mini-map» l'immagine cambia; scegliendo «Normal map»
(o con `M` da aura, o con le barre RCI fino a `none`) torna identica a
quella normale e la casella «Use as mini-map» appare spenta e disabilitata.
Il tutorial è verificato dal vivo (pagina temporanea con `CityGame` e un finto
server): con «Show tips at startup» attivo si apre al passo 1 di 11; due
volte «Next →» porta a 3 di 11; «Skip tour» lo chiude e scrive
`{"done":true,"step":2}`; ricaricando non riappare; «❔ Controls» → «▶ Start
tutorial (11 steps)» lo riapre al passo 1 di 11 con
`{"done":false,"step":0}`.
I testi sono verificati dal vivo (pagina temporanea con `CityGame` e un finto
server, con una città da 3.360 abitanti pronta per il casinò): Help → Controls
mostra `? or / · < or >` e nessun `÷`; Preferenze mostra «A short controls
tip and the guided tutorial when a city opens.»; il dialogo del casinò dice
«approval drops by 2» e il suo Impact Analysis mostra `Approval 24% → 22%
(−2)`. La sonda `scratchpad/uicheck.js` (8 controlli sui sorgenti di
`src/components`: finestre, chiusure, canvas, select, ticker, schede,
ricerche e knob 9 nel Budget) passa con 0 mancanti, e la prova dal vivo nelle pagine temporanee
conferma nel DOM le finestre `[role="dialog"][aria-modal="true"]` con il loro
nome (Help, Snapshot album, Region builder, Found city, Exchange, Help delle
regioni), le chiusure con `aria-label`, il select «City data map», le
`aria-pressed` di Income/Expenditures, delle schede di Help ed Exchange e di
Map/3D, e la ricerca con `aria-label` («Search the glossary», «Search
cities»). I numeri dei pannelli sono verificati dal vivo (pagina temporanea
con `CityGame` e un finto server): il pannello dello strumento mostra
«Cost: 5 § per tile» per cavo e tubo, «Cost: 10 § per tile» per una zona
residenziale media, «Landmark: max 10 per city» per l'arco, e Structures &
costs mostra «Landmarks 0 / 10», gli stessi numeri di `BALANCE`. Il motore ha
513 test dopo il punto 11.
