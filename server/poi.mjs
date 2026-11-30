// OSM etiketlerinden uygulama noktasina donusum. Overpass ve PBF ice aktarimi ortak kullanir.

export const POI_QUERY = `nwr["shop"="bicycle"];nwr["service:bicycle:repair"="yes"];nwr["amenity"="bicycle_repair_station"];nwr["amenity"="bicycle_rental"];nwr["leisure"="park"]["name"];node["amenity"="drinking_water"];`;

// Kapandigi OSM'de isaretlenmis yerler. disused:shop gibi etiketler zaten eslesmez.
function isDefunct(t) {
  return t.disused === 'yes' || t.abandoned === 'yes' || t.closed === 'yes' ||
    t.demolished === 'yes' || /^(off|closed)$/i.test(t.opening_hours ?? '');
}

// Dunyada yaklasik 1 milyon bisiklet park yeri var; hepsi paketleri sisirir. Sadece anlamli olanlar alinir:
// adi olan, 20+ kapasiteli veya kapali/kilitli tipte olanlar. Yalnizca PBF aktariminda secilir (POI_QUERY'de yok).
function isNotableParking(t) {
  if (t.amenity !== 'bicycle_parking') return false;
  if (['private', 'no', 'customers', 'permit'].includes(t.access)) return false;
  return !!t.name || parseInt(t.capacity, 10) >= 20 || ['building', 'lockers', 'shed'].includes(t.bicycle_parking);
}

// E-bisiklet sarj noktasi: sarj istasyonlarinin cogu araba icindir, yalnizca bisiklete acik olanlar alinir
function isBikeCharging(t) {
  return t.amenity === 'charging_station' && ['yes', 'designated'].includes(t.bicycle) &&
    !['private', 'no'].includes(t.access);
}

// Tren istasyonlari ve duraklari; metro, tramvay benzeri hatlar ve turistik trenler alinmaz
function isTrainStation(t) {
  return ['station', 'halt'].includes(t.railway) && !!t.name && t.usage !== 'tourism' &&
    !['subway', 'light_rail', 'monorail', 'funicular', 'miniature', 'tram'].includes(t.station);
}

const CLOSED_TO_PUBLIC = ['private', 'no', 'customers', 'permit'];

const isToilet = (t) => t.amenity === 'toilets' && !CLOSED_TO_PUBLIC.includes(t.access);

// Mola yeri: piknik alani ya da siginak. Banklar sayisi yuzunden, otobus duraklari ise anlamsiz oldugu icin alinmaz.
function isRestSpot(t) {
  const shelter = t.amenity === 'shelter' && ['picnic_shelter', 'weather_shelter', 'gazebo'].includes(t.shelter_type);
  return (t.tourism === 'picnic_site' || shelter) && !CLOSED_TO_PUBLIC.includes(t.access);
}

// POI_QUERY ile ayni kural (park yerleri, sarj, istasyon, tuvalet ve mola yerleri yalnizca PBF aktarimindan gelir)
export function isPoi(t, type) {
  if (isDefunct(t)) return false;
  return isNotableParking(t) ||
    isBikeCharging(t) ||
    isTrainStation(t) ||
    isToilet(t) ||
    isRestSpot(t) ||
    t.shop === 'bicycle' ||
    t['service:bicycle:repair'] === 'yes' ||
    t.amenity === 'bicycle_repair_station' ||
    t.amenity === 'bicycle_rental' ||
    (t.leisure === 'park' && !!t.name) ||
    (t.amenity === 'drinking_water' && type === 'node');
}

function categorize(t) {
  if (t.amenity === 'bicycle_parking') return 'parking';
  if (isBikeCharging(t)) return 'charging';
  if (isTrainStation(t)) return 'station';
  if (t.amenity === 'bicycle_repair_station') return 'repair';
  if (t.amenity === 'bicycle_rental') return 'rental';
  if (t.amenity === 'drinking_water') return 'water';
  if (isToilet(t)) return 'toilet';
  if (t.leisure === 'park' && t.name) return 'park';
  if (isRestSpot(t)) return 'rest';
  return 'shop';
}

export function normalize(e) {
  const t = e.tags ?? {};
  const lat = e.lat ?? e.center?.lat;
  const lon = e.lon ?? e.center?.lon;
  if (lat == null || lon == null) return null;
  const street = [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' ');
  const cat = categorize(t);
  return {
    id: `${e.type}/${e.id}`,
    cat,
    // Tuvalet ve mola yerinde isletmeci adi ("belediye") baslik olarak yaniltir
    name: t.name ?? (cat === 'toilet' || cat === 'rest' ? null : t.brand ?? t.operator ?? null),
    lat, lon,
    phone: t.phone ?? t['contact:phone'] ?? null,
    website: t.website ?? t['contact:website'] ?? null,
    hours: t.opening_hours ?? null,
    address: [street, t['addr:district'] ?? t['addr:suburb'], t['addr:city']].filter(Boolean).join(', ') || null,
    repair: t['service:bicycle:repair'] === 'yes',
    rental: t['service:bicycle:rental'] === 'yes',
    pump: t['service:bicycle:pump'] === 'yes' || t.pump === 'yes',
  };
}
