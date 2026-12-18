# Strumenti di sviluppo

## `extract_sc3k.py` — estrattore di grafica SimCity 3000 / Unlimited

Strumento di analisi: estrae sprite e immagini dagli archivi indicizzati `.DAT` / `.IXF` / `.bld`
del gioco originale e li salva in PNG (più BMP e dati grezzi opzionali). Serve solo per studiare
i formati e confrontare la grafica: il gioco **non usa asset originali**, tutto il rendering è
procedurale.

Dipendenze: Python 3 e Pillow (`pip install pillow`).

```bash
# intera installazione (cartella SC3 o radice del gioco)
python3 tools/extract_sc3k.py "/percorso/SimCity 3000 Unlimited" /tmp/sc3out

# un singolo archivio
python3 tools/extract_sc3k.py /percorso/Res/Sprites/00000002_Residential.DAT /tmp/sc3out

# anche copie BMP e dati grezzi decodificati
python3 tools/extract_sc3k.py /percorso/SC3 /tmp/sc3out --bmp --raw
```

Formati supportati:

- archivi IXF/DBPF con record `type/group/instance/offset/size` (slot cancellati a `0xFFFFFFFF` gestiti);
- compressione **RefPack/QFS** (header a 2 o 5 byte) e **MiniLZO** (prima edizione / demo);
- sprite SC3K e SC3U (formato a span, maschere di alpha, RGB555/RGB565), immagini GZBuffer
  (BMP non compresso, RGB555/RGB565, palette 8 bit), immagini incorporate nei `.bld` del
  Building Architect;
- immagini sciolte (BMP, PNG, TGA, JPG, ICO, CUR) con sottocartelle per provenienza.

Output:

```
<out>/manifest.json          elenco di tutto ciò che è stato estratto, con errori
<out>/sprites/<archivio>/     sprite (un PNG per record)
<out>/images/<archivio>/      immagini di interfaccia e mappe
<out>/bld/<edificio>/         immagini dei Building Architect
<out>/images/<sottocartella>  immagini sciolte raggruppate per provenienza
```

Ogni voce del manifest riporta archivio, gruppo, istanza, tipo di risorsa, dimensioni, formato
colore, compressione e file scritto.

## `analyze_sc3k_manifest.py` — censimento delle grafiche estratte (Fase 0)

Legge `manifest.json` e i PNG prodotti dall'estrattore e scrive la scheda
`docs/spec/assets-reference.md` (in italiano): archivi sprite con conteggi e
dimensioni, struttura dei set (zoom, rotazioni, frame), lotti stimati in tile,
dimensioni isometriche ricorrenti, palette approssimate (medie e colori più
frequenti) ed effetti con durate stimate. Nessun asset viene copiato nel
repository: i numeri sono conteggi e medie calcolate in locale.

Dipendenze: Python 3 e Pillow (`pip install pillow`).

```bash
python3 tools/analyze_sc3k_manifest.py /private/tmp/out_full3 \
    --out docs/spec/assets-reference.md [--sample 40]
```

Il manifest e i PNG restano in `/private/tmp/out_full3` (fuori dal repository);
per rigenerarli si usa prima `tools/extract_sc3k.py`.
