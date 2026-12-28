import { registerSignInLink } from '../../services/security/signInLinks.js';
import { mountSupport } from '../../support/routes.js';
import { teamWrite } from '../adminTeam.js';
import { pendingAdmin, mountAccess } from '../adminAccess.js';
import crypto from 'crypto';
import { adminStore } from '../../db/adminStore.js';
import { hashPassword, verifyToken } from '../../auth/auth.js';
import { logActivity } from '../../services/platform/activityService.js';
import { recordServerEvent } from '../../services/platform/serverMonitorService.js';
import { verifySupabaseToken } from '../../services/supabaseService.js';

export function registerIdentityRoutes(
  adminRouter,
  { generateReadableAdminId, workspaceOwner, requireAdmin },
) {
  registerSignInLink(adminRouter, '/auth/email-link', { admin: true });

  /**
   * Supabase Auth Token Exchange for Superadmin Gateway
   */
  adminRouter.post('/auth/supabase-exchange', async (req, res) => {
    try {
      const accessToken = (req.body?.accessToken || '').trim();
      if (!accessToken) {
        return res.status(400).json({ error: 'Supabase accessToken is required.' });
      }

      const sbUser = await verifySupabaseToken(accessToken);
      if (!sbUser?.email_confirmed_at || !sbUser.email) {
        return res.status(401).json({ error: 'Invalid or expired Supabase session.' });
      }

      if (!sbUser.email_confirmed_at)
        return res.status(403).json({ error: 'Verify your email first.' });
      const cleanEmail = sbUser.email.toLowerCase().trim();
      const displayName = (
        sbUser.user_metadata?.full_name ||
        sbUser.user_metadata?.name ||
        cleanEmail.split('@')[0] ||
        'Platform Admin'
      ).trim();

      const principal = await workspaceOwner(cleanEmail);
      if (principal?.denied)
        return res.status(403).json({ error: 'Active verified owner required.' });
      if (principal) {
        await logActivity({
          action: 'ADMIN_LOGIN_SUPABASE',
          actorType: 'admin',
          actorId: principal.id,
          actorEmail: cleanEmail,
          actorName: principal.full_name,
          ipAddress: req.ip,
        });
        return res
          .set('Cache-Control', 'no-store')
          .json({ success: true, token: pendingAdmin(principal), user: principal });
      }

      let adminUser = await adminStore.get(`SELECT * FROM users WHERE email = ?`, cleanEmail);

      if (adminUser && adminUser.role !== 'superadmin') {
        return res.status(403).json({
          error: `Access denied: ${cleanEmail} is registered as a recruiter, not a Superadmin.`,
        });
      }

      if (!adminUser) {
        // Only the explicitly configured founding owner can bootstrap through verified OAuth.
        if (
          !sbUser.email_confirmed_at ||
          cleanEmail !== process.env.ADMIN_EMAIL?.trim().toLowerCase()
        ) {
          return res.status(403).json({
            error: `No Superadmin account found for ${cleanEmail}. Please register an Admin ID first or sign in with an authorized admin email.`,
          });
        }

        const adminUserId = 'usr_adm_' + crypto.randomUUID();
        const adminOrgId = 'org_platform_admins';
        const adminUid = await generateReadableAdminId(displayName);
        const randomPassHash = hashPassword(crypto.randomUUID());

        await teamWrite([
          [
            "INSERT INTO organizations(id,name) VALUES (?,'Platform Operations') ON CONFLICT(id) DO NOTHING",
            [adminOrgId],
          ],
          [
            `INSERT INTO users(id,org_id,full_name,email,password_hash,role,admin_uid,is_verified,approval_status,last_login_at)
          VALUES(?,?,?,?,?,'superadmin',?,1,'approved',CURRENT_TIMESTAMP)`,
            [adminUserId, adminOrgId, displayName, cleanEmail, randomPassHash, adminUid],
          ],
        ]);

        adminUser = await adminStore.get(`SELECT * FROM users WHERE id = ?`, adminUserId);
      } else {
        if (adminUser.approval_status === 'suspended' || adminUser.approval_status === 'rejected') {
          return res.status(403).json({ error: 'This administrator account has been suspended.' });
        }
        await adminStore.run(
          `UPDATE users SET is_verified = 1, last_login_at = CURRENT_TIMESTAMP WHERE id = ?`,
          adminUser.id,
        );
      }

      const token = pendingAdmin({
        id: adminUser.id,
        org_id: adminUser.org_id,
        email: adminUser.email,
        role: 'superadmin',
        admin_uid: adminUser.admin_uid,
        full_name: adminUser.full_name,
      });

      await logActivity({
        action: 'ADMIN_LOGIN_SUPABASE',
        actorType: 'admin',
        actorId: adminUser.id,
        actorEmail: adminUser.email,
        actorName: adminUser.full_name,
        orgId: adminUser.org_id,
        entityType: 'user',
        entityId: adminUser.id,
        details: {
          adminUid: adminUser.admin_uid,
          provider: sbUser.app_metadata?.provider || 'supabase',
        },
        ipAddress: req.ip,
      });

      res.json({
        success: true,
        token,
        user: {
          id: adminUser.id,
          full_name: adminUser.full_name,
          email: adminUser.email,
          admin_uid: adminUser.admin_uid,
          role: adminUser.role,
        },
      });
    } catch (err) {
      recordServerEvent({
        level: 'error',
        source: 'admin',
        message: 'Admin session exchange failed',
      });
      res.status(500).json({ error: 'Could not complete admin sign-in. Please try again.' });
    }
  });

  /**
   * Verify Current Admin Session
   */
  mountAccess(adminRouter, requireAdmin);
  mountSupport(adminRouter, requireAdmin);
  adminRouter.get(
    '/auth/me',
    (req, res, next) => {
      res.set('Cache-Control', 'no-store');
      const claims = verifyToken(req.headers.authorization?.split(' ')[1]);
      if (claims?.type === 'admin_pending') {
        return res.json({
          pending: true,
          owner: claims.email === process.env.ADMIN_EMAIL?.trim().toLowerCase(),
        });
      }
      return requireAdmin(req, res, next);
    },
    async (req, res) => {
      res.json({
        success: true,
        user: req.admin,
      });
    },
  );
}
