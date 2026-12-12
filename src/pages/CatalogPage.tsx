import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertCircle, Search, SlidersHorizontal, Sparkles } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/product/ProductCard';
import { GlassBadge, GlassButton, SectionHeading } from '../components/ui/GlassPrimitives';
import { Product, ProductCategory } from '../types';

type SortOption = 'featured' | 'price-asc' | 'price-desc' | 'rating';
const VALID_SORTS: SortOption[] = ['featured', 'price-asc', 'price-desc', 'rating'];

export const CatalogPage: React.FC = () => {
  const { categories, loadingCategories, categoriesError, refreshCategories } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const paramCat = searchParams.get('category') || 'All';
  const paramQ = searchParams.get('q') || '';
  const paramOnly3D = searchParams.get('only3d') === 'true';
  const rawSort = searchParams.get('sort') as SortOption | null;
  const paramSort: SortOption = rawSort && VALID_SORTS.includes(rawSort) ? rawSort : 'featured';

  const [category, setCategory] = useState<'All' | ProductCategory | string>(paramCat || 'All');
  const [searchInput, setSearchInput] = useState(paramQ);
  const [debouncedQuery, setDebouncedQuery] = useState(paramQ);
  const [sortBy, setSortBy] = useState<SortOption>(paramSort);
  const [only3D, setOnly3D] = useState(paramOnly3D);

  const [items, setItems] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCategory(searchParams.get('category') || 'All');
    const qVal = searchParams.get('q') || '';
    setSearchInput(qVal);
    setDebouncedQuery(qVal);
    setOnly3D(searchParams.get('only3d') === 'true');
    const sVal = searchParams.get('sort') as SortOption | null;
    setSortBy(sVal && VALID_SORTS.includes(sVal) ? sVal : 'featured');
  }, [searchParams]);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === debouncedQuery.trim()) return;
    const timer = window.setTimeout(() => {
      setDebouncedQuery(trimmed);
      const next = new URLSearchParams(searchParams);
      if (trimmed) {
        next.set('q', trimmed);
      } else {
        next.delete('q');
      }
      setSearchParams(next, { replace: true });
    }, 240);
    return () => window.clearTimeout(timer);
  }, [searchInput, debouncedQuery, searchParams, setSearchParams]);

  const categoryTabs = useMemo(
    () => ['All', ...categories.map((c) => c.slug)],
    [categories]
  );

  const handleCategoryChange = (cat: string) => {
    setCategory(cat);
    const next = new URLSearchParams(searchParams);
    if (cat === 'All') {
      next.delete('category');
    } else {
      next.set('category', cat);
    }
    setSearchParams(next, { replace: true });
  };

  const handleToggle3D = () => {
    const nextVal = !only3D;
    setOnly3D(nextVal);
    const next = new URLSearchParams(searchParams);
    if (nextVal) {
      next.set('only3d', 'true');
    } else {
      next.delete('only3d');
    }
    setSearchParams(next, { replace: true });
  };

  const handleSortChange = (nextSort: SortOption) => {
    setSortBy(nextSort);
    const next = new URLSearchParams(searchParams);
    if (nextSort === 'featured') {
      next.delete('sort');
    } else {
      next.set('sort', nextSort);
    }
    setSearchParams(next, { replace: true });
  };

  const fetchFilteredProducts = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (debouncedQuery.trim()) {
          params.set('q', debouncedQuery.trim());
        }
        if (category && category !== 'All') {
          params.set('category', category);
        }
        if (only3D) {
          params.set('only3d', 'true');
        }
        params.set('sort', sortBy);

        const res = await apiRequest<{ products: Product[] }>(
          `/api/products?${params.toString()}`,
          { signal }
        );
        setItems(res.products);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Unable to load products from backend');
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [debouncedQuery, category, only3D, sortBy]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchFilteredProducts(controller.signal);
    return () => controller.abort();
  }, [fetchFilteredProducts]);

  return (
    <div className="pt-28 sm:pt-32 pb-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
      <SectionHeading
        eyebrow="Explore Hardware"
        title="Engineered instruments for every studio."
        subtitle="Filter by category, inspect interactive 3D models, or compare titanium finishes."
        action={
          <GlassBadge accent>
            <Sparkles className="h-3 w-3 text-[#24B8B5]" />
            {items.length} {items.length === 1 ? 'Product' : 'Products'}
          </GlassBadge>
        }
      />

      {/* Frozen Glass Filter Toolbar */}
      <div className="liquid-glass rounded-3xl p-4 sm:p-5 mb-10 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap gap-1.5 items-center">
            {loadingCategories ? (
              <span className="text-xs text-[#607987] px-2">Loading categories...</span>
            ) : categoriesError ? (
              <div className="inline-flex items-center gap-2 text-xs text-rose-700 px-2">
                <span>Categories unavailable ({categoriesError})</span>
                <button
                  type="button"
                  onClick={refreshCategories}
                  className="underline font-semibold text-[#164D59]"
                >
                  Retry
                </button>
              </div>
            ) : (
              categoryTabs.map((cat) => {
                const active = category.toLowerCase() === cat.toLowerCase();
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => handleCategoryChange(cat)}
                    className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#24B8B5] text-white shadow-[0_4px_14px_rgba(36,184,181,0.3)]'
                        : 'bg-white/75 text-[#607987] hover:bg-white hover:text-[#18313F] border border-[#A5D3E8]/40'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#24B8B5] absolute left-3.5 top-2.5" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search hardware..."
                aria-label="Search products"
                className="pl-9 pr-3.5 py-2 rounded-full bg-white/85 border border-[#A5D3E8]/60 text-xs text-[#18313F] placeholder:text-[#91A6B2] focus:border-[#24B8B5] focus:outline-none w-48 sm:w-56"
              />
            </div>

            <button
              type="button"
              onClick={handleToggle3D}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold border transition-colors ${
                only3D
                  ? 'bg-[#24B8B5]/15 border-[#24B8B5]/50 text-[#164D59]'
                  : 'bg-white/75 border-[#A5D3E8]/50 text-[#607987] hover:text-[#18313F]'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  only3D ? 'bg-[#24B8B5]' : 'bg-[#91A6B2]'
                }`}
              />
              Interactive 3D Only
            </button>

            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/85 border border-[#A5D3E8]/60 text-xs text-[#607987]">
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#24B8B5]" />
              <label htmlFor="sort-select" className="sr-only">
                Sort products
              </label>
              <select
                id="sort-select"
                value={sortBy}
                onChange={(e) => handleSortChange(e.target.value as SortOption)}
                className="bg-transparent text-[#18313F] font-medium focus:outline-none cursor-pointer"
              >
                <option value="featured">Popular Picks</option>
                <option value="price-asc">Price: Low to High (₹)</option>
                <option value="price-desc">Price: High to Low (₹)</option>
                <option value="rating">Highest Rated</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Product Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="liquid-glass rounded-3xl h-96 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="liquid-glass rounded-3xl p-12 text-center space-y-4 border border-rose-500/25">
          <div className="mx-auto h-12 w-12 rounded-full bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-600">
            <AlertCircle className="h-5 w-5" />
          </div>
          <p className="text-lg font-semibold text-[#18313F]">Unable to load catalogue</p>
          <p className="text-sm text-rose-700">{error}</p>
          <GlassButton onClick={() => fetchFilteredProducts()}>Retry</GlassButton>
        </div>
      ) : items.length === 0 ? (
        <div className="liquid-glass rounded-3xl p-14 text-center space-y-3">
          <p className="text-lg font-semibold text-[#18313F]">No instruments match your filters.</p>
          <p className="text-sm text-[#607987]">
            Try clearing your search query, disabling the 3D filter, or choosing All categories.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchInput('');
              setDebouncedQuery('');
              setOnly3D(false);
              setSortBy('featured');
              setCategory('All');
              setSearchParams(new URLSearchParams(), { replace: true });
            }}
            className="mt-2 px-5 py-2 rounded-full bg-[#24B8B5] text-xs font-semibold text-white"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((prod, idx) => (
            <ProductCard key={prod.id} product={prod} index={idx} />
          ))}
        </div>
      )}
    </div>
  );
};
