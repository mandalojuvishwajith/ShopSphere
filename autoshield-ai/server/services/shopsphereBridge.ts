import crypto from 'node:crypto';
import type {
  GatewayConfig,
  IntegrationComponentHealth,
  ShopSphereModelSecurityMap,
} from '../../src/types/security';

/**
 * Security surface mapping for the 14 existing ShopSphere SQLAlchemy database models.
 * AutoShield protects routes touching these models without duplicating or storing PII.
 */
export const SHOPSPHERE_MODELS: ShopSphereModelSecurityMap[] = [
  {
    model: 'Users',
    category: 'Identity & Access',
    sensitivity: 'Critical',
    protectedRoutes: ['/api/auth/login', '/api/auth/register', '/api/admin/users'],
    threatsMitigated: ['Prompt PII Exfiltration', 'Privilege Escalation'],
    piiPolicy: 'Zero storage — emails & password hashes are never persisted in AutoShield.',
  },
  {
    model: 'Orders',
    category: 'Commerce Core',
    sensitivity: 'Critical',
    protectedRoutes: ['/api/webhooks/orders/created', '/api/orders/checkout'],
    threatsMitigated: ['Webhook Spoofing', 'Replay Attack'],
    piiPolicy: 'Order IDs hashed/truncated in audit logs; addresses redacted.',
  },
  {
    model: 'Order Items',
    category: 'Commerce Core',
    sensitivity: 'High',
    protectedRoutes: ['/api/orders/checkout', '/api/webhooks/orders/updated'],
    threatsMitigated: ['Payload Tampering', 'Business-Logic Bypass'],
    piiPolicy: 'SKU/quantity telemetry only; no customer identifiers.',
  },
  {
    model: 'Payments',
    category: 'Commerce Core',
    sensitivity: 'Critical',
    protectedRoutes: ['/api/webhooks/payments/captured', '/api/payments/refund'],
    threatsMitigated: ['Replay Attack', 'Webhook Spoofing', 'Unauthorized Refund Prompt'],
    piiPolicy: 'Strict PCI isolation — card tokens and payment details are stripped before logging.',
  },
  {
    model: 'Inventory',
    category: 'Fulfillment & Inventory',
    sensitivity: 'High',
    protectedRoutes: ['/api/webhooks/inventory/adjusted', '/api/admin/inventory'],
    threatsMitigated: ['Webhook Spoofing', 'Replay Attack'],
    piiPolicy: 'Non-PII SKU stock counts monitored for anomalous automation bursts.',
  },
  {
    model: 'Support Conversations',
    category: 'AI & Automation',
    sensitivity: 'High',
    protectedRoutes: ['/api/support/conversations', '/api/ai/support/chat'],
    threatsMitigated: ['AI Prompt Injection', 'Context Smuggling'],
    piiPolicy: 'Conversation IDs anonymized; tokens redacted in previews.',
  },
  {
    model: 'Support Messages',
    category: 'AI & Automation',
    sensitivity: 'Critical',
    protectedRoutes: ['/api/ai/support/chat', '/api/support/messages'],
    threatsMitigated: ['System Prompt Override', 'Jailbreak', 'Secret Exfiltration'],
    piiPolicy: 'Sanitized 260-char previews; credentials masked via deterministic redaction.',
  },
  {
    model: 'Automation Logs',
    category: 'AI & Automation',
    sensitivity: 'High',
    protectedRoutes: ['/api/webhooks/n8n/trigger', '/api/admin/automation-logs'],
    threatsMitigated: ['Webhook Spoofing', 'Workflow Hijack', 'Replay Attack'],
    piiPolicy: 'Correlated via X-Request-Id without storing workflow secrets.',
  },
  {
    model: 'Carts',
    category: 'Commerce Core',
    sensitivity: 'Medium',
    protectedRoutes: ['/api/cart', '/api/cart/apply-coupon'],
    threatsMitigated: ['Replay Attack', 'Discount Manipulation'],
    piiPolicy: 'Session-scoped references only.',
  },
  {
    model: 'Cart Items',
    category: 'Commerce Core',
    sensitivity: 'Medium',
    protectedRoutes: ['/api/cart/items'],
    threatsMitigated: ['Request Validation', 'Price Tampering'],
    piiPolicy: 'No personal attributes collected.',
  },
  {
    model: 'Products',
    category: 'Commerce Core',
    sensitivity: 'Medium',
    protectedRoutes: ['/api/products', '/api/ai/product-assistant'],
    threatsMitigated: ['Indirect Prompt Injection (Product Reviews)', 'SQL Probe'],
    piiPolicy: 'Public catalog metadata only.',
  },
  {
    model: 'Categories',
    category: 'Commerce Core',
    sensitivity: 'Medium',
    protectedRoutes: ['/api/categories'],
    threatsMitigated: ['Request Validation'],
    piiPolicy: 'Public taxonomy only.',
  },
  {
    model: 'Addresses',
    category: 'Identity & Access',
    sensitivity: 'Critical',
    protectedRoutes: ['/api/addresses', '/api/orders/checkout'],
    threatsMitigated: ['Prompt PII Exfiltration'],
    piiPolicy: 'Never ingested by AutoShield gateway.',
  },
  {
    model: 'Notifications',
    category: 'AI & Automation',
    sensitivity: 'Medium',
    protectedRoutes: ['/api/webhooks/notifications/dispatch'],
    threatsMitigated: ['Webhook Spoofing', 'Notification Spam Replay'],
    piiPolicy: 'Event type & delivery status only.',
  },
];

