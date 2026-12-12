import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Search, Sparkles, X } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { useStore } from '../../context/StoreContext';
import { Product } from '../../types';
import { formatINR } from '../../utils/currency';

export const SearchOverlay: React.FC = () => {
  const {
    isSearchOpen,
    setIsSearchOpen,
    categories,
    loadingCategories,
    categoriesError,
    refreshCategories,
  } = useStore();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Product[]>([]);
  const [loadingResults, setLoadingResults] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (isSearchOpen) {
      setQuery('');
      setSearchError(null);
      const timer = window.setTimeout(() => inputRef.current?.focus(), 80);
      return () => window.clearTimeout(timer);
    }
  }, [isSearchOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isSearchOpen) setIsSearchOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isSearchOpen, setIsSearchOpen]);

  const fetchSearchResults = useCallback(async (searchQuery: string, signal?: AbortSignal) => {
    setLoadingResults(true);
    setSearchError(null);
    try {
      const params = new URLSearchParams();
      const trimmed = searchQuery.trim();
      if (trimmed) {
        params.set('q', trimmed);
      }
      params.set('sort', 'featured');
      const res = await apiRequest<{ products: Product[] }>(
        `/api/products?${params.toString()}`,
        { signal }
      );
      setResults(trimmed ? res.products : res.products.slice(0, 4));
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setResults([]);
      setSearchError(err instanceof Error ? err.message : 'Unable to search products');
    } finally {
      if (!signal?.aborted) {
        setLoadingResults(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!isSearchOpen) return;
    const controller = new AbortController();
    const delay = query.trim() ? 220 : 0;
    const timer = window.setTimeout(() => {
      fetchSearchResults(query, controller.signal);
    }, delay);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [isSearchOpen, query, fetchSearchResults]);

  const goToProduct = (slug: string) => {
    setIsSearchOpen(false);
    navigate(`/product/${slug}`);
  };

  return (
    <AnimatePresence>
      {isSearchOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[70] flex items-start justify-center pt-20 sm:pt-28 px-4 bg-[#18313F]/25 backdrop-blur-md"
          onClick={() => setIsSearchOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Search ShopSphere catalog"
        >
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.97 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl liquid-glass-elevated rounded-3xl overflow-hidden"
          >
            <div className="flex items-center gap-3 px-5 py-4 border-b border-[#A5D3E8]/45">
              <Search className="h-5 w-5 text-[#24B8B5] shrink-0" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search Vision X1, Studio Acoustics, titanium, spatial..."
                className="w-full bg-transparent text-[#18313F] placeholder:text-[#91A6B2] text-base focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setIsSearchOpen(false)}
                aria-label="Close search"
                className="h-8 w-8 rounded-full bg-[#EDF6FA] hover:bg-[#D6EAF5] flex items-center justify-center text-[#607987]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-5 max-h-[65vh] overflow-y-auto">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-widest text-[#91A6B2] mb-2.5 px-2">
                  {query.trim() ? 'Matching Hardware' : 'Popular Picks'}
                </div>
                {loadingResults ? (
                  <div className="px-3 py-8 text-center text-xs text-[#607987]">
                    Searching catalogue...
                  </div>
                ) : searchError ? (
                  <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-center justify-between gap-3 text-xs text-rose-700">
                    <span>{searchError}</span>
                    <button
                      type="button"
                      onClick={() => fetchSearchResults(query)}
                      className="px-3 py-1 rounded-full bg-white text-[#164D59] font-semibold border border-[#A5D3E8]"
                    >
                      Retry
                    </button>
                  </div>
                ) : results.length === 0 ? (
                  <div className="px-3 py-8 text-center text-sm text-[#607987]">
                    No products found matching “{query}”. Try Spatial, Audio, or Titanium.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {results.map((prod) => (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => goToProduct(prod.slug)}
                        className="w-full flex items-center justify-between gap-4 p-2.5 rounded-2xl hover:bg-[#D6EAF5]/45 transition-colors text-left group"
                      >
                        <div className="flex items-center gap-3.5">
                          <img
                            src={prod.heroImage}
                            alt={prod.name}
                            className="h-12 w-12 rounded-xl object-cover bg-[#164D59] border border-white"
                          />
                          <div>
                            <div className="text-sm font-semibold text-[#18313F] group-hover:text-[#164D59] transition-colors">
                              {prod.name}
                            </div>
                            <div className="text-xs text-[#607987] line-clamp-1">
                              {prod.tagline}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-sm font-semibold text-[#164D59]">
                            {formatINR(prod.price)}
                          </span>
                          <ArrowRight className="h-4 w-4 text-[#91A6B2] group-hover:translate-x-0.5 group-hover:text-[#24B8B5] transition-all" />
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-[#A5D3E8]/40">
                <div className="text-[11px] font-semibold uppercase tracking-widest text-[#91A6B2] mb-2.5 px-2 flex items-center gap-1.5">
                  <Sparkles className="h-3 w-3 text-[#24B8B5]" />
                  Shop by Category
                </div>
                <div className="flex flex-wrap gap-2 px-1">
                  {loadingCategories ? (
                    <span className="text-xs text-[#607987] px-2">Loading categories...</span>
                  ) : categoriesError ? (
                    <div className="flex items-center gap-2 text-xs text-rose-700 px-2">
                      <span>{categoriesError}</span>
                      <button
                        type="button"
                        onClick={refreshCategories}
                        className="underline font-semibold text-[#164D59]"
                      >
                        Retry
                      </button>
                    </div>
                  ) : categories.length === 0 ? (
                    <span className="text-xs text-[#607987] px-2">No categories available.</span>
                  ) : (
                    categories.map((col) => (
                      <button
                        key={col.id}
                        type="button"
                        onClick={() => {
                          setIsSearchOpen(false);
                          navigate(`/catalog?category=${col.slug}`);
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-white/80 hover:bg-[#24B8B5]/15 border border-[#A5D3E8]/60 text-xs font-medium text-[#18313F] transition-colors"
                      >
                        {col.title}
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
