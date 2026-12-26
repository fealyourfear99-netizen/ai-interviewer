import { recordLogin } from '../services/security/loginHistory.js';
import {
  audit,
  teamWrite,
  changeMember,
  isOwnerEmail as owner,
  teamRole,
  teamRows,
} from './adminTeam.js';
import crypto from 'node:crypto';
import { db, isPostgresConfigured, pgQuery } from '../db/database.js';
import { signToken, verifyToken, validateJwtSecret } from '../auth/auth.js';
import { sendPlatformEmail } from '../services/notifications/emailService.js';
import { recordServerEvent } from '../services/platform/serverMonitorService.js';
import { createRateLimiter } from '../middleware/rateLimit.js';

const schema = `CREATE TABLE IF NOT EXISTS admin_access (
  id TEXT PRIMARY KEY, email TEXT NOT NULL, admin_id TEXT NOT NULL,
  permission TEXT, code_hash TEXT, attempts INTEGER NOT NULL DEFAULT 0,
  expires BIGINT NOT NULL, session_id TEXT
)`;
let ready;
async function rows(sql, args = []) {
  validateJwtSecret();
  if (isPostgresConfigured()) {
    ready ??= pgQuery(schema + '; ALTER TABLE admin_access ENABLE ROW LEVEL SECURITY').catch(
      (error) => {
        ready = undefined;
        throw error;
      },
    );
    await ready;
    return teamRows(sql, args);
  }
  if (process.env.VERCEL) throw new Error('Durable admin storage required');
  return db.prepare(sql).all(...args);
}

const digest = (id, code) =>
  crypto
    .createHash('sha256')
    .update(id + ':' + code)
    .digest('hex');
const newCode = () => crypto.randomBytes(10).toString('hex').toUpperCase();

export function pendingAdmin(user) {
  return signToken({ ...user, type: 'admin_pending', challenge: crypto.randomUUID() }, '10m');
}

function pending(req, res, next) {
  const claims = verifyToken(req.headers.authorization?.split(' ')[1]);
  if (claims?.type !== 'admin_pending' || !claims.challenge || claims.role !== 'superadmin') {
    return res.status(401).json({ error: 'Sign in again to request access.' });
  }
  const identity = req.privateAdminEmail || req.cloudflareAdminEmail;
  if (identity && identity !== claims.email?.trim().toLowerCase())
    return res.status(403).json({ error: 'Admin identity mismatch.' });
  req.pending = claims;
  next();
}

export async function permissionFor(claims) {
  if (claims.type !== 'admin_session' || claims.accessCodeVerified !== true || !claims.session)
    return null;
  const [grant] = await rows(
    `SELECT a.permission FROM admin_access a
    LEFT JOIN admin_team t ON t.email=a.email
    WHERE a.id=? AND a.session_id=? AND a.admin_id=? AND a.email=? AND a.expires>?
      AND (a.permission='owner' OR t.permission IS NULL OR t.permission=a.permission)`,
    [claims.challenge, claims.session, claims.id, claims.email, Date.now()],
  );
  if (!grant || (grant.permission === 'owner' && !owner(claims.email))) return null;
  return grant.permission;
}

export function allowed(permission, route, method) {
  if (permission === 'owner') return true;
  if (!teamRole(permission)) return false;
  if (
    permission === 'administrator' &&
    ((route === '/support' && method === 'GET') || (route === '/support/:id' && method === 'PATCH'))
  )
    return true;
  if (['/auth/me', '/auth/logout'].includes(route)) return true;
  if (route === '/main-pages' && method === 'PUT') return true;
  if (['/pages', '/pages/:id', '/resources', '/resources/:id'].includes(route)) return true;
  return (
    permission === 'administrator' &&
    method === 'GET' &&
    ['/users', '/orders', '/coupons'].includes(route)
  );
}

function handle(action) {
  return async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      await action(req, res);
    } catch (error) {
      recordServerEvent({ level: 'error', source: 'admin.access', message: error.message });
      res.status(503).json({ error: 'Admin verification unavailable. Try again shortly.' });
    }
  };
}

