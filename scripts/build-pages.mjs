import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
execFileSync(process.execPath, ['scripts/build-vercel.mjs'], { stdio: 'inherit' });
const config = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
if (!process.argv.includes('--worker')) {
  const include = config.rewrites
    .filter((rule) => rule.destination === '/api/index.js')
    .map((rule) => rule.source.replace(/:path\*|:slug/g, '*'));
  fs.writeFileSync(
    'public/_routes.json',
    JSON.stringify({ version: 1, include, exclude: ['/auth/callback'] }),
  );
  fs.copyFileSync('scripts/pages-worker.mjs', 'public/_worker.js');
}
const headers = config.headers.map((rule) =>
  [
    rule.source.replace(':path*', '*').replace('/(.*)', '/*'),
    ...rule.headers.map((h) => '  ' + h.key + ': ' + h.value),
  ].join('\n'),
);
fs.writeFileSync('public/_headers', headers.join('\n') + '\n');
fs.writeFileSync('public/_redirects', '/about-us /about 301\n/about.html /about 301\n');
