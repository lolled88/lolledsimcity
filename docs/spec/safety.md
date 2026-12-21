# Pubblica sicurezza: polizia, vigili del fuoco, carceri, soccorsi e disastri

## R — Riferimento
Emergency pp. 56-58; Public Safety Dept pp. 106-110; Police/Jail/Fire p. 54;
Crime pp. 236-248; Disasters pp. 386-407.

## Regole del manuale (riscritte con parole nostre)
- **Polizia**: distretto con raggio ed efficacia legati al budget (knob 4),
  effetto additivo tra stazioni e calo con la distanza; sotto il 20% di budget
  gli agenti sono in sciopero.
- **Vigili del fuoco**: stesso distretto (knob 5) per raggio ed efficacia;
  spengono gli incendi prima degli altri; sciopero sotto il 20%.
- **Carceri**: il **Jail** (WP-05: 2×2, 4.000 §, raggio 44, capacità 500) abbassa
  la criminalità con la sua copertura (× 0,3); i criminali oltre i posti
  tornano liberi e riportano in alto la criminalità.
- **Incendi**: partono da un focolaio, bruciano per 8 giorni, si propagano ai
  vicini per infiammabilità, si spengono da soli o con i vigili; la ruspa apre
  un tagliafuoco (2 §); gli edifici storici non bruciano.
- **Soccorsi**: unità = stazioni + 1; costo per intervento e giorni tolti al
  disastro (o alle fiamme); riparazioni sulla coda di ricostruzione.
- **Sirena**: suona per 2 giorni; senza incendi è un falso allarme (−1 approvazione).
- **Crop duster**: solo durante le locuste, al massimo 3 per ondata, 1.200 §;
  protegge per 3 giorni i campi entro 12 tile (85% di riuscita).
- **Disastri**: incendio, tornado, terremoto, rivolta, UFO, meltdown, nube
  tossica, vortice (porti e marine), locuste, detriti spaziali; blocco velocità
  a 1 quando c'è un disastro attivo; con l'opzione *Disasters* spenta i disastri
  casuali non partono, quelli di scenario sì.

## Numeri nostri (`BALANCE.rules.safety`, `BALANCE.rules.dispatch`, `BALANCE.thresholds.coverage`)
| Voce | Valore |
| --- | --- |
| Distretto polizia / pompieri | raggio = 20 + 14 × budget, efficacia = 0,5 + 0,5 × budget, sciopero sotto 20% |
| Efficacia in un punto | somma di `efficacia × (1 − d / raggio)` per ogni stazione (d = distanza dal centro) |
| Criminalità | `0,6 − efficacia polizia × 0,5 − knob Polizia/100 × 0,08 − copertura carcere × 0,3 × (1 − quota senza posto × 0,25) + business × 0,08` |
| Carceri | capacità 500 per carcere (dalla scheda dell'edificio); criminali attesi = `popolazione × criminalità × 0,02`; `Criminals in jail` = rinchiusi |
| Incendi | fiamme 8 giorni; propagazione 0,4 × infiammabilità per vicino al giorno (ordinanza 15, Building Code: × (1 − 0,40 × knob 15 / 100)); i vigili tolgono efficacia × 3 giorni al giorno |
| Infiammabilità | acqua 0; bosco 0,55; alberi e alberi giganti 0,6; sabbia 0,04; prato 0,08; industrie 0,5 + livello × 0,06; altre zone 0,25 + livello × 0,05; discariche 0,8; edifici 0,35; edifici storici 0; ordinanza 16 (Fire Prevention): × (1 − 0,40 × knob 16 / 100) (zona 0,25 → 0,15) |
| Tagliafuoco | ruspa su un tile vuoto in fiamme: 2 § |
| Soccorsi | pompieri 800 § / 1 giorno × unità, polizia 600 § / 1 giorno × unità, riparazioni 900 § / 2 giorni (e −3 giorni alla coda) |
| Polizia per | rivolta, tornado, UFO, detriti spaziali; pompieri per incendi accesi, disastro di fuoco o meltdown |
| Sirena | 2 giorni; falso allarme −1 approvazione |
| Crop duster | 3 per ondata, 1.200 §, raggio 12 tile, protezione 85% per 3 giorni |
| Disastri nuovi | nube tossica raggio 8 / 6 giorni, vortice raggio 4 / 8 giorni, locuste raggio 10 / 10 giorni, detriti raggio 5 / 4 giorni |
| Danno | meltdown 16, terremoto 12, nube tossica 10, tornado 10, incendio 8 (3 focolai), locuste 8, rivolta 6, vortice 6, detriti 4 elementi; approvazione −6; meltdown/UFO/tornado −1.500 § |
| Durata | incendio 12, tornado 10, rivolta 8, meltdown 6 giorni; raggio 6/8/12 tile; incendio con copertura vigili > 0,5: −2 giorni |
| Disastri casuali | primo controllo al giorno 120, poi ogni 600 giorni, probabilità × `eventRate`, scudo `disasterShield` |
| Dialoghi di sciopero | `police_strike` ai giorni `% 200 === 100`, `fire_strike` ai giorni `% 200 === 120` (solo con budget sotto 20%) |

## Casi limite
- Sciopero: con budget sotto 20 l'efficacia è 0 (polizia e pompieri non coprono
  nulla) e compare il dialogo dello sciopero; il ticker mostra l'emergenza.
