import type { Brand, BrandCategory, Store } from '../types';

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

/** 明らかにファッション・雑貨・コスメ・インテリア店舗ではない amenity タグ */
const EXCLUDED_AMENITIES = new Set([
  'parking',
  'parking_entrance',
  'parking_space',
  'bicycle_parking',
  'motorcycle_parking',
  'fuel',
  'charging_station',
  'atm',
  'bank',
  'bureau_de_change',
  'vending_machine',
  'post_office',
  'post_box',
  'restaurant',
  'cafe',
  'fast_food',
  'bar',
  'pub',
  'izakaya',
  'food_court',
  'bakery',
  'ice_cream',
  'clinic',
  'hospital',
  'dentist',
  'pharmacy',
  'doctors',
  'school',
  'university',
  'kindergarten',
  'childcare',
  'toilets',
  'car_wash',
  'car_rental',
  'car_sharing',
  'taxi',
  'bus_station',
  'library',
  'community_centre',
  'police',
  'fire_station',
]);

/** 明らかに無関係な shop タグ（コンビニ・スーパー・車・理美容・不動産など） */
const EXCLUDED_SHOPS = new Set([
  'convenience',
  'supermarket',
  'grocery',
  'car',
  'car_repair',
  'car_parts',
  'tyres',
  'motorcycle',
  'bicycle',
  'bakery',
  'butcher',
  'greengrocer',
  'seafood',
  'deli',
  'pastry',
  'confectionery',
  'alcohol',
  'beverages',
  'coffee',
  'tea',
  'tobacco',
  'e-cigarette',
  'kiosk',
  'newsagent',
  'laundry',
  'dry_cleaning',
  'hairdresser',
  'hairdresser_supply',
  'massage',
  'tattoo',
  'pet',
  'pet_grooming',
  'florist',
  'garden_centre',
  'funeral_directors',
  'ticket',
  'bookmaker',
  'lottery',
  'estate_agent',
  'travel_agency',
  'copyshop',
  'mobile_phone',
  'telecommunication',
  'computer',
  'electronics',
  'appliance',
  'hardware',
  'paint',
  'locksmith',
  'shoe_repair',
  'tailor',
  'photo',
  'books',
  'stationery',
  'music',
  'video',
  'video_games',
  'anime',
  'second_hand',
  'pawnbroker',
  'storage_rental',
  'rental',
  'medical_supply',
  'hearing_aids',
  'optician',
  'cannabis',
  'agrarian',
]);

/** 店舗名・施設名に含まれていたら除外するキーワード */
const EXCLUDED_NAME_PATTERN =
  /(パーキング|駐車場|コインパーク|タイムズ|リパーク|parking|car\s*share|カーシェア|レンタカー|ガソリン|エネオス|出光|シェル|銀行|信用金庫|\batm\b|郵便局|クリニック|病院|歯科|内科|皮膚科|薬局|調剤|ドラッグストア|不動産|賃貸|美容室|ヘアサロン|理容|床屋|ネイルサロン|まつげ|整体|接骨|整骨|マッサージ|クリーニング|コインランドリー|居酒屋|ラーメン|寿司|焼肉|カフェ|喫茶|弁当|定食|そば|うどん|パスタ|ピザ|ハンバーガー|コンビニ|ローソン|セブン-?イレブン|ファミリーマート|ミニストップ|スーパーマーケット|フィットネス|ジム|保育園|幼稚園|学習塾|教室)/i;

/** カテゴリごとに許容される shop タグ（ライフスタイル/雑貨タグも許容して取りこぼしを防ぐ） */
const ALLOWED_SHOPS_BY_CATEGORY: Record<BrandCategory, Set<string>> = {
  アパレル: new Set([
    'clothes',
    'apparel',
    'fashion',
    'fashion_accessories',
    'boutique',
    'bag',
    'shoes',
    'goods',
    'lifestyle',
    'interior_decoration',
    'houseware',
    'home_goods',
    'department_store',
    'mall',
    'variety_store',
    'gift',
    'general',
    'yes',
    'sport',
    'sports',
    'outdoor',
  ]),
  'シューズ・バッグ': new Set([
    'shoes',
    'bag',
    'leather',
    'clothes',
    'apparel',
    'fashion',
    'fashion_accessories',
    'goods',
    'department_store',
    'general',
    'yes',
  ]),
  'ジュエリー・雑貨': new Set([
    'jewelry',
    'watches',
    'accessories',
    'fashion_accessories',
    'gift',
    'hat',
    'goods',
    'lifestyle',
    'clothes',
    'apparel',
    'fashion',
    'variety_store',
    'department_store',
    'interior_decoration',
    'houseware',
    'home_goods',
    'general',
    'yes',
  ]),
  コスメ: new Set([
    'cosmetics',
    'perfumery',
    'beauty',
    'chemist',
    'goods',
    'department_store',
    'variety_store',
    'gift',
    'general',
    'yes',
  ]),
  キッズ: new Set([
    'clothes',
    'apparel',
    'baby_goods',
    'toys',
    'fashion',
    'shoes',
    'goods',
    'department_store',
    'variety_store',
    'general',
    'yes',
  ]),
  インテリア: new Set([
    'furniture',
    'interior_decoration',
    'houseware',
    'home_goods',
    'lighting',
    'curtain',
    'carpet',
    'bed',
    'kitchen',
    'tableware',
    'lifestyle',
    'goods',
    'gift',
    'variety_store',
    'department_store',
    'doityourself',
    'general',
    'yes',
  ]),
};

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeText(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/['’`´]/g, '')
    .replace(/[\u3041-\u3096]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) + 0x60)
    )
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeCompact(text: string): string {
  return normalizeText(text).replace(/[\s・\-_/+&]/g, '');
}

