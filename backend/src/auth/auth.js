import { workspaceAccess } from '../privacy/store.js';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { getPlatformSettingsMap } from '../services/platform/platformConfigService.js';
import bcrypt from 'bcryptjs';
import { hydrateUserFromPostgres } from '../services/sync/accounts.js';
import { db, isPostgresConfigured } from '../db/database.js';
import {
  isSupabaseConfigured,
  verifySupabaseToken,
  syncSupabaseUser,
} from '../services/supabaseService.js';

import { signingSecret as JWT_SECRET } from '../keys/secrets.js';
export { validateJwtSecret } from '../keys/secrets.js';

export function hashPassword(password) {
  return bcrypt.hashSync(password, 10);
}

export function comparePassword(password, hash) {
  return bcrypt.compareSync(password, hash);
}

export function signToken(payload, expiresIn = '30d') {
  return jwt.sign(payload, JWT_SECRET, { expiresIn });
}

export function roundTwoToken(interviewId) {
  return crypto
    .createHmac('sha256', JWT_SECRET)
    .update('round-two:' + interviewId)
    .digest('hex');
}

// A data reset invalidates portable interview links, OTPs and workspace sessions.
export function issuedAfterReset(claims) {
  const cutoff = Number(getPlatformSettingsMap().session_reset_epoch);
  if (!cutoff) return true;
  if (
    claims?.type === 'admin_session' &&
    claims.mfa === true &&
    claims.role === 'superadmin' &&
    claims.email &&
    claims.email === process.env.ADMIN_EMAIL?.trim().toLowerCase()
  )
    return true;
  return Number.isSafeInteger(claims?.iat) && claims.iat >= cutoff;
}
export function verifyToken(token) {
  try {
    const claims = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    return issuedAfterReset(claims) ? claims : null;
  } catch (err) {
    return null;
  }
}

function buildOtpHmac(purpose, cleanEmail, nonce, otpCode) {
  return crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${purpose}:${cleanEmail}:${nonce}:${String(otpCode).trim()}`)
    .digest('hex');
}

/**
 * Issue a signed stateless OTP challenge token for multi-container serverless verification.
 * Stores only a server-secret HMAC proof, never the plaintext OTP.
 */
export function createStatelessOtpChallenge(email, otpCode, purpose, extra = {}) {
  const cleanEmail = (email || '').toLowerCase().trim();
  const nonce = crypto.randomBytes(16).toString('hex');
  const proof = buildOtpHmac(purpose, cleanEmail, nonce, otpCode);
  return jwt.sign(
    { type: 'otp_challenge', email: cleanEmail, purpose, nonce, proof, ...extra },
    JWT_SECRET,
    { expiresIn: '15m' },
  );
}

/**
 * Verify a user-entered OTP code against a stateless signed OTP challenge token.
 */
export function verifyStatelessOtpChallenge(otpToken, email, otpCode, purpose) {
  if (!otpToken || !otpCode || !email) {
    return { valid: false, error: 'Missing challenge token or OTP code' };
  }
  const decoded = verifyToken(otpToken);
  if (!decoded || decoded.type !== 'otp_challenge' || decoded.purpose !== purpose) {
    return { valid: false, error: 'OTP challenge expired or invalid. Please request a new code.' };
  }
  const cleanEmail = email.toLowerCase().trim();
  if (decoded.email !== cleanEmail) {
    return { valid: false, error: 'OTP challenge does not match this email address.' };
  }
  const expected = Buffer.from(buildOtpHmac(purpose, cleanEmail, decoded.nonce, otpCode), 'hex');
  const actual = Buffer.from(decoded.proof || '', 'hex');
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return {
      valid: false,
      error: 'Invalid verification code. Please check your email and try again.',
    };
  }
  return { valid: true, decoded };
}

/**
 * Create a durable signed receipt so admins can log back in even after a Vercel cold /tmp reset.
 */
export function createSignedAdminProfileReceipt(adminUser) {
  if (!adminUser?.email || !adminUser?.admin_uid) return null;
  return jwt.sign(
    {
      type: 'admin_profile_receipt',
      id: adminUser.id,
      org_id: adminUser.org_id || 'org_platform_admins',
      email: adminUser.email.toLowerCase().trim(),
      full_name: adminUser.full_name || adminUser.fullName || 'Platform Administrator',
      admin_uid: String(adminUser.admin_uid).toUpperCase(),
      role: 'superadmin',
    },
    JWT_SECRET,
    { expiresIn: '90d' },
  );
}

export function verifySignedAdminProfileReceipt(profileToken) {
  const decoded = verifyToken(profileToken);
  if (!decoded || decoded.type !== 'admin_profile_receipt' || decoded.role !== 'superadmin') {
    return null;
  }
  return decoded;
}

/**
 * Express middleware for authenticating recruiter requests
 * Supports both Supabase Auth access tokens and native JWT tokens
 */
export function requireAuth(req, res, next) {
  return authenticateWorkspace(req, res, () => workspaceAccess(req, res, next));
}

export async function authenticateWorkspace(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid authorization header' });
  }

  const token = authHeader.split(' ')[1];

  // Workspace JWTs are issued by this application, including after OAuth sign-in.
  const decoded = verifyToken(token);
  if (decoded?.type) return res.status(403).json({ error: 'Workspace sign-in required.' });
  const isWorkspaceToken = decoded?.id && decoded?.org_id && !decoded.iss && !decoded.type;
  if (!isWorkspaceToken && isSupabaseConfigured()) {
    try {
      const supabaseUser = await verifySupabaseToken(token);
      if (supabaseUser) {
        const synced = syncSupabaseUser({ supabaseUser });
        req.user = {
          id: synced.user.id,
          org_id: synced.user.org_id,
          email: synced.user.email,
          role: synced.user.role || 'recruiter',
          fullName: synced.user.fullName,
          isSupabase: true,
        };
        return checkMembership(req, res, next);
      }
    } catch (sbErr) {
      // Non-fatal, fall back to native JWT token verification
    }
  }

  if (!decoded) {
    return res.status(401).json({ error: 'Token expired or invalid' });
  }

  if (!isWorkspaceToken) return res.status(403).json({ error: 'Workspace sign-in required.' });
  req.user = decoded; // { id, org_id, email, role }

  return checkMembership(req, res, next);
}

async function checkMembership(req, res, next) {
  const { id, org_id, email } = req.user;
  const member = isPostgresConfigured()
    ? await hydrateUserFromPostgres({ id })
    : db.prepare('SELECT * FROM users WHERE id=?').get(id);
  if (
    !member ||
    member.id !== id ||
    member.org_id !== org_id ||
    member.email.toLowerCase() !== email?.toLowerCase() ||
    !member.is_verified ||
    member.approval_status !== 'approved'
  ) {
    res.locals.accessReason = 'membership';
    return res.status(403).json({ error: 'Active verified workspace membership required.' });
  }
  req.user.role = member.org_role || member.role || 'recruiter';
  return next();
}

export function requirePendingVerification(req, res, next) {
  const claims = verifyToken(req.headers.authorization?.match(/^Bearer (.+)$/)?.[1]);
  if (claims?.type !== 'pending_verification' || !claims.id || !claims.email || !claims.org_id)
    return res.status(401).json({ error: 'Please request a new verification code.' });
  req.user = claims;
  return next();
}
