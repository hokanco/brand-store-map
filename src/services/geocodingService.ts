import type { DestinationPlace } from '../types';

export const DESTINATION_PRESETS: DestinationPlace[] = [
  { label: '渋谷駅', address: '東京都渋谷区', lat: 35.658034, lng: 139.701636 },
  { label: '新宿駅', address: '東京都新宿区', lat: 35.689607, lng: 139.700571 },
  { label: '東京駅', address: '東京都千代田区', lat: 35.681236, lng: 139.767125 },
  { label: '銀座', address: '東京都中央区', lat: 35.671989, lng: 139.765001 },
  { label: '表参道', address: '東京都港区・渋谷区', lat: 35.665247, lng: 139.712314 },
  { label: '横浜駅', address: '神奈川県横浜市西区', lat: 35.465786, lng: 139.622313 },
  { label: '大阪駅・梅田', address: '大阪府大阪市北区', lat: 34.702485, lng: 135.495951 },
  { label: '難波', address: '大阪府大阪市浪速区', lat: 34.662632, lng: 135.501577 },
];

interface NominatimResult {
  place_id: number;
  display_name: string;
  name?: string;
  lat: string;
  lon: string;
}

/**
 * OpenStreetMap Nominatim を使って日本国内の駅名・施設名・住所を検索する（APIキー不要）
 */
export async function searchDestinationPlaces(
  query: string
): Promise<DestinationPlace[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=jp&limit=6&accept-language=ja&q=${encodeURIComponent(
    trimmed
  )}`;

  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`場所の検索に失敗しました (HTTP ${response.status})`);
  }

  const data = (await response.json()) as NominatimResult[];
  return data.map((item) => {
    const parts = item.display_name.split(',').map((p) => p.trim());
    const label = item.name && item.name.length > 0 ? item.name : parts[0];
    const address = parts.slice(1, 4).join(' ');
    return {
      label: label || trimmed,
      address: address || item.display_name,
      lat: Number.parseFloat(item.lat),
      lng: Number.parseFloat(item.lon),
    };
  });
}
