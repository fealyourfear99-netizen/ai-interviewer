import { getEmailConfig } from '../services/notifications/emailService.js';
import { recordLogin } from '../services/security/loginHistory.js';
import jwt from 'jsonwebtoken';
import { registerSignInLink } from '../services/security/signInLinks.js';
import { db, isPostgresConfigured, pgQueryOne } from '../db/database.js';
import { signToken, authenticateWorkspace } from '../auth/auth.js';
import {
  persistOrgAndUserToPostgres,
  hydrateUserFromPostgres,
} from '../services/supabaseLiveSync.js';
import {
  getSupabaseRuntimeConfig,
  verifySupabaseToken,
  syncSupabaseUser,
} from '../services/supabaseService.js';
import {
  getEffectiveCaptchaConfig,
  issueBuiltinCaptchaChallenge,
} from '../services/security/captchaService.js';

export function registerIdentityRoutes(app, { verifyAuthCaptchaIfApplicable }) {
  app.get('/auth/me', authenticateWorkspace, async (req, res) => {
    try {
      if (
        isPostgresConfigured() &&
        db
          .prepare("SELECT 1 FROM users WHERE id = ? AND password_hash = 'jwt_rehydrated'")
          .get(req.user.id)
      ) {
        await hydrateUserFromPostgres({ id: req.user.id });
      }
      let user = db
        .prepare(
          "SELECT id, full_name, email, phone, job_title, role, COALESCE(org_role, role, 'owner') as org_role, is_verified, approval_status FROM users WHERE id = ?",
        )
        .get(req.user.id);
      if (!user) {
        await hydrateUserFromPostgres({ id: req.user.id, email: req.user.email });
        user = db
          .prepare(
            "SELECT id, full_name, email, phone, job_title, role, COALESCE(org_role, role, 'owner') as org_role, is_verified, approval_status FROM users WHERE id = ?",
          )
          .get(req.user.id);
      }
      const org = db.prepare('SELECT * FROM organizations WHERE id = ?').get(req.user.org_id);
      // A profile save and the next refresh can reach different Vercel instances.
      if (org && isPostgresConfigured()) {
        const company = await pgQueryOne(
          `SELECT name, industry, company_size, country,
        to_jsonb(o)->>'discovery_source' AS discovery_source FROM organizations o WHERE id = $1`,
          [org.id],
        );
        if (company) Object.assign(org, company);
      }
      res.json({ user, org });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ─── Supabase Authentication & User Sync Endpoints ───────────────────────────

  /**
   * Issue a CAPTCHA challenge & return active CAPTCHA configuration (Turnstile / hCaptcha / Built-in Shield)
   */
  app.get('/api/auth/captcha/challenge', (req, res) => {
    try {
      const cfg = getEffectiveCaptchaConfig();
      if (!cfg.enabled) {
        return res.json({ success: true, enabled: false, provider: 'disabled' });
      }

      if (cfg.provider === 'turnstile' || cfg.provider === 'hcaptcha') {
        return res.json({
          success: true,
          enabled: true,
          provider: cfg.provider,
          siteKey: cfg.siteKey,
        });
      }

      const challenge = issueBuiltinCaptchaChallenge();
      return res.json({
        success: true,
        enabled: true,
        provider: 'builtin',
        siteKey: '',
        ...challenge,
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  /**
   * Returns safe public configuration for client-side Supabase SDK, active OAuth providers, and CAPTCHA settings
   */
  app.get('/api/auth/supabase/config', async (req, res) => {
    try {
      const forceRefresh = req.query.refresh === '1';
      const config = await getSupabaseRuntimeConfig({ forceRefresh });
      const captchaCfg = getEffectiveCaptchaConfig();

      res.set('Cache-Control', 'no-store').json({
        success: true,
        ...config,
        emailLinksEnabled: Boolean(
          config.publicAppUrl &&
          config.enabledProviders.email === true &&
          getEmailConfig().isConfigured &&
          (process.env.VERCEL_ENV !== 'preview' || process.env.EMAIL_TEST_RECIPIENTS?.trim()),
        ),
        captcha: {
          enabled: captchaCfg.enabled || Boolean(config.supabaseCaptchaEnabled),
          provider: captchaCfg.provider,
          siteKey: captchaCfg.siteKey,
          supabaseNativeEnabled: Boolean(config.supabaseCaptchaEnabled),
        },
      });
    } catch (err) {
      res.status(503).json({ error: 'Sign-in settings unavailable.' });
    }
  });

  /**
   * Syncs a Supabase authenticated session with local database
   * Automatically creates recruiter profile and organization if first login
   */
  app.post('/api/auth/supabase/sync', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const bodyToken = req.body?.accessToken || req.body?.token;
      const token =
        authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : bodyToken;

      if (!token) {
        return res.status(400).json({ error: 'Supabase access token is required' });
      }

      const supabaseUser = await verifySupabaseToken(token);
      if (!supabaseUser) {
        return res
          .status(401)
          .json({ error: 'Invalid or expired Supabase authentication session' });
      }

      const { companyName } = req.body || {};
      if (isPostgresConfigured()) await hydrateUserFromPostgres({ email: supabaseUser.email });
      const synced = syncSupabaseUser({
        supabaseUser,
        orgName: companyName,
      });
      const fullLocalUser =
        db.prepare('SELECT * FROM users WHERE id = ?').get(synced.user.id) || synced.user;
      await persistOrgAndUserToPostgres(synced.org, fullLocalUser);

      // Existing workspaces may predate OAuth and use a different durable user id.
      const account = isPostgresConfigured()
        ? await pgQueryOne(
            'SELECT id, org_id, org_role, role FROM users WHERE LOWER(email) = LOWER($1)',
            [supabaseUser.email],
          )
        : null;
      const sessionUser =
        account?.org_id === synced.org.id ? { ...synced.user, ...account } : synced.user;
      const jwtToken = signToken({
        id: sessionUser.id,
        org_id: sessionUser.org_id,
        email: sessionUser.email,
        role: sessionUser.role,
      });

      // Only inspect claims after Supabase has verified this token. Refreshed tokens retain session_id.
      if (sessionUser.approval_status === 'approved') {
        const session = jwt.decode(token)?.session_id || supabaseUser.last_sign_in_at || token;
        const metadata = supabaseUser.user_metadata;
        const name =
          sessionUser.fullName && sessionUser.fullName !== 'User'
            ? sessionUser.fullName
            : metadata?.full_name || metadata?.name || sessionUser.fullName;
        await recordLogin(req, { email: sessionUser.email, full_name: name }, 'Recruiter', session);
      }
      res.json({
        success: true,
        token: jwtToken,
        user: sessionUser,
        org: synced.org,
        supabaseUser: {
          id: supabaseUser.id,
          email: supabaseUser.email,
          app_metadata: supabaseUser.app_metadata,
        },
      });
    } catch (err) {
      console.error('Supabase user sync failed');
      res.status(500).json({ error: 'Could not complete sign-in. Please try again.' });
    }
  });

  registerSignInLink(app, '/api/auth/supabase/magic-link', {
    verifyCaptcha: verifyAuthCaptchaIfApplicable,
  });
}
