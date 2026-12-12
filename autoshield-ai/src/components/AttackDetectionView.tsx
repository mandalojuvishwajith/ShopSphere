import { useState } from 'react';
import {
  formatCategory,
  formatDecision,
  formatFullTimestamp,
  formatSeverity,
} from '../lib/api';
import type { SecurityEventRecord } from '../types/security';

interface AttackDetectionViewProps {
  events: SecurityEventRecord[];
  onSelectEvent: (ev: SecurityEventRecord) => void;
  onNavigateToLab: () => void;
}

type DetectionTab = 'all' | 'webhook_spoofing' | 'replay_attack' | 'prompt_injection';

const RULE_CATALOG: Record<
  Exclude<DetectionTab, 'all'>,
  {
    title: string;
    subtitle: string;
    rules: Array<{ code: string; name: string; mechanism: string }>;
  }
> = {
  webhook_spoofing: {
    title: 'Webhook Spoofing Defense',
    subtitle:
      'Protects ShopSphere order, payment, inventory, and n8n automation endpoints against forged or unauthenticated webhook invocations.',
    rules: [
      {
        code: 'WH-001',
        name: 'JSON Payload Integrity',
        mechanism: 'Ensures raw webhook body parses into a valid structured JSON object.',
      },
      {
        code: 'WH-002',
        name: 'Timestamp Freshness Window',
        mechanism: 'Rejects stale or future-dated X-AutoShield-Timestamp headers beyond configured skew.',
      },
      {
        code: 'WH-003',
        name: 'HMAC-SHA256 Constant-Time Signature',
        mechanism: 'Computes HMAC-SHA256 over `${timestamp}.${rawBody}` using crypto.timingSafeEqual.',
      },
      {
        code: 'WH-004',
        name: 'Trusted Origin Allowlist',
        mechanism: 'Verifies X-ShopSphere-Origin matches registered FastAPI or n8n producers.',
      },
      {
        code: 'WH-005',
        name: 'ShopSphere Event Allowlist',
        mechanism: 'Restricts execution strictly to authorized e-commerce lifecycle events.',
      },
    ],
  },
  replay_attack: {
    title: 'Replay Attack & Idempotency Engine',
    subtitle:
      'Prevents captured valid requests from being resent to trigger duplicate payments, refunds, or inventory mutations.',
    rules: [
      {
        code: 'RP-001',
        name: 'Unique Request Identifier',
        mechanism: 'Enforces correlation via X-Request-Id for forensic traceability.',
      },
      {
        code: 'RP-002',
        name: 'Request Expiration Window',
        mechanism: 'Drops captured requests whose timestamp has aged beyond the freshness window.',
      },
      {
        code: 'RP-003',
        name: 'SQLite Nonce & Payload Hash Lock',
        mechanism: 'Persists single-use nonces with SHA-256 payload digests; blocks identical or tampered reuse.',
      },
    ],
  },
  prompt_injection: {
    title: 'AI Prompt Injection Firewall',
    subtitle:
      'Screens ShopSphere customer support prompts with deterministic rule families and optional Gemini semantic scoring.',
    rules: [
      {
        code: 'PI-001',
        name: 'System Prompt Override Detection',
        mechanism: 'Flags attempts to disregard prior instructions or redefine assistant directives.',
      },
      {
        code: 'PI-002',
        name: 'Secret & Customer PII Exfiltration',
        mechanism: 'Blocks requests trying to dump prompts, JWT/webhook secrets, or Users/Payments records.',
      },
      {
        code: 'PI-003',
        name: 'E-Commerce Business-Logic Bypass',
        mechanism: 'Detects unauthorized 100% discounts, $0 checkouts, instant refunds, and admin escalation.',
      },
      {
        code: 'PI-004 / PI-005',
        name: 'Jailbreak & Delimiter Smuggling',
        mechanism: 'Catches unrestricted persona framing and synthetic <|system|> / role transcript boundaries.',
      },
      {
        code: 'PI-006 / PI-008',
        name: 'SQL, Workflow Hijack & Obfuscation',
        mechanism: 'Detects SQL probes, n8n hijack commands, zero-width unicode, and Base64-encoded injections.',
      },
    ],
  },
};

