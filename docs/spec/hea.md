# Salute, istruzione, aspettativa di vita, aura e approvazione

## R — Riferimento
HEA Dept pp. 111-113; Health p. 334; Education pp. 343-354; Recreation
pp. 355-358; Aura pp. 249-262; Meet/Advisors pp. 59-62.

## Regole del manuale (riscritte con parole nostre)
- **Salute**: ospedali con raggio di copertura; l'aspettativa di vita sale con
  la salute e l'istruzione degli adulti (59–90 anni).
- **Istruzione**: scuole per i più giovani, college e università per gli adulti e
  per i grattacieli residenziali, biblioteche e musei per l'educazione degli
  adulti e degli anziani; senza biblioteche/musei l'istruzione degli adulti si
  spegne (× 0,7; anziani × 0,8).
- **Aura del quartiere**: attrattiva di parchi, piazze, cultura, servizi e
  monumenti; cala con inquinamento, rifiuti e criminalità; entra in valore del
  terreno e approvazione.
- **Approvazione**: salute, istruzione, criminalità, tasse, traffico, valore del
  terreno, inquinamento, cultura, rifiuti, aura e industria pulita; i regali dei
  cittadini e le elezioni la muovono.
- **EQ per età**: `eqYoung`, `eqAdult` ed `eqOld` (0..100) da scuole, college,
  università, biblioteche, musei, parchi e parco giochi; **forza lavoro**
  qualificata e **attrattiva** della città (`desirability`) da valore del
  terreno, aura, inquinamento, criminalità, istruzione, rifiuti e servizi.
