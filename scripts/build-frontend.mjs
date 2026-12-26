import { extractIncidentMaps } from './incident-maps.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const rootDir = path.resolve(import.meta.dirname, '..');
const publicDir = path.join(rootDir, 'frontend', 'public');

console.log('Building FlexHire unified React frontend with Vite...');
fs.rmSync(path.join(publicDir, 'assets'), { recursive: true, force: true });
execSync('npx vite build', {
  cwd: rootDir,
  stdio: 'inherit',
  env: { ...process.env, PRIVATE_INCIDENT_MAPS: '1' },
});
extractIncidentMaps(path.join(publicDir, 'assets'), path.join(rootDir, 'backend', 'incident-maps'));

// The admin console is served by Express only, outside the public SPA.
fs.rmSync(path.join(publicDir, 'admin.html'), { force: true });
fs.rmSync(path.join(publicDir, 'js', 'admin.js'), { force: true });
execSync('npx vite build', {
  cwd: rootDir,
  stdio: 'inherit',
  env: { ...process.env, BUILD_ADMIN_UI: '1', PRIVATE_INCIDENT_MAPS: '1' },
});
const adminDir = path.join(rootDir, 'backend', 'admin-ui');
extractIncidentMaps(
  path.join(adminDir, 'admin-assets'),
  path.join(rootDir, 'backend', 'incident-maps'),
  true,
);
const shell = path.join(adminDir, 'index.html');
fs.writeFileSync(
  shell,
  fs
    .readFileSync(shell, 'utf8')
    .replace(/<title>.*?<\/title>/, '<title>Admin workspace | FlexHire</title>')
    .replace('content="index, follow"', 'content="noindex, nofollow"')
    .replace(/<link rel="canonical"[^>]*>/, ''),
);

const builtIndexPath = path.join(publicDir, 'index.html');
if (!fs.existsSync(builtIndexPath)) {
  throw new Error('Vite build succeeded without producing frontend/public/index.html');
}

const builtHtml = fs.readFileSync(builtIndexPath, 'utf8');
const legacyHtmlEntries = [
  'pricing.html',
  'blog.html',
  'careers.html',
  'interview.html',
  'results.html',
  'share.html',

  'privacy.html',
  'terms.html',
];

for (const fileName of legacyHtmlEntries) {
  fs.writeFileSync(path.join(publicDir, fileName), builtHtml, 'utf8');
}

console.log(`Synced unified SPA shell across ${legacyHtmlEntries.length} legacy HTML entrypoints.`);
