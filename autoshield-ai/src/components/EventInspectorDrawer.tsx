import { CheckCircle2, ShieldAlert, X, AlertTriangle } from 'lucide-react';
import {
  formatCategory,
  formatDecision,
  formatFullTimestamp,
  formatSeverity,
} from '../lib/api';
import type { SecurityEventRecord } from '../types/security';

interface EventInspectorDrawerProps {
  event: SecurityEventRecord | null;
  onClose: () => void;
}

export function EventInspectorDrawer({ event, onClose }: EventInspectorDrawerProps) {
  if (!event) return null;

  const decision = formatDecision(event.decision);
  const severity = formatSeverity(event.severity);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/70 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Security event inspection ${event.id}`}
    >
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <aside className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-slate-800 bg-[#0D1320] text-slate-100 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 px-6 py-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="font-mono text-slate-300">{event.id}</span>
              <span aria-hidden="true">·</span>
              <span>{formatFullTimestamp(event.timestamp)}</span>
              <span aria-hidden="true">·</span>
              <span>{event.isSimulated ? 'Simulated Lab Event' : 'Live Gateway Event'}</span>
            </div>
            <h2 className="mt-1.5 text-lg font-semibold text-slate-50">
              {formatCategory(event.threatCategory)} — {event.attackSubtype.replaceAll('_', ' ')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close event inspector"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-[#131C2E] text-slate-400 transition-colors hover:border-slate-700 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Core Verdict Grid */}
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-800 bg-slate-800 sm:grid-cols-4">
            <div className="bg-[#0F1623] p-3.5">
              <div className="text-xs text-slate-400">Decision</div>
              <div className={`mt-1 text-sm font-semibold ${decision.colorClass}`}>
                {decision.label}
              </div>
            </div>
            <div className="bg-[#0F1623] p-3.5">
              <div className="text-xs text-slate-400">Risk Score</div>
              <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-slate-100">
                {event.riskScore} / 100
              </div>
            </div>
            <div className="bg-[#0F1623] p-3.5">
              <div className="text-xs text-slate-400">Severity</div>
              <div className={`mt-1 text-sm font-semibold ${severity.colorClass}`}>
                {severity.label}
              </div>
            </div>
            <div className="bg-[#0F1623] p-3.5">
              <div className="text-xs text-slate-400">Gateway Mode</div>
              <div className="mt-1 text-sm font-medium text-slate-200">
                {event.modeAtTime === 'protected' ? 'Protected' : 'Vulnerable'}
              </div>
            </div>
          </div>

          {/* Executive Summary */}
          <div>
            <h3 className="text-xs font-medium text-slate-400">Detection Summary</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-200">{event.summary}</p>
          </div>

          {/* Request Metadata */}
          <div className="border-t border-slate-800/80 pt-5">
            <h3 className="text-xs font-medium text-slate-400">Request Context</h3>
            <dl className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-slate-500">Target Endpoint</dt>
                <dd className="mt-0.5 font-mono text-slate-200">
                  {event.httpMethod} {event.targetEndpoint}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Origin / Source</dt>
                <dd className="mt-0.5 text-slate-200">
                  {event.sourceLabel} <span className="font-mono text-slate-400">({event.sourceIp})</span>
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Request ID</dt>
                <dd className="mt-0.5 font-mono text-slate-200">{event.requestId}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Idempotency Nonce / Latency</dt>
                <dd className="mt-0.5 font-mono tabular-nums text-slate-200">
                  {event.nonce ?? 'N/A'} · {event.latencyMs}ms
                </dd>
              </div>
            </dl>
          </div>

          {/* Deterministic Explainability Factors */}
          <div className="border-t border-slate-800/80 pt-5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-medium text-slate-400">
                Deterministic Rule Evaluation ({event.explainability.length})
              </h3>
              <span className="text-xs text-slate-500">Explainable rule weights</span>
            </div>
            <div className="mt-3 divide-y divide-slate-800/70 rounded-lg border border-slate-800 bg-[#0F1623]">
              {event.explainability.map((factor, idx) => (
                <div key={`${factor.ruleId}-${idx}`} className="flex items-start gap-3 p-3.5">
                  <div className="mt-0.5 shrink-0">
                    {factor.status === 'pass' ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : factor.status === 'warn' ? (
                      <AlertTriangle className="h-4 w-4 text-amber-400" />
                    ) : (
                      <ShieldAlert className="h-4 w-4 text-red-400" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-100">
                        <span className="mr-2 font-mono text-xs text-slate-400">{factor.ruleId}</span>
                        {factor.label}
                      </span>
                      <span
                        className={`font-mono text-xs tabular-nums ${
                          factor.points > 0 ? 'text-red-400' : 'text-emerald-400'
                        }`}
                      >
                        {factor.points > 0 ? `+${factor.points} risk` : '0 risk'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">{factor.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Optional Gemini AI Semantic Analysis */}
          {event.aiAnalysis && (
            <div className="border-t border-slate-800/80 pt-5">
              <h3 className="text-xs font-medium text-slate-400">Gemini AI Semantic Analysis</h3>
              <div className="mt-2.5 rounded-lg border border-slate-800 bg-[#0F1623] p-4 text-xs">
                {event.aiAnalysis.used ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-slate-300">
                      <span className="font-mono text-blue-400">{event.aiAnalysis.model}</span>
                      <span aria-hidden="true">·</span>
                      <span>Verdict: {event.aiAnalysis.verdict}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Confidence {Math.round((event.aiAnalysis.confidence ?? 0) * 100)}%
                      </span>
                      {event.aiAnalysis.latencyMs !== undefined && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{event.aiAnalysis.latencyMs}ms</span>
                        </>
                      )}
                    </div>
                    <p className="leading-relaxed text-slate-300">{event.aiAnalysis.reasoning}</p>
                    <p className="text-slate-400">
                      Recommended Action: {event.aiAnalysis.recommendedAction}
                    </p>
                  </div>
                ) : (
                  <p className="text-slate-400">
                    {event.aiAnalysis.error ?? 'AI semantic scoring was skipped for this request.'}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Downstream ShopSphere Outcome */}
          {event.downstreamResult && (
            <div className="border-t border-slate-800/80 pt-5">
              <h3 className="text-xs font-medium text-slate-400">ShopSphere Downstream Outcome</h3>
              <div className="mt-2.5 rounded-lg border border-slate-800 bg-[#0F1623] p-4">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-100">
                    {event.downstreamResult.outcomeLabel}
                  </span>
                  <span className="font-mono tabular-nums text-slate-400">
                    HTTP {event.downstreamResult.statusCode} ·{' '}
                    {event.downstreamResult.reachedShopSphere ? 'Reached Receiver' : 'Stopped at Gateway'}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  {event.downstreamResult.detail}
                </p>
              </div>
            </div>
          )}

          {/* Sanitized Payload Preview */}
          <div className="border-t border-slate-800/80 pt-5">
            <h3 className="text-xs font-medium text-slate-400">Sanitized Payload Preview</h3>
            <pre className="mt-2.5 overflow-x-auto rounded-lg border border-slate-800 bg-[#080C14] p-3.5 font-mono text-xs leading-relaxed text-slate-300">
              {event.payloadPreview || '(empty payload)'}
            </pre>
          </div>
        </div>
      </aside>
    </div>
  );
}
