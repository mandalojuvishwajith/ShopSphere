import { RefreshCw, Search } from 'lucide-react';
import {
  formatCategory,
  formatDecision,
  formatSeverity,
  formatTimestamp,
} from '../lib/api';
import type { SecurityEventRecord } from '../types/security';

interface LiveMonitoringViewProps {
  events: SecurityEventRecord[];
  autoRefresh: boolean;
  onToggleAutoRefresh: () => void;
  onRefreshNow: () => void;
  categoryFilter: string;
  onCategoryFilterChange: (value: string) => void;
  decisionFilter: string;
  onDecisionFilterChange: (value: string) => void;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  onSelectEvent: (ev: SecurityEventRecord) => void;
}

export function LiveMonitoringView({
  events,
  autoRefresh,
  onToggleAutoRefresh,
  onRefreshNow,
  categoryFilter,
  onCategoryFilterChange,
  decisionFilter,
  onDecisionFilterChange,
  searchQuery,
  onSearchQueryChange,
  onSelectEvent,
}: LiveMonitoringViewProps) {
  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-50">
            Live Threat Monitoring
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Real-time stream of incoming ShopSphere webhook, API, and AI support requests evaluated by AutoShield.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleAutoRefresh}
            className={`rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              autoRefresh
                ? 'border-blue-500/40 bg-blue-500/10 text-blue-300'
                : 'border-slate-800 bg-[#0F1623] text-slate-400 hover:text-slate-200'
            }`}
          >
            {autoRefresh ? 'Live Polling: On (4s)' : 'Live Polling: Paused'}
          </button>
          <button
            type="button"
            onClick={onRefreshNow}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0F1623] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-[#162032] whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#0F1623] p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Search endpoint, request ID, subtype, or source..."
            aria-label="Search security events"
            className="w-full rounded-lg border border-slate-800 bg-[#090D16] py-2 pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg bg-[#090D16] p-1 border border-slate-800/80">
            {[
              ['all', 'All Vectors'],
              ['webhook_spoofing', 'Webhook'],
              ['replay_attack', 'Replay'],
              ['prompt_injection', 'Prompt AI'],
              ['benign', 'Legitimate'],
            ].map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => onCategoryFilterChange(val)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  categoryFilter === val
                    ? 'bg-[#162032] text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            value={decisionFilter}
            onChange={(e) => onDecisionFilterChange(e.target.value)}
            aria-label="Filter by security decision"
            className="rounded-lg border border-slate-800 bg-[#090D16] px-3 py-2 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
          >
            <option value="all">All Decisions</option>
            <option value="BLOCK">Blocked</option>
            <option value="QUARANTINE">Quarantined</option>
            <option value="BYPASSED_VULNERABLE">Vulnerable Bypass</option>
            <option value="ALLOW">Allowed</option>
          </select>
        </div>
      </div>

      {/* High-Density SOC Event Feed Table */}
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0F1623]">
        <div className="overflow-x-auto">
          {events.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <p className="text-sm font-medium text-slate-300">No matching security events</p>
              <p className="mt-1 text-xs text-slate-500">
                Try clearing active filters or trigger a test request from the Security Testing Lab.
              </p>
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="px-4 py-3 font-medium">Timestamp</th>
                  <th className="px-3 py-3 font-medium">Request / Source</th>
                  <th className="px-3 py-3 font-medium">Classification</th>
                  <th className="px-3 py-3 font-medium">Severity</th>
                  <th className="px-3 py-3 text-right font-medium">Risk Score</th>
                  <th className="px-3 py-3 font-medium">Mode</th>
                  <th className="px-4 py-3 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {events.map((ev) => {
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
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-400 whitespace-nowrap">
                        <div>{formatTimestamp(ev.timestamp)}</div>
                        <div className="text-[11px] text-slate-600">{ev.latencyMs}ms</div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-mono text-slate-200">
                          {ev.httpMethod} {ev.targetEndpoint}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {ev.sourceLabel} · {ev.isSimulated ? 'Simulated' : 'Live'}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-medium text-slate-100">
                          {formatCategory(ev.threatCategory)}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                          {ev.attackSubtype}
                        </div>
                      </td>
                      <td className={`px-3 py-3 font-medium whitespace-nowrap ${sev.colorClass}`}>
                        {sev.label}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-800">
                            <div
                              className={`h-full rounded-full ${
                                ev.riskScore >= 70
                                  ? 'bg-red-500'
                                  : ev.riskScore >= 40
                                    ? 'bg-amber-500'
                                    : 'bg-emerald-500'
                              }`}
                              style={{ width: `${ev.riskScore}%` }}
                            />
                          </div>
                          <span className="w-7 text-right text-slate-200">{ev.riskScore}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-slate-300 whitespace-nowrap">
                        {ev.modeAtTime === 'protected' ? 'Protected' : 'Vulnerable'}
                      </td>
                      <td className={`px-4 py-3 text-right font-medium whitespace-nowrap ${dec.colorClass}`}>
                        {dec.label}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
