import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  Box,
  Check,
  Heart,
  Image as ImageIcon,
  Minus,
  PackageX,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { useStore } from '../context/StoreContext';
import { GlassBadge, GlassButton, GlassPanel } from '../components/ui/GlassPrimitives';
import { ProductCard } from '../components/product/ProductCard';
import { Product } from '../types';
import { formatINR } from '../utils/currency';

const StudioScene3D = lazy(() =>
  import('../components/three/StudioScene3D').then((m) => ({ default: m.StudioScene3D }))
);

export const ProductDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { products, addToBag, setIsBagOpen, toggleFavourite, isFavourited } = useStore();

  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState<boolean>(false);

  const [selectedFinishId, setSelectedFinishId] = useState('default');
  const [selectedCapacity, setSelectedCapacity] = useState<string | undefined>(undefined);
  const [quantity, setQuantity] = useState(1);
  const [activeSlide, setActiveSlide] = useState(0);
  const [viewMode, setViewMode] = useState<'gallery' | '3d'>('gallery');
  const [zoomActive, setZoomActive] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50 });

  const loadProduct = useCallback(
    async (signal?: AbortSignal) => {
      if (!slug) {
        setProduct(null);
        setNotFound(true);
        setError(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      setNotFound(false);
      try {
        const res = await apiRequest<{ product: Product }>(
          `/api/products/${encodeURIComponent(slug)}`,
          { signal }
        );
        setProduct(res.product);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setProduct(null);
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
        } else {
          setError(err instanceof Error ? err.message : 'Unable to load product details');
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [slug]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadProduct(controller.signal);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return () => controller.abort();
  }, [loadProduct]);

  useEffect(() => {
    if (!product) return;
    setSelectedFinishId(product.finishes[0]?.id || 'default');
    setSelectedCapacity(product.capacities?.[0]);
    setQuantity(1);
    setActiveSlide(0);
    setViewMode('gallery');
    setZoomActive(false);
  }, [product]);

  if (loading) {
    return (
      <div className="pt-28 sm:pt-32 pb-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
          <div className="lg:col-span-7 liquid-glass rounded-3xl h-[490px] animate-pulse" />
          <div className="lg:col-span-5 space-y-5">
            <div className="liquid-glass rounded-3xl h-56 animate-pulse" />
            <div className="liquid-glass rounded-3xl h-64 animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="pt-32 pb-20 px-4 sm:px-6 max-w-xl mx-auto">
        <div className="liquid-glass-elevated rounded-3xl p-8 text-center space-y-4 border border-rose-500/25">
          <div className="mx-auto h-12 w-12 rounded-full bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-600">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-semibold text-[#18313F]">
            Unable to Load Product Details
          </h1>
          <p className="text-sm text-rose-700">{error}</p>
          <div className="flex justify-center gap-3 pt-2">
            <GlassButton onClick={() => loadProduct()}>Retry</GlassButton>
            <GlassButton variant="glass" onClick={() => navigate('/catalog')}>
              Back to Catalogue
            </GlassButton>
          </div>
        </div>
      </div>
    );
  }

  if (notFound || !product) {
    return (
      <div className="pt-32 pb-20 px-4 sm:px-6 max-w-xl mx-auto">
        <div className="liquid-glass-elevated rounded-3xl p-10 text-center space-y-4">
          <div className="mx-auto h-14 w-14 rounded-full bg-[#EDF6FA] border border-[#A5D3E8] flex items-center justify-center text-[#164D59]">
            <PackageX className="h-6 w-6 text-[#24B8B5]" />
          </div>
          <GlassBadge>404 · Product Not Found</GlassBadge>
          <h1 className="text-2xl sm:text-3xl font-semibold glacier-gradient-text">
            Instrument Not Found
          </h1>
          <p className="text-sm text-[#607987]">
            No active hardware matches <span className="font-mono text-[#18313F]">{slug}</span>. It
            may have been archived or the URL is incorrect.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <GlassButton onClick={() => navigate('/catalog')}>Explore All Hardware</GlassButton>
            <GlassButton variant="glass" onClick={() => navigate(-1)}>
              Go Back
            </GlassButton>
          </div>
        </div>
      </div>
    );
  }

  const activeFinish =
    product.finishes.find((f) => f.id === selectedFinishId) || product.finishes[0];
  const favourited = isFavourited(product.id);
  const slides =
    product.gallery.length > 0
      ? product.gallery
      : [{ src: product.heroImage, alt: product.name, caption: product.tagline }];
  const currentSlide = slides[activeSlide] || slides[0];

  const related = products
    .filter((p) => p.id !== product.id && (p.category === product.category || p.isFeatured))
    .slice(0, 3);

  const handleImageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!zoomActive) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setZoomOrigin({ x, y });
  };

  const handleAddToBag = async () => {
    await addToBag(product.id, selectedFinishId, selectedCapacity, quantity);
    setIsBagOpen(true);
  };

  return (
    <div className="pt-28 sm:pt-32 pb-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
      {/* Breadcrumb */}
      <div className="flex items-center justify-between gap-4 mb-8">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#18313F] hover:text-[#24B8B5] px-3.5 py-2 rounded-full bg-white/80 border border-[#A5D3E8]/60 transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </button>
        <div className="text-xs text-[#607987]">
          <Link to="/catalog" className="hover:text-[#18313F]">
            Explore
          </Link>
          <span className="mx-2">/</span>
          <Link to={`/catalog?category=${product.category}`} className="hover:text-[#18313F]">
            {product.category}
          </Link>
          <span className="mx-2">/</span>
          <span className="text-[#18313F] font-medium">{product.name}</span>
        </div>
      </div>

      {/* Main Split Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Left: Gallery & 3D Presentation */}
        <div className="lg:col-span-7 space-y-4">
          <GlassPanel className="relative h-[380px] sm:h-[490px] lg:h-[540px] overflow-hidden p-4 flex flex-col justify-between bg-gradient-to-br from-white/85 via-[#EDF6FA]/75 to-[#D6EAF5]/75">
            {/* Mode Switcher & Zoom Toggle */}
            <div className="relative z-20 flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white/90 border border-[#A5D3E8]/60 backdrop-blur-md shadow-sm">
                <button
                  type="button"
                  onClick={() => {
                    setViewMode('gallery');
                    setZoomActive(false);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                    viewMode === 'gallery'
                      ? 'bg-[#24B8B5] text-white'
                      : 'text-[#607987] hover:text-[#18313F]'
                  }`}
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  Gallery
                </button>
                {product.has3DModel && (
                  <button
                    type="button"
                    onClick={() => {
                      setViewMode('3d');
                      setZoomActive(false);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                      viewMode === '3d'
                        ? 'bg-[#24B8B5] text-white'
                        : 'text-[#607987] hover:text-[#18313F]'
                    }`}
                  >
                    <Box className="h-3.5 w-3.5" />
                    3D Inspect
                  </button>
                )}
              </div>

              {viewMode === 'gallery' ? (
                <button
                  type="button"
                  onClick={() => setZoomActive((z) => !z)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border backdrop-blur-md transition-colors ${
                    zoomActive
                      ? 'bg-[#24B8B5] border-[#1FA5A2] text-white'
                      : 'bg-white/90 border-[#A5D3E8]/60 text-[#18313F] hover:border-[#24B8B5]'
                  }`}
                >
                  {zoomActive ? <ZoomOut className="h-3.5 w-3.5" /> : <ZoomIn className="h-3.5 w-3.5" />}
                  {zoomActive ? 'Reset Zoom' : '2.2x Loupe'}
                </button>
              ) : (
                <span className="px-3 py-1.5 rounded-full text-[11px] font-medium bg-white/90 border border-[#A5D3E8]/60 text-[#164D59]">
                  Drag to orbit · Scroll to zoom
                </span>
              )}
            </div>

            {/* Viewport */}
            <div
              onMouseMove={handleImageMouseMove}
              onClick={() => viewMode === 'gallery' && setZoomActive((z) => !z)}
              className={`absolute inset-0 overflow-hidden ${
                viewMode === 'gallery'
                  ? zoomActive
                    ? 'cursor-zoom-out'
                    : 'cursor-zoom-in'
                  : 'cursor-grab active:cursor-grabbing'
              }`}
            >
              {viewMode === '3d' && product.has3DModel ? (
                <Suspense
                  fallback={
                    <img
                      src={product.heroImage}
                      alt={product.name}
                      className="w-full h-full object-contain p-8"
                    />
                  }
                >
                  <StudioScene3D
                    modelType={product.model3DType}
                    finishHex={activeFinish?.hex}
                    metalness={activeFinish?.metalness}
                    roughness={activeFinish?.roughness}
                    interactive
                    fallbackImage={product.heroImage}
                    fallbackAlt={product.name}
                  />
                </Suspense>
              ) : (
                <AnimatePresence mode="wait">
                  <motion.img
                    key={currentSlide.src}
                    src={currentSlide.src}
                    alt={currentSlide.alt}
                    initial={{ opacity: 0.25, scale: 0.98 }}
                    animate={{
                      opacity: 1,
                      scale: zoomActive ? 2.15 : 1,
                    }}
                    exit={{ opacity: 0.25 }}
                    transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                    style={{
                      transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                    }}
                    className="w-full h-full object-cover"
                  />
                </AnimatePresence>
              )}
            </div>

            {/* Bottom Caption */}
            <div className="relative z-10 pointer-events-none flex items-center justify-between">
              <span className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-white/90 border border-white text-[#18313F] shadow-sm backdrop-blur-md">
                {viewMode === '3d'
                  ? `${activeFinish?.name} · Real-time WebGL PBR Shader`
                  : currentSlide.caption}
              </span>
            </div>
          </GlassPanel>

          {/* Thumbnail Strip */}
          {slides.length > 1 && (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
              {slides.map((slide, i) => {
                const active = i === activeSlide && viewMode === 'gallery';
                return (
                  <button
                    key={slide.src + i}
                    type="button"
                    onClick={() => {
                      setActiveSlide(i);
                      setViewMode('gallery');
                      setZoomActive(false);
                    }}
                    className={`relative aspect-[4/3] rounded-2xl overflow-hidden border transition-all ${
                      active
                        ? 'border-[#24B8B5] ring-2 ring-[#24B8B5]/35'
                        : 'border-white opacity-80 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={slide.src}
                      alt={slide.alt}
                      className="w-full h-full object-cover bg-[#164D59]"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Configuration & Purchase */}
        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <GlassBadge accent>{product.category}</GlassBadge>
              <div className="inline-flex items-center gap-1.5 text-xs text-[#607987]">
                <Star className="h-3.5 w-3.5 fill-[#24B8B5] text-[#24B8B5]" />
                <span className="font-semibold text-[#18313F]">{product.rating}</span>
                <span>({product.reviewCount} reviews)</span>
              </div>
            </div>

            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight glacier-gradient-text">
              {product.name}
            </h1>
            <p className="text-base text-[#607987] leading-relaxed">{product.description}</p>

            <div className="flex items-baseline gap-3 pt-1">
              <span className="text-3xl font-semibold text-[#18313F]">
                {formatINR(product.price)}
              </span>
              {product.compareAtPrice && (
                <span className="text-base text-[#91A6B2] line-through">
                  {formatINR(product.compareAtPrice)}
                </span>
              )}
              <span
                className={`ml-auto text-xs font-semibold ${
                  product.stock > 0 ? 'text-emerald-700' : 'text-rose-600'
                }`}
              >
                {product.stock > 0 ? `${product.stock} units in stock` : 'Currently out of stock'}
              </span>
            </div>
            <p className="text-[11px] text-[#91A6B2]">Inclusive of 18% GST · Free Pan-India Delivery</p>
          </div>

          {/* Finish & Capacity Selector */}
          <div className="liquid-glass rounded-3xl p-5 space-y-5">
            <div>
              <div className="flex items-center justify-between text-xs mb-2.5">
                <span className="uppercase tracking-wider font-semibold text-[#607987]">Finish</span>
                <span className="text-[#18313F] font-semibold">{activeFinish?.name}</span>
              </div>
              <div className="flex flex-wrap gap-2.5">
                {product.finishes.map((fin) => {
                  const active = fin.id === selectedFinishId;
                  return (
                    <button
                      key={fin.id}
                      type="button"
                      onClick={() => setSelectedFinishId(fin.id)}
                      className={`inline-flex items-center gap-2.5 px-3.5 py-2 rounded-2xl border text-xs font-semibold transition-all ${
                        active
                          ? 'bg-[#24B8B5]/12 border-[#24B8B5] text-[#164D59]'
                          : 'bg-white/75 border-[#A5D3E8]/55 text-[#607987] hover:border-[#24B8B5]/50'
                      }`}
                    >
                      <span
                        className="h-4 w-4 rounded-full border border-[#164D59]/30"
                        style={{ backgroundColor: fin.hex }}
                      />
                      {fin.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {product.capacities && product.capacities.length > 0 && (
              <div>
                <div className="text-xs uppercase tracking-wider font-semibold text-[#607987] mb-2.5">
                  Configuration
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {product.capacities.map((cap) => {
                    const active = cap === selectedCapacity;
                    return (
                      <button
                        key={cap}
                        type="button"
                        onClick={() => setSelectedCapacity(cap)}
                        className={`py-2.5 px-3 rounded-2xl border text-xs font-semibold transition-all ${
                          active
                            ? 'bg-[#24B8B5]/15 border-[#24B8B5] text-[#164D59]'
                            : 'bg-white/75 border-[#A5D3E8]/55 text-[#607987] hover:border-[#24B8B5]/50'
                        }`}
                      >
                        {cap}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quantity & Add to Bag */}
            <div className="flex items-center gap-3 pt-2">
              <div className="inline-flex items-center rounded-full bg-white/90 border border-[#A5D3E8]/60 px-2 py-1.5">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="h-8 w-8 rounded-full hover:bg-[#EDF6FA] flex items-center justify-center text-[#18313F]"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-8 text-center text-sm font-semibold text-[#18313F]">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(Math.max(1, product.stock), q + 1))}
                  aria-label="Increase quantity"
                  className="h-8 w-8 rounded-full hover:bg-[#EDF6FA] flex items-center justify-center text-[#18313F]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              <GlassButton
                className="flex-1"
                size="lg"
                disabled={product.stock <= 0}
                onClick={handleAddToBag}
              >
                <ShoppingBag className="h-4 w-4" />
                {product.stock <= 0
                  ? 'Out of Stock'
                  : `Add to Bag · ${formatINR(product.price * quantity)}`}
              </GlassButton>

              <button
                type="button"
                onClick={() => toggleFavourite(product.id)}
                aria-label={favourited ? 'Remove from Favourites' : 'Save to Favourites'}
                className={`h-12 w-12 rounded-full border flex items-center justify-center transition-colors shrink-0 ${
                  favourited
                    ? 'bg-[#24B8B5] border-[#1FA5A2] text-white shadow-sm'
                    : 'bg-white/85 border-[#A5D3E8]/60 text-[#607987] hover:text-[#18313F]'
                }`}
              >
                <Heart className={`h-4 w-4 ${favourited ? 'fill-current' : ''}`} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#A5D3E8]/40 text-xs text-[#607987]">
              <div className="flex items-center gap-2">
                <Truck className="h-4 w-4 text-[#24B8B5] shrink-0" />
                <span>Pan-India air dispatch</span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#24B8B5] shrink-0" />
                <span>2-Year SphereCare+</span>
              </div>
            </div>
          </div>

          {/* Engineering Highlights */}
          <div className="liquid-glass-subtle rounded-3xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#164D59]">
              <Sparkles className="h-3.5 w-3.5 text-[#24B8B5]" />
              Engineering Highlights
            </div>
            <ul className="space-y-2.5">
              {product.highlights.map((hl) => (
                <li key={hl} className="flex items-start gap-2.5 text-sm text-[#607987]">
                  <Check className="h-4 w-4 text-[#24B8B5] shrink-0 mt-0.5" />
                  <span>{hl}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Technical Specifications & Reviews */}
      <div className="mt-16 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 liquid-glass rounded-3xl p-6 sm:p-8">
          <h2 className="text-xl font-semibold text-[#18313F] mb-5">Technical Architecture</h2>
          <dl className="divide-y divide-[#A5D3E8]/40">
            {product.specs.map((spec) => (
              <div key={spec.label} className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <dt className="text-xs uppercase tracking-wider font-semibold text-[#607987]">
                  {spec.label}
                </dt>
                <dd className="sm:col-span-2 text-sm text-[#18313F] font-medium">{spec.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="lg:col-span-5 liquid-glass rounded-3xl p-6 sm:p-8 space-y-4">
          <h2 className="text-xl font-semibold text-[#18313F]">Verified Studio Reviews</h2>
          {product.reviews.length === 0 ? (
            <p className="text-sm text-[#607987]">
              Rated {product.rating}/5 across {product.reviewCount} verified hardware owners.
            </p>
          ) : (
            <div className="space-y-4">
              {product.reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="p-4 rounded-2xl bg-white/85 border border-white space-y-2 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-semibold text-[#18313F]">{rev.author}</div>
                      <div className="text-[11px] text-[#607987]">{rev.role}</div>
                    </div>
                    <div className="flex items-center gap-0.5 text-[#24B8B5]">
                      {Array.from({ length: rev.rating }).map((_, idx) => (
                        <Star key={idx} className="h-3.5 w-3.5 fill-current" />
                      ))}
                    </div>
                  </div>
                  <p className="text-xs sm:text-sm text-[#607987] leading-relaxed">
                    “{rev.comment}”
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Related Products */}
      <div className="mt-20">
        <h2 className="text-2xl font-semibold text-[#18313F] mb-6">Pair with your setup</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {related.map((p, i) => (
            <ProductCard key={p.id} product={p} index={i} />
          ))}
        </div>
      </div>
    </div>
  );
};
