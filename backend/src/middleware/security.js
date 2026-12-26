import { privateAdmin } from './privateAdmin.js';
import { adminAccessGate } from './cloudflareAccess.js';
import cors from 'cors';
const headers = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(self), microphone=(self), fullscreen=(self), geolocation=()',
  'Content-Security-Policy': "base-uri 'self'; object-src 'none'; frame-ancestors 'self'",
};

export const production = () => process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';

export function installSecurity(app) {
  app.disable('x-powered-by');
  const origins = new Set(
    [
      'flexhire.live',
      'www.flexhire.live',
      'admin.flexhire.live',
      'app.flexhire.live',
      'blog.flexhire.live',
      'pricing.flexhire.live',
      process.env.VERCEL_URL,
      process.env.VERCEL_PROJECT_PRODUCTION_URL,
    ]
      .filter(Boolean)
      .map((host) => 'https://' + host),
  );
  for (const value of (process.env.CORS_ALLOWED_ORIGINS || '').split(',')) {
    if (value.trim().startsWith('https://')) origins.add(new URL(value.trim()).origin);
  }
  app.use((req, res, next) => {
    res.set(headers);
    if (/^\/admin(?:\.html)?\/?$/i.test(req.path)) {
      res.set({
        'X-Frame-Options': 'DENY',
        'Content-Security-Policy':
          "base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self' https://cdn.termsfeedtag.com",
        'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      });
    }
    if (
      req.headers.authorization ||
      req.method !== 'GET' ||
      /^\/(?:auth|api|org|billing)(?:\/|$)/i.test(req.path)
    )
      res.set('Cache-Control', 'private, no-store');
    const json = res.json.bind(res);
    res.json = (body) => {
      if (production() && res.statusCode >= 500 && req.path !== '/health') {
        return json({
          error: 'Service temporarily unavailable. Please try again.',
          requestId: req.requestId,
        });
      }
      return json(body);
    };
    next();
  });
  app.use(
    ['/admin', '/admin.html', '/admin-assets', '/api/admin'],
    adminAccessGate(),
    privateAdmin(),
  );
  app.use(
    cors({
      origin(origin, done) {
        const local =
          !production() && /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin);
        done(null, Boolean(origin && (origins.has(origin) || local)));
      },
      exposedHeaders: ['X-Incident-ID', 'X-Voice-Recovered', 'X-Request-Id', 'Retry-After'],
    }),
  );
}

export function validateAuthBody(req, res, next) {
  if (req.method !== 'POST') return next();
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body))
    return res.status(400).json({ error: 'Expected a JSON object.' });
  if ('email' in body) {
    if (
      typeof body.email !== 'string' ||
      body.email.length > 254 ||
      !/^[^\s<>@\x00-\x1f]+@[^\s<>@\x00-\x1f]+\.[^\s<>@\x00-\x1f]+$/.test(body.email.trim())
    )
      return res.status(400).json({ error: 'Enter a valid email address.' });
    body.email = body.email.trim();
  }
  for (const key of [
    'fullName',
    'companyName',
    'jobTitle',
    'phone',
    'industry',
    'country',
    'website',
  ]) {
    const value = body[key];
    if (
      value != null &&
      (typeof value !== 'string' || value.length > 512 || /[<>\x00-\x1f]/.test(value))
    )
      return res.status(400).json({ error: 'Invalid profile field.' });
  }
  if ('password' in body) {
    const creating = /\/(?:signup|reset-password|reset-password-verify)\/?$/i.test(
      req.originalUrl.split('?')[0],
    );
    if (
      typeof body.password !== 'string' ||
      body.password.length > 1024 ||
      (creating && (body.password.length < 8 || Buffer.byteLength(body.password) > 72))
    )
      return res
        .status(400)
        .json({ error: 'Use at least 8 characters and at most 72 bytes for a new password.' });
  }
  return next();
}
