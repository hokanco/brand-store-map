export interface LatLng {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_KM = 6371;

/** 現在地から「近くにある」として強調表示する距離しきい値（200m = 0.2km） */
export const NEARBY_DISTANCE_KM = 0.2;

/**
 * 2点間の直線距離（km）をハバーサイン公式で計算する
 */
export function calculateDistanceKm(from: LatLng, to: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return EARTH_RADIUS_KM * c;
}

/**
 * 距離を読みやすい日本語/単位表記にフォーマットする
 */
export function formatDistance(distanceKm: number): string {
  if (distanceKm < 1) {
    return `${Math.round(distanceKm * 1000)} m`;
  }
  if (distanceKm < 10) {
    return `${distanceKm.toFixed(1)} km`;
  }
  return `${Math.round(distanceKm)} km`;
}

/**
 * 現在地から200m以内かどうかを判定する
 */
export function isNearbyStore(distanceKm: number | null): boolean {
  return distanceKm !== null && distanceKm <= NEARBY_DISTANCE_KM;
}
