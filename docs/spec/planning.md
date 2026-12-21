# Pianificazione: zone, densità, valore del terreno e domanda

## R — Riferimento
Zone pp. 45-49; City Planning Dept pp. 97-101; Demand pp. 151-173;
Development pp. 174-195; Land Value pp. 197-213.

## Regole del manuale (riscritte con parole nostre)
- Zone **R/C/I** in tre densità (light/medium/dense): bassa si ferma alle
  villette (livello 2), media ai palazzi (livello 3), alta ai grattacieli
  (livello 4); l'industria si ferma alle fabbriche (livello 2) con densità
  bassa e media e arriva all'impianto (livello 3) solo con densità alta; la
  crescita richiede **energia, acqua e strada di accesso entro 3 tile**. Se la
  domanda d'acqua supera la capacità della rete, la crescita giornaliera si
  moltiplica per `waterFactor = min(1, capacità / domanda)` e popolazione e
  posti perdono la stessa quota (vedi `utilities.md`).
- Una zona senza servizi si **declassa** periodicamente (un livello ogni tanto):
  dopo `decayGraceDays` (24) giorni **consecutivi** senza corrente o acqua; con
  i servizi il contatore dei giorni torna a zero, così una perdita breve non
  toglie livelli (prima il declassamento partiva subito).
- **Primo edificio e valore del terreno**: il primo edificio (livello 0 → 1, il
  lotto piccolo) cresce con la domanda in ogni tile servito, di qualunque
  densità; oltre il primo livello (`thresholds.rci.density.fromLevel` 1) la
  densità media cresce solo dove il valore del quartiere è almeno 0,40 e l'alta
  solo da 0,50 in su (parchi, piazze e servizi alzano il valore; le zone a
  densità media e alta vogliono anche i tubi, WP-04). I livelli già costruiti
  alzano il valore del blocco (0,022 per tile), così il blocco cresce da solo
  dopo i primi edifici.
- **Land value** sale con parchi, servizi, centro città, monumenti, aliquote
  basse e spazio pulito; scende con inquinamento, traffico, rifiuti, business
  (casinò, prigione) e lontananza dal centro.
