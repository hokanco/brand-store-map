import type {
  PriceOffer,
  PriceSearchResponse,
  PriceSearchSettings,
  ProductScanResult,
} from '../types';

const EXCLUDED_KEYWORDS = ['中古', 'used', 'レンタル', '箱のみ'];
const GEMINI_SCAN_MODEL = 'gemini-3.5-flash-lite';

async function buildGeminiErrorMessage(res: Response, context: string): Promise<string> {
  let detail = '';
  try {
    const body = (await res.json()) as { error?: { message?: string; status?: string } };
    if (body.error?.message) {
      detail = body.error.message;
    } else if (body.error?.status) {
      detail = body.error.status;
    }
  } catch {
    // ignore JSON parse errors
  }

  let hint = '';
  const lower = detail.toLowerCase();
  if (res.status === 400 && lower.includes('api key')) {
    hint = 'APIキーが無効か余分な空白が含まれています。';
  } else if (res.status === 403) {
    hint = 'APIキーの権限・リファラー制限を確認してください。';
  } else if (res.status === 429) {
    hint = '無料枠の利用上限（レート制限）に達しました。少し待ってから再試行してください。';
  }

  const parts = [`${context} (HTTP ${res.status})`];
  if (detail) parts.push(detail.slice(0, 140));
  if (hint) parts.push(hint);
  return parts.join(' / ');
}

export const PRICE_SEARCH_SETTINGS_KEY = 'brandmap_price_search_settings';

export const DEFAULT_PRICE_SEARCH_SETTINGS: PriceSearchSettings = {
  excludeUsed: true,
  geminiApiKey: '',
  yahooClientId: '',
  yahooProxyUrl: '',
};

export function loadPriceSearchSettings(): PriceSearchSettings {
  try {
    const raw = window.localStorage.getItem(PRICE_SEARCH_SETTINGS_KEY);
    if (!raw) return DEFAULT_PRICE_SEARCH_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PriceSearchSettings>;
    return {
      excludeUsed: typeof parsed.excludeUsed === 'boolean' ? parsed.excludeUsed : true,
      geminiApiKey: typeof parsed.geminiApiKey === 'string' ? parsed.geminiApiKey : '',
      yahooClientId: typeof parsed.yahooClientId === 'string' ? parsed.yahooClientId : '',
      yahooProxyUrl: typeof parsed.yahooProxyUrl === 'string' ? parsed.yahooProxyUrl : '',
    };
  } catch {
    return DEFAULT_PRICE_SEARCH_SETTINGS;
  }
}

