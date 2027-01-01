export type BrandCategory =
  | 'アパレル'
  | 'シューズ・バッグ'
  | 'ジュエリー・雑貨'
  | 'コスメ'
  | 'キッズ';

export interface Brand {
  id: string;
  nameEn: string;
  nameJa: string;
  category: BrandCategory;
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

export interface StoreQuery {
  brandIds?: string[];
  center?: { lat: number; lng: number };
  radiusKm?: number;
}
