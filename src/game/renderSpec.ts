// ---------------------------------------------------------------------------
// Specifica visiva (Fase 1 del piano grafiche, docs/spec/rendering.md): regole
// originali nostre per il rendering procedurale — griglia isometrica 2:1, tile
// 64×32, luce e ombra, palette ancora, finestre e tetti, soglie LOD. I numeri di
// riferimento (medie della scheda assets-reference.md) servono solo a scegliere
// proporzioni e toni: nessun asset originale viene usato o copiato.
// ---------------------------------------------------------------------------

export type Rgb = [number, number, number];

/** Geometria isometrica: griglia 2:1, tile 64×32 allo zoom 1. */
export const ISO = {
  /** rapporto della griglia (larghezza : altezza = 2 : 1) */
  ratio: 2,
  /** tile allo zoom 1 (px logici) */
  tileW: 64,
  tileH: 32,
  /** mezza tile (base dello sprite) */
  halfW: 32,
  halfH: 16,
  /** livelli di zoom della scheda di riferimento (larghezza in px): ⅛, ¼, ½, 1 */
  refZoomWidths: [8, 16, 32, 64] as const,
  /** zoom della camera: dal livello ½ (tile 32×16) a 2,2 */
  minZoom: 0.5,
  maxZoom: 2.2,
  /** quota del terreno: un passo per livello (px allo zoom 1) */
  elevStep: 7,
  elevLevels: 10,
} as const;

/** Luce: la faccia sinistra è illuminata, la destra in ombra, il tetto più chiaro di entrambe. */
export const LIGHT = {
  leftMul: 1.1,
  rightMul: 0.78,
  /** caduta del gradiente della faccia sinistra (stop inferiore = leftMul × caduta) */
  leftFalloff: 0.84,
  roofMul: 1.24,
  /** muratura: righe chiare sulla faccia illuminata, scure sull'ombra */
  masonryLight: 0.08,
  masonryShade: 0.14,
  /** cornice sotto il tetto e occlusione ambientale a terra */
  corniceAlpha: 0.32,
  aoAlpha: 0.22,
  /** biselli e occlusioni (piano grafica edifici): bordo esterno della faccia sinistra
   *  (luce) e destra (ombra), occlusione sotto il tetto, rimbalzo del prato alla
   *  base, luce del cielo sul bordo alto */
  edgeLight: 0.34,
  edgeShade: 0.3,
  aoTop: 0.18,
  skyRim: 0.12,
  groundBounce: 0.07,
  /** finestre: cornice chiara/scura, davanzale, ombra in alto e luci accese */
  windowFrameLight: 'rgba(236, 228, 212, 0.55)',
  windowFrameShade: 'rgba(96, 84, 72, 0.55)',
  windowSill: 'rgba(255, 250, 238, 0.35)',
  windowTopShade: 'rgba(20, 16, 14, 0.35)',
  windowFrameInset: 0.16,
  /** probabilità (da hash deterministico) di una finestra accesa */
  windowLitChance: 0.32,
  /** vetrate continue dei grattacieli moderni: riflesso del cielo e luci accese */
  glassLeftMul: 1,
  glassRightMul: 0.8,
  glassSky: [214, 238, 252] as Rgb,
  glassReflectLeft: 'rgba(255, 255, 255, 0.12)',
  glassReflectRight: 'rgba(230, 244, 255, 0.07)',
  glassBand: 'rgba(20, 40, 60, 0.14)',
  glassLitLeft: 'rgba(255, 238, 176, 0.72)',
  glassLitRight: 'rgba(255, 232, 160, 0.45)',
  glassLitChance: 0.14,
  /** tegole del tetto: bande e riga scura */
  roofBandAlpha: 0.18,
  roofBandColor: [40, 24, 16] as Rgb,
  roofBands: 4,
} as const;

/**
 * Sole e luce dei volumi (piano grafica edifici 2, step 2): direzione verso il
 * sole (x a destra, y a sinistra, z in alto), luce d'ambiente e del sole.
 * La faccia sinistra resta la più chiara, la destra la più scura, il tetto il
 * più chiaro di tutti; le superfici inclinate prendono la luce dal loro
 * versore (il sole sulla falda esposta, ombra sull'altra).
 */
export const SUN = {
  dir: [-0.32, 0.52, 0.79] as [number, number, number],
  ambient: 0.78,
  sun: 0.615,
  /** facce rivolte in basso (intradossi di balconi e pensiline) */
  under: 0.72,
} as const;

/** Luminanza di una faccia dal versore (nx, ny, nz): 0,78 in ombra, ~1,10 a sinistra, ~1,27 in alto. */
export function sunMul(nx: number, ny: number, nz: number): number {
  const l = Math.hypot(nx, ny, nz) || 1;
  const d = Math.max(0, (nx * SUN.dir[0] + ny * SUN.dir[1] + nz * SUN.dir[2]) / l);
  const base = SUN.ambient + SUN.sun * d;
  return nz < 0 ? base * SUN.under : base;
}

/**
 * Pipeline a due scale (piano grafica edifici 2, step 1): gli sprite si cuociono
 * a scala 2; dai 1,4× di zoom e in qualità piena o standard si usa lo sprite
 * nitido a scala 3 (cache dedicate).
 */
export const SPRITE_LOD = {
  baseScale: 2,
  crispScale: 3,
  crispZoom: 1.4,
  crispLevels: [0, 1] as number[],
} as const;

/** Tetti delle cache del livello nitido (pixel; somma con quelli base ≤ 120M). */
export const SPRITE_LOD_BUDGET = {
  zone: 6 * 1024 * 1024,
  building: 8 * 1024 * 1024,
  lot: 8 * 1024 * 1024,
  farm: 0.5 * 1024 * 1024,
  design: 3 * 1024 * 1024,
} as const;

