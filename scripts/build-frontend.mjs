import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const rootDir = path.resolve(import.meta.dirname, '..');
const publicDir = path.join(rootDir, 'frontend', 'public');

console.log('Building RoundOne AI unified React frontend with Vite...');
fs.rmSync(path.join(publicDir, 'assets'), { recursive: true, force: true });
execSync('npx vite build', { cwd: rootDir, stdio: 'inherit' });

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
  'admin.html',
  'privacy.html',
  'terms.html',
];

for (const fileName of legacyHtmlEntries) {
  fs.writeFileSync(path.join(publicDir, fileName), builtHtml, 'utf8');
}

console.log(
  `Synced unified SPA shell across ${legacyHtmlEntries.length} legacy HTML entrypoints.`,
);
