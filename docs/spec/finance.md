# Finanze: tasse, bilancio, sussidi, prestiti e accordi

## R — Riferimento
Budget/Ordinances pp. 65-67; Financial Dept pp. 86-92; Business Deals p. 90;
Neighbors pp. 62, 65; Utilities Dept pp. 114-120 (accise e manutenzione).

## Regole del manuale (riscritte con parole nostre)
- Le entrate vengono dalle **tasse** (residenziali, commerciali, industriali:
  aliquote 0–100% in Budget → Taxes) e dagli **accordi** con i vicini.
- Le uscite vengono dai **servizi** (polizia, vigili del fuoco, sanità,
  istruzione, parchi, trasporti, nettezza) e dalla **manutenzione** di centrali,
  tubi e strade; il livello del budget (0–100%) moltiplica costo ed efficacia.
- **Sussidi** (edilizia, commercio, industria) e **regolamenti** (32 knob)
  spostano domanda, inquinamento, ricavi e spese.
- **Budget ottimale**: per ogni dipartimento esiste un livello consigliato (il
  marcatore azzurro nella finestra Budget).
- **Prestiti** (WP-04): si chiedono e si rimborsano dal Budget, con tasso annuo,
  durata in mesi e rata massima legata ai ricavi.
- **Accordi con i vicini** (cap. 25): vendita o acquisto di energia, acqua e
  rifiuti; durata 2 anni; si incassa l'eccedenza prodotta, si paga la capacità
  comprata; penale per disdetta.

## Numeri nostri (`BALANCE.finance`, `BALANCE.rules`)
| Voce | Valore |
| --- | --- |
| Tasse | `pop × 0,55 × aliquotaR × 2 + postiC × 0,9 × aliquotaC × 1,4 + postiI × 0,7 × aliquotaI × 1,2 + 60` |
| Spese di servizio | `costo × (0,4 + knob/100 × 1,2)` (polizia 55, vigili 55, ospedale 160, scuola 90, università 300, parco 12) |
| Manutenzione | centrali e rete elettrica `0,04 × capacità`, acqua `0,12 × capacità`, popolazione `0,02 × abitanti × knob Welfare`, università `0,02 × tasse × knob`, rifiuti/trasporti/porto/aeroporto dal catalogo |
| Sussidi | quota domanda: edilizia 0,25, commercio 0,25, industria 0,35 (knob 10–12) |
| Accordi con i vicini | vendita energia `min(300, eccedenza) × 0,12`; vendita acqua `eccedenza × 0,08`; rifiuti venduti 85; acquisto energia 160, acqua 70, rifiuti 95 |
| Contratti (2 anni) | vendita energia `min(240, eccedenza) × 0,10 × rate`; acqua `min(220, eccedenza) × 0,07 × rate`; rifiuti 45; acquisto 90 / 55 / 40 |
| Penale disdetta | 300 § (`cancelDealFee`) |
| Prestiti (WP-04) | tasso 6% annuo, 120 mesi, rata ≤ 25% dei ricavi, massimo 3 prestiti |
| Budget ottimale (marcatore) | 50% per ogni dipartimento (polizia, vigili, sanità, istruzione, parchi, trasporti, utility) |

## Casi limite
- Aliquote a 0%: restano le entrate della base (`+60`) e degli accordi.
- `funds < 0`: con Auto Budget il bilancio si apre a fine anno
  (`City.endYear()`), altrimenti no; i fondi non vengono mai bloccati sotto zero
  dalle spese (solo gli acquisti controllano `funds < costo`).
- Contratto in scadenza: `daysLeft` scende ogni giorno, a 0 il contratto esce,
  arriva il dialogo `deal_expired` se non ci sono altri dialoghi aperti.
- Rinegoziazione: proposta se ci sono accordi attivi, dopo 730 giorni
  dall'ultimo accordo e a `generated % 240 === 30`.
- Disdetta di un contratto inesistente: nessun addebito.
- Fondi negativi e prestiti: WP-04; per ora nessun prestito viene concesso.

## Test
`tests/engine.test.ts`: «accordi: firma di un contratto di vendita energia»,
«accordi: vendere l'eccedenza aumenta il ricavo», «accordi: firmare lo stesso
contratto lo rinnova», «accordi: comprare acqua aggiunge capacità e costa»,
«accordi: alla scadenza il contratto si chiude con avviso», «accordi: annullare
un contratto applica la penale», «accordi: massimo 6 contratti attivi», «accordi:
i contratti restano nel salvataggio», «auto budget: il bilancio si apre solo se i
fondi sono negativi», test su `ROAD_INFO`/`BALANCE` e sul catalogo.
