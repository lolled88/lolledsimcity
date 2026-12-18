#!/usr/bin/env python3
"""Censimento delle grafiche estratte da SimCity 3000 / Unlimited (Fase 0).

Legge il manifest prodotto da tools/extract_sc3k.py (manifest.json + PNG) e
scrive una scheda di riferimento in italiano: archivi, dimensioni, zoom,
rotazioni, frame, misure stimate in tile, palette approssimate (valori medi e
colori più frequenti) ed effetti. Nessun asset viene copiato nel repository:
i numeri sono conteggi e medie calcolate sulle immagini estratte in locale.

Uso:
  python3 tools/analyze_sc3k_manifest.py /private/tmp/out_full3 \
      --out docs/spec/assets-reference.md [--sample 40]
"""
from __future__ import annotations

import argparse
import collections
import json
import os
import sys
from pathlib import Path

try:
    from PIL import Image
except ImportError:  # pragma: no cover
    Image = None

# Archivi indicati dal piano (Fase 0). FireSprites non esiste in questa
# estrazione: viene segnalato nella scheda.
NAMED = [
    ("00000002_Residential.DAT", "Residential"),
    ("00000003_Commercial.DAT", "Commercial"),
    ("00000004_Industrial.DAT", "Industrial"),
    ("00000005_Roads.DAT", "Roads"),
    ("00000006_Vehicles.DAT", "Vehicles"),
    ("00000007_People.DAT", "People"),
    ("00000008_Other.DAT", "Other"),
    ("00000009_Landscape.DAT", "Landscape"),
    ("0000000A_Landmarks.DAT", "Landmarks"),
    ("0000000B_Utilities.DAT", "Utilities"),
    ("00000010_Smoke.DAT", "Smoke"),
    ("00000014_CityObjects.DAT", "CityObjects"),
    ("00000015_Boats.DAT", "Boats"),
    ("EffectSprites.dat", "EffectSprites"),
]
NAMED_FIRE = ["FireSprites", "FireSprites.dat", "FireSprites.DAT"]
PAINTS = [
    ("ASPHALT4.TGA", "Asphalt"),
    ("GRASS.TGA", "Grass"),
    ("yellow grass.TGA", "Dry grass"),
    ("WATER.TGA", "Water"),
    ("DIRT.TGA", "Dirt"),
    ("GRAVEL.TGA", "Gravel"),
    ("WALKWAY.TGA", "Walkway"),
    ("HEDGES.TGA", "Hedges"),
]
BUILDING_ARCHIVES = [
    "00000002_Residential.DAT", "00000003_Commercial.DAT", "00000004_Industrial.DAT",
    "0000000A_Landmarks.DAT", "0000000B_Utilities.DAT", "00000014_CityObjects.DAT", "00000008_Other.DAT",
]
FPS_ESTIMATE = 12


def hexcol(rgb: tuple[int, int, int]) -> str:
    return "#%02x%02x%02x" % rgb[:3]


