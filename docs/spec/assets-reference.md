# Riferimento delle grafiche estratte da SimCity 3000 / Unlimited

> **Documento di studio (Fase 0 del piano grafiche).** Gli asset originali sono materiale
> di riferimento locale, fuori dal repository: qui ci sono solo conteggi, dimensioni e
> palette approssimate (valori medi e colori più frequenti), nessuna immagine copiata.
> SimCity 3000 / Unlimited è proprietà di EA/Maxis; il rendering di Metropolis 3000 resta
> procedurale e originale (vedi `docs/piano-grafiche-estratte.md`).

## Come è fatto il manifest

- Voci totali: **66,337** — sprite 63,931, immagini 2,387, `.bld` 19.
- Archivi sorgente: 591 · errori di estrazione: 0 · file mancanti: 0.
- Ogni voce ha: `archive`, `kind`, `group`, `instance`, `rtype`, `width`, `height`, `color`, `compression`, `file`, `bytes`.
- Formati colore: `rgb565` 62,702, `alpha8` 1,139, `rgb555` 90.
- Compressione (sprite): `refpack` 63,931.

## Archivi sprite

Per ogni archivio: numero di sprite, set (blocchi di istanze con lo stesso prefisso), struttura
dei set, misure min/max, byte medi e palette dominante (campione di sprite, colori con alpha ≥ 128).

| Archivio | Sprite | Set | Struttura dei set | Larghezza min–max | Altezza min–max | Byte medi | Colori dominanti |
| --- | ---: | ---: | --- | --- | --- | ---: | --- |
| Residential (`00000002_Residential.DAT`) | 1,360 | 85 | 85× 16 = 4 zoom × 4 rotazioni | 8–256 | 5–348 | 4,984 | #705050 6%, #707090 5% |
| Commercial (`00000003_Commercial.DAT`) | 1,904 | 62 | 55× 16 = 4 zoom × 4 rotazioni, 7× altro | 4–256 | 4–708 | 5,282 | #909090 11%, #b0b0b0 8% |
| Industrial (`00000004_Industrial.DAT`) | 2,320 | 66 | 59× 16 = 4 zoom × 4 rotazioni, 7× altro | 4–320 | 4–314 | 4,480 | #303030 11%, #505050 8% |
| Roads (`00000005_Roads.DAT`) | 6,676 | 291 | 247× 20 = 5 zoom × 4 rotazioni, 43× altro, 1× 16 = 4 zoom × 4 rotazioni | 4–128 | 2–460 | 2,415 | #707070 23%, #909090 16% |
| Vehicles (`00000006_Vehicles.DAT`) | 9,504 | 57 | 54× animazione, 3× altro | 4–128 | 3–86 | 972 | #905050 7%, #505050 4% |
| People (`00000007_People.DAT`) | 5,120 | 46 | 46× pedoni (16 per frame) | 4–40 | 3–31 | 323 | #505050 5%, #505030 4% |
| Other (`00000008_Other.DAT`) | 9,156 | 146 | 131× 16 = 4 zoom × 4 rotazioni, 14× altro, 1× 20 = 5 zoom × 4 rotazioni | 4–384 | 4–396 | 3,782 | #909090 8%, #707070 6% |
| Landscape (`00000009_Landscape.DAT`) | 580 | 29 | 27× 20 = 5 zoom × 4 rotazioni, 2× altro | 4–128 | 3–175 | 2,816 | #505050 10%, #709070 8% |
| Landmarks (`0000000A_Landmarks.DAT`) | 1,280 | 80 | 80× 16 = 4 zoom × 4 rotazioni | 8–320 | 11–715 | 20,041 | #303030 16%, #503030 8% |
| Utilities (`0000000B_Utilities.DAT`) | 2,744 | 100 | 62× 20 = 5 zoom × 4 rotazioni, 30× altro, 8× 16 = 4 zoom × 4 rotazioni | 4–256 | 1–379 | 3,984 | #707070 18%, #505050 10% |
| Smoke (`00000010_Smoke.DAT`) | 230 | 1 | 1× altro | 7–117 | 11–183 | 1,592 | #909090 30%, #b0b0b0 30% |
| CityObjects (`00000014_CityObjects.DAT`) | 152 | 9 | 5× 16 = 4 zoom × 4 rotazioni, 4× altro | 4–320 | 4–169 | 1,980 | #7090b0 42%, #90b0d0 13% |
| Boats (`00000015_Boats.DAT`) | 2,448 | 9 | 7× animazione, 2× altro | 8–404 | 14–269 | 6,840 | #3070b0 7%, #70b0d0 6% |
| EffectSprites (`EffectSprites.dat`) | 573 | 3 | 3× altro | 4–2005 | 2–555 | 15,766 | #b0b0b0 27%, #909090 20% |