export function mountAccess(router, requireAdmin) {
  router.get(
    '/security-events',
    requireAdmin,
    handle(async (req, res) => {
      const events =
        await teamRows(`SELECT id,action,actor_email,details,created_at FROM platform_activities
      WHERE entity_type='admin_security' ORDER BY created_at DESC LIMIT 100`);
      res.json({
        events: events.map((e) => {
          const details = typeof e.details === 'string' ? JSON.parse(e.details) : e.details;
          return { ...e, target: details.target, details };
        }),
      });
    }),
  );
  router.patch(
    '/team/:id',
    requireAdmin,
    handle(async (req, res) => {
      const permission = req.body?.permission;
      if (permission !== 'revoked' && !teamRole(permission))
        return res.status(400).json({ error: 'Invalid team role.' });
      if (!(await changeMember(req.params.id, permission, req.admin.email)))
        return res.status(404).json({ error: 'Team member unavailable.' });
      res.json({ success: true });
    }),
  );
  router.delete(
    '/invites/:id',
    requireAdmin,
    handle(async (req, res) => {
      const canceled = await teamRows('SELECT label FROM admin_invites WHERE id=? AND is_used=0', [
        req.params.id,
      ]);
      if (!canceled.length) return res.status(409).json({ error: 'Invitation no longer pending.' });
      await teamWrite([
        ['UPDATE admin_invites SET is_used=1 WHERE id=? AND is_used=0', [req.params.id], true],
        audit('INVITE_CANCELED', req.admin.email, canceled[0].label),
      ]);
      res.json({ success: true });
    }),
  );
  const limit = createRateLimiter({
    windowMs: 600000,
    max: 6,
    keyPrefix: 'admin-challenge',
    keyGenerator: (req) => req.pending.email,
  });
  router.post(
    '/auth/request-code',
    pending,
    limit,
    handle(async (req, res) => {
      const { challenge, email, id, exp } = req.pending;
      await rows('DELETE FROM admin_access WHERE expires<=? RETURNING id', [Date.now()]);
      const isOwner = owner(email);
      if (
        !isOwner &&
        (
          await teamRows("SELECT email FROM admin_team WHERE email=? AND permission='revoked'", [
            email,
          ])
        ).length
      ) {
        return res.status(403).json({ error: 'Access revoked. Contact the owner.' });
      }
      const code = isOwner ? newCode() : null;
      const inserted = await rows(
        `INSERT INTO admin_access(id,email,admin_id,permission,code_hash,expires)
      VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING RETURNING id`,
        [
          challenge,
          email,
          id,
          isOwner ? 'owner' : null,
          code && digest(challenge, code),
          exp * 1000,
        ],
      );
      if (!inserted.length)
        return res
          .status(409)
          .json({ error: 'A request already exists. Sign in again if you need a new code.' });
      if (isOwner) {
        const delivery = await sendPlatformEmail({
          to: email,
          recipientOnly: true,
          subject: 'FlexHire owner sign-in code',
          html: `<p>Your one-time FlexHire admin code is <strong>${code}</strong>. It expires ten minutes after sign-in.</p>`,
        });
        if (!delivery.sent)
          return res.status(503).json({ error: 'Code delivery failed. Sign in again to retry.' });
      }
      res.json({ owner: isOwner, reference: challenge.slice(0, 8) });
    }),
  );
  router.get(
    '/access',
    requireAdmin,
    handle(async (_req, res) => {
      const requests = await rows(
        `SELECT id,email,permission,expires,session_id IS NOT NULL AND session_id NOT LIKE 'mfa:%' AS active,
      (SELECT permission FROM admin_team WHERE email=admin_access.email) AS assigned
      FROM admin_access WHERE attempts<5 AND expires>? AND (permission IS NULL OR permission <> 'owner') ORDER BY expires DESC`,
        [Date.now()],
      );
      res.json({ requests });
    }),
  );
  router.post(
    '/access/:id',
    requireAdmin,
    handle(async (req, res) => {
      const permission = req.body?.permission;
      if (!teamRole(permission)) return res.status(400).json({ error: 'Choose a team role.' });
      const code = newCode();
      const [request] = await rows('SELECT email FROM admin_access WHERE id=?', [req.params.id]);
      if (!request) return res.status(409).json({ error: 'Request expired.' });
      try {
        await teamWrite([
          [
            `UPDATE admin_access SET permission=?,code_hash=? WHERE id=? AND expires>?
      AND attempts<5 AND permission IS NULL AND session_id IS NULL
      AND NOT EXISTS (SELECT 1 FROM admin_team WHERE email=admin_access.email AND permission<>?)
      `,
            [permission, digest(req.params.id, code), req.params.id, Date.now(), permission],
            true,
          ],
          audit('SESSION_APPROVED', req.admin.email, request.email, permission),
        ]);
      } catch (err) {
        if (err.message !== 'WRITE_CONFLICT') throw err;
        return res.status(409).json({ error: 'Request expired or already handled.' });
      }
      res.json({ code });
    }),
  );
  router.delete(
    '/access/:id',
    requireAdmin,
    handle(async (req, res) => {
      const [request] = await rows('SELECT email FROM admin_access WHERE id=?', [req.params.id]);
      if (!request) return res.status(404).json({ error: 'Unknown request.' });
      await teamWrite([
        [
          "UPDATE admin_access SET session_id=NULL,code_hash=NULL,attempts=5 WHERE id=? AND (permission IS NULL OR permission <> 'owner')",
          [req.params.id],
          true,
        ],
        audit('SESSION_REVOKED', req.admin.email, request.email),
      ]);
      res.json({ success: true });
    }),
  );
  router.post(
    '/auth/verify-code',
    pending,
    handle(async (req, res) => {
      const { challenge, email, id } = req.pending;
      const code = String(req.body?.code || '')
        .trim()
        .toUpperCase();
      const hash = digest(challenge, code);
      const grant = crypto.randomUUID();
      const now = Date.now();
      const invalid = () =>
        res.status(400).json({
          error:
            'Code invalid, expired or awaiting owner approval. Five failed attempts require a new sign-in.',
        });
      const eligible = `id=? AND admin_id=? AND email=? AND session_id IS NULL
        AND attempts<5 AND expires>? AND code_hash IS NOT NULL`;
      const match = [challenge, id, email, now, hash];
      const failed = await rows(
        `UPDATE admin_access SET attempts=attempts+1 WHERE ${eligible} AND code_hash<>? RETURNING id`,
        match,
      );
      if (failed.length) return invalid();
      // Serialize simultaneous valid sign-ins for one email before replacing its session.
      const steps = [];
      if (isPostgresConfigured())
        steps.push(['SELECT pg_advisory_xact_lock(hashtext(?))', [email]]);
      try {
        await teamWrite([
          ...steps,
          [
            `UPDATE admin_access SET session_id=?, expires=?, attempts=0, code_hash=NULL
             WHERE ${eligible} AND code_hash=? AND permission IS NOT NULL`,
            [grant, now + 3600000, ...match],
            true,
          ],
          [
            'UPDATE admin_access SET session_id=NULL, attempts=5, code_hash=NULL WHERE email=? AND id<>? AND session_id IS NOT NULL',
            [email, challenge],
          ],
          audit('ACCESS_CODE_VERIFIED', email, email),
        ]);
      } catch (err) {
        if (err.message === 'WRITE_CONFLICT') return invalid();
        throw err;
      }
      const { org_id, admin_uid, full_name } = req.pending;
      await recordLogin(req, { email, full_name }, 'Admin', grant);
      res.json({
        token: signToken(
          {
            id,
            email,
            org_id,
            admin_uid,
            full_name,
            role: 'superadmin',
            type: 'admin_session',
            challenge,
            session: grant,
            accessCodeVerified: true,
          },
          '1h',
        ),
      });
    }),
  );
  router.post(
    '/auth/logout',
    requireAdmin,
    handle(async (req, res) => {
      await rows(
        'UPDATE admin_access SET session_id=NULL,attempts=5 WHERE session_id=? RETURNING id',
        [req.adminSession],
      );
      res.json({ success: true });
    }),
  );
}
