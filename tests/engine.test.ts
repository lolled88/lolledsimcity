import { City, CODE, DEAL_DAYS, borderDir, dirDelta, type Op } from '../src/game/city';
import { encodeCity, decodeCity, deflate, inflate } from '../src/game/codec';
import { T, previewTerrainDetail, regionRiverPaths, tileElevation } from '../src/game/terrain';
import { MAP_H, MAP_W } from '../src/game/constants';
import { applyState, decodeCitySave, encodeCitySave, stateOf } from '../src/game/persist';
import { SCENARIOS } from '../src/game/scenarios';
import { decodeShare, encodeBuildingShare, encodeScenarioShare } from '../src/game/share';
import { carShare, localActivity, pedShare } from '../src/game/traffic';
import { cornerLifts, crosswalk, dragTiles, laneArms, NO_LIFT, surfacePoint, wallFace } from '../src/game/roadPaint';
import { blockOrigin, pickTile, rotateTile, unrotateTile } from '../src/game/view';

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
  const pipes: Op[] = [];
  for (let c = A.c; c < A.c + 70; c++) pipes.push({ type: 'pipe', row: roadRow + 1, col: c });
  const wires: Op[] = [];
  for (let r = roadRow; r < coalRow; r++) wires.push({ type: 'wire', row: r, col: coalCol });
  const res = {
    coal: city.apply([{ type: 'coal', row: coalRow, col: coalCol }]),
    water: city.apply([{ type: 'water', row: roadRow + 1, col: A.c + 3 }]),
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
    city.funds += (city.stats.income - city.stats.expenses) / 24;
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
  check('acqua coperta (> 80%)', s.watered > 80, s.watered);
  check('RCI entro i limiti', s.rci.every((v) => v >= -100 && v <= 100), s.rci);

  const raw = encodeCity(city.types, city.levA, city.levB, city.levR, city.levC, city.knobAnchors, undefined, city.pipes);
  const packed = await deflate(raw);
  const dec = decodeCity(await inflate(packed));
  console.log(`codec: ${raw.length}B -> deflate ${packed.length}B`);
  check('round-trip del salvataggio',
    dec.types.every((v, i) => v === city.types[i]) && dec.levA.every((v, i) => v === city.levA[i]) &&
    (dec.pipes ? dec.pipes.every((v, i) => v === city.pipes[i]) : city.pipes.every((v) => v === 0)));
  check('livelli delle zone salvati (levA..levC a 65536 tile)',
    dec.levA.length === 65536 && dec.levB.length === 65536 && dec.levR.length === 65536 && dec.levC.length === 65536 &&
    [dec.levA, dec.levB, dec.levR, dec.levC].every((arr, k) => arr.every((v, i) => v === [city.levA, city.levB, city.levR, city.levC][k][i])) &&
    [dec.levA, dec.levB, dec.levR, dec.levC].some((arr) => arr.some((v) => v > 0)));

  const city2 = new City('regione-test', 0, 0, dec);
  city2.types = dec.types;
  city2.pipes = dec.pipes ?? new Uint8Array(city2.types.length);
  city2.funds = city.funds;
  city2.year = city.year;
  city2.month = city.month;
  city2.generated = city.generated;
  city2.knobs = city.knobs.slice();
  city2.knobAnchors = city.knobAnchors.slice();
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
  const west = new City('regione-test', 7, 0);
  const center = new City('regione-test', 8, 0);
  let riverWest = 0, riverCenter = 0;
  for (let y = 0; y < 256; y++) {
    if (west.terrain.tiles[y * MAP_W + 255] === T.RIVER) riverWest++;
    if (center.terrain.tiles[y * MAP_W] === T.RIVER) riverCenter++;
  }
  check('fiume continuo attraverso il confine dei settori', riverWest > 0 && Math.abs(riverWest - riverCenter) <= 2, [riverWest, riverCenter]);
  let edgeDiff = 0;
  for (let y = 0; y < 256; y++) {
    const a = west.terrain.height[y * MAP_W + 255];
    const b = center.terrain.height[y * MAP_W];
    if (Math.abs(a - b) > 0.05) edgeDiff++;
  }
  check('rilievo continuo attraverso il confine', edgeDiff < 200, edgeDiff);

  // settori su strade regionali: l'autostrada prosegue tra i settori
  const odd = new City('regione-test', 0, 1);
  const oddEast = new City('regione-test', 1, 1);
  let highwayOk = true;
  for (let d = -1; d <= 1; d++) {
    if (odd.terrain.tiles[(128 + d) * MAP_W + 255] !== T.HIGHWAY) highwayOk = false;
    if (oddEast.terrain.tiles[(128 + d) * MAP_W] !== T.HIGHWAY) highwayOk = false;
  }
  check('autostrada regionale continua tra i settori', highwayOk);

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
    c1.signDeal({ sx: 7, sy: 8 }, 'garbage', 'sell');
    const okCancel = c1.cancelDeal(7, 8, 'garbage');
    check('accordi: annullare un contratto applica la penale',
      okCancel && c1.contracts.length === 0 && c1.funds === 4700, [c1.funds]);
    const maxC = new City('regione-test', 6, 9);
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
      bld.bt.jobs === 120 && ac.types[o] >= 100,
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

  // ------------------------------------------- condutture sotterranee e cantieri
  {
    const pc = new City('regione-test', 9, 5);
    pc.funds = 50000;
    const A = findBuildable(pc, 10, 10);
    // strada orizzontale con la conduttura sotto
    const r0 = A.r + 4;
    const c0 = A.c + 2;
    const road = pc.apply([{ type: 'road', row: r0, col: c0 }, { type: 'road', row: r0, col: c0 + 1 }, { type: 'road', row: r0, col: c0 + 2 }]);
    const pipe = pc.apply([{ type: 'pipe', row: r0, col: c0 }, { type: 'pipe', row: r0, col: c0 + 1 }, { type: 'pipe', row: r0, col: c0 + 2 }]);
    const i0 = r0 * MAP_W + c0;
    check('condutture: la water pipe va sotto una strada senza togliere la strada',
      road.changed && pipe.changed && pc.types[i0] === CODE.road && pc.pipes[i0] === 1 && pc.pipes[i0 + 1] === 1,
      [pc.types[i0], pc.pipes[i0]]);
    // tubo su terreno libero: zona e edificio non possono andarci sopra
    const fr = A.r + 2;
    const fc = A.c + 2;
    const freePipe = pc.apply([{ type: 'pipe', row: fr, col: fc }]);
    const fi = fr * MAP_W + fc;
    const zoneOnPipe = pc.apply([{ type: 'zone', zone: 'r', row: fr, col: fc }]);
    check('condutture: non si può zonizzare sopra una water pipe',
      freePipe.changed && pc.types[fi] === 0 && pc.pipes[fi] === 1 &&
      !zoneOnPipe.changed && zoneOnPipe.message === 'Cannot zone over a water pipe', zoneOnPipe);
    const parkOnPipe = pc.apply([{ type: 'park', row: fr, col: fc }]);
    check('condutture: non si può costruire sopra una water pipe',
      !parkOnPipe.changed && parkOnPipe.message === 'Cannot build over a water pipe', parkOnPipe);
    // la conduttura non passa sotto una zona
    const zr = A.r + 6;
    const zc = A.c + 1;
    const free = pc.apply([{ type: 'zone', zone: 'r', row: zr, col: zc }]);
    const pipeOnZone = pc.apply([{ type: 'pipe', row: zr, col: zc }]);
    check('condutture: niente tubi sotto una zona',
      free.changed && !pipeOnZone.changed && pc.pipes[zr * MAP_W + zc] === 0, pipeOnZone);
    const rawPipes = encodeCity(pc.types, pc.levA, pc.levB, pc.levR, pc.levC, undefined, pc.terrain, pc.pipes);
    const decPipes = decodeCity(rawPipes);
    check('condutture: salvate e ricaricate nel blob mappa',
      !!decPipes.pipes && decPipes.pipes[i0] === 1 && decPipes.pipes[fi] === 1);
    const bytes = await encodeCitySave(pc);
    const saved = await decodeCitySave(pc.seed, pc.sx, pc.sy, bytes);
    check('condutture: restano dopo il salvataggio completo', saved.pipes[i0] === 1 && saved.types[i0] === CODE.road);
    // ruspa: toglie la strada ma non il tubo; un secondo colpo toglie il tubo
    saved.apply([{ type: 'bulldoze', row: r0, col: c0 }]);
    check('condutture: ruspare la strada lascia il tubo sotto terra', saved.types[i0] === 0 && saved.pipes[i0] === 1);
    saved.apply([{ type: 'bulldoze', row: r0, col: c0 }]);
    check('condutture: ruspare il terreno vuoto rimuove il tubo', saved.pipes[i0] === 0);
    // le zone costruite sopra un tubo restano vietate anche da un lotto
    check('condutture: nessun edificio creato sopra il tubo', !saved.buildings.has(fi) && saved.types[fi] === 0);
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
