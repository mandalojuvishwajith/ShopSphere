import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Search, Sparkles, X } from 'lucide-react';
import { COLLECTIONS } from '../../data/catalog';
import { useStore } from '../../context/StoreContext';
import { formatINR } from '../../utils/currency';

export const SearchOverlay: React.FC = () => {
  const { isSearchOpen, setIsSearchOpen, products } = useStore();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (isSearchOpen) {
      setQuery('');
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

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products.slice(0, 4);
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.tagline.toLowerCase().includes(q)
    );
  }, [query, products]);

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
                  {query ? 'Matching Hardware' : 'Popular Picks'}
                </div>
                {results.length === 0 ? (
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
                  {COLLECTIONS.map((col) => (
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
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