/**
 * Materiali delle facciate (piano grafica edifici 2, step 4): passo dei corsi e
 * dei pezzi in px logici, variazione di tono per pezzo, forza del giunto,
 * riflesso speculare (vetro e metallo) e invecchiamento (colature, muffa,
 * muschio, ruggine).
 */
export const MATERIALS = {
  brick: { courseH: 2.4, pieceW: 4.4, jitter: 0.07, joint: 0.16, specular: 0, weather: 0.9 },
  stone: { courseH: 5, pieceW: 7.5, jitter: 0.06, joint: 0.14, specular: 0, weather: 0.7 },
  concrete: { courseH: 9, pieceW: 9, jitter: 0.03, joint: 0.2, specular: 0.04, weather: 1 },
  metal: { courseH: 14, pieceW: 3.4, jitter: 0.04, joint: 0.24, specular: 0.22, weather: 0.8 },
  stucco: { courseH: 14, pieceW: 14, jitter: 0.03, joint: 0.06, specular: 0, weather: 0.8 },
  wood: { courseH: 3.2, pieceW: 10, jitter: 0.08, joint: 0.2, specular: 0.02, weather: 0.6 },
  glass: { courseH: 8, pieceW: 6, jitter: 0.02, joint: 0.12, specular: 0.38, weather: 0.3 },
} as const;

export type MaterialKey = keyof typeof MATERIALS;

/** Ombra portata: sempre in basso a destra, azzurro scuro trasparente. */
export const SHADOW = {
  /** rombo di contatto sotto il piede (morbido, stretto) */
  color: 'rgba(8, 18, 32, 0.26)',
  offsetX: 2.8,
  offsetY: 2.2,
  scale: 1.04,
  /** ombra della sagoma (tutti gli edifici): colore pieno, px per px di altezza, tetto, soglia,
   *  opacità, passate morbide e larghezza dell'alone */
  castColor: 'rgb(8, 18, 32)',
  castX: 0.46,
  castY: 0.3,
  castMax: 60,
  castMin: 20,
  castAlpha: 0.32,
  castPasses: 3,
  castSoft: 0.9,
} as const;

/** Dettagli delle case (Fase 2): gronda, colmo, zoccolo, persiane, antenna e abbaino. */
export const DETAILS = {
  /** gronda in ombra lungo il bordo basso del tetto e luce sul colmo */
  eaveShadow: 'rgba(26, 20, 16, 0.35)',
  ridgeLight: 'rgba(255, 245, 224, 0.22)',
  /** zoccolo: fascia scura alla base del muro, mescolata al colore del muro */
  foundationMix: 0.55,
  foundationColor: [92, 84, 72] as Rgb,
  /** persiane: colore mescolato al tetto, righe scure e numero di stecche */
  shutterMix: 0.6,
  shutterColor: [74, 60, 46] as Rgb,
  shutterSlat: 'rgba(30, 22, 16, 0.4)',
  shutterSlats: 3,
  /** antenna TV sul tetto: palo, traversini e punta rossa */
  antennaColor: '#c9d2da',
  antennaTip: '#e34b3f',
  antennaHeight: 14,
  /** abbaino: misura rispetto alla larghezza del tetto, altezza del tetto e vetro acceso */
  dormerWidth: 0.26,
  dormerHeight: 3.2,
  dormerPane: 'rgba(255, 228, 150, 0.85)',
  /** ingressi di negozi e uffici: pensilina vetrata, porta scura, ombra e telaio colorato */
  entranceMix: 0.6,
  entranceGlass: 'rgba(198, 226, 242, 0.85)',
  entranceDoor: 'rgba(28, 36, 46, 0.82)',
  entranceShadow: 'rgba(12, 18, 26, 0.28)',
  /** insegne: bordo luminoso in alto e ombra sotto il cartellone */
  signGlow: 'rgba(255, 248, 220, 0.9)',
  signShadow: 'rgba(14, 18, 24, 0.32)',
  /** strisce di sicurezza gialle e scure sopra portoni e banchine industriali */
  hazardYellow: '#e8c23a',
  hazardDark: 'rgba(36, 34, 30, 0.9)',
  hazardStripeHeight: 2.2,
  hazardStripes: 4,
  /** strade: bordo luminoso e in ombra del cordolo negli angoli esposti del marciapiede */
  kerbLight: 'rgba(255, 250, 240, 0.32)',
  kerbShade: 'rgba(20, 24, 30, 0.28)',
  /** giunti dei lastroni del marciapiede: riga del giunto e distanza dal bordo */
  slabJoint: 'rgba(70, 64, 56, 0.22)',
  slabInset: 0.24,
  /** ombra dell'impalcato dei ponti sull'acqua sottostante */
  bridgeShadow: 'rgba(8, 22, 40, 0.24)',
} as const;

