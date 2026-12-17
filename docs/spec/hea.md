# Salute, istruzione, aspettativa di vita, aura e approvazione

## R — Riferimento
HEA Dept pp. 111-113; Health p. 334; Education pp. 343-354; Recreation
pp. 355-358; Aura pp. 249-262; Meet/Advisors pp. 59-62.

## Regole del manuale (riscritte con parole nostre)
- **Salute**: ospedali con raggio di copertura; l'aspettativa di vita sale con
  la salute (59–90 anni, WP-05).
- **Istruzione**: scuole per la forza lavoro qualificata, università per i
  grattacieli residenziali e gli uffici grandi, biblioteche e musei per
  l'educazione degli adulti; senza biblioteche/musei l'educazione cala (WP-05).
- **Aura del quartiere**: attrattiva di parchi, piazze, cultura, servizi e
  monumenti; cala con inquinamento, rifiuti e criminalità; entra in valore del
  terreno e approvazione.
- **Approvazione**: salute, istruzione, criminalità, tasse, traffico, valore del
  terreno, inquinamento, cultura, rifiuti, aura e industria pulita; i regali dei
  cittadini e le elezioni la muovono.
- **EQ per età** e decadimento adulti: WP-05.

## Numeri nostri (`BALANCE.services`, `BALANCE.thresholds.coverage/aura/...`)
| Voce | Valore |
| --- | --- |
| Hospital | taglia 3, costo 3.500 §, manutenzione 160, energia −45, acqua −35, raggio 46, capacità 900 |
| School | taglia 2, costo 1.800 §, manutenzione 90, energia −20, acqua −15, raggio 38, capacità 700 |
| University | taglia 4, costo 12.000 §, manutenzione 300, energia −70, acqua −50, raggio 64, capacità 2.000 |
| Library / Museum | biblioteca 2.400 § / 85, raggio 38, posti 30; museo 0 § / 160, raggio 48, posti 90 (anno 0: regalo) |
| Theater / Stadium | teatro 5.200 § / 130, raggio 44, posti 60; stadio 16.000 § / 320, raggio 80, posti 250, inquinamento 0,1 |
| Plaza / Park | piazza 700 § / 16, raggio 22; parco 400 § / 12, raggio 18 |
| Cultura | stadio 0,5 + museo 0,4 + teatro 0,35 + biblioteca 0,3 + cattedrale 0,3 + piazza 0,25 + torre TV 0,2 (per copertura) |
| Salute | `0,35 + copertura ospedale × 0,6` |
| Istruzione | `0,25 + scuola × 0,45 + università × 0,3 + biblioteca × 0,22 + museo × 0,22` |
| Criminalità | `0,6 − polizia × 0,5 − knob Polizia × 0,08 + business × 0,08` |
| Aura | `auraPre + parco 0,18 + piazza 0,12 + biblioteca 0,10 + museo 0,10 + teatro 0,08 + cattedrale 0,12 + stadio 0,08 − criminalità 0,2 + (istruzione − 0,4) × 0,1 + clean × 0,06` |
| `auraPre` | `0,35 + parchi 0,022 + piazza 0,03 + cattedrale 0,04 + museo 0,025 + biblioteca 0,02 + teatro 0,02 + torre TV 0,03 + ruota 0,02 + piramide 0,03 + monumenti × 0,03 − inquinamento 0,4 − rifiuti × 0,6 + knob Ambiente/100 × 0,08 + knob Iniziative verdi/100 × 0,06 − business 0,02` |
| Approvazione | `0,52 + (salute − 0,5) × 0,25 + (istruzione − 0,4) × 0,2 − criminalità × 0,3 − tasseR × 0,15 − traffico × 0,1 + valore × 0,12 − inquinamento × 0,1 + cultura × 0,09 − rifiuti × 0,18 + 0,05 + aura × 0,08 + clean × 0,03 + diff.approvalBias/100` |
| Aura, clean, approvazione | sempre tra 0 e 1, poi ×100 |

## Casi limite
- Nessun servizio: salute 0,35, istruzione 0,25, criminalità 0,6.
- Ospedale/scuola su tile occupati o su acqua: rifiutati dal catalogo.
- Aura e clean: `clamp` tra 0 e 1 prima del ×100.
- `approvalBias` della difficoltà: +6 (Easy), 0 (Normal), −6 (Hard).
- Rifiuti oltre 50: penalità su approvazione, valore e aura.
- Aspettativa di vita, EQ per età, decadimento adulti e regali: WP-05.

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
In WP-05 si aggiungono i test di aspettativa di vita, EQ per età, college,
biblioteche/musei e regali dei Sims.
