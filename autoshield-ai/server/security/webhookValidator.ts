import crypto from 'node:crypto';
import type { ExplainabilityFactor } from '../../src/types/security';

export interface WebhookValidationInput {
  rawBody: string;
  parsedBody: Record<string, unknown> | null;
  signatureHeader: string | undefined;
  timestampHeader: string | undefined;
  originHeader: string | undefined;
  eventTypeHeader: string | undefined;
  sharedSecret: string;
  toleranceSec: number;
  allowedOrigins: string[];
  allowedEventTypes: string[];
  nowMs?: number;
}

export interface WebhookValidationResult {
  valid: boolean;
  riskPoints: number;
  attackSubtype: string;
  summary: string;
  factors: ExplainabilityFactor[];
  expectedSignaturePreview: string;
}

/**
 * Generates an HMAC-SHA256 signature over `${timestamp}.${rawBody}`
 * matching standard Stripe/ShopSphere webhook signing conventions.
 */
export function computeWebhookSignature(
  rawBody: string,
  timestamp: string,
  sharedSecret: string,
): string {
  const signingPayload = `${timestamp}.${rawBody}`;
  const digest = crypto
    .createHmac('sha256', sharedSecret)
    .update(signingPayload, 'utf8')
    .digest('hex');
  return `sha256=${digest}`;
}

