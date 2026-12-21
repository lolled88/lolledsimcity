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
- **Raccolta sulla strada**: i camion delle strutture di smaltimento
  (discarica, discarica a zona, inceneritore, riciclaggio, termovalorizzatore)
  viaggiano su tutte le strade percorribili (strada, via, viale e anche la
  superstrada): una struttura **collegata alla strada** raccoglie i rifiuti di
  tutto quello che è **attaccato a quelle strade** (zone ed edifici entro 3
  tile da una strada collegata alla struttura); una struttura senza strada, o
  su strade non collegate alle zone, non raccoglie nulla; i rifiuti non
  raggiunti restano in città.
- **Acqua**: scarichi industriali, inceneritori, discariche e
  termovalorizzatori sporcano l'acqua e riducono l'efficienza di pompe e
  dissalatori; il **trattamento acque** (1935) e i parchi la puliscono; la
  **dissalazione** (1960) porta acqua dolce dal mare.
- **Discarica**: è un edificio 2×2 con una capacità di 4 × 1.500 unità di
  rifiuti; finché contiene più di mezzo punto di rifiuti la ruspa è bloccata;
  la decomposizione giornaliera è lo 0,2% del contenuto.
- **Accordi**: si possono vendere o comprare rifiuti con i vicini.

## Numeri nostri (`BALANCE.rules.garbage`, `BALANCE.thresholds`)
| Voce | Valore |
| --- | --- |
| Rifiuti in ingresso | `abitanti × 0,016 + posti C × 0,004 + posti I × 0,009 + contratti × 4` |
| Rifiuti raggiungibili | `garbageReachIn`: `abitanti × 0,016 + posti C × 0,004 + posti I × 0,009 + contratti × 4` delle sole zone ed edifici entro 3 tile da una strada collegata a una struttura (`siteLayers().garbageCover`, `garbageRoads`: allagamento lungo le strade percorribili `isDriveCode`, superstrada compresa, dalla struttura, `roadAccessRadius` 3); rifiuti raggiungibili in città = `garbageReachIn + rifiuti × giorni × garbageReachIn / garbageIn` (quelli di oggi più la quota raggiungibile di quelli già accumulati: 1% = giorni unità di rifiuti); la raccolta non supera i rifiuti raggiungibili |
| Rifiuti smaltiti | `(inceneritori × 500 + riciclaggi × 150 + termovalorizzatori × 600) × (0,55 + knob Rifiuti/100 × 0,9)` + discariche: prelievo `16 × fattore` limitato dallo spazio e dai rifiuti raggiungibili + decomposizione; contano solo le strutture collegate alla strada (almeno un tile dell'impronta con `garbageCover` 1) e si preleva prima nelle discariche, poi si brucia il resto (inceneritori, riciclaggio, termovalorizzatori) |
| Discarica | capacità `lato² × 1.500` (2×2 = 6.000 unità), prelievo 16/giorno (× fattore knob), decomposizione 0,2%/giorno, riempimento mostrato in `stats.garbageStored` (0..100%) |
| Compravendita vicini | vendita 10 di smaltimento e +85 §/giorno; acquisto +12 di smaltimento e −95 §/giorno |
| Accumulo | `(entrata − uscita) / 60` al giorno, tra 0 e 100; uscita = bruciati + prelevati + decomposti; con gli impianti collegati alle zone i rifiuti già accumulati scendono |
| Penalità rifiuti | oltre 50: `(rifiuti − 50) / 50 × 0,18` (su approvazione, land value e aura) |
| Avviso rifiuti | dialogo `garbage` oltre 70: entra in coda appena i rifiuti superano la soglia e non è già in coda, senza aspettare `dialogs.length === 0` né un multiplo di giorni (resta dietro agli altri dialoghi e arriva appena si libera il posto) |
| Inquinamento aria | `(fabbriche + industrie × 0,01) / 50 + vicini × 0,12 + traffico × 0,15`; industrie `(1 + livello) × (1 − knob 24 × 0,4)`; centrali `(1 − knob 22 × 0,3)`; ordinanza 13 (Pollution Regulation): `× (1 − 0,20 × knob 13 / 100)` |
| Inquinamento acqua | `0,05 + industrie × 0,006 + inceneritori × 0,05 + discariche × 0,06 + termovalorizzatori × 0,04 − trattamento × 0,12 − parchi × 0,004` (0..1, in `stats.waterPollution` 0..100) |
| Industria pulita `clean` | base 0,25 + eolico 0,08 + solare 0,12 + fusione 0,12 + reattore 0,2 + riciclaggio 0,07 + inceneritore 0,03 − inquinamento 0,65 + regolamenti (ordinanza 28: `+ 0,18 × knob 28 / 100`; ordinanza 23: `+ 0,10 × knob 23 / 100`) + istruzione |
| Aura (quartiere) | base 0,35 + parchi, piazze, cultura e servizi − inquinamento × 0,4 − rifiuti × 0,6 + ordinanza 23 (consapevolezza: `+ 0,08 × knob 23 / 100`) + ordinanza 28 (verde: `+ 0,06 × knob 28 / 100`) − business × 0,02 |
| Discarica come edificio | taglia 2, costo 1.500 §, manutenzione 80, inquinamento 0,9, capacità 6.000 unità |
| Trattamento acque | taglia 2, costo 3.000 §, manutenzione 110, energia −25, anno 1935, raggio 50 |
| Dissalazione | taglia 3, costo 12.000 §, manutenzione 220, energia −60, acqua +2.500, anno 1960 (sul mare) |
| Termovalorizzatore | taglia 3, costo 16.000 §, manutenzione 260, energia +600, posti 80, inquinamento 0,25, anno 2000 |
| Inceneritore | taglia 3, costo 9.000 §, manutenzione 190, energia +320, inquinamento 0,35, anno 1920 |
| Riciclaggio | taglia 2, costo 2.500 §, manutenzione 95, energia −8, acqua −6, posti 40, anno 1970 |

## Casi limite
- Nessuna discarica/inceneritore/riciclaggio: i rifiuti salgono fino a 100 e
  l'approvazione cala; il dialogo `garbage` chiede di costruire un impianto e
  entra in coda appena i rifiuti superano il 70% (giorno 60 nella sonda con
  `gift_arco` e `gift_fusion` aperti, una sola voce alla volta).
- Struttura senza strada (discarica, discarica a zona, inceneritore,
  riciclaggio o termovalorizzatore lontano da ogni strada): `garbageCover` 0 sul
  suo tile, non preleva né brucia (discarica vuota, `garbageStored` 0) e i
  rifiuti restano in città.
- Struttura su strade non collegate alle zone: la discarica è collegata alla
  sua strada (preleva e si riempie), ma le zone non sono raggiunte
  (`garbageCover` 0): i rifiuti restano in città (sonda: 20% contro 12% con la
  stessa strada delle zone). Con le due strade collegate da un tratto di strada
  la raccolta torna a funzionare (11% contro 20%).
- Struttura collegata per un angolo (la strada tocca solo un angolo
  dell'impronta, non il tile d'origine): conta tutta l'impronta (sonda: un
  inceneritore con l'origine scoperta e il resto dell'impronta raggiunto tiene i
  rifiuti a 0% in una città di 20 zone; lo stesso inceneritore lontano da ogni
  strada lascia i rifiuti all'11%).
- Un inceneritore collegato (500 × 0,55 = 275 al giorno) tiene a zero i rifiuti di
  una città di 5.596 abitanti e 10.844 posti (0% al giorno 30, 60, 120 e 180);
  senza impianti gli stessi rifiuti arrivano al 100% (72% al giorno 60, 15% al
  30). Una città di 1.176 abitanti e 1.666 posti senza impianti sale all'89% al
  giorno 180 e al 100% al 240; con un inceneritore resta a 0%.
- Distretti collegati solo dalla superstrada: i camion dei rifiuti passano lo
  stesso (sonda: inceneritore in un distretto, 23 zone nell'altro → 23/23 zone
  raggiunte e rifiuti 0% in 60 giorni; senza il tratto di superstrada 0/23 e
  13%).
- Rifiuti già accumulati al 100% con l'inceneritore collegato alle zone:
  scendono di (smaltimento − entrata) / 60 al giorno fino a zero (sonda: città
  di 20 zone e 840 abitanti, da 100% a 91% al giorno 1, 52% al 10, 8% al 20 e
  0% al 30; città di 4.061 abitanti e 10.779 posti con 432/441 zone raggiunte:
  98% al giorno 1, 81% al 10, 43% al 30, 0% al 52). Lo stesso inceneritore
  lontano dalle strade (0 zone raggiunte) o nessun impianto: resta a 100%.
- Rifiuti a 0 o 100: sempre limitati tra 0 e 100.
- Contratto di acquisto rifiuti: aumenta lo smaltimento (+12) e il costo (−40 §/giorno).
- Ordinanza Rifiuti a 100: smaltimento ×1,45; a 0: ×0,55.
- Ordinanze 13 (Pollution Regulation) e 24 (Factory Limits): a 100%
  l'inquinamento dell'aria scende del 20% (sei centrali: 9 → 7) e quello
  dell'acqua del 40% sulle industrie (venti zone I: 17 → 12); ordinanza 22
  (Energy Regulation): inquinamento delle centrali −30% (9 → 6). Ordinanze 23
  (Environmental Awareness) e 28 (Green Initiatives): aura 24 → 32 e pulizia
  22 → 40 a 100%.
- Disastri spenti: l'incendio di un inceneritore non si innesca da solo.
- Discarica piena (6.000 unità): prelievo 0, solo decomposizione; ruspa bloccata
  finché il contenuto supera 0,5 (`The landfill still holds garbage`).
- Nessuna discarica: `garbageFills` resta vuoto e `garbageStored` è 0.
- Inquinamento acqua a 1: pompe e dissalatori rendono il 60%; a 0 il 100%.
- Discarica a zona: WP-05.

## Test
`tests/engine.test.ts`: «trucchi: greencity pulisce i rifiuti e alza i
regolamenti verdi», «industria pulita: una turbina eolica alza la quota pulita»,
«accordi: vendere l'eccedenza di energia aumenta il ricavo», «strutture: la
manutenzione del parco entra nelle spese», «bilancio: il catalogo legge costi,
uscite, raggi, capacità e anni da BALANCE», «bilancio: le centrali hanno anno di
invenzione, vita e produzione coerenti», «round-trip del salvataggio» (lo stato
dei rifiuti resta). In WP-04 si aggiungono i test di «discarica: capacità 4 ×
1.500 unità, stoccaggio, decomposizione e blocco della ruspa», «trattamento
acque: riduce l'inquinamento dell'acqua», «inquinamento acqua: la pompa sporca
rende meno e il trattamento la aiuta», «dissalazione: sul mare si costruisce il
dissalatore (1960), non la pompa» e «salvataggio: prestiti, discarica e
sovraccarico restano dopo il reload». Con le ordinanze (WP-11): «ordinanze:
ognuna delle 19 cambia una statistica oltre a costo e incasso (0% contro
100%)», «ordinanza 16: prevenzione incendi abbassa l'infiammabilità del 40%»,
«ordinanza 20: regolazione del traffico abbassa il traffico», «ordinanza 27:
evasione fiscale abbassa le tasse» e «ordinanza 31: codice della crescita alza
la crescita». In quarta tornata: «rifiuti: l'avviso entra in coda appena i
rifiuti superano la soglia, anche con altri dialoghi aperti» (giorno 60 con
rifiuti 100% e `gift_arco`/`gift_fusion` in coda, una sola voce) e «rifiuti: la
struttura raccoglie sulla strada tutto quello attaccato (senza strada o
scollegata resta a secco)» (60 giorni: stessa strada delle zone 57/57 raggiunte,
rifiuti 12% e discarica a 443 unità; discarica isolata 0 raggiunte, 20% e
discarica vuota; discarica su strade scollegate 20% e discarica vuota; strade
collegate 54/54 raggiunte, 11%), «rifiuti: l'inceneritore collegato per un
angolo conta tutta l'impronta e tiene i rifiuti giù» (60 giorni: 20/20 zone
raggiunte, rifiuti 0% con l'origine scoperta ma il resto dell'impronta no;
inceneritore lontano dalle strade: 11%) e «rifiuti: la raccolta passa anche
dalla superstrada (distretti collegati solo da lì)» (23/23 zone raggiunte e
rifiuti 0% con il tratto di superstrada; senza tratto 0/23 e 13%). In
revisione 81: «rifiuti: quelli già accumulati scendono con l'inceneritore
collegato (senza collegamento restano a 100)» (città di 20 zone e 840
abitanti: rifiuti portati a 100%, dopo 45 giorni 0% con l'inceneritore
collegato all'impronta; lo stesso inceneritore lontano dalle strade resta a
100%).


Il banco del gameplay in quarta tornata (`tests/engine.test.ts`): «gameplay: una
città nuova con strade, zone, centrale, acqua, rifiuti e servizi cresce e resta
coerente» (rifiuti 30% e 22% stoccato nelle discariche dopo 180 giorni) e
«gameplay: densità media e alta, ordinanze e bilancio sotto controllo»
(ordinanze a 100% contro 0%: rifiuti 0 contro 10, inquinamento dell'acqua 31
contro 41, pulizia 55 contro 24).
