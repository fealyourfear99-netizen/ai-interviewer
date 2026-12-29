// Use deployment configuration only. Request headers and form fields are not trusted.
export function authOrigins() {
  const preview = process.env.VERCEL_ENV === 'preview';
  const deployed = preview || process.env.VERCEL || process.env.NODE_ENV === 'production';
  const base = preview
    ? process.env.VERCEL_URL && 'https://' + process.env.VERCEL_URL
    : process.env.PUBLIC_APP_URL ||
      process.env.APP_URL ||
      (deployed ? 'https://www.flexhire.live' : 'http://localhost:5173');
  if (!base) return [];
  try {
    const url = new URL(base);
    const local = !deployed && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (
      (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      url.search ||
      url.hash ||
      url.hostname.includes('*')
    )
      return [];
    const origins = [url.origin];
    if (
      preview &&
      process.env.VERCEL_BRANCH_URL &&
      /^[a-z0-9-]+\.vercel\.app$/i.test(process.env.VERCEL_BRANCH_URL)
    )
      origins.push('https://' + process.env.VERCEL_BRANCH_URL);
    if (!preview && ['https://www.flexhire.live', 'https://flexhire.live'].includes(url.origin)) {
      for (const origin of [
        'https://www.flexhire.live',
        'https://flexhire.live',
        'https://admin.flexhire.live',
        'https://app.flexhire.live',
      ])
        if (!origins.includes(origin)) origins.push(origin);
    }
    return origins;
  } catch {
    return [];
  }
}

// Only explicit HTTPS origins, never a path, wildcard or caller-supplied hostname.
export function configuredCorsOrigins() {
  const allowed = new Set();
  for (const entry of (process.env.CORS_ALLOWED_ORIGINS || '').split(',')) {
    const value = entry.trim();
    if (!value.startsWith('https://')) continue;
    try {
      const { origin } = new URL(value);
      if ((value === origin || value === origin + '/') && !origin.includes('*'))
        allowed.add(origin);
    } catch {
      /* Ignore malformed configuration without disrupting other sign-ins. */
    }
  }
  return allowed;
}
