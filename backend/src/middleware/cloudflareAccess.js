import { createRemoteJWKSet, jwtVerify } from 'jose';

// Cloudflare authenticates the browser. FlexHire still checks the admin's
// application session, invitation, role and revocation on the API.
export function adminAccessGate(env = process.env, resolveKeys = createRemoteJWKSet) {
  const team = env.CF_ACCESS_TEAM;
  const audience = env.CF_ACCESS_AUD;
  if (!team && !audience && env.CF_ACCESS_REQUIRED !== '1') return (_req, _res, next) => next();
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(team || '') || !audience?.trim())
    throw new Error('Cloudflare Access requires a team name and application audience');
  const issuer = 'https://' + team + '.cloudflareaccess.com';
  const keys = resolveKeys(new URL('/cdn-cgi/access/certs', issuer), { timeoutDuration: 5000 });
  return async (req, res, next) => {
    try {
      const token = req.get('Cf-Access-Jwt-Assertion');
      const { payload } = await jwtVerify(token, keys, {
        algorithms: ['RS256'],
        issuer,
        audience,
        requiredClaims: ['sub', 'exp', 'iat', 'email'],
      });
      const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
      if (!/^[^@\s]+@[^@\s]+$/.test(email)) throw new Error('Missing user identity');
      req.cloudflareAdminEmail = email;
    } catch {
      return res
        .set('Cache-Control', 'private, no-store')
        .status(403)
        .json({ error: 'Cloudflare Access verification required.' });
    }
    next();
  };
}
