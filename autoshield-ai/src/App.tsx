/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  FlaskConical,
  LayoutDashboard,
  Link2,
  Menu,
  Shield,
  ShieldAlert,
  Sliders,
  X,
} from 'lucide-react';
import { AttackDetectionView } from './components/AttackDetectionView';
import { EventInspectorDrawer } from './components/EventInspectorDrawer';
import { LiveMonitoringView } from './components/LiveMonitoringView';
import { OverviewView } from './components/OverviewView';
import { ProtectionControlView } from './components/ProtectionControlView';
import { SecurityAnalyticsView } from './components/SecurityAnalyticsView';
import { SecurityTestingLabView } from './components/SecurityTestingLabView';
import { ShopSphereIntegrationView } from './components/ShopSphereIntegrationView';
import { api } from './lib/api';
import type {
  AnalyticsPayload,
  GatewayConfig,
  IntegrationStatusResponse,
  ProtectionMode,
  SecurityEventRecord,
} from './types/security';

type NavKey =
  | 'overview'
  | 'live'
  | 'attacks'
  | 'control'
  | 'analytics'
  | 'integration'
  | 'lab';

const NAV_ITEMS: Array<{ key: NavKey; label: string; icon: typeof LayoutDashboard }> = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'live', label: 'Live Monitoring', icon: Activity },
  { key: 'attacks', label: 'Attack Detection', icon: ShieldAlert },
  { key: 'control', label: 'Protection Control', icon: Sliders },
  { key: 'analytics', label: 'Security Analytics', icon: BarChart3 },
  { key: 'integration', label: 'ShopSphere Bridge', icon: Link2 },
  { key: 'lab', label: 'Security Testing Lab', icon: FlaskConical },
];

