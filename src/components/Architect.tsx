'use client';

// ---------------------------------------------------------------------------
// Building Architect Plus (WP-08, cap. 34): editor a blocchi dell'edificio.
// Griglia del footprint con 3 piani di modifica (Bottom, Left, Right), 6
// livelli, 14 materiali × 4 rotazioni, strumenti Single / Line / Plane,
// Paint (riempi o pennello), Detail (decal), Props (arredi), copia/incolla,
// rotazione, undo, Nuovo / Carica / Salva / Condividi. Il progetto si vede
// in anteprima con lo sprite procedurale di sprites.ts (stesso disegno in
// città) e resta nel salvataggio della città.
// ---------------------------------------------------------------------------

import { useEffect, useRef, useState } from 'react';
import type { City, CustomBuilding } from '@/game/city';
import {
  DESIGN_DECALS, DESIGN_MAX_LEVELS, DESIGN_MATERIALS, DESIGN_PLANES, DESIGN_PROPS,
  blockAt, cloneDesign, emptyDesign, paintBlocks, resizeDesign, rotateDesign, withBlock, withBlockLine, withDecal, withProp,
  type BuildingDesign, type DesignCell,
} from '@/game/design';
import { encodeBuildingShare } from '@/game/share';
import { getDesignSprite } from './sprites';

type Tool = 'single' | 'line' | 'plane' | 'paint' | 'detail' | 'props' | 'erase';

export interface ArchitectProps {
  city: City;
  onNotice: (msg: string) => void;
  onPlace: (id: number) => void;
  onShare: (code: string, what: string) => void;
  /** notifica al genitore che la città è cambiata (salvataggio e ridisegno) */
  onChange: () => void;
}

const TOOL_LABEL: Record<Tool, string> = {
  single: 'Single block', line: 'Line', plane: 'Plane', paint: 'Paint', detail: 'Detail', props: 'Props', erase: 'Erase',
};

