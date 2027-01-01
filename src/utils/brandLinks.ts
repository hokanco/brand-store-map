import type { Brand } from '../types';

/**
 * ブランド公式サイトURLを取得する。
 * マスタデータに officialUrl が設定されている場合はそれを返し、
 * 未設定の場合はブランド名でGoogle検索リンクをフォールバックとして返す。
 */
export function getBrandOfficialUrl(brand: Brand): string {
  if (brand.officialUrl) return brand.officialUrl;
  const query = encodeURIComponent(`${brand.nameEn} ${brand.nameJa} 公式`);
  return `https://www.google.com/search?q=${query}`;
}

/**
 * ZOZOTOWN のブランド検索URLを取得する。
 * 特定スラッグが変更・統合されても404にならないよう p_keyv 検索URLを基本とする。
 */
export function getBrandZozoUrl(brand: Brand): string {
  if (brand.zozoUrl) return brand.zozoUrl;
  const query = encodeURIComponent(brand.nameEn);
  return `https://zozo.jp/search/?p_keyv=${query}`;
}
