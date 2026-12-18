#!/usr/bin/env python3
"""SimCity 3000 / Unlimited graphic asset extractor.

Supports the demo / first-edition MiniLZO sprite archives and the
RefPack-based Unlimited archives. Extracts sprites and image buffers from
.DAT / .IXF indexed files to PNG (and optionally keeps raw BMPs).

Usage:
  python3 extract_sc3k.py <SC3 root or archive> <output dir> [--bmp] [--raw]
"""
from __future__ import annotations

import argparse
import json
import struct
import sys
from dataclasses import dataclass, asdict
from pathlib import Path

from PIL import Image

IXF_SIG = 0x80C381D7
RT_IMAGE = 0x62B9DA24
RT_SPRITE = 0x00000000
RT_SJS_SPRITE = 0xBAB52D54

GZ_TRANSPARENT16 = 0xF81F
WRITE_RAW, WRITE_BMP = False, False

COLOR_NAMES = {
    0: "invalid", 1: "native", 2: "pal4", 3: "pal8", 4: "rgb16",
    5: "rgb555", 6: "rgb655", 7: "rgb565", 8: "rgb556",
    9: "rgba5551", 10: "argb1555", 11: "rgba4444", 12: "argb4444",
    13: "rgb24", 14: "argb32", 15: "bgra32",
}


class ExtractError(Exception):
    pass


# --------------------------------------------------------------------------
# IXF indexed archive
# --------------------------------------------------------------------------
@dataclass
class IxfRecord:
    group: int
    instance: int
    rtype: int
    offset: int
    length: int


def read_ixf_index(data: bytes) -> list[IxfRecord]:
    if len(data) < 4:
        raise ExtractError("file too small")
    sig, = struct.unpack_from("<I", data, 0)
    if sig != IXF_SIG:
        raise ExtractError(f"invalid IXF signature {sig:#x}")
    recs: list[IxfRecord] = []
    off = 4
    n = len(data)
    while off + 20 <= n:
        g, i, t, o, l = struct.unpack_from("<IIIII", data, off)
        off += 20
        if g == 0 and i == 0 and t == 0 and o == 0 and l == 0:
            break
        if g == 0xFFFFFFFF and i == 0xFFFFFFFF and t == 0xFFFFFFFF and o == 0xFFFFFFFF and l == 0xFFFFFFFF:
            continue
        if o + l > n:
            # Some localized text records have bogus lengths; clamp safely.
            l = max(0, n - o)
        recs.append(IxfRecord(g, i, t, o, l))
    return recs


# --------------------------------------------------------------------------
# RefPack / QFS decompression
# --------------------------------------------------------------------------
def refpack_decompress(src: bytes | memoryview) -> bytes:
    if len(src) < 5:
        raise ExtractError("refpack: input too short")
    mv = memoryview(src)
    sig = struct.unpack_from("<H", mv, 0)[0]
    if sig != 0xFB10:
        raise ExtractError(f"refpack: bad signature {sig:#x}")
    # Header size depends on the first byte of the magic, exactly like
    # sc3_qfs_get_uncompressed_size: 0x10FB streams have a 2-byte header,
    # other QFS/RefPack magics a 5-byte one; then 3 bytes big-endian size.
    idx = 5 if mv[0] & 1 else 2
    out_len = (mv[idx] << 16) | (mv[idx + 1] << 8) | mv[idx + 2]
    idx += 3
    out = bytearray()
    n = len(mv)
    while idx < n and mv[idx] < 0xFC:
        cb1 = mv[idx]
        idx += 1
        if cb1 >= 0xE0:
            plain_count = ((cb1 & 0x1F) << 2) + 4
            copy_count = 0
            copy_offset = 0
        elif cb1 >= 0xC0:
            cb2 = mv[idx]
            cb3 = mv[idx + 1]
            cb4 = mv[idx + 2]
            idx += 3
            plain_count = cb1 & 3
            copy_count = ((cb1 & 0x0C) << 6) + cb4 + 5
            copy_offset = ((cb1 & 0x10) << 12) + (cb2 << 8) + cb3 + 1
        elif cb1 >= 0x80:
            cb2 = mv[idx]
            cb3 = mv[idx + 1]
            idx += 2
            plain_count = (cb2 & 0xC0) >> 6
            copy_count = (cb1 & 0x3F) + 4
            copy_offset = ((cb2 & 0x3F) << 8) + cb3 + 1
        else:
            cb2 = mv[idx]
            idx += 1
            plain_count = cb1 & 3
            copy_count = ((cb1 & 0x1C) >> 2) + 3
            copy_offset = ((cb1 & 0x60) << 3) + cb2 + 1

        if plain_count:
            out += mv[idx:idx + plain_count]
            idx += plain_count
        if copy_count:
            m_pos = len(out) - copy_offset
            if m_pos < 0:
                raise ExtractError("refpack: bad back-reference")
            if m_pos + copy_count <= len(out):
                out += out[m_pos:m_pos + copy_count]
            else:
                dist = len(out) - m_pos
                pat = bytes(out[m_pos:])
                reps = (copy_count + dist - 1) // dist
                out += (pat * reps)[:copy_count]

    if idx < n and len(out) < out_len:
        plain_count = mv[idx] & 3
        idx += 1
        out += mv[idx:idx + plain_count]
        idx += plain_count
    return bytes(out[:out_len]) if len(out) >= out_len else bytes(out)


