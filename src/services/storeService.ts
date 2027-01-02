import { MOCK_STORES } from '../data/mockStores';
import { calculateDistanceKm } from '../utils/distance';
import { fetchStoresFromOverpass } from './overpassService';
import type { Store, StoreDataSource, StoreQuery } from '../types';

export type { StoreDataSource };

const DEFAULT_DATA_SOURCE: StoreDataSource =
  (import.meta.env.VITE_STORE_DATA_SOURCE as StoreDataSource | undefined) ?? 'mock';

const DEFAULT_CENTER = { lat: 35.6762, lng: 139.7285 };

/** ハイブリッド時に同一ブランドの重複店舗とみなす距離（120m） */
const DEDUPE_DISTANCE_KM = 0.12;

export interface FetchStoresResult {
  stores: Store[];
  warning?: string | null;
}

/**
 * 店舗データ取得サービスの抽象化レイヤー。
 * - mock: 登録済みサンプル店舗データ（高速・オフライン対応）
 * - osm: OpenStreetMap Overpass API による周辺実店舗検索（無料・APIキー不要）
 * - hybrid: 登録データ + OSM実店舗を統合（重複は詳細情報が多い登録データを優先）
 * - google-places: 将来拡張用（バックエンドProxy経由）
 */
export async function fetchStoresWithMeta(
  query: StoreQuery = {},
  options: { forceRefresh?: boolean } = {}
): Promise<FetchStoresResult> {
  const source = query.dataSource ?? DEFAULT_DATA_SOURCE;

  if (source === 'osm') {
    const center = query.center ?? DEFAULT_CENTER;
    const radiusKm = query.radiusKm ?? 5;
    const allBrands = query.brands ?? [];
    const selectedBrandIds = query.brandIds ?? [];
    const stores = await fetchStoresFromOverpass(
      center,
      radiusKm,
      allBrands,
      selectedBrandIds,
      options.forceRefresh
    );
    return { stores, warning: null };
  }

  if (source === 'hybrid') {
    const mockStores = await fetchStoresFromMock(query);
    const center = query.center ?? DEFAULT_CENTER;
    const radiusKm = query.radiusKm ?? 5;
    const allBrands = query.brands ?? [];
    const selectedBrandIds = query.brandIds ?? [];

    try {
      const osmStores = await fetchStoresFromOverpass(
        center,
        radiusKm,
        allBrands,
        selectedBrandIds,
        options.forceRefresh
      );

      // 同一ブランドで120m以内に登録データがあるOSM店舗は重複除外（登録データの詳細情報を優先）
      const uniqueOsmStores = osmStores.filter((osmStore) => {
        return !mockStores.some((mockStore) => {
          if (mockStore.brandId !== osmStore.brandId) return false;
          const dist = calculateDistanceKm(
            { lat: mockStore.lat, lng: mockStore.lng },
            { lat: osmStore.lat, lng: osmStore.lng }
          );
          return dist <= DEDUPE_DISTANCE_KM;
        });
      });

      return {
        stores: [...mockStores, ...uniqueOsmStores],
        warning: null,
      };
    } catch (error) {
      console.warn('Hybrid mode: OSM fetch failed, falling back to mock stores:', error);
      return {
        stores: mockStores,
        warning:
          'OpenStreetMap の取得に失敗したため、現在は登録データのみ表示しています。',
      };
    }
  }

  if (source === 'google-places') {
    return { stores: await fetchStoresFromGooglePlaces(query), warning: null };
  }

  return { stores: await fetchStoresFromMock(query), warning: null };
}

export async function fetchStores(
  query: StoreQuery = {},
  options: { forceRefresh?: boolean } = {}
): Promise<Store[]> {
  const { stores } = await fetchStoresWithMeta(query, options);
  return stores;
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
  const addr =
    store.address === 'OpenStreetMap（詳細住所未登録）' ? '' : store.address;
  const query = encodeURIComponent(`${store.name} ${addr}`.trim());
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

export function getActiveDataSource(): StoreDataSource {
  return DEFAULT_DATA_SOURCE;
}
