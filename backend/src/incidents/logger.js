// Lightweight structured logging with strict sensitive-field redaction
// and in-memory alert deduplication to prevent notification spam.

const REDACTED = '[REDACTED]';
const SENSITIVE_KEY =
  /(?:^|_|-)(?:password|passwd|pwd|otp|verification_code|token|authorization|cookie|set-cookie|api_?key|secret|private_?key|card|cvv|cvc|pan|aadhaar|ssn|transcript|candidate_answer|resume_text)(?:$|_|-)/i;

const TOKEN_VALUE_PATTERNS = [
  /\bBearer\s+[A-Za-z0-9._-]+/gi,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
  /\bsk_(?:live|test)_[A-Za-z0-9]{10,}\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
];

function redactString(text) {
  let out = text;
  for (const pattern of TOKEN_VALUE_PATTERNS) {
    out = out.replace(pattern, REDACTED);
  }
  return out;
}

export function redactSensitive(value, depth = 0) {
  if (depth > 6 || value == null) return value;
  if (typeof value === 'string') return redactString(value);
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((item) => redactSensitive(item, depth + 1));

  const safe = {};
  for (const [key, val] of Object.entries(value)) {
    if (SENSITIVE_KEY.test(key)) {
      safe[key] = REDACTED;
    } else {
      safe[key] = redactSensitive(val, depth + 1);
    }
  }
  return safe;
}

export function formatLogEntry({
  level = 'info',
  event,
  requestId = null,
  durationMs,
  status,
  meta,
}) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    event,
    ...(requestId ? { requestId } : {}),
    ...(typeof status === 'number' ? { status } : {}),
    ...(typeof durationMs === 'number' ? { durationMs: Math.round(durationMs) } : {}),
    ...(meta !== undefined ? { meta: redactSensitive(meta) } : {}),
  };
  return JSON.stringify(entry);
}

export function logEvent(payload) {
  const line = formatLogEntry(payload);
  if (payload.level === 'error' || payload.level === 'critical') console.error(line);
  else if (payload.level === 'warn') console.warn(line);
  else console.log(line);
  return line;
}

export class AlertDeduplicator {
  constructor({ windowMs = 5 * 60 * 1000 } = {}) {
    this.windowMs = windowMs;
    this.seen = new Map();
  }

  /**
   * Returns { shouldAlert, suppressedCount } for a given incident fingerprint.
   */
  record(fingerprint, now = Date.now()) {
    const existing = this.seen.get(fingerprint);
    if (!existing || now - existing.lastAlertAt >= this.windowMs) {
      const prevSuppressed = existing?.suppressedCount || 0;
      this.seen.set(fingerprint, { lastAlertAt: now, suppressedCount: 0 });
      return { shouldAlert: true, suppressedCount: prevSuppressed };
    }
    existing.suppressedCount += 1;
    return { shouldAlert: false, suppressedCount: existing.suppressedCount };
  }

  reset() {
    this.seen.clear();
  }
}