`FireSprites` non compare tra gli archivi di questa estrazione (archivi con «fire»: nessuno);
gli effetti di fumo e fuoco sono in `00000010_Smoke.DAT` e `EffectSprites.dat` (vedi la sezione Effetti).

### Altri archivi sprite

| Archivio | Sprite | Set | Struttura | Larghezza max | Byte medi |
| --- | ---: | ---: | --- | ---: | ---: |
| `54AACF44_Holiday.DAT` | 8,656 | 18 | 18× altro | 320 | 4,543 |
| `MBE_0015.dat` | 3,392 | 155 | 133× 16, 20× altro, 2× anim | 320 | 9,401 |
| `BST_0004.dat` | 2,760 | 53 | 27× altro, 19× 16, 7× anim | 320 | 5,703 |
| `Flora_North West.dat` | 540 | 27 | 22× 20, 5× altro | 128 | 4,328 |
| `Flora_Desert.dat` | 540 | 27 | 26× 20, 1× altro | 108 | 1,392 |
| `BlackForest.dat` | 540 | 27 | 23× 20, 4× altro | 104 | 2,015 |
| `552D8025_Landmarks_2.DAT` | 512 | 32 | 32× 16 | 320 | 13,610 |
| `Flora_Jungle.dat` | 480 | 24 | 20× 20, 4× altro | 128 | 2,645 |
| `1000484E_nu18510.DAT` | 290 | 1 | 1× altro | 128 | 2,031 |
| `10004850_DS18512.DAT` | 290 | 1 | 1× altro | 80 | 1,175 |
| `disaster_SPACEJUNK.dat` | 280 | 10 | 10× altro | 7488 | 37,108 |
| `1000484F_DS18511.DAT` | 270 | 1 | 1× altro | 48 | 463 |
| `BAT.DAT` | 240 | 3 | 2× 16, 1× altro | 256 | 8,618 |
| `54DA2E59_HolidayF.DAT` | 240 | 3 | 3× altro | 64 | 1,308 |
| `654FCB99_CityObjects_2.DAT` | 208 | 5 | 3× 16, 1× anim, 1× altro | 320 | 4,726 |
| `10004856_LO18518.DAT` | 180 | 1 | 1× anim | 588 | 17,381 |
| `disaster_WHIRLPOOL.dat` | 95 | 13 | 13× altro | 4224 | 24,788 |
| `10004854_GY18516.DAT` | 90 | 1 | 1× altro | 124 | 1,606 |
| altri 5 archivi | 281 | 31 | misto | 5136 | — |

## Struttura dei set: zoom, rotazioni e frame

I set di edifici e oggetti hanno 16 sprite: **4 livelli di zoom** (×2 di dimensione a ogni
passo, fino alla tile di 64×32 px allo zoom 1) per **4 rotazioni** (viste). I tasselli di
strade e paesaggio hanno 20 sprite: **5 livelli di zoom** (dal più piccolo 8×4 fino a 128 px
di larghezza) per **4 rotazioni**. I veicoli e le barche hanno 3 livelli di zoom × 4 rotazioni
× 12 frame (144 sprite), i pedoni 2 zoom × 8 direzioni × N frame (16 per frame).
Le altre animazioni (Commercial e Industrial, 7 set ciascuno, e Other) non seguono uno
schema fisso e restano in «animazioni / altro».

| Archivio | Set 16 (4 zoom × 4 rotazioni) | Set 20 (5 zoom × 4 rotazioni) | Animazioni / altro | Tipo di contenuto |
| --- | ---: | ---: | ---: | --- |
| `00000002_Residential.DAT` | 85 | 0 | 0 | edifici residenziali |
| `00000003_Commercial.DAT` | 55 | 0 | 7 | edifici commerciali |
| `00000004_Industrial.DAT` | 59 | 0 | 7 | edifici industriali |
| `00000005_Roads.DAT` | 1 | 247 | 43 | strade e incroci (tasselli) |
| `00000006_Vehicles.DAT` | 0 | 0 | 57 | veicoli animati (3 zoom × 4 rotazioni × frame) |
| `00000007_People.DAT` | 0 | 0 | 46 | pedoni animati (8 direzioni × 2 zoom × frame) |
| `00000008_Other.DAT` | 131 | 1 | 14 | oggetti vari e servizi |
| `00000009_Landscape.DAT` | 0 | 27 | 2 | alberi, rocce, acqua (tasselli) |
| `0000000A_Landmarks.DAT` | 80 | 0 | 0 | monumenti (Specials) |
| `0000000B_Utilities.DAT` | 8 | 62 | 30 | reti e impianti (tasselli e edifici) |
| `00000010_Smoke.DAT` | 0 | 0 | 1 | fumo (frame × zoom × colore/maschera) |
| `00000014_CityObjects.DAT` | 5 | 0 | 4 | oggetti della città |
| `00000015_Boats.DAT` | 0 | 0 | 9 | barche animate |
| `EffectSprites.dat` | 0 | 0 | 3 | effetti speciali (ladder di zoom) |

