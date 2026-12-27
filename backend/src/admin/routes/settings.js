import { adminStore } from '../../db/adminStore.js';
import { logActivity } from '../../services/platform/activityService.js';
import { sendTestEmail, getSmtpConfig } from '../../services/notifications/emailService.js';
import {
  getEffectivePaymentConfig,
  getEffectiveAuthConfig,
  getEffectiveSiteConfig,
} from '../../services/platform/platformConfigService.js';
import { recordServerEvent } from '../../services/platform/serverMonitorService.js';
import { checkPostgresConnection, getPostgresConfig } from '../../db/postgres.js';
import { getSupabasePublicConfig, isSupabaseConfigured } from '../../services/supabaseService.js';
import { getEffectiveCaptchaConfig } from '../../services/security/captchaService.js';
import { runMigration as runPostgresMigration } from '../../db/migrateToPostgres.js';

export function registerSettingsRoutes(adminRouter, { requireAdmin, upsertPlatformSettings }) {
  // ─────────────────────────────────────────────────────────────────────────────
  // 8. PLATFORM GLOBAL SETTINGS & SMTP CONFIGURATION
  // ─────────────────────────────────────────────────────────────────────────────

  adminRouter.get('/settings', requireAdmin, async (req, res) => {
    try {
      const settings = await adminStore.all('SELECT * FROM platform_settings');
      const settingsMap = {};
      settings.forEach((s) => {
        if (!s.key.startsWith('cms.')) settingsMap[s.key] = s.value;
      });

      const emailConfig = getSmtpConfig();
      const paymentConfig = getEffectivePaymentConfig();
      const authConfig = getEffectiveAuthConfig();
      const siteConfig = getEffectiveSiteConfig();
      const responseSettings = { ...settingsMap };

      // Mask passwords and API secrets for security
      const maskSecretValue = (val) =>
        val && String(val).length > 6
          ? String(val).slice(0, 5) + '••••••••'
          : val
            ? '••••••••'
            : '';
      if (responseSettings.smtp_pass) responseSettings.smtp_pass = '••••••••';
      for (const secretKey of [
        'database_url',
        'resend_api_key',
        'stripe_secret_key',
        'stripe_webhook_secret',
        'razorpay_key_secret',
        'razorpay_webhook_secret',
        'supabase_service_role_key',
        'turnstile_secret_key',
        'hcaptcha_secret_key',
      ]) {
        if (responseSettings[secretKey]) {
          responseSettings[secretKey] = maskSecretValue(responseSettings[secretKey]);
        }
      }

      const pgHealth = await checkPostgresConnection();
      const pgConfig = getPostgresConfig();
      const captchaStatus = getEffectiveCaptchaConfig();

      res.json({
        success: true,
        settings: responseSettings,
        paymentStatus: {
          upiId: paymentConfig.upiId,
          upiName: paymentConfig.upiName,
          usdToInrRate: paymentConfig.usdToInrRate,
          bankDetails: paymentConfig.bankDetails,
          bankTransferConfigured: paymentConfig.bankTransferConfigured,
          stripeConfigured: paymentConfig.stripeConfigured,
          stripePublishableKey: paymentConfig.stripePublishableKey,
          hasStripeSecret: Boolean(paymentConfig.stripeSecretKey),
          hasStripeWebhookSecret: Boolean(paymentConfig.stripeWebhookSecret),
          razorpayConfigured: paymentConfig.razorpayConfigured,
          razorpayKeyId: paymentConfig.razorpayKeyId,
          hasRazorpaySecret: Boolean(paymentConfig.razorpayKeySecret),
          hasRazorpayWebhookSecret: Boolean(paymentConfig.razorpayWebhookSecret),
          enableCard: paymentConfig.enableCard,
          enableUpiDirect: paymentConfig.enableUpiDirect,
          enableBankTransfer: paymentConfig.enableBankTransfer,
          enableRazorpay: paymentConfig.enableRazorpay,
          autoApprovePayments: paymentConfig.autoApprovePayments !== false,
        },
        authConfig,
        captchaStatus,
        siteConfig,
        emailStatus: {
          isConfigured: emailConfig.isConfigured,
          provider: emailConfig.provider,
          preferredProvider: emailConfig.preferredProvider,
          host: emailConfig.host,
          port: emailConfig.port,
          user: emailConfig.user,
          fromName: emailConfig.fromName,
          fromEmail: emailConfig.fromEmail,
          hasPass: Boolean(emailConfig.pass && emailConfig.pass.trim().length > 3),
          secure: emailConfig.secure,
        },
        databaseStatus: {
          engine: pgHealth.connected ? 'PostgreSQL' : 'SQLite',
          isPostgresConnected: pgHealth.connected,
          postgresLatencyMs: pgHealth.latencyMs,
          postgresVersion: pgHealth.version || null,
          postgresError: pgHealth.error || null,
          hasDatabaseUrl: Boolean(process.env.DATABASE_URL || settingsMap.database_url),
          sqliteFile: 'ai_interviewer.db',
        },
        supabaseStatus: {
          isConfigured: isSupabaseConfigured(),
          ...getSupabasePublicConfig(),
        },
      });
    } catch (err) {
      recordServerEvent({ level: 'error', source: 'admin', message: err.message });
      res.status(500).json({
        error: process.env.NODE_ENV === 'production' ? 'Admin operation failed.' : err.message,
      });
    }
  });

  adminRouter.put('/settings', requireAdmin, async (req, res) => {
    try {
      const { settings } = req.body || {};
      if (!settings || typeof settings !== 'object') {
        return res.status(400).json({ error: 'Settings object is required' });
      }

      await upsertPlatformSettings(settings);

      await logActivity({
        action: 'PLATFORM_SETTINGS_UPDATED',
        actorType: 'admin',
        actorId: req.admin.id,
        actorEmail: req.admin.email,
        actorName: req.admin.full_name,
        details: { updatedKeys: Object.keys(settings) },
      });

      res.json({ success: true, message: 'Platform settings updated successfully.' });
    } catch (err) {
      recordServerEvent({ level: 'error', source: 'admin', message: err.message });
      res.status(500).json({
        error: process.env.NODE_ENV === 'production' ? 'Admin operation failed.' : err.message,
      });
    }
  });

  /**
   * Dispatch live test email to verify SMTP handshake & delivery
   */
  adminRouter.post('/settings/test-email', requireAdmin, async (req, res) => {
    try {
      const { recipientEmail, settings } = req.body || {};
      if (settings && typeof settings === 'object') {
        await upsertPlatformSettings(settings);
      }
      const target = (recipientEmail || req.admin.email).toLowerCase().trim();

      const result = await sendTestEmail(target);

      await logActivity({
        action: 'SMTP_TEST_SENT',
        actorType: 'admin',
        actorId: req.admin.id,
        actorEmail: req.admin.email,
        actorName: req.admin.full_name,
        details: { recipient: target, messageId: result.messageId },
      });

      res.json({
        success: true,
        message: `Done — mail sent to ${target}.`,
        result,
      });
    } catch (err) {
      res.status(400).json({ error: 'SMTP Test Failed: ' + err.message });
    }
  });

  /**
   * Test PostgreSQL Connection
   */
  adminRouter.post('/settings/test-db', requireAdmin, async (req, res) => {
    try {
      const health = await checkPostgresConnection();
      if (health.connected) {
        await logActivity({
          action: 'DB_CONNECTION_TEST',
          actorType: 'admin',
          actorId: req.admin.id,
          actorEmail: req.admin.email,
          actorName: req.admin.full_name,
          details: { status: 'connected', latencyMs: health.latencyMs, version: health.version },
        });
        res.json({
          success: true,
          message: `Connected to PostgreSQL in ${health.latencyMs}ms! (${health.version.split(' ')[0]} ${health.version.split(' ')[1] || ''})`,
          health,
        });
      } else {
        res.status(400).json({
          success: false,
          error: `Could not connect to PostgreSQL: ${health.error}`,
          health,
        });
      }
    } catch (err) {
      recordServerEvent({ level: 'error', source: 'admin', message: err.message });
      res.status(500).json({
        error: process.env.NODE_ENV === 'production' ? 'Admin operation failed.' : err.message,
      });
    }
  });

  /**
   * Execute SQLite -> PostgreSQL Migration
   */
  adminRouter.post('/settings/migrate-pg', requireAdmin, async (req, res) => {
    try {
      if (process.env.VERCEL)
        return res
          .status(409)
          .json({ error: 'Production already uses PostgreSQL. Local imports are disabled.' });
      const result = await runPostgresMigration();
      await logActivity({
        action: 'DB_MIGRATION_EXECUTED',
        actorType: 'admin',
        actorId: req.admin.id,
        actorEmail: req.admin.email,
        actorName: req.admin.full_name,
        details: { counts: result.counts },
      });
      res.json({
        success: true,
        message: result.schemaOnly
          ? 'PostgreSQL schema ready. No SQLite source file was found.'
          : 'Import complete. Existing PostgreSQL records were retained.',
        schemaOnly: Boolean(result.schemaOnly),
        existing: result.existing ?? {},
        counts: result.counts,
      });
    } catch (err) {
      res.status(400).json({
        success: false,
        error: 'PostgreSQL Migration Failed: ' + err.message,
      });
    }
  });
}
