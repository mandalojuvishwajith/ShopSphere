import React from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Minus, Plus, ShieldCheck, ShoppingBag, Trash2, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { GlassButton } from '../ui/GlassPrimitives';
import { formatINR } from '../../utils/currency';

export const CartDrawer: React.FC = () => {
  const {
    isBagOpen,
    setIsBagOpen,
    bag,
    products,
    bagSubtotal,
    updateQuantity,
    removeFromBag,
  } = useStore();
  const navigate = useNavigate();

  const handlePlaceOrder = () => {
    setIsBagOpen(false);
    navigate('/checkout');
  };

  return (
    <AnimatePresence>
      {isBagOpen && (
        <div
          className="fixed inset-0 z-[75] flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Shopping Bag"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={() => setIsBagOpen(false)}
            className="fixed inset-0 bg-[#18313F]/25 backdrop-blur-sm"
          />

          {/* Drawer */}
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 34 }}
            className="relative z-10 w-full max-w-md h-full liquid-glass-elevated rounded-none sm:rounded-l-3xl flex flex-col border-l border-white/85"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-5 border-b border-[#A5D3E8]/45">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-full bg-[#24B8B5]/15 border border-[#24B8B5]/35 flex items-center justify-center text-[#164D59]">
                  <ShoppingBag className="h-4 w-4 text-[#24B8B5]" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-[#18313F]">Your Bag</h2>
                  <p className="text-xs text-[#607987]">Complimentary insured express delivery across India</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBagOpen(false)}
                aria-label="Close Bag"
                className="h-9 w-9 rounded-full bg-[#EDF6FA] hover:bg-[#D6EAF5] flex items-center justify-center text-[#607987]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Items */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              {bag.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-16">
                  <div className="h-16 w-16 rounded-full bg-[#EDF6FA] border border-[#A5D3E8]/60 flex items-center justify-center mb-4 text-[#607987]">
                    <ShoppingBag className="h-7 w-7" />
                  </div>
                  <p className="text-base font-semibold text-[#18313F]">Your bag is empty</p>
                  <p className="text-sm text-[#607987] mt-1 max-w-xs">
                    Explore precision spatial optics, planar acoustics, and titanium instruments.
                  </p>
                  <GlassButton
                    className="mt-6"
                    onClick={() => {
                      setIsBagOpen(false);
                      navigate('/catalog');
                    }}
                  >
                    Explore Hardware
                  </GlassButton>
                </div>
              ) : (
                <AnimatePresence initial={false}>
                  {bag.map((item) => {
                    const product =
                      item.product || products.find((p) => p.id === item.productId);
                    if (!product) return null;
                    const finish = product.finishes.find((f) => f.id === item.finishId);
                    const key = `${item.productId}-${item.finishId}-${item.capacity ?? 'std'}`;

                    return (
                      <motion.div
                        key={key}
                        layout
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, x: 40 }}
                        transition={{ duration: 0.22 }}
                        className="flex gap-4 p-3.5 rounded-2xl bg-white/85 border border-white shadow-sm"
                      >
                        <img
                          src={product.heroImage}
                          alt={product.name}
                          onClick={() => {
                            setIsBagOpen(false);
                            navigate(`/product/${product.slug}`);
                          }}
                          className="h-20 w-20 rounded-xl object-cover bg-[#164D59] border border-[#D6EAF5] cursor-pointer shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-sm font-semibold text-[#18313F] truncate">
                              {product.name}
                            </h3>
                            <button
                              type="button"
                              onClick={() =>
                                removeFromBag(item.productId, item.finishId, item.capacity)
                              }
                              aria-label={`Remove ${product.name}`}
                              className="text-[#91A6B2] hover:text-rose-600 transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <p className="text-xs text-[#607987] mt-0.5">
                            {finish?.name || 'Standard'}
                            {item.capacity ? ` · ${item.capacity}` : ''}
                          </p>
                          <div className="flex items-center justify-between mt-3">
                            <div className="inline-flex items-center gap-1 rounded-full bg-[#EDF6FA] border border-[#A5D3E8]/60 px-1.5 py-0.5">
                              <button
                                type="button"
                                onClick={() =>
                                  updateQuantity(item.productId, item.finishId, item.capacity, -1)
                                }
                                aria-label="Decrease quantity"
                                className="h-6 w-6 rounded-full hover:bg-white flex items-center justify-center text-[#18313F]"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="w-6 text-center text-xs font-semibold text-[#18313F]">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateQuantity(item.productId, item.finishId, item.capacity, 1)
                                }
                                aria-label="Increase quantity"
                                className="h-6 w-6 rounded-full hover:bg-white flex items-center justify-center text-[#18313F]"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                            <span className="text-sm font-semibold text-[#164D59]">
                              {formatINR(product.price * item.quantity)}
                            </span>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              )}
            </div>

            {/* Footer */}
            {bag.length > 0 && (
              <div className="px-6 py-5 border-t border-[#A5D3E8]/45 bg-[#EDF6FA]/75 space-y-4">
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between text-[#607987]">
                    <span>Delivery</span>
                    <span className="text-[#164D59] font-medium">Complimentary</span>
                  </div>
                  <div className="flex justify-between text-base font-semibold text-[#18313F]">
                    <span>Subtotal</span>
                    <span>{formatINR(bagSubtotal)}</span>
                  </div>
                </div>
                <GlassButton className="w-full" size="lg" onClick={handlePlaceOrder}>
                  Place Order
                  <ArrowRight className="h-4 w-4" />
                </GlassButton>
                <div className="flex items-center justify-center gap-2 text-[11px] text-[#607987]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#24B8B5]" />
                  2-Year SphereCare+ India Protection included
                </div>
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
