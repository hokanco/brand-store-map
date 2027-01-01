import type { Brand, Store } from '../types';

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

interface OverpassResponse {
  elements: OverpassElement[];
}

interface CacheEntry {
  timestamp: number;
  stores: Store[];
}

const CACHE_TTL_MS = 1000 * 60 * 5; // 5 minutes
const cache = new Map<string, CacheEntry>();

function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’`´]/g, '')
    .replace(/[\u3041-\u3096]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) + 0x60)
    )
    .replace(/[\s・\-_/+&]/g, '')
    .trim();
}

function buildSearchTerms(brand: Brand): string[] {
  const terms = new Set<string>();
  const en = normalizeForMatch(brand.nameEn);
  const ja = normalizeForMatch(brand.nameJa);
  // Avoid ultra-short ambiguous terms (like 2-char strings matching unrelated words)
  if (en.length >= 3) terms.add(en);
  if (ja.length >= 2) terms.add(ja);

  // Add helpful brand aliases for well-known Japanese retail names
  if (brand.id === 'muji') {
    terms.add('無印良品');
    terms.add('muji');
  } else if (brand.id === 'beauty-and-youth') {
    terms.add('beautyandyouth');
    terms.add('ビューティーユース');
  } else if (brand.id === 'sense-of-place') {
    terms.add('senseofplace');
    terms.add('センスオブプレイス');
  } else if (brand.id === 'items-urbanresearch') {
    terms.add('itemsurbanresearch');
  } else if (brand.id === 'oriental-traffic') {
    terms.add('orientaltraffic');
    terms.add('オリエンタルトラフィック');
  } else if (brand.id === 'loccitane') {
    terms.add('loccitane');
    terms.add('ロクシタン');
  } else if (brand.id === 'adam-et-rope') {
    terms.add('adametrope');
    terms.add('アダムエロペ');
  } else if (brand.id === 'salon-adam-et-rope') {
    terms.add('salonadametrope');
  } else if (brand.id === 'idee') {
    terms.add('idee');
    terms.add('イデー');
  }

  return Array.from(terms);
}

function buildAddress(tags: Record<string, string>): string {
  const parts = [
    tags['addr:province'],
    tags['addr:city'],
    tags['addr:suburb'] ?? tags['addr:quarter'],
    tags['addr:neighbourhood'],
    tags['addr:block_number'],
    tags['addr:housenumber'],
  ].filter(Boolean);

  if (parts.length > 0) return parts.join(' ');
  if (tags['addr:full']) return tags['addr:full'];
  return 'OpenStreetMap（詳細住所未登録）';
}

function matchBrand(
  tags: Record<string, string>,
  brandMatchers: { brand: Brand; terms: string[] }[]
): Brand | null {
  const candidates = [
    tags.name,
    tags['name:ja'],
    tags['name:en'],
    tags.brand,
    tags['brand:ja'],
    tags['brand:en'],
    tags.operator,
  ]
    .filter((v): v is string => Boolean(v))
    .map(normalizeForMatch)
    .filter((v) => v.length >= 2);

  if (candidates.length === 0) return null;

  for (const matcher of brandMatchers) {
    for (const term of matcher.terms) {
      for (const candidate of candidates) {
        if (candidate === term || candidate.includes(term)) {
          return matcher.brand;
        }
      }
    }
  }

  return null;
}

function buildCacheKey(lat: number, lng: number, radiusKm: number): string {
  // Round to ~100m grid so tiny GPS jitter reuses cached Overpass data
  return `${lat.toFixed(3)},${lng.toFixed(3)},${radiusKm}`;
}

/**
 * OpenStreetMap Overpass API から指定中心点・半径内の実店舗を取得する（完全無料・APIキー不要）
 */
export async function fetchStoresFromOverpass(
  center: { lat: number; lng: number },
  radiusKm: number,
  allBrands: Brand[],
  selectedBrandIds: string[],
  forceRefresh = false
): Promise<Store[]> {
  const cacheKey = buildCacheKey(center.lat, center.lng, radiusKm);
  const cached = cache.get(cacheKey);
  const now = Date.now();

  let matchedStores: Store[];

  if (!forceRefresh && cached && now - cached.timestamp < CACHE_TTL_MS) {
    matchedStores = cached.stores;
  } else {
    const radiusMeters = Math.round(radiusKm * 1000);
    // Fetch all tagged shop nodes/ways in a single fast request and match brands locally
    const overpassQuery = `
[out:json][timeout:18];
(
  node["shop"]["name"](around:${radiusMeters},${center.lat},${center.lng});
  way["shop"]["name"](around:${radiusMeters},${center.lat},${center.lng});
  node["brand"](around:${radiusMeters},${center.lat},${center.lng});
  way["brand"](around:${radiusMeters},${center.lat},${center.lng});
);
out center tags;
`.trim();

    let responseData: OverpassResponse | null = null;
    let lastError: unknown = null;

    for (const endpoint of OVERPASS_ENDPOINTS) {
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          },
          body: `data=${encodeURIComponent(overpassQuery)}`,
        });
        if (!res.ok) {
          throw new Error(`Overpass API error (HTTP ${res.status})`);
        }
        responseData = (await res.json()) as OverpassResponse;
        break;
      } catch (err) {
        lastError = err;
      }
    }

    if (!responseData) {
      throw lastError instanceof Error
        ? lastError
        : new Error('OpenStreetMap からの店舗取得に失敗しました');
    }

    // Sort longest terms first so e.g. "URBAN RESEARCH DOORS" matches before "URBAN RESEARCH"
    const brandMatchers = allBrands
      .map((brand) => ({ brand, terms: buildSearchTerms(brand) }))
      .sort(
        (a, b) =>
          Math.max(...b.terms.map((t) => t.length), 0) -
          Math.max(...a.terms.map((t) => t.length), 0)
      );

    const results: Store[] = [];
    const seen = new Set<string>();

    for (const el of responseData.elements) {
      const tags = el.tags;
      if (!tags) continue;
      const lat = el.lat ?? el.center?.lat;
      const lng = el.lon ?? el.center?.lon;
      if (typeof lat !== 'number' || typeof lng !== 'number') continue;

      const matched = matchBrand(tags, brandMatchers);
      if (!matched) continue;

      const id = `osm-${el.type}-${el.id}`;
      if (seen.has(id)) continue;
      seen.add(id);

      const displayName = tags['name:ja'] ?? tags.name ?? matched.nameEn;
      const floor = tags.level ? ` (${tags.level}F)` : '';

      results.push({
        id,
        brandId: matched.id,
        brandName: matched.nameEn,
        name: `${displayName}${floor}`,
        facility: tags['addr:place'] ?? tags.is_in ?? 'OpenStreetMap 実店舗',
        area: tags['addr:city'] ?? tags['addr:suburb'] ?? '周辺エリア',
        address: buildAddress(tags),
        hours: tags.opening_hours ?? '営業時間情報なし（Googleマップで確認）',
        lat,
        lng,
      });
    }

    matchedStores = results;
    cache.set(cacheKey, { timestamp: now, stores: matchedStores });
  }

  if (selectedBrandIds.length === 0) return [];
  const selectedSet = new Set(selectedBrandIds);
  return matchedStores.filter((store) => selectedSet.has(store.brandId));
}