- Carceri: senza carcere la copertura è 0 e i criminali restano per strada
  (`unmet = 1`); con le carceri piene l'effetto cala fino al 25% (ritorno).
- Incendi: un edificio storico non prende fuoco (infiammabilità 0) e non crolla
  nel disastro; un edificio che brucia fino in fondo crolla e va in coda di
  ricostruzione, ma un intervento dei pompieri lo salva.
- Tagliafuoco: la ruspa su un tile vuoto in fiamme costa 2 § e spegne solo quel
  tile; sulle zone il fuoco si ferma con de-zone o ruspa.
- Sirena: senza incendi è un falso allarme (−1 approvazione); con un incendio,
  un disastro di fuoco o un meltdown è un allarme vero.
- Crop duster: rifiutato fuori dalle locuste, dopo 3 trattamenti o con fondi
  insufficienti; i campi trattati resistono all'85% e la protezione scade dopo
  3 giorni.
- Vortice: colpisce solo marine e porti (nessuna zona) e resta senza danni se
  non ce ne sono.
- Locuste: mangiano una zona ogni due giorni entro il raggio; i campi irrorati
  sono respinti con probabilità 0,85.
- Disastro già in corso: il dialogo `disaster_*` non viene ripetuto finché non
  si chiude (`dialogs.length === 0`); `disaster()` a mano funziona sempre.
- Scudo attivo (`calmharbor`, 480 giorni): nessun disastro casuale.
- Soccorsi: `dispatch('fire')` e `dispatch('police')` rifiutati senza incendi o
  disastro adatto; `dispatch('repair')` solo con coda o disastro; fondi
  insufficienti rifiutati.
- Velocità: con un disastro attivo la simulazione va a 1 e i tasti 2 e 3 sono
  spenti (anche da tastiera); torna alla velocità scelta quando finisce.

## Test
`tests/engine.test.ts`: «distretti: raggio ed efficacia dal budget, calo con la
distanza, sovrapposizione additiva e sciopero», «polizia e carceri: distretti e
carcere abbassano la criminalità, i criminali oltre i posti tornano liberi»,
«incendio: infiammabilità per terreno e uso, parte a 8 giorni, si propaga e si
spegne da solo», «incendio: i vigili spengono prima, l'edificio bruciato crolla
e va in ricostruzione», «tagliafuoco: la ruspa spegne il fuoco sul tile e costa
2 §», «disastri nuovi: nube tossica, vortice, locuste e detriti spaziali con
durata e danni», «crop duster: solo durante le locuste, al massimo 3 per ondata
e protegge i campi», «crop duster: 1.200 § a trattamento, al massimo 3 e
protezione di 3 giorni», «sirena: falso allarme senza incendi (−1 approvazione),
allarme vero con le fiamme e dura 2 giorni», «soccorsi: unità = stazioni + 1,
costo per intervento, incendi spenti, coda di ricostruzione e disastri»,
«salvataggio: dialoghi nuovi, disastro in corso e contatori di incendi e carceri
restano dopo il reload»; con le ordinanze (WP-11): «ordinanza 16: prevenzione
incendi abbassa l'infiammabilità del 40%» (zona 0,25 → 0,15) e «ordinanze:
ognuna delle 19 cambia una statistica oltre a costo e incasso (0% contro
100%)» (15: picco incendi 13 → 9). Oltre ai test esistenti di scudo, disastri
casuali, ticker, query e abbandono.
`scenecheck.js`: «incendi: fiamme rosse, arancio e gialle, fumo grigio e giorni
rimasti sul tile», «sirena: onde sonore gialle che si allargano dal centro
città», «disastri nuovi: nube tossica verde, vortice a spirale, locuste con
aereo irroratore e detriti con scia».
`tests/e2e.mjs`: «pubblica sicurezza: disastro in corso, dialoghi nuovi e
contatori restano nel salvataggio».
