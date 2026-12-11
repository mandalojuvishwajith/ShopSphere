import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiRequest, ApiError } from '../api/client';
import { SEED_PRODUCTS } from '../data/catalog';
import {
  AutomationExecution,
  BagItem,
  IndianAddress,
  IndianPaymentMethod,
  OrderRecord,
  Product,
} from '../types';
import { useAuth } from './AuthContext';

interface ToastState {
  id: number;
  title: string;
  subtitle?: string;
  variant?: 'success' | 'error';
}

interface PlaceOrderPayload {
  address: IndianAddress;
  shippingTier: 'express' | 'priority';
  paymentMethod: IndianPaymentMethod;
  upiId?: string;
  cardLast4?: string;
  simulateOutcome?: 'auto' | 'fail';
  idempotencyKey?: string;
}

interface PlaceOrderResult {
  order: OrderRecord;
  payment: {
    method: IndianPaymentMethod;
    status: string;
    transactionRef: string;
    amountInr: number;
    isSimulated: boolean;
  };
  automations: AutomationExecution[];
}

interface StoreContextValue {
  products: Product[];
  loadingProducts: boolean;
  bag: BagItem[];
  wishlistIds: string[];
  orders: OrderRecord[];
  isBagOpen: boolean;
  isSearchOpen: boolean;
  toast: ToastState | null;
  bagCount: number;
  bagSubtotal: number;
  setIsBagOpen: (open: boolean) => void;
  setIsSearchOpen: (open: boolean) => void;
  refreshProducts: () => Promise<void>;
  refreshOrders: () => Promise<void>;
  addToBag: (productId: string, finishId?: string, capacity?: string, quantity?: number) => Promise<void>;
  removeFromBag: (productId: string, finishId: string, capacity?: string) => Promise<void>;
  updateQuantity: (
    productId: string,
    finishId: string,
    capacity: string | undefined,
    delta: number
  ) => Promise<void>;
  toggleFavourite: (productId: string) => Promise<void>;
  isFavourited: (productId: string) => boolean;
  placeOrder: (payload: PlaceOrderPayload) => Promise<PlaceOrderResult>;
  showToast: (title: string, subtitle?: string, variant?: 'success' | 'error') => void;
}

const StoreContext = createContext<StoreContextValue | undefined>(undefined);

