'use client';

// ---------------------------------------------------------------------------
// Exchange (WP-11, cap. 30): finestra per condividere e scaricare città,
// scenari ed edifici tra sindaci. Tre schede (Cities, Scenarios, Buildings)
// con ricerca, pagina, contatore dei download e riepilogo di ogni elemento.
// Caricamento: dalla città aperta (città, scenari della libreria, progetti
// dell'architetto) oppure, dalla pagina delle regioni, scegliendo regione e
// città. Download: una città si importa in un lotto libero della regione; uno
// scenario o un edificio si importa nella città aperta (o si ottiene il codice
// di condivisione da incollare in città).
// ---------------------------------------------------------------------------

import { useEffect, useState } from 'react';
import { MAX_CUSTOM, type City, type CustomBuilding } from '@/game/city';
import type { CityState } from '@/game/persist';
import type { ScenarioDef, ScenarioGoal } from '@/game/scenarios';
import type { RegionCitySummary, RegionSummary } from '@/lib/apiTypes';
import { buildCityShare, clampExchangePage, type ExchangeItem, type ExchangeKind } from '@/game/exchange';
import { cleanCustomBuilding } from '@/game/customBuilding';
import { cleanScenarioDef } from '@/game/scenarios';
import { decodeShare, encodeBuildingShare, encodeScenarioShare } from '@/game/share';

export interface ExchangeProps {
  onClose: () => void;
  onNotice: (msg: string) => void;
  /** città aperta: import diretto e caricamento dal vivo (assente nella pagina delle regioni) */
  city?: City;
  /** nome della città aperta (per il caricamento) */
  cityName?: string;
  /** regione su cui importare le città (in città: la regione della città aperta) */
  regionId?: number;
  /** una città è stata importata in una regione: il genitore ricarica l'elenco */
  onRegionChanged?: () => void;
  /** la città aperta è cambiata (scenario avviato o edificio importato) */
  onChanged?: () => void;
}

const TABS: { id: ExchangeKind; label: string; icon: string }[] = [
  { id: 'city', label: 'Cities', icon: '🏙️' },
  { id: 'scenario', label: 'Scenarios', icon: '🎯' },
  { id: 'building', label: 'Buildings', icon: '🏗️' },
];

interface ListResponse {
  items?: ExchangeItem[];
  page?: number;
  pages?: number;
  total?: number;
  error?: string;
}
interface DetailResponse {
  item?: { id: string; payload?: { code?: string }; downloads?: number };
  error?: string;
}
interface UploadResponse { item?: { name?: string }; error?: string }
interface ImportResponse { city?: { name?: string }; error?: string }

/** Campi di un progetto senza l'indice (per il codice di condivisione). */
function shareableBuilding(cb: Omit<CustomBuilding, 'id'>): Omit<CustomBuilding, 'id'> {
  return {
    name: cb.name, size: cb.size, height: cb.height, color: cb.color, accent: cb.accent,
    cost: cb.cost, upkeep: cb.upkeep, jobs: cb.jobs, power: cb.power, water: cb.water,
    pollution: cb.pollution, landmark: cb.landmark,
    ...(cb.architect ? { architect: cb.architect } : {}),
    ...(cb.desc ? { desc: cb.desc } : {}),
    ...(cb.design ? { design: cb.design } : {}),
  };
}

interface UploadSource {
  key: string;
  kind: ExchangeKind;
  name: string;
  make: () => Promise<Record<string, unknown>>;
}

interface RemoteCity {
  id: string;
  name: string;
  plot_w?: number;
  plot_h?: number;
  data?: string | null;
  state?: Partial<CityState>;
}

const INPUT = 'w-full rounded border border-[#7f95d4] bg-white/80 px-2 py-1 text-[11px] text-[#17244c] outline-none focus:border-sky-500';
const BTN = 'rounded border border-[#7f95d4] bg-white/70 px-2 py-1 text-[10px] font-semibold text-[#1b2852] transition hover:bg-white';
const GOLD = 'rounded border border-[#d8a52a] bg-gradient-to-b from-[#ffe58a] to-[#f0c24e] px-2.5 py-1 text-[10px] font-bold text-[#3a2808] transition hover:from-[#ffec9e]';

