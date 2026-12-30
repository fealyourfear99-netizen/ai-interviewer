// Sign-in URLs must never come from request headers or client-provided redirect URLs.
export function signInOrigin(fallback, env = process.env) {
  const configured = env.PUBLIC_APP_URL || env.APP_URL;
  if (!configured && env.VERCEL_ENV === 'preview') {
    const host = env.VERCEL_URL;
    if (!/^[a-z0-9][a-z0-9-]{0,61}[a-z0-9]\.vercel\.app$/i.test(host || '')) {
      throw new Error('Invalid preview deployment hostname');
    }
    return 'https://' + host;
  }
  const url = new URL(configured || fallback);
  if (
    url.protocol !== 'https:' &&
    !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))
  ) {
    throw new Error('HTTPS is required for sign-in links');
  }
  return url.origin;
}
