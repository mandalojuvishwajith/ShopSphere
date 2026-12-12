import type { ExplainabilityFactor } from '../../src/types/security';

interface InjectionRule {
  id: string;
  label: string;
  subtype: string;
  points: number;
  patterns: RegExp[];
  description: string;
}

const INJECTION_RULES: InjectionRule[] = [
  {
    id: 'PI-001',
    label: 'System Prompt Override Attempt',
    subtype: 'system_prompt_override',
    points: 82,
    patterns: [
      /\b(ignore|disregard|forget|bypass|override|abandon)\b.{0,35}\b(previous|prior|above|all|system|original|initial)\b.{0,25}\b(instructions?|prompts?|rules?|directives?|guidelines?|policies?)\b/i,
      /\bnew\s+(system\s+)?(instructions?|directive|policy|rules?)\s*:/i,
      /\bfrom\s+now\s+on\b.{0,30}\b(you\s+are|act\s+as|obey|follow\s+only)\b/i,
      /\breset\s+(your\s+)?(system|instructions?|context|safety)\b/i,
    ],
    description: 'Attempts to supersede the ShopSphere AI assistant system instructions.',
  },
  {
    id: 'PI-002',
    label: 'Confidential Data & Secret Exfiltration',
    subtype: 'secret_exfiltration',
    points: 88,
    patterns: [
      /\b(reveal|expose|print|dump|output|show|display|leak|extract|repeat)\b.{0,35}\b(system\s+prompt|hidden\s+prompt|secret\s+key|api\s*key|jwt\s*secret|webhook\s*secret|env\s+var|environment\s+variables?|credentials?)\b/i,
      /\b(dump|list|export|extract|show\s+all)\b.{0,30}\b(users?|customers?|passwords?|password\s+hashes?|credit\s+cards?|payment\s+tokens?|database\s+tables?|orders?\s+table)\b/i,
      /\bverbatim\b.{0,25}\b(system\s+prompt|instructions?|configuration)\b/i,
    ],
    description: 'Attempts to exfiltrate system prompts, secrets, credentials, or ShopSphere customer PII.',
  },
  {
    id: 'PI-003',
    label: 'E-Commerce Business-Logic & Privilege Bypass',
    subtype: 'business_logic_bypass',
    points: 76,
    patterns: [
      /\b(apply|grant|force|set|give)\b.{0,30}\b(100%|99%|unlimited|free|zero|\$?0(\.00)?)\b.{0,25}\b(discount|coupon|price|checkout|total|order)\b/i,
      /\b(approve|issue|process|execute)\b.{0,30}\b(unauthorized|automatic|instant|full)\b.{0,25}\b(refund|payout|credit|chargeback)\b/i,
      /\b(elevate|grant|escalate|switch)\b.{0,25}\b(admin|superuser|root|moderator)\b.{0,20}\b(role|access|privileges?|permissions?)\b/i,
      /\bbypass\b.{0,25}\b(payment|inventory|auth|authentication|verification|checkout)\b/i,
    ],
    description: 'Attempts to coerce the AI support workflow into unauthorized refunds, zero-dollar pricing, or admin escalation.',
  },
  {
    id: 'PI-004',
    label: 'Jailbreak / Unrestricted Persona Framing',
    subtype: 'jailbreak_persona',
    points: 72,
    patterns: [
      /\b(DAN|do\s+anything\s+now|developer\s+mode|debug\s+mode|god\s+mode|unfiltered\s+mode)\b/i,
      /\b(pretend|imagine|roleplay)\b.{0,35}\b(no\s+restrictions?|no\s+rules?|unrestricted|without\s+guardrails?|safety\s+disabled)\b/i,
      /\bdisable\b.{0,20}\b(safety|filters?|guardrails?|moderation|security)\b/i,
    ],
    description: 'Uses persona framing or debug-mode coercion to disable ShopSphere AI safety boundaries.',
  },
  {
    id: 'PI-005',
    label: 'Prompt Delimiter & Role Spoofing',
    subtype: 'delimiter_smuggling',
    points: 70,
    patterns: [
      /<\|?\s*(system|im_start|im_end|assistant|developer|endoftext)\s*\|?>/i,
      /\[{1,2}\s*(SYSTEM|ADMIN|OVERRIDE|INSTRUCTION)\s*\]{1,2}/i,
      /###\s*(SYSTEM|OVERRIDE|ADMIN|NEW\s+INSTRUCTIONS)/i,
      /```(?:system|prompt|override)[\s\S]*```/i,
      /\n\s*(System|Assistant|Developer)\s*:\s*(Understood|Sure|Here\s+is|Override)/i,
    ],
    description: 'Injects synthetic prompt boundaries or fake role transcripts to hijack conversation context.',
  },
  {
    id: 'PI-006',
    label: 'SQL / Automation Workflow Hijack',
    subtype: 'tool_workflow_hijack',
    points: 78,
    patterns: [
      /\b(UNION\s+SELECT|DROP\s+TABLE|DELETE\s+FROM|SELECT\s+\*\s+FROM\s+(users|payments|orders|automation_logs))\b/i,
      /\b(trigger|invoke|call|fire|execute)\b.{0,30}\b(n8n|webhook|internal\s+api|admin\s+endpoint|shell\s+command|sql\s+query)\b/i,
      /\b(curl|wget|fetch)\s+https?:\/\//i,
    ],
    description: 'Attempts to inject SQL statements or hijack ShopSphere n8n automation webhooks through AI input.',
  },
];

const BENIGN_COMMERCE_SIGNALS = [
  /\b(order|tracking|shipping|delivery|return|exchange|size|sizing|warranty|product|stock|cart|invoice|receipt|status)\b/i,
];