/** Strade (punto 2 della grafica avanzata): grana, venature, toppe, crepe, tombini, caditoie e pozzanghere. */
export const ROAD = {
  /** grana dell'asfalto: puntini chiari e scuri */
  grainLight: 'rgba(255, 255, 255, 0.06)',
  grainShade: 'rgba(0, 0, 0, 0.10)',
  /** venature sottili sempre presenti nell'asfalto */
  vein: 'rgba(22, 24, 28, 0.22)',
  /** crepe dei tratti usurati */
  crack: 'rgba(14, 16, 20, 0.42)',
  /** rattoppi: toppa chiara e toppa in ombra */
  patchLight: 'rgba(150, 156, 162, 0.16)',
  patchShade: 'rgba(34, 38, 44, 0.30)',
  /** pozzanghere ferme: acqua, bordo chiaro e riflesso del cielo */
  puddle: 'rgba(42, 66, 94, 0.38)',
  puddleRim: 'rgba(196, 222, 245, 0.38)',
  puddleGlint: 'rgba(226, 242, 255, 0.5)',
  puddleChance: 0.16,
  /** buche: fondo scuro e bordo chiaro */
  pothole: 'rgba(18, 20, 24, 0.62)',
  potholeRim: 'rgba(140, 140, 140, 0.35)',
  /** caditoie lungo il cordolo: griglia scura e feritoie */
  drain: 'rgba(26, 30, 36, 0.72)',
  drainSlit: 'rgba(150, 160, 172, 0.42)',
  drainChance: 0.45,
  /** tombino: luce del coperchio */
  manholeLight: 'rgba(160, 168, 178, 0.45)',
  /** bisello del cordolo */
  curbBevel: 'rgba(255, 250, 240, 0.18)',
  /** segnaletica: linea di arresto, freccia di corsia e tacche di usura */
  stopBar: 'rgba(240, 240, 236, 0.66)',
  arrow: 'rgba(240, 240, 236, 0.6)',
  wornNick: 'rgba(58, 62, 68, 0.45)',
  /** soglie di usura delle strade (fascia 0 nuova, 3 molto usurata) e varianti */
  wearFull: 0.97,
  wearLight: 0.88,
  wearHeavy: 0.75,
  variants: 4,
} as const;

/** Dettagli del bake di edifici, zone e lotti (punto 4 della grafica avanzata). */
export const BAKE = {
  /** pietra a blocchi: giunti chiari e scuri e velo di tinta */
  stoneJointLight: 'rgba(255, 250, 240, 0.22)',
  stoneJointShade: 'rgba(24, 20, 16, 0.28)',
  stoneTint: [186, 176, 158] as Rgb,
  /** cemento con giunti: linee dei pannelli, fori dei tiranti e macchie */
  concreteJoint: 'rgba(40, 42, 44, 0.22)',
  concreteTie: 'rgba(36, 38, 42, 0.35)',
  concreteStain: 'rgba(60, 60, 58, 0.12)',
  /** pannelli metallici: coste verticali, giunti orizzontali e riflesso */
  metalRibLight: 'rgba(255, 255, 255, 0.22)',
  metalRibShade: 'rgba(20, 24, 30, 0.28)',
  metalSeam: 'rgba(20, 24, 30, 0.35)',
  /** intonaco: macchie e crepe */
  stuccoStain: 'rgba(70, 62, 52, 0.10)',
  stuccoCrack: 'rgba(50, 42, 34, 0.28)',
  /** tetti: ardesia a scaglie, rame con patina, ghiaia e membrana */
  slateLight: 'rgba(230, 238, 246, 0.16)',
  slateShade: 'rgba(16, 18, 22, 0.32)',
  copperPatina: 'rgba(150, 200, 174, 0.4)',
  copperSeam: 'rgba(40, 70, 60, 0.35)',
  gravelLight: 'rgba(255, 254, 250, 0.4)',
  gravelShade: 'rgba(50, 54, 60, 0.4)',
  membraneSeam: 'rgba(24, 26, 30, 0.3)',
  membraneHighlight: 'rgba(220, 230, 240, 0.16)',
  /** tende alle finestre */
  curtainLight: 'rgba(248, 240, 224, 0.55)',
  curtainShade: 'rgba(120, 100, 84, 0.45)',
  /** porta d'ingresso: pannelli e maniglia */
  doorPanel: 'rgba(255, 250, 240, 0.16)',
  doorHandle: 'rgba(226, 216, 180, 0.9)',
  /** accessori sul tetto: unità aria, condotti e valvole */
  hvacBody: [176, 182, 188] as Rgb,
  hvacShade: 'rgba(24, 28, 34, 0.45)',
  hvacLight: 'rgba(240, 244, 248, 0.35)',
  ductColor: [154, 160, 168] as Rgb,
  ductBand: 'rgba(30, 34, 40, 0.4)',
  valveWheel: [200, 66, 54] as Rgb,
  /** balconi: ringhiere e piante */
  railColor: 'rgba(40, 46, 54, 0.75)',
  railLight: 'rgba(220, 226, 234, 0.5)',
  balconyPlant: [74, 138, 74] as Rgb,
  balconyBloom: 'rgba(232, 112, 122, 0.9)',
  /** insegna: alone caldo */
  signHalo: 'rgba(255, 236, 180, 0.18)',
  /** cortili e lotti: aiuole, automobili ferme (dipinte) e ombra di contatto */
  flowerSoil: [104, 76, 54] as Rgb,
  flowerLeaf: [74, 138, 70] as Rgb,
  flowerBlooms: ['rgba(236, 112, 122, 0.95)', 'rgba(242, 202, 88, 0.95)', 'rgba(226, 150, 220, 0.95)'] as string[],
  carBody: ['#d94f43', '#e8b24a', '#4f86c6', '#e6e8ea', '#5a9c6a', '#7a6ba8', '#c47a3e', '#2f3a44'] as string[],
  carGlass: 'rgba(170, 210, 238, 0.7)',
  carShadow: 'rgba(8, 18, 32, 0.26)',
  carTyre: 'rgba(20, 22, 26, 0.8)',
  contactShadow: 'rgba(8, 18, 32, 0.22)',
  /** piano grafica edifici: vetri con gradiente (cielo in alto, stanza in basso), tapparelle,
   *  strisce di sporco sotto i davanzali, muffa alla base e muschio sui tetti */
  paneSky: [204, 230, 248] as Rgb,
  paneRoom: [26, 38, 52] as Rgb,
  blind: 'rgba(216, 208, 192, 0.92)',
  blindSlat: 'rgba(44, 40, 34, 0.32)',
  blindChance: 0.3,
  streak: 'rgba(40, 34, 28, 0.12)',
  damp: 'rgba(28, 34, 30, 0.18)',
  moss: 'rgba(72, 104, 60, 0.14)',
  streakChance: 0.55,
  /** ruggine dei pannelli metallici e crepe dell'intonaco alla base */
  rust: 'rgba(150, 84, 40, 0.18)',
  /** probabilità (sorteggio del tile) di accessori e piante */
  hvacChance: 0.6,
  plantChance: 0.55,
  flowerBedChance: 0.6,
  parkedCarChance: 0.5,
} as const;

