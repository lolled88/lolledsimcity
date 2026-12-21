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
- **Tesoro**: a ogni giorno simulato il tesoro riceve per intero le entrate
  del giorno e paga le uscite (`City.settleDay()`), entrambe §/giorno come le
  mostra il Budget; la proiezione di fine anno usa gli stessi numeri. Solo le
  uscite possono portare i fondi sotto zero.
- **Budget dei servizi**: `k(knob) = 0,4 + knob/100 × 1,2` (0,4 al 0%, 1,0
  al 50%, 1,6 al 100%) moltiplica costi **e copertura** di sanità (knob 6:
  ospedale), istruzione (knob 7: scuole, college, università, biblioteche,
  musei) e parchi e cultura (knob 8: parchi, piazze, teatri, stadi, zoo,
  marina, parchi sportivi, parco giochi, fontana, stagno, cattedrale, torre
  TV, ruota, piramide); la copertura resta limitata a 1 e al 50% i numeri
  sono quelli di sempre. Polizia (knob 4) e vigili (knob 5) usano la loro
  formula 0,5 + 0,5 × budget per raggio ed efficacia; sotto il 20% sciopero.
- **Acquisti**: ogni opera controlla i fondi prima di applicarsi (strade,
  zone, cavi, tubi, binario metro, paesaggio, zona speciale, de-zone, ruspa,
  edifici e progetti dell'architetto); il costo si scala subito dopo ogni
  opera riuscita, così un trascinamento o un elenco di opere non supera mai
  il tesoro. Se i fondi non bastano l'opera è rifiutata con «Insufficient
  funds (N)».
- **Sussidi** (edilizia, commercio, industria) e **regolamenti** (32 knob)
  spostano domanda, inquinamento, ricavi e spese.
- **Budget ottimale**: per ogni dipartimento esiste un livello consigliato (il
  marcatore azzurro nella finestra Budget).
- **Prestiti**: si chiedono e si rimborsano dal Budget, con tasso annuo,
  durata in mesi e rata massima legata ai ricavi (25% delle entrate
  giornaliere). La regola vale anche a città nuova, quando il reddito non è
  ancora stato calcolato (0 §/giorno): ogni prestito è rifiutato con «The city
  has no income yet…» e il messaggio dice il reddito giornaliero necessario
  (rata / 0,25).
- **Ordinanze** (knob 13..31): ogni regolamento ha un costo e un eventuale
  incasso giornaliero; la percentuale si regola da 0 a 100% e a fine anno il
  Budget mostra il costo e l'incasso annui sull'anno di gioco di 48 giorni
  (12 mesi × 4 giorni, `GAME_DAYS_PER_YEAR` in `balance.ts`), non su 365
  giorni: `ordinanceYearly(giornaliero, pct) = arrotonda(giornaliero × pct/100
  × 48)`. **A città nuova sono tutte spente** (`DEFAULT_KNOBS`: knob 13..31 a
  zero, tasse e budget dei servizi al 50%, welfare e sussidi a 0): il sindaco
  accende quelle che vuole dal Budget; i salvataggi esistenti tengono i loro
  knob.
- **Business deals** (casinò, prigione): ogni accordo attivo porta uno
  stipendio giornaliero.
- **Accordi con i vicini** (cap. 25): vendita o acquisto di energia, acqua e
  rifiuti; durata 2 anni; si incassa l'eccedenza prodotta, si paga la capacità
  comprata; penale per disdetta. Ogni risorsa vuole il suo **collegamento al
  confine** (WP-09): linea elettrica per l'energia, tubo per l'acqua, strada
  (anche superstrada, rotaia o porto) per i rifiuti; un porto o un aeroporto
  attivo rende la strada un collegamento globale. I termini si aggiornano ogni
  30 giorni e salgono se il vicino ha bisogno di ciò che vendi (o ha ciò che
  compri).

## Numeri nostri (`BALANCE.finance`, `BALANCE.rules`)
| Voce | Valore |
| --- | --- |
| Tasse | `(pop × 0,55 × aliquotaR × 2 + postiC × 0,9 × aliquotaC × 1,4 + postiI × 0,7 × aliquotaI × 1,2 + 60) × (0,8 + valore del terreno × 0,5)` |
| Tesoro giornaliero | `City.settleDay()`: `funds += income − expenses` a ogni giorno simulato (valori §/giorno); il ciclo di `CityGame` lo chiama dopo `simulate` |
| Acquisti | costo scalato a ogni opera riuscita in `City.apply`; ogni ramo di `applySingle`/`editTerrain` rifiuta con «Insufficient funds (N)» se `funds < costo` |
| Costo vivo (anteprima) | `City.opCost(op, roadSet)` e `City.opsCost(ops)`: stesso costo di `apply` (0 se l'opera non cambia il tile o non è valida); il trascinamento mostra «N tile · § costo» o «Not enough funds · need § M more» |
| Budget dei servizi | `coverageOf(key)` = `min(1, zoneCoverageOf(key) × k(knob))` per sanità (6), istruzione (7) e parchi e cultura (8); polizia e vigili restano `0,5 + 0,5 × budget`; l'università riceve anche l'ordinanza 21 (University Budget): `coverageOf('university')` = `min(1, … × (1 + 0,50 × knob 21 / 100))`; Welfare & Pensions (9) non usa `k(knob)`: paga il 2% delle tasse e il 2% della popolazione |
| Spese di servizio | `costo × (0,4 + knob/100 × 1,2)` (polizia 55, vigili 55, ospedale 160, scuola 90, università 300, parco 12) |
| Manutenzione | centrali e rete elettrica `0,04 × capacità`, acqua `0,12 × capacità`, popolazione `0,02 × abitanti × knob Welfare (9)`, welfare `0,02 × tasse × knob Welfare (9)`, rifiuti/trasporti/porto/aeroporto dal catalogo |
| Sussidi | quota domanda: edilizia 0,25, commercio 0,25, industria 0,35 (knob 10–12) |
| Accordi con i vicini | vendita energia `min(300, eccedenza) × 0,12`; vendita acqua `eccedenza × 0,08`; rifiuti venduti 85; acquisto energia 160, acqua 70, rifiuti 95 |
| Contratti (2 anni) | vendita energia `min(240, eccedenza) × 0,10 × rate`; acqua `min(220, eccedenza) × 0,07 × rate`; rifiuti 45; acquisto 90 / 55 / 40 |
| Penale disdetta | 300 § (`cancelDealFee`) |
| Collegamenti (WP-09) | energia → `wire`, acqua → `pipe`, rifiuti → `road`; porto o aeroporto attivo (zona servita da corrente e acqua su metà dei tile) → la strada al confine vale per tutte le risorse |
| Termini degli accordi (WP-09) | energia: vendi `min(240, eccedenza) × 0,10` §/giorno, compri +200 di capacità a −90 §/giorno; acqua: vendi `min(220, eccedenza) × 0,07`, compri +160 a −55 §/giorno; rifiuti: sotto 50% vendi a +45 §/giorno, sopra 70% compri a −40 §/giorno (altrimenti nessun accordo) |
| Vicino bisognoso | quota 0,5: quantità ×1,5 (fino al tetto) se gli serve ciò che vendi, prezzo ×1,25; se ha ciò che compri, costo ×0,75 |
| Aggiornamento termini | ogni 30 giorni (`neighborTerms.refreshDays`), `refreshIn` = giorni al prossimo aggiornamento |
| API accordi | `POST /api/cities/[id]/deals` con `{ neighborX, neighborY, resource, mode: 'sell' | 'buy' | 'terminate' }`: 400 se manca il collegamento per la risorsa, 404 se il vicino non è di bordo, 404 se non c'è il contratto da chiudere; `GET /api/cities/[id]` riporta per ogni vicino `connections: { power, water, garbage }` e `deals` |
| Prestiti | 1.000–50.000 §, tasso 6% annuo, 120 mesi, rata ≤ 25% dei ricavi (entrate §/giorno, anche a città nuova con reddito 0), massimo 3 prestiti; rata ogni 4 giorni (un mese); il rifiuto dice il reddito necessario (`rata / 0,25`) |
| Proiezione di fine anno | `(entrate − uscite) × 4 giorni al mese × (12 − mese)` |
| Business deals | `40 §/giorno × business` (casinò e prigione) |
| Ordinanze | 19 voci (knob 13..31): costo e incasso giornalieri al 100%, mostrati nel Budget come annui sull'anno di gioco (`ordinanceYearly`: giornaliero × 48 giorni); es. Pubblicità turistica 35/15, Leggi telecomunicazioni 15/12, Rifiuti 28 (1.344 §/anno), Ambiente 18 (knob 23), Iniziative verdi 25 (knob 28) |
| Ordinanze: effetto al 100% (`thresholds.ordinances`) | 13 inquinamento dell'aria −20%; 14 valore del terreno +0,08; 15 propagazione degli incendi −40%; 16 infiammabilità −40%; 17 bonus dei parchi sul valore +50%; 20 traffico −15%; 25 posti di lavoro commerciali +10%; 26 domanda R/C/I +0,05; 27 tasse −15%; 29 merci del porto +25%; 30 turismo dell'aeroporto +25%; 31 crescita +25% (al 50% metà, a 0% nessuno). Le altre: 18 rifiuti (discarica e inceneritore, `knobBase + knob/100 × knobScale`), 19 pubblicità turistica (valore +0,1), 21 università (copertura dell'università × (1 + 0,50 × knob 21 / 100), limitata a 1: educazione 40 → 48 con metà delle zone coperte), 22 inquinamento delle centrali (−30%), 23 consapevolezza ambientale (aura +0,08), 24 limiti alle fabbriche (inquinamento dell'acqua −40%, industrie `(1 + livello) × (1 − knob 24 × 0,4)`), 28 iniziative verdi (pulizia +0,18 e aura +0,06) |
| Budget ottimale (marcatore) | 50% per ogni dipartimento (polizia, vigili, sanità, istruzione, parchi, trasporti, utility) |

## Casi limite
- Aliquote a 0%: restano le entrate della base (`+60`) e degli accordi.
- `funds < 0`: con Auto Budget il bilancio si apre a fine anno
  (`City.endYear()`), altrimenti no; i fondi scendono sotto zero solo per le
  uscite. Gli acquisti controllano `funds < costo` e si fermano con
  «Insufficient funds (N)»: 10 strade con 35 § → 3 posate, 5 § restanti; due
  centrali da 4.000 § in un solo `apply` con 6.000 § → una sola; con 0 §
  de-zone e ruspa non toccano nulla.
- Città senza impianti: le uscite base (capacità di riserva 1.200 di energia ×
  0,04 e 700 d'acqua × 0,12, più le altre) superano le entrate; con le
  ordinanze spente il tesoro scende di ~73 §/giorno (uscite 132 contro entrate
  59) finché non si costruisce; con le ordinanze al 50–60% scende di ~209
  §/giorno (uscite 274 contro 65).
- Salvataggio: `stateOf` conserva `rci` e `stats.rci` e `applyState` li rimette
  uguali dopo il caricamento (sonda: 0,18 / 0,14 / 0,09 dopo il reload, il
  giorno dopo 0,224 / 0,149 / 0,090; vedi `planning.md`).
- Contratto in scadenza: `daysLeft` scende ogni giorno, a 0 il contratto esce,
  arriva il dialogo `deal_expired` se non ci sono altri dialoghi aperti.
- Rinegoziazione: proposta se ci sono accordi attivi, dopo 730 giorni
  dall'ultimo accordo e a `generated % 240 === 30`.
- Disdetta di un contratto inesistente: nessun addebito.
- WP-09: senza il collegamento giusto `signDeal` restituisce false e non crea
  il contratto (la finestra Neighbors e il Budget mostrano «Needs a … connection»);
  con un porto o un aeroporto attivo basta la strada al confine.
- `POST /api/cities/[id]/deals`: risorsa o modo non validi → 400; vicino non
  adiacente o non trovato → 404; collegamento mancante → 400 con il nome del
  collegamento; 7º contratto → 400; chiusura di un contratto inesistente → 404;
  l'utente di un'altra città non può firmare (404).
- Termini: eccedenza ≤ 0,5 o carenza ≥ −0,5 → `mode: 'none'`; rifiuti tra 50 e
  70% → nessun accordo; il tetto di quantità è 240 (energia) e 220 (acqua).
- Prestito fuori misura (meno di 1.000 o più di 50.000 §), quarto prestito o
  rata oltre il 25% delle entrate: rifiutato con un messaggio, i fondi non
  cambiano.
- Città nuova (`income` 0 prima del primo giorno simulato): ogni prestito è
  rifiutato con «The city has no income yet: the monthly payment (555 §) would
  exceed 25% of the city income: raise income to 2,220 §/day or borrow less».
  Dopo un giorno (`income` 65 §/giorno) il massimo accettato ha rata ≤ 16
  §/mese (1.400 § ≈ 16 § sì, 1.500 § ≈ 17 § no: serve un reddito di 68
  §/giorno).
- Rimborso: si paga subito il capitale residuo se i fondi bastano, altrimenti
  `repayLoan` restituisce false; la rata mensile entra nelle uscite del giorno
  in cui `generated % 4 === 3`, il capitale cala di rata − interessi e a fine
  durata il prestito esce.
- Ordinanze a 0%: costo e incasso zero (a città nuova sono tutte a 0%,
  spente); a 100%: costo e incasso pieni; il valore annuo del Budget è sempre
  il giornaliero × 48 giorni di gioco (es. Rifiuti 28 §/giorno = 1.344 §/anno,
  non 10.220 §). Effetti delle dodici ordinanze mute (sonda a 0% contro 100%):
  13 inquinamento 9 → 7 (sei centrali a carbone); 14 valore +8; 15 incendio
  picco 13 → 9; 16 infiammabilità 0,25 → 0,15; 17 valore 53 → 60 (tre
  parchi); 20 traffico 19 → 16; 25 posti 38 → 39; 26 domanda 0,12 / 0,09 /
  0,09 → 0,17 / 0,14 / 0,14; 27 reddito 59 → 50; 29 domanda I +0,015 (porto);
  30 domanda C +0,0125 (aeroporto); 31 livelli 4 → 5 in un giorno. La 21
  (University Budget) non somma più la quota welfare nascosta: nel Budget costa
  solo i 25 §/giorno di catalogo (uscite 132 → 157) e alza la copertura
  dell'università (metà delle zone coperte: educazione 40 → 48, EQ adulti 21 →
  28); il 2% delle tasse è sul knob 9 (Welfare & Pensions), che paga anche il
  2% della popolazione: uscite 386 → 472 con popolazione 2.016 e reddito 2.271
  (2% popolazione 40 + 2% tasse 45 = 86 §/giorno).
- Tasse: il valore del terreno moltiplica la base da 0,8 a 1,3 (LV da 0 a 1).

## Test
`tests/engine.test.ts`: «prestiti: a città nuova la rata oltre il 25% viene
rifiutata» (città nuova: 50.000 § rifiutato con «no income yet» e 2,220 §/giorno
necessari; dopo un giorno con le ordinanze spente: reddito 59 §/giorno, 1.300 §
sì, 1.400 § no, servono 64 §/giorno);
«tesoro: ogni giorno aggiunge entrate − uscite del
bilancio» (due giorni di `settleDay()` sommano il bilancio intero, non 1/24) e
«tesoro: senza impianti le uscite base superano le entrate e il tesoro scende»
(entrate 59, uscite 132, saldo −73); «ordinanze: a città nuova tutte le 19
ordinanze sono spente (knob 13..31 a zero) e il costo del giorno 1 è quello
base» (tasse e servizi 50, welfare e sussidi 0, costo ordinanze 0, uscite 132);
«budget: sanità, istruzione e parchi al 100% danno più copertura, allo 0% meno»
e «budget: al 50% la copertura resta quella di prima»;
«fondi: le strade costano solo se il tesoro basta (mai sotto zero)», «fondi: le
zone si posano solo con i fondi necessari», «fondi: cavo e tubo si pagano a
tile e si fermano quando il tesoro è corto», «fondi: il paesaggio (alzare,
alberi) controlla il costo», «fondi: anche de-zone e ruspa controllano il
tesoro», «fondi: due edifici in un solo apply non superano il tesoro» e «fondi:
il costo dell'anteprima (opsCost) combacia con quanto paga apply»;
«accordi: firma di un contratto di vendita energia»,
«accordi: vendere l'eccedenza aumenta il ricavo», «accordi: firmare lo stesso
contratto lo rinnova», «accordi: comprare acqua aggiunge capacità e costa»,
«accordi: alla scadenza il contratto si chiude con avviso», «accordi: annullare
un contratto applica la penale», «accordi: massimo 6 contratti attivi», «accordi:
i contratti restano nel salvataggio», «auto budget: il bilancio si apre solo se i
fondi sono negativi», «ordinanze: costo annuo = giornaliero × 48 giorni di
gioco» (28 §/giorno → 1.344 §/anno, 50% → 672 §, ticket 15 → 720 §, 35 →
1.680 §, mai × 365), test su `ROAD_INFO`/`BALANCE` e sul catalogo;
«ordinanze: ognuna delle 19 cambia una statistica oltre a costo e incasso
(0% contro 100%)» (13…31, anche 29 porto e 30 aeroporto a zona); «ordinanza
16: prevenzione incendi abbassa l'infiammabilità del 40%»; «ordinanza 20:
regolazione del traffico abbassa il traffico»; «ordinanza 27: evasione fiscale
abbassa le tasse»; «ordinanza 31: codice della crescita alza la crescita»;
«welfare: il knob 9 paga il 2% delle tasse e il 2% della popolazione»
(uscite 386 → 429 al 50% → 472 al 100%, 86 §/giorno); «ordinanze: il costo del
21 nel Budget combacia con le uscite» (25 §/giorno = costo di catalogo, non
1.200 §/anno); «ordinanza 21: il budget dell'università alza la copertura
dell'università» (metà delle zone coperte: educazione 40 → 48, EQ adulti 21 → 28).
«RCI: `stats.rci` segue `city.rci` ogni giorno e dopo il salvataggio» (il
salvataggio conserva `rci` e `stats.rci`, uguali anche dopo il reload).
In WP-09: «vicini: energia con linea elettrica, acqua con tubo, rifiuti con
strada; senza collegamento niente contratto», «vicini: porto o aeroporto
attivo, la strada al confine collega tutte le risorse», «termini degli accordi:
si vende l'eccedenza, si compra la carenza, il vicino bisognoso alza quantità e
prezzo». In e2e: «vicini e accordi: deal via API con collegamento presente o
assente».


Il banco del gameplay in quarta tornata (`tests/engine.test.ts`): «gameplay: una
città nuova con strade, zone, centrale, acqua, rifiuti e servizi cresce e resta
coerente» (tesoro 154.732 § = 15.230 dopo le opere + 138.602 di bilanci
giornalieri + 900 del festival di Capodanno, minimo 12.871 §; entrate 1.662
contro 824 di uscite) e «gameplay: salvataggio e caricamento in mezzo alla
partita» (giorno 90: stato identico e giorno dopo identico: popolazione 1.176,
entrate 1.681, uscite 825, approvazione 43).
