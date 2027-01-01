import { MOCK_STORES } from '../data/mockStores';
import { fetchStoresFromOverpass } from './overpassService';
import type { Store, StoreDataSource, StoreQuery } from '../types';

export type { StoreDataSource };

const DEFAULT_DATA_SOURCE: StoreDataSource =
  (import.meta.env.VITE_STORE_DATA_SOURCE as StoreDataSource | undefined) ?? 'mock';

const DEFAULT_CENTER = { lat: 35.6762, lng: 139.7285 };

/**
 * 店舗データ取得サービスの抽象化レイヤー。
 * - mock: 登録済みサンプル店舗データ（高速・オフライン対応）
 * - osm: OpenStreetMap Overpass API による周辺実店舗検索（無料・APIキー不要）
 * - google-places: 将来拡張用（バックエンドProxy経由）
 */
export async function fetchStores(
  query: StoreQuery = {},
  options: { forceRefresh?: boolean } = {}
): Promise<Store[]> {
  const source = query.dataSource ?? DEFAULT_DATA_SOURCE;

  if (source === 'osm') {
    const center = query.center ?? DEFAULT_CENTER;
    const radiusKm = query.radiusKm ?? 5;
    const allBrands = query.brands ?? [];
    const selectedBrandIds = query.brandIds ?? [];
    return fetchStoresFromOverpass(
      center,
      radiusKm,
      allBrands,
      selectedBrandIds,
      options.forceRefresh
    );
  }

  if (source === 'google-places') {
    return fetchStoresFromGooglePlaces(query);
  }

  return fetchStoresFromMock(query);
}

/**
 * モックデータソースからの店舗検索
 */
async function fetchStoresFromMock(query: StoreQuery): Promise<Store[]> {
  const { brandIds } = query;
  if (!brandIds || brandIds.length === 0) {
    return [];
  }
  const brandSet = new Set(brandIds);
  return MOCK_STORES.filter((store) => brandSet.has(store.brandId));
}

/**
 * 将来拡張用: Google Places API (New) 等から店舗を取得するアダプター
 */
async function fetchStoresFromGooglePlaces(_query: StoreQuery): Promise<Store[]> {
  const endpoint = import.meta.env.VITE_PLACES_PROXY_URL as string | undefined;
  if (!endpoint) {
    console.warn(
      'VITE_PLACES_PROXY_URL が未設定のため、モックデータにフォールバックします。'
    );
    return fetchStoresFromMock(_query);
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(_query),
  });

  if (!response.ok) {
    throw new Error(`店舗データの取得に失敗しました (HTTP ${response.status})`);
  }

  return (await response.json()) as Store[];
}

/**
 * ブランドごとの登録店舗数を集計するヘルパー（モック用）
 */
export function getMockStoreCountsByBrand(): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const store of MOCK_STORES) {
    counts[store.brandId] = (counts[store.brandId] ?? 0) + 1;
  }
  return counts;
}

/**
 * Google マップで開くためのURLを生成
 */
export function buildGoogleMapsUrl(store: Store): string {
  const query = encodeURIComponent(`${store.name} ${store.address === 'OpenStreetMap（詳細住所未登録）' ? '' : store.address}`.trim());
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

export function getActiveDataSource(): StoreDataSource {
  return DEFAULT_DATA_SOURCE;
}
