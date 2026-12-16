'use client';

import {
  useCallback, useEffect, useRef, useState,
  type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent,
} from 'react';
import { City, KNOB_NAMES, type CityFlows, type DialogKind, type NeighborFlow, type Op } from '@/game/city';
import { BUILDINGS, ZONE_TYPES, buildingType } from '@/game/buildingTypes';
import { MAP_H, MAP_W } from '@/game/constants';
import { applyState, base64ToBytes, bytesToBase64, decodeCitySave, encodeCitySave, stateOf } from '@/game/persist';
import type { BuildingKey, CityStats, GridSnapshot, ZoneType } from '@/game/types';
import type { CityPayload } from '@/lib/apiTypes';
import { drawAnimations } from './anim';
import {
  clampCamera, drawScene, MAX_ZOOM, MIN_ZOOM, screenToTile, TH, TW,
  type Camera, type OverlayKind, type OverlayMax,
} from './iso';

type ZoneTool = 'rL' | 'rM' | 'rH' | 'cL' | 'cM' | 'cH' | 'iL' | 'iM' | 'iH';
type Tool = 'pan' | 'bulldoze' | 'road' | 'wire' | 'pipe' | ZoneTool | Exclude<BuildingKey, ZoneType>;

const ZONE_TOOLS: Record<ZoneTool, { zone: ZoneType; density: 0 | 1 | 2; label: string }> = {
  rL: { zone: 'r', density: 0, label: 'Residenziale bassa' },
  rM: { zone: 'r', density: 1, label: 'Residenziale media' },
  rH: { zone: 'r', density: 2, label: 'Residenziale alta' },
  cL: { zone: 'c', density: 0, label: 'Commerciale bassa' },
  cM: { zone: 'c', density: 1, label: 'Commerciale media' },
  cH: { zone: 'c', density: 2, label: 'Commerciale alta' },
  iL: { zone: 'i', density: 0, label: 'Industriale bassa' },
  iM: { zone: 'i', density: 1, label: 'Industriale media' },
  iH: { zone: 'i', density: 2, label: 'Industriale alta' },
};
const ZONE_TOOL_KEYS = Object.keys(ZONE_TOOLS) as ZoneTool[];

const MONTHS = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'];
const DRAG_TOOLS: Tool[] = [...ZONE_TOOL_KEYS, 'road', 'wire', 'pipe', 'bulldoze'];

const TOOL_ICON = (tool: Tool): string => {
  if (tool === 'pan') return '🖐️';
  if (tool === 'rL') return '🏠';
  if (tool === 'rM') return '🏘️';
  if (tool === 'rH') return '🏙️';
  if (tool === 'cL') return '🏪';
  if (tool === 'cM') return '🏬';
  if (tool === 'cH') return '🏢';
  if (tool === 'iL') return '🏭';
  if (tool === 'iM') return '🏭';
  if (tool === 'iH') return '🏭';
  if (tool === 'road') return '🛣️';
  if (tool === 'wire') return '⚡';
  if (tool === 'pipe') return '💧';
  if (tool === 'bulldoze') return '🚜';
  if (tool === 'coal') return '⚫';
  if (tool === 'oil') return '🛢️';
  if (tool === 'gas') return '🔥';
  if (tool === 'nuclear') return '☢️';
  if (tool === 'fusion' || tool === 'fusion_plant') return '⚛️';
  if (tool === 'wind') return '🌀';
  if (tool === 'solar') return '☀️';
  if (tool === 'water' || tool === 'pump') return '💧';
  if (tool === 'police') return '🚓';
  if (tool === 'fire') return '🚒';
  if (tool === 'hospital') return '🏥';
  if (tool === 'school') return '🎓';
  if (tool === 'university') return '🏛️';
  if (tool === 'library') return '📚';
  if (tool === 'museum') return '🖼️';
  if (tool === 'theater') return '🎭';
  if (tool === 'stadium' || tool === 'ferris') return '🎡';
  if (tool === 'park' || tool === 'plaza') return '🌳';
  if (tool === 'airport') return '✈️';
  if (tool === 'seaport') return '🚢';
  if (tool === 'rail' || tool === 'subway') return '🚉';
  if (tool === 'landfill' || tool === 'recycling') return '♻️';
  if (tool === 'arco' || tool === 'pyramid') return '🏆';
  if (tool === 'tv_tower' || tool === 'tower') return '📡';
  return '🏗️';
};

const KEY_HINT: Partial<Record<Tool, string>> = {
  rL: 'Q', rM: 'W', rH: 'E', cL: 'A', cM: 'S', cH: 'D', iL: 'Z', iM: 'X', iH: 'C',
  road: 'R', wire: 'L', pipe: 'I', bulldoze: 'B', hospital: 'H', fire: 'F', police: 'P',
  park: 'J', school: 'K', rail: 'T', landfill: 'Y',
};

const TOOL_GROUPS: { label: string; items: { tool: Tool; label: string }[] }[] = [
  { label: 'View', items: [{ tool: 'pan', label: 'Hand (pan)' }] },
  {
    label: 'Zones',
    items: ZONE_TOOL_KEYS.map((k) => ({ tool: k as Tool, label: ZONE_TOOLS[k].label })),
  },
  {
    label: 'Networks',
    items: [
      { tool: 'road', label: 'Road' },
      { tool: 'wire', label: 'Power Line' },
      { tool: 'pipe', label: 'Water Pipe' },
      { tool: 'bulldoze', label: 'Demolish' },
    ],
  },
  {
    label: 'Buildings',
    items: (Object.keys(BUILDINGS) as Exclude<BuildingKey, ZoneType>[]).map((k) => ({
      tool: k as Tool,
      label: BUILDINGS[k].label,
    })),
  },
];

const DIALOG_TEXT: Record<DialogKind, { title: string; body: string; accept: string; reject?: string }> = {
  gift_arco: { title: 'A gift from the Foundation', body: 'The Foundation wants to donate the City Arch: a monument that will bring a big image boost. Do you accept?', accept: 'Accept the Arch', reject: 'Refuse' },
  gift_fusion: { title: 'S.C. 3000 Reactor', body: 'A benefactor offers the city a fusion reactor: nearly endless clean power. Do you accept?', accept: 'Accept the reactor', reject: 'Refuse' },
  gift_cash: { title: 'Donation', body: 'A generous citizen donates 10,000 § to the city.', accept: 'Accept', reject: 'Refuse' },
  disaster_fire: { title: 'Fire!', body: 'A fire broke out in the city: without firefighters it will spread.', accept: 'Close' },
  disaster_tornado: { title: 'Tornado!', body: 'A tornado hit the city.', accept: 'Close' },
  disaster_earthquake: { title: 'Earthquake!', body: 'An earthquake damaged some buildings.', accept: 'Close' },
  disaster_ufo: { title: 'UFO!', body: 'Strange visitors are flying over the city.', accept: 'Close' },
  disaster_meltdown: { title: 'Reactor meltdown!', body: 'A nuclear plant melted down: the area is contaminated.', accept: 'Close' },
  disaster_riot: { title: 'Riot in the city!', body: 'Citizens took to the streets: restore order with more services.', accept: 'Close' },
  advice: { title: 'Advisor advice', body: 'Residential taxes are very high: citizens are unhappy. Consider lowering them in the Budget.', accept: 'Got it' },
  news: { title: 'News', body: 'The city is the focus of regional attention.', accept: 'OK' },
  offer: { title: 'Regional offer', body: 'A 5,000 § grant to support city growth. Do you accept?', accept: 'Accept', reject: 'Refuse' },
  casino: { title: 'Proposal from outside the city', body: 'Investors want to open a casino: 15,000 § now, but more crime and lower land value. Do you accept?', accept: 'Accept casino', reject: 'Refuse' },
  prison: { title: 'Maximum security prison', body: 'The state offers 12,000 § to host a prison: funds now, but land value drops. Do you accept?', accept: 'Accept prison', reject: 'Refuse' },
  petition: { title: 'Citizens petition', body: 'Citizens ask to cut residential taxes by 20%. Do you accept? (approval +4, or -4 if you refuse)', accept: 'Accept petition', reject: 'Refuse' },
  garbage: { title: 'Garbage emergency', body: 'Trash is piling up: build a landfill or an incinerator to dispose of it.', accept: 'Got it' },
  deal_renegotiate: { title: 'Deal renegotiation', body: 'A neighboring city asks to renegotiate the deals: accepting pays 1,200 § and keeps the terms; refusing cancels the deals with a 1,500 § penalty.', accept: 'Renegotiate (+1,200 §)', reject: 'Cancel deals (−1,500 §)' },
};

