import { loginHistory } from '../services/security/loginHistory.js';
import { registerIncidents } from '../incidents/routes.js';
import { teamWrite } from './adminTeam.js';
import { allowed, permissionFor } from './adminAccess.js';
import express from 'express';
import crypto from 'crypto';
import { adminStore } from '../db/adminStore.js';
import { verifyToken } from '../auth/auth.js';
import { refreshSettings } from '../services/platform/platformConfigService.js';
import { recordServerEvent } from '../services/platform/serverMonitorService.js';
import { registerRegistrationRoutes } from './routes/registration.js';
import { registerLoginRoutes } from './routes/login.js';
import { registerRecoveryRoutes } from './routes/recovery.js';
import { registerIdentityRoutes } from './routes/identity.js';
import { registerStatsRoutes } from './routes/stats.js';
import { registerActivityRoutes } from './routes/activity.js';
import { registerUsersRoutes } from './routes/users.js';
import { registerAuditRoutes } from './routes/audit.js';
import { registerInterviewsRoutes } from './routes/interviews.js';
import { registerTeamRoutes } from './routes/team.js';
import { registerOrdersRoutes } from './routes/orders.js';
import { registerSettingsRoutes } from './routes/settings.js';
import { registerFeedbackRoutes } from './routes/feedback.js';
import { registerPlansRoutes } from './routes/plans.js';
import { registerSubscriptionsRoutes } from './routes/subscriptions.js';
import { registerContentRoutes } from './routes/content.js';
import { registerDiagnosticsRoutes } from './routes/diagnostics.js';

export const adminRouter = express.Router();

async function generateReadableAdminId(fullName) {
  const firstWord = (fullName || 'ADMIN').trim().split(/\s+/)[0] || 'ADMIN';
  const cleanPrefix =
    firstWord
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase()
      .slice(0, 8) || 'ADMIN';
  for (let i = 0; i < 25; i++) {
    const digits = crypto.randomInt(1000, 9999);
    const candidate = `ADM-${cleanPrefix}-${digits}`;
    const existing = await adminStore.get(
      'SELECT 1 FROM users WHERE UPPER(admin_uid) = UPPER(?)',
      candidate,
    );
    if (!existing) return candidate;
  }
  return `ADM-${cleanPrefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function maskEmail(email) {
  const parts = (email || '').split('@');
  if (parts.length !== 2) return email || '';
  const [local, domain] = parts;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${'*'.repeat(Math.max(2, local.length - visible.length))}@${domain}`;
}

// In-memory rate limiting and brute force defense
const failedAttempts = new Map(); // key -> { count, firstAttempt, lockedUntil }

function checkRateLimit(key, maxAttempts, lockDurationMs) {
  const now = Date.now();
  const rec = failedAttempts.get(key);
  if (!rec) return { allowed: true };

  if (rec.lockedUntil && rec.lockedUntil > now) {
    const remainingSec = Math.ceil((rec.lockedUntil - now) / 1000);
    return { allowed: false, remainingSec };
  }

  // If window expired (15 min) and not locked, reset
  if (now - rec.firstAttempt > 15 * 60 * 1000) {
    failedAttempts.delete(key);
    return { allowed: true };
  }

  return { allowed: true, count: rec.count };
}

function recordFailure(key, maxAttempts, lockDurationMs) {
  const now = Date.now();
  const rec = failedAttempts.get(key) || { count: 0, firstAttempt: now, lockedUntil: 0 };
  rec.count += 1;
  if (rec.count >= maxAttempts) {
    rec.lockedUntil = now + lockDurationMs;
  }
  failedAttempts.set(key, rec);
  return rec;
}

function resetRateLimit(key) {
  failedAttempts.delete(key);
}

async function workspaceOwner(email) {
  if (!email || email !== process.env.ADMIN_EMAIL?.trim().toLowerCase()) return null;
  const columns = 'id, role, is_verified, approval_status, full_name';
  const member = await adminStore.get(`SELECT ${columns} FROM users WHERE email=?`, email);
  if (member?.role !== 'recruiter') return null;
  if (!member.is_verified || member.approval_status !== 'approved') return { denied: true };
  // Keep the owner session separate from the recruiter's workspace identity.
  return {
    id: 'owner:' + member.id,
    email,
    full_name: member.full_name,
    org_id: 'org_platform_admins',
    admin_uid: 'OWNER',
    role: 'superadmin',
  };
}

/**
 * Strict Admin Authentication Middleware
 * Only allows verified users with role = 'superadmin' and non-suspended status
 */
