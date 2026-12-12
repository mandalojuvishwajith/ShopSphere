export type ProtectionMode = 'protected' | 'vulnerable';

export type ThreatCategory =
  | 'webhook_spoofing'
  | 'replay_attack'
  | 'prompt_injection'
  | 'request_validation'
  | 'benign';

export type Severity = 'info' | 'low' | 'medium' | 'high' | 'critical';

export type SecurityDecision =
  | 'ALLOW'
  | 'BLOCK'
  | 'QUARANTINE'
  | 'ALERT'
  | 'BYPASSED_VULNERABLE';

export interface ExplainabilityFactor {
  ruleId: string;
  label: string;
  points: number;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface AiThreatAssessment {
  used: boolean;
  model?: string;
  verdict?: 'benign' | 'suspicious' | 'malicious';
  confidence?: number;
  reasoning?: string;
  recommendedAction?: string;
  latencyMs?: number;
  error?: string;
}

export interface SecurityEventRecord {
  id: string;
  timestamp: string;
  sourceIp: string;
  sourceLabel: string;
  targetEndpoint: string;
  httpMethod: string;
  threatCategory: ThreatCategory;
  attackSubtype: string;
  riskScore: number;
  severity: Severity;
  decision: SecurityDecision;
  modeAtTime: ProtectionMode;
  autoshieldEnabledAtTime: boolean;
  isSimulated: boolean;
  summary: string;
  explainability: ExplainabilityFactor[];
  requestId: string;
  nonce: string | null;
  latencyMs: number;
  payloadPreview: string;
  aiAnalysis: AiThreatAssessment | null;
  downstreamResult?: {
    reachedShopSphere: boolean;
    statusCode: number;
    outcomeLabel: string;
    detail: string;
  } | null;
}

export interface GatewayConfig {
  autoshieldEnabled: boolean;
  protectionMode: ProtectionMode;
  webhookTimestampToleranceSec: number;
  nonceTtlSec: number;
  blockThreshold: number;
  quarantineThreshold: number;
  aiAssistEnabled: boolean;
  shopsphereApiUrl: string;
  n8nWebhookUrl: string;
  allowedOrigins: string[];
  allowedEventTypes: string[];
  updatedAt: string;
}

export interface OverviewMetrics {
  totalRequests: number;
  threatsDetected: number;
  attacksBlocked: number;
  attacksQuarantined: number;
  bypassedInVulnerableMode: number;
  legitimateAllowed: number;
  detectionRate: number;
  blockRate: number;
  avgRiskScore: number;
  avgLatencyMs: number;
  activeNonces: number;
  byCategory: Record<ThreatCategory, number>;
  bySeverity: Record<Severity, number>;
  byDecision: Record<SecurityDecision, number>;
}

export interface AnalyticsPayload {
  metrics: OverviewMetrics;
  timeline: Array<{
    bucket: string;
    allowed: number;
    blocked: number;
    quarantined: number;
    bypassed: number;
    avgRisk: number;
  }>;
  categoryBreakdown: Array<{
    category: ThreatCategory;
    label: string;
    total: number;
    blocked: number;
    bypassed: number;
    avgRisk: number;
  }>;
  recentHighRisk: SecurityEventRecord[];
}

export interface IntegrationComponentHealth {
  id: string;
  name: string;
  target: string;
  mode: 'live_external' | 'local_sandbox' | 'internal';
  status: 'healthy' | 'degraded' | 'unconfigured' | 'offline';
  latencyMs: number | null;
  detail: string;
  lastChecked: string;
}

export interface ShopSphereModelSecurityMap {
  model: string;
  category: 'Identity & Access' | 'Commerce Core' | 'Fulfillment & Inventory' | 'AI & Automation';
  sensitivity: 'Critical' | 'High' | 'Medium';
  protectedRoutes: string[];
  threatsMitigated: string[];
  piiPolicy: string;
}

export interface IntegrationStatusResponse {
  components: IntegrationComponentHealth[];
  models: ShopSphereModelSecurityMap[];
  recentAuditLogs: Array<{
    id: string;
    timestamp: string;
    endpoint: string;
    action: string;
    mode: ProtectionMode;
    accepted: boolean;
    statusCode: number;
    detail: string;
  }>;
  webhookSecretFingerprint: string;
}

export interface LabExecutionResponse {
  event: SecurityEventRecord;
  sandboxResponse: {
    statusCode: number;
    reachedEndpoint: boolean;
    outcome: string;
    body: Record<string, unknown>;
  };
}
