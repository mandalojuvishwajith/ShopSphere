import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Box,
  CheckCircle2,
  Cpu,
  IndianRupee,
  Layers,
  Minus,
  Play,
  Plus,
  RefreshCw,
  Server,
  ShoppingBag,
  Users,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useStore } from '../context/StoreContext';
import { GlassBadge, GlassButton, SectionHeading } from '../components/ui/GlassPrimitives';
import {
  AdminAnalyticsResponse,
  AuthUser,
  AutomationExecution,
  AutomationWorkflowDef,
  OrderRecord,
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

export const AdminDashboardPage: React.FC = () => {
  const { products, refreshProducts, showToast } = useStore();
  const [analytics, setAnalytics] = useState<AdminAnalyticsResponse | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [wfData, setWfData] = useState<WorkflowsApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [executingKey, setExecutingKey] = useState<string | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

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

  return (
    <div className="pt-28 sm:pt-32 pb-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-10">
      <SectionHeading
        eyebrow="Operations Console · Live SQLite & n8n"
        title="ShopSphere India Command."
        subtitle="Real SQLite revenue telemetry, order fulfilment, inventory controls, and live n8n workflow execution logs."
        action={
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full liquid-glass-subtle text-xs font-semibold ${
                wfData?.n8nHealth.reachable ? 'text-emerald-800' : 'text-amber-800'
              }`}
            >
              <span className="relative flex h-2 w-2">
                <span
                  className={`relative inline-flex rounded-full h-2 w-2 ${
                    wfData?.n8nHealth.reachable ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
              </span>
              {wfData?.n8nHealth.reachable
                ? `n8n Online (${wfData.n8nHealth.baseUrl})`
                : 'n8n Offline (Run start_n8n.ps1)'}
            </span>
            <GlassButton variant="glass" size="sm" onClick={loadAdminData}>
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </GlassButton>
          </div>
        }
      />

      {/* REAL DATABASE KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {[
          {
            label: 'Realised Revenue (INR)',
            value: formatCompactINR(analytics?.totalRevenue || 0),
            delta: `${analytics?.paidOrders ?? 0} active orders`,
            icon: IndianRupee,
            sub: `Exact: ${formatINR(analytics?.totalRevenue || 0)}`,
          },
          {
            label: 'Total Orders',
            value: `${analytics?.totalOrders ?? 0}`,
            delta: `${analytics?.failedPayments ?? 0} failed pay`,
            icon: ShoppingBag,
            sub: 'Persisted in SQLite orders table',
          },
          {
            label: 'Registered Customers',
            value: `${analytics?.totalCustomers ?? 0}`,
            delta: `${users.length} total accounts`,
            icon: Users,
            sub: 'Role-verified JWT accounts',
          },
          {
            label: 'Inventory Units',
            value: `${analytics?.totalUnitsInStock ?? 0}`,
            delta: `${analytics?.lowStockProducts ?? 0} low SKU`,
            icon: Box,
            sub: 'Atomic stock lock enabled',
          },
        ].map((card, i) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.label}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: i * 0.05 }}
              className="liquid-glass-card rounded-3xl p-5 space-y-3"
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
                <div className="text-2xl sm:text-3xl font-semibold text-[#18313F] mt-1 tracking-tight">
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

      {/* REVENUE CHART + CATEGORY INVENTORY */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 liquid-glass rounded-3xl p-6 sm:p-7 space-y-5">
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
            <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-56 overflow-visible">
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

        <div className="lg:col-span-4 liquid-glass rounded-3xl p-6 sm:p-7 flex flex-col justify-between space-y-5">
          <div>
            <div className="flex items-center justify-between mb-1">
              <div className="text-xs uppercase tracking-wider font-semibold text-[#607987]">
                Vault Distribution
              </div>
              <Layers className="h-4 w-4 text-[#24B8B5]" />
            </div>
            <h3 className="text-xl font-semibold text-[#18313F]">Stock by Category</h3>
          </div>

          <div className="space-y-3.5">
            {(analytics?.categoryStock || []).map((cat) => (
              <div key={cat.category} className="space-y-1.5">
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

          <div className="p-3.5 rounded-2xl bg-[#EDF6FA] border border-[#A5D3E8]/60 flex items-center gap-3 text-xs text-[#164D59]">
            <Server className="h-4 w-4 text-[#24B8B5] shrink-0" />
            <span>Auto-alert threshold configured at ≤ 20 units per SKU.</span>
          </div>
        </div>
      </div>

      {/* SIX N8N WORKFLOWS & REAL EXECUTION HISTORY */}
      <div className="liquid-glass rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-[#24B8B5]/15 border border-[#24B8B5]/35 flex items-center justify-center text-[#24B8B5]">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-[#18313F]">
                n8n Automation Workflows (6 Pipelines)
              </h2>
              <p className="text-xs text-[#607987]">
                Triggers real HTTP webhooks on self-hosted n8n. Executions only mark success when n8n confirms.
              </p>
            </div>
          </div>
          <GlassBadge accent>{wfData?.workflows.length ?? 6} Workflows</GlassBadge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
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

        {/* Execution History Log */}
        <div className="pt-4 border-t border-[#A5D3E8]/45 space-y-3">
          <h3 className="text-sm font-semibold text-[#18313F]">Real Execution History</h3>
          {!wfData?.executions.length ? (
            <p className="text-xs text-[#607987]">
              No n8n workflow executions recorded yet. Click Execute on any workflow above.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#A5D3E8]/45 text-[11px] uppercase text-[#607987]">
                    <th className="py-2 pr-3">Workflow</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3">n8n Exec ID</th>
                    <th className="py-2 px-3">Duration</th>
                    <th className="py-2 pl-3">Detail / Error</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#A5D3E8]/30">
                  {wfData.executions.slice(0, 10).map((ex) => (
                    <tr key={ex.id}>
                      <td className="py-2.5 pr-3 font-medium text-[#18313F]">
                        {ex.workflowName}
                      </td>
                      <td className="py-2.5 px-3">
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
                      <td className="py-2.5 px-3 font-mono text-[#164D59]">
                        {ex.n8nExecutionId || '—'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[#607987]">
                        {ex.durationMs != null ? `${ex.durationMs} ms` : '—'}
                      </td>
                      <td className="py-2.5 pl-3 text-[#607987] max-w-md truncate">
                        {ex.errorMessage || `Triggered via ${ex.source}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* ORDER MANAGEMENT */}
      <div className="liquid-glass rounded-3xl p-6 sm:p-8 space-y-5">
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

      {/* LIVE INVENTORY TABLE & STOCK CONTROLS */}
      <div className="liquid-glass rounded-3xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-[#24B8B5]/15 border border-[#24B8B5]/35 flex items-center justify-center text-[#24B8B5]">
              <Cpu className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-[#18313F]">
                Live SQLite Inventory Controls
              </h2>
              <p className="text-xs text-[#607987]">
                Updates persist directly in SQLite and reflect immediately across the Storefront
              </p>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#A5D3E8]/45 text-[11px] uppercase tracking-wider text-[#607987]">
                <th className="py-3 pr-4">Instrument</th>
                <th className="py-3 px-4">SKU</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Price (INR)</th>
                <th className="py-3 px-4">Stock Level</th>
                <th className="py-3 pl-4 text-right">Adjust</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#A5D3E8]/30 text-sm">
              {products.map((prod) => {
                const isLow = prod.stock <= (prod.lowStockThreshold ?? 20);
                const fillPct = Math.min(100, Math.round((prod.stock / 90) * 100));
                return (
                  <tr key={prod.id} className="hover:bg-white/40 transition-colors">
                    <td className="py-3.5 pr-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={prod.heroImage}
                          alt={prod.name}
                          className="h-10 w-10 rounded-xl object-cover bg-[#164D59] border border-white"
                        />
                        <span className="font-semibold text-[#18313F] whitespace-nowrap">
                          {prod.name}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[#607987] whitespace-nowrap">
                      {prod.sku}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#607987]">{prod.category}</td>
                    <td className="py-3.5 px-4 text-[#18313F] font-semibold">
                      {formatINR(prod.price)}
                    </td>
                    <td className="py-3.5 px-4 min-w-[170px]">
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
                    <td className="py-3.5 pl-4 text-right whitespace-nowrap">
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
    </div>
  );
};
