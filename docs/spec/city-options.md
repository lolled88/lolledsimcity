# Opzioni della città e stato del salvataggio

## R — Riferimento
Opening menu pp. 28-30; Preferences pp. 35-36; New City Options / Save / Exit
pp. 68-71; Financial Dept pp. 86-92 (Auto Budget p. 91).

## Regole del manuale (riscritte con parole nostre)
- Una nuova città si fonda con un **nome** e un **lotto** preso dal disegno della
  regione (la misura del lotto non si sceglie: 1×1 … 4×1 settori).
- Opzioni della città: **mayor** (nome del sindaco, appare in dialoghi,
  notizie, snapshot e risultati), **difficulty** (Easy/Normal/Hard: fondi
  iniziali diversi, domanda e approvazione diverse), **start year** (anno di
  partenza: decide quali edifici sono già stati inventati), **disasters**
  (attiva o spegne i disastri casuali; quelli di scenario restano), **auto
  budget** (il consulente tiene i budget dell'anno e apre il bilancio solo se i
  fondi sono negativi), **graphics look** (tonalità di paesaggio e alberi).
- Preferenze del giocatore (performance, consigli, suono): sono locali, non
  vanno nel database; le gestirà WP-01 in `src/game/prefs.ts`.

## Numeri nostri (`src/game/balance.ts`)
| Voce | Valore |
| --- | --- |
| `MAYOR_MIN` / `MAYOR_MAX` | 1 / 49 caratteri (spazi ai bordi tolti) |
| `YEAR_MIN` / `YEAR_MAX` | 1800 / 3000 (3000 = Metropolis 3000, tutte le invenzioni) |
| `DEFAULT_CITY_OPTIONS` | `mayor: 'Mayor'`, `difficulty: 'normal'`, `startYear: 3000`, `disasters: true`, `autoBudget: true`, `look: 'classic'` |
| Easy | fondi 50.000 §, domanda ×1,15, approvazione +6, eventi ×0,7 |
| Normal | fondi 30.000 §, domanda ×1,00, approvazione 0, eventi ×1,0 |
| Hard | fondi 20.000 §, domanda ×0,85, approvazione −6, eventi ×1,3 |

Grafiche (`LOOK_ORDER` 0–5): `classic` [0,0,0], `lush` [−8,12,−8],
`golden` [16,8,−12], `desert` [26,4,−24], `frost` [−10,0,16],
`ember` [24,−10,−14]. Il tono si somma ai colori stagionali di prato e alberi
(`City.seasonColor()`), con i valori tenuti tra 0 e 255; `classic` non cambia
nulla.

## Come si applicano
- `City` accetta un ottavo parametro `options?: Partial<CityOptions>` dopo
  `plotH`; fondi e anno partono da difficoltà e `startYear` prima di
  `blankStats()` e `rebuild()`.
- La difficoltà moltiplica la parte di domanda R/C/I di `simulate()` (base +
  lavoro/turismo/merci); tasse, sussidi e regolamenti restano com'erano.
- `approvalBias` si somma all'approvazione (in punti percentuali) alla fine del
  calcolo di approvazione.
- `eventRate` regola la probabilità dei disastri casuali (controllo a
  `generated % 600 === 120`, difesa `disasterShield`) e delle offerte
  (`generated % 300 === 0`).
- Con `disasters: false` il blocco dei disastri casuali si salta del tutto;
  `City.disaster()`, `resolveDialog()` e gli scenari continuano a funzionare.
- `City.endYear()` (chiamato a fine anno da `CityGame`): con `autoBudget`
  attivo i budget restano e `openBudget` è vero solo se `funds < 0`; con
  `autoBudget` spento `openBudget` è sempre falso.
- **Invenzioni**: `canPlaceBuilding` rifiuta un edificio prima del suo anno con
  `Not invented yet (available in YYYY)`. Anni: carbone/petrolio 1900,
  metropolitana 1912, aeroporto 1915, inceneritore 1920, gas 1955,
  dissalazione 1960, nucleare 1965, riciclaggio 1970, eolico 1980, solare 1990,
  termovalorizzatore 2000, microonde 2020, fusione 2050. Parchi, strade,
  servizi civici, torre dell'energia e reattore regalo restano sempre
  disponibili.