# --------------------------------------------------------------------------
# MiniLZO LZO1X decompression (port of minilzo.c lzo1x_decompress)
# --------------------------------------------------------------------------
def lzo1x_decompress(src: bytes | memoryview) -> bytes:
    mv = memoryview(src)
    n = len(mv)
    if n == 0:
        raise ExtractError("lzo: empty input")
    ip = 0
    out = bytearray()

    def need_ip(k: int):
        if ip + k > n:
            raise ExtractError("lzo: input overrun")

    def copy_literals(t: int):
        nonlocal ip
        need_ip(t)
        out.extend(mv[ip:ip + t])
        ip += t

    def copy_match(m_pos: int, t: int):
        # total copied = t + 2 bytes, exactly like LZO do/while after 2 bytes
        nonlocal ip
        total = t + 2
        if m_pos < 0:
            raise ExtractError("lzo: bad lookbehind")
        if m_pos + total <= len(out):
            out.extend(out[m_pos:m_pos + total])
        else:
            dist = len(out) - m_pos
            if dist <= 0:
                raise ExtractError("lzo: invalid overlap")
            pat = bytes(out[m_pos:])
            reps = (total + dist - 1) // dist
            out.extend((pat * reps)[:total])

    def do_match(t: int):
        """Handle a match token; returns ('eof', None) or ('ok', match_done_t)."""
        nonlocal ip
        if t >= 64:
            need_ip(1)
            m_pos = len(out) - 1 - ((t >> 2) & 7) - (mv[ip] << 3)
            ip += 1
            t2 = (t >> 5) - 1
            copy_match(m_pos, t2)
            return False
        elif t >= 32:
            t &= 31
            if t == 0:
                while ip < n and mv[ip] == 0:
                    t += 255
                    ip += 1
                need_ip(1)
                t += 31 + mv[ip]
                ip += 1
            need_ip(2)
            m_pos = len(out) - 1 - (struct.unpack_from("<H", mv, ip)[0] >> 2)
            ip += 2
            copy_match(m_pos, t)
            return False
        elif t >= 16:
            m_pos = len(out) - ((t & 8) << 11)
            t &= 7
            if t == 0:
                while ip < n and mv[ip] == 0:
                    t += 255
                    ip += 1
                need_ip(1)
                t += 7 + mv[ip]
                ip += 1
            need_ip(2)
            m_pos -= struct.unpack_from("<H", mv, ip)[0] >> 2
            ip += 2
            if m_pos == len(out):
                return True
            m_pos -= 0x4000
            copy_match(m_pos, t)
            return False
        else:
            # short match (t < 16): two bytes only (used after first literal run)
            need_ip(1)
            m_pos = len(out) - 1 - (t >> 2) - (mv[ip] << 2)
            ip += 1
            if m_pos < 0:
                raise ExtractError("lzo: bad lookbehind")
            out.extend(out[m_pos:m_pos + 2])
            return False

    # The label flow translated with a tiny state machine.
    state = "start"
    t = 0
    need_ip(1)
    if mv[ip] > 17:
        t = mv[ip] - 17
        ip += 1
        if t < 4:
            state = "match_next"
        else:
            copy_literals(t)
            state = "first_literal_run"
    else:
        state = "top"

    while True:
        if state == "top":
            need_ip(1)
            t = mv[ip]
            ip += 1
            if t >= 16:
                state = "match"
                continue
            if t == 0:
                while ip < n and mv[ip] == 0:
                    t += 255
                    ip += 1
                need_ip(1)
                t += 15 + mv[ip]
                ip += 1
            t += 3
            copy_literals(t)
            state = "first_literal_run"

        elif state == "first_literal_run":
            need_ip(1)
            t = mv[ip]
            ip += 1
            if t >= 16:
                state = "match"
                continue
            need_ip(1)
            m_pos = len(out) - (1 + 0x800) - (t >> 2) - (mv[ip] << 2)
            ip += 1
            if m_pos < 0:
                raise ExtractError("lzo: bad lookbehind")
            out.extend(out[m_pos:m_pos + 3])
            state = "match_done"

        elif state == "match":
            eof = do_match(t)
            if eof:
                return bytes(out)
            state = "match_done"

        elif state == "match_done":
            t = mv[ip - 2] & 3
            if t == 0:
                state = "top"
                continue
            state = "match_next"

        elif state == "match_next":
            copy_literals(t)
            need_ip(1)
            t = mv[ip]
            ip += 1
            state = "match"


