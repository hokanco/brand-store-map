import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  ExternalLink,
  ImagePlus,
  KeyRound,
  Loader2,
  Package,
  Search,
  ShoppingBag,
  Tag,
  X,
} from 'lucide-react';
import type {
  PriceSearchResponse,
  PriceSearchSettings,
  ProductScanResult,
} from '../types';
import {
  analyzeProductImage,
  buildAmazonSearchUrl,
  buildGoogleShoppingUrl,
  buildMercariSearchUrl,
  buildYahooShoppingSearchUrl,
  buildZozoSearchUrl,
  loadPriceSearchSettings,
  savePriceSearchSettings,
  searchLowestPrices,
} from '../services/priceSearchService';

interface CameraPriceModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SOURCE_BADGE_STYLE: Record<string, { bg: string; text: string; label: string }> = {
  yahoo: { bg: '#eff6ff', text: '#1d4ed8', label: 'Yahoo!' },
  official: { bg: '#f4f4f5', text: '#18181b', label: '公式' },
  mock: { bg: '#fefce8', text: '#a16207', label: 'サンプル' },
};

export function CameraPriceModal({ isOpen, onClose }: CameraPriceModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [settings, setSettings] = useState<PriceSearchSettings>(() =>
    loadPriceSearchSettings()
  );
  const [view, setView] = useState<'main' | 'api-settings'>('main');

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ProductScanResult | null>(null);

  const [isSearchingPrices, setIsSearchingPrices] = useState(false);
  const [priceResponse, setPriceResponse] = useState<PriceSearchResponse | null>(null);
  const [priceError, setPriceError] = useState<string | null>(null);

  useEffect(() => {
    savePriceSearchSettings(settings);
  }, [settings]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (!isOpen) return null;

  const updateSettings = (patch: Partial<PriceSearchSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const nextPreview = URL.createObjectURL(file);
    setPreviewUrl(nextPreview);
    setScanError(null);
    setPriceError(null);
    setPriceResponse(null);
    setIsScanning(true);

    try {
      const result = await analyzeProductImage(file, settings);
      setScanResult(result);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : '写真の解析に失敗しました');
    } finally {
      setIsScanning(false);
      e.target.value = '';
    }
  };

  const handleDemoScan = async () => {
    setScanError(null);
    setPriceError(null);
    setPriceResponse(null);
    setIsScanning(true);
    try {
      await new Promise((r) => setTimeout(r, 400));
      setScanResult({
        brand: 'LACOSTE',
        productCode: 'L1212AL',
        janCode: '4550392123456',
        isMock: true,
      });
    } finally {
      setIsScanning(false);
    }
  };

  const handleSearchPrices = async (overrideResult?: ProductScanResult) => {
    const target = overrideResult ?? scanResult;
    if (!target || (!target.brand.trim() && !target.productCode.trim())) return;
    setIsSearchingPrices(true);
    setPriceError(null);
    try {
      const res = await searchLowestPrices(target, settings);
      setPriceResponse(res);
    } catch (err) {
      setPriceError(err instanceof Error ? err.message : '価格検索に失敗しました');
    } finally {
      setIsSearchingPrices(false);
    }
  };

  const queryBrand = scanResult?.brand ?? '';
  const queryCode = scanResult?.productCode ?? '';
  const hasQuery = Boolean(queryBrand.trim() || queryCode.trim());

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-end justify-center bg-zinc-900/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="写真からブランド・品番解析＆最安値検索"
    >
      <div
        className="absolute inset-0"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        {/* Header */}
        <header className="flex shrink-0 items-center justify-between border-b border-[#e4e2dc] bg-[#f8f7f4] px-4 py-3">
          {view === 'api-settings' ? (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setView('main')}
                aria-label="戻る"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#e4e2dc] bg-white text-zinc-700 transition hover:border-zinc-400"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <div>
                <h2 className="text-sm font-bold text-zinc-900">APIキー設定</h2>
                <p className="text-[10px] text-zinc-500">
                  ブラウザ内にのみ自動保存されます
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-900 text-white">
                <Camera className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-zinc-900">
                  写真から品番解析・最安値検索
                </h2>
                <p className="text-[10px] text-zinc-500">
                  Yahoo!ショッピング API（無料・最安値順）
                </p>
              </div>
            </div>
          )}

          <div className="flex items-center gap-1.5">
            {view === 'main' && (
              <button
                type="button"
                onClick={() => setView('api-settings')}
                aria-label="APIキー設定を開く"
                title="APIキー設定"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#e4e2dc] bg-white text-zinc-700 transition hover:border-zinc-900 hover:bg-zinc-900 hover:text-white"
              >
                <KeyRound className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="閉じる"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-200/70 text-zinc-600 transition hover:bg-zinc-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {view === 'api-settings' ? (
          <>
            <div className="custom-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
              <div className="space-y-3 rounded-2xl border border-[#e4e2dc] bg-[#f8f7f4] p-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="gemini-api-key"
                      className="text-xs font-bold text-zinc-900"
                    >
                      Gemini API Key
                    </label>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        settings.geminiApiKey.trim()
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-zinc-200/80 text-zinc-600'
                      }`}
                    >
                      {settings.geminiApiKey.trim() ? '設定済み' : '未設定'}
                    </span>
                  </div>
                  <input
                    id="gemini-api-key"
                    type="password"
                    value={settings.geminiApiKey}
                    onChange={(e) => updateSettings({ geminiApiKey: e.target.value })}
                    placeholder="AIza..."
                    className="w-full rounded-xl border border-[#e4e2dc] bg-white px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
                  />
                  <p className="text-[10px] leading-relaxed text-zinc-500">
                    写真からのブランド名・品番・JANコード読み取りに使用します（Gemini無料枠で利用可能）。
                  </p>
                </div>

                <div className="border-t border-[#e4e2dc] pt-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="yahoo-client-id"
                      className="text-xs font-bold text-zinc-900"
                    >
                      Yahoo! Client ID
                    </label>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        settings.yahooClientId.trim()
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-zinc-200/80 text-zinc-600'
                      }`}
                    >
                      {settings.yahooClientId.trim() ? '設定済み' : '未設定'}
                    </span>
                  </div>
                  <input
                    id="yahoo-client-id"
                    type="password"
                    value={settings.yahooClientId}
                    onChange={(e) => updateSettings({ yahooClientId: e.target.value })}
                    placeholder="dj00aiZp..."
                    className="w-full rounded-xl border border-[#e4e2dc] bg-white px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
                  />
                  <p className="text-[10px] leading-relaxed text-zinc-500">
                    Yahoo!ショッピング商品検索APIのアプリケーションID（無料・1日50,000回まで）。
                  </p>
                </div>

                <div className="border-t border-[#e4e2dc] pt-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="yahoo-proxy-url"
                      className="text-xs font-bold text-zinc-900"
                    >
                      Yahoo! 中継プロキシURL
                    </label>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        settings.yahooProxyUrl.trim()
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-zinc-200/80 text-zinc-600'
                      }`}
                    >
                      {settings.yahooProxyUrl.trim() ? '設定済み' : '未設定'}
                    </span>
                  </div>
                  <input
                    id="yahoo-proxy-url"
                    type="url"
                    value={settings.yahooProxyUrl}
                    onChange={(e) => updateSettings({ yahooProxyUrl: e.target.value })}
                    placeholder="https://yahoo-proxy.xxxx.workers.dev"
                    className="w-full rounded-xl border border-[#e4e2dc] bg-white px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
                  />
                  <p className="text-[10px] leading-relaxed text-zinc-500">
                    ブラウザのCORS制限を回避するための Cloudflare Workers URL です。
                  </p>
                </div>
              </div>

              <p className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-[10px] leading-relaxed text-zinc-600">
                入力したキーはこの端末のブラウザ（localStorage）にのみ保存され、アプリ側のサーバーへ送信・共有されません。
              </p>
            </div>

            <footer className="shrink-0 border-t border-[#e4e2dc] bg-[#f8f7f4] px-4 py-3 pb-safe">
              <button
                type="button"
                onClick={() => setView('main')}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-zinc-800 active:scale-[0.99]"
              >
                <Check className="h-4 w-4" />
                設定を保存して戻る
              </button>
            </footer>
          </>
        ) : (
          <>
            {/* Scrollable Body */}
            <div className="custom-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">

          {/* Photo Capture / Upload */}
          <section className="space-y-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileChange}
              className="hidden"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isScanning}
                className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-zinc-900 px-4 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-zinc-800 active:scale-[0.99] disabled:opacity-60"
              >
                {isScanning ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ImagePlus className="h-4 w-4" />
                )}
                {isScanning ? '写真を解析中...' : '撮影 / 写真を選ぶ'}
              </button>
              <button
                type="button"
                onClick={handleDemoScan}
                disabled={isScanning}
                className="shrink-0 rounded-2xl border border-[#e4e2dc] bg-[#f8f7f4] px-3 py-3 text-xs font-semibold text-zinc-700 transition hover:border-zinc-400 hover:bg-zinc-100 disabled:opacity-60"
              >
                お試し解析
              </button>
            </div>

            {previewUrl && (
              <div className="overflow-hidden rounded-2xl border border-[#e4e2dc] bg-[#f8f7f4]">
                <img
                  src={previewUrl}
                  alt="解析対象の商品写真"
                  className="max-h-40 w-full object-contain"
                />
              </div>
            )}

            {scanError && (
              <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {scanError}
              </p>
            )}
          </section>

          {/* Parsed Result Card */}
          <section className="space-y-2.5 rounded-2xl border border-[#e4e2dc] bg-[#f8f7f4] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-900">
                <Tag className="h-3.5 w-3.5 text-zinc-500" />
                ブランド・品番の解析結果
              </div>
              {scanResult?.isMock && (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                  モック解析
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="mb-0.5 block text-[10px] font-medium text-zinc-500">
                  ブランド名 (brand)
                </span>
                <input
                  type="text"
                  value={scanResult?.brand ?? ''}
                  onChange={(e) =>
                    setScanResult((prev) => ({
                      brand: e.target.value,
                      productCode: prev?.productCode ?? '',
                      janCode: prev?.janCode,
                      isMock: prev?.isMock ?? false,
                    }))
                  }
                  placeholder="例: LACOSTE"
                  className="w-full rounded-lg border border-[#e4e2dc] bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-0.5 block text-[10px] font-medium text-zinc-500">
                  品番 (product_code)
                </span>
                <input
                  type="text"
                  value={scanResult?.productCode ?? ''}
                  onChange={(e) =>
                    setScanResult((prev) => ({
                      brand: prev?.brand ?? '',
                      productCode: e.target.value,
                      janCode: prev?.janCode,
                      isMock: prev?.isMock ?? false,
                    }))
                  }
                  placeholder="例: L1212AL"
                  className="w-full rounded-lg border border-[#e4e2dc] bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-0.5 block text-[10px] font-medium text-zinc-500">
                JANコード（任意）
              </span>
              <input
                type="text"
                value={scanResult?.janCode ?? ''}
                onChange={(e) =>
                  setScanResult((prev) => ({
                    brand: prev?.brand ?? '',
                    productCode: prev?.productCode ?? '',
                    janCode: e.target.value || undefined,
                    isMock: prev?.isMock ?? false,
                  }))
                }
                placeholder="例: 4550392123456"
                className="w-full rounded-lg border border-[#e4e2dc] bg-white px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none tabular-nums"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#e4e2dc] bg-white px-3 py-1.5">
              <span className="text-[11px] font-medium text-zinc-700">
                「中古」「USED」「レンタル」「箱のみ」を除外
              </span>
              <input
                type="checkbox"
                checked={settings.excludeUsed}
                onChange={(e) => updateSettings({ excludeUsed: e.target.checked })}
                className="h-4 w-4 rounded border-zinc-300 accent-zinc-900"
              />
            </label>

            {/* Primary CTA right below result card */}
            <button
              type="button"
              onClick={() => handleSearchPrices()}
              disabled={!hasQuery || isSearchingPrices}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {isSearchingPrices ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              {isSearchingPrices ? '最安値ショップを検索中...' : '最安値ショップを探す'}
            </button>
          </section>

          {/* Price Comparison Results */}
          {(priceResponse || priceError) && (
            <section className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-zinc-900">
                  価格比較結果（税込・安い順）
                </h3>
                {priceResponse && priceResponse.excludedCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-600">
                    <Check className="h-3 w-3 text-emerald-600" />
                    中古等 {priceResponse.excludedCount}件を除外済み
                  </span>
                )}
              </div>

              {priceResponse?.note && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed whitespace-pre-line break-words text-amber-900">
                  {priceResponse.note}
                </p>
              )}

              {priceError && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {priceError}
                </p>
              )}

              {priceResponse && priceResponse.offers.length === 0 ? (
                <p className="rounded-2xl border border-[#e4e2dc] bg-[#f8f7f4] px-4 py-6 text-center text-xs text-zinc-500">
                  該当する新品商品が見つかりませんでした。
                </p>
              ) : (
                <ul className="space-y-2" role="list" aria-label="最安値ショップ一覧">
                  {priceResponse?.offers.map((offer, idx) => {
                    const isCheapest = idx === 0;
                    const badge = SOURCE_BADGE_STYLE[offer.source] ?? SOURCE_BADGE_STYLE.mock;
                    return (
                      <li
                        key={offer.id}
                        className={`rounded-2xl border p-3 transition ${
                          isCheapest
                            ? 'border-emerald-400 bg-emerald-50/75 shadow-xs'
                            : 'border-[#e4e2dc] bg-white'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#e4e2dc] bg-white">
                            {offer.imageUrl ? (
                              <img
                                src={offer.imageUrl}
                                alt=""
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <Package className="h-6 w-6 text-zinc-300" />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {isCheapest && (
                                <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                                  最安値
                                </span>
                              )}
                              <span
                                className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                                style={{ backgroundColor: badge.bg, color: badge.text }}
                              >
                                {badge.label}
                              </span>
                              <span className="truncate text-[11px] font-medium text-zinc-600">
                                {offer.shopName}
                              </span>
                            </div>

                            <p className="mt-1 line-clamp-2 text-xs font-medium leading-snug text-zinc-800">
                              {offer.title}
                            </p>

                            <div className="mt-2 flex items-center justify-between gap-2">
                              <span
                                className={`text-base font-extrabold tabular-nums ${
                                  isCheapest ? 'text-emerald-700' : 'text-zinc-900'
                                }`}
                              >
                                ¥{offer.price.toLocaleString('ja-JP')}
                                <span className="ml-0.5 text-[10px] font-medium text-zinc-500">
                                  税込
                                </span>
                              </span>

                              <a
                                href={offer.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-semibold text-white no-underline transition ${
                                  isCheapest
                                    ? 'bg-emerald-600 hover:bg-emerald-700'
                                    : 'bg-zinc-900 hover:bg-zinc-800'
                                }`}
                              >
                                購入ページを開く
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}
        </div>

        {/* Footer Quick Compare Links */}
        <footer className="shrink-0 border-t border-[#e4e2dc] bg-[#f8f7f4] px-4 py-3 pb-safe">
          <p className="mb-2 text-[10px] font-semibold text-zinc-500">
            クイック検索・比較（無料・API不要）
          </p>
          <div className="space-y-1.5">
            <div className="grid grid-cols-3 gap-1.5">
              <a
                href={buildZozoSearchUrl(queryBrand || 'ファッション', queryCode)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1 rounded-xl border border-[#e4e2dc] bg-white px-2 py-2 text-[11px] font-semibold text-zinc-800 no-underline transition hover:border-zinc-900 hover:bg-zinc-900 hover:text-white"
              >
                <ShoppingBag className="h-3 w-3 shrink-0" />
                ZOZO(新品)
              </a>
              <a
                href={buildYahooShoppingSearchUrl(queryBrand || 'ファッション', queryCode)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1 rounded-xl border border-[#e4e2dc] bg-white px-2 py-2 text-[11px] font-semibold text-zinc-800 no-underline transition hover:border-rose-400 hover:bg-rose-50"
              >
                Yahoo!(安い順)
              </a>
              <a
                href={buildAmazonSearchUrl(queryBrand || 'ファッション', queryCode)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1 rounded-xl border border-[#e4e2dc] bg-white px-2 py-2 text-[11px] font-semibold text-zinc-800 no-underline transition hover:border-amber-400 hover:bg-amber-50"
              >
                Amazon
              </a>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <a
                href={buildGoogleShoppingUrl(queryBrand || 'ファッション', queryCode)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1 rounded-xl border border-[#e4e2dc] bg-white px-2 py-2 text-[11px] font-semibold text-zinc-800 no-underline transition hover:border-blue-400 hover:bg-blue-50"
              >
                Googleショッピング比較
              </a>
              <a
                href={buildMercariSearchUrl(queryBrand || 'ファッション', queryCode)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1 rounded-xl border border-[#e4e2dc] bg-white px-2 py-2 text-[11px] font-semibold text-zinc-800 no-underline transition hover:border-red-400 hover:bg-red-50"
              >
                メルカリ（中古相場）
              </a>
            </div>
          </div>
        </footer>
          </>
        )}
      </div>
    </div>
  );
}
