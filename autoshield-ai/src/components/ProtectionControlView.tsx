import { useEffect, useState } from 'react';
import { AlertTriangle, RotateCcw, Save, ShieldCheck, ShieldOff } from 'lucide-react';
import type { GatewayConfig, ProtectionMode } from '../types/security';

interface ProtectionControlViewProps {
  config: GatewayConfig | null;
  saving: boolean;
  onUpdateConfig: (patch: Partial<GatewayConfig>) => Promise<void>;
  onResetTelemetry: (reseedBaseline: boolean) => Promise<void>;
}

export function ProtectionControlView({
  config,
  saving,
  onUpdateConfig,
  onResetTelemetry,
}: ProtectionControlViewProps) {
  const [blockThreshold, setBlockThreshold] = useState(config?.blockThreshold ?? 70);
  const [quarantineThreshold, setQuarantineThreshold] = useState(config?.quarantineThreshold ?? 45);
  const [timestampTol, setTimestampTol] = useState(config?.webhookTimestampToleranceSec ?? 300);
  const [nonceTtl, setNonceTtl] = useState(config?.nonceTtlSec ?? 600);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [resetBusy, setResetBusy] = useState(false);

  useEffect(() => {
    if (!config) return;
    setBlockThreshold(config.blockThreshold);
    setQuarantineThreshold(config.quarantineThreshold);
    setTimestampTol(config.webhookTimestampToleranceSec);
    setNonceTtl(config.nonceTtlSec);
  }, [config]);

  if (!config) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#0F1623] p-8 text-center text-sm text-slate-400">
        Loading protection policy configuration…
      </div>
    );
  }

  const handleModeSwitch = async (mode: ProtectionMode) => {
    setFeedback(null);
    await onUpdateConfig({ protectionMode: mode });
    setFeedback(
      mode === 'protected'
        ? 'Switched to Protected Mode — AutoShield is actively blocking malicious requests.'
        : 'Switched to Vulnerable Mode — controlled sandbox testing will demonstrate unmitigated exposure.',
    );
  };

  const handleSaveThresholds = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    await onUpdateConfig({
      blockThreshold,
      quarantineThreshold,
      webhookTimestampToleranceSec: timestampTol,
      nonceTtlSec: nonceTtl,
    });
    setFeedback('Security thresholds saved to SQLite gateway policy.');
  };

  const handleReset = async (reseedBaseline: boolean) => {
    setResetBusy(true);
    setFeedback(null);
    try {
      await onResetTelemetry(reseedBaseline);
      setFeedback(
        reseedBaseline
          ? 'Event log reset and baseline verification probes re-executed through the gateway.'
          : 'All security events, replay nonces, and audit logs cleared.',
      );
    } finally {
      setResetBusy(false);
    }
  };

  const isProtected = config.autoshieldEnabled && config.protectionMode === 'protected';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-50">
          Protection Control Centre
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Administrator controls for AutoShield enforcement, Vulnerable vs. Protected demonstration modes, and deterministic policy thresholds.
        </p>
      </div>

      {feedback && (
        <div
          role="status"
          className="rounded-lg border border-blue-500/30 bg-blue-500/10 px-4 py-3 text-xs text-blue-200"
        >
          {feedback}
        </div>
      )}

      {/* Master Switch + Mode Toggle Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Master Gateway Switch */}
        <section className="rounded-xl border border-slate-800 bg-[#0F1623] p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Master AutoShield Gateway</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Enable or disable active protection across all ShopSphere webhook, replay, and AI prompt endpoints. Events remain logged for audit visibility.
              </p>
            </div>
            <div className="shrink-0">
              {config.autoshieldEnabled ? (
                <ShieldCheck className="h-5 w-5 text-emerald-400" />
              ) : (
                <ShieldOff className="h-5 w-5 text-red-400" />
              )}
            </div>
          </div>

          <div className="mt-5 flex items-center gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={() => onUpdateConfig({ autoshieldEnabled: true })}
              className={`flex-1 rounded-lg border px-4 py-2.5 text-xs font-medium transition-colors ${
                config.autoshieldEnabled
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-800 bg-[#090D16] text-slate-400 hover:text-slate-200'
              }`}
            >
              Enable AutoShield
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => onUpdateConfig({ autoshieldEnabled: false })}
              className={`flex-1 rounded-lg border px-4 py-2.5 text-xs font-medium transition-colors ${
                !config.autoshieldEnabled
                  ? 'border-red-500/50 bg-red-500/15 text-red-300'
                  : 'border-slate-800 bg-[#090D16] text-slate-400 hover:text-slate-200'
              }`}
            >
              Disable AutoShield
            </button>
          </div>

          <div className="mt-4 border-t border-slate-800/80 pt-4 text-xs text-slate-400">
            Active status:{' '}
            <span className={isProtected ? 'text-emerald-400 font-medium' : 'text-amber-400 font-medium'}>
              {!config.autoshieldEnabled
                ? 'Disabled (Passive Monitoring Only)'
                : isProtected
                  ? 'Enabled · Enforcing Active Blocks'
                  : 'Enabled · Vulnerable Mode Passthrough'}
            </span>
          </div>
        </section>

        {/* Vulnerable Mode vs Protected Mode */}
        <section className="rounded-xl border border-slate-800 bg-[#0F1623] p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Demonstration Operating Mode
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Compare identical attack requests against the controlled ShopSphere sandbox with protection bypassed versus actively enforced.
              </p>
            </div>
            {config.protectionMode === 'vulnerable' && (
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400" />
            )}
          </div>

          <div className="mt-5 flex items-center gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleModeSwitch('protected')}
              className={`flex-1 rounded-lg border px-4 py-2.5 text-xs font-medium transition-colors ${
                config.protectionMode === 'protected'
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-800 bg-[#090D16] text-slate-400 hover:text-slate-200'
              }`}
            >
              Protected Mode
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleModeSwitch('vulnerable')}
              className={`flex-1 rounded-lg border px-4 py-2.5 text-xs font-medium transition-colors ${
                config.protectionMode === 'vulnerable'
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                  : 'border-slate-800 bg-[#090D16] text-slate-400 hover:text-slate-200'
              }`}
            >
              Vulnerable Mode
            </button>
          </div>

          <p className="mt-4 border-t border-slate-800/80 pt-4 text-xs leading-relaxed text-slate-400">
            Safety boundary: Vulnerable Mode operates exclusively against the controlled local ShopSphere test sandbox and never permits destructive mutations or customer PII disclosure.
          </p>
        </section>
      </div>

      {/* Deterministic Policy Parameters */}
      <form
        onSubmit={handleSaveThresholds}
        className="rounded-xl border border-slate-800 bg-[#0F1623] p-6"
      >
        <div className="flex flex-col justify-between gap-2 border-b border-slate-800 pb-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Deterministic Enforcement Thresholds & AI Assist
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Deterministic rules always hold final block authority. Gemini AI adds semantic classification and analyst explanations.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save Policy</span>
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block">
            <span className="text-xs font-medium text-slate-300">Block Risk Threshold (40–98)</span>
            <input
              type="number"
              min={40}
              max={98}
              value={blockThreshold}
              onChange={(e) => setBlockThreshold(Number(e.target.value))}
              className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#090D16] px-3 py-2 font-mono text-sm tabular-nums text-slate-100 focus:border-blue-500 focus:outline-none"
            />
            <span className="mt-1 block text-[11px] text-slate-500">
              Scores at or above this value return HTTP 403/409.
            </span>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-300">Quarantine Threshold (20–85)</span>
            <input
              type="number"
              min={20}
              max={85}
              value={quarantineThreshold}
              onChange={(e) => setQuarantineThreshold(Number(e.target.value))}
              className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#090D16] px-3 py-2 font-mono text-sm tabular-nums text-slate-100 focus:border-blue-500 focus:outline-none"
            />
            <span className="mt-1 block text-[11px] text-slate-500">
              Medium-risk requests are isolated for SOC review.
            </span>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-300">Webhook Timestamp Skew (sec)</span>
            <input
              type="number"
              min={30}
              max={3600}
              value={timestampTol}
              onChange={(e) => setTimestampTol(Number(e.target.value))}
              className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#090D16] px-3 py-2 font-mono text-sm tabular-nums text-slate-100 focus:border-blue-500 focus:outline-none"
            />
            <span className="mt-1 block text-[11px] text-slate-500">
              Maximum allowed clock drift for signed webhooks.
            </span>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-300">Replay Nonce TTL (sec)</span>
            <input
              type="number"
              min={60}
              max={86400}
              value={nonceTtl}
              onChange={(e) => setNonceTtl(Number(e.target.value))}
              className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#090D16] px-3 py-2 font-mono text-sm tabular-nums text-slate-100 focus:border-blue-500 focus:outline-none"
            />
            <span className="mt-1 block text-[11px] text-slate-500">
              Duration nonces stay locked in SQLite replay cache.
            </span>
          </label>
        </div>

        <div className="mt-6 flex flex-col justify-between gap-3 border-t border-slate-800/80 pt-5 sm:flex-row sm:items-center">
          <div>
            <div className="text-xs font-medium text-slate-200">
              Gemini AI Semantic Threat Assist (Server-Side)
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Enriches prompt injection inspection with semantic intent analysis via Gemini 4 Hydrogen while preserving deterministic block authority.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => onUpdateConfig({ aiAssistEnabled: !config.aiAssistEnabled })}
            className={`rounded-lg border px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              config.aiAssistEnabled
                ? 'border-blue-500/40 bg-blue-500/15 text-blue-300'
                : 'border-slate-800 bg-[#090D16] text-slate-400 hover:text-slate-200'
            }`}
          >
            {config.aiAssistEnabled ? 'AI Assist: Enabled' : 'AI Assist: Disabled'}
          </button>
        </div>
      </form>

      {/* Telemetry Maintenance */}
      <section className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-[#0F1623] p-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">Security Telemetry Reset</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Clear recorded events and replay nonces before starting a clean hackathon judge walkthrough.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={resetBusy}
            onClick={() => handleReset(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#162032] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Clear All Events</span>
          </button>
          <button
            type="button"
            disabled={resetBusy}
            onClick={() => handleReset(true)}
            className="rounded-lg border border-blue-500/40 bg-blue-500/10 px-3.5 py-2 text-xs font-medium text-blue-300 transition-colors hover:bg-blue-500/20 whitespace-nowrap shrink-0"
          >
            Reset & Run Baseline Probes
          </button>
        </div>
      </section>
    </div>
  );
}
