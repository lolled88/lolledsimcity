# Ambiente: inquinamento, rifiuti, discarica e riciclaggio

## R — Riferimento
Environmental Dept pp. 102-105; Utilities Dept pp. 114-120; Pollution
pp. 214-235; Ordinances pp. 359-362; Clean industry pp. 432-441.

## Regole del manuale (riscritte con parole nostre)
- **Aria**: fabbriche, centrali, traffico e rifiuti sporcano; alberi, parchi,
  regolamenti e industria pulita puliscono; l'inquinamento regionale entra dai
  vicini.
- **Rifiuti**: si accumulano con abitanti e posti di lavoro, si smaltiscono in
  **discarica** (lenta, tanta terra), **inceneritore** (produce energia, fuma)
  e **centro di riciclaggio** (recupera parte dei rifiuti); la discarica piena
  abbassa l'approvazione e il valore del terreno; l'ordinanza di raccolta
  differenziata (knob 18) aumenta lo smaltimento.
- **Acqua** (WP-04): scarichi industriali e impianti sporcano l'acqua e riducono
  l'efficienza delle pompe; trattamento acque (1935) e dissalazione (1960)
  migliorano.
- **Accordi**: si possono vendere o comprare rifiuti con i vicini.

## Numeri nostri (`BALANCE.rules.garbage`, `BALANCE.thresholds`)
| Voce | Valore |
| --- | --- |
| Rifiuti in ingresso | `abitanti × 0,016 + posti C × 0,008 + posti I × 0,018 + contratti × 4` |
| Rifiuti smaltiti | `(discariche × 16 + inceneritori × 30 + riciclaggi × 14) × (0,55 + knob Rifiuti/100 × 0,9)` |
| Compravendita vicini | vendita 10 di smaltimento e +85 §/giorno; acquisto +12 di smaltimento e −95 §/giorno |
| Accumulo | `(entrata − uscita) / 60` al giorno, tra 0 e 100 |
| Penalità rifiuti | oltre 50: `(rifiuti − 50) / 50 × 0,18` (su approvazione, land value e aura) |
| Avviso rifiuti | dialogo `garbage` oltre 70 |
| Inquinamento aria | `(fabbriche + industrie × 0,01) / 50 + vicini × 0,12 + traffico × 0,15`; industrie `(1 + livello) × (1 − knob 24 × 0,4)`; centrali `(1 − knob 22 × 0,3)` |
| Industria pulita `clean` | base 0,25 + eolico 0,08 + solare 0,12 + fusione 0,12 + reattore 0,2 + riciclaggio 0,07 + inceneritore 0,03 − inquinamento 0,65 + regolamenti + istruzione |
| Discarica come edificio | taglia 2, costo 1.500 §, manutenzione 80, inquinamento 0,9 (WP-05: zona discarica con capacità) |
| Inceneritore | taglia 3, costo 9.000 §, manutenzione 190, energia +320, inquinamento 0,35, anno 1920 |
| Riciclaggio | taglia 2, costo 2.500 §, manutenzione 95, energia −8, acqua −6, posti 40, anno 1970 |

## Casi limite
- Nessuna discarica/inceneritore/riciclaggio: i rifiuti salgono fino a 100 e
  l'approvazione cala; il dialogo `garbage` chiede di costruire un impianto.
- Rifiuti a 0 o 100: sempre limitati tra 0 e 100.
- Contratto di acquisto rifiuti: aumenta lo smaltimento (+12) e il costo (−40 §/giorno).
- Ordinanza Rifiuti a 100: smaltimento ×1,45; a 0: ×0,55.
- Disastri spenti: l'incendio di un inceneritore non si innesca da solo.
- Trattamento acque, dissalazione, discarica a zona: WP-04/WP-05.

## Test
`tests/engine.test.ts`: «trucchi: greencity pulisce i rifiuti e alza i
regolamenti verdi», «industria pulita: una turbina eolica alza la quota pulita»,
«accordi: vendere l'eccedenza di energia aumenta il ricavo», «strutture: la
manutenzione del parco entra nelle spese», «bilancio: il catalogo legge costi,
uscite, raggi, capacità e anni da BALANCE», «bilancio: le centrali hanno anno di
invenzione, vita e produzione coerenti», «round-trip del salvataggio» (lo stato
dei rifiuti resta). In WP-04 si aggiungono i test di discarica a zona,
inceneritore in fiamme, trattamento acque, dissalazione e accordi rifiuti.
