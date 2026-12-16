import { City, CODE, type Op } from '../src/game/city';
import { encodeCity, decodeCity, deflate, inflate } from '../src/game/codec';
import { T } from '../src/game/terrain';
import { MAP_W } from '../src/game/constants';
import { carShare, localActivity, pedShare } from '../src/game/traffic';
import { crosswalk, edgeOf, rampFace } from '../src/game/roadPaint';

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

  const raw = encodeCity(city.types, city.levA, city.levB, city.levR, city.levC, city.knobAnchors);
  const packed = await deflate(raw);
  const dec = decodeCity(await inflate(packed));
  console.log(`codec: ${raw.length}B -> deflate ${packed.length}B`);
  check('round-trip del salvataggio', dec.types.every((v, i) => v === city.types[i]) && dec.levA.every((v, i) => v === city.levA[i]));
  check('livelli delle zone salvati (levA..levC a 65536 tile)',
    dec.levA.length === 65536 && dec.levB.length === 65536 && dec.levR.length === 65536 && dec.levC.length === 65536 &&
    [dec.levA, dec.levB, dec.levR, dec.levC].every((arr, k) => arr.every((v, i) => v === [city.levA, city.levB, city.levR, city.levC][k][i])) &&
    [dec.levA, dec.levB, dec.levR, dec.levC].some((arr) => arr.some((v) => v > 0)));

  const city2 = new City('regione-test', 0, 0, dec);
  city2.types = dec.types;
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

  // segnaletica e rampe stradali: geometria coerente
  {
    const st = { sx: 200, sy: 120, ha: 32, hb: 16 };
    for (const k of [1, 2]) {
      const [a, b] = edgeOf(st, k);
      const dv = { x: b.x - a.x, y: b.y - a.y };
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const axis = { x: st.sx - mid.x, y: st.sy - mid.y };
      const stripes = crosswalk(st, k, 4);
      check(`zebra arco ${k}: 4 strisce dentro la carreggiata`, stripes.length === 4 && stripes.every(([p0, p1]) => {
        for (const p of [p0, p1]) {
          const rx = p.x - mid.x, ry = p.y - mid.y;
          // coordinate nel parallelogramma del braccio: u lungo il bordo, t lungo l'asse
          const det = dv.x * axis.y - dv.y * axis.x;
          const u = (rx * axis.y - ry * axis.x) / det;
          const t = (dv.x * ry - dv.y * rx) / det;
          if (Math.abs(u) > 0.3 || t < 0 || t > 1) return false;
        }
        return true;
      }));
      // le strisce sono parallele all'asse della strada e separate tra loro (prima erano sovrapposte)
      const mids = stripes.map(([p0, p1]) => ({ x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 }));
      const parallel = stripes.every(([p0, p1]) => Math.abs((p1.x - p0.x) * axis.y - (p1.y - p0.y) * axis.x) < 1e-6);
      let minGap = Infinity;
      for (let i = 1; i < mids.length; i++) minGap = Math.min(minGap, Math.hypot(mids[i].x - mids[i - 1].x, mids[i].y - mids[i - 1].y));
      check(`zebra arco ${k}: strisce parallele e distinte`, parallel && minGap > 3, minGap);

      const drop = 7;
      const f = rampFace(st, k, drop);
      const edgeLen = Math.hypot(dv.x, dv.y);
      const laneLen = Math.hypot(f.lane[1].x - f.lane[0].x, f.lane[1].y - f.lane[0].y);
      check(`rampa arco ${k}: fondo alla quota del vicino più basso`,
        Math.abs(f.wall[3].y - (f.wall[0].y + drop)) < 1e-6 && Math.abs(f.wall[2].y - (f.wall[1].y + drop)) < 1e-6,
        [f.wall[3].y, f.wall[0].y + drop]);
      check(`rampa arco ${k}: asfalto largo quanto il braccio (60%)`, Math.abs(laneLen / edgeLen - 0.6) < 1e-6, laneLen / edgeLen);
      check(`rampa arco ${k}: mezzeria al centro della carreggiata`,
        Math.abs(f.centre[0].x - mid.x) < 1e-6 && Math.abs(f.centre[1].x - mid.x) < 1e-6, [f.centre[0].x, mid.x]);
    }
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
