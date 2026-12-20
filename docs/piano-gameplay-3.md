# Piano di correzione del gameplay (terza tornata) — Metropoli 3000

Richiesta: analizzare a fondo il gioco per trovare le problematiche del
gameplay e preparare un piano per sistemarle. Metodo: lettura del motore
(`src/game/city.ts`, `src/game/balance.ts`, `src/game/scenarios.ts`,
`src/game/persist.ts`, `src/game/neighbors.ts`) e dell'interfaccia
(`src/components/CityGame.tsx`, `src/components/Regions.tsx`) confrontata con
le schede (`docs/spec/*.md`), sonde sul motore compilato (`./tests/run.sh`
scrive in `/tmp/sc3js`) e fuzz di 3 seed × 600 giorni con azioni casuali
(zone, strade, reti, ruspa, de-zone, alberi, stagni, edifici), dialoghi
risolti a caso, prestiti, disastri, knob cambiati e invarianti dopo ogni
giorno (zoneTiles coerenti con `types`, statistiche 0..100 e finite, fondi e
popolazione finiti). Il fuzz non trova errori di coerenza; le sonde isolano i
problemi di economia, regole e feedback qui sotto.

## Problemi trovati (con prova)

1. **Il tesoro riceve 1/24 del bilancio mostrato** — `CityGame.tsx` riga
   1125: `c.funds += (c.stats.income - c.stats.expenses) / 24;` a ogni giorno
   simulato (un tick = 1 giorno: `generated` cresce di 1, il mese avanza ogni
   4). Il Budget mostra entrate e uscite **giornaliere** (`+2.164 §` /
   `−549 §`), la proiezione di fine anno le moltiplica per 4 giorni al mese e
   per i mesi rimasti (`City.yearProjection`), la scheda `finance.md` dice la
   stessa cosa. La sonda su Hamlet (città di partenza gratuita): dopo 30
   giorni il tesoro va da 30.000 a **31.442 §** (+1.442) mentre la somma
   giornaliera di entrate − uscite è **+13.000 §**; la proiezione di fine
   anno del Budget (× 4 giorni al mese × i mesi rimasti) promette 32.300 §
   per i 5 mesi che restano, cioè ~77.500 § l'anno. Con il `/24` le tasse
   valgono 24 volte meno del
   mostrato e la manutenzione è quasi gratis: il Budget non è affidabile e
   ogni scelta economica (tasse, budget, prestiti, ordinanze) si basa su
   numeri falsi.
