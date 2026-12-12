import { useEffect, useState } from 'react';
import { Check, Copy, RefreshCw, Save } from 'lucide-react';
import { formatFullTimestamp } from '../lib/api';
import type { GatewayConfig, IntegrationStatusResponse } from '../types/security';

interface ShopSphereIntegrationViewProps {
  status: IntegrationStatusResponse | null;
  config: GatewayConfig | null;
  onRefreshStatus: () => Promise<void>;
  onSaveUrls: (patch: Partial<GatewayConfig>) => Promise<void>;
}

const FASTAPI_MIDDLEWARE_SNIPPET = `# Drop into D:\\AutoShield_Project\\Ecommerce_Automation\\backend\\autoshield_connector.py
# Non-invasive integration: preserves ShopSphere SQLAlchemy models, JWT auth, and routes.
import hashlib, hmac, os, time, httpx
from fastapi import Request, HTTPException

AUTOSHIELD_GATEWAY_URL = os.getenv("AUTOSHIELD_URL", "http://localhost:3000")
AUTOSHIELD_WEBHOOK_SECRET = os.getenv("AUTOSHIELD_WEBHOOK_SECRET", "")

async def verify_via_autoshield(request: Request, event_type: str):
    raw_body = await request.body()
    ts = request.headers.get("X-AutoShield-Timestamp", str(int(time.time())))
    headers = {
        "Content-Type": "application/json",
        "X-AutoShield-Signature": request.headers.get("X-AutoShield-Signature", ""),
        "X-AutoShield-Timestamp": ts,
        "X-ShopSphere-Origin": request.headers.get("X-ShopSphere-Origin", "shopsphere-fastapi"),
        "X-ShopSphere-Event": event_type,
        "X-Request-Id": request.headers.get("X-Request-Id", ""),
        "X-Idempotency-Nonce": request.headers.get("X-Idempotency-Nonce", ""),
    }
    async with httpx.AsyncClient(timeout=3.0) as client:
        resp = await client.post(
            f"{AUTOSHIELD_GATEWAY_URL}/api/gateway/webhook",
            content=raw_body,
            headers=headers,
        )
    if resp.status_code in (403, 409):
        raise HTTPException(status_code=resp.status_code, detail="Blocked by AutoShield AI Gateway")
    return resp.json()`;

const N8N_SIGNING_SNIPPET = `// n8n Code Node — Sign outgoing ShopSphere automation webhooks with HMAC-SHA256
const crypto = require('crypto');

const payload = JSON.stringify($json);
const timestamp = Math.floor(Date.now() / 1000).toString();
const nonce = crypto.randomUUID();
const secret = $env.AUTOSHIELD_WEBHOOK_SECRET;

const signature = 'sha256=' + crypto
  .createHmac('sha256', secret)
  .update(\`\${timestamp}.\${payload}\`)
  .digest('hex');

return [{
  json: $json,
  headers: {
    'X-AutoShield-Signature': signature,
    'X-AutoShield-Timestamp': timestamp,
    'X-Idempotency-Nonce': nonce,
    'X-Request-Id': \`n8n_\${Date.now()}\`,
    'X-ShopSphere-Origin': 'n8n-automation',
    'X-ShopSphere-Event': 'order.created'
  }
}];`;

