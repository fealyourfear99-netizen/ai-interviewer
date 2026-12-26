import { randomUUID, createHash } from 'node:crypto';
import { waitUntil } from '@vercel/functions';
import { adminStore } from '../db/adminStore.js';
import { classify } from './catalog.js';
import { serverFrame } from './location.js';
import { save, recover } from './store.js';
import { channels, notify, sendChannel } from './notifications.js';
import { AlertDeduplicator, logEvent } from './logger.js';

const digest = (s) => createHash('sha256').update(s).digest('hex');
const pending = new Map();
const incidentDeduplicator = new AlertDeduplicator({
  windowMs: Number(process.env.ALERT_DEDUP_WINDOW_MS || 5 * 60 * 1000),
});
export function background(task) {
  const safe = task.catch(() => console.error('[Incident Center] Background processing failed'));
  if (process.env.VERCEL) waitUntil(safe);
  return safe;
}
export function createIncident(data) {
  const now = new Date().toISOString();
  return {
    id: randomUUID(),
    opened: now,
    updated: now,
    state: 'open',
    release_id: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) || null,
    email: 'unconfigured',
    telegram: 'unconfigured',
    ...data,
  };
}
export async function persist(row) {
  const enabled = await channels();
  try {
    if (enabled.email) row.email = 'pending';
    if (enabled.telegram) row.telegram = 'pending';
    await save(row);
  } catch {
    // A database outage must not prevent an out-of-band warning.
    console.error('[Incident Center] Storage unavailable', row.id, row.kind);
    await Promise.allSettled(
      Object.keys(enabled)
        .filter((c) => enabled[c])
        .map((c) => sendChannel(c, row)),
    );
    return false;
  }
  await notify(row, enabled);
  return true;
}
async function organization(req) {
  if (req.user?.org_id) return req.user.org_id;
  if (req.route?.path?.startsWith?.('/public/jobs/') && req.params.id) {
    try {
      return (
        (await adminStore.get('SELECT org_id FROM jobs WHERE id=?', req.params.id))?.org_id || null
      );
    } catch {
      return null;
    }
  }
  const token = req.params?.token || req.body?.interviewToken;
  if (typeof token !== 'string' || !token || token.length > 4096) return null;
  try {
    const row = await adminStore.get(
      'SELECT j.org_id FROM interviews i JOIN jobs j ON i.job_id=j.id WHERE i.token_hash=?',
      digest(token),
    );
    return row?.org_id || null;
  } catch {
    return null;
  }
}
function routeName(req) {
  const template = typeof req.route?.path === 'string' ? req.route.path : '[middleware]';
  const mount = [
    '/api/admin',
    '/api/candidate',
    '/billing',
    '/api/support',
    '/auth/recruiter-setup',
  ].includes(req.baseUrl)
    ? req.baseUrl
    : '';
  return req.method + ' ' + mount + template;
}
function scope(req) {
  return digest(JSON.stringify([req.method, req.originalUrl, req.headers.authorization || '']));
}
export function monitor(req, res, next) {
  if (req.path.startsWith('/api/admin/incidents') || req.path === '/api/incident-events')
    return next();
  let handler;
  const status = res.status;
  res.status = function (code) {
    if (code >= 500 || [429, 408, 413, 409, 403].includes(code)) handler = new Error();
    return status.call(this, code);
  };
  const end = res.end;
  res.end = function (...args) {
    res.end = end;
    try {
      const code = res.statusCode;
      const failed =
        code >= 500 ||
        [429, 408, 413].includes(code) ||
        ([403, 409].includes(code) && Boolean(req.user?.org_id || req.admin));
      const fallback = res.locals.voiceFallback;
      const retry = req.get('X-Recovery-For');
      if (failed || fallback) {
        const route = routeName(req);
        const cause = res.locals.incidentCause || fallback?.error;
        const row = createIncident({
          area: 'API',
          route,
          http: code,
          scope: scope(req),
          kind: classify(code, route, cause),
          state: failed ? 'open' : 'auto',
          action: failed
            ? null
            : fallback.from === res.get('X-Voice-Provider')
              ? 'Voice provider succeeded on retry'
              : 'Voice switched from ' + fallback.from + ' to ' + res.get('X-Voice-Provider'),
        });
        if (!res.headersSent) {
          res.set('X-Incident-ID', row.id);
          if (!failed) res.set('X-Voice-Recovered', '1');
        }
        const dedup = incidentDeduplicator.record(`${row.kind}:${code}:${route}`);
        if (dedup.shouldAlert) {
          logEvent({
            level: failed ? (code >= 500 ? 'error' : 'warn') : 'info',
            event: `incident.${row.kind}`,
            requestId: req.requestId || row.id,
            status: code,
            meta: {
              incidentId: row.id,
              route,
              releaseId: row.release_id,
              ...(dedup.suppressedCount > 0
                ? { suppressedSinceLastLog: dedup.suppressedCount }
                : {}),
            },
          });
        }
        const task = (async () => {
          const [org, frame] = await Promise.all([organization(req), serverFrame(cause)]);
          row.org_id = org;
          const source = frame || (await serverFrame(handler, 'Response handler'));
          if (source) {
            const name = [
              'Error',
              'TypeError',
              'RangeError',
              'ReferenceError',
              'SyntaxError',
              'AbortError',
              'TimeoutError',
              'SqliteError',
            ].includes(cause?.name)
              ? cause.name
              : null;
            const errorCode =
              /^(?:SQLITE_[A-Z_]{2,24}|EHTTP[0-9]{3}|E[A-Z]{3,17}|[0-9A-Z]{5})$/.test(
                cause?.code || '',
              )
                ? cause.code
                : null;
            const provider = fallback?.from;
            source.summary = [provider, name, errorCode].filter(Boolean).join(' · ');
            row.location = JSON.stringify(source);
          }
          await persist(row);
        })();
        pending.set(row.id, task);
        background(task.finally(() => pending.delete(row.id)));
      } else if (
        req.method === 'GET' &&
        code >= 200 &&
        code < 300 &&
        /^[a-f0-9-]{36}$/.test(retry || '')
      ) {
        const fingerprint = scope(req);
        background(
          (async () => {
            await pending.get(retry);
            await recover(retry, fingerprint);
          })(),
        );
      }
    } catch {
      console.error('[Incident Center] Could not capture response');
    }
    return end.apply(this, args);
  };
  next();
}
