import { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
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
  Store as StoreIcon,
} from 'lucide-react';
import type { Brand } from '../types';
import { CATEGORY_META } from '../utils/category';
import { formatDistance } from '../utils/distance';
import { buildGoogleMapsUrl } from '../services/storeService';
import type { StoreListItem } from './StoreListPanel';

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
  flyTarget: MapFlyTarget | null;
  selectedStoreId: string | null;
  selectedStoreTrigger: number;
  onSelectStoreId?: (storeId: string) => void;
}

// Default center between Tokyo Station and Shibuya
const DEFAULT_CENTER: [number, number] = [35.6762, 139.7285];
const DEFAULT_ZOOM = 13;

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

function createStoreIcon(color: string, active = false): L.DivIcon {
  return L.divIcon({
    className: active ? 'store-pin store-pin-active' : 'store-pin',
    html: `<div class="store-pin-inner" style="background-color:${color};"></div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 30],
    popupAnchor: [0, -28],
  });
}

const USER_LOCATION_ICON = L.divIcon({
  className: 'user-location-pin',
  html: '<div class="user-location-dot" aria-label="現在地"></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

interface StoreMarkerItemProps {
  store: StoreListItem;
  brand: Brand | undefined;
  icon: L.DivIcon;
  isSelected: boolean;
  openTrigger: number;
  onSelect: () => void;
}

function StoreMarkerItem({
  store,
  brand,
  icon,
  isSelected,
  openTrigger,
  onSelect,
}: StoreMarkerItemProps) {
  const markerRef = useRef<L.Marker | null>(null);
  const category = brand?.category ?? 'アパレル';
  const meta = CATEGORY_META[category];
  const googleMapsUrl = buildGoogleMapsUrl(store);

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
      zIndexOffset={isSelected ? 500 : 0}
      eventHandlers={{
        click: onSelect,
      }}
    >
      <Popup>
        <article className="bg-white">
          <div
            className="px-4 pt-3.5 pb-2.5"
            style={{ borderBottom: '1px solid #eceae4' }}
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
                <span className="inline-flex items-center gap-0.5 rounded-full bg-zinc-900 px-2 py-0.5 text-[10px] font-semibold text-white tabular-nums">
                  <Navigation className="h-2.5 w-2.5" />
                  現在地から {formatDistance(store.distanceKm)}
                </span>
              )}
            </div>
            <h3 className="mt-1.5 text-sm font-bold leading-snug text-zinc-900">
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

          <div className="space-y-2 px-4 py-3 text-xs text-zinc-700">
            <div className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
              <p className="leading-relaxed">{store.address}</p>
            </div>
            <div className="flex items-start gap-2">
              <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
              <p className="leading-relaxed">{store.hours}</p>
            </div>

            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl bg-zinc-900 px-3 py-2 text-xs font-semibold text-white no-underline transition hover:bg-zinc-800"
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
  flyTarget,
  selectedStoreId,
  selectedStoreTrigger,
  onSelectStoreId,
}: StoreMapProps) {
  const categoryIcons = useMemo(() => {
    const normal: Record<string, L.DivIcon> = {};
    const active: Record<string, L.DivIcon> = {};
    for (const [category, meta] of Object.entries(CATEGORY_META)) {
      normal[category] = createStoreIcon(meta.color, false);
      active[category] = createStoreIcon(meta.color, true);
    }
    return { normal, active };
  }, []);

  const markersKey = useMemo(
    () => stores.map((s) => s.id).sort().join(','),
    [stores]
  );

  return (
    <MapContainer
      center={DEFAULT_CENTER}
      zoom={DEFAULT_ZOOM}
      zoomControl={false}
      className="h-full w-full"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
      />

      <ZoomControl position="topright" />
      <MapController flyTarget={flyTarget} />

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

      <LayerGroup key={markersKey}>
        {stores.map((store) => {
          const brand = brandMap.get(store.brandId);
          const category = brand?.category ?? 'アパレル';
          const isSelected = store.id === selectedStoreId;
          const icon = isSelected
            ? (categoryIcons.active[category] ?? categoryIcons.active['アパレル'])
            : (categoryIcons.normal[category] ?? categoryIcons.normal['アパレル']);

          return (
            <StoreMarkerItem
              key={store.id}
              store={store}
              brand={brand}
              icon={icon}
              isSelected={isSelected}
              openTrigger={selectedStoreTrigger}
              onSelect={() => onSelectStoreId?.(store.id)}
            />
          );
        })}
      </LayerGroup>
    </MapContainer>
  );
}
