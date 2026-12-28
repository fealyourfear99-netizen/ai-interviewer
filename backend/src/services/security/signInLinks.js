import { authOrigins } from './authOrigins.js';
import { isPostgresConfigured, pgQueryOne } from '../../db/database.js';
import { createRateLimiter } from '../../middleware/rateLimit.js';
import {
  getEmailConfig,
  recipientAllowed,
  sendSignInEmail,
} from '../notifications/emailService.js';
import { recordServerEvent } from '../platform/serverMonitorService.js';
import {
  getSupabaseAdmin,
  getSupabaseAuthSettings,
  getSupabaseClient,
  getSupabaseCredentials,
} from '../supabaseService.js';

const limitByIp = createRateLimiter({
  windowMs: 900_000,
  max: 12,
  keyPrefix: 'sign-in-link',
});
const normalize = (value) => (typeof value === 'string' ? value.trim().toLowerCase() : '');
const limitByAddress = createRateLimiter({
  windowMs: 900_000,
  max: 4,
  keyPrefix: 'sign-in-mailbox',
  keyGenerator: (req) => normalize(req.body?.email).slice(0, 254),
});
const notice = 'If this address is eligible, check your inbox for a one-time sign-in link.';

// generateLink can create a new identity. Only request a link for an existing, confirmed
// Supabase account. Access to the dashboard is checked independently after verification.
async function findRecipient(email, admin) {
  return pgQueryOne(
    `SELECT au.id, au.recovery_sent_at > now() - interval '60 seconds' AS recent
     FROM auth.users au
     WHERE lower(au.email)=$1 AND au.email_confirmed_at IS NOT NULL
       AND au.deleted_at IS NULL AND (au.banned_until IS NULL OR au.banned_until <= now())
       AND NOT au.is_sso_user
       AND ($2::boolean = false OR lower(au.email)=$3 OR EXISTS (
         SELECT 1 FROM public.users u JOIN public.admin_team t ON t.email=u.email
         WHERE u.email=$1 AND u.role='superadmin' AND u.is_verified=1
           AND u.approval_status='approved' AND t.permission IN ('developer','administrator')
       ))`,
    [email, admin, normalize(process.env.ADMIN_EMAIL)],
  );
}

// Coalesce simultaneous clicks in this worker. Supabase tracks the cross-request cooldown.
const pending = new Map();
async function deliverOnce(email, admin, captchaToken) {
  if (!recipientAllowed(email)) {
    if (!process.env.EMAIL_TEST_RECIPIENTS?.trim()) throw new Error('Preview mail disabled');
    return;
  }
  const key = (admin ? 'admin:' : 'workspace:') + email;
  if (pending.has(key)) return pending.get(key);
  const delivery = deliver(email, admin, captchaToken);
  pending.set(key, delivery);
  try {
    await delivery;
  } finally {
    pending.delete(key);
  }
}

async function deliver(email, admin, captchaToken) {
  const [origin] = authOrigins();
  const { provider } = getEmailConfig();
  if (!origin || provider === 'none') throw new Error('Sign-in unavailable');
  const settings = await getSupabaseAuthSettings();
  if (settings.external?.email !== true) throw new Error('Email sign-in disabled');
  const { serviceRoleKey } = getSupabaseCredentials();
  const customMail = ['smtp', 'resend'].includes(provider);
  if (
    !customMail ||
    !serviceRoleKey ||
    !isPostgresConfigured() ||
    settings.supabaseCaptchaEnabled
  ) {
    // Preserve hosted delivery on installations without a custom sender or with native CAPTCHA.
    const { error } = await getSupabaseClient().auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: false,
        captchaToken,
        emailRedirectTo: origin + (admin ? '/admin' : '/auth/callback'),
      },
    });
    if (error) throw error;
    return;
  }

  const recipient = await findRecipient(email, admin);
  if (!recipient || recipient.recent) return;
  const { data, error } = await getSupabaseAdmin().auth.admin.generateLink({
    type: 'magiclink',
    email,
  });
  if (error) throw error;
  const hash = data?.properties?.hashed_token;
  if (
    !hash ||
    data.properties.verification_type !== 'magiclink' ||
    data.user?.id !== recipient.id ||
    normalize(data.user.email) !== email
  ) {
    throw new Error('Unexpected sign-in identity');
  }
  // Never trust the caller's Host, Origin or redirectTo. The fragment is removed by
  // the confirmation page and never sent in a request to FlexHire.
  const link = new URL('/auth/callback', origin);
  link.hash = new URLSearchParams({
    sign_in: hash,
    destination: admin ? 'admin' : 'workspace',
  }).toString();
  const delivery = await sendSignInEmail(email, link.href, admin);
  if (!delivery.sent)
    throw Object.assign(new Error('Sign-in mail unavailable'), { status: delivery.status });
}

export function registerSignInLink(router, path, { admin = false, verifyCaptcha } = {}) {
  router.post(
    path,
    (req, res, next) => {
      res.set('Cache-Control', 'no-store');
      next();
    },
    limitByIp,
    limitByAddress,
    async (req, res) => {
      try {
        if (!admin) {
          const check = await verifyCaptcha(req);
          if (!check.valid)
            return res.status(400).json({ error: check.error, captchaFailed: true });
        }
        const email = normalize(req.body?.email);
        if (email.length > 254 || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email)) {
          return res.status(400).json({ error: 'Enter a valid email address.' });
        }
        await deliverOnce(email, admin, req.body?.captchaToken);
        res.json({ success: true, message: notice });
      } catch (error) {
        const rateLimited = error?.status === 429;
        // Do not expose provider details, tokens or recipient addresses in errors.
        recordServerEvent({
          source: 'auth.email-link',
          message: 'Could not send sign-in link',
          details: { status: rateLimited ? 429 : 503 },
        });
        if (rateLimited) res.set('Retry-After', '60');
        res.status(rateLimited ? 429 : 503).json({
          error: rateLimited
            ? 'Please wait before requesting another sign-in link.'
            : 'Email links are unavailable right now. Please use another sign-in method.',
        });
      }
    },
  );
}
