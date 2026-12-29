import { adminSeatCondition, ownerAddress } from '../adminTeam.js';
import { pendingAdmin } from '../adminAccess.js';
import { validInvitation, registerInvitedAdmin } from '../adminInvitations.js';
import crypto from 'crypto';
import { adminStore } from '../../db/adminStore.js';
import { hashPassword, createSignedAdminProfileReceipt } from '../../auth/auth.js';
import { logActivity } from '../../services/platform/activityService.js';
import {
  generateAndSendAdminOtp,
  verifyAdminOtp,
} from '../../services/security/adminOtpService.js';
import { sendPlatformEmail } from '../../services/notifications/emailService.js';
import { recordServerEvent } from '../../services/platform/serverMonitorService.js';

export function registerRegistrationRoutes(
  adminRouter,
  { generateReadableAdminId, checkRateLimit, recordFailure, resetRateLimit },
) {
  // ─────────────────────────────────────────────────────────────────────────────
  // 1. ADMIN AUTHENTICATION & UNIQUE ADMIN ID ONBOARDING
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Public check for Platform Admin Registration Status
   */
  adminRouter.get('/auth/status', async (req, res) => {
    try {
      const adminCount = (
        await adminStore.get(
          `SELECT COUNT(*) as c FROM users WHERE ${adminSeatCondition}`,
          ownerAddress(),
        )
      ).c;

      res.json({
        success: true,
        unlimited: true,
        maxSeats: null,
        registeredAdmins: adminCount,
        canRegister: false,
        invitationRequired: true,
      });
    } catch (err) {
      recordServerEvent({
        level: 'error',
        source: 'admin.registration',
        message: 'Admin registration failed',
      });
      res.status(500).json({
        error: 'Admin operation failed.',
      });
    }
  });

  /**
   * Direct Invited Admin Join: Validate invite code + email + name + password,
   * create the admin account, and require the same access code as any other admin.
   */
  adminRouter.post('/auth/register-direct', async (req, res) => {
    const ipKey = `reg_${req.ip}`;
    const rateCheck = checkRateLimit(ipKey, 15, 15 * 60 * 1000);
    if (!rateCheck.allowed) {
      return res.status(429).json({
        error: `Security Lockout: Too many registration attempts. Please wait ${rateCheck.remainingSec}s.`,
      });
    }

    try {
      const { email, fullName, password, phone, inviteToken } = req.body || {};
      const cleanName = (fullName || '').trim();
      const cleanEmail = (email || '').toLowerCase().trim();

      if (!cleanName || cleanName.length < 2) {
        return res.status(400).json({ error: 'Full Name (at least 2 characters) is required.' });
      }
      if (!cleanEmail || !cleanEmail.includes('@')) {
        return res.status(400).json({ error: 'A valid admin email address is required.' });
      }
      if (!password || password.length < 8) {
        return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      }

      if (!(await validInvitation(inviteToken, cleanEmail))) {
        return res.status(403).json({
          error:
            'A valid admin invitation for this exact email is required. Check your invitation code and email address.',
        });
      }

      const existing = await adminStore.get(
        'SELECT id, role, full_name, admin_uid FROM users WHERE email = ?',
        cleanEmail,
      );
      if (existing) {
        return res.status(400).json({
          error:
            existing.role === 'superadmin'
              ? `This email (${cleanEmail}) is already registered as an Admin (ID: ${existing.admin_uid || 'Assigned'}). Use Sign in instead.`
              : 'An account with this email already exists on the platform.',
        });
      }

      resetRateLimit(ipKey);

      const adminUserId = 'usr_adm_' + crypto.randomUUID();
      const adminOrgId = 'org_platform_admins';
      const adminUid = await generateReadableAdminId(cleanName);
      const passHash = hashPassword(password);

      await registerInvitedAdmin(inviteToken, [
        adminUserId,
        adminOrgId,
        cleanName,
        (phone || '').trim(),
        cleanEmail,
        passHash,
        adminUid,
      ]);

      await logActivity({
        action: 'ADMIN_REGISTERED_DIRECT',
        actorType: 'admin',
        actorId: adminUserId,
        actorEmail: cleanEmail,
        actorName: cleanName,
        orgId: adminOrgId,
        entityType: 'user',
        entityId: adminUserId,
        details: { adminUid },
      });

      const adminProfilePayload = {
        id: adminUserId,
        org_id: adminOrgId,
        email: cleanEmail,
        full_name: cleanName,
        admin_uid: adminUid,
        role: 'superadmin',
      };
      const token = pendingAdmin(adminProfilePayload);
      const profileToken = createSignedAdminProfileReceipt(adminProfilePayload);

      res.json({
        success: true,
        message: 'Joined the admin team successfully!',
        token,
        profileToken,
        adminUid,
        user: {
          id: adminUserId,
          fullName: cleanName,
          email: cleanEmail,
          admin_uid: adminUid,
          role: 'superadmin',
        },
      });
    } catch (err) {
      recordServerEvent({
        level: 'error',
        source: 'admin.registration',
        message: 'Admin registration failed',
      });
      res.status(500).json({
        error: 'Admin operation failed.',
      });
    }
  });

  /**
   * Step 1: Admin Registration Request
   * Requires an active email-bound invitation. Dispatches 6-digit Email OTP.
   */
  adminRouter.post('/auth/register-request', async (req, res) => {
    const ipKey = `reg_${req.ip}`;
    const rateCheck = checkRateLimit(ipKey, 10, 15 * 60 * 1000);
    if (!rateCheck.allowed) {
      return res.status(429).json({
        error: `Security Lockout: Too many registration attempts. Please wait ${rateCheck.remainingSec}s.`,
      });
    }

    try {
      const { email, fullName, password } = req.body || {};
      const cleanName = (fullName || '').trim();
      const cleanEmail = (email || '').toLowerCase().trim();

      if (!cleanName || cleanName.length < 2) {
        return res.status(400).json({ error: 'Full Name (at least 2 characters) is required.' });
      }
      if (!cleanEmail || !cleanEmail.includes('@')) {
        return res.status(400).json({ error: 'A valid admin email address is required.' });
      }
      if (!password || password.length < 8) {
        return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      }

      if (!(await validInvitation(req.body.inviteToken, cleanEmail))) {
        return res
          .status(403)
          .json({ error: 'A valid admin invitation for this email is required.' });
      }
      const existing = await adminStore.get(
        'SELECT id, role, full_name, admin_uid FROM users WHERE email = ?',
        cleanEmail,
      );
      if (existing) {
        if (existing.role === 'superadmin') {
          return res.status(400).json({
            error: `This email (${cleanEmail}) is already registered as an Admin (ID: ${existing.admin_uid || 'Assigned'}). Switch to Admin Login using your Name and Unique ID.`,
            isAlreadyRegistered: true,
            email: cleanEmail,
            adminUid: existing.admin_uid,
            fullName: existing.full_name,
          });
        }
        return res
          .status(400)
          .json({ error: 'An account with this email already exists on the platform.' });
      }

      const otpResult = await generateAndSendAdminOtp(cleanEmail, 'signup_verify', cleanName);

      if (!otpResult.emailSent)
        return res.status(503).json({
          error:
            'Could not send verification email. Ask your administrator to check email delivery.',
        });
      res.json({ success: true, message: 'Check your inbox for your verification code.' });
    } catch (err) {
      recordServerEvent({
        level: 'error',
        source: 'admin.registration',
        message: 'Admin registration failed',
      });
      res.status(500).json({
        error: 'Admin operation failed.',
      });
    }
  });

  /**
   * Step 2: Verify OTP, Create Admin Account & Generate Readable Unique Admin ID
   */
  adminRouter.post('/auth/register-verify', async (req, res) => {
    const ipKey = `reg_${req.ip}`;
    const rateCheck = checkRateLimit(ipKey, 10, 15 * 60 * 1000);
    if (!rateCheck.allowed) {
      return res
        .status(429)
        .json({ error: `Too many verification attempts. Please wait ${rateCheck.remainingSec}s.` });
    }

    try {
      const { email, otp, fullName, password, phone } = req.body || {};
      const cleanName = (fullName || '').trim();
      const cleanEmail = (email || '').toLowerCase().trim();

      if (!cleanName || !cleanEmail || !otp || !password) {
        return res.status(400).json({ error: 'Name, email, password, and OTP are required.' });
      }

      if (!(await validInvitation(req.body.inviteToken, cleanEmail))) {
        return res
          .status(403)
          .json({ error: 'A valid admin invitation for this email is required.' });
      }
      const existing = await adminStore.get('SELECT id FROM users WHERE email = ?', cleanEmail);
      if (existing) {
        return res.status(400).json({ error: 'An account with this email already exists.' });
      }

      if (typeof password !== 'string' || password.length < 8)
        return res.status(400).json({ error: 'Use at least eight characters for your password.' });
      const verification = await verifyAdminOtp(cleanEmail, otp, 'signup_verify');
      if (!verification.valid) {
        recordFailure(ipKey, 10, 15 * 60 * 1000);
        await new Promise((r) => setTimeout(r, 800));
        return res.status(400).json({ error: verification.error });
      }

      resetRateLimit(ipKey);

      const adminUserId = 'usr_adm_' + crypto.randomUUID();
      const adminOrgId = 'org_platform_admins';
      const adminUid = await generateReadableAdminId(cleanName);
      const passHash = hashPassword(password);

      await registerInvitedAdmin(req.body.inviteToken, [
        adminUserId,
        adminOrgId,
        cleanName,
        (phone || '').trim(),
        cleanEmail,
        passHash,
        adminUid,
      ]);

      await logActivity({
        action: 'ADMIN_REGISTERED',
        actorType: 'admin',
        actorId: adminUserId,
        actorEmail: cleanEmail,
        actorName: cleanName,
        orgId: adminOrgId,
        entityType: 'user',
        entityId: adminUserId,
        details: { adminUid },
      });

      try {
        await sendPlatformEmail({
          to: cleanEmail,
          subject: `Welcome to FlexHire Admin — Your Unique ID: ${adminUid}`,
          html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #0f172a; color: #f8fafc; border-radius: 12px;">
            <h2 style="margin: 0 0 8px; color: #ffffff;">Welcome, ${cleanName}!</h2>
            <p style="color: #94a3b8; font-size: 14px; margin: 0 0 18px;">Your FlexHire admin account is ready. Request a one-time access code from your owner after signing in.</p>
            <div style="background: #1e293b; border: 1px solid #334155; border-radius: 8px; padding: 16px; margin-bottom: 18px;">
              <div style="font-size: 12px; color: #94a3b8; margin-bottom: 4px;">Your Unique Admin ID (Required for Login):</div>
              <div style="font-family: 'Courier New', monospace; font-size: 22px; font-weight: 800; color: #818cf8; letter-spacing: 1px;">${adminUid}</div>
            </div>
            <p style="font-size: 13px; color: #cbd5e1; margin: 0;">Whenever you sign in, enter your Name (<strong>${cleanName}</strong>) and Unique Admin ID (<strong>${adminUid}</strong>). We will send an OTP to <strong>${cleanEmail}</strong>.</p>
          </div>
        `,
        });
      } catch (emailErr) {
        console.warn('Welcome email failed');
      }

      const adminProfilePayload = {
        id: adminUserId,
        org_id: adminOrgId,
        email: cleanEmail,
        full_name: cleanName,
        admin_uid: adminUid,
        role: 'superadmin',
      };
      const token = pendingAdmin(adminProfilePayload);
      const profileToken = createSignedAdminProfileReceipt(adminProfilePayload);

      res.json({
        success: true,
        message: 'Super Administrator account created and verified successfully!',
        token,
        profileToken,
        adminUid,
        user: {
          id: adminUserId,
          fullName: cleanName,
          email: cleanEmail,
          admin_uid: adminUid,
          role: 'superadmin',
        },
      });
    } catch (err) {
      recordServerEvent({
        level: 'error',
        source: 'admin.registration',
        message: 'Admin registration failed',
      });
      res.status(500).json({
        error: 'Admin operation failed.',
      });
    }
  });
}
