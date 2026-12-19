# Vicini, Meet, petizioni e Rewards & Opportunities

## R — Riferimento
Meet/Advisors/Petitioners pp. 59-62; Neighbors pp. 62, 65; Deals p. 90;
Environmental garbage deals pp. 102-105; Utilities neighbor deals pp. 114-120.

## Regole del manuale (riscritte con parole nostre)
- **Neighbors**: ogni città vicina di bordo ha nome, posizione, popolazione e
  posto di lavoro; la finestra **Neighbors** mostra i collegamenti per risorsa
  (linea elettrica, tubo, strada), i termini dell'accordo, i contratti attivi e
  i pulsanti per firmare (**Sell**/**Buy**) o chiudere (**Terminate**, con
  penale); **Meet with neighbor** apre il confronto con i 7 advisor.
- **Meet**: per ogni advisor tre schede — **News Topics** (notizie brevi),
  **Briefings** (testo dell'advisor con i numeri chiave) e **Ordinances**
  (i regolamenti del ruolo, regolabili a passi del 10%).
- **Petitioners**: la petizione dei cittadini si accetta, si rifiuta o si
  **dismiss** (senza risposta e senza effetti). Accettare taglia le aliquote
  residenziali di 20 punti e dà **+4 di approvazione** subito (il giorno dopo
  la formula delle tasse ne aggiunge 3); rifiutare costa −4 di approvazione.
  L'**Impact Analysis** mostra per i 7 advisor il valore prima e dopo (Δ e
  testo) con soli effetti veri: la petizione riporta reddito negativo,
  approvazione +4 e valore +1, il resto invariato; l'advisor `advice` ha
  tutte le righe a 0 (consiglia e basta).
- **Rewards & Opportunities**: premi e proposte della città (regali,
  donazione dei cittadini, offerta regionale, casinò, carcere, petizione,
  emergenza rifiuti, rinegoziazione) con stato **Available** / **Waiting** /
  **Locked**.
- **News ticker**: quando non ci sono notizie, una voce breve dell'advisor più
  urgente sostituisce il titolo di riserva (arancione, priorità 1).

## Cosa c'è oggi (`src/game/neighbors.ts`, `city.ts`, `CityGame.tsx`, API)
- `neighbors.ts` (regole pure condivise con l'API): `DEAL_CONNECTION`
  (energia → `wire`, acqua → `pipe`, rifiuti → `road`), `hasConnection`
  (con `port` anche la strada vale per tutte le risorse), `dealTermsFrom`
  (termini dalla eccedenza/carenza, quota del vicino 0,5, tetto 240/220,
  rifiuti sotto 50% / sopra 70%, giorni al prossimo aggiornamento 30).
- `City.connectionFor(resource, neighbor)`, `City.activePort()` (porto o
  aeroporto servito da corrente e acqua su metà dei tile, con cache per
  giorno), `City.dealTerms(resource, flow?)`, `City.signDeal` (ora richiede il
  collegamento), `City.cancelDeal` (penale 300 §), `City.dismissPetitioner()`,
  `City.rewards()` (9 voci), `City.impactAnalysis(dialog)` (7 righe con
  before/after/Δ), `City.advisorTip()` e voce breve nel `newsTicker`.
- API: `GET /api/cities/[id]` aggiunge per ogni vicino
  `connections: { power, water, garbage }` e `deals`; nuova
  `POST /api/cities/[id]/deals` (sell/buy/terminate) che valida collegamento,
  vicinato di bordo, massimo 6 contratti e penale, e salva i contratti nello
  stato della città.
- `CityGame.tsx`: pulsante 🤝 **Neighbors** nella barra in basso con la
  finestra dei vicini; finestra **Meet with neighbor** (advisor + 3 schede);
  pulsante **🏆 Rewards & opportunities** in City data con la finestra dei
  premi; nel dialogo **📊 Impact Analysis** (7 righe) e **Dismiss** per la
  petizione; il Budget indica il collegamento mancante e apre 🤝 Neighbors.

## Numeri nostri
| Voce | Valore |
| --- | --- |
| Collegamento per risorsa | energia linea elettrica, acqua tubo, rifiuti strada (superstrada, rotaia o porto); porto/aeroporto attivo = globale |
| Contratti | 2 anni (24 mesi = 96 giorni), massimo 6, penale 300 §, rifiuti 45 § vendita / 40 § acquisto |
| Termini | energia `min(240, eccedenza) × 0,10` (compra +200 a 90 §/giorno); acqua `min(220, eccedenza) × 0,07` (compra +160 a 55 §/giorno); rifiuti 12 unità, 45 § vendita sotto 50%, 40 § acquisto sopra 70% |
| Vicino bisognoso | quantità ×1,5 (fino al tetto), prezzo ×1,25; costo ×0,75 se ha ciò che compri |
| Aggiornamento | ogni 30 giorni; `refreshIn` da 30 a 1 |
| Rewards | 9 voci: City Arch (>3000 abitanti, una volta sola: rifiutato non torna, accettato si posa dove si vuole), Reactor (>4000, una volta sola: 60.000 § per i lavori e si posa dove si vuole, gratis), donazione (aura ≥ 60), offerta regionale (dopo 30 giorni), casinò (>2500), carcere (>6000), petizione (tasse > 62%), rifiuti (>70%), rinegoziazione |
| Impact Analysis | 7 advisor (Finance, Transport, Environment, Planning, Safety, Health & Education, Utilities) con valore prima/dopo, Δ e testo |
| Petizione | accettare: aliquota residenziale −20 punti, approvazione +4 subito (+3 il giorno dopo dalla formula), valore +1 (quota 0,05); rifiutare: approvazione −4; Dismiss: nessun effetto; reddito perso `pop × 0,55 × 0,2 × 2 × (0,8 + valore × 0,5)` (es. 3.500 abitanti, valore 0,5: −1.344 §/giorno) |
| Ticker | voce breve dell'advisor più urgente (arancione, priorità 1) |

## Casi limite
- Senza collegamento per la risorsa: `signDeal` restituisce false, niente
  contratto; Sell/Buy sono spenti nella finestra Neighbors.
- Con porto o aeroporto attivo: basta la strada al confine per energia e
  acqua; un porto senza corrente o acqua non conta.
- Contratto già attivo: firmarlo di nuovo lo rinnova (stessa risorsa e vicino).
- 6 contratti: il 7º è rifiutato con un messaggio.
- Terminate senza contratto: nessun addebito; con contratto: −300 § (i fondi
  non vanno sotto zero).
- Dismiss: chiude solo la petizione, senza toccare l'approvazione; se non c'è
  petizione restituisce false.
- Rewards: `pending` quando il dialogo è in `dialogs`, `available` quando la
  città soddisfa le condizioni adesso, altrimenti `locked`. Il City Arch è
  disponibile solo con `arcoGift === 'idle'`; dopo l'accettazione non si posa
  più al centro da solo (lo posa il sindaco con fantasma e impronta 3×3) e il
  dialogo non viene più ripresentato (`arcoPending()` è vero finché l'arco non
  è costruito).
- Regalo del reattore: arriva con 4.000 abitanti e nessun reattore
  (`fusionGift === 'idle'`), si accetta una volta sola (60.000 §, un secondo
  invio non paga di nuovo) e il reattore si posa gratis dove vuole il sindaco
  (`placeFusionGift`, lotto 4×4 libero; `fusionPending()` è vero finché non è
  costruito); rifiutato non torna più.
- Impact Analysis di un dialogo neutro (notizie): 7 righe con Δ 0.
- Petizione: l'approvazione non supera 100 (98 + 4 = 100); dopo la risposta
  la formula delle tasse dà +3 di approvazione (34 → 37) e +1 di valore (66 →
  67), con traffico, inquinamento e criminalità invariati; rifiutare dà 60 → 56
  con l'aliquota che resta 50.
- Ticker: senza problemi aperti resta il titolo di riserva; con problemi
  l'advisor più urgente (corrente, acqua, traffico, inquinamento, rifiuti,
  acqua sporca, criminalità, istruzione, valore, fondi, approvazione).

## Test
`tests/engine.test.ts`: «vicini: energia con linea elettrica, acqua con tubo,
rifiuti con strada; senza collegamento niente contratto», «vicini: porto o
aeroporto attivo, la strada al confine collega tutte le risorse», «termini
degli accordi: si vende l'eccedenza, si compra la carenza, il vicino bisognoso
alza quantità e prezzo», «Impact Analysis, Dismiss Petitioner e Rewards &
Opportunities» (petizione: approvazione +4, valore +1, traffico e criminalità
0; `advice` con Δ 0), «petizione: accettare dà +4 di approvazione e taglia le
tasse; rifiutare costa −4», «petizione: rifiutare costa 4 punti e
l'approvazione non supera 100», «ticker: voce breve dell'advisor più urgente
e notizia di riserva»; più i test esistenti degli accordi (ora con i
collegamenti).
`tests/e2e.mjs`: «vicini e accordi: deal via API con collegamento presente o
assente».
