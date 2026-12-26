import { randomBytes, createHash } from 'node:crypto';
import express from 'express';
import { createRateLimiter } from './rateLimit.js';

const cookie = '__Host-fh_gate';
const options = { httpOnly: true, secure: true, sameSite: 'lax', path: '/' };
const lifetime = 60 * 60 * 1000;
const digest = (value) => createHash('sha256').update(value).digest('hex');
const form = (
  invalid,
) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Private access · FlexHire</title>
<style>body{background:#faf8ef;color:#19352a;font:1rem/1.5 system-ui;margin:0;padding:1rem}main{max-width:24rem;margin:10vh auto;background:white;border:1px solid #cdd8ca;padding:clamp(1rem,5vw,2rem);border-radius:1rem}input,button{display:block;box-sizing:border-box;width:100%;padding:.85rem;border:1px solid #648370;border-radius:.5rem;font:inherit;margin:.5rem 0 1rem}button{background:#115e48;color:white;cursor:pointer}a{color:#115e48}h1{font-size:1.7rem}b{color:#935130}</style></head>
<body><main>FlexHire · Private preview<h1>Admin access</h1><p>Enter your private key to continue to FlexHire sign-in.</p>
${invalid ? '<b role="alert">Key not recognized. Check your key and try again.</b>' : ''}
<form method="post" action="/admin"><label>Preview access key<input type="password" name="key" required maxlength="43" autocomplete="off"></label><button>Continue to sign in</button></form><a href="/">Back to FlexHire</a></main></body></html>`;

// Single-instance preview only. A restart invalidates every short-lived gate cookie.
// Keys are independent of FlexHire session tokens and never grant a dashboard role.
export function privateAdmin(env = process.env) {
  if (env.ADMIN_GATE_REQUIRED === undefined && env.ADMIN_GATE_KEYS === undefined)
    return (_req, _res, next) => next();
  const keys = new Map();
  const origin = env.PUBLIC_APP_URL;
  if (
    env.ADMIN_GATE_REQUIRED !== '1' ||
    !origin?.startsWith('https://') ||
    new URL(origin).origin !== origin ||
    !env.ADMIN_GATE_KEYS
  )
    throw Error('Missing private admin configuration');
  for (const pair of env.ADMIN_GATE_KEYS.split(',')) {
    const [email, hash, ...rest] = pair.split(':');
    if (
      rest.length ||
      !/^\S+@\S+$/.test(email) ||
      !/^[a-f0-9]{64}$/.test(hash || '') ||
      keys.has(hash)
    )
      throw Error('Invalid private admin key configuration');
    keys.set(hash, email.toLowerCase());
  }
  const sessions = new Map();
  const router = express.Router();
  const gateCookie = (req) =>
    req.headers.cookie
      ?.split(/;\s*/)
      .find((x) => x.startsWith(cookie + '='))
      ?.slice(cookie.length + 1);
  router.use((req, res, next) => {
    res.set({ 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' });
    if (req.baseUrl.toLowerCase() === '/admin' && req.method === 'POST' && req.path === '/')
      return next();
    const sid = gateCookie(req);
    const session = sessions.get(sid);
    if (
      !session ||
      session.until <= Date.now() ||
      (req.cloudflareAdminEmail && req.cloudflareAdminEmail !== session.email)
    ) {
      if (req.method === 'GET' && /^\/admin(?:\.html)?\/?$/i.test(req.originalUrl.split('?')[0]))
        return res.status(401).send(form(false));
      return res.status(403).json({ error: 'Private admin access required.' });
    }
    req.privateAdminEmail = session.email;
    if (
      req.method === 'POST' &&
      /^\/api\/admin\/auth\/logout\/?$/i.test(req.originalUrl.split('?')[0])
    ) {
      sessions.delete(sid);
      res.clearCookie(cookie, options);
    }
    next('router');
  });
  router.post(
    '/',
    createRateLimiter({ keyPrefix: 'private-admin', max: 20 }),
    express.urlencoded({ extended: false, limit: '1kb' }),
    (req, res) => {
      if (req.get('origin') !== origin) return res.sendStatus(403);
      const key = req.body?.key;
      const email = typeof key === 'string' && /^[\w-]{43}$/.test(key) && keys.get(digest(key));
      if (!email || (req.cloudflareAdminEmail && req.cloudflareAdminEmail !== email))
        return res.status(403).send(form(true));
      for (const [id, s] of sessions)
        if (s.until <= Date.now() || s.email === email) sessions.delete(id);
      const id = randomBytes(32).toString('base64url');
      sessions.set(id, { email, until: Date.now() + lifetime });
      res.cookie(cookie, id, { ...options, maxAge: lifetime }).redirect(303, '/admin');
    },
  );
  return router;
}
