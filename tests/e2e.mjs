// Test end-to-end delle API e della pagina pubblica (senza browser).
// Uso: BASE_URL=https://lolledsimcity.vercel.app node --test tests/e2e.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';

const BASE = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const uid = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

class Client {
  cookie = '';
  async req(method, path, body) {
    const headers = { 'Content-Type': 'application/json' };
    if (this.cookie) headers.Cookie = this.cookie;
    const res = await fetch(BASE + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const setCookies = res.headers.getSetCookie?.() ?? [];
    for (const c of setCookies) {
      const pair = c.split(';')[0];
      if (pair.startsWith('sc_session=')) this.cookie = pair.endsWith('=') ? '' : pair;
    }
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* html */ }
    return { status: res.status, json, text };
  }
  get(path) { return this.req('GET', path); }
  post(path, body) { return this.req('POST', path, body); }
  put(path, body) { return this.req('PUT', path, body); }
  del(path) { return this.req('DELETE', path); }
}

const baseFlow = { funds: 12345, garbage: 5, business: 0, year: 3001, month: 2, generated: 42,
  knobs: Array(32).fill(50), knobAnchors: [], rci: [0, 0, 0],
  lastFlow: { jobsAvail: 0, power: 0, water: 0, rci: [0, 0, 0], pol: 0, lv: 0, tr: 0, pop: 0, jobs: 0 },
  dialogs: [], stats: null,
  deals: { power: 1, water: -1, garbage: 0 }, dealsSince: 7, rebuildQueue: [], ages: {}, activeDisaster: null };


// mappa di città minima (SC3W v7, tutti tile di erba) per il test Exchange
function makeCityBlob(plotW, plotH) {
  const W = plotW * 256, H = plotH * 256, TILE = W * H;
  const varint = (v) => {
    const out = [];
    let n = v;
    while (n >= 0x80) { out.push((n & 0x7f) | 0x80); n >>>= 7; }
    out.push(n);
    return out;
  };
  const head = [0x53, 0x43, 0x33, 0x57, 7, 0, ...varint(W), ...varint(H), ...varint(TILE)];
  const raw = Buffer.alloc(head.length + TILE * 4 + varint(TILE).length + 1);
  let p = 0;
  for (const b of head) raw[p++] = b;
  p += TILE * 4;
  for (const b of varint(TILE)) raw[p++] = b;
  raw[p++] = 0;
  return deflateSync(raw.subarray(0, p)).toString('base64');
}

// lotti della regione: coppia adiacente e tile di confine per il collegamento
function adjPair(lots, skip = []) {
  const used = new Set(skip);
  for (const a of lots) {
    if (used.has(a)) continue;
    for (const b of lots) {
      if (a === b || used.has(b)) continue;
      const ovY0 = Math.max(a.y, b.y), ovY1 = Math.min(a.y + a.h, b.y + b.h);
      const ovX0 = Math.max(a.x, b.x), ovX1 = Math.min(a.x + a.w, b.x + b.w);
      if (b.x === a.x + a.w && ovY1 > ovY0) return { a, b, dir: 'E', ov0: ovY0 };
      if (a.x === b.x + b.w && ovY1 > ovY0) return { a, b, dir: 'W', ov0: ovY0 };
      if (b.y === a.y + a.h && ovX1 > ovX0) return { a, b, dir: 'S', ov0: ovX0 };
      if (a.y === b.y + b.h && ovX1 > ovX0) return { a, b, dir: 'N', ov0: ovX0 };
    }
  }
  return null;
}

function borderInfo(p) {
  const { a, b, dir, ov0 } = p;
  if (dir === 'E' || dir === 'W') {
    const rowA = (ov0 - a.y) * 256 + 128;
    const rowB = (ov0 - b.y) * 256 + 128;
    if (dir === 'E') return { dirA: 'E', tileA: { row: rowA, col: a.w * 256 - 1 }, dirB: 'W', tileB: { row: rowB, col: 0 } };
    return { dirA: 'W', tileA: { row: rowA, col: 0 }, dirB: 'E', tileB: { row: rowB, col: b.w * 256 - 1 } };
  }
  const colA = (ov0 - a.x) * 256 + 128;
  const colB = (ov0 - b.x) * 256 + 128;
  if (dir === 'S') return { dirA: 'S', tileA: { row: a.h * 256 - 1, col: colA }, dirB: 'N', tileB: { row: 0, col: colB } };
  return { dirA: 'N', tileA: { row: 0, col: colA }, dirB: 'S', tileB: { row: b.h * 256 - 1, col: colB } };
}

test('la pagina pubblica e il login sono serviti', async () => {
  const c = new Client();
  const home = await c.get('/');
  assert.equal(home.status, 200);
  assert.match(home.text, /Metropolis 3000/);
  assert.match(home.text, /Loading/);
});

test('le API private richiedono il login', async () => {
  const c = new Client();
  const me = await c.get('/api/auth/me');
  assert.equal(me.status, 200);
  assert.equal(me.json.user, null);
  assert.equal(me.json.warning, undefined, 'DATABASE_URL deve essere configurato');
  assert.equal((await c.get('/api/regions')).status, 401);
  assert.equal((await c.post('/api/regions', { name: 'X' })).status, 401);
  assert.equal((await c.get('/api/cities/00000000-0000-4000-8000-000000000000')).status, 401);
});

test('validazione di registrazione e login', async () => {
  const c = new Client();
  const bad = await c.post('/api/auth/register', { name: 'A', email: 'non-valida', password: '123' });
  assert.equal(bad.status, 400);
  const okEmail = `e2e-val-${uid}@example.com`;
  const ok = await c.post('/api/auth/register', { name: 'E2E', email: okEmail, password: 'password123' });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.user.email, okEmail);
  const dup = await new Client().post('/api/auth/register', { name: 'E2E', email: okEmail, password: 'password123' });
  assert.equal(dup.status, 409);
  const wrong = await new Client().post('/api/auth/login', { email: okEmail, password: 'sbagliata123' });
  assert.equal(wrong.status, 401);
});

