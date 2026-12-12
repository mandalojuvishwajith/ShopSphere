import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useScroll, useTransform } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight,
  Box,
  Cpu,
  Image as ImageIcon,
  Layers,
  ShieldCheck,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { GlassBadge, GlassButton, GlassPanel, SectionHeading } from '../components/ui/GlassPrimitives';
import { ProductCard } from '../components/product/ProductCard';
import { ProductCategory } from '../types';
import { formatINR } from '../utils/currency';

gsap.registerPlugin(ScrollTrigger);

const StudioScene3D = lazy(() =>
  import('../components/three/StudioScene3D').then((m) => ({ default: m.StudioScene3D }))
);

const HERO_FINISHES = [
  { id: 'glacier-silver', label: 'Glacier Silver Titanium', hex: '#D6EAF5', metalness: 0.9, roughness: 0.16 },
  { id: 'deep-teal', label: 'Deep Teal Anodized', hex: '#164D59', metalness: 0.84, roughness: 0.24 },
  { id: 'electric-teal', label: 'Electric Cyan Slate', hex: '#24B8B5', metalness: 0.8, roughness: 0.22 },
];

export const HomePage: React.FC = () => {
  const {
    products,
    loadingProducts,
    productsError,
    refreshProducts,
    categories,
    loadingCategories,
    categoriesError,
    refreshCategories,
    addToBag,
    setIsBagOpen,
  } = useStore();
  const navigate = useNavigate();

  const [heroMode, setHeroMode] = useState<'3d' | 'photo'>('3d');
  const [heroFinish, setHeroFinish] = useState(HERO_FINISHES[0]);
  const [activeCategory, setActiveCategory] = useState<'All' | ProductCategory>('All');
  const editorialRef = useRef<HTMLDivElement>(null);
  const heroStageRef = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    target: heroStageRef,
    offset: ['start start', 'end start'],
  });
  const stageParallaxY = useTransform(scrollYProgress, [0, 1], [0, 36]);

  const flagship = products[0];

  const popularTabs = useMemo(
    () => ['All', ...categories.map((c) => c.slug)] as ('All' | ProductCategory)[],
    [categories]
  );

  const popularPicks = useMemo(() => {
    const base = products.filter((p) => p.isTrending || p.isFeatured);
    if (activeCategory === 'All') return base.slice(0, 6);
    return products.filter((p) => p.category === activeCategory);
  }, [products, activeCategory]);

  useEffect(() => {
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !editorialRef.current) return;

    const ctx = gsap.context(() => {
      gsap.from('.editorial-pillar', {
        y: 32,
        opacity: 0,
        duration: 0.65,
        stagger: 0.12,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: editorialRef.current,
          start: 'top 78%',
          once: true,
        },
      });
    }, editorialRef);

    return () => ctx.revert();
  }, []);

  const bundleProducts = useMemo(
    () =>
      ['prod-vision-pro', 'prod-acoustics-max', 'prod-desk-monolith']
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p)),
    [products]
  );

  const bundleTotal = useMemo(
    () => bundleProducts.reduce((sum, p) => sum + p.price, 0),
    [bundleProducts]
  );

  const handleBundleAdd = async () => {
    for (const prod of bundleProducts) {
      await addToBag(prod.id, prod.finishes[0]?.id, prod.capacities?.[0], 1);
    }
    setIsBagOpen(true);
  };

  if (loadingProducts && !flagship) {
    return (
      <div className="pt-28 sm:pt-32 pb-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-8">
        <div className="liquid-glass rounded-[36px] h-[460px] animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="liquid-glass rounded-3xl h-64 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (productsError && !flagship) {
    return (
      <div className="pt-32 pb-20 px-4 sm:px-6 max-w-xl mx-auto">
        <div className="liquid-glass-elevated rounded-3xl p-8 text-center space-y-4">
          <h1 className="text-2xl font-semibold text-[#18313F]">
            Unable to load ShopSphere catalogue
          </h1>
          <p className="text-sm text-rose-700">{productsError}</p>
          <div className="flex justify-center gap-3">
            <GlassButton onClick={refreshProducts}>Retry Connection</GlassButton>
            <GlassButton variant="glass" onClick={() => navigate('/catalog')}>
              Open Explore Page
            </GlassButton>
          </div>
        </div>
      </div>
    );
  }

  if (!flagship) {
    return (
      <div className="pt-32 pb-20 px-4 sm:px-6 max-w-xl mx-auto">
        <div className="liquid-glass-elevated rounded-3xl p-8 text-center space-y-4">
          <h1 className="text-2xl font-semibold text-[#18313F]">No Hardware Published Yet</h1>
          <p className="text-sm text-[#607987]">
            The ShopSphere catalogue currently has no active products.
          </p>
          <GlassButton onClick={refreshProducts}>Refresh Catalogue</GlassButton>
        </div>
      </div>
    );
  }

  return (
    <div className="relative">
      {/* Ambient Frozen Sky & Electric Teal Hero Lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 inset-x-0 h-[760px] overflow-hidden"
      >
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[960px] h-[520px] rounded-full bg-[#A5D3E8]/45 blur-[110px]" />
        <div className="absolute top-36 right-[8%] w-[380px] h-[380px] rounded-full bg-[#24B8B5]/15 blur-[100px]" />
      </div>

      {/* HERO SECTION */}
      <section
        ref={heroStageRef}
        className="relative pt-28 sm:pt-32 pb-16 sm:pb-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          {/* Hero Typography */}
          <motion.div
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6 space-y-6"
          >
            <GlassBadge accent>
              <Sparkles className="h-3 w-3 text-[#24B8B5]" />
              Frozen Sky Architecture · India Edition
            </GlassBadge>

            <h1 className="text-4xl sm:text-5xl lg:text-[60px] font-semibold tracking-tight leading-[1.06] glacier-gradient-text">
              Precision hardware, suspended in frosted sky.
            </h1>

            <p className="text-base sm:text-lg text-[#607987] max-w-xl leading-relaxed">
              Meet <span className="text-[#18313F] font-semibold">Sphere Vision X1</span> — sculpted
              from aerospace Grade-5 titanium and laminated optical glass for spatial computing,
              planar acoustics, and effortless clarity. Starting at{' '}
              <span className="text-[#164D59] font-semibold">{formatINR(flagship.price)}</span>.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <GlassButton
                size="lg"
                onClick={() => navigate(`/product/${flagship.slug}`)}
              >
                Explore Vision X1
                <ArrowRight className="h-4 w-4" />
              </GlassButton>
              <GlassButton
                variant="glass"
                size="lg"
                onClick={() => navigate('/catalog')}
              >
                Explore All Hardware
              </GlassButton>
            </div>

            {/* Hardware Telemetry Strip */}
            <div className="grid grid-cols-3 gap-3 pt-4 max-w-lg">
              {[
                { label: 'Micro-OLED', value: '23M px' },
                { label: 'Photon Latency', value: '11 ms' },
                { label: 'Chassis Alloy', value: 'Ti-6Al-4V' },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="liquid-glass-subtle rounded-2xl px-3.5 py-3"
                >
                  <div className="text-base sm:text-lg font-semibold text-[#18313F]">
                    {stat.value}
                  </div>
                  <div className="text-[11px] text-[#607987] uppercase tracking-wider mt-0.5">
                    {stat.label}
                  </div>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Interactive 3D & Studio Hero Stage with subtle scroll parallax */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            style={{ y: stageParallaxY }}
            transition={{ duration: 0.65, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6"
          >
            <GlassPanel
              variant="default"
              className="relative h-[420px] sm:h-[490px] lg:h-[530px] overflow-hidden p-4 flex flex-col justify-between bg-gradient-to-br from-white/85 via-[#EDF6FA]/75 to-[#D6EAF5]/75"
            >
              {/* Top Stage Controls */}
              <div className="relative z-10 flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white/85 border border-[#A5D3E8]/60 backdrop-blur-md shadow-sm">
                  <button
                    type="button"
                    onClick={() => setHeroMode('3d')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                      heroMode === '3d'
                        ? 'bg-[#24B8B5] text-white'
                        : 'text-[#607987] hover:text-[#18313F]'
                    }`}
                  >
                    <Box className="h-3.5 w-3.5" />
                    Interactive 3D
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeroMode('photo')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                      heroMode === 'photo'
                        ? 'bg-[#24B8B5] text-white'
                        : 'text-[#607987] hover:text-[#18313F]'
                    }`}
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    Studio Shot
                  </button>
                </div>

                <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium text-[#164D59] px-3 py-1.5 rounded-full bg-white/80 border border-white shadow-sm">
                  Move pointer to tilt · {formatINR(flagship.price)}
                </span>
              </div>

              {/* Center Visual Canvas */}
              <div className="absolute inset-0 flex items-center justify-center">
                {heroMode === '3d' ? (
                  <Suspense
                    fallback={
                      <img
                        src={flagship.heroImage}
                        alt={flagship.name}
                        className="w-full h-full object-contain p-8"
                      />
                    }
                  >
                    <StudioScene3D
                      modelType="spatial-visor"
                      finishHex={heroFinish.hex}
                      metalness={heroFinish.metalness}
                      roughness={heroFinish.roughness}
                      fallbackImage={flagship.heroImage}
                      fallbackAlt={flagship.name}
                    />
                  </Suspense>
                ) : (
                  <motion.div
                    key="hero-studio-photo"
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.35 }}
                    className="w-full h-full p-2"
                  >
                    <img
                      src={flagship.heroImage}
                      alt={flagship.name}
                      className="w-full h-full object-cover rounded-2xl border border-white/80"
                    />
                  </motion.div>
                )}
              </div>

              {/* Bottom Finish Bar */}
              <div className="relative z-10 flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-white/88 border border-white shadow-sm backdrop-blur-md">
                <div>
                  <div className="text-xs font-semibold text-[#18313F]">{flagship.name}</div>
                  <div className="text-[11px] text-[#607987]">{heroFinish.label}</div>
                </div>
                <div className="flex items-center gap-2">
                  {HERO_FINISHES.map((fin) => {
                    const active = fin.id === heroFinish.id;
                    return (
                      <button
                        key={fin.id}
                        type="button"
                        onClick={() => {
                          setHeroFinish(fin);
                          setHeroMode('3d');
                        }}
                        aria-label={`Select ${fin.label}`}
                        title={fin.label}
                        className={`h-6 w-6 rounded-full border transition-transform ${
                          active
                            ? 'scale-110 ring-2 ring-[#24B8B5] ring-offset-2 ring-offset-white border-[#164D59]/40'
                            : 'border-[#91A6B2]/50 hover:scale-105'
                        }`}
                        style={{ backgroundColor: fin.hex }}
                      />
                    );
                  })}
                </div>
              </div>
            </GlassPanel>
          </motion.div>
        </div>
      </section>

      {/* SHOP BY CATEGORY */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
        <SectionHeading
          eyebrow="Shop by Category"
          title="Four architectures. One crystal language."
          subtitle="Every instrument shares calibrated glacier-silver tolerances, borosilicate glass, and seamless spatial handoff."
          action={
            <Link
              to="/catalog"
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#164D59] hover:text-[#24B8B5] transition-colors"
            >
              Explore full catalogue <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />

        {loadingCategories ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="liquid-glass rounded-3xl h-72 animate-pulse" />
            ))}
          </div>
        ) : categoriesError ? (
          <div className="liquid-glass rounded-3xl p-8 text-center space-y-3 border border-rose-500/25">
            <p className="text-sm font-semibold text-rose-700">
              Unable to load categories: {categoriesError}
            </p>
            <GlassButton size="sm" onClick={refreshCategories}>
              Retry Categories
            </GlassButton>
          </div>
        ) : categories.length === 0 ? (
          <div className="liquid-glass rounded-3xl p-8 text-center text-sm text-[#607987]">
            No hardware categories available right now.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {categories.map((col, idx) => (
              <motion.div
                key={col.id}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.45, delay: idx * 0.06 }}
                whileHover={{ y: -5 }}
                onClick={() => navigate(`/catalog?category=${col.slug}`)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') navigate(`/catalog?category=${col.slug}`);
                }}
                className="liquid-glass-card liquid-specular-sheen rounded-3xl overflow-hidden cursor-pointer group flex flex-col justify-between p-2.5"
              >
                <div className="relative h-48 rounded-2xl bg-[#164D59] overflow-hidden border border-[#A5D3E8]/35">
                  <img
                    src={col.image}
                    alt={col.title}
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-white/90 border border-white text-[#164D59] shadow-sm">
                    {col.accentLabel}
                  </span>
                </div>
                <div className="p-3.5 pt-4 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-semibold text-[#18313F] group-hover:text-[#24B8B5] transition-colors">
                      {col.title}
                    </h3>
                    <ArrowRight className="h-4 w-4 text-[#91A6B2] group-hover:translate-x-1 group-hover:text-[#24B8B5] transition-all" />
                  </div>
                  <p className="text-xs text-[#24B8B5] font-semibold">{col.subtitle}</p>
                  <p className="text-xs text-[#607987] leading-relaxed line-clamp-2">
                    {col.description}
                  </p>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </section>

      {/* POPULAR PICKS GRID */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
        <SectionHeading
          eyebrow="Popular Picks"
          title="Flagship studio instruments."
          subtitle="Compare finishes, inspect interactive 3D hardware models, or add directly to your bag."
          action={
            <div className="flex flex-wrap gap-1.5 p-1 rounded-full liquid-glass-subtle">
              {popularTabs.map((cat) => {
                const active = activeCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#24B8B5] text-white shadow-sm'
                        : 'text-[#607987] hover:text-[#18313F]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          }
        />

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {popularPicks.map((prod, idx) => (
            <ProductCard key={prod.id} product={prod} index={idx} />
          ))}
        </div>
      </section>

      {/* EDITORIAL SHOWCASE (GSAP ScrollTrigger) */}
      <section ref={editorialRef} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-24">
        <div className="liquid-glass rounded-[36px] p-6 sm:p-10 lg:p-14 frozen-surface-grid">
          <div className="max-w-2xl mb-12">
            <GlassBadge accent className="mb-4">
              Craft & Materiality
            </GlassBadge>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight glacier-gradient-text leading-tight">
              Machined tolerances measured in microns.
            </h2>
            <p className="mt-4 text-base sm:text-lg text-[#607987] leading-relaxed">
              Every curve on a ShopSphere chassis diffuses studio light smoothly, pairing liquid
              glass translucency with rigid aerospace titanium.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {[
              {
                icon: Layers,
                title: 'Laminated Optical Glass',
                copy: 'Multi-layer anti-reflective borosilicate glass tuned for zero chromatic edge distortion and crisp contrast.',
                image: '/images/hero-spatial.jpg',
                slug: 'sphere-vision-x1',
              },
              {
                icon: Volume2,
                title: 'Planar Acoustic Chambers',
                copy: 'Suspended translucent damping rings eliminate standing resonance across the full 5Hz–48kHz spectrum.',
                image: '/images/sphere-audio.jpg',
                slug: 'sphere-studio-acoustics',
              },
              {
                icon: Cpu,
                title: 'Unibody Thermal Silence',
                copy: 'CNC-milled 6061 aluminium and Grade-5 titanium dissipate peak neural compute loads silently.',
                image: '/images/sphere-book.jpg',
                slug: 'spherebook-air-16',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.title}
                  to={`/product/${item.slug}`}
                  className="editorial-pillar group rounded-3xl bg-white/88 border border-white p-2.5 overflow-hidden flex flex-col justify-between shadow-sm hover:border-[#24B8B5]/45 transition-colors"
                >
                  <div className="h-48 rounded-2xl overflow-hidden bg-[#164D59]">
                    <img
                      src={item.image}
                      alt={item.title}
                      loading="lazy"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div className="p-4 pt-5 space-y-2.5">
                    <div className="h-9 w-9 rounded-xl bg-[#24B8B5]/12 border border-[#24B8B5]/30 flex items-center justify-center text-[#164D59]">
                      <Icon className="h-4 w-4 text-[#24B8B5]" />
                    </div>
                    <h3 className="text-lg font-semibold text-[#18313F] group-hover:text-[#24B8B5] transition-colors">
                      {item.title}
                    </h3>
                    <p className="text-sm text-[#607987] leading-relaxed">{item.copy}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* STUDIO ECOSYSTEM SPOTLIGHT */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-16">
        <div className="liquid-glass-elevated rounded-[36px] p-7 sm:p-12 overflow-hidden relative">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-5">
              <GlassBadge accent>Studio Ecosystem Bundle</GlassBadge>
              <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#18313F] leading-tight">
                Vision X1 + Studio Acoustics + Desk Monolith.
              </h2>
              <p className="text-base text-[#607987] max-w-xl leading-relaxed">
                Unify your spatial studio with ultra-wideband lossless audio handoff and single-cable
                140W Thunderbolt 5 power delivery. Includes 2-year SphereCare+ India protection.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-1">
                <GlassButton
                  size="lg"
                  disabled={bundleProducts.length === 0}
                  onClick={handleBundleAdd}
                >
                  Add Studio Bundle to Bag · {formatINR(bundleTotal)}
                  <ArrowRight className="h-4 w-4" />
                </GlassButton>
                <div className="inline-flex items-center gap-2 text-xs font-medium text-[#164D59]">
                  <ShieldCheck className="h-4 w-4 text-[#24B8B5]" />
                  In stock · Insured India courier
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 grid grid-cols-2 gap-3">
              <div className="rounded-2xl overflow-hidden border border-white bg-[#164D59] aspect-square shadow-sm">
                <img
                  src="/images/sphere-watch.jpg"
                  alt="Sphere Chrono Ti"
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="rounded-2xl overflow-hidden border border-white bg-[#164D59] aspect-square shadow-sm">
                <img
                  src="/images/sphere-desk.jpg"
                  alt="Sphere Desk Monolith"
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
