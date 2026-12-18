# Piano di verifica del gameplay — Metropoli 3000

Richiesta: verificare il gameplay punto per punto e correggere gli errori.
La verifica segue le schede di specifica (`docs/spec/*.md`, una per area) e i
numeri di `src/game/balance.ts`: per ogni area si confrontano le regole della
scheda con quello che fa il motore. Ogni punto del piano si chiude con test,
commit e deploy. Il piano è completato: punti 1–5 fatti.

## Metodo

- Sonde in Node sul motore compilato (`./tests/run.sh` compila in `/tmp/sc3js`):
  scenari brevi con i numeri delle schede (costi, raggi, formule di tasse,
  rifiuti, inquinamento, criminalità, capacità, prestiti, accordi).
- Fuzz: 3 seed × 400 giorni di operazioni casuali (zone, strade, reti, alberi,
  acque, ruspa, de-zone, edifici, zone speciali) con invarianti controllate
  dopo ogni `apply` e `simulate`:
  - `zoneTiles` senza duplicati e uguale all'insieme dei tile di zona veri;
  - `specialTiles` uguale all'insieme dei tile 60..62;
  - nessun edificio registrato su un tile vuoto e nessun codice edificio senza
    edificio;
  - statistiche (approvazione, criminalità, inquinamento, valore, aura, clean,
    istruzione, traffico, copertura energia e acqua, rifiuti, HEA) sempre tra
    0 e 100 e popolazione e fondi finiti;
  - costi, de-zone, reti, binario metro, zone speciali e invenzioni coerenti
    con le schede.
- Confronto numerico: popolazione e posti attesi dalle capacità delle zone,
  tasse, capacità energia e acqua, inquinamento dell'aria, criminalità,
  ricalcolati con le formule della scheda e confrontati con `stats`.

## Esito della verifica per area

| Area (scheda) | Esito | Note |
| --- | --- | --- |
| Opzioni città (`city-options.md`) | ok | difficoltà, anno, invenzioni, trucchi, look coerenti |
| Terreno (`terrain.md`) | ok | alza/abbassa/livella, alberi giganti, acque, editor pre-partita |
| Finanze (`finance.md`) | ok | tasse, uscite, prestiti, ordinanze, accordi e termini come da scheda |
| Trasporti (`transport.md`) | ok | costi, ponti, gallerie, metro, bus, on-ramp, usura, scioperi |
| Pianificazione (`planning.md`) | **2 errori corretti + 1 scheda corretta** | punti 1, 2 e 4 fatti |
| Ambiente (`environment.md`) | ok | rifiuti, discarica, riciclaggio, inquinamento acqua |
| Pubblica sicurezza (`safety.md`) | ok | distretti, carceri, incendi, disastri, soccorsi, crop duster |
| Vicini (`neighbors.md`) | ok | collegamenti, termini, firma e disdetta con penale |
| Salute e istruzione (`hea.md`) | ok | vita media, EQ per età, forza lavoro, attrattiva, aura, approvazione |
| Utilities (`utilities.md`) | ok | catena a 5 tile, linee, tubi a 7 tile, sorgenti, sovraccarico |
| Interfaccia (`ui.md`) | **1 errore corretto** | punto 3 fatto |
| Architetto (`architect.md`) | ok | edifici personalizzati, sostituzione, Peek-a-boo |
| Scenari (`scenario-script.md`) | ok | script a comandi, libreria, runtime |
| Exchange (`exchange.md`) | ok | validazione, ricerca, import |

Il fuzz ha trovato il primo errore (lo stesso che le sonde hanno isolato): dopo
la sostituzione di una zona a densità media o alta, `zoneTiles` restava
sporco; sistemato il punto 1, il fuzz di 3 seed × 400 giorni non segnala più
problemi.

## Punti del piano (in ordine)

### 1. Zone a densità media e alta: rimozione da `zoneTiles` — ✅ Fatto

- **Errore**: `dropZone` (`src/game/city.ts`) controllava `c < 1 || c > 3`,
  ma i codici delle zone sono `1..3` per la densità bassa e `40..45` per media
  e alta (`ZONE_CODES`). Una strada, un edificio, una zona speciale o una
  de-zone che prende il posto di una zona a densità media o alta non la toglie
  dall'elenco `zoneTiles` e non azzera i suoi livelli: la simulazione continua
  a contare quel tile (la popolazione e i posti cadono nel ramo industriale:
  posti di lavoro fantasma), la crescita spreca tentativi, `stats.buildings` è
  gonfiato e il salvataggio conserva l'elenco sporco.
