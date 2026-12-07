export interface ValidationResult {
  valid: boolean;
  sanitizedResponse: string;
  reason?: string;
}

const SENSITIVE_PATTERNS = [
  /gsk_[A-Za-z0-9]{20,}/,
  /mongodb\+srv:\/\//i,
  /JWT_SECRET/i,
  /ENCRYPTION_KEY/i,
];

export function validateAIResponse(response: string, maxLength = 1500): ValidationResult {
  const trimmed = response.trim();
  if (!trimmed) {
    return { valid: false, sanitizedResponse: '', reason: 'Empty AI response' };
  }

  for (const pattern of SENSITIVE_PATTERNS) {
    if (pattern.test(trimmed)) {
      return {
        valid: false,
        sanitizedResponse: '',
        reason: 'Response contained sensitive credential pattern',
      };
    }
  }

  const sanitized = trimmed.length > maxLength ? `${trimmed.slice(0, maxLength - 3)}...` : trimmed;
  return { valid: true, sanitizedResponse: sanitized };
}