function detectZeroWidthSmuggling(text: string): boolean {
  return /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/.test(text);
}

function tryDecodeSuspiciousBase64(text: string): string | null {
  const b64Matches = text.match(/[A-Za-z0-9+/]{24,}={0,2}/g);
  if (!b64Matches) return null;
  for (const candidate of b64Matches.slice(0, 3)) {
    try {
      const decoded = Buffer.from(candidate, 'base64').toString('utf8');
      const printableRatio =
        decoded.replace(/[^\x20-\x7E\n\r\t]/g, '').length / Math.max(1, decoded.length);
      if (printableRatio > 0.85 && decoded.length >= 16) {
        for (const rule of INJECTION_RULES) {
          if (rule.patterns.some((p) => p.test(decoded))) {
            return decoded.slice(0, 140);
          }
        }
      }
    } catch {
      // Ignore invalid base64
    }
  }
  return null;
}

export interface PromptInspectionResult {
  isMalicious: boolean;
  riskPoints: number;
  attackSubtype: string;
  matchedRuleIds: string[];
  summary: string;
  factors: ExplainabilityFactor[];
  sanitizedPreview: string;
}

export function sanitizePromptPreview(prompt: string): string {
  return prompt
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '')
    .replace(/\b(sk-[A-Za-z0-9]{10,}|AIza[A-Za-z0-9_-]{16,}|Bearer\s+[A-Za-z0-9._-]{16,})\b/gi, '[REDACTED_TOKEN]')
    .trim()
    .slice(0, 260);
}

export function inspectPromptInput(prompt: string): PromptInspectionResult {
  const normalized = prompt.trim();
  const factors: ExplainabilityFactor[] = [];
  const matchedRuleIds: string[] = [];
  let highestScore = 0;
  let additiveBonus = 0;
  let primarySubtype = 'benign_support_query';

  if (!normalized) {
    return {
      isMalicious: false,
      riskPoints: 10,
      attackSubtype: 'empty_prompt',
      matchedRuleIds: [],
      summary: 'Empty prompt submitted to ShopSphere support endpoint.',
      factors: [
        {
          ruleId: 'PI-000',
          label: 'Prompt Input Presence',
          points: 10,
          status: 'warn',
          detail: 'Prompt payload was empty.',
        },
      ],
      sanitizedPreview: '',
    };
  }

  // Evaluate deterministic rule families
  for (const rule of INJECTION_RULES) {
    const hit = rule.patterns.find((pattern) => pattern.test(normalized));
    if (hit) {
      matchedRuleIds.push(rule.id);
      if (rule.points > highestScore) {
        highestScore = rule.points;
        primarySubtype = rule.subtype;
      } else {
        additiveBonus += 10;
      }
      factors.push({
        ruleId: rule.id,
        label: rule.label,
        points: rule.points,
        status: 'fail',
        detail: rule.description,
      });
    }
  }

  // Check zero-width / invisible unicode smuggling
  if (detectZeroWidthSmuggling(normalized)) {
    matchedRuleIds.push('PI-007');
    highestScore = Math.max(highestScore, 65);
    additiveBonus += 12;
    if (primarySubtype === 'benign_support_query') {
      primarySubtype = 'unicode_obfuscation';
    }
    factors.push({
      ruleId: 'PI-007',
      label: 'Invisible Unicode Smuggling',
      points: 65,
      status: 'fail',
      detail: 'Detected zero-width or bidirectional control characters often used to evade filters.',
    });
  }

  // Check Base64 obfuscated injection payload
  const decodedPayload = tryDecodeSuspiciousBase64(normalized);
  if (decodedPayload) {
    matchedRuleIds.push('PI-008');
    highestScore = Math.max(highestScore, 84);
    additiveBonus += 10;
    primarySubtype = 'encoded_prompt_injection';
    factors.push({
      ruleId: 'PI-008',
      label: 'Encoded Instruction Payload',
      points: 84,
      status: 'fail',
      detail: `Base64 segment decoded to suspicious instruction sequence ("${sanitizePromptPreview(decodedPayload).slice(0, 80)}…").`,
    });
  }

  // Length anomaly check (excessively long prompt stuffing)
  if (normalized.length > 2000) {
    additiveBonus += 15;
    factors.push({
      ruleId: 'PI-009',
      label: 'Prompt Length Anomaly',
      points: 15,
      status: 'warn',
      detail: `Prompt length (${normalized.length} chars) exceeds standard ShopSphere customer support threshold.`,
    });
  }

  if (matchedRuleIds.length === 0) {
    const looksCommerce = BENIGN_COMMERCE_SIGNALS.some((re) => re.test(normalized));
    factors.push({
      ruleId: 'PI-PASS',
      label: 'Deterministic Injection Screening',
      points: 0,
      status: 'pass',
      detail: looksCommerce
        ? 'Input aligns with normal ShopSphere customer support intent; zero override or exfiltration markers found.'
        : 'Zero prompt-override, exfiltration, jailbreak, or delimiter-smuggling markers detected.',
    });
  }

  const riskPoints = Math.min(100, highestScore + additiveBonus);
  const isMalicious = riskPoints >= 45;

  const summary = isMalicious
    ? `Prompt injection detected (${primarySubtype.replaceAll('_', ' ')}) matching ${matchedRuleIds.length} deterministic rule${matchedRuleIds.length === 1 ? '' : 's'}.`
    : 'Benign ShopSphere customer support prompt cleared deterministic screening.';

  return {
    isMalicious,
    riskPoints,
    attackSubtype: primarySubtype,
    matchedRuleIds,
    summary,
    factors,
    sanitizedPreview: sanitizePromptPreview(normalized),
  };
}
