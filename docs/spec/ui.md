# Interfaccia: barra info, ticker, query, layer, mappe dati, snapshot

## R — Riferimento
Information Bar pp. 37-40 (Query Tool incluso); Navigation Panel / View City
Layers pp. 40-43; Main Toolbar pp. 43-44; Adjust & Review / snapshots
pp. 63-65; View Data pp. 65-67.

## Regole del manuale (riscritte con parole nostre)
- **Barra informazioni**: nome della città, popolazione, fondi, data, domanda
  RCI, velocità di simulazione e **news ticker** scorrevole con colori:
  arancione = informazione, verde sottolineato = advisor/petitioner cliccabile,
  giallo = stato/pausa, rosso sottolineato = emergenza cliccabile che centra
  la vista sul disastro.
- **Query Tool**: clic su un tile → finestra con terreno, quota, zona o
  edificio, capacità, uso, energia/acqua, valore, densità; edificio abbandonato
  con il motivo; “Make Historical” e “Replace” (WP-08).
- **View City Layers**: sopra terra (trasporti, linee elettriche, alberi,
  edifici, zone), sotto terra (metropolitana, tubi), mappe dati (aura,
  criminalità, densità, energia, infiammabilità, valore del terreno,
  inquinamento, traffico), Apply, Default View, Terrain Grid, “Use As Map”.
- **Snapshot**: piccolo/medio/grande, didascalia, album per città, cronologia,
  elimina, ingrandisci.
- **Hide toolbars**: nasconde le barre con un tasto o un'icona.
- **Toolbar principale**: anteprima blu/rossa, costo vivo, annulla con Shift.

## Cosa c'è oggi
- `CityGame.tsx`: barra in alto con nome, settore, popolazione, fondi, data,
  RCI e velocità; palette a destra (View, Landscape, Zones, Transport,
  Utilities, Civic, Specials, Dispatch, Demolish) con sottosezioni; pannello
  **Budget & ordinances** a due facciate **Income** / **Expenditures**
  (`budgetTab`): Income con proiezione di fine anno (verde/rosso), tasse,
  sussidi, accordi con i vicini, contratti commerciali e **prestiti**
  (importo, Richiedi prestito, elenco con rata/mesi e Rimborsa); Expenditures
  con i budget di servizio e il **marcatore azzurro del livello ottimale** e le
  **19 ordinanze** (knob 13..31) con il costo annuo;
  pannelli City data, Structures & costs, Advisors, News, Help, Scenario,
  Architect, Community; zoom, rotazione 90°, pan, griglia con `G`, overlay con
  `M`, pausa/velocità con `?`/`<`/`>`, salvataggio con `F2`/`Ctrl+S`,
  anteprima dell'impronta con costo e motivo del divieto, notifiche in alto.
- Overlay disponibili: `none`, `net`, `lv`, `pol` (inquinamento), `tr` (traffico),
  `rci`, `rciR`, `rciC`, `rciI`, `aura`.
- `City.dataGrid()`: griglia 64×64 con sole/acqua, RCI totale e per area,
  inquinamento, valore, traffico, aura.
- **Auto budget** (WP-00): a fine anno, con l'opzione attiva, il pannello
  Budget si apre da solo se i fondi sono negativi, con un avviso.
- **Anno di invenzione** nel pannello dello strumento: riga
  `Invention year: YYYY (not available before)`.
- **City options** e **Preferences** (WP-01): pulsanti nella barra in basso;
  il primo apre il pannello delle opzioni della città (sindaco, difficoltà,
  anno, disastri, auto budget, grafica), il secondo le preferenze locali
  (performance, generali, suono). Vedi `city-options.md`.
- **Transport** (WP-03): sezioni Roads, Rail (Rail Track, Train Station),
  Subway (Lay Subway Rail, Subway Station, Subway-to-Rail), Bus & Ramp (Bus
  Stop, On-Ramp), Air & Sea (Airport, Seaport); la vista sotterranea si apre
  da sola con Lay Subway Rail e la legenda mostra anche *Subway rail*; il
  pannello Budget ha il budget Trasporti (knob 3) che mantiene strade e mezzi
  pubblici (sotto 20 scatta lo sciopero, dialogo `transport_strike`).