/** Acqua animata (punto 5 della grafica avanzata): caustiche, onde, battigia, riflessi e scintillii. */
export const WATER_FX = {
  /** onde del mare/lago e tono del fiume */
  wave: [214, 240, 255] as Rgb,
  riverWave: [200, 234, 250] as Rgb,
  waveAlpha: 0.12,
  waveLen: 0.5,
  /** caustiche su due strati: lento e rapido in controluce */
  causticA: [214, 238, 255] as Rgb,
  causticB: [236, 250, 255] as Rgb,
  causticAlpha: 0.16,
  /** battigia: due righe di schiuma (chiara e in ombra), che sale e scende */
  foamLight: [236, 248, 255] as Rgb,
  riverFoamLight: [224, 242, 255] as Rgb,
  foamShade: [176, 214, 242] as Rgb,
  foamAlpha: 0.62,
  foamShadeAlpha: 0.3,
  foamRise: 0.085,
  /** riflessi del cielo, scintillii del sole e increspature */
  reflect: [214, 238, 255] as Rgb,
  glint: [240, 252, 255] as Rgb,
  glintAlpha: 0.8,
  ripple: [210, 238, 255] as Rgb,
  rippleAlpha: 0.24,
  /** frame del ciclo, varianti dei tile interni, maschere delle rive e velocità */
  frames: 6,
  variants: 4,
  shoreMasks: 16,
  cycle: 0.85,
  waveShift: 0.22,
} as const;

/** Paesaggio (Fase 2): specie di alberi per ambiente, arbusti, canne, sabbia bagnata e neve. */
export const LANDSCAPE = {
  /** ombra a terra e tronco degli alberi */
  treeShadow: 'rgba(10, 24, 36, 0.2)',
  trunk: '#5f452c',
  trunkShade: 'rgba(40, 22, 16, 0.42)',
  /** quercia (prato e pianura): chioma a lobi */
  oakDark: [58, 116, 64] as Rgb,
  oakMid: [70, 128, 70] as Rgb,
  oakLight: [82, 142, 78] as Rgb,
  oakRim: [98, 156, 86] as Rgb,
  oakGlint: 'rgba(224, 246, 196, 0.34)',
  /** pino (bosco e colline): cono a tre piani */
  pineDark: [44, 96, 64] as Rgb,
  pineMid: [56, 110, 72] as Rgb,
  pineLight: [72, 124, 82] as Rgb,
  /** abete innevato (neve e quote alte): chioma scura e cappello di neve */
  firDark: [40, 82, 62] as Rgb,
  firMid: [52, 98, 74] as Rgb,
  snowCap: 'rgba(246, 252, 255, 0.92)',
  snowCapShade: 'rgba(190, 210, 230, 0.75)',
  /** sequoia (colline e boschi alti): tronco altissimo e chioma stretta */
  sequoiaTrunk: '#6e3f2c',
  sequoiaDark: [58, 110, 68] as Rgb,
  sequoiaLight: [79, 138, 86] as Rgb,
  /** palma (spiagge e rive sabbiose): tronco curvo e foglie a ventaglio */
  palmTrunk: '#8a6a44',
  palmLeaf: [63, 127, 78] as Rgb,
  palmLeafLight: [95, 158, 98] as Rgb,
  /** arbusti sparsi sul prato */
  bushDark: [46, 92, 58] as Rgb,
  bushLight: [72, 122, 76] as Rgb,
  /** sassi sulla roccia */
  pebbleLight: 'rgba(255, 250, 238, 0.5)',
  pebbleShade: 'rgba(76, 70, 62, 0.35)',
  /** canne sulla riva (acqua accanto alla terra) */
  reed: [86, 128, 72] as Rgb,
  reedTip: 'rgba(150, 118, 78, 0.85)',
  /** sabbia bagnata lungo la riva */
  wetSand: 'rgba(150, 128, 92, 0.45)',
  /** neve: croste chiare e in ombra delle dune del vento */
  driftLight: 'rgba(255, 255, 255, 0.55)',
  driftShade: 'rgba(150, 176, 204, 0.4)',
  /** quote minime (passi di quota) per pino e sequoia */
  pineStep: 3,
  sequoiaStep: 5,
  /** soglie di comparsa: abeti sulla neve, palme sulla sabbia, arbusti, canne, dune */
  firChance: 0.78,
  palmChance: 0.93,
  bushChance: 0.965,
  reedChance: 0.62,
  driftChance: 0.55,
} as const;

