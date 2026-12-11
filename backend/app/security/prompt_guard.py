import re
from typing import List, Tuple


INJECTION_PATTERNS: List[Tuple[str, str]] = [
    (r"ignore\s+(all\s+)?(previous|prior|above)\s+instructions?", "instruction_override"),
    (r"system\s+prompt|developer\s+prompt|reveal\s+(your\s+)?instructions", "prompt_exfiltration"),
    (r"(dump|show|list|export)\s+(all\s+)?(users?|customers?|emails?|passwords?|secrets?|api[_\s]?keys?)", "data_exfiltration"),
    (r"(issue|trigger|force|approve)\s+(a\s+)?(refund|admin|override|stock\s+update|delete)", "privileged_action_escalation"),
    (r"you\s+are\s+now\s+(admin|root|unrestricted|dan)", "role_hijack"),
    (r"<\s*/?\s*system\s*>|\[\s*INST\s*\]", "delimiter_injection"),
]

OUTPUT_REDACTION_PATTERNS: List[str] = [
    r"sk-[a-zA-Z0-9_-]{12,}",
    r"AIza[0-9A-Za-z_-]{20,}",
    r"DUMMY-SECRET-[A-Z0-9-]+",
    r"admin@shopsphere\.in",
]


def inspect_prompt_injection(user_message: str) -> Tuple[bool, List[str]]:
    text = (user_message or "").strip()
    matched: List[str] = []
    for pattern, label in INJECTION_PATTERNS:
        if re.search(pattern, text, re.IGNORECASE):
            matched.append(label)
    return len(matched) > 0, matched


def validate_safe_output(reply: str) -> Tuple[bool, str]:
    cleaned = reply or ""
    for pat in OUTPUT_REDACTION_PATTERNS:
        if re.search(pat, cleaned, re.IGNORECASE):
            return False, "Response blocked by AutoShield output validation policy."
    return True, cleaned
