import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Download,
  List,
  Loader2,
  MapPin,
  Navigation,
  SlidersHorizontal,
  WifiOff,
  X,
} from 'lucide-react';
import brandsData from './data/brands.json';
import {
  BrandFilterPanel,
  type CategoryFilter,
} from './components/BrandFilterPanel';
import {
  StoreListPanel,
  type StoreListItem,
} from './components/StoreListPanel';
import { StoreMap, type MapFlyTarget } from './components/StoreMap';
import {
  fetchStores,
  getActiveDataSource,
  getMockStoreCountsByBrand,
} from './services/storeService';
import type { Brand, Store } from './types';
import { usePwaInstall } from './hooks/usePwaInstall';
import {
  calculateDistanceKm,
  formatDistance,
  isNearbyStore,
} from './utils/distance';

const BRANDS = brandsData as Brand[];

const AREA_PRESETS = [
  { label: '東京・渋谷', lat: 35.6762, lng: 139.7285, zoom: 13 },
  { label: '横浜', lat: 35.485, lng: 139.603, zoom: 12 },
  { label: '大阪', lat: 34.688, lng: 135.498, zoom: 13 },
] as const;

type PanelTab = 'brands' | 'stores';

/** ひらがなをカタカナに正規化してインクリメンタルサーチの精度を高める */
function normalizeQuery(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u3041-\u3096]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) + 0x60)
    )
    .replace(/\s+/g, '')
    .trim();
}

