# Building Architect Plus, edifici personalizzati e sostituzione

## R — Riferimento
Building Architect Plus pp. 127-154 (tutorial pp. 129-138, reference
pp. 139-154); Building Replacement pp. 72-84.

## Regole del manuale (riscritte con parole nostre)
- **Editor a blocchi** (WP-08): 3 piani di edit, 14 tipi di blocco × 4
  rotazioni, strumenti Single/Line/Plane, Paint (riempi/pennello), Detail
  (decal), Props, copia/incolla/ruota/elimina/undo, File (nuovo progetto,
  salva, carica, render nella lista edifici).
- **Sostituzione** (WP-08): sostituzione singola o multipla, stesso tile size
  (un progetto 4×4 sostituisce solo edifici 4×4), Revert, Peek-a-boo, lista
  attiva scelta in City Options.
- **Condivisione**: codice `M3K1-B-…` con nome architetto e descrizione.

## Cosa c'è oggi (`src/game/city.ts`, `buildingTypes.ts`, `CityGame.tsx`)
- `CustomBuilding` / `customBuildingType`: progetto con nome (2–30), misura
  1–3, altezza 28–130 px, colori `#rrggbb`, costo 0–100.000 §, manutenzione
  0–2.000, posti 0–1.000, energia e acqua −500…1.000 (positive producono),
  inquinamento 0–0,9, flag monumento; massimo 10 progetti (`MAX_CUSTOM`),
  indici 0–9, codici `CUSTOM_CODE_BASE + id` = 100–109.
- `placeCustomBuilding` / `canPlaceCustomBuilding`: griglia agganciata alla
  misura, tile vuoti, no acqua/roccia, limite 10 monumenti, costo scalato dai
  fondi; `removeCustomBuilding` rifiuta se ci sono edifici in città.
- Simulazione e rendering: posti di lavoro, manutenzione, consumo/produzione
  di energia e acqua, inquinamento, aura e valore (monumento), sprite
  procedurale in `sprites.ts`/`iso.ts`, salvataggio nel blob (`types`) e nello
  stato (`customBuildings`), condivisione/import con `encodeBuildingShare`/
  `decodeShare`.
- `CityGame.tsx`: pannello 🏗️ Architect per creare, elencare, piazzare (con
  anteprima dell'impronta), rimuovere e condividere; il codice si incolla in
  “Community share codes”.

## Numeri nostri
- Costo e manutenzione del progetto: quelli del progetto (vedi sopra), non
  moltiplicatori; l'edificio costruito segue `StructureBalance` del progetto
  per energia, acqua, posti, inquinamento, raggio (24, o 60 se monumento).
- Invenzione: nessun anno (i progetti sono sempre disponibili).
- `clean`, `aura`, `landValue`: il monumento conta come `customLandmarks`
  (+0,03 a valore e aura), il resto come edificio del catalogo.

## Casi limite
- Nome < 2 o > 30 caratteri: rifiutato con messaggio.
- 11º progetto: rifiutato («At most 10 custom buildings»).
- Piazzamento su tile occupati/acqua/roccia o fuori dai limiti: rifiutato.
- Rimozione con edifici in città: rifiutata finché non si demoliscono.
- Codice di condivisione non valido: rifiutato da `decodeShare`.
- Sostituzione per tile size, editor a blocchi a 3 piani, paint/decal/props,
  peek-a-boo, revert e lista attiva: WP-08.

## Test
`tests/engine.test.ts`: «architetto: progetto salvato con valori validi»,
«architetto: nome troppo corto rifiutato», «architetto: massimo 10 progetti e
valori corretti», «architetto: edificio piazzato e registrato nella
simulazione», «architetto: l'edificio personalizzato entra nei dati della
città», «architetto: progetto ed edificio restano dopo il salvataggio»,
«architetto: non si elimina un progetto con edifici in città», «architetto:
dopo la ruspa il progetto si può eliminare», «impronta: anche l'edificio
dell'architetto mostra origine e misura», «comunità: codice edificio codifica e
decodifica», «comunità: un edificio condiviso si importa in un'altra città».
