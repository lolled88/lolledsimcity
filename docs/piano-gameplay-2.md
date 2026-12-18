# Piano di verifica del gameplay (seconda tornata) — Metropoli 3000

Richiesta: verificare a fondo perché le zone messe non fanno edifici, perché gli
edifici come il power plant continuano a ricostruirsi, cercare altri errori di
gioco e sistemare l'interfaccia, soprattutto la parte in basso sovrapposta.
Metodo: sonde sul motore compilato, prova dal vivo dell'interfaccia (pagina
temporanea con CityGame e un finto server) e confronto con le schede.

## Errori trovati

1. **Elettricità e acqua non arrivano alle zone** (`src/game/city.ts`,
   `siteLayers`): le centrali e le sorgenti usavano 5 e 7 tile per tutte, mentre
   `BALANCE.buildings` e il pannello dello strumento dicono «Coverage radius:
   96 tiles» per la centrale a carbone (60 eolico, 80 solare, 120 reattore, 42
   la torre dell'energia) e 40 / 54 / 50 per torre dell'acqua, pompa e
   dissalatore. Nelle città di partenza (Starter Town) le zone restavano
   senza corrente (3–20%) e senza acqua (4–13%) e non crescevano mai: «le zone
   messe non fanno edifici». La città di partenza «Station square» non aveva
   nemmeno una centrale.
2. **Gli edifici abbandonati che crollano rinascono** (`simulate`): al crollo
   per abbandono l'edificio entrava in coda di ricostruzione; rinato senza
   servizi, tornava in abbandono e crollava di nuovo: il power plant senza
   acqua crollava e si ricostruiva ogni ~140 giorni («continua a
   ricostruirsi»).
3. **Bonus centro sul centro sbagliato** (`simulate`): il valore del terreno
   usava 128,128 fissi invece del centro del lotto: nei lotti 2×2, 2×1, 3×2 e
   4×1 il bonus centro era zero o sbagliato.
4. **Parte in basso dell'interfaccia sovrapposta** (`CityGame.tsx`): il footer
   era assoluto con `h-12` e `overflow-x-auto` e 1.515 px di contenuto in
   1280: il gruppo del nome si schiacciava a larghezza 0, date e fondi
   finivano uno sopra l'altro, «Pop» coperto; il pannello «City data» arrivava
   a y=766, sotto il footer (752) e dietro la minimappa (y 628–744); il
   riquadro dello strumento si sovrapponeva alla minimappa di 8 px; ticker
   contro pannello e footer; etichetta «Simulation Paused» sopra il ticker.

## Punti del piano

### 1. Raggi di copertura di centrali e sorgenti — ✅ Fatto

- `siteLayers`: le centrali e la torre dell'energia accendono entro il loro
  raggio (`BALANCE.buildings[key].radius`, almeno 5 tile); gli altri edifici
  alimentati restano a 5 tile (catena); le linee elettriche restano a 5 tile e
  conducono a qualsiasi distanza. Torri dell'acqua, pompe e dissalatori
  annaffiano entro il loro raggio (40, 54, 50); i tubi alimentati restano a 7
  tile, non a catena.
- `starterTowns`: «Station square» riceve una centrale a carbone (descrizione
  aggiornata).
- Verifica: città di partenza dopo 120 giorni — Hamlet pop 2.772 (da 0),
  Crossroads 2.772, Town grid 12.096, Station square 7.812 (da 0), corrente e
  acqua al 100%.
- Test: «elettricità: la centrale alimenta entro il suo raggio (zona a 50 sì,
  a 98 no)», «elettricità: catena fra edifici entro 5 tile (zona a 5 dalla
  stazione sì, a 7 no)», «elettricità: la linea elettrica porta corrente a
  distanza e irradia 5 tile», «acqua: la torre annaffia entro il suo raggio
  (40 tile) e i tubi entro 7 tile (non a catena)»; scheda `utilities.md`
  aggiornata.

### 2. Edifici abbandonati: il crollo non li ricostruisce — ✅ Fatto

- `simulate`: il crollo per abbandono toglie l'edificio dalla mappa senza
  metterlo in coda di ricostruzione (la coda resta per incendi e disastri).
- Verifica: power plant senza acqua, 600 giorni — un solo crollo, nessuna
  ricostruzione (prima: 4 crolli e 4 ricostruzioni).
- Test: «abbandono: l'edificio storico si riprende se torna servito e crolla
  dopo 90 giorni senza rinascere»; scheda `ui.md` aggiornata.

### 3. Centro del lotto per il bonus del valore — ✅ Fatto

- `simulate`: il bonus centro usa il centro vero del lotto
  (`MAP_H / 2`, `MAP_W / 2`) invece di 128,128.
- Scheda `planning.md`: «centro del lotto» nella riga del valore del terreno.

### 4. Interfaccia: fondo non più sovrapposto — ✅ Fatto

- Il **footer** è in flusso (ultimo figlio della colonna flessibile, non più
  assoluto): va a capo con `flex-wrap`, niente altezza fissa né scorrimento
  orizzontale; gruppi `shrink-0` e testo `whitespace-nowrap`; il gruppo del
  nome non si schiaccia più (nome troncato a 10rem).
- La **mappa** (canvas, palette, pannello dati, minimappa, ticker, aiuti e
  finestre) sta in un'area che finisce sopra il footer; minimappa e etichetta
  «Simulation Paused» (ora pillola a `bottom-[5.25rem]`) sono dentro l'area.
- **Pannello «City data»**: `max-h-[calc(100%-12rem)] overflow-y-auto` (non
  finisce più dietro minimappa e footer).
- **Riquadro dello strumento**: `right-[9.5rem]` (a sinistra della minimappa).
- **Ticker**: `left-2 right-[23.75rem]` (centrato nello spazio libero a
  sinistra del pannello).
- Verifica dal vivo (1280×800): footer 1280×109 con contenuto 1280 (nessuno
  scorrimento), area mappa 1280×691, minimappa [1136,519,140,116], pannello
  [904,8,288,499], riquadro strumento [888,576,240,59]; nessuna
  sovrapposizione tra gli elementi fissi.
- Scheda `ui.md`: regola di impaginazione aggiunta.

## Verifiche

`npx tsc --noEmit`, `npx eslint src tests`, `./tests/run.sh` (456 test motore),
`scenecheck.js` (172 verifiche), `run_app` e e2e live.