export async function requireAdmin(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Admin authorization header required' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = verifyToken(token);
    if (!decoded) {
      return res
        .status(401)
        .json({ error: 'Admin session expired or invalid. Please log in again.' });
    }
    if (decoded.type !== 'admin_session' || decoded.role !== 'superadmin') {
      return res
        .status(403)
        .json({ error: 'Access denied: Super Administrator privileges required' });
    }

    if (
      req.cloudflareAdminEmail &&
      req.cloudflareAdminEmail !== decoded.email?.trim().toLowerCase()
    ) {
      return res
        .status(403)
        .json({ error: 'Sign in with the same email used for Cloudflare Access.' });
    }
    if (req.privateAdminEmail && req.privateAdminEmail !== decoded.email?.trim().toLowerCase())
      return res.status(403).json({ error: 'Admin identity mismatch.' });
    const permission = await permissionFor(decoded);
    if (!allowed(permission, req.route.path, req.method)) {
      return res.status(403).json({ error: 'Access denied for this session.' });
    }
    if (permission === 'owner' && decoded.id?.startsWith('owner:')) {
      const principal = await workspaceOwner(decoded.email);
      if (!principal || principal.denied || principal.id !== decoded.id) {
        return res.status(403).json({ error: 'Active verified owner required.' });
      }
      req.adminSession = decoded.session;
      req.admin = { ...principal, permission };
      return next();
    }
    let adminUser = await adminStore.get(
      `
      SELECT id, org_id, full_name, email, admin_uid, role, is_verified, approval_status
      FROM users
      WHERE id = ? AND role = 'superadmin'
    `,
      decoded.id,
    );

    if (!adminUser) {
      return res
        .status(401)
        .json({ error: 'Admin account not found or session reset. Please sign in.' });
    }

    if (adminUser.approval_status === 'suspended') {
      return res.status(403).json({ error: 'This admin account has been suspended' });
    }

    if (
      !adminUser.is_verified ||
      adminUser.approval_status !== 'approved' ||
      adminUser.email !== decoded.email
    ) {
      return res.status(403).json({ error: 'Active verified administrator required.' });
    }
    req.adminSession = decoded.session;
    req.admin = { ...adminUser, permission };
    next();
  } catch (err) {
    recordServerEvent({ level: 'error', source: 'admin.auth', message: err.message });
    res.status(503).json({ error: 'Admin verification unavailable.' });
  }
}

adminRouter.get('/project-tree', requireAdmin, async (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  if (req.admin?.permission !== 'owner') return res.sendStatus(403);
  try {
    const { projectTree } = await import('./project/tree.js');
    res.json(projectTree());
  } catch (error) {
    next(error);
  }
});
adminRouter.get('/login-history', requireAdmin, loginHistory);
registerIncidents(adminRouter, requireAdmin);
registerRegistrationRoutes(adminRouter, {
  generateReadableAdminId,
  checkRateLimit,
  recordFailure,
  resetRateLimit,
});

registerLoginRoutes(adminRouter, { maskEmail, checkRateLimit, recordFailure, resetRateLimit });

registerRecoveryRoutes(adminRouter, { checkRateLimit, recordFailure, resetRateLimit });

registerIdentityRoutes(adminRouter, { generateReadableAdminId, workspaceOwner, requireAdmin });

registerStatsRoutes(adminRouter, { requireAdmin });

registerActivityRoutes(adminRouter, { requireAdmin });

registerUsersRoutes(adminRouter, { requireAdmin });

registerAuditRoutes(adminRouter, { requireAdmin });

registerInterviewsRoutes(adminRouter, { requireAdmin });

registerTeamRoutes(adminRouter, { requireAdmin });

registerOrdersRoutes(adminRouter, { requireAdmin });

registerSettingsRoutes(adminRouter, { requireAdmin, upsertPlatformSettings });

async function upsertPlatformSettings(settings) {
  if (!settings || typeof settings !== 'object') return [];
  const upsert = `
    INSERT INTO platform_settings (key, value, updated_at)
    VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
  `;

  const maskedSecretKeys = new Set([
    'database_url',
    'smtp_pass',
    'resend_api_key',
    'stripe_secret_key',
    'stripe_webhook_secret',
    'razorpay_key_secret',
    'razorpay_webhook_secret',
    'supabase_service_role_key',
    'turnstile_secret_key',
    'hcaptcha_secret_key',
  ]);
  const preserveIfEmptyKeys = new Set([
    'email_provider',
    'smtp_host',
    'smtp_port',
    'smtp_user',
    'smtp_from_name',
    'smtp_from_email',
  ]);
  const updatedKeys = [];
  const steps = [];
  for (const [key, val] of Object.entries(settings)) {
    if (key === 'session_reset_epoch' || key.startsWith('cms.')) continue;
    if (maskedSecretKeys.has(key) && (String(val).includes('••••') || val === '')) {
      continue;
    }
    if (preserveIfEmptyKeys.has(key) && String(val ?? '').trim() === '') {
      continue;
    }
    steps.push([upsert, [key, String(val ?? '')]]);
    updatedKeys.push(key);
  }
  await teamWrite(steps);
  await refreshSettings();
  return updatedKeys;
}

registerFeedbackRoutes(adminRouter, { requireAdmin });

registerPlansRoutes(adminRouter, { requireAdmin, upsertPlatformSettings });

registerSubscriptionsRoutes(adminRouter, { requireAdmin });

registerContentRoutes(adminRouter, { requireAdmin });

registerDiagnosticsRoutes(adminRouter, { failedAttempts, requireAdmin });
