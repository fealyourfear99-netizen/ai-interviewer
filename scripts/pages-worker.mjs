// Keep browser requests on the Pages origin so redirects, uploads and cookies
// work without revealing backend credentials or forwarding them to redirects.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/auth/callback') return env.ASSETS.fetch(request);
    if (!env.BACKEND_ORIGIN) return new Response('Backend not configured', { status: 503 });
    const origin = new URL(env.BACKEND_ORIGIN);
    if (
      origin.protocol !== 'https:' ||
      origin.host === url.host ||
      origin.origin !== env.BACKEND_ORIGIN
    )
      return new Response('Invalid backend configuration', { status: 503 });
    origin.pathname = url.pathname;
    origin.search = url.search;
    const forward = new Request(origin, request);
    for (const header of ['host', 'forwarded', 'x-forwarded-host', 'x-forwarded-for', 'x-real-ip'])
      forward.headers.delete(header);
    return fetch(forward, { redirect: 'manual', cache: 'no-store' });
  },
};
