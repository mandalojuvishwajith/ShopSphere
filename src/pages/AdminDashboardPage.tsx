import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Box,
  CheckCircle2,
  Cpu,
  Edit3,
  IndianRupee,
  Layers,
  LayoutDashboard,
  LogOut,
  Minus,
  Package,
  Play,
  Plus,
  RefreshCw,
  Server,
  Shield,
  ShoppingBag,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { GlassBadge, GlassButton } from '../components/ui/GlassPrimitives';
import {
  AdminAnalyticsResponse,
  AuthUser,
  AutomationExecution,
  AutomationWorkflowDef,
  OrderRecord,
  Product,
} from '../types';
import { formatCompactINR, formatINR } from '../utils/currency';

interface WorkflowsApiResponse {
  n8nHealth: {
    reachable: boolean;
    statusCode?: number | null;
    baseUrl: string;
    registeredWorkflowCount?: number | null;
    error?: string;
  };
  workflows: AutomationWorkflowDef[];
  executions: AutomationExecution[];
  notificationLogs: {
    id: number;
    orderNumber: string;
    recipient: string;
    subject: string;
    deliveryStatus: string;
    createdAt: string;
  }[];
}

type AdminSection = 'overview' | 'products' | 'orders' | 'customers' | 'inventory' | 'operations';

const EMPTY_PRODUCT_FORM = {
  name: '',
  slug: '',
  tagline: '',
  category: 'Accessories',
  price: '14999',
  compareAtPrice: '',
  badge: '',
  sku: '',
  stock: '25',
  heroImage: '/images/sphere-desk.jpg',
  description: '',
};