test('flusso completo: regione, città, salvataggio, vicini, permessi e logout', async () => {
  const c = new Client();
  const email = `e2e-${uid}@example.com`;
  const reg = await c.post('/api/auth/register', { name: 'Tester E2E', email, password: 'password123' });
  assert.equal(reg.status, 200);
  const me = await c.get('/api/auth/me');
  assert.equal(me.json.user.email, email);

  const region = await c.post('/api/regions', { name: `Regione E2E ${uid}` });
  assert.equal(region.status, 200);
  const regionId = region.json.region.id;
  assert.ok(regionId > 0);

  // wizard di creazione regione: le opzioni scelte finiscono nel seed
  const badOpt = await c.post('/api/regions', { name: `Opzioni errate ${uid}`, options: { water: 2 } });
  assert.equal(badOpt.status, 400);
  const badOptType = await c.post('/api/regions', { name: `Opzioni errate ${uid}`, options: 'tante' });
  assert.equal(badOptType.status, 400);
  const built = await c.post('/api/regions', {
    name: `Regione builder ${uid}`,
    options: { relief: 0.9, water: 0.1, river: 0.8, trees: 0.95, snow: 0.9, sea: 0.6 },
  });
  assert.equal(built.status, 200);
  const builtSeed = built.json.region.seed;
  assert.ok(builtSeed.includes('-') && builtSeed.split('-')[0].length === 16, 'seed con le opzioni del wizard');
  const builtDetail = await c.get(`/api/regions/${built.json.region.id}`);
  assert.equal(builtDetail.status, 200);
  assert.equal(builtDetail.json.region.seed, builtSeed);
  assert.ok(Array.isArray(builtDetail.json.lots) && builtDetail.json.lots.length > 50);
  assert.equal((await c.del(`/api/regions/${built.json.region.id}`)).status, 200);

  const list = await c.get('/api/regions');
  assert.equal(list.status, 200);
  assert.ok(list.json.regions.some((r) => r.id === regionId && r.cities === 0));

  // i lotti sono già disegnati sulla regione: coprono tutto 64x64 senza sovrapposizioni
  const geom = await c.get(`/api/regions/${regionId}`);
  assert.equal(geom.status, 200);
  const lots = geom.json.lots;
  assert.ok(Array.isArray(lots) && lots.length > 50, 'lots disegnati sulla regione');
  let lotArea = 0;
  const covered = new Set();
  for (const l of lots) {
    assert.ok(l.w >= 1 && l.h >= 1 && l.w <= 4 && l.h <= 4 && l.w * l.h <= 6);
    assert.ok(l.x >= 0 && l.y >= 0 && l.x + l.w <= 64 && l.y + l.h <= 64);
    lotArea += l.w * l.h;
    for (let y = l.y; y < l.y + l.h; y++) for (let x = l.x; x < l.x + l.w; x++) {
      const k = `${x},${y}`;
      assert.ok(!covered.has(k), 'lotti senza sovrapposizioni');
      covered.add(k);
    }
  }
  assert.equal(lotArea, 64 * 64);
  assert.equal(covered.size, 64 * 64);
  assert.ok(lots.some((l) => l.w > 1 || l.h > 1), 'ci sono lotti grandi o rettangolari');

  const pair = adjPair(lots);
  assert.ok(pair, 'trovata una coppia di lotti adiacenti');
  const A = pair.a;
  const B = pair.b;
  const bd = borderInfo(pair);
  const c1 = await c.post(`/api/regions/${regionId}/cities`, { name: 'Alfa', sector_x: A.x, sector_y: A.y, plot_w: A.w, plot_h: A.h });
  assert.equal(c1.status, 200);
  const cityId = c1.json.city.id;
  assert.equal(c1.json.city.plot_w, A.w);
  assert.equal(c1.json.city.plot_h, A.h);
  const c2 = await c.post(`/api/regions/${regionId}/cities`, { name: 'Beta', sector_x: B.x, sector_y: B.y });
  assert.equal(c2.status, 200);
  const city2Id = c2.json.city.id;
  assert.equal(c2.json.city.plot_w, B.w);
  assert.equal(c2.json.city.plot_h, B.h);
  const dup = await c.post(`/api/regions/${regionId}/cities`, { name: 'Doppia', sector_x: A.x, sector_y: A.y });
  assert.equal(dup.status, 409);
  const oob = await c.post(`/api/regions/${regionId}/cities`, { name: 'Fuori', sector_x: 64, sector_y: 0 });
  assert.equal(oob.status, 400);
  // la misura del lotto viene dal disegno della regione, non si sceglie
  const otherLot = lots.find((l) => l !== A && l !== B);
  const wrongPw = otherLot.w === 4 ? 1 : otherLot.w + 1;
  const wrongSize = await c.post(`/api/regions/${regionId}/cities`, { name: 'Sbagliata', sector_x: otherLot.x, sector_y: otherLot.y, plot_w: wrongPw, plot_h: otherLot.h });
  assert.equal(wrongSize.status, 400);
  assert.match(wrongSize.json.error, /layout/);

  const detail = await c.get(`/api/regions/${regionId}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.json.region.id, regionId);
  assert.equal(detail.json.cities.length, 2);
  assert.ok(Array.isArray(detail.json.lots) && detail.json.lots.length === lots.length);

  const city = await c.get(`/api/cities/${cityId}`);
  assert.equal(city.status, 200);
  assert.equal(city.json.data, null);
  assert.equal(city.json.plot_w, A.w);
  assert.equal(city.json.plot_h, A.h);
  assert.equal(city.json.neighbors.length, 1);
  assert.equal(city.json.neighbors[0].sector_x, B.x);
  assert.equal(city.json.neighbors[0].sector_y, B.y);
  assert.equal(city.json.neighbors[0].plot_w, B.w);
  assert.equal(city.json.neighbors[0].plot_h, B.h);
  assert.equal(city.json.neighbors[0].id, city2Id);
  assert.equal(city.json.neighbors[0].name, 'Beta');
  assert.equal(city.json.state.deals.power, 0);

  const data = Buffer.from('salvataggio di prova').toString('base64');
  const linkedState = {
    ...baseFlow,
    version: 7,
    options: { mayor: 'Tester', difficulty: 'hard', startYear: 1960, disasters: false, autoBudget: false, look: 'frost' },
    connections: [{ dir: bd.dirA, kind: 'road', neighborX: B.x, neighborY: B.y, neighborId: city2Id, neighborName: 'Beta', tiles: [bd.tileA] }],
    scenario: { id: 'balanced', started: 10, status: 'active' },
    seenEvents: ['3001:new_year'],
    contracts: [{ neighborX: B.x, neighborY: B.y, neighborId: city2Id, neighborName: 'Beta', resource: 'power', mode: 'sell', daysLeft: 48, rate: 1 }],
    customBuildings: [{ id: 0, name: 'E2E Tower', size: 1, height: 70, color: '#f0e0c0', accent: '#3f7fb0', cost: 800, upkeep: 20, jobs: 30, power: 0, water: 0, pollution: 0, landmark: true }],
    loans: [{ principal: 12000, payment: 133, monthsLeft: 96, rate: 0.06 }],
    garbageFills: { '1234': 250 },
    powerStress: 12,
  };
  const saved = await c.put(`/api/cities/${cityId}`, { data, state: linkedState });
  assert.equal(saved.status, 200);
  assert.ok(saved.json.updated_at);

  const reloaded = await c.get(`/api/cities/${cityId}`);
  assert.equal(reloaded.json.data, data);
  assert.equal(reloaded.json.state.funds, 12345);
  assert.equal(reloaded.json.state.version, 7);
  assert.equal(reloaded.json.state.options.mayor, 'Tester');
  assert.equal(reloaded.json.state.options.difficulty, 'hard');
  assert.equal(reloaded.json.state.options.startYear, 1960);
  assert.equal(reloaded.json.state.options.disasters, false);
  assert.equal(reloaded.json.state.options.autoBudget, false);
  assert.equal(reloaded.json.state.options.look, 'frost');
  assert.deepEqual(reloaded.json.state.deals, { power: 1, water: -1, garbage: 0 });
  assert.equal(reloaded.json.state.dealsSince, 7);
  assert.equal(reloaded.json.state.connections.length, 1);
  assert.equal(reloaded.json.state.scenario.id, 'balanced');
  assert.equal(reloaded.json.state.scenario.status, 'active');
  assert.deepEqual(reloaded.json.state.seenEvents, ['3001:new_year']);
  assert.equal(reloaded.json.state.contracts.length, 1);
  assert.equal(reloaded.json.state.contracts[0].resource, 'power');
  assert.equal(reloaded.json.state.contracts[0].mode, 'sell');
  assert.equal(reloaded.json.state.customBuildings.length, 1);
  assert.equal(reloaded.json.state.customBuildings[0].name, 'E2E Tower');
  assert.equal(reloaded.json.state.loans.length, 1);
  assert.equal(reloaded.json.state.loans[0].principal, 12000);
  assert.equal(reloaded.json.state.loans[0].payment, 133);
  assert.equal(reloaded.json.state.loans[0].monthsLeft, 96);
  assert.equal(reloaded.json.state.loans[0].rate, 0.06);
  assert.equal(reloaded.json.state.garbageFills['1234'], 250);
  assert.equal(reloaded.json.state.powerStress, 12);
  assert.equal(reloaded.json.incoming.length, 0);

  // la città vicina vede il collegamento in arrivo e il pezzo di rete sul suo bordo
  const neighborCity = await c.get(`/api/cities/${city2Id}`);
  assert.equal(neighborCity.status, 200);
  assert.equal(neighborCity.json.incoming.length, 1);
  assert.equal(neighborCity.json.incoming[0].dir, bd.dirB);
  assert.equal(neighborCity.json.incoming[0].kind, 'road');
  assert.equal(neighborCity.json.incoming[0].neighborName, 'Alfa');
  assert.deepEqual(neighborCity.json.incoming[0].tiles, [bd.tileB]);

  // regione più grande: anche i lotti lontani sono validi
  const farLot = lots.reduce((a, b) => (b.x + b.y > a.x + a.y ? b : a));
  const far = await c.post(`/api/regions/${regionId}/cities`, { name: 'Lontana', sector_x: farLot.x, sector_y: farLot.y, plot_w: farLot.w, plot_h: farLot.h });
  assert.equal(far.status, 200);
  assert.equal(far.json.city.plot_w, farLot.w);
  assert.equal(far.json.city.plot_h, farLot.h);

  // lotti diversi di città: un lotto grande/rettangolare con il collegamento sul lato condiviso
  let pair2 = null;
  for (const a of lots) {
    if (a === A || a === B || a === farLot) continue;
    for (const b of lots) {
      if (a === b || b === A || b === B || b === farLot) continue;
      const ovY0 = Math.max(a.y, b.y), ovY1 = Math.min(a.y + a.h, b.y + b.h);
      const ovX0 = Math.max(a.x, b.x), ovX1 = Math.min(a.x + a.w, b.x + b.w);
      let dir = null;
      let ov0 = 0;
      if (b.x === a.x + a.w && ovY1 > ovY0) { dir = 'E'; ov0 = ovY0; }
      else if (a.x === b.x + b.w && ovY1 > ovY0) { dir = 'W'; ov0 = ovY0; }
      else if (b.y === a.y + a.h && ovX1 > ovX0) { dir = 'S'; ov0 = ovX0; }
      else if (a.y === b.y + b.h && ovX1 > ovX0) { dir = 'N'; ov0 = ovX0; }
      if (!dir) continue;
      if ((a.w > 1 || a.h > 1 || b.w > 1 || b.h > 1) || !pair2) pair2 = { a, b, dir, ov0 };
      if (pair2 && (pair2.a.w > 1 || pair2.a.h > 1 || pair2.b.w > 1 || pair2.b.h > 1)) break;
    }
    if (pair2 && (pair2.a.w > 1 || pair2.a.h > 1 || pair2.b.w > 1 || pair2.b.h > 1)) break;
  }
  assert.ok(pair2, 'trovata una seconda coppia di lotti adiacenti');
  const GA = pair2.a;
  const GB = pair2.b;
  const gbd = borderInfo(pair2);
  const gamma = await c.post(`/api/regions/${regionId}/cities`, { name: 'Gamma', sector_x: GA.x, sector_y: GA.y, plot_w: GA.w, plot_h: GA.h });
  assert.equal(gamma.status, 200);
  assert.equal(gamma.json.city.plot_w, GA.w);
  assert.equal(gamma.json.city.plot_h, GA.h);
  const gammaId = gamma.json.city.id;
  const gammaDetail = await c.get(`/api/regions/${regionId}`);
  const gammaRow = gammaDetail.json.cities.find((x) => x.id === gammaId);
  assert.equal(gammaRow.plot_w, GA.w);
  assert.equal(gammaRow.plot_h, GA.h);
  const gammaFull = await c.get(`/api/cities/${gammaId}`);
  assert.equal(gammaFull.json.plot_w, GA.w);
  assert.equal(gammaFull.json.plot_h, GA.h);
  const delta = await c.post(`/api/regions/${regionId}/cities`, { name: 'Delta', sector_x: GB.x, sector_y: GB.y });
  assert.equal(delta.status, 200);
  assert.equal(delta.json.city.plot_w, GB.w);
  assert.equal(delta.json.city.plot_h, GB.h);
  const deltaId = delta.json.city.id;
  const gammaConnected = await c.get(`/api/cities/${deltaId}`);
  assert.ok(gammaConnected.json.neighbors.some((n) => n.id === gammaId));
  const gNeighbor = gammaConnected.json.neighbors.find((n) => n.id === gammaId);
  assert.equal(gNeighbor.plot_w, GA.w);
  assert.equal(gNeighbor.plot_h, GA.h);
  const gammaSaveState = {
    ...baseFlow,
    connections: [{ dir: gbd.dirA, kind: 'road', neighborX: GB.x, neighborY: GB.y, neighborId: deltaId, neighborName: 'Delta', tiles: [gbd.tileA] }],
  };
  assert.equal((await c.put(`/api/cities/${gammaId}`, { data, state: gammaSaveState })).status, 200);
  const deltaIncoming = await c.get(`/api/cities/${deltaId}`);
  assert.equal(deltaIncoming.json.incoming.length, 1);
  assert.equal(deltaIncoming.json.incoming[0].dir, gbd.dirB);
  assert.equal(deltaIncoming.json.incoming[0].kind, 'road');
  assert.deepEqual(deltaIncoming.json.incoming[0].tiles, [gbd.tileB]);

  // reset di una città: mappa e stato ripartono da zero, nome e lotto restano
  assert.equal((await c.post(`/api/cities/${gammaId}/reset`)).status, 200);
  const gammaReset = await c.get(`/api/cities/${gammaId}`);
  assert.equal(gammaReset.json.data, null);
  assert.equal(gammaReset.json.state.funds, 30000);
  assert.equal(gammaReset.json.name, 'Gamma');
  assert.equal(gammaReset.json.plot_w, GA.w);
  assert.equal(gammaReset.json.plot_h, GA.h);
  // eliminazione di una città: il lotto torna libero
  assert.equal((await c.del(`/api/cities/${deltaId}`)).status, 200);
  assert.equal((await c.get(`/api/cities/${deltaId}`)).status, 404);
  const afterDelete = await c.post(`/api/regions/${regionId}/cities`, { name: 'Delta bis', sector_x: GB.x, sector_y: GB.y, plot_w: GB.w, plot_h: GB.h });
  assert.equal(afterDelete.status, 200);

  const other = new Client();
  const otherReg = await other.post('/api/auth/register', { name: 'Altro', email: `e2e-alt-${uid}@example.com`, password: 'password123' });
  assert.equal(otherReg.status, 200);
  assert.equal((await other.get(`/api/regions/${regionId}`)).status, 404);
  assert.equal((await other.get(`/api/cities/${cityId}`)).status, 404);
  assert.equal((await other.put(`/api/cities/${cityId}`, { data, state: baseFlow })).status, 404);

  assert.equal((await c.post('/api/auth/logout')).status, 200);
  assert.equal((await c.get('/api/auth/me')).json.user, null);
  assert.equal((await c.get(`/api/cities/${cityId}`)).status, 401);

  // cancellazione regione da parte del proprietario
  const relog = new Client();
  assert.equal((await relog.post('/api/auth/login', { email, password: 'password123' })).status, 200);
  assert.equal((await relog.del(`/api/regions/${regionId}`)).status, 200);
  assert.equal((await relog.get(`/api/regions/${regionId}`)).status, 404);
  void city2Id;
});

test('opzioni della città: difficoltà, anno, grafica, disastri e auto budget', async () => {
  const c = new Client();
  const email = `e2e-opt-${uid}@example.com`;
  assert.equal((await c.post('/api/auth/register', { name: 'Opzioni E2E', email, password: 'password123' })).status, 200);
  const region = await c.post('/api/regions', { name: `Opzioni E2E ${uid}` });
  assert.equal(region.status, 200);
  const regionId = region.json.region.id;
  const geom = await c.get(`/api/regions/${regionId}`);
  assert.equal(geom.status, 200);
  const lots = geom.json.lots;
  assert.ok(lots.length > 2);
  const lot = lots[0];

  // opzioni non valide → 400 e nessuna città fondata
  const badCases = [
    [{ difficulty: 5 }, /difficulty/i],
    [{ difficulty: 'facile' }, /difficulty/i],
    [{ startYear: 1700 }, /Start year/],
    [{ startYear: 3001 }, /Start year/],
    [{ look: 9 }, /look/i],
    [{ look: 'neon' }, /look/i],
    [{ mayor: '' }, /Mayor name/],
    [{ mayor: 'x'.repeat(50) }, /Mayor name/],
    [{ disasters: 'off' }, /Disasters/],
    [{ autoBudget: 1 }, /Auto budget/],
  ];
  for (const [options, re] of badCases) {
    const bad = await c.post(`/api/regions/${regionId}/cities`, {
      name: 'Opzioni errate', sector_x: lot.x, sector_y: lot.y, options,
    });
    assert.equal(bad.status, 400, JSON.stringify(options));
    assert.match(bad.json.error, re);
  }
  const badType = await c.post(`/api/regions/${regionId}/cities`, {
    name: 'Opzioni errate', sector_x: lot.x, sector_y: lot.y, options: 'tante',
  });
  assert.equal(badType.status, 400);
  const stillEmpty = await c.get(`/api/regions/${regionId}`);
  assert.equal(stillEmpty.json.cities.length, 0);

  // opzioni valide: difficoltà 2 (hard), anno 1950, niente disastri, grafica 3 (desert)
  const created = await c.post(`/api/regions/${regionId}/cities`, {
    name: 'Opzioni', sector_x: lot.x, sector_y: lot.y,
    options: { mayor: 'Ada Lovelace', difficulty: 2, startYear: 1950, disasters: false, autoBudget: false, look: 3 },
  });
  assert.equal(created.status, 200);
  assert.equal(created.json.city.options.mayor, 'Ada Lovelace');
  assert.equal(created.json.city.options.difficulty, 'hard');
  const cityId = created.json.city.id;
  const city = await c.get(`/api/cities/${cityId}`);
  assert.equal(city.status, 200);
  const st = city.json.state;
  assert.equal(st.version, 8);
  assert.equal(st.options.mayor, 'Ada Lovelace');
  assert.equal(st.options.difficulty, 'hard');
  assert.equal(st.options.startYear, 1950);
  assert.equal(st.options.disasters, false);
  assert.equal(st.options.autoBudget, false);
  assert.equal(st.options.look, 'desert');
  assert.equal(st.funds, 20000);
  assert.equal(st.year, 1950);

  // il reset tiene le opzioni della città ma riazzera fondi e anno secondo la difficoltà
  const reset = await c.post(`/api/cities/${cityId}/reset`);
  assert.equal(reset.status, 200);
  const afterReset = await c.get(`/api/cities/${cityId}`);
  assert.equal(afterReset.json.data, null);
  assert.equal(afterReset.json.state.funds, 20000);
  assert.equal(afterReset.json.state.year, 1950);
  assert.equal(afterReset.json.state.options.mayor, 'Ada Lovelace');
  assert.equal(afterReset.json.state.options.difficulty, 'hard');
  assert.equal(afterReset.json.state.options.look, 'desert');
  assert.equal(afterReset.json.state.options.disasters, false);
  assert.equal(afterReset.json.state.options.autoBudget, false);

  // senza opzioni: valori di riserva (normal, 30000 §, anno 3000, disastri e auto budget attivi, classica)
  const lot2 = lots[1];
  const plain = await c.post(`/api/regions/${regionId}/cities`, {
    name: 'Senza opzioni', sector_x: lot2.x, sector_y: lot2.y,
  });
  assert.equal(plain.status, 200);
  const plainCity = await c.get(`/api/cities/${plain.json.city.id}`);
  const pst = plainCity.json.state;
  assert.equal(pst.version, 8);
  assert.equal(pst.options.mayor, 'Mayor');
  assert.equal(pst.options.difficulty, 'normal');
  assert.equal(pst.options.startYear, 3000);
  assert.equal(pst.options.look, 'classic');
  assert.equal(pst.options.disasters, true);
  assert.equal(pst.options.autoBudget, true);
  assert.equal(pst.funds, 30000);
  assert.equal(pst.year, 3000);

  // difficoltà facile: fondi 50000 e anno scelto
  const lot3 = lots[2];
  const easy = await c.post(`/api/regions/${regionId}/cities`, {
    name: 'Facile', sector_x: lot3.x, sector_y: lot3.y,
    options: { difficulty: 'easy', startYear: 1990, look: 'golden' },
  });
  assert.equal(easy.status, 200);
  const easyCity = await c.get(`/api/cities/${easy.json.city.id}`);
  assert.equal(easyCity.json.state.options.difficulty, 'easy');
  assert.equal(easyCity.json.state.options.startYear, 1990);
  assert.equal(easyCity.json.state.options.look, 'golden');
  assert.equal(easyCity.json.state.funds, 50000);
  assert.equal(easyCity.json.state.year, 1990);

  assert.equal((await c.del(`/api/regions/${regionId}`)).status, 200);
});

test('pianificazione e servizi civici: scenario aura e statistiche HEA nel salvataggio', async () => {
  const c = new Client();
  const email = `e2e-hea-${uid}@example.com`;
  assert.equal((await c.post('/api/auth/register', { name: 'HEA E2E', email, password: 'password123' })).status, 200);
  const region = await c.post('/api/regions', { name: `HEA E2E ${uid}` });
  assert.equal(region.status, 200);
  const regionId = region.json.region.id;
  const geom = await c.get(`/api/regions/${regionId}`);
  const lot = geom.json.lots[0];
  const created = await c.post(`/api/regions/${regionId}/cities`, {
    name: 'Parkside', sector_x: lot.x, sector_y: lot.y,
    options: { startYear: 1950, look: 'lush' },
  });
  assert.equal(created.status, 200);
  const cityId = created.json.city.id;
  const data = Buffer.from('mappa con zona speciale').toString('base64');
  const state = {
    ...baseFlow,
    version: 7,
    options: { mayor: 'Parkside', difficulty: 'normal', startYear: 1950, disasters: true, autoBudget: true, look: 'lush' },
    scenario: {
      id: 'custom', started: 4, status: 'active',
      custom: { id: 'custom', name: 'Charm', brief: 'Reach 50 aura', goal: 'aura', target: 50, months: 48, reward: 2000, medal: 'gold' },
    },
    stats: {
      population: 120, rci: [0.2, 0.1, 0.1], funds: 25000, date: { year: 1950, month: 1 },
      power: { supplied: 10, demand: 10, cap: 1200 }, water: { supplied: 8, demand: 8, cap: 700 },
      employed: 60, jobs: 70, traffic: 5, pollution: 8, landValue: 52, approval: 74, powered: 100, watered: 100,
      buildings: 12, income: 230, expenses: 180, history: [100, 120], grid: null, season: 'Spring',
      crime: 12, education: 55, garbage: 10, aura: 64, clean: 60, waterPollution: 7, garbageStored: 12, blackout: false,
      lifeExpectancy: 78, eqYoung: 48, eqAdult: 61, eqOld: 38, workforcePct: 66, desirability: 71,
    },
  };
  const saved = await c.put(`/api/cities/${cityId}`, { data, state });
  assert.equal(saved.status, 200);
  const reloaded = await c.get(`/api/cities/${cityId}`);
  assert.equal(reloaded.status, 200);
  const st = reloaded.json.state;
  assert.equal(st.scenario.id, 'custom');
  assert.equal(st.scenario.custom.goal, 'aura');
  assert.equal(st.scenario.custom.target, 50);
  assert.equal(st.stats.lifeExpectancy, 78);
  assert.equal(st.stats.eqYoung, 48);
  assert.equal(st.stats.eqAdult, 61);
  assert.equal(st.stats.eqOld, 38);
  assert.equal(st.stats.workforcePct, 66);
  assert.equal(st.stats.desirability, 71);
  assert.equal(st.stats.aura, 64);
  assert.equal((await c.del(`/api/regions/${regionId}`)).status, 200);
});

test('snapshot: carica, elenco con didascalia, elimina e permessi', async () => {
  const c = new Client();
  const email = `e2e-snap-${uid}@example.com`;
  assert.equal((await c.post('/api/auth/register', { name: 'Snap E2E', email, password: 'password123' })).status, 200);
  const region = await c.post('/api/regions', { name: `Snap E2E ${uid}` });
  assert.equal(region.status, 200);
  const regionId = region.json.region.id;
  const geom = await c.get(`/api/regions/${regionId}`);
  const lot = geom.json.lots[0];
  const created = await c.post(`/api/regions/${regionId}/cities`, { name: 'Snapville', sector_x: lot.x, sector_y: lot.y });
  assert.equal(created.status, 200);
  const cityId = created.json.city.id;
  // immagine finta in base64 (PNG di 1 pixel)
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const bad = await c.post(`/api/cities/${cityId}/snapshots`, { data: 'not-base64!!', caption: 'x', size: 'small' });
  assert.equal(bad.status, 400);
  const badSize = await c.post(`/api/cities/${cityId}/snapshots`, { data: png, caption: 'x', size: 'giant' });
  assert.equal(badSize.status, 200);
  assert.equal(badSize.json.snapshot.size, 'medium');
  const saved = await c.post(`/api/cities/${cityId}/snapshots`, { data: png, caption: 'First skyline', size: 'small' });
  assert.equal(saved.status, 200);
  assert.equal(saved.json.snapshot.caption, 'First skyline');
  assert.equal(saved.json.snapshot.size, 'small');
  const snapId = saved.json.snapshot.id;
  assert.match(snapId, /^[0-9a-f-]{36}$/);
  const list = await c.get(`/api/cities/${cityId}/snapshots`);
  assert.equal(list.status, 200);
  assert.equal(list.json.snapshots.length, 2);
  assert.equal(list.json.snapshots[0].caption, 'First skyline');
  assert.equal(list.json.snapshots[0].data, png);
  assert.equal(list.json.snapshots[0].size, 'small');
  // un altro utente non vede né elimina gli snapshot
  const other = new Client();
  assert.equal((await other.post('/api/auth/register', { name: 'Altro', email: `e2e-snap-alt-${uid}@example.com`, password: 'password123' })).status, 200);
  assert.equal((await other.get(`/api/cities/${cityId}/snapshots`)).status, 404);
  assert.equal((await other.del(`/api/cities/${cityId}/snapshots/${snapId}`)).status, 404);
  // elimina lo snapshot
  assert.equal((await c.del(`/api/cities/${cityId}/snapshots/${snapId}`)).status, 200);
  const list2 = await c.get(`/api/cities/${cityId}/snapshots`);
  assert.equal(list2.json.snapshots.length, 1);
  assert.equal((await c.del(`/api/cities/${cityId}/snapshots/${snapId}`)).status, 404);
  assert.equal((await c.del(`/api/regions/${regionId}`)).status, 200);
});

test('pubblica sicurezza: disastro in corso, dialoghi nuovi e contatori restano nel salvataggio', async () => {
  const c = new Client();
  const email = `e2e-safety-${uid}@example.com`;
  assert.equal((await c.post('/api/auth/register', { name: 'Safety E2E', email, password: 'password123' })).status, 200);
  const region = await c.post('/api/regions', { name: `Safety E2E ${uid}` });
  assert.equal(region.status, 200);
  const regionId = region.json.region.id;
  const geom = await c.get(`/api/regions/${regionId}`);
  const lot = geom.json.lots[0];
  const created = await c.post(`/api/regions/${regionId}/cities`, {
    name: 'Harbor', sector_x: lot.x, sector_y: lot.y,
    options: { startYear: 1960, disasters: true },
  });
  assert.equal(created.status, 200);
  const cityId = created.json.city.id;
  const data = Buffer.from('mappa con incendi e disastro').toString('base64');
  const state = {
    ...baseFlow,
    version: 7,
    options: { mayor: 'Harbor', difficulty: 'normal', startYear: 1960, disasters: true, autoBudget: true, look: 'classic' },
    dialogs: ['disaster_toxic', 'disaster_locusts', 'disaster_junk', 'police_strike', 'fire_strike', 'disaster_whirlpool'],
    activeDisaster: { kind: 'disaster_locusts', r: 90, c: 92, days: 7 },
    stats: {
      population: 900, rci: [0.3, 0.1, 0.1], funds: 24000, date: { year: 1960, month: 4 },
      power: { supplied: 20, demand: 20, cap: 1200 }, water: { supplied: 18, demand: 18, cap: 700 },
      employed: 320, jobs: 340, traffic: 10, pollution: 9, landValue: 48, approval: 66, powered: 100, watered: 100,
      buildings: 24, income: 310, expenses: 260, history: [800, 900], grid: null, season: 'Spring',
      crime: 34, education: 40, garbage: 12, aura: 52, clean: 55, waterPollution: 6, garbageStored: 8, blackout: false,
      lifeExpectancy: 76, eqYoung: 40, eqAdult: 52, eqOld: 30, workforcePct: 58, desirability: 61,
      fires: 4, criminals: 18,
    },
  };
  const saved = await c.put(`/api/cities/${cityId}`, { data, state });
  assert.equal(saved.status, 200);
  const reloaded = await c.get(`/api/cities/${cityId}`);
  assert.equal(reloaded.status, 200);
  const st = reloaded.json.state;
  assert.deepEqual(st.dialogs, state.dialogs);
  assert.equal(st.activeDisaster.kind, 'disaster_locusts');
  assert.equal(st.activeDisaster.r, 90);
  assert.equal(st.activeDisaster.c, 92);
  assert.equal(st.activeDisaster.days, 7);
  assert.equal(st.stats.fires, 4);
  assert.equal(st.stats.criminals, 18);
  // un altro utente non vede la città
  const other = new Client();
  assert.equal((await other.post('/api/auth/register', { name: 'Altro safety', email: `e2e-safety-alt-${uid}@example.com`, password: 'password123' })).status, 200);
  assert.equal((await other.get(`/api/cities/${cityId}`)).status, 404);
  assert.equal((await c.del(`/api/regions/${regionId}`)).status, 200);
});

test('Building Architect Plus: progetto a blocchi, lista attiva e sostituzione restano nel salvataggio', async () => {
  const c = new Client();
  const email = `e2e-architect-${uid}@example.com`;
  assert.equal((await c.post('/api/auth/register', { name: 'Architect E2E', email, password: 'password123' })).status, 200);
  const region = await c.post('/api/regions', { name: `Architect E2E ${uid}` });
  assert.equal(region.status, 200);
  const regionId = region.json.region.id;
  const geom = await c.get(`/api/regions/${regionId}`);
  const lot = geom.json.lots[0];
  const created = await c.post(`/api/regions/${regionId}/cities`, { name: 'Blockville', sector_x: lot.x, sector_y: lot.y });
  assert.equal(created.status, 200);
  const cityId = created.json.city.id;
  const data = Buffer.from('mappa con progetto a blocchi').toString('base64');
  const design = {
    size: 3,
    blocks: [
      { p: 0, r: 0, c: 0, l: 0, m: 0, rot: 1 },
      { p: 0, r: 1, c: 1, l: 1, m: 3, rot: 2 },
      { p: 2, r: 2, c: 2, l: 2, m: 8, rot: 3 },
    ],
    decals: [{ p: 0, r: 0, c: 0, l: 0, d: 1, rot: 0 }],
    props: [{ r: 2, c: 0, k: 0, rot: 0 }],
  };
  const state = {
    ...baseFlow,
    version: 7,
    customBuildings: [{
      id: 0, name: 'Block Clinic', size: 3, height: 60, color: '#a4553e', accent: '#7a3a28',
      cost: 4000, upkeep: 100, jobs: 20, power: -20, water: -20, pollution: 0, landmark: false,
      architect: 'Ada', desc: 'A block clinic', design,
    }],
    replacements: { hospital: 0 },
    activeCustom: [0],
  };
  const saved = await c.put(`/api/cities/${cityId}`, { data, state });
  assert.equal(saved.status, 200);
  const reloaded = await c.get(`/api/cities/${cityId}`);
  assert.equal(reloaded.status, 200);
  const st = reloaded.json.state;
  assert.equal(st.customBuildings.length, 1);
  assert.equal(st.customBuildings[0].design.size, 3);
  assert.equal(st.customBuildings[0].design.blocks.length, 3);
  assert.equal(st.customBuildings[0].design.decals.length, 1);
  assert.equal(st.customBuildings[0].design.props.length, 1);
  assert.equal(st.customBuildings[0].architect, 'Ada');
  assert.equal(st.replacements.hospital, 0);
  assert.deepEqual(st.activeCustom, [0]);
  // un altro utente non vede la città
  const other = new Client();
  assert.equal((await other.post('/api/auth/register', { name: 'Altro architect', email: `e2e-architect-alt-${uid}@example.com`, password: 'password123' })).status, 200);
  assert.equal((await other.get(`/api/cities/${cityId}`)).status, 404);
  assert.equal((await c.del(`/api/regions/${regionId}`)).status, 200);
});

test('vicini e accordi: deal via API con collegamento presente o assente', async () => {
  const c = new Client();
  const email = `e2e-deals-${uid}@example.com`;
  assert.equal((await c.post('/api/auth/register', { name: 'Deals E2E', email, password: 'password123' })).status, 200);
  const region = await c.post('/api/regions', { name: `Deals E2E ${uid}` });
  assert.equal(region.status, 200);
  const regionId = region.json.region.id;
  const geom = await c.get(`/api/regions/${regionId}`);
  const pair = adjPair(geom.json.lots);
  assert.ok(pair, 'trovata una coppia di lotti adiacenti');
  const A = pair.a;
  const B = pair.b;
  const bd = borderInfo(pair);
  const ca = await c.post(`/api/regions/${regionId}/cities`, { name: 'Alfa', sector_x: A.x, sector_y: A.y, plot_w: A.w, plot_h: A.h });
  assert.equal(ca.status, 200);
  const cityId = ca.json.city.id;
  const cb = await c.post(`/api/regions/${regionId}/cities`, { name: 'Beta', sector_x: B.x, sector_y: B.y });
  assert.equal(cb.status, 200);
  const data = Buffer.from('mappa con accordi').toString('base64');
  // solo strada al confine: i rifiuti si possono trattare, energia e acqua no
  const roadState = {
    ...baseFlow, version: 7,
    connections: [{ dir: bd.dirA, kind: 'road', neighborX: B.x, neighborY: B.y, tiles: [bd.tileA] }],
    contracts: [],
  };
  assert.equal((await c.put(`/api/cities/${cityId}`, { data, state: roadState })).status, 200);
  const nbRoad = await c.get(`/api/cities/${cityId}`);
  const nRoad = nbRoad.json.neighbors.find((n) => n.sector_x === B.x && n.sector_y === B.y);
  assert.deepEqual(nRoad.connections, { power: false, water: false, garbage: true });
  assert.deepEqual(nRoad.deals, []);
  const noPower = await c.post(`/api/cities/${cityId}/deals`, { neighborX: B.x, neighborY: B.y, resource: 'power', mode: 'sell' });
  assert.equal(noPower.status, 400);
  assert.match(noPower.json.error, /power line/i);
  const noWater = await c.post(`/api/cities/${cityId}/deals`, { neighborX: B.x, neighborY: B.y, resource: 'water', mode: 'buy' });
  assert.equal(noWater.status, 400);
  assert.match(noWater.json.error, /water pipe/i);
  const garOk = await c.post(`/api/cities/${cityId}/deals`, { neighborX: B.x, neighborY: B.y, resource: 'garbage', mode: 'sell' });
  assert.equal(garOk.status, 200);
  assert.equal(garOk.json.ok, true);
  assert.equal(garOk.json.deal.resource, 'garbage');
  assert.equal(garOk.json.deal.mode, 'sell');
  assert.equal(garOk.json.deal.daysLeft, 96);
  // aggiungo linea elettrica e tubo: ora passano energia e acqua
  const wiredState = {
    ...roadState,
    connections: [
      ...roadState.connections,
      { dir: bd.dirA, kind: 'wire', neighborX: B.x, neighborY: B.y, tiles: [bd.tileA] },
      { dir: bd.dirA, kind: 'pipe', neighborX: B.x, neighborY: B.y, tiles: [bd.tileA] },
    ],
  };
  assert.equal((await c.put(`/api/cities/${cityId}`, { data, state: wiredState })).status, 200);
  const wired = await c.get(`/api/cities/${cityId}`);
  assert.deepEqual(wired.json.neighbors.find((n) => n.sector_x === B.x).connections, { power: true, water: true, garbage: true });
  const powOk = await c.post(`/api/cities/${cityId}/deals`, { neighborX: B.x, neighborY: B.y, resource: 'power', mode: 'sell' });
  assert.equal(powOk.status, 200);
  const watOk = await c.post(`/api/cities/${cityId}/deals`, { neighborX: B.x, neighborY: B.y, resource: 'water', mode: 'buy' });
  assert.equal(watOk.status, 200);
  assert.equal((await c.post(`/api/cities/${cityId}/deals`, { neighborX: B.x, neighborY: B.y, resource: 'garbage', mode: 'sell' })).status, 200);
  const afterDeals = await c.get(`/api/cities/${cityId}`);
  assert.equal(afterDeals.json.state.contracts.length, 3);
  assert.equal(afterDeals.json.neighbors.find((n) => n.sector_x === B.x).deals.length, 3);
  // chiusura con penale di 300 §
  const fundsBefore = afterDeals.json.state.funds;
  const term = await c.post(`/api/cities/${cityId}/deals`, { neighborX: B.x, neighborY: B.y, resource: 'power', mode: 'terminate' });
  assert.equal(term.status, 200);
  assert.equal(term.json.fee, 300);
  const afterTerm = await c.get(`/api/cities/${cityId}`);
  assert.equal(afterTerm.json.state.contracts.length, 2);
  assert.equal(afterTerm.json.state.funds, Math.max(0, fundsBefore - 300));
  // risorsa non valida, vicino inesistente e permessi di un altro utente
  assert.equal((await c.post(`/api/cities/${cityId}/deals`, { neighborX: B.x, neighborY: B.y, resource: 'oil', mode: 'sell' })).status, 400);
  assert.equal((await c.post(`/api/cities/${cityId}/deals`, { neighborX: 63, neighborY: 63, resource: 'power', mode: 'sell' })).status, 404);
  const other = new Client();
  assert.equal((await other.post('/api/auth/register', { name: 'Altro deals', email: `e2e-deals-alt-${uid}@example.com`, password: 'password123' })).status, 200);
  assert.equal((await other.post(`/api/cities/${cityId}/deals`, { neighborX: B.x, neighborY: B.y, resource: 'power', mode: 'sell' })).status, 404);
  assert.equal((await c.del(`/api/regions/${regionId}`)).status, 200);
});

test('scenario script: script a comandi, runtime e libreria restano nel salvataggio', async () => {
  const c = new Client();
  const email = `e2e-scenario-${uid}@example.com`;
  assert.equal((await c.post('/api/auth/register', { name: 'Scenario E2E', email, password: 'password123' })).status, 200);
  const region = await c.post('/api/regions', { name: `Scenario E2E ${uid}` });
  assert.equal(region.status, 200);
  const regionId = region.json.region.id;
  const geom = await c.get(`/api/regions/${regionId}`);
  const lot = geom.json.lots[0];
  const created = await c.post(`/api/regions/${regionId}/cities`, { name: 'Scriptville', sector_x: lot.x, sector_y: lot.y });
  assert.equal(created.status, 200);
  const cityId = created.json.city.id;
  const data = Buffer.from('mappa con scenario a script').toString('base64');
  const script = {
    addGoals: [
      { op: 'set', v: 'need', value: 2 },
      { op: 'goalAdd', id: 'wait', text: 'Hold approval for two days', target: { v: 'need' } },
    ],
    addRanks: [{ op: 'rankAdd', name: 'Tester', text: 'Followed the script' }],
    main: [
      { op: 'inc', v: 'days' },
      { op: 'get', v: 'ap', src: 'approval' },
      { op: 'if', cond: { a: { v: 'days' }, cmp: 'ge', b: { v: 'need' } }, ops: [{ op: 'goalDone', id: 'wait' }], elseOps: [{ op: 'goalDone', id: 'wait', ok: false }] },
      { op: 'ticker', text: 'Scenario news', priority: 'notable', max: 1 },
      { op: 'if', cond: { allGoals: true }, ops: [{ op: 'end', won: true, text: 'E2E script done' }] },
    ],
  };
  const libraryDef = {
    id: 'cs_e2e', name: 'Saved Scenario', brief: 'Reach 60 approval', goal: 'approval', target: 60,
    months: 24, reward: 2000, medal: 'bronze', presenter: 'Advisor', resultsText: 'Library script done',
    script: {
      addGoals: [{ op: 'goalAdd', id: 'ap', text: 'Reach 60 approval', target: 60 }],
      addRanks: [],
      main: [{ op: 'get', v: 'ap', src: 'approval' }, { op: 'if', cond: { a: { v: 'ap' }, cmp: 'ge', b: 60 }, ops: [{ op: 'goalDone', id: 'ap' }] }],
    },
  };
  const state = {
    ...baseFlow,
    version: 7,
    funds: 30000,
    scenario: {
      id: 'custom', started: 10, status: 'active',
      custom: {
        id: 'custom', name: 'Scripted E2E', brief: 'Hold for two days', goal: 'approval', target: 50,
        months: 24, reward: 4000, medal: 'silver', presenter: 'Advisor', resultsText: 'E2E script done', script,
      },
    },
    scenarioRuntime: {
      vars: { days: 1, need: 2 },
      goals: [{ id: 'wait', text: 'Hold approval for two days', target: 2, done: false }],
      ranks: [{ name: 'Tester', text: 'Followed the script' }],
      tickers: { 'main.3': 1 },
      timers: { 'main.3': -1 },
      started: true, result: null, ended: null, dialogText: 'Welcome, mayor', dialogPresenter: 'Advisor',
    },
    scenarioLibrary: [libraryDef],
  };
  const saved = await c.put(`/api/cities/${cityId}`, { data, state });
  assert.equal(saved.status, 200);
  const reloaded = await c.get(`/api/cities/${cityId}`);
  assert.equal(reloaded.status, 200);
  const st = reloaded.json.state;
  assert.equal(st.scenario.id, 'custom');
  assert.equal(st.scenario.custom.name, 'Scripted E2E');
  assert.equal(st.scenario.custom.presenter, 'Advisor');
  assert.equal(st.scenario.custom.resultsText, 'E2E script done');
  assert.equal(st.scenario.custom.script.addGoals.length, 2);
  assert.equal(st.scenario.custom.script.addRanks.length, 1);
  assert.equal(st.scenario.custom.script.main.length, 5);
  assert.equal(st.scenario.custom.script.main[2].cond.a.v, 'days');
  assert.equal(st.scenarioRuntime.started, true);
  assert.equal(st.scenarioRuntime.vars.days, 1);
  assert.equal(st.scenarioRuntime.vars.need, 2);
  assert.equal(st.scenarioRuntime.goals.length, 1);
  assert.equal(st.scenarioRuntime.goals[0].text, 'Hold approval for two days');
  assert.equal(st.scenarioRuntime.goals[0].done, false);
  assert.equal(st.scenarioRuntime.ranks[0].name, 'Tester');
  assert.equal(st.scenarioRuntime.tickers['main.3'], 1);
  assert.equal(st.scenarioRuntime.timers['main.3'], -1);
  assert.equal(st.scenarioRuntime.dialogText, 'Welcome, mayor');
  assert.equal(st.scenarioRuntime.dialogPresenter, 'Advisor');
  assert.equal(st.scenarioLibrary.length, 1);
  assert.equal(st.scenarioLibrary[0].id, 'cs_e2e');
  assert.equal(st.scenarioLibrary[0].script.main.length, 2);
  assert.equal(st.scenarioLibrary[0].script.addGoals[0].target, 60);
  // un altro utente non vede la città con lo scenario
  const other = new Client();
  assert.equal((await other.post('/api/auth/register', { name: 'Altro scenario', email: `e2e-scenario-alt-${uid}@example.com`, password: 'password123' })).status, 200);
  assert.equal((await other.get(`/api/cities/${cityId}`)).status, 404);
  assert.equal((await c.del(`/api/regions/${regionId}`)).status, 200);
});

test('Exchange: carica città, scenari ed edifici, cerca, scarica, importa e cancella', async () => {
  const anon = new Client();
  assert.equal((await anon.get('/api/exchange')).status, 401);
  assert.equal((await anon.post('/api/exchange', { kind: 'scenario' })).status, 401);
  const c = new Client();
  const email = `e2e-exchange-${uid}@example.com`;
  assert.equal((await c.post('/api/auth/register', { name: 'Exchange E2E', email, password: 'password123' })).status, 200);
  const tag = `x${uid.slice(-5)}`;
  const region = await c.post('/api/regions', { name: `Exchange E2E ${uid}` });
  assert.equal(region.status, 200);
  const regionId = region.json.region.id;
  const geom = await c.get(`/api/regions/${regionId}`);
  const lot = geom.json.lots.find((l) => l.w === 1 && l.h === 1);
  assert.ok(lot, 'trovato un lotto 1×1');
  const created = await c.post(`/api/regions/${regionId}/cities`, { name: `Shareville ${tag}`, sector_x: lot.x, sector_y: lot.y });
  assert.equal(created.status, 200);
  const cityId = created.json.city.id;
  const blob = makeCityBlob(1, 1);
  const script = {
    addGoals: [{ op: 'goalAdd', id: 'ap', text: 'Reach 55 approval', target: 55 }],
    addRanks: [{ op: 'rankAdd', name: 'Sharer', text: 'Shared a scenario' }],
    main: [
      { op: 'get', v: 'ap', src: 'approval' },
      { op: 'if', cond: { a: { v: 'ap' }, cmp: 'ge', b: 55 }, ops: [{ op: 'goalDone', id: 'ap' }] },
    ],
  };
  const scenarioDef = {
    id: 'custom', name: `Exchange Script ${tag}`, brief: 'Share the script', goal: 'approval', target: 55,
    months: 24, reward: 6000, medal: 'silver', presenter: 'Advisor', resultsText: 'Shared done.', script,
  };
  const buildingDef = {
    name: `Exchange Clinic ${tag}`, size: 2, height: 70, color: '#f0e0c0', accent: '#3f7fb0',
    cost: 1500, upkeep: 30, jobs: 40, power: -10, water: -10, pollution: 0.05, landmark: false,
  };
  const state = {
    ...baseFlow,
    version: 7,
    funds: 30000,
    year: 3000,
    month: 4,
    generated: 120,
    stats: { population: 320 },
    customBuildings: [{ id: 0, ...buildingDef }],
    scenario: { id: 'custom', started: 4, status: 'active', custom: scenarioDef },
    scenarioLibrary: [{
      id: 'cs_ex', name: 'Library Share', brief: 'Reach 60 approval', goal: 'approval', target: 60,
      months: 24, reward: 2000, medal: 'bronze',
      script: { addGoals: [{ op: 'goalAdd', id: 'ap', text: 'Reach 60 approval', target: 60 }], addRanks: [], main: [] },
    }],
  };
  const saved = await c.put(`/api/cities/${cityId}`, { data: blob, state });
  assert.equal(saved.status, 200);

  // caricamenti: scenario con script (M3K1-S2-), edificio e città
  const scenarioCode = 'M3K1-S2-' + Buffer.from(JSON.stringify(scenarioDef)).toString('base64');
  const buildingCode = 'M3K1-B-' + Buffer.from(JSON.stringify(buildingDef)).toString('base64');
  const upScenario = await c.post('/api/exchange', {
    kind: 'scenario', name: `Exchange Script ${tag}`, description: 'A scripted challenge', payload: { code: scenarioCode },
  });
  assert.equal(upScenario.status, 200);
  assert.equal(upScenario.json.item.kind, 'scenario');
  assert.equal(upScenario.json.item.summary.script, true);
  assert.equal(upScenario.json.item.mine, true);
  assert.ok(upScenario.json.item.payload === undefined);
  const upBuilding = await c.post('/api/exchange', {
    kind: 'building', name: `Exchange Clinic ${tag}`, description: 'A small clinic', payload: { code: buildingCode },
  });
  assert.equal(upBuilding.status, 200);
  assert.equal(upBuilding.json.item.summary.size, 2);
  const upCity = await c.post('/api/exchange', {
    kind: 'city', name: `Shareville ${tag}`, description: 'My town', payload: { blob, state, plotW: 1, plotH: 1 },
  });
  assert.equal(upCity.status, 200);
  assert.equal(upCity.json.item.summary.population, 320);
  assert.equal(upCity.json.item.summary.plotW, 1);
  // caricamenti non validi
  assert.equal((await c.post('/api/exchange', { kind: 'scenario', name: 'X', payload: { code: scenarioCode } })).status, 400);
  assert.equal((await c.post('/api/exchange', { kind: 'scenario', name: 'Broken code', payload: { code: 'M3K1-X-abc' } })).status, 400);
  assert.equal((await c.post('/api/exchange', { kind: 'building', name: 'Bad tower', payload: { code: 'M3K1-B-' + Buffer.from(JSON.stringify({ ...buildingDef, name: 'X' })).toString('base64') } })).status, 400);
  assert.equal((await c.post('/api/exchange', { kind: 'city', name: 'Wrong lot', payload: { blob, state, plotW: 2, plotH: 1 } })).status, 400);
  assert.equal((await c.post('/api/exchange', { kind: 'road', name: 'Road', payload: {} })).status, 400);

  // elenco, ricerca e pagina
  const listAll = await c.get('/api/exchange');
  assert.equal(listAll.status, 200);
  const mine = listAll.json.items.filter((it) => it.mine);
  assert.equal(mine.length, 3);
  const listScenarios = await c.get(`/api/exchange?kind=scenario&q=${tag}`);
  assert.equal(listScenarios.status, 200);
  assert.equal(listScenarios.json.items.length, 1);
  assert.equal(listScenarios.json.items[0].name, `Exchange Script ${tag}`);
  assert.equal(listScenarios.json.items[0].author, 'Exchange E2E');
  const listEmpty = await c.get('/api/exchange?q=zzzz');
  assert.equal(listEmpty.json.items.length, 0);
  const listWide = await c.get('/api/exchange?q=%25');
  assert.equal(listWide.status, 200);
  assert.equal(listWide.json.items.length, 0);

  // dettaglio con codice e contatore dei download
  const scenarioId = upScenario.json.item.id;
  const detail1 = await c.get(`/api/exchange/${scenarioId}?count=1`);
  assert.equal(detail1.status, 200);
  const returnedScenario = detail1.json.item.payload.code;
  assert.ok(returnedScenario.startsWith('M3K1-S2-'));
  const decodedScenario = JSON.parse(Buffer.from(returnedScenario.slice('M3K1-S2-'.length), 'base64').toString('utf8'));
  assert.equal(decodedScenario.name, `Exchange Script ${tag}`);
  assert.equal(decodedScenario.presenter, 'Advisor');
  assert.equal(decodedScenario.resultsText, 'Shared done.');
  assert.equal(decodedScenario.script.addGoals.length, 1);
  assert.equal(decodedScenario.script.main.length, 2);
  assert.equal(detail1.json.item.downloads, 1);
  const detail2 = await c.get(`/api/exchange/${scenarioId}?count=1`);
  assert.equal(detail2.json.item.downloads, 2);
  const detailPlain = await c.get(`/api/exchange/${scenarioId}`);
  assert.equal(detailPlain.json.item.downloads, 2);
  const buildingDetail = await c.get(`/api/exchange/${upBuilding.json.item.id}`);
  const returnedBuilding = buildingDetail.json.item.payload.code;
  assert.ok(returnedBuilding.startsWith('M3K1-B-'));
  const decodedBuilding = JSON.parse(Buffer.from(returnedBuilding.slice('M3K1-B-'.length), 'base64').toString('utf8'));
  assert.equal(decodedBuilding.name, `Exchange Clinic ${tag}`);
  assert.equal(decodedBuilding.cost, 1500);
  assert.equal((await c.get('/api/exchange/00000000-0000-0000-0000-000000000000')).status, 404);
  assert.equal((await c.get('/api/exchange/not-a-uuid')).status, 400);

  // import di una città condivisa in un'altra regione
  const region2 = await c.post('/api/regions', { name: `Exchange Import ${uid}` });
  assert.equal(region2.status, 200);
  const region2Id = region2.json.region.id;
  const geom2 = await c.get(`/api/regions/${region2Id}`);
  const lot2 = geom2.json.lots.find((l) => l.w === 1 && l.h === 1);
  assert.ok(lot2, 'trovato un lotto 1×1 nella seconda regione');
  const cityExchangeId = upCity.json.item.id;
  const imp = await c.post(`/api/regions/${region2Id}/cities/import`, {
    exchangeId: cityExchangeId, sector_x: lot2.x, sector_y: lot2.y,
  });
  assert.equal(imp.status, 200);
  assert.equal(imp.json.city.name, `Shareville ${tag}`);
  assert.equal(imp.json.city.plot_w, 1);
  const importedId = imp.json.city.id;
  const imported = await c.get(`/api/cities/${importedId}`);
  assert.equal(imported.status, 200);
  assert.equal(imported.json.name, `Shareville ${tag}`);
  assert.equal(imported.json.state.funds, 30000);
  assert.equal(imported.json.state.customBuildings.length, 1);
  assert.equal(imported.json.state.customBuildings[0].name, `Exchange Clinic ${tag}`);
  assert.equal(imported.json.state.scenarioLibrary[0].id, 'cs_ex');
  assert.deepEqual(imported.json.state.connections, []);
  assert.deepEqual(imported.json.state.contracts, []);
  assert.ok(imported.json.data, 'mappa importata');
  assert.equal((await c.get(`/api/exchange/${cityExchangeId}`)).json.item.downloads, 1);
  // stesso lotto occupato e città malformate
  const again = await c.post(`/api/regions/${region2Id}/cities/import`, {
    exchangeId: cityExchangeId, sector_x: lot2.x, sector_y: lot2.y,
  });
  assert.equal(again.status, 409);
  assert.equal((await c.post(`/api/regions/${region2Id}/cities/import`, { exchangeId: scenarioId, sector_x: lot2.x, sector_y: lot2.y })).status, 404);
  assert.equal((await c.post(`/api/regions/${region2Id}/cities/import`, { exchangeId: 'bad', sector_x: lot2.x, sector_y: lot2.y })).status, 400);

  // permessi: un altro utente vede gli elementi, non li cancella e può importare la città
  const other = new Client();
  assert.equal((await other.post('/api/auth/register', { name: 'Altro exchange', email: `e2e-exchange-alt-${uid}@example.com`, password: 'password123' })).status, 200);
  const otherList = await other.get(`/api/exchange?q=Shareville+${tag}`);
  assert.equal(otherList.status, 200);
  assert.equal(otherList.json.items.some((it) => it.id === cityExchangeId && it.mine === false), true);
  assert.equal((await other.del(`/api/exchange/${cityExchangeId}`)).status, 404);
  const otherRegion = await other.post('/api/regions', { name: `Altro exchange ${uid}` });
  const otherRegionId = otherRegion.json.region.id;
  const otherGeom = await other.get(`/api/regions/${otherRegionId}`);
  const otherLot = otherGeom.json.lots.find((l) => l.w === 1 && l.h === 1);
  const otherImp = await other.post(`/api/regions/${otherRegionId}/cities/import`, {
    exchangeId: cityExchangeId, sector_x: otherLot.x, sector_y: otherLot.y,
  });
  assert.equal(otherImp.status, 200);
  // il proprietario cancella
  assert.equal((await c.del(`/api/exchange/${scenarioId}`)).status, 200);
  assert.equal((await c.get(`/api/exchange/${scenarioId}`)).status, 404);
  assert.equal((await c.del(`/api/exchange/${scenarioId}`)).status, 404);
  assert.equal((await c.del(`/api/regions/${regionId}`)).status, 200);
  assert.equal((await c.del(`/api/regions/${region2Id}`)).status, 200);
  assert.equal((await other.del(`/api/regions/${otherRegionId}`)).status, 200);
});
