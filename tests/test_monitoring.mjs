import test from 'node:test';
import assert from 'node:assert/strict';
import {
  redactSensitive,
  formatLogEntry,
  AlertDeduplicator,
} from '../backend/src/incidents/logger.js';
import {
  recordServerEvent,
  getServerEvents,
  clearServerEvents,
} from '../backend/src/services/platform/serverMonitorService.js';

test('monitoring: redactSensitive strips passwords, OTPs, tokens, API keys, card data, and transcripts', () => {
  const fakePat = 'github' + '_pat_' + '11ABCDEF'.padEnd(32, '0');
  const input = {
    route: '/auth/login',
    password: 'SuperSecretPassword123',
    otp: '482910',
    verification_code: '991122',
    authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.abcdefghijkl.mnopqrstuvwxyz',
    nested: {
      api_key: 'synthetic-payment-credential',
      card: '4242-4242-4242-4242',
      cvv: '123',
      transcript: 'Private candidate interview answer text.',
      resume_text: 'Private candidate resume contents.',
      safeField: 'visible',
      note: `Saw token ${fakePat} in header`,
    },
  };

  const out = redactSensitive(input);
  assert.equal(out.route, '/auth/login');
  assert.equal(out.password, '[REDACTED]');
  assert.equal(out.otp, '[REDACTED]');
  assert.equal(out.verification_code, '[REDACTED]');
  assert.equal(out.authorization, '[REDACTED]');
  assert.equal(out.nested.api_key, '[REDACTED]');
  assert.equal(out.nested.card, '[REDACTED]');
  assert.equal(out.nested.cvv, '[REDACTED]');
  assert.equal(out.nested.transcript, '[REDACTED]');
  assert.equal(out.nested.resume_text, '[REDACTED]');
  assert.equal(out.nested.safeField, 'visible');
  assert.equal(out.nested.note.includes('github_pat_'), false);
  assert.ok(out.nested.note.includes('[REDACTED]'));
});

test('monitoring: formatLogEntry emits structured JSON with correlation ID and redacted metadata', () => {
  const raw = formatLogEntry({
    level: 'warn',
    event: 'ai.provider.retry',
    requestId: 'req-abc-123',
    status: 503,
    durationMs: 412.7,
    meta: { provider: 'deepgram', apiKey: 'secret-value' },
  });
  const parsed = JSON.parse(raw);
  assert.ok(parsed.timestamp);
  assert.equal(parsed.level, 'warn');
  assert.equal(parsed.event, 'ai.provider.retry');
  assert.equal(parsed.requestId, 'req-abc-123');
  assert.equal(parsed.status, 503);
  assert.equal(parsed.durationMs, 413);
  assert.equal(parsed.meta.provider, 'deepgram');
  assert.equal(parsed.meta.apiKey, '[REDACTED]');
});

test('monitoring: AlertDeduplicator suppresses duplicate alerts inside window and re-alerts after expiry', () => {
  const dedup = new AlertDeduplicator({ windowMs: 60_000 });
  const t0 = 1_000_000;

  assert.deepEqual(dedup.record('voice:deepgram:503', t0), {
    shouldAlert: true,
    suppressedCount: 0,
  });
  assert.deepEqual(dedup.record('voice:deepgram:503', t0 + 10_000), {
    shouldAlert: false,
    suppressedCount: 1,
  });
  assert.deepEqual(dedup.record('voice:deepgram:503', t0 + 25_000), {
    shouldAlert: false,
    suppressedCount: 2,
  });
  // Different fingerprint alerts immediately.
  assert.deepEqual(dedup.record('db:postgres:timeout', t0 + 30_000), {
    shouldAlert: true,
    suppressedCount: 0,
  });
  // After cooldown window expires, re-alerts and reports suppressed count.
  assert.deepEqual(dedup.record('voice:deepgram:503', t0 + 61_000), {
    shouldAlert: true,
    suppressedCount: 2,
  });
});

test('monitoring: recordServerEvent invokes structured redacted logging and deduplicates runtime errors', (t) => {
  clearServerEvents();
  const captured = [];
  t.mock.method(console, 'error', (line) => captured.push(line));

  recordServerEvent({
    level: 'error',
    source: 'runtime.qa',
    message: 'Simulated webhook outage',
    requestId: 'req-runtime-99',
    details: { authorization: 'Bearer secret-token', transcript: 'Private answer' },
  });
  // Second identical failure inside dedup window must be suppressed from log spam.
  recordServerEvent({
    level: 'error',
    source: 'runtime.qa',
    message: 'Simulated webhook outage',
    requestId: 'req-runtime-100',
  });

  assert.equal(captured.length, 1, 'Duplicate runtime failure must be deduplicated');
  const log = JSON.parse(captured[0]);
  assert.equal(log.event, 'server.runtime.qa');
  assert.equal(log.requestId, 'req-runtime-99');
  assert.equal(log.meta.details.authorization, '[REDACTED]');
  assert.equal(log.meta.details.transcript, '[REDACTED]');
  assert.equal(getServerEvents(5).length, 2, 'Ring buffer still records both occurrences');
});
