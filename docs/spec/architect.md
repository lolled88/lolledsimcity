# Building Architect Plus, edifici personalizzati e sostituzione

## R — Riferimento
Building Architect Plus pp. 127-154 (tutorial pp. 129-138, reference
pp. 139-154); Building Replacement pp. 72-84.

## Regole del manuale (riscritte con parole nostre)
- **Editor a blocchi** (WP-08): 3 piani di edit (Bottom, Left, Right), 14
  tipi di blocco × 4 rotazioni, strumenti Single/Line/Plane, Paint
  (riempi/pennello), Detail (decal), Props, copia/incolla/ruota/elimina/undo,
  File (nuovo progetto, salva, carica, render nella lista edifici).
- **Sostituzione** (WP-08): sostituzione singola o multipla, stesso tile size
  (un progetto 4×4 sostituisce solo edifici 4×4), Revert, Peek-a-boo, lista
  attiva scelta in City Options.
- **Condivisione**: codice `M3K1-B2-…` con progetto a blocchi, `M3K1-B-…`
  per i progetti semplici, `M3K1-S-…` per gli scenari.

## Cosa c'è oggi (`src/game/design.ts`, `city.ts`, `sprites.ts`, `Architect.tsx`)
- `BuildingDesign` (`design.ts`): footprint 1..4 tile, fino a 6 livelli
  (`DESIGN_MAX_LEVELS`), 3 piani (`DESIGN_PLANES`: bottom, left, right),
  blocchi `{ p, r, c, l, m, rot }` (materiale `m` 0..13, rotazione 0..3),
  decal `{ p, r, c, l, d, rot }` (6 tipi `DESIGN_DECALS`: windows, door,
  awning, sign, vent, frame), props `{ r, c, k, rot }` (5 tipi `DESIGN_PROPS`:
  tree, lamp, bench, car, flag); tetti `DESIGN_MAX_BLOCKS` 192, decal 48,
  props 16; `cleanDesign` ripara valori rotti e rimuove le celle doppie;
  `withBlock`, `withBlockLine`, `paintBlocks`, `withDecal`, `withProp`,
  `rotateDesign`, `resizeDesign`, `designKey`, `designLevelsUsed`,
  `designMainMaterial`, `blockAt`, `cloneDesign`, `emptyDesign`.
- `CustomBuilding` (`city.ts`): campi di prima (nome 2–30, altezza 28–130 px,
  colori `#rrggbb`, costo 0–100.000 §, manutenzione 0–2.000, posti 0–1.000,
  energia e acqua −500…1.000, inquinamento 0–0,9, monumento) più `architect`
  (max 30), `desc` (max 120) e `design`; un progetto **con** design può
  essere 1..4 tile, **senza** design resta 1..3; con design i colori seguono
  il materiale più usato. `addCustomBuilding`, `replaceCustomBuilding`
  (stesso id, usato da Load + Save), `removeCustomBuilding` (rifiuta con
  edifici in città e pulisce sostituzioni e lista attiva), massimo 10
  progetti (`MAX_CUSTOM`), codici `CUSTOM_CODE_BASE + id` = 100..109.
- `City.replacements` (`Map<tipo, id>`), `City.activeCustom` (`null` = tutti
  attivi): `replacementFor`, `replaceBuilding(key, id | null)`,
  `revertReplacement`, `replaceAllOfSize`, `revertAllReplacements`,
  `setActiveCustom`, `activateAllCustom`, `customActive`; una sostituzione
  vale solo con progetto esistente, attivo e della **stessa misura**
  (`A 4×4 design replaces only 4×4 buildings`), altrimenti viene rifiutata o
  scartata al caricamento. La sostituzione cambia solo l'aspetto: capacità,
  posti, energia, acqua e inquinamento restano quelli dell'edificio
  originale. `queryDetails().building.replacement` riporta il progetto.
- `sprites.ts`: `getDesignSprite(design, color, accent, height, size,
  variant)` disegna i blocchi come scatole isometriche con il materiale
  scelto (rot 0 pieno, 1 a fasce, 2 a strisce verticali, 3 a cornice),
  i decal sulle pareti e i props a terra; senza blocchi disegna la torre
  semplice del progetto; cache separata (`designCache`, svuotata oltre 80
  voci). `iso.ts`: `customSprite` sceglie il design o lo sprite semplice,
  `drawScene(..., peekReplacements)` ignora le sostituzioni per Peek-a-boo,
  la costruzione usa colori e altezza del progetto.
