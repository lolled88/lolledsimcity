import {
  City, CODE, BUILDING_CODE, CUSTOM_CODE_BASE, DEAL_DAYS, ROAD_CODES, ROAD_INFO, SPECIAL_CODES, SUBWAY_INFO, borderDir,
  capacityFor, dirDelta, isDriveCode, isRoadCode, isSpecialCode, isZoneCode, roadCodeOf, roadKindOf, specialOfCode, zoneCode,
  zoneLevelCap, plazaUnits, type CustomBuilding, type Op, COVER_EXTRA, transitUnits, monumentUnits, MONUMENT_UNITS } from '../src/game/city';
import { BUILDINGS, buildingType } from '../src/game/buildingTypes';
import { BASE_BUILDING_KEYS, STYLE_CODE_BASE, STYLE_IDS, baseKeyOf, splitStyleKey, styleOf } from '../src/game/buildingStyles';
import {
  BALANCE, DEFAULT_CITY_OPTIONS, DIFFICULTY_INFO, DIFFICULTY_ORDER, INVENTIONS, LOOKS, LOOK_ORDER,
  GAME_DAYS_PER_YEAR, MAYOR_MAX, MAYOR_MIN, YEAR_MAX, YEAR_MIN, cleanCityOptions, difficultyOf, inventedBy, inventionYear,
  lookOf, nextInvention, ordinanceYearly, parseCityOptions,
} from '../src/game/balance';
import { DEFAULT_PREFS, PREFS_KEY, ZOOM_MAX_PREF, ZOOM_MIN_PREF, cleanPrefs, getPrefs, resetPrefs, savePrefs, setPrefsStore } from '../src/game/prefs';
import {
  ASSET_OVERRIDE_LIMITS, buildingOverrideKey, cleanOverrideManifest, clearOverrides, farmOverrideKey,
  getOverride, isOverrideKey, lotOverrideKey, overrideAllowed, overrideCount, overrideKeyFromFileName,
  safeOverrideFileName, setOverride, zoneOverrideKey,
} from '../src/game/assetOverride';
import type { BuildingKey, ZoneType } from '../src/game/types';
import { SPRITE_CACHE_BUDGET, ZONE_VARIANTS, variantRich, variantStyle, variantTheme, zoneVariant } from '../src/components/sprites';
import { zoneFarm, zoneLook, zoneRichChance } from '../src/components/zoneLook';
import { pixelCache } from '../src/components/spriteStore';
import { groundSpriteKey, groundSpritesFor, treeSpriteVariant } from '../src/components/terrainSprites';
import {
  clearRoadSprites, roadSpriteInfo, roadSpriteKey, roadSpritesFor, roadSpriteVariant, roadWearBucket,
} from '../src/components/roadSprites';
import {
  ACTOR_LOD_SCALES, BOAT_SIZES, BOAT_TYPES, CAR_ANGLES, PED_COATS, PED_DIRECTIONS, PED_FRAMES, PED_LOOKS, PED_SKINS,
  TRAIN_TYPES, actorAngleIndex, actorAngleOfIndex, actorSpriteInfo, actorSpriteLod, actorSpriteScale, blimpSpriteKey,
  boatSpriteKey, carSpriteKey, clearActorSprites, pedDirectionIndex, pedLook, pedSpriteKey, pedWalkFrame, planeSpriteKey,
  trainSpriteKey,
} from '../src/components/actorSprites';
import {
  WATER_FRAMES, WATER_INNER_VARIANTS, WATER_SHORE_MASKS, WATER_SPRITE_FRAMES, clearWaterSprites, waterFrameAt,
  waterSpriteInfo, waterSpriteKey, waterSpritesFor, waterVariant,
} from '../src/components/waterSprites';
import {
  nightFactor, nightSpritesOn, noteFrameMs, qualityInfo, qualityLevel, qualityModeOf, resetQuality, setQualityMode,
} from '../src/components/renderQuality';
import { encodeCity, decodeCity, deflate, inflate } from '../src/game/codec';
import {
  DEFAULT_CITY_TERRAIN, DEFAULT_REGION_OPTIONS, encodeRegionSeed, generateCityTerrain, generateTerrainArea, hasBuildableTile, T,
  cleanCityTerrain, previewTerrainDetail, REGION_PRESETS, regionOptions, regionRiverPaths, regionRoutes,
  sectorTerrainKind, tileElevation, isWater, isSeaWater,
} from '../src/game/terrain';
import { STARTER_TOWNS, starterTownFor, starterTownOps } from '../src/game/starterTowns';
import { TERRAIN_PRESETS, terrainPresetFor } from '../src/game/terrainPresets';
import { MAP_H, MAP_W, REGION_SECTORS, SECTOR_W, SECTOR_H, TILE } from '../src/game/constants';
import { CITY_STATE_VERSION, applyState, decodeCitySave, encodeCitySave, stateOf, type CityState } from '../src/game/persist';
import { CALENDAR_EVENTS, DAYS_PER_MONTH, SCENARIOS, cleanScenarioDef, scenarioById, scenarioHasScript, scenarioProgress } from '../src/game/scenarios';
import {
  DATA_SOURCE_KEYS, SCRIPT_LIMITS, SCRIPT_TEMPLATES, appendOp, describeScript, emptyScript, removeOpAt,
  scriptDialogs, scriptGoals, scriptRanks, scriptTickers, scriptVariables, validateScenarioScript,
} from '../src/game/scenarioScript';
import { ScenarioRuntime, cleanRuntime, freshRuntime, type ScenarioContext } from '../src/game/scenarioRuntime';
import {
  ADVISOR_QA, ADVISOR_ROLES, FAQ, GLOSSARY, advisorQaFor, cleanSearch, isAdvisorRole, searchFaq, searchGlossary,
} from '../src/game/glossary';
import {
  TUTORIAL_KEY, TUTORIAL_SCENARIO_ID, TUTORIAL_STEPS, cleanTutorial, finishTutorial, freshTutorial, restartTutorial,
  skipTutorial, tutorialStep,
} from '../src/game/tutorial';
import { DIALOG_TEXT } from '../src/game/dialogText';
import { advisorBriefing, advisorText, advisorTopics, rciPercent } from '../src/game/advisor';
import { CONTROLS } from '../src/game/helpControls';
import { toolDetails } from '../src/components/toolInfo';
import {
  EXCHANGE_LIMITS, buildCityShare, clampExchangePage, cleanExchangeQuery, cleanSharedCityState, isExchangeKind,
  likePattern, validateExchangeUpload,
} from '../src/game/exchange';
import { cleanCustomBuilding } from '../src/game/customBuilding';
import {
  ACTORS, BAKE, DETAILS, EFFECTS, FACADE, FEEDBACK, ISO, LANDSCAPE, LIGHT, LOD, MATERIALS, MIX, MOTION, NIGHT, PALETTE, PARTICLES, RENDER_BUDGET, RENDER_QUALITY, REFERENCE_AVERAGES, ROAD, SHADOW, SPRITE_LOD, SPRITE_LOD_BUDGET, SUN, WATER_FX, alphaOf, clampRgb, faceMul, faceShade, hexToRgb,
  luminance, mixRgb, roofShade, seasonGrassRgb, shadeRgb, shadowOffset, sunMul, type Rgb,
} from '../src/game/renderSpec';
import { volRoofRise } from '../src/components/buildingVolumes';
import { decodeShare, encodeBuildingShare, encodeScenarioShare } from '../src/game/share';
import {
  DESIGN_MATERIALS, blockAt, cleanDesign, designKey, designLevelsUsed, emptyDesign, paintBlocks, resizeDesign,
  rotateDesign, withBlock, withBlockLine, withDecal, withProp,
} from '../src/game/design';
import { carShare, localActivity, pedShare } from '../src/game/traffic';
import { cornerLifts, crosswalk, dragTiles, laneArms, NO_LIFT, surfacePoint, wallFace } from '../src/game/roadPaint';
import { lotCandidates } from '../src/game/lots';
import { regionLots } from '../src/game/regionLots';
import { blockOrigin, pickTile, rotateTile, unrotateTile } from '../src/game/view';
import { MINIMAP_COLORS, minimapOverlayColor, minimapTerrainColor, nextMiniLayer } from '../src/game/minimap';

/**
 * Test del motore di gioco (senza browser): lanciare con `npm test`.
 * Costruisce una città di prova su terra edificabile, simula un anno, verifica
 * la crescita, il round-trip del salvataggio e il determinismo dopo il reload.
 */

const snap = (v: number, s: number) => Math.floor(v / s) * s;

/** Area (h x w) di terra edificabile (né acqua né roccia), con margine attorno. */
function findBuildable(city: City, h: number, w: number, step = 2) {
  for (let r = 12; r < 256 - h - 12; r += step) for (let c = 12; c < 256 - w - 12; c += step) {
    let ok = true;
    for (let dr = -2; dr < h + 6 && ok; dr++) for (let dc = -2; dc < w + 6 && ok; dc++) {
      if (!city.isBuildable(r + dr, c + dc)) ok = false;
      if (city.terrain.tiles[(r + dr) * MAP_W + c + dc] === T.SNOW) ok = false;
    }
    if (ok) return { r, c };
  }
  throw new Error('nessuna area edificabile');
}

function buildCity(city: City) {
  const A = findBuildable(city, 64, 74);
  const T0 = city.terrain;
  const roadRow = A.r + 30;
  const roadCol = A.c + 30;
  const coalRow = snap(A.r + 44, 3);
  const coalCol = snap(A.c + 36, 3);
  const policeRow = snap(A.r + 10, 2);
  const schoolRow = snap(A.r + 36, 2);

  const roads: Op[] = [];
  for (let r = A.r; r < A.r + 62; r++) roads.push({ type: 'road', row: r, col: roadCol });
  for (let c = A.c; c < A.c + 72; c++) roads.push({ type: 'road', row: roadRow, col: c });
  const zones: Op[] = [];
  for (let r = A.r; r < A.r + 62; r++) for (let c = A.c; c < A.c + 72; c++) {
    if (r === roadRow || c === roadCol) continue;
    zones.push({ type: 'zone', zone: c > A.c + 42 ? 'c' : r < A.r + 16 ? 'i' : 'r', row: r, col: c });
  }
  // tubi: linea orizzontale lungo la strada e colonne ogni 12 tile (le zone
  // sono tutte entro 7 tile da un tubo alimentato, non a catena)
  const pipes: Op[] = [];
  for (let c = A.c; c < A.c + 70; c++) pipes.push({ type: 'pipe', row: roadRow + 1, col: c });
  for (const dc of [7, 19, 31, 43, 55, 67]) {
    for (let r = A.r; r < A.r + 62; r++) pipes.push({ type: 'pipe', row: r, col: A.c + dc });
  }
  // linee elettriche: colonne ogni 11 tile e linea in cima, collegate alla
  // centrale (ogni zona è entro 5 tile da una linea alimentata)
  const wires: Op[] = [];
  for (let c = A.c; c < A.c + 72; c++) wires.push({ type: 'wire', row: A.r, col: c });
  for (const dc of [5, 16, 27, 38, 49, 60, 71]) {
    for (let r = A.r; r < A.r + 63; r++) wires.push({ type: 'wire', row: r, col: A.c + dc });
  }
  for (let r = A.r; r <= coalRow; r++) wires.push({ type: 'wire', row: r, col: coalCol });
  const res = {
    coal: city.apply([{ type: 'coal', row: coalRow, col: coalCol }]),
    // quattro torri dell'acqua: la capacità copre la domanda della città (punto 8)
    water: city.apply([0, 1, 2, 3].map((k) => ({ type: 'water' as const, row: roadRow + 1, col: A.c + 3 + k * 12 }))),
    police: city.apply([{ type: 'police', row: policeRow, col: A.c + 6 }]),
    school: city.apply([{ type: 'school', row: schoolRow, col: A.c + 6 }]),
    pipes: city.apply(pipes),
    wires: city.apply(wires),
    roads: city.apply(roads),
    zones: city.apply(zones),
  };
  return { A, T0, res };
}

function tick(city: City, days: number) {
  const t0 = performance.now();
  for (let d = 0; d < days; d++) {
    city.simulate([], []);
    city.settleDay();
    if (d % 4 === 3) {
      city.month = (city.month + 1) % 12;
      if (city.month === 0) city.year++;
    }
  }
  return (performance.now() - t0) / days;
}

let failures = 0;
function check(label: string, ok: boolean, detail?: unknown) {
  if (ok) console.log('OK ', label);
  else { failures++; console.log('FALLITO', label, detail ?? ''); }
}

async function main() {
  const city = new City('regione-test', 0, 0);
  // la città di prova è grande: il tesoro deve coprire tutte le opere (punto 2)
  city.funds = 1000000;
  check('terreno generato (256x256)', city.terrain.tiles.length === 65536);
  const { A, T0, res } = buildCity(city);
  const bad = Object.entries(res).filter(([, r]) => !r.changed).map(([k, r]) => `${k}: ${r.message}`);
  console.log('angolo di prova', A, 'tiles', T0.tiles.length, 'same?', Object.is(T0, city.terrain));
  check('costruzioni, strade e zone applicate', bad.length === 0, bad);
  check('più di 3000 zone', city.zoneTiles.length > 3000, city.zoneTiles.length);

  const msPerTick = tick(city, 400);
  console.log(`prestazioni: ${msPerTick.toFixed(2)} ms/tick`);
  check('tick sotto i 15ms', msPerTick < 15, msPerTick);

  const s = city.stats;
  const levels = [0, 0, 0, 0, 0];
  for (const i of city.zoneTiles) levels[city.levelOf(i)]++;
  console.log({
    data: `${s.date.year}/${s.date.month + 1}`, popolazione: s.population, lavori: s.jobs, rci: s.rci.map((v) => Math.round(v * 100)),
    energia: `${s.power.supplied}/${s.power.demand} (cap ${s.power.cap})`, acqua: `${s.water.supplied}/${s.water.demand} (cap ${s.water.cap})`,
    copertura: `${s.powered}% / ${s.watered}%`, livelli: levels, inquinamento: s.pollution, approvazione: s.approval,
    bilancio: `${s.income} - ${s.expenses}`, fondi: Math.round(city.funds),
  });
  check('la città cresce (popolazione > 1500)', s.population > 1500, s.population);
  check('elettricità coperta (> 80%)', s.powered > 80, s.powered);
  // copertura dell'acqua: quota di zone annaffiate (la fornitura corta, cioè la
  // capacità sotto la domanda, si vede a parte e abbassa `stats.watered`)
  const covL = city.siteLayers();
  const waterCov = city.zoneTiles.filter((i) => covL.watered[i] === 1).length / Math.max(1, city.zoneTiles.length) * 100;
  check('acqua coperta (> 80%)', waterCov > 80, [Math.round(waterCov), s.watered, s.water.demand, s.water.cap]);
  check('RCI entro i limiti', s.rci.every((v) => v >= -100 && v <= 100), s.rci);

  const raw = encodeCity(city.types, city.levA, city.levB, city.levR, city.levC, city.knobAnchors, undefined, city.pipes, city.wires);
  const packed = await deflate(raw);
  const dec = decodeCity(await inflate(packed));
  console.log(`codec: ${raw.length}B -> deflate ${packed.length}B`);
  check('round-trip del salvataggio',
    dec.types.every((v, i) => v === city.types[i]) && dec.levA.every((v, i) => v === city.levA[i]) &&
    (dec.pipes ? dec.pipes.every((v, i) => v === city.pipes[i]) : city.pipes.every((v) => v === 0)) &&
    (dec.wires ? dec.wires.every((v, i) => v === city.wires[i]) : city.wires.every((v) => v === 0)));
  check('codec: tubi e linee elettriche sono layer separati nel blob (versione 5)',
    !!dec.pipes && !!dec.wires && dec.pipes.some((v) => v === 1) && dec.wires.some((v) => v === 1) &&
    city.types.every((v) => v !== CODE.wire && v !== CODE.pipe));
  check('livelli delle zone salvati (levA..levC a 65536 tile)',
    dec.levA.length === 65536 && dec.levB.length === 65536 && dec.levR.length === 65536 && dec.levC.length === 65536 &&
    [dec.levA, dec.levB, dec.levR, dec.levC].every((arr, k) => arr.every((v, i) => v === [city.levA, city.levB, city.levR, city.levC][k][i])) &&
    [dec.levA, dec.levB, dec.levR, dec.levC].some((arr) => arr.some((v) => v > 0)));

  const city2 = new City('regione-test', 0, 0, dec);
  city2.types = dec.types;
  city2.pipes = dec.pipes ?? new Uint8Array(city2.types.length);
  city2.wires = dec.wires ?? new Uint8Array(city2.types.length);
  city2.funds = city.funds;
  city2.year = city.year;
  city2.month = city.month;
  city2.generated = city.generated;
  city2.knobs = city.knobs.slice();
  city2.knobAnchors = city.knobAnchors.slice();
  city2.garbageFills = new Map(city.garbageFills);
  city2.powerStress = city.powerStress;
  city2.loans = city.loans.map((l) => ({ ...l }));
  // come il salvataggio dello stato: statistiche, rifiuti e domanda ripartono da qui
  city2.stats = { ...city.stats, grid: null, history: city.stats.history.slice() };
  city2.garbage = city.garbage;
  city2.rci = [city.rci[0], city.rci[1], city.rci[2]];
  city2.business = city.business;
  // i giorni senza servizi delle zone e l'età degli edifici restano quelli della
  // città (come nello stato salvato: `ages` e i contatori dei giorni)
  city2.zoneUnserved = new Map(city.zoneUnserved);
  city2.ages = new Map(city.ages);
  city2.rebuild();
  check('edifici ricreati dopo il reload', city2.buildings.size === city.buildings.size, [city2.buildings.size, city.buildings.size]);
  check('zone ricreate dopo il reload', city2.zoneTiles.length === city.zoneTiles.length);
  city.simulate([], []);
  city2.simulate([], []);
  check('determinismo dopo il reload', city2.stats.population === city.stats.population && city2.stats.rci.join() === city.stats.rci.join(), [city2.stats.population, city.stats.population]);

  // regioni: un settore confinante si genera e si può costruire
  const east = new City('regione-test', 1, 0);
  east.funds = 100000;
  const area = findBuildable(east, 8, 8);
  check('settore confinante generato', east.terrain.tiles.length === 65536);
  check('zona nel settore confinante', east.apply([{ type: 'zone', zone: 'r', row: area.r, col: area.c }]).changed);

  // continuità del terreno tra settori confinanti: il fiume prosegue oltre il confine
  let riverWest = 0, riverCenter = 0;
  let riverFound = false;
  {
    const rpath = regionRiverPaths('regione-test', 1024)[0];
    for (let i = 1; i < rpath.length && !riverFound; i++) {
      const ax = Math.floor(rpath[i - 1].x * REGION_SECTORS);
      const bx = Math.floor(rpath[i].x * REGION_SECTORS);
      if (ax === bx) continue;
      const sx = Math.min(ax, bx);
      const sy0 = Math.min(REGION_SECTORS - 1, Math.floor(rpath[i].y * REGION_SECTORS));
      for (const dsy of [0, -1, 1]) {
        const sy = sy0 + dsy;
        if (sy < 0 || sy >= REGION_SECTORS) continue;
        const wa = new City('regione-test', sx, sy);
        const wb = new City('regione-test', sx + 1, sy);
        let a = 0, b = 0;
        for (let y = 0; y < SECTOR_H; y++) {
          if (wa.terrain.tiles[y * SECTOR_W + 255] === T.RIVER) a++;
          if (wb.terrain.tiles[y * SECTOR_W] === T.RIVER) b++;
        }
        if (a === 0 || b === 0) continue;
        riverWest = a;
        riverCenter = b;
        riverFound = true;
        let edgeDiff = 0;
        for (let y = 0; y < SECTOR_H; y++) {
          const ha = wa.terrain.height[y * SECTOR_W + 255];
          const hb = wb.terrain.height[y * SECTOR_W];
          if (Math.abs(ha - hb) > 0.05) edgeDiff++;
        }
        check('rilievo continuo attraverso il confine', edgeDiff < 200, edgeDiff);
        break;
      }
    }
  }
  check('fiume continuo attraverso il confine dei settori', riverFound && riverWest > 0 && Math.abs(riverWest - riverCenter) <= 2, [riverFound, riverWest, riverCenter]);

  // settori su strade regionali: l'autostrada prosegue tra i settori
  const odd = new City('regione-test', 0, 16);
  const oddEast = new City('regione-test', 1, 16);
  let highwayOk = true;
  let hwRows = 0;
  for (let y = 0; y < 256; y++) {
    if (odd.terrain.tiles[y * MAP_W + 255] !== T.HIGHWAY) continue;
    hwRows++;
    let near = false;
    for (let dy = -1; dy <= 1; dy++) {
      const yy = y + dy;
      if (yy >= 0 && yy < 256 && oddEast.terrain.tiles[yy * MAP_W] === T.HIGHWAY) near = true;
    }
    if (!near) highwayOk = false;
  }
  check('autostrada regionale continua tra i settori', hwRows > 0 && highwayOk, hwRows);

  // traffico e pedoni solo dove ci sono case o edifici
  let devAct = 0;
  for (let i = 0; i < city.types.length && devAct === 0; i++) {
    if (city.types[i] === CODE.road) devAct = localActivity(city, Math.floor(i / MAP_W), i % MAP_W);
  }
  const devCar = carShare(city, devAct);
  const devPed = pedShare(city, devAct);
  console.log(`attività strade città sviluppata: ${devAct.toFixed(1)} → auto ${(devCar * 100).toFixed(0)}%, pedoni ${(devPed * 100).toFixed(0)}%`);
  check('città sviluppata: auto e pedoni sulle strade abitate', devAct > 0 && devCar > 0.02 && devPed > 0.05, [devAct, devCar, devPed]);
  check('città sviluppata: più attività = più auto e pedoni', carShare(city, devAct * 2) >= devCar && pedShare(city, devAct * 2) >= devPed);

  {
    const village = new City('regione-test', 3, 2);
    village.funds = 100000;
    const V = findBuildable(village, 10, 26);
    const roadRow = V.r + 5;
    const roadOps: Op[] = [];
    for (let c = V.c; c < V.c + 24; c++) roadOps.push({ type: 'road', row: roadRow, col: c });
    village.apply(roadOps);
    const h1 = localActivity(village, roadRow, V.c + 4);
    const h2 = localActivity(village, roadRow, V.c + 20);
    check('strada senza edifici: nessuna attività', h1 === 0 && h2 === 0, [h1, h2]);
    check('strada senza edifici: nessun pedone né auto', carShare(village, h1) === 0 && pedShare(village, h1) === 0);
    const homes: Op[] = [];
    for (let c = V.c + 2; c < V.c + 8; c++) homes.push({ type: 'zone', zone: 'r', row: roadRow - 1, col: c });
    village.apply(homes);
    const emptyAct = localActivity(village, roadRow, V.c + 4);
    check('zone ancora vuote (livello 0): nessuna attività', emptyAct === 0, emptyAct);
    for (const i of [...village.zoneTiles]) village.promote(i, 1);
    const nearAct = localActivity(village, roadRow, V.c + 4);
    const farAct = localActivity(village, roadRow, V.c + 20);
    check('case abitate: attività vicino alle case, zero lontano', nearAct > 0 && farAct === 0, [nearAct, farAct]);
    check('lontano dalle case: nessun pedone né auto', carShare(village, farAct) === 0 && pedShare(village, farAct) === 0);
    check('vicino alle case: compaiono auto e pedoni', carShare(village, nearAct) > 0 && pedShare(village, nearAct) > 0, [carShare(village, nearAct), pedShare(village, nearAct)]);
    check('più abitazioni = più auto e pedoni', carShare(village, nearAct * 4) > carShare(village, nearAct) && pedShare(village, nearAct * 4) > pedShare(village, nearAct));
  }

  // segnaletica, rampe oblique e trascinamento: geometria coerente
  {
    const st = { sx: 200, sy: 120, ha: 32, hb: 16 };
    const toAB = (p: { x: number; y: number }) => {
      const u = (p.x - st.sx) / st.ha;
      const v = (p.y - (st.sy - st.hb)) / st.hb;
      return { a: (v - u) / 2, b: (v + u) / 2 };
    };
    const armBox = [[0, 0.5, 0.2, 0.8], [0.2, 0.8, 0.5, 1], [0.5, 1, 0.2, 0.8], [0.2, 0.8, 0, 0.5]];
    for (const k of [0, 1, 2, 3]) {
      const [amin, amax, bmin, bmax] = armBox[k];
      const stripes = crosswalk(st, NO_LIFT, k, 4);
      check(`zebra arco ${k}: 4 strisce dentro la carreggiata`, stripes.length === 4 && stripes.every(([p0, p1]) =>
        [p0, p1].every((p) => {
          const { a, b } = toAB(p);
          return a >= amin - 1e-6 && a <= amax + 1e-6 && b >= bmin - 1e-6 && b <= bmax + 1e-6;
        })));
      const mids = stripes.map(([p0, p1]) => ({ x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 }));
      let minGap = Infinity;
      for (let i = 1; i < mids.length; i++) minGap = Math.min(minGap, Math.hypot(mids[i].x - mids[i - 1].x, mids[i].y - mids[i - 1].y));
      check(`zebra arco ${k}: strisce distinte (non sovrapposte)`, minGap > 3, minGap);
      const along = stripes.every(([p0, p1]) => {
        const a0 = toAB(p0), a1 = toAB(p1);
        // barra lungo l'asse della strada: stessa larghezza w, avanzamento verso il centro
        const drift = (k === 0 || k === 2) ? Math.abs(a1.b - a0.b) : Math.abs(a1.a - a0.a);
        const forward = k === 0 ? a1.a > a0.a : k === 2 ? a1.a < a0.a : k === 1 ? a1.b < a0.b : a1.b > a0.b;
        return drift < 1e-6 && forward;
      });
      check(`zebra arco ${k}: strisce parallele alla strada`, along);
    }

    // rampa obliqua: il tile basso sale verso il vicino stradale più alto
    const lift = cornerLifts(1, [false, false, false, true], [1, 1, 1, 3], 7);
    check('rampa obliqua: angoli verso il vicino alto sollevati', lift.top === 14 && lift.left === 14 && lift.right === 0 && lift.bottom === 0, lift);
    const pTop = surfacePoint(st, lift, 0.5, 0);
    const pTopFlat = surfacePoint(st, NO_LIFT, 0.5, 0);
    check('rampa obliqua: bordo alto alla quota del vicino', Math.abs((pTopFlat.y - pTop.y) - 14) < 1e-6 && Math.abs(pTop.x - pTopFlat.x) < 1e-6, pTopFlat.y - pTop.y);
    // continuità tra due tile a quota diversa: il bordo condiviso coincide
    const hi = { sx: 200, sy: 120, ha: 32, hb: 16 };               // tile alto (2 gradini sopra, già scontati in sy)
    const lo = { sx: 200 + 32, sy: 120 + 21 + 16 - 7, ha: 32, hb: 16 }; // tile accanto (c+1) due gradini più in basso (quota 1)
    const liftLo = cornerLifts(1, [false, false, false, true], [1, 1, 1, 3], 7);
    const pHi = surfacePoint(hi, NO_LIFT, 0.5, 1); // arco Est del tile alto
    const pLo = surfacePoint(lo, liftLo, 0.5, 0);  // arco Ovest del tile basso, sollevato
    check('rampa obliqua: i due tile si congiungono sul bordo condiviso',
      Math.abs(pHi.x - pLo.x) < 1e-6 && Math.abs(pHi.y - pLo.y) < 1e-6, [pHi, pLo]);
    // muro di sostegno verso un vicino basso non stradale
    const wf = wallFace(st, 1, 14);
    check('muro di sostegno: fondo alla quota del vicino più basso',
      Math.abs(wf[3].y - (wf[0].y + 14)) < 1e-6 && Math.abs(wf[2].y - (wf[1].y + 14)) < 1e-6);
    // bracci dell'asfalto larghi il 60% dell'arco e lunghi mezzo tile
    const arms = laneArms([true, false, true, false]);
    check('rami asfalto: 2 bracci larghi 60% e lunghi mezzo tile',
      arms.length === 2 && arms.every(({ k, a0, b0, a1, b1 }) => {
        const across = k % 2 === 0 ? b1 - b0 : a1 - a0;
        const alongLen = k % 2 === 0 ? a1 - a0 : b1 - b0;
        return Math.abs(across - 0.6) < 1e-6 && Math.abs(alongLen - 0.5) < 1e-6;
      }), arms);
  }

  // trascinamento: linee e rettangoli
  {
    const rect = dragTiles('rect', 5, 7, 3, 9);
    check('trascinamento rettangolo: copre tutta l\'area', rect.length === 9 && rect.some(([r, c]) => r === 3 && c === 7) && rect.some(([r, c]) => r === 5 && c === 9) && rect.some(([r, c]) => r === 4 && c === 8));
    const hline = dragTiles('line', 4, 2, 4, 9);
    check('trascinamento linea orizzontale: 8 tile', hline.length === 8 && hline.every(([r]) => r === 4) && hline[0][1] === 2 && hline[7][1] === 9);
    const vline = dragTiles('line', 9, 4, 2, 4);
    check('trascinamento linea verticale: 8 tile', vline.length === 8 && vline.every(([, c]) => c === 4) && vline[0][0] === 9 && vline[7][0] === 2);
    const dline = dragTiles('line', 0, 0, 3, 3);
    const linked = dline.every(([r, c], k) => k === 0 || Math.abs(r - dline[k - 1][0]) + Math.abs(c - dline[k - 1][1]) === 1);
    check('trascinamento linea diagonale: tile collegati da un capo all\'altro',
      dline[0][0] === 0 && dline[0][1] === 0 && dline[dline.length - 1][0] === 3 && dline[dline.length - 1][1] === 3 && linked && dline.length >= 6,
      [dline.length, dline]);
    const single = dragTiles('line', 6, 6, 6, 6);
    check('trascinamento di un solo tile', single.length === 1 && single[0][0] === 6 && single[0][1] === 6);
  }

  // strumenti paesaggio: alza, abbassa, livella, alberi (con salvataggio del terreno)
  {
    const lc = new City('regione-test', 4, 5);
    lc.funds = 100000;
    const L = findBuildable(lc, 10, 10);
    const r = L.r + 5, c = L.c + 5;
    const i = r * MAP_W + c;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const j = (r + dy) * MAP_W + c + dx;
      lc.terrain.tiles[j] = T.GRASS;
      lc.terrain.height[j] = 0.2;
    }
    const stepAt = (j: number) => Math.round(tileElevation(lc.terrain.height[j], lc.terrain.tiles[j]) * 10);
    const step0 = stepAt(i);
    const raise = lc.apply([{ type: 'raise', row: r, col: c }]);
    check('paesaggio: alza di un gradino', raise.changed && stepAt(i) === step0 + 1, [step0, stepAt(i)]);
    const lower = lc.apply([{ type: 'lower', row: r, col: c }]);
    check('paesaggio: abbassa di un gradino', lower.changed && stepAt(i) === step0, [step0, stepAt(i)]);
    lc.apply([{ type: 'raise', row: r, col: c }]);
    lc.apply([{ type: 'raise', row: r, col: c }]);
    const peak = stepAt(i);
    const level = lc.apply([{ type: 'level', row: r, col: c }]);
    check('paesaggio: livella verso i vicini', level.changed && peak === step0 + 2 && stepAt(i) === step0, [step0, peak, stepAt(i)]);
    lc.apply([{ type: 'tree', row: r, col: c }]);
    check('paesaggio: alberi piantati', lc.terrain.tiles[i] === T.TREES);
    const clear = lc.apply([{ type: 'bulldoze', row: r, col: c }]);
    check('paesaggio: la ruspa abbatte gli alberi', clear.changed && lc.terrain.tiles[i] === T.GRASS);
    lc.apply([{ type: 'tree', row: r, col: c }, { type: 'tree', row: r, col: c + 1 }]);
    lc.apply([{ type: 'road', row: r, col: c }]);
    check('paesaggio: la strada toglie gli alberi', lc.terrain.tiles[i] === T.GRASS && lc.terrain.tiles[i + 1] === T.TREES);
    lc.apply([{ type: 'tree', row: r, col: c }]);
    const onRoad = lc.apply([{ type: 'tree', row: r, col: c }]);
    check('paesaggio: niente alberi su tile occupato', !onRoad.changed && lc.terrain.tiles[i] === T.GRASS);

    // salvataggio: terreno intatto fuori dal blob, terreno modificato nel round-trip
    const plain = new City('regione-test', 4, 5);
    const raw0 = encodeCity(plain.types, plain.levA, plain.levB, plain.levR, plain.levC);
    const raw0t = encodeCity(plain.types, plain.levA, plain.levB, plain.levR, plain.levC, undefined, plain.terrain);
    check('salvataggio: terreno intatto non entra nel blob', raw0.length < raw0t.length && decodeCity(raw0).terrain === undefined, [raw0.length, raw0t.length]);
    const rawT = encodeCity(lc.types, lc.levA, lc.levB, lc.levR, lc.levC, undefined, lc.terrain);
    const decT = decodeCity(rawT);
    check('salvataggio: terreno modificato nel round-trip', !!decT.terrain &&
      decT.terrain.tiles.every((v, k) => v === lc.terrain.tiles[k]) &&
      decT.terrain.height.every((v, k) => Math.abs(v - lc.terrain.height[k]) <= 1 / 255 + 1e-6) &&
      decT.terrain.tiles[i + 1] === T.TREES);
    const lc2 = new City('regione-test', 4, 5, decT, decT.terrain);
    check('paesaggio: terreno ripristinato dopo il reload', lc2.terrain.tiles[i + 1] === T.TREES && Math.abs(lc2.terrain.height[i] - lc.terrain.height[i]) < 1 / 254);
    const saved = await encodeCitySave(lc);
    const reloaded = await decodeCitySave('regione-test', 4, 5, saved);
    check('persist: terreno salvato nel DB e ricaricato', reloaded.terrain.tiles[i + 1] === T.TREES && Math.abs(reloaded.terrain.height[i] - lc.terrain.height[i]) < 1 / 254);
  }

  // vista ruotata di 90°: rotazione, picking e valore del quartiere
  {
    const [r1, c1] = rotateTile(1, 10, 20);
    check('rotazione vista: 90° in senso orario', r1 === 20 && c1 === 255 - 10, [r1, c1]);
    let ok = true;
    for (let k = 0; k < 4; k++) for (const [r, c] of [[0, 0], [7, 200], [255, 255], [123, 45]]) {
      const [R, Cc] = rotateTile(k, r, c);
      const [br, bc] = unrotateTile(k, R, Cc);
      if (br !== r || bc !== c) ok = false;
    }
    check('rotazione vista: rotazione e inversa si annullano', ok);
    const twice = rotateTile(1, ...rotateTile(1, 40, 90));
    const back = rotateTile(1, ...rotateTile(1, ...rotateTile(1, ...rotateTile(1, 40, 90))));
    check('rotazione vista: quattro rotazioni tornano al punto di partenza', back[0] === 40 && back[1] === 90 && !(twice[0] === 40 && twice[1] === 90), [back, twice]);
    // picking: il tile del mondo sotto il puntatore segue la rotazione
    const cam = { cx: 128, cy: 128, zoom: 1 };
    const ha = 32, hb = 16, w = 800, h = 600;
    let pickOk = true;
    for (const k of [0, 1, 2, 3]) {
      for (const [r, c] of [[120, 130], [60, 200], [200, 40]]) {
        const [R, Cc] = rotateTile(k, r, c);
        const sx = w / 2 + ((Cc - cam.cx) - (R - cam.cy)) * ha;
        const sy = h / 2 + ((Cc - cam.cx) + (R - cam.cy)) * hb - 7; // tile a quota 1 (7 px)
        const p = pickTile(cam, w, h, ha, hb, k, sx, sy - 3, () => 7);
        if (p.row !== r || p.col !== c) pickOk = false;
      }
    }
    check('rotazione vista: il puntatore sceglie il tile giusto a ogni rotazione', pickOk);
    // blocco 2×2 ruotato: l'origine ruotata resta un blocco 2×2
    const [b0r, b0c] = blockOrigin(1, 10, 20, 2);
    const corners = [[10, 20], [10, 21], [11, 20], [11, 21]].map(([r, c]) => rotateTile(1, r, c));
    const [b1r, b1c] = rotateTile(1, 10, 21);
    check('rotazione vista: blocco 2×2 resta 2×2',
      corners.every(([R, C]) => R >= b0r && R <= b0r + 1 && C >= b0c && C <= b0c + 1) && b1r === b0r + 1 && b1c === b0c + 1,
      [[b0r, b0c], [b1r, b1c], corners]);
    // origine di un blocco rettangolare 4×2: tutto il rettangolo resta dentro il blocco ruotato
    let rectOk = true;
    for (let k = 0; k < 4; k++) {
      const hh = 2, ww = 4, rr = 10, cc = 20;
      const [R0, C0] = blockOrigin(k, rr, cc, hh, ww);
      const maxR = (k % 2 === 0 ? hh : ww) - 1;
      const maxC = (k % 2 === 0 ? ww : hh) - 1;
      for (let dy = 0; dy < hh; dy++) for (let dx = 0; dx < ww; dx++) {
        const [R, C] = rotateTile(k, rr + dy, cc + dx);
        if (R < R0 || R > R0 + maxR || C < C0 || C > C0 + maxC) rectOk = false;
      }
    }
    check('lotti: blocco rettangolare 4×2 resta 4×2 a ogni rotazione', rectOk);
    // anteprima della vista regione: quota grezza continua e fiumi da bordo a bordo
    const pv = previewTerrainDetail('regione-test', 4, 5, 8);
    check('vista regione: anteprima terreno con quota grezza continua',
      pv.tiles.length === 64 && pv.height.length === 64 &&
      Array.from(pv.height).every((v) => Number.isFinite(v) && v >= 0 && v <= 1));
    const rivers = regionRiverPaths('regione-test', 32);
    check('vista regione: due fiumi regionali da bordo a bordo',
      rivers.length === 2 && rivers[0].length === 33 && rivers[1].length === 33 &&
      rivers[0][0].y === 0 && Math.abs(rivers[0][32].y - 1) < 1e-6 &&
      rivers[1][0].x === 0 && Math.abs(rivers[1][32].x - 1) < 1e-6 &&
      rivers.flat().every((p) => p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1 || p.x === 0 || p.x === 1 || p.y === 0 || p.y === 1));
    // valore del quartiere: parchi e servizi alzano il valore, le zone industriali lo abbassano
    const vc = new City('regione-test', 6, 7);
    vc.funds = 100000;
    const V = findBuildable(vc, 44, 44);
    vc.simulate([], []);
    const plain = vc.valueAt(V.r + 5, V.c + 5);
    const parkR = Math.floor((V.r + 5) / 2) * 2, parkC = Math.floor((V.c + 5) / 2) * 2;
    const builtPark = vc.apply([{ type: 'park', row: parkR, col: parkC }]);
    vc.simulate([], []);
    const withPark = vc.valueAt(parkR, parkC);
    const far = vc.valueAt(parkR + 34, parkC + 34);
    check('valore quartiere: un parco alza il valore vicino ma non lontano', builtPark.changed && withPark > plain && far < withPark - 0.08, [plain, withPark, far]);
  }

  // ponti: solo dritti e con la terraferma ai due capi; spiagge lungo le rive
  {
    const bc = new City('regione-test', 9, 10);
    bc.funds = 100000;
    const B = findBuildable(bc, 16, 24);
    const r = B.r + 8, c = B.c + 3;
    // canale d'acqua largo 2 tile e lungo 4
    for (let cc = c + 4; cc <= c + 7; cc++) for (const rr2 of [r, r + 1]) {
      const j = rr2 * MAP_W + cc;
      bc.terrain.tiles[j] = T.WATER;
      bc.terrain.height[j] = 0;
    }
    const lone = bc.apply([{ type: 'road', row: r, col: c + 5 }]);
    check('ponti: niente strada isolata sull\'acqua', bc.types[r * MAP_W + c + 5] !== CODE.road && lone.message !== undefined, lone);
    const bridgeOps: Op[] = [];
    for (let cc = c; cc <= c + 11; cc++) bridgeOps.push({ type: 'road', row: r, col: cc });
    const built = bc.apply(bridgeOps);
    const waterRoads = [c + 4, c + 5, c + 6, c + 7].every((cc) => bc.types[r * MAP_W + cc] === CODE.road);
    check('ponti: ponte dritto costruito da riva a riva', built.changed && waterRoads, built);
    // il ponte non gira: un ramo perpendicolare sull'acqua viene rifiutato
    const turn = bc.apply([
      { type: 'road', row: r - 1, col: c + 5 },
      { type: 'road', row: r + 1, col: c + 5 },
      { type: 'road', row: r + 2, col: c + 5 },
    ]);
    check('ponti: niente curve sull\'acqua', bc.types[(r + 1) * MAP_W + c + 5] !== CODE.road && turn.message !== undefined, turn);
    // l'impalcato sta alla quota della riva più alta
    const deck = bc.roadStep(r, c + 5);
    const banks = [bc.roadStep(r, c + 3), bc.roadStep(r, c + 8)];
    check('ponti: impalcato alla quota della riva più alta',
      deck === Math.max(banks[0], banks[1]) && deck >= 1 && bc.roadStep(r, c + 4) === deck && bc.roadStep(r, c + 7) === deck,
      [deck, banks]);
    // un ponte che finisce a metà acqua viene rifiutato
    const tc = new City('regione-test', 9, 10);
    tc.funds = 100000;
    const B2 = findBuildable(tc, 16, 24);
    const r2 = B2.r + 8, c2 = B2.c + 3;
    for (let cc = c2 + 4; cc <= c2 + 7; cc++) for (const rr2 of [r2, r2 + 1]) {
      const j = rr2 * MAP_W + cc;
      tc.terrain.tiles[j] = T.WATER;
      tc.terrain.height[j] = 0;
    }
    const halfOps: Op[] = [];
    for (let cc = c2; cc <= c2 + 5; cc++) halfOps.push({ type: 'road', row: r2, col: cc });
    const half = tc.apply(halfOps);
    check('ponti: rifiutato se manca la riva opposta', tc.types[r2 * MAP_W + c2 + 4] !== CODE.road && half.message !== undefined, half);
    // ponti anche per i binari: dritti e da riva a riva
    const rc = new City('regione-test', 9, 12);
    rc.funds = 100000;
    const BR = findBuildable(rc, 16, 24);
    const rr = BR.r + 8, rc0 = BR.c + 3;
    for (let cc = rc0 + 4; cc <= rc0 + 7; cc++) for (const r2 of [rr, rr + 1]) {
      const j = r2 * MAP_W + cc;
      rc.terrain.tiles[j] = T.WATER;
      rc.terrain.height[j] = 0;
    }
    const railBridgeOps: Op[] = [];
    for (let cc = rc0; cc <= rc0 + 11; cc++) railBridgeOps.push({ type: 'railtrack', row: rr, col: cc });
    const railBridge = rc.apply(railBridgeOps);
    const rbi = rr * MAP_W + rc0 + 5;
    check('ponti: anche i binari attraversano l\'acqua su un ponte',
      railBridge.changed && rc.types[rbi] === ROAD_CODES.railtrack && rc.isBridge(rbi) &&
      !rc.isTunnel(rbi) && rc.roadStep(rr, rc0 + 5) >= 1 &&
      rc.roadStep(rr, rc0 + 5) === Math.max(1, rc.roadStep(rr, rc0 + 3), rc.roadStep(rr, rc0 + 8)),
      [railBridge, rc.roadStep(rr, rc0 + 5)]);
    // rampe: la strada sale fino alla quota del binario vicino più alto
    const upR = rc.apply([{ type: 'street', row: rr - 1, col: rc0 + 2 }]);
    check('rampe: la strada sale alla quota della strada vicina più alta',
      upR.changed && rc.roadStep(rr - 1, rc0 + 2) === rc.roadStep(rr, rc0 + 2), [upR, rc.roadStep(rr - 1, rc0 + 2)]);

  // gallerie: strade e binari sotto la montagna (roccia/neve)
  {
    const gc = new City('regione-test', 12, 12);
    gc.funds = 100000;
    const G = findBuildable(gc, 16, 24);
    const gr = G.r + 8, gc0 = G.c + 2;
    // fila di montagna (3 tile di roccia) con strada aperta ai due capi
    for (let k = 1; k <= 3; k++) {
      const j = gr * MAP_W + gc0 + k;
      gc.terrain.tiles[j] = T.ROCK;
      gc.terrain.height[j] = 0.5;
    }
    const openRoad = gc.apply([
      { type: 'road', row: gr, col: gc0 }, { type: 'road', row: gr, col: gc0 + 4 },
    ]);
    const sideTunnels = gc.apply([
      { type: 'street', row: gr, col: gc0 + 1 }, { type: 'street', row: gr, col: gc0 + 3 },
    ]);
    const tunnelRoad = gc.apply([{ type: 'highway', row: gr, col: gc0 + 2 }]);
    const ti = gr * MAP_W + gc0 + 2;
    check('gallerie: la strada passa sotto la montagna a tunnel',
      openRoad.changed && sideTunnels.changed && tunnelRoad.changed &&
      gc.types[ti] === ROAD_CODES.highway && gc.isTunnel(ti) &&
      tunnelRoad.cost === ROAD_INFO.highway.tunnel &&
      gc.roadStep(gr, gc0 + 2) === gc.roadStep(gr, gc0) && gc.terrain.tiles[ti] === T.ROCK,
      [openRoad, sideTunnels, tunnelRoad, gc.roadStep(gr, gc0 + 2), gc.roadStep(gr, gc0)]);
    // fila di montagna accanto: anche i binari passano a tunnel
    for (let k = 1; k <= 3; k++) {
      const j = (gr + 2) * MAP_W + gc0 + k;
      gc.terrain.tiles[j] = T.ROCK;
      gc.terrain.height[j] = 0.5;
    }
    const openRail = gc.apply([
      { type: 'railtrack', row: gr + 2, col: gc0 }, { type: 'railtrack', row: gr + 2, col: gc0 + 4 },
    ]);
    const railTunnel = gc.apply([
      { type: 'railtrack', row: gr + 2, col: gc0 + 1 },
      { type: 'railtrack', row: gr + 2, col: gc0 + 2 },
      { type: 'railtrack', row: gr + 2, col: gc0 + 3 },
    ]);
    const rti = (gr + 2) * MAP_W + gc0 + 2;
    check('gallerie: anche i binari passano sotto la montagna',
      openRail.changed && railTunnel.changed && gc.types[rti] === ROAD_CODES.railtrack &&
      gc.isTunnel(rti) && railTunnel.cost === ROAD_INFO.railtrack.tunnel * 3 &&
      gc.roadStep(gr + 2, gc0 + 2) === gc.roadStep(gr + 2, gc0), [openRail, railTunnel]);
    check('gallerie: sulla montagna non si costruiscono zone o edifici',
      !gc.apply([{ type: 'zone', zone: 'r', row: gr, col: gc0 + 2 }]).changed &&
      !gc.canPlaceBuilding('coal', gr, gc0 + 2).ok);
    const blast = gc.apply([{ type: 'bulldoze', row: gr, col: gc0 + 2 }]);
    check('gallerie: la ruspa apre la galleria ma la montagna resta',
      blast.changed && gc.types[ti] === 0 && gc.terrain.tiles[ti] === T.ROCK && gc.isTunnel(ti) === false, blast);
  }

  // autostrade e ferrovie regionali: non si distruggono; le strade si collegano
  {
    const wc = new City('regione-test', 0, 16);
    wc.funds = 100000;
    let hr = -1, hc = -1;
    for (let r = 8; r < MAP_H - 12 && hr < 0; r++) {
      for (let c = 8; c < MAP_W - 8 && hr < 0; c++) {
        if (wc.terrain.tiles[r * MAP_W + c] !== T.HIGHWAY) continue;
        if (wc.terrain.tiles[(r + 1) * MAP_W + c] !== T.GRASS) continue;
        if (wc.terrain.tiles[(r + 2) * MAP_W + c] !== T.GRASS) continue;
        hr = r; hc = c;
      }
    }
    const hi = hr * MAP_W + hc;
    check('regione: autostrada regionale presente nel settore',
      hr >= 0 && wc.isRegionalRoute(hi) && wc.roadKindAt(hi) === 'highway' && wc.isDriveAt(hi));
    const destroyed = wc.apply([{ type: 'bulldoze', row: hr, col: hc }]);
    check('regione: l\'autostrada regionale non si distrugge',
      !destroyed.changed && destroyed.message !== undefined && wc.terrain.tiles[hi] === T.HIGHWAY, destroyed);
    const over = wc.apply([{ type: 'zone', zone: 'r', row: hr, col: hc }]);
    const overRoad = wc.apply([{ type: 'road', row: hr, col: hc }]);
    const bump = wc.apply([{ type: 'raise', row: hr, col: hc }]);
    check('regione: sull\'autostrada regionale non si costruisce né si alza',
      !over.changed && !overRoad.changed && !bump.changed && wc.types[hi] === 0 &&
      [over, overRoad, bump].every((r) => r.message !== undefined),
      [over, overRoad, bump]);
    const link = wc.apply([
      { type: 'road', row: hr + 1, col: hc }, { type: 'road', row: hr + 2, col: hc },
    ]);
    const linkI = (hr + 1) * MAP_W + hc;
    check('regione: la strada si collega all\'autostrada regionale',
      link.changed && wc.types[linkI] === CODE.road && wc.isDriveAt(linkI) && wc.isDriveAt(hi), link);
    const zoneLink = wc.apply([{ type: 'zone', zone: 'r', row: hr + 3, col: hc }]);
    const layers = wc.siteLayers();
    check('regione: le zone accanto alla strada collegata hanno accesso',
      zoneLink.changed && wc.hasRoadAccess((hr + 3) * MAP_W + hc) &&
      layers.roads[linkI] === 1 && layers.roadNode(hi) === false,
      [zoneLink, wc.hasRoadAccess((hr + 3) * MAP_W + hc)]);
    // la ruspa la strada costruita ma non l'autostrada regionale
    const dig = wc.apply([{ type: 'bulldoze', row: hr + 1, col: hc }]);
    check('regione: si demolisce la strada costruita, non l\'autostrada',
      dig.changed && wc.types[linkI] === 0 && wc.terrain.tiles[hi] === T.HIGHWAY, dig);
  }

    // spiagge: sabbia a livello del mare lungo le rive di laghi e fiumi
    const terra = new City('regione-test', 0, 0);
    let beach = 0, beachHigh = 0;
    for (let y = 1; y < MAP_H - 1; y++) for (let x = 1; x < MAP_W - 1; x++) {
      const i2 = y * MAP_W + x;
      if (terra.terrain.tiles[i2] !== T.SAND) continue;
      const nearW = [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dy, dx]) => {
        const t2 = terra.terrain.tiles[(y + dy) * MAP_W + x + dx];
        return t2 === T.WATER || t2 === T.RIVER;
      });
      if (!nearW) continue;
      beach++;
      if (Math.abs(terra.terrain.height[i2]) > 1e-6) beachHigh++;
    }
    check('spiagge: sabbia a livello del mare lungo le rive', beach > 50 && beachHigh === 0, [beach, beachHigh]);
  }

  // ------------------------------------------------- collegamenti ai confini
  check('collegamenti: direzioni del bordo',
    borderDir(0, 120) === 'N' && borderDir(255, 120) === 'S' &&
    borderDir(120, 0) === 'W' && borderDir(120, 255) === 'E' && borderDir(120, 120) === null);
  check('collegamenti: spostamento del settore vicino',
    JSON.stringify(dirDelta('N')) === '[0,-1]' && JSON.stringify(dirDelta('E')) === '[1,0]' &&
    JSON.stringify(dirDelta('S')) === '[0,1]' && JSON.stringify(dirDelta('W')) === '[-1,0]');
  {
    const bc = new City('regione-test', 2, 2);
    let west: { row: number; col: number } | null = null;
    let east: { row: number; col: number } | null = null;
    for (let rr = 1; rr < MAP_H - 1 && (!west || !east); rr++) {
      const tw = bc.terrain.tiles[rr * MAP_W];
      if (!west && tw !== T.WATER && tw !== T.RIVER) west = { row: rr, col: 0 };
      const te = bc.terrain.tiles[rr * MAP_W + MAP_W - 1];
      if (!east && te !== T.WATER && te !== T.RIVER) east = { row: rr, col: MAP_W - 1 };
    }
    if (west && east) {
      const okWest = bc.connect('W', 'road', { id: 'c-west', name: 'West Town', sx: 1, sy: 2 }, [west]);
      check('collegamenti: il sindaco accetta il collegamento al confine ovest',
        okWest && bc.connections.length === 1 && bc.connections[0].neighborName === 'West Town');
      check('collegamenti: rifiutato un tile che non è sul bordo',
        !bc.connect('W', 'road', { id: 'c-x', name: 'Nowhere', sx: 1, sy: 2 }, [{ row: 128, col: 128 }]));
      const copy = new City('regione-test', 2, 2);
      applyState(copy, JSON.parse(JSON.stringify(stateOf(bc))));
      check('collegamenti: il collegamento resta nel salvataggio',
        copy.connections.length === 1 && copy.connections[0].neighborName === 'West Town' &&
        copy.connections[0].tiles[0].row === west.row && copy.connections[0].tiles[0].col === 0);
      // la città vicina (a est) riceve un pezzo di strada dal confine e il cartello
      const ne = new City('regione-test', 2, 2);
      const eastTile = { row: east.row, col: MAP_W - 1 };
      const gotEast = ne.receiveConnection({
        dir: 'E', kind: 'road', neighborX: 3, neighborY: 2, neighborId: 'c-east', neighborName: 'East Town', tiles: [eastTile],
      });
      const ei = eastTile.row * MAP_W + MAP_W - 1;
      const e2 = eastTile.row * MAP_W + MAP_W - 2;
      const ter2 = ne.terrain.tiles[e2];
      check('collegamenti: la città vicina vede il pezzo di strada con il collegamento',
        gotEast && ne.types[ei] === CODE.road && ne.connections.length === 1 &&
        ne.connections[0].incoming === true && ne.connections[0].neighborName === 'East Town',
        [gotEast, ne.types[ei], ne.connections.length]);
      check('collegamenti: il pezzo di strada entra dal confine verso l\'interno',
        ter2 === T.WATER || ter2 === T.RIVER || ne.types[e2] === CODE.road,
        [ter2, ne.types[e2]]);
      check('collegamenti: lo stesso collegamento non viene aggiunto due volte',
        !ne.receiveConnection({ dir: 'E', kind: 'road', neighborX: 3, neighborY: 2, neighborName: 'East Town', tiles: [eastTile] }) &&
        ne.connections.length === 1);
    } else {
      check('collegamenti: trovato un bordo di terra per il test', false);
    }
  }

  // --------------------------------------------- aura, scenari e calendario
  {
    const ac = new City('regione-test', 5, 6);
    ac.funds = 200000;
    ac.simulate([], []);
    const baseAura = ac.stats.aura;
    const VA = findBuildable(ac, 6, 6);
    const pr = ac.apply([{ type: 'park', row: VA.r, col: VA.c }]);
    ac.simulate([], []);
    check('aura: un parco alza l\'aura del quartiere', pr.changed && ac.stats.aura >= baseAura && ac.stats.aura > 0, [baseAura, ac.stats.aura]);
    const ag = ac.dataGrid();
    check('aura: griglia dati con valori di aura', Array.isArray(ag.aura) && ag.aura.length === 64 * 64 && ag.aura.some((v) => v > 0));
  }
  {
    const sc = new City('regione-test', 5, 7);
    sc.funds = 70000;
    check('scenari: elenco con obiettivi, scadenze e premi',
      SCENARIOS.length >= 4 && SCENARIOS.every((d) => d.target > 0 && d.months > 0 && d.reward > 0));
    check('scenari: avvio di uno scenario valido e rifiuto di uno sconosciuto',
      sc.startScenario('balanced') && sc.scenario?.status === 'active' && !sc.startScenario('nope'));
    const before = sc.funds;
    sc.simulate([], []);
    check('scenari: obiettivo raggiunto, premio e dialogo di vittoria',
      sc.scenario?.status === 'won' && sc.funds >= before + 15000 && sc.dialogs.includes('scenario_won') && sc.scenarioInfo()?.ratio === 1,
      [sc.scenario, sc.funds - before, sc.dialogs]);
    sc.resolveDialog('scenario_won', true);
    check('scenari: il dialogo di vittoria si chiude', !sc.dialogs.includes('scenario_won'));
    const sl = new City('regione-test', 5, 8);
    sl.startScenario('metropolis');
    if (sl.scenario) sl.scenario.started = sl.generated - 96 * 4 - 1;
    sl.simulate([], []);
    check('scenari: tempo scaduto, scenario fallito', sl.scenario?.status === 'lost' && sl.dialogs.includes('scenario_lost'), [sl.scenario, sl.dialogs]);
    const copy = new City('regione-test', 5, 8);
    applyState(copy, JSON.parse(JSON.stringify(stateOf(sl))));
    check('scenari: lo scenario resta nel salvataggio', copy.scenario?.id === 'metropolis' && copy.scenario?.status === 'lost');
  }
  {
    const ec = new City('regione-test', 5, 9);
    ec.generated = 48; // 1° gennaio del secondo anno
    ec.month = 0;
    ec.year = 3001;
    const twin = new City('regione-test', 5, 9);
    twin.generated = 48;
    twin.month = 1;
    twin.year = 3001;
    const funds0 = ec.funds;
    ec.simulate([], []);
    twin.simulate([], []);
    check('calendario: il festival di inizio anno porta cassa e approvazione',
      ec.seenEvents.includes('3001:new_year') && ec.funds === funds0 + 900 &&
      ec.stats.approval >= twin.stats.approval + 3 && !!ec.calendarNews && ec.calendarNews.includes('New Year'),
      [ec.seenEvents, ec.funds - funds0, ec.stats.approval - twin.stats.approval]);
    const funds1 = ec.funds;
    ec.simulate([], []);
    check('calendario: nessun doppione dello stesso evento',
      ec.seenEvents.filter((k) => k === '3001:new_year').length === 1 && ec.funds === funds1,
      [ec.seenEvents, ec.funds - funds1]);
    const copy = new City('regione-test', 5, 9);
    applyState(copy, JSON.parse(JSON.stringify(stateOf(ec))));
    check('calendario: gli eventi visti restano nel salvataggio', copy.seenEvents.includes('3001:new_year'));
  }

  // ------------------------------------------- accordi commerciali con i vicini
  {
    const d1 = new City('regione-test', 6, 6);
    const d2 = new City('regione-test', 6, 6);
    d1.funds = 50000;
    d2.funds = 50000;
    d1.connect('E', 'wire', { id: 'n', name: 'Neighbor', sx: 7, sy: 6 }, [{ row: 100, col: MAP_W - 1 }]);
    check('accordi: firma di un contratto di vendita energia',
      d1.signDeal({ id: 'n', name: 'Neighbor', sx: 7, sy: 6 }, 'power', 'sell') &&
      d1.contracts.length === 1 && d1.contracts[0].daysLeft === DEAL_DAYS);
    d1.simulate([], []);
    d2.simulate([], []);
    check('accordi: vendere l\'eccedenza di energia aumenta il ricavo',
      d1.stats.income > d2.stats.income && d1.contracts[0].daysLeft === DEAL_DAYS - 1,
      [d1.stats.income, d2.stats.income, d1.contracts[0].daysLeft]);
    check('accordi: firmare lo stesso contratto lo rinnova invece di duplicarlo',
      d1.signDeal({ id: 'n', name: 'Neighbor', sx: 7, sy: 6 }, 'power', 'sell') &&
      d1.contracts.length === 1 && d1.contracts[0].daysLeft === DEAL_DAYS);
    const w1 = new City('regione-test', 6, 7);
    const w2 = new City('regione-test', 6, 7);
    w1.connect('N', 'pipe', { id: 'w', name: 'Water Town', sx: 5, sy: 7 }, [{ row: 0, col: 100 }]);
    w1.signDeal({ id: 'w', name: 'Water Town', sx: 5, sy: 7 }, 'water', 'buy');
    w1.simulate([], []);
    w2.simulate([], []);
    check('accordi: comprare acqua aggiunge capacità e costa',
      w1.stats.water.cap === w2.stats.water.cap + 160 && w1.stats.expenses > w2.stats.expenses,
      [w1.stats.water.cap, w2.stats.water.cap, w1.stats.expenses, w2.stats.expenses]);
    w1.contracts[0].daysLeft = 1;
    w1.dialogs = [];
    w1.simulate([], []);
    check('accordi: alla scadenza il contratto si chiude con avviso',
      w1.contracts.length === 0 && w1.dialogs.includes('deal_expired'), [w1.contracts.length, w1.dialogs]);
    const c1 = new City('regione-test', 6, 8);
    c1.funds = 5000;
    c1.connect('E', 'road', { sx: 7, sy: 8 }, [{ row: 100, col: MAP_W - 1 }]);
    c1.signDeal({ sx: 7, sy: 8 }, 'garbage', 'sell');
    const okCancel = c1.cancelDeal(7, 8, 'garbage');
    check('accordi: annullare un contratto applica la penale',
      okCancel && c1.contracts.length === 0 && c1.funds === 4700, [c1.funds]);
    const maxC = new City('regione-test', 6, 9);
    for (let k = 0; k < 3; k++) {
      maxC.connect('E', 'wire', { sx: k, sy: 9 }, [{ row: 100, col: MAP_W - 1 }]);
      maxC.connect('E', 'pipe', { sx: k, sy: 9 }, [{ row: 100, col: MAP_W - 1 }]);
    }
    let signed = 0;
    for (let k = 0; k < 3; k++) {
      for (const res of ['power', 'water'] as const) {
        if (maxC.signDeal({ sx: k, sy: 9 }, res, 'sell')) signed++;
      }
    }
    check('accordi: massimo 6 contratti attivi',
      signed === 6 && !maxC.signDeal({ sx: 3, sy: 9 }, 'power', 'sell'), [signed]);
    const copy = new City('regione-test', 6, 9);
    applyState(copy, JSON.parse(JSON.stringify(stateOf(maxC))));
    check('accordi: i contratti restano nel salvataggio',
      copy.contracts.length === 6 && copy.contracts[0].resource === 'power' && copy.contracts[0].daysLeft === DEAL_DAYS);
  }

  // ------------------------------------- industria pulita e scenari personalizzati
  {
    const cw = new City('regione-test', 7, 1);
    const ct = new City('regione-test', 7, 1);
    cw.funds = 200000;
    ct.funds = 200000;
    const VW = findBuildable(cw, 6, 6);
    const built = cw.apply([{ type: 'wind', row: VW.r, col: VW.c }]);
    cw.simulate([], []);
    ct.simulate([], []);
    check('industria pulita: una turbina eolica alza la quota pulita',
      built.changed && cw.stats.clean > ct.stats.clean, [cw.stats.clean, ct.stats.clean]);
    const cs = new City('regione-test', 7, 2);
    cs.funds = 70000;
    const def = {
      id: 'custom', name: 'My Goal', brief: 'Reserve', goal: 'funds' as const,
      target: 50000, months: 12, reward: 5000, medal: 'bronze' as const,
    };
    check('scenari personalizzati: avvio con valori validi',
      cs.startCustomScenario(def) && cs.scenario?.id === 'custom' && cs.scenarioInfo()?.def.name === 'My Goal');
    check('scenari personalizzati: valori non validi rifiutati',
      !cs.startCustomScenario({ ...def, months: 0 }) && !cs.startCustomScenario({ ...def, target: -5 }));
    const before = cs.funds;
    cs.simulate([], []);
    check('scenari personalizzati: obiettivo raggiunto con premio',
      cs.scenario?.status === 'won' && cs.funds >= before + 5000 && cs.dialogs.includes('scenario_won'),
      [cs.scenario, cs.funds - before, cs.dialogs]);
    const cp = new City('regione-test', 7, 2);
    applyState(cp, JSON.parse(JSON.stringify(stateOf(cs))));
    check('scenari personalizzati: definizione e stato restano nel salvataggio',
      cp.scenario?.id === 'custom' && cp.scenario?.custom?.name === 'My Goal' && cp.scenario?.status === 'won');
  }

  // ------------------------------------ Building Architect Plus e trucchi
  {
    const ac = new City('regione-test', 8, 1);
    ac.funds = 50000;
    const design = {
      name: 'Sun Tower', size: 2, height: 80, color: '#f0e0c0', accent: '#3f7fb0',
      cost: 2000, upkeep: 40, jobs: 120, power: -30, water: -20, pollution: 0.1, landmark: true,
    };
    const added = ac.addCustomBuilding(design);
    check('architetto: progetto salvato con valori validi',
      added.ok && added.id === 0 && ac.customBuildings.length === 1 && ac.customBuildings[0].name === 'Sun Tower');
    check('architetto: nome troppo corto rifiutato', !ac.addCustomBuilding({ ...design, name: 'A' }).ok);
    const many = new City('regione-test', 8, 2);
    let addedCount = 0;
    for (let k = 0; k < 12; k++) {
      if (many.addCustomBuilding({ ...design, name: `Tower ${k}`, size: 9, height: 999, cost: -5 }).ok) addedCount++;
    }
    check('architetto: massimo 10 progetti e valori corretti',
      addedCount === 10 && many.customBuildings.every((b) => b.size === 3 && b.height === 130 && b.cost === 0));
    const VA = findBuildable(ac, 8, 8);
    const pr = ac.placeCustomBuilding(0, VA.r, VA.c);
    const o = Math.floor(VA.r / 2) * 2 * MAP_W + Math.floor(VA.c / 2) * 2;
    const bld = ac.buildings.get(o);
    check('architetto: edificio piazzato e registrato nella simulazione',
      pr.changed && ac.funds === 50000 - 2000 && !!bld && bld.customId === 0 && bld.bt.label === 'Sun Tower' &&
      bld.bt.jobs === 120 && ac.types[o] >= CUSTOM_CODE_BASE,
      [pr, bld && bld.customId, ac.funds]);
    ac.simulate([], []);
    check('architetto: l\'edificio personalizzato entra nei dati della città',
      ac.stats.jobs >= 30 && ac.stats.expenses > 0, [ac.stats.jobs, ac.stats.expenses]);
    const bytes = await encodeCitySave(ac);
    const loaded = await decodeCitySave(ac.seed, ac.sx, ac.sy, bytes);
    applyState(loaded, JSON.parse(JSON.stringify(stateOf(ac))));
    const lb = loaded.buildings.get(o);
    check('architetto: progetto ed edificio restano dopo il salvataggio',
      loaded.customBuildings.length === 1 && loaded.customBuildings[0].name === 'Sun Tower' && !!lb && lb.customId === 0,
      [loaded.customBuildings.length, lb && lb.customId]);
    check('architetto: non si elimina un progetto con edifici in città', !loaded.removeCustomBuilding(0));
    loaded.apply([{ type: 'bulldoze', row: VA.r, col: VA.c }]);
    check('architetto: dopo la ruspa il progetto si può eliminare',
      loaded.removeCustomBuilding(0) && loaded.customBuildings.length === 0);
  }
  {
    const ch = new City('regione-test', 8, 3);
    ch.funds = 1000;
    const r1 = ch.applyCheat('goldenkey');
    check('trucchi: goldenkey aggiunge 10.000 §', r1.ok && ch.funds === 11000, ch.funds);
    const r2 = ch.applyCheat('greencity');
    check('trucchi: greencity pulisce i rifiuti e alza i regolamenti verdi',
      r2.ok && ch.garbage === 0 && ch.knobs[23] === 100 && ch.knobs[28] === 100);
    const r3 = ch.applyCheat('boomtown');
    check('trucchi: boomtown alza i sussidi RCI e aggiunge 5.000 §',
      r3.ok && ch.knobs[10] === 100 && ch.knobs[11] === 100 && ch.knobs[12] === 100 && ch.funds === 16000);
    ch.activeDisaster = { kind: 'disaster_fire', r: 100, c: 100, days: 5 };
    const r4 = ch.applyCheat('calmharbor');
    check('trucchi: calmharbor ferma il disastro e protegge per 480 giorni',
      r4.ok && ch.activeDisaster === null && ch.disasterShield === 480);
    ch.simulate([], []);
    check('trucchi: lo scudo dei disastri cala di un giorno al giorno', ch.disasterShield === 479);
    const bad = ch.applyCheat('nonesiste');
    check('trucchi: codice sconosciuto rifiutato', !bad.ok);
  }

  // ------------------------------- comunità: codici di condivisione
  {
    const design = {
      name: 'Share Tower', size: 2, height: 80, color: '#f0e0c0', accent: '#3f7fb0',
      cost: 2000, upkeep: 40, jobs: 120, power: -30, water: -20, pollution: 0.1, landmark: true,
    };
    const bdec = decodeShare(encodeBuildingShare(design));
    check('comunità: codice edificio codifica e decodifica',
      !!bdec && bdec.kind === 'building' && bdec.data.name === 'Share Tower' &&
      bdec.data.size === 2 && bdec.data.landmark === true);
    const scDef = {
      id: 'custom', name: 'Share Goal', brief: 'Reserve', goal: 'funds' as const,
      target: 50000, months: 12, reward: 5000, medal: 'bronze' as const,
    };
    const sdec = decodeShare(encodeScenarioShare(scDef));
    check('comunità: codice scenario codifica e decodifica',
      !!sdec && sdec.kind === 'scenario' && sdec.data.name === 'Share Goal' &&
      sdec.data.goal === 'funds' && sdec.data.target === 50000);
    const c = new City('regione-test', 9, 3);
    c.funds = 50000;
    if (bdec?.kind === 'building') {
      const r = c.addCustomBuilding({
        name: String(bdec.data.name), size: Number(bdec.data.size), height: Number(bdec.data.height),
        color: String(bdec.data.color), accent: String(bdec.data.accent), cost: Number(bdec.data.cost),
        upkeep: Number(bdec.data.upkeep), jobs: Number(bdec.data.jobs), power: Number(bdec.data.power),
        water: Number(bdec.data.water), pollution: Number(bdec.data.pollution), landmark: bdec.data.landmark === true,
      });
      check('comunità: un edificio condiviso si importa in un\'altra città',
        r.ok && c.customBuildings[0]?.name === 'Share Tower');
    }
    if (sdec?.kind === 'scenario') {
      const ok = c.startCustomScenario({
        id: 'custom', name: String(sdec.data.name), brief: String(sdec.data.brief ?? ''),
        goal: sdec.data.goal as 'population' | 'jobs' | 'approval' | 'funds' | 'clean' | 'landvalue',
        target: Number(sdec.data.target), months: Number(sdec.data.months), reward: Number(sdec.data.reward),
        medal: 'bronze',
      });
      check('comunità: uno scenario condiviso si importa e parte',
        ok && c.scenario?.custom?.name === 'Share Goal');
    }
    check('comunità: codici non validi rifiutati',
      decodeShare('M3K1-X-abc') === null && decodeShare('hello') === null && decodeShare('M3K1-B-%%%') === null);
  }

  // ------------------------------------------- reti sotterranee, linee e cantieri
  {
    const pc = new City('regione-test', 9, 5);
    pc.funds = 50000;
    const A = findBuildable(pc, 14, 14);
    // strada orizzontale con la conduttura sotto
    const r0 = A.r + 4;
    const c0 = A.c + 2;
    const road = pc.apply([{ type: 'road', row: r0, col: c0 }, { type: 'road', row: r0, col: c0 + 1 }, { type: 'road', row: r0, col: c0 + 2 }]);
    const pipe = pc.apply([{ type: 'pipe', row: r0, col: c0 }, { type: 'pipe', row: r0, col: c0 + 1 }, { type: 'pipe', row: r0, col: c0 + 2 }]);
    const i0 = r0 * MAP_W + c0;
    check('reti: la water pipe va sotto una strada senza togliere la strada',
      road.changed && pipe.changed && pc.types[i0] === CODE.road && pc.pipes[i0] === 1 && pc.pipes[i0 + 1] === 1,
      [pc.types[i0], pc.pipes[i0]]);
    // l'elettricità non può stare sulla strada: i pali vanno accanto, anche su zone ed edifici
    const wireOnRoad = pc.apply([{ type: 'wire', row: r0, col: c0 }]);
    check('reti: l\'elettricità non può stare sulla strada',
      !wireOnRoad.changed && wireOnRoad.message === 'Power lines cannot be on roads' && pc.wires[i0] === 0,
      wireOnRoad);
    const wire = pc.apply([{ type: 'wire', row: r0 + 1, col: c0 }, { type: 'wire', row: r0 + 1, col: c0 + 1 }]);
    const wi0 = (r0 + 1) * MAP_W + c0;
    check('reti: la linea elettrica si posa accanto alla strada',
      wire.changed && pc.types[i0] === CODE.road && pc.types[wi0] === 0 && pc.wires[wi0] === 1 && pc.wires[wi0 + 1] === 1,
      [wire, pc.types[wi0], pc.wires[wi0]]);
    check('reti: la linea elettrica non si posa due volte sullo stesso tile',
      !pc.apply([{ type: 'wire', row: r0 + 1, col: c0 }]).changed);
    // una strada non si può costruire sopra una linea elettrica
    const roadOnWire = pc.apply([{ type: 'road', row: r0 + 1, col: c0 }]);
    check('reti: la strada non passa sopra l\'elettricità',
      !roadOnWire.changed && pc.types[wi0] === 0 && pc.wires[wi0] === 1 &&
      /Power lines cannot be on roads/.test(roadOnWire.message ?? ''), roadOnWire);
    // tubo e linea su terreno libero: zona ed edificio possono andarci sopra
    const fr = A.r + 2;
    const fc = A.c + 2;
    const fi = fr * MAP_W + fc;
    const freeNet = pc.apply([{ type: 'pipe', row: fr, col: fc }, { type: 'wire', row: fr, col: fc }]);
    const zoneOnNet = pc.apply([{ type: 'zone', zone: 'r', row: fr, col: fc }]);
    check('reti: si può zonizzare sopra water pipe e linea elettrica',
      freeNet.changed && zoneOnNet.changed && pc.types[fi] === CODE.r && pc.pipes[fi] === 1 && pc.wires[fi] === 1,
      [zoneOnNet, pc.types[fi], pc.pipes[fi], pc.wires[fi]]);
    const br = A.r + 6;
    const bc2 = A.c + 2;
    const bi = br * MAP_W + bc2;
    pc.apply([{ type: 'pipe', row: br, col: bc2 }, { type: 'wire', row: br, col: bc2 }]);
    const parkOnNet = pc.apply([{ type: 'park', row: br, col: bc2 }]);
    check('reti: si può costruire sopra water pipe e linea elettrica',
      parkOnNet.changed && pc.types[bi] >= 7 && !isZoneCode(pc.types[bi]) && pc.pipes[bi] === 1 && pc.wires[bi] === 1,
      [parkOnNet, pc.types[bi], pc.pipes[bi], pc.wires[bi]]);
    // la conduttura e la linea passano anche sotto/sopra una zona già esistente
    const zr = A.r + 9;
    const zc = A.c + 1;
    const zi = zr * MAP_W + zc;
    const free = pc.apply([{ type: 'zone', zone: 'r', row: zr, col: zc }]);
    const pipeOnZone = pc.apply([{ type: 'pipe', row: zr, col: zc }]);
    const wireOnZone = pc.apply([{ type: 'wire', row: zr, col: zc }]);
    check('reti: tubo e linea passano sotto/sopra una zona',
      free.changed && pipeOnZone.changed && wireOnZone.changed && pc.pipes[zi] === 1 && pc.wires[zi] === 1 && pc.types[zi] === CODE.r,
      [pipeOnZone, wireOnZone]);
    // acqua e roccia: il tubo sta solo a terra, la linea anche sull'acqua
    let wi = -1;
    let ri = -1;
    for (let k = 0; k < pc.types.length && (wi < 0 || ri < 0); k++) {
      const t = pc.terrain.tiles[k];
      if (wi < 0 && (t === T.WATER || t === T.RIVER)) wi = k;
      if (ri < 0 && t === T.ROCK) ri = k;
    }
    const wr = Math.floor(wi / MAP_W);
    const wc = wi % MAP_W;
    const rr = Math.floor(ri / MAP_W);
    const rc = ri % MAP_W;
    const pipeWater = wi >= 0 ? pc.apply([{ type: 'pipe', row: wr, col: wc }]) : { changed: false };
    const wireWater = wi >= 0 ? pc.apply([{ type: 'wire', row: wr, col: wc }]) : { changed: false };
    check('reti: tubo solo a terra, linea elettrica anche sull\'acqua',
      wi >= 0 && !pipeWater.changed && pc.pipes[wi] === 0 && wireWater.changed && pc.wires[wi] === 1 && pc.types[wi] === 0,
      [pipeWater, wireWater, pc.wires[wi]]);
    const pipeRock = ri >= 0 ? pc.apply([{ type: 'pipe', row: rr, col: rc }]) : { changed: false };
    const wireRock = ri >= 0 ? pc.apply([{ type: 'wire', row: rr, col: rc }]) : { changed: false };
    check('reti: né tubo né linea sulla roccia',
      ri >= 0 && !pipeRock.changed && !wireRock.changed && pc.wires[ri] === 0 && pc.pipes[ri] === 0);
    // salvataggio blob: versione 6 con tubi e linee
    const rawPipes = encodeCity(pc.types, pc.levA, pc.levB, pc.levR, pc.levC, undefined, pc.terrain, pc.pipes, pc.wires);
    const decPipes = decodeCity(rawPipes);
    check('reti: tubi e linee salvati e ricaricati nel blob mappa',
      !!decPipes.pipes && !!decPipes.wires && decPipes.pipes[i0] === 1 && decPipes.wires[i0] === 0 &&
      decPipes.pipes[fi] === 1 && decPipes.wires[fi] === 1 && decPipes.wires[wi0] === 1 && decPipes.wires[wi] === 1);
    const bytes = await encodeCitySave(pc);
    const saved = await decodeCitySave(pc.seed, pc.sx, pc.sy, bytes);
    check('reti: restano dopo il salvataggio completo',
      saved.pipes[i0] === 1 && saved.wires[wi0] === 1 && saved.types[i0] === CODE.road);
    // ruspa: toglie la strada ma non il tubo; la linea accanto resta
    saved.apply([{ type: 'bulldoze', row: r0, col: c0 }]);
    check('reti: ruspare la strada lascia il tubo e la linea accanto',
      saved.types[i0] === 0 && saved.pipes[i0] === 1 && saved.wires[i0] === 0 && saved.wires[wi0] === 1,
      [saved.types[i0], saved.pipes[i0], saved.wires[wi0]]);
    saved.apply([{ type: 'bulldoze', row: r0, col: c0 }]);
    check('reti: la ruspa sul vuoto toglie il tubo', saved.pipes[i0] === 0 && saved.wires[wi0] === 1);
    saved.apply([{ type: 'bulldoze', row: r0 + 1, col: c0 }]);
    check('reti: la ruspa sul vuoto toglie la linea', saved.wires[wi0] === 0);
    saved.apply([{ type: 'bulldoze', row: br, col: bc2 }]);
    check('reti: ruspare l\'edificio lascia tubo e linea',
      saved.types[bi] === 0 && saved.pipes[bi] === 1 && saved.wires[bi] === 1,
      [saved.types[bi], saved.pipes[bi], saved.wires[bi]]);
    saved.apply([{ type: 'bulldoze', row: br, col: bc2 }]);
    saved.apply([{ type: 'bulldoze', row: br, col: bc2 }]);
    check('reti: poi la ruspa rimuove anche tubo e linea',
      saved.pipes[bi] === 0 && saved.wires[bi] === 0);
  }
  // ------------------------------------------- varianti di trasporto
  {
    const vc = new City('regione-test', 9, 16);
    vc.funds = 100000;
    const A = findBuildable(vc, 16, 16);
    const r0 = A.r + 6;
    const c0 = A.c + 2;
    const street = vc.apply([{ type: 'street', row: r0, col: c0 }]);
    const road = vc.apply([{ type: 'road', row: r0, col: c0 + 1 }]);
    const avenue = vc.apply([{ type: 'avenue', row: r0, col: c0 + 2 }]);
    const highway = vc.apply([{ type: 'highway', row: r0, col: c0 + 3 }]);
    const rail = vc.apply([{ type: 'railtrack', row: r0, col: c0 + 4 }]);
    check('varianti: costi e codici di street, road, avenue, highway e railtrack',
      street.changed && street.cost === ROAD_INFO.street.cost &&
      road.changed && road.cost === ROAD_INFO.road.cost &&
      avenue.changed && avenue.cost === ROAD_INFO.avenue.cost &&
      highway.changed && highway.cost === ROAD_INFO.highway.cost &&
      rail.changed && rail.cost === ROAD_INFO.railtrack.cost &&
      vc.types[r0 * MAP_W + c0] === ROAD_CODES.street && vc.types[r0 * MAP_W + c0 + 1] === CODE.road &&
      vc.types[r0 * MAP_W + c0 + 2] === ROAD_CODES.avenue && vc.types[r0 * MAP_W + c0 + 3] === ROAD_CODES.highway &&
      vc.types[r0 * MAP_W + c0 + 4] === ROAD_CODES.railtrack,
      [street, road, avenue, highway, rail]);
    check('varianti: capacità di traffico crescenti',
      ROAD_INFO.street.capacity < ROAD_INFO.road.capacity && ROAD_INFO.road.capacity < ROAD_INFO.avenue.capacity &&
      ROAD_INFO.avenue.capacity < ROAD_INFO.highway.capacity && ROAD_INFO.railtrack.capacity > 0);
    check('varianti: riconoscimento dei codici',
      isRoadCode(ROAD_CODES.highway) && isRoadCode(CODE.road) && isDriveCode(ROAD_CODES.avenue) &&
      !isDriveCode(ROAD_CODES.railtrack) && roadKindOf(ROAD_CODES.railtrack) === 'railtrack' &&
      !isRoadCode(CODE.wire) && !isRoadCode(CODE.r));
    const up = vc.apply([{ type: 'avenue', row: r0, col: c0 + 1 }]);
    check('varianti: una strada si può potenziare in viale',
      up.changed && vc.types[r0 * MAP_W + c0 + 1] === ROAD_CODES.avenue, up);
    const railOnRoad = vc.apply([{ type: 'railtrack', row: r0, col: c0 }]);
    const zt = { row: A.r + 2, col: A.c + 2 };
    vc.apply([{ type: 'zone', zone: 'r', row: zt.row, col: zt.col }]);
    const railOnZone = vc.apply([{ type: 'railtrack', row: zt.row, col: zt.col }]);
    check('varianti: i binari vanno solo su terreno libero', !railOnRoad.changed && !railOnZone.changed, [railOnRoad, railOnZone]);
    let wi = -1;
    for (let k = 0; k < vc.types.length && wi < 0; k++) {
      const tt = vc.terrain.tiles[k];
      if (tt === T.WATER || tt === T.RIVER) wi = k;
    }
    const wr = Math.floor(wi / MAP_W);
    const wc = wi % MAP_W;
    const railWater = wi >= 0 ? vc.apply([{ type: 'railtrack', row: wr, col: wc }]) : { changed: false, cost: 0, message: 'no water' };
    check('varianti: i binari sull\'acqua sono un ponte solo da riva a riva',
      wi >= 0 && (!railWater.changed ? railWater.message !== undefined : railWater.cost === ROAD_INFO.railtrack.bridge), railWater);
    // accesso alle zone: viale e strada sì, superstrada e binari no
    const zr = A.r + 10;
    const zc = A.c + 2;
    vc.apply([{ type: 'zone', zone: 'r', row: zr, col: zc }]);
    const zh = { row: zr, col: zc + 1 };
    vc.apply([{ type: 'highway', row: zh.row, col: zh.col }]);
    const layersH = vc.siteLayers();
    check('varianti: la superstrada non dà accesso diretto alle zone',
      layersH.roads[zh.row * MAP_W + zh.col] === 0 && layersH.roadNode(zh.row * MAP_W + zh.col) === false);
    const ha = { row: zr, col: zc - 1 };
    vc.apply([{ type: 'avenue', row: ha.row, col: ha.col }]);
    const layersA = vc.siteLayers();
    check('varianti: il viale dà accesso alle zone',
      layersA.roads[ha.row * MAP_W + ha.col] === 1 && layersA.roadNode(ha.row * MAP_W + ha.col) === true &&
      layersA.roadNode(zr * MAP_W + zc) === false);

    // capacità: a parità di città un viale riduce il traffico rispetto a una strada
    const runCity = (variant: 'road' | 'avenue') => {
      const c = new City('regione-test', 10, 10);
      c.funds = 500000;
      const B = findBuildable(c, 14, 16);
      const ops: Op[] = [];
      const rr = B.r + 6;
      for (let x = B.c + 2; x < B.c + 12; x++) ops.push({ type: variant, row: rr, col: x });
      c.apply(ops);
      const homes: Op[] = [];
      for (let x = B.c + 2; x < B.c + 12; x++) {
        homes.push({ type: 'zone', zone: 'r', row: rr - 1, col: x });
        homes.push({ type: 'zone', zone: 'r', row: rr + 1, col: x });
      }
      c.apply(homes);
      c.apply([{ type: 'coal', row: B.r, col: B.c }, { type: 'water', row: B.r + 12, col: B.c + 12 }]);
      const nets: Op[] = [];
      for (let dr = 0; dr < 14; dr++) for (let dc = 0; dc < 16; dc++) {
        nets.push({ type: 'wire', row: B.r + dr, col: B.c + dc }, { type: 'pipe', row: B.r + dr, col: B.c + dc });
      }
      c.apply(nets);
      for (let d = 0; d < 80; d++) c.simulate([], []);
      return { pop: c.stats.population, traffic: c.stats.traffic, powered: c.stats.powered, watered: c.stats.watered };
    };
    const capRoad = runCity('road');
    const capAve = runCity('avenue');
    console.log(`varianti capacità: strada pop ${capRoad.pop.toFixed(0)} traffico ${(capRoad.traffic * 100).toFixed(0)}% · viale pop ${capAve.pop.toFixed(0)} traffico ${(capAve.traffic * 100).toFixed(0)}%`);
    check('varianti: il viale ha più capacità e meno traffico della strada',
      capRoad.pop > 0 && capAve.pop === capRoad.pop && capAve.traffic < capRoad.traffic,
      [capRoad.pop, capAve.pop, capRoad.traffic, capAve.traffic]);
  }

  // ------------------------------------------- lotti delle zone
  {
    const res: [number, number][] = [];
    for (let rnd = 0; rnd < 1; rnd += 0.05) res.push(...lotCandidates(1, rnd, 'r'));
    const ok1 = res.length > 0 && res.every(([w, h]) => Math.max(w, h) <= 2 && w * h <= 2);
    const hasL = res.some(([w, h]) => w === 2 && h === 1);
    const hasH = res.some(([w, h]) => w === 1 && h === 2);
    const com: [number, number][] = [];
    for (let rnd = 0; rnd < 1; rnd += 0.05) com.push(...lotCandidates(1, rnd, 'c'));
    const okC = com.some(([w, h]) => w === 2 && h === 2);
    const r2: [number, number][] = [];
    for (let rnd = 0; rnd < 1; rnd += 0.05) r2.push(...lotCandidates(2, rnd, 'r'));
    const ok2 = r2.some(([w, h]) => w * h > 2);
    check('lotti: le case residenziali di livello 1 coprono al massimo 1×2 o 2×1',
      ok1 && hasL && hasH && okC && ok2, [res.slice(0, 4), okC, ok2]);
  }

  // ------------------------------------------- prestazioni: forme dei lotti in cache
  {
    const a = lotCandidates(2, 0.3, 'c');
    const b = lotCandidates(2, 0.31, 'c');
    const other = lotCandidates(2, 0.16, 'c');
    const l4 = lotCandidates(4, 0.3, 'c');
    const l5 = lotCandidates(5, 0.3, 'c');
    const r1 = lotCandidates(1, 0.3, 'r');
    check('prestazioni: le forme dei lotti si riusano dalla cache (zona, livello e sorteggio)',
      a === b && a !== other && l4 === l5 && a !== r1 && a.length > 0 &&
      r1.every(([w, h]) => w * h <= 2), [a.length, other.length]);
  }

  // ------------------------------------------- collegamento in attesa al confine
  {
    const pcity = new City('regione-test', 6, 6);
    const ncity = new City('regione-test', 6, 5);
    pcity.funds = 10000;
    ncity.funds = 10000;
    // colonna di terra su entrambi i lati del confine (nord di una, sud dell'altra)
    const dry = (tt: number) => tt !== T.WATER && tt !== T.RIVER && tt !== T.ROCK;
    let col = -1;
    for (let cc = 1; cc < MAP_W - 1 && col < 0; cc++) {
      const ts = [
        pcity.terrain.tiles[cc],
        ncity.terrain.tiles[(MAP_H - 1) * MAP_W + cc],
        ncity.terrain.tiles[(MAP_H - 2) * MAP_W + cc],
      ];
      if (ts.every(dry)) col = cc;
    }
    check('collegamento in attesa: trovato un confine di terra', col >= 0, col);
    if (col >= 0) {
      const north = { row: 0, col };
      const road = pcity.apply([{ type: 'road', row: north.row, col: north.col }]);
      const pending = pcity.connect('N', 'road', { sx: 6, sy: 5 }, [north]);
      const cn = pcity.connections[0];
      check('collegamento in attesa: possibile anche senza città nel settore vicino',
        road.changed && pending && pcity.connections.length === 1 && cn.dir === 'N' && cn.kind === 'road' &&
        cn.neighborX === 6 && cn.neighborY === 5 && cn.neighborId === undefined && cn.neighborName === undefined && !cn.incoming,
        cn);
      const copy = new City('regione-test', 6, 6);
      applyState(copy, JSON.parse(JSON.stringify(stateOf(pcity))));
      check('collegamento in attesa: resta nel salvataggio',
        copy.connections.length === 1 && copy.connections[0].neighborX === 6 && copy.connections[0].neighborY === 5 &&
        copy.connections[0].neighborId === undefined && copy.connections[0].dir === 'N');
      // quando la città vicina nasce (settore 6,5) vede il collegamento entrare da sud
      const nTile = { row: MAP_H - 1, col };
      const got = ncity.receiveConnection({
        dir: 'S', kind: 'road', neighborX: 6, neighborY: 6, neighborId: 'city-south', neighborName: 'South Town', tiles: [nTile],
      });
      const ni = nTile.row * MAP_W + nTile.col;
      const ni2 = (nTile.row - 1) * MAP_W + nTile.col;
      check('collegamento in attesa: la città appena fondata vede la strada entrare dal confine',
        got && ncity.connections.length === 1 && ncity.connections[0].incoming === true &&
        ncity.connections[0].neighborName === 'South Town' &&
        ncity.types[ni] === CODE.road && ncity.types[ni2] === CODE.road,
        [got, ncity.types[ni], ncity.types[ni2]]);
      // la città vicina aggiorna il cartello con il nome della città appena trovata
      const cnCopy = copy.connections[0];
      const nb = { id: 'ncity-id', name: 'North City', sector_x: 6, sector_y: 5 };
      if (nb.sector_x === cnCopy.neighborX && nb.sector_y === cnCopy.neighborY) {
        cnCopy.neighborId = nb.id;
        cnCopy.neighborName = nb.name;
      }
      check('collegamento in attesa: il cartello prende il nome quando la città vicina esiste',
        cnCopy.neighborName === 'North City' && cnCopy.neighborId === 'ncity-id');
    }
  }

  {
    const zc = new City('regione-test', 9, 6);
    const A = findBuildable(zc, 6, 6);
    zc.apply([{ type: 'zone', zone: 'r', row: A.r, col: A.c }]);
    const zi = A.r * MAP_W + A.c;
    zc.promote(zi, 1);
    check('cantiere: la crescita di una zona segna l\'inizio della costruzione',
      zc.zoneStamps.get(zi) === zc.generated && zc.levelOf(zi) >= 1);
    const st = stateOf(zc);
    check('cantiere: le marcature recenti restano nel salvataggio',
      !!st.zoneStamps && st.zoneStamps[String(zi)] === zc.generated, st.zoneStamps);
    const cp = new City('regione-test', 9, 6);
    applyState(cp, JSON.parse(JSON.stringify(st)));
    check('cantiere: le marcature si rileggono', cp.zoneStamps.get(zi) === zc.generated);
  }
  {
    const rc = new City('regione-test', 9, 7);
    const A = findBuildable(rc, 8, 8);
    rc.apply([
      { type: 'zone', zone: 'r', row: A.r, col: A.c },
      { type: 'zone', zone: 'c', row: A.r + 2, col: A.c },
      { type: 'zone', zone: 'i', row: A.r + 4, col: A.c },
    ]);
    rc.promote(A.r * MAP_W + A.c, 1);
    rc.promote((A.r + 2) * MAP_W + A.c, 2);
    rc.promote((A.r + 4) * MAP_W + A.c, 3);
    const g = rc.dataGrid();
    check('RCI: la griglia distingue residenziale, commerciale e industriale',
      Array.isArray(g.rciR) && Array.isArray(g.rciC) && Array.isArray(g.rciI) &&
      g.rciR.some((v) => v > 0) && g.rciC.some((v) => v > 0) && g.rciI.some((v) => v > 0));
    check('RCI: i valori delle tre aree restano dentro il totale',
      g.rciR.every((v, i) => v <= (g.rci[i] ?? 0) + 1e-6) &&
      g.rciC.every((v, i) => v <= (g.rci[i] ?? 0) + 1e-6) &&
      g.rciI.every((v, i) => v <= (g.rci[i] ?? 0) + 1e-6));
  }

  // ------------------------------------------- impronta e anteprima degli edifici
  {
    const pc = new City('regione-test', 11, 11);
    pc.funds = 500000;
    const A = findBuildable(pc, 16, 16);
    // l'inceneritore è 3×3: l'origine è il tile sotto il cursore (niente griglia)
    const inc = buildingType('incinerator');
    const plan = pc.canPlaceBuilding('incinerator', A.r + 1, A.c + 1);
    check('impronta: l\'inceneritore è 3×3 e l\'origine è il tile sotto il cursore',
      inc.size === 3 && plan.ok && plan.size === 3 && plan.origin.row === A.r + 1 && plan.origin.col === A.c + 1,
      [inc.size, plan]);
    // l'anteprima combacia con il piazzamento reale
    const placed = pc.apply([{ type: 'incinerator', row: A.r + 1, col: A.c + 1 }]);
    const built = [...pc.buildings.values()].find((b) => b.key === 'incinerator');
    check('impronta: il piazzamento usa la stessa origine dell\'anteprima',
      placed.changed && !!built && built.o === plan.origin.row * MAP_W + plan.origin.col,
      [placed, built && built.o, plan]);
    // un edificio o una strada bloccano il piazzamento: l'anteprima dice perché
    const blocked = pc.canPlaceBuilding('coal', plan.origin.row, plan.origin.col);
    check('impronta: l\'anteprima segnala i tile occupati',
      !blocked.ok && blocked.message === 'Needs empty tiles', blocked);
    // fondi insufficienti: l'anteprima lo dice prima del clic
    const poor = new City('regione-test', 11, 12);
    poor.funds = 100;
    const B = findBuildable(poor, 12, 12);
    const noFunds = poor.canPlaceBuilding('coal', B.r, B.c);
    check('impronta: l\'anteprima controlla anche i fondi',
      !noFunds.ok && /Insufficient funds/.test(noFunds.message ?? ''), noFunds);
    // niente scatto alla griglia n×n: il 2×2 si posa con l'origine sul tile del cursore
    const odd = new City('regione-test', 11, 12);
    odd.funds = 500000;
    const OA = findBuildable(odd, 8, 8);
    const orow = OA.r + 1, ocol = OA.c + 1;
    const op = odd.canPlaceBuilding('park', orow, ocol);
    const opRes = odd.apply([{ type: 'park', row: orow, col: ocol }]);
    const opBuilt = [...odd.buildings.values()].find((b) => b.key === 'park');
    check('impronta: niente griglia n×n, l\'origine è il tile del cursore anche se dispari',
      op.ok && op.origin.row === orow && op.origin.col === ocol && opRes.changed &&
      !!opBuilt && opBuilt.o === orow * MAP_W + ocol, [op, opRes, opBuilt]);
    // edificio dell'architetto: stessa anteprima con la sua misura
    const cc2 = new City('regione-test', 11, 12);
    cc2.funds = 500000;
    cc2.customBuildings.push({
      id: 0, name: 'Test Tower', size: 2, height: 60, color: '#886644', accent: '#332211',
      cost: 500, upkeep: 10, jobs: 20, power: 0, water: 0, pollution: 0, landmark: false,
    });
    const C = findBuildable(cc2, 12, 12);
    const cplan = cc2.canPlaceCustomBuilding(0, C.r, C.c);
    check('impronta: anche l\'edificio dell\'architetto mostra origine e misura',
      cplan.ok && cplan.size === 2 && cplan.origin.row === C.r && cplan.origin.col === C.c,
      cplan);
  }

  // ------------------------------------------- catalogo delle strutture: quantità, costi e benefici
  {
    const keys = Object.keys(BUILDINGS) as Exclude<BuildingKey, ZoneType>[];
    const codes = keys.map((k) => BUILDING_CODE[k]);
    check('strutture: ogni edificio del catalogo ha un codice unico',
      keys.length >= 30 && codes.every((c) => Number.isInteger(c) && c >= 7 && c < CUSTOM_CODE_BASE) &&
      new Set(codes).size === codes.length,
      [keys.length, codes.length]);
    const special = [CODE.r, CODE.c, CODE.i, CODE.road, CODE.wire, CODE.pipe, 40, 41, 42, 43, 44, 45, 50, 51, 52, 53];
    check('strutture: nessun codice in conflitto con zone, strade e reti',
      codes.every((c) => !special.includes(c)));
    const bad = keys.filter((k) => {
      const b = BUILDINGS[k];
      return !(Number.isInteger(b.size) && b.size >= 1 && b.size <= 4) ||
        !(b.cost >= 0 && Number.isFinite(b.cost)) || !(b.upkeep >= 0 && Number.isFinite(b.upkeep)) ||
        !Number.isFinite(b.power) || !Number.isFinite(b.water) || !Number.isFinite(b.pollution) ||
        !(b.radius >= 0) || (b.jobs !== undefined && !(b.jobs >= 0)) || !b.desc;
    });
    check('strutture: misure, costi e valori di catalogo sono validi', bad.length === 0, bad);
    const byCat = (cat: string) => keys.filter((k) => BUILDINGS[k].category === cat).length;
    check('strutture: il catalogo copre tutte le categorie',
      byCat('power') >= 6 && byCat('water') >= 2 && byCat('utility') >= 3 && byCat('transport') >= 4 &&
      byCat('civic') >= 9 && byCat('gift') >= 3,
      [byCat('power'), byCat('water'), byCat('utility'), byCat('transport'), byCat('civic'), byCat('gift')]);
    // catalogo ×10 (piano catalogo edifici): 51 famiglie × (1 + 10 stili) = 561 tipi
    const famKeys = BASE_BUILDING_KEYS.filter((k) => !!BUILDINGS[k]);
    const styleKeys = keys.filter((k) => /_(10|[1-9])$/.test(k));
    const stCodes = styleKeys.map((k) => BUILDING_CODE[k]);
    // piano nuove strutture: 83 famiglie (51 + 32 nuove) × (1 + 10 stili) = 913 tipi, codici 110..939
    const pz = ['piazza_small', 'piazza_obelisk', 'piazza_fountain', 'piazza_market', 'plaza_belvedere', 'plaza_amphitheater', 'plaza_garden', 'plaza_orchard', 'plaza_skate'];
    const cf = Object.entries(COVER_EXTRA);
    {
      const wc = new City('regione-test', 11, 12);
      wc.funds = 500000;
      for (let r = 120; r < 127; r++) for (let cc = 120; cc < 127; cc++) {
        wc.terrain.tiles[r * MAP_W + cc] = T.GRASS;
        wc.terrain.height[r * MAP_W + cc] = 0.2;
      }
      const hRes2 = wc.apply([{ type: 'build', key: 'hydro', row: 121, col: 121 }]);
      const lRes2 = wc.apply([{ type: 'build', key: 'lighthouse', row: 121, col: 122 }]);
      check('posa: idroelettrico vuole il fiume o il lago, faro vuole la costa; niente acqua dolce sui campi',
        !hRes2.changed && /fresh water|river|lake/i.test(hRes2.message ?? '') &&
        !lRes2.changed && /coast/i.test(lRes2.message ?? '') && BUILDINGS.hydro.size === 3 && BUILDINGS.lighthouse.size === 1,
        [hRes2.changed, hRes2.message, lRes2.changed, lRes2.message]);
    }
    check('rifiuti: il biogas è una centrale che brucia i rifiuti (potenza positiva, vita 45)',
      BUILDINGS.biogas.power > 0 && BUILDINGS.biogas.category === 'power' &&
      BUILDINGS.biogas_7.power > BUILDINGS.biogas.power,
      [BUILDINGS.biogas.power, BUILDINGS.biogas_7.power]);
    check('monumenti nuovi: faro, castello, torre dell\'orologio, giostra e monumento danno aura e valore con peso',
      monumentUnits('castle') === 1 && monumentUnits('lighthouse') === 0.5 && monumentUnits('monument_7') === 0.5 &&
      monumentUnits('coal') === 0 && Object.values(MONUMENT_UNITS).every((w) => w > 0 && w <= 1),
      [monumentUnits('castle'), monumentUnits('lighthouse')]);
    check('trasporti nuovi: terminal dei bus e stazione di transito contano nel transito pubblico',
      transitUnits('busstop') === 1 && transitUnits('bus_terminal') === 1.5 && transitUnits('bus_terminal_4') === 1.5 &&
      transitUnits('monorail_station') === 1 && transitUnits('subway') === 1 && transitUnits('coal') === 0 && transitUnits('rail_freight') === 0,
      [transitUnits('bus_terminal'), transitUnits('monorail_station')]);
    check('servizi nuovi: clinica, accademia, ricerca, cinema, auditorium e centro civico aggiungono copertura con peso',
      cf.length === 8 && cf.every(([, list]) => list.every(([k, w]) => k in BUILDINGS && w > 0 && w <= 1)) &&
      COVER_EXTRA.hospital.some(([k]) => k === 'clinic') && COVER_EXTRA.university.some(([k]) => k === 'research_center') &&
      COVER_EXTRA.theater.some(([k]) => k === 'cinema'),
      [cf.length]);
    check('piazze: peso di aura e valore per famiglia (piazza 1, nuove 0,5..1,3, stili compresi)',
      plazaUnits('plaza') === 1 && plazaUnits('plaza_7') === 1 && plazaUnits('coal') === 0 &&
      pz.every((k) => plazaUnits(k) > 0 && plazaUnits(k + '_5') === plazaUnits(k) && plazaUnits(k) <= 1.3),
      pz.map((k) => plazaUnits(k)));
    check('catalogo ×10: 913 tipi (83 famiglie e 10 stili l\'una), codici 110..939 e architetto dal 1000',
      keys.length === 913 && famKeys.length === 83 && styleKeys.length === 830 && STYLE_IDS.length === 10 &&
      new Set(stCodes).size === 830 && stCodes.every((c) => c >= STYLE_CODE_BASE && c < STYLE_CODE_BASE + 830) &&
      BUILDING_CODE.coal === 7 && BUILDING_CODE.police === 13 && BUILDING_CODE.sports_park === 72 &&
      BUILDING_CODE.police_1 === STYLE_CODE_BASE + BASE_BUILDING_KEYS.indexOf('police') * 10 &&
      CUSTOM_CODE_BASE === 1000 && keys.every((k) => famKeys.includes(baseKeyOf(k) as never)),
      [keys.length, famKeys.length, styleKeys.length, stCodes[0], CUSTOM_CODE_BASE]);
    check('catalogo ×10: ogni stile ha numeri e anno propri (costo, capacità, inquinamento, anno)',
      BUILDINGS.police_10.cost > BUILDINGS.police.cost && BUILDINGS.police_10.capacity! > BUILDINGS.police.capacity! &&
      BUILDINGS.police_1.cost < BUILDINGS.police.cost && BUILDINGS.police_1.capacity! < BUILDINGS.police.capacity! &&
      BUILDINGS.coal_10.power > BUILDINGS.coal.power && BUILDINGS.coal_1.power < BUILDINGS.coal.power &&
      BUILDINGS.coal_10.pollution < BUILDINGS.coal_1.pollution && BUILDINGS.school_8.pollution <= BUILDINGS.school.pollution &&
      (inventionYear('police_1') ?? 0) > 1900 && (inventionYear('police_10') ?? 0) > (inventionYear('police_1') ?? 0) &&
      BUILDINGS.police_10.label.includes('Future') && BUILDINGS.police_10.desc.length > BUILDINGS.police.desc.length &&
      baseKeyOf('police_7') === 'police' && styleOf('police_7') === 7 && styleOf('police') === 0 &&
      splitStyleKey('small_park_3')?.base === 'small_park' && splitStyleKey('small_park_3')?.style === 3 &&
      splitStyleKey('subway_rail')?.base === 'subway_rail' && splitStyleKey('nope_3') === null,
      [BUILDINGS.police_1.capacity, BUILDINGS.police_10.capacity, BUILDINGS.coal_1.pollution, inventionYear('police_10')]);
    // uno stile d'epoca si piazza, conta come la famiglia e rispetta l'anno
    const stc = new City('regione-test', 28, 9);
    stc.funds = 500000;
    const SA = findBuildable(stc, 10, 10);
    const sp1 = stc.canPlaceBuilding('police_10', SA.r, SA.c);
    const sb1 = stc.apply([{ type: 'build', key: 'police_10', row: SA.r, col: SA.c }]);
    stc.simulate([], []);
    const stb = stc.findBuildings('police')[0];
    const sq = stc.queryDetails(SA.r, SA.c);
    const early = new City('regione-test', 28, 10, undefined, undefined, 1, 1, { startYear: 1900 });
    early.funds = 500000;
    const EA = findBuildable(early, 10, 10);
    const ep = early.canPlaceBuilding('police_3', EA.r, EA.c);
    check('catalogo ×10: uno stile d\'epoca si piazza, conta come la famiglia e rispetta l\'anno',
      sp1.ok && sb1.changed && sb1.cost === BUILDINGS.police_10.cost && !!stb && stb.key === 'police_10' &&
      stc.countBuildings('police') === 1 && stc.findBuildings('police').length === 1 &&
      !!sq.building && sq.building.label === 'Future Police Station' &&
      !ep.ok && ep.message === 'Not invented yet (available in 1936)',
      [sp1, sb1, stb?.key, sq.building?.label, ep]);
    // uno stile conta anche nei rifiuti: l'inceneritore d'epoca brucia come la famiglia
    {
      const gc = new City('stile-rifiuti', 0, 0);
      gc.funds = 1000000;
      for (let r = 20; r < 140; r++) for (let c2 = 20; c2 < 140; c2++) {
        gc.terrain.tiles[r * MAP_W + c2] = T.GRASS;
        gc.terrain.height[r * MAP_W + c2] = 0.2;
      }
      const hops: Op[] = [];
      for (let c2 = 41; c2 <= 70; c2++) hops.push({ type: 'road', row: 60, col: c2 });
      for (let c2 = 41; c2 <= 60; c2++) hops.push({ type: 'zone', zone: 'r', density: 0, row: 61, col: c2 });
      hops.push({ type: 'coal', row: 50, col: 45 }, { type: 'water', row: 50, col: 52 });
      hops.push({ type: 'incinerator_5', row: 57, col: 40 });
      gc.apply(hops);
      for (let d = 0; d < 60; d++) {
        gc.simulate([], []);
        gc.settleDay();
        for (const dlg of [...gc.dialogs]) gc.resolveDialog(dlg, false);
      }
      check('catalogo ×10: l\'inceneritore d\'epoca brucia i rifiuti come la famiglia',
        gc.findBuildings('incinerator').length === 1 && gc.countBuildings('incinerator') === 1 &&
        gc.stats.garbage === 0 && gc.stats.population > 0,
        [gc.findBuildings('incinerator').length, gc.stats.garbage, gc.stats.population]);
    }
    const B = BUILDINGS;
    check('strutture: costi e benefici delle centrali sono coerenti',
      B.coal.cost < B.gas.cost && B.gas.cost < B.nuclear.cost && B.nuclear.cost < B.fusion.cost &&
      B.wind.cost < B.solar.cost && B.solar.cost < B.nuclear.cost &&
      B.wind.power < B.solar.power && B.solar.power < B.gas.power && B.gas.power < B.oil.power &&
      B.oil.power < B.coal.power && B.coal.power < B.nuclear.power && B.nuclear.power < B.fusion.power &&
      B.coal.pollution > B.oil.pollution && B.oil.pollution > B.gas.pollution &&
      B.gas.pollution > B.nuclear.pollution && B.nuclear.pollution > B.wind.pollution &&
      B.wind.pollution === 0 && B.solar.pollution === 0 && B.fusion.pollution === 0);
    check('strutture: acqua, servizi e trasporti hanno costi e benefici coerenti',
      B.pump.power < 0 && B.water.power === 0 && B.pump.water > B.water.water && B.pump.cost > B.water.cost &&
      B.police.cost === B.fire.cost && B.hospital.cost > B.school.cost && B.school.cost > B.police.cost &&
      B.airport.cost > B.seaport.cost && B.seaport.cost > B.subway.cost && B.subway.cost > B.rail.cost &&
      B.airport.jobs! > B.seaport.jobs! && B.seaport.jobs! > B.rail.jobs! &&
      keys.filter((k) => B[k].landmark).length >= 4 && keys.filter((k) => B[k].radius > 0).length >= 15);
    // domanda: aeroporto e porto aiutano commercio e industria, la stazione porta pendolari
    const U = new City('regione-test', 11, 14);
    U.funds = 500000;
    U.simulate([], []);
    const baseRci: [number, number, number] = [U.rci[0], U.rci[1], U.rci[2]];
    const baseExp = U.stats.expenses;
    const BA = findBuildable(U, 12, 12);
    const ap = U.apply([{ type: 'airport', row: BA.r, col: BA.c }]);
    U.simulate([], []);
    check('strutture: l\'aeroporto alza la domanda commerciale',
      ap.changed && U.rci[1] > baseRci[1], [baseRci, U.rci]);
    const UP = new City('regione-test', 11, 14);
    UP.funds = 500000;
    const BP = findBuildable(UP, 12, 12);
    const pk = UP.apply([{ type: 'park', row: BP.r, col: BP.c }]);
    UP.simulate([], []);
    check('strutture: la manutenzione del parco entra nelle spese',
      pk.changed && UP.stats.expenses > baseExp, [baseExp, UP.stats.expenses]);
    const R = new City('regione-test', 11, 14);
    R.funds = 500000;
    const BR = findBuildable(R, 12, 12);
    const rs = R.apply([{ type: 'rail', row: BR.r, col: BR.c }]);
    R.simulate([], []);
    check('strutture: la stazione ferroviaria porta pendolari e alza la domanda residenziale',
      rs.changed && R.stats.jobs > 0 && R.rci[0] > baseRci[0], [baseRci, R.rci, R.stats.jobs]);
    // porto e stazione di pompaggio: servono vicino all'acqua e consumano energia
    const findSpot = (ci: City, n: number, needWater: boolean) => {
      for (let r = 12; r < MAP_H - n - 12; r += 2) for (let c = 12; c < MAP_W - n - 12; c += 2) {
        let ok = true;
        for (let dy = 0; dy < n && ok; dy++) for (let dx = 0; dx < n; dx++) {
          const i = (r + dy) * MAP_W + c + dx;
          if (!ci.isBuildable(r + dy, c + dx) || ci.types[i] !== 0) { ok = false; break; }
        }
        if (!ok) continue;
        if (!needWater) return { r, c };
        let water = false;
        for (let dy = -2; dy < n + 2 && !water; dy++) for (let dx = -2; dx < n + 2; dx++) {
          const rr = r + dy, cc = c + dx;
          if (rr < 0 || cc < 0 || rr >= MAP_H || cc >= MAP_W) continue;
          const tt = ci.terrain.tiles[rr * MAP_W + cc];
          if (tt === T.WATER || tt === T.RIVER) water = true;
        }
        if (water) return { r, c };
      }
      return null;
    };
    let coast: { city: City; sx: number; sy: number; r: number; c: number } | null = null;
    for (let sx = 0; sx < 4 && !coast; sx++) {
      for (let sy = 0; sy < 4 && !coast; sy++) {
        const ci = new City('regione-test', sx, sy);
        ci.funds = 500000;
        const spot = findSpot(ci, 3, true);
        if (spot) coast = { city: ci, sx, sy, r: spot.r, c: spot.c };
      }
    }
    check('strutture: trovata una costa per porto e stazione di pompaggio', !!coast);
    if (coast) {
      const C2 = coast.city;
      const base = C2.stats.power.demand;
      const sp = C2.apply([{ type: 'seaport', row: coast.r, col: coast.c }]);
      const pumpSpot = findSpot(C2, 2, true);
      const pp = pumpSpot ? C2.apply([{ type: 'pump', row: pumpSpot.r, col: pumpSpot.c }]) : { changed: false };
      C2.simulate([], []);
      check('strutture: porto e stazione di pompaggio consumano energia',
        sp.changed && pp.changed && !!pumpSpot && C2.stats.power.demand >= base + 20 + 25,
        [base, C2.stats.power.demand, sp, pp, pumpSpot]);
      const ctl = new City('regione-test', coast.sx, coast.sy);
      ctl.funds = 500000;
      ctl.simulate([], []);
      check('strutture: il porto alza la domanda industriale',
        sp.changed && C2.rci[2] > ctl.rci[2], [ctl.rci, C2.rci]);
    }
  }

  // ------------------------------------------- regione più grande e lotti di città
  {
    check('regione: 64×64 settori (4.096 città)',
      REGION_SECTORS === 64 && SECTOR_W === 256 && SECTOR_H === 256,
      [REGION_SECTORS, SECTOR_W, SECTOR_H]);
    const rivers = regionRiverPaths('regione-test', 32);
    check('regione: i fiumi regionali coprono tutta la nuova regione',
      rivers.length === 2 && rivers.every((p) => p.length === 33 && p.every((q) => q.x >= 0 && q.x <= 1 && q.y >= 0 && q.y <= 1)),
      rivers.map((p) => p.length));
    const farKind = sectorTerrainKind('regione-test', 30, 30);
    check('regione: il terreno è definito anche nei settori lontani',
      Number.isInteger(farKind) && farKind >= 0 && farKind <= 10, farKind);

    // lotto rettangolare 2x1 (512x256 tile)
    const big = new City('regione-test', 20, 20, undefined, undefined, 2, 1);
    big.funds = 500000;
    check('lotti: città rettangolare 2×1 di 512×256 tile',
      big.plotW === 2 && big.plotH === 1 && big.w === 512 && big.h === 256 &&
      big.terrain.tiles.length === 512 * 256 && big.types.length === 512 * 256 &&
      MAP_W === 512 && MAP_H === 256 && TILE === 512 * 256,
      [big.plotW, big.plotH, big.w, big.h, MAP_W, MAP_H]);
    // il terreno del lotto cuce i due settori vicini
    const partA = previewTerrainDetail('regione-test', 20, 20, 16);
    const partB = previewTerrainDetail('regione-test', 21, 20, 16);
    const hA = sectorTerrainKind('regione-test', 20, 20);
    const hB = sectorTerrainKind('regione-test', 21, 20);
    check('lotti: il terreno del lotto unisce i settori accanto',
      partA.tiles.length === 16 * 16 && partB.tiles.length === 16 * 16 &&
      hA >= 0 && hB >= 0 && big.terrain.tiles[10 * 512 + 300] !== undefined,
      [hA, hB]);
    // si può costruire anche nella metà destra del lotto (colonna 300)
    const ops: Op[] = [
      { type: 'road', row: 120, col: 280 },
      { type: 'road', row: 120, col: 300 },
      { type: 'zone', zone: 'r', row: 119, col: 300 },
    ];
    const br = big.apply([{ type: 'road', row: 120, col: 290 }, { type: 'road', row: 120, col: 300 }]);
    check('lotti: si costruisce anche oltre il primo settore del lotto',
      br.changed && big.types[120 * 512 + 300] === CODE.road && big.types[120 * 512 + 290] === CODE.road,
      [br, big.types[120 * 512 + 300]]);
    void ops;
    // anteprima dell'impronta nel lotto grande: l'origine è il tile del cursore
    const planBig = big.canPlaceBuilding('park', 121, 281);
    check('lotti: l\'anteprima dell\'impronta nel lotto grande usa il tile del cursore',
      planBig.size === 2 && planBig.origin.row === 121 && planBig.origin.col === 281 &&
      (planBig.ok || planBig.message === 'You cannot build on water' || planBig.message === 'Rock cannot be built on' || planBig.message === 'Needs empty tiles'),
      planBig);
    // salvataggio e ricarica del lotto rettangolare (codec v6 con dimensioni)
    big.apply([{ type: 'pipe', row: 120, col: 300 }, { type: 'wire', row: 121, col: 300 }, { type: 'road', row: 200, col: 400 }]);
    const savedBytes = await encodeCitySave(big);
    const reloaded = await decodeCitySave(big.seed, big.sx, big.sy, savedBytes);
    check('lotti: il lotto rettangolare si salva e si ricarica con le sue dimensioni',
      reloaded.plotW === 2 && reloaded.plotH === 1 && reloaded.w === 512 && reloaded.h === 256 &&
      reloaded.types[120 * 512 + 300] === CODE.road && reloaded.pipes[120 * 512 + 300] === 1 &&
      reloaded.wires[121 * 512 + 300] === 1 && reloaded.types[200 * 512 + 400] === CODE.road,
      [reloaded.plotW, reloaded.plotH, reloaded.w, reloaded.h]);
    // rotazione della vista su una mappa rettangolare: le coordinate tornano
    let rotOk = true;
    for (const [rr, cc] of [[0, 0], [5, 400], [255, 511], [200, 300]]) {
      for (let rot = 0; rot < 4; rot++) {
        const [R, C] = rotateTile(rot, rr, cc);
        const [br2, bc2] = unrotateTile(rot, R, C);
        const rows = rot % 2 === 0 ? 256 : 512;
        const cols = rot % 2 === 0 ? 512 : 256;
        if (br2 !== rr || bc2 !== cc || R < 0 || C < 0 || R >= rows || C >= cols) rotOk = false;
      }
    }
    check('lotti: la rotazione della vista funziona anche su mappe rettangolari', rotOk);
    // città standard: il costruttore riporta le dimensioni a 256×256
    const standard = new City('regione-test', 21, 21);
    check('lotti: una città standard torna 256×256', standard.w === 256 && standard.h === 256 && MAP_W === 256 && MAP_H === 256);
  }

  // ------------------------------------------- le zone crescono fino a 3 tile dalla strada
  {
    const gz = new City('regione-test', 12, 13);
    gz.funds = 500000;
    const A = findBuildable(gz, 18, 18);
    const rr = A.r + 10;
    const ops: Op[] = [];
    for (let x = A.c + 2; x < A.c + 12; x++) ops.push({ type: 'road', row: rr, col: x });
    gz.apply(ops);
    const zops: Op[] = [];
    for (let dy = 1; dy <= 4; dy++) for (let x = A.c + 2; x < A.c + 12; x++) zops.push({ type: 'zone', zone: 'r', row: rr - dy, col: x });
    gz.apply(zops);
    gz.apply([{ type: 'coal', row: A.r, col: A.c + 2 }, { type: 'water', row: A.r, col: A.c + 11 }]);
    const nets: Op[] = [];
    for (let dy = 0; dy <= 14; dy++) for (let dx = 0; dx <= 14; dx++) {
      if (A.r + dy !== rr) nets.push({ type: 'wire', row: A.r + dy, col: A.c + dx });
      nets.push({ type: 'pipe', row: A.r + dy, col: A.c + dx });
    }
    gz.apply(nets);
    for (let d = 0; d < 50; d++) gz.simulate([], []);
    const lvl = (dy: number) => gz.levelOf((rr - dy) * MAP_W + A.c + 6);
    check('zone: crescono anche le file dietro la strada (fino a 3 tile)',
      [1, 2, 3].every((dy) => lvl(dy) > 0) && lvl(4) === 0,
      [1, 2, 3, 4].map(lvl));
    const layers = gz.siteLayers();
    check('zone: la strada è collegata anche alle file interne',
      layers.roads[rr * MAP_W + A.c + 6] === 1 && layers.roadNode(rr * MAP_W + A.c + 6));
  }

  // ------------------------------------------- grafico dell'andamento della popolazione
  {
    const hc = new City('regione-test', 13, 14);
    hc.funds = 500000;
    const H0 = findBuildable(hc, 10, 10);
    hc.apply([
      { type: 'road', row: H0.r + 5, col: H0.c + 2 }, { type: 'road', row: H0.r + 5, col: H0.c + 3 },
      { type: 'zone', zone: 'r', row: H0.r + 4, col: H0.c + 2 }, { type: 'zone', zone: 'r', row: H0.r + 4, col: H0.c + 3 },
    ]);
    for (let d = 0; d < 6; d++) hc.simulate([], []);
    const hist = hc.stats.history;
    check('popolazione: lo storico giornaliero cresce e resta negli ultimi 48 giorni',
      hist.length >= 6 && hist.length <= 48 && hist[hist.length - 1] === hc.stats.population && hist.every((v) => v >= 0),
      hist);
    const st = stateOf(hc);
    check('popolazione: lo storico entra nel salvataggio', !!st.stats && st.stats.history.length === hist.length);
    const cp = new City('regione-test', 13, 14);
    applyState(cp, JSON.parse(JSON.stringify(st)));
    check('popolazione: lo storico si rilegge dopo il salvataggio', cp.stats.history.length === hist.length);
  }

  // ------------------------------------------- elettricità: non sulla strada
  {
    const ec = new City('regione-test', 13, 15);
    ec.funds = 100000;
    const E0 = findBuildable(ec, 10, 10);
    ec.apply([{ type: 'road', row: E0.r + 5, col: E0.c + 2 }, { type: 'road', row: E0.r + 5, col: E0.c + 3 }]);
    const wireOnRoad = ec.apply([{ type: 'wire', row: E0.r + 5, col: E0.c + 2 }]);
    const wireNext = ec.apply([{ type: 'wire', row: E0.r + 4, col: E0.c + 2 }]);
    check('elettricità: vietata sulla strada, ammessa accanto',
      !wireOnRoad.changed && wireOnRoad.message === 'Power lines cannot be on roads' &&
      wireNext.changed && ec.wires[(E0.r + 4) * MAP_W + E0.c + 2] === 1 &&
      ec.wires[(E0.r + 5) * MAP_W + E0.c + 2] === 0,
      [wireOnRoad, wireNext]);
    // un vecchio salvataggio con elettricità sulla strada viene ripulito al caricamento
    const oldWires = ec.wires.slice();
    oldWires[(E0.r + 5) * MAP_W + E0.c + 2] = 1;
    const enc = encodeCity(ec.types, ec.levA, ec.levB, ec.levR, ec.levC, undefined, ec.terrain, ec.pipes, oldWires, ec.w, ec.h);
    const saved = await decodeCitySave(ec.seed, ec.sx, ec.sy, await deflate(enc));
    check('elettricità: al caricamento i pali sulla strada vengono tolti',
      saved.wires[(E0.r + 5) * MAP_W + E0.c + 2] === 0 && saved.wires[(E0.r + 4) * MAP_W + E0.c + 2] === 1 &&
      saved.types[(E0.r + 5) * MAP_W + E0.c + 2] === CODE.road);
  }

  // ------------------------------------------- lotti già disegnati della regione e randomizzazione
  {
    const lotsA = regionLots('region-lots-test-a');
    const lotsA2 = regionLots('region-lots-test-a');
    const lotsB = regionLots('region-lots-test-b');
    let area = 0;
    const cells = new Set<string>();
    let overlap = false;
    for (const l of lotsA) {
      area += l.w * l.h;
      for (let y = l.y; y < l.y + l.h; y++) for (let x = l.x; x < l.x + l.w; x++) {
        const k = `${x},${y}`;
        if (cells.has(k)) overlap = true;
        cells.add(k);
      }
    }
    check('regione: i lotti coprono tutto 64×64 senza sovrapposizioni',
      area === REGION_SECTORS * REGION_SECTORS && cells.size === REGION_SECTORS * REGION_SECTORS && !overlap && lotsA.length > 50,
      [area, cells.size, lotsA.length]);
    check('regione: i lotti sono deterministici per lo stesso seed',
      JSON.stringify(lotsA) === JSON.stringify(lotsA2));
    check('regione: seed diversi danno lotti diversi', JSON.stringify(lotsA) !== JSON.stringify(lotsB));
    const many = [...Array(6)].flatMap((_, i) => regionLots(`seed-vari-${i}`));
    check('regione: lotti piccoli, grandi, quadrati e rettangolari',
      many.some((l) => l.w === 1 && l.h === 1) && many.some((l) => l.w * l.h > 1) &&
      many.some((l) => l.w === l.h && l.w > 1) && many.some((l) => l.w !== l.h) &&
      many.some((l) => l.w * l.h >= 4),
      many.slice(0, 6));
    // randomizzazione del terreno: nuovi seed a 64 bit cambiano il clima
    const seedNewA = 'a1b2c3d4e5f60718';
    const seedNewB = '0f1e2d3c4b5a6978';
    const pa = previewTerrainDetail(seedNewA, 4, 4, 16).tiles;
    const pb = previewTerrainDetail(seedNewB, 4, 4, 16).tiles;
    let wetA = 0, wetB = 0, diff = 0;
    for (let i = 0; i < pa.length; i++) {
      if (pa[i] === T.WATER || pa[i] === T.RIVER) wetA++;
      if (pb[i] === T.WATER || pb[i] === T.RIVER) wetB++;
      if (pa[i] !== pb[i]) diff++;
    }
    check('regione: seed nuovi diversi randomizzano il terreno',
      wetA !== wetB || diff > 0, [wetA, wetB, diff]);
    const oldTerrain = previewTerrainDetail('regione-test', 3, 3, 8).tiles;
    check('regione: il terreno è deterministico per lo stesso seed',
      oldTerrain.every((v, i) => v === previewTerrainDetail('regione-test', 3, 3, 8).tiles[i]));
    // lotti più grandi (3×2 = 768×512) supportati dal motore
    const big4 = new City('regione-test', 22, 22, undefined, undefined, 3, 2);
    check('lotti: città 3×2 da 768×512 tile',
      big4.plotW === 3 && big4.plotH === 2 && big4.w === 768 && big4.h === 512 &&
      big4.terrain.tiles.length === 768 * 512 && big4.types.length === 768 * 512,
      [big4.plotW, big4.plotH, big4.w, big4.h]);
    const std = new City('regione-test', 22, 22);
    check('lotti: si torna alla mappa standard dopo il lotto grande', std.w === 256 && std.h === 256);

    // ------------------------------------------- wizard della regione (stile SimCity 3000)
    const wizBase = '0123456789abcdef';
    const wizSeed = encodeRegionSeed(wizBase, { relief: 0.9, water: 0.1, river: 0.8, trees: 0.95, snow: 0.9 });
    const wizOpts = regionOptions(wizSeed);
    check('regione: il wizard codifica le opzioni nel seed',
      wizSeed.startsWith(`${wizBase}-`) && wizOpts !== null &&
      Math.abs(wizOpts.relief - 0.9) < 0.02 && Math.abs(wizOpts.water - 0.1) < 0.02 &&
      Math.abs(wizOpts.river - 0.8) < 0.02 && Math.abs(wizOpts.trees - 0.95) < 0.02 &&
      Math.abs(wizOpts.snow - 0.9) < 0.02 && regionOptions(wizBase) === null,
      wizSeed);
    // le opzioni del wizard cambiano il terreno: più acqua, più alberi, più rilievo, fiume largo, neve
    const countPreview = (seed: string, kind: number) => {
      let n = 0;
      let sumH = 0;
      for (let sy = 0; sy < 8; sy++) {
        for (let sx = 0; sx < 8; sx++) {
          const p = previewTerrainDetail(seed, sx * 8 + 1, sy * 8 + 1, 8);
          for (let i = 0; i < p.tiles.length; i++) {
            if (p.tiles[i] === kind) n++;
            if (p.tiles[i] !== T.WATER && p.tiles[i] !== T.RIVER) sumH += p.height[i];
          }
        }
      }
      return { n, sumH };
    };
    const dry = countPreview(encodeRegionSeed(wizBase, { ...DEFAULT_REGION_OPTIONS, water: 0.05 }), T.WATER);
    const wet = countPreview(encodeRegionSeed(wizBase, { ...DEFAULT_REGION_OPTIONS, water: 0.95 }), T.WATER);
    check('regione: il wizard regola la quantità di acqua', wet.n > dry.n * 1.5 && wet.n > 0, [dry.n, wet.n]);
    const flat = countPreview(encodeRegionSeed(wizBase, { ...DEFAULT_REGION_OPTIONS, relief: 0.05 }), T.WATER);
    const mountains = countPreview(encodeRegionSeed(wizBase, { ...DEFAULT_REGION_OPTIONS, relief: 0.95 }), T.WATER);
    check('regione: il wizard regola il rilievo', mountains.sumH > flat.sumH * 1.4, [flat.sumH, mountains.sumH]);
    const bare = countPreview(encodeRegionSeed(wizBase, { ...DEFAULT_REGION_OPTIONS, trees: 0.05 }), T.FOREST);
    const wooded = countPreview(encodeRegionSeed(wizBase, { ...DEFAULT_REGION_OPTIONS, trees: 0.95 }), T.FOREST);
    check('regione: il wizard regola gli alberi', wooded.n > bare.n * 1.5 && wooded.n > 0, [bare.n, wooded.n]);
    const noRiver = countPreview(encodeRegionSeed(wizBase, { ...DEFAULT_REGION_OPTIONS, river: 0 }), T.RIVER);
    const wideRiver = countPreview(encodeRegionSeed(wizBase, { ...DEFAULT_REGION_OPTIONS, river: 1 }), T.RIVER);
    check('regione: il wizard regola il fiume', noRiver.n === 0 && wideRiver.n > noRiver.n, [noRiver.n, wideRiver.n]);
    const noSnow = countPreview(encodeRegionSeed(wizBase, { ...DEFAULT_REGION_OPTIONS, relief: 0.95, snow: 0 }), T.SNOW);
    const snowy = countPreview(encodeRegionSeed(wizBase, { ...DEFAULT_REGION_OPTIONS, relief: 0.95, snow: 1 }), T.SNOW);
    check('regione: il wizard regola la neve', snowy.n > noSnow.n && snowy.n > 0, [noSnow.n, snowy.n]);
    const noSea = countPreview(encodeRegionSeed(wizBase, { ...DEFAULT_REGION_OPTIONS, sea: 0 }), T.WATER);
    const withSea = countPreview(encodeRegionSeed(wizBase, { ...DEFAULT_REGION_OPTIONS, sea: 0.9 }), T.WATER);
    check('regione: il wizard regola il mare (costa a est/sud)', withSea.n > noSea.n * 1.3 && withSea.n > 0, [noSea.n, withSea.n]);
    const coastOpts = regionOptions(encodeRegionSeed(wizBase, { ...DEFAULT_REGION_OPTIONS, sea: 0.9 }));
    check('regione: il mare è codificato nel seed', coastOpts !== null && Math.abs(coastOpts.sea - 0.9) < 0.02, coastOpts);
    check('regione: i preset del wizard sono validi',
      REGION_PRESETS.length >= 6 && REGION_PRESETS.every((p) =>
        ['relief', 'water', 'river', 'trees', 'snow', 'sea'].every((k) => {
          const v = p.options[k as keyof typeof p.options];
          return typeof v === 'number' && v >= 0 && v <= 1;
        })));

    // -------------------------------------- rotte regionali: autostrade dritte
    const routes = regionRoutes('regione-test', 64);
    check('regione: due autostrade orizzontali e due verticali, dritte con angoli ad arco',
      routes.highways.length === 4 &&
      routes.highways.every((p) => p.length >= 4) &&
      routes.highways.every((p) => p.every((q) => q.x >= 0 && q.x <= 1 && q.y >= 0 && q.y <= 1)) &&
      routes.highways.every((p, k) => {
        // ogni tratto è orizzontale o verticale: niente scalini diagonali
        let horiz = 0, vert = 0;
        for (let i = 1; i < p.length; i++) {
          const dx = Math.abs(p[i].x - p[i - 1].x);
          const dy = Math.abs(p[i].y - p[i - 1].y);
          if (dx > 1e-9 && dy > 1e-9) return false;
          if (dx > 1e-9) horiz++;
          if (dy > 1e-9) vert++;
        }
        // si entra e si esce dal bordo, con almeno un angolo di 90°
        const along = p.map((q) => (k % 2 === 0 ? q.x : q.y));
        return horiz >= 2 && vert >= 2 && Math.min(...along) === 0 && Math.max(...along) === 1;
      }));
    check('regione: due ferrovie orizzontali e due verticali',
      routes.rails.length === 4 && routes.rails.every((p) => p.length === 65));
    check('regione: autostrade e ferrovie restano dentro il settore (deviazioni, non griglia)',
      routes.highways.concat(routes.rails).every((p) => p.every((q) =>
        q.x >= 0 && q.x <= 1 && q.y >= 0 && q.y <= 1)) &&
      routes.highways.every((p, k) => {
        const row = k % 2 === 0;
        const xs = p.map((q) => (row ? q.y : q.x));
        return Math.max(...xs) - Math.min(...xs) > 0.004 && Math.max(...xs) - Math.min(...xs) < 0.08;
      }));
    // nel settore l'autostrada è una fascia di 3 tile perfettamente dritta
    const straightHw = new City('regione-test', 10, 16);
    let hwCols = 0;
    let hwStraight = true;
    const hwRowsSeen = new Set<number>();
    for (let c = 0; c < MAP_W; c++) {
      const rows: number[] = [];
      for (let r = 0; r < MAP_H; r++) if (straightHw.terrain.tiles[r * MAP_W + c] === T.HIGHWAY) rows.push(r);
      if (!rows.length) continue;
      hwCols++;
      if (rows.length !== 3 || rows[2] - rows[0] !== 2) hwStraight = false;
      for (const r of rows) hwRowsSeen.add(r);
    }
    check('autostrada regionale dritta nel settore: fascia di 3 tile senza scalini',
      hwCols === MAP_W && hwStraight && hwRowsSeen.size === 3, [hwCols, hwStraight, hwRowsSeen.size]);
    // all'angolo (confine di 16 settori) il tratto verticale raccorda e prosegue nel settore vicino
    const turnW = new City('regione-test', 31, 16);
    const turnE = new City('regione-test', 32, 16);
    let turnRows = 0;
    let turnOk = true;
    for (let y = 0; y < MAP_H; y++) {
      if (turnW.terrain.tiles[y * MAP_W + 255] !== T.HIGHWAY) continue;
      turnRows++;
      if (turnE.terrain.tiles[y * MAP_W] !== T.HIGHWAY && turnE.terrain.tiles[y * MAP_W + 1] !== T.HIGHWAY) turnOk = false;
    }
    let turnStraightEast = true;
    let turnEastCols = 0;
    for (let c = 2; c < MAP_W; c++) {
      const rows: number[] = [];
      for (let r = 0; r < MAP_H; r++) if (turnE.terrain.tiles[r * MAP_W + c] === T.HIGHWAY) rows.push(r);
      if (!rows.length) continue;
      turnEastCols++;
      if (rows.length !== 3 || rows[2] - rows[0] !== 2) turnStraightEast = false;
    }
    check('angolo dell\'autostrada regionale: raccordo verticale e poi di nuovo dritta',
      turnRows > 20 && turnOk && turnEastCols > 200 && turnStraightEast, [turnRows, turnOk, turnEastCols, turnStraightEast]);
    check('regione: fiumi e rotte non sono più una linea dritta',
      routes.rivers.every((p) => {
        const vert = Math.abs(p[0].x - p[p.length - 1].x) < 0.01;
        const vals = p.map((q) => (vert ? q.x : q.y));
        return Math.max(...vals) - Math.min(...vals) > 0.01;
      }));
  }

  // ------------------------------------------- bilanciamento e opzioni della città (WP-00)
  {
    const keys = Object.keys(BUILDINGS) as Exclude<BuildingKey, ZoneType>[];
    const balKeys = Object.keys(BALANCE.buildings);
    check('bilancio: ogni edificio del catalogo ha i suoi numeri in BALANCE',
      balKeys.length === keys.length && keys.every((k) => balKeys.includes(k)),
      [keys.length, balKeys.length]);
    const badBal = keys.filter((k) => {
      const b = BALANCE.buildings[k];
      const t = BUILDINGS[k];
      return !(Number.isFinite(b.cost) && b.cost >= 0) || !(Number.isFinite(b.upkeep) && b.upkeep >= 0) ||
        !Number.isFinite(b.power) || !Number.isFinite(b.water) || !(b.pollution >= 0 && b.pollution <= 1) ||
        !(b.radius >= 0) || (b.jobs !== undefined && !(b.jobs >= 0)) || !t.label || !t.desc ||
        t.cost !== b.cost || t.upkeep !== b.upkeep || t.power !== b.power || t.water !== b.water ||
        t.pollution !== b.pollution || t.radius !== b.radius || t.jobs !== b.jobs || t.capacity !== b.capacity ||
        t.year !== b.year;
    });
    check('bilancio: il catalogo legge costi, uscite, raggi, capacità e anni da BALANCE', badBal.length === 0, badBal);
    const plants = Object.entries(BALANCE.plants);
    check('bilancio: le centrali hanno anno di invenzione, vita e produzione coerenti',
      plants.length >= 9 && plants.every(([k, p]) => p.life !== undefined && p.life >= 20 && p.life <= 220 &&
        (p.power > 0 || k === 'tower') && (p.year === undefined || (p.year >= 1900 && p.year <= 2050)) &&
        (k === 'tower' || k === 'fusion_plant' || p.year === INVENTIONS[k as keyof typeof INVENTIONS])) &&
      BALANCE.plants.coal.year === 1900 && BALANCE.plants.gas.year === 1955 && BALANCE.plants.nuclear.year === 1965 &&
      BALANCE.plants.wind.year === 1980 && BALANCE.plants.solar.year === 1990 && BALANCE.plants.fusion.year === 2050,
      plants.map(([k, p]) => [k, p.year, p.life, p.power]));
    check('bilancio: gli anni di invenzione crescono nell\'ordine giusto',
      INVENTIONS.coal <= INVENTIONS.oil && INVENTIONS.oil < INVENTIONS.subway && INVENTIONS.subway < INVENTIONS.airport &&
      INVENTIONS.airport < INVENTIONS.incinerator && INVENTIONS.incinerator < INVENTIONS.gas &&
      INVENTIONS.gas < INVENTIONS.desalination && INVENTIONS.desalination < INVENTIONS.nuclear &&
      INVENTIONS.nuclear < INVENTIONS.recycling && INVENTIONS.recycling < INVENTIONS.wind &&
      INVENTIONS.wind < INVENTIONS.solar && INVENTIONS.solar < INVENTIONS.waste_to_energy &&
      INVENTIONS.waste_to_energy < INVENTIONS.microwave && INVENTIONS.microwave < INVENTIONS.fusion,
      INVENTIONS);
    check('bilancio: servizi, acqua e trasporti hanno raggio, capacità, costo e manutenzione',
      Object.values(BALANCE.services).every((s) => s.radius > 0 && s.cost >= 0 && s.upkeep >= 0) &&
      BALANCE.services.police.capacity === 400 && BALANCE.services.hospital.capacity === 900 &&
      BALANCE.services.university.radius > BALANCE.services.school.radius &&
      BALANCE.utilities.water.water > 0 && BALANCE.utilities.pump.water > BALANCE.utilities.water.water &&
      BALANCE.utilities.incinerator.year === INVENTIONS.incinerator && BALANCE.utilities.recycling.year === INVENTIONS.recycling &&
      BALANCE.transport.subway.year === INVENTIONS.subway && BALANCE.transport.airport.year === INVENTIONS.airport &&
      BALANCE.transport.seaport.jobs! > BALANCE.transport.rail.jobs!);
    const roads = BALANCE.roads;
    check('bilancio: strade, viali e superstrade hanno capacità, costo e manutenzione crescenti',
      roads.street.capacity < roads.road.capacity && roads.road.capacity < roads.avenue.capacity &&
      roads.avenue.capacity < roads.highway.capacity && roads.street.cost < roads.road.cost &&
      roads.road.cost < roads.avenue.cost && roads.avenue.cost < roads.highway.cost &&
      Object.values(roads).every((r) => r.upkeep > 0 && r.wearYears > 0 && r.bridge > r.cost && r.tunnel > r.cost) &&
      ROAD_INFO.street.cost === roads.street.cost && ROAD_INFO.highway.capacity === roads.highway.capacity &&
      ROAD_INFO.railtrack.tunnel === roads.railtrack.tunnel);
    check('bilancio: le zone hanno costo e capacità per livello crescenti',
      BALANCE.zones.cost === 10 && capacityFor('r', 0) === 0 && capacityFor('r', 4) === 240 &&
      capacityFor('c', 3) === 95 && capacityFor('i', 2) === 85 && capacityFor('i', 9) === 210 &&
      capacityFor('r', 2) < capacityFor('r', 3) && capacityFor('c', 3) < capacityFor('c', 4));
    check('bilancio: soglie di RCI, valore del terreno, aura e approvazione sono sensate',
      BALANCE.thresholds.rci.base.r > 0 && BALANCE.thresholds.rci.base.c > 0 && BALANCE.thresholds.rci.min.i < 0 &&
      BALANCE.thresholds.landValue.min === 0 && BALANCE.thresholds.landValue.max === 1 &&
      BALANCE.thresholds.aura.min === 0 && BALANCE.thresholds.aura.max === 1 &&
      BALANCE.thresholds.approval.base > 0 && BALANCE.thresholds.approval.base < 1 &&
      BALANCE.thresholds.rci.tax.r > 0 && BALANCE.finance.tax.base > 0 && BALANCE.finance.knobRange > 0);

    // opzioni della città: valori predefiniti, difficoltà, grafica e invenzioni
    check('opzioni: i valori predefiniti sono normali, anno 3000, grafica classica',
      DEFAULT_CITY_OPTIONS.difficulty === 'normal' && DEFAULT_CITY_OPTIONS.startYear === 3000 &&
      DEFAULT_CITY_OPTIONS.disasters === true && DEFAULT_CITY_OPTIONS.autoBudget === true &&
      DEFAULT_CITY_OPTIONS.look === 'classic' && DEFAULT_CITY_OPTIONS.mayor.length >= MAYOR_MIN &&
      DEFAULT_CITY_OPTIONS.mayor.length <= MAYOR_MAX && YEAR_MIN === 1800 && YEAR_MAX === 3000);
    check('opzioni: le tre difficoltà hanno fondi, domanda, approvazione ed eventi diversi',
      DIFFICULTY_ORDER.length === 3 && DIFFICULTY_INFO.easy.funds === 50000 &&
      DIFFICULTY_INFO.normal.funds === 30000 && DIFFICULTY_INFO.hard.funds === 20000 &&
      DIFFICULTY_INFO.easy.demandMul > DIFFICULTY_INFO.normal.demandMul &&
      DIFFICULTY_INFO.normal.demandMul > DIFFICULTY_INFO.hard.demandMul &&
      DIFFICULTY_INFO.easy.approvalBias > 0 && DIFFICULTY_INFO.hard.approvalBias < 0 &&
      DIFFICULTY_INFO.easy.eventRate < DIFFICULTY_INFO.normal.eventRate &&
      DIFFICULTY_INFO.normal.eventRate < DIFFICULTY_INFO.hard.eventRate &&
      difficultyOf(0) === 'easy' && difficultyOf(1) === 'normal' && difficultyOf(2) === 'hard' &&
      difficultyOf('hard') === 'hard' && difficultyOf('facile', 'easy') === 'easy' && difficultyOf(5, 'hard') === 'hard');
    check('opzioni: ci sono sei grafiche con toni diversi e la classica non cambia i colori',
      LOOK_ORDER.length === 6 && Object.keys(LOOKS).length === 6 &&
      LOOKS.classic.tint.every((v) => v === 0) &&
      new Set(LOOK_ORDER.map((l) => LOOKS[l].tint.join(','))).size === LOOK_ORDER.length &&
      LOOK_ORDER.every((l) => LOOKS[l].label.length > 0 && LOOKS[l].desc.length > 0) &&
      lookOf(0) === 'classic' && lookOf('desert') === 'desert' && lookOf(3) === LOOK_ORDER[3] &&
      lookOf('sconosciuta', 'frost') === 'frost' && lookOf(99, 'golden') === 'golden');
    const parsedBad = [
      parseCityOptions(null), parseCityOptions('tante'), parseCityOptions([]),
      parseCityOptions({ difficulty: 5 }), parseCityOptions({ difficulty: 'facile' }),
      parseCityOptions({ startYear: 1700 }), parseCityOptions({ startYear: 3001 }), parseCityOptions({ startYear: 1950.5 }),
      parseCityOptions({ mayor: '' }), parseCityOptions({ mayor: 'x'.repeat(MAYOR_MAX + 1) }), parseCityOptions({ mayor: 7 }),
      parseCityOptions({ disasters: 'yes' }), parseCityOptions({ autoBudget: 1 }), parseCityOptions({ look: 6 }),
      parseCityOptions({ look: 'neon' }),
    ];
    check('opzioni: i valori fuori regola vengono rifiutati con un messaggio',
      parsedBad.every((p) => !p.ok && (p.error?.length ?? 0) > 0), parsedBad.filter((p) => p.ok));
    const parsed = parseCityOptions({
      mayor: 'Ada Lovelace', difficulty: 2, startYear: 1950, disasters: false, autoBudget: false, look: 3,
    });
    check('opzioni: un corpo valido viene letto per intero (difficoltà e grafica anche per indice)',
      parsed.ok && parsed.options.mayor === 'Ada Lovelace' && parsed.options.difficulty === 'hard' &&
      parsed.options.startYear === 1950 && parsed.options.disasters === false && parsed.options.autoBudget === false &&
      parsed.options.look === LOOK_ORDER[3], parsed);
    const empty = parseCityOptions({});
    check('opzioni: i campi mancanti prendono i valori predefiniti',
      empty.ok && empty.options.mayor === DEFAULT_CITY_OPTIONS.mayor &&
      empty.options.difficulty === 'normal' && empty.options.startYear === 3000 &&
      empty.options.disasters === true && empty.options.autoBudget === true &&
      empty.options.look === 'classic', empty);
    const cleaned = cleanCityOptions({ mayor: '   ', difficulty: 'boh', startYear: 99999, disasters: 'no', look: 77 });
    check('opzioni: la lettura dai salvataggi ripara i valori rotti con la riserva',
      cleaned.mayor === DEFAULT_CITY_OPTIONS.mayor && cleaned.difficulty === 'normal' &&
      cleaned.startYear === YEAR_MAX && cleaned.disasters === true && cleaned.look === 'classic', cleaned);
    check('invenzioni: edifici con anno e edifici sempre disponibili',
      inventionYear('gas') === 1955 && inventionYear('coal') === 1900 && inventionYear('subway') === 1912 &&
      inventionYear('airport') === 1915 && inventionYear('fusion') === 2050 && inventionYear('park') === null &&
      inventionYear('police') === null && inventionYear('desalination') === 1960 && inventionYear('waste_to_energy') === 2000 &&
      inventionYear('microwave') === 2020);

    // nuove città: fondi, anno e opzioni
    const easyCity = new City('regione-test', 0, 0, undefined, undefined, 1, 1, { difficulty: 'easy' });
    const hardCity = new City('regione-test', 0, 0, undefined, undefined, 1, 1, { difficulty: 'hard' });
    const oldCity = new City('regione-test', 0, 0, undefined, undefined, 1, 1, { startYear: 1950, mayor: 'Grace Hopper', look: 'frost' });
    easyCity.simulate([], []);
    hardCity.simulate([], []);
    check('città: la difficoltà decide fondi, domanda e approvazione',
      easyCity.funds === 50000 && hardCity.funds === 20000 && oldCity.funds === 30000 &&
      easyCity.options.difficulty === 'easy' && hardCity.options.difficulty === 'hard' &&
      easyCity.stats.approval > hardCity.stats.approval && easyCity.rci[0] > hardCity.rci[0] &&
      easyCity.stats.income === hardCity.stats.income,
      [easyCity.funds, hardCity.funds, easyCity.stats.approval, hardCity.stats.approval, easyCity.rci[0], hardCity.rci[0]]);
    check('città: nome del sindaco, anno iniziale e grafica si applicano subito',
      oldCity.year === 1950 && oldCity.options.mayor === 'Grace Hopper' && oldCity.options.look === 'frost' &&
      oldCity.stats.date.year === 1950 && new City('regione-test', 0, 0).year === 3000);

    // invenzioni: prima dell'anno non si costruisce
    const early = new City('regione-test', 0, 0, undefined, undefined, 1, 1, { startYear: 1900 });
    early.funds = 200000;
    const sp1900 = findBuildable(early, 12, 12);
    const gasEarly = early.canPlaceBuilding('gas', sp1900.r, sp1900.c);
    const windEarly = early.apply([{ type: 'wind', row: sp1900.r, col: sp1900.c }]);
    const coalEarly = early.apply([{ type: 'coal', row: snap(sp1900.r, 3), col: snap(sp1900.c, 3) }]);
    const coal1900 = BALANCE.plants.coal.year!;
    const late = new City('regione-test', 0, 0, undefined, undefined, 1, 1, { startYear: 2000 });
    late.funds = 200000;
    const sp2000 = findBuildable(late, 12, 12);
    const gasLate = late.apply([{ type: 'gas', row: snap(sp2000.r, 2), col: snap(sp2000.c, 2) }]);
    check('invenzioni: nel 1900 il gas non esiste, nel 2000 sì',
      !gasEarly.ok && gasEarly.message === `Not invented yet (available in ${INVENTIONS.gas})` &&
      coal1900 === 1900 && coalEarly.changed && !windEarly.changed &&
      windEarly.message === `Not invented yet (available in ${INVENTIONS.wind})` &&
      gasLate.changed && late.findBuildings('gas').length === 1,
      [gasEarly, coalEarly, windEarly, gasLate]);
    const y1955 = new City('regione-test', 0, 0, undefined, undefined, 1, 1, { startYear: 1955 });
    y1955.funds = 200000;
    const sp1955 = findBuildable(y1955, 12, 12);
    const beforeYear = y1955.canPlaceBuilding('solar', sp1955.r, sp1955.c);
    const placedEarly = y1955.apply([{ type: 'solar', row: snap(sp1955.r, 3), col: snap(sp1955.c, 3) }]);
    y1955.year = INVENTIONS.solar;
    const afterYear = y1955.canPlaceBuilding('solar', sp1955.r, sp1955.c);
    const placedLate = y1955.apply([{ type: 'solar', row: snap(sp1955.r, 3), col: snap(sp1955.c, 3) }]);
    check('invenzioni: l\'anno della città sblocca l\'edificio (solare 1990)',
      !beforeYear.ok && beforeYear.message === `Not invented yet (available in ${INVENTIONS.solar})` &&
      !placedEarly.changed && afterYear.ok && placedLate.changed && y1955.findBuildings('solar').length === 1 &&
      late.options.startYear === 2000 && late.year === 2000,
      [beforeYear, placedEarly, afterYear, placedLate]);
  }

  // disastri casuali spenti con l'opzione "Disasters"
  {
    const runCity = (disasters: boolean, days: number) => {
      const c = new City('regione-test', 0, 0, undefined, undefined, 1, 1, { disasters });
      c.funds = 100000;
      const found: string[] = [];
      for (let d = 0; d < days; d++) {
        c.simulate([], []);
        c.settleDay();
        if (d % 4 === 3) {
          c.month = (c.month + 1) % 12;
          if (c.month === 0) c.year++;
        }
        for (const k of [...c.dialogs]) {
          if (k.startsWith('disaster_')) found.push(k);
          c.resolveDialog(k, false);
        }
      }
      return { c, found };
    };
    const on = runCity(true, 1500);
    const off = runCity(false, 1500);
    check('disastri: con l\'opzione attiva arriva un disastro casuale',
      on.found.length > 0 && on.found.every((k) => k.startsWith('disaster_')), on.found);
    check('disastri: con l\'opzione spenta nessun disastro casuale',
      off.found.length === 0 && off.c.activeDisaster === null, off.found);
    // il disastro chiesto a mano (scenario o comando) funziona anche con l'opzione spenta
    const manual = new City('regione-test', 0, 0, undefined, undefined, 1, 1, { disasters: false });
    manual.disaster('disaster_fire');
    check('disastri: quelli avviati a mano restano attivi anche con l\'opzione spenta',
      manual.activeDisaster !== null && manual.activeDisaster.kind === 'disaster_fire');
  }

  // auto budget a fine anno (cap. 19)
  {
    const c = new City('regione-test', 0, 0);
    c.knobs[0] = 42;
    c.knobs[3] = 77;
    const knobsBefore = c.knobs.slice();
    c.funds = 5000;
    const rich = c.endYear();
    c.funds = -250;
    const broke = c.endYear();
    c.options = { ...c.options, autoBudget: false };
    const manualBroke = c.endYear();
    check('auto budget: il bilancio si apre solo se i fondi sono negativi',
      rich.openBudget === false && broke.openBudget === true && manualBroke.openBudget === false &&
      c.knobs.every((v, i) => v === knobsBefore[i]), [rich, broke, manualBroke]);
    c.options = { ...c.options, autoBudget: true };
    c.funds = 0;
    check('auto budget: con fondi a zero (non negativi) il bilancio non si apre', c.endYear().openBudget === false);
  }

  // grafica: il tono dei colori stagionali dipende dalla grafica scelta
  {
    const classic = new City('regione-test', 0, 0, undefined, undefined, 1, 1, { look: 'classic' });
    const desert = new City('regione-test', 0, 0, undefined, undefined, 1, 1, { look: 'desert' });
    classic.month = 3;
    desert.month = 3;
    const cc = classic.seasonColor();
    const dc = desert.seasonColor();
    const classicAgain = new City('regione-test', 0, 0, undefined, undefined, 1, 1, { look: 'classic' });
    classicAgain.month = 3;
    check('grafica: la classica lascia i colori di sempre e il deserto è più caldo',
      cc[0] === 232 && cc[1] === 250 && cc[2] === 220 &&
      dc[0] > cc[0] && dc[2] < cc[2] &&
      classicAgain.seasonColor().every((v, i) => v === cc[i]) &&
      LOOK_ORDER.every((l) => {
        const x = new City('regione-test', 0, 0, undefined, undefined, 1, 1, { look: l });
        x.month = 9;
        const y = x.seasonColor();
        return y.every((v) => v >= 0 && v <= 255);
      }), [cc, dc]);
    check('grafica: il colore d\'autunno cambia con la grafica',
      (() => {
        const a = new City('regione-test', 0, 0, undefined, undefined, 1, 1, { look: 'lush' });
        const b = new City('regione-test', 0, 0, undefined, undefined, 1, 1, { look: 'ember' });
        a.month = 9; b.month = 9;
        const ca = a.seasonColor(), cb = b.seasonColor();
        return ca[0] !== cb[0] || ca[1] !== cb[1] || ca[2] !== cb[2];
      })());
  }

  // salvataggio v8: opzioni, regalo dell'arco e vecchi salvataggi senza opzioni
  {
    const c = new City('regione-test', 2, 2, undefined, undefined, 1, 1, {
      mayor: 'Ada Lovelace', difficulty: 'hard', startYear: 1950, disasters: false, autoBudget: false, look: 'desert',
    });
    c.funds = 4321.5;
    c.arcoGift = 'accepted';
    const st = JSON.parse(JSON.stringify(stateOf(c)));
    check('salvataggio: lo stato è versione 8 e porta le opzioni',
      st.version === CITY_STATE_VERSION && CITY_STATE_VERSION === 8 &&
      st.arcoGift === 'accepted' &&
      st.options.mayor === 'Ada Lovelace' && st.options.difficulty === 'hard' &&
      st.options.startYear === 1950 && st.options.disasters === false && st.options.autoBudget === false &&
      st.options.look === 'desert', st.options);
    const copy = new City('regione-test', 2, 2);
    applyState(copy, st);
    check('salvataggio: le opzioni tornano uguali dopo il round-trip',
      copy.options.mayor === 'Ada Lovelace' && copy.options.difficulty === 'hard' &&
      copy.options.startYear === 1950 && copy.options.disasters === false && copy.options.autoBudget === false &&
      copy.options.look === 'desert' && copy.arcoGift === 'accepted' && copy.year === 1950 && copy.funds === 4321.5 &&
      JSON.stringify(stateOf(copy).options) === JSON.stringify(st.options) &&
      stateOf(copy).version === CITY_STATE_VERSION,
      [copy.options, copy.year, copy.funds]);
    const oldState = { ...st };
    delete oldState.options;
    delete oldState.version;
    delete oldState.arcoGift;
    oldState.funds = 7777;
    oldState.year = 3000;
    const old = new City('regione-test', 2, 2);
    applyState(old, JSON.parse(JSON.stringify(oldState)));
    check('salvataggio: un vecchio stato senza opzioni resta leggibile con la riserva',
      old.funds === 7777 && old.year === 3000 && old.options.difficulty === 'normal' &&
      old.options.disasters === true && old.options.autoBudget === true &&
      old.options.look === 'classic' && old.options.mayor === DEFAULT_CITY_OPTIONS.mayor &&
      old.arcoGift === 'idle', [old.options, old.arcoGift]);
    const broken = new City('regione-test', 2, 2);
    applyState(broken, { funds: 100, options: { mayor: '', difficulty: 'boh', startYear: 9999, look: 42 } as never });
    check('salvataggio: opzioni rotte nel salvataggio non rompono la città',
      broken.funds === 100 && broken.options.difficulty === 'normal' && broken.options.startYear === YEAR_MAX &&
      broken.options.mayor === DEFAULT_CITY_OPTIONS.mayor);
  }

  // preferenze del giocatore (pp. 35-36): localStorage, valori di riserva e limiti
  {
    const mem: Record<string, string> = {};
    const memStore = () => ({
      getItem: (k: string) => (k in mem ? mem[k] : null),
      setItem: (k: string, v: string) => { mem[k] = v; },
    });
    setPrefsStore(memStore());
    const def = getPrefs();
    check('preferenze: senza dati valgono i valori di riserva',
      JSON.stringify(def) === JSON.stringify(DEFAULT_PREFS) &&
      def.trafficZoom === ZOOM_MIN_PREF && def.pedZoom === 0.75 && def.animations === true &&
      def.showTips === true && def.autoDisaster === false &&
      def.graphics === 'auto' && def.dayNight === false &&
      def.sound.music && def.sound.ambient && def.sound.effects && def.sound.volume === 60, def);
    const saved = savePrefs({
      trafficZoom: 1.4, pedZoom: 0.9, animations: false, showTips: false, autoDisaster: true,
      sound: { music: false, ambient: true, effects: false, volume: 35 },
    });
    check('preferenze: si salvano nel browser e si rileggono uguali',
      saved.trafficZoom === 1.4 && saved.pedZoom === 0.9 && saved.animations === false &&
      saved.showTips === false && saved.autoDisaster === true &&
      saved.sound.music === false && saved.sound.ambient === true && saved.sound.effects === false &&
      saved.sound.volume === 35 && !!mem[PREFS_KEY] &&
      JSON.stringify(getPrefs()) === JSON.stringify(saved) &&
      JSON.stringify(JSON.parse(mem[PREFS_KEY])) === JSON.stringify(saved), [saved, mem[PREFS_KEY]]);
    check('preferenze: un aggiornamento parziale tiene gli altri campi',
      savePrefs({ pedZoom: ZOOM_MAX_PREF }).pedZoom === ZOOM_MAX_PREF &&
      getPrefs().trafficZoom === 1.4 && getPrefs().animations === false &&
      getPrefs().sound.volume === 35 && getPrefs().sound.music === false, getPrefs());
    // un salvataggio con valori rotti viene riparato
    mem[PREFS_KEY] = JSON.stringify({
      trafficZoom: 99, pedZoom: 'tanto', animations: 'sì', autoDisaster: 3,
      sound: { music: 'no', volume: 500 },
    });
    setPrefsStore(memStore());
    const fixed = getPrefs();
    check('preferenze: i valori rotti o fuori misura prendono la riserva',
      fixed.trafficZoom === ZOOM_MAX_PREF && fixed.pedZoom === DEFAULT_PREFS.pedZoom &&
      fixed.animations === DEFAULT_PREFS.animations && fixed.showTips === DEFAULT_PREFS.showTips &&
      fixed.autoDisaster === DEFAULT_PREFS.autoDisaster && fixed.sound.music === DEFAULT_PREFS.sound.music &&
      fixed.graphics === DEFAULT_PREFS.graphics && fixed.dayNight === DEFAULT_PREFS.dayNight &&
      fixed.sound.ambient === DEFAULT_PREFS.sound.ambient && fixed.sound.effects === DEFAULT_PREFS.sound.effects &&
      fixed.sound.volume === 100, fixed);
    check('preferenze: i limiti di zoom restano tra 50% e 220%',
      cleanPrefs({ trafficZoom: 0.1, pedZoom: 9 }).trafficZoom === ZOOM_MIN_PREF &&
      cleanPrefs({ trafficZoom: 0.1, pedZoom: 9 }).pedZoom === ZOOM_MAX_PREF &&
      cleanPrefs(null).trafficZoom === DEFAULT_PREFS.trafficZoom &&
      cleanPrefs({ sound: 'tanto' }).sound.volume === DEFAULT_PREFS.sound.volume &&
      cleanPrefs({ volume: 50 }).sound.volume === DEFAULT_PREFS.sound.volume, cleanPrefs({ trafficZoom: 0.1, pedZoom: 9 }));
    const reset = resetPrefs();
    check('preferenze: il reset riporta ai valori di riserva e riscrive il salvataggio',
      JSON.stringify(reset) === JSON.stringify(DEFAULT_PREFS) &&
      JSON.stringify(getPrefs()) === JSON.stringify(DEFAULT_PREFS) &&
      JSON.parse(mem[PREFS_KEY]).animations === true, mem[PREFS_KEY]);
    setPrefsStore(null);
  }

  // invenzioni: elenco per anno e prossima invenzione (wizard e pannello opzioni)
  {
    check('invenzioni: inventedBy e nextInvention seguono gli anni',
      inventedBy(1899).length === 0 && inventedBy(1900).length === 2 && inventedBy(1954).length === 6 &&
      inventedBy(1959).length === 7 && inventedBy(1960).length === 8 && inventedBy(3000).length === Object.keys(INVENTIONS).length &&
      nextInvention(1899)?.key === 'coal' && nextInvention(1899)?.year === 1900 &&
      nextInvention(1950)?.key === 'gas' && nextInvention(1950)?.year === 1955 &&
      nextInvention(2050) === null && nextInvention(3000) === null,
      [inventedBy(1960), nextInvention(1950)]);
  }

  // ------------------------------------------- WP-02: editor del terreno, acqua, alberi giganti e città di partenza
  {
    // acqua superficiale: stagno scavato con riva di sabbia
    const wc2 = new City('regione-test', 3, 2);
    wc2.funds = 50000;
    const WA = findBuildable(wc2, 10, 10);
    const wr = WA.r + 5, wcol = WA.c + 5;
    const wi = wr * MAP_W + wcol;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const j = (wr + dy) * MAP_W + wcol + dx;
      wc2.terrain.tiles[j] = T.GRASS;
      wc2.terrain.height[j] = 0.2;
    }
    wc2.rebuild();
    const pond = wc2.apply([{ type: 'pond', row: wr, col: wcol }]);
    check('acqua: lo stagno si scava con riva di sabbia',
      pond.changed && pond.cost === BALANCE.rules.terrain.pond && wc2.terrain.tiles[wi] === T.WATER &&
      wc2.terrain.height[wi] === 0 &&
      [wi - 1, wi + 1, wi - MAP_W, wi + MAP_W].every((j) => wc2.terrain.tiles[j] === T.SAND) &&
      !wc2.isBuildable(wr, wcol) && !wc2.emptyLand.includes(wi), [pond, wc2.terrain.tiles[wi]]);
    // niente stagni su strade, zone, reti, roccia o acqua esistente
    const roadBlock = wc2.apply([{ type: 'road', row: wr, col: wcol + 2 }]);
    const pondRoad = wc2.apply([{ type: 'pond', row: wr, col: wcol + 2 }]);
    const zoneBlock = wc2.apply([{ type: 'zone', zone: 'r', row: wr - 2, col: wcol }]);
    const pondZone = wc2.apply([{ type: 'pond', row: wr - 2, col: wcol }]);
    wc2.pipes[(wr + 2) * MAP_W + wcol] = 1;
    const pondPipe = wc2.apply([{ type: 'pond', row: wr + 2, col: wcol }]);
    const pondAgain = wc2.apply([{ type: 'pond', row: wr, col: wcol }]);
    wc2.terrain.tiles[wi - 2] = T.ROCK;
    const pondRock = wc2.apply([{ type: 'pond', row: wr, col: wcol - 2 }]);
    check('acqua: niente stagni su strada, zona, rete, roccia o acqua',
      roadBlock.changed && !pondRoad.changed && pondRoad.message !== undefined &&
      zoneBlock.changed && !pondZone.changed && pondZone.message !== undefined &&
      !pondPipe.changed && pondPipe.message !== undefined &&
      !pondAgain.changed && pondAgain.message === 'Water is already here' &&
      !pondRock.changed && pondRock.message === 'Rock cannot be reshaped',
      [pondRoad, pondZone, pondPipe, pondAgain, pondRock]);
    // la ruspa prosciuga l'acqua scavata (non i laghi della regione)
    const drain = wc2.apply([{ type: 'bulldoze', row: wr, col: wcol }]);
    check('acqua: la ruspa prosciuga l\'acqua scavata',
      drain.changed && drain.cost === BALANCE.rules.terrain.drain &&
      wc2.terrain.tiles[wi] === T.GRASS && wc2.isBuildable(wr, wcol) && wc2.emptyLand.includes(wi), drain);
    let lake: { sx: number; sy: number; r: number; c: number } | null = null;
    for (let sy = 0; sy < 4 && !lake; sy++) for (let sx = 0; sx < 4 && !lake; sx++) {
      const gen = generateTerrainArea('regione-test', sx, sy);
      for (let k = 0; k < gen.tiles.length && !lake; k++) {
        if (gen.tiles[k] === T.WATER) lake = { sx, sy, r: Math.floor(k / SECTOR_W), c: k % SECTOR_W };
      }
    }
    if (lake) {
      const lcity = new City('regione-test', lake.sx, lake.sy);
      lcity.funds = 50000;
      const li = lake.r * MAP_W + lake.c;
      const dry = lcity.apply([{ type: 'bulldoze', row: lake.r, col: lake.c }]);
      const pondNat = lcity.apply([{ type: 'pond', row: lake.r, col: lake.c }]);
      const levelNat = lcity.apply([{ type: 'level', row: lake.r, col: lake.c }]);
      check('acqua: laghi e fiumi della regione non si prosciugano',
        !dry.changed && dry.message === 'Natural water cannot be drained' && lcity.terrain.tiles[li] === T.WATER &&
        !pondNat.changed && pondNat.message === 'Water is already here' &&
        !levelNat.changed && levelNat.message === 'Cannot reshape water',
        [dry, pondNat, levelNat]);
    } else {
      check('acqua: lago naturale trovato per il test', false);
    }

    // alberi: il secondo clic fa crescere l'albero gigante
    const tc2 = new City('regione-test', 3, 2);
    tc2.funds = 50000;
    const TA = findBuildable(tc2, 10, 10);
    const tr = TA.r + 5, tcol = TA.c + 5;
    const ti = tr * MAP_W + tcol;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const j = (tr + dy) * MAP_W + tcol + dx;
      tc2.terrain.tiles[j] = T.GRASS;
      tc2.terrain.height[j] = 0.2;
    }
    tc2.rebuild();
    const t1 = tc2.apply([{ type: 'tree', row: tr, col: tcol }]);
    const t2 = tc2.apply([{ type: 'tree', row: tr, col: tcol }]);
    const t3 = tc2.apply([{ type: 'tree', row: tr, col: tcol }]);
    check('alberi: il secondo clic fa crescere l\'albero gigante',
      t1.changed && t2.changed && tc2.terrain.tiles[ti] === T.GIANT_TREE &&
      t1.cost === BALANCE.rules.terrain.tree && t2.cost === BALANCE.rules.terrain.giantTree &&
      !t3.changed && t3.message === 'A giant tree already grows here', [t1, t2, t3, tc2.terrain.tiles[ti]]);
    const tClear = tc2.apply([{ type: 'bulldoze', row: tr, col: tcol }]);
    check('alberi: la ruspa abbatte l\'albero gigante e costa di più',
      tClear.changed && tClear.cost === BALANCE.rules.terrain.clearGiantTree && tc2.terrain.tiles[ti] === T.GRASS, tClear);
    tc2.apply([{ type: 'tree', row: tr, col: tcol }]);
    tc2.apply([{ type: 'tree', row: tr, col: tcol }]);
    const tRoad = tc2.apply([{ type: 'road', row: tr, col: tcol }]);
    check('alberi: la strada toglie l\'albero gigante', tRoad.changed && tc2.terrain.tiles[ti] === T.GRASS);
    tc2.apply([{ type: 'tree', row: tr, col: tcol - 1 }]);
    tc2.apply([{ type: 'tree', row: tr, col: tcol - 1 }]);
    const tSaved = await encodeCitySave(tc2);
    const tReloaded = await decodeCitySave('regione-test', 3, 2, tSaved);
    check('alberi: l\'albero gigante resta dopo il salvataggio',
      tReloaded.terrain.tiles[tr * MAP_W + tcol - 1] === T.GIANT_TREE,
      tReloaded.terrain.tiles[tr * MAP_W + tcol - 1]);

    // alza/abbassa/livella bloccati da strade, zone, edifici e reti
    const bc2 = new City('regione-test', 3, 2);
    bc2.funds = 100000;
    const BA = findBuildable(bc2, 12, 12);
    for (let dy = -1; dy <= 8; dy++) for (let dx = -1; dx <= 8; dx++) {
      const j = (BA.r + dy) * MAP_W + BA.c + dx;
      bc2.terrain.tiles[j] = T.GRASS;
      bc2.terrain.height[j] = 0.25;
    }
    bc2.rebuild();
    const roadAt = bc2.apply([{ type: 'road', row: BA.r + 1, col: BA.c + 1 }]);
    const zoneAt = bc2.apply([{ type: 'zone', zone: 'r', row: BA.r + 1, col: BA.c + 3 }]);
    const parkPlan = bc2.canPlaceBuilding('park', BA.r + 4, BA.c + 4);
    const parkAt = bc2.apply([{ type: 'build', key: 'park', row: BA.r + 4, col: BA.c + 4 }]);
    bc2.pipes[(BA.r + 6) * MAP_W + BA.c + 1] = 1;
    const hRoad = bc2.apply([{ type: 'raise', row: BA.r + 1, col: BA.c + 1 }]);
    const hZone = bc2.apply([{ type: 'lower', row: BA.r + 1, col: BA.c + 3 }]);
    const hPark = bc2.apply([{ type: 'level', row: parkPlan.origin.row, col: parkPlan.origin.col }]);
    const hPipe = bc2.apply([{ type: 'raise', row: BA.r + 6, col: BA.c + 1 }]);
    const freeIdx = (BA.r + 7) * MAP_W + BA.c + 3;
    const freeCheck = bc2.terrainCheck('raise', BA.r + 7, BA.c + 3);
    const freeNoMutate = bc2.terrain.height[freeIdx] === 0.25;
    check('paesaggio: strade, zone, edifici e reti bloccano alza/abbassa/livella',
      roadAt.changed && zoneAt.changed && parkAt.changed &&
      !hRoad.changed && hRoad.message !== undefined &&
      !hZone.changed && hZone.message !== undefined &&
      !hPark.changed && hPark.message !== undefined &&
      !hPipe.changed && hPipe.message !== undefined &&
      freeCheck.ok && freeCheck.cost === BALANCE.rules.terrain.raise && freeNoMutate, [hRoad, hZone, hPark, hPipe, freeCheck]);

    // editor pre-partita: modifiche gratuite prima di fondare, bloccate dopo l'avvio
    const draftC = new City('regione-test', 3, 2, undefined, undefined, 1, 1, { startYear: 1950, difficulty: 'hard' });
    const DA = findBuildable(draftC, 10, 10);
    const dr = DA.r + 5, dcol = DA.c + 5;
    const di = dr * MAP_W + dcol;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const j = (dr + dy) * MAP_W + dcol + dx;
      draftC.terrain.tiles[j] = T.GRASS;
      draftC.terrain.height[j] = 0.2;
    }
    draftC.rebuild();
    const funds0 = draftC.funds;
    const stepA = Math.round(tileElevation(draftC.terrain.height[di], T.GRASS) * 10);
    const dRaise = draftC.terrainDraft('raise', dr, dcol);
    const dPond = draftC.terrainDraft('pond', dr, dcol + 2);
    const dTree1 = draftC.terrainDraft('tree', dr + 2, dcol);
    const dTree2 = draftC.terrainDraft('tree', dr + 2, dcol);
    const giantMade = draftC.terrain.tiles[(dr + 2) * MAP_W + dcol] === T.GIANT_TREE;
    const dClear = draftC.terrainDraft('demolish', dr + 2, dcol);
    const dDrain = draftC.terrainDraft('demolish', dr, dcol + 2);
    check('editor pre-partita: alza, acqua, alberi giganti e pulizia gratis sulla bozza',
      dRaise.changed && Math.round(tileElevation(draftC.terrain.height[di], T.GRASS) * 10) === stepA + 1 &&
      dPond.changed && dTree1.changed && dTree2.changed && giantMade && dClear.changed && dDrain.changed &&
      draftC.terrain.tiles[di + 2] === T.GRASS && draftC.terrain.tiles[(dr + 2) * MAP_W + dcol] === T.GRASS &&
      draftC.funds === funds0, [dRaise, dPond, dTree1, dTree2, dClear, dDrain, draftC.funds, funds0]);
    draftC.simulate([], []);
    const afterStart = draftC.terrainDraft('raise', dr, dcol);
    check('editor pre-partita: dopo l\'avvio non si modifica più il terreno',
      !afterStart.changed && afterStart.message === 'The city has already started' && draftC.generated === 1,
      [afterStart, draftC.generated]);

    // terreno rigenerato: cursori, bordo, centro, sale e rotte regionali
    const baseT = generateTerrainArea('regione-test', 3, 2, 1, 1);
    const zeroT = generateCityTerrain('regione-test', 3, 2, 1, 1, { relief: 0, water: 0, trees: 0, border: 'region', center: 'plain' }, 0);
    check('terreno: Re-generate con i cursori a zero lascia il terreno della regione',
      zeroT.tiles.every((v, k) => v === baseT.tiles[k]) && zeroT.height.every((v, k) => v === baseT.height[k]));
    const diffT = (a: typeof baseT, b: typeof baseT, pred: (t: number) => boolean) => {
      let n = 0;
      for (let k = 0; k < a.tiles.length; k++) if (pred(a.tiles[k]) && !pred(b.tiles[k])) n++;
      return n;
    };
    const wetHi = generateCityTerrain('regione-test', 3, 2, 1, 1, { relief: 0, water: 0.9, trees: 0, border: 'region', center: 'plain' }, 1);
    const wetLo = generateCityTerrain('regione-test', 3, 2, 1, 1, { relief: 0, water: 0, trees: 0, border: 'region', center: 'plain' }, 1);
    const treeHi = generateCityTerrain('regione-test', 3, 2, 1, 1, { relief: 0, water: 0, trees: 0.95, border: 'region', center: 'plain' }, 1);
    check('terreno: i cursori acqua e alberi cambiano stagni e boschi',
      diffT(wetHi, wetLo, (t) => t === T.WATER) > 200 &&
      diffT(treeHi, wetLo, (t) => t === T.FOREST || t === T.TREES) > 200 &&
      diffT(wetHi, wetLo, (t) => t === T.SAND) > 200,
      [diffT(wetHi, wetLo, (t) => t === T.WATER), diffT(treeHi, wetLo, (t) => t === T.FOREST || t === T.TREES), diffT(wetHi, wetLo, (t) => t === T.SAND)]);
    const allT = generateCityTerrain('regione-test', 3, 2, 1, 1, { relief: 0.9, water: 0.8, trees: 0.9, border: 'region', center: 'lake' }, 2);
    let edgeOk = true;
    let edgeWaterAll = 0;
    let edgeWaterBase = 0;
    for (let r = 0; r < SECTOR_H; r++) for (let c = 0; c < SECTOR_W; c++) {
      if (Math.min(r, c, SECTOR_H - 1 - r, SECTOR_W - 1 - c) !== 0) continue;
      const k = r * SECTOR_W + c;
      if (allT.tiles[k] !== baseT.tiles[k] && allT.tiles[k] !== T.SAND) edgeOk = false;
      if (allT.tiles[k] === T.WATER) edgeWaterAll++;
      if (baseT.tiles[k] === T.WATER) edgeWaterBase++;
    }
    check('terreno: con Region edges il bordo esterno resta quello della regione',
      edgeOk && edgeWaterAll === edgeWaterBase, [edgeOk, edgeWaterAll, edgeWaterBase]);
    const coastT = generateCityTerrain('regione-test', 3, 2, 1, 1, { relief: 0, water: 0, trees: 0, border: 'coast', center: 'plain' }, 3);
    const bayT = generateCityTerrain('regione-test', 3, 2, 1, 1, { relief: 0, water: 0, trees: 0, border: 'bay', center: 'plain' }, 3);
    const atT = (ter: typeof baseT, r: number, c: number) => ter.tiles[r * SECTOR_W + c];
    let coastEdge = 0;
    for (let c = 0; c < SECTOR_W; c++) if (atT(coastT, SECTOR_H - 1, c) === T.WATER) coastEdge++;
    for (let r = 0; r < SECTOR_H; r++) if (atT(coastT, r, SECTOR_W - 1) === T.WATER) coastEdge++;
    check('terreno: il bordo costa mette mare a est/sud e la baia entra da est',
      coastEdge > 300 && atT(coastT, 2, 2) === atT(baseT, 2, 2) &&
      atT(bayT, Math.floor(SECTOR_H / 2), SECTOR_W - 1) === T.WATER &&
      atT(bayT, 2, SECTOR_W - 1) === atT(baseT, 2, SECTOR_W - 1),
      [coastEdge, atT(bayT, Math.floor(SECTOR_H / 2), SECTOR_W - 1), atT(bayT, 2, SECTOR_W - 1)]);
    const lakeT = generateCityTerrain('regione-test', 3, 2, 1, 1, { relief: 0, water: 0.2, trees: 0, border: 'region', center: 'lake' }, 4);
    const hillsT = generateCityTerrain('regione-test', 3, 2, 1, 1, { relief: 0.4, water: 0, trees: 0, border: 'region', center: 'hills' }, 4);
    const riverT = generateCityTerrain('regione-test', 3, 2, 1, 1, { relief: 0, water: 0.3, trees: 0, border: 'region', center: 'river' }, 4);
    let hillsDiff = 0;
    for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
      const k = (Math.floor(SECTOR_H / 2) + dy) * SECTOR_W + Math.floor(SECTOR_W / 2) + dx;
      hillsDiff += hillsT.height[k] - baseT.height[k];
    }
    let riverRows = 0;
    for (let r = 0; r < SECTOR_H; r++) {
      let hit = false;
      for (let c = Math.floor(SECTOR_W / 2) - 64; c <= Math.floor(SECTOR_W / 2) + 64 && !hit; c++) {
        if (c < 0 || c >= SECTOR_W) continue;
        if (atT(riverT, r, c) === T.WATER) hit = true;
      }
      if (hit) riverRows++;
    }
    check('terreno: centro lago, colline e fiume',
      atT(lakeT, Math.floor(SECTOR_H / 2), Math.floor(SECTOR_W / 2)) === T.WATER &&
      hillsDiff > 1 && riverRows > SECTOR_H * 0.75,
      [atT(lakeT, Math.floor(SECTOR_H / 2), Math.floor(SECTOR_W / 2)), hillsDiff, riverRows]);
    const saltA = generateCityTerrain('regione-test', 3, 2, 1, 1, { ...DEFAULT_CITY_TERRAIN, water: 0.6 }, 5);
    const saltB = generateCityTerrain('regione-test', 3, 2, 1, 1, { ...DEFAULT_CITY_TERRAIN, water: 0.6 }, 6);
    const saltA2 = generateCityTerrain('regione-test', 3, 2, 1, 1, { ...DEFAULT_CITY_TERRAIN, water: 0.6 }, 5);
    let saltDiff = 0;
    for (let k = 0; k < saltA.tiles.length; k++) if (saltA.tiles[k] !== saltB.tiles[k]) saltDiff++;
    check('terreno: Re-generate è deterministico e cambia con il sale',
      saltDiff > 200 && saltA.tiles.every((v, k) => v === saltA2.tiles[k]) &&
      saltA.height.every((v, k) => v === saltA2.height[k]), saltDiff);
    const hwBase = generateTerrainArea('regione-test', 0, 16, 1, 1);
    const hwT = generateCityTerrain('regione-test', 0, 16, 1, 1, { relief: 1, water: 1, trees: 1, border: 'coast', center: 'river' }, 7);
    let routesKeep = true;
    let routesCount = 0;
    for (let k = 0; k < hwBase.tiles.length; k++) {
      if (hwBase.tiles[k] !== T.HIGHWAY && hwBase.tiles[k] !== T.RAIL) continue;
      routesCount++;
      if (hwT.tiles[k] !== hwBase.tiles[k]) { routesKeep = false; break; }
    }
    check('terreno: autostrade e ferrovie regionali restano intatte nel Re-generate',
      routesKeep && routesCount > 100, [routesKeep, routesCount]);

    // punto 1 gameplay (quarta tornata): isola per i lotti senza terra
    {
      const zero = { relief: 0, water: 0, trees: 0, border: 'region' as const, center: 'plain' as const };
      const aSeed = encodeRegionSeed(TERRAIN_PRESETS[0].base, TERRAIN_PRESETS[0].options);
      const aLots = regionLots(aSeed);
      const waterOnly = (t: { tiles: Uint8Array }) => {
        for (let k = 0; k < t.tiles.length; k++) if (t.tiles[k] !== T.WATER && t.tiles[k] !== T.RIVER) return false;
        return true;
      };
      const waterLot = aLots.find((l) => waterOnly(generateTerrainArea(aSeed, l.x, l.y, l.w, l.h)));
      check('lotti: in Archipelago c\'è un lotto tutto d\'acqua', !!waterLot, aLots.length);
      if (waterLot) {
        const isl = generateCityTerrain(aSeed, waterLot.x, waterLot.y, waterLot.w, waterLot.h, zero, 0);
        const isl2 = generateCityTerrain(aSeed, waterLot.x, waterLot.y, waterLot.w, waterLot.h, zero, 0);
        const baseI = generateTerrainArea(aSeed, waterLot.x, waterLot.y, waterLot.w, waterLot.h);
        const W = waterLot.w * SECTOR_W, H = waterLot.h * SECTOR_H;
        let grass = 0, sand = 0, water = 0, trees = 0, rock = 0, edgeOk = true, edgeN = 0;
        for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
          const k = r * W + c, v = isl.tiles[k];
          if (v === T.GRASS) grass++;
          else if (v === T.SAND) sand++;
          else if (v === T.WATER || v === T.RIVER) water++;
          else if (v === T.ROCK || v === T.SNOW) rock++;
          if (v === T.FOREST || v === T.TREES || v === T.GIANT_TREE) trees++;
          if (r === 0 || c === 0 || r === H - 1 || c === W - 1) {
            edgeN++;
            if (isl.tiles[k] !== baseI.tiles[k]) edgeOk = false;
          }
        }
        const midK = Math.floor(H / 2) * W + Math.floor(W / 2);
        check('lotti: un lotto tutto d\'acqua riceve un\'isola edificabile al centro (rigenerazione)',
          !hasBuildableTile(baseI) && hasBuildableTile(isl) && grass > 2000 && sand > 200 && water > 0 &&
          trees === 0 && rock === 0 && isl.tiles[midK] === T.GRASS && isl.height[midK] > 0.1 &&
          edgeOk && edgeN > 0 &&
          isl.tiles.every((v, k) => v === isl2.tiles[k]) && isl.height.every((v, k) => v === isl2.height[k]),
          [hasBuildableTile(baseI), hasBuildableTile(isl), grass, sand, water, trees, rock, isl.tiles[midK], edgeOk, edgeN]);
        // la città nasce sul lotto: strada, zona R, centrale e torre dell'acqua; dopo 60 giorni cresce
        const c = new City(aSeed, waterLot.x, waterLot.y, undefined, undefined, waterLot.w, waterLot.h);
        const regen = c.terrainRegenerate(isl);
        const cr = Math.floor(c.h / 2), cc = Math.floor(c.w / 2);
        const ops: Op[] = [];
        for (let x = cc - 10; x <= cc + 10; x++) ops.push({ type: 'road', row: cr, col: x });
        for (let r = cr + 1; r <= cr + 3; r++) for (let x = cc - 10; x <= cc + 10; x++) ops.push({ type: 'zone', zone: 'r', row: r, col: x });
        ops.push({ type: 'build', key: 'coal', row: cr - 8, col: cc - 8 });
        ops.push({ type: 'build', key: 'water', row: cr - 8, col: cc + 6 });
        const res = c.apply(ops);
        for (let d = 0; d < 60; d++) {
          c.simulate([], []);
          if (c.generated % 4 === 0) c.month = (c.month + 1) % 12;
        }
        check('lotti: sull\'isola si costruiscono strada, zona, centrale e acqua e la città cresce',
          regen && res.changed && c.countBuildings('coal') === 1 && c.countBuildings('water') === 1 &&
          c.zoneTiles.length === 63 && c.stats.population > 0,
          [regen, res, c.countBuildings('coal'), c.zoneTiles.length, c.stats.population]);
      }
      // gli altri terreni predefiniti: i lotti tutti d'acqua ricevono l'isola
      let checked = 0, withoutLand = 0;
      for (const p of TERRAIN_PRESETS.slice(1)) {
        const seed = encodeRegionSeed(p.base, p.options);
        const lots = regionLots(seed);
        const step = Math.max(1, Math.floor(lots.length / 40));
        for (let k = 0; k < lots.length && checked < 40; k += step) {
          const l = lots[k];
          if (hasBuildableTile(generateTerrainArea(seed, l.x, l.y, l.w, l.h))) continue;
          const g = generateCityTerrain(seed, l.x, l.y, l.w, l.h, zero, 0);
          if (!hasBuildableTile(g)) withoutLand++;
          checked++;
        }
      }
      check('lotti: i lotti tutti d\'acqua degli altri terreni ricevono l\'isola',
        checked > 0 && withoutLand === 0, [checked, withoutLand, TERRAIN_PRESETS.length]);
      // cursori a zero dove c'è terra: il terreno della regione resta com'è
      const vSeed = encodeRegionSeed(TERRAIN_PRESETS[1].base, TERRAIN_PRESETS[1].options);
      const vLots = regionLots(vSeed);
      const landLot = vLots.find((l) => hasBuildableTile(generateTerrainArea(vSeed, l.x, l.y, l.w, l.h)));
      check('lotti: in Green valley c\'è un lotto con terra', !!landLot);
      if (landLot) {
        const reg = generateTerrainArea(vSeed, landLot.x, landLot.y, landLot.w, landLot.h);
        const z = generateCityTerrain(vSeed, landLot.x, landLot.y, landLot.w, landLot.h, zero, 0);
        check('lotti: i cursori a zero lasciano il terreno della regione com\'è (nessuna isola dove c\'è terra)',
          z.tiles.every((v, k) => v === reg.tiles[k]) && z.height.every((v, k) => v === reg.height[k]), landLot);
      }
    }

    const cleaned = cleanCityTerrain({ relief: 5, water: 'tanto', border: 'boh', center: 3, trees: -2 });
    check('terreno: le opzioni rotte prendono i valori di riserva',
      cleaned.relief === 1 && cleaned.water === DEFAULT_CITY_TERRAIN.water && cleaned.trees === 0 &&
      cleaned.border === DEFAULT_CITY_TERRAIN.border && cleaned.center === DEFAULT_CITY_TERRAIN.center, cleaned);
    check('terreno: i quattro terreni predefiniti hanno opzioni valide e seed deterministici',
      TERRAIN_PRESETS.length === 4 &&
      TERRAIN_PRESETS.every((p) => /^[0-9a-f]{16}$/.test(p.base) && p.name.length > 0 && p.hint.length > 0 &&
        ['relief', 'water', 'river', 'trees', 'snow', 'sea'].every((k) => {
          const v = p.options[k as keyof typeof p.options];
          return typeof v === 'number' && v >= 0 && v <= 1;
        })) &&
      new Set(TERRAIN_PRESETS.map((p) => p.base)).size === 4 &&
      TERRAIN_PRESETS.every((p) => {
        const seed = encodeRegionSeed(p.base, p.options);
        const o = regionOptions(seed);
        return seed.startsWith(`${p.base}-`) && o !== null && Math.abs(o.sea - p.options.sea) < 0.02 &&
          terrainPresetFor(p.id)?.name === p.name;
      }) &&
      TERRAIN_PRESETS.find((p) => p.id === 'archipelago')!.options.sea > TERRAIN_PRESETS.find((p) => p.id === 'highland')!.options.sea &&
      TERRAIN_PRESETS.find((p) => p.id === 'highland')!.options.relief > TERRAIN_PRESETS.find((p) => p.id === 'desert_coast')!.options.relief,
      TERRAIN_PRESETS.map((p) => p.id));

    // città di partenza: gratuite, non toccano il terreno, saltano gli edifici non inventati
    const sc = new City('regione-test', 3, 2, undefined, undefined, 1, 1, { startYear: 2000, difficulty: 'hard' });
    const beforeTiles = sc.terrain.tiles.slice();
    const beforeFunds = sc.funds;
    const stRes = sc.applyStarterTown('crossroads');
    let terrainKept = true;
    for (let k = 0; k < beforeTiles.length; k++) {
      const b = beforeTiles[k];
      if (b === T.TREES || b === T.GIANT_TREE) continue;
      if (sc.terrain.tiles[k] !== b) { terrainKept = false; break; }
    }
    let roadTiles = 0;
    for (let k = 0; k < sc.types.length; k++) if (isRoadCode(sc.types[k])) roadTiles++;
    check('città di partenza: strade, zone e servizi senza toccare terreno e fondi',
      stRes.changed && stRes.placed > 100 && stRes.missing.length === 0 && sc.funds === beforeFunds &&
      roadTiles > 20 && sc.zoneTiles.length > 100 && sc.buildings.size >= 3 &&
      sc.findBuildings('coal').length === 1 && terrainKept,
      [stRes, roadTiles, sc.zoneTiles.length, sc.buildings.size, terrainKept]);
    check('città di partenza: ogni pianta è valida e ha un nome',
      STARTER_TOWNS.length >= 3 &&
      STARTER_TOWNS.every((t) => starterTownFor(t.key)?.name === t.name && t.desc.length > 0));
    const allTownsOk = STARTER_TOWNS.every((t) => {
      const c = new City('regione-test', 3, 2, undefined, undefined, 1, 1, { startYear: 2000 });
      const r = c.applyStarterTown(t.key);
      return r.changed && r.placed > 0 && r.missing.length === 0;
    });
    check('città di partenza: tutte le piante si applicano', allTownsOk, allTownsOk);
    const oldTown = new City('regione-test', 3, 2, undefined, undefined, 1, 1, { startYear: 1850 });
    const oldRes = oldTown.applyStarterTown('hamlet');
    const newTown = new City('regione-test', 3, 2, undefined, undefined, 1, 1, { startYear: 2000 });
    const newRes = newTown.applyStarterTown('hamlet');
    check('città di partenza: nel 1850 manca la centrale, nel 2000 c\'è',
      oldRes.changed && oldRes.placed > 0 && oldTown.findBuildings('coal').length === 0 &&
      oldTown.buildings.size >= 1 && newRes.changed && newTown.findBuildings('coal').length === 1,
      [oldRes, oldTown.buildings.size, newRes, newTown.findBuildings('coal').length]);
    sc.simulate([], []);
    const lateTown = sc.applyStarterTown('hamlet');
    check('città di partenza: dopo l\'avvio non si pianta più',
      !lateTown.changed && lateTown.message === 'The city has already started', lateTown);

    // punto 2 gameplay (quarta tornata): gli edifici si posano su terra libera
    {
      const realLots: { seed: string; lot: { x: number; y: number; w: number; h: number } }[] = [];
      for (const p of TERRAIN_PRESETS) {
        const seed = encodeRegionSeed(p.base, p.options);
        const lots = regionLots(seed);
        const step = Math.max(1, Math.floor(lots.length / 40));
        let got = 0;
        for (let k = 0; k < lots.length && got < 3; k += step) {
          const l = lots[k];
          if (!hasBuildableTile(generateTerrainArea(seed, l.x, l.y, l.w, l.h))) continue;
          realLots.push({ seed, lot: l });
          got++;
        }
      }
      let missingN = 0, noCoal = 0, okTowns = 0, total = 0;
      for (const rl of realLots) {
        for (const t of STARTER_TOWNS) {
          const c = new City(rl.seed, rl.lot.x, rl.lot.y, undefined, undefined, rl.lot.w, rl.lot.h);
          const res = c.applyStarterTown(t.key);
          const want = starterTownOps(t.key, c.w, c.h, c.year).filter((o) => o.type === 'build');
          total++;
          missingN += res.missing.length;
          if (res.missing.includes('coal')) noCoal++;
          if (res.changed && res.missing.length === 0 && res.placed > 0 &&
              want.every((o) => c.findBuildings(o.key).length === 1)) okTowns++;
        }
      }
      check('città di partenza: gli edifici si posano su terra libera vicino al centro',
        realLots.length >= 12 && total === realLots.length * STARTER_TOWNS.length &&
        okTowns === total && missingN === 0 && noCoal === 0,
        [realLots.length, total, okTowns, missingN, noCoal]);
    }
    // lotto stretto (6×6 tile di terra in mezzo all'acqua): gli edifici che non entrano sono in missing
    {
      const c = new City('regione-test', 0, 0);
      c.funds = 50000;
      c.terrain.tiles.fill(T.WATER);
      for (let r = 124; r <= 129; r++) for (let col = 124; col <= 129; col++) {
        c.terrain.tiles[r * MAP_W + col] = T.GRASS;
        c.terrain.height[r * MAP_W + col] = 0.2;
      }
      c.rebuild();
      const res = c.applyStarterTown('grid');
      const want = starterTownOps('grid', c.w, c.h, c.year).filter((o) => o.type === 'build');
      check('città di partenza: su un lotto stretto gli edifici che non entrano sono elencati in missing',
        res.changed && res.missing.length === 2 && res.missing.includes('school') && res.missing.includes('park') &&
        c.findBuildings('coal').length === 1 && c.findBuildings('water').length === 1 &&
        want.every((o) => c.findBuildings(o.key).length + res.missing.filter((k) => k === o.key).length === 1),
        [res, [...c.buildings.values()].map((b) => b.key)]);
    }
  }

  // ------------------------------------------- WP-03: trasporti pubblici, metropolitana, ponti e usura
  {
    // metropolitana: binario sotterraneo sotto strada, tubo e linea
    const sc = new City('regione-test', 3, 2);
    sc.funds = 100000;
    const SA = findBuildable(sc, 14, 20);
    const sr = SA.r + 6, scol = SA.c + 6;
    for (let dy = -1; dy <= 8; dy++) for (let dx = -1; dx <= 14; dx++) {
      const j = (sr + dy) * MAP_W + scol + dx;
      sc.terrain.tiles[j] = T.GRASS;
      sc.terrain.height[j] = 0.2;
    }
    sc.rebuild();
    const subOps: Op[] = [];
    for (let dx = 0; dx <= 8; dx++) subOps.push({ type: 'subwayrail', row: sr + 4, col: scol + dx });
    const subRes = sc.apply(subOps);
    const sMid = (sr + 4) * MAP_W + scol + 4;
    check('metropolitana: il binario sotterraneo si posa a 20 § per tile',
      subRes.changed && subRes.cost === 9 * SUBWAY_INFO.cost && SUBWAY_INFO.cost === 20 &&
      sc.subway[sMid] === 1 && sc.types[sMid] === 0, [subRes, sc.subway[sMid]]);
    const roadOver = sc.apply([{ type: 'road', row: sr + 4, col: scol + 4 }]);
    const pipeUnder = sc.apply([{ type: 'pipe', row: sr + 4, col: scol + 3 }]);
    const wireUnder = sc.apply([{ type: 'wire', row: sr + 4, col: scol + 5 }]);
    const subAgain = sc.apply([{ type: 'subwayrail', row: sr + 4, col: scol + 4 }]);
    check('metropolitana: strada, tubo e linea convivono con il binario',
      roadOver.changed && pipeUnder.changed && wireUnder.changed && !subAgain.changed &&
      sc.subway[sMid] === 1 && sc.pipes[sMid - 1] === 1 && sc.wires[sMid + 1] === 1 &&
      isRoadCode(sc.types[sMid]), [sc.types[sMid], sc.subway[sMid]]);
    // stazione metro: serve un binario accanto
    const noRail = sc.canPlaceBuilding('subway', sr, scol);
    const stSpot = sc.canPlaceBuilding('subway', sr + 3, scol + 2);
    const stRes = sc.apply([{ type: 'build', key: 'subway', row: sr + 3, col: scol + 2 }]);
    check('metropolitana: la stazione vuole un binario accanto',
      !noRail.ok && noRail.message === 'A subway station needs a subway rail beside it' &&
      stSpot.ok && stRes.changed && sc.findBuildings('subway').length === 1,
      [noRail, stSpot, stRes]);
    // raccordo metro-rotaia: servono rotaia e binario accanto
    const linkNo = sc.canPlaceBuilding('subway_rail', sr + 3, scol + 5);
    const railRes = sc.apply([{ type: 'railtrack', row: sr + 3, col: scol + 4 }]);
    const linkOk = sc.canPlaceBuilding('subway_rail', sr + 3, scol + 5);
    const linkRes = sc.apply([{ type: 'build', key: 'subway_rail', row: sr + 3, col: scol + 5 }]);
    check('metropolitana: il raccordo metro-rotaia vuole rotaia e binario accanto',
      !linkNo.ok && linkNo.message === 'A subway-to-rail link needs a rail track and a subway rail beside it' &&
      railRes.changed && linkOk.ok && linkRes.changed && sc.findBuildings('subway_rail').length === 1,
      [linkNo, linkOk, linkRes]);
    // salvataggio blob: versione 7 con il layer della metropolitana (bit 5)
    const subBytes = await encodeCitySave(sc);
    const subBack = await decodeCitySave('regione-test', 3, 2, subBytes);
    const rawV7 = encodeCity(sc.types, sc.levA, sc.levB, sc.levR, sc.levC, undefined, undefined, sc.pipes, sc.wires, sc.w, sc.h, sc.subway);
    const decV7 = decodeCity(rawV7);
    const oldRaw = encodeCity(sc.types, sc.levA, sc.levB, sc.levR, sc.levC, undefined, undefined, sc.pipes, sc.wires, sc.w, sc.h);
    const oldDec = decodeCity(oldRaw);
    // blob v7 scritto a mano (tipi a 1 byte): il decoder lo legge ancora e lo allarga a 2 byte
    const v7Buf = (() => {
      const W7 = 16, T7 = W7 * W7;
      const arr: number[] = [];
      const u8b = (v7: number) => arr.push(v7 & 0xff);
      const vint = (v7: number) => { while (v7 >= 0x80) { u8b((v7 & 0x7f) | 0x80); v7 >>>= 7; } u8b(v7); };
      u8b(0x53); u8b(0x43); u8b(0x33); u8b(0x57);
      u8b(7); u8b(0);
      vint(W7); vint(W7); vint(T7);
      for (let k = 0; k < 4; k++) for (let i = 0; i < T7; i++) u8b(0);
      vint(10); u8b(7); vint(T7 - 10); u8b(0);
      return new Uint8Array(arr);
    })();
    const v7Dec = decodeCity(v7Buf);
    check('codec v8: il layer della metropolitana entra nel blob (bit 5), i blob v7 (tipi a 1 byte) restano letti',
      rawV7[4] === 8 && !!decV7.subway && decV7.subway[sMid] === 1 && decV7.subway.length === TILE &&
      oldDec.subway === undefined && !!oldDec.pipes && oldDec.pipes[sMid - 1] === 1 &&
      v7Dec.width === 16 && v7Dec.types.length === 256 && v7Dec.types[0] === 7 && v7Dec.types[10] === 0 &&
      v7Dec.types instanceof Uint16Array,
      [rawV7[4], decV7.subway?.[sMid], oldDec.subway, v7Dec.types[0], v7Dec.types[10]]);
    check('metropolitana: binario e stazioni restano dopo il salvataggio',
      subBack.subway[sMid] === 1 && subBack.findBuildings('subway').length === 1 &&
      subBack.findBuildings('subway_rail').length === 1 && subBack.types[sMid] === sc.types[sMid]);
    // la ruspa toglie il binario solo sul tile vuoto (sotto la strada resta)
    const clearRail = sc.apply([{ type: 'bulldoze', row: sr + 4, col: scol + 7 }]);
    const clearRoad = sc.apply([{ type: 'bulldoze', row: sr + 4, col: scol + 4 }]);
    check('metropolitana: la ruspa toglie il binario libero, non sotto la strada',
      clearRail.changed && sc.subway[(sr + 4) * MAP_W + scol + 7] === 0 &&
      clearRoad.changed && sc.types[sMid] === 0 && sc.subway[sMid] === 1,
      [clearRail, clearRoad, sc.subway[sMid]]);

    // on-ramp: angolo tra superstrada e strada (o superstrada e superstrada)
    const oc = new City('regione-test', 3, 2);
    oc.funds = 100000;
    const OA = findBuildable(oc, 12, 12);
    const or_ = OA.r + 4, ocol = OA.c + 4;
    for (let dy = -1; dy <= 6; dy++) for (let dx = -1; dx <= 6; dx++) {
      const j = (or_ + dy) * MAP_W + ocol + dx;
      oc.terrain.tiles[j] = T.GRASS;
      oc.terrain.height[j] = 0.2;
    }
    oc.rebuild();
    const rampNo = oc.canPlaceBuilding('onramp', or_, ocol);
    const hwA = oc.apply([{ type: 'highway', row: or_, col: ocol - 1 }]);
    const roadB = oc.apply([{ type: 'road', row: or_ - 1, col: ocol }]);
    const rampOk = oc.canPlaceBuilding('onramp', or_, ocol);
    const rampRes = oc.apply([{ type: 'build', key: 'onramp', row: or_, col: ocol }]);
    check('on-ramp: angolo tra superstrada e strada',
      !rampNo.ok && rampNo.message === 'An on-ramp needs a highway on one side and a road on a perpendicular side' &&
      hwA.changed && roadB.changed && rampOk.ok && rampRes.changed &&
      oc.findBuildings('onramp').length === 1 && oc.types[or_ * MAP_W + ocol] === BUILDING_CODE.onramp,
      [rampNo, rampOk, rampRes]);
    // superstrada + superstrada, e superstrada regionale accanto alla strada
    const hw2 = oc.apply([{ type: 'highway', row: or_ + 1, col: ocol }, { type: 'highway', row: or_ + 2, col: ocol - 1 }]);
    const rampHwHw = oc.canPlaceBuilding('onramp', or_ + 2, ocol);
    const hwRegIdx = (or_ + 4) * MAP_W + ocol + 2;
    oc.terrain.tiles[hwRegIdx - 1] = T.HIGHWAY;
    const roadReg = oc.apply([{ type: 'road', row: or_ + 3, col: ocol + 2 }]);
    const rampReg = oc.canPlaceBuilding('onramp', or_ + 4, ocol + 2);
    check('on-ramp: anche superstrada-superstrada e superstrada regionale',
      hw2.changed && rampHwHw.ok && roadReg.changed && rampReg.ok, [rampHwHw, rampReg]);

    // fermate bus, mezzi pubblici nel traffico, sciopero e usura
    const mkTown = () => {
      const c = new City('regione-test', 3, 2);
      c.funds = 500000;
      const A = findBuildable(c, 16, 30);
      const rr = A.r + 6, cc = A.c + 4;
      for (let dy = -1; dy <= 8; dy++) for (let dx = -1; dx <= 26; dx++) {
        const j = (rr + dy) * MAP_W + cc + dx;
        c.terrain.tiles[j] = T.GRASS;
        c.terrain.height[j] = 0.2;
      }
      c.rebuild();
      const ops: Op[] = [];
      for (let dx = 0; dx <= 24; dx++) ops.push({ type: 'road', row: rr + 4, col: cc + dx });
      for (let dx = 0; dx <= 24; dx++) {
        if (dx % 4 === 2) continue;
        ops.push({ type: 'zone', zone: 'r', row: rr + 3, col: cc + dx });
        ops.push({ type: 'zone', zone: 'c', row: rr + 5, col: cc + dx });
      }
      c.apply(ops);
      for (const i of [...c.zoneTiles]) c.promote(i, c.zoneOf(i) === 'c' ? 2 : 1);
      c.simulate([], []);
      return { c, rr, cc };
    };
    const townA = { ...mkTown() };
    const townB = { ...mkTown() };
    const baseTraffic = townA.c.stats.traffic;
    const basePoll = townA.c.stats.pollution;
    const baseExp = townA.c.stats.expenses;
    // fermate bus solo su strada: quella senza strada accanto è rifiutata
    const busNo = townB.c.canPlaceBuilding('busstop', townB.rr + 1, townB.cc + 6);
    const busStops: Op[] = [];
    for (const dx of [2, 6, 10, 14, 18, 22]) busStops.push({ type: 'build', key: 'busstop', row: townB.rr + 3, col: townB.cc + dx });
    const busRes = townB.c.apply(busStops);
    // binario metro sotto le zone e stazione metro accanto
    const subLine: Op[] = [];
    for (let dx = 0; dx <= 24; dx++) subLine.push({ type: 'subwayrail', row: townB.rr, col: townB.cc + dx });
    const subLineRes = townB.c.apply(subLine);
    const stT = townB.c.canPlaceBuilding('subway', townB.rr, townB.cc + 6);
    const stB = townB.c.apply([{ type: 'build', key: 'subway', row: townB.rr, col: townB.cc + 6 }]);
    townA.c.simulate([], []);
    townB.c.simulate([], []);
    const infoB = townB.c.transitInfo();
    check('fermata bus: vuole una strada accanto e si piazza a 150 §',
      !busNo.ok && busNo.message === 'A bus stop needs a street, road or avenue beside it' &&
      busRes.changed && townB.c.findBuildings('busstop').length === 6 &&
      subLineRes.changed && stT.ok && stB.changed && townB.c.findBuildings('subway').length === 1,
      [busNo, busRes, stT, stB]);
    check('mezzi pubblici: bus e metropolitana coprono le zone e riducono traffico e inquinamento',
      infoB.bus > 0.5 && infoB.subway > 0.5 && infoB.share > 0.3 && !infoB.strike &&
      townB.c.stats.traffic < baseTraffic && townB.c.stats.pollution <= basePoll &&
      townB.c.stats.expenses > baseExp,
      [infoB, baseTraffic, townB.c.stats.traffic, basePoll, townB.c.stats.pollution, baseExp, townB.c.stats.expenses]);
    // sciopero: budget trasporti sotto la soglia (meno capacita e niente bus)
    const withTransitTraffic = townB.c.stats.traffic;
    const withTransitExpenses = townB.c.stats.expenses;
    townB.c.knobs[3] = 10;
    const strikeInfo = townB.c.transitInfo();
    townA.c.knobs[3] = 10;
    townA.c.simulate([], []);
    townB.c.simulate([], []);
    const strikeTraffic = townB.c.stats.traffic;
    const strikeExpenses = townB.c.stats.expenses;
    let strikeDialog = false;
    for (let d = 0; d < 210 && !strikeDialog; d++) {
      townB.c.simulate([], []);
      if (townB.c.dialogs.includes('transport_strike')) strikeDialog = true;
    }
    check('sciopero: budget trasporti basso, mezzi fermi e dialogo di sciopero',
      strikeInfo.strike && strikeInfo.share === 0 && strikeDialog &&
      strikeTraffic >= withTransitTraffic && strikeExpenses < withTransitExpenses,
      [strikeInfo, strikeDialog, strikeTraffic, withTransitTraffic, strikeExpenses, withTransitExpenses]);
    townB.c.knobs[3] = 50;
    check('sciopero: alzando il budget i mezzi tornano in servizio', !townB.c.transitInfo().strike);

    // usura delle strade: dopo anni, con budget basso, capacita ridotta e buche
    const wearC = townA.c;
    wearC.generated = 0;
    const wear0 = wearC.roadWear();
    wearC.generated = 365 * 40;
    wearC.knobs[3] = 50;
    const wearMid = wearC.roadWear();
    wearC.knobs[3] = 10;
    const wearLow = wearC.roadWear();
    const hole0 = wearC.roadHoleAt((townA.rr + 4) * MAP_W + townA.cc + 1);
    let holeCount = 0;
    for (let dx = 0; dx <= 24; dx++) if (wearC.roadHoleAt((townA.rr + 4) * MAP_W + townA.cc + dx)) holeCount++;
    check('usura: le strade si consumano con gli anni e con il budget trasporti basso',
      wear0 === 1 && wearMid < 1 && wearLow < wearMid && wearLow >= BALANCE.transit.wearMin &&
      wearC.roadHoleAt((townA.rr + 4) * MAP_W + townA.cc + 1) === hole0 && holeCount > 0,
      [wear0, wearMid, wearLow, holeCount]);

    // ponti: causeway sul tratto corto, sospeso oltre 8 tile d'acqua
    const mkBridge = (span: number) => {
      const c = new City('regione-test', 3, 2);
      c.funds = 500000;
      const A = findBuildable(c, 8, 30);
      const r0 = A.r + 3, c0 = A.c + 3;
      for (let dy = -1; dy <= 5; dy++) for (let dx = -1; dx <= span + 4; dx++) {
        const j = (r0 + dy) * MAP_W + c0 + dx;
        c.terrain.tiles[j] = T.GRASS;
        c.terrain.height[j] = 0.2;
      }
      for (let dx = 1; dx <= span; dx++) {
        const j = r0 * MAP_W + c0 + dx;
        c.terrain.tiles[j] = T.WATER;
        c.terrain.height[j] = 0;
      }
      c.rebuild();
      const ops: Op[] = [];
      for (let dx = 0; dx <= span + 1; dx++) ops.push({ type: 'road', row: r0, col: c0 + dx });
      const res = c.apply(ops);
      return { c, r0, c0, res };
    };
    const shortB = mkBridge(6);
    const longB = mkBridge(12);
    const si = shortB.r0 * MAP_W + shortB.c0 + 3;
    const li = longB.r0 * MAP_W + longB.c0 + 6;
    const sInfo = shortB.c.bridgeInfo(si);
    const lInfo = longB.c.bridgeInfo(li);
    const lFirst = longB.c.bridgeInfo(longB.r0 * MAP_W + longB.c0 + 1);
    const lLast = longB.c.bridgeInfo(longB.r0 * MAP_W + longB.c0 + 12);
    check('ponti: causeway sul tratto corto, sospeso oltre 8 tile d\'acqua',
      shortB.res.changed && longB.res.changed &&
      !!sInfo && sInfo.kind === 'causeway' && sInfo.span === 6 &&
      !!lInfo && lInfo.kind === 'suspended' && lInfo.span === 12 && lInfo.pos === 5 && lInfo.alongRow === false &&
      !!lFirst && lFirst.first && lFirst.kind === 'suspended' &&
      !!lLast && lLast.last && !lInfo.first && !lInfo.last,
      [sInfo, lInfo, lFirst, lLast]);
    const longBytes = await encodeCitySave(longB.c);
    const longBack = await decodeCitySave('regione-test', 3, 2, longBytes);
    check('ponti: il ponte sospeso paga l\'impalcato e resta dopo il salvataggio',
      longB.res.cost === 12 * ROAD_INFO.road.bridge + 2 * ROAD_INFO.road.cost &&
      longBack.bridgeInfo(li)?.kind === 'suspended' && longBack.bridgeInfo(li)?.span === 12,
      [longB.res.cost, longBack.bridgeInfo(li)]);
  }


  // ------------------------------------------- WP-04: utilities, finanze e ambiente
  {
    // mare: solo i seed con l'opzione "sea" hanno acqua salata; laghi e fiumi restano dolci
    const seaSeed = encodeRegionSeed('0123456789abcdef', { ...DEFAULT_REGION_OPTIONS, sea: 0.85, water: 0.6, river: 0.4 });
    let seaSpot: { city: City; r: number; c: number; seaR: number; seaC: number } | null = null;
    const near = [[47, 47], [46, 47], [47, 46], [46, 46], [45, 45], [48, 48], [47, 48], [48, 47], [45, 46], [46, 45]];
    for (const [sx, sy] of near) {
      if (seaSpot) break;
      const ci = new City(seaSeed, sx, sy);
      for (let r = 5; r < MAP_H - 8 && !seaSpot; r++) for (let c = 5; c < MAP_W - 9 && !seaSpot; c++) {
        let ok = true;
        for (let dy = 0; dy < 4 && ok; dy++) for (let dx = 0; dx < 3; dx++) {
          const rr = r + dy, cc = c + dx;
          if (ci.terrain.tiles[rr * MAP_W + cc] === T.SNOW || ci.types[rr * MAP_W + cc] !== 0 ||
              !ci.isBuildable(rr, cc)) { ok = false; break; }
        }
        if (!ok) continue;
        let seaR = -1, seaC = -1, fresh = false;
        for (let dy = -2; dy < 5; dy++) for (let dx = -2; dx < 4; dx++) {
          const rr = r + dy, cc = c + dx;
          if (rr < 0 || cc < 0 || rr >= MAP_H || cc >= MAP_W) continue;
          if (!isWater(ci.terrain.tiles[rr * MAP_W + cc])) continue;
          if (ci.isSeaAt(rr, cc)) { if (seaR < 0) { seaR = rr; seaC = cc; } } else fresh = true;
        }
        if (seaR >= 0 && !fresh) seaSpot = { city: ci, r, c, seaR, seaC };
      }
    }
    // un lago dello stesso seed resta acqua dolce (non è mare)
    let lakeOk = false;
    for (const [sx, sy] of near) {
      if (lakeOk) break;
      const ci = new City(seaSeed, sx, sy);
      for (let r = 0; r < MAP_H && !lakeOk; r++) for (let c = 0; c < MAP_W; c++) {
        if (!isWater(ci.terrain.tiles[r * MAP_W + c]) || ci.isSeaAt(r, c)) continue;
        lakeOk = !isSeaWater(seaSeed, sx * SECTOR_W + c, sy * SECTOR_H + r) && !ci.isSeaAt(r, c);
        break;
      }
    }
    check('mare: il seed con l\'opzione mare ha acqua salata e i laghi restano dolci',
      seaSpot !== null && seaSpot.city.isSeaAt(seaSpot.seaR, seaSpot.seaC) &&
      isSeaWater(seaSeed, seaSpot.city.sx * SECTOR_W + seaSpot.seaC, seaSpot.city.sy * SECTOR_H + seaSpot.seaR) &&
      lakeOk && isSeaWater(seaSeed, 0, 0) === false && !isSeaWater('regione-test', 100, 100),
      seaSpot && [seaSpot.city.sx, seaSpot.city.sy, seaSpot.r, seaSpot.c, seaSpot.seaR, seaSpot.seaC, lakeOk]);

    if (seaSpot) {
      const sc = seaSpot.city;
      sc.funds = 500000;
      // la stazione di pompaggio vuole acqua dolce: sul mare serve il dissalatore
      const pumpOnSea = sc.canPlaceBuilding('pump', seaSpot.r, seaSpot.c);
      const desPlan = sc.canPlaceBuilding('desalination', seaSpot.r, seaSpot.c);
      const tw = sc.apply([{ type: 'tower', row: seaSpot.r + 3, col: seaSpot.c }]);
      const des = sc.apply([{ type: 'desalination', row: seaSpot.r, col: seaSpot.c }]);
      const desB = [...sc.buildings.values()].find((b) => b.key === 'desalination');
      sc.simulate([], []);
      const poweredOk = desB ? sc.siteLayers().waterBuildings.has(desB.o) : false;
      const capPowered = sc.stats.water.cap;
      // senza corrente il dissalatore non produce acqua
      if (desB) sc.apply([{ type: 'bulldoze', row: seaSpot.r + 3, col: seaSpot.c }]);
      sc.simulate([], []);
      const poweredNo = desB ? sc.siteLayers().waterBuildings.has(desB.o) : false;
      const capUnpowered = sc.stats.water.cap;
      check('dissalazione: sul mare si costruisce il dissalatore (1960), non la pompa; rende solo se alimentato',
        !pumpOnSea.ok && /(fresh water|river or the lake)/.test(pumpOnSea.message ?? '') &&
        desPlan.ok && tw.changed && des.changed && !!desB &&
        poweredOk && !poweredNo && capPowered > capUnpowered + 2000,
        [pumpOnSea, desPlan, tw, des, poweredOk, poweredNo, capPowered, capUnpowered]);
    }

    // elettricità: la centrale alimenta entro il suo raggio (96 tile) e la catena
    // fra edifici è di 5 tile; la linea elettrica porta corrente a distanza e
    // irradia 5 tile lungo il percorso
    const ec = new City('regione-test', 20, 20);
    ec.funds = 500000;
    for (let r = 30; r < 200; r++) for (let c = 20; c < 150; c++) {
      ec.terrain.tiles[r * MAP_W + c] = T.GRASS;
      ec.terrain.height[r * MAP_W + c] = 0.2;
    }
    const coalRes = ec.apply([{ type: 'coal', row: 60, col: 24 }]);
    ec.apply([
      { type: 'zone', zone: 'r', row: 60, col: 74 },
      { type: 'zone', zone: 'r', row: 160, col: 24 },
    ]);
    const lay1 = ec.siteLayers();
    const zNear = 60 * MAP_W + 74, zOut = 160 * MAP_W + 24;
    check('elettricità: la centrale alimenta entro il suo raggio (zona a 50 sì, a 98 no)',
      coalRes.changed && lay1.powered[zNear] === 1 && lay1.powered[zOut] === 0,
      [lay1.powered[zNear], lay1.powered[zOut]]);
    const polRes = ec.apply([{ type: 'police', row: 60, col: 118 }]);
    ec.apply([
      { type: 'zone', zone: 'c', row: 60, col: 124 },
      { type: 'zone', zone: 'c', row: 60, col: 126 },
    ]);
    const lay1b = ec.siteLayers();
    const zChain = 60 * MAP_W + 124, zFar = 60 * MAP_W + 126;
    check('elettricità: catena fra edifici entro 5 tile (zona a 5 dalla stazione sì, a 7 no)',
      polRes.changed && lay1b.poweredBuildings.has(60 * MAP_W + 118) &&
      lay1b.powered[zChain] === 1 && lay1b.powered[zFar] === 0,
      [lay1b.poweredBuildings.has(60 * MAP_W + 118), lay1b.powered[zChain], lay1b.powered[zFar]]);
    const wireOps: Op[] = [];
    for (let r = 62; r <= 180; r++) wireOps.push({ type: 'wire', row: r, col: 30 });
    const wireRes = ec.apply(wireOps);
    ec.apply([
      { type: 'zone', zone: 'c', row: 180, col: 35 },
      { type: 'zone', zone: 'c', row: 180, col: 36 },
    ]);
    const lay2 = ec.siteLayers();
    const wz5 = 180 * MAP_W + 35, wz6 = 180 * MAP_W + 36;
    check('elettricità: la linea elettrica porta corrente a distanza e irradia 5 tile',
      wireRes.changed && lay2.powered[wz5] === 1 && lay2.powered[wz6] === 0 &&
      lay2.wireReach[120 * MAP_W + 30] === 1,
      [lay2.powered[wz5], lay2.powered[wz6], lay2.wireReach[120 * MAP_W + 30]]);

    // la catena fra edifici non dipende dall'ordine di costruzione: prima tre
    // giri bastavano solo se gli edifici erano messi nell'ordine giusto, e dopo
    // un caricamento (che li riordina per posizione) la copertura cambiava
    const chainCity = (rev: boolean) => {
      const c = new City('catena', 20, 22);
      c.funds = 500000;
      for (let r = 80; r < 140; r++) for (let cc = 10; cc < 250; cc++) {
        c.terrain.tiles[r * MAP_W + cc] = T.GRASS;
        c.terrain.height[r * MAP_W + cc] = 0.2;
      }
      const ops: Op[] = [{ type: 'coal', row: 100, col: 12 }];
      for (let k = 1; k <= 38; k++) ops.push({ type: 'park', row: 100, col: 12 + k * 5 });
      ops.push({ type: 'zone', zone: 'r', row: 102, col: 205 });
      c.apply(rev ? [ops[0], ...ops.slice(1).reverse()] : ops);
      return c;
    };
    const chF = chainCity(false), chR = chainCity(true);
    const lf = chF.siteLayers(), lr = chR.siteLayers();
    check('elettricità: la catena fra edifici non dipende dall\'ordine di costruzione (stessa copertura su 38 parchi)',
      chF.buildings.size === 39 && chR.buildings.size === 39 &&
      lf.poweredBuildings.size === 39 && lr.poweredBuildings.size === 39 &&
      lf.powered[102 * MAP_W + 205] === 1 && lr.powered[102 * MAP_W + 205] === 1,
      [chF.buildings.size, chR.buildings.size, lf.poweredBuildings.size, lr.poweredBuildings.size,
        lf.powered[102 * MAP_W + 205], lr.powered[102 * MAP_W + 205]]);

    // acqua: la torre annaffia entro il suo raggio (40 tile) e i tubi entro 7
    // tile, non a catena; una fila di tubi staccata dalla torre non annaffia
    const wc = new City('regione-test', 20, 21);
    wc.funds = 500000;
    for (let r = 20; r < 120; r++) for (let c = 20; c < 140; c++) {
      wc.terrain.tiles[r * MAP_W + c] = T.GRASS;
      wc.terrain.height[r * MAP_W + c] = 0.2;
    }
    const towerRes = wc.apply([{ type: 'water', row: 60, col: 30 }]);
    const wp: Op[] = [];
    for (let r = 61; r <= 90; r++) wp.push({ type: 'pipe', row: r, col: 30 });
    for (let c = 31; c <= 60; c++) wp.push({ type: 'pipe', row: 90, col: c });
    for (let c = 100; c <= 110; c++) wp.push({ type: 'pipe', row: 30, col: c });
    const wpRes = wc.apply(wp);
    wc.apply([
      { type: 'zone', zone: 'r', row: 60, col: 68 },
      { type: 'zone', zone: 'r', row: 101, col: 30 },
      { type: 'zone', zone: 'r', row: 90, col: 67 },
      { type: 'zone', zone: 'r', row: 90, col: 68 },
      { type: 'zone', zone: 'r', row: 30, col: 115 },
    ]);
    const wlay = wc.siteLayers();
    const waTowerIn = wlay.watered[60 * MAP_W + 68];
    const waTowerOut = wlay.watered[101 * MAP_W + 30];
    const waPipeIn = wlay.watered[90 * MAP_W + 67];
    const waPipeOut = wlay.watered[90 * MAP_W + 68];
    const waLoose = wlay.watered[30 * MAP_W + 115];
    check('acqua: la torre annaffia entro il suo raggio (40 tile) e i tubi entro 7 tile (non a catena)',
      towerRes.changed && wpRes.changed &&
      waTowerIn === 1 && waTowerOut === 0 && waPipeIn === 1 && waPipeOut === 0 && waLoose === 0 &&
      wlay.wetPipes[75 * MAP_W + 30] === 1 && wlay.wetPipes[30 * MAP_W + 105] === 0,
      [waTowerIn, waTowerOut, waPipeIn, waPipeOut, waLoose, wlay.wetPipes[30 * MAP_W + 105]]);

    // trattamento acque: riduce l'inquinamento dell'acqua
    const envc = new City('regione-test', 20, 22);
    envc.funds = 500000;
    const CA = findBuildable(envc, 22, 30);
    const iz: Op[] = [];
    for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 4; dx++) iz.push({ type: 'zone', zone: 'i', row: CA.r + dy, col: CA.c + dx });
    envc.apply(iz);
    for (const i of [...envc.zoneTiles]) { envc.promote(i, 3); envc.promote(i, 3); }
    const cRow = snap(CA.r + 10, 3);
    envc.apply([{ type: 'coal', row: cRow, col: snap(CA.c, 3) }, { type: 'water', row: cRow, col: snap(CA.c, 3) + 4 }]);
    envc.simulate([], []);
    const pollDirty = envc.stats.waterPollution;
    const trRes = envc.apply([{ type: 'treatment', row: snap(CA.r + 14, 2), col: snap(CA.c, 2) }]);
    envc.simulate([], []);
    const pollClean = envc.stats.waterPollution;
    check('trattamento acque: riduce l\'inquinamento dell\'acqua (industrie sporcano)',
      pollDirty > 15 && trRes.changed && pollClean < pollDirty &&
      buildingType('treatment').year === INVENTIONS.treatment && BALANCE.utilities.treatment.year === 1935,
      [pollDirty, pollClean, trRes]);

    // efficienza delle pompe: l'acqua sporca riduce la produzione, il trattamento la recupera
    let pumpOk = false;
    for (let sx = 0; sx < 4 && !pumpOk; sx++) for (let sy = 0; sy < 4 && !pumpOk; sy++) {
      const ci = new City('regione-test', sx, sy);
      ci.funds = 500000;
      let spot: { r: number; c: number } | null = null;
      for (let r = 14; r < MAP_H - 12 && !spot; r += 2) for (let c = 14; c < MAP_W - 12 && !spot; c += 2) {
        let ok = true;
        for (let dy = 0; dy < 3 && ok; dy++) for (let dx = 0; dx < 3; dx++) {
          const rr = r + dy, cc = c + dx;
          if (ci.terrain.tiles[rr * MAP_W + cc] === T.SNOW || ci.types[rr * MAP_W + cc] !== 0 ||
              !ci.isBuildable(rr, cc)) { ok = false; break; }
        }
        if (!ok) continue;
        let water = false;
        for (let dy = -2; dy < 5 && !water; dy++) for (let dx = -2; dx < 5; dx++) {
          const rr = r + dy, cc = c + dx;
          if (rr < 0 || cc < 0 || rr >= MAP_H || cc >= MAP_W) continue;
          if (isWater(ci.terrain.tiles[rr * MAP_W + cc])) water = true;
        }
        if (water) spot = { r, c };
      }
      if (!spot) continue;
      let ZA: { r: number; c: number };
      try { ZA = findBuildable(ci, 8, 8); } catch { continue; }
      const pb = ci.canPlaceBuilding('pump', spot.r, spot.c);
      const pRes = ci.apply([
        { type: 'pump', row: spot.r, col: spot.c },
        { type: 'tower', row: pb.origin.row, col: pb.origin.col + 2 },
      ]);
      if (!pRes.changed) continue;
      const pz: Op[] = [];
      for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 4; dx++) pz.push({ type: 'zone', zone: 'i', row: ZA.r + dy, col: ZA.c + dx });
      ci.apply(pz);
      for (const i of [...ci.zoneTiles]) { ci.promote(i, 3); ci.promote(i, 3); }
      const pumpB = [...ci.buildings.values()].find((b) => b.key === 'pump');
      ci.simulate([], []);
      const capDirty = ci.stats.water.cap;
      const wpDirty = ci.stats.waterPollution;
      let TB: { r: number; c: number };
      try { TB = findBuildable(ci, 4, 4); } catch { continue; }
      const tr2 = ci.apply([{ type: 'treatment', row: TB.r, col: TB.c }]);
      ci.simulate([], []);
      const capClean = ci.stats.water.cap;
      pumpOk = true;
      check('inquinamento acqua: la pompa sporca rende meno e il trattamento la aiuta',
        wpDirty > 10 && tr2.changed && ci.stats.waterPollution < wpDirty && capClean > capDirty &&
        !!pumpB && ci.siteLayers().waterBuildings.has(pumpB.o),
        [wpDirty, ci.stats.waterPollution, capDirty, capClean]);
    }
    check('inquinamento acqua: trovata una città con la stazione di pompaggio vicino all\'acqua', pumpOk);

    // discarica: capacità per tile, stoccaggio, decomposizione e blocco della ruspa
    const gc = new City('regione-test', 20, 23);
    gc.funds = 500000;
    const GA = findBuildable(gc, 12, 12);
    // strada accanto alla discarica, centrale, torre e case sulla strada: i camion
    // raccolgono solo quello che le strade collegate raggiungono
    const gops: Op[] = [{ type: 'landfill', row: GA.r, col: GA.c }];
    for (let dx = 0; dx <= 10; dx++) gops.push({ type: 'road', row: GA.r + 2, col: GA.c + dx });
    for (let dx = 1; dx <= 9; dx++) gops.push({ type: 'zone', zone: 'r', row: GA.r + 3, col: GA.c + dx });
    gops.push({ type: 'coal', row: GA.r + 5, col: GA.c }, { type: 'water', row: GA.r + 1, col: GA.c + 5 });
    const gres = gc.apply(gops);
    const landfillB = [...gc.buildings.values()].find((b) => b.key === 'landfill');
    const capL = landfillB ? landfillB.bt.size * landfillB.bt.size * BALANCE.rules.garbage.landfillPerTile : 0;
    const lo = landfillB?.o ?? 0;
    const lrow = Math.floor(lo / MAP_W), lcol = lo % MAP_W;
    for (let d = 0; d < 40; d++) { gc.simulate([], []); gc.settleDay(); }
    const fill1 = landfillB ? gc.garbageFills.get(lo) ?? 0 : 0;
    if (landfillB) gc.garbageFills.set(lo, 1000);
    gc.simulate([], []);
    const storedPct = gc.stats.garbageStored;
    const fillMid = landfillB ? gc.garbageFills.get(lo) ?? 0 : 0;
    if (landfillB) gc.garbageFills.set(lo, capL);
    gc.simulate([], []);
    const fillFull = landfillB ? gc.garbageFills.get(lo) ?? 0 : 0;
    const blockFull = gc.apply([{ type: 'bulldoze', row: lrow, col: lcol }]);
    if (landfillB) gc.garbageFills.set(lo, 0.2);
    const clearIt = gc.apply([{ type: 'bulldoze', row: lrow, col: lcol }]);
    check('discarica: capacità 4 × 1.500 unità, stoccaggio, decomposizione e blocco della ruspa',
      gres.changed && !!landfillB && capL === 6000 && fill1 > 0 &&
      fillMid > 1000 && storedPct > 15 && fillFull < capL &&
      Math.abs(fillFull - (capL - capL * BALANCE.rules.garbage.landfillDecay)) < 1 &&
      !blockFull.changed && blockFull.message === 'The landfill still holds garbage' && clearIt.changed,
      [capL, fill1, fillMid, storedPct, fillFull, blockFull, clearIt]);

    // centrali: usura della produzione, sovraccarico, blackout ed esplosione
    const oldPlant = new City('regione-test', 20, 25);
    oldPlant.funds = 1000000;
    const OA = findBuildable(oldPlant, 12, 12);
    const opRes = oldPlant.apply([{ type: 'coal', row: OA.r, col: OA.c }]);
    const coalB = [...oldPlant.buildings.values()].find((b) => b.key === 'coal');
    oldPlant.simulate([], []);
    const capNewPlant = oldPlant.stats.power.cap;
    oldPlant.generated = 365 * 30;
    if (coalB) oldPlant.ages.set(coalB.o, 0);
    oldPlant.simulate([], []);
    const capOldPlant = oldPlant.stats.power.cap;

    const uc = new City('regione-test', 20, 24);
    uc.funds = 1000000;
    const UA = findBuildable(uc, 46, 46);
    const uz: Op[] = [];
    for (let dy = 0; dy < 40; dy++) for (let dx = 0; dx < 40; dx++) uz.push({ type: 'zone', zone: 'i', row: UA.r + dy, col: UA.c + dx });
    uc.apply(uz);
    for (const i of [...uc.zoneTiles]) { uc.promote(i, 3); uc.promote(i, 3); }
    uc.simulate([], []);
    const stress1 = uc.powerStress;
    const noBlackout = uc.stats.blackout;
    uc.powerStress = BALANCE.rules.powerStress.blackoutDays - 1;
    uc.simulate([], []);
    const blackoutOn = uc.stats.blackout;
    const suppliedDark = uc.stats.power.supplied;
    const demandDark = uc.stats.power.demand;
    check('centrali: l\'usura abbassa la produzione e il sovraccarico porta al blackout',
      opRes.changed && !!coalB && capOldPlant < capNewPlant &&
      stress1 >= 1 && !noBlackout && blackoutOn && suppliedDark < demandDark &&
      BALANCE.rules.powerStress.blackoutDays === 60 && BALANCE.rules.powerStress.explodeDays === 120,
      [capNewPlant, capOldPlant, stress1, noBlackout, blackoutOn, suppliedDark, demandDark]);

    const xc = new City('regione-test', 20, 26);
    xc.funds = 1000000;
    const XA = findBuildable(xc, 50, 46);
    const xz: Op[] = [];
    for (let dy = 0; dy < 40; dy++) for (let dx = 0; dx < 40; dx++) xz.push({ type: 'zone', zone: 'i', row: XA.r + dy, col: XA.c + dx });
    xc.apply(xz);
    for (const i of [...xc.zoneTiles]) { xc.promote(i, 3); xc.promote(i, 3); }
    const xcoal = xc.apply([{ type: 'coal', row: XA.r + 42, col: XA.c }]);
    xc.powerStress = BALANCE.rules.powerStress.explodeDays - 1;
    xc.simulate([], []);
    const exploded = xc.rebuildQueue.some((q) => q.key === 'coal');
    check('centrali: dopo 120 giorni di sovraccarico esplode una centrale e il contatore si azzera',
      xcoal.changed && exploded && xc.powerStress === 0 && xc.findBuildings('coal').length === 0,
      [xcoal, exploded, xc.powerStress, xc.findBuildings('coal').length]);

    // prestiti: importo, massimo 3, rata mensile, rimborso, quote sui ricavi e proiezione
    const lc = new City('regione-test', 20, 27);
    lc.funds = 20000;
    // reddito della città: la rata non può superare il 25% dei ricavi
    lc.stats.income = 1600;
    const tooSmall = lc.takeLoan(500);
    const tooBig = lc.takeLoan(60000);
    const l1 = lc.takeLoan(10000);
    const fundsAfter = lc.funds;
    const l2 = lc.takeLoan(20000);
    const l3 = lc.takeLoan(30000);
    const l4 = lc.takeLoan(5000);
    const pay = lc.loans[0]?.payment ?? 0;
    const principal0 = lc.loans[0]?.principal ?? 0;
    const others = new City('regione-test', 20, 28);
    others.funds = 20000;
    lc.simulate([], []);
    others.simulate([], []);
    for (let d = 0; d < 3; d++) { lc.simulate([], []); others.simulate([], []); }
    const loan0 = lc.loans[0];
    const expLoan = lc.stats.expenses;
    const expPlain = others.stats.expenses;
    const proj = lc.yearProjection();
    const projOk = proj === Math.round((lc.stats.income - lc.stats.expenses) * 4 * (12 - lc.month));
    const principalBefore = loan0?.principal ?? 0;
    const fundsBeforeRepay = lc.funds;
    const repaid = lc.repayLoan(0);
    // con i ricavi della città la rata non può superare il 25% delle entrate
    const shareRefused = lc.takeLoan(40000);
    check('prestiti: 1.000–50.000 §, massimo 3, rata mensile nel bilancio, rimborso e quota sui ricavi',
      !tooSmall.ok && !tooBig.ok && l1.ok && l2.ok && l3.ok && !l4.ok &&
      lc.loans.length === 2 && fundsAfter === 30000 && pay > 0 && principal0 === 10000 &&
      !!loan0 && loan0.monthsLeft === BALANCE.finance.loans.months - 1 && loan0.principal < principal0 &&
      expLoan > expPlain && projOk && !shareRefused.ok && /25%/.test(shareRefused.message ?? '') &&
      repaid && lc.funds === fundsBeforeRepay - principalBefore && lc.loans.length === 2,
      [tooSmall, tooBig, l1, l2, l3, l4, loan0, expLoan, expPlain, proj, shareRefused, repaid]);

    // prestiti a città nuova: il reddito non è ancora stato calcolato (0 §/giorno)
    const freshL = new City('regione-test', 20, 32);
    const freshBig = freshL.takeLoan(50000);
    const freshSmall = freshL.takeLoan(1000);
    freshL.simulate([], []);
    const freshInc = freshL.stats.income;
    const dayLoan = freshL.takeLoan(1300);
    const tooRisky = freshL.takeLoan(1400);
    check('prestiti: a città nuova la rata oltre il 25% viene rifiutata',
      !freshBig.ok && /no income yet/.test(freshBig.message ?? '') && /25%/.test(freshBig.message ?? '') &&
      /2,220/.test(freshBig.message ?? '') && /raise income to/.test(freshBig.message ?? '') &&
      !freshSmall.ok && /no income yet/.test(freshSmall.message ?? '') && /44/.test(freshSmall.message ?? '') &&
      freshL.loans.length === 1 && freshInc === 59 && dayLoan.ok && !tooRisky.ok &&
      /25%/.test(tooRisky.message ?? '') && /64/.test(tooRisky.message ?? '') &&
      /raise income to/.test(tooRisky.message ?? ''),
      [freshBig, freshSmall, freshInc, dayLoan, tooRisky]);

    // ordinanze, tasse col valore del terreno e business deals
    const plainF = new City('regione-test', 20, 29);
    plainF.funds = 500000;
    findBuildable(plainF, 14, 14);
    const parkF = new City('regione-test', 20, 30);
    parkF.funds = 500000;
    const KF = findBuildable(parkF, 14, 14);
    const PR = snap(KF.r, 2) + 2, PC = snap(KF.c, 2) + 2;
    const parkOps: Op[] = [];
    for (let k2 = 0; k2 < 4; k2++) parkOps.push({ type: 'park', row: PR + (k2 % 2) * 2, col: PC + Math.floor(k2 / 2) * 2 });
    const pRes = parkF.apply(parkOps);
    plainF.simulate([], []);
    parkF.simulate([], []);
    const lvPlain = plainF.stats.landValue, lvPark = parkF.stats.landValue;
    const incPlain = plainF.stats.income, incPark = parkF.stats.income;
    plainF.knobs.fill(0);
    plainF.simulate([], []);
    const expZero = plainF.stats.expenses, incZero = plainF.stats.income;
    plainF.knobs.fill(100);
    plainF.simulate([], []);
    const expFull = plainF.stats.expenses, incFull = plainF.stats.income;
    plainF.knobs.fill(50);
    plainF.business = 0;
    plainF.simulate([], []);
    const incBiz0 = plainF.stats.income;
    plainF.business = 2;
    plainF.simulate([], []);
    const incBiz2 = plainF.stats.income;
    check('finanze: ordinanze con costo e incasso, tasse col valore del terreno, business deals',
      pRes.changed && lvPark > lvPlain && incPark > incPlain &&
      expFull > expZero && incFull > incZero && incBiz2 > incBiz0 &&
      BALANCE.finance.businessDealDaily > 0 && Object.keys(BALANCE.finance.ordinances).length === 19,
      [lvPlain, lvPark, incPlain, incPark, expZero, expFull, incZero, incFull, incBiz0, incBiz2]);

    // invenzioni e catalogo: trattamento 1935, dissalazione 1960, termovalorizzatore 2000, microonde 2020
    const early = new City('regione-test', 20, 31, undefined, undefined, 1, 1, { startYear: 1950 });
    const earlyDes = early.canPlaceBuilding('desalination', 100, 100);
    const earlyWte = early.canPlaceBuilding('wte', 100, 100);
    const earlyTr = new City('regione-test', 20, 31, undefined, undefined, 1, 1, { startYear: 1934 }).canPlaceBuilding('treatment', 100, 100);
    const earlyMw = early.canPlaceBuilding('microwave', 100, 100);
    check('invenzioni: trattamento 1935, dissalazione 1960, termovalorizzatore 2000, microonde 2020',
      inventionYear('treatment') === 1935 && inventionYear('desalination') === 1960 &&
      inventionYear('wte') === INVENTIONS.waste_to_energy && inventionYear('microwave') === 2020 &&
      earlyDes.message === 'Not invented yet (available in 1960)' &&
      earlyWte.message === 'Not invented yet (available in 2000)' &&
      earlyTr.message === 'Not invented yet (available in 1935)' &&
      earlyMw.message === 'Not invented yet (available in 2020)' &&
      buildingType('microwave').power > buildingType('nuclear').power &&
      buildingType('microwave').power < buildingType('fusion').power &&
      buildingType('wte').power > 0 && buildingType('treatment').power < 0 &&
      buildingType('desalination').water > buildingType('pump').water &&
      BUILDING_CODE.microwave === 54 && BUILDING_CODE.desalination === 55 &&
      BUILDING_CODE.treatment === 56 && BUILDING_CODE.wte === 57 &&
      BUILDINGS.microwave.category === 'power' && BUILDINGS.desalination.category === 'water' &&
      BUILDINGS.treatment.category === 'water' && BUILDINGS.wte.category === 'utility',
      [inventionYear('treatment'), earlyDes, earlyWte, earlyTr, earlyMw]);

    // salvataggio: prestiti, rifiuti in discarica e sovraccarico restano
    lc.powerStress = 7;
    lc.garbageFills.set(12345, 321);
    const st4 = JSON.parse(JSON.stringify(stateOf(lc)));
    const back4 = new City('regione-test', 20, 27);
    applyState(back4, st4);
    check('salvataggio: prestiti, discarica e sovraccarico restano dopo il reload',
      back4.loans.length === lc.loans.length &&
      back4.loans[0].principal === Math.round(lc.loans[0].principal) &&
      back4.garbageFills.get(12345) === 321 && back4.powerStress === 7 &&
      back4.stats.waterPollution === lc.stats.waterPollution &&
      back4.stats.garbageStored === lc.stats.garbageStored &&
      back4.stats.blackout === lc.stats.blackout,
      [back4.loans, back4.garbageFills.get(12345), back4.powerStress]);
  }

  // punto 1 gameplay (terza tornata): tesoro e bilancio giornaliero
  {
    // città di partenza: entrate sopra le uscite; due giorni di settleDay sommano il bilancio intero
    const tc = new City('regione-test', 21, 5);
    tc.applyStarterTown('hamlet');
    // il paese cresce per 30 giorni: ora le entrate superano le uscite
    for (let d = 0; d < 30; d++) { tc.simulate([], []); tc.settleDay(); }
    tc.simulate([], []);
    const start = tc.funds;
    const net1 = tc.stats.income - tc.stats.expenses;
    const applied1 = tc.settleDay();
    const after1 = tc.funds;
    tc.simulate([], []);
    const net2 = tc.stats.income - tc.stats.expenses;
    const applied2 = tc.settleDay();
    check('tesoro: ogni giorno aggiunge entrate − uscite del bilancio',
      net1 > 0 && applied1 === net1 && after1 === start + net1 &&
      applied2 === net2 && Math.abs(tc.funds - (start + net1 + net2)) < 1e-6 &&
      Math.abs(tc.funds - (start + (net1 + net2) / 24)) > 100,
      [net1, net2, start, tc.funds]);
    // città vuota: solo uscite base (capacità di riserva), il tesoro scende di giorno in giorno
    const empty = new City('regione-test', 21, 6);
    empty.simulate([], []);
    const eStart = empty.funds;
    const eInc = empty.stats.income, eExp = empty.stats.expenses;
    const eNet = eInc - eExp;
    const eApplied = empty.settleDay();
    empty.simulate([], []);
    const eFunds2 = empty.funds;
    check('tesoro: senza impianti le uscite base superano le entrate e il tesoro scende',
      eInc === 59 && eExp === 132 && eNet === -73 && eApplied === eNet &&
      empty.funds === eStart + eNet &&
      eFunds2 === empty.funds && empty.yearProjection() < 0,
      [eInc, eExp, eNet, eStart, empty.funds, empty.yearProjection()]);

    // punto 4 gameplay (quarta tornata): ordinanze spente all'avvio
    {
      const nw = new City('regione-test', 21, 6);
      const off = nw.knobs.slice(13).every((v) => v === 0);
      const ordCost = (c: City) => {
        let sum = 0;
        for (let i = 13; i <= 31; i++) sum += (BALANCE.finance.ordinances[i]?.cost ?? 0) * ((c.knobs[i] ?? 0) / 100);
        return sum;
      };
      const before = ordCost(nw);
      nw.simulate([], []);
      const s = nw.stats;
      check('ordinanze: a città nuova tutte le 19 ordinanze sono spente (knob 13..31 a zero) e il costo del giorno 1 è quello base',
        off && nw.knobs.length === 32 && nw.knobs.slice(0, 9).every((v) => v === 50) &&
        nw.knobs.slice(9, 13).every((v) => v === 0) && before === 0 &&
        s.income === 59 && s.expenses === 132 && s.income - s.expenses === -73 &&
        nw.yearProjection() === Math.round((s.income - s.expenses) * 4 * (12 - nw.month)),
        [nw.knobs.slice(13), s.income, s.expenses, before]);
    }
  }

  // punto 2 gameplay (terza tornata): fondi controllati in ogni acquisto
  {
    const fc = new City('regione-test', 21, 7);
    const fa = findBuildable(fc, 16, 16);
    for (let r = fa.r - 2; r < fa.r + 16; r++) for (let c = fa.c - 2; c < fa.c + 16; c++) {
      fc.terrain.tiles[r * MAP_W + c] = T.GRASS;
      fc.terrain.height[r * MAP_W + c] = 0.2;
    }
    // strade: con 35 § si posano 3 tratti da 10 § e il quarto è rifiutato
    fc.funds = 35;
    const rOps: Op[] = [];
    for (let k = 0; k < 10; k++) rOps.push({ type: 'road', row: fa.r + 2, col: fa.c + k });
    const rRes = fc.apply(rOps);
    const roadsBuilt = rOps.filter((op) => fc.types[op.row * MAP_W + op.col] === CODE.road).length;
    check('fondi: le strade costano solo se il tesoro basta (mai sotto zero)',
      rRes.changed && rRes.cost === 30 && roadsBuilt === 3 && fc.funds === 5 &&
      rRes.message === 'Insufficient funds (10)' && fc.funds >= 0,
      [rRes, roadsBuilt, fc.funds]);
    // zone: con 25 § si posano 2 zone da 10 §, la terza no
    fc.funds = 25;
    const zRes = fc.apply([
      { type: 'zone', zone: 'r', row: fa.r + 3, col: fa.c },
      { type: 'zone', zone: 'r', row: fa.r + 3, col: fa.c + 1 },
      { type: 'zone', zone: 'r', row: fa.r + 3, col: fa.c + 2 },
    ]);
    const zBuilt = [0, 1, 2].filter((k) => isZoneCode(fc.types[(fa.r + 3) * MAP_W + fa.c + k])).length;
    check('fondi: le zone si posano solo con i fondi necessari',
      zRes.changed && zRes.cost === 20 && zBuilt === 2 && fc.funds === 5 &&
      zRes.message === 'Insufficient funds (10)', [zRes, zBuilt, fc.funds]);
    // reti: cavo e tubo a 5 § l'uno, solo finché il tesoro basta
    fc.funds = 12;
    const wRes = fc.apply([{ type: 'wire', row: fa.r + 4, col: fa.c }]);
    const pRes = fc.apply([{ type: 'pipe', row: fa.r + 4, col: fa.c + 1 }]);
    const w2Res = fc.apply([{ type: 'wire', row: fa.r + 4, col: fa.c + 2 }]);
    check('fondi: cavo e tubo si pagano a tile e si fermano quando il tesoro è corto',
      wRes.changed && wRes.cost === 5 && pRes.changed && pRes.cost === 5 && fc.funds === 2 &&
      !w2Res.changed && w2Res.message === 'Insufficient funds (5)' &&
      fc.wires[(fa.r + 4) * MAP_W + fa.c] === 1 && fc.pipes[(fa.r + 4) * MAP_W + fa.c + 1] === 1 &&
      fc.wires[(fa.r + 4) * MAP_W + fa.c + 2] === 0, [wRes, pRes, w2Res, fc.funds]);
    // paesaggio: alzare a 6 §, alberi a 12 §
    fc.funds = 5;
    const tRes = fc.apply([{ type: 'raise', row: fa.r + 6, col: fa.c }]);
    fc.funds = 6;
    const tRes2 = fc.apply([{ type: 'raise', row: fa.r + 6, col: fa.c }]);
    const tTree = fc.terrainCheck('tree', fa.r + 7, fa.c);
    check('fondi: il paesaggio (alzare, alberi) controlla il costo',
      !tRes.changed && tRes.message === 'Insufficient funds (6)' &&
      tRes2.changed && tRes2.cost === 6 && fc.funds === 0 &&
      !tTree.ok && tTree.message === 'Insufficient funds (12)', [tRes, tRes2, tTree]);
    // de-zone e ruspa: con 0 § non toccano nulla
    fc.funds = 0;
    const bRes = fc.apply([{ type: 'bulldoze', row: fa.r + 3, col: fa.c }]);
    const dRes = fc.apply([{ type: 'dezone', row: fa.r + 3, col: fa.c }]);
    check('fondi: anche de-zone e ruspa controllano il tesoro',
      !bRes.changed && bRes.message === 'Insufficient funds (1)' &&
      !dRes.changed && dRes.message === 'Insufficient funds (1)' && fc.funds === 0 &&
      isZoneCode(fc.types[(fa.r + 3) * MAP_W + fa.c]), [bRes, dRes, fc.funds]);

    // due edifici in un solo apply: il secondo non supera il tesoro
    const dc = new City('regione-test', 21, 8);
    const da = findBuildable(dc, 20, 20);
    dc.funds = 6000;
    const dRes2 = dc.apply([
      { type: 'build', key: 'coal', row: da.r + 4, col: da.c + 4 },
      { type: 'build', key: 'coal', row: da.r + 10, col: da.c + 10 },
    ]);
    check('fondi: due edifici in un solo apply non superano il tesoro',
      dRes2.changed && dRes2.cost === 4000 && dc.countBuildings('coal') === 1 &&
      dc.funds === 2000 && dRes2.message === 'Insufficient funds (4,000)',
      [dRes2, dc.countBuildings('coal'), dc.funds]);

    // costo vivo dell'anteprima (opsCost): combacia con quanto poi paga apply
    const pc = new City('regione-test', 21, 9);
    const pa = findBuildable(pc, 16, 16);
    for (let r = pa.r - 2; r < pa.r + 16; r++) for (let c = pa.c - 2; c < pa.c + 16; c++) {
      pc.terrain.tiles[r * MAP_W + c] = T.GRASS;
      pc.terrain.height[r * MAP_W + c] = 0.2;
    }
    pc.funds = 100000;
    const plan: Op[] = [
      { type: 'road', row: pa.r + 2, col: pa.c }, { type: 'road', row: pa.r + 2, col: pa.c + 1 },
      { type: 'zone', zone: 'r', row: pa.r + 3, col: pa.c }, { type: 'zone', zone: 'r', row: pa.r + 3, col: pa.c + 1 },
      { type: 'wire', row: pa.r + 4, col: pa.c }, { type: 'pipe', row: pa.r + 4, col: pa.c + 1 },
      { type: 'raise', row: pa.r + 6, col: pa.c },
    ];
    const est = pc.opsCost(plan);
    const beforeP = pc.funds;
    const got = pc.apply(plan);
    check('fondi: il costo dell\'anteprima (opsCost) combacia con quanto paga apply',
      est === got.cost && est === 10 + 10 + 10 + 10 + 5 + 5 + 6 &&
      beforeP - pc.funds === est, [est, got.cost, beforeP - pc.funds]);
  }

  // punto 3 gameplay (terza tornata): budget dei servizi con efficacia
  {
    const bc = new City('regione-test', 21, 10);
    const ba = findBuildable(bc, 30, 90);
    for (let r = ba.r - 2; r < ba.r + 32; r++) for (let c = ba.c - 2; c < ba.c + 92; c++) {
      bc.terrain.tiles[r * MAP_W + c] = T.GRASS;
      bc.terrain.height[r * MAP_W + c] = 0.2;
    }
    bc.funds = 1000000;
    const bOps: Op[] = [];
    for (let dr = 0; dr < 3; dr++) for (let dc = 0; dc < 9; dc++) {
      bOps.push({ type: 'zone', zone: 'r', row: ba.r + 4 + dr, col: ba.c + 10 + dc });
      bOps.push({ type: 'zone', zone: 'r', row: ba.r + 4 + dr, col: ba.c + 70 + dc });
    }
    // scuola, ospedale e parco accanto al primo gruppo: coprono solo metà delle zone
    bOps.push({ type: 'school', row: ba.r + 5, col: ba.c + 13 });
    bOps.push({ type: 'hospital', row: ba.r + 8, col: ba.c + 13 });
    bOps.push({ type: 'park', row: ba.r + 2, col: ba.c + 15 });
    const bRes = bc.apply(bOps);
    const covSchool = bc.zoneCoverageOf('school');
    const snapBudget = () => ({
      exp: bc.stats.expenses, edu: bc.stats.education, life: bc.stats.lifeExpectancy,
      aura: bc.stats.aura, appr: bc.stats.approval, eqY: bc.stats.eqYoung, eqA: bc.stats.eqAdult,
    });
    bc.knobs[6] = 50; bc.knobs[7] = 50; bc.knobs[8] = 50;
    bc.simulate([], []);
    const mid = snapBudget();
    // al 50% k = 1,0: la copertura resta quella di sempre (base + scuola × 0,45)
    check('budget: al 50% la copertura resta quella di prima',
      bRes.changed && covSchool > 0.2 && covSchool < 0.8 &&
      BALANCE.finance.knobMin + 0.5 * BALANCE.finance.knobRange === 1 &&
      mid.edu === Math.round((0.25 + covSchool * 0.45) * 100) &&
      mid.life > 59 && mid.life < 90,
      [covSchool, mid]);
    bc.knobs[6] = 100; bc.knobs[7] = 100; bc.knobs[8] = 100;
    bc.simulate([], []);
    const hi = snapBudget();
    bc.knobs[6] = 0; bc.knobs[7] = 0; bc.knobs[8] = 0;
    bc.simulate([], []);
    const lo = snapBudget();
    check('budget: sanità, istruzione e parchi al 100% danno più copertura, allo 0% meno',
      hi.edu > mid.edu && mid.edu > lo.edu &&
      hi.life > mid.life && mid.life > lo.life &&
      hi.aura > mid.aura && mid.aura > lo.aura &&
      hi.eqY > mid.eqY && hi.eqA > mid.eqA && lo.eqY < mid.eqY && lo.eqA < mid.eqA &&
      hi.appr > mid.appr && mid.appr > lo.appr &&
      hi.exp > mid.exp && mid.exp > lo.exp &&
      hi.edu === Math.round((0.25 + 0.45 * Math.min(1, covSchool * 1.6)) * 100) &&
      lo.edu === Math.round((0.25 + 0.45 * covSchool * 0.4) * 100),
      [mid, hi, lo, covSchool]);
  }


  // ------------------------------------------- WP-05: pianificazione, servizi civici e HEA
  {
    // catalogo: nuovi edifici civici con codici liberi e misure valide
    const newKeys = ['jail', 'college', 'small_park', 'large_park', 'fountain', 'park_pond', 'playground', 'marina', 'zoo', 'sports_park'] as const;
    const nbOk = newKeys.every((k) => !!BUILDINGS[k] && BUILDINGS[k].category === 'civic' && BUILDING_CODE[k] >= 63 && BUILDING_CODE[k] < 100 &&
      !!BUILDINGS[k].label && !!BUILDINGS[k].desc && BALANCE.buildings[k].radius > 0);
    check('servizi civici: dieci nuovi edifici (carcere, college, parchi, fontana, stagno, parco giochi, marina, zoo, parco sportivo)',
      nbOk && BUILDING_CODE.jail === 63 && BUILDING_CODE.sports_park === 72 &&
      BALANCE.buildings.jail.capacity === 500 && BALANCE.buildings.zoo.jobs === 160,
      newKeys.map((k) => [k, BUILDING_CODE[k], BUILDINGS[k]?.cost]));

    // ogni nuovo edificio si piazza su terra edificabile (la marina vuole l'acqua accanto)
    const cc = new City('regione-test', 24, 1);
    cc.funds = 500000;
    const CA = findBuildable(cc, 40, 32);
    const placeOps: Op[] = [];
    const cr = Math.ceil((CA.r + 1) / 12) * 12, ccol = Math.ceil((CA.c + 1) / 12) * 12;
    const spots: Record<string, { row: number; col: number }> = {};
    let slot = 0;
    for (const k of newKeys) {
      const sz = BUILDINGS[k].size;
      if (k === 'marina') continue;
      const r = snap(cr + Math.floor(slot / 3) * 8, sz), c = snap(ccol + (slot % 3) * 8, sz);
      slot++;
      spots[k] = { row: r, col: c };
      placeOps.push({ type: 'build', key: k, row: r, col: c });
    }
    const placed = cc.apply(placeOps);
    const placedCount = newKeys.filter((k) => k === 'marina' || cc.findBuildings(k).length === 1).length;
    check('servizi civici: gli edifici nuovi si piazzano con la loro impronta',
      placed.changed && placedCount === 10, [placed, placedCount, spots]);

    // marina: vuole l'acqua accanto (non si costruisce lontano dall'acqua)
    const dryMarina = cc.canPlaceBuilding('marina', CA.r, CA.c);
    let marinaOk = false;
    for (let sx = 0; sx < 4 && !marinaOk; sx++) for (let sy = 0; sy < 4 && !marinaOk; sy++) {
      const ci = new City('regione-test', sx, sy);
      ci.funds = 500000;
      let spot: { r: number; c: number } | null = null;
      for (let r = 12; r < MAP_H - 14 && !spot; r += 2) for (let c = 12; c < MAP_W - 14; c += 2) {
        let ok = true;
        for (let dy = 0; dy < 2 && ok; dy++) for (let dx = 0; dx < 2; dx++) {
          const rr = r + dy, ccc = c + dx;
          if (!ci.isBuildable(rr, ccc) || ci.terrain.tiles[rr * MAP_W + ccc] === T.SNOW || ci.types[rr * MAP_W + ccc] !== 0) { ok = false; break; }
        }
        if (!ok) continue;
        let water = false;
        for (let dy = -2; dy < 4 && !water; dy++) for (let dx = -2; dx < 4; dx++) {
          const rr = r + dy, ccc = c + dx;
          if (rr < 0 || ccc < 0 || rr >= MAP_H || ccc >= MAP_W) continue;
          if (isWater(ci.terrain.tiles[rr * MAP_W + ccc])) water = true;
        }
        if (water) spot = { r, c };
      }
      if (!spot) continue;
      const plan = ci.canPlaceBuilding('marina', spot.r, spot.c);
      const res = ci.apply([{ type: 'marina', row: spot.r, col: spot.c }]);
      marinaOk = true;
      check('marina: vuole l\'acqua accanto e si piazza sul posto giusto',
        !dryMarina.ok && dryMarina.message === 'A marina must be near water' && plan.ok && res.changed &&
        ci.findBuildings('marina').length === 1, [dryMarina, plan, res]);
    }
    check('marina: trovato un posto vicino all\'acqua', marinaOk);

    // zone speciali: discarica a zona (misura minima 2×2, capacità per tile, blocco ruspa e de-zone)
    const lz = new City('regione-test', 24, 2);
    lz.funds = 500000;
    const LA = findBuildable(lz, 16, 16);
    const LR = snap(LA.r, 2) + 2, LC = snap(LA.c, 2) + 2;
    // strada accanto e zona discarica 3×3
    lz.apply([{ type: 'road', row: LR + 3, col: LC }, { type: 'road', row: LR + 3, col: LC + 1 }, { type: 'road', row: LR + 3, col: LC + 2 }]);
    const smallLz = lz.canPlaceSpecial('landfill', LR, LC, LR, LC);
    const noRoadLz = lz.canPlaceSpecial('landfill', LR + 5, LC, LR + 6, LC + 1);
    const lzOps: Op[] = [];
    for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) lzOps.push({ type: 'special', kind: 'landfill', row: LR + dy, col: LC + dx });
    const lzRes = lz.apply(lzOps);
    const lzAreas = lz.specialAreas();
    const lzArea = lzAreas[0];
    const lzTile = LR * MAP_W + LC;
    const lzIsSpecial = isSpecialCode(lz.types[lzTile]) && specialOfCode(lz.types[lzTile]) === 'landfill';
    // case sulla strada, torre e centrale: i camion della discarica a zona
    // raccolgono quello che le strade collegate raggiungono
    lz.apply([
      { type: 'zone', zone: 'r', row: LR + 4, col: LC }, { type: 'zone', zone: 'r', row: LR + 4, col: LC + 1 },
      { type: 'zone', zone: 'r', row: LR + 4, col: LC + 2 }, { type: 'water', row: LR + 3, col: LC + 3 },
      { type: 'coal', row: LR + 6, col: LC + 4 },
    ]);
    for (let d = 0; d < 40; d++) { lz.simulate([], []); lz.settleDay(); }
    const lzFill = lzArea ? lz.garbageFills.get(lzArea.o) ?? 0 : 0;
    const lzBlock = lz.apply([{ type: 'bulldoze', row: LR, col: LC }]);
    const lzDeBlock = lz.apply([{ type: 'dezone', row: LR + 1, col: LC + 1 }]);
    // discarica piena: capacità = 9 tile × 1.500 unità, niente prelievo, solo decomposizione
    if (lzArea) lz.garbageFills.set(lzArea.o, 9 * BALANCE.rules.garbage.landfillPerTile);
    lz.simulate([], []);
    const lzFull = lzArea ? lz.garbageFills.get(lzArea.o) ?? 0 : 0;
    if (lzArea) lz.garbageFills.set(lzArea.o, 0.2);
    const lzClear = lz.apply([{ type: 'bulldoze', row: LR, col: LC }]);
    check('discarica a zona: 3×3 (minimo 2×2), capacità 1.500 per tile, blocco ruspa e de-zone con rifiuti',
      lzIsSpecial && SPECIAL_CODES.landfill === 60 &&
      !smallLz.ok && /at least 2×2/.test(smallLz.message ?? '') && !noRoadLz.ok && /street, road or avenue/.test(noRoadLz.message ?? '') &&
      lzRes.changed && lzAreas.length === 1 && lzArea.kind === 'landfill' && lzArea.tiles.length === 9 &&
      lzFill > 0 && !lzBlock.changed && lzBlock.message === 'The landfill still holds garbage' &&
      !lzDeBlock.changed && lzDeBlock.message === 'The landfill still holds garbage' &&
      Math.abs(lzFull - (9 * 1500 - 9 * 1500 * BALANCE.rules.garbage.landfillDecay)) < 2 && lzClear.changed &&
      !isSpecialCode(lz.types[lzTile]),
      [smallLz, noRoadLz, lzRes, lzAreas.length, lzFill, lzBlock, lzDeBlock, lzFull, lzClear]);

    // rifiuti: le strutture raccolgono sulla strada tutto quello attaccato alle
    // strade collegate (senza strada, o con strade scollegate, non raccolgono)
    {
      type GWhere = 'street' | 'none' | 'other' | 'link';
      const gtown = (where: GWhere) => {
        const c = new City('road1', 0, 0);
        c.funds = 1000000;
        for (let r = 20; r < 160; r++) for (let cc = 20; cc < 160; cc++) {
          c.terrain.tiles[r * MAP_W + cc] = T.GRASS;
          c.terrain.height[r * MAP_W + cc] = 0.2;
        }
        const ops: Op[] = [];
        for (let cc = 40; cc <= 70; cc++) ops.push({ type: 'road', row: 60, col: cc });
        for (let r = 61; r <= 63; r++) for (let cc = 41; cc <= 59; cc++) ops.push({ type: 'zone', zone: 'r', density: 0, row: r, col: cc });
        ops.push({ type: 'coal', row: 50, col: 41 }, { type: 'water', row: 50, col: 47 });
        if (where === 'street') ops.push({ type: 'landfill', row: 61, col: 62 });
        if (where === 'none') ops.push({ type: 'landfill', row: 80, col: 41 });
        if (where === 'other' || where === 'link') {
          for (let cc = 40; cc <= 46; cc++) ops.push({ type: 'road', row: 90, col: cc });
          ops.push({ type: 'landfill', row: 88, col: 43 });
          if (where === 'link') for (let r = 60; r <= 90; r++) ops.push({ type: 'road', row: r, col: 46 });
        }
        c.apply(ops);
        for (let d = 0; d < 60; d++) {
          c.simulate([], []);
          c.settleDay();
          for (const dlg of [...c.dialogs]) c.resolveDialog(dlg, false);
        }
        const L = c.siteLayers();
        const lf = c.findBuildings('landfill')[0];
        return {
          c, L, lf, zones: c.zoneTiles.length,
          reached: c.zoneTiles.filter((i) => L.garbageCover[i] === 1).length,
          fill: lf ? c.garbageFills.get(lf.o) ?? 0 : -1, garbage: c.stats.garbage, pop: c.stats.population,
        };
      };
      const gs = gtown('street'), gn = gtown('none'), go = gtown('other'), gl = gtown('link');
      check('rifiuti: la struttura raccoglie sulla strada tutto quello attaccato (senza strada o scollegata resta a secco)',
        gs.zones === 57 && gs.reached === gs.zones && gs.fill > 0 && gs.garbage === 12 && gs.pop === 2394 &&
        gn.reached === 0 && gn.fill === 0 && gn.garbage === 20 &&
        go.reached === 0 && go.fill === 0 && go.garbage === 20 &&
        gl.zones === 54 && gl.reached === gl.zones && gl.fill > 0 && gl.garbage === 11 &&
        gs.garbage < gn.garbage && gl.garbage < go.garbage &&
        !!gs.lf && gs.L.garbageCover[gs.lf.o] === 1 && !!gn.lf && gn.L.garbageCover[gn.lf.o] === 0 &&
        !!go.lf && go.L.garbageCover[go.lf.o] === 1,
        [gs.reached, gs.zones, gs.fill, gs.garbage, gn.reached, gn.fill, gn.garbage, go.reached, go.fill, go.garbage,
          gl.reached, gl.zones, gl.garbage]);
    }

    // rifiuti: l'inceneritore collegato alla strada per un angolo conta tutta
    // l'impronta (non solo il tile d'origine) e tiene i rifiuti giù
    {
      const ctown = (kind: 'corner' | 'far') => {
        const c = new City('corner1', 0, 0);
        c.funds = 1000000;
        for (let r = 20; r < 140; r++) for (let cc = 20; cc < 140; cc++) {
          c.terrain.tiles[r * MAP_W + cc] = T.GRASS;
          c.terrain.height[r * MAP_W + cc] = 0.2;
        }
        const ops: Op[] = [];
        for (let cc = 41; cc <= 70; cc++) ops.push({ type: 'road', row: 60, col: cc });
        for (let cc = 41; cc <= 60; cc++) ops.push({ type: 'zone', zone: 'r', density: 0, row: 61, col: cc });
        ops.push({ type: 'coal', row: 50, col: 45 }, { type: 'water', row: 50, col: 52 });
        if (kind === 'corner') ops.push({ type: 'incinerator', row: 57, col: 40 });
        if (kind === 'far') ops.push({ type: 'incinerator', row: 80, col: 100 });
        c.apply(ops);
        for (let d = 0; d < 60; d++) {
          c.simulate([], []);
          c.settleDay();
          for (const dlg of [...c.dialogs]) c.resolveDialog(dlg, false);
        }
        const L = c.siteLayers();
        const inc = c.findBuildings('incinerator')[0];
        return {
          c, L, inc, garbage: c.stats.garbage, pop: c.stats.population, zones: c.zoneTiles.length,
          reached: c.zoneTiles.filter((i) => L.garbageCover[i] === 1).length,
        };
      };
      const ic = ctown('corner'), ifa = ctown('far');
      check('rifiuti: l\'inceneritore collegato per un angolo conta tutta l\'impronta e tiene i rifiuti giù',
        !!ic.inc && ic.L.garbageCover[ic.inc.o] === 0 && ic.L.garbageCover[ic.inc.o + MAP_W * 2 + 2] === 1 &&
        ic.reached === ic.zones && ic.zones === 20 && ic.garbage === 0 && ic.pop === 840 &&
        !!ifa.inc && ifa.reached === 0 && ifa.garbage === 11,
        [ic.inc ? ic.L.garbageCover[ic.inc.o] : -1, ic.reached, ic.garbage, ifa.reached, ifa.garbage]);
      // rifiuti già accumulati (100%): con l'inceneritore collegato alle zone
      // scendono fino a zero, senza collegamento restano a 100
      ic.c.garbage = 100;
      ifa.c.garbage = 100;
      for (let d = 0; d < 45; d++) for (const cc of [ic.c, ifa.c]) {
        cc.simulate([], []);
        cc.settleDay();
        for (const dlg of [...cc.dialogs]) cc.resolveDialog(dlg, false);
      }
      check('rifiuti: quelli già accumulati scendono con l\'inceneritore collegato (senza collegamento restano a 100)',
        ic.c.stats.garbage === 0 && ifa.c.stats.garbage === 100 &&
        ic.c.stats.population > 0 && ifa.c.stats.population > 0,
        [ic.c.stats.garbage, ifa.c.stats.garbage, ic.c.stats.population, ifa.c.stats.population]);
    }

    // rifiuti: la raccolta passa anche dalla superstrada (i camion guidano su
    // tutte le strade percorribili); senza collegamento tra i distretti no
    {
      const htown = (link: 'highway' | 'none') => {
        const c = new City('hw1', 0, 0);
        c.funds = 1000000;
        for (let r = 20; r < 160; r++) for (let cc = 20; cc < 160; cc++) {
          c.terrain.tiles[r * MAP_W + cc] = T.GRASS;
          c.terrain.height[r * MAP_W + cc] = 0.2;
        }
        const ops: Op[] = [];
        for (let cc = 20; cc <= 44; cc++) ops.push({ type: 'road', row: 60, col: cc });
        for (let cc = 21; cc <= 43; cc++) ops.push({ type: 'zone', zone: 'r', density: 0, row: 61, col: cc });
        ops.push({ type: 'coal', row: 50, col: 24 }, { type: 'water', row: 50, col: 30 });
        if (link === 'highway') {
          ops.push({ type: 'highway', row: 60, col: 45 }, { type: 'highway', row: 60, col: 46 }, { type: 'highway', row: 60, col: 47 });
        }
        for (let cc = 48; cc <= 70; cc++) ops.push({ type: 'road', row: 60, col: cc });
        ops.push({ type: 'incinerator', row: 57, col: 52 });
        c.apply(ops);
        for (let d = 0; d < 60; d++) {
          c.simulate([], []);
          c.settleDay();
          for (const dlg of [...c.dialogs]) c.resolveDialog(dlg, false);
        }
        const L = c.siteLayers();
        return {
          zones: c.zoneTiles.length, reached: c.zoneTiles.filter((i) => L.garbageCover[i] === 1).length,
          garbage: c.stats.garbage, pop: c.stats.population, roads: L.garbageRoads.reduce((a, v) => a + v, 0),
        };
      };
      const hw = htown('highway'), gno = htown('none');
      check('rifiuti: la raccolta passa anche dalla superstrada (distretti collegati solo da lì)',
        hw.zones === 23 && hw.reached === hw.zones && hw.garbage === 0 && hw.pop === 966 &&
        gno.zones === 23 && gno.reached === 0 && gno.garbage === 13 && gno.pop === 966,
        [hw.reached, hw.zones, hw.garbage, hw.roads, gno.reached, gno.garbage, gno.roads]);
    }

    // aeroporto a zona: minimo 5×3, anno 1915, corrente e acqua per turismo e posti di lavoro
    const az = new City('regione-test', 24, 3);
    az.funds = 500000;
    const AA = findBuildable(az, 20, 20);
    const AR = snap(AA.r, 3) + 3, AC = snap(AA.c, 3) + 3;
    az.apply([{ type: 'road', row: AR - 1, col: AC }, { type: 'road', row: AR - 1, col: AC + 1 }, { type: 'road', row: AR - 1, col: AC + 2 },
      { type: 'road', row: AR - 1, col: AC + 3 }, { type: 'road', row: AR - 1, col: AC + 4 }]);
    const smallAz = az.canPlaceSpecial('airport', AR, AC, AR + 2, AC + 3);
    const noRoadAz = az.canPlaceSpecial('airport', AR + 5, AC, AR + 7, AC + 9);
    const earlyAz = new City('regione-test', 24, 3, undefined, undefined, 1, 1, { startYear: 1914 })
      .canPlaceSpecial('airport', AR, AC, AR + 2, AC + 4);
    const azOps: Op[] = [];
    for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 5; dx++) azOps.push({ type: 'special', kind: 'airport', row: AR + dy, col: AC + dx });
    const azRes = az.apply(azOps);
    // senza corrente né acqua l'aeroporto non porta posti né turismo
    az.simulate([], []);
    const azOff = { jobs: az.stats.jobs, rciC: az.rci[1] };
    // torre della corrente e torre dell'acqua accanto: l'aeroporto si accende
    const twAz = az.apply([{ type: 'tower', row: AR + 3, col: AC + 2 }]);
    const wtAz = az.apply([{ type: 'water', row: AR, col: AC + 5 }]);
    az.simulate([], []);
    const azOn = { jobs: az.stats.jobs, rciC: az.rci[1] };
    const azCtrl = new City('regione-test', 24, 3);
    azCtrl.funds = 500000;
    azCtrl.apply([{ type: 'road', row: AR - 1, col: AC }, { type: 'road', row: AR - 1, col: AC + 1 }, { type: 'road', row: AR - 1, col: AC + 2 },
      { type: 'road', row: AR - 1, col: AC + 3 }, { type: 'road', row: AR - 1, col: AC + 4 }]);
    azCtrl.simulate([], []);
    check('aeroporto a zona: minimo 5×3, strada accanto, inventato nel 1915; da acceso dà 500 posti e più domanda C',
      !smallAz.ok && /at least 5×3/.test(smallAz.message ?? '') && !noRoadAz.ok &&
      /street, road or avenue/.test(noRoadAz.message ?? '') &&
      earlyAz.message === 'Not invented yet (available in 1915)' &&
      azRes.changed && az.specialAreas().length === 1 && az.specialAreas()[0].kind === 'airport' &&
      twAz.changed && wtAz.changed && azOff.jobs === 0 && azOn.jobs >= 500 &&
      azOn.rciC > azCtrl.rci[1],
      [smallAz, noRoadAz, earlyAz, azRes, azOff, azOn, azCtrl.rci[1]]);

    // porto a zona: minimo 6×2, linea di costa e acqua collegata al bordo mappa
    let seaPortOk = false;
    for (let sx = 30; sx <= 34 && !seaPortOk; sx++) {
      for (let sy = 1; sy <= 9 && !seaPortOk; sy++) {
        const ci = new City('regione-test', sx, sy);
        ci.funds = 500000;
        let spot: { r: number; c: number } | null = null;
        for (let r = 4; r < MAP_H - 8 && !spot; r++) for (let c = 4; c < MAP_W - 12; c++) {
          let ok = true;
          for (let dy = 0; dy < 2 && ok; dy++) for (let dx = 0; dx < 6; dx++) {
            const rr = r + dy, ccc = c + dx;
            if (!ci.isBuildable(rr, ccc) || ci.terrain.tiles[rr * MAP_W + ccc] === T.SNOW || ci.types[rr * MAP_W + ccc] !== 0) { ok = false; break; }
          }
          if (!ok) continue;
          // acqua accanto al lato lungo del rettangolo
          let shore = false;
          for (let dx = 0; dx < 6 && !shore; dx++) {
            if (r > 0 && isWater(ci.terrain.tiles[(r - 1) * MAP_W + c + dx])) shore = true;
            if (r + 2 < MAP_H && isWater(ci.terrain.tiles[(r + 2) * MAP_W + c + dx])) shore = true;
          }
          for (let dy = 0; dy < 2 && !shore; dy++) {
            if (c > 0 && isWater(ci.terrain.tiles[(r + dy) * MAP_W + c - 1])) shore = true;
            if (c + 6 < MAP_W && isWater(ci.terrain.tiles[(r + dy) * MAP_W + c + 6])) shore = true;
          }
          if (!shore) continue;
          spot = { r, c };
        }
        if (!spot) continue;
        // strada accanto (sotto il rettangolo)
        const roadOk = ci.apply([{ type: 'road', row: spot.r + 2, col: spot.c }, { type: 'road', row: spot.r + 2, col: spot.c + 1 },
          { type: 'road', row: spot.r + 2, col: spot.c + 2 }, { type: 'road', row: spot.r + 2, col: spot.c + 3 },
          { type: 'road', row: spot.r + 2, col: spot.c + 4 }, { type: 'road', row: spot.r + 2, col: spot.c + 5 }]);
        const smallSp = ci.canPlaceSpecial('seaport', spot.r, spot.c, spot.r + 1, spot.c + 4);
        const plan = ci.canPlaceSpecial('seaport', spot.r, spot.c, spot.r + 1, spot.c + 5);
        if (!plan.ok) continue;
        const ops: Op[] = [];
        for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 6; dx++) ops.push({ type: 'special', kind: 'seaport', row: spot.r + dy, col: spot.c + dx });
        const res = ci.apply(ops);
        // torre della corrente e torre dell'acqua su tile liberi accanto al porto
        const used = new Set<number>();
        const findNear = () => {
          for (let dy = -1; dy <= 2; dy++) for (let dx = -1; dx <= 6; dx++) {
            const rr = spot.r + dy, ccc = spot.c + dx;
            if (rr < 0 || ccc < 0 || rr >= MAP_H || ccc >= MAP_W) continue;
            if (dy >= 0 && dy <= 1 && dx >= 0 && dx <= 5) continue;
            const i2 = rr * MAP_W + ccc;
            if (used.has(i2) || ci.types[i2] !== 0 || ci.terrain.tiles[i2] === T.SNOW || !ci.isBuildable(rr, ccc)) continue;
            used.add(i2);
            return { row: rr, col: ccc };
          }
          return null;
        };
        const twSp = findNear();
        const wtSp = findNear();
        if (twSp) ci.apply([{ type: 'tower', row: twSp.row, col: twSp.col }]);
        if (wtSp) ci.apply([{ type: 'water', row: wtSp.row, col: wtSp.col }]);
        ci.simulate([], []);
        const portAreas = ci.specialAreas();
        // senza porto la domanda industriale è più bassa
        const ctrl = new City('regione-test', sx, sy);
        ctrl.funds = 500000;
        ctrl.simulate([], []);
        seaPortOk = true;
        check('porto a zona: minimo 6×2, strada e linea di costa; da acceso dà più domanda industriale',
          roadOk.changed && !smallSp.ok && /at least 6×2/.test(smallSp.message ?? '') &&
          res.changed && portAreas.length === 1 && portAreas[0].kind === 'seaport' && portAreas[0].tiles.length === 12 &&
          ci.rci[2] > ctrl.rci[2] && ci.stats.jobs >= 300,
          [smallSp, plan, res, portAreas.length, ci.rci[2], ctrl.rci[2], ci.stats.jobs, twSp, wtSp]);
      }
    }
    check('porto a zona: trovata una costa con acqua fino al bordo mappa', seaPortOk);

    // valore del terreno e densità: il primo edificio cresce con la domanda, il blocco poi sale da solo
    const dz = new City('regione-test', 24, 4);
    dz.funds = 500000;
    const DA = findBuildable(dz, 26, 26);
    const DR = snap(DA.r, 3) + 3, DC = snap(DA.c, 3) + 3;
    const dzOps: Op[] = [];
    for (let dy = 0; dy <= 1; dy++) for (let dx = 0; dx <= 5; dx++) dzOps.push({ type: 'zone', zone: 'r', density: 2, row: DR + dy, col: DC + dx });
    for (let dx = 0; dx <= 6; dx++) dzOps.push({ type: 'road', row: DR + 2, col: DC + dx });
    dzOps.push({ type: 'tower', row: DR - 1, col: DC - 1 });
    for (let dx = 0; dx <= 6; dx++) dzOps.push({ type: 'wire', row: DR - 1, col: DC + dx });
    dzOps.push({ type: 'water', row: DR, col: DC + 6 });
    // le zone ad alta densità vogliono i tubi (altrimenti non sono annaffiate)
    for (let dx = 0; dx <= 6; dx++) dzOps.push({ type: 'pipe', row: DR, col: DC + dx });
    const dzRes = dz.apply(dzOps);
    // primo giorno: cresce solo il primo edificio (livello 1), il valore non basta ancora
    dz.simulate([], []);
    const firstLv = Math.max(...dz.zoneTiles.map((i) => dz.levelOf(i)), 0);
    const firstVal = dz.valueAt(DR, DC);
    for (let d = 0; d < 30; d++) dz.simulate([], []);
    const lvlBefore = dz.zoneTiles.reduce((a, i) => a + dz.levelOf(i), 0);
    const zonesServed = dz.stats.powered > 80 && dz.stats.watered > 80;
    // parco accanto alle zone: alza il valore del quartiere e fa crescere le torri
    const PR2 = snap(DR, 2), PC2 = snap(DC + 8, 2);
    const parkRes = dz.apply([{ type: 'park', row: PR2 + 2, col: PC2 }]);
    for (let d = 0; d < 60; d++) dz.simulate([], []);
    const lvlAfter = dz.zoneTiles.reduce((a, i) => a + dz.levelOf(i), 0);
    // una zona a bassa densità cresce anche senza parchi
    const lz2 = new City('regione-test', 24, 5);
    lz2.funds = 500000;
    const LB = findBuildable(lz2, 20, 20);
    const L2R = snap(LB.r, 3) + 3, L2C = snap(LB.c, 3) + 3;
    const lzOps2: Op[] = [{ type: 'zone', zone: 'r', row: L2R, col: L2C }, { type: 'zone', zone: 'r', row: L2R, col: L2C + 1 },
      { type: 'road', row: L2R + 1, col: L2C }, { type: 'road', row: L2R + 1, col: L2C + 1 },
      { type: 'tower', row: L2R - 1, col: L2C }, { type: 'water', row: L2R, col: L2C + 2 },
      { type: 'wire', row: L2R - 1, col: L2C + 1 }];
    lz2.apply(lzOps2);
    for (let d = 0; d < 40; d++) lz2.simulate([], []);
    const lowLvl = lz2.zoneTiles.reduce((a, i) => a + lz2.levelOf(i), 0);
    const dzMax = Math.max(...dz.zoneTiles.map((i) => dz.levelOf(i)), 0);
    const lzMax = Math.max(...lz2.zoneTiles.map((i) => lz2.levelOf(i)), 0);
    check('densità: il primo edificio cresce con la domanda anche senza parco; il blocco sale fino alle torri',
      dzRes.changed && zonesServed && firstLv === 1 && firstVal < 0.5 && lvlBefore > 0 && parkRes.changed && lvlAfter > 0 && lowLvl > 0 &&
      dzMax <= zoneLevelCap('r', 2) && dzMax === zoneLevelCap('r', 2) && lzMax <= zoneLevelCap('r', 0) && lzMax >= 1 &&
      dz.zoneTiles.every((i) => dz.levelOf(i) <= zoneLevelCap('r', dz.densityOf(i))),
      [firstLv, firstVal, lvlBefore, lvlAfter, lowLvl, dzMax, lzMax, dz.stats.powered, dz.stats.watered, parkRes]);

    // punto 3 gameplay (quarta tornata): la centrale a carbone non spegne la densità media
    {
      const mz = new City('regione-test', 24, 20);
      mz.funds = 800000;
      const MA = findBuildable(mz, 26, 26);
      const BR = Math.ceil(MA.r / 8) * 8, BC = Math.ceil(MA.c / 8) * 8;
      // prima gli impianti, senza zone: la penalità locale della centrale si misura senza crescita
      const mBase: Op[] = [{ type: 'build', key: 'coal', row: BR, col: BC }];
      for (let x = BC; x <= BC + 5; x++) mBase.push({ type: 'road', row: BR + 10, col: x });
      mBase.push({ type: 'build', key: 'water', row: BR + 8, col: BC + 7 });
      for (let x = BC; x <= BC + 6; x++) mBase.push({ type: 'pipe', row: BR + 8, col: x });
      mz.apply(mBase);
      mz.simulate([], []);
      const near0 = mz.valueAt(BR + 8, BC);
      const far7 = mz.valueAt(BR + 56, BC);
      const far8 = mz.valueAt(BR + 64, BC);
      const mops: Op[] = [];
      for (let r = BR + 8; r <= BR + 9; r++) for (let x = BC; x <= BC + 5; x++) mops.push({ type: 'zone', zone: 'r', density: 1, row: r, col: x });
      const mres = mz.apply(mops);
      mz.simulate([], []);
      const near = mz.valueAt(BR + 8, BC);
      for (let d = 0; d < 60; d++) mz.simulate([], []);
      const mLv = Math.max(...mz.zoneTiles.map((i) => mz.levelOf(i)), 0);
      check('densità: con la centrale a carbone le zone a densità media crescono (valore ≥ 0,40)',
        mres.changed && mz.stats.powered === 100 && mz.stats.watered === 100 &&
        near >= 0.4 && near < 0.45 && mz.zoneTiles.length === 12 &&
        mLv >= 1 && mLv <= zoneLevelCap('r', 1) && mz.stats.population > 0 &&
        mz.zoneTiles.every((i) => mz.levelOf(i) <= zoneLevelCap('r', 1)),
        [mres, near, mLv, mz.stats.population, mz.stats.powered, mz.stats.watered]);
      check('densità: la centrale a carbone non toglie più di 6 blocchi di valore (penalità locale 0,12)',
        far7 - near0 > 0.05 && far7 - near0 <= 0.12 && far7 === far8,
        [near0, far7, far8, far7 - near0]);
    }

    // primo edificio: cresce con la domanda anche senza valore; le torri restano al palo
    // dove il valore del quartiere non basta, finché non arriva un parco
    {
      const tzTown = (o: { tax?: number; pipes?: boolean; power?: boolean; park?: boolean }) => {
        const c = new City('regione-test', 24, 20);
        c.funds = 800000;
        const TA = findBuildable(c, 26, 26);
        const BR = Math.ceil(TA.r / 8) * 8, BC = Math.ceil(TA.c / 8) * 8;
        const ops: Op[] = [];
        if (o.power !== false) ops.push({ type: 'build', key: 'coal', row: BR, col: BC });
        for (let x = BC; x <= BC + 5; x++) ops.push({ type: 'road', row: BR + 10, col: x });
        for (let r = BR + 8; r <= BR + 9; r++) for (let x = BC; x <= BC + 2; x++) ops.push({ type: 'zone', zone: 'r', density: 2, row: r, col: x });
        ops.push({ type: 'build', key: 'water', row: BR + 8, col: BC + 5 });
        if (o.pipes !== false) for (let x = BC; x <= BC + 4; x++) ops.push({ type: 'pipe', row: BR + 8, col: x });
        c.apply(ops);
        if (o.park) c.apply([{ type: 'park', row: BR + 8, col: BC + 14 }]);
        c.knobs[0] = o.tax ?? 50;
        for (let d = 0; d < 90; d++) { c.simulate([], []); c.settleDay(); for (const dlg of [...c.dialogs]) c.resolveDialog(dlg, false); }
        return { c, BR, BC };
      };
      const tLvls = (t: { c: City }) => [...t.c.zoneTiles].map((i) => t.c.levelOf(i));
      const tMax = (t: { c: City }) => Math.max(...tLvls(t), 0);
      const tOk = tzTown({}), tTax = tzTown({ tax: 100 }), tNoPipes = tzTown({ pipes: false }), tNoPower = tzTown({ power: false });
      const okLvls = tLvls(tOk);
      const valOk = tOk.c.valueAt(tOk.BR + 8, tOk.BC);
      check('densità: il primo edificio cresce con la domanda anche senza valore; le torri solo col parco',
        tOk.c.zoneTiles.length === 6 && okLvls.every((l) => l === 1) && tMax(tOk) === 1 && valOk < 0.5 &&
        tOk.c.stats.population > 0 && tOk.c.stats.powered === 100 && tOk.c.stats.watered === 100 &&
        tTax.c.zoneTiles.every((i) => tTax.c.levelOf(i) === 0) &&
        tNoPipes.c.zoneTiles.every((i) => tNoPipes.c.levelOf(i) === 0) && tNoPipes.c.stats.watered === 0 &&
        tNoPower.c.zoneTiles.every((i) => tNoPower.c.levelOf(i) === 0) && tNoPower.c.stats.powered === 0,
        [okLvls, valOk, tOk.c.stats.population, tLvls(tTax), tLvls(tNoPipes), tLvls(tNoPower)]);
      const tPark = tzTown({ park: true });
      const parkLvls = tLvls(tPark);
      check('densità: con un parco nel blocco le torri arrivano fino al tetto della densità alta',
        tMax(tPark) === zoneLevelCap('r', 2) && parkLvls.every((l) => l > 1 && l <= zoneLevelCap('r', 2)) &&
        tPark.c.valueAt(tPark.BR + 8, tPark.BC) >= 0.5 && tPark.c.stats.population > tOk.c.stats.population,
        [parkLvls, tPark.c.valueAt(tPark.BR + 8, tPark.BC), tPark.c.stats.population, tOk.c.stats.population]);
    }

    // declassamento: la zona perde un livello solo dopo `decayGraceDays` (24)
    // giorni consecutivi senza corrente o acqua; con i servizi il contatore
    // torna a zero. Prima perdeva subito: un blackout di 12 giorni svuotava i
    // blocchi, che poi tornavano in cantiere ricrescendo
    {
      const dc = new City('decay24', 0, 0);
      dc.funds = 500000;
      for (let r = 80; r < 120; r++) for (let cc = 30; cc < 80; cc++) {
        dc.terrain.tiles[r * MAP_W + cc] = T.GRASS;
        dc.terrain.height[r * MAP_W + cc] = 0.2;
      }
      const R0 = 90, C0 = 40;
      const ops: Op[] = [];
      for (let dx = 0; dx <= 10; dx++) ops.push({ type: 'road', row: R0 + 4, col: C0 + dx });
      for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx <= 10; dx++) {
        ops.push({ type: 'zone', zone: 'r', density: 2, row: R0 + dy, col: C0 + dx });
      }
      ops.push({ type: 'coal', row: R0 - 4, col: C0 }, { type: 'water', row: R0 - 3, col: C0 + 6 });
      for (let dx = 0; dx <= 10; dx++) ops.push({ type: 'pipe', row: R0 + 4, col: C0 + dx });
      for (let r = R0 - 3; r <= R0 + 4; r++) ops.push({ type: 'pipe', row: r, col: C0 + 6 });
      ops.push({ type: 'large_park', row: R0 - 6, col: C0 + 8 });
      const res = dc.apply(ops);
      const run = (days: number) => {
        for (let d = 0; d < days; d++) {
          dc.simulate([], []);
          dc.settleDay();
          for (const dlg of [...dc.dialogs]) dc.resolveDialog(dlg, false);
        }
      };
      const lvlSum = () => dc.zoneTiles.reduce((a, i) => a + dc.levelOf(i), 0);
      run(80);
      const before = lvlSum();
      const popBefore = dc.stats.population;
      const coal = dc.findBuildings('coal')[0];
      const cut = dc.bulldoze(coal.o, true);
      // 23 giorni senza corrente: i livelli restano quelli di prima
      run(BALANCE.rules.decayGraceDays - 1);
      const during = lvlSum();
      // dopo altri 100 giorni il blocco è declassato
      run(100);
      const after = lvlSum();
      check('declassamento: la zona perde un livello solo dopo i giorni di tolleranza senza servizi',
        res.changed && cut.changed && dc.zoneTiles.length === 44 && before === 132 && popBefore === 7920 &&
        during === before && after === 11 && after < before,
        [before, during, after, dc.zoneTiles.length, popBefore]);
    }

    // punto 5 gameplay (quarta tornata): le dodici ordinanze mute cambiano una statistica
    {
      const fresh = (knob: number, v: number) => {
        const c = new City('regione-test', 21, 6);
        c.knobs[knob] = v;
        c.simulate([], []);
        return c;
      };
      const flat = (fn: (c: City) => void) => {
        const c = new City('ord5', 0, 0);
        for (let r = 20; r < 140; r++) for (let cc = 20; cc < 140; cc++) {
          c.terrain.tiles[r * MAP_W + cc] = T.GRASS;
          c.terrain.height[r * MAP_W + cc] = 0.2;
        }
        c.funds = 1000000;
        fn(c);
        return c;
      };
      const flatPair = (knob: number, fn: (c: City) => void, days = 1) => {
        const mk = (v: number) => {
          const c = flat(fn);
          c.knobs[knob] = v;
          for (let d = 0; d < days; d++) { c.simulate([], []); c.settleDay(); }
          if (days === 0) c.simulate([], []);
          return c;
        };
        return [mk(0), mk(100)] as const;
      };
      // 14 (Land Elasticity), 19 (Tourism Advertising), 23 (Environmental Awareness),
      // 26 (Development Costs), 27 (Tax Evasion), 28 (Green Initiatives): città nuova
      const n14 = [fresh(14, 0), fresh(14, 100)] as const;
      const n19 = [fresh(19, 0), fresh(19, 100)] as const;
      const n23 = [fresh(23, 0), fresh(23, 100)] as const;
      const n26 = [fresh(26, 0), fresh(26, 100)] as const;
      const n27 = [fresh(27, 0), fresh(27, 100)] as const;
      const n28 = [fresh(28, 0), fresh(28, 100)] as const;
      // 21 (University Budget): copertura dell'università su metà delle zone → educazione ed EQ adulti
      const uni21 = (v: number) => {
        const c = flat((cc) => {
          const uops: Op[] = [];
          for (let r = 60; r <= 66; r++) for (let cc2 = 60; cc2 <= 66; cc2++) uops.push({ type: 'zone', zone: 'r', row: r, col: cc2 });
          for (let r = 130; r <= 136; r++) for (let cc2 = 60; cc2 <= 66; cc2++) uops.push({ type: 'zone', zone: 'r', row: r, col: cc2 });
          uops.push({ type: 'build', key: 'university', row: 52, col: 52 });
          cc.apply(uops);
        });
        c.knobs[21] = v;
        c.simulate([], []);
        return c;
      };
      const u21 = [uni21(0), uni21(100)] as const;
      // 13 (Pollution Regulation) e 22 (Energy Regulation): sei centrali a carbone
      const sixCoal = (c: City) => {
        for (let k = 0; k < 6; k++) c.apply([{ type: 'build', key: 'coal', row: 40 + (k >> 1) * 4, col: 40 + (k & 1) * 4 }]);
      };
      const n13 = flatPair(13, sixCoal), n22 = flatPair(22, sixCoal);
      // 17 (Parks Regulation): tre parchi
      const n17 = flatPair(17, (c) => { for (let k = 0; k < 3; k++) c.apply([{ type: 'park', row: 60 + k * 4, col: 60 }]); });
      // 24 (Factory Limits): venti zone industriali
      const n24 = flatPair(24, (c) => {
        for (let r = 60; r < 64; r++) for (let cc = 60; cc < 65; cc++) c.apply([{ type: 'zone', zone: 'i', row: r, col: cc }]);
      });
      // 16 (Fire Prevention): infiammabilità di una zona (0,25 → 0,15)
      const f16 = flatPair(16, (c) => { c.apply([{ type: 'zone', zone: 'r', row: 60, col: 60 }]); }, 0);
      const f16i = 60 * MAP_W + 60;
      // 15 (Building Code): propagazione di un incendio in un blocco industriale
      const firePeak = (v: number) => {
        const c = flat((cc) => {
          for (let dy = 0; dy <= 4; dy++) for (let dx = 0; dx <= 4; dx++) cc.apply([{ type: 'zone', zone: 'i', row: 80 + dy, col: 80 + dx }]);
        });
        c.ignite(80, 80); c.ignite(82, 82); c.ignite(84, 84);
        c.knobs[15] = v;
        let peak = 0;
        for (let d = 0; d < 4; d++) { c.simulate([], []); peak = Math.max(peak, c.fires.size); }
        return peak;
      };
      const peak15 = [firePeak(0), firePeak(100)] as const;
      // 20, 25, 31, 18: piccola città con zone R/C/I, centrale e torre dell'acqua
      const small = (c: City) => {
        const R0 = 40, C0 = 40;
        const ops: Op[] = [];
        for (let k = 0; k < 4; k++) {
          for (let cc = C0; cc <= C0 + 24; cc++) ops.push({ type: 'road', row: R0 + k * 8, col: cc });
          for (let rr = R0; rr <= R0 + 24; rr++) ops.push({ type: 'road', row: rr, col: C0 + k * 8 });
        }
        c.apply(ops);
        const zb = (z: ZoneType, br: number, bc: number) => {
          const o: Op[] = [];
          for (let r = R0 + br * 8 + 1; r < R0 + br * 8 + 8; r++) for (let cc = C0 + bc * 8 + 1; cc < C0 + bc * 8 + 8; cc++) {
            o.push({ type: 'zone', zone: z, density: 0, row: r, col: cc });
          }
          return o;
        };
        c.apply([...zb('r', 0, 0), ...zb('c', 0, 1), ...zb('i', 1, 0)]);
        c.apply([{ type: 'build', key: 'coal', row: R0 - 6, col: C0 }, { type: 'build', key: 'water', row: R0 - 6, col: C0 + 12 }]);
      };
      const s25 = flatPair(25, small), s31 = flatPair(31, small);
      const s20 = flatPair(20, small, 8);
      const levelsOf = (c: City) => c.zoneTiles.reduce((a, i) => a + c.levelOf(i), 0);
      const w18 = (v: number) => {
        const c = flat((cc) => {
          small(cc);
          cc.apply([{ type: 'build', key: 'landfill', row: 66, col: 40 }]);
        });
        for (let d = 0; d < 20; d++) { c.simulate([], []); c.settleDay(); }
        c.knobs[18] = v;
        for (let d = 0; d < 12; d++) { c.simulate([], []); c.settleDay(); }
        return c;
      };
      const wA = w18(0), wB = w18(100);
      // 30 (Aviation Regulation): aeroporto attivo → turismo +25%
      const airport30 = (v: number) => {
        const c = new City('regione-test', 24, 3);
        c.funds = 500000;
        const AA = findBuildable(c, 20, 20);
        const AR = snap(AA.r, 3) + 3, AC = snap(AA.c, 3) + 3;
        const aops: Op[] = [];
        for (let dx = 0; dx < 5; dx++) aops.push({ type: 'road', row: AR - 1, col: AC + dx });
        for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 5; dx++) aops.push({ type: 'special', kind: 'airport', row: AR + dy, col: AC + dx });
        aops.push({ type: 'tower', row: AR + 3, col: AC + 2 }, { type: 'water', row: AR, col: AC + 5 });
        const res = c.apply(aops);
        c.knobs[30] = v;
        c.simulate([], []);
        return { c, ok: res.changed };
      };
      const az0 = airport30(0), az1 = airport30(100);
      // 29 (Port Regulation): porto a zona sulla costa → merci +25%
      const seaport29 = (v: number) => {
        const c = new City('regione-test', 0, 0);
        c.funds = 500000;
        c.terrainRegenerate(generateCityTerrain('regione-test', 0, 0, 1, 1, { relief: 0, water: 0, trees: 0, border: 'coast', center: 'plain' }, 1));
        let spot: { r: number; c: number } | null = null;
        for (let r = MAP_H - 12; r >= 8 && !spot; r--) for (let cc = 8; cc < MAP_W - 12; cc++) {
          let ok = true;
          for (let dy = 0; dy < 2 && ok; dy++) for (let dx = 0; dx < 6; dx++) {
            const i = (r + dy) * MAP_W + cc + dx;
            if (!c.isBuildable(r + dy, cc + dx) || c.terrain.tiles[i] === T.SNOW || c.types[i] !== 0) { ok = false; break; }
          }
          if (!ok) continue;
          let shore = false;
          for (let dx = 0; dx < 6; dx++) if (isWater(c.terrain.tiles[(r + 2) * MAP_W + cc + dx])) shore = true;
          if (!shore) continue;
          let roadOk = true;
          for (let dx = 0; dx < 6; dx++) {
            if (c.types[(r - 1) * MAP_W + cc + dx] !== 0 || !c.isBuildable(r - 1, cc + dx)) roadOk = false;
          }
          if (roadOk) spot = { r, c: cc };
        }
        if (!spot) return { c, ok: false };
        const ops: Op[] = [];
        for (let dx = 0; dx < 6; dx++) ops.push({ type: 'road', row: spot.r - 1, col: spot.c + dx });
        for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 6; dx++) ops.push({ type: 'special', kind: 'seaport', row: spot.r + dy, col: spot.c + dx });
        let okAll = c.apply(ops).changed;
        let twS: { row: number; col: number } | null = null, wtS: { row: number; col: number } | null = null;
        for (let dy = -2; dy <= 3; dy++) for (let dx = -2; dx <= 7; dx++) {
          if (wtS) continue;
          const rr = spot.r + dy, ccc = spot.c + dx;
          if (rr < 0 || ccc < 0 || rr >= MAP_H || ccc >= MAP_W) continue;
          if (dy >= -1 && dy <= 1 && dx >= 0 && dx <= 5) continue;
          const i2 = rr * MAP_W + ccc;
          if (c.types[i2] !== 0 || !c.isBuildable(rr, ccc) || c.terrain.tiles[i2] === T.SNOW) continue;
          if (!twS) twS = { row: rr, col: ccc };
          else wtS = { row: rr, col: ccc };
        }
        if (twS) okAll = c.apply([{ type: 'tower', row: twS.row, col: twS.col }]).changed && okAll;
        if (wtS) okAll = c.apply([{ type: 'water', row: wtS.row, col: wtS.col }]).changed && okAll;
        c.knobs[29] = v;
        c.simulate([], []);
        return { c, ok: okAll };
      };
      const sp0 = seaport29(0), sp1 = seaport29(100);

      check('ordinanze: ognuna delle 19 cambia una statistica oltre a costo e incasso (0% contro 100%)',
        n14[1].stats.landValue === n14[0].stats.landValue + 8 &&
        n19[1].stats.landValue > n19[0].stats.landValue + 4 &&
        u21[1].stats.education > u21[0].stats.education + 4 && u21[1].stats.eqAdult > u21[0].stats.eqAdult &&
        n23[1].stats.aura > n23[0].stats.aura + 4 &&
        n26[1].rci[0] > n26[0].rci[0] && n26[1].rci[1] > n26[0].rci[1] && n26[1].rci[2] > n26[0].rci[2] &&
        n27[1].stats.income < n27[0].stats.income &&
        n28[1].stats.clean > n28[0].stats.clean + 8 &&
        n13[1].stats.pollution < n13[0].stats.pollution &&
        n22[1].stats.pollution < n22[0].stats.pollution &&
        n17[1].stats.landValue > n17[0].stats.landValue &&
        n24[1].stats.waterPollution < n24[0].stats.waterPollution &&
        f16[1].flammabilityAt(f16i) < f16[0].flammabilityAt(f16i) &&
        peak15[1] < peak15[0] &&
        wB.stats.garbage < wA.stats.garbage &&
        [...wB.garbageFills.values()].some((u) => u > ([...wA.garbageFills.values()][0] ?? 0)) &&
        s25[1].stats.jobs > s25[0].stats.jobs &&
        levelsOf(s31[1]) > levelsOf(s31[0]) &&
        s20[1].stats.traffic < s20[0].stats.traffic &&
        az0.ok && az1.ok && az1.c.rci[1] > az0.c.rci[1] &&
        sp0.ok && sp1.ok && sp1.c.rci[2] > sp0.c.rci[2],
        [n14.map((c) => c.stats.landValue), n19.map((c) => c.stats.landValue),
          [u21[0].stats.education, u21[1].stats.education], n23.map((c) => c.stats.aura),
          n26.map((c) => c.rci), n27.map((c) => c.stats.income), n28.map((c) => c.stats.clean),
          n13.map((c) => c.stats.pollution), n22.map((c) => c.stats.pollution),
          n17.map((c) => c.stats.landValue), n24.map((c) => c.stats.waterPollution),
          [...f16].map((c) => c.flammabilityAt(f16i)), peak15, [wA.stats.garbage, wB.stats.garbage],
          s25.map((c) => c.stats.jobs), s31.map(levelsOf), s20.map((c) => c.stats.traffic),
          [az0.c.rci[1], az1.c.rci[1]], [sp0.c.rci[2], sp1.c.rci[2]]]);
      check('ordinanza 16: prevenzione incendi abbassa l\'infiammabilità del 40%',
        f16[0].flammabilityAt(f16i) === 0.25 && Math.abs(f16[1].flammabilityAt(f16i) - 0.15) < 1e-9,
        [f16[0].flammabilityAt(f16i), f16[1].flammabilityAt(f16i)]);
      check('ordinanza 20: regolazione del traffico abbassa il traffico',
        s20[1].stats.traffic < s20[0].stats.traffic &&
        Math.abs(s20[1].stats.traffic - Math.round(s20[0].stats.traffic * 0.85)) <= 1,
        [s20[0].stats.traffic, s20[1].stats.traffic]);
      check('ordinanza 27: evasione fiscale abbassa le tasse',
        n27[1].stats.income < n27[0].stats.income &&
        Math.abs(n27[1].stats.income - Math.round(n27[0].stats.income * 0.85)) <= 1,
        [n27[0].stats.income, n27[1].stats.income]);
      check('ordinanza 31: codice della crescita alza la crescita',
        levelsOf(s31[1]) > levelsOf(s31[0]) && levelsOf(s31[1]) === levelsOf(s31[0]) + 1,
        [levelsOf(s31[0]), levelsOf(s31[1])]);
    }

    // punto 6 gameplay (quarta tornata): Welfare & Pensions (9) e University Budget (21)
    {
      const fresh = (knob: number, v: number) => {
        const c = new City('regione-test', 21, 6);
        c.knobs[knob] = v;
        c.simulate([], []);
        return c;
      };
      // 9: paga il 2% delle tasse e il 2% della popolazione (a 100%)
      const welfare = (v: number) => {
        const c = new City('ord5', 0, 0);
        for (let r = 20; r < 140; r++) for (let cc = 20; cc < 140; cc++) {
          c.terrain.tiles[r * MAP_W + cc] = T.GRASS;
          c.terrain.height[r * MAP_W + cc] = 0.2;
        }
        c.funds = 1000000;
        const R0 = 40, C0 = 40;
        const ops: Op[] = [];
        for (let k = 0; k < 4; k++) {
          for (let cc = C0; cc <= C0 + 24; cc++) ops.push({ type: 'road', row: R0 + k * 8, col: cc });
          for (let rr = R0; rr <= R0 + 24; rr++) ops.push({ type: 'road', row: rr, col: C0 + k * 8 });
        }
        c.apply(ops);
        const zb = (z: ZoneType, br: number, bc: number) => {
          const o: Op[] = [];
          for (let r = R0 + br * 8 + 1; r < R0 + br * 8 + 8; r++) for (let cc = C0 + bc * 8 + 1; cc < C0 + bc * 8 + 8; cc++) {
            o.push({ type: 'zone', zone: z, density: 0, row: r, col: cc });
          }
          return o;
        };
        c.apply([...zb('r', 0, 0), ...zb('c', 0, 1), ...zb('i', 1, 0)]);
        c.apply([{ type: 'build', key: 'coal', row: R0 - 6, col: C0 }, { type: 'build', key: 'water', row: R0 - 6, col: C0 + 12 }]);
        for (let d = 0; d < 20; d++) { c.simulate([], []); c.settleDay(); }
        c.knobs[9] = v;
        c.simulate([], []);
        return c;
      };
      const w9 = [welfare(0), welfare(50), welfare(100)] as const;
      check('welfare: il knob 9 paga il 2% delle tasse e il 2% della popolazione',
        w9[0].stats.population === 2016 && w9[0].stats.income === 2271 &&
        w9[0].stats.expenses === 386 && w9[1].stats.expenses === 429 && w9[2].stats.expenses === 472 &&
        w9[2].stats.expenses - w9[0].stats.expenses === 86 &&
        Math.abs((w9[1].stats.expenses - w9[0].stats.expenses) * 2 - (w9[2].stats.expenses - w9[0].stats.expenses)) <= 1,
        w9.map((c) => [c.stats.expenses, c.stats.population, c.stats.income]));
      // 21: il costo nel Budget è quello di catalogo (25 §/giorno), senza quota welfare nascosta
      const c21 = [fresh(21, 0), fresh(21, 100)] as const;
      check('ordinanze: il costo del 21 nel Budget combacia con le uscite',
        c21[1].stats.expenses - c21[0].stats.expenses === BALANCE.finance.ordinances[21].cost &&
        ordinanceYearly(c21[1].stats.expenses - c21[0].stats.expenses, 100) === BALANCE.finance.ordinances[21].cost * 48,
        [c21[0].stats.expenses, c21[1].stats.expenses, BALANCE.finance.ordinances[21].cost]);
      // 21: l'ordinanza alza la copertura dell'università (educazione ed EQ adulti)
      const uni = (v: number) => {
        const c = new City('uni21', 0, 0);
        for (let r = 20; r < 150; r++) for (let cc = 20; cc < 150; cc++) {
          c.terrain.tiles[r * MAP_W + cc] = T.GRASS;
          c.terrain.height[r * MAP_W + cc] = 0.2;
        }
        c.funds = 1000000;
        const uops: Op[] = [];
        for (let r = 60; r <= 66; r++) for (let cc = 60; cc <= 66; cc++) uops.push({ type: 'zone', zone: 'r', row: r, col: cc });
        for (let r = 130; r <= 136; r++) for (let cc = 60; cc <= 66; cc++) uops.push({ type: 'zone', zone: 'r', row: r, col: cc });
        uops.push({ type: 'build', key: 'university', row: 52, col: 52 });
        c.apply(uops);
        c.knobs[21] = v;
        c.simulate([], []);
        return c;
      };
      const u0 = uni(0), u1 = uni(100);
      check('ordinanza 21: il budget dell\'università alza la copertura dell\'università',
        u0.zoneCoverageOf('university') === 0.5 && u0.stats.education === 40 && u1.stats.education === 48 &&
        u1.stats.eqAdult > u0.stats.eqAdult,
        [u0.stats.education, u1.stats.education, u0.stats.eqAdult, u1.stats.eqAdult]);
    }

    // punto 7 gameplay (quarta tornata): blackout con conseguenze su crescita e approvazione
    {
      const small = () => {
        const c = new City('ord5', 0, 0);
        for (let r = 20; r < 140; r++) for (let cc = 20; cc < 140; cc++) {
          c.terrain.tiles[r * MAP_W + cc] = T.GRASS;
          c.terrain.height[r * MAP_W + cc] = 0.2;
        }
        c.funds = 1000000;
        const R0 = 40, C0 = 40;
        const ops: Op[] = [];
        for (let k = 0; k < 4; k++) {
          for (let cc = C0; cc <= C0 + 24; cc++) ops.push({ type: 'road', row: R0 + k * 8, col: cc });
          for (let rr = R0; rr <= R0 + 24; rr++) ops.push({ type: 'road', row: rr, col: C0 + k * 8 });
        }
        c.apply(ops);
        const zb = (z: ZoneType, br: number, bc: number) => {
          const o: Op[] = [];
          for (let r = R0 + br * 8 + 1; r < R0 + br * 8 + 8; r++) for (let cc = C0 + bc * 8 + 1; cc < C0 + bc * 8 + 8; cc++) {
            o.push({ type: 'zone', zone: z, density: 0, row: r, col: cc });
          }
          return o;
        };
        c.apply([...zb('r', 0, 0), ...zb('c', 0, 1), ...zb('i', 1, 0)]);
        c.apply([{ type: 'build', key: 'coal', row: R0 - 6, col: C0 }, { type: 'build', key: 'water', row: R0 - 6, col: C0 + 12 }]);
        for (let d = 0; d < 8; d++) { c.simulate([], []); c.settleDay(); }
        return c;
      };
      const lvSum = (c: City) => c.zoneTiles.reduce((a, i) => a + c.levelOf(i), 0);
      const a = small(), b = small();
      const aLv0 = lvSum(a), bLv0 = lvSum(b);
      b.powerStress = 109;
      a.simulate([], []); b.simulate([], []);
      check('blackout: la fornitura ridotta abbassa popolazione e posti',
        !a.stats.blackout && b.stats.blackout &&
        a.stats.power.supplied === 149 && b.stats.power.supplied === 71 && b.stats.power.supplied < a.stats.power.supplied &&
        a.stats.population === 726 && b.stats.population === 328 && b.stats.population < a.stats.population &&
        a.stats.jobs === 466 && b.stats.jobs === 205 && b.stats.jobs < a.stats.jobs &&
        lvSum(a) - aLv0 === 7 && lvSum(b) - bLv0 === 3 && lvSum(b) - bLv0 < lvSum(a) - aLv0,
        [a.stats.power, b.stats.power, a.stats.population, b.stats.population, a.stats.jobs, b.stats.jobs,
          lvSum(a) - aLv0, lvSum(b) - bLv0]);
      check('blackout: l\'approvazione perde punti con la fornitura ridotta',
        a.stats.approval === 34 && b.stats.approval === 29 && b.stats.approval < a.stats.approval,
        [a.stats.approval, b.stats.approval, a.stats.power.supplied, b.stats.power.demand]);
      // con capacità sufficiente il contatore scende e popolazione e approvazione non cambiano
      const c = small(), d = small();
      d.powerStress = 60;
      c.simulate([], []); d.simulate([], []);
      check('blackout: con capacità sufficiente popolazione e approvazione non cambiano',
        !c.stats.blackout && !d.stats.blackout && c.powerStress === 0 && d.powerStress === 59 &&
        c.stats.population === 726 && d.stats.population === 726 && c.stats.approval === 34 && d.stats.approval === 34 &&
        c.stats.power.supplied === c.stats.power.demand && d.stats.power.supplied === d.stats.power.demand,
        [c.powerStress, d.powerStress, c.stats.population, d.stats.population, c.stats.approval, d.stats.approval]);
    }

    // punto 8 gameplay (quarta tornata): capacità dell'acqua
    {
      const nine = (towers: number) => {
        const c = new City('water8', 0, 0);
        for (let r = 20; r < 140; r++) for (let cc = 20; cc < 140; cc++) {
          c.terrain.tiles[r * MAP_W + cc] = T.GRASS;
          c.terrain.height[r * MAP_W + cc] = 0.2;
        }
        c.funds = 1000000;
        const R0 = 40, C0 = 40;
        const ops: Op[] = [];
        for (let k = 0; k < 4; k++) {
          for (let cc = C0; cc <= C0 + 24; cc++) ops.push({ type: 'road', row: R0 + k * 8, col: cc });
          for (let rr = R0; rr <= R0 + 24; rr++) ops.push({ type: 'road', row: rr, col: C0 + k * 8 });
        }
        c.apply(ops);
        for (let br = 0; br < 3; br++) for (let bc = 0; bc < 3; bc++) {
          const zt = (br + bc) % 3 === 0 ? 'r' : (br + bc) % 3 === 1 ? 'c' : 'i';
          const zo: Op[] = [];
          for (let r = R0 + br * 8 + 1; r < R0 + br * 8 + 8; r++) for (let cc = C0 + bc * 8 + 1; cc < C0 + bc * 8 + 8; cc++) {
            zo.push({ type: 'zone', zone: zt, density: 0, row: r, col: cc });
          }
          c.apply(zo);
        }
        c.apply([{ type: 'build', key: 'coal', row: R0 - 6, col: C0 }]);
        for (let k = 0; k < towers; k++) c.apply([{ type: 'build', key: 'water', row: R0 - 6, col: C0 + 12 + k * 4 }]);
        for (let d = 0; d < 120; d++) {
          c.simulate([], []);
          c.settleDay();
          for (const dlg of [...c.dialogs]) c.resolveDialog(dlg, false);
        }
        return c;
      };
      const w1 = nine(1), w4 = nine(4);
      check('acqua: la domanda oltre la capacità riduce popolazione e copertura annaffiata',
        w1.stats.water.supplied === 1195 && w1.stats.water.demand === 2230 && w1.stats.water.cap === 1195 &&
        w1.stats.water.supplied < w1.stats.water.demand && w1.stats.watered === 54 && w1.stats.watered < 100 &&
        w1.stats.population === 3241 && w4.stats.population === 6048 && w1.stats.population < w4.stats.population &&
        w1.stats.jobs === 4879 && w4.stats.jobs === 9171 && w1.stats.jobs < w4.stats.jobs,
        [w1.stats.water, w1.stats.watered, w1.stats.population, w1.stats.jobs, w4.stats.population, w4.stats.jobs]);
      // con capacità sufficiente (o in eccesso) popolazione e copertura non cambiano
      const w5 = nine(5);
      check('acqua: con capacità sufficiente la popolazione non cambia',
        w4.stats.watered === 100 && w5.stats.watered === 100 &&
        w4.stats.water.supplied === w4.stats.water.demand && w4.stats.water.demand === 2255 &&
        w4.stats.water.cap === 2684 && w5.stats.water.cap === 3180 &&
        w4.stats.population === 6048 && w5.stats.population === 6048 &&
        w4.stats.jobs === 9171 && w5.stats.jobs === 9171,
        [w4.stats.water, w4.stats.watered, w4.stats.population, w4.stats.jobs, w5.stats.water, w5.stats.population, w5.stats.jobs]);
      // ticker: la fornitura sotto il 99% e la copertura che non basta
      const t1 = w1.newsTicker();
      w1.stats.garbage = 0; w1.stats.waterPollution = 0;
      const tick1 = w1.newsTicker();
      w4.stats.garbage = 0; w4.stats.waterPollution = 0;
      const tick4 = w4.newsTicker();
      check('acqua: il ticker segnala la fornitura corta',
        t1.kind === 'emergency' && tick1.kind === 'status' && tick1.priority === 3 &&
        tick1.text === 'Water supply is short: build pumps and towers' &&
        tick4.kind === 'info' && tick4.text !== tick1.text,
        [t1, tick1, tick4]);
    }

    // punto 9 gameplay (quarta tornata): RCI nei dati della città e testi dell'advisor
    {
      const fresh = new City('regione-test', 0, 0);
      check('RCI: il valore iniziale è 0,1 / 0 / 0 (scala −0,4..1)',
        fresh.rci[0] === 0.1 && fresh.rci[1] === 0 && fresh.rci[2] === 0 &&
        fresh.stats.rci[0] === 0.1 && fresh.stats.rci[1] === 0 && fresh.stats.rci[2] === 0 &&
        fresh.rci.every((v) => v >= -0.4 && v <= 1) && fresh.stats.rci.every((v) => v >= -0.4 && v <= 1) &&
        BALANCE.thresholds.rci.min.r === -0.4 && BALANCE.thresholds.rci.max === 1,
        [fresh.rci, fresh.stats.rci]);
      const c = new City('rci9', 0, 0);
      for (let r = 20; r < 140; r++) for (let cc = 20; cc < 140; cc++) {
        c.terrain.tiles[r * MAP_W + cc] = T.GRASS;
        c.terrain.height[r * MAP_W + cc] = 0.2;
      }
      c.funds = 1000000;
      const R0 = 40, C0 = 40;
      const ops: Op[] = [];
      for (let k = 0; k < 4; k++) {
        for (let cc = C0; cc <= C0 + 24; cc++) ops.push({ type: 'road', row: R0 + k * 8, col: cc });
        for (let rr = R0; rr <= R0 + 24; rr++) ops.push({ type: 'road', row: rr, col: C0 + k * 8 });
      }
      c.apply(ops);
      const zb = (z: ZoneType, br: number, bc: number) => {
        const o: Op[] = [];
        for (let r = R0 + br * 8 + 1; r < R0 + br * 8 + 8; r++) for (let cc = C0 + bc * 8 + 1; cc < C0 + bc * 8 + 8; cc++) {
          o.push({ type: 'zone', zone: z, density: 0, row: r, col: cc });
        }
        return o;
      };
      c.apply([...zb('r', 0, 0), ...zb('c', 0, 1), ...zb('i', 1, 0)]);
      c.apply([{ type: 'build', key: 'coal', row: R0 - 6, col: C0 }, { type: 'build', key: 'water', row: R0 - 6, col: C0 + 12 }]);
      let sameAll = true;
      let day1: number[] = [];
      for (let d = 0; d < 5; d++) {
        c.simulate([], []); c.settleDay();
        if (!c.stats.rci.every((v, i) => v === c.rci[i])) sameAll = false;
        if (d === 0) day1 = c.rci.slice();
      }
      const st = JSON.parse(JSON.stringify(stateOf(c)));
      const back = new City('rci9', 0, 0);
      applyState(back, st);
      const loadedSame = back.stats.rci.every((v, i) => v === back.rci[i]);
      back.simulate([], []);
      const nextSame = back.stats.rci.every((v, i) => v === back.rci[i]);
      check('RCI: stats.rci segue city.rci ogni giorno e dopo il salvataggio',
        sameAll && day1.length === 3 && rciPercent(day1 as [number, number, number]) === '12 / 9 / 9' &&
        loadedSame && nextSame && back.rci[0] > 0 && back.rci[1] > 0 && back.rci[0] <= 1 && back.rci[1] <= 1 &&
        back.stats.rci[0] === back.rci[0] && back.stats.rci[1] === back.rci[1] && back.stats.rci[2] === back.rci[2],
        [day1, sameAll, loadedSame, nextSame, back.rci, back.stats.rci]);
      // advisor: domanda RCI in percentuale e soglia 0,6 della domanda residenziale forte
      const adv = new City('regione-test', 0, 0);
      adv.stats.landValue = 60;
      adv.rci = [0.59, 0, 0];
      adv.stats.rci = [0.59, 0, 0];
      const low = advisorText('Planning', adv.stats, adv);
      const lowTopics = advisorTopics('Planning', adv.stats, adv);
      const lowBrief = advisorBriefing('Planning', adv.stats, adv);
      adv.rci = [0.6, 0, 0];
      const edge = advisorText('Planning', adv.stats, adv);
      adv.rci = [1, 0, 0];
      adv.stats.rci = [1, 0, 0];
      const high = advisorText('Planning', adv.stats, adv);
      const highTopics = advisorTopics('Planning', adv.stats, adv);
      const highBrief = advisorBriefing('Planning', adv.stats, adv);
      const des = adv.stats.desirability;
      check('advisor: i testi dicono la domanda RCI in percentuale e la soglia 0,6',
        low === 'Land value at 60%: good planning.' && edge === 'Land value at 60%: good planning.' &&
        high === 'Strong residential demand: zone new areas.' &&
        lowTopics[0] === 'Land value 60% · RCI demand 59 / 0 / 0' &&
        highTopics[0] === 'Land value 60% · RCI demand 100 / 0 / 0' &&
        lowBrief[1] === `Land value 60% · desirability ${des}% · RCI 59 / 0 / 0.` &&
        highBrief[1] === `Land value 60% · desirability ${des}% · RCI 100 / 0 / 0.` &&
        rciPercent([0.12, 0.09, 0.09]) === '12 / 9 / 9' && rciPercent([-0.4, 0.5, 1]) === '-40 / 50 / 100',
        [low, edge, high, lowTopics, highTopics, lowBrief, highBrief]);
    }

    // punto 10 gameplay (quarta tornata): cache dei conteggi e avviso rifiuti
    {
      // ruspa: l'esplosione di una centrale svuota la cache dei conteggi
      const xc = new City('regione-test', 20, 26);
      xc.funds = 1000000;
      const XA = findBuildable(xc, 50, 46);
      const xz: Op[] = [];
      for (let dy = 0; dy < 40; dy++) for (let dx = 0; dx < 40; dx++) xz.push({ type: 'zone', zone: 'i', row: XA.r + dy, col: XA.c + dx });
      xc.apply(xz);
      for (const i of [...xc.zoneTiles]) { xc.promote(i, 3); xc.promote(i, 3); }
      const xcoal = xc.apply([{ type: 'coal', row: XA.r + 42, col: XA.c }]);
      const before = xc.countBuildings('coal');
      xc.powerStress = BALANCE.rules.powerStress.explodeDays - 1;
      xc.simulate([], []);
      const afterCount = xc.countBuildings('coal');
      const afterFind = xc.findBuildings('coal').length;
      const exploded = xc.rebuildQueue.some((q) => q.key === 'coal');
      // ruspa diretta: cala subito il conteggio della centrale, non quello del parco
      const bc = new City('regione-test', 20, 27);
      bc.funds = 1000000;
      const BA = findBuildable(bc, 10, 10);
      bc.apply([{ type: 'coal', row: BA.r, col: BA.c }, { type: 'park', row: BA.r, col: BA.c + 4 }]);
      const c0 = bc.countBuildings('coal');
      const park0 = bc.countBuildings('park');
      const bres = bc.bulldoze(BA.r * MAP_W + BA.c);
      const c1 = bc.countBuildings('coal');
      check('ruspa: i conteggi degli edifici si aggiornano subito (centrale esplosa)',
        xcoal.changed && before === 1 && exploded && afterFind === 0 && afterCount === 0 && xc.powerStress === 0 &&
        c0 === 1 && park0 === 1 && bres.changed && c1 === 0 && bc.countBuildings('park') === 1,
        [xcoal.changed, before, exploded, afterFind, afterCount, c0, park0, bres, c1]);
      // avviso rifiuti: entra in coda appena i rifiuti superano la soglia, con altri dialoghi aperti
      const gc = new City('ten10', 0, 0);
      for (let r = 20; r < 140; r++) for (let cc = 20; cc < 140; cc++) {
        gc.terrain.tiles[r * MAP_W + cc] = T.GRASS;
        gc.terrain.height[r * MAP_W + cc] = 0.2;
      }
      gc.funds = 1000000;
      const GR0 = 40, GC0 = 40;
      const gops: Op[] = [];
      for (let k = 0; k < 4; k++) {
        for (let cc = GC0; cc <= GC0 + 24; cc++) gops.push({ type: 'road', row: GR0 + k * 8, col: cc });
        for (let rr = GR0; rr <= GR0 + 24; rr++) gops.push({ type: 'road', row: rr, col: GC0 + k * 8 });
      }
      gc.apply(gops);
      for (let br = 0; br < 3; br++) for (let bc2 = 0; bc2 < 3; bc2++) {
        const zt = (br + bc2) % 3 === 0 ? 'r' : (br + bc2) % 3 === 1 ? 'c' : 'i';
        const zo: Op[] = [];
        for (let r = GR0 + br * 8 + 1; r < GR0 + br * 8 + 8; r++) for (let cc = GC0 + bc2 * 8 + 1; cc < GC0 + bc2 * 8 + 8; cc++) {
          zo.push({ type: 'zone', zone: zt, density: 0, row: r, col: cc });
        }
        gc.apply(zo);
      }
      gc.apply([{ type: 'coal', row: GR0 - 6, col: GC0 }]);
      for (let k = 0; k < 4; k++) gc.apply([{ type: 'water', row: GR0 - 6, col: GC0 + 12 + k * 4 }]);
      let garbageAt = -1;
      for (let d = 0; d < 80; d++) {
        gc.simulate([], []); gc.settleDay();
        if (garbageAt < 0 && gc.dialogs.includes('garbage')) garbageAt = gc.generated;
      }
      check('rifiuti: l\'avviso entra in coda appena i rifiuti superano la soglia, anche con altri dialoghi aperti',
        BALANCE.rules.garbage.alert === 70 && garbageAt === 60 && gc.dialogs.includes('garbage') &&
        gc.dialogs.includes('gift_arco') && gc.dialogs.includes('gift_fusion') &&
        gc.stats.garbage > BALANCE.rules.garbage.alert &&
        gc.dialogs.filter((d) => d === 'garbage').length === 1,
        [garbageAt, gc.dialogs, gc.stats.garbage]);
    }

    // punto 11 gameplay (quarta tornata): banco di verifica del gameplay completo
    {
      type BenchOpts = {
        seed?: string; density?: 0 | 1 | 2; towers?: number; landfills?: number; knobs?: Record<number, number>;
      };
      // città nuova da zero con le mosse della partita di verifica: 30.000 §,
      // griglia di strade, zone R/C/I a bassa densità, centrale a carbone con
      // linea, torri dell'acqua con tubi, discariche, scuola, polizia, vigili e parco
      const benchCity = (o: BenchOpts = {}) => {
        const c = new City(o.seed ?? 'bench11', 0, 0);
        c.funds = 30000;
        for (let r = 20; r < 140; r++) for (let cc = 20; cc < 140; cc++) {
          c.terrain.tiles[r * MAP_W + cc] = T.GRASS;
          c.terrain.height[r * MAP_W + cc] = 0.2;
        }
        const R0 = 40, C0 = 40;
        const ops: Op[] = [];
        for (let k = 0; k < 4; k++) {
          for (let cc = C0; cc <= C0 + 24; cc++) ops.push({ type: 'road', row: R0 + k * 8, col: cc });
          for (let rr = R0; rr <= R0 + 24; rr++) ops.push({ type: 'road', row: rr, col: C0 + k * 8 });
        }
        c.apply(ops);
        const zoneBlocks: [ZoneType, number, number][] = [['r', 0, 0], ['c', 0, 1], ['i', 1, 0], ['r', 1, 1]];
        for (const [z, br, bc] of zoneBlocks) {
          const zo: Op[] = [];
          for (let r = R0 + br * 8 + 1; r <= R0 + br * 8 + 2; r++) for (let cc = C0 + bc * 8 + 1; cc < C0 + bc * 8 + 8; cc++) {
            zo.push({ type: 'zone', zone: z, density: o.density ?? 0, row: r, col: cc });
          }
          c.apply(zo);
        }
        c.apply([{ type: 'build', key: 'coal', row: R0 - 6, col: C0 }]);
        for (let k = 0; k < (o.towers ?? 2); k++) c.apply([{ type: 'build', key: 'water', row: R0 - 6, col: C0 + 12 + k }]);
        const builds: Op[] = [
          { type: 'build', key: 'school', row: R0 + 25, col: C0 + 9 },
          { type: 'build', key: 'police', row: R0 + 25, col: C0 + 13 },
          { type: 'build', key: 'fire', row: R0 + 25, col: C0 + 17 },
          { type: 'build', key: 'park', row: R0 + 25, col: C0 + 21 },
        ];
        const landfills = o.landfills ?? 2;
        if (landfills >= 1) builds.push({ type: 'build', key: 'landfill', row: R0 + 25, col: C0 + 1 });
        if (landfills >= 2) builds.push({ type: 'build', key: 'landfill', row: R0 + 25, col: C0 + 5 });
        for (const b of builds) c.apply([b]);
        const nets: Op[] = [];
        for (let cc = C0; cc <= C0 + 24; cc++) nets.push({ type: 'wire', row: R0 - 3, col: cc });
        for (let k = 0; k < 4; k++) {
          for (let cc = C0; cc <= C0 + 24; cc++) nets.push({ type: 'pipe', row: R0 + k * 8, col: cc });
          for (let rr = R0; rr <= R0 + 24; rr++) nets.push({ type: 'pipe', row: rr, col: C0 + k * 8 });
        }
        for (let rr = R0 - 5; rr < R0; rr++) nets.push({ type: 'pipe', row: rr, col: C0 + 12 });
        c.apply(nets);
        for (const [k, v] of Object.entries(o.knobs ?? {})) c.knobs[Number(k)] = v;
        return c;
      };
      const runDays = (c: City, days: number) => {
        for (let d = 0; d < days; d++) {
          c.simulate([], []);
          c.settleDay();
          for (const dlg of [...c.dialogs]) c.resolveDialog(dlg, false);
        }
        return c;
      };
      const maxLevel = (c: City) => c.zoneTiles.reduce((m, i) => Math.max(m, c.levelOf(i)), 0);
      const newYearCash = CALENDAR_EVENTS.find((e) => e.id === 'new_year')?.cash ?? 0;

      // 1. la città nuova cresce e resta coerente per 180 giorni
      const g = benchCity();
      const funds0 = g.funds;
      let sum = 0, minFunds = g.funds, levelsOk = true;
      for (let d = 0; d < 180; d++) {
        g.simulate([], []);
        g.settleDay();
        sum += g.stats.income - g.stats.expenses;
        minFunds = Math.min(minFunds, g.funds);
        for (const dlg of [...g.dialogs]) g.resolveDialog(dlg, false);
        if (!g.zoneTiles.every((i) => g.levelOf(i) <= zoneLevelCap(g.zoneOf(i)!, g.densityOf(i)))) levelsOk = false;
      }
      const sg = g.stats;
      check('gameplay: una città nuova con strade, zone, centrale, acqua, rifiuti e servizi cresce e resta coerente',
        sg.population === 1176 && sg.population > 1000 && sg.powered === 100 && sg.watered === 100 &&
        sg.power.supplied === sg.power.demand && sg.water.supplied === sg.water.demand &&
        sg.garbage === 30 && sg.garbage < 100 && sg.garbageStored > 0 &&
        sg.income === 1681 && sg.income > 0 && sg.expenses === 824 && minFunds > 0 &&
        Math.round(g.funds) === Math.round(funds0 + sum + newYearCash) &&
        levelsOk && maxLevel(g) === 2 && g.abandoned.size === 0 && g.buildings.size === 9 && g.zoneTiles.length === 56 &&
        sg.rci.every((v, i) => v === g.rci[i]) && g.dialogs.length === 0,
        [sg.population, sg.powered, sg.watered, sg.garbage, sg.income, sg.expenses, Math.round(g.funds),
          Math.round(funds0 + sum + newYearCash), minFunds, maxLevel(g), g.abandoned.size, sg.rci, g.rci]);

      // 2. densità media e alta con la centrale, ordinanze e bilancio
      const med = runDays(benchCity({ density: 1 }), 180);
      const hi = benchCity({ density: 2 });
      hi.apply([{ type: 'large_park', row: 43, col: 41 }, { type: 'large_park', row: 43, col: 49 }]);
      runDays(hi, 180);
      const knobsOn: Record<number, number> = {};
      const knobsOff: Record<number, number> = {};
      for (let i = 13; i <= 31; i++) { knobsOn[i] = 100; knobsOff[i] = 0; }
      const off = runDays(benchCity({ knobs: knobsOff }), 60);
      const on = runDays(benchCity({ knobs: knobsOn }), 60);
      const freshKnobs = new City('regione-test', 0, 0).knobs.slice(13);
      check('gameplay: densità media e alta, ordinanze e bilancio sotto controllo',
        maxLevel(med) === 3 && med.stats.watered === 100 && med.stats.population > 1000 &&
        maxLevel(hi) === 4 && hi.stats.population > 1000 &&
        freshKnobs.length === 19 && freshKnobs.every((v) => v === 0) &&
        off.stats.income > off.stats.expenses && off.stats.garbage === 10 && on.stats.garbage === 0 &&
        on.stats.expenses === 1183 && off.stats.expenses === 826 &&
        on.stats.pollution < off.stats.pollution && on.stats.landValue > off.stats.landValue &&
        on.stats.aura > off.stats.aura && on.stats.traffic < off.stats.traffic && on.stats.clean > off.stats.clean &&
        on.stats.waterPollution < off.stats.waterPollution && on.stats.jobs > off.stats.jobs &&
        on.stats.approval > off.stats.approval && on.rci[1] > off.rci[1] && on.rci[2] > off.rci[2],
        [maxLevel(med), maxLevel(hi), freshKnobs.every((v) => v === 0), on.stats, off.stats]);

      // 3. blackout, capacità dell'acqua e lotti senza terra
      const bA = runDays(benchCity(), 20), bB = runDays(benchCity(), 20);
      bB.powerStress = 109;
      bA.simulate([], []); bB.simulate([], []);
      const w1 = benchCity({ density: 2, towers: 1 });
      w1.apply([{ type: 'large_park', row: 43, col: 41 }, { type: 'large_park', row: 43, col: 49 }]);
      runDays(w1, 180);
      const w2 = benchCity({ density: 2, towers: 2 });
      w2.apply([{ type: 'large_park', row: 43, col: 41 }, { type: 'large_park', row: 43, col: 49 }]);
      runDays(w2, 180);
      const zero = { relief: 0, water: 0, trees: 0, border: 'region' as const, center: 'plain' as const };
      const aSeed = encodeRegionSeed(TERRAIN_PRESETS[0].base, TERRAIN_PRESETS[0].options);
      const waterOnly = (t: { tiles: Uint8Array }) => {
        for (let k = 0; k < t.tiles.length; k++) if (t.tiles[k] !== T.WATER && t.tiles[k] !== T.RIVER) return false;
        return true;
      };
      const waterLot = regionLots(aSeed).find((l) => waterOnly(generateTerrainArea(aSeed, l.x, l.y, l.w, l.h)));
      let islandOk = false, islandPop = 0;
      if (waterLot) {
        const isl = generateCityTerrain(aSeed, waterLot.x, waterLot.y, waterLot.w, waterLot.h, zero, 0);
        const c = new City(aSeed, waterLot.x, waterLot.y, undefined, undefined, waterLot.w, waterLot.h);
        const regen = c.terrainRegenerate(isl);
        const cr = Math.floor(c.h / 2), cc = Math.floor(c.w / 2);
        const ops: Op[] = [];
        for (let x = cc - 10; x <= cc + 10; x++) ops.push({ type: 'road', row: cr, col: x });
        for (let r = cr + 1; r <= cr + 3; r++) for (let x = cc - 10; x <= cc + 10; x++) ops.push({ type: 'zone', zone: 'r', row: r, col: x });
        ops.push({ type: 'build', key: 'coal', row: cr - 8, col: cc - 8 }, { type: 'build', key: 'water', row: cr - 8, col: cc + 6 });
        const res = c.apply(ops);
        runDays(c, 60);
        islandOk = regen && res.changed && c.countBuildings('coal') === 1 && c.countBuildings('water') === 1;
        islandPop = c.stats.population;
      }
      check('gameplay: blackout, capacità dell\'acqua e lotti senza terra',
        bA.stats.population === 1176 && !bA.stats.blackout && bB.stats.blackout &&
        bB.stats.population === 564 && bB.stats.population < bA.stats.population &&
        bB.stats.approval === 40 && bB.stats.approval < bA.stats.approval &&
        w1.stats.water.supplied < w1.stats.water.demand && w1.stats.watered === 79 &&
        w2.stats.watered === 100 && w1.stats.population === 5298 && w2.stats.population === 6720 &&
        w1.stats.population < w2.stats.population && !!waterLot && islandOk && islandPop > 0,
        [bA.stats.population, bB.stats.population, bB.stats.approval, bA.stats.approval, w1.stats.watered,
          w2.stats.watered, w1.stats.population, w2.stats.population, !!waterLot, islandOk, islandPop]);

      // 4. salvataggio e caricamento in mezzo alla partita (giorno 90)
      const sv = runDays(benchCity(), 90);
      const savedState = JSON.parse(JSON.stringify(stateOf(sv)));
      const savedBytes = await encodeCitySave(sv);
      const back = await decodeCitySave('bench11', 0, 0, savedBytes);
      applyState(back, savedState);
      const sameState = sv.stats.population === back.stats.population && sv.stats.income === back.stats.income &&
        sv.stats.expenses === back.stats.expenses && sv.stats.approval === back.stats.approval &&
        Math.round(sv.funds) === Math.round(back.funds) && sv.rci.every((v, i) => v === back.rci[i]) &&
        back.zoneTiles.length === sv.zoneTiles.length && back.buildings.size === sv.buildings.size &&
        back.generated === 90 && sv.generated === 90;
      sv.simulate([], []); back.simulate([], []);
      check('gameplay: salvataggio e caricamento in mezzo alla partita',
        sameState && sv.stats.population === 1176 && back.stats.population === 1176 &&
        sv.stats.income === 1681 && back.stats.income === 1681 &&
        sv.stats.expenses === 825 && back.stats.expenses === 825 &&
        sv.stats.approval === 43 && back.stats.approval === 43 && sv.stats.population === back.stats.population,
        [sameState, sv.stats.population, back.stats.population, sv.stats.income, back.stats.income,
          sv.stats.expenses, back.stats.expenses, sv.stats.approval, back.stats.approval]);

      // 5. città di partenza su lotti veri: 12 lotti dei quattro terreni
      const realLots: { seed: string; lot: { x: number; y: number; w: number; h: number } }[] = [];
      for (const p of TERRAIN_PRESETS) {
        const seed = encodeRegionSeed(p.base, p.options);
        const lots = regionLots(seed);
        const step = Math.max(1, Math.floor(lots.length / 40));
        let got = 0;
        for (let k = 0; k < lots.length && got < 3; k += step) {
          const l = lots[k];
          if (!hasBuildableTile(generateTerrainArea(seed, l.x, l.y, l.w, l.h))) continue;
          realLots.push({ seed, lot: l });
          got++;
        }
      }
      let totalTowns = 0, missingN = 0, okTowns = 0;
      for (const rl of realLots) for (const t of STARTER_TOWNS) {
        const c = new City(rl.seed, rl.lot.x, rl.lot.y, undefined, undefined, rl.lot.w, rl.lot.h);
        const res = c.applyStarterTown(t.key);
        const want = starterTownOps(t.key, c.w, c.h, c.year).filter((o) => o.type === 'build');
        totalTowns++;
        missingN += res.missing.length;
        if (res.changed && res.missing.length === 0 && res.placed > 0 && want.every((o) => c.findBuildings(o.key).length === 1)) okTowns++;
      }
      let zoned = 0, grew = 0;
      const grewPops: number[] = [];
      for (const rl of realLots) {
        const c = new City(rl.seed, rl.lot.x, rl.lot.y, undefined, undefined, rl.lot.w, rl.lot.h);
        c.applyStarterTown('grid');
        if (c.zoneTiles.length === 0) continue;
        zoned++;
        runDays(c, 120);
        if (c.stats.population > 0) { grew++; grewPops.push(c.stats.population); }
      }
      check('gameplay: città di partenza su lotti veri',
        realLots.length >= 12 && totalTowns === realLots.length * STARTER_TOWNS.length &&
        okTowns === totalTowns && missingN === 0 && zoned >= 10 && grew === zoned && grewPops.length === zoned,
        [realLots.length, totalTowns, okTowns, missingN, zoned, grew, grewPops]);
    }

    // settore industriale: la densità alta arriva al livello 3 (impianto, capacità 210)
    const iz = new City('regione-test', 24, 17);
    iz.funds = 800000;
    const IA = findBuildable(iz, 26, 26);
    const IR = snap(IA.r, 3) + 3, ICOL = snap(IA.c, 3) + 3;
    const izOps: Op[] = [];
    for (let dy = 0; dy <= 1; dy++) for (let dx = 0; dx <= 5; dx++) izOps.push({ type: 'zone', zone: 'i', density: 2, row: IR + dy, col: ICOL + dx });
    for (let dx = 0; dx <= 6; dx++) izOps.push({ type: 'road', row: IR + 2, col: ICOL + dx });
    izOps.push({ type: 'tower', row: IR - 1, col: ICOL - 1 });
    for (let dx = 0; dx <= 6; dx++) izOps.push({ type: 'wire', row: IR - 1, col: ICOL + dx });
    izOps.push({ type: 'water', row: IR, col: ICOL + 6 });
    for (let dx = 0; dx <= 6; dx++) izOps.push({ type: 'pipe', row: IR, col: ICOL + dx });
    const izRes = iz.apply(izOps);
    // parchi attorno: alzano il valore del quartiere (la densità alta vuole almeno 0,50)
    for (let k = 0; k < 4; k++) iz.apply([{ type: 'large_park', row: snap(IA.r + 4, 2) + (k >> 1) * 4, col: snap(ICOL - 4, 2) + (k & 1) * 4 }]);
    for (let d = 0; d < 240; d++) iz.simulate([], []);
    const iLvls = [...iz.zoneTiles].filter((i) => iz.zoneOf(i) === 'i').map((i) => iz.levelOf(i));
    const iMax = iLvls.length ? Math.max(...iLvls) : 0;
    check('settore industriale: la densità alta arriva al livello 3 (impianto, capacità 210)',
      izRes.changed && iLvls.length > 0 && iMax === 3 && capacityFor('i', 3) === 210 &&
      iz.stats.landValue >= 50 && iz.stats.jobs > 0,
      [iLvls, iz.stats.landValue, iz.stats.powered, iz.stats.watered, iz.stats.jobs]);

    // livelli massimi per densità: R/C 2 (bassa), 3 (media), 4 (alta); I 2, 2, 3 (impianto)
    check('zone: livello massimo per densità (R/C 2, 3, 4; I 2, 2, 3)',
      zoneLevelCap('r', 0) === 2 && zoneLevelCap('r', 1) === 3 && zoneLevelCap('r', 2) === 4 &&
      zoneLevelCap('c', 0) === 2 && zoneLevelCap('c', 1) === 3 && zoneLevelCap('c', 2) === 4 &&
      zoneLevelCap('i', 0) === 2 && zoneLevelCap('i', 1) === 2 && zoneLevelCap('i', 2) === 3 &&
      capacityFor('r', zoneLevelCap('r', 0)) === 42 && capacityFor('r', zoneLevelCap('r', 2)) === 240 &&
      capacityFor('c', zoneLevelCap('c', 2)) === 210 && capacityFor('i', zoneLevelCap('i', 0)) === 85 &&
      capacityFor('i', zoneLevelCap('i', 2)) === 210,
      [zoneLevelCap('r', 0), zoneLevelCap('r', 1), zoneLevelCap('r', 2), zoneLevelCap('i', 0), zoneLevelCap('i', 2)]);

    // HEA: vita media con ospedale, EQ per età con scuole/college/biblioteche/musei, forza lavoro e attrattiva
    const mkZoneTown = (sx: number, sy: number) => {
      const c = new City('regione-test', sx, sy);
      c.funds = 500000;
      const Z = findBuildable(c, 34, 16);
      const R0 = snap(Z.r, 3) + 3, C0 = snap(Z.c, 3) + 3;
      const ops: Op[] = [];
      for (let dy = 0; dy <= 1; dy++) for (let dx = 0; dx <= 11; dx++) ops.push({ type: 'zone', zone: 'r', row: R0 + dy, col: C0 + dx });
      for (let dx = 0; dx <= 12; dx++) ops.push({ type: 'road', row: R0 + 2, col: C0 + dx });
      c.apply(ops);
      return { c, R0, C0 };
    };
    const plainH = mkZoneTown(24, 6);
    plainH.c.simulate([], []);
    const baseLife = plainH.c.stats.lifeExpectancy;
    const baseEqYoung = plainH.c.stats.eqYoung;
    const baseWork = plainH.c.stats.workforcePct;
    const baseDes = plainH.c.stats.desirability;
    const heaC = mkZoneTown(24, 7);
    const hosp = heaC.c.apply([{ type: 'hospital', row: heaC.R0 + 4, col: heaC.C0 }]);
    const schoolR = heaC.c.apply([{ type: 'school', row: heaC.R0 + 8, col: heaC.C0 }]);
    const collegeR = heaC.c.apply([{ type: 'college', row: heaC.R0 + 12, col: heaC.C0 }]);
    const libR = heaC.c.apply([{ type: 'library', row: heaC.R0 + 16, col: heaC.C0 }]);
    const musR = heaC.c.apply([{ type: 'museum', row: heaC.R0 + 20, col: heaC.C0 }]);
    const zooR = heaC.c.apply([{ type: 'zoo', row: heaC.R0 + 24, col: heaC.C0 }]);
    const parkR = heaC.c.apply([{ type: 'large_park', row: heaC.R0 + 4, col: heaC.C0 + 6 }]);
    heaC.c.simulate([], []);
    const hs = heaC.c.stats;
    // senza biblioteche né musei l'istruzione degli adulti si spegne
    const noLib = mkZoneTown(24, 8);
    noLib.c.apply([{ type: 'school', row: noLib.R0 + 4, col: noLib.C0 }, { type: 'college', row: noLib.R0 + 8, col: noLib.C0 }]);
    noLib.c.simulate([], []);
    check('HEA: ospedale, scuole, college, biblioteche e musei alzano vita media, EQ per età, forza lavoro e attrattiva',
      hosp.changed && schoolR.changed && collegeR.changed && libR.changed && musR.changed && zooR.changed && parkR.changed &&
      baseEqYoung < 10 && hs.lifeExpectancy > baseLife && hs.lifeExpectancy >= 75 && hs.lifeExpectancy <= 90 &&
      hs.eqYoung > baseEqYoung && hs.eqAdult > 0 && hs.eqOld > 0 && hs.eqAdult > noLib.c.stats.eqAdult &&
      hs.workforcePct > baseWork && hs.desirability > baseDes && heaC.c.specialAreas().length === 0,
      [baseLife, hs.lifeExpectancy, baseEqYoung, hs.eqYoung, hs.eqAdult, noLib.c.stats.eqAdult, hs.eqOld, baseWork, hs.workforcePct, baseDes, hs.desirability, [hosp, schoolR, collegeR, libR, musR, zooR, parkR]]);

    // NIMBY: carcere e discarica abbassano il valore; parchi alzano l'attrattiva e regalano soldi con aura alta
    const nimA = mkZoneTown(24, 9);
    nimA.c.simulate([], []);
    const nimB = mkZoneTown(24, 10);
    const jailRes = nimB.c.apply([{ type: 'jail', row: nimB.R0 + 4, col: nimB.C0 }]);
    nimB.c.simulate([], []);
    // dieci piazze: aura alta → regalo dei cittadini (gift_cash)
    const charm = new City('regione-test', 24, 11);
    charm.funds = 500000;
    const CH = findBuildable(charm, 30, 24);
    const CR = snap(CH.r, 3) + 3, CC2 = snap(CH.c, 3) + 2;
    const plazaOps: Op[] = [];
    for (let k = 0; k < 12; k++) plazaOps.push({ type: 'plaza', row: snap(CR + Math.floor(k / 3) * 4, 2), col: snap(CC2 + (k % 3) * 4, 2) });
    plazaOps.push({ type: 'zone', zone: 'r', row: CR, col: CC2 }, { type: 'zone', zone: 'r', row: CR, col: CC2 + 1 });
    const plazaRes = charm.apply(plazaOps);
    charm.generated = 299;
    charm.simulate([], []);
    const charmAura = charm.stats.aura;
    const gift = charm.dialogs.includes('gift_cash');
    const giftFunds = charm.funds;
    charm.resolveDialog('gift_cash', true);
    check('NIMBY e regali: il carcere abbassa il valore del terreno, l\'aura alta porta il regalo dei cittadini',
      nimA.c.stats.landValue > 0 && jailRes.changed && nimB.c.stats.landValue < nimA.c.stats.landValue &&
      plazaRes.changed && charmAura >= 60 && gift && charm.funds === giftFunds + 10000 &&
      !charm.dialogs.includes('gift_cash'),
      [nimA.c.stats.landValue, nimB.c.stats.landValue, charmAura, gift, giftFunds, charm.funds]);

    // scenari: obiettivi estesi (education, health, aura) e scenario creato dal sindaco
    const auraDef = scenarioById('charming');
    const auraProg = auraDef ? scenarioProgress(auraDef, { ...charm.stats, aura: 45 }) : null;
    const scr = new City('regione-test', 24, 12);
    const customAura = scr.startCustomScenario({
      id: 'custom', name: 'Aura goal', brief: 'Reach 50 aura', goal: 'aura', target: 50, months: 48, reward: 2000, medal: 'gold',
    });
    check('scenari: obiettivi education, health e aura con avanzamento e scenario del sindaco',
      SCENARIOS.some((d) => d.goal === 'education') && SCENARIOS.some((d) => d.goal === 'health') &&
      SCENARIOS.some((d) => d.goal === 'aura') && !!auraDef && auraDef.goal === 'aura' &&
      auraProg !== null && auraProg.current === 45 && auraProg.target === 70 && auraProg.ratio > 0.6 && auraProg.ratio < 0.7 &&
      customAura && scr.scenario?.custom?.goal === 'aura',
      [auraProg, customAura, SCENARIOS.map((d) => d.goal)]);

    // de-zone: toglie una zona R/C/I senza demolire strade o reti
    const dzc = new City('regione-test', 24, 13);
    dzc.funds = 100000;
    const DZ = findBuildable(dzc, 10, 10);
    dzc.apply([{ type: 'road', row: DZ.r, col: DZ.c }, { type: 'pipe', row: DZ.r, col: DZ.c + 1 },
      { type: 'zone', zone: 'r', row: DZ.r, col: DZ.c + 1 }]);
    const emptyDe = dzc.apply([{ type: 'dezone', row: DZ.r + 1, col: DZ.c }]);
    const deRes = dzc.apply([{ type: 'dezone', row: DZ.r, col: DZ.c + 1 }]);
    const deIdx = DZ.r * MAP_W + DZ.c + 1;
    check('de-zone: toglie la zona senza toccare strada e tubo',
      !emptyDe.changed && emptyDe.message === 'No zone here' && deRes.changed && deRes.cost === 1 &&
      dzc.types[deIdx] === 0 && dzc.pipes[deIdx] === 1 && isRoadCode(dzc.types[DZ.r * MAP_W + DZ.c]),
      [emptyDe, deRes, dzc.types[deIdx], dzc.pipes[deIdx]]);

    // zone a densità media e alta: strada ed de-zone le tolgono da zoneTiles e azzerano i livelli
    const hzc = new City('regione-test', 24, 15);
    hzc.funds = 300000;
    const HZ = findBuildable(hzc, 12, 14);
    const hr = snap(HZ.r, 2), hc0 = snap(HZ.c, 2);
    hzc.apply([
      { type: 'zone', zone: 'c', density: 2, row: hr, col: hc0 },
      { type: 'zone', zone: 'r', density: 1, row: hr, col: hc0 + 1 },
      { type: 'zone', zone: 'i', density: 2, row: hr, col: hc0 + 2 },
    ]);
    const hIdx = [hr * MAP_W + hc0, hr * MAP_W + hc0 + 1, hr * MAP_W + hc0 + 2];
    const hzBefore = hzc.zoneTiles.length;
    for (const i of hIdx) {
      const code = hzc.zoneOf(i) === 'i' ? 3 : 2;
      hzc.promote(i, code);
      hzc.promote(i, code);
    }
    const hzLevels = hIdx.map((i) => hzc.levelOf(i));
    const hRoad = hzc.apply([{ type: 'road', row: hr, col: hc0 }]);
    const hDe = hzc.apply([{ type: 'dezone', row: hr, col: hc0 + 1 }]);
    const hInList = hIdx.map((i) => hzc.zoneTiles.includes(i));
    const hLvAfter = hIdx.map((i) => hzc.levelOf(i));
    hzc.simulate([], []);
    check('zone di densità media e alta: strada e de-zone le tolgono da zoneTiles e azzerano i livelli',
      hzBefore === 3 && hzLevels.every((l) => l >= 2) && hRoad.changed && hDe.changed &&
      !hInList[0] && !hInList[1] && hInList[2] &&
      hLvAfter[0] === 0 && hLvAfter[1] === 0 && hLvAfter[2] === hzLevels[2] &&
      hzc.zoneTiles.length === 1 && isRoadCode(hzc.types[hIdx[0]]) && hzc.types[hIdx[1]] === 0 &&
      hzc.zoneOf(hIdx[2]) === 'i' && hzc.stats.jobs >= 0 && Number.isFinite(hzc.stats.population),
      [hzBefore, hInList, hLvAfter, hzc.zoneTiles.length, hzc.stats.jobs]);

    // salvataggio: le zone speciali (codici 60..62) e i rifiuti restano nel blob e nello stato
    const sv = new City('regione-test', 24, 14);
    sv.funds = 500000;
    const SV = findBuildable(sv, 12, 12);
    const SR = snap(SV.r, 2) + 2, SC = snap(SV.c, 2) + 2;
    sv.apply([{ type: 'road', row: SR + 2, col: SC }, { type: 'road', row: SR + 2, col: SC + 1 }]);
    sv.apply([{ type: 'special', kind: 'landfill', row: SR, col: SC }, { type: 'special', kind: 'landfill', row: SR, col: SC + 1 },
      { type: 'special', kind: 'landfill', row: SR + 1, col: SC }, { type: 'special', kind: 'landfill', row: SR + 1, col: SC + 1 }]);
    sv.simulate([], []);
    const svArea = sv.specialAreas()[0];
    const svBytes = await encodeCitySave(sv);
    const svBack = await decodeCitySave('regione-test', 24, 14, svBytes);
    applyState(svBack, JSON.parse(JSON.stringify(stateOf(sv))));
    const sbArea = svBack.specialAreas()[0];
    check('salvataggio: la discarica a zona resta nel blob e con i rifiuti nello stato',
      isSpecialCode(svBack.types[SR * MAP_W + SC]) && svBack.types[SR * MAP_W + SC] === SPECIAL_CODES.landfill &&
      !!svArea && !!sbArea && sbArea.kind === 'landfill' && sbArea.tiles.length === 4 &&
      Math.abs((svBack.garbageFills.get(sbArea.o) ?? 0) - (sv.garbageFills.get(svArea.o) ?? 0)) < 0.01 &&
      svBack.stats.lifeExpectancy === sv.stats.lifeExpectancy && svBack.stats.desirability === sv.stats.desirability,
      [svArea, sbArea, sv.garbageFills.get(svArea?.o ?? -1), svBack.garbageFills.get(sbArea?.o ?? -1)]);
  }


  // ------------------------------------------- WP-06: interfaccia, mappe dati, query, ticker e snapshot
  {
    // mappe dati: zone, densità, corrente, infiammabilità, criminalità, acqua, oltre alle mappe esistenti
    const ov = new City('regione-test', 26, 1);
    ov.funds = 500000;
    const OA = findBuildable(ov, 34, 34);
    const OR = snap(OA.r, 3) + 3, OC = snap(OA.c, 3) + 3;
    const oOps: Op[] = [];
    for (let dx = 0; dx <= 13; dx++) oOps.push({ type: 'road', row: OR + 2, col: OC + dx });
    for (let dy = 0; dy <= 1; dy++) {
      for (let dx = 0; dx <= 3; dx++) oOps.push({ type: 'zone', zone: 'r', row: OR + dy, col: OC + dx });
      for (let dx = 4; dx <= 7; dx++) oOps.push({ type: 'zone', zone: 'c', row: OR + dy, col: OC + dx });
      for (let dx = 8; dx <= 11; dx++) oOps.push({ type: 'zone', zone: 'i', row: OR + dy, col: OC + dx });
    }
    oOps.push({ type: 'tower', row: OR - 1, col: OC }, { type: 'water', row: OR, col: OC + 12 });
    for (let dx = 0; dx <= 13; dx++) oOps.push({ type: 'wire', row: OR - 1, col: OC + dx });
    for (let dx = 0; dx <= 13; dx++) oOps.push({ type: 'pipe', row: OR, col: OC + dx });
    const ovRes = ov.apply(oOps);
    for (const i of [...ov.zoneTiles]) ov.promote(i, ov.zoneOf(i) === 'c' ? 2 : ov.zoneOf(i) === 'i' ? 3 : 1);
    for (let d = 0; d < 4; d++) ov.simulate([], []);
    const g = ov.overlayData();
    const allArrays: [string, number[]][] = [
      ['solar', g.solar], ['rci', g.rci], ['rciR', g.rciR], ['rciC', g.rciC], ['rciI', g.rciI],
      ['pol', g.pol], ['lv', g.lv], ['tr', g.tr], ['aura', g.aura],
      ['crime', g.crime], ['dens', g.dens], ['power', g.power], ['flam', g.flam], ['water', g.water], ['zones', g.zones],
    ];
    const arraysOk = g.n === 64 && allArrays.every(([, arr]) => Array.isArray(arr) && arr.length === 4096 &&
      arr.every((v) => typeof v === 'number' && Number.isFinite(v)));
    const inRange = g.crime.every((v) => v >= 0 && v <= 1) && g.dens.every((v) => v >= 0 && v <= 1) &&
      g.power.every((v) => v >= 0 && v <= 1) && g.flam.every((v) => v >= 0 && v <= 1) &&
      g.water.every((v) => v >= 0 && v <= 1);
    const kindOk = g.zones.some((v) => v === 1) && g.zones.some((v) => v === 2) && g.zones.some((v) => v === 3) &&
      g.dens.some((v) => v > 0.2) && g.power.some((v) => v > 0.5) && g.flam.some((v) => v > 0.1) &&
      g.crime.some((v) => v > 0) && g.water.some((v) => v > 0);
    check('mappe dati: 15 mappe 64×64 (anche criminalità, densità, corrente, infiammabilità, acqua e zone) senza NaN',
      ovRes.changed && arraysOk && inRange && kindOk &&
      ov.dataGrid().crime.length === 4096,
      [ovRes, arraysOk, inRange, kindOk]);

    // trattamento acque: la mappa dell'acqua si abbassa vicino all'impianto
    const waterSum = (city: City) => city.overlayData().water.reduce((a, v) => a + v, 0);
    const wBefore = waterSum(ov);
    const tb = findBuildable(ov, 6, 6);
    const trOv = ov.apply([{ type: 'treatment', row: snap(tb.r, 2), col: snap(tb.c, 2) }]);
    ov.simulate([], []);
    const wAfter = waterSum(ov);
    check('mappa acqua: il trattamento acque abbassa i valori dell\'inquinamento dell\'acqua',
      trOv.changed && wBefore > 0 && wAfter < wBefore, [wBefore, wAfter]);

    // minimappa: zone di ogni densità con il loro colore, strade, edifici e terreno
    const mo = (code: number) => minimapOverlayColor(code);
    check('minimappa: zone di ogni densità con il loro colore (bassa, media e alta)',
      mo(zoneCode('r', 0)) === MINIMAP_COLORS.zones.r && mo(zoneCode('r', 1)) === MINIMAP_COLORS.zones.r &&
      mo(zoneCode('r', 2)) === MINIMAP_COLORS.zones.r && mo(zoneCode('c', 0)) === MINIMAP_COLORS.zones.c &&
      mo(zoneCode('c', 1)) === MINIMAP_COLORS.zones.c && mo(zoneCode('c', 2)) === MINIMAP_COLORS.zones.c &&
      mo(zoneCode('i', 0)) === MINIMAP_COLORS.zones.i && mo(zoneCode('i', 1)) === MINIMAP_COLORS.zones.i &&
      mo(zoneCode('i', 2)) === MINIMAP_COLORS.zones.i &&
      mo(roadCodeOf('street')) === MINIMAP_COLORS.roads.street && mo(roadCodeOf('road')) === MINIMAP_COLORS.roads.road &&
      mo(roadCodeOf('avenue')) === MINIMAP_COLORS.roads.avenue && mo(roadCodeOf('highway')) === MINIMAP_COLORS.roads.highway &&
      mo(roadCodeOf('railtrack')) === MINIMAP_COLORS.roads.railtrack &&
      mo(0) === null && mo(BUILDING_CODE.coal) === MINIMAP_COLORS.building &&
      new Set([MINIMAP_COLORS.zones.r, MINIMAP_COLORS.zones.c, MINIMAP_COLORS.zones.i, MINIMAP_COLORS.building]).size === 4,
      [mo(zoneCode('r', 2)), mo(zoneCode('c', 1)), mo(zoneCode('i', 2)), mo(BUILDING_CODE.coal)]);
    check('minimappa: colori del terreno (acqua, roccia, sabbia, bosco, prato)',
      minimapTerrainColor(T.WATER) === MINIMAP_COLORS.water && minimapTerrainColor(T.RIVER) === MINIMAP_COLORS.water &&
      minimapTerrainColor(T.ROCK) === MINIMAP_COLORS.rock && minimapTerrainColor(T.SNOW) === MINIMAP_COLORS.rock &&
      minimapTerrainColor(T.SAND) === MINIMAP_COLORS.sand && minimapTerrainColor(T.FOREST) === MINIMAP_COLORS.forest &&
      minimapTerrainColor(T.GIANT_TREE) === MINIMAP_COLORS.forest && minimapTerrainColor(T.GRASS) === MINIMAP_COLORS.grass &&
      new Set([MINIMAP_COLORS.water, MINIMAP_COLORS.rock, MINIMAP_COLORS.sand, MINIMAP_COLORS.forest, MINIMAP_COLORS.grass]).size === 5,
      [minimapTerrainColor(T.WATER), minimapTerrainColor(T.GRASS), minimapTerrainColor(T.SAND)]);
    check('minimappa: tornando a Normal map la sovrapposizione si spegne',
      nextMiniLayer('pol', 'none') === 'normal' && nextMiniLayer('pol', 'pol') === 'pol' &&
      nextMiniLayer('normal', 'tr') === 'normal' && nextMiniLayer('aura', 'none') === 'normal' &&
      nextMiniLayer('normal', 'none') === 'normal' && nextMiniLayer('water', 'crime') === 'crime',
      [nextMiniLayer('pol', 'none'), nextMiniLayer('pol', 'pol'), nextMiniLayer('normal', 'tr')]);

    // Query: zona, strada, edificio, storico e abbandono
    const qc = new City('regione-test', 26, 2);
    qc.funds = 500000;
    const QA = findBuildable(qc, 30, 30);
    const QR = snap(QA.r, 3) + 3, QC = snap(QA.c, 3) + 3;
    qc.apply([
      { type: 'road', row: QR + 2, col: QC }, { type: 'road', row: QR + 2, col: QC + 1 },
      { type: 'zone', zone: 'r', row: QR, col: QC }, { type: 'zone', zone: 'r', row: QR, col: QC + 1 },
      { type: 'tower', row: QR - 1, col: QC }, { type: 'water', row: QR, col: QC + 2 },
      { type: 'wire', row: QR - 1, col: QC + 1 }, { type: 'pipe', row: QR, col: QC + 1 },
    ]);
    const zq = qc.zoneTiles[0];
    qc.promote(zq, 1);
    const qz = qc.queryDetails(Math.floor(zq / MAP_W), zq % MAP_W);
    const qSt = qc.queryDetails(QR + 2, QC);
    // edificio: ospedale con capacità e consumi; storico (la ruspa non lo demolisce)
    const hospSpot = findBuildable(qc, 8, 8);
    const hospRes = qc.apply([{ type: 'hospital', row: hospSpot.r, col: hospSpot.c }]);
    const hospB = qc.findBuildings('hospital')[0];
    const hospR = hospB ? Math.floor(hospB.o / MAP_W) + 1 : 0, hospC = hospB ? (hospB.o % MAP_W) + 1 : 0;
    const qb = hospB ? qc.queryDetails(hospR, hospC) : null;
    const histRes = qb ? qc.makeHistorical(hospR, hospC) : false;
    const qh = hospB ? qc.queryDetails(hospR, hospC) : null;
    const histDemol = hospB ? qc.apply([{ type: 'bulldoze', row: Math.floor(hospB.o / MAP_W), col: hospB.o % MAP_W }]) : null;
    check('query: zona (capacità, corrente, acqua, strada, crescita) e strada (usura)',
      !!qz.zone && qz.zone.kind === 'r' && qz.zone.level === 1 && qz.zone.capacity === capacityFor('r', 1) &&
      qz.zone.powered && qz.zone.watered && qz.zone.road && qz.zone.need === 0 &&
      qz.zone.value === qc.valueAt(Math.floor(zq / MAP_W), zq % MAP_W) &&
      qz.history.growthDays === 0 &&
      !!qSt.road && qSt.road.variant === 'road' && qSt.road.wear === 1 && !qSt.road.hole,
      [qz, qSt]);
    // la Query dice anche il valore del blocco e la soglia della densità per i livelli oltre il primo
    const qNeed = (dens: 1 | 2) => {
      const c = new City('regione-test', 26, 3);
      c.funds = 100000;
      const QN = findBuildable(c, 20, 20);
      c.apply([{ type: 'zone', zone: 'r', density: dens, row: QN.r, col: QN.c }]);
      const qd = c.queryDetails(QN.r, QN.c);
      return qd.zone ? { need: qd.zone.need, value: qd.zone.value, block: c.valueAt(QN.r, QN.c) } : null;
    };
    const qMed = qNeed(1), qHigh = qNeed(2);
    check('query: zona media e alta dicono il valore del blocco e la soglia (0,40 e 0,50)',
      !!qMed && !!qHigh &&
      qMed.need === BALANCE.thresholds.rci.density.medium && qHigh.need === BALANCE.thresholds.rci.density.high &&
      qMed.value === qMed.block && qHigh.value === qHigh.block,
      [qMed, qHigh]);
    check('query: edificio con uso, età e storico (la ruspa non lo demolisce)',
      hospRes.changed && !!qb && !!qb.building && qb.building.label === 'Hospital' && qb.building.size === 3 &&
      qb.building.capacity === 900 && qb.building.power === -45 && qb.building.water === -35 &&
      qb.building.jobs === undefined && qb.building.ageYears === 0 && qb.building.builtYear === qc.year &&
      !qb.building.historical && histRes && !!qh && !!qh.building && qh.building.historical &&
      !!histDemol && !histDemol.changed && histDemol.message === 'Historical buildings cannot be demolished' &&
      !!hospB && qc.buildings.has(hospB.o),
      [qb, qh, histDemol]);

    // abbandono: edificio senza corrente o acqua per 45 giorni, motivo e crollo dopo 90
    const ab = new City('regione-test', 26, 5);
    ab.funds = 500000;
    const AB = findBuildable(ab, 16, 16);
    const AR = snap(AB.r, 3) + 3, AC = snap(AB.c, 3) + 3;
    const abRes = ab.apply([{ type: 'hospital', row: AR, col: AC }]);
    const abB = ab.findBuildings('hospital')[0];
    const abR = abB ? Math.floor(abB.o / MAP_W) + 1 : 0, abC = abB ? (abB.o % MAP_W) + 1 : 0;
    const abHist = abB ? ab.makeHistorical(abR, abC) : false;
    if (abB) ab.unserved.set(abB.o, BALANCE.rules.abandon.days - 1);
    ab.simulate([], []);
    const ab1 = abB ? ab.abandoned.get(abB.o) : undefined;
    const qa = abB ? ab.queryDetails(abR, abC) : null;
    check('abbandono: dopo 45 giorni senza servizi l\'edificio è abbandonato con il motivo (anche se storico)',
      abRes.changed && abHist && !!abB && ab.abandoned.has(abB.o) && ab1?.reason === 'No power' && ab1?.days === 1 &&
      !!qa && !!qa.building && qa.building.abandoned && qa.building.abandonReason === 'No power' &&
      qa.building.historical,
      [ab1, qa?.building]);
    if (abB) {
      // alimentandolo di nuovo l'abbandono si azzera
      ab.apply([{ type: 'tower', row: AR + 3, col: AC }, { type: 'water', row: AR + 3, col: AC + 1 }]);
      ab.simulate([], []);
      const recovered = !ab.abandoned.has(abB.o) && !ab.unserved.has(abB.o);
      // tolta di nuovo la corrente e l'acqua: si abbandona e poi crolla dopo 90 giorni (anche se storico)
      for (const bb of [...ab.buildings.values()]) if (bb.key === 'tower' || bb.key === 'water') ab.bulldoze(bb.o, true);
      ab.unserved.set(abB.o, BALANCE.rules.abandon.days - 1);
      ab.simulate([], []);
      const ab2 = ab.abandoned.get(abB.o);
      ab.unserved.set(abB.o, BALANCE.rules.abandon.days - 1);
      ab.abandoned.set(abB.o, { reason: ab2?.reason ?? 'No power', days: BALANCE.rules.abandon.collapseDays - 1 });
      ab.simulate([], []);
      check('abbandono: l\'edificio storico si riprende se torna servito e crolla dopo 90 giorni senza rinascere',
        recovered && !ab.buildings.has(abB.o) && !ab.rebuildQueue.some((rq) => rq.o === abB.o) &&
        ab.types[abB.o] === 0 && !ab.abandoned.has(abB.o),
        [recovered, ab.buildings.has(abB.o), ab.rebuildQueue.slice(-2), ab2]);
    }
    // abbandono: senza l'altra rete restano centrali, torri dell'acqua e parchi
    // (va in abbandono solo chi consuma il servizio, valore negativo)
    {
      const nb = new City('ord5', 0, 0);
      nb.funds = 1000000;
      for (let r = 20; r < 200; r++) for (let c2 = 20; c2 < 200; c2++) {
        nb.terrain.tiles[r * MAP_W + c2] = T.GRASS;
        nb.terrain.height[r * MAP_W + c2] = 0.2;
      }
      const nres = nb.apply([
        { type: 'coal', row: 40, col: 40 },
        { type: 'water', row: 100, col: 140 },
        { type: 'park', row: 150, col: 180 },
      ]);
      for (let d = 0; d < 140; d++) nb.simulate([], []);
      const nat = nb.abandoned.size + nb.unserved.size;
      // chi consuma (l'ospedale, energia −45 e acqua −35) senza servizi va ancora in abbandono
      const hb = new City('regione-test', 27, 5);
      hb.funds = 1000000;
      const HB2 = findBuildable(hb, 12, 12);
      const hres = hb.apply([{ type: 'hospital', row: HB2.r, col: HB2.c }]);
      const hbB = hb.findBuildings('hospital')[0];
      if (hbB) hb.unserved.set(hbB.o, BALANCE.rules.abandon.days - 1);
      hb.simulate([], []);
      const hab = hbB ? hb.abandoned.get(hbB.o) : undefined;
      check('abbandono: senza l\'altra rete restano centrali, torri dell\'acqua e parchi (solo chi consuma va in abbandono)',
        nres.changed && nb.countBuildings('coal') === 1 && nb.countBuildings('water') === 1 && nb.countBuildings('park') === 1 &&
        nb.buildings.size === 3 && nat === 0 &&
        hres.changed && !!hbB && !!hab && hab.reason === 'No power' && hb.abandoned.has(hbB.o),
        [nres, [...nb.buildings.values()].map((b) => b.key), nat, hab]);
    }
    // stato: storico e abbandono restano nel salvataggio
    const sv6 = new City('regione-test', 26, 3);
    sv6.funds = 100000;
    const S6 = findBuildable(sv6, 8, 8);
    sv6.apply([{ type: 'park', row: S6.r, col: S6.c }]);
    const park6 = sv6.findBuildings('park')[0];
    const h6 = park6 ? sv6.makeHistorical(S6.r, S6.c) : false;
    if (park6) sv6.abandoned.set(park6.o, { reason: 'No water', days: 3 });
    const st6 = JSON.parse(JSON.stringify(stateOf(sv6)));
    const back6 = new City('regione-test', 26, 3);
    applyState(back6, st6);
    check('salvataggio: edificio storico e motivo di abbandono restano dopo il reload',
      h6 && !!park6 && back6.historical.has(park6.o) && back6.abandoned.get(park6.o)?.reason === 'No water' &&
      back6.abandoned.get(park6.o)?.days === 3,
      [h6, [...back6.historical], [...back6.abandoned.entries()]]);

    // news ticker: colori e priorità (emergenza > stato > advisor > informazione)
    const ntc = new City('regione-test', 26, 4);
    const tInfo = ntc.newsTicker();
    const tPaused = ntc.newsTicker(true);
    const tCal = ntc.newsTicker();
    ntc.calendarNews = 'Festival in the city';
    ntc.calendarNewsUntil = ntc.generated + 20;
    const tCal2 = ntc.newsTicker();
    ntc.dialogs.push('petition');
    const tAdv = ntc.newsTicker();
    const tPausedAdv = ntc.newsTicker(true);
    ntc.disaster('disaster_fire');
    const tEm = ntc.newsTicker();
    ntc.activeDisaster = null;
    ntc.dialogs = ['petition'];
    ntc.dialogs.push('disaster_riot');
    const tEmDialog = ntc.newsTicker();
    ntc.dialogs = [];
    ntc.stats.blackout = true;
    const tBlack = ntc.newsTicker();
    check('ticker: quattro categorie con priorità (emergenza 4 > stato 3 > advisor 2 > informazione 1)',
      tInfo.kind === 'info' && tInfo.priority === 1 &&
      tPaused.kind === 'status' && tPaused.priority === 3 && /paused/i.test(tPaused.text) &&
      tCal.kind === 'info' && tCal2.kind === 'info' && tCal2.text === 'Festival in the city' &&
      tAdv.kind === 'advisor' && tAdv.priority === 2 && tAdv.dialog === 'petition' &&
      tPausedAdv.kind === 'status' &&
      tEm.kind === 'emergency' && tEm.priority === 4 && tEm.dialog === 'disaster_fire' &&
      tEm.row !== undefined && tEm.col !== undefined && /fire/i.test(tEm.text) &&
      tEmDialog.kind === 'emergency' && tEmDialog.dialog === 'disaster_riot' &&
      tBlack.kind === 'emergency' && /blackout/i.test(tBlack.text),
      [tInfo, tPaused, tCal2, tAdv, tPausedAdv, tEm, tEmDialog, tBlack]);
  }

  // ------------------------------------------- WP-07: pubblica sicurezza ed emergenze
  {
    const sfR = BALANCE.rules.safety;
    // distretti: raggio ed efficacia dal budget, calo con la distanza, sovrapposizione additiva, sciopero
    const ec = new City('regione-test', 27, 1);
    ec.funds = 500000;
    const EA = findBuildable(ec, 16, 40);
    const er = snap(EA.r, 2) + 2, ecx = snap(EA.c, 2) + 2;
    const p1 = ec.apply([{ type: 'police', row: er, col: ecx }]);
    ec.knobs[4] = 50;
    const eCenter = ec.serviceEfficacy('police', er, ecx);
    const eNear = ec.serviceEfficacy('police', er, ecx + 3);
    const eMid = ec.serviceEfficacy('police', er, ecx + 12);
    const eFar50 = ec.serviceEfficacy('police', er, ecx + 30);
    ec.knobs[4] = 100;
    const eFull = ec.serviceEfficacy('police', er, ecx);
    const eFar100 = ec.serviceEfficacy('police', er, ecx + 30);
    ec.knobs[4] = 50;
    const p2 = ec.apply([{ type: 'police', row: er + 4, col: ecx }]);
    const eTwo = ec.serviceEfficacy('police', er, ecx);
    // i vigili del fuoco hanno il proprio distretto e il proprio budget (knob 5)
    ec.knobs[5] = 100;
    const fNone = ec.serviceEfficacy('fire', er, ecx);
    const fRes = ec.apply([{ type: 'fire', row: er, col: ecx + 8 }]);
    const fCenter = ec.serviceEfficacy('fire', er, ecx + 8);
    ec.knobs[4] = 19;
    ec.knobs[5] = 19;
    const eStrike = ec.serviceEfficacy('police', er, ecx);
    const fStrike = ec.serviceEfficacy('fire', er, ecx + 8);
    const strikeState = ec.serviceStrike('police') && ec.serviceStrike('fire');
    check('distretti: raggio ed efficacia dal budget, calo con la distanza, sovrapposizione additiva e sciopero',
      p1.changed && p2.changed && fRes.changed &&
      eCenter > 0.6 && eCenter < 0.8 && eFull > eCenter && eNear > eMid && eMid > eFar50 && eFar50 === 0 && eFar100 > 0 &&
      eTwo > eCenter + 0.4 && fNone === 0 && fCenter > 0.9 && eStrike === 0 && fStrike === 0 && strikeState &&
      sfR.police.radius + sfR.police.radiusBudget === 34 && sfR.fire.power + sfR.fire.powerBudget === 1,
      [eCenter, eNear, eMid, eFar50, eFull, eFar100, eTwo, fNone, fCenter, eStrike, fStrike, strikeState, p1, p2, fRes]);

    // criminalità: i distretti di polizia e il carcere la abbassano; lo sciopero li spegne
    const mkSafetyTown = (sx: number, sy: number) => {
      const c = new City('regione-test', sx, sy);
      c.funds = 500000;
      const Z = findBuildable(c, 18, 26);
      const R0 = snap(Z.r, 2) + 2, C0 = snap(Z.c, 2) + 2;
      const ops: Op[] = [];
      for (let dy = 0; dy <= 3; dy++) for (let dx = 0; dx <= 15; dx++) ops.push({ type: 'zone', zone: 'r', row: R0 + dy, col: C0 + dx });
      c.apply(ops);
      for (const i of [...c.zoneTiles]) for (let k = 0; k < 4; k++) c.promote(i, 1);
      return { c, R0, C0 };
    };
    const plainT = mkSafetyTown(27, 2);
    plainT.c.simulate([], []);
    const plainCrime = plainT.c.stats.crime;
    const polT = mkSafetyTown(27, 3);
    const polPlace = polT.c.apply([{ type: 'police', row: polT.R0, col: polT.C0 + 16 }]);
    polT.c.simulate([], []);
    const polCrime = polT.c.stats.crime;
    const jailT = mkSafetyTown(27, 4);
    const jailPlace = jailT.c.apply([{ type: 'jail', row: jailT.R0, col: jailT.C0 + 16 }]);
    jailT.c.simulate([], []);
    jailT.c.simulate([], []);
    const jailCrime = jailT.c.stats.crime;
    const jailStat = jailT.c.stats.criminals;
    // posti del carcere: i criminali oltre la capacità restano per strada
    const jStatNone = polT.c.jailStatus(1000, 1);
    const jStatFull = jailT.c.jailStatus(100000, 1);
    const stT = mkSafetyTown(27, 5);
    stT.c.apply([{ type: 'police', row: stT.R0, col: stT.C0 + 16 }]);
    stT.c.knobs[4] = 10;
    stT.c.simulate([], []);
    const stCrime = stT.c.stats.crime;
    check('polizia e carceri: distretti e carcere abbassano la criminalità, i criminali oltre i posti tornano liberi',
      polPlace.changed && jailPlace.changed &&
      polCrime <= plainCrime - 15 && jailCrime <= plainCrime - 20 && stCrime > polCrime + 10 &&
      jailStat >= 1 && jailStat <= 10 &&
      jStatNone.capacity === 0 && jStatNone.wanted === 20 && jStatNone.held === 0 && jStatNone.unmet === 1 &&
      jStatFull.capacity === 500 && jStatFull.wanted === 2000 && jStatFull.held === 500 && jStatFull.unmet === 0.75 &&
      jailT.c.jailStatus(1000, 1).held === 20 && jailT.c.jailStatus(1000, 1).unmet === 0,
      [plainCrime, polCrime, jailCrime, stCrime, jailStat, jStatNone, jStatFull, jailT.c.jailStatus(1000, 1), polPlace, jailPlace]);

    // incendio: infiammabilità per terreno e uso, parte a 8 giorni, si propaga e non tocca gli storici
    const fz = new City('regione-test', 27, 6);
    fz.funds = 500000;
    const FB = findBuildable(fz, 20, 22);
    const fr = snap(FB.r, 2) + 2, fcx = snap(FB.c, 2) + 2;
    const indOps: Op[] = [];
    for (let dy = 0; dy <= 4; dy++) for (let dx = 0; dx <= 4; dx++) indOps.push({ type: 'zone', zone: 'i', row: fr + dy, col: fcx + dx });
    const indRes = fz.apply(indOps);
    const indIdx = fr * MAP_W + fcx;
    const flamInd = fz.flammabilityAt(indIdx);
    const flamGrass = fz.flammabilityAt((fr + 6) * MAP_W + fcx);
    const parkRes7 = fz.apply([{ type: 'park', row: fr + 8, col: fcx }]);
    const parkB7 = fz.findBuildings('park')[0];
    const flamPark = parkB7 ? fz.flammabilityAt(parkB7.o) : -1;
    const histOk7 = parkB7 ? fz.makeHistorical(Math.floor(parkB7.o / MAP_W), parkB7.o % MAP_W) : false;
    const flamHist = parkB7 ? fz.flammabilityAt(parkB7.o) : -1;
    const igniteHist = fz.ignite(fr + 8, fcx);
    const wIdx = (fr + 10) * MAP_W + fcx + 8;
    fz.terrain.tiles[wIdx] = T.WATER;
    const flamWater = fz.flammabilityAt(wIdx);
    const igniteOk = fz.ignite(fr, fcx);
    const igniteDup = fz.ignite(fr, fcx);
    const fireDays0 = fz.fires.get(indIdx) ?? 0;
    fz.ignite(fr + 2, fcx + 2);
    fz.ignite(fr + 4, fcx + 4);
    let peak = fz.fires.size;
    let spread = false;
    let statFires = 0;
    let firesDay0 = 0;
    for (let d = 0; d < 5; d++) {
      fz.simulate([], []);
      if (fz.fires.size > peak) spread = true;
      if (d === 0) { statFires = fz.stats.fires; firesDay0 = fz.fires.size; }
      peak = Math.max(peak, fz.fires.size);
    }
    const statMatches = statFires === firesDay0 && statFires > 0;
    // un fuoco isolato (tutto attorno è acqua) si spegne da solo dopo 8 giorni
    const fzI = new City('regione-test', 28, 1);
    fzI.funds = 50000;
    const FI = findBuildable(fzI, 8, 8);
    const fir = snap(FI.r, 2) + 3, fic = snap(FI.c, 2) + 3;
    const isoRes = fzI.apply([{ type: 'zone', zone: 'i', row: fir, col: fic }]);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dy || dx) fzI.terrain.tiles[(fir + dy) * MAP_W + fic + dx] = T.WATER;
    const isoIgnite = fzI.ignite(fir, fic);
    for (let d = 0; d < 9; d++) fzI.simulate([], []);
    const firesOut7 = fzI.fires.size === 0;
    check('incendio: infiammabilità per terreno e uso, parte a 8 giorni, si propaga e si spegne da solo',
      indRes.changed && parkRes7.changed && histOk7 &&
      flamInd >= 0.5 && flamGrass === 0.08 && flamPark === 0.35 && flamHist === 0 && igniteHist === false &&
      flamWater === 0 && igniteOk && !igniteDup && fireDays0 === BALANCE.rules.safety.fireSpread.days &&
      spread && peak > 4 && isoRes.changed && isoIgnite && firesOut7 && statMatches,
      [flamInd, flamGrass, flamPark, flamHist, igniteHist, flamWater, igniteOk, igniteDup, fireDays0, peak, spread, firesOut7, statMatches, histOk7, isoRes, isoIgnite]);

    // i vigili del fuoco spengono prima; un edificio che brucia fino in fondo crolla (gli storici no)
    const fsA = new City('regione-test', 27, 7);
    fsA.funds = 500000;
    const FS7 = findBuildable(fsA, 14, 16);
    const fsr = snap(FS7.r, 2) + 2, fsc = snap(FS7.c, 2) + 2;
    fsA.apply([{ type: 'zone', zone: 'i', row: fsr + 2, col: fsc }, { type: 'fire', row: fsr, col: fsc }]);
    fsA.ignite(fsr + 2, fsc);
    fsA.simulate([], []);
    const withStation = fsA.fires.get((fsr + 2) * MAP_W + fsc) ?? -1;
    const fsB = new City('regione-test', 27, 8);
    fsB.funds = 500000;
    const FS8 = findBuildable(fsB, 14, 16);
    const frb = snap(FS8.r, 2) + 2, fcb = snap(FS8.c, 2) + 2;
    fsB.apply([{ type: 'zone', zone: 'i', row: frb + 2, col: fcb }, { type: 'park', row: frb + 4, col: fcb }]);
    const parkB8 = fsB.findBuildings('park')[0];
    fsB.ignite(frb + 2, fcb);
    fsB.ignite(frb + 4, fcb);
    fsB.simulate([], []);
    const withoutStation = fsB.fires.get((frb + 2) * MAP_W + fcb) ?? -1;
    for (let d = 0; d < 7; d++) fsB.simulate([], []);
    const parkGone = !!parkB8 && !fsB.buildings.has(parkB8.o);
    const parkQueued = !!parkB8 && fsB.rebuildQueue.some((rq) => rq.o === parkB8.o && rq.key === 'park');
    // storico: il fuoco non lo accende e resta in piedi
    const fsC = new City('regione-test', 27, 9);
    fsC.funds = 500000;
    const FS9 = findBuildable(fsC, 14, 16);
    const frc = snap(FS9.r, 2) + 2, fcc = snap(FS9.c, 2) + 2;
    fsC.apply([{ type: 'park', row: frc, col: fcc }]);
    const parkB9 = fsC.findBuildings('park')[0];
    if (parkB9) fsC.makeHistorical(frc, fcc);
    const histIgnite = fsC.ignite(frc, fcc);
    for (let d = 0; d < 10; d++) fsC.simulate([], []);
    check('incendio: i vigili spengono prima, l\'edificio bruciato crolla e va in ricostruzione',
      withStation > 0 && withoutStation === BALANCE.rules.safety.fireSpread.days - 1 && withStation < withoutStation - 1 &&
      parkGone && parkQueued && !!parkB9 && !histIgnite && fsC.buildings.has(parkB9.o),
      [withStation, withoutStation, parkGone, parkQueued, histIgnite, !!parkB9, parkB9 && fsC.buildings.has(parkB9.o)]);

    // tagliafuoco: la ruspa ferma il fuoco sul tile (2 §)
    const fbC = new City('regione-test', 27, 10);
    fbC.funds = 50000;
    const FBC = findBuildable(fbC, 8, 8);
    const fbr = snap(FBC.r, 2) + 2, fbc = snap(FBC.c, 2) + 2;
    const burnOk = fbC.ignite(fbr, fbc);
    const fbRes = fbC.apply([{ type: 'bulldoze', row: fbr, col: fbc }]);
    check('tagliafuoco: la ruspa spegne il fuoco sul tile e costa 2 §',
      burnOk && fbRes.changed && fbRes.cost === 2 && !fbC.fires.has(fbr * MAP_W + fbc), [burnOk, fbRes, fbC.fires.size]);

    // disastri nuovi: nube tossica, vortice, locuste e detriti spaziali
    const dt = mkSafetyTown(27, 11);
    const toxicRes = dt.c.disaster('disaster_toxic');
    const toxAd = dt.c.activeDisaster;
    const toxDays = toxAd?.kind === 'disaster_toxic' ? toxAd.days : 0;
    const dzW = mkSafetyTown(27, 12);
    const dzZones = dzW.c.zoneTiles.length;
    const whRes = dzW.c.disaster('disaster_whirlpool');
    const whAd = dzW.c.activeDisaster;
    const dtJ = mkSafetyTown(27, 13);
    const junkyRes = dtJ.c.disaster('disaster_junk');
    const junkAd = dtJ.c.activeDisaster;
    const locT = mkSafetyTown(27, 14);
    locT.c.dustersUsed = 2;
    const locRes = locT.c.disaster('disaster_locusts');
    const locAd = locT.c.activeDisaster;
    check('disastri nuovi: nube tossica, vortice, locuste e detriti spaziali con durata e danni',
      toxicRes > 0 && toxDays === BALANCE.rules.safety.disasters.toxic.days &&
      whRes === 0 && dzW.c.zoneTiles.length === dzZones && whAd?.kind === 'disaster_whirlpool' &&
      whAd.days === BALANCE.rules.safety.disasters.whirlpool.days &&
      junkyRes > 0 && junkAd?.kind === 'disaster_junk' && junkAd.days === BALANCE.rules.safety.disasters.junk.days &&
      locRes > 0 && locAd?.kind === 'disaster_locusts' && locAd.days === BALANCE.rules.safety.disasters.locusts.days &&
      locT.c.dustersUsed === 0,
      [toxicRes, toxAd, whRes, dzZones, dzW.c.zoneTiles.length, whAd, junkyRes, junkAd, locRes, locAd, locT.c.dustersUsed]);

    // crop duster: solo durante le locuste, al massimo 3, 1.200 §, protegge i campi per 3 giorni
    const countEaten = (c: City, z0: number) =>
      z0 - c.zoneTiles.length + c.zoneTiles.filter((i) => c.levelOf(i) === 0).length;
    const losA = mkSafetyTown(27, 15);
    losA.c.activeDisaster = { kind: 'disaster_locusts', r: losA.R0, c: losA.C0, days: 12 };
    const zA = losA.c.zoneTiles.length;
    for (let d = 0; d < 8; d++) losA.c.simulate([], []);
    const eatenA = countEaten(losA.c, zA);
    const losB = mkSafetyTown(27, 16);
    const noDust = losB.c.cropDuster(losB.R0, losB.C0);
    losB.c.activeDisaster = { kind: 'disaster_locusts', r: losB.R0, c: losB.C0, days: 12 };
    const zB = losB.c.zoneTiles.length;
    let spraysOk = 0;
    for (let d = 0; d < 8; d++) {
      if (d % 3 === 0 && losB.c.cropDuster(losB.R0, losB.C0 + 7)) spraysOk++;
      losB.c.simulate([], []);
    }
    const eatenB = countEaten(losB.c, zB);
    const dustCap = losB.c.cropDuster(losB.R0, losB.C0);
    check('crop duster: solo durante le locuste, al massimo 3 per ondata e protegge i campi',
      noDust === false && spraysOk === 3 && losB.c.dustersUsed === 3 && eatenA >= 2 && eatenB < eatenA &&
      dustCap === false && losB.c.dustersUsed === 3,
      [noDust, spraysOk, losB.c.dustersUsed, eatenA, eatenB, dustCap]);
    // costo del trattamento e durata della protezione (3 giorni)
    const spC = mkSafetyTown(27, 21);
    spC.c.activeDisaster = { kind: 'disaster_locusts', r: spC.R0, c: spC.C0, days: 12 };
    const fundsSp = spC.c.funds;
    const sp1 = spC.c.cropDuster(spC.R0, spC.C0);
    const spCost = fundsSp - spC.c.funds;
    const spNow = spC.c.sprayedAt(spC.R0 * MAP_W + spC.C0);
    const sp2 = spC.c.cropDuster(spC.R0, spC.C0) && spC.c.cropDuster(spC.R0, spC.C0);
    const sp4 = spC.c.cropDuster(spC.R0, spC.C0);
    for (let d = 0; d < 3; d++) spC.c.simulate([], []);
    const spLater = spC.c.sprayedAt(spC.R0 * MAP_W + spC.C0);
    check('crop duster: 1.200 § a trattamento, al massimo 3 e protezione di 3 giorni',
      sp1 && spCost === 1200 && spNow && sp2 && !sp4 && !spLater, [sp1, spCost, spNow, sp2, sp4, spLater]);

    // sirena: falso allarme senza incendi (−1 approvazione), allarme vero con le fiamme; dura 2 giorni
    const sn = new City('regione-test', 27, 17);
    sn.funds = 500000;
    const SN = findBuildable(sn, 8, 8);
    const snr = snap(SN.r, 2) + 2, snc = snap(SN.c, 2) + 2;
    sn.stats.approval = 60;
    const falseAlarm = sn.siren();
    const apprFalse = sn.stats.approval;
    const sirenOn = sn.sirenActive();
    sn.apply([{ type: 'zone', zone: 'i', row: snr, col: snc }]);
    sn.ignite(snr, snc);
    const realAlarm = sn.siren();
    for (let d = 0; d < 2; d++) sn.simulate([], []);
    const sirenOff = sn.sirenActive();
    const tFire = sn.newsTicker();
    check('sirena: falso allarme senza incendi (−1 approvazione), allarme vero con le fiamme e dura 2 giorni',
      falseAlarm === false && apprFalse === 59 && sirenOn && realAlarm === true && !sirenOff &&
      tFire.kind === 'emergency' && tFire.priority === 4 && /fire/i.test(tFire.text) && tFire.row === snr && tFire.col === snc,
      [falseAlarm, apprFalse, sirenOn, realAlarm, sirenOff, tFire]);

    // soccorsi: unità = stazioni + 1, costo per intervento, incendi spenti, coda e disastri
    const dc = new City('regione-test', 27, 18);
    dc.funds = 50000;
    const DS = findBuildable(dc, 14, 24);
    const dr0 = snap(DS.r, 2) + 2, dcol = snap(DS.c, 2) + 2;
    dc.apply([{ type: 'zone', zone: 'r', row: dr0, col: dcol }, { type: 'zone', zone: 'r', row: dr0, col: dcol + 1 }]);
    const ig1 = dc.ignite(dr0, dcol) && dc.ignite(dr0, dcol + 1);
    const fIdx0 = dr0 * MAP_W + dcol;
    const fd0 = dc.fires.get(fIdx0) ?? 0;
    const fundsD = dc.funds;
    const noPol = dc.dispatch('police');
    const dFire1 = dc.dispatch('fire');
    const fd1 = dc.fires.get(fIdx0) ?? -1;
    const costFire = BALANCE.rules.dispatch.fire.cost;
    const st2 = dc.apply([{ type: 'fire', row: dr0 + 3, col: dcol }, { type: 'fire', row: dr0 + 3, col: dcol + 6 }]);
    const dFire2 = dc.dispatch('fire');
    const fd2 = dc.fires.get(fIdx0) ?? -1;
    const dFire3 = dc.dispatch('fire');
    const fd3 = dc.fires.get(fIdx0) ?? -1;
    const dFire4 = dc.dispatch('fire');
    const firesOutD = !dc.fires.has(fIdx0);
    const fundsAfterDisp = dc.funds;
    const noRepair0 = dc.dispatch('repair');
    dc.rebuildQueue.push({ o: fIdx0, zoneCode: 1, days: 6 });
    const repairOk = dc.dispatch('repair');
    const qDays = dc.rebuildQueue[0]?.days ?? -1;
    // polizia: unità = stazioni + 1 su rivolta, detriti spaziali e fuoco; pompieri sul fuoco
    const pc3 = new City('regione-test', 27, 19);
    pc3.funds = 50000;
    const PS3 = findBuildable(pc3, 14, 24);
    const pr3 = snap(PS3.r, 2) + 2, pcol3 = snap(PS3.c, 2) + 2;
    const twoPol = pc3.apply([{ type: 'police', row: pr3, col: pcol3 }, { type: 'police', row: pr3, col: pcol3 + 4 }]);
    pc3.activeDisaster = { kind: 'disaster_riot', r: pr3, c: pcol3, days: 8 };
    const pd1 = pc3.dispatch('police');
    const pdAfter = pc3.activeDisaster?.days ?? -1;
    pc3.activeDisaster = { kind: 'disaster_junk', r: pr3, c: pcol3, days: 4 };
    const pdJunk = pc3.dispatch('police');
    const pdJunkDays = pc3.activeDisaster?.days ?? -1;
    pc3.activeDisaster = { kind: 'disaster_fire', r: pr3, c: pcol3, days: 4 };
    const pdWrong = pc3.dispatch('police');
    const pdFire = pc3.dispatch('fire');
    const pdFireDays = pc3.activeDisaster?.days ?? -1;
    check('soccorsi: unità = stazioni + 1, costo per intervento, incendi spenti, coda di ricostruzione e disastri',
      twoPol.changed && ig1 && fd0 === BALANCE.rules.safety.fireSpread.days && noPol === false &&
      dFire1 && fd1 === fd0 - 1 && st2.changed && costFire === 800 &&
      fundsD - fundsAfterDisp === 4 * costFire + 2 * BALANCE.buildings.fire.cost &&
      dFire2 && fd2 === fd1 - 3 && dFire3 && fd3 === fd2 - 3 && dFire4 && firesOutD &&
      noRepair0 === false && repairOk && qDays === 3 &&
      pd1 && pdAfter === 8 - 3 && pdJunk && pdJunkDays === 4 - 3 && pdWrong === false && pdFire && pdFireDays === 4 - 1,
      [twoPol, ig1, fd0, noPol, dFire1, fd1, st2, costFire, fundsD - fundsAfterDisp, fd2, fd3, firesOutD, noRepair0, repairOk, qDays,
        pd1, pdAfter, pdJunk, pdJunkDays, pdWrong, pdFire, pdFireDays]);

    // salvataggio: dialoghi nuovi, disastro in corso e contatori di incendi e carceri restano
    const sv7 = new City('regione-test', 27, 20);
    sv7.dialogs.push('disaster_toxic', 'disaster_whirlpool', 'disaster_locusts', 'disaster_junk', 'police_strike', 'fire_strike');
    sv7.activeDisaster = { kind: 'disaster_locusts', r: 100, c: 120, days: 5 };
    sv7.stats.fires = 3;
    sv7.stats.criminals = 12;
    const st7 = JSON.parse(JSON.stringify(stateOf(sv7)));
    const back7 = new City('regione-test', 27, 20);
    applyState(back7, st7);
    check('salvataggio: dialoghi nuovi, disastro in corso e contatori di incendi e carceri restano dopo il reload',
      back7.dialogs.length === 6 && back7.dialogs.includes('disaster_junk') && back7.dialogs.includes('fire_strike') &&
      back7.dialogs.includes('police_strike') && back7.dialogs.includes('disaster_toxic') &&
      back7.activeDisaster?.kind === 'disaster_locusts' && back7.activeDisaster.days === 5 &&
      back7.stats.fires === 3 && back7.stats.criminals === 12,
      [back7.dialogs, back7.activeDisaster, back7.stats.fires, back7.stats.criminals]);
  }

  // ------------------------------------------- WP-08: Building Architect Plus a blocchi e sostituzione
  {
    let dg = emptyDesign(2);
    dg = withBlock(dg, { p: 0, r: 0, c: 0, l: 1 }, { m: 1, rot: 0 });
    dg = withBlock(dg, { p: 0, r: 0, c: 1, l: 1 }, { m: 1, rot: 0 });
    const k1 = designKey(dg);
    dg = withBlockLine(dg, [{ p: 0, r: 1, c: 0, l: 1 }, { p: 0, r: 1, c: 1, l: 1 }], { m: 3, rot: 2 });
    dg = paintBlocks(dg, [{ p: 0, r: 0, c: 0, l: 1 }], 5);
    dg = withBlock(dg, { p: 0, r: 0, c: 0, l: 1 }, { m: 5, rot: 1 });
    dg = withDecal(dg, { p: 0, r: 0, c: 1, l: 1 }, { d: 1, rot: 0 });
    dg = withProp(dg, 0, 1, { k: 0, rot: 0 });
    const levels = designLevelsUsed(dg);
    const edited = dg.blocks.length === 4 && blockAt(dg, 0, 0, 0, 1)?.m === 5 && blockAt(dg, 0, 0, 0, 1)?.rot === 1 &&
      blockAt(dg, 0, 1, 1, 1)?.m === 3 && blockAt(dg, 0, 0, 1, 1)?.rot === 0 && dg.decals.length === 1 && dg.props.length === 1 &&
      levels === 2 && designKey(dg) !== k1;
    const erased = withBlock(dg, { p: 0, r: 0, c: 0, l: 1 }, null);
    const rot90 = rotateDesign(dg, 1);
    const rotBack = rotateDesign(rot90, -1);
    const shrunk = resizeDesign(dg, 1);
    const rotOk = rotBack.size === dg.size && rotBack.blocks.length === dg.blocks.length &&
      rotBack.blocks.every((b) => blockAt(dg, b.p, b.r, b.c, b.l)?.m === b.m) &&
      rot90.blocks.some((b) => b.r === 1 && b.c === 0) &&
      erased.blocks.length === 3 && !blockAt(erased, 0, 0, 0, 1) &&
      shrunk.size === 1 && shrunk.blocks.every((b) => b.r < 1 && b.c < 1) && shrunk.props.every((p) => p.r < 1 && p.c < 1);
    const raw8 = cleanDesign({
      size: 9,
      blocks: [
        { p: 7, r: 99, c: -3, l: 99, m: 99, rot: 9 },
        { p: 2, r: 3, c: 3, l: 5, m: 1, rot: 0 },
        { p: 2, r: 3, c: 3, l: 5, m: 4, rot: 1 },
        { p: 1, r: 'x', c: null, l: 1, m: 14, rot: -2 },
      ],
      decals: [{ p: 0, r: 0, c: 0, l: 0, d: 9, rot: 2 }, { p: 0, r: 0, c: 0, l: 0, d: 1, rot: 0 }],
      props: [{ r: 5, c: 5, k: 9, rot: 1 }, { r: 1, c: 1, k: 0, rot: 0 }, { r: 1, c: 1, k: 2, rot: 0 }],
    });
    const cleanOk = raw8.size === 4 && raw8.blocks.length === 3 &&
      raw8.blocks.every((b) => b.p <= 2 && b.r < 4 && b.c < 4 && b.l < 6 && b.m < DESIGN_MATERIALS.length) &&
      raw8.blocks.some((b) => b.p === 2 && b.r === 3 && b.c === 3 && b.l === 5 && b.m === 1) &&
      raw8.blocks.some((b) => b.p === 1 && b.r === 0 && b.c === 0 && b.m === 13) &&
      raw8.decals.length === 1 && raw8.decals[0].d === 5 && raw8.props.length === 2;
    check('architetto a blocchi: modello con 3 piani, 6 livelli, 14 materiali × 4 rotazioni, decal, props, undo e rotazione',
      edited && rotOk && cleanOk,
      [edited, rotOk, cleanOk, dg.blocks.length, levels, raw8.blocks.length]);

    // progetto a blocchi: misura 1..4 con design, 1..3 senza; colori dal materiale principale
    const ac8 = new City('regione-test', 28, 1);
    ac8.funds = 500000;
    const mkDef = (extra: Partial<Omit<CustomBuilding, 'id'>> = {}): Omit<CustomBuilding, 'id'> => ({
      name: 'Block Tower', size: 2, height: 80, color: '#f0e0c0', accent: '#3f7fb0',
      cost: 2500, upkeep: 30, jobs: 90, power: -20, water: -15, pollution: 0.05, landmark: false,
      ...extra,
    });
    let bigBlocks = emptyDesign(4);
    bigBlocks = withBlock(bigBlocks, { p: 0, r: 0, c: 0, l: 0 }, { m: 0, rot: 1 });
    bigBlocks = withBlock(bigBlocks, { p: 0, r: 3, c: 3, l: 2 }, { m: 0, rot: 1 });
    const addBig = ac8.addCustomBuilding(mkDef({ name: 'Brick Block', size: 4, design: bigBlocks, architect: 'Ada', desc: 'A brick block' }));
    const addLegacy = ac8.addCustomBuilding(mkDef({ name: 'Plain Tower', size: 9 }));
    const cbBig = ac8.customBuildings.find((b) => b.id === addBig.id);
    const cbLegacy = ac8.customBuildings.find((b) => b.id === addLegacy.id);
    check('architetto a blocchi: progetto 4×4 con design, colori dal materiale, architetto e descrizione; senza design resta 1..3',
      addBig.ok && addLegacy.ok && !!cbBig && cbBig.size === 4 && cbBig.design?.blocks.length === 2 &&
      cbBig.color === DESIGN_MATERIALS[0].color && cbBig.accent === DESIGN_MATERIALS[0].accent &&
      cbBig.architect === 'Ada' && cbBig.desc === 'A brick block' &&
      !!cbLegacy && cbLegacy.size === 3 && cbLegacy.design === undefined,
      [addBig, addLegacy, cbBig?.size, cbBig?.color, cbLegacy?.size]);

    // Load + Save sovrascrive il progetto con lo stesso id
    const updDesign = withBlock(bigBlocks, { p: 1, r: 0, c: 0, l: 1 }, { m: 4, rot: 2 });
    const upd8 = ac8.replaceCustomBuilding(addBig.id as number, mkDef({ name: 'Steel Block', size: 4, design: updDesign }));
    const cbUpd = ac8.customBuildings.find((b) => b.id === addBig.id);
    const updNo = ac8.replaceCustomBuilding(99, mkDef());
    check('architetto a blocchi: Load + Save sovrascrive il progetto con lo stesso id',
      addBig.ok && upd8.ok && !updNo.ok && !!cbUpd && cbUpd.name === 'Steel Block' && cbUpd.design?.blocks.length === 3 &&
      ac8.customBuildings.filter((b) => b.name === 'Steel Block').length === 1,
      [addBig, upd8, updNo, cbUpd?.name, cbUpd?.design?.blocks.length]);

    // piazzamento di un edificio 4×4
    const pl8 = new City('regione-test', 28, 2);
    pl8.funds = 500000;
    const PB = findBuildable(pl8, 12, 12);
    const pr8 = snap(PB.r, 4) + 4, pc8 = snap(PB.c, 4) + 4;
    const p8add = pl8.addCustomBuilding(mkDef({ name: 'Block Plaza', size: 4, design: bigBlocks, cost: 3000, jobs: 100 }));
    const p8res = pl8.placeCustomBuilding(p8add.id as number, pr8, pc8);
    const p8o = Math.floor(pr8 / 4) * 4 * MAP_W + Math.floor(pc8 / 4) * 4;
    const p8b = pl8.buildings.get(p8o);
    check('architetto a blocchi: l\'edificio 4×4 si piazza con la sua impronta e entra nella simulazione',
      p8add.ok && p8res.changed && !!p8b && p8b.customId === p8add.id && p8b.bt.size === 4 &&
      pl8.types[p8o] === CUSTOM_CODE_BASE + (p8add.id as number) && pl8.funds === 500000 - 3000,
      [p8add, p8res, p8b?.customId, pl8.funds, p8o]);

    // condivisione M3K1-B2-… (progetto a blocchi) e vecchio M3K1-B-… (progetto semplice)
    const def8 = mkDef({ name: 'Share Blocks', size: 4, design: updDesign, architect: 'Ada', desc: 'Shared block tower' });
    const code8 = encodeBuildingShare(def8);
    const dec8 = decodeShare(code8);
    const codeLegacy = encodeBuildingShare(mkDef({ name: 'Legacy Tower', size: 2 }));
    const decLegacy = decodeShare(codeLegacy);
    const imp8 = new City('regione-test', 28, 3);
    imp8.funds = 50000;
    let impOk = false;
    if (dec8?.kind === 'building') {
      const r = imp8.addCustomBuilding({
        name: String(dec8.data.name), size: Number(dec8.data.size), height: Number(dec8.data.height),
        color: String(dec8.data.color), accent: String(dec8.data.accent), cost: Number(dec8.data.cost),
        upkeep: Number(dec8.data.upkeep), jobs: Number(dec8.data.jobs), power: Number(dec8.data.power),
        water: Number(dec8.data.water), pollution: Number(dec8.data.pollution), landmark: dec8.data.landmark === true,
        ...(typeof dec8.data.architect === 'string' ? { architect: dec8.data.architect } : {}),
        ...(typeof dec8.data.desc === 'string' ? { desc: dec8.data.desc } : {}),
        ...(dec8.data.design ? { design: dec8.data.design } : {}),
      });
      impOk = r.ok && imp8.customBuildings[0]?.design?.blocks.length === 3 && imp8.customBuildings[0]?.size === 4 &&
        imp8.customBuildings[0]?.architect === 'Ada';
    }
    check('comunità: codice M3K1-B2-… porta il progetto a blocchi; il vecchio M3K1-B-… resta leggibile',
      code8.startsWith('M3K1-B2-') && codeLegacy.startsWith('M3K1-B-') &&
      !!dec8 && dec8.kind === 'building' && !!dec8.data.design && dec8.data.design.size === 4 &&
      !!decLegacy && decLegacy.kind === 'building' && decLegacy.data.design === undefined && decLegacy.data.name === 'Legacy Tower' &&
      impOk,
      [code8.slice(0, 12), codeLegacy.slice(0, 12), dec8?.data.name, impOk]);

    // sostituzione: stessa misura, Replace/Revert, All n×n, Peek-a-boo e lista attiva
    const rp = new City('regione-test', 28, 4);
    rp.funds = 500000;
    const RB = findBuildable(rp, 16, 16);
    const rr8 = snap(RB.r, 3) + 3, rc8 = snap(RB.c, 3) + 3;
    let d3 = emptyDesign(3);
    d3 = withBlock(d3, { p: 0, r: 1, c: 1, l: 1 }, { m: 2, rot: 1 });
    const hAdd = rp.addCustomBuilding(mkDef({ name: 'Block Hospital', size: 3, design: d3, cost: 4000, jobs: 40 }));
    const bigAdd = rp.addCustomBuilding(mkDef({ name: 'Block Plaza', size: 4, design: bigBlocks, cost: 3000 }));
    const hId = hAdd.id as number;
    const bId = bigAdd.id as number;
    const hospRes = rp.apply([{ type: 'hospital', row: rr8, col: rc8 }]);
    const hospB = rp.findBuildings('hospital')[0];
    const wrongSize = rp.replaceBuilding('hospital', bId);
    const repOk = rp.replaceBuilding('hospital', hId);
    const curRep = rp.replacementFor('hospital');
    const qRep = hospB ? rp.queryDetails(Math.floor(hospB.o / MAP_W), hospB.o % MAP_W).building?.replacement : undefined;
    rp.setActiveCustom([bId]);
    const inactive = !rp.customActive(hId) && rp.customActive(bId);
    const repInactive = rp.replaceBuilding('hospital', hId);
    rp.activateAllCustom();
    const all4 = rp.replaceAllOfSize(bId);
    const all4ok = all4 > 0 && rp.replacementFor('stadium')?.id === bId && rp.replacementFor('hospital')?.id === hId;
    const revOne = rp.revertReplacement('hospital');
    const revAll = rp.revertAllReplacements();
    const revOk = revOne && rp.replacementFor('hospital') === null && rp.replacements.size === 0 && revAll > 0;
    check('sostituzione: progetto della stessa misura, Replace/Revert, All n×n e lista attiva "User-Made Buildings"',
      hospRes.changed && !!hospB && hAdd.ok && bigAdd.ok &&
      !wrongSize.ok && /only 4×4/.test(wrongSize.message ?? '') && repOk.ok &&
      curRep?.id === hId && qRep?.id === hId && inactive &&
      !repInactive.ok && repInactive.message === 'Design is not in the active user-made buildings list' &&
      all4ok && revOk,
      [wrongSize, repOk, curRep?.id, qRep, inactive, repInactive, all4, all4ok, revOk]);

    // salvataggio: progetto a blocchi, lista attiva e sostituzioni restano; sostituzioni rotte scartate
    const sv8 = new City('regione-test', 28, 5);
    sv8.funds = 500000;
    const svAdd = sv8.addCustomBuilding(mkDef({ name: 'Saved Blocks', size: 4, design: bigBlocks, architect: 'Ada' }));
    const svId = svAdd.id as number;
    const svRep = sv8.replaceBuilding('stadium', svId);
    sv8.setActiveCustom([svId]);
    const st8 = JSON.parse(JSON.stringify(stateOf(sv8)));
    const back8 = new City('regione-test', 28, 5);
    applyState(back8, st8);
    const bCb = back8.customBuildings[0];
    const badSt = JSON.parse(JSON.stringify(st8));
    badSt.replacements = { hospital: svId, stadium: svId };
    const backBad = new City('regione-test', 28, 5);
    applyState(backBad, badSt);
    check('salvataggio: progetto a blocchi, architetto, lista attiva e sostituzioni restano dopo il reload',
      svAdd.ok && svRep.ok && !!bCb && bCb.design?.blocks.length === 2 && bCb.architect === 'Ada' && bCb.size === 4 &&
      back8.replacements.get('stadium') === svId && back8.activeCustom?.includes(svId) === true &&
      back8.replacementFor('stadium')?.id === svId &&
      backBad.replacements.get('stadium') === svId && !backBad.replacements.has('hospital'),
      [svAdd, svRep, bCb?.design?.blocks.length, bCb?.architect, back8.replacements.size, back8.activeCustom, backBad.replacements.size]);
  }

  // ------------------------------------------- WP-09: vicini, accordi, petizioni e advisor
  {
    // collegamenti per risorsa: energia → linea, acqua → tubo, rifiuti → strada; senza collegamento niente contratto
    const nc = new City('regione-test', 29, 1);
    nc.funds = 500000;
    const nbRef = { id: 'nb', name: 'Twin Town', sx: 30, sy: 1, plotW: 1, plotH: 1 };
    const wireTile = { row: 100, col: MAP_W - 1 };
    const noneConn = !nc.connectionFor('power', nbRef) && !nc.connectionFor('water', nbRef) && !nc.connectionFor('garbage', nbRef) &&
      !nc.signDeal(nbRef, 'power', 'sell');
    nc.connect('E', 'wire', nbRef, [wireTile]);
    const wireConn = nc.connectionFor('power', nbRef) && !nc.connectionFor('water', nbRef) && !nc.connectionFor('garbage', nbRef) &&
      nc.signDeal(nbRef, 'power', 'sell') && !nc.signDeal(nbRef, 'water', 'sell') && nc.contracts.length === 1;
    nc.connect('E', 'pipe', nbRef, [wireTile]);
    const pipeConn = nc.connectionFor('water', nbRef) && nc.signDeal(nbRef, 'water', 'buy') && nc.contracts.length === 2;
    const noGarbageYet = !nc.signDeal(nbRef, 'garbage', 'sell');
    nc.connect('E', 'road', nbRef, [wireTile]);
    const roadConn = nc.connectionFor('garbage', nbRef) && nc.signDeal(nbRef, 'garbage', 'sell') && nc.contracts.length === 3;
    check('vicini: energia con linea elettrica, acqua con tubo, rifiuti con strada; senza collegamento niente contratto',
      noneConn && wireConn && pipeConn && noGarbageYet && roadConn,
      [noneConn, wireConn, pipeConn, noGarbageYet, roadConn, nc.contracts.length]);

    // porto o aeroporto attivo: la strada al confine collega tutte le risorse
    const pc9 = new City('regione-test', 29, 2);
    pc9.funds = 500000;
    const PA9 = findBuildable(pc9, 14, 16);
    const paR = snap(PA9.r, 2) + 2, paC = snap(PA9.c, 2) + 2;
    const airOps: Op[] = [];
    for (let dy = 0; dy <= 2; dy++) for (let dx = 0; dx <= 4; dx++) airOps.push({ type: 'special', kind: 'airport', row: paR + dy, col: paC + dx });
    const airRes = pc9.apply(airOps);
    const portBld = pc9.apply([{ type: 'tower', row: paR - 2, col: paC }, { type: 'water', row: paR - 2, col: paC + 4 }]);
    const nbPort = { name: 'Port Town', sx: 30, sy: 2 };
    pc9.connect('E', 'road', nbPort, [{ row: 100, col: MAP_W - 1 }]);
    const portOk = pc9.activePort();
    const portConn = pc9.connectionFor('power', nbPort) && pc9.connectionFor('water', nbPort) &&
      pc9.connectionFor('garbage', nbPort) && pc9.signDeal(nbPort, 'power', 'sell');
    check('vicini: porto o aeroporto attivo, la strada al confine collega tutte le risorse',
      airRes.changed && portBld.changed && portOk && portConn && pc9.specialAreas().some((a) => a.kind === 'airport'),
      [airRes, portBld, portOk, portConn, pc9.specialAreas().map((a) => a.kind)]);

    // termini: si vende l'eccedenza, si compra la carenza; il vicino bisognoso alza quantità e prezzo
    const tm = new City('regione-test', 29, 3);
    tm.funds = 500000;
    tm.generated = 5;
    tm.dealsSince = 0;
    tm.lastFlow = { ...tm.lastFlow, power: 180, water: -40 };
    const tPower = tm.dealTerms('power');
    const tPowerNeed = tm.dealTerms('power', { power: -120, water: 0 });
    const tWater = tm.dealTerms('water');
    const tWaterNeed = tm.dealTerms('water', { power: 0, water: 80 });
    tm.garbage = 20;
    const tGarSell = tm.dealTerms('garbage');
    tm.garbage = 85;
    const tGarBuy = tm.dealTerms('garbage');
    tm.garbage = 60;
    const tGarNone = tm.dealTerms('garbage');
    check('termini degli accordi: si vende l\'eccedenza, si compra la carenza, il vicino bisognoso alza quantità e prezzo',
      tPower.mode === 'sell' && tPower.amount === 180 && tPower.price === 18 && tPower.refreshIn === 25 &&
      tPowerNeed.mode === 'sell' && tPowerNeed.amount === 240 && tPowerNeed.price === 30 &&
      tWater.mode === 'buy' && tWater.amount === 160 && tWater.price === -55 &&
      tWaterNeed.mode === 'buy' && tWaterNeed.price === -41 &&
      tGarSell.mode === 'sell' && tGarSell.amount === 12 && tGarSell.price === 45 &&
      tGarBuy.mode === 'buy' && tGarBuy.price === -40 && tGarNone.mode === 'none' && tGarNone.price === 0,
      [tPower, tPowerNeed, tWater, tWaterNeed, tGarSell, tGarBuy, tGarNone]);

    // Impact Analysis, Dismiss Petitioner e Rewards & Opportunities
    const ia = new City('regione-test', 29, 4);
    ia.funds = 50000;
    ia.stats.income = 400;
    ia.stats.approval = 55;
    ia.stats.population = 3500;
    ia.stats.aura = 65;
    ia.garbage = 80;
    ia.generated = BALANCE.rules.offerFrom + 1;
    ia.knobs[0] = 70;
    ia.dialogs = ['petition', 'offer'];
    const pet = ia.impactAnalysis('petition');
    const off = ia.impactAnalysis('offer');
    const gar = ia.impactAnalysis('garbage');
    const newsIa = ia.impactAnalysis('news');
    const petFin = pet.find((l) => l.role === 'Finance');
    const petApp = pet.find((l) => l.role === 'Health & Education');
    const petLv = pet.find((l) => l.metric === 'Land value');
    const petTr = pet.find((l) => l.metric === 'Traffic');
    const petCrime = pet.find((l) => l.metric === 'Crime');
    const advIa = ia.impactAnalysis('advice');
    const offFin = off.find((l) => l.role === 'Finance');
    const garEnv = gar.find((l) => l.role === 'Environment');
    const apprBefore = ia.stats.approval;
    const dism = ia.dismissPetitioner();
    const dism2 = ia.dismissPetitioner();
    const rw = ia.rewards();
    const rwOffer = rw.find((r) => r.id === 'offer');
    const rwCash = rw.find((r) => r.id === 'gift_cash');
    const rwGarbage = rw.find((r) => r.id === 'garbage');
    const rwArco = rw.find((r) => r.id === 'gift_arco');
    const rwCasino = rw.find((r) => r.id === 'casino');
    const rwPrison = rw.find((r) => r.id === 'prison');
    const rwPet = rw.find((r) => r.id === 'petition');
    check('Impact Analysis, Dismiss Petitioner e Rewards & Opportunities',
      pet.length === 7 && !!petFin && petFin.delta < 0 && petFin.metric === 'Income' &&
      !!petApp && petApp.delta === 4 && !!petLv && petLv.delta === 1 &&
      !!petTr && petTr.delta === 0 && !!petCrime && petCrime.delta === 0 &&
      advIa.length === 7 && advIa.every((l) => l.delta === 0) &&
      !!offFin && offFin.delta === 5000 && offFin.metric === 'Funds' &&
      !!garEnv && garEnv.delta === 2 && newsIa.every((l) => l.delta === 0) &&
      dism && !dism2 && !ia.dialogs.includes('petition') && ia.dialogs.includes('offer') && ia.stats.approval === apprBefore &&
      rw.length === 9 && !!rwOffer && rwOffer.available && rwOffer.pending &&
      !!rwCash && rwCash.available && !rwCash.pending && !!rwGarbage && rwGarbage.available &&
      !!rwArco && rwArco.available && !!rwCasino && rwCasino.available && !!rwPrison && !rwPrison.available &&
      !!rwPet && rwPet.available && !rwPet.pending,
      [petFin, petApp, offFin, garEnv, dism, dism2, rwOffer, rwCash, rwGarbage, rwArco, rwCasino, rwPrison, rwPet]);

    // petizione: accettare dà +4 di approvazione subito e taglia le tasse; rifiutare costa −4
    const town = () => {
      const c = new City('regione-test', 29, 16);
      c.applyStarterTown('grid');
      for (let d = 0; d < 40; d++) { c.simulate([], []); c.settleDay(); }
      return c;
    };
    const pA = town();
    const pB = town();
    pA.stats.approval = 40; pB.stats.approval = 40;
    const taxBefore = pB.knobs[0];
    pB.dialogs.push('petition');
    pB.resolveDialog('petition', true);
    const apprNow = pB.stats.approval;
    const taxNow = pB.knobs[0];
    pA.simulate([], []); pB.simulate([], []);
    check('petizione: accettare dà +4 di approvazione e taglia le tasse; rifiutare costa −4',
      apprNow === 44 && taxNow === taxBefore - 20 && !pB.dialogs.includes('petition') &&
      pB.stats.approval === pA.stats.approval + 3 &&
      pB.stats.landValue === pA.stats.landValue + 1 &&
      pB.stats.traffic === pA.stats.traffic && pB.stats.pollution === pA.stats.pollution &&
      pB.stats.crime === pA.stats.crime,
      [apprNow, taxNow, pA.stats.approval, pB.stats.approval, pA.stats.landValue, pB.stats.landValue]);
    const pNo = new City('regione-test', 29, 18);
    pNo.dialogs.push('petition');
    const apprNo0 = pNo.stats.approval;
    pNo.resolveDialog('petition', false);
    const pMax = new City('regione-test', 29, 19);
    pMax.stats.approval = 98;
    pMax.dialogs.push('petition');
    pMax.resolveDialog('petition', true);
    check('petizione: rifiutare costa 4 punti e l\'approvazione non supera 100',
      apprNo0 === 60 && pNo.stats.approval === 56 && pNo.knobs[0] === 50 &&
      pNo.dialogs.length === 0 && pMax.stats.approval === 100,
      [apprNo0, pNo.stats.approval, pNo.knobs[0], pMax.stats.approval]);

    // regalo della Fondazione (City Arch): si accetta, si posa dove si vuole e i messaggi finiscono
    const arc = new City('regione-test', 29, 4);
    arc.funds = 10000;
    arc.dialogs = ['gift_arco'];
    const arcBefore = arc.funds;
    let arcPlan: ReturnType<City['canPlaceBuilding']> | null = null;
    for (let r = 12; r < 240 && !arcPlan; r += 3) for (let c = 12; c < 240 && !arcPlan; c += 3) {
      const p = arc.canPlaceBuilding('arco', r, c);
      if (p.ok) arcPlan = p;
    }
    const arcPlanOk = !!arcPlan;
    arc.resolveDialog('gift_arco', true);
    check('regalo City Arch: accettare non posa più al centro, dà il contributo e non riapre il dialogo',
      arcPlanOk && arcPlan!.size === 3 && arc.arcoGift === 'accepted' && arc.arcoPending() &&
      arc.dialogs.length === 0 && arc.findBuildings('arco').length === 0 &&
      arc.funds === arcBefore + 40000 &&
      arc.rewards().find((r) => r.id === 'gift_arco')?.available === false,
      [arcPlan, arc.arcoGift, arc.funds, arc.dialogs]);
    const arcRes = arc.apply([{ type: 'build', key: 'arco', row: arcPlan!.origin.row, col: arcPlan!.origin.col }]);
    const arcBuilt = arc.findBuildings('arco');
    check('regalo City Arch: si posa sul lotto 3×3 scelto dal sindaco e il regalo è concluso',
      arcRes.changed && arcRes.cost === 0 && !arc.arcoPending() && arcBuilt.length === 1 &&
      arcBuilt[0].o === arcPlan!.origin.row * MAP_W + arcPlan!.origin.col,
      [arcRes, arcBuilt]);
    const arcNo = new City('regione-test', 29, 4);
    arcNo.dialogs = ['gift_arco'];
    arcNo.resolveDialog('gift_arco', false);
    check('regalo City Arch: rifiutare chiude il dialogo per sempre',
      arcNo.arcoGift === 'refused' && arcNo.dialogs.length === 0 && !arcNo.arcoPending() &&
      arcNo.findBuildings('arco').length === 0, [arcNo.arcoGift, arcNo.dialogs]);

    // regalo del benefattore (S.C. 3000 Reactor): una volta sola, si posa dove vuole il sindaco
    const fg = new City('regione-test', 29, 7);
    fg.funds = 10000;
    fg.dialogs = ['gift_fusion'];
    const fgBefore = fg.funds;
    fg.resolveDialog('gift_fusion', true);
    const fgAfter1 = fg.funds;
    fg.resolveDialog('gift_fusion', true);
    check('regalo reattore: accettare non posa al centro e non paga due volte',
      fg.fusionGift === 'accepted' && fg.fusionPending() && fgAfter1 === fgBefore + 60000 &&
      fg.funds === fgAfter1 && fg.findBuildings('fusion_plant').length === 0 &&
      fg.dialogs.length === 0 &&
      fg.rewards().find((r) => r.id === 'gift_fusion')?.available === false &&
      fg.impactAnalysis('gift_fusion').some((l) => l.metric === 'Funds' && l.delta === 60000),
      [fg.fusionGift, fgAfter1, fg.funds, fg.dialogs]);
    const fgf = new City('regione-test', 29, 8);
    const fga = findBuildable(fgf, 20, 20);
    fgf.funds = 100;
    fgf.dialogs = ['gift_fusion'];
    fgf.resolveDialog('gift_fusion', true);
    fgf.funds = 100;
    const freePlan = fgf.canPlaceBuilding('fusion_plant', fga.r + 4, fga.c + 4, true);
    const paidPlan = fgf.canPlaceBuilding('fusion_plant', fga.r + 4, fga.c + 4);
    const fp1 = fgf.placeFusionGift(fga.r + 4, fga.c + 4);
    const fBuilt = fgf.findBuildings('fusion_plant');
    const fp2 = fgf.placeFusionGift(fga.r + 8, fga.c + 8);
    check('regalo reattore: si posa dove vuole il sindaco e il regalo è concluso',
      freePlan.ok && !paidPlan.ok && paidPlan.message === 'Insufficient funds (60,000)' &&
      fp1.changed && fp1.cost === 0 && fgf.funds === 100 && fBuilt.length === 1 &&
      fBuilt[0].o === (fga.r + 4) * MAP_W + fga.c + 4 && !fgf.fusionPending() &&
      !fp2.changed && fgf.findBuildings('fusion_plant').length === 1 &&
      fgf.rewards().find((r) => r.id === 'gift_fusion')?.available === false,
      [freePlan, paidPlan, fp1, fBuilt.length, fgf.funds, fp2]);
    const fgBlocked = new City('regione-test', 29, 9);
    const fgb = findBuildable(fgBlocked, 20, 20);
    fgBlocked.dialogs = ['gift_fusion'];
    fgBlocked.resolveDialog('gift_fusion', true);
    fgBlocked.apply([{ type: 'road', row: fgb.r + 6, col: fgb.c + 6 }]);
    const fpBad = fgBlocked.placeFusionGift(fgb.r + 4, fgb.c + 4);
    check('regalo reattore: su un tile occupato non si posa e aspetta',
      !fpBad.changed && !!fpBad.message && fgBlocked.fusionPending() &&
      fgBlocked.findBuildings('fusion_plant').length === 0, fpBad);
    const fgNo = new City('regione-test', 29, 10);
    fgNo.dialogs = ['gift_fusion'];
    fgNo.resolveDialog('gift_fusion', false);
    const fgNoPlace = fgNo.placeFusionGift(100, 100);
    check('regalo reattore: rifiutare chiude per sempre',
      fgNo.fusionGift === 'refused' && fgNo.dialogs.length === 0 && !fgNo.fusionPending() &&
      fgNo.findBuildings('fusion_plant').length === 0 &&
      fgNo.rewards().find((r) => r.id === 'gift_fusion')?.available === false &&
      !fgNoPlace.changed, [fgNo.fusionGift, fgNo.dialogs, fgNoPlace]);
    const fgSt = JSON.parse(JSON.stringify(stateOf(fgf)));
    const fgBack = new City('regione-test', 29, 8);
    applyState(fgBack, fgSt);
    const fgSt2 = JSON.parse(JSON.stringify(stateOf(fg)));
    const fgBack2 = new City('regione-test', 29, 7);
    applyState(fgBack2, fgSt2);
    const fgSt3 = JSON.parse(JSON.stringify(stateOf(fgNo)));
    const fgBack3 = new City('regione-test', 29, 10);
    applyState(fgBack3, fgSt3);
    check('salvataggio: il regalo del reattore resta dopo il reload',
      fgSt.fusionGift === 'accepted' && fgBack.fusionGift === 'accepted' && fgBack.fusionPending() &&
      fgBack2.fusionGift === 'accepted' && fgBack2.fusionPending() &&
      fgBack3.fusionGift === 'refused' && !fgBack3.fusionPending() &&
      new City('regione-test', 29, 11).fusionGift === 'idle',
      [fgSt.fusionGift, fgBack.fusionGift, fgBack2.fusionGift, fgBack3.fusionGift]);

    // ticker: voce breve dell'advisor più urgente e notizia di riserva
    const tipCity = new City('regione-test', 29, 5);
    tipCity.stats.traffic = 80;
    const tip = tipCity.newsTicker();
    const freshTicker = new City('regione-test', 29, 6).newsTicker();
    check('ticker: voce breve dell\'advisor più urgente e notizia di riserva',
      tip.kind === 'info' && tip.priority === 1 && /Transport advisor/i.test(tip.text) &&
      freshTicker.kind === 'info' && freshTicker.priority === 1 && freshTicker.text === 'Metropolis 3000 — city news',
      [tip, freshTicker]);
  }


  // ------------------------------------ Scenario Creator (WP-10): script a comandi
  {
    // validazione statica dello script
    const good = validateScenarioScript({
      addGoals: [
        { op: 'set', v: 'target', value: 50 },
        { op: 'goalAdd', id: 'approval', text: 'Keep approval at 50% or more', target: { v: 'target' } },
      ],
      addRanks: [{ op: 'rankAdd', name: 'Steady Hand', text: 'Kept the city calm' }],
      main: [
        { op: 'get', v: 'ap', src: 'approval' },
        { op: 'if', cond: { a: { v: 'ap' }, cmp: 'ge', b: { v: 'target' } }, ops: [{ op: 'goalDone', id: 'approval' }], elseOps: [{ op: 'goalDone', id: 'approval', ok: false }] },
        { op: 'if', cond: { allGoals: true }, ops: [{ op: 'end', won: true, text: 'Safe!' }] },
        { op: 'after', days: 5, ops: [{ op: 'ticker', text: 'Storm coming', priority: 'critical', max: 2 }] },
      ],
    });
    check('scenario script: script valido ripulito senza errori',
      good.ok && good.errors.length === 0 && good.script.addGoals.length === 2 && good.script.addRanks.length === 1 && good.script.main.length === 4,
      good.errors);
    const unknown = validateScenarioScript({ addGoals: [], addRanks: [], main: [{ op: 'foo' }] });
    const noTicker = validateScenarioScript({ main: [{ op: 'ticker', text: '' }] });
    const badVar = validateScenarioScript({ main: [{ op: 'set', v: 'Bad Name!', value: 1 }] });
    const badSrc = validateScenarioScript({ main: [{ op: 'get', v: 'x', src: 'nope' }, { op: 'get', v: 'y', src: 'dealActive' }] });
    const badCmp = validateScenarioScript({ main: [{ op: 'if', cond: { a: 1, cmp: '≈', b: 2 }, ops: [] }] });
    check('scenario script: errori segnalati con il percorso del comando',
      !unknown.ok && unknown.errors.some((e) => e.includes('unknown command')) &&
      !noTicker.ok && noTicker.errors.some((e) => e.includes('missing ticker text')) &&
      !badVar.ok && badVar.errors.some((e) => e.includes('bad variable name')) &&
      !badSrc.ok && badSrc.errors.some((e) => e.includes('unknown data source')) && badSrc.errors.some((e) => e.includes('missing argument')) &&
      !badCmp.ok && badCmp.errors.some((e) => e.includes('unknown comparison')),
      [unknown.errors, noTicker.errors, badVar.errors, badSrc.errors, badCmp.errors]);
    check('scenario script: script non oggetto rifiutato', !validateScenarioScript('nope').ok);
    const repaired = validateScenarioScript({
      main: [{ op: 'speed', speed: 9 }, { op: 'after', days: 99999, ops: [] }, { op: 'ticker', text: 'Hi', max: 500 }],
    });
    const repairedRows = describeScript(repaired.script, 'main').map((r) => r.text);
    check('scenario script: valori fuori misura riparati',
      repairedRows[0] === 'set scenario speed 1' && repairedRows[1] === 'after 3600 days' &&
      repairedRows[2] === 'news ticker [notable] Hi (max 99)', repairedRows);

    // editor: modello dei comandi, descrizione, aggiunta e rimozione
    let edited = emptyScript();
    const goalTpl = SCRIPT_TEMPLATES.find((t) => t.id === 'goalAdd');
    edited = appendOp(edited, 'addGoals', goalTpl && goalTpl.op ? goalTpl.op : { op: 'message', text: 'x' });
    edited = appendOp(edited, 'main', { op: 'if', cond: { allGoals: true }, ops: [{ op: 'end', won: true }] });
    edited = appendOp(edited, 'main', { op: 'if', cond: { a: 1, cmp: 'gt', b: 2 }, ops: [{ op: 'message', text: 'one' }], elseOps: [{ op: 'message', text: 'two' }] });
    const rows = describeScript(edited, 'main');
    check('scenario script: modello dei comandi e descrizione per l\'editor',
      !!goalTpl && edited.addGoals.length === 1 && rows.length === 6 &&
      rows[0].text === 'if all goals are met' && rows[1].text === 'end scenario: won' && rows[1].depth === 1 &&
      rows[2].text === 'if 1 > 2' && rows[3].text === 'pop up: one' && rows[4].text === 'else' && rows[5].text === 'pop up: two' && rows[5].depth === 1,
      rows);
    const trimmed = removeOpAt(edited, 'main.1.ops.0');
    const trimmedRows = describeScript(trimmed, 'main').map((r) => r.text);
    check('scenario script: rimozione del comando al percorso indicato',
      trimmedRows.length === 5 && !trimmedRows.includes('pop up: one') && trimmedRows.includes('pop up: two') &&
      removeOpAt(edited, 'main.9') === edited && removeOpAt(edited, 'nope.0') === edited,
      trimmedRows);

    // manager: goal, variabili, ticker, rank e dialoghi letti dallo script
    const mgr = validateScenarioScript({
      addGoals: [
        { op: 'goalAdd', id: 'g1', text: 'First goal', target: 10 },
        { op: 'goalAdd', id: 'g2', text: 'Second goal', target: 20 },
      ],
      main: [
        { op: 'set', v: 'score', value: 1 },
        { op: 'ticker', text: 'News one', priority: 'critical', max: 3 },
        { op: 'dialog', text: 'Welcome', presenter: 'Advisor' },
        { op: 'if', cond: { goal: 'g1' }, ops: [{ op: 'rankAdd', name: 'Winner', text: 'Did it' }] },
      ],
    }).script;
    check('scenario script: manager di goal, variabili, ticker, rank e dialoghi',
      scriptGoals(mgr).length === 2 && scriptGoals(mgr)[1].text === 'Second goal' &&
      scriptVariables(mgr).join(',') === 'score' &&
      scriptTickers(mgr).length === 1 && scriptTickers(mgr)[0].priority === 'critical' && scriptTickers(mgr)[0].max === 3 &&
      scriptRanks(mgr).length === 1 && scriptRanks(mgr)[0].name === 'Winner' &&
      scriptDialogs(mgr).length === 1 && scriptDialogs(mgr)[0].text === 'Welcome' && scriptDialogs(mgr)[0].presenter === 'Advisor' &&
      DATA_SOURCE_KEYS.length >= 28 && SCRIPT_LIMITS.goals === 12);
  }
  {
    // runtime: esecuzione dello script con un contesto finto
    const calls: string[] = [];
    let day = 1;
    let approval = 50;
    const ctx: ScenarioContext = {
      data: (src, arg) => (src === 'approval' ? approval : src === 'count' && arg === 'park' ? 4 : src === 'dealActive' && arg === 'power' ? 1 : 0),
      random: () => 0.375,
      disaster: (kind) => { calls.push(`disaster:${kind}`); },
      dispatch: (kind) => { calls.push(`dispatch:${kind}`); },
      reward: (amount) => { calls.push(`reward:${amount}`); },
      ticker: (text, priority) => { calls.push(`ticker:${priority}:${text}`); },
      dialog: (text, presenter) => { calls.push(`dialog:${presenter ?? ''}:${text}`); },
      message: (text) => { calls.push(`message:${text}`); },
      speed: (speed) => { calls.push(`speed:${speed}`); },
      view: (row, col, zoom) => { calls.push(`view:${row},${col},${zoom ?? ''}`); },
      sound: (kind) => { calls.push(`sound:${kind}`); },
      end: (won, text) => { calls.push(`end:${won ? 'won' : 'lost'}:${text ?? ''}`); },
      day: () => day,
    };
    const rtScript = validateScenarioScript({
      addGoals: [
        { op: 'set', v: 'target', value: 10 },
        { op: 'goalAdd', id: 'g1', text: 'Reach the target', target: { v: 'target' } },
        { op: 'goalAdd', id: 'g2', text: 'Hold for three days', target: 2 },
      ],
      addRanks: [{ op: 'rankAdd', name: 'Rookie', text: 'Started the scenario' }],
      main: [
        { op: 'get', v: 'ap', src: 'approval' },
        { op: 'if', cond: { a: { v: 'ap' }, cmp: 'ge', b: { v: 'target' } }, ops: [{ op: 'goalDone', id: 'g1' }], elseOps: [{ op: 'goalDone', id: 'g1', ok: false }] },
        { op: 'add', v: 'days', a: 1 },
        { op: 'if', cond: { a: { v: 'days' }, cmp: 'ge', b: 3 }, ops: [{ op: 'goalDone', id: 'g2' }] },
        { op: 'rand', v: 'roll', min: 1, max: 6 },
        { op: 'pct', v: 'share', a: { v: 'days' }, b: 4 },
        { op: 'get', v: 'parks', src: 'count', arg: 'park' },
        { op: 'get', v: 'deal', src: 'dealActive', arg: 'power' },
        { op: 'ticker', text: 'Critical news', priority: 'critical', max: 2 },
        { op: 'dialog', text: 'Hello mayor', presenter: 'Advisor' },
        { op: 'after', days: 2, ops: [{ op: 'message', text: 'Two days passed' }] },
        { op: 'if', cond: { all: [{ goal: 'g1' }, { goal: 'g2' }] }, ops: [{ op: 'reward', amount: 500 }, { op: 'end', won: true, text: 'All done!' }] },
      ],
    }).script;
    const rt = new ScenarioRuntime(rtScript, freshRuntime());
    rt.start(ctx);
    check('scenario script: Add Goals e Add Ranks girano una volta sola all\'avvio',
      rt.state.started && rt.state.goals.length === 2 && rt.state.goals[0].target === 10 && rt.state.ranks.length === 1 &&
      rt.state.ranks[0].name === 'Rookie' && rt.state.vars.target === 10,
      rt.state);
    rt.start(ctx);
    rt.tick(ctx);
    check('scenario script: variabili, dati della città e condizioni al primo giorno',
      rt.state.vars.ap === 50 && rt.state.vars.days === 1 && rt.state.vars.roll === 3 && rt.state.vars.share === 25 &&
      rt.state.vars.parks === 4 && rt.state.vars.deal === 1 && rt.state.goals[0].done && !rt.state.goals[1].done &&
      rt.state.timers['main.10'] === 3 && rt.state.goals.length === 2 &&
      calls.filter((c) => c.startsWith('ticker:')).length === 1 && calls.includes('dialog:Advisor:Hello mayor') && !rt.allGoalsMet(),
      [rt.state, calls]);
    day = 2; approval = 0; rt.tick(ctx);
    check('scenario script: goal non fatto quando la condizione cambia e timer in attesa',
      !rt.state.goals[0].done && rt.state.vars.days === 2 && !calls.includes('message:Two days passed') &&
      calls.filter((c) => c.startsWith('ticker:')).length === 2,
      [rt.state, calls]);
    day = 3; approval = 50; rt.tick(ctx);
    check('scenario script: timer After, goal fatti e fine scenario con premio',
      rt.state.timers['main.10'] === -1 && calls.includes('message:Two days passed') &&
      rt.state.goals[1].done && rt.state.ended === 'won' && rt.state.result === 'All done!' &&
      calls.includes('reward:500') && calls.includes('end:won:All done!') &&
      calls.filter((c) => c.startsWith('ticker:')).length === 2,
      [rt.state, calls]);
    const lostRt = new ScenarioRuntime(validateScenarioScript({
      main: [{ op: 'if', cond: { any: [{ a: 1, cmp: 'gt', b: 2 }, { not: { a: 1, cmp: 'gt', b: 2 } }] }, ops: [{ op: 'end', won: false, text: 'Gave up' }] }],
    }).script, freshRuntime());
    calls.length = 0;
    lostRt.start(ctx);
    lostRt.tick(ctx);
    check('scenario script: condizioni Any e Not con fine persa',
      lostRt.state.ended === 'lost' && lostRt.state.result === 'Gave up' && calls.includes('end:lost:Gave up') && !lostRt.allGoalsMet(),
      [lostRt.state, calls]);
    const mathRt = new ScenarioRuntime(validateScenarioScript({
      main: [
        { op: 'set', v: 'x', value: 10 },
        { op: 'div', v: 'x', a: 0 },
        { op: 'inc', v: 'y' },
        { op: 'dec', v: 'y' },
        { op: 'mul', v: 'z', a: 3 },
        { op: 'sub', v: 'w', a: 2 },
      ],
    }).script, freshRuntime());
    mathRt.tick(ctx);
    check('scenario script: aritmetica con divisione per zero a 0',
      mathRt.state.vars.x === 0 && mathRt.state.vars.y === 0 && mathRt.state.vars.z === 0 && mathRt.state.vars.w === -2, mathRt.state.vars);
    const cleanedRt = cleanRuntime({
      vars: { ok: 5, Bad: 3, nan: 'x' },
      goals: [{ id: 'g1', text: 'Goal text', target: 3, done: true }, { id: 'g1', text: 'dup', target: 1 }, 'nope'],
      ranks: [{ name: 'Rank', text: 'Text' }, { name: '' }],
      tickers: { a: 2.4, b: -1 },
      timers: { a: 5.2 },
      started: true, result: 'Done', ended: 'won', dialogText: 'Hi', dialogPresenter: 'Advisor',
    });
    check('scenario script: runtime riparato dal salvataggio',
      cleanedRt.vars.ok === 5 && cleanedRt.vars.Bad === undefined && cleanedRt.vars.nan === undefined &&
      cleanedRt.goals.length === 1 && cleanedRt.goals[0].done && cleanedRt.ranks.length === 1 && cleanedRt.ranks[0].name === 'Rank' &&
      cleanedRt.tickers.a === 2 && cleanedRt.tickers.b === undefined && cleanedRt.timers.a === 5 &&
      cleanedRt.started && cleanedRt.result === 'Done' && cleanedRt.ended === 'won' &&
      cleanedRt.dialogText === 'Hi' && cleanedRt.dialogPresenter === 'Advisor',
      cleanedRt);
    check('scenario script: runtime vuoto per dati non validi', cleanRuntime(null).goals.length === 0 && cleanRuntime('x').ended === null);
  }
  {
    // città: scenario a script avviato dal creator, richieste all'interfaccia e libreria
    const baseDef = {
      id: 'custom', name: 'Script Test', brief: 'Test the script', goal: 'approval' as const, target: 40,
      months: 12, reward: 3000, medal: 'bronze' as const, presenter: 'Advisor', resultsText: 'The script finished',
    };
    const scriptedScript = validateScenarioScript({
      addGoals: [
        { op: 'set', v: 'need', value: 2 },
        { op: 'goalAdd', id: 'wait', text: 'Wait two days', target: { v: 'need' } },
      ],
      addRanks: [{ op: 'rankAdd', name: 'Tester', text: 'Ran the script' }],
      main: [
        { op: 'inc', v: 'days' },
        { op: 'get', v: 'today', src: 'day' },
        { op: 'if', cond: { a: { v: 'days' }, cmp: 'ge', b: { v: 'need' } }, ops: [{ op: 'goalDone', id: 'wait' }], elseOps: [{ op: 'goalDone', id: 'wait', ok: false }] },
        { op: 'if', cond: { allGoals: true }, ops: [{ op: 'end', won: true, text: 'The script finished' }] },
      ],
    }).script;
    const scriptedDef = { ...baseDef, script: scriptedScript };
    const scCity = new City('regione-test', 29, 7);
    const scStarted = scCity.startCustomScenario(scriptedDef);
    const scInfo0 = scCity.scenarioInfo();
    check('scenario script: scenario del creator avviato con Add Goals e Add Ranks',
      scStarted && scCity.scenario?.status === 'active' && scCity.scenarioRuntime?.started === true &&
      scCity.scenarioRuntime?.goals.length === 1 && scCity.scenarioRuntime?.goals[0].text === 'Wait two days' &&
      scCity.scenarioRuntime?.ranks[0].name === 'Tester' && scInfo0?.goals?.length === 1 && scInfo0?.result === null,
      [scCity.scenario, scCity.scenarioRuntime, scInfo0]);
    const scFunds = scCity.funds;
    scCity.simulate([], []);
    const scDay1 = scCity.generated;
    check('scenario script: Main gira ogni giorno, legge i dati della città e aggiorna i goal',
      scCity.scenario?.status === 'active' && scCity.scenarioRuntime?.vars.days === 1 && scCity.scenarioRuntime?.vars.today === scDay1 &&
      scCity.scenarioRuntime?.goals[0].done === false && scCity.scenarioInfo()?.goals?.[0].done === false &&
      scCity.scenarioInfo()?.current === 0 && scCity.scenarioInfo()?.target === 1,
      [scCity.scenarioRuntime, scCity.scenarioInfo()]);
    scCity.simulate([], []);
    check('scenario script: goal completati, fine scenario con premio e testo dei risultati',
      scCity.scenario?.status === 'won' && scCity.funds >= scFunds + 3000 && scCity.scenarioRuntime?.ended === 'won' &&
      scCity.scenarioRuntime?.result === 'The script finished' && scCity.dialogs.includes('scenario_won') &&
      scCity.scenarioInfo()?.result === 'The script finished' && scCity.scenarioInfo()?.ratio === 1,
      [scCity.scenario, scCity.funds - scFunds, scCity.scenarioRuntime]);

    // richieste all'interfaccia: velocità, vista, suono, dialogo, messaggio, disastro e squadre
    const rq = new City('regione-test', 29, 8);
    rq.funds = 50000;
    rq.startCustomScenario({ ...baseDef, script: validateScenarioScript({
      main: [
        { op: 'dialog', text: 'Citizens, take cover!', presenter: 'Advisor' },
        { op: 'message', text: 'Storm season has begun' },
        { op: 'speed', speed: 3 },
        { op: 'view', row: 12, col: 34, zoom: 1.5 },
        { op: 'sound', kind: 'siren' },
        { op: 'disaster', kind: 'disaster_locusts' },
        { op: 'dispatch', kind: 'crop' },
      ],
    }).script });
    rq.simulate([], []);
    const rq1 = rq.takeScenarioRequests();
    const rq2 = rq.takeScenarioRequests();
    check('scenario script: richieste di velocità, vista e suono lette una volta sola',
      rq1.speed === 3 && rq1.view?.row === 12 && rq1.view?.col === 34 && rq1.view?.zoom === 1.5 && rq1.sound === 'siren' &&
      rq2.speed === null && rq2.view === null && rq2.sound === null,
      [rq1, rq2]);
    check('scenario script: dialogo, messaggio, disastro e squadre chiesti dallo script',
      rq.dialogs.includes('news') && rq.scenarioRuntime?.dialogText === 'Citizens, take cover!' &&
      rq.scenarioRuntime?.dialogPresenter === 'Advisor' && rq.calendarNews === 'Storm season has begun' &&
      rq.activeDisaster?.kind === 'disaster_locusts' && rq.dustersUsed === 1,
      [rq.dialogs, rq.scenarioRuntime, rq.calendarNews, rq.activeDisaster?.kind, rq.dustersUsed]);
    rq.resolveDialog('news', true);
    check('scenario script: chiuso il dialogo dello script il testo si svuota',
      !rq.dialogs.includes('news') && rq.scenarioRuntime?.dialogText === null && rq.scenarioRuntime?.dialogPresenter === null);
    rq.stopScenario();
    check('scenario script: abbandonare lo scenario cancella runtime e notizie',
      rq.scenario === null && rq.scenarioRuntime === null && rq.scenarioInfo() === null && rq.scriptNews === null);

    // ticker dello script: critico come emergenza, notevole come stato, con limite max
    const tk = new City('regione-test', 29, 12);
    tk.startCustomScenario({ ...baseDef, script: validateScenarioScript({
      main: [{ op: 'ticker', text: 'Storm warning', priority: 'critical', max: 1 }],
    }).script });
    tk.simulate([], []);
    const tkNews = tk.newsTicker(false);
    tk.simulate([], []);
    tk.simulate([], []);
    check('scenario script: ticker critico come emergenza e limite delle ripetizioni',
      tkNews.kind === 'emergency' && tkNews.priority === 4 && tkNews.text === 'Storm warning' &&
      tk.scenarioRuntime?.tickers['main.0'] === 1, [tkNews, tk.scenarioRuntime]);
    const dg = new City('regione-test', 29, 13);
    dg.startCustomScenario({ ...baseDef, script: validateScenarioScript({
      main: [{ op: 'ticker', text: 'Small news', priority: 'notable', max: 1 }],
    }).script });
    dg.simulate([], []);
    const dgNews = dg.newsTicker(false);
    check('scenario script: ticker notevole come notizia di stato',
      dgNews.kind === 'status' && dgNews.priority === 3 && dgNews.text === 'Small news', dgNews);

    // scenari della libreria con script: goal di Add Goals, rank e timer After
    const flood = new City('regione-test', 29, 14);
    const floodOk = flood.startScenario('floodalert');
    const fInfo = flood.scenarioInfo();
    check('scenario script: scenario della libreria con script, goal di Add Goals e rank',
      floodOk && flood.scenario?.status === 'active' && flood.scenarioRuntime?.goals.length === 2 &&
      flood.scenarioRuntime?.goals[0].text.startsWith('Keep approval') &&
      flood.scenarioRuntime?.goals[1].text.startsWith('Hold on') && flood.scenarioRuntime?.ranks.length === 1 &&
      fInfo?.goals?.length === 2 && fInfo?.def.presenter === 'Advisor' && fInfo?.result === null,
      [fInfo, flood.scenarioRuntime]);
    flood.simulate([], []);
    const floodApprOk = flood.stats.approval >= 50;
    check('scenario script: il goal dello scenario segue i dati della città',
      flood.scenarioRuntime?.vars.ap === flood.stats.approval &&
      flood.scenarioRuntime?.vars.start === 0 && flood.scenarioRuntime?.vars.dy === 1 &&
      flood.scenarioRuntime?.goals[0].done === floodApprOk &&
      flood.scenarioRuntime?.goals[1].done === false &&
      flood.scenario?.status === 'active' &&
      flood.scenarioRuntime?.timers['main.6'] === flood.generated + 45 &&
      flood.scenarioRuntime?.timers['main.7'] === flood.generated + 90 &&
      flood.scenarioRuntime?.timers['main.8'] === flood.generated + 120,
      [flood.stats.approval, flood.scenarioRuntime, flood.scenario]);
    const grow = new City('regione-test', 29, 15);
    const growOk = grow.startScenario('growthspurt');
    grow.simulate([], []);
    const growRq0 = grow.takeScenarioRequests();
    grow.simulate([], []);
    const growRq1 = grow.takeScenarioRequests();
    check('scenario script: evento After di uno scenario della libreria chiede velocità e vista',
      growOk && grow.scenarioRuntime?.goals.length === 1 && growRq0.speed === null && growRq1.speed === 2 &&
      grow.scenarioRuntime?.timers['main.3'] === -1 && grow.scenarioRuntime?.timers['main.4'] === 31 &&
      grow.scenarioRuntime?.timers['main.5'] === 46 && grow.takeScenarioRequests().speed === null,
      [growRq0, growRq1, grow.scenarioRuntime?.timers]);

    // definizione ripulita, condivisione M3K1-S2- e libreria della città nel salvataggio
    const noName = cleanScenarioDef({ ...baseDef, name: 'A' });
    const badMonths = cleanScenarioDef({ ...baseDef, months: 241 });
    const badReward = cleanScenarioDef({ ...baseDef, reward: 100001 });
    const badTarget = cleanScenarioDef({ ...baseDef, target: 0 });
    const badScript = cleanScenarioDef({ ...baseDef, script: { main: [{ op: 'oops' }] } });
    check('scenario script: cleanScenarioDef rifiuta valori e script non validi',
      !noName.ok && !badMonths.ok && !badReward.ok && !badTarget.ok && !badScript.ok &&
      (badScript.message ?? '').includes('unknown command'),
      [noName, badMonths, badReward, badTarget, badScript]);
    const kept = cleanScenarioDef({ ...baseDef, name: '  Keep Me  ', script: scriptedScript });
    check('scenario script: cleanScenarioDef tiene script, presentatore e testo dei risultati',
      kept.ok && kept.def?.name === 'Keep Me' && kept.def?.presenter === 'Advisor' && kept.def?.resultsText === 'The script finished' &&
      !!kept.def?.script && scenarioHasScript(kept.def) && kept.def?.script?.main.length === scriptedScript.main.length,
      kept);
    const s2Code = encodeScenarioShare(scriptedDef);
    const s2Decoded = decodeShare(s2Code);
    const s2Clean = cleanScenarioDef(s2Decoded && s2Decoded.kind === 'scenario' ? s2Decoded.data : {});
    check('scenario script: codice M3K1-S2- per gli scenari con script',
      s2Code.startsWith('M3K1-S2-') && !!s2Decoded && s2Decoded.kind === 'scenario' && s2Clean.ok && !!s2Clean.def?.script &&
      s2Clean.def?.name === 'Script Test' && s2Clean.def?.presenter === 'Advisor' &&
      decodeShare('M3K1-S2-%%%') === null,
      [s2Code.slice(0, 12), s2Clean]);
    const plainCode = encodeScenarioShare(baseDef);
    const plainDecoded = decodeShare(plainCode);
    check('scenario script: codice M3K1-S- per gli scenari semplici',
      plainCode.startsWith('M3K1-S-') && !!plainDecoded && plainDecoded.kind === 'scenario' && !plainDecoded.data.script,
      plainDecoded);

    const libCity = new City('regione-test', 29, 9);
    const libDef = { ...scriptedDef, id: 'cs_library', name: 'Library Scenario' };
    const saveRes = libCity.saveScenarioToLibrary(libDef);
    check('scenario script: scenario salvato nella libreria della città',
      saveRes.ok && saveRes.id === 'cs_library' && libCity.scenarioLibrary.length === 1 && !!libCity.scenarioLibrary[0].script &&
      libCity.scenarioLibrary[0].script?.main.length === scriptedScript.main.length,
      [saveRes, libCity.scenarioLibrary.length]);
    libCity.saveScenarioToLibrary({ ...libDef, brief: 'Updated brief' });
    check('scenario script: stesso id sostituisce lo scenario in libreria',
      libCity.scenarioLibrary.length === 1 && libCity.scenarioLibrary[0].brief === 'Updated brief');
    let full = true;
    for (let k = 1; k < 8; k++) {
      if (!libCity.saveScenarioToLibrary({ ...libDef, id: `cs_${k}`, name: `Library Scenario ${k}` }).ok) full = false;
    }
    const ninth = libCity.saveScenarioToLibrary({ ...libDef, id: 'cs_9', name: 'Ninth Scenario' });
    const libCount = libCity.scenarioLibrary.length;
    const libRemoved = libCity.removeScenarioFromLibrary('cs_1');
    const libAfter = libCity.scenarioLibrary.length;
    check('scenario script: la libreria tiene al massimo 8 scenari',
      full && libCount === 8 && !ninth.ok && !!ninth.message && libRemoved && libAfter === 7 &&
      !libCity.removeScenarioFromLibrary('nope'),
      [full, libCount, libAfter, ninth]);
    const libStart = libCity.startLibraryScenario('cs_3');
    check('scenario script: scenario della libreria avviato con Add Goals',
      libStart && libCity.scenario?.custom?.name === 'Library Scenario 3' && libCity.scenarioRuntime?.goals.length === 1 &&
      libCity.scenario?.status === 'active' && !libCity.startLibraryScenario('nope'),
      [libCity.scenario, libCity.scenarioRuntime]);
    const libState = JSON.parse(JSON.stringify(stateOf(libCity))) as CityState;
    const libLoad = new City('regione-test', 29, 10);
    applyState(libLoad, libState);
    check('scenario script: libreria e runtime restano nel salvataggio',
      libLoad.scenarioLibrary.length === 7 && libLoad.scenarioLibrary.every((d) => !!d.script) &&
      libLoad.scenario?.custom?.name === 'Library Scenario 3' && libLoad.scenarioRuntime?.goals.length === 1 &&
      libLoad.scenario?.custom?.script?.main.length === scriptedScript.main.length,
      [libLoad.scenarioLibrary.length, libLoad.scenario, libLoad.scenarioRuntime]);
    const brokenRaw = JSON.parse(JSON.stringify(libState)) as { scenarioLibrary?: unknown[] };
    brokenRaw.scenarioLibrary = [
      ...(brokenRaw.scenarioLibrary ?? []).slice(0, 2),
      { id: 'bad_one', name: '', brief: '', goal: 'population', target: 0, months: 12, reward: 0, medal: 'bronze' },
      { ...(libState.scenarioLibrary?.[0] ?? {}), id: 'bad_script', script: { main: [{ op: 'oops' }] } },
      { ...(libState.scenarioLibrary?.[0] ?? {}), id: 'cs_library' },
      null,
    ];
    const brokenLib = new City('regione-test', 29, 11);
    applyState(brokenLib, brokenRaw as Partial<CityState>);
    check('scenario script: voci rotte della libreria scartate al caricamento',
      brokenLib.scenarioLibrary.length === 2 && brokenLib.scenarioLibrary.every((d) => d.id !== 'bad_script' && d.id !== 'bad_one'),
      brokenLib.scenarioLibrary.map((d) => d.id));
    const tenLib = new City('regione-test', 29, 16);
    applyState(tenLib, {
      ...libState,
      scenario: null,
      scenarioRuntime: null,
      scenarioLibrary: Array.from({ length: 10 }, (_, i) => ({ ...baseDef, id: `cs_x${i}`, name: `Extra ${i}`, script: undefined })),
    } as Partial<CityState>);
    check('scenario script: al caricamento restano al massimo 8 scenari in libreria',
      tenLib.scenarioLibrary.length === 8 && tenLib.scenarioRuntime === null && tenLib.scenario === null && tenLib.scenarioInfo() === null);
  }


  // ------------------------------------ Exchange, tutorial, glossario e advisor Q&A (WP-11)
  {
    // glossario e FAQ: ricerca, voci uniche, ruoli degli advisor
    const terms = GLOSSARY.map((g) => g.term);
    const faqIds = FAQ.map((f) => f.id);
    check('glossario: voci complete, uniche e ricerca per parola',
      GLOSSARY.length >= 30 && new Set(terms).size === GLOSSARY.length &&
      GLOSSARY.every((g) => g.term.length > 1 && g.short.length > 1 && g.text.length > 30) &&
      searchGlossary('aura').some((g) => g.term === 'Aura') &&
      searchGlossary('  SIMOLEONS ').some((g) => g.term.startsWith('Simoleons')) &&
      searchGlossary('zzzz').length === 0 && searchGlossary('').length === GLOSSARY.length &&
      cleanSearch('  Aura  ') === 'aura' && cleanSearch('x'.repeat(60)).length === 40 && cleanSearch(42) === '',
      [GLOSSARY.length, searchGlossary('aura').map((g) => g.term)]);
    check('FAQ: domande uniche, ricerca e advisor Q&A per ruolo',
      FAQ.length >= 15 && new Set(faqIds).size === FAQ.length &&
      FAQ.every((f) => f.topic.length > 2 && f.question.endsWith('?') && f.answer.length > 30) &&
      searchFaq('power').some((f) => f.id === 'power') && searchFaq('zzzz').length === 0 &&
      searchFaq('').length === FAQ.length &&
      ADVISOR_ROLES.length === 7 && ADVISOR_ROLES.every((r) => isAdvisorRole(r)) && !isAdvisorRole('Janitor') &&
      ADVISOR_QA.every((q) => isAdvisorRole(q.role) && q.question.endsWith('?') && q.answer.length > 30) &&
      ADVISOR_ROLES.every((r) => advisorQaFor(r).length >= 2) &&
      advisorQaFor('Finance').some((q) => /treasury|money|tax/i.test(q.question)),
      [FAQ.length, ADVISOR_QA.length, ADVISOR_ROLES.map((r) => advisorQaFor(r).length)]);
  }
  {
    // tutorial: undici passi, stato nel browser e scenario guidato First Steps
    const targets = TUTORIAL_STEPS.map((s) => s.target ?? '');
    check('tutorial: undici passi con id unici, testi e controlli da evidenziare',
      TUTORIAL_STEPS.length === 11 && new Set(TUTORIAL_STEPS.map((s) => s.id)).size === 11 &&
      TUTORIAL_STEPS.every((s) => s.title.length > 3 && s.text.length > 30) &&
      ['map', 'view', 'transport', 'zones', 'utilities', 'civic', 'data', 'dispatch', 'budget', 'layers']
        .every((t) => targets.includes(`[data-tut="${t}"]`)) &&
      tutorialStep(0).id === 'start' && tutorialStep(99).id === TUTORIAL_STEPS[10].id && tutorialStep(-5).id === 'start' &&
      TUTORIAL_KEY.length > 5 && TUTORIAL_SCENARIO_ID === 'firststeps',
      targets);
    const cleanStep = cleanTutorial({ done: true, step: 4 });
    const badStep = cleanTutorial({ done: 'yes', step: 99 });
    const noneStep = cleanTutorial('nope');
    check('tutorial: stato salvato ripulito (passo fuori intervallo e dati rotti)',
      cleanStep.done && cleanStep.step === 4 && !badStep.done && badStep.step === 0 &&
      noneStep.done === false && noneStep.step === 0 && freshTutorial().step === 0,
      [cleanStep, badStep, noneStep]);
    const skipped = skipTutorial({ done: false, step: 4 });
    const skippedBad = skipTutorial(cleanTutorial({ step: 99 }));
    check('tutorial: salta e finito segnano done, Start riparte dal primo passo',
      skipped.done && skipped.step === 4 && skippedBad.done && skippedBad.step === 0 &&
      finishTutorial().done && finishTutorial().step === 0 &&
      !restartTutorial().done && restartTutorial().step === 0 && cleanTutorial(skipped).step === 4,
      [skipped, skippedBad, finishTutorial(), restartTutorial()]);
    const guide = scenarioById('firststeps');
    const gc = new City('regione-test', 30, 1);
    const gStart = gc.startScenario('firststeps');
    check('tutorial: scenario guidato First Steps con goal, rank e presentatore',
      !!guide && !!guide.script && guide.presenter === 'Advisor' && gStart &&
      gc.scenarioRuntime?.goals.length === 2 && gc.scenarioRuntime?.ranks[0].name === 'New Mayor' &&
      gc.scenarioRuntime?.goals.some((g) => g.text.startsWith('Reach 250')),
      [guide?.name, gc.scenarioRuntime]);
    gc.simulate([], []);
    const gDay1 = gc.scenarioRuntime?.timers['main.5'];
    gc.simulate([], []);
    check('tutorial: il dialogo guidato arriva il secondo giorno (evento After)',
      gDay1 === 2 && gc.dialogs.includes('news') && (gc.scenarioRuntime?.dialogText ?? '').startsWith('Welcome, mayor'),
      [gDay1, gc.dialogs, gc.scenarioRuntime?.dialogText]);
    // help: riga della velocità con ? e / (niente ÷)
    const speedRow = CONTROLS.find(([, desc]) => desc === 'Pause · game speed');
    check('help: i controlli della velocità dicono ? e / (non ÷)',
      !!speedRow && speedRow[0].includes('?') && speedRow[0].includes('/') &&
      !CONTROLS.some(([keys, desc]) => keys.includes('÷') || desc.includes('÷')),
      speedRow ?? CONTROLS.map(([keys]) => keys));
    // dialoghi: casino e prigione dicono −2 di approvazione come l'Impact Analysis
    const dh = new City('regione-test', 30, 1);
    dh.funds = 50000;
    const apCasino = dh.impactAnalysis('casino').find((l) => l.metric === 'Approval');
    const apPrison = dh.impactAnalysis('prison').find((l) => l.metric === 'Approval');
    check('dialoghi: casino e prigione dicono −2 di approvazione come l\'Impact Analysis',
      !!apCasino && apCasino.delta === -2 && !!apPrison && apPrison.delta === -2 &&
      /approval drops by 2/i.test(DIALOG_TEXT.casino.body) && /approval drops by 2/i.test(DIALOG_TEXT.prison.body) &&
      /15,000/.test(DIALOG_TEXT.casino.body) && /12,000/.test(DIALOG_TEXT.prison.body) &&
      Object.keys(DIALOG_TEXT).length >= 27,
      [apCasino, apPrison, DIALOG_TEXT.casino.body, DIALOG_TEXT.prison.body]);
    // tool: i testi del pannello usano i numeri del bilancio
    const wireT = toolDetails('wire');
    const pipeT = toolDetails('pipe');
    const zoneT = toolDetails('rL');
    const archT = toolDetails('arco');
    check('tool: i testi del pannello usano i numeri del bilancio (zona 10 §, cavo e tubo 5 §, 10 monumenti)',
      BALANCE.rules.wireCost === 5 && BALANCE.rules.pipeCost === 5 && BALANCE.zones.cost === 10 &&
      BALANCE.rules.maxLandmarks === 10 &&
      wireT.lines.includes(`Cost: ${BALANCE.rules.wireCost} § per tile`) &&
      pipeT.lines.includes(`Cost: ${BALANCE.rules.pipeCost} § per tile`) &&
      zoneT.lines.includes(`Cost: ${BALANCE.zones.cost} § per tile`) &&
      archT.lines.includes(`Landmark: max ${BALANCE.rules.maxLandmarks} per city`) &&
      wireT.lines.some((l) => l.includes('5 §')) && zoneT.lines.some((l) => l.includes('10 §')),
      [wireT, pipeT, zoneT, archT]);
  }
  {
    // Exchange: parametri di ricerca e validazione di scenari, edifici e città
    const q1 = cleanExchangeQuery({ kind: 'scenario', q: '  shared  ', page: 3 });
    const q2 = cleanExchangeQuery({ kind: 'nope', q: 'x'.repeat(80), page: 0 });
    const q3 = cleanExchangeQuery({ q: 'a', page: 9999 });
    check('Exchange: parametri di ricerca e pagina ripuliti',
      q1.kind === 'scenario' && q1.q === 'shared' && q1.page === 3 &&
      q2.kind === null && q2.q.length === EXCHANGE_LIMITS.queryMax && q2.page === 1 &&
      q3.kind === null && q3.page === 500 && isExchangeKind('building') && !isExchangeKind('road') &&
      likePattern('50%_a\\b') === '%50\\%\\_a\\\\b%',
      [q1, q2, q3, likePattern('50%_a\\b')]);
    check('Exchange: pagina oltre l\'ultima riportata all\'ultima pagina',
      clampExchangePage(3, 2) === 2 && clampExchangePage(1, 1) === 1 && clampExchangePage(5, 0) === 1 &&
      clampExchangePage(0, 4) === 1 && clampExchangePage(2, 2) === 2 && clampExchangePage(7, 3) === 3 &&
      clampExchangePage(2, 1.9) === 1,
      [clampExchangePage(3, 2), clampExchangePage(1, 1), clampExchangePage(5, 0), clampExchangePage(0, 4)]);
    const exDef = {
      id: 'custom', name: 'Exchange Script', brief: 'Share the script', goal: 'approval' as const, target: 55,
      months: 24, reward: 6000, medal: 'silver' as const, presenter: 'Advisor', resultsText: 'Shared done.',
      script: validateScenarioScript({
        addGoals: [{ op: 'goalAdd', id: 'ap', text: 'Reach 55 approval', target: 55 }],
        addRanks: [{ op: 'rankAdd', name: 'Sharer', text: 'Shared a scenario' }],
        main: [{ op: 'get', v: 'ap', src: 'approval' }, { op: 'if', cond: { a: { v: 'ap' }, cmp: 'ge', b: 55 }, ops: [{ op: 'goalDone', id: 'ap' }] }],
      }).script,
    };
    const exDefClean = cleanScenarioDef(exDef);
    const exCode = exDefClean.def ? encodeScenarioShare(exDefClean.def) : '';
    const upScenario = await validateExchangeUpload({ kind: 'scenario', name: 'Exchange Script', description: 'A scripted challenge', payload: { code: exCode } });
    const upPlain = await validateExchangeUpload({ kind: 'scenario', name: 'Plain Goal', payload: { code: encodeScenarioShare({ ...exDef, script: undefined, name: 'Plain Goal' }) } });
    const upNoName = await validateExchangeUpload({ kind: 'scenario', name: 'A', payload: { code: exCode } });
    const upBadCode = await validateExchangeUpload({ kind: 'scenario', name: 'Broken', payload: { code: 'M3K1-X-abc' } });
    const upNoCode = await validateExchangeUpload({ kind: 'scenario', name: 'Missing', payload: {} });
    const upBadKind = await validateExchangeUpload({ kind: 'road', name: 'Road', payload: {} });
    const upNull = await validateExchangeUpload(null);
    check('Exchange: scenario caricato con codice M3K1-S2- e riepilogo',
      upScenario.ok && upScenario.item?.kind === 'scenario' && upScenario.item.summary.script === true &&
      (upScenario.item.payload.code ?? '').startsWith('M3K1-S2-') && upScenario.item.payload.code === exCode &&
      upScenario.item.name === 'Exchange Script' && upScenario.item.description === 'A scripted challenge' &&
      (upScenario.item.summary.detail ?? '').includes('reward § 6,000') &&
      upPlain.ok && upPlain.item?.summary.script === false && (upPlain.item?.payload.code ?? '').startsWith('M3K1-S-'),
      [upScenario, upPlain]);
    check('Exchange: caricamenti non validi rifiutati con un messaggio',
      !upNoName.ok && /Name must be/.test(upNoName.message ?? '') &&
      !upBadCode.ok && /share code/i.test(upBadCode.message ?? '') &&
      !upNoCode.ok && /share code/i.test(upNoCode.message ?? '') &&
      !upBadKind.ok && !upNull.ok,
      [upNoName.message, upBadCode.message, upNoCode.message, upBadKind.message, upNull.message]);
    const tower = { name: 'E2E Tower', size: 2, height: 80, color: '#f0e0c0', accent: '#3f7fb0', cost: 2000, upkeep: 40, jobs: 120, power: -30, water: -20, pollution: 0.1, landmark: true };
    const upBuilding = await validateExchangeUpload({ kind: 'building', name: 'E2E Tower', payload: { code: encodeBuildingShare(tower) } });
    const blockTower = { ...tower, name: 'Block Tower', size: 2, color: '#c8c0b0', accent: '#5a6a7a', design: withBlock(emptyDesign(2), { p: 0, r: 0, c: 0, l: 0 }, { m: 0, rot: 1 }) };
    const upBlock = await validateExchangeUpload({ kind: 'building', name: 'Block Tower', payload: { code: encodeBuildingShare(blockTower) } });
    const upTowerBad = await validateExchangeUpload({ kind: 'building', name: 'Tower', payload: { code: 'M3K1-B-%%%' } });
    const upTowerName = await validateExchangeUpload({ kind: 'building', name: 'Bad', payload: { code: encodeBuildingShare({ ...tower, name: 'X' }) } });
    check('Exchange: edificio semplice e a blocchi validati',
      upBuilding.ok && upBuilding.item?.summary.size === 2 && upBuilding.item.summary.cost === 2000 &&
      (upBuilding.item.payload.code ?? '').startsWith('M3K1-B-') && upBuilding.item.summary.detail.includes('2×2') &&
      upBlock.ok && (upBlock.item?.payload.code ?? '').startsWith('M3K1-B2-') &&
      (upBlock.item?.summary.detail.includes('block design') ?? false) &&
      !upTowerBad.ok && !upTowerName.ok,
      [upBuilding, upBlock, upTowerBad.message, upTowerName.message]);
    const exCity = new City('regione-test', 30, 2);
    exCity.funds = 42000;
    exCity.stats.population = 640;
    const share = await buildCityShare(exCity);
    const upCity = await validateExchangeUpload({ kind: 'city', name: 'Shared Town', description: 'My town', payload: share });
    const upCityWrong = await validateExchangeUpload({ kind: 'city', name: 'Shared Town', payload: { ...share, plotW: 2 } });
    const upCityBlob = await validateExchangeUpload({ kind: 'city', name: 'Shared Town', payload: { blob: 'AAAA', state: share.state, plotW: 1, plotH: 1 } });
    const upCityNoState = await validateExchangeUpload({ kind: 'city', name: 'Shared Town', payload: { blob: share.blob, plotW: 1, plotH: 1 } });
    const upCityPlot = await validateExchangeUpload({ kind: 'city', name: 'Shared Town', payload: { ...share, plotW: 0 } });
    check('Exchange: città condivisa con mappa decodificata e lotto combaciante',
      upCity.ok && upCity.item?.kind === 'city' && upCity.item.summary.plotW === 1 && upCity.item.summary.plotH === 1 &&
      upCity.item.summary.population === 640 && upCity.item.summary.year === share.state.year &&
      upCity.item.summary.detail.includes('1×1 sectors') && upCity.item.summary.detail.includes('640 residents') &&
      share.state.funds === 42000 && share.plotW === 1 && share.plotH === 1,
      [upCity, share.state.funds]);
    check('Exchange: città malformate rifiutate (lotto, mappa, stato e dimensione)',
      !upCityWrong.ok && /lot size/i.test(upCityWrong.message ?? '') &&
      !upCityBlob.ok && /map data/i.test(upCityBlob.message ?? '') &&
      !upCityNoState.ok && /state/i.test(upCityNoState.message ?? '') &&
      !upCityPlot.ok && /lot size/i.test(upCityPlot.message ?? ''),
      [upCityWrong.message, upCityBlob.message, upCityNoState.message, upCityPlot.message]);
    const dirtyState = cleanSharedCityState({
      funds: 900, connections: [{ dir: 'E', kind: 'road', neighborX: 1, neighborY: 0, tiles: [{ row: 1, col: 255 }] }],
      contracts: [{ neighborX: 1, neighborY: 0, resource: 'power', mode: 'sell', daysLeft: 30, rate: 1 }],
      deals: { power: 1, water: 1, garbage: -1 }, dealsSince: 12, activeDisaster: { kind: 'disaster_fire', r: 1, c: 1, days: 3 },
    });
    check('Exchange: lo stato importato azzera i legami con i vicini della regione di origine',
      dirtyState.funds === 900 && Array.isArray(dirtyState.connections) && dirtyState.connections.length === 0 &&
      Array.isArray(dirtyState.contracts) && dirtyState.contracts.length === 0 &&
      dirtyState.deals?.power === 0 && dirtyState.deals?.water === 0 && dirtyState.deals?.garbage === 0 &&
      dirtyState.dealsSince === 0 && dirtyState.activeDisaster === null,
      dirtyState);
    const cbClean = cleanCustomBuilding({ ...tower, height: 999, cost: -10, color: 'red', size: 9 });
    check('Exchange: progetto dell\'architetto ripulito (misura, altezza, colore e costo)',
      cbClean.ok && cbClean.value?.size === 3 && cbClean.value?.height === 130 && cbClean.value?.cost === 0 &&
      cbClean.value?.color === '#c8c0b0' && !cleanCustomBuilding({ ...tower, name: 'X' }).ok,
      cbClean);
  }


  // ------------------------------------ specifica visiva (Fase 1 piano grafiche)
  {
    const ladder = ISO.refZoomWidths;
    check('rendering: griglia 2:1, tile 64×32, metà tile 32×16 e zoom 0,5–2,2',
      ISO.ratio === 2 && ISO.tileW === 64 && ISO.tileH === 32 && ISO.halfW === 32 && ISO.halfH === 16 &&
      ISO.tileW === ISO.tileH * ISO.ratio && ISO.halfW === ISO.tileW / 2 && ISO.halfH === ISO.tileH / 2 &&
      ISO.minZoom === 0.5 && ISO.maxZoom === 2.2 && ISO.elevStep === 7 && ISO.elevLevels === 10 &&
      ladder.length === 4 && ladder[0] === 8 && ladder[3] === ISO.tileW &&
      ladder.every((w, i, a) => i === 0 || w === a[i - 1] * 2),
      [ISO, ladder]);
    const base: Rgb = [120, 120, 120];
    check('rendering: luce da sinistra (1,10), ombra a destra (0,78), tetto più chiaro (1,24)',
      faceMul(0) === LIGHT.leftMul && faceMul(1) === LIGHT.rightMul &&
      luminance(faceShade(base, 0)) > luminance(base) && luminance(faceShade(base, 1)) < luminance(base) &&
      luminance(roofShade(base)) > luminance(faceShade(base, 0)) &&
      LIGHT.leftMul * LIGHT.leftFalloff < LIGHT.leftMul &&
      Math.abs(shadeRgb(base, faceMul(0))[0] - 132) < 1e-9 && Math.abs(shadeRgb(base, faceMul(1))[0] - 93.6) < 1e-6,
      [faceShade(base, 0), faceShade(base, 1), roofShade(base)]);
    const [sx, sy] = shadowOffset(10, 2);
    check('rendering: ombra portata trasparente in basso a destra e cornici delle finestre',
      sx === 28 && Math.abs(sy - 4.4) < 1e-9 && SHADOW.scale === 1.04 &&
      alphaOf(SHADOW.color) === 0.26 && alphaOf(LIGHT.windowFrameLight) === 0.55 && alphaOf(LIGHT.windowFrameShade) === 0.55 &&
      alphaOf(LIGHT.windowSill) === 0.35 && alphaOf('rgb(1,2,3)') === 1 &&
      LIGHT.windowFrameInset > 0 && LIGHT.windowFrameInset < 0.3 &&
      LIGHT.windowLitChance > 0.1 && LIGHT.windowLitChance < 0.6 &&
      LIGHT.glassLitChance > 0 && LIGHT.glassLitChance < LIGHT.windowLitChance &&
      LIGHT.glassLeftMul > LIGHT.glassRightMul && LIGHT.roofBands === 4,
      [sx, sy, alphaOf(SHADOW.color), alphaOf(LIGHT.windowFrameLight)]);
    check('rendering: ombra della sagoma (px per px di altezza, tetto, soglia, passate morbide)',
      SHADOW.castColor === 'rgb(8, 18, 32)' && SHADOW.castX > 0 && SHADOW.castY > 0 && SHADOW.castY < SHADOW.castX &&
      SHADOW.castMax > 0 && SHADOW.castMax <= 96 && SHADOW.castMin >= 8 && SHADOW.castMin <= 24 &&
      SHADOW.castAlpha > alphaOf(SHADOW.color) && SHADOW.castAlpha <= 0.4 &&
      SHADOW.castPasses === 3 && SHADOW.castSoft > 0 && SHADOW.castSoft <= 2,
      SHADOW);
    check('rendering: biselli e occlusioni (bordo chiaro a sinistra, scuro a destra, occlusione e rimbalzo)',
      LIGHT.edgeLight > 0.2 && LIGHT.edgeLight <= 0.5 && LIGHT.edgeShade > 0.15 && LIGHT.edgeShade <= 0.5 &&
      LIGHT.aoTop > 0.08 && LIGHT.aoTop < 0.3 && LIGHT.skyRim > 0 && LIGHT.skyRim < 0.3 &&
      LIGHT.groundBounce > 0 && LIGHT.groundBounce < 0.2 && LIGHT.edgeLight > LIGHT.skyRim &&
      LIGHT.edgeShade > LIGHT.skyRim, [LIGHT.edgeLight, LIGHT.edgeShade, LIGHT.aoTop, LIGHT.skyRim, LIGHT.groundBounce]);
    check('rendering: soglie LOD in ordine e preferenze di base allineate',
      LOD.constructionZoom === 0.6 && LOD.boatsZoom === 0.7 && LOD.trafficLightsZoom === 0.75 && LOD.extraPedZoom === 0.8 &&
      LOD.carsDefault === DEFAULT_PREFS.trafficZoom && LOD.pedsDefault === DEFAULT_PREFS.pedZoom &&
      LOD.carsDefault < LOD.constructionZoom && LOD.constructionZoom < LOD.boatsZoom &&
      LOD.boatsZoom <= LOD.trafficLightsZoom && LOD.trafficLightsZoom < LOD.extraPedZoom && LOD.extraPedZoom <= 1,
      [LOD, DEFAULT_PREFS.trafficZoom, DEFAULT_PREFS.pedZoom]);
    check('rendering: palette ancora (asfalto neutro, prato e bosco verdi, acqua blu, roccia e neve chiare)',
      Math.abs(PALETTE.asphalt[1] - PALETTE.asphalt[2]) <= 8 && PALETTE.asphalt[0] < PALETTE.asphalt[2] &&
      luminance(PALETTE.grass) > luminance(PALETTE.forest) &&
      PALETTE.grass[1] > PALETTE.grass[0] && PALETTE.grass[1] > PALETTE.grass[2] &&
      PALETTE.waterDeep[2] > PALETTE.waterDeep[1] && PALETTE.waterDeep[1] > PALETTE.waterDeep[0] &&
      luminance(PALETTE.waterShallow) > luminance(PALETTE.waterMid) && luminance(PALETTE.waterMid) > luminance(PALETTE.waterDeep) &&
      PALETTE.riverShallow[2] > PALETTE.riverDeep[2] &&
      luminance(PALETTE.snow) > luminance(PALETTE.rock) && luminance(PALETTE.rock) > luminance(PALETTE.asphalt) &&
      luminance(PALETTE.sidewalk) > luminance(PALETTE.asphalt) &&
      luminance(PALETTE.sand) > luminance(PALETTE.sandBank) && luminance(PALETTE.dirt) < luminance(PALETTE.sand),
      [PALETTE.asphalt, PALETTE.grass, PALETTE.waterDeep, PALETTE.waterShallow, PALETTE.snow, PALETTE.rock]);
    const sg = seasonGrassRgb([0, 0, 0]);
    const sw = seasonGrassRgb([255, 255, 255]);
    check('rendering: stagioni mescolate al prato (forza 0,34), terra e bosco, colori limitati 0..255',
      MIX.seasonGrass === 0.34 && MIX.forest === 0.72 && MIX.dirt === 0.62 &&
      sg[0] < PALETTE.grass[0] && sw[0] > PALETTE.grass[0] &&
      Math.abs(sg[0] - mixRgb(PALETTE.grass, [0, 0, 0], MIX.seasonGrass)[0]) < 1e-6 &&
      clampRgb([-20, 300, 128.6]).join(',') === '0,255,129' &&
      mixRgb([0, 0, 0], [200, 100, 50], 0.5).join(',') === '100,50,25' &&
      mixRgb([0, 0, 0], [200, 100, 50], 2).join(',') === '200,100,50' &&
      mixRgb([0, 0, 0], [10, 10, 10], -1).join(',') === '0,0,0',
      [sg, sw, clampRgb([-20, 300, 128.6])]);
    check('rendering: dettagli delle case (gronda, colmo, zoccolo, persiane, antenna, abbaino)',
      alphaOf(DETAILS.eaveShadow) === 0.35 && alphaOf(DETAILS.ridgeLight) === 0.22 &&
      DETAILS.foundationMix > 0 && DETAILS.foundationMix < 1 &&
      DETAILS.foundationColor.every((c) => c >= 0 && c <= 255) &&
      DETAILS.shutterMix > 0 && DETAILS.shutterMix < 1 && DETAILS.shutterSlats >= 2 && alphaOf(DETAILS.shutterSlat) === 0.4 &&
      hexToRgb(DETAILS.antennaColor) !== null && hexToRgb(DETAILS.antennaTip) !== null &&
      DETAILS.antennaHeight >= 8 && DETAILS.antennaHeight <= 24 &&
      DETAILS.dormerWidth > 0.1 && DETAILS.dormerWidth < 0.5 && DETAILS.dormerHeight > 0 && DETAILS.dormerHeight < 8 &&
      alphaOf(DETAILS.dormerPane) === 0.85 &&
      luminance(mixRgb(PALETTE.grass, DETAILS.foundationColor, DETAILS.foundationMix)) < luminance(PALETTE.sidewalk),
      DETAILS);
    check('rendering: ingressi e insegne del commercio (pensilina, porta, bordo luminoso, ombra)',
      alphaOf(DETAILS.entranceGlass) === 0.85 && alphaOf(DETAILS.entranceDoor) === 0.82 &&
      alphaOf(DETAILS.entranceShadow) === 0.28 && DETAILS.entranceMix > 0 && DETAILS.entranceMix < 1 &&
      alphaOf(DETAILS.signGlow) === 0.9 && alphaOf(DETAILS.signShadow) === 0.32,
      DETAILS);
    check('rendering: strisce di sicurezza industriali (giallo e scuro, 4 strisce, 2,2 px)',
      hexToRgb(DETAILS.hazardYellow)?.join(',') === '232,194,58' && alphaOf(DETAILS.hazardDark) === 0.9 &&
      DETAILS.hazardStripes === 4 && DETAILS.hazardStripeHeight > 1 && DETAILS.hazardStripeHeight < 4 &&
      luminance(hexToRgb(DETAILS.hazardYellow) ?? [0, 0, 0]) > 120,
      DETAILS);
    check('rendering: marciapiedi e ombra dei ponti (cordolo, giunti dei lastroni, impalcato)',
      alphaOf(DETAILS.kerbLight) === 0.32 && alphaOf(DETAILS.kerbShade) === 0.28 &&
      alphaOf(DETAILS.slabJoint) === 0.22 && DETAILS.slabInset > 0.1 && DETAILS.slabInset < 0.5 &&
      alphaOf(DETAILS.bridgeShadow) === 0.24 && SHADOW.offsetX > 0 && SHADOW.offsetY > 0 &&
      luminance(PALETTE.sidewalk) > luminance(PALETTE.curb),
      DETAILS);
    check('rendering: paesaggio (specie per ambiente, neve sugli abeti, canne e sabbia bagnata)',
      alphaOf(LANDSCAPE.treeShadow) === 0.2 && alphaOf(LANDSCAPE.trunkShade) === 0.42 &&
      alphaOf(LANDSCAPE.snowCap) === 0.92 && alphaOf(LANDSCAPE.snowCapShade) === 0.75 &&
      luminance(LANDSCAPE.oakMid) > luminance(LANDSCAPE.pineDark) &&
      luminance(LANDSCAPE.sequoiaLight) > luminance(LANDSCAPE.sequoiaDark) &&
      luminance(LANDSCAPE.bushLight) > luminance(LANDSCAPE.bushDark) &&
      luminance(LANDSCAPE.palmLeafLight) > luminance(LANDSCAPE.palmLeaf) &&
      LANDSCAPE.pineStep < LANDSCAPE.sequoiaStep && LANDSCAPE.firChance > 0.5 && LANDSCAPE.firChance < 1 &&
      LANDSCAPE.palmChance > LANDSCAPE.firChance && LANDSCAPE.bushChance > LANDSCAPE.palmChance &&
      LANDSCAPE.reedChance > 0.5 && LANDSCAPE.reedChance < 1 && LANDSCAPE.driftChance > 0 && LANDSCAPE.driftChance < 1 &&
      alphaOf(LANDSCAPE.wetSand) === 0.45 && alphaOf(LANDSCAPE.reedTip) === 0.85,
      LANDSCAPE);
    check('rendering: effetti (fumo, fuoco, polvere, scintille, vapore, scia, bandiere)',
      alphaOf(EFFECTS.fireCore) === 0.92 && alphaOf(EFFECTS.spark) === 0.65 &&
      alphaOf(EFFECTS.beacon) === 0.95 && alphaOf(EFFECTS.beaconHalo) === 0.26 &&
      alphaOf(EFFECTS.wake) === 0.42 && alphaOf(EFFECTS.wakeShade) === 0.3 &&
      alphaOf(EFFECTS.flagShade) === 0.35 && alphaOf(EFFECTS.flagPole) === 0.95 &&
      luminance(EFFECTS.smokeLight) > luminance(EFFECTS.smokeShade) &&
      luminance(EFFECTS.fireYellow) > luminance(EFFECTS.fireOrange) &&
      luminance(EFFECTS.fireOrange) > luminance(EFFECTS.fireRed) &&
      EFFECTS.smokeAlpha > 0.2 && EFFECTS.smokeAlpha < 0.8 && EFFECTS.smokePuffs >= 3 &&
      EFFECTS.smokeLift > 0 && EFFECTS.smokeDrift > 0 && EFFECTS.smokeSpread > 0 &&
      EFFECTS.fireTongues === 3 && EFFECTS.fireAlpha >= 0.8 &&
      EFFECTS.dustPuffs >= 3 && EFFECTS.dustAlpha > 0 && EFFECTS.dustAlpha < 0.5 &&
      EFFECTS.steamAlpha > 0 && EFFECTS.steamAlpha < 0.4,
      EFFECTS);
    check('rendering: veicoli e pedoni (vernici, vetri, fari, vestiti, semafori)',
      ACTORS.paints.length === 8 && ACTORS.coats.length === 8 &&
      ACTORS.skins.length === 5 && ACTORS.hairs.length === 5 &&
      alphaOf(ACTORS.glass) === 0.85 && alphaOf(ACTORS.glassVan) === 0.75 && alphaOf(ACTORS.glassTruck) === 0.88 &&
      alphaOf(ACTORS.tyre) === 0.9 && alphaOf(ACTORS.shadow) === 0.32 && alphaOf(ACTORS.cargo) === 0.95 &&
      alphaOf(ACTORS.cargoRib) === 0.6 && alphaOf(ACTORS.rack) === 0.85 &&
      alphaOf(ACTORS.headlight) === 0.9 && alphaOf(ACTORS.taillight) === 0.85 && alphaOf(ACTORS.lightCone) === 0.24 &&
      alphaOf(ACTORS.pedShadow) === 0.35 &&
      ACTORS.bagChance > 0.5 && ACTORS.capChance > ACTORS.bagChance &&
      ACTORS.trafficGlow === 0.3 && ACTORS.trafficLit === 0.98 &&
      luminance(ACTORS.trafficGreen) > luminance(ACTORS.trafficRed) &&
      luminance(ACTORS.trafficAmber) > luminance(ACTORS.trafficRed),
      ACTORS);
    check('rendering: movimento (dissolvenze morbide ai capi delle rotte)',
      MOTION.carFade > 0.05 && MOTION.carFade < 0.3 &&
      MOTION.pedFade >= MOTION.carFade && MOTION.pedFade < 0.4 &&
      MOTION.boatFade > 0.05 && MOTION.boatFade < 0.3 &&
      MOTION.trainFade > MOTION.carFade && MOTION.trainFade < 0.4 &&
      MOTION.fadeCutoff > 0 && MOTION.fadeCutoff < 0.1 &&
      MOTION.fadeCutoff < MOTION.carFade && MOTION.fadeCutoff < MOTION.pedFade &&
      MOTION.fadeCutoff < MOTION.boatFade && MOTION.fadeCutoff < MOTION.trainFade,
      MOTION);
    check('rendering: particelle (tornado, meltdown, rivolta, incendio, fine cantiere)',
      PARTICLES.tornadoDebris >= 6 && PARTICLES.meltSparks >= 4 &&
      PARTICLES.riotParticles >= 6 && PARTICLES.blazeParticles >= 6 && PARTICLES.donePuffs >= 3 &&
      alphaOf(PARTICLES.meltGlow) === 0.35 && alphaOf(PARTICLES.meltCore) === 0.9 &&
      alphaOf(PARTICLES.riotFire) === 0.85 &&
      PARTICLES.doneAlpha > 0 && PARTICLES.doneAlpha < 0.6 &&
      PARTICLES.doneDays >= 1 && PARTICLES.doneDays <= 3 &&
      luminance(PARTICLES.funnelLight) > luminance(PARTICLES.funnelDark) &&
      luminance(PARTICLES.meltSteam) > luminance(PARTICLES.debris),
      PARTICLES);
    check('rendering: feedback di piazzamento (anteprima, etichetta, impronta, errore)',
      alphaOf(FEEDBACK.ghostNeutralFill) === 0.26 && alphaOf(FEEDBACK.ghostNeutralStroke) === 0.92 &&
      alphaOf(FEEDBACK.ghostOkFill) === 0.3 && alphaOf(FEEDBACK.ghostOkStroke) === 0.96 &&
      alphaOf(FEEDBACK.ghostBadFill) === 0.32 && alphaOf(FEEDBACK.ghostBadStroke) === 0.96 &&
      alphaOf(FEEDBACK.labelOkFill) === 0.92 && alphaOf(FEEDBACK.labelBadStroke) === 0.95 &&
      alphaOf(FEEDBACK.footOkFill) === 0.42 && alphaOf(FEEDBACK.footBadFill) === 0.44 &&
      alphaOf(FEEDBACK.outlineOk) === 0.95 && alphaOf(FEEDBACK.errorMark) === 0.95 &&
      FEEDBACK.pulsePeriod > 0.5 && FEEDBACK.pulsePeriod < 2 &&
      FEEDBACK.pulseAmount > 0 && FEEDBACK.pulseAmount < 0.5 &&
      FEEDBACK.marchSpeed > 0 && FEEDBACK.errorMarkSize > 0.1 && FEEDBACK.errorMarkSize < 0.6 &&
      FEEDBACK.labelFontPx > 8 && FEEDBACK.footLabelFontPx > FEEDBACK.labelFontPx,
      FEEDBACK);
    check('rendering: varianti degli edifici (8 stili x 2 pregi x 10 temi = 160)',
      ZONE_VARIANTS === 160 &&
      zoneVariant(0, false, 0) === 0 && zoneVariant(7, false, 0) === 7 &&
      zoneVariant(0, true, 0) === 8 && zoneVariant(3, true, 4) === 75 &&
      zoneVariant(2, false, 9) === 146 && zoneVariant(9, true, 12) === zoneVariant(1, true, 2) &&
      variantStyle(75) === 3 && variantRich(75) === true && variantTheme(75) === 4 &&
      variantStyle(146) === 2 && variantRich(146) === false && variantTheme(146) === 9 &&
      variantStyle(15) === 7 && variantRich(15) === true && variantTheme(15) === 0 &&
      variantTheme(160) === 0 && variantRich(0) === false,
      [ZONE_VARIANTS, zoneVariant(3, true, 4), zoneVariant(2, false, 9)]);
    // il progetto degli edifici di zona resta fisso: seme del tile e livello, non il valore del giorno
    {
      let stable = true, mapped = true, flipUp = 0;
      for (let r = 0; r < 12; r++) for (let c = 0; c < 12; c++) {
        for (const z of ['r', 'c', 'i'] as const) {
          for (const lvl of [1, 2, 3, 4]) {
            const a = zoneLook(z, lvl, r, c);
            const b = zoneLook(z, lvl, r, c);
            if (a.variant !== b.variant || a.farm !== b.farm) stable = false;
            if (a.style !== variantStyle(a.variant) || a.rich !== variantRich(a.variant) || a.theme !== variantTheme(a.variant)) mapped = false;
            if (a.variant < 0 || a.variant >= ZONE_VARIANTS) mapped = false;
            if (a.farm !== zoneFarm(z, lvl, r, c)) mapped = false;
          }
        }
        if (zoneLook('r', 4, r, c).rich && !zoneLook('r', 1, r, c).rich) flipUp++;
      }
      let richLow = 0, richHigh = 0, farmOk = true;
      for (let k = 0; k < 600; k++) {
        if (zoneLook('r', 1, k, k).rich) richLow++;
        if (zoneLook('r', 4, k, k).rich) richHigh++;
        if (zoneFarm('r', 1, k, k) || zoneFarm('i', 3, k, k)) farmOk = false;
      }
      check('rendering: il progetto della zona resta fisso (seme e livello, non il valore del giorno)',
        stable && mapped && farmOk && flipUp > 0 &&
        Math.abs(zoneRichChance(1) - 0.35) < 1e-9 && Math.abs(zoneRichChance(4) - 0.8) < 1e-9 &&
        zoneRichChance(1) < zoneRichChance(2) && zoneRichChance(2) < zoneRichChance(3) && zoneRichChance(3) < zoneRichChance(4) &&
        richHigh > richLow && zoneLook('i', 1, 3, 3).farm === zoneFarm('i', 1, 3, 3),
        [stable, mapped, farmOk, flipUp, richLow, richHigh, zoneRichChance(1), zoneRichChance(4)]);
    }
    check('prestazioni: tetto di memoria delle cache degli sprite (pixel)',
      SPRITE_CACHE_BUDGET.zone > 4 * 1024 * 1024 && SPRITE_CACHE_BUDGET.zone <= 32 * 1024 * 1024 &&
      SPRITE_CACHE_BUDGET.lot > SPRITE_CACHE_BUDGET.zone && SPRITE_CACHE_BUDGET.lot <= 40 * 1024 * 1024 &&
      SPRITE_CACHE_BUDGET.building > 0 && SPRITE_CACHE_BUDGET.building <= 16 * 1024 * 1024 &&
      SPRITE_CACHE_BUDGET.farm > 0 && SPRITE_CACHE_BUDGET.farm <= 4 * 1024 * 1024 &&
      SPRITE_CACHE_BUDGET.design > 0 && SPRITE_CACHE_BUDGET.design <= 12 * 1024 * 1024 &&
      Object.values(SPRITE_CACHE_BUDGET).reduce((a, b) => a + b, 0) <= 80 * 1024 * 1024,
      SPRITE_CACHE_BUDGET);
    check('rendering: budget di grafica (soglia sprite, tetti di pixel)',
      RENDER_BUDGET.spriteMaxZoom > 1 && RENDER_BUDGET.spriteMaxZoom <= 2 &&
      RENDER_BUDGET.groundPx > 0 && RENDER_BUDGET.groundPx <= 16 * 1024 * 1024 &&
      RENDER_BUDGET.roadPx > 0 && RENDER_BUDGET.roadPx <= 12 * 1024 * 1024 &&
      RENDER_BUDGET.actorPx > 0 && RENDER_BUDGET.actorPx <= 6 * 1024 * 1024 &&
      RENDER_BUDGET.waterPx > 0 && RENDER_BUDGET.waterPx <= 4 * 1024 * 1024 &&
      RENDER_BUDGET.totalPx === RENDER_BUDGET.groundPx + RENDER_BUDGET.roadPx + RENDER_BUDGET.actorPx + RENDER_BUDGET.waterPx &&
      RENDER_BUDGET.totalPx <= 32 * 1024 * 1024 &&
      RENDER_BUDGET.sceneCalls >= RENDER_BUDGET.sceneCallsTarget && RENDER_BUDGET.sceneCalls <= 70000 &&
      RENDER_BUDGET.animCalls >= RENDER_BUDGET.animCallsTarget && RENDER_BUDGET.animCalls <= 25000 &&
      RENDER_BUDGET.sceneCallsTarget >= 10000 && RENDER_BUDGET.sceneCallsTarget <= 30000 &&
      RENDER_BUDGET.animCallsTarget >= 2000 && RENDER_BUDGET.animCallsTarget <= 6000,
      RENDER_BUDGET);
    {
      // store condiviso delle cache (spriteStore): LRU, tetto di pixel, info
      const mk = (w: number, h: number) => ({ canvas: { width: w, height: h } as HTMLCanvasElement });
      const sc = pixelCache(8000);
      const a = mk(60, 60), b = mk(60, 60), d = mk(60, 60);
      sc.set('a', a); sc.set('b', b);
      const infoFull = sc.info();
      sc.get('a'); // rinnova a: b diventa il più vecchio
      sc.set('d', d);
      const evictedB = b.canvas.width === 0 && b.canvas.height === 0;
      const keptA = a.canvas.width === 60 && sc.get('a') === a;
      const infoAfter = sc.info();
      sc.clear();
      check('rendering: store delle cache (pixelCache LRU, tetti di pixel, info)',
        infoFull.maxPixels === 8000 && infoFull.size === 2 && infoFull.pixels === 7200 &&
        evictedB && keptA && infoAfter.size === 2 && infoAfter.pixels === 7200 &&
        sc.size() === 0 && sc.pixels() === 0 && sc.maxPixels() === 8000 && a.canvas.width === 0 && d.canvas.width === 0,
        [infoFull, evictedB, keptA, infoAfter]);
    }
    {
      // sprite del terreno e degli alberi: chiave stabile, LOD e tetti di pixel
      const gk = groundSpriteKey('grass', 'rgb(96, 156, 84)', 5, 7);
      check('prestazioni: sprite del terreno (tetto di pixel, LRU, chiave stabile)',
        RENDER_BUDGET.groundPx === 12 * 1024 * 1024 &&
        gk === groundSpriteKey('grass', 'rgb(96, 156, 84)', 5, 7) &&
        gk !== groundSpriteKey('grass', 'rgb(96, 156, 84)', 5, 8) &&
        gk !== groundSpriteKey('grass', 'rgb(120, 170, 100)', 5, 7) &&
        gk !== groundSpriteKey('forest', 'rgb(96, 156, 84)', 5, 7) &&
        groundSpriteKey('water', 'w3', 0, 2, 1, true) !== groundSpriteKey('water', 'w3', 0, 2, 2, true) &&
        groundSpriteKey('water', 'w3', 0, 2, 0, false) !== groundSpriteKey('water', 'w3', 0, 2, 0, true) &&
        groundSpriteKey('sand', 'rgb(224, 206, 160)', 0, 4, 4) !== groundSpriteKey('sand', 'rgb(224, 206, 160)', 0, 4, 2) &&
        groundSpriteKey('grass', 'rgb(96, 156, 84)', 99, 40) === groundSpriteKey('grass', 'rgb(96, 156, 84)', 11, 8),
        [gk, RENDER_BUDGET.groundPx]);
      check('prestazioni: gli alberi usano lo sprite sotto 1,55×',
        groundSpritesFor(0.65) && groundSpritesFor(1) && groundSpritesFor(RENDER_BUDGET.spriteMaxZoom) &&
        !groundSpritesFor(RENDER_BUDGET.spriteMaxZoom + 0.001) &&
        treeSpriteVariant(0) === 0 && treeSpriteVariant(0.999) === 7 && treeSpriteVariant(0.5) === 4 &&
        treeSpriteVariant(-1) === 0 && treeSpriteVariant(3) === 7,
        [groundSpritesFor(RENDER_BUDGET.spriteMaxZoom), groundSpritesFor(RENDER_BUDGET.spriteMaxZoom + 0.001), treeSpriteVariant(0.5)]);
      // sprite delle strade e dei binari: chiave stabile, LOD, fasce di usura e tetto di pixel
      const rk = roadSpriteKey('road', 10, 0, 0);
      check('prestazioni: sprite delle strade (tetto di pixel, LRU, chiave stabile)',
        RENDER_BUDGET.roadPx === 8 * 1024 * 1024 && RENDER_BUDGET.sceneCalls === 30_000 &&
        RENDER_BUDGET.sceneCalls >= RENDER_BUDGET.sceneCallsTarget &&
        rk === roadSpriteKey('road', 10, 0, 0) &&
        rk !== roadSpriteKey('road', 10, 1, 0) &&
        rk !== roadSpriteKey('road', 5, 0, 0) &&
        rk !== roadSpriteKey('avenue', 10, 0, 0) &&
        rk !== roadSpriteKey('street', 10, 0, 0) &&
        rk !== roadSpriteKey('road', 10, 0, 1) &&
        roadSpriteKey('rail', 0, 2, 1) === roadSpriteKey('rail', 10, 2, 1) &&
        roadSpriteKey('rail', 0, 2, 1) !== roadSpriteKey('rail', 5, 2, 1) &&
        roadSpriteKey('road', 99, 9, 9) === roadSpriteKey('road', 3, 3, 3) &&
        roadSpriteKey('road', -1, -2, -3) === roadSpriteKey('road', 15, 0, 0) &&
        roadSpritesFor(0.65) && roadSpritesFor(1) && roadSpritesFor(RENDER_BUDGET.spriteMaxZoom) &&
        !roadSpritesFor(RENDER_BUDGET.spriteMaxZoom + 0.001) && !roadSpritesFor(2.2) &&
        roadWearBucket(1) === 0 && roadWearBucket(ROAD.wearFull) === 0 && roadWearBucket(0.969) === 1 &&
        roadWearBucket(ROAD.wearLight) === 1 && roadWearBucket(0.879) === 2 && roadWearBucket(ROAD.wearHeavy) === 2 &&
        roadWearBucket(0.749) === 3 && roadWearBucket(0.55) === 3 && roadWearBucket(Number.NaN) === 0 &&
        roadSpriteVariant(0) === 0 && roadSpriteVariant(0.26) === 1 && roadSpriteVariant(0.5) === 2 &&
        roadSpriteVariant(0.99) === 3 && roadSpriteVariant(-1) === 0 && roadSpriteVariant(3) === 3 &&
        roadSpriteInfo().maxPixels === RENDER_BUDGET.roadPx && roadSpriteInfo().size === 0 &&
        roadSpriteInfo().pixels === 0,
        [rk, roadWearBucket(0.85), roadSpriteVariant(0.5), roadSpriteInfo()]);
      clearRoadSprites();
      check('rendering: strade avanzate (grana, toppe, crepe, pozzanghere, caditoie)',
        alphaOf(ROAD.grainLight) === 0.06 && alphaOf(ROAD.grainShade) === 0.1 &&
        alphaOf(ROAD.vein) === 0.22 && alphaOf(ROAD.crack) === 0.42 &&
        alphaOf(ROAD.patchLight) === 0.16 && alphaOf(ROAD.patchShade) === 0.3 &&
        alphaOf(ROAD.puddle) === 0.38 && alphaOf(ROAD.puddleRim) === 0.38 && alphaOf(ROAD.puddleGlint) === 0.5 &&
        ROAD.puddleChance > 0 && ROAD.puddleChance < 0.5 &&
        alphaOf(ROAD.pothole) === 0.62 && alphaOf(ROAD.potholeRim) === 0.35 &&
        alphaOf(ROAD.drain) === 0.72 && alphaOf(ROAD.drainSlit) === 0.42 && ROAD.drainChance > 0 && ROAD.drainChance < 1 &&
        alphaOf(ROAD.manholeLight) === 0.45 && alphaOf(ROAD.curbBevel) === 0.18 &&
        alphaOf(ROAD.stopBar) === 0.66 && alphaOf(ROAD.arrow) === 0.6 && alphaOf(ROAD.wornNick) === 0.45 &&
        ROAD.wearFull > ROAD.wearLight && ROAD.wearLight > ROAD.wearHeavy && ROAD.wearHeavy > 0 &&
        ROAD.variants === 4,
        ROAD);
      // sprite degli attori: chiavi stabili, LOD, angoli e direzioni, tetto di pixel
      const ca = actorAngleIndex(Math.atan2(16, 32));
      const ck = carSpriteKey(0, 3, 1, 0);
      check('prestazioni: sprite degli attori (tetto di pixel, LRU, chiave stabile)',
        RENDER_BUDGET.actorPx === 3 * 1024 * 1024 && RENDER_BUDGET.animCalls === 6_000 &&
        RENDER_BUDGET.animCalls >= RENDER_BUDGET.animCallsTarget &&
        actorSpriteLod(0.65) === 0 && actorSpriteLod(1) === 0 && actorSpriteLod(RENDER_BUDGET.spriteMaxZoom) === 0 &&
        actorSpriteLod(RENDER_BUDGET.spriteMaxZoom + 0.001) === 1 && actorSpriteLod(2.2) === 1 &&
        actorSpriteScale(0) === 2 && actorSpriteScale(1) === 3 &&
        ck === carSpriteKey(0, 3, 1, 0) && ck !== carSpriteKey(1, 3, 1, 0) && ck !== carSpriteKey(0, 4, 1, 0) &&
        ck !== carSpriteKey(0, 3, 2, 0) && ck !== carSpriteKey(0, 3, 1, 1) &&
        carSpriteKey(9, 99, 33, 7) === carSpriteKey(1, 3, 1, 1) &&
        pedSpriteKey(0, 1, 2, 0) !== pedSpriteKey(1, 1, 2, 0) && pedSpriteKey(0, 1, 2, 0) !== pedSpriteKey(0, 2, 2, 0) &&
        pedSpriteKey(0, 1, 2, 0) !== pedSpriteKey(0, 1, 3, 0) && pedSpriteKey(0, 1, 2, 0) !== pedSpriteKey(0, 1, 2, 1) &&
        pedSpriteKey(15, 11, 7, 3) === pedSpriteKey(3, 3, 3, 1) &&
        trainSpriteKey(0, 1, 0) !== trainSpriteKey(1, 1, 0) && trainSpriteKey(4, 17, 2) === trainSpriteKey(1, 1, 0) &&
        boatSpriteKey(0, 1, 0, 0) !== boatSpriteKey(0, 1, 1, 0) && boatSpriteKey(0, 1, 0, 0) !== boatSpriteKey(2, 1, 0, 0) &&
        boatSpriteKey(7, 20, 5, 3) === boatSpriteKey(3, 4, 1, 1) &&
        planeSpriteKey(1, 0) !== planeSpriteKey(2, 0) && planeSpriteKey(17, 2) === planeSpriteKey(1, 0) &&
        blimpSpriteKey(1, 0) !== blimpSpriteKey(1, 1) &&
        actorSpriteInfo().maxPixels === RENDER_BUDGET.actorPx && actorSpriteInfo().size === 0 &&
        actorSpriteInfo().pixels === 0,
        [ck, ca, actorSpriteLod(2.2), actorSpriteInfo()]);
      clearActorSprites();
      check('rendering: attori avanzati (angoli, direzioni, passi, mezzi e barche)',
        CAR_ANGLES === 16 && PED_DIRECTIONS === 8 && PED_FRAMES === 4 && PED_COATS === 6 && PED_SKINS === 2 &&
        PED_LOOKS === 12 && TRAIN_TYPES === 3 && BOAT_TYPES === 4 && BOAT_SIZES === 2 &&
        ACTOR_LOD_SCALES[0] === 2 && ACTOR_LOD_SCALES[1] === 3 &&
        actorAngleIndex(0) === 0 && actorAngleIndex(Math.PI / 8) === 1 && actorAngleIndex(-Math.PI / 8) === 15 &&
        actorAngleIndex(Math.PI * 2) === 0 && Math.abs(actorAngleOfIndex(15) - (15 * Math.PI) / 8) < 1e-9 &&
        Math.abs(actorAngleOfIndex(1) - Math.PI / 8) < 1e-9 &&
        pedDirectionIndex(1, 0) === 0 && pedDirectionIndex(0, 1) === 2 && pedDirectionIndex(-1, 0) === 4 &&
        pedDirectionIndex(0, -1) === 6 && pedDirectionIndex(1, 1) === 1 &&
        pedLook(0) === 0 && pedLook(0.999) >= 0 && pedLook(0.999) < PED_LOOKS &&
        pedLook(0.42) >= 0 && pedLook(0.42) < PED_LOOKS && pedLook(Number.NaN) === 0 &&
        pedWalkFrame(1.25, 0.4) === pedWalkFrame(1.25, 0.4) && pedWalkFrame(1.25, 0.4) >= 0 &&
        pedWalkFrame(1.25, 0.4) < PED_FRAMES &&
        pedWalkFrame(0, 0) === 0 && pedWalkFrame(0.25, 0) === 1 &&
        ACTORS.coats.length === 8 && ACTORS.paints.length === 8,
        [CAR_ANGLES, PED_LOOKS, pedLook(0.42), pedLook(0.999), pedWalkFrame(0, 0), pedWalkFrame(0.25, 0)]);
      // dettagli del bake (punto 4): materiali, tetti, tende, accessori e auto ferme
      check('rendering: dettagli del bake (materiali, tetti, tende, accessori, cortili)',
        alphaOf(BAKE.stoneJointLight) === 0.22 && alphaOf(BAKE.stoneJointShade) === 0.28 &&
        alphaOf(BAKE.concreteJoint) === 0.22 && alphaOf(BAKE.concreteTie) === 0.35 && alphaOf(BAKE.concreteStain) === 0.12 &&
        alphaOf(BAKE.metalRibLight) === 0.22 && alphaOf(BAKE.metalRibShade) === 0.28 && alphaOf(BAKE.metalSeam) === 0.35 &&
        alphaOf(BAKE.stuccoStain) === 0.1 && alphaOf(BAKE.stuccoCrack) === 0.28 &&
        alphaOf(BAKE.slateLight) === 0.16 && alphaOf(BAKE.slateShade) === 0.32 &&
        alphaOf(BAKE.copperPatina) === 0.4 && alphaOf(BAKE.copperSeam) === 0.35 &&
        alphaOf(BAKE.gravelLight) === 0.4 && alphaOf(BAKE.gravelShade) === 0.4 &&
        alphaOf(BAKE.membraneSeam) === 0.3 && alphaOf(BAKE.membraneHighlight) === 0.16 &&
        alphaOf(BAKE.curtainLight) === 0.55 && alphaOf(BAKE.curtainShade) === 0.45 &&
        alphaOf(BAKE.doorPanel) === 0.16 && alphaOf(BAKE.doorHandle) === 0.9 &&
        alphaOf(BAKE.hvacShade) === 0.45 && alphaOf(BAKE.hvacLight) === 0.35 &&
        alphaOf(BAKE.ductBand) === 0.4 && BAKE.hvacBody.every((c) => c >= 0 && c <= 255) &&
        BAKE.ductColor.every((c) => c >= 0 && c <= 255) && BAKE.valveWheel.every((c) => c >= 0 && c <= 255) &&
        alphaOf(BAKE.railColor) === 0.75 && alphaOf(BAKE.railLight) === 0.5 &&
        alphaOf(BAKE.balconyBloom) === 0.9 && alphaOf(BAKE.signHalo) === 0.18 &&
        BAKE.flowerBlooms.length === 3 && BAKE.flowerBlooms.every((c) => alphaOf(c) === 0.95) &&
        BAKE.carBody.length === 8 && new Set(BAKE.carBody).size === 8 &&
        BAKE.carBody.every((c) => hexToRgb(c) !== null) && alphaOf(BAKE.carGlass) === 0.7 &&
        alphaOf(BAKE.carShadow) === 0.26 && alphaOf(BAKE.carTyre) === 0.8 && alphaOf(BAKE.contactShadow) === 0.22 &&
        BAKE.hvacChance > 0 && BAKE.hvacChance < 1 && BAKE.plantChance > 0 && BAKE.plantChance < 1 &&
        BAKE.flowerBedChance > 0 && BAKE.flowerBedChance < 1 && BAKE.parkedCarChance > 0 && BAKE.parkedCarChance < 1 &&
        SPRITE_CACHE_BUDGET.lot === 24 * 1024 * 1024 &&
        BAKE.paneSky.length === 3 && BAKE.paneRoom.length === 3 &&
        luminance(BAKE.paneSky) > luminance(BAKE.paneRoom) &&
        alphaOf(BAKE.blind) === 0.92 && alphaOf(BAKE.blindSlat) === 0.32 &&
        BAKE.blindChance > 0.1 && BAKE.blindChance < 0.6 &&
        alphaOf(BAKE.streak) === 0.12 && alphaOf(BAKE.damp) === 0.18 &&
        alphaOf(BAKE.moss) === 0.14 && alphaOf(BAKE.rust) === 0.18 &&
        BAKE.streakChance > 0.2 && BAKE.streakChance < 1 &&
        alphaOf(NIGHT.windowSpill) === 0.16 &&
        luminance(NIGHT.windowLit) > luminance(NIGHT.windowLitCool) &&
        luminance(NIGHT.windowLit) > luminance(NIGHT.windowLitDim) &&
        luminance(NIGHT.windowLitCool) !== luminance(NIGHT.windowLitDim),
        BAKE);
      // acqua animata: frame, chiave stabile, LOD, battigia e tetto di pixel
      const wk = waterSpriteKey('water', 5, 2, 1);
      check('prestazioni: sprite dell\'acqua animata (tetto di pixel, LRU, chiave stabile)',
        RENDER_BUDGET.waterPx === 2 * 1024 * 1024 && WATER_FX.frames === 6 && WATER_FX.variants === 4 &&
        WATER_FX.cycle > 0 && WATER_FX.cycle <= 2 &&
        WATER_FRAMES === 6 && WATER_INNER_VARIANTS === 4 && WATER_SHORE_MASKS === 16 && WATER_SPRITE_FRAMES === 228 &&
        waterSpritesFor(0.65) && waterSpritesFor(1) && waterSpritesFor(RENDER_BUDGET.spriteMaxZoom) &&
        !waterSpritesFor(RENDER_BUDGET.spriteMaxZoom + 0.001) && !waterSpritesFor(2.2) &&
        wk === waterSpriteKey('water', 5, 2, 1) && wk === waterSpriteKey('water', 5, 0, 1) &&
        wk !== waterSpriteKey('water', 6, 2, 1) && wk !== waterSpriteKey('water', 5, 2, 2) &&
        wk !== waterSpriteKey('river', 5, 2, 1) &&
        waterSpriteKey('water', 0, 2, 1) !== waterSpriteKey('water', 0, 0, 1) &&
        waterSpriteKey('water', 0, 2, 1) === waterSpriteKey('water', 0, 2, 1) &&
        waterSpriteKey('river', 99, 9, 9) === waterSpriteKey('river', 3, 0, 3) &&
        waterFrameAt(0, 0) === 0 && waterFrameAt(0, 0.5) === 3 && waterFrameAt(1, 0) === 5 &&
        waterFrameAt(1 / (WATER_FX.cycle * 4), 0) === 1 && waterFrameAt(1 / WATER_FX.cycle, 0) === 0 &&
        waterFrameAt(2.345, 0.37) === waterFrameAt(2.345, 0.37) &&
        Array.from({ length: 20 }, (_, k) => waterFrameAt(k * 0.137, 0.21)).every((f) => f >= 0 && f < 6) &&
        waterVariant(0) === 0 && waterVariant(0.999) === 3 && waterVariant(0.5) === 2 &&
        waterVariant(-1) === 0 && waterVariant(Number.NaN) === 0 &&
        waterSpriteInfo().maxPixels === RENDER_BUDGET.waterPx && waterSpriteInfo().size === 0 &&
        waterSpriteInfo().pixels === 0,
        [wk, waterFrameAt(0, 0.5), waterVariant(0.5), waterSpriteInfo()]);
      clearWaterSprites();
      check('rendering: acqua animata (caustiche, onde, battigia, riflessi e scintillii)',
        WATER_FX.causticAlpha === 0.16 && WATER_FX.waveAlpha === 0.12 &&
        WATER_FX.foamAlpha === 0.62 && WATER_FX.foamShadeAlpha === 0.3 &&
        WATER_FX.glintAlpha === 0.8 && WATER_FX.rippleAlpha === 0.24 &&
        WATER_FX.foamRise > 0 && WATER_FX.foamRise < 0.2 && WATER_FX.waveLen > 0.2 && WATER_FX.waveLen < 0.9 &&
        WATER_FX.waveShift > 0 && WATER_FX.waveShift < 0.5 &&
        WATER_FX.wave.every((c) => c >= 0 && c <= 255) && WATER_FX.riverWave.every((c) => c >= 0 && c <= 255) &&
        WATER_FX.foamLight.every((c) => c >= 0 && c <= 255) && WATER_FX.riverFoamLight.every((c) => c >= 0 && c <= 255) &&
        WATER_FX.wave.join(',') !== WATER_FX.riverWave.join(',') &&
        WATER_FX.foamLight.join(',') !== WATER_FX.riverFoamLight.join(','),
        WATER_FX);
    }
    check('rendering: edifici (mattoni, cornice, parapetto, tetto piano, lotti lastricati)',
      FACADE.courseStep > 1 && FACADE.courseStep < 5 &&
      alphaOf(FACADE.courseLight) === 0.12 && alphaOf(FACADE.courseShade) === 0.16 &&
      alphaOf(FACADE.corniceLight) === 0.34 && alphaOf(FACADE.corniceShade) === 0.36 &&
      FACADE.corniceDrop > 1 && FACADE.corniceDrop < 5 &&
      alphaOf(FACADE.parapetLight) === 0.42 && alphaOf(FACADE.parapetShade) === 0.38 &&
      alphaOf(FACADE.tarLight) === 0.42 && alphaOf(FACADE.tarShade) === 0.5 &&
      alphaOf(FACADE.skylightGlass) === 0.9 && alphaOf(FACADE.skylightFrame) === 0.9 &&
      alphaOf(FACADE.paneDivide) === 0.5 && alphaOf(FACADE.paneReflect) === 0.26 &&
      FACADE.paneDark > 0.5 && FACADE.paneDark < 1 &&
      alphaOf(FACADE.kerbLight) === 0.34 && alphaOf(FACADE.kerbShade) === 0.42 &&
      FACADE.apronInset > FACADE.innerInset && FACADE.innerInset > 0.6 && FACADE.innerInset < 0.95 &&
      alphaOf(FACADE.ventShade) === 0.42 && alphaOf(FACADE.tarShade) === 0.5 &&
      alphaOf(FACADE.pathColor) === 0.95 &&
      FACADE.fence.every((c) => c >= 0 && c <= 255) && luminance(FACADE.fence) > luminance(FACADE.fenceShade) &&
      alphaOf(FACADE.iron) === 0.85 && alphaOf(FACADE.ironLight) === 0.8 &&
      luminance(FACADE.tankWood) > luminance(FACADE.tankRoof) &&
      alphaOf(FACADE.porchStep) === 0.95 && alphaOf(FACADE.neonFrame) === 0.9,
      FACADE);
    check('rendering: dettagli fini (pluviali, fioriere, capanni, stendini e orti)',
      alphaOf(FACADE.pipeShade) === 0.85 && alphaOf(FACADE.pipeLight) === 0.55 && alphaOf(FACADE.pipeBracket) === 0.7 &&
      luminance(FACADE.planterWood) > luminance(FACADE.planterShade) &&
      luminance(FACADE.planterLeaf) > luminance(FACADE.planterWood) &&
      FACADE.planterBlooms.length >= 2 && FACADE.planterBlooms.every((b) => alphaOf(b) === 0.95) &&
      new Set(FACADE.planterBlooms).size === FACADE.planterBlooms.length &&
      FACADE.clothes.length >= 3 && FACADE.clothes.every((c) => alphaOf(c) === 0.92) &&
      new Set(FACADE.clothes).size === FACADE.clothes.length &&
      alphaOf(FACADE.clothesPole) === 0.9 && alphaOf(FACADE.clothesLine) === 0.75 &&
      luminance(FACADE.shedWall) > luminance(FACADE.shedShade) &&
      luminance(FACADE.veggieRow) > luminance(FACADE.veggieSoil),
      FACADE);
    check('rendering: medie di riferimento leggibili e distinte dagli ancoraggi nostri',
      hexToRgb(REFERENCE_AVERAGES.asphalt)?.join(',') === '119,118,114' &&
      hexToRgb(REFERENCE_AVERAGES.grass)?.join(',') === '114,153,85' &&
      hexToRgb(REFERENCE_AVERAGES.water)?.join(',') === '8,149,169' &&
      hexToRgb(REFERENCE_AVERAGES.roofs)?.[0] === 127 && hexToRgb(REFERENCE_AVERAGES.facades)?.[0] === 112 &&
      hexToRgb('#abc') === null && hexToRgb('nope') === null && hexToRgb(' #777672 ')?.join(',') === '119,118,114' &&
      luminance(hexToRgb(REFERENCE_AVERAGES.asphalt) ?? [0, 0, 0]) > luminance(PALETTE.asphalt) &&
      luminance(hexToRgb(REFERENCE_AVERAGES.grass) ?? [0, 0, 0]) > luminance(PALETTE.forest),
      REFERENCE_AVERAGES);
  }

  // Fase 4 (opzionale): loader locale di asset — chiavi logiche, manifest e registro
  {
    check('loader locale: chiavi logiche di zona, edificio, fattoria e lotto',
      zoneOverrideKey('r', 1, 0) === 'zone.r.1.0' && zoneOverrideKey('c', 9, 17) === 'zone.c.4.1' &&
      buildingOverrideKey('coal', 2) === 'building.coal.2' && buildingOverrideKey('water', 9) === 'building.water.4' &&
      farmOverrideKey(1, 5) === 'farm.1.1' && lotOverrideKey('r', 2, 2, 3, 2) === 'lot.r.2.2x3.2' &&
      lotOverrideKey('r', 2, 2, 3, 18) === 'lot.r.2.2x3.2' &&
      isOverrideKey('zone.i.4.15') && isOverrideKey('building.police.1') && isOverrideKey('lot.c.3.4x2.0') &&
      isOverrideKey('farm.2.3') &&
      !isOverrideKey('zone.x.1.0') && !isOverrideKey('zone.r.5.0') && !isOverrideKey('zone.r.1.16') &&
      !isOverrideKey('building.coal.5') && !isOverrideKey('lot.r.2.5x2.0') && !isOverrideKey('farm.3.0') &&
      !isOverrideKey('building.BadKey.1') && !isOverrideKey('residential.low.1') && !isOverrideKey(''),
      [zoneOverrideKey('r', 1, 0), buildingOverrideKey('coal', 2), farmOverrideKey(1, 0), lotOverrideKey('r', 2, 2, 3, 16)]);
    check('loader locale: nomi di file sicuri e manifest ripulito',
      safeOverrideFileName('zone.r.1.0.png') === 'zone.r.1.0.png' &&
      safeOverrideFileName('C:\\my art\\building.coal.2.png') === 'building.coal.2.png' &&
      safeOverrideFileName('../secret.png') === 'secret.png' &&
      safeOverrideFileName('notapng.jpg') === null && safeOverrideFileName('a..b.png') === null &&
      safeOverrideFileName('') === null && safeOverrideFileName(42) === null &&
      overrideKeyFromFileName('zone.r.1.0.PNG') === 'zone.r.1.0' &&
      overrideKeyFromFileName('house.png') === null &&
      Object.keys(cleanOverrideManifest({ 'zone.r.1.0': 'my house.png', 'bad.key': 'x.png', 'building.coal.2': '../evil.png' })).join(',') === 'zone.r.1.0,building.coal.2' &&
      Object.keys(cleanOverrideManifest({ 'farm.1.0': 'a.gif' })).length === 0 &&
      cleanOverrideManifest({ 'farm.1.0': 'a.gif', 'farm.1.1': 'ok.png' })['farm.1.1'] === 'ok.png' &&
      Object.keys(cleanOverrideManifest(['zone.r.1.0.png', 'bad.png', 'building.park.1.png'])).join(',') === 'zone.r.1.0,building.park.1' &&
      Object.keys(cleanOverrideManifest({ 'building.a.1': 'x.png', 'building.b.1': 'y.png' }, 1)).length === 1 &&
      Object.keys(cleanOverrideManifest('nope')).length === 0,
      cleanOverrideManifest({ 'zone.r.1.0': 'my house.png' }));
    const fake = (w: number, h: number) => ({ source: {} as CanvasImageSource, width: w, height: h });
    check('loader locale: registro degli override, sostituzione e svuotamento',
      setOverride('zone.r.1.0', fake(64, 48)) && overrideCount() === 1 &&
      getOverride('zone.r.1.0')?.width === 64 && getOverride('zone.c.1.0') === null &&
      setOverride('bad.key', fake(10, 10)) === false &&
      setOverride('zone.c.1.0', fake(32, 32)) && overrideCount() === 2 &&
      setOverride('zone.r.1.0', fake(80, 60)) && overrideCount() === 2 && getOverride('zone.r.1.0')?.height === 60 &&
      setOverride('zone.c.1.0', null) === true && overrideCount() === 1,
      [overrideCount()]);
    clearOverrides();
    let full = true;
    for (let k = 0; k < ASSET_OVERRIDE_LIMITS.maxEntries; k++) {
      if (!setOverride(`building.b${k}.1`, fake(8, 8))) full = false;
    }
    check('loader locale: il registro si ferma al tetto massimo',
      full && overrideCount() === ASSET_OVERRIDE_LIMITS.maxEntries &&
      setOverride('building.extra.1', fake(8, 8)) === false &&
      setOverride('building.b0.1', fake(9, 9)) === true,
      [overrideCount()]);
    clearOverrides();
    check('loader locale: ammesso solo in sviluppo o su localhost, mai sul sito pubblicato',
      overrideAllowed({ nodeEnv: 'development', host: 'lolledsimcity.vercel.app' }) === true &&
      overrideAllowed({ nodeEnv: 'production', host: 'localhost' }) === true &&
      overrideAllowed({ nodeEnv: 'production', host: '127.0.0.1' }) === true &&
      overrideAllowed({ nodeEnv: 'production', host: 'app.localhost' }) === true &&
      overrideAllowed({ nodeEnv: 'production', host: 'lolledsimcity.vercel.app' }) === false &&
      overrideAllowed({}) === true && overrideCount() === 0,
      [overrideAllowed({ nodeEnv: 'production', host: 'lolledsimcity.vercel.app' })]);
    check('loader locale: preferenza spenta di riserva',
      DEFAULT_PREFS.assetOverrides === false && cleanPrefs({}).assetOverrides === false &&
      cleanPrefs({ assetOverrides: true }).assetOverrides === true &&
      cleanPrefs({ assetOverrides: 'yes' }).assetOverrides === false,
      cleanPrefs({ assetOverrides: true }));
  }

  // Grafica avanzata, punto 6: qualità adattiva, luce e atmosfera
  {
    // preferenze: Graphics quality (auto/high/performance) e ciclo giorno/notte spento di default
    check('qualità: Graphics quality e ciclo giorno/notte nelle preferenze',
      DEFAULT_PREFS.graphics === 'auto' && DEFAULT_PREFS.dayNight === false &&
      cleanPrefs({ graphics: 'high' }).graphics === 'high' &&
      cleanPrefs({ graphics: 'performance' }).graphics === 'performance' &&
      cleanPrefs({ graphics: 'ultra' }).graphics === 'auto' &&
      cleanPrefs({ dayNight: true }).dayNight === true &&
      cleanPrefs({ dayNight: 'sì' }).dayNight === false, cleanPrefs({ graphics: 'ultra', dayNight: 'sì' }));
    check('qualità: tre livelli, soglie, isteresi e accessori extra',
      RENDER_QUALITY.full === 0 && RENDER_QUALITY.standard === 1 && RENDER_QUALITY.essential === 2 &&
      RENDER_QUALITY.levels === 3 &&
      RENDER_QUALITY.slowMs === 6 && RENDER_QUALITY.fastMs === 3 && RENDER_QUALITY.fastMs < RENDER_QUALITY.slowMs &&
      RENDER_QUALITY.hold === 6 && RENDER_QUALITY.smooth === 0.8 &&
      RENDER_QUALITY.extraZoom === 0.75 && RENDER_QUALITY.lampChance === 0.8 &&
      RENDER_QUALITY.lampChance > 0 && RENDER_QUALITY.lampChance < 1,
      RENDER_QUALITY);
    // modalità: high fissa il livello 0, performance il livello 2, auto lascia il livello corrente
    resetQuality();
    const start = qualityInfo();
    setQualityMode('high');
    const high = qualityInfo();
    setQualityMode('performance');
    const perf = qualityInfo();
    setQualityMode('high');
    noteFrameMs(40); noteFrameMs(40); noteFrameMs(40); noteFrameMs(40); noteFrameMs(40); noteFrameMs(40);
    const highHold = qualityInfo();
    setQualityMode('performance');
    for (let k = 0; k < 20; k++) noteFrameMs(0.5);
    const perfHold = qualityInfo();
    setQualityMode('auto');
    const autoKeeps = qualityInfo();
    check('qualità: modalità high, performance e auto',
      start.level === 1 && start.mode === 'auto' &&
      high.level === 0 && high.mode === 'high' && perf.level === 2 && perf.mode === 'performance' &&
      highHold.level === 0 && highHold.mode === 'high' && highHold.costMs > RENDER_QUALITY.slowMs &&
      perfHold.level === 2 && perfHold.mode === 'performance' && perfHold.costMs < RENDER_QUALITY.fastMs &&
      autoKeeps.level === 2 && autoKeeps.mode === 'auto' &&
      qualityModeOf('high') === 'high' && qualityModeOf('performance') === 'performance' &&
      qualityModeOf('boh') === 'auto' && qualityModeOf(undefined) === 'auto' &&
      qualityLevel() === 2,
      [start, high, perf, highHold, perfHold, autoKeeps]);
    // auto: 6 frame lenti salgono di livello (fino a 2), 6 frame veloci scendono (fino a 0)
    resetQuality();
    for (let k = 0; k < 5; k++) noteFrameMs(20);
    const slow5 = qualityInfo();
    noteFrameMs(20);
    const slow6 = qualityInfo();
    // una media tra fastMs e slowMs azzera i contatori senza cambiare livello
    for (let k = 0; k < 25; k++) noteFrameMs(5);
    const mid = qualityInfo();
    for (let k = 0; k < 10; k++) noteFrameMs(1);
    const fastDown = qualityInfo();
    resetQuality();
    for (let k = 0; k < 5; k++) noteFrameMs(1);
    const fast5 = qualityInfo();
    noteFrameMs(1);
    const fast6 = qualityInfo();
    check('qualità: isteresi di 6 frame lenti o veloci',
      slow5.level === 1 && slow5.slow === 5 && slow6.level === 2 &&
      mid.level === 2 && mid.slow === 0 && mid.fast === 0 &&
      mid.costMs > RENDER_QUALITY.fastMs && mid.costMs < RENDER_QUALITY.slowMs &&
      fastDown.level === 1 && fast5.level === 1 && fast5.fast === 5 && fast6.level === 0,
      [slow5, slow6, mid, fastDown, fast5, fast6]);
    // una lettura rotta non muove il livello né la media
    resetQuality();
    noteFrameMs(NaN); noteFrameMs(0); noteFrameMs(-5);
    check('qualità: misure rotte ignorate e reset allo standard',
      qualityInfo().level === 1 && qualityInfo().mode === 'auto' && qualityInfo().costMs === 0 &&
      qualityLevel() === 1, qualityInfo());
    resetQuality();
    // giorno/notte: grado di buio dall'ora e soglia degli sprite notturni
    check('notte: grado di buio dall\'ora e soglia finestre accese',
      nightFactor(12) === 0 && nightFactor(17) === 0 && nightFactor(7) === 0 &&
      nightFactor(18) === 0 && nightFactor(19) === 0.5 && nightFactor(20) === 1 &&
      nightFactor(23) === 1 && nightFactor(0) === 1 && nightFactor(4) === 1 && nightFactor(5) === 1 &&
      nightFactor(6) === 0.5 && nightFactor(7) === 0 &&
      nightFactor(30) === nightFactor(6) && nightFactor(-1) === nightFactor(23) &&
      nightFactor(NaN) === 0 &&
      nightSpritesOn(0.5) && nightSpritesOn(NIGHT.nightSwitch + 0.01) &&
      !nightSpritesOn(NIGHT.nightSwitch) && !nightSpritesOn(0),
      [nightFactor(19), nightFactor(6), NIGHT.nightSwitch]);
    check('notte: velatura e colori delle finestre accese',
      NIGHT.nightSwitch === 0.35 && NIGHT.veilAlpha === 0.42 && NIGHT.veilMidMul === 0.55 &&
      NIGHT.veilAlpha > 0 && NIGHT.veilAlpha < 1 &&
      NIGHT.veilTop.every((c) => c >= 0 && c <= 255) &&
      NIGHT.veilMid.every((c) => c >= 0 && c <= 255) &&
      NIGHT.veilBottom.every((c) => c >= 0 && c <= 255) &&
      NIGHT.veilTop.join(',') !== NIGHT.veilBottom.join(',') &&
      NIGHT.windowLitChance === 0.78 && NIGHT.windowLitChance > LIGHT.windowLitChance &&
      NIGHT.glassLitChance === 0.46 && NIGHT.glassLitChance > LIGHT.glassLitChance &&
      NIGHT.glassLitLeft !== String(LIGHT.glassLitLeft) && NIGHT.glassLitRight !== String(LIGHT.glassLitRight) &&
      NIGHT.windowLit.every((c) => c >= 0 && c <= 255) &&
      NIGHT.lampPole.every((c) => c >= 0 && c <= 255) &&
      NIGHT.lampGlow.every((c) => c >= 0 && c <= 255) &&
      NIGHT.lampLight.every((c) => c >= 0 && c <= 255) &&
      NIGHT.lampGlowAlpha > 0 && NIGHT.lampGlowAlpha < 1 &&
      NIGHT.lampLightAlpha > 0 && NIGHT.lampLightAlpha < 1 &&
      NIGHT.lampHeight > 0 && NIGHT.lampRadius > 0,
      NIGHT);
  }

  // punto 7 gameplay (terza tornata): scenari senza vittorie al primo giorno
  {
    // banco degli scenari: nessuno vinto o perso al primo giorno con le città di partenza
    const day1bad: string[] = [];
    for (const sc of SCENARIOS) {
      for (const st of ['hamlet', 'grid', 'station'] as const) {
        const c = new City('regione-test', 21, 20);
        c.applyStarterTown(st);
        c.startScenario(sc.id);
        c.simulate([], []); c.settleDay();
        if (c.scenario?.status !== 'active') day1bad.push(`${sc.id}/${st}:${c.scenario?.status}`);
      }
    }
    const addGoalsOf = (id: string) => (scenarioById(id)?.script?.addGoals ?? []).filter((o) => o.op === 'goalAdd');
    check('scenari: nessuno è vinto o perso il primo giorno (banco delle città di partenza)',
      day1bad.length === 0 && SCENARIOS.length === 17 &&
      scenarioById('landrush')?.target === 95 && scenarioById('scholars')?.target === 85 &&
      scenarioById('greenhorizon')?.target === 65 && scenarioById('charming')?.target === 70 &&
      addGoalsOf('floodalert').length === 2 &&
      addGoalsOf('greenhorizon').some((o) => o.op === 'goalAdd' && o.text.includes('65')),
      [day1bad.slice(0, 8), SCENARIOS.length]);

    // si vincono giocando: Land Rush, City of Scholars, Green Horizon e Flood Alert
    const placeAt = (c: City, key: Exclude<BuildingKey, ZoneType>, ring: number, a: number): boolean => {
      const bs = [...c.buildings.values()];
      const ar = Math.round(bs.reduce((sum, b) => sum + Math.floor(b.o / MAP_W), 0) / bs.length);
      const ac = Math.round(bs.reduce((sum, b) => sum + (b.o % MAP_W), 0) / bs.length);
      const row = ar + Math.round(Math.sin((a / 12) * Math.PI * 2) * ring);
      const col = ac + Math.round(Math.cos((a / 12) * Math.PI * 2) * ring);
      return c.apply([{ type: 'build', key, row, col }]).changed;
    };
    const placeRing = (c: City, key: Exclude<BuildingKey, ZoneType>, n: number, ring: number): number => {
      let done = 0;
      for (let r = ring; r < ring + 24 && done < n; r += 3) {
        for (let a = 0; a < 12 && done < n; a++) if (placeAt(c, key, r, a)) done++;
      }
      return done;
    };
    const play = (id: string, setup: (c: City) => void): { d1: string; status: string; day: number } => {
      const c = new City('regione-test', 21, 21);
      c.applyStarterTown('grid');
      c.funds = 1000000;
      c.startScenario(id);
      c.simulate([], []); c.settleDay();
      const d1 = c.scenario?.status ?? 'none';
      setup(c);
      let day = 1;
      for (let d = 1; d < 260 && c.scenario?.status === 'active'; d++) {
        c.simulate([], []); c.settleDay(); day = d + 1;
        for (const dlg of [...c.dialogs]) if (!dlg.startsWith('scenario_')) c.resolveDialog(dlg, true);
      }
      return { d1, status: c.scenario?.status ?? 'none', day };
    };
    const lr = play('landrush', (c) => {
      placeRing(c, 'park', 4, 16); placeRing(c, 'plaza', 1, 20); placeRing(c, 'incinerator', 1, 24);
      c.knobs[0] = 30; c.knobs[1] = 30; c.knobs[2] = 30;
    });
    const sch7 = play('scholars', (c) => { placeRing(c, 'library', 1, 16); });
    const gh = play('greenhorizon', (c) => { placeRing(c, 'park', 3, 16); placeRing(c, 'museum', 1, 22); });
    const fa = play('floodalert', (c) => {
      placeRing(c, 'park', 4, 16); placeRing(c, 'plaza', 1, 22); placeRing(c, 'cathedral', 1, 26);
      placeRing(c, 'museum', 1, 30); placeRing(c, 'tv_tower', 1, 26); placeRing(c, 'ferris', 1, 30); placeRing(c, 'pyramid', 1, 34);
      placeRing(c, 'library', 1, 18); placeRing(c, 'college', 1, 22); placeRing(c, 'university', 1, 26);
      placeRing(c, 'hospital', 1, 18); placeRing(c, 'police', 2, 22); placeRing(c, 'fire', 1, 24); placeRing(c, 'jail', 1, 26);
      placeRing(c, 'incinerator', 3, 22); placeRing(c, 'recycling', 1, 26); placeRing(c, 'wte', 1, 30);
      placeRing(c, 'subway', 2, 22); placeRing(c, 'busstop', 3, 22);
      c.knobs[0] = 30; c.knobs[1] = 30; c.knobs[2] = 30; c.knobs[4] = 100; c.knobs[5] = 100;
      c.knobs[6] = 100; c.knobs[7] = 100; c.knobs[8] = 100;
    });
    check('scenari: Land Rush, City of Scholars, Green Horizon e Flood Alert non si vincono al giorno 1 e sì giocando',
      lr.d1 === 'active' && lr.status === 'won' && sch7.d1 === 'active' && sch7.status === 'won' &&
      gh.d1 === 'active' && gh.status === 'won' && fa.d1 === 'active' && fa.status === 'won' &&
      fa.day >= 92 && fa.day <= 95,
      [lr, sch7, gh, fa]);
  }

  // punto 8 gameplay (terza tornata): costo annuo delle ordinanze nell'anno di gioco
  {
    const waste = BALANCE.finance.ordinances[18];
    const tourism = BALANCE.finance.ordinances[19];
    check('ordinanze: costo annuo = giornaliero × 48 giorni di gioco',
      GAME_DAYS_PER_YEAR === 48 && GAME_DAYS_PER_YEAR === 12 * DAYS_PER_MONTH &&
      !!waste && !!tourism && waste.cost === 28 && tourism.cost === 35 && tourism.income === 15 &&
      ordinanceYearly(waste.cost, 100) === 1344 && ordinanceYearly(waste.cost, 50) === 672 &&
      ordinanceYearly(waste.cost, 0) === 0 && ordinanceYearly(tourism.income, 100) === 720 &&
      ordinanceYearly(tourism.cost, 100) === 1680 && ordinanceYearly(0, 100) === 0 &&
      ordinanceYearly(waste.cost, 100) !== Math.round(waste.cost * 365),
      [GAME_DAYS_PER_YEAR, ordinanceYearly(waste.cost, 100), ordinanceYearly(tourism.income, 100)]);
  }

  // punto 9 gameplay (terza tornata): piccole correzioni e testi
  {
    // fermata bus: capacita 150 nel catalogo, come nella formula del traffico
    const bsCap = BALANCE.buildings.busstop.capacity;
    const btCap = buildingType('busstop').capacity;
    check('fermata bus: capacità 150 nel catalogo e nella formula del traffico',
      bsCap === 150 && BALANCE.transit.busCapacity === 150 && btCap === 150 && bsCap === BALANCE.transit.busCapacity,
      [bsCap, BALANCE.transit.busCapacity, btCap]);

    // tutorial: raggi della centrale (96) e della torre dell'acqua (40)
    const pwStep = tutorialStep(4), wtStep = tutorialStep(6);
    check('tutorial: la centrale copre 96 tile, la torre dell\'acqua 40 e linee e tubi vanno oltre il raggio',
      pwStep.id === 'power' && pwStep.text.includes('96 tiles') && pwStep.text.includes('Power lines') &&
      wtStep.id === 'water' && wtStep.text.includes('40 tiles') && wtStep.text.includes('pipes') &&
      wtStep.text.includes('medium and high density') &&
      BALANCE.buildings.coal.radius === 96 && BALANCE.buildings.water.radius === 40,
      [pwStep.text, wtStep.text]);

    // advisor: l'avviso di aliquota alta entra in coda una sola volta
    const ac = new City('regione-test', 0, 0);
    ac.funds = 1000000;
    buildCity(ac);
    ac.knobs[0] = 90;
    let sawAdvice = false;
    for (let d = 0; d < 460; d++) {
      ac.simulate([], []);
      if (ac.dialogs.includes('advice')) sawAdvice = true;
      for (const dlg of [...ac.dialogs]) if (dlg !== 'advice') ac.resolveDialog(dlg, false);
    }
    const adviceCount = ac.dialogs.filter((d) => d === 'advice').length;
    check('advisor: l\'avviso di aliquota alta entra in coda una sola volta (460 giorni al 90%)',
      sawAdvice && adviceCount === 1 && ac.generated === 460 && ac.stats.population > 0,
      [adviceCount, ac.dialogs, ac.generated, ac.stats.population]);

    // ponte di un tile: l'impalcato guarda anche la riva sotto
    const dc = new City('regione-test', 9, 10);
    dc.funds = 100000;
    const DB = findBuildable(dc, 16, 24);
    const dr = DB.r + 8, dcol = DB.c + 3;
    for (let dy = -1; dy <= 2; dy++) for (let dx = 0; dx <= 11; dx++) {
      const j = (dr + dy) * MAP_W + dcol + dx;
      dc.terrain.tiles[j] = T.GRASS;
      dc.terrain.height[j] = 0.2;
    }
    const bridgeIdx = dr * MAP_W + dcol + 5;
    dc.terrain.tiles[bridgeIdx] = T.WATER;
    dc.terrain.height[bridgeIdx] = 0;
    const underIdx = (dr + 1) * MAP_W + dcol + 5;
    dc.terrain.height[underIdx] = 0.5;
    dc.rebuild();
    const sideOps: Op[] = [{ type: 'road', row: dr + 1, col: dcol + 5 }];
    for (const dx of [0, 1, 2, 3, 4, 6, 7, 8, 9, 10]) sideOps.push({ type: 'road', row: dr, col: dcol + dx });
    const landRoads = dc.apply(sideOps);
    // ponte di un solo tile (posato dove prima c'era un varco d'acqua)
    dc.types[bridgeIdx] = CODE.road;
    dc.rebuild();
    const deckTile = dc.roadStep(dr, dcol + 5);
    const sideBanks = [dc.roadStep(dr, dcol + 4), dc.roadStep(dr, dcol + 6)];
    const underBank = dc.roadStep(dr + 1, dcol + 5);
    check('ponti: l\'impalcato di un ponte di un tile segue anche la riva sotto',
      landRoads.changed && dc.terrain.tiles[bridgeIdx] === T.WATER && dc.types[bridgeIdx] === CODE.road &&
      underBank > Math.max(sideBanks[0], sideBanks[1]) && deckTile === underBank && deckTile === 3,
      [deckTile, underBank, sideBanks, landRoads]);

    // emptyLand: resta pari ai tile liberi (zona ed edificio prendono il tile)
    const el = new City('regione-test', 9, 10);
    el.funds = 100000;
    const EB = findBuildable(el, 16, 20);
    const er = EB.r + 8, ec0 = EB.c + 5;
    const freeOk = (c: City) => {
      const free: number[] = [];
      for (let i = 0; i < TILE; i++) {
        if (c.types[i] !== 0) continue;
        const t = c.terrain.tiles[i];
        if (t !== T.WATER && t !== T.RIVER && t !== T.ROCK) free.push(i);
      }
      if (free.length !== c.emptyLand.length) return false;
      const got = new Set(c.emptyLand);
      return free.every((i) => got.has(i));
    };
    const el0 = freeOk(el);
    const elRoad = el.apply([{ type: 'road', row: er, col: ec0 }, { type: 'road', row: er, col: ec0 + 1 }, { type: 'road', row: er, col: ec0 + 2 }]);
    const elZone = el.apply([{ type: 'zone', zone: 'r', row: er - 1, col: ec0 }, { type: 'zone', zone: 'r', row: er - 1, col: ec0 + 1 }]);
    const zi = (er - 1) * MAP_W + ec0;
    const zoneGone = !el.emptyLand.includes(zi);
    const elBld = el.apply([{ type: 'build', key: 'park', row: er + 1, col: ec0 }]);
    const bi = (er + 1) * MAP_W + ec0;
    const bldGone = !el.emptyLand.includes(bi);
    const elPond = el.apply([{ type: 'pond', row: er + 2, col: ec0 + 4 }]);
    const pi = (er + 2) * MAP_W + ec0 + 4;
    const pondGone = !el.emptyLand.includes(pi);
    const elMid = freeOk(el);
    const elDezone = el.apply([{ type: 'dezone', row: er - 1, col: ec0 }]);
    const zoneBack = el.emptyLand.includes(zi);
    const elDrain = el.apply([{ type: 'bulldoze', row: er + 2, col: ec0 + 4 }]);
    const pondBack = el.emptyLand.includes(pi);
    const elEnd = freeOk(el);
    check('zone: l\'elenco del terreno libero resta pari ai tile liberi (zona ed edificio tolgono il tile)',
      el0 && elRoad.changed && elZone.changed && zoneGone && elBld.changed && bldGone &&
      elPond.changed && pondGone && elMid && elDezone.changed && zoneBack && elDrain.changed && pondBack && elEnd,
      [el0, elRoad, elZone, zoneGone, elBld, bldGone, elPond, pondGone, elMid, elDezone, zoneBack, elDrain, pondBack, elEnd]);
  }

  // Volumi in isometria (piano grafica edifici 2): luce dal sole, materiali, scale e tetti
  {
    // sole: faccia a +y (sinistra) più chiara della +x (destra), tetto più chiaro di tutte
    const lx = sunMul(1, 0, 0), ly = sunMul(0, 1, 0), lz = sunMul(0, 0, 1);
    const under = sunMul(0, 0, -1);
    const diag = sunMul(-0.32, 0.52, 0.79);
    check('sole: luce dal sole vera (sinistra 1,10, destra 0,78, tetto 1,27, sotto in ombra)',
      Math.abs(ly - LIGHT.leftMul) < 0.01 && Math.abs(lx - LIGHT.rightMul) < 0.01 && lz > ly && ly > lx &&
      under < SUN.ambient && diag > lz && Math.abs(SUN.dir[0] ** 2 + SUN.dir[1] ** 2 + SUN.dir[2] ** 2 - 1) < 0.01 &&
      SUN.ambient > 0 && SUN.sun > 0 && SUN.under > 0 && SUN.under < 1,
      [lx, ly, lz, under, diag]);
    // la normalizzazione rende il moltiplicatore indipendente dalla lunghezza: niente > 1,3
    const big = Math.max(sunMul(1, 1, 1), sunMul(0.5, 0.5, 0.5), sunMul(0.2, 0.2, 0.2));
    check('sole: sunMul normalizza la normale e resta fra 0,78 e 1,4',
      big < 1.4 && sunMul(0, 0, 1) > 1.2 && sunMul(1, 0, 0) < 0.8 && sunMul(0, -1, 0) === SUN.ambient,
      [big]);
    // scala nitida: 2× base, 3× nitida da 1,4× di zoom in qualità piena e standard
    const lodSum = SPRITE_LOD_BUDGET.zone + SPRITE_LOD_BUDGET.building + SPRITE_LOD_BUDGET.lot + SPRITE_LOD_BUDGET.farm + SPRITE_LOD_BUDGET.design;
    const baseSum = SPRITE_CACHE_BUDGET.zone + SPRITE_CACHE_BUDGET.building + SPRITE_CACHE_BUDGET.lot + SPRITE_CACHE_BUDGET.farm + SPRITE_CACHE_BUDGET.design;
    check('nitidezza: due scale (2× e 3×), zoom 1,4 e tetti delle cache entro 120M pixel',
      SPRITE_LOD.baseScale === 2 && SPRITE_LOD.crispScale === 3 && SPRITE_LOD.crispScale / SPRITE_LOD.baseScale === 1.5 &&
      SPRITE_LOD.crispZoom > 1 && SPRITE_LOD.crispZoom <= 2 && SPRITE_LOD.crispLevels.join() === '0,1' &&
      SPRITE_LOD_BUDGET.building > 0 && SPRITE_LOD_BUDGET.farm < SPRITE_LOD_BUDGET.zone && SPRITE_LOD_BUDGET.lot <= SPRITE_LOD_BUDGET.building &&
      lodSum + baseSum <= 120 * 1024 * 1024 && baseSum <= 80 * 1024 * 1024,
      [lodSum, baseSum]);
    // materiali: campi validi e monotoni (vetro e metallo riflettono, il mattone no)
    const mats = Object.keys(MATERIALS);
    const valsOk = mats.every((k) => {
      const m = MATERIALS[k as keyof typeof MATERIALS];
      return m.courseH > 0 && m.pieceW > 0 && m.jitter >= 0 && m.jitter <= 0.15 && m.joint > 0 && m.joint <= 0.4 &&
        m.specular >= 0 && m.specular <= 0.5 && m.weather >= 0 && m.weather <= 1.2;
    });
    check('materiali: passo dei corsi, tono per pezzo, giunti, riflesso e invecchiamento validi',
      mats.length === 7 && valsOk && MATERIALS.glass.specular > MATERIALS.metal.specular &&
      MATERIALS.metal.specular > MATERIALS.brick.specular && MATERIALS.brick.specular === 0 &&
      MATERIALS.brick.courseH < MATERIALS.concrete.courseH && MATERIALS.brick.jitter >= MATERIALS.concrete.jitter &&
      MATERIALS.concrete.weather >= MATERIALS.glass.weather,
      [mats.length, valsOk]);
    // tetti dei volumi: falde e padiglioni 0,34 della mezza larghezza (6..22), guglie e cupole più alte
    const flat = volRoofRise({ kind: 'box', x: 0, y: 0, w: 1, d: 1, z: 0, h: 10, color: [100, 100, 100], roof: 'flat' });
    const green = volRoofRise({ kind: 'box', x: 0, y: 0, w: 1, d: 1, z: 0, h: 10, color: [100, 100, 100], roof: 'green' });
    const gable = volRoofRise({ kind: 'box', x: 0, y: 0, w: 2, d: 2, z: 0, h: 10, color: [100, 100, 100], roof: 'gableX' });
    const gableH = volRoofRise({ kind: 'box', x: 0, y: 0, w: 2, d: 2, z: 0, h: 10, color: [100, 100, 100], roof: 'gableX', roofH: 30 });
    const hip = volRoofRise({ kind: 'box', x: 0, y: 0, w: 2, d: 2, z: 0, h: 10, color: [100, 100, 100], roof: 'hip' });
    const spire = volRoofRise({ kind: 'box', x: 0, y: 0, w: 2, d: 2, z: 0, h: 10, color: [100, 100, 100], roof: 'spire' });
    const dome = volRoofRise({ kind: 'box', x: 0, y: 0, w: 2, d: 2, z: 0, h: 10, color: [100, 100, 100], roof: 'dome' });
    const tiny = volRoofRise({ kind: 'box', x: 0, y: 0, w: 0.2, d: 0.2, z: 0, h: 10, color: [100, 100, 100], roof: 'hip' });
    const huge = volRoofRise({ kind: 'box', x: 0, y: 0, w: 6, d: 6, z: 0, h: 10, color: [100, 100, 100], roof: 'hip' });
    check('tetti dei volumi: piano e verde a 0, falde e padiglioni 6..22 px, guglie e cupole più alte',
      flat === 0 && green === 0 && gable === hip && gable > 6 && gable <= 22 && gableH === 30 &&
      spire > hip && dome > hip && tiny === 6 && huge === 22,
      [flat, gable, hip, spire, dome, tiny, huge]);
  }

  // Facciate di seconda generazione (step 3): notte per piano e per stanza, tre temperature
  {
    check('notte: accensione per piano (0,55) e per stanza (0,72) con tre temperature e alone caldo',
      NIGHT.floorLit === 0.55 && NIGHT.roomLit > NIGHT.floorLit && NIGHT.roomLit < 1 &&
      NIGHT.windowLitChance >= NIGHT.roomLit && luminance(NIGHT.windowLit) > luminance(NIGHT.windowLitDim) &&
      luminance(NIGHT.windowLit) > luminance(NIGHT.windowLitCool) && NIGHT.windowSpill.indexOf('0.16') > 0,
      [NIGHT.floorLit, NIGHT.roomLit]);
  }

  if (failures) {
    console.log(`\n${failures} test falliti`);
    throw new Error('test falliti');
  }
  console.log('\nTutti i test sono passati.');
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