- **Landscape** (WP-02): sezioni Terrain (Raise, Lower, Level), **Water**
  (Create water), Greenery (Plant trees). Durante il trascinamento compare
  l'anteprima **blu** con «N tiles · § costo» se si può costruire, **rossa**
  con il motivo del divieto se bloccata; **Shift** annulla (avviso
  «Cancelled»); il cursore del tile resta giallo. La ruspa prosciuga l'acqua
  scavata e abbatte alberi e alberi giganti. Vedi `terrain.md`.
- **Ticker**: `cityNews` sceglie la notizia in base allo stato della città;
  le notizie del calendario restano visibili 16 giorni; il pannello News apre
  la lista.
- **Utilities** (WP-04): sezioni Water (Water Pipe, Water Tower, Pumping
  Station, **Water Treatment Plant**, **Desalination Plant**), Power (Power Line,
  centrali, **Microwave Power Plant**) e Waste (Landfill, Incinerator, Recycling
  Center, **Waste-to-Energy Plant**); icone 🚰 🧪 🛰️ ♻️.
- **City data**: righe Garbage e **Landfill** con barre di riempimento,
  **Water pollution** e avviso rosso **Blackout** quando la domanda supera la
  capacità; righe HEA **Life expectancy**, **EQ young · adult · old**,
  **Workforce** e **Desirability**; il ticker dà priorità a blackout e
  inquinamento dell'acqua.
- **Zones** (WP-05): griglia R/C/I × Low/Medium/High, sezione **Special zones**
  con **Landfill**, **Airport** e **Seaport** (si disegnano trascinando; la
  striscia in basso dice misura, costo o motivo del divieto), pulsanti
  **De-zone** e **Demolish**; la nota ricorda che media e alta densità vogliono
  valore del quartiere (e i tubi).

## Numeri e regole di interfaccia
- Testi delle notizie e dei dialoghi in inglese; nessun nome o testo originale.
- Ticker: priorità a emergenze (rifiuti > 65, blackout elettrico, blackout <
  60%, inquinamento dell'acqua > 60, inquinamento > 60, traffico > 70) poi
  notizie di colore.
- Overlay: scala di trasparenza 0,08–0,70 in 8 passi (`ovAlpha`).
- Mappa dati: 64×64 celle su qualunque misura di lotto (256×256 … 768×512 tile).
- Pannello Budget: 4 sezioni; `BUDGET_KNOBS` = 9 (tasse, servizi, sussidi).
- Preferenze (WP-01): `src/game/prefs.ts` in localStorage, non nel DB.

## Casi limite
- Città senza zone: RCI ferro, overlay vuoti, minimappa senza attività.
- Pack di lotti rettangolari: griglia 64×64 schiacciata in larghezza o altezza.
- Finestra stretta: palette in colonna, pannelli sovrapposti al canvas.
- Con `disasters: false`: nessuna notizia di disastro casuale, il ticker mostra
  solo stato e calendario.
- Snapshot oltre il limite e condivisione Exchange: WP-06 e WP-11.

## Test
`tests/engine.test.ts`: «RCI: la griglia distingue residenziale, commerciale e
industriale», «RCI: i valori delle tre aree restano dentro il totale», «aura:
griglia dati con valori di aura», «popolazione: lo storico giornaliero cresce e
resta negli ultimi 48 giorni», «prestazioni: tick sotto i 15ms» (overlay e
pannelli non rallentano il motore).
`scratchpad/scenecheck.js` verifica il disegno degli overlay e delle viste.
In WP-05 si aggiungono 7 verifiche: sprite di carcere e college, parchi e verde
(parchetto, parco grande, fontana, stagno, parco giochi), marina/zoo/parco
sportivo, piastrelle di discarica, aeroporto e porto a zona, anteprima blu/rossa
della zona speciale con misura e costo.
In WP-04 si aggiungono le verifiche di rendering degli impianti nuovi (4 sprite),
della discarica disegnata nella scena e dell'alone dorato delle linee
elettriche nella vista sotterranea; il pannello Budget è verificato da tipi,
lint e test del motore su prestiti, ordinanze e proiezione di fine anno.
In WP-06 si aggiungono i test di ticker (priorità e colori), query estesa,
nuove mappe dati, snapshot e hide toolbars.
