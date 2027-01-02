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

export interface StoreQuery {
  brandIds?: string[];
  brands?: Brand[];
  center?: { lat: number; lng: number };
  radiusKm?: number;
  dataSource?: StoreDataSource;
}

export type PriceSearchMethod = 'rakuten-yahoo' | 'gemini';

export interface ProductScanResult {
  brand: string;
  productCode: string;
  janCode?: string;
  isMock: boolean;
}

export interface PriceOffer {
  id: string;
  shopName: string;
  source: 'rakuten' | 'yahoo' | 'gemini' | 'official' | 'mock';
  title: string;
  price: number;
  url: string;
  imageUrl?: string;
}

export interface PriceSearchSettings {
  method: PriceSearchMethod;
  excludeUsed: boolean;
  geminiApiKey: string;
  rakutenAppId: string;
  yahooClientId: string;
}

export interface PriceSearchResponse {
  offers: PriceOffer[];
  usedMock: boolean;
  method: PriceSearchMethod;
  excludedCount: number;
  note?: string;
}
