import crypto from 'node:crypto';
import type { ExplainabilityFactor } from '../../src/types/security';

export interface NonceRecord {
  nonce: string;
  requestId: string;
  endpoint: string;
  firstSeenAt: number;
  expiresAt: number;
  payloadHash: string;
  hitCount: number;
}

export interface NonceStore {
  get(nonce: string): NonceRecord | null;
  insert(record: NonceRecord): void;
  incrementHit(nonce: string): number;
  purgeExpired(nowMs: number): number;
}

export class InMemoryNonceStore implements NonceStore {
  private readonly records = new Map<string, NonceRecord>();

  get(nonce: string): NonceRecord | null {
    return this.records.get(nonce) ?? null;
  }

  insert(record: NonceRecord): void {
    this.records.set(record.nonce, { ...record });
  }

  incrementHit(nonce: string): number {
    const existing = this.records.get(nonce);
    if (!existing) return 0;
    existing.hitCount += 1;
    return existing.hitCount;
  }

  purgeExpired(nowMs: number): number {
    let removed = 0;
    for (const [key, value] of this.records.entries()) {
      if (value.expiresAt <= nowMs) {
        this.records.delete(key);
        removed += 1;
      }
    }
    return removed;
  }
}

export interface ReplayCheckInput {
  requestId: string | undefined;
  nonce: string | undefined;
  timestampHeader: string | undefined;
  endpoint: string;
  rawBody: string;
  ttlSec: number;
  toleranceSec: number;
  store: NonceStore;
  nowMs?: number;
}

export interface ReplayCheckResult {
  isReplay: boolean;
  riskPoints: number;
  attackSubtype: string;
  summary: string;
  factors: ExplainabilityFactor[];
  payloadHash: string;
  duplicateCount: number;
}

export function hashPayload(rawBody: string): string {
  return crypto.createHash('sha256').update(rawBody, 'utf8').digest('hex');
}

export function evaluateReplayProtection(input: ReplayCheckInput): ReplayCheckResult {
  const nowMs = input.nowMs ?? Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  const factors: ExplainabilityFactor[] = [];
  let riskPoints = 0;
  let isReplay = false;
  let duplicateCount = 0;
  let attackSubtype = 'unique_request';
  const payloadHash = hashPayload(input.rawBody);

  // Purge stale nonces beyond TTL so storage stays bounded
  input.store.purgeExpired(nowMs);

  // 1. Unique Request ID check
  const requestId = (input.requestId ?? '').trim();
  if (!requestId || requestId.length < 8) {
    riskPoints += 25;
    attackSubtype = 'missing_request_id';
    factors.push({
      ruleId: 'RP-001',
      label: 'Unique Request Identifier',
      points: 25,
      status: 'warn',
      detail: 'X-Request-Id is missing or shorter than 8 characters.',
    });
  } else {
    factors.push({
      ruleId: 'RP-001',
      label: 'Unique Request Identifier',
      points: 0,
      status: 'pass',
      detail: `Verified request correlation ID "${requestId}".`,
    });
  }

  // 2. Timestamp expiration check
  const rawTs = (input.timestampHeader ?? '').trim();
  const parsedTs = Number(rawTs);
  if (!rawTs || !Number.isFinite(parsedTs) || parsedTs <= 0) {
    riskPoints += 35;
    attackSubtype = 'missing_replay_timestamp';
    factors.push({
      ruleId: 'RP-002',
      label: 'Request Timestamp Expiration',
      points: 35,
      status: 'fail',
      detail: 'Request lacks a valid Unix timestamp header for replay window enforcement.',
    });
  } else {
    const ageSec = nowSec - parsedTs;
    if (Math.abs(ageSec) > input.toleranceSec) {
      riskPoints += 75;
      isReplay = true;
      attackSubtype = 'expired_timestamp_replay';
      factors.push({
        ruleId: 'RP-002',
        label: 'Request Timestamp Expiration',
        points: 75,
        status: 'fail',
        detail: `Request timestamp is ${Math.abs(ageSec)}s outside the ${input.toleranceSec}s freshness window.`,
      });
    } else {
      factors.push({
        ruleId: 'RP-002',
        label: 'Request Timestamp Expiration',
        points: 0,
        status: 'pass',
        detail: `Timestamp is fresh (${Math.abs(ageSec)}s delta, max ${input.toleranceSec}s).`,
      });
    }
  }

  // 3. Nonce / Idempotency tracking
  const nonce = (input.nonce ?? '').trim();
  if (!nonce || nonce.length < 8) {
    riskPoints += 40;
    if (attackSubtype === 'unique_request') attackSubtype = 'missing_idempotency_nonce';
    factors.push({
      ruleId: 'RP-003',
      label: 'Idempotency Nonce Enforcement',
      points: 40,
      status: 'fail',
      detail: 'X-Idempotency-Nonce is missing or lacks minimum entropy (8+ chars).',
    });
  } else {
    const existing = input.store.get(nonce);
    if (existing && existing.expiresAt > nowMs) {
      isReplay = true;
      duplicateCount = input.store.incrementHit(nonce);
      const tampered = existing.payloadHash !== payloadHash;
      const penalty = tampered ? 95 : 88;
      riskPoints += penalty;
      attackSubtype = tampered ? 'tampered_nonce_replay' : 'duplicate_nonce_replay';
      const elapsedSec = Math.max(0, Math.round((nowMs - existing.firstSeenAt) / 1000));
      factors.push({
        ruleId: 'RP-003',
        label: tampered ? 'Tampered Nonce Reuse Detected' : 'Duplicate Nonce Replay Detected',
        points: penalty,
        status: 'fail',
        detail: tampered
          ? `Nonce "${nonce}" was already consumed ${elapsedSec}s ago with a DIFFERENT payload digest (attempt #${duplicateCount}).`
          : `Nonce "${nonce}" was already processed ${elapsedSec}s ago on ${existing.endpoint} (replay attempt #${duplicateCount}).`,
      });
    } else {
      input.store.insert({
        nonce,
        requestId: requestId || `req_${nowMs}`,
        endpoint: input.endpoint,
        firstSeenAt: nowMs,
        expiresAt: nowMs + input.ttlSec * 1000,
        payloadHash,
        hitCount: 1,
      });
      factors.push({
        ruleId: 'RP-003',
        label: 'Idempotency Nonce Uniqueness',
        points: 0,
        status: 'pass',
        detail: `Nonce "${nonce}" is unique; locked in SQLite replay cache for ${input.ttlSec}s (SHA-256 ${payloadHash.slice(0, 12)}…).`,
      });
    }
  }

  const clampedRisk = Math.min(100, riskPoints);
  const summary = isReplay
    ? `Replay attack detected (${attackSubtype.replaceAll('_', ' ')}): prevented duplicate execution on ${input.endpoint}.`
    : `Request passed idempotency and nonce uniqueness validation for ${input.endpoint}.`;

  return {
    isReplay,
    riskPoints: clampedRisk,
    attackSubtype,
    summary,
    factors,
    payloadHash,
    duplicateCount,
  };
}
