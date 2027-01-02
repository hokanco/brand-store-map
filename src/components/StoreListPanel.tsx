import { Clock, ExternalLink, MapPin, Navigation, ShoppingBag } from 'lucide-react';
import type { Brand, Store } from '../types';
import { CATEGORY_META } from '../utils/category';
import { formatDistance, isNearbyStore } from '../utils/distance';
import { getBrandOfficialUrl, getBrandZozoUrl } from '../utils/brandLinks';
import { buildGoogleMapsUrl } from '../services/storeService';
import { BrandLogo } from './BrandLogo';

export interface StoreListItem extends Store {
  distanceKm: number | null;
}

interface StoreListPanelProps {
  stores: StoreListItem[];
  brandMap: Map<string, Brand>;
  hasReferencePoint: boolean;
  distanceReferenceLabel: '現在地' | '行き先';
  destinationLabel?: string | null;
  selectedStoreId: string | null;
  onSelectStore: (store: StoreListItem) => void;
  onRequestLocation: () => void;
  onOpenDestination: () => void;
  isLocating: boolean;
}

export function StoreListPanel({
  stores,
  brandMap,
  hasReferencePoint,
  distanceReferenceLabel,
  destinationLabel,
  selectedStoreId,
  onSelectStore,
  onRequestLocation,
  onOpenDestination,
  isLocating,
}: StoreListPanelProps) {
  const nearbyCount = stores.filter((s) => isNearbyStore(s.distanceKm)).length;

  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      <div className="shrink-0 border-b border-[#e4e2dc] bg-[#f8f7f4]/60 px-4 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-600">
            <span>
              <span className="font-semibold text-zinc-900 tabular-nums">
                {stores.length}
              </span>{' '}
              店舗
            </span>
            {hasReferencePoint ? (
              <>
                <span className="text-[11px] font-medium text-zinc-500">
                  （{distanceReferenceLabel === '行き先' && destinationLabel
                    ? `${destinationLabel}から近い順`
                    : `${distanceReferenceLabel}から近い順`}）
                </span>
                {nearbyCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white tabular-nums">
                    200m以内 {nearbyCount}件
                  </span>
                )}
              </>
            ) : (
              <span className="text-[11px] text-zinc-400">
                （基準地点なし）
              </span>
            )}
          </div>
          {!hasReferencePoint && (
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={onOpenDestination}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-900 transition hover:bg-amber-100"
              >
                行き先設定
              </button>
              <button
                type="button"
                onClick={onRequestLocation}
                disabled={isLocating}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-zinc-300 bg-white px-2 py-1 text-[10px] font-medium text-zinc-800 transition hover:border-zinc-500 hover:bg-zinc-50 disabled:opacity-50"
              >
                <Navigation className="h-3 w-3" />
                現在地
              </button>
            </div>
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
              const isNearby = isNearbyStore(store.distanceKm);
              const googleMapsUrl = buildGoogleMapsUrl(store);
              const officialUrl = brand ? getBrandOfficialUrl(brand) : null;
              const zozoUrl = brand ? getBrandZozoUrl(brand) : null;

              return (
                <li key={store.id}>
                  <div
                    className={`rounded-2xl border p-3 transition ${
                      isNearby
                        ? isSelected
                          ? 'border-emerald-700 bg-emerald-50 shadow-sm ring-1 ring-emerald-600/20'
                          : 'border-emerald-400 bg-emerald-50/75 hover:border-emerald-600 hover:bg-emerald-50'
                        : isSelected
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
                          <span
                            className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold text-white tabular-nums ${
                              isNearby ? 'bg-emerald-600 shadow-xs' : 'bg-zinc-900'
                            }`}
                          >
                            <Navigation className="h-2.5 w-2.5" />
                            {formatDistance(store.distanceKm)}
                            {isNearby && '・近く'}
                          </span>
                        )}
                      </div>

                      <div className="mt-1.5 flex items-center gap-2.5">
                        <BrandLogo brand={brand} fallbackName={store.brandName} size="md" />
                        <h3 className="min-w-0 flex-1 text-sm font-bold leading-snug text-zinc-900">
                          {store.name}
                        </h3>
                      </div>

                      <div className="mt-1.5 space-y-1 text-[11px] text-zinc-600">
                        <p className="flex items-start gap-1.5">
                          <MapPin
                            className={`mt-0.5 h-3 w-3 shrink-0 ${
                              isNearby ? 'text-emerald-600' : 'text-zinc-400'
                            }`}
                          />
                          <span className="leading-snug">{store.address}</span>
                        </p>
                        <p className="flex items-center gap-1.5 text-zinc-500">
                          <Clock className="h-3 w-3 shrink-0 text-zinc-400" />
                          <span>{store.hours}</span>
                        </p>
                      </div>
                    </button>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200/70 pt-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {officialUrl && (
                          <a
                            href={officialUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md border border-[#e4e2dc] bg-white px-2 py-0.5 text-[10px] font-medium text-zinc-700 transition hover:border-zinc-400 hover:text-zinc-900"
                          >
                            <ExternalLink className="h-2.5 w-2.5" />
                            公式
                          </a>
                        )}
                        {zozoUrl && (
                          <a
                            href={zozoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md border border-[#e4e2dc] bg-white px-2 py-0.5 text-[10px] font-medium text-zinc-700 transition hover:border-zinc-900 hover:bg-zinc-900 hover:text-white"
                          >
                            <ShoppingBag className="h-2.5 w-2.5" />
                            ZOZO
                          </a>
                        )}
                      </div>
                      <a
                        href={googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-700 transition hover:text-zinc-900"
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