2. **Gli acquisti non controllano i fondi** — `apply` (`city.ts` riga 1941)
   scala il costo totale **dopo** il ciclo delle operazioni, e solo
   `canPlaceBuilding`, `canPlaceCustomBuilding` e `canPlaceSpecial` guardano
   `funds < costo`. Strade, zone, cavi, tubi, binario metro, paesaggio,
   de-zone, ruspa e i singoli tile di zona speciale (`applySingle`) non
   controllano nulla; una serie di edifici in un solo `apply` supera il
   controllo perché i fondi calano solo alla fine. Sonda: con 5 § si posano
   10 strade (100 §) → fondi **−95**; con 6.000 § due centrali a carbone
   (4.000 l'una) in un solo `apply` → fondi **−2.000**; con 2 § si alza la
   terra (6 §), si posa un tubo (5 §) e si zappa. La scheda `finance.md`
   dice «solo gli acquisti controllano `funds < costo`»: oggi i fondi
   scendono sotto zero per gli acquisti.
3. **I budget di sanità, istruzione e parchi non cambiano l'efficacia** —
   `simulate` scala le uscite con `k(4)`..`k(8)` (`k(i) = 0,4 + knob/100 ×
   1,2`) ma l'efficacia dipende dal budget solo per polizia (knob 4) e
   vigili (knob 5, `serviceEfficacy`). La copertura di ospedale, scuole,
   università, biblioteche, musei, parchi e cultura (`coverageOf` →
   `zoneCoverageOf`) ignora il budget. Sonda su Station square: knob 6, 7 e 8
   al 100% → uscite 793 §/giorno; al 0% → 672 §/giorno (**−121 §/giorno**)
   con istruzione 70, vita media 70, EQ giovani 72, EQ adulti 22, aura 53–54,
   valore 83 e approvazione 47 **identici**. Contraddice `finance.md` («il
   livello del budget (0–100%) moltiplica costo ed efficacia») e il
   marcatore del 50% nel Budget: azzerare sanità, istruzione e parchi è un
   risparmio senza conseguenze.
4. **Il regalo del reattore a fusione si incassa all'infinito** —
   `resolveDialog('gift_fusion', true)` (`city.ts` righe 2081-2085) prova a
   posare l'impianto in un punto fisso (8,8): se la posa fallisce rimette il
   dialogo in coda **ma paga lo stesso** `funds = prima + 60.000`. Sonda con
   la strada su (8,8): fondi 0 → **60.000** → **120.000** e nessun impianto;
   il dialogo torna, quindi si può ripetere. Inoltre il punto (8,8) è fisso e
   non scelto dal sindaco (il City Arch è già stato portato alla posa scelta
   con lo stato `arcoGift`); su città con acqua, roccia o strada in (8,8) il
   regalo non si posa mai.
5. **Prestiti: la rata oltre il 25% dei ricavi passa a città nuova** —
   `takeLoan` (`city.ts` riga 863) salta il controllo quando `stats.income`
   è 0 (prima del primo giorno simulato): sonda, città appena fondata →
   `takeLoan(50000)` accettato con rata **555 §/mese** e reddito reale
   65 §/giorno (25% = 16 §/giorno). La regola della scheda (`finance.md`) e
   del pannello («rata ≤ 25% dei ricavi») vale solo da quando il reddito è
   già calcolato.
6. **Petizione e Impact Analysis promettono effetti che il motore non fa** —
   il dialogo `petition` e `impactAnalysis` dicono «approvazione +4, valore
   +3, traffico +1, inquinamento +1, criminalità −1»; `resolveDialog` taglia
   solo l'aliquota residenziale di 20 punti (righe 2105-2108). Sonda con due
   città uguali, 40 giorni: senza petizione approvazione 34, valore 66,
   traffico 100, inquinamento 21, criminalità 56; con petizione accettata
   approvazione **37** (+3), valore **67** (+1), traffico/inquinamento/
   criminalità **invariati**. Anche `advice` dichiara nel Impact Analysis
   taglio delle tasse e +3 di approvazione, ma risolvere `advice` non cambia
   nulla.
7. **Scenari vinti il primo giorno** — con la città di partenza «Town grid»
   (gratuita) e un solo `simulate`: «Land Rush» target 70% → valore **86**,
   **vinto**; «City of Scholars» target 70% → istruzione **70**, **vinto**.
   Il valore del terreno parte già a 86% (base 0,28 + reti 0,32 + centro 0,16
   + …) e l'istruzione a 70% (base 0,25 + scuola 0,45): due scenari si
   chiudono senza giocare. Dopo la correzione del punto 1, anche «Balanced
   Books» (60.000 §) si apre in ~31 giorni; gli altri scenari vanno riprovati
   sullo stesso banco.
8. **Ordinanze: costo annuo su 365 giorni invece che sull'anno di gioco** —
   il Budget (`CityGame.tsx` righe 3175-3176) mostra `costo × % × 365 §/yr`,
   ma l'anno di gioco dura **48 giorni** (12 mesi × 4 giorni, come
   `DAYS_PER_MONTH` e la proiezione di fine anno): il costo annuo mostrato è
   7,6 volte quello vero (e la scheda `finance.md` documenta il × 365).