class Colors:
    """Media pesata e colori più frequenti (quantizzati a 8 livelli per canale)."""

    def __init__(self) -> None:
        self.n = 0
        self.sr = self.sg = self.sb = 0
        self.top: collections.Counter[tuple[int, int, int]] = collections.Counter()

    def add(self, r: int, g: int, b: int) -> None:
        self.n += 1
        self.sr += r
        self.sg += g
        self.sb += b
        self.top[(r >> 5, g >> 5, b >> 5)] += 1

    def add_box(self, im: "Image.Image", box: tuple[int, int, int, int] | None = None) -> None:
        rgba = im.convert("RGBA")
        if box is not None:
            x0, y0, x1, y1 = box
            rgba = rgba.crop((x0, y0, x1, y1))
        data = rgba.tobytes()
        px = rgba.width * rgba.height
        for i in range(px):
            r, g, b, a = data[i * 4], data[i * 4 + 1], data[i * 4 + 2], data[i * 4 + 3]
            if a >= 128:
                self.add(r, g, b)

    def mean(self) -> tuple[int, int, int]:
        if not self.n:
            return (0, 0, 0)
        return (self.sr // self.n, self.sg // self.n, self.sb // self.n)

    def top_colors(self, k: int = 3) -> list[tuple[str, float]]:
        out = []
        for (r, g, b), n in self.top.most_common(k):
            col = ((r << 5) + 16, (g << 5) + 16, (b << 5) + 16)
            out.append((hexcol(col), n / max(1, self.n)))
        return out


def pct(values: list[float], q: float) -> float:
    if not values:
        return 0.0
    v = sorted(values)
    return v[min(len(v) - 1, max(0, int(len(v) * q)))]


def sample(items: list, k: int) -> list:
    if len(items) <= k:
        return list(items)
    if k <= 1:
        return [items[0]]
    idx = sorted({round(i * (len(items) - 1) / (k - 1)) for i in range(k)})
    return [items[i] for i in idx]


def archive_entries(entries: list[dict], archive: str, kind: str = "sprite") -> list[dict]:
    return [e for e in entries if e["archive"] == archive and e["kind"] == kind]


def blocks_of(es: list[dict]) -> dict[tuple[str, str, str], list[dict]]:
    by: dict[tuple[str, str, str], list[dict]] = collections.defaultdict(list)
    for e in es:
        by[(e["group"], e["rtype"], e["instance"][:4])].append(e)
    return {k: sorted(v, key=lambda x: x["instance"]) for k, v in by.items()}


def tier_widths(es: list[dict], tiers: int) -> list[int] | None:
    """Larghezza massima per ciascun livello di zoom, se il blocco si divide in `tiers` gruppi uguali."""
    n = len(es)
    if tiers < 2 or n % tiers != 0:
        return None
    per = n // tiers
    out = []
    for t in range(tiers):
        grp = es[t * per:(t + 1) * per]
        out.append(max(e["width"] for e in grp))
    for a, b in zip(out, out[1:]):
        if a <= 0:
            return None
        r = b / a
        if not (1.5 <= r <= 2.6):
            return None
    return out


def tier_split(es: list[dict]) -> tuple[int, int] | None:
    """Trova il numero di livelli di zoom T (il più grande possibile) con gruppi uguali che raddoppiano."""
    n = len(es)
    best = None
    for t in range(2, 9):
        if n % t:
            continue
        if tier_widths(es, t) is not None:
            best = (t, n // t)
    return best


def block_info(es: list[dict], archive: str = "") -> dict:
    """Famiglia del blocco: set16/set20 (edifici e tasselli), animazione, pedoni o altro."""
    n = len(es)
    split = tier_split(es)
    if n == 16 and split and split[0] == 4:
        return {"kind": "set16", "zoom": 4, "rot": 4, "frames": 1}
    if n == 20 and split and split[0] == 5:
        return {"kind": "set20", "zoom": 5, "rot": 4, "frames": 1}
    if "People" in archive and n % 16 == 0:
        # pedoni: 2 zoom × 8 direzioni per frame (ordine per frame, non per zoom)
        return {"kind": "people", "zoom": 2, "rot": 8, "frames": n // 16}
    if split and split[1] % 4 == 0 and split[1] >= 8:
        return {"kind": "anim", "zoom": split[0], "rot": 4, "frames": split[1] // 4}
    return {"kind": "other", "zoom": 0, "rot": 0, "frames": 0}


def classify_block(es: list[dict], archive: str = "") -> str:
    return block_info(es, archive)["kind"]


def native_sprites(es: list[dict], kind: str) -> list[dict]:
    """I 4 sprite dello zoom massimo (le 4 rotazioni); per gli altri blocchi i più larghi."""
    if kind == "set16" and len(es) >= 16:
        return es[12:16]
    if kind == "set20" and len(es) >= 20:
        return es[16:20]
    mx = max(e["width"] for e in es)
    cand = [e for e in es if e["width"] >= mx * 0.8]
    return cand[:4] or es[-1:]


def footprint_label(sides: int) -> str:
    return {
        0: "≤1×1 (piccolo)",
        1: "≤1×1 (piccolo)",
        2: "1×1",
        3: "1×2 o 2×1",
        4: "2×2",
        5: "2×3 o 3×2",
        6: "3×3",
        7: "3×4 o 4×3",
        8: "4×4",
        9: "4×5 o 5×4",
        10: "5×5",
    }.get(sides, f"≈{sides} lati")


def block_facts(es: list[dict], kind: str) -> dict:
    nat = native_sprites(es, kind)
    mw = max(e["width"] for e in nat)
    mh = max(e["height"] for e in nat)
    return {
        "maxW": mw,
        "maxH": mh,
        "sides": round(mw / 32),
        "ratio": mh / max(1, mw),
    }


def palette_row(name: str, bag: Colors) -> str:
    mean = bag.mean()
    tops = bag.top_colors(3)
    top_txt = ", ".join(f"{c} {round(s * 100)}%" for c, s in tops) if tops else "—"
    return f"| {name} | {hexcol(mean)} | `rgb({mean[0]},{mean[1]},{mean[2]})` | {top_txt} | {bag.n:,} px |"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("out_dir", help="cartella di output dell'estrattore (con manifest.json)")
    ap.add_argument("--out", default="docs/spec/assets-reference.md")
    ap.add_argument("--sample", type=int, default=40, help="immagini campionate per famiglia di colore")
    args = ap.parse_args()
    if Image is None:
        print("Serve Pillow: pip install pillow", file=sys.stderr)
        return 2
    root = Path(args.out_dir)
    manifest = json.loads((root / "manifest.json").read_text())
    entries: list[dict] = manifest["entries"]
    sprites = [e for e in entries if e["kind"] == "sprite"]
    images = [e for e in entries if e["kind"] == "image"]
    blds = [e for e in entries if e["kind"] == "bld"]
    missing = sum(1 for e in entries if not (root / e["file"]).exists())

    lines: list[str] = []
    w = lines.append

    w("# Riferimento delle grafiche estratte da SimCity 3000 / Unlimited")
    w("")
    w("> **Documento di studio (Fase 0 del piano grafiche).** Gli asset originali sono materiale")
    w("> di riferimento locale, fuori dal repository: qui ci sono solo conteggi, dimensioni e")
    w("> palette approssimate (valori medi e colori più frequenti), nessuna immagine copiata.")
    w("> SimCity 3000 / Unlimited è proprietà di EA/Maxis; il rendering di Metropolis 3000 resta")
    w("> procedurale e originale (vedi `docs/piano-grafiche-estratte.md`).")
    w("")
    w("## Come è fatto il manifest")
    w("")
    w(f"- Voci totali: **{len(entries):,}** — sprite {len(sprites):,}, immagini {len(images):,}, `.bld` {len(blds):,}.")
    w(f"- Archivi sorgente: {manifest.get('archives', 0):,} · errori di estrazione: {len(manifest.get('errors', []))} · file mancanti: {missing}.")
    w("- Ogni voce ha: `archive`, `kind`, `group`, `instance`, `rtype`, `width`, `height`, `color`, `compression`, `file`, `bytes`.")
    w("- Formati colore: " + ", ".join(f"`{k}` {v:,}" for k, v in collections.Counter(e["color"] for e in sprites).most_common(6)) + ".")
    w("- Compressione (sprite): " + ", ".join(f"`{k}` {v:,}" for k, v in collections.Counter(e["compression"] for e in sprites).most_common(3)) + ".")
    w("")
    w("## Archivi sprite")
    w("")
    w("Per ogni archivio: numero di sprite, set (blocchi di istanze con lo stesso prefisso), struttura")
    w("dei set, misure min/max, byte medi e palette dominante (campione di sprite, colori con alpha ≥ 128).")
    w("")
    w("| Archivio | Sprite | Set | Struttura dei set | Larghezza min–max | Altezza min–max | Byte medi | Colori dominanti |")
    w("| --- | ---: | ---: | --- | --- | --- | ---: | --- |")

    by_archive: dict[str, list[dict]] = collections.defaultdict(list)
    for e in sprites:
        by_archive[e["archive"]].append(e)

    named_set = dict(NAMED)
    missing_named: list[str] = []
    archive_rows: dict[str, str] = {}
    for arch, label in NAMED:
        es = by_archive.get(arch, [])
        if not es:
            missing_named.append(arch)
            continue
        bs = blocks_of(es)
        kinds = collections.Counter(classify_block(v, arch) for v in bs.values())
        struct = ", ".join(f"{n}× { {'set16': '16 = 4 zoom × 4 rotazioni', 'set20': '20 = 5 zoom × 4 rotazioni', 'anim': 'animazione', 'people': 'pedoni (16 per frame)', 'other': 'altro'}[k] }" for k, n in kinds.most_common())
        bag = Colors()
        for e in sample(es, 24):
            bag.add_box(Image.open(root / e["file"]))
        tops = ", ".join(f"{c} {round(s * 100)}%" for c, s in bag.top_colors(2)) or "—"
        width_range = f"{min(e['width'] for e in es)}–{max(e['width'] for e in es)}"
        height_range = f"{min(e['height'] for e in es)}–{max(e['height'] for e in es)}"
        avg = sum(e["bytes"] for e in es) / len(es)
        archive_rows[arch] = f"| {label} (`{arch}`) | {len(es):,} | {len(bs):,} | {struct} | {width_range} | {height_range} | {avg:,.0f} | {tops} |"
        w(archive_rows[arch])
    for arch in missing_named:
        w(f"| `{arch}` | 0 | — | assente in questa estrazione | — | — | — | — |")
    w("")
    fire_names = [a for a in by_archive if "fire" in a.lower() or "flame" in a.lower()]
    w(f"`FireSprites` non compare tra gli archivi di questa estrazione (archivi con «fire»: {', '.join(sorted(fire_names)) if fire_names else 'nessuno'});")
    w("gli effetti di fumo e fuoco sono in `00000010_Smoke.DAT` e `EffectSprites.dat` (vedi la sezione Effetti).")
    w("")
    w("### Altri archivi sprite")
    w("")
    w("| Archivio | Sprite | Set | Struttura | Larghezza max | Byte medi |")
    w("| --- | ---: | ---: | --- | ---: | ---: |")
    others = [(a, es) for a, es in by_archive.items() if a not in named_set]
    others.sort(key=lambda kv: -len(kv[1]))
    for arch, es in others[:18]:
        bs = blocks_of(es)
        kinds = collections.Counter(classify_block(v, arch) for v in bs.values())
        struct = ", ".join(f"{n}× { {'set16': '16', 'set20': '20', 'anim': 'anim', 'people': 'pedoni', 'other': 'altro'}[k] }" for k, n in kinds.most_common(3))
        avg = sum(e["bytes"] for e in es) / len(es)
        w(f"| `{arch}` | {len(es):,} | {len(bs):,} | {struct} | {max(e['width'] for e in es)} | {avg:,.0f} |")
    rest = others[18:]
    if rest:
        w(f"| altri {len(rest)} archivi | {sum(len(es) for _, es in rest):,} | {sum(len(blocks_of(es)) for _, es in rest):,} | misto | {max(max(e['width'] for e in es) for _, es in rest)} | — |")
    w("")
    w("## Struttura dei set: zoom, rotazioni e frame")
    w("")
    w("I set di edifici e oggetti hanno 16 sprite: **4 livelli di zoom** (×2 di dimensione a ogni")
    w("passo, fino alla tile di 64×32 px allo zoom 1) per **4 rotazioni** (viste). I tasselli di")
    w("strade e paesaggio hanno 20 sprite: **5 livelli di zoom** (dal più piccolo 8×4 fino a 128 px")
    w("di larghezza) per **4 rotazioni**. I veicoli e le barche hanno 3 livelli di zoom × 4 rotazioni")
    w("× 12 frame (144 sprite), i pedoni 2 zoom × 8 direzioni × N frame (16 per frame).")
    w("Le altre animazioni (Commercial e Industrial, 7 set ciascuno, e Other) non seguono uno")
    w("schema fisso e restano in «animazioni / altro».")
    w("")
    w("| Archivio | Set 16 (4 zoom × 4 rotazioni) | Set 20 (5 zoom × 4 rotazioni) | Animazioni / altro | Tipo di contenuto |")
    w("| --- | ---: | ---: | ---: | --- |")
    content_note = {
        "00000002_Residential.DAT": "edifici residenziali",
        "00000003_Commercial.DAT": "edifici commerciali",
        "00000004_Industrial.DAT": "edifici industriali",
        "00000005_Roads.DAT": "strade e incroci (tasselli)",
        "00000006_Vehicles.DAT": "veicoli animati (3 zoom × 4 rotazioni × frame)",
        "00000007_People.DAT": "pedoni animati (8 direzioni × 2 zoom × frame)",
        "00000008_Other.DAT": "oggetti vari e servizi",
        "00000009_Landscape.DAT": "alberi, rocce, acqua (tasselli)",
        "0000000A_Landmarks.DAT": "monumenti (Specials)",
        "0000000B_Utilities.DAT": "reti e impianti (tasselli e edifici)",
        "00000010_Smoke.DAT": "fumo (frame × zoom × colore/maschera)",
        "00000014_CityObjects.DAT": "oggetti della città",
        "00000015_Boats.DAT": "barche animate",
        "EffectSprites.dat": "effetti speciali (ladder di zoom)",
    }
    for arch, _label in NAMED:
        es = by_archive.get(arch, [])
        if not es:
            continue
        bs = blocks_of(es)
        kinds = collections.Counter(classify_block(v, arch) for v in bs.values())
        w(f"| `{arch}` | {kinds['set16']} | {kinds['set20']} | {kinds['anim'] + kinds['people'] + kinds['other']} | {content_note.get(arch, '')} |")
    w("")
    w("## Edifici di zona e servizi civici")
    w("")
    w("Il manifest non riporta i nomi né i livelli 1–4 delle zone: ogni set è un edificio e la")
    w("dimensione del lotto si stima dalla larghezza dello sprite allo zoom massimo (lato =")
    w("larghezza / 32, arrotondato: è la somma dei due lati del rombo isometrico, con `tile` 64×32 px")
    w("allo zoom 1; qualche set ha larghezze non multiple di 32, es. 52 px). Le altezze sono")
    w("classificate in terzili dal rapporto altezza/larghezza.")
    w("")
    w("| Archivio | Set edificio (16) | Lotto stimato (set) | h/w mediana | h/w p10–p90 | Classi di altezza (bassa / media / alta) |")
    w("| --- | ---: | --- | ---: | --- | --- |")
    height_rows: dict[str, list[str]] = {}
    for arch in BUILDING_ARCHIVES:
        es = by_archive.get(arch, [])
        bs = blocks_of(es)
        sets = [v for v in bs.values() if classify_block(v, arch) == "set16"]
        if not sets:
            continue
        fp: collections.Counter[str] = collections.Counter()
        ratios: list[float] = []
        for eset in sets:
            f = block_facts(eset, "set16")
            fp[footprint_label(f["sides"])] += 1
            ratios.append(f["ratio"])
            height_rows.setdefault(arch, []).append(f["maxH"])
        lo = sum(1 for x in ratios if x <= pct(ratios, 0.33))
        hi = sum(1 for x in ratios if x >= pct(ratios, 0.67))
        mid = len(ratios) - lo - hi
        fp_txt = ", ".join(f"{k}" for k, _n in fp.most_common())
        w(f"| `{arch}` | {len(sets)} | {fp_txt} | {pct(ratios, 0.5):.2f} | {pct(ratios, 0.1):.2f}–{pct(ratios, 0.9):.2f} | {lo} / {mid} / {hi} |")
    w("")
    w("### Lotti stimati in dettaglio")
    w("")
    w("| Archivio | " + " | ".join(footprint_label(s) for s in (2, 3, 4, 5, 6, 8, 10)) + " |")
    w("| --- | " + " | ".join("---:" for _ in (2, 3, 4, 5, 6, 8, 10)) + " |")
    for arch in BUILDING_ARCHIVES:
        es = by_archive.get(arch, [])
        bs = blocks_of(es)
        sets = [v for v in bs.values() if classify_block(v, arch) == "set16"]
        if not sets:
            continue
        fp: collections.Counter[int] = collections.Counter()
        for eset in sets:
            fp[round(block_facts(eset, "set16")["sides"])] += 1
        w(f"| `{arch}` | " + " | ".join(str(fp.get(s, 0) or "—") for s in (2, 3, 4, 5, 6, 8, 10)) + " |")
    w("")
    w("## Dimensioni isometriche ricorrenti")
    w("")
    widths_all: collections.Counter[int] = collections.Counter()
    heights_all: collections.Counter[int] = collections.Counter()
    for e in sprites:
        widths_all[e["width"]] += 1
        heights_all[e["height"]] += 1
    buckets = [(1, 7, "≤7"), (8, 15, "8–15"), (16, 31, "16–31"), (32, 63, "32–63"), (64, 127, "64–127"), (128, 255, "128–255"), (256, 10**6, "≥256")]
    w("| Larghezza (px) | " + " | ".join(label for _a, _b, label in buckets) + " |")
    w("| --- | " + " | ".join("---:" for _ in buckets) + " |")
    w("| Sprite | " + " | ".join(f"{sum(n for wd, n in widths_all.items() if a <= wd <= b):,}" for a, b, _l in buckets) + " |")
    w("")
    w("Larghezze esatte più frequenti: " + ", ".join(f"{wd} px ×{n:,}" for wd, n in widths_all.most_common(10)) + ".")
    w("Altezze esatte più frequenti: " + ", ".join(f"{h} px ×{n:,}" for h, n in heights_all.most_common(8)) + ".")
    native_widths: collections.Counter[int] = collections.Counter()
    ratios_building: list[float] = []
    for arch in BUILDING_ARCHIVES:
        bs = blocks_of(by_archive.get(arch, []))
        for v in bs.values():
            if classify_block(v, arch) == "set16":
                f = block_facts(v, "set16")
                native_widths[f["maxW"]] += 1
                ratios_building.append(f["ratio"])
    w("")
    w("Edifici (set 16), larghezza allo zoom massimo: " + ", ".join(f"{wd} px ×{n}" for wd, n in sorted(native_widths.items())) + ".")
    w(f"Rapporto altezza/larghezza degli edifici: p10 {pct(ratios_building, 0.1):.2f}, mediana {pct(ratios_building, 0.5):.2f}, p90 {pct(ratios_building, 0.9):.2f}.")
    for arch, label in (("00000005_Roads.DAT", "Tasselli strade"), ("00000009_Landscape.DAT", "Tasselli paesaggio")):
        tile_ratios: list[float] = []
        bs = blocks_of(by_archive.get(arch, []))
        for v in bs.values():
            if classify_block(v, arch) == "set20":
                tile_ratios.append(block_facts(v, "set20")["ratio"])
        if tile_ratios:
            w(f"{label} (set 20, n={len(tile_ratios)}): h/w mediana {pct(tile_ratios, 0.5):.2f} (p10 {pct(tile_ratios, 0.1):.2f}, p90 {pct(tile_ratios, 0.9):.2f}).")
    w("")
    w("## Colori ricorrenti (palette approssimate)")
    w("")
    w("Valori medi e colori più frequenti (quantizzati a 8 livelli per canale, pixel con alpha ≥ 128):")
    w("non sono copie pixel-per-pixel, solo indicazioni di tono e luminosità.")
    w("")
    w("| Famiglia | Media | RGB medio | Colori più frequenti | Pixel campionati |")
    w("| --- | --- | --- | --- | ---: |")
    for arch, label in PAINTS:
        es = archive_entries(entries, arch, "image")
        if not es:
            continue
        bag = Colors()
        for e in es:
            bag.add_box(Image.open(root / e["file"]))
        w(palette_row(f"{label} (`{arch}`)", bag))
    # asfalto dalle strade: tasselli allo zoom 64 px, prima rotazione
    bag = Colors()
    road_bs = blocks_of(by_archive.get("00000005_Roads.DAT", []))
    road_tiles = [native_sprites(v, "set20")[0] for v in road_bs.values() if classify_block(v, "00000005_Roads.DAT") == "set20"]
    for e in sample(road_tiles, args.sample):
        bag.add_box(Image.open(root / e["file"]))
    if bag.n:
        w(palette_row("Asphalt (tasselli Roads, zoom 64 px)", bag))
    # tetti e facciate: fasce dello sprite di edificio (zoom massimo, prima rotazione)
    roof, facade, whole = Colors(), Colors(), Colors()
    bld_sprites = []
    for arch in BUILDING_ARCHIVES:
        bs = blocks_of(by_archive.get(arch, []))
        for v in bs.values():
            if classify_block(v, arch) == "set16":
                bld_sprites.append(native_sprites(v, "set16")[0])
    for e in sample(bld_sprites, args.sample):
        im = Image.open(root / e["file"])
        h = im.height
        roof.add_box(im, (0, 0, im.width, max(1, int(h * 0.15))))
        facade.add_box(im, (0, int(h * 0.35), im.width, max(int(h * 0.35) + 1, int(h * 0.75))))
        whole.add_box(im)
    if roof.n:
        w(palette_row("Roofs (fascia alta 15% degli edifici)", roof))
    if facade.n:
        w(palette_row("Facades (fascia 35%–75% degli edifici)", facade))
    if whole.n:
        w(palette_row("Buildings (sprite intero degli edifici)", whole))
    bag = Colors()
    land_bs = blocks_of(by_archive.get("00000009_Landscape.DAT", []))
    land_tiles = [native_sprites(v, "set20")[0] for v in land_bs.values() if classify_block(v, "00000009_Landscape.DAT") == "set20"]
    for e in sample(land_tiles, args.sample):
        bag.add_box(Image.open(root / e["file"]))
    if bag.n:
        w(palette_row("Landscape (tasselli Landscape, zoom massimo)", bag))
    w("")
    w("## Effetti e animazioni")
    w("")
    # Smoke: frame per livello di zoom (colore + maschera alpha)
    smoke = by_archive.get("00000010_Smoke.DAT", [])
    if smoke:
        by_width: collections.Counter[int] = collections.Counter()
        for e in smoke:
            by_width[e["width"]] += 1
        # raggruppa le larghezze vicine (es. 14 e 15 px) nello stesso livello di zoom
        tiers: list[list[int]] = []
        for wd in sorted(by_width, reverse=True):
            if tiers and wd >= min(tiers[-1]) * 0.7:
                tiers[-1].append(wd)
            else:
                tiers.append([wd])
        frames = max(sum(by_width[wd] for wd in t) for t in tiers) // 2 if tiers else 0
        tier_txt = ", ".join(
            (f"{min(t)}–{max(t)} px" if len(t) > 1 else f"{t[0]} px") for t in tiers
        )
        w(f"- **Smoke** (`00000010_Smoke.DAT`): {len(smoke)} sprite, {len(tiers)} livelli di zoom "
          f"({tier_txt}), {frames} frame per livello (colore `rgb565` + maschera `alpha8`); "
          f"a 12 fps stimati ≈ {frames / FPS_ESTIMATE:.1f} s.")
    # EffectSprites: ladder di 5 zoom e famiglie di frame
    fx = by_archive.get("EffectSprites.dat", [])
    if fx:
        bs = blocks_of(fx)
        ladders = 0
        families: list[int] = []
        cur = 0
        prev_end = None
        covered = 0
        for _k, es in bs.items():
            i = 0
            n = len(es)
            while i + 5 <= n:
                wds = [es[i + k]["width"] for k in range(5)]
                ok = all(1.5 <= wds[k + 1] / max(1, wds[k]) <= 2.6 for k in range(4))
                if ok:
                    ladders += 1
                    covered += 5
                    if prev_end == i:
                        cur += 1
                    else:
                        if cur:
                            families.append(cur)
                        cur = 1
                    prev_end = i + 5
                    i += 5
                else:
                    i += 1
        if cur:
            families.append(cur)
        frames_max = (max(families) // 2) if families else 0
        w(f"- **EffectSprites** (`EffectSprites.dat`): {len(fx)} sprite; {ladders} ladder di zoom (5 sprite "
          f"ognuno, {covered} sprite in ladder) in {len(families)} famiglie di animazione; famiglia più lunga "
          f"{max(families) if families else 0} ladder → ≈{frames_max} frame con colore e maschera "
          f"(≈{frames_max / FPS_ESTIMATE:.1f} s a 12 fps); {len(fx) - covered} sprite fuori ladder (dettagli e misure uniche).")
    # Veicoli, persone, barche: struttura dei set e frame stimati
    for arch, label in (("00000006_Vehicles.DAT", "Vehicles"), ("00000007_People.DAT", "People"), ("00000015_Boats.DAT", "Boats")):
        es = by_archive.get(arch, [])
        if not es:
            continue
        bs = blocks_of(es)
        if label == "People":
            fr = sorted(block_info(v, arch)["frames"] for v in bs.values() if block_info(v, arch)["kind"] == "people")
            other = sum(1 for v in bs.values() if block_info(v, arch)["kind"] != "people")
            if fr:
                w(f"- **People** (`{arch}`): {len(bs)} set — {len(fr)}× 2 zoom × 8 direzioni × {fr[0]}–{fr[-1]} frame "
                  f"(mediana {fr[len(fr) // 2]}){f'; {other} altri' if other else ''}.")
            continue
        fam: collections.Counter[str] = collections.Counter()
        for v in bs.values():
            info = block_info(v, arch)
            if info["kind"] == "anim":
                fam[f"{info['zoom']} zoom × {info['rot']} rotazioni × {info['frames']} frame"] += 1
            else:
                fam[f"altro ({len(v)} sprite)"] += 1
        w(f"- **{label}** (`{arch}`): {len(bs)} set — " + "; ".join(f"{n}× {k}" for k, n in fam.most_common()) + ".")
    w("")
    w("## Limiti dell'analisi")
    w("")
    w("- Il manifest non contiene nomi di edifici, servizi o livelli: i lotti sono stime dalla geometria")
    w("  (sprite più largo / 32) e le classi di altezza sono terzili del rapporto altezza/larghezza.")
    w("- I frame delle animazioni non hanno una durata: le durate sono stimate a 12 fps.")
    w("- Non tutti i blocchi rientrano nelle famiglie pulite (4 zoom × 4 rotazioni / 5 zoom × 4): gli")
    w("  altri restano in «animazioni / altro» e non vengono interpretati.")
    w("- Le palette sono medie e colori quantizzati di un campione di sprite, non tabelle di palette")
    w("  originali; nessun asset è nel repository.")
    w("- Il conteggio dei file dipende dall'estrazione locale (`/private/tmp/out_full3`, fuori dal repo).")
    w("")
    w("## Come rigenerare")
    w("")
    w("```bash")
    w("python3 tools/extract_sc3k.py \"/percorso/SimCity 3000 Unlimited\" /private/tmp/out_full3")
    w(f"python3 tools/analyze_sc3k_manifest.py /private/tmp/out_full3 --out {args.out}")
    w("```")
    w("")
    w("Il manifest e i PNG restano in `/private/tmp/out_full3`: non vanno committati.")
    w("")

    out_path = Path(args.out)
    out_path.write_text("\n".join(lines))
    print(f"scritta {out_path} ({len(lines)} righe)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