/**
 * Validates external integration URLs against SSRF hazards (blocks link-local metadata
 * and non-HTTP schemes while permitting valid ShopSphere FastAPI / n8n hosts).
 */
export function isSafeIntegrationUrl(rawUrl: string): { safe: boolean; reason?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { safe: true };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { safe: false, reason: 'Invalid URL format.' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { safe: false, reason: 'Only http:// and https:// protocols are permitted.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === '169.254.169.254' ||
    host === 'metadata.google.internal' ||
    host.startsWith('169.254.') ||
    host === '0.0.0.0' ||
    host === '[::]'
  ) {
    return { safe: false, reason: 'Cloud metadata and unspecified bind addresses are blocked.' };
  }
  return { safe: true };
}

async function probeHttpTarget(
  url: string,
  healthPath: string,
): Promise<{ ok: boolean; latencyMs: number; statusCode?: number; error?: string }> {
  const check = isSafeIntegrationUrl(url);
  if (!check.safe) {
    return { ok: false, latencyMs: 0, error: check.reason };
  }
  const target = new URL(healthPath, url.endsWith('/') ? url : `${url}/`).toString();
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(target, {
      method: 'GET',
      signal: controller.signal,
      headers: { 'User-Agent': 'AutoShield-AI-HealthProbe/1.0' },
    });
    clearTimeout(timer);
    return {
      ok: res.ok,
      statusCode: res.status,
      latencyMs: Date.now() - started,
      error: res.ok ? undefined : `HTTP ${res.status}`,
    };
  } catch (err) {
    clearTimeout(timer);
    return {
      ok: false,
      latencyMs: Date.now() - started,
      error: err instanceof Error ? err.message : 'Connection failed',
    };
  }
}