export function ShopSphereIntegrationView({
  status,
  config,
  onRefreshStatus,
  onSaveUrls,
}: ShopSphereIntegrationViewProps) {
  const [shopsphereUrl, setShopsphereUrl] = useState(config?.shopsphereApiUrl ?? '');
  const [n8nUrl, setN8nUrl] = useState(config?.n8nWebhookUrl ?? '');

  useEffect(() => {
    if (!config) return;
    setShopsphereUrl(config.shopsphereApiUrl);
    setN8nUrl(config.n8nWebhookUrl);
  }, [config]);
  const [modelFilter, setModelFilter] = useState<string>('all');
  const [activeSnippet, setActiveSnippet] = useState<'fastapi' | 'n8n'>('fastapi');
  const [copied, setCopied] = useState(false);
  const [probing, setProbing] = useState(false);
  const [urlMessage, setUrlMessage] = useState<string | null>(null);
  const [urlError, setUrlError] = useState<string | null>(null);

  const handleSaveEndpoints = async (e: React.FormEvent) => {
    e.preventDefault();
    setUrlMessage(null);
    setUrlError(null);
    try {
      await onSaveUrls({
        shopsphereApiUrl: shopsphereUrl,
        n8nWebhookUrl: n8nUrl,
      });
      await onRefreshStatus();
      setUrlMessage('ShopSphere & n8n connection targets updated and health-checked.');
    } catch (err) {
      setUrlError(err instanceof Error ? err.message : 'Failed to save endpoint URLs.');
    }
  };

  const handleProbe = async () => {
    setProbing(true);
    try {
      await onRefreshStatus();
    } finally {
      setProbing(false);
    }
  };

  const handleCopySnippet = async () => {
    const text = activeSnippet === 'fastapi' ? FASTAPI_MIDDLEWARE_SNIPPET : N8N_SIGNING_SNIPPET;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const filteredModels = (status?.models ?? []).filter((m) =>
    modelFilter === 'all' ? true : m.category === modelFilter,
  );

  const statusColor = (s: string) => {
    if (s === 'healthy') return 'text-emerald-400';
    if (s === 'degraded' || s === 'unconfigured') return 'text-amber-400';
    return 'text-red-400';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-50">
            ShopSphere Integration
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Independent REST API & webhook bridge protecting your existing ShopSphere FastAPI backend, 14 SQLAlchemy models, and n8n automation workflows without altering core e-commerce data.
          </p>
        </div>
        <button
          type="button"
          onClick={handleProbe}
          disabled={probing}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#162032] px-4 py-2 text-xs font-medium text-slate-100 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${probing ? 'animate-spin' : ''}`} />
          <span>Run Health Check</span>
        </button>
      </div>

      {/* Component Health Matrix */}
      <section className="overflow-hidden rounded-xl border border-slate-800 bg-[#0F1623]">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-100">Integration Health & Connections</h2>
          {status?.webhookSecretFingerprint && (
            <span className="font-mono text-xs text-slate-400">
              HMAC Secret Fingerprint: {status.webhookSecretFingerprint}
            </span>
          )}
        </div>
        <div className="divide-y divide-slate-800/70">
          {(status?.components ?? []).map((comp) => (
            <div
              key={comp.id}
              className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-slate-100">{comp.name}</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="font-mono text-xs text-slate-400">{comp.target}</span>
                </div>
                <p className="mt-1 text-xs text-slate-400">{comp.detail}</p>
              </div>
              <div className="flex shrink-0 items-center gap-4 text-xs">
                {comp.latencyMs !== null && (
                  <span className="font-mono tabular-nums text-slate-400">{comp.latencyMs}ms</span>
                )}
                <span className={`font-medium capitalize ${statusColor(comp.status)}`}>
                  {comp.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* External Endpoint Configuration + Drop-in Connector Code */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSaveEndpoints}
          className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0F1623] p-5 space-y-4"
        >
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Connect External ShopSphere & n8n
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Leave blank to use AutoShield’s isolated local ShopSphere test receiver, or enter your FastAPI and n8n URLs to probe live services.
            </p>
          </div>

          {urlMessage && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
              {urlMessage}
            </div>
          )}
          {urlError && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {urlError}
            </div>
          )}

          <label className="block">
            <span className="text-xs font-medium text-slate-300">ShopSphere FastAPI Base URL</span>
            <input
              type="text"
              value={shopsphereUrl}
              onChange={(e) => setShopsphereUrl(e.target.value)}
              placeholder="e.g. http://localhost:8000"
              className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#090D16] px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-blue-500 focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-300">Self-Hosted n8n Base URL</span>
            <input
              type="text"
              value={n8nUrl}
              onChange={(e) => setN8nUrl(e.target.value)}
              placeholder="e.g. http://localhost:5678"
              className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#090D16] px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-blue-500 focus:outline-none"
            />
          </label>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-500"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save & Probe Connections</span>
          </button>
        </form>

        {/* Drop-in Python FastAPI & n8n Code Connectors */}
        <section className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#0F1623] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#090D16] p-1">
              <button
                type="button"
                onClick={() => setActiveSnippet('fastapi')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  activeSnippet === 'fastapi'
                    ? 'bg-[#162032] text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                ShopSphere FastAPI Connector
              </button>
              <button
                type="button"
                onClick={() => setActiveSnippet('n8n')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  activeSnippet === 'n8n'
                    ? 'bg-[#162032] text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                n8n HMAC Signing Node
              </button>
            </div>
            <button
              type="button"
              onClick={handleCopySnippet}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#162032] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied' : 'Copy Code'}</span>
            </button>
          </div>
          <pre className="mt-3 max-h-64 overflow-auto rounded-lg border border-slate-800 bg-[#080C14] p-3.5 font-mono text-[11px] leading-relaxed text-slate-300">
            {activeSnippet === 'fastapi' ? FASTAPI_MIDDLEWARE_SNIPPET : N8N_SIGNING_SNIPPET}
          </pre>
        </section>
      </div>

      {/* 14-Model ShopSphere Security Coverage Map */}
      <section className="overflow-hidden rounded-xl border border-slate-800 bg-[#0F1623]">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-800 px-5 py-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              ShopSphere Data Model Security Coverage (14 Models)
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Maps AutoShield protection rules to ShopSphere’s existing SQLAlchemy schema with strict PII minimization.
            </p>
          </div>
          <select
            value={modelFilter}
            onChange={(e) => setModelFilter(e.target.value)}
            aria-label="Filter ShopSphere models by category"
            className="rounded-lg border border-slate-800 bg-[#090D16] px-3 py-1.5 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
          >
            <option value="all">All 14 Models</option>
            <option value="Identity & Access">Identity & Access</option>
            <option value="Commerce Core">Commerce Core</option>
            <option value="Fulfillment & Inventory">Fulfillment & Inventory</option>
            <option value="AI & Automation">AI & Automation</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800/80 text-slate-400">
                <th className="px-5 py-3 font-medium">ShopSphere Model</th>
                <th className="px-3 py-3 font-medium">Sensitivity</th>
                <th className="px-3 py-3 font-medium">Protected Routes</th>
                <th className="px-3 py-3 font-medium">Threats Mitigated</th>
                <th className="px-5 py-3 font-medium">PII Minimization Policy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredModels.map((item) => (
                <tr key={item.model} className="hover:bg-[#162032]/60">
                  <td className="px-5 py-3 font-medium text-slate-100 whitespace-nowrap">
                    {item.model}
                    <div className="text-[11px] font-normal text-slate-500">{item.category}</div>
                  </td>
                  <td
                    className={`px-3 py-3 font-medium whitespace-nowrap ${
                      item.sensitivity === 'Critical'
                        ? 'text-red-400'
                        : item.sensitivity === 'High'
                          ? 'text-orange-400'
                          : 'text-blue-400'
                    }`}
                  >
                    {item.sensitivity}
                  </td>
                  <td className="px-3 py-3 font-mono text-[11px] text-slate-300">
                    {item.protectedRoutes.join(', ')}
                  </td>
                  <td className="px-3 py-3 text-slate-300">{item.threatsMitigated.join(' · ')}</td>
                  <td className="px-5 py-3 text-slate-400">{item.piiPolicy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Downstream Receiver Audit Log */}
      <section className="overflow-hidden rounded-xl border border-slate-800 bg-[#0F1623]">
        <div className="border-b border-slate-800 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-100">
            ShopSphere Receiver Audit Log
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Verifies which requests actually reached the controlled ShopSphere receiver versus requests terminated at AutoShield.
          </p>
        </div>
        <div className="overflow-x-auto">
          {(status?.recentAuditLogs ?? []).length === 0 ? (
            <div className="px-6 py-10 text-center text-xs text-slate-500">
              No receiver audit records yet.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800/80 text-slate-400">
                  <th className="px-5 py-3 font-medium">Time</th>
                  <th className="px-3 py-3 font-medium">Endpoint</th>
                  <th className="px-3 py-3 font-medium">Mode</th>
                  <th className="px-3 py-3 font-medium">Outcome</th>
                  <th className="px-5 py-3 font-medium">Audit Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {(status?.recentAuditLogs ?? []).slice(0, 10).map((log) => (
                  <tr key={log.id} className="hover:bg-[#162032]/50">
                    <td className="px-5 py-3 font-mono tabular-nums text-slate-400 whitespace-nowrap">
                      {formatFullTimestamp(log.timestamp)}
                    </td>
                    <td className="px-3 py-3 font-mono text-slate-200 whitespace-nowrap">
                      {log.endpoint}
                    </td>
                    <td className="px-3 py-3 text-slate-300 whitespace-nowrap">
                      {log.mode === 'protected' ? 'Protected' : 'Vulnerable'}
                    </td>
                    <td
                      className={`px-3 py-3 font-mono whitespace-nowrap ${
                        log.accepted ? 'text-amber-300' : 'text-emerald-400'
                      }`}
                    >
                      HTTP {log.statusCode} · {log.accepted ? 'Reached' : 'Stopped'}
                    </td>
                    <td className="px-5 py-3 text-slate-400">{log.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