- **Edifici n×n** (anche dell'architetto): l'origine è il **tile sotto il
  cursore**, senza scatto a una griglia n×n; tutti i tile n×n devono essere
  vuoti e costruibili (niente acqua, roccia, neve, strade, rotte regionali),
  così un 2×2 entra anche negli angoli delle strade. L'anteprima mostra la
  maglia dei singoli tile (un rombo per tile) e il piazzamento usa la stessa
  origine: nessuno scatto di un tile vicino alle strade.
- **Domanda RCI**: residenziale cresce con i posti di lavoro liberi, commerciale
  con la popolazione e il turismo (aeroporto), industriale con sussidi e merci
  (porto, commercio regionale); le tasse la abbassano.
- **Zone speciali**: discarica, aeroporto e porto si disegnano trascinando un
  rettangolo (il rettangolo intero viene controllato prima di costruire):
  - **Landfill zone** (codice 60): minimo 2×2, 25 §/tile, strada accanto;
    capacità 1.500 unità per tile, prelievo 4 per tile al giorno, decomposizione
    0,2%; con rifiuti dentro non si demolisce né si de-zona; abbassa il valore
    del quartiere (NIMBY).
  - **Airport zone** (codice 61): minimo 5×3 (5 largo, 3 alto), 200 §/tile,
    strada accanto, inventato nel 1915; da alimentato (corrente e acqua su metà
    dei tile) dà 500 posti di lavoro, turismo (+0,05) e un po' di inquinamento.
  - **Seaport zone** (codice 62): minimo 6×2 (6 largo, 2 alto), 140 §/tile,
    strada accanto, linea di costa (acqua accanto) collegata al **bordo della
    mappa**; da alimentato dà 300 posti di lavoro, merci (+0,06) e inquina
    meno dell'aeroporto.
- **De-zone**: toglie una zona R/C/I o speciale senza toccare strada, reti o
  edifici (1 §/tile); una discarica con rifiuti resta bloccata.
- **NIMBY**: carcere, discariche, aeroporto, porto, inceneritore e
  termovalorizzatore abbassano il valore del terreno; il carcere e le zone
  speciali abbassano anche il valore del quartiere intorno (vedi `hea.md`).

## Numeri nostri (`BALANCE.zones`, `BALANCE.thresholds.rci`, `...landValue`)
| Voce | Valore |
| --- | --- |
| Costo zona | 10 § per tile |
| Zone speciali | discarica 25 §/tile (min 2×2), aeroporto 200 §/tile (min 5×3, 1915), porto 140 §/tile (min 6×2, costa e bordo mappa); manutenzione 2 / 12 / 10 §/tile al mese |
| Densità | primo edificio (livello 0 → 1) sempre con la domanda > 0,05; oltre il livello 1 (`density.fromLevel` 1) media solo con valore del quartiere ≥ 0,40, alta solo ≥ 0,50 |
| Valore del quartiere (`valueAt`, blocchi 8×8) | base 0,30 + parchi 0,24 (grandi 0,24; piccoli 0,16) + piazze 0,24 + giochi/zoo/marina/college 0,18 + monumenti 0,32 + servizi civici 0,07 − carcere 0,42 − centrali e reti 0,05 − **edifici inquinanti 0,16 × inquinamento (raggio max 6 blocchi: la centrale a carbone toglie 0,12)** + livelli delle zone (0,022 per livello, industria −0,014) − NIMBY; miscela `v × 0,72 + valore del terreno × 0,38` |
| Capacità R per livello | 0, 18, 42, 110, 240 |
| Capacità C per livello | 0, 12, 34, 95, 210 |
| Capacità I per livello | 0, 26, 85, 210 |
| Livelli massimi (`zoneLevelCap`) | R/C: 2 (bassa, villette), 3 (media, palazzi), 4 (alta, torri); I: 2 (bassa e media, fabbriche), 3 (alta, impianto) |
| Domanda R | `(0,42 + postiLiberi / max(80, lavoro × 0,6)) × diff − tasseR × 0,6 + sussidioEdilizia × 0,25` |
| Domanda C | `(0,34 + lavoro / 6000 + turismo) × diff − tasseC × 0,5 + sussidioCommercio × 0,25` |
| Domanda I | `(0,34 + rciI vicini × 0,004 + merci) × diff − tasseI × 0,5 + sussidioIndustria × 0,35` |
| Limiti domanda | R/C da −0,4 a 1, I da −0,3 a 1; sotto 0,05 la zona non cresce |
| Crescita al giorno | da 1 a 28 tentativi = `round(domanda × 16)` |
| Declassamento | dopo **24 giorni consecutivi** senza corrente o acqua (`decayGraceDays`), poi ogni 5 giorni 25% di probabilità (un livello per volta; prima partiva subito) |
| Turismo/merci | +0,05 per aeroporto (max 0,25), +0,06 per porto (max 0,25) |
| Valore del terreno | base 0,28 + parchi (max 0,22, 0,025 l'uno; ponderati: parco piccolo 0,5, grande 1,6, fontana/stagno 0,4, parco giochi 0,6, zoo 1,3, parco sportivo 1,1, marina 0,6; ordinanza 17: bonus × (1 + 0,50 × knob 17 / 100)) + reti (0,16) − inquinamento 0,45 − traffico 0,12 + turismo 0,1 + (1 − tasse) 0,05 + centro del lotto (fino a 0,16 entro 160 tile) + cultura − rifiuti 0,4 − business 0,03 + aura 0,12 + clean 0,07 + ordinanza 14 (Land Elasticity: + 0,08 × knob 14 / 100) − NIMBY (carcere 0,02, discarica 0,025, aeroporto 0,02, porto 0,015, termovalorizzatore 0,02, inceneritore 0,015); aura, clean e cultura usano le coperture di parchi (knob 8) e istruzione (knob 7) moltiplicate per `k(knob)` |

La domanda mostrata in barra (`City.rci[0]`) usa `max(60, lavoro × 0,8)` al
posto di `max(80, lavoro × 0,6)`. `stats.rci` copia `City.rci` a ogni giorno
(anche nel salvataggio) e i testi dell'advisor la mostrano in percentuale
(`rciPercent` in `src/game/advisor.ts`: 0,12 → 12); la domanda residenziale
forte parte da 0,6.

## Casi limite
- Fondi insufficienti: zona o zona speciale rifiutata con «Insufficient
  funds (N)»; il trascinamento posa solo i tile che il tesoro copre.
- Zona su acqua/roccia: rifiutata («You cannot build on water or rock»).
- Zona su strada/cavo/tubo/edificio: rifiutata; l'edificio sostituisce la zona
  e azzera i livelli.
- Zona senza energia **o** senza acqua: capacità ridotta (0,12 e 0,15) e
  declassamento (dopo 24 giorni consecutivi senza servizi: sonda, blocco di 44
  zone R ad alta densità con 132 livelli, tolta la centrale → 132 per 25 giorni,
  poi 11 al giorno 123). Acqua corta (domanda sopra la capacità): popolazione, posti
  e crescita giornaliera × `waterFactor` e `watered` ridotto (9 isolati con una
  torre: popolazione 6.048 → 3.241, `watered` 54%; con quattro torri torna
  6.048 e 100%).
- Terreno libero (`emptyLand`): un tile che prende una zona, un edificio o uno
  stagno esce dall'elenco e de-zone, ruspa e drenaggio ce lo rimettono;
  l'elenco resta sempre pari ai tile di tipo 0 senza acqua, fiume o roccia
  (anche dopo ricarica e `rebuild`).
- Domanda negativa: nessuna crescita, la domanda scende fino al minimo.
- RCI: il valore iniziale è 0,1 / 0 / 0 (scala −0,4..1) e `stats.rci` segue
  `City.rci` a ogni giorno (giorno 1: 0,12 / 0,09 / 0,09), anche dopo
  salvataggio e caricamento.
- Zona di densità alta: il livello arriva a 4 (R/C, torri) o 3 (I, impianto)
  solo con densità 2; bassa e media si fermano un livello prima (R/C 2 e 3;
  I 2 e 2) e la guardia di crescita non supera mai `zoneLevelCap`.
- Valore del terreno, aura, clean, approvazione: sempre tra 0 e 1, poi ×100.
- Centrale a carbone (edifici inquinanti): la penalità locale del valore del
  quartiere è 0,16 × inquinamento e si ferma a 6 blocchi (48 tile); toglie al
  massimo 0,12 (0,074 dopo la miscela) e il valore del quartiere vicino resta
  sopra 0,40 (densità media), mentre la densità alta resta sopra 0,50 solo con
  parchi o servizi (senza parchi un fazzoletto di 6 zone alte dà `valueAt`
  0,492 e resta al livello 1; con un parco nel blocco arriva al livello 4).
- Primo edificio: un tile servito (corrente, acqua, strada entro 3 tile) di
  qualunque densità passa da livello 0 a 1 con la domanda > 0,05; senza
  corrente, acqua, tubi (per media e alta) o con la domanda spenta (tasse R al
  100%) resta a 0 (sonda: 6 zone alte accanto alla centrale senza parco →
  1/1 in 90 giorni, popolazione 108; con il parco → livello 4, popolazione
  1.440; senza tubi o senza corrente → 0).
- Lotti già disegnati dalla regione: la misura del lotto non si sceglie.
  Un lotto senza tile edificabili (tutta acqua, roccia o neve) riceve l'isola
  tonda del passo Terrain (`hasBuildableTile` falso → `generateCityTerrain`):
  lì si costruiscono strade, zone, centrali e servizi.

## Test
`tests/engine.test.ts`: «la città cresce (popolazione > 1500)», «RCI entro i
limiti», «zone: crescono anche le file dietro la strada (fino a 3 tile)»,
«valore quartiere: un parco alza il valore vicino ma non lontano», «RCI: la
griglia distingue residenziale, commerciale e industriale», «RCI: i valori delle
tre aree restano dentro il totale», «lotti: le case residenziali di livello 1
coprono al massimo 1×2 o 2×1», «regione: i lotti coprono tutto 64×64 senza
sovrapposizioni», «lotti: un lotto tutto d'acqua riceve un'isola edificabile
al centro (rigenerazione)» (e «lotti: sull'isola si costruiscono strada, zona,
centrale e acqua e la città cresce»), «città: la difficoltà decide fondi,
domanda e approvazione»,
«bilancio: le zone hanno costo e capacità per livello crescenti», «bilancio:
soglie di RCI, valore del terreno, aura e approvazione sono sensate»,
«impronta: niente griglia n×n, l'origine è il tile del cursore anche se
dispari» (e i casi «impronta: l'inceneritore è 3×3 e l'origine è il tile sotto
il cursore», «impronta: anche l'edificio dell'architetto mostra origine e
misura»).
In WP-05 si aggiungono: «discarica a zona: 3×3 (minimo 2×2), capacità 1.500 per
tile, blocco ruspa e de-zone con rifiuti», «aeroporto a zona: minimo 5×3, strada
accanto, inventato nel 1915; da acceso dà 500 posti e più domanda C», «porto a
zona: minimo 6×2, strada e linea di costa; da acceso dà più domanda
industriale», «densità: il primo edificio cresce con la domanda anche senza
parco; il blocco sale fino alle torri» (primo giorno livello 1 e valore 0,438 <
0,50; 30 giorni: livello 4; con il controllo che nessuna zona superi
`zoneLevelCap`), «densità: il primo edificio cresce con la domanda anche senza
valore; le torri solo col parco» (6 zone alte accanto alla centrale: 1/1 in 90
giorni, valore 0,492, popolazione 108; tasse R al 100%, senza tubi o senza
corrente: 0; con il parco: livello 4, popolazione 1.440) e «densità: con un
parco nel blocco le torri arrivano fino al tetto della densità alta», «densità:
con la centrale a carbone le zone a densità media crescono (valore ≥ 0,40)»
(valore vicino 0,432) e «densità: la centrale a carbone non toglie più di 6
blocchi di valore (penalità locale 0,12)» (senza zone: valore vicino 0,279 e
lontano 0,353, differenza 0,074 ≤ 0,12), «zone: livello massimo per densità (R/C 2, 3, 4; I 2, 2, 3)» e
«settore industriale: la densità alta arriva al livello 3 (impianto, capacità
210)», «NIMBY e regali: il carcere abbassa il valore del
terreno…», «de-zone: toglie la zona senza toccare strada e tubo», «salvataggio:
la discarica a zona resta nel blob e con i rifiuti nello stato»; in
`scenecheck.js`: «discarica a zona», «aeroporto a zona», «porto a zona» e
«anteprima zona speciale».
In punto 9 (terza tornata gameplay): «zone: l'elenco del terreno libero resta
pari ai tile liberi (zona ed edificio tolgono il tile)».
In quarta tornata: «acqua: la domanda oltre la capacità riduce popolazione e
copertura annaffiata» (popolazione 3.241 e `watered` 54% con una torre, 6.048 e
100% con quattro), «acqua: con capacità sufficiente la popolazione non cambia»
(quattro e cinque torri: 6.048 e 9.171 posti) e «acqua: il ticker segnala la
fornitura corta»; «RCI: il valore iniziale è 0,1 / 0 / 0 (scala −0,4..1)»,
«RCI: `stats.rci` segue `city.rci` ogni giorno e dopo il salvataggio» e
«advisor: i testi dicono la domanda RCI in percentuale e la soglia 0,6».


Il banco del gameplay in quarta tornata (`tests/engine.test.ts`): «gameplay:
una città nuova con strade, zone, centrale, acqua, rifiuti e servizi cresce e
resta coerente» (dopo 180 giorni popolazione 1.176, livelli 2, `stats.rci`
uguale a `city.rci`, bilancio in attivo), «gameplay: densità media e alta,
ordinanze e bilancio sotto controllo» (livello 3 con densità media, livello 4
con densità alta e due parchi grandi; 19 ordinanze a 100% contro 0%: valore 90
contro 63, posti 1.714 contro 1.666) e «gameplay: città di partenza su lotti
veri» (48 città di partenza su 12 lotti, `missing` vuoto; 10 lotti su 12
crescono in 120 giorni con Town grid).
