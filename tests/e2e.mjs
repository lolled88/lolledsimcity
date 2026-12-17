// Test end-to-end delle API e della pagina pubblica (senza browser).
// Uso: BASE_URL=https://lolledsimcity.vercel.app node --test tests/e2e.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';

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

  const list = await c.get('/api/regions');
  assert.equal(list.status, 200);
  assert.ok(list.json.regions.some((r) => r.id === regionId && r.cities === 0));

  const c1 = await c.post(`/api/regions/${regionId}/cities`, { name: 'Alfa', sector_x: 7, sector_y: 7 });
  assert.equal(c1.status, 200);
  const cityId = c1.json.city.id;
  const c2 = await c.post(`/api/regions/${regionId}/cities`, { name: 'Beta', sector_x: 8, sector_y: 7 });
  assert.equal(c2.status, 200);
  const city2Id = c2.json.city.id;
  const dup = await c.post(`/api/regions/${regionId}/cities`, { name: 'Doppia', sector_x: 7, sector_y: 7 });
  assert.equal(dup.status, 409);
  const oob = await c.post(`/api/regions/${regionId}/cities`, { name: 'Fuori', sector_x: 32, sector_y: 0 });
  assert.equal(oob.status, 400);

  const detail = await c.get(`/api/regions/${regionId}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.json.region.id, regionId);
  assert.equal(detail.json.cities.length, 2);

  const city = await c.get(`/api/cities/${cityId}`);
  assert.equal(city.status, 200);
  assert.equal(city.json.data, null);
  assert.equal(city.json.neighbors.length, 1);
  assert.equal(city.json.neighbors[0].sector_x, 8);
  assert.equal(city.json.neighbors[0].id, city2Id);
  assert.equal(city.json.neighbors[0].name, 'Beta');
  assert.equal(city.json.state.deals.power, 0);

  const data = Buffer.from('salvataggio di prova').toString('base64');
  const linkedState = {
    ...baseFlow,
    connections: [{ dir: 'E', kind: 'road', neighborX: 8, neighborY: 7, neighborId: city2Id, neighborName: 'Beta', tiles: [{ row: 20, col: 255 }] }],
    scenario: { id: 'balanced', started: 10, status: 'active' },
    seenEvents: ['3001:new_year'],
    contracts: [{ neighborX: 8, neighborY: 7, neighborId: city2Id, neighborName: 'Beta', resource: 'power', mode: 'sell', daysLeft: 48, rate: 1 }],
    customBuildings: [{ id: 0, name: 'E2E Tower', size: 1, height: 70, color: '#f0e0c0', accent: '#3f7fb0', cost: 800, upkeep: 20, jobs: 30, power: 0, water: 0, pollution: 0, landmark: true }],
  };
  const saved = await c.put(`/api/cities/${cityId}`, { data, state: linkedState });
  assert.equal(saved.status, 200);
  assert.ok(saved.json.updated_at);

  const reloaded = await c.get(`/api/cities/${cityId}`);
  assert.equal(reloaded.json.data, data);
  assert.equal(reloaded.json.state.funds, 12345);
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
  assert.equal(reloaded.json.incoming.length, 0);

  // la città vicina vede il collegamento in arrivo e il pezzo di rete sul suo bordo
  const neighborCity = await c.get(`/api/cities/${city2Id}`);
  assert.equal(neighborCity.status, 200);
  assert.equal(neighborCity.json.incoming.length, 1);
  assert.equal(neighborCity.json.incoming[0].dir, 'W');
  assert.equal(neighborCity.json.incoming[0].kind, 'road');
  assert.equal(neighborCity.json.incoming[0].neighborName, 'Alfa');
  assert.deepEqual(neighborCity.json.incoming[0].tiles, [{ row: 20, col: 0 }]);

  // regione più grande: un settore lontano (30, 30) è valido
  const far = await c.post(`/api/regions/${regionId}/cities`, { name: 'Lontana', sector_x: 30, sector_y: 30 });
  assert.equal(far.status, 200);
  assert.equal(far.json.city.plot_w, 1);
  assert.equal(far.json.city.plot_h, 1);

  // lotti diversi di città: grande rettangolare 2×1 e controllo delle sovrapposizioni
  const gamma = await c.post(`/api/regions/${regionId}/cities`, { name: 'Gamma', sector_x: 12, sector_y: 12, plot_w: 2, plot_h: 1 });
  assert.equal(gamma.status, 200);
  assert.equal(gamma.json.city.plot_w, 2);
  assert.equal(gamma.json.city.plot_h, 1);
  const gammaId = gamma.json.city.id;
  const overlap = await c.post(`/api/regions/${regionId}/cities`, { name: 'Dentro', sector_x: 13, sector_y: 12 });
  assert.equal(overlap.status, 409);
  const gammaDetail = await c.get(`/api/regions/${regionId}`);
  const gammaRow = gammaDetail.json.cities.find((x) => x.id === gammaId);
  assert.equal(gammaRow.plot_w, 2);
  assert.equal(gammaRow.plot_h, 1);
  const gammaFull = await c.get(`/api/cities/${gammaId}`);
  assert.equal(gammaFull.json.plot_w, 2);
  assert.equal(gammaFull.json.plot_h, 1);
  // il lotto non deve uscire dalla regione
  const tooBig = await c.post(`/api/regions/${regionId}/cities`, { name: 'Enorme', sector_x: 31, sector_y: 2, plot_w: 2, plot_h: 1 });
  assert.equal(tooBig.status, 400);

  // vicino a est del lotto di Gamma: il confine lungo è condiviso e il collegamento entra dal suo lato ovest
  const delta = await c.post(`/api/regions/${regionId}/cities`, { name: 'Delta', sector_x: 14, sector_y: 12 });
  assert.equal(delta.status, 200);
  const deltaId = delta.json.city.id;
  const gammaConnected = await c.get(`/api/cities/${deltaId}`);
  assert.equal(gammaConnected.json.neighbors.length, 1);
  assert.equal(gammaConnected.json.neighbors[0].id, gammaId);
  assert.equal(gammaConnected.json.neighbors[0].plot_w, 2);
  const gammaSaveState = {
    ...baseFlow,
    connections: [{ dir: 'E', kind: 'road', neighborX: 14, neighborY: 12, neighborId: deltaId, neighborName: 'Delta', tiles: [{ row: 10, col: 511 }] }],
  };
  assert.equal((await c.put(`/api/cities/${gammaId}`, { data, state: gammaSaveState })).status, 200);
  const deltaIncoming = await c.get(`/api/cities/${deltaId}`);
  assert.equal(deltaIncoming.json.incoming.length, 1);
  assert.equal(deltaIncoming.json.incoming[0].dir, 'W');
  assert.equal(deltaIncoming.json.incoming[0].kind, 'road');
  assert.deepEqual(deltaIncoming.json.incoming[0].tiles, [{ row: 10, col: 0 }]);

  // reset di una città: mappa e stato ripartono da zero, nome e lotto restano
  assert.equal((await c.post(`/api/cities/${gammaId}/reset`)).status, 200);
  const gammaReset = await c.get(`/api/cities/${gammaId}`);
  assert.equal(gammaReset.json.data, null);
  assert.equal(gammaReset.json.state.funds, 30000);
  assert.equal(gammaReset.json.name, 'Gamma');
  assert.equal(gammaReset.json.plot_w, 2);
  // eliminazione di una città: il settore torna libero
  assert.equal((await c.del(`/api/cities/${deltaId}`)).status, 200);
  assert.equal((await c.get(`/api/cities/${deltaId}`)).status, 404);
  const afterDelete = await c.post(`/api/regions/${regionId}/cities`, { name: 'Delta bis', sector_x: 14, sector_y: 12 });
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