const ADVISORS: { name: string; role: string }[] = [
  { name: 'Maria Conti', role: 'Finance' },
  { name: 'Luca Ferri', role: 'Transport' },
  { name: 'Sofia Bianchi', role: 'Environment' },
  { name: 'Giorgio Verdi', role: 'Planning' },
  { name: 'Anna Neri', role: 'Safety' },
  { name: 'Paolo Rossi', role: 'Health & Education' },
  { name: 'Elena Gialli', role: 'Utilities' },
];

function advisorText(role: string, s: CityStats, city: City): string {
  switch (role) {
    case 'Finance':
      if (city.funds < 0) return 'We are in the red: raise taxes or cut services in the Budget.';
      if (s.income < s.expenses) return 'Income does not cover expenses: review taxes or ordinances.';
      if (city.knobs[0] > 70) return 'Residential taxes are high: citizens may leave.';
      return `Treasury of ${Math.round(city.funds).toLocaleString('en-US')} §: budget under control.`;
    case 'Transport':
      if (s.traffic > 70) return 'Traffic is gridlocked: add roads or a subway station.';
      if (s.traffic < 15) return 'Roads are flowing: the network holds up.';
      return `Traffic at ${s.traffic}%: watch the main junctions.`;
    case 'Environment':
      if (s.garbage > 60) return `Garbage at ${s.garbage}%: a landfill or incinerator is needed.`;
      if (s.pollution > 55) return 'Pollution is high: add parks and move industry.';
      return 'Air and garbage under control.';
    case 'Planning':
      if (s.landValue < 35) return 'Land value is low: parks, plazas and services will raise it.';
      if (city.rci[0] > 60) return 'Strong residential demand: zone new areas.';
      return `Land value at ${s.landValue}%: good planning.`;
    case 'Safety':
      if (s.crime > 45) return 'Crime is rising: build police stations.';
      return `Crime at ${s.crime}%: the city is safe.`;
    case 'Health & Education':
      if (s.education < 35) return 'Education is low: schools, libraries and universities.';
      if (s.approval < 45) return 'Approval is low: listen to citizens and improve services.';
      return `Education ${s.education}%, approval ${s.approval}%.`;
    default:
      if (s.powered < 80) return `Power at ${s.powered}%: add plants and power lines.`;
      if (s.watered < 80) return `Water at ${s.watered}%: water towers and pipes.`;
      return `Power ${s.powered}% and water ${s.watered}%: networks efficient.`;
  }
}

function cityNews(s: CityStats, city: City) {
  if (s.garbage > 65) return { headline: 'Garbage emergency in the city', body: 'Trash is piling up in the neighborhoods: citizens ask for a landfill or incinerator.', advisor: 'Environment' };
  if (s.powered < 60) return { headline: 'Blackout: the city goes dark', body: 'Power is missing: build a plant and connect it with power lines.', advisor: 'Utilities' };
  if (s.pollution > 60) return { headline: 'Smog and pollution', body: 'Air quality is getting worse: parks and environmental ordinances can help.', advisor: 'Environment' };
  if (s.traffic > 70) return { headline: 'Traffic gridlocked at rush hour', body: 'Roads are saturated: add new roads or a subway.', advisor: 'Transport' };
  const fun = [
    ['Woman discovers husband is a rare yucca plant', 'After 36 years of marriage, Mrs. Ada finds out her husband is a succulent: the family asks for more parks.'],
    ['City prints all the wrong numbers: 15 weddings', 'The city phone book has a typo: the mayor promises a revision.'],
    ['From the desk of Wise Guy Sammy', 'Our columnist asks for more plazas and a fountain downtown.'],
    ['City festival: new neighborhoods coming', 'Population is growing and residents ask for schools and libraries.'],
  ];
  const seed = Math.abs(Math.floor(city.funds)) + s.population + city.generated;
  const f = fun[seed % fun.length];
  return { headline: f[0], body: f[1], advisor: seed % 2 ? 'Planning' : 'Finance' };
}

const TERRAIN_NAMES: Record<number, string> = {
  0: 'grass', 1: 'forest', 2: 'rock', 3: 'beach', 4: 'lake', 5: 'river', 6: 'railway', 7: 'highway', 8: 'subway', 9: 'snow',
};

function nearestWater(city: City): { row: number; col: number } | null {
  let best: { row: number; col: number } | null = null;
  let bd = Infinity;
  for (let i = 0; i < city.terrain.tiles.length; i++) {
    const t = city.terrain.tiles[i];
    if (t !== 4 && t !== 5) continue;
    const row = Math.floor(i / MAP_W), col = i % MAP_W;
    const d = Math.hypot(row - 128, col - 128);
    if (d < bd) { bd = d; best = { row, col }; }
  }
  return best;
}

function describeTile(city: City, row: number, col: number): string {
  const i = row * MAP_W + col;
  const t = city.terrain.tiles[i];
  const c = city.types[i];
  const parts = [`tile (${row}, ${col})`, TERRAIN_NAMES[t] ?? 'terrain'];
  if (c >= 1 && c <= 3) parts.push('zone R');
  else if (c === 2) parts.push('zone C');
  else if (c === 4) parts.push('road');
  else if (c === 5) parts.push('power line');
  else if (c === 6) parts.push('water pipe');
  else if (c >= 7 && c < 40) parts.push('building');
  return parts.join(' · ');
}

const CONTROLS: [string, string][] = [
  ['Q / W / E', 'Residential zone: low / medium / high density'],
  ['A / S / D', 'Commercial zone: low / medium / high density'],
  ['Z / X / C', 'Industrial zone: low / medium / high density'],
  ['R', 'Road · L power line · I water pipe'],
  ['H / F / P', 'Hospital · Fire station · Police station'],
  ['J / K / T / Y', 'Park · School · Train station · Landfill'],
  ['B / V · Alt+click', 'Demolish / clear zones · demolish tile'],
  ['G', 'Block grid overlay'],
  ['O', 'Budget & ordinances'],
  ['M', 'City data (normal, networks, land value, pollution, traffic, RCI)'],
  ['1–5 · + / −', 'Zoom levels'],
  ['? / ÷ · < / >', 'Pause · game speed'],
  ['Arrows · Space', 'Pan view · center on cursor'],
  ['Ctrl + click', 'Query tile'],
  ['F2 · Ctrl+S', 'Save city'],
  ['Esc', 'Close panels / back to hand'],
];

function opFor(tool: Tool, row: number, col: number): Op | null {
  if (tool === 'pan') return null;
  if (tool in ZONE_TOOLS) {
    const z = ZONE_TOOLS[tool as ZoneTool];
    return { type: 'zone', zone: z.zone, density: z.density, row, col };
  }
  if (tool === 'road' || tool === 'wire' || tool === 'pipe' || tool === 'bulldoze') return { type: tool, row, col };
  return { type: 'build', key: tool as Exclude<BuildingKey, ZoneType>, row, col };
}

