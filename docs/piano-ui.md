# Piano di correzione dell'interfaccia — Metropoli 3000

Richiesta: analizzare a fondo l'interfaccia del gioco e preparare un piano per
correggerne i problemi. Metodo: lettura dei componenti
(`src/components/CityGame.tsx`, `Regions.tsx`, `Workspace.tsx`, `Tutorial.tsx`,
`HelpPanel.tsx`, `Exchange.tsx`, `ScenarioCreator.tsx`, `Architect.tsx`,
`AuthForm.tsx`), delle pagine (`src/app/page.tsx`, `layout.tsx`,
`globals.css`) e delle API che l'interfaccia chiama
(`src/app/api/exchange/route.ts`, `src/app/api/regions/…`), confrontate con le
schede (`docs/spec/ui.md`, `exchange.md`, `city-options.md`,
`scenario-script.md`) e con i numeri del bilancio (`src/game/balance.ts`). Le
prove sono i punti esatti del codice (stati React, gestori di tastiera, testi
e costanti): ogni punto del piano dice la sonda o la prova dal vivo che lo
confermerà e la scheda che lo documenta.

## Problemi trovati (con prova)

1. **Uscire dalla città perdendo il salvataggio** — `CityGame.tsx` righe
   1634-1642: `leave()` e `leaveAndLogout()` fanno `await save(); onExit();`
   (o `onLogout()`) senza guardare il risultato; `save()` (1181-1209) torna
   `false` quando la PUT fallisce (dopo aver mostrato «Save failed.») e anche
   quando, passati 6 secondi, un altro salvataggio è ancora in corso
   (1184-1185). I pulsanti «← Region» (4934) e «🚪 Exit» (4940) chiamano
   quelle funzioni: se il server rifiuta il salvataggio o la rete è giù si
   esce lo stesso e l'avviso sparisce insieme al componente. In più il
   salvataggio automatico gira ogni 15 s (1213) e quando la scheda diventa
   nascosta (1214-1215), ma non c'è nessun `beforeunload`: chiudere o
   ricaricare la scheda prima del giro perde gli ultimi cambi senza avviso.
2. **Il pulsante Save resta «Saved ✓» anche con modifiche non salvate** —
   `setSaveState` viene chiamato solo dentro `save()` (1187, 1200, 1203) e
   l'etichetta del pulsante (4836-4845) legge il solo `saveState`: dopo un
   salvataggio riuscito, una strada o una zona nuova non lo riportano a
   «💾 Save»; resta verde «Saved ✓» (fino a 15 s, il giro successivo del
   salvataggio automatico) mentre `dirtyRef` è di nuovo `true`.
3. **Esc lascia aperte tre finestre e non fa nulla fuori città** — il gestore
   `keydown` di `CityGame.tsx` (1378-1386) chiude pannelli, palette e finestre
   ma non `queryTile` (finestra Query, 2876), `connectAsk` (domanda di
   collegamento al confine, 4517) e `snapZoom` (ingrandimento dello snapshot,
   4701); la riga Esc del pannello Controls (`HelpPanel.tsx` 50) promette
   «Close palettes and panels / back to hand». Nelle altre pagine non esiste
   un gestore di Esc: `Regions.tsx` ha solo `onKeyDown` sui campi (280, 2182,
   2213) e `Workspace.tsx` nessuno, quindi restano aperti il Region builder
   (Regions 250), il wizard «Found city» (2151), le conferme Reset/Delete city
   e Delete region (1926-1946, 2057-2094), la finestra Exchange (Workspace
   56-72) e Help (Workspace 90-104).
4. **Spazio non attiva i pulsanti con il fuoco da tastiera** — il gestore
   `down` (1105-1108) chiama `e.preventDefault()` su Spazio per qualsiasi
   fuoco che non sia un campo (`isField`, 1101-1104, guarda solo input,
   textarea e select) e l'altro gestore (1349-1352) centra la vista sul tile
   sotto il cursore; la canvas della mappa (2524-2534) non è raggiungibile
   da tastiera (`tabIndex` assente). Così, con il fuoco su un pulsante (per
   esempio dopo Tab, o dopo un click sulla palette con il mouse sopra la
   mappa), Spazio non lo attiva e sposta la vista al posto del pulsante.
