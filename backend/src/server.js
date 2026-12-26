import { devices, resolveDevice } from './privacy/devices.js';
import 'dotenv/config';
import { monitor } from './incidents/monitor.js';
import { registerBrowserReports } from './incidents/routes.js';
import { support } from './support/routes.js';
import { adminStore } from './db/adminStore.js';
import { refreshSettings } from './services/platform/platformConfigService.js';
import express from 'express';
import { installSecurity, validateAuthBody, production } from './middleware/security.js';
import { candidateRouter } from './candidate/candidateRoutes.js';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';

import { db, initDatabase, isPostgresConfigured, checkPostgresConnection } from './db/database.js';
import { validateJwtSecret } from './auth/auth.js';
import { validateVaultSecret } from './keys/vault.js';
import { createRateLimiter } from './middleware/rateLimit.js';
import multer from 'multer';
import { billingRouter } from './billing/billingRoutes.js';
import { ensureBuiltInLeetCodeSeeded } from './services/leetcodeCatalogService.js';
import { adminRouter } from './admin/adminRoutes.js';
import { getEffectiveSiteConfig } from './services/platform/platformConfigService.js';
import {
  buildRobotsTxt,
  buildSitemapXml,
  DEFAULT_CANONICAL_SITE_URL,
} from './services/platform/seoService.js';
import { recordServerEvent } from './services/platform/serverMonitorService.js';
import { getEmailConfig } from './services/notifications/emailService.js';
import { startSupabaseLiveSync } from './services/supabaseLiveSync.js';
import { registerPrivacy } from './privacy/routes.js';
import { registerContentRoutes } from './routes/content.js';
import { registerSignupRoutes } from './routes/signup.js';
import { registerLoginRoutes } from './routes/login.js';
import { registerPasswordRoutes } from './routes/password.js';
import { registerIdentityRoutes } from './routes/identity.js';
import { registerProviderKeysRoutes } from './routes/providerKeys.js';
import { registerJobsRoutes } from './routes/jobs.js';
import { registerJobManagementRoutes } from './routes/jobManagement.js';
import { registerInvitationsRoutes } from './routes/invitations.js';
import { registerPipelineRoutes } from './routes/pipeline.js';
import { registerDecisionsRoutes } from './routes/decisions.js';
import { registerQuestionsRoutes } from './routes/questions.js';
import { registerCompilerRoutes } from './routes/compiler.js';
import { registerPublicJobsRoutes } from './routes/publicJobs.js';
import { registerInterviewSessionRoutes } from './routes/interviewSession.js';
import { registerSpeechRoutes } from './routes/speech.js';
import { registerAnswersRoutes } from './routes/answers.js';
import { registerProctoringRoutes } from './routes/proctoring.js';
import { registerReportsRoutes } from './routes/reports.js';
import { registerResumesRoutes } from './routes/resumes.js';
import { registerFeedbackRoutes } from './routes/feedback.js';
import { registerExportsRoutes } from './routes/exports.js';
import { registerTeamRoutes } from './routes/team.js';
import { registerWebhooksRoutes } from './routes/webhooks.js';
import { registerSharingRoutes } from './routes/sharing.js';
import { registerCustomProblemsRoutes } from './routes/customProblems.js';
import { registerCareersRoutes } from './routes/careers.js';
import {
  generate6DigitOtp,
  verifyRecruiterOtpCode,
  verifyAuthCaptchaIfApplicable,
} from './auth/recruiterOtp.js';
import {
  normalizeThresholds,
  parseResultsConfig,
  enrichInterviewRow,
  getOrgJobOrNull,
  fetchEnrichedJobInterviews,
} from './interview/results.js';
import { getOrHydrateInterview } from './interview/rehydrate.js';
import { loadCustomProblemMeta, permitsCompiler } from './interview/problemAccess.js';
import { resumeOnFile } from './interview/resume.js';
import { getUserOrgRole } from './auth/orgRole.js';

validateJwtSecret();
validateVaultSecret();

const __filename = fileURLToPath(import.meta.url);

const __dirname = path.dirname(__filename);

// Initialize DB schema & seed LeetCode problem catalog
initDatabase();

ensureBuiltInLeetCodeSeeded();

const app = express();
app.use(monitor);

const PORT = process.env.PORT || 3001;

// Multer memory storage for in-memory resume parsing (PDF, DOCX, TXT up to 10MB)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

app.use((req, res, next) => {
  const reqId = crypto.randomUUID();
  req.requestId = String(reqId);
  res.setHeader('X-Request-Id', req.requestId);
  next();
});

installSecurity(app);

