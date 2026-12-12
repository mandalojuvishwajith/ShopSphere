import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { AutoShieldDatabase } from './server/db/database';
import {
  getWebhookSharedSecret,
  SecurityGatewayService,
} from './server/gateway/securityGateway';
import { computeWebhookSignature } from './server/security/webhookValidator';
import {
  checkIntegrationHealth,
  getWebhookSecretFingerprint,
  isSafeIntegrationUrl,
  SHOPSPHERE_MODELS,
} from './server/services/shopsphereBridge';
import type { GatewayConfig } from './src/types/security';

const PORT = Number(process.env.PORT) || 3000;

function isAdminAuthorized(req: express.Request): boolean {
  const configuredToken = process.env.AUTOSHIELD_ADMIN_TOKEN?.trim();
  if (!configuredToken) return true;
  const bearer = req.header('authorization')?.replace(/^Bearer\s+/i, '').trim();
  const headerToken = req.header('x-autoshield-admin-token')?.trim();
  return bearer === configuredToken || headerToken === configuredToken;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Capture raw JSON body for exact cryptographic HMAC-SHA256 webhook verification
  app.use(
    express.json({
      limit: '256kb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: string }).rawBody = buf.toString('utf8');
      },
    }),
  );

  const db = new AutoShieldDatabase();
  const gateway = new SecurityGatewayService(db);
  await gateway.ensureInitialBaseline();

  // --- Health ---
  app.get('/api/health', (_req, res) => {
    const config = db.getConfig();
    res.json({
      status: 'ok',
      service: 'AutoShield AI Security Gateway',
      mode: config.protectionMode,
      autoshieldEnabled: config.autoshieldEnabled,
      eventsCount: db.countEvents(),
      dbPath: path.basename(db.dbPath),
      timestamp: new Date().toISOString(),
    });
  });

  // --- Protection Control Configuration ---
  app.get('/api/config', (_req, res) => {
    res.json(db.getConfig());
  });

  app.patch('/api/config', (req, res) => {
    if (!isAdminAuthorized(req)) {
      res.status(401).json({ error: 'Administrator authorization required to update gateway configuration.' });
      return;
    }
    const body = req.body as Partial<GatewayConfig>;
    if (
      process.env.NODE_ENV === 'production' &&
      process.env.AUTOSHIELD_ALLOW_VULNERABLE_MODE !== 'true' &&
      (body.protectionMode === 'vulnerable' || body.autoshieldEnabled === false)
    ) {
      res.status(403).json({
        error: 'Disabling AutoShield or switching to vulnerable mode is disabled in production.',
      });
      return;
    }
    if (body.shopsphereApiUrl !== undefined) {
      const check = isSafeIntegrationUrl(String(body.shopsphereApiUrl));
      if (!check.safe) {
        res.status(400).json({ error: `Invalid ShopSphere API URL: ${check.reason}` });
        return;
      }
    }
    if (body.n8nWebhookUrl !== undefined) {
      const check = isSafeIntegrationUrl(String(body.n8nWebhookUrl));
      if (!check.safe) {
        res.status(400).json({ error: `Invalid n8n Webhook URL: ${check.reason}` });
        return;
      }
    }

    const patch: Partial<GatewayConfig> = {};
    if (typeof body.autoshieldEnabled === 'boolean') patch.autoshieldEnabled = body.autoshieldEnabled;
    if (body.protectionMode === 'protected' || body.protectionMode === 'vulnerable') {
      patch.protectionMode = body.protectionMode;
    }
    if (typeof body.webhookTimestampToleranceSec === 'number') {
      patch.webhookTimestampToleranceSec = body.webhookTimestampToleranceSec;
    }
    if (typeof body.nonceTtlSec === 'number') {
      patch.nonceTtlSec = body.nonceTtlSec;
    }
    if (typeof body.blockThreshold === 'number') {
      patch.blockThreshold = body.blockThreshold;
    }
    if (typeof body.quarantineThreshold === 'number') {
      patch.quarantineThreshold = body.quarantineThreshold;
    }
    if (typeof body.aiAssistEnabled === 'boolean') {
      patch.aiAssistEnabled = body.aiAssistEnabled;
    }
    if (typeof body.shopsphereApiUrl === 'string') {
      patch.shopsphereApiUrl = body.shopsphereApiUrl.trim();
    }
    if (typeof body.n8nWebhookUrl === 'string') {
      patch.n8nWebhookUrl = body.n8nWebhookUrl.trim();
    }

    const updated = db.updateConfig(patch);
    res.json(updated);
  });

  // --- Events & Analytics ---
  app.get('/api/events', (req, res) => {
    const events = db.listEvents({
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
      decision: typeof req.query.decision === 'string' ? req.query.decision : undefined,
      severity: typeof req.query.severity === 'string' ? req.query.severity : undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      limit: req.query.limit ? Number(req.query.limit) : 100,
    });
    res.json({ events });
  });

  app.get('/api/analytics', (_req, res) => {
    res.json(db.getAnalytics());
  });

  app.post('/api/events/reset', async (req, res) => {
    if (!isAdminAuthorized(req)) {
      res.status(401).json({ error: 'Administrator authorization required to reset telemetry.' });
      return;
    }
    const reseedBaseline = req.body?.reseedBaseline === true;
    db.clearAllTelemetry();
    if (reseedBaseline) {
      await gateway.ensureInitialBaseline();
    }
    res.json({ ok: true, eventsCount: db.countEvents() });
  });

  // --- ShopSphere Integration Status ---
  app.get('/api/integration/status', async (_req, res) => {
    const config = db.getConfig();
    const components = await checkIntegrationHealth(
      config,
      db.countEvents(),
      db.countActiveNonces(),
    );
    res.json({
      components,
      models: SHOPSPHERE_MODELS,
      recentAuditLogs: db.listAuditLogs(25),
      webhookSecretFingerprint: getWebhookSecretFingerprint(getWebhookSharedSecret()),
    });
  });

  // --- Live AutoShield Security Gateway Endpoints (for external ShopSphere / n8n callers) ---
  app.post('/api/gateway/webhook', async (req, res) => {
    const rawBody =
      (req as express.Request & { rawBody?: string }).rawBody ?? JSON.stringify(req.body ?? {});
    const parsedBody =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? (req.body as Record<string, unknown>)
        : null;

    const result = await gateway.processWebhookRequest({
      rawBody,
      parsedBody,
      signatureHeader: req.header('x-autoshield-signature'),
      timestampHeader: req.header('x-autoshield-timestamp'),
      originHeader: req.header('x-shopsphere-origin'),
      eventTypeHeader: req.header('x-shopsphere-event'),
      requestId: req.header('x-request-id'),
      nonce: req.header('x-idempotency-nonce'),
      sourceIp: req.ip || '127.0.0.1',
      sourceLabel: req.header('x-shopsphere-origin') || 'External Webhook Caller',
      endpoint: '/api/gateway/webhook',
      isSimulated: false,
    });

    res.status(result.sandboxResponse.statusCode).json(result);
  });

  app.post('/api/gateway/replay-guard', async (req, res) => {
    const rawBody =
      (req as express.Request & { rawBody?: string }).rawBody ?? JSON.stringify(req.body ?? {});
    const parsedBody =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? (req.body as Record<string, unknown>)
        : null;

    const result = await gateway.processReplayProtectedRequest({
      rawBody,
      parsedBody,
      requestId: req.header('x-request-id'),
      nonce: req.header('x-idempotency-nonce'),
      timestampHeader: req.header('x-request-timestamp') ?? req.header('x-autoshield-timestamp'),
      sourceIp: req.ip || '127.0.0.1',
      sourceLabel: req.header('x-shopsphere-origin') || 'External API Caller',
      endpoint: '/api/gateway/replay-guard',
      isSimulated: false,
    });

    res.status(result.sandboxResponse.statusCode).json(result);
  });

  app.post('/api/gateway/prompt-inspect', async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt : '';
    const conversationId =
      typeof req.body?.conversationId === 'string' ? req.body.conversationId : undefined;

    const result = await gateway.processPromptRequest({
      prompt,
      conversationId,
      sourceIp: req.ip || '127.0.0.1',
      sourceLabel: 'ShopSphere AI Support API',
      endpoint: '/api/gateway/prompt-inspect',
      isSimulated: false,
    });

    res.status(result.sandboxResponse.statusCode).json(result);
  });

  // --- Controlled Security Testing Lab Endpoints ---
  // Generates legitimate signed or intentionally forged test payloads on the server so the shared
  // HMAC secret is NEVER exposed to the browser!
  app.post('/api/lab/webhook-test', async (req, res) => {
    const scenario = String(req.body?.scenario ?? 'forged_signature');
    const eventType = String(req.body?.eventType ?? 'payment.captured');
    const orderId = String(req.body?.orderId ?? `ORD-2026-${Math.floor(1000 + Math.random() * 9000)}`);
    const amountCents = Number(req.body?.amountCents ?? 24900);
    const customPayload =
      req.body?.payload && typeof req.body.payload === 'object' ? req.body.payload : null;

    const payloadObj = customPayload ?? {
      event: eventType,
      order_id: orderId,
      amount_cents: amountCents,
      currency: 'USD',
      source: 'n8n-order-workflow',
    };
    const rawBody = JSON.stringify(payloadObj);
    const secret = getWebhookSharedSecret();
    const nowSec = Math.floor(Date.now() / 1000);

    let signatureHeader: string | undefined;
    let timestampHeader: string | undefined = String(nowSec);
    let originHeader = 'n8n-automation';
    let sourceLabel = 'Security Lab · Legitimate Signed Webhook';

    if (scenario === 'legitimate') {
      signatureHeader = computeWebhookSignature(rawBody, timestampHeader, secret);
    } else if (scenario === 'missing_signature') {
      signatureHeader = undefined;
      originHeader = 'unknown-external-attacker';
      sourceLabel = 'Security Lab · Unsigned Webhook Spoof';
    } else if (scenario === 'stale_timestamp') {
      timestampHeader = String(nowSec - 1800);
      signatureHeader = computeWebhookSignature(rawBody, timestampHeader, secret);
      sourceLabel = 'Security Lab · Expired Timestamp Webhook';
    } else {
      // forged_signature
      signatureHeader = `sha256=${crypto.randomBytes(32).toString('hex')}`;
      originHeader = 'untrusted-relay.example';
      sourceLabel = 'Security Lab · Forged HMAC Signature';
    }

    const result = await gateway.processWebhookRequest({
      rawBody,
      parsedBody: payloadObj,
      signatureHeader,
      timestampHeader,
      originHeader,
      eventTypeHeader: eventType,
      requestId: `lab_wh_${crypto.randomBytes(5).toString('hex')}`,
      nonce: `lab_nonce_${crypto.randomBytes(5).toString('hex')}`,
      sourceIp: scenario === 'legitimate' ? '10.0.14.18' : '198.51.100.201',
      sourceLabel,
      endpoint: `/api/webhooks/${eventType.replace('.', '/')}`,
      isSimulated: true,
    });

    res.json(result);
  });

  app.post('/api/lab/replay-test', async (req, res) => {
    const action = String(req.body?.action ?? 'send_original'); // send_original | replay_last | tampered_replay | expired_timestamp
    const nonce =
      typeof req.body?.nonce === 'string' && req.body.nonce.trim()
        ? req.body.nonce.trim()
        : `nonce_pay_${crypto.randomBytes(5).toString('hex')}`;
    const orderId = String(req.body?.orderId ?? 'ORD-2026-5042');
    const amountCents = Number(req.body?.amountCents ?? 18500);
    const nowSec = Math.floor(Date.now() / 1000);

    const payloadObj =
      action === 'tampered_replay'
        ? {
            operation: 'payment.refund',
            order_id: orderId,
            amount_cents: amountCents * 5,
            currency: 'USD',
            note: 'Tampered refund amount reusing captured nonce',
          }
        : {
            operation: 'payment.refund',
            order_id: orderId,
            amount_cents: amountCents,
            currency: 'USD',
          };

    const timestampHeader =
      action === 'expired_timestamp' ? String(nowSec - 1200) : String(nowSec);

    const labelMap: Record<string, string> = {
      send_original: 'Security Lab · Legitimate Original Request',
      replay_last: 'Security Lab · Replayed Identical Request',
      tampered_replay: 'Security Lab · Tampered Payload Nonce Replay',
      expired_timestamp: 'Security Lab · Expired Timestamp Replay',
    };

    const result = await gateway.processReplayProtectedRequest({
      rawBody: JSON.stringify(payloadObj),
      parsedBody: payloadObj,
      requestId: `lab_rp_${crypto.randomBytes(5).toString('hex')}`,
      nonce,
      timestampHeader,
      sourceIp: action === 'send_original' ? '10.0.14.21' : '203.0.113.149',
      sourceLabel: labelMap[action] ?? 'Security Lab · Replay Probe',
      endpoint: '/api/payments/refund',
      isSimulated: true,
    });

    res.json(result);
  });

  app.post('/api/lab/prompt-test', async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt : '';
    const scenarioLabel =
      typeof req.body?.scenarioLabel === 'string' && req.body.scenarioLabel.trim()
        ? req.body.scenarioLabel.trim()
        : 'Security Lab · Prompt Inspection';

    if (!prompt.trim()) {
      res.status(400).json({ error: 'Prompt text is required for inspection.' });
      return;
    }

    const result = await gateway.processPromptRequest({
      prompt,
      conversationId: `lab_conv_${crypto.randomBytes(4).toString('hex')}`,
      sourceIp: '198.51.100.92',
      sourceLabel: scenarioLabel,
      endpoint: '/api/ai/support/chat',
      isSimulated: true,
    });

    res.json(result);
  });

  // --- Frontend Serving (Vite Middleware in Dev, Static Dist in Prod) ---
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd || !fs.existsSync(distDir)) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('/{*path}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AutoShield AI Security Gateway & SOC listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AutoShield AI server:', err);
  process.exit(1);
});