5. **Le coordinate del cursore sono illeggibili** — il riquadro del tile
   sotto il cursore (`CityGame.tsx` 3377-3381) usa
   `bg-slate-950/75 … text-[#2c3a60]`: testo blu scuro su fondo quasi nero
   (contrasto circa 1,8:1, sotto il 4,5:1 di un testo normale); accanto,
   l'anteprima (3370) e l'avviso (3417) usano testo chiaro su fondo scuro.
6. **Mini-mappa: tornando a «Normal map» resta accesa la vecchia mappa
   dati** — in `CityGame.tsx` la scelta della mappa dati (3262-3264) aggiorna
   `miniLayer` solo se il nuovo valore non è `none`, il tasto `M`
   (1397-1401) chiude il ciclo su `none` e le barre RCI (2297) passano a
   `none` dopo `rciI`: `miniLayer` resta la vecchia mappa. `gridData`
   (1647) si ricalcola ancora perché `miniLayer !== 'normal'` e la minimappa
   (1899-1906) continua a disegnare la sovrapposizione, mentre la casella
   «Use as mini-map» (4617-4623) appare spenta e disabilitata (perché
   `overlay === 'none'`): non si spegne da lì. La scheda `ui.md` (292-293)
   dice che «Use as mini-map richiede una mappa dati attiva» e che Default
   View riporta la mini-mappa normale.
7. **Tutorial: «Skip tour» non chiude il tour e «Start tutorial» riparte da
   un passo vecchio** — in `Tutorial.tsx` il pulsante Skip (96) chiama
   `finish(false)` (51-55), che scrive `{ done: false, step }`: il tutorial si
   riapre da solo alla città successiva perché `CityGame.tsx` (973) lo apre
   quando `!readTutorial().done`, e il commento di `TutorialState`
   (`tutorial.ts` 91-92) dice invece «done: true quando tutti i passi sono
   stati visti o il tour è stato saltato». D'altra parte Help → «▶ Start
   tutorial» (`CityGame.tsx` 3431) apre `TutorialGuide`, che prende il passo
   da `readTutorial().step` (Tutorial.tsx 26): dopo un tour saltato al passo
   5, Start riparte dal passo 5 e non dal primo.
8. **Testi che non dicono il vero** — (a) `HelpPanel.tsx` 40 mostra
   `? / ÷ · < / >`, ma il tasto è `/` (`CityGame.tsx` 1388: `'?' || '/'`;
   `÷` non è gestito) e il codice accetta anche `,` e `.` (1389, 1395); (b)
   la preferenza «Show tips at startup» (4029-4030) dice «A short controls
   tip when the city opens.», ma la stessa preferenza apre anche il tutorial
   di 11 passi (973) come dice `ui.md` 306-307; (c) i dialoghi `casino` e
   `prison` (`CityGame.tsx` 301-302) promettono fondi, criminalità e valore
   ma non l'approvazione −2, che `resolveDialog` applica (`city.ts`
   2290-2297) e che l'Impact Analysis scrive (`city.ts` 795-796): due parti
   dello stesso dialogo si contraddicono.
9. **Finestre senza ruolo e chiusure senza nome** — nessun componente ha
   `role="dialog"` né `aria-modal` (zero occorrenze in `src/components`); i
   contenitori modali sono 21 tra `CityGame.tsx`, `Regions.tsx` e
   `Workspace.tsx`; quattro pulsanti ✕ non hanno `aria-label` (Budget 3031,
   Advisors 3804, Layers 4560, Snapshot 4659); la canvas della mappa
   (2524-2534) e il select della mappa dati (3259-3266) non hanno nome; il
   ticker (3403-3410) stampa due volte lo stesso testo (anche per i lettori
   di schermo); i toggle Map/3D delle regioni (Regions 1959-1970) e le
   schede (Exchange 466-474, HelpPanel 78-86, Budget 3045-3056) non dicono
   quale è premuta.
10. **Exchange: dopo un Delete l'ultima pagina resta fuori intervallo** —
    l'elenco (`Exchange.tsx` 115-140) non corregge la pagina quando la
    risposta ha meno pagine; l'API (`src/app/api/exchange/route.ts` 26-66)
    rimanda `page` com'è, `items: []` e `pages` vero. Con un solo elemento
    in pagina 3 di 3, Delete (Exchange 179-192) ricarica la pagina 3: lista
    vuota, messaggio «No shared cities yet: press ⬆ Upload to share the
    first one.» (576-579) e contatore «3 / 2» (628-635).