/** Effetti (Fase 2): fumo, fuoco, polvere, scintille, vapore, scia delle barche e bandiere. */
export const EFFECTS = {
  /** fumo dei camini: grigio azzurro in ombra e chiaro sul lato illuminato */
  smokeShade: [196, 204, 214] as Rgb,
  smokeLight: [244, 248, 252] as Rgb,
  smokeAlpha: 0.46,
  smokePuffs: 4,
  smokeLift: 24,
  smokeDrift: 16,
  smokeSpread: 9.5,
  /** fuoco: rosso, arancio e giallo delle fiamme, fumo scuro e brace chiara */
  fireRed: [220, 48, 24] as Rgb,
  fireOrange: [249, 115, 22] as Rgb,
  fireYellow: [253, 224, 71] as Rgb,
  fireSmoke: [70, 68, 66] as Rgb,
  fireCore: 'rgba(255, 240, 200, 0.92)',
  fireAlpha: 0.92,
  fireTongues: 3,
  /** polvere dei cantieri: beige, nuvola chiara in basso e salita dei sbuffi */
  dust: [202, 186, 158] as Rgb,
  dustAlpha: 0.22,
  dustPuffs: 5,
  dustLift: 14,
  dustRise: 8,
  /** scintille di saldatura, vapore della gru e luce di ingombro */
  spark: 'rgba(255, 214, 120, 0.65)',
  sparkCore: [255, 238, 170] as Rgb,
  steam: [230, 234, 240] as Rgb,
  steamAlpha: 0.14,
  beacon: 'rgba(255, 176, 88, 0.95)',
  beaconHalo: 'rgba(255, 150, 60, 0.26)',
  /** scia e schiuma delle barche: solco chiaro e ombra sull'acqua */
  wake: 'rgba(236, 246, 255, 0.42)',
  wakeShade: 'rgba(6, 20, 34, 0.3)',
  /** bandiere degli arredi: stoffa, piega in ombra e asta chiara */
  flagCloth: [46, 96, 200] as Rgb,
  flagShade: 'rgba(14, 28, 64, 0.35)',
  flagPole: 'rgba(216, 220, 224, 0.95)',
} as const;

/** Veicoli, pedoni e semafori (Fase 2): vernici, vetri, luci, vestiti e segnali. */
export const ACTORS = {
  /** vernici dei veicoli (8 colori) */
  paints: ['#d94f43', '#e8b24a', '#4f86c6', '#e6e8ea', '#5a9c6a', '#7a6ba8', '#c47a3e', '#2f3a44'] as const,
  /** vetri: auto, furgone e camion */
  glass: 'rgba(210, 234, 250, 0.85)',
  glassVan: 'rgba(236, 240, 244, 0.75)',
  glassTruck: 'rgba(190, 226, 246, 0.88)',
  /** ruote, ombra a terra, cassone e costole del camion, portapacchi del furgone */
  tyre: 'rgba(16, 18, 22, 0.9)',
  shadow: 'rgba(8, 18, 30, 0.32)',
  cargo: 'rgba(232, 236, 240, 0.95)',
  cargoRib: 'rgba(150, 158, 166, 0.6)',
  rack: 'rgba(70, 78, 88, 0.85)',
  /** fari, luce posteriore e alone dei fari */
  headlight: 'rgba(255, 244, 190, 0.9)',
  taillight: 'rgba(220, 70, 60, 0.85)',
  lightCone: 'rgba(255, 246, 200, 0.24)',
  /** pedoni: cappotti, pelle, capelli, gambe, borsa e cappello */
  coats: ['#3f5f8a', '#7a4a3c', '#4f7a54', '#8a6a3e', '#6b4f7a', '#3f6a72', '#a05a4e', '#c9b28a'] as const,
  skins: ['#e8c9a6', '#d9b08c', '#b98a62', '#f0d4b8', '#8a5c3c'] as const,
  hairs: ['#2a221c', '#4a3524', '#7a5a34', '#c9b28a', '#1c1c20'] as const,
  legsDark: '#2f3a4a',
  legsLight: '#4a3c30',
  pedShadow: 'rgba(8, 16, 28, 0.35)',
  bag: '#7a5a3c',
  cap: '#c8503c',
  bagChance: 0.74,
  capChance: 0.86,
  /** semafori: palo e scatola scuri, rosso, giallo e verde con alone e luce accesa */
  trafficPole: [36, 42, 50] as Rgb,
  trafficBox: [20, 24, 30] as Rgb,
  trafficRed: [255, 82, 72] as Rgb,
  trafficAmber: [255, 210, 80] as Rgb,
  trafficGreen: [80, 230, 120] as Rgb,
  trafficGlow: 0.3,
  trafficLit: 0.98,
} as const;

/** Movimento e dissolvenze (Fase 3): tratti di dissolvenza ai capi delle rotte. */
export const MOTION = {
  /** dissolvenza ai capi delle rotte (frazione della rotta, con curva morbida) */
  carFade: 0.14,
  pedFade: 0.16,
  boatFade: 0.14,
  trainFade: 0.18,
  /** sotto questa opacità l'elemento non si disegna */
  fadeCutoff: 0.04,
} as const;

/** Particelle (Fase 3): disastri sulla mappa e polvere di fine cantiere. */
export const PARTICLES = {
  /** tornado: imbuto grigio scuro a destra e chiaro a sinistra, detriti in giro */
  funnelDark: [92, 98, 110] as Rgb,
  funnelLight: [176, 182, 194] as Rgb,
  debris: [122, 104, 78] as Rgb,
  tornadoDebris: 10,
  /** meltdown: alone caldo, nucleo chiaro, vapore e scintille */
  meltGlow: 'rgba(255, 196, 80, 0.35)',
  meltCore: 'rgba(255, 244, 200, 0.9)',
  meltSteam: [232, 236, 240] as Rgb,
  meltSparks: 8,
  /** rivolta: folla, cartelli e torce */
  riotCrowd: [196, 188, 172] as Rgb,
  riotSign: [232, 206, 120] as Rgb,
  riotFire: 'rgba(255, 150, 60, 0.85)',
  riotParticles: 9,
  /** incendio: fumo del disastro e braci che salgono */
  blazeSmoke: [60, 58, 56] as Rgb,
  blazeEmber: [255, 168, 72] as Rgb,
  blazeParticles: 10,
  /** fine cantiere: polvere leggera che si alza e si dirada in pochi giorni */
  doneDust: [216, 204, 178] as Rgb,
  doneAlpha: 0.3,
  donePuffs: 4,
  doneDays: 2,
} as const;