const GUEST_BAG_KEY = 'shopsphere_guest_bag_v2';
const GUEST_FAV_KEY = 'shopsphere_guest_fav_v2';

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const [products, setProducts] = useState<Product[]>(SEED_PRODUCTS);
  const [loadingProducts, setLoadingProducts] = useState<boolean>(true);
  const [bag, setBag] = useState<BagItem[]>(() => readStorage<BagItem[]>(GUEST_BAG_KEY, []));
  const [wishlistIds, setWishlistIds] = useState<string[]>(() =>
    readStorage<string[]>(GUEST_FAV_KEY, [])
  );
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [isBagOpen, setIsBagOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback(
    (title: string, subtitle?: string, variant: 'success' | 'error' = 'success') => {
      const id = Date.now();
      setToast({ id, title, subtitle, variant });
      window.setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 3600);
    },
    []
  );

  const refreshProducts = useCallback(async () => {
    try {
      const res = await apiRequest<{ products: Product[] }>('/api/products');
      setProducts(res.products);
    } catch {
      // keep initial catalog snapshot if backend offline during static build preview
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  const refreshOrders = useCallback(async () => {
    if (!isAuthenticated) {
      setOrders([]);
      return;
    }
    try {
      const res = await apiRequest<{ orders: OrderRecord[] }>('/api/orders');
      setOrders(res.orders);
    } catch {
      setOrders([]);
    }
  }, [isAuthenticated]);

  const syncUserState = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      // Merge any guest bag items into authenticated backend bag
      const guestBag = readStorage<BagItem[]>(GUEST_BAG_KEY, []);
      if (guestBag.length > 0) {
        for (const item of guestBag) {
          try {
            await apiRequest('/api/bag/items', {
              method: 'POST',
              body: JSON.stringify({
                productId: item.productId,
                finishId: item.finishId,
                capacity: item.capacity || '',
                quantity: item.quantity,
              }),
            });
          } catch {
            // ignore stock error on stale guest item
          }
        }
        localStorage.removeItem(GUEST_BAG_KEY);
      }

      const [bagRes, favRes, ordRes] = await Promise.all([
        apiRequest<{ items: BagItem[] }>('/api/bag'),
        apiRequest<{ productIds: string[] }>('/api/favourites'),
        apiRequest<{ orders: OrderRecord[] }>('/api/orders'),
      ]);
      setBag(bagRes.items);
      setWishlistIds(favRes.productIds);
      setOrders(ordRes.orders);
    } catch {
      // handled gracefully
    }
  }, [isAuthenticated]);

  useEffect(() => {
    refreshProducts();
  }, [refreshProducts]);

  useEffect(() => {
    if (isAuthenticated) {
      syncUserState();
    } else {
      setBag(readStorage<BagItem[]>(GUEST_BAG_KEY, []));
      setWishlistIds(readStorage<string[]>(GUEST_FAV_KEY, []));
      setOrders([]);
    }
  }, [isAuthenticated, syncUserState]);

  useEffect(() => {
    if (!isAuthenticated) {
      try {
        localStorage.setItem(GUEST_BAG_KEY, JSON.stringify(bag));
      } catch {
        // ignore
      }
    }
  }, [bag, isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) {
      try {
        localStorage.setItem(GUEST_FAV_KEY, JSON.stringify(wishlistIds));
      } catch {
        // ignore
      }
    }
  }, [wishlistIds, isAuthenticated]);

  const addToBag = useCallback(
    async (productId: string, finishId?: string, capacity?: string, quantity = 1) => {
      const product = products.find((p) => p.id === productId);
      if (!product) return;
      const chosenFinish = finishId || product.finishes[0]?.id || 'default';
      const chosenCapacity = capacity ?? product.capacities?.[0];

      if (isAuthenticated) {
        try {
          const res = await apiRequest<{ items: BagItem[] }>('/api/bag/items', {
            method: 'POST',
            body: JSON.stringify({
              productId,
              finishId: chosenFinish,
              capacity: chosenCapacity || '',
              quantity,
            }),
          });
          setBag(res.items);
          showToast(`Added ${product.name}`, 'Saved to your Bag');
        } catch (err) {
          const msg = err instanceof ApiError ? err.message : 'Unable to add item';
          showToast('Stock Check Failed', msg, 'error');
        }
        return;
      }

      setBag((prev) => {
        const idx = prev.findIndex(
          (item) =>
            item.productId === productId &&
            item.finishId === chosenFinish &&
            item.capacity === chosenCapacity
        );
        if (idx >= 0) {
          const next = [...prev];
          const desired = Math.min(10, next[idx].quantity + quantity);
          if (desired > product.stock) {
            showToast('Stock Limit', `Only ${product.stock} available`, 'error');
            return prev;
          }
          next[idx] = { ...next[idx], quantity: desired };
          return next;
        }
        return [
          ...prev,
          { productId, finishId: chosenFinish, capacity: chosenCapacity, quantity },
        ];
      });
      showToast(`Added ${product.name}`, 'Saved to your Bag');
    },
    [isAuthenticated, products, showToast]
  );

  const removeFromBag = useCallback(
    async (productId: string, finishId: string, capacity?: string) => {
      if (isAuthenticated) {
        const target = bag.find(
          (i) =>
            i.productId === productId &&
            i.finishId === finishId &&
            (i.capacity || undefined) === (capacity || undefined)
        );
        if (target?.id) {
          const res = await apiRequest<{ items: BagItem[] }>(`/api/bag/items/${target.id}`, {
            method: 'DELETE',
          });
          setBag(res.items);
          return;
        }
      }
      setBag((prev) =>
        prev.filter(
          (item) =>
            !(
              item.productId === productId &&
              item.finishId === finishId &&
              item.capacity === capacity
            )
        )
      );
    },
    [bag, isAuthenticated]
  );

  const updateQuantity = useCallback(
    async (
      productId: string,
      finishId: string,
      capacity: string | undefined,
      delta: number
    ) => {
      const target = bag.find(
        (i) =>
          i.productId === productId &&
          i.finishId === finishId &&
          (i.capacity || undefined) === (capacity || undefined)
      );
      if (!target) return;
      const nextQty = target.quantity + delta;

      if (isAuthenticated && target.id) {
        try {
          const res = await apiRequest<{ items: BagItem[] }>(`/api/bag/items/${target.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ quantity: Math.max(0, nextQty) }),
          });
          setBag(res.items);
        } catch (err) {
          const msg = err instanceof ApiError ? err.message : 'Unable to update quantity';
          showToast('Stock Limit', msg, 'error');
        }
        return;
      }

      setBag((prev) =>
        prev
          .map((item) => {
            if (
              item.productId === productId &&
              item.finishId === finishId &&
              item.capacity === capacity
            ) {
              return nextQty <= 0 ? null : { ...item, quantity: Math.min(10, nextQty) };
            }
            return item;
          })
          .filter(Boolean) as BagItem[]
      );
    },
    [bag, isAuthenticated, showToast]
  );

  const toggleFavourite = useCallback(
    async (productId: string) => {
      const product = products.find((p) => p.id === productId);
      if (isAuthenticated) {
        try {
          const res = await apiRequest<{ saved: boolean; productIds: string[] }>(
            `/api/favourites/${productId}`,
            { method: 'POST' }
          );
          setWishlistIds(res.productIds);
          if (product) {
            showToast(
              res.saved ? `Saved ${product.name}` : `Removed ${product.name}`,
              res.saved ? 'Added to Favourites' : 'Removed from Favourites'
            );
          }
        } catch (err) {
          showToast('Favourites Error', err instanceof Error ? err.message : 'Failed', 'error');
        }
        return;
      }

      setWishlistIds((prev) => {
        const exists = prev.includes(productId);
        const next = exists ? prev.filter((id) => id !== productId) : [...prev, productId];
        if (product) {
          showToast(
            exists ? `Removed ${product.name}` : `Saved ${product.name}`,
            exists ? 'Removed from Favourites' : 'Added to Favourites'
          );
        }
        return next;
      });
    },
    [isAuthenticated, products, showToast]
  );

  const isFavourited = useCallback(
    (productId: string) => wishlistIds.includes(productId),
    [wishlistIds]
  );

  const bagSubtotal = useMemo(() => {
    return bag.reduce((sum, item) => {
      const prod = item.product || products.find((p) => p.id === item.productId);
      return sum + (prod ? prod.price * item.quantity : 0);
    }, 0);
  }, [bag, products]);

  const bagCount = useMemo(() => bag.reduce((sum, item) => sum + item.quantity, 0), [bag]);

  const placeOrder = useCallback(
    async (payload: PlaceOrderPayload): Promise<PlaceOrderResult> => {
      const res = await apiRequest<PlaceOrderResult>('/api/orders', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await Promise.all([refreshProducts(), refreshOrders()]);
      const bagRes = await apiRequest<{ items: BagItem[] }>('/api/bag');
      setBag(bagRes.items);
      if (res.payment.status === 'Failed') {
        showToast(
          'Simulated Payment Failed',
          `Order ${res.order.orderNumber} recorded as Payment Failed`,
          'error'
        );
      } else {
        showToast(
          'Order Confirmed',
          `Reference ${res.order.orderNumber} (${res.payment.status})`
        );
      }
      return res;
    },
    [refreshOrders, refreshProducts, showToast]
  );

  const value = useMemo(
    () => ({
      products,
      loadingProducts,
      bag,
      wishlistIds,
      orders,
      isBagOpen,
      isSearchOpen,
      toast,
      bagCount,
      bagSubtotal,
      setIsBagOpen,
      setIsSearchOpen,
      refreshProducts,
      refreshOrders,
      addToBag,
      removeFromBag,
      updateQuantity,
      toggleFavourite,
      isFavourited,
      placeOrder,
      showToast,
    }),
    [
      products,
      loadingProducts,
      bag,
      wishlistIds,
      orders,
      isBagOpen,
      isSearchOpen,
      toast,
      bagCount,
      bagSubtotal,
      refreshProducts,
      refreshOrders,
      addToBag,
      removeFromBag,
      updateQuantity,
      toggleFavourite,
      isFavourited,
      placeOrder,
      showToast,
    ]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
};

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
