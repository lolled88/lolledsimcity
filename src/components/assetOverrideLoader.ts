'use client';

// ---------------------------------------------------------------------------
// Fase 4 (opzionale) — caricamento dei PNG di override da una cartella locale:
// i file restano nel browser (nessun caricamento in rete), si leggono solo con
// la preferenza "Local asset overrides" attiva e mai in produzione (Vercel).
// ---------------------------------------------------------------------------

import {
  ASSET_OVERRIDE_LIMITS, cleanOverrideManifest, clearOverrides, overrideAllowed, overrideCount,
  overrideKeyFromFileName, setOverride, type OverrideBitmap,
} from '@/game/assetOverride';
import { getPrefs } from '@/game/prefs';
import { clearOverrideSprites } from './sprites';

export interface OverrideLoadResult {
  loaded: number;
  skipped: number;
  errors: string[];
}

/** Vero se il loader locale può essere usato qui: sviluppo o localhost. */
export function localOverrideAvailable(): boolean {
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  return overrideAllowed({ nodeEnv: process.env.NODE_ENV, host });
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('PNG non leggibile'));
    img.src = url;
  });
}

/**
 * Carica da una cartella locale i PNG di override: ogni file si chiama come la
 * chiave logica (es. `zone.r.1.0.png`) oppure c'è un `manifest.json` con
 * chiave → nome del file. Tutto quello che non è valido viene saltato.
 */
export async function loadOverrideFiles(fileList: File[]): Promise<OverrideLoadResult> {
  const result: OverrideLoadResult = { loaded: 0, skipped: 0, errors: [] };
  if (!localOverrideAvailable() || !getPrefs().assetOverrides) return result;
  clearOverrides();
  clearOverrideSprites();
  let manifest: Record<string, string> | null = null;
  const files = new Map<string, File>();
  for (const f of fileList) {
    if (f.name === 'manifest.json') {
      try {
        manifest = cleanOverrideManifest(JSON.parse(await f.text()));
      } catch {
        result.errors.push('manifest.json is not valid JSON');
      }
      continue;
    }
    files.set(f.name, f);
  }
  const pairs: [string, string][] = [];
  if (manifest) {
    for (const [key, fileName] of Object.entries(manifest)) pairs.push([key, fileName]);
  } else {
    for (const name of files.keys()) {
      const key = overrideKeyFromFileName(name);
      if (key) pairs.push([key, name]);
      else result.skipped++;
    }
  }
  for (const [key, fileName] of pairs) {
    const file = files.get(fileName) ?? fileList.find((f) => f.name === fileName);
    if (!file) {
      result.skipped++;
      continue;
    }
    if (file.size > ASSET_OVERRIDE_LIMITS.maxBytes) {
      result.skipped++;
      result.errors.push(`${file.name}: too large`);
      continue;
    }
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImage(url);
      if (img.naturalWidth < 1 || img.naturalHeight < 1 ||
        img.naturalWidth > ASSET_OVERRIDE_LIMITS.maxSide || img.naturalHeight > ASSET_OVERRIDE_LIMITS.maxSide) {
        result.skipped++;
        result.errors.push(`${file.name}: size out of range`);
        continue;
      }
      const bitmap: OverrideBitmap = { source: img, width: img.naturalWidth, height: img.naturalHeight };
      if (setOverride(key, bitmap)) result.loaded++;
      else result.skipped++;
    } catch {
      result.skipped++;
      result.errors.push(`${file.name}: not a readable PNG`);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  return result;
}

/** Toglie tutti gli override locali: si torna agli sprite procedurali. */
export function clearOverrideImages(): void {
  clearOverrides();
  clearOverrideSprites();
}

export { overrideCount };
