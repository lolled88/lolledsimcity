# Utilities: energia, acqua, tubi, pompe, centrali e usura

## R — Riferimento
Build Utilities pp. 50-53; Utilities Dept pp. 114-120; Utilities p. 264;
Disasters pp. 386-407 (meltdown).

## Regole del manuale (riscritte con parole nostre)
- **Elettricità**: edifici e zone **entro 5 tile** da un edificio alimentato
  sono alimentati (catena); le **linee elettriche** portano energia a qualsiasi
  distanza e irradiano 5 tile lungo il percorso; attraversano acqua e terreno,
  non la montagna; niente linee sulla strada.
- **Acqua**: i tubi annaffiano **entro 7 tile** (non a catena); torri dell'acqua
  ovunque; pompe: stazione di pompaggio vicino ad acqua dolce o salata e
  alimentata; **trattamento acque** (1935) e **dissalazione** (1960) in WP-04;
  l'acqua non arriva alle zone ad alta densità senza tubi.
- **Centrali** con anno di invenzione: carbone 1900, petrolio 1900, gas 1955,
  nucleare 1965, eolico 1980, solare 1990, fusione 2050 (microonde 2020 in
  WP-04); usura: la produzione cala con gli anni, blackout se la domanda supera
  la capacità dopo mesi, esplosione oltre capacità (WP-04).
- **Rifiuti**: discarica, inceneritore (produce energia), riciclaggio,
  termovalorizzatore 2000 (WP-04).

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
| Power Tower | — | 120 | 2 | 0 (raggio +) | 0 | 0 | 42 | 45 |
| Water Tower | — | 250 | 8 | 0 | +500 | 0 | 40 | — |
| Pumping Station | — | 1.600 | 60 | −25 | +2.200 | 0 | 54 | — |
| Incinerator | 1920 | 9.000 | 190 | +320 | 0 | 0,35 | 60 | 45 |
| Recycling Center | 1970 | 2.500 | 95 | −8 | −6 | 0 | 40 | — |

- Rete di base: `POWER_CAPACITY` 1.200, `WATER_CAPACITY_KCU` 700; produzione
  effettiva = `(base + centrali × età) × usura`, con usura globale
  `max(0,68; 1 − anni totali / 70 × 0,42)` e `età = max(0,25; 1 − anni di
  vita / vita × 0,75)` (fusione 80, nucleare 50, altre 45, reattore 200).
- Accordi con i vicini: +250 di capacità energia, +200 di acqua.
- Costo in bolletta: energia 0,04 §/giorno per unità di capacità, acqua 0,12.
- Regolamenti: Energia (knob 22) −30% inquinamento centrali; Rifiuti (knob 18)
  smaltimento; Imposte Verdi (knob 28) e Ambiente (knob 23) pulizia/aura.
- Acqua nel piazzamento: porto e pompa entro 2 tile da acqua (fiume o mare);
  il resto degli edifici non si costruisce su acqua.
- Tubi e linee non vanno su roccia/neve; tubo solo a terra, linea anche
  sull'acqua; costo 5 § al tile.

## Casi limite
- Pompa senza corrente: produce comunque capacità (l'energia serve al bilancio,
  non alla pompa).
- Centrale non alimentata (non possibile: produce lei): le centrali sono nodi
  di rete; le zone collegate per catena sono alimentate.
- Zone collegate a una catena che finisce nel vuoto: non alimentate.
- Edificio su un tile senza rete: consuma il 30% di energia e acqua.
- Acquedotto/tubo interrotto da roccia o da un tile occupato non condotto: la
  copertura si ferma.
- Centrali oltre l'anno di invenzione: rifiutate con `Not invented yet` (vedi
  `city-options.md`).
- Microonde, trattamento acque, dissalazione, usura strade e blackout: WP-04.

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
In WP-04 si aggiungono i test di catena a 5 tile, tubi a 7 tile non a catena,
pompa dolce/salata, usura e blackout, esplosione oltre capacità.
