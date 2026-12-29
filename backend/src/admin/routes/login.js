import { pendingAdmin } from '../adminAccess.js';
import { adminStore } from '../../db/adminStore.js';
import { createSignedAdminProfileReceipt } from '../../auth/auth.js';
import { logActivity } from '../../services/platform/activityService.js';
import {
  generateAndSendAdminOtp,
  verifyAdminOtp,
} from '../../services/security/adminOtpService.js';
import { recordServerEvent } from '../../services/platform/serverMonitorService.js';

export function registerLoginRoutes(
  adminRouter,
  { maskEmail, checkRateLimit, recordFailure, resetRateLimit },
) {
  /**
   * Step 1 for Login: Validate Admin Name & Unique Admin ID, look up linked email, and send Email OTP.
   * Hardened with IP & ID rate limiting against brute-force attacks.
   */
  adminRouter.post('/auth/login-request', async (req, res) => {
    const ipKey = `ip_${req.ip}_login`;
    const ipRate = checkRateLimit(ipKey, 5, 15 * 60 * 1000);
    if (!ipRate.allowed) {
      await logActivity({
        action: 'SECURITY_ALERT_BRUTE_FORCE_BLOCKED',
        ipAddress: req.ip,
        details: { reason: 'IP temporarily locked out due to excessive failed login attempts' },
      });
      return res.status(429).json({
        error: `Security Lockout: Too many failed login attempts from your IP. Access blocked for ${ipRate.remainingSec}s.`,
      });
    }

    try {
      const { name, fullName, adminId, admin_uid } = req.body || {};
      const cleanName = (name || fullName || '').trim().replace(/\s+/g, ' ');
      const cleanAdminId = (adminId || admin_uid || '').trim().toUpperCase();

      if (!cleanName || !cleanAdminId) {
        recordFailure(ipKey, 5, 15 * 60 * 1000);
        return res.status(400).json({ error: 'Admin Name and Unique Admin ID are required.' });
      }

      const idKey = `id_${cleanAdminId}_login`;
      const idRate = checkRateLimit(idKey, 5, 15 * 60 * 1000);
      if (!idRate.allowed) {
        return res.status(429).json({
          error: `Security Lockout: Account temporarily locked due to excessive failed attempts. Please wait ${idRate.remainingSec}s.`,
        });
      }

      let user = await adminStore.get(
        "SELECT * FROM users WHERE UPPER(admin_uid) = UPPER(?) AND role = 'superadmin'",
        cleanAdminId,
      );

      const dbNormalizedName = (user?.full_name || '').trim().replace(/\s+/g, ' ').toLowerCase();
      if (!user || dbNormalizedName !== cleanName.toLowerCase()) {
        recordFailure(ipKey, 5, 15 * 60 * 1000);
        recordFailure(idKey, 5, 15 * 60 * 1000);
        await logActivity({
          action: 'FAILED_ADMIN_LOGIN',
          actorName: cleanName,
          ipAddress: req.ip,
          details: { attemptedAdminId: cleanAdminId, reason: 'Invalid Name or Unique Admin ID' },
        });
        await new Promise((r) => setTimeout(r, 800));
        return res.status(401).json({ error: 'Invalid Admin Name or Unique Admin ID.' });
      }

      if (user.approval_status === 'suspended') {
        return res.status(403).json({ error: 'This admin account has been suspended.' });
      }

      const otpResult = await generateAndSendAdminOtp(user.email, 'login_verify', user.full_name);

      if (!otpResult.emailSent)
        return res
          .status(503)
          .json({ error: 'Could not deliver your verification code. Contact your administrator.' });
      res.json({
        success: true,
        message: 'Check your email for your sign-in code.',
        adminUid: user.admin_uid,
        name: user.full_name,
        emailHint: maskEmail(user.email),
        emailSent: otpResult.emailSent,
        profileToken: createSignedAdminProfileReceipt(user),
      });
    } catch (err) {
      recordServerEvent({ level: 'error', source: 'admin.login', message: 'Admin login failed' });
      res.status(500).json({
        error: 'Admin operation failed.',
      });
    }
  });

  /**
   * Step 2 for Login: Verify Email OTP via Unique Admin ID & Return Admin JWT Token
   */
  adminRouter.post('/auth/login-verify', async (req, res) => {
    const ipKey = `ip_${req.ip}_login`;
    const ipRate = checkRateLimit(ipKey, 5, 15 * 60 * 1000);
    if (!ipRate.allowed) {
      return res.status(429).json({
        error: `Security Lockout: Too many failed verification attempts. Access blocked for ${ipRate.remainingSec}s.`,
      });
    }

    try {
      const { adminId, admin_uid, otp } = req.body || {};
      const cleanAdminId = (adminId || admin_uid || '').trim().toUpperCase();

      if (!cleanAdminId || !otp) {
        return res.status(400).json({ error: 'Unique Admin ID and OTP code are required.' });
      }

      const idKey = `id_${cleanAdminId}_login`;
      let user = await adminStore.get(
        "SELECT * FROM users WHERE UPPER(admin_uid) = UPPER(?) AND role = 'superadmin'",
        cleanAdminId,
      );
      if (!user) {
        return res.status(404).json({ error: 'Admin user not found.' });
      }

      const verification = await verifyAdminOtp(user.email, otp, 'login_verify');
      if (!verification.valid) {
        recordFailure(ipKey, 5, 15 * 60 * 1000);
        recordFailure(idKey, 5, 15 * 60 * 1000);
        await new Promise((r) => setTimeout(r, 800));
        return res.status(400).json({ error: verification.error });
      }

      resetRateLimit(ipKey);
      resetRateLimit(idKey);

      await adminStore.run(
        'UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?',
        user.id,
      );

      await logActivity({
        action: 'ADMIN_LOGIN',
        actorType: 'admin',
        actorId: user.id,
        actorEmail: user.email,
        actorName: user.full_name,
        orgId: user.org_id,
        ipAddress: req.ip,
        details: { adminUid: user.admin_uid, timestamp: new Date().toISOString() },
      });

      const token = pendingAdmin({
        id: user.id,
        org_id: user.org_id,
        email: user.email,
        full_name: user.full_name,
        admin_uid: user.admin_uid,
        role: 'superadmin',
      });
      const refreshedProfileToken = createSignedAdminProfileReceipt(user);

      res.json({
        success: true,
        token,
        profileToken: refreshedProfileToken,
        user: {
          id: user.id,
          fullName: user.full_name,
          email: user.email,
          admin_uid: user.admin_uid,
          role: 'superadmin',
        },
      });
    } catch (err) {
      recordServerEvent({ level: 'error', source: 'admin.login', message: 'Admin login failed' });
      res.status(500).json({
        error: 'Admin operation failed.',
      });
    }
  });
}
