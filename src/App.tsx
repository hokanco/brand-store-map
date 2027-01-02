import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Database,
  Download,
  Flag,
  Globe,
  Layers,
  List,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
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
import { DestinationPicker } from './components/DestinationPicker';
import { BrandLogo } from './components/BrandLogo';
import {
  fetchStoresWithMeta,
  getMockStoreCountsByBrand,
} from './services/storeService';
import type {
  Brand,
  BrandGroup,
  DestinationPlace,
  MapStyleId,
  Store,
  StoreDataSource,
} from './types';
import { BRAND_GROUP_LIST } from './utils/category';
import { usePwaInstall } from './hooks/usePwaInstall';
import {
  calculateDistanceKm,
  formatDistance,
  isNearbyStore,
} from './utils/distance';

const BRANDS = brandsData as Brand[];

const DEFAULT_OSM_CENTER = { lat: 35.6762, lng: 139.7285 };
const RADIUS_OPTIONS = [3, 5, 10] as const;
const DATA_SOURCE_STORAGE_KEY = 'brandmap_data_source';
const MAP_STYLE_STORAGE_KEY = 'brandmap_map_style';

const MAP_STYLES: { id: MapStyleId; label: string; swatch: string }[] = [
  { id: 'greige', label: 'グレージュ', swatch: '#d6d3cd' },
  { id: 'positron', label: 'Positron', swatch: '#f3f4f6' },
  { id: 'beige', label: 'ベージュ', swatch: '#e7dac5' },
  { id: 'dark', label: 'ダーク', swatch: '#27272a' },
  { id: 'pale', label: '淡色', swatch: '#dbeafe' },
];

