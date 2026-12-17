# Pubblica sicurezza: polizia, vigili del fuoco, carceri, soccorsi e disastri

## R — Riferimento
Emergency pp. 56-58; Public Safety Dept pp. 106-110; Police/Jail/Fire p. 54;
Crime pp. 236-248; Disasters pp. 386-407.

## Regole del manuale (riscritte con parole nostre)
- **Polizia**: distretto con raggio ed efficacia legati al budget (knob 4),
  effetto additivo tra stazioni; abbassa la criminalità; il budget basso porta
  a scioperi (WP-07).
- **Carceri**: il **Jail** (WP-05: 2×2, 4.000 §, raggio 44, capacità 500) abbassa
  la criminalità con la sua copertura (× 0,3) ma è NIMBY; WP-07 aggiunge
  distretti, capacità e rilascio dei criminali.
- **Vigili del fuoco**: copertura entro il raggio, estinguono prima gli
  incendi; budget e scioperi come la polizia.
- **Incendi** (WP-07): si propagano per flammabilità (industrie, rifiuti,
  densità), si fermano con la ruspa (firebreak), si spengono da soli se coperti.
- **Soccorsi**: una squadra in più delle stazioni (`unità = stazioni + 1`);
  costo e giorni di intervento; pylon blu in mappa.
- **Disastri**: incendio, tornado, terremoto, rivolta, UFO, nube tossica,
  vortice, locuste, detriti spaziali; con l'opzione della città spenta i
  disastri casuali non partono, quelli di scenario sì.

## Numeri nostri (`BALANCE.services`, `BALANCE.rules.dispatch`, `...disaster`)
| Voce | Valore |
| --- | --- |
| Police Station | taglia 2, costo 800 §, manutenzione 55, energia −12, acqua −10, raggio 34 tile, capacità 400 |
| Fire Station | taglia 2, costo 800 §, manutenzione 55, energia −12, acqua −10, raggio 34 tile, capacità 400 |
| Criminalità | `0,6 − copertura polizia × 0,5 − knob Polizia/100 × 0,08 − copertura carcere × 0,3 + business × 0,08` |
| Jail | taglia 2, costo 4.000 §, manutenzione 110, energia −20, acqua −15, raggio 44, capacità 500, posti 40, NIMBY 0,02 |
| Copertura | quota delle zone entro il raggio (distanza euclidea dal centro dell'edificio) |
| Soccorsi | pompieri 800 § / 4 giorni, polizia 600 § / 3 giorni, riparazioni 900 § / 2 giorni (e −3 giorni alla coda di ricostruzione) |
| Disastri casuali | primo controllo al giorno 120, poi ogni 600 giorni (`generated % 600 === 120`), probabilità moltiplicata per `eventRate` della difficoltà, scudo `disasterShield` |
| Danno | meltdown 16, terremoto 12, tornado 10, incendio 8, rivolta 6, altri 4 edifici/zone; approvazione −6; meltdown/UFO/tornado −1.500 § |
| Durata | incendio 12, tornado 10, rivolta 8, meltdown 6 giorni; raggio 6/8/12 tile |
| Incendio in corso | i vigili con copertura > 0,5 accorciano di 2 giorni |

## Casi limite
- Stazione con terreno/acqua insufficienti: rifiutata dal catalogo («Needs empty
  tiles», «Insufficient funds»).
- `disaster()` a mano (scenario, dialogo o comando) funziona sempre, anche con
  `disasters: false`.
- Scudo attivo (`calmharbor`, 480 giorni): nessun disastro casuale.
- Disastro già in corso: il dialogo `disaster_*` non viene ripetuto finché non
  si chiude (`dialogs.length === 0`).
- Soccorsi senza disastro: `dispatch('fire')` e `dispatch('police')` rifiutati;
  `dispatch('repair')` solo con coda di ricostruzione.
- Carceri e scioperi: WP-07.

## Test
`tests/engine.test.ts`: «trucchi: calmharbor ferma il disastro e protegge per
480 giorni», «trucchi: lo scudo dei disastri cala di un giorno al giorno»,
«disastri: con l'opzione attiva arriva un disastro casuale», «disastri: con
l'opzione spenta nessun disastro casuale», «disastri: quelli avviati a mano
restano attivi anche con l'opzione spenta», «strutture: costi e benefici delle
centrali sono coerenti», «strutture: acqua, servizi e trasporti hanno costi e
benefici coerenti», «bilancio: servizi, acqua e trasporti hanno raggio,
capacità, costo e manutenzione», «aura: griglia dati con valori di aura».
In WP-07 si aggiungono i test di distretti con raggio da budget, efficacia
additiva, carceri, incendio che si propaga, firebreak, scioperi e gli altri
disastri.
