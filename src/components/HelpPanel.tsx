'use client';

// ---------------------------------------------------------------------------
// Help (WP-11): guida in gioco con tre schede — Controls (tasti e pannelli),
// Glossary (dizionario dei termini, cap. 201-211) e FAQ (domande strategiche,
// cap. 121-126). La ricerca filtra glossario e FAQ; le voci sono testi
// originali in inglese (src/game/glossary.ts). Si apre dal pannello Help in
// città e dal pulsante Help nella pagina delle regioni.
// ---------------------------------------------------------------------------

import { useState } from 'react';
import { searchFaq, searchGlossary } from '@/game/glossary';
import { TUTORIAL_STEPS } from '@/game/tutorial';

export const CONTROLS: [string, string][] = [
  ['Right toolbar', 'Tool palettes: View, Landscape, Zones, Transport, Utilities, Civic, Specials, Emergency'],
  ['Landscape', 'Raise / lower / level the terrain · create water (ponds, lakes, canals) · plant trees, click again for a giant tree (Demolish clears them and drains dug water)'],
  ['Zones', 'Residential, Commercial, Industrial: low / medium / high density · Special zones: Landfill (2×2+), Airport (5×3+, 1915), Seaport (6×2+, shoreline to the map edge) · De-zone'],
  ['Q / W / E', 'Residential zone: low / medium / high density'],
  ['A / S / D', 'Commercial zone: low / medium / high density'],
  ['Z / X / C', 'Industrial zone: low / medium / high density'],
  ['R', 'Road · L power line · I water pipe'],
  ['Transport palette', 'Street, Road, Avenue, Highway, Rail Track, Lay Subway Rail, Train Station, Subway Station, Subway-to-Rail, Bus Stop, On-Ramp, Airport, Seaport'],
  ['Transit', 'Bus stops need a street, road or avenue beside them; subway stations need a subway rail; subway-to-rail links need a rail track and a subway rail; on-ramps go on a corner between a highway and a road'],
  ['Networks', 'Power lines and water pipes are layers: they pass under roads, zones and buildings'],
  ['Drag on the map', 'Hold and release: line (roads, networks, landscape) or rectangle (zones, demolish)'],
  ['Bridges', 'Drag a road across water: straight bridge deck on pillars, land at both ends'],
  ['H / F / P', 'Hospital · Fire station · Police station'],
  ['J / K / T / Y', 'Park · School · Train station · Landfill'],
  ['Building preview', 'Hover the map: the n×n footprint, the ghost building and whether it can be placed appear before clicking'],
  ['Structures panel', 'City data → Structures & costs: quantity built, size, cost, upkeep and benefits of every structure'],
  ['Neighbors', 'Footer → 🤝 Neighbors: connection per resource (power line, water pipe, road), deal terms and contracts with Replace-style Sell/Buy/Terminate; Meet with neighbor opens News Topics, Briefings and Ordinances for each of the 7 advisors'],
  ['Rewards', 'City data → 🏆 Rewards & opportunities: proposals and gifts with Available / Waiting / Locked; Impact Analysis and Dismiss in the dialog'],
  ['Population chart', 'Click Pop in the bottom bar (or the Population tile in City data) to see the population trend'],
  ['B / V · Alt+click', 'Demolish / clear zones · demolish tile'],
  ['G', 'Block grid overlay'],
  ['O', 'Budget & ordinances'],
  ['M', 'City data (normal, networks, land value, pollution, traffic, RCI maps)'],
  ['1–5 · + / −', 'Zoom levels'],
  ['? / ÷ · < / >', 'Pause · game speed'],
  ['Arrows · Space', 'Pan view · center on cursor'],
  ['Shift + ← / →', 'Rotate the view by 90°'],
  ['Query tool · Ctrl + click', 'Inspect terrain, zone, building (capacity, use, age, historical, abandoned) and networks in the Query window; Make Historical protects a building from the bulldozer'],
  ['View City Layers', 'Toggle above-ground layers (transport, power lines, flora, zoned buildings, other buildings, zones), underground layers (subways, pipes), city data views (aura, crime, density, power, flammability, land value, pollution, traffic, water, zones), terrain grid, use as mini-map, default view'],
  ['News ticker', 'Orange = information, green underlined = advisor (click to open), yellow = status/pause, red underlined = emergency (click to center the view or open the disaster)'],
  ['Snapshots', 'Snapshot album: small / medium / large, caption, take snapshot, zoom, delete; saved in the database or in this browser when offline'],
  ['Exchange', 'Share a city, a scenario or a building with a name and a short description; search what other mayors shared and download it'],
  ['Hide toolbars', 'Footer → Hide UI hides the bars and panels; Show UI restores them'],
  ['F2 · Ctrl+S', 'Save city'],
  ['Esc', 'Close palettes and panels / back to hand'],
];

export interface HelpPanelProps {
  /** chiude la finestra Help (se è una finestra) */
  onClose?: () => void;
  /** avvia il tutorial guidato: se manca, il pulsante non si vede */
  onStartTutorial?: () => void;
  /** scheda iniziale */
  initialTab?: HelpTab;
}

export type HelpTab = 'controls' | 'glossary' | 'faq';

const TABS: { id: HelpTab; label: string }[] = [
  { id: 'controls', label: 'Controls' },
  { id: 'glossary', label: 'Glossary' },
  { id: 'faq', label: 'FAQ' },
];