type GroupFilter = 'all' | BrandGroup;
type PanelTab = 'brands' | 'stores';
type ReferenceMode = 'current' | 'destination';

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
  const [dataSource, setDataSource] = useState<StoreDataSource>(() => {
    try {
      const saved = window.localStorage.getItem(DATA_SOURCE_STORAGE_KEY);
      if (saved === 'osm' || saved === 'mock' || saved === 'hybrid') return saved;
    } catch {
      // ignore storage errors
    }
    return 'hybrid';
  });
  const [mapStyle, setMapStyle] = useState<MapStyleId>(() => {
    try {
      const saved = window.localStorage.getItem(MAP_STYLE_STORAGE_KEY);
      if (
        saved === 'greige' ||
        saved === 'beige' ||
        saved === 'dark' ||
        saved === 'pale' ||
        saved === 'positron'
      ) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'greige';
  });
  const [osmRadiusKm, setOsmRadiusKm] = useState<number>(5);
  const [refreshTick, setRefreshTick] = useState(0);
  const [storeError, setStoreError] = useState<string | null>(null);

  const [activeGroup, setActiveGroup] = useState<GroupFilter>('all');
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

  // Geolocation & Destination state
  const [userLocation, setUserLocation] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [destination, setDestination] = useState<DestinationPlace | null>(null);
  const [referenceMode, setReferenceMode] = useState<ReferenceMode>('current');
  const [isDestinationOpen, setIsDestinationOpen] = useState(false);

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

  const groupBrands = useMemo(() => {
    if (activeGroup === 'all') return BRANDS;
    return BRANDS.filter((b) => b.group === activeGroup);
  }, [activeGroup]);

  const mockStoreCounts = useMemo(() => getMockStoreCountsByBrand(), []);

  const storeCountsByBrand = useMemo(() => {
    if (dataSource === 'mock') return mockStoreCounts;
    const counts: Record<string, number> = {};
    for (const store of stores) {
      counts[store.brandId] = (counts[store.brandId] ?? 0) + 1;
    }
    return counts;
  }, [dataSource, mockStoreCounts, stores]);

  const filteredBrands = useMemo(() => {
    const normalized = normalizeQuery(searchQuery);
    return groupBrands.filter((brand) => {
      if (activeCategory !== 'すべて' && brand.category !== activeCategory) {
        return false;
      }
      if (!normalized) return true;
      const en = normalizeQuery(brand.nameEn);
      const ja = normalizeQuery(brand.nameJa);
      return en.includes(normalized) || ja.includes(normalized);
    });
  }, [groupBrands, searchQuery, activeCategory]);

  // Active distance reference point (行き先 or 現在地)
  const referencePoint = useMemo(() => {
    if (referenceMode === 'destination' && destination) {
      return { lat: destination.lat, lng: destination.lng };
    }
    if (userLocation) {
      return userLocation;
    }
    if (destination) {
      return { lat: destination.lat, lng: destination.lng };
    }
    return null;
  }, [referenceMode, destination, userLocation]);

  const distanceReferenceLabel: '現在地' | '行き先' =
    referenceMode === 'destination' && destination
      ? '行き先'
      : userLocation
        ? '現在地'
        : destination
          ? '行き先'
          : '現在地';

  // Save dataSource choice
  useEffect(() => {
    try {
      window.localStorage.setItem(DATA_SOURCE_STORAGE_KEY, dataSource);
    } catch {
      // ignore storage errors
    }
  }, [dataSource]);

  // Save mapStyle choice
  useEffect(() => {
    try {
      window.localStorage.setItem(MAP_STYLE_STORAGE_KEY, mapStyle);
    } catch {
      // ignore storage errors
    }
  }, [mapStyle]);

  // Fetch stores via storeService (mock or live OpenStreetMap Overpass API)
  useEffect(() => {
    let cancelled = false;
    const brandIds = Array.from(selectedBrandIds);

    const load = async () => {
      setIsLoadingStores(true);
      setStoreError(null);
      try {
        const result = await fetchStoresWithMeta(
          {
            dataSource,
            brandIds,
            brands: BRANDS,
            center: referencePoint ?? DEFAULT_OSM_CENTER,
            radiusKm: osmRadiusKm,
          },
          { forceRefresh: refreshTick > 0 }
        );
        if (!cancelled) {
          setStores(result.stores);
          setStoreError(result.warning ?? null);
        }
      } catch (error) {
        console.error('店舗データの取得に失敗しました:', error);
        if (!cancelled) {
          setStores([]);
          setStoreError(
            dataSource === 'osm'
              ? 'OpenStreetMap の検索が混み合っているか通信できません。少し待って「再検索」をお試しください。'
              : '店舗データの取得に失敗しました。'
          );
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
  }, [dataSource, selectedBrandIds, referencePoint, osmRadiusKm, refreshTick]);

  const visibleStores: StoreListItem[] = useMemo(() => {
    const filtered = stores.filter((store) => {
      const brand = brandMap.get(store.brandId);
      if (activeGroup !== 'all' && brand?.group !== activeGroup) {
        return false;
      }
      if (activeCategory !== 'すべて' && brand?.category !== activeCategory) {
        return false;
      }
      return true;
    });

    const withDistance: StoreListItem[] = filtered.map((store) => ({
      ...store,
      distanceKm: referencePoint
        ? calculateDistanceKm(referencePoint, {
            lat: store.lat,
            lng: store.lng,
          })
        : null,
    }));

    if (referencePoint) {
      withDistance.sort(
        (a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity)
      );
    }

    return withDistance;
  }, [stores, activeGroup, activeCategory, brandMap, referencePoint]);

  const nearestStore = useMemo(
    () =>
      referencePoint && visibleStores.length > 0 ? visibleStores[0] : null,
    [referencePoint, visibleStores]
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
          setReferenceMode('current');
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

  const handleDataSourceChange = useCallback((nextSource: StoreDataSource) => {
    setDataSource(nextSource);
    setSelectedStoreId(null);
    setStoreError(null);
    setRefreshTick(0);
    setLocationNotice(
      nextSource === 'hybrid'
        ? 'ハイブリッド（登録＋OSM）モードに切替'
        : nextSource === 'osm'
          ? 'OpenStreetMap 実店舗検索モードに切替'
          : '登録データ（モック）モードに切替'
    );
  }, []);

  const handleGroupChange = useCallback((group: GroupFilter) => {
    setActiveGroup(group);
    setActiveCategory('すべて');
    setSelectedStoreId(null);
  }, []);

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
      activeGroup !== 'all' ||
      searchQuery.trim().length > 0 ||
      activeCategory !== 'すべて';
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
  }, [activeGroup, filteredBrands, searchQuery, activeCategory]);

  const handleSelectStore = useCallback(
    (store: StoreListItem) => {
      setSelectedStoreId(store.id);
      setSelectedStoreTrigger((prev) => prev + 1);
      flyTo(store.lat, store.lng, 15);
      setIsDrawerOpen(false);
    },
    [flyTo]
  );

  const handleSelectDestination = useCallback(
    (place: DestinationPlace) => {
      setDestination(place);
      setReferenceMode('destination');
      flyTo(place.lat, place.lng, 14);
      setLocationNotice(`行き先「${place.label}」に設定しました`);
    },
    [flyTo]
  );

  const handleClearDestination = useCallback(() => {
    setDestination(null);
    setReferenceMode('current');
    if (userLocation) {
      flyTo(userLocation.lat, userLocation.lng, 14);
    }
    setLocationNotice('行き先を解除しました');
  }, [userLocation, flyTo]);

  const renderDataSourceSwitcher = () => (
    <div className="space-y-1.5">
      <div
        className="grid grid-cols-3 gap-1 rounded-xl bg-[#f1efe9] p-1"
        role="group"
        aria-label="店舗データソース切替"
      >
        <button
          type="button"
          onClick={() => handleDataSourceChange('mock')}
          className={`inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-[11px] font-semibold transition ${
            dataSource === 'mock'
              ? 'bg-white text-zinc-900 shadow-xs'
              : 'text-zinc-500 hover:text-zinc-800'
          }`}
        >
          <Database className="h-3 w-3 shrink-0" />
          登録
        </button>
        <button
          type="button"
          onClick={() => handleDataSourceChange('hybrid')}
          className={`inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-[11px] font-semibold transition ${
            dataSource === 'hybrid'
              ? 'bg-emerald-700 text-white shadow-xs'
              : 'text-zinc-500 hover:text-zinc-800'
          }`}
        >
          <Layers className="h-3 w-3 shrink-0" />
          統合
        </button>
        <button
          type="button"
          onClick={() => handleDataSourceChange('osm')}
          className={`inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-[11px] font-semibold transition ${
            dataSource === 'osm'
              ? 'bg-zinc-900 text-white shadow-xs'
              : 'text-zinc-500 hover:text-zinc-800'
          }`}
        >
          <Globe className="h-3 w-3 shrink-0" />
          OSM
        </button>
      </div>

      {(dataSource === 'osm' || dataSource === 'hybrid') && (
        <div className="flex items-center justify-between gap-2 px-0.5 text-[10px] text-zinc-600">
          <div className="flex items-center gap-1">
            <span>半径:</span>
            {RADIUS_OPTIONS.map((km) => (
              <button
                key={km}
                type="button"
                onClick={() => setOsmRadiusKm(km)}
                className={`rounded-md px-1.5 py-0.5 font-semibold transition ${
                  osmRadiusKm === km
                    ? 'bg-zinc-900 text-white'
                    : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                }`}
              >
                {km}km
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setRefreshTick((t) => t + 1)}
            disabled={isLoadingStores}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-300 bg-white px-2 py-0.5 font-semibold text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-2.5 w-2.5 ${isLoadingStores ? 'animate-spin' : ''}`}
            />
            再検索
          </button>
        </div>
      )}

      {storeError && (
        <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-[10px] leading-relaxed text-amber-900">
          {storeError}
        </p>
      )}
    </div>
  );

  const renderMapStyleSwitcher = () => (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-medium text-zinc-500">地図スタイル</span>
      </div>
      <div
        className="flex flex-wrap gap-1 rounded-xl bg-[#f1efe9] p-1"
        role="group"
        aria-label="地図デザイン切替"
      >
        {MAP_STYLES.map((style) => {
          const active = mapStyle === style.id;
          return (
            <button
              key={style.id}
              type="button"
              onClick={() => setMapStyle(style.id)}
              className={`inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-[10px] font-semibold transition ${
                active
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-800'
              }`}
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/15"
                style={{ backgroundColor: style.swatch }}
                aria-hidden="true"
              />
              {style.label}
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderGroupSwitcher = (compact = false) => (
    <div
      className={
        compact
          ? 'no-scrollbar pointer-events-auto flex items-center gap-1.5 overflow-x-auto pb-0.5'
          : 'flex flex-wrap gap-1.5 border-b border-[#e4e2dc] bg-white px-3 py-2.5'
      }
      role="tablist"
      aria-label="ブランドグループ切替"
    >
      <button
        type="button"
        role="tab"
        aria-selected={activeGroup === 'all'}
        onClick={() => handleGroupChange('all')}
        className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
          compact ? 'shadow-sm backdrop-blur-md' : ''
        } ${
          activeGroup === 'all'
            ? 'border-zinc-900 bg-zinc-900 text-white'
            : compact
              ? 'border-zinc-900/10 bg-white/94 text-zinc-700 hover:bg-white'
              : 'border-[#e4e2dc] bg-[#f8f7f4] text-zinc-600 hover:border-zinc-400 hover:text-zinc-900'
        }`}
      >
        すべて
      </button>
      {BRAND_GROUP_LIST.map((group) => {
        const active = activeGroup === group.id;
        return (
          <button
            key={group.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => handleGroupChange(group.id)}
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
              compact ? 'shadow-sm backdrop-blur-md' : ''
            } ${
              active
                ? 'border-zinc-900 bg-zinc-900 text-white'
                : compact
                  ? 'border-zinc-900/10 bg-white/94 text-zinc-700 hover:bg-white'
                  : 'border-[#e4e2dc] bg-[#f8f7f4] text-zinc-600 hover:border-zinc-400 hover:text-zinc-900'
            }`}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: active ? '#ffffff' : group.color }}
              aria-hidden="true"
            />
            {group.shortLabel}
          </button>
        );
      })}
    </div>
  );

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
        ブランド (
        {groupBrands.filter((b) => selectedBrandIds.has(b.id)).length}/
        {groupBrands.length})
      </button>
    </div>
  );

  return (
    <div className="relative flex h-[100dvh] w-full overflow-hidden bg-[#f8f7f4]">
      {/* ===== Desktop Left Sidebar (2-pane layout) ===== */}
      <aside
        className="hidden h-full w-[390px] shrink-0 flex-col border-r border-[#e4e2dc] bg-white shadow-sm lg:flex"
        aria-label="店舗・ブランド一覧"
      >
        <header className="shrink-0 space-y-2.5 border-b border-[#e4e2dc] px-4 py-3.5">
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
                  ファッション・インテリア・コスメ店舗マップ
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

          {/* Data Source Switcher: 登録データ / OSM実店舗 */}
          {renderDataSourceSwitcher()}

          {/* Destination / Current location reference bar */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsDestinationOpen(true)}
              className={`flex min-w-0 flex-1 items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition ${
                destination
                  ? 'border-amber-300 bg-amber-50/80 text-amber-950 hover:bg-amber-50'
                  : 'border-[#e4e2dc] bg-[#f8f7f4] text-zinc-600 hover:border-zinc-400 hover:bg-white'
              }`}
            >
              <Flag
                className={`h-3.5 w-3.5 shrink-0 ${
                  destination ? 'text-amber-600' : 'text-zinc-400'
                }`}
              />
              <span className="min-w-0 flex-1 truncate font-semibold">
                {destination
                  ? `行き先: ${destination.label}`
                  : '行き先を設定する...'}
              </span>
            </button>
            {destination && (
              <button
                type="button"
                onClick={handleClearDestination}
                aria-label="行き先を解除"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-white text-amber-700 transition hover:bg-amber-50"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Reference Toggle when destination exists */}
          {destination && userLocation && (
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#f8f7f4] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setReferenceMode('destination');
                  flyTo(destination.lat, destination.lng, 14);
                }}
                className={`rounded-md py-1 font-semibold transition ${
                  referenceMode === 'destination'
                    ? 'bg-amber-500 text-white shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                行き先基準
              </button>
              <button
                type="button"
                onClick={() => {
                  setReferenceMode('current');
                  flyTo(userLocation.lat, userLocation.lng, 14);
                }}
                className={`rounded-md py-1 font-semibold transition ${
                  referenceMode === 'current'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                現在地基準
              </button>
            </div>
          )}
        </header>

        {/* 4-Group Switcher */}
        {renderGroupSwitcher(false)}

        {renderTabSwitcher()}

        <div className="min-h-0 flex-1">
          {activeTab === 'stores' ? (
            <StoreListPanel
              stores={visibleStores}
              brandMap={brandMap}
              hasReferencePoint={referencePoint !== null}
              distanceReferenceLabel={distanceReferenceLabel}
              destinationLabel={destination?.label}
              selectedStoreId={selectedStoreId}
              onSelectStore={handleSelectStore}
              onRequestLocation={() => requestLocation(false)}
              onOpenDestination={() => setIsDestinationOpen(true)}
              isLocating={isLocating}
            />
          ) : (
            <BrandFilterPanel
              brands={groupBrands}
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

        <div className="shrink-0 border-t border-[#e4e2dc] bg-white px-3 py-2">
          {renderMapStyleSwitcher()}
        </div>

        <footer className="flex shrink-0 items-center justify-between border-t border-[#e4e2dc] bg-[#f8f7f4] px-4 py-2 text-[10px] text-zinc-500">
          <span>
            データ:{' '}
            {dataSource === 'hybrid'
              ? `ハイブリッド（登録＋OSM ${osmRadiusKm}km）`
              : dataSource === 'osm'
                ? `OpenStreetMap（半径${osmRadiusKm}km）`
                : '登録データ（東京・横浜・大阪）'}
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
          destination={destination}
          distanceReferenceLabel={distanceReferenceLabel}
          mapStyle={mapStyle}
          flyTarget={flyTarget}
          selectedStoreId={selectedStoreId}
          selectedStoreTrigger={selectedStoreTrigger}
          onSelectStoreId={(id) => setSelectedStoreId(id)}
        />

        {/* Mobile Floating Top Bar: Title + Version + Data source pill + Destination + 4-Group Pills */}
        <div className="pointer-events-none absolute top-0 right-14 left-3 z-[400] flex flex-col gap-1.5 pt-safe lg:hidden">
          <div className="pointer-events-auto flex items-center gap-1.5">
            <div className="inline-flex w-fit items-center gap-1.5 rounded-2xl border border-zinc-900/10 bg-white/95 px-2.5 py-1.5 shadow-md backdrop-blur-md">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-zinc-900 text-white">
                <MapPin className="h-3.5 w-3.5" />
              </span>
              <span className="text-sm font-bold tracking-tight text-zinc-900">
                BrandMap
              </span>
              <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-500 tabular-nums">
                v{__APP_VERSION__}
              </span>
            </div>

            <button
              type="button"
              onClick={() =>
                handleDataSourceChange(
                  dataSource === 'mock'
                    ? 'hybrid'
                    : dataSource === 'hybrid'
                      ? 'osm'
                      : 'mock'
                )
              }
              aria-label="データソースを切り替え（登録／統合／OSM）"
              className={`inline-flex shrink-0 items-center gap-1 rounded-2xl border px-2.5 py-2 text-[11px] font-semibold shadow-md backdrop-blur-md transition active:scale-[0.98] ${
                dataSource === 'hybrid'
                  ? 'border-emerald-700 bg-emerald-700 text-white'
                  : dataSource === 'osm'
                    ? 'border-zinc-900 bg-zinc-900 text-white'
                    : 'border-zinc-900/10 bg-white/95 text-zinc-700'
              }`}
            >
              {dataSource === 'hybrid' ? (
                <>
                  <Layers className="h-3.5 w-3.5" />
                  統合
                </>
              ) : dataSource === 'osm' ? (
                <>
                  <Globe className="h-3.5 w-3.5" />
                  OSM
                </>
              ) : (
                <>
                  <Database className="h-3.5 w-3.5" />
                  登録
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsDestinationOpen(true)}
              className={`inline-flex min-w-0 flex-1 items-center gap-1 rounded-2xl border px-2.5 py-2 text-[11px] font-semibold shadow-md backdrop-blur-md transition active:scale-[0.98] ${
                destination
                  ? 'border-amber-400 bg-amber-50/95 text-amber-950'
                  : 'border-zinc-900/10 bg-white/95 text-zinc-700'
              }`}
            >
              <Flag
                className={`h-3.5 w-3.5 shrink-0 ${
                  destination ? 'text-amber-600' : 'text-zinc-400'
                }`}
              />
              <span className="truncate">
                {destination ? destination.label : '行き先'}
              </span>
            </button>
          </div>

          {renderGroupSwitcher(true)}
        </div>

        {/* Offline Banner */}
        {!isOnline && (
          <div
            role="status"
            className="pointer-events-none absolute top-28 left-1/2 z-[450] flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-amber-950/90 px-3.5 py-1.5 text-xs font-medium text-amber-50 shadow-lg backdrop-blur-md lg:top-4"
          >
            <WifiOff className="h-3.5 w-3.5" />
            オフライン表示中（キャッシュを使用）
          </div>
        )}

        {/* Loading indicator */}
        {isLoadingStores && (
          <div className="pointer-events-none absolute top-28 right-3 z-[400] flex items-center gap-1.5 rounded-full bg-white/94 px-3 py-1.5 text-[11px] font-semibold text-zinc-700 shadow-md backdrop-blur-md lg:top-14">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            {dataSource === 'osm' ? 'OSM検索中...' : '更新中...'}
          </div>
        )}

        {/* Geolocation / Destination / Mode Feedback Toast */}
        {locationNotice && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute bottom-36 left-1/2 z-[450] w-max max-w-[90vw] -translate-x-1/2 rounded-full bg-zinc-900/92 px-4 py-2 text-xs font-medium text-white shadow-lg backdrop-blur-md lg:bottom-8"
          >
            {locationNotice}
          </div>
        )}

        {/* Mobile OSM error pill */}
        {storeError && (
          <div className="pointer-events-auto absolute top-28 left-3 right-3 z-[450] flex items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50/96 px-3.5 py-2 text-[11px] text-amber-950 shadow-lg backdrop-blur-md lg:hidden">
            <span className="leading-snug">{storeError}</span>
            <button
              type="button"
              onClick={() => setRefreshTick((t) => t + 1)}
              className="shrink-0 rounded-lg bg-amber-900 px-2.5 py-1 text-[10px] font-semibold text-white"
            >
              再試行
            </button>
          </div>
        )}

        {/* Desktop Floating Controls: Destination + Current Location */}
        <div className="pointer-events-auto absolute right-4 bottom-8 z-[400] hidden lg:flex lg:flex-col lg:items-end lg:gap-2">
          <button
            type="button"
            onClick={() => setIsDestinationOpen(true)}
            className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 text-xs font-semibold shadow-lg transition active:scale-95 ${
              destination
                ? 'border-amber-400 bg-amber-50 text-amber-950 hover:bg-amber-100'
                : 'border-zinc-900/10 bg-white text-zinc-800 hover:bg-zinc-50'
            }`}
          >
            <Flag
              className={`h-3.5 w-3.5 ${
                destination ? 'text-amber-600' : 'text-zinc-500'
              }`}
            />
            {destination ? `行き先: ${destination.label}` : '行き先を設定'}
          </button>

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
            {nearestStore &&
              nearestStore.distanceKm !== null &&
              (() => {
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
                          {distanceReferenceLabel}最寄り • {nearestStore.facility}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5">
                        <BrandLogo
                          brand={brandMap.get(nearestStore.brandId)}
                          fallbackName={nearestStore.brandName}
                          size="xs"
                        />
                        <p className="truncate text-xs font-bold text-zinc-900">
                          {nearestStore.name}
                        </p>
                      </div>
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
                ブランド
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
          <div
            className="absolute inset-0 bg-zinc-950/40 backdrop-blur-[2px]"
            onClick={() => setIsDrawerOpen(false)}
          />

          <div className="relative flex h-[88dvh] flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl">
            <div className="shrink-0 space-y-2 px-4 pt-2.5 pb-2">
              <div
                className="mx-auto h-1.5 w-10 rounded-full bg-zinc-300"
                aria-hidden="true"
              />
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-zinc-900">
                    {activeTab === 'stores' ? '店舗一覧' : 'ブランド選択'}
                  </h2>
                  <p className="text-[11px] text-zinc-500">
                    {activeTab === 'stores'
                      ? `${distanceReferenceLabel}から近い順に表示`
                      : 'グループやカテゴリで絞り込みできます'}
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

              {renderDataSourceSwitcher()}
              {renderMapStyleSwitcher()}
            </div>

            {renderGroupSwitcher(false)}
            {renderTabSwitcher()}

            <div className="min-h-0 flex-1">
              {activeTab === 'stores' ? (
                <StoreListPanel
                  stores={visibleStores}
                  brandMap={brandMap}
                  hasReferencePoint={referencePoint !== null}
                  distanceReferenceLabel={distanceReferenceLabel}
                  destinationLabel={destination?.label}
                  selectedStoreId={selectedStoreId}
                  onSelectStore={handleSelectStore}
                  onRequestLocation={() => requestLocation(false)}
                  onOpenDestination={() => setIsDestinationOpen(true)}
                  isLocating={isLocating}
                />
              ) : (
                <BrandFilterPanel
                  brands={groupBrands}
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

      {/* ===== Destination Picker Modal ===== */}
      <DestinationPicker
        isOpen={isDestinationOpen}
        currentDestination={destination}
        onSelect={handleSelectDestination}
        onClear={handleClearDestination}
        onClose={() => setIsDestinationOpen(false)}
      />
    </div>
  );
}

export default App;