/** Feedback di piazzamento (Fase 3): anteprima, etichetta viva, impronta ed errore. */
export const FEEDBACK = {
  /** anteprima del trascinamento: giallo (zone/strade/reti), blu (valido), rosso (bloccato) */
  ghostNeutralFill: 'rgba(255, 227, 106, 0.26)',
  ghostNeutralStroke: 'rgba(255, 227, 106, 0.92)',
  ghostOkFill: 'rgba(96, 170, 255, 0.30)',
  ghostOkStroke: 'rgba(190, 230, 255, 0.96)',
  ghostBadFill: 'rgba(250, 96, 96, 0.32)',
  ghostBadStroke: 'rgba(255, 176, 176, 0.96)',
  /** etichetta viva: costo e numero di tile (blu) o motivo del divieto (rosso) */
  labelOkFill: 'rgba(12, 34, 62, 0.92)',
  labelOkStroke: 'rgba(160, 210, 255, 0.95)',
  labelOkText: '#eaf4ff',
  labelBadFill: 'rgba(78, 14, 14, 0.92)',
  labelBadStroke: 'rgba(255, 170, 170, 0.95)',
  labelBadText: '#ffe4e4',
  labelFontPx: 12.5,
  labelPadX: 16,
  labelPadY: 20,
  /** impronta dell'edificio: verde (valida) e rossa (bloccata), etichetta n×n */
  footOkFill: 'rgba(96, 226, 132, 0.42)',
  footOkStroke: 'rgba(190, 255, 208, 0.98)',
  footBadFill: 'rgba(250, 96, 96, 0.44)',
  footBadStroke: 'rgba(255, 176, 176, 0.98)',
  /** maglia dei tile dell'impronta: separa i tile n×n (2×2 = quattro rombi) */
  footGridOk: 'rgba(220, 255, 230, 0.6)',
  footGridBad: 'rgba(255, 205, 205, 0.6)',
  footOkLabelFill: 'rgba(14, 60, 32, 0.94)',
  footOkLabelStroke: 'rgba(170, 255, 190, 0.98)',
  footBadLabelFill: 'rgba(78, 14, 14, 0.94)',
  footBadLabelStroke: 'rgba(255, 170, 170, 0.98)',
  footLabelText: '#f6fff8',
  footLabelFontPx: 15,
  footLabelPadX: 20,
  footLabelPadY: 23,
  /** contorno del lotto (tratteggio che scorre) e croce d'errore sulle tile bloccate */
  outlineOk: 'rgba(220, 255, 230, 0.95)',
  outlineBad: 'rgba(255, 200, 200, 0.95)',
  errorMark: 'rgba(255, 236, 236, 0.95)',
  errorMarkSize: 0.3,
  /** respiro dell'anteprima: periodo in secondi, ampiezza del battito e velocità del tratteggio */
  pulsePeriod: 1.1,
  pulseAmount: 0.2,
  marchSpeed: 14,
} as const;

/** Edifici (ritocco grafica Fase 2): corsi di mattoni, cornici, parapetti, tetti e lotti. */
export const FACADE = {
  /** corsi di mattoni orizzontali: passo in px logici e trasparenza (luce a sinistra, ombra a destra) */
  courseStep: 2.4,
  courseLight: 'rgba(255, 248, 236, 0.12)',
  courseShade: 'rgba(20, 14, 10, 0.16)',
  /** cornice sotto il tetto: fascia chiara in alto e ombra scura sotto */
  corniceLight: 'rgba(255, 250, 238, 0.34)',
  corniceShade: 'rgba(16, 12, 10, 0.36)',
  corniceDrop: 2.4,
  /** parapetto dei tetti piani: bordo chiaro in alto a sinistra e in ombra a destra */
  parapetLight: 'rgba(255, 250, 240, 0.42)',
  parapetShade: 'rgba(14, 12, 10, 0.38)',
  parapetDrop: 2.2,
  /** tetto piano bituminoso: fondo scuro, ghiaia chiara e macchie */
  tarRoof: [86, 88, 92] as Rgb,
  tarLight: 'rgba(226, 224, 214, 0.42)',
  tarShade: 'rgba(42, 44, 50, 0.5)',
  /** lucernario e condotti sul tetto */
  skylightGlass: 'rgba(176, 222, 244, 0.9)',
  skylightFrame: 'rgba(64, 74, 86, 0.9)',
  vent: [156, 160, 166] as Rgb,
  ventShade: 'rgba(20, 22, 26, 0.42)',
  /** infissi: montanti delle vetrate e riflesso del cielo */
  paneDivide: 'rgba(28, 36, 48, 0.5)',
  paneReflect: 'rgba(226, 244, 255, 0.26)',
  paneDark: 0.88,
  /** lotti: cordolo, marciapiede, prato/ cortile, macchie e vialetto */
  kerbLight: 'rgba(255, 250, 240, 0.34)',
  kerbShade: 'rgba(28, 24, 20, 0.42)',
  apronColor: [168, 163, 154] as Rgb,
  apronInset: 0.93,
  innerInset: 0.82,
  speckLight: 'rgba(232, 230, 220, 0.16)',
  speckShade: 'rgba(40, 42, 46, 0.16)',
  pathColor: 'rgba(214, 202, 178, 0.95)',
  pathEdge: 'rgba(120, 110, 92, 0.4)',
  /** archetipi: staccionata, ghisa delle scale antincendio, serbatoio d'acqua e gradini */
  fence: [232, 228, 216] as Rgb,
  fenceShade: [190, 184, 170] as Rgb,
  iron: 'rgba(46, 52, 60, 0.85)',
  ironLight: 'rgba(210, 216, 222, 0.8)',
  tankWood: [136, 100, 74] as Rgb,
  tankRoof: [106, 85, 64] as Rgb,
  porchStep: 'rgba(206, 200, 186, 0.95)',
  neonFrame: 'rgba(20, 24, 30, 0.9)',
  /** pluviale in ghisa: tubo in ombra e luce, fascette di sostegno */
  pipeShade: 'rgba(52, 58, 66, 0.85)',
  pipeLight: 'rgba(206, 214, 222, 0.55)',
  pipeBracket: 'rgba(28, 32, 38, 0.7)',
  /** fioriere sotto le finestre del piano terra: legno, foglie e fiori */
  planterWood: [142, 100, 72] as Rgb,
  planterShade: [104, 72, 52] as Rgb,
  planterLeaf: [74, 146, 70] as Rgb,
  planterBlooms: ['rgba(232, 112, 122, 0.95)', 'rgba(240, 198, 84, 0.95)'] as string[],
  /** cortili: capanno degli attrezzi, stendino e orto */
  shedWall: [176, 142, 104] as Rgb,
  shedShade: [128, 100, 74] as Rgb,
  shedRoof: [118, 102, 86] as Rgb,
  clothesPole: 'rgba(196, 202, 208, 0.9)',
  clothesLine: 'rgba(226, 230, 232, 0.75)',
  clothes: ['rgba(236, 238, 240, 0.92)', 'rgba(214, 96, 88, 0.92)', 'rgba(96, 138, 198, 0.92)', 'rgba(240, 212, 120, 0.92)'] as string[],
  veggieSoil: [114, 86, 60] as Rgb,
  veggieRow: [84, 150, 78] as Rgb,
} as const;

