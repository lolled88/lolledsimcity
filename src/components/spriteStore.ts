// ---------------------------------------------------------------------------
// Store delle cache di sprite con tetto di pixel, condiviso da sprites.ts e dai
// moduli della grafica avanzata (terreno, strade, attori, acqua). Quando si
// supera il tetto si scartano gli sprite usati meno di recente e si libera
// subito il canvas (larghezza e altezza a 0), senza aspettare il garbage
// collector: la memoria resta limitata e le cache nuove riusano lo stesso LRU.
// ---------------------------------------------------------------------------

export interface CachedSprite {
  canvas: HTMLCanvasElement;
}

export interface CacheInfo {
  /** sprite tenuti in cache */
  size: number;
  /** pixel totali dei canvas in cache */
  pixels: number;
  /** tetto di pixel della cache */
  maxPixels: number;
}

export interface BoundedCache<T extends CachedSprite = CachedSprite> {
  get(key: string): T | undefined;
  set(key: string, sp: T): void;
  clear(): void;
  size(): number;
  pixels(): number;
  maxPixels(): number;
  info(): CacheInfo;
}

/** Cache LRU con tetto di pixel: `get` rinnova l'ordine, `set` scarta i più vecchi. */
export function pixelCache<T extends CachedSprite = CachedSprite>(maxPixels: number): BoundedCache<T> {
  const cap = Math.max(1, Math.floor(maxPixels));
  const map = new Map<string, T>();
  let total = 0;
  const px = (sp: T) => sp.canvas.width * sp.canvas.height;
  const release = (sp: T) => {
    // libera il buffer del canvas senza aspettare il garbage collector
    sp.canvas.width = 0;
    sp.canvas.height = 0;
  };
  const drop = (key: string) => {
    const sp = map.get(key);
    if (!sp) return;
    map.delete(key);
    total -= px(sp);
    release(sp);
  };
  return {
    get(key) {
      const sp = map.get(key);
      if (!sp) return undefined;
      // rinnova l'ordine: l'ultimo usato resta
      map.delete(key);
      map.set(key, sp);
      return sp;
    },
    set(key, sp) {
      if (map.has(key)) drop(key);
      map.set(key, sp);
      total += px(sp);
      while (total > cap && map.size > 1) {
        const oldest = map.keys().next().value;
        if (oldest === undefined) break;
        drop(oldest);
      }
    },
    clear() {
      for (const key of [...map.keys()]) drop(key);
    },
    size: () => map.size,
    pixels: () => total,
    maxPixels: () => cap,
    info: () => ({ size: map.size, pixels: total, maxPixels: cap }),
  };
}
