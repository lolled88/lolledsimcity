# Piano: il primo edificio sui lotti piccoli quando c'è domanda — Metropoli 3000

Richiesta: un piano che copra di edifici i lotti più piccoli quando c'è
domanda. Nasce dalla verifica precedente: nella città dell'immagine alcune
zone R restano vuote pur avendo i lotti, la domanda R alta, corrente, acqua
e strada. La causa è la soglia del valore del quartiere per le densità media
e alta: si applica anche al primo livello, quindi un tile a livello 0 in un
blocco 8×8 senza parchi resta a 0 per sempre (valore 0,43–0,45 contro 0,50).

## Metodo

- Sonde in Node sul motore compilato (`./tests/run.sh` scrive in
  `/tmp/sc3js`): anello di strade 40..60 × 40..54 con una fascia di 60 zone
  R, centrale a carbone a 10 tile, torre dell'acqua, tubi sotto le strade,
  parchi facoltativi; 120 giorni con `simulate([], [])` + `settleDay()` +
  `resolveDialog`.
- Per ogni tile di zona: `layers.powered`, `layers.watered`, `hasRoadAccess`,
  `valueAt`, `levelOf`; per la città: popolazione, posti, `stats.landValue`.

## Prove raccolte (sonde, 120 giorni)

| Caso | `watered` | valore del blocco | cresciute | livello max | popolazione |
| --- | --- | --- | --- | --- | --- |
| R alta densità, tubi, niente parchi | 60/60 | 0,43–0,45 | **0/60** | 0 | 0 |
| R alta densità, tubi, un parco nel blocco | 60/60 | 0,99–1,00 | 60/60 | 4 | 12.008 |
| R alta densità, tubi, una stazione di polizia | 60/60 | 0,47–0,49 | 0/60 | 0 | 0 |
| R media densità, tubi | 60/60 | 0,43–0,45 (poi 0,70–0,94) | 60/60 | 3 | 6.600 |
| R media densità, senza tubi | 0/60 | — | 0/60 | 0 | 0 |
| R bassa densità, senza tubi | 60/60 | 0,65–0,80 | 60/60 | 2 | 2.520 |

- La corrente, l'acqua e la strada non bastano: `siteOk` è vero per tutti i
  casi con corrente/acqua (60/60), ma ad alta densità la soglia 0,50 ferma
  tutto; a densità media la centrale a carbone (‑0,12 locali) porta il
  blocco a 0,404 e le zone crescono (caso motore già verde), ma senza
  parchi il margine è sottilissimo.
- La densità media senza tubi non è annaffiata (regola WP-04) e resta a 0.
- Le zone a densità alta senza parchi restano a 0 anche con la domanda R
  alta: la barra R non c'entra (la domanda è 0,12–0,4, sopra `growAbove`
  0,05).

## Regola nuova

«Primo edificio libero»: il valore del quartiere decide se crescono i
livelli **oltre il primo**; il primo edificio (livello 0 → 1) cresce con la
domanda in ogni tile servito, di qualunque densità. Così i lotti più piccoli
(le case/negozi/laboratori di livello 1) si coprono quando c'è domanda, il
blocco prende valore con i propri livelli (+0,022 per tile, 0,0158 dopo la
miscela: 3 tile a livello 1 portano un blocco da 0,46 a 0,50) e poi palazzi
e torri ripartono come oggi.

- `simulate` (`src/game/city.ts`, righe 3476–3483): il controllo del valore
  vale solo se `lvl > 0`; da livello 0 si passa a 1 con gli stessi tentativi
  giornalieri `n` (domanda > 0,05 × `growthPerDay` 16, da 1 a 28, ×
  ordinanza 31, `supplyFactor`, `waterFactor`), `siteOk` invariato
  (corrente, acqua, strada entro 3 tile).
- `src/game/balance.ts` riga 429:
  `density: { medium: 0.4, high: 0.5, fromLevel: 1 }`; in `city.ts`
  `if (lvl >= rciT.density.fromLevel && dens === 1 && lvHere < rciT.density.medium) continue;`
  e lo stesso per `dens === 2` / `high`.
- Non cambia niente altro: `zoneLevelCap` (R/C 2/3/4, I 2/2/3),
  `capacityFor`, declassamento, `updateLocalValue` (+0,022 per livello),
  tubi obbligatori per media e alta, fasi di cantiere (`zoneStamps` →
  `drawConstruction`), `lots.ts` (a livello 1 `lotCandidates` dà già le forme
  più piccole: R 1×2 o 2×1; C/I fino a 2×2; il tile isolato resta lo sprite
  1×1) e `zoneLook`.
- Risultato atteso: blocco ad alta densità senza parchi → 60/60 a livello 1
  (max 1) invece di 0; con un parco → fino al livello 4 come oggi; densità
  media accanto alla centrale → livello 1, poi si ferma finché il valore non
  arriva a 0,40; senza corrente, acqua, tubi o domanda ≤ 0,05 resta vuoto.

## Modifiche, file per file

1. `src/game/balance.ts` riga 429: `density: { medium: 0.4, high: 0.5, fromLevel: 1 }`
   con il commento aggiornato (le soglie valgono da `fromLevel` in su: il
   primo edificio cresce con la domanda).
2. `src/game/city.ts`:
   - `simulate` righe ~3476–3483: `const lvl = this.levelOf(i);` una volta
     sola (serve anche per la guardia `zoneLevelCap`); controllo del valore
     solo con `lvl >= rciT.density.fromLevel`.
   - `queryDetails` (riga ~4419, blocco `zone` riga ~4436): aggiungere
     `value: this.valueAt(row, col)` e
     `need: dens === 1 ? rciT.density.medium : dens === 2 ? rciT.density.high : 0`
     al tipo `TileQuery.zone` (riga ~4535).