- **Salvataggio v7**: `CityState.version` = 7, `CityState.options`; gli stati
  senza `options` restano leggibili con i valori di riserva; `applyState` legge
  le opzioni prima di fondi e anno.
- **API**: `POST /api/regions/[id]/cities` accetta `options` (difficoltà 0–2 o
  nome, anno 1800–3000, booleani, grafica 0–5 o nome, sindaco 1–49); valori
  fuori regola → 400 con messaggio; restituisce `city.options`. `POST
  /api/cities/[id]/reset` tiene le opzioni della città ma riazzera mappa, fondi
  (dalla difficoltà) e anno (`startYear`).

## Casi limite
- `options` assente o `{}`: valori di riserva.
- `difficulty: 'facile'`, `look: 'neon'`, `startYear: 1950.5`, `disasters:
  'off'`, `autoBudget: 1`, `mayor` di 50 caratteri: rifiutati dall'API (400) e
  riparati con la riserva in `cleanCityOptions` quando arrivano da un salvataggio.
- `startYear` 1800: nessuna centrale disponibile fino al 1900 (si gioca con
  strade e zone senza energia).
- `look` sconosciuto in un salvataggio vecchio: `classic`.
- Anno della città portato avanti a mano oltre l'anno di invenzione: l'edificio
  si sblocca (controllo su `city.year`, non su `generated`).
- Reset di una città con opzioni rotte: `freshCityState` ripara e riparte.

## WP-01 — Wizard "Found city", pannello City options e Preferences

### Wizard "Found city" (`Regions.tsx`)
- Nel settore libero il pulsante **Found city…** apre il wizard in 8 passi
  (`FOUND_STEPS`): *City name → Mayor → Difficulty → Start year → Disasters &
  budget → Graphics → Terrain → Confirm*.
- Passo 1: nome città 1–40 caratteri (spazi ai bordi tolti) e riquadro del lotto
  (misura in settori e tile, terreno, conflitto se il lotto è già usato: il
  pulsante è spento).
- Passo 2: nome del sindaco 1–49 (`MAYOR_MAX`), con contatore caratteri.
- Passo 3: le tre difficoltà con fondi iniziali, domanda, approvazione ed eventi.
- Passo 4: anno iniziale 1800–3000 con cursore e campo numerico; riquadro delle
  invenzioni disponibili (`inventedBy`, `nextInvention`) e delle prossime
  (`INVENTIONS`): «Inventions available: N of 14 · next: gas in 1955».
- Passo 5: due caselle, *Random disasters* e *Auto budget*.
- Passo 6: le sei grafiche con campione di colore e descrizione.
- Passo 7: **editor del terreno pre-partita** (vedi `terrain.md`): mini-mappa
  del lotto, strumenti, Re-generate, Undo, città di partenza. Se il lotto non
  ha tile edificabili (tutta acqua, roccia o neve; `hasBuildableTile` falso),
  entrando nel passo il terreno si rigenera subito con
  `generateCityTerrain(..., found.terrain, 0)`: l'isola tonda al centro
  compare nella mini-mappa e nel salvataggio e il terreno risulta modificato.
- Passo 8: riepilogo (città, lotto, sindaco, difficoltà, anno, disastri, auto
  budget, grafica, terreno) e pulsante **Found city**; `parseCityOptions`
  controlla tutto prima della `POST /api/regions/[id]/cities` che invia anche
  `options`; subito dopo la bozza (terreno e città di partenza) si salva con
  `PUT /api/cities/[id]`; se il salvataggio fallisce il pulsante diventa
  **Open city →** per riaprire la città già fondata.
- Errori mostrati nel riquadro rosso del wizard; *Back*, *Cancel*, *Close*
  chiudono o tornano indietro senza fondare nulla.

### Pannello City options (`CityGame.tsx`)
- Pulsante **City options** nella barra in basso (chiuso con `Esc`, `Close` o
  cliccando fuori): nome città e settore, sindaco, difficoltà (tre schede),
  anno iniziale, invenzioni all'anno scelto, *Random disasters*, *Auto budget*,
  le sei grafiche e il riepilogo dei fondi iniziali della difficoltà.
