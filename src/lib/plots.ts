// ---------------------------------------------------------------------------
// Lotti di città nella regione: ogni città occupa un rettangolo di settori
// (plot_w x plot_h, 1..MAX_PLOT). Qui stanno i controlli di sovrapposizione,
// adiacenza e appartenenza usati dalle API e dalla vista regione.
// ---------------------------------------------------------------------------

export interface PlotRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function plotOf(c: { sector_x: number; sector_y: number; plot_w?: number | null; plot_h?: number | null }): PlotRect {
  return {
    x: Math.round(Number(c.sector_x)),
    y: Math.round(Number(c.sector_y)),
    w: Math.max(1, Math.round(Number(c.plot_w ?? 1))),
    h: Math.max(1, Math.round(Number(c.plot_h ?? 1))),
  };
}

/** Vero se i due lotti condividono un tratto di confine (sono vicini di lato). */
export function plotsAdjacent(a: PlotRect, b: PlotRect): boolean {
  const sideX = (a.x + a.w === b.x || b.x + b.w === a.x) && Math.max(a.y, b.y) < Math.min(a.y + a.h, b.y + b.h);
  const sideY = (a.y + a.h === b.y || b.y + b.h === a.y) && Math.max(a.x, b.x) < Math.min(a.x + a.w, b.x + b.w);
  return sideX || sideY;
}

export function plotsOverlap(a: PlotRect, b: PlotRect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

export function plotContains(p: PlotRect, sx: number, sy: number): boolean {
  return sx >= p.x && sx < p.x + p.w && sy >= p.y && sy < p.y + p.h;
}