3. `src/components/CityGame.tsx` (`describeTile`, righe 340–350): per il tile
   di zona una riga `Growth: …`:
   - servizi mancanti → `Growth: no power` / `no water` / `no road` (già in
     `Use:`);
   - senza servizi o con `level >= cap` → `Growth: level cap` / `not served`;
   - altrimenti con `need > 0` e `value < need` → `Growth: level 1 only,
     land value 0.40 for level 2 (block 0.37)`;
   - altrimenti → `Growth: ok (block 0.62)`.
4. `src/components/toolInfo.ts` riga 81: «… first building grows with
   demand; apartments need land value 0.40, towers 0.50 and water pipes».
5. `tests/engine.test.ts` (vedi sotto).
6. Schede (vedi sotto).

## Test (`tests/engine.test.ts`)

- Nuovo «densità: il primo edificio cresce con la domanda anche senza
  valore (palazzi e torri no)»: anello di 60 zone R ad alta densità,
  carbone, torre, tubi, senza parco → dopo 120 giorni 60/60 a livello ≥ 1 e
  max 1, popolazione > 0; con un parco nel blocco → max 4 =
  `zoneLevelCap('r', 2)`; senza tubi o senza corrente → 0; con domanda
  ≤ 0,05 (tasse R al 100%) → 0.
- Nuovo «densità: la densità media parte sotto 0,40 (livello 1) e cresce
  oltre solo col valore»: zona media accanto alla centrale → livello 1, max
  1 con `valueAt` < 0,40; con parco → livello 3.
- Aggiornare «densità: le zone ad alta densità crescono solo dove il valore
  del quartiere è alto (parco)» (righe 3875–3915): `lvlBefore` non è più 0
  (le 12 zone sono a livello 1), `dzMax` dopo il parco = 4; titolo e testo
  aggiornati («il primo edificio cresce sempre, le torri solo col parco»).
- Ritarare i numeri che cambiano, misurandoli con le sonde:
  «densità: con la centrale a carbone le zone a densità media crescono»
  (`near`, `mLv`, righe 3935–3940), «gameplay: blackout, capacità
  dell'acqua e lotti senza terra» (`w1`/`w2` popolazione 5.373/6.720, righe
  4639–4647), «gameplay: densità media e alta…» (righe 4585–4605) se
  cambia, banco `p11_bench.js` (rifiuti 30%, entrate 1.681, tesoro
  155.121 §) e partita di 400 giorni `p11_bench2.js`.

## Schede

- `docs/spec/planning.md`: regola densità (righe 17–20), riga «Densità»
  della tabella (57), caso limite carbone (101–105) e elenco test
  (132–137).
- `docs/spec/ui.md`: finestra Query (righe 117–120), nuova riga Growth.
- `docs/spec/utilities.md` (test riga 153–154) e `docs/piano-gameplay-4.md`
  (numeri del banco) solo se cambiano.
- `docs/sc3000-analysis.md`: nuova revisione 82 (richiesta, regola, sonde,
  test, schede).

## Verifica

- `npx tsc --noEmit`, `npx eslint src tests`, `./tests/run.sh` (attesi
  ~559 test verdi).
- Sonde scratchpad: `zone_grow_probe.js`, `zone_grow_probe2.js`,
  `firstcity_probe.js`, `big_inc_probe.js`, `p11_bench.js`, `p11_bench2.js`.
- `run_app` (restart), poi commit, push, attesa ~95 s,
  `BASE_URL=https://lolledsimcity.vercel.app node --test tests/e2e.mjs`
  (12/12).

## Rischi e decisioni

- Il valore del blocco sale in fretta con i primi edifici: le soglie
  diventano di fatto un cancello solo per il primo edificio (proposta:
  `fromLevel: 1`, bonus per livello invariato). Alternativa più lenta, solo
  se richiesta: `fromLevel: 2` (primi due livelli liberi) oppure bonus per
  livello 0,022 → 0,012.
- I tubi restano obbligatori per media e alta; i blocchi già sviluppati
  restano come oggi; i numeri del banco vanno ritarati e documentati come
  nelle revisioni precedenti.
- La domanda resta la soglia di sempre (`growAbove` 0,05): con domanda
  forte i tentativi sono `round(domanda × 16)` al giorno e il blocco si
  riempie in pochi giorni; con domanda debole cresce piano.

## Ordine di lavoro

1. `balance.ts` + `simulate`: regola nuova, sonde per i numeri.
2. Test nuovi e aggiornati, `./tests/run.sh`.
3. `queryDetails` + `describeTile` + `toolInfo.ts` (motivo in gioco).
4. Schede (`planning.md`, `ui.md`, `sc3000-analysis.md`, banco).
5. `npx tsc --noEmit`, `npx eslint src tests`, `run_app`, commit, push,
   e2e live.

## Esito (revisione 82)

Fatto: `density.fromLevel` 1 in `balance.ts`, controllo del valore in
`simulate` solo da livello 1, `value`/`need` in `queryDetails`, riga
**Growth** in `describeTile`, testo delle zone in `toolInfo.ts`. Sonde:
anello di 60 zone R ad alta densità senza parco → 60/60 fino al livello 4
(popolazione 11.949, prima 0); fazzoletto di 6 zone alte accanto alla
centrale senza parco → livello 1, valore 0,492, popolazione 108; con il
parco → livello 4, popolazione 1.440; senza tubi, senza corrente o con le
tasse R al 100% → 0; banco e partita di 400 giorni invariati. 557 test
motore, `docs/spec/planning.md`, `docs/spec/ui.md`,
`docs/spec/utilities.md` e `docs/sc3000-analysis.md` (revisione 82)
aggiornati.