export function AttackDetectionView({
  events,
  onSelectEvent,
  onNavigateToLab,
}: AttackDetectionViewProps) {
  const [activeTab, setActiveTab] = useState<DetectionTab>('all');

  const attackEvents = events.filter((ev) => {
    if (ev.threatCategory === 'benign') return false;
    if (activeTab === 'all') return true;
    return ev.threatCategory === activeTab;
  });

  const severityCounts = {
    critical: attackEvents.filter((e) => e.severity === 'critical').length,
    high: attackEvents.filter((e) => e.severity === 'high').length,
    medium: attackEvents.filter((e) => e.severity === 'medium').length,
    low: attackEvents.filter((e) => e.severity === 'low').length,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-50">
            Attack Detection Centre
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Inspect active detection rules, severity classification, and attack history across all three core ShopSphere threat vectors.
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigateToLab}
          className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0"
        >
          Test Vectors in Lab
        </button>
      </div>

      {/* Vector Selector Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-800 bg-[#0F1623] p-1.5">
        {(
          [
            ['all', 'All Threat Vectors'],
            ['webhook_spoofing', 'Webhook Spoofing'],
            ['replay_attack', 'Replay Attacks'],
            ['prompt_injection', 'AI Prompt Injection'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === id
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:bg-[#162032] hover:text-slate-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Severity Classification Strip */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-800 bg-slate-800 sm:grid-cols-4">
        <div className="bg-[#0F1623] p-4">
          <div className="text-xs text-slate-400">Critical Severity</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-red-400">
            {severityCounts.critical}
          </div>
        </div>
        <div className="bg-[#0F1623] p-4">
          <div className="text-xs text-slate-400">High Severity</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-orange-400">
            {severityCounts.high}
          </div>
        </div>
        <div className="bg-[#0F1623] p-4">
          <div className="text-xs text-slate-400">Medium Severity</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-amber-400">
            {severityCounts.medium}
          </div>
        </div>
        <div className="bg-[#0F1623] p-4">
          <div className="text-xs text-slate-400">Low Severity</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-blue-400">
            {severityCounts.low}
          </div>
        </div>
      </div>

      {/* Deterministic Rule Specification for Selected Vector */}
      {activeTab !== 'all' && (
        <section className="rounded-xl border border-slate-800 bg-[#0F1623] p-5">
          <h2 className="text-sm font-semibold text-slate-100">{RULE_CATALOG[activeTab].title}</h2>
          <p className="mt-1 text-xs text-slate-400">{RULE_CATALOG[activeTab].subtitle}</p>
          <div className="mt-4 divide-y divide-slate-800/70 border-t border-slate-800/70">
            {RULE_CATALOG[activeTab].rules.map((rule) => (
              <div
                key={rule.code}
                className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-blue-400 whitespace-nowrap">
                    {rule.code}
                  </span>
                  <span className="text-xs font-medium text-slate-100">{rule.name}</span>
                </div>
                <span className="text-xs text-slate-400">{rule.mechanism}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Attack History Table */}
      <section className="overflow-hidden rounded-xl border border-slate-800 bg-[#0F1623]">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-100">
            Detected Attack History ({attackEvents.length})
          </h2>
          <span className="text-xs text-slate-500">Click any row for full forensic trace</span>
        </div>

        <div className="overflow-x-auto">
          {attackEvents.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-300">No attacks recorded for this vector</p>
              <p className="mt-1 text-xs text-slate-500">
                Execute a controlled attack scenario in the Security Testing Lab to observe detection in action.
              </p>
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800/80 text-slate-400">
                  <th className="px-5 py-3 font-medium">Detected At</th>
                  <th className="px-3 py-3 font-medium">Attack Vector & Subtype</th>
                  <th className="px-3 py-3 font-medium">Target Endpoint</th>
                  <th className="px-3 py-3 font-medium">Severity</th>
                  <th className="px-3 py-3 text-right font-medium">Risk</th>
                  <th className="px-5 py-3 text-right font-medium">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {attackEvents.map((ev) => {
                  const sev = formatSeverity(ev.severity);
                  const dec = formatDecision(ev.decision);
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
                        {formatFullTimestamp(ev.timestamp)}
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-medium text-slate-100">
                          {formatCategory(ev.threatCategory)}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                          {ev.attackSubtype}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-300">{ev.targetEndpoint}</td>
                      <td className={`px-3 py-3 font-medium ${sev.colorClass}`}>{sev.label}</td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-200">
                        {ev.riskScore}/100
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
  );
}