- **Apply options** valida con `parseCityOptions`: se il valore non va bene
  compare il messaggio nel pannello (e il suono d'errore); altrimenti
  `city.options` viene aggiornata, `city.year` cambia solo se `generated === 0`
  (città non ancora avviata, il campo è disattivato dopo), la città viene
  segnata da salvare (autosalvataggio o **Save**) e arriva un avviso.
- Effetto immediato: look (colori stagionali), disastri casuali, auto budget.
  Dal giorno dopo: domanda, approvazione ed eventi (difficoltà).

### Preferenze (`src/game/prefs.ts`) e pannello Preferences
- Le preferenze stanno in `localStorage` con chiave `m3k-prefs`, non nel
  database e non nel salvataggio della città; senza `localStorage` (test,
  server) valgono i valori di riserva. `getPrefs()` legge una volta e tiene in
  memoria, `savePrefs()` ripulisce e fonde con i valori correnti, `resetPrefs()`
  riporta ai valori di riserva, `setPrefsStore()` serve ai test.
- `cleanPrefs`: `trafficZoom` e `pedZoom` tra 0,5 e 2,2 (50%–220%, arrotondati
  al 5%), booleani solo veri/falsi, volume 0–100 intero; un campo rotto o
  mancante prende la riserva.
- Valori di riserva (`DEFAULT_PREFS`): `trafficZoom` 0,5 (auto sempre visibili
  come prima), `pedZoom` 0,75, `animations` true, `showTips` true,
  `autoDisaster` false, suono: musica, ambiente ed effetti attivi, volume 60%.
- **Performance**: *Traffic visible at zoom* e *Citizens visible at zoom*
  (cursori 50%–220%), *Other animations* (ombre delle nuvole, uccelli, fumo,
  cantieri, dirigibile).
- **General**: *Show tips at startup* (consiglio breve all'apertura della
  città), *Go to the disaster* (la vista si sposta sul disastro appena
  comincia).
- **Sound**: musica, ambiente, effetti e volume; audio procedurale WebAudio in
  `src/components/audio.ts` (accordo lento con filtro e LFO per la musica,
  rumore bruno filtrato per l'ambiente, bip brevi per clic/costruzione/avviso/
  errore/disastro), nessun file audio; il contesto si sblocca al primo tocco
  nella pagina. *Reset to defaults* rimette i valori di riserva.

### Rendering (`anim.ts`)
- `drawAnimations` legge `getPrefs()`: le auto si disegnano se
  `zoom >= trafficZoom`, i pedoni se `zoom >= pedZoom`; con `animations` false
  si saltano ombre delle nuvole, fumo delle industrie e degli edifici, cantieri
  in corso, dirigibile e uccelli. Restano auto, pedoni, treni, navi, aerei,
  semafori, fontane e luci lampeggianti.
- Il look della città continua a passare da `City.seasonColor()` nella palette
  del terreno (`terrainPalette`), quindi prato e foreste seguono la grafica
  scelta; tetti e specie di alberi restano quelli del catalogo.

## Test
`tests/engine.test.ts` (blocco «bilanciamento e opzioni della città (WP-00)»):
valori del catalogo in `BALANCE`, anni delle invenzioni in ordine, opzioni
predefinite, difficoltà (fondi, domanda, approvazione), sei grafiche con toni
diversi, `parseCityOptions` (fuori regola e validi), `cleanCityOptions`, gas nel
1900 rifiutato e nel 2000 no, solare sbloccato nel 1990, disastri spenti,
`endYear`, colori stagionali per grafica, round-trip dello stato v7, vecchio
stato senza opzioni, opzioni rotte.
Blocco «preferenze del giocatore (pp. 35-36)»: valori di riserva, salvataggio e
rilettura, aggiornamento parziale, valori rotti riparati, limiti di zoom 50%–
220%, reset. Blocco «invenzioni»: `inventedBy` e `nextInvention` per anno.
`tests/e2e.mjs`: creazione con opzioni valide (difficoltà 2, anno 1950, grafica
3, disastri e auto budget spenti) e verifica di `state.version`, `state.options`,
`funds` 20.000, `year` 1950; casi non validi → 400; reset che tiene le opzioni;
città senza opzioni con i valori di riserva (normal, 30.000 §, 3000, classica).
`scratchpad/scenecheck.js`: con zoom alto auto e pedoni non si disegnano; con le
animazioni spente spariscono uccelli, dirigibile e ombre delle nuvole; i colori
del prato seguono la grafica scelta.