export function App() {
  const [selectedBrandIds, setSelectedBrandIds] = useState<Set<string>>(
    () => new Set(BRANDS.map((b) => b.id))
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] =
    useState<CategoryFilter>('すべて');
  const [activeTab, setActiveTab] = useState<PanelTab>('stores');
  const [stores, setStores] = useState<Store[]>([]);
  const [isLoadingStores, setIsLoadingStores] = useState(false);

  // Selected store (for popup & highlight sync)
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(null);
  const [selectedStoreTrigger, setSelectedStoreTrigger] = useState(0);

  // Mobile bottom sheet drawer state
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  // Geolocation state
  const [userLocation, setUserLocation] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [flyTarget, setFlyTarget] = useState<MapFlyTarget | null>(null);
  const flyCounterRef = useRef(0);
  const autoLocateAttemptedRef = useRef(false);

  // Online / Offline indicator for PWA
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const { canInstall, promptInstall } = usePwaInstall();

  const brandMap = useMemo(() => {
    const map = new Map<string, Brand>();
    for (const brand of BRANDS) {
      map.set(brand.id, brand);
    }
    return map;
  }, []);

  const storeCountsByBrand = useMemo(() => getMockStoreCountsByBrand(), []);

  const filteredBrands = useMemo(() => {
    const normalized = normalizeQuery(searchQuery);
    return BRANDS.filter((brand) => {
      if (activeCategory !== 'すべて' && brand.category !== activeCategory) {
        return false;
      }
      if (!normalized) return true;
      const en = normalizeQuery(brand.nameEn);
      const ja = normalizeQuery(brand.nameJa);
      return en.includes(normalized) || ja.includes(normalized);
    });
  }, [searchQuery, activeCategory]);

  // Fetch stores via storeService abstraction layer whenever selected brands change
  useEffect(() => {
    let cancelled = false;
    const brandIds = Array.from(selectedBrandIds);

    const load = async () => {
      setIsLoadingStores(true);
      try {
        const result = await fetchStores({ brandIds });
        if (!cancelled) {
          setStores(result);
        }
      } catch (error) {
        console.error('店舗データの取得に失敗しました:', error);
        if (!cancelled) {
          setStores([]);
        }
      } finally {
        if (!cancelled) {
          setIsLoadingStores(false);
        }
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [selectedBrandIds]);

  const visibleStores: StoreListItem[] = useMemo(() => {
    const filtered =
      activeCategory === 'すべて'
        ? stores
        : stores.filter((store) => {
            const brand = brandMap.get(store.brandId);
            return brand?.category === activeCategory;
          });

    const withDistance: StoreListItem[] = filtered.map((store) => ({
      ...store,
      distanceKm: userLocation
        ? calculateDistanceKm(userLocation, { lat: store.lat, lng: store.lng })
        : null,
    }));

    if (userLocation) {
      withDistance.sort(
        (a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity)
      );
    }

    return withDistance;
  }, [stores, activeCategory, brandMap, userLocation]);

  const nearestStore = useMemo(
    () => (userLocation && visibleStores.length > 0 ? visibleStores[0] : null),
    [userLocation, visibleStores]
  );

  // Online / offline listeners
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Auto-dismiss transient location toast
  useEffect(() => {
    if (!locationNotice) return;
    const timer = window.setTimeout(() => setLocationNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [locationNotice]);

  // Close mobile drawer on Escape
  useEffect(() => {
    if (!isDrawerOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsDrawerOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDrawerOpen]);

  const flyTo = useCallback((lat: number, lng: number, zoom: number) => {
    flyCounterRef.current += 1;
    setFlyTarget({ lat, lng, zoom, key: flyCounterRef.current });
  }, []);

  const requestLocation = useCallback(
    (silentOnError = false) => {
      if (!('geolocation' in navigator)) {
        if (!silentOnError) {
          setLocationNotice('お使いの端末では位置情報APIを利用できません');
        }
        return;
      }
      setIsLocating(true);
      if (!silentOnError) {
        setLocationNotice(null);
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          const coords = {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          };
          setUserLocation(coords);
          flyTo(coords.lat, coords.lng, 14);
          setIsLocating(false);
          setLocationNotice('現在地へズームしました');
        },
        (error) => {
          setIsLocating(false);
          if (silentOnError) return;
          if (error.code === error.PERMISSION_DENIED) {
            setLocationNotice('位置情報の利用が許可されていません');
          } else {
            setLocationNotice('現在地を取得できませんでした');
          }
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
      );
    },
    [flyTo]
  );

  // Automatically attempt to zoom to current location on initial load
  useEffect(() => {
    if (autoLocateAttemptedRef.current) return;
    autoLocateAttemptedRef.current = true;
    requestLocation(true);
  }, [requestLocation]);

  const handleToggleBrand = useCallback((brandId: string) => {
    setSelectedBrandIds((prev) => {
      const next = new Set(prev);
      if (next.has(brandId)) {
        next.delete(brandId);
      } else {
        next.add(brandId);
      }
      return next;
    });
  }, []);

  const handleSelectAll = useCallback(() => {
    setSelectedBrandIds((prev) => {
      const next = new Set(prev);
      for (const brand of filteredBrands) {
        next.add(brand.id);
      }
      return next;
    });
  }, [filteredBrands]);

  const handleClearAll = useCallback(() => {
    const isFiltered =
      searchQuery.trim().length > 0 || activeCategory !== 'すべて';
    if (!isFiltered) {
      setSelectedBrandIds(new Set());
      return;
    }
    setSelectedBrandIds((prev) => {
      const next = new Set(prev);
      for (const brand of filteredBrands) {
        next.delete(brand.id);
      }
      return next;
    });
  }, [filteredBrands, searchQuery, activeCategory]);

  const handleSelectStore = useCallback(
    (store: StoreListItem) => {
      setSelectedStoreId(store.id);
      setSelectedStoreTrigger((prev) => prev + 1);
      flyTo(store.lat, store.lng, 15);
      setIsDrawerOpen(false);
    },
    [flyTo]
  );

  const activeDataSource = getActiveDataSource();

  const renderTabSwitcher = () => (
    <div
      className="grid shrink-0 grid-cols-2 gap-1 border-b border-[#e4e2dc] bg-[#f8f7f4] p-1.5"
      role="tablist"
      aria-label="表示切替"
    >
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'stores'}
        onClick={() => setActiveTab('stores')}
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
          activeTab === 'stores'
            ? 'bg-white text-zinc-900 shadow-xs'
            : 'text-zinc-500 hover:text-zinc-800'
        }`}
      >
        <List className="h-3.5 w-3.5" />
        店舗一覧 ({visibleStores.length})
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'brands'}
        onClick={() => setActiveTab('brands')}
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
          activeTab === 'brands'
            ? 'bg-white text-zinc-900 shadow-xs'
            : 'text-zinc-500 hover:text-zinc-800'
        }`}
      >
        <SlidersHorizontal className="h-3.5 w-3.5" />
        ブランド ({selectedBrandIds.size}/{BRANDS.length})
      </button>
    </div>
  );

  return (
    <div className="relative flex h-[100dvh] w-full overflow-hidden bg-[#f8f7f4]">
      {/* ===== Desktop Left Sidebar (2-pane layout) ===== */}
      <aside
        className="hidden h-full w-[380px] shrink-0 flex-col border-r border-[#e4e2dc] bg-white shadow-sm lg:flex"
        aria-label="店舗・ブランド一覧"
      >
        <header className="shrink-0 border-b border-[#e4e2dc] px-4 py-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-900 text-white shadow-xs">
                <MapPin className="h-4.5 w-4.5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-base font-bold tracking-tight text-zinc-900 leading-tight">
                    BrandMap
                  </h1>
                  <span
                    className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-500 tabular-nums"
                    title={`バージョン ${__APP_VERSION__}`}
                  >
                    v{__APP_VERSION__}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500">
                  ファッション・コスメ店舗マップ
                </p>
              </div>
            </div>

            {canInstall && (
              <button
                type="button"
                onClick={() => void promptInstall()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-900 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-zinc-800"
              >
                <Download className="h-3.5 w-3.5" />
                アプリ追加
              </button>
            )}
          </div>
        </header>

        {renderTabSwitcher()}

        <div className="min-h-0 flex-1">
          {activeTab === 'stores' ? (
            <StoreListPanel
              stores={visibleStores}
              brandMap={brandMap}
              hasUserLocation={userLocation !== null}
              selectedStoreId={selectedStoreId}
              onSelectStore={handleSelectStore}
              onRequestLocation={() => requestLocation(false)}
              isLocating={isLocating}
            />
          ) : (
            <BrandFilterPanel
              brands={BRANDS}
              filteredBrands={filteredBrands}
              selectedBrandIds={selectedBrandIds}
              searchQuery={searchQuery}
              activeCategory={activeCategory}
              storeCountsByBrand={storeCountsByBrand}
              visibleStoreCount={visibleStores.length}
              onSearchChange={setSearchQuery}
              onCategoryChange={setActiveCategory}
              onToggleBrand={handleToggleBrand}
              onSelectAll={handleSelectAll}
              onClearAll={handleClearAll}
              inputId="desktop-brand-search"
            />
          )}
        </div>

        <footer className="flex shrink-0 items-center justify-between border-t border-[#e4e2dc] bg-[#f8f7f4] px-4 py-2 text-[10px] text-zinc-500">
          <span>
            データソース:{' '}
            {activeDataSource === 'mock'
              ? 'モック（東京・横浜・大阪）'
              : 'Google Places API'}
          </span>
          <span className={isOnline ? 'text-emerald-700' : 'text-amber-700'}>
            {isOnline ? 'オンライン' : 'オフライン'}
          </span>
        </footer>
      </aside>

      {/* ===== Right Map Area (Full screen on Mobile) ===== */}
      <main className="relative h-full min-w-0 flex-1">
        <StoreMap
          stores={visibleStores}
          brandMap={brandMap}
          userLocation={userLocation}
          flyTarget={flyTarget}
          selectedStoreId={selectedStoreId}
          selectedStoreTrigger={selectedStoreTrigger}
          onSelectStoreId={(id) => setSelectedStoreId(id)}
        />

        {/* Mobile Floating Top Header + Quick Area Chips */}
        <div className="pointer-events-none absolute top-0 right-14 left-3 z-[400] flex flex-col gap-2 pt-safe lg:top-3 lg:right-auto lg:left-3 lg:flex-row lg:items-center lg:pt-0">
          {/* Mobile title pill */}
          <div className="pointer-events-auto inline-flex w-fit items-center gap-2 rounded-2xl border border-zinc-900/10 bg-white/94 px-3 py-2 shadow-md backdrop-blur-md lg:hidden">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-zinc-900 text-white">
              <MapPin className="h-3.5 w-3.5" />
            </span>
            <span className="text-sm font-bold tracking-tight text-zinc-900">
              BrandMap
            </span>
            <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-500 tabular-nums">
              v{__APP_VERSION__}
            </span>
            <span className="rounded-full bg-zinc-900/8 px-2 py-0.5 text-[10px] font-semibold text-zinc-700 tabular-nums">
              {visibleStores.length}店舗
            </span>
          </div>

          {/* Quick area jump pills */}
          <div
            className="no-scrollbar pointer-events-auto flex items-center gap-1.5 overflow-x-auto"
            role="group"
            aria-label="エリア移動"
          >
            {AREA_PRESETS.map((area) => (
              <button
                key={area.label}
                type="button"
                onClick={() => flyTo(area.lat, area.lng, area.zoom)}
                className="shrink-0 rounded-full border border-zinc-900/10 bg-white/92 px-3 py-1.5 text-xs font-medium text-zinc-800 shadow-sm backdrop-blur-md transition hover:border-zinc-400 hover:bg-white active:scale-95"
              >
                {area.label}
              </button>
            ))}
          </div>
        </div>

        {/* Offline Banner */}
        {!isOnline && (
          <div
            role="status"
            className="pointer-events-none absolute top-24 left-1/2 z-[450] flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-amber-950/90 px-3.5 py-1.5 text-xs font-medium text-amber-50 shadow-lg backdrop-blur-md lg:top-14"
          >
            <WifiOff className="h-3.5 w-3.5" />
            オフライン表示中（キャッシュを使用）
          </div>
        )}

        {/* Loading indicator */}
        {isLoadingStores && (
          <div className="pointer-events-none absolute top-14 right-3 z-[400] flex items-center gap-1.5 rounded-full bg-white/92 px-3 py-1 text-[11px] font-medium text-zinc-600 shadow-sm backdrop-blur-md">
            <Loader2 className="h-3 w-3 animate-spin" />
            更新中...
          </div>
        )}

        {/* Geolocation Feedback Toast */}
        {locationNotice && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute bottom-36 left-1/2 z-[450] w-max max-w-[90vw] -translate-x-1/2 rounded-full bg-zinc-900/92 px-4 py-2 text-xs font-medium text-white shadow-lg backdrop-blur-md lg:bottom-8"
          >
            {locationNotice}
          </div>
        )}

        {/* Desktop Floating Geolocation Button */}
        <div className="pointer-events-auto absolute right-4 bottom-8 z-[400] hidden lg:flex lg:flex-col lg:items-end lg:gap-2">
          <button
            type="button"
            onClick={() => requestLocation(false)}
            disabled={isLocating}
            aria-label="現在地を取得して地図を移動"
            className="inline-flex h-11 items-center gap-2 rounded-full border border-zinc-900/10 bg-white px-4 text-sm font-semibold text-zinc-900 shadow-lg transition hover:bg-zinc-50 active:scale-95 disabled:opacity-60"
          >
            {isLocating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Crosshair className="h-4 w-4" />
            )}
            現在地
          </button>
        </div>

        {/* ===== Mobile One-Handed Bottom Area (Nearest store card + Action bar) ===== */}
        <div className="pointer-events-none absolute right-0 bottom-0 left-0 z-[400] px-4 pb-safe lg:hidden">
          <div className="pointer-events-auto mx-auto max-w-md space-y-2">
            {nearestStore && nearestStore.distanceKm !== null && (() => {
              const isNearestNearby = isNearbyStore(nearestStore.distanceKm);
              return (
                <button
                  type="button"
                  onClick={() => handleSelectStore(nearestStore)}
                  className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left shadow-lg backdrop-blur-md transition active:scale-[0.99] ${
                    isNearestNearby
                      ? 'border-emerald-500 bg-emerald-50/96'
                      : 'border-zinc-900/10 bg-white/96'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold text-white tabular-nums ${
                          isNearestNearby ? 'bg-emerald-600' : 'bg-zinc-900'
                        }`}
                      >
                        <Navigation className="h-2.5 w-2.5" />
                        {formatDistance(nearestStore.distanceKm)}
                        {isNearestNearby && '・200m以内'}
                      </span>
                      <span className="truncate text-[10px] font-medium text-zinc-500">
                        最寄り • {nearestStore.facility}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs font-bold text-zinc-900">
                      {nearestStore.name}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-[11px] font-semibold ${
                      isNearestNearby ? 'text-emerald-700' : 'text-zinc-600'
                    }`}
                  >
                    場所を見る →
                  </span>
                </button>
              );
            })()}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('stores');
                  setIsDrawerOpen(true);
                }}
                className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-zinc-900 px-3 text-xs font-semibold text-white shadow-xl transition active:scale-[0.98]"
              >
                <List className="h-4 w-4" />
                店舗一覧 ({visibleStores.length})
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('brands');
                  setIsDrawerOpen(true);
                }}
                className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-2xl border border-zinc-900/10 bg-white px-3 text-xs font-semibold text-zinc-900 shadow-xl transition active:scale-[0.98]"
              >
                <SlidersHorizontal className="h-4 w-4" />
                絞り込み ({selectedBrandIds.size})
              </button>

              <button
                type="button"
                onClick={() => requestLocation(false)}
                disabled={isLocating}
                aria-label="現在地を表示"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-zinc-900/10 bg-white text-zinc-900 shadow-xl transition active:scale-95 disabled:opacity-60"
              >
                {isLocating ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Crosshair className="h-5 w-5" />
                )}
              </button>

              {canInstall && (
                <button
                  type="button"
                  onClick={() => void promptInstall()}
                  aria-label="ホーム画面に追加"
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-zinc-900/10 bg-white text-zinc-900 shadow-xl transition active:scale-95"
                >
                  <Download className="h-5 w-5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* ===== Mobile Slide-Up Bottom Sheet Drawer ===== */}
      {isDrawerOpen && (
        <div
          className="fixed inset-0 z-[1000] flex flex-col justify-end lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="店舗一覧とブランド選択"
        >
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-zinc-950/40 backdrop-blur-[2px]"
            onClick={() => setIsDrawerOpen(false)}
          />

          {/* Sheet */}
          <div className="relative flex h-[84dvh] flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl">
            {/* Drag handle + header */}
            <div className="shrink-0 px-4 pt-2.5 pb-2">
              <div
                className="mx-auto mb-2.5 h-1.5 w-10 rounded-full bg-zinc-300"
                aria-hidden="true"
              />
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-zinc-900">
                    {activeTab === 'stores' ? '店舗一覧' : 'ブランド選択'}
                  </h2>
                  <p className="text-[11px] text-zinc-500">
                    {activeTab === 'stores'
                      ? 'タップすると地図で場所と距離を確認できます'
                      : '選択中のブランド店舗が地図に表示されます'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsDrawerOpen(false)}
                  aria-label="閉じる"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 transition hover:bg-zinc-200"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {renderTabSwitcher()}

            <div className="min-h-0 flex-1">
              {activeTab === 'stores' ? (
                <StoreListPanel
                  stores={visibleStores}
                  brandMap={brandMap}
                  hasUserLocation={userLocation !== null}
                  selectedStoreId={selectedStoreId}
                  onSelectStore={handleSelectStore}
                  onRequestLocation={() => requestLocation(false)}
                  isLocating={isLocating}
                />
              ) : (
                <BrandFilterPanel
                  brands={BRANDS}
                  filteredBrands={filteredBrands}
                  selectedBrandIds={selectedBrandIds}
                  searchQuery={searchQuery}
                  activeCategory={activeCategory}
                  storeCountsByBrand={storeCountsByBrand}
                  visibleStoreCount={visibleStores.length}
                  onSearchChange={setSearchQuery}
                  onCategoryChange={setActiveCategory}
                  onToggleBrand={handleToggleBrand}
                  onSelectAll={handleSelectAll}
                  onClearAll={handleClearAll}
                  inputId="mobile-brand-search"
                />
              )}
            </div>

            {/* Done button */}
            <div className="shrink-0 border-t border-[#e4e2dc] bg-white px-4 pt-3 pb-safe">
              <button
                type="button"
                onClick={() => setIsDrawerOpen(false)}
                className="h-12 w-full rounded-2xl bg-zinc-900 text-sm font-semibold text-white shadow-sm transition active:scale-[0.98]"
              >
                地図を見る（{visibleStores.length} 店舗表示中）
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
