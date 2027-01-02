import storesData from './stores.json';
import type { Store } from '../types';

/**
 * 登録店舗データ（神奈川・東京・大阪の主要商業施設 300店舗）。
 * 元データは `src/data/stores.json`（編集用CSVは `src/data/stores.csv`）です。
 */
export const MOCK_STORES: Store[] = storesData as Store[];