## Edifici di zona e servizi civici

Il manifest non riporta i nomi né i livelli 1–4 delle zone: ogni set è un edificio e la
dimensione del lotto si stima dalla larghezza dello sprite allo zoom massimo (lato =
larghezza / 32, arrotondato: è la somma dei due lati del rombo isometrico, con `tile` 64×32 px
allo zoom 1; qualche set ha larghezze non multiple di 32, es. 52 px). Le altezze sono
classificate in terzili dal rapporto altezza/larghezza.

| Archivio | Set edificio (16) | Lotto stimato (set) | h/w mediana | h/w p10–p90 | Classi di altezza (bassa / media / alta) |
| --- | ---: | --- | ---: | --- | --- |
| `00000002_Residential.DAT` | 85 | 1×1, 2×2, 3×3, 4×4 | 0.78 | 0.58–1.32 | 30 / 25 / 30 |
| `00000003_Commercial.DAT` | 55 | 3×3, 1×1, 2×2, 4×4 | 0.88 | 0.52–2.26 | 19 / 17 / 19 |
| `00000004_Industrial.DAT` | 59 | 1×1, 2×2, 3×3, 4×4 | 0.70 | 0.52–1.33 | 20 / 19 / 20 |
| `0000000A_Landmarks.DAT` | 80 | 5×5, 3×3, 4×4, 2×2, 1×1 | 0.79 | 0.55–2.14 | 27 / 26 / 27 |
| `0000000B_Utilities.DAT` | 8 | 4×4, 1×1 | 0.94 | 0.72–1.38 | 3 / 2 / 3 |
| `00000014_CityObjects.DAT` | 5 | 1×1, 2×2, 3×3, 4×4, 5×5 | 0.55 | 0.53–0.64 | 2 / 1 / 2 |
| `00000008_Other.DAT` | 131 | 1×1, 3×3, 2×2, 4×4, 5×5 | 0.70 | 0.52–0.98 | 46 / 32 / 53 |

### Lotti stimati in dettaglio

| Archivio | 1×1 | 1×2 o 2×1 | 2×2 | 2×3 o 3×2 | 3×3 | 4×4 | 5×5 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `00000002_Residential.DAT` | 48 | — | 21 | — | 14 | 2 | — |
| `00000003_Commercial.DAT` | 18 | — | 13 | — | 19 | 5 | — |
| `00000004_Industrial.DAT` | 29 | — | 13 | — | 12 | 5 | — |
| `0000000A_Landmarks.DAT` | 1 | — | 4 | — | 8 | 7 | 60 |
| `0000000B_Utilities.DAT` | 2 | — | — | — | — | 6 | — |
| `00000014_CityObjects.DAT` | 1 | — | 1 | — | 1 | 1 | 1 |
| `00000008_Other.DAT` | 63 | — | 23 | — | 24 | 11 | 10 |

## Dimensioni isometriche ricorrenti

| Larghezza (px) | ≤7 | 8–15 | 16–31 | 32–63 | 64–127 | 128–255 | ≥256 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Sprite | 2,237 | 14,872 | 16,541 | 14,278 | 9,873 | 4,526 | 1,604 |

Larghezze esatte più frequenti: 8 px ×9,359, 16 px ×7,356, 12 px ×5,450, 32 px ×5,094, 64 px ×3,800, 24 px ×3,659, 20 px ×3,301, 4 px ×2,183, 28 px ×2,159, 48 px ×1,987.
Altezze esatte più frequenti: 8 px ×3,769, 12 px ×2,906, 16 px ×2,436, 20 px ×2,094, 9 px ×2,019, 10 px ×1,610, 7 px ×1,581, 17 px ×1,572.

Edifici (set 16), larghezza allo zoom massimo: 52 px ×4, 64 px ×158, 128 px ×75, 192 px ×77, 196 px ×1, 256 px ×37, 320 px ×71.
Rapporto altezza/larghezza degli edifici: p10 0.53, mediana 0.75, p90 1.49.
Tasselli strade (set 20, n=247): h/w mediana 1.00 (p10 0.50, p90 1.17).
Tasselli paesaggio (set 20, n=27): h/w mediana 1.01 (p10 0.77, p90 1.41).

## Colori ricorrenti (palette approssimate)

Valori medi e colori più frequenti (quantizzati a 8 livelli per canale, pixel con alpha ≥ 128):
non sono copie pixel-per-pixel, solo indicazioni di tono e luminosità.

