import { adminStore } from '../../db/adminStore.js';
import { hashPassword } from '../../auth/auth.js';
import { logActivity } from '../../services/platform/activityService.js';
import {
  generateAndSendAdminOtp,
  verifyAdminOtp,
} from '../../services/security/adminOtpService.js';
import { recordServerEvent } from '../../services/platform/serverMonitorService.js';

export function registerRecoveryRoutes(
  adminRouter,
  { checkRateLimit, recordFailure, resetRateLimit },
) {
  /**
   * Step 1 for Password Reset: Request OTP
   */
  adminRouter.post('/auth/forgot-password-request', async (req, res) => {
    const ipKey = `ip_${req.ip}_reset`;
    const ipRate = checkRateLimit(ipKey, 5, 15 * 60 * 1000);
    if (!ipRate.allowed) {
      return res
        .status(429)
        .json({ error: `Too many requests. Please wait ${ipRate.remainingSec}s.` });
    }

    try {
      const { email } = req.body || {};
      if (!email) return res.status(400).json({ error: 'Administrator email is required' });

      const cleanEmail = email.toLowerCase().trim();
      const user = await adminStore.get(
        "SELECT * FROM users WHERE email = ? AND role = 'superadmin'",
        cleanEmail,
      );

      if (!user) {
        return res.status(404).json({ error: 'No administrator account found with this email' });
      }

      const otpResult = await generateAndSendAdminOtp(
        cleanEmail,
        'reset_password',
        user.full_name || 'Administrator',
      );

      if (!otpResult.emailSent)
        return res.status(503).json({ error: 'Could not deliver your verification code.' });
      res.json({
        success: true,
        message: 'Check your email for a reset code.',
        email: cleanEmail,
        emailSent: otpResult.emailSent,
      });
    } catch (err) {
      recordServerEvent({
        level: 'error',
        source: 'admin.recovery',
        message: 'Admin recovery failed',
      });
      res.status(500).json({
        error: 'Admin operation failed.',
      });
    }
  });

  /**
   * Step 2 for Password Reset: Verify OTP & Update Password
   */
  adminRouter.post('/auth/forgot-password-verify', async (req, res) => {
    const ipKey = `ip_${req.ip}_reset`;
    const ipRate = checkRateLimit(ipKey, 5, 15 * 60 * 1000);
    if (!ipRate.allowed) {
      return res
        .status(429)
        .json({ error: `Too many verification attempts. Please wait ${ipRate.remainingSec}s.` });
    }

    try {
      const { email, otp, newPassword } = req.body || {};
      if (!email || !otp || !newPassword) {
        return res.status(400).json({ error: 'Email, OTP, and new password are required' });
      }

      if (newPassword.length < 8) {
        return res.status(400).json({ error: 'New password must be at least 8 characters long.' });
      }

      const cleanEmail = email.toLowerCase().trim();
      const user = await adminStore.get(
        "SELECT * FROM users WHERE email = ? AND role = 'superadmin'",
        cleanEmail,
      );
      if (!user) {
        return res.status(404).json({ error: 'Admin account not found' });
      }

      const verification = await verifyAdminOtp(cleanEmail, otp, 'reset_password');
      if (!verification.valid) {
        recordFailure(ipKey, 5, 15 * 60 * 1000);
        await new Promise((r) => setTimeout(r, 1000));
        return res.status(400).json({ error: verification.error });
      }

      // Hash new password and update in database
      const newHash = hashPassword(newPassword);
      await adminStore.run('UPDATE users SET password_hash = ? WHERE id = ?', newHash, user.id);

      // Clear failed attempts so user is not locked out
      resetRateLimit(`ip_${req.ip}_login`);
      resetRateLimit(`email_${cleanEmail}_login`);
      resetRateLimit(ipKey);

      await logActivity({
        action: 'ADMIN_PASSWORD_RESET',
        actorType: 'admin',
        actorId: user.id,
        actorEmail: cleanEmail,
        actorName: user.full_name,
        orgId: user.org_id,
        ipAddress: req.ip,
        details: { timestamp: new Date().toISOString() },
      });

      res.json({
        success: true,
        message: 'Password reset successfully! You can now log in with your new password.',
      });
    } catch (err) {
      recordServerEvent({
        level: 'error',
        source: 'admin.recovery',
        message: 'Admin recovery failed',
      });
      res.status(500).json({
        error: 'Admin operation failed.',
      });
    }
  });
}
