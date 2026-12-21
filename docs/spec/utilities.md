# Utilities: energia, acqua, tubi, pompe, centrali e usura

## R — Riferimento
Build Utilities pp. 50-53; Utilities Dept pp. 114-120; Utilities p. 264;
Disasters pp. 386-407 (meltdown).

## Regole del manuale (riscritte con parole nostre)
- **Elettricità**: ogni **centrale** alimenta **entro il suo raggio** (96 tile
  carbone, petrolio, gas, nucleare, microonde e fusione; 80 solare; 60 eolico;
  120 il reattore; 42 la torre dell'energia); gli altri edifici alimentati
  accendono quelli e le zone **entro 5 tile** (catena), che cresce a giri
  successivi finché trova edifici o linee nuovi (fino a 64 giri: la copertura
  non dipende dall'ordine di costruzione né da quello dopo un caricamento);
  le **linee elettriche**
  portano energia a qualsiasi distanza e irradiano 5 tile lungo il percorso;
  attraversano acqua e terreno, non la montagna; niente linee sulla strada, e
  le strade non conducono energia.
- **Acqua**: le **torri dell'acqua** (40 tile), le **pompe** (54) e i
  **dissalatori** (50) annaffiano **entro il loro raggio**; i tubi alimentati
  annaffiano **entro 7 tile** (non a catena); pompe: stazione di pompaggio
  vicino ad **acqua dolce** (fiumi, laghi, stagni scavati) e alimentata;
  **trattamento acque**
  (1935) riduce l'inquinamento; **dissalazione** (1960) sul **mare**
  (`isSeaWater`) produce molta acqua, ma pompe e dissalatori rendono solo se
  alimentati; l'acqua non arriva alle zone a densità media o alta senza tubi.
- **Capacità dell'acqua**: se la domanda supera la capacità
  (`waterCap < waterDemand`), la quota d'acqua per le zone annaffiate scende:
  `waterFactor = min(1, capacità / domanda)`, usata in popolazione e posti
  (`wt = wateredZones[i] ? waterFactor : 0,15`), nella crescita giornaliera
  (`n` × `waterFactor`) e in `watered` = copertura × `waterFactor` × 100; il
  ticker segnala «Water supply is short: build pumps and towers» quando la
  fornitura è sotto il 99% della domanda e la copertura non basta.
- **Centrali** con anno di invenzione: carbone 1900, petrolio 1900, gas 1955,
  nucleare 1965, eolico 1980, solare 1990, microonde 2020, fusione 2050;
  usura: la produzione cala con gli anni; dopo 60 giorni di domanda sopra la
  capacità scatta il blackout progressivo (la fornitura cala fino al 35%), dopo
  120 giorni esplode una centrale (ricostruzione in coda) e il contatore torna a 0.
- **Rifiuti**: discarica (edificio 2×2 con capacità di 4 × 1.500 unità),
  inceneritore (produce energia), riciclaggio, termovalorizzatore 2000
  (produce energia e brucia rifiuti).

## Numeri nostri (`BALANCE.plants`, `BALANCE.utilities`, `BALANCE.services`)
| Edificio | Anno | Costo | Manutenzione | Energia | Acqua | Inquinamento | Raggio | Vita |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Coal Power Plant | 1900 | 4.000 | 120 | +1.200 | 0 | 0,75 | 96 | 45 anni |
| Oil Power Plant | 1900 | 6.500 | 210 | +900 | 0 | 0,5 | 96 | 45 |
| Gas Power Plant | 1955 | 9.000 | 260 | +800 | 0 | 0,3 | 96 | 45 |
| Nuclear Power Plant | 1965 | 20.000 | 500 | +2.500 | 0 | 0,18 | 96 | 50 |
| Wind Turbine | 1980 | 4.500 | 45 | +450 | 0 | 0 | 60 | 40 |
| Solar Plant | 1990 | 11.000 | 70 | +700 | 0 | 0 | 80 | 40 |
| Nuclear Fusion Plant | 2050 | 45.000 | 900 | +5.000 | 0 | 0 | 96 | 80 |
| S.C. 3000 Reactor | regalo | 60.000 | 0 | +8.000 | 0 | 0 | 120 | 200 |
| Microwave Power Plant | 2020 | 30.000 | 600 | +3.500 | 0 | 0,05 | 96 | 50 |
| Power Tower | — | 120 | 2 | 0 (raggio +) | 0 | 0 | 42 | 45 |
| Water Tower | — | 250 | 8 | 0 | +500 | 0 | 40 | — |
| Pumping Station | — | 1.600 | 60 | −25 | +2.200 | 0 | 54 | — |
| Water Treatment Plant | 1935 | 3.000 | 110 | −25 | 0 | 0 | 50 | — |
| Desalination Plant | 1960 | 12.000 | 220 | −60 | +2.500 | 0 | 50 | — |
| Incinerator | 1920 | 9.000 | 190 | +320 | 0 | 0,35 | 60 | 45 |
| Recycling Center | 1970 | 2.500 | 95 | −8 | −6 | 0 | 40 | — |
| Waste-to-Energy Plant | 2000 | 16.000 | 260 | +600 | 0 | 0,25 | 60 | 45 |

- Rete di base: `POWER_CAPACITY` 1.200, `WATER_CAPACITY_KCU` 700; produzione
  effettiva = `(base + centrali × età) × usura`, con usura globale
  `max(0,68; 1 − anni totali / 70 × 0,42)` e `età = max(0,25; 1 − anni di
  vita / vita × 0,75)` (fusione 80, nucleare 50, microonde 50, altre 45, reattore 200).
- Energia: `powerRadius` 5 tile (catena fra edifici), `wireRadius` 5 tile
  (alone di ogni linea alimentata; le linee conducono a qualsiasi distanza);
  centrali e torre dell'energia usano il loro raggio (`BALANCE.buildings`, la
  stessa «Coverage radius» mostrata dal pannello dello strumento).
  Acqua: `waterRadius` 7 tile dai tubi alimentati; torri, pompe e dissalatori
  usano il loro raggio (40, 54, 50).
- Inquinamento dell'acqua 0..1: `0,05 + industrie × 0,006 + inceneritori ×
  0,05 + discariche × 0,06 + termovalorizzatori × 0,04 − trattamento × 0,12 −
  parchi × 0,004`; pompe e dissalatori producono `× (1 − inquinamento × 0,4)`.
- Accordi con i vicini: +250 di capacità energia, +200 di acqua.
- Costo in bolletta: energia 0,04 §/giorno per unità di capacità, acqua 0,12.
- Regolamenti: Energia (knob 22) −30% inquinamento centrali; Rifiuti (knob 18)
  smaltimento; Imposte Verdi (knob 28) e Ambiente (knob 23) pulizia/aura.
- Inquinamento delle centrali nel valore del quartiere: la penalità locale
  degli edifici inquinanti (inclusa la centrale a carbone, 0,75) è 0,16 ×
  inquinamento e si ferma a 6 blocchi (48 tile); la centrale toglie 0,12 e
  non spegne il valore del quartiere delle zone a densità media (0,40),
  mentre la densità alta resta sopra 0,50 solo con parchi o servizi.
- Acqua nel piazzamento: porto e pompa entro 2 tile da acqua;
  **dissalatore** entro 2 tile da **mare** (`isSeaWater`), **pompa** entro 2
  tile da **acqua dolce** (fiumi, laghi, stagni); il resto degli edifici non
  si costruisce su acqua.
- Tubi e linee non vanno su roccia/neve; tubo solo a terra, linea anche
  sull'acqua; costo 5 § al tile.
- Sovraccarico: `powerStress` sale di 1 al giorno se la domanda supera la
  capacità e cala di 1 altrimenti; `blackoutDays` 60, `explodeDays` 120,
  `supplyMin` 0,35, approvazione −5 all'esplosione, centrale ricostruita in
  12 giorni. **Blackout**: dal giorno 60 `supplyFactor` cala da 1 a 0,35 (al
  giorno 120) e si calcola all'inizio del giorno, prima della crescita e
  della popolazione: la capacità delle zone alimentate segue la fornitura
  (`pw = supplyFactor`, 0,12 per le zone non alimentate), la crescita
  giornaliera `n` si moltiplica per `supplyFactor` e l'approvazione perde
  `(1 − supplyFactor) × 0,12` (`thresholds.approval.blackout`): al 48% di
  fornitura la popolazione cala del 52%, la crescita si ferma quasi e
  l'approvazione perde 6,2 punti.

## Casi limite
- Pompa o dissalatore senza corrente: non contano fra le sorgenti d'acqua
  (`siteLayers().waterBuildings`) e non producono capacità.
- Pompa vicino solo al mare: rifiutata (`A pumping station needs fresh water`);
  il dissalatore vicino solo a un lago: rifiutato (`must be near the sea`).
- Centrale non alimentata (non possibile: produce lei): le centrali sono nodi
  di rete; le zone collegate per catena sono alimentate.
- Zone collegate a una catena che finisce nel vuoto: non alimentate.
- Edificio su un tile senza rete: consuma il 30% di energia e acqua.
- Acquedotto/tubo interrotto da roccia o da un tile occupato non condotto: la
  copertura si ferma; una zona a densità media o alta senza tubi entro 7 tile
  non è annaffiata.
- Discarica piena (capacità 4 × 1.500 unità): non accetta altri rifiuti, la
  decomposizione (0,2% al giorno) la svuota piano; la ruspa è bloccata finché
  contiene più di mezzo punto di rifiuti (`The landfill still holds garbage`).
- Terreni con l'opzione mare (`encodeRegionSeed`): solo l'acqua salata è
  `isSeaWater`; laghi e fiumi restano dolci.
- Centrali oltre l'anno di invenzione: rifiutate con `Not invented yet` (vedi
  `city-options.md`).
- Blackout: la fornitura si calcola a inizio giorno (prima di crescita e
  popolazione); al 48% di fornitura in una città di 4 isolati popolazione
  726 → 328 abitanti, posti 466 → 205, livelli +7 → +3 e approvazione
  34 → 29; con capacità sufficiente il contatore scende di 1 (60 → 59),
  nessun blackout e popolazione e approvazione non cambiano (726, 34).
- Acqua corta (9 isolati R/C/I, 120 giorni): una torre (capacità 1.195 su
  domanda 2.230) dà popolazione 3.241 invece di 6.048, posti 4.879 e
  `watered` 54%; con 2 torri popolazione 4.537 e 75%, con 3 torri 5.868 e
  97%; con 4 torri (capacità 2.684) la popolazione torna 6.048, i posti
  9.171 e `watered` 100%; capacità in eccesso (5 torri) non cambia nulla.

## Test
`tests/engine.test.ts`: «elettricità coperta (> 80%)», «acqua coperta (> 80%)»,
«reti: tubo e linea passano sotto/sopra una zona», «reti: né tubo né linea
sulla roccia», «reti: la linea elettrica non si posa due volte sullo stesso
tile», «elettricità: vietata sulla strada, ammessa accanto», «bilancio: le
centrali hanno anno di invenzione, vita e produzione coerenti», «bilancio: gli
anni di invenzione crescono nell'ordine giusto», «bilancio: servizi, acqua e
trasporti hanno raggio, capacità, costo e manutenzione», «strutture: porto e
stazione di pompaggio consumano energia», «invenzioni: nel 1900 il gas non
esiste, nel 2000 sì», «invenzioni: l'anno della città sblocca l'edificio
(solare 1990)», «trucchi: boomtown alza i sussidi RCI e aggiunge 5.000 §».
In WP-04 si aggiungono: «mare: il seed con l'opzione mare ha acqua salata e i
laghi restano dolci», «dissalazione: sul mare si costruisce il dissalatore
(1960), non la pompa», «elettricità: la centrale alimenta entro il suo raggio
(zona a 50 sì, a 98 no)», «elettricità: catena fra edifici entro 5 tile»,
«elettricità: la linea elettrica porta corrente a distanza e irradia 5 tile»,
«elettricità: la catena fra edifici non dipende dall'ordine di costruzione
(stessa copertura su 38 parchi)»,
«acqua: la torre annaffia entro il suo raggio (40 tile) e i tubi entro 7 tile
(non a catena)», «trattamento acque», «inquinamento
acqua: la pompa sporca rende meno», «discarica: capacità 4 × 1.500 unità,
stoccaggio, decomposizione e blocco della ruspa», «centrali: l'usura abbassa la
produzione e il sovraccarico porta al blackout», «centrali: dopo 120 giorni di
sovraccarico esplode una centrale», «invenzioni: trattamento 1935, dissalazione
1960, termovalorizzatore 2000, microonde 2020», «salvataggio: prestiti,
discarica e sovraccarico restano dopo il reload» e «densità: con la centrale a
carbone le zone a densità media crescono (valore ≥ 0,40)» (penalità locale
0,16 × inquinamento entro 6 blocchi), «densità: il primo edificio cresce con la
domanda anche senza valore; le torri solo col parco» (senza tubi o senza
corrente: 0) e «densità: con un parco nel blocco le torri arrivano fino al
tetto della densità alta», «blackout: la fornitura ridotta abbassa
popolazione e posti» (popolazione 726 → 328, posti 466 → 205, livelli +7 → +3),
«blackout: l'approvazione perde punti con la fornitura ridotta» (34 → 29) e
«blackout: con capacità sufficiente popolazione e approvazione non cambiano»
(contatore 60 → 59, popolazione 726, approvazione 34, fornitura 149/149),
«acqua: la domanda oltre la capacità riduce popolazione e copertura
annaffiata» (fornitura 1.195/2.230, `watered` 54%, popolazione 3.241,
posti 4.879 contro 6.048 e 9.171 con quattro torri), «acqua: con capacità
sufficiente la popolazione non cambia» (quattro e cinque torri: popolazione
6.048, posti 9.171, `watered` 100%, fornitura 2.255/2.255) e «acqua: il ticker
segnala la fornitura corta» (stato, priorità 3, con quattro torri non compare). In
`scenecheck.js`:
«impianti WP-04» (4 sprite), «discarica: l'edificio con i rifiuti è disegnato
nella scena», «vista sotterranea: le linee elettriche hanno l'alone dorato di 5
tile».


Il banco del gameplay in quarta tornata (`tests/engine.test.ts`): «gameplay: una
città nuova con strade, zone, centrale, acqua, rifiuti e servizi cresce e resta
coerente» (corrente e acqua al 100%, fornitura = domanda), «gameplay: blackout,
capacità dell'acqua e lotti senza terra» (blackout: popolazione 564 contro
1.176, approvazione 40 contro 44; una torre contro due con densità alta:
`watered` 80% contro 100%, popolazione 5.373 contro 6.720, fornitura 1.192 su
1.491; lotto tutto d'acqua di Archipelago con isola, strada, zone, centrale e
torre).
