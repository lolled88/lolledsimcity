# Trasporti: strade, ponti, gallerie, treni, metro, bus, porto e aereo

## R — Riferimento
Build Transportation pp. 48-50; Transportation Dept pp. 93-96; Main toolbar
pp. 43-44.

## Regole del manuale (riscritte con parole nostre)
- Varianti: **street** (stretta, economica), **road**, **avenue** (viale con
  spartitraffico alberato), **highway** (superstrada veloce), **railtrack**
  (binario), **subway** (metropolitana sotterranea, WP-03).
- Ogni tratto si paga a tile; i **ponti** si costruiscono solo su acqua (dritti,
  da riva a riva, con la terraferma ai due capi) e costano di più; le **gallerie**
  passano sotto roccia/neve (arco di pietra agli imbocchi) e si pagano a tile.
- Le **strade costruite si collegano alle superstrade/ferrovie regionali**;
  queste ultime non si distruggono né si costruiscono sopra.
- Le zone hanno bisogno di una **strada di accesso** (street/road/avenue) entro
  3 tile, non della superstrada.
- **Trasporti pubblici** (WP-03): fermata bus lungo la strada, stazione metro
  su binario metro, raccordo metro-rotaia, stazione treni su rotaia; riducono
  il traffico e l'inquinamento.
- **Manutenzione** (WP-03): le strade si usurano, la capacità cala e il budget
  trasporti (knob 3) la mantiene; sotto budget arrivano gli scioperi.

## Numeri nostri (`BALANCE.roads`, `BALANCE.transport`)
| Variante | Costo | Ponte | Galleria | Capacità | Manutenzione/tile | Usura |
| --- | --- | --- | --- | --- | --- | --- |
| street | 6 | 15 | 18 | 5 | 0,2 | 30 anni |
| road | 10 | 25 | 30 | 10 | 0,4 | 25 anni |
| avenue | 25 | 45 | 75 | 30 | 1,2 | 20 anni |
| highway | 40 | 70 | 120 | 60 | 2,5 | 15 anni |
| railtrack | 15 | 22 | 45 | 12 | 0,8 | 20 anni |

| Edificio | Anno | Costo | Manutenzione | Energia | Posti | Note |
| --- | --- | --- | --- | --- | --- | --- |
| Train Station | — | 2.200 | 70 | −5 | 120 (+45 pendolari esterni) | porta domanda residenziale |
| Subway Station | 1912 | 3.000 | 90 | −10 | 80 | capacità traffico +1.800, −inquinamento auto |
| Seaport | — | 6.000 | 180 | −20 | 300 | su acqua; +0,06 domanda I per porto (max 0,25) |
| Airport | 1915 | 15.000 | 450 | −40 | 500 | +0,05 domanda C per aeroporto (max 0,25), inquinamento 0,5 |

Capacità traffico: `200 + somma capacità strade + 1.800 × stazioni metro`.
Auto: `min(lavoro, posti) × 0,6 + popolazione × 0,15 + posti I × 0,1`; traffico
= auto / max(160, capacità).

## Casi limite
- Ponte non dritto o senza terra ai capi: rifiutato («A bridge must be straight
  and join land on both sides»).
- Galleria: solo su roccia/neve; serve un tile d'ingresso libero o già strada;
  il binario non entra in una galleria occupata.
- Linea elettrica su strada: vietata (rimuovere prima il cavo); le strade
  costruite non si posano sopra una linea.
- Superstrada/ferrovia regionale: ruspa, zona, alzare/abbassare/livellare ed
  edifici rifiutati; `roadStep` e `hasRoadAccess` le riconoscono.
- Ponte su fiume/lago regionale: valido solo sull'acqua interna al lotto.
- Porto e pompa: richiedono acqua entro 2 tile (e la terra per il porto).
- Stazione metro/raccordo metro-rotaia: regole WP-03; per ora la stazione
  metro è un edificio normale.
- Bus e on-ramp: WP-03.

## Test
`tests/engine.test.ts`: «varianti: costi e codici di street, road, avenue,
highway e railtrack», «varianti: capacità di traffico crescenti», «varianti: i
binari sull'acqua sono un ponte solo da riva a riva», «varianti: la superstrada
non dà accesso diretto alle zone», «varianti: il viale ha più capacità e meno
traffico della strada», «ponti: ponte dritto costruito da riva a riva», «ponti:
anche i binari attraversano l'acqua su un ponte», «ponti: impalcato alla quota
della riva più alta», «rampe: la strada sale alla quota della strada vicina più
alta», «gallerie: la strada passa sotto la montagna a tunnel», «gallerie: anche i
binari passano sotto la montagna», «regione: l'autostrada regionale non si
distrugge», «regione: la strada si collega all'autostrada regionale», «strutture:
la stazione ferroviaria porta pendolari e alza la domanda residenziale»,
«strutture: porto e stazione di pompaggio consumano energia», «strutture:
l'aeroporto alza la domanda commerciale», «strutture: il porto alza la domanda
industriale», «bilancio: strade, viali e superstrade hanno capacità, costo e
manutenzione crescenti».
`scratchpad/scenecheck.js`: incroci, curve, ponti, gallerie, portali, corsie.
