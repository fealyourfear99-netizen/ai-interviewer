import express from 'express';
import { createRateLimiter } from './rateLimit.js';
import { validateAuthBody } from './security.js';
import { authOrigins, configuredCorsOrigins } from '../services/security/authOrigins.js';

// Cover credential exchanges, verification, recovery and mail, but don't throttle
// session reads, OAuth callbacks, sign-out or interview progress as login attempts.
const identityWrite =
  /^\/(?:auth\/(?:login|login-otp-verify|signup|verify|resend-code|reset-password(?:-verify)?)|api\/(?:auth\/supabase\/(?:sync|magic-link)|admin\/auth\/(?!logout\/?$)[^/]+|candidate\/sign-in))\/?$/i;
const parse = express.json({ limit: '32kb', inflate: false });
const limit = createRateLimiter({
  windowMs: 15 * 60_000,
  max: 30,
  keyPrefix: 'auth',
  message: 'Too many authentication attempts. Please wait a few minutes.',
});

export function identityFirewall(req, res, next) {
  if (req.method !== 'POST' || !identityWrite.test(req.path)) return next();
  res.set('Cache-Control', 'private, no-store');
  const origin = req.get('origin');
  const local =
    !process.env.VERCEL &&
    process.env.NODE_ENV !== 'production' &&
    /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(origin || '');
  // Reject browser writes from untrusted sites before touching the DB or a sender.
  // Server clients without an Origin still have to pass normal authentication.
  const allowed = new Set([...authOrigins(), ...configuredCorsOrigins()]);
  if (origin ? !local && !allowed.has(origin) : req.get('sec-fetch-site') === 'cross-site')
    return res.status(403).json({ error: 'Open the sign-in page on the original site.' });
  if (!req.is('application/json')) return res.status(415).json({ error: 'Expected JSON.' });
  return limit(req, res, () =>
    parse(req, res, (err) => {
      // Body-parser errors can contain the original secret or a fragment of the input.
      if (err)
        return res
          .status([413, 415].includes(err.status) ? err.status : 400)
          .json({ error: 'Invalid or oversized sign-in request.' });
      return validateAuthBody(req, res, next);
    }),
  );
}
