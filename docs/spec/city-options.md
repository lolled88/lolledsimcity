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

## Test
`tests/engine.test.ts` (blocco «bilanciamento e opzioni della città (WP-00)»):
valori del catalogo in `BALANCE`, anni delle invenzioni in ordine, opzioni
predefinite, difficoltà (fondi, domanda, approvazione), sei grafiche con toni
diversi, `parseCityOptions` (fuori regola e validi), `cleanCityOptions`, gas nel
1900 rifiutato e nel 2000 no, solare sbloccato nel 1990, disastri spenti,
`endYear`, colori stagionali per grafica, round-trip dello stato v7, vecchio
stato senza opzioni, opzioni rotte.
`tests/e2e.mjs`: creazione con opzioni valide (difficoltà 2, anno 1950, grafica
3, disastri e auto budget spenti) e verifica di `state.version`, `state.options`,
`funds` 20.000, `year` 1950; casi non validi → 400; reset che tiene le opzioni;
città senza opzioni con i valori di riserva (normal, 30.000 §, 3000, classica).