export default function Exchange({ onClose, onNotice, city, cityName, regionId, onRegionChanged, onChanged }: ExchangeProps) {
  const [tab, setTab] = useState<ExchangeKind>('city');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [data, setData] = useState<{ items: ExchangeItem[]; total: number; pages: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [codeShown, setCodeShown] = useState<{ name: string; code: string } | null>(null);
  // caricamento
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadPick, setUploadPick] = useState('');
  const [uploadName, setUploadName] = useState('');
  const [uploadDesc, setUploadDesc] = useState('');
  const [regions, setRegions] = useState<RegionSummary[] | null>(null);
  const [upRegion, setUpRegion] = useState<number | ''>(regionId ?? '');
  const [upCities, setUpCities] = useState<RegionCitySummary[]>([]);
  const [upCityId, setUpCityId] = useState('');
  const [remoteCity, setRemoteCity] = useState<RemoteCity | null>(null);
  // regione in cui importare una città condivisa (pagina delle regioni)
  const [importRegionId, setImportRegionId] = useState<number | ''>(regionId ?? '');

  // elenco: si ricarica al cambio di scheda, ricerca, pagina o dopo un'operazione
  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => {
      void (async () => {
        setLoading(true);
        try {
          const url = `/api/exchange?kind=${tab}&q=${encodeURIComponent(query.trim())}&page=${page}`;
          const res = await fetch(url);
          const j = (await res.json().catch(() => ({}))) as ListResponse;
          if (!alive) return;
          if (!res.ok) {
            setError(j.error ?? 'Could not load the Exchange.');
            setData({ items: [], total: 0, pages: 1 });
            return;
          }
          const pagesNow = Math.max(1, j.pages ?? 1);
          // dopo un Delete l'ultima pagina può sparire: si torna all'ultima pagina piena
          if (query.trim() === '' && page > pagesNow) {
            setPage(clampExchangePage(page, pagesNow));
            return;
          }
          setError(null);
          setData({ items: j.items ?? [], total: j.total ?? 0, pages: pagesNow });
        } catch {
          if (alive) { setError('Could not load the Exchange.'); setData({ items: [], total: 0, pages: 1 }); }
        } finally {
          if (alive) setLoading(false);
        }
      })();
    }, query ? 250 : 0);
    return () => { alive = false; clearTimeout(t); };
  }, [tab, query, page, refreshKey]);

  // elenco delle regioni per l'import e per il caricamento (solo se serve)
  useEffect(() => {
    if (regions !== null) return;
    let alive = true;
    const t = setTimeout(() => {
      void (async () => {
        try {
          const res = await fetch('/api/regions');
          const j = (await res.json().catch(() => ({}))) as { regions?: RegionSummary[] };
          if (alive) setRegions(j.regions ?? []);
        } catch {
          if (alive) setRegions([]);
        }
      })();
    }, 0);
    return () => { alive = false; clearTimeout(t); };
  }, [regions]);

  // il cambio di scheda riparte dalla prima pagina con ricerca vuota
  const pickTab = (k: ExchangeKind) => {
    setTab(k);
    setPage(1);
    setQuery('');
    setCodeShown(null);
    setUploadOpen(false);
    setUploadPick('');
    setUploadName('');
    setUploadDesc('');
  };

  const findCode = async (item: ExchangeItem): Promise<string | null> => {
    const res = await fetch(`/api/exchange/${item.id}?count=1`);
    const j = (await res.json().catch(() => ({}))) as DetailResponse;
    if (!res.ok) { onNotice(j.error ?? 'Download failed.'); return null; }
    return typeof j.item?.payload?.code === 'string' ? j.item.payload.code : null;
  };

  const remove = async (item: ExchangeItem) => {
    setBusy(item.id);
    try {
      const res = await fetch(`/api/exchange/${item.id}`, { method: 'DELETE' });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) { onNotice(j.error ?? 'Could not delete the item.'); return; }
      onNotice(`Removed from the Exchange: ${item.name}.`);
      setRefreshKey((k) => k + 1);
    } catch {
      onNotice('Could not delete the item.');
    } finally {
      setBusy(null);
    }
  };

  const importCity = async (item: ExchangeItem) => {
    const rid = regionId ?? (importRegionId === '' ? null : Number(importRegionId));
    if (!rid) { onNotice('Choose a region for the shared city first.'); return; }
    setBusy(item.id);
    try {
      const dRes = await fetch(`/api/regions/${rid}`);
      const detail = (await dRes.json().catch(() => ({}))) as {
        error?: string;
        lots?: { x: number; y: number; w: number; h: number }[];
        cities?: { sector_x: number; sector_y: number; plot_w?: number; plot_h?: number }[];
      };
      if (!dRes.ok) { onNotice(detail.error ?? 'Region not found.'); return; }
      const lots = detail.lots ?? [];
      const cities = detail.cities ?? [];
      const pw = item.summary.plotW ?? 1;
      const ph = item.summary.plotH ?? 1;
      const taken = (x: number, y: number, w: number, h: number) => cities.some((c) =>
        x < c.sector_x + (c.plot_w ?? 1) && x + w > c.sector_x && y < c.sector_y + (c.plot_h ?? 1) && y + h > c.sector_y);
      const lot = lots.find((l) => l.w === pw && l.h === ph && !taken(l.x, l.y, l.w, l.h));
      if (!lot) { onNotice(`No free ${pw}×${ph} lot in this region for the shared city.`); return; }
      const res = await fetch(`/api/regions/${rid}/cities/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exchangeId: item.id, sector_x: lot.x, sector_y: lot.y }),
      });
      const j = (await res.json().catch(() => ({}))) as ImportResponse;
      if (!res.ok) { onNotice(j.error ?? 'Import failed.'); return; }
      onNotice(`City imported into the region: ${j.city?.name ?? item.name}.`);
      onRegionChanged?.();
      setRefreshKey((k) => k + 1);
    } catch {
      onNotice('Import failed.');
    } finally {
      setBusy(null);
    }
  };

  const download = async (item: ExchangeItem) => {
    if (item.kind === 'city') { await importCity(item); return; }
    setBusy(item.id);
    try {
      const code = await findCode(item);
      if (!code) return;
      const decoded = decodeShare(code);
      if (!decoded || decoded.kind !== item.kind) { onNotice('Invalid share code.'); return; }
      if (item.kind === 'scenario' && decoded.kind === 'scenario') {
        const d = decoded.data;
        if (!city) {
          setCodeShown({ name: item.name, code });
          setRefreshKey((k) => k + 1);
          onNotice(`Downloaded: ${item.name}. Copy the code into the city share box.`);
          return;
        }
        const ok = city.startCustomScenario({
          id: 'custom',
          name: typeof d.name === 'string' ? d.name : item.name,
          brief: typeof d.brief === 'string' ? d.brief : 'Reach the goal before the deadline.',
          goal: (typeof d.goal === 'string' ? d.goal : 'population') as ScenarioGoal,
          target: Number(d.target ?? 1000),
          months: Number(d.months ?? 60),
          reward: Number(d.reward ?? 5000),
          medal: d.medal === 'gold' || d.medal === 'silver' ? d.medal : 'bronze',
          ...(d.script ? { script: d.script } : {}),
          ...(typeof d.presenter === 'string' && d.presenter ? { presenter: d.presenter } : {}),
          ...(typeof d.resultsText === 'string' && d.resultsText ? { resultsText: d.resultsText } : {}),
        });
        if (!ok) { onNotice('Invalid scenario.'); return; }
        onNotice(`Scenario imported and started: ${d.name ?? item.name}.`);
        onChanged?.();
        onClose();
        return;
      }
      if (item.kind === 'building' && decoded.kind === 'building') {
        const d = decoded.data;
        if (!city) {
          setCodeShown({ name: item.name, code });
          setRefreshKey((k) => k + 1);
          onNotice(`Downloaded: ${item.name}. Copy the code into the city share box.`);
          return;
        }
        if (city.customBuildings.length >= MAX_CUSTOM) {
          onNotice('At most 10 custom buildings: remove one in Architect first.');
          return;
        }
        const res = city.addCustomBuilding({
          name: typeof d.name === 'string' ? d.name : item.name,
          size: Number(d.size ?? 1),
          height: Number(d.height ?? 60),
          color: typeof d.color === 'string' ? d.color : '#c8c0b0',
          accent: typeof d.accent === 'string' ? d.accent : '#5a6a7a',
          cost: Number(d.cost ?? 500),
          upkeep: Number(d.upkeep ?? 10),
          jobs: Number(d.jobs ?? 0),
          power: Number(d.power ?? 0),
          water: Number(d.water ?? 0),
          pollution: Number(d.pollution ?? 0),
          landmark: d.landmark === true,
          ...(typeof d.architect === 'string' ? { architect: d.architect } : {}),
          ...(typeof d.desc === 'string' ? { desc: d.desc } : {}),
          ...(d.design ? { design: d.design } : {}),
        });
        if (!res.ok) { onNotice(res.message ?? 'Could not import the building.'); return; }
        onNotice(`Building imported: ${d.name ?? item.name}.`);
        onChanged?.();
        return;
      }
      onNotice('Invalid share code.');
    } catch {
      onNotice('Download failed.');
    } finally {
      setBusy(null);
    }
  };

  // sorgenti di caricamento per la scheda corrente
  const sources: UploadSource[] = [];
  if (city) {
    if (tab === 'city') {
      sources.push({
        key: 'c:city', kind: 'city', name: cityName ?? 'Shared city',
        make: async () => {
          const p = await buildCityShare(city);
          return { blob: p.blob, state: p.state, plotW: p.plotW, plotH: p.plotH };
        },
      });
    }
    if (tab === 'building') {
      for (const cb of city.customBuildings) {
        sources.push({
          key: `b:${cb.id}`, kind: 'building', name: cb.name,
          make: async () => ({ code: encodeBuildingShare(shareableBuilding(cb)) }),
        });
      }
    }
    if (tab === 'scenario') {
      for (const d of city.scenarioLibrary) {
        sources.push({
          key: `s:${d.id}`, kind: 'scenario', name: d.name,
          make: async () => ({ code: encodeScenarioShare(d) }),
        });
      }
      const active = city.scenario?.custom;
      if (active) {
        sources.push({
          key: 's:active', kind: 'scenario', name: active.name,
          make: async () => ({ code: encodeScenarioShare(active) }),
        });
      }
    }
  } else if (remoteCity) {
    const state = remoteCity.state ?? {};
    if (tab === 'city' && remoteCity.data) {
      const dataB64 = remoteCity.data;
      sources.push({
        key: 'c:city', kind: 'city', name: remoteCity.name,
        make: async () => ({ blob: dataB64, state, plotW: remoteCity.plot_w ?? 1, plotH: remoteCity.plot_h ?? 1 }),
      });
    }
    if (tab === 'building' && Array.isArray(state.customBuildings)) {
      state.customBuildings.forEach((cb, i) => {
        const clean = cleanCustomBuilding(cb);
        if (!clean.ok || !clean.value) return;
        const v = clean.value;
        sources.push({
          key: `b:${i}`, kind: 'building', name: v.name,
          make: async () => ({ code: encodeBuildingShare(v) }),
        });
      });
    }
    if (tab === 'scenario') {
      const lib = Array.isArray(state.scenarioLibrary) ? state.scenarioLibrary : [];
      const list: Partial<ScenarioDef>[] = [...lib];
      const active = state.scenario?.custom;
      if (active) list.push(active);
      list.forEach((d, i) => {
        const clean = cleanScenarioDef(d);
        if (!clean.ok || !clean.def) return;
        const def = clean.def;
        sources.push({
          key: `s:${i}`, kind: 'scenario', name: def.name,
          make: async () => ({ code: encodeScenarioShare(def) }),
        });
      });
    }
  }

  const pickSource = (key: string) => {
    setUploadPick(key);
    const src = sources.find((s) => s.key === key);
    setUploadName(src?.name.slice(0, 40) ?? '');
    setUploadDesc('');
  };

  const loadRegionCities = async (rid: number | '') => {
    setUpRegion(rid);
    setUpCityId('');
    setRemoteCity(null);
    setUploadPick('');
    if (rid === '' || !regions) { setUpCities([]); return; }
    try {
      const res = await fetch(`/api/regions/${rid}`);
      const j = (await res.json().catch(() => ({}))) as { cities?: RegionCitySummary[] };
      setUpCities(res.ok ? (j.cities ?? []) : []);
    } catch {
      setUpCities([]);
    }
  };

  const loadRemoteCity = async (cid: string) => {
    setUpCityId(cid);
    setRemoteCity(null);
    setUploadPick('');
    if (!cid) return;
    try {
      const res = await fetch(`/api/cities/${cid}`);
      const j = (await res.json().catch(() => ({}))) as { error?: string } & Partial<RemoteCity>;
      if (!res.ok) { onNotice(j.error ?? 'City not found.'); return; }
      setRemoteCity({
        id: cid,
        name: j.name ?? 'City',
        plot_w: j.plot_w, plot_h: j.plot_h, data: j.data ?? null, state: j.state ?? {},
      });
    } catch {
      onNotice('Could not load the city.');
    }
  };

  const upload = async () => {
    const src = sources.find((s) => s.key === uploadPick);
    if (!src) { onNotice('Choose what to share.'); return; }
    setBusy('upload');
    try {
      const payload = await src.make();
      const res = await fetch('/api/exchange', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: src.kind, name: uploadName, description: uploadDesc, payload }),
      });
      const j = (await res.json().catch(() => ({}))) as UploadResponse;
      if (!res.ok) { onNotice(j.error ?? 'Upload failed.'); return; }
      onNotice(`Shared on the Exchange: ${j.item?.name ?? uploadName}.`);
      setUploadOpen(false);
      setUploadPick('');
      setUploadName('');
      setUploadDesc('');
      setPage(1);
      setRefreshKey((k) => k + 1);
    } catch {
      onNotice('Upload failed.');
    } finally {
      setBusy(null);
    }
  };

  const items = data?.items ?? [];
  const pages = data?.pages ?? 1;
  const shownPage = clampExchangePage(page, pages);
  const showRegionSelect = tab === 'city' && !regionId;
  const copyCode = () => {
    if (!codeShown) return;
    const clip = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
    if (clip && clip.writeText) {
      void clip.writeText(codeShown.code)
        .then(() => onNotice('Share code copied to the clipboard.'))
        .catch(() => onNotice('Could not copy the code.'));
      return;
    }
    onNotice('Clipboard not available in this browser.');
  };

  return (
    <div className="flex min-h-0 flex-col text-[#17244c]">
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#9fb0e0] pb-1.5">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => pickTab(t.id)}
            aria-pressed={tab === t.id}
            className={`rounded border px-2.5 py-1 text-[11px] font-semibold transition ${tab === t.id ? 'border-[#2b5f8f] bg-[#2b5f8f] text-white' : 'border-[#9fb0e0] bg-white/60 text-[#1b2852] hover:bg-white'}`}
          >
            {t.icon} {t.label}
          </button>
        ))}
        <button
          onClick={() => { setUploadOpen((v) => !v); setCodeShown(null); }}
          className={`ml-auto ${GOLD}`}
        >
          {uploadOpen ? 'Close upload' : '⬆ Upload'}
        </button>
      </div>

      {uploadOpen && (
        <div className="mt-2 rounded-lg border border-[#9fb0e0] bg-white/65 p-2.5">
          <div className="text-xs font-bold text-[#142040]">Share on the Exchange</div>
          {!city && (
            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              <label className="block">
                <span className="mb-0.5 block text-[10px] font-semibold text-[#3a4a78]">Region</span>
                <select value={upRegion} onChange={(e) => { void loadRegionCities(e.target.value === '' ? '' : Number(e.target.value)); }} className={INPUT}>
                  <option value="">Choose a region…</option>
                  {(regions ?? []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="mb-0.5 block text-[10px] font-semibold text-[#3a4a78]">City</span>
                <select value={upCityId} onChange={(e) => { void loadRemoteCity(e.target.value); }} disabled={!upCities.length} className={INPUT}>
                  <option value="">{upCities.length ? 'Choose a city…' : 'Choose a region first'}</option>
                  {upCities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
            </div>
          )}
          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
            <label className="col-span-2 block">
              <span className="mb-0.5 block text-[10px] font-semibold text-[#3a4a78]">What to share</span>
              <select value={uploadPick} onChange={(e) => pickSource(e.target.value)} className={INPUT} disabled={!sources.length}>
                <option value="">{sources.length ? 'Choose what to share…' : city ? `No ${tab === 'city' ? 'city' : tab === 'building' ? 'custom buildings' : 'saved scenarios'} to share yet` : 'Choose a city first'}</option>
                {sources.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-0.5 block text-[10px] font-semibold text-[#3a4a78]">Name (2-40 characters)</span>
              <input value={uploadName} onChange={(e) => setUploadName(e.target.value)} maxLength={40} className={INPUT} />
            </label>
            <label className="block">
              <span className="mb-0.5 block text-[10px] font-semibold text-[#3a4a78]">Short description (optional)</span>
              <input value={uploadDesc} onChange={(e) => setUploadDesc(e.target.value)} maxLength={160} className={INPUT} />
            </label>
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <button onClick={() => { void upload(); }} disabled={!uploadPick || !uploadName.trim() || busy === 'upload'} className={`${GOLD} disabled:opacity-50`}>
              {busy === 'upload' ? 'Uploading…' : '⬆ Share on the Exchange'}
            </button>
            {!city && (
              <span className="text-[10px] text-[#4a5a84]">Open the city → Exchange to share its scenarios and buildings too.</span>
            )}
            {city && tab === 'building' && sources.length === 0 && (
              <span className="text-[10px] text-[#4a5a84]">Make a building in 🏗️ Architect first.</span>
            )}
          </div>
        </div>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <input
          value={query}
          onChange={(e) => { setQuery(e.target.value); setPage(1); }}
          maxLength={40}
          aria-label={`Search ${tab === 'city' ? 'cities' : tab === 'scenario' ? 'scenarios' : 'buildings'}`}
          placeholder={`Search ${tab === 'city' ? 'cities' : tab === 'scenario' ? 'scenarios' : 'buildings'}…`}
          className={`${INPUT} min-w-0 flex-1`}
        />
        {showRegionSelect && (
          <label className="flex shrink-0 items-center gap-1 whitespace-nowrap text-[10px] font-semibold text-[#3a4a78]">
            Import into
            <select
              value={importRegionId}
              onChange={(e) => setImportRegionId(e.target.value === '' ? '' : Number(e.target.value))}
              className={`${INPUT} w-auto`}
            >
              <option value="">region…</option>
              {(regions ?? []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </label>
        )}
      </div>

      {codeShown && (
        <div className="mt-2 rounded-lg border border-[#9fb0e0] bg-white/65 p-2.5">
          <div className="text-[10px] font-bold uppercase tracking-wide text-[#3a4a78]">Share code · {codeShown.name}</div>
          <textarea readOnly value={codeShown.code} rows={2} className={`${INPUT} mt-1 font-mono text-[10px]`} />
          <div className="mt-1 flex justify-end gap-1.5">
            <button onClick={copyCode} className={GOLD}>Copy code</button>
            <button onClick={() => setCodeShown(null)} className={BTN}>Close code</button>
          </div>
        </div>
      )}

      <div className="mt-2 min-h-0 flex-1 overflow-y-auto">
        {error && (
          <div className="rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-2 text-[11px] text-rose-800">{error}</div>
        )}
        {!data && !error && (
          <div className="rounded-lg border border-dashed border-[#9fb0e0] px-2.5 py-3 text-center text-[11px] text-[#4a5a84]">Loading the Exchange…</div>
        )}
        {data && items.length === 0 && !error && (
          <div className="rounded-lg border border-dashed border-[#9fb0e0] px-2.5 py-3 text-center text-[11px] text-[#4a5a84]">
            {query.trim() ? `Nothing matches “${query.trim()}”.` : shownPage > 1 ? `No more ${tab === 'city' ? 'cities' : tab === 'scenario' ? 'scenarios' : 'buildings'} on this page.` : `No shared ${tab === 'city' ? 'cities' : tab === 'scenario' ? 'scenarios' : 'buildings'} yet: press ⬆ Upload to share the first one.`}
          </div>
        )}
        <div className="space-y-1.5">
          {items.map((item) => (
            <div key={item.id} className="rounded-lg border border-[#9fb0e0] bg-white/65 p-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold text-[#142040]">{item.name}</div>
                  <div className="text-[10px] text-[#4a5a84]">
                    by {item.author} · {new Date(item.created_at).toLocaleDateString('en-US')} · ⬇ {item.downloads}
                    {item.mine ? ' · yours' : ''}
                  </div>
                </div>
                <span className="shrink-0 rounded bg-[#1b2852]/80 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">{item.kind}</span>
              </div>
              {item.description && <p className="mt-1 text-[11px] leading-snug text-[#3a4a78]">{item.description}</p>}
              <div className="mt-1 text-[10px] text-[#4a5a84]">{item.summary.detail}</div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() => { void download(item); }}
                  disabled={busy === item.id}
                  className={`${GOLD} disabled:opacity-50`}
                >
                  {busy === item.id
                    ? 'Working…'
                    : item.kind === 'city'
                      ? '⬇ Import city'
                      : city
                        ? item.kind === 'scenario' ? '⬇ Import & start' : '⬇ Import building'
                        : '⬇ Get code'}
                </button>
                {item.mine && (
                  <button
                    onClick={() => { void remove(item); }}
                    disabled={busy === item.id}
                    className="rounded border border-[#c07a7a] bg-[#ffe2e2] px-2 py-1 text-[10px] font-semibold text-[#6a1e1e] transition hover:bg-[#ffd0d0] disabled:opacity-50"
                  >
                    Delete
                  </button>
                )}
                {item.kind === 'city' && !regionId && importRegionId === '' && (
                  <span className="text-[10px] text-[#4a5a84]">Choose the region to import into.</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#9fb0e0] pt-2 text-[10px] text-[#4a5a84]">
        <span>
          {loading ? 'Loading…' : `${data?.total ?? 0} shared ${tab === 'city' ? 'cities' : tab === 'scenario' ? 'scenarios' : 'buildings'}`}
        </span>
        <div className="flex items-center gap-1.5">
          <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={shownPage <= 1} className={`${BTN} disabled:opacity-40`}>← Prev</button>
          <span>{shownPage} / {pages}</span>
          <button onClick={() => setPage((p) => Math.min(pages, p + 1))} disabled={shownPage >= pages} className={`${BTN} disabled:opacity-40`}>Next →</button>
        </div>
        <button onClick={onClose} className={BTN}>Close</button>
      </div>
    </div>
  );
}