| Famiglia | Media | RGB medio | Colori più frequenti | Pixel campionati |
| --- | --- | --- | --- | ---: |
| Asphalt (`ASPHALT4.TGA`) | #8f8a85 | `rgb(143,138,133)` | #909090 82%, #909070 15%, #907070 2% | 16,384 px |
| Grass (`GRASS.TGA`) | #729955 | `rgb(114,153,85)` | #709050 48%, #70b050 14%, #70b070 8% | 16,384 px |
| Dry grass (`yellow grass.TGA`) | #918f68 | `rgb(145,143,104)` | #909070 83%, #909050 10%, #b09070 3% | 16,384 px |
| Water (`WATER.TGA`) | #0895a9 | `rgb(8,149,169)` | #1090b0 53%, #10b0b0 24%, #109090 10% | 4,096 px |
| Dirt (`DIRT.TGA`) | #6c5449 | `rgb(108,84,73)` | #705050 79%, #707050 8%, #505030 5% | 16,384 px |
| Gravel (`GRAVEL.TGA`) | #b3aba4 | `rgb(179,171,164)` | #b0b0b0 64%, #b0b090 19%, #d0b0b0 8% | 16,384 px |
| Walkway (`WALKWAY.TGA`) | #b2a79f | `rgb(178,167,159)` | #b0b0b0 63%, #907070 15%, #d0b0b0 7% | 4,096 px |
| Hedges (`HEDGES.TGA`) | #3a5a25 | `rgb(58,90,37)` | #305030 43%, #507030 26%, #305010 25% | 1,024 px |
| Asphalt (tasselli Roads, zoom 64 px) | #777672 | `rgb(119,118,114)` | #707070 24%, #505050 9%, #303030 6% | 273,248 px |
| Roofs (fascia alta 15% degli edifici) | #7f7e70 | `rgb(127,126,112)` | #707070 10%, #505050 8%, #909090 7% | 20,090 px |
| Facades (fascia 35%–75% degli edifici) | #706a5d | `rgb(112,106,93)` | #505050 10%, #303030 8%, #707070 7% | 287,111 px |
| Buildings (sprite intero degli edifici) | #6d695c | `rgb(109,105,92)` | #505050 10%, #303030 8%, #707070 7% | 501,262 px |
| Landscape (tasselli Landscape, zoom massimo) | #648960 | `rgb(100,137,96)` | #507050 9%, #70b070 8%, #505050 7% | 128,757 px |

## Effetti e animazioni

- **Smoke** (`00000010_Smoke.DAT`): 230 sprite, 5 livelli di zoom (117 px, 58 px, 29 px, 14–15 px, 7 px), 23 frame per livello (colore `rgb565` + maschera `alpha8`); a 12 fps stimati ≈ 1.9 s.
- **EffectSprites** (`EffectSprites.dat`): 573 sprite; 72 ladder di zoom (5 sprite ognuno, 360 sprite in ladder) in 9 famiglie di animazione; famiglia più lunga 34 ladder → ≈17 frame con colore e maschera (≈1.4 s a 12 fps); 213 sprite fuori ladder (dettagli e misure uniche).
- **Vehicles** (`00000006_Vehicles.DAT`): 57 set — 54× 3 zoom × 4 rotazioni × 12 frame; 3× altro (576 sprite).
- **People** (`00000007_People.DAT`): 46 set — 46× 2 zoom × 8 direzioni × 3–15 frame (mediana 7).
- **Boats** (`00000015_Boats.DAT`): 9 set — 7× 3 zoom × 4 rotazioni × 12 frame; 2× altro (720 sprite).

## Limiti dell'analisi

- Il manifest non contiene nomi di edifici, servizi o livelli: i lotti sono stime dalla geometria
  (sprite più largo / 32) e le classi di altezza sono terzili del rapporto altezza/larghezza.
- I frame delle animazioni non hanno una durata: le durate sono stimate a 12 fps.
- Non tutti i blocchi rientrano nelle famiglie pulite (4 zoom × 4 rotazioni / 5 zoom × 4): gli
  altri restano in «animazioni / altro» e non vengono interpretati.
- Le palette sono medie e colori quantizzati di un campione di sprite, non tabelle di palette
  originali; nessun asset è nel repository.
- Il conteggio dei file dipende dall'estrazione locale (`/private/tmp/out_full3`, fuori dal repo).

## Come rigenerare

```bash
python3 tools/extract_sc3k.py "/percorso/SimCity 3000 Unlimited" /private/tmp/out_full3
python3 tools/analyze_sc3k_manifest.py /private/tmp/out_full3 --out docs/spec/assets-reference.md
```

Il manifest e i PNG restano in `/private/tmp/out_full3`: non vanno committati.
