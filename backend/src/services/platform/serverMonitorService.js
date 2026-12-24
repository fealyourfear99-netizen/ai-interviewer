/**
 * In-Memory Server Diagnostics & Error Ring Buffer
 * Captures recent server issues, auth lockouts, email failures, and payment errors
 * for instant inspection in the Super Admin Operations panel.
 */

import { AlertDeduplicator, logEvent, redactSensitive } from '../../incidents/logger.js';

const MAX_EVENTS = 150;
const serverEvents = [];
// Per-instance deduplication (note: on serverless Vercel each warm instance maintains its own window).
const eventDeduplicator = new AlertDeduplicator({
  windowMs: Number(process.env.ALERT_DEDUP_WINDOW_MS || 5 * 60 * 1000),
});

/**
 * Record a runtime diagnostic event or error.
 * @param {{ level?: 'info'|'warn'|'error', source: string, message: string, details?: any, requestId?: string }} entry
 */
export function recordServerEvent({
  level = 'error',
  source = 'server',
  message = '',
  details = null,
  requestId = null,
}) {
  const safeMessage = String(redactSensitive(String(message || ''))).slice(0, 600);
  const safeDetails = details ? redactSensitive(details) : null;
  serverEvents.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    level,
    source,
    message: safeMessage,
    details: safeDetails
      ? String(typeof safeDetails === 'string' ? safeDetails : JSON.stringify(safeDetails)).slice(
          0,
          600,
        )
      : null,
  });
  if (serverEvents.length > MAX_EVENTS) {
    serverEvents.length = MAX_EVENTS;
  }

  const fingerprint = `${level}:${source}:${safeMessage.slice(0, 120)}`;
  const { shouldAlert, suppressedCount } = eventDeduplicator.record(fingerprint);
  if (shouldAlert) {
    logEvent({
      level,
      event: `server.${source}`,
      requestId,
      meta: {
        message: safeMessage,
        ...(suppressedCount > 0 ? { suppressedSinceLastLog: suppressedCount } : {}),
        ...(safeDetails ? { details: safeDetails } : {}),
      },
    });
  }
}

/**
 * Return recent recorded server events (newest first).
 * @param {number} [limit=50]
 */
export function getServerEvents(limit = 50) {
  return serverEvents.slice(0, Math.min(MAX_EVENTS, Math.max(1, Number(limit) || 50)));
}

/**
 * Clear recorded diagnostic events.
 */
export function clearServerEvents() {
  serverEvents.length = 0;
}
