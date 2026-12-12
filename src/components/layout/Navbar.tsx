import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronDown,
  Heart,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Search,
  Shield,
  ShoppingBag,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';

export const Navbar: React.FC = () => {
  const { isAuthenticated, isAdmin, user, logout } = useAuth();
  const {
    bagCount,
    wishlistIds,
    categories,
    loadingCategories,
    categoriesError,
    refreshCategories,
    setIsBagOpen,
    setIsSearchOpen,
    showToast,
  } = useStore();
  const [scrolled, setScrolled] = useState(false);
  const [catOpen, setCatOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 28);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setCatOpen(false);
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setIsSearchOpen]);

  const handleCustomerLogout = async () => {
    await logout();
    showToast('Signed Out', 'Your customer session has been cleared');
    navigate('/login', { replace: true });
  };

  return (
    <header className="fixed top-0 inset-x-0 z-50 pointer-events-none px-3 sm:px-6 pt-3 sm:pt-4">
      <motion.nav
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        aria-label="Primary Navigation"
        className={`pointer-events-auto mx-auto transition-all duration-300 rounded-full ${
          scrolled
            ? 'max-w-5xl liquid-glass-elevated px-4 sm:px-6 py-2.5'
            : 'max-w-7xl liquid-glass px-4 sm:px-7 py-3'
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          {/* Logo */}
          <Link
            to="/"
            className="flex items-center gap-2.5 group shrink-0"
            aria-label="ShopSphere India Home"
          >
            <div className="relative h-8 w-8 rounded-full bg-gradient-to-br from-[#FFFFFF] via-[#D6EAF5] to-[#24B8B5]/40 border border-white/90 flex items-center justify-center shadow-[0_4px_12px_rgba(36,184,181,0.22)] overflow-hidden">
              <div className="h-3.5 w-3.5 rounded-full bg-gradient-to-tr from-[#164D59] to-[#24B8B5] shadow-[0_0_10px_rgba(36,184,181,0.55)] group-hover:scale-110 transition-transform duration-300" />
            </div>
            <span className="text-base sm:text-lg font-semibold tracking-tight text-[#18313F]">
              Shop<span className="text-[#24B8B5] font-medium">Sphere</span>
            </span>
          </Link>

          {/* Desktop Links */}
          <div className="hidden lg:flex items-center gap-1">
            <div
              className="relative"
              onMouseEnter={() => setCatOpen(true)}
              onMouseLeave={() => setCatOpen(false)}
            >
              <button
                type="button"
                onClick={() => setCatOpen((v) => !v)}
                aria-expanded={catOpen}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-sm font-medium text-[#607987] hover:text-[#18313F] hover:bg-[#D6EAF5]/50 transition-colors"
              >
                Shop by Category
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-200 ${
                    catOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <AnimatePresence>
                {catOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.97 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute left-0 top-full pt-3 w-[540px]"
                  >
                    <div className="liquid-glass-elevated rounded-3xl p-4 grid grid-cols-2 gap-2.5">
                      {loadingCategories ? (
                        <div className="col-span-2 py-6 text-center text-xs text-[#607987]">
                          Loading categories...
                        </div>
                      ) : categoriesError ? (
                        <div className="col-span-2 p-3 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-700 flex items-center justify-between gap-2">
                          <span>{categoriesError}</span>
                          <button
                            type="button"
                            onClick={refreshCategories}
                            className="px-2.5 py-1 rounded-full bg-white text-[#164D59] font-semibold border border-[#A5D3E8]"
                          >
                            Retry
                          </button>
                        </div>
                      ) : categories.length === 0 ? (
                        <div className="col-span-2 py-4 text-center text-xs text-[#607987]">
                          No categories available.
                        </div>
                      ) : (
                        categories.map((col) => (
                          <button
                            key={col.id}
                            type="button"
                            onClick={() => navigate(`/catalog?category=${col.slug}`)}
                            className="flex items-center gap-3 p-2.5 rounded-2xl hover:bg-[#D6EAF5]/45 text-left transition-colors group"
                          >
                            <img
                              src={col.image}
                              alt={col.title}
                              className="h-12 w-12 rounded-xl object-cover bg-[#164D59] border border-white/80"
                            />
                            <div>
                              <div className="text-sm font-semibold text-[#18313F] group-hover:text-[#164D59] transition-colors">
                                {col.title}
                              </div>
                              <div className="text-xs text-[#607987]">{col.subtitle}</div>
                            </div>
                          </button>
                        ))
                      )}
                      <button
                        type="button"
                        onClick={() => navigate('/catalog')}
                        className="col-span-2 mt-1 flex items-center justify-between px-4 py-2.5 rounded-2xl bg-[#24B8B5]/12 border border-[#24B8B5]/30 hover:bg-[#24B8B5]/20 text-xs font-semibold text-[#164D59] transition-colors"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Sparkles className="h-3.5 w-3.5 text-[#24B8B5]" />
                          Explore Complete Hardware Ecosystem
                        </span>
                        <span className="text-[#164D59]">Explore All →</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <Link
              to="/catalog"
              className={`px-3.5 py-2 rounded-full text-sm font-medium transition-colors ${
                location.pathname === '/catalog'
                  ? 'text-[#164D59] bg-[#D6EAF5]/75'
                  : 'text-[#607987] hover:text-[#18313F] hover:bg-[#D6EAF5]/50'
              }`}
            >
              Explore
            </Link>
            <Link
              to="/catalog?category=Spatial"
              className="px-3.5 py-2 rounded-full text-sm font-medium text-[#607987] hover:text-[#18313F] hover:bg-[#D6EAF5]/50 transition-colors"
            >
              Vision X1
            </Link>

            {isAdmin && (
              <>
                <Link
                  to="/security-lab"
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-sm font-medium transition-colors ${
                    location.pathname === '/security-lab'
                      ? 'text-[#164D59] bg-[#24B8B5]/18 border border-[#24B8B5]/35'
                      : 'text-[#607987] hover:text-[#18313F] hover:bg-[#D6EAF5]/50'
                  }`}
                >
                  <Shield className="h-3.5 w-3.5 text-[#24B8B5]" />
                  AutoShield
                </Link>
                <Link
                  to="/admin"
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-sm font-medium transition-colors ${
                    location.pathname === '/admin'
                      ? 'text-[#164D59] bg-[#24B8B5]/18 border border-[#24B8B5]/35'
                      : 'text-[#607987] hover:text-[#18313F] hover:bg-[#D6EAF5]/50'
                  }`}
                >
                  <LayoutDashboard className="h-3.5 w-3.5 text-[#24B8B5]" />
                  Admin
                </Link>
              </>
            )}
          </div>

          {/* Action Icons */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setIsSearchOpen(true)}
              aria-label="Search products"
              className="inline-flex items-center gap-2 h-9 px-3 sm:px-3.5 rounded-full bg-white/75 hover:bg-white border border-[#A5D3E8]/70 text-xs text-[#607987] hover:text-[#18313F] transition-colors shadow-sm"
            >
              <Search className="h-3.5 w-3.5 text-[#24B8B5]" />
              <span className="hidden sm:inline">Search</span>
              <kbd className="hidden md:inline-block px-1.5 py-0.5 text-[10px] font-mono rounded bg-[#EDF6FA] text-[#607987] border border-[#A5D3E8]/60">
                ⌘K
              </kbd>
            </button>

            <Link
              to="/wishlist"
              aria-label="Favourites"
              title="Favourites"
              className="relative inline-flex items-center justify-center h-9 w-9 rounded-full hover:bg-[#D6EAF5]/60 text-[#607987] hover:text-[#18313F] transition-colors"
            >
              <Heart className="h-4 w-4" />
              {wishlistIds.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 h-4 min-w-[16px] px-1 rounded-full bg-[#24B8B5] text-[10px] font-semibold text-white flex items-center justify-center">
                  {wishlistIds.length}
                </span>
              )}
            </Link>

            {isAuthenticated ? (
              <>
                <Link
                  to="/account"
                  aria-label="My Profile"
                  title={`My Profile (${user?.name})`}
                  className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-full hover:bg-[#D6EAF5]/60 text-xs font-semibold text-[#164D59] transition-colors"
                >
                  <User className="h-4 w-4 text-[#24B8B5]" />
                  <span className="hidden md:inline">{user?.name.split(' ')[0]}</span>
                </Link>
                <button
                  type="button"
                  onClick={handleCustomerLogout}
                  aria-label="Customer Sign Out"
                  title="Sign Out"
                  className="hidden sm:inline-flex items-center justify-center h-9 w-9 rounded-full hover:bg-rose-50 text-[#607987] hover:text-rose-600 transition-colors"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <Link
                to="/login"
                className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-white/80 hover:bg-white border border-[#A5D3E8]/70 text-xs font-semibold text-[#164D59] transition-colors"
              >
                <LogIn className="h-3.5 w-3.5 text-[#24B8B5]" />
                Sign In
              </Link>
            )}

            <button
              type="button"
              onClick={() => setIsBagOpen(true)}
              aria-label="Open Bag"
              className="relative inline-flex items-center gap-2 h-9 px-3.5 rounded-full bg-[#24B8B5] hover:bg-[#1FA5A2] text-white text-xs font-semibold shadow-[0_6px_18px_rgba(36,184,181,0.3)] transition-colors"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Bag</span>
              <span className="inline-flex items-center justify-center h-5 min-w-[20px] px-1.5 rounded-full bg-[#164D59]/35 text-[11px] font-semibold">
                {bagCount}
              </span>
            </button>

            {/* Mobile menu toggle */}
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="lg:hidden inline-flex items-center justify-center h-9 w-9 rounded-full bg-white/80 border border-[#A5D3E8] text-[#18313F]"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </motion.nav>

      {/* Mobile Glass Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.98 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-auto lg:hidden mt-3 mx-auto max-w-2xl liquid-glass-elevated rounded-3xl p-5 space-y-4"
          >
            <div className="grid grid-cols-2 gap-2.5">
              {loadingCategories ? (
                <div className="col-span-2 py-4 text-center text-xs text-[#607987]">
                  Loading categories...
                </div>
              ) : categoriesError ? (
                <div className="col-span-2 p-3 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-700 flex items-center justify-between gap-2">
                  <span>{categoriesError}</span>
                  <button
                    type="button"
                    onClick={refreshCategories}
                    className="px-2.5 py-1 rounded-full bg-white text-[#164D59] font-semibold"
                  >
                    Retry
                  </button>
                </div>
              ) : (
                categories.map((col) => (
                  <Link
                    key={col.id}
                    to={`/catalog?category=${col.slug}`}
                    className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-white/75 border border-white"
                  >
                    <img
                      src={col.image}
                      alt={col.title}
                      className="h-10 w-10 rounded-xl object-cover bg-[#164D59]"
                    />
                    <div>
                      <div className="text-xs font-semibold text-[#18313F]">{col.title}</div>
                      <div className="text-[11px] text-[#607987]">{col.slug}</div>
                    </div>
                  </Link>
                ))
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#A5D3E8]/40">
              <Link
                to="/catalog"
                className="text-center py-2.5 rounded-full bg-white/80 border border-[#A5D3E8]/60 text-xs font-semibold text-[#18313F]"
              >
                Explore All
              </Link>
              {isAuthenticated ? (
                <>
                  <Link
                    to="/account"
                    className="text-center py-2.5 rounded-full bg-white/80 border border-[#A5D3E8]/60 text-xs font-semibold text-[#18313F]"
                  >
                    My Profile
                  </Link>
                  <button
                    type="button"
                    onClick={handleCustomerLogout}
                    className="col-span-2 text-center py-2.5 rounded-full bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700"
                  >
                    Sign Out ({user?.name.split(' ')[0]})
                  </button>
                </>
              ) : (
                <Link
                  to="/login"
                  className="text-center py-2.5 rounded-full bg-[#24B8B5] text-xs font-semibold text-white"
                >
                  Sign In / Register
                </Link>
              )}
              {isAdmin && (
                <>
                  <Link
                    to="/security-lab"
                    className="text-center py-2.5 rounded-full bg-[#24B8B5]/12 border border-[#24B8B5]/35 text-xs font-semibold text-[#164D59]"
                  >
                    AutoShield Lab
                  </Link>
                  <Link
                    to="/admin"
                    className="text-center py-2.5 rounded-full bg-[#164D59] text-xs font-semibold text-white"
                  >
                    Admin Console
                  </Link>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};
