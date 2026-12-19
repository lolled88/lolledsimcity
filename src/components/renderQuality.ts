// ---------------------------------------------------------------------------
// Qualità adattiva (punto 6 del piano grafico, docs/piano-grafica-avanzata.md):
// tre livelli — 0 piena (sprite + accessori extra), 1 standard (sprite +
// dettagli normali), 2 essenziale (terreno e strade vettoriali, niente
// accessori extra). In modalità auto il livello segue la media mobile dei
// frame con isteresi (come ANIM_BUDGET); la preferenza Graphics quality lo
// fissa su High (0) o Performance (2). Il livello non cambia il gioco.
// ---------------------------------------------------------------------------

import { NIGHT, RENDER_QUALITY } from '../game/renderSpec';

export type QualityLevel = 0 | 1 | 2;
export type QualityMode = 'auto' | 'high' | 'performance';

const state: { level: QualityLevel; mode: QualityMode; cost: number; slow: number; fast: number } = {
  level: RENDER_QUALITY.standard,
  mode: 'auto',
  cost: 0,
  slow: 0,
  fast: 0,
};

/** Modalità valida: 'auto' (segue i frame), 'high' (piena) o 'performance' (essenziale). */
export function qualityModeOf(raw: unknown): QualityMode {
  return raw === 'high' || raw === 'performance' ? raw : 'auto';
}

/**
 * Imposta la preferenza Graphics quality: high → livello 0 piena,
 * performance → livello 2 essenziale, auto lascia il livello corrente e
 * riprende a seguire i frame.
 */
export function setQualityMode(mode: QualityMode | string | null | undefined): void {
  const m = qualityModeOf(mode);
  state.mode = m;
  state.slow = 0;
  state.fast = 0;
  if (m === 'high') state.level = RENDER_QUALITY.full;
  else if (m === 'performance') state.level = RENDER_QUALITY.essential;
}

/** Livello corrente 0..2 (lo usa il renderer per sprite, vettoriale e accessori). */
export function qualityLevel(): QualityLevel {
  return state.level;
}

/** Stato della qualità per le misure (`window.__perf` e test). */
export function qualityInfo() {
  return { level: state.level, mode: state.mode, costMs: state.cost, slow: state.slow, fast: state.fast };
}

/** Riporta la qualità allo stato iniziale: livello 1 standard, modalità auto. */
export function resetQuality(): void {
  state.level = RENDER_QUALITY.standard;
  state.mode = 'auto';
  state.cost = 0;
  state.slow = 0;
  state.fast = 0;
}

/**
 * Misura il tempo di un frame di animazioni (ms): media mobile con peso
 * RENDER_QUALITY.smooth (0,8) e isteresi di RENDER_QUALITY.hold frame.
 * In modalità auto: media sopra slowMs → si sale di livello (fino al 2
 * essenziale); media sotto fastMs → si scende (fino allo 0 pieno).
 */
export function noteFrameMs(ms: number): void {
  if (!Number.isFinite(ms) || ms <= 0) return;
  const k = RENDER_QUALITY.smooth;
  state.cost = state.cost === 0 ? ms : state.cost * k + ms * (1 - k);
  if (state.mode !== 'auto') {
    state.slow = 0;
    state.fast = 0;
    return;
  }
  if (state.cost > RENDER_QUALITY.slowMs) {
    state.fast = 0;
    state.slow++;
    if (state.slow >= RENDER_QUALITY.hold && state.level < RENDER_QUALITY.essential) {
      state.level = (state.level + 1) as QualityLevel;
      state.slow = 0;
    }
  } else if (state.cost < RENDER_QUALITY.fastMs) {
    state.slow = 0;
    state.fast++;
    if (state.fast >= RENDER_QUALITY.hold && state.level > RENDER_QUALITY.full) {
      state.level = (state.level - 1) as QualityLevel;
      state.fast = 0;
    }
  } else {
    state.slow = 0;
    state.fast = 0;
  }
}

/**
 * Grado di buio (0..1) da un'ora del giorno (0..24): 0 di giorno (7–18),
 * sale in 2 ore all'imbrunire (18–20), 1 a notte piena (20–5), scende in
 * 2 ore all'alba (5–7). Ora fuori scala → 0.
 */
export function nightFactor(hour: number): number {
  if (!Number.isFinite(hour)) return 0;
  const h = ((hour % 24) + 24) % 24;
  if (h >= 20 || h < 5) return 1;
  if (h >= 18) return (h - 18) / 2;
  if (h < 7) return 1 - (h - 5) / 2;
  return 0;
}

/** True quando il grado di buio è oltre la soglia degli sprite notturni. */
export function nightSpritesOn(night: number): boolean {
  return night > NIGHT.nightSwitch;
}