- **Budget dei dipartimenti**: la manutenzione di sanità (knob 6), istruzione
  (knob 7: scuole, college, università, biblioteche, musei) e parchi e cultura
  (knob 8) moltiplica anche la loro copertura con `k = 0,4 + knob/100 × 1,2`
  (0,4 al 0%, 1,0 al 50%, 1,6 al 100%, copertura limitata a 1): al 50% i
  numeri non cambiano. L'ordinanza 21 (**University Budget**) alza la
  copertura dell'università: `coverageOf('university')` = `min(1, … × (1 +
  0,50 × knob 21 / 100))` (metà delle zone coperte: educazione 40 → 44 → 48,
  EQ adulti 21 → 25 → 28); Welfare & Pensions (knob 9) paga il 2% delle tasse
  e il 2% della popolazione (vedi `finance.md`).
- **Regali dei Sims**: con l'aura del quartiere almeno 60 e senza altri
  dialoghi aperti, ogni 600 giorni i cittadini offrono un regalo (dialogo
  `gift_cash`, 10.000 §).

## Numeri nostri (`BALANCE.services`, `BALANCE.thresholds.coverage/aura/...`)
| Voce | Valore |
| --- | --- |
| Hospital | taglia 3, costo 3.500 §, manutenzione 160, energia −45, acqua −35, raggio 46, capacità 900 |
| School | taglia 2, costo 1.800 §, manutenzione 90, energia −20, acqua −15, raggio 38, capacità 700 |
| University | taglia 4, costo 12.000 §, manutenzione 300, energia −70, acqua −50, raggio 64, capacità 2.000 |
| Library / Museum | biblioteca 2.400 § / 85, raggio 38, posti 30; museo 0 § / 160, raggio 48, posti 90 (anno 0: regalo) |
| Theater / Stadium | teatro 5.200 § / 130, raggio 44, posti 60; stadio 16.000 § / 320, raggio 80, posti 250, inquinamento 0,1 |
| Plaza / Park | piazza 700 § / 16, raggio 22; parco 400 § / 12, raggio 18 |
| Jail | taglia 2, costo 4.000 §, manutenzione 110, energia −20, acqua −15, raggio 44, capacità 500, posti 40 |
| College | taglia 3, costo 6.000 §, manutenzione 140, energia −25, acqua −18, raggio 44, capacità 900, posti 80 |
| Small Park / Large Park | 150 § / 6, raggio 12; 800 § / 22, acqua −6, raggio 26 |
| Fountain / Park Pond | 500 § / 10, energia −4, acqua −8, raggio 16; 300 § / 6, raggio 14 |
| Playground / Zoo / Sports Park | 400 § / 8, raggio 16; 9.000 § / 240, raggio 56, posti 160, capacità 1.200; 3.500 § / 90, raggio 40, posti 50, capacità 600 |
| Marina | taglia 2, 5.000 § / 120, energia −10, acqua −8, raggio 36, posti 60, capacità 200 (vuole acqua accanto) |
| Cultura | stadio 0,5 + museo 0,4 + teatro 0,35 + biblioteca 0,3 + cattedrale 0,3 + piazza 0,25 + torre TV 0,2 + zoo 0,3 + parco sportivo 0,22 + parco giochi 0,08 (per copertura) |
| Salute | `0,35 + copertura ospedale × 0,6` (copertura × k(6), knob 6) |
| Istruzione | `0,25 + scuola × 0,45 + college × 0,3 + università × 0,3 + biblioteca × 0,22 + museo × 0,22` (coperture × k(7), knob 7) |
| Criminalità | `0,6 − polizia × 0,5 − knob Polizia × 0,08 − carcere × 0,3 + business × 0,08` |
| Vita media | `59 + (salute + copertura ospedale × 0,05 + eqAdult × 0,04) × 31` (tra 59 e 90 anni) |
| EQ giovani | `scuola × 0,55 + biblioteca × 0,2 + parco giochi × 0,12 + (parco piccolo + grande) × 0,1 + istruzione × 0,25` |
| EQ adulti | `(istruzione × 0,45 + college × 0,35 + università × 0,25 + biblioteca × 0,2 + museo × 0,2) × (biblioteca + museo > 0,05 ? 1 : 0,7)` |
| EQ anziani | `(biblioteca × 0,35 + museo × 0,25 + parchi × 0,15 + istruzione × 0,2) × (biblioteca + museo > 0,05 ? 1 : 0,8)` |
| Forza lavoro | `0,35 + eqAdult × 0,5 + istruzione × 0,15` (max 1) |
| Attrattiva | `valore × 0,35 + aura × 0,25 + (1 − inquinamento) × 0,12 + (1 − criminalità) × 0,1 + istruzione × 0,08 + (1 − penalità rifiuti) × 0,06 + servizi × 0,04` (servizi = media copertura polizia, vigili, ospedale, scuola e college) |
| Regalo dei cittadini | aura ≥ 60, nessun dialogo aperto, `generated % 600 === 300`: dialogo `gift_cash` (10.000 §) |
| Aura | `auraPre + parco 0,18 + piazza 0,12 + biblioteca 0,10 + museo 0,10 + teatro 0,08 + cattedrale 0,12 + stadio 0,08 + parco piccolo 0,08 + parco grande 0,18 + parco giochi 0,10 + zoo 0,18 + parco sportivo 0,12 + marina 0,08 − criminalità 0,2 + (istruzione − 0,4) × 0,1 + clean × 0,06` |
| `auraPre` | `0,35 + parchi ponderati 0,022 + piazza 0,03 + cattedrale 0,04 + museo 0,025 + biblioteca 0,02 + teatro 0,02 + torre TV 0,03 + ruota 0,02 + piramide 0,03 + monumenti × 0,03 + parco piccolo 0,01 + parco grande 0,028 + parco giochi 0,014 + zoo 0,03 + parco sportivo 0,02 + marina 0,014 + fontana 0,01 + stagno 0,01 − inquinamento 0,4 − rifiuti × 0,6 + knob Ambiente/100 × 0,08 + knob Iniziative verdi/100 × 0,06 − business 0,02` |
| Approvazione | `0,52 + (salute − 0,5) × 0,25 + (istruzione − 0,4) × 0,2 − criminalità × 0,3 − tasseR × 0,15 − traffico × 0,1 + valore × 0,12 − inquinamento × 0,1 + cultura × 0,09 − rifiuti × 0,18 + 0,05 + aura × 0,08 + clean × 0,03 + diff.approvalBias/100 − (1 − fornitura) × 0,12` |
| Aura, clean, approvazione | sempre tra 0 e 1, poi ×100 |

## Casi limite
- Nessun servizio: salute 0,35, istruzione 0,25, criminalità 0,6.
- Budget al 0%: sanità, istruzione e parchi coprono il 40% (istruzione 0,25
  in una città con una scuola che copre metà delle zone: 33 invece di 46);
  al 100% coprono fino a 1,6 volte, con il tetto di 1 (58 nella stessa
  città); al 50% restano i valori di sempre.
- Test motore: «budget: sanità, istruzione e parchi al 100% danno più
  copertura, allo 0% meno» e «budget: al 50% la copertura resta quella di
  prima».
- Ordinanza 21 (University Budget): con metà delle zone coperte
  dall'università l'educazione è 40 con l'ordinanza a 0%, 44 al 50% e 48 al
  100%, e l'EQ adulti sale da 21 a 28; le altre ordinanze non toccano HEA.
- Ospedale/scuola su tile occupati o su acqua: rifiutati dal catalogo.
- Aura e clean: `clamp` tra 0 e 1 prima del ×100.
- `approvalBias` della difficoltà: +6 (Easy), 0 (Normal), −6 (Hard).
- Rifiuti oltre 50: penalità su approvazione, valore e aura.
- Aspettativa di vita: senza ospedali 70 anni (salute 0,35), con copertura piena
  fino a 90; sempre tra 59 e 90.
- EQ senza scuole: solo istruzione di base (6%); con biblioteche/musei assenti
  l'EQ adulti si spegne del 30% e quello degli anziani del 20%.
- Carcere: abbassa la criminalità (copertura × 0,3) ma è NIMBY: −0,02 al valore
  del terreno e −0,42 al valore del quartiere intorno.
- Marina: si costruisce solo vicino all'acqua (`A marina must be near water`).
- Blackout: l'approvazione perde `(1 − fornitura) × 0,12`
  (`thresholds.approval.blackout`): 34 → 29 con fornitura 71/149 su una
  città di 4 isolati (popolazione 726 → 328, crescita +7 → +3), mentre con
  capacità sufficiente resta 34 (`utilities.md`).

## Test
`tests/engine.test.ts`: «aura: un parco alza l'aura del quartiere», «aura:
griglia dati con valori di aura», «valore quartiere: un parco alza il valore
vicino ma non lontano», «industria pulita: una turbina eolica alza la quota
pulita», «strutture: costi e benefici delle centrali sono coerenti», «bilancio:
servizi, acqua e trasporti hanno raggio, capacità, costo e manutenzione»,
«città: la difficoltà decide fondi, domanda e approvazione», «calendario: il
festival di inizio anno porta cassa e approvazione», «trucchi: greencity
pulisce i rifiuti e alza i regolamenti verdi», «opzioni: le tre difficoltà
hanno fondi, domanda, approvazione ed eventi diversi».
In WP-05 si aggiungono: «servizi civici: dieci nuovi edifici», «servizi civici:
gli edifici nuovi si piazzano con la loro impronta», «marina: vuole l'acqua
accanto», «HEA: ospedale, scuole, college, biblioteche e musei alzano vita
media, EQ per età, forza lavoro e attrattiva», «NIMBY e regali: il carcere
abbassa il valore del terreno, l'aura alta porta il regalo dei cittadini»,
«scenari: obiettivi education, health e aura» e «ordinanza 21: il budget
dell'università alza la copertura dell'università» (educazione 40 → 48, EQ
adulti 21 → 28), e «blackout: l'approvazione perde punti con la fornitura
ridotta» (34 → 29; con capacità sufficiente resta 34); in `scenecheck.js`: i
4 controlli sugli sprite nuovi (carcere, college, parchi e verde,
marina/zoo/parco sportivo).