function toolDetails(tool: Tool) {
  if (tool === 'pan') return { title: 'Hand', desc: 'Drag to pan the map, scroll to zoom.', lines: [] as string[] };
  if (tool === 'bulldoze') return { title: 'Demolish', desc: 'Removes zones, roads, networks and buildings.', lines: ['Cost: 1-25 §'] };
  if (tool === 'road') return { title: 'Road', desc: 'Connects zones and neighborhoods. Roads can cross water as bridges.', lines: ['Cost: 10 § per tile · 25 § bridge'] };
  if (tool === 'wire') return { title: 'Power Line', desc: 'Carries power from plants to zones and buildings.', lines: ['Cost: 5 § per tile'] };
  if (tool === 'pipe') return { title: 'Water Pipe', desc: 'Brings water from towers to zones and buildings.', lines: ['Cost: 5 § per tile'] };
  if (tool in ZONE_TOOLS) {
    const zt = ZONE_TOOLS[tool as ZoneTool];
    const z = ZONE_TYPES[zt.zone];
    const dens = zt.density === 0 ? 'low density: houses and small shops' : zt.density === 1 ? 'medium density: apartments and offices' : 'high density: towers and big business';
    return { title: zt.label, desc: `${z.desc} Zone: ${dens}.`, lines: ['Cost: 10 § per tile · 25 § bridge'] };
  }
  const bt = buildingType(tool as Exclude<BuildingKey, ZoneType>);
  const lines = [`Costo: ${bt.cost.toLocaleString('it-IT')} §`];
  if (bt.upkeep) lines.push(`Manutenzione: ${bt.upkeep} §/mese`);
  if (bt.power) lines.push(`Power: ${bt.power > 0 ? '+' : ''}${bt.power}`);
  if (bt.water) lines.push(`Water: ${bt.water > 0 ? '+' : ''}${bt.water}`);
  if (bt.jobs) lines.push(`Posti di lavoro: ${bt.jobs}`);
  if (bt.radius) lines.push(`Raggio: ${bt.radius} tile`);
  return { title: bt.label, desc: bt.desc, lines };
}

type DragState =
  | { mode: 'pan'; startX: number; startY: number; cam: Camera }
  | { mode: 'paint'; last: { row: number; col: number }; tool: Tool }
  | null;

function RciBar({ label, value, color }: { label: string; value: number; color: string }) {
  const v = Math.max(-1, Math.min(1, value));
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative h-14 w-4 overflow-hidden rounded bg-black/40">
        <div className="absolute left-0 top-1/2 h-px w-full bg-white/25" />
        {v >= 0
          ? <div className={`absolute bottom-1/2 left-0 w-full ${color}`} style={{ height: `${v * 50}%` }} />
          : <div className="absolute left-0 top-1/2 w-full bg-rose-400" style={{ height: `${-v * 50}%` }} />}
      </div>
      <span className="text-[10px] text-[#44547c]">{label}</span>
      <span className="text-[10px] tabular-nums text-[#2c3a60]">{Math.round(v * 100)}</span>
    </div>
  );
}

