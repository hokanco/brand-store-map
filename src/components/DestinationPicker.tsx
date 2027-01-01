import { useState, type FormEvent } from 'react';
import { Flag, Loader2, MapPin, Search, X } from 'lucide-react';
import type { DestinationPlace } from '../types';
import {
  DESTINATION_PRESETS,
  searchDestinationPlaces,
} from '../services/geocodingService';

interface DestinationPickerProps {
  isOpen: boolean;
  currentDestination: DestinationPlace | null;
  onSelect: (place: DestinationPlace) => void;
  onClear: () => void;
  onClose: () => void;
}

export function DestinationPicker({
  isOpen,
  currentDestination,
  onSelect,
  onClear,
  onClose,
}: DestinationPickerProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<DestinationPlace[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;

    setIsSearching(true);
    setErrorMessage(null);
    setHasSearched(true);
    try {
      const places = await searchDestinationPlaces(trimmed);
      setResults(places);
    } catch {
      setErrorMessage('検索できませんでした。時間をおいて再度お試しください。');
      setResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1100] flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="行き先を設定"
    >
      <div
        className="absolute inset-0 bg-zinc-950/40 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <div className="relative flex max-h-[82dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-w-md sm:rounded-2xl">
        {/* Header */}
        <div className="shrink-0 border-b border-[#e4e2dc] px-4 pt-3 pb-3">
          <div
            className="mx-auto mb-2.5 h-1.5 w-10 rounded-full bg-zinc-300 sm:hidden"
            aria-hidden="true"
          />
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500 text-white">
                <Flag className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-zinc-900">
                  行き先を設定
                </h2>
                <p className="text-[11px] text-zinc-500">
                  駅名・施設名・住所から距離や周辺店舗を確認
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="閉じる"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 transition hover:bg-zinc-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-3 flex gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="例: 渋谷駅、新宿伊勢丹、横浜"
                className="w-full rounded-xl border border-[#e4e2dc] bg-[#f8f7f4] py-2.5 pr-8 pl-9 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-zinc-900/10"
                autoFocus
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setResults([]);
                    setHasSearched(false);
                  }}
                  aria-label="クリア"
                  className="absolute top-1/2 right-2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              disabled={isSearching || !query.trim()}
              className="inline-flex shrink-0 items-center justify-center rounded-xl bg-zinc-900 px-4 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-40"
            >
              {isSearching ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                '検索'
              )}
            </button>
          </form>
        </div>

        {/* Body */}
        <div className="custom-scroll min-h-0 flex-1 overflow-y-auto px-4 py-3 pb-safe">
          {currentDestination && (
            <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold text-amber-800">
                  現在の行き先
                </p>
                <p className="truncate text-xs font-bold text-zinc-900">
                  {currentDestination.label}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClear();
                  onClose();
                }}
                className="shrink-0 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 transition hover:bg-amber-100"
              >
                解除
              </button>
            </div>
          )}

          {errorMessage && (
            <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
              {errorMessage}
            </p>
          )}

          {hasSearched && !isSearching && (
            <div className="mb-4">
              <p className="mb-1.5 text-[11px] font-semibold text-zinc-500">
                検索結果
              </p>
              {results.length === 0 ? (
                <p className="rounded-xl bg-zinc-50 px-3 py-4 text-center text-xs text-zinc-500">
                  該当する場所が見つかりませんでした
                </p>
              ) : (
                <ul className="space-y-1">
                  {results.map((place, idx) => (
                    <li key={`${place.lat}-${place.lng}-${idx}`}>
                      <button
                        type="button"
                        onClick={() => {
                          onSelect(place);
                          onClose();
                        }}
                        className="flex w-full items-start gap-2.5 rounded-xl border border-[#eceae4] bg-white px-3 py-2.5 text-left transition hover:border-zinc-400 hover:bg-zinc-50"
                      >
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-zinc-900">
                            {place.label}
                          </span>
                          {place.address && (
                            <span className="block truncate text-[11px] text-zinc-500">
                              {place.address}
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div>
            <p className="mb-2 text-[11px] font-semibold text-zinc-500">
              よく使われるエリア
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {DESTINATION_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    onSelect(preset);
                    onClose();
                  }}
                  className="flex items-center gap-1.5 rounded-xl border border-[#e4e2dc] bg-[#f8f7f4] px-3 py-2 text-left text-xs font-semibold text-zinc-800 transition hover:border-zinc-400 hover:bg-white"
                >
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                  <span className="truncate">{preset.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
