import type { Brand } from '../types';

/**
 * ブランド名から1〜2文字のモノグラム（ロゴ未取得時のフォールバック用）を生成する。
 */
export function getBrandInitials(nameEn: string): string {
  const cleaned = nameEn
    .replace(/['’+.&]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '?';

  const words = cleaned.split(' ').filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

/**
 * ブランドの公式サイトドメインからfavicon（ロゴマーク）URLを生成する。
 * Google Favicon API は API キー不要で軽量なPNGアイコンを返す。
 */
export function getBrandLogoUrl(brand?: Brand): string | null {
  if (!brand?.officialUrl) return null;
  try {
    const hostname = new URL(brand.officialUrl).hostname;
    if (!hostname) return null;
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=64`;
  } catch {
    return null;
  }
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