9. **Piccole incoerenze** — (a) la fermata bus ha capacità **120** nel
   catalogo (`BALANCE.transport.busstop.capacity`) e **150** nella capacità
   di traffico (`BALANCE.transit.busCapacity`) e nella scheda `transport.md`
   (tabella 120, formula 150); (b) il dialogo `advice` entra in coda senza
   controllare se c'è già (`city.ts` riga 3643): sonda, 460 giorni con
   l'aliquota al 90% → tre voci `advice` accumulate; (c) `City.roadStep`
   (`city.ts` riga 2448) ripete `bankStep(row, col + 1)` al posto di
   `bankStep(row + 1, col)` nel ramo senza tratto d'acqua; (d) il tutorial
   (passo 5) dice di collegare la centrale con le linee elettriche, mentre
   la centrale copre 96 tile da sola e le linee servono oltre quel raggio;
   (e) `emptyLand` non viene tolto quando una zona si posa su un tile libero
   (resta un elenco parallelo non aggiornato, mai letto: da togliere o
   tenere in pari).

## Punti del piano (in ordine)

### 1. Tesoro: il bilancio giornaliero entra per intero — ✅

- **Errore**: `/24` nel ciclo di simulazione (problema 1).
- **Correzione**: `City.settleDay()` in `src/game/city.ts` aggiunge
  `stats.income − stats.expenses` a `funds` e restituisce la differenza;
  `CityGame.tsx` lo chiama dopo `simulate` al posto di `/24`. `simulate`
  resta com'è (i test che chiamano solo `simulate` non cambiano).
- **Verifica**: sonda dopo la correzione — Hamlet: 30 giorni 30.000 →
  **43.900 §** (prima 31.442), 96 giorni 204.409 §, 365 giorni 847.371 §,
  uguale alla somma dei bilanci giornalieri; Town grid: 30 giorni 62.052 §
  (prima 32.198); città vuota: −209 §/giorno (uscite base 274 contro
  entrate 65), la proiezione di fine anno è negativa; «Balanced Books»
  passa da giorno 1 a giorno 31 (da rivedere al punto 7).
- **Test**: 482 test motore con i nuovi «tesoro: ogni giorno aggiunge
  entrate − uscite del bilancio» (due giorni di `settleDay()` sommano il
  bilancio intero, non 1/24) e «tesoro: senza impianti le uscite base
  superano le entrate e il tesoro scende»; `tick()` e il fuzz dei test ora
  usano `settleDay()`.
- **Schede**: `finance.md` (tesoro giornaliero, caso della città senza
  impianti, test), `ui.md` (entrate/uscite §/giorno uguali a `settleDay`),
  `sc3000-analysis.md` (revisione 44).

### 2. Fondi controllati in ogni acquisto — ✅

- **Errore**: costo scalato dopo il ciclo e nessun controllo in `applySingle`
  (problema 2).
- **Correzione**: in `apply` il costo si scala **a ogni operazione riuscita**
  (così le opere seguenti vedono il tesoro già calato); in `applySingle` e
  `editTerrain` i fondi si controllano per strada, street, avenue, highway,
  railtrack, zone, cavo, tubo, binario metro, zona speciale, alza/abbassa/
  livella, alberi, stagno, de-zone e ruspa (messaggio `Insufficient funds (N)`
  con la stessa forma di `canPlaceBuilding`), senza applicare nulla se non
  basta; le zone speciali continuano a controllare il rettangolo intero in
  `canPlaceSpecial`. Nuovi `City.opCost(op, roadSet)` e `City.opsCost(ops)`
  calcolano il costo di un'operazione o di un trascinamento senza applicarli
  (stesse regole di `apply`, 0 se non cambia nulla); in `CityGame` il
  trascinamento somma il costo, l'anteprima mostra «N tile · § costo» e, se
  il tesoro non basta, diventa rossa con «Not enough funds · need § M more»;
  anche il paesaggio e il binario metro segnalano i fondi corti.
