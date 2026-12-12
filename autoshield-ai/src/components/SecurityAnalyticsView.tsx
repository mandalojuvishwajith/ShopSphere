import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  formatCategory,
  formatDecision,
  formatFullTimestamp,
  formatSeverity,
} from '../lib/api';
import type { AnalyticsPayload, SecurityEventRecord } from '../types/security';

interface SecurityAnalyticsViewProps {
  analytics: AnalyticsPayload | null;
  onSelectEvent: (ev: SecurityEventRecord) => void;
}

export function SecurityAnalyticsView({
  analytics,
  onSelectEvent,
}: SecurityAnalyticsViewProps) {
  if (!analytics) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#0F1623] p-8 text-center text-sm text-slate-400">
        Loading SQLite security analytics…
      </div>
    );
  }

  const { metrics, timeline, categoryBreakdown, recentHighRisk } = analytics;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-50">
          Security Analytics
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Real-time aggregations computed directly from AutoShield SQLite security events, risk scores, and enforcement decisions.
        </p>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-800 bg-slate-800 lg:grid-cols-4">
        <div className="bg-[#0F1623] p-4">
          <div className="text-xs text-slate-400">Mean Risk Score</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-slate-100">
            {metrics.avgRiskScore} <span className="text-xs font-normal text-slate-500">/ 100</span>
          </div>
        </div>
        <div className="bg-[#0F1623] p-4">
          <div className="text-xs text-slate-400">Mitigation Effectiveness</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-emerald-400">
            {metrics.blockRate}%
          </div>
        </div>
        <div className="bg-[#0F1623] p-4">
          <div className="text-xs text-slate-400">Vulnerable Mode Bypasses</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-orange-400">
            {metrics.bypassedInVulnerableMode}
          </div>
        </div>
        <div className="bg-[#0F1623] p-4">
          <div className="text-xs text-slate-400">Mean Gateway Latency</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-blue-400">
            {metrics.avgLatencyMs}ms
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Blocked vs Allowed vs Vulnerable Bypass */}
        <section className="rounded-xl border border-slate-800 bg-[#0F1623] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Blocked vs. Allowed Requests
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Enforcement outcomes grouped chronologically across gateway traffic.
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-400">
              <span className="text-emerald-400">Allowed</span>
              <span className="text-red-400">Blocked</span>
              <span className="text-orange-400">Bypassed</span>
            </div>
          </div>

          <div className="h-64 w-full">
            {timeline.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                Run tests in Security Testing Lab to populate enforcement trends.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={timeline} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                  <XAxis
                    dataKey="bucket"
                    tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                    axisLine={{ stroke: '#1E293B' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0D1320',
                      borderColor: '#1E293B',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#F8FAFC',
                    }}
                  />
                  <Bar dataKey="allowed" name="Allowed" stackId="a" fill="#10B981" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="blocked" name="Blocked" stackId="a" fill="#EF4444" />
                  <Bar dataKey="quarantined" name="Quarantined" stackId="a" fill="#F59E0B" />
                  <Bar dataKey="bypassed" name="Vulnerable Bypass" stackId="a" fill="#FB923C" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* Risk Score Trend */}
        <section className="rounded-xl border border-slate-800 bg-[#0F1623] p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-100">Average Risk Score Trend</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Mean deterministic + AI-assisted risk score (0–100) across request windows.
            </p>
          </div>

          <div className="h-64 w-full">
            {timeline.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                No risk timeline data available yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={timeline} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="riskFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                  <XAxis
                    dataKey="bucket"
                    tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                    axisLine={{ stroke: '#1E293B' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0D1320',
                      borderColor: '#1E293B',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#F8FAFC',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="avgRisk"
                    name="Avg Risk Score"
                    stroke="#3B82F6"
                    strokeWidth={2}
                    fill="url(#riskFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>
      </div>

      {/* Threat Distribution by Vector + High-Risk Detection History */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0F1623] p-5">
          <h2 className="text-sm font-semibold text-slate-100">Threat Vector Distribution</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Breakdown of monitored ShopSphere traffic by security classification.
          </p>
          <div className="mt-4 divide-y divide-slate-800/70">
            {categoryBreakdown.map((item) => {
              const pct =
                metrics.totalRequests > 0
                  ? Math.round((item.total / metrics.totalRequests) * 100)
                  : 0;
              return (
                <div key={item.category} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200">{item.label}</span>
                    <span className="font-mono tabular-nums text-slate-300">
                      {item.total} ({pct}%)
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full rounded-full ${
                        item.category === 'benign' ? 'bg-emerald-500' : 'bg-blue-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                    <span>Avg risk {item.avgRisk}/100</span>
                    <span>
                      {item.blocked} blocked · {item.bypassed} bypassed
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-7 overflow-hidden rounded-xl border border-slate-800 bg-[#0F1623]">
          <div className="border-b border-slate-800 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-100">High-Risk Detection History</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Latest events scoring 45+ risk points across Protected and Vulnerable Mode runs.
            </p>
          </div>
          <div className="overflow-x-auto">
            {recentHighRisk.length === 0 ? (
              <div className="px-6 py-10 text-center text-xs text-slate-500">
                No high-risk detections logged yet.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800/80 text-slate-400">
                    <th className="px-5 py-3 font-medium">Time</th>
                    <th className="px-3 py-3 font-medium">Category</th>
                    <th className="px-3 py-3 font-medium">Severity</th>
                    <th className="px-3 py-3 text-right font-medium">Risk</th>
                    <th className="px-5 py-3 text-right font-medium">Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {recentHighRisk.map((ev) => {
                    const sev = formatSeverity(ev.severity);
                    const dec = formatDecision(ev.decision);
                    return (
                      <tr
                        key={ev.id}
                        onClick={() => onSelectEvent(ev)}
                        className="cursor-pointer transition-colors hover:bg-[#162032]"
                      >
                        <td className="px-5 py-3 font-mono tabular-nums text-slate-400 whitespace-nowrap">
                          {formatFullTimestamp(ev.timestamp)}
                        </td>
                        <td className="px-3 py-3 font-medium text-slate-200">
                          {formatCategory(ev.threatCategory)}
                        </td>
                        <td className={`px-3 py-3 font-medium ${sev.colorClass}`}>{sev.label}</td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-200">
                          {ev.riskScore}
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
      </div>
    </div>
  );
}
