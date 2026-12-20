// ---------------------------------------------------------------------------
// Tabella dei controlli del pannello Help (tasti e pannelli): dati puri, usati
// da HelpPanel.tsx e dai test del motore.
// ---------------------------------------------------------------------------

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
  ['? or / · < or >', 'Pause · game speed'],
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