export const AdminDashboardPage: React.FC = () => {
  const { adminUser, logoutAdmin } = useAuth();
  const { products, categories, refreshProducts, showToast } = useStore();
  const navigate = useNavigate();

  const [activeSection, setActiveSection] = useState<AdminSection>('overview');
  const [analytics, setAnalytics] = useState<AdminAnalyticsResponse | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [wfData, setWfData] = useState<WorkflowsApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [executingKey, setExecutingKey] = useState<string | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  // Sign-out confirmation modal
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  // Product Add / Edit modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productForm, setProductForm] = useState(EMPTY_PRODUCT_FORM);
  const [savingProduct, setSavingProduct] = useState(false);

  const loadAdminData = useCallback(async () => {
    try {
      const [anaRes, ordRes, usrRes, wfRes] = await Promise.all([
        apiRequest<AdminAnalyticsResponse>('/api/admin/analytics'),
        apiRequest<{ orders: OrderRecord[] }>('/api/admin/orders'),
        apiRequest<{ users: AuthUser[] }>('/api/admin/users'),
        apiRequest<WorkflowsApiResponse>('/api/admin/workflows'),
      ]);
      setAnalytics(anaRes);
      setOrders(ordRes.orders);
      setUsers(usrRes.users);
      setWfData(wfRes);
    } catch (err) {
      showToast(
        'Admin Sync Failed',
        err instanceof Error ? err.message : 'Unable to fetch analytics',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleConfirmLogout = async () => {
    setSigningOut(true);
    try {
      await logoutAdmin();
      // Clear cached admin-specific state immediately
      setAnalytics(null);
      setOrders([]);
      setUsers([]);
      setWfData(null);
      setConfirmLogoutOpen(false);
      showToast('Signed Out', 'Administrator session ended securely');
      navigate('/admin/login', { replace: true });
    } finally {
      setSigningOut(false);
    }
  };

  const openAddProduct = () => {
    setEditingProduct(null);
    setProductForm(EMPTY_PRODUCT_FORM);
    setProductModalOpen(true);
  };

  const openEditProduct = (prod: Product) => {
    setEditingProduct(prod);
    setProductForm({
      name: prod.name,
      slug: prod.slug,
      tagline: prod.tagline,
      category: prod.category,
      price: String(prod.price),
      compareAtPrice: prod.compareAtPrice ? String(prod.compareAtPrice) : '',
      badge: prod.badge || '',
      sku: prod.sku,
      stock: String(prod.stock),
      heroImage: prod.heroImage,
      description: prod.description,
    });
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProduct(true);
    try {
      const priceNum = Number(productForm.price);
      const compareNum = productForm.compareAtPrice ? Number(productForm.compareAtPrice) : null;
      const stockNum = Number(productForm.stock);

      if (editingProduct) {
        await apiRequest(`/api/admin/products/${editingProduct.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: productForm.name.trim(),
            tagline: productForm.tagline.trim(),
            category: productForm.category,
            price: priceNum,
            compareAtPrice: compareNum,
            badge: productForm.badge.trim(),
            stock: stockNum,
            heroImage: productForm.heroImage.trim() || '/images/sphere-desk.jpg',
            description: productForm.description.trim(),
          }),
        });
        showToast('Product Updated', `${productForm.name} saved to SQLite`);
      } else {
        const autoSlug =
          productForm.slug.trim() ||
          productForm.name
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/(^-|-$)/g, '');
        await apiRequest('/api/admin/products', {
          method: 'POST',
          body: JSON.stringify({
            name: productForm.name.trim(),
            slug: autoSlug,
            tagline: productForm.tagline.trim(),
            category: productForm.category,
            price: priceNum,
            compareAtPrice: compareNum,
            badge: productForm.badge.trim() || null,
            sku: productForm.sku.trim(),
            stock: stockNum,
            heroImage: productForm.heroImage.trim() || '/images/sphere-desk.jpg',
            description: productForm.description.trim(),
          }),
        });
        showToast('Product Added', `${productForm.name} published to catalogue`);
      }

      setProductModalOpen(false);
      await Promise.all([refreshProducts(), loadAdminData()]);
    } catch (err) {
      showToast('Save Failed', err instanceof Error ? err.message : 'Error saving product', 'error');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (prod: Product) => {
    try {
      const res = await apiRequest<{ message: string }>(`/api/admin/products/${prod.id}`, {
        method: 'DELETE',
      });
      await Promise.all([refreshProducts(), loadAdminData()]);
      showToast('Product Removed', res.message);
    } catch (err) {
      showToast('Delete Failed', err instanceof Error ? err.message : 'Unable to remove', 'error');
    }
  };

  const handleToggleUserStatus = async (targetUser: AuthUser) => {
    try {
      const nextActive = !(targetUser.isActive ?? true);
      await apiRequest(`/api/admin/users/${targetUser.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: nextActive }),
      });
      await loadAdminData();
      showToast(
        'Customer Updated',
        `${targetUser.name} is now ${nextActive ? 'Active' : 'Deactivated'}`
      );
    } catch (err) {
      showToast('User Update Failed', err instanceof Error ? err.message : 'Failed', 'error');
    }
  };

  const handleUpdateUserTier = async (targetUser: AuthUser, nextTier: string) => {
    try {
      await apiRequest(`/api/admin/users/${targetUser.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ tier: nextTier }),
      });
      await loadAdminData();
      showToast('Customer Tier Updated', `${targetUser.name} -> ${nextTier}`);
    } catch (err) {
      showToast('Tier Update Failed', err instanceof Error ? err.message : 'Failed', 'error');
    }
  };

  const handleAdjustStock = async (productId: string, delta: number) => {
    try {
      await apiRequest(`/api/admin/inventory/${productId}`, {
        method: 'PATCH',
        body: JSON.stringify({ delta }),
      });
      await Promise.all([refreshProducts(), loadAdminData()]);
      showToast('Inventory Updated', `Stock adjusted by ${delta > 0 ? `+${delta}` : delta}`);
    } catch (err) {
      showToast('Stock Error', err instanceof Error ? err.message : 'Failed', 'error');
    }
  };

  const handleOrderStatus = async (orderNumber: string, status: string) => {
    try {
      const res = await apiRequest<{ order: OrderRecord; automation: AutomationExecution }>(
        `/api/admin/orders/${orderNumber}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        }
      );
      await loadAdminData();
      showToast(
        `Order ${res.order.orderNumber}`,
        `Status updated to ${res.order.status} (n8n: ${res.automation.status})`
      );
    } catch (err) {
      showToast('Order Update Failed', err instanceof Error ? err.message : 'Failed', 'error');
    }
  };

  const handleExecuteWorkflow = async (workflowKey: string) => {
    setExecutingKey(workflowKey);
    try {
      const res = await apiRequest<{ execution: AutomationExecution }>(
        `/api/admin/workflows/${workflowKey}/execute`,
        {
          method: 'POST',
          body: JSON.stringify({
            payload: {
              source: 'admin-dashboard',
              sampleOrderNumber: orders[0]?.orderNumber || 'SS-IN-2026-8841',
            },
          }),
        }
      );
      await loadAdminData();
      if (res.execution.status === 'success') {
        showToast(
          'n8n Execution Confirmed',
          `Execution ID: ${res.execution.n8nExecutionId}`
        );
      } else {
        showToast(
          'n8n Execution Failed',
          res.execution.errorMessage || 'Workflow failed on n8n',
          'error'
        );
      }
    } catch (err) {
      showToast('Execution Error', err instanceof Error ? err.message : 'Failed', 'error');
    } finally {
      setExecutingKey(null);
    }
  };

  const series = analytics?.revenueSeries?.length
    ? analytics.revenueSeries
    : [{ label: 'Today', revenue: analytics?.totalRevenue || 0, orders: analytics?.totalOrders || 0 }];

  const svgW = 680;
  const svgH = 220;
  const padX = 32;
  const padY = 24;
  const maxRev = Math.max(...series.map((d) => d.revenue), 1);
  const minRev = Math.min(...series.map((d) => d.revenue)) * 0.6;

  const points = series.map((d, idx) => {
    const x =
      series.length === 1
        ? svgW / 2
        : padX + (idx / (series.length - 1)) * (svgW - padX * 2);
    const y =
      svgH - padY - ((d.revenue - minRev) / (maxRev - minRev || 1)) * (svgH - padY * 2);
    return { x, y, ...d };
  });

  const linePath =
    points.length > 1
      ? points
          .map((pt, i) => {
            if (i === 0) return `M ${pt.x} ${pt.y}`;
            const prev = points[i - 1];
            const cx = (prev.x + pt.x) / 2;
            return `C ${cx} ${prev.y}, ${cx} ${pt.y}, ${pt.x} ${pt.y}`;
          })
          .join(' ')
      : '';

  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x} ${svgH - padY} L ${points[0].x} ${svgH - padY} Z`
      : '';

  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : points[points.length - 1];

  const showSection = (section: AdminSection) =>
    activeSection === 'overview' || activeSection === section;

  const navItems: { id: AdminSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'products', label: 'Products', icon: Package },
    { id: 'orders', label: 'Orders', icon: ShoppingBag },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'inventory', label: 'Inventory', icon: Cpu },
    { id: 'operations', label: 'Operations (n8n)', icon: Activity },
  ];

  return (
    <div className="pt-28 sm:pt-32 pb-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* ADMIN SIDEBAR */}
        <aside className="lg:col-span-3 liquid-glass-elevated rounded-3xl p-5 space-y-5 lg:sticky lg:top-24">
          <div className="pb-4 border-b border-[#A5D3E8]/45 space-y-2">
            <GlassBadge accent>Administrator Console</GlassBadge>
            <div className="text-base font-semibold text-[#18313F] truncate">
              {adminUser?.name || 'Administrator'}
            </div>
            <div className="text-xs text-[#607987] font-mono truncate">
              {adminUser?.email}
            </div>
          </div>

          <nav aria-label="Admin sections" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl text-xs font-semibold transition-colors text-left ${
                    active
                      ? 'bg-[#24B8B5] text-white shadow-sm'
                      : 'text-[#607987] hover:bg-[#D6EAF5]/55 hover:text-[#18313F]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="pt-4 border-t border-[#A5D3E8]/45 space-y-2">
            <Link
              to="/security-lab"
              className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl bg-[#EDF6FA] hover:bg-[#D6EAF5] border border-[#A5D3E8]/60 text-xs font-semibold text-[#164D59] transition-colors"
            >
              <Shield className="h-4 w-4 text-[#24B8B5]" />
              AutoShield Security Lab
            </Link>

            <button
              type="button"
              onClick={() => setConfirmLogoutOpen(true)}
              aria-label="Admin Sign Out"
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-xs font-semibold text-rose-700 transition-colors"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </aside>

        {/* MAIN ADMIN CONTENT */}
        <div className="lg:col-span-9 space-y-8">
          {/* Top Header */}
          <div className="liquid-glass rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-widest text-[#24B8B5]">
                Operations Command · Live SQLite & n8n
              </div>
              <h1 className="text-2xl sm:text-3xl font-semibold glacier-gradient-text mt-1">
                ShopSphere India Admin
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full liquid-glass-subtle text-xs font-semibold ${
                  wfData?.n8nHealth.reachable ? 'text-emerald-800' : 'text-amber-800'
                }`}
              >
                <span
                  className={`inline-flex rounded-full h-2 w-2 ${
                    wfData?.n8nHealth.reachable ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                {wfData?.n8nHealth.reachable ? 'n8n Online' : 'n8n Offline'}
              </span>
              <GlassButton variant="glass" size="sm" onClick={loadAdminData}>
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </GlassButton>
              <GlassButton
                variant="danger"
                size="sm"
                onClick={() => setConfirmLogoutOpen(true)}
                className="lg:hidden"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </GlassButton>
            </div>
          </div>

          {/* REAL DATABASE KPI CARDS */}
          {activeSection === 'overview' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[
                  {
                    label: 'Realised Revenue (INR)',
                    value: formatCompactINR(analytics?.totalRevenue || 0),
                    delta: `${analytics?.paidOrders ?? 0} active`,
                    icon: IndianRupee,
                    sub: `Exact: ${formatINR(analytics?.totalRevenue || 0)}`,
                  },
                  {
                    label: 'Total Orders',
                    value: `${analytics?.totalOrders ?? 0}`,
                    delta: `${analytics?.failedPayments ?? 0} failed`,
                    icon: ShoppingBag,
                    sub: 'Persisted in SQLite',
                  },
                  {
                    label: 'Customers',
                    value: `${analytics?.totalCustomers ?? 0}`,
                    delta: `${users.length} accounts`,
                    icon: Users,
                    sub: 'Verified JWT roles',
                  },
                  {
                    label: 'Inventory Units',
                    value: `${analytics?.totalUnitsInStock ?? 0}`,
                    delta: `${analytics?.lowStockProducts ?? 0} low SKU`,
                    icon: Box,
                    sub: 'Atomic stock lock',
                  },
                ].map((card, i) => {
                  const Icon = card.icon;
                  return (
                    <motion.div
                      key={card.label}
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.35, delay: i * 0.04 }}
                      className="liquid-glass-card rounded-3xl p-5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <div className="h-9 w-9 rounded-2xl bg-[#24B8B5]/12 border border-[#24B8B5]/35 flex items-center justify-center text-[#24B8B5]">
                          <Icon className="h-4 w-4" />
                        </div>
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#EDF6FA] border border-[#A5D3E8]/60 text-[#164D59]">
                          <ArrowUpRight className="h-3 w-3 text-[#24B8B5]" />
                          {card.delta}
                        </span>
                      </div>
                      <div>
                        <div className="text-xs text-[#607987] font-medium">{card.label}</div>
                        <div className="text-2xl font-semibold text-[#18313F] mt-0.5 tracking-tight">
                          {card.value}
                        </div>
                      </div>
                      <div className="text-[11px] text-[#607987] pt-2 border-t border-[#A5D3E8]/40">
                        {card.sub}
                      </div>
                    </motion.div>
                  );
                })}
              </div>

              {/* REVENUE CHART + STOCK DISTRIBUTION */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                <div className="xl:col-span-8 liquid-glass rounded-3xl p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-xs uppercase tracking-wider font-semibold text-[#607987]">
                        SQLite Order Revenue Curve (INR)
                      </div>
                      <div className="text-xl font-semibold text-[#18313F] mt-0.5">
                        {activePoint?.label} · {formatINR(activePoint?.revenue || 0)}
                      </div>
                    </div>
                    <div className="text-xs font-semibold text-[#164D59]">
                      Orders: {activePoint?.orders ?? 0}
                    </div>
                  </div>
                  <div className="relative w-full overflow-hidden">
                    <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-52 overflow-visible">
                      <defs>
                        <linearGradient id="tealAreaGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#24B8B5" stopOpacity="0.32" />
                          <stop offset="100%" stopColor="#24B8B5" stopOpacity="0.0" />
                        </linearGradient>
                      </defs>
                      {[0.2, 0.5, 0.8].map((frac) => {
                        const y = padY + frac * (svgH - padY * 2);
                        return (
                          <line
                            key={frac}
                            x1={padX}
                            x2={svgW - padX}
                            y1={y}
                            y2={y}
                            stroke="rgba(22,77,89,0.1)"
                            strokeDasharray="4 4"
                          />
                        );
                      })}
                      {areaPath && <path d={areaPath} fill="url(#tealAreaGrad)" />}
                      {linePath && (
                        <path
                          d={linePath}
                          fill="none"
                          stroke="#24B8B5"
                          strokeWidth="2.75"
                          strokeLinecap="round"
                        />
                      )}
                      {points.map((pt, idx) => {
                        const isActive = activePoint?.label === pt.label;
                        return (
                          <g
                            key={pt.label + idx}
                            onMouseEnter={() => setHoveredIdx(idx)}
                            onMouseLeave={() => setHoveredIdx(null)}
                            className="cursor-pointer"
                          >
                            <circle cx={pt.x} cy={pt.y} r={18} fill="transparent" />
                            <circle
                              cx={pt.x}
                              cy={pt.y}
                              r={isActive ? 6 : 4.5}
                              fill={isActive ? '#164D59' : '#24B8B5'}
                              stroke="#FFFFFF"
                              strokeWidth="2"
                            />
                            <text
                              x={pt.x}
                              y={svgH - 4}
                              textAnchor="middle"
                              className="fill-[#607987] text-[11px] font-mono"
                            >
                              {pt.label}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                </div>

                <div className="xl:col-span-4 liquid-glass rounded-3xl p-6 flex flex-col justify-between space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs uppercase tracking-wider font-semibold text-[#607987]">
                        Vault Distribution
                      </span>
                      <Layers className="h-4 w-4 text-[#24B8B5]" />
                    </div>
                    <h2 className="text-lg font-semibold text-[#18313F]">Stock by Category</h2>
                  </div>
                  <div className="space-y-3">
                    {(analytics?.categoryStock || []).map((cat) => (
                      <div key={cat.category} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-[#18313F] font-semibold">{cat.category}</span>
                          <span className="text-[#607987] font-mono">
                            {cat.units} u ({cat.pct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#EDF6FA] overflow-hidden border border-[#A5D3E8]/50">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#24B8B5] to-[#164D59]"
                            style={{ width: `${cat.pct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="p-3 rounded-2xl bg-[#EDF6FA] border border-[#A5D3E8]/60 flex items-center gap-2.5 text-xs text-[#164D59]">
                    <Server className="h-4 w-4 text-[#24B8B5] shrink-0" />
                    <span>Auto-alert threshold ≤ 20 units per SKU.</span>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* PRODUCT MANAGEMENT (ADD / EDIT / DELETE) */}
          {showSection('products') && (
            <div className="liquid-glass rounded-3xl p-6 sm:p-7 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold text-[#18313F]">Product Management</h2>
                  <p className="text-xs text-[#607987]">
                    Add new hardware, edit INR pricing, or archive/delete catalogue items.
                  </p>
                </div>
                <GlassButton size="sm" onClick={openAddProduct}>
                  <Plus className="h-4 w-4" />
                  Add Product
                </GlassButton>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#A5D3E8]/45 text-[11px] uppercase text-[#607987]">
                      <th className="py-3 pr-4">Product</th>
                      <th className="py-3 px-4">SKU</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Price (INR)</th>
                      <th className="py-3 px-4">Stock</th>
                      <th className="py-3 pl-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#A5D3E8]/30">
                    {products.map((prod) => (
                      <tr key={prod.id} className="hover:bg-white/40 transition-colors">
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-3">
                            <img
                              src={prod.heroImage}
                              alt={prod.name}
                              className="h-10 w-10 rounded-xl object-cover bg-[#164D59] border border-white"
                            />
                            <div>
                              <div className="font-semibold text-[#18313F]">{prod.name}</div>
                              <div className="text-xs text-[#607987] line-clamp-1">
                                {prod.tagline}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-[#607987]">{prod.sku}</td>
                        <td className="py-3 px-4 text-xs text-[#607987]">{prod.category}</td>
                        <td className="py-3 px-4 font-semibold text-[#18313F]">
                          {formatINR(prod.price)}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-[#164D59]">
                          {prod.stock} u
                        </td>
                        <td className="py-3 pl-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditProduct(prod)}
                              aria-label={`Edit ${prod.name}`}
                              className="h-8 px-3 rounded-full bg-white hover:bg-[#D6EAF5] border border-[#A5D3E8] inline-flex items-center gap-1 text-xs font-semibold text-[#164D59]"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteProduct(prod)}
                              aria-label={`Delete ${prod.name}`}
                              className="h-8 px-3 rounded-full bg-rose-50 hover:bg-rose-100 border border-rose-200 inline-flex items-center gap-1 text-xs font-semibold text-rose-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ORDER MANAGEMENT */}
          {showSection('orders') && (
            <div className="liquid-glass rounded-3xl p-6 sm:p-7 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold text-[#18313F]">Order Management</h2>
                <GlassBadge>{orders.length} Orders</GlassBadge>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#A5D3E8]/45 text-[11px] uppercase text-[#607987]">
                      <th className="py-3 pr-4">Order ID</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Payment</th>
                      <th className="py-3 px-4">Total (INR)</th>
                      <th className="py-3 pl-4 text-right">Fulfilment Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#A5D3E8]/30">
                    {orders.map((o) => (
                      <tr key={o.orderNumber}>
                        <td className="py-3 pr-4 font-mono font-semibold text-[#18313F]">
                          {o.orderNumber}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#607987]">{o.date}</td>
                        <td className="py-3 px-4 text-xs">
                          <span className="font-semibold text-[#164D59]">{o.paymentMethod}</span> ·{' '}
                          <span
                            className={
                              o.paymentStatus === 'Successful'
                                ? 'text-emerald-700'
                                : o.paymentStatus === 'Failed'
                                ? 'text-rose-600'
                                : 'text-amber-700'
                            }
                          >
                            {o.paymentStatus}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-semibold text-[#18313F]">
                          {formatINR(o.total)}
                        </td>
                        <td className="py-3 pl-4 text-right">
                          <select
                            aria-label={`Update status for ${o.orderNumber}`}
                            value={o.status}
                            onChange={(e) => handleOrderStatus(o.orderNumber, e.target.value)}
                            className="px-3 py-1.5 rounded-full bg-white border border-[#A5D3E8] text-xs font-semibold text-[#18313F] focus:outline-none"
                          >
                            {[
                              'Processing',
                              'Confirmed',
                              'Packed',
                              'In Transit',
                              'Delivered',
                              'Cancelled',
                              'Payment Failed',
                            ].map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* CUSTOMER MANAGEMENT */}
          {showSection('customers') && (
            <div className="liquid-glass rounded-3xl p-6 sm:p-7 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-semibold text-[#18313F]">Customer Management</h2>
                  <p className="text-xs text-[#607987]">
                    Inspect registered customers, verified roles, and account activation state.
                  </p>
                </div>
                <GlassBadge>{users.length} Users</GlassBadge>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#A5D3E8]/45 text-[11px] uppercase text-[#607987]">
                      <th className="py-3 pr-4">User</th>
                      <th className="py-3 px-4">Mobile</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Tier</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 pl-4 text-right">Manage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#A5D3E8]/30">
                    {users.map((u) => {
                      const active = u.isActive ?? true;
                      const isSelf = u.id === adminUser?.id;
                      const tierChoices = Array.from(
                        new Set([
                          u.tier,
                          'Sphere Studio Member',
                          'Sphere Studio India',
                          'Sphere Studio Pro',
                          'Platform Administrator',
                        ])
                      );
                      return (
                        <tr key={u.id}>
                          <td className="py-3 pr-4">
                            <div className="font-semibold text-[#18313F]">{u.name}</div>
                            <div className="text-xs text-[#607987] font-mono">{u.email}</div>
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-[#607987]">{u.phone}</td>
                          <td className="py-3 px-4">
                            <GlassBadge tone={u.role === 'admin' ? 'teal' : 'default'}>
                              {u.role}
                            </GlassBadge>
                          </td>
                          <td className="py-3 px-4">
                            <select
                              aria-label={`Update tier for ${u.email}`}
                              value={u.tier}
                              onChange={(e) => handleUpdateUserTier(u, e.target.value)}
                              className="px-2.5 py-1 rounded-full bg-white border border-[#A5D3E8] text-xs font-medium text-[#18313F] focus:outline-none"
                            >
                              {tierChoices.map((tierOption) => (
                                <option key={tierOption} value={tierOption}>
                                  {tierOption}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3 px-4">
                            <GlassBadge tone={active ? 'success' : 'danger'}>
                              {active ? 'Active' : 'Suspended'}
                            </GlassBadge>
                          </td>
                          <td className="py-3 pl-4 text-right">
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => handleToggleUserStatus(u)}
                              className="px-3 py-1.5 rounded-full bg-white hover:bg-[#D6EAF5] border border-[#A5D3E8] text-xs font-semibold text-[#164D59] disabled:opacity-40"
                            >
                              {isSelf ? 'Current Admin' : active ? 'Deactivate' : 'Activate'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* LIVE INVENTORY CONTROLS */}
          {showSection('inventory') && (
            <div className="liquid-glass rounded-3xl p-6 sm:p-7 space-y-5">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-[#24B8B5]/15 border border-[#24B8B5]/35 flex items-center justify-center text-[#24B8B5]">
                  <Cpu className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-xl font-semibold text-[#18313F]">
                    Live SQLite Inventory Controls
                  </h2>
                  <p className="text-xs text-[#607987]">
                    Adjust stock quantities directly in SQLite.
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#A5D3E8]/45 text-[11px] uppercase tracking-wider text-[#607987]">
                      <th className="py-3 pr-4">Instrument</th>
                      <th className="py-3 px-4">SKU</th>
                      <th className="py-3 px-4">Stock Level</th>
                      <th className="py-3 pl-4 text-right">Adjust</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#A5D3E8]/30 text-sm">
                    {products.map((prod) => {
                      const isLow = prod.stock <= (prod.lowStockThreshold ?? 20);
                      const fillPct = Math.min(100, Math.round((prod.stock / 90) * 100));
                      return (
                        <tr key={prod.id}>
                          <td className="py-3 pr-4 font-semibold text-[#18313F]">{prod.name}</td>
                          <td className="py-3 px-4 font-mono text-xs text-[#607987]">{prod.sku}</td>
                          <td className="py-3 px-4 min-w-[170px]">
                            <div className="flex items-center gap-2.5">
                              <div className="flex-1 h-2 rounded-full bg-[#EDF6FA] overflow-hidden border border-[#A5D3E8]/60">
                                <div
                                  className={`h-full rounded-full ${
                                    isLow ? 'bg-amber-500' : 'bg-[#24B8B5]'
                                  }`}
                                  style={{ width: `${fillPct}%` }}
                                />
                              </div>
                              <span
                                className={`text-xs font-mono font-semibold w-14 ${
                                  isLow ? 'text-amber-700' : 'text-[#164D59]'
                                }`}
                              >
                                {prod.stock} u
                              </span>
                            </div>
                          </td>
                          <td className="py-3 pl-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleAdjustStock(prod.id, -1)}
                                aria-label={`Decrease ${prod.name} stock`}
                                className="h-7 w-7 rounded-full bg-white hover:bg-[#D6EAF5] border border-[#A5D3E8] inline-flex items-center justify-center text-[#18313F]"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAdjustStock(prod.id, 5)}
                                aria-label={`Restock ${prod.name} by 5`}
                                className="h-7 px-2.5 rounded-full bg-[#24B8B5]/15 hover:bg-[#24B8B5]/25 border border-[#24B8B5]/40 inline-flex items-center gap-1 text-xs font-semibold text-[#164D59]"
                              >
                                <Plus className="h-3 w-3" />5
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* N8N WORKFLOWS & REAL EXECUTION HISTORY */}
          {showSection('operations') && (
            <div className="liquid-glass rounded-3xl p-6 sm:p-7 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold text-[#18313F]">
                    n8n Automation Operations (6 Pipelines)
                  </h2>
                  <p className="text-xs text-[#607987]">
                    Executes real HTTP webhooks on self-hosted n8n and logs real execution IDs.
                  </p>
                </div>
                <GlassBadge accent>{wfData?.workflows.length ?? 6} Workflows</GlassBadge>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(wfData?.workflows || []).map((wf) => {
                  const lastExec = wfData?.executions.find((e) => e.workflowKey === wf.key);
                  const busy = executingKey === wf.key;
                  return (
                    <div
                      key={wf.key}
                      className="p-4 rounded-2xl bg-white/88 border border-white shadow-sm flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#EDF6FA] text-[#164D59] border border-[#A5D3E8]/60">
                            {wf.workflowId}
                          </span>
                          {lastExec && (
                            <GlassBadge
                              tone={
                                lastExec.status === 'success'
                                  ? 'success'
                                  : lastExec.status === 'failed'
                                  ? 'danger'
                                  : 'warning'
                              }
                            >
                              {lastExec.status}
                            </GlassBadge>
                          )}
                        </div>
                        <div className="text-sm font-semibold text-[#18313F]">{wf.name}</div>
                        <p className="text-xs text-[#607987] leading-relaxed">{wf.description}</p>
                      </div>
                      <div className="pt-2 border-t border-[#A5D3E8]/35 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono text-[#607987] truncate">
                          {lastExec?.n8nExecutionId
                            ? `Exec: ${lastExec.n8nExecutionId}`
                            : lastExec?.errorMessage
                            ? 'Last run failed'
                            : 'Ready'}
                        </span>
                        <GlassButton
                          size="sm"
                          disabled={busy}
                          onClick={() => handleExecuteWorkflow(wf.key)}
                        >
                          <Play className="h-3 w-3" />
                          {busy ? 'Running...' : 'Execute'}
                        </GlassButton>
                      </div>
                    </div>
                  );
                })}
              </div>

              {wfData?.executions && wfData.executions.length > 0 && (
                <div className="pt-4 border-t border-[#A5D3E8]/45 overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#A5D3E8]/45 text-[11px] uppercase text-[#607987]">
                        <th className="py-2 pr-3">Workflow</th>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3">Exec ID</th>
                        <th className="py-2 pl-3">Detail</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#A5D3E8]/30">
                      {wfData.executions.slice(0, 8).map((ex) => (
                        <tr key={ex.id}>
                          <td className="py-2 pr-3 font-medium text-[#18313F]">{ex.workflowName}</td>
                          <td className="py-2 px-3">
                            <span
                              className={`inline-flex items-center gap-1 font-semibold ${
                                ex.status === 'success'
                                  ? 'text-emerald-700'
                                  : ex.status === 'failed'
                                  ? 'text-rose-600'
                                  : 'text-amber-700'
                              }`}
                            >
                              {ex.status === 'success' ? (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              ) : ex.status === 'failed' ? (
                                <XCircle className="h-3.5 w-3.5" />
                              ) : (
                                <AlertTriangle className="h-3.5 w-3.5" />
                              )}
                              {ex.status}
                            </span>
                          </td>
                          <td className="py-2 px-3 font-mono text-[#164D59]">
                            {ex.n8nExecutionId || '—'}
                          </td>
                          <td className="py-2 pl-3 text-[#607987] max-w-xs truncate">
                            {ex.errorMessage || `Triggered via ${ex.source}`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ADMIN SIGN-OUT CONFIRMATION MODAL */}
      <AnimatePresence>
        {confirmLogoutOpen && (
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-[#18313F]/30 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label="Confirm Administrator Sign Out"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md liquid-glass-elevated rounded-3xl p-6 sm:p-7 space-y-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
                    <LogOut className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-[#18313F]">
                      Sign Out of Admin Console?
                    </h2>
                    <p className="text-xs text-[#607987]">
                      Your administrator JWT will be invalidated on the server.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmLogoutOpen(false)}
                  aria-label="Cancel sign out"
                  className="h-8 w-8 rounded-full hover:bg-[#D6EAF5] flex items-center justify-center text-[#607987]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="text-xs text-[#607987] leading-relaxed">
                Other users and customer sessions will not be affected. You will need to
                authenticate again to reopen the Administrator Dashboard.
              </p>
              <div className="flex justify-end gap-2.5 pt-2">
                <GlassButton
                  variant="glass"
                  onClick={() => setConfirmLogoutOpen(false)}
                  disabled={signingOut}
                >
                  Cancel
                </GlassButton>
                <GlassButton
                  variant="danger"
                  onClick={handleConfirmLogout}
                  disabled={signingOut}
                >
                  {signingOut ? 'Signing Out...' : 'Confirm Sign Out'}
                </GlassButton>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ADD / EDIT PRODUCT MODAL */}
      <AnimatePresence>
        {productModalOpen && (
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-[#18313F]/30 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label={editingProduct ? 'Edit Product' : 'Add Product'}
          >
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              className="w-full max-w-xl liquid-glass-elevated rounded-3xl p-6 sm:p-7 space-y-5 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-[#18313F]">
                  {editingProduct ? `Edit ${editingProduct.name}` : 'Add New Product'}
                </h2>
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  aria-label="Close product modal"
                  className="h-8 w-8 rounded-full hover:bg-[#D6EAF5] flex items-center justify-center text-[#607987]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSaveProduct} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#607987] mb-1">Name *</label>
                    <input
                      required
                      value={productForm.name}
                      onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                      className="w-full px-3.5 py-2 rounded-2xl bg-white border border-[#A5D3E8] text-sm text-[#18313F]"
                    />
                  </div>
                  {!editingProduct && (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-[#607987] mb-1">SKU *</label>
                        <input
                          required
                          value={productForm.sku}
                          onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })}
                          placeholder="SS-ACC-NEW-050"
                          className="w-full px-3.5 py-2 rounded-2xl bg-white border border-[#A5D3E8] text-sm font-mono text-[#18313F]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#607987] mb-1">
                          URL Slug
                        </label>
                        <input
                          value={productForm.slug}
                          onChange={(e) => setProductForm({ ...productForm, slug: e.target.value })}
                          placeholder="auto-generated-from-name"
                          className="w-full px-3.5 py-2 rounded-2xl bg-white border border-[#A5D3E8] text-sm font-mono text-[#18313F]"
                        />
                      </div>
                    </>
                  )}
                  <div>
                    <label className="block text-xs font-semibold text-[#607987] mb-1">Category *</label>
                    <select
                      value={productForm.category}
                      onChange={(e) => setProductForm({ ...productForm, category: e.target.value })}
                      className="w-full px-3.5 py-2 rounded-2xl bg-white border border-[#A5D3E8] text-sm text-[#18313F]"
                    >
                      {(categories.length > 0
                        ? categories.map((c) => c.slug)
                        : ['Spatial', 'Audio', 'Computing', 'Wearables', 'Home', 'Accessories']
                      ).map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#607987] mb-1">
                      Price (INR) *
                    </label>
                    <input
                      required
                      type="number"
                      min={1}
                      value={productForm.price}
                      onChange={(e) => setProductForm({ ...productForm, price: e.target.value })}
                      className="w-full px-3.5 py-2 rounded-2xl bg-white border border-[#A5D3E8] text-sm font-mono text-[#18313F]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#607987] mb-1">
                      Compare-at Price (INR)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={productForm.compareAtPrice}
                      onChange={(e) =>
                        setProductForm({ ...productForm, compareAtPrice: e.target.value })
                      }
                      placeholder="Optional MSRP"
                      className="w-full px-3.5 py-2 rounded-2xl bg-white border border-[#A5D3E8] text-sm font-mono text-[#18313F]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#607987] mb-1">Stock *</label>
                    <input
                      required
                      type="number"
                      min={0}
                      value={productForm.stock}
                      onChange={(e) => setProductForm({ ...productForm, stock: e.target.value })}
                      className="w-full px-3.5 py-2 rounded-2xl bg-white border border-[#A5D3E8] text-sm font-mono text-[#18313F]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#607987] mb-1">Badge</label>
                    <input
                      value={productForm.badge}
                      onChange={(e) => setProductForm({ ...productForm, badge: e.target.value })}
                      placeholder="New Release"
                      className="w-full px-3.5 py-2 rounded-2xl bg-white border border-[#A5D3E8] text-sm text-[#18313F]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#607987] mb-1">
                      Hero Image Path
                    </label>
                    <input
                      value={productForm.heroImage}
                      onChange={(e) =>
                        setProductForm({ ...productForm, heroImage: e.target.value })
                      }
                      placeholder="/images/sphere-desk.jpg"
                      className="w-full px-3.5 py-2 rounded-2xl bg-white border border-[#A5D3E8] text-sm font-mono text-[#18313F]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#607987] mb-1">Tagline *</label>
                  <input
                    required
                    value={productForm.tagline}
                    onChange={(e) => setProductForm({ ...productForm, tagline: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-2xl bg-white border border-[#A5D3E8] text-sm text-[#18313F]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#607987] mb-1">
                    Description *
                  </label>
                  <textarea
                    required
                    minLength={10}
                    rows={3}
                    value={productForm.description}
                    onChange={(e) =>
                      setProductForm({ ...productForm, description: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl bg-white border border-[#A5D3E8] text-sm text-[#18313F]"
                  />
                </div>

                <div className="flex justify-end gap-2.5 pt-2">
                  <GlassButton
                    type="button"
                    variant="glass"
                    onClick={() => setProductModalOpen(false)}
                  >
                    Cancel
                  </GlassButton>
                  <GlassButton type="submit" disabled={savingProduct}>
                    {savingProduct
                      ? 'Saving...'
                      : editingProduct
                      ? 'Save Changes'
                      : 'Publish Product'}
                  </GlassButton>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
