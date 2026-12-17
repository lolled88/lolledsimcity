# Pianificazione: zone, densità, valore del terreno e domanda

## R — Riferimento
Zone pp. 45-49; City Planning Dept pp. 97-101; Demand pp. 151-173;
Development pp. 174-195; Land Value pp. 197-213.

## Regole del manuale (riscritte con parole nostre)
- Zone **R/C/I** in tre densità (light/medium/dense): bassa si ferma alle
  villette (fino al livello 3), media ai palazzi, alta ai grattacieli; la
  crescita richiede **energia, acqua e strada di accesso entro 3 tile**.
- Una zona senza servizi si **declassa** periodicamente (un livello ogni tanto).
- **Densità massima legata al valore del terreno** (WP-05): nelle zone di
  pregio nascono lotti grandi e alti; ora la densità cresce fino al tetto
  della zona scelta.
- **Land value** sale con parchi, servizi, centro città, monumenti, aliquote
  basse e spazio pulito; scende con inquinamento, traffico, rifiuti, business
  (casinò, prigione) e lontananza dal centro.
- **Domanda RCI**: residenziale cresce con i posti di lavoro liberi, commerciale
  con la popolazione e il turismo (aeroporto), industriale con sussidi e merci
  (porto, commercio regionale); le tasse la abbassano.
- **Zone speciali** (WP-05): discarica, aeroporto e porto come zone con misura
  minima (≥ 3×5, ≥ 2×6) e requisiti; **NIMBY/HIMBY** e prerequisiti di
  sportello.

## Numeri nostri (`BALANCE.zones`, `BALANCE.thresholds.rci`, `...landValue`)
| Voce | Valore |
| --- | --- |
| Costo zona | 10 § per tile |
| Capacità R per livello | 0, 18, 42, 110, 240 |
| Capacità C per livello | 0, 12, 34, 95, 210 |
| Capacità I per livello | 0, 26, 85, 210 |
| Livelli | R e C fino a 4 (densità alta fino a 5), I fino a 3 |
| Domanda R | `(0,42 + postiLiberi / max(80, lavoro × 0,6)) × diff − tasseR × 0,6 + sussidioEdilizia × 0,25` |
| Domanda C | `(0,34 + lavoro / 6000 + turismo) × diff − tasseC × 0,5 + sussidioCommercio × 0,25` |
| Domanda I | `(0,34 + rciI vicini × 0,004 + merci) × diff − tasseI × 0,5 + sussidioIndustria × 0,35` |
| Limiti domanda | R/C da −0,4 a 1, I da −0,3 a 1; sotto 0,05 la zona non cresce |
| Crescita al giorno | da 1 a 28 tentativi = `round(domanda × 16)` |
| Declassamento | ogni 5 giorni, 25% di probabilità se manca energia o acqua |
| Turismo/merci | +0,05 per aeroporto (max 0,25), +0,06 per porto (max 0,25) |
| Valore del terreno | base 0,28 + parchi (max 0,22, 0,025 l'uno) + reti (0,16) − inquinamento 0,45 − traffico 0,12 + turismo 0,1 + (1 − tasse) 0,05 + centro (fino a 0,16 entro 160 tile) + cultura − rifiuti 0,4 − business 0,03 + aura 0,12 + clean 0,07 |

La domanda mostrata in barra (`City.rci[0]`) usa `max(60, lavoro × 0,8)` al
posto di `max(80, lavoro × 0,6)`.

## Casi limite
- Zona su acqua/roccia: rifiutata («You cannot build on water or rock»).
- Zona su strada/cavo/tubo/edificio: rifiutata; l'edificio sostituisce la zona
  e azzera i livelli.
- Zona senza energia **o** senza acqua: capacità ridotta (0,12 e 0,15) e
  declassamento.
- Domanda negativa: nessuna crescita, la domanda scende fino al minimo.
- Zona di densità alta: il livello può arrivare a 5 (R/C) solo con densità 2.
- Valore del terreno, aura, clean, approvazione: sempre tra 0 e 1, poi ×100.
- Lotti già disegnati dalla regione: la misura del lotto non si sceglie.

## Test
`tests/engine.test.ts`: «la città cresce (popolazione > 1500)», «RCI entro i
limiti», «zone: crescono anche le file dietro la strada (fino a 3 tile)»,
«valore quartiere: un parco alza il valore vicino ma non lontano», «RCI: la
griglia distingue residenziale, commerciale e industriale», «RCI: i valori delle
tre aree restano dentro il totale», «lotti: le case residenziali di livello 1
coprono al massimo 1×2 o 2×1», «regione: i lotti coprono tutto 64×64 senza
sovrapposizioni», «città: la difficoltà decide fondi, domanda e approvazione»,
«bilancio: le zone hanno costo e capacità per livello crescenti», «bilancio:
soglie di RCI, valore del terreno, aura e approvazione sono sensate».
In WP-05 si aggiungono i test per densità legata al valore del terreno, zone
speciale (discarica, aeroporto, porto) e NIMBY/HIMBY.
