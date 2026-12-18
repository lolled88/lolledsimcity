// ---------------------------------------------------------------------------
// Progetti dell'architetto (WP-08, condivisi con Exchange in WP-11): pulizia e
// normalizzazione dei campi di un edificio personalizzato, senza dipendere da
// City. Usata da `City.addCustomBuilding`/`replaceCustomBuilding` e dalla
// validazione dei codici di condivisione e degli elementi di Exchange.
// ---------------------------------------------------------------------------
import { cleanDesign, designMainMaterial, type BuildingDesign } from './design';

/** Campi di un progetto dell'architetto senza l'indice (0..9) del salvataggio. */
export interface CustomBuildingDef {
  name: string;
  size: number;
  /** altezza visiva dell'edificio in pixel */
  height: number;
  color: string;
  accent: string;
  cost: number;
  upkeep: number;
  jobs: number;
  /** positivo = produce energia/acqua, negativo = consuma */
  power: number;
  water: number;
  pollution: number;
  landmark: boolean;
  /** architetto del progetto (facoltativo) */
  architect?: string;
  /** descrizione del progetto (facoltativa) */
  desc?: string;
  /** progetto a blocchi: assente nei progetti semplici */
  design?: BuildingDesign;
}

/** Normalizza i campi di un progetto dell'architetto (nome 2–30, misure e costi nei limiti). */
export function cleanCustomBuilding(def: Partial<CustomBuildingDef>):
  { ok: boolean; message?: string; value?: CustomBuildingDef } {
  const name = typeof def.name === 'string' ? def.name.trim() : '';
  if (name.length < 2 || name.length > 30) return { ok: false, message: 'Building name must be 2-30 characters' };
  const sizeIn = Number.isFinite(def.size) ? Number(def.size) : 1;
  // un progetto a blocchi può arrivare a 4×4; un progetto semplice resta 1..3
  const design = def.design ? cleanDesign(def.design, sizeIn) : undefined;
  const maxSize = design ? 4 : 3;
  const color = typeof def.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(def.color) ? def.color : '#c8c0b0';
  const accent = typeof def.accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(def.accent) ? def.accent : '#5a6a7a';
  const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
  const clean: CustomBuildingDef = {
    name,
    size: Math.max(1, Math.min(maxSize, Math.round(sizeIn))),
    height: Math.max(28, Math.min(130, Math.round(num(def.height, 60)))),
    color,
    accent,
    cost: Math.max(0, Math.min(100000, Math.round(num(def.cost, 500)))),
    upkeep: Math.max(0, Math.min(2000, Math.round(num(def.upkeep, 10)))),
    jobs: Math.max(0, Math.min(1000, Math.round(num(def.jobs, 0)))),
    power: Math.max(-500, Math.min(1000, Math.round(num(def.power, 0)))),
    water: Math.max(-500, Math.min(1000, Math.round(num(def.water, 0)))),
    pollution: Math.max(0, Math.min(0.9, num(def.pollution, 0))),
    landmark: !!def.landmark,
  };
  const architect = typeof def.architect === 'string' ? def.architect.trim().slice(0, 30) : '';
  const desc = typeof def.desc === 'string' ? def.desc.trim().slice(0, 120) : '';
  if (architect) clean.architect = architect;
  if (desc) clean.desc = desc;
  if (design) {
    clean.design = design;
    clean.size = design.size;
    // i colori del progetto a blocchi seguono il materiale principale
    const mat = designMainMaterial(design);
    if (mat) { clean.color = mat.color; clean.accent = mat.accent; }
  }
  return { ok: true, value: clean };
}