- **Correzione**: `dropZone` usa `isZoneCode(c)` (toglie dall'elenco e azzera
  `levA..levC` per tutti i codici di zona, compresi 40..45).
- **Test**: nuovo caso nel motore «zone di densità media e alta: strada e
  de-zone le tolgono da zoneTiles e azzerano i livelli» (zone C densa, R media
  e I densa: la strada e la de-zone tolgono le prime due dall'elenco, i loro
  livelli tornano 0, la terza resta; `simulate` non lascia posti fantasma).

### 2. Settore industriale: livello 3 (impianto) — ✅ Fatto

- **Errore**: `promote` limitava il contatore industriale a
  `INDUSTRIAL_LEVELS - 1` (2): le zone industriali non arrivavano mai al
  livello 3, quindi capacità 210 (scheda: «I fino a 3») e sprite dell'impianto
  (livello 3) non si vedevano mai; la crescita si fermava alle fabbriche.
- **Correzione**: `Math.min(INDUSTRIAL_LEVELS, ...)` nel ramo `code === 3`.
  Con la guardia di crescita attuale: industria a densità bassa e media fino
  al livello 2 (fabbriche, 85 posti), alta fino al livello 3 (impianto, 210
  posti).
- **Test**: caso motore «settore industriale: la densità alta arriva al
  livello 3 (impianto, capacità 210)» (zona industriale densa con parchi
  attorno: dopo 240 giorni le zone sono al livello 3, valore del quartiere
  almeno 50).
- **Verifica**: sonda delle densità dopo la correzione: R/C 2 (bassa), 3
  (media), 4 (alta); I 2 (bassa e media), 3 (alta), 24 tile × 210 = 5.040
  posti.

### 3. Minimappa: zone a densità media e alta — ✅ Fatto

- **Errore**: la minimappa (`src/components/CityGame.tsx`) colorava come zona
  solo `c >= 1 && c <= 3`; i codici 40..45 cadevano nel ramo `c >= 7` ed erano
  disegnati come edifici grigi.
- **Correzione**: la logica dei colori è ora in `src/game/minimap.ts`
  (`MINIMAP_COLORS`, `minimapTerrainColor`, `minimapOverlayColor`), funzioni
  pure che il componente usa: strade con il loro colore, `isZoneCode` per
  tutte le zone (1..3 e 40..45) con il colore di R/C/I, edifici grigi, niente
  per i tile vuoti; terreno come prima (acqua, roccia, sabbia, bosco, prato).
- **Test**: due casi motore nuovi «minimappa: zone di ogni densità con il
  loro colore (bassa, media e alta)» e «minimappa: colori del terreno (acqua,
  roccia, sabbia, bosco, prato)»; scheda `ui.md` aggiornata.

### 4. Scheda `planning.md`: livelli massimi per densità — ✅ Fatto

- **Errore di scheda**: la scheda diceva «R e C fino a 4 (densità alta fino a
  5)» e «il livello può arrivare a 5 (R/C) solo con densità 2», ma la guardia
  di crescita (`levelOf >= cap - 1`) e i pittori degli sprite danno i massimi
  veri: R/C 2 (bassa, villette), 3 (media, palazzi), 4 (alta, torri); I 2
  (bassa e media, fabbriche), 3 (alta, impianto).
- **Correzione**: la guardia di crescita è ora una funzione pura in
  `src/game/city.ts`, `zoneLevelCap(zona, densità)` (R/C 2, 3, 4; I 2, 2, 3),
  usata da `simulate`; la scheda `planning.md` aggiornata (frase sulle
  densità, riga «Livelli massimi», caso limite e elenco dei test).
- **Test**: caso motore nuovo «zone: livello massimo per densità (R/C 2, 3, 4;
  I 2, 2, 3)» con le capacità ai livelli massimi; il caso «densità: … (parco)»
  ora controlla anche che nessuna zona superi `zoneLevelCap` (alta e bassa).

### 5. Pulizia: riga duplicata in `simulate` — ✅ Fatto

- `s.crime = Math.round(crime * 100)` era ripetuto due volte di fila in
  `simulate`: tolta la copia.

## Verifiche

A ogni punto: `npx tsc --noEmit`, `npx eslint src tests`, `./tests/run.sh`,
`scenecheck.js` (se tocca il rendering), `run_app` e e2e live. Riferimenti:
punto 1 con 451 test motore; punto 2 con 452 test motore; punto 3 con 454
test motore; punto 4 con 455 test motore; 172 verifiche `scenecheck.js`; e2e
live 12/12.
