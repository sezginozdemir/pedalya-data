import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isPoi, normalize } from '../server/poi.mjs';

test('sadece bisiklet noktalari secilir', () => {
  assert.ok(isPoi({ shop: 'bicycle' }, 'node'));
  assert.ok(isPoi({ 'service:bicycle:repair': 'yes', shop: 'sports' }, 'way'));
  assert.ok(isPoi({ leisure: 'park', name: 'Park' }, 'relation'));
  assert.ok(!isPoi({ leisure: 'park' }, 'way')); // Isimsiz park alinmaz
  assert.ok(!isPoi({ amenity: 'drinking_water' }, 'way')); // Su sadece nokta olarak alinir
  assert.ok(!isPoi({ shop: 'bakery' }, 'node'));
});

test('kapandigi isaretli yerler alinmaz', () => {
  assert.ok(!isPoi({ shop: 'bicycle', disused: 'yes' }, 'node'));
  assert.ok(!isPoi({ shop: 'bicycle', abandoned: 'yes' }, 'node'));
  assert.ok(!isPoi({ shop: 'bicycle', opening_hours: 'off' }, 'node'));
  assert.ok(!isPoi({ 'disused:shop': 'bicycle' }, 'node'));
  assert.ok(isPoi({ shop: 'bicycle', opening_hours: 'Mo-Fr 09:00-18:00' }, 'node'));
});

test('etiketler uygulama noktasina donusur', () => {
  const p = normalize({
    type: 'node', id: 7, lat: 41, lon: 29,
    tags: { shop: 'bicycle', name: 'Pedal', 'contact:phone': '+90', 'addr:street': 'Cadde', 'addr:housenumber': '5', 'service:bicycle:repair': 'yes' },
  });
  assert.equal(p.id, 'node/7');
  assert.equal(p.cat, 'shop');
  assert.equal(p.phone, '+90');
  assert.equal(p.address, 'Cadde 5');
  assert.equal(p.repair, true);
});

test('herkese acik tuvaletler ve mola yerleri alinir', () => {
  const cat = (tags) => normalize({ type: 'node', id: 1, lat: 45, lon: 7, tags }).cat;
  assert.ok(isPoi({ amenity: 'toilets' }, 'way'));
  assert.ok(isPoi({ amenity: 'toilets', access: 'yes' }, 'node'));
  assert.ok(!isPoi({ amenity: 'toilets', access: 'customers' }, 'node'));
  assert.ok(isPoi({ tourism: 'picnic_site' }, 'way'));
  assert.ok(isPoi({ amenity: 'shelter', shelter_type: 'picnic_shelter' }, 'node'));
  assert.ok(!isPoi({ amenity: 'shelter', shelter_type: 'public_transport' }, 'node'));
  assert.ok(!isPoi({ amenity: 'shelter' }, 'node'));
  assert.ok(!isPoi({ tourism: 'picnic_site', access: 'private' }, 'node'));
  assert.ok(!isPoi({ amenity: 'bench' }, 'node'));

  assert.equal(cat({ amenity: 'toilets' }), 'toilet');
  assert.equal(cat({ tourism: 'picnic_site' }), 'rest');
  assert.equal(cat({ amenity: 'shelter', shelter_type: 'gazebo' }), 'rest');
  assert.equal(cat({ tourism: 'picnic_site', leisure: 'park', name: 'Park' }), 'park');
  assert.equal(cat({ tourism: 'picnic_site', leisure: 'park' }), 'rest');
  assert.equal(normalize({ type: 'node', id: 1, lat: 45, lon: 7, tags: { amenity: 'toilets', operator: 'Comune' } }).name, null);
});

test('konumsuz kayit atilir', () => {
  assert.equal(normalize({ type: 'way', id: 1, tags: { shop: 'bicycle' } }), null);
});

test('bisiklet park yerlerinden yalnizca anlamli olanlar alinir', () => {
  const rack = { amenity: 'bicycle_parking' };
  assert.ok(!isPoi(rack, 'node')); // Tek tek bisiklet standlari alinmaz
  assert.ok(!isPoi({ ...rack, capacity: '6' }, 'node'));
  assert.ok(isPoi({ ...rack, capacity: '40' }, 'node'));
  assert.ok(isPoi({ ...rack, name: 'Stazione Centrale' }, 'node'));
  assert.ok(isPoi({ ...rack, bicycle_parking: 'building' }, 'way'));
  assert.ok(isPoi({ ...rack, bicycle_parking: 'lockers' }, 'node'));
  assert.ok(!isPoi({ ...rack, capacity: '80', access: 'private' }, 'node'));
  assert.ok(!isPoi({ ...rack, capacity: '80', access: 'customers' }, 'node'));
  assert.equal(normalize({ type: 'node', id: 1, lat: 1, lon: 2, tags: { ...rack, capacity: '40' } }).cat, 'parking');
});

test('bisiklete acik sarj noktalari alinir', () => {
  const charger = { amenity: 'charging_station' };
  assert.ok(!isPoi(charger, 'node')); // Araba sarji
  assert.ok(!isPoi({ ...charger, bicycle: 'no' }, 'node'));
  assert.ok(!isPoi({ ...charger, bicycle: 'yes', access: 'private' }, 'node'));
  assert.ok(isPoi({ ...charger, bicycle: 'designated' }, 'node'));
  assert.equal(normalize({ type: 'node', id: 1, lat: 1, lon: 2, tags: { ...charger, bicycle: 'yes' } }).cat, 'charging');
});

test('tren istasyonlari alinir, metro ve turistik hatlar alinmaz', () => {
  const station = { railway: 'station', name: 'Porta Nuova' };
  assert.ok(isPoi(station, 'node'));
  assert.ok(isPoi({ railway: 'halt', name: 'Durak' }, 'node'));
  assert.ok(!isPoi({ railway: 'station' }, 'node')); // Adsiz
  for (const kind of ['subway', 'light_rail', 'funicular']) assert.ok(!isPoi({ ...station, station: kind }, 'node'), kind);
  assert.ok(!isPoi({ ...station, usage: 'tourism' }, 'node'));
  assert.ok(!isPoi({ railway: 'abandoned', name: 'Eski' }, 'node'));
  assert.equal(normalize({ type: 'node', id: 2, lat: 1, lon: 2, tags: station }).cat, 'station');
});
