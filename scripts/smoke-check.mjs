// Post-deployment smoke verification for FlexHire preview and production URLs.
// Read-only HTTP checks only: never creates data, sends emails, or triggers payments.

const target = (process.argv[2] || process.env.SMOKE_BASE_URL || '').trim().replace(/\/+$/, '');
if (!target) {
  console.error('Usage: node scripts/smoke-check.mjs <https://preview-url-or-production-url>');
  process.exit(1);
}

let parsed;
try {
  parsed = new URL(target);
} catch {
  console.error(`Invalid URL: ${target}`);
  process.exit(1);
}

const isLocal = ['localhost', '127.0.0.1'].includes(parsed.hostname);
if (parsed.protocol !== 'https:' && !isLocal) {
  console.error(`Refusing non-HTTPS remote smoke target: ${target}`);
  process.exit(1);
}

const routes = [
  { path: '/health', expectJsonOk: true },
  { path: '/' },
  { path: '/pricing' },
  { path: '/privacy' },
  { path: '/terms' },
  { path: '/signin' },
  { path: '/robots.txt' },
  { path: '/sitemap.xml' },
];

const maxLatencyMs = Math.max(200, Number(process.env.SMOKE_MAX_LATENCY_MS || 5000));
const requiredHeaders = ['x-content-type-options', 'x-frame-options', 'content-security-policy'];

let failed = 0;

for (const route of routes) {
  const url = `${target}${route.path}`;
  const start = Date.now();
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(15000),
      headers: { 'User-Agent': 'FlexHire-Smoke-Check/1.0' },
    });
    const latencyMs = Date.now() - start;

    if (res.status !== 200) {
      console.error(`FAIL ${route.path}: HTTP ${res.status} (${latencyMs}ms)`);
      failed += 1;
      continue;
    }

    if (latencyMs > maxLatencyMs) {
      console.error(`FAIL ${route.path}: latency ${latencyMs}ms exceeded ${maxLatencyMs}ms`);
      failed += 1;
      continue;
    }

    if (route.expectJsonOk) {
      const body = await res.json();
      if (body?.status !== 'ok') {
        console.error(`FAIL ${route.path}: unexpected status payload ${JSON.stringify(body)}`);
        failed += 1;
        continue;
      }
    }

    if (route.path === '/' && !isLocal) {
      for (const h of requiredHeaders) {
        if (!res.headers.get(h)) {
          console.error(`FAIL ${route.path}: missing security header "${h}"`);
          failed += 1;
        }
      }
    }

    console.log(`PASS ${route.path}: HTTP ${res.status} (${latencyMs}ms)`);
  } catch (err) {
    console.error(`FAIL ${route.path}: ${err.message}`);
    failed += 1;
  }
}

if (failed > 0) {
  console.error(`Smoke check failed (${failed} issue(s)).`);
  process.exit(1);
}

console.log(`✅ Smoke check passed for ${target} (${routes.length} routes verified).`);
