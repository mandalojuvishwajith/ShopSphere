import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, Sparkles } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/product/ProductCard';
import { GlassBadge, SectionHeading } from '../components/ui/GlassPrimitives';
import { ProductCategory } from '../types';

const CATEGORIES: ('All' | ProductCategory)[] = [
  'All',
  'Spatial',
  'Audio',
  'Computing',
  'Wearables',
  'Home',
  'Accessories',
];

type SortOption = 'featured' | 'price-asc' | 'price-desc' | 'rating';

export const CatalogPage: React.FC = () => {
  const { products, loadingProducts } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCat = (searchParams.get('category') as ProductCategory) || 'All';

  const [category, setCategory] = useState<'All' | ProductCategory>(
    CATEGORIES.includes(initialCat) ? initialCat : 'All'
  );
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [only3D, setOnly3D] = useState(false);

  React.useEffect(() => {
    const paramCat = (searchParams.get('category') as ProductCategory) || 'All';
    setCategory(CATEGORIES.includes(paramCat) ? paramCat : 'All');
  }, [searchParams]);

  const handleCategoryChange = (cat: 'All' | ProductCategory) => {
    setCategory(cat);
    if (cat === 'All') {
      searchParams.delete('category');
    } else {
      searchParams.set('category', cat);
    }
    setSearchParams(searchParams, { replace: true });
  };

  const filtered = useMemo(() => {
    let list = products.filter((p) => {
      if (category !== 'All' && p.category !== category) return false;
      if (only3D && !p.has3DModel) return false;
      return true;
    });

    switch (sortBy) {
      case 'price-asc':
        list = [...list].sort((a, b) => a.price - b.price);
        break;
      case 'price-desc':
        list = [...list].sort((a, b) => b.price - a.price);
        break;
      case 'rating':
        list = [...list].sort((a, b) => b.rating - a.rating);
        break;
      default:
        break;
    }
    return list;
  }, [products, category, only3D, sortBy]);

  return (
    <div className="pt-28 sm:pt-32 pb-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
      <SectionHeading
        eyebrow="Explore Hardware"
        title="Engineered instruments for every studio."
        subtitle="Filter by category, inspect interactive 3D models, or compare titanium finishes."
        action={
          <GlassBadge accent>
            <Sparkles className="h-3 w-3 text-[#24B8B5]" />
            {filtered.length} {filtered.length === 1 ? 'Product' : 'Products'}
          </GlassBadge>
        }
      />

      {/* Frozen Glass Filter Toolbar */}
      <div className="liquid-glass rounded-3xl p-4 sm:p-5 mb-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => {
            const active = category === cat;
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
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setOnly3D((v) => !v)}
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
              onChange={(e) => setSortBy(e.target.value as SortOption)}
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

      {/* Product Grid */}
      {loadingProducts ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="liquid-glass rounded-3xl h-96 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="liquid-glass rounded-3xl p-14 text-center space-y-3">
          <p className="text-lg font-semibold text-[#18313F]">No instruments match your filters.</p>
          <p className="text-sm text-[#607987]">Try clearing the 3D filter or choosing All categories.</p>
          <button
            type="button"
            onClick={() => {
              setOnly3D(false);
              handleCategoryChange('All');
            }}
            className="mt-2 px-5 py-2 rounded-full bg-[#24B8B5] text-xs font-semibold text-white"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((prod, idx) => (
            <ProductCard key={prod.id} product={prod} index={idx} />
          ))}
        </div>
      )}
    </div>
  );
};
