import { CheckSquare, ExternalLink, Search, ShoppingBag, Square, X } from 'lucide-react';
import type { Brand, BrandCategory } from '../types';
import { CATEGORY_LIST, CATEGORY_META } from '../utils/category';
import { getBrandOfficialUrl, getBrandZozoUrl } from '../utils/brandLinks';
import { BrandLogo } from './BrandLogo';

export type CategoryFilter = 'すべて' | BrandCategory;

interface BrandFilterPanelProps {
  brands: Brand[];
  filteredBrands: Brand[];
  selectedBrandIds: Set<string>;
  searchQuery: string;
  activeCategory: CategoryFilter;
  storeCountsByBrand: Record<string, number>;
  visibleStoreCount: number;
  onSearchChange: (value: string) => void;
  onCategoryChange: (category: CategoryFilter) => void;
  onToggleBrand: (brandId: string) => void;
  onSelectAll: () => void;
  onClearAll: () => void;
  inputId?: string;
}

export function BrandFilterPanel({
  brands,
  filteredBrands,
  selectedBrandIds,
  searchQuery,
  activeCategory,
  storeCountsByBrand,
  visibleStoreCount,
  onSearchChange,
  onCategoryChange,
  onToggleBrand,
  onSelectAll,
  onClearAll,
  inputId = 'brand-search-input',
}: BrandFilterPanelProps) {
  const isFiltered = searchQuery.trim().length > 0 || activeCategory !== 'すべて';
  const filteredSelectedCount = filteredBrands.filter((b) =>
    selectedBrandIds.has(b.id)
  ).length;

  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      {/* Search + Category controls */}
      <div className="shrink-0 space-y-3 border-b border-[#e4e2dc] px-4 pt-3 pb-3">
        <div className="relative">
          <label htmlFor={inputId} className="sr-only">
            ブランド名で検索（英語・カタカナ）
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400"
            aria-hidden="true"
          />
          <input
            id={inputId}
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="ブランド検索（英語・カタカナ）"
            className="w-full rounded-xl border border-[#e4e2dc] bg-[#f8f7f4] py-2.5 pr-9 pl-9 text-sm text-zinc-900 placeholder:text-zinc-400 transition focus:border-zinc-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-zinc-900/10"
            autoComplete="off"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="検索キーワードをクリア"
              className="absolute top-1/2 right-2.5 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-zinc-400 transition hover:bg-zinc-200/70 hover:text-zinc-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Category Filter Pills */}
        <div
          className="flex flex-wrap gap-1.5"
          role="tablist"
          aria-label="ブランドカテゴリ"
        >
          {(['すべて', ...CATEGORY_LIST] as CategoryFilter[]).map((cat) => {
            const active = activeCategory === cat;
            const dotColor = cat === 'すべて' ? null : CATEGORY_META[cat].color;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onCategoryChange(cat)}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                  active
                    ? 'border-zinc-900 bg-zinc-900 text-white shadow-xs'
                    : 'border-[#e4e2dc] bg-white text-zinc-600 hover:border-zinc-400 hover:text-zinc-900'
                }`}
              >
                {dotColor && (
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{
                      backgroundColor: active ? '#ffffff' : dotColor,
                    }}
                    aria-hidden="true"
                  />
                )}
                {cat}
              </button>
            );
          })}
        </div>

        {/* Select All / Clear All Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <p className="whitespace-nowrap text-xs text-zinc-500">
            <span className="font-semibold text-zinc-900 tabular-nums">
              {selectedBrandIds.size}
            </span>
            /{brands.length} ブランド
            <span className="mx-1.5 text-zinc-300">•</span>
            <span className="font-semibold text-zinc-900 tabular-nums">
              {visibleStoreCount}
            </span>{' '}
            店舗
          </p>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onSelectAll}
              disabled={filteredBrands.length === 0 || filteredSelectedCount === filteredBrands.length}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#e4e2dc] bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 transition hover:border-zinc-400 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <CheckSquare className="h-3.5 w-3.5 shrink-0" />
              {isFiltered ? '表示中を全選択' : 'すべて選択'}
            </button>
            <button
              type="button"
              onClick={onClearAll}
              disabled={isFiltered ? filteredSelectedCount === 0 : selectedBrandIds.size === 0}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#e4e2dc] bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 transition hover:border-zinc-400 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Square className="h-3.5 w-3.5 shrink-0" />
              選択解除
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Brand List */}
      <div className="custom-scroll min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {filteredBrands.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
            <p className="text-sm font-medium text-zinc-700">
              該当するブランドが見つかりません
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              キーワードやカテゴリを変更してお試しください
            </p>
            <button
              type="button"
              onClick={() => {
                onSearchChange('');
                onCategoryChange('すべて');
              }}
              className="mt-3 rounded-lg bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-zinc-800"
            >
              条件をリセット
            </button>
          </div>
        ) : (
          <ul className="space-y-1" role="list" aria-label="ブランド一覧">
            {filteredBrands.map((brand) => {
              const checked = selectedBrandIds.has(brand.id);
              const meta = CATEGORY_META[brand.category];
              const count = storeCountsByBrand[brand.id] ?? 0;
              const officialUrl = getBrandOfficialUrl(brand);
              const zozoUrl = getBrandZozoUrl(brand);

              return (
                <li
                  key={brand.id}
                  className={`rounded-xl px-3 py-2 transition ${
                    checked
                      ? 'bg-[#f8f7f4] hover:bg-[#f0eee8]'
                      : 'hover:bg-zinc-50'
                  }`}
                >
                  <label className="brand-checkbox-label flex cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleBrand(brand.id)}
                      className="brand-checkbox h-4 w-4 shrink-0 cursor-pointer rounded border-zinc-300"
                    />
                    <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2">
                        <BrandLogo brand={brand} size="sm" />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-zinc-900 leading-snug">
                            {brand.nameEn}
                          </span>
                          <span className="block truncate text-[11px] text-zinc-500">
                            {brand.nameJa}
                          </span>
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        <span
                          className="rounded-md px-1.5 py-0.5 text-[10px] font-medium"
                          style={{
                            backgroundColor: meta.bgLight,
                            color: meta.textColor,
                          }}
                        >
                          {meta.shortLabel}
                        </span>
                        <span
                          className={`min-w-[1.5rem] rounded-full px-1.5 py-0.5 text-center text-[10px] font-semibold tabular-nums ${
                            count > 0
                              ? 'bg-zinc-900/8 text-zinc-700'
                              : 'bg-zinc-100 text-zinc-400'
                          }`}
                          title={`登録店舗数: ${count}`}
                        >
                          {count}
                        </span>
                      </span>
                    </span>
                  </label>

                  {/* Official Site & ZOZOTOWN Links */}
                  <div className="mt-1.5 flex items-center gap-2 pl-7">
                    <a
                      href={officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-[#e4e2dc] bg-white px-2 py-0.5 text-[10px] font-medium text-zinc-700 transition hover:border-zinc-400 hover:text-zinc-900"
                    >
                      <ExternalLink className="h-2.5 w-2.5" />
                      公式サイト
                    </a>
                    <a
                      href={zozoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-[#e4e2dc] bg-white px-2 py-0.5 text-[10px] font-medium text-zinc-700 transition hover:border-zinc-900 hover:bg-zinc-900 hover:text-white"
                    >
                      <ShoppingBag className="h-2.5 w-2.5" />
                      ZOZOTOWN
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
