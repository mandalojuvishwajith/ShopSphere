import { ArrowRight, ShieldCheck, ShieldOff, AlertTriangle } from 'lucide-react';
import {
  formatCategory,
  formatDecision,
  formatSeverity,
  formatTimestamp,
} from '../lib/api';
import type {
  AnalyticsPayload,
  GatewayConfig,
  SecurityEventRecord,
} from '../types/security';

interface OverviewViewProps {
  analytics: AnalyticsPayload | null;
  events: SecurityEventRecord[];
  config: GatewayConfig | null;
  loading: boolean;
  onSelectEvent: (ev: SecurityEventRecord) => void;
  onNavigate: (tab: string) => void;
}

export function OverviewView({
  analytics,
  events,
  config,
  loading,
  onSelectEvent,
  onNavigate,
}: OverviewViewProps) {
  const metrics = analytics?.metrics;
  const isProtected = Boolean(config?.autoshieldEnabled && config?.protectionMode === 'protected');

  return (
    <div className="space-y-8">
      {/* Protection Posture Strip */}
      <section className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-[#0F1623] p-5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3.5">
          <div
            className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${
              !config
                ? 'border-slate-700 bg-slate-800/50 text-slate-400'
                : isProtected
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-400'
            }`}
          >
            {!config || isProtected ? (
              <ShieldCheck className="h-5 w-5" />
            ) : config.autoshieldEnabled ? (
              <AlertTriangle className="h-5 w-5" />
            ) : (
              <ShieldOff className="h-5 w-5" />
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span>Current Protection Status</span>
              <span aria-hidden="true">·</span>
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
                  ? 'Checking gateway…'
                  : !config.autoshieldEnabled
                    ? 'AutoShield Disabled'
                    : isProtected
                      ? 'Protected Mode Active'
                      : 'Vulnerable Mode (Controlled Testing)'}
              </span>
            </div>
            <h1 className="mt-1 text-xl font-semibold tracking-tight text-slate-50">
              ShopSphere Security Gateway Operations
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              {!config || isProtected
                ? 'Enforcing HMAC-SHA256 webhook verification, SQLite replay nonce tracking, and AI prompt injection screening before requests reach ShopSphere.'
                : 'Enforcement is paused for controlled local testing. Incoming attack probes are logged and allowed through to demonstrate security exposure.'}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('control')}
            className="rounded-lg border border-slate-700 bg-[#162032] px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            Configure Mode
          </button>
          <button
            type="button"
            onClick={() => onNavigate('lab')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0"
          >
            <span>Open Testing Lab</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      {/* Primary KPI Grid — Flat single elevation with hairline dividers */}
      <section aria-label="Key security metrics">
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-800 bg-slate-800 lg:grid-cols-5">
          <div className="bg-[#0F1623] p-5">
            <div className="text-xs font-medium text-slate-400">Total Monitored</div>
            <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-50">
              {loading ? '—' : metrics?.totalRequests ?? 0}
            </div>
            <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
              {metrics?.legitimateAllowed ?? 0} legitimate allowed
            </div>
          </div>

          <div className="bg-[#0F1623] p-5">
            <div className="text-xs font-medium text-slate-400">Threats Detected</div>
            <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-amber-400">
              {loading ? '—' : metrics?.threatsDetected ?? 0}
            </div>
            <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
              {metrics?.bypassedInVulnerableMode ?? 0} vulnerable bypasses
            </div>
          </div>

          <div className="bg-[#0F1623] p-5">
            <div className="text-xs font-medium text-slate-400">Attacks Blocked</div>
            <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-red-400">
              {loading ? '—' : (metrics?.attacksBlocked ?? 0) + (metrics?.attacksQuarantined ?? 0)}
            </div>
            <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
              {metrics?.attacksBlocked ?? 0} blocked · {metrics?.attacksQuarantined ?? 0} quarantined
            </div>
          </div>

          <div className="bg-[#0F1623] p-5">
            <div className="text-xs font-medium text-slate-400">Threat Detection Rate</div>
            <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-blue-400">
              {loading ? '—' : `${metrics?.detectionRate ?? 0}%`}
            </div>
            <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
              {metrics?.blockRate ?? 0}% mitigated in protected runs
            </div>
          </div>

          <div className="col-span-2 bg-[#0F1623] p-5 lg:col-span-1">
            <div className="text-xs font-medium text-slate-400">Active Nonce Cache</div>
            <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-400">
              {loading ? '—' : metrics?.activeNonces ?? 0}
            </div>
            <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
              Avg latency {metrics?.avgLatencyMs ?? 0}ms
            </div>
          </div>
        </div>
      </section>

      {/* Main Split: Recent Security Activity + Defense Vector Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Recent Security Activity Table */}
        <section className="lg:col-span-8 rounded-xl border border-slate-800 bg-[#0F1623]">
          <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Recent Security Activity</h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Real events persisted in SQLite. Select any row to inspect deterministic rule weights.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('live')}
              className="text-xs font-medium text-blue-400 transition-colors hover:text-blue-300 whitespace-nowrap shrink-0"
            >
              View All Events
            </button>
          </div>

          <div className="overflow-x-auto">
            {events.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-sm font-medium text-slate-300">No security events recorded yet</p>
                <p className="mt-1 text-xs text-slate-500">
                  Run controlled tests in the Security Testing Lab or send signed requests to the AutoShield gateway.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('lab')}
                  className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500"
                >
                  Open Security Testing Lab
                </button>
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800/80 text-slate-400">
                    <th className="px-5 py-3 font-medium">Time</th>
                    <th className="px-3 py-3 font-medium">Vector & Endpoint</th>
                    <th className="px-3 py-3 font-medium">Mode</th>
                    <th className="px-3 py-3 text-right font-medium">Risk</th>
                    <th className="px-5 py-3 text-right font-medium">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {events.slice(0, 8).map((ev) => {
                    const dec = formatDecision(ev.decision);
                    const sev = formatSeverity(ev.severity);
                    return (
                      <tr
                        key={ev.id}
                        onClick={() => onSelectEvent(ev)}
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectEvent(ev);
                          }
                        }}
                        className="cursor-pointer transition-colors hover:bg-[#162032] focus-visible:bg-[#162032] focus-visible:outline-none"
                      >
                        <td className="px-5 py-3 font-mono tabular-nums text-slate-400 whitespace-nowrap">
                          {formatTimestamp(ev.timestamp)}
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-medium text-slate-100">
                            {formatCategory(ev.threatCategory)}
                            {ev.isSimulated && (
                              <span className="ml-2 text-[11px] font-normal text-slate-500">
                                · Simulated Test
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] text-slate-500 truncate max-w-[300px]">
                            {ev.targetEndpoint}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-slate-300 whitespace-nowrap">
                          {ev.modeAtTime === 'protected' ? 'Protected' : 'Vulnerable'}
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <span className={sev.colorClass}>{ev.riskScore}</span>
                          <span className="text-slate-600">/100</span>
                        </td>
                        <td className={`px-5 py-3 text-right font-medium whitespace-nowrap ${dec.colorClass}`}>
                          {dec.label}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Right Column: Three Core Threat Vectors + Architecture Pipeline */}
        <div className="space-y-6 lg:col-span-4">
          <section className="rounded-xl border border-slate-800 bg-[#0F1623] p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-100">Core Protection Engines</h2>
              <button
                type="button"
                onClick={() => onNavigate('attacks')}
                className="text-xs text-blue-400 hover:text-blue-300"
              >
                Inspect
              </button>
            </div>
            <div className="mt-4 divide-y divide-slate-800/70">
              {[
                {
                  key: 'webhook_spoofing' as const,
                  title: 'Webhook Spoofing',
                  mechanism: 'HMAC-SHA256 · Timestamp · Origin Allowlist',
                },
                {
                  key: 'replay_attack' as const,
                  title: 'Replay Attacks',
                  mechanism: 'Request ID · SQLite Nonce Cache · Idempotency',
                },
                {
                  key: 'prompt_injection' as const,
                  title: 'AI Prompt Injection',
                  mechanism: '9 Rule Families · Obfuscation · Gemini Assist',
                },
              ].map((item) => {
                const row = analytics?.categoryBreakdown.find((c) => c.category === item.key);
                return (
                  <div key={item.key} className="py-3.5 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-100">{item.title}</span>
                      <span className="font-mono text-xs tabular-nums text-slate-300">
                        {row?.total ?? 0} detected
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-xs text-slate-400">
                      <span>{item.mechanism}</span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2 text-xs tabular-nums">
                      <span className="text-emerald-400">{row?.blocked ?? 0} mitigated</span>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span className="text-orange-400">{row?.bypassed ?? 0} vulnerable bypass</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="rounded-xl border border-slate-800 bg-[#0F1623] p-5">
            <h2 className="text-sm font-semibold text-slate-100">Gateway Inspection Pipeline</h2>
            <p className="mt-1 text-xs text-slate-400">
              Every ShopSphere automation request traverses five deterministic stages.
            </p>
            <ol className="mt-4 space-y-2.5 text-xs">
              {[
                ['01', 'ShopSphere REST / n8n Webhook Ingress'],
                ['02', 'AutoShield Security Gateway'],
                ['03', 'HMAC · Nonce Replay · Prompt Injection Engines'],
                ['04', 'Risk Scoring & Severity Classification'],
                ['05', 'Policy Enforcement (Allow / Block / Quarantine)'],
              ].map(([num, label]) => (
                <li
                  key={num}
                  className="flex items-center gap-3 border-b border-slate-800/60 pb-2.5 last:border-none last:pb-0"
                >
                  <span className="font-mono text-slate-500">{num}</span>
                  <span className="text-slate-200">{label}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
