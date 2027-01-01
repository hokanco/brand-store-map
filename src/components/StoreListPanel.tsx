import { Clock, ExternalLink, MapPin, Navigation } from 'lucide-react';
import type { Brand, Store } from '../types';
import { CATEGORY_META } from '../utils/category';
import { formatDistance } from '../utils/distance';
import { buildGoogleMapsUrl } from '../services/storeService';

export interface StoreListItem extends Store {
  distanceKm: number | null;
}

interface StoreListPanelProps {
  stores: StoreListItem[];
  brandMap: Map<string, Brand>;
  hasUserLocation: boolean;
  selectedStoreId: string | null;
  onSelectStore: (store: StoreListItem) => void;
  onRequestLocation: () => void;
  isLocating: boolean;
}

export function StoreListPanel({
  stores,
  brandMap,
  hasUserLocation,
  selectedStoreId,
  onSelectStore,
  onRequestLocation,
  isLocating,
}: StoreListPanelProps) {
  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      <div className="shrink-0 border-b border-[#e4e2dc] bg-[#f8f7f4]/60 px-4 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-zinc-600">
            <span className="font-semibold text-zinc-900 tabular-nums">
              {stores.length}
            </span>{' '}
            店舗
            {hasUserLocation ? (
              <span className="ml-1.5 text-[11px] text-emerald-700 font-medium">
                （現在地から近い順）
              </span>
            ) : (
              <span className="ml-1.5 text-[11px] text-zinc-400">
                （位置情報オフ）
              </span>
            )}
          </p>
          {!hasUserLocation && (
            <button
              type="button"
              onClick={onRequestLocation}
              disabled={isLocating}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-800 transition hover:border-zinc-500 hover:bg-zinc-50 disabled:opacity-50"
            >
              <Navigation className="h-3 w-3" />
              距離を表示
            </button>
          )}
        </div>
      </div>

      <div className="custom-scroll min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {stores.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
            <p className="text-sm font-medium text-zinc-700">
              表示する店舗がありません
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              「ブランド」タブでブランドを選択してください
            </p>
          </div>
        ) : (
          <ul className="space-y-1.5" role="list" aria-label="店舗一覧">
            {stores.map((store) => {
              const brand = brandMap.get(store.brandId);
              const category = brand?.category ?? 'アパレル';
              const meta = CATEGORY_META[category];
              const isSelected = store.id === selectedStoreId;
              const googleMapsUrl = buildGoogleMapsUrl(store);

              return (
                <li key={store.id}>
                  <div
                    className={`rounded-2xl border p-3 transition ${
                      isSelected
                        ? 'border-zinc-900 bg-[#f8f7f4] shadow-xs'
                        : 'border-[#eceae4] bg-white hover:border-zinc-300 hover:bg-zinc-50/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectStore(store)}
                      className="w-full text-left"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <span
                            className="inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold"
                            style={{
                              backgroundColor: meta.bgLight,
                              color: meta.textColor,
                            }}
                          >
                            {category}
                          </span>
                          <span className="truncate text-[11px] font-medium text-zinc-500">
                            {store.facility}
                          </span>
                        </div>
                        {store.distanceKm !== null && (
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-zinc-900 px-2 py-0.5 text-[10px] font-semibold text-white tabular-nums">
                            <Navigation className="h-2.5 w-2.5" />
                            {formatDistance(store.distanceKm)}
                          </span>
                        )}
                      </div>

                      <h3 className="mt-1.5 text-sm font-bold leading-snug text-zinc-900">
                        {store.name}
                      </h3>

                      <div className="mt-1.5 space-y-1 text-[11px] text-zinc-600">
                        <p className="flex items-start gap-1.5">
                          <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-zinc-400" />
                          <span className="leading-snug">{store.address}</span>
                        </p>
                        <p className="flex items-center gap-1.5 text-zinc-500">
                          <Clock className="h-3 w-3 shrink-0 text-zinc-400" />
                          <span>{store.hours}</span>
                        </p>
                      </div>
                    </button>

                    <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-zinc-100 pt-2">
                      <button
                        type="button"
                        onClick={() => onSelectStore(store)}
                        className="text-[11px] font-semibold text-zinc-900 underline-offset-2 hover:underline"
                      >
                        地図で場所を見る
                      </button>
                      <a
                        href={googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-600 transition hover:text-zinc-900"
                      >
                        Googleマップ
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