export default function Architect({ city, onNotice, onPlace, onShare, onChange }: ArchitectProps) {
  const [design, setDesign] = useState<BuildingDesign>(() => emptyDesign(1));
  const [history, setHistory] = useState<BuildingDesign[]>([]);
  const [clipboard, setClipboard] = useState<Omit<CustomBuilding, 'id'> | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loadId, setLoadId] = useState<number | ''>('');
  // campi del progetto
  const [name, setName] = useState('My Tower');
  const [architect, setArchitect] = useState('');
  const [desc, setDesc] = useState('');
  const [height, setHeight] = useState(60);
  const [color, setColor] = useState('#c8d6e2');
  const [accent, setAccent] = useState('#3f7fb0');
  const [cost, setCost] = useState(500);
  const [upkeep, setUpkeep] = useState(10);
  const [jobs, setJobs] = useState(0);
  const [power, setPower] = useState(0);
  const [water, setWater] = useState(0);
  const [pollution, setPollution] = useState(0);
  const [landmark, setLandmark] = useState(false);
  // strumenti dell'editor
  const [plane, setPlane] = useState<0 | 1 | 2>(0);
  const [level, setLevel] = useState(0);
  const [tool, setTool] = useState<Tool>('single');
  const [material, setMaterial] = useState(0);
  const [rot, setRot] = useState<0 | 1 | 2 | 3>(0);
  const [decal, setDecal] = useState(0);
  const [prop, setProp] = useState(0);
  const [paintFill, setPaintFill] = useState(false);
  const [lineStart, setLineStart] = useState<{ r: number; c: number } | null>(null);
  const previewRef = useRef<HTMLCanvasElement | null>(null);

  const size = design.size;

  // anteprima 2.5D: lo stesso sprite che si disegna in città
  useEffect(() => {
    const cv = previewRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
    if (cv.width !== cv.clientWidth * dpr || cv.height !== cv.clientHeight * dpr) {
      cv.width = Math.max(1, cv.clientWidth * dpr);
      cv.height = Math.max(1, cv.clientHeight * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cv.clientWidth, cv.clientHeight);
    const sp = getDesignSprite(design, color, accent, height, size, 0);
    const sw = sp.canvas.width / sp.scale;
    const sh = sp.canvas.height / sp.scale;
    const k = Math.min((cv.clientWidth - 8) / sw, (cv.clientHeight - 8) / sh);
    if (k <= 0) return;
    const dx = (cv.clientWidth - sw * k) / 2;
    const dy = (cv.clientHeight - sh * k) / 2;
    ctx.drawImage(sp.canvas, dx, dy, sw * k, sh * k);
    // piano e livello in modifica
    ctx.fillStyle = 'rgba(20, 34, 64, 0.75)';
    ctx.font = '10px sans-serif';
    ctx.fillText(`${DESIGN_PLANES[plane]} · level ${level + 1}`, 8, cv.clientHeight - 8);
  }, [design, color, accent, height, size, plane, level]);

  /** Applica una modifica al progetto, tenendo l'undo (ultime 30). */
  const apply = (next: BuildingDesign) => {
    if (next === design) return;
    setHistory((h) => [...h.slice(-29), design]);
    setDesign(next);
  };

  const cellBlock = (r: number, c: number) => blockAt(design, plane, r, c, level);
  const cellDecal = (r: number, c: number) => design.decals.some((d) => d.p === plane && d.r === r && d.c === c && d.l === level);
  const cellProp = (r: number, c: number) => design.props.find((p) => p.r === r && p.c === c) ?? null;

  const onClickCell = (r: number, c: number) => {
    const cell: DesignCell = { p: plane, r, c, l: level };
    if (tool === 'erase') {
      setLineStart(null);
      apply(withProp(withDecal(withBlock(design, cell, null), cell, null), r, c, null));
      return;
    }
    if (tool === 'detail') {
      apply(withDecal(design, cell, cellDecal(r, c) ? null : { d: decal, rot }));
      return;
    }
    if (tool === 'props') {
      apply(withProp(design, r, c, cellProp(r, c) ? null : { k: prop, rot }));
      return;
    }
    if (tool === 'paint') {
      if (paintFill) {
        const cells: DesignCell[] = design.blocks.map((b) => ({ p: b.p, r: b.r, c: b.c, l: b.l }));
        apply(paintBlocks(design, cells, material));
      } else {
        apply(paintBlocks(design, [cell], material));
      }
      return;
    }
    if (tool === 'line') {
      if (!lineStart) { setLineStart({ r, c }); return; }
      const cells: DesignCell[] = [];
      if (lineStart.r === r) {
        for (let x = Math.min(lineStart.c, c); x <= Math.max(lineStart.c, c); x++) cells.push({ p: plane, r, c: x, l: level });
      } else if (lineStart.c === c) {
        for (let y = Math.min(lineStart.r, r); y <= Math.max(lineStart.r, r); y++) cells.push({ p: plane, r: y, c, l: level });
      }
      setLineStart(null);
      if (cells.length) apply(withBlockLine(design, cells, { m: material, rot }));
      return;
    }
    if (tool === 'plane') {
      const cells: DesignCell[] = [];
      for (let rr = 0; rr < size; rr++) for (let cc = 0; cc < size; cc++) cells.push({ p: plane, r: rr, c: cc, l: level });
      apply(withBlockLine(design, cells, { m: material, rot }));
      return;
    }
    apply(withBlock(design, cell, { m: material, rot }));
  };

  const fields = (): Omit<CustomBuilding, 'id'> => ({
    name, size, height, color, accent, cost, upkeep, jobs, power, water, pollution, landmark,
    ...(architect.trim() ? { architect: architect.trim() } : {}),
    ...(desc.trim() ? { desc: desc.trim() } : {}),
    design: cloneDesign(design),
  });

  const saveDesign = (asNew: boolean) => {
    const def = fields();
    if (!asNew && editingId !== null) {
      const res = city.replaceCustomBuilding(editingId, def);
      if (!res.ok) { onNotice(res.message ?? 'Could not save the design.'); return; }
      onChange();
      onNotice(`Design updated: ${name.trim()} (${size}×${size}).`);
      return;
    }
    const res = city.addCustomBuilding(def);
    if (!res.ok || res.id === undefined) { onNotice(res.message ?? 'Could not save the design.'); return; }
    setEditingId(res.id);
    onChange();
    onNotice(`Design saved: ${name.trim()} (${size}×${size}).`);
  };

  const loadDesign = (id: number) => {
    const cb = city.customBuildings.find((b) => b.id === id);
    if (!cb) return;
    setEditingId(cb.id);
    setLoadId(cb.id);
    setName(cb.name);
    setArchitect(cb.architect ?? '');
    setDesc(cb.desc ?? '');
    setHeight(cb.height);
    setColor(cb.color);
    setAccent(cb.accent);
    setCost(cb.cost);
    setUpkeep(cb.upkeep);
    setJobs(cb.jobs);
    setPower(cb.power);
    setWater(cb.water);
    setPollution(cb.pollution);
    setLandmark(cb.landmark);
    setHistory((h) => [...h.slice(-29), design]);
    setDesign(cb.design ? cloneDesign(cb.design) : emptyDesign(cb.size));
    setLineStart(null);
    setPlane(0);
    setLevel(0);
    onNotice(`Loaded ${cb.name} in the editor.`);
  };

  const savedList = [...city.customBuildings].sort((a, b) => a.id - b.id);

  return (
    <div>
      {/* proprietà del progetto */}
      <div className="rounded-lg border border-[#9fb0e0] bg-white/65 p-2.5">
        <div className="flex items-center justify-between">
          <div className="text-xs font-bold text-[#142040]">Design a building</div>
          <span className="rounded bg-[#1b2852]/80 px-1.5 py-0.5 text-[9px] font-bold text-white">
            {editingId !== null ? `editing #${editingId}` : 'new design'}
          </span>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px] sm:grid-cols-3">
          <label className="col-span-2 block sm:col-span-1">
            <span className="mb-0.5 block text-[10px] text-[#3a4a78]">Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} className="w-full rounded border border-[#7f95d4] bg-white/80 px-2 py-1 text-[#17244c] outline-none focus:border-sky-500" />
          </label>
          <label className="block">
            <span className="mb-0.5 block text-[10px] text-[#3a4a78]">Architect</span>
            <input value={architect} onChange={(e) => setArchitect(e.target.value)} maxLength={30} placeholder="Your name" className="w-full rounded border border-[#7f95d4] bg-white/80 px-2 py-1 text-[#17244c] outline-none focus:border-sky-500" />
          </label>
          <label className="block">
            <span className="mb-0.5 block text-[10px] text-[#3a4a78]">Tile size</span>
            <select
              value={size}
              onChange={(e) => apply(resizeDesign(design, Number(e.target.value)))}
              className="w-full rounded border border-[#7f95d4] bg-white/80 px-1.5 py-1 text-[#17244c] outline-none focus:border-sky-500"
            >
              {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n} × {n}</option>)}
            </select>
          </label>
          <label className="col-span-2 block sm:col-span-3">
            <span className="mb-0.5 block text-[10px] text-[#3a4a78]">Description</span>
            <input value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={120} placeholder="What is this building for?" className="w-full rounded border border-[#7f95d4] bg-white/80 px-2 py-1 text-[#17244c] outline-none focus:border-sky-500" />
          </label>
        </div>
      </div>

      {/* editor a blocchi */}
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <div className="rounded-lg border border-[#9fb0e0] bg-white/65 p-2.5">
          <canvas ref={previewRef} aria-label="Building preview" className="h-40 w-full rounded border border-[#9fb0e0] bg-gradient-to-b from-[#dfe8fb] to-[#b9c8ea]" />
          <div className="mt-1.5 flex flex-wrap gap-1">
            {(DESIGN_PLANES.map((pn, i) => i as 0 | 1 | 2)).map((i) => (
              <button
                key={i}
                onClick={() => { setPlane(i); setLineStart(null); }}
                className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold capitalize transition ${plane === i ? 'border-[#d8a52a] bg-gradient-to-b from-[#ffe58a] to-[#f0c24e] text-[#3a2808]' : 'border-[#7f95d4] bg-white/70 text-[#1b2852] hover:bg-white'}`}
              >
                {DESIGN_PLANES[i]}
              </button>
            ))}
          </div>
          <div className="mt-1 flex flex-wrap gap-1">
            {Array.from({ length: DESIGN_MAX_LEVELS }, (_, i) => i).map((i) => (
              <button
                key={i}
                onClick={() => { setLevel(i); setLineStart(null); }}
                className={`h-5 w-6 rounded border text-[10px] font-bold transition ${level === i ? 'border-[#d8a52a] bg-[#f3c75b] text-[#3a2808]' : 'border-[#7f95d4] bg-white/70 text-[#1b2852] hover:bg-white'}`}
                title={`Level ${i + 1}`}
              >
                {i + 1}
              </button>
            ))}
          </div>
          <p className="mt-1 text-[10px] leading-snug text-[#4a5a84]">
            Bottom is the base footprint, Left and Right are the side walls. Levels 1–6 stack blocks upward;
            the design height sets how tall the building looks in the city.
          </p>
        </div>

        <div className="rounded-lg border border-[#9fb0e0] bg-white/65 p-2.5">
          <div className="flex flex-wrap gap-1">
            {(Object.keys(TOOL_LABEL) as Tool[]).map((t) => (
              <button
                key={t}
                onClick={() => { setTool(t); setLineStart(null); }}
                title={t === 'detail' ? 'Detail (decals)' : t === 'props' ? 'Props (street furniture)' : TOOL_LABEL[t]}
                className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold transition ${tool === t ? 'border-[#d8a52a] bg-gradient-to-b from-[#ffe58a] to-[#f0c24e] text-[#3a2808]' : 'border-[#7f95d4] bg-white/70 text-[#1b2852] hover:bg-white'}`}
              >
                {TOOL_LABEL[t]}
              </button>
            ))}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1">
            <button
              onClick={() => {
                if (!history.length) { onNotice('Nothing to undo.'); return; }
                setDesign(history[history.length - 1]);
                setHistory((h) => h.slice(0, -1));
              }}
              className="rounded border border-[#7f95d4] bg-white/70 px-1.5 py-0.5 text-[10px] font-semibold text-[#1b2852] transition hover:bg-white"
            >
              ↶ Undo
            </button>
            <button
              onClick={() => apply(rotateDesign(design, 1))}
              className="rounded border border-[#7f95d4] bg-white/70 px-1.5 py-0.5 text-[10px] font-semibold text-[#1b2852] transition hover:bg-white"
            >
              ⟳ Rotate 90°
            </button>
            <button
              onClick={() => { setClipboard(fields()); onNotice('Design copied: paste it in this or another city.'); }}
              className="rounded border border-[#7f95d4] bg-white/70 px-1.5 py-0.5 text-[10px] font-semibold text-[#1b2852] transition hover:bg-white"
            >
              ⧉ Copy
            </button>
            <button
              onClick={() => {
                if (!clipboard) { onNotice('Copy a design first.'); return; }
                const cb = clipboard;
                setHistory((h) => [...h.slice(-29), design]);
                setName(cb.name); setArchitect(cb.architect ?? ''); setDesc(cb.desc ?? '');
                setHeight(cb.height); setColor(cb.color); setAccent(cb.accent);
                setCost(cb.cost); setUpkeep(cb.upkeep); setJobs(cb.jobs); setPower(cb.power);
                setWater(cb.water); setPollution(cb.pollution); setLandmark(cb.landmark);
                setDesign(cb.design ? cloneDesign(cb.design) : emptyDesign(cb.size));
                setEditingId(null);
                setLineStart(null);
                onNotice(`Pasted ${cb.name}: save it to add the design.`);
              }}
              className="rounded border border-[#7f95d4] bg-white/70 px-1.5 py-0.5 text-[10px] font-semibold text-[#1b2852] transition hover:bg-white"
            >
              ⎘ Paste
            </button>
            <button
              onClick={() => {
                setHistory((h) => [...h.slice(-29), design]);
                setDesign(emptyDesign(size));
                setEditingId(null);
                setLineStart(null);
                onNotice('New empty design: the tile size stays.');
              }}
              className="rounded border border-[#7f95d4] bg-white/70 px-1.5 py-0.5 text-[10px] font-semibold text-[#1b2852] transition hover:bg-white"
            >
              ✧ New
            </button>
          </div>
          {/* materiali (14) */}
          {tool !== 'detail' && tool !== 'props' && tool !== 'erase' && (
            <div className="mt-1.5">
              <div className="mb-1 text-[9px] font-bold uppercase tracking-wide text-[#4a5a78]">
                {tool === 'paint' ? 'Paint material' : 'Block material'} · {DESIGN_MATERIALS[material]?.label}
              </div>
              <div className="flex flex-wrap gap-1">
                {DESIGN_MATERIALS.map((m, i) => (
                  <button
                    key={m.key}
                    onClick={() => setMaterial(i)}
                    title={m.label}
                    aria-label={m.label}
                    className={`h-5 w-5 rounded border-2 transition ${material === i ? 'border-[#f3c75b] shadow-inner' : 'border-white/60 hover:border-[#7f95d4]'}`}
                    style={{ background: `linear-gradient(135deg, ${m.color} 60%, ${m.accent} 60%)` }}
                  />
                ))}
              </div>
              {tool === 'paint' && (
                <label className="mt-1 flex items-center gap-1.5 text-[10px] text-[#2c3a60]">
                  <input type="checkbox" checked={paintFill} onChange={(e) => setPaintFill(e.target.checked)} className="accent-sky-500" />
                  Fill: paint every block of the design (off = paintbrush on one block)
                </label>
              )}
            </div>
          )}
          {tool === 'detail' && (
            <label className="mt-1.5 block text-[10px] text-[#3a4a78]">
              Decal
              <select value={decal} onChange={(e) => setDecal(Number(e.target.value))} className="mt-0.5 w-full rounded border border-[#7f95d4] bg-white/80 px-1.5 py-1 text-[#17244c]">
                {DESIGN_DECALS.map((d, i) => <option key={d} value={i}>{d}</option>)}
              </select>
            </label>
          )}
          {tool === 'props' && (
            <label className="mt-1.5 block text-[10px] text-[#3a4a78]">
              Prop
              <select value={prop} onChange={(e) => setProp(Number(e.target.value))} className="mt-0.5 w-full rounded border border-[#7f95d4] bg-white/80 px-1.5 py-1 text-[#17244c]">
                {DESIGN_PROPS.map((d, i) => <option key={d} value={i}>{d}</option>)}
              </select>
            </label>
          )}
          <div className="mt-1.5 flex items-center gap-1 text-[10px] text-[#3a4a78]">
            Rotation
            {([0, 1, 2, 3] as const).map((r) => (
              <button
                key={r}
                onClick={() => setRot(r)}
                className={`rounded border px-1.5 py-0.5 font-semibold transition ${rot === r ? 'border-[#d8a52a] bg-[#f3c75b] text-[#3a2808]' : 'border-[#7f95d4] bg-white/70 text-[#1b2852] hover:bg-white'}`}
              >
                {r * 90}°
              </button>
            ))}
          </div>
          {/* griglia del footprint */}
          <div className="mt-2">
            <div
              className="mx-auto grid gap-1"
              style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`, maxWidth: `${Math.min(100, size * 44)}px` }}
            >
              {Array.from({ length: size }, (_, r) => Array.from({ length: size }, (_, c) => {
                const b = cellBlock(r, c);
                const mat = b ? DESIGN_MATERIALS[b.m] : null;
                const dc = cellDecal(r, c);
                const pr = cellProp(r, c);
                const start = lineStart?.r === r && lineStart?.c === c;
                return (
                  <button
                    key={`${r}:${c}`}
                    onClick={() => onClickCell(r, c)}
                    title={`${DESIGN_PLANES[plane]} · row ${r + 1}, column ${c + 1}, level ${level + 1}${b ? ` · ${mat?.label}` : ''}`}
                    aria-label={`cell ${r + 1},${c + 1}`}
                    className={`relative flex h-8 items-center justify-center rounded border text-[9px] font-bold transition ${
                      start ? 'border-[#d8a52a] ring-2 ring-[#f3c75b]' : 'border-[#7f95d4]/70 hover:border-sky-500'
                    }`}
                    style={{ background: mat ? `linear-gradient(135deg, ${mat.color} 58%, ${mat.accent} 58%)` : 'rgba(255,255,255,0.55)' }}
                  >
                    <span className={mat ? 'text-white/90' : 'text-[#5a6890]'}>{mat ? b?.rot : '·'}</span>
                    {dc && <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-sky-500" />}
                    {pr && <span className="absolute bottom-0.5 left-0.5 h-1.5 w-1.5 rounded-full bg-emerald-500" />}
                  </button>
                );
              }))}
            </div>
            <p className="mt-1 text-[10px] leading-snug text-[#4a5a84]">
              {tool === 'line' && lineStart ? 'Line: click a cell in the same row or column.' : tool === 'line' ? 'Line: click the first cell, then the last.' : tool === 'plane' ? 'Plane: click a cell to fill the whole plane at this level.' : 'Click a cell to place the block (or decal, prop, erase) at this plane and level.'}
            </p>
          </div>
        </div>
      </div>

      {/* parametri e misure */}
      <div className="mt-2 rounded-lg border border-[#9fb0e0] bg-white/65 p-2.5">
        <div className="mb-1 border-b border-[#9fb0e0] pb-0.5 text-xs font-bold text-[#142040]">Building statistics</div>
        <div className="grid grid-cols-3 gap-1.5 text-[11px] sm:grid-cols-4">
          <label className="block">
            <span className="mb-0.5 block text-[10px] text-[#3a4a78]">Height (px)</span>
            <input type="number" min={28} max={130} value={height} onChange={(e) => setHeight(Number(e.target.value))} className="w-full rounded border border-[#7f95d4] bg-white/80 px-2 py-1 text-[#17244c] outline-none focus:border-sky-500" />
          </label>
          <label className="block">
            <span className="mb-0.5 block text-[10px] text-[#3a4a78]">Fallback wall</span>
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-7 w-full rounded border border-[#7f95d4] bg-white/80 px-1" />
          </label>
          <label className="block">
            <span className="mb-0.5 block text-[10px] text-[#3a4a78]">Accent</span>
            <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} className="h-7 w-full rounded border border-[#7f95d4] bg-white/80 px-1" />
          </label>
          <label className="block">
            <span className="mb-0.5 block text-[10px] text-[#3a4a78]">Cost (§)</span>
            <input type="number" min={0} max={100000} value={cost} onChange={(e) => setCost(Number(e.target.value))} className="w-full rounded border border-[#7f95d4] bg-white/80 px-2 py-1 text-[#17244c] outline-none focus:border-sky-500" />
          </label>
          <label className="block">
            <span className="mb-0.5 block text-[10px] text-[#3a4a78]">Upkeep (§/day)</span>
            <input type="number" min={0} max={2000} value={upkeep} onChange={(e) => setUpkeep(Number(e.target.value))} className="w-full rounded border border-[#7f95d4] bg-white/80 px-2 py-1 text-[#17244c] outline-none focus:border-sky-500" />
          </label>
          <label className="block">
            <span className="mb-0.5 block text-[10px] text-[#3a4a78]">Jobs</span>
            <input type="number" min={0} max={1000} value={jobs} onChange={(e) => setJobs(Number(e.target.value))} className="w-full rounded border border-[#7f95d4] bg-white/80 px-2 py-1 text-[#17244c] outline-none focus:border-sky-500" />
          </label>
          <label className="block">
            <span className="mb-0.5 block text-[10px] text-[#3a4a78]">Power (+ makes, − uses)</span>
            <input type="number" min={-500} max={1000} value={power} onChange={(e) => setPower(Number(e.target.value))} className="w-full rounded border border-[#7f95d4] bg-white/80 px-2 py-1 text-[#17244c] outline-none focus:border-sky-500" />
          </label>
          <label className="block">
            <span className="mb-0.5 block text-[10px] text-[#3a4a78]">Water (+ makes, − uses)</span>
            <input type="number" min={-500} max={1000} value={water} onChange={(e) => setWater(Number(e.target.value))} className="w-full rounded border border-[#7f95d4] bg-white/80 px-2 py-1 text-[#17244c] outline-none focus:border-sky-500" />
          </label>
          <label className="block">
            <span className="mb-0.5 block text-[10px] text-[#3a4a78]">Pollution (0–100%)</span>
            <input type="number" min={0} max={100} value={Math.round(pollution * 100)} onChange={(e) => setPollution(Math.max(0, Math.min(1, Number(e.target.value) / 100)))} className="w-full rounded border border-[#7f95d4] bg-white/80 px-2 py-1 text-[#17244c] outline-none focus:border-sky-500" />
          </label>
          <label className="col-span-3 flex items-center gap-2 text-[11px] text-[#2c3a60] sm:col-span-2">
            <input type="checkbox" checked={landmark} onChange={(e) => setLandmark(e.target.checked)} className="accent-sky-500" />
            Landmark: raises land value and aura, counts toward the 10 landmark limit
          </label>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <button
            onClick={() => saveDesign(false)}
            className="flex-1 rounded border border-[#d8a52a] bg-gradient-to-b from-[#ffe58a] to-[#f0c24e] px-2 py-1.5 text-[11px] font-bold text-[#3a2808] transition hover:from-[#ffec9e]"
          >
            {editingId !== null ? 'Save changes' : 'Save design'}
          </button>
          <button
            onClick={() => saveDesign(true)}
            className="rounded border border-[#7f95d4] bg-gradient-to-b from-[#dfe8ff] to-[#a9bbf2] px-2 py-1.5 text-[11px] font-bold text-[#1b2852] transition hover:from-[#eef3ff]"
          >
            Save as new
          </button>
          <button
            onClick={() => onShare(encodeBuildingShare(fields()), 'Building')}
            className="rounded border border-[#7f95d4] bg-white/70 px-2 py-1.5 text-[11px] font-semibold text-[#1b2852] transition hover:bg-white"
          >
            🔗 Copy design code
          </button>
        </div>
      </div>

      {/* progetti salvati: carica, copia, piazza, elimina */}
      <div className="mt-2 rounded-lg border border-[#9fb0e0] bg-white/65 p-2.5">
        <div className="mb-1 flex items-center justify-between border-b border-[#9fb0e0] pb-0.5">
          <span className="text-xs font-bold text-[#142040]">Saved designs ({savedList.length}/10)</span>
          <div className="flex items-center gap-1">
            <select
              value={loadId}
              onChange={(e) => setLoadId(e.target.value === '' ? '' : Number(e.target.value))}
              className="max-w-32 rounded border border-[#7f95d4] bg-white/80 px-1 py-0.5 text-[10px] text-[#17244c]"
            >
              <option value="">Load…</option>
              {savedList.map((cb) => <option key={cb.id} value={cb.id}>#{cb.id} {cb.name}</option>)}
            </select>
            <button
              onClick={() => {
                if (loadId === '') { onNotice('Pick a saved design to load.'); return; }
                loadDesign(Number(loadId));
              }}
              className="rounded border border-[#5f78b8]/50 bg-[#8ea5e8] px-1.5 py-0.5 text-[10px] font-semibold text-white transition hover:bg-[#a7baf2]"
            >
              Load
            </button>
          </div>
        </div>
        {savedList.length === 0 ? (
          <p className="text-[11px] text-[#4a5a84]">No designs yet: build one with the blocks above, then place it on the map like any other building.</p>
        ) : (
          savedList.map((cb) => (
            <div key={cb.id} className="mb-1.5 flex items-center gap-2 rounded border border-[#9fb0e0] bg-white/60 p-1.5 last:mb-0">
              <span className="inline-block h-5 w-5 shrink-0 rounded border border-white/40" style={{ background: `linear-gradient(135deg, ${cb.color} 55%, ${cb.accent} 55%)` }} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11px] font-bold text-[#23305a]">
                  {cb.name} {cb.landmark ? '· landmark' : ''} <span className="font-normal text-[#5a6890]">#{cb.id}</span>
                </div>
                <div className="truncate text-[9px] text-[#5a6890]">
                  {cb.size}×{cb.size} · § {cb.cost} · jobs {cb.jobs} · power {cb.power} · water {cb.water} · pollution {Math.round(cb.pollution * 100)}%
                  {cb.design ? ` · ${cb.design.blocks.length} blocks` : ''}{cb.architect ? ` · ${cb.architect}` : ''}
                </div>
              </div>
              <button
                onClick={() => loadDesign(cb.id)}
                className="rounded border border-[#7f95d4] bg-white/70 px-1.5 py-1 text-[10px] text-[#1b2852] transition hover:bg-white"
              >
                Edit
              </button>
              <button
                onClick={() => onShare(encodeBuildingShare(cb), 'Building')}
                className="rounded border border-[#7f95d4] bg-white/70 px-1.5 py-1 text-[10px] text-[#1b2852] transition hover:bg-white"
              >
                Copy
              </button>
              <button
                onClick={() => { onPlace(cb.id); }}
                className="rounded border border-[#7f95d4] bg-gradient-to-b from-[#dfe8ff] to-[#a9bbf2] px-2 py-1 text-[10px] font-bold text-[#1b2852] transition hover:from-[#eef3ff]"
              >
                Place
              </button>
              <button
                onClick={() => {
                  if (!city.removeCustomBuilding(cb.id)) {
                    onNotice('Bulldoze its buildings before removing the design.');
                    return;
                  }
                  if (editingId === cb.id) setEditingId(null);
                  onChange();
                  onNotice(`Design removed: ${cb.name}.`);
                }}
                className="rounded border border-[#c08a8a] bg-white/60 px-1.5 py-1 text-[10px] text-[#6a2a2a] transition hover:bg-white"
              >
                Remove
              </button>
            </div>
          ))
        )}
        <p className="mt-1 text-[10px] leading-snug text-[#4a5a84]">
          Placing a building needs empty tiles on buildable land; its upkeep, jobs, power, water and pollution join the city simulation.
          Designs of the same tile size can replace the look of existing buildings from Query → Replace.
        </p>
      </div>
    </div>
  );
}
