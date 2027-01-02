import { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import { setWorkerUrl } from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import '@maplibre/maplibre-gl-leaflet';
import {
  LayerGroup,
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  ZoomControl,
  useMap,
} from 'react-leaflet';
import {
  Clock,
  ExternalLink,
  MapPin,
  Navigation,
  ShoppingBag,
  Store as StoreIcon,
} from 'lucide-react';
import type { Brand, DestinationPlace, MapStyleId } from '../types';
import { CATEGORY_META } from '../utils/category';
import { formatDistance, isNearbyStore } from '../utils/distance';
import { getBrandOfficialUrl, getBrandZozoUrl } from '../utils/brandLinks';
import { escapeHtml, getBrandInitials, getBrandLogoUrl } from '../utils/brandLogo';
import { buildGoogleMapsUrl } from '../services/storeService';
import type { StoreListItem } from './StoreListPanel';
import { BrandLogo } from './BrandLogo';

// MapLibre GL v6 resolves its render worker relative to import.meta.url, which 404s
// in bundled production builds unless explicitly pointed at a Vite-emitted worker chunk.
setWorkerUrl(maplibreWorkerUrl);

export interface MapFlyTarget {
  lat: number;
  lng: number;
  zoom: number;
  key: number;
}

interface StoreMapProps {
  stores: StoreListItem[];
  brandMap: Map<string, Brand>;
  userLocation: { lat: number; lng: number } | null;
  destination: DestinationPlace | null;
  distanceReferenceLabel: '現在地' | '行き先';
  mapStyle: MapStyleId;
  flyTarget: MapFlyTarget | null;
  selectedStoreId: string | null;
  selectedStoreTrigger: number;
  onSelectStoreId?: (storeId: string) => void;
}

// Default center between Tokyo Station and Shibuya
const DEFAULT_CENTER: [number, number] = [35.6762, 139.7285];
const DEFAULT_ZOOM = 13;

// Highlight color for stores within 200m of reference point (emerald-600)
const NEARBY_PIN_COLOR = '#059669';

function MapController({ flyTarget }: { flyTarget: MapFlyTarget | null }) {
  const map = useMap();

  useEffect(() => {
    if (!flyTarget) return;
    map.flyTo([flyTarget.lat, flyTarget.lng], flyTarget.zoom, {
      duration: 0.85,
    });
  }, [flyTarget, map]);

  return null;
}

function MapStyleSync({ mapStyle }: { mapStyle: MapStyleId }) {
  const map = useMap();

  useEffect(() => {
    const container = map.getContainer();
    const styles: MapStyleId[] = ['greige', 'beige', 'dark', 'pale', 'positron'];
    for (const s of styles) {
      container.classList.remove(`map-style-${s}`);
    }
    container.classList.add(`map-style-${mapStyle}`);
  }, [map, mapStyle]);

  return null;
}

function OpenFreeMapPositronLayer() {
  const map = useMap();

  useEffect(() => {
    const attributionText =
      '&copy; <a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener noreferrer">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>';

    const glLayer = L.maplibreGL({
      style: 'https://tiles.openfreemap.org/styles/positron',
    }).addTo(map);

    map.attributionControl.addAttribution(attributionText);

    const rafId = window.requestAnimationFrame(() => {
      try {
        const glMap = glLayer.getMaplibreMap();
        glMap?.resize();
      } catch {
        // ignore if already removed
      }
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      map.attributionControl.removeAttribution(attributionText);
      map.removeLayer(glLayer);
    };
  }, [map]);

  return null;
}

function createStoreIcon(
  color: string,
  options: { active?: boolean; nearby?: boolean; brand?: Brand; fallbackName?: string } = {}
): L.DivIcon {
  const classes = ['store-pin'];
  if (options.active) classes.push('store-pin-active');
  if (options.nearby) classes.push('store-pin-nearby');
  const size = options.nearby ? 32 : 28;
  const label = options.brand?.nameEn ?? options.fallbackName ?? '';
  const initials = escapeHtml(getBrandInitials(label));
  const logoUrl = getBrandLogoUrl(options.brand);
  const borderColor = options.nearby ? NEARBY_PIN_COLOR : color;

  const innerHtml = logoUrl
    ? `<img class="store-pin-img" src="${escapeHtml(logoUrl)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';" /><span class="store-pin-monogram" style="display:none;color:${borderColor};">${initials}</span>`
    : `<span class="store-pin-monogram" style="color:${borderColor};">${initials}</span>`;

  return L.divIcon({
    className: classes.join(' '),
    html: `<div class="store-pin-inner" style="border-color:${borderColor};">${innerHtml}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2 - 4],
  });
}

const storeIconCache = new Map<string, L.DivIcon>();

function getStoreIcon(
  brand: Brand | undefined,
  fallbackName: string,
  category: string,
  isSelected: boolean,
  isNearby: boolean
): L.DivIcon {
  const color = CATEGORY_META[category as keyof typeof CATEGORY_META]?.color ?? '#18181b';
  const key = `${brand?.id ?? fallbackName}:${category}:${isSelected ? 1 : 0}:${isNearby ? 1 : 0}`;
  const cached = storeIconCache.get(key);
  if (cached) return cached;

  const icon = createStoreIcon(color, {
    active: isSelected,
    nearby: isNearby,
    brand,
    fallbackName,
  });
  storeIconCache.set(key, icon);
  return icon;
}

const USER_LOCATION_ICON = L.divIcon({
  className: 'user-location-pin',
  html: '<div class="user-location-dot" aria-label="現在地"></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

const DESTINATION_ICON = L.divIcon({
  className: 'destination-pin',
  html: '<div class="destination-pin-badge" aria-label="行き先"></div>',
  iconSize: [28, 28],
  iconAnchor: [14, 28],
  popupAnchor: [0, -24],
});

interface StoreMarkerItemProps {
  store: StoreListItem;
  brand: Brand | undefined;
  icon: L.DivIcon;
  isSelected: boolean;
  isNearby: boolean;
  distanceReferenceLabel: '現在地' | '行き先';
  openTrigger: number;
  onSelect: () => void;
}

function StoreMarkerItem({
  store,
  brand,
  icon,
  isSelected,
  isNearby,
  distanceReferenceLabel,
  openTrigger,
  onSelect,
}: StoreMarkerItemProps) {
  const markerRef = useRef<L.Marker | null>(null);
  const category = brand?.category ?? 'アパレル';
  const meta = CATEGORY_META[category];
  const googleMapsUrl = buildGoogleMapsUrl(store);
  const officialUrl = brand ? getBrandOfficialUrl(brand) : null;
  const zozoUrl = brand ? getBrandZozoUrl(brand) : null;

  useEffect(() => {
    if (isSelected && openTrigger > 0) {
      const timer = window.setTimeout(() => {
        markerRef.current?.openPopup();
      }, 280);
      return () => window.clearTimeout(timer);
    }
  }, [isSelected, openTrigger]);

  return (
    <Marker
      ref={markerRef}
      position={[store.lat, store.lng]}
      icon={icon}
      zIndexOffset={isSelected ? 600 : isNearby ? 400 : 0}
      eventHandlers={{
        click: onSelect,
      }}
    >
      <Popup>
        <article className="bg-white">
          <div
            className={`px-4 pt-3.5 pb-2.5 ${isNearby ? 'bg-emerald-50/85' : ''}`}
            style={{ borderBottom: isNearby ? '1px solid #a7f3d0' : '1px solid #eceae4' }}
          >
            <div className="flex flex-wrap items-center gap-1.5 pr-6">
              <span
                className="inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold"
                style={{
                  backgroundColor: meta.bgLight,
                  color: meta.textColor,
                }}
              >
                {category}
              </span>
              {store.distanceKm !== null && (
                <span
                  className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold text-white tabular-nums ${
                    isNearby ? 'bg-emerald-600' : 'bg-zinc-900'
                  }`}
                >
                  <Navigation className="h-2.5 w-2.5" />
                  {distanceReferenceLabel}から {formatDistance(store.distanceKm)}
                  {isNearby && '（200m以内）'}
                </span>
              )}
            </div>
            <div className="mt-2 flex items-start gap-2.5">
              <BrandLogo brand={brand} fallbackName={store.brandName} size="lg" className="mt-0.5" />
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-bold leading-snug text-zinc-900">
                  {store.name}
                </h3>
                <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-zinc-500">
                  <StoreIcon className="h-3 w-3 shrink-0" />
                  <span className="truncate">
                    {brand?.nameEn ?? store.brandName}
                    {brand?.nameJa ? `（${brand.nameJa}）` : ''}
                  </span>
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-400">
                  場所: {store.facility}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2 px-4 py-3 text-xs text-zinc-700">
            <div className="flex items-start gap-2">
              <MapPin
                className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                  isNearby ? 'text-emerald-600' : 'text-zinc-400'
                }`}
              />
              <p className="leading-relaxed">{store.address}</p>
            </div>
            <div className="flex items-start gap-2">
              <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
              <p className="leading-relaxed">{store.hours}</p>
            </div>

            {(officialUrl || zozoUrl) && (
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                {officialUrl && (
                  <a
                    href={officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-1 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-800 no-underline transition hover:border-zinc-400 hover:bg-zinc-100"
                    style={{ color: '#27272a' }}
                  >
                    <ExternalLink className="h-3 w-3" />
                    公式サイト
                  </a>
                )}
                {zozoUrl && (
                  <a
                    href={zozoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-1 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-800 no-underline transition hover:border-zinc-900 hover:bg-zinc-900 hover:text-white"
                    style={{ color: '#27272a' }}
                  >
                    <ShoppingBag className="h-3 w-3" />
                    ZOZOTOWN
                  </a>
                )}
              </div>
            )}

            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`mt-1 flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-white no-underline transition ${
                isNearby
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-zinc-900 hover:bg-zinc-800'
              }`}
              style={{ color: '#ffffff' }}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Googleマップで開く
            </a>
          </div>
        </article>
      </Popup>
    </Marker>
  );
}

export function StoreMap({
  stores,
  brandMap,
  userLocation,
  destination,
  distanceReferenceLabel,
  mapStyle,
  flyTarget,
  selectedStoreId,
  selectedStoreTrigger,
  onSelectStoreId,
}: StoreMapProps) {
  const markersKey = useMemo(
    () =>
      stores
        .map((s) => `${s.id}:${isNearbyStore(s.distanceKm) ? '1' : '0'}`)
        .sort()
        .join(','),
    [stores]
  );

  return (
    <MapContainer
      center={DEFAULT_CENTER}
      zoom={DEFAULT_ZOOM}
      zoomControl={false}
      className={`h-full w-full map-style-${mapStyle}`}
    >
      {mapStyle === 'positron' ? (
        <OpenFreeMapPositronLayer />
      ) : (
        /* Clean, API-key-free Japanese GSI Pale Map (国土地理院 淡色地図) */
        <TileLayer
          attribution='&copy; <a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener noreferrer">国土地理院</a>'
          url="https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png"
          maxZoom={18}
          minZoom={5}
        />
      )}

      <ZoomControl position="topright" />
      <MapController flyTarget={flyTarget} />
      <MapStyleSync mapStyle={mapStyle} />

      {userLocation && (
        <Marker
          position={[userLocation.lat, userLocation.lng]}
          icon={USER_LOCATION_ICON}
          zIndexOffset={1000}
        >
          <Popup>
            <div className="px-4 py-3 text-center">
              <p className="text-xs font-semibold text-blue-700">現在地</p>
              <p className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
                {userLocation.lat.toFixed(4)}, {userLocation.lng.toFixed(4)}
              </p>
            </div>
          </Popup>
        </Marker>
      )}

      {destination && (
        <Marker
          position={[destination.lat, destination.lng]}
          icon={DESTINATION_ICON}
          zIndexOffset={950}
        >
          <Popup>
            <div className="px-4 py-3">
              <p className="text-[10px] font-semibold text-amber-700">行き先</p>
              <p className="mt-0.5 text-xs font-bold text-zinc-900">
                {destination.label}
              </p>
              {destination.address && (
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  {destination.address}
                </p>
              )}
            </div>
          </Popup>
        </Marker>
      )}

      <LayerGroup key={markersKey}>
        {stores.map((store) => {
          const brand = brandMap.get(store.brandId);
          const category = brand?.category ?? 'アパレル';
          const isSelected = store.id === selectedStoreId;
          const isNearby = isNearbyStore(store.distanceKm);
          const icon = getStoreIcon(brand, store.brandName, category, isSelected, isNearby);

          return (
            <StoreMarkerItem
              key={store.id}
              store={store}
              brand={brand}
              icon={icon}
              isSelected={isSelected}
              isNearby={isNearby}
              distanceReferenceLabel={distanceReferenceLabel}
              openTrigger={selectedStoreTrigger}
              onSelect={() => onSelectStoreId?.(store.id)}
            />
          );
        })}
      </LayerGroup>
    </MapContainer>
  );
}
