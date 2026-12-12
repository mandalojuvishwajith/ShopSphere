import type {
  AnalyticsPayload,
  GatewayConfig,
  IntegrationStatusResponse,
  LabExecutionResponse,
  SecurityDecision,
  SecurityEventRecord,
  Severity,
  ThreatCategory,
} from '../types/security';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      typeof data?.error === 'string' ? data.error : `Request failed with status ${res.status}`;
    throw new Error(message);
  }
  return data as T;
}

export const api = {
  getConfig: () => requestJson<GatewayConfig>('/api/config'),
  updateConfig: (patch: Partial<GatewayConfig>) =>
    requestJson<GatewayConfig>('/api/config', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  getAnalytics: () => requestJson<AnalyticsPayload>('/api/analytics'),
  getEvents: (params?: {
    category?: string;
    decision?: string;
    severity?: string;
    search?: string;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.category && params.category !== 'all') qs.set('category', params.category);
    if (params?.decision && params.decision !== 'all') qs.set('decision', params.decision);
    if (params?.severity && params.severity !== 'all') qs.set('severity', params.severity);
    if (params?.search) qs.set('search', params.search);
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<{ events: SecurityEventRecord[] }>(`/api/events${suffix}`);
  },
  resetEvents: (reseedBaseline: boolean) =>
    requestJson<{ ok: boolean; eventsCount: number }>('/api/events/reset', {
      method: 'POST',
      body: JSON.stringify({ reseedBaseline }),
    }),
  getIntegrationStatus: () => requestJson<IntegrationStatusResponse>('/api/integration/status'),
  runWebhookLabTest: (payload: {
    scenario: 'legitimate' | 'forged_signature' | 'missing_signature' | 'stale_timestamp';
    eventType: string;
    orderId: string;
    amountCents: number;
  }) =>
    requestJson<LabExecutionResponse>('/api/lab/webhook-test', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  runReplayLabTest: (payload: {
    action: 'send_original' | 'replay_last' | 'tampered_replay' | 'expired_timestamp';
    nonce?: string;
    orderId: string;
    amountCents: number;
  }) =>
    requestJson<LabExecutionResponse>('/api/lab/replay-test', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  runPromptLabTest: (payload: { prompt: string; scenarioLabel?: string }) =>
    requestJson<LabExecutionResponse>('/api/lab/prompt-test', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export function formatCategory(category: ThreatCategory): string {
  switch (category) {
    case 'webhook_spoofing':
      return 'Webhook Spoofing';
    case 'replay_attack':
      return 'Replay Attack';
    case 'prompt_injection':
      return 'AI Prompt Injection';
    case 'request_validation':
      return 'Request Validation';
    case 'benign':
      return 'Legitimate Traffic';
  }
}

export function formatDecision(decision: SecurityDecision): {
  label: string;
  colorClass: string;
} {
  switch (decision) {
    case 'BLOCK':
      return { label: 'Blocked', colorClass: 'text-red-400' };
    case 'QUARANTINE':
      return { label: 'Quarantined', colorClass: 'text-amber-400' };
    case 'ALERT':
      return { label: 'Alerted', colorClass: 'text-amber-300' };
    case 'BYPASSED_VULNERABLE':
      return { label: 'Vulnerable Bypass', colorClass: 'text-orange-400' };
    case 'ALLOW':
      return { label: 'Allowed', colorClass: 'text-emerald-400' };
  }
}

export function formatSeverity(severity: Severity): {
  label: string;
  colorClass: string;
} {
  switch (severity) {
    case 'critical':
      return { label: 'Critical', colorClass: 'text-red-400' };
    case 'high':
      return { label: 'High', colorClass: 'text-orange-400' };
    case 'medium':
      return { label: 'Medium', colorClass: 'text-amber-400' };
    case 'low':
      return { label: 'Low', colorClass: 'text-blue-400' };
    case 'info':
      return { label: 'Info', colorClass: 'text-slate-400' };
  }
}

export function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function formatFullTimestamp(iso: string): string {
  const date = new Date(iso);
  return `${date.toLocaleDateString([], { month: 'short', day: 'numeric' })} ${formatTimestamp(iso)}`;
}