# --------------------------------------------------------------------------
# GZBuffer image / sprite decoding
# --------------------------------------------------------------------------
def rgb565_to_rgba(v: int, trans: int | None) -> tuple[int, int, int, int]:
    r = (v >> 8) & 0xF8
    g = (v >> 3) & 0xFC
    b = (v << 3) & 0xF8
    a = 0 if (trans is not None and v == trans) else 255
    return r, g, b, a


def rgb555_to_rgba(v: int, trans: int | None) -> tuple[int, int, int, int]:
    r = (v >> 7) & 0xF8
    g = (v >> 2) & 0xF8
    b = (v << 3) & 0xF8
    a = 0 if (trans is not None and v == trans) else 255
    return r, g, b, a


def pixels_to_image(data: bytes, w: int, h: int, color: int, trans: int | None = None) -> Image.Image:
    if color == 7:  # RGB565
        vals = struct.unpack_from(f"<{w*h}H", data, 0)
        rgba = bytearray()
        for v in vals:
            r = (v >> 8) & 0xF8
            g = (v >> 3) & 0xFC
            b = (v << 3) & 0xF8
            rgba += bytes((r, g, b, 0 if (trans is not None and v == trans) else 255))
        return Image.frombytes("RGBA", (w, h), bytes(rgba))
    if color == 5:  # RGB555
        vals = struct.unpack_from(f"<{w*h}H", data, 0)
        rgba = bytearray()
        for v in vals:
            r = (v >> 7) & 0xF8
            g = (v >> 2) & 0xF8
            b = (v << 3) & 0xF8
            rgba += bytes((r, g, b, 0 if (trans is not None and v == trans) else 255))
        return Image.frombytes("RGBA", (w, h), bytes(rgba))
    if color == 3:  # 8-bit grayscale mask (inverted brightness like extractor)
        rgba = bytearray()
        for v in data[:w * h]:
            grad = (~v) & 0xFF
            rgba += bytes((grad, grad, grad, 255))
        return Image.frombytes("RGBA", (w, h), bytes(rgba))
    if color == 14:  # ARGB32? fallback 32-bit BGRA
        return Image.frombuffer("RGBA", (w, h), data[:w * h * 4], "raw", "BGRA", 0, 1).copy()
    if color == 15:  # BGRA32
        return Image.frombuffer("RGBA", (w, h), data[:w * h * 4], "raw", "BGRA", 0, 1).copy()
    raise ExtractError(f"unsupported color type {color}")


