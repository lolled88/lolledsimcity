# Edifici: catalogo ×10 (famiglie, stili d'epoca, codici e palette)

## R — Riferimento
Piano `docs/piano-catalogo-edifici.md`. Le 51 famiglie di edifici (stile 0)
restano quelle di sempre; ogni famiglia riceve **dieci stili d'epoca** con
nome, aspetto, costo, capacità, posti, raggio, inquinamento e anno propri:
51 × (1 + 10) = **561 tipi**.

## Regole nostre

- **Epoche** (`ERA_STYLES` in `src/game/buildingStyles.ts`): 1 Fondamenta
  (mattone, tetto a capanna, 2 piani), 2 Industriale (1900), 3 Déco (pietra,
  tetto a padiglione), 4 Razionalista (cemento, tetto piano), 5 Brutalista,
  6 Vetro (facciata continua), 7 Tecnologico (metallo, antenna), 8 Ecologico
  (tetto verde, pannelli solari), 9 Smart (LED), 10 Futuro (cupola, giardini
  pensili). `short` è l'anno d'epoca per la griglia della palette.
- **Chiave**: `<famiglia>_<stile>` (per esempio `police_7`, `small_park_3`);
  `splitStyleKey`, `baseKeyOf`, `styleOf`, `styleKey` in
  `buildingStyles.ts`. `subway_rail` e `small_park` restano famiglie (il
  suffisso numerico le distingue).
- **Numeri** (`BALANCE.buildings`): lo stile scala la famiglia con i
  moltiplicatori dell'epoca — costo e manutenzione ×0,6 … ×3,5; capacità,
  posti, energia e acqua ×0,6 (consumi compresi) … ×4,5; inquinamento ×1,3 …
  ×0,25 (al massimo 1); raggio ×0,8 … ×1,4; l'anno è quello della famiglia
  più dodici anni per stile (`styleYear`; 1912 … 2020 per le famiglie senza
  invenzione, oltre per le altre). `inventionYear` conosce gli stili: prima
  dell'anno non si costruisce («Not invented yet (available in year)»).
- **Codici** (`BUILDING_CODE` in `src/game/city.ts`): le 51 famiglie restano
  7..72 (codici dei salvataggi invariati); gli stili vanno da `STYLE_CODE_BASE`
  110 a 619 (110 + famiglia × 10 + stile − 1); l'architetto parte da
  `CUSTOM_CODE_BASE` 1000 (1000..1009). `City.types` è a 2 byte
  (`Uint16Array`) e il blob del salvataggio è la **versione 8** (tipi a 2 byte
  con RLE; i blob v2–v7 a 1 byte restano letti e si allargano).
- **Comportamento**: uno stile conta come la famiglia (`countBuildings`,
  `findBuildings`, `zoneCoverageOf` usano `baseKeyOf`; i controlli di posa,
  i rifiuti, i parchi, i NIMBY, l'energia e l'acqua leggono la famiglia):
  un `incinerator_5` brucia i rifiuti, un `landfill_2` blocca la ruspa con i
  rifiuti, una `school_8` copre le zone come una scuola.
- **Grafica**: ogni stile ha il suo sprite (`eraPaint` in
  `src/components/sprites.ts`) costruito con il **motore dei volumi**
  (`src/components/buildingVolumes.ts`, piano grafica edifici 2, step 2): il
  corpo è un `VolBox` (`eraBody`) con luce dal sole vera (`SUN`), materiale
  dello stile a pezzi (`MATERIALS`: corsi, conci con tono e bisello, giunti,
  riflesso, colature), facciata con vano, davanzale, architrave, tende o
  stanza e luci notturne per piano, tetto dello stile (falde in x o y con
  file di tegole, padiglione, cupola con lanterna, guglia, verde, piano con
  parapetto, accessori e pannelli solari), podio in pietra sugli stili alti
  (con ombra di contatto fra i volumi), torre e antenna solo con lo spazio
  che resta nello sprite, ingresso con pensilina e porta; il portico a
  colonne e timpano per museo, teatro e biblioteca, la guglia per la
  cattedrale e l'arco a tre conci sono volumi anch'essi. Restano i segni
  propri di famiglia (camini uno-due-tre, pale, antenna a disco, traliccio,
  cisterne, vasche, cumuli, ruota, stadio, gru, fermata, parco con
  padiglione e alberi) e `dressSite` ora guarda la famiglia (`baseKeyOf`),
  così gli stili hanno il verde attorno al piede. `rise` = quello della
  famiglia × `heightMul` dell'epoca (20..170 px); ombra della sagoma e bake
  comuni; misure in `docs/spec/rendering.md` (colori distinti 45,1 → 83,8 per
  sprite, chiamate 1.255 → 1.291, pixel invariati).
