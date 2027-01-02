export type BrandCategory =
  | 'アパレル'
  | 'シューズ・バッグ'
  | 'ジュエリー・雑貨'
  | 'コスメ'
  | 'キッズ'
  | 'インテリア';

export type BrandGroup = 'my-fashion' | 'kids' | 'interior' | 'cosmetics';

export interface Brand {
  id: string;
  nameEn: string;
  nameJa: string;
  category: BrandCategory;
  group: BrandGroup;
  officialUrl?: string;
  zozoUrl?: string;
}

export interface Store {
  id: string;
  brandId: string;
  brandName: string;
  name: string;
  facility: string;
  area: string;
  address: string;
  hours: string;
  lat: number;
  lng: number;
  phone?: string;
}

export interface DestinationPlace {
  label: string;
  address?: string;
  lat: number;
  lng: number;
}

export type StoreDataSource = 'mock' | 'osm' | 'hybrid' | 'google-places';

export type MapStyleId = 'greige' | 'beige' | 'dark' | 'pale' | 'positron';

export interface StoreQuery {
  brandIds?: string[];
  brands?: Brand[];
  center?: { lat: number; lng: number };
  radiusKm?: number;
  dataSource?: StoreDataSource;
}
