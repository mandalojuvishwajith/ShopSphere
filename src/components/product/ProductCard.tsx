import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { Box, Heart, Plus, Star } from 'lucide-react';
import { Product } from '../../types';
import { useStore } from '../../context/StoreContext';
import { formatINR } from '../../utils/currency';

interface ProductCardProps {
  product: Product;
  index?: number;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product, index = 0 }) => {
  const { addToBag, toggleFavourite, isFavourited } = useStore();
  const [selectedFinishId, setSelectedFinishId] = useState(product.finishes[0]?.id);
  const [adding, setAdding] = useState(false);
  const cardRef = useRef<HTMLElement>(null);
  const favourited = isFavourited(product.id);

  // Smooth pointer-based 3D card tilt
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const rotateX = useSpring(useTransform(mouseY, [-0.5, 0.5], [4.5, -4.5]), {
    stiffness: 260,
    damping: 26,
  });
  const rotateY = useSpring(useTransform(mouseX, [-0.5, 0.5], [-5.5, 5.5]), {
    stiffness: 260,
    damping: 26,
  });

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse' || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    mouseX.set(px);
    mouseY.set(py);
  };

  const handlePointerLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  const handleAdd = async () => {
    if (product.stock <= 0 || adding) return;
    setAdding(true);
    try {
      await addToBag(product.id, selectedFinishId, product.capacities?.[0], 1);
    } finally {
      window.setTimeout(() => setAdding(false), 300);
    }
  };

  return (
    <motion.article
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.45, delay: Math.min(index * 0.06, 0.24), ease: [0.22, 1, 0.36, 1] }}
      style={{ rotateX, rotateY, transformPerspective: 950 }}
      whileHover={{ y: -5 }}
      className="liquid-glass-card liquid-specular-sheen rounded-3xl overflow-hidden flex flex-col group"
    >
      {/* Top Studio Viewport */}
      <div className="p-2.5 pb-0">
        <div className="relative aspect-[4/3] rounded-2xl bg-gradient-to-b from-[#164D59] to-[#0E2F38] overflow-hidden border border-[#A5D3E8]/35">
          <Link to={`/product/${product.slug}`} className="block w-full h-full">
            <img
              src={product.heroImage}
              alt={product.name}
              loading="lazy"
              className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
            />
          </Link>

          {/* Top Badges */}
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
            <div className="flex items-center gap-1.5">
              {product.badge && (
                <span className="px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-white/90 backdrop-blur-md border border-white text-[#164D59] shadow-sm">
                  {product.badge}
                </span>
              )}
              {product.has3DModel && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-[#24B8B5]/90 backdrop-blur-md border border-white/40 text-white shadow-sm">
                  <Box className="h-3 w-3" />
                  3D
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => toggleFavourite(product.id)}
              aria-label={
                favourited
                  ? `Remove ${product.name} from Favourites`
                  : `Save ${product.name} to Favourites`
              }
              className={`pointer-events-auto h-8 w-8 rounded-full flex items-center justify-center backdrop-blur-md border transition-colors ${
                favourited
                  ? 'bg-[#24B8B5] border-white text-white shadow-md'
                  : 'bg-white/85 border-white text-[#607987] hover:text-[#164D59]'
              }`}
            >
              <Heart className={`h-3.5 w-3.5 ${favourited ? 'fill-current' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-[#607987] mb-1.5">
            <span className="uppercase tracking-wider font-semibold text-[#24B8B5]">
              {product.category}
            </span>
            <span className="inline-flex items-center gap-1 text-[#18313F] font-medium">
              <Star className="h-3 w-3 fill-[#24B8B5] text-[#24B8B5]" />
              {product.rating.toFixed(1)}
            </span>
          </div>

          <Link to={`/product/${product.slug}`} className="block">
            <h3 className="text-lg font-semibold text-[#18313F] tracking-tight group-hover:text-[#164D59] transition-colors">
              {product.name}
            </h3>
          </Link>
          <p className="mt-1 text-xs sm:text-sm text-[#607987] line-clamp-2 leading-relaxed">
            {product.tagline}
          </p>
        </div>

        {/* Finishes & Action Row */}
        <div className="space-y-3.5 pt-3 border-t border-[#A5D3E8]/40">
          {product.finishes.length > 0 && (
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2" role="radiogroup" aria-label="Finish options">
                {product.finishes.map((finish) => {
                  const active = finish.id === selectedFinishId;
                  return (
                    <button
                      key={finish.id}
                      type="button"
                      onClick={() => setSelectedFinishId(finish.id)}
                      title={finish.name}
                      aria-label={finish.name}
                      aria-checked={active}
                      role="radio"
                      className={`h-5 w-5 rounded-full border transition-transform ${
                        active
                          ? 'scale-110 ring-2 ring-[#24B8B5] ring-offset-2 ring-offset-white border-[#164D59]/40'
                          : 'border-[#91A6B2]/50 hover:scale-105'
                      }`}
                      style={{ backgroundColor: finish.hex }}
                    />
                  );
                })}
              </div>
              <span className="text-[11px] text-[#607987] truncate max-w-[140px]">
                {product.finishes.find((f) => f.id === selectedFinishId)?.name}
              </span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-lg font-semibold text-[#18313F]">
                {formatINR(product.price)}
              </span>
              {product.compareAtPrice && (
                <span className="ml-2 text-xs text-[#91A6B2] line-through">
                  {formatINR(product.compareAtPrice)}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Link
                to={`/product/${product.slug}`}
                className="px-3 py-1.5 rounded-full text-xs font-medium text-[#164D59] hover:bg-[#D6EAF5] bg-[#EDF6FA] border border-[#A5D3E8]/60 transition-colors"
              >
                Explore
              </Link>
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                disabled={product.stock <= 0 || adding}
                onClick={handleAdd}
                aria-label={`Add ${product.name} to Bag`}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#24B8B5] hover:bg-[#1FA5A2] text-white shadow-[0_6px_16px_rgba(36,184,181,0.28)] transition-colors disabled:opacity-45"
              >
                <Plus className="h-3.5 w-3.5" />
                {product.stock <= 0 ? 'Out' : 'Add to Bag'}
              </motion.button>
            </div>
          </div>
        </div>
      </div>
    </motion.article>
  );
};
