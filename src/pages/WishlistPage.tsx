import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Heart, Sparkles } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { GlassButton, SectionHeading } from '../components/ui/GlassPrimitives';
import { ProductCard } from '../components/product/ProductCard';

export const WishlistPage: React.FC = () => {
  const { products, wishlistIds } = useStore();
  const navigate = useNavigate();

  const savedProducts = products.filter((p) => wishlistIds.includes(p.id));

  return (
    <div className="pt-28 sm:pt-32 pb-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
      <SectionHeading
        eyebrow="Saved Instruments"
        title="Your Favourites."
        subtitle="Compare titanium finishes or move hardware directly into your bag."
      />

      {savedProducts.length === 0 ? (
        <div className="liquid-glass rounded-3xl p-14 text-center max-w-xl mx-auto space-y-4">
          <div className="mx-auto h-14 w-14 rounded-full bg-[#24B8B5]/12 border border-[#24B8B5]/35 flex items-center justify-center text-[#24B8B5]">
            <Heart className="h-6 w-6" />
          </div>
          <h2 className="text-xl font-semibold text-[#18313F]">No favourites saved yet</h2>
          <p className="text-sm text-[#607987]">
            Tap the heart icon on any ShopSphere instrument to track finishes and stock availability.
          </p>
          <GlassButton onClick={() => navigate('/catalog')}>
            <Sparkles className="h-4 w-4" />
            Explore Hardware
          </GlassButton>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {savedProducts.map((prod, idx) => (
            <ProductCard key={prod.id} product={prod} index={idx} />
          ))}
        </div>
      )}
    </div>
  );
};