- **Verifica**: sonde — 35 § e 10 strade → 3 posate (30 §), 5 § restanti,
  «Insufficient funds (10)»; 25 § e 3 zone → 2 posate; cavo e tubo si
  fermano a 2 §; alzare (6 §) rifiutato con 5 §, albero rifiutato con 0 §;
  de-zone e ruspa rifiutate con 0 §; 6.000 § e due centrali in un solo
  `apply` → una sola, fondi 2.000; `opsCost` combacia con il costo pagato da
  `apply`. Prova dal vivo (pagina temporanea `gp3-preview` con `CityGame` e
  un finto server, poi tolta): trascinamento di 4 tile con 25 § → fantasma
  rosso con «Not enough funds · need § 11.979 more» a tesoro negativo e,
  in pausa con 25 §, due tratti di strada posati (20 §), tesoro § 5 e avviso
  «Insufficient funds (10)»
  ([anteprima](freemilk://file?path=/scratchpad/screenshots/punto-2-anteprima-rossa-con-not-enough-funds-durante-il-tras.jpg),
  [esito](freemilk://file?path=/scratchpad/screenshots/punto-2-drag-di-strada-con-25-in-pausa-posati-solo-i-tratti-.jpg)).
- **Test**: 489 test motore con «fondi: le strade costano solo se il tesoro
  basta (mai sotto zero)», «fondi: le zone si posano solo con i fondi
  necessari», «fondi: cavo e tubo si pagano a tile e si fermano quando il
  tesoro è corto», «fondi: il paesaggio (alzare, alberi) controlla il costo»,
  «fondi: anche de-zone e ruspa controllano il tesoro», «fondi: due edifici
  in un solo apply non superano il tesoro» e «fondi: il costo dell'anteprima
  (opsCost) combacia con quanto paga apply»; la città di prova grande del
  test principale parte con 1.000.000 § per coprire tutte le opere.
- **Schede**: `finance.md` (regola degli acquisti, costo vivo, casi limite,
  test), `ui.md` (anteprima e costo vivo del trascinamento), `transport.md`,
  `planning.md`, `terrain.md` (fondi insufficienti), `sc3000-analysis.md`
  (revisione 45).

### 3. Budget dei servizi: efficacia legata al budget — ✅

- **Errore**: knob 6, 7 e 8 cambiano solo le uscite (problema 3).
- **Correzione**: in `simulate` `coverageOf(key)` moltiplica la copertura
  per `k(knob)` (0,4 al 0%, 1,0 al 50%, 1,6 al 100%, risultato limitato a
  1) per sanità (knob 6: ospedale), istruzione (knob 7: scuole, college,
  università, biblioteche, musei) e parchi e cultura (knob 8: parchi,
  piazze, teatri, stadi, zoo, marina, parchi sportivi, parco giochi,
  fontana, stagno, cattedrale, torre TV, ruota, piramide); al 50% `k` vale
  1 e i numeri restano quelli di sempre; polizia e vigili restano con la
  loro formula (0,5 + 0,5 × budget) in `serviceEfficacy`. Il pannello
  Expenditures aggiorna la nota («il budget di ogni dipartimento moltiplica
  costo ed efficacia: 40% allo 0%, pieno al 50%, fino al 160% al 100%»).
- **Verifica**: sonda su una città con scuola, ospedale e parco che coprono
  metà delle zone — al 50%: uscite 536 §/giorno, istruzione 46, vita media
  79, aura 39, approvazione 46; al 100%: uscite 693, istruzione 58, vita 85,
  aura 45, approvazione 53, EQ giovani 37 → 55; allo 0%: uscite 379,
  istruzione 33, vita 74, aura 32, approvazione 39, EQ giovani 18. Su Town
  grid (scuola già a copertura piena): allo 0% uscite 658 → 601, istruzione
  70 → 43, EQ giovani 73 → 33, aura 30 → 24, approvazione 34 → 28; al 100%
  uscite 722 e istruzione 70 (copertura già al tetto di 1).
- **Test**: 491 test motore con «budget: sanità, istruzione e parchi al
  100% danno più copertura, allo 0% meno» e «budget: al 50% la copertura
  resta quella di prima»; i casi HEA e «servizi civici» restano verdi al
  50%.
- **Schede**: `finance.md` (regola del budget e costo/efficacia),
  `hea.md` (budget dei dipartimenti, formule, casi limite e test),
  `planning.md` (valore e aura con le coperture a budget), `ui.md` (nota
  del pannello), `sc3000-analysis.md` (revisione 46).

### 4. Regalo del reattore a fusione: si posa dove vuole il sindaco, una volta sola — ✅

- **Errore**: posa fissa a (8,8), pagamento ripetuto a ogni accettazione
  (problema 4); inoltre il dialogo `gift_fusion` non arrivava mai da solo.
- **Correzione**: come per il City Arch: stato `fusionGift: 'idle' |
  'accepted' | 'refused'` (salvato nello stato), `fusionPending()`;
  accettare eroga i 60.000 § dei lavori **una volta sola** (un secondo invio
  non paga di nuovo) e accende la modalità di posa in `CityGame`
  (`fusionPlace`, banner «Placing S.C. 3000 Reactor (4×4, free gift)»,
  fantasma 4×4, impronta 4×4, etichetta «§ 0», Esc/Done per interrompere e
  ripresa al ricaricamento); `City.placeFusionGift(row, col)` posa il
  reattore gratis (canPlaceBuilding con `free`, nessun addebito) e
  `placeBuildingAt` condiviso con `applySingle`; il regalo arriva con 4.000
  abitanti e nessun reattore; rifiutare chiude il regalo; `rewards()` segna
  `gift_fusion` non più disponibile e l'Impact Analysis dice i 60.000 § e i
  320 §/giorno di manutenzione della rete (8.000 × 4%).
- **Verifica**: sonda — il regalo arriva il giorno 34 su Town grid (4.128
  abitanti), si accetta una volta (30.000 + 60.000 = 90.000 § anche con un
  secondo invio), il reattore si posa gratis su un lotto 4×4 anche con 100 §
  in cassa (`free` ok, costo normale «Insufficient funds (60,000)»), su un
  tile occupato non entra e il regalo aspetta. Prova dal vivo (pagina
  temporanea `gp4-preview` con `CityGame` e un finto server, poi tolta):
  banner e impronta 4×4 con etichetta «§ 0», clic al centro → reattore
  posato, banner sparito e avviso «Fusion reactor placed»
  ([anteprima](freemilk://file?path=/scratchpad/screenshots/punto-4-impronta-4-4-verde-e-fantasma-del-reattore-a-fusione.jpg),
  [esito](freemilk://file?path=/scratchpad/screenshots/punto-4-reattore-a-fusione-posato-dal-sindaco-gratis-al-cent.jpg)).
- **Test**: 496 test motore con «regalo reattore: accettare non posa al
  centro e non paga due volte», «regalo reattore: si posa dove vuole il
  sindaco e il regalo è concluso», «regalo reattore: su un tile occupato non
  si posa e aspetta», «regalo reattore: rifiutare chiude per sempre» e
  «salvataggio: il regalo del reattore resta dopo il reload».
- **Schede**: `ui.md` (modalità di posa del reattore), `neighbors.md`
  (Rewards e casi limite), `architect.md` (stato versione 8 con `fusionGift`),
  `sc3000-analysis.md` (revisione 47).

### 5. Prestiti: rata entro il 25% dei ricavi anche a città nuova — ✅

- **Errore**: controllo saltato con `stats.income` a 0 (problema 5).
- **Correzione**: `takeLoan` rifiuta quando la rata supera il 25% delle
  entrate giornaliere anche con reddito 0: «The city has no income yet: the
  monthly payment (555 §) would exceed 25% of the city income: raise income
  to 2,220 §/day or borrow less»; con reddito insufficiente il messaggio
  dice il reddito necessario (`rata / 0,25`).
- **Verifica**: sonda — città nuova: `takeLoan(50000)` e `takeLoan(1000)`
  rifiutati (555 § → servono 2.220 §/giorno; 11 § → 44 §/giorno); dopo un
  giorno di simulazione (`income` 65 §/giorno) 1.400 § accettato (rata 16 §)
  e 1.500 § rifiutato (rata 17 §, servono 68 §/giorno).
- **Test**: 497 test motore con «prestiti: a città nuova la rata oltre il
  25% viene rifiutata»; il caso «prestiti: 1.000–50.000 § …» imposta il
  reddito della città (1.600 §/giorno) prima dei prestiti.
- **Schede**: `finance.md` (regola, numeri, casi limite, test),
  `sc3000-analysis.md` (revisione 48).

### 6. Petizione e Impact Analysis coerenti con il motore — ✅

- **Errore**: effetti promessi e non dati (problema 6).
- **Correzione**: `resolveDialog('petition', true)` taglia l'aliquota
  residenziale di 20 punti **e** dà approvazione +4 (limitata a 100), come
  dicono dialogo e Impact Analysis; `impactAnalysis` per la petizione riporta
  solo effetti veri: reddito perso `pop × 0,55 × 0,2 × 2 × (0,8 + valore ×
  0,5)`, approvazione +4, valore +1 (quota 0,05 delle tasse), traffico,
  inquinamento e criminalità a 0; `advice` ha 7 righe con Δ 0 (consiglia e
  basta).
- **Verifica**: sonda a coppie su due città uguali (Town grid, 40 giorni) —
  con la petizione accettata approvazione 40 → 44 subito dopo la risposta e
  37 contro 34 il giorno dopo (+3 dall'aliquota 50 → 30), valore 67 contro 66
  (+1), traffico 100, inquinamento 21 e criminalità 56 uguali; rifiutare 60 →
  56 con l'aliquota ferma a 50; Impact Analysis della petizione: reddito
  −1.344 §/giorno, approvazione +4, valore +1, resto 0; `advice`: tutto 0.
- **Test**: 499 test motore — «Impact Analysis, Dismiss Petitioner e Rewards
  & Opportunities» aggiornato (petizione: approvazione +4, valore +1, traffico
  e criminalità 0; `advice` con Δ 0) e nuovi «petizione: accettare dà +4 di
  approvazione e taglia le tasse; rifiutare costa −4» e «petizione: rifiutare
  costa 4 punti e l'approvazione non supera 100».
- **Schede**: `neighbors.md` (regola, tabella, casi limite, test), `ui.md`
  (Impact Analysis con soli effetti veri), `sc3000-analysis.md` (revisione
  49).

### 7. Scenari: niente vittorie al primo giorno — ✅

- **Errore**: «Land Rush» e «City of Scholars» vinti con 36 abitanti
  (problema 7); la sonda su tutti gli scenari e le tre città di partenza
  trova anche «Flood Alert» (approvazione 53 ≥ 50 a Station square) e
  «Green Horizon» (aura 56 ≥ 55, inquinamento 1 ≤ 30) vinti al primo giorno.
- **Correzione**: banco comune (Hamlet, Town grid, Station square, con il
  tesoro del punto 1) e target rivisti: Land Rush 70 → **95%**, City of
  Scholars 70 → **85%**, Green Horizon aura 55 → **65%**; Flood Alert ha un
  secondo goal «Hold on through the fires and storms (92 days)»: in Add Goals
  legge `start` dal giorno corrente e in Main calcola `dy = giorno − start`,
  così si vince solo tenendo l'approvazione al 50% dopo gli incendi (~46) e
  il tornado (~91). «Balanced Books» resta 60.000 § (con il tesoro giornaliero
  si vince in ~31 giorni su 288).
- **Verifica**: banco su 17 scenari × 3 città di partenza: tutti `active` al
  giorno 1 (nessuno vinto o perso); «senza giocare» Land Rush, City of
  Scholars, Green Horizon e Flood Alert si perdono alla scadenza; giocando:
  Land Rush con 4 parchi, piazza e inceneritore (valore 100%), City of
  Scholars con una biblioteca (istruzione 92%), Green Horizon con 3 parchi e
  museo (aura 71, inquinamento 6%), Flood Alert con il set completo di
  servizi, trasporti e budget al 100% (approvazione minima 61, vinto al
  giorno 92).
- **Test**: 501 test motore con «scenari: nessuno è vinto o perso il primo
  giorno (banco delle città di partenza)» e «scenari: Land Rush, City of
  Scholars, Green Horizon e Flood Alert non si vincono al giorno 1 e sì
  giocando»; aggiornati i casi «scenario script: scenario della libreria con
  script, goal di Add Goals e rank» (2 goal, timer `main.6`/`main.7`/`main.8`)
  e «scenario script: il goal dello scenario segue i dati della città»
  (`start`, `dy`, goal `survive`).
- **Schede**: `scenario-script.md` (tabella dei 17 target, casi limite,
  test), `sc3000-analysis.md` (revisione 50).

### 8. Ordinanze: costo annuo nell'anno di gioco — ✅ Fatto

- **Errore**: × 365 invece di × 48 (problema 8).
- **Correzione**: `GAME_DAYS_PER_YEAR = 48` e `ordinanceYearly(giornaliero, pct)`
  in `balance.ts` (12 mesi × 4 giorni); il Budget di `CityGame.tsx` usa
  `ordinanceYearly(o?.cost ?? 0, pct)` e `ordinanceYearly(o?.income ?? 0, pct)`
  al posto di × 365.
- **Verifica**: sonda — ordinanza Rifiuti al 100%: 28 §/giorno = 1.344 §/anno
  di gioco (non 10.220 §); al 50% 672 §; ticket 15 → 720 §; 35 → 1.680 §.
- **Test**: «ordinanze: costo annuo = giornaliero × 48 giorni di gioco»
  (verifica anche `GAME_DAYS_PER_YEAR === 12 × DAYS_PER_MONTH`).
- **Schede**: `finance.md`, `ui.md`.

### 9. Piccole correzioni e testi — ✅ Fatto

- **Fermata bus**: capacità 150 nel catalogo (`BALANCE.buildings.busstop`)
  come nella formula (`BALANCE.transit.busCapacity`); scheda `transport.md`
  aggiornata (tabella 150, non 120).
- **`advice` in coda una volta sola**: `!this.dialogs.includes('advice')` in
  `simulate` (riga 3885), niente doppioni (test: 460 giorni con l'aliquota al
  90% → una sola voce).
- **`City.roadStep`**: il quarto controllo del ramo senza acqua è
  `bankStep(row + 1, col)` (non più `row, col + 1`); test sulla quota
  dell'impalcato di un ponte di un tile (segue la riva sotto, 3 contro 1).
- **Tutorial**: passo 5 «la centrale copre 96 tile; le linee elettriche
  portano la corrente oltre quel raggio» e passo 7 «la torre dell'acqua copre
  40 tile; i tubi servono per le zone dense e oltre il raggio»; scheda `ui.md`
  aggiornata.
- **`emptyLand`**: tolto in `applySingle` quando una zona o un edificio
  prendono il tile (`placeBuildingAt` compreso); test che l'elenco resta pari
  ai tile liberi (zona, parco, stagno, de-zone, drenaggio).
- **Schede**: `transport.md`, `ui.md` (tutorial e advisor), `planning.md`
  (`emptyLand`), `utilities.md` già allineata; `sc3000-analysis.md`
  (revisione 52).

## Verifiche

A ogni punto: `npx tsc --noEmit`, `npx eslint src tests`, `./tests/run.sh`,
`npx tsc -p /tmp/scenecheck.tsconfig.json` + `scenecheck.js` (se tocca il
disegno; i punti 1–8 non lo toccano), `run_app`, verifica dal vivo della
parte toccata (pagina temporanea con `CityGame` e un finto server, poi
tolta), commit, push e e2e live 12/12. A ogni punto si aggiornano le schede
indicate e `docs/sc3000-analysis.md` (revisione nuova); il piano si chiude
con il quadro finale delle misure (stessa sessione: fondi giornalieri,
scenari, prestiti, budget, chiamate invariate).

## Ordine

1. Tesoro: bilancio giornaliero intero — ✅ Fatto
2. Fondi controllati in ogni acquisto — ✅ Fatto
3. Budget dei servizi: efficacia legata al budget — ✅ Fatto
4. Regalo del reattore a fusione: posa scelta e una volta sola — ✅ Fatto
5. Prestiti: rata entro il 25% dei ricavi — ✅ Fatto
6. Petizione e Impact Analysis coerenti con il motore — ✅ Fatto
7. Scenari: niente vittorie al primo giorno — ✅ Fatto
8. Ordinanze: costo annuo nell'anno di gioco — ✅ Fatto
9. Piccole correzioni e testi — ✅ Fatto

## Criteri di accettazione

- Ogni problema dei nove ha il suo caso motore (e dove serve la verifica dal
  vivo) e la scheda aggiornata; `tests/run.sh` verde.
- Il tesoro cambia di entrate − uscite per ogni giorno simulato e coincide
  con il Budget; gli acquisti non portano mai i fondi sotto zero; a 50% di
  budget i numeri di sanità, istruzione e parchi restano quelli di oggi.
- Nessuno scenario è vinto o perso il primo giorno; ogni regalo si riceve una
  volta sola; i prestiti rispettano il 25%; il costo annuo delle ordinanze
  usa i 48 giorni dell'anno di gioco.
- Chiamate e tempi di gioco e di disegno restano quelli del punto 7 della
  grafica avanzata (nessuna regressione: `drawScene` 1.40 ms, `drawAnimations`
  1.40 ms, 480 test motore, 216 verifiche `scenecheck.js`, e2e 12/12).

## Quadro finale — ✅

Tutti i nove punti del piano sono chiusi e verificati con casi motore e
schede aggiornate; `tests/run.sh` è verde (507 test) e l'e2e live è 12/12.

| Punto | Fatto principale | Verifica |
| --- | --- | --- |
| 1 — tesoro | `City.settleDay()` somma entrate − uscite per ogni giorno | «tesoro: ogni giorno aggiunge entrate − uscite del bilancio» |
| 2 — fondi | `opCost`/`opsCost` e controllo fondi per ogni opera | 7 casi «fondi: …», anteprima costo vivo |
| 3 — budget servizi | `coverageOf` = copertura × `k(knob)` per sanità, istruzione e parchi | 2 casi «budget: …» (100%, 50%, 0%) |
| 4 — regalo reattore | `fusionGift`, `placeFusionGift` e posa scelta gratuita | 5 casi «regalo reattore: …» e salvataggio |
| 5 — prestiti | `takeLoan` chiede rata ≤ 25% dei ricavi anche a reddito 0 | «prestiti: a città nuova la rata oltre il 25% viene rifiutata» |
| 6 — petizione | +4 approvazione, taglio aliquota e Impact Analysis veritiero | «petizione: accettare…» e «petizione: rifiutare…» |
| 7 — scenari | target rivisti (95, 85, 65) e Flood Alert con goal a 92 giorni | banco 17 scenari × 3 città di partenza |
| 8 — ordinanze | costo e incasso annui × 48 giorni (`ordinanceYearly`) | «ordinanze: costo annuo = giornaliero × 48 giorni di gioco» |
| 9 — piccole correzioni | fermata bus 150, `advice` una volta, `roadStep`, testi tutorial, `emptyLand` | 5 nuovi casi motore e schede allineate |

Le misure di riferimento restano quelle del punto 7 della grafica avanzata
(`drawScene` 1,40 ms, `drawAnimations` 1,40 ms, 216 verifiche
`scenecheck.js`, e2e 12/12); i nove punti toccano solo regole e testi, non il
disegno.