export default function App() {
  const [activeNav, setActiveNav] = useState<NavKey>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [config, setConfig] = useState<GatewayConfig | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [events, setEvents] = useState<SecurityEventRecord[]>([]);
  const [integrationStatus, setIntegrationStatus] = useState<IntegrationStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);

  // Live monitoring filters
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [decisionFilter, setDecisionFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Forensic event drawer
  const [selectedEvent, setSelectedEvent] = useState<SecurityEventRecord | null>(null);

  const fetchAllData = useCallback(async () => {
    try {
      const [cfg, anl, evs] = await Promise.all([
        api.getConfig(),
        api.getAnalytics(),
        api.getEvents({
          category: categoryFilter,
          decision: decisionFilter,
          search: searchQuery,
          limit: 120,
        }),
      ]);
      setConfig(cfg);
      setAnalytics(anl);
      setEvents(evs.events);
      setGlobalError(null);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Unable to reach AutoShield backend.');
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, decisionFilter, searchQuery]);

  const fetchIntegrationStatus = useCallback(async () => {
    try {
      const status = await api.getIntegrationStatus();
      setIntegrationStatus(status);
    } catch {
      // Handled gracefully
    }
  }, []);

  useEffect(() => {
    void fetchAllData();
  }, [fetchAllData]);

  useEffect(() => {
    if (activeNav === 'integration') {
      void fetchIntegrationStatus();
    }
  }, [activeNav, fetchIntegrationStatus]);

  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      void fetchAllData();
    }, 4000);
    return () => clearInterval(interval);
  }, [autoRefresh, fetchAllData]);

  const handleUpdateConfig = async (patch: Partial<GatewayConfig>) => {
    setSavingConfig(true);
    try {
      const updated = await api.updateConfig(patch);
      setConfig(updated);
      await fetchAllData();
    } finally {
      setSavingConfig(false);
    }
  };

  const handleModeChange = async (mode: ProtectionMode) => {
    await handleUpdateConfig({ protectionMode: mode, autoshieldEnabled: true });
  };

  const handleResetTelemetry = async (reseedBaseline: boolean) => {
    await api.resetEvents(reseedBaseline);
    await fetchAllData();
    if (activeNav === 'integration') {
      await fetchIntegrationStatus();
    }
  };

  const currentNavLabel = NAV_ITEMS.find((i) => i.key === activeNav)?.label ?? 'Overview';
  const isProtected = Boolean(config?.autoshieldEnabled && config?.protectionMode === 'protected');

  const navigate = (key: string) => {
    setActiveNav(key as NavKey);
    setMobileMenuOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-[#090D16] text-slate-100">
      {/* Desktop Sidebar (252px) */}
      <aside className="hidden w-[252px] shrink-0 flex-col border-r border-slate-800/90 bg-[#0C121E] lg:flex">
        <div className="flex h-14 items-center gap-2.5 border-b border-slate-800/90 px-5">
          <Shield className="h-5 w-5 text-blue-500 shrink-0" />
          <span className="font-display text-base font-semibold tracking-tight text-slate-50 whitespace-nowrap">
            AutoShield AI
          </span>
        </div>

        <nav aria-label="Security Operations Navigation" className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
            const active = activeNav === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => navigate(key)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#162032] text-slate-50'
                    : 'text-slate-400 hover:bg-[#121B2B] hover:text-slate-200'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${active ? 'text-blue-400' : 'text-slate-500'}`}
                />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800/90 p-4 text-xs">
          <div className="text-slate-500">Protected Target</div>
          <div className="mt-0.5 font-medium text-slate-200">ShopSphere Automation</div>
          <div className="mt-2 flex items-center justify-between text-[11px]">
            <span className="text-slate-500">Gateway Mode</span>
            <span
              className={
                !config
                  ? 'text-slate-400'
                  : isProtected
                    ? 'text-emerald-400 font-medium'
                    : 'text-amber-400 font-medium'
              }
            >
              {!config
                ? 'Checking…'
                : !config.autoshieldEnabled
                  ? 'Disabled'
                  : isProtected
                    ? 'Protected'
                    : 'Vulnerable'}
            </span>
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-950/75"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-64 flex-col border-r border-slate-800 bg-[#0C121E]">
            <div className="flex h-14 items-center justify-between border-b border-slate-800 px-4">
              <div className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-blue-500" />
                <span className="font-display text-base font-semibold text-slate-50">
                  AutoShield AI
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav aria-label="Mobile Navigation" className="flex-1 space-y-1 p-3">
              {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
                const active = activeNav === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => navigate(key)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-medium ${
                      active
                        ? 'bg-[#162032] text-slate-50'
                        : 'text-slate-400 hover:bg-[#121B2B] hover:text-slate-200'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${active ? 'text-blue-400' : 'text-slate-500'}`}
                    />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract: Breadcrumb on left, 1 primary action on right */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-800/90 bg-[#090D16]/95 px-4 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 bg-[#0F1623] text-slate-300 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-400 truncate">
              <span className="hidden sm:inline">AutoShield SOC</span>
              <span className="hidden sm:inline text-slate-600" aria-hidden="true">/</span>
              <span className="font-medium text-slate-100 truncate">{currentNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span
              className={`hidden text-xs font-medium sm:inline whitespace-nowrap ${
                !config ? 'text-slate-400' : isProtected ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {!config
                ? 'Syncing…'
                : !config.autoshieldEnabled
                  ? 'Protection Disabled'
                  : isProtected
                    ? 'Protected Mode'
                    : 'Vulnerable Mode'}
            </span>
            <button
              type="button"
              onClick={() => navigate(activeNav === 'lab' ? 'overview' : 'lab')}
              className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0"
            >
              {activeNav === 'lab' ? 'View Overview' : 'Run Security Test'}
            </button>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {globalError && (
            <div
              role="alert"
              className="mb-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300"
            >
              {globalError}
            </div>
          )}

          {activeNav === 'overview' && (
            <OverviewView
              analytics={analytics}
              events={events}
              config={config}
              loading={loading}
              onSelectEvent={setSelectedEvent}
              onNavigate={navigate}
            />
          )}

          {activeNav === 'live' && (
            <LiveMonitoringView
              events={events}
              autoRefresh={autoRefresh}
              onToggleAutoRefresh={() => setAutoRefresh((v) => !v)}
              onRefreshNow={() => void fetchAllData()}
              categoryFilter={categoryFilter}
              onCategoryFilterChange={setCategoryFilter}
              decisionFilter={decisionFilter}
              onDecisionFilterChange={setDecisionFilter}
              searchQuery={searchQuery}
              onSearchQueryChange={setSearchQuery}
              onSelectEvent={setSelectedEvent}
            />
          )}

          {activeNav === 'attacks' && (
            <AttackDetectionView
              events={events}
              onSelectEvent={setSelectedEvent}
              onNavigateToLab={() => navigate('lab')}
            />
          )}

          {activeNav === 'control' && (
            <ProtectionControlView
              config={config}
              saving={savingConfig}
              onUpdateConfig={handleUpdateConfig}
              onResetTelemetry={handleResetTelemetry}
            />
          )}

          {activeNav === 'analytics' && (
            <SecurityAnalyticsView
              analytics={analytics}
              onSelectEvent={setSelectedEvent}
            />
          )}

          {activeNav === 'integration' && (
            <ShopSphereIntegrationView
              status={integrationStatus}
              config={config}
              onRefreshStatus={fetchIntegrationStatus}
              onSaveUrls={handleUpdateConfig}
            />
          )}

          {activeNav === 'lab' && (
            <SecurityTestingLabView
              config={config}
              onModeChange={handleModeChange}
              onAfterTest={fetchAllData}
              onSelectEvent={setSelectedEvent}
            />
          )}
        </main>
      </div>

      {/* Forensic Event Inspector Drawer */}
      <EventInspectorDrawer
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
      />
    </div>
  );
}
