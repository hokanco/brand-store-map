import { MOCK_STORES } from '../data/mockStores';
import type { Store, StoreQuery } from '../types';

export type StoreDataSource = 'mock' | 'google-places';

const DATA_SOURCE: StoreDataSource =
  (import.meta.env.VITE_STORE_DATA_SOURCE as StoreDataSource | undefined) ?? 'mock';

/**
 * 店舗データ取得サービスの抽象化レイヤー。
 * 将来的に Google Places API (New) や自社バックエンド API に差し替える場合は
 * `fetchStoresFromGooglePlaces` を実装し、環境変数
 * `VITE_STORE_DATA_SOURCE=google-places` を設定してください。
 */
export async function fetchStores(query: StoreQuery = {}): Promise<Store[]> {
  if (DATA_SOURCE === 'google-places') {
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
 * APIキーの漏洩を防ぐため、実運用時はバックエンドProxy経由での呼び出しを推奨します。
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
 * ブランドごとの登録店舗数を集計するヘルパー（同期参照用）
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
  const query = encodeURIComponent(`${store.name} ${store.address}`);
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

export function getActiveDataSource(): StoreDataSource {
  return DATA_SOURCE;
}