- `Architect.tsx`: editor con anteprima 2.5D (canvas), piani Bottom/Left/Right,
  livelli 1–6, strumenti Single / Line / Plane / Paint / Detail / Props /
  Erase, palette dei 14 materiali × 4 rotazioni, riempi o pennello, decal e
  props, Undo (30 passi), Rotate 90°, Copy/Paste, New, Load, Save, Save as
  new, Copy design code; lista dei progetti salvati con Edit, Copy, Place e
  Remove. `CityGame.tsx`: modale 🏗️ Architect con `<Architect>` e codici di
  condivisione; finestra **Replace** dalla Query (progetti della stessa
  misura, Replace, All n×n, Revert, Peek-a-boo); sezione **User-Made
  Buildings** in City Options (lista attiva, Use all); riga `Replaced by:
  nome (#id)` nella Query; import che porta anche `design`, `architect` e
  `desc`.
- Piazzamento: l'edificio dell'architetto si posa con l'origine sul tile sotto
  il cursore (come gli edifici del catalogo, niente scatto a una griglia n×n) e
  mostra fantasma e impronta n×n con la maglia dei singoli tile (vedi
  `rendering.md`).
- Persistenza: `CityState.customBuildings` (con `design` ripulito da
  `cleanDesign`, misura max 4 con design), `replacements`,
  `activeCustom` (`null`/assente = tutti attivi); versione 8 (aggiunti `arcoGift` e `fusionGift`).

## Numeri nostri
- 14 materiali (brick, stone, concrete, glass, steel, wood, plaster, tile,
  metal, marble, sandstone, slate, terracotta, modern), 4 rotazioni, 3 piani,
  6 livelli, 6 decal, 5 props; limiti 192 blocchi, 48 decal, 16 props,
  4 tile di footprint; massimo 10 progetti.
- Costo e manutenzione del progetto: quelli del progetto, non moltiplicatori;
  l'edificio costruito segue `StructureBalance` del progetto per energia,
  acqua, posti, inquinamento, raggio (24, o 60 se monumento).
- Invenzione: nessun anno (i progetti sono sempre disponibili).
- `clean`, `aura`, `landValue`: il monumento conta come `customLandmarks`
  (+0,03 a valore e aura), il resto come edificio del catalogo.

## Casi limite
- Nome < 2 o > 30 caratteri: rifiutato con messaggio.
- 11º progetto: rifiutato («At most 10 custom buildings»).
- `replaceCustomBuilding` con id inesistente: rifiutato; se cambia la misura
  le sostituzioni con la vecchia misura vengono tolte.
- Piazzamento su tile occupati/acqua/roccia o fuori dai limiti: rifiutato.
- Rimozione con edifici in città: rifiutata finché non si demoliscono;
  toglie anche sostituzioni e lista attiva del progetto.
- Sostituzione con misura diversa: rifiutata («A 4×4 design replaces only
  4×4 buildings»); con progetto non attivo: «Design is not in the active
  user-made buildings list»; al caricamento una sostituzione con misura
  sbagliata o progetto mancante viene scartata.
- Lista attiva vuota (`[]`): nessun progetto attivo; `null` (o campo assente
  nei salvataggi vecchi): tutti attivi. Il pulsante Use all riporta a `null`.
- `design` con valori fuori scala: `cleanDesign` riporta tutto nei limiti e
  toglie le celle doppie; un progetto senza blocchi si disegna come torre
  semplice.
- Codice di condivisione non valido: rifiutato da `decodeShare`; `M3K1-B2-`
  senza design valido resta un progetto semplice.

## Test
`tests/engine.test.ts`: «architetto a blocchi: modello con 3 piani, 6 livelli,
14 materiali × 4 rotazioni, decal, props, undo e rotazione», «architetto a
blocchi: progetto 4×4 con design, colori dal materiale, architetto e
descrizione; senza design resta 1..3», «architetto a blocchi: Load + Save
sovrascrive il progetto con lo stesso id», «architetto a blocchi: l'edificio
4×4 si piazza con la sua impronta e entra nella simulazione», «comunità:
codice M3K1-B2-… porta il progetto a blocchi; il vecchio M3K1-B-… resta
leggibile», «sostituzione: progetto della stessa misura, Replace/Revert, All
n×n e lista attiva "User-Made Buildings"», «salvataggio: progetto a blocchi,
architetto, lista attiva e sostituzioni restano dopo il reload»; più i test
esistenti dell'architetto e dei codici di condivisione.
`scenecheck.js`: «architetto a blocchi: blocchi con materiale e rotazione,
decal (porta, insegna, finestre) e props (albero, lampione)», «architetto a
blocchi: senza blocchi si disegna la torre semplice del progetto»,
«sostituzione: il progetto 3×3 si disegna al posto dell'ospedale, Peek-a-boo
rimette l'originale».
`tests/e2e.mjs`: «Building Architect Plus: progetto a blocchi, lista attiva e
sostituzione restano nel salvataggio».