export function savePriceSearchSettings(settings: PriceSearchSettings): void {
  try {
    window.localStorage.setItem(PRICE_SEARCH_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export function buildAmazonSearchUrl(brand: string, productCode: string): string {
  const q = encodeURIComponent(`${brand} ${productCode}`.trim());
  return `https://www.amazon.co.jp/s?k=${q}`;
}

export function buildZozoSearchUrl(brand: string, productCode: string): string {
  const q = encodeURIComponent(`${brand} ${productCode}`.trim());
  return `https://zozo.jp/search/?p_keyv=${q}&p_stype=1`;
}

export function buildYahooShoppingSearchUrl(brand: string, productCode: string): string {
  const q = encodeURIComponent(`${brand} ${productCode}`.trim());
  return `https://shopping.yahoo.co.jp/search?p=${q}&X=2`;
}

export function buildGoogleShoppingUrl(brand: string, productCode: string): string {
  const q = encodeURIComponent(`${brand} ${productCode}`.trim());
  return `https://www.google.com/search?tbm=shop&q=${q}`;
}

export function buildMercariSearchUrl(brand: string, productCode: string): string {
  const q = encodeURIComponent(`${brand} ${productCode}`.trim());
  return `https://jp.mercari.com/search?keyword=${q}`;
}

function shouldExcludeTitle(title: string): boolean {
  const lower = title.toLowerCase();
  return EXCLUDED_KEYWORDS.some((kw) => lower.includes(kw));
}

function filterAndSortOffers(
  rawOffers: PriceOffer[],
  excludeUsed: boolean
): { offers: PriceOffer[]; excludedCount: number } {
  let excludedCount = 0;
  const filtered = rawOffers.filter((item) => {
    if (!item || typeof item.price !== 'number' || !Number.isFinite(item.price) || item.price <= 0) {
      return false;
    }
    if (excludeUsed && shouldExcludeTitle(item.title)) {
      excludedCount += 1;
      return false;
    }
    return true;
  });

  filtered.sort((a, b) => a.price - b.price);
  return { offers: filtered, excludedCount };
}

function buildMockScanResult(): ProductScanResult {
  return {
    brand: 'LACOSTE',
    productCode: 'L1212AL',
    janCode: '4550392123456',
    isMock: true,
  };
}

function buildMockOffers(product: ProductScanResult): PriceOffer[] {
  const query = encodeURIComponent(`${product.brand} ${product.productCode}`.trim());
  return [
    {
      id: 'mock-zozo-yahoo',
      shopName: 'ZOZOTOWN Yahoo!店',
      source: 'yahoo',
      title: `${product.brand} ${product.productCode} 新品 正規品`,
      price: 15840,
      url: `https://shopping.yahoo.co.jp/search?p=${query}&X=2`,
    },
    {
      id: 'mock-yahoo',
      shopName: 'Yahoo!ショッピング',
      source: 'yahoo',
      title: `${product.brand} ${product.productCode} 送料無料 新品`,
      price: 16280,
      url: `https://shopping.yahoo.co.jp/search?p=${query}&X=2`,
    },
    {
      id: 'mock-official',
      shopName: '公式オンラインストア',
      source: 'official',
      title: `${product.brand} ${product.productCode} 定番モデル`,
      price: 17600,
      url: `https://www.google.com/search?q=${encodeURIComponent(`${product.brand} ${product.productCode} 公式`)}`,
    },
    {
      id: 'mock-used',
      shopName: 'リユースショップ（除外テスト用）',
      source: 'mock',
      title: `【中古】USED ${product.brand} ${product.productCode} 美品`,
      price: 8900,
      url: `https://www.google.com/search?q=${query}`,
    },
  ];
}

function extractJsonBlock(text: string): string | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const objMatch = text.match(/\{[\s\S]*\}/);
  if (objMatch) return objMatch[0];
  const arrMatch = text.match(/\[[\s\S]*\]/);
  if (arrMatch) return arrMatch[0];
  return null;
}

async function fileToBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('画像の読み込みに失敗しました'));
        return;
      }
      resolve({
        base64: dataUrl.slice(commaIdx + 1),
        mimeType: file.type || 'image/jpeg',
      });
    };
    reader.onerror = () => reject(new Error('画像の読み込みに失敗しました'));
    reader.readAsDataURL(file);
  });
}

/**
 * 写真からブランド名・品番・JANコードを解析する。
 * Gemini APIキー未設定時はモック結果を返す。
 */
export async function analyzeProductImage(
  file: File,
  settings: PriceSearchSettings
): Promise<ProductScanResult> {
  const apiKey = settings.geminiApiKey.trim();
  if (!apiKey) {
    await new Promise((resolve) => setTimeout(resolve, 650));
    return buildMockScanResult();
  }

  const { base64, mimeType } = await fileToBase64(file);
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_SCAN_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const prompt =
    'この写真（商品のタグ・ラベル・本体）からブランド名、品番（product_code）、JANコード（見つかれば13桁）を読み取り、次のJSON形式のみで返答してください: {"brand":"","product_code":"","jan_code":""}';

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            { inline_data: { mime_type: mimeType, data: base64 } },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    throw new Error(await buildGeminiErrorMessage(res, 'Gemini画像解析エラー'));
  }

  const json = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('\n') ?? '';
  const block = extractJsonBlock(text);
  if (!block) {
    throw new Error('画像からブランド・品番を抽出できませんでした');
  }

  const parsed = JSON.parse(block) as {
    brand?: string;
    product_code?: string;
    jan_code?: string;
  };

  return {
    brand: String(parsed.brand ?? '').trim() || '不明なブランド',
    productCode: String(parsed.product_code ?? '').trim(),
    janCode: parsed.jan_code ? String(parsed.jan_code).trim() : undefined,
    isMock: false,
  };
}