app.use(
  express.json({
    limit: '5mb',
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

// Only the sign-in shell and its hashed browser assets are public.
// Every dashboard operation still goes through the authenticated admin API.
const adminUi = path.resolve(__dirname, '../admin-ui');
app.use(
  '/admin-assets',
  express.static(path.join(adminUi, 'admin-assets'), {
    index: false,
    redirect: false,
    fallthrough: false,
    immutable: true,
    maxAge: '1y',
  }),
);
app.get(['/admin', '/admin.html'], (req, res) => {
  applyNoStoreHeaders(res);
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  return res.sendFile(path.join(adminUi, 'index.html'));
});

registerBrowserReports(app);
app.use(async (req, res, next) => {
  if (req.path === '/health') return next();
  try {
    await refreshSettings(req.originalUrl.startsWith('/api/admin/settings'));
    next();
  } catch (err) {
    res.locals.incidentCause = err;
    res.status(503).json({ error: 'Platform settings temporarily unavailable.' });
  }
});

app.use(resolveDevice);
app.use('/api/devices', devices);
app.use('/api/candidate', candidateRouter);

// Sliding-window rate limiters on sensitive auth, public, compiler & TTS routes
const authLimiter = createRateLimiter({
  windowMs: 15 * 60_000,
  max: 30,
  keyPrefix: 'auth',
  message: 'Too many authentication attempts. Please wait a few minutes.',
});

const publicStartLimiter = createRateLimiter({
  windowMs: 10 * 60_000,
  max: 25,
  keyPrefix: 'pub_start',
  message: 'Too many interview session launches from this IP.',
});

const judgeLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 30,
  keyPrefix: 'judge',
  message: 'Too many code executions. Slow down for a moment.',
});

const ttsLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 60,
  keyPrefix: 'tts',
  message: 'Voice synthesis rate limit reached.',
});

[
  '/api/admin/auth/request-code',
  '/api/admin/auth/verify-code',
  '/api/admin/auth/register-request',
  '/api/admin/auth/register-verify',
  '/api/admin/auth/login-request',
  '/api/admin/auth/login-verify',
  '/api/auth/supabase/magic-link',
  '/auth/resend-code',
  '/auth/verify',
  '/auth/signup',
  '/auth/login',
  '/auth/login-otp-verify',
  '/auth/reset-password',
  '/auth/reset-password-verify',
].forEach((p) => app.use(p, authLimiter, validateAuthBody));

app.use('/public/jobs/:id/start', publicStartLimiter);

app.use('/api/compiler/judge', judgeLimiter);

app.use('/api/tts/speak', ttsLimiter);

registerPrivacy(app);

// Maintenance mode guard (never blocks Admin Panel, health probe, or public site config)
app.use((req, res, next) => {
  const pathUrl = req.path || '';
  if (
    pathUrl.startsWith('/api/admin') ||
    pathUrl === '/admin' ||
    pathUrl === '/admin.html' ||
    pathUrl === '/health' ||
    pathUrl === '/api/site/config' ||
    pathUrl.startsWith('/api/pages/') ||
    pathUrl.startsWith('/p/') ||
    pathUrl.startsWith('/css/') ||
    pathUrl.startsWith('/js/')
  ) {
    return next();
  }
  const siteCfg = getEffectiveSiteConfig();
  if (
    siteCfg.maintenance.enabled &&
    (req.method !== 'GET' ||
      pathUrl.startsWith('/api/') ||
      pathUrl.startsWith('/auth/') ||
      pathUrl.startsWith('/billing/'))
  ) {
    return res.status(503).json({
      error: siteCfg.maintenance.message,
      maintenance: true,
    });
  }
  return next();
});

registerContentRoutes(app);

// Billing routes
app.use('/billing', billingRouter);

// Platform Admin API & routes
app.use('/api/admin', adminRouter);

app.use('/api/support', support);

// Serve static frontend assets
const frontendPath = path.resolve(__dirname, '../../frontend/public');

function applyNoStoreHeaders(res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
}

function sendNoStoreHtml(res, filename) {
  applyNoStoreHeaders(res);
  return res.sendFile(path.resolve(frontendPath, filename));
}

app.get('/robots.txt', (req, res) => {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  return res
    .status(200)
    .send(buildRobotsTxt(process.env.CANONICAL_SITE_URL || DEFAULT_CANONICAL_SITE_URL));
});

app.get('/sitemap.xml', async (req, res) => {
  let resources = [];
  let pages = [];
  try {
    // Older installations acquire SEO columns on their first CMS save.
    const sitemapRows = async (sql) => {
      try {
        return await adminStore.all(sql);
      } catch (err) {
        if (!/noindex/i.test(err.message)) throw err;
        return adminStore.all(sql.replace('noindex, ', ''));
      }
    };
    resources = await sitemapRows(
      'SELECT noindex, slug, updated_at, created_at FROM resources WHERE is_published = 1 ORDER BY sort_order ASC, created_at DESC',
    );
    pages = await sitemapRows(
      "SELECT noindex, slug, content, updated_at, created_at FROM site_pages WHERE is_published = 1 AND length(trim(coalesce(content, ''))) > 0 ORDER BY sort_order ASC, created_at DESC",
    );
  } catch (err) {
    console.warn('Sitemap dynamic fetch fallback:', err?.message);
  }
  const xml = buildSitemapXml({
    mainPages: getEffectiveSiteConfig().mainPages,
    baseUrl: process.env.CANONICAL_SITE_URL || DEFAULT_CANONICAL_SITE_URL,
    resources,
    pages,
  });
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=300');
  return res.status(200).send(xml);
});