def _rgb565_full(v: int) -> tuple[int, int, int]:
    return (((v >> 11) & 0x1F) * 255 // 31,
            ((v >> 5) & 0x3F) * 255 // 63,
            (v & 0x1F) * 255 // 31)


def _rgb555_full(v: int) -> tuple[int, int, int]:
    return (((v >> 10) & 0x1F) * 255 // 31,
            ((v >> 5) & 0x1F) * 255 // 31,
            (v & 0x1F) * 255 // 31)


def is_sc3u_sprite_payload(payload: bytes) -> bool:
    if len(payload) < 0x18:
        return False
    if struct.unpack_from("<H", payload, 0x14)[0] != 0xFB10:
        return False
    d0, d1, w, h, d4 = struct.unpack_from("<IIIII", payload, 0)
    return w > 0 and h > 0 and d4 <= len(payload) and (d4 + 16 == len(payload) or d4 == len(payload))


def decode_sc3u_sprite(payload: bytes) -> Decoded:
    """Decode SimCity 3000 Unlimited / World Edition sprite records.

    20-byte header: dword0 = format code in bits 8..15, dword1 = flags,
    dword2 = width, dword3 = height, dword4 = stream length + 4.
    At +0x14 there is a RefPack/QFS stream.
    """
    d0, d1, w, h, d4 = struct.unpack_from("<IIIII", payload, 0)
    fmt = (d0 >> 8) & 0xFF
    stream = payload[0x14:0x14 + max(0, d4 - 4)] if d4 >= 4 else payload[0x14:]
    raw = refpack_decompress(stream)
    if fmt == 0:
        # 8-bit coverage / alpha mask, row-major top-down, values 0..31.
        if len(raw) < w * h:
            raise ExtractError(f"sc3u sprite: alpha size {len(raw)} < {w*h}")
        vals = raw[:w * h]
        rgba = bytearray(w * h * 4)
        for i, v in enumerate(vals):
            a = min(255, v * 255 // 31)
            rgba[i * 4:i * 4 + 4] = bytes((255, 255, 255, a))
        im = Image.frombytes("RGBA", (w, h), bytes(rgba))
        return Decoded("sprite", w, h, "alpha8", "refpack", image=im, raw_bytes=bytes(vals))
    if fmt == 1:
        # Self-describing span sprite block.
        if len(raw) < 16:
            raise ExtractError("sc3u sprite: span block too short")
        total, bw, bh, a, b, key, pad = struct.unpack_from("<IHHHHHH", raw, 0)
        if len(raw) < 16 + bh * 8:
            raise ExtractError("sc3u sprite: span row table truncated")
        rows = []
        for y in range(bh):
            off, x, fl = struct.unpack_from("<IHH", raw, 16 + y * 8)
            rows.append((off, x, fl & 0x7FFF))
        data_start = 16 + bh * 8
        rgba = bytearray(bw * bh * 4)
        conv = _rgb555_full if (key == 0x7C1F or b == 5) else _rgb565_full
        for y, (off, x, n) in enumerate(rows):
            base = data_start + off * 2
            if base + n * 2 > len(raw):
                raise ExtractError("sc3u sprite: span pixel data overrun")
            row_vals = struct.unpack_from(f"<{n}H", raw, base)
            for i, v in enumerate(row_vals):
                if v == key:
                    continue
                px = x + i
                if px >= bw:
                    continue
                r, g, bl = conv(v)
                dst = (y * bw + px) * 4
                rgba[dst:dst + 4] = bytes((r, g, bl, 255))
        im = Image.frombytes("RGBA", (bw, bh), bytes(rgba))
        return Decoded("sprite", bw, bh, "rgb555" if conv is _rgb555_full else "rgb565", "refpack", image=im, raw_bytes=raw)
    raise ExtractError(f"sc3u sprite: unknown format code {fmt} (dword1={d1:#x})")


@dataclass
class Decoded:
    kind: str
    width: int
    height: int
    color: str
    compression: str
    image: Image.Image | None = None
    bmp_bytes: bytes | None = None
    raw_bytes: bytes | None = None


def decode_gzbuffer_image(payload: bytes) -> Decoded:
    # Uncompressed BMP (SC3K first edition)
    if len(payload) >= 6 and payload[:2] == b"BM" and struct.unpack_from("<I", payload, 2)[0] > 0:
        im = Image.open(__import__("io").BytesIO(payload))
        im.load()
        rgba = im.convert("RGBA")
        # In SC3K BMPs pure magenta is the transparent colour key.
        pix = rgba.load()
        for yy in range(rgba.height):
            for xx in range(rgba.width):
                r, g, b, a = pix[xx, yy]
                if r == 255 and g == 0 and b == 255:
                    pix[xx, yy] = (r, g, b, 0)
        return Decoded("image", im.width, im.height, "bmp24", "none", image=rgba, bmp_bytes=payload)
    # RefPack compressed SC3U image: 5 dwords header + 4-byte extra length
    if len(payload) < 24:
        raise ExtractError("image: payload too short")
    bpp, csize, w, h, ctype = struct.unpack_from("<IIIII", payload, 0)
    if bpp not in (1, 2, 3, 4) or w == 0 or h == 0:
        raise ExtractError(f"image: bad header bpp={bpp} {w}x{h}")
    # Image data starts at offset 24 (the 4 bytes at +20 are an extra length field).
    comp = payload[24:]
    raw = refpack_decompress(comp)
    # ctColorPal8 (3) is one index byte per pixel with a generated gradient
    # palette (see gzbufferimg.pas): the byte-per-pixel header field is not
    # reliable for it (SC3U writes 2), so size it as 8-bit.
    expected = w * h if ctype == 3 else w * h * bpp
    if len(raw) < expected:
        raise ExtractError(f"image: decoded size {len(raw)} != {expected}")
    if ctype == 3:
        im = pixels_to_image(raw[:w * h], w, h, 3)
    else:
        if len(raw) < expected:
            raise ExtractError(f"image: decoded size {len(raw)} != {expected}")
        if ctype not in (5, 7):
            raise ExtractError(f"image: unsupported color type {ctype}")
        im = pixels_to_image(raw[:expected], w, h, ctype, GZ_TRANSPARENT16)
    return Decoded("image", w, h, COLOR_NAMES.get(ctype, str(ctype)), "refpack", image=im, raw_bytes=raw)


def decode_gzbuffer_sprite(payload: bytes, treat_as_sprite: bool = True) -> Decoded:
    if len(payload) < 16:
        raise ExtractError("sprite: payload too short")
    color_type, has_header, unk1, comp_method, w, h = struct.unpack_from("<BBHIII", payload, 0)
    # Detect compression
    comp_kind = "unknown"
    comp_data = None
    if len(payload) >= 22:
        v1, v2 = struct.unpack_from("<IH", payload, 16)
        # RefPack: u32 compressed length + u16 0xFB10
        if v2 == 0xFB10 and v1 == len(payload) - 16:
            comp_kind = "refpack"
            comp_data = payload[20:]
        else:
            u_len, c_len = struct.unpack_from("<II", payload, 16)
            if c_len == len(payload) - 16 and u_len > 0:
                comp_kind = "minilzo"
                comp_data = payload[24:]
    if comp_data is None:
        raise ExtractError(f"sprite: cannot detect compression (color={color_type} {w}x{h} hdr={has_header} method={comp_method:#x})")
    if comp_kind == "refpack":
        raw = refpack_decompress(comp_data)
    else:
        raw = lzo1x_decompress(comp_data)

    if has_header:
        if color_type not in (7, 5, 6, 8):
            raise ExtractError(f"sprite: unsupported color type {color_type} with header")
        if len(raw) < 16:
            raise ExtractError("sprite: raw header too short")
        data_len, rw, rh, unk1b, rcolor, trans, unk2 = struct.unpack_from("<IHHHHHH", raw, 0)
        if rw != w or rh != h:
            # trust compressed header dimensions if mismatch? raise
            raise ExtractError(f"sprite: dimension mismatch {w}x{h} vs {rw}x{rh}")
        stride_entries = []
        pos = 16
        for _ in range(h):
            cur_idx, st_begin, st_width = struct.unpack_from("<IHH", raw, pos)
            pos += 8
            stride_entries.append((cur_idx, st_begin, st_width))
        pixels = bytearray(w * h * 2)
        # Fill default transparent color
        trans_bytes = struct.pack("<H", trans)
        pixels[:] = trans_bytes * (w * h)
        pr_idx = pos
        w_idx = 0
        for y in range(h):
            cur_idx, st_begin, st_width_raw = stride_entries[y]
            st_width = st_width_raw & 0x7FFF
            # write pixels from raw data (pr_idx) into row
            nbytes = st_width * 2
            if pr_idx + nbytes > len(raw):
                raise ExtractError("sprite: stride data overrun")
            start = (w_idx + st_begin) * 2
            pixels[start:start + nbytes] = raw[pr_idx:pr_idx + nbytes]
            pr_idx += nbytes
            w_idx += w
        im = pixels_to_image(bytes(pixels), w, h, rcolor if rcolor else color_type, trans)
        return Decoded("sprite", w, h, COLOR_NAMES.get(rcolor if rcolor else color_type, str(color_type)), comp_kind, image=im, raw_bytes=bytes(pixels))
    else:
        if color_type != 3:
            raise ExtractError(f"sprite: mask/raw unsupported color type {color_type}")
        im = pixels_to_image(raw[:w * h], w, h, 3)
        return Decoded("sprite", w, h, "pal8", comp_kind, image=im, raw_bytes=raw[:w * h])


def decode_bld_image(payload: bytes) -> Decoded | None:
    """SimCity 3000 Unlimited Building Architect `.bld` embedded images.

    - type 0xE3F87B0E: 8-byte header (u16 format, u16 width, u16 height, u32 stream size)
      followed by a RefPack stream of width*height RGB565 pixels (0xF81F transparent).
    - type 0xE3F87B10: header + RefPack stream of 256x256 BGRA.
    """
    if len(payload) < 12:
        return None
    fmt, w, h, size = struct.unpack_from("<HHHI", payload, 0)
    pos = payload.find(b"\x10\xfb")
    if pos < 0:
        return None
    if fmt == 0x07F0:
        raw = refpack_decompress(payload[pos:])
        if len(raw) < w * h * 2:
            return None
        im = pixels_to_image(raw[:w * h * 2], w, h, 7, 0xF81F)
        return Decoded("bld", w, h, "rgb565", "refpack", image=im, raw_bytes=raw[:w * h * 2])
    if fmt == 0x0EF1:
        raw = refpack_decompress(payload[pos:])
        if len(raw) < 256 * 256 * 4:
            return None
        im = Image.frombuffer("RGBA", (256, 256), raw[:256 * 256 * 4], "raw", "BGRA", 0, 1).copy()
        return Decoded("bld", 256, 256, "bgra32", "refpack", image=im, raw_bytes=raw[:256 * 256 * 4])
    return None


# --------------------------------------------------------------------------
# Extraction driver
# --------------------------------------------------------------------------
@dataclass
class ManifestEntry:
    archive: str
    kind: str
    group: str
    instance: str
    rtype: str
    width: int
    height: int
    color: str
    compression: str
    file: str
    bytes: int


def safe_name(s: str) -> str:
    return "".join(c if c.isalnum() or c in "-_." else "_" for c in s)


def extract_archive(path: Path, out_root: Path, write_bmp: bool = False, write_raw: bool = False) -> tuple[list[ManifestEntry], list[dict]]:
    data = path.read_bytes()
    try:
        records = read_ixf_index(data)
    except ExtractError as e:
        # Not an IXF/DBPF archive (e.g. raw .dat blobs): skip silently.
        if "invalid IXF signature" in str(e):
            return [], []
        raise
    rel = path.name
    out_dir = out_root / "sprites" / safe_name(path.stem)
    entries: list[ManifestEntry] = []
    errors: list[dict] = []
    bld_lod: dict[int, int] = {}
    for rec in records:
        payload = data[rec.offset:rec.offset + rec.length]
        if rec.rtype in (0xE3F87B0E, 0xE3F87B10):
            try:
                decoded = decode_bld_image(payload)
                if decoded is None:
                    continue
            except Exception as e:  # noqa: BLE001
                errors.append({"archive": str(path), "group": f"{rec.group:08X}", "instance": f"{rec.instance:08X}",
                               "rtype": f"{rec.rtype:08X}", "length": rec.length, "error": str(e)})
                continue
            kind = "bld"
        elif rec.rtype not in (RT_IMAGE, RT_SPRITE, RT_SJS_SPRITE):
            continue
        else:
            try:
                kind = "sprite" if rec.rtype in (RT_SPRITE, RT_SJS_SPRITE) else "image"
                if kind == "image":
                    # Raw BMP, SC3U RefPack image, or a mislabeled sprite.
                    if len(payload) >= 6 and payload[:2] == b"BM":
                        decoded = decode_gzbuffer_image(payload)
                    elif len(payload) >= 4 and struct.unpack_from("<I", payload, 0)[0] == 2:
                        decoded = decode_gzbuffer_image(payload)
                    else:
                        decoded = decode_gzbuffer_sprite(payload, treat_as_sprite=True)
                else:
                    if is_sc3u_sprite_payload(payload):
                        decoded = decode_sc3u_sprite(payload)
                    else:
                        decoded = decode_gzbuffer_sprite(payload)
            except Exception as e:  # noqa: BLE001
                errors.append({
                    "archive": str(path), "group": f"{rec.group:08X}", "instance": f"{rec.instance:08X}",
                    "rtype": f"{rec.rtype:08X}", "length": rec.length, "error": str(e),
                })
                continue
        if decoded.kind == "image":
            subdir = "images"
        elif decoded.kind == "bld":
            subdir = "bld"
        else:
            subdir = "sprites"
        d = out_root / subdir / safe_name(path.stem.lower())
        d.mkdir(parents=True, exist_ok=True)
        fname = f"{decoded.kind}_{rec.group:08X}_{rec.instance:08X}"
        suffix = ""
        if decoded.kind == "bld":
            # The two LOD records of a building carry instance 0; number them in order.
            lod = bld_lod.get(rec.group, 0)
            bld_lod[rec.group] = lod + 1
            suffix = f"_lod{lod}"
            fname += suffix
        out_file = d / (fname + ".png")
        if decoded.image is not None:
            decoded.image.save(out_file, "PNG", optimize=False, compress_level=6)
        if write_bmp:
            decoded.image.save(d / (fname + ".bmp"), "BMP")
        if write_raw and decoded.raw_bytes is not None:
            (d / (fname + ".raw")).write_bytes(decoded.raw_bytes)
        entries.append(_write_entry(decoded, rec, path, out_root, suffix))
    return entries, errors


SUB_PREFIX = [
    ("res/ui/shared/cursors/", "Res/UI/Shared/Cursors"),
    ("res/ba/ui/", "Res/BA/UI"),
    ("res/ba/paints/", "Res/BA/PAINTS"),
    ("res/ba/details/", "Res/BA/DETAILS"),
    ("res/ba/props/", "Res/BA/PROPS"),
    ("apps/bacustom/", "Apps/BACustom"),
    ("apps/scenariocreator/presenters/", "Apps/ScenarioCreator/Presenters"),
    ("res/ui/shared/movies/", "Res/UI/Shared/MOVIES"),
    ("res/dirt/palette/", "Res/Dirt/Palette"),
]


def _rel_label(path: Path) -> str | None:
    """Map a loose image path to a clean subfolder name, or None to skip it."""
    low = "/" + path.as_posix().lower()
    for prefix, name in SUB_PREFIX:
        if prefix in low:
            return name
    return "Loose"


def find_archives(input_path: Path) -> list[Path]:
    if input_path.is_file():
        return [input_path]
    result = []
    for ext in ("*.DAT", "*.dat", "*.IXF", "*.ixf", "*.bld", "*.BLD"):
        result.extend(input_path.rglob(ext))
    return sorted(set(result))


def extract_loose_images(input_path: Path, out_root: Path) -> tuple[list[ManifestEntry], list[dict]]:
    entries: list[ManifestEntry] = []
    errors: list[dict] = []
    exts = {".bmp", ".cur", ".jpg", ".jpeg", ".png", ".tga", ".ico"}
    files = [input_path] if input_path.is_file() else [p for p in input_path.rglob("*") if p.suffix.lower() in exts]
    for f in sorted(files):
        low = f.as_posix().lower()
        if "/res/sound/" in low or "/res/text/" in low:
            continue
        label = _rel_label(f)
        if label is None:
            continue
        try:
            if f.suffix.lower() == ".tga":
                try:
                    im = Image.open(f)
                    im.load()
                    if im.mode != "RGBA":
                        im = im.convert("RGBA")
                except Exception:  # noqa: BLE001
                    # Some TGA files need manual decoding; let the error surface in the manifest.
                    raise
            else:
                im = Image.open(f)
                im.load()
                im = im.convert("RGBA" if im.mode in ("P", "RGBA", "LA") else "RGB")
        except Exception as e:  # noqa: BLE001
            errors.append({"archive": str(f), "error": f"loose image: {e}"})
            continue
        d = out_root / "images" / label
        d.mkdir(parents=True, exist_ok=True)
        out_file = d / (safe_name(f.stem) + ".png")
        if out_file.exists():
            # disambiguate same-named files from different folders
            tag = safe_name(f.parent.name)
            out_file = d / (safe_name(f.stem) + "_" + tag + ".png")
            n = 2
            while out_file.exists():
                out_file = d / (safe_name(f.stem) + "_" + tag + str(n) + ".png")
                n += 1
        im.save(out_file, "PNG")
        entries.append(ManifestEntry(
            archive=f.name, kind="image", group=label, instance=f.stem[:40], rtype="LOOSE",
            width=im.width, height=im.height, color=im.mode.lower(), compression="none",
            file=str(out_file.relative_to(out_root)), bytes=out_file.stat().st_size,
        ))
    return entries, errors


def _write_entry(decoded: Decoded, rec: IxfRecord, path: Path, out_root: Path, fname_suffix: str = "") -> ManifestEntry:
    if decoded.kind == "image":
        subdir = "images"
    elif decoded.kind == "bld":
        subdir = "bld"
    else:
        subdir = "sprites"
    d = out_root / subdir / safe_name(path.stem.lower())
    d.mkdir(parents=True, exist_ok=True)
    fname = f"{decoded.kind}_{rec.group:08X}_{rec.instance:08X}{fname_suffix}"
    out_file = d / (fname + ".png")
    if decoded.image is not None:
        decoded.image.save(out_file, "PNG", optimize=False, compress_level=6)
    if WRITE_BMP:
        decoded.image.save(d / (fname + ".bmp"), "BMP")
    if WRITE_RAW and decoded.raw_bytes is not None:
        (d / (fname + ".raw")).write_bytes(decoded.raw_bytes)
    return ManifestEntry(
        archive=str(path.name), kind=decoded.kind, group=f"{rec.group:08X}", instance=f"{rec.instance:08X}",
        rtype=f"{rec.rtype:08X}", width=decoded.width, height=decoded.height,
        color=decoded.color, compression=decoded.compression,
        file=str(out_file.relative_to(out_root)), bytes=out_file.stat().st_size if out_file.exists() else 0,
    )


def main(argv: list[str] | None = None) -> int:
    global WRITE_RAW, WRITE_BMP
    ap = argparse.ArgumentParser(description="Extract SimCity 3000 / Unlimited sprites and images")
    ap.add_argument("input", type=Path, nargs="+", help="SC3 game folder, Res folder, resource .DAT/.IXF/.bld, or image file")
    ap.add_argument("output", type=Path, help="Output directory")
    ap.add_argument("--bmp", action="store_true", help="Also write BMP copies")
    ap.add_argument("--raw", action="store_true", help="Also write raw decoded pixel data")
    args = ap.parse_args(argv)
    WRITE_RAW, WRITE_BMP = args.raw, args.bmp

    # Prefer rglob from the Res roots; avoid walking the whole game tree twice.
    archives: list[Path] = []
    for inp in args.input:
        if inp.is_file():
            if inp.suffix.lower() in (".bmp", ".cur", ".jpg", ".jpeg", ".png", ".tga", ".ico"):
                continue
            archives.append(inp)
        else:
            for ext in ("*.DAT", "*.dat", "*.IXF", "*.ixf", "*.bld", "*.BLD"):
                archives.extend(inp.rglob(ext))
    archives = sorted(set(archives))
    if not archives:
        print("No .DAT / .IXF / .bld archives found", file=sys.stderr)
        return 1
    args.output.mkdir(parents=True, exist_ok=True)
    all_entries: list[ManifestEntry] = []
    all_errors: list[dict] = []
    for a in archives:
        try:
            entries, errors = extract_archive(a, args.output)
        except Exception as e:  # noqa: BLE001
            all_errors.append({"archive": str(a), "error": f"archive: {e}"})
            print(f"! {a}: {e}", file=sys.stderr)
            continue
        all_entries.extend(entries)
        all_errors.extend(errors)
        if entries or errors:
            print(f"{a}: {len(entries)} graphics, {len(errors)} errors")
    for inp in args.input:
        if inp.is_file():
            if inp.suffix.lower() in (".bmp", ".cur", ".jpg", ".jpeg", ".png", ".tga", ".ico"):
                loose_in = inp
            else:
                continue
        else:
            # Loose images live inside the same game tree: SC3 / Res / etc.
            cur = inp
            for _ in range(4):
                if (cur / "Res").is_dir() or (cur / "Apps").is_dir() or (cur / "Game").is_dir():
                    break
                if cur.parent == cur:
                    break
                cur = cur.parent
            loose_in = cur
        entries, errors = extract_loose_images(loose_in, args.output)
        all_entries.extend(entries)
        all_errors.extend(errors)
        print(f"loose images from {loose_in}: {len(entries)}, {len(errors)} errors")

    manifest = {
        "source": [str(x) for x in args.input],
        "archives": len(archives),
        "count": len(all_entries),
        "sprites": sum(1 for e in all_entries if e.kind == "sprite"),
        "images": sum(1 for e in all_entries if e.kind == "image"),
        "bld": sum(1 for e in all_entries if e.kind == "bld"),
        "entries": [asdict(e) for e in all_entries],
        "errors": all_errors,
    }
    (args.output / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"Done: {manifest['count']} graphics ({manifest['sprites']} sprites, {manifest['images']} images, {manifest['bld']} bld), {len(all_errors)} errors")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