async function fetchYahooOffers(
  keyword: string,
  clientId: string,
  proxyUrl: string
): Promise<PriceOffer[]> {
  const trimmedProxy = proxyUrl.trim();
  const baseUrl = trimmedProxy
    ? trimmedProxy.replace(/\/+$/, '')
    : 'https://shopping.yahooapis.jp/ShoppingWebService/V3/itemSearch';
  const params = new URLSearchParams({
    query: keyword,
    results: '15',
    sort: '+price',
  });
  if (clientId) {
    params.set('appid', clientId);
  }
  const sep = baseUrl.includes('?') ? '&' : '?';
  const res = await fetch(`${baseUrl}${sep}${params.toString()}`);
  if (!res.ok) {
    throw new Error(`Yahoo! API error (${res.status})`);
  }
  const data = (await res.json()) as {
    hits?: {
      code?: string;
      name?: string;
      price?: number;
      url?: string;
      seller?: { name?: string };
      image?: { medium?: string; small?: string };
    }[];
  };

  return (data.hits ?? [])
    .map((item, idx) => {
      if (!item.url || typeof item.price !== 'number') return null;
      return {
        id: `yahoo-${item.code ?? idx}`,
        shopName: item.seller?.name ? `Yahoo! / ${item.seller.name}` : 'Yahoo!ショッピング',
        source: 'yahoo' as const,
        title: item.name ?? keyword,
        price: item.price,
        url: item.url,
        imageUrl: item.image?.medium ?? item.image?.small,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
}

/**
 * 抽出したブランド名・品番（あればJANコード）から最安値ショップを Yahoo!ショッピング API で検索する。
 * Client ID / プロキシURL 未設定時はモックデータ（除外テスト用の中古商品1件＋新品3店舗）を返す。
 */
export async function searchLowestPrices(
  product: ProductScanResult,
  settings: PriceSearchSettings
): Promise<PriceSearchResponse> {
  const keyword = [product.brand, product.productCode, product.janCode]
    .filter(Boolean)
    .join(' ')
    .trim();

  const yahooId = settings.yahooClientId.trim();
  const proxyUrl = settings.yahooProxyUrl.trim();
  if (!yahooId && !proxyUrl) {
    await new Promise((resolve) => setTimeout(resolve, 450));
    const { offers, excludedCount } = filterAndSortOffers(
      buildMockOffers(product),
      settings.excludeUsed
    );
    return {
      offers,
      usedMock: true,
      excludedCount,
      note: 'Yahoo! Client ID / 中継プロキシURLが未設定のため、モックの価格比較データ（3店舗分）を表示しています。右上の鍵アイコンから設定できます。',
    };
  }

  try {
    const raw = await fetchYahooOffers(keyword, yahooId, proxyUrl);
    const { offers, excludedCount } = filterAndSortOffers(raw, settings.excludeUsed);
    return { offers, usedMock: false, excludedCount };
  } catch (err) {
    const baseReason =
      err instanceof Error && err.message ? err.message : 'CORS制限やキー設定等';
    const corsHint =
      !proxyUrl && baseReason.toLowerCase().includes('failed to fetch')
        ? '\nブラウザのCORS制限でブロックされています。右上の鍵アイコン（APIキー設定）から「Yahoo! 中継プロキシURL」を設定してください。'
        : '';
    const { offers, excludedCount } = filterAndSortOffers(
      buildMockOffers(product),
      settings.excludeUsed
    );
    return {
      offers,
      usedMock: true,
      excludedCount,
      note: `Yahoo! API取得に失敗したため、モックデータを表示しています。\n詳細: ${baseReason}${corsHint}`,
    };
  }
}