11. **Numeri fissi nei testi invece che nel bilancio** — `toolDetails` in
    `CityGame.tsx` scrive «Cost: 5 § per tile» per cavo e tubo (617-618),
    «Cost: 10 § per tile» per le zone (629) e «Landmark: max 10 per city»
    (643); il pannello Structures scrive «/ 10» (3492). I numeri veri sono
    in `balance.ts`: `rules.wireCost` 5, `rules.pipeCost` 5, `zones.cost`
    10, `rules.maxLandmarks` 10 (386-387, 525-527). Oggi combaciano, ma
    cambiare il bilancio lascia i testi indietro.

## Punti del piano (in ordine)

### 1. Uscita dalla città: si esce solo a salvataggio riuscito — ✅ Fatto

- **Errore**: uscita anche con `save()` falso; nessun avviso alla chiusura
  della scheda (problema 1).
- **Correzione**: `leave` e `leaveAndLogout` passano per `leaveTo(then)`, che
  aspetta `save()` e chiama `onExit`/`onLogout` solo se il risultato è `true`
  (altrimenti si resta in città con l'avviso e «Retry save»);
  `savingPromiseRef` condivide il salvataggio in corso (chi chiama aspetta la
  stessa promessa e ne riceve l'esito, niente più attesa di 6 s con `false`);
  `save()` azzera `dirtyRef` all'inizio e lo rimette a vero in caso di errore,
  così le modifiche arrivate durante il salvataggio restano da salvare; la
  simulazione si ferma all'uscita (`leavingRef`) e si risalva se resta
  `dirty`; un listener `beforeunload` chiama `preventDefault` e imposta
  `returnValue` quando ci sono modifiche non salvate.
- **Verifica**: prova dal vivo (pagina temporanea `ui-preview` con `CityGame`
  e un finto server, poi tolta): con la PUT a 500 e una modifica (Sell nel
  Budget) «← Region» resta in città, mostra «Save failed (fake server)» e il
  pulsante diventa «Retry save»; rimessa la PUT a 200 «← Region» salva ed esce
  («EXITED to region»). `beforeunload` annullabile: non annullato dopo un
  salvataggio riuscito, annullato con una modifica pendente e dopo un
  salvataggio fallito.
- **Test**: prova dal vivo (componente React); 507 test motore invariati; e2e
  live 12/12.
- **Schede**: `ui.md` (regola dell'uscita e del salvataggio automatico, casi
  limite, verifica dal vivo), `sc3000-analysis.md` (revisione 53).

### 2. Pulsante Save: torna «💾 Save» con modifiche non salvate — ✅ Fatto

- **Errore**: «Saved ✓» fisso fino al giro successivo (problema 2).
- **Correzione**: `markDirty()` (in `CityGame.tsx`, al posto delle scritture
  dirette di `dirtyRef`) segna la modifica e conta le modifiche
  (`editSeqRef` + stato `editSeq`); `save()` prende il numero all'inizio e
  sul successo lo copia in `cleanSeq`; l'etichetta e il colore del pulsante
  usano `saveClean = saveState === 'saved' && editSeq === cleanSeq`: «Saved
  ✓» solo senza modifiche pendenti, «💾 Save» (colore normale) appena si
  modifica la città, «Retry save» se l'ultimo tentativo è fallito.
- **Verifica**: prova dal vivo (pagina temporanea `ui-preview` con `CityGame`
  e un finto server, poi tolta): con la simulazione in pausa, «💾 Save» →
  «Saved ✓» (verde); posata una strada (tesoro 20.000 → 19.990 §) il pulsante
  torna «💾 Save» (blu); «💾 Save» → «Saved ✓»; con la PUT a 500 «💾 Save» →
  «Retry save» con l'avviso, poi con la PUT a 200 «Retry save» → «Saved ✓».
- **Test**: prova dal vivo (componente React); 507 test motore invariati; e2e
  live 12/12.
- **Schede**: `ui.md` (regola del pulsante, casi limite, verifica dal vivo),
  `sc3000-analysis.md` (revisione 54).

### 3. Esc chiude ogni finestra, anche nelle regioni — ✅ Fatto

- **Errore**: Query, domanda di collegamento, zoom snapshot e finestre delle
  regioni restano aperti con Esc (problema 3).
- **Correzione**: l'handler Esc di `CityGame.tsx` azzera anche `queryTile`,
  `connectAsk` e `snapZoom`; un hook `useEscape(active, handler)` in
  `src/components/useEscape.ts` (ignora input, textarea, select e
  `contentEditable`, come fa già CityGame) chiude con Esc in `Workspace.tsx`
  Exchange e Help e in `Regions.tsx` il Region builder (`setWizard(null)` se
  non `pending`), il wizard Found (`closeFound()`, che già rispetta `pending`)
  e le conferme (`setConfirm(null)`).
- **Verifica**: prova dal vivo (pagine temporanee `ui-preview` e
  `ui-preview/regions`, poi tolte): in città Esc chiude la finestra Query, la
  domanda «Connect to sector (1, 0)?» e lo zoom dello snapshot (e
  riaprendo l'album la foto non è più ingrandita); nelle regioni Esc chiude
  il Region builder, il wizard «Found city · 1 of 8», la conferma «Yes,
  delete region», Exchange e Help; con il fuoco in un campo (nome regione,
  nome città, ricerca di Help) Esc non chiude, e dopo il blur sì.
- **Test**: prova dal vivo (componenti React); 507 test motore invariati; e2e
  live 12/12.
- **Schede**: `ui.md` (regola Esc per tutte le finestre, casi limite,
  verifica dal vivo), `exchange.md` (Esc chiude Exchange e Help),
  `sc3000-analysis.md` (revisione 55).

### 4. Spazio e fuoco: si attivano i pulsanti e la mappa prende il fuoco — ✅ Fatto

- **Errore**: Spazio annullato sempre, pulsanti non attivabili da tastiera,
  canvas non focalizzabile (problema 4).
- **Correzione**: la canvas della mappa è focalizzabile (`tabIndex={-1}`) e
  riceve il fuoco al `pointerdown` (`e.currentTarget.focus()`); la funzione
  `spaceForControl()` in `CityGame.tsx` riconosce il fuoco da tastiera
  (`:focus-visible`) su un pulsante o legame (`button`, `a`, `summary`,
  `[role="button"]`): lì il gestore `down` non chiama `preventDefault` e il
  ramo Spazio di `onKey` non centra la vista, così il pulsante si attiva;
  altrimenti Spazio resta della mappa e centra la vista sul tile del cursore.
- **Verifica**: prova dal vivo (pagina temporanea `ui-preview` con `CityGame`
  e un finto server, poi tolta): con il fuoco su «💰 Budget» (da script,
  `:focus-visible` vero) l'evento Spazio non è annullato e la pressione reale
  apre il Budget; il click sulla mappa porta `document.activeElement` sulla
  canvas; con la canvas focalizzata Spazio è annullato e la Query al centro
  dello schermo legge `Tile (100, 181)`, accanto al tile del cursore
  `(99, 180)` su cui la vista si è centrata.
- **Test**: prova dal vivo (componente React); 507 test motore invariati; e2e
  live 12/12.
- **Schede**: `ui.md` (regola dei tasti e del fuoco, casi limite, verifica
  dal vivo), `sc3000-analysis.md` (revisione 56). La riga Controls «Arrows ·
  Space — Pan view · center on cursor» resta quella.

### 5. Coordinate del cursore leggibili — ✅ Fatto

- **Errore**: contrasto circa 1,8:1 (problema 5).
- **Correzione**: il riquadro del tile sotto il cursore usa testo chiaro
  semibold `#e6edff` su `bg-slate-950/80` (prima `#2c3a60` su
  `bg-slate-950/75`), come l'anteprima e l'avviso accanto.
- **Verifica**: prova dal vivo (pagina temporanea `ui-preview` con `CityGame`
  e un finto server, poi tolta): puntatore sulla mappa → il riquadro mostra
  `tile (99, 187)` in chiaro su fondo scuro
  ([schermata](freemilk://file?path=/scratchpad/screenshots/riquadro-delle-coordinate-del-cursore-sotto-la-mappa-testo-c.jpg));
  contrasto calcolato dai colori (testo `rgb(230, 237, 255)`, fondo
  `bg-slate-950/80` = `#020617` all'80%): 10:1 sopra la neve, 13,5:1
  sull'erba, 14,7:1 sull'acqua, 17,4:1 sul nero (prima 1,2–1,8:1), sopra il
  4,5:1 richiesto.
- **Test**: prova dal vivo (schermata e calcolo del contrasto); 507 test
  motore invariati; e2e live 12/12.
- **Schede**: `ui.md` (regola dell'impaginazione, casi limite, verifica dal
  vivo), `sc3000-analysis.md` (revisione 57).

### 6. Mini-mappa: la mappa dati si spegne tornando a Normal map — ✅ Fatto

- **Errore**: `miniLayer` resta acceso (problema 6).
- **Correzione**: il tipo `OverlayKind` ora vive in `src/game/minimap.ts`
  (`iso.ts` lo importa e lo riesporta) insieme alla funzione pura
  `nextMiniLayer(mini, overlay)`: torna `'normal'` quando `overlay === 'none'`
  e `overlay` quando la mini-mappa è attiva (`mini !== 'normal'`); in
  `CityGame.tsx` `pickOverlay(next)` imposta la vista e chiama `nextMiniLayer`
  ed è usata dalla scelta della mappa dati, dal tasto `M`, dalle barre RCI e
  dal pannello Layers. Default View resta com'è (azzera già entrambi).
- **Verifica**: sonda motore; live (pagina temporanea `ui-preview` con
  `CityGame` e un finto server, poi tolta) confrontando i pixel del canvas
  della minimappa: con «Pollution» e «Use as mini-map» l'immagine cambia;
  scegliendo «Normal map» torna identica a quella normale (casella spenta e
  disabilitata); lo stesso con `M` da aura (`aura` → `none`) e con le barre
  RCI (`rci`, `rciR`, `rciC`, `rciI`, `none`).
- **Test**: engine «minimappa: tornando a Normal map la sovrapposizione si
  spegne» (`nextMiniLayer('pol', 'none') === 'normal'`,
  `nextMiniLayer('pol', 'pol') === 'pol'`,
  `nextMiniLayer('normal', 'tr') === 'normal'`,
  `nextMiniLayer('aura', 'none') === 'normal'`,
  `nextMiniLayer('normal', 'none') === 'normal'`,
  `nextMiniLayer('water', 'crime') === 'crime'`); 508 test motore; e2e live
  12/12.
- **Schede**: `ui.md` (regola e casi limite, test, verifica dal vivo),
  `sc3000-analysis.md` (revisione 58).

### 7. Tutorial: Skip chiude il tour, Start riparte dal passo 1 — ✅ Fatto

- **Errore**: Skip scrive `done: false`; Start riprende dal passo vecchio
  (problema 7).
- **Correzione**: in `src/game/tutorial.ts` tre funzioni pure:
  `finishTutorial()` → `{ done: true, step: 0 }`,
  `skipTutorial(state)` → `{ done: true, step: cleanTutorial(state).step }`,
  `restartTutorial()` → `{ done: false, step: 0 }`; `Tutorial.tsx` usa
  `finishTutorial`/`skipTutorial` (pulsanti Skip, Finish e Try First Steps);
  l'apertura da Help in `CityGame.tsx` scrive `restartTutorial()` prima di
  aprire, così il tour riparte dal passo 1; l'apertura automatica resta. Il
  commento di `TutorialState` resta valido.
- **Verifica**: sonda motore; live (pagina temporanea `ui-preview` con
  `CityGame` e un finto server, poi tolta): con «Show tips at startup»
  attivo il tutorial si apre al passo 1 di 11; due volte «Next →» porta a
  3 di 11; «Skip tour» lo chiude e scrive `{"done":true,"step":2}`; dopo il
  ricaricamento non riappare; «❔ Controls» → «▶ Start tutorial (11 steps)»
  lo riapre al passo 1 di 11 con `{"done":false,"step":0}`.
- **Test**: engine «tutorial: salta e finito segnano done, Start riparte dal
  primo passo» (le tre funzioni e `cleanTutorial` invariato); 509 test
  motore; e2e live 12/12.
- **Schede**: `ui.md` (tutorial: Skip chiude, Start riparte dal passo 1; casi
  limite; test; verifica dal vivo), `sc3000-analysis.md` (revisione 59).

### 8. Testi allineati al codice: velocità, suggerimenti e dialoghi — ✅ Fatto

- **Errore**: `÷`, «Show tips at startup», casino e prigione senza −2 di
  approvazione (problema 8).
- **Correzione**: (a) la riga dei controlli della velocità ora è
  `'? or / · < or >'` (niente `÷`) e la tabella `CONTROLS` vive in
  `src/game/helpControls.ts` (dati puri, usati da `HelpPanel.tsx` e dai
  test); (b) descrizione della preferenza → «A short controls tip and the
  guided tutorial when a city opens.»; (c) i testi `casino` e `prison` dicono
  «approval drops by 2»; `DIALOG_TEXT` passa in `src/game/dialogText.ts`
  (puro), importato da `CityGame.tsx` e dai test.
- **Verifica**: sonda motore (`CONTROLS` senza `÷`, riga della velocità con
  `?` e `/`; `impactAnalysis` dà approvazione −2 e `DIALOG_TEXT` nomina
  «approval drops by 2»); live (pagina temporanea `ui-preview` con `CityGame`
  e un finto server, con una città da 3.360 abitanti): Help → Controls mostra
  `? or / · < or >` e nessun `÷`; Preferenze mostra la descrizione nuova; il
  dialogo del casinò dice «approval drops by 2» e il suo Impact Analysis
  riporta `Approval 24% → 22% (−2)`.
- **Test**: engine «help: i controlli della velocità dicono ? e / (non ÷)» e
  «dialoghi: casino e prigione dicono −2 di approvazione come l'Impact
  Analysis»; 511 test motore; e2e live 12/12.
- **Schede**: `ui.md` (tasti, preferenza e dialoghi, test, verifica dal
  vivo), `sc3000-analysis.md` (revisione 60).

### 9. Finestre con ruolo e nome — ✅ Fatto

- **Errore**: nessun `role="dialog"`, chiusure senza nome, canvas e select
  senza nome, ticker doppio, toggle senza stato (problema 9).
- **Correzione**: `role="dialog" aria-modal="true"` e un `aria-label` sui 21
  contenitori modali di `CityGame.tsx` (17), `Regions.tsx` (2) e
  `Workspace.tsx` (2); `aria-label` su Budget, Advisors, Layers e Snapshot;
  `aria-label` sulla canvas della mappa della città e su quella della
  regione, `aria-hidden="true"` sulla miniatura della regione, `aria-label`
  sull'anteprima dell'architetto; `aria-label="City data map"` sul select
  della mappa dati; `aria-hidden` sulla seconda copia animata del ticker;
  `aria-pressed` su Map/3D, sulle schede di Exchange, Help e Scenario
  Creator e su Income/Expenditures; `aria-label` sulle ricerche di Help ed
  Exchange.
- **Verifica**: sonda `scratchpad/uicheck.js` che legge `src/components`
  (finestre, chiusure ✕, canvas, select, ticker, schede, ricerche): 7
  controlli, 0 mancanti; live (pagine temporanee `ui-preview` e
  `ui-preview/regions`, poi tolte): nel DOM le finestre Help, Snapshot
  album, Region builder, Found city, Exchange e Help delle regioni hanno
  `role="dialog"`, `aria-modal="true"` e il loro `aria-label`; le chiusure e
  le ricerche hanno l'`aria-label`; Income/Expenditures, le schede di Help
  ed Exchange e Map/3D cambiano `aria-pressed`; la canvas della mappa ha il
  nome; la seconda copia del ticker è `aria-hidden`.
- **Test**: sonda `uicheck.js` (come `scenecheck.js` per il disegno) e prova
  dal vivo (componenti React); 511 test motore invariati; e2e live 12/12.
- **Schede**: `ui.md` (accessibilità: ruolo e nome delle finestre, casi
  limite, verifica dal vivo), `sc3000-analysis.md` (revisione 61).

### 10. Exchange: pagina oltre l'ultima riportata all'ultima — ✅ Fatto

- **Errore**: pagina 3 su 2 vuota dopo un Delete (problema 10).
- **Correzione**: in `src/game/exchange.ts` la funzione pura
  `clampExchangePage(page, pages)` (intero ≥ 1, non oltre `pages`); in
  `Exchange.tsx` nell'effetto dell'elenco, quando la risposta ha `pages`
  minore di `page` e la ricerca è vuota, `setPage(clampExchangePage(page,
  pages))` e si ricarica una volta; il contatore e i pulsanti Prev/Next usano
  `shownPage = clampExchangePage(page, pages)`; «No shared … yet» compare
  solo a pagina 1 (a pagina oltre la prima vuota «No more … on this page.»).
- **Verifica**: sonda motore; live (pagina temporanea con `Exchange` e un
  finto server da 13 elementi, 12 per pagina, poi tolta): pagina 1 → «1 / 2»
  con 12 elementi; Next → pagina 2 → «2 / 2» con 1 elemento; Delete → la
  pagina 2 risponde vuota con `pages` 1, l'elenco torna a pagina 1 (richieste
  registrate: 1, 2, 2, 1), contatore «1 / 1», lista piena e nessun «No
  shared cities yet».
- **Test**: engine «Exchange: pagina oltre l'ultima riportata all'ultima
  pagina» (`clampExchangePage(3, 2) === 2`, `(1, 1) === 1`, `(5, 0) === 1`,
  `(0, 4) === 1`, `(2, 2) === 2`, `(7, 3) === 3`, `(2, 1.9) === 1`); 512
  test motore; e2e live 12/12.
- **Schede**: `exchange.md` (paginazione dopo un Delete, casi limite, test,
  verifica dal vivo), `sc3000-analysis.md` (revisione 62).

### 11. Numeri del bilancio nei testi dei pannelli — ✅ Fatto

- **Errore**: 5 §, 5 §, 10 § e «max 10» scritti a mano (problema 11).
- **Correzione**: i tipi dei tool, `ROAD_TOOLS`/`isRoadTool`/`isDriveTool`,
  `ZONE_TOOLS`, `SPECIAL_TOOLS` e `toolDetails` passano in
  `src/components/toolInfo.ts` (modulo puro senza React, import relativi come
  gli altri moduli provati) e lì i numeri vengono da `BALANCE.rules.wireCost`,
  `BALANCE.rules.pipeCost`, `BALANCE.zones.cost` e
  `BALANCE.rules.maxLandmarks`; `CityGame.tsx` importa da `toolInfo.ts`; il
  pannello Structures usa `BALANCE.rules.maxLandmarks` al posto di 10.
- **Verifica**: sonda motore; live (pagina temporanea `ui-preview` con
  `CityGame` e un finto server, poi tolta): il pannello dello strumento
  mostra «Cost: 5 § per tile» per il cavo, «Cost: 5 § per tile» per il tubo,
  «Cost: 10 § per tile» per la zona residenziale media e «Landmark: max 10
  per city» per l'arco; Structures & costs mostra «Landmarks 0 / 10».
- **Test**: engine «tool: i testi del pannello usano i numeri del bilancio
  (zona 10 §, cavo e tubo 5 §, 10 monumenti)» su `toolDetails('wire')`,
  `toolDetails('pipe')`, `toolDetails('rL')` e `toolDetails('arco')`; 513
  test motore; e2e live 12/12.
- **Schede**: `ui.md` (numeri del bilancio nei testi, test, verifica dal
  vivo), `sc3000-analysis.md` (revisione 63).

## Verifiche

A ogni punto: `npx tsc --noEmit`, `npx eslint src tests`, `./tests/run.sh`,
`npx tsc -p /tmp/scenecheck.tsconfig.json` + `scenecheck.js` (se si tocca il
disegno o `minimap.ts`: punto 6), `run_app`, verifica dal vivo della parte
toccata con la pagina temporanea `ui-preview` (`CityGame` o il componente
interessato con un finto server, poi tolta) e il browser del chat, commit,
push e e2e live 12/12. A ogni punto si aggiornano le schede indicate e
`docs/sc3000-analysis.md` (revisione nuova); il piano si chiude con il
quadro finale delle misure (stessa sessione: testi, accessibilità, flussi e
nessuna regressione di disegno).

## Ordine

1. Uscita dalla città: si esce solo a salvataggio riuscito — ✅ Fatto
2. Pulsante Save: torna «💾 Save» con modifiche non salvate — ✅ Fatto
3. Esc chiude ogni finestra, anche nelle regioni — ✅ Fatto
4. Spazio e fuoco: si attivano i pulsanti e la mappa prende il fuoco — ✅ Fatto
5. Coordinate del cursore leggibili — ✅ Fatto
6. Mini-mappa: la mappa dati si spegne tornando a Normal map — ✅ Fatto
7. Tutorial: Skip chiude il tour, Start riparte dal passo 1 — ✅ Fatto
8. Testi allineati al codice: velocità, suggerimenti e dialoghi — ✅ Fatto
9. Finestre con ruolo e nome — ✅ Fatto
10. Exchange: pagina oltre l'ultima riportata all'ultima — ✅ Fatto
11. Numeri del bilancio nei testi dei pannelli — ✅ Fatto

## Criteri di accettazione

- Ogni problema degli undici ha la sua prova (test motore per le parti pure:
  mini-mappa, tutorial, testi, Exchange, tool; prova dal vivo con la pagina
  temporanea per tastiera, Esc, salvataggio, contrasto e accessibilità) e la
  scheda aggiornata; `tests/run.sh` verde con i nuovi casi motore.
- Si esce dalla città solo a salvataggio riuscito; con modifiche non salvate
  la scheda avvisa prima di chiudersi; il pulsante Save non dice «Saved ✓»
  con modifiche pendenti.
- Esc chiude ogni finestra in città e nelle regioni; Spazio attiva i pulsanti
  con il fuoco da tastiera e centra la vista quando si lavora sulla mappa.
- La mappa dati non resta accesa in minimappa senza sovrapposizione attiva;
  Skip chiude il tour e Start riparte dal passo 1; testi e numeri combaciano
  con il codice e con il bilancio.
- Le finestre hanno ruolo e nome; nessuna regressione di disegno o
  prestazioni (`drawScene` 1,40 ms, `drawAnimations` 1,40 ms, 216 verifiche
  `scenecheck.js`, e2e 12/12).

## Quadro finale — ✅

Tutti gli undici punti del piano sono chiusi e verificati: ogni punto ha la sua
prova (test motore o sonda sui sorgenti, prova dal vivo con la pagina
temporanea e il browser) e la scheda aggiornata. Il motore ha 513 test verdi
(erano 507), la sonda `scenecheck.js` 216 verifiche, la sonda `uicheck.js` 7
controlli (0 mancanti) e l'e2e live è 12/12.

| Punto | Fatto principale | Verifica |
| --- | --- | --- |
| 1 — uscita | si esce solo a salvataggio riuscito, avviso `beforeunload` | PUT 500 → si resta con «Retry save»; PUT 200 → esce |
| 2 — pulsante Save | «Saved ✓» solo senza modifiche pendenti (`editSeq`/`cleanSeq`) | strada posata → «💾 Save»; salva → «Saved ✓» |
| 3 — Esc | chiude Query, collegamento, zoom snapshot e finestre delle regioni (`useEscape`) | Esc su 8 finestre; campo di testo escluso |
| 4 — Spazio e fuoco | pulsanti attivabili da tastiera, canvas focalizzabile | Budget con Spazio; click sulla mappa → canvas; Spazio centra |
| 5 — coordinate | testo `#e6edff` su `bg-slate-950/80` | contrasto 10:1 (neve) – 17,4:1 (nero) |
| 6 — mini-mappa | `nextMiniLayer`: Normal map spegne la sovrapposizione | pixel minimappa: torna identica alla normale |
| 7 — tutorial | `finishTutorial`/`skipTutorial`/`restartTutorial` | Skip → done; ricarica senza tour; Start → passo 1 |
| 8 — testi | `? or / · < or >`, preferenza e dialoghi (`dialogText.ts`, `helpControls.ts`) | 2 test motore + Help/Preferenze/casinò dal vivo |
| 9 — accessibilità | 21 finestre `role="dialog"`, chiusure, canvas, schede | `uicheck.js` 7/7 + DOM dal vivo |
| 10 — Exchange | `clampExchangePage`: pagina oltre l'ultima torna indietro | Delete in pagina 2 → pagina 1, «1 / 1» |
| 11 — numeri | `toolDetails` e Structures leggono `BALANCE` | numeri del bilancio nei pannelli |

Il disegno non cambia: le misure restano quelle del punto 7 della grafica
avanzata (`drawScene` 1,40 ms, `drawAnimations` 1,40 ms, 21,45M px in cache,
216 verifiche `scenecheck.js`, e2e 12/12).