function timingSafeHexCompare(provided: string, expected: string): boolean {
  const normalizedProvided = provided.trim();
  const normalizedExpected = expected.trim();
  const bufA = Buffer.from(normalizedProvided, 'utf8');
  const bufB = Buffer.from(normalizedExpected, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function validateWebhookRequest(input: WebhookValidationInput): WebhookValidationResult {
  const factors: ExplainabilityFactor[] = [];
  let riskPoints = 0;
  let attackSubtype = 'verified_webhook';
  const nowSec = Math.floor((input.nowMs ?? Date.now()) / 1000);

  // 1. Structural JSON payload validation
  if (!input.parsedBody || typeof input.parsedBody !== 'object' || Array.isArray(input.parsedBody)) {
    riskPoints += 30;
    attackSubtype = 'malformed_webhook_payload';
    factors.push({
      ruleId: 'WH-001',
      label: 'JSON Payload Integrity',
      points: 30,
      status: 'fail',
      detail: 'Webhook body is missing or not a valid JSON object.',
    });
  } else {
    factors.push({
      ruleId: 'WH-001',
      label: 'JSON Payload Integrity',
      points: 0,
      status: 'pass',
      detail: `Parsed valid ShopSphere webhook object (${Object.keys(input.parsedBody).length} top-level fields).`,
    });
  }

  // 2. Timestamp presence & freshness check
  const rawTs = (input.timestampHeader ?? '').trim();
  const parsedTs = Number(rawTs);
  if (!rawTs || !Number.isFinite(parsedTs) || parsedTs <= 0) {
    riskPoints += 35;
    attackSubtype = 'missing_webhook_timestamp';
    factors.push({
      ruleId: 'WH-002',
      label: 'Timestamp Header Validation',
      points: 35,
      status: 'fail',
      detail: 'X-AutoShield-Timestamp header is missing or non-numeric.',
    });
  } else {
    const skewSec = Math.abs(nowSec - parsedTs);
    if (skewSec > input.toleranceSec) {
      riskPoints += 45;
      attackSubtype = 'stale_webhook_timestamp';
      factors.push({
        ruleId: 'WH-002',
        label: 'Timestamp Freshness Window',
        points: 45,
        status: 'fail',
        detail: `Timestamp skew of ${skewSec}s exceeds allowed ${input.toleranceSec}s tolerance window.`,
      });
    } else {
      factors.push({
        ruleId: 'WH-002',
        label: 'Timestamp Freshness Window',
        points: 0,
        status: 'pass',
        detail: `Timestamp verified within ${skewSec}s of gateway clock (limit ${input.toleranceSec}s).`,
      });
    }
  }

  // 3. HMAC-SHA256 signature verification
  const expectedSig = computeWebhookSignature(
    input.rawBody,
    rawTs || String(nowSec),
    input.sharedSecret,
  );
  const expectedPreview = `${expectedSig.slice(0, 19)}…${expectedSig.slice(-6)}`;

  if (!input.signatureHeader || !input.signatureHeader.trim()) {
    riskPoints += 85;
    attackSubtype = 'unsigned_webhook_spoof';
    factors.push({
      ruleId: 'WH-003',
      label: 'HMAC-SHA256 Signature Presence',
      points: 85,
      status: 'fail',
      detail: 'Missing X-AutoShield-Signature header — unauthenticated webhook caller.',
    });
  } else if (!/^sha256=[a-fA-F0-9]{64}$/.test(input.signatureHeader.trim())) {
    riskPoints += 85;
    attackSubtype = 'malformed_hmac_signature';
    factors.push({
      ruleId: 'WH-003',
      label: 'HMAC-SHA256 Signature Format',
      points: 85,
      status: 'fail',
      detail: 'Signature header does not conform to required sha256=<64-hex> digest format.',
    });
  } else if (!timingSafeHexCompare(input.signatureHeader, expectedSig)) {
    riskPoints += 90;
    attackSubtype = 'forged_hmac_signature';
    factors.push({
      ruleId: 'WH-003',
      label: 'HMAC-SHA256 Cryptographic Verification',
      points: 90,
      status: 'fail',
      detail: 'Timing-safe HMAC-SHA256 digest comparison failed — payload forged or signed with wrong secret.',
    });
  } else {
    factors.push({
      ruleId: 'WH-003',
      label: 'HMAC-SHA256 Cryptographic Verification',
      points: 0,
      status: 'pass',
      detail: `Timing-safe HMAC-SHA256 digest matched shared secret (${expectedPreview}).`,
    });
  }

  // 4. Origin allowlist check
  const origin = (input.originHeader ?? '').trim();
  if (!origin) {
    riskPoints += 20;
    if (attackSubtype === 'verified_webhook') attackSubtype = 'unverified_webhook_origin';
    factors.push({
      ruleId: 'WH-004',
      label: 'Webhook Origin Verification',
      points: 20,
      status: 'warn',
      detail: 'Missing X-ShopSphere-Origin header.',
    });
  } else if (!input.allowedOrigins.includes(origin)) {
    riskPoints += 40;
    if (attackSubtype === 'verified_webhook') attackSubtype = 'unauthorized_webhook_origin';
    factors.push({
      ruleId: 'WH-004',
      label: 'Webhook Origin Allowlist',
      points: 40,
      status: 'fail',
      detail: `Origin "${origin}" is not registered in ShopSphere / n8n trusted origins.`,
    });
  } else {
    factors.push({
      ruleId: 'WH-004',
      label: 'Webhook Origin Allowlist',
      points: 0,
      status: 'pass',
      detail: `Origin "${origin}" matches registered automation source.`,
    });
  }

  // 5. Event type allowlist check
  const eventType = (input.eventTypeHeader ?? '').trim();
  if (!eventType || !input.allowedEventTypes.includes(eventType)) {
    riskPoints += 30;
    if (attackSubtype === 'verified_webhook') attackSubtype = 'disallowed_webhook_event';
    factors.push({
      ruleId: 'WH-005',
      label: 'ShopSphere Event Allowlist',
      points: 30,
      status: 'fail',
      detail: `Event type "${eventType || 'none'}" is not an authorized ShopSphere automation event.`,
    });
  } else {
    factors.push({
      ruleId: 'WH-005',
      label: 'ShopSphere Event Allowlist',
      points: 0,
      status: 'pass',
      detail: `Authorized ShopSphere event "${eventType}".`,
    });
  }

  const clampedRisk = Math.min(100, riskPoints);
  const valid = clampedRisk < 40;

  const summary = valid
    ? `Authenticated ShopSphere webhook "${eventType}" from ${origin} passed HMAC-SHA256 and freshness checks.`
    : `Webhook spoofing detected (${attackSubtype.replaceAll('_', ' ')}): rejected cryptographic or origin invariants.`;

  return {
    valid,
    riskPoints: clampedRisk,
    attackSubtype,
    summary,
    factors,
    expectedSignaturePreview: expectedPreview,
  };
}