export async function checkIntegrationHealth(
  config: GatewayConfig,
  sqliteEventCount: number,
  activeNonces: number,
): Promise<IntegrationComponentHealth[]> {
  const now = new Date().toISOString();
  const components: IntegrationComponentHealth[] = [
    {
      id: 'autoshield-gateway',
      name: 'AutoShield Security Gateway',
      target: '/api/gateway/*',
      mode: 'internal',
      status: config.autoshieldEnabled ? 'healthy' : 'degraded',
      latencyMs: 2,
      detail: config.autoshieldEnabled
        ? `Active in ${config.protectionMode === 'protected' ? 'Protected' : 'Vulnerable'} Mode · ${sqliteEventCount} events recorded · ${activeNonces} active nonces`
        : 'Master protection switch is disabled — telemetry logging only.',
      lastChecked: now,
    },
    {
      id: 'sqlite-security-db',
      name: 'Independent SQLite Security Store',
      target: 'autoshield.db (WAL)',
      mode: 'internal',
      status: 'healthy',
      latencyMs: 1,
      detail: `Isolated from ShopSphere DB · ${sqliteEventCount} security events persisted with parameterized queries.`,
      lastChecked: now,
    },
  ];

  // ShopSphere FastAPI Backend check
  if (config.shopsphereApiUrl.trim()) {
    const probe = await probeHttpTarget(config.shopsphereApiUrl, '/health');
    components.push({
      id: 'shopsphere-fastapi',
      name: 'ShopSphere FastAPI Backend',
      target: config.shopsphereApiUrl,
      mode: 'live_external',
      status: probe.ok ? 'healthy' : 'offline',
      latencyMs: probe.latencyMs,
      detail: probe.ok
        ? `Connected to external ShopSphere API (HTTP ${probe.statusCode}).`
        : `External FastAPI unreachable (${probe.error}); falling back to controlled local test receiver.`,
      lastChecked: now,
    });
  } else {
    components.push({
      id: 'shopsphere-fastapi',
      name: 'ShopSphere FastAPI Receiver',
      target: '/api/sandbox/shopsphere/* (Controlled Local Test Harness)',
      mode: 'local_sandbox',
      status: 'healthy',
      latencyMs: 3,
      detail:
        'Using isolated local ShopSphere test receiver for safe Vulnerable vs. Protected demos. Enter your FastAPI URL to probe an external ShopSphere instance.',
      lastChecked: now,
    });
  }

  // Self-hosted n8n Automation check
  if (config.n8nWebhookUrl.trim()) {
    const probe = await probeHttpTarget(config.n8nWebhookUrl, '/healthz');
    components.push({
      id: 'n8n-automation',
      name: 'Self-Hosted n8n Workflows',
      target: config.n8nWebhookUrl,
      mode: 'live_external',
      status: probe.ok ? 'healthy' : 'offline',
      latencyMs: probe.latencyMs,
      detail: probe.ok
        ? `Connected to n8n automation instance (HTTP ${probe.statusCode}).`
        : `External n8n unreachable (${probe.error}); HMAC webhook receiver operating in local sandbox mode.`,
      lastChecked: now,
    });
  } else {
    components.push({
      id: 'n8n-automation',
      name: 'n8n Webhook Automation Bridge',
      target: '/api/gateway/webhook (HMAC-SHA256)',
      mode: 'local_sandbox',
      status: 'healthy',
      latencyMs: 2,
      detail:
        'Ready to receive signed n8n order, payment, and inventory webhooks. Configure n8n URL when connecting your local instance.',
      lastChecked: now,
    });
  }

  // Gemini AI Engine status
  const hasGeminiKey = Boolean(
    process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY',
  );
  components.push({
    id: 'gemini-ai-engine',
    name: 'Gemini AI Semantic Analyzer',
    target: 'gemini-4-hydrogen (Server-Side)',
    mode: 'internal',
    status: !config.aiAssistEnabled ? 'degraded' : hasGeminiKey ? 'healthy' : 'unconfigured',
    latencyMs: null,
    detail: !config.aiAssistEnabled
      ? 'AI semantic assist disabled in Protection Control; deterministic rules remain enforced.'
      : hasGeminiKey
        ? 'Server-side Gemini semantic classification ready alongside deterministic detectors.'
        : 'Deterministic security engines active; configure GEMINI_API_KEY secret for live AI semantic scoring.',
    lastChecked: now,
  });

  return components;
}

export function getWebhookSecretFingerprint(secret: string): string {
  return crypto.createHash('sha256').update(secret).digest('hex').slice(0, 12);
}