export default function CityGame({ cityId, onExit, onLogout }: { cityId: string; onExit: () => void; onLogout: () => void }) {
  const [city, setCity] = useState<City | null>(null);
  const cityRef = useRef<City | null>(null);
  const [meta, setMeta] = useState<{ name: string; sx: number; sy: number; region: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const bump = useCallback(() => setVersion((v) => v + 1), []);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 2600);
  }, []);

  const [tool, setTool] = useState<Tool>('pan');
  const [hoverTool, setHoverTool] = useState<Tool | null>(null);
  const [overlay, setOverlay] = useState<OverlayKind>('none');
  const [speed, setSpeed] = useState<0 | 1 | 2 | 3>(1);
  const [cam, setCam] = useState<Camera>({ cx: 128, cy: 128, zoom: 1 });
  const camRef = useRef(cam);
  useEffect(() => { camRef.current = cam; }, [cam]);
  const [hover, setHover] = useState<{ row: number; col: number } | null>(null);
  const hoverRef = useRef(hover);
  useEffect(() => { hoverRef.current = hover; }, [hover]);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [newsOpen, setNewsOpen] = useState(false);
  const [advisorsOpen, setAdvisorsOpen] = useState(false);
  const [gridLines, setGridLines] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const savingRef = useRef(false);
  const dirtyRef = useRef(false);
  const neighborFlowsRef = useRef<CityFlows[]>([]);
  const neighborExportRef = useRef<NeighborFlow[]>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const staticRef = useRef<HTMLCanvasElement | null>(null);
  const miniRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef(size);
  useEffect(() => { sizeRef.current = size; }, [size]);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState>(null);
  const spaceRef = useRef(false);

  // ------------------------------------------------------------ caricamento
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch(`/api/cities/${cityId}`);
        const data = (await res.json().catch(() => ({}))) as Partial<CityPayload> & { error?: string };
        if (!res.ok || !data.id || !data.seed) throw new Error(data.error ?? 'City non trovata.');
        const c = data.data
          ? await decodeCitySave(data.seed, data.sector_x ?? 0, data.sector_y ?? 0, base64ToBytes(data.data))
          : new City(data.seed, data.sector_x ?? 0, data.sector_y ?? 0);
        applyState(c, data.state);
        c.rebuild();
        if (!alive) return;
        const neighbors = data.neighbors ?? [];
        neighborFlowsRef.current = neighbors.map((n) => n.lastFlow).filter((f): f is CityFlows => !!f);
        neighborExportRef.current = neighbors.filter((n) => n.lastFlow).map((n) => ({ lastFlow: n.lastFlow as CityFlows }));
        cityRef.current = c;
        setMeta({ name: data.name ?? 'City', sx: data.sector_x ?? 0, sy: data.sector_y ?? 0, region: data.region_name ?? '' });
        const water = nearestWater(c);
        setCam({ cx: water ? (water.col + 128) / 2 : 128, cy: water ? (water.row + 128) / 2 : 128, zoom: 1 });
        setCity(c);
        bump();
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Errore nel caricamento della città.');
      }
    })();
    return () => { alive = false; };
  }, [cityId, bump]);

  // ------------------------------------------------------------- dimensioni
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setSize((s) => {
        const w = Math.max(1, Math.round(r.width));
        const h = Math.max(1, Math.round(r.height));
        return s.w === w && s.h === h ? s : { w, h };
      });
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, [city, error]);

  // --------------------------------------------------------------- tasti
  useEffect(() => {
    const isField = () => {
      const a = document.activeElement;
      return a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement || a instanceof HTMLSelectElement;
    };
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || isField()) return;
      spaceRef.current = true;
      e.preventDefault();
    };
    const up = (e: KeyboardEvent) => { if (e.code === 'Space') spaceRef.current = false; };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  // ------------------------------------------------------------- simulazione
  useEffect(() => {
    if (!city || speed === 0) return;
    const ms = speed === 1 ? 1100 : speed === 2 ? 450 : 180;
    const id = setInterval(() => {
      const c = cityRef.current;
      if (!c) return;
      c.simulate(neighborFlowsRef.current, neighborExportRef.current);
      c.funds += (c.stats.income - c.stats.expenses) / 24;
      if (c.generated % 4 === 0) {
        c.month = (c.month + 1) % 12;
        if (c.month === 0) c.year++;
      }
      dirtyRef.current = true;
      setVersion((v) => v + 1);
    }, ms);
    return () => clearInterval(id);
  }, [city, speed]);

  // --------------------------------------------------------------- salvataggio
  const save = useCallback(async (): Promise<boolean> => {
    const c = cityRef.current;
    if (!c) return false;
    for (let i = 0; i < 60 && savingRef.current; i++) await new Promise((r) => setTimeout(r, 100));
    if (savingRef.current) return false;
    savingRef.current = true;
    setSaveState('saving');
    try {
      const bytes = await encodeCitySave(c);
      const res = await fetch(`/api/cities/${cityId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: bytesToBase64(bytes), state: stateOf(c) }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(j.error ?? 'Save failed.');
      }
      dirtyRef.current = false;
      setSaveState('saved');
      return true;
    } catch (e) {
      setSaveState('error');
      showNotice(e instanceof Error ? e.message : 'Save failed.');
      return false;
    } finally {
      savingRef.current = false;
    }
  }, [cityId, showNotice]);

  useEffect(() => {
    if (!city) return;
    const id = setInterval(() => { if (dirtyRef.current) void save(); }, 15000);
    const onHide = () => { if (document.visibilityState === 'hidden' && dirtyRef.current) void save(); };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [city, save]);

  // ------------------------------------------- scorciatoie (stile SimCity 3000)
  useEffect(() => {
    if (!city) return;
    const onKey = (e: KeyboardEvent) => {
      const a = document.activeElement;
      if (a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement || a instanceof HTMLSelectElement) return;
      if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') || e.key === 'F2') {
        e.preventDefault();
        void save();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === ' ' || e.code === 'Space') {
        const h = hoverRef.current;
        if (h) setCam((c) => clampCamera({ ...c, cx: h.col, cy: h.row }));
        return;
      }
      if (key === '+' || key === '=' || key === '-' || key === '_') {
        const steps = [0.65, 0.85, 1.1, 1.55, 2.2];
        setCam((c) => {
          let idx = 0;
          let bd = Infinity;
          steps.forEach((z, i) => { const d = Math.abs(z - c.zoom); if (d < bd) { bd = d; idx = i; } });
          const ni = Math.max(0, Math.min(steps.length - 1, idx + (key === '+' || key === '=' ? 1 : -1)));
          return clampCamera({ ...c, zoom: steps[ni] });
        });
        return;
      }
      const zoomLevels = [0.65, 0.85, 1.1, 1.55, 2.2];
      if (key >= '1' && key <= '5') {
        const z = zoomLevels[Number(key) - 1];
        setCam((c) => clampCamera({ ...c, zoom: z }));
        return;
      }
      const tools: Record<string, Tool> = {
        q: 'rL', w: 'rM', e: 'rH', a: 'cL', s: 'cM', d: 'cH', z: 'iL', x: 'iM', c: 'iH',
        r: 'road', l: 'wire', i: 'pipe', b: 'bulldoze', v: 'bulldoze',
        h: 'hospital', p: 'police', f: 'fire', j: 'park', k: 'school',
        t: 'rail', y: 'landfill', u: 'park',
      };
      if (key in tools) { setTool(tools[key]); return; }
      if (key === 'g') { setGridLines((v) => !v); return; }
      if (key === 'o') { setBudgetOpen((v) => !v); return; }
      if (key === 'escape') { setBudgetOpen(false); setAdvisorsOpen(false); setNewsOpen(false); setTool('pan'); return; }
      if (key === '?' || key === '/') { setSpeed((sp) => (sp === 0 ? 1 : 0)); return; }
      if (key === '>' || key === '.') { setSpeed((sp) => (sp < 3 ? ((sp + 1) as 1 | 2 | 3) : 3)); return; }
      if (key === '<' || key === ',') { setSpeed((sp) => (sp > 1 ? ((sp - 1) as 1 | 2 | 3) : 1)); return; }
      if (key === 'm') {
        setOverlay((o) => {
          const list: OverlayKind[] = ['none', 'net', 'lv', 'pol', 'tr', 'rci'];
          const i = list.indexOf(o);
          return list[(i + 1) % list.length];
        });
        return;
      }
      if (e.code === 'Space') return;
      const pan: Record<string, [number, number]> = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0] };
      if (key in pan) {
        e.preventDefault();
        const [dx, dy] = pan[key];
        setCam((cv) => clampCamera({ ...cv, cx: cv.cx + dx * 4, cy: cv.cy + dy * 4 }));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [city, save]);


  const applyOps = useCallback((ops: Op[]) => {
    const c = cityRef.current;
    if (!c || !ops.length) return;
    const res = c.apply(ops);
    if (res.changed) {
      dirtyRef.current = true;
      setVersion((v) => v + 1);
    }
    if (res.message) showNotice(res.message);
  }, [showNotice]);

  const resolveDialog = useCallback((kind: DialogKind, accept: boolean) => {
    const c = cityRef.current;
    if (!c) return;
    c.resolveDialog(kind, accept);
    dirtyRef.current = true;
    bump();
  }, [bump]);

  const leave = useCallback(async () => {
    await save();
    onExit();
  }, [save, onExit]);

  const leaveAndLogout = useCallback(async () => {
    await save();
    onLogout();
  }, [save, onLogout]);

  // ---------------------------------------------------- scena statica + animazioni
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !city || size.w === 0 || size.h === 0) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.round(size.w * dpr);
    const ph = Math.round(size.h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    let sc = staticRef.current;
    if (!sc) {
      sc = document.createElement('canvas');
      staticRef.current = sc;
    }
    if (sc.width !== pw || sc.height !== ph) {
      sc.width = pw;
      sc.height = ph;
    }
    const sctx = sc.getContext('2d');
    if (!sctx) return;
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    let grid: GridSnapshot | null = null;
    let overlayMax: OverlayMax = { pol: 1, lv: 1, tr: 1, rci: 1 };
    if (overlay !== 'none') {
      const g = city.dataGrid();
      grid = g;
      let mPol = 0, mLv = 0, mTr = 0, mRci = 0;
      for (let i = 0; i < g.pol.length; i++) {
        if (g.pol[i] > mPol) mPol = g.pol[i];
        if (g.lv[i] > mLv) mLv = g.lv[i];
        if (g.tr[i] > mTr) mTr = g.tr[i];
        if (g.rci[i] > mRci) mRci = g.rci[i];
      }
      overlayMax = { pol: mPol || 1, lv: mLv || 1, tr: mTr || 1, rci: mRci || 1 };
    }
    drawScene(sctx, { city, cam, width: size.w, height: size.h, hover, overlay, grid, overlayMax, gridLines });
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(sc, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawAnimations(ctx, { city, cam, width: size.w, height: size.h }, performance.now() / 1000);
  }, [city, cam, size, hover, overlay, version, gridLines]);

  // ------------------------------------------- loop animazioni (~30 fps)
  useEffect(() => {
    if (!city) return;
    let raf = 0;
    let last = 0;
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      if (ts - last < 32) return;
      last = ts;
      const cv = canvasRef.current;
      const sc = staticRef.current;
      const c = cityRef.current;
      if (!cv || !sc || !c || sc.width === 0 || sc.height === 0) return;
      const ctx = cv.getContext('2d');
      if (!ctx) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const sz = sizeRef.current;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(sc, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawAnimations(ctx, { city: c, cam: camRef.current, width: sz.w, height: sz.h }, ts / 1000);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [city]);

  // ------------------------------------------------------------- minimappa
  useEffect(() => {
    const cv = miniRef.current;
    if (!cv || !city) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const S = 64;
    const cell = cv.width / S;
    ctx.fillStyle = '#0a1422';
    ctx.fillRect(0, 0, cv.width, cv.height);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = (y * 4) * MAP_W + x * 4;
      const t = city.terrain.tiles[i];
      if (t === 4 || t === 5) ctx.fillStyle = '#2f6ea8';
      else if (t === 2 || t === 9) ctx.fillStyle = '#8a9098';
      else if (t === 3) ctx.fillStyle = '#bfae84';
      else if (t === 1) ctx.fillStyle = '#3f6b48';
      else ctx.fillStyle = '#6fa060';
      ctx.fillRect(x * cell, y * cell, cell, cell);
      const c = city.types[i];
      if (c === 4) ctx.fillStyle = '#4a4f58';
      else if (c === 5) ctx.fillStyle = '#d8b050';
      else if (c === 6) ctx.fillStyle = '#56b6e8';
      else if (c >= 1 && c <= 3) ctx.fillStyle = c === 1 ? '#8ee07a' : c === 2 ? '#6ac8f0' : '#f0c84a';
      else if (c >= 7) ctx.fillStyle = '#c8d0d8';
      else continue;
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
    // finestra della camera
    ctx.strokeStyle = '#ffe36a';
    ctx.lineWidth = 1.5;
    const r0 = Math.max(0, cam.cy - 24), c0 = Math.max(0, cam.cx - 24);
    ctx.strokeRect((c0 / 256) * cv.width, (r0 / 256) * cv.height, (48 / 256) * cv.width, (48 / 256) * cv.height);
  }, [city, version, cam]);

  // ----------------------------------------------------------- interazione
  const pointerPos = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  function onPointerDown(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (!cityRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = pointerPos(e);
    const panning = e.button === 1 || e.button === 2 || tool === 'pan' || spaceRef.current;
    if (panning) {
      dragRef.current = { mode: 'pan', startX: e.clientX, startY: e.clientY, cam: camRef.current };
      return;
    }
    const t = screenToTile(camRef.current, size.w, size.h, p.x, p.y);
    if (t.row < 0 || t.col < 0 || t.row >= MAP_H || t.col >= MAP_W) return;
    if (e.ctrlKey || e.metaKey) {
      const c = cityRef.current;
      if (c) showNotice(describeTile(c, t.row, t.col));
      return;
    }
    const op: Op | null = e.altKey ? { type: 'bulldoze', row: t.row, col: t.col } : opFor(tool, t.row, t.col);
    if (!op) return;
    applyOps([op]);
    dragRef.current = DRAG_TOOLS.includes(tool) ? { mode: 'paint', last: t, tool } : null;
  }

  function onPointerMove(e: ReactPointerEvent<HTMLCanvasElement>) {
    const p = pointerPos(e);
    const c = camRef.current;
    const t = screenToTile(c, size.w, size.h, p.x, p.y);
    const inside = t.row >= 0 && t.col >= 0 && t.row < MAP_H && t.col < MAP_W;
    const nh = inside ? t : null;
    const prev = hoverRef.current;
    if ((nh?.row ?? -1) !== (prev?.row ?? -1) || (nh?.col ?? -1) !== (prev?.col ?? -1)) {
      hoverRef.current = nh;
      setHover(nh);
    }
    const drag = dragRef.current;
    if (!drag) return;
    if (drag.mode === 'pan') {
      const ha = (TW / 2) * drag.cam.zoom;
      const hb = (TH / 2) * drag.cam.zoom;
      const du = (e.clientX - drag.startX) / ha;
      const dv = (e.clientY - drag.startY) / hb;
      const dc = (du + dv) / 2;
      const dr = (dv - du) / 2;
      setCam(clampCamera({ cx: drag.cam.cx - dc, cy: drag.cam.cy - dr, zoom: drag.cam.zoom }));
      return;
    }
    if (!nh) return;
    if (drag.last.row === nh.row && drag.last.col === nh.col) return;
    const cityNow = cityRef.current;
    if (!cityNow) return;
    const line = cityNow.lineTiles(drag.last.row, drag.last.col, nh.row, nh.col);
    const ops: Op[] = [];
    for (const [row, col] of line) {
      const op = opFor(drag.tool, row, col);
      if (op) ops.push(op);
    }
    drag.last = nh;
    applyOps(ops);
  }

  function onPointerUp(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    dragRef.current = null;
  }

  function onWheel(e: ReactWheelEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const c = camRef.current;
    const factor = Math.exp(-e.deltaY * 0.0015);
    const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, c.zoom * factor));
    if (zoom === c.zoom) return;
    const ha0 = (TW / 2) * c.zoom, hb0 = (TH / 2) * c.zoom;
    const u0 = (px - size.w / 2) / ha0;
    const v0 = (py - size.h / 2) / hb0;
    const S = c.cx + c.cy + v0; // c + r del punto sotto il cursore
    const D = c.cx - c.cy + u0; // c - r
    const ha1 = (TW / 2) * zoom, hb1 = (TH / 2) * zoom;
    const u1 = (px - size.w / 2) / ha1;
    const v1 = (py - size.h / 2) / hb1;
    const s1 = S - v1;
    const d1 = D - u1;
    setCam(clampCamera({ cx: (s1 + d1) / 2, cy: (s1 - d1) / 2, zoom }));
  }

  // ------------------------------------------------------------------- viste
  if (error) {
    return (
      <div className="flex flex-1 items-center justify-center bg-[#080d17] p-6">
        <div className="max-w-sm rounded-2xl border border-white/10 bg-slate-900/80 p-6 text-center">
          <p className="text-sm text-rose-200">{error}</p>
          <button onClick={onExit} className="mt-4 rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-400">
            ← Torna alla regione
          </button>
        </div>
      </div>
    );
  }
  if (!city) {
    return (
      <div className="flex flex-1 items-center justify-center bg-[#080d17] text-sm text-[#44547c]">
        <div className="animate-pulse">Caricamento della città…</div>
      </div>
    );
  }

  const s = city.stats;
  const news = cityNews(s, city);
  const details = toolDetails(hoverTool ?? tool);
  const dialog = city.dialogs[0];
  const info = dialog ? DIALOG_TEXT[dialog] : null;
  const fundsColor = city.funds < 0 ? 'text-rose-300' : 'text-emerald-300';

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#080d17] text-slate-100">
      <div className="absolute bottom-14 right-1 z-40 rounded-xl border-2 border-[#5f78b8] bg-gradient-to-b from-[#e3e9ff] to-[#a4b6ee] p-1 shadow-[0_4px_12px_rgba(20,30,60,0.5)]">
        <canvas
          ref={miniRef}
          width={128}
          height={96}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const x = ((e.clientX - r.left) / r.width) * 256;
            const y = ((e.clientY - r.top) / r.height) * 256;
            setCam((c) => clampCamera({ ...c, cx: x, cy: y }));
          }}
          aria-label="Minimap: click to move the view"
          className="h-20 w-28 cursor-pointer rounded-md border border-[#4a64a8]/70"
        />
        <div className="mt-1 flex justify-center gap-1">
          {([['−', -1], ['◎', 0], ['+', 1]] as const).map(([label, d]) => (
            <button
              key={label}
              onClick={() => setCam((c) => {
                if (d === 0) return clampCamera({ ...c, cx: 128, cy: 128 });
                const z = Math.max(0.65, Math.min(2.2, c.zoom + d * 0.25));
                return clampCamera({ ...c, zoom: z });
              })}
              className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#33478a] bg-gradient-to-b from-[#a9bbf2] to-[#6379c8] text-xs font-bold text-white shadow"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {speed === 0 && (
        <div className="pointer-events-none absolute bottom-11 left-1/2 z-30 -translate-x-1/2 rounded-t border border-b-0 border-[#3a4880] bg-gradient-to-b from-[#10163a] to-[#1a2450] px-4 py-0.5 text-[10px] font-bold text-[#f6dc86] shadow">
          Simulation Paused
        </div>
      )}
      <footer className="absolute bottom-0 left-0 right-0 z-30 flex h-12 shrink-0 items-center gap-x-2.5 overflow-x-auto border-t-2 border-[#4a64a8] bg-gradient-to-b from-[#e6ebff] via-[#b9c7f3] to-[#859cdc] px-2 text-[#0f1b3d] shadow-[0_-3px_10px_rgba(20,30,70,0.45)]">
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-base drop-shadow">🏙️</span>
          <span className="truncate text-sm font-bold tracking-tight text-[#0f1b3d]">{meta?.name ?? 'City'}</span>
          <span className="hidden rounded border border-[#5f78b8]/40 bg-white/40 px-1.5 py-0.5 text-[11px] text-[#253a6a] md:inline">
            settore ({meta?.sx},{meta?.sy}) · {meta?.region}
          </span>
        </div>
        <div className="flex items-center gap-2 text-sm tabular-nums">
          <span className="rounded border border-[#4a64a8]/45 bg-white/45 px-2 py-0.5 text-xs font-semibold text-[#18264f]">{MONTHS[city.month]} {city.year}</span>
          <span className={`rounded border border-[#b8862a]/50 bg-[#fff4c8]/70 px-2 py-0.5 text-xs font-extrabold ${fundsColor === 'text-rose-300' ? 'text-rose-700' : 'text-[#6a4a10]'}`}>§ {Math.round(city.funds).toLocaleString('it-IT')}</span>
          <span className="hidden text-[11px] font-semibold text-emerald-800 sm:inline">+{s.income}</span>
          <span className="hidden text-[11px] font-semibold text-rose-800 sm:inline">−{s.expenses}</span>
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <div className="flex overflow-hidden rounded-lg border border-white/10">
            {([0, 1, 2, 3] as const).map((sp) => (
              <button
                key={sp}
                onClick={() => setSpeed(sp)}
                title={sp === 0 ? 'Pausa' : `Velocità ${sp}`}
                className={`px-2 py-1 text-xs transition ${speed === sp ? 'bg-[#f3c75b] font-semibold text-[#1c3046]' : 'bg-[#3b74a6]/40 text-[#d6e9fa] hover:from-[#a9bbf4]'}`}
              >
                {sp === 0 ? '❚❚' : '▶'.repeat(sp)}
              </button>
            ))}
          </div>
          <button
            onClick={() => void save()}
            className={`rounded border px-2.5 py-1 text-xs transition ${
              saveState === 'error' ? 'border-rose-300/50 bg-rose-500/25 text-rose-100'
                : saveState === 'saved' ? 'border-[#9ad9a2]/40 bg-[#2f7a4c]/40 text-[#d9f5df]'
                : 'border-[#4a64a8]/60 bg-gradient-to-b from-[#95a9ec] to-[#6379cb] text-white hover:from-[#a9bbf4]'
            }`}
          >
            {saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved ✓' : saveState === 'error' ? 'Retry save' : 'Save'}
          </button>
          <button
            onClick={() => setHelpOpen(true)}
            title="Comandi (stile SimCity 3000)"
            className="rounded border border-[#4a64a8]/60 bg-gradient-to-b from-[#95a9ec] to-[#6379cb] px-2.5 py-1 text-xs text-white transition hover:from-[#a9bbf4]"
          >
            Comandi
          </button>
          <button
            onClick={() => setAdvisorsOpen((v) => !v)}
            className={`rounded border px-2.5 py-1 text-xs transition ${advisorsOpen ? 'border-[#f3c75b]/60 bg-[#f3c75b]/25 text-[#ffe9b0]' : 'border-[#4a64a8]/60 bg-gradient-to-b from-[#95a9ec] to-[#6379cb] text-white hover:from-[#a9bbf4]'}`}
          >
            Advisor
          </button>
          <button
            onClick={() => setBudgetOpen((v) => !v)}
            className={`rounded border px-2.5 py-1 text-xs transition ${budgetOpen ? 'border-[#f3c75b]/60 bg-[#f3c75b]/25 text-[#ffe9b0]' : 'border-[#4a64a8]/60 bg-gradient-to-b from-[#95a9ec] to-[#6379cb] text-white hover:from-[#a9bbf4]'}`}
          >
            Bilancio
          </button>
          <button onClick={() => void leave()} className="rounded border border-[#4a64a8]/60 bg-gradient-to-b from-[#95a9ec] to-[#6379cb] px-2.5 py-1 text-xs text-white transition hover:from-[#a9bbf4]">
            ← Region
          </button>
          <button onClick={() => void leaveAndLogout()} className="rounded border border-[#4a64a8]/60 bg-gradient-to-b from-[#95a9ec] to-[#6379cb] px-2.5 py-1 text-xs text-white transition hover:from-[#a9bbf4]">
            Esci
          </button>
        </div>
      </footer>

      <div className="relative min-h-0 flex-1">
        {city.activeDisaster && (
          <div className="absolute left-1/2 top-2 z-30 flex -translate-x-1/2 flex-wrap items-center gap-1.5 rounded border border-rose-300/50 bg-rose-950/90 px-3 py-1 text-[10px] font-semibold text-rose-100 shadow-xl">
            <span>⚠ {DIALOG_TEXT[city.activeDisaster.kind].title} · {city.activeDisaster.days} gg</span>
            {([['fire', 'Fire 800§'], ['police', 'Police 600§'], ['repair', 'Rescue 900§']] as const).map(([k, lbl]) => (
              <button
                key={k}
                onClick={() => {
                  const c = cityRef.current;
                  if (!c) return;
                  const ok = c.dispatch(k);
                  showNotice(ok ? `${lbl.split(' ')[0]} inviati` : 'Intervento non disponibile o fondi insufficienti');
                  if (ok) { dirtyRef.current = true; setVersion((v) => v + 1); }
                }}
                className="rounded border border-rose-200/30 bg-rose-500/20 px-1.5 py-0.5 text-[10px] text-rose-50 hover:bg-rose-400/35"
              >
                {lbl}
              </button>
            ))}
          </div>
        )}
        {city.rebuildQueue.length > 0 && (
          <div className="pointer-events-none absolute bottom-24 left-1/2 z-20 -translate-x-1/2 rounded bg-slate-950/80 px-2 py-1 text-[10px] text-emerald-200">
            🏗️ Rebuilding: {city.rebuildQueue.length} projects
          </div>
        )}
        <div ref={wrapRef} className="absolute inset-0">
          <canvas
            ref={canvasRef}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onPointerLeave={() => { hoverRef.current = null; setHover(null); }}
            onWheel={onWheel}
            onContextMenu={(e) => e.preventDefault()}
            className={`absolute inset-0 h-full w-full touch-none select-none ${tool === 'pan' ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'}`}
          />
        </div>

        {/* Barra strumenti */}
        <div className="absolute bottom-[10.75rem] right-0 top-0 z-30 flex w-[4.5rem] flex-col gap-1 overflow-hidden">
          <div className="min-h-0 flex-1 overflow-y-auto rounded-l-2xl border-2 border-r-0 border-[#5f78b8] bg-gradient-to-b from-[#dfe6ff]/95 via-[#b3c2f2]/95 to-[#879fdc]/95 p-1 text-xs shadow-[-4px_0_12px_rgba(20,30,70,0.4)]">
            {TOOL_GROUPS.map((g, gi) => (
              <div key={g.label} className="mb-2 last:mb-0">
                <div className="mb-0.5 truncate px-0.5 text-center text-[8px] font-semibold uppercase tracking-wide text-[#1b2852]">{g.label.slice(0, 8)}</div>
                <div className="space-y-0.5">
                  {g.items.map((it) => (
                    <button
                      key={it.tool}
                      onClick={() => setTool(it.tool)}
                      aria-label={it.label}
                      onMouseEnter={() => setHoverTool(it.tool)}
                      onMouseLeave={() => setHoverTool((h) => (h === it.tool ? null : h))}
                      className={`relative flex w-full items-center justify-center rounded-full border-2 p-0.5 transition ${
                        tool === it.tool ? 'border-[#ffe88a] ring-2 ring-[#ffe88a] shadow-[0_0_8px_rgba(255,232,138,0.8)]' : 'border-[#33478a] shadow-[inset_0_2px_0_rgba(255,255,255,0.55),0_2px_2px_rgba(0,0,0,0.35)]'
                      }`}
                    >
                      <span
                        className="flex h-10 w-10 items-center justify-center rounded-full text-lg shadow-inner"
                        style={{ background: `linear-gradient(180deg, ${['#f6e788','#f3c75b'][gi % 2]}, ${['#c9a52e','#b88c22'][gi % 2]})` }}
                      >
                        {TOOL_ICON(it.tool)}
                      </span>
                      {KEY_HINT[it.tool] && <span className="pointer-events-none absolute right-1 top-0.5 rounded bg-black/45 px-0.5 text-[8px] text-white">{KEY_HINT[it.tool]}</span>}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="pointer-events-none absolute bottom-12 left-2 z-40 w-56 rounded-lg border-2 border-[#5f78b8] bg-gradient-to-b from-[#f5f8ff]/96 to-[#d3dcfa]/96 p-2 text-[10px] text-[#17244c] shadow-[0_4px_16px_rgba(20,30,70,0.45)]">
            <div className="border-b border-[#9fb0e0] pb-1 text-xs font-bold text-[#1b2852]">{details.title}</div>
            <p className="mt-1 leading-snug text-[#3a4a78]">{details.desc}</p>
            {details.lines.length > 0 && (
              <div className="mt-1 space-y-0.5 font-semibold text-[#23305a]">
                {details.lines.map((l) => <div key={l}>{l}</div>)}
              </div>
            )}
          </div>
        </div>

        {/* Pannello dati / bilancio */}
        <div className="absolute right-[5.25rem] top-2 z-20 w-60">
          {budgetOpen ? (
            <div className="flex max-h-[calc(100vh-9rem)] flex-col rounded-lg border-2 border-[#4a64a8] bg-gradient-to-b from-[#f2f5ff]/96 to-[#cfd9f8]/96 text-xs text-[#17244c] shadow-[0_4px_16px_rgba(20,30,70,0.5)]">
              <div className="flex items-center justify-between border-b border-[#7fb2d8]/25 bg-gradient-to-b from-[#2b5f8f] to-[#204b74] px-3 py-2">
                <span className="font-semibold text-white">Budget & ordinances</span>
                <button onClick={() => setBudgetOpen(false)} className="text-[#cfe4f6] hover:text-white">✕</button>
              </div>
              <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-lg border border-[#6aa87a] bg-emerald-50 px-2 py-1.5">
                    <div className="text-[#3a5a44]">Income</div>
                    <div className="font-bold text-emerald-700">+{s.income} §</div>
                  </div>
                  <div className="rounded-lg border border-[#c08080] bg-rose-50 px-2 py-1.5">
                    <div className="text-[#6a3a3a]">Expenses</div>
                    <div className="font-bold text-rose-700">−{s.expenses} §</div>
                  </div>
                </div>
                <div className="rounded-lg border border-[#5f78b8]/50 bg-white/65 p-2">
                  <div className="mb-1 border-b border-[#9fb0e0] pb-0.5 font-bold text-[#4a3410]">Neighbor deals</div>
                  {([['power', 'Power'], ['water', 'Water'], ['garbage', 'Garbage']] as const).map(([k, label]) => (
                    <div key={k} className="mb-1 flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#23305a]">{label}</span>
                      <div className="flex overflow-hidden rounded border border-[#7fb2d8]/30 text-[10px]">
                        {([[-1, 'Sell'], [0, '—'], [1, 'Buy']] as const).map(([v, lbl]) => (
                          <button
                            key={lbl}
                            onClick={() => {
                              const c = cityRef.current;
                              if (!c) return;
                              c.deals[k] = v;
                              c.dealsSince = c.generated;
                              dirtyRef.current = true;
                              setVersion((x) => x + 1);
                            }}
                            className={`px-1.5 py-0.5 ${city.deals[k] === v ? 'bg-[#f3c75b] font-semibold text-[#1c3046]' : 'bg-[#8ea5e8] text-white hover:bg-[#a7baf2]'}`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                  <p className="text-[10px] text-[#4a5a84]">Active only with neighboring cities in the region.</p>
                </div>
                {KNOB_NAMES.map(([label], i) => (
                  <label key={label} className="block">
                    <div className="mb-0.5 flex items-center justify-between">
                      <span className="text-[#2c3a60]">{label}</span>
                      <span className="tabular-nums text-[#44547c]">{Math.round(city.knobs[i] ?? 50)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(city.knobs[i] ?? 50)}
                      onChange={(e) => {
                        const c = cityRef.current;
                        if (!c) return;
                        c.knobs[i] = Number(e.target.value);
                        dirtyRef.current = true;
                        setVersion((v) => v + 1);
                      }}
                      className="h-1.5 w-full accent-sky-400"
                    />
                  </label>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-lg border-2 border-[#4a64a8] border-t-[6px] bg-gradient-to-b from-[#f3f6ff]/97 to-[#cfd9f8]/97 p-3 text-xs text-[#17244c] shadow-[0_4px_16px_rgba(20,30,70,0.5)]">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-semibold text-[#5b3f1c]">City data</span>
                <select
                  value={overlay}
                  onChange={(e) => setOverlay(e.target.value as OverlayKind)}
                  className="rounded border border-[#5f78b8]/45 bg-white/60 px-1.5 py-0.5 text-[11px] text-[#18264f] outline-none"
                >
                  <option value="none">Normal map</option>
                  <option value="pol">Pollution</option>
                  <option value="lv">Land value</option>
                  <option value="tr">Traffic</option>
                  <option value="rci">RCI demand</option>
                  <option value="net">Networks (water & power)</option>
                </select>
              </div>

              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="rounded-lg bg-white/60 px-1 py-1.5 border border-[#9fb0e0]">
                  <div className="text-[10px] text-[#5a6890]">Population</div>
                  <div className="font-semibold tabular-nums text-[#101c3d]">{Math.round(s.population).toLocaleString('it-IT')}</div>
                </div>
                <div className="rounded-lg bg-white/60 px-1 py-1.5 border border-[#9fb0e0]">
                  <div className="text-[10px] text-[#5a6890]">Jobs</div>
                  <div className="font-semibold tabular-nums text-[#101c3d]">{Math.round(s.jobs).toLocaleString('it-IT')}</div>
                </div>
                <div className="rounded-lg bg-white/60 px-1 py-1.5 border border-[#9fb0e0]">
                  <div className="text-[10px] text-[#5a6890]">Employed</div>
                  <div className="font-semibold tabular-nums text-[#101c3d]">{Math.round(s.employed).toLocaleString('it-IT')}</div>
                </div>
              </div>

              <div className="mt-2 flex items-end justify-around rounded-lg border border-[#9fb0e0] bg-white/60 px-2 py-2">
                <RciBar label="R" value={city.rci[0]} color="bg-emerald-400" />
                <RciBar label="C" value={city.rci[1]} color="bg-sky-400" />
                <RciBar label="I" value={city.rci[2]} color="bg-amber-400" />
              </div>

              <dl className="mt-2 space-y-1 text-[11px]">
                <div className="flex justify-between"><dt className="text-[#5a6890]">Approval</dt><dd className="tabular-nums text-[#1a274a]">{s.approval}%</dd></div>
                <div className="flex justify-between"><dt className="text-[#5a6890]">Power</dt><dd className="tabular-nums text-[#1a274a]">{s.power.supplied}/{s.power.demand} · {s.powered}%</dd></div>
                <div className="flex justify-between"><dt className="text-[#5a6890]">Water</dt><dd className="tabular-nums text-[#1a274a]">{s.water.supplied}/{s.water.demand} · {s.watered}%</dd></div>
                <div className="flex justify-between"><dt className="text-[#5a6890]">Traffic</dt><dd className="tabular-nums text-[#1a274a]">{s.traffic}%</dd></div>
                <div className="flex justify-between"><dt className="text-[#5a6890]">Pollution</dt><dd className="tabular-nums text-[#1a274a]">{s.pollution}%</dd></div>
                <div className="flex justify-between"><dt className="text-[#5a6890]">Land value</dt><dd className="tabular-nums text-[#1a274a]">{s.landValue}%</dd></div>
                <div className="flex justify-between"><dt className="text-[#5a6890]">Crime</dt><dd className="tabular-nums text-[#1a274a]">{s.crime}%</dd></div>
                <div className="flex justify-between"><dt className="text-[#5a6890]">Education</dt><dd className="tabular-nums text-[#1a274a]">{s.education}%</dd></div>
                <div className="flex justify-between"><dt className="text-[#5a6890]">Garbage</dt><dd className={`tabular-nums ${s.garbage > 60 ? 'text-rose-300' : 'text-[#1a274a]'}`}>{s.garbage}%</dd></div>
                <div className="flex justify-between"><dt className="text-[#5a6890]">Season</dt><dd className="text-[#1a274a]">{s.season}</dd></div>
                <div className="flex justify-between"><dt className="text-[#5a6890]">Buildings & zones</dt><dd className="tabular-nums text-[#1a274a]">{s.buildings}</dd></div>
              </dl>
            </div>
          )}
        </div>

        {/* Coordinate del cursore */}
        {hover && (
          <div className="pointer-events-none absolute bottom-20 left-1/2 z-20 -translate-x-1/2 rounded bg-slate-950/75 px-2 py-1 text-[11px] tabular-nums text-[#2c3a60]">
            tile ({hover.row}, {hover.col})
          </div>
        )}

        {/* Ticker */}
        <div className="pointer-events-none absolute bottom-12 left-1/2 z-20 flex w-full max-w-lg -translate-x-1/2 justify-center px-3">
          <button
            onClick={() => setNewsOpen(true)}
            className="pointer-events-auto max-w-full truncate rounded border border-[#7fb2d8]/35 bg-gradient-to-b from-[#1f4a72] to-[#163654] px-4 py-1.5 text-[11px] text-[#e2f0fb] shadow-[0_3px_10px_rgba(0,0,0,0.5)] backdrop-blur transition hover:from-[#2a5a84]"
          >
            <span className="mr-1.5 text-[#ffe08a]">📰</span>{news.headline}
          </button>
        </div>

        {/* Avviso temporaneo */}
        {notice && (
          <div className="pointer-events-none absolute left-1/2 top-3 z-50 -translate-x-1/2 rounded-lg border border-amber-300/30 bg-slate-900/95 px-4 py-2 text-sm text-amber-100 shadow-2xl">
            {notice}
          </div>
        )}

        {/* Comandi stile SimCity 3000 */}
        {helpOpen && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/45 p-4" onClick={() => setHelpOpen(false)}>
            <div className="flex max-h-[86%] w-[min(92%,34rem)] flex-col rounded-lg border-2 border-[#5b4a2a] bg-[#f4ead2] text-[#3a2c1c] shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between border-b border-[#c8b58a] bg-gradient-to-b from-[#2b5f8f] to-[#204b74] px-4 py-2.5">
                <span className="text-sm font-semibold text-white">Game controls</span>
                <button onClick={() => setHelpOpen(false)} className="text-[#cfe4f6] hover:text-white">✕</button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-3">
                <dl className="space-y-1.5 text-xs">
                  {CONTROLS.map(([keys, desc]) => (
                    <div key={keys} className="flex items-start gap-3 rounded-lg border border-[#c8b58a] bg-[#fbf4e2] px-2.5 py-1.5">
                      <dt className="w-32 shrink-0 font-mono font-semibold text-[#5b3f1c]">{keys}</dt>
                      <dd className="text-[#4a3a26]">{desc}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </div>
        )}

        {/* Notizia cliccabile (stile news ticker SC3000) */}
        {newsOpen && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/45 p-4" onClick={() => setNewsOpen(false)}>
            <div className="w-[min(92%,28rem)] rounded-lg border-2 border-[#8a6a3a] bg-[#f7eed8] p-5 text-[#3a2c1c] shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8a6a3a]">Metropoli News · {news.advisor}</div>
              <h3 className="mt-1 text-lg font-bold leading-snug text-[#4a3214]">{news.headline}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#4a3a26]">{news.body}</p>
              <div className="mt-4 flex justify-end">
                <button onClick={() => setNewsOpen(false)} className="rounded border border-[#a27a30] bg-gradient-to-b from-[#e3b64f] to-[#c9962f] px-4 py-1.5 text-xs font-semibold text-[#2a1e10]">
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Pannello dei 7 advisor */}
        {advisorsOpen && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/45 p-4" onClick={() => setAdvisorsOpen(false)}>
            <div className="flex max-h-[86%] w-[min(92%,34rem)] flex-col rounded-lg border-2 border-[#5b4a2a] bg-[#f4ead2] text-[#3a2c1c] shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between border-b border-[#c8b58a] bg-gradient-to-b from-[#2b5f8f] to-[#204b74] px-4 py-2.5">
                <span className="text-sm font-semibold text-white">The mayor&apos;s advisors</span>
                <button onClick={() => setAdvisorsOpen(false)} className="text-[#cfe4f6] hover:text-white">✕</button>
              </div>
              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
                {ADVISORS.map((a) => (
                  <div key={a.role} className="flex gap-3 rounded-lg border border-[#c8b58a] bg-[#fbf4e2] p-2.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-[#8a6a3a] bg-gradient-to-b from-[#d8c49a] to-[#b39a6a] text-sm font-bold text-[#3a2c1c]">
                      {a.name.split(' ').map((w) => w[0]).join('')}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#5b3f1c]">{a.name} <span className="font-normal text-[#8a6a3a]">· {a.role}</span></div>
                      <p className="mt-0.5 text-xs leading-snug text-[#4a3a26]">{advisorText(a.role, s, city)}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Dialogo advisor / evento */}
        {dialog && info && (
          <div className="absolute left-1/2 top-14 z-30 w-[min(92%,26rem)] -translate-x-1/2 rounded-lg border-2 border-[#8a6a3a] bg-[#f7eed8] p-4 text-[#3a2c1c] shadow-[0_10px_30px_rgba(0,0,0,0.6)]">
            <div className="text-sm font-semibold text-[#5b3f1c]">{info.title}</div>
            <p className="mt-1 text-sm leading-snug text-[#4a3a26]">{info.body}</p>
            <div className="mt-3 flex justify-end gap-2">
              {info.reject && (
                <button
                  onClick={() => resolveDialog(dialog, false)}
                  className="rounded border border-[#8a6a3a]/60 bg-[#e9dcc0] px-3 py-1.5 text-xs text-[#4a3a26] transition hover:bg-[#dccaa8]"
                >
                  {info.reject}
                </button>
              )}
              <button
                onClick={() => resolveDialog(dialog, true)}
                className="rounded border border-[#a27a30] bg-gradient-to-b from-[#e3b64f] to-[#c9962f] px-3 py-1.5 text-xs font-semibold text-[#2a1e10] shadow transition hover:from-[#eec464]"
              >
                {info.accept}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
