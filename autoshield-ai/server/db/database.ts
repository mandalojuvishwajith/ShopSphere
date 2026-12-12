import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  AnalyticsPayload,
  GatewayConfig,
  OverviewMetrics,
  ProtectionMode,
  SecurityDecision,
  SecurityEventRecord,
  Severity,
  ThreatCategory,
} from '../../src/types/security';
import type { NonceRecord, NonceStore } from '../security/replayDetector';

const DEFAULT_CONFIG: GatewayConfig = {
  autoshieldEnabled: true,
  protectionMode: 'protected',
  webhookTimestampToleranceSec: 300,
  nonceTtlSec: 600,
  blockThreshold: 70,
  quarantineThreshold: 45,
  aiAssistEnabled: true,
  shopsphereApiUrl: process.env.SHOPSPHERE_API_URL?.trim() || '',
  n8nWebhookUrl: process.env.N8N_WEBHOOK_URL?.trim() || '',
  allowedOrigins: ['shopsphere-fastapi', 'n8n-automation', 'shopsphere-checkout'],
  allowedEventTypes: [
    'order.created',
    'order.updated',
    'payment.captured',
    'payment.refunded',
    'inventory.adjusted',
    'support.ticket.created',
    'n8n.workflow.trigger',
  ],
  updatedAt: new Date().toISOString(),
};

interface EventRow {
  id: string;
  timestamp: string;
  source_ip: string;
  source_label: string;
  target_endpoint: string;
  http_method: string;
  threat_category: ThreatCategory;
  attack_subtype: string;
  risk_score: number;
  severity: Severity;
  decision: SecurityDecision;
  mode_at_time: ProtectionMode;
  autoshield_enabled: number;
  is_simulated: number;
  summary: string;
  explainability_json: string;
  request_id: string;
  nonce: string | null;
  latency_ms: number;
  payload_preview: string;
  ai_analysis_json: string | null;
  downstream_json: string | null;
}

interface NonceRow {
  nonce: string;
  request_id: string;
  endpoint: string;
  first_seen_at: number;
  expires_at: number;
  payload_hash: string;
  hit_count: number;
}

interface AuditRow {
  id: string;
  timestamp: string;
  endpoint: string;
  action: string;
  mode: ProtectionMode;
  accepted: number;
  status_code: number;
  detail: string;
}

export class AutoShieldDatabase implements NonceStore {
  private readonly db: DatabaseSync;
  public readonly dbPath: string;

