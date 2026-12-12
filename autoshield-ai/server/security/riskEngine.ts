import type {
  AiThreatAssessment,
  GatewayConfig,
  SecurityDecision,
  Severity,
} from '../../src/types/security';

export interface RiskEvaluationInput {
  deterministicScore: number;
  aiAssessment: AiThreatAssessment | null;
  config: Pick<
    GatewayConfig,
    'autoshieldEnabled' | 'protectionMode' | 'blockThreshold' | 'quarantineThreshold'
  >;
}

export interface RiskEvaluationOutput {
  finalRiskScore: number;
  severity: Severity;
  decision: SecurityDecision;
  enforcedBy: 'deterministic_engine' | 'hybrid_ai_assisted' | 'vulnerable_passthrough';
}

export function classifySeverity(score: number): Severity {
  if (score >= 85) return 'critical';
  if (score >= 65) return 'high';
  if (score >= 40) return 'medium';
  if (score >= 18) return 'low';
  return 'info';
}

/**
 * Combines deterministic rule scores with optional AI semantic analysis.
 * Critical security invariant: AI can escalate a subtle attack or enrich explainability,
 * but can NEVER downgrade a deterministic high-risk detection.
 */
export function evaluateRiskAndDecision(input: RiskEvaluationInput): RiskEvaluationOutput {
  let finalScore = Math.max(0, Math.min(100, Math.round(input.deterministicScore)));
  let usedAiEscalation = false;

  if (input.aiAssessment?.used && input.aiAssessment.verdict) {
    const conf = Math.max(0, Math.min(1, input.aiAssessment.confidence ?? 0.5));
    if (input.aiAssessment.verdict === 'malicious') {
      const aiScore = Math.round(70 + conf * 28);
      if (aiScore > finalScore) {
        finalScore = aiScore;
        usedAiEscalation = true;
      }
    } else if (input.aiAssessment.verdict === 'suspicious') {
      const aiScore = Math.round(45 + conf * 22);
      if (aiScore > finalScore) {
        finalScore = aiScore;
        usedAiEscalation = true;
      }
    }
  }

  const severity = classifySeverity(finalScore);

  // Vulnerable Mode or Master Disabled: log full telemetry, allow controlled sandbox execution
  if (!input.config.autoshieldEnabled || input.config.protectionMode === 'vulnerable') {
    const decision: SecurityDecision =
      finalScore >= input.config.quarantineThreshold ? 'BYPASSED_VULNERABLE' : 'ALLOW';
    return {
      finalRiskScore: finalScore,
      severity,
      decision,
      enforcedBy: 'vulnerable_passthrough',
    };
  }

  // Protected Mode: enforce strict deterministic thresholds
  let decision: SecurityDecision = 'ALLOW';
  if (finalScore >= input.config.blockThreshold) {
    decision = 'BLOCK';
  } else if (finalScore >= input.config.quarantineThreshold) {
    decision = 'QUARANTINE';
  } else if (finalScore >= 25) {
    decision = 'ALERT';
  }

  return {
    finalRiskScore: finalScore,
    severity,
    decision,
    enforcedBy: usedAiEscalation ? 'hybrid_ai_assisted' : 'deterministic_engine',
  };
}