function isAsciiOnly(text: string): boolean {
  return /^[a-z0-9\s\-_/+&'.]+$/i.test(text);
}

interface BrandMatcher {
  brand: Brand;
  enNormalized: string;
  enCompact: string;
  jaNormalized: string;
  jaCompact: string;
  aliases: string[];
  enWordRegex: RegExp | null;
  enCompactWordRegex: RegExp | null;
  jaShortRegex: RegExp | null;
}

function buildBrandMatcher(brand: Brand): BrandMatcher {
  const enNormalized = normalizeText(brand.nameEn);
  const enCompact = normalizeCompact(brand.nameEn);
  const jaNormalized = normalizeText(brand.nameJa);
  const jaCompact = normalizeCompact(brand.nameJa);

  const aliasMap: Record<string, string[]> = {
    muji: ['無印良品', 'muji'],
    'beauty-and-youth': [
      'beauty & youth',
      'beauty&youth',
      'beauty and youth',
      'ビューティー&ユース',
      'ビューティアンドユース',
    ],
    'sense-of-place': ['sense of place', 'センスオブプレイス'],
    'urban-research-doors': ['ur doors', 'アーバンリサーチドアーズ'],
    'items-urbanresearch': ['items urban research', 'アイテムズアーバンリサーチ'],
    'oriental-traffic': ['oriental traffic', 'オリエンタルトラフィック'],
    loccitane: ["l'occitane", 'loccitane', 'ロクシタン'],
    'adam-et-rope': ["adam et rope'", 'adam et rope', 'アダムエロペ'],
    'salon-adam-et-rope': ["salon adam et rope'", 'salon adam et rope'],
    idee: ['idee', 'idÉe', 'イデー'],
    'drc-branshes': ['branshes', 'ブランシェス'],
    'rope-picnic': ["rope' picnic", 'rope picnic', 'ロペピクニック'],
  };

  const aliases = (aliasMap[brand.id] ?? []).map(normalizeText);

  // 英語ブランドは単語境界必須（hare ⊆ share や ete ⊆ street の誤爆を確実に防止）
  const enWordRegex =
    enNormalized.length >= 3
      ? new RegExp(`(^|[^a-z0-9])${escapeRegex(enNormalized)}([^a-z0-9]|$)`, 'i')
      : null;

  // スペース/記号を除いた英語一致（例: URBANRESEARCHDOORS や ITEMS URBAN RESEARCH）は 6文字以上のみ許容
  const enCompactWordRegex =
    enCompact.length >= 6 && enCompact !== enNormalized
      ? new RegExp(`(^|[^a-z0-9])${escapeRegex(enCompact)}([^a-z0-9]|$)`, 'i')
      : null;

  // 3文字以下の短い日本語ブランド（ハレ、エテ等）は完全一致または「店」等の接尾辞付きに限定
  const jaShortRegex =
    jaCompact.length >= 2 && jaCompact.length <= 3
      ? new RegExp(
          `^${escapeRegex(jaCompact)}($|店|ショップ|ストア|\\(|（|・)`
        )
      : null;

  return {
    brand,
    enNormalized,
    enCompact,
    jaNormalized,
    jaCompact,
    aliases,
    enWordRegex,
    enCompactWordRegex,
    jaShortRegex,
  };
}

function isExcludedElement(tags: Record<string, string>): boolean {
  const amenity = tags.amenity?.toLowerCase();
  if (amenity && EXCLUDED_AMENITIES.has(amenity)) return true;

  const shop = tags.shop?.toLowerCase();
  if (!shop) return true; // shop タグがない施設（駐車場・ATM・自販機など）は除外
  if (EXCLUDED_SHOPS.has(shop)) return true;

  const nameToCheck = [tags.name, tags['name:ja'], tags['name:en'], tags.brand]
    .filter(Boolean)
    .join(' ');
  if (!nameToCheck) return true;
  if (EXCLUDED_NAME_PATTERN.test(nameToCheck)) return true;

  return false;
}

function matchBrand(
  tags: Record<string, string>,
  matchers: BrandMatcher[]
): Brand | null {
  const shopTag = tags.shop?.toLowerCase() ?? '';

  // operator は不動産会社・駐車場管理会社が入るため除外し、brand と name のみで照合
  const brandFields = [tags.brand, tags['brand:ja'], tags['brand:en']].filter(
    (v): v is string => Boolean(v)
  );
  const nameFields = [tags.name, tags['name:ja'], tags['name:en']].filter(
    (v): v is string => Boolean(v)
  );

  // 1) brand タグの厳密一致を最優先
  for (const raw of brandFields) {
    const norm = normalizeText(raw);
    const compact = normalizeCompact(raw);
    for (const m of matchers) {
      if (!ALLOWED_SHOPS_BY_CATEGORY[m.brand.category].has(shopTag)) continue;
      if (
        norm === m.enNormalized ||
        norm === m.jaNormalized ||
        compact === m.enCompact ||
        compact === m.jaCompact ||
        m.aliases.includes(norm)
      ) {
        return m.brand;
      }
    }
  }

  // 2) name タグでの照合（スペース・記号ゆれを許容しつつ、短い単語の誤爆は引き続き防止）
  for (const raw of nameFields) {
    const norm = normalizeText(raw);
    const compact = normalizeCompact(raw);

    for (const m of matchers) {
      if (!ALLOWED_SHOPS_BY_CATEGORY[m.brand.category].has(shopTag)) continue;

      // 完全一致
      if (
        norm === m.enNormalized ||
        norm === m.jaNormalized ||
        compact === m.enCompact ||
        compact === m.jaCompact
      ) {
        return m.brand;
      }

      // 英語ブランド名（単語境界必須）
      if (m.enWordRegex && m.enWordRegex.test(norm)) {
        return m.brand;
      }
      if (m.enCompactWordRegex && m.enCompactWordRegex.test(compact)) {
        return m.brand;
      }

      // 日本語ブランド名：
      // - 4文字以上はスペース/中点除去後の部分一致を許容（例:「アーバンリサーチ ドアーズ ららぽーと横浜」）
      // - 3文字以下は先頭一致＋接尾辞に限定（短い名前の誤爆を防止）
      if (m.jaCompact.length >= 4 && compact.includes(m.jaCompact)) {
        return m.brand;
      }
      if (m.jaShortRegex && m.jaShortRegex.test(compact)) {
        return m.brand;
      }

      // エイリアス（ASCIIは単語境界、日本語4文字以上はcompact一致、短い日本語は先頭一致）
      for (const alias of m.aliases) {
        const aliasCompact = normalizeCompact(alias);
        if (norm === alias || compact === aliasCompact) return m.brand;
        if (isAsciiOnly(alias) && alias.length >= 4) {
          const re = new RegExp(
            `(^|[^a-z0-9])${escapeRegex(alias)}([^a-z0-9]|$)`,
            'i'
          );
          if (re.test(norm)) return m.brand;
        } else if (aliasCompact.length >= 4 && compact.includes(aliasCompact)) {
          return m.brand;
        } else if (aliasCompact.length >= 3 && compact.startsWith(aliasCompact)) {
          return m.brand;
        }
      }
    }
  }

  return null;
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

function buildCacheKey(lat: number, lng: number, radiusKm: number): string {
  return `v3:${lat.toFixed(3)},${lng.toFixed(3)},${radiusKm}`;
}

/**
 * OpenStreetMap Overpass API から指定中心点・半径内の実店舗を取得する（完全無料・APIキー不要）
 * - 駐車場・ATM・コンビニ等の非対象施設は厳密に除外
 * - 日本語のスペースゆれ・施設名付き店舗名・ライフスタイル系 shop タグには柔軟に対応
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
    const overpassQuery = `
[out:json][timeout:18];
(
  node["shop"]["name"]["shop"!~"^(convenience|supermarket|grocery|car|car_repair|car_parts|tyres|motorcycle|bicycle|bakery|butcher|greengrocer|seafood|deli|alcohol|tobacco|kiosk|newsagent|laundry|dry_cleaning|hairdresser|massage|pet|florist|funeral_directors|ticket|bookmaker|lottery|estate_agent|travel_agency|copyshop|mobile_phone|computer|electronics|hardware|optician)$"](around:${radiusMeters},${center.lat},${center.lng});
  way["shop"]["name"]["shop"!~"^(convenience|supermarket|grocery|car|car_repair|car_parts|tyres|motorcycle|bicycle|bakery|butcher|greengrocer|seafood|deli|alcohol|tobacco|kiosk|newsagent|laundry|dry_cleaning|hairdresser|massage|pet|florist|funeral_directors|ticket|bookmaker|lottery|estate_agent|travel_agency|copyshop|mobile_phone|computer|electronics|hardware|optician)$"](around:${radiusMeters},${center.lat},${center.lng});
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

    // 長いブランド名を先に評価（例: "URBAN RESEARCH DOORS" を "URBAN RESEARCH" より先に判定）
    const matchers = [...allBrands]
      .sort((a, b) => b.nameEn.length - a.nameEn.length)
      .map(buildBrandMatcher);

    const results: Store[] = [];
    const seen = new Set<string>();

    for (const el of responseData.elements) {
      const tags = el.tags;
      if (!tags) continue;
      if (isExcludedElement(tags)) continue;

      const lat = el.lat ?? el.center?.lat;
      const lng = el.lon ?? el.center?.lon;
      if (typeof lat !== 'number' || typeof lng !== 'number') continue;

      const matched = matchBrand(tags, matchers);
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