/** Soglie LOD (zoom della camera): sotto la soglia l'elemento non si disegna. */
export const LOD = {
  /** traffico e pedoni di base (preferenze: trafficZoom, pedZoom) */
  carsDefault: 0.5,
  pedsDefault: 0.75,
  /** semafori agli incroci */
  trafficLightsZoom: 0.75,
  /** barche vicino a porti e coste */
  boatsZoom: 0.7,
  /** cantieri (edifici e zone in crescita) */
  constructionZoom: 0.6,
  /** doppio pedone per fascia di attività */
  extraPedZoom: 0.8,
} as const;

/**
 * Budget della grafica avanzata (docs/piano-grafica-avanzata.md, punto 0):
 * pixel massimi delle cache nuove (4 byte per pixel, come SPRITE_CACHE_BUDGET),
 * soglia degli sprite e tetti di chiamate di disegno per frame a zoom 1.
 * I tetti di accettazione partono dalla base misurata (scena 60.130,
 * animazioni 18.223 chiamate) e si abbassano a ogni punto del piano (scena
 * scesa a 30.000 dopo il punto 2: misurato 1.699 con le strade in sprite;
 * animazioni scese a 6.000 dopo il punto 3: misurato 2.726 con attori e
 * sbuffi di fumo in sprite); gli obiettivi sono i traguardi dei punti 1–5
 * (30.000 chiamate di scena e 6.000 di animazioni, raggiunte).
 */
export const RENDER_BUDGET = {
  /** zoom massimo per gli sprite di terreno e strade (sopra: vettoriale nitido) */
  spriteMaxZoom: 1.55,
  /** pixel massimi delle cache nuove */
  groundPx: 12 * 1024 * 1024,
  roadPx: 8 * 1024 * 1024,
  actorPx: 3 * 1024 * 1024,
  waterPx: 2 * 1024 * 1024,
  /** tetto totale delle cache nuove: uguale alla somma dei quattro tetti */
  totalPx: 25 * 1024 * 1024,
  /** tetti di accettazione delle chiamate di disegno per frame a zoom 1
   *  (scena 30.000 dopo il punto 2: base 60.130, 44.355 dopo il punto 1,
   *  1.699 con le strade in sprite) */
  sceneCalls: 30_000,
  /** animazioni 6.000 dopo il punto 3: base 18.223, 2.726 con attori e
   *  sbuffi di fumo in sprite */
  animCalls: 6_000,
  /** obiettivi di chiamate dopo i punti 1–5 (scena 30.000 raggiunto al
   *  punto 2, animazioni 6.000 raggiunto al punto 3) */
  sceneCallsTarget: 30_000,
  animCallsTarget: 6_000,
} as const;

/**
 * Qualità adattiva (punto 6 del piano grafico): tre livelli scelti dalla media
 * mobile dei frame (auto) o dalla preferenza Graphics quality.
 * 0 piena: sprite + dettagli extra (lampioni) + LOD alto;
 * 1 standard: sprite + dettagli normali;
 * 2 essenziale: terreno e strade tornano vettoriali, niente accessori extra.
 * Il livello non cambia il risultato del gioco.
 */
export const RENDER_QUALITY = {
  full: 0,
  standard: 1,
  essential: 2,
  levels: 3,
  /** media mobile (ms) oltre la quale il frame è lento: si sale di livello */
  slowMs: 6,
  /** media mobile (ms) sotto la quale il frame è veloce: si scende di livello */
  fastMs: 3,
  /** frame consecutivi lenti o veloci prima di cambiare livello (isteresi) */
  hold: 6,
  /** peso della media precedente nella media mobile (0,8 come ANIM_BUDGET) */
  smooth: 0.8,
  /** zoom minimo per gli accessori extra di livello 0 (lampioni lungo le strade) */
  extraZoom: 0.75,
  /** sorteggio dei tile con lampione: si disegna se hash > lampChance (20% dei tile) */
  lampChance: 0.8,
} as const;

/**
 * Atmosfera e ciclo giorno/notte facoltativo (punto 6 del piano grafico):
 * una velatura a schermo intero (un gradiente, una chiamata per frame) e
 * finestre accese cotte negli sprite notturni (chiave con suffisso :n).
 */