app.use(
  express.static(frontendPath, {
    dotfiles: 'deny',
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.html')) {
        applyNoStoreHeaders(res);
      } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  }),
);

// --- Health & Readiness Check ---
app.get('/health', async (req, res) => {
  let sqliteOk = false;
  let sqliteError = null;
  try {
    const probe = db.prepare('SELECT 1 as ok').get();
    sqliteOk = probe?.ok === 1;
  } catch (err) {
    sqliteError = err.message;
  }

  let postgresStatus = { configured: false, connected: null };
  if (isPostgresConfigured()) {
    const pgCheck = await checkPostgresConnection();
    postgresStatus = {
      configured: true,
      connected: pgCheck.connected,
      latencyMs: pgCheck.latencyMs,
      error: pgCheck.error || null,
    };
  }

  res.set('Cache-Control', 'no-store');
  const degraded =
    !sqliteOk ||
    ((postgresStatus.configured || req.query.require === 'postgres') && !postgresStatus.connected);

  if (production())
    return res.status(degraded ? 503 : 200).json({ status: degraded ? 'degraded' : 'ok' });
  const emailCfg = getEmailConfig();
  res.status(degraded ? 503 : 200).json({
    status: degraded ? 'degraded' : 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    requestId: req.requestId,
    checks: {
      sqlite: { connected: sqliteOk, error: sqliteError },
      postgres: postgresStatus,
      email: { configured: !!emailCfg.isConfigured, provider: emailCfg.provider || null },
      memoryRssMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
    },
  });
});

registerSignupRoutes(app, {
  generate6DigitOtp,
  verifyRecruiterOtpCode,
  verifyAuthCaptchaIfApplicable,
});

registerLoginRoutes(app, {
  generate6DigitOtp,
  verifyRecruiterOtpCode,
  verifyAuthCaptchaIfApplicable,
});

registerPasswordRoutes(app, {
  generate6DigitOtp,
  verifyRecruiterOtpCode,
  verifyAuthCaptchaIfApplicable,
});

registerIdentityRoutes(app, { verifyAuthCaptchaIfApplicable });

registerProviderKeysRoutes(app);

registerJobsRoutes(app);

registerJobManagementRoutes(app, { normalizeThresholds, parseResultsConfig, enrichInterviewRow });

registerInvitationsRoutes(app);

registerPipelineRoutes(app, {
  normalizeThresholds,
  enrichInterviewRow,
  getOrgJobOrNull,
  fetchEnrichedJobInterviews,
});

registerDecisionsRoutes(app, {
  normalizeThresholds,
  parseResultsConfig,
  enrichInterviewRow,
  getOrgJobOrNull,
});

registerQuestionsRoutes(app);

registerCompilerRoutes(app, { getOrHydrateInterview, loadCustomProblemMeta, permitsCompiler });

registerPublicJobsRoutes(app);

registerInterviewSessionRoutes(app, { getOrHydrateInterview, loadCustomProblemMeta, resumeOnFile });

registerSpeechRoutes(app, { upload, getOrHydrateInterview });

registerAnswersRoutes(app, { getOrHydrateInterview, loadCustomProblemMeta, resumeOnFile });

registerProctoringRoutes(app, { getOrHydrateInterview, permitsCompiler });

registerReportsRoutes(app);

registerResumesRoutes(app, { upload, getOrHydrateInterview });

registerFeedbackRoutes(app);

registerExportsRoutes(app, { normalizeThresholds, getOrgJobOrNull, fetchEnrichedJobInterviews });

registerTeamRoutes(app, { getUserOrgRole });

registerWebhooksRoutes(app, { getUserOrgRole });

registerSharingRoutes(app);

registerCustomProblemsRoutes(app, { getUserOrgRole });

registerCareersRoutes(app);

// Serve candidate app or recruiter dashboard fallback for client routes
app.use((req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD') {
    return sendNoStoreHtml(res, 'index.html');
  }
  next();
});

// JSON 404 handler for missing API endpoints
app.use((req, res) => {
  res.status(404).json({ error: `Cannot ${req.method} ${req.path}` });
});

app.use((err, req, res, next) => {
  res.locals.incidentCause = err;
  recordServerEvent({
    level: 'error',
    source: 'http:' + req.method + ' ' + (req.route?.path || '[middleware]'),
    message: err?.message || 'Unhandled Express error',
  });
  if (res.headersSent) return next(err);
  res.status(err?.status || 500).json({
    error: production()
      ? 'Unable to process this request.'
      : err?.message || 'Internal Server Error',
  });
});

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`=======================================================`);
    console.log(`🚀 FlexHire running at http://localhost:${PORT}`);
    console.log(`   - Recruiter Dashboard: http://localhost:${PORT}`);
    console.log(`   - Candidate Interview: http://localhost:${PORT}/interview.html?token=<token>`);
    console.log(`   - Health check:        http://localhost:${PORT}/health`);
    console.log(`=======================================================`);
    startSupabaseLiveSync();
  });
}

export default app;