export default function HelpPanel({ onClose, onStartTutorial, initialTab = 'controls' }: HelpPanelProps) {
  const [tab, setTab] = useState<HelpTab>(initialTab);
  const [query, setQuery] = useState('');
  const glossary = searchGlossary(query);
  const faq = searchFaq(query);
  const searching = tab === 'glossary' || tab === 'faq';

  return (
    <div className="flex min-h-0 flex-col text-[#3a2c1c]">
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#c8b58a] pb-1.5">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`rounded border px-2.5 py-1 text-[11px] font-semibold transition ${tab === t.id ? 'border-[#8a6a3a] bg-[#e3d2ae] text-[#3a2c1c]' : 'border-[#c8b58a] bg-[#fbf4e2] text-[#5b3f1c] hover:bg-white/60'}`}
          >
            {t.label}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-1.5">
          {onStartTutorial && (
            <button
              onClick={onStartTutorial}
              className="rounded border border-[#a27a30] bg-gradient-to-b from-[#e3b64f] to-[#c9962f] px-2.5 py-1 text-[11px] font-semibold text-[#2a1e10] transition hover:from-[#eec464]"
            >
              ▶ Start tutorial ({TUTORIAL_STEPS.length} steps)
            </button>
          )}
          {onClose && (
            <button onClick={onClose} aria-label="Close help" className="rounded border border-[#c8b58a] bg-[#fbf4e2] px-2 py-1 text-[11px] text-[#5b3f1c] hover:bg-white/60">✕</button>
          )}
        </div>
      </div>

      {searching && (
        <div className="mt-2 flex items-center gap-1.5">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            maxLength={40}
            placeholder={tab === 'glossary' ? 'Search the glossary…' : 'Search the FAQ…'}
            className="min-w-0 flex-1 rounded border border-[#c8b58a] bg-white/80 px-2 py-1 text-xs text-[#3a2c1c] outline-none focus:border-[#a27a30]"
          />
          {query && (
            <button onClick={() => setQuery('')} className="rounded border border-[#c8b58a] bg-[#fbf4e2] px-2 py-1 text-[10px] font-semibold text-[#5b3f1c] hover:bg-white/60">
              Clear
            </button>
          )}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto pt-2">
        {tab === 'controls' && (
          <>
            <dl className="space-y-1.5 text-xs">
              {CONTROLS.map(([keys, desc]) => (
                <div key={keys} className="flex items-start gap-3 rounded-lg border border-[#c8b58a] bg-[#fbf4e2] px-2.5 py-1.5">
                  <dt className="w-32 shrink-0 font-mono font-semibold text-[#5b3f1c]">{keys}</dt>
                  <dd className="text-[#4a3a26]">{desc}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 rounded-lg border border-[#c8b58a] bg-[#fbf4e2] px-2.5 py-1.5 text-[11px] leading-snug text-[#4a3a26]">
              <b>Secrets (hold Shift and type):</b> goldenkey (+10,000 §) · greencity (green rules, trash cleared, approval) ·
              boomtown (RCI subsidies +5,000 §) · calmharbor (no disasters for 480 days).
            </p>
            <p className="mt-2 rounded-lg border border-[#c8b58a] bg-[#fbf4e2] px-2.5 py-1.5 text-[11px] leading-snug text-[#4a3a26]">
              <b>Tutorial:</b> {TUTORIAL_STEPS.length} guided steps walk through a new city — roads, zones, power, water,
              services, finances, data maps and disasters — and end with the guided scenario First Steps.
            </p>
          </>
        )}

        {tab === 'glossary' && (
          <div className="space-y-1.5">
            <div className="text-[10px] text-[#6a5a3a]">{glossary.length} of {searchGlossary('').length} terms{query ? ` for “${query}”` : ''}</div>
            {glossary.length === 0 && (
              <div className="rounded-lg border border-dashed border-[#c8b58a] px-2.5 py-3 text-center text-[11px] text-[#6a5a3a]">
                No term matches “{query}”: try a shorter word.
              </div>
            )}
            {glossary.map((g) => (
              <div key={g.term} className="rounded-lg border border-[#c8b58a] bg-[#fbf4e2] px-2.5 py-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-bold text-[#5b3f1c]">{g.term}</span>
                  <span className="shrink-0 text-[10px] italic text-[#8a6a3a]">{g.short}</span>
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-[#4a3a26]">{g.text}</p>
              </div>
            ))}
          </div>
        )}

        {tab === 'faq' && (
          <div className="space-y-1.5">
            <div className="text-[10px] text-[#6a5a3a]">{faq.length} of {searchFaq('').length} questions{query ? ` for “${query}”` : ''}</div>
            {faq.length === 0 && (
              <div className="rounded-lg border border-dashed border-[#c8b58a] px-2.5 py-3 text-center text-[11px] text-[#6a5a3a]">
                No question matches “{query}”: try a shorter word or open the Advisors panel in the city.
              </div>
            )}
            {faq.map((f) => (
              <div key={f.id} className="rounded-lg border border-[#c8b58a] bg-[#fbf4e2] px-2.5 py-1.5">
                <div className="text-[9px] font-bold uppercase tracking-wide text-[#8a6a3a]">{f.topic}</div>
                <div className="mt-0.5 text-xs font-bold text-[#5b3f1c]">{f.question}</div>
                <p className="mt-0.5 text-[11px] leading-snug text-[#4a3a26]">{f.answer}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