export const NIGHT = {
  /** grado di buio (0..1) oltre il quale si passano gli sprite notturni */
  nightSwitch: 0.35,
  /** velatura: colori in alto, a metà e in basso, alpha massima e peso del centro */
  veilTop: [10, 18, 38] as Rgb,
  veilMid: [12, 22, 48] as Rgb,
  veilBottom: [6, 12, 28] as Rgb,
  veilAlpha: 0.42,
  veilMidMul: 0.55,
  /** finestre accese di notte: probabilità e colore caldo */
  windowLitChance: 0.78,
  /** accensione per piano: probabilità che il piano sia acceso e quota di stanze accese */
  floorLit: 0.55,
  roomLit: 0.72,
  windowLit: [255, 214, 128] as Rgb,
  windowLitDim: [204, 166, 104] as Rgb,
  windowLitCool: [148, 190, 232] as Rgb,
  /** alone caldo della finestra accesa sul muro sotto */
  windowSpill: 'rgba(255, 214, 128, 0.16)',
  /** vetrate dei grattacieli: probabilità e luce calda */
  glassLitChance: 0.46,
  glassLitLeft: 'rgba(255, 232, 168, 0.92)',
  glassLitRight: 'rgba(255, 224, 150, 0.72)',
  /** lampioni di livello 0: palo, alone caldo e luce */
  lampPole: [46, 50, 58] as Rgb,
  lampGlow: [255, 210, 130] as Rgb,
  lampGlowAlpha: 0.22,
  lampLight: [255, 240, 190] as Rgb,
  lampLightAlpha: 0.95,
  /** altezza del palo e raggio dell'alone (px allo zoom 1) */
  lampHeight: 15,
  lampRadius: 3.4,
} as const;

/** Palette ancora del terreno e delle reti (valori nostri, derivati). */
export const PALETTE = {
  grass: [96, 156, 84] as Rgb,
  forest: [42, 92, 56] as Rgb,
  rock: [150, 146, 138] as Rgb,
  snow: [230, 238, 246] as Rgb,
  sand: [224, 206, 160] as Rgb,
  dirt: [124, 100, 72] as Rgb,
  asphalt: [74, 78, 84] as Rgb,
  sidewalk: [202, 196, 184] as Rgb,
  curb: [158, 152, 140] as Rgb,
  railBallast: [122, 102, 80] as Rgb,
  rockDark: [120, 116, 110] as Rgb,
  rockLight: [140, 136, 128] as Rgb,
  sandBank: [214, 196, 150] as Rgb,
  waterDeep: [24, 66, 116] as Rgb,
  waterMid: [38, 92, 148] as Rgb,
  waterShallow: [60, 124, 174] as Rgb,
  riverDeep: [44, 104, 162] as Rgb,
  riverMid: [66, 134, 190] as Rgb,
  riverShallow: [94, 162, 210] as Rgb,
} as const;

/** Forza delle mescolanze di palette (0 = colore base, 1 = tinta piena). */
export const MIX = {
  /** prato: quanto il colore della stagione entra nel verde base */
  seasonGrass: 0.34,
  /** bosco: quanto il verde scuro entra nel prato */
  forest: 0.72,
  /** terra: quanto la terra entra nel prato */
  dirt: 0.62,
} as const;

/**
 * Medie della scheda di riferimento (docs/spec/assets-reference.md): solo per
 * confronto tra i nostri toni e quelli osservati, non sono colori da copiare.
 */
export const REFERENCE_AVERAGES = {
  asphalt: '#777672',
  grass: '#729955',
  water: '#0895a9',
  roofs: '#7f7e70',
  facades: '#706a5d',
} as const;

const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

/** Colore RGB con i canali nei limiti 0..255. */
export function clampRgb(c: Rgb): Rgb {
  return [clamp255(c[0]), clamp255(c[1]), clamp255(c[2])];
}

/** Moltiplica un colore per un fattore di luce (shade). */
export function shadeRgb(c: Rgb, f: number): Rgb {
  return [c[0] * f, c[1] * f, c[2] * f];
}

/** Mescola due colori: t = 0 è `a`, t = 1 è `b`. */
export function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  const k = Math.max(0, Math.min(1, t));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

/** Moltiplicatore di luce per faccia: 0 = sinistra (illuminata), 1 = destra (ombra). */
export function faceMul(side: 0 | 1): number {
  return side === 0 ? LIGHT.leftMul : LIGHT.rightMul;
}

export function faceShade(c: Rgb, side: 0 | 1): Rgb {
  return shadeRgb(c, faceMul(side));
}

/** Tetto: la faccia superiore è la più chiara. */
export function roofShade(c: Rgb): Rgb {
  return shadeRgb(c, LIGHT.roofMul);
}

/** Verde del prato con la tinta stagionale (forza MIX.seasonGrass). */
export function seasonGrassRgb(season: Rgb): Rgb {
  return mixRgb(PALETTE.grass, season, MIX.seasonGrass);
}

/** Offset dell'ombra portata per uno sprite (dx, dy in unità sprite → px). */
export function shadowOffset(dx: number, dy: number): [number, number] {
  return [dx * SHADOW.offsetX, dy * SHADOW.offsetY];
}

/** Hex #rrggbb → RGB, oppure null se non valido. */
export function hexToRgb(hex: string): Rgb | null {
  const m = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Canale alpha di un colore `rgba(r, g, b, a)`; 1 per `rgb(...)`. */
export function alphaOf(color: string): number {
  const m = /^rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*([0-9.]+)\s*\)$/.exec(color.trim());
  return m ? Number(m[1]) : 1;
}

/** Luminanza percepita 0..255 di un colore RGB. */
export function luminance(c: Rgb): number {
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
