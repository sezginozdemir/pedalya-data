import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { buildRoute, memberWays, namedRoutes, routeInfo } from '../server/bike-routes.mjs';
import { buildPacks } from '../server/packs.mjs';
import { openStore } from '../server/store.mjs';

const route = (extra) => ({ type: 'route', route: 'bicycle', ...extra });

test('adli bisiklet rotalari secilir', () => {
  assert.deepEqual(routeInfo(route({ name: ' Via Po ', ref: 'VP', network: 'ncn' })), { name: 'Via Po', ref: 'VP', network: 'ncn' });
  assert.deepEqual(routeInfo(route({ ref: 'EV8', network: 'icn' })), { name: 'EV8', ref: 'EV8', network: 'icn' });
  assert.equal(routeInfo({ type: 'superroute', route: 'bicycle', name: 'Uzun' }).network, null);
  assert.equal(routeInfo(route({ ref: '3', network: 'lcn' })), null);
  assert.equal(routeInfo(route({})), null);
  assert.equal(routeInfo(route({ name: 'Plan', state: 'proposed' })), null);
  assert.equal(routeInfo(route({ name: '12-45', 'network:type': 'node_network' })), null);
  assert.equal(routeInfo({ type: 'route', route: 'hiking', name: 'Yuruyus' }), null);
});

test('ust rotanin yollari alt iliskilerden toplanir, dongu ve tekrar sorun olmaz', () => {
  const relations = new Map([
    [1, { wayIds: [10], relationIds: [2, 3, 99] }],
    [2, { wayIds: [11, 10], relationIds: [1] }],
    [3, { wayIds: [12], relationIds: [] }],
  ]);
  assert.deepEqual(memberWays(1, relations), [10, 11, 12]);
});

test('ayni adli veya numarali etaplar ust rotada kalir, farkli rotalar ayrilir', () => {
  const relation = (id, tags, relationIds = []) => [id, { id, tags: route(tags), wayIds: [id * 10], relationIds }];
  const routes = namedRoutes(new Map([
    relation(1, { name: 'Gol Rotasi', ref: '9', network: 'ncn' }, [2, 3, 4]),
    relation(2, { name: 'Gol Rotasi', ref: '9', network: 'ncn' }),
    relation(3, { name: 'Percorso del lago', ref: '9;EV5', network: 'ncn' }),
    relation(4, { name: 'Bag Yolu', ref: '40', network: 'rcn' }),
  ]));
  assert.deepEqual(routes.map((r) => r.id), [1, 4]);
  assert.deepEqual(routes[0].wayIds, [10, 20, 30, 40]);
});

// 1..5 numarali dugumler kuzeye dogru yaklasik 2,2 km arayla
const coordOf = (ref) => (ref > 5 ? null : [45 + ref * 0.02, 7]);

test('uye yollar tek cizgide birlesir; uzunluk ve sinirlar cikar', () => {
  const info = { name: 'Deneme', ref: null, network: 'rcn' };
  const built = buildRoute(7, info, [Float64Array.of(1, 2, 3), Float64Array.of(5, 4, 3), Float64Array.of(6, 7)], coordOf);
  assert.equal(JSON.parse(built.lines).length, 1);
  assert.equal(built.name, 'Deneme');
  assert.equal(built.km, 8.9);
  assert.deepEqual([built.south, built.north, built.west, built.east], [45.02, 45.1, 7, 7]);
});

test('cok kisa rota atilir', () => {
  assert.equal(buildRoute(8, { name: 'Kisa' }, [Float64Array.of(1, 2)], coordOf), null);
});

test('rotalar depodan pakete tasinir', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'pedalya-routes-'));
  const store = openStore(path.join(dir, 'places.db'));
  const poi = { id: 'node/1', cat: 'shop', name: 'A', lat: 45, lon: 7, phone: null, website: null, hours: null, address: null, repair: false, rental: false, pump: false };
  const saved = buildRoute(7, { name: 'Deneme', ref: 'D', network: 'rcn' }, [Float64Array.of(1, 2, 3, 4, 5)], coordOf);
  store.replaceRegion({ id: 'x', name: 'X', countries: [], dataDate: '2026-11-30' }, [poi], [], [saved]);
  const manifest = await buildPacks({ store, community: { apply: (items) => items }, dir: path.join(dir, 'packs') });
  store.close();

  assert.equal(manifest.packs[0].routeCount, 1);
  const db = new DatabaseSync(path.join(dir, 'packs', 'x.db'));
  const rows = db.prepare('SELECT * FROM routes').all().map((row) => ({ ...row }));
  db.close();
  rmSync(dir, { recursive: true, force: true });
  assert.deepEqual(rows, [saved]);
});
