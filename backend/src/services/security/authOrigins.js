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
    if (!preview && url.origin === 'https://www.flexhire.live')
      origins.push('https://flexhire.live');
    return origins;
  } catch {
    return [];
  }
}