  constructor(dbPath?: string) {
    const resolvedPath =
      dbPath ??
      (process.env.AUTOSHIELD_DB_PATH?.trim() || path.resolve(process.cwd(), 'autoshield.db'));
    fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
    this.dbPath = resolvedPath;
    this.db = new DatabaseSync(resolvedPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA synchronous = NORMAL;');
    this.db.exec('PRAGMA busy_timeout = 5000;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS security_events (
        id TEXT PRIMARY KEY,
        timestamp TEXT NOT NULL,
        source_ip TEXT NOT NULL,
        source_label TEXT NOT NULL,
        target_endpoint TEXT NOT NULL,
        http_method TEXT NOT NULL,
        threat_category TEXT NOT NULL,
        attack_subtype TEXT NOT NULL,
        risk_score INTEGER NOT NULL,
        severity TEXT NOT NULL,
        decision TEXT NOT NULL,
        mode_at_time TEXT NOT NULL,
        autoshield_enabled INTEGER NOT NULL,
        is_simulated INTEGER NOT NULL DEFAULT 0,
        summary TEXT NOT NULL,
        explainability_json TEXT NOT NULL,
        request_id TEXT NOT NULL,
        nonce TEXT,
        latency_ms INTEGER NOT NULL,
        payload_preview TEXT NOT NULL,
        ai_analysis_json TEXT,
        downstream_json TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_events_timestamp ON security_events(timestamp DESC);
      CREATE INDEX IF NOT EXISTS idx_events_category ON security_events(threat_category);
      CREATE INDEX IF NOT EXISTS idx_events_decision ON security_events(decision);

      CREATE TABLE IF NOT EXISTS replay_nonces (
        nonce TEXT PRIMARY KEY,
        request_id TEXT NOT NULL,
        endpoint TEXT NOT NULL,
        first_seen_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        payload_hash TEXT NOT NULL,
        hit_count INTEGER NOT NULL DEFAULT 1
      );

      CREATE INDEX IF NOT EXISTS idx_nonces_expires ON replay_nonces(expires_at);

      CREATE TABLE IF NOT EXISTS gateway_config (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS shopsphere_audit_log (
        id TEXT PRIMARY KEY,
        timestamp TEXT NOT NULL,
        endpoint TEXT NOT NULL,
        action TEXT NOT NULL,
        mode TEXT NOT NULL,
        accepted INTEGER NOT NULL,
        status_code INTEGER NOT NULL,
        detail TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON shopsphere_audit_log(timestamp DESC);
    `);

    // Ensure default config exists
    const existing = this.db
      .prepare('SELECT value FROM gateway_config WHERE key = ?')
      .get('main') as { value: string } | undefined;

    if (!existing) {
      const now = new Date().toISOString();
      this.db
        .prepare('INSERT INTO gateway_config (key, value, updated_at) VALUES (?, ?, ?)')
        .run('main', JSON.stringify({ ...DEFAULT_CONFIG, updatedAt: now }), now);
    }
  }

  getConfig(): GatewayConfig {
    const row = this.db
      .prepare('SELECT value FROM gateway_config WHERE key = ?')
      .get('main') as { value: string } | undefined;
    const base = row
      ? (() => {
          try {
            return { ...DEFAULT_CONFIG, ...(JSON.parse(row.value) as Partial<GatewayConfig>) };
          } catch {
            return { ...DEFAULT_CONFIG };
          }
        })()
      : { ...DEFAULT_CONFIG };
    if (!base.shopsphereApiUrl && process.env.SHOPSPHERE_API_URL?.trim()) {
      base.shopsphereApiUrl = process.env.SHOPSPHERE_API_URL.trim();
    }
    if (!base.n8nWebhookUrl && process.env.N8N_WEBHOOK_URL?.trim()) {
      base.n8nWebhookUrl = process.env.N8N_WEBHOOK_URL.trim();
    }
    return base;
  }

  updateConfig(patch: Partial<GatewayConfig>): GatewayConfig {
    const current = this.getConfig();
    const next: GatewayConfig = {
      ...current,
      ...patch,
      webhookTimestampToleranceSec: Math.max(
        30,
        Math.min(3600, Number(patch.webhookTimestampToleranceSec ?? current.webhookTimestampToleranceSec)),
      ),
      nonceTtlSec: Math.max(60, Math.min(86400, Number(patch.nonceTtlSec ?? current.nonceTtlSec))),
      blockThreshold: Math.max(40, Math.min(98, Number(patch.blockThreshold ?? current.blockThreshold))),
      quarantineThreshold: Math.max(
        20,
        Math.min(85, Number(patch.quarantineThreshold ?? current.quarantineThreshold)),
      ),
      updatedAt: new Date().toISOString(),
    };
    if (next.quarantineThreshold >= next.blockThreshold) {
      next.quarantineThreshold = Math.max(20, next.blockThreshold - 15);
    }
    this.db
      .prepare(
        'INSERT INTO gateway_config (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
      )
      .run('main', JSON.stringify(next), next.updatedAt);
    return next;
  }

  // NonceStore interface
  get(nonce: string): NonceRecord | null {
    const row = this.db
      .prepare(
        'SELECT nonce, request_id, endpoint, first_seen_at, expires_at, payload_hash, hit_count FROM replay_nonces WHERE nonce = ?',
      )
      .get(nonce) as NonceRow | undefined;
    if (!row) return null;
    return {
      nonce: row.nonce,
      requestId: row.request_id,
      endpoint: row.endpoint,
      firstSeenAt: row.first_seen_at,
      expiresAt: row.expires_at,
      payloadHash: row.payload_hash,
      hitCount: row.hit_count,
    };
  }

  insert(record: NonceRecord): void {
    this.db
      .prepare(
        'INSERT OR REPLACE INTO replay_nonces (nonce, request_id, endpoint, first_seen_at, expires_at, payload_hash, hit_count) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .run(
        record.nonce,
        record.requestId,
        record.endpoint,
        record.firstSeenAt,
        record.expiresAt,
        record.payloadHash,
        record.hitCount,
      );
  }

  incrementHit(nonce: string): number {
    this.db.prepare('UPDATE replay_nonces SET hit_count = hit_count + 1 WHERE nonce = ?').run(nonce);
    const row = this.db
      .prepare('SELECT hit_count FROM replay_nonces WHERE nonce = ?')
      .get(nonce) as { hit_count: number } | undefined;
    return row?.hit_count ?? 1;
  }

  purgeExpired(nowMs: number): number {
    const result = this.db.prepare('DELETE FROM replay_nonces WHERE expires_at <= ?').run(nowMs);
    return Number(result.changes ?? 0);
  }

  countActiveNonces(): number {
    const now = Date.now();
    const row = this.db
      .prepare('SELECT COUNT(*) as cnt FROM replay_nonces WHERE expires_at > ?')
      .get(now) as { cnt: number };
    return Number(row?.cnt ?? 0);
  }

  insertEvent(event: SecurityEventRecord): void {
    this.db
      .prepare(
        `INSERT INTO security_events (
          id, timestamp, source_ip, source_label, target_endpoint, http_method,
          threat_category, attack_subtype, risk_score, severity, decision,
          mode_at_time, autoshield_enabled, is_simulated, summary, explainability_json,
          request_id, nonce, latency_ms, payload_preview, ai_analysis_json, downstream_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        event.id,
        event.timestamp,
        event.sourceIp,
        event.sourceLabel,
        event.targetEndpoint,
        event.httpMethod,
        event.threatCategory,
        event.attackSubtype,
        event.riskScore,
        event.severity,
        event.decision,
        event.modeAtTime,
        event.autoshieldEnabledAtTime ? 1 : 0,
        event.isSimulated ? 1 : 0,
        event.summary,
        JSON.stringify(event.explainability),
        event.requestId,
        event.nonce,
        event.latencyMs,
        event.payloadPreview,
        event.aiAnalysis ? JSON.stringify(event.aiAnalysis) : null,
        event.downstreamResult ? JSON.stringify(event.downstreamResult) : null,
      );
  }

  private mapRow(row: EventRow): SecurityEventRecord {
    return {
      id: row.id,
      timestamp: row.timestamp,
      sourceIp: row.source_ip,
      sourceLabel: row.source_label,
      targetEndpoint: row.target_endpoint,
      httpMethod: row.http_method,
      threatCategory: row.threat_category,
      attackSubtype: row.attack_subtype,
      riskScore: row.risk_score,
      severity: row.severity,
      decision: row.decision,
      modeAtTime: row.mode_at_time,
      autoshieldEnabledAtTime: row.autoshield_enabled === 1,
      isSimulated: row.is_simulated === 1,
      summary: row.summary,
      explainability: JSON.parse(row.explainability_json),
      requestId: row.request_id,
      nonce: row.nonce,
      latencyMs: row.latency_ms,
      payloadPreview: row.payload_preview,
      aiAnalysis: row.ai_analysis_json ? JSON.parse(row.ai_analysis_json) : null,
      downstreamResult: row.downstream_json ? JSON.parse(row.downstream_json) : null,
    };
  }

  listEvents(filters?: {
    category?: string;
    decision?: string;
    severity?: string;
    search?: string;
    limit?: number;
  }): SecurityEventRecord[] {
    const clauses: string[] = [];
    const params: Array<string | number> = [];

    if (filters?.category && filters.category !== 'all') {
      clauses.push('threat_category = ?');
      params.push(filters.category);
    }
    if (filters?.decision && filters.decision !== 'all') {
      clauses.push('decision = ?');
      params.push(filters.decision);
    }
    if (filters?.severity && filters.severity !== 'all') {
      clauses.push('severity = ?');
      params.push(filters.severity);
    }
    if (filters?.search && filters.search.trim()) {
      const q = `%${filters.search.trim()}%`;
      clauses.push(
        '(summary LIKE ? OR target_endpoint LIKE ? OR attack_subtype LIKE ? OR request_id LIKE ? OR source_label LIKE ?)',
      );
      params.push(q, q, q, q, q);
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const limit = Math.max(1, Math.min(250, filters?.limit ?? 100));
    params.push(limit);

    const rows = this.db
      .prepare(`SELECT * FROM security_events ${where} ORDER BY timestamp DESC LIMIT ?`)
      .all(...params) as unknown as EventRow[];

    return rows.map((r) => this.mapRow(r));
  }

  countEvents(): number {
    const row = this.db.prepare('SELECT COUNT(*) as cnt FROM security_events').get() as { cnt: number };
    return Number(row?.cnt ?? 0);
  }

  insertAuditLog(entry: {
    id: string;
    timestamp: string;
    endpoint: string;
    action: string;
    mode: ProtectionMode;
    accepted: boolean;
    statusCode: number;
    detail: string;
  }): void {
    this.db
      .prepare(
        'INSERT INTO shopsphere_audit_log (id, timestamp, endpoint, action, mode, accepted, status_code, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .run(
        entry.id,
        entry.timestamp,
        entry.endpoint,
        entry.action,
        entry.mode,
        entry.accepted ? 1 : 0,
        entry.statusCode,
        entry.detail,
      );
  }

  listAuditLogs(limit = 30): Array<{
    id: string;
    timestamp: string;
    endpoint: string;
    action: string;
    mode: ProtectionMode;
    accepted: boolean;
    statusCode: number;
    detail: string;
  }> {
    const rows = this.db
      .prepare('SELECT * FROM shopsphere_audit_log ORDER BY timestamp DESC LIMIT ?')
      .all(limit) as unknown as AuditRow[];
    return rows.map((r) => ({
      id: r.id,
      timestamp: r.timestamp,
      endpoint: r.endpoint,
      action: r.action,
      mode: r.mode,
      accepted: r.accepted === 1,
      statusCode: r.status_code,
      detail: r.detail,
    }));
  }

  getAnalytics(): AnalyticsPayload {
    const allEvents = this.listEvents({ limit: 250 });
    const byCategory: Record<ThreatCategory, number> = {
      webhook_spoofing: 0,
      replay_attack: 0,
      prompt_injection: 0,
      request_validation: 0,
      benign: 0,
    };
    const bySeverity: Record<Severity, number> = {
      info: 0,
      low: 0,
      medium: 0,
      high: 0,
      critical: 0,
    };
    const byDecision: Record<SecurityDecision, number> = {
      ALLOW: 0,
      BLOCK: 0,
      QUARANTINE: 0,
      ALERT: 0,
      BYPASSED_VULNERABLE: 0,
    };

    let riskSum = 0;
    let latencySum = 0;
    let threatsDetected = 0;

    for (const ev of allEvents) {
      byCategory[ev.threatCategory] = (byCategory[ev.threatCategory] ?? 0) + 1;
      bySeverity[ev.severity] = (bySeverity[ev.severity] ?? 0) + 1;
      byDecision[ev.decision] = (byDecision[ev.decision] ?? 0) + 1;
      riskSum += ev.riskScore;
      latencySum += ev.latencyMs;
      if (ev.threatCategory !== 'benign' || ev.riskScore >= 40) {
        threatsDetected += 1;
      }
    }

    const total = allEvents.length;
    const blocked = byDecision.BLOCK;
    const quarantined = byDecision.QUARANTINE;
    const bypassed = byDecision.BYPASSED_VULNERABLE;
    const allowed = byDecision.ALLOW;
    const detectionRate = total > 0 ? Math.round((threatsDetected / total) * 1000) / 10 : 0;
    const blockRate =
      threatsDetected > 0 ? Math.round(((blocked + quarantined) / threatsDetected) * 1000) / 10 : 100;

    const metrics: OverviewMetrics = {
      totalRequests: total,
      threatsDetected,
      attacksBlocked: blocked,
      attacksQuarantined: quarantined,
      bypassedInVulnerableMode: bypassed,
      legitimateAllowed: allowed,
      detectionRate,
      blockRate,
      avgRiskScore: total > 0 ? Math.round((riskSum / total) * 10) / 10 : 0,
      avgLatencyMs: total > 0 ? Math.round((latencySum / total) * 10) / 10 : 0,
      activeNonces: this.countActiveNonces(),
      byCategory,
      bySeverity,
      byDecision,
    };

    // Group chronologically into up to 10 sequence/time buckets for chart clarity
    const chronological = [...allEvents].reverse();
    const bucketSize = Math.max(1, Math.ceil(chronological.length / 8));
    const timeline: AnalyticsPayload['timeline'] = [];
    for (let i = 0; i < chronological.length; i += bucketSize) {
      const slice = chronological.slice(i, i + bucketSize);
      const ts = new Date(slice[slice.length - 1].timestamp);
      const label = `${String(ts.getHours()).padStart(2, '0')}:${String(ts.getMinutes()).padStart(2, '0')}:${String(ts.getSeconds()).padStart(2, '0')}`;
      timeline.push({
        bucket: label,
        allowed: slice.filter((e) => e.decision === 'ALLOW' || e.decision === 'ALERT').length,
        blocked: slice.filter((e) => e.decision === 'BLOCK').length,
        quarantined: slice.filter((e) => e.decision === 'QUARANTINE').length,
        bypassed: slice.filter((e) => e.decision === 'BYPASSED_VULNERABLE').length,
        avgRisk: Math.round(slice.reduce((acc, e) => acc + e.riskScore, 0) / slice.length),
      });
    }

    const categoryMeta: Array<{ category: ThreatCategory; label: string }> = [
      { category: 'webhook_spoofing', label: 'Webhook Spoofing' },
      { category: 'replay_attack', label: 'Replay Attacks' },
      { category: 'prompt_injection', label: 'AI Prompt Injection' },
      { category: 'request_validation', label: 'Request Validation' },
      { category: 'benign', label: 'Legitimate Traffic' },
    ];

    const categoryBreakdown = categoryMeta.map(({ category, label }) => {
      const items = allEvents.filter((e) => e.threatCategory === category);
      return {
        category,
        label,
        total: items.length,
        blocked: items.filter((e) => e.decision === 'BLOCK' || e.decision === 'QUARANTINE').length,
        bypassed: items.filter((e) => e.decision === 'BYPASSED_VULNERABLE').length,
        avgRisk:
          items.length > 0
            ? Math.round(items.reduce((acc, e) => acc + e.riskScore, 0) / items.length)
            : 0,
      };
    });

    const recentHighRisk = allEvents.filter((e) => e.riskScore >= 45).slice(0, 8);

    return {
      metrics,
      timeline,
      categoryBreakdown,
      recentHighRisk,
    };
  }

  clearAllTelemetry(): void {
    this.db.exec('DELETE FROM security_events; DELETE FROM replay_nonces; DELETE FROM shopsphere_audit_log;');
  }
}