- **Palette** (`src/components/CityGame.tsx`): ogni famiglia mostra il tipo
  di base con il tasto rapido e, sotto, dieci pastiglie con l'anno dell'epoca
  (spente se non ancora inventate); l'icona è quella della famiglia.

## Numeri nostri
| Voce | Valore |
| --- | --- |
| Catalogo | 561 tipi: 51 famiglie + 510 stili |
| Codici | famiglie 7..72 · stili 110..619 · architetto 1000..1009 |
| Blob | versione 8 (tipi a 2 byte), lette anche le versioni 2..7 |
| Moltiplicatori costo | 0,6 · 0,75 · 0,9 · 1,05 · 1,25 · 1,5 · 1,85 · 2,3 · 2,85 · 3,5 |
| Moltiplicatori capacità | 0,6 · 0,75 · 0,9 · 1,1 · 1,4 · 1,8 · 2,3 · 2,9 · 3,6 · 4,5 |
| Moltiplicatori inquinamento | 1,3 · 1,2 · 1,1 · 1,0 · 0,95 · 0,85 · 0,7 · 0,5 · 0,35 · 0,25 |
| Moltiplicatori raggio | 0,8 · 0,85 · 0,9 · 1,0 · 1,05 · 1,1 · 1,2 · 1,25 · 1,3 · 1,4 |
| Anno stile | anno della famiglia + 12 × stile (famiglie senza anno: 1900 + 12 × stile) |
| Altezza | `rise` della famiglia × `heightMul` (0,72 … 1,62), tra 20 e 170 px |

## Casi limite
- Anno prima dell'invenzione: la posa è rifiutata con «Not invented yet
  (available in year)» (per esempio `police_3` nel 1900: 1936).
- Famiglia senza anno d'invenzione (polizia, scuola, parchi…): gli stili si
  inventano dal 1912 in poi (1900 + 12 × stile).
- Famiglie con nome composto (`small_park`, `large_park`, `park_pond`,
  `subway_rail`, `fusion_plant`, `tv_tower`, `sports_park`): il suffisso
  numerico resta l'unico stile; `subway_rail` da sola è stile 0.
- Salvataggi vecchi: blob v2–v7 (tipi a 1 byte) letti in `Uint16Array`; i
  codici delle famiglie e dell'architetto restano gli stessi.
- Prestazioni: 561 × 2 (giorno/notte) = 1.122 sprite possibili; il LRU della
  cache edifici (12M pixel) tiene 56 sprite; il bake di tutti i tipi costa
  168 ms una volta sola (canvas finto, 0,15 ms per sprite).

## Test
`tests/engine.test.ts`: «catalogo ×10: 561 tipi (51 famiglie e 10 stili
l'una), codici 110..619 e architetto dal 1000», «catalogo ×10: ogni stile ha
numeri e anno propri (costo, capacità, inquinamento, anno)», «catalogo ×10:
uno stile d'epoca si piazza, conta come la famiglia e rispetta l'anno»,
«catalogo ×10: l'inceneritore d'epoca brucia i rifiuti come la famiglia»,
«codec v8: il layer della metropolitana entra nel blob (bit 5), i blob v7
(tipi a 1 byte) restano letti»; con i casi esistenti «strutture: ogni
edificio del catalogo ha un codice unico», «bilancio: ogni edificio del
catalogo ha i suoi numeri in BALANCE», «bilancio: il catalogo legge costi,
uscite, raggi, capacità e anni da BALANCE».
`scenecheck.js`: «catalogo ×10: 561 tipi e uno sprite (giorno e notte) per
ogni stile d'epoca», «catalogo ×10: lo stile Futuro è più alto del
Fondamenta (stessa impronta)», «stili d'epoca: corpi e tetti con i volumi
(luce dal sole, facce in luce e in ombra, bordo nitido)».
