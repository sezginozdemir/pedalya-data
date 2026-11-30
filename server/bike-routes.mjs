// Adli bisiklet rotalari: OSM'deki route=bicycle iliskileri (EuroVelo, ulusal ve bolgesel rotalar).
import { chainWays, encodePolyline, pathLengthKm, simplify } from './cycle.mjs';

const TOLERANCE_DEGREES = 0.0002; // Yaklasik 20 m; rota tarifine yeter, paket kucuk kalir
export const MIN_ROUTE_KM = 3;
const NETWORKS = ['icn', 'ncn', 'rcn', 'lcn']; // uluslararasi, ulusal, bolgesel, yerel

export const isBikeRoute = (t) => t.route === 'bicycle' && (t.type === 'route' || t.type === 'superroute');

// Listeye girecek rotanin adi; planlanan rotalar ve kavsak numarali ag parcalari (NL, BE) girmez
export function routeInfo(t) {
  if (!isBikeRoute(t) || t.state === 'proposed' || t['network:type'] === 'node_network') return null;
  const network = NETWORKS.includes(t.network) ? t.network : null;
  const ref = t.ref?.trim() || null;
  // Yalniz numarasi olan yerel rota ("3") listede bir sey anlatmaz
  const name = t.name?.trim() || (network && network !== 'lcn' ? ref : null);
  return name ? { name, ref, network } : null;
}

// Ust rotalar (superroute) yollari alt iliskilerinde tutar
export function memberWays(id, relations) {
  const ways = new Set();
  const seen = new Set();
  const stack = [id];
  while (stack.length) {
    const next = stack.pop();
    const relation = relations.get(next);
    if (!relation || seen.has(next)) continue;
    seen.add(next);
    for (const way of relation.wayIds) ways.add(way);
    for (let i = relation.relationIds.length - 1; i >= 0; i--) stack.push(relation.relationIds[i]);
  }
  return [...ways];
}

// Bir yol birden cok numara tasiyabilir: "3;EV5"
const sharesRef = (a, b) => !!a && !!b && a.split(';').some((ref) => b.split(';').includes(ref));

// Ayni rotanin etaplari (ayni adli veya ayni numarali alt iliskiler) listeyi doldurmasin: yalnizca ust rota kalir
export function namedRoutes(relations) {
  const named = new Map();
  for (const r of relations.values()) {
    const info = routeInfo(r.tags);
    if (info) named.set(r.id, info);
  }
  const stages = new Set();
  for (const [id, info] of named) {
    for (const childId of relations.get(id).relationIds) {
      const child = named.get(childId);
      if (!child || childId === id) continue;
      if (child.name === info.name || (child.network === info.network && sharesRef(info.ref, child.ref))) stages.add(childId);
    }
  }
  return [...named]
    .filter(([id]) => !stages.has(id))
    .map(([id, info]) => ({ id, info, wayIds: memberWays(id, relations) }));
}

// wayRefs: uye yollarin dugum dizileri. Uzunluk, dosyadaki (ulke icindeki) cizgiden hesaplanir.
export function buildRoute(id, info, wayRefs, coordOf) {
  const ways = wayRefs.filter((refs) => refs.length > 1).map((refs) => ({ id, kind: 'route', refs }));
  const bounds = { south: Infinity, west: Infinity, north: -Infinity, east: -Infinity };
  const lines = [];
  let km = 0;
  for (const chain of chainWays(ways, Infinity)) {
    const points = simplify(Array.from(chain.refs, coordOf).filter(Boolean), TOLERANCE_DEGREES);
    if (points.length < 2) continue;
    km += pathLengthKm(points);
    for (const [lat, lon] of points) {
      bounds.south = Math.min(bounds.south, lat); bounds.north = Math.max(bounds.north, lat);
      bounds.west = Math.min(bounds.west, lon); bounds.east = Math.max(bounds.east, lon);
    }
    lines.push(encodePolyline(points));
  }
  if (km < MIN_ROUTE_KM) return null;
  return { id, ...info, km: Math.round(km * 10) / 10, ...bounds, lines: JSON.stringify(lines) };
}
